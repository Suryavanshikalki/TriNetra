// Phase 3 pure logic: upload limits, story expiry, complaint escalation.
// Blueprint rules:
//  - Without recharge: photo/PDF/etc up to 3 MB, video up to 50 MB.
//  - ₹399 unlimited-media plan (or owner): no size limit.
//  - ₹199 advanced-edit plan (or owner) required for advanced edit.
//  - Stories live 24 hours.
//  - Complaint escalation: local -> MLA -> CM -> PM -> civil court ->
//    high court -> supreme court -> international. This code only tracks
//    the level/status; it never sends a complaint or call outside.

import { isOwner } from './owner.js';

export const MB = 1024 * 1024;
export const FREE_LIMITS = { image: 3 * MB, pdf: 3 * MB, audio: 3 * MB, doc: 3 * MB, other: 3 * MB, video: 50 * MB };
export const MEDIA_TYPES = ['text', 'image', 'video', 'audio', 'pdf', 'doc', 'other'];

const EXT_TYPES = {
  image: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'avif', 'heic', 'heif'],
  video: ['mp4', 'webm', 'mov', 'mkv', 'avi', 'm4v', '3gp', 'mpeg', 'mpg'],
  audio: ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus', 'amr'],
  pdf: ['pdf'],
  doc: ['doc', 'docx', 'txt', 'md', 'rtf', 'odt', 'xls', 'xlsx', 'csv', 'ppt', 'pptx', 'json'],
};

// Media type pehchan: pehle declared type (agar valid aur 'other' nahi),
// phir MIME type, phir file naam/URL ka extension. Kuch na mile to 'other'.
// Ye sirf pehchan hai — file asal me wahi hai ya nahi, ye storage par
// upload ke samay ki jaanch se pakka hoga.
export function detectMediaType({ mediaType, url, fileName, mimeType } = {}) {
  const declared = String(mediaType ?? '').trim().toLowerCase();
  if (MEDIA_TYPES.includes(declared) && declared !== 'other') return declared;
  const mime = String(mimeType ?? '').trim().toLowerCase().split(';')[0];
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime === 'application/pdf') return 'pdf';
  if (mime.startsWith('text/') || mime.includes('document') || mime.includes('spreadsheet')
      || mime.includes('presentation') || mime === 'application/json'
      || mime === 'application/msword') return 'doc';
  const name = String(fileName || url || '').split(/[?#]/)[0];
  const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
  for (const [type, exts] of Object.entries(EXT_TYPES)) {
    if (exts.includes(ext)) return type;
  }
  return declared === 'other' ? 'other' : 'other';
}
export const REACTION_TYPES = ['like', 'love', 'haha', 'wow', 'sad', 'angry'];

export function checkUpload({ mediaType, sizeBytes, user, hasUnlimitedMedia = false, advancedEdit = false, hasAdvancedEdit = false } = {}) {
  if (!MEDIA_TYPES.includes(mediaType)) {
    return { allowed: false, reason: 'unknown-media-type', mediaType };
  }
  if (advancedEdit && !isOwner(user) && !hasAdvancedEdit) {
    return { allowed: false, reason: 'payment-required', planId: 'advanced-edit', priceInr: 199 };
  }
  if (mediaType === 'text') return { allowed: true, reason: 'text-no-size-limit', limitBytes: null };
  if (typeof sizeBytes !== 'number' || !Number.isFinite(sizeBytes) || sizeBytes < 0) {
    return { allowed: false, reason: 'size-required' };
  }
  if (isOwner(user)) return { allowed: true, reason: 'owner-free-unlimited', limitBytes: null };
  if (hasUnlimitedMedia) return { allowed: true, reason: 'unlimited-media-plan', limitBytes: null };
  const limitBytes = FREE_LIMITS[mediaType] ?? FREE_LIMITS.other;
  if (sizeBytes <= limitBytes) return { allowed: true, reason: 'within-free-limit', limitBytes };
  return {
    allowed: false, reason: 'payment-required', planId: 'unlimited-media', priceInr: 399,
    limitBytes, sizeBytes,
    message: mediaType === 'video'
      ? 'Bina recharge video 50 MB tak hai. ₹399 unlimited plan par koi seema nahi.'
      : 'Bina recharge photo/PDF 3 MB tak hai. ₹399 unlimited plan par koi seema nahi.',
  };
}

export const STORY_TTL_MS = 24 * 60 * 60 * 1000;
export function storyExpiresAt(createdAtIso) {
  return new Date(new Date(createdAtIso).getTime() + STORY_TTL_MS).toISOString();
}
export function isStoryActive(story, now = new Date()) {
  const expires = story?.expiresAt || (story?.createdAt ? storyExpiresAt(story.createdAt) : null);
  if (!expires) return false;
  return new Date(expires).getTime() > now.getTime();
}

export const ESCALATION_LEVELS = [
  'local-authority', 'mla', 'cm', 'pm',
  'civil-court', 'high-court', 'supreme-court', 'international',
];
export function nextEscalationLevel(current) {
  const i = ESCALATION_LEVELS.indexOf(current);
  if (i === -1) return ESCALATION_LEVELS[0];
  return i >= ESCALATION_LEVELS.length - 1 ? null : ESCALATION_LEVELS[i + 1];
}
export function escalateComplaint(complaint, now = new Date()) {
  if (complaint.status === 'resolved') {
    return { ...complaint, escalated: false, reason: 'already-resolved' };
  }
  const next = nextEscalationLevel(complaint.level || ESCALATION_LEVELS[0]);
  if (!next) return { ...complaint, escalated: false, reason: 'highest-level-reached' };
  const history = Array.isArray(complaint.history) ? complaint.history : [];
  return {
    ...complaint,
    level: next,
    status: 'escalated',
    escalated: true,
    // Sach: bahar koi complaint/call nahi bheja gaya. Sirf level badha hai;
    // asal bhejna user ki manjuri ke saath alag kadam hoga.
    externalSent: false,
    history: [...history, { level: next, at: now.toISOString(), externalSent: false }],
  };
}
