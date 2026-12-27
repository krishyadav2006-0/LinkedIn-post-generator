// Creates a Razorpay order. The price is decided here on the server, never by the browser.
const PLANS = {
  monthly: { amount: 19900, label: 'PostVoice Monthly' },
  yearly: { amount: 149900, label: 'PostVoice Yearly' }
};

export default async function handler(req, res) {
  // Keys are trimmed, so a stray space or new line from copy and paste does no harm.
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();

  // Open /api/create-order in the browser to see a safe health report. It never shows the secret.
  if (req.method === 'GET') {
    const report = {
      hasKeyId: Boolean(keyId),
      hasKeySecret: Boolean(keySecret),
      keyIdStart: keyId.slice(0, 9),
      keySecretLength: keySecret.length
    };
    if (keyId && keySecret) {
      try {
        const auth = Buffer.from(keyId + ':' + keySecret).toString('base64');
        const r = await fetch('https://api.razorpay.com/v1/orders?count=1', {
          headers: { Authorization: 'Basic ' + auth }
        });
        const body = await r.json();
        report.razorpayStatus = r.status;
        report.razorpayMessage = (body && body.error && body.error.description) || 'ok';
      } catch (e) {
        report.razorpayMessage = 'Could not reach Razorpay';
      }
    }
    return res.status(200).json(report);
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Use POST' });
  }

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
        notes: { plan: plan }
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
