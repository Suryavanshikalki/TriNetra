import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHandler } from '../src/app.js';
import { OWNER_EMAIL } from '../src/owner.js';
import {
  emptyConnections,
  requestFollow,
  acceptFollow,
  unfollow,
  block,
  unblock,
  connectionStatus,
} from '../src/connections.js';

// In-memory fake of the Appwrite REST API. This mocks the NETWORK call
// only; all TriNetra logic under test is the real code.
function fakeAppwrite() {
  const users = new Map(); // email -> user (password kept only in fake)
  const sessions = new Map(); // secret -> email
  const docs = new Map(); // documentId -> doc
  let seq = 0;

  const json = (status, body) => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });

  const fetchImpl = async (url, opts = {}) => {
    const u = new URL(url);
    const body = opts.body ? JSON.parse(opts.body) : {};
    const sessionSecret = opts.headers?.['x-appwrite-session'];

    if (u.pathname === '/v1/account' && opts.method === 'POST') {
      if (users.has(body.email)) return json(409, { message: 'User already exists' });
      const user = {
        $id: `user-${++seq}`,
        name: body.name,
        email: body.email,
        password: body.password,
        emailVerification: body.email === OWNER_EMAIL, // owner Gmail verified in fake
        phone: '',
        phoneVerification: false,
      };
      users.set(body.email, user);
      const { password, ...pub } = user;
      return json(201, pub);
    }
    if (u.pathname === '/v1/account/sessions/email' && opts.method === 'POST') {
      const user = users.get(body.email);
      if (!user || user.password !== body.password) {
        return json(401, { message: 'Invalid credentials' });
      }
      const secret = `secret-${++seq}`;
      sessions.set(secret, body.email);
      return json(201, { $id: `sess-${seq}`, userId: user.$id, secret });
    }
    if (u.pathname === '/v1/account' && (!opts.method || opts.method === 'GET')) {
      const email = sessions.get(sessionSecret);
      if (!email) return json(401, { message: 'Invalid session' });
      const { password, ...pub } = users.get(email);
      return json(200, pub);
    }
    if (u.pathname === '/v1/account/sessions/current' && opts.method === 'DELETE') {
      if (!sessions.delete(sessionSecret)) return json(401, { message: 'Invalid session' });
      return { ok: true, status: 204, json: async () => null };
    }
    const docMatch = /^\/v1\/databases\/db1\/collections\/users\/documents(?:\/(.+))?$/.exec(u.pathname);
    if (docMatch) {
      const docId = docMatch[1] ? decodeURIComponent(docMatch[1]) : null;
      if (opts.method === 'GET') {
        const doc = docs.get(docId);
        return doc ? json(200, doc) : json(404, { message: 'Document not found' });
      }
      if (opts.method === 'POST') {
        const doc = { $id: body.documentId, ...body.data };
        docs.set(body.documentId, doc);
        return json(201, doc);
      }
      if (opts.method === 'PATCH') {
        const doc = docs.get(docId);
        if (!doc) return json(404, { message: 'Document not found' });
        Object.assign(doc, body.data);
        return json(200, doc);
      }
    }
    return json(404, { message: `fake appwrite: no route ${opts.method} ${u.pathname}` });
  };

  return { fetchImpl, users, sessions, docs };
}

const ENV = {
  APPWRITE_ENDPOINT: 'https://appwrite.example.test',
  APPWRITE_PROJECT_ID: 'proj1',
  APPWRITE_API_KEY: 'test-key-not-real',
  APPWRITE_DATABASE_ID: 'db1',
  APPWRITE_USERS_COLLECTION_ID: 'users',
};

let server;
let base;
let fake;

before(async () => {
  fake = fakeAppwrite();
  server = createServer(createHandler({ env: ENV, fetchImpl: fake.fetchImpl }));
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const post = (path, payload, token) => fetch(`${base}${path}`, {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  },
  body: JSON.stringify(payload),
});

test('register + login + me: owner verified Gmail is owner, others are not', async () => {
  const reg = await post('/api/auth/register', {
    email: OWNER_EMAIL, password: 'owner-pass-123', name: 'Kalki',
  });
  assert.equal(reg.status, 201);
  const regBody = await reg.json();
  assert.equal(regBody.ok, true);
  assert.ok(regBody.sessionSecret);
  assert.equal(regBody.isOwner, true); // fake marks owner email verified

  const me = await fetch(`${base}/api/auth/me`, {
    headers: { authorization: `Bearer ${regBody.sessionSecret}` },
  }).then((r) => r.json());
  assert.equal(me.user.email, OWNER_EMAIL);
  assert.equal(me.isOwner, true);

  const reg2 = await post('/api/auth/register', {
    email: 'user@example.com', password: 'user-pass-123', name: 'User',
  });
  const reg2Body = await reg2.json();
  assert.equal(reg2Body.isOwner, false);

  const login = await post('/api/auth/login', {
    email: 'user@example.com', password: 'user-pass-123',
  });
  assert.equal(login.status, 200);

  const bad = await post('/api/auth/login', {
    email: 'user@example.com', password: 'wrong-password',
  });
  assert.equal(bad.status, 401);

  const dup = await post('/api/auth/register', {
    email: 'user@example.com', password: 'user-pass-123', name: 'Again',
  });
  assert.equal(dup.status, 409);
});

test('validation and missing token fail clearly', async () => {
  assert.equal((await post('/api/auth/login', { email: 'nope', password: 'long-enough' })).status, 400);
  assert.equal((await post('/api/auth/login', { email: 'a@b.com', password: 'short' })).status, 400);
  assert.equal((await fetch(`${base}/api/auth/me`)).status, 401);
  assert.equal((await fetch(`${base}/api/profile`)).status, 401);
});

test('profile GET/PUT round-trip through Appwrite documents', async () => {
  const login = await post('/api/auth/login', {
    email: 'user@example.com', password: 'user-pass-123',
  }).then((r) => r.json());
  const token = login.sessionSecret;

  const beforeSave = await fetch(`${base}/api/profile`, {
    headers: { authorization: `Bearer ${token}` },
  }).then((r) => r.json());
  assert.equal(beforeSave.profileSaved, false);
  assert.equal(beforeSave.profile.bio, '');

  const put = await fetch(`${base}/api/profile`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({
      bio: 'Namaste', photoUrl: 'https://example.com/p.jpg',
      coverUrl: '', status: 'online', appLock: true,
    }),
  });
  assert.equal(put.status, 200);
  const putBody = await put.json();
  assert.equal(putBody.profile.bio, 'Namaste');
  assert.equal(putBody.profile.appLock, true);

  const afterSave = await fetch(`${base}/api/profile`, {
    headers: { authorization: `Bearer ${token}` },
  }).then((r) => r.json());
  assert.equal(afterSave.profileSaved, true);
  assert.equal(afterSave.profile.status, 'online');

  const badUrl = await fetch(`${base}/api/profile`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ photoUrl: 'http://insecure.example.com/p.jpg' }),
  });
  assert.equal(badUrl.status, 400);
});

test('logout kills the session', async () => {
  const login = await post('/api/auth/login', {
    email: 'user@example.com', password: 'user-pass-123',
  }).then((r) => r.json());
  const out = await post('/api/auth/logout', {}, login.sessionSecret);
  assert.equal(out.status, 200);
  const me = await fetch(`${base}/api/auth/me`, {
    headers: { authorization: `Bearer ${login.sessionSecret}` },
  });
  assert.equal(me.status, 401);
});

test('entitlement with session token: owner free via Appwrite identity', async () => {
  const login = await post('/api/auth/login', {
    email: OWNER_EMAIL, password: 'owner-pass-123',
  }).then((r) => r.json());
  const res = await post('/api/entitlement', { planId: 'ai-os-creation' }, login.sessionSecret)
    .then((r) => r.json());
  assert.equal(res.verifiedBy, 'appwrite');
  assert.equal(res.allowed, true);
  assert.equal(res.priceInr, 0);
});

test('missing Appwrite config = clear 503, never fake success', async () => {
  const bare = createServer(createHandler({ env: {}, fetchImpl: fake.fetchImpl }));
  await new Promise((resolve) => bare.listen(0, resolve));
  const bareBase = `http://127.0.0.1:${bare.address().port}`;
  try {
    const res = await fetch(`${bareBase}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'a@b.com', password: 'long-enough' }),
    });
    assert.equal(res.status, 503);
    const body = await res.json();
    assert.equal(body.error, 'appwrite-not-configured');
    assert.ok(body.missing.includes('APPWRITE_ENDPOINT'));
    assert.ok(body.missing.includes('APPWRITE_API_KEY'));

    const health = await fetch(`${bareBase}/api/health`).then((r) => r.json());
    assert.equal(health.appwrite.authConfigured, false);
  } finally {
    bare.close();
  }
});

test('mutual connection rules: accept, unfollow stops msg/call, block', () => {
  let s = emptyConnections();
  // A follows B, B accepts -> one-way: feed yes, message no.
  s = requestFollow(s, 'A', 'B').state;
  assert.equal(connectionStatus(s, 'A', 'B').canMessage, false);
  s = acceptFollow(s, 'B', 'A').state;
  let st = connectionStatus(s, 'A', 'B');
  assert.equal(st.canViewFeed, true);
  assert.equal(st.canMessage, false);

  // B follows A, A accepts -> mutual: message/call yes.
  s = requestFollow(s, 'B', 'A').state;
  s = acceptFollow(s, 'A', 'B').state;
  st = connectionStatus(s, 'A', 'B');
  assert.equal(st.mutual, true);
  assert.equal(st.canMessage, true);
  assert.equal(st.canCall, true);

  // Either unfollows -> msg/call band at once.
  s = unfollow(s, 'B', 'A').state;
  st = connectionStatus(s, 'A', 'B');
  assert.equal(st.canMessage, false);
  assert.equal(st.canCall, false);
  assert.equal(st.canViewFeed, true); // A still follows B

  // Block removes follows both ways; unblock does not restore them.
  s = block(s, 'B', 'A').state;
  st = connectionStatus(s, 'A', 'B');
  assert.equal(st.blocked, true);
  assert.equal(st.canViewFeed, false);
  assert.equal(requestFollow(s, 'A', 'B').ok, false);
  s = unblock(s, 'B', 'A').state;
  st = connectionStatus(s, 'A', 'B');
  assert.equal(st.blocked, false);
  assert.equal(st.following, false);
});

test('connections evaluate endpoint is logic-only and honest', async () => {
  let s = emptyConnections();
  s = acceptFollow(requestFollow(s, 'A', 'B').state, 'B', 'A').state;
  s = acceptFollow(requestFollow(s, 'B', 'A').state, 'A', 'B').state;
  const res = await post('/api/connections/evaluate', { state: s, a: 'A', b: 'B' })
    .then((r) => r.json());
  assert.equal(res.persisted, false);
  assert.equal(res.status.canMessage, true);
});
