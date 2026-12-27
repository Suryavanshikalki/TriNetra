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

let currentUser = null;
async function api(path, { method = 'GET', body, auth = false } = {}) {
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(auth && getToken() ? { authorization: `Bearer ${getToken()}` } : {}),
    },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (e) {
    throw new Error(`Server could not be reached (${path}): ${e.message}`);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const missing = data.missing ? ` (missing: ${data.missing.join(', ')})` : '';
    const allowed = data.allowed ? ` (allowed: ${data.allowed.join(', ')})` : '';
    const detail = data.message && data.error ? `${data.message} [${data.error}]`
      : (data.message || data.error || `HTTP ${res.status}`);
    throw new Error(detail + missing + allowed);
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
    <p class="post-actions">
      <button type="button" data-comments-toggle="${esc(p.id)}">💬 Comments</button>
      <button type="button" data-save-post="${esc(p.id)}">🔖 Save</button>
      ${!currentUser || p.authorId === currentUser.id ? `
      <button type="button" data-edit-post="${esc(p.id)}">✏ Edit</button>
      <button type="button" data-delete-post="${esc(p.id)}">🗑 Delete</button>
      <button type="button" data-boost-post="${esc(p.id)}">🚀 Boost</button>` : ''}
      <span data-post-action-result="${esc(p.id)}" role="status"></span>
    </p>
    <form data-edit-form="${esc(p.id)}" hidden>
      <label>Edit post text <input type="text" value="${esc(p.text)}"></label>
      <label>Location <input type="text" value="${esc(p.location || '')}"></label>
      <button type="submit">Save changes</button>
    </form>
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
      `<p><button type="button" data-open-chat="${esc(c.id)}" data-chat-name="${esc(c.name || c.type || 'Chat')}">💬 ${esc(c.type)} · ${esc(c.name || c.id)}</button></p>`).join('')
      : '<p>No conversations yet. Start one above after a mutual follow.</p>');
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
// Har hissa backend ke asal raste se juda hai; server error
// saaf dikhta hai, dummy safalta kahin nahi.

// Splash: sunehra logo thodi der, phir login ya feed.
setTimeout(() => document.getElementById('splash')?.classList.add('splash-hide'), 1400);

// Tabs: ek samay ek hissa, Facebook ki tarah.
const VIEWS = {
  home: ['social-section'], reels: ['reels-section'], friends: ['friends-section'],
  dashboard: ['wallet-section', 'plans-section'], notifications: ['notifications-section'],
  profile: ['profile-section'], menu: ['menu-section'], settings: ['settings-section'],
  groups: ['groups-section'], market: ['market-section'], messenger: ['messenger-section'],
  ai: ['ai-section'], complaint: ['complaint-section'],
  pages: ['pages-section'], live: ['live-section'], memories: ['memories-section'],
  saved: ['saved-section'], help: ['help-section'], professional: ['professional-section'],
};
const ALL_SECTIONS = [...new Set(Object.values(VIEWS).flat())];
function showView(name) {
  if (!document.body.classList.contains('logged-in')) return;
  const show = VIEWS[name] ?? VIEWS.home;
  for (const id of ALL_SECTIONS) document.getElementById(id).hidden = !show.includes(id);
  document.querySelectorAll('.bottom-nav a').forEach((a) =>
    a.classList.toggle('tab-active', a.dataset.view === name));
  if (name === 'groups') loadGroups();
  if (name === 'notifications') loadNotifications();
  if (name === 'friends') loadFriends();
  if (name === 'pages') loadPages();
  if (name === 'live') loadLive();
  if (name === 'memories') loadMemories();
  if (name === 'saved') loadSaved();
  if (name === 'help') loadSupport();
  if (name === 'professional') loadProfessional();
  if (name === 'dashboard') { loadBoostPlans(); loadBoostMine(); }
  if (name === 'messenger') loadPhase4();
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
  currentUser = user || null;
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
const FRIEND_DONE = { follow: 'Follow request sent. Posts will be visible after the other person accepts.',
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
    const r = await api(`/api/friends/${action}`, { method: 'POST', auth: true, body: {
      otherUserId: document.getElementById('friend-id').value.trim() } });
    out.textContent = FRIEND_DONE[action] + friendStatusText(r.status);
    loadFriends();
  } catch (err) { out.textContent = `Failed: ${err.message}`; }
});
document.getElementById('friend-status-btn').addEventListener('click', async () => {
  const out = document.getElementById('friend-result');
  const id = document.getElementById('friend-id').value.trim();
  if (!id) { out.textContent = "Enter your friend's TriNetra ID first."; return; }
  try {
    const r = await api(`/api/friends/status/${encodeURIComponent(id)}`, { auth: true });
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
       <small> · ${g.type === 'complaint' ? 'Complaint/improvement group' : 'General group'}${g.category ? ' · ' + esc(g.category) : ''}${g.privacy ? ' · ' + esc(g.privacy) : ''}</small>
       <p>${esc(g.description)}</p>
       <p class="post-actions">
         <button type="button" data-group-join="${esc(g.id)}">Join group</button>
         <button type="button" data-group-leave="${esc(g.id)}">Leave</button>
         <button type="button" data-group-members="${esc(g.id)}">Members</button>
         <span data-group-result="${esc(g.id)}" role="status"></span>
       </p>
       <div data-group-members-list="${esc(g.id)}"></div></article>`).join('')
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
      category: document.getElementById('group-category').value,
      privacy: document.getElementById('group-privacy').value } });
    out.textContent = 'Group created.';
    e.target.reset();
    loadGroups();
  } catch (err) { out.textContent = `Group creation failed: ${err.message}`; }
});

fillLanguageSelects();

// ---- Phase 7: notifications, friends list, groups join/leave/members,
// pages, live, boost, call token, messenger send, post edit/delete/save,
// password reset, OAuth, OTP, file upload, memories/saved/help/professional.
// Har kaam backend ke asal raste se; server error saaf dikhta hai,
// koi dummy safalta nahi.
const $id = (id) => document.getElementById(id);
const postActionResult = (id, msg) => {
  const el = document.querySelector(`[data-post-action-result="${CSS.escape(id)}"]`);
  if (el) el.textContent = msg;
};

// ---------- Notifications: list + read + read-all + delete ----------
async function loadNotifications() {
  const box = $id('notifications-list');
  const summary = $id('notifications-summary');
  try {
    const data = await api('/api/notifications', { auth: true });
    const list = data.notifications || [];
    summary.textContent = list.length
      ? `${list.length} notification(s), ${data.unreadCount ?? 0} unread.`
      : 'No notifications yet.';
    box.innerHTML = list.length ? list.map((n) => `
      <article class="plan${n.status === 'unread' ? ' unread' : ''}">
        <strong>${esc(n.title || n.type || 'Notification')}</strong>
        ${n.status === 'unread' ? '<small> · New</small>' : ''}
        <p>${esc(n.description || n.text || '')}</p>
        ${n.actorName ? `<p><small>From: ${esc(n.actorName)}</small></p>` : ''}
        ${n.createdAt ? `<p><small>${esc(new Date(n.createdAt).toLocaleString())}</small></p>` : ''}
        <p class="post-actions">
          ${n.status === 'unread' ? `<button type="button" data-notif-read="${esc(n.id)}">Mark as read</button>` : ''}
          <button type="button" data-notif-delete="${esc(n.id)}">Delete</button>
          <span data-notif-result="${esc(n.id)}" role="status"></span>
        </p>
      </article>`).join('')
      : '<p>Follow requests, comments, reactions, group joins and live alerts will appear here.</p>';
  } catch (e) {
    summary.textContent = '';
    box.innerHTML = `<p>Notifications could not be loaded: ${esc(e.message)}</p>`;
  }
}
$id('notifications-refresh').addEventListener('click', loadNotifications);
$id('notifications-read-all').addEventListener('click', async () => {
  const summary = $id('notifications-summary');
  try {
    const r = await api('/api/notifications/read-all', { method: 'POST', auth: true, body: {} });
    summary.textContent = `${r.markedRead ?? 0} notification(s) marked as read.`;
    loadNotifications();
  } catch (e) { summary.textContent = `Failed: ${e.message}`; }
});
document.addEventListener('click', async (e) => {
  const readBtn = e.target.closest('[data-notif-read]');
  const delBtn = e.target.closest('[data-notif-delete]');
  const btn = readBtn || delBtn;
  if (!btn) return;
  const id = readBtn ? readBtn.dataset.notifRead : delBtn.dataset.notifDelete;
  const out = document.querySelector(`[data-notif-result="${CSS.escape(id)}"]`);
  try {
    if (readBtn) await api(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'POST', auth: true, body: {} });
    else await api(`/api/notifications/${encodeURIComponent(id)}`, { method: 'DELETE', auth: true });
    loadNotifications();
  } catch (err) { if (out) out.textContent = ` Failed: ${err.message}`; }
});

// ---------- Friends list (GET /api/friends buckets) ----------
const FRIEND_BUCKETS = [
  ['friends', 'Friends (you follow each other)', [['unfollow', 'Unfollow'], ['block', 'Block']]],
  ['pendingIncoming', 'Follow requests for you', [['accept', 'Accept'], ['reject', 'Reject']]],
  ['pendingOutgoing', 'Requests you sent', [['unfollow', 'Cancel request']]],
  ['following', 'You follow', [['unfollow', 'Unfollow']]],
  ['followers', 'They follow you', [['follow', 'Follow back'], ['block', 'Block']]],
  ['blocked', 'Blocked', [['unblock', 'Unblock']]],
];
async function loadFriends() {
  const box = $id('friends-list');
  try {
    const data = await api('/api/friends', { auth: true });
    const html = FRIEND_BUCKETS.map(([key, label, actions]) => {
      const ids = data[key] || [];
      if (!ids.length) return '';
      return `<h4>${label} (${ids.length})</h4>` + ids.map((id) => `
        <article class="plan"><strong>${esc(id)}</strong>
          <p class="post-actions">${actions.map(([a, l]) =>
            `<button type="button" data-friend-action="${a}" data-friend-id="${esc(id)}">${l}</button>`).join('')}
            <button type="button" data-friend-message="${esc(id)}">💬 Message</button>
            <button type="button" data-friend-call="${esc(id)}">📞 Call</button>
            <span data-friend-result="${esc(id)}" role="status"></span></p>
        </article>`).join('');
    }).join('');
    box.innerHTML = html || '<p>No friends or requests yet. Send a follow request by TriNetra ID above.</p>';
  } catch (e) {
    box.innerHTML = `<p>Friends list could not be loaded: ${esc(e.message)}</p>`;
  }
}
$id('friends-refresh').addEventListener('click', loadFriends);
document.addEventListener('click', async (e) => {
  const actBtn = e.target.closest('[data-friend-action]');
  const msgBtn = e.target.closest('[data-friend-message]');
  const callBtn = e.target.closest('[data-friend-call]');
  if (msgBtn) {
    $id('conversation-other').value = msgBtn.dataset.friendMessage;
    showView('messenger');
    $id('conversation-form').requestSubmit();
    return;
  }
  if (callBtn) {
    $id('call-other').value = callBtn.dataset.friendCall;
    showView('messenger');
    $id('call-form').requestSubmit();
    return;
  }
  if (!actBtn) return;
  const id = actBtn.dataset.friendId;
  const out = document.querySelector(`[data-friend-result="${CSS.escape(id)}"]`);
  try {
    await api(`/api/friends/${actBtn.dataset.friendAction}`,
      { method: 'POST', auth: true, body: { otherUserId: id } });
    loadFriends();
  } catch (err) { if (out) out.textContent = ` Failed: ${err.message}`; }
});

// ---------- Groups join/leave/members ----------
document.addEventListener('click', async (e) => {
  const join = e.target.closest('[data-group-join]');
  const leave = e.target.closest('[data-group-leave]');
  const members = e.target.closest('[data-group-members]');
  const btn = join || leave || members;
  if (!btn) return;
  const id = join?.dataset.groupJoin || leave?.dataset.groupLeave || members.dataset.groupMembers;
  const out = document.querySelector(`[data-group-result="${CSS.escape(id)}"]`);
  try {
    if (members) {
      const r = await api(`/api/groups/${encodeURIComponent(id)}/members`, { auth: true });
      const list = document.querySelector(`[data-group-members-list="${CSS.escape(id)}"]`);
      list.innerHTML = `<p>${r.memberCount ?? (r.memberIds || []).length} member(s):</p>` +
        (r.memberIds || []).map((m) => `<p>👤 ${esc(m)}</p>`).join('');
      if (out) out.textContent = '';
    } else {
      const r = await api(`/api/groups/${encodeURIComponent(id)}/${join ? 'join' : 'leave'}`,
        { method: 'POST', auth: true, body: {} });
      if (out) out.textContent = join
        ? ` Joined. Members now: ${r.group?.memberCount ?? ''}`
        : ` Left the group. Members now: ${r.group?.memberCount ?? ''}`;
    }
  } catch (err) { if (out) out.textContent = ` Failed: ${err.message}`; }
});

// ---------- Pages create/list/follow/unfollow ----------
async function loadPages() {
  const box = $id('pages');
  try {
    const { pages } = await api('/api/pages', { auth: true });
    box.innerHTML = pages.length ? pages.map((pg) => `
      <article class="plan"><strong>${esc(pg.name)}</strong>
        <small>${pg.category ? ' · ' + esc(pg.category) : ''} · ${pg.followerCount ?? 0} follower(s)</small>
        <p>${esc(pg.description)}</p>
        ${mediaHtml(pg.photoUrl, 'image', pg.name)}
        <p class="post-actions">
          ${pg.isFollowing
            ? `<button type="button" data-page-unfollow="${esc(pg.id)}">Unfollow</button>`
            : `<button type="button" data-page-follow="${esc(pg.id)}">Follow</button>`}
          <span data-page-result="${esc(pg.id)}" role="status"></span>
        </p>
      </article>`).join('')
      : '<p>No Pages yet. Create the first Page above.</p>';
  } catch (e) { box.innerHTML = `<p>Pages could not be loaded: ${esc(e.message)}</p>`; }
}
$id('page-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = $id('page-result');
  try {
    await api('/api/pages', { method: 'POST', auth: true, body: {
      name: $id('page-name').value,
      description: $id('page-desc').value,
      category: $id('page-category').value } });
    out.textContent = 'Page created.';
    e.target.reset();
    loadPages();
  } catch (err) { out.textContent = `Page creation failed: ${err.message}`; }
});
document.addEventListener('click', async (e) => {
  const follow = e.target.closest('[data-page-follow]');
  const unfollow = e.target.closest('[data-page-unfollow]');
  const btn = follow || unfollow;
  if (!btn) return;
  const id = follow ? follow.dataset.pageFollow : unfollow.dataset.pageUnfollow;
  const out = document.querySelector(`[data-page-result="${CSS.escape(id)}"]`);
  try {
    await api(`/api/pages/${encodeURIComponent(id)}/${follow ? 'follow' : 'unfollow'}`,
      { method: 'POST', auth: true, body: {} });
    loadPages();
  } catch (err) { if (out) out.textContent = ` Failed: ${err.message}`; }
});

// ---------- Live start/list/join/end ----------
// Token server se asal aata hai; browser ke andar video chalane ke
// liye Agora SDK chahiye, isliye token milne par sach likha jata hai,
// nakli "live chal raha hai" nahi.
function tokenSummary(t) {
  if (!t) return '';
  const parts = [];
  if (t.channel || t.roomId) parts.push(`room: ${t.channel || t.roomId}`);
  if (t.appId) parts.push(`appId: ${t.appId}`);
  if (t.uid !== undefined) parts.push(`uid: ${t.uid}`);
  if (t.expiresAt || t.expire) parts.push(`expires: ${t.expiresAt || t.expire}`);
  return parts.join(' · ');
}
async function loadLive() {
  const box = $id('live-list');
  try {
    const { lives } = await api('/api/live', { auth: true });
    box.innerHTML = lives.length ? lives.map((l) => `
      <article class="plan"><strong>🔴 ${esc(l.text || 'Live')}</strong>
        <p>By ${esc(l.authorName || '')} · ${l.viewerCount ?? 0} viewer(s)${l.location ? ' · ' + esc(l.location) : ''}</p>
        <p class="post-actions">
          <button type="button" data-live-join="${esc(l.id)}">Join live</button>
          ${!currentUser || l.authorId === currentUser.id
            ? `<button type="button" data-live-end="${esc(l.id)}">End live</button>` : ''}
          <span data-live-result="${esc(l.id)}" role="status"></span>
        </p>
      </article>`).join('')
      : '<p>Nobody is live right now. Go live with the form above.</p>';
  } catch (e) { box.innerHTML = `<p>Live list could not be loaded: ${esc(e.message)}</p>`; }
}
$id('live-refresh').addEventListener('click', loadLive);
$id('live-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = $id('live-result');
  out.textContent = 'Starting live…';
  try {
    const r = await api('/api/live/start', { method: 'POST', auth: true, body: {
      title: $id('live-title').value,
      location: $id('live-location').value } });
    out.textContent = `Live created on the server (${tokenSummary(r.host)}). ` +
      `${r.followersNotified ?? 0} follower(s) notified. ` +
      'The host token is ready; in-browser video needs the Agora SDK, which is not loaded on this page yet.';
    e.target.reset();
    loadLive();
  } catch (err) { out.textContent = `Live could not start: ${err.message}`; }
});
document.addEventListener('click', async (e) => {
  const join = e.target.closest('[data-live-join]');
  const end = e.target.closest('[data-live-end]');
  const btn = join || end;
  if (!btn) return;
  const id = join ? join.dataset.liveJoin : end.dataset.liveEnd;
  const out = document.querySelector(`[data-live-result="${CSS.escape(id)}"]`);
  try {
    const r = await api(`/api/live/${encodeURIComponent(id)}/${join ? 'join' : 'end'}`,
      { method: 'POST', auth: true, body: {} });
    if (out) out.textContent = join
      ? ` Joined on the server (${tokenSummary(r.viewer)}). Viewers: ${r.live?.viewerCount ?? ''}. In-browser video needs the Agora SDK, not loaded here yet.`
      : ' Live ended.';
    if (end) loadLive();
  } catch (err) { if (out) out.textContent = ` Failed: ${err.message}`; }
});

// ---------- Boost plans/apply/mine/cancel ----------
async function loadBoostPlans() {
  const box = $id('boost-plans');
  const select = $id('boost-plan');
  try {
    const { plans } = await api('/api/boost/plans', { auth: true });
    select.innerHTML = plans.map((pl) =>
      `<option value="${esc(pl.id)}">${esc(pl.name)} — ₹${Number(pl.priceInr).toLocaleString('en-IN')} / ${esc(pl.period)}</option>`).join('');
    box.innerHTML = plans.map((pl) =>
      `<p>🚀 ${esc(pl.name)}: ₹${Number(pl.priceInr).toLocaleString('en-IN')} (${esc(pl.period)}, ${pl.durationDays} day(s))</p>`).join('') +
      '<p class="note">Paid boost needs a completed payment for that plan first (checkout above). Everything is free for the owner.</p>';
  } catch (e) { box.innerHTML = `<p>Boost plans could not be loaded: ${esc(e.message)}</p>`; }
}
async function loadBoostMine() {
  const box = $id('boost-mine');
  try {
    const { boosted } = await api('/api/boost/mine', { auth: true });
    box.innerHTML = boosted.length ? boosted.map((b) => `
      <article class="plan"><p>${esc(b.text || b.id)}</p>
        <p>Plan: ${esc(b.boostPlanId)} · ${b.boostActive ? 'Active' : 'Not active'} until ${esc(b.boostedUntil || '')}</p>
        ${b.boostActive ? `<p><button type="button" data-boost-cancel="${esc(b.id)}">Cancel boost</button>
        <span data-boost-cancel-result="${esc(b.id)}" role="status"></span></p>` : ''}
      </article>`).join('')
      : '<p>No boosted posts yet.</p>';
  } catch (e) { box.innerHTML = `<p>Boosted posts could not be loaded: ${esc(e.message)}</p>`; }
}
$id('boost-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = $id('boost-result');
  try {
    const r = await api('/api/boost', { method: 'POST', auth: true, body: {
      postId: $id('boost-post-id').value.trim(),
      planId: $id('boost-plan').value } });
    out.textContent = `Boost applied: ${r.boost.planId}, active until ${r.boost.boostedUntil}` +
      (r.boost.ownerFree ? ' (free for owner).' : '.');
    loadBoostMine();
    loadSocial();
  } catch (err) { out.textContent = `Boost failed: ${err.message}`; }
});
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-boost-cancel]');
  if (!btn) return;
  const id = btn.dataset.boostCancel;
  const out = document.querySelector(`[data-boost-cancel-result="${CSS.escape(id)}"]`);
  try {
    await api(`/api/boost/${encodeURIComponent(id)}`, { method: 'DELETE', auth: true });
    loadBoostMine();
  } catch (err) { if (out) out.textContent = ` Failed: ${err.message}`; }
});

// ---------- Post edit/delete/save/boost button ----------
document.addEventListener('click', async (e) => {
  const editBtn = e.target.closest('[data-edit-post]');
  const delBtn = e.target.closest('[data-delete-post]');
  const saveBtn = e.target.closest('[data-save-post]');
  const boostBtn = e.target.closest('[data-boost-post]');
  if (editBtn) {
    const form = document.querySelector(`[data-edit-form="${CSS.escape(editBtn.dataset.editPost)}"]`);
    if (form) form.hidden = !form.hidden;
    return;
  }
  if (boostBtn) {
    $id('boost-post-id').value = boostBtn.dataset.boostPost;
    showView('dashboard');
    loadBoostPlans();
    loadBoostMine();
    return;
  }
  if (saveBtn) {
    const id = saveBtn.dataset.savePost;
    try {
      await api('/api/saved', { method: 'POST', auth: true, body: { postId: id } });
      postActionResult(id, ' Saved. See it in Menu → Saved.');
    } catch (err) { postActionResult(id, ` Save failed: ${err.message}`); }
    return;
  }
  if (delBtn) {
    const id = delBtn.dataset.deletePost;
    if (!confirm('Delete this post permanently?')) return;
    try {
      await api(`/api/posts/${encodeURIComponent(id)}`, { method: 'DELETE', auth: true });
      loadSocial();
    } catch (err) { postActionResult(id, ` Delete failed: ${err.message}`); }
  }
});
document.addEventListener('submit', async (e) => {
  const form = e.target.closest('[data-edit-form]');
  if (!form) return;
  e.preventDefault();
  const id = form.dataset.editForm;
  const inputs = form.querySelectorAll('input');
  try {
    await api(`/api/posts/${encodeURIComponent(id)}`, { method: 'PUT', auth: true, body: {
      text: inputs[0].value, location: inputs[1].value } });
    postActionResult(id, ' Post updated.');
    loadSocial();
  } catch (err) { postActionResult(id, ` Edit failed: ${err.message}`); }
});

// ---------- Messenger: open/start conversation, thread, send, call token ----------
let openConversationId = null;
async function loadThread(conversationId, name) {
  openConversationId = conversationId;
  $id('chat-thread').hidden = false;
  $id('chat-thread-title').textContent = `Chat · ${name || conversationId}`;
  const box = $id('chat-messages');
  try {
    const { messages } = await api(
      `/api/messenger/conversations/${encodeURIComponent(conversationId)}/messages`, { auth: true });
    box.innerHTML = messages.length ? messages.map((m) => `
      <article class="plan"><strong>${esc(m.senderName || m.senderId)}</strong>
        <p>${esc(m.text)}</p>${mediaHtml(m.mediaUrl, m.mediaType, m.senderName)}${translateHtml(m.text)}
        ${m.createdAt ? `<p><small>${esc(new Date(m.createdAt).toLocaleString())}</small></p>` : ''}
      </article>`).join('')
      : '<p>No messages yet. Send the first message below.</p>';
  } catch (e) { box.innerHTML = `<p>Messages could not be loaded: ${esc(e.message)}</p>`; }
}
document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-open-chat]');
  if (btn) loadThread(btn.dataset.openChat, btn.dataset.chatName);
});
$id('conversation-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = $id('conversation-result');
  const participants = $id('conversation-participants').value
    .split(',').map((x) => x.trim()).filter(Boolean);
  try {
    const body = participants.length
      ? { type: 'group', participantIds: participants, name: $id('conversation-name').value }
      : { otherUserId: $id('conversation-other').value.trim() };
    const r = await api('/api/messenger/conversations', { method: 'POST', auth: true, body });
    out.textContent = 'Conversation opened.';
    await loadPhase4();
    loadThread(r.conversation.id, r.conversation.name || r.conversation.type);
  } catch (err) { out.textContent = `Conversation failed: ${err.message}`; }
});
$id('chat-send-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = $id('chat-send-result');
  if (!openConversationId) { out.textContent = 'Open a conversation first.'; return; }
  try {
    await api(`/api/messenger/conversations/${encodeURIComponent(openConversationId)}/messages`,
      { method: 'POST', auth: true, body: {
        text: $id('chat-send-text').value,
        mediaUrl: $id('chat-send-media').value } });
    e.target.reset();
    out.textContent = 'Message sent.';
    loadThread(openConversationId, $id('chat-thread-title').textContent.replace(/^Chat · /, ''));
  } catch (err) { out.textContent = `Message failed: ${err.message}`; }
});
$id('call-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = $id('call-result');
  out.textContent = 'Getting call token…';
  try {
    const body = {};
    const other = $id('call-other').value.trim();
    const room = $id('call-room').value.trim();
    if (other) body.otherUserId = other;
    if (room) body.roomId = room;
    const r = await api('/api/calls/token', { method: 'POST', auth: true, body });
    out.textContent = `Call token received from the server (${tokenSummary(r)}). ` +
      'In-browser calling needs the Agora SDK, which is not loaded on this page yet — no fake call was started.';
  } catch (err) { out.textContent = `Call token failed: ${err.message}`; }
});

// ---------- File upload (POST /api/media/upload, base64) ----------
async function fileToBase64(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 32768) {
    bin += String.fromCharCode(...buf.subarray(i, i + 32768));
  }
  return btoa(bin);
}
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-upload-for]');
  if (!btn) return;
  const targetId = btn.dataset.uploadFor;
  const file = $id(btn.dataset.uploadFile)?.files?.[0];
  const out = document.querySelector(`[data-upload-result="${CSS.escape(targetId)}"]`);
  if (!file) { if (out) out.textContent = 'Choose a file first.'; return; }
  if (out) out.textContent = `Uploading ${file.name} (${Math.round(file.size / 1024)} KB)…`;
  try {
    const r = await api('/api/media/upload', { method: 'POST', auth: true, body: {
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      contentBase64: await fileToBase64(file) } });
    const url = r.url || r.mediaUrl || r.fileUrl || '';
    if (url) {
      $id(targetId).value = url;
      if (out) out.textContent = `Uploaded: ${r.name || file.name}. Link filled in above.`;
    } else if (out) {
      out.textContent = `Uploaded to TriNetra storage: ${r.name || file.name} (file ID: ${r.fileId || '—'}). ` +
        'The server did not return a public link for this file, so it cannot be attached to a post yet — post with an https link, or ask support.';
    }
  } catch (err) { if (out) out.textContent = `Upload failed: ${err.message}`; }
});

// ---------- Password reset (request + confirm from link) ----------
$id('forgot-btn').addEventListener('click', () => {
  const form = $id('reset-request-form');
  form.hidden = !form.hidden;
  if (!form.hidden && $id('auth-email').value.includes('@')) {
    $id('reset-email').value = $id('auth-email').value.trim();
  }
});
$id('reset-request-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = $id('reset-result');
  try {
    const r = await api('/api/auth/password/reset-request', { method: 'POST', body: {
      email: $id('reset-email').value.trim(),
      redirectUrl: `${location.origin}${location.pathname}` } });
    out.textContent = r.message || 'If this email has an account, a reset link has been sent.';
  } catch (err) { out.textContent = `Reset link failed: ${err.message}`; }
});
$id('reset-confirm-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = $id('reset-result');
  try {
    const r = await api('/api/auth/password/reset-confirm', { method: 'POST', body: {
      userId: $id('reset-user-id').value.trim(),
      secret: $id('reset-secret').value.trim(),
      password: $id('reset-password').value } });
    out.textContent = r.message || 'Password changed. Log in with the new password.';
    e.target.reset();
    e.target.hidden = true;
  } catch (err) { out.textContent = `Password reset failed: ${err.message}`; }
});
// Reset link se aaye to userId/secret khud bhar jaye.
{
  const q = new URLSearchParams(location.search);
  if (q.get('userId') && q.get('secret')) {
    $id('reset-user-id').value = q.get('userId');
    $id('reset-secret').value = q.get('secret');
    $id('reset-confirm-form').hidden = false;
    $id('reset-result').textContent = 'Set your new password below.';
  }
}

// ---------- OAuth buttons (providers server se) ----------
async function loadOAuthProviders() {
  const box = $id('oauth-buttons');
  try {
    const data = await api('/api/auth/oauth/providers');
    const loginProviders = (data.providers || []).filter((pr) => pr.loginAllowed);
    box.innerHTML = loginProviders.length ? loginProviders.map((pr) =>
      `<button type="button" data-oauth="${esc(pr.id)}">Continue with ${esc(pr.name)}</button>`).join('')
      : '<p>No social login providers returned by the server.</p>';
    if (!data.appwriteConfigured) {
      $id('oauth-result').textContent =
        `Social login server setup is incomplete (missing: ${(data.missing || []).join(', ')}). Email login still works.`;
    }
  } catch (e) {
    box.innerHTML = `<p>Login options could not be loaded: ${esc(e.message)}</p>`;
  }
}
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-oauth]');
  if (!btn) return;
  const out = $id('oauth-result');
  out.textContent = `Opening ${btn.dataset.oauth} login…`;
  try {
    const back = encodeURIComponent(`${location.origin}${location.pathname}`);
    const r = await api(
      `/api/auth/oauth/${encodeURIComponent(btn.dataset.oauth)}/redirect?format=json&successUrl=${back}&failureUrl=${back}`);
    if (!r.redirectUrl) throw new Error('Server did not return a login link.');
    location.href = r.redirectUrl;
  } catch (err) { out.textContent = `Social login failed: ${err.message}`; }
});
$id('github-ai-btn').addEventListener('click', async () => {
  const out = $id('github-ai-result');
  try {
    const back = encodeURIComponent(`${location.origin}${location.pathname}`);
    const r = await api(
      `/api/auth/oauth/github/redirect?format=json&purpose=ai&successUrl=${back}&failureUrl=${back}`,
      { auth: true });
    if (!r.redirectUrl) throw new Error('Server did not return a GitHub link.');
    location.href = r.redirectUrl;
  } catch (err) { out.textContent = `GitHub connect failed: ${err.message}`; }
});
loadOAuthProviders();

// ---------- Phone OTP login ----------
let otpUserId = null;
$id('otp-request-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = $id('otp-result');
  try {
    const r = await api('/api/auth/phone/otp-request', { method: 'POST', body: {
      phone: $id('otp-phone').value.trim() } });
    otpUserId = r.userId || r.tokenId;
    if (!otpUserId) throw new Error('Server did not return a user ID for OTP verification.');
    $id('otp-verify-form').hidden = false;
    out.textContent = r.message || 'OTP sent by SMS. Enter it below.';
  } catch (err) { out.textContent = `OTP could not be sent: ${err.message}`; }
});
$id('otp-verify-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = $id('otp-result');
  try {
    const r = await api('/api/auth/phone/otp-verify', { method: 'POST', body: {
      userId: otpUserId, otp: $id('otp-code').value.trim() } });
    setToken(r.sessionSecret);
    const me = await api('/api/auth/me', { auth: true });
    showAuthState(me.user, me.isOwner);
    await loadProfile().catch(() => {});
    out.textContent = 'Logged in with OTP.';
  } catch (err) { out.textContent = `OTP login failed: ${err.message}`; }
});

// ---------- Memories / Saved / Help / Professional ----------
// Backend ke ye raste dusre agent ke saath pakke naam se jude hain:
// /api/memories, /api/saved, /api/support, /api/professional.
// Server error aaye to wahi saaf dikhta hai.
function genericItemCard(item, extraButtons = '') {
  const post = item.post || item;
  const title = post.title || post.name || post.subject || post.authorName || '';
  const text = post.text || post.description || post.message || post.caption || '';
  return `<article class="plan">${title ? `<strong>${esc(title)}</strong>` : ''}
    ${text ? `<p>${esc(text)}</p>` : ''}
    ${mediaHtml(post.mediaUrl, post.mediaType, title)}
    ${post.createdAt ? `<p><small>${esc(new Date(post.createdAt).toLocaleString())}</small></p>` : ''}
    ${extraButtons}</article>`;
}
const firstList = (data, keys) => {
  for (const k of keys) if (Array.isArray(data?.[k])) return data[k];
  return [];
};
async function loadMemories() {
  const box = $id('memories-list');
  try {
    const data = await api('/api/memories', { auth: true });
    const items = firstList(data, ['memories', 'posts', 'items']);
    box.innerHTML = items.length ? items.map((it) => genericItemCard(it)).join('')
      : '<p>No memories yet. Your old posts will appear here.</p>';
  } catch (e) { box.innerHTML = `<p>Memories could not be loaded: ${esc(e.message)}</p>`; }
}
$id('memories-refresh').addEventListener('click', loadMemories);

async function loadSaved() {
  const box = $id('saved-list');
  try {
    const data = await api('/api/saved', { auth: true });
    const items = firstList(data, ['saved', 'items', 'posts']);
    box.innerHTML = items.length ? items.map((it) => {
      const postId = it.postId || it.post?.id || it.id;
      return genericItemCard(it,
        `<p><button type="button" data-unsave="${esc(postId)}">Remove from Saved</button>
         <span data-unsave-result="${esc(postId)}" role="status"></span></p>`);
    }).join('') : '<p>Nothing saved yet. Use the Save button on any post.</p>';
  } catch (e) { box.innerHTML = `<p>Saved posts could not be loaded: ${esc(e.message)}</p>`; }
}
$id('saved-refresh').addEventListener('click', loadSaved);
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-unsave]');
  if (!btn) return;
  const id = btn.dataset.unsave;
  const out = document.querySelector(`[data-unsave-result="${CSS.escape(id)}"]`);
  try {
    await api(`/api/saved/${encodeURIComponent(id)}`, { method: 'DELETE', auth: true });
    loadSaved();
  } catch (err) { if (out) out.textContent = ` Failed: ${err.message}`; }
});

async function loadSupport() {
  const box = $id('support-list');
  try {
    const data = await api('/api/support', { auth: true });
    const items = firstList(data, ['tickets', 'requests', 'support', 'items']);
    box.innerHTML = items.length ? items.map((it) => genericItemCard(it,
      it.status ? `<p>Status: ${esc(it.status)}</p>` : '')).join('')
      : '<p>No support requests yet.</p>';
  } catch (e) { box.innerHTML = `<p>Support requests could not be loaded: ${esc(e.message)}</p>`; }
}
$id('support-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = $id('support-result');
  try {
    await api('/api/support', { method: 'POST', auth: true, body: {
      subject: $id('support-subject').value,
      category: $id('support-category').value,
      message: $id('support-message').value } });
    out.textContent = 'Support request sent. Track it below.';
    e.target.reset();
    loadSupport();
  } catch (err) { out.textContent = `Support request failed: ${err.message}`; }
});

async function loadProfessional() {
  const box = $id('professional-status');
  try {
    const data = await api('/api/professional', { auth: true });
    const pro = data.professional || data.profile || data;
    const enabled = pro.enabled === true || pro.professionalMode === true || pro.isProfessional === true;
    $id('professional-enabled').checked = enabled;
    if (pro.category) $id('professional-category').value = pro.category;
    box.innerHTML = `<p>Professional mode is <strong>${enabled ? 'ON' : 'OFF'}</strong>` +
      `${pro.category ? ` · Category: ${esc(pro.category)}` : ''}` +
      `${pro.status ? ` · Status: ${esc(pro.status)}` : ''}</p>`;
  } catch (e) { box.innerHTML = `<p>Professional status could not be loaded: ${esc(e.message)}</p>`; }
}
$id('professional-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = $id('professional-result');
  try {
    await api('/api/professional', { method: 'POST', auth: true, body: {
      enabled: $id('professional-enabled').checked,
      professionalMode: $id('professional-enabled').checked,
      category: $id('professional-category').value } });
    out.textContent = 'Professional settings saved.';
    loadProfessional();
  } catch (err) { out.textContent = `Could not save: ${err.message}`; }
});
