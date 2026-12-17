// Adyen adapter (Phase 4).
//
// Real part: POST /checkout/v71/sessions (amount in minor units —
// paise for INR) returning session id + redirect/checkout data, and
// the documented webhook HMAC: base64(HMAC-SHA256(key,
// pspReference:originalReference:merchantAccountCode:merchantReference:
// value:currency:eventCode:success)) with hex-decoded HMAC key.
// Setup needed: Adyen merchant account, ADYEN_API_KEY (alias ADYEN_KEY
// from the blueprint), ADYEN_MERCHANT_ACCOUNT, ADYEN_BASE_URL
// (https://checkout-test.adyen.com / live prefix URL),
// ADYEN_HMAC_KEY for webhooks, ADYEN_RETURN_URL. No charge here.

import { createHmac, timingSafeEqual } from 'node:crypto';

export function adyenWebhookSignature(item, hmacKeyHex) {
  const n = item?.NotificationRequestItem ?? item ?? {};
  const amount = n.amount ?? {};
  const signed = [
    n.pspReference ?? '', n.originalReference ?? '', n.merchantAccountCode ?? '',
    n.merchantReference ?? '', amount.value ?? '', amount.currency ?? '',
    n.eventCode ?? '', n.success ?? '',
  ].join(':');
  return createHmac('sha256', Buffer.from(hmacKeyHex, 'hex')).update(signed).digest('base64');
}

export function createAdyenAdapter({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const apiKey = () => env.ADYEN_API_KEY || env.ADYEN_KEY;
  const base = () => (env.ADYEN_BASE_URL || 'https://checkout-test.adyen.com').replace(/\/+$/, '');
  return {
    id: 'adyen',
    name: 'Adyen',
    envNames: ['ADYEN_API_KEY', 'ADYEN_MERCHANT_ACCOUNT'],
    missing() {
      const missing = [];
      if (!apiKey()) missing.push('ADYEN_API_KEY');
      if (!env.ADYEN_MERCHANT_ACCOUNT) missing.push('ADYEN_MERCHANT_ACCOUNT');
      return missing;
    },
    async createCheckout({ plan, user, amountInr, txnid }) {
      const res = await fetchImpl(`${base()}/checkout/v71/sessions`, {
        method: 'POST',
        headers: { 'x-api-key': apiKey(), 'content-type': 'application/json' },
        body: JSON.stringify({
          merchantAccount: env.ADYEN_MERCHANT_ACCOUNT,
          reference: txnid,
          amount: { currency: 'INR', value: Math.round(Number(amountInr) * 100) },
          returnUrl: env.ADYEN_RETURN_URL || 'https://trinetra-8b846.web.app/payment-return',
          shopperReference: user.id,
          metadata: { planId: plan.id },
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.id) throw new Error(`Adyen session failed (${res.status})`);
      return {
        gateway: 'adyen',
        status: 'session-ready',
        sessionId: data.id,
        sessionData: data.sessionData ?? null,
        redirectUrl: data.url ?? null,
        note: 'Adyen checkout par user bhugtan karega. Yahan koi charge nahi hua hai.',
      };
    },
    verifyWebhook(body = {}) {
      const hmacKey = env.ADYEN_HMAC_KEY;
      if (!hmacKey) return { ok: false, error: 'missing-hmac-key', missing: ['ADYEN_HMAC_KEY'] };
      const item = body.notificationItems?.[0]?.NotificationRequestItem;
      if (!item) return { ok: false, error: 'no-notification-item' };
      const received = item.additionalData?.hmacSignature ?? '';
      const expected = adyenWebhookSignature(item, hmacKey);
      const a = Buffer.from(expected); const b = Buffer.from(received);
      return {
        ok: a.length === b.length && timingSafeEqual(a, b),
        txnid: item.merchantReference, status: item.success === 'true' ? 'success' : 'failed',
      };
    },
  };
}
