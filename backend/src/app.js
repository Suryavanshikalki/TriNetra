// TriNetra API handler — Node built-ins only, no dependencies.
//
// Phase 1 (real):
//   GET  /api/health, GET /api/plans, POST /api/entitlement
// Phase 2 (real, Appwrite-backed; clear 503 if Appwrite env missing):
//   POST /api/auth/register { email, password, name }
//   POST /api/auth/login    { email, password } -> { sessionSecret, user }
//   GET  /api/auth/me       Authorization: Bearer <sessionSecret>
//   POST /api/auth/logout   Authorization: Bearer <sessionSecret>
//   GET  /api/profile       Authorization: Bearer <sessionSecret>
//   PUT  /api/profile       { bio, photoUrl, coverUrl, status, appLock }
// Phase 4 (see phase4.js): messenger (mutual enforced, persisted),
//   Kalki owner broadcast/private, calls token structure, wallet,
//   payments via PayU / Braintree+PayPal / Paddle / Adyen adapters,
//   ads config, AI modes+credits, translation, disaster alerts.
// Phase 3 (real, Appwrite-backed; clear 503 if collection env missing):
//   posts/feed/reels, comments, reactions, stories (24h), marketplace,
//   groups, complaints+escalation tracking, media check/upload
//   POST /api/connections/evaluate  pure mutual-rule evaluation
//        (logic only — connection state is NOT persisted yet)
//
// Passwords are passed straight to Appwrite and never stored here.
// Owner identification uses emailVerification from Appwrite only.

import { PLANS, findPlan, AVATAR_FREE_PLAN_ID, AVATAR_PREMIUM_PLAN_ID, hasPaidForPlan } from './plans.js';
import { entitlement, isOwner } from './owner.js';
import {
  createAppwriteClient,
  publicUser,
  publicProfile,
  AppwriteConfigError,
  AppwriteApiError,
} from './appwrite.js';
import { connectionStatus } from './connections.js';
import { checkUpload, isStoryActive, storyExpiresAt, escalateComplaint, ESCALATION_LEVELS, REACTION_TYPES, detectMediaType } from './social.js';
import { publicDoc } from './appwrite.js';
import { createPhase4Handler } from './phase4.js';
import { publicSettings, validateSettingsUpdate } from './settings.js';
import { avatarConfig, createAvatarSession } from './services.js';
import { createSentry } from './sentry.js';
import { createOwnerAlerts } from './owner-alerts.js';
import { platformList } from './platforms.js';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, normalize } from 'node:path';

const WEB_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'web');
const WEB_FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/logo.svg': ['logo.svg', 'image/svg+xml'],
};

function sendJson(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(data),
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
    'access-control-allow-headers': 'content-type, authorization',
  });
  res.end(data);
}

function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > maxBytes) reject(new Error('body-too-large'));
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch { reject(new Error('invalid-json')); }
    });
    req.on('error', reject);
  });
}

function bearerToken(req) {
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1].trim() : null;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function createHandler({ env = process.env, fetchImpl: rawFetch = globalThis.fetch } = {}) {
  const sentry = createSentry({ env, fetchImpl: rawFetch });
  const ownerAlerts = createOwnerAlerts({ env, sentry });
  // Har provider jawab se recharge/credit ki sthiti malik alert me
  // jati hai (402/429 = khatm, rate-limit header = kitna bacha).
  const fetchImpl = async (url, opts) => {
    const res = await rawFetch(url, opts);
    try { ownerAlerts.recordProviderResult(url, res); } catch { /* alert se kaam na ruke */ }
    return res;
  };
  const appwrite = createAppwriteClient({ env, fetchImpl });

  function sendAppwriteError(res, err) {
    if (err instanceof AppwriteConfigError) {
      return sendJson(res, 503, {
        ok: false,
        error: 'appwrite-not-configured',
        missing: err.missing,
        message: 'Appwrite setup baki hai — server env me ye naam bharne honge. Koi fake login nahi banaya gaya.',
      });
    }
    if (err instanceof AppwriteApiError) {
      const status = err.status === 401 ? 401 : err.status === 409 ? 409 : 502;
      return sendJson(res, status, {
        ok: false,
        error: status === 401 ? 'invalid-credentials-or-session' : 'appwrite-error',
        message: err.message,
      });
    }
    return sendJson(res, 500, { ok: false, error: 'internal-error' });
  }

  async function requireUser(req, res) {
    const token = bearerToken(req);
    if (!token) {
      sendJson(res, 401, { ok: false, error: 'missing-session-token' });
      return null;
    }
    try {
      const user = publicUser(await appwrite.me(token));
      return { token, user, isOwner: isOwner(user) };
    } catch (err) {
      sendAppwriteError(res, err);
      return null;
    }
  }

  async function handler(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const path = url.pathname;

    if (req.method === 'OPTIONS') return sendJson(res, 204, {});

    // Hacker hamla pehle block + flood rok; malik ko suchna jati hai.
    const clientIp = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown')
      .split(',')[0].trim();
    const guard = ownerAlerts.guardRequest({ ip: clientIp, url: req.url || '', method: req.method });
    if (guard.blocked) {
      return sendJson(res, guard.status, { ok: false, error: guard.reason });
    }

    // ---- Malik alert: sirf verified malik, aam user ko nahi ----
    if (path.startsWith('/api/owner/alerts') && req.method === 'GET') {
      const auth = await requireUser(req, res); if (!auth) return;
      if (!auth.isOwner) return sendJson(res, 403, { ok: false, error: 'owner-only' });
      const health = ownerAlerts.healthReport({
        sentryConfigured: sentry.enabled,
        appwriteConfigured: appwrite.isAuthConfigured(),
      });
      return sendJson(res, 200, {
        ok: true, unread: ownerAlerts.unreadCount(),
        alerts: ownerAlerts.list(), health,
      });
    }
    if (path === '/api/owner/alerts/quota' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return;
      if (!auth.isOwner) return sendJson(res, 403, { ok: false, error: 'owner-only' });
      const body = await bodyOr400(req, res); if (!body) return;
      const entry = ownerAlerts.recordQuota(body.key, body);
      if (!entry) return sendJson(res, 400, { ok: false, error: 'unknown-quota-key' });
      return sendJson(res, 200, { ok: true, quota: entry });
    }
    if (path === '/api/owner/alerts/ack' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return;
      if (!auth.isOwner) return sendJson(res, 403, { ok: false, error: 'owner-only' });
      const body = await bodyOr400(req, res); if (!body) return;
      const alert = ownerAlerts.acknowledge(body.id);
      if (!alert) return sendJson(res, 404, { ok: false, error: 'alert-not-found' });
      return sendJson(res, 200, { ok: true, unread: ownerAlerts.unreadCount() });
    }
    // Button/option kharab ho to app yahan suchna bhejta hai; jawab
    // me alert ka byora nahi jata, sirf malik dekhega.
    if (path === '/api/client-error' && req.method === 'POST') {
      const body = await bodyOr400(req, res); if (!body) return;
      ownerAlerts.recordClientError(body);
      return sendJson(res, 202, { ok: true, reported: true });
    }

    if (req.method === 'GET' && path === '/api/health') {
      return sendJson(res, 200, {
        ok: true,
        service: 'trinetra-backend',
        phase: 4,
        architecture: {
          main: 'cloudflare+appwrite',
          realtime: 'render (call/msg/realtime only)',
          firebase: 'domain only',
          aws: 'removed',
        },
        appwrite: {
          authConfigured: appwrite.isAuthConfigured(),
          profileConfigured: appwrite.isProfileConfigured(),
        },
        sentry: { configured: sentry.enabled },
        domains: ['trinetra-8b846.web.app', 'trinetra-8b846.firebaseapp.com'],
        time: new Date().toISOString(),
      });
    }

    if (req.method === 'GET' && path === '/api/config/public') {
      return sendJson(res, 200, { ok: true, sentryDsn: sentry.enabled ? env.SENTRY_DSN : null });
    }

    if (req.method === 'GET' && path === '/api/platforms') {
      return sendJson(res, 200, { ok: true, ...platformList(env, req.headers['user-agent'] || '') });
    }

    if (req.method === 'GET' && path === '/api/plans') {
      return sendJson(res, 200, { currency: 'INR', plans: PLANS });
    }

    if (req.method === 'POST' && path === '/api/entitlement') {
      let body;
      try { body = await readJsonBody(req); } catch {
        return sendJson(res, 400, { ok: false, error: 'invalid-json' });
      }
      const plan = findPlan(body.planId);
      if (!plan) return sendJson(res, 404, { ok: false, error: 'unknown-plan' });
      // With a session token, identity comes from Appwrite (real owner
      // check). Without one, Phase 1 behaviour: client-supplied
      // emailVerified is only for demonstrating the rule in tests/UI.
      const token = bearerToken(req);
      if (token) {
        const auth = await requireUser(req, res);
        if (!auth) return;
        const result = entitlement(plan, auth.user, {
          hasActiveSubscription: body.hasActiveSubscription === true,
        });
        return sendJson(res, 200, { ok: true, isOwner: auth.isOwner, verifiedBy: 'appwrite', ...result });
      }
      const user = { email: body.email, emailVerified: body.emailVerified === true };
      const result = entitlement(plan, user, {
        hasActiveSubscription: body.hasActiveSubscription === true,
      });
      return sendJson(res, 200, { ok: true, isOwner: isOwner(user), ...result });
    }

    if (req.method === 'POST' && (path === '/api/auth/register' || path === '/api/auth/login')) {
      let body;
      try { body = await readJsonBody(req); } catch {
        return sendJson(res, 400, { ok: false, error: 'invalid-json' });
      }
      const email = typeof body.email === 'string' ? body.email.trim() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (!EMAIL_RE.test(email)) return sendJson(res, 400, { ok: false, error: 'invalid-email' });
      if (password.length < 8) {
        return sendJson(res, 400, { ok: false, error: 'password-too-short', message: 'Password kam se kam 8 akshar ka ho.' });
      }
      if (path === '/api/auth/register' && !name) {
        return sendJson(res, 400, { ok: false, error: 'name-required' });
      }
      try {
        if (path === '/api/auth/register') {
          await appwrite.register({ email, password, name });
        }
        const session = await appwrite.login({ email, password });
        const sessionSecret = session?.secret;
        if (!sessionSecret) {
          return sendJson(res, 502, {
            ok: false,
            error: 'session-secret-missing',
            message: 'Appwrite ne session secret nahi diya — server API key/session setting janchni hogi.',
          });
        }
        const user = publicUser(await appwrite.me(sessionSecret));
        return sendJson(res, path === '/api/auth/register' ? 201 : 200, {
          ok: true,
          sessionSecret,
          user,
          isOwner: isOwner(user),
        });
      } catch (err) {
        if (err instanceof AppwriteApiError && err.status === 401) {
          ownerAlerts.recordAuthFailure(clientIp);
        }
        return sendAppwriteError(res, err);
      }
    }

    if (req.method === 'GET' && path === '/api/auth/me') {
      const auth = await requireUser(req, res);
      if (!auth) return;
      return sendJson(res, 200, { ok: true, user: auth.user, isOwner: auth.isOwner });
    }

    if (req.method === 'POST' && path === '/api/auth/logout') {
      const token = bearerToken(req);
      if (!token) return sendJson(res, 401, { ok: false, error: 'missing-session-token' });
      try {
        await appwrite.logout(token);
        return sendJson(res, 200, { ok: true, loggedOut: true });
      } catch (err) {
        return sendAppwriteError(res, err);
      }
    }

    if (req.method === 'GET' && path === '/api/profile') {
      const auth = await requireUser(req, res);
      if (!auth) return;
      try {
        const doc = await appwrite.getProfile(auth.user.id);
        return sendJson(res, 200, {
          ok: true,
          profile: publicProfile(doc, auth.user),
          isOwner: auth.isOwner,
          profileSaved: doc !== null,
        });
      } catch (err) {
        return sendAppwriteError(res, err);
      }
    }

    if (req.method === 'PUT' && path === '/api/profile') {
      const auth = await requireUser(req, res);
      if (!auth) return;
      let body;
      try { body = await readJsonBody(req); } catch {
        return sendJson(res, 400, { ok: false, error: 'invalid-json' });
      }
      const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
      const data = {
        bio: clean(body.bio, 500),
        photoUrl: clean(body.photoUrl, 2000),
        coverUrl: clean(body.coverUrl, 2000),
        status: clean(body.status, 200),
        appLock: body.appLock === true,
      };
      for (const key of ['photoUrl', 'coverUrl']) {
        if (data[key] && !/^https:\/\//i.test(data[key])) {
          return sendJson(res, 400, { ok: false, error: `${key}-must-be-https-url` });
        }
      }
      try {
        const doc = await appwrite.upsertProfile(auth.user.id, data);
        return sendJson(res, 200, {
          ok: true,
          profile: publicProfile(doc, auth.user),
          isOwner: auth.isOwner,
          profileSaved: true,
        });
      } catch (err) {
        return sendAppwriteError(res, err);
      }
    }

    // Pure mutual-rule evaluation. State is supplied by the caller and
    // NOT persisted — persistence arrives with the social phase.
    if (req.method === 'POST' && path === '/api/connections/evaluate') {
      let body;
      try { body = await readJsonBody(req); } catch {
        return sendJson(res, 400, { ok: false, error: 'invalid-json' });
      }
      if (!body.a || !body.b) return sendJson(res, 400, { ok: false, error: 'a-and-b-required' });
      return sendJson(res, 200, {
        ok: true,
        persisted: false,
        status: connectionStatus(body.state ?? { follows: [], blocks: [] }, body.a, body.b),
      });
    }

    // ================= Phase 3: social =================
    // Sab Appwrite-backed hai. Collection env missing = saaf 503.
    // Login zaroori hai (strict entry). Author hamesha session se aata hai.
    const clean = (v, max = 2000) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
    const nowIso = () => new Date().toISOString();
    async function bodyOr400(req, res, maxBytes) {
      try { return await readJsonBody(req, maxBytes); } catch {
        sendJson(res, 400, { ok: false, error: 'invalid-json' });
        return null;
      }
    }
    const seg = path.split('/').filter(Boolean); // e.g. ['api','posts','<id>','comments']

    // ---- Media upload limit check + real upload (Appwrite Storage) ----
    if (req.method === 'POST' && path === '/api/media/check') {
      const auth = await requireUser(req, res); if (!auth) return;
      const body = await bodyOr400(req, res); if (!body) return;
      const result = checkUpload({
        mediaType: detectMediaType(body), sizeBytes: body.sizeBytes, user: auth.user,
        hasUnlimitedMedia: body.hasUnlimitedMedia === true,
        advancedEdit: body.advancedEdit === true,
        hasAdvancedEdit: body.hasAdvancedEdit === true,
      });
      return sendJson(res, result.allowed ? 200 : 402, { ok: result.allowed, isOwner: auth.isOwner, ...result });
    }

    if (req.method === 'POST' && path === '/api/media/upload') {
      const auth = await requireUser(req, res); if (!auth) return;
      // Base64 JSON upload; badi files ke liye chunked upload baad me.
      const body = await bodyOr400(req, res, 80 * 1024 * 1024); if (!body) return;
      const bytes = typeof body.contentBase64 === 'string'
        ? Buffer.from(body.contentBase64, 'base64') : null;
      if (!bytes || !clean(body.fileName, 200)) {
        return sendJson(res, 400, { ok: false, error: 'fileName-and-contentBase64-required' });
      }
      const check = checkUpload({
        mediaType: detectMediaType(body), sizeBytes: bytes.length, user: auth.user,
        hasUnlimitedMedia: body.hasUnlimitedMedia === true,
        advancedEdit: body.advancedEdit === true,
        hasAdvancedEdit: body.hasAdvancedEdit === true,
      });
      if (!check.allowed) return sendJson(res, 402, { ok: false, ...check });
      try {
        const file = await appwrite.uploadFile({
          fileName: clean(body.fileName, 200),
          mimeType: clean(body.mimeType, 100) || 'application/octet-stream',
          bytes,
        });
        return sendJson(res, 201, {
          ok: true, fileId: file.$id, name: file.name ?? clean(body.fileName, 200),
          sizeBytes: bytes.length, bucket: 'appwrite-storage',
        });
      } catch (err) { return sendAppwriteError(res, err); }
    }

    // ---- Posts / feed / reels ----
    if (path === '/api/posts' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return;
      const body = await bodyOr400(req, res); if (!body) return;
      const mediaType = body.mediaUrl ? detectMediaType({ ...body, url: body.mediaUrl }) : 'text';
      const text = clean(body.text, 10000);
      const mediaUrl = clean(body.mediaUrl);
      if (!text && !mediaUrl) return sendJson(res, 400, { ok: false, error: 'text-or-media-required' });
      if (mediaUrl && !/^https:\/\//i.test(mediaUrl)) {
        return sendJson(res, 400, { ok: false, error: 'mediaUrl-must-be-https-url' });
      }
      if (typeof body.sizeBytes === 'number') {
        const check = checkUpload({
          mediaType, sizeBytes: body.sizeBytes, user: auth.user,
          hasUnlimitedMedia: body.hasUnlimitedMedia === true,
          advancedEdit: body.advancedEdit === true,
          hasAdvancedEdit: body.hasAdvancedEdit === true,
        });
        if (!check.allowed) return sendJson(res, 402, { ok: false, ...check });
      }
      try {
        const doc = await appwrite.createDocument('posts', {
          authorId: auth.user.id, authorName: auth.user.name, text, mediaUrl, mediaType,
          kind: body.kind === 'reel' ? 'reel' : 'post',
          location: clean(body.location, 200), feeling: clean(body.feeling, 100),
          tags: Array.isArray(body.tags) ? body.tags.map((t) => clean(t, 50)).filter(Boolean).join(',') : clean(body.tags, 500),
          music: clean(body.music, 200), createdAt: nowIso(),
        });
        return sendJson(res, 201, { ok: true, post: publicDoc(doc) });
      } catch (err) { return sendAppwriteError(res, err); }
    }

    if (req.method === 'GET' && (path === '/api/feed' || path === '/api/reels' || path === '/api/posts')) {
      const auth = await requireUser(req, res); if (!auth) return;
      try {
        let posts = (await appwrite.listDocuments('posts')).map(publicDoc);
        if (path === '/api/reels') posts = posts.filter((p) => p.kind === 'reel' || p.mediaType === 'video');
        posts.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
        return sendJson(res, 200, { ok: true, posts });
      } catch (err) { return sendAppwriteError(res, err); }
    }

    if (seg[0] === 'api' && seg[1] === 'posts' && seg[2] && seg.length === 3) {
      const auth = await requireUser(req, res); if (!auth) return;
      try {
        const doc = await appwrite.getDocument('posts', seg[2]);
        if (!doc) return sendJson(res, 404, { ok: false, error: 'post-not-found' });
        if (req.method === 'GET') return sendJson(res, 200, { ok: true, post: publicDoc(doc) });
        if (doc.authorId !== auth.user.id && !auth.isOwner) {
          return sendJson(res, 403, { ok: false, error: 'only-author-or-owner' });
        }
        if (req.method === 'DELETE') {
          await appwrite.deleteDocument('posts', seg[2]);
          return sendJson(res, 200, { ok: true, deleted: true });
        }
        if (req.method === 'PUT') {
          const body = await bodyOr400(req, res); if (!body) return;
          const updated = await appwrite.updateDocument('posts', seg[2], {
            text: clean(body.text, 10000), location: clean(body.location, 200),
            feeling: clean(body.feeling, 100),
          });
          return sendJson(res, 200, { ok: true, post: publicDoc(updated) });
        }
      } catch (err) { return sendAppwriteError(res, err); }
    }

    // ---- Comments + reactions ----
    if (seg[0] === 'api' && seg[1] === 'posts' && seg[2] && seg[3] === 'comments') {
      const auth = await requireUser(req, res); if (!auth) return;
      try {
        const post = await appwrite.getDocument('posts', seg[2]);
        if (!post) return sendJson(res, 404, { ok: false, error: 'post-not-found' });
        if (req.method === 'GET') {
          const comments = (await appwrite.listDocuments('comments'))
            .map(publicDoc).filter((c) => c.postId === seg[2]);
          comments.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
          return sendJson(res, 200, { ok: true, comments });
        }
        if (req.method === 'POST') {
          const body = await bodyOr400(req, res); if (!body) return;
          const text = clean(body.text, 5000);
          const mediaUrl = clean(body.mediaUrl);
          if (!text && !mediaUrl) return sendJson(res, 400, { ok: false, error: 'text-or-media-required' });
          const doc = await appwrite.createDocument('comments', {
            postId: seg[2], authorId: auth.user.id, authorName: auth.user.name,
            text, mediaUrl, mediaType: mediaUrl ? detectMediaType({ ...body, url: mediaUrl }) : 'text',
            createdAt: nowIso(),
          });
          return sendJson(res, 201, { ok: true, comment: publicDoc(doc) });
        }
      } catch (err) { return sendAppwriteError(res, err); }
    }

    if (seg[0] === 'api' && seg[1] === 'posts' && seg[2] && seg[3] === 'reactions' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return;
      const body = await bodyOr400(req, res); if (!body) return;
      if (!REACTION_TYPES.includes(body.type)) {
        return sendJson(res, 400, { ok: false, error: 'unknown-reaction', allowed: REACTION_TYPES });
      }
      try {
        const post = await appwrite.getDocument('posts', seg[2]);
        if (!post) return sendJson(res, 404, { ok: false, error: 'post-not-found' });
        const doc = await appwrite.createDocument('reactions', {
          postId: seg[2], authorId: auth.user.id, type: body.type, createdAt: nowIso(),
        });
        const all = (await appwrite.listDocuments('reactions')).map(publicDoc)
          .filter((r) => r.postId === seg[2]);
        const counts = {};
        for (const r of all) counts[r.type] = (counts[r.type] ?? 0) + 1;
        return sendJson(res, 201, { ok: true, reaction: publicDoc(doc), counts });
      } catch (err) { return sendAppwriteError(res, err); }
    }

    // ---- Stories (24 ghante) ----
    if (path === '/api/stories' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return;
      const body = await bodyOr400(req, res); if (!body) return;
      const mediaUrl = clean(body.mediaUrl);
      if (!mediaUrl || !/^https:\/\//i.test(mediaUrl)) {
        return sendJson(res, 400, { ok: false, error: 'mediaUrl-https-required' });
      }
      const createdAt = nowIso();
      try {
        const doc = await appwrite.createDocument('stories', {
          authorId: auth.user.id, authorName: auth.user.name, mediaUrl,
          mediaType: detectMediaType({ ...body, url: mediaUrl }),
          caption: clean(body.caption, 500), createdAt, expiresAt: storyExpiresAt(createdAt),
        });
        return sendJson(res, 201, { ok: true, story: publicDoc(doc) });
      } catch (err) { return sendAppwriteError(res, err); }
    }
    if (path === '/api/stories' && req.method === 'GET') {
      const auth = await requireUser(req, res); if (!auth) return;
      try {
        const stories = (await appwrite.listDocuments('stories')).map(publicDoc)
          .filter((s) => isStoryActive(s));
        stories.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
        return sendJson(res, 200, { ok: true, stories });
      } catch (err) { return sendAppwriteError(res, err); }
    }

    // ---- Marketplace ----
    if (path === '/api/marketplace/products' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return;
      const body = await bodyOr400(req, res); if (!body) return;
      const title = clean(body.title, 200);
      const priceInr = Number(body.priceInr);
      if (!title || !Number.isFinite(priceInr) || priceInr < 0) {
        return sendJson(res, 400, { ok: false, error: 'title-and-valid-priceInr-required' });
      }
      try {
        const doc = await appwrite.createDocument('products', {
          sellerId: auth.user.id, sellerName: auth.user.name, title,
          description: clean(body.description, 5000), size: clean(body.size, 100),
          color: clean(body.color, 100), quality: clean(body.quality, 100),
          quantity: Number.isFinite(Number(body.quantity)) ? Number(body.quantity) : 1,
          material: clean(body.material, 200), priceInr,
          rating: Number.isFinite(Number(body.rating)) ? Math.min(5, Math.max(0, Number(body.rating))) : 0,
          imageUrl: clean(body.imageUrl), createdAt: nowIso(),
        });
        return sendJson(res, 201, { ok: true, product: publicDoc(doc) });
      } catch (err) { return sendAppwriteError(res, err); }
    }
    if (path === '/api/marketplace/products' && req.method === 'GET') {
      const auth = await requireUser(req, res); if (!auth) return;
      try {
        const products = (await appwrite.listDocuments('products')).map(publicDoc);
        products.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
        return sendJson(res, 200, { ok: true, products });
      } catch (err) { return sendAppwriteError(res, err); }
    }
    if (seg[0] === 'api' && seg[1] === 'marketplace' && seg[2] === 'products' && seg[3]) {
      const auth = await requireUser(req, res); if (!auth) return;
      try {
        const doc = await appwrite.getDocument('products', seg[3]);
        if (!doc) return sendJson(res, 404, { ok: false, error: 'product-not-found' });
        if (req.method === 'GET') return sendJson(res, 200, { ok: true, product: publicDoc(doc) });
        if (doc.sellerId !== auth.user.id && !auth.isOwner) {
          return sendJson(res, 403, { ok: false, error: 'only-seller-or-owner' });
        }
        if (req.method === 'DELETE') {
          await appwrite.deleteDocument('products', seg[3]);
          return sendJson(res, 200, { ok: true, deleted: true });
        }
        if (req.method === 'PUT') {
          const body = await bodyOr400(req, res); if (!body) return;
          const updated = await appwrite.updateDocument('products', seg[3], {
            title: clean(body.title, 200) || doc.title,
            description: clean(body.description, 5000),
            priceInr: Number.isFinite(Number(body.priceInr)) ? Number(body.priceInr) : doc.priceInr,
            quantity: Number.isFinite(Number(body.quantity)) ? Number(body.quantity) : doc.quantity,
          });
          return sendJson(res, 200, { ok: true, product: publicDoc(updated) });
        }
      } catch (err) { return sendAppwriteError(res, err); }
    }

    // ---- Groups (normal + complaint type alag) ----
    if (path === '/api/groups' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return;
      const body = await bodyOr400(req, res); if (!body) return;
      const name = clean(body.name, 200);
      if (!name) return sendJson(res, 400, { ok: false, error: 'name-required' });
      try {
        const doc = await appwrite.createDocument('groups', {
          ownerId: auth.user.id, name, description: clean(body.description, 2000),
          type: body.type === 'complaint' ? 'complaint' : 'normal',
          category: clean(body.category, 100), createdAt: nowIso(),
        });
        return sendJson(res, 201, { ok: true, group: publicDoc(doc) });
      } catch (err) { return sendAppwriteError(res, err); }
    }
    if (path === '/api/groups' && req.method === 'GET') {
      const auth = await requireUser(req, res); if (!auth) return;
      try {
        let groups = (await appwrite.listDocuments('groups')).map(publicDoc);
        const type = url.searchParams.get('type');
        if (type) groups = groups.filter((g) => g.type === type);
        return sendJson(res, 200, { ok: true, groups });
      } catch (err) { return sendAppwriteError(res, err); }
    }

    // ---- Complaints / escalation (sirf tracking, bahar kuchh nahi bheja) ----
    if (path === '/api/complaints' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return;
      const body = await bodyOr400(req, res); if (!body) return;
      const title = clean(body.title, 300);
      if (!title) return sendJson(res, 400, { ok: false, error: 'title-required' });
      const createdAt = nowIso();
      try {
        const doc = await appwrite.createDocument('complaints', {
          authorId: auth.user.id, authorName: auth.user.name, title,
          description: clean(body.description, 10000),
          category: clean(body.category, 100) || 'general',
          mediaUrl: clean(body.mediaUrl),
          level: ESCALATION_LEVELS[0], status: 'open', externalSent: false,
          historyJson: JSON.stringify([{ level: ESCALATION_LEVELS[0], at: createdAt, externalSent: false }]),
          createdAt,
        });
        return sendJson(res, 201, { ok: true, complaint: publicDoc(doc), externalSent: false });
      } catch (err) { return sendAppwriteError(res, err); }
    }
    if (path === '/api/complaints' && req.method === 'GET') {
      const auth = await requireUser(req, res); if (!auth) return;
      try {
        let complaints = (await appwrite.listDocuments('complaints')).map(publicDoc);
        const category = url.searchParams.get('category');
        if (category) complaints = complaints.filter((c) => c.category === category);
        complaints.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
        return sendJson(res, 200, { ok: true, complaints, levels: ESCALATION_LEVELS });
      } catch (err) { return sendAppwriteError(res, err); }
    }
    if (seg[0] === 'api' && seg[1] === 'complaints' && seg[2] && seg[3] === 'escalate' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return;
      try {
        const doc = await appwrite.getDocument('complaints', seg[2]);
        if (!doc) return sendJson(res, 404, { ok: false, error: 'complaint-not-found' });
        let history = [];
        try { history = JSON.parse(doc.historyJson || '[]'); } catch { history = []; }
        const result = escalateComplaint({ ...doc, history });
        if (!result.escalated) {
          return sendJson(res, 200, { ok: true, escalated: false, reason: result.reason, complaint: publicDoc(doc), externalSent: false });
        }
        const updated = await appwrite.updateDocument('complaints', seg[2], {
          level: result.level, status: result.status, externalSent: false,
          historyJson: JSON.stringify(result.history),
        });
        return sendJson(res, 200, {
          ok: true, escalated: true, externalSent: false, complaint: publicDoc(updated),
          message: 'Level badha diya gaya hai. Bahar kisi adhikari ko kuchh nahi bheja gaya — asal bhejna aapki manjuri se hoga.',
        });
      } catch (err) { return sendAppwriteError(res, err); }
    }
    if (seg[0] === 'api' && seg[1] === 'complaints' && seg[2] && seg[3] === 'resolve' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return;
      try {
        const doc = await appwrite.getDocument('complaints', seg[2]);
        if (!doc) return sendJson(res, 404, { ok: false, error: 'complaint-not-found' });
        if (doc.authorId !== auth.user.id && !auth.isOwner) {
          return sendJson(res, 403, { ok: false, error: 'only-author-or-owner' });
        }
        const updated = await appwrite.updateDocument('complaints', seg[2], { status: 'resolved' });
        return sendJson(res, 200, { ok: true, complaint: publicDoc(updated) });
      } catch (err) { return sendAppwriteError(res, err); }
    }

    // ================= Phase 5: user settings (Appwrite-backed) =================
    if (path === '/api/settings' && (req.method === 'GET' || req.method === 'PUT')) {
      const auth = await requireUser(req, res); if (!auth) return;
      try {
        if (req.method === 'GET') {
          const doc = await appwrite.getDocument('userSettings', auth.user.id);
          return sendJson(res, 200, { ok: true, settings: publicSettings(doc) });
        }
        const body = await bodyOr400(req, res); if (body === null) return;
        const check = validateSettingsUpdate(body);
        if (!check.ok) return sendJson(res, 400, { ok: false, ...check });
        const existing = await appwrite.getDocument('userSettings', auth.user.id);
        const merged = { ...publicSettings(existing), ...check.value };
        delete merged.persisted;
        const doc = await appwrite.upsertDocument('userSettings', auth.user.id, {
          userId: auth.user.id, ...merged,
        });
        return sendJson(res, 200, { ok: true, settings: publicSettings(doc) });
      } catch (err) { return sendAppwriteError(res, err); }
    }

    // ================= 3D avatar: three.ws (Avaturn API paid) =================
    if (req.method === 'GET' && path === '/api/avatar/config') {
      const config = avatarConfig(env);
      return sendJson(res, 200, { ok: true, avatar: { ...config, baseUrl: undefined } });
    }
    if (req.method === 'POST' && path === '/api/avatar/session') {
      const auth = await requireUser(req, res); if (!auth) return;
      const body = await bodyOr400(req, res); if (!body) return;
      // Pura avatar paid nahi hai: free basic sabke liye muft, sirf
      // premium par payment check. Verified owner ke liye dono free.
      const tier = body.tier ?? 'free';
      if (!['free', 'premium'].includes(tier)) {
        return sendJson(res, 400, {
          ok: false, error: 'invalid-avatar-tier',
          message: 'Avatar tier sirf free ya premium ho sakta hai.',
        });
      }
      const avatarPlan = findPlan(tier === 'premium' ? AVATAR_PREMIUM_PLAN_ID : AVATAR_FREE_PLAN_ID);
      if (tier === 'premium' && !auth.isOwner) {
        let payments;
        try {
          payments = (await appwrite.listDocuments('payments')).map(publicDoc);
        } catch (err) { return sendAppwriteError(res, err); }
        if (!hasPaidForPlan(payments, auth.user.id, avatarPlan)) {
          return sendJson(res, 402, {
            ok: false, error: 'payment-required', tier,
            planId: avatarPlan.id, priceInr: avatarPlan.priceInr,
            message: 'Premium 3D avatar ke liye pehle 199 rupaye ka premium avatar plan kharido. Muft basic avatar bina payment ke milega. Koi fake session nahi banaya gaya.',
          });
        }
      }
      try {
        const result = await createAvatarSession({ env, fetchImpl, userId: auth.user.id, tier, prompt: body.prompt, imageUrl: body.imageUrl });
        if (!result.ok) {
          return sendJson(res, 503, {
            ok: false, error: 'avatar-not-configured', missing: result.missing, tier,
            message: 'Avatar setup baki hai — server env me ye naam bharne honge. Koi fake avatar nahi banaya gaya.',
          });
        }
        return sendJson(res, 200, {
          ...result, tier, planId: avatarPlan.id,
          priceInr: auth.isOwner || tier === 'free' ? 0 : avatarPlan.priceInr,
          ownerFree: auth.isOwner,
        });
      } catch (err) {
        return sendJson(res, 502, { ok: false, error: 'avatar-error', message: err.message });
      }
    }

    // ================= Phase 4: messenger/calls/wallet/payments/ads/AI =================
    const handlePhase4 = createPhase4Handler({
      env, fetchImpl, appwrite, requireUser, sendJson, bodyOr400,
      clean, nowIso, sendAppwriteError,
    });
    if (await handlePhase4(req, res, url, path, seg)) return;

    // Web panna backend se hi khule, taki web aur API ek jagah chale.
    if (req.method === 'GET' && WEB_FILES[path]) {
      const [file, type] = WEB_FILES[path];
      try {
        const data = await readFile(join(WEB_DIR, normalize(file)));
        res.writeHead(200, { 'content-type': type, 'content-length': data.length });
        return res.end(data);
      } catch { /* file na mile to saaf 404 */ }
    }

    return sendJson(res, 404, { ok: false, error: 'not-found', path });
  }

  return async function wrappedHandler(req, res) {
    try {
      await handler(req, res);
    } catch (err) {
      ownerAlerts.recordProblem('Server me dikkat aayi', `${req.method} ${req.url || ''}: ${err.message}`, 'high');
      sentry.captureException(err, { tags: { path: req.url || '' } }).catch(() => {});
      if (!res.headersSent) sendJson(res, 500, { ok: false, error: 'internal-error' });
    }
  };
}

export const handler = createHandler();
