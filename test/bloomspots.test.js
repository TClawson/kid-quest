import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BLOOM_SPOTS, bloomSpotsFor } from '../js/bloomspots.js';
import { CRITTERS } from '../js/bloomart.js';
import { VILLAGE_THEMES, villageLayout } from '../js/villagemaps.js';
import { TREE_SPOTS, FLOWER_SPOTS } from '../js/familygarden.js';
import { gorgeAt } from '../js/westart.js';
import { isleAt, isleDepth } from '../js/isles.js';

test('every village has its own garden spots: a place for every tree and flower', () => {
  for (const map of VILLAGE_THEMES) {
    const s = BLOOM_SPOTS[map];
    assert.ok(s, `${map} has its own spots`);
    assert.equal(bloomSpotsFor(map), s);
    assert.equal(s.trees.length, TREE_SPOTS, `${map} trees`);
    assert.equal(s.flowers.length, FLOWER_SPOTS, `${map} flowers`);
    const L = villageLayout(map);
    for (const p of [...s.trees, ...s.flowers]) {
      assert.ok(Number.isInteger(p.x) && Number.isInteger(p.y), `${map} ${p.x},${p.y} is a whole pixel`);
      assert.ok(p.x > 20 && p.x < L.W - 20 && p.y > 20 && p.y < L.H - 18, `${map} ${p.x},${p.y} is on the map`);
      assert.ok(!L.blockedHard(p.x, p.y), `${map} ${p.x},${p.y} is not on a house, a prop or a wall`);
      assert.ok(!L.onPath(p.x, p.y, 7), `${map} ${p.x},${p.y} is not on a path`);
    }
  }
  assert.equal(bloomSpotsFor('bg-nowhere'), BLOOM_SPOTS['bg-meadow']);
});

test('the fjord garden keeps to its two bits of land', () => {
  const L = villageLayout('bg-fjord');
  const s = BLOOM_SPOTS['bg-fjord'];
  const inBox = (p, [x, y, w, h], pad = 0) => p.x > x - pad && p.x < x + w + pad && p.y > y - pad && p.y < y + h + pad;
  const people = [...L.slots.morning, ...L.slots.afternoon, L.shop, L.chest, L.coach, L.start];
  const named = [...s.trees.map((p, i) => ({ ...p, n: `tree ${i}` })), ...s.flowers.map((p, i) => ({ ...p, n: `flower ${i}` }))];
  for (const p of named) {
    assert.ok(!L.blocked(p.x, p.y), `${p.n} is not on a mountain or in the way`);
    assert.ok(!L.inWater(p.x, p.y, 3), `${p.n} is out of the bay, the channel and the creek`);
    assert.ok(!L.covered(p.x, p.y), `${p.n} is not behind a house or a standing thing`);
    assert.ok(!L.crossings.some((c) => inBox(p, [c.x, c.y, c.w, c.h], 3)), `${p.n} is off the boardwalk, the bridge, the wharf and the docks`);
    assert.ok(![L.green.left, L.green.right].some((g) => inBox(p, [g.x, g.y, g.w, g.h], 4)), `${p.n} is off the pond and the field`);
    assert.ok(!inBox(p, [L.landmark.x, L.landmark.y, L.landmark.w, L.landmark.h]), `${p.n} is not on the landmark`);
    assert.ok(people.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= 10), `${p.n} is not where somebody stands`);
    // the land is the north end and the south-west end; the bay lies between
    assert.ok(p.y < 222 || (p.y > 470 && p.x < 300), `${p.n} is on the land`);
  }
  const apart = (list) => Math.min(...list.flatMap((a, i) => list.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
  assert.ok(apart(s.trees) >= 16, 'no two trees share a spot');
  assert.ok(apart(s.flowers) >= 8, 'no two flowers share a spot');
});

test('the Wild West garden keeps to the open sand: off the track, out of the gorge, off the mesas', () => {
  const L = villageLayout('bg-west');
  const s = BLOOM_SPOTS['bg-west'];
  const inBox = (p, [x, y, w, h], pad = 0) => p.x > x - pad && p.x < x + w + pad && p.y > y - pad && p.y < y + h + pad;
  const people = [...L.slots.morning, ...L.slots.afternoon, L.shop, L.chest, L.coach, L.start];
  const rocks = [...L.mesas, ...L.buttes].map((m) => [m.x0, m.top, m.x1 - m.x0, m.base - m.top]);
  const named = [...s.trees.map((p, i) => ({ ...p, n: `tree ${i}` })), ...s.flowers.map((p, i) => ({ ...p, n: `flower ${i}` }))];
  for (const p of named) {
    assert.ok(!L.blocked(p.x, p.y), `${p.n} is not on a mesa or in the way`);
    assert.ok(L.rail.every(([x, y]) => Math.hypot(p.x - x, p.y - y) >= 10), `${p.n} is off the railway`);
    const g = gorgeAt(L.gorge, p.x);
    assert.ok(!(g.hw > 0 && p.y > g.yN - 6 && p.y < g.yS + 6), `${p.n} is out of the gorge`);
    assert.ok(!rocks.some((r) => inBox(p, r, 4)), `${p.n} is not on a mesa top or a butte`);
    assert.ok(!L.covered(p.x, p.y), `${p.n} is not behind a house or a standing thing`);
    assert.ok(!L.crossings.some((c) => inBox(p, [c.x, c.y, c.w, c.h], 3)), `${p.n} is off the rope bridge`);
    assert.ok(![L.green.left, L.green.right].some((g2) => inBox(p, [g2.x, g2.y, g2.w, g2.h], 4)), `${p.n} is off the waterhole and the field`);
    assert.ok(!inBox(p, [L.plot.x, L.plot.y, L.plot.w, L.plot.h + L.plot.fence], 4), `${p.n} is not in the kid's garden`);
    assert.ok(!inBox(p, [L.landmark.x, L.landmark.y, L.landmark.w, L.landmark.h], 8), `${p.n} is clear of the red rock arch`);
    assert.ok(!(p.y > 236 && p.y < 268), `${p.n} is off the strip the roadrunner and the mustangs run along`);
    assert.ok(people.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= 10), `${p.n} is not where somebody stands`);
  }
  const apart = (list) => Math.min(...list.flatMap((a, i) => list.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
  assert.ok(apart(s.trees) >= 16, 'no two trees share a spot');
  assert.ok(apart(s.flowers) >= 8, 'no two flowers share a spot');
});

test('the Zion Canyon garden keeps to the green floor: out of the river, off the slickrock and the cliffs', () => {
  const L = villageLayout('bg-zion');
  const s = BLOOM_SPOTS['bg-zion'];
  const inBox = (p, [x, y, w, h], pad = 0) => p.x > x - pad && p.x < x + w + pad && p.y > y - pad && p.y < y + h + pad;
  const people = [...L.slots.morning, ...L.slots.afternoon, L.shop, L.chest, L.coach, L.start];
  const slick = L.zones.find((z) => z.kind === 'slick');
  const named = [...s.trees.map((p, i) => ({ ...p, n: `tree ${i}` })), ...s.flowers.map((p, i) => ({ ...p, n: `flower ${i}` }))];
  for (const p of named) {
    assert.ok(!L.blocked(p.x, p.y), `${p.n} is not on a wall or in the way`);
    assert.ok(!L.inWater(p.x, p.y, 3), `${p.n} is out of the river and off its edge`);
    assert.ok(!L.mesas.some((m) => inBox(p, [m.x0, m.top, m.x1 - m.x0, m.base - m.top])), `${p.n} is not on a cliff`);
    assert.ok(((p.x - slick.x) / slick.rx) ** 2 + ((p.y - slick.y) / slick.ry) ** 2 > 1, `${p.n} is off the slickrock`);
    assert.ok(L.bikeTrail.every(([x, y]) => Math.hypot(p.x - x, p.y - y) >= 10), `${p.n} is off the bike trail`);
    assert.ok(!L.covered(p.x, p.y), `${p.n} is not behind a house or a standing thing`);
    assert.ok(!L.crossings.some((c) => inBox(p, [c.x, c.y, c.w, c.h], 3)), `${p.n} is off the bridge`);
    assert.ok(![L.green.left, L.green.right].some((g) => inBox(p, [g.x, g.y, g.w, g.h], 4)), `${p.n} is off the pond and the field`);
    assert.ok(!inBox(p, [L.plot.x, L.plot.y, L.plot.w, L.plot.h + L.plot.fence], 4), `${p.n} is not in the kid's garden`);
    assert.ok(!inBox(p, [L.landmark.x, L.landmark.y, L.landmark.w, L.landmark.h]) || p.y < L.landmark.y + 30, `${p.n} is not on the stone giant`);
    assert.ok(people.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= 10), `${p.n} is not where somebody stands`);
  }
  const apart = (list) => Math.min(...list.flatMap((a, i) => list.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
  assert.ok(apart(s.trees) >= 16, 'no two trees share a spot');
  assert.ok(apart(s.flowers) >= 8, 'no two flowers share a spot');
});

test('the Florida Keys garden keeps to the dry land of the two big keys', () => {
  const L = villageLayout('bg-keys');
  const s = BLOOM_SPOTS['bg-keys'];
  const inBox = (p, [x, y, w, h], pad = 0) => p.x > x - pad && p.x < x + w + pad && p.y > y - pad && p.y < y + h + pad;
  const people = [...L.slots.morning, ...L.slots.afternoon, L.shop, L.chest, L.coach, L.start, L.landmark.stand];
  const [sea] = L.water;
  const named = [...s.trees.map((p, i) => ({ ...p, n: `tree ${i}` })), ...s.flowers.map((p, i) => ({ ...p, n: `flower ${i}` }))];
  for (const p of named) {
    assert.ok(['north', 'south'].includes(isleAt(sea, p.x, p.y).id), `${p.n} is on one of the two big keys`);
    assert.ok(isleDepth(sea, p.x, p.y) < -6, `${p.n} is up from the lapping water`);
    assert.ok(!L.blocked(p.x, p.y), `${p.n} is not in the way`);
    assert.ok(!L.covered(p.x, p.y), `${p.n} is not behind a house or a standing thing`);
    assert.ok(!L.crossings.some((c) => inBox(p, [c.x, c.y, c.w, c.h], 3)), `${p.n} is off the bridge and the docks`);
    assert.ok(![L.green.left, L.green.right].some((g) => inBox(p, [g.x, g.y, g.w, g.h], 4)), `${p.n} is off the blue hole and the field`);
    assert.ok(!inBox(p, [L.plot.x, L.plot.y, L.plot.w, L.plot.h + L.plot.fence], 4), `${p.n} is not in the kid's garden`);
    assert.ok(!inBox(p, [L.landmark.x, L.landmark.y, L.landmark.w, L.landmark.h], 4), `${p.n} is clear of the striped buoy`);
    assert.ok(people.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= 10), `${p.n} is not where somebody stands`);
  }
  assert.ok(s.trees.some((p) => p.y < 300) && s.trees.some((p) => p.y > 430), 'trees on both keys');
  const apart = (list) => Math.min(...list.flatMap((a, i) => list.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
  assert.ok(apart(s.trees) >= 16, 'no two trees share a spot');
  assert.ok(apart(s.flowers) >= 8, 'no two flowers share a spot');
});

test('the Buccaneer Bay garden keeps to the dry land of the two big islands', () => {
  const L = villageLayout('bg-pirate');
  const s = BLOOM_SPOTS['bg-pirate'];
  const inBox = (p, [x, y, w, h], pad = 0) => p.x > x - pad && p.x < x + w + pad && p.y > y - pad && p.y < y + h + pad;
  const people = [...L.slots.morning, ...L.slots.afternoon, L.shop, L.chest, L.coach, L.start, L.landmark.stand];
  const [sea] = L.water;
  const named = [...s.trees.map((p, i) => ({ ...p, n: `tree ${i}` })), ...s.flowers.map((p, i) => ({ ...p, n: `flower ${i}` }))];
  for (const p of named) {
    assert.ok(['north', 'south'].includes(isleAt(sea, p.x, p.y).id), `${p.n} is on one of the two big islands`);
    assert.ok(isleDepth(sea, p.x, p.y) < -6, `${p.n} is up from the lapping water`);
    assert.ok(!L.blocked(p.x, p.y), `${p.n} is not in the way`);
    assert.ok(!L.covered(p.x, p.y), `${p.n} is not behind a house or a standing thing`);
    assert.ok(!L.crossings.some((c) => inBox(p, [c.x, c.y, c.w, c.h], 3)), `${p.n} is off the rope bridge and the dock`);
    assert.ok(![L.green.left, L.green.right].some((g) => inBox(p, [g.x, g.y, g.w, g.h], 4)), `${p.n} is off the lagoon and the field`);
    assert.ok(!inBox(p, [L.plot.x, L.plot.y, L.plot.w, L.plot.h + L.plot.fence], 4), `${p.n} is not in the kid's garden`);
    assert.ok(!inBox(p, [L.landmark.x, L.landmark.y, L.landmark.w, L.landmark.h], 4), `${p.n} is clear of the landmark`);
    assert.ok(people.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= 10), `${p.n} is not where somebody stands`);
  }
  assert.ok(s.trees.some((p) => p.y < 300) && s.trees.some((p) => p.y > 430), 'trees on both islands');
  const apart = (list) => Math.min(...list.flatMap((a, i) => list.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
  assert.ok(apart(s.trees) >= 16, 'no two trees share a spot');
  assert.ok(apart(s.flowers) >= 8, 'no two flowers share a spot');
});

test('every village has garden critters for each level of care', () => {
  for (const map of VILLAGE_THEMES) {
    const list = CRITTERS[map];
    assert.ok(list?.length >= 4, `${map} has critters of its own`);
    assert.deepEqual([...new Set(list.map((c) => c.level))].sort(), [1, 2, 3, 4], `${map} levels`);
    assert.equal(new Set(list.map((c) => c.id)).size, list.length, `${map} critter ids`);
    for (const c of list) {
      assert.ok(['fly', 'walk', 'sit', 'swim'].includes(c.moves), `${map} ${c.id} moves`);
      assert.ok(c.frames >= 1 && c.size.length === 2, `${map} ${c.id} frames and size`);
    }
  }
});
