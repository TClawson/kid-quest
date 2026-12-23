// "Who lives here" under Oak Hollow's panel (craftpreserve.js): a tile for each Oak Hollow page in
// the rack's order (page number), alive (its living picture, a still frame, in color) or not yet
// (a paper-white silhouette of its parts), how many are alive, and one hint line picked by the
// state. Pure but for the pictures, which need the kept art (craftstore.js) and are cached.

import { PAGES, pageFor } from './craftpages.js';
import { partMasks, PAPER } from './craftpage.js';
import { CRAFT_LOOK, LIVE_LONG } from './craftrules.js';
import { homeFrames } from './craftrig.js';
import { drawLive } from './craftlive.js';
import { heldArt } from './craftstore.js';
import { isAlive, lookFor } from './craftalive.js';

/** The strip: { tiles: [{ id, kind, alive, away }], alive (how many), line }. alive: alive for the kid and its picture held here (here(id)); away: alive, its picture on another tablet. zone: 'reef' for Coral Cove's (cove.js). */
export function stripOf(kid, pages = PAGES, here = () => true, zone = 'oak') {
  const tiles = pages.filter((p) => p.zone === zone).sort((a, b) => a.n - b.n).map((p) => {
    const on = isAlive(kid, p.id); const held = Boolean(here(p.id));
    return { id: p.id, kind: p.kind, alive: on && held, away: on && !held };
  });
  const n = tiles.filter((t) => t.alive).length;
  return { tiles, alive: n, line: `${n} of ${tiles.length} alive in ${zone === 'reef' ? 'Coral Cove' : 'Oak Hollow'}` };
}

export const HINTS = {
  den: 'Color the den page and it will stand here.',
  owl: 'Come back after dark: someone stays awake.',
  tap: 'Tap an animal to see its card.',
  bed: 'Shh, they are sleeping. Tap softly to see a card.',
};
/** The hint line. o: animals (how many live here), perch (how many of them perch), den (the den stands colored), bed (bedtime), night (the night panel), visit (a sibling's preserve: only how to look). '' for none. */
export function hintOf({ animals = 0, perch = 0, den = false, bed = false, night = false, visit = false } = {}) {
  if (!animals) return den || visit ? '' : HINTS.den;
  if (visit) return bed && animals > perch ? HINTS.bed : HINTS.tap;
  if (bed && animals > perch) return HINTS.bed;
  return perch && !night ? HINTS.owl : HINTS.tap;
}

/** What a tap on a tile not alive here says. */
export function tileLine(id, away) {
  const name = pageFor(id).name.split(' ').pop().toLowerCase();
  return away ? `The ${name} lives on another tablet.` : `Color the ${name} page, then bring it to life at the camera.`;
}

/** The opaque box of RGBA frames laid on one another: [x0, y0, x1, y1] (x1 -1 when there is none). */
export function opaqueBox(frames) {
  let x0 = Infinity; let y0 = Infinity; let x1 = -1; let y1 = -1;
  for (const f of frames) for (let j = 3, k = 0; j < f.data.length; j += 4, k += 1) if (f.data[j]) { const x = k % f.w; const y = (k - x) / f.w; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
}
const over = (a, b) => { const data = new Uint8ClampedArray(a.data); for (let i = 0; i < data.length; i += 4) if (b.data[i + 3]) data.set(b.data.subarray(i, i + 4), i); return { w: a.w, h: a.h, data }; };
function cut(f) {
  const [x0, y0, x1, y1] = opaqueBox([f]); if (x1 < 0) return null;
  const w = x1 - x0 + 1; const h = y1 - y0 + 1; const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) data.set(f.data.subarray(4 * ((y + y0) * f.w + x0), 4 * ((y + y0) * f.w + x1 + 1)), 4 * y * w);
  return { w, h, data };
}

const kept = new Map();   // kid, page, revision (or the silhouette) to a picture
/** A tile's picture, `long` pixels long and cut to its opaque box ({ w, h, data } or null): the living picture when alive (live: the animal's live puppet of that size, craftshow.js livePuppet), else a silhouette. */
export function tilePicture(kid, id, alive, live = null, long = LIVE_LONG) {
  const row = alive ? heldArt(kid.id, id) : null;
  const key = row ? `${kid.id}|${id}|${row.rev}|${CRAFT_LOOK}|${long}` : `pale|${id}|${long}`;
  if (!kept.has(key)) {
    let f = null;
    try {
      const t = pageFor(id, row?.doc.n);
      if (row && t.kind === 'home') { const h = homeFrames(lookFor(row.doc, t), t, long); f = h.back && h.front ? over(h.back, h.front) : h.back || h.front; } else if (row) f = drawLive(live); else {
        const m = partMasks(t, long); const data = new Uint8ClampedArray(m.w * m.h * 4); const paper = [1, 3, 5, 7].map((i) => (i < 7 ? parseInt(PAPER.slice(i, i + 2), 16) : 255));
        m.owner.forEach((o, j) => { if (o) data.set(paper, 4 * j); });
        f = { w: m.w, h: m.h, data };
      }
    } catch { f = null; }
    kept.set(key, f && cut(f));
  }
  return kept.get(key);
}
