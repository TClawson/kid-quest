// The pure parts of Oak Hollow's wish games (craftpreserve.js plays them): which part of a live
// animal is under a finger, rubbing strokes for a pat, a tossed snack's arc, aim and catch, a
// kid's drawn snack shrunk to panel pixels, hide and seek behind the painted scenery, who a tap in a
// crowd is for, and the "copy me" checker. No DOM; positions are panel pixels, times seconds.

import { rgbHex } from './pixelkit.js';
import { hollowPixels, HOLLOW, SCENERY } from './preserveart.js';
import { SIZE_LONG } from './craftrules.js';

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

// ---------- hide and seek: behind the painted scenery ----------

/**
 * The most an animal of each size takes, w x h panel pixels (craftrules.js SIZE_LONG both ways). Where a
 * size is asked for, an animal's own box [w, h] may be given instead (craftpreserve.js gives each
 * animal's), so one lower than its size's box still shows a little over what it hides behind.
 */
export const SIZE_BOX = Object.fromEntries(Object.entries(SIZE_LONG).map(([k, n]) => [k, [n, n]]));
/** Panel pixels of a hiding animal that show past its scenery, and how many more when it peeks out. */
export const SHOWS = 12;
export const PEEK_MORE = 5;
/** The share of a crouching animal that shows over scenery it peeks up from, and at most past scenery it peeks round. */
export const PEEK_SHARE = 0.06;
export const SIDE_SHARE = 0.12;
const AROUND = { x: 64, up: 90, down: 12 };   // how far round a spot its scenery is looked for
const boxOf = (size) => (Array.isArray(size) ? size : SIZE_BOX[size] || SIZE_BOX.m);

const masks = new Map();
/**
 * The scenery a hiding place (preservelife.js HIDES) hides behind: the pixels the painted panel's
 * owner gives that scenery round the spot (preserveart.js hollowPixels). { on (1 a pixel, the
 * panel's size), top[x] its top row in each column (H where none), left[y] and right[y] its ends
 * in each row (W and -1 where none), foot its lowest row }.
 */
export function hideMask(spot) {
  if (spot.behind) return spot.behind;
  if (masks.has(spot.id)) return masks.get(spot.id);
  const { W, H } = HOLLOW; const own = hollowPixels(false).owner; const id = SCENERY[spot.id];
  const on = new Uint8Array(W * H); const top = new Int16Array(W).fill(H); const left = new Int16Array(H).fill(W); const right = new Int16Array(H).fill(-1); let foot = -1;
  for (let y = Math.max(0, spot.y - AROUND.up); y <= Math.min(H - 1, spot.y + AROUND.down); y += 1) {
    for (let x = Math.max(0, spot.x - AROUND.x); x <= Math.min(W - 1, spot.x + AROUND.x); x += 1) {
      if (!id || own[y * W + x] !== id) continue;
      on[y * W + x] = 1; top[x] = Math.min(top[x], y); left[y] = Math.min(left[y], x); right[y] = Math.max(right[y], x); foot = Math.max(foot, y);
    }
  }
  const m = { on, top, left, right, foot };
  masks.set(spot.id, m);
  return m;
}

/**
 * A hiding place as it is now that the home on it is colored: its picture covers the painted bush,
 * so the animal hides behind the home and peeks out past its right side, at the ground. solid: the
 * home's picture { w, h, on (1 where it is painted) }, its top left corner at panel pixel (X, Y).
 * The spot with its own mask (hideMask) in `behind`.
 */
export function hideBehind(spot, solid, X, Y) {
  const { W, H } = HOLLOW;
  const on = new Uint8Array(W * H); const top = new Int16Array(W).fill(H); const left = new Int16Array(H).fill(W); const right = new Int16Array(H).fill(-1); let foot = -1;
  for (let v = 0; v < solid.h; v += 1) for (let u = 0; u < solid.w; u += 1) {
    const x = X + u; const y = Y + v; if (!solid.on[v * solid.w + u] || x < 0 || y < 0 || x >= W || y >= H) continue;
    on[y * W + x] = 1; top[x] = Math.min(top[x], y); left[y] = Math.min(left[y], x); right[y] = Math.max(right[y], x); foot = Math.max(foot, y);
  }
  return { ...spot, y: foot - 2, peek: 'right', behind: { on, top, left, right, foot } };
}

const feet = new Map();
/** The lowest row of a piece of scenery (SCENERY) in the painting: what stands behind it is drawn before it. */
export function sceneryFoot(id) {
  if (!feet.has(id)) feet.set(id, Math.floor(hollowPixels(false).owner.lastIndexOf(SCENERY[id]) / HOLLOW.W));
  return feet.get(id);
}
/**
 * The row an animal hiding at a spot is drawn by: just behind its scenery's foot, so whatever stands
 * in front of the scenery stands in front of it too; just in front of the scenery it peeks out in
 * front of (spot.front: the earth bank behind the old oak) and of a home ({ box, y }) standing over
 * the hiding place, so neither is drawn over what shows of it.
 */
export function hideRow(spot, homes = []) {
  let y = hideMask(spot).foot - 0.5;
  if (spot.front) y = Math.max(y, sceneryFoot(spot.front) + 0.25);
  for (const h of homes) if (spot.x >= h.box[0] && spot.x <= h.box[2] && spot.y >= h.box[1] && spot.y <= h.box[3]) y = Math.max(y, h.y + 0.25);
  return y;
}

/**
 * How a pixel of an animal hiding at a spot looks: 0 it shows (on the peek side of the scenery:
 * above it for 'up', past its right or left end for 'right' or 'left'), 1 the scenery is drawn over
 * it, 2 it is out of sight (behind the scenery, under its foot row, or off the panel).
 */
export function hideCut(spot, x, y) {
  const { W, H } = HOLLOW; const m = hideMask(spot);
  if (x < 0 || y < 0 || x >= W || y >= H) return 2;
  if (m.on[y * W + x]) return 1;
  if (y > m.foot) return 2;
  if (spot.peek === 'up') return y < m.top[x] ? 0 : 2;
  if (spot.peek === 'left') return x < m.left[y] ? 0 : 2;
  return x > m.right[y] ? 0 : 2;
}

/**
 * Where an animal of a size hides at a spot: { x, y (its feet), face (1 the way pages draw animals,
 * -1 the other) }. Peeking up, it crouches low enough that SHOWS pixels show over the scenery's
 * lowest point above it; peeking to a side, its top is no higher than the scenery's over it and its
 * front SHOWS pixels past the scenery's end (less past a narrow trunk: SIDE_SHARE of it at most).
 * more: pixels further out (peeking out a little more).
 */
export function hidePlace(spot, size, more = 0) {
  const [w, h] = boxOf(size); const m = hideMask(spot); const { W } = HOLLOW;
  const cols = (x) => { const out = []; for (let c = Math.ceil(x - w / 2); c < x + w / 2; c += 1) if (c >= 0 && c < W && m.top[c] < HOLLOW.H) out.push(c); return out; };
  if (spot.peek === 'up') {   // as high as it can crouch with a little showing (PEEK_SHARE of it), SHOWS rows over the lowest point at most
    const tops = cols(spot.x).map((c) => m.top[c]); if (!tops.length) return { x: spot.x, y: spot.y, face: spot.face || 1 };
    const deep = Math.max(...tops) - SHOWS + h; let y = deep - 40;
    while (y < deep && shows(spot, w, h, spot.x, y) > PEEK_SHARE * w * h) y += 1;
    return { x: spot.x, y: y - more, face: spot.face || 1 };
  }
  const dir = spot.peek === 'left' ? -1 : 1;
  let x = spot.x; let y = spot.y;
  for (let i = 0; i < 3; i += 1) {   // its top under the scenery's top over it, its front past the scenery's end over its top half
    const c = cols(x); y = Math.max(spot.y, (c.length ? Math.min(...c.map((u) => m.top[u])) : spot.y - h) + h);
    let end = dir > 0 ? -1 : W;
    for (let r = y - h; r <= y - (h >> 1); r += 1) if (r >= 0 && r < HOLLOW.H) end = dir > 0 ? Math.max(end, m.right[r]) : Math.min(end, m.left[r] === W ? W : m.left[r]);
    x = end + dir * SHOWS - dir * (w >> 1);
  }
  for (let i = 0; i < SHOWS && shows(spot, w, h, x, y) > SIDE_SHARE * w * h; i += 1) x -= dir;   // a narrow trunk: not more than SIDE_SHARE of it
  return { x: x + dir * more, y, face: dir };
}

/** Where an animal steps out to beside a hiding place, standing in full view just under the scenery's foot row: { x, y }. */
export function hideOut(spot, size) {
  const [w] = boxOf(size); const m = hideMask(spot); const p = hidePlace(spot, size);
  const y = Math.min(HOLLOW.ground[1], Math.max(HOLLOW.ground[0], Math.max(m.foot, spot.front ? sceneryFoot(spot.front) : 0) + 2));
  if (spot.peek === 'up') { const side = p.face > 0 ? 1 : -1; let end = side > 0 ? -1 : HOLLOW.W; for (let c = 0; c < HOLLOW.W; c += 1) if (m.top[c] < HOLLOW.H) end = side > 0 ? Math.max(end, c) : Math.min(end, c); return { x: Math.max(w / 2, Math.min(HOLLOW.W - w / 2, end + side * (w / 2 + 2))), y }; }
  return { x: Math.max(w / 2, Math.min(HOLLOW.W - w / 2, p.x + p.face * (w - SHOWS + 4))), y };
}

/** How many pixels of a w x h box with its feet at (x, y) show at a spot. */
function shows(spot, w, h, x, y) {
  let n = 0; const x0 = Math.round(x - w / 2);
  for (let v = y - h + 1; v <= y; v += 1) for (let u = x0; u < x0 + w; u += 1) if (!hideCut(spot, u, v)) n += 1;
  return n;
}

/** How much of an animal of a size shows when it hides at a spot: { shows, hidden, covered (pixels the scenery is drawn over), all } of its box. */
export function hideShare(spot, size, more = 0) {
  const [w, h] = boxOf(size); const p = hidePlace(spot, size, more); const n = { shows: 0, covered: 0, hidden: 0, all: w * h };
  for (let y = p.y - h + 1; y <= p.y; y += 1) for (let x = Math.round(p.x - w / 2); x < Math.round(p.x - w / 2) + w; x += 1) { const c = hideCut(spot, x, y); if (c === 0) n.shows += 1; else { n.hidden += 1; if (c === 1) n.covered += 1; } }
  return n;
}

/**
 * A frame of an animal hiding at a spot (frame { w, h, data } whose top left corner is at panel
 * pixel X, Y): only what shows of it is kept, the rest cleared (where the scenery stands, the
 * painting under it shows, and craftpreserve.js draws the scenery again over whatever stands
 * behind it). Returns { w, h, data, box: [x0, y0, x1, y1] of the pixels that show, in panel pixels,
 * or null when none shows }.
 */
export function hideFrame(f, X, Y, spot) {
  const data = new Uint8ClampedArray(f.data);
  let x0 = Infinity; let y0 = Infinity; let x1 = -1; let y1 = -1;
  for (let v = 0; v < f.h; v += 1) {
    for (let u = 0; u < f.w; u += 1) {
      const o = 4 * (v * f.w + u); if (!data[o + 3]) continue;
      const x = X + u; const y = Y + v;
      if (hideCut(spot, x, y)) data[o + 3] = 0;
      else { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    }
  }
  return { w: f.w, h: f.h, data, box: x1 < 0 ? null : [x0, y0, x1, y1] };
}

// ---------- a tap in a crowd ----------

/** Is panel pixel (x, y) on an opaque pixel of a drawn frame { X, Y, w, h, data } (its top left corner at X, Y; data RGBA, or 1 a pixel with on)? */
export function opaqueAt(f, x, y) {
  if (!f) return false;
  const u = Math.floor(x) - f.X; const v = Math.floor(y) - f.Y;
  if (u < 0 || v < 0 || u >= f.w || v >= f.h) return false;
  return f.on ? f.on[v * f.w + u] > 0 : f.data[4 * (v * f.w + u) + 3] > 0;
}

/**
 * Who a tap at panel pixel (x, y) is for, in a crowd: { kind: 'animal' | 'home', item, by: 'pixel' |
 * 'box' } or null. animals: front to back (the last drawn first), each { hit (its drawn frame, for
 * opaqueAt), box [x, y, w, h] (its box with a little reach) }; homes: each { hit }. An animal's own
 * pixels first, front to back; then a home's pixels; then the animals' boxes, front to back. So the
 * animal tapped gets the tap and not the one whose box stands over it, and a home's door is not lost
 * behind the boxes of the animals in front of it.
 */
export function tapPick(x, y, animals, homes = []) {
  for (const a of animals) if (opaqueAt(a.hit, x, y)) return { kind: 'animal', item: a, by: 'pixel' };
  for (const h of homes) if (opaqueAt(h.hit, x, y)) return { kind: 'home', item: h, by: 'pixel' };
  for (const a of animals) { const b = a.box; if (b && x >= b[0] && x < b[0] + b[2] && y >= b[1] && y < b[1] + b[3]) return { kind: 'animal', item: a, by: 'box' }; }
  return null;
}

// ---------- "copy me": the kid repeats the animal's trick ----------

/**
 * The kid tapped `act` with `done` acts of the sequence right so far: { ok (it was the next one),
 * done (how many are right now: back to 0 after a wrong tap), finished (the whole sequence is right) }.
 */
export function copyTap(seq, done, act) {
  const ok = seq[done] === act;
  const n = ok ? done + 1 : 0;
  return { ok, done: n, finished: ok && n >= seq.length };
}

/**
 * What a "copy me" button shows of an act: the parts that tell it from the other two (by role or
 * id), cut close; an act not here (or null) shows the whole animal. PAGE_TRICK_FOCUS: a page's own
 * (a heron preens, pecks and shakes with its head and neck; a butterfly's head is too small to show
 * alone).
 */
export const TRICK_FOCUS = { earflick: ['head', 'ear'], swivel: ['head', 'ear'], wink: ['head', 'ear'], nibble: ['head', 'leg-fn', 'leg-ff'] };
export const PAGE_TRICK_FOCUS = { 'oak-heron': { preen: ['head', 'neck', 'wing'], sniff: ['head', 'neck'], shake: ['head', 'neck'] }, 'oak-monarch': { swivel: null, wink: null } };
/** The parts an act's button shows (a page's own PAGE_TRICK_FOCUS, else TRICK_FOCUS), or null for the whole animal. */
export const trickFocus = (pageId, act) => { const own = PAGE_TRICK_FOCUS[pageId]; return own && act in own ? own[act] : TRICK_FOCUS[act] ?? null; };
const FOCUS_PAD = 2;   // pixels round the focus parts' box
/**
 * A "copy me" button's picture: f (the act's telling pose, craftlive.js drawLive { w, h, data }) cut
 * to the box of the act's focus parts and FOCUS_PAD round it, else to the whole animal. parts: the
 * same pose drawn from a partLook puppet; t: the page. { w, h, data }, or null when nothing shows.
 */
export function trickPicture(f, parts, t, act) {
  const focus = trickFocus(t.id, act);
  const keep = focus && t.parts.map((p) => focus.includes(p.role) || focus.includes(p.id));
  let x0 = f.w; let y0 = f.h; let x1 = -1; let y1 = -1;
  for (let y = 0; y < f.h; y += 1) {
    for (let x = 0; x < f.w; x += 1) {
      if (!f.data[4 * (y * f.w + x) + 3]) continue;
      if (keep) { const i = partAt(parts, x, y, 2); if (!(i >= 0 && keep[i])) continue; }
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
  }
  if (x1 < 0) return keep ? trickPicture(f, parts, { ...t, id: '' }, '') : null;
  if (keep) { x0 = Math.max(0, x0 - FOCUS_PAD); y0 = Math.max(0, y0 - FOCUS_PAD); x1 = Math.min(f.w - 1, x1 + FOCUS_PAD); y1 = Math.min(f.h - 1, y1 + FOCUS_PAD); }
  const w = x1 - x0 + 1; const h = y1 - y0 + 1; const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) data.set(f.data.subarray(4 * ((y0 + y) * f.w + x0), 4 * ((y0 + y) * f.w + x1 + 1)), 4 * y * w);
  return { w, h, data };
}
