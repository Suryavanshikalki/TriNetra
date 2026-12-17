# TriNetra — Super-App (Rebuild, Phase 5: Builds, CI, Deploy, Settings)

जो दिखेगा, खुलेगा और काम करेगा। डमी 0%।

TriNetra is being rebuilt from zero, phase by phase, from the Master
Blueprint. This repository state is **Phase 5: foundation + login/profile + social + messenger/calls/wallet/payments/ads/AI + CI/builds/deploy config + settings/menu** — see
[docs/ROADMAP.md](docs/ROADMAP.md) for what is built and what remains.
Nothing here pretends to be finished when it is not.

## Architecture (fixed rules)

| हिस्सा | नियम |
|---|---|
| मुख्य आधार | Cloudflare + Appwrite (frontend + backend) |
| Render | सिर्फ़ कॉल / संदेश / रीयल-टाइम |
| Firebase | सिर्फ़ डोमेन: trinetra-8b846.web.app, trinetra-8b846.firebaseapp.com |
| AWS | पूरी तरह हटाया गया |
| विज्ञापन | AppLovin + AdMob + Meta Ads (तीनों) |
| मालिक | सत्यापित Gmail से लॉगिन = सब मुफ़्त; बाकी सबके लिए ब्लूप्रिंट वाला मूल्य |
| कुंजियाँ | GitHub Secrets में ही रहेंगी; यहाँ सिर्फ़ नाम हैं — [docs/KEYS.md](docs/KEYS.md) |

## Structure

```
backend/   Node.js API (built-ins only, no dependencies)
  src/plans.js       Blueprint plans & prices (INR)
  src/owner.js       Owner-free rule (verified Gmail only)
  src/appwrite.js    Appwrite REST client (server-side, API key server-only)
  src/connections.js Mutual-connection rules (pure logic, tested)
  src/social.js      Upload limits, story expiry, escalation (pure, tested)
  src/phase4.js      Messenger, calls, wallet, payments, ads, AI routes
  src/payments/      PayU, Braintree+PayPal, Paddle, Adyen adapters
  src/ai.js          AI modes, credits, provider routing
  src/revenue.js     Revenue split (70/30, 25/75, 100%, pro) + wallet
  src/services.js    Call token, ads config, translation, disaster alerts
  src/app.js         health/plans/entitlement + auth + profile endpoints
  test/              node --test (Appwrite network mocked by fetch stub)
web/       Web page: OS-detect download hub, live prices, real
           login/profile + feed/stories/reels/marketplace/complaints
           + messenger/wallet/checkout/AI/translate/alerts
app/       Flutter app: strict login, feed/reels/messenger/AI/wallet/
           marketplace/profile screens calling the backend
docs/      KEYS.md, ROADMAP.md, DEPLOY.md (step-by-step setup)
.github/   workflows: ci.yml (tests), build.yml (6 platform builds)
assets/    logo.svg (teen aankh / TriNetra theme)
firebase.json (hosting, domain only) · wrangler.toml (Cloudflare) · render.yaml
.env.example   Key NAMES only, no values, no AWS keys
```

## Run it

```bash
# Backend API
cd backend
npm test        # tests
npm start       # http://localhost:8080  (/api/health, /api/plans)

# Web page (in another terminal, from repo root)
python3 -m http.server 8000 --directory web
# open http://localhost:8000

# Flutter app (needs Flutter SDK)
cd app
flutter pub get
flutter run
```

## Owner rule

The owner logs in with his Gmail; the backend verifies the session
with Appwrite (`GET /v1/account`) and matches the **verified** email
against `OWNER_EMAIL`. Match = every plan costs ₹0. Typing the owner's
address without verified login unlocks nothing — this is tested.

## Phase 3 endpoints (login zaroori, Appwrite-backed)

```
POST /api/posts { text, mediaUrl, mediaType, kind: post|reel, location, feeling, tags, music }
GET  /api/feed | /api/reels | /api/posts
GET/PUT/DELETE /api/posts/:id        (PUT/DELETE sirf author ya owner)
POST/GET /api/posts/:id/comments
POST /api/posts/:id/reactions { type: like|love|haha|wow|sad|angry }
POST/GET /api/stories                (24 ghante, purani apne aap chhupati hai)
POST/GET /api/marketplace/products   (title/description/size/color/quality/
                                      quantity/material/priceInr/rating)
GET/PUT/DELETE /api/marketplace/products/:id
POST/GET /api/groups?type=normal|complaint
POST/GET /api/complaints?category=   (level: local->MLA->CM->PM->court...)
POST /api/complaints/:id/escalate    (sirf level badhta hai,
                                      externalSent:false — bahar kuchh nahi bheja)
POST /api/complaints/:id/resolve
POST /api/media/check  { mediaType, sizeBytes }  upload-limit niyam
POST /api/media/upload { fileName, mimeType, mediaType, contentBase64 }
                       -> Appwrite Storage bucket (config missing = 503)
```

Upload niyam: bina recharge photo/PDF 3 MB, video 50 MB; Rs399
unlimited plan ya malik = koi seema nahi; advanced edit Rs199 plan
ya malik. Subscription flag abhi caller deta hai — payment se asal
janch Phase 4 me hogi, ye seema chhupai nahi gayi hai.

## Phase 2 endpoints

```
POST /api/auth/register { email, password, name }  -> session + user
POST /api/auth/login    { email, password }        -> session + user
GET  /api/auth/me       Authorization: Bearer <sessionSecret>
POST /api/auth/logout   Authorization: Bearer <sessionSecret>
GET  /api/profile       Authorization: Bearer <sessionSecret>
PUT  /api/profile       { bio, photoUrl, coverUrl, status, appLock }
POST /api/connections/evaluate  mutual-rule logic only, NOT persisted yet
```

Passwords go straight to Appwrite; this backend never stores them.
If Appwrite env is missing, auth/profile return a clear
`503 appwrite-not-configured` listing the missing env NAMES —
never a fake login.

## Phase 4 endpoints (login zaroori)

```
POST /api/messenger/connections { action: request|accept|reject|unfollow|block|unblock, otherUserId }
GET  /api/messenger/connections/:otherUserId
GET|PUT /api/messenger/settings { theme, wallpaper, callEnabled, msgEnabled }
POST/GET /api/messenger/conversations   (direct = mutual zaroori, group bhi)
POST/GET /api/messenger/conversations/:id/messages { text, mediaUrl, type }
POST/GET /api/messenger/owner/broadcast (POST sirf owner, GET sab login wale)
POST /api/messenger/owner/message       user -> Kalki private
GET  /api/messenger/owner/inbox         owner = sab private, user = sirf apna
POST /api/messenger/owner/reply         sirf owner
POST /api/calls/token { roomId, otherUserId }  ZEGOCLOUD env missing = 503
GET  /api/wallet                        balance + history
POST /api/wallet/credit                 sirf owner (kamai credit + split)
POST /api/wallet/payout-request         hold hota hai, bank transfer baki
GET  /api/payments/gateways             4 gateway configured hain ya nahi
POST /api/payments/checkout { planId, gateway: payu|braintree-paypal|paddle|adyen }
                                        owner = free skip, charged:false
GET  /api/payments/history
POST /api/payments/webhook/:gateway     signature janch (PayU/Paddle/Adyen)
GET  /api/ads/config                    sirf client-safe ad IDs
GET  /api/ai/modes
POST /api/ai/chat { mode: chatbot|agentic|super|os, message }
POST /api/ai/credits/grant              sirf owner
POST /api/translate { text, targetLanguage }
GET  /api/disaster/alerts?lat=&lng=&radiusKm=
POST /api/disaster/alerts               sirf owner, source zaroori
```

## Phase 4 setup still required (har gateway/provider alag)

- Appwrite me Phase 4 collections: connections, conversations,
  messages, chatSettings, wallet, payments, aiUsage, alerts
  (attributes code ke data fields jaise; env naam .env.example me).
- PayU: merchant account, PAYU_MERCHANT_KEY + PAYU_MERCHANT_SALT,
  PAYU_BASE_URL (test/secure), success/failure URL.
- Braintree+PayPal: PayPal developer app (PAYPAL_CLIENT_ID/SECRET,
  PAYPAL_BASE_URL sandbox/live, PAYPAL_WEBHOOK_ID), Braintree merchant
  account + client-token SDK setup.
- Paddle: account, PADDLE_API_KEY, har plan ka catalog price
  (PADDLE_PRICE_ID / PADDLE_PRICE_ID_<PLAN>), PADDLE_WEBHOOK_SECRET.
- Adyen: merchant account, ADYEN_API_KEY, ADYEN_MERCHANT_ACCOUNT,
  ADYEN_BASE_URL, ADYEN_HMAC_KEY, ADYEN_RETURN_URL.
- ZEGOCLOUD: app ID + server sign; asal call ke liye Zego token04 SDK.
  Render par realtime service + RENDER_REALTIME_URL.
- Ads: AppLovin SDK key, AdMob app/unit IDs, Meta Ads app/placement ID
  + har network ka account approval.
- AI: kam se kam ek provider key (Gemini/OpenAI/DeepSeek/Groq), ya
  Meta/Manus/Emergent ke liye API key + base URL env.
- Google Cloud Translation API key.
- Disaster alerts ke liye adhikarik srot (IMD aadi) jodna baki hai;
  tab tak alert sirf owner darj karega, nakli alert nahi dikhega.

## Appwrite setup still required (one-time, by the owner)

1. Appwrite project banao; endpoint + project ID note karo.
2. Server API key banao (users + databases scope) — sirf server env me.
3. Database + `users` collection banao jisme ye attributes hon:
   `userId` (string), `bio` (string), `photoUrl` (string),
   `coverUrl` (string), `status` (string), `appLock` (boolean).
   Document ID = Appwrite user ID rakha jata hai.
4. Server env me bharo: `APPWRITE_ENDPOINT`, `APPWRITE_PROJECT_ID`,
   `APPWRITE_API_KEY`, `APPWRITE_DATABASE_ID`,
   `APPWRITE_USERS_COLLECTION_ID`, `OWNER_EMAIL`.
5. Phase 3 ke liye usi database me collections banao: posts, comments,
   reactions, stories, products, groups, complaints (attributes code
   ke data fields jaise rakho) aur Storage me media bucket banao.
   Env naam .env.example me hain
   (APPWRITE_POSTS_COLLECTION_ID ... APPWRITE_MEDIA_BUCKET_ID).
6. Email verification on rakho — owner pehchan verified email se hi
   hogi; naya register kiya khata verify hone tak owner nahi manega.

## App stores ke baare me sach

Play Store / App Store / Microsoft Store par dalne ke liye alag se
developer account (fees ke saath), app signing keys, privacy policy,
screenshots aur store review chahiye hoga. Ye Phase 5 ka kaam hai;
code ban jane se app apne aap store par nahi chadh jata.

## Keys mapping (names only)

Full table with server-only vs client-safe: [docs/KEYS.md](docs/KEYS.md).
Secret keys never go into the app (`--dart-define` me secret dalna mana hai).

## Phases

1. **Foundation** — this state: API, pricing, owner rule, web hub, app shell.
2. **Login & profile** — this state: Appwrite email login/register,
   server-verified owner rule, profile document, mutual-connection
   rules. OTP/social providers (Google/Apple/etc.) still need each
   provider's own setup.
3. **Social** — this state: posts/feed/reels, comments, reactions,
   stories (24h), marketplace, groups, complaint escalation tracking,
   media upload limits + Appwrite Storage upload. Live, in-app
   player/editor aur payment-verified subscription baki hai.
4. **Messenger/calls/wallet/payments/ads/AI** — this state: mutual
   messenger (persisted), Kalki broadcast/private, call token structure,
   wallet + revenue split, 4 payment gateway adapters (PayU,
   Braintree+PayPal, Paddle, Adyen; owner pays nothing, no real charge
   here), ads config, AI modes + credits, translation, disaster alerts.
   Har gateway/provider ka merchant/developer setup baki hai.
5. **Builds, CI, deploy, settings** — this state: GitHub Actions CI
   (backend tests + web check) and build matrix (Android APK/AAB, iOS
   no-codesign, Web, Windows, macOS, Linux; platform folders generated
   in CI, lib/pubspec preserved, only public config in dart-define),
   firebase.json (domain only), wrangler.toml, render.yaml,
   docs/DEPLOY.md, blueprint menu/settings on web + Flutter with a real
   Appwrite-backed /api/settings, SVG logo. Tests: 41/41 pass.
   Store accounts, signing, review and every service setup remain —
   see the checklist in docs/DEPLOY.md. No store approval is promised.
