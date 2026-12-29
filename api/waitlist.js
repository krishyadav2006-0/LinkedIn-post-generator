// Collects interest emails for the paid plan.
// For now it only writes the email into the Vercel logs, so you can see who is interested.
// It is locked down so nobody can flood the logs.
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
  if (tooMany(ip, 5, 10 * 60 * 1000)) {
    return res.status(429).json({ error: 'Too many tries. Please wait a few minutes.' });
  }

  const { email, plan } = req.body || {};
  const looksValid = typeof email === 'string' && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  if (!looksValid) {
    return res.status(400).json({ error: 'Please enter a valid email' });
  }

  const safePlan = plan === 'yearly' ? 'yearly' : plan === 'monthly' ? 'monthly' : 'unknown';
  console.log('WAITLIST_SIGNUP', JSON.stringify({ email: email, plan: safePlan, at: new Date().toISOString() }));

  return res.status(200).json({ ok: true });
}
