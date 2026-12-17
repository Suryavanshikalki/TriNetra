// Phase 5: user settings (blueprint Settings & Privacy sections that have
// a real backend). Stored per-user in Appwrite collection
// APPWRITE_USER_SETTINGS_COLLECTION_ID, document id = user id.
// Sections without a backend yet are listed in the UI as "setup baki" —
// nothing here fakes a saved toggle.

export const SETTINGS_DEFAULTS = Object.freeze({
  language: 'hi',
  darkMode: false,
  notifications: true,
  audience: 'friends', // public | friends | private
  activeStatus: true,
  mediaQuality: 'high', // auto | high | medium | low
});

const AUDIENCES = ['public', 'friends', 'private'];
const MEDIA_QUALITIES = ['auto', 'high', 'medium', 'low'];
const LANGUAGE_RE = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;

export function publicSettings(doc) {
  if (!doc) return { ...SETTINGS_DEFAULTS, persisted: false };
  return {
    language: LANGUAGE_RE.test(doc.language ?? '') ? doc.language : SETTINGS_DEFAULTS.language,
    darkMode: doc.darkMode === true,
    notifications: doc.notifications !== false,
    audience: AUDIENCES.includes(doc.audience) ? doc.audience : SETTINGS_DEFAULTS.audience,
    activeStatus: doc.activeStatus !== false,
    mediaQuality: MEDIA_QUALITIES.includes(doc.mediaQuality)
      ? doc.mediaQuality
      : SETTINGS_DEFAULTS.mediaQuality,
    persisted: true,
  };
}

// Validate a partial update. Returns { ok, value } or { ok:false, error }.
export function validateSettingsUpdate(body = {}) {
  const value = {};
  if ('language' in body) {
    if (typeof body.language !== 'string' || !LANGUAGE_RE.test(body.language)) {
      return { ok: false, error: 'invalid-language' };
    }
    value.language = body.language;
  }
  for (const key of ['darkMode', 'notifications', 'activeStatus']) {
    if (key in body) {
      if (typeof body[key] !== 'boolean') return { ok: false, error: `${key}-must-be-boolean` };
      value[key] = body[key];
    }
  }
  if ('audience' in body) {
    if (!AUDIENCES.includes(body.audience)) return { ok: false, error: 'invalid-audience', allowed: AUDIENCES };
    value.audience = body.audience;
  }
  if ('mediaQuality' in body) {
    if (!MEDIA_QUALITIES.includes(body.mediaQuality)) {
      return { ok: false, error: 'invalid-mediaQuality', allowed: MEDIA_QUALITIES };
    }
    value.mediaQuality = body.mediaQuality;
  }
  if (Object.keys(value).length === 0) return { ok: false, error: 'no-settings-provided' };
  return { ok: true, value };
}
