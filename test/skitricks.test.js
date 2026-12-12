// Jump tricks in the ski race (Taylor 2026-12-12): a flick off a kicker is a spin or a backflip, and
// landing it is a short boost. (No canvas stub here: the race runs without pictures outside a browser.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { SkiRace } from '../js/skirace.js';
import { FLICK, TRICKS } from '../js/skirules.js';

function race(map = 'bg-meadow') {
  const g = new SkiRace({ W: 240, H: 150, kid: { name: 'A', buddy: { species: 'fox', outfit: {} }, gear: { skis: 1 } }, visitor: { name: 'B', buddy: { species: 'bear', outfit: {} }, gear: { skis: 1 } }, best: 500, map, day: '2026-12-01', season: 'winter', snow: 'icy', seed: 5, chase: false, auto: true });
  g.tap(); while (g.phase !== 'play') g.step(1 / 60);
  g.touch = {}; // (a finger down, for the flicks)
  return g;
}
/** Rides (autopilot) to the next take-off of the given kind, returns the kicker. */
function toTakeoff(g, big) {
  for (let i = 0; i < 60 * 60; i += 1) { g.step(1 / 60); const k = g.kid; if (k.air > 0 && k.jump && !k.lane && k.airMax - k.air < 0.03 && (!big || k.airMax >= 0.59)) return k.jump; }
  return null;
}
const flick = (g, dx, dy) => { for (let i = 0; i < 4; i += 1) g.slide(dx / 4, dy / 4); };

test('skis: a sideways flick off a kicker is a spin, landed with a boost; the place stays put', () => {
  const g = race(); const k = g.kid;
  assert.ok(toTakeoff(g, false));
  const place = k.place;
  flick(g, 40, 0);
  assert.equal(k.trick?.kind, 'spin');
  assert.equal(k.place, place, 'the flick does not steer');
  assert.ok(k.trick.dur <= k.air, 'fits the air left');
  while (k.air > 0) g.step(1 / 60);
  assert.equal(k.trick, null);
  assert.equal(g.tricks, 1);
  assert.ok(k.trickT > 0 && k.trickK === TRICKS.spin.k);
});

test('skis: an up flick is a backflip on a big kicker, a spin on a plain one; a short slide is no flick', () => {
  const g = race(); const k = g.kid;
  assert.ok(toTakeoff(g, true), 'a big kicker on this hill');
  flick(g, 0, -(FLICK.px + 4));
  assert.equal(k.trick?.kind, 'flip');
  const g2 = race(); const k2 = g2.kid;
  toTakeoff(g2, false);
  if (k2.airMax < 0.59) { flick(g2, 0, -(FLICK.px + 4)); assert.equal(k2.trick?.kind, 'spin'); }
  const g3 = race(); toTakeoff(g3, false);
  flick(g3, 20, 0);
  assert.equal(g3.kid.trick, null);
});

test('skis: too late in the flight, no trick', () => {
  const g = race(); const k = g.kid;
  toTakeoff(g, false);
  while (k.air > k.airMax * 0.4) g.step(1 / 60);
  flick(g, 40, 0);
  assert.equal(k.trick, null);
});
