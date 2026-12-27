// Shows only the NAMES of environment variables that look related to Razorpay or keys.
// It never shows any value. Safe to open in the browser.
export default function handler(req, res) {
  const names = Object.keys(process.env).filter(function (k) {
    return /PAY|RAZ|RAJ|RZP|KEY|SECRET|GEMINI/i.test(k);
  });
  return res.status(200).json({ names: names, count: names.length });
}
