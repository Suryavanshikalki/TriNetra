// Owner rule (Master Blueprint): the owner logs in with his Gmail and
// everything is free for him; everyone else pays the plan price.
//
// SECURITY: `email` must come from a VERIFIED identity provider token
// (e.g. Google sign-in via Appwrite, email_verified === true), never from
// a value the client merely typed. Typing the owner's address must not
// make anyone the owner. Phase 1 receives { email, emailVerified } from
// the caller; wiring the real Google/Appwrite token verification is
// Phase 2 (see docs/ROADMAP.md).

export const OWNER_EMAIL = (process.env.OWNER_EMAIL || 'suryabhai19966@gmail.com')
  .trim()
  .toLowerCase();

export function isOwner({ email, emailVerified } = {}) {
  if (emailVerified !== true) return false;
  if (typeof email !== 'string') return false;
  return email.trim().toLowerCase() === OWNER_EMAIL;
}

// What a user pays for a plan. Owner: ₹0 for everything, forever.
export function priceForUser(plan, user) {
  if (!plan) return null;
  if (isOwner(user)) return 0;
  return plan.priceInr;
}

export function entitlement(plan, user, { hasActiveSubscription = false } = {}) {
  if (!plan) return { allowed: false, reason: 'unknown-plan', priceInr: null };
  if (isOwner(user)) {
    return { allowed: true, reason: 'owner-free', priceInr: 0, planId: plan.id };
  }
  if (plan.priceInr === 0) {
    return { allowed: true, reason: 'free-plan', priceInr: 0, planId: plan.id };
  }
  if (hasActiveSubscription) {
    return { allowed: true, reason: 'subscription-active', priceInr: plan.priceInr, planId: plan.id };
  }
  return { allowed: false, reason: 'payment-required', priceInr: plan.priceInr, planId: plan.id };
}
