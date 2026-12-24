// Moving in and wild visitors' pure parts (js/preservehome.js): the doorway an animal stands in, a
// home's small outline for a thought bubble, the paper-white look of an uncolored page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doorFrame, doorPlace, homeOutline, paperLook, closeGaps, fillHoles, ghostShape, doorOpening, insideOutline, GHOST_GAP } from '../js/preservehome.js';
import { PAGES } from '../js/craftpages.js';
import { partMasks, PAPER, INK, SPRITE } from '../js/craftpage.js';
import { HOME_LONG, LIVE_LONG } from '../js/craftrules.js';
import { homeFrames, PAD } from '../js/craftrig.js';
import { makeLive, drawLive } from '../js/craftlive.js';
import { opaqueBox } from '../js/preservestrip.js';
import { HOLLOW } from '../js/preserveart.js';

const DEN = PAGES.find((p) => p.id === 'oak-den');
const lookOf = (t, long) => { const m = partMasks(t, long); return { w: m.w, h: m.h, pal: m.parts.map(() => '#8a5a2b'), px: Uint8Array.from(m.owner) }; };

test('the doorway: the page\'s door scaled like the home picture, then stood on its plot in the panel', () => {
  const f = homeFrames(lookOf(DEN, SPRITE), DEN, HOME_LONG);
  assert.deepEqual(doorFrame(DEN, HOME_LONG), f.door, 'where homeFrames puts it');
  const m = partMasks(DEN, HOME_LONG);
  assert.ok(Math.abs(m.door[2] - DEN.door[2] * m.s) < 1e-6, `the doorway's width in millimetres at the picture's scale (${m.door[2]} px)`);
  assert.deepEqual(doorFrame(DEN, HOME_LONG, true).slice(0, 2), m.door.slice(0, 2), 'a ghost is the page\'s cut itself');
  assert.equal(doorFrame({ ...DEN, door: undefined, id: 'no-door' }, HOME_LONG), null);
  const plot = HOLLOW.homes.find((h) => h.id === 'oak-den'); const box = opaqueBox([f.back, f.front].filter(Boolean));
  const [x, y, w] = doorPlace(plot, box, f.door);
  const left = plot.x - Math.round((box[0] + box[2]) / 2);
  assert.equal(x, Math.round(left + f.door[0]));
  assert.ok(x > left + box[0] && x < left + box[2], 'inside the home across');
  assert.ok(y <= plot.y && y > plot.y - (box[3] - box[1]) / 2, `on the home's lower half (${y}, plot ${plot.y})`);
  assert.ok(w > 20 && w < 40, `a doorway an animal fits (${w} px)`);
  assert.deepEqual(doorPlace({ x: 100, y: 50 }, [10, 0, 30, 40], [20, 35, 12]), [100, 45, 12], 'a home stands with its bottom middle on the plot');
});

test('a home\'s outline for a thought bubble: about 14 pixels, hollow, every pixel on its edge', () => {
  const o = homeOutline(DEN);
  assert.ok(Math.max(o.w, o.h) >= 12 && Math.max(o.w, o.h) <= 16, `${o.w} x ${o.h}`);
  const on = (x, y) => x >= 0 && y >= 0 && x < o.w && y < o.h && o.data[y * o.w + x] === 1;
  let n = 0;
  for (let y = 0; y < o.h; y += 1) for (let x = 0; x < o.w; x += 1) if (on(x, y)) n += 1;
  assert.ok(n > 20 && n < o.w * o.h * 0.6, `an outline, not a blob (${n} pixels)`);
  assert.ok([0, o.w - 1].every((x) => [...Array(o.h).keys()].some((y) => on(x, y))) && [0, o.h - 1].every((y) => [...Array(o.w).keys()].some((x) => on(x, y))), 'cut to its box');
  assert.equal(o.data[(o.h >> 1) * o.w + (o.w >> 1)], 0, 'hollow inside');
  assert.deepEqual(homeOutline(DEN, 20).w > o.w, true, 'a bigger one when asked');
});

test('a wild visitor\'s look: every part paper white, its outlines and lines inked as the page prints', () => {
  const t = PAGES.find((p) => p.id === 'oak-owl');
  const m = partMasks(t, LIVE_LONG); const look = paperLook(m);
  assert.equal(look.pal.length, t.parts.length);
  assert.ok(look.pal.every((c) => c === PAPER));
  const f = drawLive(makeLive(look, t, LIVE_LONG));
  const ink = [1, 3, 5].map((i) => parseInt(INK.slice(i, i + 2), 16)); const paper = [1, 3, 5].map((i) => parseInt(PAPER.slice(i, i + 2), 16));
  let inked = 0; let white = 0; let other = 0;
  for (let i = 0; i < f.data.length; i += 4) {
    if (!f.data[i + 3]) continue;
    const c = [...f.data.subarray(i, i + 3)];
    if (c.join() === ink.join()) inked += 1; else if (c.join() === paper.join()) white += 1; else other += 1;
  }
  assert.equal(other, 0, 'only paper and ink');
  assert.ok(white > inked && inked > 50, `${white} white, ${inked} ink`);
});

test('closing gaps: thin parts a few pixels apart become one mass, parts further apart stay apart, nothing grows past them', () => {
  const W = 30; const H = 20; const bars = (gap) => { const on = new Uint8Array(W * H); for (let y = 4; y < 16; y += 1) for (const x of [6, 7, 8 + gap, 9 + gap]) on[y * W + x] = 1; return on; };
  const row = (on, y) => [...Array(W).keys()].map((x) => on[y * W + x]).join('');
  const near = closeGaps(bars(3), W, H, 2);
  assert.equal(row(near, 10), `${'0'.repeat(6)}1111111${'0'.repeat(17)}`, 'a 3 pixel gap is closed');
  assert.equal(row(closeGaps(bars(6), W, H, 2), 10), row(bars(6), 10), 'a 6 pixel gap is not');
  for (let j = 0; j < W * H; j += 1) { const x = j % W; const y = (j - x) / W; if (x < 6 || x > 12 || y < 4 || y > 15) assert.equal(near[j], 0, `nothing at ${x},${y}`); }
  const ring = new Uint8Array(W * H); for (let y = 2; y < 12; y += 1) for (let x = 2; x < 12; x += 1) if (x === 2 || x === 11 || y === 2 || y === 11) ring[y * W + x] = 1;
  const full = fillHoles(ring, W, H); assert.equal(full[6 * W + 6], 1, 'a hole is filled'); assert.equal(full[15 * W + 20], 0, 'the outside is not');
});

test('a home\'s ghost: its parts as masses, its thin blades closed up, no holes, the same box as its picture', () => {
  const blades = (on, w, h) => { let most = 0; for (let y = 0; y < h; y += 1) { let runs = 0; for (let x = 0; x < w; x += 1) if (on[y * w + x] && !(x > 0 && on[y * w + x - 1])) runs += 1; most = Math.max(most, runs); } return most; };
  for (const t of PAGES.filter((p) => p.kind === 'home')) {
    const m = partMasks(t, HOME_LONG); const g = ghostShape(t, HOME_LONG); const was = Uint8Array.from(m.owner, (v) => (v ? 1 : 0));
    assert.deepEqual([g.w, g.h], [m.w, m.h]);
    const box = (on) => { let x0 = m.w; let y0 = m.h; let x1 = -1; let y1 = -1; for (let j = 0; j < on.length; j += 1) if (on[j]) { const x = j % m.w; const y = (j - x) / m.w; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [x0, y0, x1, y1]; };
    assert.deepEqual(box(g.on), box(was), `${t.id}: the same box`);
    for (let j = 0; j < was.length; j += 1) if (was[j]) assert.equal(g.on[j], 1, `${t.id}: every pixel of the page is in it`);
    assert.deepEqual(fillHoles(g.on, g.w, g.h), g.on, `${t.id}: no holes`);
    assert.ok(blades(g.on, g.w, g.h) <= blades(was, m.w, m.h), `${t.id}: never more strokes across a row`);
  }
  const pond = PAGES.find((p) => p.id === 'oak-pond'); const m = partMasks(pond, HOME_LONG); const g = ghostShape(pond, HOME_LONG);
  const before = blades(Uint8Array.from(m.owner, (v) => (v ? 1 : 0)), m.w, m.h); const after = blades(g.on, g.w, g.h);
  assert.ok(GHOST_GAP >= 3 && after <= before - 3, `the pond's reeds read as clumps, not letters (${before} strokes across a row, now ${after})`);
  const strokes = (o) => { const f = fillHoles(o.data, o.w, o.h); let n = 0; for (let y = 0; y < o.h; y += 1) for (let x = 0; x < o.w; x += 1) if (f[y * o.w + x] && !(x > 0 && f[y * o.w + x - 1])) n += 1; return n; };
  assert.ok(strokes(homeOutline(pond)) < strokes(homeOutline(pond, 14, 0)), 'the pond\'s dreamed outline: fewer, fuller reed strokes than its blades one by one');
});

test('a home\'s door opening: the burrow or hollow its doorway is, round the door\'s floor; none for a pond\'s log in open water', () => {
  const by = Object.fromEntries(PAGES.filter((p) => p.kind === 'home').map((t) => [t.id, t]));
  for (const id of ['oak-den', 'oak-tree', 'oak-thicket']) {
    const t = by[id]; const o = doorOpening(t, HOME_LONG, true); const d = doorFrame(t, HOME_LONG, true); assert.ok(o, `${id} has an opening`);
    assert.ok(o.w <= 2 * d[2] + 2 && o.w >= d[2] * 0.6, `${id}: about the doorway's width (${o.w} for ${d[2].toFixed(1)})`);
    assert.ok(d[0] > o.x0 && d[0] < o.x0 + o.w && d[1] >= o.y0 + o.h - 6 && d[1] <= o.y0 + o.h + 2, `${id}: its floor at the door`);
    const u = Math.round(d[0] - o.x0); const v = Math.round(d[1] - o.y0 - 4); assert.equal(o.on[v * o.w + u], 1, `${id}: open just over the floor`);
    const c = doorOpening(t, HOME_LONG); assert.deepEqual([c.x0 - o.x0, c.y0 - o.y0, c.w, c.h], [PAD, PAD, o.w, o.h], `${id}: in the colored picture's frame, PAD further in`);
  }
  // whoever is in the doorway of the colored picture keeps inside its outline
  const ink = [1, 3, 5].map((i) => parseInt(INK.slice(i, i + 2), 16));
  for (const id of ['oak-den', 'oak-tree', 'oak-thicket']) {
    const t = by[id]; const f = homeFrames(lookOf(t, SPRITE), t, HOME_LONG); const o = doorOpening(t, HOME_LONG); const n = insideOutline(o, f.back, ink);
    const inked = (x, y) => { const i = 4 * ((o.y0 + y) * f.w + o.x0 + x); return ink.every((c, k) => f.back.data[i + k] === c); };
    assert.deepEqual([n.x0, n.y0, n.w, n.h], [o.x0, o.y0, o.w, o.h], `${id}: the same box`);
    for (const y of [o.h >> 1, Math.round(o.h * 0.7)]) {
      const row = [...n.on.subarray(y * o.w, (y + 1) * o.w)]; const l = row.indexOf(1); const r = row.lastIndexOf(1);
      assert.ok(r - l > o.w * 0.6 && l > 0 && r < o.w - 1 && inked(l - 1, y) && inked(r + 1, y), `${id}: row ${y} is open from outline to outline (${l} to ${r} of ${o.w})`);
    }
  }
  assert.equal(doorOpening(by['oak-pond'], HOME_LONG), null, 'the pond: whoever is there shows whole');
  assert.equal(doorOpening({ ...by['oak-den'], door: undefined }, HOME_LONG), null, 'no door, no opening');
});
