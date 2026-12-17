# TriNetra Deploy — चरण-दर-चरण

सच का नियम: यह दस्तावेज़ सेटअप के चरण बताता है। कोड तैयार होने से
ऐप अपने आप store पर नहीं चढ़ता और कोई सेवा अपने आप चालू नहीं होती।
हर सेवा का खाता, कुंजी और जाँच अलग से चाहिए। गुप्त कुंजी कभी
ऐप/वेब कोड या `--dart-define` में नहीं जाएगी — सिर्फ़ सर्वर env /
GitHub Secrets में रहेगी। AWS बिल्कुल नहीं है। Firebase सिर्फ़ डोमेन है।

## 1. Appwrite (मुख्य आधार: auth, database, storage)

1. Appwrite Cloud पर project बनाओ।
2. Database बनाओ, उसका ID `APPWRITE_DATABASE_ID` में रखो।
3. नीचे वाली collections बनाओ और हर एक का ID संबंधित env नाम में रखो।
   हर collection में backend जो field भेजता है वही attribute बनाना होगा;
   attribute न हो तो Appwrite साफ़ त्रुटि देगा, नकली सफलता नहीं मिलेगी।
   - users (`APPWRITE_USERS_COLLECTION_ID`): userId, bio, photoUrl, coverUrl, status, appLock
   - user_settings (`APPWRITE_USER_SETTINGS_COLLECTION_ID`): userId, language, darkMode, notifications, audience, activeStatus, mediaQuality
   - posts, comments, reactions, stories, products, groups, complaints
   - connections, conversations, messages, chat_settings
   - wallet, payments, ai_usage, alerts
4. Storage bucket बनाओ: `APPWRITE_MEDIA_BUCKET_ID`।
5. Server API key बनाओ: `APPWRITE_API_KEY` (सिर्फ़ सर्वर पर)।
6. `APPWRITE_ENDPOINT` और `APPWRITE_PROJECT_ID` public हैं, ऐप में जा सकते हैं।

## 2. Backend (Render — सिर्फ़ realtime/backend सेवा)

1. Render पर `render.yaml` से service बनाओ (Blueprint) या हाथ से Node service।
2. Dashboard में हर env नाम का असली मान भरो (`sync: false` वाले सब)।
   `OWNER_EMAIL` में मालिक का Gmail रखो — उसी से लॉगिन पर सब मुफ़्त होगा।
3. जाँच: `GET /api/health` पर `ok:true` आना चाहिए।
4. Backend का public पता `API_BASE` होगा; वेब और ऐप उसी से बात करेंगे।

## 3. Cloudflare (वेब + WAF + R2 मीडिया)

1. Pages project बनाओ, output folder `web` है (`wrangler.toml` तैयार है)।
2. `npx wrangler pages deploy web --project-name trinetra`
3. WAF नियम dashboard से लगाओ।
4. मीडिया के लिए R2 bucket बनाओ; कुंजियाँ सिर्फ़ सर्वर env में रखो।

## 4. Firebase (सिर्फ़ डोमेन)

1. डोमेन पहले से हैं: `trinetra-8b846.web.app`, `trinetra-8b846.firebaseapp.com`।
2. `firebase.json` तैयार है; `firebase deploy --only hosting` से वेब पन्ना जाएगा।
3. Firebase की कोई और सेवा (auth, database, Crashlytics) नहीं लगेगी।
   क्रैश रिपोर्ट के लिए Sentry है।

## 5. GitHub Actions (CI + Builds)

1. `.github/workflows/ci.yml`: हर push/PR पर backend tests + web check।
2. `.github/workflows/build.yml`: हाथ से चलाओ या `v*` tag लगाओ।
   Android (APK+AAB), iOS (no-codesign), Web, Windows, macOS, Linux
   के artifact बनेंगे। Platform folders CI में generate होते हैं,
   `lib/` और `pubspec.yaml` बचाकर रखे जाते हैं।
3. Repository Variables (public): `API_BASE`, `APPWRITE_ENDPOINT`,
   `APPWRITE_PROJECT_ID`।
4. Repository Secrets (गुप्त, सिर्फ़ नाम यहाँ): पाठ वाले exact नाम —
   SENTRY_DSN, ZEGOCLOUD_APP_ID, ZEGOCLOUD_APP_SIGN, GEMINI_API_KEY,
   OPENAI_API_KEY, META_API_KEY, DEEPSEEK_API_KEY, MANUS_API_KEY,
   EMERGENT_API_KEY, PAYU_MERCHANT_KEY, BRAINTREE_TOKEN,
   PAYPAL_CLIENT_ID, PADDLE_KEY, ADYEN_KEY, PAYPAL_SECRET,
   FIREBASE_CONFIG, FIREBASE_SERVICE_ACCOUNT, GH_PAT_TOKEN,
   GOOGLE_VERIFICATION, GROQ_API_KEY, MONGODB_URI, APPLOVIN_MAX,
   ADMOB, META_ADS, LOGROCKET, CRASHLYTICS, PLAID_FLUTTER,
   READY_PLAYER_ME, CAST, GOOGLE_CLOUD_TRANSLATION,
   CLOUDFLARE_API_TOKEN, APPWRITE_PROJECT_ID, APPWRITE_API_KEY,
   RENDER_API_KEY, RENDER_DEPLOY_HOOK।
   AWS की कोई कुंजी नहीं रखनी है।

## 6. Store पर डालना (सच)

- Google Play: developer खाता (एक बार की फीस), AAB, signing key,
  privacy policy, screenshots, store review।
- Apple App Store / macOS: Apple Developer Program (सालाना फीस),
  signing certificate + provisioning, notarization (macOS), review।
  CI का iOS बिल्ड no-codesign है — store के लिए हस्ताक्षर अलग से होगा।
- Microsoft Store (Windows): developer खाता, MSIX packaging, review।
- Linux: सीधा bundle डाउनलोड या Snap/Flatpak खाता।
- Web: Firebase डोमेन / Cloudflare Pages से तुरंत चल सकता है।
- Store मंज़ूरी की कोई गारंटी नहीं है; हर store अपनी जाँच करता है।
  बाकी प्लेटफ़ॉर्म (HarmonyOS, KaiOS, TV आदि) हर एक की अलग शर्तों
  के अनुसार बाद में होंगे।

## 7. भुगतान और AI खाते

- PayU, Braintree+PayPal, Paddle, Adyen: हर एक का merchant खाता,
  KYC और env कुंजियाँ चाहिए। मालिक के लिए भुगतान skip होता है।
- Gemini/OpenAI/DeepSeek/Groq/Meta/Manus/Emergent: provider खाता और
  API कुंजी सर्वर env में। कुंजी न हो तो AI साफ़ 503 देगा।
- विज्ञापन: AppLovin, AdMob, Meta Ads के खाते और app/placement ID।
