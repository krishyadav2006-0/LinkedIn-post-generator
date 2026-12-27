// Turns a real Razorpay payment into a Pro plan on the user's account.
// It asks Razorpay directly about the payment, so a fake message cannot unlock anything.
// Each payment can unlock a plan only once, even if two things report it at the same time.
import { SUPABASE_URL, SERVICE_KEY } from './_supabase.js';

const PLANS = {
  monthly: { amount: 19900, days: 31 },
  yearly: { amount: 149900, days: 366 }
};

function sbHeaders(extra) {
  return Object.assign({
    apikey: SERVICE_KEY,
    Authorization: 'Bearer ' + SERVICE_KEY,
    'Content-Type': 'application/json'
  }, extra || {});
}

export async function activatePayment(paymentId, options) {
  const opts = options || {};
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (!keyId || !keySecret || !SERVICE_KEY) {
    return { ok: false, status: 503, error: 'Payments are not set up yet.' };
  }
  const auth = 'Basic ' + Buffer.from(keyId + ':' + keySecret).toString('base64');

  try {
    // 1. Ask Razorpay about the payment.
    const pr = await fetch('https://api.razorpay.com/v1/payments/' + paymentId, { headers: { Authorization: auth } });
    if (!pr.ok) return { ok: false, status: 404, error: 'Payment not found.' };
    const payment = await pr.json();

    const done = payment.status === 'captured' || (opts.allowAuthorized && payment.status === 'authorized');
    if (!done) return { ok: false, status: 409, error: 'Payment is not completed yet.' };
    if (!payment.order_id) return { ok: false, status: 400, error: 'Payment has no order.' };

    // 2. Read the order, which holds the plan and the user we saved when it was created.
    const orRes = await fetch('https://api.razorpay.com/v1/orders/' + payment.order_id, { headers: { Authorization: auth } });
    if (!orRes.ok) return { ok: false, status: 404, error: 'Order not found.' };
    const order = await orRes.json();
    const plan = order && order.notes && order.notes.plan;
    const userId = order && order.notes && order.notes.user_id;

    if (!PLANS[plan] || !userId) return { ok: false, status: 400, error: 'This payment is not for a PostVoice plan.' };
    if (payment.amount !== PLANS[plan].amount) return { ok: false, status: 400, error: 'Payment amount does not match the plan.' };
    if (opts.expectUser && opts.expectUser !== userId) {
      return { ok: false, status: 403, error: 'This payment belongs to another account.' };
    }

    // 3. Remember this payment. If it is already remembered, a plan was already given for it.
    const ins = await fetch(SUPABASE_URL + '/rest/v1/payments', {
      method: 'POST',
      headers: sbHeaders({ Prefer: 'resolution=ignore-duplicates,return=representation' }),
      body: JSON.stringify({ payment_id: paymentId, user_id: userId, plan: plan })
    });
    if (!ins.ok) return { ok: false, status: 500, error: 'Could not save the payment.' };
    const inserted = await ins.json();
    const already = !(Array.isArray(inserted) && inserted.length > 0);

    const profRes = await fetch(SUPABASE_URL + '/rest/v1/profiles?id=eq.' + userId + '&select=pro_until', { headers: sbHeaders() });
    const rows = await profRes.json();
    const current = rows && rows[0] && rows[0].pro_until ? new Date(rows[0].pro_until).getTime() : 0;

    if (already) {
      return { ok: true, already: true, plan: plan, userId: userId, proUntil: current ? new Date(current).toISOString() : null };
    }

    // 4. Give the plan. Extra time is added on top of any time the user still has left.
    const start = Math.max(Date.now(), current);
    const proUntil = new Date(start + PLANS[plan].days * 86400000).toISOString();

    const up = await fetch(SUPABASE_URL + '/rest/v1/profiles?id=eq.' + userId, {
      method: 'PATCH',
      headers: sbHeaders({ Prefer: 'return=minimal' }),
      body: JSON.stringify({ pro_until: proUntil })
    });
    if (!up.ok) {
      // Forget the payment so that a retry can try again.
      await fetch(SUPABASE_URL + '/rest/v1/payments?payment_id=eq.' + paymentId, { method: 'DELETE', headers: sbHeaders() });
      console.log('PRO_SAVE_FAILED', up.status, paymentId);
      return { ok: false, status: 500, error: 'Paid, but saving your plan failed.' };
    }

    console.log('PAID', JSON.stringify({ plan: plan, user: userId, payment: paymentId, until: proUntil }));
    return { ok: true, already: false, plan: plan, userId: userId, proUntil: proUntil };
  } catch (err) {
    return { ok: false, status: 500, error: 'Something went wrong.' };
  }
}
