# कुंजियाँ कहाँ लगेंगी (Keys Map)

नियम:
- **Server-only** कुंजी कभी ऐप/वेब के कोड में नहीं जाएगी। वह सिर्फ़ सर्वर (Cloudflare Worker / Appwrite Function / Render सेवा) के env में रहेगी।
- **Client-safe** पहचान (जैसे Appwrite Project ID, AdMob App ID) ऐप में जा सकती है, क्योंकि वह गुप्त नहीं होती।
- `--dart-define` में गुप्त कुंजी डालना **मना है** — ऐप मिलने पर वह कुंजी निकाली जा सकती है। पुराने कोड की यही सबसे बड़ी ग़लती थी।
- कुंजियों के असली मान GitHub Secrets में ही रहेंगे। इस रिपॉज़िटरी में सिर्फ़ नाम हैं (`.env.example`)।
- AWS की कुंजियाँ हटा दी गई हैं, AWS का कोई उपयोग नहीं होगा।
- Firebase का सिर्फ़ डोमेन रहेगा (trinetra-8b846.web.app, trinetra-8b846.firebaseapp.com), इसलिए Firebase की बाकी सेवाएँ नहीं लगेंगी।

| कुंजी | काम | कहाँ रहेगी |
|---|---|---|
| OWNER_EMAIL | मालिक पहचान, सब मुफ़्त | Server-only |
| APPWRITE_ENDPOINT | Appwrite पता | Client-safe |
| APPWRITE_PROJECT_ID | Appwrite प्रोजेक्ट पहचान | Client-safe |
| APPWRITE_API_KEY | Appwrite सर्वर पहुँच | Server-only |
| APPWRITE_DATABASE_ID | प्रोफ़ाइल document वाला database | Server-only |
| APPWRITE_USERS_COLLECTION_ID | प्रोफ़ाइल collection | Server-only |
| APPWRITE_POSTS/COMMENTS/REACTIONS/STORIES/PRODUCTS/GROUPS/COMPLAINTS_COLLECTION_ID | सोशल collections | Server-only |
| APPWRITE_MEDIA_BUCKET_ID | मीडिया स्टोरेज bucket | Server-only |
| CLOUDFLARE_R2_ACCOUNT_ID / BUCKET | R2 स्टोरेज पहचान | Server-only |
| CLOUDFLARE_R2_ACCESS_KEY_ID / SECRET_ACCESS_KEY | R2 पहुँच | Server-only |
| CLOUDFLARE_API_TOKEN | Cloudflare डिप्लॉय/WAF | Server-only (CI) |
| CLOUDFLARE_WORKER_URL | Worker पता | Client-safe |
| RENDER_API_KEY | Render प्रबंधन | Server-only (CI) |
| RENDER_DEPLOY_HOOK | Render डिप्लॉय (सिर्फ़ realtime सेवा) | Server-only (CI) |
| MONGODB_URI | डेटाबेस (यदि उपयोग हो) | Server-only |
| JWT_SECRET | टोकन हस्ताक्षर | Server-only |
| SENTRY_DSN | क्रैश रिपोर्ट | Client-safe (DSN गुप्त नहीं होता) |
| LOGROCKET_APP_ID | सेशन विश्लेषण | Client-safe |
| ZEGOCLOUD_APP_ID | कॉल/लाइव पहचान | Client-safe |
| ZEGOCLOUD_APP_SIGN | कॉल टोकन बनाना | Server-only |
| GEMINI_API_KEY | AI | Server-only |
| OPENAI_API_KEY | AI | Server-only |
| META_API_KEY | AI | Server-only |
| DEEPSEEK_API_KEY | AI | Server-only |
| MANUS_API_KEY | AI | Server-only |
| EMERGENT_API_KEY | AI | Server-only |
| GROQ_API_KEY | AI | Server-only |
| GOOGLE_CLOUD_TRANSLATION | अनुवाद | Server-only |
| PAYU_MERCHANT_KEY | भुगतान | Server-only |
| BRAINTREE_TOKEN | भुगतान | Server-only |
| PAYPAL_CLIENT_ID | भुगतान पहचान | Client-safe |
| PAYPAL_SECRET | भुगतान | Server-only |
| PADDLE_KEY | भुगतान | Server-only |
| ADYEN_KEY | भुगतान | Server-only |
| APPLOVIN_SDK_KEY | विज्ञापन (AppLovin) | Client-safe (SDK key) |
| ADMOB_APP_ID_ANDROID / IOS | विज्ञापन (AdMob) | Client-safe |
| META_ADS_APP_ID | विज्ञापन (Meta Ads) | Client-safe |
| READY_PLAYER_ME_APP_ID | 3D अवतार | Client-safe |
| GH_PAT_TOKEN | GitHub स्वचालन | Server-only (CI) |
| GOOGLE_VERIFICATION | साइट सत्यापन | Client-safe |
| APPWRITE_CONNECTIONS/CONVERSATIONS/MESSAGES/CHAT_SETTINGS/WALLET/PAYMENTS/AI_USAGE/ALERTS_COLLECTION_ID | Phase 4 collections | Server-only |
| RENDER_REALTIME_URL | Render realtime सेवा पता | Client-safe |
| PAYU_MERCHANT_SALT | PayU hash | Server-only |
| PAYU_BASE_URL / SUCCESS_URL / FAILURE_URL | PayU पता | Server-only |
| BRAINTREE_MERCHANT_ID / PUBLIC_KEY / PRIVATE_KEY | Braintree | Server-only |
| PAYPAL_BASE_URL / WEBHOOK_ID | PayPal | Server-only |
| PADDLE_API_KEY (alias PADDLE_KEY) | Paddle | Server-only |
| PADDLE_PRICE_ID (+ प्रति योजना PADDLE_PRICE_ID_<PLAN>) | Paddle catalog मूल्य | Server-only |
| PADDLE_BASE_URL / WEBHOOK_SECRET | Paddle | Server-only |
| ADYEN_API_KEY (alias ADYEN_KEY) | Adyen | Server-only |
| ADYEN_MERCHANT_ACCOUNT / BASE_URL / RETURN_URL | Adyen | Server-only |
| ADYEN_HMAC_KEY | Adyen webhook जाँच | Server-only |
| ADMOB_BANNER/INTERSTITIAL/REWARDED (Android/iOS) | AdMob इकाई ID | Client-safe |
| META_ADS_PLACEMENT_ID | Meta Ads placement | Client-safe |
| GEMINI/OPENAI/DEEPSEEK/GROQ_MODEL | AI मॉडल नाम | Server-only |
| META_AI/MANUS/EMERGENT_BASE_URL + MODEL | AI provider पता | Server-only |
| GOOGLE_CLOUD_TRANSLATION_API_KEY | अनुवाद (alias) | Server-only |

नोट: Crashlytics Firebase की सेवा है — Firebase सिर्फ़ डोमेन रहेगा, इसलिए क्रैश रिपोर्ट के लिए Sentry रहेगा, Crashlytics नहीं लगेगा। Plaid और Cast बाद के चरण में तभी लगेंगे जब उनका असली उपयोग तय होगा; बिना काम की कुंजी कोड में नहीं डाली जाएगी।

## पाठ वाले exact नाम (AWS छोड़कर सब)

पाठ में लिखे 35 exact नाम `.env.example` में वैसे ही हैं। जो नाम पहले से थे वे duplicate नहीं किए गए; नीचे वे exact नाम हैं जो alias के साथ-साथ जोड़े गए हैं:

| exact नाम | alias / संबंध | कहाँ रहेगी |
|---|---|---|
| APPLOVIN_MAX | APPLOVIN_SDK_KEY का exact नाम | Client-safe (SDK key) |
| ADMOB | ADMOB_APP_ID_ANDROID / IOS और इकाई ID का exact नाम | Client-safe |
| META_ADS | META_ADS_APP_ID / META_ADS_PLACEMENT_ID का exact नाम | Client-safe |
| LOGROCKET | LOGROCKET_APP_ID का exact नाम | Client-safe |
| READY_PLAYER_ME | READY_PLAYER_ME_APP_ID का exact नाम | Client-safe |
| FIREBASE_CONFIG | Firebase सिर्फ़ डोमेन के लिए | Server-only (CI) |
| FIREBASE_SERVICE_ACCOUNT | Firebase सिर्फ़ डोमेन डिप्लॉय के लिए | Server-only (CI) |
| CRASHLYTICS | Firebase सेवा है; Firebase सिर्फ़ डोमेन है, इसलिए क्रैश के लिए Sentry रहेगा, यह नाम सिर्फ़ पाठ के अनुसार दर्ज है | Server-only |
| PLAID_FLUTTER | बैंक जोड़ना, असली उपयोग तय होने पर | Server-only |
| CAST | कास्टिंग, असली उपयोग तय होने पर | Client-safe |

बाकी exact नाम (SENTRY_DSN, ZEGOCLOUD_APP_ID, ZEGOCLOUD_APP_SIGN, GEMINI_API_KEY, OPENAI_API_KEY, META_API_KEY, DEEPSEEK_API_KEY, MANUS_API_KEY, EMERGENT_API_KEY, PAYU_MERCHANT_KEY, BRAINTREE_TOKEN, PAYPAL_CLIENT_ID, PADDLE_KEY, ADYEN_KEY, PAYPAL_SECRET, GH_PAT_TOKEN, GOOGLE_VERIFICATION, GROQ_API_KEY, MONGODB_URI, GOOGLE_CLOUD_TRANSLATION, CLOUDFLARE_API_TOKEN, APPWRITE_PROJECT_ID, APPWRITE_API_KEY, RENDER_API_KEY, RENDER_DEPLOY_HOOK) ऊपर वाली तालिका में पहले से वैसे ही लिखे हैं।
