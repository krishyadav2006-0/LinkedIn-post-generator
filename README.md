# PostVoice

AI tool that writes LinkedIn posts in your own voice.

## What it does
- Sign in, type an idea, pick a tone, and get a LinkedIn post.
- Paste an old post and it copies your writing style.
- 3 free posts per account, then a paid plan (monthly or yearly) through Razorpay.

## How it is built
- `index.html` is the whole page.
- `api/generate.js` writes the post using the Gemini API and counts free posts.
- `api/create-order.js` and `api/verify.js` handle Razorpay payments.
- `api/_supabase.js` checks the signed-in user.
- `api/waitlist.js` collects emails when payments are not switched on.
- Accounts and plans are stored in Supabase.

## Setup (Vercel environment variables, added inside the project)
- `GEMINI_API_KEY`
- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`
- `SUPABASE_SERVICE_ROLE_KEY`

Use Razorpay test keys while testing, and live keys for real payments.

Built by Krish Yadav.
