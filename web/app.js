// TriNetra web — Phase 2. Real behaviour:
// 1) OS detection for the download hub (builds arrive in Phase 5,
//    no fake download links are shown).
// 2) Plans/pricing loaded live from the backend API.
// 3) Real register/login/logout + profile via backend -> Appwrite.
//    Errors are shown honestly; no fake login success.

const API_BASE = 'https://trinetra-umys.onrender.com';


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
    `आपका डिवाइस: ${detected.label} — उसी का विकल्प सबसे ऊपर है।`;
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
        ? `<a href="${p.downloadUrl}" download>डाउनलोड</a>`
        : `<span>${p.id === 'web' ? 'अभी चल रहा है' : (p.note || 'बिल्ड बाद में')}</span>`}
    </li>`).join('');
}

async function loadHealth() {
  const el = document.getElementById('api-status');
  try {
    const res = await fetch(`${API_BASE}/api/health`);
    const body = await res.json();
    el.textContent = body.ok ? '● सर्वर चल रहा है' : '● सर्वर से अजीब जवाब आया';
  } catch {
    el.textContent = '● सर्वर अभी नहीं जुड़ा है — backend चालू करो: cd backend && npm start';
  }
}

const PERIOD_LABEL = { free: 'मुफ़्त', 'one-time': 'एक बार', day: 'प्रतिदिन', month: 'प्रति माह', year: 'प्रति वर्ष' };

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
        ${p.credits ? `<p>${p.credits} क्रेडिट</p>` : ''}
        ${p.revenueShare ? `<p>कमाई: TriNetra ${p.revenueShare.trinetraPercent}% · उपयोगकर्ता ${p.revenueShare.userPercent}%</p>` : ''}
        ${p.note ? `<p class="note">${p.note}</p>` : ''}
      </article>`).join('');
  } catch {
    box.innerHTML = '<p>मूल्य नहीं आ सके — backend चालू करो: cd backend &amp;&amp; npm start</p>';
  }
}

// ---- Phase 2: real auth + profile (backend -> Appwrite) ----
const TOKEN_KEY = 'trinetra-session';
const getToken = () => sessionStorage.getItem(TOKEN_KEY);
const setToken = (t) => (t ? sessionStorage.setItem(TOKEN_KEY, t) : sessionStorage.removeItem(TOKEN_KEY));

function showAuthState(user, isOwner) {
  document.body.classList.toggle('logged-in', !!user);
  document.getElementById('menu-section').hidden = !user;
  document.getElementById('logout-btn').hidden = !user;
  document.getElementById('profile-section').hidden = !user;
  const out = document.getElementById('auth-result');
  if (user) {
    out.textContent = isOwner
      ? `लॉगिन हो गया: ${user.email} — मालिक पहचान हो गई, सब कुछ मुफ़्त चलेगा।`
      : `लॉगिन हो गया: ${user.email}`;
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
    const missing = data.missing ? ` (बाकी: ${data.missing.join(', ')})` : '';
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
  const name = document.getElementById('auth-name').value.trim();
  out.textContent = mode === 'register' ? 'खाता बनाया जा रहा है…' : 'लॉगिन हो रहा है…';
  try {
    const data = await api(`/api/auth/${mode}`, {
      method: 'POST',
      body: mode === 'register' ? { email, password, name } : { email, password },
    });
    setToken(data.sessionSecret);
    showAuthState(data.user, data.isOwner);
    await loadProfile().catch((e) => {
      document.getElementById('profile-result').textContent = `प्रोफ़ाइल नहीं आई: ${e.message}`;
    });
  } catch (e) {
    out.textContent = `नहीं हुआ: ${e.message}`;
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
  document.getElementById('auth-result').textContent = 'लॉगआउट हो गया।';
});

document.getElementById('profile-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const out = document.getElementById('profile-result');
  out.textContent = 'सहेजा जा रहा है…';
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
    out.textContent = 'प्रोफ़ाइल सहेज दी गई।';
  } catch (e) {
    out.textContent = `नहीं सहेजा गया: ${e.message}`;
  }
});

async function createAvatar(tier) {
  const out = document.getElementById('avatar-result');
  out.textContent = tier === 'premium'
    ? 'Premium three.ws session बनाया जा रहा है…'
    : 'Muft three.ws session बनाया जा रहा है…';
  try {
    const data = await api('/api/avatar/session', { method: 'POST', body: { tier }, auth: true });
    out.innerHTML = '';
    const link = document.createElement('a');
    link.href = data.sessionUrl;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = 'three.ws में अवतार बनाओ (नई विंडो)';
    out.appendChild(link);
  } catch (e) {
    out.textContent = `अवतार नहीं बना: ${e.message}`;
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
loadHealth();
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
const MEDIA_LABEL = { image: 'फोटो', video: 'वीडियो', audio: 'ऑडियो', pdf: 'PDF', doc: 'दस्तावेज़', other: 'फ़ाइल' };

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
  note.textContent = 'डाउनलोड हो रहा है…';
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
    note.textContent = `फ़ाइल डाउनलोड फ़ोल्डर में सेव हो गई: ${fileName}`;
  } catch (err) {
    note.innerHTML = `सीधा डाउनलोड नहीं हुआ: ${esc(err.message)}। ` +
      `<a href="${esc(url)}" target="_blank" rel="noopener">फ़ाइल खोलकर वहाँ से सेव करो</a>`;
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
  body.innerHTML = '<p>लोड हो रहा है…</p>';
  viewer.hidden = false;
  document.body.style.overflow = 'hidden';
  try {
    if (type === 'image') {
      body.innerHTML = `<img src="${esc(url)}" alt="${esc(title || 'फोटो')}">`;
    } else if (type === 'video' || type === 'audio') {
      body.innerHTML = `<${type} src="${esc(url)}" controls autoplay playsinline></${type}>` + dubControlsHtml(url);
    } else if (type === 'pdf') {
      body.innerHTML = `<iframe src="${esc(url)}" title="PDF"></iframe>` + fileTranslateHtml(url);
      note.textContent = 'PDF यहीं खुला है। न दिखे तो ऊपर डाउनलोड बटन है।';
    } else if (type === 'doc' && /\.(txt|md|csv|json)([?#]|$)/i.test(url)) {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      body.innerHTML = `<pre>${esc(text.slice(0, 100000))}</pre>` + fileTranslateHtml(url);
    } else {
      body.innerHTML = '<p>इस फ़ाइल का पूर्वावलोकन ऐप के अंदर नहीं बन सकता। ऊपर डाउनलोड बटन से फ़ाइल उतार लो — पन्ना यहीं रहेगा।</p>';
    }
  } catch (e) {
    body.innerHTML = `<p>मीडिया नहीं खुला: ${esc(e.message)}। ऊपर डाउनलोड बटन आज़माओ।</p>`;
  }
}

// Media button/thumbnail HTML; click par viewer khulta hai.
function mediaHtml(url, declaredType, title) {
  if (!url) return '';
  const type = detectMediaType(url, declaredType);
  const thumb = type === 'image'
    ? `<img class="media-thumb" src="${esc(url)}" alt="${esc(title || 'फोटो')}" data-media="${esc(url)}" data-media-type="${type}" data-media-title="${esc(title || '')}">`
    : '';
  return `${thumb}<p><button type="button" data-media="${esc(url)}" data-media-type="${type}" data-media-title="${esc(title || '')}">▶ ${MEDIA_LABEL[type]} यहीं खोलो</button></p>`;
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-media]');
  if (el) openMediaViewer(el.dataset.media, el.dataset.mediaType, el.dataset.mediaTitle);
});


// ---- Dubbing + file anuvaad (app ke andar player/reader) ----
// Video band awaaz me chalta hai, dub kiye tukde samay par bajte hain,
// anuvaadit subtitle neeche dikhta hai. Awaaz backend se aaye to wahi,
// warna phone/browser ki apni awaaz (speechSynthesis).
const viewerLanguage = () => document.getElementById('settings-language')?.value || 'hi';
function dubControlsHtml(url) {
  return `<p><label>भाषा <input data-dub-lang value="${esc(viewerLanguage())}" size="4"></label>
    <button type="button" data-dub="${esc(url)}">🎙 डबिंग करके चलाओ</button></p>
    <p data-dub-sub role="status"></p>`;
}
function fileTranslateHtml(url) {
  return `<p><label>भाषा <input data-file-lang value="hi" size="4"></label>
    <button type="button" data-file-translate="${esc(url)}">🌐 फ़ाइल का अनुवाद</button></p>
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
      sub.textContent = 'डबिंग बन रही है…';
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
      out.textContent = 'अनुवाद हो रहा है…';
      const data = await api('/api/translate/file', { method: 'POST', auth: true, body: {
        fileBase64: await toBase64(fileBtn.dataset.fileTranslate),
        fileName: decodeURIComponent(fileBtn.dataset.fileTranslate.split(/[?#]/)[0].split('/').pop() || ''),
        targetLanguage: box.querySelector('[data-file-lang]').value.trim() || 'hi' } });
      out.textContent = data.translatedText;
    }
  } catch (err) { alert(`नहीं हुआ: ${err.message}`); }
});

// Har post/message ke neeche anuvaad button; backend /api/translate,
// error sach dikhta hai, nakli anuvaad nahi.
function translateHtml(text) {
  if (!text) return '';
  return `<p><button type="button" data-translate="${esc(text)}">🌐 अनुवाद</button>
    <span class="translate-out" role="status"></span></p>`;
}
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-translate]');
  if (!btn) return;
  const out = btn.parentElement.querySelector('.translate-out');
  const target = document.getElementById('settings-language')?.value || 'hi';
  btn.disabled = true;
  out.textContent = ' अनुवाद हो रहा है…';
  try {
    const data = await api('/api/translate', { method: 'POST', auth: true,
      body: { text: btn.dataset.translate, targetLanguage: target } });
    out.textContent = ` ${data.translatedText}`;
  } catch (err) {
    out.textContent = ` अनुवाद नहीं हुआ: ${err.message}`;
  } finally { btn.disabled = false; }
});

async function loadSocial() {
  const show = (id, html) => { document.getElementById(id).innerHTML = html; };
  try {
    const { posts } = await api('/api/feed', { auth: true });
    show('feed', posts.length ? posts.map((p) => `
      <article class="plan"><strong>${esc(p.authorName)}</strong>
      ${p.location ? `<small> · ${esc(p.location)}</small>` : ''}
      <p>${esc(p.text)}</p>
      ${mediaHtml(p.mediaUrl, p.mediaType, p.authorName)}
      ${translateHtml(p.text)}
      <button type="button" data-like="${esc(p.id)}">❤ पसंद</button>
      <span id="like-${esc(p.id)}"></span></article>`).join('')
      : '<p>अभी कोई पोस्ट नहीं है। पहली पोस्ट तुम करो।</p>');
    document.querySelectorAll('[data-like]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const r = await api(`/api/posts/${btn.dataset.like}/reactions`,
            { method: 'POST', auth: true, body: { type: 'love' } });
          document.getElementById(`like-${btn.dataset.like}`).textContent =
            ` ${r.counts.love ?? 0}`;
        } catch (e) { btn.textContent = `नहीं हुआ: ${e.message}`; }
      });
    });
  } catch (e) { show('feed', `<p>फ़ीड नहीं आई: ${esc(e.message)}</p>`); }
  try {
    const { stories } = await api('/api/stories', { auth: true });
    show('stories', stories.length ? stories.map((s) =>
      `<article class="plan"><strong>${esc(s.authorName)} की स्टोरी</strong>${mediaHtml(s.mediaUrl, s.mediaType, s.authorName)}${translateHtml(s.caption)}</article>`).join('')
      : '<p>अभी कोई चालू स्टोरी नहीं है।</p>');
  } catch (e) { show('stories', `<p>स्टोरी नहीं आई: ${esc(e.message)}</p>`); }
  try {
    const { posts } = await api('/api/reels', { auth: true });
    show('reels', posts.length ? posts.map((p) =>
      `<article class="plan"><strong>${esc(p.authorName)}</strong><p>${esc(p.text)}</p>${mediaHtml(p.mediaUrl, p.mediaType, p.authorName)}${translateHtml(p.text)}</article>`).join('')
      : '<p>अभी कोई रील नहीं है।</p>');
  } catch (e) { show('reels', `<p>रील्स नहीं आईं: ${esc(e.message)}</p>`); }
  try {
    const { products } = await api('/api/marketplace/products', { auth: true });
    show('products', products.length ? products.map((p) => `
      <article class="plan"><h3>${esc(p.title)}</h3>
      <p>${esc(p.description)}</p>
      <p>₹${Number(p.priceInr).toLocaleString('en-IN')} · ${esc(p.size)} · ${esc(p.color)} · ${esc(p.material)}</p>
      <p>बेचने वाला: ${esc(p.sellerName)}</p></article>`).join('')
      : '<p>अभी कोई सामान नहीं लगा है।</p>');
  } catch (e) { show('products', `<p>मार्केटप्लेस नहीं आया: ${esc(e.message)}</p>`); }
  try {
    const { complaints } = await api('/api/complaints', { auth: true });
    show('complaints', complaints.length ? complaints.map((c) => `
      <article class="plan"><strong>${esc(c.title)}</strong>
      <p>श्रेणी: ${esc(c.category)} · स्तर: ${esc(c.level)} · स्थिति: ${esc(c.status)}</p>
      <button type="button" data-escalate="${esc(c.id)}">अगला स्तर</button></article>`).join('')
      : '<p>अभी कोई शिकायत नहीं है।</p>');
    document.querySelectorAll('[data-escalate]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api(`/api/complaints/${btn.dataset.escalate}/escalate`,
            { method: 'POST', auth: true, body: {} });
          loadSocial();
        } catch (e) { btn.textContent = `नहीं हुआ: ${e.message}`; }
      });
    });
  } catch (e) { show('complaints', `<p>शिकायतें नहीं आईं: ${esc(e.message)}</p>`); }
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
    out.textContent = 'पोस्ट हो गई।';
    loadSocial();
  } catch (e) { out.textContent = `पोस्ट नहीं हुई: ${e.message}`; }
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
    out.textContent = 'सामान लग गया।';
    loadSocial();
  } catch (e) { out.textContent = `नहीं लगा: ${e.message}`; }
});

document.getElementById('complaint-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const out = document.getElementById('complaint-result');
  try {
    await api('/api/complaints', { method: 'POST', auth: true, body: {
      title: document.getElementById('complaint-title').value,
      category: document.getElementById('complaint-category').value,
    } });
    out.textContent = 'शिकायत दर्ज हो गई। बाहर कुछ नहीं भेजा गया है।';
    loadSocial();
  } catch (e) { out.textContent = `दर्ज नहीं हुई: ${e.message}`; }
});

// ---- Phase 4: messenger / wallet / payments / AI / translate / alerts ----
async function loadPhase4() {
  const show = (id, html) => { document.getElementById(id).innerHTML = html; };
  try {
    const { messages } = await api('/api/messenger/owner/broadcast', { auth: true });
    show('owner-broadcast', messages.length ? messages.map((m) =>
      `<article class="plan"><strong>kalki</strong><p>${esc(m.text)}</p>${mediaHtml(m.mediaUrl, m.mediaType, 'kalki')}${translateHtml(m.text)}</article>`).join('')
      : '<p>अभी कोई प्रसारण नहीं है।</p>');
  } catch (e) { show('owner-broadcast', `<p>प्रसारण नहीं आया: ${esc(e.message)}</p>`); }
  try {
    const { conversations } = await api('/api/messenger/conversations', { auth: true });
    show('conversations', conversations.length ? conversations.map((c) =>
      `<p>${esc(c.type)} · ${esc(c.name || c.id)}</p>`).join('')
      : '<p>अभी कोई बातचीत नहीं है। म्यूचुअल फॉलो के बाद बातचीत बनेगी।</p>');
  } catch (e) { show('conversations', `<p>बातचीत नहीं आई: ${esc(e.message)}</p>`); }
  try {
    const w = await api('/api/wallet', { auth: true });
    show('wallet', `<p>बैलेंस: ₹${Number(w.balanceInr).toLocaleString('en-IN')} · ` +
      `उपलब्ध: ₹${Number(w.availableInr).toLocaleString('en-IN')}</p>` +
      (w.transactions.length ? w.transactions.map((t) =>
        `<p>${esc(t.kind)} · ₹${Number(t.amountInr).toLocaleString('en-IN')} · ${esc(t.status)} · ${esc(t.source)}</p>`).join('')
        : '<p>अभी कोई लेन-देन नहीं है।</p>'));
  } catch (e) { show('wallet', `<p>वॉलेट नहीं आया: ${esc(e.message)}</p>`); }
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(async (pos) => {
      try {
        const { alerts, note } = await api(
          `/api/disaster/alerts?lat=${pos.coords.latitude}&lng=${pos.coords.longitude}&radiusKm=100`,
          { auth: true });
        show('disaster-alerts', alerts.length ? alerts.map((a) =>
          `<article class="plan"><strong>${esc(a.title)}</strong>
           <p>${esc(a.description)}</p><p>${esc(a.advice)}</p>
           <p>स्रोत: ${esc(a.source)} · दूरी: ${esc(a.distanceKm)} किमी</p></article>`).join('')
          : `<p>${esc(note)}</p>`);
      } catch (e) { show('disaster-alerts', `<p>चेतावनी नहीं आई: ${esc(e.message)}</p>`); }
    }, () => {
      document.getElementById('disaster-alerts').innerHTML =
        '<p>स्थान की अनुमति नहीं मिली, इसलिए स्थान वाली चेतावनी नहीं जाँची गई।</p>';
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
    out.textContent = 'संदेश मालिक को भेज दिया गया। यह सिर्फ़ तुम और मालिक देखोगे।';
  } catch (e) { out.textContent = `संदेश नहीं गया: ${e.message}`; }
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
    out.textContent = 'चैट सेटिंग सहेज दी गई।';
  } catch (e) { out.textContent = `सेटिंग नहीं सहेजी गई: ${e.message}`; }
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
      out.textContent = 'यह योजना तुम्हारे लिए मुफ़्त है। कोई भुगतान नहीं लगेगा।';
    } else if (data.checkout?.approveUrl || data.checkout?.checkoutUrl || data.checkout?.redirectUrl) {
      const url = data.checkout.approveUrl || data.checkout.checkoutUrl || data.checkout.redirectUrl;
      out.innerHTML = `भुगतान पन्ना तैयार है: <a href="${esc(url)}" target="_blank" rel="noopener">भुगतान करो</a>`;
    } else if (data.checkout?.status === 'form-ready') {
      out.textContent = 'PayU फ़ॉर्म तैयार है — भुगतान PayU के पन्ने पर होगा।';
    } else {
      out.textContent = `चेकआउट तैयार है (${data.checkout?.status ?? 'created'})। अभी कोई पैसा नहीं कटा है।`;
    }
    loadPhase4();
  } catch (e) { out.textContent = `भुगतान शुरू नहीं हुआ: ${e.message}`; }
});

document.getElementById('ai-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const out = document.getElementById('ai-result');
  out.textContent = 'AI सोच रहा है…';
  try {
    const data = await api('/api/ai/chat', { method: 'POST', auth: true, body: {
      mode: document.getElementById('ai-mode').value,
      message: document.getElementById('ai-message').value,
    } });
    out.textContent = data.text;
  } catch (e) { out.textContent = `AI जवाब नहीं आया: ${e.message}`; }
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
  } catch (e) { out.textContent = `अनुवाद नहीं हुआ: ${e.message}`; }
});


// ---- Phase 5: settings (real backend, honest errors) ----
async function loadSettings() {
  const section = document.getElementById('settings-section');
  if (!getToken()) { section.hidden = true; return; }
  section.hidden = false;
  try {
    const { settings } = await api('/api/settings', { auth: true });
    document.getElementById('settings-language').value = settings.language;
    document.getElementById('settings-dark').checked = settings.darkMode;
    document.getElementById('settings-notifications').checked = settings.notifications;
    document.getElementById('settings-active').checked = settings.activeStatus;
    document.getElementById('settings-audience').value = settings.audience;
    document.getElementById('settings-quality').value = settings.mediaQuality;
    document.body.classList.toggle('dark', settings.darkMode);
    document.getElementById('settings-result').textContent =
      settings.persisted ? 'सहेजी हुई सेटिंग लोड हुई।' : 'डिफ़ॉल्ट सेटिंग है, अभी सहेजी नहीं गई।';
  } catch (e) {
    document.getElementById('settings-result').textContent = `सेटिंग नहीं आई: ${e.message}`;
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
    out.textContent = 'सेटिंग सहेज दी गई।';
  } catch (e) { out.textContent = `सेटिंग नहीं सहेजी गई: ${e.message}`; }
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
