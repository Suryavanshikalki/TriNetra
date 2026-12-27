// Anuvaad + dubbing: Google Cloud NAHI. Maujuda AI kunji naam hi:
// GEMINI_API_KEY / OPENAI_API_KEY / GROQ_API_KEY / DEEPSEEK_API_KEY.
// Kul naam nahi badhte. Kunji na ho to saaf 503, nakli anuvaad nahi.
import { inflateSync } from 'node:zlib';

export const TRANSLATE_ENV = ['GEMINI_API_KEY', 'OPENAI_API_KEY', 'GROQ_API_KEY', 'DEEPSEEK_API_KEY'];
const has = (env, n) => Boolean(env[n] && String(env[n]).trim());
export const translateConfigured = (env) => TRANSLATE_ENV.some((n) => has(env, n));

async function chat(env, fetchImpl, prompt) {
  const tries = [];
  if (has(env, 'GEMINI_API_KEY')) tries.push(async () => {
    const model = env.GEMINI_MODEL || 'gemini-1.5-flash';
    const r = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
    });
    const d = await r.json().catch(() => null);
    if (!r.ok) throw new Error(`Gemini ${r.status}`);
    return d?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
  });
  const compat = [
    ['OPENAI_API_KEY', 'https://api.openai.com/v1', env.OPENAI_MODEL || 'gpt-4o-mini'],
    ['GROQ_API_KEY', 'https://api.groq.com/openai/v1', env.GROQ_MODEL || 'llama-3.3-70b-versatile'],
    ['DEEPSEEK_API_KEY', 'https://api.deepseek.com/v1', env.DEEPSEEK_MODEL || 'deepseek-chat'],
  ];
  for (const [name, base, model] of compat) if (has(env, name)) tries.push(async () => {
    const r = await fetchImpl(`${base}/chat/completions`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${env[name]}` },
      body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }] }),
    });
    const d = await r.json().catch(() => null);
    if (!r.ok) throw new Error(`${name} ${r.status}`);
    return d?.choices?.[0]?.message?.content || '';
  });
  let last;
  for (const t of tries) { try { const out = (await t()).trim(); if (out) return out; } catch (e) { last = e; } }
  throw last || new Error('AI provider ne anuvaad nahi diya');
}

export async function translateText({ env, fetchImpl, text, targetLanguage, sourceLanguage }) {
  if (!translateConfigured(env)) return { ok: false, missing: TRANSLATE_ENV };
  const out = await chat(env, fetchImpl,
    `Translate the following text to language code "${targetLanguage}"${sourceLanguage ? ` from "${sourceLanguage}"` : ''}. ` +
    `Reply with ONLY the translation, no explanation.\n\n${text}`);
  return { ok: true, translatedText: out, detectedSourceLanguage: sourceLanguage || null, targetLanguage, provider: 'trinetra-ai' };
}

// Audio -> shabdon me (Groq Whisper pehle, phir OpenAI Whisper).
export async function transcribeAudio({ env, fetchImpl, audioBase64, mimeType = 'audio/webm', language }) {
  const providers = [];
  if (has(env, 'GROQ_API_KEY')) providers.push(['groq', 'https://api.groq.com/openai/v1/audio/transcriptions', env.GROQ_API_KEY, 'whisper-large-v3-turbo']);
  if (has(env, 'OPENAI_API_KEY')) providers.push(['openai', 'https://api.openai.com/v1/audio/transcriptions', env.OPENAI_API_KEY, 'whisper-1']);
  if (!providers.length) return { ok: false, missing: ['GROQ_API_KEY', 'OPENAI_API_KEY'] };
  const buf = Buffer.from(audioBase64, 'base64');
  let last;
  for (const [id, url, key, model] of providers) {
    try {
      const form = new FormData();
      form.append('file', new Blob([buf], { type: mimeType }), 'audio');
      form.append('model', model);
      form.append('response_format', 'verbose_json');
      if (language) form.append('language', language);
      const r = await fetchImpl(url, { method: 'POST', headers: { authorization: `Bearer ${key}` }, body: form });
      const d = await r.json().catch(() => null);
      if (!r.ok) throw new Error(`${id} transcription ${r.status}`);
      return { ok: true, provider: id, text: d.text || '', language: d.language || language || null,
        segments: (d.segments || []).map((s) => ({ start: s.start, end: s.end, text: s.text.trim() })) };
    } catch (e) { last = e; }
  }
  throw last;
}

// Text -> awaaz (OpenAI TTS). Kunji na ho to client speechSynthesis use karega.
export async function synthesizeSpeech({ env, fetchImpl, text, language }) {
  if (!has(env, 'OPENAI_API_KEY')) return { ok: false, missing: ['OPENAI_API_KEY'], clientTts: true };
  const r = await fetchImpl('https://api.openai.com/v1/audio/speech', {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${env.OPENAI_API_KEY}` },
    body: JSON.stringify({ model: 'tts-1', voice: 'alloy', input: text, response_format: 'mp3' }),
  });
  if (!r.ok) throw new Error(`TTS ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  return { ok: true, audioBase64: buf.toString('base64'), mimeType: 'audio/mpeg', language };
}

const vttTime = (s) => {
  const h = String(Math.floor(s / 3600)).padStart(2, '0'), m = String(Math.floor(s % 3600 / 60)).padStart(2, '0');
  return `${h}:${m}:${(s % 60).toFixed(3).padStart(6, '0')}`;
};
export const toVtt = (segments) =>
  'WEBVTT\n\n' + segments.map((s) => `${vttTime(s.start)} --> ${vttTime(s.end)}\n${s.translatedText || s.text}`).join('\n\n') + '\n';

// Dubbing: audio/video ki awaaz -> tukde -> anuvaad -> har tukde ki
// nayi awaaz. Client video band awaaz me chalakar ye tukde samay par
// bajata hai, saath me anuvaadit subtitle (VTT) dikhta hai.
export async function dubAudio({ env, fetchImpl, audioBase64, mimeType, targetLanguage, withVoice = true }) {
  const tr = await transcribeAudio({ env, fetchImpl, audioBase64, mimeType });
  if (!tr.ok) return tr;
  const segs = tr.segments.length ? tr.segments : [{ start: 0, end: 0, text: tr.text }];
  const out = [];
  for (const s of segs) {
    const t = await translateText({ env, fetchImpl, text: s.text, targetLanguage, sourceLanguage: tr.language || undefined });
    if (!t.ok) return t;
    const seg = { ...s, translatedText: t.translatedText };
    if (withVoice) {
      const v = await synthesizeSpeech({ env, fetchImpl, text: t.translatedText, language: targetLanguage });
      if (v.ok) { seg.audioBase64 = v.audioBase64; seg.mimeType = v.mimeType; }
      else seg.clientTts = true; // client speechSynthesis se bolega
    }
    out.push(seg);
  }
  return { ok: true, sourceLanguage: tr.language, targetLanguage, transcript: tr.text,
    segments: out, subtitlesVtt: toVtt(out) };
}

// File se text: txt/md/csv/json/srt/vtt seedha, PDF ke stream kholkar
// Tj/TJ text. Scanned/photo PDF ka OCR isse nahi hoga (sach).
export function extractFileText({ fileBase64, fileName = '', mimeType = '' }) {
  const buf = Buffer.from(fileBase64, 'base64');
  const ext = fileName.split('.').pop().toLowerCase();
  if (['txt', 'md', 'csv', 'json', 'srt', 'vtt', 'log'].includes(ext) || mimeType.startsWith('text/')) {
    return { ok: true, kind: ext || 'text', text: buf.toString('utf8') };
  }
  if (ext === 'pdf' || mimeType === 'application/pdf') {
    const raw = buf.toString('latin1');
    const parts = [];
    for (const m of raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
      let content;
      try { content = inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1'); }
      catch { content = m[1]; }
      for (const t of content.matchAll(/\((?:\\.|[^()\\])*\)\s*Tj/g)) parts.push(unescapePdf(t[0].slice(1, t[0].lastIndexOf(')'))));
      for (const t of content.matchAll(/\[((?:\\.|[^[\]\\])*)\]\s*TJ/g))
        for (const s of t[1].matchAll(/\((?:\\.|[^()\\])*\)/g)) parts.push(unescapePdf(s[0].slice(1, -1)));
    }
    const text = parts.join(' ').replace(/\s+/g, ' ').trim();
    return { ok: true, kind: 'pdf', text, note: text ? null : 'PDF me text nahi mila; scanned PDF ho sakta hai.' };
  }
  return { ok: false, error: 'unsupported-file', message: 'Is file ka text abhi nahi niklega.' };
}
const unescapePdf = (s) => s.replace(/\\([nrtbf()\\])/g, (_, c) => ({ n: '\n', r: '', t: ' ', b: '', f: '', '(': '(', ')': ')', '\\': '\\' }[c]));

export async function translateFile({ env, fetchImpl, fileBase64, fileName, mimeType, targetLanguage }) {
  const ex = extractFileText({ fileBase64, fileName, mimeType });
  if (!ex.ok) return ex;
  if (!ex.text) return { ok: false, error: 'no-text', message: ex.note };
  const chunks = ex.text.match(/[\s\S]{1,4000}/g) || [];
  const translated = [];
  for (const c of chunks) {
    const t = await translateText({ env, fetchImpl, text: c, targetLanguage });
    if (!t.ok) return t;
    translated.push(t.translatedText);
  }
  return { ok: true, kind: ex.kind, originalText: ex.text, translatedText: translated.join('\n'), targetLanguage };
}

// Call anuvaad dono taraf: ek bole kisi bhasha me, dusre ko uski
// bhasha me sunai (awaaz) aur dikhai (caption) de. Har taraf apni
// bhasha bhejta hai, isliye dono disha ek hi raste se chalti hai.
// Der kam rakhne ke liye chhote tukde (2-4 second) bheje jate hain;
// bilkul shunya der sambhav nahi hai.
export async function translateCallChunk({ env, fetchImpl, audioBase64, mimeType, speakerLanguage, listenerLanguage }) {
  const tr = await transcribeAudio({ env, fetchImpl, audioBase64, mimeType, language: speakerLanguage || undefined });
  if (!tr.ok) return tr;
  const sourceLanguage = tr.language || speakerLanguage || null;
  if (!tr.text.trim()) return { ok: true, empty: true, sourceLanguage, targetLanguage: listenerLanguage };
  if (sourceLanguage && listenerLanguage &&
      sourceLanguage.slice(0, 2) === listenerLanguage.slice(0, 2)) {
    return { ok: true, sameLanguage: true, sourceLanguage, targetLanguage: listenerLanguage,
      originalText: tr.text, translatedText: tr.text, caption: tr.text };
  }
  const t = await translateText({ env, fetchImpl, text: tr.text,
    targetLanguage: listenerLanguage, sourceLanguage: sourceLanguage || undefined });
  if (!t.ok) return t;
  const out = { ok: true, sourceLanguage, targetLanguage: listenerLanguage,
    originalText: tr.text, translatedText: t.translatedText, caption: t.translatedText };
  const v = await synthesizeSpeech({ env, fetchImpl, text: t.translatedText, language: listenerLanguage });
  if (v.ok) { out.audioBase64 = v.audioBase64; out.mimeType = v.mimeType; }
  else out.clientTts = true;
  return out;
}
