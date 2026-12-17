// Mutual-connection logic (Master Blueprint, Phase 2) — pure functions,
// no storage. Persistence (Appwrite collection) comes with the social
// phase; this module is the single source of truth for the RULES and is
// fully unit-tested. Nothing here pretends data is saved.
//
// Rules from the blueprint:
// - Follow sends a request; the other side must accept.
// - Message/call only when BOTH sides follow each other (mutual).
// - If either side unfollows, message/call stop immediately.
// - One-way accepted follow: only status/feed is visible.
// - Block removes follows in both directions and stops everything.
//
// State shape (plain JSON, safe to store later in Appwrite):
//   { follows: [{ from, to, status: 'pending' | 'accepted' }],
//     blocks:  [{ from, to }] }

export function emptyConnections() {
  return { follows: [], blocks: [] };
}

function clone(state) {
  return {
    follows: (state?.follows ?? []).map((f) => ({ ...f })),
    blocks: (state?.blocks ?? []).map((b) => ({ ...b })),
  };
}

const edge = (state, from, to) => state.follows.find((f) => f.from === from && f.to === to);
const isBlocked = (state, a, b) =>
  state.blocks.some((x) => (x.from === a && x.to === b) || (x.from === b && x.to === a));

function fail(state, error) {
  return { ok: false, error, state };
}
function ok(state) {
  return { ok: true, state };
}

export function requestFollow(state, from, to) {
  const next = clone(state);
  if (!from || !to || from === to) return fail(next, 'invalid-users');
  if (isBlocked(next, from, to)) return fail(next, 'blocked');
  if (edge(next, from, to)) return fail(next, 'already-following-or-pending');
  next.follows.push({ from, to, status: 'pending' });
  return ok(next);
}

// `user` accepts the pending request sent by `requester`.
export function acceptFollow(state, user, requester) {
  const next = clone(state);
  const pending = edge(next, requester, user);
  if (!pending || pending.status !== 'pending') return fail(next, 'no-pending-request');
  pending.status = 'accepted';
  return ok(next);
}

export function rejectFollow(state, user, requester) {
  const next = clone(state);
  const pending = edge(next, requester, user);
  if (!pending || pending.status !== 'pending') return fail(next, 'no-pending-request');
  next.follows = next.follows.filter((f) => f !== pending);
  return ok(next);
}

// Unfollow (or cancel a pending request). Removing either direction
// breaks mutuality, so message/call stop at once.
export function unfollow(state, from, to) {
  const next = clone(state);
  if (!edge(next, from, to)) return fail(next, 'not-following');
  next.follows = next.follows.filter((f) => !(f.from === from && f.to === to));
  return ok(next);
}

export function block(state, from, to) {
  const next = clone(state);
  if (!from || !to || from === to) return fail(next, 'invalid-users');
  if (!next.blocks.some((b) => b.from === from && b.to === to)) {
    next.blocks.push({ from, to });
  }
  next.follows = next.follows.filter(
    (f) => !((f.from === from && f.to === to) || (f.from === to && f.to === from)),
  );
  return ok(next);
}

export function unblock(state, from, to) {
  const next = clone(state);
  if (!next.blocks.some((b) => b.from === from && b.to === to)) {
    return fail(next, 'not-blocked');
  }
  next.blocks = next.blocks.filter((b) => !(b.from === from && b.to === to));
  return ok(next);
}

// What `a` may do with `b` right now.
export function connectionStatus(state, a, b) {
  const s = clone(state);
  const blocked = isBlocked(s, a, b);
  const aToB = edge(s, a, b);
  const bToA = edge(s, b, a);
  const following = aToB?.status === 'accepted';
  const followedBy = bToA?.status === 'accepted';
  const mutual = !blocked && following && followedBy;
  return {
    blocked,
    following,
    followedBy,
    pendingOutgoing: aToB?.status === 'pending',
    pendingIncoming: bToA?.status === 'pending',
    mutual,
    canMessage: mutual,
    canCall: mutual,
    // One-way accepted follow sees status/feed only.
    canViewFeed: !blocked && (a === b || following),
  };
}
