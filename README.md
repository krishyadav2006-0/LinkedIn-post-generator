# PostVoice

An AI web app that turns a rough idea into a LinkedIn post that sounds like you.

Live site: https://linkedin-post-generator.vercel.app/

## What it does
- Sign in, type an idea, pick a tone, and get a LinkedIn post
- Paste an old post and it copies your writing style
- 1 free post per account, then a paid plan: Monthly Rs 199 or Yearly Rs 1,499, paid once through Razorpay

## How it is built
- `index.html` is the whole front end
- `api/generate.js` writes the post with the Gemini API, counts free posts and limits load
- `api/create-order.js` and `api/verify.js` take payment through Razorpay
- `api/razorpay-webhook.js` switches a plan on after payment and off after a full refund
- Supabase handles accounts and plans, and Vercel hosts everything

## Setup
Add these environment variables on Vercel, then redeploy:
- `GEMINI_API_KEY`
- `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`
- `SUPABASE_SERVICE_ROLE_KEY`
