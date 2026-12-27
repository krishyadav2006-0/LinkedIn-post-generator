// This check page is switched off for safety.
export default function handler(req, res) {
  return res.status(404).json({ error: 'Not found' });
}
