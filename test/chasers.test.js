// Map chasers in the sled and ski games (chasers.js): a yeti (or Bigfoot, a dragon, a big wave,
// a lava flow...) turns up in about one run in four, a while in. The buddy goes twice as fast;
// a lunge on a buddy down low is a bonk (points lost, back to normal speed, the chaser laughs),
// a jump (sled) or a swerve (skis) dodges it. Taylor's rule: bonked soon after it shows up is a
// loss, about 6 seconds ahead is even, longer is a big win.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHASERS, CHASER_IDS, MAP_CHASERS, chaserFor, rollChase, Chase, gapAt, sledChasePoints, SLED_SCORE, SKI_HIT_SECS,
  CHANCE, SPEED_UP, APPEAR_T, FIRST_ATTACK, TELL, DASH, MAX_T, CHEER_T,
} from '../js/chasers.js';
import { HILL_IDS } from '../js/slopes.js';

globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {}, fillRect() {}, drawImage() {} }) }) };
const { Sledding, CHASE_FROM, CHASE_TO } = await import('../js/sledding.js');
const { SkiRace } = await import('../js/skirace.js');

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
  assert.equal(CHASERS.bison.body, 'bison');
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

const ski = (opts = {}) => new SkiRace({ W: 240, H: 150, map: opts.map || 'bg-volcano', season: 'summer', day: '2026-12-01', seed: 7, chase: opts.chase ?? true, kid, visitor });
const skiTo = (g, until) => { for (let i = 0; i < 30 * 120 && !until(); i += 1) g.step(1 / 30); };

test('skis: the lava flow charges along a line; steer out of it, or it bonks you and adds time', () => {
  const g = ski();
  assert.ok(g.chaseAt != null);
  g.c.hazards.length = 0; g.c.lava.length = 0; g.c.gaps.length = 0;
  g.tap(10, 50); g.step(3); g.tap(10, 50);
  // hold the finger still: the buddy tucks down the middle
  skiTo(g, () => g.chase?.attack === 'tell' && g.chase.attackT > 0.32);
  assert.equal(g.chase.c.id, 'lava');
  assert.ok(g.kid.v > g.c.speed * 1.5, `fast: ${g.kid.v.toFixed(0)}`);
  // swerve: move the line well away from where it's aiming
  g.kid.aim = g.ch.lock + (g.ch.lock > 62 ? -26 : 26); g.touch.aim0 = g.kid.aim; g.touch.y0 = g.touch.yNow;
  skiTo(g, () => g.chase.attack === 'back');
  assert.equal(g.chase.dodges, 1, 'dodged');
  // the next one: stay on the line
  skiTo(g, () => g.chase.attack === 'tell');
  skiTo(g, () => g.chase.attack !== 'tell');
  g.kid.y = g.ch.lock; g.kid.aim = g.ch.lock; g.kid.lane = null;
  skiTo(g, () => g.chase.phase !== 'chase');
  assert.equal(g.chase.phase, 'cheer');
  assert.equal(g.penalty, SKI_HIT_SECS);
  assert.ok(g.kidTime() >= g.raceT + SKI_HIT_SECS - 0.01, 'time added');
  assert.ok(SPEED_UP === 2);
});
