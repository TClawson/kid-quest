// Showing a scanned Craft House animal in crisp pixels, shared by the parents' camera test
// (crafttest.js), the kids' come-alive camera (craftlens.js) and the page rack (craftrack.js):
// - pixelCanvas: a picture at a whole number of device pixels a pixel;
// - signRgba: a handwritten name tag as a little wooden sign;
// - moveSet: a puppet's frames (craftrig.js puppetFrames) both ways, with how high each walk
//   frame lifts and how far it travels;
// - playStrip: THE loop that plays those frames on a strip of grass: an animal goes back and forth
//   in its own way, stopping now and then to blink; one that does not travel stays in the middle,
//   blinks, and turns round now and then; a home just stands. It can start with the reveal: the
//   flattened page shrinks toward the middle and turns, pixel by pixel, into the animal.
// Every canvas is drawn at whole device pixels, its scaling done here, never smoothed by the
// browser. DOM only inside functions (craftrack.js is also loaded by the unit tests).

import { walks, STRIDE, mirror, PAD } from './craftrig.js';

/**
 * A canvas showing RGBA pixels (w x h) at a whole number of device pixels each, as large as
 * fits `room` CSS pixels across (at most `most` device pixels a pixel), on `back` or clear.
 * The scaling is done here, pixel by pixel, so no browser smoothing can blur it.
 */
export function pixelCanvas(rgba, w, h, room, most = 12, back = null) {
  const dpr = window.devicePixelRatio || 1;
  const k = Math.max(1, Math.min(most, Math.floor((room * dpr) / w)));
  const cv = document.createElement('canvas'); cv.width = w * k; cv.height = h * k;
  cv.style.width = `${(w * k) / dpr}px`; cv.style.height = `${(h * k) / dpr}px`;
  const img = new ImageData(w * k, h * k); const o = img.data; const bg = back ? [parseInt(back.slice(1, 3), 16), parseInt(back.slice(3, 5), 16), parseInt(back.slice(5, 7), 16)] : null;
  for (let y = 0; y < h * k; y += 1) {
    const sy = Math.floor(y / k);
    for (let x = 0; x < w * k; x += 1) {
      const s = 4 * (sy * w + Math.floor(x / k)); const d = 4 * (y * w * k + x);
      if (rgba[s + 3]) { o[d] = rgba[s]; o[d + 1] = rgba[s + 1]; o[d + 2] = rgba[s + 2]; o[d + 3] = 255; } else if (bg) { o[d] = bg[0]; o[d + 1] = bg[1]; o[d + 2] = bg[2]; o[d + 3] = 255; }
    }
  }
  cv.getContext('2d').putImageData(img, 0, 0);
  return cv;
}

const INK = [27, 20, 48];

/** A 1-bit name picture ({ w, h, bits }, 8 pixels a byte) as RGBA: ink on paper. */
export function nameRgba(name, ink = INK, paper = [246, 239, 224]) {
  const { w, h, bits } = name; const rgba = new Uint8ClampedArray(w * h * 4);
  for (let j = 0; j < w * h; j += 1) { const c = bits[j >> 3] & (128 >> (j & 7)) ? ink : paper; rgba[4 * j] = c[0]; rgba[4 * j + 1] = c[1]; rgba[4 * j + 2] = c[2]; rgba[4 * j + 3] = 255; }
  return rgba;
}

/** The name tag on a little wooden sign: the board with a dark edge, and a post under it. Returns { rgba, w, h }. */
export function signRgba(name) {
  const board = [233, 201, 149]; const edge = [122, 76, 38]; const post = [139, 90, 43];
  const w = name.w + 6; const bh = name.h + 6; const h = bh + 8; const rgba = new Uint8ClampedArray(w * h * 4);
  const put = (x, y, c) => { const i = 4 * (y * w + x); rgba[i] = c[0]; rgba[i + 1] = c[1]; rgba[i + 2] = c[2]; rgba[i + 3] = 255; };
  for (let y = 0; y < bh; y += 1) for (let x = 0; x < w; x += 1) put(x, y, x < 2 || y < 2 || x >= w - 2 || y >= bh - 2 ? edge : board);
  for (let y = 0; y < name.h; y += 1) for (let x = 0; x < name.w; x += 1) { const j = y * name.w + x; if (name.bits[j >> 3] & (128 >> (j & 7))) put(x + 3, y + 3, INK); }
  const px = (w >> 1) - 2;
  for (let y = bh; y < h; y += 1) for (let x = px; x < px + 4; x += 1) put(x, y, x === px || x === px + 3 ? edge : post);
  return { rgba, w, h };
}

/**
 * A puppet's frames (craftrig.js puppetFrames(look, t)) facing both ways: { right, left, home },
 * each side { walk, stand, blink, lift, step }. lift: how many sprite pixels each walk frame is
 * drawn higher (none when the puppet gives none); step: how far the animal travels during each
 * walk frame (the puppet's own, else STRIDE for an animal that walks and 0 for one that does not).
 */
export function moveSet(f, t) {
  const n = f.walk.length;
  const whole = (list) => Array.isArray(list) && list.length === n && list.every((v) => Number.isInteger(v));
  const step = whole(f.step) ? f.step.map((v) => Math.max(0, v)) : f.walk.map(() => (walks(t) ? STRIDE : 0));
  const lift = whole(f.lift) ? f.lift.map((v) => Math.max(0, v)) : f.walk.map(() => 0);
  const side = (m) => ({ walk: f.walk.map(m), stand: m(f.stand), blink: m(f.blink), lift, step });
  return { right: side((x) => x), left: side(mirror), home: t.kind === 'home' };
}

const GRASS = ['#3c8d2f', '#4fa83a', '#69c04a', '#2f6f27'];
const SKY = '#d7f0ff';
/** The loop's beat: 8 frames a second. */
export const STEP_MS = 125;
const REST = 10;          // beats it stands at the end of the strip before turning
const BREATH = 6;         // beats a stop to blink lasts
const BLINK_EVERY = 24;   // beats between blinks (3 seconds)
const TURN_EVERY = 64;    // an animal that stays put turns round this often
const INTRO = 13;         // the reveal's beats: 8 shrinking, 5 turning into the animal
const SHRINK = 8;

/**
 * Plays a puppet on a strip of grass in `box` (filled with one canvas), a beat every STEP_MS,
 * until the canvas leaves the page or stop() is called. pick() gives the moveSet to draw with
 * (so a look can change while it plays). o: {
 *   span: the strip's width in animal widths, for the scale (2),
 *   most: the most device pixels a sprite pixel (6), maxH: the strip's most CSS height (none),
 *   min: the least canvas width in device pixels (200), room: the CSS width to fill (the box's),
 *   mid: start in the middle, stay: stand where it is (blinking, turning round now and then),
 *   intro: { sheet: { w, h, data } the flattened page, q pixels across for each sprite pixel (1),
 *     at: [x, y] where the sprite's top-left pixel is on it, in sprite pixels }: play the reveal
 *     first (a tap on the strip skips it),
 * }
 * Returns the player: { canvas, steps (walk frames played), intro (true while the reveal plays),
 * skip(), stop() }.
 */
export function playStrip(box, pick, o = {}) {
  const first = pick(); const f0 = first.right.stand;
  const dpr = window.devicePixelRatio || 1;
  const sky = 6 + Math.max(0, ...first.right.lift); const ground = 12; const rows = f0.h + sky + ground;
  const room = Math.max(o.min ?? 200, Math.floor((o.room || box.clientWidth || 320) * dpr));
  let k = Math.max(1, Math.min(o.most || 6, Math.floor(room / (f0.w * (o.span || 2)))));
  if (o.maxH) k = Math.max(1, Math.min(k, Math.floor((o.maxH * dpr) / rows)));
  const cols = Math.max(f0.w, Math.floor(room / k)); const W = cols * k; const H = rows * k;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.className = 'cr-strip';
  cv.style.width = `${W / dpr}px`; cv.style.height = `${H / dpr}px`;
  box.replaceChildren(cv);
  // the feet stand on the grass: the lowest drawn row of the standing frame
  let feet = f0.h - 1; outer: for (let y = f0.h - 1; y >= 0; y -= 1) for (let x = 0; x < f0.w; x += 1) if (f0.data[4 * (y * f0.w + x) + 3]) { feet = y; break outer; }
  const tiles = new Map();
  const tile = (f) => {   // a frame as a small canvas, drawn scaled with no smoothing
    if (!tiles.has(f)) { const c = document.createElement('canvas'); c.width = f.w; c.height = f.h; c.getContext('2d').putImageData(new ImageData(f.data, f.w, f.h), 0, 0); tiles.set(f, c); }
    return tiles.get(f);
  };
  const top = sky + feet + 1;   // the grass's first row, in sprite pixels
  const grass = document.createElement('canvas'); grass.width = cols; grass.height = rows;
  const gx = grass.getContext('2d');
  for (let x = 0; x < cols; x += 1) {
    const tuft = (x * 7 + (x >> 2) * 3) % 11 === 0 ? 2 : (x * 5) % 7 === 0 ? 1 : 0;
    for (let y = top - tuft; y < rows; y += 1) { gx.fillStyle = y <= top ? GRASS[2] : (y - top + x) % 9 === 0 ? GRASS[3] : y < top + 3 ? GRASS[1] : GRASS[0]; gx.fillRect(x, y, 1, 1); }
  }
  const end = cols - f0.w;   // the furthest left edge the animal stands at
  const travels = !first.home && !o.stay && first.right.step.some((v) => v > 0);
  const P = { canvas: cv, steps: 0, intro: Boolean(o.intro), timer: 0, x: travels && !o.mid ? 0 : Math.max(0, end >> 1), dir: 1, i: 0, beat: 0, pause: 0, turn: false, blink: false, n: 0 };

  // the reveal: the page shrinks in whole device pixels onto where the animal stands, then turns into it pixel by pixel
  const intro = o.intro ? (() => {
    const { sheet, at } = o.intro; const q = o.intro.q || 1;
    const pw = sheet.w / q; const ph = sheet.h / q;   // the page's size in sprite pixels
    const page = document.createElement('canvas'); page.width = sheet.w; page.height = sheet.h;
    page.getContext('2d').putImageData(new ImageData(sheet.data, sheet.w, sheet.h), 0, 0);
    const zoom = Array.from({ length: SHRINK }, (_, i) => Math.max(k, Math.round(k * (1 + (1.5 * (SHRINK - 1 - i)) / (SHRINK - 1)))));
    const mix = document.createElement('canvas'); mix.width = f0.w; mix.height = f0.h;
    const order = new Float32Array(f0.w * f0.h); for (let q = 0; q < order.length; q += 1) order[q] = (((q + 1) * 2654435761) >>> 0) / 4294967296;
    const at0 = [at[0] - PAD, at[1] - PAD];   // the page pixel under the frame's top-left pixel
    return (cx, n) => {
      const X = P.x * k; const Y = sky * k;
      if (n < SHRINK) {   // the page, centred on the animal's middle
        const s = zoom[n]; const c = [f0.w / 2, f0.h / 2];
        cx.drawImage(page, 0, 0, sheet.w, sheet.h, Math.round(X + c[0] * k - (c[0] + at0[0]) * s), Math.round(Y + c[1] * k - (c[1] + at0[1]) * s), pw * s, ph * s);
        return;
      }
      const part = (n - SHRINK + 1) / (INTRO - SHRINK + 1);   // how much is the animal already
      const img = new ImageData(f0.w, f0.h); const d = img.data; const end0 = f0.data;
      for (let y = 0, q = 0; y < f0.h; y += 1) {
        for (let x = 0; x < f0.w; x += 1, q += 1) {
          const i = 4 * q;
          if (order[q] < part) { if (end0[i + 3]) { d[i] = end0[i]; d[i + 1] = end0[i + 1]; d[i + 2] = end0[i + 2]; d[i + 3] = 255; } continue; }
          const u = x + at0[0]; const v = y + at0[1];
          if (u < 0 || v < 0 || u >= pw || v >= ph) continue;
          const j = 4 * ((v * q + (q >> 1)) * sheet.w + u * q + (q >> 1)); d[i] = sheet.data[j]; d[i + 1] = sheet.data[j + 1]; d[i + 2] = sheet.data[j + 2]; d[i + 3] = 255;
        }
      }
      mix.getContext('2d').putImageData(img, 0, 0);
      cx.drawImage(mix, 0, 0, f0.w, f0.h, X, Y, f0.w * k, f0.h * k);
    };
  })() : null;

  const draw = () => {
    const cx = cv.getContext('2d'); cx.imageSmoothingEnabled = false;
    cx.clearRect(0, 0, W, H); cx.fillStyle = SKY; cx.fillRect(0, 0, W, top * k);
    cx.drawImage(grass, 0, 0, cols, rows, 0, 0, cols * k, rows * k);
    if (P.intro && intro) { intro(cx, P.n); return; }
    const set = pick()[P.dir > 0 ? 'right' : 'left'];
    let f = set.stand; let lift = 0;
    if (P.blink) f = set.blink;
    else if (!first.home && !o.stay && !P.pause) { f = set.walk[P.i % set.walk.length]; lift = set.lift[P.i % set.walk.length] || 0; }
    cx.drawImage(tile(f), 0, 0, f.w, f.h, P.x * k, (sky - lift) * k, f.w * k, f.h * k);
  };
  const beat = () => {
    if (!cv.isConnected) { P.stop(); return; }
    if (P.intro) { P.n += 1; if (P.n >= INTRO) P.intro = false; draw(); return; }
    P.beat += 1; P.blink = false;
    if (first.home) { draw(); return; }
    if (!travels) {   // it stays put: its own frames in place, a blink, and now and then the other way
      P.i += 1;
      if (P.beat % BLINK_EVERY === BLINK_EVERY - 1) P.blink = true;
      if (P.beat % TURN_EVERY === TURN_EVERY - 1) P.dir = -P.dir;
    } else if (P.pause) {
      P.pause -= 1;
      if (P.pause === 3) P.blink = true;
      if (!P.pause && P.turn) { P.dir = -P.dir; P.turn = false; }
    } else {
      P.i += 1; P.steps += 1;
      P.x += P.dir * pick().right.step[P.i % first.right.step.length];
      if (P.x >= end || P.x <= 0) { P.x = Math.max(0, Math.min(end, P.x)); P.pause = REST; P.turn = true; } else if (P.steps % BLINK_EVERY === 0) P.pause = BREATH;
    }
    draw();
  };
  P.skip = () => { if (P.intro) { P.intro = false; draw(); } };
  P.stop = () => { clearInterval(P.timer); P.timer = 0; };
  if (o.intro) cv.addEventListener('click', P.skip);
  draw();
  P.timer = setInterval(beat, STEP_MS);
  return P;
}
