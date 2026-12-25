// The rules of Buccaneer Bay's treasure hunt (js/piratehoard.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as H from '../js/piratehoard.js';
import { villageLayout } from '../js/villagemaps.js';
import { addDays } from '../js/logic.js';

const DAY = '2027-03-01';
const kid = (id = 'a') => ({ id, name: id.toUpperCase() });
const play = (log, k, day, patch, others = []) => { log[day] ||= {}; log[day][k.id] ||= {}; return H.dig(log[day][k.id], k, day, patch, { log, others }); };

test('every patch is dry, open ground the buddy can stand on', () => {
  const L = villageLayout('bg-pirate');
  for (const p of H.PATCHES) { assert.ok(!L.blocked(p.x, p.y, 3), p.id); assert.ok(!L.inWater(p.x, p.y, 5), `${p.id} is wet`); }
  assert.equal(new Set(H.PATCHES.map((p) => p.riddle)).size, 12);
});

test('fourteen chests give fourteen different loots, the hat last, then doubloons', () => {
  const log = {}; const k = kid(); const got = [];
  for (let i = 0; i < 16; i += 1) { const d = addDays(DAY, i); const c = H.chestPatch('a', d); if (i) assert.notEqual(c, H.chestPatch('a', addDays(d, -1))); const r = play(log, k, d, c); assert.ok(r.chest && r.clean); got.push(r.id); }
  assert.equal(new Set(got.slice(0, 14)).size, 14); assert.equal(got[13], 'hat'); assert.deepEqual(got.slice(14), ['gold', 'gold']);
  assert.deepEqual(H.cleanRow(log, 'a'), [16, 16]); assert.equal(H.rankOf(H.lootFound(log, 'a').length), 'Captain');
  assert.match(H.postPages(log, k, addDays(DAY, 16)).join(' '), /Captain, day 3/);
});

test('three wrong digs: the parrot shows the patch, and only that one can be dug', () => {
  const log = {}; const k = kid(); const c = H.chestPatch('a', DAY); const wrong = H.PATCHES.map((p) => p.id).filter((id) => id !== c);
  const first = play(log, k, DAY, wrong[0]); assert.ok(H.gagOf(first.gag)); assert.ok(['hot', 'warm', 'cold'].includes(first.says));
  assert.equal(play(log, k, DAY, wrong[0]), null); // not twice
  assert.ok(['hot', 'warmer', 'colder'].includes(play(log, k, DAY, wrong[1]).says)); play(log, k, DAY, wrong[2]);
  assert.equal(H.huntToday(log, 'a', DAY).shown, true); assert.equal(play(log, k, DAY, wrong[3]), null);
  const r = play(log, k, DAY, c); assert.ok(r.chest); assert.equal(r.clean, false); assert.equal(play(log, k, DAY, wrong[3]), null);
});

test('the digs left over after the chest can still find jokes', () => {
  const log = {}; const k = kid(); const c = H.chestPatch('a', DAY); play(log, k, DAY, c);
  const other = H.PATCHES.map((p) => p.id).filter((id) => id !== c); for (let i = 0; i < 3; i += 1) assert.ok(play(log, k, DAY, other[i])); assert.equal(play(log, k, DAY, other[3]), null);
  assert.equal(H.huntToday(log, 'a', DAY).id, H.chestLoot(log, 'a', DAY));
});

test('a joke buried today waits for a sibling tomorrow, and the score counts it', () => {
  const log = {}; const a = kid('a'); const b = kid('b'); const t = addDays(DAY, 1); const patch = H.PATCHES.map((p) => p.id).find((id) => id !== H.chestPatch('b', t));
  assert.equal(H.canBury(log, a, DAY), false); play(log, a, DAY, H.chestPatch('a', DAY)); assert.equal(H.canBury(log, a, DAY), true);
  assert.equal(H.bury(a, DAY, patch, 'hole'), false); // not in the collection yet
  assert.equal(H.bury(a, DAY, patch, 'water'), true); assert.equal(H.canBury(log, a, DAY), false);
  assert.equal(H.jokesToday('b', DAY, [a])[patch]?.from.id === 'a', false);
  assert.deepEqual(H.jokesToday('b', t, [a]), { [patch]: { gag: 'water', from: { id: 'a', name: 'A' } } });
  const r = play(log, b, t, patch, [a]); assert.equal(r.from.id, 'a'); assert.deepEqual(H.jokeScore(a, [b]), { got: 1, gotMe: 0 }); assert.deepEqual(H.jokeScore(b, [a]), { got: 0, gotMe: 1 });
  assert.deepEqual(Object.values(H.jokesToday('b', addDays(DAY, 5), [a])).map((j) => j.from.id), ['tony']); // old jokes are gone
});

test('the words fit: no long dashes, short riddles, everything said', () => {
  const all = [...H.PATCHES.map((p) => p.riddle), ...H.LOOT.flatMap((l) => [l.name, l.shout, l.text]), ...H.GAGS.flatMap((g) => [g.name, g.say])];
  for (const s of all) assert.ok(!/[\u2013\u2014]/.test(s) && s.length < 150, s);
  assert.equal(H.heapPages([]).length, 1); assert.equal(H.heapPages(['hat', 'socks']).length, 3);
});
