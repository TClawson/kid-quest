// Islands in a sea: the Florida Keys' ground plan. Most villages have a band of water across the
// land; the Keys are the other way round. A water with isles (villagemaps.js) is wet everywhere
// but on them, and isleDepth() says how far out from the nearest shore a point is, so the
// painter, the walkers and the boat all read the same coast.
//
// An isle is a list of ovals [x, y, rx, ry] melted together, with a wavy edge.

import { vnoise } from './pixelkit.js';

const PAD = { x: 24, top: 120, bottom: 40 };
const fields = new WeakMap();

/** How far out from an isle's shore (x, y) is; below zero on the isle. */
function outOf(blobs, x, y) {
  let best = Infinity;
  for (const [cx, cy, rx, ry] of blobs) {
    const dx = (x - cx) / rx; const dy = (y - cy) / ry; const q = Math.hypot(dx, dy);
    // the way to the oval's edge along the ray from its middle
    const d = q < 0.001 ? -Math.min(rx, ry) : Math.hypot(x - cx, y - cy) * (1 - 1 / q);
    // soft where two ovals meet, so there are no sharp coves
    const k = 14; const h = Math.max(k - Math.abs(best - d), 0) / k;
    best = best === Infinity ? d : Math.min(best, d) - (h * h * k) / 4;
  }
  return best;
}

function fieldOf(wa) {
  let f = fields.get(wa);
  if (f) return f;
  const w = 448 + PAD.x * 2; const h = wa.H + PAD.top + PAD.bottom;
  const d = new Float32Array(w * h); const which = new Int8Array(w * h);
  for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) {
    const x = i - PAD.x; const y = j - PAD.top;
    let best = Infinity; let k = -1;
    wa.isles.forEach((s, n) => { const v = outOf(s.blobs, x, y); if (v < best) { best = v; k = n; } });
    const wave = best > 60 ? 0 : (vnoise(x, y, 34, 5) - 0.5) * 15 + (vnoise(x, y, 11, 6) - 0.5) * 4;
    d[j * w + i] = best + wave; which[j * w + i] = k;
  }
  f = { w, h, d, which };
  fields.set(wa, f);
  return f;
}
const at = (f, x, y) => Math.max(0, Math.min(f.h - 1, Math.round(y) + PAD.top)) * f.w + Math.max(0, Math.min(f.w - 1, Math.round(x) + PAD.x));

/** How far out in the water a point is (above zero), or how far up on land (below zero). */
export const isleDepth = (wa, x, y) => { const f = fieldOf(wa); return f.d[at(f, x, y)]; };
/** The isle a point is on, or the nearest one: its entry in wa.isles. */
export const isleAt = (wa, x, y) => { const f = fieldOf(wa); return wa.isles[f.which[at(f, x, y)]]; };
