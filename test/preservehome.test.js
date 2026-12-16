// Moving in and wild visitors' pure parts (js/preservehome.js): the doorway an animal stands in, a
// home's small outline for a thought bubble, the paper-white look of an uncolored page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { doorFrame, doorPlace, homeOutline, paperLook } from '../js/preservehome.js';
import { PAGES } from '../js/craftpages.js';
import { partMasks, PAPER, INK, SPRITE } from '../js/craftpage.js';
import { HOME_LONG, LIVE_LONG } from '../js/craftrules.js';
import { homeFrames } from '../js/craftrig.js';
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
