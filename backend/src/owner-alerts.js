// Malik alert system: recharge/credit khatm hone se pehle suchna,
// hacker hamla pehle block, button/option kharab hone ki suchna,
// aur koi bhi dikkat malik ko pehle. Aam user ko ye suchna nahi
// jati — sirf verified malik (owner.js) dekh sakta hai.
// Maujuda naam hi use hote hain, naya env naam nahi, paisa nahi.
// Sach: provider khud credit balance na de to "kitna bacha" pata
// nahi chal sakta; tab status 'unknown' rahega, jhootha number nahi.

export const QUOTA_KEYS = [
  'GEMINI_API_KEY', 'OPENAI_API_KEY', 'META_API_KEY', 'DEEPSEEK_API_KEY',
  'MANUS_API_KEY', 'EMERGENT_API_KEY', 'GROQ_API_KEY',
  'AGORA_APP_CERTIFICATE', 'APPWRITE_API_KEY', 'CLOUDFLARE_API_TOKEN',
];

const HOST_TO_KEY = [
  [/generativelanguage\.googleapis\.com/, 'GEMINI_API_KEY'],
  [/api\.openai\.com/, 'OPENAI_API_KEY'],
  [/api\.groq\.com/, 'GROQ_API_KEY'],
  [/deepseek\.com/, 'DEEPSEEK_API_KEY'],
  [/manus\.im|manus\.ai/, 'MANUS_API_KEY'],
  [/emergent\.sh/, 'EMERGENT_API_KEY'],
  [/graph\.facebook\.com|meta\.com/, 'META_API_KEY'],
  [/agora\.io/, 'AGORA_APP_CERTIFICATE'],
  [/appwrite\.io/, 'APPWRITE_API_KEY'],
  [/cloudflare\.com/, 'CLOUDFLARE_API_TOKEN'],
];

export function keyForUrl(url) {
  const s = String(url || '');
  for (const [re, key] of HOST_TO_KEY) if (re.test(s)) return key;
  return null;
}

const ATTACK_PATTERNS = [
  /\.\.\//, /%2e%2e/i, /<script/i, /union\s+select/i, /;\s*drop\s+table/i,
  /\/\.env\b/, /wp-admin/i, /\/etc\/passwd/, /\$\{.*\}/, /onerror\s*=/i,
];

export function createOwnerAlerts({ env = process.env, sentry = null, now = () => Date.now() } = {}) {
  const alerts = [];
  const quota = new Map(); // key -> {remaining, limit, unit, expiresAt, status, updatedAt}
  const ipHits = new Map(); // ip -> {count, windowStart, blockedUntil, strikes}
  let seq = 0;

  function addAlert({ kind, severity = 'warning', title, detail = '', dedupeKey }) {
    const key = dedupeKey || `${kind}:${title}`;
    const existing = alerts.find((a) => a.dedupeKey === key && !a.acknowledged
      && now() - a.createdAtMs < 3600_000);
    if (existing) {
      existing.count += 1;
      existing.lastAt = new Date(now()).toISOString();
      return existing;
    }
    const alert = {
      id: `oa-${++seq}`, kind, severity, title,
      detail: String(detail).slice(0, 1000), dedupeKey: key,
      count: 1, acknowledged: false, visibility: 'owner-only',
      createdAt: new Date(now()).toISOString(), createdAtMs: now(),
      lastAt: new Date(now()).toISOString(),
    };
    alerts.unshift(alert);
    if (alerts.length > 500) alerts.length = 500;
    if (sentry && (severity === 'critical' || severity === 'high')) {
      sentry.captureException(new Error(`[TriNetra malik alert] ${title}`),
        { tags: { kind, severity }, extra: { detail: alert.detail } }).catch(() => {});
    }
    return alert;
  }

  // ---- Recharge / credit ----
  function quotaStatus(entry) {
    if (!entry) return 'unknown';
    if (entry.expiresAt && new Date(entry.expiresAt).getTime() - now() < 7 * 86400_000
      && new Date(entry.expiresAt).getTime() > now()) return 'expiring-soon';
    if (entry.remaining == null) return entry.status || 'unknown';
    if (entry.remaining <= 0) return 'exhausted';
    if (entry.limit > 0) {
      const pct = entry.remaining / entry.limit;
      if (pct <= 0.1) return 'critical-low';
      if (pct <= 0.2) return 'low';
    }
    return 'ok';
  }

  function recordQuota(key, { remaining = null, limit = null, unit = 'credit', expiresAt = null, status = null } = {}) {
    if (!QUOTA_KEYS.includes(key)) return null;
    const prev = quota.get(key) || {};
    const entry = {
      key,
      remaining: remaining == null ? (prev.remaining ?? null) : Number(remaining),
      limit: limit == null ? (prev.limit ?? null) : Number(limit),
      unit, expiresAt: expiresAt || prev.expiresAt || null,
      status, updatedAt: new Date(now()).toISOString(),
    };
    entry.status = quotaStatus(entry);
    quota.set(key, entry);
    if (['low', 'critical-low', 'exhausted', 'expiring-soon'].includes(entry.status)) {
      addAlert({
        kind: 'quota',
        severity: entry.status === 'exhausted' || entry.status === 'critical-low' ? 'critical' : 'high',
        title: entry.status === 'exhausted'
          ? `${key} ka recharge/credit khatm ho gaya`
          : entry.status === 'expiring-soon'
            ? `${key} ka recharge jald khatm hoga (${entry.expiresAt})`
            : `${key} ka recharge khatm hone wala hai`,
        detail: entry.remaining == null
          ? 'Provider ne bacha hua balance nahi diya.'
          : `Bacha hai: ${entry.remaining}${entry.limit ? ` / ${entry.limit}` : ''} ${unit}. Recharge dekh lo.`,
        dedupeKey: `quota:${key}:${entry.status}`,
      });
    }
    return entry;
  }

  // Provider ke asli jawab se quota padhna: 402/429 = khatm/limit,
  // rate-limit headers = kitna bacha.
  function recordProviderResult(url, res) {
    const key = keyForUrl(url);
    if (!key || !res) return null;
    const header = (n) => {
      try { return res.headers?.get ? res.headers.get(n) : res.headers?.[n]; } catch { return null; }
    };
    const remaining = header('x-ratelimit-remaining-requests') ?? header('x-ratelimit-remaining');
    const limit = header('x-ratelimit-limit-requests') ?? header('x-ratelimit-limit');
    if (res.status === 402 || res.status === 429) {
      return recordQuota(key, { remaining: 0, limit: limit == null ? null : Number(limit), status: 'exhausted' });
    }
    if (remaining != null && Number.isFinite(Number(remaining))) {
      return recordQuota(key, {
        remaining: Number(remaining),
        limit: limit == null ? null : Number(limit),
      });
    }
    if (res.status === 401 || res.status === 403) {
      addAlert({
        kind: 'key-rejected', severity: 'high',
        title: `${key} provider ne mana kar diya (${res.status})`,
        detail: 'Kunji band, galat ya recharge khatm ho sakta hai. Provider par jaanch lo.',
        dedupeKey: `key-rejected:${key}:${res.status}`,
      });
    }
    return null;
  }

  function quotaReport() {
    return QUOTA_KEYS.map((key) => {
      const entry = quota.get(key);
      return {
        key,
        configured: Boolean(env[key] && String(env[key]).trim()),
        remaining: entry?.remaining ?? null,
        limit: entry?.limit ?? null,
        unit: entry?.unit ?? null,
        expiresAt: entry?.expiresAt ?? null,
        status: entry ? entry.status : (env[key] ? 'unknown' : 'not-configured'),
        updatedAt: entry?.updatedAt ?? null,
        note: entry ? undefined
          : 'Provider ne abhi balance nahi diya — pehle asli istemal ya malik ke darj karne par pata chalega.',
      };
    });
  }

  // ---- Hacker hamla pehle block ----
  function guardRequest({ ip = 'unknown', url = '', method = 'GET' } = {}) {
    const t = now();
    let rec = ipHits.get(ip);
    if (!rec || t - rec.windowStart > 60_000) {
      rec = { count: 0, windowStart: t, blockedUntil: rec?.blockedUntil || 0, strikes: rec?.strikes || 0 };
      ipHits.set(ip, rec);
    }
    if (rec.blockedUntil > t) {
      return { blocked: true, status: 403, reason: 'ip-temporarily-blocked' };
    }
    rec.count += 1;
    const decoded = (() => { try { return decodeURIComponent(url); } catch { return url; } })();
    const attack = ATTACK_PATTERNS.some((re) => re.test(decoded));
    if (attack) {
      rec.strikes += 1;
      rec.blockedUntil = t + Math.min(3600_000, 60_000 * 2 ** rec.strikes);
      addAlert({
        kind: 'security', severity: 'critical',
        title: 'Hacker hamla pehle block kar diya',
        detail: `IP ${ip}, ${method} ${String(url).slice(0, 200)} — hamla wala pattern mila, IP kuchh der ke liye band.`,
        dedupeKey: `security:attack:${ip}`,
      });
      return { blocked: true, status: 403, reason: 'attack-pattern-blocked' };
    }
    if (rec.count > 300) { // ek minute me 300 se zyada = flood
      rec.strikes += 1;
      rec.blockedUntil = t + 300_000;
      addAlert({
        kind: 'security', severity: 'high',
        title: 'Bahut zyada request wala IP block kar diya',
        detail: `IP ${ip} ne ek minute me ${rec.count} request bheje. Kuchh der ke liye band.`,
        dedupeKey: `security:flood:${ip}`,
      });
      return { blocked: true, status: 429, reason: 'rate-limit-blocked' };
    }
    return { blocked: false };
  }

  function recordAuthFailure(ip = 'unknown') {
    const t = now();
    let rec = ipHits.get(ip);
    if (!rec) { rec = { count: 0, windowStart: t, blockedUntil: 0, strikes: 0, authFails: 0 }; ipHits.set(ip, rec); }
    rec.authFails = (rec.authFails || 0) + 1;
    if (rec.authFails >= 10) {
      rec.blockedUntil = t + 900_000;
      rec.authFails = 0;
      addAlert({
        kind: 'security', severity: 'high',
        title: 'Baar-baar galat login wala IP block kar diya',
        detail: `IP ${ip} se 10 baar galat login hua. 15 minute ke liye band.`,
        dedupeKey: `security:auth:${ip}`,
      });
      return { blocked: true };
    }
    return { blocked: false, authFails: rec.authFails };
  }

  // ---- Button/option kharab + koi bhi dikkat ----
  function recordClientError({ button = '', path = '', message = '', userId = null } = {}) {
    return addAlert({
      kind: 'button-error', severity: 'high',
      title: button ? `"${String(button).slice(0, 80)}" button/option kaam nahi kar raha` : 'App me ek dikkat aayi',
      detail: `${String(path).slice(0, 200)} ${String(message).slice(0, 500)}${userId ? ` (user ${userId})` : ''}`,
      dedupeKey: `button:${String(button).slice(0, 80)}:${String(path).slice(0, 100)}:${String(message).slice(0, 100)}`,
    });
  }

  function recordProblem(title, detail = '', severity = 'warning') {
    return addAlert({ kind: 'problem', severity, title: String(title).slice(0, 200), detail });
  }

  // ---- Sehat jaanch: kya band hai pehle pata chale ----
  function healthReport(extra = {}) {
    const missing = QUOTA_KEYS.filter((k) => !env[k] || !String(env[k]).trim());
    for (const key of missing) {
      addAlert({
        kind: 'config', severity: 'warning',
        title: `${key} lagi nahi hai`,
        detail: 'Ye kunji server me nahi hai, isse chalne wala kaam band rahega.',
        dedupeKey: `config:missing:${key}`,
      });
    }
    return { missingKeys: missing, quota: quotaReport(), ...extra };
  }

  return {
    addAlert, recordQuota, recordProviderResult, quotaReport,
    guardRequest, recordAuthFailure, recordClientError, recordProblem,
    healthReport,
    list: ({ unacknowledgedOnly = false } = {}) => alerts
      .filter((a) => !unacknowledgedOnly || !a.acknowledged)
      .map(({ createdAtMs, dedupeKey, ...rest }) => rest),
    acknowledge(id) {
      const a = alerts.find((x) => x.id === id);
      if (a) a.acknowledged = true;
      return a || null;
    },
    unreadCount: () => alerts.filter((a) => !a.acknowledged).length,
  };
}
