import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHandler } from '../src/app.js';
import { publicSettings, validateSettingsUpdate, SETTINGS_DEFAULTS } from '../src/settings.js';

// Fake Appwrite network only; TriNetra logic is real.
function fakeNetwork() {
  const users = new Map(); const sessions = new Map(); const collections = new Map();
  let seq = 0;
  const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
  const coll = (id) => { if (!collections.has(id)) collections.set(id, new Map()); return collections.get(id); };
  return async (url, opts = {}) => {
    const u = new URL(url);
    const body = opts.body && typeof opts.body === 'string' ? JSON.parse(opts.body) : {};
    const secret = opts.headers?.['x-appwrite-session'];
    if (u.pathname === '/v1/account' && opts.method === 'POST') {
      const user = { $id: `user-${++seq}`, name: body.name, email: body.email, password: body.password, emailVerification: true, phone: '', phoneVerification: false };
      users.set(body.email, user);
      const { password, ...pub } = user; return json(201, pub);
    }
    if (u.pathname === '/v1/account/sessions/email') {
      const user = users.get(body.email);
      if (!user || user.password !== body.password) return json(401, { message: 'bad' });
      const s = `secret-${++seq}`; sessions.set(s, body.email);
      return json(201, { $id: `s${seq}`, userId: user.$id, secret: s });
    }
    if (u.pathname === '/v1/account') {
      const email = sessions.get(secret);
      if (!email) return json(401, { message: 'bad session' });
      const { password, ...pub } = users.get(email); return json(200, pub);
    }
    const m = /^\/v1\/databases\/db1\/collections\/([^/]+)\/documents(?:\/(.+))?$/.exec(u.pathname);
    if (m) {
      const docs = coll(decodeURIComponent(m[1]));
      const docId = m[2] ? decodeURIComponent(m[2]) : null;
      if (opts.method === 'GET' && docId) { const d = docs.get(docId); return d ? json(200, d) : json(404, { message: 'nf' }); }
      if (opts.method === 'POST') {
        const id = body.documentId === 'unique()' ? `doc-${++seq}` : body.documentId;
        const doc = { $id: id, ...body.data }; docs.set(id, doc); return json(201, doc);
      }
      if (opts.method === 'PATCH') {
        const doc = { ...docs.get(docId), ...body.data }; docs.set(docId, doc); return json(200, doc);
      }
    }
    return json(404, { message: 'unknown fake route' });
  };
}

const ENV = {
  APPWRITE_ENDPOINT: 'https://appwrite.example',
  APPWRITE_PROJECT_ID: 'proj1',
  APPWRITE_API_KEY: 'test-key-not-real',
  APPWRITE_DATABASE_ID: 'db1',
  APPWRITE_USERS_COLLECTION_ID: 'users',
  APPWRITE_USER_SETTINGS_COLLECTION_ID: 'user_settings',
};

let server; let base;
before(async () => {
  server = createServer(createHandler({ env: ENV, fetchImpl: fakeNetwork() }));
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

async function call(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

test('settings defaults and validation are real', () => {
  assert.deepEqual(publicSettings(null), { ...SETTINGS_DEFAULTS, persisted: false });
  assert.equal(validateSettingsUpdate({ darkMode: 'yes' }).ok, false);
  assert.equal(validateSettingsUpdate({ audience: 'everyone' }).ok, false);
  assert.equal(validateSettingsUpdate({}).ok, false);
  assert.deepEqual(validateSettingsUpdate({ language: 'bn', darkMode: true }).value, { language: 'bn', darkMode: true });
});

test('settings GET defaults, PUT persists, GET reads back (Appwrite-backed)', async () => {
  await call('/api/auth/register', { method: 'POST', body: { email: 'a@example.com', password: 'password123', name: 'A' } });
  const login = await call('/api/auth/login', { method: 'POST', body: { email: 'a@example.com', password: 'password123' } });
  const token = login.body.sessionSecret;
  assert.ok(token);

  const first = await call('/api/settings', { token });
  assert.equal(first.status, 200);
  assert.equal(first.body.settings.persisted, false);
  assert.equal(first.body.settings.language, 'hi');

  const saved = await call('/api/settings', {
    method: 'PUT', token,
    body: { language: 'en', darkMode: true, audience: 'private', activeStatus: false, mediaQuality: 'auto' },
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.settings.persisted, true);
  assert.equal(saved.body.settings.darkMode, true);
  assert.equal(saved.body.settings.audience, 'private');

  const again = await call('/api/settings', { token });
  assert.equal(again.body.settings.language, 'en');
  assert.equal(again.body.settings.activeStatus, false);
  assert.equal(again.body.settings.notifications, true);
});

test('settings rejects invalid values and missing login', async () => {
  const noAuth = await call('/api/settings');
  assert.equal(noAuth.status, 401);
  await call('/api/auth/register', { method: 'POST', body: { email: 'b@example.com', password: 'password123', name: 'B' } });
  const login = await call('/api/auth/login', { method: 'POST', body: { email: 'b@example.com', password: 'password123' } });
  const bad = await call('/api/settings', { method: 'PUT', token: login.body.sessionSecret, body: { audience: 'all' } });
  assert.equal(bad.status, 400);
});

test('settings without Appwrite collection env is a clear 503, never fake success', async () => {
  const env2 = { ...ENV };
  delete env2.APPWRITE_USER_SETTINGS_COLLECTION_ID;
  const srv = createServer(createHandler({ env: env2, fetchImpl: fakeNetwork() }));
  await new Promise((r) => srv.listen(0, r));
  const b = `http://127.0.0.1:${srv.address().port}`;
  const reg = await fetch(b + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'c@example.com', password: 'password123', name: 'C' }) });
  assert.equal(reg.status, 201);
  const login = await (await fetch(b + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'c@example.com', password: 'password123' }) })).json();
  const res = await fetch(b + '/api/settings', { headers: { authorization: `Bearer ${login.sessionSecret}` } });
  const body = await res.json();
  assert.equal(res.status, 503);
  assert.ok(body.missing.includes('APPWRITE_USER_SETTINGS_COLLECTION_ID'));
  srv.close();
});
