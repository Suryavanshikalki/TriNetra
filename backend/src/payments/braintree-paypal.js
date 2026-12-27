// Braintree + PayPal adapter (Phase 4).
//
// Real part: PayPal Orders API structure — OAuth client-credentials
// token, then POST /v2/checkout/orders (intent CAPTURE) returning the
// approval link. Capture happens only after user approval on PayPal,
// never here. Tests stub fetch; no real charge is made by this code.
// Setup needed: PayPal developer app (PAYPAL_CLIENT_ID client-safe,
// PAYPAL_SECRET server-only, PAYPAL_BASE_URL sandbox/live) and a
// Braintree merchant account (BRAINTREE_MERCHANT_ID / PUBLIC_KEY /
// PRIVATE_KEY). Braintree client-token generation needs the Braintree
// SDK or GraphQL API — TODO setup, clearly reported, not faked.

import { missingEnv } from '../appwrite.js';
import braintree from 'braintree';

export const paypalEnvNames = ['PAYPAL_CLIENT_ID', 'PAYPAL_SECRET'];
export const braintreeEnvNames = [
  'BRAINTREE_MERCHANT_ID', 'BRAINTREE_PUBLIC_KEY', 'BRAINTREE_PRIVATE_KEY',
];

export function createBraintreePaypalAdapter({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const base = () => (env.PAYPAL_BASE_URL || 'https://api-m.sandbox.paypal.com').replace(/\/+$/, '');
  return {
    id: 'braintree-paypal',
    name: 'Braintree + PayPal',
    envNames: paypalEnvNames,
    missing: () => missingEnv(env, paypalEnvNames),
    braintreeMissing: () => missingEnv(env, braintreeEnvNames),
    async createCheckout({ plan, user, amountInr, txnid }) {
      const basic = Buffer.from(`${env.PAYPAL_CLIENT_ID}:${env.PAYPAL_SECRET}`).toString('base64');
      const tokenRes = await fetchImpl(`${base()}/v1/oauth2/token`, {
        method: 'POST',
        headers: {
          authorization: `Basic ${basic}`,
          'content-type': 'application/x-www-form-urlencoded',
        },
        body: 'grant_type=client_credentials',
      });
      const tokenData = await tokenRes.json().catch(() => null);
      if (!tokenRes.ok || !tokenData?.access_token) {
        throw new Error(`PayPal OAuth failed (${tokenRes.status})`);
      }
      // PayPal Orders amount is in the order currency; INR is supported
      // for Indian merchant accounts — merchant setup decides finally.
      const orderRes = await fetchImpl(`${base()}/v2/checkout/orders`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${tokenData.access_token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          intent: 'CAPTURE',
          purchase_units: [{
            reference_id: txnid,
            description: `TriNetra ${plan.id}`,
            amount: { currency_code: 'INR', value: Number(amountInr).toFixed(2) },
          }],
        }),
      });
      const order = await orderRes.json().catch(() => null);
      if (!orderRes.ok || !order?.id) {
        throw new Error(`PayPal order create failed (${orderRes.status})`);
      }
      const approve = (order.links || []).find((l) => l.rel === 'approve' || l.rel === 'payer-action');
      return {
        gateway: 'braintree-paypal',
        status: 'approval-required',
        orderId: order.id,
        approveUrl: approve?.href ?? null,
        braintree: this.braintreeMissing().length
          ? { configured: false, missing: this.braintreeMissing(), note: 'Braintree kunji baki hai.' }
          : { configured: true, note: 'Braintree client-token SDK se banta hai.' },
        note: 'User PayPal par approve karega tabhi capture hoga. Yahan koi charge nahi hua hai.',
      };
    },
    async createClientToken() {
      const missing = this.braintreeMissing();
      if (env.BRAINTREE_TOKEN) {
        return { ok: true, clientToken: env.BRAINTREE_TOKEN, kind: 'tokenization-key' };
      }
      if (missing.length) return { ok: false, missing };
      const gateway = new braintree.BraintreeGateway({
        environment: (env.BRAINTREE_ENVIRONMENT || 'sandbox') === 'production'
          ? braintree.Environment.Production : braintree.Environment.Sandbox,
        merchantId: env.BRAINTREE_MERCHANT_ID,
        publicKey: env.BRAINTREE_PUBLIC_KEY,
        privateKey: env.BRAINTREE_PRIVATE_KEY,
      });
      const res = await gateway.clientToken.generate({});
      if (!res?.clientToken) throw new Error('Braintree client token nahi bana');
      return { ok: true, clientToken: res.clientToken, kind: 'client-token' };
    },
    verifyWebhook() {
      // PayPal webhook verification needs PAYPAL_WEBHOOK_ID + the
      // verify-webhook-signature API call. Not faked.
      return { ok: false, error: 'paypal-webhook-verification-setup-baki', missing: missingEnv(env, ['PAYPAL_WEBHOOK_ID']) };
    },
  };
}
