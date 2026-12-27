// Sentry crash/error reporting — SENTRY_DSN naam pehle se hai, naya naam nahi.
// Firebase Crashlytics nahi hai; Cloudflare+Appwrite ke sath chalta hai.
// DSN na ho ya galat ho to sab no-op hai, app kabhi rukta nahi.
// Halka envelope client hai, koi bhaari SDK dependency nahi.

export function parseSentryDsn(dsn) {
  if (!dsn || typeof dsn !== 'string') return null;
  try {
    const url = new URL(dsn.trim());
    const projectId = url.pathname.replace(/\//g, '');
    if (!url.username || !projectId) return null;
    return {
      publicKey: url.username,
      projectId,
      envelopeUrl: `${url.protocol}//${url.host}/api/${projectId}/envelope/`,
    };
  } catch {
    return null;
  }
}

export function createSentry({ env = process.env, fetchImpl = globalThis.fetch, platform = 'node' } = {}) {
  const parsed = parseSentryDsn(env.SENTRY_DSN);
  const enabled = Boolean(parsed && typeof fetchImpl === 'function');

  async function captureException(error, context = {}) {
    if (!enabled) return { sent: false, reason: 'sentry-not-configured' };
    try {
      const eventId = [...crypto.getRandomValues(new Uint8Array(16))]
        .map((b) => b.toString(16).padStart(2, '0')).join('');
      const err = error instanceof Error ? error : new Error(String(error));
      const event = {
        event_id: eventId,
        timestamp: new Date().toISOString(),
        platform: platform === 'node' ? 'node' : 'javascript',
        level: 'error',
        logger: 'trinetra',
        exception: {
          values: [{
            type: err.name || 'Error',
            value: String(err.message || err).slice(0, 1000),
            stacktrace: err.stack ? { frames: [{ filename: 'trinetra', function: String(err.stack).slice(0, 2000) }] } : undefined,
          }],
        },
        tags: { app: 'trinetra', runtime: platform, ...(context.tags || {}) },
        extra: context.extra || {},
      };
      const envelope = [
        JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString(), dsn: env.SENTRY_DSN }),
        JSON.stringify({ type: 'event', content_type: 'application/json' }),
        JSON.stringify(event),
      ].join('\n');
      const res = await fetchImpl(parsed.envelopeUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/x-sentry-envelope',
          'x-sentry-auth': `Sentry sentry_version=7, sentry_client=trinetra/1.0, sentry_key=${parsed.publicKey}`,
        },
        body: envelope,
      });
      return { sent: Boolean(res && (res.ok || res.status < 300)), status: res?.status };
    } catch {
      return { sent: false, reason: 'sentry-send-failed' };
    }
  }

  return { enabled, captureException };
}
