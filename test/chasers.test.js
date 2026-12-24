// Map chasers in the sled and ski games (chasers.js): a yeti (or Bigfoot, a dragon, a big wave,
// a lava flow...) turns up in about one run in four, a while in. The buddy goes twice as fast;
// a lunge on a buddy down low is a bonk (points lost, back to normal speed, the chaser laughs),
// a jump (sled) or a swerve (skis) dodges it. Taylor's rule: bonked soon after it shows up is a
// loss, about 6 seconds ahead is even, longer is a big win.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHASERS, CHASER_IDS, MAP_CHASERS, chaserFor, rollChase, Chase, gapAt, sledChasePoints, SLED_SCORE, SKI_HIT_SECS, SKI_ESCAPE_SECS, SKI_CHASE_CLOCK,
  CHANCE, SPEED_UP, APPEAR_T, FIRST_ATTACK, TELL, DASH, MAX_T, CHEER_T,
} from '../js/chasers.js';
import { HILL_IDS } from '../js/slopes.js';
import { readFileSync } from 'node:fs';
import { SkiRules, PACE } from '../js/skirules.js';
import { CHASE, CHASE_HILLS, chaseRoom, LAUGH_AT, followFor, laneX } from '../js/skichase.js';
import { chaserBack, BACK_IDS, BACK_KS, BACK_FRAMES, BACK_USE, LUNGE_HW } from '../js/chaserbacks.js';
import { chaserBuf, FRAMES, OWN_BACKS } from '../js/chaserart.js';
import { SIZES } from '../js/skiart.js';
import { wordBeside, liftClear } from '../js/skihud.js';

globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {}, fillRect() {}, drawImage() {} }) }) };
const { Sledding, CHASE_FROM, CHASE_TO } = await import('../js/sledding.js');
const { SkiRace, canvasFor } = await import('../js/skirace.js');
const { SkiView, D_S } = await import('../js/skiview.js');

const kid = { name: 'A', buddy: { species: 'fox', outfit: {} }, gear: { sled: 1, skis: 1 } };
const visitor = { name: 'B', buddy: { species: 'bear', outfit: {} }, gear: {} };

test('every map has a chaser all year, its own in winter where it snows', () => {
  for (const map of HILL_IDS) for (const season of ['spring', 'summer', 'autumn', 'winter']) {
    const c = chaserFor(map, season);
    assert.ok(c && CHASERS[c.id], `${map} ${season}`);
    assert.ok(c.name && c.lunge && c.laugh && c.tired, `${c.id} has its words`);
  }
  assert.equal(chaserFor('bg-meadow', 'winter').id, 'yeti');
  assert.equal(chaserFor('bg-meadow', 'summer').id, 'bigfoot');
  assert.equal(chaserFor('bg-castle', 'winter').id, 'icedragon');
  assert.equal(chaserFor('bg-volcano', 'summer').id, 'lava');
  assert.equal(chaserFor('bg-sunset', 'summer').id, 'wave');
  assert.equal(chaserFor('bg-west', 'winter').id, 'bison', 'a bison stampede in the west, all year');
  assert.equal(chaserFor('bg-keys', 'winter').id, 'lime', 'a giant key lime in the Keys, all year');
  assert.equal(CHASERS.bison.body, 'bison');
  for (const s of ['summer', 'winter']) assert.equal(chaserFor('bg-zion', s).id, 'turkey', 'a very cross turkey in Zion, all year');
  assert.equal(CHASERS.turkey.body, 'turkey');
  assert.equal(chaserFor('bg-nowhere', 'summer').id, 'bigfoot');
  assert.deepEqual(Object.keys(MAP_CHASERS).sort(), [...HILL_IDS].sort());
  // every chaser is used on some map
  const used = new Set(Object.values(MAP_CHASERS).flatMap((m) => Object.values(m)));
  assert.deepEqual([...used].sort(), [...CHASER_IDS].sort());
});

test('about one run in four gets a chaser, a while into the run', () => {
  let n = 0;
  for (let i = 0; i < 2000; i += 1) {
    const at = rollChase(`run:${i}`, 1600, 3200);
    if (at != null) { n += 1; assert.ok(at >= 1600 && at <= 3200); }
  }
  assert.ok(Math.abs(n / 2000 - CHANCE) < 0.04, `${n} of 2000`);
  assert.ok(rollChase('x', 1, 2, true) != null);
  assert.equal(rollChase('x', 1, 2, false), null);
});

test('the chase clock: a fright, then a tell before every lunge, quicker as it goes, and it tires', () => {
  const C = new Chase(CHASERS.yeti);
  const said = [];
  for (let t = 0; t < 30 && C.phase !== 'tired'; t += 0.01) { const s = C.step(0.01); if (s) said.push([s, +C.chaseT.toFixed(2)]); if (C.attack === 'dash' && !C.checked) C.dodged(); }
  assert.equal(said[0][0], 'tell');
  assert.ok(Math.abs(said[0][1] - FIRST_ATTACK) < 0.05);
  assert.equal(said[1][0], 'dash');
  assert.ok(Math.abs(said[1][1] - said[0][1] - TELL) < 0.05, 'the tell gives time to react');
  assert.ok(gapAt(0) > gapAt(MAX_T), 'lunges come quicker');
  assert.ok(gapAt(0) > TELL + DASH + 0.6, 'never back to back');
  assert.equal(C.phase, 'tired');
  assert.ok(C.chaseT >= MAX_T && C.chaseT < MAX_T + 1.2);
  assert.ok(C.dodges >= 5);
  const H = new Chase(CHASERS.lava); H.step(APPEAR_T + 0.01); H.hit();
  assert.equal(H.phase, 'cheer'); assert.equal(H.fast, false);
  let t = 0; while (H.phase !== 'gone' && t < 10) { H.step(0.05); t += 0.05; }
  assert.ok(t >= CHEER_T, 'it laughs a while, then runs off');
});

test("Taylor's rule on the sled: bonked soon is a loss, about 5 s ahead breaks even, longer is a big win", () => {
  // what a chase pays by the time it gets you, t seconds in (dodging every lunge until then)
  const at = (t, hit = true) => {
    const C = new Chase(CHASERS.yeti); let secs = 0;
    while (secs < t) { C.step(0.05); if (C.phase === 'chase') secs += 0.05; if (C.attack === 'dash' && !C.checked) C.dodged(); }
    return sledChasePoints({ secs, dodges: C.dodges, hit, escaped: !hit && t >= MAX_T });
  };
  assert.ok(at(2) < -80, `bonked at 2 s: ${at(2)}`);
  assert.ok(at(4) < 0, `bonked at 4 s: ${at(4)}`);
  assert.ok(Math.abs(at(5)) <= 50, `about even near 5 s: ${at(5)}`);
  assert.ok(at(6.5) > 0, `bonked at 6.5 s: ${at(6.5)}`);
  assert.ok(at(9) > 100, `bonked at 9 s: ${at(9)}`);
  assert.ok(at(MAX_T, false) > 350, `outran it: ${at(MAX_T, false)}`);
});

const sled = (opts = {}) => new Sledding({ W: 213, H: 133, map: opts.map || 'bg-meadow', seed: 3, day: '2026-12-08', season: 'winter', chase: opts.chase ?? true, kid, visitor });

test('sled: the yeti turns up, the buddy is scared and goes twice as fast', () => {
  const g = sled();
  assert.ok(g.chaseAt >= CHASE_FROM && g.chaseAt <= CHASE_TO);
  g.hazards.length = 0; g.gaps.length = 0; g.ramps = g.ramps.filter((p) => p.big); g.ledges.length = 0;
  g.tap(); g.release();
  while (!g.chase) g.step(1 / 30);
  assert.equal(g.chase.c.id, 'yeti');
  assert.ok(g.kidP.brain.target.arousal === 1, 'scared');
  while (g.chase.phase === 'appear') g.step(1 / 30);
  const R = g.rider;
  for (let i = 0; i < 20; i += 1) g.step(1 / 30);
  assert.ok(R.v > g.targetSpeed.call({ ...g, chase: null }, R.x, R.build) * 1.6, `fast: ${R.v.toFixed(0)}`);
  assert.equal(sled({ chase: false }).chaseAt, null);
});

test('sled: flying off a bump or a ramp on its own is no dodge: the kid has to jump for it', () => {
  const g = sled();
  g.hazards.length = 0; g.gaps.length = 0; g.ramps = g.ramps.filter((p) => p.big); g.ledges.length = 0; g.craters.length = 0;
  g.tap(); g.release();
  while (!g.chase || g.chase.attack !== 'dash') g.step(1 / 30);
  // up in the air without a press
  const R = g.rider; R.on = null; R.y = g.groundAt(R.x) - 40; R.vy = -40;
  while (g.chase.phase === 'chase') g.step(1 / 30);
  assert.equal(g.chase.hits, 1);
  assert.equal(g.chase.dodges, 0);
});

test('sled: after a dodge, landing on the chaser as it scrambles back is a bonk too', () => {
  const g = sled();
  g.hazards.length = 0; g.gaps.length = 0; g.ramps = g.ramps.filter((p) => p.big); g.ledges.length = 0; g.craters.length = 0;
  g.tap(); g.release();
  while (!g.chase || g.chase.attack !== 'tell' || g.chase.attackT < 0.4) g.step(1 / 30);
  g.tap(); for (let i = 0; i < 6; i += 1) g.step(1 / 30); g.release();
  while (g.chase.attack !== 'back') g.step(1 / 30);
  assert.equal(g.chase.dodges, 1);
  // drop straight back onto the snow while it's still under the sled
  const R = g.rider; R.on = 'g'; R.y = g.groundAt(R.x); R.vy = 0;
  while (g.chase.attack === 'back' && g.chase.phase === 'chase') g.step(1 / 30);
  assert.equal(g.chase.hits, 1, 'bumped into it');
});

test('sled: jump the lunge for points; stay down and it bonks you, laughs and leaves', () => {
  const g = sled();
  g.hazards.length = 0; g.gaps.length = 0; g.ramps = g.ramps.filter((p) => p.big); g.ledges.length = 0; g.craters.length = 0;
  g.tap(); g.release();
  while (!g.chase || g.chase.attack !== 'tell') g.step(1 / 30);
  // jump late in the tell
  while (g.chase.attackT < TELL - 0.2) g.step(1 / 30);
  let p0 = g.points.kid;
  g.tap(); for (let i = 0; i < 6; i += 1) g.step(1 / 30); g.release();
  while (g.chase.attack === 'dash' || g.chase.attack === 'tell') g.step(1 / 30);
  assert.equal(g.chase.dodges, 1, 'dodged');
  assert.ok(g.points.kid >= p0 + SLED_SCORE.dodge);
  // the next one: stay on the ground
  while (g.chase.attack !== 'dash') g.step(1 / 30);
  p0 = g.points.kid;
  while (g.chase.phase === 'chase') g.step(1 / 30);
  assert.equal(g.chase.phase, 'cheer');
  assert.ok(g.points.kid <= p0 - SLED_SCORE.hit + 10, 'points lost');
  assert.ok(g.rider.tumble > 0, 'bonk');
  assert.equal(g.chase.fast, false, 'back to normal speed');
  while (g.chase.phase !== 'gone') g.step(1 / 30);
  assert.equal(g.ch.face, -1, 'it runs back off the screen');
});

const ski = (opts = {}) => {
  const g = new SkiRace({ W: 240, H: 150, map: opts.map || 'bg-volcano', season: opts.season || 'summer', day: '2026-12-01', seed: opts.seed || 7, chase: opts.chase ?? true, kid, visitor });
  g.ready = () => true; // (no pictures to paint here)
  return g;
};
const skiTo = (g, until, secs = 120) => { for (let i = 0; i < 60 * secs && !until(); i += 1) g.step(1 / 60); };
// nothing in the way: no trees or rocks on the piste, no lava, kickers, pads or patches (the chase alone)
const clear = (g) => { const S = g.S; S.things = S.things.filter((h) => h.r == null); S.lava.length = 0; S.kickers.length = 0; S.pads.length = 0; S.patches.length = 0; };
// out of the lane by half the piste, toward the middle
const awayFrom = (g) => { const a = g.ch.lane; g.kid.place = a > 0 ? a - 0.55 : a + 0.55; };
const rules = (opts = {}) => { const g = new SkiRules({ seed: opts.seed || 3, map: opts.map || 'bg-meadow', season: opts.season || 'winter', snow: 'powder', tier: 2, visTier: 1, fixed: true, auto: opts.auto ?? false, chase: opts.chase ?? true }); return g; };

test('skis: the lava flow charges along a line; steer out of it, or it bonks you and adds time', () => {
  const g = ski();
  assert.ok(g.chaseAt != null);
  clear(g);
  g.tap(10, 50); g.step(3);
  // hold the finger still: the buddy tucks down its line
  skiTo(g, () => g.chase?.attack === 'tell' && g.chase.attackT > CHASE.follow + 0.02);
  assert.equal(g.chase.c.id, 'lava');
  assert.equal(g.kid.fac, PACE.top, 'chased: 2x');
  assert.ok(g.kid.v > g.S.pace * g.kid.gear.speed * 1.5, `fast: ${g.kid.v.toFixed(0)} (the hill's pace ${(g.S.pace * g.kid.gear.speed).toFixed(0)})`);
  // swerve: move the line well away from the lane it marked
  awayFrom(g);
  skiTo(g, () => g.chase.attack === 'back');
  assert.equal(g.chase.dodges, 1, 'dodged');
  assert.equal(g.chase.hits, 0);
  // the next one: stay on its lane
  skiTo(g, () => g.chase.attack === 'tell' && g.chase.attackT > CHASE.follow + 0.02);
  g.kid.place = g.ch.lane;
  skiTo(g, () => g.chase.phase !== 'chase');
  assert.equal(g.chase.phase, 'cheer');
  assert.equal(g.penalty, SKI_HIT_SECS);
  assert.ok(g.kid.spin > 0, 'a bonk: the buddy tumbles');
  assert.ok(g.chasedT > 0 && Number.isInteger(g.chasedT), `chased ${g.chasedT} s (whole seconds)`);
  assert.ok(Math.abs(g.kidTime() - (g.raceT + SKI_HIT_SECS - SKI_CHASE_CLOCK * g.chasedT)) < 1e-9, 'time added (and the slow clock\'s share of each second chased off)');
  assert.equal(g.chase.fast, false, 'back to normal speed');
  assert.ok(SPEED_UP === 2);
  // it laughs beside the buddy, then runs off
  assert.equal(g.ch.mode, 'laugh');
  skiTo(g, () => g.chase.phase === 'leave');
  skiTo(g, () => g.ch.mode === 'flee', 1);
  assert.equal(g.ch.mode, 'flee');
});

test('skis: the tell lasts 1.0 s; its lane follows where the buddy is heading for 0.3 s, then it stays', () => {
  const g = rules({ map: 'bg-volcano', season: 'summer', seed: 5 });
  clear(g); g.tap(); g.step(0);
  let told = null; let dashAt = null;
  skiTo(g, () => { if (g.chase?.attack === 'tell' && told == null) told = g.t; return told != null; });
  // aimed where the buddy is heading (a place across the piste a moment ahead)
  const K = g.kid; const head = g.S.aAt(K.x + Math.sin(K.head) * K.v * CHASE.lead, K.z + K.v * CHASE.lead);
  assert.ok(Math.abs(g.ch.lane - Math.max(-1, Math.min(1, head))) < 0.02, `the lane ${g.ch.lane.toFixed(2)} where it heads ${head.toFixed(2)}`);
  // steer: for its first 0.3 s the lane goes with the heading
  const a0 = g.ch.lane; K.place = a0 > 0 ? a0 - 0.7 : a0 + 0.7;
  skiTo(g, () => g.chase.attackT > CHASE.follow - 0.03);
  assert.ok(Math.abs(g.ch.lane - a0) > 0.05, 'it follows the heading at first');
  skiTo(g, () => g.chase.attackT > CHASE.follow + 0.02);
  const locked = g.ch.lane; assert.equal(g.ch.locked, true);
  K.place = locked > 0 ? locked - 0.6 : locked + 0.6;
  skiTo(g, () => { if (g.chase.attack === 'dash' && dashAt == null) dashAt = g.t; return dashAt != null; });
  assert.equal(g.ch.lane, locked, 'then it stays: steering out of it works');
  assert.ok(Math.abs(dashAt - told - CHASE.tell) < 0.03, `the skis' tell: ${(dashAt - told).toFixed(2)} s`);
  assert.equal(CHASE.tell, 1.0);
  assert.equal(CHASE.follow, 0.3);
});

test('skis: a lunge passes harmlessly under a buddy in the air or in a shortcut\'s chute (a dodge)', () => {
  for (const where of ['air', 'chute']) {
    const g = rules({ map: 'bg-volcano', season: 'summer', seed: 5 });
    clear(g); g.tap(); g.step(0);
    skiTo(g, () => g.chase?.attack === 'dash');
    // right in its lane as it comes by, but up in the air / in a chute
    const K = g.kid; const lane = where === 'chute' ? g.S.sections[0] : null;
    skiTo(g, () => {
      K.place = g.ch.lane; K.x = g.S.xAt(g.ch.lane, K.z);
      if (where === 'air') { K.air = Math.max(K.air, 0.3); K.airMax = 0.6; } else { K.lane = lane; K.off = 0; }
      return g.chase.checked;
    }, 2);
    assert.equal(g.chase.hits, 0, where);
    assert.equal(g.chase.dodges, 1, `${where}: it counts as a dodge`);
  }
});

test('skis: touching the chaser as it falls back beside you is a bonk too', () => {
  const g = rules({ map: 'bg-meadow', season: 'winter', seed: 4 });
  clear(g); g.tap(); g.step(0);
  skiTo(g, () => g.chase?.attack === 'tell' && g.chase.attackT > CHASE.follow + 0.02);
  awayFrom(g);
  skiTo(g, () => g.chase.attack === 'back');
  assert.equal(g.chase.dodges, 1);
  // steer into it as it drops back past the buddy
  skiTo(g, () => { g.kid.place = g.S.aAt(g.ch.x, g.kid.z); g.kid.x = g.ch.x; return g.chase.phase !== 'chase' || g.chase.attack !== 'back'; }, 2);
  assert.equal(g.chase.hits, 1, 'bumped into it');
  assert.equal(g.penalty, SKI_HIT_SECS);
});

test('skis: last until it tires and it gives up: time off, and the race clock shows it', () => {
  const g = rules({ map: 'bg-meadow', season: 'summer', seed: 6 });
  clear(g); g.tap(); g.step(0);
  skiTo(g, () => { if (g.chase?.attack === 'tell' && g.chase.attackT > CHASE.follow && g.chase.attackT < CHASE.follow + 0.05) awayFrom(g); return g.chase && g.chase.phase !== 'chase' && g.chase.phase !== 'appear'; });
  assert.equal(g.chase.phase, 'tired');
  assert.equal(g.chase.hits, 0);
  assert.ok(g.chase.dodges >= 3, `dodges ${g.chase.dodges}`);
  assert.ok(g.chase.chaseT >= MAX_T - 0.05 || g.kid.z > g.S.len - g.kid.v * CHASE.end - 1, 'it tires at MAX_T (or gives up before the finish)');
  assert.equal(g.penalty, -SKI_ESCAPE_SECS);
  assert.ok(Math.abs(g.kidTime() - (g.raceT - SKI_ESCAPE_SECS - SKI_CHASE_CLOCK * g.chasedT)) < 1e-9);
  skiTo(g, () => g.kid.done);
  assert.ok(Math.abs(g.kid.done - Math.max(0.1, g.raceT - SKI_ESCAPE_SECS - SKI_CHASE_CLOCK * g.chasedT)) < 0.05, 'the time at the line: 2 s off, and half of each second chased');
});

test('skis: chased, the race is at 2x at once; after a bonk the clean-skiing rule takes over', () => {
  const g = rules({ map: 'bg-volcano', season: 'summer', seed: 5 });
  clear(g); g.tap(); g.step(0);
  skiTo(g, () => !!g.chase);
  // a hit just before: the low factor, the clean clock at zero
  g.kid.fac = PACE.low; g.kid.cleanT = 0;
  skiTo(g, () => g.chase.fast);
  g.step(1 / 60);
  assert.equal(g.kid.fac, PACE.top, '2x at once');
  skiTo(g, () => g.chase.attack === 'tell' && g.chase.attackT > CHASE.follow + 0.02);
  g.kid.place = g.ch.lane;
  skiTo(g, () => g.chase.phase === 'cheer');
  assert.equal(g.kid.fac, PACE.low, 'a bonk is a hit: back to the low factor');
  assert.ok(g.kid.cleanT < 0.1);
  skiTo(g, () => g.kid.spin <= 0, 5); g.step(1);
  assert.ok(g.kid.fac < PACE.top - 0.1, 'it climbs back only by skiing clean');
});

test('skis: the chase ends (a bonk, or tired) before the finish line, on every hill with a chaser and every seed', () => {
  for (const map of CHASE_HILLS) for (const season of ['winter', 'summer']) for (let seed = 1; seed <= 10; seed += 1) {
    const g = rules({ map, season, seed, auto: true });
    g.tap(); let endZ = null;
    for (let i = 0; i < 60 * 120 && !g.kid.done; i += 1) {
      g.step(1 / 60);
      if (endZ == null && g.chase && g.chase.phase !== 'appear' && g.chase.phase !== 'chase') endZ = g.kid.z;
    }
    assert.ok(g.chase, `${map} ${season} ${seed}: it turned up`);
    assert.ok(endZ != null && endZ < g.S.len, `${map} ${season} ${seed}: over at ${endZ?.toFixed(0)} of ${g.S.len}`);
  }
});

test('skis: a tell waits until the buddy can steer out of it', () => {
  const at = (g, z, x, o = {}) => { const K = g.kid; K.z = z; K.x = x; K.place = g.S.aAt(x, z); K.head = 0; K.v = g.S.pace * 2; K.air = 0; K.spin = 0; K.lane = null; K.ground = 0; K.done = 0; Object.assign(K, o); g.ch = { lane: K.place }; return chaseRoom(g); };
  const open = (g) => { const S = g.S; for (let z = S.len * 0.2; z < S.len * 0.8; z += 7) if (at(g, z, S.center(z))) return z; return null; };
  // an open stretch of the meadow: yes; in the air, in a chute, up a kicker's ramp, in a spin: no
  const g = rules({ map: 'bg-meadow' }); clear(g);
  const z = open(g); assert.ok(z != null, 'room somewhere');
  const x = g.S.center(z);
  assert.equal(at(g, z, x, { air: 0.5 }), false, 'not in the air');
  assert.equal(at(g, z, x, { air: 0.1 }), true, 'but in a flight\'s last moment: it lands before it leans out');
  assert.equal(at(g, z, x, { lane: g.S.sections[0] }), false, 'not in a chute');
  assert.equal(at(g, z, x, { ground: 2 }), false, 'not up a ramp');
  assert.equal(at(g, z, x, { spin: 0.5 }), false, 'not in a spin');
  // a chute's way in: near the gap in the trees, heading for it
  const s = g.S.sections[0]; const zw = s.gate - 20 * g.F;
  assert.equal(at(g, zw, s.line(Math.max(zw, s.z0))), false, 'not at a chute\'s way in');
  // the lane never over a kicker's landing ahead: heading straight for a kicker
  const g2 = rules({ map: 'bg-meadow' }); const kk = g2.S.kickers.find((q) => q.z > g2.S.len * 0.25);
  assert.equal(at(g2, kk.z - g2.S.pace * 2 * 0.6, kk.x), false, 'not with a kicker in its lane');
  // the hills' own twists, no wider than fairness needs: an alley wide enough to step out of the lane,
  // but not one whose walls leave no room; a crevasse row near enough that it could not get back to the
  // bridge after leaning out, but not one far enough on (its lunge comes inside the row's warning); a
  // gravity well's pull and the wind's turn, drifted with; a boost pad in its lane
  const find = (want, wipe = true) => { for (const m of HILL_IDS) for (const season of ['winter', 'summer']) { const h = rules({ map: m, season }); if (want(h.S)) { if (wipe) clear(h); return h; } } return null; };
  const ga = find((S) => S.alleys.length); const al = ga.S.alleys[0];
  assert.equal(at(ga, al.z0 - ga.S.pace, ga.S.center(al.z0 - ga.S.pace)), true, 'just before an alley wide enough to step out of the lane');
  assert.equal(at(ga, al.z0 + 4, ga.S.center(al.z0 + 4)), true, 'in an alley wide enough to step out of the lane');
  const wall = ga.S.wallAt; ga.S.wallAt = (zz) => Math.min(wall(zz), CHASE.hw + CHASE.hit + 8);
  assert.equal(at(ga, al.z0 + 4, ga.S.center(al.z0 + 4)), false, 'not in an alley whose walls leave no room to step out of the lane');
  ga.S.wallAt = wall;
  const gc = find((S) => S.cracks.length); const cr = gc.S.cracks[0]; const vc = gc.S.pace * 2;
  assert.equal(at(gc, cr.z - vc * 1.4, cr.bx), false, 'not with a crevasse row so near that it could not lean out and still cross on the bridge');
  assert.equal(at(gc, cr.z - vc * 1.4, gc.S.center(cr.z - vc * 1.4)), false, '(nor off the bridge\'s line)');
  assert.equal(at(gc, cr.z - vc * 2.6, cr.bx), true, 'a row 2.6 s on: its lunge comes in the row\'s warning, and it steers back to the bridge after');
  const gw = find((S) => S.wells.length); const w = gw.S.wells[0];
  assert.equal(at(gw, w.z - w.rz * 0.5, gw.S.center(w.z - w.rz * 0.5)), true, 'where a gravity well pulls: it drifts with the pull as it holds still');
  const gd = find((S) => S.drift); const turn = 600 * gd.F * 3;
  assert.equal(at(gd, turn - gd.S.pace, gd.S.center(turn - gd.S.pace)), true, 'across the wind\'s turn: it drifts with the wind as it holds still');
  const gp = find((S) => S.pads.length, false); const pd = gp.S.pads.find((q) => q.z > gp.S.len * 0.2);
  assert.equal(at(gp, pd.z - gp.S.pace * 2 * 0.5, pd.x), false, 'not with a boost pad in its lane');
  const gv = find((S) => S.vents.length, false); const vt = gv.S.vents.find((q) => q.z > gv.S.len * 0.2);
  assert.equal(at(gv, vt.z - gv.S.pace * 2 * 0.6, vt.x), false, 'not with a steam vent\'s toss in its lane');
  // a side to get out to has nothing to crash into on the way: a tree on one side leaves the other; a
  // tree on both, no tell (as a place on the piste, a moment ahead)
  const gt = rules({ map: 'bg-meadow' }); clear(gt); const zt = open(gt); const St = gt.S; const ahead = zt + St.pace * 2 * 0.6;
  const tree = (dx) => ({ z: ahead, x: St.xAt(St.aAt(St.center(zt), zt), ahead) + dx, r: 4, kind: 'pine', role: 'tree' });
  const plant = (...dxs) => { St.things = St.things.filter((h) => h.r == null).concat(dxs.map(tree)).sort((p, q) => p.z - q.z); };
  plant(-16); assert.equal(at(gt, zt, St.center(zt)), true, 'a tree on the left: out to the right');
  plant(16); assert.equal(at(gt, zt, St.center(zt)), true, 'a tree on the right: out to the left');
  plant(-16, 16); assert.equal(at(gt, zt, St.center(zt)), false, 'a tree on both sides: it waits');
  plant(0); assert.equal(at(gt, zt, St.center(zt)), false, 'a tree straight ahead: it waits');
  // while it waits the clock waits: the next lunge comes when there is room
  const C = new Chase(CHASERS.yeti, { tell: CHASE.tell }); C.step(APPEAR_T + 0.01);
  for (let i = 0; i < 400; i += 1) C.step(0.01, false);
  assert.equal(C.attack, null, 'no tell without room');
  C.step(0.01, true); assert.equal(C.attack, 'tell');
});

test('skis: on Mudslide Gully\'s mud the lane stays where it is marked from the start (the buddy\'s line follows a moved finger late); everywhere else it follows for 0.3 s', () => {
  for (const map of HILL_IDS) for (const season of ['winter', 'summer']) {
    const S = rules({ map, season }).S;
    assert.equal(followFor(S), S.slip ? 0 : CHASE.follow, `${map} ${season}`);
    assert.equal(S.slip, map === 'bg-rainforest', `${map} ${season}: mud only on Mudslide Gully`);
  }
  const g = rules({ map: 'bg-rainforest', season: 'summer', seed: 5 }); clear(g); g.tap(); g.step(0);
  skiTo(g, () => g.chase?.attack === 'tell');
  const a0 = g.ch.lane; const K = g.kid; K.place = a0 > 0 ? a0 - 0.7 : a0 + 0.7; g.step(1 / 60);
  assert.equal(g.ch.locked, true, 'locked at once');
  skiTo(g, () => g.chase.attack === 'dash');
  assert.equal(g.ch.lane, a0, 'steering does not move it');
  assert.equal(g.chase.dodges + g.chase.hits, 0);
  skiTo(g, () => g.chase.attack === 'back'); assert.equal(g.chase.dodges, 1, 'steered out of it in time, on the mud');
});

test('skis: every lunge can be dodged, on every hill in winter and summer: hold still while the lane is marked, lean out to one side (a ski and 10 px past the lane\'s middle) 0.15 s after it stays, and then steer for what the hill asks next, without a hit', () => {
  // (the autopilot rides each race; each tell it meets is played again from the start of the race with a
  // kid's finger taking over at the tell, to one side and then the other: one side at least gets clear.
  // Once the lunge has dropped back past it, the kid steers for what the hill asks next (the next
  // crevasse row's bridge, an alley's mouth, a gate): as the autopilot does, or with its finger held at a
  // place for a moment first. Clear: no hit at all (no bonk, no tumble, no wall) from the tell until it
  // is past the next of those within 2.5 s, or for 1 s with none; the chase's next tell waits meanwhile)
  const make = (map, season, seed) => { const g = rules({ map, season, seed, auto: true }); g.tap(); return g; };
  const STEER = [null]; for (const d of [0.4, 0.8, 1.4]) for (let k = -6; k <= 6; k += 1) STEER.push({ a: k / 5, d });
  const dodge = (map, season, seed, i0, side, pol) => {
    const h = make(map, season, seed); for (let i = 0; i <= i0; i += 1) h.step(1 / 60);
    // the finger takes over from the autopilot (which steers by a world x): its place where the buddy
    // is, and on the mud its line too, sliding as the buddy is
    const K = h.kid; const S = h.S; const C = h.chase; K.place = K.mp = S.aAt(K.x, K.z); K.mpv = (K.v * Math.sin(K.head)) / S.pw(K.z); K.pin = 0; h.o.auto = false;
    C.nextAttack = Infinity; const hits = h.hits; const to = (a) => { const lim = S.limit(K.z); K.place = Math.max(-lim, Math.min(lim, a)); };
    let stage = 'hold'; let t0 = 0; let zNext = null;
    for (let j = 0; j < 60 * 8 && h.phase === 'play'; j += 1) {
      if (stage === 'hold' && !(C.phase === 'chase' && C.attack === 'tell' && C.attackT < followFor(S) + 0.15)) stage = 'lean';
      if (stage === 'lean') {
        if (C.phase !== 'chase' || !C.attack || (C.attack === 'back' && (h.ch.rel ?? 0) < 0)) {
          stage = 'steer'; t0 = h.t; h.o.auto = !pol;
          const next = [...S.cracks.map((q) => q.z), ...S.alleys.map((q) => q.za), ...S.gates.map((q) => q.z)].filter((z) => z > K.z && z < K.z + K.v * 2.5);
          zNext = next.length ? Math.min(...next) + 5 : null;
        } else to(S.aAt(laneX(h, K.z) + side * (CHASE.hit + 10), K.z));
      }
      if (stage === 'steer' && pol) { if (h.t - t0 < pol.d) to(pol.a); else h.o.auto = true; }
      h.step(1 / 60);
      if (h.hits > hits) return { ok: false, early: stage !== 'steer' || C.hits > 0 };
      if (stage === 'steer' && h.t - t0 >= 1 && (h.t - t0 >= 2.5 || zNext == null || K.z > zNext)) return { ok: true };
    }
    return { ok: h.hits === hits };
  };
  const clearTo = (map, season, seed, i0, side) => { for (const pol of STEER) { const t = dodge(map, season, seed, i0, side, pol); if (t.ok) return true; if (t.early) return false; } return false; };
  let n = 0;
  for (const map of HILL_IDS) for (const season of ['winter', 'summer']) for (const seed of [1, 2]) {
    const g = make(map, season, seed); const tells = []; let was = null;
    for (let i = 0; i < 60 * 120 && g.phase !== 'over'; i += 1) { g.step(1 / 60); const a = g.chase?.attack ?? null; if (a === 'tell' && was !== 'tell') tells.push(i); was = a; }
    for (const i0 of tells) {
      assert.ok(clearTo(map, season, seed, i0, -1) || clearTo(map, season, seed, i0, 1), `${map} ${season} ${seed}: the tell at step ${i0} cannot be dodged either way`);
      n += 1;
    }
  }
  assert.ok(n > 100, `${n} lunges`);
});

test('skis: about one race in four gets a chaser, a while in; opts.chase forces it; on every hill', () => {
  let n = 0;
  for (let seed = 1; seed <= 400; seed += 1) {
    const g = new SkiRace({ W: 240, H: 150, map: 'bg-meadow', season: 'winter', day: '2026-12-01', seed, kid, visitor });
    if (g.chaseAt != null) { n += 1; assert.ok(g.chaseAt >= g.S.len * CHASE.from - 1 && g.chaseAt <= g.S.len * CHASE.to + 1, 'a while into the race'); }
  }
  assert.ok(Math.abs(n / 400 - CHANCE) < 0.06, `${n} of 400`);
  for (const map of CHASE_HILLS) {
    assert.ok(ski({ map, chase: true }).chaseAt != null, `${map}: always`);
    assert.equal(ski({ map, chase: false }).chaseAt, null, `${map}: never`);
  }
  assert.deepEqual([...CHASE_HILLS].sort(), [...HILL_IDS].sort(), 'every hill has its chaser in the race');
  // the playground hands the option to the game
  const src = readFileSync(new URL('../js/playground.js', import.meta.url), 'utf8');
  assert.match(src, /chase: opts\.chase/);
});

// (a chaser's back: from js/chaserbacks.js, or js/chaserart.js for the ones it draws itself)
const backOf = (id, fr, k) => (OWN_BACKS[id] ? OWN_BACKS[id](fr, SIZES[k] * 2) : chaserBack(id, fr, k));
test('every chaser has a back of its own', () => { assert.deepEqual([...BACK_IDS, ...Object.keys(OWN_BACKS)].sort(), [...CHASER_IDS].sort()); });

// ---------- how the chaser looks: what the tell marked is what comes; never over the buddy ----------
test('skis: every chaser\'s lunge is as wide as its lane, and a ski each side at most (sparks and spray included), at every size it is painted', () => {
  assert.ok(LUNGE_HW >= CHASE.hw && LUNGE_HW <= CHASE.hit + 2, `LUNGE_HW ${LUNGE_HW}: the lane's half width ${CHASE.hw}, a ski ${CHASE.hit}`);
  for (const id of CHASER_IDS) for (const k of BACK_KS) {
    const q = backOf(id, 'lunge', k); const { w, h, d } = q.pic; let a = Infinity; let b = -Infinity;
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (d[(y * w + x) * 4 + 3]) { a = Math.min(a, x); b = Math.max(b, x + 1); }
    const f = 2 * SIZES[k]; // (fine px a world px, at the row where it is drawn this size)
    const reach = Math.max(q.ax - a, b - q.ax) / f;
    assert.ok(reach <= LUNGE_HW + 0.5 / f + 0.01, `${id} at size ${k}: its lunge reaches ${reach.toFixed(2)} world px from its middle (at most ${LUNGE_HW})`);
    assert.ok(Math.min(q.ax - a, b - q.ax) / f >= CHASE.hw, `${id} at size ${k}: its lunge is as wide as its lane`);
  }
});

// the view as it places the chaser (its own chaserSpot), with the pictures it keeps (only the sizes
// painted before "Go", BACK_USE) and a stand-in buddy
const backsOf = (id) => Object.fromEntries(BACK_FRAMES.map((fr) => [fr, Object.fromEntries(BACK_USE[fr].map((k) => { const q = backOf(id, fr, k); return [k, { ...q, w: q.pic.w, h: q.pic.h }]; }))]));
const viewFor = (L, backs) => {
  const v = Object.create(SkiView.prototype);
  v.o = { CW: L.CW, CH: L.CH }; v.HZ = Math.round(L.CH / 3); v.Y_S = L.CH - 22; v.R = v.Y_S - v.HZ;
  const kp = { w: 30, h: 48, ax: 15, ay: 47 }; // (a buddy's picture at life size: about this big)
  v.P = { chaser: { backs, side: {} }, kid: { get: () => kp }, scared: { w: 34, h: 52, ax: 17, ay: 51 } };
  return v;
};

test('skis: at the fright and tired the chaser comes up beside the buddy, never higher than its head, half a buddy\'s width clear, on the tablet, the pane and the phone, on every hill', () => {
  const screens = [[1280, 800, 1.5], [1100, 700, 1], [412, 915, 2.625], [360, 640, 2]];
  // (every chaser: each hill in the summer, and the winter's own on Pinecone Hill and Castle Hill)
  const runs = [['bg-meadow', 'winter', 4], ['bg-volcano', 'summer', 4], ['bg-meadow', 'summer', 2], ['bg-castle', 'winter', 2], ...HILL_IDS.filter((m) => m !== 'bg-meadow' && m !== 'bg-volcano').map((m) => [m, 'summer', 2])];
  const backs = {}; const seen = new Set();
  let tired = 0; let frights = 0;
  for (const [map, season, seeds] of runs) for (let seed = 1; seed <= seeds; seed += 1) {
    const id = chaserFor(map, season).id; backs[id] ??= backsOf(id);
    const g = rules({ map, season, seed, auto: true }); g.tap();
    const views = screens.map(([vw, vh, dpr]) => [`${vw}x${vh}`, viewFor(canvasFor(vw, vh, dpr), backs[id])]);
    for (let i = 0; i < 60 * 90 && g.phase !== 'over' && g.chase?.phase !== 'gone'; i += 1) {
      g.step(1 / 60);
      const C = g.chase; const ch = g.ch; if (!C || ch.mode === 'laugh' || ch.mode === 'flee') continue;
      const fright = C.phase === 'appear'; const settling = C.phase === 'chase' && C.chaseT < 0.3 && !C.attack;
      const tiredNow = ch.mode === 'tired'; if (!fright && !settling && !tiredNow) continue;
      const beside = fright || (tiredNow && (C.phase !== 'tired' || C.t >= 0.35)); // (it is beside the buddy; between: on its way there or back behind)
      for (const [name, v] of views) {
        v.camZ = g.kid.z - D_S; v.camX = g.camX;
        const sp = v.chaserSpot(g); if (!sp) continue;
        const kb = v.kidBox(g); const gap = Math.ceil((kb[2] - kb[0]) / 2); const { CW, CH } = v.o;
        const { w, h, d } = sp.q.pic; let top = Infinity; let x0 = Infinity; let x1 = -Infinity; let shown = 0;
        for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
          const X = sp.x + x; const Y = sp.y + y;
          if (!d[(y * w + x) * 4 + 3] || Y >= CH || X < 0 || X >= CW) continue;
          shown += 1; top = Math.min(top, Y); x0 = Math.min(x0, X); x1 = Math.max(x1, X);
        }
        const what = `${map} ${season} seed ${seed} ${name} ${C.phase}${tiredNow ? ' tired' : ''} at ${C.t.toFixed(2)} s`;
        if (!shown) continue;
        assert.ok(top >= kb[1], `${what}: its top at row ${top}, above the buddy's head (${kb[1]})`);
        if (beside) {
          assert.ok(x0 >= kb[2] + gap || x1 < kb[0] - gap, `${what}: over the buddy or too near (it ${x0}..${x1}, the buddy ${kb[0]}..${kb[2]}, half its width ${gap})`);
          if (fright) frights += 1; else tired += 1;
          seen.add(`${id} ${fright ? 'fright' : 'tired'}`);
        }
        if (fright && ch.rise >= 0.99) assert.ok(shown >= 600, `${what}: it shows (${shown} px)`); // (big: cut off by the bottom edge and, on a narrow screen, the side)
      }
    }
  }
  assert.ok(frights > 100 && tired > 100, `seen beside the buddy: ${frights} at the fright, ${tired} tired`);
  for (const id of CHASER_IDS) assert.ok(seen.has(`${id} fright`), `${id}: seen at its fright`);
});

test('skis: the chaser is painted before "Go" at every size a race draws it, and only those (every hill and season, escapes and bonks, every phase)', () => {
  for (const fr of BACK_FRAMES) assert.ok(BACK_USE[fr].length && BACK_USE[fr].every((k) => BACK_KS.includes(k)), fr);
  const screens = [[1280, 800, 1.5], [412, 915, 2.625]];
  const backs = {}; let drawn = 0; const modes = new Set(); const used = Object.fromEntries(BACK_FRAMES.map((fr) => [fr, new Set()]));
  for (const map of HILL_IDS) for (const season of ['winter', 'summer']) for (let seed = 1; seed <= 2; seed += 1) for (const still of [false, true]) {
    const id = chaserFor(map, season).id; backs[id] ??= backsOf(id);
    const g = rules({ map, season, seed, auto: true }); g.tap();
    const views = screens.map(([vw, vh, dpr]) => viewFor(canvasFor(vw, vh, dpr), backs[id]));
    // (still: the buddy stays in the lane once it is marked, so that a lunge lands)
    for (let i = 0; i < 60 * 90 && g.phase !== 'over' && g.chase?.phase !== 'gone'; i += 1) {
      if (still && g.chase?.attack === 'tell' && g.ch.locked) g.kid.place = g.ch.lane;
      g.step(1 / 60);
      const C = g.chase; const ch = g.ch; if (!C || ch.mode === 'laugh' || ch.mode === 'flee') continue;
      for (const v of views) {
        v.camZ = g.kid.z - D_S; v.camX = g.camX;
        const sp = v.chaserSpot(g); if (!sp) continue;
        const what = `${map} ${season} seed ${seed}${still ? ' still' : ''} ${C.phase} ${ch.mode} at ${C.t.toFixed(2)} s`;
        assert.ok(sp.q && sp.q.pic, `${what}: a size not painted`);
        for (const fr of BACK_FRAMES) for (const k of BACK_USE[fr]) if (backs[id][fr][k] === sp.q) used[fr].add(k);
        drawn += 1; modes.add(`${C.phase} ${ch.mode}`);
      }
    }
  }
  assert.ok(drawn > 20000, `drawn ${drawn} times`);
  for (const m of ['appear rise', 'chase run', 'chase lunge', 'chase back', 'tired tired', 'leave tired']) assert.ok(modes.has(m), `seen: ${m} (${[...modes].join(', ')})`);
  for (const fr of BACK_FRAMES) assert.deepEqual([...used[fr]].sort((a, b) => a - b), BACK_USE[fr], `${fr}: every size painted is drawn`);
});

test('skis: the chaser laughs once, and a second time only after the first word has gone', () => {
  assert.ok(LAUGH_AT[1] - LAUGH_AT[0] >= 1.2 && LAUGH_AT[1] < CHEER_T, 'a word shows 1.2 s');
  const g = ski(); clear(g); g.tap(10, 50); g.step(3);
  skiTo(g, () => g.chase?.attack === 'tell' && g.chase.attackT > CHASE.follow + 0.02);
  g.kid.place = g.ch.lane;
  skiTo(g, () => g.chase.phase === 'cheer');
  const seen = [];
  for (let i = 0; i < 60 * 4; i += 1) {
    g.step(1 / 60);
    const now = g.pops.filter((p) => p.who === 'chaser' && p.text === g.chase.c.laugh);
    assert.ok(now.length <= 1, `two laughs at once at ${g.t.toFixed(2)}`);
    for (const p of now) if (!seen.includes(p.at)) seen.push(p.at);
  }
  assert.equal(seen.length, 2, 'it laughs twice in its cheer');
  assert.ok(seen[1] - seen[0] >= 1.2 - 1e-9);
});

test('skis: a word starts clear of one still showing (one line above it); the lunge\'s word goes beside its lane, never on it, the buddy or the visitor\'s marker', () => {
  // floating words: a new one over an old one goes up above it; over two stacked ones, above both
  const old = [0, 100, 60, 120];
  assert.equal(liftClear([10, 105, 50, 125], [old], 2), 27);
  assert.equal(liftClear([100, 105, 140, 125], [old], 2), 0, 'not in its way: it stays');
  const two = [old, [0, 78, 60, 98]];
  const up = liftClear([10, 105, 50, 125], two, 2); assert.ok(125 - up <= 78 - 2, `above both (${up})`);
  // the lunge's word: beside the lane on the side away from the buddy, else beyond the buddy, else none
  const lane = () => [200, 260]; const buddy = [270, 140, 300, 200]; const pill = [120, 185, 200, 200];
  const at = wordBeside(lane, [-1, 1], [190, 170], 60, 16, 4, [buddy, pill], 0, 480);
  assert.ok(at, 'a place');
  const box = [at[0] - 30, at[1] - 8, at[0] + 30, at[1] + 8];
  const meets = (p, q) => p[0] < q[2] && p[2] > q[0] && p[1] < q[3] && p[3] > q[1];
  assert.ok(box[2] <= 200 && !meets(box, pill) && !meets(box, buddy), `beside the lane on the left, clear (${at})`);
  const right = wordBeside(lane, [-1, 1], [190], 60, 16, 4, [buddy], 205, 480);
  assert.ok(right && right[0] - 30 >= 300, `no room on the left: beyond the buddy on the right (${right})`);
  assert.equal(wordBeside(lane, [-1, 1], [190], 60, 16, 4, [buddy], 205, 340), null, 'nowhere: no word');
});

test('skis: the chaser\'s rule in play: a chase of N seconds takes N/2 off the kid\'s clock, a bonk adds 3, an escape takes 2 off; the page\'s rules too', () => {
  assert.deepEqual([SKI_CHASE_CLOCK, SKI_HIT_SECS, SKI_ESCAPE_SECS], [0.5, 3, 2], 'bonk +3 s, half-speed clock (these are Taylor\'s numbers to set)');
  // an escape: every lunge dodged until it tires
  const g = rules({ map: 'bg-meadow', season: 'summer', seed: 6 }); clear(g); g.tap(); g.step(0);
  const dodge = () => { if (g.chase?.attack === 'tell' && g.chase.attackT > CHASE.follow && g.chase.attackT < CHASE.follow + 0.05) awayFrom(g); };
  skiTo(g, () => g.chase);
  const shown = g.raceT;
  skiTo(g, () => { dodge(); return g.chase.phase === 'chase' && g.chase.chaseT > 2; });
  const k0 = g.kidTime(); const t0 = g.raceT;
  skiTo(g, () => { dodge(); return g.raceT >= t0 + 4; });
  assert.equal(g.chase.hits, 0);
  assert.ok(Math.abs(g.kidTime() - k0 - (g.raceT - t0) / 2) < 1e-6, `chased 4 s, the clock went ${(g.kidTime() - k0).toFixed(3)} s`);
  skiTo(g, () => { dodge(); return g.chase.phase !== 'chase'; });
  assert.equal(g.chase.phase, 'tired'); assert.equal(g.chase.hits, 0);
  const N = g.raceT - shown;
  assert.ok(Math.abs(g.chasedT - N) <= 0.5 + 1e-9 && Number.isInteger(g.chasedT), `chased ${N.toFixed(2)} s: counted ${g.chasedT}`);
  assert.equal(g.penalty, -2);
  assert.ok(Math.abs(g.kidTime() - (g.raceT - 2 - g.chasedT / 2)) < 1e-9, 'escaped: 2 off and N/2 off');
  const after = g.kidTime(); const t1 = g.raceT; g.step(1 / 60); g.step(1 / 60);
  assert.ok(Math.abs(g.kidTime() - after - (g.raceT - t1)) < 1e-9, 'after the chase, the clock runs at its own speed again');
  skiTo(g, () => g.kid.done);
  assert.ok(Math.abs(g.kid.done - (g.raceT - 2 - g.chasedT / 2)) < 0.02, 'at the line');
  // a bonk adds 3
  const b = ski(); clear(b); b.tap(10, 50); b.step(3);
  skiTo(b, () => b.chase?.attack === 'tell' && b.chase.attackT > CHASE.follow + 0.02);
  b.kid.place = b.ch.lane;
  skiTo(b, () => b.chase.hits === 1);
  assert.equal(b.penalty, 3);
  assert.ok(Math.abs(b.kidTime() - (b.raceT + 3 - b.chasedT / 2)) < 1e-9);
  const c0 = b.chasedT; skiTo(b, () => b.raceT > 0 && b.chase.phase === 'gone');
  assert.equal(b.chasedT, c0, 'after the bonk the clock is not slow');
  // the page's other rules: bonk +2 with the half clock; as before: bonk +5, the clock at its own speed
  for (const [rule, hit, slow] of [[{ clock: 0.5, hit: 2, escape: 2 }, 2, true], [{ clock: 0, hit: 5, escape: 2 }, 5, false]]) {
    const h = new SkiRace({ W: 240, H: 150, map: 'bg-volcano', season: 'summer', day: '2026-12-01', seed: 7, chase: true, chaseRule: rule, kid, visitor });
    h.ready = () => true; clear(h); h.tap(10, 50); h.step(3);
    skiTo(h, () => h.chase?.attack === 'tell' && h.chase.attackT > CHASE.follow + 0.02);
    h.kid.place = h.ch.lane; skiTo(h, () => h.chase.hits === 1);
    assert.equal(h.penalty, hit);
    assert.ok(Math.abs(h.kidTime() - (h.raceT + hit - (slow ? h.chasedT / 2 : 0))) < 1e-9, JSON.stringify(rule));
  }
});

test('no chaser is cut off at the edge of its drawing', () => {
  for (const id of Object.keys(CHASERS)) for (const f of FRAMES) {
    const { b } = chaserBuf(id, f);
    let edge = 0;
    b.each((x, y) => { if (b.get(x, y) && (x === -b.pad || y === -b.pad || x === b.W - b.pad - 1)) edge += 1; });
    assert.equal(edge, 0, `${id} ${f} touches the edge`);
  }
});
