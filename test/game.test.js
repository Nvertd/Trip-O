import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, reveal, settle, viewFor, links, winningSets, DEAL } from '../docs/game.js';
import { Room } from '../docs/room.js';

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
