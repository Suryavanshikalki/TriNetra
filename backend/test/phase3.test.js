import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHandler } from '../src/app.js';
import { OWNER_EMAIL } from '../src/owner.js';
import { checkUpload, isStoryActive, escalateComplaint, ESCALATION_LEVELS, MB } from '../src/social.js';

// Fake Appwrite REST (network mock only; TriNetra logic is real).
function fakeAppwrite() {
  const users = new Map(); const sessions = new Map();
  const collections = new Map(); // collectionId -> Map(docId -> doc)
  const files = [];
  let seq = 0;
  const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
  const coll = (id) => { if (!collections.has(id)) collections.set(id, new Map()); return collections.get(id); };

  const fetchImpl = async (url, opts = {}) => {
    const u = new URL(url);
    const isForm = typeof FormData !== 'undefined' && opts.body instanceof FormData;
    const body = !isForm && opts.body ? JSON.parse(opts.body) : {};
    const sessionSecret = opts.headers?.['x-appwrite-session'];

    if (u.pathname === '/v1/account' && opts.method === 'POST') {
      if (users.has(body.email)) return json(409, { message: 'exists' });
      const user = { $id: `user-${++seq}`, name: body.name, email: body.email,
        password: body.password, emailVerification: body.email === OWNER_EMAIL, phone: '', phoneVerification: false };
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
    if (/^\/v1\/storage\/buckets\/media\/files$/.test(u.pathname) && opts.method === 'POST') {
      const file = { $id: `file-${++seq}`, name: opts.body.get('file')?.name ?? 'file' };
      files.push(file); return json(201, file);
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
    return json(404, { message: `fake: no route ${opts.method} ${u.pathname}` });
  };
  return { fetchImpl, collections, files };
}

const ENV = {
  APPWRITE_ENDPOINT: 'https://appwrite.example.test', APPWRITE_PROJECT_ID: 'proj1',
  APPWRITE_API_KEY: 'test-key', APPWRITE_DATABASE_ID: 'db1',
  APPWRITE_USERS_COLLECTION_ID: 'users', APPWRITE_POSTS_COLLECTION_ID: 'posts',
  APPWRITE_COMMENTS_COLLECTION_ID: 'comments', APPWRITE_REACTIONS_COLLECTION_ID: 'reactions',
  APPWRITE_STORIES_COLLECTION_ID: 'stories', APPWRITE_PRODUCTS_COLLECTION_ID: 'products',
  APPWRITE_GROUPS_COLLECTION_ID: 'groups', APPWRITE_COMPLAINTS_COLLECTION_ID: 'complaints',
  APPWRITE_MEDIA_BUCKET_ID: 'media',
};

let server; let base; let fake; let ownerToken; let userToken; let postId;
before(async () => {
  fake = fakeAppwrite();
  server = createServer(createHandler({ env: ENV, fetchImpl: fake.fetchImpl }));
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  const reg = async (email, name) => {
    const res = await fetch(`${base}/api/auth/register`, { method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, name, password: 'password123' }) });
    return (await res.json()).sessionSecret;
  };
  ownerToken = await reg(OWNER_EMAIL, 'Kalki');
  userToken = await reg('user@example.com', 'User');
});
after(() => server.close());

const call = async (method, path, payload, token = userToken) => {
  const res = await fetch(`${base}${path}`, { method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: payload === undefined ? undefined : JSON.stringify(payload) });
  return { status: res.status, data: await res.json().catch(() => ({})) };
};

test('upload limits: free 3MB/50MB, 399 unlimited, owner unlimited, 199 edit', () => {
  const user = { email: 'u@x.com', emailVerified: true };
  const owner = { email: OWNER_EMAIL, emailVerified: true };
  assert.equal(checkUpload({ mediaType: 'image', sizeBytes: 3 * MB, user }).allowed, true);
  assert.equal(checkUpload({ mediaType: 'image', sizeBytes: 3 * MB + 1, user }).allowed, false);
  assert.equal(checkUpload({ mediaType: 'video', sizeBytes: 50 * MB, user }).allowed, true);
  assert.equal(checkUpload({ mediaType: 'video', sizeBytes: 51 * MB, user }).priceInr, 399);
  assert.equal(checkUpload({ mediaType: 'video', sizeBytes: 999 * MB, user, hasUnlimitedMedia: true }).allowed, true);
  assert.equal(checkUpload({ mediaType: 'video', sizeBytes: 999 * MB, user: owner }).allowed, true);
  assert.equal(checkUpload({ mediaType: 'image', sizeBytes: 1, user, advancedEdit: true }).priceInr, 199);
  assert.equal(checkUpload({ mediaType: 'image', sizeBytes: 1, user: owner, advancedEdit: true }).allowed, true);
});

test('story expiry 24h + escalation levels pure logic', () => {
  const now = new Date('2026-12-17T12:00:00Z');
  assert.equal(isStoryActive({ createdAt: '2026-12-17T11:00:00Z' }, now), true);
  assert.equal(isStoryActive({ createdAt: '2026-12-16T11:00:00Z' }, now), false);
  let c = { level: ESCALATION_LEVELS[0], status: 'open', history: [] };
  c = escalateComplaint(c, now);
  assert.equal(c.level, 'mla'); assert.equal(c.externalSent, false);
  assert.equal(escalateComplaint({ level: 'international', status: 'open' }).escalated, false);
  assert.equal(escalateComplaint({ level: 'mla', status: 'resolved' }).reason, 'already-resolved');
});

test('posts CRUD + feed + reels, author-only delete', async () => {
  const created = await call('POST', '/api/posts', { text: 'Namaste TriNetra', location: 'Patna', feeling: 'happy', tags: ['a', 'b'] });
  assert.equal(created.status, 201); postId = created.data.post.id;
  assert.equal(created.data.post.location, 'Patna');
  const reel = await call('POST', '/api/posts', { kind: 'reel', mediaType: 'video', mediaUrl: 'https://x.test/v.mp4', text: 'reel' });
  assert.equal(reel.status, 201);
  const feed = await call('GET', '/api/feed');
  assert.equal(feed.data.posts.length, 2);
  const reels = await call('GET', '/api/reels');
  assert.equal(reels.data.posts.length, 1); assert.equal(reels.data.posts[0].kind, 'reel');
  const noAuth = await call('GET', '/api/feed', undefined, null);
  assert.equal(noAuth.status, 401);
  const delByOther = await call('DELETE', `/api/posts/${postId}`, undefined, ownerToken);
  assert.equal(delByOther.status, 200); // owner can delete
  const gone = await call('GET', `/api/posts/${postId}`);
  assert.equal(gone.status, 404);
  const again = await call('POST', '/api/posts', { text: 'dusri post' });
  postId = again.data.post.id;
});

test('comments + reactions with counts', async () => {
  const c = await call('POST', `/api/posts/${postId}/comments`, { text: 'badhiya!' });
  assert.equal(c.status, 201);
  const list = await call('GET', `/api/posts/${postId}/comments`);
  assert.equal(list.data.comments.length, 1);
  const r = await call('POST', `/api/posts/${postId}/reactions`, { type: 'love' });
  assert.equal(r.status, 201); assert.equal(r.data.counts.love, 1);
  const bad = await call('POST', `/api/posts/${postId}/reactions`, { type: 'nope' });
  assert.equal(bad.status, 400);
});

test('stories: create + list only active', async () => {
  const s = await call('POST', '/api/stories', { mediaUrl: 'https://x.test/s.jpg' });
  assert.equal(s.status, 201);
  assert.ok(s.data.story.expiresAt > s.data.story.createdAt);
  // purani story seed karo fake me
  fake.collections.get('stories').set('old1', { $id: 'old1', authorId: 'x',
    mediaUrl: 'https://x.test/old.jpg', createdAt: '2020-01-01T00:00:00Z', expiresAt: '2020-01-02T00:00:00Z' });
  const list = await call('GET', '/api/stories');
  assert.equal(list.data.stories.length, 1);
});

test('marketplace product full fields + seller-only update', async () => {
  const p = await call('POST', '/api/marketplace/products', {
    title: 'Kurta', description: 'suti', size: 'L', color: 'neela', quality: 'premium',
    quantity: 5, material: 'cotton', priceInr: 999, rating: 4.5, imageUrl: 'https://x.test/k.jpg' });
  assert.equal(p.status, 201);
  assert.equal(p.data.product.material, 'cotton'); assert.equal(p.data.product.priceInr, 999);
  const list = await call('GET', '/api/marketplace/products');
  assert.equal(list.data.products.length, 1);
  const upd = await call('PUT', `/api/marketplace/products/${p.data.product.id}`, { priceInr: 899 });
  assert.equal(upd.data.product.priceInr, 899);
});

test('groups normal vs complaint type filter', async () => {
  await call('POST', '/api/groups', { name: 'Dost', type: 'normal' });
  await call('POST', '/api/groups', { name: 'Sudhar', type: 'complaint', category: 'cricket' });
  const all = await call('GET', '/api/groups');
  assert.equal(all.data.groups.length, 2);
  const comp = await call('GET', '/api/groups?type=complaint');
  assert.equal(comp.data.groups.length, 1); assert.equal(comp.data.groups[0].category, 'cricket');
});

test('complaint create + escalate tracking, externalSent false, resolve', async () => {
  const c = await call('POST', '/api/complaints', { title: 'Sadak kharab', category: 'road' });
  assert.equal(c.status, 201);
  assert.equal(c.data.complaint.level, 'local-authority');
  assert.equal(c.data.externalSent, false);
  const esc = await call('POST', `/api/complaints/${c.data.complaint.id}/escalate`, {});
  assert.equal(esc.data.complaint.level, 'mla');
  assert.equal(esc.data.externalSent, false);
  const list = await call('GET', '/api/complaints?category=road');
  assert.equal(list.data.complaints.length, 1);
  const res = await call('POST', `/api/complaints/${c.data.complaint.id}/resolve`, {});
  assert.equal(res.data.complaint.status, 'resolved');
});

test('media check + upload real to storage, limit 402', async () => {
  const ok = await call('POST', '/api/media/upload', {
    fileName: 'a.txt', mimeType: 'text/plain', mediaType: 'other',
    contentBase64: Buffer.from('hello').toString('base64') });
  assert.equal(ok.status, 201); assert.ok(ok.data.fileId);
  const big = await call('POST', '/api/media/check', { mediaType: 'image', sizeBytes: 10 * MB });
  assert.equal(big.status, 402); assert.equal(big.data.priceInr, 399);
  const ownerBig = await call('POST', '/api/media/check',
    { mediaType: 'image', sizeBytes: 10 * MB }, ownerToken);
  assert.equal(ownerBig.status, 200); assert.equal(ownerBig.data.allowed, true);
});

test('config missing = 503 saaf, fake success nahi', async () => {
  const srv = createServer(createHandler({ env: {}, fetchImpl: fake.fetchImpl }));
  await new Promise((r) => srv.listen(0, r));
  const b = `http://127.0.0.1:${srv.address().port}`;
  const res = await fetch(`${b}/api/feed`, { headers: { authorization: 'Bearer x' } });
  const data = await res.json();
  assert.equal(res.status, 503);
  assert.equal(data.error, 'appwrite-not-configured');
  assert.ok(data.missing.includes('APPWRITE_ENDPOINT'));
  srv.close();
});
