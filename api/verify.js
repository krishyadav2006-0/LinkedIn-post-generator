// Confirms a payment with Razorpay's signature, then unlocks Pro on the user's account.
import crypto from 'crypto';
import { getUser, SUPABASE_URL, SERVICE_KEY } from './_supabase.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Use POST' });
  }

  const user = await getUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Please sign in first' });
  }

  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (!keyId || !keySecret) {
    return res.status(503).json({ error: 'Payments are not switched on yet' });
  }
  if (!SERVICE_KEY) {
    return res.status(503).json({ error: 'Account storage is not connected yet' });
  }

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return res.status(400).json({ error: 'Missing payment details' });
  }

  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(razorpay_order_id + '|' + razorpay_payment_id)
    .digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(String(razorpay_signature));
  if (!(a.length === b.length && crypto.timingSafeEqual(a, b))) {
    return res.status(400).json({ error: 'Payment could not be verified' });
  }

  try {
    const auth = Buffer.from(keyId + ':' + keySecret).toString('base64');
    const orderRes = await fetch('https://api.razorpay.com/v1/orders/' + razorpay_order_id, {
      headers: { Authorization: 'Basic ' + auth }
    });
    const order = await orderRes.json();
    const plan = order && order.notes && order.notes.plan;
    const owner = order && order.notes && order.notes.user_id;

    // The order must belong to this signed-in user.
    if (owner !== user.id) {
      return res.status(403).json({ error: 'This payment belongs to another account' });
    }

    const days = plan === 'yearly' ? 366 : 31;

    // If the user already has Pro time left, add to it instead of replacing it.
    const profRes = await fetch(SUPABASE_URL + '/rest/v1/profiles?id=eq.' + user.id + '&select=pro_until', {
      headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY }
    });
    const rows = await profRes.json();
    const current = rows && rows[0] && rows[0].pro_until ? new Date(rows[0].pro_until).getTime() : 0;
    const start = Math.max(Date.now(), current);
    const proUntil = new Date(start + days * 86400000).toISOString();

    const up = await fetch(SUPABASE_URL + '/rest/v1/profiles?id=eq.' + user.id, {
      method: 'PATCH',
      headers: {
        apikey: SERVICE_KEY,
        Authorization: 'Bearer ' + SERVICE_KEY,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify({ pro_until: proUntil })
    });
    if (!up.ok) {
      console.log('PRO_SAVE_FAILED', up.status, razorpay_payment_id);
      return res.status(500).json({ error: 'Paid, but saving failed. Keep your payment ID: ' + razorpay_payment_id });
    }

    console.log('PAID', JSON.stringify({ plan: plan, user: user.id, payment: razorpay_payment_id, until: proUntil }));
    return res.status(200).json({ ok: true, plan: plan, proUntil: proUntil });
  } catch (err) {
    return res.status(500).json({ error: 'Something went wrong' });
  }
}
