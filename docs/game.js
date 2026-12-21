// Pure rules. No networking, timers or DOM.
export const DEAL = { 3: 9, 4: 7, 5: 6, 6: 5 };
export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 6;

// Two numbers are linked when they add up to 7 or differ by 7.
export const links = n =>
  Array.from({ length: 12 }, (_, i) => i + 1).filter(m => m + n === 7 || Math.abs(m - n) === 7);

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32 * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function newGame(ids, first = 0) {
  const deck = shuffle(Array.from({ length: 36 }, (_, i) => (i % 12) + 1));
  const size = DEAL[ids.length];
  // lo / hi: how many cards are currently face up at each end of the sorted hand.
  const seats = ids.map(id => ({
    id, hand: deck.splice(0, size).sort((a, b) => a - b), lo: 0, hi: 0, sets: [],
  }));
  return { seats, middle: deck, up: [], turn: first, shown: [], phase: 'turn', winner: null, winSets: null };
}

// Returns true if the move was legal and has been applied.
export function reveal(g, playerId, move) {
  if (g.phase !== 'turn' || g.seats[g.turn].id !== playerId) return false;
  let n;
  if (move.t === 'flip') {
    const i = move.i;
    if (!Number.isInteger(i) || g.middle[i] == null || g.up.includes(i)) return false;
    g.up.push(i);
    n = g.middle[i];
  } else if (move.t === 'ask') {
    const s = g.seats.find(x => x.id === move.id);
    if (!s || s.lo + s.hi >= s.hand.length) return false;
    if (move.end === 'low') n = s.hand[s.lo++];
    else if (move.end === 'high') n = s.hand[s.hand.length - 1 - s.hi++];
    else return false;
  } else return false;
  g.shown.push(n);
  if (n !== g.shown[0]) g.phase = 'miss';
  else if (g.shown.length === 3) g.phase = 'hit';
  return true;
}

export function winningSets(sets) {
  if (sets.includes(7)) return [7];
  for (const a of sets) for (const b of links(a)) if (sets.includes(b)) return [a, b].sort((x, y) => x - y);
  return null;
}

// Ends the turn: collect a full set or put everything back, then pass play on.
export function settle(g) {
  if (g.phase === 'over') return;
  const hit = g.phase === 'hit';
  if (hit) {
    g.middle = g.middle.map((n, i) => (g.up.includes(i) ? null : n));
    for (const s of g.seats) s.hand = s.hand.slice(s.lo, s.hand.length - s.hi);
    g.seats[g.turn].sets.push(g.shown[0]);
  }
  for (const s of g.seats) s.lo = s.hi = 0;
  g.up = [];
  g.shown = [];
  const won = hit && winningSets(g.seats[g.turn].sets);
  if (won) {
    g.phase = 'over';
    g.winner = g.seats[g.turn].id;
    g.winSets = won;
  } else {
    g.phase = 'turn';
    g.turn = (g.turn + 1) % g.seats.length;
  }
}

// What one player is allowed to know. Hidden cards are never included.
export function viewFor(g, id) {
  return {
    phase: g.phase, turn: g.seats[g.turn].id, winner: g.winner, winSets: g.winSets, shown: g.shown,
    middle: g.middle.map((n, i) => (n == null ? null : g.up.includes(i) ? n : 0)), // 0 = face down
    seats: g.seats.map(s => ({
      id: s.id, sets: s.sets, count: s.hand.length,
      low: s.hand.slice(0, s.lo), high: s.hand.slice(s.hand.length - s.hi),
      hand: s.id === id ? s.hand : undefined,
    })),
  };
}
