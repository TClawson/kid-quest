// Buccaneer Bay's gear games: the sled's barrels and coins, the ski hill, Bony Tony, the bike's
// tipping plank and sail, and the dig's X marks and giant snake.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sledding, TWISTS as SLED_TWISTS, BARREL_T, BARREL_SPEED, SMASH_POINTS, DOUBLOON, GOLD_TOOTH } from '../js/sledding.js';
import { chaserFor, chaserWords, CHASERS } from '../js/chasers.js';
import { hillFor } from '../js/slopes.js';
import { COURSES } from '../js/skicourses.js';
import { Bike, TRICK, HINTS } from '../js/bike.js';
import { SAIL } from '../js/hillart.js';
import { Dig, TWISTS as DIG_TWISTS, X_MARKS, X_JOKES, JOKE_POINTS } from '../js/dig.js';
import { SITES, DINOS, CRITTERS, boneKey, findInfo, seedFinds, digOfDay } from '../js/digfinds.js';
import { makeLayout, CUE_KINDS } from '../js/digsite.js';
import { canAskDino } from '../js/dinoprints.js';
import { mapMaterial } from '../js/craftmats.js';
import { rng } from '../js/pixelkit.js';

// a canvas that does nothing, so the games run outside a browser
const ctx = new Proxy({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), createLinearGradient: () => ({ addColorStop() {} }) }, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };

const kid = { name: 'A', buddy: { species: 'fox', outfit: {} }, gear: { sled: 1, bike: 2, shovel: 1 } };
const visitor = { name: 'B', buddy: { species: 'bear', outfit: {} }, gear: { sled: 1, bike: 2, shovel: 1 } };
const sled = (seed = 4) => { const g = new Sledding({ W: 213, H: 133, map: 'bg-pirate', seed, day: '2026-12-08', season: 'summer', chase: false, kid, visitor }); g.phase = 'play'; return g; };

test("Smugglers' Slide: ride into a barrel, and for 3 seconds everything in the way is smashed", () => {
  assert.equal(SLED_TWISTS['bg-pirate'], 'barrels');
  assert.equal(BARREL_T, 3);
  const g = sled(); const R = g.rider; const b = g.tubs[0];
  assert.ok(g.tubs.length >= 3, `barrels on the run (${g.tubs.length})`);
  // on the ground at the barrel: in you go, faster than before
  R.on = 'g'; R.x = b.x; R.y = g.groundAt(b.x); g.stepThings(1 / 60);
  assert.ok(b.used && R.barrel === BARREL_T);
  assert.ok(R.v >= BARREL_SPEED * 50);
  // something in the way: points, no tumble
  const z = g.hazards.find((q) => !q.surf && !q.bounce); const pts = g.points.kid;
  R.x = z.x; R.y = g.groundAt(z.x); g.stepThings(1 / 60);
  assert.ok(z.smashed && !(R.tumble > 0));
  assert.equal(g.points.kid, pts + SMASH_POINTS);
  // a chaser's lunge does nothing to a barrel either, and then it bursts
  g.tumble(R); assert.ok(!(R.tumble > 0));
  g.burstBarrel(R); assert.equal(R.barrel, 0);
  g.tumble(R); assert.ok(R.tumble > 0, 'out of the barrel you tumble again');
});

test("Smugglers' Slide: jump over a barrel and it stays; coins are worth picking up", () => {
  const g = sled(); const R = g.rider; const b = g.tubs[0];
  R.on = null; R.vy = -10; R.x = b.x; R.y = g.groundAt(b.x) - 30; g.stepThings(1 / 60);
  assert.ok(!b.used && !(R.barrel > 0));
  assert.ok(g.coins.length > 40, `coins (${g.coins.length})`);
  assert.ok(GOLD_TOOTH > DOUBLOON);
  const c = g.coins.find((q) => !q.tooth && q.h < 8); const pts = g.points.kid;
  g.t = 1; g.finds = []; R.on = 'g'; R.x = c.x; R.y = g.groundAt(c.x); g.coins = [c]; g.grab(R);
  assert.ok(c.got && g.doubloons === 1);
  assert.equal(g.points.kid, pts + DOUBLOON);
});

test('Bony Tony chases on Buccaneer Bay in every season, by his own name', () => {
  for (const s of ['spring', 'summer', 'fall', 'winter']) assert.equal(chaserFor('bg-pirate', s), CHASERS.bonytony);
  assert.equal(chaserWords(CHASERS.bonytony), CHASERS.bonytony.name, 'a name takes no "the"');
  assert.match(chaserWords(CHASERS.yeti), /^the [a-z]/);
});

test('Salt Mountain: a white hill of salt, six shortcuts and carts to jump', () => {
  const h = hillFor('bg-pirate', 'summer', 'ski');
  assert.equal(h.surface, 'salt');
  assert.ok(h.snowy, 'salt is as white as snow');
  const c = COURSES['bg-pirate'];
  assert.equal(c.shortcuts.length, 6);
  assert.ok(c.mech.carts >= 1);
});

test('the bikes: a tipping plank, a sail behind it, and a hole where you flew through', () => {
  assert.equal(TRICK.sailripper.map, 'bg-pirate');
  assert.ok(HINTS.sailripper);
  const make = () => new Bike({ W: 213, H: 120, map: 'bg-pirate', tier: 2, seed: 5, day: '2026-12-21', kid, visitor });
  const g = make(); const planks = g.kickers.filter((k) => k.kind === 'seesaw');
  assert.ok(planks.length >= 5, `planks (${planks.length})`);
  for (const p of planks) {
    assert.ok(p.sail.x > p.lip, 'the sail hangs past the plank');
    assert.ok(!g.features.some((f) => f.kind === 'rail' && f.x < p.sail.x + SAIL.w && f.x + f.w > p.sail.x), 'no rail under a sail');
  }
  const m = planks[0]; const k = g.kid; const flat = () => Math.atan(g.slope(k.x)) * (180 / Math.PI);
  const fly = (up) => { // off the plank, past the sail at this height, down again
    k.state = 'ground'; k.x = m.lip; k.y = g.ground(m.lip); k.v = 120; g.launch(k, m); k.air.t = 1.2;
    const mid = m.sail.x + SAIL.mid; k.x = mid - 1; k.y = g.base.at(mid) - up; k.vx = 120; g.meetSail(k, m.sail, 1 / 60);
    const n = m.sail.holes.length; g.got = []; g.book = {}; k.x = mid + 60; k.angle = flat(); g.land(k, g.ground(k.x), flat(), null);
    return [n, g.got.map((c) => c.id).includes('sailripper')];
  };
  assert.deepEqual(fly(SAIL.low - 10), [0, false], 'under it: no hole, no card');
  assert.deepEqual(fly(SAIL.high + 10), [0, false], 'over it: no hole, no card');
  assert.deepEqual(fly(60), [1, true], 'through it: a hole and the card');
  assert.ok(Math.abs(m.tipAt - g.t) < 1, 'the plank tips when you leave it');
  g.restart();
  assert.ok(g.features.filter((f) => f.kind === 'sail').every((f) => !f.holes.length), 'new sails for a new ride');
});

function cellsFor(map, seed, W = 432, H = 160) {
  const L = makeLayout(map, rng(seed), W, H); const cells = [];
  for (let j = 0; j < H / 16; j += 1) for (let i = 0; i < W / 16; i += 1) {
    const x = i * 16 + 8; const y = j * 16 + 8; const like = Object.fromEntries(CUE_KINDS.map((k) => [k, 0]));
    for (const q of L.cues) { const d = Math.hypot(x - q.x, (y - q.y) * 1.2); if (d < q.r) for (const k in q.likes) like[k] += q.likes[k] * (1 - d / q.r); }
    cells.push({ i, j, x, y, idx: cells.length, open: y > L.top(x) + 6 && L.blocks.every((b) => Math.hypot(x - b.x, (y - b.y) * 1.6) > b.r + 2), like });
  }
  return { L, cells };
}

test('the dig: X marks the spot, but one X in three is a joke', () => {
  assert.equal(DIG_TWISTS['bg-pirate'], 'xmarks');
  assert.equal(X_JOKES * 3, X_MARKS);
  for (let s = 1; s <= 25; s += 1) {
    const { L, cells } = cellsFor('bg-pirate', s); const { items } = seedFinds('bg-pirate', cells, rng(s), { start: [80, 70] });
    const g = { layout: L, cells, items, r: rng(s + 50), itemAt: (i) => items.find((it) => it.cell === i && !it.taken) || null };
    const marks = Dig.prototype.xMarks.call(g);
    assert.equal(marks.length, X_MARKS, `seed ${s}`);
    assert.equal(marks.filter((m) => m.joke).length, X_JOKES);
    for (const m of marks) {
      const it = g.itemAt(m.cell);
      if (m.joke) assert.equal(it, null, 'nothing real under a joke');
      else { assert.equal(it.depth, 2); assert.notEqual(findInfo(it.key).rarity, 'skull', 'an X never gives the skull away'); }
    }
  }
  // digging one up: a laugh and a few points
  const pops = []; const g = { points: { kid: 10 }, critters: [], rounds: 1, t: 1, r: () => 0.3, pop: (w) => pops.push(w) }; const h = {};
  Dig.prototype.jokeFound.call(g, h, { x: 5, y: 5 }, { joke: true, what: 0 });
  assert.equal(g.score, 10 + JOKE_POINTS);
  assert.ok(h.done && g.critters.length === 1 && pops.length === 2);
});

test('the dig: no dinosaurs, but Titanoboa, the biggest snake ever found', () => {
  const s = SITES['bg-pirate']; const t = DINOS.find((d) => d.id === 'titanoboa');
  assert.equal(s.skull, 'titanoboa');
  assert.match(s.tip, /No dinosaurs/);
  assert.ok(t.notDino && t.notWhat && t.noPrint);
  assert.equal(t.pose, 'snake');
  assert.deepEqual(t.bones.map((b) => b.part), ['skull', 'jaw', 'neck', 'ribs', 'back', 'tail'], 'a snake has no legs');
  assert.equal(s.treasures.length, 5);
  assert.ok(CRITTERS['bg-pirate']);
  for (let k = 1; k <= 30; k += 1) {
    const { cells } = cellsFor('bg-pirate', k); const { items } = seedFinds('bg-pirate', cells, rng(k), { first: k % 2 === 1, start: [80, 70] });
    for (const it of items) { const f = findInfo(it.key); assert.ok(f, `${it.key} is a real find`); if (f.kind === 'bone') assert.equal(f.dino.id, 'titanoboa'); }
    assert.equal(digOfDay('bg-pirate', `2026-12-${k}`).id, 'titanoboa');
  }
  const L = makeLayout('bg-pirate', rng(3), 432, 160);
  for (const type of ['galleon', 'oldgun', 'seapalm']) assert.ok(L.props.some((p) => p.type === type), type);
  assert.equal(canAskDino({ digBones: Object.fromEntries(t.bones.map((b) => [boneKey(t.id, b.part), { n: 1, q: 1 }])) }, t.id), false, 'no print kit, so no ask');
  assert.equal(mapMaterial('bg-pirate'), 'iron');
});
