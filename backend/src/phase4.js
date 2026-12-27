// Phase 4 routes: messenger, calls, wallet, payments (PayU/Braintree+PayPal/Paddle),
// ads config, AI modes, translation, disaster alerts.
//
// Honest rules (same as earlier phases):
// - Login zaroori hai (strict entry), author/sender session se aata hai.
// - Appwrite collection / gateway / provider config missing = saaf 503
//   with missing NAMES. Koi fake success, fake AI jawab, fake alert,
//   ya asli payment charge nahi hota.
// - Owner (verified Gmail) ke liye sab free: payment skip, AI unlimited.
// - Kalki owner chat transparent hai: broadcast sabko dikhta hai,
//   user-to-owner private sirf us user aur owner ko. Chhupa sunna nahi.

import { randomUUID } from 'node:crypto';
import { publicDoc, AppwriteConfigError } from './appwrite.js';
import {
  requestFollow, acceptFollow, rejectFollow, unfollow, block, unblock,
  connectionStatus, emptyConnections,
} from './connections.js';
import { findPlan } from './plans.js';
import { splitRevenue, walletBalance, round2 } from './revenue.js';
import { createPayuAdapter } from './payments/payu.js';
import { createBraintreePaypalAdapter } from './payments/braintree-paypal.js';
import { createPaddleAdapter } from './payments/paddle.js';
import {
  AI_MODES, AI_PROVIDERS, configuredProviders, evaluateAiAccess,
  applyAiUsage, callProvider,
} from './ai.js';
import { createCallToken, adsConfig, filterAlerts } from './services.js';
import { translateText, dubAudio, translateFile, translateCallChunk } from './translate.js';
import { CONNECTORS, newWorkspace, joinWorkspace, isMember, rechargeShared, spendShared, useConnector } from './agent.js';
import { runSuperAgent, writeAgentFile, readAgentFile, listAgentFiles, deleteAgentFile, runCode, browseFetch, webSearch, rememberFact, ensureAgentState } from './super-agent.js';

export const OWNER_CHAT_ID = 'kalki-owner';
export const BROADCAST_ID = 'kalki-broadcast';
const MESSAGE_TYPES = ['text', 'image', 'video', 'audio', 'pdf', 'voice', 'location', 'sticker', 'gif', 'contact', 'avatar'];

const pairDocId = (a, b) => [a, b].sort().join('__').replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 36);

export function createPhase4Handler(ctx) {
  const {
    env, fetchImpl, appwrite, requireUser, sendJson, bodyOr400,
    clean, nowIso, sendAppwriteError,
  } = ctx;

  const adapters = {
    payu: createPayuAdapter({ env }),
    'braintree-paypal': createBraintreePaypalAdapter({ env, fetchImpl }),
    paddle: createPaddleAdapter({ env, fetchImpl }),
  };

  function send503(res, error, missing, message) {
    return sendJson(res, 503, { ok: false, error, missing, message });
  }

  async function loadPairState(a, b) {
    const doc = await appwrite.getDocument('connections', pairDocId(a, b));
    if (!doc) return emptyConnections();
    try { return JSON.parse(doc.stateJson || '{}'); } catch { return emptyConnections(); }
  }
  async function savePairState(a, b, state) {
    return appwrite.upsertDocument('connections', pairDocId(a, b), {
      pairKey: [a, b].sort().join('|'),
      stateJson: JSON.stringify(state),
      updatedAt: nowIso(),
    });
  }
  async function mutualStatus(a, b) {
    return connectionStatus(await loadPairState(a, b), a, b);
  }
  async function chatSettingsOf(userId) {
    const doc = await appwrite.getDocument('chatSettings', userId);
    return {
      theme: doc?.theme ?? 'default',
      wallpaper: doc?.wallpaper ?? '',
      callEnabled: doc?.callEnabled !== false,
      msgEnabled: doc?.msgEnabled !== false,
    };
  }

  function usageFromDoc(doc) {
    return {
      chatbotDate: doc?.chatbotDate ?? '', chatbotCount: doc?.chatbotCount ?? 0,
      agenticFreeUsed: doc?.agenticFreeUsed === true,
      creditsByMode: {
        agentic: Number(doc?.creditsAgentic) || 0,
        super: Number(doc?.creditsSuper) || 0,
        os: Number(doc?.creditsOs) || 0,
      },
    };
  }
  async function saveUsage(userId, usage) {
    return appwrite.upsertDocument('aiUsage', userId, {
      userId,
      chatbotDate: usage.chatbotDate ?? '', chatbotCount: usage.chatbotCount ?? 0,
      agenticFreeUsed: usage.agenticFreeUsed === true,
      creditsAgentic: usage.creditsByMode?.agentic ?? 0,
      creditsSuper: usage.creditsByMode?.super ?? 0,
      creditsOs: usage.creditsByMode?.os ?? 0,
      updatedAt: nowIso(),
    });
  }
  function readRawBody(req) {
    return new Promise((resolve, reject) => {
      let raw = '';
      req.on('data', (c) => { raw += c; if (raw.length > 1024 * 1024) reject(new Error('body-too-large')); });
      req.on('end', () => resolve(raw));
      req.on('error', reject);
    });
  }

  return async function handlePhase4(req, res, url, path, seg) {
    // ================= Messenger: connections (persisted) =================
    if (path === '/api/messenger/connections' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return true;
      const body = await bodyOr400(req, res); if (!body) return true;
      const other = clean(body.otherUserId, 100);
      if (!other || other === auth.user.id) {
        sendJson(res, 400, { ok: false, error: 'otherUserId-required' }); return true;
      }
      const actions = {
        request: (s) => requestFollow(s, auth.user.id, other),
        accept: (s) => acceptFollow(s, auth.user.id, other),
        reject: (s) => rejectFollow(s, auth.user.id, other),
        unfollow: (s) => unfollow(s, auth.user.id, other),
        block: (s) => block(s, auth.user.id, other),
        unblock: (s) => unblock(s, auth.user.id, other),
      };
      if (!actions[body.action]) {
        sendJson(res, 400, { ok: false, error: 'unknown-action', allowed: Object.keys(actions) });
        return true;
      }
      try {
        const state = await loadPairState(auth.user.id, other);
        const result = actions[body.action](state);
        if (!result.ok) {
          sendJson(res, 409, { ok: false, error: result.error }); return true;
        }
        await savePairState(auth.user.id, other, result.state);
        sendJson(res, 200, {
          ok: true, persisted: true,
          status: connectionStatus(result.state, auth.user.id, other),
        });
      } catch (err) { sendAppwriteError(res, err); }
      return true;
    }

    if (seg[0] === 'api' && seg[1] === 'messenger' && seg[2] === 'connections' && seg[3] && req.method === 'GET') {
      const auth = await requireUser(req, res); if (!auth) return true;
      try {
        sendJson(res, 200, { ok: true, status: await mutualStatus(auth.user.id, seg[3]) });
      } catch (err) { sendAppwriteError(res, err); }
      return true;
    }

    // ================= Messenger: chat settings =================
    if (path === '/api/messenger/settings' && req.method === 'GET') {
      const auth = await requireUser(req, res); if (!auth) return true;
      try {
        sendJson(res, 200, { ok: true, settings: await chatSettingsOf(auth.user.id) });
      } catch (err) { sendAppwriteError(res, err); }
      return true;
    }
    if (path === '/api/messenger/settings' && req.method === 'PUT') {
      const auth = await requireUser(req, res); if (!auth) return true;
      const body = await bodyOr400(req, res); if (!body) return true;
      try {
        const current = await chatSettingsOf(auth.user.id);
        const settings = {
          theme: clean(body.theme, 50) || current.theme,
          wallpaper: clean(body.wallpaper, 2000),
          callEnabled: body.callEnabled !== false,
          msgEnabled: body.msgEnabled !== false,
        };
        await appwrite.upsertDocument('chatSettings', auth.user.id, {
          userId: auth.user.id, ...settings, updatedAt: nowIso(),
        });
        sendJson(res, 200, { ok: true, settings });
      } catch (err) { sendAppwriteError(res, err); }
      return true;
    }

    // ================= Messenger: conversations + messages =================
    if (path === '/api/messenger/conversations' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return true;
      const body = await bodyOr400(req, res); if (!body) return true;
      try {
        if (body.type === 'group') {
          const participants = [...new Set(
            (Array.isArray(body.participantIds) ? body.participantIds : [])
              .map((p) => clean(p, 100)).filter((p) => p && p !== auth.user.id),
          )];
          if (!participants.length) {
            sendJson(res, 400, { ok: false, error: 'participantIds-required' }); return true;
          }
          for (const p of participants) {
            const st = await mutualStatus(auth.user.id, p);
            if (!st.canMessage && !auth.isOwner) {
              sendJson(res, 403, { ok: false, error: 'mutual-required', otherUserId: p, status: st });
              return true;
            }
          }
          const doc = await appwrite.createDocument('conversations', {
            type: 'group', name: clean(body.name, 200) || 'Group',
            participantIdsJson: JSON.stringify([auth.user.id, ...participants]),
            createdBy: auth.user.id, createdAt: nowIso(),
          });
          sendJson(res, 201, { ok: true, conversation: publicDoc(doc) });
          return true;
        }
        const other = clean(body.otherUserId, 100);
        if (!other) { sendJson(res, 400, { ok: false, error: 'otherUserId-required' }); return true; }
        const st = await mutualStatus(auth.user.id, other);
        if (!st.canMessage) {
          sendJson(res, 403, {
            ok: false, error: 'mutual-required', status: st,
            message: 'Sirf mutual followers hi message kar sakte hain. Pehle follow request accept hona chahiye dono taraf se.',
          });
          return true;
        }
        const existing = (await appwrite.listDocuments('conversations')).map(publicDoc)
          .find((c) => c.type === 'direct' &&
            JSON.parse(c.participantIdsJson || '[]').sort().join('|') ===
            [auth.user.id, other].sort().join('|'));
        if (existing) { sendJson(res, 200, { ok: true, conversation: existing }); return true; }
        const doc = await appwrite.createDocument('conversations', {
          type: 'direct', name: '',
          participantIdsJson: JSON.stringify([auth.user.id, other]),
          createdBy: auth.user.id, createdAt: nowIso(),
        });
        sendJson(res, 201, { ok: true, conversation: publicDoc(doc) });
      } catch (err) { sendAppwriteError(res, err); }
      return true;
    }

    if (path === '/api/messenger/conversations' && req.method === 'GET') {
      const auth = await requireUser(req, res); if (!auth) return true;
      try {
        const mine = (await appwrite.listDocuments('conversations')).map(publicDoc)
          .filter((c) => JSON.parse(c.participantIdsJson || '[]').includes(auth.user.id));
        sendJson(res, 200, { ok: true, conversations: mine });
      } catch (err) { sendAppwriteError(res, err); }
      return true;
    }

    if (seg[0] === 'api' && seg[1] === 'messenger' && seg[2] === 'conversations' &&
        seg[3] && seg[4] === 'messages') {
      const auth = await requireUser(req, res); if (!auth) return true;
      try {
        const conv = await appwrite.getDocument('conversations', seg[3]);
        if (!conv) { sendJson(res, 404, { ok: false, error: 'conversation-not-found' }); return true; }
        const participants = JSON.parse(conv.participantIdsJson || '[]');
        if (!participants.includes(auth.user.id)) {
          sendJson(res, 403, { ok: false, error: 'not-a-participant' }); return true;
        }
        if (req.method === 'GET') {
          const messages = (await appwrite.listDocuments('messages')).map(publicDoc)
            .filter((m) => m.conversationId === seg[3]);
          messages.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
          sendJson(res, 200, { ok: true, messages });
          return true;
        }
        if (req.method === 'POST') {
          const body = await bodyOr400(req, res); if (!body) return true;
          const text = clean(body.text, 10000);
          const mediaUrl = clean(body.mediaUrl);
          if (!text && !mediaUrl) {
            sendJson(res, 400, { ok: false, error: 'text-or-media-required' }); return true;
          }
          if (mediaUrl && !/^https:\/\//i.test(mediaUrl)) {
            sendJson(res, 400, { ok: false, error: 'mediaUrl-must-be-https-url' }); return true;
          }
          // Mutual rule dobara janch: unfollow/block ke baad msg band.
          if (conv.type === 'direct') {
            const other = participants.find((p) => p !== auth.user.id);
            const st = await mutualStatus(auth.user.id, other);
            if (!st.canMessage) {
              sendJson(res, 403, { ok: false, error: 'mutual-required', status: st }); return true;
            }
            const otherSettings = await chatSettingsOf(other);
            if (!otherSettings.msgEnabled) {
              sendJson(res, 403, { ok: false, error: 'recipient-msg-disabled' }); return true;
            }
          }
          const doc = await appwrite.createDocument('messages', {
            conversationId: seg[3], senderId: auth.user.id, senderName: auth.user.name,
            text, mediaUrl,
            type: MESSAGE_TYPES.includes(body.type) ? body.type : 'text',
            createdAt: nowIso(),
          });
          sendJson(res, 201, { ok: true, message: publicDoc(doc) });
          return true;
        }
      } catch (err) { sendAppwriteError(res, err); }
      return true;
    }

    // ================= Kalki owner chat (transparent) =================
    if (path === '/api/messenger/owner/broadcast' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return true;
      if (!auth.isOwner) { sendJson(res, 403, { ok: false, error: 'owner-only' }); return true; }
      const body = await bodyOr400(req, res); if (!body) return true;
      const text = clean(body.text, 10000);
      const mediaUrl = clean(body.mediaUrl);
      if (!text && !mediaUrl) { sendJson(res, 400, { ok: false, error: 'text-or-media-required' }); return true; }
      try {
        const doc = await appwrite.createDocument('messages', {
          conversationId: BROADCAST_ID, senderId: OWNER_CHAT_ID, senderName: 'kalki',
          text, mediaUrl, type: MESSAGE_TYPES.includes(body.type) ? body.type : 'text',
          visibility: 'public-broadcast', createdAt: nowIso(),
        });
        sendJson(res, 201, { ok: true, message: publicDoc(doc), visibility: 'public-broadcast' });
      } catch (err) { sendAppwriteError(res, err); }
      return true;
    }
    if (path === '/api/messenger/owner/broadcast' && req.method === 'GET') {
      const auth = await requireUser(req, res); if (!auth) return true;
      try {
        const messages = (await appwrite.listDocuments('messages')).map(publicDoc)
          .filter((m) => m.conversationId === BROADCAST_ID);
        messages.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
        sendJson(res, 200, { ok: true, messages, visibility: 'public-broadcast' });
      } catch (err) { sendAppwriteError(res, err); }
      return true;
    }
    // User -> owner private. Sirf ye user aur owner dekhenge, koi aur nahi.
    if (path === '/api/messenger/owner/message' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return true;
      const body = await bodyOr400(req, res); if (!body) return true;
      const text = clean(body.text, 10000);
      const mediaUrl = clean(body.mediaUrl);
      if (!text && !mediaUrl) { sendJson(res, 400, { ok: false, error: 'text-or-media-required' }); return true; }
      try {
        const doc = await appwrite.createDocument('messages', {
          conversationId: `owner-private-${auth.user.id}`,
          senderId: auth.user.id, senderName: auth.user.name,
          recipientId: OWNER_CHAT_ID, text, mediaUrl,
          type: MESSAGE_TYPES.includes(body.type) ? body.type : 'text',
          visibility: 'owner-private', createdAt: nowIso(),
        });
        sendJson(res, 201, { ok: true, message: publicDoc(doc), visibility: 'owner-private' });
      } catch (err) { sendAppwriteError(res, err); }
      return true;
    }
    if (path === '/api/messenger/owner/inbox' && req.method === 'GET') {
      const auth = await requireUser(req, res); if (!auth) return true;
      try {
        const all = (await appwrite.listDocuments('messages')).map(publicDoc)
          .filter((m) => m.visibility === 'owner-private');
        const visible = auth.isOwner
          ? all
          : all.filter((m) => m.conversationId === `owner-private-${auth.user.id}`);
        visible.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
        sendJson(res, 200, { ok: true, messages: visible, isOwner: auth.isOwner });
      } catch (err) { sendAppwriteError(res, err); }
      return true;
    }
    if (path === '/api/messenger/owner/reply' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return true;
      if (!auth.isOwner) { sendJson(res, 403, { ok: false, error: 'owner-only' }); return true; }
      const body = await bodyOr400(req, res); if (!body) return true;
      const toUserId = clean(body.toUserId, 100);
      const text = clean(body.text, 10000);
      if (!toUserId || !text) { sendJson(res, 400, { ok: false, error: 'toUserId-and-text-required' }); return true; }
      try {
        const doc = await appwrite.createDocument('messages', {
          conversationId: `owner-private-${toUserId}`,
          senderId: OWNER_CHAT_ID, senderName: 'kalki', recipientId: toUserId,
          text, mediaUrl: clean(body.mediaUrl), type: 'text',
          visibility: 'owner-private', createdAt: nowIso(),
        });
        sendJson(res, 201, { ok: true, message: publicDoc(doc), visibility: 'owner-private' });
      } catch (err) { sendAppwriteError(res, err); }
      return true;
    }

    // ================= Calls =================
    if (path === '/api/calls/token' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return true;
      const body = await bodyOr400(req, res); if (!body) return true;
      const roomId = clean(body.roomId, 100) || `room-${auth.user.id}`;
      try {
        if (body.otherUserId) {
          const st = await mutualStatus(auth.user.id, clean(body.otherUserId, 100));
          if (!st.canCall) {
            sendJson(res, 403, { ok: false, error: 'mutual-required', status: st }); return true;
          }
          const otherSettings = await chatSettingsOf(clean(body.otherUserId, 100));
          if (!otherSettings.callEnabled) {
            sendJson(res, 403, { ok: false, error: 'recipient-call-disabled' }); return true;
          }
        }
      } catch (err) { sendAppwriteError(res, err); return true; }
      const token = createCallToken({ env, userId: auth.user.id, roomId });
      if (!token.ok) {
        send503(res, 'agora-not-configured', token.missing,
          'Agora setup baki hai — server env me ye naam bharne honge. Koi fake call token nahi banaya gaya.');
        return true;
      }
      sendJson(res, 200, { ok: true, ...token });
      return true;
    }

    // ================= Wallet =================
    async function walletOf(userId) {
      const txs = (await appwrite.listDocuments('wallet')).map(publicDoc)
        .filter((t) => t.userId === userId);
      txs.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      return { transactions: txs, ...walletBalance(txs) };
    }
    if (path === '/api/wallet' && req.method === 'GET') {
      const auth = await requireUser(req, res); if (!auth) return true;
      try {
        sendJson(res, 200, { ok: true, isOwner: auth.isOwner, ...(await walletOf(auth.user.id)) });
      } catch (err) { sendAppwriteError(res, err); }
      return true;
    }
    // Kamai credit: sirf owner/system karega (revenue split ke baad).
    if (path === '/api/wallet/credit' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return true;
      if (!auth.isOwner) { sendJson(res, 403, { ok: false, error: 'owner-only' }); return true; }
      const body = await bodyOr400(req, res); if (!body) return true;
      const userId = clean(body.userId, 100);
      const amountInr = round2(Number(body.amountInr));
      if (!userId || !Number.isFinite(amountInr) || amountInr <= 0) {
        sendJson(res, 400, { ok: false, error: 'userId-and-positive-amountInr-required' }); return true;
      }
      try {
        const split = body.planId ? splitRevenue(body.planId, amountInr) : null;
        const doc = await appwrite.createDocument('wallet', {
          userId, kind: 'credit', status: 'completed', amountInr,
          source: clean(body.source, 200) || 'revenue',
          planId: clean(body.planId, 100),
          splitJson: split ? JSON.stringify(split) : '',
          createdAt: nowIso(),
        });
        sendJson(res, 201, { ok: true, transaction: publicDoc(doc), split });
      } catch (err) { sendAppwriteError(res, err); }
      return true;
    }
    if (path === '/api/wallet/payout-request' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return true;
      const body = await bodyOr400(req, res); if (!body) return true;
      const amountInr = round2(Number(body.amountInr));
      if (!Number.isFinite(amountInr) || amountInr <= 0) {
        sendJson(res, 400, { ok: false, error: 'positive-amountInr-required' }); return true;
      }
      try {
        const wallet = await walletOf(auth.user.id);
        if (amountInr > wallet.availableInr) {
          sendJson(res, 402, { ok: false, error: 'insufficient-balance', ...wallet }); return true;
        }
        const doc = await appwrite.createDocument('wallet', {
          userId: auth.user.id, kind: 'payout', status: 'pending', amountInr,
          source: 'bank-payout-request', planId: '', splitJson: '', createdAt: nowIso(),
        });
        sendJson(res, 201, {
          ok: true, transaction: publicDoc(doc),
          message: 'Payout request darj ho gayi hai. Bank transfer abhi nahi hua hai — payout setup ke baad hoga.',
        });
      } catch (err) { sendAppwriteError(res, err); }
      return true;
    }

    // ================= Payments: 4 gateways =================
    if (path === '/api/payments/gateways' && req.method === 'GET') {
      sendJson(res, 200, {
        ok: true,
        gateways: Object.values(adapters).map((a) => ({
          id: a.id, name: a.name, configured: a.missing().length === 0, missing: a.missing(),
        })),
      });
      return true;
    }
    if (path === '/api/payments/braintree/client-token' && req.method === 'GET') {
      const auth = await requireUser(req, res); if (!auth) return true;
      try {
        const result = await adapters['braintree-paypal'].createClientToken();
        if (!result.ok) return send503(res, 'braintree-not-configured', result.missing,
          'Braintree setup baki hai. Koi fake token nahi banaya gaya.'), true;
        sendJson(res, 200, { ok: true, ...result });
      } catch (err) {
        sendJson(res, 502, { ok: false, error: 'braintree-error', message: err.message });
      }
      return true;
    }
    if (path === '/api/payments/checkout' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return true;
      const body = await bodyOr400(req, res); if (!body) return true;
      const plan = findPlan(body.planId);
      if (!plan) { sendJson(res, 404, { ok: false, error: 'unknown-plan' }); return true; }
      const split = splitRevenue(plan.id, plan.priceInr);
      // Owner: sab free, gateway chhuna hi nahi.
      if (auth.isOwner || plan.priceInr === 0) {
        sendJson(res, 200, {
          ok: true, status: auth.isOwner ? 'owner-free' : 'free-plan',
          priceInr: 0, planId: plan.id, split, charged: false,
        });
        return true;
      }
      const adapter = adapters[body.gateway];
      if (!adapter) {
        sendJson(res, 400, { ok: false, error: 'unknown-gateway', allowed: Object.keys(adapters) });
        return true;
      }
      const missing = adapter.missing(plan);
      if (missing.length) {
        send503(res, 'gateway-not-configured', missing,
          `${adapter.name} setup baki hai — server env me ye naam bharne honge. Koi fake checkout nahi banaya gaya.`);
        return true;
      }
      const txnid = `TN${Date.now()}${randomUUID().replace(/-/g, '').slice(0, 8)}`;
      try {
        const checkout = await adapter.createCheckout({
          plan, user: auth.user, amountInr: plan.priceInr, txnid,
        });
        const doc = await appwrite.createDocument('payments', {
          userId: auth.user.id, planId: plan.id, gateway: adapter.id, txnid,
          amountInr: plan.priceInr, status: checkout.status,
          splitJson: JSON.stringify(split), createdAt: nowIso(),
        });
        sendJson(res, 201, {
          ok: true, charged: false, payment: publicDoc(doc), checkout, split,
        });
      } catch (err) {
        if (err instanceof AppwriteConfigError) { sendAppwriteError(res, err); return true; }
        sendJson(res, 502, { ok: false, error: 'gateway-error', message: err.message, charged: false });
      }
      return true;
    }
    if (path === '/api/payments/history' && req.method === 'GET') {
      const auth = await requireUser(req, res); if (!auth) return true;
      try {
        const payments = (await appwrite.listDocuments('payments')).map(publicDoc)
          .filter((p) => p.userId === auth.user.id);
        payments.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
        sendJson(res, 200, { ok: true, payments });
      } catch (err) { sendAppwriteError(res, err); }
      return true;
    }
    if (seg[0] === 'api' && seg[1] === 'payments' && seg[2] === 'webhook' && seg[3] && req.method === 'POST') {
      const adapter = adapters[seg[3]];
      if (!adapter) { sendJson(res, 404, { ok: false, error: 'unknown-gateway' }); return true; }
      // Paddle signature raw body par banta hai; PayU form-urlencoded
      // bhejta hai. Dono ka asal roop yahin sambhala jata hai.
      let raw = '';
      try { raw = await readRawBody(req); } catch {
        sendJson(res, 400, { ok: false, error: 'invalid-body' }); return true;
      }
      let body = {};
      const ctype = req.headers['content-type'] || '';
      if (ctype.includes('application/x-www-form-urlencoded')) {
        body = Object.fromEntries(new URLSearchParams(raw));
      } else if (raw) {
        try { body = JSON.parse(raw); } catch { body = {}; }
      }
      const verdict = seg[3] === 'paddle'
        ? adapter.verifyWebhook(raw, req.headers['paddle-signature'])
        : adapter.verifyWebhook(body, req.headers['paddle-signature']);
      if (!verdict.ok) {
        sendJson(res, 400, { ok: false, error: 'webhook-verification-failed', detail: verdict.error ?? null });
        return true;
      }
      try {
        const payments = (await appwrite.listDocuments('payments')).map(publicDoc);
        const payment = payments.find((p) => p.txnid === verdict.txnid);
        if (payment) {
          await appwrite.updateDocument('payments', payment.id, {
            status: verdict.status === 'success' ? 'paid' : 'failed',
          });
        }
        sendJson(res, 200, { ok: true, verified: true, matched: Boolean(payment) });
      } catch (err) { sendAppwriteError(res, err); }
      return true;
    }

    // ================= Ads config =================
    if (path === '/api/ads/config' && req.method === 'GET') {
      sendJson(res, 200, { ok: true, ads: adsConfig(env) });
      return true;
    }

    // ================= AI modes =================
    if (path === '/api/ai/modes' && req.method === 'GET') {
      sendJson(res, 200, {
        ok: true,
        modes: Object.entries(AI_MODES).map(([id, cfg]) => ({ id, ...cfg })),
        providersConfigured: configuredProviders(env).map((p) => p.id),
        providersTotal: AI_PROVIDERS.map((p) => p.id),
      });
      return true;
    }
    if (path === '/api/ai/credits/grant' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return true;
      if (!auth.isOwner) { sendJson(res, 403, { ok: false, error: 'owner-only' }); return true; }
      const body = await bodyOr400(req, res); if (!body) return true;
      const userId = clean(body.userId, 100);
      const credits = Math.floor(Number(body.credits));
      if (!userId || !Number.isFinite(credits) || credits <= 0) {
        sendJson(res, 400, { ok: false, error: 'userId-and-positive-credits-required' }); return true;
      }
      try {
        const mode = ['agentic', 'super', 'os'].includes(body.mode) ? body.mode : 'agentic';
        const doc = await appwrite.getDocument('aiUsage', userId);
        const usage = usageFromDoc(doc);
        usage.creditsByMode[mode] = (usage.creditsByMode[mode] || 0) + credits;
        await saveUsage(userId, usage);
        sendJson(res, 200, { ok: true, userId, mode, creditsBalance: usage.creditsByMode[mode] });
      } catch (err) { sendAppwriteError(res, err); }
      return true;
    }
    if (path === '/api/ai/chat' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return true;
      const body = await bodyOr400(req, res); if (!body) return true;
      const mode = clean(body.mode, 20) || 'chatbot';
      const message = clean(body.message, 20000);
      if (!AI_MODES[mode]) {
        sendJson(res, 400, { ok: false, error: 'unknown-mode', allowed: Object.keys(AI_MODES) });
        return true;
      }
      if (!message) { sendJson(res, 400, { ok: false, error: 'message-required' }); return true; }
      let usage = {};
      try {
        usage = usageFromDoc(await appwrite.getDocument('aiUsage', auth.user.id));
      } catch (err) { sendAppwriteError(res, err); return true; }
      const access = evaluateAiAccess({
        mode, user: auth.user, usage,
        hasSubscription: body.hasSubscription === true && !auth.isOwner ? false : body.hasSubscription === true,
      });
      // Subscription ka sach payment record se aayega; client ke kehne
      // par paid mode nahi khulega (owner chhodkar).
      const honestAccess = (!auth.isOwner && body.hasSubscription === true)
        ? evaluateAiAccess({ mode, user: auth.user, usage, hasSubscription: false })
        : access;
      if (!honestAccess.allowed) {
        sendJson(res, 402, { ok: false, error: 'payment-required', ...honestAccess });
        return true;
      }
      const providers = configuredProviders(env);
      const wanted = body.provider
        ? providers.filter((p) => p.id === body.provider)
        : providers;
      if (!wanted.length) {
        send503(res, 'ai-provider-not-configured',
          AI_PROVIDERS.flatMap((p) => p.envNames),
          'Koi AI provider setup nahi hai — server env me kisi ek provider ki key bharni hogi. Koi nakli AI jawab nahi diya gaya.');
        return true;
      }
      let lastError = null;
      for (const provider of wanted) {
        try {
          const answer = await callProvider(provider, { env, fetchImpl, message, mode });
          const nextUsage = applyAiUsage(usage, honestAccess, mode);
          try {
            await saveUsage(auth.user.id, nextUsage);
          } catch { /* usage save fail ho to jawab phir bhi sach hai */ }
          sendJson(res, 200, {
            ok: true, mode, provider: answer.provider, text: answer.text,
            access: honestAccess, usage: nextUsage,
          });
          return true;
        } catch (err) { lastError = err; }
      }
      sendJson(res, 502, {
        ok: false, error: 'ai-provider-error',
        message: lastError?.message ?? 'AI provider ne jawab nahi diya.',
      });
      return true;
    }

    // ================= Translation =================
    if (path === '/api/translate' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return true;
      const body = await bodyOr400(req, res); if (!body) return true;
      const text = clean(body.text, 10000);
      const targetLanguage = clean(body.targetLanguage, 20);
      if (!text || !targetLanguage) {
        sendJson(res, 400, { ok: false, error: 'text-and-targetLanguage-required' }); return true;
      }
      try {
        const result = await translateText({
          env, fetchImpl, text, targetLanguage,
          sourceLanguage: clean(body.sourceLanguage, 20) || undefined,
        });
        if (!result.ok) {
          send503(res, 'translation-not-configured', result.missing,
            'AI kunji setup baki hai. Koi nakli anuvaad nahi diya gaya.');
          return true;
        }
        sendJson(res, 200, result);
      } catch (err) {
        sendJson(res, 502, { ok: false, error: 'translation-error', message: err.message });
      }
      return true;
    }


    // Audio/video dubbing + file/PDF anuvaad (maujuda AI kunji, Google nahi)
    if ((path === '/api/dub' || path === '/api/translate/audio') && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return true;
      const body = await bodyOr400(req, res); if (!body) return true;
      if (!body.audioBase64 || !body.targetLanguage) {
        sendJson(res, 400, { ok: false, error: 'audioBase64-and-targetLanguage-required' }); return true;
      }
      try {
        const result = await dubAudio({ env, fetchImpl, audioBase64: body.audioBase64,
          mimeType: clean(body.mimeType, 60) || 'audio/webm',
          targetLanguage: clean(body.targetLanguage, 20) });
        if (!result.ok) { send503(res, 'dubbing-not-configured', result.missing || [], 'AI kunji setup baki hai.'); return true; }
        sendJson(res, 200, result);
      } catch (err) { sendJson(res, 502, { ok: false, error: 'dubbing-error', message: err.message }); }
      return true;
    }
    if (path === '/api/translate/file' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return true;
      const body = await bodyOr400(req, res); if (!body) return true;
      if (!body.fileBase64 || !body.targetLanguage) {
        sendJson(res, 400, { ok: false, error: 'fileBase64-and-targetLanguage-required' }); return true;
      }
      try {
        const result = await translateFile({ env, fetchImpl, fileBase64: body.fileBase64,
          fileName: clean(body.fileName, 200), mimeType: clean(body.mimeType, 80),
          targetLanguage: clean(body.targetLanguage, 20) });
        if (!result.ok && result.missing) { send503(res, 'translation-not-configured', result.missing, 'AI kunji setup baki hai.'); return true; }
        sendJson(res, result.ok ? 200 : 422, result);
      } catch (err) { sendJson(res, 502, { ok: false, error: 'translation-error', message: err.message }); }
      return true;
    }


    // Call anuvaad dono taraf: bolne wale ki awaaz ka tukda -> sunne
    // wale ki bhasha me awaaz + caption. Dono taraf yahi rasta.
    if (path === '/api/calls/translate' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return true;
      const body = await bodyOr400(req, res); if (!body) return true;
      if (!body.audioBase64 || !body.listenerLanguage) {
        sendJson(res, 400, { ok: false, error: 'audioBase64-and-listenerLanguage-required' }); return true;
      }
      try {
        const result = await translateCallChunk({ env, fetchImpl, audioBase64: body.audioBase64,
          mimeType: clean(body.mimeType, 60) || 'audio/webm',
          speakerLanguage: clean(body.speakerLanguage, 20) || undefined,
          listenerLanguage: clean(body.listenerLanguage, 20) });
        if (!result.ok) { send503(res, 'call-translation-not-configured', result.missing || [], 'AI kunji setup baki hai.'); return true; }
        sendJson(res, 200, result);
      } catch (err) { sendJson(res, 502, { ok: false, error: 'call-translation-error', message: err.message }); }
      return true;
    }


    // ===== Personal AI agent: shared workspace, connector, network =====
    async function loadWs(id){ const d=await appwrite.getDocument('groups',id); if(!d) return null; try{return JSON.parse(d.stateJson||'null');}catch{return null;} }
    async function saveWs(ws){ return appwrite.upsertDocument('groups',ws.id,{pairKey:'agent-workspace',stateJson:JSON.stringify(ws),updatedAt:nowIso()}); }
    if (path === '/api/agent/connectors' && req.method === 'GET') {
      const auth = await requireUser(req, res); if (!auth) return true;
      let connected=[]; try{ const d=await appwrite.getDocument('userSettings',auth.user.id); connected=Object.keys(JSON.parse(d?.connectorsJson||'{}')); }catch{}
      sendJson(res,200,{ok:true,connectors:CONNECTORS.map(c=>({...c,connected:connected.includes(c.id)}))}); return true;
    }
    if (path === '/api/agent/connectors/connect' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return true;
      const body = await bodyOr400(req, res); if (!body) return true;
      if(!CONNECTORS.some(c=>c.id===body.connectorId)||!body.token){sendJson(res,400,{ok:false,error:'connectorId-and-token-required'});return true;}
      try{ const d=await appwrite.getDocument('userSettings',auth.user.id); const map=JSON.parse(d?.connectorsJson||'{}'); map[body.connectorId]=String(body.token);
        await appwrite.upsertDocument('userSettings',auth.user.id,{userId:auth.user.id,connectorsJson:JSON.stringify(map),updatedAt:nowIso()});
        sendJson(res,200,{ok:true,connectorId:body.connectorId,connected:true}); }catch(err){sendAppwriteError(res,err);} return true;
    }
    if (path === '/api/agent/connectors/use' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return true;
      const body = await bodyOr400(req, res); if (!body) return true;
      try{ const d=await appwrite.getDocument('userSettings',auth.user.id); const map=JSON.parse(d?.connectorsJson||'{}');
        const r=await useConnector({connectorId:body.connectorId,token:map[body.connectorId],fetchImpl});
        sendJson(res,r.ok?200:503,r); }catch(err){sendJson(res,502,{ok:false,error:'connector-error',message:err.message});} return true;
    }
    if (path === '/api/agent/workspace' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return true;
      const body = await bodyOr400(req, res); if (!body) return true;
      const ws=newWorkspace({id:randomUUID().replace(/-/g,'').slice(0,32),name:clean(body.name,100),mode:body.mode,ownerId:auth.user.id,now:nowIso()});
      try{ await saveWs(ws); sendJson(res,201,{ok:true,workspace:ws}); }catch(err){sendAppwriteError(res,err);} return true;
    }
    if ((path === '/api/agent/workspace/join' || path === '/api/agent/network/join') && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return true;
      const body = await bodyOr400(req, res); if (!body) return true;
      try{ const ws=await loadWs(clean(body.workspaceId,100)); if(!ws){sendJson(res,404,{ok:false,error:'workspace-not-found'});return true;}
        joinWorkspace(ws,auth.user.id); await saveWs(ws); sendJson(res,200,{ok:true,workspace:ws}); }catch(err){sendAppwriteError(res,err);} return true;
    }
    if (path === '/api/agent/workspace' && req.method === 'GET') {
      const auth = await requireUser(req, res); if (!auth) return true;
      try{ const ws=await loadWs(clean(url.searchParams.get('id'),100)); if(!ws){sendJson(res,404,{ok:false,error:'workspace-not-found'});return true;}
        if(!isMember(ws,auth.user.id)&&!auth.isOwner){sendJson(res,403,{ok:false,error:'not-a-member'});return true;}
        sendJson(res,200,{ok:true,workspace:ws}); }catch(err){sendAppwriteError(res,err);} return true;
    }
    if (path === '/api/agent/workspace/message' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return true;
      const body = await bodyOr400(req, res); if (!body) return true;
      try{ const ws=await loadWs(clean(body.workspaceId,100)); if(!ws||!isMember(ws,auth.user.id)){sendJson(res,403,{ok:false,error:'not-a-member'});return true;}
        ws.messages.push({userId:auth.user.id,kind:'text',text:clean(body.text,20000),at:nowIso()}); await saveWs(ws);
        sendJson(res,200,{ok:true,workspace:ws}); }catch(err){sendAppwriteError(res,err);} return true;
    }
    if (path === '/api/agent/workspace/recharge' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return true;
      const body = await bodyOr400(req, res); if (!body) return true;
      const credits=Math.floor(Number(body.credits));
      if(!credits||credits<=0){sendJson(res,400,{ok:false,error:'positive-credits-required'});return true;}
      try{ const ws=await loadWs(clean(body.workspaceId,100)); if(!ws||!isMember(ws,auth.user.id)){sendJson(res,403,{ok:false,error:'not-a-member'});return true;}
        if(!auth.isOwner){ const usage=usageFromDoc(await appwrite.getDocument('aiUsage',auth.user.id)); const mode=ws.mode;
          if((usage.creditsByMode[mode]||0)<credits){sendJson(res,402,{ok:false,error:'insufficient-credits'});return true;}
          usage.creditsByMode[mode]-=credits; await saveUsage(auth.user.id,usage); }
        rechargeShared(ws,auth.user.id,credits); await saveWs(ws);
        sendJson(res,200,{ok:true,sharedCredits:ws.sharedCredits,note:'Ek ka recharge ab sab members par chalega.'}); }catch(err){sendAppwriteError(res,err);} return true;
    }
    if (path === '/api/agent/task' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return true;
      const body = await bodyOr400(req, res); if (!body) return true;
      const task=clean(body.task,20000); if(!task){sendJson(res,400,{ok:false,error:'task-required'});return true;}
      try{ const ws=await loadWs(clean(body.workspaceId,100)); if(!ws||!isMember(ws,auth.user.id)){sendJson(res,403,{ok:false,error:'not-a-member'});return true;}
        const providers=configuredProviders(env); if(!providers.length){send503(res,'ai-provider-not-configured',AI_PROVIDERS.flatMap(p=>p.envNames),'AI kunji setup baki hai.');return true;}
        const spend=spendShared(ws,auth.user.id,auth.isOwner); if(!spend.ok){sendJson(res,402,{ok:false,error:spend.error});return true;}
        let answer=null,lastError=null;
        for(const provider of providers){ try{ answer=await callProvider(provider,{env,fetchImpl,message:task,mode:ws.mode}); break; }catch(err){lastError=err;} }
        if(!answer){ if(!spend.free) ws.sharedCredits+=1; await saveWs(ws); sendJson(res,502,{ok:false,error:'ai-provider-error',message:lastError?.message}); return true; }
        ws.tasks.push({userId:auth.user.id,task,provider:answer.provider,result:answer.text,at:nowIso()});
        ws.messages.push({userId:'trinetra-ai',kind:'text',text:answer.text,at:nowIso()}); await saveWs(ws);
        sendJson(res,200,{ok:true,agentName:'TriNetra AI',text:answer.text,sharedCredits:ws.sharedCredits}); }catch(err){sendAppwriteError(res,err);} return true;
    }

    // ===== Super Agent: cloud computer, tool loop, files, code, browser =====
    async function loadMemberWs(req,res,workspaceId){
      const auth=await requireUser(req,res); if(!auth) return null;
      const ws=await loadWs(clean(workspaceId,100));
      if(!ws||(!isMember(ws,auth.user.id)&&!auth.isOwner)){sendJson(res,403,{ok:false,error:'not-a-member'});return null;}
      ensureAgentState(ws); return {auth,ws};
    }
    if (path === '/api/agent/super/run' && req.method === 'POST') {
      const body = await bodyOr400(req, res); if (!body) return true;
      const task=clean(body.task,20000); if(!task){sendJson(res,400,{ok:false,error:'task-required'});return true;}
      const ctx2=await loadMemberWs(req,res,body.workspaceId); if(!ctx2) return true;
      const {auth,ws}=ctx2;
      const providers=configuredProviders(env);
      if(!providers.length){send503(res,'ai-provider-not-configured',AI_PROVIDERS.flatMap(p=>p.envNames),'AI kunji setup baki hai, koi nakli kaam nahi hua.');return true;}
      const spend=spendShared(ws,auth.user.id,auth.isOwner);
      if(!spend.ok){sendJson(res,402,{ok:false,error:spend.error});return true;}
      try{
        let connectorTokens={};
        try{ const d=await appwrite.getDocument('userSettings',auth.user.id); connectorTokens=JSON.parse(d?.connectorsJson||'{}'); }catch{}
        const result=await runSuperAgent({ws,task,userId:auth.user.id,env,fetchImpl,providers,connectorTokens});
        if(!result.ok&&!spend.free) ws.sharedCredits+=1;
        ws.tasks.push({userId:auth.user.id,task,ok:result.ok,steps:result.steps||[],at:nowIso()});
        await saveWs(ws);
        sendJson(res,result.ok?200:502,{...result,sharedCredits:ws.sharedCredits});
      }catch(err){ if(!spend.free) ws.sharedCredits+=1; try{await saveWs(ws);}catch{} sendJson(res,502,{ok:false,error:'super-agent-error',message:err.message}); }
      return true;
    }
    if (path === '/api/agent/files' && req.method === 'GET') {
      const ctx2=await loadMemberWs(req,res,url.searchParams.get('workspaceId')); if(!ctx2) return true;
      const name=url.searchParams.get('name');
      sendJson(res,200,name?readAgentFile(ctx2.ws,name):{ok:true,files:listAgentFiles(ctx2.ws)}); return true;
    }
    if (path === '/api/agent/files' && (req.method === 'POST' || req.method === 'DELETE')) {
      const body = await bodyOr400(req, res); if (!body) return true;
      const ctx2=await loadMemberWs(req,res,body.workspaceId); if(!ctx2) return true;
      const r=req.method==='POST'?writeAgentFile(ctx2.ws,body.name,body.content):deleteAgentFile(ctx2.ws,body.name);
      try{ await saveWs(ctx2.ws); }catch(err){sendAppwriteError(res,err);return true;}
      sendJson(res,r.ok?200:400,r); return true;
    }
    if (path === '/api/agent/code/run' && req.method === 'POST') {
      const body = await bodyOr400(req, res); if (!body) return true;
      const ctx2=await loadMemberWs(req,res,body.workspaceId); if(!ctx2) return true;
      const r=await runCode({language:clean(body.language,20),code:body.code});
      sendJson(res,r.ok?200:422,r); return true;
    }
    if (path === '/api/agent/browser' && req.method === 'POST') {
      const body = await bodyOr400(req, res); if (!body) return true;
      const ctx2=await loadMemberWs(req,res,body.workspaceId); if(!ctx2) return true;
      try{
        const r=body.query?await webSearch({query:clean(body.query,500),fetchImpl})
          :await browseFetch({url:clean(body.url,2000),fetchImpl});
        sendJson(res,r.ok?200:422,r);
      }catch(err){sendJson(res,502,{ok:false,error:'browser-error',message:err.message});}
      return true;
    }
    if (path === '/api/agent/memory' && req.method === 'POST') {
      const body = await bodyOr400(req, res); if (!body) return true;
      const ctx2=await loadMemberWs(req,res,body.workspaceId); if(!ctx2) return true;
      const memory=rememberFact(ctx2.ws,body.fact);
      try{ await saveWs(ctx2.ws); }catch(err){sendAppwriteError(res,err);return true;}
      sendJson(res,200,{ok:true,memory}); return true;
    }
    // Wallet se bank: PayPal Payouts se asli transfer (owner chalata hai)
    if (path === '/api/wallet/payout-execute' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return true;
      if (!auth.isOwner) { sendJson(res, 403, { ok: false, error: 'owner-only' }); return true; }
      const body = await bodyOr400(req, res); if (!body) return true;
      if(!env.PAYPAL_CLIENT_ID||!env.PAYPAL_SECRET){send503(res,'paypal-not-configured',['PAYPAL_CLIENT_ID','PAYPAL_SECRET'],'PayPal setup baki hai, bank transfer nahi hua.');return true;}
      const amount=round2(Number(body.amountInr)); const receiver=clean(body.receiverEmail,200);
      if(!amount||amount<=0||!receiver){sendJson(res,400,{ok:false,error:'amountInr-and-receiverEmail-required'});return true;}
      try{ const base=(env.PAYPAL_BASE_URL||'https://api-m.paypal.com').replace(/\/+$/,'');
        const tok=await fetchImpl(base+'/v1/oauth2/token',{method:'POST',headers:{Authorization:'Basic '+Buffer.from(env.PAYPAL_CLIENT_ID+':'+env.PAYPAL_SECRET).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials'});
        const tokData=await tok.json(); if(!tok.ok||!tokData.access_token) throw new Error('PayPal auth failed ('+tok.status+')');
        const res2=await fetchImpl(base+'/v1/payments/payouts',{method:'POST',headers:{Authorization:'Bearer '+tokData.access_token,'Content-Type':'application/json'},body:JSON.stringify({sender_batch_header:{sender_batch_id:randomUUID(),email_subject:'TriNetra wallet payout'},items:[{recipient_type:'EMAIL',amount:{value:String(amount),currency:'INR'},receiver}]})});
        const data=await res2.json(); if(!res2.ok) throw new Error('PayPal payout failed ('+res2.status+')');
        sendJson(res,200,{ok:true,payoutBatchId:data.batch_header?.payout_batch_id||null,status:data.batch_header?.batch_status||null}); }catch(err){sendJson(res,502,{ok:false,error:'payout-error',message:err.message});} return true;
    }

    // ================= Disaster alerts =================
    if (path === '/api/disaster/alerts' && req.method === 'GET') {
      const auth = await requireUser(req, res); if (!auth) return true;
      try {
        const all = (await appwrite.listDocuments('alerts')).map(publicDoc);
        const lat = Number(url.searchParams.get('lat'));
        const lng = Number(url.searchParams.get('lng'));
        const radiusKm = Number(url.searchParams.get('radiusKm')) || 100;
        const alerts = filterAlerts(all, {
          lat: Number.isFinite(lat) ? lat : undefined,
          lng: Number.isFinite(lng) ? lng : undefined,
          radiusKm,
        });
        sendJson(res, 200, {
          ok: true, alerts,
          note: alerts.length
            ? 'Alert sirf darj kiye gaye asal sroton se hain.'
            : 'Is sthan ke liye koi darj alert nahi hai. Koi nakli alert nahi dikhaya gaya.',
        });
      } catch (err) { sendAppwriteError(res, err); }
      return true;
    }
    if (path === '/api/disaster/alerts' && req.method === 'POST') {
      const auth = await requireUser(req, res); if (!auth) return true;
      if (!auth.isOwner) { sendJson(res, 403, { ok: false, error: 'owner-only' }); return true; }
      const body = await bodyOr400(req, res); if (!body) return true;
      const title = clean(body.title, 300);
      const source = clean(body.source, 300);
      if (!title || !source) {
        sendJson(res, 400, { ok: false, error: 'title-and-source-required' }); return true;
      }
      try {
        const doc = await appwrite.createDocument('alerts', {
          title, source,
          description: clean(body.description, 5000),
          advice: clean(body.advice, 5000),
          lat: Number(body.lat) || 0, lng: Number(body.lng) || 0,
          startsAt: clean(body.startsAt, 50), endsAt: clean(body.endsAt, 50),
          status: 'active', createdAt: nowIso(),
        });
        sendJson(res, 201, { ok: true, alert: publicDoc(doc) });
      } catch (err) { sendAppwriteError(res, err); }
      return true;
    }

    return false;
  };
}
