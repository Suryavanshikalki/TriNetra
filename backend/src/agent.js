// Personal AI agent (TriNetra AI): shared workspace page jahan kitne
// bhi log judkar ek hi kaam karte hain, ek ka recharge sab par chalta
// hai, connector judte hain. Naam hamesha TriNetra AI.
export const CONNECTORS = [
  { id: 'github', name: 'GitHub', auth: 'token' },
  { id: 'gmail', name: 'Gmail', auth: 'oauth-token' },
  { id: 'google-drive', name: 'Google Drive', auth: 'oauth-token' },
  { id: 'google-calendar', name: 'Google Calendar', auth: 'oauth-token' },
  { id: 'notion', name: 'Notion', auth: 'token' },
  { id: 'slack', name: 'Slack', auth: 'token' },
  { id: 'whatsapp', name: 'WhatsApp', auth: 'token' },
  { id: 'facebook', name: 'Facebook', auth: 'oauth-token' },
  { id: 'instagram', name: 'Instagram', auth: 'oauth-token' },
  { id: 'youtube', name: 'YouTube', auth: 'oauth-token' },
  { id: 'spotify', name: 'Spotify', auth: 'oauth-token' },
  { id: 'dropbox', name: 'Dropbox', auth: 'oauth-token' },
  { id: 'zoom', name: 'Zoom', auth: 'oauth-token' },
  { id: 'shopify', name: 'Shopify', auth: 'token' },
  { id: 'custom-api', name: 'Custom API', auth: 'token' },
];
export const newWorkspace = ({ id, name, mode, ownerId, now }) => ({
  id, name: name || 'TriNetra AI Workspace', agentName: 'TriNetra AI',
  mode: mode === 'super' ? 'super' : 'agentic', ownerId,
  members: [ownerId], sharedCredits: 0, messages: [], tasks: [],
  createdAt: now,
});
export function joinWorkspace(ws, userId) {
  if (!ws.members.includes(userId)) ws.members.push(userId); // koi seema nahi
  return ws;
}
export const isMember = (ws, userId) => ws.members.includes(userId);
// Ek ka recharge sab par: member apne credit shared pool me deta hai,
// phir koi bhi member usi pool se kaam karta hai.
export function rechargeShared(ws, userId, credits) {
  ws.sharedCredits = (ws.sharedCredits || 0) + credits;
  ws.messages.push({ userId, kind: 'recharge', credits, at: new Date().toISOString() });
  return ws;
}
export function spendShared(ws, userId, isOwner) {
  if (isOwner) return { ok: true, free: true };
  if ((ws.sharedCredits || 0) < 1) return { ok: false, error: 'shared-credits-empty' };
  ws.sharedCredits -= 1;
  return { ok: true, free: false, remaining: ws.sharedCredits };
}
// Connector ka asli istemal: GitHub token ho to repo list asli aati hai.
export async function useConnector({ connectorId, token, fetchImpl = globalThis.fetch }) {
  if (!token) return { ok: false, error: 'connector-not-connected' };
  if (connectorId === 'github') {
    const res = await fetchImpl('https://api.github.com/user/repos?per_page=20', {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) throw new Error(`GitHub connector failed (${res.status})`);
    const repos = await res.json();
    return { ok: true, connectorId, repos: repos.map((r) => r.full_name) };
  }
  return { ok: false, error: 'connector-action-not-implemented', connectorId };
}
