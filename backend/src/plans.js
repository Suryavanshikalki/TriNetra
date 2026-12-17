// TriNetra plans — prices exactly as written in the Master Blueprint.
// Amounts are in INR (₹). Owner never pays (see owner.js).

export const PLANS = [
  { id: 'advanced-edit', name: 'Advanced Edit', priceInr: 199, period: 'one-time', category: 'media' },
  { id: 'unlimited-media', name: 'Unlimited Upload/Download', priceInr: 399, period: 'one-time', category: 'media',
    note: 'Without this: photo/PDF up to 3 MB, video up to 50 MB.' },
  { id: 'free-boost', name: 'Free Boost', priceInr: 0, period: 'free', category: 'boost',
    revenueShare: { trinetraPercent: 70, userPercent: 30 } },
  { id: 'paid-boost-day', name: 'Paid Boost (daily)', priceInr: 349, period: 'day', category: 'boost',
    revenueShare: { trinetraPercent: 25, userPercent: 75 } },
  { id: 'paid-boost-month', name: 'Paid Boost (monthly)', priceInr: 10000, period: 'month', category: 'boost',
    revenueShare: { trinetraPercent: 25, userPercent: 75 } },
  { id: 'paid-boost-monetize-day', name: 'Paid Boost + Monetization (daily)', priceInr: 799, period: 'day', category: 'boost',
    revenueShare: { trinetraPercent: 0, userPercent: 100 } },
  { id: 'paid-boost-monetize-month', name: 'Paid Boost + Monetization (monthly)', priceInr: 20000, period: 'month', category: 'boost',
    revenueShare: { trinetraPercent: 0, userPercent: 100 } },
  { id: 'pro-auto-boost', name: 'Pro Auto-Boost', priceInr: 28000, period: 'month', category: 'boost',
    revenueShare: { trinetraPercent: 30, userPercent: 70 } },
  { id: 'ai-chatbot', name: 'AI Mode A: Chatbot (paid)', priceInr: 2499, period: 'month', category: 'ai',
    note: 'Free lifetime basic + 8 free premium messages/day also exist.' },
  { id: 'ai-agentic', name: 'AI Mode B: Agentic AI', priceInr: 2999, period: 'month', category: 'ai', credits: 300,
    note: '300 credits one-time per month, not daily. First login: 20 free credits once.' },
  { id: 'ai-agentic-own-key', name: 'AI Mode B with own API keys', priceInr: 299, period: 'month', category: 'ai' },
  { id: 'ai-api-key-yearly', name: 'AI API-key connection (yearly)', priceInr: 299, period: 'year', category: 'ai',
    note: 'Key usage cost is charged by the key provider separately.' },
  { id: 'ai-super-agentic', name: 'AI Mode C: Super Agentic AI', priceInr: 9999, period: 'month', category: 'ai', credits: 900,
    note: '900 credits one-time per month, not daily.' },
  { id: 'ai-os-creation', name: 'OS Creation Tier', priceInr: 79999, period: 'month', category: 'ai', credits: 5000,
    note: '5000 premium credits one-time, not daily.' },
  { id: 'auto-escalation', name: 'Auto-Escalation (complaint system)', priceInr: 39999, period: 'month', category: 'justice' },
];

export function findPlan(id) {
  return PLANS.find((p) => p.id === id) ?? null;
}
