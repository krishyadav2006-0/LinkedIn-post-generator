# PostVoice

An AI web app that turns a rough idea into a polished LinkedIn post in seconds.

## Features
- Pick a tone and generate a LinkedIn-ready post
- LinkedIn-style feed preview
- One-tap Copy and Post on LinkedIn buttons
- 3 free posts, then an upgrade card (Monthly Rs 199 / Yearly Rs 1,499) with an email waitlist

## How it works
- `index.html` is the whole front end
- `api/generate.js` calls the Gemini API to write the post
- `api/waitlist.js` logs waitlist sign-ups to Vercel logs

## Setup
1. Get a free Gemini API key from Google AI Studio
2. Deploy the repo on Vercel
3. Add an environment variable named GEMINI_API_KEY with your key
4. Redeploy

## Roadmap
- Razorpay payments
- Real sign-in
- Store waitlist emails in a database
