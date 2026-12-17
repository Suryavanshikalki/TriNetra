// Paddle Billing adapter (Phase 4).
//
// Real part: POST /transactions with a catalog price_id, returning the
// hosted checkout URL; webhook signature = HMAC-SHA256 over
// `${timestamp}:${rawBody}` with the notification secret
// (Paddle-Signature header: ts=...;h1=...).
// Setup needed: Paddle account, PADDLE_API_KEY (alias PADDLE_KEY from
// the blueprint), a catalog product+price per plan
// (PADDLE_PRICE_ID, or PADDLE_PRICE_ID_<PLAN_ID>), PADDLE_BASE_URL
// (https://sandbox-api.paddle.com / https://api.paddle.com),
// PADDLE_WEBHOOK_SECRET for webhooks. No charge happens here.

import { createHmac, timingSafeEqual } from 'node:crypto';
import { missingEnv } from '../appwrite.js';

export function paddlePriceEnvName(planId) {
  return `PADDLE_PRICE_ID_${String(planId).toUpperCase().replace(/[^A-Z0-9]/g, '_')}`;
}

export function createPaddleAdapter({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const apiKey = () => env.PADDLE_API_KEY || env.PADDLE_KEY;
  const base = () => (env.PADDLE_BASE_URL || 'https://sandbox-api.paddle.com').replace(/\/+$/, '');
  return {
    id: 'paddle',
    name: 'Paddle',
    envNames: ['PADDLE_API_KEY', 'PADDLE_PRICE_ID'],
    missing(plan) {
      const missing = [];
      if (!apiKey()) missing.push('PADDLE_API_KEY');
      const priceEnv = plan ? paddlePriceEnvName(plan.id) : null;
      if (!env.PADDLE_PRICE_ID && !(priceEnv && env[priceEnv])) {
        missing.push(priceEnv || 'PADDLE_PRICE_ID');
      }
      return missing;
    },
    async createCheckout({ plan, user, amountInr, txnid }) {
      const priceId = env[paddlePriceEnvName(plan.id)] || env.PADDLE_PRICE_ID;
      const res = await fetchImpl(`${base()}/transactions`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${apiKey()}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          items: [{ price_id: priceId, quantity: 1 }],
          custom_data: { txnid, planId: plan.id, userId: user.id, amountInr },
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.data?.id) throw new Error(`Paddle transaction failed (${res.status})`);
      return {
        gateway: 'paddle',
        status: 'checkout-ready',
        transactionId: data.data.id,
        checkoutUrl: data.data.checkout?.url ?? null,
        note: 'User Paddle checkout par bhugtan karega. Yahan koi charge nahi hua hai.',
      };
    },
    verifyWebhook(rawBody, signatureHeader) {
      const secret = env.PADDLE_WEBHOOK_SECRET;
      if (!secret || !signatureHeader) return { ok: false, error: 'missing-webhook-secret-or-signature' };
      const parts = Object.fromEntries(
        String(signatureHeader).split(';').map((p) => p.split('=').map((s) => s.trim())),
      );
      if (!parts.ts || !parts.h1) return { ok: false, error: 'bad-signature-header' };
      const expected = createHmac('sha256', secret).update(`${parts.ts}:${rawBody}`).digest('hex');
      const a = Buffer.from(expected); const b = Buffer.from(parts.h1);
      return { ok: a.length === b.length && timingSafeEqual(a, b) };
    },
  };
}

export { missingEnv };
