import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SkiRace, racePoints, canvasFor } from '../js/skirace.js';
import { makeSlope, SECTIONS, HILL_F, ALLEY, CRACK, VENT, MUD, LAUNCH, KICK, PAD, WELL } from '../js/skislope.js';
import { SkiView } from '../js/skiview.js';
import { barFloor, stripAt } from '../js/skihud.js';
import { SkiRules, PACE } from '../js/skirules.js';
import { COURSES, ALL_SHORTCUTS, skiGear, SHORTCUT_KINDS, shortcutsFor } from '../js/skicourses.js';
import { recordRace, badgeFor, hillCount, hillBest } from '../js/skibook.js';
import { courseFor } from '../js/skicourses.js';
import { HILLS, HILL_IDS, SNOW_IDS, rng as seeded, hash } from '../js/slopes.js';
// (the first number from similar seeds is alike, so skip it, as makeCourse does)
const rng = (n) => { const r = seeded(hash(`t:${n}`)); r(); r(); return r; };
import { gameFor } from '../js/play.js';

test('every hill has six shortcuts: four common, one uncommon, one legendary on its own snow', () => {
  for (const id of Object.keys(HILLS)) {
    const list = COURSES[id]?.shortcuts;
    assert.ok(list, `${id} has a course`);
    assert.equal(list.length, 6, id);
    assert.equal(list.filter((s) => s.rarity === 'common').length, 4, id);
    assert.equal(list.filter((s) => s.rarity === 'uncommon').length, 1, id);
    const legend = list.filter((s) => s.rarity === 'legendary');
    assert.equal(legend.length, 1, id);
    assert.ok(SNOW_IDS.includes(legend[0].snow), `${id} legendary has a snow kind`);
    assert.equal(new Set(list.map((s) => s.id)).size, 6, `${id} ids are unique`);
    for (const s of list) {
      assert.ok(SHORTCUT_KINDS.includes(s.kind), `${id}/${s.id} kind`);
      assert.ok(s.fact.length > 20, `${id}/${s.id} has a fact`);
      assert.ok(['tracks', 'sparkle', 'sign', 'gap'].includes(s.clue), `${id}/${s.id} clue`);
    }
  }
  assert.equal(ALL_SHORTCUTS.length, 84);
});

test('three shortcuts open a race, the legendary one only on its snow kind', () => {
  const legend = COURSES['bg-fjord'].shortcuts.find((s) => s.rarity === 'legendary');
  const other = SNOW_IDS.find((k) => k !== legend.snow);
  let seen = 0;
  for (let i = 0; i < 400; i += 1) {
    const picks = shortcutsFor('bg-fjord', other, 3, new Set(), rng(i + 1));
    assert.equal(picks.length, 3);
    assert.equal(new Set(picks).size, 3);
    assert.ok(!picks.includes(legend));
    if (shortcutsFor('bg-fjord', legend.snow, 3, new Set(), rng(i + 1)).includes(legend)) seen += 1;
  }
  // super skis: about 20% on its day
  assert.ok(seen > 40 && seen < 130, `legendary seen ${seen} of 400`);
});

test('better skis find the legendary shortcut more often', () => {
  const legend = COURSES['bg-meadow'].shortcuts.find((s) => s.rarity === 'legendary');
  const rate = (tier) => { let n = 0; for (let i = 0; i < 2000; i += 1) if (shortcutsFor('bg-meadow', legend.snow, tier, new Set(), rng(i * 7 + 3)).includes(legend)) n += 1; return n / 2000; };
  const [a, b, c] = [rate(1), rate(2), rate(3)];
  assert.ok(a < b && b < c, `${a} ${b} ${c}`);
  assert.ok(skiGear(3).boosts === 2 && skiGear(2).boosts === 1 && skiGear(1).boosts === 0);
});

test('the first slot leans toward a shortcut not found yet', () => {
  const commons = COURSES['bg-castle'].shortcuts.filter((s) => s.rarity !== 'legendary');
  const found = new Set(commons.slice(0, 4).map((s) => s.id));
  let fresh = 0;
  for (let i = 0; i < 300; i += 1) if (shortcutsFor('bg-castle', 'icy', 1, found, rng(i + 9)).some((s) => !found.has(s.id))) fresh += 1;
  // the last one left is the uncommon one: about half the races, not a third
  assert.ok(fresh > 120, `an unfound one turned up in ${fresh} of 300 races`);
});

test('a slope: the ways in are reachable from the piste, the chutes run open through the trees', () => {
  for (const map of Object.keys(HILLS)) {
    const S = makeSlope({ map, season: 'winter', snow: 'icy', tier: 1, found: new Set(), seed: `t|${map}` });
    assert.equal(S.sections.length, SECTIONS.length);
    for (const s of S.sections) {
      // the way in: off the piste, in the deep snow, its mouth open to a finger slid as far as it goes
      const a = Math.abs(S.aAt(s.line(s.gate), s.gate));
      const far = S.xAt(s.side * S.limit(s.gate), s.gate);
      assert.ok(a > 1 && a < 2, `${map}: the way in is in the deep snow (${a.toFixed(2)})`);
      assert.ok(Math.abs(far - s.line(s.gate)) <= s.hw + 4, `${map}: the way in is reachable from the piste (${(far - s.line(s.gate)).toFixed(1)} px)`);
      // the chute: beyond the forest's edge halfway down (the piste swings away), its corridor clear of trees
      const zm = (s.z0 + s.z1) / 2;
      assert.ok(Math.abs(s.line(zm) - S.center(zm)) > S.edge(zm), `${map}: the chute runs through the trees`);
      const inWay = S.trees.filter((t) => t.z > s.z0 && t.z < s.z1 && Math.abs(t.x - s.line(t.z)) < s.hw + 2);
      if (s.kind !== 'jump') assert.equal(inWay.length, 0, `${map}/${s.sc.id}: nothing stands in the chute`);
    }
    // (the castle's piste is narrower, the rainbow's wider)
    const narrow = Math.min(1, COURSES[map].mech?.width || 1);
    for (let z = 0; z < S.len; z += 50) {
      assert.ok(S.pw(z) >= 60 * narrow && S.dw(z) >= 25 && Number.isFinite(S.center(z)), `${map}: a piste to ski at ${z}`);
    }
    assert.ok(S.gates.length > (map === 'bg-space' ? 3 : 5), `${map} has gates`); // (on the moon its many long jumps take the room, their lines chaining as gates do)
    assert.ok(S.trees.length > 500, `${map} has a forest`);
  }
});

const digest = (S) => JSON.stringify({ len: S.len, things: S.things, trees: S.trees, gates: S.gates, kickers: S.kickers, patches: S.patches, decals: S.decals, sections: S.sections.map((s) => [s.z0, s.z1, s.side, s.sc.id, s.gate, s.line(s.gate)]) });

test('the same seed gives the same slope', () => {
  for (const map of ['bg-meadow', 'bg-ocean', 'bg-west']) for (const season of ['winter', 'summer']) {
    const o = { map, season, snow: 'powder', tier: 2, found: new Set(), seed: '2026-12-07|42' };
    assert.equal(digest(makeSlope(o)), digest(makeSlope({ ...o })), `${map} ${season}`);
    assert.notEqual(digest(makeSlope(o)), digest(makeSlope({ ...o, seed: '2026-12-07|43' })), `${map} ${season}: another seed, another slope`);
  }
});

// the buddy needs W px free across between two things' HIT rings, from the forest's edge to the other's
const HIT = 3.5; const W = 8;
test('every row of things on the piste leaves two ways through, and every kicker lands clear', () => {
  let rows = 0; let landings = 0;
  for (const map of HILL_IDS) for (const season of ['winter', 'summer']) for (const snow of SNOW_IDS) for (let seed = 1; seed <= 2; seed += 1) {
    const S = makeSlope({ map, season, snow, tier: 2, seed });
    const obs = S.things.filter((t) => t.r != null && t.lane == null);
    const seen = new Set();
    for (const t of obs) {
      if (seen.has(t)) continue;
      const row = obs.filter((q) => Math.abs(q.z - t.z) <= 12);
      row.forEach((q) => seen.add(q));
      if (row.length < 2) continue;
      rows += 1;
      const c = S.center(t.z); const lim = S.pw(t.z) + S.dw(t.z) - 6;
      const blocks = row.map((q) => [q.x - (q.hw || 0) - q.r - HIT, q.x + (q.hw || 0) + q.r + HIT]).sort((u, v) => u[0] - v[0]);
      let x = c - lim; let ways = 0;
      for (const [a, b] of blocks) { if (a - x >= W) ways += 1; x = Math.max(x, b); }
      if (c + lim - x >= W) ways += 1;
      assert.ok(ways >= 2, `${map} ${season} ${snow} ${seed}: the row at ${Math.round(t.z)} leaves ${ways} way(s)`);
    }
    // a kicker's landing: from a slow rider's (0.8 x the top speed) to a fast one's (1.4 x), nothing to hit
    for (const k of S.kickers) {
      landings += 1;
      const zA = k.z + S.speed * 0.8 * k.air; const zB = k.z + S.speed * 1.4 * k.air + 10;
      const hit = obs.filter((q) => !q.fly && q.z > zA - 4 && q.z < zB + 4 && Math.abs(q.x - k.x) < k.hw + q.r + (q.hw || 0) + HIT);
      assert.deepEqual(hit.map((q) => q.kind), [], `${map} ${season} ${snow} ${seed}: the landing after ${Math.round(k.z)} is clear`);
    }
  }
  assert.ok(rows > 1000 && landings > 1000, `${rows} rows, ${landings} landings`);
});

/** A race at "Go", the visitor out of the way. */
function atGo(o) {
  const g = new SkiRules({ tier: 1, fixed: true, visTakes: -1, ...o });
  g.tap(); for (let i = 0; i < 400 && g.phase !== 'play'; i += 1) g.step(1 / 60);
  assert.equal(g.phase, 'play');
  return g;
}

test('every chute\'s way in is entered by riding the forest\'s edge', () => {
  let n = 0;
  for (const map of HILL_IDS) for (const season of ['winter', 'summer']) for (const snow of SNOW_IDS) for (let seed = 1; seed <= 2; seed += 1) {
    for (let i = 0; i < SECTIONS.length; i += 1) {
      const g = atGo({ seed, map, season, snow });
      const S = g.S; const k = g.kid; const s = S.sections[i];
      // well before the way in, the finger slid as far as it goes toward the chute's side, then held still
      const z = s.z0 - 140 * g.F;
      k.z = z; k.place = s.side * S.limit(z); k.pin = s.side; k.x = S.xAt(k.place, z); k.head = 0; k.v = S.pace * 1.5;
      g.vis.z = -1e6;
      let entered = false; let crashed = false;
      for (let j = 0; j < 60 * 8 && k.z < s.gate + 30; j += 1) { k.safe = 1e9; g.touch = {}; g.step(1 / 60); if (k.lane === s) entered = true; if (k.spin > 0) crashed = true; }
      assert.ok(entered, `${map} ${season} ${snow} ${seed}: into ${s.sc.id} (${s.side < 0 ? 'left' : 'right'})`);
      assert.ok(!crashed, `${map} ${season} ${snow} ${seed}: no trees on the way to ${s.sc.id}`);
      n += 1;
    }
  }
  assert.equal(n, HILL_IDS.length * 2 * SNOW_IDS.length * 2 * SECTIONS.length);
});

test('a still finger holds its place through the bends', () => {
  let checked = 0;
  for (const map of HILL_IDS) for (const season of ['winter', 'summer']) for (const a of [-0.9, -0.4, 0, 0.5, 0.9]) {
    const g = atGo({ seed: 3, map, season, snow: 'powder' });
    if (g.S.drift || g.S.wells.length) continue; // (the reef's current, the west's wind and the comet trail's wells move it: the rule there)
    const k = g.kid; k.place = k.mp = a; k.x = g.S.xAt(a, k.z); // (mp: the line the mud lets it carve, put there too)
    let on = true; let worst = 0; let at = 0;
    for (let i = 0; i < 60 * 60 && !k.done; i += 1) {
      k.safe = 1e9; g.touch = {}; g.step(1 / 60);
      // (in the air, spinning, in a chute, sliding on ice or held by an alley's wall it may leave its line:
      // measured again once back on it)
      if (k.air > 0 || k.spin > 0 || k.lane || k.ice || k.walled) { on = false; continue; }
      const d = Math.abs(k.x - g.S.xAt(a, k.z));
      // (back on it: on the line and heading along it, not swinging through it after a jump in a bend)
      if (!on) { on = d < 1.5 && Math.abs(k.head - Math.atan((g.S.xAt(a, k.z + 3) - g.S.xAt(a, k.z - 3)) / 6)) < 0.06; continue; }
      if (d > worst) { worst = d; at = k.z; }
    }
    assert.ok(k.done, `${map} ${season} ${a}: finished`);
    assert.ok(worst <= 2.5, `${map} ${season} place ${a}: ${worst.toFixed(2)} px off its line at ${Math.round(at)}`);
    checked += 1;
  }
  assert.ok(checked >= 80, `${checked} rides`);
});

test('the clean clock: 1.5x, 2x after five clean seconds, back at once on a hit', () => {
  const g = atGo({ seed: 2, map: 'bg-meadow', season: 'winter', snow: 'powder' });
  const k = g.kid; k.place = 0;
  const ride = (secs) => { for (let i = 0; i < Math.round(secs * 60); i += 1) { k.safe = 1e9; g.touch = {}; g.step(1 / 60); } };
  assert.equal(k.fac, PACE.low);
  ride(4.8);
  assert.equal(k.fac, 1.5, 'still 1.5x before five seconds');
  ride(0.5);
  assert.ok(k.fac > 1.5 && g.topAt != null, `climbing after five clean seconds (${k.fac})`);
  ride(1.2);
  assert.equal(k.fac, 2, '2x');
  ride(3);
  assert.ok(g.vis.fac > 1.85, `the visitor's pace follows (${g.vis.fac.toFixed(2)})`);
  g.tumble(k, 'Oops!');
  assert.equal(k.fac, 1.5, 'back to 1.5x at once on a hit');
  assert.equal(k.cleanT, 0, 'and the clock to zero');
  ride(1.5);
  assert.ok(g.vis.fac < 1.6, `the visitor's eases off too (${g.vis.fac.toFixed(2)})`);
  ride(3.2);
  assert.equal(k.fac, 1.5, 'five more clean seconds before it climbs again');
  ride(0.5);
  assert.ok(k.fac > 1.5);
});

test('the visitor stays within the rubber band', () => {
  const g = atGo({ seed: 1, map: 'bg-meadow' });
  const F = g.F; assert.equal(F, HILL_F);
  g.kid.z = 2000; g.vis.z = 2000; assert.equal(g.band(), 1);
  g.vis.z = 2000 - 30 * F; assert.equal(g.band(), 1.25, 'behind: it speeds up');
  g.vis.z = 2000 - 300 * F; assert.equal(g.band(), 1.3, 'by 1.3x at most');
  g.vis.z = 2000 + 30 * F; assert.equal(g.band(), 0.75, 'ahead: it eases off');
  g.vis.z = 2000 + 300 * F; assert.equal(g.band(), 0.6, 'to 0.6x at least');
  for (const map of ['bg-meadow', 'bg-ocean', 'bg-west']) for (const clumsy of [false, true]) for (let seed = 1; seed <= 3; seed += 1) {
    const r = new SkiRules({ seed, map, season: 'winter', snow: 'powder', tier: 2, visTier: 1, auto: true, clumsy, fixed: true, visTakes: -1 });
    r.tap(); let worst = 0;
    for (let i = 0; i < 60 * 120 && r.phase !== 'over'; i += 1) {
      r.step(1 / 60);
      if (r.phase === 'play' && r.raceT > 3 && !r.kid.done && !r.vis.done) worst = Math.max(worst, Math.abs(r.kid.z - r.vis.z));
    }
    assert.equal(r.phase, 'over');
    assert.ok(worst <= 120 * F, `${map}${clumsy ? ' clumsy' : ''} ${seed}: ${Math.round(worst)} px apart at most`);
  }
});

test('a race takes 30 to 45 seconds for the autopilot on every map', () => {
  for (const map of HILL_IDS) for (const season of ['winter', 'summer']) {
    const times = [];
    for (const snow of SNOW_IDS) for (let seed = 1; seed <= 2; seed += 1) {
      const r = new SkiRules({ seed, map, season, snow, tier: 1, visTier: 1, auto: true, fixed: true, visTakes: -1 });
      r.tap(); for (let i = 0; i < 60 * 120 && r.phase !== 'over'; i += 1) r.step(1 / 60);
      assert.equal(r.phase, 'over', `${map} ${season} ${snow} ${seed}: the race ends`);
      times.push(r.result.time);
    }
    const mean = times.reduce((a, b) => a + b, 0) / times.length;
    assert.ok(mean >= 30 && mean <= 45, `${map} ${season}: ${mean.toFixed(1)} s on average (${times.map((t) => t.toFixed(1)).join(', ')})`);
    assert.ok(Math.min(...times) > 25 && Math.max(...times) < 50, `${map} ${season}: ${times.join(', ')}`);
  }
});

test('the shortcut book: found, clean and gold badges, snow stamps, best times', () => {
  assert.equal(badgeFor(false, true), 'bronze');
  assert.equal(badgeFor(true, false), 'silver');
  assert.equal(badgeFor(true, true), 'gold');
  let r = recordRace({}, { map: 'bg-meadow', snow: 'icy', time: 40.2, won: false, runs: [{ id: 'fox-den', clean: false, secs: 4 }] }, '2026-12-01');
  assert.equal(r.news[0].first, true);
  assert.equal(r.news[0].badge, 'bronze');
  assert.equal(r.bestTime, true);
  const before = r.book;
  r = recordRace(before, { map: 'bg-meadow', snow: 'powder', time: 44, won: true, runs: [{ id: 'fox-den', clean: true, secs: 3.5 }, { id: 'nope', clean: true }] }, '2026-12-02');
  assert.equal(before['bg-meadow'].found['fox-den'].badge, 'bronze', 'the old book is not changed');
  const e = r.book['bg-meadow'].found['fox-den'];
  assert.equal(e.badge, 'gold');
  assert.deepEqual(e.snows, ['icy', 'powder']);
  assert.equal(e.best, 3.5);
  assert.equal(e.day, '2026-12-01', 'keeps the day it was found');
  assert.equal(r.news.length, 1, 'unknown ids are ignored');
  assert.equal(r.news[0].up, true);
  assert.deepEqual(hillCount(r.book, 'bg-meadow'), { found: 1, total: 6 });
  assert.equal(hillBest(r.book, 'bg-meadow'), 40.2);
  // a slower race on the same snow is not a best
  assert.equal(recordRace(r.book, { map: 'bg-meadow', snow: 'icy', time: 50, won: true, runs: [] }, '2026-12-03').bestTime, false);
});

test('what playground.js and the house get from a ski race is what today\'s race gave them: the phases, score, time, won, newBest and best, the sounds, onBook(book, result) once; a book saved by today\'s game reads and is kept', () => {
  // a book as today's game saves it (js/skibook.js: { [map]: { found: { [id]: { day, snow, badge, snows, best } }, best: { [snow]: secs } } })
  const old = { 'bg-meadow': { found: { 'fox-den': { day: '2026-11-30', snow: 'icy', badge: 'silver', snows: ['icy'], best: 4.2 } }, best: { icy: 41.3 } }, 'bg-ocean': { found: {}, best: { powder: 38 } } };
  const kept = structuredClone(old);
  const SOUNDS = new Set(['kick', 'catch', 'drop', 'over', 'goal']); // (the ones today's race played)
  for (const [map, chase] of [['bg-meadow', false], ['bg-meadow', true], ['bg-volcano', true]]) {
    const books = [];
    const g = new SkiRace({ W: 240, H: 150, kid: { name: 'A', buddy: { species: 'fox', outfit: {} }, gear: { skis: 2 } }, visitor: { name: 'B', buddy: { species: 'bear', outfit: {} }, gear: { skis: 1 } }, best: 500, map, day: '2026-12-01', season: 'winter', snow: 'icy', seed: 5, book: old, chase, onBook: (b, r) => books.push([b, r]), auto: true, short: true });
    const what = `${map}${chase ? ' chased' : ''}`;
    assert.equal(g.kind, 'race'); assert.equal(g.phase, 'ready'); assert.equal(g.holdAnywhere, false); assert.equal(g.locked, false); assert.deepEqual(g.pops, []);
    assert.equal(g.chaseAt != null, chase, `${what}: opts.chase`);
    // the book of today's game reads: its count, its best time, what is found
    if (map === 'bg-meadow') { assert.deepEqual(g.counts, { found: 1, total: 6 }); assert.equal(g.hillBestTime, 41.3); assert.ok(g.o.found.has('fox-den')); }
    g.tap(1, 1);
    const phases = new Set([g.phase]); const sounds = new Set();
    for (let i = 0; i < 60 * 120 && g.phase !== 'over'; i += 1) { g.step(1 / 60); phases.add(g.phase); if (g.sound) { sounds.add(g.sound); g.sound = null; } }
    assert.ok(['count', 'play', 'over'].every((p) => phases.has(p)), `${what}: ${[...phases]}`);
    for (const s of sounds) assert.ok(SOUNDS.has(s), `${what}: the sound ${s}`);
    // what playground.js reads at the end: score (the week chart's points), newBest, best
    assert.equal(typeof g.time, 'number'); assert.equal(g.time, Math.round(g.time * 10) / 10);
    assert.equal(typeof g.won, 'boolean');
    assert.equal(g.score, racePoints(g.time)); assert.equal(g.score, Math.max(1, Math.round(1000 - g.time * 10)));
    assert.equal(g.newBest, g.score > 500); assert.equal(g.best, Math.max(500, g.score));
    // onBook once, with the book and the result (won, time, by, news, bestTime)
    assert.equal(books.length, 1, `${what}: onBook once`);
    const [book, r] = books[0];
    assert.equal(r, g.result); assert.equal(r.won, g.won); assert.equal(r.time, g.time); assert.equal(typeof r.by, 'number'); assert.ok(Array.isArray(r.news)); assert.equal(typeof r.bestTime, 'boolean');
    // the book: the old one untouched; its pages kept; ids from the hill's six; each entry as today's
    assert.deepEqual(old, kept, `${what}: the old book is not changed`);
    assert.deepEqual(book['bg-ocean'], kept['bg-ocean'], `${what}: another hill's page is kept`);
    if (map === 'bg-meadow') { const e = book['bg-meadow'].found['fox-den']; assert.equal(e.day, '2026-11-30'); assert.ok(e.snows.includes('icy')); assert.ok(e.best <= 4.2); }
    const ids = new Set(courseFor(map).shortcuts.map((x) => x.id));
    for (const [id, e] of Object.entries(book[map].found)) {
      assert.ok(ids.has(id), `${what}: ${id} is one of the hill's shortcuts`);
      assert.deepEqual(Object.keys(e).sort(), ['badge', 'best', 'day', 'snow', 'snows'], `${what}: ${id}'s entry`);
    }
    assert.deepEqual(Object.keys(book[map]).sort(), ['best', 'found']);
    assert.ok(g.kid.runs.length >= 1, `${what}: the autopilot took a shortcut (short)`);
    assert.equal(r.bestTime, g.time < (kept[map]?.best?.icy ?? Infinity));
  }
});

test('skis make the ski race a visitor game; faster races score more', () => {
  assert.equal(gameFor({ skis: 1 }), 'race');
  assert.ok(racePoints(30) > racePoints(40));
  assert.ok(racePoints(200) >= 1);
});

test('the west: red sand dunes with a snow strip, the desert wind pushing you sideways', () => {
  const west = COURSES['bg-west'];
  assert.ok(west.mech.drift > 0, 'the desert wind');
  assert.equal(west.shortcuts.find((s) => s.rarity === 'legendary').id, 'golden-spike');
  const S = makeSlope({ map: 'bg-west', season: 'winter', snow: 'icy', tier: 1, found: new Set(), seed: 't|west' });
  assert.equal(S.full, false, 'ski on the snow strip down the sand');
  assert.equal(S.hill.surface, 'sand');
  assert.ok(S.machines.length > 0, 'snow machines make the strip');
  assert.ok(S.drift > 0, 'the wind blows on the slope');
  const hazards = S.things.filter((h) => h.role === 'hazard');
  assert.ok(hazards.length > 10 && hazards.every((h) => ['cactus', 'barrel', 'cowskull'].includes(h.kind)), hazards.map((h) => h.kind).join());
});

test('the Keys: Shave Ice Mountain, skied the whole width all year, a syrup river of three flavors down it', () => {
  assert.equal(COURSES['bg-keys'].shortcuts.find((s) => s.rarity === 'legendary').id, 'green-flash');
  for (const season of ['winter', 'summer']) for (const snow of SNOW_IDS) {
    const S = makeSlope({ map: 'bg-keys', season, snow, tier: 1, found: new Set(), seed: 't|keys' });
    assert.equal(S.hill.name, 'Shave Ice Mountain'); assert.equal(S.hill.surface, 'shaveice');
    assert.ok(S.full, 'shave ice from side to side');
    assert.equal(S.machines.length, 0, 'no snow machines in the Keys');
    const flavors = new Set(); for (let z = 100; z < S.len - 100; z += 20) flavors.add(S.tide.flavor(z));
    assert.deepEqual([...flavors].sort(), [0, 1, 2], 'key lime, hibiscus and orange');
    const hazards = S.things.filter((h) => h.role === 'hazard');
    assert.ok(hazards.length > 10 && hazards.every((h) => ['cherry', 'limewedge', 'icecube'].includes(h.kind)), hazards.map((h) => h.kind).join());
  }
});

// ---------- Castle Hill's alleys, Glacier Run's crevasses, Sunset Dunes' tide ----------
const OWN3A = ['bg-castle', 'bg-fjord', 'bg-sunset', 'bg-zion'];
const ALLEYS = ['bg-castle', 'bg-zion']; // (stone walls; the Narrows)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const twistDigest = (S) => JSON.stringify({ all: digest(S), alleys: S.alleys.map((a) => [a.z0, a.za, a.z1, a.ze, a.hw]), cracks: S.cracks, tide: S.tide && [0, 400, 1200, 2500, 4000].map((z) => S.tide.at(z)) });
const each3a = (fn, seeds = 2) => { for (const map of OWN3A) for (const season of ['winter', 'summer']) for (const snow of SNOW_IDS) for (let seed = 1; seed <= seeds; seed += 1) fn(map, season, snow, seed); };

test('the castle, the glacier, the dunes and Zion: the same seed gives the same slope, its twist too', () => {
  for (const map of OWN3A) for (const season of ['winter', 'summer']) {
    const o = { map, season, snow: 'powder', tier: 2, found: new Set(), seed: '2026-12-07|42' };
    const S = makeSlope(o);
    assert.equal(twistDigest(S), twistDigest(makeSlope({ ...o })), `${map} ${season}`);
    assert.notEqual(twistDigest(S), twistDigest(makeSlope({ ...o, seed: '2026-12-07|43' })), `${map} ${season}: another seed, another slope`);
    // each its own twist, and only its own
    assert.equal(S.alleys.length > 0, ALLEYS.includes(map), `${map}: alleys`);
    assert.equal(S.cracks.length > 0, map === 'bg-fjord', `${map}: crevasses`);
    assert.equal(!!S.tide, map === 'bg-sunset', `${map}: the tide`);
  }
  for (const map of ['bg-meadow', 'bg-ocean', 'bg-west']) { const S = makeSlope({ map, season: 'winter', snow: 'powder', tier: 2, seed: 1 }); assert.ok(!S.alleys.length && !S.cracks.length && !S.tide, `${map}: no twist of theirs`); }
});

test('Castle Hill and the Narrows: alleys between stone walls, a gate arch at each, never across a chute, two ways through between the walls', () => {
  let n = 0; let rows = 0;
  each3a((map, season, snow, seed) => {
    if (!ALLEYS.includes(map)) return;
    const S = makeSlope({ map, season, snow, tier: 2, seed }); const F = S.F;
    assert.ok(S.alleys.length >= 2, `${season} ${snow} ${seed}: ${S.alleys.length} alleys`);
    for (const a of S.alleys) {
      n += 1;
      const where = `${season} ${snow} ${seed}: the alley at ${a.z0}`;
      // narrower than the open piste; the funnels from the forest's edge in and back out
      assert.ok(a.hw < S.pw(a.za) - 10 && a.hw >= 40, `${where}: ${a.hw} across inside`);
      assert.ok(S.wallAt(a.z0) >= S.edge(a.z0) - 3 && S.wallAt(a.ze) >= S.edge(a.ze) - 3 && S.wallAt((a.za + a.z1) / 2) === a.hw, `${where}: in from the forest's edge and back out`);
      assert.equal(S.trees.filter((t) => t.kind === 'gatearch' && t.z === a.za).length, 1, `${where}: its gate arch`);
      const walls = S.trees.filter((t) => ['wall', 'torch', 'wallflag'].includes(t.kind) && t.z >= a.z0 && t.z <= a.ze);
      assert.ok(walls.some((t) => t.kind === 'torch') && walls.some((t) => t.kind === 'wallflag'), `${where}: torches and banners on its walls`);
      // never across a chute's way in (from where a rider heads for it along the forest's edge), the chute or its way out
      for (const s of S.sections) {
        assert.ok(a.ze <= s.z0 - 100 * F || a.z0 >= s.gate, `${where}: clear of the way into ${s.sc.id} at ${s.z0}`);
        assert.ok(a.ze <= s.z1 - 40 * F || a.z0 >= s.z1 + 60 * F, `${where}: clear of the way out of ${s.sc.id}`);
        for (const t of walls) if (t.z >= s.z0 && t.z <= s.z1) assert.ok(Math.abs(t.x - s.line(t.z)) > s.hw + ALLEY.wall / 2, `${where}: a wall in ${s.sc.id} at ${Math.round(t.z)}`);
      }
      // two ways through every row between the walls (a rider's middle keeps ALLEY.body from a wall)
      const obs = S.things.filter((t) => t.r != null && t.lane == null && t.z >= a.z0 && t.z <= a.ze);
      for (const t of obs) {
        rows += 1;
        const c = S.center(t.z); const lim = S.wallAt(t.z) - ALLEY.body;
        const row = obs.filter((q) => Math.abs(q.z - t.z) <= 12);
        const blocks = row.map((q) => [q.x - (q.hw || 0) - q.r - HIT, q.x + (q.hw || 0) + q.r + HIT]).sort((u, v) => u[0] - v[0]);
        let x = c - lim; let ways = 0;
        for (const [u, v] of blocks) { if (u - x >= W) ways += 1; x = Math.max(x, v); }
        if (c + lim - x >= W) ways += 1;
        assert.ok(ways >= 2, `${where}: the row at ${Math.round(t.z)} leaves ${ways} way(s) between the walls`);
      }
      assert.ok(obs.length <= 4, `${where}: few things inside (${obs.length})`);
      // a kicker in an alley: its lane and its flight between the walls
      for (const k of S.kickers.filter((q) => q.z >= a.z0 && q.z <= a.ze)) {
        for (let z = k.z - k.len; z <= k.z + S.speed * 1.4 * k.air; z += 4) assert.ok(Math.abs(k.x - S.center(z)) + k.hw <= S.wallAt(z), `${where}: the kicker at ${k.z} flies between the walls`);
      }
    }
  }, 3);
  assert.ok(n > 60 && rows > 20, `${n} alleys, ${rows} things in them`);
});

test('Castle Hill and the Narrows: a wall keeps a rider inside, slows it once in an alley ("Clunk!"), never a tumble', () => {
  let n = 0;
  for (const map of ALLEYS) for (const season of ['winter', 'summer']) for (let seed = 1; seed <= 3; seed += 1) for (const a of [-0.95, 0.95]) {
    const g = atGo({ seed, map, season, snow: 'powder' });
    const S = g.S; const k = g.kid; g.vis.z = -1e6;
    // the finger held near the piste's edge on one side, the whole race: every alley's wall holds it
    k.place = a; k.x = S.xAt(a, k.z);
    let out = 0;
    for (let i = 0; i < 60 * 80 && !k.done; i += 1) {
      g.touch = {}; g.step(1 / 60);
      if (k.lane) continue;
      const al = S.alleyAt(k.z);
      if (al && k.air <= 0 && Math.abs(k.x - S.center(k.z)) > S.wallAt(k.z) - ALLEY.body + 0.01) out += 1;
    }
    assert.ok(k.done, `${season} ${seed} ${a}: finished`);
    assert.equal(out, 0, `${season} ${seed} ${a}: never through a wall`);
    const clunks = g.log.filter((e) => e.what === 'hit' && e.kind === 'wall');
    const met = S.alleys.filter((al) => g.log.some((e) => e.z >= al.z0 && e.z <= al.ze && e.kind === 'wall'));
    assert.equal(clunks.length, met.length, `${season} ${seed} ${a}: once an alley (${clunks.length} in ${met.length})`);
    assert.ok(met.length >= 1, `${season} ${seed} ${a}: the walls were met`);
    assert.ok(!g.log.some((e) => e.what === 'hit' && e.kind !== 'wall' && S.alleyAt(e.z) && e.z > S.alleyAt(e.z).za - 4 && e.z < S.alleyAt(e.z).z1), `${season} ${seed} ${a}: nothing else hit along a wall`);
    n += 1;
  }
  assert.equal(n, 24);
});

test('Glacier Run: a crevasse across the whole hill, one bridge marked by two poles, a kicker before about every third', () => {
  let n = 0; let jumped = 0;
  each3a((map, season, snow, seed) => {
    if (map !== 'bg-fjord') return;
    const S = makeSlope({ map, season, snow, tier: 2, seed }); const F = S.F;
    assert.ok(S.cracks.length >= 4, `${season} ${snow} ${seed}: ${S.cracks.length} crevasses`);
    let last = null;
    for (const q of S.cracks) {
      n += 1;
      const where = `${season} ${snow} ${seed}: the crevasse at ${q.z}`;
      // across the piste, the bridge on it; the next one's somewhere else
      assert.ok(q.lo <= -1 && q.hi >= 1, `${where}: across the whole piste`);
      assert.ok(Math.abs(q.bx - S.center(q.z)) + q.bw <= S.pw(q.z), `${where}: its bridge on the piste`);
      if (last) assert.ok(Math.abs(S.aAt(q.bx, q.z) - S.aAt(last.bx, last.z)) > 0.4, `${where}: its bridge elsewhere than the last one's`);
      last = q;
      const poles = S.trees.filter((t) => t.kind === 'wand' && Math.abs(t.z - q.z) < 6);
      assert.deepEqual(poles.map((t) => Math.round(Math.abs(t.x - q.bx))), [q.bw + 2, q.bw + 2], `${where}: two poles at its bridge`);
      // the way to the bridge is clear (nothing of the piste's from 70 px (x F) before it to just after)
      const near = S.things.filter((t) => t.r != null && t.lane == null && t.z > q.z - 70 * F && t.z < q.z + 20 * F && !(t.role === 'kicker'));
      assert.deepEqual(near.map((t) => t.kind), [], `${where}: the way to the bridge is clear`);
      // a kicker that clears it: well away from the bridge, a slow rider's flight already past the crack
      const k = S.kickers.find((kk) => kk.crack === q.i);
      assert.equal(!!k, q.jump, `${where}: its kicker`);
      if (k) {
        jumped += 1;
        assert.ok(k.z + S.speed * 0.8 * k.air > q.z + 10, `${where}: the kicker's slowest flight clears it`);
        assert.ok(Math.abs(k.x - q.bx) > k.hw + q.bw, `${where}: the kicker is a second way across`);
      }
    }
    // about every third: one kicker in each three crevasses (bar a last one or two)
    assert.ok(S.cracks.filter((q) => q.jump).length >= Math.floor((S.cracks.length - 1) / 3), `${season} ${snow} ${seed}: ${S.cracks.filter((q) => q.jump).length} kickers over ${S.cracks.length} crevasses`);
    // no other kicker lands in, or just before, a crevasse
    for (const k of S.kickers) {
      if (k.crack != null) continue;
      const zA = k.z - k.len - 20 * F; const zB = k.z + S.speed * 1.4 * k.air + 30 * F;
      assert.ok(!S.cracks.some((q) => q.z > zA && q.z < zB), `${season} ${snow} ${seed}: the kicker at ${k.z} is clear of the crevasses`);
    }
  }, 3);
  assert.ok(n > 100 && jumped > n / 4, `${n} crevasses, ${jumped} with a kicker`);
});

test('Glacier Run: from anywhere across the hill, the bridge is reached in the warning (1.5 s at 2x, the best skis on ice)', () => {
  let n = 0;
  for (const snow of SNOW_IDS) for (let seed = 1; seed <= 3; seed += 1) {
    const probe = new SkiRules({ tier: 3, fixed: true, visTakes: -1, pin: 2, seed, map: 'bg-fjord', season: 'winter', snow });
    for (let qi = 0; qi < probe.S.cracks.length; qi += 1) for (const a of [-1, -0.5, 0, 0.5, 1].map((u) => u * 1.85)) {
      const g = atGo({ tier: 3, pin: 2, seed, map: 'bg-fjord', season: 'winter', snow });
      const S = g.S; const k = g.kid; const q = S.cracks[qi]; g.vis.z = -1e6;
      // riding a still finger at its place (clamped to the limit) until the warning: then the finger slides to the
      // bridge (the reach is what is proved: the things on the way, that leave two ways through, are not hit)
      const z = q.z - 400 * g.F;
      k.z = z; k.place = clamp(a, -S.limit(z), S.limit(z)); k.x = S.xAt(k.place, z); k.head = 0; k.v = S.pace * 2 * k.gear.speed;
      let warned = false; let across = null;
      for (let i = 0; i < 60 * 12 && across == null; i += 1) {
        g.touch = {}; k.safe = 1e9;
        if (!warned && k.z >= q.z - CRACK.warn * k.v) { warned = true; k.place = S.aAt(q.bx, q.z); k.pin = 0; }
        const pz = k.z; g.step(1 / 60);
        if (k.lane) across = 'chute';
        else if (k.spin > 0) across = 'tumbled';
        else if (pz < q.z && k.z >= q.z) across = k.air > 0 ? 'air' : Math.abs(k.x - q.bx) <= q.bw ? 'bridge' : 'crack';
      }
      // (a place far out in the deep snow may have led into a chute, where there is no crack)
      if (across === 'chute') continue;
      assert.ok(warned, `${snow} ${seed}: warned before the crevasse at ${q.z}`);
      assert.ok(across === 'bridge' || across === 'air', `${snow} ${seed}: from ${a.toFixed(2)} to the bridge at ${S.aAt(q.bx, q.z).toFixed(2)} (${q.z}): ${across}`);
      n += 1;
    }
  }
  assert.ok(n > 200, `${n} rides`);
});

test('Sunset Dunes: the tide\'s wet strip winds down the piste, things on it too, and it is the fast line (1.15x)', () => {
  let on = 0;
  each3a((map, season, snow, seed) => {
    if (map !== 'bg-sunset') return;
    const S = makeSlope({ map, season, snow, tier: 2, seed });
    let lo = 0; let hi = 0;
    for (let z = 0; z < S.len; z += 20) {
      const d = S.tide.at(z) - S.center(z);
      assert.ok(Math.abs(d) + S.tide.hw <= S.pw(z), `${season} ${snow} ${seed}: the strip on the piste at ${z}`);
      lo = Math.min(lo, S.aAt(S.tide.at(z), z)); hi = Math.max(hi, S.aAt(S.tide.at(z), z));
    }
    assert.ok(lo < -0.6 && hi > 0.6, `${season} ${snow} ${seed}: it winds from side to side`);
    on += S.things.filter((t) => t.r != null && t.lane == null && Math.abs(t.x - S.tide.at(t.z)) < S.tide.hw + t.r).length;
  });
  assert.ok(on > 30, `${on} things on the tide`);
  // a finger following the strip beats one following a line beside it
  for (const season of ['winter', 'summer']) {
    const ride = (off) => {
      const g = atGo({ seed: 2, map: 'bg-sunset', season, snow: 'powder' }); const S = g.S; const k = g.kid; g.vis.z = -1e6;
      let t = 0; let onT = 0;
      for (let i = 0; i < 60 * 90 && !k.done; i += 1) {
        g.touch = {}; k.safe = 1e9;
        k.place = S.aAt(S.tide.at(k.z + g.LOOK) + off, k.z + g.LOOK);
        g.step(1 / 60); t += 1 / 60; if (k.tide) onT += 1 / 60;
      }
      return { t, onT };
    };
    const tide = ride(0); const beside = ride(-(S0(season).tide.hw + 16));
    assert.ok(tide.onT > tide.t * 0.6, `${season}: on the strip ${tide.onT.toFixed(1)} s of ${tide.t.toFixed(1)}`);
    assert.ok(tide.t < beside.t * 0.95, `${season}: on the tide ${tide.t.toFixed(1)} s, beside it ${beside.t.toFixed(1)} s`);
  }
});
const S0 = (season) => makeSlope({ map: 'bg-sunset', season, snow: 'powder', tier: 1, seed: 2 });

test('the castle, the glacier, the dunes and Zion: every chute is entered along the forest\'s edge, no wall, crack or tide in the way', () => {
  let n = 0;
  for (const map of OWN3A) for (const season of ['winter', 'summer']) for (const snow of SNOW_IDS) for (let seed = 1; seed <= 3; seed += 1) {
    for (let i = 0; i < SECTIONS.length; i += 1) {
      const g = atGo({ seed, map, season, snow });
      const S = g.S; const k = g.kid; const s = S.sections[i];
      // (from where an alley ends, if one ends closer than that: its funnel out has led the rider to the edge)
      const z = Math.max(s.z0 - 140 * g.F, ...S.alleys.filter((a) => a.ze < s.z0).map((a) => a.ze));
      k.z = z; k.place = s.side * S.limit(z); k.pin = s.side; k.x = S.xAt(k.place, z); k.head = 0; k.v = S.pace * 1.5;
      g.vis.z = -1e6;
      let entered = false;
      for (let j = 0; j < 60 * 8 && k.z < s.gate + 30; j += 1) { k.safe = 0; g.touch = {}; g.step(1 / 60); if (k.lane === s) entered = true; }
      const hits = g.log.filter((e) => e.what === 'hit' && e.z > z);
      assert.ok(entered, `${map} ${season} ${snow} ${seed}: into ${s.sc.id}`);
      assert.deepEqual(hits.map((e) => e.kind), [], `${map} ${season} ${snow} ${seed}: nothing met on the way to ${s.sc.id}`);
      n += 1;
    }
  }
  assert.equal(n, OWN3A.length * 2 * SNOW_IDS.length * 3 * SECTIONS.length);
});

// (with Good skis, as the pace was set; the test above has Regular skis on every map)
test('the castle, the glacier, the dunes and Zion: the autopilot finishes in 27 to 45 s, winter and summer', () => {
  for (const map of OWN3A) for (const season of ['winter', 'summer']) {
    const times = [];
    for (const snow of SNOW_IDS) for (let seed = 1; seed <= 3; seed += 1) {
      const r = new SkiRules({ seed, map, season, snow, tier: 2, visTier: 1, auto: true, fixed: true, visTakes: -1 });
      r.tap(); for (let i = 0; i < 60 * 120 && r.phase !== 'over'; i += 1) r.step(1 / 60);
      assert.equal(r.phase, 'over', `${map} ${season} ${snow} ${seed}: the race ends`);
      times.push(r.result.time);
    }
    assert.ok(times.every((t) => t >= 27 && t <= 45), `${map} ${season}: ${times.map((t) => t.toFixed(1)).join(', ')}`);
  }
});

// ---------- Cinder Cone's vents and lava, Mudslide Gully's mud, Red Rock Dunes' wind ----------
const OWN3B = ['bg-volcano', 'bg-rainforest', 'bg-west'];
const twist3b = (S) => JSON.stringify({ all: digest(S), vents: S.vents, lava: S.lava, weeds: S.weeds, slip: S.slip, wind: [0, 1300, 2500, 3700].map((z) => S.windAt(z)) });
const each3b = (fn, seeds = 2) => { for (const map of OWN3B) for (const season of ['winter', 'summer']) for (const snow of SNOW_IDS) for (let seed = 1; seed <= seeds; seed += 1) fn(map, season, snow, seed); };

test('the cone, the gully and the red dunes: the same seed gives the same slope, its twist too; each hill only its own twist', () => {
  for (const map of OWN3B) for (const season of ['winter', 'summer']) {
    const o = { map, season, snow: 'powder', tier: 2, found: new Set(), seed: '2026-12-08|42' };
    const S = makeSlope(o);
    assert.equal(twist3b(S), twist3b(makeSlope({ ...o })), `${map} ${season}`);
    assert.notEqual(twist3b(S), twist3b(makeSlope({ ...o, seed: '2026-12-08|43' })), `${map} ${season}: another seed, another slope`);
  }
  for (const map of HILL_IDS) {
    const S = makeSlope({ map, season: 'winter', snow: 'powder', tier: 2, seed: 1 });
    assert.equal(S.vents.length > 0 && S.lava.length > 0, map === 'bg-volcano', `${map}: vents and lava`);
    assert.equal(S.slip, map === 'bg-rainforest', `${map}: slippery mud`);
    assert.equal(S.weeds.length > 0 && S.trees.some((t) => t.kind === 'windflag'), map === 'bg-west', `${map}: the wind's flags and tumbleweeds`);
    if (OWN3B.includes(map)) assert.ok(!S.alleys.length && !S.cracks.length && !S.tide, `${map}: no alleys, crevasses or tide`);
  }
});

test('Cinder Cone: vents on the piste, lava under every other one\'s flight and on its own; two ways past all lava, none in a landing', () => {
  let vents = 0; let flown = 0; let alone = 0; let rows = 0;
  each3b((map, season, snow, seed) => {
    if (map !== 'bg-volcano') return;
    const S = makeSlope({ map, season, snow, tier: 2, seed }); const F = S.F; const where = `${season} ${snow} ${seed}`;
    assert.ok(S.vents.length >= 3, `${where}: ${S.vents.length} vents`);
    assert.ok(S.kickers.length - S.vents.length >= 9, `${where}: the kickers keep their count (${S.kickers.length - S.vents.length})`);
    for (const v of S.vents) {
      vents += 1;
      assert.ok(S.kickers.includes(v) && v.len === 0, `${where}: the vent at ${v.z} throws you like a kicker`);
      for (let z = v.z; z <= v.z + S.speed * 1.4 * v.air; z += 6) assert.ok(Math.abs(v.x - S.center(z)) + v.hw <= S.pw(z), `${where}: the vent at ${v.z} flies over the piste`);
      assert.equal(S.things.filter((t) => t.kind === 'vent' && t.z === v.z).length, 1, `${where}: its ring of stones`);
    }
    for (const q of S.lava) {
      const at = `${where}: the lava at ${q.z}`;
      assert.ok(Math.abs(q.x - S.center(q.z)) + q.rx <= S.pw(q.z), `${at}: on the piste`);
      if (q.fly != null) {
        flown += 1;
        const v = S.vents[q.fly];
        assert.ok(q.z - q.rz > v.z && q.z + q.rz < v.z + S.speed * 0.8 * v.air - 10, `${at}: under its vent's flight, well short of the slowest landing`);
      } else alone += 1;
      // two ways past it: the lava and whatever lies beside it, as blocks across the piste
      rows += 1;
      const c = S.center(q.z); const lim = S.pw(q.z) + S.dw(q.z) - 6;
      const beside = S.things.filter((t) => t.r != null && t.lane == null && !t.fly && Math.abs(t.z - q.z) <= q.rz + 12);
      const blocks = [[q.x - q.rx - HIT, q.x + q.rx + HIT], ...beside.map((t) => [t.x - (t.hw || 0) - t.r - HIT, t.x + (t.hw || 0) + t.r + HIT])].sort((u, v) => u[0] - v[0]);
      let x = c - lim; let ways = 0;
      for (const [u, v] of blocks) { if (u - x >= W) ways += 1; x = Math.max(x, v); }
      if (c + lim - x >= W) ways += 1;
      assert.ok(ways >= 2, `${at}: ${ways} way(s) past it`);
      // never on a gate, at a chute's way in, or in any landing (a kicker's or a vent's)
      assert.ok(!S.gates.some((g) => Math.abs(g.z - q.z) < q.rz + 20 * F && Math.abs(g.x - q.x) < g.hw + q.rx + 8), `${at}: clear of the gates`);
      for (const s of S.sections) assert.ok(q.z + q.rz < s.z0 - 20 * F || q.z - q.rz > s.gate + 20 * F, `${at}: clear of the way into ${s.sc.id}`);
      for (const k of S.kickers) {
        const zA = k.z + S.speed * 0.8 * k.air; const zB = k.z + S.speed * 1.4 * k.air + 10;
        assert.ok(!(q.z + q.rz > zA - 4 && q.z - q.rz < zB + 4 && Math.abs(q.x - k.x) < k.hw + q.rx + HIT), `${at}: not in the landing after ${k.z}`);
        assert.ok(!(q.z + q.rz > k.z - k.len - 4 && q.z - q.rz < k.z + 4 && Math.abs(q.x - k.x) < k.hw + q.rx), `${at}: not on the ramp at ${k.z}`);
      }
    }
  }, 3);
  assert.ok(vents > 60 && flown > 30 && alone > 40 && rows === flown + alone, `${vents} vents, ${flown} lava flown over, ${alone} on its own`);
});

test('Cinder Cone: lava tumbles you on the ground ("Hot hot!"), never in the air; a vent throws you 1.4x as long ("Steam lift!")', () => {
  let hot = 0; let lifts = 0;
  for (const season of ['winter', 'summer']) for (let seed = 1; seed <= 3; seed += 1) {
    // straight into a patch of lava on its own, on the ground
    for (let j = 0; j < 2; j += 1) {
      const g = atGo({ seed, map: 'bg-volcano', season, snow: 'powder' }); const S = g.S; const k = g.kid; const q = S.lava.filter((l) => l.fly == null)[j]; if (!q) continue; g.vis.z = -1e6;
      const z = q.z - 60 * g.F; k.z = z; k.x = q.x; k.place = S.aAt(q.x, z); k.head = 0; k.v = S.pace * 1.5; k.safe = 0;
      let hit = null;
      for (let i = 0; i < 60 * 4 && k.z < q.z + q.rz && !hit; i += 1) {
        g.touch = {}; k.place = S.aAt(q.x, k.z + g.LOOK); k.pin = 0; g.step(1 / 60);
        hit = g.log.find((e) => e.what === 'hit' && e.z > z);
      }
      assert.equal(hit?.kind, 'lava', `${season} ${seed}: rode into the lava at ${q.z}`);
      assert.ok(g.pops.some((p) => p.text === 'Hot hot!'), `${season} ${seed}: "Hot hot!"`);
      hot += 1;
    }
    // over a vent that has lava under its flight: up in the air the whole way over it
    for (let j = 0; j < 2; j += 1) {
      const g = atGo({ seed, map: 'bg-volcano', season, snow: 'powder' }); const S = g.S; const k = g.kid; const q = S.lava.filter((l) => l.fly != null)[j]; if (!q) continue; const v = S.vents[q.fly]; g.vis.z = -1e6;
      const z = v.z - 50 * g.F; k.z = z; k.x = v.x; k.place = S.aAt(v.x, z); k.head = 0; k.v = S.pace * 2; k.safe = 0;
      let air = 0; let lava = false; let maxAir = 0; let lifted = false;
      for (let i = 0; i < 60 * 4 && k.z < q.z + q.rz + 10; i += 1) {
        g.touch = {}; k.place = S.aAt(v.x, k.z + g.LOOK); k.pin = 0; g.step(1 / 60);
        maxAir = Math.max(maxAir, k.airMax || 0); if (g.pops.some((p) => p.text === 'Steam lift!')) lifted = true;
        if (k.z > q.z - q.rz && k.z < q.z + q.rz) { if (k.air > 0) air += 1; else lava = true; }
      }
      const at = `${season} ${seed}: the vent at ${v.z}`;
      assert.ok(g.log.some((e) => e.what === 'jump' && e.kind === 'vent'), `${at}: a jump off it`);
      assert.ok(lifted, `${at}: "Steam lift!"`);
      assert.ok(Math.abs(v.air - S.kickers.find((kk) => kk.vent == null && !kk.big).air * VENT.air) < 1e-9 && maxAir >= v.air - 1e-9, `${at}: 1.4x a kicker's air (${v.air.toFixed(3)})`);
      assert.ok(air > 0 && !lava && !g.log.some((e) => e.kind === 'lava'), `${at}: flown over its lava`);
      lifts += 1;
    }
  }
  assert.ok(hot >= 10 && lifts >= 10, `${hot} tumbles in lava, ${lifts} steam lifts`);
});

test('Mudslide Gully: the buddy follows a moved finger more slowly and slides a little past it; a still finger still holds', () => {
  for (const season of ['winter', 'summer']) {
    const step = (map) => {
      const g = atGo({ seed: 4, map, season, snow: 'powder' }); const S = g.S; const k = g.kid; g.vis.z = -1e6;
      const z = S.len * 0.3; k.z = z; k.place = k.mp = 0; k.mpv = 0; k.x = S.xAt(0, z); k.head = 0; k.v = S.pace * 1.5;
      for (let i = 0; i < 60; i += 1) { k.safe = 1e9; g.touch = {}; g.step(1 / 60); }
      // the finger slides to 0.6 and holds there: how long until the buddy is halfway, how far past it goes
      k.place = 0.6; let t50 = null; let over = 0;
      for (let i = 1; i <= 60 * 3; i += 1) {
        k.safe = 1e9; g.touch = {}; g.step(1 / 60);
        const u = S.aAt(k.x, k.z) / 0.6;
        if (t50 == null && u >= 0.5) t50 = i / 60;
        over = Math.max(over, (S.aAt(k.x, k.z) - 0.6) * S.pw(k.z));
      }
      return { t50, over, slip: S.slip };
    };
    const mud = step('bg-rainforest'); const snow = step('bg-meadow');
    assert.ok(mud.slip && !snow.slip);
    assert.ok(mud.t50 > snow.t50 * 1.5, `${season}: in the mud ${mud.t50?.toFixed(2)} s to halfway, on snow ${snow.t50?.toFixed(2)} s`);
    assert.ok(mud.over > 1.5 && mud.over < 8 && mud.over > snow.over + 1, `${season}: slides past by ${mud.over.toFixed(1)} px (snow ${snow.over.toFixed(1)} px)`);
  }
  assert.ok(MUD.damp < 1, 'under-damped: it slides past');
});

test('Red Rock Dunes: the wind flips each section, and its flags on both edges show the way it will blow before it turns', () => {
  let flips = 0;
  each3b((map, season, snow, seed) => {
    if (map !== 'bg-west') return;
    const g = new SkiRules({ seed, map, season, snow, tier: 2, fixed: true, visTakes: -1 }); const S = g.S; const F = S.F; const where = `${season} ${snow} ${seed}`;
    for (let z = 0; z < S.len; z += 37) assert.equal(S.windAt(z), g.current({ z }), `${where}: the wind at ${z} is the one that pushes`);
    for (let zt = 600 * F; zt < S.len; zt += 600 * F) {
      flips += 1;
      assert.equal(Math.sign(S.windAt(zt + 1)), -Math.sign(S.windAt(zt - 1)), `${where}: it turns at ${zt}`);
      const flags = S.trees.filter((t) => t.kind === 'windflag' && t.z < zt && t.z >= zt - 70 * F);
      assert.ok(flags.length >= 1, `${where}: a flag before the turn at ${zt}`);
      for (const t of flags) assert.equal(t.v, S.windAt(zt + 1) > 0 ? 1 : 0, `${where}: the flag at ${t.z} streams the coming way`);
      // seen 1.5 s or more before the turn at top speed (it stands 60 px (x F) before it, drawn from far off)
      assert.ok(flags.every((t) => zt - t.z >= 50 * F), `${where}: the flags stand well before the turn`);
    }
    const fin = S.trees.filter((t) => t.kind === 'windflag' && t.z > S.len);
    assert.equal(fin.length, 2, `${where}: two flags at the finish`);
    assert.ok(S.weeds.length >= 2 * Math.floor(S.len / (600 * F)), `${where}: tumbleweeds in every section`);
  });
  assert.ok(flips > 40, `${flips} turns`);
});

test('the cone, the gully and the red dunes: every chute is entered along the forest\'s edge, no lava or vent in the way', () => {
  let n = 0;
  for (const map of OWN3B) for (const season of ['winter', 'summer']) for (const snow of SNOW_IDS) for (let seed = 1; seed <= 3; seed += 1) {
    for (let i = 0; i < SECTIONS.length; i += 1) {
      const g = atGo({ seed, map, season, snow });
      const S = g.S; const k = g.kid; const s = S.sections[i];
      const z = s.z0 - 140 * g.F;
      k.z = z; k.place = k.mp = s.side * S.limit(z); k.mpv = 0; k.pin = s.side; k.x = S.xAt(k.place, z); k.head = 0; k.v = S.pace * 1.5;
      g.vis.z = -1e6;
      let entered = false;
      for (let j = 0; j < 60 * 8 && k.z < s.gate + 30; j += 1) { k.safe = 0; g.touch = {}; g.step(1 / 60); if (k.lane === s) entered = true; }
      const met = g.log.filter((e) => (e.what === 'hit' || e.kind === 'vent') && e.z > z);
      assert.ok(entered, `${map} ${season} ${snow} ${seed}: into ${s.sc.id}`);
      assert.deepEqual(met.map((e) => e.kind), [], `${map} ${season} ${snow} ${seed}: nothing met on the way to ${s.sc.id}`);
      n += 1;
    }
  }
  assert.equal(n, OWN3B.length * 2 * SNOW_IDS.length * 3 * SECTIONS.length);
});

test('the cone, the gully and the red dunes: the autopilot finishes in 27 to 45 s, winter and summer', () => {
  for (const map of OWN3B) for (const season of ['winter', 'summer']) {
    const times = [];
    for (const snow of SNOW_IDS) for (let seed = 1; seed <= 3; seed += 1) {
      const r = new SkiRules({ seed, map, season, snow, tier: 2, visTier: 1, auto: true, fixed: true, visTakes: -1 });
      r.tap(); for (let i = 0; i < 60 * 120 && r.phase !== 'over'; i += 1) r.step(1 / 60);
      assert.equal(r.phase, 'over', `${map} ${season} ${snow} ${seed}: the race ends`);
      times.push(r.result.time);
    }
    assert.ok(times.every((t) => t >= 27 && t <= 45), `${map} ${season}: ${times.map((t) => t.toFixed(1)).join(', ')}`);
  }
});

// ---------- Crater Rim's low gravity, Rainbow Slide's pads, Golden Comet Trail's wells ----------
const OWN3C = ['bg-space', 'bg-rainbow', 'bg-galaxy'];
const twist3c = (S) => JSON.stringify({ all: digest(S), pads: S.pads, wells: S.wells, float: S.float, grav: S.grav });
const each3c = (fn, seeds = 2) => { for (const map of OWN3C) for (const season of ['winter', 'summer']) for (const snow of SNOW_IDS) for (let seed = 1; seed <= seeds; seed += 1) fn(map, season, snow, seed); };

test('the moon, the rainbow and the comet trail: the same seed gives the same slope, its twist too; each hill only its own twist', () => {
  for (const map of OWN3C) for (const season of ['winter', 'summer']) {
    const o = { map, season, snow: 'powder', tier: 2, found: new Set(), seed: '2026-12-08|42' };
    const S = makeSlope(o);
    assert.equal(twist3c(S), twist3c(makeSlope({ ...o })), `${map} ${season}`);
    assert.notEqual(twist3c(S), twist3c(makeSlope({ ...o, seed: '2026-12-08|43' })), `${map} ${season}: another seed, another slope`);
  }
  for (const map of HILL_IDS) {
    const S = makeSlope({ map, season: 'winter', snow: 'powder', tier: 2, seed: 1 });
    assert.equal(S.pads.length > 0, map === 'bg-rainbow', `${map}: boost pads`);
    assert.equal(S.wells.length > 0, map === 'bg-galaxy', `${map}: gravity wells`);
    assert.equal(S.grav < 1, map === 'bg-space' || map === 'bg-galaxy', `${map}: low gravity`);
    if (OWN3C.includes(map)) assert.ok(!S.alleys.length && !S.cracks.length && !S.tide && !S.vents.length && !S.lava.length && !S.weeds.length && !S.slip, `${map}: no other hill's twist`);
  }
});

test('Crater Rim: a jump flies twice as long and floats (it climbs and falls under the moon\'s gravity), there are more jumps than on the other hills, every landing clear', () => {
  let moon = 0; let others = 0; let nm = 0; let no = 0;
  for (const season of ['winter', 'summer']) for (const snow of SNOW_IDS) for (let seed = 1; seed <= 3; seed += 1) {
    const S = makeSlope({ map: 'bg-space', season, snow, tier: 2, seed }); const where = `${season} ${snow} ${seed}`;
    for (const k of S.kickers) {
      const K = KICK[k.big ? 'bigkick' : 'kicker'];
      assert.ok(Math.abs(k.air - 2 * K.air) < 1e-9, `${where}: the kicker at ${k.z} flies 2x (${k.air})`);
      // (a flight air1 times as long rises gravity x air1^2 as high: its pull is the moon's, 0.45 of the meadow's)
      assert.ok(Math.abs(k.rise - K.rise * 0.45 * 4) < 1e-9, `${where}: the kicker at ${k.z} rises ${k.rise}`);
      const pull = (8 * k.rise) / (k.air * k.air); const pull1 = (8 * K.rise) / (K.air * K.air);
      assert.ok(Math.abs(pull / pull1 - 0.45) < 1e-9, `${where}: it falls at the moon's pull`);
    }
    moon += S.kickers.length; nm += 1;
    for (const map of ['bg-meadow', 'bg-rainbow', 'bg-galaxy', 'bg-castle']) { others += makeSlope({ map, season, snow, tier: 2, seed }).kickers.length; no += 1; }
  }
  assert.ok(moon / nm >= 12 && moon / nm > (others / no) * 1.1, `kickers a race: ${(moon / nm).toFixed(1)} on the moon, ${(others / no).toFixed(1)} elsewhere`);
  // a kicker's flight up there: in the air 2x as long, the dust kicked up at take-off and landing falls at the moon's pull
  const g = atGo({ seed: 2, map: 'bg-space', season: 'summer', snow: 'powder' }); const S = g.S; const k = g.kid; g.vis.z = -1e6;
  const kk = S.kickers.find((q) => q.group == null && !q.big);
  const z = kk.z - kk.len - 30 * g.F; k.z = z; k.x = kk.x; k.place = S.aAt(kk.x, z); k.head = 0; k.v = S.pace * 2; k.safe = 0;
  let airT = 0; let dust = 0;
  for (let i = 0; i < 60 * 3 && k.z < kk.z + S.speed * 2; i += 1) {
    g.touch = {}; k.place = S.aAt(kk.x, k.z + g.LOOK); k.pin = 0; const n0 = g.fx.length; g.step(1 / 60); if (k.air > 0) airT += 1 / 60;
    if (g.fx.length > n0 + 5) dust += 1;
  }
  assert.ok(Math.abs(airT - kk.air) < 0.05, `in the air ${airT.toFixed(2)} s (${kk.air})`);
  assert.ok(dust >= 2, `dust kicked up at take-off and landing (${dust})`);
  const f = g.fx.find((q) => q.k); const vy = f.vy; g.step(0.1);
  assert.ok(Math.abs((vy - f.vy) / 0.1 - 60 * 0.45) < 1e-6, `the dust falls at the moon's pull (${((vy - f.vy) / 0.1).toFixed(1)} px/s/s)`);
});

test('Rainbow Slide: a pad gives a burst once ("Zoom!"), never from the air; on the piste, nothing to hit on it or just after it', () => {
  let n = 0;
  each3c((map, season, snow, seed) => {
    if (map !== 'bg-rainbow') return;
    const S = makeSlope({ map, season, snow, tier: 2, seed }); const F = S.F; const where = `${season} ${snow} ${seed}`;
    assert.ok(S.pads.length >= 8, `${where}: ${S.pads.length} pads`);
    const obs = S.things.filter((t) => t.r != null && t.lane == null);
    for (const q of S.pads) {
      assert.ok(Math.abs(q.x - S.center(q.z)) <= S.pw(q.z) - q.hw, `${where}: the pad at ${q.z} lies on the piste`);
      const hit = obs.filter((t) => t.z > q.z - q.rz - 4 && t.z < q.z + q.rz + PAD.run * F && Math.abs(t.x - q.x) < q.hw + t.r + (t.hw || 0) + HIT);
      assert.deepEqual(hit.map((t) => t.kind), [], `${where}: nothing to hit on the pad at ${q.z} or just after it`);
      n += 1;
    }
  });
  assert.ok(n > 100, `${n} pads`);
  for (const season of ['winter', 'summer']) for (let seed = 1; seed <= 3; seed += 1) {
    const g = atGo({ seed, map: 'bg-rainbow', season, snow: 'powder' }); const S = g.S; const k = g.kid; g.vis.z = -1e6;
    const q = S.pads[2]; const ride = () => {
      const z = q.z - 50 * g.F; k.z = z; k.x = q.x; k.place = S.aAt(q.x, z); k.head = 0; k.v = S.pace * 1.5; k.safe = 1e9; k.burst = 0;
      let burst = 0; for (let i = 0; i < 60 * 2 && k.z < q.z + q.rz + 4; i += 1) { g.touch = {}; k.place = S.aAt(q.x, k.z + g.LOOK); k.pin = 0; g.step(1 / 60); burst = Math.max(burst, k.burst); }
      return burst;
    };
    const at = `${season} ${seed}: the pad at ${q.z}`;
    assert.ok(Math.abs(ride() - PAD.burst) < 0.05, `${at}: a burst`);
    assert.ok(g.pops.some((p) => p.text === 'Zoom!'), `${at}: "Zoom!"`);
    assert.equal(ride(), 0, `${at}: only once`);
    assert.equal(g.log.filter((e) => e.what === 'pad').length, 1, `${at}: one burst in the log`);
    // flown over (another pad), no burst
    const q2 = S.pads[3]; const z = q2.z - q2.rz - 2; k.z = z; k.x = q2.x; k.place = S.aAt(q2.x, z); k.air = k.airMax = 1; k.jump = { rise: 12 }; k.burst = 0;
    for (let i = 0; i < 30; i += 1) { g.touch = {}; g.step(1 / 60); }
    assert.ok(k.air > 0 && k.burst === 0 && !k.pads.has(q2.i), `${season} ${seed}: no burst from the air`);
  }
});

test('Golden Comet Trail: a well pulls the place toward it only inside its reach and on the ground (not in a chute, a spin or the air); never at a chute\'s way in', () => {
  let pulls = 0;
  for (const season of ['winter', 'summer']) for (let seed = 1; seed <= 3; seed += 1) {
    const g = atGo({ seed, map: 'bg-galaxy', season, snow: 'powder' }); const S = g.S; const k = g.kid; g.vis.z = -1e6;
    assert.ok(S.wells.length >= 4, `${season} ${seed}: ${S.wells.length} wells`);
    for (const w of S.wells) {
      assert.ok(Math.abs(Math.abs(w.x - S.center(w.z)) - S.pw(w.z) - 6) < 1e-6, `${season} ${seed}: the well at ${w.z} sits just beyond the piste's edge`);
      for (const sc of S.sections) assert.ok(w.z + w.rz < sc.z0 - 100 * g.F || w.z - w.rz > sc.z0 + 60 * g.F, `${season} ${seed}: the well at ${w.z} is clear of ${sc.sc.id}'s way in`);
      const toward = Math.sign(w.x - S.center(w.z));
      const at = (z, x) => { k.z = z; k.x = x; k.air = 0; k.spin = 0; k.lane = null; return g.wellPull(k); };
      // inside its reach: toward it, strongest near it; at and beyond the rim of its reach, nothing
      const near = at(w.z, w.x - toward * 10); const mid = at(w.z, w.x - toward * 30); const far = at(w.z + w.rz * 0.6, w.x - toward * 30);
      assert.ok(Math.sign(near) === toward && Math.sign(mid) === toward && Math.sign(far) === toward && near > 0 === mid > 0 && Math.abs(near) > Math.abs(mid) && Math.abs(mid) > Math.abs(far), `${season} ${seed}: the pull toward the well at ${w.z} (${near.toFixed(1)}, ${mid.toFixed(1)}, ${far.toFixed(1)})`);
      assert.ok(Math.abs(near) <= WELL.pull, `${season} ${seed}: at most WELL.pull`);
      assert.equal(at(w.z, w.x - toward * (w.rx + 1)), 0, `${season} ${seed}: nothing beyond its reach across`);
      assert.equal(at(w.z - w.rz - 1, w.x - toward * 10), 0, `${season} ${seed}: nothing before its reach`);
      assert.equal(at(w.z + w.rz + 1, w.x - toward * 10), 0, `${season} ${seed}: nothing after it`);
      at(w.z, w.x - toward * 20); k.air = 0.3; assert.equal(g.wellPull(k), 0, 'nothing in the air');
      at(w.z, w.x - toward * 20); k.spin = 0.3; assert.equal(g.wellPull(k), 0, 'nothing in a spin');
      at(w.z, w.x - toward * 20); k.lane = S.sections[0]; assert.equal(g.wellPull(k), 0, 'nothing in a chute');
      pulls += 1;
    }
    // a still finger in its reach is drawn toward it; the same ride away from every well holds its line
    const w = S.wells[1]; const toward = Math.sign(w.x - S.center(w.z));
    const ride = (z) => { k.z = z; k.lane = null; k.air = 0; k.spin = 0; k.place = k.mp = toward * 0.75; k.x = S.xAt(k.place, z); k.head = 0; k.v = S.pace * 1.5; const a0 = k.place; for (let i = 0; i < 30; i += 1) { k.safe = 1e9; g.touch = {}; g.step(1 / 60); } return (k.place - a0) * toward; };
    assert.ok(ride(w.z - w.rz * 0.4) > 0.02, `${season} ${seed}: drawn toward the well at ${w.z}`);
    const free = S.wells.every((q) => Math.abs(q.z - (w.z + 260 * g.F)) > q.rz + 120 * g.F) ? w.z + 260 * g.F : null;
    if (free != null) assert.ok(Math.abs(ride(free)) < 1e-9, `${season} ${seed}: held away from the wells`);
  }
  assert.ok(pulls >= 20, `${pulls} wells`);
});

test('the moon, the rainbow and the comet trail: the autopilot finishes in 27 to 45 s, winter and summer', () => {
  for (const map of OWN3C) for (const season of ['winter', 'summer']) {
    const times = [];
    for (const snow of SNOW_IDS) for (let seed = 1; seed <= 3; seed += 1) {
      const r = new SkiRules({ seed, map, season, snow, tier: 2, visTier: 1, auto: true, fixed: true, visTakes: -1 });
      r.tap(); for (let i = 0; i < 60 * 120 && r.phase !== 'over'; i += 1) r.step(1 / 60);
      assert.equal(r.phase, 'over', `${map} ${season} ${snow} ${seed}: the race ends`);
      times.push(r.result.time);
    }
    assert.ok(times.every((t) => t >= 27 && t <= 45), `${map} ${season}: ${times.map((t) => t.toFixed(1)).join(', ')}`);
  }
});

// ---------- a flight stays under the HUD's top bar ----------
test('on the upright phone the race strip (its pill and flag) is clear of the page\'s title and Done button, at 360 and 412 wide; on the tablet it is where it was', () => {
  // (js/playground.js .play-top: the Done button's foot 8 + 54 CSS px from the top, the title and its
  // games-left line above that, in the game's own font, measured in the browser)
  const HEADER = 62;
  for (const [vw, vh, dpr] of [[360, 640, 2], [412, 915, 2.625], [412, 915, 3.5], [390, 844, 3], [360, 780, 3], [412, 892, 2.75]]) {
    const L = canvasFor(vw, vh, dpr); const cap = Math.min(3, dpr); const hudS = (L.S * cap) / dpr; // (as js/playground.js sizes the HUD)
    const top = stripAt({ W: L.W }, hudS).box[1] / cap;
    assert.ok(top >= HEADER + 2, `${vw}x${vh} at ${dpr}: the strip's top at ${top.toFixed(1)} CSS px, the header's foot at ${HEADER}`);
  }
  const L = canvasFor(1280, 800, 1.5);
  assert.equal(stripAt({ W: L.W }, L.S).sy, 18 * L.S, 'the tablet\'s strip where it was');
});

test('the buddy never rises into the top bar: every hill\'s highest flight, on the tablet (the lowest screen), the desktop pane and the phone', () => {
  const view = Object.create(SkiView.prototype);
  for (const [vw, vh, dpr] of [[1280, 800, 1.5], [1100, 700, 1], [412, 915, 2.625]]) {
    const L = canvasFor(vw, vh, dpr); const ys = L.CH - 22; // (the skier's row: skiview.js)
    view.o = { CW: L.CW, CH: L.CH }; const BAR_FLOOR = barFloor(L.W); // (the screen's own: lower on the upright phone)
    for (const map of HILL_IDS) {
      const S = makeSlope({ map, season: 'winter', snow: 'powder', tier: 2, seed: 1 });
      // (the highest a rider flies: off a kicker or a vent, or over the trees from the jump shortcut's ramp)
      const top = Math.max(LAUNCH.h + LAUNCH.rise, ...S.kickers.map((k) => k.h + k.rise));
      for (const ay of [36, 46, 56]) { // (a buddy's picture, its height over its foot in fine px)
        const pr = { y: ys, s: 2, sig: 1 };
        for (let lift = 0; lift <= top; lift += 2) {
          const shown = view.liftOf({ lift }, pr, ay);
          assert.ok(ys - ay - shown >= 2 * BAR_FLOOR, `${map} ${vw}x${vh}: lifted ${lift}, its head at ${ys - ay - shown}`);
          assert.ok(shown >= Math.min(2 * lift, 0.6 * (ys - ay - 2 * BAR_FLOOR)) - 1, `${map} ${vw}x${vh}: lifted ${lift}, still drawn high`);
        }
      }
    }
  }
});

