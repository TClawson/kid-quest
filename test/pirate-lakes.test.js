// Buccaneer Bay's fishing (Skull Lagoon, its fish and the chest overboard) and its toddler games.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FISHING_EVENTS } from '../js/mapplay.js';
import { LITTLE_MAPS } from '../js/littlerules.js';

// the lake draws its fish on canvases: a do-nothing one is enough here
const made = [];
const ctx2d = new Proxy({}, { get: (t, k) => (k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k === 'canvas' ? { width: 1, height: 1 } : () => {}) });
globalThis.document ??= { createElement: () => { const c = { getContext: () => ctx2d }; made.push(c); return c; } };
const MAP = 'bg-pirate';

test('Skull Lagoon has its own fish, December fish and giant, each with a fact', async () => {
  const { SPOTS, lookFor } = await import('../js/fishing.js');
  const { realFish, DEEP_FACTS, DECEMBER_FACTS } = await import('../js/fishfacts.js');
  assert.equal(SPOTS[MAP].name, 'Skull Lagoon');
  const names = ['bluegill', 'smallmouth', 'largemouth', 'pike', 'catfish', 'special'].map((k) => lookFor(MAP, k).name);
  assert.deepEqual(names, ['French grunt', 'Squirrelfish', 'Queen triggerfish', 'Wahoo', 'Gafftopsail catfish', 'Atlantic cutlassfish']);
  for (const k of ['bluegill', 'smallmouth', 'largemouth', 'pike', 'catfish', 'cutlass', 'oarfish']) assert.equal(realFish(`pirate-${k}`)?.pretend, false, k);
  assert.ok(DEEP_FACTS['pirate-oarfish']); assert.ok(DECEMBER_FACTS['pirate-coin']);
 
});

test('every fish of the lagoon can be painted, small and big', async () => {
  const { lookFor, baseFor, fishPic } = await import('../js/fishing.js');
  for (const k of ['bluegill', 'smallmouth', 'largemouth', 'pike', 'catfish', 'special', 'holiday', 'deep']) {
    const { look } = lookFor(MAP, k);
    for (const n of baseFor(MAP, k).len) { const p = fishPic(look, n * (look.lenK || 1), 2); assert.ok(p.width > 4 && p.height > 2, k); }
  }
});

test('the chest falls off the ship, sinks to the bed and stays there, open', async () => {
  const { Fishing, SPOTS, CHEST_SINKS } = await import('../js/fishing.js');
  const ev = FISHING_EVENTS[MAP];
  assert.equal(ev.look, 'chest'); assert.equal(ev.kind, 'spot');
  const g = Object.create(Fishing.prototype); // the picture needs a real canvas: only its event is tested here
  Object.assign(g, { ev, t: 0, left: 90, evAt: 0, bankX: 30, surface: 50, H: 120, W: 400, Z: 2, camX: 0, fieldW: 213, leftLimit: 20, pops: [], arrivals: [], spot: SPOTS[MAP], r: () => 0.5, pickKind: () => 'bluegill', splash: () => {}, bottomAt: () => 110 });
  g.resetEvent(); g.evAt = 0; const seen = new Set();
  for (let i = 0; i < 60 * 8; i += 1) {
    g.t += 1 / 60; g.left -= 1 / 60; g.stepEvent(1 / 60); g.drawEvent(ctx2d);
    const u = g.t - g.event.on; seen.add(u < 0 ? 'floats' : u < CHEST_SINKS ? 'sinks' : 'open');
  }
  assert.deepEqual([...seen], ['floats', 'sinks', 'open']);
  assert.equal(g.event.y, 101, 'the fish come to the chest, on the bed');
});

test('the toddler games have the bay: a ship cutter, a kitchen and every scene', async () => {
  const { SCENES, paint, HUB_KEEP } = await import('../js/littlescenes.js');
  const { LOOK } = await import('../js/littleart.js');
  const m = LITTLE_MAPS[MAP]; assert.equal(m.cutter, 'ship'); assert.ok(LOOK[MAP]);
  assert.ok(m.animals.every((a) => a.startsWith('pirate-')));
  const S = SCENES[MAP]; const boxes = [];
  paint(240, 150, (px) => S.hub(px, 240, 150, { boxes }));
  const lm = boxes.find((b) => b.name === 'landmark').box; // Skull Rock keeps 6 pixels off what she touches
  for (const [x0, y0, x1, y1] of HUB_KEEP) assert.ok(lm[2] <= x0 - 6 || lm[0] >= x1 + 6 || lm[3] <= y0 - 6 || lm[1] >= y1 + 6, `${lm} and ${[x0, y0, x1, y1]}`);
  assert.ok(boxes.some((b) => b.name === 'ship') && boxes.some((b) => b.name === 'house'));
  for (const [k, w, h] of [['puzzle', 120, 80], ['view', 64, 52]]) { const p = paint(w, h, (px) => S[k](px, w, h, {})); for (let i = 3; i < p.data.length; i += 4) assert.ok(p.data[i] === 255, `${k} is painted all over`); }
});
