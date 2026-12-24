// The workshop's materials (js/craftmats.js): what each map gives, the jars (with what chores found,
// chorefinds.js), the starter bag, and how the jars sync between two devices. The finds themselves
// are tested in chorefinds.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MATERIALS, matById, openMaterials, mapMaterial, jar, jars, jarTotal, addMaterial, matIcon, useMaterial, swapTargets,
  SWAP_GIVE, STARTER_BAGS, STARTER_FIRST, starterDay, startStarter, bagLeft, bagTotal, bagPick, chestMaterial, mapMaterials, claimWeek, claimedWeek,
  canGive, giveOut, giftEntry, receiveGift, recentGifts,
} from '../js/craftmats.js';
import { ICON_NAMES } from '../js/iconart.js';
import { splitState, migrate, planWrites, diffDocs, AddTo, Increase, DELETE } from '../js/store.js';

/** A seeded random source (mulberry32), so the rates below are the same every run. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** A random source that answers the given numbers in turn. */
const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };

test('nine materials, and every squad\'s map material can be found', () => {
  assert.equal(MATERIALS.length, 9);
  assert.deepEqual(MATERIALS.map((m) => m.id), ['wood', 'stone', 'clay', 'iron', 'ember', 'seaglass', 'starmetal', 'vine', 'prism']);
  assert.deepEqual(openMaterials().map((m) => m.id), MATERIALS.map((m) => m.id));
  assert.equal(matById('starmetal').name, 'Star Metal');
  for (const m of MATERIALS) assert.ok(ICON_NAMES.includes(matIcon(m.id)), `${m.id} has an icon`);
});

test('each map gives its own material', () => {
  assert.equal(mapMaterial('bg-space'), 'starmetal');
  assert.equal(mapMaterial('bg-galaxy'), 'starmetal');
  assert.equal(mapMaterial('bg-volcano'), 'ember');
  assert.equal(mapMaterial('bg-sunset'), 'ember');
  assert.equal(mapMaterial('bg-ocean'), 'seaglass');
  assert.equal(mapMaterial('bg-fjord'), 'seaglass');
  assert.equal(mapMaterial('bg-keys'), 'seaglass');
  assert.equal(mapMaterial('bg-meadow'), 'vine');
  assert.equal(mapMaterial('bg-rainforest'), 'vine');
  assert.equal(mapMaterial('bg-castle'), 'iron');
  assert.equal(mapMaterial('bg-west'), 'iron');
  assert.equal(mapMaterial('bg-zion'), 'iron', 'iron is what paints the cliffs red');
  for (const map of ['bg-rainbow', 'bg-nowhere']) {
    assert.equal(mapMaterial(map), null, `${map}: no material of its own`);
  }
});

test('the jars: got minus used, never below nothing; bad counts read as none', () => {
  const kid = { craft: { got: { clay: 5, ember: 2, wood: 'x' }, used: { clay: 3, ember: 4 } } };
  assert.equal(jar(kid, 'clay'), 2);
  assert.equal(jar(kid, 'ember'), 0);
  assert.equal(jar(kid, 'wood'), 0);
  assert.equal(jar({}, 'clay'), 0);
  assert.equal(addMaterial(kid, 'clay', 2), 4);
  assert.equal(kid.craft.got.clay, 7);
  assert.equal(addMaterial(kid, 'nonesuch'), 0, 'not a material');
  assert.equal(kid.craft.got.nonesuch, undefined);
  assert.equal(addMaterial({}, 'prism'), 1);
});

test('the jars count what chores found, bag draws too; bad entries count nothing', () => {
  const kid = { craft: { got: { clay: 1 }, used: { clay: 2, wood: 1 }, chore: {
    '2026-12-21|t1': { m: ['clay', 'prism'] },
    '2026-12-21|t2': { s: ['clay', 'starmetal'], pg: 'oak-robin' },
    '2026-12-22|t1': { m: ['wood'], s: ['clay'] },
    '2026-12-22|t2': { pg: 'oak-deer' },
    '2026-12-22|t3': { m: 'clay', s: null },
    '2026-12-22|t4': null,
  } } };
  assert.equal(jar(kid, 'clay'), 1 + 3 - 2);
  assert.equal(jar(kid, 'starmetal'), 1);
  assert.equal(jar(kid, 'prism'), 1);
  assert.equal(jar(kid, 'wood'), 0, 'one found, one used');
  assert.equal(jarTotal(kid), 4);
  assert.equal(useMaterial(kid, 'clay', 1), 1, 'what chores found can be used like any other');
});

// ---- sync: two devices fill one kid's jars ----

function applyFields(doc, fields) {
  const out = structuredClone(doc);
  for (const [path, v] of fields) {
    let at = out;
    for (const k of path.slice(0, -1)) at = (at[k] = at[k] && typeof at[k] === 'object' ? at[k] : {});
    const last = path.at(-1);
    if (v === DELETE) delete at[last];
    else if (v instanceof AddTo) at[last] = [...new Set([...(at[last] || []), ...v.items])];
    else if (v instanceof Increase) at[last] = (at[last] || 0) + v.by;
    else at[last] = structuredClone(v);
  }
  return out;
}
const mk = (kid) => splitState(migrate({ kids: [{ id: 'k1', name: 'Ed', tasks: [], buddy: { species: 'fox', outfit: {} }, ...kid }], log: {} }));
const fieldsOf = (before, after) => planWrites(diffDocs(before, after), before, after).find((w) => w.path === 'kids/k1')?.fields || [];

test('two devices adding to one jar at once both count', () => {
  const start = mk({ craft: { got: { clay: 2 }, guides: { 'pixel-buddy': { d: '2026-12-16' } } } });
  let server = structuredClone(start.kids.k1);
  const tablet = mk({ craft: { got: { clay: 3 }, guides: { 'pixel-buddy': { d: '2026-12-16' } } } });
  const sentT = fieldsOf(start, tablet);
  assert.deepEqual(sentT, [[['craft', 'got', 'clay'], new Increase(1)]], 'a find goes as an increase');
  server = applyFields(server, sentT);
  const phone = mk({ craft: { got: { clay: 3, ember: 1 }, guides: { 'pixel-buddy': { d: '2026-12-16' } } } });
  server = applyFields(server, fieldsOf(start, phone));
  assert.deepEqual(server.craft.got, { clay: 4, ember: 1 }, 'both finds are in the jar');
  assert.deepEqual(server.craft.guides, { 'pixel-buddy': { d: '2026-12-16' } }, 'nothing else changed');
});

test('a first chore find on a kid with no craft yet sends just that chore\'s entry', () => {
  const start = mk({});
  const after = mk({ craft: { chore: { '2026-12-21|t1': { m: ['wood'] } } } });
  assert.deepEqual(fieldsOf(start, after), [[['craft', 'chore', '2026-12-21|t1'], { m: ['wood'] }]]);
});

test('two devices claiming the same chore count it once; two chores on two devices both count', () => {
  const start = mk({ craft: { got: { clay: 1 }, chore: { '2026-12-21|t0': { m: ['wood'] } } } });
  let server = structuredClone(start.kids.k1);
  const e1 = { s: ['clay'] };
  const tablet = mk({ craft: { got: { clay: 1 }, chore: { '2026-12-21|t0': { m: ['wood'] }, '2026-12-21|t1': e1 } } });
  server = applyFields(server, fieldsOf(start, tablet));
  // the station, before it heard from the tablet: the same chore, and one more
  const station = mk({ craft: { got: { clay: 1 }, chore: { '2026-12-21|t0': { m: ['wood'] }, '2026-12-21|t1': e1, '2026-12-21|t2': { m: ['stone'] } } } });
  const sent = fieldsOf(start, station);
  assert.deepEqual(sent.map(([p]) => p.join('.')).sort(), ['craft.chore.2026-12-21|t1', 'craft.chore.2026-12-21|t2'], 'one field per chore');
  server = applyFields(server, sent);
  assert.deepEqual([jar(server, 'clay'), jar(server, 'wood'), jar(server, 'stone')], [2, 1, 1], 'the chore found on both counts once');
});

test('a swap: three of one kind for one of another, never for a Prism', () => {
  assert.equal(SWAP_GIVE, 3);
  assert.deepEqual(swapTargets('clay'), ['wood', 'stone', 'iron', 'ember', 'seaglass', 'starmetal', 'vine']);
  assert.deepEqual(swapTargets('prism'), ['wood', 'stone', 'clay', 'iron', 'ember', 'seaglass', 'starmetal', 'vine']);
  const kid = { craft: { got: { clay: 4 } } };
  assert.equal(useMaterial(kid, 'clay', SWAP_GIVE), 1);
  addMaterial(kid, 'ember', 1);
  assert.deepEqual([jar(kid, 'clay'), jar(kid, 'ember'), jarTotal(kid)], [1, 1, 2]);
  assert.equal(useMaterial(kid, 'clay', 5), 0, 'never more than the jar holds');
  assert.deepEqual(kid.craft.used, { clay: 4 });
  assert.equal(useMaterial(kid, 'gold', 1), 0, 'not a material');
});

test('a swap on one device and a find on another both count', () => {
  const start = mk({ craft: { got: { clay: 4 } } });
  let server = structuredClone(start.kids.k1);
  const tablet = mk({ craft: { got: { clay: 4, ember: 1 }, used: { clay: 3 } } });
  server = applyFields(server, fieldsOf(start, tablet));
  const phone = mk({ craft: { got: { clay: 5 } } });
  server = applyFields(server, fieldsOf(start, phone));
  assert.deepEqual(server.craft, { got: { clay: 5, ember: 1 }, used: { clay: 3 } });
  assert.equal(jar(server, 'clay'), 2);
});

test('the starter week: a bag of exactly one squad, the first trooper first, counted from the chores\' entries', () => {
  const kid = { id: 'k', craft: {} };
  const day = '2026-12-21';
  const next = (d, n) => { const t = new Date(`${d}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  assert.equal(starterDay(kid, day), 0);
  assert.equal(bagPick(kid), null, 'no bag before a squad is picked');
  assert.ok(startStarter(kid, 'rangers', day));
  assert.ok(!startStarter(kid, 'ember', day), 'picked once');
  assert.deepEqual(bagLeft(kid), STARTER_BAGS.rangers);
  assert.equal(bagTotal(kid), 25);
  assert.equal(starterDay(kid, day), 1);
  assert.equal(starterDay(kid, next(day, 6)), 7);
  assert.equal(starterDay(kid, next(day, 7)), 0);
  // draws kept in a chore's s part leave the bag; the first five are the rifleman's
  kid.craft.chore = {};
  const rnd = seeded(7);
  for (let i = 0; i < 25; i += 1) {
    const id = bagPick(kid, rnd);
    assert.ok(id, `draw ${i + 1}`);
    kid.craft.chore[`${day}|t${i}`] = { s: [id] };
    if (i === 4) assert.deepEqual(Object.values(kid.craft.chore).map((e) => e.s[0]), STARTER_FIRST.rangers);
  }
  assert.equal(bagTotal(kid), 0);
  assert.equal(bagPick(kid, rnd), null, 'an empty bag gives nothing');
  assert.deepEqual(jars(kid), { wood: 2, stone: 2, clay: 10, iron: 0, ember: 0, seaglass: 0, starmetal: 11, vine: 0, prism: 0 });
});

test('draws games made from the bag before chores found things still count', () => {
  const kid = { id: 'k', craft: { starter: { sq: 'ember', d: '2026-12-20' }, sbag: { clay: 3, ember: 2 }, got: { clay: 3, ember: 2 } } };
  assert.equal(bagTotal(kid), 20);
  kid.craft.chore = { '2026-12-21|t1': { s: ['clay'] }, '2026-12-21|t2': { m: ['prism'] } };
  assert.equal(bagTotal(kid), 19, 'a Prism is not from the bag');
  assert.equal(bagLeft(kid).clay, 10 - 4);
  assert.equal(jar(kid, 'clay'), 4);
});

test('a chest\'s material, and a chore week\'s pick once a week', () => {
  assert.equal(chestMaterial('wood', 'bg-space'), null);
  assert.equal(chestMaterial('silver', 'bg-space'), 'starmetal');
  assert.equal(chestMaterial('gold', 'bg-sunset'), 'ember');
  assert.deepEqual(mapMaterials(), ['iron', 'ember', 'seaglass', 'starmetal', 'vine']);
  assert.equal(chestMaterial('silver', 'bg-fjord'), 'seaglass');
  assert.equal(chestMaterial('gold', 'bg-meadow', () => 0.1), 'vine');
  assert.equal(chestMaterial('gold', 'bg-rainbow', () => 0.1), 'iron', 'a map without its own: any of them');
  assert.equal(chestMaterial('gold', 'bg-rainbow', () => 0.5), 'seaglass');
  assert.equal(chestMaterial('gold', 'bg-rainbow', () => 0.9), 'vine');
  const kid = { craft: {} };
  assert.ok(!claimWeek(kid, '2026-12-14', 'prism'), 'never a Prism');
  assert.ok(!claimWeek(kid, '2026-12-14', 'clay'), 'a map material');
  assert.ok(claimWeek(kid, '2026-12-14', 'ember'));
  assert.ok(claimedWeek(kid, '2026-12-14'));
  assert.ok(!claimWeek(kid, '2026-12-14', 'starmetal'), 'once a week');
  assert.equal(jar(kid, 'ember'), 1);
});

test('a gift: one material a day to a brother or sister, and a note on theirs', () => {
  const ava = { id: 'a', craft: { got: { clay: 2, prism: 1 } } };
  const ben = { id: 'b', craft: {} };
  assert.ok(canGive(ava, '2026-12-21'));
  assert.ok(!giveOut(ava, 'ember', 'b', '2026-12-21'), 'not one she has');
  assert.ok(!giveOut(ava, 'clay', '', '2026-12-21'), 'to someone');
  assert.ok(giveOut(ava, 'clay', 'b', '2026-12-21'));
  assert.deepEqual(ava.craft.gave, { d: '2026-12-21', to: 'b', m: 'clay' });
  assert.equal(jar(ava, 'clay'), 1);
  assert.ok(!canGive(ava, '2026-12-21') && !giveOut(ava, 'clay', 'b', '2026-12-21'), 'one a day');
  assert.ok(receiveGift(ben, 'clay', 'g1', giftEntry('a', 'clay', '2026-12-21')));
  assert.ok(!receiveGift(ben, 'clay', 'g1', giftEntry('a', 'clay', '2026-12-21')), 'a gift lands once');
  assert.equal(jar(ben, 'clay'), 1);
  assert.ok(canGive(ava, '2026-12-22') && giveOut(ava, 'prism', 'b', '2026-12-22'), 'the next day, even a Prism');
  receiveGift(ben, 'prism', 'g2', giftEntry('a', 'prism', '2026-12-22'));
  assert.deepEqual(recentGifts(ben, '2026-12-22').map((g) => [g.key, g.from, g.m]), [['g2', 'a', 'prism'], ['g1', 'a', 'clay']]);
  assert.deepEqual(recentGifts(ben, '2026-12-25').map((g) => g.key), [], 'three days later they are old news');
});

test('a gift from a sibling\'s device and a find on this one both count', () => {
  const start = mk({ craft: { got: { clay: 2 } } });
  let server = structuredClone(start.kids.k1);
  // the giver's device writes two fields straight to the cloud (cloud.js giveMaterial): an increment and the note
  server = applyFields(server, [[['craft', 'got', 'clay'], new Increase(1)], [['craft', 'gifts', 'g1'], giftEntry('k2', 'clay', '2026-12-21')]]);
  const tablet = mk({ craft: { got: { clay: 3 } } });
  server = applyFields(server, fieldsOf(start, tablet));
  assert.equal(jar(server, 'clay'), 4, 'the gift and the find');
  // the giver's own jar: the gift goes out as a count and the day's note as fields of its own
  const gStart = mk({ craft: { got: { clay: 2 } } });
  const gAfter = structuredClone(gStart);
  giveOut(gAfter.kids.k1, 'clay', 'k2', '2026-12-21');
  assert.deepEqual(fieldsOf(gStart, gAfter).map(([p, v]) => [p.join('.'), v]).sort(), [
    ['craft.gave.d', '2026-12-21'], ['craft.gave.m', 'clay'], ['craft.gave.to', 'k2'], ['craft.used.clay', 1],
  ]);
});
