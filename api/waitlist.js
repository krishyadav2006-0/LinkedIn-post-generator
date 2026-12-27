// Collects interest emails for the paid plan.
// For now it only writes the email into the Vercel logs, so you can see who is interested.
// Later this can be replaced by a real database or a Google Sheet.
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Use POST' });
  }

  const { email, plan } = req.body || {};
  const looksValid = typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  if (!looksValid) {
    return res.status(400).json({ error: 'Please enter a valid email' });
  }

  console.log('WAITLIST_SIGNUP', JSON.stringify({ email: email, plan: plan || 'unknown', at: new Date().toISOString() }));

  return res.status(200).json({ ok: true });
}
