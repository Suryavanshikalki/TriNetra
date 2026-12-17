// TriNetra web — Phase 2. Real behaviour:
// 1) OS detection for the download hub (builds arrive in Phase 5,
//    no fake download links are shown).
// 2) Plans/pricing loaded live from the backend API.
// 3) Real register/login/logout + profile via backend -> Appwrite.
//    Errors are shown honestly; no fake login success.

const API_BASE = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? 'http://localhost:8080'
  : '';

const PLATFORMS = [
  { id: 'android', label: 'Android', match: /Android/i },
  { id: 'ios', label: 'iOS / iPhone / iPad', match: /iPhone|iPad|iPod/i },
  { id: 'windows', label: 'Windows', match: /Windows/i },
  { id: 'macos', label: 'macOS', match: /Macintosh|Mac OS/i },
  { id: 'linux', label: 'Linux', match: /Linux/i },
  { id: 'web', label: 'Web (यही पन्ना)', match: /./ },
];

function detectOs() {
  const ua = navigator.userAgent;
  return PLATFORMS.find((p) => p.id !== 'web' && p.match.test(ua)) ?? PLATFORMS.at(-1);
}

function renderDownloads() {
  const detected = detectOs();
  document.getElementById('os-line').textContent =
    `आपका डिवाइस: ${detected.label} — उसी का विकल्प सबसे ऊपर उभरा दिख रहा है।`;
  const list = document.getElementById('download-list');
  const ordered = [detected, ...PLATFORMS.filter((p) => p.id !== detected.id)];
  list.innerHTML = ordered.map((p) => `
    <li class="${p.id === detected.id ? 'detected' : ''}">
      <span>${p.label}</span>
      <span>${p.id === 'web' ? 'अभी चल रहा है' : 'बिल्ड GitHub Actions से'}</span>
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

async function loadSocial() {
  const show = (id, html) => { document.getElementById(id).innerHTML = html; };
  try {
    const { posts } = await api('/api/feed', { auth: true });
    show('feed', posts.length ? posts.map((p) => `
      <article class="plan"><strong>${esc(p.authorName)}</strong>
      ${p.location ? `<small> · ${esc(p.location)}</small>` : ''}
      <p>${esc(p.text)}</p>
      ${p.mediaUrl ? `<p><a href="${esc(p.mediaUrl)}" target="_blank" rel="noopener">मीडिया खोलो / डाउनलोड</a></p>` : ''}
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
      `<p><a href="${esc(s.mediaUrl)}" target="_blank" rel="noopener">${esc(s.authorName)} की स्टोरी</a></p>`).join('')
      : '<p>अभी कोई चालू स्टोरी नहीं है।</p>');
  } catch (e) { show('stories', `<p>स्टोरी नहीं आई: ${esc(e.message)}</p>`); }
  try {
    const { posts } = await api('/api/reels', { auth: true });
    show('reels', posts.length ? posts.map((p) =>
      `<p>${esc(p.text)} ${p.mediaUrl ? `<a href="${esc(p.mediaUrl)}" target="_blank" rel="noopener">रील चलाओ</a>` : ''}</p>`).join('')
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
      `<article class="plan"><strong>kalki</strong><p>${esc(m.text)}</p></article>`).join('')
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
