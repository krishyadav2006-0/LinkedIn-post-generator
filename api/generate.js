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

  // Try newer free models in order, so if one is unavailable the next one is used.
  const models = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'];
  let lastError = null;

  for (const model of models) {
    try {
      const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent';
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
      });

      const data = await response.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;

      if (text) {
        return res.status(200).json({ post: text.trim(), model: model });
      }

      lastError = { model: model, status: response.status, message: data?.error?.message || 'No text returned' };
    } catch (err) {
      lastError = { model: model, message: String(err) };
    }
  }

  return res.status(502).json({ error: 'AI did not return a post', details: lastError });
}
