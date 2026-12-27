// Razorpay calls this by itself when a payment succeeds. It switches the plan on
// even if the buyer closed the browser before the page could confirm the payment.
// The message is not trusted: the payment is looked up again at Razorpay before anything is unlocked.
import { activatePayment } from './_activate.js';

const hits = new Map();
function tooMany(ip, max, windowMs) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(function (t) { return now - t < windowMs; });
  list.push(now);
  hits.set(ip, list);
  return list.length > max;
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
