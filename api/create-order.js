// Creates a Razorpay order for a signed-in user. The price is decided here on the server.
import { getUser } from './_supabase.js';

const PLANS = {
  monthly: { amount: 19900, label: 'PostVoice Monthly' },
  yearly: { amount: 149900, label: 'PostVoice Yearly' }
};

const hits = new Map();
function tooMany(ip, max, windowMs) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(function (t) { return now - t < windowMs; });
  list.push(now);
  hits.set(ip, list);
  return list.length > max;
}

function sameSite(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch (e) {
    return false;
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Use POST' });
  }
  if (!sameSite(req)) {
    return res.status(403).json({ error: 'Not allowed' });
  }

  const ip = String(req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
  if (tooMany(ip, 10, 10 * 60 * 1000)) {
    return res.status(429).json({ error: 'Too many tries. Please wait a few minutes.' });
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

  const plan = (req.body || {}).plan;
  if (!PLANS[plan]) {
    return res.status(400).json({ error: 'Unknown plan' });
  }

  try {
    const auth = Buffer.from(keyId + ':' + keySecret).toString('base64');
    const response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + auth },
      body: JSON.stringify({
        amount: PLANS[plan].amount,
        currency: 'INR',
        receipt: 'pv_' + Date.now(),
        notes: { plan: plan, user_id: user.id }
      })
    });
    const order = await response.json();

    if (!response.ok || !order.id) {
      console.log('RAZORPAY_ORDER_FAILED', response.status, JSON.stringify(order));
      return res.status(502).json({ error: 'Could not start the payment' });
    }

    return res.status(200).json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: keyId,
      label: PLANS[plan].label
    });
  } catch (err) {
    return res.status(500).json({ error: 'Something went wrong' });
  }
}
