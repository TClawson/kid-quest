import test from 'node:test';
import assert from 'node:assert/strict';
import { ROUTES, needle, zoneAt, catchWindows, visCatch, waitFor, reachFor, MISS, VIS_THROW, SLACK, WANDER, wanderAt } from '../js/football.js';

const share = (zone, tier) => { let n = 0; for (let i = 0; i < 1000; i += 1) if (zoneAt((i + 0.5) / 1000, tier) === zone) n += 1; return n / 1000; };

test('aiming: green is a narrow band in the middle, a little wider with a better ball', () => {
  assert.equal(zoneAt(0.5), 'green');
  assert.equal(zoneAt(0.6), 'yellow');
  assert.equal(zoneAt(0.95), 'red');
  assert.ok(share('green', 1) < 0.1, 'a perfect throw is hard');
  assert.ok(share('green', 3) > share('green', 1));
  assert.equal(needle(0, 1), 0);
  assert.ok(Math.abs(needle(1.5, 1) - 0.5) < 1e-9);
  assert.ok(ROUTES.deep.sweep < ROUTES.short.sweep, 'the needle is faster for deep throws');
});

test('catching: roomy windows, a bit smaller for deep throws, bigger with a better ball', () => {
  const w = (r, z, t) => catchWindows(r, z, t).green;
  assert.ok(w('deep', 'green', 1) < w('short', 'green', 1));
  assert.ok(w('deep', 'red', 1) >= 0.11, 'timing the catch is still doable, even deep');
  assert.equal(w('short', 'red', 1), w('short', 'green', 1), "a wobbly throw doesn't make the timing harder");
  assert.ok(w('short', 'green', 3) > w('short', 'green', 1));
  for (const r of Object.keys(ROUTES)) assert.ok(catchWindows(r, 'green').yellow > catchWindows(r, 'green').green);
  assert.ok(reachFor(3) > reachFor(1));
  assert.ok(catchWindows('short', 'green', 3).green >= 1.5 * catchWindows('short', 'green', 1).green, 'a super ball helps a lot');
  assert.ok(share('green', 3) >= 2 * share('green', 1) * 0.99, 'a super ball doubles green');
  assert.ok(MISS.red > MISS.yellow && MISS.yellow > MISS.green);
});

test('the visitor throws green about a third of the time, catches good throws more often, and less on long routes', () => {
  assert.ok(VIS_THROW.green <= 0.4, 'the visitor throws a perfect spiral about a third of the time');
  assert.ok(visCatch('short', 'green') > visCatch('short', 'yellow') && visCatch('short', 'yellow') > visCatch('short', 'red'));
  assert.ok(visCatch('deep', 'green') < visCatch('short', 'green'));
});

test('longer throws stay up longer, and the thrower waits just long enough to get there', () => {
  assert.ok(ROUTES.short.flight < ROUTES.medium.flight && ROUTES.medium.flight < ROUTES.deep.flight);
  for (const [toCone, off, r] of [[60, 0, 'short'], [100, 12, 'medium'], [160, 26, 'deep']]) {
    const wait = waitFor(toCone, off, ROUTES[r].flight);
    const spare = wait + ROUTES[r].flight - (toCone + off) / 60;
    assert.ok(Math.abs(spare - SLACK) < 1e-9, `${r}: ${SLACK} s to spare`);
  }
  assert.ok(waitFor(160, 0, ROUTES.deep.flight) > waitFor(40, 0, ROUTES.short.flight), 'longer routes wait longer');
  assert.equal(waitFor(0, 0, 2), 0.3, 'never throws right away');
});

test('a spiral lands where it was aimed; yellow throws wander a bit, red ones a lot, slower than a buddy runs', () => {
  const ph = [0.3, 1.1, 2.2, 4];
  assert.deepEqual(wanderAt('green', 1, ph), [0, 0]);
  assert.deepEqual(wanderAt('red', 0, ph), [0, 0], 'starts where it was aimed');
  assert.ok(WANDER.red > WANDER.yellow && WANDER.yellow > 0);
  const most = (zone) => { let far = 0; let fast = 0; let prev = wanderAt(zone, 0, ph);
    for (let s = 0.01; s < 3; s += 0.01) { const p = wanderAt(zone, s, ph); far = Math.max(far, Math.hypot(...p)); fast = Math.max(fast, Math.hypot(p[0] - prev[0], p[1] - prev[1]) / 0.01); prev = p; }
    return { far, fast }; };
  assert.ok(most('red').far > most('yellow').far && most('yellow').far > reachFor(1) * 0.5);
  assert.ok(most('red').fast < 60 * 0.8, 'a buddy can keep up with it');
});

test('throw speed is random per throw, within a modest range', async () => {
  const { FLIGHT_MIN, FLIGHT_MAX } = await import('../js/football.js');
  assert.ok(FLIGHT_MIN < 1 && FLIGHT_MAX > 1 && FLIGHT_MAX - FLIGHT_MIN >= 0.3 && FLIGHT_MIN >= 0.8 && FLIGHT_MAX <= 1.3);
});

test('Forest Village: the last dropped ball is fetched before the round ends, so its points are in the score and the best', async () => {
  const ctx2d = new Proxy({}, { get: (t, k) => (k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k === 'canvas' ? { width: 1, height: 1 } : () => {}) });
  globalThis.document ??= { createElement: () => ({ getContext: () => ctx2d }) };
  const { Football } = await import('../js/football.js');
  const who = (name) => ({ buddy: { species: 'fox', outfit: {} }, name, gear: {} });
  let fetched = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const g = new Football({ W: 246, H: 120, map: 'bg-meadow', seed, kid: who('Sam'), visitor: who('Max') });
    g.tap(1, 1);
    // the kid's buddy never catches a thing
    for (let i = 0; i < 200 * 30 && g.phase !== 'over'; i += 1) {
      if (g.down.stage === 'pick') g.tap(g.down.cones.short[0], g.down.cones.short[1]);
      else if (g.down.stage === 'aim' && g.down.thrower === g.kid && i % 20 === 0) g.tap(5, 5);
      if (g.dog?.got) fetched += 1;
      g.step(1 / 30);
    }
    assert.equal(g.phase, 'over');
    const score = g.score;
    for (let i = 0; i < 90; i += 1) g.step(1 / 30);
    assert.equal(g.score, score, 'nothing is added after the end');
    assert.equal(g.best, score, 'the best is what the end screen says');
  }
  assert.ok(fetched, 'the dog did fetch');
});
