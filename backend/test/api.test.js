import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { handler } from '../src/app.js';
import { PLANS, findPlan } from '../src/plans.js';
import { isOwner, priceForUser, OWNER_EMAIL } from '../src/owner.js';

let server;
let base;

before(async () => {
  server = createServer(handler);
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test('health endpoint is real and reports architecture', async () => {
  const res = await fetch(`${base}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.architecture.aws, 'removed');
  assert.equal(body.architecture.firebase, 'domain only');
});

test('plans endpoint returns blueprint prices', async () => {
  const res = await fetch(`${base}/api/plans`);
  const body = await res.json();
  assert.equal(body.currency, 'INR');
  assert.equal(body.plans.length, PLANS.length);
  assert.equal(findPlan('ai-chatbot').priceInr, 2499);
  assert.equal(findPlan('ai-agentic').credits, 300);
  assert.equal(findPlan('ai-super-agentic').priceInr, 9999);
  assert.equal(findPlan('ai-os-creation').priceInr, 79999);
  assert.equal(findPlan('paid-boost-day').priceInr, 349);
  assert.equal(findPlan('auto-escalation').priceInr, 39999);
});

test('owner with verified Gmail pays nothing for any plan', () => {
  const owner = { email: OWNER_EMAIL, emailVerified: true };
  assert.equal(isOwner(owner), true);
  for (const plan of PLANS) assert.equal(priceForUser(plan, owner), 0);
});

test('typing owner email without verification is NOT owner', () => {
  assert.equal(isOwner({ email: OWNER_EMAIL, emailVerified: false }), false);
  assert.equal(isOwner({ email: OWNER_EMAIL }), false);
  const plan = findPlan('ai-chatbot');
  assert.equal(priceForUser(plan, { email: OWNER_EMAIL, emailVerified: false }), 2499);
});

test('other users pay the plan price', () => {
  const user = { email: 'someone@example.com', emailVerified: true };
  assert.equal(isOwner(user), false);
  assert.equal(priceForUser(findPlan('pro-auto-boost'), user), 28000);
});

test('entitlement endpoint: owner free, others payment-required', async () => {
  const post = (payload) => fetch(`${base}/api/entitlement`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  }).then((r) => r.json());

  const owner = await post({ planId: 'ai-super-agentic', email: OWNER_EMAIL, emailVerified: true });
  assert.deepEqual(
    { allowed: owner.allowed, reason: owner.reason, priceInr: owner.priceInr },
    { allowed: true, reason: 'owner-free', priceInr: 0 },
  );

  const other = await post({ planId: 'ai-super-agentic', email: 'a@b.com', emailVerified: true });
  assert.equal(other.allowed, false);
  assert.equal(other.reason, 'payment-required');
  assert.equal(other.priceInr, 9999);

  const subscribed = await post({
    planId: 'ai-super-agentic', email: 'a@b.com', emailVerified: true, hasActiveSubscription: true,
  });
  assert.equal(subscribed.allowed, true);

  const free = await post({ planId: 'free-boost', email: 'a@b.com', emailVerified: true });
  assert.equal(free.allowed, true);
  assert.equal(free.priceInr, 0);
});

test('unknown plan and unknown route return 404', async () => {
  const res = await fetch(`${base}/api/entitlement`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ planId: 'nope' }),
  });
  assert.equal(res.status, 404);
  const res2 = await fetch(`${base}/nope`);
  assert.equal(res2.status, 404);
});
