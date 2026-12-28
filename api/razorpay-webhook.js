// Razorpay calls this by itself when a payment succeeds or is refunded.
// Success: it switches the plan on even if the buyer closed the browser before the page could confirm.
// Full refund: it takes the plan time back off the account.
// The message is not trusted: the payment is looked up again at Razorpay before anything changes.
import { activatePayment } from './_activate.js';
import { SUPABASE_URL, SERVICE_KEY } from './_supabase.js';

const PLAN_DAYS = { monthly: 31, yearly: 366 };

const hits = new Map();
function tooMany(ip, max, windowMs) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(function (t) { return now - t < windowMs; });
  list.push(now);
  hits.set(ip, list);
  return list.length > max;
}

function sbHeaders(extra) {
  return Object.assign({
    apikey: SERVICE_KEY,
    Authorization: 'Bearer ' + SERVICE_KEY,
    'Content-Type': 'application/json'
  }, extra || {});
}

// Takes the plan time back after a full refund. Safe to run twice for the same payment.
async function revokePayment(paymentId) {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (!keyId || !keySecret || !SERVICE_KEY) return { ok: false, status: 503 };
  const auth = 'Basic ' + Buffer.from(keyId + ':' + keySecret).toString('base64');

  try {
    const pr = await fetch('https://api.razorpay.com/v1/payments/' + paymentId, { headers: { Authorization: auth } });
    if (!pr.ok) return { ok: false, status: 404 };
    const payment = await pr.json();

    // Only a full refund removes the plan.
    const fully = payment.status === 'refunded' || (payment.amount > 0 && payment.amount_refunded >= payment.amount);
    if (!fully) return { ok: true, ignored: true };
    if (!payment.order_id) return { ok: true, ignored: true };

    const orRes = await fetch('https://api.razorpay.com/v1/orders/' + payment.order_id, { headers: { Authorization: auth } });
    if (!orRes.ok) return { ok: false, status: 404 };
    const order = await orRes.json();
    const plan = order && order.notes && order.notes.plan;
    const userId = order && order.notes && order.notes.user_id;
    if (!PLAN_DAYS[plan] || !userId) return { ok: true, ignored: true };

    // Forget the payment. Only the first run finds it, so time is never taken off twice.
    const del = await fetch(SUPABASE_URL + '/rest/v1/payments?payment_id=eq.' + paymentId, {
      method: 'DELETE',
      headers: sbHeaders({ Prefer: 'return=representation' })
    });
    if (!del.ok) return { ok: false, status: 500 };
    const removed = await del.json();
    if (!(Array.isArray(removed) && removed.length > 0)) return { ok: true, already: true };

    const profRes = await fetch(SUPABASE_URL + '/rest/v1/profiles?id=eq.' + userId + '&select=pro_until', { headers: sbHeaders() });
    const rows = await profRes.json();
    const current = rows && rows[0] && rows[0].pro_until ? new Date(rows[0].pro_until).getTime() : 0;
    const left = current - PLAN_DAYS[plan] * 86400000;
    const proUntil = new Date(Math.max(left, Date.now() - 1000)).toISOString();

    const up = await fetch(SUPABASE_URL + '/rest/v1/profiles?id=eq.' + userId, {
      method: 'PATCH',
      headers: sbHeaders({ Prefer: 'return=minimal' }),
      body: JSON.stringify({ pro_until: proUntil })
    });
    if (!up.ok) {
      console.log('REFUND_REVOKE_FAILED', up.status, paymentId);
      return { ok: false, status: 500 };
    }
    console.log('REFUNDED', JSON.stringify({ plan: plan, user: userId, payment: paymentId, until: proUntil }));
    return { ok: true };
  } catch (err) {
    return { ok: false, status: 500 };
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Use POST' });
  }

  const ip = String(req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
  if (tooMany(ip, 120, 10 * 60 * 1000)) {
    return res.status(429).json({ error: 'Too many requests' });
  }

  const body = req.body || {};

  if (body.event === 'refund.processed') {
    const refund = body.payload && body.payload.refund && body.payload.refund.entity;
    const refundedPaymentId = refund && refund.payment_id;
    if (!/^pay_[A-Za-z0-9]+$/.test(String(refundedPaymentId || ''))) {
      return res.status(400).json({ error: 'No payment in message' });
    }
    const r = await revokePayment(refundedPaymentId);
    if (!r.ok && (r.status === 500 || r.status === 503)) {
      return res.status(500).json({ error: 'Try again later' });
    }
    return res.status(200).json({ ok: Boolean(r.ok) });
  }

  if (body.event !== 'payment.captured' && body.event !== 'order.paid') {
    return res.status(200).json({ ignored: true });
  }

  const entity = body.payload && body.payload.payment && body.payload.payment.entity;
  const paymentId = entity && entity.id;
  if (!/^pay_[A-Za-z0-9]+$/.test(String(paymentId || ''))) {
    return res.status(400).json({ error: 'No payment in message' });
  }

  const result = await activatePayment(paymentId, { allowAuthorized: false });
  if (!result.ok) {
    console.log('WEBHOOK_NOT_ACTIVATED', paymentId, result.status, result.error);
    // Ask Razorpay to try again later only when the problem is on our side.
    if (result.status === 500 || result.status === 503) {
      return res.status(500).json({ error: 'Try again later' });
    }
    return res.status(200).json({ ok: false });
  }

  return res.status(200).json({ ok: true });
}
