// Phase 4 services: calls token structure, ads config, translation,
// disaster alerts. Honest rules everywhere: config missing = clear 503
// with missing NAMES, no fake token / fake translation / fake alert.

import { createHmac } from 'node:crypto';
import { missingEnv } from './appwrite.js';

// ---- Calls (ZEGOCLOUD + Render realtime) ------------------------------
// ZEGOCLOUD_APP_SIGN is server-only. NOTE: the token below is an
// HMAC-signed structure for our own realtime layer; Zego's official
// token04 format must be generated with Zego's server SDK — TODO setup
// before real calls. We do not claim this token opens a Zego room.
export const ZEGO_ENV = ['ZEGOCLOUD_APP_ID', 'ZEGOCLOUD_APP_SIGN'];

export function createCallToken({ env, userId, roomId, ttlSeconds = 3600, now = Date.now() }) {
  const missing = missingEnv(env, ZEGO_ENV);
  if (missing.length) return { ok: false, missing };
  const expiresAt = Math.floor(now / 1000) + ttlSeconds;
  const payload = `${env.ZEGOCLOUD_APP_ID}.${userId}.${roomId}.${expiresAt}`;
  const signature = createHmac('sha256', env.ZEGOCLOUD_APP_SIGN).update(payload).digest('hex');
  return {
    ok: true,
    appId: env.ZEGOCLOUD_APP_ID,
    roomId,
    userId,
    expiresAt,
    token: `${Buffer.from(payload).toString('base64url')}.${signature}`,
    realtimeUrl: env.RENDER_REALTIME_URL || null,
    note: 'Zego token04 SDK setup baki hai — ye token hamari realtime parat ke liye hai, Zego room khulne ka daava nahi hai.',
  };
}

// ---- Ads config (AppLovin + AdMob + Meta Ads) -------------------------
// Only client-safe IDs leave the server. No secret is ever returned.
export function adsConfig(env = process.env) {
  const pick = (name) => (env[name] && String(env[name]).trim() ? env[name] : null);
  const config = {
    applovin: { sdkKey: pick('APPLOVIN_SDK_KEY') },
    admob: {
      appIdAndroid: pick('ADMOB_APP_ID_ANDROID'),
      appIdIos: pick('ADMOB_APP_ID_IOS'),
      bannerAndroid: pick('ADMOB_BANNER_ANDROID'),
      bannerIos: pick('ADMOB_BANNER_IOS'),
      interstitialAndroid: pick('ADMOB_INTERSTITIAL_ANDROID'),
      interstitialIos: pick('ADMOB_INTERSTITIAL_IOS'),
      rewardedAndroid: pick('ADMOB_REWARDED_ANDROID'),
      rewardedIos: pick('ADMOB_REWARDED_IOS'),
    },
    metaAds: { appId: pick('META_ADS_APP_ID'), placementId: pick('META_ADS_PLACEMENT_ID') },
  };
  config.configured = {
    applovin: Boolean(config.applovin.sdkKey),
    admob: Boolean(config.admob.appIdAndroid || config.admob.appIdIos),
    metaAds: Boolean(config.metaAds.appId),
  };
  return config;
}

// ---- Translation (Google Cloud Translation) ---------------------------
export const TRANSLATE_ENV = ['GOOGLE_CLOUD_TRANSLATION'];

export async function translateText({ env, fetchImpl, text, targetLanguage, sourceLanguage }) {
  const apiKey = env.GOOGLE_CLOUD_TRANSLATION_API_KEY || env.GOOGLE_CLOUD_TRANSLATION;
  if (!apiKey) return { ok: false, missing: TRANSLATE_ENV };
  const res = await fetchImpl('https://translation.googleapis.com/language/translate/v2', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      q: text,
      target: targetLanguage,
      ...(sourceLanguage ? { source: sourceLanguage } : {}),
      format: 'text',
    }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`Google Translation failed (${res.status})`);
  const t = data?.data?.translations?.[0];
  if (!t?.translatedText) throw new Error('Google Translation returned empty result');
  return {
    ok: true,
    translatedText: t.translatedText,
    detectedSourceLanguage: t.detectedSourceLanguage ?? sourceLanguage ?? null,
    targetLanguage,
  };
}

// ---- Disaster alerts ---------------------------------------------------
// Alerts come only from the alerts collection (owner/official source
// entries). No sample/fake alert is ever invented here. Blueprint:
// warning 1-2 days ahead where possible, for the user's location.
export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function filterAlerts(alerts = [], { lat, lng, radiusKm = 100, now = new Date() } = {}) {
  return alerts
    .map((a) => {
      const startsAt = a.startsAt ? new Date(a.startsAt) : null;
      const endsAt = a.endsAt ? new Date(a.endsAt) : null;
      const warningLeadDays = startsAt
        ? Math.round(((startsAt - now) / 86400000) * 10) / 10
        : null;
      const distanceKm = (Number.isFinite(lat) && Number.isFinite(lng) &&
        Number.isFinite(Number(a.lat)) && Number.isFinite(Number(a.lng)))
        ? Math.round(haversineKm(lat, lng, Number(a.lat), Number(a.lng)) * 10) / 10
        : null;
      return { ...a, warningLeadDays, distanceKm, _startsAt: startsAt, _endsAt: endsAt };
    })
    .filter((a) => a.status !== 'cancelled')
    .filter((a) => !a._endsAt || a._endsAt >= now)
    .filter((a) => a.distanceKm === null || a.distanceKm <= radiusKm)
    .sort((x, y) => (x.distanceKm ?? 1e9) - (y.distanceKm ?? 1e9))
    .map(({ _startsAt, _endsAt, ...rest }) => rest);
}
