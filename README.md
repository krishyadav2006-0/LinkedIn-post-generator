# PostVoice

AI tool that writes LinkedIn posts in your own voice.

## What it does
- Type an idea, pick a tone, and get a LinkedIn post.
- Paste an old post and it copies your writing style.
- 3 free posts, then a paid plan (monthly or yearly) through Razorpay.

## How it is built
- `index.html` is the whole page.
- `api/generate.js` writes the post using the Gemini API.
- `api/create-order.js` and `api/verify.js` handle Razorpay payments.
- `api/waitlist.js` collects emails when payments are not switched on.
- `api/envcheck.js` shows which settings exist, names only, for fixing setup problems.

## Setup (Vercel environment variables, added inside the project)
- `GEMINI_API_KEY`
- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`

Use Razorpay test keys while testing, and live keys only when ready for real payments.

Built by Krish Yadav.
