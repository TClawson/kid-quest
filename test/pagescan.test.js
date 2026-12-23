// The page scanner (js/pagescan.js) against a fake camera (test/helpers/fakephoto.js): a
// printed page colored by a robot, photographed tilted, turned, badly lit, shiny and partly
// covered, with the truth known, so every promise the scan makes is measured. No real photo
// is used anywhere. Everything is seeded: the same run gives the same numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { HINTS, WARNINGS, toGrey, findMarkers, layPage, readStrip, homography, track, pageToFrame, spriteRgba, pack, unpack, scanPage } from '../js/pagescan.js';
import { SHEET, ART, MARKERS, MOD, WORK, PAPER, INK, PATCHES, rasterSheet, partMasks } from '../js/craftpage.js';
import { distTo } from '../js/pathkit.js';
import { CRITTER, PLAN, oval, printPage, shoot } from './helpers/fakephoto.js';

const ONE_PERCENT = SHEET.w / 100;   // the alignment target: lines within 1% of the page's width, in millimetres
const lazy = (fn) => { let v; return () => { if (v === undefined) v = fn(); return v; }; };
const codes = (r) => r.warnings.map((w) => w.code).sort();
const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const far = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
const sum = (a) => { let s = 0; for (let i = 0; i < a.length; i += 1) s += a[i]; return s; };

// How far off (millimetres on the paper) the scan is about where page points lie in a frame: the worst over the art area.
function worstOff(fr, shot) {
  let worst = 0;
  for (let j = 0; j <= 10; j += 1) {
    for (let i = 0; i <= 10; i += 1) {
      const X = ART.x + (ART.w * i) / 10; const Y = ART.y + (ART.h * j) / 10;
      const [tx, ty] = shot.at(X, Y); const [ax, ay] = shot.at(X + 1, Y); const [bx, by] = shot.at(X, Y + 1); const [x, y] = pageToFrame(fr, X, Y);
      const a = ax - tx; const b = bx - tx; const c = ay - ty; const d = by - ty; const det = a * d - b * c;   // one millimetre each way, in frame pixels here
      worst = Math.max(worst, Math.hypot((d * (x - tx) - b * (y - ty)) / det, (a * (y - ty) - c * (x - tx)) / det));
    }
  }
  return worst;
}
// A part's average color in a look (paper counts as white, as it does in the fake camera's truth).
function partMean(look, t, id) {
  const m = partMasks(t); const k = t.parts.findIndex((p) => p.id === id) + 1; const s = [0, 0, 0]; let n = 0;
  const cols = look.pal.map((c) => (c === PAPER ? [255, 255, 255] : rgbOf(c)));
  for (let i = 0; i < m.owner.length; i += 1) if (m.owner[i] === k && look.px[i]) { const c = cols[look.px[i] - 1]; s[0] += c[0]; s[1] += c[1]; s[2] += c[2]; n += 1; }
  return s.map((v) => v / n);
}
// Two looks compared pixel by pixel: the mean and worst channel difference, and the share of pixels more than 30 apart.
function lookDiff(a, b) {
  const A = spriteRgba(a, null); const B = spriteRgba(b, null); let worst = 0; let total = 0; let n = 0; let big = 0;
  for (let i = 0; i < a.w * a.h; i += 1) {
    if (!a.px[i]) continue;
    const d = Math.max(Math.abs(A[4 * i] - B[4 * i]), Math.abs(A[4 * i + 1] - B[4 * i + 1]), Math.abs(A[4 * i + 2] - B[4 * i + 2]));
    worst = Math.max(worst, d); total += d; n += 1; if (d > 30) big += 1;
  }
  return { mean: total / n, worst, big: big / n };
}

const plain = lazy(() => printPage(CRITTER, PLAN));
const blank = lazy(() => printPage(CRITTER, {}));
const steady = (k, more) => shoot(plain(), { fill: 0.85, tilt: 10 + k, rot: 4 - 2 * k, seed: 30 + k, ...more });
const cleanFrames = lazy(() => [0, 1, 2, 3].map((k) => steady(k)));
const cleanScan = lazy(() => scanPage(cleanFrames(), [CRITTER, PATCHES]));
const OTHER = { ...CRITTER, id: 'other-critter', n: 8 };

// ---------- the small pieces ----------

test('toGrey makes a grey picture, whole or shrunk by a whole factor', () => {
  const rgba = new Uint8ClampedArray(4 * 4 * 4);
  for (let i = 0; i < 16; i += 1) { const v = i % 4 < 2 ? 200 : 40; rgba.set([v, v, v, 255], 4 * i); }
  const g = toGrey(rgba, 4, 4);
  assert.deepEqual([g.w, g.h, g.f], [4, 4, 1]); assert.deepEqual([...g.data.slice(0, 4)], [200, 200, 40, 40]);
  const half = toGrey(rgba, 4, 4, 2);
  assert.deepEqual([half.w, half.h, half.f], [2, 2, 2]); assert.deepEqual([...half.data], [200, 40, 200, 40]);
  const odd = toGrey(new Uint8ClampedArray(5 * 3 * 4).fill(90), 5, 3, 2); assert.deepEqual([odd.w, odd.h], [2, 1]);
  const colors = toGrey(Uint8ClampedArray.from([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255]), 3, 1);
  assert.ok(colors.data[1] > colors.data[0] && colors.data[0] > colors.data[2], 'green counts most, blue least, as an eye sees it');
});

test('homography fits four points exactly, more by least squares, and refuses points in a line', () => {
  const H0 = [3.1, 0.4, 210, -0.3, 2.9, 95, 0.0004, 0.0009, 1];
  const to = (X, Y) => { const d = H0[6] * X + H0[7] * Y + 1; return [(H0[0] * X + H0[1] * Y + H0[2]) / d, (H0[3] * X + H0[4] * Y + H0[5]) / d]; };
  const src = MARKERS.flatMap((m) => [m.x, m.y]); const dst = MARKERS.flatMap((m) => to(m.x, m.y));
  for (const n of [4, 5]) {
    const H = homography(src, dst, n);
    for (const [X, Y] of [[0, 0], [215.9, 279.4], [100, 30], [40, 200]]) {
      const d = H[6] * X + H[7] * Y + H[8]; const [tx, ty] = to(X, Y);
      assert.ok(Math.hypot((H[0] * X + H[1] * Y + H[2]) / d - tx, (H[3] * X + H[4] * Y + H[5]) / d - ty) < 1e-6, `${n} points`);
    }
  }
  const noisy = dst.map((v, i) => v + [0.3, -0.2, -0.25, 0.3, 0.2, 0.2, -0.3, -0.25, 0.1, -0.1][i]); const H = homography(src, noisy, 5);
  const d = H[6] * 108 + H[7] * 140 + H[8]; const [tx, ty] = to(108, 140);
  assert.ok(Math.hypot((H[0] * 108 + H[1] * 140 + H[2]) / d - tx, (H[3] * 108 + H[4] * 140 + H[5]) / d - ty) < 0.5, 'small errors at the markers stay small in the middle');
  assert.equal(homography([0, 0, 10, 0, 20, 0, 30, 0], [0, 0, 10, 0, 20, 0, 30, 0], 4), null);
  assert.equal(homography([0, 0, 10, 0, 20, 0, 5, 9], [1, 1, 11, 1, 21, 1, 6, 10], 4), null, 'three of four in a line pin nothing down');
});

test('findMarkers finds the five squares on a clean print, to a small fraction of a pixel', () => {
  // the markers drawn exactly: each pixel as dark as the share of it a marker's dark squares cover
  const lap = (a, b, x) => Math.max(0, Math.min(b, x + 1) - Math.max(a, x));
  for (const s of [3.3, 1.2]) {
    const w = Math.round(SHEET.w * s); const h = Math.round(SHEET.h * s); const g = new Uint8Array(w * h).fill(235);
    for (const m of MARKERS) {
      for (let y = Math.floor((m.y - 9) * s); y < (m.y + 9) * s; y += 1) {
        for (let x = Math.floor((m.x - 9) * s); x < (m.x + 9) * s; x += 1) {
          let dark = 0;
          for (const [k, sign] of [[3.5, 1], [2.5, -1], [1.5, 1]]) dark += sign * lap((m.x - k * MOD) * s, (m.x + k * MOD) * s, x) * lap((m.y - k * MOD) * s, (m.y + k * MOD) * s, y);
          g[y * w + x] = 235 - 205 * dark;
        }
      }
    }
    const found = findMarkers(g, w, h);
    assert.equal(found.length, 5, `at ${s} pixels a millimetre`);
    for (const m of MARKERS) {
      const k = found.find((q) => Math.hypot(q.x - (m.x * s - 0.5), q.y - (m.y * s - 0.5)) < 0.08);
      assert.ok(k, `${m.id} at ${s} px/mm: ${JSON.stringify(found.map((q) => [(q.x + 0.5) / s, (q.y + 0.5) / s]))}`);
      assert.ok(Math.abs(k.mx - MOD * s) < 0.08 * MOD * s && Math.abs(k.my - MOD * s) < 0.08 * MOD * s, 'and the size of one square');
    }
  }
  assert.deepEqual(findMarkers(new Uint8Array(300 * 200).fill(128), 300, 200), [], 'a plain picture has none');
});

test('spriteRgba paints a look for a canvas: clear where empty, the game\'s ink on top', () => {
  const sp = { w: 3, h: 1, pal: ['#102030', '#fffefd'], px: Uint8Array.from([0, 1, 2]), ink: Uint8Array.from([0, 0, 1]) };
  assert.deepEqual([...spriteRgba(sp)], [0, 0, 0, 0, 16, 32, 48, 255, ...rgbOf(INK), 255]);
  assert.deepEqual([...spriteRgba(sp, null)], [0, 0, 0, 0, 16, 32, 48, 255, 255, 254, 253, 255]);
});

test('pack and unpack keep every pixel, whatever the runs of empty space', () => {
  const pal = Array.from({ length: 15 }, (_, i) => `#${(i * 1118481 + 70000).toString(16).padStart(6, '0').slice(0, 6)}`);
  const pictures = [new Uint8Array(40 * 30), new Uint8Array(40 * 30).fill(15), new Uint8Array(40 * 30), new Uint8Array(40 * 30), new Uint8Array(127 * 128), new Uint8Array(7)];
  pictures[2].forEach((_, i) => { pictures[2][i] = (i * 7) % 16; });
  for (const [at, v] of [[0, 1], [9, 2], [10, 3], [75, 4], [76, 5], [600, 6], [1199, 7]]) pictures[3][at] = v;   // gaps of 8, 64 and 500 and more
  pictures[4][127 * 128 - 9] = 9; pictures[5][3] = 1;
  for (const px of pictures) {
    const w = px.length === 7 ? 7 : px.length === 1200 ? 40 : 127; const h = px.length / w;
    const doc = JSON.parse(JSON.stringify(pack({ lookA: { w, h, pal, px }, name: null, snack: null })));
    assert.equal(doc.v, 1); assert.equal(doc.tag, null); assert.equal(doc.snack, null); assert.equal(typeof doc.px, 'string'); assert.match(doc.px, /^[A-Za-z0-9+/]*=*$/);
    const back = unpack(doc);
    assert.deepEqual([back.w, back.h, back.name, back.snack], [w, h, null, null]); assert.deepEqual(back.pal, pal); assert.deepEqual(back.px, px);
  }
  const empty = pack({ lookA: { w: 128, h: 128, pal: [], px: new Uint8Array(128 * 128) }, name: null, snack: null });
  assert.ok(JSON.stringify(empty).length < 80, 'an empty picture packs to nearly nothing');
});

// ---------- finding the page ----------

test('the page is found and lined up across the whole range a kid may hold the tablet in', (t) => {
  let worst = 0; const said = [];
  for (const [size, fill, tilt, rot, tiltDir, bend] of [
    [[1920, 1080], 0.55, 0, 0, 35, 0], [[1920, 1080], 0.95, 25, 15, 35, 0], [[1920, 1080], 0.7, 25, -15, 120, 0.006], [[1920, 1080], 0.55, 20, 180, 200, 0], [[1920, 1080], 0.9, 12, 90, 300, -0.006],
    [[1280, 720], 0.55, 25, 15, 35, 0], [[1280, 720], 0.95, 0, 0, 35, 0], [[1280, 720], 0.75, 25, -15, 250, -0.006], [[1280, 720], 0.6, 25, 165, 80, 0], [[1280, 720], 0.95, 22, 270, 160, 0.006], [[1280, 720], 0.55, 10, 195, 20, 0],
    [[720, 1280], 0.9, 18, -10, 140, 0],   // the tablet held upright
  ]) {
    const shot = shoot(plain(), { size, fill, tilt, rot, tiltDir, bend, seed: 3 + rot, decoy: true });
    const r = scanPage([shot], [CRITTER, PATCHES]); const what = `${size[0]} x ${size[1]} fill ${fill} tilt ${tilt} turn ${rot}`;
    assert.ok(r.ok, `${what}: ${r.reason}`); assert.equal(r.page, 'test-critter'); assert.equal(r.n, 7); assert.equal(r.markers, 5, what);
    assert.deepEqual(codes(r), [], what);
    const off = worstOff(r.frames[0], shot); worst = Math.max(worst, off); said.push(`${what}: ${off.toFixed(2)} mm`);
    assert.ok(off < ONE_PERCENT, `${what}: lines are ${off.toFixed(2)} mm off, more than 1% of the page`);
    assert.ok(off < 0.6, `${what}: ${off.toFixed(2)} mm`);
    assert.ok(far(rgbOf(r.lookB.colors.head), plain().truth.head) < 24 && r.lookB.colors['leg-bn'] === PAPER, `${what}: the colors land on the right parts`);
  }
  t.diagnostic(`worst line error over ${said.length} poses: ${worst.toFixed(2)} mm (target ${ONE_PERCENT.toFixed(2)} mm)`);
  for (const s of said) t.diagnostic(s);
});

test('any one of the five squares may be hidden, also upside down and with a look-alike square on the table', (t) => {
  let worst = 0;
  for (const [i, cover] of ['tl', 'tr', 'br', 'bl', 'mid'].entries()) {
    for (const rot of [8, 188]) {
      const shot = shoot(plain(), { fill: 0.8, tilt: 14 + i, rot: rot - 3 * i, tiltDir: 60 * i, seed: 11 + i, cover, decoy: true });
      const r = scanPage([shot], [CRITTER]); const what = `${cover} hidden, turned ${rot}`;
      assert.ok(r.ok, `${what}: ${r.reason}`); assert.equal(r.n, 7); assert.equal(r.markers, 4); assert.equal(r.frames[0].found, 4);
      assert.deepEqual(codes(r), ['hidden'], what);
      const off = worstOff(r.frames[0], shot); worst = Math.max(worst, off);
      assert.ok(off < ONE_PERCENT, `${what}: ${off.toFixed(2)} mm off`);
      assert.ok(far(rgbOf(r.lookB.colors.body), plain().truth.body) < 24, `${what}: right way up`);
    }
  }
  t.diagnostic(`worst line error with one square hidden: ${worst.toFixed(2)} mm`);
});

test('no page, or too little of one, is said plainly', () => {
  const none = scanPage([shoot(plain(), { absent: true, decoy: true, seed: 4 }), shoot(plain(), { absent: true, seed: 5 })], [CRITTER]);
  assert.equal(none.ok, false); assert.equal(none.reason, 'no-page'); assert.equal(none.text, HINTS.page);
  assert.deepEqual(none.frames, [{ ok: false, found: 0, n: null }, { ok: false, found: 0, n: null }]); assert.ok(none.timings.total >= 0);
  const half = scanPage([shoot(plain(), { fill: 0.8, shift: [-1.25, 0], seed: 6 })], [CRITTER]);
  assert.equal(half.ok, false, 'half the page out of the picture'); assert.equal(half.reason, 'no-page');
});

test('the page number is read off the paper, and a spoiled strip is reported, never guessed', () => {
  const covered = shoot(plain(), { fill: 0.85, tilt: 8, rot: -5, seed: 12, cover: 'strip' });
  const lost = scanPage([covered], [CRITTER, OTHER]);
  assert.equal(lost.ok, false); assert.equal(lost.reason, 'no-number'); assert.equal(lost.text, WARNINGS.number); assert.equal(lost.frames[0].ok, true); assert.equal(lost.frames[0].n, null);
  const told = scanPage([covered], [CRITTER, OTHER], { expect: 'test-critter' });
  assert.ok(told.ok); assert.equal(told.page, 'test-critter'); assert.deepEqual(codes(told), ['number'], 'the app said which page; the scan goes on and says the strip was no help');
  // one cell of the strip printed wrong (or drawn over): the check bits notice
  for (const cell of [3, 9, 14]) {
    const spoiled = shoot(printPage(CRITTER, { flip: [cell] }), { fill: 0.85, tilt: 6, rot: 3, seed: 13 });
    const r = scanPage([spoiled], [CRITTER, OTHER, PATCHES]);
    assert.equal(r.ok, false, `cell ${cell} spoiled`); assert.equal(r.reason, 'no-number'); assert.equal(r.n, null);
  }
  // a sheet that curls up at the top carries the strip above where the five squares put it: it is looked for there
  for (const [seed, rot] of [[31, 4], [33, 182]]) {
    const curled = shoot(plain(), { fill: 0.85, tilt: 6, rot, seed, curl: 6 });
    const g = toGrey(curled.data, curled.width, curled.height, 1); const lay = layPage(findMarkers(g.data, g.w, g.h), g.data, g.w, g.h);
    assert.equal(lay.found, 5); assert.equal(readStrip(g.data, g.w, g.h, lay.H).n, null, 'where the squares put it, the strip does not read');
    assert.equal(lay.n, 7, `curled, turned ${rot}`);
    const r = scanPage([curled], [CRITTER, OTHER]); assert.ok(r.ok); assert.equal(r.n, 7); assert.equal(r.page, 'test-critter');
    const g2 = toGrey(curled.data, curled.width, curled.height, 2); assert.equal(track(g2.data, g2.w, g2.h, null).n, 7);
    // and a strip covered or misprinted on a curled sheet is still never guessed
    assert.equal(scanPage([shoot(plain(), { fill: 0.85, tilt: 6, rot, seed, curl: 6, cover: 'strip' })], [CRITTER, OTHER]).reason, 'no-number');
    for (const cell of [3, 9, 14]) assert.equal(scanPage([shoot(printPage(CRITTER, { flip: [cell] }), { fill: 0.85, tilt: 6, rot, seed, curl: 6 })], [CRITTER, OTHER]).reason, 'no-number', `curled, cell ${cell} spoiled`);
  }
  // the strip wins over what the app expected
  const good = cleanFrames().slice(0, 2);
  const swapped = scanPage(good, [CRITTER, OTHER], { expect: 'other-critter' });
  assert.ok(swapped.ok); assert.equal(swapped.page, 'test-critter'); assert.equal(swapped.n, 7); assert.deepEqual(codes(swapped), ['page']);
  const unknown = scanPage(good, [OTHER, PATCHES], { expect: 'other-critter' });
  assert.equal(unknown.ok, false); assert.equal(unknown.reason, 'unknown-page'); assert.equal(unknown.n, 7); assert.equal(unknown.text, WARNINGS.page);
  assert.deepEqual(codes(scanPage(good, [CRITTER, OTHER], { expect: 'test-critter' })), []);
});

test('frames that show no page are left out, and the scan says so', () => {
  const r = scanPage([cleanFrames()[0], shoot(plain(), { absent: true, seed: 8 }), cleanFrames()[1]], [CRITTER]);
  assert.ok(r.ok); assert.deepEqual(r.frames.map((f) => f.ok), [true, false, true]); assert.deepEqual(codes(r), ['frames']);
  assert.equal(r.frames[1].H, undefined); assert.equal(r.frames[0].H.length, 9); assert.equal(r.frames[0].bend.length, 12);
});

// ---------- the live tracker ----------

test('the live tracker names the squares, outlines the page and coaches the kid', () => {
  const see = (o) => { const f = shoot(plain(), { fill: 0.8, tilt: 8, rot: 5, seed: 21, ...o }); const g = toGrey(f.data, f.width, f.height, 2); return { f, g, track: (prev) => track(g.data, g.w, g.h, prev) }; };
  const small = (f, p) => [(p[0] - 0.5) / 2, (p[1] - 0.5) / 2];   // a frame pixel in the half-size grey picture
  const a = see({}); const first = a.track(null);
  assert.equal(first.found, 5); assert.equal(first.n, 7); assert.equal(first.hint, 'still', 'one look is not yet holding still'); assert.equal(first.ready, false); assert.equal(first.text, HINTS.still);
  assert.deepEqual(first.markers.map((m) => m.id).sort(), ['bl', 'br', 'mid', 'tl', 'tr']);
  for (const m of first.markers) {
    const M = MARKERS.find((k) => k.id === m.id); const [x, y] = small(a.f, a.f.at(M.x, M.y));
    assert.ok(Math.hypot(m.x - x, m.y - y) < 0.6, `${m.id} is where it truly is`); assert.ok(m.r > 5 && m.r < 14);
  }
  [[0, 0], [SHEET.w, 0], [SHEET.w, SHEET.h], [0, SHEET.h]].forEach(([X, Y], i) => { const [x, y] = small(a.f, a.f.at(X, Y)); assert.ok(Math.hypot(first.corners[i][0] - x, first.corners[i][1] - y) < 2.5, `corner ${i} of the outline`); });
  const again = see({ seed: 22 }).track(first);
  assert.equal(again.hint, 'ready'); assert.equal(again.ready, true); assert.equal(again.text, HINTS.ready);
  assert.equal(see({ shift: [0.25, 0.1] }).track(first).hint, 'still', 'the tablet moved');
  const flipped = see({ rot: 185 }).track(null);
  assert.equal(flipped.found, 5); assert.equal(flipped.n, 7);
  { const M = MARKERS[0]; const f = see({ rot: 185 }).f; const [x, y] = small(f, f.at(M.x, M.y)); const m = flipped.markers.find((k) => k.id === 'tl'); assert.ok(Math.hypot(m.x - x, m.y - y) < 0.6, 'upside down, the top-left square is still the top-left square'); }
  const unread = see({ cover: 'strip' }).track(first);
  assert.equal(unread.n, null); assert.equal(unread.hint, 'number', 'the page is not ready until its number is read'); assert.equal(unread.ready, false);
  const hidden = see({ cover: 'br' }).track(first);
  assert.equal(hidden.found, 4); assert.equal(hidden.hint, 'ready', 'four squares are enough'); assert.ok(!hidden.markers.some((m) => m.id === 'br'));
  // coaching
  assert.equal(see({ light: { level: 0.03 } }).track(first).hint, 'dark');
  assert.equal(see({ absent: true, clutter: false }).track(first).hint, 'none');
  const partly = see({ shift: [-1.25, 0] }).track(first);
  assert.ok(partly.found < 4 && partly.corners === null && ['page', 'back'].includes(partly.hint), `half a page: ${partly.hint}`);
  assert.equal(partly.markers.every((m) => m.id === null), true, 'squares are shown but not named until the page is understood');
  assert.equal(see({ fill: 1.04, tilt: 0, rot: 0 }).track(first).hint, 'back', 'the page runs off the picture');
  for (const tiltDir of [0, 90]) assert.equal(see({ tilt: 42, tiltDir, rot: 0 }).track(first).hint, 'flat', 'tilted far more than a scan likes');
  for (const tiltDir of [0, 90]) assert.equal(see({ tilt: 25, tiltDir, rot: 0, seed: 23 }).track(see({ tilt: 25, tiltDir, rot: 0 }).track(null)).hint, 'ready', 'a tilt the scan copes with is not nagged about');
  for (const key of Object.keys(HINTS)) assert.ok(HINTS[key].length > 5 && HINTS[key].length < 60);
});

test('the tracker is quick enough for every camera frame', (t) => {
  const f = cleanFrames()[0]; const g = toGrey(f.data, f.width, f.height, 2); let prev = null; let best = Infinity;
  for (let i = 0; i < 6; i += 1) { const t0 = performance.now(); prev = track(g.data, g.w, g.h, prev); best = Math.min(best, performance.now() - t0); }
  assert.equal(prev.hint, 'ready'); assert.ok(best < 40, `${best.toFixed(1)} ms a look`);
  t.diagnostic(`tracker: ${best.toFixed(1)} ms a look on a 640 x 360 grey frame`);
});

// ---------- dim, noisy live video ----------

test('a dim, noisy live picture still shows where the page is, and is never told to move back', (t) => {
  const said = []; const hints = new Set();
  const look = (o) => { const f = shoot(plain(), { size: [960, 540], fill: 0.8, tilt: 6, ...o }); const g = toGrey(f.data, f.width, f.height, 1); return { f, g, r: track(g.data, g.w, g.h, null) }; };
  const finite = (r, what) => { for (const m of r.markers) assert.ok(Number.isFinite(m.x) && Number.isFinite(m.y) && Number.isFinite(m.r) && m.r > 0, `${what}: a square at ${m.x}, ${m.y}`); };
  for (const [level, noise, blur] of [[0.4, 8, 0.9], [0.4, 10, 2], [0.3, 9, 1.5], [0.25, 10, 2]]) {
    let laid = 0; let worst = 0; const what = `light ${level}, noise ${noise}, blur ${blur}`;
    for (let k = 0; k < 6; k += 1) {
      const { f, g, r } = look({ seed: 80 + k, rot: -4 + 2 * k, blur, noise, light: { level } });
      finite(r, what); hints.add(r.hint); assert.notEqual(r.hint, 'back', `${what}, seed ${80 + k}`);
      for (const m of findMarkers(g.data, g.w, g.h)) assert.ok([m.x, m.y, m.mx, m.my].every(Number.isFinite), `${what}: a marker at ${m.x}, ${m.y}`);
      if (!r.corners) continue;
      laid += 1;
      for (const m of r.markers.filter((q) => q.id)) { const M = MARKERS.find((q) => q.id === m.id); const [x, y] = f.at(M.x, M.y); worst = Math.max(worst, Math.hypot(m.x - x, m.y - y)); }
    }
    assert.ok(laid >= 5, `${what}: the page was understood in ${laid} of 6 looks`); assert.ok(worst < 1.5, `${what}: a square is ${worst.toFixed(2)} pixels from where it truly is`);
    said.push(`${what}: ${laid}/6, squares within ${worst.toFixed(2)} px`);
  }
  // darker and noisier than the tracker promises to read: it may give up, but honestly
  for (let k = 0; k < 6; k += 1) {
    const { r } = look({ seed: 90 + k, rot: 3 * k, blur: 2.5, noise: 14, light: { level: 0.12 } });
    finite(r, 'very dim'); assert.ok(r.corners ? r.hint !== 'back' : ['dark', 'none'].includes(r.hint), `very dim, seed ${90 + k}: ${r.hint}`);
  }
  // half the page out of the picture: too dim to say why, or light enough to ask for the whole page
  for (const [level, noise, want] of [[0.12, 8, ['dark', 'none']], [0.72, 8, ['page']]]) {
    const { r } = look({ seed: 97, rot: 2, blur: 1.2, noise, light: { level }, shift: [-1.25, 0] });
    finite(r, 'half a page'); assert.equal(r.corners, null); assert.ok(want.includes(r.hint), `half a page at light ${level}: ${r.hint}`);
  }
  t.diagnostic(`${said.join('; ')}; hints ${[...hints].join(', ')}`);
});

test('the tracker stays quick on a dim, noisy picture', (t) => {
  const f = shoot(plain(), { size: [960, 540], fill: 0.8, tilt: 6, rot: 2, seed: 83, blur: 2, noise: 10, light: { level: 0.3 } }); const g = toGrey(f.data, f.width, f.height, 1); let best = Infinity; let r = null;
  for (let i = 0; i < 6; i += 1) { const t0 = performance.now(); r = track(g.data, g.w, g.h, null); best = Math.min(best, performance.now() - t0); }
  assert.equal(r.found, 5); assert.ok(best < 60, `${best.toFixed(1)} ms a look`);
  t.diagnostic(`tracker: ${best.toFixed(1)} ms a look on a dim, noisy 960 x 540 grey frame`);
});

// ---------- a printer short of ink ----------

// A page printed with thin light streaks across it (a dry nozzle in the printer's head), seen
// close enough for a streak to show: one through the bottom squares' middles, as on a real
// print; three through every square and the number strip; one wide and white. A streak cuts a
// square's dark middle in two, so it no longer reads dark, light, dark across.
const STREAKS = [
  ['one through the bottom squares', { at: 257.7, pitch: 35.9, w: 0.5, gap: 0.9 }],
  ['three through every square and the strip', { at: 21.28, pitch: 5.9125, w: 0.35, gap: 0.85 }],
  ['one wide and white', { at: 257.65, pitch: 44.7, w: 0.6, gap: 1 }],
];
const STREAK_LOOKS = [
  ['close, upright', { size: [960, 1280], fill: 0.88, tilt: 4, rot: 1.5 }],
  ['close, turned a quarter', { size: [1280, 960], fill: 0.88, tilt: 5, rot: 88 }],
  ['turned a lot', { size: [960, 720], fill: 0.8, tilt: 7, rot: 32 }],
  ['a big photo', { size: [1440, 1920], fill: 0.85, tilt: 6, rot: 2 }],
];
const streaked = lazy(() => STREAKS.map(([what, streaks]) => [what, printPage(CRITTER, { ...PLAN, streaks })]));

test('thin light streaks from a printer short of ink do not hide the squares', (t) => {
  let worstAt = 0; let worstLine = 0; let n = 0;
  for (const [k, [what, page]] of streaked().entries()) {
    for (const [j, [how, o]] of STREAK_LOOKS.entries()) {
      const f = shoot(page, { seed: 300 + 10 * k + j, ...o }); const kk = Math.max(1, Math.round(f.width / 960)); const g = toGrey(f.data, f.width, f.height, kk); const label = `${what}, ${how}`;
      const r = track(g.data, g.w, g.h, track(g.data, g.w, g.h, null));
      assert.equal(r.found, 5, `${label}: ${r.found} squares, hint ${r.hint}`); assert.equal(r.hint, 'ready', label); assert.equal(r.n, 7, label);
      const truth = MARKERS.map((m) => f.at(m.x, m.y).map((v) => (v - (kk - 1) / 2) / kk));
      for (const m of r.markers) {
        const off = Math.min(...truth.map((p) => Math.hypot(p[0] - m.x, p[1] - m.y))); worstAt = Math.max(worstAt, off);
        assert.ok(off < 1, `${label}: a square ${off.toFixed(2)} px from where it is`);
      }
      const scan = scanPage([f], [CRITTER, PATCHES]);
      assert.ok(scan.ok, `${label}: ${scan.reason}`); assert.equal(scan.n, 7, label); assert.equal(scan.markers, 5, label); assert.deepEqual(codes(scan), [], label);
      const off = worstOff(scan.frames[0], f); worstLine = Math.max(worstLine, off);
      assert.ok(off < ONE_PERCENT, `${label}: lines are ${off.toFixed(2)} mm off`);
      n += 1;
    }
  }
  t.diagnostic(`${n} looks at streaked prints: five squares each, within ${worstAt.toFixed(2)} px; scans lined up within ${worstLine.toFixed(2)} mm`);
});

test('the tracker stays quick when streaks hide every square', (t) => {
  const f = shoot(streaked()[1][1], { seed: 311, ...STREAK_LOOKS[1][1] }); const g = toGrey(f.data, f.width, f.height, 1); let best = Infinity; let r = null;
  for (let i = 0; i < 6; i += 1) { const t0 = performance.now(); r = track(g.data, g.w, g.h, null); best = Math.min(best, performance.now() - t0); }
  assert.equal(r.found, 5); assert.ok(best < 120, `${best.toFixed(1)} ms a look`);
  t.diagnostic(`tracker: ${best.toFixed(1)} ms a look on a streaked 1280 x 960 grey frame`);
});

// ---------- pictures out of focus ----------

test('squares out of focus, or smeared by a moving hand, are still found where they are', (t) => {
  const said = [];
  const look = (o) => { const f = shoot(plain(), { size: [960, 540], fill: 0.85, tilt: 8, rot: 4, seed: 71, decoy: true, ...o }); const g = toGrey(f.data, f.width, f.height, 1); return { f, r: track(g.data, g.w, g.h, null) }; };
  for (const [what, o, slack] of [
    ['blur 3', { blur: 3 }, 1], ['blur 3.5, turned over', { blur: 3.5, rot: 186, seed: 72 }, 1], ['blur 3, tilted 20', { blur: 3, tilt: 20, tiltDir: 140, seed: 73 }, 1],
    ['smeared 6 across', { blur: 1.2, smear: [6, 0], seed: 74 }, 1], ['smeared 6 down', { blur: 1.2, smear: [0, 6], seed: 75 }, 1], ['smeared 5 and 5, blur 2', { blur: 2, smear: [5, 5], seed: 76 }, 1],
    ['blur 2.4 in a 640 wide picture', { size: [640, 360], blur: 2.4, seed: 77 }, 1],
  ]) {
    const { f, r } = look(o); let worst = 0;
    assert.equal(r.found, 5, `${what}: ${r.found} squares, hint ${r.hint}`); assert.ok(r.n === 7 || r.n === null, `${what}: the page number is read or left unread, never misread`); assert.equal(r.hint, 'still', what);
    assert.deepEqual(r.markers.filter((m) => m.id).map((m) => m.id).sort(), ['bl', 'br', 'mid', 'tl', 'tr'], what);
    for (const m of r.markers.filter((k) => k.id)) { const M = MARKERS.find((k) => k.id === m.id); const [x, y] = f.at(M.x, M.y); worst = Math.max(worst, Math.hypot(m.x - x, m.y - y)); }
    assert.ok(worst < slack, `${what}: a square is ${worst.toFixed(2)} pixels from where it truly is`);
    [[0, 0], [SHEET.w, 0], [SHEET.w, SHEET.h], [0, SHEET.h]].forEach(([X, Y], i) => { const [x, y] = f.at(X, Y); assert.ok(Math.hypot(r.corners[i][0] - x, r.corners[i][1] - y) < 3, `${what}: corner ${i} of the outline`); });
    said.push(`${what}: squares within ${worst.toFixed(2)} px`);
  }
  // blur as wide as a marker's own squares is the edge of what can be told apart: most looks still see the page
  let seen = 0; const N = 8;
  for (let k = 0; k < N; k += 1) { const { r } = look({ blur: 4, seed: 80 + k, rot: 2 * k - 6, tiltDir: 45 * k }); if (r.corners) { seen += 1; assert.equal(r.found >= 4, true); } }
  assert.ok(seen >= N / 2, `blur 4: the page was seen in ${seen} of ${N} looks`);
  said.push(`blur 4: the page seen in ${seen} of ${N} looks`);
  for (const s of said) t.diagnostic(s);
});

// ---------- patterned things beside the page ----------

// One live look and one scan of a page lying on or by something patterned: what the tracker
// said (after a look before it), the squares findMarkers gave that are on no marker, and the scan.
function beside(o) {
  const f = shoot(plain(), o); const k = Math.max(1, Math.round(f.width / 960)); const g = toGrey(f.data, f.width, f.height, k);
  const truth = MARKERS.map((m) => f.at(m.x, m.y).map((v) => (v - (k - 1) / 2) / k));
  const stray = findMarkers(g.data, g.w, g.h).filter((d) => !truth.some((p) => Math.hypot(p[0] - d.x, p[1] - d.y) < 2 * Math.max(d.mx, d.my)));
  return { r: track(g.data, g.w, g.h, track(g.data, g.w, g.h, null)), stray, scan: scanPage([f], [CRITTER, PATCHES]) };
}
// (the weave's dots are 1 to 3 of a marker's squares apart: the coarser ones line up like a marker's edges most often)
const CUSHIONS = [
  ['a tablet held upright', { size: [540, 960], fill: 0.62, tilt: 5, rot: 3, shift: [-0.2, -0.5], fabric: { pitch: 1.43 } }],
  ['full size video', { size: [1080, 1920], fill: 0.7, tilt: 8, rot: -5, shift: [-0.3, -0.4], blur: 1.4, fabric: { at: [0.55, 0.5], dir: 50, pitch: 1.6 } }],
  ['dim and noisy', { size: [540, 960], fill: 0.7, tilt: 10, rot: 6, tiltDir: 120, shift: [0.2, -0.4], noise: 7, light: { level: 0.35 }, fabric: { at: [0.4, 0.6], dir: 100, pitch: 2.4 } }],
  ['bright, the page far off', { size: [960, 540], fill: 0.55, tilt: 6, rot: 185, shift: [-0.6, 0], light: { level: 0.92 }, fabric: { at: [0.5, 0.5], dir: 0, pitch: 2.16, dot: 0.7 } }],
  ['soft, turned a quarter', { size: [720, 960], fill: 0.75, tilt: 12, rot: 93, tiltDir: 250, shift: [0, -0.6], blur: 1.8, noise: 4, fabric: { at: [0.5, 0.62], dir: 80, pitch: 3.1 } }],
  ['turned a lot', { size: [960, 720], fill: 0.8, tilt: 7, rot: 32, shift: [-0.5, 0], fabric: { at: [0.62, 0.5], dir: -10, pitch: 2.5 } }],
  ['a fine weave', { size: [540, 960], fill: 0.66, tilt: 6, rot: -4, shift: [0.3, -0.5], fabric: { at: [0.45, 0.55], dir: 120, turn: 30, pitch: 1.1 } }],
  ['a fine weave, full size video', { size: [1080, 1920], fill: 0.8, tilt: 9, rot: 4, shift: [-0.4, -0.3], noise: 5, light: { level: 0.5 }, fabric: { at: [0.6, 0.55], dir: 30, turn: 0, pitch: 1 } }],
];

test('a woven cushion beside and under the page is not taken for black squares', (t) => {
  for (const [k, [what, o]] of CUSHIONS.entries()) {
    const { r, stray, scan } = beside({ seed: 120 + k, ...o });
    assert.equal(stray.length, 0, `${what}: ${stray.length} squares seen on the cushion`);
    assert.equal(r.found, 5, `${what}: ${r.found} squares, hint ${r.hint}`); assert.equal(r.hint, 'ready', what); assert.equal(r.n, 7, what);
    assert.deepEqual(r.markers.map((m) => m.id).sort(), ['bl', 'br', 'mid', 'tl', 'tr'], `${what}: only the page's own squares are shown`);
    assert.ok(scan.ok, `${what}: ${scan.reason}`); assert.equal(scan.n, 7, what); assert.equal(scan.markers, 5, what); assert.deepEqual(codes(scan), [], what);
  }
  t.diagnostic(`${CUSHIONS.length} looks with a dotted cushion: five squares laid, none on the cushion, all scanned`);
});

test('floorboards, clutter, a look-alike square and a cushion together still leave the page readable', () => {
  for (const [k, [what, o]] of CUSHIONS.entries()) {
    const { r, stray, scan } = beside({ seed: 140 + k, ...o, grain: true, decoy: true });
    assert.ok(stray.length <= 1, `${what}: ${stray.length} squares seen off the page`);   // the look-alike is a true square
    assert.equal(r.found, 5, `${what}: ${r.found} squares, hint ${r.hint}`); assert.equal(r.hint, 'ready', what);
    assert.ok(scan.ok, `${what}: ${scan.reason}`); assert.equal(scan.n, 7, what); assert.equal(scan.markers, 5, what);
  }
});

test('a cushion with no page on it shows no squares and never says to move back', () => {
  for (const [k, [what, o]] of CUSHIONS.entries()) {
    for (const far of [1, 0.5]) {   // the weave as it is, and twice as fine
      const f = shoot(plain(), { seed: 160 + k, ...o, absent: true, fabric: { ...o.fabric, at: [0.2, 0.2], pitch: far * o.fabric.pitch } }); const kk = Math.max(1, Math.round(f.width / 960)); const g = toGrey(f.data, f.width, f.height, kk);
      const r = track(g.data, g.w, g.h, null);
      assert.equal(r.markers.length, 0, `${what}, weave x ${far}: ${r.markers.length} squares`); assert.notEqual(r.hint, 'back', what); assert.equal(r.ready, false);
      assert.equal(scanPage([f], [CRITTER]).reason, 'no-page', what);
    }
  }
});

test('a page out of focus still scans: lined up, colors on the right parts', (t) => {
  for (const [what, o] of [['blur 4', { blur: 4, seed: 91 }], ['blur 5', { blur: 5, seed: 92, rot: -6 }], ['smeared 6 across', { blur: 1.5, smear: [6, 0], seed: 93 }]]) {
    const shot = shoot(plain(), { fill: 0.85, tilt: 9, rot: 5, decoy: true, ...o });
    const r = scanPage([shot], [CRITTER, PATCHES], { expect: 'test-critter' });   // the number strip may be too soft to read: then the page the kid picked stands
    assert.ok(r.ok, `${what}: ${r.reason}`); assert.equal(r.page, 'test-critter', what); assert.equal(r.n, 7, what); assert.equal(r.markers, 5, what);
    assert.ok(codes(r).every((c) => c === 'number'), `${what}: ${codes(r)}`);
    const off = worstOff(r.frames[0], shot);
    assert.ok(off < ONE_PERCENT, `${what}: lines are ${off.toFixed(2)} mm off, more than 1% of the page`);
    assert.ok(far(rgbOf(r.lookB.colors.head), plain().truth.head) < 30 && far(rgbOf(r.lookB.colors.body), plain().truth.body) < 30, `${what}: the colors land on the right parts`);
    t.diagnostic(`${what} in a 1280 x 720 frame: lines ${off.toFixed(2)} mm off${codes(r).length ? ', number strip unread' : ''}`);
  }
});

test('a blurred table with clutter and a look-alike square shows no page', () => {
  let squares = 0; let frames = 0;
  for (const size of [[960, 540], [640, 360]]) {
    for (const [k, o] of [{ blur: 2.5 }, { blur: 3 }, { blur: 4 }, { blur: 1.2, smear: [6, 0] }, { blur: 2, smear: [4, 5] }, { blur: 3, noise: 7 }].entries()) {
      const f = shoot(plain(), { size, absent: true, decoy: true, seed: 100 + k, ...o }); const g = toGrey(f.data, f.width, f.height, 1);
      const r = track(g.data, g.w, g.h, null);
      assert.equal(r.corners, null, `seed ${100 + k}`); assert.equal(r.ready, false); assert.ok(r.found < 4); assert.ok(r.markers.every((m) => m.id === null));
      squares += r.markers.length; frames += 1;
      const scan = scanPage([f], [CRITTER]); assert.equal(scan.ok, false); assert.equal(scan.reason, 'no-page');
    }
  }
  assert.ok(squares <= 2 * frames, `${squares} squares seen on ${frames} tables with one look-alike each`);
});

// ---------- light and color ----------

test('uneven light, a shadow edge and a yellow lamp are divided out: blank paper comes out even', (t) => {
  const r = rasterSheet(CRITTER, WORK.s); const any = new Uint8Array(WORK.w * WORK.h);
  for (let i = 0; i < any.length; i += 1) any[i] = r.ink[i] ? 1 : 0;
  const clear = distTo(any, WORK.w, WORK.h); let said = '';
  for (const [name, light] of [['indoor lamp', {}], ['strong window light', { level: 0.9, grad: 0.6, shadow: 0.5, cast: [1, 0.8, 0.5] }], ['dim and blue', { level: 0.4, grad: 0.25, shadow: 0.45, cast: [0.8, 0.9, 1] }]]) {
    const shots = [0, 1, 2].map((k) => shoot(blank(), { fill: 0.85, tilt: 9 + k, rot: -4 + 3 * k, seed: 40 + k, light }));
    // what the camera saw: paper far from even
    const g = shots[0]; const pix = (X, Y) => { const [x, y] = g.at(X, Y); const i = 4 * (Math.round(y) * g.width + Math.round(x)); return [g.data[i], g.data[i + 1], g.data[i + 2]]; };
    let lo = 255; let hi = 0; for (let Y = 40; Y < 250; Y += 10) for (let X = 36; X < 190; X += 10) { const p = pix(X, Y); if (p[1] > 30) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); } }
    assert.ok(hi - lo > 25, `${name}: the photo itself is uneven (${lo}..${hi})`);
    const scan = scanPage(shots, [CRITTER], { keep: true }); assert.ok(scan.ok);
    assert.deepEqual([scan.sheet.w, scan.sheet.h], [WORK.w, WORK.h]);
    // the sheet in 20-pixel blocks of blank paper: every block near white, no tint
    const B = 20; let min = 255; let max = 0; let tint = 0; let blocks = 0;
    for (let by = 2; by < Math.floor(WORK.h / B) - 2; by += 1) {
      for (let bx = 2; bx < Math.floor(WORK.w / B) - 2; bx += 1) {
        const s = [0, 0, 0]; let n = 0;
        for (let y = by * B; y < (by + 1) * B; y += 1) for (let x = bx * B; x < (bx + 1) * B; x += 1) { const i = y * WORK.w + x; if (clear[i] < 5) continue; s[0] += scan.sheet.rgb[3 * i]; s[1] += scan.sheet.rgb[3 * i + 1]; s[2] += scan.sheet.rgb[3 * i + 2]; n += 1; }
        if (n < 150) continue;
        blocks += 1; min = Math.min(min, s[0] / n, s[1] / n, s[2] / n); max = Math.max(max, s[0] / n, s[1] / n, s[2] / n); tint = Math.max(tint, (Math.max(...s) - Math.min(...s)) / n);
      }
    }
    assert.ok(blocks > 400);
    assert.ok(min > 230 && max < 246, `${name}: blank paper runs ${min.toFixed(1)}..${max.toFixed(1)} where 240 is white`);
    assert.ok(tint < 6, `${name}: tint ${tint.toFixed(1)}`);
    assert.deepEqual(codes(scan), ['blank']); assert.equal(scan.stats.colored < 0.02, true);
    assert.ok(Object.values(scan.lookB.colors).every((c) => c === PAPER), 'and an uncolored animal is all paper');
    said += `${name}: photo ${lo}..${hi}, evened ${min.toFixed(1)}..${max.toFixed(1)}, tint ${tint.toFixed(1)}; `;
  }
  t.diagnostic(said);
});

test('flat colors come out close to what was colored, whatever the light', (t) => {
  const colors = { body: { c: '#e07b28', kind: 'marker' }, head: { c: '#f2d83b', kind: 'marker' }, tail: { c: '#8a56b8', kind: 'marker' }, 'leg-fn': { c: '#7b4a2b', kind: 'marker' }, 'leg-ff': { c: '#3568c9', kind: 'marker' }, 'leg-bf': { c: '#3f9a4c', kind: 'marker' }, 'leg-bn': { c: '#c9403a', kind: 'marker' } };
  const page = printPage(CRITTER, { seed: 7, over: 1, colors }); let worst = 0;
  for (const [name, light] of [['indoor lamp', {}], ['strong window light', { level: 0.9, grad: 0.6, shadow: 0.5, cast: [1, 0.8, 0.5] }], ['dim and blue', { level: 0.4, grad: 0.25, shadow: 0.45, cast: [0.8, 0.9, 1] }]]) {
    const scan = scanPage([0, 1, 2].map((k) => shoot(page, { fill: 0.85, tilt: 12 - k, rot: 6 - 4 * k, seed: 50 + k, light })), [CRITTER]);
    assert.ok(scan.ok); assert.deepEqual(codes(scan), []);
    for (const id of Object.keys(colors)) {
      const mean = partMean(scan.lookA, CRITTER, id); const main = rgbOf(scan.lookB.colors[id]); const off = Math.max(far(mean, page.truth[id]), far(main, page.truth[id]));
      worst = Math.max(worst, off);
      assert.ok(off < 16, `${name}, ${id}: read ${mean.map(Math.round)} and ${main} for ${page.truth[id].map(Math.round)}`);
    }
    assert.ok(scan.stats.colored > 0.95);
  }
  t.diagnostic(`flat colors: worst channel error ${worst.toFixed(1)} of 255 over 7 colors and 3 kinds of light`);
});

test('yellow crayon stays yellow, light pencil shows, a part left white stays paper', (t) => {
  const r = cleanScan(); const truth = plain().truth; assert.ok(r.ok); assert.deepEqual(codes(r), []);
  const head = rgbOf(r.lookB.colors.head); const tail = rgbOf(r.lookB.colors.tail);
  assert.ok(head[0] > 225 && head[1] > 200 && head[2] < 135 && head[0] - head[2] > 110, `the yellow head is ${r.lookB.colors.head}`);
  assert.ok(far(partMean(r.lookA, CRITTER, 'head'), truth.head) < 14);
  assert.notEqual(r.lookB.colors.tail, PAPER, 'faint pencil is not mistaken for blank paper');
  assert.ok(Math.max(...tail) - Math.min(...tail) < 16, `pencil grey stays grey: ${r.lookB.colors.tail}`);
  assert.ok(tail[1] < truth.tail[1] - 6 && tail[1] > truth.tail[1] - 45, `and is drawn a little darker than the ${Math.round(truth.tail[1])} the paper showed, so it reads on a screen: ${tail[1]}`);
  assert.equal(r.lookB.colors['leg-bn'], PAPER); assert.equal(r.lookA.pal[0], PAPER);
  for (const id of ['body', 'leg-fn', 'leg-ff', 'leg-bf']) assert.ok(far(partMean(r.lookA, CRITTER, id), truth[id]) < 14, `${id}: ${partMean(r.lookA, CRITTER, id).map(Math.round)} for ${truth[id].map(Math.round)}`);
  assert.ok(r.stats.colored > 0.75 && r.stats.colored < 0.95 && r.stats.glare === 0 && r.stats.paper > 100);
  t.diagnostic(`crayon and pencil: ${['body', 'head', 'tail', 'leg-fn', 'leg-ff', 'leg-bf'].map((id) => `${id} ${r.lookB.colors[id]} for ${truth[id].map(Math.round)}`).join('; ')}`);
});

test('the looks: A keeps the kid\'s coloring in at most 15 colors, B is one color a part', () => {
  const r = cleanScan(); const m = partMasks(CRITTER); const n = m.w * m.h;
  for (const look of [r.lookA, r.lookB]) {
    assert.deepEqual([look.w, look.h], [m.w, m.h]); assert.equal(look.px.length, n); assert.equal(look.ink, m.ink);
    assert.ok(look.pal.length >= 2 && look.pal.length <= 15); assert.ok(look.pal.every((c) => /^#[0-9a-f]{6}$/.test(c)));
    for (let i = 0; i < n; i += 1) { if ((look.px[i] !== 0) !== (m.owner[i] !== 0)) assert.fail('a look fills the animal, the whole animal and nothing but the animal'); if (look.px[i] > look.pal.length) assert.fail('a pixel points past the palette'); }
  }
  assert.ok(r.lookA.pal.length > r.lookB.pal.length, 'A has the crayon\'s texture'); assert.equal(new Set(r.lookA.pal).size, r.lookA.pal.length);
  for (const [k, p] of CRITTER.parts.entries()) {
    const want = r.lookB.pal.indexOf(r.lookB.colors[p.id]) + 1; assert.ok(want > 0);
    for (let i = 0; i < n; i += 1) if (m.owner[i] === k + 1 && r.lookB.px[i] !== want) assert.fail(`${p.id} is not one flat color in look B`);
  }
  const used = new Set(r.lookA.px); assert.equal(used.size - 1, r.lookA.pal.length, 'every color of the palette is used');
});

test('a shiny spot that moves between frames drops out; one that stays is reported', (t) => {
  const clean = cleanScan();
  const spot = (k) => ({ x: 70 + 28 * k, y: 100 + 14 * k, r: 8 });
  const one = lookDiff(clean.lookA, scanPage([steady(0, { glare: spot(1) })], [CRITTER]).lookA);
  assert.ok(one.worst > 60 && one.big > 0.02, `a single frame with glare is spoiled (worst ${one.worst})`);
  const moving = scanPage([0, 1, 2, 3].map((k) => steady(k, { glare: spot(k) })), [CRITTER]);
  const d = lookDiff(clean.lookA, moving.lookA);
  assert.ok(d.mean < 4 && d.big < 0.01, `four frames: mean ${d.mean.toFixed(1)}, ${(d.big * 100).toFixed(1)}% of pixels off by more than 30`);
  assert.deepEqual(codes(moving), []); assert.ok(moving.stats.glare < 0.01);
  for (const id of ['body', 'head', 'leg-ff']) assert.ok(far(partMean(moving.lookA, CRITTER, id), plain().truth[id]) < 14, id);
  const stuck = scanPage([0, 1, 2, 3].map((k) => steady(k, { glare: { x: 100, y: 120, r: 14, a: 2 } })), [CRITTER]);
  assert.ok(stuck.ok); assert.ok(stuck.stats.glare > 0.03); assert.ok(codes(stuck).includes('glare'));
  t.diagnostic(`glare: one frame worst ${one.worst}, ${(one.big * 100).toFixed(1)}% spoiled; four frames mean ${d.mean.toFixed(1)}, worst ${d.worst}, ${(d.big * 100).toFixed(2)}% spoiled`);
});

test('coloring outside the lines does not leak in, and the black lines do not grey the colors', (t) => {
  // the whole background scribbled blue right up to the outlines, the animal left white
  for (const back of ['#3568c9', { c: '#3568c9', kind: 'marker' }]) {
    const page = printPage(CRITTER, { seed: 3, back });
    const r = scanPage([0, 1].map((k) => shoot(page, { fill: 0.8, tilt: 14 - 4 * k, rot: -7 + 9 * k, seed: 60 + k })), [CRITTER]);
    assert.ok(r.ok);
    assert.ok(r.stats.colored < 0.01, `${(r.stats.colored * 100).toFixed(1)}% of the white animal picked up the background`);
    assert.ok(Object.values(r.lookB.colors).every((c) => c === PAPER)); assert.ok(codes(r).includes('blank'));
  }
  // a flat yellow head with its black outline, eye and smile, and a blue body touching it
  const neat = printPage(CRITTER, { seed: 4, over: 0, colors: { head: { c: '#f2d83b', kind: 'marker' }, body: { c: '#3568c9', kind: 'marker' } } });
  const r = scanPage([0, 1].map((k) => shoot(neat, { fill: 0.8, tilt: 11 + 2 * k, rot: 5 - 6 * k, seed: 64 + k })), [CRITTER]);
  const m = partMasks(CRITTER); const cols = r.lookA.pal.map((c) => (c === PAPER ? [255, 255, 255] : rgbOf(c)));
  const head = CRITTER.parts.findIndex((p) => p.id === 'head') + 1; const body = CRITTER.parts.findIndex((p) => p.id === 'body') + 1;
  let n = 0; let off = 0; let bodies = 0; let bodyOff = 0; let other = 0;
  for (let i = 0; i < m.owner.length; i += 1) {
    if (!m.owner[i]) { if (r.lookA.px[i] || r.lookB.px[i]) assert.fail('color outside the animal'); continue; }
    const c = cols[r.lookA.px[i] - 1];
    if (m.owner[i] === head) { n += 1; if (far(c, neat.truth.head) > 40) off += 1; } else if (m.owner[i] === body) { bodies += 1; if (far(c, neat.truth.body) > 40) bodyOff += 1; } else if (r.lookA.pal[r.lookA.px[i] - 1] !== PAPER) other += 1;
  }
  assert.ok(off / n < 0.005, `${off} of ${n} head pixels are not the head's yellow: greyed by its lines or tinted by the body`);
  assert.ok(bodyOff / bodies < 0.005, `${bodyOff} of ${bodies} body pixels are not the body's blue`);
  assert.equal(other, 0, 'the white legs and tail picked up nothing');
  assert.ok(far(rgbOf(r.lookB.colors.head), neat.truth.head) < 10 && far(rgbOf(r.lookB.colors.body), neat.truth.body) < 10);
  // colored far over the lines: what strayed onto the background is gone, what strayed onto a neighbor is really there
  const wild = printPage(CRITTER, { seed: 4, over: 2.5, colors: { head: { c: '#f2d83b', kind: 'marker' }, body: { c: '#3568c9', kind: 'marker' } } });
  const w = scanPage([0, 1].map((k) => shoot(wild, { fill: 0.8, tilt: 11 + 2 * k, rot: 5 - 6 * k, seed: 66 + k })), [CRITTER]);
  for (let i = 0; i < m.owner.length; i += 1) if (!m.owner[i] && (w.lookA.px[i] || w.lookB.px[i])) assert.fail('color outside the animal');
  for (const id of ['head', 'body', 'tail', 'leg-bn', 'leg-fn']) assert.ok(far(partMean(w.lookA, CRITTER, id), wild.truth[id]) < 14, `${id}: ${partMean(w.lookA, CRITTER, id).map(Math.round)} for ${wild.truth[id].map(Math.round)}`);
  t.diagnostic(`lines: ${off} of ${n} head pixels and ${bodyOff} of ${bodies} body pixels more than 40 from their flat color`);
});

test('overlapping parts: a part is read only where it shows, and what a part in front hides leaves no trace in the look', (t) => {
  const r = cleanScan(); const m = partMasks(CRITTER); const n = m.w * m.h; const truth = plain().truth;
  const cols = r.lookA.pal.map((c) => (c === PAPER ? [255, 255, 255] : rgbOf(c))); const at = (id) => CRITTER.parts.findIndex((p) => p.id === id);
  // the blue far front leg and the green far back leg run up under the orange body
  for (const id of ['leg-ff', 'leg-bf']) {
    const leg = m.parts[at(id)]; const body = m.parts[at('body')]; let hidden = 0; let wrong = 0; let edge = 0;
    for (let i = 0; i < n; i += 1) {
      if (m.owner[i] !== at('body') + 1) continue;
      if (leg.ink[i] && !body.ink[i]) { edge += 1; assert.equal(r.lookA.ink[i], 0, `${id}: its hidden outline is drawn on the body`); assert.equal(r.lookB.ink[i], 0); }
      if (!leg.fill[i] || m.ink[i]) continue;
      hidden += 1; const c = cols[r.lookA.px[i] - 1];
      if (far(c, truth[id]) < far(c, truth.body)) wrong += 1;
      assert.equal(r.lookB.px[i], r.lookB.pal.indexOf(r.lookB.colors.body) + 1, 'look B is the body\'s one color there');
    }
    assert.ok(hidden > 25 && edge > 10, `${id}: ${hidden} pixels and ${edge} of its outline are under the body`);
    assert.ok(wrong / hidden < 0.05, `${id}: ${wrong} of the ${hidden} body pixels over it took the leg's color`);
    t.diagnostic(`${id}: ${hidden} body pixels lie over it, ${wrong} nearer the leg's color than the body's; ${edge} pixels of its outline hidden`);
  }
});

test('a solid black shape on a part does not grey the part: the color under and round it is the part\'s own', (t) => {
  const spot = { ...CRITTER, id: 'spotted-critter', n: 9, fills: [{ d: oval(104, 122, 7, 5), on: 'body' }, { d: 'M 150 78 L 158 70 L 166 78 Z', on: 'head' }] };
  const colors = { body: { c: '#e07b28', kind: 'marker' }, head: { c: '#f2d83b', kind: 'marker' } };
  const page = printPage(spot, { seed: 4, over: 0, colors });
  const r = scanPage([0, 1].map((k) => shoot(page, { fill: 0.8, tilt: 11 + 2 * k, rot: 5 - 6 * k, seed: 64 + k })), [CRITTER, spot]);
  assert.ok(r.ok); assert.equal(r.page, 'spotted-critter'); assert.deepEqual(codes(r), []);
  const m = partMasks(spot); const cols = r.lookA.pal.map((c) => (c === PAPER ? [255, 255, 255] : rgbOf(c)));
  for (const id of ['body', 'head']) {
    const k = spot.parts.findIndex((p) => p.id === id); const P = m.parts[k]; let under = 0; let off = 0; let all = 0; let allOff = 0;
    for (let i = 0; i < m.owner.length; i += 1) {
      if (m.owner[i] !== k + 1) continue;
      const bad = far(cols[r.lookA.px[i] - 1], page.truth[id]) > 40; all += 1; if (bad) allOff += 1;
      if (P.ink[i] && m.ink[i]) { under += 1; if (bad) off += 1; }
    }
    assert.ok(under > 40, `${id}: ${under} pixels under its outline and its black shape`);
    assert.ok(off === 0 && allOff / all < 0.005, `${id}: ${off} of ${under} pixels under the ink and ${allOff} of ${all} in all are not its color`);
    assert.ok(far(rgbOf(r.lookB.colors[id]), page.truth[id]) < 10, `${id}: ${r.lookB.colors[id]} for ${page.truth[id].map(Math.round)}`);
    t.diagnostic(`${id}: ${under} pixels under ink, ${off} off; ${allOff} of ${all} pixels more than 40 from its color`);
  }
});

test('a background colored in all over, even in grey pencil, does not shift the animal\'s colors', (t) => {
  let worst = 0;
  for (const back of ['#3568c9', '#f2d83b', { c: '#8f8f8f', cover: 0.5, kind: 'pencil' }]) {
    const page = printPage(CRITTER, { ...PLAN, back });
    const r = scanPage([0, 1].map((k) => shoot(page, { fill: 0.85, tilt: 10 + 3 * k, rot: 3 - 6 * k, seed: 70 + k })), [CRITTER]);
    assert.ok(r.ok);
    for (const id of ['body', 'head', 'leg-fn', 'leg-ff', 'leg-bf']) {
      const off = far(partMean(r.lookA, CRITTER, id), page.truth[id]); worst = Math.max(worst, off);
      assert.ok(off < 14, `${JSON.stringify(back)}, ${id}: ${partMean(r.lookA, CRITTER, id).map(Math.round)} for ${page.truth[id].map(Math.round)}`);
    }
  }
  t.diagnostic(`colored-in backgrounds: worst channel error ${worst.toFixed(1)}`);
});

test('a dark room is noticed', () => {
  const r = scanPage([0, 1].map((k) => shoot(plain(), { fill: 0.85, tilt: 9, rot: 2 + k, seed: 80 + k, light: { level: 0.05 } })), [CRITTER]);
  assert.ok(r.ok); assert.ok(codes(r).includes('dark')); assert.ok(r.stats.paper < 70);
  for (const id of ['body', 'head', 'leg-ff']) assert.ok(far(partMean(r.lookA, CRITTER, id), plain().truth[id]) < 45, `${id} is washed out a little, but still its color`);
  assert.ok(!codes(cleanScan()).includes('dark') && cleanScan().stats.paper > 120);
  for (const key of Object.keys(WARNINGS)) assert.ok(WARNINGS[key].length > 10);
});

test('paper so bright it is off the top of the scale is still paper, not a dark room', () => {
  const r = scanPage([0, 1].map((k) => shoot(plain(), { fill: 0.85, tilt: 9, rot: 2 + k, seed: 84 + k, light: { level: 1.3, grad: 0, shadow: 0, cast: [1, 1, 1] } })), [CRITTER]);
  assert.ok(r.ok); assert.deepEqual(codes(r), []); assert.ok(r.stats.paper > 245, `paper ${r.stats.paper}`);
  for (const id of ['body', 'leg-fn', 'leg-bf']) assert.notEqual(r.lookB.colors[id], PAPER, `${id} keeps its color`);
  assert.equal(r.lookB.colors['leg-bn'], PAPER, 'and the part left white stays paper');
});

// ---------- the boxes ----------

test('the name box becomes a small 1-bit picture and the snack box a small sprite', () => {
  const r = cleanScan();
  assert.deepEqual([r.name.w, r.name.h, r.name.bits.length, r.name.blank], [96, 24, 288, false]);
  const cols = new Uint8Array(96); let on = 0;
  for (let j = 0; j < 96 * 24; j += 1) if (r.name.bits[j >> 3] & (128 >> (j & 7))) { on += 1; cols[j % 96] = 1; }
  assert.ok(on > 60 && on < 700, `${on} pixels of writing`); assert.ok(sum(cols) > 60, 'the scrawl runs most of the width'); assert.ok(!cols[0] && !cols[95], 'the box\'s own border is not writing');
  assert.deepEqual([r.snack.w, r.snack.h, r.snack.px.length], [32, 32, 1024]);
  const drawn = r.snack.px.filter(Boolean).length; assert.ok(drawn > 150 && drawn < 700, `${drawn} snack pixels`);
  const [red] = rgbOf(r.snack.pal[0]); assert.ok(red > 170 && rgbOf(r.snack.pal[0])[1] < 120, `mostly the red apple: ${r.snack.pal[0]}`);
  assert.ok(r.snack.pal.some((c) => { const [a, b, d] = rgbOf(c); return b > a && b > d; }), 'with its green leaf');
  assert.ok(!r.snack.px[0] && !r.snack.px[1023], 'paper is left empty');
  const none = scanPage([shoot(blank(), { fill: 0.85, tilt: 7, rot: -3, seed: 90 })], [CRITTER]);
  assert.equal(none.name.blank, true); assert.equal(sum(none.name.bits), 0); assert.equal(none.snack, null);
  assert.equal(none.packed.tag, null); assert.equal(none.packed.snack, null);
});

// ---------- the answer, packed ----------

test('a scan packs to a few kilobytes and unpacks to the same picture, which the template cuts into parts again', (t) => {
  const r = cleanScan(); const doc = JSON.parse(JSON.stringify(r.packed));
  assert.equal(r.bytes, JSON.stringify(r.packed).length); assert.ok(r.bytes < 8000, `${r.bytes} bytes`);
  assert.deepEqual(Object.keys(doc), ['v', 'w', 'h', 'pal', 'px', 'tag', 'snack']); assert.equal(doc.pal.length, 6 * r.lookA.pal.length);
  const back = unpack(doc);
  assert.deepEqual([back.w, back.h], [r.lookA.w, r.lookA.h]); assert.deepEqual(back.pal, r.lookA.pal); assert.deepEqual(back.px, r.lookA.px);
  assert.deepEqual(back.name.bits, r.name.bits); assert.deepEqual([back.name.w, back.name.h], [96, 24]);
  assert.deepEqual(back.snack.px, r.snack.px); assert.deepEqual(back.snack.pal, r.snack.pal);
  // on load: the stored picture plus the template's masks give each part's own pixels back
  const m = partMasks(CRITTER); const cols = back.pal.map(rgbOf); const head = m.parts.find((p) => p.id === 'head'); const k = m.parts.indexOf(head) + 1; let yellow = 0; let all = 0;
  for (let i = 0; i < back.px.length; i += 1) if (m.owner[i] === k) { all += 1; const c = cols[back.px[i] - 1]; if (c[0] > 200 && c[1] > 170 && c[2] < 170) yellow += 1; }
  assert.ok(yellow / all > 0.95, 'the head\'s pixels are the yellow ones');
  t.diagnostic(`packed size: ${r.bytes} bytes as JSON (picture ${doc.px.length}, name tag ${doc.tag.length}, snack ${JSON.stringify(doc.snack).length}); ${r.lookA.pal.length} colors`);
});

test('the same frames give the same answer, and a scan leaves the frames alone', () => {
  const frames = cleanFrames().slice(0, 3); const before = frames.map((f) => sum(f.data));
  const a = scanPage(frames, [CRITTER]); const b = scanPage(frames, [CRITTER]);
  assert.deepEqual(a.packed, b.packed); assert.deepEqual(a.lookB.colors, b.lookB.colors); assert.deepEqual(a.frames, b.frames); assert.deepEqual(a.stats, b.stats);
  assert.deepEqual(frames.map((f) => sum(f.data)), before);
  const other = scanPage([shoot(blank(), { fill: 0.8, seed: 2 })], [CRITTER]);   // another page in between does not disturb it
  assert.ok(other.ok); assert.deepEqual(scanPage(frames, [CRITTER]).packed, a.packed);
});

test('four 1080p frames scan well under a second', (t) => {
  const frames = [0, 1, 2, 3].map((k) => shoot(plain(), { size: [1920, 1080], fill: 0.85, tilt: 12 + 2 * k, rot: 5 - 2 * k, seed: 20 + k, glare: { x: 60 + 30 * k, y: 115 + 8 * k, r: 7 } }));
  let best = null; const first = scanPage(frames, [CRITTER, PATCHES], { expect: 'test-critter' });
  for (let i = 0; i < 3; i += 1) { const r = scanPage(frames, [CRITTER, PATCHES], { expect: 'test-critter' }); if (!best || r.timings.total < best.timings.total) best = r; }
  assert.ok(best.ok); assert.deepEqual(codes(best), []);
  assert.deepEqual(Object.keys(best.timings).sort(), ['align', 'boxes', 'colors', 'find', 'flatten', 'light', 'middle', 'pack', 'prepare', 'reduce', 'total']);
  assert.ok(Object.entries(best.timings).filter(([k]) => k !== 'total').reduce((s, [, v]) => s + v, 0) <= best.timings.total + 1);
  assert.ok(first.timings.total < 2500, `the first scan, page maps included: ${first.timings.total} ms`);
  assert.ok(best.timings.total < 1000, `${best.timings.total} ms`);
  for (const [k, shot] of frames.entries()) assert.ok(worstOff(best.frames[k], shot) < 0.6);
  t.diagnostic(`four 1920 x 1080 frames: ${best.timings.total} ms (first call ${first.timings.total} ms); steps ${JSON.stringify(best.timings)}; ${best.bytes} bytes packed`);
});

// ---------- the color test sheet ----------

test('the color test sheet reads each box back as numbers', (t) => {
  const patches = { 'marker-red': { c: '#c9403a', kind: 'marker' }, 'marker-blue': { c: '#3568c9', kind: 'marker' }, 'marker-black': { c: '#222222', kind: 'marker' }, 'crayon-hard-orange': '#e07b28', 'crayon-hard-yellow': '#f2d83b', 'crayon-soft-green': { c: '#3f9a4c', cover: 0.6 }, 'pencil-hard-brown': { c: '#7b4a2b', kind: 'pencil' }, 'pencil-soft-yellow': { c: '#f2d83b', cover: 0.4, kind: 'pencil' }, 'pencil-soft-black': { c: '#555555', cover: 0.35, kind: 'pencil' } };
  const page = printPage(PATCHES, { seed: 9, patches });
  const r = scanPage([0, 1, 2].map((k) => shoot(page, { fill: 0.85, tilt: 10 - 2 * k, rot: -3 + 4 * k, seed: 95 + k })), [CRITTER, PATCHES]);
  assert.ok(r.ok); assert.equal(r.kind, 'patches'); assert.equal(r.page, 'patches'); assert.equal(r.n, 1000); assert.equal(r.patches.length, 42); assert.equal(r.lookA, undefined);
  let worst = 0;
  for (const p of r.patches) {
    const truth = page.patches[p.id]; const off = far(p.rgb, truth); worst = Math.max(worst, off);
    assert.ok(off < 12, `${p.id}: read ${p.rgb} for ${truth.map(Math.round)}`);
    assert.equal(p.paper, !patches[p.id], `${p.id}: ${patches[p.id] ? 'colored' : 'left white'} (light ${p.light}, tint ${p.tint})`);
    assert.deepEqual([p.medium, p.hue], [PATCHES.patches.find((q) => q.id === p.id).medium, PATCHES.patches.find((q) => q.id === p.id).hue]);
  }
  const by = (id) => r.patches.find((p) => p.id === id);
  assert.ok(by('pencil-hard-brown').rough > by('paper-red').rough && r.patches.every((p) => p.rough >= 0 && p.rough < 0.1), 'how uneven a box is, as a share of white');
  assert.ok(by('pencil-soft-yellow').tint > 0.1 && by('pencil-soft-yellow').light > 0.85, 'soft yellow pencil: pale, but plainly a color');
  t.diagnostic(`patches: worst channel error ${worst.toFixed(1)}; soft yellow pencil ${by('pencil-soft-yellow').rgb}, soft black pencil ${by('pencil-soft-black').rgb} (light ${by('pencil-soft-black').light})`);
});

// ---------- the real pages ----------

test('every page in js/craftpages.js scans: found, lined up, colors on the right parts', async (t) => {
  if (!existsSync(new URL('../js/craftpages.js', import.meta.url))) { t.skip('js/craftpages.js is not here yet'); return; }
  const PAGES = (await import('../js/craftpages.js')).PAGES.filter((p) => !p.fine);   // the ocean's fine pages: finescan.test.js
  const crayons = ['#e07b28', '#3568c9', '#3f9a4c', '#c9403a', '#8a56b8', '#f2d83b', '#7b4a2b'];
  for (const p of PAGES) {
    const colors = {}; p.parts.forEach((q, k) => { colors[q.id] = k % 2 ? { c: crayons[k % 7], kind: 'marker' } : crayons[k % 7]; });
    const page = printPage(p, { seed: 6, over: 1, colors, name: true, snack: true });
    const shots = [0, 1, 2, 3].map((k) => shoot(page, { fill: 0.85, tilt: 13 - 2 * k, rot: -6 + 4 * k, tiltDir: 70 * k, seed: 100 + k, glare: { x: 70 + 25 * k, y: 100 + 20 * k, r: 7 } }));
    const r = scanPage(shots, [...PAGES, PATCHES], { expect: p.id });
    assert.ok(r.ok, `${p.id}: ${r.reason}`); assert.equal(r.page, p.id); assert.equal(r.n, p.n); assert.equal(r.markers, 5); assert.deepEqual(codes(r), [], p.id);
    const off = Math.max(...shots.map((s, k) => worstOff(r.frames[k], s)));
    assert.ok(off < ONE_PERCENT / 2, `${p.id}: lines ${off.toFixed(2)} mm off`);
    // a page with more parts than the fourteen inks used here carries them all, which leaves the palette of
    // fifteen no room to spare: two inks of one hue (the yellow crayon and the yellow marker) may share a color
    const close = p.parts.length > 14 ? 24 : 20;
    let worst = 0; let checked = 0;
    for (const q of p.parts) {
      const truth = page.truth[q.id]; if (!truth.every(Number.isFinite)) continue;   // a part too hidden to measure
      const d = far(partMean(r.lookA, p, q.id), truth); worst = Math.max(worst, d); checked += 1;
      assert.ok(d < close, `${p.id}, ${q.id}: ${partMean(r.lookA, p, q.id).map(Math.round)} for ${truth.map(Math.round)}`);
      assert.notEqual(r.lookB.colors[q.id], PAPER, `${p.id}, ${q.id} was colored`);
    }
    // a home is the richer page: more parts, so more bytes, and it has no snack box
    assert.ok(checked >= Math.min(4, p.parts.length)); assert.ok(r.bytes < (p.kind === 'home' ? 15000 : 8000), `${r.bytes} bytes`);
    assert.equal(r.name.blank, false); assert.equal(Boolean(r.snack), p.kind === 'animal');
    assert.deepEqual(unpack(JSON.parse(JSON.stringify(r.packed))).px, r.lookA.px);
    t.diagnostic(`${p.id}: lines ${off.toFixed(2)} mm, worst color error ${worst.toFixed(1)} over ${checked} parts, ${r.lookA.pal.length} colors, ${r.bytes} bytes, ${r.timings.total} ms`);
  }
});

test('a small part keeps its own color beside bigger parts in colors near it', async (t) => {
  if (!existsSync(new URL('../js/craftpages.js', import.meta.url))) { t.skip('js/craftpages.js is not here yet'); return; }
  const { PAGES } = await import('../js/craftpages.js');
  const p = PAGES.find((q) => q.parts.length > 20); if (!p) { t.skip('no page with many parts'); return; }
  // twelve inks, a crayon and a marker of one hue among them: the marker's parts are small beside the crayon's
  const crayons = ['#e07b28', '#3568c9', '#3f9a4c', '#c9403a', '#8a56b8', '#f2d83b', '#7b4a2b'];
  const colors = {}; p.parts.forEach((q, k) => { const i = k % 12; colors[q.id] = i < 7 ? crayons[i] : { c: crayons[i - 7], kind: 'marker' }; });
  const page = printPage(p, { seed: 6, over: 1, colors, name: true, snack: true });
  const shots = [0, 1, 2, 3].map((k) => shoot(page, { fill: 0.85, tilt: 13 - 2 * k, rot: -6 + 4 * k, tiltDir: 70 * k, seed: 100 + k, glare: { x: 70 + 25 * k, y: 100 + 20 * k, r: 7 } }));
  const r = scanPage(shots, [...PAGES, PATCHES], { expect: p.id });
  assert.ok(r.ok, r.reason); let worst = 0;
  for (const q of p.parts) {
    const truth = page.truth[q.id]; if (!truth.every(Number.isFinite)) continue;
    const d = far(partMean(r.lookA, p, q.id), truth); worst = Math.max(worst, d);
    assert.ok(d < 20, `${p.id}, ${q.id}: ${partMean(r.lookA, p, q.id).map(Math.round)} for ${truth.map(Math.round)}`);
  }
  t.diagnostic(`${p.id} in twelve inks: worst color error ${worst.toFixed(1)}`);
});
