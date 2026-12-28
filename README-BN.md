# MotionZ Pro — Project Setup (বাংলা)

এটি MotionZ Pro-এর একটি deploy-ready starter project। এতে Dashboard UI, responsive layout, browser-local project saving, audio preview, script editor, storyboard scene splitting এবং Cloudflare Worker-এর মাধ্যমে Gemini API integration-এর কাঠামো আছে।

**গুরুত্বপূর্ণ সীমাবদ্ধতা:** এটি এখনো সম্পূর্ণ AI video renderer নয়। Storyboard তৈরি ও Preview UI আছে; বাস্তব AI-generated footage, full timeline editor, subtitle synchronization, MP4 rendering/export, user accounts ও cloud project storage পরবর্তী ধাপে সংযুক্ত করতে হবে। UI-তে থাকা “Build storyboard” স্ক্রিপ্টকে Scene-এ ভাগ করে; এটি ভিডিও Render করে না।

## ফোল্ডার কাঠামো

```text
motionz-pro/
├── public/
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── src/
│   └── index.js
├── package.json
├── wrangler.jsonc
└── README-BN.md
```

## GitHub-এ কী আপলোড করবে

ZIP ফাইলটি আগে Extract করবে। তারপর `motionz-pro` ফোল্ডারের **ভেতরের সব ফাইল ও ফোল্ডার** GitHub repository `motionpro`-এর Root-এ আপলোড করবে।

সঠিক:
- `public/` ফোল্ডার
- `src/` ফোল্ডার
- `package.json`
- `wrangler.jsonc`
- `README-BN.md`

ভুল:
- শুধু ZIP ফাইল আপলোড করা
- `motionz-pro/motionz-pro/public/...` এভাবে অতিরিক্ত nested folder তৈরি করা
- API Key বা Password আপলোড করা

GitHub ওয়েবসাইটে:
1. `motionpro` repository খোলো।
2. **Add file → Upload files** চাপো।
3. Extract করা `motionz-pro` ফোল্ডারের ভেতরের সব ফাইল/ফোল্ডার drag-and-drop করো।
4. নিচে Commit changes চাপো।

GitHub-এর browser uploader folder upload না করলে GitHub Desktop ব্যবহার করতে পারো: https://desktop.github.com/
GitHub Desktop-এ extracted `motionz-pro` folder-কে repository হিসেবে publish/push না করে, তোমার existing `motionpro` repository clone করে তার ভেতরে ফাইলগুলো copy করো, তারপর Commit ও Push করো।

## Cloudflare-এ Deploy

তোমার Cloudflare-এ Workers & Pages → Create application → From Git repository flow ব্যবহার করা হয়েছে। Repository connect করার পর:

- Project name: `motionpro` (বা Cloudflare-এ আগে নেওয়া নাম)
- Build command: ফাঁকা
- Deploy command: `npx wrangler deploy`
- Preview command: ফাঁকা বা default

Deploy করার আগে GitHub-এ ফাইল commit/push হয়েছে নিশ্চিত করো। তারপর Cloudflare-এ Deploy চাপো। Build log-এ error এলে error text দেখে ঠিক করতে হবে।

## Gemini API Secret (ঐচ্ছিক)

1. Google AI Studio-তে API key তৈরি করো।
2. Cloudflare Dashboard → Workers & Pages → `motionpro` Worker → Settings → Variables and Secrets।
3. Secret হিসেবে `GEMINI_API_KEY` যোগ করো। Value-তে API key বসাও।
4. চাইলে plain variable `GEMINI_MODEL` যোগ করো, যেমন `gemini-2.5-flash` (তোমার account-এ উপলব্ধ model name যাচাই করবে)।
5. Save করে নতুন deployment করো।

**কখনোই API key `public/app.js`, `public/index.html`, GitHub repository, Screenshot বা ChatGPT chat-এ লিখবে না।** Secret শুধু Cloudflare-এর Secret field-এ বসাবে। Gemini API-এর Free Tier/availability এবং rate limit দেশ, model ও Google-এর বর্তমান নীতির ওপর নির্ভর করে।

## Local test (ঐচ্ছিক)

কম্পিউটারে Node.js ইনস্টল থাকলে project folder-এ terminal খুলে:
```bash
npm install
npm run dev
```
Deploy:
```bash
npm run deploy
```

## এখনো যা যুক্ত করতে হবে

- Supabase project + Google OAuth configuration
- User-specific authentication এবং database tables
- Cloud storage for uploaded audio and exports
- Full visual timeline with editable scene durations
- SRT parsing, caption preview and audio synchronization
- Real rendering/export pipeline (FFmpeg.wasm বা server-side renderer)
- Export quality options, progress, cancellation and error handling
- Admin panel, user roles, usage limits and billing (যদি প্রয়োজন হয়)

Free tiers-এর storage, execution time, request, AI quota ও bandwidth সীমা থাকে। বড় অডিও/ভিডিও ফাইলের ক্ষেত্রে browser memory ও device performance সীমাবদ্ধতা বিবেচনা করবে।


## Gemini API সংযোগ ও পরীক্ষা

1. Cloudflare Worker-এর Settings → Variables and Secrets-এ `GEMINI_API_KEY` নামে Secret যোগ করুন। Secret-এর value হবে Google AI Studio-এর API key; এটি কখনো frontend ফাইলে রাখবেন না।
2. GitHub-এ এই ZIP-এর ভেতরের ফাইলগুলো repository root-এ আপলোড করে commit করুন।
3. Cloudflare-এ নতুন deployment সম্পন্ন হলে `/api/health` খুলে `aiConfigured: true` দেখুন।
4. Studio-তে একটি ছোট test idea লিখে **Generate scenes** চাপুন। Scene তৈরি হলে **Build storyboard** চাপুন।

ডিফল্ট Gemini মডেল `gemini-3.8-flash`; প্রয়োজনে Worker variable `GEMINI_MODEL` দিয়ে অন্য সমর্থিত মডেল নির্ধারণ করা যায়। API key গোপন রাখুন। Free-tier availability, limits এবং model availability Google account/project অনুযায়ী বদলাতে পারে।
