import { CHANGES } from '../docs/changes.js';
import { STRINGS, matchLanguage } from '../docs/strings.js';
import { readFileSync } from 'node:fs';
import { FIRST, SECOND, randomName } from '../docs/names.js';
import { stamped } from '../stamp.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, reveal, settle, winsNow, pickSwap, resume, viewFor, links, winningSets, DEAL } from '../docs/game.js';
import { SKILL, PRESETS, TRAITS, skillOf, levelOf, newMind, sawCard, chooseMove, chooseSwap } from '../docs/bot.js';
import { Room, cleanName } from '../docs/room.js';

const rnd = n => Math.floor(Math.random() * n);

test('links follow the 7 rule', () => {
  assert.deepEqual(links(1), [6, 8]);
  assert.deepEqual(links(2), [5, 9]);
  assert.deepEqual(links(4), [3, 11]);
  assert.deepEqual(links(12), [5]);
  assert.deepEqual(links(7), []);
  assert.deepEqual(winningSets([10, 7]), [7]);
  assert.deepEqual(winningSets([9, 1, 2]), [2, 9]);
  assert.equal(winningSets([1, 2, 3]), null);
});

test('random games always finish, conserve cards and never leak', () => {
  for (let r = 0; r < 400; r++) {
    const n = 3 + (r % 4), ids = Array.from({ length: n }, (_, i) => 'p' + i);
    const g = newGame(ids, rnd(n));
    assert.equal(g.middle.length, { 3: 9, 4: 8, 5: 6, 6: 6 }[n]);
    assert.ok(g.seats.every(s => s.hand.length === DEAL[n]));
    let guard = 0;
    while (g.phase !== 'over') {
      assert.ok(++guard < 200000);
      const me = g.seats[g.turn].id;
      assert.equal(reveal(g, ids.find(i => i !== me), { t: 'flip', i: 0 }), false, 'out of turn');
      const before = g.shown.length;
      // Peek at the truth now and then so games end quickly.
      const opts = [];
      g.middle.forEach((c, i) => c && !g.up.includes(i) && opts.push([{ t: 'flip', i }, c]));
      g.seats.forEach(s => { if (s.lo + s.hi < s.hand.length) {
        opts.push([{ t: 'ask', id: s.id, end: 'low' }, s.hand[s.lo]], [{ t: 'ask', id: s.id, end: 'high' }, s.hand.at(-1 - s.hi)]); } });
      const good = opts.filter(o => o[1] === g.shown[0]);
      const pick = good.length && Math.random() < .8 ? good[0] : opts[rnd(opts.length)];
      assert.ok(reveal(g, me, pick[0]));
      assert.equal(g.shown.length, before + 1);
      assert.equal(g.shown.at(-1), pick[1]);
      const v = viewFor(g, me);
      v.seats.forEach(s => assert.equal(s.hand !== undefined, s.id === me));
      v.middle.forEach((c, i) => assert.equal(c, g.middle[i] == null ? null : g.up.includes(i) ? g.middle[i] : 0));
      if (g.phase !== 'turn') {
        assert.equal(reveal(g, me, { t: 'flip', i: 0 }), false, 'locked while settling');
        settle(g);
      }
      const total = g.middle.filter(Boolean).length + g.seats.reduce((a, s) => a + s.hand.length + 3 * s.sets.length, 0);
      assert.equal(total, 36);
    }
    assert.ok(winningSets(g.seats.find(s => s.id === g.winner).sets));
  }
});

test('room: joining, limits, host-only actions, private keys stay private', () => {
  const box = {};
  const room = new Room({ send: (k, m) => (box[k] ??= []).push(m), save() {} });
  const key = i => 'secret-key-number-' + i;
  assert.equal(room.join(key(0), { name: 'x' }), 'missing');
  assert.equal(room.join(key(0), { name: 'A', create: true }), null);
  assert.equal(room.join(key(9), { create: true }), 'taken');
  room.message(key(0), { t: 'start' });
  assert.equal(room.game, null, 'needs three');
  for (let i = 1; i < 6; i++) assert.equal(room.join(key(i), { name: 'P' + i, avatar: 'javascript:1' }), null);
  assert.equal(room.join(key(6), {}), 'full');
  room.message(key(1), { t: 'start' });
  assert.equal(room.game, null, 'host only');
  room.message(key(0), { t: 'kick', id: 'p6' });
  room.message(key(0), { t: 'start' });
  assert.equal(room.game.seats.length, 5);
  assert.equal(room.join(key(7), {}), 'playing');
  assert.ok(!JSON.stringify(box).includes('secret-key') || !JSON.stringify(Object.values(box)).includes('secret-key'));
  assert.equal(room.players[1].avatar, '');
  room.offline(key(0));
  assert.equal(room.host.id, 'p2', 'host role moves on');
  assert.equal(room.join(key(0), { name: 'A' }), null, 'rejoin');
});

test('debug log: off by default, host only, no names or keys', () => {
  for (const debug of [undefined, true]) {
    const box = {};
    const room = new Room({ send: (k, m) => (box[k] ??= []).push(m), save() {}, later: () => () => {} });
    const key = i => 'secret-key-number-' + i;
    for (let i = 0; i < 3; i++) room.join(key(i), { name: 'Secretname' + i, create: i === 0, debug: i === 0 ? debug : true });
    room.message(key(1), { t: 'note', text: 'device\n1x1' });
    room.message(key(0), { t: 'start' });
    const turn = room.players.find(p => p.id === room.game.seats[room.game.turn].id);
    room.message(turn.key, { t: 'flip', i: 0 });
    for (let i = 0; i < 2; i++) room.message(key(i), { t: 'log' });
    assert.ok(!box[key(1)].some(m => m.t === 'log'));
    const log = box[key(0)].find(m => m.t === 'log');
    if (!debug) { assert.equal(log, undefined); assert.equal(room.logs.entries.length, 0); continue; }
    const text = log.entries.flatMap(e => e.lines).join('\n');
    assert.match(text, /p2 device 1x1/);
    assert.match(text, /mid1=\d+/);
    assert.doesNotMatch(text, /Secretname|secret-key/);
  }
});

test('debug log: a new entry after a game ends or a player leaves, not after a reload', () => {
  const room = new Room({ send() {}, save() {}, later: () => () => {} }), key = i => 'secret-key-number-' + i;
  const count = () => room.logs.entries.length;
  for (let i = 0; i < 4; i++) room.join(key(i), { name: 'N' + i, create: i === 0, debug: true });
  room.message(key(0), { t: 'start' });
  room.offline(key(3));
  room.join(key(3), { name: 'N3' });
  assert.equal(count(), 1);
  const g = room.game, winner = g.seats[g.turn].id;
  g.phase = 'hit';
  g.shown = [7, 7, 7]; // three sevens win at once
  room.finish();
  assert.equal(g.phase, 'over');
  assert.match(room.logs.entries[0].lines.at(-1), new RegExp(`win ${winner}`));
  assert.equal(count(), 1, 'the finished game stays the newest until something happens');
  room.message(key(0), { t: 'start' });
  assert.equal(count(), 2);
  assert.match(room.logs.entries[1].lines[0], /^0\.0 here: p1, p2, p3, p4/);
  room.message(key(3), { t: 'leave' });
  room.offline(key(3)); // the connection closes right after
  assert.match(room.logs.entries[1].lines.at(-1), /p4 left$/);
  room.join(key(3), { name: 'N3' });
  assert.equal(count(), 3);
  assert.match(room.logs.entries[2].lines[0], /game turn/);
  room.message(key(0), { t: 'lobby' });
  room.message(key(0), { t: 'start' });
  assert.equal(count(), 4);
  assert.deepEqual(new Room({ send() {}, save() {}, later: () => () => {} }, structuredClone(room.toJSON())).logs.toJSON(), room.logs.toJSON());
});

test('names: English letters and digits only, 12 at most', () => {
  assert.equal(cleanName('  Ro<b>s_a 1! '), 'Robsa1');
  assert.equal(cleanName('小明 Joséゆき🎲２'), 'Jose2');
  assert.equal(cleanName('abcdefghijklmnop'), 'abcdefghijkl');
  assert.equal(cleanName('!!!'), '');
});

test('random names: every pair is a valid name', () => {
  for (const list of [FIRST, SECOND]) assert.equal(new Set(list).size, list.length, 'no repeats');
  for (const a of FIRST) for (const b of SECOND) assert.equal(cleanName(a + b), a + b);
  assert.notEqual(randomName('x'), 'x');
});

test('co-op: every card dealt, secret swaps, shared sets, always finishes', () => {
  for (let r = 0; r < 300; r++) {
    const n = r % 2 ? 6 : 4, ids = Array.from({ length: n }, (_, i) => 'p' + i), teams = ids.map((_, i) => i % (n / 2));
    const g = newGame(ids, rnd(n), teams);
    assert.equal(g.middle.length, 0);
    assert.ok(g.seats.every(s => s.hand.length === 36 / n));
    assert.equal(g.phase, 'swap');
    let guard = 0;
    while (g.phase !== 'over') {
      assert.ok(++guard < 200000);
      if (g.phase === 'swap') {
        const before = g.seats.map(s => [...s.hand]), picks = {};
        assert.equal(reveal(g, g.seats[g.turn].id, { t: 'ask', id: ids[0], end: 'low' }), false, 'no moves during a swap');
        for (const id of Object.keys(g.swap)) {
          if (g.swap?.[id] !== 'wait') { picks[id] = -1; continue; } // the partner already said no
          const v = viewFor(g, id);
          assert.ok(!('p' in v.swap) && v.seats.every(s => s.id === id || s.hand === undefined));
          const s = g.seats.find(x => x.id === id);
          assert.equal(pickSwap(g, id, s.hand.length), false);
          picks[id] = Math.random() < .3 ? -1 : rnd(s.hand.length);
          assert.ok(pickSwap(g, id, picks[id]));
        }
        assert.equal(g.phase, 'results');
        assert.equal(reveal(g, g.seats[g.turn].id, { t: 'ask', id: ids[0], end: 'low' }), false, 'play waits for the results');
        resume(g);
        assert.equal(g.phase, 'turn');
        g.seats.forEach((s, i) => {
          const j = g.seats.findIndex((x, k) => k !== i && x.team === s.team), p = g.seats[j];
          const done = picks[s.id] >= 0 && picks[p.id] >= 0;
          const want = [...before[i]];
          if (done) want[picks[s.id]] = before[j][picks[p.id]];
          assert.deepEqual(s.hand, want.sort((a, b) => a - b));
          assert.equal(s.got, done ? before[j][picks[p.id]] : null);
        });
        continue;
      }
      const me = g.seats[g.turn].id, opts = [];
      g.seats.forEach(s => { if (s.lo + s.hi < s.hand.length)
        opts.push([{ t: 'ask', id: s.id, end: 'low' }, s.hand[s.lo]], [{ t: 'ask', id: s.id, end: 'high' }, s.hand.at(-1 - s.hi)]); });
      const good = opts.filter(o => o[1] === g.shown[0]), team = g.seats[g.turn].team;
      assert.ok(reveal(g, me, (good.length && Math.random() < .8 ? good[0] : opts[rnd(opts.length)])[0]));
      const hit = g.phase === 'hit';
      if (g.phase !== 'turn') settle(g);
      if (hit && g.phase === 'swap') assert.ok(Object.keys(g.swap).every(id => g.seats.find(s => s.id === id).team !== team), 'scoring team does not swap');
      assert.equal(g.seats.reduce((a, s) => a + s.hand.length + 3 * s.sets.length, 0), 36);
    }
    const w = g.seats.find(s => s.id === g.winner);
    assert.ok(winningSets(g.seats.filter(s => s.team === w.team).flatMap(s => s.sets)));
  }
});

test('co-op room: only for 4 or 6, two per team, partners opposite', () => {
  const room = new Room({ send() {}, save: d => JSON.stringify(d), later: () => () => {} });
  const key = i => 'secret-key-number-' + i, say = (i, m) => room.message(key(i), m);
  for (let i = 0; i < 3; i++) room.join(key(i), { name: 'P' + i, create: i === 0 });
  say(0, { t: 'mode', coop: true });
  assert.equal(room.coop, false, 'not with 3');
  room.join(key(3), { name: 'P3' });
  say(1, { t: 'mode', coop: true });
  assert.equal(room.coop, false, 'host only');
  say(0, { t: 'mode', coop: true });
  say(0, { t: 'team', team: 0 }); say(1, { t: 'team', team: 0 }); say(2, { t: 'team', team: 0 });
  assert.equal(room.teams.p3, undefined, 'team is full');
  say(0, { t: 'start' });
  assert.equal(room.game, null, 'everyone needs a team');
  say(2, { t: 'team', team: 1 }); say(3, { t: 'team', team: 1 });
  room.join(key(4), { name: 'P4' });
  say(0, { t: 'team', team: 1 });
  assert.equal(room.teams.p1, 0, 'no teams with 5');
  room.join(key(5), { name: 'P5' });
  say(0, { t: 'shuffle' });
  assert.deepEqual([0, 1, 2].map(x => room.members(x).length), [2, 2, 2]);
  say(0, { t: 'start' });
  const s = room.game.seats;
  assert.ok([0, 1, 2].every(i => s[i].team === s[i + 3].team));
  for (let i = 0; i < 5; i++) say(i, { t: 'swap', i: 0 });
  room.offline(key(5));
  assert.equal(room.game.phase, 'swap');
  room.join(key(5), { name: 'P5' });
  say(5, { t: 'swap', i: -1 });
  assert.equal(room.game.phase, 'results');
  room.offline(key(5));
  room.game.phase = 'over';
  say(0, { t: 'start' });
  assert.equal(room.game, null, 'back to the room when the teams no longer fit');
  say(0, { t: 'start' });
  assert.equal(room.game.coop, false, 'five players play normally');
});

test('build tag is current (run `npm run stamp` if this fails)', () => {
  assert.equal(readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8'), stamped());
});

test('a winning set ends the game at once, any other set waits', () => {
  for (const [had, phase] of [[[2], 'over'], [[1], 'hit']]) {
    let timers = 0;
    const room = new Room({ send() {}, save() {}, later: () => { timers++; return () => {}; } });
    for (let i = 0; i < 3; i++) room.join('secret-key-number-' + i, { name: 'P' + i, create: i === 0 });
    room.message('secret-key-number-0', { t: 'start' });
    const g = room.game, me = g.seats[g.turn];
    me.sets = had;
    g.middle = [9, 9, 9, 4, 5, 6, 8, 10, 11];
    const key = room.players.find(p => p.id === me.id).key;
    for (let i = 0; i < 3; i++) room.message(key, { t: 'flip', i });
    assert.equal(g.phase, phase);
    assert.equal(timers, phase === 'over' ? 0 : 1);
    assert.deepEqual(g.winSets, phase === 'over' ? [2, 9] : null);
  }
  assert.equal(winsNow({ phase: 'turn' }), false);
});

test('co-op teams: leaving, reloading and random draws', () => {
  const room = new Room({ send() {}, save: d => JSON.stringify(d), later: () => () => {} });
  const key = i => 'secret-key-number-' + i, say = (i, m) => room.message(key(i), m), back = i => room.join(key(i), { name: 'P' + i });
  for (let i = 0; i < 4; i++) room.join(key(i), { name: 'P' + i, create: i === 0 });
  say(0, { t: 'mode', coop: true });
  say(1, { t: 'team', team: 0 });
  say(1, { t: 'team', team: null });
  assert.equal(room.teams.p2, undefined, 'can leave a chosen team');
  say(1, { t: 'team', team: 1 });
  room.offline(key(1));
  back(1);
  assert.equal(room.teams.p2, 1, 'reloading keeps the team');

  say(0, { t: 'shuffle' });
  const drawn = { ...room.teams };
  assert.ok(room.locked && room.teamsReady);
  say(2, { t: 'team', team: null });
  say(2, { t: 'team', team: 1 - drawn.p3 });
  assert.deepEqual(room.teams, drawn, 'no leaving or switching a random team');
  room.offline(key(2));
  say(3, { t: 'team', team: null });
  back(2);
  assert.deepEqual(room.teams, drawn, 'nor by reloading');
  assert.ok(room.locked);
  const again = new Room({ send() {}, save() {}, later: () => () => {} }, JSON.parse(JSON.stringify(room.toJSON())));
  assert.deepEqual([again.teams, again.locked], [drawn, true], 'survives a server restart');

  room.offline(key(3)); // leaves for good, and someone new takes the place
  room.join(key(7), { name: 'New' });
  say(0, { t: 'kick', id: 'p4' });
  assert.equal(room.locked, false, 'a changed group may choose again');
  say(0, { t: 'shuffle' });
  say(0, { t: 'mode', coop: false });
  say(0, { t: 'mode', coop: true });
  assert.deepEqual([room.locked, room.teams], [false, {}], 'switching modes starts over');
});

test('co-op: a refusal frees both partners at once, results wait for every team', () => {
  const g = newGame(['a', 'b', 'c', 'd'], 0, [0, 1, 0, 1]);
  const before = g.seats.map(s => [...s.hand]);
  pickSwap(g, 'a', 3);
  pickSwap(g, 'c', -1);
  assert.deepEqual(viewFor(g, 'a').swap, { mine: -1, waiting: ['b', 'd'] }, 'team A is done');
  assert.deepEqual(viewFor(g, 'a').news, { by: 'c', at: 0 }, 'the partner is told at once');
  for (const id of ['b', 'c', 'd']) assert.equal(viewFor(g, id).news, null);
  for (const id of ['a', 'b', 'c', 'd']) assert.deepEqual([viewFor(g, id).results, viewFor(g, id).swapNo], [[], 0], 'no result yet');
  assert.deepEqual(g.seats.map(s => s.hand), before);
  pickSwap(g, 'd', 1);
  pickSwap(g, 'b', 0);
  assert.equal(g.phase, 'results');
  for (const id of ['a', 'b', 'c', 'd']) assert.deepEqual(viewFor(g, id).results, [{ team: 0, ok: false }, { team: 1, ok: true }]);
  assert.deepEqual(g.seats[0].hand, before[0]);
});

test('co-op: everyone learns which teams swapped, nobody learns which cards', () => {
  const g = newGame(['a', 'b', 'c', 'd'], 0, [0, 1, 0, 1]);
  pickSwap(g, 'a', 0); pickSwap(g, 'c', 0); pickSwap(g, 'b', -1);
  for (const id of ['a', 'b', 'c', 'd']) assert.deepEqual(viewFor(g, id).swapped, [0]);
  assert.equal(viewFor(g, 'b').got, null);
  assert.equal(viewFor(g, 'a').got, g.seats[0].got);
});

test('host can end a game at any point, and the others are told', () => {
  const box = {}, timers = [];
  const room = new Room({ send: (k, m) => (box[k] ??= []).push(m), save() {}, later: fn => { const x = { fn, on: true }; timers.push(x); return () => { x.on = false; }; } });
  const key = i => 'secret-key-number-' + i, notices = i => box[key(i)].filter(m => m.t === 'notice');
  for (let i = 0; i < 3; i++) room.join(key(i), { name: 'P' + i, create: i === 0 });
  room.message(key(0), { t: 'start' });
  room.message(key(1), { t: 'lobby' });
  assert.ok(room.game, 'host only');
  room.game.middle = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const turn = room.players.find(p => p.id === room.game.seats[room.game.turn].id).key;
  room.message(turn, { t: 'flip', i: 0 });
  room.message(turn, { t: 'flip', i: 1 });
  assert.equal(room.game.phase, 'miss');
  room.message(key(0), { t: 'lobby' });
  assert.equal(room.game, null);
  assert.ok(timers.every(x => !x.on), 'no countdown left running');
  assert.equal(notices(0).length, 0);
  for (const i of [1, 2]) assert.deepEqual(notices(i), [{ t: 'notice', code: 'ended', name: 'P0' }]);
  room.message(key(0), { t: 'start' });
  assert.ok(room.game, 'a new game can start');
  room.game.phase = 'over';
  room.message(key(0), { t: 'lobby' });
  assert.equal(notices(1).at(-1).code, 'back');
});

test('play is held until the last swap result has been shown', () => {
  const timers = [];
  const room = new Room({ send() {}, save() {}, later: (fn, ms) => { const x = { fn, ms, on: true }; timers.push(x); return () => { x.on = false; }; } });
  const key = i => 'secret-key-number-' + i;
  for (let i = 0; i < 6; i++) room.join(key(i), { name: 'P' + i, create: i === 0 });
  room.message(key(0), { t: 'mode', coop: true });
  room.message(key(0), { t: 'shuffle' });
  room.message(key(0), { t: 'start' });
  for (let i = 0; i < 6; i++) room.message(key(i), { t: 'swap', i: 0 });
  const live = timers.filter(x => x.on);
  assert.equal(room.game.phase, 'results');
  assert.equal(live.length, 1);
  assert.equal(live[0].ms, 3 * 2400 + 2 * 200 + 400);
  const g = room.game, who = room.players.find(p => p.id === g.seats[g.turn].id).key, move = { t: 'ask', id: g.seats[0].id, end: 'low' };
  room.message(who, move);
  assert.equal(g.shown.length, 0, 'too early');
  live[0].fn();
  room.message(who, move);
  assert.equal(g.shown.length, 1);
});

test('a collected set: everyone learns where its cards were, and play waits while they fly', () => {
  const timers = [];
  let room = new Room({ send() {}, save() {}, later: (fn, ms) => { const x = { fn, ms, on: true }; timers.push(x); return () => { x.on = false; }; } });
  const key = i => 'secret-key-number-' + i, live = () => timers.filter(x => x.on).at(-1);
  for (let i = 0; i < 3; i++) room.join(key(i), { name: 'P' + i, create: i === 0 });
  room.message(key(0), { t: 'start' });
  const g = room.game, a = g.seats[g.turn], b = g.seats[(g.turn + 1) % 3], who = id => room.players.find(p => p.id === id).key;
  g.middle = [9, 1, 2, 3, 4, 5, 6, 7, 8];
  a.hand = [2, 3, 4, 5, 6, 7, 8, 9, 12];
  b.hand = [1, 1, 3, 4, 5, 6, 8, 10, 11];
  room.message(who(a.id), { t: 'flip', i: 1 });
  room.message(who(a.id), { t: 'ask', id: b.id, end: 'low' });
  room.message(who(a.id), { t: 'ask', id: b.id, end: 'low' });
  assert.equal(viewFor(g, b.id).taken, null);
  live().fn();
  assert.equal(g.phase, 'collect');
  assert.deepEqual(viewFor(g, b.id).taken, { no: 1, n: 1, by: a.id, at: [{ m: 1 }, { id: b.id, p: 0 }, { id: b.id, p: 1 }] });
  assert.equal(live().ms, 1000);
  room.message(who(b.id), { t: 'flip', i: 0 });
  assert.equal(g.shown.length, 0, 'too early');
  live().fn();
  room.message(who(b.id), { t: 'flip', i: 0 });
  assert.deepEqual(g.shown, [9]);
});

test('people who left never block new ones: the longest away gives up the place', () => {
  const real = Date.now;
  let now = 1000;
  Date.now = () => now;
  try {
    const room = new Room({ send() {}, save() {}, later: () => () => {} });
    const key = i => 'secret-key-number-' + i, join = i => room.join(key(i), { name: 'P' + i, create: i === 0 }), leave = i => { now += 1000; room.offline(key(i)); };
    const here = () => room.players.map(p => p.name + (p.online ? '' : '-')).join(' ');
    for (let i = 0; i < 6; i++) join(i);
    assert.equal(join(6), 'full');
    leave(4); leave(2); leave(5);
    join(4); leave(4); // back and gone again, so now the most recent
    assert.equal(here(), 'P0 P1 P2- P3 P4- P5-', 'they stay listed as offline');
    assert.equal(join(6), null);
    assert.equal(here(), 'P0 P1 P3 P4- P5- P6');
    assert.equal(join(7), null);
    assert.equal(here(), 'P0 P1 P3 P4- P6 P7');
    assert.equal(join(4), null, 'someone still listed gets their own place back');
    assert.equal(join(2), 'full');
  } finally { Date.now = real; }
});

test('co-op: a newcomer can take the team place of someone who left', () => {
  const room = new Room({ send() {}, save() {}, later: () => () => {} });
  const key = i => 'secret-key-number-' + i, say = (i, m) => room.message(key(i), m);
  for (let i = 0; i < 4; i++) room.join(key(i), { name: 'P' + i, create: i === 0 });
  say(0, { t: 'mode', coop: true });
  say(0, { t: 'shuffle' });
  const gone = room.teams.p4;
  room.offline(key(3));
  assert.ok(room.locked, 'a reload changes nothing');
  room.join(key(5), { name: 'New' });
  assert.equal(room.locked, false);
  say(5, { t: 'team', team: gone });
  assert.ok(room.teamsReady);
  assert.equal(room.teams.p4, undefined);
});

test('host: passes to the longest-standing player, and back to the owner on return', () => {
  let room = new Room({ send() {}, save() {}, later: () => () => {} });
  const key = i => 'secret-key-number-' + i, join = i => room.join(key(i), { name: 'P' + i, create: i === 0 }), host = () => room.host.name;
  for (let i = 0; i < 5; i++) join(i);
  room.offline(key(0));
  assert.equal(host(), 'P1');
  room.offline(key(1));
  assert.equal(host(), 'P2');
  join(1);
  assert.equal(host(), 'P1', 'came back to their own place in the order');
  join(0);
  assert.equal(host(), 'P0');

  room.offline(key(0)); // a whole game is played without the owner
  room.message(key(1), { t: 'start' });
  assert.equal(room.players.length, 4);
  room = new Room({ send() {}, save() {}, later: () => () => {} }, JSON.parse(JSON.stringify(room.toJSON())));
  room.message(key(1), { t: 'lobby' });
  assert.equal(room.join(key(0), { name: 'P0' }), null);
  assert.equal(host(), 'P0', 'still the owner after joining again, even across a server restart');

  room.offline(key(0));
  room.message(key(1), { t: 'kick', id: room.players.find(p => p.key === key(0)).id });
  room.join(key(0), { name: 'P0' });
  assert.equal(host(), 'P1', 'removing the owner hands the room over');
});

test('the game pauses while anyone is away and carries on when they are back', () => {
  const room = new Room({ send() {}, save() {}, later: () => () => {} });
  const key = i => 'secret-key-number-' + i;
  for (let i = 0; i < 4; i++) room.join(key(i), { name: 'P' + i, create: i === 0 });
  room.message(key(0), { t: 'start' });
  const g = room.game, seat = g.seats[g.turn].id, mover = room.players.find(p => p.id === seat).key, other = room.players.find(p => p.id !== seat && p.key !== key(0)).key;
  g.middle = [1, 1, 2, 3, 4, 5, 6, 8];
  room.message(mover, { t: 'flip', i: 0 });
  room.offline(other);
  assert.equal(room.paused, true);
  room.message(mover, { t: 'flip', i: 1 });
  assert.deepEqual([g.shown, g.turn], [[1], g.seats.findIndex(s => s.id === seat)], 'nothing moves');
  room.join(other, { name: 'back' });
  assert.equal(room.paused, false);
  room.message(mover, { t: 'flip', i: 1 });
  assert.deepEqual(g.shown, [1, 1], 'the same turn goes on');
  room.offline(other);
  room.message(key(0), { t: 'lobby' });
  assert.equal(room.game, null, 'the host can stop waiting');
});

// Runs a room by hand: timers fire one at a time, in order of when they are due.
function clockwork() {
  let now = 0, timers = [];
  const box = [];
  const room = new Room({ send: (key, m) => box.push([key, m]), save: d => JSON.stringify(d), later: (fn, ms) => { const t = { fn, at: now + ms }; timers.push(t); return () => { timers = timers.filter(x => x !== t); }; } });
  const tick = () => { const t = timers.sort((a, b) => a.at - b.at).shift(); if (!t) return false; now = t.at; t.fn(); return true; };
  return { room, tick, box };
}
const human = 'secret-key-number-1';

test('bots: the host adds and removes them, sets the level, and people come first', () => {
  const { room, box } = clockwork(), say = (m, k = human) => room.message(k, m);
  room.join(human, { name: 'A', create: true });
  room.join('secret-key-number-2', { name: 'B' });
  say({ t: 'bot' }, 'secret-key-number-2');
  assert.equal(room.players.length, 2, 'host only');
  for (let i = 0; i < 6; i++) say({ t: 'bot' });
  assert.equal(room.players.length, 6);
  assert.equal(new Set(room.players.map(p => p.name)).size, 6);
  assert.equal(room.join('secret-key-number-3', { name: 'C' }), null, 'a bot makes room');
  assert.equal(room.players.filter(p => p.bot).length, 3);
  say({ t: 'kick', id: room.players.find(p => p.bot).id });
  assert.equal(room.players.length, 5);
  for (const level of [0, 6, 2.5, '4']) say({ t: 'level', level });
  assert.equal(room.level, 3);
  say({ t: 'level', level: 5 });
  assert.equal(room.level, 5);
  assert.ok(!box.some(([key]) => key.startsWith('bot-')), 'nothing is sent to a bot');
  assert.equal(room.join('bot-p3', {}), 'bad', 'nobody can sit down as a bot');
  for (const k of [human, 'secret-key-number-2', 'secret-key-number-3']) room.offline(k);
  assert.equal(room.host, undefined, 'a bot is never the host');
});

test('bots: play whole games in a room, alone and in teams, at every level', () => {
  for (const [bots, coop] of [[2, false], [5, false], [3, true], [5, true]]) for (let level = 1; level <= 5; level++) {
    const { room, tick, box } = clockwork(), say = m => room.message(human, m);
    room.join(human, { name: 'A', create: true });
    for (let i = 0; i < bots; i++) say({ t: 'bot' });
    say({ t: 'level', level });
    if (coop) { say({ t: 'mode', coop: true }); say({ t: 'team', team: 1 }); }
    say({ t: 'start' });
    const g = room.game, me = room.players[0].id, mind = newMind();
    assert.equal(g.coop, coop);
    if (coop) assert.ok([0, 1].every(t => g.seats.filter(s => s.team === t).length === 2));
    let guard = 0;
    while (g.phase !== 'over') {
      assert.ok(++guard < 20000, 'finishes');
      if (g.phase === 'swap' && g.swap[me] === 'wait') say({ t: 'swap', i: guard % 3 ? 0 : -1 });
      else if (g.phase === 'turn' && g.seats[g.turn].id === me) say(chooseMove(viewFor(g, me), me, mind, SKILL[3], []).move);
      else assert.ok(tick(), 'someone always moves');
    }
    assert.ok(!box.some(([, m]) => m.minds || m.game?.minds), 'what bots remember stays on the server');
    if (coop) { say({ t: 'lobby' }); assert.ok(room.players.every(p => !p.bot || room.teams[p.id] === undefined), 'bots free their places for people'); }
  }
});

test('bots: traits can be set one by one, and a level is a preset of them', () => {
  const { room, box } = clockwork(), say = (m, k = human) => room.message(k, m), other = 'secret-key-number-2';
  room.join(human, { name: 'A', create: true });
  room.join(other, { name: 'B' });
  say({ t: 'bot' });
  assert.deepEqual(room.traits, PRESETS[3]);
  for (const m of [{ name: 'memory', value: 11 }, { name: 'memory', value: 1.5 }, { name: 'constructor', value: 1 }]) say({ t: 'trait', ...m });
  say({ t: 'trait', name: 'memory', value: 0 }, other);
  assert.equal(levelOf(room.traits), 3, 'only the host, only real traits and values');
  say({ t: 'trait', name: 'memory', value: 10 });
  assert.equal(levelOf(room.traits), null);
  assert.equal(box.at(-1)[1].traits.memory, 10);
  assert.equal(PRESETS[3].memory, 6, 'presets never change');
  assert.equal(new Room({ send() {}, save() {}, later: () => () => {} }, JSON.parse(JSON.stringify(room))).traits.memory, 10);
  for (const [name, value] of Object.entries(PRESETS[5])) say({ t: 'trait', name, value });
  assert.equal(room.level, 5, 'ending up on a preset counts as that level');
  say({ t: 'level', level: 2 });
  assert.deepEqual(room.traits, PRESETS[2]);
  for (const value of [0, 10]) for (const n of Object.values(skillOf(Object.fromEntries(TRAITS.map(k => [k, value]))))) assert.ok(Number.isFinite(n));
});

test('bots: stop while someone is away, and carry on after a server restart', () => {
  const { room, tick } = clockwork(), say = m => room.message(human, m);
  room.join(human, { name: 'A', create: true });
  say({ t: 'bot' }); say({ t: 'bot' });
  say({ t: 'start' });
  room.game.turn = room.game.seats.findIndex(s => s.id !== room.players[0].id);
  room.push();
  room.offline(human);
  assert.equal(tick(), false);
  const next = [], again = new Room({ send() {}, save() {}, later: fn => { next.push(fn); return () => {}; } }, JSON.parse(JSON.stringify(room)));
  assert.equal(next.length, 0);
  again.join(human, { name: 'A' });
  assert.equal(next.length, 1);
  next[0]();
  assert.equal(again.game.shown.length, 1);
});

test('bots: never use a hidden card, take a sure win, and forget only below level 5', () => {
  const dice = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let r = 0; r < 60; r++) {
    const teams = r % 2 ? [0, 1, 0, 1] : null, a = newGame(['a', 'b', 'c', 'd'], 0, teams), b = structuredClone(a);
    // The same table to player a, but with every hidden card dealt again.
    const pool = [...b.middle, ...b.seats.slice(1).flatMap(s => s.hand)].sort(() => Math.random() - .5);
    b.middle = b.middle.map(() => pool.pop());
    for (const s of b.seats.slice(1)) s.hand = s.hand.map(() => pool.pop()).sort((x, y) => x - y);
    const go = g => (teams ? chooseSwap(viewFor(g, 'a'), 'a', newMind(dice(5)), SKILL[1 + r % 5], dice(r + 1)) : chooseMove(viewFor(g, 'a'), 'a', newMind(dice(5)), SKILL[1 + r % 5], [], dice(r + 1)));
    assert.deepEqual(go(a), go(b));
  }
  const g = newGame(['a', 'b', 'c'], 0);
  Object.assign(g, { middle: [7, 2, 7, 4, 5, 6, 8, 9, 10] });
  g.seats[0].hand = [1, 1, 2, 3, 5, 6, 9, 10, 11];
  g.seats[1].hand = [1, 3, 4, 5, 6, 8, 11, 12, 12];
  g.seats[2].hand = [2, 3, 4, 7, 8, 9, 10, 11, 12];
  g.middle[1] = 7; g.seats[2].hand[3] = 2; g.seats[2].hand.sort((x, y) => x - y);
  const mind = newMind();
  for (const i of [0, 1, 2]) sawCard(mind, SKILL[5], { m: i }, 7, false);
  while (g.phase === 'turn') assert.ok(reveal(g, 'a', chooseMove(viewFor(g, 'a'), 'a', mind, SKILL[5], mind.facts).move));
  assert.deepEqual(g.shown, [7, 7, 7]);
});

test('change log: newest first, and complete in every language', () => {
  const dates = CHANGES.map(c => c.date);
  assert.deepEqual(dates, [...new Set(dates)].sort().reverse());
  for (const x of CHANGES.flatMap(c => c.items)) {
    for (const tag of Object.keys(STRINGS)) assert.ok(x[tag], x.en + ' ' + tag);
    assert.match(x.build, /^([0-9a-f]{7})?$/, x.en + ': run `npm run stamp`');
  }
});

test('every language has every text, with the same blanks to fill in', () => {
  const app = readFileSync(new URL('../docs/app.js', import.meta.url), 'utf8');
  const blanks = s => [...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
  const keys = Object.keys(STRINGS.en).sort();
  for (const [name, text] of Object.entries(STRINGS)) {
    assert.deepEqual(Object.keys(text).sort(), keys, name);
    for (const k of keys) if (k !== 'rules') assert.deepEqual(blanks(text[k]), blanks(STRINGS.en[k]), `${name} ${k}`);
    assert.equal(text.rules.length, STRINGS.en.rules.length);
    assert.match(text.tribute, /\{game\}[^]*\{maker\}[^]*\{claude\}/, 'the credit line is built in this order');
  }
  for (const [, k] of app.matchAll(/\bt\('(\w+)'/g)) if (!k.endsWith('_')) assert.ok(k in STRINGS.en, 'missing text ' + k);
  assert.deepEqual(['zh-TW', 'zh-Hant-HK', 'ja-JP', 'en-GB', 'fr'].map(matchLanguage), ['zh-Hant', 'zh-Hant', 'ja', 'en', null]);
});
