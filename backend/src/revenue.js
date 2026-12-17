// Revenue split (Master Blueprint, Phase 4) — pure logic, unit-tested.
//   Free Boost                 70% TriNetra / 30% user
//   Paid Boost                 25% TriNetra / 75% user
//   Paid Boost + Monetization   0% TriNetra / 100% user
//   Pro Auto-Boost             30% TriNetra / 70% user
// Shares come from plans.js revenueShare; amounts rounded to paise and
// the user share absorbs the rounding remainder so total stays exact.

import { findPlan } from './plans.js';

export function splitRevenue(planId, amountInr) {
  const plan = findPlan(planId);
  if (!plan) return { ok: false, error: 'unknown-plan' };
  const amount = Number(amountInr);
  if (!Number.isFinite(amount) || amount < 0) return { ok: false, error: 'invalid-amount' };
  const share = plan.revenueShare;
  if (!share) {
    // Non-boost plan (AI, media, escalation): full amount is TriNetra's.
    return {
      ok: true, planId, amountInr: round2(amount),
      trinetraInr: round2(amount), userInr: 0,
      trinetraPercent: 100, userPercent: 0,
    };
  }
  const trinetraInr = round2((amount * share.trinetraPercent) / 100);
  const userInr = round2(amount - trinetraInr);
  return {
    ok: true, planId, amountInr: round2(amount),
    trinetraInr, userInr,
    trinetraPercent: share.trinetraPercent, userPercent: share.userPercent,
  };
}

export function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

// Wallet balance from transaction documents. Credits add, debits and
// completed payouts subtract; pending payout requests hold the amount.
export function walletBalance(transactions = []) {
  let balance = 0;
  let held = 0;
  for (const tx of transactions) {
    const amount = Number(tx.amountInr) || 0;
    if (tx.kind === 'credit' && tx.status === 'completed') balance += amount;
    else if (tx.kind === 'debit' && tx.status === 'completed') balance -= amount;
    else if (tx.kind === 'payout' && tx.status === 'completed') balance -= amount;
    else if (tx.kind === 'payout' && tx.status === 'pending') held += amount;
  }
  return { balanceInr: round2(balance), heldInr: round2(held), availableInr: round2(balance - held) };
}
