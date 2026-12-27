// TriNetra Super Agent — cloud computer jaisa kaam, samne sirf
// "TriNetra AI", peeche 6 AI (ai.js ke providers, khud switch).
//
// Sach kya hai:
// - Tool loop asal hai: AI JSON action deta hai, server tool chalata
//   hai, result wapas AI ko jata hai, phir agla kadam. Kaam todkar
//   (plan) hota hai, galti par sudhaar ki koshish hoti hai, aur
//   seekhi baat workspace memory me rehti hai.
// - Code sandbox: JavaScript node:vm me (require/process nahi),
//   Python alag process me khali env + temp folder + timeout ke sath.
//   Yeh container-level isolation NAHI hai — production me alag
//   sandbox service (jaise Cloudflare Workers/Appwrite Functions)
//   par chalana hoga, warna server ka risk rahega.
// - Browser: URL fetch karke title/text/links nikalta hai aur web
//   search karta hai. JavaScript-render, login, click/form bharna
//   NAHI hota — uske liye asal browser service chahiye hogi.
// - Files workspace ke andar rehti hain (Appwrite me stateJson ke
//   sath save hoti hain), isliye har member ko wahi file dikhti hai.

import vm from 'node:vm';
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { callProvider } from './ai.js';

export const AGENT_NAME = 'TriNetra AI';
export const MAX_STEPS = 8;
const MAX_FILE_BYTES = 200_000;
const MAX_FILES = 100;
const MAX_OUTPUT = 20_000;

export function ensureAgentState(ws) {
  ws.files = ws.files || {};
  ws.memory = ws.memory || { facts: [], lessons: [] };
  ws.runs = ws.runs || [];
  return ws;
}

// ---------- Files (cloud computer ki disk, workspace ke andar) ----------
const safeName = (n) => String(n || '').replace(/\\/g, '/').replace(/^\/+/, '')
  .split('/').filter((p) => p && p !== '.' && p !== '..').join('/').slice(0, 200);

export function writeAgentFile(ws, name, content) {
  ensureAgentState(ws);
  const key = safeName(name);
  if (!key) return { ok: false, error: 'file-name-required' };
  const text = String(content ?? '');
  if (Buffer.byteLength(text) > MAX_FILE_BYTES) return { ok: false, error: 'file-too-large', limitBytes: MAX_FILE_BYTES };
  if (!ws.files[key] && Object.keys(ws.files).length >= MAX_FILES) return { ok: false, error: 'file-limit', limit: MAX_FILES };
  ws.files[key] = { content: text, updatedAt: new Date().toISOString() };
  return { ok: true, name: key, bytes: Buffer.byteLength(text) };
}
export function readAgentFile(ws, name) {
  ensureAgentState(ws);
  const key = safeName(name);
  const f = ws.files[key];
  return f ? { ok: true, name: key, content: f.content, updatedAt: f.updatedAt }
    : { ok: false, error: 'file-not-found', name: key };
}
export function listAgentFiles(ws) {
  ensureAgentState(ws);
  return Object.entries(ws.files).map(([name, f]) => ({ name, bytes: Buffer.byteLength(f.content), updatedAt: f.updatedAt }));
}
export function deleteAgentFile(ws, name) {
  ensureAgentState(ws);
  const key = safeName(name);
  if (!ws.files[key]) return { ok: false, error: 'file-not-found', name: key };
  delete ws.files[key];
  return { ok: true, name: key };
}

// ---------- Code chalana (sandbox) ----------
export async function runCode({ language, code, timeoutMs = 5000 }) {
  const src = String(code || '').slice(0, 50_000);
  if (!src.trim()) return { ok: false, error: 'code-required' };
  if (language === 'javascript' || language === 'js') {
    const logs = [];
    const sandbox = {
      console: { log: (...a) => logs.push(a.map(String).join(' ')), error: (...a) => logs.push(a.map(String).join(' ')) },
      Math, JSON, Date, Array, Object, String, Number, Boolean, Promise,
      setTimeout: undefined, fetch: undefined, process: undefined, require: undefined,
    };
    try {
      const result = vm.runInNewContext(`(async () => { ${src} })()`, sandbox, { timeout: timeoutMs });
      const value = await Promise.race([
        result,
        new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), timeoutMs)),
      ]);
      return { ok: true, language: 'javascript', output: logs.join('\n').slice(0, MAX_OUTPUT),
        result: value === undefined ? null : String(JSON.stringify(value) ?? value).slice(0, MAX_OUTPUT) };
    } catch (err) {
      return { ok: false, language: 'javascript', error: String(err.message || err).slice(0, 2000), output: logs.join('\n').slice(0, MAX_OUTPUT) };
    }
  }
  if (language === 'python' || language === 'python3') {
    const dir = await mkdtemp(join(tmpdir(), 'trinetra-agent-'));
    try {
      const file = join(dir, 'main.py');
      await writeFile(file, src);
      return await new Promise((resolve) => {
        const child = spawn('python3', ['-I', file], { cwd: dir, env: {}, timeout: timeoutMs });
        let out = '', err = '';
        child.stdout.on('data', (d) => { out += d; if (out.length > MAX_OUTPUT) child.kill(); });
        child.stderr.on('data', (d) => { err += d; if (err.length > MAX_OUTPUT) child.kill(); });
        child.on('error', (e) => resolve({ ok: false, language: 'python', error: `python3 nahi chala: ${e.message}` }));
        child.on('close', (code2) => resolve(code2 === 0
          ? { ok: true, language: 'python', output: out.slice(0, MAX_OUTPUT) }
          : { ok: false, language: 'python', error: (err || `exit ${code2}`).slice(0, 2000), output: out.slice(0, MAX_OUTPUT) }));
      });
    } finally { await rm(dir, { recursive: true, force: true }).catch(() => {}); }
  }
  return { ok: false, error: 'language-not-supported', supported: ['javascript', 'python'] };
}

// ---------- Browser (fetch + text/links, JS render nahi) ----------
function isPrivateHost(host) {
  const h = String(host || '').toLowerCase();
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return true;
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168) || (a === 169 && b === 254)) return true;
  }
  if (h === '::1' || h.startsWith('fe80:') || h.startsWith('fc') || h.startsWith('fd')) return true;
  return false;
}
export function assertPublicUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { return { ok: false, error: 'invalid-url' }; }
  if (!['http:', 'https:'].includes(u.protocol)) return { ok: false, error: 'only-http-https' };
  if (isPrivateHost(u.hostname)) return { ok: false, error: 'private-address-blocked' };
  return { ok: true, url: u.toString() };
}
const stripHtml = (html) => html
  .replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/\s+/g, ' ').trim();

export async function browseFetch({ url, fetchImpl = globalThis.fetch }) {
  const check = assertPublicUrl(url);
  if (!check.ok) return check;
  const res = await fetchImpl(check.url, { redirect: 'follow', headers: { 'user-agent': 'TriNetraAI/1.0' } });
  if (!res.ok) return { ok: false, error: `fetch-failed-${res.status}`, url: check.url };
  const html = (await res.text()).slice(0, 500_000);
  const title = stripHtml((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
  const links = [...html.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)]
    .map((m) => { try { return { url: new URL(m[1], check.url).toString(), text: stripHtml(m[2]).slice(0, 120) }; } catch { return null; } })
    .filter(Boolean).slice(0, 50);
  return { ok: true, url: check.url, title, text: stripHtml(html).slice(0, MAX_OUTPUT), links,
    note: 'Page ka text padha gaya hai; JavaScript-render/login/click nahi hota.' };
}
export async function webSearch({ query, fetchImpl = globalThis.fetch }) {
  const q = String(query || '').trim();
  if (!q) return { ok: false, error: 'query-required' };
  const res = await fetchImpl(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`,
    { headers: { 'user-agent': 'TriNetraAI/1.0' } });
  if (!res.ok) return { ok: false, error: `search-failed-${res.status}` };
  const html = (await res.text()).slice(0, 500_000);
  const results = [...html.matchAll(/<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)]
    .map((m) => {
      let link = m[1];
      try { const u = new URL(link, 'https://html.duckduckgo.com'); link = u.searchParams.get('uddg') || link; } catch { /* rakho */ }
      return { url: link, title: stripHtml(m[2]).slice(0, 200) };
    }).slice(0, 10);
  return { ok: true, query: q, results };
}

// ---------- Connector actions (token server par hi rehta hai) ----------
export async function connectorAction({ connectorId, action, params = {}, token, fetchImpl = globalThis.fetch }) {
  if (!token) return { ok: false, error: 'connector-not-connected', connectorId };
  const json = async (url, opts = {}) => {
    const res = await fetchImpl(url, opts);
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(`${connectorId} ${action} failed (${res.status})`);
    return data;
  };
  try {
    if (connectorId === 'github') {
      const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' };
      if (action === 'list-repos') {
        const repos = await json('https://api.github.com/user/repos?per_page=30', { headers });
        return { ok: true, repos: repos.map((r) => r.full_name) };
      }
      if (action === 'list-issues' && params.repo) {
        const issues = await json(`https://api.github.com/repos/${params.repo}/issues?state=open&per_page=20`, { headers });
        return { ok: true, issues: issues.map((i) => ({ number: i.number, title: i.title })) };
      }
      if (action === 'create-issue' && params.repo && params.title) {
        const issue = await json(`https://api.github.com/repos/${params.repo}/issues`, {
          method: 'POST', headers: { ...headers, 'content-type': 'application/json' },
          body: JSON.stringify({ title: params.title, body: params.body || '' }),
        });
        return { ok: true, issue: { number: issue.number, url: issue.html_url } };
      }
      if (action === 'read-file' && params.repo && params.path) {
        const f = await json(`https://api.github.com/repos/${params.repo}/contents/${params.path}`, { headers });
        return { ok: true, path: params.path, content: Buffer.from(f.content || '', 'base64').toString('utf8').slice(0, MAX_OUTPUT) };
      }
    }
    if (connectorId === 'notion' && action === 'search') {
      const data = await json('https://api.notion.com/v1/search', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Notion-Version': '2022-06-28', 'content-type': 'application/json' },
        body: JSON.stringify({ query: params.query || '', page_size: 10 }),
      });
      return { ok: true, results: (data.results || []).map((r) => ({ id: r.id, object: r.object, url: r.url })) };
    }
    if (connectorId === 'slack' && action === 'post-message' && params.channel && params.text) {
      const data = await json('https://slack.com/api/chat.postMessage', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ channel: params.channel, text: params.text }),
      });
      return data.ok ? { ok: true, ts: data.ts } : { ok: false, error: data.error || 'slack-error' };
    }
    if (connectorId === 'custom-api' && action === 'request' && params.url) {
      const check = assertPublicUrl(params.url);
      if (!check.ok) return check;
      const res = await fetchImpl(check.url, {
        method: ['GET', 'POST'].includes(params.method) ? params.method : 'GET',
        headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: params.method === 'POST' ? JSON.stringify(params.body || {}) : undefined,
      });
      return { ok: res.ok, status: res.status, body: (await res.text()).slice(0, MAX_OUTPUT) };
    }
    return { ok: false, error: 'connector-action-not-implemented', connectorId, action,
      supported: { github: ['list-repos', 'list-issues', 'create-issue', 'read-file'],
        notion: ['search'], slack: ['post-message'], 'custom-api': ['request'] } };
  } catch (err) {
    return { ok: false, error: 'connector-error', message: String(err.message || err).slice(0, 500) };
  }
}

// ---------- Sochna-seekhna-sudharna: memory ----------
export function rememberFact(ws, fact) {
  ensureAgentState(ws);
  const text = String(fact || '').trim().slice(0, 500);
  if (text && !ws.memory.facts.includes(text)) ws.memory.facts.push(text);
  ws.memory.facts = ws.memory.facts.slice(-100);
  return ws.memory;
}
export function rememberLesson(ws, lesson) {
  ensureAgentState(ws);
  const text = String(lesson || '').trim().slice(0, 500);
  if (text && !ws.memory.lessons.includes(text)) ws.memory.lessons.push(text);
  ws.memory.lessons = ws.memory.lessons.slice(-100);
  return ws.memory;
}

// ---------- Tool loop (kaam todkar, galti par sudhaar) ----------
export const AGENT_TOOLS = [
  'plan', 'write_file', 'read_file', 'list_files', 'delete_file',
  'run_code', 'browse', 'web_search', 'connector', 'remember', 'finish',
];

function parseAction(text) {
  const cleaned = String(text || '').replace(/```(?:json)?/gi, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const obj = JSON.parse(cleaned.slice(start, end + 1));
    return obj && typeof obj.tool === 'string' ? obj : null;
  } catch { return null; }
}

async function executeTool(ws, action, { fetchImpl, connectorTokens }) {
  switch (action.tool) {
    case 'plan': return { ok: true, plan: (action.steps || []).slice(0, 20) };
    case 'write_file': return writeAgentFile(ws, action.name, action.content);
    case 'read_file': return readAgentFile(ws, action.name);
    case 'list_files': return { ok: true, files: listAgentFiles(ws) };
    case 'delete_file': return deleteAgentFile(ws, action.name);
    case 'run_code': return runCode({ language: action.language, code: action.code });
    case 'browse': return browseFetch({ url: action.url, fetchImpl });
    case 'web_search': return webSearch({ query: action.query, fetchImpl });
    case 'connector': return connectorAction({
      connectorId: action.connectorId, action: action.action, params: action.params || {},
      token: connectorTokens?.[action.connectorId], fetchImpl });
    case 'remember': return { ok: true, memory: rememberFact(ws, action.fact) };
    default: return { ok: false, error: 'unknown-tool', tool: action.tool, tools: AGENT_TOOLS };
  }
}

const SYSTEM = `You are TriNetra AI, a powerful personal agent with a cloud computer.
Work step by step. Reply with ONLY one JSON object per turn, no other text:
{"tool":"plan","steps":["..."]}
{"tool":"write_file","name":"a.txt","content":"..."}
{"tool":"read_file","name":"a.txt"} {"tool":"list_files"} {"tool":"delete_file","name":"a.txt"}
{"tool":"run_code","language":"javascript|python","code":"..."}
{"tool":"browse","url":"https://..."} {"tool":"web_search","query":"..."}
{"tool":"connector","connectorId":"github","action":"list-repos","params":{}}
{"tool":"remember","fact":"..."}
{"tool":"finish","answer":"final answer in the user's language"}
Rules: first make a plan, then use tools, check results, fix errors yourself,
never claim success without tool evidence, finish with a clear answer.`;

// providers: ai.js configuredProviders(env) — peeche 6 AI, khud switch.
// Samne jawab me provider ka naam nahi jata, sirf TriNetra AI.
export async function runSuperAgent({ ws, task, userId, env, fetchImpl = globalThis.fetch,
  providers, connectorTokens = {}, maxSteps = MAX_STEPS }) {
  ensureAgentState(ws);
  if (!providers?.length) return { ok: false, error: 'ai-provider-not-configured' };
  const history = [
    `Task: ${task}`,
    ws.memory.facts.length ? `Yaad rakhi baatein: ${ws.memory.facts.join(' | ')}` : '',
    ws.memory.lessons.length ? `Pichhli galtiyon se seekh: ${ws.memory.lessons.join(' | ')}` : '',
    `Files: ${listAgentFiles(ws).map((f) => f.name).join(', ') || '(koi nahi)'}`,
  ].filter(Boolean).join('\n');
  const steps = [];
  let transcript = history;
  for (let i = 0; i < maxSteps; i += 1) {
    let answer = null; let lastError = null;
    for (const provider of providers) {
      try {
        answer = await callProvider(provider, { env, fetchImpl, message: `${SYSTEM}\n\n${transcript}\n\nNext JSON action:`, mode: ws.mode || 'super' });
        break;
      } catch (err) { lastError = err; }
    }
    if (!answer) return { ok: false, error: 'ai-provider-error', message: lastError?.message, steps };
    const action = parseAction(answer.text);
    if (!action) {
      // JSON nahi aaya to use hi jawab maan lo, jhootha tool-result nahi.
      steps.push({ tool: 'finish', ok: true });
      return finishRun(ws, { task, userId, steps, answer: answer.text.trim() });
    }
    if (action.tool === 'finish') {
      steps.push({ tool: 'finish', ok: true });
      return finishRun(ws, { task, userId, steps, answer: String(action.answer || '').trim() });
    }
    const result = await executeTool(ws, action, { fetchImpl, connectorTokens });
    steps.push({ tool: action.tool, ok: result.ok !== false, ...(result.error ? { error: result.error } : {}) });
    if (result.ok === false && action.tool === 'run_code') {
      rememberLesson(ws, `Code galti (${action.language}): ${String(result.error).slice(0, 200)} — agli baar pehle jaanchna.`);
    }
    transcript += `\nAction: ${JSON.stringify(action).slice(0, 2000)}\nResult: ${JSON.stringify(result).slice(0, 6000)}`;
  }
  return { ok: false, error: 'step-limit', message: `${maxSteps} kadam me kaam pura nahi hua.`, steps };
}

function finishRun(ws, { task, userId, steps, answer }) {
  ws.runs.push({ userId, task: String(task).slice(0, 2000), steps, answer: answer.slice(0, 20000), at: new Date().toISOString() });
  ws.runs = ws.runs.slice(-50);
  ws.messages.push({ userId: 'trinetra-ai', kind: 'text', text: answer, at: new Date().toISOString() });
  return { ok: true, agentName: AGENT_NAME, answer, steps, files: listAgentFiles(ws) };
}
