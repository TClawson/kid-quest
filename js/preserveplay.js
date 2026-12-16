// The pure parts of Oak Hollow's wish games (craftpreserve.js plays them): which part of a live
// animal is under a finger, rubbing strokes for a pat, a tossed snack's arc, aim and catch, and a
// kid's drawn snack shrunk to panel pixels. No DOM; positions are panel pixels, times seconds.

import { rgbHex } from './pixelkit.js';

// ---------- which part is under a finger ----------

const PART_G = 200; const PART_B = 77;
/**
 * A look whose colors name the page's parts, for a live puppet (craftlive.js makeLive) drawn in
 * the same pose as the animal: part i is the color rgb(i + 1, 200, 77). m: partMasks(t, long),
 * the page cut at the puppet's size.
 */
export function partLook(m) {
  return { w: m.w, h: m.h, pal: m.parts.map((_, i) => rgbHex(i + 1, PART_G, PART_B)), px: Uint8Array.from(m.owner) };
}

/** The part index (0 up) at pixel (x, y) of a frame { w, h, data } drawn from a partLook puppet: an outline pixel takes the nearest part within reach; -1 for none. */
export function partAt(f, x, y, reach = 2) {
  x = Math.floor(x); y = Math.floor(y);
  const at = (u, v) => {
    if (u < 0 || v < 0 || u >= f.w || v >= f.h) return -1;
    const o = 4 * (v * f.w + u);
    return f.data[o + 3] && f.data[o + 1] === PART_G && f.data[o + 2] === PART_B ? f.data[o] - 1 : -1;
  };
  const here = at(x, y); if (here >= 0) return here;
  const o = x >= 0 && y >= 0 && x < f.w && y < f.h ? 4 * (y * f.w + x) : -1;
  if (o < 0 || !f.data[o + 3]) return -1;   // clear: not on the animal
  for (let r = 1; r <= reach; r += 1) for (let v = y - r; v <= y + r; v += 1) for (let u = x - r; u <= x + r; u += 1) { const p = at(u, v); if (p >= 0) return p; }
  return -1;
}

// ---------- a pat: rubbing strokes ----------

/** Panel pixels a finger goes one way over the spot to make a stroke, and the strokes a pat needs. */
export const STROKE = 3;
export const STROKES = 3;
/** Panel pixels of rubbing over the animal but not its spot that make it wiggle. */
export const OFF_SPOT = 8;

/** A rub's start: no finger yet, no strokes. */
export const rubStart = () => ({ x: null, y: null, mx: 0, my: 0, run: 0, counted: false, off: 0, n: 0 });

/**
 * The finger moved to (x, y): on 'spot' (over today's spot), 'off' (over the animal elsewhere),
 * or null (not on the animal: the finger is lifted for counting). A stroke is STROKE pixels of
 * travel one way over the spot (a turn back starts the next); OFF_SPOT pixels of rubbing
 * elsewhere is a wrong rub. Returns { rub (the new state), stroke (a stroke was just made), wrong }.
 */
export function rubMove(rub, x, y, on) {
  const r = { ...rub }; let stroke = false; let wrong = false;
  if (!on || r.x === null) { Object.assign(r, { x: on ? x : null, y: on ? y : null, mx: 0, my: 0, run: 0, counted: false }); return { rub: r, stroke, wrong }; }
  const dx = x - r.x; const dy = y - r.y; const d = Math.hypot(dx, dy);
  r.x = x; r.y = y;
  if (!d) return { rub: r, stroke, wrong };
  if (dx * r.mx + dy * r.my < 0) { r.run = 0; r.counted = false; }   // turned back: a new stroke
  r.mx = dx; r.my = dy;
  if (on === 'spot') {
    r.off = 0; r.run += d;
    if (r.run >= STROKE && !r.counted) { r.counted = true; r.n += 1; stroke = true; }
  } else {
    r.off += d;
    if (r.off >= OFF_SPOT) { r.off = 0; wrong = true; }
  }
  return { rub: r, stroke, wrong };
}

// ---------- a tossed snack ----------

/** How fast a thrown snack falls (panel pixels a second, a second), and the fewest and most seconds a throw at an animal takes. */
export const GRAVITY = 300;
/** Where a throw { x, y, vx, vy } is t seconds after it left the hand. */
export const arcAt = (th, t) => [th.x + th.vx * t, th.y + th.vy * t + (GRAVITY * t * t) / 2];

/** The throw from `from` that reaches `to` in T seconds: { x, y, vx, vy }. */
export function aimAt([x0, y0], [x1, y1], T = 0.8) {
  return { x: x0, y: y0, vx: (x1 - x0) / T, vy: (y1 - y0) / T - (GRAVITY * T) / 2 };
}

/**
 * The speed of a flick from a finger's last moves: samples [{ x, y, t (ms) }], in their own units
 * a second. Uses the moves of the last `span` ms; [0, 0] with too few.
 */
export function flickSpeed(samples, span = 90) {
  if (samples.length < 2) return [0, 0];
  const end = samples[samples.length - 1]; let i = samples.length - 2;
  while (i > 0 && end.t - samples[i].t < span) i -= 1;
  const a = samples[i]; const dt = (end.t - a.t) / 1000;
  return dt > 0 ? [(end.x - a.x) / dt, (end.y - a.y) / dt] : [0, 0];
}

/** How near the snack comes before the animal jumps for it, and how near is a catch (panel pixels). */
export const NEAR = 30;
export const CATCH = 9;
/** Is a snack at p within r of a point? */
export const within = (p, q, r) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= r;

/** Does the first throw of wish i bounce off the animal's nose? About one in three, seeded by kid and day. */
export function bonks(kidId, day, i) {
  let h = 2166136261;
  for (const ch of `${kidId}|bonk|${day}|${i}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) % 3 === 0;
}

/** A snack bounced off a nose at p, going vx: a little hop back up and away. */
export const bounceOff = ([x, y], vx) => ({ x, y, vx: -Math.sign(vx || 1) * 40, vy: -110 });

// ---------- the snack at the panel's size ----------

/**
 * A drawn snack (RGBA { w, h, data }) cut to its opaque box and shrunk to at most `most` pixels a
 * side: each pixel takes the color most used among the opaque pixels it covers, and stays clear
 * when fewer than a third of them are opaque. Returns { w, h, data } (0 x 0 for a blank one).
 */
export function shrinkSprite(f, most = 9) {
  let x0 = f.w; let y0 = f.h; let x1 = -1; let y1 = -1;
  for (let y = 0; y < f.h; y += 1) for (let x = 0; x < f.w; x += 1) if (f.data[4 * (y * f.w + x) + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) return { w: 0, h: 0, data: new Uint8ClampedArray(0) };
  const W0 = x1 - x0 + 1; const H0 = y1 - y0 + 1; const s = Math.max(1, Math.max(W0, H0) / most);
  const w = Math.max(1, Math.round(W0 / s)); const h = Math.max(1, Math.round(H0 / s));
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const u0 = x0 + Math.floor(x * s); const u1 = Math.max(u0 + 1, x0 + Math.floor((x + 1) * s)); const v0 = y0 + Math.floor(y * s); const v1 = Math.max(v0 + 1, y0 + Math.floor((y + 1) * s));
      const votes = new Map(); let all = 0; let opaque = 0;
      for (let v = v0; v < Math.min(v1, f.h); v += 1) for (let u = u0; u < Math.min(u1, f.w); u += 1) {
        all += 1; const o = 4 * (v * f.w + u); if (!f.data[o + 3]) continue;
        opaque += 1; const key = (f.data[o] << 16) | (f.data[o + 1] << 8) | f.data[o + 2]; votes.set(key, (votes.get(key) || 0) + 1);
      }
      if (!opaque || opaque * 3 < all) continue;
      let best = 0; let most2 = -1; for (const [c, n] of votes) if (n > most2) { most2 = n; best = c; }
      data.set([best >> 16, (best >> 8) & 255, best & 255, 255], 4 * (y * w + x));
    }
  }
  return { w, h, data };
}
