// TriNetra web — Phase 2. Real behaviour:
// 1) OS detection for the download hub (builds arrive in Phase 5,
//    no fake download links are shown).
// 2) Plans/pricing loaded live from the backend API.
// 3) Real register/login/logout + profile via backend -> Appwrite.
//    Errors are shown honestly; no fake login success.

const API_BASE = 'https://trinetra-umys.onrender.com';

// Language select: every ISO 639-1 language, English name + code.
// UI text stays English; the choice is saved on this device and,
// once logged in, in account settings (shown again in Settings).
const LANGUAGES = [["ab", "Abkhazian"], ["aa", "Afar"], ["af", "Afrikaans"], ["ak", "Akan"], ["tw", "Akan"], ["sq", "Albanian"], ["am", "Amharic"], ["ar", "Arabic"], ["an", "Aragonese"], ["hy", "Armenian"], ["as", "Assamese"], ["av", "Avaric"], ["ae", "Avestan"], ["ay", "Aymara"], ["az", "Azerbaijani"], ["bm", "Bambara"], ["bn", "Bangla"], ["ba", "Bashkir"], ["eu", "Basque"], ["be", "Belarusian"], ["bi", "Bislama"], ["bs", "Bosnian"], ["br", "Breton"], ["bg", "Bulgarian"], ["my", "Burmese"], ["ca", "Catalan"], ["ch", "Chamorro"], ["ce", "Chechen"], ["zh", "Chinese"], ["cu", "Church Slavic"], ["cv", "Chuvash"], ["kw", "Cornish"], ["co", "Corsican"], ["cr", "Cree"], ["hr", "Croatian"], ["cs", "Czech"], ["da", "Danish"], ["dv", "Divehi"], ["nl", "Dutch"], ["dz", "Dzongkha"], ["en", "English"], ["eo", "Esperanto"], ["et", "Estonian"], ["ee", "Ewe"], ["fo", "Faroese"], ["fj", "Fijian"], ["tl", "Filipino"], ["fi", "Finnish"], ["fr", "French"], ["ff", "Fula"], ["gl", "Galician"], ["lg", "Ganda"], ["ka", "Georgian"], ["de", "German"], ["el", "Greek"], ["gn", "Guarani"], ["gu", "Gujarati"], ["ht", "Haitian Creole"], ["ha", "Hausa"], ["he", "Hebrew"], ["hz", "Herero"], ["hi", "Hindi"], ["ho", "Hiri Motu"], ["hu", "Hungarian"], ["is", "Icelandic"], ["io", "Ido"], ["ig", "Igbo"], ["id", "Indonesian"], ["ia", "Interlingua"], ["ie", "Interlingue"], ["iu", "Inuktitut"], ["ik", "Inupiaq"], ["ga", "Irish"], ["it", "Italian"], ["ja", "Japanese"], ["jv", "Javanese"], ["kl", "Kalaallisut"], ["kn", "Kannada"], ["kr", "Kanuri"], ["ks", "Kashmiri"], ["kk", "Kazakh"], ["km", "Khmer"], ["ki", "Kikuyu"], ["rw", "Kinyarwanda"], ["kv", "Komi"], ["kg", "Kongo"], ["ko", "Korean"], ["kj", "Kuanyama"], ["ku", "Kurdish"], ["ky", "Kyrgyz"], ["lo", "Lao"], ["la", "Latin"], ["lv", "Latvian"], ["li", "Limburgish"], ["ln", "Lingala"], ["lt", "Lithuanian"], ["lu", "Luba-Katanga"], ["lb", "Luxembourgish"], ["mk", "Macedonian"], ["mg", "Malagasy"], ["ms", "Malay"], ["ml", "Malayalam"], ["mt", "Maltese"], ["gv", "Manx"], ["mi", "Māori"], ["mr", "Marathi"], ["mh", "Marshallese"], ["mn", "Mongolian"], ["na", "Nauru"], ["nv", "Navajo"], ["ng", "Ndonga"], ["ne", "Nepali"], ["nd", "North Ndebele"], ["se", "Northern Sami"], ["no", "Norwegian"], ["nb", "Norwegian Bokmål"], ["nn", "Norwegian Nynorsk"], ["ny", "Nyanja"], ["oc", "Occitan"], ["or", "Odia"], ["oj", "Ojibwa"], ["om", "Oromo"], ["os", "Ossetic"], ["pi", "Pali"], ["ps", "Pashto"], ["fa", "Persian"], ["pl", "Polish"], ["pt", "Portuguese"], ["pa", "Punjabi"], ["qu", "Quechua"], ["mo", "Romanian"], ["ro", "Romanian"], ["rm", "Romansh"], ["rn", "Rundi"], ["ru", "Russian"], ["sm", "Samoan"], ["sg", "Sango"], ["sa", "Sanskrit"], ["sc", "Sardinian"], ["gd", "Scottish Gaelic"], ["sr", "Serbian"], ["sn", "Shona"], ["ii", "Sichuan Yi"], ["sd", "Sindhi"], ["si", "Sinhala"], ["sk", "Slovak"], ["sl", "Slovenian"], ["so", "Somali"], ["nr", "South Ndebele"], ["st", "Southern Sotho"], ["es", "Spanish"], ["su", "Sundanese"], ["sw", "Swahili"], ["ss", "Swati"], ["sv", "Swedish"], ["ty", "Tahitian"], ["tg", "Tajik"], ["ta", "Tamil"], ["tt", "Tatar"], ["te", "Telugu"], ["th", "Thai"], ["bo", "Tibetan"], ["ti", "Tigrinya"], ["to", "Tongan"], ["ts", "Tsonga"], ["tn", "Tswana"], ["tr", "Turkish"], ["tk", "Turkmen"], ["uk", "Ukrainian"], ["ur", "Urdu"], ["ug", "Uyghur"], ["uz", "Uzbek"], ["ve", "Venda"], ["vi", "Vietnamese"], ["vo", "Volapük"], ["wa", "Walloon"], ["cy", "Welsh"], ["fy", "Western Frisian"], ["wo", "Wolof"], ["xh", "Xhosa"], ["yi", "Yiddish"], ["yo", "Yoruba"], ["za", "Zhuang"], ["zu", "Zulu"]];
const LANGUAGE_KEY = 'trinetra-language';
const DEFAULT_LANGUAGE = 'en';
const isSupportedLanguage = (code) => LANGUAGES.some(([c]) => c === code);
function getLanguage() {
  const saved = localStorage.getItem(LANGUAGE_KEY);
  return isSupportedLanguage(saved) ? saved : DEFAULT_LANGUAGE;
}
function setLanguage(code, { save = true } = {}) {
  const language = isSupportedLanguage(code) ? code : DEFAULT_LANGUAGE;
  if (save) localStorage.setItem(LANGUAGE_KEY, language);
  document.documentElement.lang = language;
  for (const id of ['login-language', 'settings-language']) {
    const select = document.getElementById(id);
    if (select) select.value = language;
  }
  return language;
}
function fillLanguageSelects() {
  const options = LANGUAGES.map(([code, name]) =>
    `<option value="${code}">${name} (${code})</option>`).join('');
  for (const id of ['login-language', 'settings-language']) {
    const select = document.getElementById(id);
    if (!select) continue;
    select.innerHTML = options;
    select.addEventListener('change', async () => {
      const language = setLanguage(select.value);
      if (getToken()) {
        try {
          await api('/api/settings', { method: 'PUT', auth: true, body: { language } });
          document.getElementById('settings-result').textContent = 'Settings saved.';
        } catch (e) {
          document.getElementById('settings-result').textContent =
            `Settings could not be saved: ${e.message}`;
        }
      }
    });
  }
  setLanguage(getLanguage(), { save: false });
}


// Sentry crash reporting (DSN backend se; na mile to chup-chaap band).
(function initSentry() {
  let dsn = null;
  fetch(`${API_BASE}/api/config/public`).then((r) => r.json())
    .then((j) => { dsn = j.sentryDsn || null; }).catch(() => {});
  function send(message, stack) {
    if (!dsn) return;
    try {
      const u = new URL(dsn);
      const pid = u.pathname.replace(/\//g, '');
      const eventId = [...crypto.getRandomValues(new Uint8Array(16))]
        .map((b) => b.toString(16).padStart(2, '0')).join('');
      const body = [
        JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString(), dsn }),
        JSON.stringify({ type: 'event', content_type: 'application/json' }),
        JSON.stringify({ event_id: eventId, timestamp: new Date().toISOString(), platform: 'javascript',
          level: 'error', logger: 'trinetra-web',
          exception: { values: [{ type: 'Error', value: String(message).slice(0, 1000) }] },
          extra: { stack: String(stack || '').slice(0, 2000), url: location.href } }),
      ].join('\n');
      fetch(`${u.protocol}//${u.host}/api/${pid}/envelope/`, { method: 'POST', keepalive: true,
        headers: { 'content-type': 'application/x-sentry-envelope',
          'x-sentry-auth': `Sentry sentry_version=7, sentry_client=trinetra-web/1.0, sentry_key=${u.username}` },
        body }).catch(() => {});
    } catch { /* Sentry band ho to app chalta rahe */ }
  }
  window.addEventListener('error', (e) => send(e.message, e.error?.stack));
  window.addEventListener('unhandledrejection', (e) => send(e.reason?.message || e.reason, e.reason?.stack));
  // Button/option kharab ho to malik ko suchna (aam user ko nahi dikhta).
  let lastButton = '';
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('button, a, [role="button"]');
    if (b) lastButton = (b.textContent || b.id || '').trim().slice(0, 80);
  }, true);
  window.reportButtonError = (message) => {
    try {
      fetch(`${API_BASE}/api/client-error`, { method: 'POST', keepalive: true,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ button: lastButton, path: location.pathname,
          message: String(message || '').slice(0, 500) }) }).catch(() => {});
    } catch { /* suchna na jaye to app chalta rahe */ }
  };
  window.addEventListener('error', (e) => window.reportButtonError(e.message));
  window.addEventListener('unhandledrejection', (e) => window.reportButtonError(e.reason?.message || e.reason));
})();

const PLATFORMS = [
  ['visionos','visionOS',/Vision|visionOS/i],['watchos','watchOS',/watchOS/i],
  ['tvos','tvOS',/AppleTV|tvOS/i],['wearos','Wear OS',/Wear OS/i],
  ['harmonyos','HarmonyOS',/HarmonyOS/i],['kaios','KaiOS',/KAIOS/i],
  ['tizen','Tizen',/Tizen/i],['webos','webOS',/Web0S|webOS/i],
  ['androidtv','Android TV',/Android TV|BRAVIA/i],['fireos','Fire OS',/AFT[A-Z]{2}/],
  ['chromeos','ChromeOS',/CrOS/i],['ipados','iPadOS',/iPad/i],
  ['ios','iOS',/iPhone|iPod/i],['android','Android',/Android/i],
  ['windows','Windows',/Windows/i],['macos','macOS',/Macintosh|Mac OS/i],
  ['linux','Linux',/Linux|X11/i],['web','Web / PWA',/./],
].map(([id,label,match])=>({id,label,match}));

function detectOs() {
  const ua = navigator.userAgent;
  return PLATFORMS.find((p) => p.match.test(ua)) ?? PLATFORMS.at(-1);
}

async function renderDownloads() {
  const detected = detectOs();
  document.getElementById('os-line').textContent =
    `Your device: ${detected.label} — its option is at the top.`;
  const list = document.getElementById('download-list');
  let rows = PLATFORMS.map((p) => ({...p, status:'', note:'', downloadUrl:null, detected:p.id===detected.id}));
  try {
    const r = await fetch(`${API_BASE}/api/platforms`);
    const j = await r.json();
    if (j.platforms?.length) rows = j.platforms;
  } catch { /* backend na ho to suchi phir bhi dikhegi */ }
  const ordered = [...rows].sort((a,b)=>Number(b.detected)-Number(a.detected));
  list.innerHTML = ordered.map((p) => `
    <li class="${p.detected ? 'detected' : ''}">
      <span>${p.label}</span>
      ${p.downloadUrl
        ? `<a href="${p.downloadUrl}" download>Download</a>`
        : `<span>${p.id === 'web' ? 'Running now' : (p.note || 'Build later')}</span>`}
    </li>`).join('');
}

const PERIOD_LABEL = { free: 'free', 'one-time': 'one-time', day: 'per day', month: 'per month', year: 'per year' };

async function loadPlans() {
  const box = document.getElementById('plans');
  try {
    const res = await fetch(`${API_BASE}/api/plans`);
    const { plans } = await res.json();
    box.innerHTML = plans.map((p) => `
      <article class="plan">
        <h3>${p.name}</h3>
        <p class="price">${p.priceInr === 0 ? '₹0' : '₹' + p.priceInr.toLocaleString('en-IN')}
          <small>/ ${PERIOD_LABEL[p.period] ?? p.period}</small></p>
        ${p.credits ? `<p>${p.credits} credits</p>` : ''}
        ${p.revenueShare ? `<p>Earnings: TriNetra ${p.revenueShare.trinetraPercent}% · user ${p.revenueShare.userPercent}%</p>` : ''}
        ${p.note ? `<p class="note">${p.note}</p>` : ''}
      </article>`).join('');
  } catch {
    box.innerHTML = '<p>Prices could not be loaded. Please try again later.</p>';
  }
}

// ---- Phase 2: real auth + profile (backend -> Appwrite) ----
const TOKEN_KEY = 'trinetra-session';
const getToken = () => sessionStorage.getItem(TOKEN_KEY);
const setToken = (t) => (t ? sessionStorage.setItem(TOKEN_KEY, t) : sessionStorage.removeItem(TOKEN_KEY));

function showAuthState(user, isOwner) {
  document.body.classList.toggle('logged-in', !!user);
  document.getElementById('menu-section').hidden = !user;
  document.getElementById('profile-section').hidden = !user;
  const out = document.getElementById('auth-result');
  if (user) {
    out.textContent = isOwner
      ? `Logged in: ${user.email} — owner recognised, everything is free for you.`
      : `Logged in: ${user.email}`;
  }
}

async function api(path, { method = 'GET', body, auth = false } = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(auth && getToken() ? { authorization: `Bearer ${getToken()}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const missing = data.missing ? ` (missing: ${data.missing.join(', ')})` : '';
    throw new Error((data.message || data.error || `HTTP ${res.status}`) + missing);
  }
  return data;
}

async function loadProfile() {
  const { profile } = await api('/api/profile', { auth: true });
  document.getElementById('profile-bio').value = profile.bio || '';
  document.getElementById('profile-photo').value = profile.photoUrl || '';
  document.getElementById('profile-cover').value = profile.coverUrl || '';
  document.getElementById('profile-status').value = profile.status || '';
  document.getElementById('profile-applock').checked = profile.appLock === true;
}

async function doAuth(mode) {
  const out = document.getElementById('auth-result');
  const email = document.getElementById('auth-email').value.trim();
  const password = document.getElementById('auth-password').value;
  const name = email.split('@')[0];
  out.textContent = mode === 'register' ? 'Creating account…' : 'Logging in…';
  try {
    const data = await api(`/api/auth/${mode}`, {
      method: 'POST',
      body: mode === 'register' ? { email, password, name } : { email, password },
    });
    setToken(data.sessionSecret);
    if (localStorage.getItem(LANGUAGE_KEY)) {
      try {
        await api('/api/settings', { method: 'PUT', auth: true, body: { language: getLanguage() } });
      } catch { /* choice stays saved on this device */ }
    }
    showAuthState(data.user, data.isOwner);
    await loadProfile().catch((e) => {
      document.getElementById('profile-result').textContent = `Profile could not be loaded: ${e.message}`;
    });
  } catch (e) {
    out.textContent = `Failed: ${e.message}`;
  }
}

document.getElementById('auth-form').addEventListener('submit', (event) => {
  event.preventDefault();
  doAuth('login');
});
document.getElementById('register-btn').addEventListener('click', () => doAuth('register'));
document.getElementById('logout-btn').addEventListener('click', async () => {
  try { await api('/api/auth/logout', { method: 'POST', body: {}, auth: true }); } catch { /* token cleared anyway */ }
  setToken(null);
  showAuthState(null, false);
  document.getElementById('auth-result').textContent = 'Logged out.';
});

document.getElementById('profile-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const out = document.getElementById('profile-result');
  out.textContent = 'Saving…';
  try {
    await api('/api/profile', {
      method: 'PUT',
      auth: true,
      body: {
        bio: document.getElementById('profile-bio').value,
        photoUrl: document.getElementById('profile-photo').value,
        coverUrl: document.getElementById('profile-cover').value,
        status: document.getElementById('profile-status').value,
        appLock: document.getElementById('profile-applock').checked,
      },
    });
    out.textContent = 'Profile saved.';
  } catch (e) {
    out.textContent = `Could not save: ${e.message}`;
  }
});

async function createAvatar(tier) {
  const out = document.getElementById('avatar-result');
  out.textContent = tier === 'premium'
    ? 'Creating premium three.ws session…'
    : 'Creating free three.ws session…';
  try {
    const data = await api('/api/avatar/session', { method: 'POST', body: { tier }, auth: true });
    out.innerHTML = '';
    const link = document.createElement('a');
    link.href = data.sessionUrl;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = 'Create your avatar on three.ws (new window)';
    out.appendChild(link);
  } catch (e) {
    out.textContent = `Avatar could not be created: ${e.message}`;
  }
}
document.getElementById('avatar-free-button').addEventListener('click', () => createAvatar('free'));
document.getElementById('avatar-premium-button').addEventListener('click', () => createAvatar('premium'));

// Restore session on page load, verifying with the server (not trusting storage).
if (getToken()) {
  api('/api/auth/me', { auth: true })
    .then(async (data) => { showAuthState(data.user, data.isOwner); await loadProfile(); })
    .catch(() => { setToken(null); showAuthState(null, false); });
}

renderDownloads();
loadPlans();

// ---- Phase 3: feed / stories / reels / marketplace / complaints ----
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));


// ---- In-app media viewer + har post/message par anuvaad ----
// Sab kuchh TriNetra ke andar khulta hai, dusre app me jana nahi padta.
const MEDIA_EXT = {
  image: ['jpg','jpeg','png','gif','webp','bmp','svg','avif','heic','heif'],
  video: ['mp4','webm','mov','mkv','avi','m4v','3gp','mpeg','mpg'],
  audio: ['mp3','wav','ogg','m4a','aac','flac','opus','amr'],
  pdf: ['pdf'],
  doc: ['doc','docx','txt','md','rtf','odt','xls','xlsx','csv','ppt','pptx','json'],
};
function detectMediaType(url, declared) {
  const d = String(declared ?? '').toLowerCase();
  if (['image','video','audio','pdf','doc'].includes(d)) return d;
  const ext = String(url ?? '').split(/[?#]/)[0].split('.').pop().toLowerCase();
  for (const [type, exts] of Object.entries(MEDIA_EXT)) {
    if (exts.includes(ext)) return type;
  }
  return 'other';
}
const MEDIA_LABEL = { image: 'Photo', video: 'Video', audio: 'Audio', pdf: 'PDF', doc: 'Document', other: 'File' };

function closeMediaViewer() {
  const viewer = document.getElementById('media-viewer');
  viewer.hidden = true;
  document.getElementById('media-viewer-body').innerHTML = ''; // video/audio band
  document.body.style.overflow = '';
}
document.getElementById('media-viewer-close').addEventListener('click', closeMediaViewer);
document.getElementById('media-viewer').addEventListener('click', (e) => {
  if (e.target.id === 'media-viewer') closeMediaViewer();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMediaViewer(); });

// Download browser ke download folder me save hota hai (phone memory).
// Cross-origin file par seedha download attribute kaam nahi karta, isliye
// file laakar blob se save karte hain. Na ho paye to sach bata kar seedha
// link dete hain, nakli "save ho gaya" nahi kehte.
document.getElementById('media-viewer-download').addEventListener('click', async (e) => {
  e.preventDefault();
  const url = e.currentTarget.dataset.url;
  const note = document.getElementById('media-viewer-note');
  if (!url) return;
  const fileName = decodeURIComponent(url.split(/[?#]/)[0].split('/').pop() || 'trinetra-file');
  note.textContent = 'Downloading…';
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
    note.textContent = `File saved to your downloads folder: ${fileName}`;
  } catch (err) {
    note.innerHTML = `Direct download failed: ${esc(err.message)}. ` +
      `<a href="${esc(url)}" target="_blank" rel="noopener">Open the file and save it from there</a>`;
  }
});

async function openMediaViewer(url, declaredType, title) {
  const type = detectMediaType(url, declaredType);
  const viewer = document.getElementById('media-viewer');
  const body = document.getElementById('media-viewer-body');
  const note = document.getElementById('media-viewer-note');
  document.getElementById('media-viewer-title').textContent =
    `${MEDIA_LABEL[type]}${title ? ' · ' + title : ''}`;
  const dl = document.getElementById('media-viewer-download');
  dl.href = url;
  dl.dataset.url = url;
  note.textContent = '';
  body.innerHTML = '<p>Loading…</p>';
  viewer.hidden = false;
  document.body.style.overflow = 'hidden';
  try {
    if (type === 'image') {
      body.innerHTML = `<img src="${esc(url)}" alt="${esc(title || 'Photo')}">`;
    } else if (type === 'video' || type === 'audio') {
      body.innerHTML = `<${type} src="${esc(url)}" controls autoplay playsinline></${type}>` + dubControlsHtml(url);
    } else if (type === 'pdf') {
      body.innerHTML = `<iframe src="${esc(url)}" title="PDF"></iframe>` + fileTranslateHtml(url);
      note.textContent = 'The PDF is open here. If you cannot see it, use the download button above.';
    } else if (type === 'doc' && /\.(txt|md|csv|json)([?#]|$)/i.test(url)) {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      body.innerHTML = `<pre>${esc(text.slice(0, 100000))}</pre>` + fileTranslateHtml(url);
    } else {
      body.innerHTML = '<p>This file cannot be previewed inside the app. Download it with the button above — this page will stay here.</p>';
    }
  } catch (e) {
    body.innerHTML = `<p>Media could not be opened: ${esc(e.message)}. Try the download button above.</p>`;
  }
}

// Media button/thumbnail HTML; click par viewer khulta hai.
function mediaHtml(url, declaredType, title) {
  if (!url) return '';
  const type = detectMediaType(url, declaredType);
  const thumb = type === 'image'
    ? `<img class="media-thumb" src="${esc(url)}" alt="${esc(title || 'Photo')}" data-media="${esc(url)}" data-media-type="${type}" data-media-title="${esc(title || '')}">`
    : '';
  return `${thumb}<p><button type="button" data-media="${esc(url)}" data-media-type="${type}" data-media-title="${esc(title || '')}">▶ Open ${MEDIA_LABEL[type]} here</button></p>`;
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-media]');
  if (el) openMediaViewer(el.dataset.media, el.dataset.mediaType, el.dataset.mediaTitle);
});


// ---- Dubbing + file anuvaad (app ke andar player/reader) ----
// Video band awaaz me chalta hai, dub kiye tukde samay par bajte hain,
// anuvaadit subtitle neeche dikhta hai. Awaaz backend se aaye to wahi,
// warna phone/browser ki apni awaaz (speechSynthesis).
const viewerLanguage = () => getLanguage();
function dubControlsHtml(url) {
  return `<p><label>Language <input data-dub-lang value="${esc(viewerLanguage())}" size="4"></label>
    <button type="button" data-dub="${esc(url)}">🎙 Play with dubbing</button></p>
    <p data-dub-sub role="status"></p>`;
}
function fileTranslateHtml(url) {
  return `<p><label>Language <input data-file-lang value="${esc(viewerLanguage())}" size="4"></label>
    <button type="button" data-file-translate="${esc(url)}">🌐 Translate file</button></p>
    <pre data-file-out></pre>`;
}
const toBase64 = async (url) => {
  const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
  let bin = ''; for (let i = 0; i < buf.length; i += 32768) bin += String.fromCharCode(...buf.subarray(i, i + 32768));
  return btoa(bin);
};
document.addEventListener('click', async (e) => {
  const dubBtn = e.target.closest('[data-dub]');
  const fileBtn = e.target.closest('[data-file-translate]');
  try {
    if (dubBtn) {
      const box = dubBtn.closest('.media-viewer-body');
      const media = box.querySelector('video,audio');
      const sub = box.querySelector('[data-dub-sub]');
      sub.textContent = 'Creating dubbing…';
      const data = await api('/api/dub', { method: 'POST', auth: true, body: {
        audioBase64: await toBase64(dubBtn.dataset.dub),
        targetLanguage: box.querySelector('[data-dub-lang]').value.trim() || viewerLanguage() } });
      media.muted = true; media.currentTime = 0; media.play();
      for (const seg of data.segments) {
        setTimeout(() => {
          sub.textContent = seg.translatedText;
          if (seg.audioBase64) new Audio(`data:${seg.mimeType};base64,${seg.audioBase64}`).play();
          else if (window.speechSynthesis) speechSynthesis.speak(new SpeechSynthesisUtterance(seg.translatedText));
        }, seg.start * 1000);
      }
    }
    if (fileBtn) {
      const box = fileBtn.closest('.media-viewer-body');
      const out = box.querySelector('[data-file-out]');
      out.textContent = 'Translating…';
      const data = await api('/api/translate/file', { method: 'POST', auth: true, body: {
        fileBase64: await toBase64(fileBtn.dataset.fileTranslate),
        fileName: decodeURIComponent(fileBtn.dataset.fileTranslate.split(/[?#]/)[0].split('/').pop() || ''),
        targetLanguage: box.querySelector('[data-file-lang]').value.trim() || getLanguage() } });
      out.textContent = data.translatedText;
    }
  } catch (err) { alert(`Failed: ${err.message}`); }
});

// Har post/message ke neeche anuvaad button; backend /api/translate,
// error sach dikhta hai, nakli anuvaad nahi.
function translateHtml(text) {
  if (!text) return '';
  return `<p><button type="button" data-translate="${esc(text)}">🌐 Translate</button>
    <span class="translate-out" role="status"></span></p>`;
}
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-translate]');
  if (!btn) return;
  const out = btn.parentElement.querySelector('.translate-out');
  const target = getLanguage();
  btn.disabled = true;
  out.textContent = ' Translating…';
  try {
    const data = await api('/api/translate', { method: 'POST', auth: true,
      body: { text: btn.dataset.translate, targetLanguage: target } });
    out.textContent = ` ${data.translatedText}`;
  } catch (err) {
    out.textContent = ` Translation failed: ${err.message}`;
  } finally { btn.disabled = false; }
});

// Post/Reel card: reaction (like/love/haha/wow/sad/angry) + comment,
// dono backend ke asal raste se. Counts server se aate hain.
const REACTIONS = [['like','👍 Like'],['love','❤ Love'],['haha','😂 Haha'],
  ['wow','😮 Wow'],['sad','😢 Sad'],['angry','😡 Angry']];
function postCard(p) {
  return `<article class="plan post-card"><strong>${esc(p.authorName)}</strong>
    ${p.location ? `<small> · ${esc(p.location)}</small>` : ''}
    <p>${esc(p.text)}</p>
    ${mediaHtml(p.mediaUrl, p.mediaType, p.authorName)}
    ${translateHtml(p.text)}
    <div class="reaction-row">${REACTIONS.map(([t,label]) =>
      `<button type="button" data-react="${esc(p.id)}" data-react-type="${t}">${label}</button>`).join('')}
      <span data-react-counts="${esc(p.id)}" role="status"></span></div>
    <p><button type="button" data-comments-toggle="${esc(p.id)}">💬 View / write comments</button></p>
    <div data-comments-box="${esc(p.id)}" hidden>
      <div data-comments-list="${esc(p.id)}"><p>Loading…</p></div>
      <form data-comment-form="${esc(p.id)}">
        <label>Write a comment <input type="text" required placeholder="Say something"></label>
        <button type="submit">Comment</button>
      </form>
      <p data-comment-result="${esc(p.id)}" role="status"></p>
    </div></article>`;
}
document.addEventListener('click', async (e) => {
  const rBtn = e.target.closest('[data-react]');
  if (rBtn) {
    const out = document.querySelector(`[data-react-counts="${CSS.escape(rBtn.dataset.react)}"]`);
    try {
      const r = await api(`/api/posts/${rBtn.dataset.react}/reactions`,
        { method: 'POST', auth: true, body: { type: rBtn.dataset.reactType } });
      if (out) out.textContent = ' ' + REACTIONS
        .filter(([t]) => r.counts[t]).map(([t,label]) => `${label} ${r.counts[t]}`).join(' · ');
    } catch (err) { if (out) out.textContent = ` Failed: ${err.message}`; }
    return;
  }
  const tBtn = e.target.closest('[data-comments-toggle]');
  if (tBtn) {
    const id = tBtn.dataset.commentsToggle;
    const box = document.querySelector(`[data-comments-box="${CSS.escape(id)}"]`);
    box.hidden = !box.hidden;
    if (!box.hidden) loadComments(id);
  }
});
async function loadComments(postId) {
  const list = document.querySelector(`[data-comments-list="${CSS.escape(postId)}"]`);
  try {
    const { comments } = await api(`/api/posts/${postId}/comments`, { auth: true });
    list.innerHTML = comments.length ? comments.map((c) =>
      `<article class="plan"><strong>${esc(c.authorName)}</strong><p>${esc(c.text)}</p>${mediaHtml(c.mediaUrl, c.mediaType, c.authorName)}${translateHtml(c.text)}</article>`).join('')
      : '<p>No comments yet. Be the first to comment.</p>';
  } catch (err) { list.innerHTML = `<p>Comments could not be loaded: ${esc(err.message)}</p>`; }
}
document.addEventListener('submit', async (e) => {
  const form = e.target.closest('[data-comment-form]');
  if (!form) return;
  e.preventDefault();
  const postId = form.dataset.commentForm;
  const out = document.querySelector(`[data-comment-result="${CSS.escape(postId)}"]`);
  try {
    await api(`/api/posts/${postId}/comments`, { method: 'POST', auth: true,
      body: { text: form.querySelector('input').value } });
    form.reset();
    out.textContent = 'Comment posted.';
    loadComments(postId);
  } catch (err) { out.textContent = `Comment failed: ${err.message}`; }
});

async function loadSocial() {
  const show = (id, html) => { document.getElementById(id).innerHTML = html; };
  try {
    const { posts } = await api('/api/feed', { auth: true });
    show('feed', posts.length ? posts.map(postCard).join('')
      : '<p>No posts yet. Make the first post.</p>');
  } catch (e) { show('feed', `<p>Feed could not be loaded: ${esc(e.message)}</p>`); }
  try {
    const { stories } = await api('/api/stories', { auth: true });
    show('stories', stories.length ? stories.map((s) =>
      `<article class="plan"><strong>${esc(s.authorName)}'s story</strong>${mediaHtml(s.mediaUrl, s.mediaType, s.authorName)}${translateHtml(s.caption)}</article>`).join('')
      : '<p>No active stories yet.</p>');
  } catch (e) { show('stories', `<p>Stories could not be loaded: ${esc(e.message)}</p>`); }
  try {
    const { posts } = await api('/api/reels', { auth: true });
    show('reels', posts.length ? posts.map(postCard).join('')
      : '<p>No reels yet. Make the first reel.</p>');
  } catch (e) { show('reels', `<p>Reels could not be loaded: ${esc(e.message)}</p>`); }
  try {
    const { products } = await api('/api/marketplace/products', { auth: true });
    show('products', products.length ? products.map((p) => `
      <article class="plan"><h3>${esc(p.title)}</h3>
      <p>${esc(p.description)}</p>
      <p>₹${Number(p.priceInr).toLocaleString('en-IN')} · ${esc(p.size)} · ${esc(p.color)} · ${esc(p.material)}</p>
      <p>Seller: ${esc(p.sellerName)}</p></article>`).join('')
      : '<p>No items listed yet.</p>');
  } catch (e) { show('products', `<p>Marketplace could not be loaded: ${esc(e.message)}</p>`); }
  try {
    const { complaints } = await api('/api/complaints', { auth: true });
    show('complaints', complaints.length ? complaints.map((c) => `
      <article class="plan"><strong>${esc(c.title)}</strong>
      <p>Category: ${esc(c.category)} · Level: ${esc(c.level)} · Status: ${esc(c.status)}</p>
      <button type="button" data-escalate="${esc(c.id)}">Next level</button></article>`).join('')
      : '<p>No complaints yet.</p>');
    document.querySelectorAll('[data-escalate]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api(`/api/complaints/${btn.dataset.escalate}/escalate`,
            { method: 'POST', auth: true, body: {} });
          loadSocial();
        } catch (e) { btn.textContent = `Failed: ${e.message}`; }
      });
    });
  } catch (e) { show('complaints', `<p>Complaints could not be loaded: ${esc(e.message)}</p>`); }
}

const _showAuthState = showAuthState;
showAuthState = function (user, isOwner) {
  _showAuthState(user, isOwner);
  for (const id of ['social-section', 'market-section', 'complaint-section']) {
    document.getElementById(id).hidden = !user;
  }
  if (user) loadSocial();
};

document.getElementById('post-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const out = document.getElementById('post-result');
  try {
    await api('/api/posts', { method: 'POST', auth: true, body: {
      text: document.getElementById('post-text').value,
      mediaUrl: document.getElementById('post-media').value,
      mediaType: document.getElementById('post-kind').value === 'reel' ? 'video' : 'text',
      kind: document.getElementById('post-kind').value,
      location: document.getElementById('post-location').value,
    } });
    out.textContent = 'Posted.';
    loadSocial();
  } catch (e) { out.textContent = `Post failed: ${e.message}`; }
});

document.getElementById('product-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const out = document.getElementById('product-result');
  try {
    await api('/api/marketplace/products', { method: 'POST', auth: true, body: {
      title: document.getElementById('product-title').value,
      description: document.getElementById('product-desc').value,
      priceInr: Number(document.getElementById('product-price').value),
      size: document.getElementById('product-size').value,
      color: document.getElementById('product-color').value,
      material: document.getElementById('product-material').value,
    } });
    out.textContent = 'Item listed.';
    loadSocial();
  } catch (e) { out.textContent = `Listing failed: ${e.message}`; }
});

document.getElementById('complaint-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const out = document.getElementById('complaint-result');
  try {
    await api('/api/complaints', { method: 'POST', auth: true, body: {
      title: document.getElementById('complaint-title').value,
      category: document.getElementById('complaint-category').value,
    } });
    out.textContent = 'Complaint submitted. Nothing has been sent outside.';
    loadSocial();
  } catch (e) { out.textContent = `Submission failed: ${e.message}`; }
});

// ---- Phase 4: messenger / wallet / payments / AI / translate / alerts ----
async function loadPhase4() {
  const show = (id, html) => { document.getElementById(id).innerHTML = html; };
  try {
    const { messages } = await api('/api/messenger/owner/broadcast', { auth: true });
    show('owner-broadcast', messages.length ? messages.map((m) =>
      `<article class="plan"><strong>kalki</strong><p>${esc(m.text)}</p>${mediaHtml(m.mediaUrl, m.mediaType, 'kalki')}${translateHtml(m.text)}</article>`).join('')
      : '<p>No broadcasts yet.</p>');
  } catch (e) { show('owner-broadcast', `<p>Broadcast could not be loaded: ${esc(e.message)}</p>`); }
  try {
    const { conversations } = await api('/api/messenger/conversations', { auth: true });
    show('conversations', conversations.length ? conversations.map((c) =>
      `<p>${esc(c.type)} · ${esc(c.name || c.id)}</p>`).join('')
      : '<p>No conversations yet. A conversation starts after a mutual follow.</p>');
  } catch (e) { show('conversations', `<p>Conversations could not be loaded: ${esc(e.message)}</p>`); }
  try {
    const w = await api('/api/wallet', { auth: true });
    show('wallet', `<p>Balance: ₹${Number(w.balanceInr).toLocaleString('en-IN')} · ` +
      `Available: ₹${Number(w.availableInr).toLocaleString('en-IN')}</p>` +
      (w.transactions.length ? w.transactions.map((t) =>
        `<p>${esc(t.kind)} · ₹${Number(t.amountInr).toLocaleString('en-IN')} · ${esc(t.status)} · ${esc(t.source)}</p>`).join('')
        : '<p>No transactions yet.</p>'));
  } catch (e) { show('wallet', `<p>Wallet could not be loaded: ${esc(e.message)}</p>`); }
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(async (pos) => {
      try {
        const { alerts, note } = await api(
          `/api/disaster/alerts?lat=${pos.coords.latitude}&lng=${pos.coords.longitude}&radiusKm=100`,
          { auth: true });
        show('disaster-alerts', alerts.length ? alerts.map((a) =>
          `<article class="plan"><strong>${esc(a.title)}</strong>
           <p>${esc(a.description)}</p><p>${esc(a.advice)}</p>
           <p>Source: ${esc(a.source)} · Distance: ${esc(a.distanceKm)} km</p></article>`).join('')
          : `<p>${esc(note)}</p>`);
      } catch (e) { show('disaster-alerts', `<p>Alerts could not be loaded: ${esc(e.message)}</p>`); }
    }, () => {
      document.getElementById('disaster-alerts').innerHTML =
        '<p>Location permission was not given, so location alerts were not checked.</p>';
    });
  }
}

const _showAuthState4 = showAuthState;
showAuthState = function (user, isOwner) {
  _showAuthState4(user, isOwner);
  for (const id of ['messenger-section', 'wallet-section', 'ai-section']) {
    document.getElementById(id).hidden = !user;
  }
  if (user) loadPhase4();
};

document.getElementById('owner-message-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const out = document.getElementById('owner-message-result');
  try {
    await api('/api/messenger/owner/message', { method: 'POST', auth: true, body: {
      text: document.getElementById('owner-message-text').value } });
    out.textContent = 'Message sent to the owner. Only you and the owner can see it.';
  } catch (e) { out.textContent = `Message failed: ${e.message}`; }
});

document.getElementById('chat-settings-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const out = document.getElementById('chat-settings-result');
  try {
    await api('/api/messenger/settings', { method: 'PUT', auth: true, body: {
      theme: document.getElementById('chat-theme').value,
      msgEnabled: document.getElementById('chat-msg-enabled').checked,
      callEnabled: document.getElementById('chat-call-enabled').checked,
    } });
    out.textContent = 'Chat settings saved.';
  } catch (e) { out.textContent = `Settings could not be saved: ${e.message}`; }
});

document.getElementById('checkout-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const out = document.getElementById('checkout-result');
  try {
    const data = await api('/api/payments/checkout', { method: 'POST', auth: true, body: {
      planId: document.getElementById('checkout-plan').value.trim(),
      gateway: document.getElementById('checkout-gateway').value,
    } });
    if (data.status === 'owner-free' || data.status === 'free-plan') {
      out.textContent = 'This plan is free for you. No payment is needed.';
    } else if (data.checkout?.approveUrl || data.checkout?.checkoutUrl || data.checkout?.redirectUrl) {
      const url = data.checkout.approveUrl || data.checkout.checkoutUrl || data.checkout.redirectUrl;
      out.innerHTML = `Payment page is ready: <a href="${esc(url)}" target="_blank" rel="noopener">Pay now</a>`;
    } else if (data.checkout?.status === 'form-ready') {
      out.textContent = 'PayU form is ready — payment will happen on the PayU page.';
    } else {
      out.textContent = `Checkout is ready (${data.checkout?.status ?? 'created'}). No money has been charged yet.`;
    }
    loadPhase4();
  } catch (e) { out.textContent = `Payment could not be started: ${e.message}`; }
});

document.getElementById('ai-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const out = document.getElementById('ai-result');
  out.textContent = 'AI is thinking…';
  try {
    const data = await api('/api/ai/chat', { method: 'POST', auth: true, body: {
      mode: document.getElementById('ai-mode').value,
      message: document.getElementById('ai-message').value,
    } });
    out.textContent = data.text;
  } catch (e) { out.textContent = `AI reply failed: ${e.message}`; }
});

document.getElementById('translate-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const out = document.getElementById('translate-result');
  try {
    const data = await api('/api/translate', { method: 'POST', auth: true, body: {
      text: document.getElementById('translate-text').value,
      targetLanguage: document.getElementById('translate-target').value.trim(),
    } });
    out.textContent = data.translatedText;
  } catch (e) { out.textContent = `Translation failed: ${e.message}`; }
});


// ---- Phase 5: settings (real backend, honest errors) ----
async function loadSettings() {
  const section = document.getElementById('settings-section');
  if (!getToken()) { section.hidden = true; return; }
  section.hidden = false;
  try {
    const { settings } = await api('/api/settings', { auth: true });
    if (settings.persisted && isSupportedLanguage(settings.language)) {
      setLanguage(settings.language);
    } else {
      setLanguage(getLanguage(), { save: false });
      api('/api/settings', { method: 'PUT', auth: true, body: { language: getLanguage() } })
        .catch(() => { /* choice stays saved on this device */ });
    }
    document.getElementById('settings-dark').checked = settings.darkMode;
    document.getElementById('settings-notifications').checked = settings.notifications;
    document.getElementById('settings-active').checked = settings.activeStatus;
    document.getElementById('settings-audience').value = settings.audience;
    document.getElementById('settings-quality').value = settings.mediaQuality;
    document.body.classList.toggle('dark', settings.darkMode);
    document.getElementById('settings-result').textContent =
      settings.persisted ? 'Saved settings loaded.' : 'Default settings, not saved yet.';
  } catch (e) {
    document.getElementById('settings-result').textContent = `Settings could not be loaded: ${e.message}`;
  }
}

document.getElementById('settings-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const out = document.getElementById('settings-result');
  try {
    const { settings } = await api('/api/settings', { method: 'PUT', auth: true, body: {
      language: document.getElementById('settings-language').value,
      darkMode: document.getElementById('settings-dark').checked,
      notifications: document.getElementById('settings-notifications').checked,
      activeStatus: document.getElementById('settings-active').checked,
      audience: document.getElementById('settings-audience').value,
      mediaQuality: document.getElementById('settings-quality').value,
    } });
    document.body.classList.toggle('dark', settings.darkMode);
    setLanguage(settings.language);
    out.textContent = 'Settings saved.';
  } catch (e) { out.textContent = `Settings could not be saved: ${e.message}`; }
});

const _showAuthStatePhase5 = showAuthState;
showAuthState = function (user, isOwner) {
  _showAuthStatePhase5(user, isOwner);
  loadSettings();
};

// ---- Call anuvaad dono taraf ----
// Bolne wala apni bhasha me bolta hai, tukda backend jata hai aur
// sunne wale ki bhasha me awaaz bajti hai, caption neeche dikhta hai.
// Dono taraf yahi chalega, isliye dono ko apni bhasha sunai degi.
let callTranslateStream = null;
async function startCallTranslate({ speakerLanguage, listenerLanguage, captionEl }) {
  callTranslateStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const rec = new MediaRecorder(callTranslateStream);
  rec.ondataavailable = async (e) => {
    if (!e.data.size) return;
    const buf = new Uint8Array(await e.data.arrayBuffer());
    let bin = ''; buf.forEach((b) => { bin += String.fromCharCode(b); });
    try {
      const d = await api('/api/calls/translate', { method: 'POST', auth: true, body: {
        audioBase64: btoa(bin), mimeType: e.data.type || 'audio/webm',
        speakerLanguage, listenerLanguage } });
      if (d.caption && captionEl) captionEl.textContent = d.caption;
      if (d.audioBase64) new Audio(`data:${d.mimeType};base64,${d.audioBase64}`).play();
      else if (d.clientTts && d.translatedText && window.speechSynthesis) {
        const u = new SpeechSynthesisUtterance(d.translatedText); u.lang = listenerLanguage;
        speechSynthesis.speak(u);
      }
    } catch { /* tukda gaya to agla chalega, call nahi rukegi */ }
  };
  rec.start(3000); // 3 second ke tukde, der kam
  return rec;
}
function stopCallTranslate(rec) {
  try { rec?.stop(); } catch {}
  callTranslateStream?.getTracks().forEach((t) => t.stop());
  callTranslateStream = null;
}

// ---- Facebook jaisa roop: splash, tabs, login ke baaki tareeke,
// story/reel banana, friends, groups ----
// Jo backend rasta hai usi se joda hai; jo nahi hai wahan saaf
// "setup baki" dikhta hai, dummy safalta nahi.

// Splash: sunehra logo thodi der, phir login ya feed.
setTimeout(() => document.getElementById('splash')?.classList.add('splash-hide'), 1400);

// Tabs: ek samay ek hissa, Facebook ki tarah.
const VIEWS = {
  home: ['social-section'], reels: ['reels-section'], friends: ['friends-section'],
  dashboard: ['wallet-section', 'plans-section'], notifications: ['notifications-section'],
  profile: ['profile-section'], menu: ['menu-section'], settings: ['settings-section'],
  groups: ['groups-section'], market: ['market-section'], messenger: ['messenger-section'],
  ai: ['ai-section'], complaint: ['complaint-section'],
};
const ALL_SECTIONS = [...new Set(Object.values(VIEWS).flat())];
function showView(name) {
  if (!document.body.classList.contains('logged-in')) return;
  const show = VIEWS[name] ?? VIEWS.home;
  for (const id of ALL_SECTIONS) document.getElementById(id).hidden = !show.includes(id);
  document.querySelectorAll('.bottom-nav a').forEach((a) =>
    a.classList.toggle('tab-active', a.dataset.view === name));
  if (name === 'groups') loadGroups();
  window.scrollTo({ top: 0 });
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-view]');
  if (!el) return;
  e.preventDefault();
  showView(el.dataset.view);
});

// Login ke baad seedha feed; logout par login panna.
const _showAuthStateFb = showAuthState;
showAuthState = function (user, isOwner) {
  _showAuthStateFb(user, isOwner);
  document.getElementById('user-line').textContent = user
    ? `${user.name || user.email}${isOwner ? ' · Owner (everything free)' : ''}` : '';
  if (user) showView('home');
};

// Story banana (backend POST /api/stories, 24 ghante).
document.getElementById('story-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = document.getElementById('story-result');
  try {
    await api('/api/stories', { method: 'POST', auth: true, body: {
      mediaUrl: document.getElementById('story-media').value,
      caption: document.getElementById('story-caption').value } });
    out.textContent = 'Story added — it will show for 24 hours.';
    e.target.reset();
    loadSocial();
  } catch (err) { out.textContent = `Story failed: ${err.message}`; }
});

// Reel banana (backend POST /api/posts kind=reel).
document.getElementById('reel-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = document.getElementById('reel-result');
  try {
    await api('/api/posts', { method: 'POST', auth: true, body: {
      text: document.getElementById('reel-text').value,
      mediaUrl: document.getElementById('reel-media').value,
      mediaType: 'video', kind: 'reel' } });
    out.textContent = 'Reel created.';
    e.target.reset();
    loadSocial();
  } catch (err) { out.textContent = `Reel failed: ${err.message}`; }
});

// Friends: follow/accept/reject/unfollow/block backend se asal.
const FRIEND_DONE = { request: 'Follow request sent. Posts will be visible after the other person accepts.',
  accept: 'Request accepted.', reject: 'Request rejected.',
  unfollow: 'Unfollowed — messages and calls are off.', block: 'Blocked.', unblock: 'Unblocked.' };
function friendStatusText(s) {
  if (!s) return '';
  if (s.blocked) return ' Status: blocked, everything is off.';
  if (s.mutual) return ' Status: you follow each other — messages and calls can work.';
  if (s.following) return ' Status: you follow them — only status/feed is visible.';
  if (s.followedBy) return ' Status: they follow you.';
  return ' Status: no connection yet.';
}
document.getElementById('friend-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = document.getElementById('friend-result');
  const action = document.getElementById('friend-action').value;
  try {
    const r = await api('/api/messenger/connections', { method: 'POST', auth: true, body: {
      action, otherUserId: document.getElementById('friend-id').value.trim() } });
    out.textContent = FRIEND_DONE[action] + friendStatusText(r.status);
  } catch (err) { out.textContent = `Failed: ${err.message}`; }
});
document.getElementById('friend-status-btn').addEventListener('click', async () => {
  const out = document.getElementById('friend-result');
  const id = document.getElementById('friend-id').value.trim();
  if (!id) { out.textContent = "Enter your friend's TriNetra ID first."; return; }
  try {
    const r = await api(`/api/messenger/connections/${encodeURIComponent(id)}`, { auth: true });
    out.textContent = friendStatusText(r.status).trim();
  } catch (err) { out.textContent = `Status could not be loaded: ${err.message}`; }
});

// Groups: banana + suchi backend se asal.
async function loadGroups() {
  const box = document.getElementById('groups');
  try {
    const { groups } = await api('/api/groups', { auth: true });
    box.innerHTML = groups.length ? groups.map((g) =>
      `<article class="plan"><strong>${esc(g.name)}</strong>
       <small> · ${g.type === 'complaint' ? 'Complaint/improvement group' : 'General group'}${g.category ? ' · ' + esc(g.category) : ''}</small>
       <p>${esc(g.description)}</p></article>`).join('')
      : '<p>No groups yet. Create the first group.</p>';
  } catch (err) { box.innerHTML = `<p>Groups could not be loaded: ${esc(err.message)}</p>`; }
}
document.getElementById('group-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = document.getElementById('group-result');
  try {
    await api('/api/groups', { method: 'POST', auth: true, body: {
      name: document.getElementById('group-name').value,
      description: document.getElementById('group-desc').value,
      type: document.getElementById('group-type').value,
      category: document.getElementById('group-category').value } });
    out.textContent = 'Group created.';
    e.target.reset();
    loadGroups();
  } catch (err) { out.textContent = `Group creation failed: ${err.message}`; }
});

fillLanguageSelects();
