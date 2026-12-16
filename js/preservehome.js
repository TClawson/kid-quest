// The pure parts of moving in and of wild visitors in Oak Hollow (craftpreserve.js shows them): where
// an animal stands in its home's doorway in the panel, the small outline of a home that an animal
// camping by its ghost dreams of (preservedecor.js paintHomeBubble), and the paper-white look of a
// visitor whose page is not colored yet. No DOM; positions are panel pixels.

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
 * A home's outline, about `most` pixels on its long side, from its page's part masks: the shape of
 * its big parts (each a twentieth of the page's area or more: a burrow, a trunk, a crown, a mound,
 * not a stray leaf or acorn), whole also where other parts lie over them, cut at four times the
 * size with the holes in it filled and shrunk to `most` (a pixel is in where half or more of what it
 * covers is); then { w, h, data } cut to that shape's box, data 1 on each pixel of the shape with a
 * pixel outside it next to it (left, right, above or below; the box's edge counts as outside).
 */
export function homeOutline(t, most = 14) {
  const K = 4; const m = partMasks(t, most * K); const { w, h, owner } = m;
  const area = (f) => f.reduce((n, v) => n + (v ? 1 : 0), 0);
  const all = area(owner); const big = m.parts.filter((p) => area(p.fill) * 20 >= all);
  const solid = new Uint8Array(w * h); for (const p of big) for (let j = 0; j < solid.length; j += 1) if (p.fill[j]) solid[j] = 1;
  const out = new Uint8Array(w * h); const stack = [];   // the outside: pixels off the shape reached from the edge
  for (let x = 0; x < w; x += 1) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y += 1) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const j = stack.pop(); if (out[j] || solid[j]) continue;
    out[j] = 1; const x = j % w;
    if (x > 0) stack.push(j - 1); if (x < w - 1) stack.push(j + 1); if (j >= w) stack.push(j - w); if (j < w * (h - 1)) stack.push(j + w);
  }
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
