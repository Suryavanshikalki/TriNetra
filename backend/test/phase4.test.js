import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHmac } from 'node:crypto';
import { createHandler } from '../src/app.js';
import { OWNER_EMAIL } from '../src/owner.js';
import { splitRevenue, walletBalance } from '../src/revenue.js';
import { evaluateAiAccess, applyAiUsage } from '../src/ai.js';
import { payuRequestHash, payuResponseHash } from '../src/payments/payu.js';
import { filterAlerts, haversineKm } from '../src/services.js';

// Fake network: Appwrite REST + payment/AI/translation providers.
// TriNetra logic is real; only the network is stubbed. No real charge,
// no real AI call, no real alert source is touched.
function fakeNetwork() {
  const users = new Map(); const sessions = new Map();
  const collections = new Map();
  let seq = 0;
  const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
  const coll = (id) => { if (!collections.has(id)) collections.set(id, new Map()); return collections.get(id); };

  const fetchImpl = async (url, opts = {}) => {
    const u = new URL(url);
    const body = opts.body && typeof opts.body === 'string' && opts.headers?.['content-type']?.includes('json')
      ? JSON.parse(opts.body) : {};
    const sessionSecret = opts.headers?.['x-appwrite-session'];

    // --- AI providers ---
    if (u.hostname === 'generativelanguage.googleapis.com') {
      return json(200, { candidates: [{ content: { parts: [{ text: 'Gemini jawab' }] } }] });
    }
    if (u.hostname === 'api.openai.com') {
      return json(200, { choices: [{ message: { content: 'OpenAI jawab' } }] });
    }
    // --- Translation ---
    if (u.hostname === 'translation.googleapis.com') {
      return json(200, { data: { translations: [{ translatedText: 'नमस्ते', detectedSourceLanguage: 'en' }] } });
    }
    // --- PayPal ---
    if (u.pathname === '/v1/oauth2/token') return json(200, { access_token: 'pp-token' });
    if (u.pathname === '/v2/checkout/orders') {
      return json(201, { id: 'PP-ORDER-1', links: [{ rel: 'approve', href: 'https://paypal.example/approve' }] });
    }
    // --- Paddle ---
    if (u.hostname.includes('paddle.com') && u.pathname === '/transactions') {
      return json(201, { data: { id: 'txn_paddle_1', checkout: { url: 'https://paddle.example/checkout' } } });
    }
    // --- Adyen ---
    if (u.pathname === '/checkout/v71/sessions') {
      return json(201, { id: 'CS-1', sessionData: 'sess-data', url: 'https://adyen.example/pay' });
    }
    // --- Appwrite account ---
    if (u.pathname === '/v1/account' && opts.method === 'POST') {
      if (users.has(body.email)) return json(409, { message: 'exists' });
      const user = { $id: `user-${++seq}`, name: body.name, email: body.email,
        password: body.password, emailVerification: body.email === OWNER_EMAIL,
        phone: '', phoneVerification: false };
      users.set(body.email, user);
      const { password, ...pub } = user; return json(201, pub);
    }
    if (u.pathname === '/v1/account/sessions/email') {
      const user = users.get(body.email);
      if (!user || user.password !== body.password) return json(401, { message: 'bad' });
      const secret = `secret-${++seq}`; sessions.set(secret, body.email);
      return json(201, { $id: `s${seq}`, userId: user.$id, secret });
    }
    if (u.pathname === '/v1/account' && (!opts.method || opts.method === 'GET')) {
      const email = sessions.get(sessionSecret);
      if (!email) return json(401, { message: 'bad session' });
      const { password, ...pub } = users.get(email); return json(200, pub);
    }
    const m = /^\/v1\/databases\/db1\/collections\/([^/]+)\/documents(?:\/(.+))?$/.exec(u.pathname);
    if (m) {
      const docs = coll(decodeURIComponent(m[1]));
      const docId = m[2] ? decodeURIComponent(m[2]) : null;
      if (opts.method === 'GET' && !docId) return json(200, { total: docs.size, documents: [...docs.values()] });
      if (opts.method === 'GET') { const d = docs.get(docId); return d ? json(200, d) : json(404, { message: 'nf' }); }
      if (opts.method === 'POST') {
        const id = body.documentId === 'unique()' ? `doc-${++seq}` : body.documentId;
        const doc = { $id: id, ...body.data }; docs.set(id, doc); return json(201, doc);
      }
      if (opts.method === 'PATCH') {
        const d = docs.get(docId); if (!d) return json(404, { message: 'nf' });
        Object.assign(d, body.data); return json(200, d);
      }
      if (opts.method === 'DELETE') {
        if (!docs.delete(docId)) return json(404, { message: 'nf' });
        return { ok: true, status: 204, json: async () => null };
      }
    }
    return json(404, { message: `fake: no route ${opts.method} ${u.hostname}${u.pathname}` });
  };
  return { fetchImpl, collections, users };
}

const ENV = {
  APPWRITE_ENDPOINT: 'https://appwrite.example.test', APPWRITE_PROJECT_ID: 'proj1',
  APPWRITE_API_KEY: 'test-key', APPWRITE_DATABASE_ID: 'db1',
  APPWRITE_USERS_COLLECTION_ID: 'users',
  APPWRITE_CONNECTIONS_COLLECTION_ID: 'connections',
  APPWRITE_CONVERSATIONS_COLLECTION_ID: 'conversations',
  APPWRITE_MESSAGES_COLLECTION_ID: 'messages',
  APPWRITE_CHAT_SETTINGS_COLLECTION_ID: 'chatSettings',
  APPWRITE_WALLET_COLLECTION_ID: 'wallet',
  APPWRITE_PAYMENTS_COLLECTION_ID: 'payments',
  APPWRITE_AI_USAGE_COLLECTION_ID: 'aiUsage',
  APPWRITE_ALERTS_COLLECTION_ID: 'alerts',
  ZEGOCLOUD_APP_ID: 'zego-app', ZEGOCLOUD_APP_SIGN: 'zego-sign-test',
  RENDER_REALTIME_URL: 'https://realtime.example.test',
  PAYU_MERCHANT_KEY: 'payu-key', PAYU_MERCHANT_SALT: 'payu-salt',
  PAYPAL_CLIENT_ID: 'pp-client', PAYPAL_SECRET: 'pp-secret',
  PADDLE_API_KEY: 'paddle-key', PADDLE_PRICE_ID: 'pri_123',
  PADDLE_WEBHOOK_SECRET: 'paddle-whsec',
  ADYEN_API_KEY: 'adyen-key', ADYEN_MERCHANT_ACCOUNT: 'TriNetraIN',
  ADYEN_HMAC_KEY: '00112233445566778899AABBCCDDEEFF',
  APPLOVIN_SDK_KEY: 'applovin-sdk', ADMOB_APP_ID_ANDROID: 'ca-app-pub-x',
  META_ADS_APP_ID: 'meta-ads-app',
  GEMINI_API_KEY: 'gemini-test', GOOGLE_CLOUD_TRANSLATION: 'translate-test',
};

let server; let base; let fake;
let ownerToken; let userToken; let friendToken;
let ownerId; let userId; let friendId;
before(async () => {
  fake = fakeNetwork();
  server = createServer(createHandler({ env: ENV, fetchImpl: fake.fetchImpl }));
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  const reg = async (email, name) => {
    const res = await fetch(`${base}/api/auth/register`, { method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, name, password: 'password123' }) });
    const data = await res.json();
    return { token: data.sessionSecret, id: data.user.id };
  };
  ({ token: ownerToken, id: ownerId } = await reg(OWNER_EMAIL, 'Kalki'));
  ({ token: userToken, id: userId } = await reg('user@example.com', 'User'));
  ({ token: friendToken, id: friendId } = await reg('friend@example.com', 'Friend'));
});
after(() => server.close());

const call = async (method, path, payload, token = userToken, headers = {}) => {
  const res = await fetch(`${base}${path}`, { method,
    headers: { 'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    body: payload === undefined ? undefined : JSON.stringify(payload) });
  return { status: res.status, data: await res.json().catch(() => ({})) };
};

test('revenue split: 70/30, 25/75, 100%, pro 70/30, wallet balance', () => {
  assert.deepEqual(
    (({ trinetraInr, userInr }) => [trinetraInr, userInr])(splitRevenue('free-boost', 1000)), [700, 300]);
  assert.deepEqual(
    (({ trinetraInr, userInr }) => [trinetraInr, userInr])(splitRevenue('paid-boost-day', 349)), [87.25, 261.75]);
  assert.equal(splitRevenue('paid-boost-monetize-month', 20000).userInr, 20000);
  assert.equal(splitRevenue('pro-auto-boost', 28000).userInr, 19600);
  assert.equal(splitRevenue('ai-chatbot', 2499).trinetraInr, 2499);
  assert.equal(splitRevenue('nope', 10).ok, false);
  const bal = walletBalance([
    { kind: 'credit', status: 'completed', amountInr: 500 },
    { kind: 'payout', status: 'pending', amountInr: 200 },
    { kind: 'debit', status: 'completed', amountInr: 50 },
  ]);
  assert.deepEqual([bal.balanceInr, bal.heldInr, bal.availableInr], [450, 200, 250]);
});

test('messenger: mutual rule enforced + persisted, unfollow band', async () => {
  // Bina mutual conversation nahi banegi
  const denied = await call('POST', '/api/messenger/conversations', { otherUserId: friendId });
  assert.equal(denied.status, 403); assert.equal(denied.data.error, 'mutual-required');
  // Dono taraf follow + accept
  await call('POST', '/api/messenger/connections', { action: 'request', otherUserId: friendId });
  await call('POST', '/api/messenger/connections', { action: 'accept', otherUserId: userId }, friendToken);
  const half = await call('GET', `/api/messenger/connections/${friendId}`);
  assert.equal(half.data.status.canMessage, false); // abhi one-way hai
  await call('POST', '/api/messenger/connections', { action: 'request', otherUserId: userId }, friendToken);
  const acc = await call('POST', '/api/messenger/connections', { action: 'accept', otherUserId: friendId });
  assert.equal(acc.data.status.canMessage, true);
  assert.equal(acc.data.persisted, true);
  const conv = await call('POST', '/api/messenger/conversations', { otherUserId: friendId });
  assert.equal(conv.status, 201);
  const convId = conv.data.conversation.id;
  const msg = await call('POST', `/api/messenger/conversations/${convId}/messages`, { text: 'Namaste dost' });
  assert.equal(msg.status, 201);
  const list = await call('GET', `/api/messenger/conversations/${convId}/messages`, undefined, friendToken);
  assert.equal(list.data.messages.length, 1);
  // Unfollow karte hi msg band
  await call('POST', '/api/messenger/connections', { action: 'unfollow', otherUserId: friendId });
  const blocked = await call('POST', `/api/messenger/conversations/${convId}/messages`, { text: 'phir se' });
  assert.equal(blocked.status, 403);
  // Chat settings
  const set = await call('PUT', '/api/messenger/settings',
    { theme: 'dark', wallpaper: 'https://x.test/w.jpg', callEnabled: false, msgEnabled: true });
  assert.equal(set.data.settings.theme, 'dark');
  assert.equal(set.data.settings.callEnabled, false);
  const got = await call('GET', '/api/messenger/settings');
  assert.equal(got.data.settings.callEnabled, false);
});

test('Kalki owner chat: broadcast public, private sirf user+owner', async () => {
  const notOwner = await call('POST', '/api/messenger/owner/broadcast', { text: 'main owner nahi' });
  assert.equal(notOwner.status, 403);
  const bc = await call('POST', '/api/messenger/owner/broadcast',
    { text: 'Sabko namaste, main Kalki' }, ownerToken);
  assert.equal(bc.status, 201); assert.equal(bc.data.visibility, 'public-broadcast');
  const bcList = await call('GET', '/api/messenger/owner/broadcast', undefined, friendToken);
  assert.equal(bcList.data.messages.length, 1);
  const priv = await call('POST', '/api/messenger/owner/message', { text: 'Kalki ji, madad chahiye' });
  assert.equal(priv.status, 201);
  const ownerInbox = await call('GET', '/api/messenger/owner/inbox', undefined, ownerToken);
  assert.equal(ownerInbox.data.messages.length, 1);
  const friendInbox = await call('GET', '/api/messenger/owner/inbox', undefined, friendToken);
  assert.equal(friendInbox.data.messages.length, 0); // dusra user nahi dekh sakta
  const reply = await call('POST', '/api/messenger/owner/reply',
    { toUserId: userId, text: 'Batao, kya hua' }, ownerToken);
  assert.equal(reply.status, 201);
  const myInbox = await call('GET', '/api/messenger/owner/inbox');
  assert.equal(myInbox.data.messages.length, 2);
});

test('calls token: mutual + settings check, config missing 503', async () => {
  const noMutual = await call('POST', '/api/calls/token', { otherUserId: ownerId });
  assert.equal(noMutual.status, 403);
  const ok = await call('POST', '/api/calls/token', { roomId: 'room-1' });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.appId, 'zego-app');
  assert.ok(ok.data.token.includes('.'));
  assert.equal(ok.data.realtimeUrl, 'https://realtime.example.test');
  assert.match(ok.data.note, /token04/); // sach likha hai, daava nahi
  const srv = createServer(createHandler({ env: { ...ENV, ZEGOCLOUD_APP_SIGN: '' }, fetchImpl: fake.fetchImpl }));
  await new Promise((r) => srv.listen(0, r));
  const res = await fetch(`http://127.0.0.1:${srv.address().port}/api/calls/token`, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${userToken}` },
    body: JSON.stringify({}) });
  assert.equal(res.status, 503);
  assert.ok((await res.json()).missing.includes('ZEGOCLOUD_APP_SIGN'));
  srv.close();
});

test('wallet: owner credit, balance, payout request hold, insufficient', async () => {
  const denied = await call('POST', '/api/wallet/credit', { userId, amountInr: 100 });
  assert.equal(denied.status, 403);
  const credit = await call('POST', '/api/wallet/credit',
    { userId, amountInr: 1000, planId: 'free-boost', source: 'boost-revenue' }, ownerToken);
  assert.equal(credit.status, 201);
  assert.equal(credit.data.split.userInr, 300);
  const wallet = await call('GET', '/api/wallet');
  assert.equal(wallet.data.balanceInr, 1000);
  assert.equal(wallet.data.transactions.length, 1);
  const payout = await call('POST', '/api/wallet/payout-request', { amountInr: 400 });
  assert.equal(payout.status, 201);
  assert.match(payout.data.message, /abhi nahi hua/);
  const after2 = await call('GET', '/api/wallet');
  assert.equal(after2.data.availableInr, 600);
  const tooMuch = await call('POST', '/api/wallet/payout-request', { amountInr: 99999 });
  assert.equal(tooMuch.status, 402);
});

test('payments: owner free skip, 4 gateways checkout structure, charged false', async () => {
  const gateways = await call('GET', '/api/payments/gateways', undefined, null);
  assert.equal(gateways.data.gateways.length, 4);
  assert.ok(gateways.data.gateways.every((g) => g.configured));
  const ownerFree = await call('POST', '/api/payments/checkout',
    { planId: 'ai-super-agentic', gateway: 'payu' }, ownerToken);
  assert.equal(ownerFree.data.status, 'owner-free');
  assert.equal(ownerFree.data.priceInr, 0);
  assert.equal(ownerFree.data.charged, false);

  const payu = await call('POST', '/api/payments/checkout', { planId: 'paid-boost-day', gateway: 'payu' });
  assert.equal(payu.status, 201);
  assert.equal(payu.data.charged, false);
  assert.equal(payu.data.checkout.status, 'form-ready');
  assert.equal(payu.data.checkout.fields.amount, '349.00');
  assert.equal(payu.data.checkout.fields.hash, payuRequestHash({
    key: 'payu-key', txnid: payu.data.checkout.fields.txnid, amount: '349.00',
    productinfo: 'paid-boost-day', firstname: 'User', email: 'user@example.com', salt: 'payu-salt',
  }));
  assert.equal(payu.data.split.userInr, 261.75);

  const pp = await call('POST', '/api/payments/checkout', { planId: 'ai-chatbot', gateway: 'braintree-paypal' });
  assert.equal(pp.data.checkout.orderId, 'PP-ORDER-1');
  assert.ok(pp.data.checkout.approveUrl);
  assert.equal(pp.data.charged, false);

  const paddle = await call('POST', '/api/payments/checkout', { planId: 'ai-agentic', gateway: 'paddle' });
  assert.equal(paddle.data.checkout.transactionId, 'txn_paddle_1');

  const adyen = await call('POST', '/api/payments/checkout', { planId: 'unlimited-media', gateway: 'adyen' });
  assert.equal(adyen.data.checkout.sessionId, 'CS-1');

  const history = await call('GET', '/api/payments/history');
  assert.equal(history.data.payments.length, 4);

  // Webhook: PayU sahi hash = paid, galat hash = reject
  const txnid = payu.data.checkout.fields.txnid;
  const goodHash = payuResponseHash({
    salt: 'payu-salt', status: 'success', email: 'user@example.com', firstname: 'User',
    productinfo: 'paid-boost-day', amount: '349.00', txnid, key: 'payu-key',
  });
  const hook = await call('POST', '/api/payments/webhook/payu', {
    status: 'success', email: 'user@example.com', firstname: 'User',
    productinfo: 'paid-boost-day', amount: '349.00', txnid, hash: goodHash,
  }, null);
  assert.equal(hook.data.verified, true); assert.equal(hook.data.matched, true);
  const badHook = await call('POST', '/api/payments/webhook/payu',
    { status: 'success', txnid, hash: 'galat' }, null);
  assert.equal(badHook.status, 400);

  // Paddle webhook signature
  const raw = JSON.stringify({ event_type: 'transaction.completed' });
  const ts = '1700000000';
  const h1 = createHmac('sha256', 'paddle-whsec').update(`${ts}:${raw}`).digest('hex');
  const paddleHook = await fetch(`${base}/api/payments/webhook/paddle`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'paddle-signature': `ts=${ts};h1=${h1}` },
    body: raw,
  });
  assert.equal(paddleHook.status, 200);
});

test('payments: gateway config missing = 503 saaf', async () => {
  const srv = createServer(createHandler({
    env: { ...ENV, PAYU_MERCHANT_SALT: '' }, fetchImpl: fake.fetchImpl }));
  await new Promise((r) => srv.listen(0, r));
  const res = await fetch(`http://127.0.0.1:${srv.address().port}/api/payments/checkout`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${userToken}` },
    body: JSON.stringify({ planId: 'ai-chatbot', gateway: 'payu' }) });
  const data = await res.json();
  assert.equal(res.status, 503);
  assert.ok(data.missing.includes('PAYU_MERCHANT_SALT'));
  assert.equal(data.charged, undefined);
  srv.close();
});

test('ads config: client-safe IDs hi, secret nahi', async () => {
  const res = await call('GET', '/api/ads/config', undefined, null);
  assert.equal(res.data.ads.configured.applovin, true);
  assert.equal(res.data.ads.configured.admob, true);
  assert.equal(res.data.ads.configured.metaAds, true);
  assert.equal(JSON.stringify(res.data).includes('zego-sign'), false);
  assert.equal(JSON.stringify(res.data).includes('payu-salt'), false);
});

test('AI credits pure logic: free 8/day, agentic 20 once, owner unlimited', () => {
  const user = { email: 'u@x.com', emailVerified: true };
  const owner = { email: OWNER_EMAIL, emailVerified: true };
  assert.equal(evaluateAiAccess({ mode: 'chatbot', user, usage: { chatbotCount: 7, chatbotDate: new Date().toISOString().slice(0, 10) } }).allowed, true);
  assert.equal(evaluateAiAccess({ mode: 'chatbot', user, usage: { chatbotCount: 8, chatbotDate: new Date().toISOString().slice(0, 10) } }).allowed, false);
  const free = evaluateAiAccess({ mode: 'agentic', user, usage: {} });
  assert.equal(free.allowed, true); assert.equal(free.freeGrant, 20); assert.equal(free.balanceAfter, 19);
  const used = applyAiUsage({}, free, 'agentic');
  assert.equal(used.creditsByMode.agentic, 19); assert.equal(used.agenticFreeUsed, true);
  assert.equal(evaluateAiAccess({ mode: 'super', user, usage: { creditsBalance: 0 } }).priceInr, 9999);
  assert.equal(evaluateAiAccess({ mode: 'os', user, usage: { creditsBalance: 0 } }).packCredits, 5000);
  assert.equal(evaluateAiAccess({ mode: 'super', user: owner, usage: {} }).reason, 'owner-free');
});

test('AI chat endpoint: provider jawab, credits ghate, owner free, 402/503 sach', async () => {
  const chat = await call('POST', '/api/ai/chat', { mode: 'chatbot', message: 'Namaste' });
  assert.equal(chat.status, 200);
  assert.equal(chat.data.provider, 'gemini');
  assert.equal(chat.data.text, 'Gemini jawab');
  const agentic = await call('POST', '/api/ai/chat', { mode: 'agentic', message: 'App banao' });
  assert.equal(agentic.data.access.freeGrant, 20);
  assert.equal(agentic.data.usage.creditsByMode.agentic, 19);
  const superDenied = await call('POST', '/api/ai/chat', { mode: 'super', message: 'socho' });
  assert.equal(superDenied.status, 402);
  assert.equal(superDenied.data.priceInr, 9999);
  // Client ke kehne par subscription nahi khulega
  const fakeSub = await call('POST', '/api/ai/chat',
    { mode: 'super', message: 'socho', hasSubscription: true });
  assert.equal(fakeSub.status, 402);
  const grant = await call('POST', '/api/ai/credits/grant',
    { userId, credits: 900, mode: 'super' }, ownerToken);
  assert.equal(grant.data.creditsBalance, 900);
  const superOk = await call('POST', '/api/ai/chat', { mode: 'super', message: 'socho' });
  assert.equal(superOk.status, 200);
  const ownerChat = await call('POST', '/api/ai/chat', { mode: 'os', message: 'OS banao' }, ownerToken);
  assert.equal(ownerChat.status, 200);
  assert.equal(ownerChat.data.access.reason, 'owner-free');
  // Provider config missing = 503, nakli jawab nahi
  const srv = createServer(createHandler({
    env: { ...ENV, GEMINI_API_KEY: '' }, fetchImpl: fake.fetchImpl }));
  await new Promise((r) => srv.listen(0, r));
  const res = await fetch(`http://127.0.0.1:${srv.address().port}/api/ai/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ mode: 'chatbot', message: 'hi' }) });
  assert.equal(res.status, 503);
  srv.close();
});

test('translation: asal provider jawab, config missing 503', async () => {
  const t = await call('POST', '/api/translate', { text: 'Hello', targetLanguage: 'hi' });
  assert.equal(t.status, 200);
  assert.equal(t.data.translatedText, 'नमस्ते');
  const srv = createServer(createHandler({
    env: { ...ENV, GOOGLE_CLOUD_TRANSLATION: '' }, fetchImpl: fake.fetchImpl }));
  await new Promise((r) => srv.listen(0, r));
  const res = await fetch(`http://127.0.0.1:${srv.address().port}/api/translate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${userToken}` },
    body: JSON.stringify({ text: 'Hello', targetLanguage: 'hi' }) });
  assert.equal(res.status, 503);
  srv.close();
});

test('disaster alerts: location filter, lead days, koi nakli alert nahi', async () => {
  const empty = await call('GET', '/api/disaster/alerts?lat=25.6&lng=85.1');
  assert.equal(empty.data.alerts.length, 0);
  assert.match(empty.data.note, /nakli alert nahi/);
  const denied = await call('POST', '/api/disaster/alerts',
    { title: 'Baadh', source: 'IMD', lat: 25.6, lng: 85.1 });
  assert.equal(denied.status, 403);
  const starts = new Date(Date.now() + 2 * 86400000).toISOString();
  const created = await call('POST', '/api/disaster/alerts', {
    title: 'Bhari barish chetaavni', source: 'IMD adhikarik suchna',
    description: 'Patna me bhari barish sambhav', advice: 'Neeche ilaake se bacho',
    lat: 25.6, lng: 85.1, startsAt: starts,
    endsAt: new Date(Date.now() + 3 * 86400000).toISOString(),
  }, ownerToken);
  assert.equal(created.status, 201);
  const near = await call('GET', '/api/disaster/alerts?lat=25.61&lng=85.11&radiusKm=50');
  assert.equal(near.data.alerts.length, 1);
  assert.ok(near.data.alerts[0].warningLeadDays >= 1.9);
  assert.ok(near.data.alerts[0].distanceKm < 5);
  const far = await call('GET', '/api/disaster/alerts?lat=28.6&lng=77.2&radiusKm=50');
  assert.equal(far.data.alerts.length, 0);
  assert.ok(haversineKm(25.6, 85.1, 28.6, 77.2) > 700);
  assert.equal(filterAlerts([{ title: 'x', status: 'cancelled' }], {}).length, 0);
});
