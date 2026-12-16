// The Craft House puppet (js/craftrig.js): a scanned animal cut into its parts and walked in
// whole pixels. Checked on a look made straight from the page masks (every part its own
// color) and on a real scan of a fake photo of the colored fox page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PAGES } from '../js/craftpages.js';
import { PATCHES, partMasks } from '../js/craftpage.js';
import { scanPage, spriteRgba } from '../js/pagescan.js';
import { makePuppet, drawFrame, puppetFrames, mirror, WALK, STAND, PAD } from '../js/craftrig.js';
import { CRITTER, printPage, shoot } from './helpers/fakephoto.js';

const FOX = PAGES.find((p) => p.id === 'oak-fox');
const HUES = ['#e07b28', '#c9403a', '#3f9a4c', '#3568c9', '#8a56b8', '#f2d83b', '#7b4a2b', '#2b8a8a'];
/** A look with every part in its own flat color, as look B would be. */
function flatLook(t) {
  const m = partMasks(t); const px = new Uint8Array(m.w * m.h);
  for (let k = 0; k < px.length; k += 1) px[k] = m.owner[k] ? ((m.owner[k] - 1) % HUES.length) + 1 : 0;
  return { w: m.w, h: m.h, pal: HUES.slice(0, Math.min(HUES.length, t.parts.length)), px, ink: m.ink };
}
let scanned = null;
function scannedFox() {
  if (scanned) return scanned;
  const colors = { body: '#e07b28', head: '#e8862e', tail: { c: '#d0651c', kind: 'marker' }, 'leg-fn': '#5a3420', 'leg-ff': '#4a2a1a', 'leg-bn': '#5a3420', 'leg-bf': '#4a2a1a' };
  const page = printPage(FOX, { seed: 6, over: 1, colors });
  const r = scanPage([0, 1].map((k) => shoot(page, { fill: 0.85, tilt: 9 - 2 * k, rot: -3 + 4 * k, seed: 70 + k })), [...PAGES, PATCHES], { expect: FOX.id });
  assert.ok(r.ok, r.reason);
  scanned = r;
  return r;
}
const cases = () => [['fox, flat', FOX, flatLook(FOX)], ['critter, flat', CRITTER, flatLook(CRITTER)], ['fox, look A', FOX, scannedFox().lookA], ['fox, look B', FOX, scannedFox().lookB]];

const opaque = (f) => { let c = 0; for (let j = 3; j < f.data.length; j += 4) if (f.data[j]) c += 1; return c; };
/** Clear pixels shut in by the animal (not reachable from the frame's edge). */
function holes(f) {
  const { w, h } = f; const out = new Uint8Array(w * h); const st = [];
  for (let x = 0; x < w; x += 1) st.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y += 1) st.push(y * w, y * w + w - 1);
  while (st.length) {
    const j = st.pop(); if (out[j] || f.data[4 * j + 3]) continue;
    out[j] = 1; const x = j % w;
    if (x > 0) st.push(j - 1); if (x < w - 1) st.push(j + 1); if (j >= w) st.push(j - w); if (j < w * h - w) st.push(j + w);
  }
  const list = []; for (let j = 0; j < w * h; j += 1) if (!out[j] && !f.data[4 * j + 3]) list.push([j % w, Math.floor(j / w)]);
  return list;
}
/** One-pixel slits: clear pixels that were animal while it stood, with animal on both sides. */
function slits(f, stand) {
  const { w, h } = f; const op = (x, y) => x >= 0 && y >= 0 && x < w && y < h && f.data[4 * (y * w + x) + 3] > 0; const list = [];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (op(x, y) || !stand.data[4 * (y * w + x) + 3]) continue;
      if ((op(x - 1, y) && op(x + 1, y)) || (op(x, y - 1) && op(x, y + 1))) list.push([x, y]);
    }
  }
  return list;
}

test('every frame draws, at the sprite size and PAD round it', () => {
  for (const [what, t, look] of cases()) {
    const fr = puppetFrames(look, t);
    const all = [fr.stand, fr.blink, ...fr.walk];
    assert.equal(fr.walk.length, 4);
    const base = opaque(fr.stand);
    assert.ok(base > 0.3 * look.w * look.h, `${what}: the stand draws`);
    for (const [i, f] of all.entries()) {
      assert.equal(f.w, look.w + 2 * PAD, what); assert.equal(f.h, look.h + 2 * PAD, what);
      assert.equal(f.data.length, f.w * f.h * 4, what);
      const n = opaque(f);
      assert.ok(n > 0.93 * base && n < 1.07 * base, `${what}, frame ${i}: ${n} pixels drawn, ${base} standing`);
    }
    // the walk really moves: every frame differs from standing and from the frame before
    for (let i = 0; i < 4; i += 1) {
      assert.notDeepEqual(fr.walk[i].data, fr.stand.data, `${what}: walk ${i} moves`);
      assert.notDeepEqual(fr.walk[i].data, fr.walk[(i + 3) % 4].data, `${what}: walk ${i} differs from the one before`);
    }
  }
});

test('standing, the puppet is the look itself, pixel for pixel', () => {
  for (const [what, t, look] of cases()) {
    const f = drawFrame(makePuppet(look, t), STAND); const want = spriteRgba(look, partMasks(t).ink);
    let bad = 0;
    for (let y = 0; y < look.h; y += 1) {
      for (let x = 0; x < look.w; x += 1) {
        const a = 4 * (y * look.w + x); const b = 4 * ((y + PAD) * f.w + x + PAD);
        if (want[a + 3] !== f.data[b + 3] || (want[a + 3] && (want[a] !== f.data[b] || want[a + 1] !== f.data[b + 1] || want[a + 2] !== f.data[b + 2]))) bad += 1;
      }
    }
    assert.equal(bad, 0, `${what}: ${bad} pixels differ`);
  }
});

test('no holes or slits open where the parts meet, in any frame', () => {
  for (const [what, t, look] of cases()) {
    const fr = puppetFrames(look, t);
    for (const [i, f] of [fr.stand, fr.blink, ...fr.walk].entries()) {
      assert.deepEqual(holes(f), [], `${what}, frame ${i}: clear holes inside the animal`);
      assert.deepEqual(slits(f, fr.stand), [], `${what}, frame ${i}: one-pixel seams`);
    }
  }
});

test('the walk keeps its feet and its head steady, and the blink shuts only the eye', () => {
  const look = flatLook(FOX); const pup = makePuppet(look, FOX); const m = partMasks(FOX);
  const stand = drawFrame(pup, STAND);
  const low = (f) => { for (let y = f.h - 1; y >= 0; y -= 1) for (let x = 0; x < f.w; x += 1) if (f.data[4 * (y * f.w + x) + 3]) return y; return -1; };
  const top = (f) => { for (let y = 0; y < f.h; y += 1) for (let x = 0; x < f.w; x += 1) if (f.data[4 * (y * f.w + x) + 3]) return y; return -1; };
  for (const p of WALK) {
    const f = drawFrame(pup, p);
    assert.ok(low(f) <= low(stand) && low(f) >= low(stand) - 1, 'the feet stay on the ground, a lifted one a pixel up');
    assert.equal(top(f), top(stand), 'the head (its ear tips) stays level while the body bobs');
  }
  for (const [t, flat] of [[FOX, look], [CRITTER, flatLook(CRITTER)]]) {
    const mk = partMasks(t); const p = makePuppet(flat, t); const open = drawFrame(p, STAND); const blink = drawFrame(p, STAND, true);
    const eye = new Set([...mk.lids[0]].map((k) => (Math.floor(k / mk.w) + PAD) * open.w + (k % mk.w) + PAD)); let changed = 0; let dark = 0;
    for (let j = 0; j < open.w * open.h; j += 1) {
      const same = [0, 1, 2, 3].every((c) => open.data[4 * j + c] === blink.data[4 * j + c]);
      if (!same) { changed += 1; assert.ok(eye.has(j), `${t.id}: the blink changed ${j % open.w}, ${Math.floor(j / open.w)}, away from the eye`); }
      if (eye.has(j) && blink.data[4 * j] < 60 && blink.data[4 * j + 3]) dark += 1;
    }
    assert.ok(changed >= 4, `${t.id}: the blink shows (${changed} pixels)`);
    assert.ok(dark >= 2 && dark <= 0.4 * eye.size, `${t.id}: shut, the eye is a line (${dark} of ${eye.size} pixels dark)`);
  }
});

test('the same look gives the same frames, and mirroring twice gives the frame back', () => {
  const look = scannedFox().lookA;
  const a = puppetFrames(look, FOX); const b = puppetFrames({ ...look, px: Uint8Array.from(look.px) }, FOX);
  for (let i = 0; i < 4; i += 1) assert.deepEqual(a.walk[i].data, b.walk[i].data);
  assert.deepEqual(a.blink.data, b.blink.data);
  const f = a.walk[1]; const m = mirror(f);
  assert.notDeepEqual(m.data, f.data);
  assert.deepEqual(mirror(m).data, f.data);
  assert.throws(() => makePuppet({ ...look, w: look.w - 1 }, FOX), /sprite/);
});
