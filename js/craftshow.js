// Showing a scanned Craft House animal in crisp pixels, shared by the parents' camera test
// (crafttest.js), the kids' come-alive camera (craftlens.js) and the page rack (craftrack.js):
// - pixelCanvas: a picture at a whole number of device pixels a pixel;
// - signRgba: a handwritten name tag as a little wooden sign;
// - livePuppet: a look as a live puppet (craftlive.js makeLive) at the game's size, LIVE_LONG;
// - stripLayout: how a strip of grass is laid out for a puppet: its scale, size and the room
//   the animal has to move in;
// - playStrip: THE player that brings a puppet to life on a strip of grass: its brain
//   (craftlive.js LiveBrain) picks what to do, 12 poses a second, like the buddies (a fox
//   trots, sniffs and pounces; a frog hops and catches flies; an owl turns its head and
//   stretches a wing; all of them breathe, blink and look about), a tap gives it a poke, and a
//   home just stands. An ocean animal (moves: 'swim') swims there instead, up and down too, in
//   clear water over sand (craftswim.js SwimBrain). It can start with the reveal: the flattened page shrinks toward the
//   animal and turns, pixel by pixel, into it.
// Every canvas is drawn at whole device pixels, its scaling done here, never smoothed by the
// browser. DOM only inside functions (craftrack.js is also loaded by the unit tests).

import { makeLive, drawLive, fxPixels, RATE } from './craftlive.js';
import { brainOf, walks } from './craftswim.js';
import { SPRITE } from './craftpage.js';
import { LIVE_LONG } from './craftrules.js';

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

/** A look (pagescan.js lookA or lookB, or craftalive.js lookFor) of a page as a live puppet at the game's size. */
export const livePuppet = (look, t, long = LIVE_LONG) => makeLive(look, t, long);

const GRASS = ['#3c8d2f', '#4fa83a', '#69c04a', '#2f6f27'];
const BLUE = '#d7f0ff';
const WATER = ['#a9e2ea', '#92d6e4', '#7bc9dc', '#66bbd3', '#53acc9', '#429dbd'];   // from the light at the top down
const SAND = ['#e9d8a6', '#dcc48a', '#f4e8c4', '#c9ae74'];
const INTRO = 13;         // the reveal's poses: 8 shrinking, 5 turning into the animal
const SHRINK = 8;
// Room round the standing animal, in pixels of a puppet SPRITE long (craftlive.js measures moves
// the same way): over it for its highest leap with the nose up, or the hearts over its head; under
// its feet for a frog's back legs trailing as it takes off.
const SKY = 62;
const DEEP = 20;

/**
 * How a strip of grass is laid out for a live puppet L (makeLive), `room` device pixels across
 * at most. o: span (the strip's width in animal widths, 2), most (the most device pixels a
 * sprite pixel; 6 for a puppet SPRITE long, more for a smaller one), maxH (the most device
 * pixels high), min (the least width in device pixels, 200), mid (start in the middle), stay
 * (stand where it is: it still leaps and stretches, so it has the same sky). Returns { px
 * (device pixels a sprite pixel), cols, rows (the strip in sprite pixels), ground (its first
 * row of grass), start (where the animal's middle starts, in sprite pixels from the left), room
 * ([left, right]: how far its middle may go from start), sky (rows over the animal for its
 * jumps) }. For a swimmer ground is the first row under it as it hangs in the middle of the water, and
 * depth ([up, down]) how far it may go from there; one that walks on the sand stands on it.
 */
export function stripLayout(L, room, o = {}) {
  const sw = L.w - 2 * L.pad; const tall = L.anchor[1] - L.pad + 1;
  const sky = Math.round(SKY * L.k) + 2; const grass = Math.max(5, Math.round(DEEP * L.k) + 1);
  const rows = sky + tall + grass;
  const most = o.most || Math.round((6 * SPRITE) / L.long);
  const wide = Math.max(o.min ?? 200, Math.floor(room));
  let px = Math.max(1, Math.min(most, Math.floor(wide / Math.max(sw * (o.span || 2), sw + 2))));   // the animal and a pixel each side fit
  if (o.maxH) px = Math.max(1, Math.min(px, Math.floor(o.maxH / rows)));
  const cols = Math.max(sw + 2, Math.floor(wide / px));
  const half = Math.ceil(sw / 2) + 1; const lo = half; const hi = Math.max(lo, cols - half);
  const start = o.mid || o.stay ? cols >> 1 : lo; const at = { px, cols, rows, start, room: [lo - start, hi - start], sky };
  if (L.moves !== 'swim') return { ...at, ground: sky + tall };
  if (walks(L.geom)) { const sand = sandRows(rows); return { ...at, ground: rows - Math.max(1, sand - 3), depth: o.stay ? [0, 0] : [-1, 1] }; }
  const free = Math.round((rows - tall) / 2); const depth = o.stay ? 0 : Math.max(0, Math.round(free * 0.3));
  return { ...at, ground: free + tall, depth: [-depth, depth] };
}

/** How many rows of a swimmer's strip are sand. */
const sandRows = (rows) => Math.max(4, Math.round(rows * 0.1));
/** The water a swimmer's strip is painted with: lighter at the top with slanting light, sand with a few shells and pebbles at the bottom. */
function water(gx, cols, rows) {
  const deep = rows - sandRows(rows);
  for (let y = 0; y < rows; y += 1) for (let x = 0; x < cols; x += 1) {
    const dune = Math.round(1.4 * Math.sin(x / 9) + 0.8 * Math.sin(x / 4 + 1));
    if (y >= deep + dune) { const d = y - deep - dune; gx.fillStyle = d === 0 ? SAND[2] : (x * 13 + y * 29) % 31 === 0 ? SAND[3] : d < 3 ? SAND[0] : SAND[1]; } else {
      const band = (y / deep) * (WATER.length - 1); const k = Math.floor(band); const next = band - k > 0.62 && (x + y) % 2 === 0;   // the bands meet in a checker of both
      const ray = y < deep * 0.75 && (x + Math.round(y * 0.45)) % 34 < 5 && (y < deep * 0.5 || (x + y) % 2 === 0);
      gx.fillStyle = WATER[Math.max(0, Math.min(WATER.length - 1, k + (next ? 1 : 0) - (ray ? 1 : 0)))];
    }
    gx.fillRect(x, y, 1, 1);
  }
}

/**
 * Brings a live puppet to life on a strip of grass in `box` (filled with one canvas), 12 poses
 * a second, until the canvas leaves the page or stop() is called. pick() gives the live puppet
 * to draw (livePuppet; so a look can change while it plays: the same page at the same size).
 * o: { span, most, maxH (the strip's most CSS height), min, room (the CSS width to fill: the
 *   box's), mid, stay (as stripLayout), seed (for its brain), poke (false: a tap does not poke it),
 *   back(cx, cols, rows, ground): paints the backdrop (in sprite pixels) in place of the sky and grass, or the water,
 *   intro: { sheet: { w, h, data } the flattened page, q pixels across for each sprite pixel,
 *     at: [x, y] where the sprite's top-left pixel is on it, in sprite pixels }: play the reveal
 *     first (a tap on the strip skips it),
 * }
 * Returns the player: { canvas, steps (poses shown), intro (true while the reveal plays), act
 * (what the animal is doing), skip(), poke(), stop() }.
 */
export function playStrip(box, pick, o = {}) {
  const L0 = pick();
  const dpr = window.devicePixelRatio || 1;
  const room = o.room || box.clientWidth || 320;
  const cv = document.createElement('canvas'); cv.className = 'cr-strip';
  box.replaceChildren(cv);
  // its border (css/craft.css) goes round it: the pixels themselves fill what is left of the room
  const cs = getComputedStyle(cv); const edge = (a, b) => (parseFloat(cs[a]) || 0) + (parseFloat(cs[b]) || 0);
  const across = Math.max(0, room - edge('borderLeftWidth', 'borderRightWidth'));
  const high = o.maxH ? Math.max(1, o.maxH - edge('borderTopWidth', 'borderBottomWidth')) : 0;
  const lay = stripLayout(L0, across * dpr, { ...o, maxH: high * dpr });
  const { px, cols, rows, ground } = lay; const W = cols * px; const H = rows * px;
  cv.width = W; cv.height = H; cv.style.width = `${W / dpr}px`; cv.style.height = `${H / dpr}px`;
  const grass = document.createElement('canvas'); grass.width = cols; grass.height = rows;
  const gx = grass.getContext('2d');
  if (o.back) o.back(gx, cols, rows, ground);
  else if (L0.moves === 'swim') water(gx, cols, rows);
  else {
    gx.fillStyle = BLUE; gx.fillRect(0, 0, cols, rows);
    for (let x = 0; x < cols; x += 1) {
      const tuft = (x * 7 + (x >> 2) * 3) % 11 === 0 ? 2 : (x * 5) % 7 === 0 ? 1 : 0;
      for (let y = ground - tuft; y < rows; y += 1) { gx.fillStyle = y <= ground ? GRASS[2] : (y - ground + x) % 9 === 0 ? GRASS[3] : y < ground + 3 ? GRASS[1] : GRASS[0]; gx.fillRect(x, y, 1, 1); }
    }
  }
  const tile = document.createElement('canvas');
  const brain = brainOf(L0, o.seed || 1 + Math.floor(Math.random() * 1000));
  const inputs = { travels: !o.stay, room: lay.room, depth: lay.depth, asleep: false };
  const P = { canvas: cv, intro: Boolean(o.intro), steps: 0, act: 'idle', timer: 0, n: 0, out: null };
  // where a frame goes: its anchor (the middle of the feet) on the ground, lift rows up
  const place = (f, x, lift) => [lay.start + x - f.anchor[0], ground - 1 - lift - f.anchor[1]];

  // the reveal: the page shrinks in whole device pixels onto where the animal stands, then turns into it pixel by pixel
  const intro = o.intro ? (() => {
    const { sheet, at } = o.intro; const fine = o.intro.q || 1;   // the page's pixels across for each sprite pixel
    const pw = sheet.w / fine; const ph = sheet.h / fine;   // the page's size in sprite pixels
    const page = document.createElement('canvas'); page.width = sheet.w; page.height = sheet.h;
    page.getContext('2d').putImageData(new ImageData(sheet.data, sheet.w, sheet.h), 0, 0);
    const f0 = drawLive(L0); const [fx0, fy0] = place(f0, 0, 0);
    const zoom = Array.from({ length: SHRINK }, (_, i) => Math.max(px, Math.round(px * (1 + (1.5 * (SHRINK - 1 - i)) / (SHRINK - 1)))));
    const mix = document.createElement('canvas'); mix.width = f0.w; mix.height = f0.h;
    const order = new Float32Array(f0.w * f0.h); for (let q = 0; q < order.length; q += 1) order[q] = (((q + 1) * 2654435761) >>> 0) / 4294967296;
    const at0 = [at[0] - L0.pad, at[1] - L0.pad];   // the page pixel under the frame's top-left pixel, in sprite pixels
    const c = [L0.pad + (L0.w - 2 * L0.pad) / 2, L0.pad + (L0.anchor[1] - L0.pad) / 2];   // the animal's middle in the frame
    return (cx, n) => {
      const X = fx0 * px; const Y = fy0 * px;
      if (n < SHRINK) {   // the page, centred on the animal's middle
        const s = zoom[n];
        cx.drawImage(page, 0, 0, sheet.w, sheet.h, Math.round(X + c[0] * px - (c[0] + at0[0]) * s), Math.round(Y + c[1] * px - (c[1] + at0[1]) * s), pw * s, ph * s);
        return;
      }
      const part = (n - SHRINK + 1) / (INTRO - SHRINK + 1);   // how much is the animal already
      const img = new ImageData(f0.w, f0.h); const d = img.data; const end0 = f0.data;
      for (let y = 0, q = 0; y < f0.h; y += 1) {
        for (let x = 0; x < f0.w; x += 1, q += 1) {
          const i = 4 * q;
          if (order[q] < part) { if (end0[i + 3]) { d[i] = end0[i]; d[i + 1] = end0[i + 1]; d[i + 2] = end0[i + 2]; d[i + 3] = 255; } continue; }
          const u = x + at0[0]; const v = y + at0[1];
          if (u < 0 || v < 0 || u >= pw || v >= ph || !end0[i + 3]) continue;
          const j = 4 * ((v * fine + (fine >> 1)) * sheet.w + u * fine + (fine >> 1)); d[i] = sheet.data[j]; d[i + 1] = sheet.data[j + 1]; d[i + 2] = sheet.data[j + 2]; d[i + 3] = 255;
        }
      }
      mix.getContext('2d').putImageData(img, 0, 0);
      cx.drawImage(mix, 0, 0, f0.w, f0.h, X, Y, f0.w * px, f0.h * px);
    };
  })() : null;

  const draw = () => {
    const cx = cv.getContext('2d'); cx.imageSmoothingEnabled = false;
    cx.drawImage(grass, 0, 0, cols, rows, 0, 0, W, H);
    if (P.intro && intro) { intro(cx, P.n); return; }
    const L = pick(); const out = P.out; if (!out) return;
    const f = drawLive(L, out.pose); const [x, y] = place(f, out.x, out.lift - (out.y || 0));
    if (tile.width !== f.w || tile.height !== f.h) { tile.width = f.w; tile.height = f.h; }
    tile.getContext('2d').putImageData(new ImageData(f.data, f.w, f.h), 0, 0);
    cx.drawImage(tile, 0, 0, f.w, f.h, x * px, y * px, f.w * px, f.h * px);
    const fx = fxPixels(L, out.pose);   // hearts, z's, a fly, a tongue
    for (let i = 0; i < fx.length; i += 5) { cx.fillStyle = `rgb(${fx[i + 2]},${fx[i + 3]},${fx[i + 4]})`; cx.fillRect((x + fx[i]) * px, (y + fx[i + 1]) * px, px, px); }
  };
  let poked = false;
  const pose = () => {
    const L = pick(); brain.L = L; brain.g = L.geom;
    P.out = brain.update(1 / RATE, { ...inputs, poke: poked }); poked = false;
    P.act = P.out.act; P.steps += 1;
  };
  const beat = () => {
    if (!cv.isConnected) { P.stop(); return; }
    if (P.intro) { P.n += 1; if (P.n >= INTRO) { P.intro = false; pose(); } } else pose();
    draw();
  };
  P.skip = () => { if (P.intro) { P.intro = false; pose(); draw(); } };
  P.poke = () => { if (P.intro) P.skip(); else poked = true; };
  P.stop = () => { clearInterval(P.timer); P.timer = 0; };
  if (o.intro || o.poke !== false) cv.addEventListener('click', () => (o.poke === false ? P.skip() : P.poke()));
  if (!P.intro) pose();
  draw();
  P.timer = setInterval(beat, Math.round(1000 / RATE));
  return P;
}
