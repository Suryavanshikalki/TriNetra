# TriNetra Roadmap — Blueprint का चरण-दर-चरण नक्शा

सच का नियम: जो बना है वही "बना" लिखा है। बाकी सब "बाकी" है, डमी को असली नहीं कहा जाएगा।

## Phase 1 — नींव (यह चरण, बना है)
- साफ़ नया codebase: `backend/`, `web/`, `app/`, `docs/` — node_modules रिपॉज़िटरी में नहीं।
- Backend API (Node, बिना बाहरी निर्भरता): `/api/health`, `/api/plans` (ब्लूप्रिंट के असली मूल्य), `/api/entitlement` (मालिक = सत्यापित Gmail = ₹0, बाकी = मूल्य)। टेस्ट पास।
- Web पन्ना: OS पहचानकर डाउनलोड हब (नकली लिंक नहीं), सर्वर से असली मूल्य, मालिक नियम की जाँच।
- Flutter ऐप की नींव: सही pubspec, नेविगेशन (Home, Reels, Friends, Dashboard, Notifications, Profile), योजनाओं की असली सूची, मालिक नियम का कोड।
- कुंजियों का नक्शा (docs/KEYS.md), AWS हटाया गया, Firebase सिर्फ़ डोमेन।

## Phase 2 — लॉगिन और प्रोफ़ाइल (कोड बना है, Appwrite सेटअप बाकी)
- बना है: Appwrite ईमेल register/login/logout/me, सर्वर पर session
  सत्यापन, मालिक पहचान सिर्फ़ सत्यापित ईमेल से, प्रोफ़ाइल
  (Bio/फोटो/कवर URL/स्टेटस/ऐप लॉक) Appwrite document से,
  म्यूचुअल कनेक्शन नियम (follow/accept/unfollow पर msg-call बंद/
  block) शुद्ध logic + टेस्ट। Web और Flutter दोनों में असली
  login/profile फ़ॉर्म। Config न हो तो साफ़ 503, नकली लॉगिन नहीं।
- बाकी (सेटअप पर निर्भर): Appwrite project + database/collection
  बनाना और server env भरना (README में चरण लिखे हैं)।
- बाकी (अगला काम): ईमेल सत्यापन/पासवर्ड रीसेट फ़्लो, मोबाइल OTP,
  Google/Apple/Microsoft/Facebook/Instagram/X लॉगिन — हर प्रदाता का
  अलग developer सेटअप लगेगा। GitHub लॉगिन सिर्फ़ AI सेक्शन के लिए।
- बाकी: कनेक्शन state को Appwrite में सहेजना (अभी नियम logic-only
  है, evaluate endpoint `persisted:false` साफ़ कहता है), प्रोफ़ाइल
  फोटो अपलोड (अभी URL है; अपलोड Phase 3 media के साथ)।

## Phase 3 — सोशल (कोड बना है, Appwrite collections सेटअप बाकी)
- बना है: पोस्ट CRUD, फ़ीड, रील्स, कमेंट, रिएक्शन (गिनती के साथ),
  स्टोरी 24 घंटे (पुरानी अपने आप छुपती है), मार्केटप्लेस
  (विवरण/आकार/रंग/गुणवत्ता/मात्रा/सामग्री/मूल्य/रेटिंग), ग्रुप
  (सामान्य और शिकायत प्रकार अलग), शिकायत दर्ज + श्रेणी + स्तर
  ट्रैकिंग (local→MLA→CM→PM→सिविल कोर्ट→हाई कोर्ट→सुप्रीम कोर्ट→
  अंतरराष्ट्रीय), हल करना। बाहर किसी अधिकारी को कुछ नहीं भेजा
  जाता (`externalSent:false` साफ़ लिखा है); AI का इंसान बनकर कॉल
  करना नहीं बनेगा।
- अपलोड सीमा नियम असली कोड में: मुफ़्त फोटो/PDF 3 MB, वीडियो
  50 MB; ₹399 पर असीमित; उन्नत एडिट ₹199; मालिक के लिए सब मुफ़्त।
  मीडिया अपलोड Appwrite Storage bucket में जाता है, config न हो
  तो साफ़ 503। Cloudflare R2 के env नाम तैयार हैं, R2 अपलोड बाद में।
- Web और Flutter दोनों में feed/create-post/reels/marketplace
  स्क्रीन backend API से चलती हैं, त्रुटि सच दिखती है।
- बाकी: लाइव, इन-ऐप वीडियो/PDF प्लेयर, एडिट/म्यूज़िक संपादक,
  पेज, chunked बड़ी फ़ाइल अपलोड, subscription की भुगतान से असली
  जाँच (Phase 4), Appwrite collections/bucket बनाना (सेटअप)।

## Phase 4 — मैसेंजर, कॉल, अर्थव्यवस्था, AI (कोड बना है, सेटअप बाकी)
- बना है: कनेक्शन state Appwrite में सहेजना (follow/accept/unfollow/
  block), मैसेंजर (सिर्फ़ म्यूचुअल — unfollow/block पर संदेश तुरंत बंद),
  ग्रुप बातचीत, चैट सेटिंग (थीम/वॉलपेपर/कॉल ऑन-ऑफ़/संदेश ऑन-ऑफ़),
  Kalki प्रसारण (सबको दिखता है) और मालिक को निजी संदेश (सिर्फ़ वह
  उपयोगकर्ता और मालिक देखते हैं — छुपा सुनना नहीं है)।
- कॉल: ZEGOCLOUD env + सर्वर पर टोकन संरचना, Render realtime URL।
  सच: Zego का आधिकारिक token04 SDK से बनेगा, वह सेटअप बाकी है;
  अभी का टोकन हमारी realtime परत के लिए है, Zego रूम खुलने का
  दावा नहीं है। Config न हो तो साफ़ 503।
- वॉलेट: बैलेंस/इतिहास Appwrite से, मालिक द्वारा कमाई क्रेडिट,
  payout अनुरोध (राशि hold होती है, बैंक ट्रांसफ़र अभी नहीं होता —
  साफ़ लिखा है)। Revenue split असली logic: Free 70/30, Paid 25/75,
  Paid+Monetization 100% उपयोगकर्ता, Pro 30/70।
- भुगतान 4 माध्यम, हर एक का अलग adapter: PayU (दस्तावेज़ वाला
  sha512 hash + response hash जाँच), Braintree+PayPal (PayPal Orders
  API संरचना, approval लिंक; Braintree client-token SDK सेटअप बाकी),
  Paddle (transaction + webhook HMAC), Adyen (checkout session +
  webhook HMAC)। मालिक के लिए भुगतान पूरी तरह skip (₹0), बाकी के
  लिए चेकआउट बनता है — यहाँ कोई असली चार्ज नहीं होता, पैसा माध्यम
  के पन्ने पर कटेगा। हर माध्यम का merchant खाता + env सेटअप चाहिए।
- विज्ञापन config endpoint: AppLovin/AdMob/Meta के सिर्फ़ client-safe
  ID बाहर जाते हैं, गुप्त कुंजी कभी नहीं।
- AI मोड A/B/C + OS Tier: क्रेडिट नियम ब्लूप्रिंट अनुसार (chatbot
  रोज़ 8 मुफ़्त, agentic पहली बार 20 मुफ़्त फिर 300 क्रेडिट ₹2,999,
  super 900 क्रेडिट ₹9,999, OS 5,000 क्रेडिट ₹79,999, मालिक असीमित
  मुफ़्त)। Provider routing सर्वर पर: Gemini/OpenAI/DeepSeek/Groq
  असली API संरचना, Meta/Manus/Emergent base-URL env से। कोई provider
  सेटअप न हो तो साफ़ 503, नकली AI जवाब कभी नहीं। Client के कहने पर
  subscription नहीं खुलता।
- अनुवाद Google Cloud Translation से, config न हो तो 503।
- आपदा चेतावनी: स्थान अनुसार सूची, 1–2 दिन पहले की चेतावनी का
  lead-time हिसाब, सिर्फ़ दर्ज किए गए असली स्रोत वाले alert —
  नकली alert कभी नहीं। Alert डालना सिर्फ़ मालिक कर सकता है;
  आधिकारिक स्रोत (IMD आदि) से स्वतः लाना सेटअप बाकी है।
- Web और Flutter दोनों में messenger/wallet/AI स्क्रीन backend से
  चलती हैं, त्रुटि सच दिखती है।
- बाकी: Appwrite Phase 4 collections बनाना, हर gateway/provider का
  खाता व env, Zego token04 SDK, कॉल अनुवाद, payout बैंक ट्रांसफ़र,
  subscription की भुगतान-record से असली जाँच।

## Phase 5 — बिल्ड, CI, डिप्लॉय, सेटिंग्स (कोड बना है, सेटअप बाकी)
- बना है: `.github/workflows/ci.yml` (backend tests + web check +
  AWS नहीं है इसकी जाँच), `.github/workflows/build.yml` (Android
  APK/AAB, iOS no-codesign, Web, Windows, macOS, Linux matrix;
  platform folders CI में generate, lib/pubspec बचाकर; dart-define
  में सिर्फ़ public config, secret बिल्कुल नहीं)।
- बना है: `firebase.json` (hosting, सिर्फ़ डोमेन), `wrangler.toml`
  (Cloudflare Pages/R2, सिर्फ़ नाम), `render.yaml` (backend/realtime
  service, env सिर्फ़ नाम), `docs/DEPLOY.md` (Appwrite collections,
  Cloudflare, Firebase डोमेन, Render, GitHub Secrets नाम, store सच)।
- बना है: blueprint menu/settings web + Flutter में (Home, Reels,
  Friends, Dashboard, Notifications, Profile + Messenger, AI,
  Wallet, Marketplace, Menu)। भाषा, dark mode, notifications,
  audience, active status, media quality असली backend
  `/api/settings` से Appwrite में सहेजते हैं। बाकी sections पर साफ़
  "setup baki" लिखा है, नकली toggle सफलता नहीं है।
- बना है: SVG logo (तीन आँख) `assets/logo.svg`, वेब में लगा है।
- पाठ वाले exact key नाम (AWS छोड़कर 35) `.env.example` में वैसे ही
  हैं, duplicate नहीं; alias के साथ exact नाम भी हैं (docs/KEYS.md)।
- कुल tests: 41/41 pass।
- सेटअप बाकी (checklist docs/DEPLOY.md में): Appwrite project +
  collections + bucket, Render/Cloudflare/Firebase deploy, GitHub
  Secrets/Variables भरना, हर payment/AI/ads provider का खाता,
  store developer खाते (fees), signing, privacy policy,
  screenshots और store review। Store मंज़ूरी की गारंटी नहीं है।
- बाकी प्लेटफ़ॉर्म (HarmonyOS, KaiOS, TV आदि) हर प्लेटफ़ॉर्म की अलग
  शर्तों के अनुसार बाद में; एक साथ सबका वादा नहीं।

## हर चरण का नियम
- जो बटन दिखेगा वह काम करेगा, नहीं तो वह बटन ही नहीं दिखेगा।
- गुप्त कुंजी सिर्फ़ सर्वर पर, ऐप में कभी नहीं।
- मालिक (सत्यापित Gmail) के लिए सब मुफ़्त, बाकी सबके लिए ब्लूप्रिंट वाला मूल्य।
