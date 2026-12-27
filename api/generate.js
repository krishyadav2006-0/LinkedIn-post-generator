export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Use POST' });
  }

  const { topic, tone, sample } = req.body || {};
  if (!topic) {
    return res.status(400).json({ error: 'Topic is required' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Server is missing the API key' });
  }

  const styleNote = sample
    ? 'Copy the writing style of this sample post:\n"""\n' + sample + '\n"""\n\n'
    : '';

  const prompt =
    'Write a LinkedIn post about the topic below.\n' +
    'Tone: ' + (tone || 'friendly') + '.\n' +
    'Rules: simple English, short lines, a strong first line, a question at the end, 3 hashtags at most. Do not use emojis. Output only the post.\n\n' +
    styleNote +
    'Topic: ' + topic;

  try {
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=' + apiKey;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
    });

    const data = await response.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!text) {
      return res.status(502).json({ error: 'AI did not return a post', details: data });
    }

    return res.status(200).json({ post: text.trim() });
  } catch (err) {
    return res.status(500).json({ error: 'Something went wrong' });
  }
}
