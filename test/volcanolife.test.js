// Volcano Island (js/volcanolife.js): the tiki folk's size and where they stand, an eruption (glow,
// smoke, lava, panic with the villagers running about) and the calm after it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { volcanoLife, tikiGeo, TIKI_LOOKS, MASKS } from '../js/volcanolife.js';
import { world } from './helpers/lifeworld.mjs';

const AW = 448;
const AH = 600;
const HOMES = [[364, 128], [410, 170], [372, 222], [350, 280], [160, 318], [290, 430], [380, 522]]; // villagemaps.js
// the lava river (as the village's canStand sees it): none of them may run into it
const LAVA = (x, y) => Math.abs(y - (300 - x * 0.2)) < 10;
const make = () => volcanoLife({ aw: AW, ah: AH, wall: 20, goal: { x: 360, y: 54 }, tikiHomes: HOMES, canStand: (x, y) => !LAVA(x, y) });

test('the tiki folk are 11 x 20, every look in every mask, feet on the last row', () => {
  const G = tikiGeo();
  assert.ok(G.w >= 10 && G.w <= 12 && G.h >= 19 && G.h <= 21, `${G.w} x ${G.h} (the old ones were 10 x 19)`);
  assert.equal(G.bufs.length, MASKS.length);
  for (const k of G.bufs) for (const look of TIKI_LOOKS) {
    let bottom = -1; let top = 99;
    k[look].each((x, y) => { if (k[look].get(x, y)) { bottom = Math.max(bottom, y); top = Math.min(top, y); } });
    assert.equal(bottom - G.box.y0, G.h - 1, `${look}: on the last row`);
    assert.equal(top - G.box.y0, 0, `${look}: the feathers reach the top`);
  }
  assert.equal(G.mid, (G.w - 1) / 2);
  assert.ok(G.bbox.w === 5 && G.bbox.h === 7, '"!!" 5 x 7');
});

test('an eruption: the crater flares, smoke and lava fly, the villagers panic, then all is calm again', () => {
  const w = world(make, { top: 0, bottom: 400 }, 4);
  let a = w.life.about();
  assert.equal(a.tikis.length, HOMES.length, 'one villager at each home');
  for (const [i, k] of a.tikis.entries()) assert.deepEqual([k.x, k.y], HOMES[i]);
  assert.ok(w.until((b) => b.glow > 0, 40), 'it blows about 2.5 s after the map opens');
  assert.ok(w.t > 2400 && w.t < 2700, `at ${w.t} ms`);
  a = w.life.about();
  assert.ok(a.panic >= 55 && a.panic <= 57, `4.5 s of panic (${a.panic} steps)`);
  let most = 0; let smoke = 0; let fast = 0;
  const was = a.tikis.map((k) => ({ ...k }));
  w.steps(1);
  for (let i = 0; i < 50; i += 1) {
    const b = w.life.about();
    most = Math.max(most, b.blobs); smoke = Math.max(smoke, b.smoke);
    b.tikis.forEach((k, j) => { const d = Math.hypot(k.x - was[j].x, k.y - was[j].y); if (d > 1.5) fast += 1; was[j] = { ...k }; });
    for (const k of b.tikis) {
      assert.ok(k.x >= 24 && k.x <= AW - 34 && k.y >= 20 && k.y <= AH - 24, 'they stay on the map');
      assert.ok(!LAVA(k.x + 5, k.y + 12), 'and out of the lava');
    }
    w.steps(1);
  }
  assert.ok(most >= 15, `lava flies (${most} blobs at once)`);
  assert.ok(smoke >= 8, `smoke billows up (${smoke} puffs)`);
  assert.ok(fast > 100, `they run (${fast} quick steps)`);
  assert.ok(w.until((b) => b.panic === 0 && b.blobs === 0 && b.smoke === 0, 200), 'it dies down');
  // calm again: a stroll at most, never a run
  const calm = w.life.about().tikis.map((k) => ({ ...k }));
  w.steps(1);
  for (let i = 0; i < 60; i += 1) {
    const b = w.life.about();
    if (b.glow > 0) break; // the next eruption
    b.tikis.forEach((k, j) => { assert.ok(Math.hypot(k.x - calm[j].x, k.y - calm[j].y) <= 0.36, 'a stroll'); calm[j] = { ...k }; });
    w.steps(1);
  }
  assert.ok(w.until((b) => b.glow > 0, 300), 'and it blows again');
});
