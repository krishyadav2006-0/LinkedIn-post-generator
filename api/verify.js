// Checks that a payment really happened, using Razorpay's signature.
import crypto from 'crypto';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Use POST' });
  }

  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    return res.status(503).json({ error: 'Payments are not switched on yet' });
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
  const valid = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!valid) {
    return res.status(400).json({ error: 'Payment could not be verified' });
  }

  try {
    // Read the plan from the order itself, so the browser cannot choose a longer plan.
    const auth = Buffer.from(keyId + ':' + keySecret).toString('base64');
    const response = await fetch('https://api.razorpay.com/v1/orders/' + razorpay_order_id, {
      headers: { Authorization: 'Basic ' + auth }
    });
    const order = await response.json();
    const plan = order && order.notes && order.notes.plan;
    const days = plan === 'yearly' ? 366 : 31;

    console.log('PAID', JSON.stringify({ plan: plan, payment: razorpay_payment_id, at: new Date().toISOString() }));
    return res.status(200).json({ ok: true, plan: plan, days: days });
  } catch (err) {
    return res.status(500).json({ error: 'Something went wrong' });
  }
}
