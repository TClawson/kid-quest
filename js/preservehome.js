// The pure parts of moving in and of wild visitors in Oak Hollow (craftpreserve.js shows them): where
// an animal stands in its home's doorway in the panel and the opening it shows through there, the
// shape of a home's ghost, the small outline of a home that an animal camping by its ghost dreams of
// (preservedecor.js paintHomeBubble), and the paper-white look of a visitor whose page is not colored
// yet. No DOM; positions are panel pixels.

import { partMasks, PAPER } from './craftpage.js';
import { PAD } from './craftrig.js';

/**
 * A home page's doorway in the frames of its picture at `long` pixels (craftrig.js homeFrames, whose
 * frames have PAD clear pixels round the page's cut): [x, y, width], the middle of the doorway's
 * floor; null for a page with no door. ghost: the frame is the page's cut itself, with no PAD
 * (craftpreserve.js draws a ghost from the masks).
 */
export function doorFrame(t, long, ghost = false) {
  const d = partMasks(t, long).door; if (!d) return null;
  const pad = ghost ? 0 : PAD;
  return [d[0] + pad, d[1] + pad, d[2]];
}

/**
 * Where an animal stands in a home's doorway in the panel: [x, y, width] (its feet's middle, and
 * how wide the doorway is), for a home picture whose opaque box in its frame is box [x0, y0, x1,
 * y1] drawn with its bottom middle on the plot { x, y } (as craftpreserve.js stands a home), and
 * door [x, y, width] in that frame (doorFrame).
 */
export function doorPlace(plot, box, door) {
  const dx = plot.x - Math.round((box[0] + box[2]) / 2); const dy = plot.y - box[3];
  return [Math.round(dx + door[0]), Math.round(dy + door[1]), door[2]];
}

/**
 * A mask (1 on, 0 off; w x h) with every gap up to 2r pixels wide closed (dilated then eroded
 * by a disc of radius r), so thin parts close together, like the blades of a reed clump, become one
 * mass. Nothing is added outside the gaps: the shape's box and its edges on the mask's border stay.
 */
export function closeGaps(on, w, h, r = 2) {
  const P = r; const W = w + 2 * P; const Hh = h + 2 * P; const disc = [];
  for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) if (dx * dx + dy * dy <= r * r) disc.push([dx, dy]);
  const grown = new Uint8Array(W * Hh);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (on[y * w + x]) for (const [dx, dy] of disc) grown[(y + P + dy) * W + x + P + dx] = 1;
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (on[y * w + x]) { out[y * w + x] = 1; continue; }
      let all = true;
      for (const [dx, dy] of disc) { const u = x + P + dx; const v = y + P + dy; if (u < 0 || v < 0 || u >= W || v >= Hh || !grown[v * W + u]) { all = false; break; } }
      if (all) out[y * w + x] = 1;
    }
  }
  return out;
}

/** The widest gap (pixels at the size it is drawn) a home's ghost and its dreamed outline close, so a clump of thin parts reads as one shape. */
export const GHOST_GAP = 5;

/**
 * A home's ghost shape at `long` pixels: { w, h, on } (partMasks' cut), 1 on each pixel of the page's
 * parts with gaps up to GHOST_GAP pixels closed (closeGaps) and holes filled, so its outline traces
 * masses, not blades.
 */
export function ghostShape(t, long) {
  const m = partMasks(t, long);
  return { w: m.w, h: m.h, on: fillHoles(closeGaps(Uint8Array.from(m.owner, (v) => (v ? 1 : 0)), m.w, m.h, Math.ceil(GHOST_GAP / 2)), m.w, m.h) };
}

/** A mask with its holes filled: every off pixel not reached from the border through off pixels (left, right, up, down) turned on. */
export function fillHoles(on, w, h) {
  const out = new Uint8Array(w * h); const stack = [];
  for (let x = 0; x < w; x += 1) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y += 1) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const j = stack.pop(); if (out[j] || on[j]) continue;
    out[j] = 1; const x = j % w;
    if (x > 0) stack.push(j - 1); if (x < w - 1) stack.push(j + 1); if (j >= w) stack.push(j - w); if (j < w * (h - 1)) stack.push(j + w);
  }
  return out.map((v) => 1 - v);
}

/** A doorway is an opening when the part at its middle is no wider than this many doorways (a burrow, a hollow); a pond's log in open water is not. */
const OPENING_FIT = 2;

/**
 * A home's door opening in the frames of its picture at `long` pixels (as doorFrame: PAD clear pixels
 * round the cut, none for a ghost): { x0, y0, w, h, on } with on 1 on each pixel of the part that
 * fills the doorway (the part at the doorway's middle, a few pixels over its floor: a burrow, a
 * hollow), grown by a pixel so its edge shows; null when the page has no door or that part is wider
 * than OPENING_FIT doorways (no opening: whoever is there shows whole).
 */
export function doorOpening(t, long, ghost = false) {
  const m = partMasks(t, long); const d = m.door; if (!d) return null;
  const pad = ghost ? 0 : PAD; const x = Math.round(d[0]); const y = Math.round(d[1] - Math.max(2, long / 32));
  const o = x >= 0 && y >= 0 && x < m.w && y < m.h ? m.owner[y * m.w + x] : 0; if (!o) return null;
  let x0 = m.w; let y0 = m.h; let x1 = -1; let y1 = -1;
  for (let j = 0; j < m.owner.length; j += 1) if (m.owner[j] === o) { const u = j % m.w; const v = (j - u) / m.w; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
  if (x1 - x0 + 1 > OPENING_FIT * d[2]) return null;
  x0 -= 1; y0 -= 1; const w = x1 - x0 + 2; const h = y1 - y0 + 2; const on = new Uint8Array(w * h);
  for (let v = 0; v < h; v += 1) {
    for (let u = 0; u < w; u += 1) {
      let hit = false;
      for (let b = -1; b <= 1 && !hit; b += 1) for (let a = -1; a <= 1 && !hit; a += 1) { const X = x0 + u + a; const Y = y0 + v + b; hit = X >= 0 && Y >= 0 && X < m.w && Y < m.h && m.owner[Y * m.w + X] === o; }
      if (hit) on[v * w + u] = 1;
    }
  }
  return { x0: x0 + pad, y0: y0 + pad, w, h, on };
}

/**
 * A doorway's opening (doorOpening) with the outline round it left out, so whoever is in the
 * doorway stands inside its outline, not over it: f is the home's picture { w, h, data } the opening
 * is in, ink the outline's color [r, g, b]. The outline: the ink next to what is outside the opening,
 * or next to what a line of ink cuts off from its middle (a strip under the sill). Ink further in (a hollow's dark
 * top) stays in the opening. The opening's box stays the same.
 */
export function insideOutline(o, f, ink) {
  const { w, h } = o; const at = (j) => 4 * ((o.y0 + Math.floor(j / w)) * f.w + o.x0 + (j % w));
  const dark = (j) => { const i = at(j); return f.data[i + 3] > 0 && f.data[i] === ink[0] && f.data[i + 1] === ink[1] && f.data[i + 2] === ink[2]; };
  const inner = new Uint8Array(w * h); let best = 0;   // the biggest patch of the opening without ink in it
  const seen = new Uint8Array(w * h);
  for (let s = 0; s < seen.length; s += 1) {
    if (seen[s] || !o.on[s] || dark(s)) continue;
    const patch = [s]; seen[s] = 1;
    for (let n = 0; n < patch.length; n += 1) {
      const j = patch[n]; const x = j % w;
      for (const k of [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) if (k >= 0 && k < seen.length && !seen[k] && o.on[k] && !dark(k)) { seen[k] = 1; patch.push(k); }
    }
    if (patch.length > best) { best = patch.length; inner.fill(0); for (const j of patch) inner[j] = 1; }
  }
  const out = (x, y) => { if (x < 0 || y < 0 || x >= w || y >= h) return true; const j = y * w + x; return !o.on[j] || (!inner[j] && !dark(j)); };
  const on = Uint8Array.from(o.on, (v, j) => {
    if (!v || inner[j]) return v; const x = j % w; const y = (j - x) / w;
    for (let b = -1; b <= 1; b += 1) for (let a = -1; a <= 1; a += 1) if (out(x + a, y + b)) return 0;
    return 1;
  });
  return { ...o, on };
}

/** The widest gap (pixels at the outline's own size) a dreamed home's outline closes: a reed clump is one stroke, not a row of blades. */
export const OUTLINE_GAP = 1;

/**
 * A home's outline, about `most` pixels on its long side, from its page's part masks: the shape of
 * its big parts (each a twentieth of the page's area or more: a burrow, a trunk, a crown, a mound,
 * not a stray leaf or acorn), whole also where other parts lie over them, cut at four times the
 * size with gaps up to `gap` pixels (at `most`) closed (closeGaps) and the holes in it filled, and
 * shrunk to `most` (a pixel is in where half or more of what it covers is); then { w, h, data } cut to that shape's box, data 1 on each pixel of the shape with a
 * pixel outside it next to it (left, right, above or below; the box's edge counts as outside).
 */
export function homeOutline(t, most = 14, gap = OUTLINE_GAP) {
  const K = 4; const m = partMasks(t, most * K); const { w, h, owner } = m;
  const area = (f) => f.reduce((n, v) => n + (v ? 1 : 0), 0);
  const all = area(owner); const big = m.parts.filter((p) => area(p.fill) * 20 >= all);
  let solid = new Uint8Array(w * h); for (const p of big) for (let j = 0; j < solid.length; j += 1) if (p.fill[j]) solid[j] = 1;
  if (gap) solid = closeGaps(solid, w, h, Math.ceil((gap * K) / 2));
  const out = fillHoles(solid, w, h).map((v) => 1 - v);   // the outside: pixels off the shape reached from the edge
  const sw = Math.ceil(w / K); const sh = Math.ceil(h / K); const shape = new Uint8Array(sw * sh);
  for (let y = 0; y < sh; y += 1) for (let x = 0; x < sw; x += 1) {
    let n = 0; let cells = 0;
    for (let v = y * K; v < Math.min(h, y * K + K); v += 1) for (let u = x * K; u < Math.min(w, x * K + K); u += 1) { cells += 1; if (!out[v * w + u]) n += 1; }
    shape[y * sw + x] = n * 2 >= cells ? 1 : 0;
  }
  const inside = (x, y) => x >= 0 && y >= 0 && x < sw && y < sh && shape[y * sw + x] > 0;
  let x0 = sw; let y0 = sh; let x1 = -1; let y1 = -1;
  for (let y = 0; y < sh; y += 1) for (let x = 0; x < sw; x += 1) if (inside(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) return { w: 0, h: 0, data: new Uint8Array(0) };
  const W = x1 - x0 + 1; const H = y1 - y0 + 1; const data = new Uint8Array(W * H);
  for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) if (inside(x, y) && !(inside(x - 1, y) && inside(x + 1, y) && inside(x, y - 1) && inside(x, y + 1))) data[(y - y0) * W + x - x0] = 1;
  return { w: W, h: H, data };
}

/**
 * The look of a page nobody colored (a wild visitor): every part paper white, for a live puppet
 * (craftshow.js livePuppet), which inks the outlines and the page's lines as the page prints them.
 * m: partMasks(t, long), the page cut at the puppet's size.
 */
export function paperLook(m) {
  return { w: m.w, h: m.h, pal: m.parts.map(() => PAPER), px: Uint8Array.from(m.owner) };
}
