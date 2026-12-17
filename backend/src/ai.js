// AI modes (Master Blueprint, Phase 4).
//
// Modes: chatbot (A), agentic (B), super (C), os (OS Creation Tier).
// Credits exactly as blueprint:
//   chatbot: free lifetime basic, 8 free premium messages/day,
//            paid ₹2,499/month unlimited while subscription active
//   agentic: 20 free credits once on first login, then ₹2,999/month
//            for 300 credits (one-time per month, not daily)
//   super:   ₹9,999/month, 900 credits one-time
//   os:      ₹79,999/month, 5,000 credits one-time
//   owner:   free, unlimited, forever
//
// Provider routing is server-side only; keys never reach the client.
// No provider configured = clear 503, NEVER a fake AI answer.

import { isOwner } from './owner.js';
import { missingEnv } from './appwrite.js';

export const AI_MODES = {
  chatbot: { planId: 'ai-chatbot', freePerDay: 8, creditCost: 0 },
  agentic: { planId: 'ai-agentic', freeOnceCredits: 20, packCredits: 300, creditCost: 1 },
  super: { planId: 'ai-super-agentic', packCredits: 900, creditCost: 1 },
  os: { planId: 'ai-os-creation', packCredits: 5000, creditCost: 1 },
};

// Provider order per mode. User does not choose (blueprint: 6 AI
// pichhe rahenge, khud switch honge). First configured provider wins.
export const AI_PROVIDERS = [
  { id: 'gemini', envNames: ['GEMINI_API_KEY'], kind: 'gemini' },
  { id: 'openai', envNames: ['OPENAI_API_KEY'], kind: 'openai-compatible',
    baseUrl: 'https://api.openai.com/v1', modelEnv: 'OPENAI_MODEL', defaultModel: 'gpt-4o-mini' },
  { id: 'deepseek', envNames: ['DEEPSEEK_API_KEY'], kind: 'openai-compatible',
    baseUrl: 'https://api.deepseek.com/v1', modelEnv: 'DEEPSEEK_MODEL', defaultModel: 'deepseek-chat' },
  { id: 'groq', envNames: ['GROQ_API_KEY'], kind: 'openai-compatible',
    baseUrl: 'https://api.groq.com/openai/v1', modelEnv: 'GROQ_MODEL', defaultModel: 'llama-3.3-70b-versatile' },
  // Meta / Manus / Emergent have no single public chat endpoint we can
  // hard-code honestly — base URL env se aayega, warna not configured.
  { id: 'meta', envNames: ['META_API_KEY', 'META_AI_BASE_URL'], kind: 'openai-compatible',
    baseUrlEnv: 'META_AI_BASE_URL', modelEnv: 'META_AI_MODEL', defaultModel: 'meta-ai' },
  { id: 'manus', envNames: ['MANUS_API_KEY', 'MANUS_BASE_URL'], kind: 'openai-compatible',
    baseUrlEnv: 'MANUS_BASE_URL', modelEnv: 'MANUS_MODEL', defaultModel: 'manus' },
  { id: 'emergent', envNames: ['EMERGENT_API_KEY', 'EMERGENT_BASE_URL'], kind: 'openai-compatible',
    baseUrlEnv: 'EMERGENT_BASE_URL', modelEnv: 'EMERGENT_MODEL', defaultModel: 'emergent' },
];

export function configuredProviders(env) {
  return AI_PROVIDERS.filter((p) => missingEnv(env, p.envNames).length === 0);
}

export function todayKey(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

// Pure access decision. usage = { chatbotDate, chatbotCount,
// agenticFreeUsed, creditsBalance } from the aiUsage document.
export function evaluateAiAccess({ mode, user, usage = {}, hasSubscription = false, now = new Date() }) {
  const cfg = AI_MODES[mode];
  if (!cfg) return { allowed: false, reason: 'unknown-mode' };
  if (isOwner(user)) return { allowed: true, reason: 'owner-free', cost: 0, planId: cfg.planId };
  if (mode === 'chatbot') {
    if (hasSubscription) return { allowed: true, reason: 'subscription-active', cost: 0, planId: cfg.planId };
    const count = usage.chatbotDate === todayKey(now) ? (usage.chatbotCount || 0) : 0;
    if (count < cfg.freePerDay) {
      return { allowed: true, reason: 'free-premium-daily', cost: 0, planId: cfg.planId,
        remainingToday: cfg.freePerDay - count };
    }
    return { allowed: false, reason: 'payment-required', planId: cfg.planId, priceInr: 2499 };
  }
  // Credit modes. Balance mode-wise alag hai (agentic ke free credits
  // super/os me nahi chalenge — blueprint me har pack alag hai).
  let balance = Number(usage.creditsByMode?.[mode] ?? (mode === 'agentic' ? usage.creditsBalance : 0)) || 0;
  let freeGrant = 0;
  if (mode === 'agentic' && !usage.agenticFreeUsed && balance === 0) {
    freeGrant = cfg.freeOnceCredits;
    balance += freeGrant;
  }
  if (balance >= cfg.creditCost) {
    return { allowed: true, reason: freeGrant ? 'free-credits-once' : 'credits',
      cost: cfg.creditCost, planId: cfg.planId, balanceAfter: balance - cfg.creditCost, freeGrant };
  }
  const prices = { agentic: 2999, super: 9999, os: 79999 };
  return { allowed: false, reason: 'payment-required', planId: cfg.planId,
    priceInr: prices[mode], packCredits: cfg.packCredits };
}

// Apply a successful AI call to usage (pure; caller persists).
export function applyAiUsage(usage = {}, access, mode, now = new Date()) {
  const next = { ...usage };
  if (access.reason === 'owner-free' || access.reason === 'subscription-active') return next;
  if (mode === 'chatbot') {
    const today = todayKey(now);
    next.chatbotCount = next.chatbotDate === today ? (next.chatbotCount || 0) + 1 : 1;
    next.chatbotDate = today;
    return next;
  }
  next.creditsByMode = { ...(next.creditsByMode || {}) };
  let balance = Number(next.creditsByMode[mode] ?? (mode === 'agentic' ? next.creditsBalance : 0)) || 0;
  if (access.freeGrant) {
    next.agenticFreeUsed = true;
    balance += access.freeGrant;
  }
  balance -= (access.cost || 0);
  next.creditsByMode[mode] = balance;
  next.creditsBalance = next.creditsByMode.agentic ?? next.creditsBalance ?? 0;
  return next;
}

export async function callProvider(provider, { env, fetchImpl, message, mode }) {
  const system = `You are TriNetra AI mode "${mode}". Answer helpfully in the user's language.`;
  if (provider.kind === 'gemini') {
    const model = env.GEMINI_MODEL || 'gemini-1.5-flash';
    const res = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ parts: [{ text: message }] }],
        }),
      },
    );
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(`Gemini failed (${res.status})`);
    const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') ?? '';
    if (!text) throw new Error('Gemini returned empty answer');
    return { provider: provider.id, text };
  }
  const base = (provider.baseUrlEnv ? env[provider.baseUrlEnv] : provider.baseUrl).replace(/\/+$/, '');
  const key = env[provider.envNames[0]];
  const res = await fetchImpl(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: env[provider.modelEnv] || provider.defaultModel,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: message },
      ],
    }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${provider.id} failed (${res.status})`);
  const text = data?.choices?.[0]?.message?.content ?? '';
  if (!text) throw new Error(`${provider.id} returned empty answer`);
  return { provider: provider.id, text };
}
