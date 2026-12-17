// PayU India adapter (Phase 4).
//
// Real part: the documented PayU request hash
//   sha512(key|txnid|amount|productinfo|firstname|email|udf1|udf2|udf3|
//          udf4|udf5||||||SALT)
// and reverse (response) hash verification. createCheckout returns the
// signed form fields the browser posts to PayU — no charge happens here.
// Setup needed: PayU merchant account, PAYU_MERCHANT_KEY,
// PAYU_MERCHANT_SALT (server-only), PAYU_BASE_URL
// (https://test.payu.in/_payment sandbox / https://secure.payu.in/_payment live).

import { createHash } from 'node:crypto';
import { missingEnv } from '../appwrite.js';

export const payuEnvNames = ['PAYU_MERCHANT_KEY', 'PAYU_MERCHANT_SALT'];

export function payuRequestHash({ key, txnid, amount, productinfo, firstname, email, salt }) {
  const seq = [key, txnid, amount, productinfo, firstname, email,
    '', '', '', '', '', '', '', '', '', '', salt].join('|');
  return createHash('sha512').update(seq).digest('hex');
}

// PayU response (reverse) hash:
// sha512(SALT|status|||||||||||email|firstname|productinfo|amount|txnid|key)
export function payuResponseHash({ salt, status, email, firstname, productinfo, amount, txnid, key }) {
  const seq = [salt, status, '', '', '', '', '', '', '', '', '', '',
    email, firstname, productinfo, amount, txnid, key].join('|');
  return createHash('sha512').update(seq).digest('hex');
}

export function createPayuAdapter({ env = process.env } = {}) {
  return {
    id: 'payu',
    name: 'PayU India',
    envNames: payuEnvNames,
    missing: () => missingEnv(env, payuEnvNames),
    async createCheckout({ plan, user, amountInr, txnid }) {
      const amount = Number(amountInr).toFixed(2);
      const firstname = (user.name || 'TriNetra User').slice(0, 60);
      const productinfo = plan.id;
      const hash = payuRequestHash({
        key: env.PAYU_MERCHANT_KEY, txnid, amount, productinfo,
        firstname, email: user.email, salt: env.PAYU_MERCHANT_SALT,
      });
      return {
        gateway: 'payu',
        status: 'form-ready',
        action: env.PAYU_BASE_URL || 'https://test.payu.in/_payment',
        method: 'POST',
        fields: {
          key: env.PAYU_MERCHANT_KEY, txnid, amount, productinfo,
          firstname, email: user.email, hash,
          surl: env.PAYU_SUCCESS_URL || '', furl: env.PAYU_FAILURE_URL || '',
        },
        note: 'Browser ye form PayU ko bhejega. Yahan koi charge nahi hua hai.',
      };
    },
    verifyWebhook(body = {}) {
      if (!env.PAYU_MERCHANT_SALT || !body.hash) return { ok: false, error: 'missing-salt-or-hash' };
      const expected = payuResponseHash({
        salt: env.PAYU_MERCHANT_SALT, status: body.status, email: body.email,
        firstname: body.firstname, productinfo: body.productinfo,
        amount: body.amount, txnid: body.txnid, key: env.PAYU_MERCHANT_KEY,
      });
      return { ok: expected === String(body.hash).toLowerCase(), txnid: body.txnid, status: body.status };
    },
  };
}
