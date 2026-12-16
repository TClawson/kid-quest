// Showing a scanned Craft House animal in crisp pixels, shared by the parents' camera test
// (crafttest.js), the kids' come-alive camera (craftlens.js) and the page rack (craftrack.js):
// - pixelCanvas: a picture at a whole number of device pixels a pixel;
// - signRgba: a handwritten name tag as a little wooden sign;
// - moveSet: a puppet's frames (craftrig.js puppetFrames) both ways, with how each of its move
//   frames is played: how high off the ground, how far forward, for how many beats, and how
//   long it stands after a round of them;
// - playStrip: THE loop that plays those frames on a strip of grass: an animal goes back and forth
//   in its own way (a fox walks; a frog hops, sits a moment, hops again), stopping now and then
//   to blink; one that does not travel (an owl) stays in the middle, stirs every few seconds,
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
 * A puppet's frames (craftrig.js puppetFrames(look, t)) facing both ways: { right, left, home,
 * rest }, each side { walk, stand, blink, sleep, lift, step, hold }. For each of the walk
 * frames: lift, how many sprite pixels it is drawn higher; step, how far the animal travels on
 * each beat the frame shows; hold, how many beats it shows. rest: how many beats the animal
 * stands after a round of them. A puppet that does not say gets no lift, one beat a frame, no
 * rest, and STRIDE a frame for an animal that walks (0 for one that does not).
 */
export function moveSet(f, t) {
  const n = f.walk.length;
  const whole = (list) => Array.isArray(list) && list.length === n && list.every((v) => Number.isInteger(v));
  const step = whole(f.step) ? f.step.map((v) => Math.max(0, v)) : f.walk.map(() => (walks(t) ? STRIDE : 0));
  const lift = whole(f.lift) ? f.lift.map((v) => Math.max(0, v)) : f.walk.map(() => 0);
  const hold = whole(f.hold) ? f.hold.map((v) => Math.max(1, v)) : f.walk.map(() => 1);
  const side = (m) => ({ walk: f.walk.map(m), stand: m(f.stand), blink: m(f.blink), sleep: m(f.sleep || f.stand), lift, step, hold });
  return { right: side((x) => x), left: side(mirror), home: t.kind === 'home', rest: Number.isInteger(f.rest) && f.rest > 0 ? f.rest : 0 };
}

const GRASS = ['#3c8d2f', '#4fa83a', '#69c04a', '#2f6f27'];
const SKY = '#d7f0ff';
/** The loop's beat: 8 frames a second. */
export const STEP_MS = 125;
const REST = 10;          // beats it stands at the end of the strip before turning
const BREATH = 6;         // beats a stop to blink lasts
const BLINK_EVERY = 24;   // beats between blinks (3 seconds)
const BLINK_AT = 3;       // a stop's blink comes this many beats before its end
const TURN_EVERY = 64;    // an animal that stays put turns round this often
const INTRO = 13;         // the reveal's beats: 8 shrinking, 5 turning into the animal
const SHRINK = 8;

/**
 * A player's state at its start: { x (the animal's left edge on the strip, in sprite pixels),
 * dir (1 right, -1 left), i (move frames begun), held (beats the frame has shown), beat, steps
 * (beats it has travelled), pause (beats it still stands), blink (this beat) ... }. w: { travels
 * (does it go along the strip), end (the furthest x), mid (start in the middle) }.
 */
export function startPlay(w) {
  return { x: w.travels && !w.mid ? 0 : Math.max(0, w.end >> 1), dir: 1, i: 0, held: 0, beat: 0, steps: 0, pause: 0, wink: false, winked: 0, turned: 0, turn: false, blink: false };
}

/**
 * One beat of the loop, on a player's state P (startPlay) with the moveSet `all`. w: { travels,
 * end, stay (stand where it is) }. Each move frame shows for its hold in beats, the animal
 * travelling its step on each of them; after a round of them it stands for the set's rest.
 * It blinks only while it stands, and turns round only on the ground: a hop that reaches the
 * strip's end is finished in place first.
 */
export function playBeat(P, all, w) {
  P.beat += 1; P.blink = false;
  if (all.home) return;
  const set = all.right; const n = set.walk.length;
  const stop = (beats, wink) => { P.pause = beats; P.wink = wink; };   // it stands a while; with wink, it blinks near the end of that
  if (w.stay) {   // it stands where it is: a blink, and now and then the other way
    if (P.beat % BLINK_EVERY === BLINK_EVERY - 1) P.blink = true;
    if (P.beat % TURN_EVERY === TURN_EVERY - 1) P.dir = -P.dir;
  } else if (P.pause) {
    P.pause -= 1;
    if (P.pause === BLINK_AT && P.wink) { P.blink = true; P.winked = P.beat; }
    if (!P.pause && P.turn) { P.dir = -P.dir; P.turn = false; }
  } else {
    // one more beat of its own move: the next frame once this one has shown for its hold
    P.held += 1;
    let round = false;
    if (P.held >= set.hold[P.i % n]) { P.i += 1; P.held = 0; round = P.i % n === 0; }
    if (round && all.rest) {   // a round is done: it stands, and turns if it met the strip's end or has faced one way long enough
      if (!w.travels && P.beat - P.turned >= TURN_EVERY) { P.turn = true; P.turned = P.beat; }
      stop(Math.max(all.rest, P.turn ? REST : 0), P.beat - P.winked >= BLINK_EVERY);
    } else if (w.travels) {
      P.steps += 1;
      P.x += P.dir * set.step[P.i % n];
      if (P.dir > 0 ? P.x >= w.end : P.x <= 0) { P.x = Math.max(0, Math.min(w.end, P.x)); P.turn = true; }
      if (!all.rest) {
        if (P.turn && !set.lift[P.i % n]) stop(REST, true);
        else if (!P.turn && P.steps % BLINK_EVERY === 0) stop(BREATH, true);
      }
    } else if (!all.rest) {   // it stays put and never rests: a blink, and now and then the other way
      if (P.beat % BLINK_EVERY === BLINK_EVERY - 1) P.blink = true;
      if (P.beat % TURN_EVERY === TURN_EVERY - 1) P.dir = -P.dir;
    }
  }
}

/** What a player shows now: { frame, lift (sprite pixels off the ground) }, facing its way. */
export function shown(P, all, w) {
  const set = all[P.dir > 0 ? 'right' : 'left'];
  if (P.blink) return { frame: set.blink, lift: 0 };
  if (all.home || w.stay || P.pause) return { frame: set.stand, lift: 0 };
  const i = P.i % set.walk.length;
  return { frame: set.walk[i], lift: set.lift[i] || 0 };
}

/**
 * Plays a puppet on a strip of grass in `box` (filled with one canvas), a beat every STEP_MS,
 * until the canvas leaves the page or stop() is called. pick() gives the moveSet to draw with
 * (so a look can change while it plays); the loop itself is playBeat and shown. o: {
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
  const way = { travels, end, mid: Boolean(o.mid), stay: Boolean(o.stay) };
  const P = Object.assign(startPlay(way), { canvas: cv, intro: Boolean(o.intro), timer: 0, n: 0 });

  // the reveal: the page shrinks in whole device pixels onto where the animal stands, then turns into it pixel by pixel
  const intro = o.intro ? (() => {
    const { sheet, at } = o.intro; const fine = o.intro.q || 1;   // the page's pixels across for each sprite pixel
    const pw = sheet.w / fine; const ph = sheet.h / fine;   // the page's size in sprite pixels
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
          const j = 4 * ((v * fine + (fine >> 1)) * sheet.w + u * fine + (fine >> 1)); d[i] = sheet.data[j]; d[i + 1] = sheet.data[j + 1]; d[i + 2] = sheet.data[j + 2]; d[i + 3] = 255;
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
    const { frame: f, lift } = shown(P, pick(), way);
    cx.drawImage(tile(f), 0, 0, f.w, f.h, P.x * k, (sky - lift) * k, f.w * k, f.h * k);
  };
  const beat = () => {
    if (!cv.isConnected) { P.stop(); return; }
    if (P.intro) { P.n += 1; if (P.n >= INTRO) P.intro = false; } else playBeat(P, pick(), way);
    draw();
  };
  P.skip = () => { if (P.intro) { P.intro = false; draw(); } };
  P.stop = () => { clearInterval(P.timer); P.timer = 0; };
  if (o.intro) cv.addEventListener('click', P.skip);
  draw();
  P.timer = setInterval(beat, STEP_MS);
  return P;
}
