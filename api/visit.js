// Counts visits per day. Only a number is saved, nothing about the visitor.
import { SUPABASE_URL, SERVICE_KEY } from './_supabase.js';

const hits = new Map();

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Use POST' });
  }
  const agent = String(req.headers['user-agent'] || '');
  let host = '';
  try { host = new URL(req.headers.origin).host; } catch (e) { /* no origin */ }
  if (!SERVICE_KEY || host !== req.headers.host || /bot|crawl|spider|headless/i.test(agent)) {
    return res.status(204).end();
  }

  const ip = String(req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
  const last = hits.get(ip) || 0;
  if (Date.now() - last < 60 * 60 * 1000) {
    return res.status(204).end();
  }
  if (hits.size > 5000) hits.clear();
  hits.set(ip, Date.now());

  try {
    await fetch(SUPABASE_URL + '/rest/v1/rpc/count_visit', {
      method: 'POST',
      headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' },
      body: '{}'
    });
  } catch (e) { /* counting is not important enough to show an error */ }
  return res.status(204).end();
}
