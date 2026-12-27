// Phase 4 services: calls token structure, ads config, translation,
// disaster alerts. Honest rules everywhere: config missing = clear 503
// with missing NAMES, no fake token / fake translation / fake alert.

import { createHash } from 'node:crypto';
import agoraToken from 'agora-token';
const { RtcTokenBuilder, RtcRole } = agoraToken;
import { missingEnv } from './appwrite.js';

// ---- Calls (Agora + Render realtime) ------------------------------
// Asli Agora token04 (007) official agora-token SDK se banta hai.
// AGORA_APP_CERTIFICATE server-only hai, client ko kabhi nahi jata.
export const AGORA_ENV = ['AGORA_APP_ID', 'AGORA_APP_CERTIFICATE'];

export function createCallToken({ env, userId, roomId, ttlSeconds = 3600 }) {
  const appId = env.AGORA_APP_ID;
  const appCertificate = env.AGORA_APP_CERTIFICATE;
  const missing = [];
  if (!appId) missing.push('AGORA_APP_ID');
  if (!appCertificate) missing.push('AGORA_APP_CERTIFICATE');
  if (missing.length) return { ok: false, missing };
  // Agora uid number hota hai: userId se sthir number banao.
  const uid = createHash('sha256').update(String(userId)).digest().readUInt32BE(0) % 2147483647 || 1;
  const token = RtcTokenBuilder.buildTokenWithUid(
    appId, appCertificate, String(roomId), uid, RtcRole.PUBLISHER, ttlSeconds, ttlSeconds,
  );
  return {
    ok: true, provider: 'agora', appId, roomId, userId, uid,
    expiresAt: Math.floor(Date.now() / 1000) + ttlSeconds,
    token, realtimeUrl: env.RENDER_REALTIME_URL || null,
    note: 'Asli Agora token hai. Call tabhi chalegi jab app Agora SDK se isi room me judega.',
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

// Anuvaad translate.js me hai (Google Cloud nahi, maujuda AI kunji).
export { translateText, TRANSLATE_ENV } from './translate.js';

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

// ---- 3D avatar (three.ws, Avaturn ka muft vikalp) -----------------
// Avaturn API token sirf paid plan me milta hai, isliye user ki
// manjuri se three.ws laga hai. Uski kunji AVATURN_API_KEY naam se
// hi rakhi hai (kul 112 naam nahi badhenge). three.ws ka muft lane:
// POST https://three.ws/api/mcp-studio, tool forge_avatar, Bearer
// kunji. Muft avatar sabke liye, premium 199, malik ke liye dono
// muft (payment janch app.js me hoti hai). Kunji server-only hai.
// Sach: three.ws selfie-editor jaisa Avaturn nahi hai; ye text ya
// photo se rigged GLB avatar banata hai. Same-to-same daava nahi.
export const AVATURN_ENV = ['AVATURN_API_KEY'];

export function avatarConfig(env = process.env) {
  const missing = AVATURN_ENV.filter((n) => !env[n] || !String(env[n]).trim());
  return {
    provider: 'three.ws',
    replaces: 'avaturn (API token paid) / ready-player-me (band)',
    configured: missing.length === 0,
    missing,
    baseUrl: 'https://three.ws',
    tiers: [
      { id: 'free', planId: 'avatar-free-basic', name: 'Muft avatar', priceInr: 0,
        features: ['text/photo se rigged 3D avatar', 'GLB file'] },
      { id: 'premium', planId: 'avatar-creation', name: 'Premium avatar', priceInr: 199,
        features: ['realistic photo avatar', 'rigged GLB export'] },
    ],
    planId: 'avatar-creation',
    priceInr: 199,
    ownerFree: true,
    note: 'Muft avatar sabke liye hai, sirf premium 199 ka hai, malik ke liye dono muft. Bina kunji ke avatar nahi banega.',
  };
}

export async function createAvatarSession({ env, fetchImpl, userId, tier = 'free', prompt, imageUrl }) {
  const config = avatarConfig(env);
  if (!config.configured) return { ok: false, missing: config.missing };
  const args = {};
  if (imageUrl) args.image_url = imageUrl;
  else args.prompt = prompt || 'a friendly full-body humanoid person in a neutral standing pose, casual clothes';
  const res = await fetchImpl('https://three.ws/api/mcp-studio', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${env.AVATURN_API_KEY}`,
    },
    body: JSON.stringify({
      jsonrpc: '2.0', id: 1, method: 'tools/call',
      params: { name: 'forge_avatar', arguments: args },
    }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || data?.error) {
    throw new Error(`three.ws avatar failed (${res.status}) ${data?.error?.message || ''}`.trim());
  }
  const out = data?.result?.structuredContent || data?.result || {};
  const glbUrl = out.glbUrl || out.riggedGlbUrl || out.model_url || null;
  const viewerUrl = out.viewerUrl || out.poseStudioUrl || null;
  if (!glbUrl && !viewerUrl) throw new Error('three.ws returned no avatar url');
  return {
    ok: true, provider: 'three.ws', userId, tier,
    glbUrl, sessionUrl: viewerUrl || glbUrl, viewerUrl,
    rigged: out.rigged ?? Boolean(glbUrl),
    features: tier === 'premium'
      ? ['realistic photo avatar', 'rigged GLB export']
      : ['text/photo se rigged 3D avatar', 'GLB file'],
  };
}
