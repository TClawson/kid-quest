import test from 'node:test';
import assert from 'node:assert/strict';
import {
  landGrade, popGrade, comboCards, trickName, recordTrick, trickOfDay, fold, likeA, HEIGHTS,
  TRICKS, TRICK, TWISTS, RARITY, BIKES, LAND, POP_WIN, HINTS, tryNext,
} from '../js/bike.js';
import { HILLS, SNOW_KINDS } from '../js/slopes.js';
import { gameFor, GAME_NAMES } from '../js/play.js';
import { itemById, MOVES } from '../js/items.js';

test('a landing within the assist is never a crash, and too far round is', () => {
  assert.equal(landGrade(0), 'perfect');
  assert.equal(landGrade(LAND.perfect), 'perfect');
  assert.equal(landGrade(-20), 'good');
  assert.equal(landGrade(50), 'sketchy');
  assert.equal(landGrade(90), 'crash');
  assert.equal(fold(370), 10);
  assert.equal(fold(-350), 10);
  assert.equal(landGrade(fold(355 - 0)), 'perfect', 'a whole flip that stops 5 degrees short');
});

test('a pop cannot fail: early, late or way off is still a hop', () => {
  assert.equal(popGrade(0.02), 'perfect');
  assert.equal(popGrade(-POP_WIN.perfect), 'perfect');
  assert.equal(popGrade(0.15), 'good');
  assert.equal(popGrade(2), 'hop');
});

test('landings earn the exact combo card, or each part of it', () => {
  assert.deepEqual(comboCards(0, 0, 0), ['hop']);
  assert.deepEqual(comboCards(1, 0, 0), ['backflip']);
  assert.deepEqual(comboCards(1, 1, 0), ['flipspin']);
  assert.deepEqual(comboCards(0, 0, 2), ['superman']);
  assert.deepEqual(comboCards(2, 1, 0), ['double', 'spin']);
  assert.deepEqual(comboCards(5, 0, 0), ['triple']);
  assert.equal(trickName(2, 1, 1), 'Double backflip + 360 + no-hander');
  assert.equal(trickName(0, 0, 0), 'Bunny hop');
});

test('every card has a rarity and a fact, every map has a twist and a card of its own', () => {
  for (const t of TRICKS) {
    assert.ok(RARITY[t.rarity], t.id);
    assert.ok(t.note.length > 20, t.id);
    if (t.map) assert.ok(HILLS[t.map], `${t.id} is on a real hill`);
    if (t.snow) assert.ok(SNOW_KINDS[t.snow], `${t.id} needs a real snow kind`);
  }
  assert.equal(new Set(TRICKS.map((t) => t.id)).size, TRICKS.length);
  for (const id of Object.keys(HILLS)) {
    assert.ok(TWISTS[id], `${id} has a twist`);
    assert.equal(TRICKS.filter((t) => t.map === id).length, 1, `${id} has one map trick`);
  }
});

test('the trick book keeps the first landing, then records higher or longer ones', () => {
  let { book, res } = recordTrick({}, { id: 'backflip', height: 3.2, dist: 10, grade: 'perfect', map: 'bg-meadow', date: '2026-11-21' });
  assert.equal(res, 'first');
  assert.deepEqual(book.backflip, { n: 1, h: 3.2, d: 10, perfect: 1, map: 'bg-meadow', date: '2026-11-21' });
  ({ book, res } = recordTrick(book, { id: 'backflip', height: 2, dist: 8, grade: 'good' }));
  assert.equal(res, null);
  assert.equal(book.backflip.n, 2);
  assert.equal(book.backflip.h, 3.2);
  ({ book, res } = recordTrick(book, { id: 'backflip', height: 4.1, dist: 9, grade: 'perfect' }));
  assert.equal(res, 'record');
  assert.equal(book.backflip.perfect, 2);
  assert.equal(recordTrick(book, { id: 'nope' }).res, null);
});

test('the trick of the day is the same all day and an easy one', () => {
  const t = trickOfDay('2026-11-21');
  assert.equal(t, trickOfDay('2026-11-21'));
  assert.ok(['common', 'uncommon'].includes(TRICK[t].rarity));
  assert.equal(likeA(4.6, HEIGHTS), 'a giraffe');
});

test('better bikes pop higher, flip faster and find golden ramps more', () => {
  for (let i = 1; i < BIKES.length; i += 1) {
    assert.ok(BIKES[i].pop > BIKES[i - 1].pop);
    assert.ok(BIKES[i].flip > BIKES[i - 1].flip);
    assert.ok(BIKES[i].gold > BIKES[i - 1].gold);
  }
});

test('a visitor with a bike plays trick jumps; the bike is gear with three moves', () => {
  assert.equal(gameFor({ bike: 1 }, 'x'), 'tricks');
  assert.equal(GAME_NAMES.tricks, 'Trick jumps');
  for (const v of ['regular', 'good', 'super']) assert.equal(itemById(`sport-bike-${v}`)?.kind, 'bike');
  assert.deepEqual(MOVES.filter((m) => m.kind === 'bike').map((m) => m.id), ['wheelie', 'bunnyhop', 'tailwhip']);
});

test('the west: red rock ramps over gorges, with the train trestle to roll over if you miss', async () => {
  const ctx = { createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {}, fillRect() {}, drawImage() {}, createLinearGradient: () => ({ addColorStop() {} }) };
  globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  const { Bike } = await import('../js/bike.js');
  assert.equal(TWISTS['bg-west'].feature, 'gorge');
  assert.equal(TRICK.gorgejump.map, 'bg-west');
  const g = new Bike({ W: 213, H: 120, map: 'bg-west', tier: 2, seed: 5, day: '2026-11-21', kid: { name: 'A', buddy: { species: 'fox', outfit: {} }, gear: { bike: 2 } }, visitor: { name: 'B', buddy: { species: 'bear', outfit: {} }, gear: { bike: 2 } } });
  const mesas = g.kickers.filter((k) => k.kind === 'mesa');
  assert.ok(mesas.length >= 5, `red rock ramps (${mesas.length})`);
  for (const m of mesas) {
    assert.ok(m.gorge && m.gorge.x > m.lip, 'a gorge just past the lip');
    assert.ok(!g.features.some((f) => f.kind === 'rail' && f.x < m.gorge.x + m.gorge.w && f.x + f.w > m.gorge.x), 'no rail over a gorge');
    for (let x = m.gorge.x; x < m.gorge.x + m.gorge.w; x += 1) assert.ok(Math.abs(g.ground(x + 1) - g.ground(x)) < 2, 'the trestle carries the ground across');
  }
  const k = g.kid; const m = mesas[0]; const flat = () => Math.atan(g.slope(k.x)) * (180 / Math.PI);
  const jump = (to) => { k.state = 'ground'; k.x = m.lip; k.y = g.ground(m.lip); k.v = 120; g.launch(k, m); k.air.t = 1.2; k.x = to; k.angle = flat(); g.land(k, g.ground(k.x), flat(), null); return g.got.map((c) => c.id); };
  assert.ok(!jump(m.gorge.x + m.gorge.w / 2).includes('gorgejump'), 'landing on the trestle: no card');
  assert.ok(jump(m.gorge.x + m.gorge.w + 8).includes('gorgejump'), 'clear across: Gorge jumper');
});

test('Zion: slickrock fins leap over the Narrows; clear it for the card, and the canyon echoes back', async () => {
  const { Bike } = await import('../js/bike.js');
  assert.equal(TWISTS['bg-zion'].feature, 'narrows');
  assert.equal(TRICK.narrowsleap.map, 'bg-zion');
  const g = new Bike({ W: 213, H: 120, map: 'bg-zion', tier: 2, seed: 5, day: '2026-11-21', kid: { name: 'A', buddy: { species: 'fox', outfit: {} }, gear: { bike: 2 } }, visitor: { name: 'B', buddy: { species: 'bear', outfit: {} }, gear: { bike: 2 } } });
  const fins = g.kickers.filter((k) => k.kind === 'fin');
  assert.ok(fins.length >= 4, `slickrock fins (${fins.length})`);
  for (const m of fins) {
    assert.ok(m.gorge?.kind === 'narrows' && m.gorge.x > m.lip, 'the Narrows just past the lip');
    assert.ok(!g.features.some((f) => f.kind === 'rail' && f.x < m.gorge.x + m.gorge.w && f.x + f.w > m.gorge.x), 'no rail over it');
    for (let x = m.gorge.x; x < m.gorge.x + m.gorge.w; x += 1) assert.ok(Math.abs(g.ground(x + 1) - g.ground(x)) < 2, 'the stone bridge carries the ground across');
  }
  const k = g.kid; const m = fins[0]; const flat = () => Math.atan(g.slope(k.x)) * (180 / Math.PI);
  const jump = (to) => { k.state = 'ground'; k.x = m.lip; k.y = g.ground(m.lip); k.v = 120; g.launch(k, m); k.air.t = 1.2; k.x = to; k.angle = flat(); g.land(k, g.ground(k.x), flat(), null); return g.got.map((c) => c.id); };
  assert.ok(!jump(m.gorge.x + m.gorge.w / 2).includes('narrowsleap'), 'landing on the bridge: no card');
  assert.equal(g.echoes, null);
  assert.ok(jump(m.gorge.x + m.gorge.w + 8).includes('narrowsleap'), 'clear across: the card');
  const word = g.echoes.word; g.pops.length = 0;
  for (let i = 0; i < 70; i += 1) { g.t += 1 / 30; g.echo(); }
  assert.equal(g.pops.length, 3);
  assert.equal(g.echoes, null, 'three echoes, then quiet');
  assert.ok(word.length > 3);
});

test('the Keys: pink ramps over gaps in the old bridge, with a plank pier to roll over if you miss', async () => {
  const { Bike } = await import('../js/bike.js');
  assert.equal(TRICK.sevenmile.map, 'bg-keys');
  const g = new Bike({ W: 213, H: 120, map: 'bg-keys', tier: 2, seed: 5, day: '2026-11-21', kid: { name: 'A', buddy: { species: 'fox', outfit: {} }, gear: { bike: 2 } }, visitor: { name: 'B', buddy: { species: 'bear', outfit: {} }, gear: { bike: 2 } } });
  assert.equal(g.hill.surface, 'bridge');
  assert.equal(g.hill.name, 'Old Seven Mile Bridge');
  const spans = g.kickers.filter((k) => k.kind === 'span');
  assert.ok(spans.length >= 5, `pink ramps (${spans.length})`);
  for (const m of spans) {
    assert.ok(m.gorge?.sea && m.gorge.x > m.lip, 'a gap over the sea just past the lip');
    assert.ok(!g.features.some((f) => f.kind === 'rail' && f.x < m.gorge.x + m.gorge.w && f.x + f.w > m.gorge.x), 'no rail over a gap');
  }
  const k = g.kid; const m = spans[0]; const flat = () => Math.atan(g.slope(k.x)) * (180 / Math.PI);
  const jump = (to) => { k.state = 'ground'; k.x = m.lip; k.y = g.ground(m.lip); k.v = 120; g.launch(k, m); k.air.t = 1.2; k.x = to; k.angle = flat(); g.land(k, g.ground(k.x), flat(), null); return g.got.map((c) => c.id); };
  assert.ok(!jump(m.gorge.x + m.gorge.w / 2).includes('sevenmile'), 'landing on the pier: no card');
  const got = jump(m.gorge.x + m.gorge.w + 8);
  assert.ok(got.includes('sevenmile') && !got.includes('gorgejump'), 'clear across: Seven mile flyer');
});

test('tailwhips and barspins: their own cards, combos with the old moves, and the secret Kitchen sink', () => {
  assert.deepEqual(comboCards(0, 0, 0, 1, 0), ['tailwhip']);
  assert.deepEqual(comboCards(0, 0, 0, 0, 2), ['doublebar']);
  assert.deepEqual(comboCards(0, 1, 0, 1, 0), ['whip360']);
  assert.deepEqual(comboCards(0, 1, 0, 0, 1), ['truckdriver']);
  assert.deepEqual(comboCards(1, 0, 0, 1, 0), ['flipwhip']);
  assert.deepEqual(comboCards(1, 2, 0), ['flip720'], 'hold left, tap right twice');
  assert.deepEqual(comboCards(2, 0, 0, 1, 0), ['double', 'tailwhip'], 'no card for it: each part');
  assert.deepEqual(comboCards(1, 1, 0, 1, 1), ['backflip', 'spin', 'tailwhip', 'barspin', 'kitchensink']);
  assert.equal(trickName(0, 1, 0, 1, 0), '360 + tailwhip');
  assert.equal(trickName(0, 0, 0, 0, 2), 'Double barspin');
  assert.equal(trickName(0, 0, 1, 0, 1), 'Barspin + no-hander');
  assert.equal(TRICKS.length, 49);
});

test('every card but the secret ones has a riddle and the thumbs that do it; try next needs the parts', () => {
  for (const t of TRICKS) {
    if (t.secret) { assert.equal(HINTS[t.id], undefined, `${t.id} stays secret`); continue; }
    assert.ok(HINTS[t.id]?.riddle && HINTS[t.id].how.length, `${t.id} has a hint`);
    for (const st of HINTS[t.id].how) if (typeof st !== 'string') assert.ok(['L', 'R', 'B'].includes(st[0]), `${t.id}: a thumb`);
  }
  assert.equal(tryNext({}), null, 'nothing landed: no parts yet');
  assert.equal(tryNext({ spin: {} }).id, 'tailwhip');
  const got = tryNext({ spin: {}, tailwhip: {} });
  assert.ok(got && !['spin', 'tailwhip'].includes(got.id));
});

// A pretend kid with wobbly thumbs: each move many times with random timing, on the meadow.
async function wobblyThumbs() {
  // a drawing context that does nothing (the riders paint themselves as they go)
  const ctx = new Proxy({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), createLinearGradient: () => ({ addColorStop() {} }) }, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  const { Bike } = await import('../js/bike.js');
  let seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const gauss = () => { let s = 0; for (let i = 0; i < 6; i += 1) s += rnd(); return (s - 3) / Math.sqrt(0.5); };
  const J = (m, sd) => Math.max(0.005, m + gauss() * sd);
  const make = () => {
    const g = new Bike({ W: 213, H: 120, map: 'bg-meadow', seed: 7, day: '2026-11-21', season: 'summer', onTrick: () => null, kid: { name: 'A', buddy: { species: 'fox', outfit: {} }, gear: { bike: 1 } }, visitor: { name: 'B', buddy: { species: 'bear', outfit: {} }, gear: { bike: 1 } } });
    g.down('s', 1); g.up('s');
    return g;
  };
  const jump = (sched) => {
    const g = make();
    g.down('L', 1);
    for (let i = 0; i < 3000; i += 1) { const k = g.kid; const kk = g.nextKicker(k.x); if (k.state === 'ground' && kk && kk.kind === 'kicker' && (kk.lip - k.x) / k.vx < 0.03) break; g.step(1 / 60); }
    g.up('L');
    for (let i = 0; i < 120 && g.kid.state !== 'air'; i += 1) g.step(1 / 60);
    const t0 = g.t; let got = null;
    const earn = g.earn.bind(g); g.earn = (k, ids, info) => { if (k === g.kid && !got) got = ids; return earn(k, ids, info); };
    const ev = [...sched].sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < 400 && g.kid.state === 'air'; i += 1) {
      while (ev.length && g.t - t0 >= ev[0][0]) { const [, e] = ev.shift(); if (e[0] === 'd') g.down(e[1], e[1] === 'L' ? 1 : g.W - 1); else g.up(e[1]); }
      g.step(1 / 60);
    }
    return got || [];
  };
  const plans = {
    spin: [() => { const a = J(0.2, 0.06); return [[a, 'dR'], [a + J(0.12, 0.08), 'uR']]; }, 'spin'],
    backflip: [() => { const a = J(0.12, 0.05); return [[a, 'dL'], [a + J(0.8, 0.12), 'uL']]; }, 'backflip'],
    flipspin: [() => { const a = J(0.12, 0.05); const b = a + J(0.15, 0.12); return [[a, 'dL'], [b, 'dR'], [b + J(0.12, 0.06), 'uR'], [a + J(0.85, 0.12), 'uL']]; }, 'flipspin'],
    tailwhip: [() => { const a = J(0.25, 0.08); return [[a, 'dL'], [a + J(0.14, 0.06), 'uL']]; }, 'tailwhip'],
    barspin: [() => { const a = J(0.25, 0.08); const gap = Math.abs(gauss() * 0.05); const d = J(0.15, 0.06); return [[a, 'dL'], [a + gap, 'dR'], [a + d, 'uL'], [Math.max(a + gap + 0.01, a + gap + d + gauss() * 0.04), 'uR']]; }, 'barspin'],
    nohander: [() => { const a = J(0.2, 0.06); const gap = Math.abs(gauss() * 0.05); return [[a, 'dL'], [a + gap, 'dR'], [a + 0.6, 'uL'], [a + 0.62, 'uR']]; }, 'nohander'],
  };
  const out = {};
  for (const [name, [plan, want]] of Object.entries(plans)) {
    const res = { ok: 0, whip: 0, bar: 0 }; const N = 120;
    for (let i = 0; i < N; i += 1) { const got = jump(plan()); if (got.includes(want)) res.ok += 1; if (got.includes('tailwhip')) res.whip += 1; if (got.includes('barspin')) res.bar += 1; }
    out[name] = { ok: res.ok / N, whip: res.whip / N, bar: res.bar / N };
  }
  return out;
}

test('wobbly thumbs: the new moves are easy to land and never steal the old ones', async () => {
  const r = await wobblyThumbs();
  for (const m of ['spin', 'backflip', 'flipspin', 'nohander']) assert.ok(r[m].ok >= 0.95, `${m} still lands (${JSON.stringify(r[m])})`);
  assert.ok(r.tailwhip.ok >= 0.85, `tailwhip (${JSON.stringify(r.tailwhip)})`);
  assert.ok(r.barspin.ok >= 0.8, `barspin (${JSON.stringify(r.barspin)})`);
  assert.ok(r.backflip.whip < 0.05, 'a flip is not taken for a whip');
  assert.ok(r.flipspin.bar < 0.05, 'a flip 360 is not taken for a barspin');
  assert.ok(r.nohander.bar < 0.05, 'a no-hander is not taken for a barspin');
});
