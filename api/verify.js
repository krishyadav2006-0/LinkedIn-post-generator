// Called by the page right after a payment. Checks Razorpay's signature, then unlocks the plan.
import crypto from 'crypto';
import { getUser } from './_supabase.js';
import { activatePayment } from './_activate.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Use POST' });
  }

  const user = await getUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Please sign in first' });
  }

  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (!keySecret) {
    return res.status(503).json({ error: 'Payments are not switched on yet' });
  }

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return res.status(400).json({ error: 'Missing payment details' });
  }
  if (!/^pay_[A-Za-z0-9]+$/.test(String(razorpay_payment_id))) {
    return res.status(400).json({ error: 'Bad payment ID' });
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

  const result = await activatePayment(razorpay_payment_id, { allowAuthorized: true, expectUser: user.id });
  if (!result.ok) {
    return res.status(result.status || 500).json({ error: result.error + ' Your payment ID is ' + razorpay_payment_id });
  }

  // If the notification from Razorpay got there first, the plan is already on, which is fine.
  return res.status(200).json({ ok: true, plan: result.plan, proUntil: result.proUntil });
}
