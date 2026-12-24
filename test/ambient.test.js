// The land's small motions (js/ambient.js): what moves is found on the painted picture itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ambientPlan, warmNight } from '../js/ambient.js';
import { liveSmoke, smokeAt } from '../js/pixelkit.js';
import { villageLayout } from '../js/villagemaps.js';
import { waterDepth } from '../js/villageprops.js';
import { peakBlocks } from '../js/fjordart.js';
import { gorgeRiver } from '../js/westart.js';

const rgb = (r, g, b) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
const GRASS = rgb(96, 190, 90); const WATER = [rgb(40, 90, 200), rgb(60, 120, 220)]; const PAD = rgb(70, 160, 70); const WOOD = rgb(150, 100, 60);

/** A picture of a map: its ground one color, its water two, with a strip of `up` rows above. */
function picture(L, up, extra = () => 0) {
  const px = new Uint32Array(L.W * (L.H + up)).fill(GRASS);
  for (let y = 0; y < L.H; y += 1) for (let x = 0; x < L.W; x += 1) {
    let c = 0;
    if (L.water.some((wa) => waterDepth(wa, x, y) > 0)) c = L.onBridge(x, y) ? WOOD : WATER[((x >> 3) + (y >> 2)) & 1];
    c = extra(x, y, c) || c;
    if (c) px[(y + up) * L.W + x] = c;
  }
  return px;
}

test('glints lie on open water only, and slide the way the river runs', () => {
  const L = villageLayout('bg-meadow');
  const up = 8;
  // a lily pad in the river
  const pad = (x, y, c) => (c && Math.hypot(x - 120, y - 329) < 6 ? PAD : 0);
  const px = picture(L, up, pad);
  const P = ambientPlan(L, px, up);
  assert.ok(P.glints.length > 60, `plenty of glints on the river (${P.glints.length})`);
  assert.equal(P.stars.length, 0);
  assert.equal(P.bubbles.length, 0);
  const at = (x, y) => px[(y + up) * L.W + x];
  for (const [x, y, dx, dy] of P.glints) {
    assert.equal(dy, 0, 'the meadow river runs across');
    assert.equal(dx, 1);
    for (const [ax, ay] of [[0, 0], [2, 0], [dx, dy], [2 + dx, dy], [1 + 2 * dx, 2 * dy]]) {
      assert.ok(WATER.includes(at(x + ax, y + ay)), `open water under the glint at ${x},${y}`);
    }
    assert.ok(!L.onBridge(x, y), 'none under the bridge');
    assert.ok(waterDepth(L.water[0], x, y) >= 3, 'in from the bank');
  }
});

test('a color the land shares with the water is not water', () => {
  const L = villageLayout('bg-meadow');
  // the whole ground painted in one of the water's two colors: only the other still glints
  const px = picture(L, 0);
  for (let i = 0; i < px.length; i += 1) if (px[i] === GRASS) px[i] = WATER[0];
  const P = ambientPlan(L, px, 0);
  const at = (x, y) => px[y * L.W + x];
  assert.ok(P.glints.length > 5, `some glints still (${P.glints.length})`);
  for (const [x, y] of P.glints) assert.equal(at(x, y), WATER[1]);
});

test('a fishing pond on the green glints too', () => {
  const L = villageLayout('bg-meadow');
  const a = { ...L.green.left, kind: 'pond' };
  const inPond = (x, y) => Math.hypot((x + 0.5 - a.x - a.w / 2) / (a.w / 2), (y + 0.5 - a.y - a.h / 2) / (a.h / 2)) < 1;
  const px = picture(L, 0, (x, y) => (inPond(x, y) ? WATER[((x >> 3) + (y >> 2)) & 1] : 0));
  const none = ambientPlan(L, px, 0);
  const some = ambientPlan(L, px, 0, { areas: [a] });
  const inBox = (g) => g[0] >= a.x && g[0] < a.x + a.w && g[1] >= a.y && g[1] < a.y + a.h;
  assert.equal(none.glints.filter(inBox).length, 0);
  assert.ok(some.glints.filter(inBox).length > 3, 'glints on the pond');
});

test('stars: bright pixels alone in the dark flare, on the star maps only', () => {
  const DARK = rgb(10, 10, 40); const STAR = rgb(255, 255, 255);
  for (const id of ['bg-space', 'bg-meadow']) {
    const L = villageLayout(id);
    const up = 20;
    const px = new Uint32Array(L.W * (L.H + up)).fill(DARK);
    // a field of lone stars above the top edge and over the land, and one pair side by side
    for (let y = -up + 2; y < L.H - 2; y += 4) for (let x = 3; x < L.W - 3; x += 5) px[(y + up) * L.W + x] = STAR;
    px[(5 + up) * L.W + 4] = STAR;
    const P = ambientPlan(L, px, up);
    if (id === 'bg-meadow') { assert.equal(P.stars.length, 0); continue; }
    assert.ok(P.stars.length > 100, `stars flare (${P.stars.length})`);
    assert.ok(P.stars.some((s) => s[1] < 0), 'above the top edge too');
    assert.ok(!P.stars.some((s) => s[1] === 5 && (s[0] === 3 || s[0] === 4)), 'two side by side are not a lone star');
    assert.ok(!P.stars.some((s) => s[1] >= 0 && L.covered(s[0], s[1])), 'none on a house');
  }
});

test("the fjord's mountains stand in the band of its bay, and never glint", () => {
  const L = villageLayout('bg-fjord');
  // the mountains' feet in a color of their own, all of it inside the band of the bay (which is
  // what made them pass for water)
  const slabs = peakBlocks(L.peaks);
  const onPeak = (x, y) => slabs.some(([rx, ry, rw, rh]) => x >= rx && x < rx + rw && y >= ry && y < ry + rh);
  const P = ambientPlan(L, picture(L, 0, (x, y, c) => (c && onPeak(x, y) ? rgb(140, 140, 164) : 0)), 0);
  assert.ok(P.glints.length > 200, `the bay glints (${P.glints.length})`);
  for (const [x, y] of P.glints) {
    assert.ok(!onPeak(x, y) && !onPeak(x + 2, y), `no glint on a mountain (${x},${y})`);
  }
});

test("the night's small lights: fireflies in the warm months, in the dark, off the roofs", () => {
  const L = villageLayout('bg-meadow');
  const DARK = rgb(40, 60, 96); const LAMP = rgb(250, 220, 150);
  const px = new Uint32Array(L.W * L.H).fill(DARK);
  // a lamp's pool of light over the middle of the village
  const lit = (x, y) => Math.hypot(x - 224, y - 200) < 60;
  for (let y = 0; y < L.H; y += 1) for (let x = 0; x < L.W; x += 1) if (lit(x, y)) px[y * L.W + x] = LAMP;
  const summer = { season: 'summer', progress: 0.5 };
  const P = ambientPlan(L, px, 0, { night: true, season: summer });
  assert.ok(P.motes.length >= 30, `fireflies (${P.motes.length})`);
  for (const [x, y, dx, dy, span, at, core, glow, on] of P.motes) {
    assert.ok(!L.covered(x, y), 'none over a house');
    assert.ok(!lit(x, y), 'none where a lamp lights the ground');
    assert.ok(dx > 0 && dy > 0 && span > on && at >= 0 && /^#/.test(core) && /^#/.test(glow));
  }
  assert.equal(ambientPlan(L, px, 0, { season: summer }).motes.length, 0, 'none by day');
  assert.equal(ambientPlan(L, px, 0, { night: true, season: { season: 'winter', progress: 0.1 } }).motes.length, 0, 'none in winter');
  assert.ok(ambientPlan(L, px, 0, { night: true }).motes.length > 0, 'no season given: summer');
  assert.deepEqual([['spring', 0.2], ['spring', 0.5], ['summer', 0], ['autumn', 0.2], ['autumn', 0.5], ['winter', 0.5]].map(([season, progress]) => warmNight({ season, progress })), [false, true, true, true, false, false]);
  // under the sea the plankton glows all year, three together; the Wild West has none
  const sea = villageLayout('bg-ocean');
  const S = ambientPlan(sea, new Uint32Array(sea.W * sea.H).fill(DARK), 0, { night: true, season: { season: 'winter', progress: 0.5 } });
  assert.ok(S.motes.length >= 60 && S.motes.length % 3 === 0, `plankton in threes (${S.motes.length})`);
  // it is always summer in the Florida Keys: fireflies in December too
  const keys = villageLayout('bg-keys');
  assert.ok(ambientPlan(keys, new Uint32Array(keys.W * keys.H).fill(DARK), 0, { night: true, season: { season: 'winter', progress: 0.5 } }).motes.length >= 20);
  const west = villageLayout('bg-west');
  assert.equal(ambientPlan(west, new Uint32Array(west.W * west.H).fill(DARK), 0, { night: true }).motes.length, 0);
});

test('bubbles rise from open sea floor', () => {
  const L = villageLayout('bg-ocean');
  const px = new Uint32Array(L.W * L.H).fill(rgb(40, 110, 150));
  const P = ambientPlan(L, px, 0);
  assert.ok(P.bubbles.length >= 8 && P.bubbles.length <= 12, `a handful of spots (${P.bubbles.length})`);
  for (const [x, y] of P.bubbles) assert.ok(!L.covered(x, y) && !L.blockedHard(x, y, 6) && !L.inWater(x, y, 8));
  assert.equal(ambientPlan(villageLayout('bg-meadow'), new Uint32Array(448 * 556).fill(GRASS), 0).bubbles.length, 0);
});

test("the Wild West's river glints at the foot of its gorge, and nowhere else", () => {
  const L = villageLayout('bg-west');
  const river = gorgeRiver(L);
  const [x0, y0, x1, y1] = river.box;
  assert.ok(x0 >= 0 && y0 >= 0 && x1 <= L.W && y1 <= L.H && x1 - x0 > 200, 'its box lies on the map');
  // the river painted where the gorge says it runs, a boulder in it, the trestle's shadow across it
  const rock = (x, y) => Math.hypot(x - 300, y - Math.round((y0 + y1) / 2)) < 3;
  const px = picture(L, 0, (x, y) => { const d = river.depth(x, y); return d <= 0 ? 0 : rock(x, y) ? WOOD : d < 2 ? PAD : WATER[((x >> 3) + (y >> 2)) & 1]; }); // (paler at its edge, as it is painted)
  const P = ambientPlan(L, px, 0);
  assert.ok(P.glints.length > 20, `glints on the river (${P.glints.length})`);
  for (const [x, y, dx] of P.glints) {
    assert.ok(river.depth(x + 1, y) >= 2.2, `in the water, in from the gravel (${x},${y})`);
    assert.ok(WATER.includes(px[y * L.W + x]) && !rock(x, y), 'on open water');
    assert.ok(dx === 1 || dx === -1, 'sliding along the gorge');
  }
  // a land with no gorge is as it was
  assert.equal(ambientPlan(villageLayout('bg-space'), picture(villageLayout('bg-space'), 0), 0).glints.length, 0);
});

test("the sea washes up Sunset Beach's sand, round whatever stands on the shore", () => {
  const L = villageLayout('bg-sunset');
  const sea = L.water.find((wa) => wa.kind === 'sea'); const lagoon = L.water.find((wa) => wa.kind !== 'sea');
  const SAND = [rgb(240, 208, 162), rgb(178, 140, 128)]; const FOAM = rgb(255, 255, 255); const SHALLOW = rgb(160, 224, 234); const DEEP = rgb(58, 154, 198);
  const boat = (x, y) => x >= 330 && x < 350 && y > L.H - 60; // something hauled up across the shore
  const up = 8;
  const px = new Uint32Array(L.W * (L.H + up));
  for (let y = 0; y < L.H; y += 1) for (let x = 0; x < L.W; x += 1) {
    const d = waterDepth(sea, x, y);
    let c = d >= 8 ? DEEP : d >= 3 ? SHALLOW : d >= 0 ? FOAM : d > -5 ? SAND[1] : SAND[0];
    if (d < 0 && waterDepth(lagoon, x, y) > 0) c = WATER[(x >> 2) & 1];
    if (boat(x, y)) c = WOOD;
    px[(y + up) * L.W + x] = c;
  }
  const P = ambientPlan(L, px, up);
  const S = P.surf;
  assert.ok(S, 'the beach has its wash');
  assert.equal(S.water, 'rgb(160,224,234)', 'a sheet of the shallows\' own color');
  assert.equal(S.foam, 'rgb(255,255,255)', 'edged with the foam\'s');
  const cols = new Map();
  for (let i = 0; i < S.cols.length; i += 4) cols.set(S.cols[i], { row: S.cols[i + 1], rows: S.cols[i + 2], lag: S.cols[i + 3] });
  assert.ok(cols.size > 300, `most of the shore (${cols.size} columns)`);
  for (const [x, c] of cols) {
    assert.ok(c.rows >= 1 && c.rows <= 8, `one to eight rows (${c.rows} at ${x})`);
    assert.ok(waterDepth(sea, x, c.row) < 0 && waterDepth(sea, x, c.row + 1) >= 0, 'it starts on the last row of sand');
    for (let k = 0; k < c.rows; k += 1) {
      assert.ok(SAND.includes(px[(c.row - k + up) * L.W + x]), `only over bare sand (${x},${c.row - k})`);
      assert.ok(waterDepth(lagoon, x, c.row - k) <= -4, 'never in the river\'s mouth');
    }
    const next = cols.get(x + 1);
    if (next) assert.ok(Math.abs(next.rows - c.rows) <= 1, 'its reach changes a row at a time');
    else assert.equal(c.rows, 1, `and tapers to nothing beside what stands in its way (${x})`);
  }
  assert.ok(![...cols.keys()].some((x) => x >= 330 && x < 350), 'none under the boat');
  assert.ok(cols.get(300).lag > cols.get(40).lag, 'the wash reaches the east end later');
  assert.ok(S.y1 < L.H && S.y0 > L.H - 60, 'all of it along the bottom of the map');
  // only this map's sea does it
  assert.equal(ambientPlan(villageLayout('bg-meadow'), picture(villageLayout('bg-meadow'), 0), 0).surf, null);
});

test('chimney smoke: painted still unless a live village listens for it', () => {
  assert.equal(smokeAt(10, 20), false, 'no one listening: the painter paints its curl');
  const { result, smoke } = liveSmoke(() => { assert.equal(smokeAt(10.4, 20), true); assert.equal(smokeAt(30, 40, { small: true }), true); return 'land'; });
  assert.equal(result, 'land');
  assert.deepEqual(smoke, [{ x: 10, y: 20, small: false }, { x: 30, y: 40, small: true }]);
  assert.equal(smokeAt(10, 20), false, 'and not after');
  assert.throws(() => liveSmoke(() => { throw new Error('paint failed'); }));
  assert.equal(smokeAt(1, 1), false, 'a failed paint stops the listening too');
});
