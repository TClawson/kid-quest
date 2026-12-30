// The village's own trees, flowers and critters (familygarden.js says what has grown; the
// village draws them). Each map grows its own: fruit trees and wildflowers in the Forest
// Village, palms and hibiscus on the beach, a coral reef over bare rock under the sea, glowing
// crystal gardens on the moon, roses and topiary at the castle, tree ferns and ember flowers on
// the volcano, flowering giants and orchids in the rainforest, blossom trees in every colour in
// Rainbow Land, star blossoms and comet-tail trees in the golden galaxy, and spruce, hemlock,
// birch and fireweed by the Alaskan fjord, cottonwoods, palo verdes, Joshua trees and
// saguaros in the Wild West, and maples, ponderosas, redbuds and dripping hanging gardens in Zion Canyon, and scarlet poincianas, bent palms and sea grapes in the Florida Keys.
//
// Drawn in each map's own style B "soft storybook" (see meadowart.js): one art pixel per village
// pixel, warm hue-shifted ramps lit from the top left, selective outlines (each thing edged in a
// darker shade of its own colour, the ink line only where it meets the ground) and soft shadows.
//
//   treeArt(mapId, spot, stage, wilt)          stage 0 sapling .. 5 grand; wilt 0..3
//   flowerArt(mapId, kind, stage, wilt, age, v) kind 0..3; stage 0 sprout, 1 leaves, 2 bud, 3 bloom;
//                                               age 0..6 days in bloom (5, 6 a little past its best);
//                                               v: any number (a spot index) for a different clump
//   critterArt(mapId, which, frame, v)          which: an id from CRITTERS[mapId] (or its index);
//                                               v: a colour variant (0 .. variants - 1)
//
// Each returns a canvas (shared and cached: never draw on it) with its anchor at c.ax, c.ay:
// draw it at (x - c.ax, y - c.ay). Plants and walking or sitting critters are anchored at their
// feet (sort them with the buddy by that y); flying and swimming critters at their middle.
// Critters face right (flip them to go left).
//
// A spot's tree is always the same kind and look (its number picks them), so bloomspots.js
// could be chosen with each spot's grown tree measured. Grown trees are about 24-48 px wide and
// 23-61 tall above their foot (glows and sparkles a little more); flower clumps about 10-22 by
// 8-17; critters 3-21 px.

import { ramp, mix, h2, vnoise, bayer, Buf, grid, inEll, clamp, line, hexRgb, pixelBuffer, lostCanvas, keepMarked } from './pixelkit.js';

// ---------- the maps' inks and ground shadows ----------

const MAP = {
  'bg-meadow': { ink: '#3b2235', shade: '42,24,56' },
  'bg-sunset': { ink: '#3b2235', shade: '110,60,80' },
  'bg-ocean': { ink: '#142038', shade: '14,28,64' },
  'bg-space': { ink: '#181830', shade: '20,18,44' },
  'bg-castle': { ink: '#2e2238', shade: '42,24,56' },
  'bg-volcano': { ink: '#2e2238', shade: '18,10,20' },
  'bg-rainforest': { ink: '#2e2238', shade: '8,22,20' },
  'bg-rainbow': { ink: '#3a2850', shade: '70,50,130' },
  'bg-galaxy': { ink: '#140c2c', shade: '8,4,24' },
  'bg-fjord': { ink: '#2e2238', shade: '20,30,56' },
  'bg-west': { ink: '#2a1a26', shade: '60,24,40' },
  'bg-zion': { ink: '#2a1a26', shade: '44,30,50' },
  'bg-keys': { ink: '#2c2140', shade: '24,40,70' },
  'bg-pirate': { ink: '#241a34', shade: '56,36,46' },
};
const mapOf = (id) => (MAP[id] ? id : 'bg-meadow');

// each map's art registers itself in these (see each map's section)
const TREES = {};
const FLOWERS = {};
const CRITTERS_ART = {};
/**
 * Each map's critters: { id, frames, size: [w, h] (its solid pixels, shadow and glow left out, the
 * most over its frames and colours: test/smoke/village-bloom.mjs checks it), moves: 'walk' | 'fly' |
 * 'swim' | 'sit', level: the critterLevel (1..4) they first come out at, variants: colour variants }.
 */
export const CRITTERS = {};

// ---------- the kit ----------

// outline kinds: no outline at all, ink under things that stand on the ground
const NOLINE = new Set(['glow', 'fx', 'ground', 'spark', 'water', 'glass', 'stem']);
const GROUNDED = new Set(['wood', 'stake', 'stone', 'rock', 'pot', 'shell', 'body', 'metal']);
const LIVING = new Set(['leaf', 'frond', 'fl', 'fruit', 'moss', 'coral', 'crys', 'floss', 'vine', 'cloud', 'neb', 'stem']);

function edger(ink) {
  const cache = new Map();
  return (tag, side) => {
    if (!tag) return null;
    const [k, c] = String(tag).split(':');
    if (NOLINE.has(k) || !c || c[0] !== '#') return null;
    const key = `${k}|${c}|${side}`;
    let v = cache.get(key);
    if (v === undefined) {
      if (side === 'bottom') v = GROUNDED.has(k) ? ink : mix(c, ink, 0.6);
      else if (side === 'right') v = mix(c, ink, 0.5);
      else v = mix(c, ink, side === 'left' ? 0.4 : 0.34);
      cache.set(key, v);
    }
    return v;
  };
}
const EDGERS = {};
const edgeOf = (map) => EDGERS[map] || (EDGERS[map] = edger(MAP[map].ink));

const tg = (k, c) => `${k}:${c}`;
const kindOf = (t) => String(t || '').split(':')[0];

function makeCanvas(w, h) {
  if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  return new OffscreenCanvas(w, h);
}

/**
 * A sprite being drawn: a Buf for the solid art (outlined when done) and an `under` list of
 * see-through pixels drawn first (shadows on the ground, glows). Coordinates are local, with
 * the anchor at (ax, ay).
 */
class Sprite {
  constructor(map, w, h, ax, ay, pad = 3) { this.map = map; this.b = new Buf(w, h, pad); this.under = []; this.over = []; this.ax = ax; this.ay = ay; }
  set(x, y, c, t) { this.b.set(x, y, c, t); }
  get(x, y) { return this.b.get(x, y); }
  kind(x, y) { return kindOf(this.b.tag(x, y)); }
  /** A soft shadow on the ground. */
  shadow(cx, cy, rx, ry, a = 0.22) {
    const s = MAP[this.map].shade;
    for (let y = Math.floor(cy - ry); y <= cy + ry; y += 1) for (let x = Math.floor(cx - rx); x <= cx + rx; x += 1) {
      const d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2;
      if (d <= 1) this.under.push([x, y, `rgba(${s},${(d < 0.45 ? a : a * 0.55).toFixed(3)})`]);
    }
  }
  /** A soft glow, dithered, strongest in the middle (under: on the ground; over: in the air, over the art). */
  glow(cx, cy, rx, ry, c, k = 0.4, over = false) {
    const [r, g, b] = hexRgb(c);
    for (let y = Math.floor(cy - ry); y <= cy + ry; y += 1) for (let x = Math.floor(cx - rx); x <= cx + rx; x += 1) {
      const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry);
      if (d >= 1) continue;
      const a = (1 - d) * k;
      if (bayer(x, y) > a * 2.2) continue;
      (over ? this.over : this.under).push([x, y, `rgba(${r},${g},${b},${Math.min(0.6, a + 0.12).toFixed(3)})`]);
    }
  }
  /** Outline (style B), smooth the curves, and make the canvas. */
  finish(o = {}) {
    const b = this.b;
    const ink = MAP[this.map].ink;
    b.outline(o.outline || edgeOf(this.map));
    const soft = new Set();
    b.each((x, y) => { const t = b.tag(x, y); if (t && !String(t).endsWith(':edge') && (o.soften || ['leaf', 'fl', 'coral', 'floss', 'cloud', 'fruit']).includes(kindOf(t))) soft.add(t); });
    if (soft.size) b.soften((c) => mix(c, ink, 0.22), [...soft]);
    if (o.after) o.after(this);
    return render(b, this.under, this.over, this.ax, this.ay);
  }
}

function render(b, under, over, ax, ay) {
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  const grow = (x, y) => { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; };
  b.each((x, y) => { if (b.get(x, y)) grow(x, y); });
  under.forEach(([x, y]) => grow(x, y));
  over.forEach(([x, y]) => grow(x, y));
  if (x1 < x0) { x0 = ax; y0 = ay; x1 = ax; y1 = ay; }
  const w = x1 - x0 + 1; const h = y1 - y0 + 1;
  const pb = pixelBuffer(w, h);
  under.forEach(([x, y, c]) => pb.px(x - x0, y - y0, c));
  b.each((x, y) => { const c = b.get(x, y); if (c) pb.px(x - x0, y - y0, c); });
  over.forEach(([x, y, c]) => pb.px(x - x0, y - y0, c));
  const cv = makeCanvas(w, h);
  pb.put(cv.getContext('2d'));
  cv.ax = ax - x0; cv.ay = ay - y0;
  return cv;
}

// ---------- colour ----------

const lum = (c) => { const [r, g, b] = hexRgb(c); return (0.3 * r + 0.59 * g + 0.11 * b) / 255; };
const gray = (c) => { const v = Math.round(lum(c) * 255).toString(16).padStart(2, '0'); return `#${v}${v}${v}`; };
/** Duller: less colour, a little toward the map's tired tint, a little darker. */
function dull(c, k, tint) {
  if (!c || c[0] !== '#' || c.length !== 7) return c;
  let d = mix(c, gray(c), Math.min(0.7, 0.2 * k));
  d = mix(d, tint, 0.09 * k);
  return mix(d, '#201828', 0.03 * k);
}
// how each map's living things look when the family has slipped: the colour fades toward this tint,
// and a few leaves turn these browns (dark .. light)
const TIRED = {
  'bg-meadow': { tint: '#a08a5a', brown: ['#6a4430', '#94602e', '#c08a3a', '#dcb05a'] },
  'bg-sunset': { tint: '#b09468', brown: ['#6e4a34', '#9a6c3c', '#c49450', '#e0bc78'] },
  'bg-ocean': { tint: '#e0dcd0', brown: ['#9a9488', '#bcb6a8', '#d8d2c4', '#f0ece2'] }, // coral bleaches
  'bg-space': { tint: '#7a7890', brown: ['#3e3c52', '#5a586e', '#7a788c', '#9c9aac'] }, // the glow goes out
  'bg-castle': { tint: '#a08a5a', brown: ['#6a4430', '#94602e', '#c08a3a', '#dcb05a'] },
  'bg-volcano': { tint: '#7a6a60', brown: ['#4a3830', '#6a4e3c', '#8e6e50', '#b09070'] }, // back to ash
  'bg-rainforest': { tint: '#8a8050', brown: ['#5a3a26', '#86582c', '#ae7c36', '#cca04a'] },
  'bg-rainbow': { tint: '#b4aec0', brown: ['#8a8098', '#a49cb2', '#c0b8cc', '#dcd6e4'] }, // the colour washes out
  'bg-galaxy': { tint: '#4a4460', brown: ['#2a2440', '#3e3858', '#56506e', '#726c88'] }, // the stars dim
  'bg-fjord': { tint: '#8a8468', brown: ['#5a3e30', '#845a30', '#aa7a38', '#c89c50'] }, // needles rust
  'bg-west': { tint: '#b4966a', brown: ['#6a4430', '#94602e', '#c08a3a', '#dcb05a'] }, // sun-scorched
  'bg-zion': { tint: '#ac9660', brown: ['#6e4430', '#9a602e', '#c48a3a', '#e0b45e'] },
  'bg-keys': { tint: '#b8a078', brown: ['#6e4a3c', '#9a6a40', '#c49450', '#e4c07c'] }, // burned by the salt
  'bg-pirate': { tint: '#b89a70', brown: ['#6a4234', '#9a6840', '#c8944c', '#e6c078'] },
};

/** Wilt the living parts of a sprite: duller colour, a few leaves browning, petals dropping at 2 and 3. */
function wither(s, wilt, seed = 0) {
  if (!wilt) return;
  const T = TIRED[s.map];
  const b = s.b;
  const brownAt = [0, 0.04, 0.08, 0.13][wilt];
  b.each((x, y) => {
    const t = b.tag(x, y); const k = kindOf(t);
    if (!LIVING.has(k)) return;
    let c = b.get(x, y);
    if ((k === 'fl') && wilt >= 2 && h2(x, y, seed + 31) < (wilt - 1) * 0.13) { b.del(x, y); return; }
    c = dull(c, wilt, T.tint);
    if ((k === 'leaf' || k === 'frond' || k === 'vine' || k === 'moss' || k === 'coral' || k === 'floss' || k === 'neb') && h2(Math.floor((x + 9) / 2), Math.floor((y + 9) / 2), seed + 37) < brownAt) c = T.brown[clamp(Math.floor(lum(c) * 5), 0, 3)];
    b.set(x, y, c);
  });
  // glows fade
  s.under = s.under.filter(([, , c]) => !c.startsWith('rgba(') || c.startsWith(`rgba(${MAP[s.map].shade}`) || wilt < 2);
  s.over = wilt >= 2 ? [] : s.over;
}

// ---------- shapes ----------

/**
 * A leafy crown of round clumps (later clumps in front), lit from the top left, with a line of
 * shade under each front clump so the leaves look bunched. P: a 7-colour ramp, dark .. light.
 */
function leafMass(s, clumps, P, o = {}) {
  const tag = tg(o.kind || 'leaf', P[3]); const seed = o.seed || 0; const wob = o.wob ?? 1.1;
  const xs = clumps.flatMap(([cx, , r]) => [cx - r, cx + r]); const ys = clumps.flatMap(([, cy, r]) => [cy - r, cy + r]);
  const gx0 = Math.floor(Math.min(...xs) - 2); const gx1 = Math.ceil(Math.max(...xs) + 2); const gy0 = Math.floor(Math.min(...ys) - 2); const gy1 = Math.ceil(Math.max(...ys) + 2);
  const gcx = (gx0 + gx1) / 2; const gcy = (gy0 + gy1) / 2; const gR = Math.max(4, (gx1 - gx0) / 2);
  const sq = o.squash || 1;
  const inside = (i, x, y) => { const [cx, cy, r] = clumps[i]; const rr = r + (vnoise(x, y, 3, seed + i) - 0.5) * wob; return ((x + 0.5 - cx) / rr) ** 2 + ((y + 0.5 - cy) / (rr * sq)) ** 2 <= 1; };
  const front = (x, y) => { for (let i = clumps.length - 1; i >= 0; i -= 1) if (inside(i, x, y)) return i; return -1; };
  for (let y = gy0; y <= gy1; y += 1) {
    for (let x = gx0; x <= gx1; x += 1) {
      const k = front(x, y);
      if (k < 0) continue;
      if (o.skip && o.skip(x, y)) continue;
      const [cx, cy, r] = clumps[k];
      const l = -(((x + 0.5 - cx) / r) * 0.6 + ((y + 0.5 - cy) / (r * sq)) * 0.8);
      const g = -(((x + 0.5 - gcx) / gR) * 0.45 + ((y + 0.5 - gcy) / gR) * 0.7);
      const v = l * 0.55 + g * 0.6 + (bayer(x, y) - 0.5) * 0.18;
      let i = v > 0.78 ? 5 : v > 0.36 ? 4 : v > -0.12 ? 3 : v > -0.55 ? 2 : 1;
      // the shade under a clump in front
      const above = front(x, y - 1); const above2 = front(x, y - 2);
      if (above > k) i = Math.min(i, 1);
      else if (above2 > k && above2 !== front(x, y + 1)) i = Math.min(i, 2);
      if (i >= 4 && h2(x, y, seed + 5) > 0.95) i = 6;
      else if (i === 3 && h2(x, y, seed + 6) < 0.06) i = 2;
      // a thinning crown: leaves gone from its edge
      if (o.thin && h2(x, y, seed + 8) < o.thin * 0.12 && (front(x, y - 2) < 0 || front(x - 2, y) < 0 || front(x + 2, y) < 0 || front(x, y + 2) < 0)) continue;
      s.set(x, y, P[i], tag);
    }
  }
}

/** A tapering trunk from (x, yBot) up to yTop, lit on the left, with bark marks and a root flare. */
function trunk(s, x, yTop, yBot, wTop, wBot, BK, o = {}) {
  const tag = tg(o.kind || 'wood', BK[3]); const lean = o.lean || 0; const seed = o.seed || 0;
  for (let y = yTop; y <= yBot; y += 1) {
    const t = (y - yTop) / Math.max(1, yBot - yTop);
    const flare = o.roots ? Math.max(0, (t - 0.72) / 0.28) ** 2 * o.roots : 0;
    const half = (wTop + (wBot - wTop) * t) / 2 + flare;
    const cx = x + lean * (1 - t) ** 1.5;
    for (let xx = Math.floor(cx - half + 0.5); xx < cx + half - 0.01; xx += 1) {
      const u = (xx + 0.5 - cx) / Math.max(0.5, half);
      let i = u < -0.5 ? 5 : u < 0.05 ? 4 : u < 0.55 ? 3 : 2;
      if (half > 1.6 && (xx * 3 + Math.floor((y + seed) / 3) * 5) % 7 === 0) i -= 1;
      if (half > 2.5 && h2(xx, y, seed + 9) < 0.06) i = 1;
      s.set(xx, y, BK[clamp(i, 1, 6)], tag);
    }
  }
}

/** A branch: a line from (x0, y0) to (x1, y1), w thick, in bark colours. */
function branch(s, x0, y0, x1, y1, w, BK, kind = 'wood') {
  const tag = tg(kind, BK[3]);
  line(x0, y0, x1, y1, (x, y, t) => {
    const ww = Math.max(1, Math.round(w * (1 - t * 0.5)));
    for (let d = 0; d < ww; d += 1) s.set(x + d - Math.floor(ww / 2), y, BK[d === 0 && ww > 1 ? 5 : d === ww - 1 && ww > 1 ? 2 : 4], tag);
  });
}

/** Little grids into a sprite. */
const dab = (s, x, y, rows, pal, tag) => grid((xx, yy, c) => s.set(xx, yy, c, tag), x, y, rows, pal);

/**
 * Picks points over a crown on a jittered grid (deterministic), for fruit and blossoms: fn(x, y, k)
 * for each point where test(x, y) holds. Light falls on the top left, so `lit` keeps to it.
 */
function sprinkle(box, step, seed, test, fn) {
  const [x0, y0, x1, y1] = box; let k = 0;
  for (let gy = y0; gy <= y1; gy += step) for (let gx = x0 + ((Math.floor((gy - y0) / step) % 2) * step) / 2; gx <= x1; gx += step) {
    const x = Math.round(gx + (h2(gx, gy, seed) - 0.5) * step * 0.8); const y = Math.round(gy + (h2(gy, gx, seed + 1) - 0.5) * step * 0.8);
    if (test(x, y)) { fn(x, y, k); k += 1; }
  }
}
const crownBox = (clumps) => [Math.min(...clumps.map((c) => c[0] - c[2])), Math.min(...clumps.map((c) => c[1] - c[2])), Math.max(...clumps.map((c) => c[0] + c[2])), Math.max(...clumps.map((c) => c[1] + c[2]))].map(Math.round);
const isKind = (s, k) => (x, y) => s.kind(x, y) === k;

/** Clumps for a crown of half-width R centred at (cx, cy), from a template in units of R. */
const clumpsOf = (tpl, cx, cy, R, droop = 0, flip = 1) => tpl.map(([u, v, r]) => [cx + u * R * flip * (1 + droop * 0.03), cy + v * R + droop * R * 0.1 * (0.5 + Math.abs(u) * 1.2) * (v > -0.3 ? 1 : 0.75), r * R * (1 - droop * 0.04)]);

// crown templates (u, v, r in units of the crown's half-width), back to front
const ROUND = [[0, -0.42, 0.5], [-0.5, -0.12, 0.46], [0.52, -0.1, 0.46], [-0.28, -0.58, 0.38], [0.3, -0.56, 0.38], [0, 0.02, 0.55], [-0.62, 0.28, 0.36], [0.62, 0.3, 0.36], [-0.24, 0.36, 0.44], [0.26, 0.38, 0.42]];
const OVAL = [[0, -0.72, 0.42], [-0.34, -0.4, 0.44], [0.36, -0.42, 0.42], [0, -0.2, 0.5], [-0.5, 0.1, 0.42], [0.5, 0.12, 0.42], [-0.18, 0.34, 0.44], [0.24, 0.36, 0.42], [0, -0.92, 0.28]];
const WIDE = [[-0.3, -0.36, 0.42], [0.34, -0.38, 0.4], [-0.66, -0.02, 0.36], [0.68, 0, 0.34], [0, -0.1, 0.5], [-0.42, 0.22, 0.4], [0.44, 0.24, 0.4], [0, 0.3, 0.42]];
const SMALL = [[0, -0.3, 0.62], [-0.42, 0.12, 0.5], [0.44, 0.14, 0.48], [0, 0.26, 0.55]];
const TINY = [[0, -0.1, 0.8], [-0.45, 0.25, 0.5], [0.45, 0.28, 0.48]];

// growth: crown half-width, trunk height (foot to the crown's bottom) and width, by stage
const GROW = { R: [0, 5, 8, 11.5, 15, 19], th: [0, 5, 7, 9, 11, 13], tw: [1, 2, 3, 4, 5, 7] };

/** A sapling tied to a little stake, in a ring of fresh soil (stage 0 of a broadleaf tree). o: { BK, P, soil, wilt, tie, stake } */
function sapling(s, fx, fy, o) {
  const { BK, P, soil } = o;
  if (soil) {
    for (let y = fy - 1; y <= fy + 1; y += 1) for (let x = fx - 5; x <= fx + 5; x += 1) if (inEll(x, y, fx + 0.5, fy + 0.5, 5.2, 1.6)) s.set(x, y, Math.abs(x - fx) > 3 || y > fy ? soil[1] : soil[2], 'ground');
    s.set(fx - 1, fy - 1, soil[3], 'ground'); s.set(fx + 2, fy, soil[0], 'ground');
  }
  // the stake and its tie
  const SK = o.stake || ['#a8763e', '#c49060', '#e8c48a'];
  if (o.stake !== false) for (let y = fy - 12; y <= fy; y += 1) s.set(fx + 3, y, y === fy - 12 ? SK[2] : SK[1], tg('stake', SK[0]));
  const droop = o.wilt || 0;
  for (let y = fy - 9; y <= fy; y += 1) s.set(fx + (y < fy - 6 && droop > 1 ? 1 : 0), y, BK[y < fy - 4 ? 5 : 4], tg('wood', BK[3]));
  if (o.stake !== false) { s.set(fx + 1, fy - 6, o.tie || '#e8505a', 'fx'); s.set(fx + 2, fy - 6, o.tie || '#e8505a', 'fx'); }
  const top = droop > 1 ? fx + 1 : fx;
  const lf = tg('leaf', P[3]);
  [[-1, -4, -1], [1, -6, 1], [-1, -8, -1], [1, -9, 1]].forEach(([dx, dy, dir]) => {
    const yy = fy + dy + (droop > 0 ? 1 : 0);
    const x0 = (dy < -6 ? top : fx) + dx;
    s.set(x0, yy, P[4], lf); s.set(x0 + dir, yy + (droop ? 1 : 0), P[droop > 1 ? 2 : 3], lf);
  });
  s.set(top, fy - 10 + (droop > 1 ? 1 : 0), P[5], lf);
  s.shadow(fx + 1, fy + 1, 4, 1.2, 0.16);
}

/**
 * A broadleaf tree grown to a stage: a trunk (roots at 4 and 5, branches from 3) under a crown of
 * clumps. o: { P: leaf ramp, BK: bark ramp, soil, tpl (the crown's template from stage 3), ry
 * (how tall the crown is for its width), Rk (crown size), th (extra trunk), crownKind, stake,
 * crownP (the crown's colours instead of P), trunkKind }. Returns where the crown is, for the
 * fruit and blossom, or null for a sapling.
 */
function roundTree(s, stage, wilt, v, o) {
  const fx = 40; const fy = 80; const flip = v % 2 ? -1 : 1;
  const { P, BK } = o;
  if (stage === 0) { (o.sapling || sapling)(s, fx, fy, { BK, P, soil: o.soil, wilt, stake: o.stake, tie: o.tie }); return null; }
  const R = GROW.R[stage] * (o.Rk || 1);
  const th = GROW.th[stage] + (o.th || 0) * (stage / 5); const tw = GROW.tw[stage] * (o.tw || 1);
  const tpl = stage === 1 ? TINY : stage === 2 ? SMALL : (o.tpl || ROUND);
  const ry = o.ry || 0.86;
  const cy = fy - th - R * ry * 0.78;
  const lean = (h2(v, stage, 3) - 0.5) * 2 * (stage > 2 ? 1 : 0);
  s.shadow(fx + 2, fy, R * 0.85 + 2, 2.4 + stage * 0.3, 0.2);
  if (o.trunk) o.trunk(fx, fy, cy, R, tw, flip); else {
    trunk(s, fx, Math.round(cy), fy, Math.max(1, tw - 1.5), tw, BK, { roots: stage >= 4 ? stage - 2 : 0, lean, seed: v, kind: o.trunkKind });
    if (stage >= 3) {
      branch(s, fx, Math.round(cy + R * 0.3), Math.round(fx - R * 0.5 * flip), Math.round(cy - R * 0.2), Math.max(1, tw - 3), BK, o.trunkKind);
      branch(s, fx, Math.round(cy + R * 0.2), Math.round(fx + R * 0.45 * flip), Math.round(cy - R * 0.3), Math.max(1, tw - 3), BK, o.trunkKind);
    }
  }
  if (stage === 1 && o.stake !== false) { const SK = o.stake || ['#a8763e', '#c49060', '#e8c48a']; for (let y = fy - 12; y <= fy; y += 1) s.set(fx + 4, y, y === fy - 12 ? SK[2] : SK[1], tg('stake', SK[0])); s.set(fx + 2, fy - 6, o.tie || '#e8505a', 'fx'); s.set(fx + 3, fy - 6, o.tie || '#e8505a', 'fx'); }
  const clumps = clumpsOf(tpl, fx + lean * 0.5, cy, R, wilt, flip);
  const CP = (o.crownP && o.crownP(stage)) || P;
  const kind = (o.crownKind && o.crownKind(stage)) || 'leaf';
  leafMass(s, clumps, CP, { seed: v * 7 + stage, squash: ry, kind, thin: wilt });
  const box = crownBox(clumps);
  const inCrown = (x, y) => { const k = s.kind(x, y); return (k === kind) && s.get(x, y - 2) && s.get(x - 1, y) && s.get(x + 1, y); };
  const keep = (k) => h2(k, stage, 91) > wilt * 0.22;
  return { fx, fy, flip, R, cy, box, clumps, inCrown, keep, CP };
}

/**
 * A bush, wider than tall, grown to a stage. o: { P, BK, soil, R (half-widths by stage), ry,
 * head(x, y, k) for a flower on it, every (spacing of the flowers by stage) }.
 */
function bushy(s, stage, wilt, v, o) {
  const fx = 40; const fy = 80; const { P, BK } = o;
  if (stage === 0) {
    if (o.soil) for (let y = fy - 1; y <= fy + 1; y += 1) for (let x = fx - 5; x <= fx + 5; x += 1) if (inEll(x, y, fx + 0.5, fy + 0.5, 5.2, 1.6)) s.set(x, y, Math.abs(x - fx) > 3 ? o.soil[1] : o.soil[2], 'ground');
    [[-2, -4], [0, -6], [2, -5]].forEach(([dx, h]) => { for (let y = fy + h; y <= fy; y += 1) s.set(fx + dx + (y < fy + h / 2 && wilt > 1 ? 1 : 0), y, BK[4], tg('wood', BK[3])); dab(s, fx + dx - 1, fy + h - 1 + (wilt ? 1 : 0), ['ab', '.b'], { a: P[4], b: P[3] }, tg('leaf', P[3])); });
    s.shadow(fx, fy + 1, 5, 1.2, 0.16);
    return null;
  }
  const R = (o.R || [0, 6, 9, 12, 15, 18])[stage];
  const ry = o.ry || 0.66;
  const cy = fy - R * ry - 1;
  s.shadow(fx + 2, fy, R + 1, 2.2 + stage * 0.3, 0.22);
  for (const dx of [-2, 1, 3]) for (let y = fy - 4; y <= fy; y += 1) s.set(fx + dx, y, BK[dx < 0 ? 4 : 3], tg('wood', BK[3]));
  const tpl = stage <= 2 ? [[0, -0.2, 0.62], [-0.5, 0.15, 0.5], [0.5, 0.15, 0.5]] : [[-0.45, -0.3, 0.45], [0.42, -0.32, 0.44], [0, -0.45, 0.48], [-0.7, 0.12, 0.36], [0.7, 0.12, 0.36], [-0.3, 0.2, 0.46], [0.32, 0.22, 0.46]];
  const clumps = clumpsOf(tpl, fx, cy, R, wilt, v % 3 ? 1 : -1);
  leafMass(s, clumps, P, { seed: v * 5 + stage, squash: ry * 1.1, thin: wilt });
  const box = crownBox(clumps);
  const inCrown = (x, y) => s.kind(x, y) === 'leaf' && s.get(x, y - 2) && s.get(x - 1, y + 1) && s.get(x + 1, y + 1);
  const keep = (k) => h2(k, stage, 93) > wilt * 0.22;
  if (o.head && stage >= (o.from ?? 3)) sprinkle(box, (o.every || [0, 9, 8, 7, 6, 5])[stage], v + 31, inCrown, (x, y, k) => { if (keep(k)) o.head(x, y, k); });
  return { fx, fy, R, cy, box, inCrown, keep };
}

// ---------- the Forest Village ----------

const LEAF = {
  meadow: ['#1f4a3e', '#2f6a46', '#3f8a48', '#4fa04c', '#74bc58', '#9ad466', '#c8ec8a'],
  apple: ['#1e463c', '#2c6444', '#3a8446', '#4b9a48', '#6eb652', '#94cc5e', '#c4e888'],
  pear: ['#26483a', '#346840', '#468a44', '#5ca44a', '#80bc58', '#a8d468', '#d4ee94'],
  shrub: ['#1c4038', '#285c40', '#367a44', '#469248', '#66ac52', '#8cc65e', '#bce486'],
};
const BARK = {
  meadow: ['#3a2430', '#5a3a36', '#764e3a', '#8a5a3c', '#a6744c', '#c29262', '#dab484'],
  cherry: ['#3a2032', '#5a2e3a', '#74403e', '#88503e', '#a46a50', '#c08a6a', '#d8aa88'],
};
const BLOSSOM = {
  cherry: ['#9a3a6a', '#c8588c', '#e47ca8', '#f49cbe', '#fabcd4', '#ffd8e8', '#fff2f8'],
  apple: ['#c86a8a', '#f4b8cc', '#fff4f8'],
  pear: ['#b8aed0', '#f6f2fa', '#ffffff'],
};
const SOIL = ['#5a3a34', '#7a4f46', '#a5714f', '#c48f5c'];

/** Petals drifting down from a crown and lying round its foot. */
function petalFall(s, t, C, n = 16) {
  const { fx, fy, flip, R, cy, keep } = t;
  [[-14, 4], [12, 8], [-8, 12], [17, 14], [-18, 16], [6, 18]].forEach(([dx, dy], k) => { if (keep(k + 3)) s.set(fx + Math.round(dx * flip * R / 19), Math.round(cy + R * 0.5 + dy * 0.6), C[k % 2], 'fx'); });
  for (let k = 0; k < n; k += 1) { const a = h2(k, R, 5) * 6.28; const d = 5 + h2(R, k, 6) * (R + 2); const x = Math.round(fx + Math.cos(a) * d); const y = Math.round(fy + Math.sin(a) * d * 0.25); if (!s.get(x, y) && keep(k)) s.set(x, y, C[k % 3 ? 0 : 1], 'ground'); }
}

/** A fruit or blossom tree: apple, cherry or pear. pal: { P, BK, blossom, fruit, young } */
function orchardTree(s, stage, wilt, v, kind, pal = {}) {
  const P = pal.P || LEAF[kind] || LEAF.meadow;
  const BK = pal.BK || (kind === 'cherry' ? BARK.cherry : BARK.meadow);
  const t = roundTree(s, stage, wilt, v, {
    P, BK, soil: pal.soil || SOIL,
    tpl: kind === 'pear' ? OVAL : kind === 'cherry' ? WIDE : ROUND, ry: kind === 'pear' ? 1.1 : kind === 'cherry' ? 0.8 : 0.86,
    Rk: kind === 'pear' ? 0.86 : kind === 'cherry' ? 1.06 : 1, th: kind === 'pear' ? 2 : 0,
    crownP: (st) => (kind === 'cherry' && st >= 4 ? BLOSSOM.cherry : null), crownKind: (st) => (kind === 'cherry' && st >= 4 ? 'floss' : null),
  });
  if (!t) return;
  const { fx, fy, flip, box, inCrown, keep } = t;
  if (kind === 'cherry') {
    // blossom: a few clusters at 3, the crown pink at 4 with green peeking, a pink cloud at 5 with petals drifting down
    if (stage === 3) sprinkle(box, 5, v + 11, inCrown, (x, y, k) => { if (keep(k)) dab(s, x - 1, y - 1, ['.a.', 'aba', '.a.'], { a: BLOSSOM.cherry[4], b: BLOSSOM.cherry[6] }, tg('fl', BLOSSOM.cherry[3])); });
    if (stage >= 4) {
      sprinkle(box, stage === 4 ? 7 : 10, v + 12, inCrown, (x, y) => dab(s, x - 1, y, ['.g', 'gG'], { g: P[3], G: P[4] }, tg('leaf', P[3])));
      sprinkle(box, 5, v + 13, inCrown, (x, y, k) => { if (keep(k) && h2(x, y, 4) < 0.4) dab(s, x, y, ['w'], { w: BLOSSOM.cherry[6] }, tg('fl', BLOSSOM.cherry[3])); });
    }
    if (stage === 5) petalFall(s, t, [BLOSSOM.cherry[4], BLOSSOM.cherry[5]]);
    return;
  }
  // apples and pears: white or pink blossom at 3, blossom and young fruit at 4, ripe fruit at 5 (and some on the ground)
  const B = pal.blossom || BLOSSOM[kind] || BLOSSOM.apple;
  const fruit = pal.fruit || (kind === 'pear' ? ['#8a7a1e', '#c8b432', '#ecdc6a', '#fff4b0'] : ['#8a1e30', '#d8343e', '#ff6a5a', '#ffc0a8']);
  const young = pal.young || (kind === 'pear' ? ['#4a6a2a', '#8ab040', '#c4dc70', '#e8f4a8'] : ['#5a7a2a', '#9ac042', '#d0e070', '#f0f8b0']);
  const putFruit = (x, y, F) => (kind === 'pear'
    ? dab(s, x, y - 1, ['.c', 'bc', 'ab', '.a'], { a: F[0], b: F[1], c: F[2] }, tg('fruit', F[1]))
    : dab(s, x, y, ['cb', 'ba'], { a: F[0], b: F[1], c: F[3] }, tg('fruit', F[1])));
  if (stage === 3 || stage === 4) sprinkle(box, stage === 3 ? 5 : 6, v + 21, inCrown, (x, y, k) => { if (keep(k)) dab(s, x - 1, y - 1, ['.a.', 'aba', '.a.'], { a: B[1], b: B[2] }, tg('fl', B[0])); });
  if (stage === 4) sprinkle(box, 8, v + 22, inCrown, (x, y, k) => { if (keep(k + 5)) putFruit(x, y, young); });
  if (stage === 5) {
    sprinkle(box, 6, v + 23, inCrown, (x, y, k) => { if (keep(k)) putFruit(x, y, k % 5 === 4 ? young : fruit); });
    [[-9, 1], [7, 2], [-3, 3]].forEach(([dx, dy], k) => { if (keep(k + 9)) dab(s, fx + dx * flip, fy + dy - 1, kind === 'pear' ? ['c', 'b'] : ['cb', 'ba'], { a: fruit[0], b: fruit[1], c: fruit[2] }, tg('fruit', fruit[1])); });
  }
}

/** A flowering shrub, wider than tall: lilac cones (v even) or hydrangea heads (v odd). */
function shrub(s, stage, wilt, v) {
  const hyd = v % 2 === 1;
  const F = hyd ? ['#3a5ec0', '#6e9af0', '#a8c8ff', '#e0ecff'] : ['#6a3aa8', '#9a6ad8', '#c49cf0', '#ecdcff'];
  const F2 = hyd ? ['#a8407a', '#e07ab0', '#f8b0d4', '#ffe4f0'] : ['#b8aed0', '#e8e2f4', '#f8f6ff', '#ffffff'];
  bushy(s, stage, wilt, v, {
    P: LEAF.shrub, BK: BARK.meadow, soil: SOIL,
    head: (x, y, k) => { const C = k % 4 === 3 ? F2 : F; return hyd
      ? dab(s, x - 1, y - 1, ['.cb.', 'cbba', 'bbaa', '.aa.'], { a: C[0], b: C[1], c: C[2] }, tg('fl', C[1]))
      : dab(s, x - 1, y - 3, ['.c.', 'cb.', 'cbb', 'bba', 'bab', '.a.'], { a: C[0], b: C[1], c: C[2] }, tg('fl', C[1])); },
  });
}

// ---------- flowers: the kit ----------
// A flower clump stands in a 32 x 30 box with its foot at (16, 26).

const FX = 16; const FY = 26;
// where a clump's stems stand (dx from the foot, how tall, which way they lean): three looks
const CLUMPS = [
  [[-4, 0.82, -1], [4, 0.72, 1], [0, 1, 0]],
  [[-6, 0.66, -1], [5, 0.7, 1], [-2, 0.95, 0], [2, 0.84, 1]],
  [[-3, 0.92, -1], [3, 0.8, 1]],
];

/** A stem from the ground up to (x1, y1), bowing by `bend`; returns its points. */
function stem(s, x0, y0, x1, y1, bend, C, kind = 'leaf') {
  const pts = [];
  const n = Math.max(2, Math.abs(y1 - y0) * 2);
  for (let i = 0; i <= n; i += 1) {
    const t = i / n;
    const x = Math.round(x0 + (x1 - x0) * t * t + bend * Math.sin(t * Math.PI)); const y = Math.round(y0 + (y1 - y0) * t);
    pts.push([x, y]);
    s.set(x, y, t > 0.6 ? C[1] : C[0], tg(kind === 'leaf' ? 'stem' : kind, C[0]));
  }
  return pts;
}

/** Fresh seedlings in a little patch of turned soil (every map's stage 0, in its own colours). */
function sprouts(s, v, C, soil, wilt) {
  if (soil) for (let x = FX - 6; x <= FX + 6; x += 1) for (let y = FY - 1; y <= FY + 1; y += 1) if (inEll(x, y, FX + 0.5, FY + 0.5, 6.5, 1.7)) s.set(x, y, h2(x, y, 3) < 0.25 ? soil[0] : y > FY ? soil[1] : soil[2], 'ground');
  const at = [[-3, 0], [2, -1], [5, 1], [-5, 1]].slice(0, v === 2 ? 2 : 3 + (v === 1 ? 1 : 0));
  at.forEach(([dx, dy], i) => {
    const x = FX + dx; const y = FY + dy - 1;
    const tall = 1 + ((i + v) % 2);
    for (let k = 0; k < tall; k += 1) s.set(x, y - k, C[1], tg('leaf', C[1]));
    const d = wilt ? 1 : 0;
    s.set(x - 1, y - tall + d, C[2], tg('leaf', C[1])); s.set(x + 1, y - tall + d, C[3], tg('leaf', C[1]));
  });
  s.shadow(FX, FY + 1, 6, 1.2, 0.12);
}

/** A low tuft of leaves round the foot of a clump: blades (or round leaves) w either side. */
function tuft(s, w, C, o = {}) {
  const tag = tg('leaf', C[1]);
  for (let x = -w; x <= w; x += 1) {
    const hgt = Math.max(1, Math.round((o.h || 3) * (1 - (x / (w + 1)) ** 2) + (h2(x, w, o.seed || 1) - 0.5) * 2));
    const lean = x < 0 ? -1 : 1;
    for (let k = 0; k < hgt; k += 1) {
      const xx = FX + x + (k === hgt - 1 && hgt > 1 && Math.abs(x) > 1 ? lean : 0);
      s.set(xx, FY - k, k === hgt - 1 ? C[3] : k === 0 ? C[1] : C[2], tag);
    }
  }
}

/** Puts flower heads on a clump's stems: head(x, y, i, lean) for each stem top. */
function clump(s, v, stage, wilt, old, H, C, head, o = {}) {
  const stems = CLUMPS[v];
  const bow = wilt + old * 0.5;
  stems.forEach(([dx, hf, lean], i) => {
    const h = Math.round(H * hf * (stage === 2 ? 0.86 : 1) - wilt * 0.8);
    const tx = FX + dx + lean * (1 + Math.round(bow)) + (wilt >= 2 ? (lean || 1) * (wilt - 1) : 0);
    const ty = FY - h + Math.round(bow * 0.6);
    const pts = stem(s, FX + dx, FY, tx, ty, lean * (o.bow ?? 0.6) + (wilt ? (lean || 1) * wilt * 0.6 : 0), C);
    if (o.leaves) o.leaves(pts, i, lean);
    head(tx, ty, i, lean || (i % 2 ? 1 : -1));
  });
}

// ---------- the Forest Village's flowers ----------

const MSTEM = ['#33704a', '#4a9450', '#6cb85a', '#9ed46a'];
const MFL = {
  poppy: ['#8a1a2e', '#d8343a', '#ff6448', '#ffa078'],
  bell: ['#3a3ea8', '#5a6ad8', '#8ea0f0', '#c8d4ff'],
  daisy: ['#b8aed0', '#f6f2fa', '#ffffff', '#ffcf3a'],
  lupin: [['#4a3a9a', '#7a5ad0', '#a888ee', '#d8c8ff'], ['#a8306a', '#e05a98', '#f890c0', '#ffd0e4'], ['#c87a1a', '#f0b030', '#ffd860', '#fff4b0']],
};

FLOWERS['bg-meadow'] = {
  draw(s, kind, stage, wilt, old, v) {
    if (stage === 0) { sprouts(s, v, MSTEM, SOIL, wilt); return; }
    s.shadow(FX, FY + 1, 7, 1.4, 0.16);
    const pale = (c) => (old ? mix(c, '#fff4f0', 0.14 * old) : c);
    if (kind === 0) {
      // poppies: grey-green lobed leaves, hairy stems, scarlet cups with a dark eye
      tuft(s, 5, ['#2c5a40', '#3e7a50', '#5a9a62', '#86b880'], { h: stage === 1 ? 4 : 3, seed: v });
      if (stage === 1) return;
      const P = MFL.poppy.map(pale);
      clump(s, v, stage, wilt, old, 13, MSTEM, (x, y, i, lean) => {
        if (stage === 2) { dab(s, x, y - 1, ['b', 'a'], { a: '#5a8a4a', b: P[1] }, tg('fl', P[1])); return; }
        if (wilt >= 2) { dab(s, x - 1, y, ['bc.', '.ab'], { a: P[0], b: P[1], c: P[2] }, tg('fl', P[1])); return; }
        dab(s, x - 1, y - 2, ['.cc.', 'cbkb', '.ab.'].map((r) => (lean < 0 ? r : r)), { a: P[0], b: P[1], c: P[2], k: '#2a1424' }, tg('fl', P[1]));
      });
      if (old === 2) { s.set(FX - 6, FY + 1, MFL.poppy[2], 'ground'); s.set(FX + 5, FY, MFL.poppy[1], 'ground'); }
      return;
    }
    if (kind === 1) {
      // bluebells: strappy leaves, stems arching over, a row of nodding bells
      tuft(s, 4, ['#2a6040', '#3a7e48', '#58a050', '#8cc462'], { h: stage === 1 ? 5 : 3, seed: v + 3 });
      if (stage === 1) return;
      const P = MFL.bell.map(pale);
      CLUMPS[v].forEach(([dx, hf, lean], i) => {
        const dir = lean || (i % 2 ? 1 : -1);
        const h = Math.round(12 * hf - wilt);
        const x0 = FX + dx; let x = x0; let y = FY;
        const path = [];
        for (let k = 0; k < h; k += 1) { y -= 1; if (k > h * 0.55) x += dir * (k % 2 ? 1 : 0); path.push([x, y]); s.set(x, y, MSTEM[k > h / 2 ? 1 : 0], tg('stem', MSTEM[0])); }
        // the tip arches over
        const tipx = x + dir; s.set(tipx, y, MSTEM[1], tg('stem', MSTEM[0])); s.set(tipx + dir, y + 1 + (wilt ? 1 : 0), MSTEM[1], tg('stem', MSTEM[0]));
        const bells = stage === 2 ? 2 : 3 - (wilt >= 2 ? 1 : 0);
        for (let b = 0; b < bells; b += 1) {
          const [bx, by] = b === 0 ? [tipx + dir, y + 2 + wilt] : path[Math.max(0, path.length - 1 - b * 2)];
          if (stage === 2) { s.set(bx + dir, by + 1, P[1], tg('fl', P[1])); continue; }
          dab(s, bx + (dir > 0 ? 0 : -1), by + 1, ['bc', 'ab', 'a.'].map((r) => (dir > 0 ? r : [...r].reverse().join(''))), { a: P[0], b: P[1], c: P[2] }, tg('fl', P[1]));
        }
      });
      return;
    }
    if (kind === 2) {
      // ox-eye daisies: a mound of small leaves, many stems, white heads with gold eyes
      tuft(s, 5, ['#2e6844', '#428a4a', '#62a856', '#90c868'], { h: stage === 1 ? 3 : 2, seed: v + 5 });
      if (stage === 1) { [[-3, -4], [2, -5], [5, -3]].forEach(([dx, dy]) => dab(s, FX + dx, FY + dy, ['ab', 'b.'], { a: '#90c868', b: '#62a856' }, tg('leaf', '#428a4a'))); return; }
      const P = MFL.daisy.map(pale);
      const extra = v === 2 ? [[-6, 0.55, -1], [6, 0.6, 1]] : [[1, 0.55, 1]];
      const stems = [...CLUMPS[v], ...extra];
      stems.forEach(([dx, hf, lean], i) => {
        const h = Math.round(11 * hf - wilt);
        const tx = FX + dx + lean * (wilt ? wilt : 0); const ty = FY - h + wilt;
        stem(s, FX + dx, FY, tx, ty, lean * 0.5, MSTEM);
        if (stage === 2) { dab(s, tx, ty - 1, ['a', 'g'], { a: '#e8f0d0', g: '#6cb85a' }, tg('fl', '#e8f0d0')); return; }
        if (wilt >= 2) { dab(s, tx - 1, ty - 1, ['.y.', 'aaa'], { a: P[0], y: P[3] }, tg('fl', P[1])); return; }
        dab(s, tx - 1, ty - 2, ['.b.', 'cyb', '.a.'], { a: P[0], b: P[1], c: P[2], y: P[3] }, tg('fl', P[1]));
        if (i === 0 && stage === 3 && !old) s.set(tx - 2, ty - 1, P[2], tg('fl', P[1]));
      });
      if (old === 2) { s.set(FX - 5, FY + 1, '#ffffff', 'ground'); s.set(FX + 6, FY, '#f6f2fa', 'ground'); }
      return;
    }
    // lupins: hands of leaves, tall spikes of pea flowers, purple, pink and gold, palest at the tip
    tuft(s, 5, ['#2a5e48', '#3c7c52', '#5aa060', '#8cc47a'], { h: stage === 1 ? 4 : 3, seed: v + 7 });
    if (stage === 1) { [[-4, -5], [3, -6]].forEach(([dx, dy]) => dab(s, FX + dx - 1, FY + dy, ['a.a', '.b.'], { a: '#8cc47a', b: '#5aa060' }, tg('leaf', '#3c7c52'))); return; }
    CLUMPS[v].forEach(([dx, hf, lean], i) => {
      const P = MFL.lupin[(i + v) % (v === 1 ? 3 : 2)].map(pale);
      const h = Math.round(15 * hf - wilt);
      const tx = FX + dx + (wilt >= 2 ? (lean || 1) * (wilt - 1) : 0);
      const pts = stem(s, FX + dx, FY, tx, FY - h + 1, 0, MSTEM);
      const spike = stage === 2 ? 4 : 7;
      for (let k = 0; k < spike; k += 1) {
        const [x, y] = pts[Math.max(0, pts.length - 1 - Math.round(k * (pts.length / h)))];
        const t = k / spike;
        const c = stage === 2 ? (k < 2 ? '#7aa860' : P[0]) : t < 0.25 ? P[3] : t < 0.6 ? P[2] : P[1];
        const wide = stage === 3 && k > 0 && k < spike - 1 && !(wilt >= 2 && k % 2);
        s.set(x, y, c, tg('fl', P[1]));
        if (wide) { s.set(x - 1, y, k % 2 ? P[1] : c, tg('fl', P[1])); s.set(x + 1, y, k % 2 ? c : P[0], tg('fl', P[1])); }
      }
    });
  },
};

// ---------- critters: the kit ----------

/**
 * A critter from a letter grid: pal maps a letter to a colour, or to [colour, kind] (kind 'body'
 * by default, which gets the ink line under it; 'fur' doesn't). K is an ink pixel (eyes).
 * o: { feet: anchored at the bottom middle (else the middle), shadow: a shadow under it,
 * edges: { kind: [lit side, shaded side] } to edge those kinds in set shades of their own colour
 * (as the map's own creature is edged) instead of a shade of each edge pixel }.
 */
function critterOf(map, rows, pal, o = {}) {
  const w = Math.max(...rows.map((r) => r.length)); const h = rows.length;
  const ax = o.ax ?? Math.floor(w / 2); const ay = o.ay ?? (o.feet ? h : Math.floor(h / 2));
  const s = new Sprite(map, w, h, ax, ay, 2);
  const ink = MAP[map].ink;
  rows.forEach((r, y) => { for (let x = 0; x < r.length; x += 1) {
    const ch = r[x];
    if (ch === '.' || ch === ' ') continue;
    if (ch === 'K') { s.set(x, y, ink, 'eye'); continue; }
    const p = pal[ch]; if (!p) continue;
    const [c, k] = Array.isArray(p) ? p : [p, o.kind || 'body'];
    s.set(x, y, c, tg(k, c));
  } });
  if (o.shadow) s.shadow(ax + (o.shadow[2] || 0), h, o.shadow[0], o.shadow[1], 0.24);
  if (o.glow) s.glow(...o.glow);
  const base = edgeOf(map);
  const outline = o.edges && ((tag, side) => { const e = o.edges[kindOf(tag)]; return e ? e[side === 'bottom' || side === 'right' ? 1 : 0] : base(tag, side); });
  return s.finish({ soften: o.soften || [], outline });
}
/** A grid with some rows swapped out from row `from`. */
const swapRows = (rows, from, repl) => rows.map((r, i) => (i >= from && i < from + repl.length ? repl[i - from] : r));

// ---------- the Forest Village's critters ----------

const BUTTERFLY = [
  ['AA.AA', 'AaBaA', '.cBc.', '.c.c.'],
  ['.A.A.', '.aBa.', '..B..', '.....'],
];
const SONGBIRD = [
  ['.WW.....', '..WW....', '.bbbHH..', 'tbbbHHKo', '..ccc...', '........'],
  ['........', '........', '.bbbHH..', 'tbbbHHKo', '..WWc...', '...WW...'],
  ['...bHH..', '.bbbHHKo', 'tbbcc...', '..c.c...'],
];
const RABBIT = [
  ['......ii.', '......ie.', '.....hhhh', '..fffhhKh', '.ffffhhhn', 'wfffffff.', '.ffffff..', '..dd.ddd.'],
  ['.......ii', '.......ie', '......hhh', '..ffffhKh', '.fffffhhn', 'wfffffff.', '.ffff.dd.', 'dd.......'],
];
const DEER = [
  ['...........e.e.', '...........hhh.', '..........hhhKh', '..........hhhhn', '.........nnh...', '..ffffffffnh...', '.wfffsffsfff...', '.ffsffffffff...', '..fffffffff....', '..ll....ll.....', '..ll....ll.....', '..ll....ll.....', '..kk....kk.....'],
  ['...........e.e.', '...........hhh.', '..........hhhKh', '..........hhhhn', '.........nnh...', '..ffffffffnh...', '.wfffsffsfff...', '.ffsffffffff...', '..fffffffff....', '..ll.....ll....', '.ll.....ll.....', '.l.......ll....', '.k.......kk....'],
  ['...............', '...............', '...............', '...............', '...............', '..ffffffffn....', '.wfffsffsffnn..', '.ffsfffffffhhe.', '..fffffffffhhhe', '..ll....llhhKh.', '..ll....ll.hhhn', '..ll....ll.....', '..kk....kk.....'],
];
const STAG = [
  ['............g.g.g', '...........g.gg..', '............gg.g.', '............e.e..', '............hhh..', '...........hhhKh.', '...........hhhhn.', '..........nnh....', '...ffffffffnh....', '..wfffffffff.....', '..fffffffffff....', '...fffffffff.....', '...ll....ll......', '...ll....ll......', '...ll....ll......', '...kk....kk......'],
  ['............g.g.g', '...........g.gg..', '............gg.g.', '............e.e..', '............hhh..', '...........hhhKh.', '...........hhhhn.', '..........nnh....', '...ffffffffnh....', '..wfffffffff.....', '..fffffffffff....', '...fffffffff.....', '...ll.....ll.....', '..ll.....ll......', '..l.......ll.....', '..k.......kk.....'],
];

CRITTERS['bg-meadow'] = [
  { id: 'butterfly', frames: 2, size: [7, 6], moves: 'fly', level: 1, variants: 3 },
  { id: 'songbird', frames: 3, size: [10, 7], moves: 'fly', level: 2, variants: 2 },
  { id: 'rabbit', frames: 2, size: [11, 10], moves: 'walk', level: 2, variants: 2 },
  { id: 'deer', frames: 3, size: [16, 15], moves: 'walk', level: 3 },
  { id: 'stag', frames: 2, size: [17, 18], moves: 'walk', level: 4 },
];
CRITTERS_ART['bg-meadow'] = {
  butterfly: (f, v) => {
    const C = [['#f08c3a', '#ffc47a', '#e85a2a'], ['#5a8af0', '#a8ccff', '#3a5ec0'], ['#fff4a8', '#ffffff', '#ffd23f']][v];
    return critterOf('bg-meadow', BUTTERFLY[f], { A: [C[0], 'fur'], a: [C[1], 'fur'], c: [C[2], 'fur'], B: ['#3b2235', 'fur'] });
  },
  songbird: (f, v) => {
    const C = v ? { b: '#8a5a3c', H: '#7a4a32', c: '#f08a3a', W: '#a8764e' } : { b: '#4a7ae0', H: '#3a62c8', c: '#f4a860', W: '#7aa8f8' };
    return critterOf('bg-meadow', SONGBIRD[f], { b: [C.b, 'fur'], H: [C.H, 'fur'], c: [C.c, 'fur'], W: [C.W, 'fur'], t: [C.H, 'fur'], o: ['#ffb02a', 'fur'] }, { feet: f === 2 });
  },
  rabbit: (f, v) => {
    const C = v ? { f: '#b8b0b8', h: '#c8c0c8', d: '#8a8090' } : { f: '#b88a62', h: '#c89a70', d: '#8a6448' };
    return critterOf('bg-meadow', RABBIT[f], { f: C.f, h: C.h, d: C.d, i: '#f4a8b8', e: C.h, n: '#f48aa0', w: '#ffffff' }, { feet: true, shadow: [4, 1.2] });
  },
  deer: (f) => critterOf('bg-meadow', DEER[f], { f: '#b8743e', h: '#c88450', n: '#c88450', s: '#f4dcb0', e: '#a8643a', w: '#fff4e0', l: '#9a5e34', k: '#3b2235' }, { feet: true, shadow: [7, 1.4] }),
  stag: (f) => critterOf('bg-meadow', STAG[f], { f: '#f4f0f4', h: '#ffffff', n: '#f4f0f4', e: '#e8e0ec', w: '#ffffff', l: '#dcd4e4', k: '#8a7a9a', g: ['#ffd23f', 'fur'] }, { feet: true, shadow: [8, 1.5], glow: [9, 8, 12, 10, '#fff4c8', 0.35] }),
};

// ---------- the Forest Village's trees ----------

TREES['bg-meadow'] = {
  kinds: ['apple', 'cherry', 'pear', 'shrub'],
  draw: (s, kind, stage, wilt, v) => (kind === 'shrub' ? shrub(s, stage, wilt, v) : orchardTree(s, stage, wilt, v, kind)),
};

// ---------- shared: palms, fronds, rocks ----------

/**
 * A frond from (cx, cy) at angle a (radians, y squashed), len long, drooping by droop at its tip:
 * a light midrib, leaflets feathery on the lower edge, the back ones darker. P: 7-colour ramp.
 */
function frond(s, cx, cy, a, len, droop, P, o = {}) {
  const S = [];
  const wd = o.w ?? 2.7; const k = o.k || 0;
  for (let i = 0; i <= 30; i += 1) {
    const t = i / 30;
    S.push([cx + Math.cos(a) * len * t, cy + Math.sin(a) * len * t * 0.7 + droop * t * t, wd * Math.sin(Math.PI * Math.min(1, t * 0.88 + 0.12)) + 0.35, t]);
  }
  const xs = S.map((q) => q[0]); const ys = S.map((q) => q[1]);
  const tag = tg(o.kind || 'frond', P[3]);
  for (let y = Math.floor(Math.min(...ys) - 4); y <= Math.max(...ys) + 4; y += 1) {
    for (let x = Math.floor(Math.min(...xs) - 4); x <= Math.max(...xs) + 4; x += 1) {
      let best = null; let bd = Infinity; let bi = 0;
      S.forEach((q, i) => { const d = Math.hypot(x + 0.5 - q[0], y + 0.5 - q[1]) - q[2]; if (d < bd) { bd = d; best = q; bi = i; } });
      if (bd > 0) continue;
      const nxt = S[Math.min(30, bi + 1)]; const prv = S[Math.max(0, bi - 1)];
      const tx = nxt[0] - prv[0]; const ty = nxt[1] - prv[1];
      const side = tx * (y + 0.5 - best[1]) - ty * (x + 0.5 - best[0]);
      const below = side * Math.sign(tx || 1) > 0;
      const dist = Math.hypot(x + 0.5 - best[0], y + 0.5 - best[1]);
      if (below && dist > best[2] * 0.4 && (x + y * 2 + k) % 3 === 0) continue;
      let i = below ? 2 : 4;
      if (dist < 0.75 && best[3] > 0.15) i = 5;
      if (best[3] > 0.82) i += 1;
      if (!below && h2(x, y, k + 7) < 0.12) i -= 1;
      if (o.back) i -= 1;
      if (o.tipC && best[3] > 0.85) { s.set(x, y, o.tipC, tag); continue; }
      s.set(x, y, P[clamp(i, 1, 6)], tag);
    }
  }
}

/** A ringed palm trunk from the foot (fx, fy) up L, its top leaning by lean. Returns the crown point. */
function palmTrunk(s, fx, fy, L, lean, tw, TR, v = 0) {
  const cy = fy - L;
  for (let y = cy + 1; y <= fy; y += 1) {
    const t = (fy - y) / L;
    const x0 = fx + lean * Math.pow(t, 1.7);
    const hw = tw - t * 0.7 + (y > fy - 3 ? (y - (fy - 3)) * 0.6 : 0);
    for (let x = Math.floor(x0 - hw); x <= x0 + hw; x += 1) {
      const u = (x + 0.5 - x0) / hw;
      if (Math.abs(u) > 1) continue;
      const r = (y + v) % 3;
      let c = u < -0.4 ? TR[4] : u > 0.45 ? TR[2] : TR[3];
      if (r === 0) c = u < -0.4 ? TR[3] : TR[1];
      else if (r === 1 && u < 0.3) c = u < -0.4 ? TR[5] : TR[4];
      s.set(x, y, c, tg('wood', TR[2]));
    }
  }
  return [fx + lean, cy];
}

const PALM_BACK = [[-2.45, 13, 3], [-0.7, 13, 3], [-1.62, 10, 2]];
const PALM_FRONT = [[3.05, 16, 8], [0.09, 16, 8], [2.45, 15, 10], [0.7, 15, 10], [1.85, 10, 6], [1.3, 11, 6]];
/** A palm's crown at (cx, cy), k its size (1 grown), with coconuts. */
function palmCrown(s, cx, cy, k, wilt, v, PL, nuts) {
  const j = (n) => (h2(n, v, 41) - 0.5) * 0.25;
  const w = 2.7 * Math.min(1, 0.45 + k * 0.6);
  PALM_BACK.forEach(([a, len, dr], n) => frond(s, cx, cy, a + j(n), len * k, (dr + wilt * 3) * k, PL, { back: true, k: n, w }));
  if (nuts) [[-1, 2, 0], [2, 3, 1], [0, 4, 0]].forEach(([dx, dy, q]) => dab(s, Math.round(cx + dx - 1), Math.round(cy + dy - 1), ['.cc.', 'cCcd', 'cccd', '.dd.'], nuts[q], tg('wood', nuts[q].c)));
  PALM_FRONT.forEach(([a, len, dr], n) => frond(s, cx, cy, a + j(n + 3), len * k, (dr + wilt * 3.5) * k, PL, { k: n + 3, w }));
}

/** A lit lump of rock, rx by ry, its foot at (cx, fy). R: rock ramp (dark .. light). */
function rockLump(s, cx, fy, rx, ry, R, seed = 0, kind = 'rock') {
  for (let y = Math.floor(fy - ry * 2); y <= fy; y += 1) for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x += 1) {
    const dx = (x + 0.5 - cx) / rx; const dy = (y + 0.5 - (fy - ry)) / ry;
    const w = (vnoise(x, y, 3, seed) - 0.5) * 0.3;
    if (dx * dx + dy * dy > 1 + w || y > fy) continue;
    const l = -(dx * 0.6 + dy * 0.8) + (bayer(x, y) - 0.5) * 0.3;
    let i = l > 0.5 ? 5 : l > 0.1 ? 4 : l > -0.35 ? 3 : 2;
    if (h2(x, y, seed + 3) < 0.08) i -= 1;
    s.set(x, y, R[clamp(i, 1, 6)], tg(kind, R[3]));
  }
}

// ---------- Sunset Beach ----------

const SUN = {
  palm: ['#1c4446', '#265e4a', '#33804e', '#4ea056', '#7cc060', '#b2dc74', '#e0f29a'],
  trunk: ['#4a3036', '#6e4a40', '#946a50', '#b88c62', '#d4ae7e', '#ecd0a0'],
  sand: ['#a87e7c', '#cc9e86', '#e2b98e', '#f0d0a2'],
  glossy: ['#123828', '#1c5034', '#286a3c', '#368444', '#52a04e', '#7ebc5c', '#b4dc7c'],
  frangi: ['#1c4634', '#26603a', '#347e42', '#46984a', '#62b252', '#8ccc64', '#bce68a'],
  pale: ['#5a4a4a', '#7a6660', '#9a8478', '#b8a090', '#d0baa6', '#e6d4c0', '#f6ecdc'],
};
const NUTS = { green: { c: '#6a8a3a', C: '#b8d070', d: '#3e5a2e' }, brown: { c: '#7a5a3a', C: '#c8a070', d: '#4a3a2e' } };
const HIBISCUS = [['#9a1830', '#e03040', '#ff7060', '#ffd040'], ['#a82a6a', '#f05a9a', '#ff9ac4', '#ffe060'], ['#b8481a', '#f88030', '#ffb860', '#ffe8a0'], ['#b88a10', '#f8c830', '#fff080', '#e04a3a']];

/** A big hibiscus flower: five round petals round a long red stamen. */
const hibiscusHead = (s, x, y, C) => dab(s, x - 2, y - 2, ['.bb..', 'bcbb.', 'bbydb', '.bdbb', '..ba.'], { a: C[0], b: C[1], c: C[2], d: mix(C[1], C[0], 0.5), y: C[3] }, tg('fl', C[1]));

function palmTree(s, stage, wilt, v) {
  const fx = 40; const fy = 80;
  const lean = [-5, 4, 6, -3][v] * (stage / 5);
  if (stage === 0) {
    // a coconut on the sand putting up its first leaves
    s.shadow(fx + 1, fy + 1, 5, 1.3, 0.2);
    dab(s, fx - 3, fy - 4, ['.ccc.', 'cCccd', 'ccccd', '.ddd.'], NUTS.brown, tg('wood', NUTS.brown.c));
    for (let y = fy - 9; y < fy - 4; y += 1) s.set(fx + (y < fy - 7 && wilt > 1 ? 1 : 0), y, SUN.palm[3], tg('frond', SUN.palm[2]));
    frond(s, fx, fy - 8, -2.2, 6, 1 + wilt, SUN.palm, { w: 1.2 }); frond(s, fx, fy - 8, -0.9, 6, 1 + wilt, SUN.palm, { w: 1.2, k: 1 }); frond(s, fx, fy - 9, -1.6, 4, wilt, SUN.palm, { w: 1, k: 2 });
    return;
  }
  const L = [0, 6, 12, 19, 26, 33][stage]; const k = [0, 0.42, 0.6, 0.76, 0.9, 1.05][stage];
  s.shadow(fx + 5 + lean, fy, 6 + stage * 2.2, 2 + stage * 0.3, 0.22);
  // a young palm beside the grand one
  if (stage === 5 && v % 2 === 0) { const [bx, by] = palmTrunk(s, fx - 12, fy - 1, 12, -3, 1.8, SUN.trunk, v + 1); palmCrown(s, bx, by, 0.55, wilt, v + 1, SUN.palm, null); }
  const [cx, cy] = palmTrunk(s, fx, fy, L, lean, [0, 1.6, 2, 2.3, 2.6, 2.9][stage], SUN.trunk, v);
  palmCrown(s, cx, cy, k, wilt, v, SUN.palm, stage >= 3 ? (stage === 3 ? [NUTS.green, NUTS.green, NUTS.green] : [NUTS.brown, NUTS.green, NUTS.brown]) : null);
  if (stage === 5) [[-7, 1], [9, 0]].forEach(([dx, dy], q) => { if (h2(q, wilt, 3) > wilt * 0.25) dab(s, fx + dx, fy + dy - 2, ['cc.', 'Ccd', '.dd'], NUTS.brown, tg('wood', NUTS.brown.c)); });
  if (wilt >= 2) frond(s, fx + 8, fy, -0.15, 9, 1, SUN.palm.map((c) => mix(c, '#c8a060', 0.5)), { w: 1.4, k: 9, kind: 'ground' });
}

function frangipani(s, stage, wilt, v) {
  const fx = 40; const fy = 80; const BK = SUN.pale; const P = SUN.frangi;
  const C = v % 2 ? ['#d04a7a', '#ff9ac0', '#fff0f4', '#ffe060'] : ['#c8a040', '#fff4d8', '#ffffff', '#ffc830'];
  if (stage === 0) { sapling(s, fx, fy, { BK, P, soil: SUN.sand, wilt, stake: false }); return; }
  const H = [0, 8, 12, 17, 21, 25][stage]; const spread = [0, 3, 6, 9, 12, 15][stage];
  s.shadow(fx + 2, fy, spread + 5, 2 + stage * 0.35, 0.22);
  const tips = [];
  // the trunk forks into smooth candelabra branches
  const fork = (x, y, len, ang, depth, w) => {
    const x1 = x + Math.sin(ang) * len; const y1 = y - Math.cos(ang) * len + (wilt * depth * 0.4);
    branch(s, Math.round(x), Math.round(y), Math.round(x1), Math.round(y1), w, BK);
    if (depth <= 0) { tips.push([Math.round(x1), Math.round(y1)]); return; }
    const sp = 0.42 + depth * 0.06;
    fork(x1, y1, len * 0.72, ang - sp, depth - 1, Math.max(1, w - 1));
    fork(x1, y1, len * 0.72, ang + sp, depth - 1, Math.max(1, w - 1));
  };
  const depth = stage >= 4 ? 2 : stage >= 2 ? 1 : 0;
  fork(fx, fy, H * 0.45, (h2(v, 1, 2) - 0.5) * 0.3, depth, Math.max(1, Math.round(stage * 0.7)));
  // leaf rosettes at the tips, flowers in their middle
  tips.sort((a, b) => a[1] - b[1]).forEach(([x, y], n) => {
    const lv = 7;
    for (let q = 0; q < lv; q += 1) {
      const a = -Math.PI / 2 + (q - (lv - 1) / 2) * 0.55 + (h2(q, n, v) - 0.5) * 0.3;
      const len = 3 + Math.min(5, stage * 1.05);
      const dr = 1 + wilt * 1.2;
      for (let t = 1; t <= len; t += 0.5) {
        const xx = Math.round(x + Math.cos(a) * t * 1.15); const yy = Math.round(y + Math.sin(a) * t * 0.8 + (t / len) ** 2 * dr);
        const c = t > len - 1 ? P[5] : Math.cos(a) < 0 ? P[4] : P[3];
        s.set(xx, yy, c, tg('leaf', P[3])); if (t > 1.5 && t < len - 0.8) s.set(xx, yy + 1, P[2], tg('leaf', P[3]));
      }
    }
    if (stage >= 3 && h2(n, stage, 7) > wilt * 0.25) {
      // a posy of pinwheel flowers on each rosette
      const fl = (xx, yy, k) => dab(s, xx - 1, yy - 1, k % 2 ? ['bb.', 'aYb', '.aa'] : ['.bb', 'bYa', 'aa.'], { a: C[1], b: C[2], Y: C[3] }, tg('fl', C[0]));
      [[0, -3], [2, -1], [-2, -1], [1, -5], [-1, 0]].slice(0, stage - 1).forEach(([dx, dy], k) => fl(x + dx, y + dy, k + n));
    }
  });
  if (stage === 5) for (let q = 0; q < 5; q += 1) { const x = fx + Math.round((h2(q, v, 9) - 0.5) * 24); const y = fy + Math.round(h2(v, q, 9) * 3) - 1; if (!s.get(x, y) && h2(q, 3, wilt) > wilt * 0.25) dab(s, x, y, ['ab'], { a: C[1], b: C[2] }, 'ground'); }
}

TREES['bg-sunset'] = {
  kinds: ['palm', 'hibiscus', 'palm', 'frangipani'],
  draw(s, kind, stage, wilt, v) {
    if (kind === 'palm') return palmTree(s, stage, wilt, v);
    if (kind === 'frangipani') return frangipani(s, stage, wilt, v);
    const C = HIBISCUS[v];
    return bushy(s, stage, wilt, v, { P: SUN.glossy, BK: SUN.trunk, soil: SUN.sand, R: [0, 6, 9, 12, 14, 17], ry: 0.72, every: [0, 9, 8, 7, 6, 6], head: (x, y, k) => hibiscusHead(s, x, y, k % 5 === 4 ? HIBISCUS[(v + 1) % 4] : C) });
  },
};

FLOWERS['bg-sunset'] = {
  draw(s, kind, stage, wilt, old, v) {
    const G = ['#2a6a3c', '#3e8a44', '#5aa64e', '#86c060'];
    if (stage === 0) { sprouts(s, v, ['#2a6a3c', '#3e8a44', '#5aa64e', '#86c060'], null, wilt); return; }
    s.shadow(FX, FY + 1, 7, 1.4, 0.18);
    const pale = (c) => (old ? mix(c, '#fff4ec', 0.14 * old) : c);
    if (kind === 0) {
      // a hibiscus shrublet: glossy leaves and one or two big flowers
      // a little upright shrub on a woody stem, taller than the roses
      for (let y = FY - 4; y <= FY; y += 1) { s.set(FX, y, SUN.trunk[3], tg('wood', SUN.trunk[2])); s.set(FX + 1, y, SUN.trunk[2], tg('wood', SUN.trunk[2])); }
      const leaves = [[0, -8, 5], [-4, -6, 3.8], [4, -7, 3.8], [-1, -12, 3.6], [2, -4, 3]];
      const lv = stage === 1 ? leaves.slice(0, 3).map(([x, y, r]) => [x, y * 0.7, r * 0.75]) : leaves;
      leafMass(s, lv.map(([x, y, r]) => [FX + x + (v === 1 ? 1 : 0), FY + y + 1 + wilt * 0.5, r]), SUN.glossy, { seed: v + 3, thin: wilt });
      if (stage === 1) return;
      const C = HIBISCUS[(v + (v === 2 ? 1 : 0)) % 4].map(pale);
      const at = v === 2 ? [[-1, -12]] : [[-3, -11], [3, -7]];
      at.forEach(([dx, dy], i) => {
        const x = FX + dx + (wilt >= 2 ? 1 : 0); const y = FY + dy + wilt;
        if (stage === 2) { dab(s, x, y - 1, ['b', 'a'], { a: '#3e8a44', b: C[1] }, tg('fl', C[1])); return; }
        if (wilt >= 2 || (old === 2 && i)) { dab(s, x - 1, y, ['bb.', '.ab', '..a'], { a: C[0], b: C[1] }, tg('fl', C[1])); return; }
        hibiscusHead(s, x, y, C);
      });
      return;
    }
    if (kind === 1) {
      // beach roses: a low prickly mound, flat pink roses with gold hearts, and red hips once they fade
      leafMass(s, [[FX - 5, FY - 2, 3.6], [FX + 5, FY - 2, 3.6], [FX, FY - 4, 4.6]].map(([x, y, r]) => [x, y + wilt * 0.5, r * (stage === 1 ? 0.7 : 1)]), ['#183c2c', '#245434', '#326c3a', '#428440', '#5e9e4a', '#80b85a', '#aad27a'], { seed: v + 9, thin: wilt });
      if (stage === 1) return;
      const C = (v === 1 ? ['#a02a5a', '#e05a8e', '#ff9cc0', '#ffe070'] : ['#b03a6a', '#f07aaa', '#ffc0d8', '#ffe070']).map(pale);
      [[-5, -4], [3, -6], [-1, -8], [6, -3]].slice(0, v === 2 ? 3 : 4).forEach(([dx, dy], i) => {
        const x = FX + dx; const y = FY + dy + wilt;
        if (stage === 2) { dab(s, x, y, ['b', 'a'], { a: '#5e9e4a', b: C[1] }, tg('fl', C[1])); return; }
        if (old === 2 && i % 2) { dab(s, x, y, ['ab', 'bb'], { a: '#ff6a4a', b: '#d0302a' }, tg('fruit', '#d0302a')); return; }
        if (wilt >= 2) { dab(s, x - 1, y, ['bab'], { a: C[0], b: C[1] }, tg('fl', C[1])); return; }
        dab(s, x - 1, y - 1, ['.c.', 'cyb', '.b.'], { a: C[0], b: C[1], c: C[2], y: C[3] }, tg('fl', C[1]));
      });
      return;
    }
    if (kind === 2) {
      // dune grass: long blades arching in the wind, and golden seed plumes when it blooms
      const B = ['#5a7a4a', '#7a9a58', '#a0b86a', '#c8d48a'];
      const blades = [[-5, 9, -3], [-3, 12, -2], [-1, 14, 1], [1, 11, 3], [3, 13, 4], [5, 9, 5], [0, 8, -4], [6, 7, 6]];
      blades.forEach(([dx, h, lean], i) => {
        const hh = Math.round(h * (stage === 1 ? 0.55 : stage === 2 ? 0.85 : 1)) - wilt;
        const bend = lean * 0.5 + wilt * (lean < 0 ? -1 : 1) * 0.8;
        let last = null;
        for (let k = 0; k <= hh; k += 1) { const t = k / hh; const x = Math.round(FX + dx + bend * t * t * 2); const y = FY - k + Math.round(Math.abs(bend) * t * t * (wilt ? 1.2 : 0.4)); s.set(x, y, B[t < 0.3 ? 0 : t < 0.7 ? 1 : 2], tg('stem', B[0])); last = [x, y]; }
        if (stage === 3 && i % 2 === 0 && i < 6) {
          const [x, y] = last; const Y = (old ? ['#c8a050', '#e8c878', '#f8e8b8'] : ['#c09040', '#e8c060', '#fff0a8']);
          for (let k = 0; k < 4; k += 1) s.set(x + (k % 2 ? 1 : 0) * (lean < 0 ? -1 : 1), y + k, Y[k === 0 ? 2 : k < 3 ? 1 : 0], tg('fl', Y[1]));
        }
        if (stage === 2 && i % 3 === 0) { const [x, y] = last; s.set(x, y, '#d8c888', tg('stem', B[0])); }
      });
      return;
    }
    // a beach morning glory creeping over the sand: heart leaves and purple trumpets, open wide
    const V = ['#2a5a3a', '#3a7a44', '#58a050', '#84c060'];
    const reach = stage === 1 ? 5 : 9;
    for (const dir of [-1, 1]) for (let k = 0; k <= reach; k += 1) {
      const x = FX + dir * k; const y = FY - 1 + Math.round(Math.sin(k * 0.8 + v) * 0.8);
      s.set(x, y, V[1], tg('stem', V[0]));
      if (k % 3 === 1) dab(s, x - 1, y - 2 + (k % 2), ['ab.', 'bbc', '.c.'], { a: V[3], b: V[2], c: V[1] }, tg('leaf', V[1]));
    }
    if (stage === 1) return;
    const C = (v === 1 ? ['#8a2a8a', '#c85ac8', '#f0a8f0', '#ffffff'] : ['#7a2aa0', '#b05ad8', '#e0a8f8', '#fff4ff']).map(pale);
    [[-7, -2], [-2, -4], [4, -3], [8, -1]].slice(0, v === 2 ? 3 : 4).forEach(([dx, dy], i) => {
      const x = FX + dx; const y = FY + dy + Math.floor(wilt / 2);
      if (stage === 2 || (wilt >= 2 && i % 2)) { dab(s, x, y, ['ab'], { a: C[0], b: C[1] }, tg('fl', C[1])); return; }
      dab(s, x - 1, y - 1, ['bcb', 'cwb', '.a.'], { a: C[0], b: C[1], c: C[2], w: C[3] }, tg('fl', C[1]));
    });
  },
};

const HERMIT = [
  ['..sss....', '.sSSss.e.', 'sSssSs.r.', 'sSsSSsrrR', '.ssssrrrr', '..r.r.r..'],
  ['..sss....', '.sSSss..e', 'sSssSs.r.', 'sSsSSsrrR', '.ssssrrrR', '.r.r.r...'],
];
const PELICAN = [
  ['..ww............', '...www..........', '....wwww....HH..', '.tbbbbbbbbbHHHKy', '..bbbbbbbbb.yyyy', '............yyy.'],
  ['............HH..', '.tbbbbbbbbbHHHKy', '..bbbbwwwbb.yyyy', '.....wwww...yyy.', '......www.......', '................'],
];
const NESTER = [
  ['.....ssssss.......', '...ssSsSsSsss.....', '..sSsSsSsSsSss.hh.', '.fssssssssssssshhK', 'ff.ssssssssss.fhhh', '..ff.......ff.....', '.......ooo........'],
  ['.....ssssss.......', '...ssSsSsSsss.....', '..sSsSsSsSsSss.....', 'fssssssssssssshh..', '.f.ssssssssss.hhhK', '.ff........fffhhh.', '.......ooo........'],
];
const HATCHLING = [['.ss.h.', 'sSsshK', 'f..f..'], ['.ss.h.', 'sSsshK', '.f..f.']];

CRITTERS['bg-sunset'] = [
  { id: 'crab', frames: 2, size: [11, 8], moves: 'walk', level: 1, variants: 3 },
  { id: 'pelican', frames: 2, size: [17, 8], moves: 'fly', level: 2 },
  { id: 'turtle', frames: 2, size: [20, 9], moves: 'sit', level: 3 },
  { id: 'hatchling', frames: 2, size: [7, 5], moves: 'walk', level: 4 },
];
CRITTERS_ART['bg-sunset'] = {
  crab: (f, v) => { const S = [['#f0d8b8', '#c89a7a'], ['#f8c8d8', '#d888a8'], ['#d8e8f0', '#88a8c8']][v]; return critterOf('bg-sunset', HERMIT[f], { s: [S[0], 'shell'], S: [S[1], 'shell'], r: '#e05a3a', R: '#f07a4a', e: '#2a1838' }, { feet: true, shadow: [4, 1] }); },
  pelican: (f) => critterOf('bg-sunset', PELICAN[f], { b: ['#f4f0ec', 'fur'], w: ['#9a9aa8', 'fur'], H: ['#ffffff', 'fur'], t: ['#5a5a6a', 'fur'], y: ['#f8b84a', 'fur'] }),
  turtle: (f) => critterOf('bg-sunset', NESTER[f], { s: '#6a7a3a', S: '#9aa850', f: '#8a9a5a', h: '#9aa860', o: ['#fff8e8', 'shell'] }, { feet: true, shadow: [9, 1.6] }),
  hatchling: (f) => critterOf('bg-sunset', HATCHLING[f], { s: '#4a5a3a', S: '#7a8a50', f: '#5a6a40', h: '#6a7a48' }, { feet: true }),
};

// ---------- Under the Sea ----------

const SEA = {
  rock: ['#1a2244', '#262f5a', '#363f72', '#4a548a', '#6470a2', '#8894bc', '#b0bad4'],
  kelp: ['#16362e', '#1f4a38', '#2c6040', '#3e7a48', '#589650', '#7cb45a', '#a8d06a', '#d4e888'],
};
// coral colours, each a ramp dark .. light
const CORAL = [ramp('#ff7a5a', 3, 3), ramp('#c86ae0', 3, 3), ramp('#ffc83a', 3, 3), ramp('#ff6aa8', 3, 3), ramp('#5ad8c8', 3, 3)];

/** Brain coral: a dome of winding ridges and grooves. */
function brainCoral(s, cx, fy, rx, P, seed) {
  const ry = rx * 0.72;
  for (let y = Math.floor(fy - ry * 2); y <= fy; y += 1) for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x += 1) {
    const dx = (x + 0.5 - cx) / rx; const dy = (y + 0.5 - (fy - ry * 0.85)) / ry;
    if (dx * dx + dy * dy > 1 || y > fy) continue;
    const l = -(dx * 0.55 + dy * 0.85);
    let i = l > 0.45 ? 5 : l > 0 ? 4 : l > -0.45 ? 3 : 2;
    const g = Math.sin((x * 0.9 + vnoise(x, y, 5, seed) * 9 + y * 0.35) * 1.3);
    if (g > 0.55) i -= 2; else if (g > 0.2) i -= 1;
    if (rx > 6 && h2(x, y, seed) > 0.96) i = 6;
    s.set(x, y, P[clamp(i, 0, 6)], tg('coral', P[3]));
  }
}

/** Branching coral: arms forking up from the rock, lit tips and pale polyps. */
function staghorn(s, x0, y0, size, P, seed, wilt) {
  const tag = tg('coral', P[3]);
  const arm = (x, y, len, ang, depth, w) => {
    const n = Math.max(2, Math.round(len * 1.5));
    let xx = x; let yy = y;
    for (let i = 1; i <= n; i += 1) {
      const t = i / n; const a = ang + wilt * 0.12 * Math.sign(ang || 1) * t;
      xx = x + Math.sin(a) * len * t; yy = y - Math.cos(a) * len * t;
      for (let d = 0; d < w; d += 1) s.set(Math.round(xx) + d, Math.round(yy), d === 0 && w > 1 ? P[4] : P[3], tag);
    }
    if (depth <= 0 || len < 3) { s.set(Math.round(xx), Math.round(yy), P[6], tag); s.set(Math.round(xx) + 1, Math.round(yy), P[5], tag); s.set(Math.round(xx), Math.round(yy) - 1, P[5], tag); return; }
    const sp = 0.45 + h2(depth, seed, 3) * 0.25;
    arm(xx, yy, len * 0.72, ang - sp, depth - 1, Math.max(1, w - 1));
    arm(xx, yy, len * 0.68, ang + sp, depth - 1, Math.max(1, w - 1));
    if (depth >= 2 && h2(seed, depth, 4) > 0.5) arm(xx, yy, len * 0.55, ang + (h2(depth, seed, 5) - 0.5) * 0.4, depth - 2, 1);
  };
  const depth = size < 6 ? 1 : size < 10 ? 2 : 3;
  arm(x0, y0, size * 0.5, -0.5, depth, size > 9 ? 3 : 2);
  arm(x0 + 1, y0, size * 0.58, 0.1, depth, size > 9 ? 3 : 2);
  if (size > 7) arm(x0 + 2, y0, size * 0.45, 0.65, depth - 1, 2);
  // polyps
  s.b.each((x, y) => { if (s.kind(x, y) === 'coral' && h2(x, y, seed + 9) > 0.93 && s.get(x, y - 1)) s.set(x, y, '#fff4e8'); });
}

/** A sea fan: a lacy fan on a short stalk. */
function seaFan(s, cx, fy, r, P, wilt) {
  const tag = tg('coral', P[3]); const by = fy - 2;
  const lean = wilt * 0.08;
  for (let y = Math.floor(by - r * 1.15 - 1); y <= by; y += 1) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x += 1) {
    const dx = x + 0.5 - cx - (by - y) * lean; const dy = (y + 0.5 - by) * 1.15;
    const d = Math.hypot(dx, dy);
    if (d > r || y > by - 1) continue;
    const a = Math.atan2(dy, dx);
    const spoke = Math.abs(((a / Math.PI) * (6 + r * 0.4) + 20) % 1 - 0.5) > 0.34;
    const arc = d > r - 1 || Math.abs(d - r * 0.66) < 0.5 || Math.abs(d - r * 0.36) < 0.5;
    if (!spoke && !arc) { if ((x + y) % 2 === 0 && d < r - 1) s.set(x, y, P[2], tag); continue; }
    s.set(x, y, d > r - 1 ? P[5] : dx < 0 ? P[4] : P[3], tag);
  }
  for (let y = by - 2; y <= fy; y += 1) { s.set(Math.round(cx), y, P[1], tag); s.set(Math.round(cx) + 1, y, P[2], tag); }
}

/** Giant kelp: stalks swaying up from a holdfast, long blades and golden floats. */
function kelpStand(s, fx, fy, H, n, wilt, seed) {
  const K = SEA.kelp; const tag = tg('leaf', K[3]);
  for (let st = 0; st < n; st += 1) {
    const bx = fx - (n - 1) * 2 + st * 4; const top = Math.round(H * (0.75 + h2(st, seed, 2) * 0.25));
    for (let k = 0; k < top; k += 1) {
      const y = fy - k; const sway = Math.sin(k / 6 + st * 2 + seed) * 2 + (k / top) ** 2 * wilt * 3 * (st % 2 ? 1 : -1);
      const x = Math.round(bx + sway);
      s.set(x, y, K[3], tag); s.set(x + 1, y, K[2], tag);
      if ((k + st * 3) % 6 === 0 && k > 2 && k < top - 2) {
        const dir = (Math.floor(k / 6) + st) % 2 ? 1 : -1; const bl = 3 + Math.min(4, Math.round(H / 14));
        for (let q = 1; q <= bl; q += 1) { const xx = x + dir * q; const yy = y - Math.round(q * 0.45) + Math.round(wilt * q * 0.35); s.set(xx, yy, q > bl - 2 ? K[6] : K[5], tag); s.set(xx, yy + 1, K[4], tag); }
        s.set(x + dir, y + 1, '#e0c058', tg('fruit', '#c8a040'));
      }
    }
    const tx = Math.round(bx + Math.sin(top / 6 + st * 2 + seed) * 2 + wilt * (st % 2 ? 1 : -1));
    s.set(tx, fy - top, K[7], tag); s.set(tx + 1, fy - top + 1, K[6], tag);
  }
}

function reef(s, kind, stage, wilt, v) {
  const fx = 40; const fy = 80;
  const P = CORAL[(v + (kind === 'fan' ? 1 : kind === 'brain' ? 2 : 0)) % CORAL.length];
  const seed = v * 13 + 5;
  // the bare rock the reef grows over: it stays, and the coral covers more of it
  const rw = kind === 'kelp' ? 7 : 9; const rh = kind === 'kelp' ? 3 : 4.5;
  s.shadow(fx + 2, fy, rw + 2 + stage * 1.6, 2 + stage * 0.3, 0.26);
  if (kind === 'brain') {
    rockLump(s, fx, fy, rw, rh, SEA.rock, seed);
    if (stage === 0) { dab(s, fx - 2, fy - 7, ['ab.b', '.a..'], { a: P[3], b: P[5] }, tg('coral', P[3])); return; }
    const rx = [0, 5, 8, 11, 14, 17][stage] - wilt * 0.6;
    brainCoral(s, fx + 1, fy, rx, P, seed);
    if (stage >= 3) brainCoral(s, fx - rx * 0.75, fy + 1, rx * 0.5, CORAL[(v + 3) % 5], seed + 2);
    if (stage >= 4) staghorn(s, fx + rx * 0.7, fy - 1, stage * 1.4, CORAL[(v + 4) % 5], seed + 4, wilt);
  } else if (kind === 'staghorn') {
    rockLump(s, fx, fy, rw, rh, SEA.rock, seed);
    if (stage === 0) { dab(s, fx, fy - 9, ['.c', 'bc', 'b.'], { b: P[3], c: P[5] }, tg('coral', P[3])); return; }
    staghorn(s, fx - 1, fy - 5, [0, 7, 11, 15, 19, 23][stage], P, seed, wilt);
    if (stage >= 3) staghorn(s, fx - 7, fy - 2, stage * 2.2, CORAL[(v + 2) % 5], seed + 6, wilt);
    if (stage >= 5) brainCoral(s, fx + 7, fy + 1, 5, CORAL[(v + 3) % 5], seed + 7);
  } else if (kind === 'fan') {
    rockLump(s, fx, fy, rw, rh, SEA.rock, seed);
    if (stage === 0) { s.set(fx, fy - 9, P[4], tg('coral', P[3])); s.set(fx, fy - 10, P[5], tg('coral', P[3])); s.set(fx + 1, fy - 10, P[3], tg('coral', P[3])); return; }
    const r = [0, 6, 9, 13, 17, 21][stage];
    if (stage >= 4) seaFan(s, fx - 8, fy - 3, r * 0.6, CORAL[(v + 3) % 5], wilt);
    seaFan(s, fx + 1, fy - 5, r, P, wilt);
    if (stage >= 3) brainCoral(s, fx + 7, fy + 1, 4 + stage * 0.4, CORAL[(v + 2) % 5], seed + 3);
  } else {
    rockLump(s, fx, fy, rw, rh, SEA.rock, seed);
    if (stage === 0) { kelpStand(s, fx, fy - 4, 5, 1, wilt, seed); return; }
    kelpStand(s, fx, fy - 4, [0, 12, 22, 34, 46, 58][stage], [0, 1, 2, 2, 3, 4][stage], wilt, seed);
    if (stage >= 3) brainCoral(s, fx - 8, fy + 1, 3 + stage * 0.5, CORAL[(v + 1) % 5], seed + 1);
  }
  // the grown reef: a starfish on the rock and bubbles rising
  if (stage === 5) {
    dab(s, fx + 4, fy - 2, ['.a.', 'aba', 'a.a'], { a: '#ff8a4a', b: '#ffd0a0' }, tg('fruit', '#e06a3a'));
    if (wilt < 2) [[-3, 46], [-1, 52], [-4, 57]].forEach(([dx, dy]) => s.set(fx + dx + 12, fy - dy * (kind === 'kelp' ? 1.15 : 0.8), '#c8f0ff', 'fx'));
  }
}

TREES['bg-ocean'] = {
  kinds: ['brain', 'staghorn', 'fan', 'kelp'],
  draw: (s, kind, stage, wilt, v) => reef(s, kind, stage, wilt, v),
};

FLOWERS['bg-ocean'] = {
  draw(s, kind, stage, wilt, old, v) {
    const pale = (c) => (old ? mix(c, '#f0f0e8', 0.12 * old) : c);
    s.shadow(FX, FY + 1, 6, 1.4, 0.22);
    // a pebble they grow on
    rockLump(s, FX + (v === 1 ? 2 : 0), FY + 1, 4, 1.6, SEA.rock, v + kind * 5);
    if (stage === 0) { [[-2, -3], [1, -4], [3, -2]].forEach(([dx, dy], i) => s.set(FX + dx, FY + dy, CORAL[(kind + i) % 5][5], tg('coral', CORAL[kind][3]))); return; }
    if (kind === 0) {
      // anemones: a soft column and a crown of waving tentacles, glowing at the tips
      const C = [['#c04a8a', '#ff7ab8', '#ffc0e0', '#fff0f8'], ['#7a4ab8', '#b07ae8', '#d8b8ff', '#f4ecff'], ['#3a9a7a', '#5ad8a8', '#a8f4d0', '#ecfff6']][v].map(pale);
      const n = stage === 1 ? 5 : stage === 2 ? 7 : 11; const len = stage === 1 ? 2 : stage === 2 ? 4 : 6;
      for (let k = 0; k < n; k += 1) {
        const bx = FX - n * 0.45 + k * 0.9; const l = len + Math.round(Math.sin(k * 1.3 + v) * 1.2) - Math.floor(wilt / 2);
        for (let j = 0; j < l; j += 1) {
          const x = Math.round(bx + Math.sin(j / 2 + k) * 1.1 + (j / l) * (k - n / 2) * 0.25 * (1 + wilt * 0.5)); const y = FY - 2 - j + Math.round((j / l) ** 2 * wilt);
          s.set(x, y, j > l - 2 ? C[3] : j > l - 3 ? C[2] : C[1], tg('fl', C[0]));
        }
      }
      for (let x = -2; x <= 2; x += 1) s.set(FX + x, FY - 1, x < 0 ? C[1] : C[0], tg('fl', C[0]));
      return;
    }
    if (kind === 1) {
      const P = CORAL[[0, 2, 4][v]].map(pale);
      staghorn(s, FX - 1, FY - 1, [0, 4, 6, 9][stage], P, v + 3, wilt);
      if (stage === 3) staghorn(s, FX + 3, FY, 5, CORAL[(v + 3) % 5].map(pale), v + 7, wilt);
      return;
    }
    if (kind === 2) {
      const P = CORAL[[1, 3, 0][v]].map(pale);
      seaFan(s, FX, FY - 1, [0, 4, 6, 8][stage], P, wilt);
      return;
    }
    // tube sponges: bright tubes with dark open mouths
    const P = [ramp('#ffb83a', 3, 3), ramp('#b06ae8', 3, 3), ramp('#ff6a4a', 3, 3)][v].map(pale);
    const tubes = [[-3, 6], [0, 9], [3, 5], [5, 3]].slice(0, stage === 1 ? 2 : 4);
    tubes.forEach(([dx, h], i) => {
      const hh = Math.round(h * [0, 0.4, 0.7, 1][stage]) + 1 - Math.floor(wilt / 2);
      const lean = wilt >= 2 ? (dx < 0 ? -1 : 1) : 0;
      for (let k = 0; k < hh; k += 1) { const x = FX + dx + Math.round((k / hh) * lean * 2); s.set(x, FY - 1 - k, P[4], tg('coral', P[3])); s.set(x + 1, FY - 1 - k, i % 2 ? P[2] : P[3], tg('coral', P[3])); }
      const x = FX + dx + lean * 2; s.set(x, FY - hh, P[1], tg('coral', P[3])); s.set(x + 1, FY - hh, P[0], tg('coral', P[3])); s.set(x, FY - hh - 1, P[5], tg('coral', P[3])); s.set(x + 1, FY - hh - 1, P[5], tg('coral', P[3]));
    });
  },
};

// a little one of the reef's clownfish (sealife.js), shaded as they are: T its back, S its side, B
// its belly, W w the white bars edged in k, f its fins and tail, K the eye
const CLOWN = [
  ['.....ff.....', '...TkWkTkWT.', 'f.SSkWkSkWSS', 'ffSSkWkSkWKS', 'f.BBkwkBkwB.'],
  ['.....ff.....', '...TkWkTkWT.', '.fSSkWkSkWSS', '.fSSkWkSkWKS', '..BBkwkBkwB.'],
];
const SEAHORSE = [
  ['..hhh.', '.hhhKh', '.hhh.nn', '.dhh...', 'ddhh...', '.dhh...', '..hhh..', '...hh..', '..hd...', '..dh...'],
  ['..hhh.', '.hhhKh', '.hhh.nn', '..hhd..', '.hhdd..', '.hhd...', '..hhh..', '...hh..', '...hd..', '..hd...'],
];
const RAY = [
  ['......ww.....', '.....wwwww...', '....wwwwwwww.', 'tttbbbbbbbbKb', '....dddddddd.', '.....ddddd...', '......dd.....'],
  ['.............', '.....wwww....', '...wwwwwwwww.', 'tttbbbbbbbbKb', '...ddddddddd.', '.....dddd....', '.............'],
];
const SEATURTLE = [
  ['....ff..........', '.....ff.........', '...ssssss.......', '..sSsSsSss..hh..', 'tsSsSsSsSssshhKh', '..ssssssss..hhh.', '....dd...ff.....', '.....dd...ff....'],
  ['................', '.....ff.........', '...sssssf.......', '..sSsSsSss..hh..', 'tsSsSsSsSssshhKh', '..ssssssss..hhh.', '.....dd.ff......', '................'],
];

CRITTERS['bg-ocean'] = [
  { id: 'clownfish', frames: 2, size: [14, 7], moves: 'swim', level: 1 },
  { id: 'seahorse', frames: 2, size: [9, 12], moves: 'swim', level: 2, variants: 2 },
  { id: 'ray', frames: 2, size: [15, 9], moves: 'swim', level: 3 },
  { id: 'turtle', frames: 2, size: [18, 10], moves: 'swim', level: 4 },
];
CRITTERS_ART['bg-ocean'] = {
  clownfish: (f) => critterOf('bg-ocean', CLOWN[f], { T: ['#e8590c', 'fur'], S: ['#ff922b', 'fur'], B: ['#ffa94d', 'fur'], W: ['#ffffff', 'fur'], w: ['#e4e2f0', 'fur'], k: ['#a8400e', 'fur'], f: ['#f07020', 'fur'] }),
  seahorse: (f, v) => { const C = v ? ['#ff9ac0', '#d86a98'] : ['#ffc83a', '#e0962a']; return critterOf('bg-ocean', SEAHORSE[f], { h: [C[0], 'fur'], d: [C[1], 'fur'], n: [C[1], 'fur'] }); },
  ray: (f) => critterOf('bg-ocean', RAY[f], { w: ['#8aa4c8', 'fur'], b: ['#6a84b0', 'fur'], d: ['#4e6694', 'fur'], t: ['#4e6694', 'fur'] }),
  turtle: (f) => critterOf('bg-ocean', SEATURTLE[f], { s: ['#6a8a4a', 'fur'], S: ['#a8b860', 'fur'], f: ['#8aa86a', 'fur'], d: ['#6a8a5a', 'fur'], h: ['#9ab878', 'fur'], t: ['#8aa86a', 'fur'] }),
};

// ---------- Moon Base ----------

const MOON = {
  dust: ['#22213a', '#302f52', '#403f68', '#52537e', '#666a96', '#7c80ac', '#9498c2', '#b2b4d4'],
  steel: ['#252a40', '#363d5a', '#4c5476', '#667092', '#8690b0', '#a8b0cc', '#ccd2e4', '#eef0f8'],
  moss: ['#0e3a3a', '#145a4a', '#1e7a58', '#2ea064', '#4ec878', '#8ae890', '#d0ffc0'],
};
const GEMS = [ramp('#5ae8e0', 3, 3), ramp('#ff8ad8', 3, 3), ramp('#b08aff', 3, 3), ramp('#ffd85a', 3, 3)];

/** A crystal shard standing on base: a prism with a pointed tip, lit on its left face. */
function shard(s, cx0, base, w, h, P, lean = 0, kind = 'crys') {
  const tag = tg(kind, P[2]); const tip = Math.max(2, w * 0.9);
  for (let y = Math.floor(base - h); y <= base; y += 1) {
    const yy = y - (base - h);
    const half = yy < tip ? (yy / tip) * (w / 2) : w / 2;
    const cx = cx0 + lean * ((base - y) / h) * 4;
    for (let x = Math.floor(cx - half); x <= cx + half; x += 1) {
      const u = (x + 0.5 - cx) / Math.max(0.5, half);
      let i = u < -0.35 ? 5 : u < 0.25 ? 4 : 2;
      if (yy < tip && u < 0.25) i += 1;
      if (Math.abs(u - 0.25) < 0.14 && half > 1.5) i = 6;
      if (yy > h * 0.75 && i > 2) i -= 1;
      s.set(x, y, P[clamp(i, 0, 6)], tag);
    }
  }
}

/** A little crater ring of moon dust round a foot. */
function craterRing(s, fx, fy, rx) {
  for (let y = fy - 2; y <= fy + 2; y += 1) for (let x = Math.floor(fx - rx - 1); x <= fx + rx + 1; x += 1) {
    const d = ((x + 0.5 - fx) / (rx + 1)) ** 2 + ((y + 0.5 - fy) / 2.4) ** 2;
    if (d > 1) continue;
    s.set(x, y, d > 0.55 ? (y < fy ? MOON.dust[3] : MOON.dust[6]) : MOON.dust[y < fy ? 2 : 4], 'ground');
  }
}

function crystalTree(s, stage, wilt, v) {
  const fx = 40; const fy = 80; const P = GEMS[v % 4]; const Q = GEMS[(v + 1) % 4];
  craterRing(s, fx, fy, 4 + stage * 1.6);
  const H = [5, 10, 16, 24, 32, 40][stage] - wilt * 2;
  s.glow(fx, fy - 1, 6 + stage * 3, 2.5 + stage * 0.6, P[5], 0.5);
  if (stage >= 3) s.glow(fx, fy - H * 0.5, 6 + stage * 2, H * 0.55, P[5], 0.16, true);
  if (stage === 0) { shard(s, fx, fy - 1, 3, 5, P); shard(s, fx + 2, fy, 2, 3, P, 1); return; }
  const sag = wilt * 0.25;
  // side shards first (behind), the tall middle one, then the little ones in front
  const sides = [[-0.45, 0.55, -0.6, 0.62], [0.42, 0.6, 0.7, 0.55], [-0.75, 0.38, -1, 0.5], [0.78, 0.34, 1.1, 0.48], [-0.2, 0.7, -0.3, 0.58], [0.25, 0.66, 0.4, 0.6]];
  sides.slice(0, [0, 2, 2, 4, 5, 6][stage]).forEach(([dx, hf, lean, wf], k) => shard(s, fx + dx * (6 + stage * 3), fy - 1, Math.max(2, (3 + stage) * wf), H * hf, k % 3 === 2 ? Q : P, lean + sag * Math.sign(lean)));
  shard(s, fx, fy - 1, 3 + stage * 0.9, H, P, (v % 2 ? 0.2 : -0.2) + sag);
  if (stage >= 2) [[-3, 0.25, -0.8], [4, 0.2, 0.9], [1, 0.3, 0.2]].slice(0, stage - 1).forEach(([dx, hf, lean]) => shard(s, fx + dx, fy + 1, 2.4, H * hf + 2, Q, lean));
  // sparkles in the air round it
  if (stage >= 4 && wilt < 2) [[-12, 0.6], [11, 0.8], [-7, 1.05], [14, 0.4]].forEach(([dx, hf], k) => { if (k < stage - 1) { const x = fx + dx; const y = Math.round(fy - H * hf); s.set(x, y, '#ffffff', 'fx'); s.set(x - 1, y, P[5], 'fx'); s.set(x + 1, y, P[5], 'fx'); s.set(x, y - 1, P[5], 'fx'); s.set(x, y + 1, P[5], 'fx'); } });
  s.b.each((x, y) => { if (s.kind(x, y) === 'crys' && h2(x, y, v + 4) > 0.985) s.set(x, y, '#ffffff'); });
}

function greenhouse(s, stage, wilt, v) {
  const fx = 40; const fy = 80; const ST = MOON.steel;
  const glassK = ['#5ab8c8', '#8ad8e0', '#c8f4f8'];
  const plants = [MOON.moss, ramp('#7ad84a', 3, 3), ramp('#4ab8a0', 3, 3)];
  const bloom = [ramp('#ff7ad0', 2, 3), ramp('#ffd84a', 2, 3), ramp('#7ae0ff', 2, 3)];
  const r = [5, 6, 9, 12, 15, 18][stage];
  s.shadow(fx + 2, fy, r + 2, 2.4, 0.26);
  // the steel ring it stands on, with little lights
  for (let x = fx - r - 1; x <= fx + r + 1; x += 1) for (let y = fy - 2; y <= fy; y += 1) s.set(x, y, y === fy - 2 ? ST[6] : y === fy - 1 ? ST[4] : ST[3], tg('metal', ST[3]));
  if (stage >= 2) for (let x = fx - r + 2; x < fx + r; x += 5) s.set(x, fy - 1, (x / 5) % 2 ? '#ffd43b' : '#74f0c0', 'fx');
  if (stage === 0) {
    for (let y = fy - 6; y < fy - 2; y += 1) s.set(fx, y, MOON.moss[4], tg('leaf', MOON.moss[3]));
    s.set(fx - 1, fy - 6 + (wilt ? 1 : 0), MOON.moss[5], tg('leaf', MOON.moss[3])); s.set(fx + 1, fy - 6 + (wilt ? 1 : 0), MOON.moss[6], tg('leaf', MOON.moss[3]));
    return;
  }
  const top = fy - 3; const ry = r * 0.95;
  const inDome = (x, y) => y <= top && ((x + 0.5 - fx) / r) ** 2 + ((y + 0.5 - top) / ry) ** 2 <= 1;
  // the plants inside (drawn, then seen through the glass)
  const inner = new Sprite(s.map, 80, 84, 40, 80, 4);
  const n = [0, 2, 3, 4, 5, 6][stage];
  for (let k = 0; k < n; k += 1) {
    const px = fx - r + 3 + Math.round(((k + 0.5) / n) * (r * 2 - 6)); const hgt = Math.round(ry * (0.35 + h2(k, v, 3) * 0.45)) - wilt;
    const P = plants[(k + v) % 3];
    leafMass(inner, [[px, top - hgt * 0.5, Math.max(2, hgt * 0.45)], [px + 1, top - hgt * 0.25, Math.max(2, hgt * 0.4)]], P, { seed: k + v, kind: 'leaf', thin: wilt });
    if (stage >= 3 && h2(k, stage, 9) > wilt * 0.3) { const B = bloom[(k + v) % 3]; dab(inner, px - 1, Math.round(top - hgt * 0.7), ['.a.', 'aba', '.a.'], { a: B[2], b: B[4] }, tg('fl', B[2])); }
  }
  inner.b.each((x, y) => { const c = inner.b.get(x, y); if (c && inDome(x, y)) s.set(x, y, c, inner.b.tag(x, y)); });
  // the glass: tinted, lit at the top left, steel ribs
  for (let y = Math.floor(top - ry - 1); y <= top; y += 1) for (let x = fx - r - 1; x <= fx + r + 1; x += 1) {
    if (!inDome(x, y)) continue;
    const dx = (x + 0.5 - fx) / r; const dy = (y + 0.5 - top) / ry; const d = dx * dx + dy * dy;
    const c = s.get(x, y);
    const rib = Math.abs(dx) < 0.06 || Math.abs(Math.abs(dx) - 0.55) < 0.06 || Math.abs(d - 1) < 0.12 / r * 8;
    if (rib) { s.set(x, y, d > 0.85 ? ST[5] : ST[4], tg('metal', ST[4])); continue; }
    const shine = dx < -0.2 && dy < -0.3 && Math.abs(dx + dy + 0.95) < 0.12;
    if (shine) { s.set(x, y, '#ffffff', tg('glass', '#ffffff')); continue; }
    if (c) s.set(x, y, mix(c, glassK[1], 0.3), s.b.tag(x, y));
    else s.set(x, y, mix(MOON.dust[2], glassK[0], 0.35 + (dy < -0.5 ? 0.1 : 0)), tg('glass', glassK[0]));
  }
  if (stage >= 3) { s.set(fx, Math.floor(top - ry - 1), ST[6], tg('metal', ST[4])); s.set(fx, Math.floor(top - ry - 2), ST[5], tg('metal', ST[4])); s.set(fx, Math.floor(top - ry - 3), wilt >= 2 ? '#8a6a5a' : '#ff6a6a', 'fx'); }
  if (stage >= 4) { const dx = fx + Math.round(r * 0.45); dab(s, dx - 2, top - 6, ['.dd.', 'dDDd', 'dDDd', 'dDDd', 'dDDd', 'dddd'], { d: ST[2], D: ST[3] }, tg('metal', ST[3])); s.set(dx, top - 3, '#ffd43b', 'fx'); }
  s.glow(fx, fy - 1, r + 6, 4, '#8af0c0', 0.3);
}

function glowPod(s, stage, wilt, v) {
  const fx = 40; const fy = 80; const P = [ramp('#3ab8b0', 3, 3), ramp('#8a6ae0', 3, 3)][v % 2]; const B = [ramp('#ff7ad8', 2, 3), ramp('#7af0ff', 2, 3), ramp('#ffe07a', 2, 3)][v % 3];
  craterRing(s, fx, fy, 3 + stage);
  if (stage === 0) { sprouts(s, v % 3, [P[2], P[3], P[4], P[5]], null, wilt); return; }
  const H = [0, 8, 14, 22, 30, 38][stage] - wilt * 2;
  s.shadow(fx + 2, fy, 5 + stage * 2, 2, 0.24);
  // a curling stalk, its leaves arching out, glowing pods hanging from it
  const stalks = stage >= 4 ? [[0, 1], [-5, 0.7], [5, 0.62]] : stage >= 2 ? [[0, 1], [-3, 0.65]] : [[0, 1]];
  stalks.forEach(([dx, hf], k) => {
    const h = Math.round(H * hf); let tx = fx + dx; let ty = fy;
    for (let i = 0; i <= h; i += 1) { const t = i / h; tx = Math.round(fx + dx + Math.sin(t * 3 + v + k) * 1.5 + (dx ? dx * t * 0.6 : 0)); ty = fy - i; s.set(tx, ty, P[t > 0.7 ? 4 : 3], tg('leaf', P[3])); if (h > 12) s.set(tx + 1, ty, P[2], tg('leaf', P[3])); }
    // the curl at the top
    dab(s, tx - 1, ty - 2, wilt >= 2 ? ['..', 'aa', '.a'] : ['.aa', 'a..', 'aa.'], { a: P[4] }, tg('leaf', P[3]));
    const fl = Math.max(4, h * 0.45);
    frond(s, tx, ty + 2, -0.4 + k * 0.2, fl, 2 + wilt * 2, P, { w: 1.6, kind: 'leaf', k });
    frond(s, tx, ty + 3, 3.4 - k * 0.2, fl * 0.9, 2 + wilt * 2, P, { w: 1.6, kind: 'leaf', k: k + 2, back: true });
    if (stage >= 2) {
      const pods = stage >= 4 ? 3 : stage >= 3 ? 2 : 1;
      for (let q = 0; q < pods; q += 1) {
        const px = tx + [3, -3, 5][q] + (wilt ? 0 : 0); const py = ty + 4 + q * 3 + wilt;
        s.set(px, py - 1, P[2], tg('leaf', P[3]));
        dab(s, px - 1, py, ['.b.', 'bcb', 'aba'], { a: B[1], b: B[3], c: wilt >= 2 ? B[3] : '#ffffff' }, tg('fruit', B[1]));
        if (wilt < 2) s.glow(px + 0.5, py + 1.5, 5, 4.5, B[4], 0.32, true);
      }
    }
  });
  s.glow(fx, fy, 8 + stage * 2, 3, P[5], 0.3);
}

TREES['bg-space'] = {
  kinds: ['crystal', 'dome', 'pod', 'crystal', 'pod'],
  draw(s, kind, stage, wilt, v) {
    if (kind === 'crystal') return crystalTree(s, stage, wilt, v);
    if (kind === 'dome') return greenhouse(s, stage, wilt, v);
    return glowPod(s, stage, wilt, v);
  },
};

FLOWERS['bg-space'] = {
  draw(s, kind, stage, wilt, old, v) {
    const pale = (c) => (old ? mix(c, '#e8e8f4', 0.14 * old) : c);
    const DS = [MOON.dust[2], MOON.dust[3], MOON.dust[4], MOON.dust[6]];
    if (stage === 0) { sprouts(s, v, [MOON.moss[2], MOON.moss[3], MOON.moss[5], MOON.moss[6]], DS, wilt); return; }
    s.shadow(FX, FY + 1, 7, 1.4, 0.24);
    if (kind === 0) {
      // moon moss: a soft glowing mound; in bloom, spore stalks with bright tips
      const M = MOON.moss.map(pale);
      leafMass(s, [[FX - 3, FY - 2, 3.5], [FX + 3, FY - 2, 3.5], [FX, FY - 3, 4]].map(([x, y, r]) => [x, y + 1, r * (stage === 1 ? 0.7 : 1)]), M, { seed: v + 2, kind: 'moss', squash: 0.7, thin: wilt });
      if (stage >= 2) [[-4, 4], [0, 6], [3, 5], [5, 3], [-2, 5]].slice(0, stage === 2 ? 3 : 5).forEach(([dx, h]) => { const hh = h + (stage === 3 ? 2 : 0) - wilt; for (let k = 1; k < hh; k += 1) s.set(FX + dx + (wilt >= 2 && k > hh / 2 ? 1 : 0), FY - 3 - k, M[4], tg('stem', M[3])); s.set(FX + dx + (wilt >= 2 ? 1 : 0), FY - 3 - hh, stage === 3 ? '#e8ffd0' : M[5], tg('fl', M[5])); });
      if (stage === 3 && wilt < 2) s.glow(FX, FY - 6, 9, 6, '#a8ffc0', 0.28, true);
      return;
    }
    if (kind === 1) {
      const P = GEMS[[1, 2, 0][v]].map(pale); const Q = GEMS[[2, 0, 1][v]].map(pale);
      const k = [0, 0.4, 0.7, 1][stage];
      s.glow(FX, FY - 1, 8, 3, P[5], 0.4);
      shard(s, FX - 4, FY - 1, 2.5, 6 * k + 2 - wilt, Q, -0.6 - wilt * 0.2);
      shard(s, FX + 4, FY - 1, 2.5, 5 * k + 2 - wilt, Q, 0.6 + wilt * 0.2);
      shard(s, FX, FY - 1, 3.4, 10 * k + 2 - wilt, P, wilt * 0.15);
      if (stage === 3) { shard(s, FX - 2, FY, 2, 4, P, -0.3); shard(s, FX + 2, FY, 2, 3, Q, 0.3); if (wilt < 2) { s.set(FX - 6, FY - 9, '#ffffff', 'fx'); s.set(FX + 6, FY - 7, P[6], 'fx'); } }
      return;
    }
    if (kind === 2) {
      // a little glass cloche on a steel foot, a flower growing inside
      const ST = MOON.steel; const B = [ramp('#ff7ad0', 2, 3), ramp('#7ae0ff', 2, 3), ramp('#ffd84a', 2, 3)][v].map(pale);
      for (let x = FX - 5; x <= FX + 5; x += 1) { s.set(x, FY - 1, ST[5], tg('metal', ST[3])); s.set(x, FY, ST[3], tg('metal', ST[3])); }
      const h = [0, 3, 5, 7][stage] - (wilt >= 2 ? 1 : 0);
      for (let k = 1; k <= h; k += 1) s.set(FX + (wilt >= 2 && k > h - 2 ? 1 : 0), FY - 1 - k, MOON.moss[4], tg('stem', MOON.moss[3]));
      dab(s, FX - 2, FY - 3, ['a...a', '.a.a.'], { a: MOON.moss[5] }, tg('leaf', MOON.moss[3]));
      const tx = FX + (wilt >= 2 ? 1 : 0); const ty = FY - 2 - h;
      if (stage === 2) dab(s, tx, ty - 1, ['b', 'a'], { a: MOON.moss[4], b: B[2] }, tg('fl', B[2]));
      if (stage === 3) dab(s, tx - 1, ty - 1, wilt >= 2 ? ['bab'] : ['.c.', 'cwc', '.b.'], { a: B[1], b: B[2], c: B[3], w: '#ffffff' }, tg('fl', B[2]));
      for (let y = FY - 11; y <= FY - 2; y += 1) for (let x = FX - 5; x <= FX + 5; x += 1) {
        const d = ((x + 0.5 - FX) / 5) ** 2 + ((y + 0.5 - (FY - 2)) / 9) ** 2;
        if (d > 1) continue;
        const edge = d > 0.7;
        const c = s.get(x, y);
        if (c && !edge) s.set(x, y, mix(c, '#c8f4f8', 0.2));
        else if (edge) s.set(x, y, x < FX ? '#d8f8ff' : '#8ac8d8', tg('glass', '#8ac8d8'));
        else if ((x + y) % 2 === 0 && x < FX - 1 && y < FY - 6) s.set(x, y, '#e8fcff', tg('glass', '#e8fcff'));
      }
      s.set(FX, FY - 12, ST[6], tg('metal', ST[4]));
      if (stage === 3 && wilt < 2) s.glow(FX, FY - 6, 7, 7, B[3], 0.25, true);
      return;
    }
    // glow bulbs: alien tulips, round lamps on curling stalks
    const B = [ramp('#7ae0ff', 2, 3), ramp('#ff7ad8', 2, 3), ramp('#c0ff7a', 2, 3)];
    tuft(s, 4, [MOON.moss[1], MOON.moss[2], MOON.moss[3], MOON.moss[5]], { h: 2, seed: v });
    if (stage === 1) return;
    clump(s, v, stage, wilt, old, 12, [MOON.moss[2], MOON.moss[3]], (x, y, i) => {
      const C = B[(i + v) % 3].map(pale);
      if (stage === 2) { dab(s, x, y - 1, ['b', 'a'], { a: MOON.moss[4], b: C[2] }, tg('fl', C[2])); return; }
      dab(s, x - 1, y - 2, wilt >= 2 ? ['.b.', 'aba'] : ['.b.', 'bcb', 'aba'], { a: C[1], b: C[3], c: '#ffffff' }, tg('fl', C[2]));
      if (wilt < 2) s.glow(x + 0.5, y - 1, 4, 4, C[4], 0.3, true);
    });
  },
};

const GLOWBUG = [['a.a', '.b.', 'gGg'], ['.a.', 'aba', 'gGg']];
// A little one of the map's aliens (spacelife.js), facing right: o antenna bulbs, a stalks, H L G D
// skin light to dark, W E F its big shiny eyes, C cheeks, M its smile, s S T a romper, b B boots.
const ALIEN_TOP = [
  '.o....o.',
  '..a..a..',
  '.HLLLGG.',
  'HLLGGGGD',
  'LLWEGWED',
  'LGEFGEFD',
  'GGCGMMCD',
  '.GGGGGD.',
  '..DDDD..',
];
const ALIEN = [
  [...ALIEN_TOP, '.GsSSSTG', '..sSSST.', '..bB.bB.'],
  [...ALIEN_TOP, '.GsSSSTG', '..sSSST.', '.bB...bB'],
];
const MOONBUNNY = [
  ['.....ii....', '.....iei...', '.....hhhh..', '..ffffhhKh.', '.fffffhhhn.', 'wffffffff..', '.fffffff...', '..dd..dd...'],
  ['......ii...', '......iei..', '......hhhh.', '..fffffhKh.', '.ffffffhhn.', 'wffffffff..', '.ffff..dd..', 'dd.........'],
];
const JELLY = [
  ['..bbbb..', '.bBwBBb.', 'bBBBBBBb', 'bbbbbbbb', '.t.t.t..', '.t.t..t.', 't..t.t..', '...t....'],
  ['..bbbb..', '.bBwBBb.', 'bBBBBBBb', '.bbbbbb.', '..t.t.t.', '.t.t.t..', '..t..t..', '.t......'],
];

CRITTERS['bg-space'] = [
  { id: 'glowbug', frames: 2, size: [3, 3], moves: 'fly', level: 1, variants: 3 },
  { id: 'alien', frames: 2, size: [10, 14], moves: 'walk', level: 2 },
  { id: 'moonbunny', frames: 2, size: [12, 10], moves: 'walk', level: 3 },
  { id: 'jelly', frames: 2, size: [10, 9], moves: 'fly', level: 4, variants: 2 },
];
CRITTERS_ART['bg-space'] = {
  glowbug: (f, v) => { const C = ['#a8ff8a', '#7ae8ff', '#ffd87a'][v]; return critterOf('bg-space', GLOWBUG[f], { a: ['#d8e8ff', 'fx'], b: ['#3a3a5a', 'fur'], g: ['#ffffff', 'glow'], G: [C, 'glow'] }, { glow: [1.5, 2.5, 4.5, 3.5, C, 0.55] }); },
  alien: (f) => {
    // its own spring green (the grown-ups are green, lime and teal), in a sky-blue romper
    const K = ['#2a6a3a', '#45a04e', '#7ad86a', '#b8f49a', '#ecffd8']; const S = ['#24508e', '#3a7ad0', '#6ab0f4', '#b4dcff'];
    return critterOf('bg-space', ALIEN[f], {
      o: ['#ffe45c', 'bulb'], a: [K[1], 'skin'], H: [K[4], 'skin'], L: [K[3], 'skin'], G: [K[2], 'skin'], D: [K[1], 'skin'],
      W: ['#ffffff', 'skin'], E: ['#1a1430', 'skin'], F: ['#3d3f8e', 'skin'], C: [mix(K[2], '#ff7a9c', 0.55), 'skin'], M: ['#5a1a2e', 'skin'],
      s: [S[3], 'suit'], S: [S[2], 'suit'], T: [S[1], 'suit'], b: '#424258', B: '#262634',
    }, { feet: true, shadow: [4, 1.1], edges: { skin: [mix(K[0], K[1], 0.35), K[0]], bulb: [K[0], K[0]], suit: [S[0], S[0]] } });
  },
  moonbunny: (f) => critterOf('bg-space', MOONBUNNY[f], { f: '#e8e8f8', h: '#f4f4ff', d: '#b8b8d8', i: '#f8c0d8', e: '#f4f4ff', n: '#ff9ac0', w: '#ffffff' }, { feet: true, shadow: [4, 1.2], glow: [5, 4, 8, 6, '#e8e8ff', 0.25] }),
  jelly: (f, v) => { const C = v ? ['#ff9ae0', '#ffc8f0', '#c86ab0'] : ['#8ae8ff', '#c8f8ff', '#5aa8d0']; return critterOf('bg-space', JELLY[f], { b: [C[0], 'fur'], B: [C[1], 'fur'], w: ['#ffffff', 'fur'], t: [C[2], 'glow'] }, { glow: [4, 3, 8, 7, C[1], 0.4] }); },
};

// ---------- the Royal Castle ----------

const HEDGE = ['#163828', '#1f4e34', '#2a663c', '#357e42', '#4c984a', '#72b458', '#a6d478'];
const ROSE = [['#7a1028', '#c8203a', '#f05060', '#ff9a9a'], ['#a03a6a', '#e070a0', '#ffa8c8', '#ffe0ec'], ['#b8a8b8', '#f4eef0', '#ffffff', '#ffe8b0'], ['#b06a1a', '#f0a030', '#ffd060', '#fff0b0']];

/** A rose: a tight swirl of petals. */
const roseHead = (s, x, y, C) => dab(s, x - 1, y - 1, ['cb.', 'bdb', '.ba'], { a: C[0], b: C[1], c: C[2], d: C[0] }, tg('fl', C[1]));

/** A clipped topiary: cone with a spiral (v 0), tiered balls (v 1) or a hedge peacock (v 2). */
function topiary(s, stage, wilt, v) {
  const fx = 40; const fy = 80; const shape = v % 3;
  // a ring of bark mulch round its foot
  for (let y = fy - 1; y <= fy + 1; y += 1) for (let x = fx - 7; x <= fx + 7; x += 1) if (inEll(x, y, fx + 0.5, fy + 0.5, 7, 1.8)) s.set(x, y, h2(x, y, 2) < 0.3 ? '#5a3a30' : '#7a4f3a', 'ground');
  if (stage === 0) { leafMass(s, [[fx, fy - 3, 3]], HEDGE, { seed: v, thin: wilt }); return; }
  s.shadow(fx + 2, fy, 6 + stage * 1.6, 2 + stage * 0.3, 0.24);
  const k = [0, 0.3, 0.45, 0.62, 0.8, 1][stage];
  const tag = tg('leaf', HEDGE[3]);
  // clipped leaves: a fine even texture, lit at the top left, shaggy when it wilts (unclipped sprigs)
  const blob = (cx, cy, rx, ry) => {
    for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y += 1) for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x += 1) {
      const dx = (x + 0.5 - cx) / rx; const dy = (y + 0.5 - cy) / ry; const d = dx * dx + dy * dy;
      const shag = wilt ? (h2(x, y, 7) < wilt * 0.12 ? 0.35 : 0) : 0;
      if (d > 1 + shag) continue;
      const l = -(dx * 0.6 + dy * 0.8) + ((x + y) % 2 ? 0.08 : -0.08);
      const i = l > 0.6 ? 5 : l > 0.15 ? 4 : l > -0.35 ? 3 : 2;
      s.set(x, y, HEDGE[i], tag);
    }
  };
  const stem = (y0, y1) => { for (let y = y0; y <= y1; y += 1) { s.set(fx, y, '#7a4f3a', tg('wood', '#6a4430')); s.set(fx + 1, y, '#5a3a30', tg('wood', '#6a4430')); } };
  const droop = wilt * 0.8;
  if (shape === 0 || stage <= 2) {
    // a cone with a spiral groove
    const H = Math.round(44 * k); const W = 13 * k + 2;
    stem(fy - 3, fy);
    for (let y = fy - 3 - H; y <= fy - 3; y += 1) {
      const t = (y - (fy - 3 - H)) / H; const half = Math.max(1, W * Math.min(1, t * 1.15)) + (wilt ? (h2(y, 1, 3) - 0.5) * wilt * 0.8 : 0);
      for (let x = Math.floor(fx - half); x <= fx + half; x += 1) {
        const u = (x + 0.5 - fx) / half;
        let i = u < -0.4 ? 5 : u < 0.2 ? 4 : u < 0.65 ? 3 : 2;
        if (stage >= 3 && Math.abs(((y * 0.35 + u * 1.6) % 2 + 2) % 2 - 1) < 0.18) i = Math.max(1, i - 2);
        if ((x + y) % 2 && i > 2) i -= 0;
        s.set(x, y + Math.round(droop * (1 - t) * 0.5), HEDGE[i], tag);
      }
    }
    if (stage === 5) dab(s, fx - 1, fy - 6 - H, ['.a.', 'aba', '.a.'], { a: '#f0c040', b: '#fff6c8' }, tg('fruit', '#c8902a'));
    return;
  }
  if (shape === 1) {
    stem(fy - 34 * k, fy);
    blob(fx, fy - 7 * k, 11 * k, 7 * k);
    blob(fx, fy - 24 * k + droop, 8 * k, 6 * k);
    blob(fx, fy - 38 * k + droop * 1.5, 5.5 * k, 5 * k);
    if (stage === 5) dab(s, fx - 1, Math.round(fy - 45 * k + droop * 1.5), ['.a.', 'aba', '.a.'], { a: '#f0c040', b: '#fff6c8' }, tg('fruit', '#c8902a'));
    return;
  }
  // a peacock of clipped hedge: a fanned tail with flowers for its eyes, a round body, a little head
  const T = 19 * k;
  for (let y = Math.floor(fy - 4 - T * 1.6); y <= fy - 4; y += 1) for (let x = Math.floor(fx - 4 - T); x <= fx - 4 + T; x += 1) {
    const dx = x + 0.5 - (fx - 4); const dy = (y + 0.5 - (fy - 4)) / 1.45; const d = Math.hypot(dx, dy);
    if (d > T || dy > 0) continue;
    const a = Math.atan2(dy, dx); const rib = Math.abs(((a / Math.PI) * 8 + 20) % 1 - 0.5) < 0.12;
    const l = -(dx / T) * 0.4 - (dy / T) * 0.7;
    s.set(x, y + Math.round(droop * d / T), HEDGE[rib ? 2 : l > 0.5 ? 5 : l > 0.1 ? 4 : 3], tag);
  }
  blob(fx + 4, fy - 9 * k, 8 * k, 7 * k);
  blob(fx + 9 * k, fy - 21 * k + droop, 3.5 * k, 4 * k);
  blob(fx + 10 * k, fy - 27 * k + droop * 1.4, 3 * k, 3 * k);
  sprinkle([fx - 4 - T, fy - 4 - T * 1.5, fx - 4 + T, fy - 8], 6, v + 5, (x, y) => s.kind(x, y) === 'leaf' && Math.hypot(x - fx + 4, (y - fy + 4) / 1.45) > T * 0.6, (x, y, q) => { if (h2(q, stage, 4) > wilt * 0.25) dab(s, x - 1, y - 1, ['.a.', 'aba', '.a.'], { a: '#3a8ae0', b: '#ffd84a' }, tg('fl', '#2a6ac0')); });
}

/** A rose bush that climbs a trellis arch as it grows. */
function roseBush(s, stage, wilt, v) {
  const C = ROSE[v % 4]; const C2 = ROSE[(v + 1) % 4];
  if (stage < 4) {
    bushy(s, stage, wilt, v, { P: HEDGE, BK: BARK.meadow, soil: SOIL, R: [0, 6, 9, 12, 0, 0], ry: 0.75, every: [0, 9, 8, 6], head: (x, y, k) => roseHead(s, x, y, k % 4 === 3 ? C2 : C) });
    return;
  }
  const fx = 40; const fy = 80; const half = stage === 5 ? 15 : 12; const H = stage === 5 ? 38 : 30;
  s.shadow(fx + 2, fy, half + 6, 3, 0.22);
  const W = ['#4a3036', '#7a5040', '#a87a58', '#d8b088'];
  // the trellis: two posts and an arch of thin laths
  for (const sx of [-1, 1]) for (let y = fy - H + half * 0.6; y <= fy; y += 1) { s.set(fx + sx * half, y, W[2], tg('wood', W[1])); s.set(fx + sx * half + 1, y, W[1], tg('wood', W[1])); }
  for (let a = 0; a <= Math.PI; a += 0.04) { const x = Math.round(fx - Math.cos(a) * half); const y = Math.round(fy - H + half * 0.6 - Math.sin(a) * half * 0.6); s.set(x, y, W[3], tg('wood', W[1])); s.set(x, y + 1, W[2], tg('wood', W[1])); }
  // leafy rose canes over it
  const cl = [];
  for (let a = 0.1; a <= Math.PI - 0.1; a += 0.42) cl.push([fx - Math.cos(a) * half, fy - H + half * 0.6 - Math.sin(a) * half * 0.6, 4.2]);
  for (const sx of [-1, 1]) for (let y = fy - 4; y > fy - H + half * 0.6; y -= 7) cl.push([fx + sx * half + sx * 0.5, y, 3.8]);
  leafMass(s, clumpsOf(cl.map(([x, y, r]) => [(x - fx) / 20, (y - fy) / 20, r / 20]), fx, fy, 20, wilt), HEDGE, { seed: v + 3, thin: wilt });
  const keep = (k) => h2(k, stage, 97) > wilt * 0.22;
  sprinkle([fx - half - 5, fy - H - 6, fx + half + 5, fy], 5, v + 6, (x, y) => s.kind(x, y) === 'leaf' && s.get(x, y - 1), (x, y, k) => { if (keep(k)) roseHead(s, x, y, k % 3 === 2 ? C2 : C); });
  if (stage === 5) for (let k = 0; k < 8; k += 1) { const x = fx + Math.round((h2(k, v, 4) - 0.5) * 30); const y = fy + Math.round(h2(v, k, 4) * 3) - 1; if (!s.get(x, y) && keep(k)) s.set(x, y, C[2], 'ground'); }
}

TREES['bg-castle'] = {
  kinds: ['apple', 'topiary', 'rose', 'pear', 'topiary'],
  draw(s, kind, stage, wilt, v) {
    if (kind === 'topiary') return topiary(s, stage, wilt, v);
    if (kind === 'rose') return roseBush(s, stage, wilt, v);
    return orchardTree(s, stage, wilt, v, kind);
  },
};

FLOWERS['bg-castle'] = {
  draw(s, kind, stage, wilt, old, v) {
    const pale = (c) => (old ? mix(c, '#fff4f0', 0.14 * old) : c);
    if (stage === 0) { sprouts(s, v, MSTEM, SOIL, wilt); return; }
    s.shadow(FX, FY + 1, 7, 1.4, 0.16);
    if (kind === 0) {
      // a little rose bush
      leafMass(s, [[FX - 3, FY - 3, 3.6], [FX + 3, FY - 3, 3.6], [FX, FY - 6, 4]].map(([x, y, r]) => [x, y + wilt * 0.5 + (stage === 1 ? 2 : 0), r * (stage === 1 ? 0.7 : 1)]), HEDGE, { seed: v + 4, thin: wilt });
      if (stage === 1) return;
      const C = ROSE[[0, 1, 0][v]].map(pale); const C2 = ROSE[[1, 2, 3][v]].map(pale);
      [[-3, -6], [3, -7], [0, -10], [4, -3]].forEach(([dx, dy], i) => {
        const x = FX + dx; const y = FY + dy + wilt;
        if (stage === 2) { dab(s, x, y, ['b', 'a'], { a: HEDGE[4], b: C[1] }, tg('fl', C[1])); return; }
        if (wilt >= 2) { dab(s, x - 1, y, ['bab'], { a: C[0], b: C[1] }, tg('fl', C[1])); return; }
        roseHead(s, x, y, i === 2 ? C2 : C);
      });
      return;
    }
    if (kind === 1) {
      // tulips in royal colours
      const TU = [['#4a1a7a', '#7a3ab8', '#a86ae0', '#d8b0ff'], ['#9a6a10', '#e0a820', '#ffd84a', '#fff4b0'], ['#8a1028', '#d02a40', '#ff6a6a', '#ffb0a8']];
      for (const [dx, dir] of [[-4, -1], [4, 1], [0, 1]]) dab(s, FX + dx - (dir < 0 ? 1 : 0), FY - (stage === 1 ? 4 : 5), dir < 0 ? ['a.', 'ab', '.b', '.b'] : ['.a', 'ba', 'b.', 'b.'], { a: '#7ab868', b: '#4a8a50' }, tg('leaf', '#4a8a50'));
      if (stage === 1) return;
      clump(s, v, stage, wilt, old, 12, ['#3e7a48', '#5a9a52'], (x, y, i) => {
        const C = TU[(i + v) % 3].map(pale);
        if (stage === 2) { dab(s, x, y - 1, ['b', 'a'], { a: '#5a9a52', b: C[1] }, tg('fl', C[1])); return; }
        if (wilt >= 2) { dab(s, x - 1, y, ['b.b', 'aba'], { a: C[0], b: C[1] }, tg('fl', C[1])); return; }
        dab(s, x - 1, y - 3, old === 2 ? ['c.b', 'cbb', 'bba'] : ['c.b', 'cbb', 'bba', '.a.'], { a: C[0], b: C[1], c: C[2] }, tg('fl', C[1]));
      }, { bow: 0.2 });
      return;
    }
    if (kind === 2) {
      // lavender: grey-green tufts and purple spikes
      tuft(s, 5, ['#4a6a5a', '#6a8a72', '#8aa88a', '#b0c8a8'], { h: stage === 1 ? 5 : 4, seed: v + 2 });
      if (stage === 1) return;
      const L = ['#4a3a8a', '#7a5ac0', '#a888e0', '#d0c0f8'].map(pale);
      [[-5, 10, -2], [-2, 13, -1], [1, 12, 1], [4, 11, 2], [6, 8, 3]].slice(0, v === 2 ? 4 : 5).forEach(([dx, h, lean]) => {
        const hh = h - wilt; const tx = FX + dx + lean + (wilt >= 2 ? Math.sign(lean) * wilt : 0);
        const pts = stem(s, FX + dx, FY - 2, tx, FY - hh, 0, ['#5a7a62', '#7a9a7a']);
        for (let k = 0; k < (stage === 2 ? 3 : 5); k += 1) { const [x, y] = pts[Math.max(0, pts.length - 1 - k)]; s.set(x, y, stage === 2 ? (k < 2 ? '#7a9a7a' : L[0]) : L[k < 1 ? 3 : k < 3 ? 2 : 1], tg('fl', L[1])); if (stage === 3 && k % 2 && wilt < 2) s.set(x + 1, y, L[1], tg('fl', L[1])); }
      });
      return;
    }
    // an old stone urn with ivy spilling out of it and tiny white flowers
    const SN = ['#4a4560', '#6e6a86', '#9894aa', '#c0bcc8', '#e2ddde'];
    dab(s, FX - 4, FY - 7, ['eeeeeeeee', '.dcccccb.', '..dcccb..', '...dcb...', '...dcb...', '..ddcbb..', '.ddddbbb.'], { b: SN[1], c: SN[2], d: SN[3], e: SN[4] }, tg('stone', SN[2]));
    const IV = ['#1e4630', '#2c6038', '#3e7a42', '#5a9a4e', '#86bc62'];
    const n = [0, 4, 7, 10][stage];
    for (let k = 0; k < n; k += 1) {
      const side = k % 2 ? 1 : -1; const len = 3 + (k % 4) + (stage === 3 ? 2 : 0);
      for (let j = 0; j < len; j += 1) {
        const x = FX + side * (2 + Math.floor(k / 2) * 0.8 + Math.round(j * 0.5)); const y = FY - 8 + j - (j < 2 ? 1 : 0) + Math.floor(k / 4);
        s.set(Math.round(x), y, IV[1], tg('stem', IV[1]));
        if (j % 2 === 0) dab(s, Math.round(x) + (side > 0 ? 0 : -1), y, ['ab'], { a: IV[3], b: IV[2] }, tg('leaf', IV[2]));
      }
    }
    leafMass(s, [[FX, FY - 9, 3.5], [FX - 3, FY - 9, 2.5], [FX + 3, FY - 9, 2.5]].map(([x, y, r]) => [x, y + (stage === 1 ? 1 : 0), r]), ['#163828', '#1e4630', '#2c6038', '#3e7a42', '#5a9a4e', '#86bc62', '#b0d88a'], { seed: v, thin: wilt });
    if (stage >= 2) [[-3, -11], [2, -12], [0, -9], [5, -5], [-5, -4]].slice(0, stage === 2 ? 2 : 5).forEach(([dx, dy]) => s.set(FX + dx, FY + dy, stage === 2 ? '#d8e8c8' : pale('#ffffff'), tg('fl', '#d8d0e0')));
  },
};

const DOVE = [['..ww....', '...ww...', '.bbbbhh.', 'tbbbbhKo', '..bbb...'], ['........', '.bbbbhh.', 'tbbbbhKo', '..www...', '...ww...']];
const SWAN = [
  ['..........hh.', '.........hhKo', '.........hh..', '.........hh..', '..wwww...hh..', '.wwWWwwwwhh..', 'wwwWWwwwwwww.', '.wwwwwwwwww..', '..rrrrrrrr...'],
  ['..........hh.', '.........hhKo', '.........hh..', '.........hh..', '..wwww...hh..', '.wwWWwwwwhh..', 'wwwWWwwwwwww.', '.wwwwwwwwww..', '.rr.rrrr.rr..'],
];
const PEACOCK = [
  ['..............c..', '.............hh..', '.............hKy.', 'tttt........hh...', 'tTtTttt.bbbbhh...', 'ttTttTtbbbbbbb...', '.tttttttbbbbb....', '........l..l.....', '........l..l.....', '.......kk.kk.....'],
  ['..............c..', '.............hh..', '.............hKy.', 'tttt........hh...', 'tTtTttt.bbbbhh...', 'ttTttTtbbbbbbb...', '.tttttttbbbbb....', '.........ll......', '........l..l.....', '.......kk..kk....'],
];
/** The display: the tail fanned up behind it in rays, eye spots in a ring. */
PEACOCK.push((() => {
  const W = 19; const H = 13; const cx = 9; const cy = 8.5; const g = [];
  for (let y = 0; y < H; y += 1) { g.push([]); for (let x = 0; x < W; x += 1) { const d = Math.hypot(x + 0.5 - cx, (y + 0.5 - cy) * 1.18); g[y].push(y + 0.5 <= cy + 0.6 && d <= 8.6 ? (Math.floor((Math.atan2(cy - y - 0.5, x + 0.5 - cx) + 0.13) * 5.2) % 2 ? 't' : 'T') : '.'); } }
  const put = (x, y, c) => { if (y >= 0 && y < H && x >= 0 && x < W) g[y][x] = c; };
  [[0.22, 6.6], [0.75, 6.8], [1.57, 6.9], [2.39, 6.8], [2.92, 6.6], [0.95, 3.9], [2.19, 3.9]].forEach(([a, r]) => { const x = Math.round(cx - 0.5 + Math.cos(a) * r); const y = Math.round(cy - 0.5 - Math.sin(a) * r / 1.18); put(x, y, 'E'); put(x - 1, y, 'O'); put(x + 1, y, 'O'); });
  [[12, 3, 'c'], [11, 4, 'h'], [12, 4, 'h'], [11, 5, 'h'], [12, 5, 'K'], [13, 5, 'y'], [11, 6, 'h'], [11, 7, 'h']].forEach(([x, y, c]) => put(x, y, c));
  for (let y = 7; y <= 9; y += 1) for (let x = 7; x <= 12; x += 1) if (!(y === 9 && (x === 7 || x === 12))) put(x, y, 'b');
  put(9, 10, 'l'); put(11, 10, 'l'); put(9, 11, 'l'); put(11, 11, 'l'); put(8, 12, 'k'); put(9, 12, 'k'); put(11, 12, 'k'); put(12, 12, 'k');
  return g.map((r) => r.join(''));
})());

CRITTERS['bg-castle'] = [
  { id: 'dove', frames: 2, size: [10, 7], moves: 'fly', level: 1 },
  { id: 'swan', frames: 2, size: [15, 10], moves: 'swim', level: 2 },
  { id: 'peacock', frames: 3, size: [20, 14], moves: 'walk', level: 3 },
  { id: 'whitepeacock', frames: 3, size: [20, 14], moves: 'walk', level: 4 },
];
CRITTERS_ART['bg-castle'] = {
  dove: (f) => critterOf('bg-castle', DOVE[f], { b: ['#f4f2f8', 'fur'], h: ['#ffffff', 'fur'], w: ['#d8d4e4', 'fur'], t: ['#c8c4d8', 'fur'], o: ['#ff9a8a', 'fur'] }),
  swan: (f) => critterOf('bg-castle', SWAN[f], { w: ['#f8f6fc', 'fur'], W: ['#e0dcec', 'fur'], h: ['#ffffff', 'fur'], o: ['#ff8a3a', 'fur'], r: ['#9ac8f0', 'glow'] }),
  peacock: (f) => critterOf('bg-castle', PEACOCK[f], { t: '#2a8a6a', T: '#4ac0a0', b: '#2a5ad0', h: '#2a6ae0', c: ['#4ac0e0', 'fur'], y: '#e0c080', l: '#8a7a6a', k: '#5a4a4a', E: ['#1a3aa0', 'fur'], O: ['#e8c040', 'fur'] }, { feet: true, shadow: [7, 1.3] }),
  whitepeacock: (f) => critterOf('bg-castle', PEACOCK[f], { t: '#f4f2f8', T: '#fff4c8', b: '#ffffff', h: '#ffffff', c: ['#fff4c8', 'fur'], y: '#f0c080', l: '#c8c0d0', k: '#8a7a9a', E: ['#e8e0f0', 'fur'], O: ['#ffe8a0', 'fur'] }, { feet: true, shadow: [7, 1.3], glow: [9, 6, 12, 8, '#fff8e0', 0.3] }),
};

// ---------- Volcano Island ----------

const VOL = {
  rock: ['#18141f', '#241e2d', '#322a3c', '#443a4e', '#584e62', '#706678', '#8c8496'],
  ash: ['#2f2530', '#3d3038', '#4b3c40', '#5a4a4a', '#6c5a55'],
  lava: ['#a01e2e', '#d83a20', '#f8661a', '#ff9a22', '#ffcc3c', '#fff08e'],
  fern: ['#14362a', '#1e5034', '#2c6c3a', '#3e8a40', '#5aa646', '#86c456', '#bce07a'],
  moss: ['#1e3a24', '#2a5028', '#3c6a2c', '#548632', '#70a23a', '#94bc4a', '#bcd866'],
  ohia: ['#163a30', '#1f5038', '#2a683e', '#3c8444', '#58a04c', '#82bc62', '#b6d88c'],
  silver: ['#2a3a34', '#3a5246', '#4e6a58', '#66846c', '#86a084', '#a8bca0', '#d0dcc4'],
  shag: ['#2a1a1e', '#3e2626', '#56362c', '#704834', '#8a5c3e', '#a6764e', '#c49464'],
  dragon: ['#10302a', '#164234', '#1e5a3c', '#2a7444', '#3e904c', '#5eac58', '#8ccc70'],
};

/** New life on black rock: a patch of basalt, a glowing crack while it's young, then moss spreading. */
function lavaRock(s, fx, fy, stage, wilt) {
  const r = 5 + stage * 1.2;
  for (let y = fy - 2; y <= fy + 2; y += 1) for (let x = Math.floor(fx - r - 1); x <= fx + r + 1; x += 1) {
    const d = ((x + 0.5 - fx) / (r + 1)) ** 2 + ((y + 0.5 - fy) / 2.6) ** 2;
    if (d > 1 + (vnoise(x, y, 3, 5) - 0.5) * 0.4) continue;
    s.set(x, y, VOL.rock[y < fy ? 3 : d > 0.6 ? 2 : 4], 'ground');
  }
  if (stage <= 1) { for (let x = -3; x <= 3; x += 1) s.set(fx + x, fy + (x % 3 === 0 ? 1 : 0), stage === 0 ? VOL.lava[2 + (x & 1)] : VOL.lava[0], 'ground'); if (stage === 0) s.glow(fx, fy, 6, 2.5, '#ff9a22', 0.35); }
  // the moss ring grows with the plant (and browns when it wilts)
  const mr = stage * 2.4;
  for (let k = 0; k < stage * 7; k += 1) {
    const a = h2(k, 3, 7) * 6.28; const d = 2 + h2(7, k, 3) * mr;
    const x = Math.round(fx + Math.cos(a) * d); const y = Math.round(fy + Math.sin(a) * d * 0.3);
    if (!s.get(x, y) || s.kind(x, y) === 'ground') { s.set(x, y, VOL.moss[3 + (k % 3)], 'ground'); if (k % 2) s.set(x + 1, y, VOL.moss[4], 'ground'); }
  }
  void wilt;
}

function treeFern(s, stage, wilt, v) {
  const fx = 40; const fy = 80; const P = VOL.fern; const BK = VOL.shag;
  lavaRock(s, fx, fy, stage, wilt);
  const curl = (x, y) => dab(s, x - 1, y - 3, ['.ab', 'a.b', '.bb', '.b.'], { a: P[6], b: P[5] }, tg('frond', P[4]));
  if (stage === 0) { curl(fx, fy - 4); for (let y = fy - 4; y < fy; y += 1) s.set(fx, y, P[4], tg('frond', P[4])); frond(s, fx, fy - 2, -0.6, 5, 1 + wilt, P, { w: 1.2, k: 1 }); return; }
  const H = [0, 3, 8, 14, 20, 27][stage]; const len = [0, 7, 10, 13, 16, 19][stage];
  s.shadow(fx + 3, fy, len * 0.8, 2.4, 0.26);
  // a shaggy trunk of old frond bases
  for (let y = fy - H; y <= fy; y += 1) for (let dx = -2; dx <= 2; dx += 1) {
    if (Math.abs(dx) === 2 && (y + dx) % 3) continue;
    const x = fx + dx + Math.round(Math.sin((fy - y) / 9 + v) * 0.8);
    s.set(x, y, BK[clamp((dx < 0 ? 4 : 3) - ((y * 3 + dx) % 4 === 0 ? 2 : 0), 1, 6)], tg('wood', BK[3]));
  }
  const cx = fx + Math.round(Math.sin(H / 9 + v) * 0.8); const cy = fy - H;
  const dr = 3 + wilt * 3;
  [[-2.5, 0.85], [-0.65, 0.85], [-1.6, 0.6]].forEach(([a, l], k) => frond(s, cx, cy, a, len * l, dr * 0.6, P, { back: true, w: 2.2, k }));
  [[3.1, 1], [0.05, 1], [2.5, 0.9], [0.65, 0.9], [1.9, 0.55], [1.25, 0.6]].forEach(([a, l], k) => frond(s, cx, cy, a, len * l, dr * (l > 0.8 ? 1 : 0.5), P, { w: 2.2, k: k + 3 }));
  if (stage >= 3 && wilt < 2) { curl(cx - 1, cy - 1); if (stage >= 4) curl(cx + 2, cy); }
}

function ohia(s, stage, wilt, v) {
  const BK = ['#2a2228', '#3e3238', '#56484a', '#6e5e5c', '#8a7a74', '#a89890', '#c8bab0'];
  const F = [['#7a0a1e', '#d0202e', '#ff5a4a', '#ffc070'], ['#a83a0a', '#f06a1a', '#ffa83a', '#ffe080'], ['#a8800a', '#f0c020', '#ffe85a', '#fff8c0']][v % 4 === 3 ? 1 : v % 4 === 2 ? 2 : 0];
  lavaRock(s, 40, 80, stage, wilt);
  const t = roundTree(s, stage, wilt, v, {
    P: VOL.ohia, BK, stake: false, tpl: WIDE, ry: 0.72, Rk: 0.95, th: 3,
    sapling: (ss, fx, fy, o) => { for (let y = fy - 6; y < fy; y += 1) ss.set(fx + (y < fy - 3 && wilt > 1 ? 1 : 0), y, BK[4], tg('wood', BK[3])); dab(ss, fx - 2, fy - 8 + (wilt ? 1 : 0), ['ab.ba', '.bab.'], { a: '#e05a4a', b: '#a83a3a' }, tg('leaf', '#a83a3a')); void o; },
  });
  if (!t) return;
  const { box, inCrown, keep } = t;
  // new leaves come in red
  if (stage <= 2) sprinkle(box, 4, v + 3, inCrown, (x, y) => dab(s, x, y, ['ab'], { a: '#e86a5a', b: '#b84a4a' }, tg('leaf', '#a83a3a')));
  if (stage >= 3) sprinkle(box, stage === 3 ? 7 : stage === 4 ? 6 : 5, v + 5, inCrown, (x, y, k) => { if (keep(k)) dab(s, x - 1, y - 1, ['a.a', '.b.', 'aca'], { a: F[1], b: F[2], c: F[3] }, tg('fl', F[1])); });
  if (stage === 5) petalFall(s, t, [F[1], F[2]], 10);
}

function dragonTree(s, stage, wilt, v) {
  const fx = 40; const fy = 80; const P = VOL.dragon; const BK = ['#3a2a2a', '#54403a', '#6e5648', '#887060', '#a48a76', '#c0a894', '#dcc8b4'];
  lavaRock(s, fx, fy, stage, wilt);
  const spiky = (cx, cy, rx, ry) => {
    for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 3; y += 1) for (let x = Math.floor(cx - rx - 2); x <= cx + rx + 2; x += 1) {
      const dx = (x + 0.5 - cx) / rx; const dy = (y + 0.5 - cy) / ry;
      const hang = dy > 0 && (x * 7 + y) % 3 === 0 ? 0.5 : 0; // spiky leaves hanging under the dome
      if (dx * dx + dy * dy > 1 + hang + (wilt ? wilt * 0.08 * (dy > 0 ? 1 : 0) : 0)) continue;
      if (dy > 0.55 && (x + Math.floor(y / 2)) % 2) continue;
      const l = -(dx * 0.5 + dy * 0.85);
      let i = l > 0.5 ? 5 : l > 0.1 ? 4 : l > -0.3 ? 3 : 2;
      if ((x * 3 + y * 5) % 7 === 0) i -= 1;
      s.set(x, y + Math.round(wilt * Math.abs(dx) * 1.2), P[clamp(i, 1, 6)], tg('leaf', P[3]));
    }
  };
  if (stage === 0) { spiky(fx, fy - 3, 3.5, 2.5); return; }
  const H = [0, 5, 9, 14, 18, 22][stage]; const R = [0, 5, 8, 12, 15, 19][stage];
  s.shadow(fx + 3, fy, R + 2, 2.6, 0.26);
  trunk(s, fx, fy - H, fy, Math.max(2, stage), stage + 1.5, BK, { roots: stage >= 4 ? 2 : 0, seed: v });
  const heads = stage >= 3 ? [[-0.55, 0.2, 0.55], [0.55, 0.2, 0.55], [-0.25, -0.05, 0.6], [0.28, -0.08, 0.6]] : [[0, 0, 1]];
  heads.forEach(([u, w, rr]) => {
    const tx = fx + Math.round(u * R); const ty = Math.round(fy - H - R * 0.35 + w * R);
    if (stage >= 3) branch(s, fx, fy - H + 1, tx, ty + 2, 2, BK);
    spiky(tx, ty, R * rr, R * rr * 0.55);
  });
  if (stage >= 4) sprinkle([fx - R, fy - H - R, fx + R, fy - H], 7, v + 9, (x, y) => s.kind(x, y) === 'leaf' && s.get(x, y - 1), (x, y, k) => { if (h2(k, stage, 3) > wilt * 0.3) dab(s, x, y, ['ab', 'b.'], { a: '#ff7a5a', b: '#c8302a' }, tg('fruit', '#c8302a')); });
}

TREES['bg-volcano'] = {
  kinds: ['fern', 'ohia', 'fern', 'dragon', 'ohia'],
  draw(s, kind, stage, wilt, v) {
    if (kind === 'fern') return treeFern(s, stage, wilt, v);
    if (kind === 'ohia') return ohia(s, stage, wilt, v);
    return dragonTree(s, stage, wilt, v);
  },
};

FLOWERS['bg-volcano'] = {
  draw(s, kind, stage, wilt, old, v) {
    const pale = (c) => (old ? mix(c, '#d8c8c0', 0.14 * old) : c);
    const ASH = [VOL.rock[2], VOL.rock[3], VOL.rock[4], VOL.rock[5]];
    if (stage === 0) { sprouts(s, v, VOL.moss.slice(2, 6), ASH, wilt); return; }
    s.shadow(FX, FY + 1, 7, 1.4, 0.3);
    // every clump sits on a little moss cushion on the black rock
    for (let x = -5; x <= 5; x += 1) s.set(FX + x, FY + (Math.abs(x) > 3 ? 0 : 1), VOL.moss[Math.abs(x) > 3 ? 2 : 3], 'ground');
    if (kind === 0) {
      // fire lilies: strappy leaves, orange-red lilies with curled-back petals
      tuft(s, 4, VOL.fern.slice(2, 6), { h: stage === 1 ? 5 : 3, seed: v + 1 });
      if (stage === 1) return;
      clump(s, v, stage, wilt, old, 12, [VOL.fern[3], VOL.fern[4]], (x, y, i) => {
        const C = [['#a01e2e', '#f04a1a', '#ff9a3a', '#ffe070'], ['#b0381a', '#ff7a1a', '#ffc04a', '#fff0a0']][(i + v) % 2].map(pale);
        if (stage === 2) { dab(s, x, y - 2, ['b', 'b', 'a'], { a: VOL.fern[4], b: C[1] }, tg('fl', C[1])); return; }
        if (wilt >= 2) { dab(s, x - 1, y, ['bab', '.a.'], { a: C[0], b: C[1] }, tg('fl', C[1])); return; }
        dab(s, x - 2, y - 3, ['c...c', 'bc.cb', '.bcb.', '.aba.', '..a..'], { a: C[0], b: C[1], c: C[2] }, tg('fl', C[1]));
        s.set(x, y - 4, C[3], 'fx');
      });
      return;
    }
    if (kind === 1) {
      // ember flowers: little glowing stars that smoulder on dark stems
      tuft(s, 4, VOL.moss.slice(1, 5), { h: 2, seed: v + 3 });
      if (stage === 1) { [[-2, -3], [2, -4]].forEach(([dx, dy]) => s.set(FX + dx, FY + dy, VOL.lava[0], tg('fl', VOL.lava[0]))); return; }
      clump(s, v, stage, wilt, old, 11, ['#3a2a2a', '#5a3a30'], (x, y) => {
        const C = VOL.lava.map(pale);
        if (stage === 2) { s.set(x, y, C[1], tg('fl', C[1])); s.set(x, y - 1, C[2], tg('fl', C[1])); return; }
        if (wilt >= 2) { dab(s, x - 1, y, ['aba'], { a: C[0], b: C[1] }, tg('fl', C[0])); return; }
        dab(s, x - 2, y - 2, ['..b..', '.bcb.', 'bcdcb', '.bcb.', '..b..'], { b: C[2], c: C[4], d: '#ffffff' }, tg('fl', C[1]));
        s.glow(x + 0.5, y + 0.5, 5, 5, '#ffb03a', 0.4, true);
      });
      return;
    }
    if (kind === 2) {
      // obsidian blooms: petals of black glass round a glowing heart
      const O = ['#100c1c', '#1c1430', '#2a1e48', '#3c2c66', '#56428a', '#7c68b4', '#b4a4e4', '#ece4ff'];
      const k = [0, 0.45, 0.75, 1][stage];
      const petals = stage === 3 ? 7 : 5;
      for (let p = 0; p < petals; p += 1) {
        const a = -Math.PI + (p / (petals - 1)) * Math.PI + (wilt >= 2 ? 0.2 : 0);
        const len = (6 + (p % 2) * 2) * k + 2 - wilt * 0.6;
        shard(s, FX + Math.round(Math.cos(a) * 2), FY - 1, 2.6, len, O.map((c) => pale(c)), Math.cos(a) * 1.1, 'crys');
      }
      if (stage >= 2) {
        const C = [['#ff4a8a', '#ff9ad0'], ['#ff8a2a', '#ffd06a'], ['#8a5aff', '#d0b0ff']][v];
        dab(s, FX - 1, FY - 3, stage === 3 && wilt < 2 ? ['.b.', 'bab', '.b.'] : ['b'], { a: '#ffffff', b: C[0] }, tg('glow', C[0]));
        if (stage === 3 && wilt < 2) s.glow(FX + 0.5, FY - 2, 7, 5, C[1], 0.45);
      }
      return;
    }
    // silverswords: a ball of silver blades, and once in bloom a tall spike of magenta flowers
    const SV = ['#5a6a6a', '#7a8c8a', '#9aaeaa', '#c0d0cc', '#e4eeea', '#ffffff'];
    const r = [0, 3, 4.5, 5][stage];
    for (let a = 0; a < 6.28; a += 0.35) for (let t = 0.5; t <= r; t += 0.5) {
      const x = Math.round(FX + Math.cos(a) * t * 1.2); const y = Math.round(FY - 3 - Math.sin(a) * t * 0.9 + (wilt ? t * 0.3 : 0));
      if (y > FY) continue;
      s.set(x, y, SV[t > r - 1 ? 4 : Math.cos(a + 0.8) > 0 ? 3 : 2], tg('leaf', SV[2]));
    }
    if (stage === 3) {
      const M = ['#6a1a5a', '#b02a8a', '#e05ab8', '#ff9ae0'].map(pale);
      const h = 12 - wilt * 2;
      for (let k = 0; k < h; k += 1) {
        const x = FX + (wilt >= 2 && k > h / 2 ? 1 : 0); const y = FY - 7 - k;
        s.set(x, y, k < 2 ? SV[3] : M[k > h - 3 ? 3 : (k % 2) + 1], tg('fl', M[1]));
        if (k > 1 && k < h - 1 && k % 2 === 0 && !(wilt >= 2 && k % 4)) { s.set(x - 1, y, M[2], tg('fl', M[1])); s.set(x + 1, y, M[1], tg('fl', M[1])); }
      }
    }
  },
};

const LIZARD = [['.......hh...', 'tttbbbbbhhKh', '..f..f..f...'], ['.......hh...', 'tttbbbbbhhKh', '.f..f..f....']];
const MOTH = [['a...a', 'aabaa', '.cbc.'], ['.a.a.', '.aba.', '..b..']];
const CHICK = [['..cc...', '.cbbb..', 'bbbbKy.', 'bbBbbb.', '.bbbb..', '..l.l..'], ['..cc...', '.cbbb..', 'bbbbKy.', 'bbBbbb.', '.bbbb..', '.l...l.']];
const PHOENIX = [
  ['.....ff.............', '....fff...........c.', '...ffff.........ccc.', 'tt..fffff.....bbbbK.', 'ttt.ffffffbbbbbbbbby', '.tttttbbbbbbbbbbbb..', '..ttttt.bbbbbb......', '....tt..............'],
  ['....................', '..................c.', '................ccc.', 'tt............bbbbK.', 'ttt...bbbbbbbbbbbbby', '.tttttbbbbffffbbbb..', '..ttttt..fffff......', '....tt....fff.......'],
];

CRITTERS['bg-volcano'] = [
  { id: 'lizard', frames: 2, size: [14, 5], moves: 'walk', level: 1, variants: 2 },
  { id: 'embermoth', frames: 2, size: [7, 5], moves: 'fly', level: 2 },
  { id: 'chick', frames: 2, size: [8, 8], moves: 'walk', level: 3 },
  { id: 'phoenix', frames: 2, size: [22, 10], moves: 'fly', level: 4 },
];
CRITTERS_ART['bg-volcano'] = {
  lizard: (f, v) => critterOf('bg-volcano', LIZARD[f], v ? { b: '#3a4a5a', h: '#4a5a6a', t: '#2a3a4a', f: '#2a3a4a' } : { b: '#5a3a3a', h: '#6a4a40', t: '#ff7a2a', f: '#4a2a2a' }, { feet: true, shadow: [5, 1] }),
  embermoth: (f) => critterOf('bg-volcano', MOTH[f], { a: ['#ffb03a', 'fur'], b: ['#3a2020', 'fur'], c: ['#ff6a1a', 'fur'] }, { glow: [2.5, 1.5, 5, 4, '#ffb03a', 0.45] }),
  chick: (f) => critterOf('bg-volcano', CHICK[f], { b: '#ff9a3a', B: '#ffd06a', c: ['#ff4a2a', 'fur'], y: '#ffe060', l: '#c86a2a' }, { feet: true, shadow: [3, 1] }),
  phoenix: (f) => critterOf('bg-volcano', PHOENIX[f], { b: ['#ff6a1a', 'fur'], f: ['#ffc83a', 'fur'], c: ['#ffe070', 'fur'], t: ['#ff3a2a', 'fur'], y: ['#ffe070', 'fur'] }, { glow: [10, 4, 13, 7, '#ffb03a', 0.4] }),
};

// ---------- the Rainforest ----------

const JUNGLE = {
  leaf: ['#10342e', '#174634', '#1f5c3a', '#2c7442', '#408e48', '#5ea852', '#8cc464'],
  bright: ['#1a4430', '#225c36', '#2e763c', '#3e9042', '#5aaa4a', '#82c45a', '#b4e07a'],
  bark: ['#3a2626', '#52382e', '#6c4c38', '#866244', '#a07c54', '#bc9a6c', '#d8b88a'],
  earth: ['#38201f', '#553227', '#76482e', '#966236'],
  flame: ['#8a1a1a', '#c8301e', '#f0521e', '#ff7a2a', '#ffa040', '#ffcc6a', '#fff0b0'],
  banana: ['#14402a', '#1e5a30', '#2c7a36', '#3e9a3c', '#62b84a', '#94d460', '#c8ec8a'],
  lime: ['#1a2e22', '#243f26', '#32562a', '#45702e', '#5c8c34', '#7aa83e', '#a0c650', '#cce070'],
};

function flameTree(s, stage, wilt, v) {
  const t = roundTree(s, stage, wilt, v, {
    P: JUNGLE.bright, BK: JUNGLE.bark, soil: JUNGLE.earth, tpl: WIDE, ry: 0.62, Rk: 1.1, th: 4,
    crownP: (st) => (st >= 4 ? JUNGLE.flame : null), crownKind: (st) => (st >= 4 ? 'floss' : null),
  });
  if (!t) return;
  const { box, inCrown, keep } = t; const F = JUNGLE.flame;
  if (stage === 3) sprinkle(box, 5, v + 1, inCrown, (x, y, k) => { if (keep(k)) dab(s, x - 1, y - 1, ['.a.', 'aba'], { a: F[3], b: F[5] }, tg('fl', F[2])); });
  if (stage >= 4) {
    sprinkle(box, stage === 4 ? 6 : 9, v + 2, inCrown, (x, y) => dab(s, x - 1, y, ['.g', 'gG'], { g: JUNGLE.bright[3], G: JUNGLE.bright[4] }, tg('leaf', JUNGLE.bright[3])));
    sprinkle(box, 5, v + 3, inCrown, (x, y, k) => { if (keep(k) && h2(x, y, 4) < 0.45) s.set(x, y, F[6], tg('fl', F[3])); });
  }
  if (stage === 5) petalFall(s, t, [F[2], F[4]]);
}

function jadeVine(s, stage, wilt, v) {
  const t = roundTree(s, stage, wilt, v, { P: JUNGLE.leaf, BK: JUNGLE.bark, soil: JUNGLE.earth, tpl: ROUND, ry: 0.8, th: 3 });
  if (!t) return;
  const { box, fx } = t; const J = ['#1a8a7a', '#3ac8b0', '#6ae8d0', '#b8fff0'];
  if (stage < 3) return;
  // chains of turquoise claw flowers hanging from under the crown
  const n = [0, 0, 0, 3, 5, 7][stage];
  for (let k = 0; k < n; k += 1) {
    const x = Math.round(fx - t.R * 0.8 + ((k + 0.5) / n) * t.R * 1.6 + (h2(k, v, 3) - 0.5) * 3);
    let y = box[1]; while (y < box[3] + 2 && !(s.get(x, y) && !s.get(x, y + 1))) y += 1;
    if (h2(k, stage, 9) < wilt * 0.25) continue;
    const len = Math.round((4 + h2(k, v, 5) * 6) * (stage / 5) + 2) - wilt;
    for (let j = 1; j <= len; j += 1) {
      s.set(x, y + j, j === 1 ? JUNGLE.leaf[2] : J[(j % 3) + (j > len - 2 ? 1 : 0)], tg('fl', J[1]));
      if (j % 2 === 0 && j > 1) s.set(x + (j % 4 ? 1 : -1), y + j, J[j % 4 ? 2 : 1], tg('fl', J[1]));
    }
  }
}

function bananaPlant(s, stage, wilt, v) {
  const fx = 40; const fy = 80; const P = JUNGLE.banana;
  for (let y = fy - 1; y <= fy + 1; y += 1) for (let x = fx - 6; x <= fx + 6; x += 1) if (inEll(x, y, fx + 0.5, fy + 0.5, 6, 1.7)) s.set(x, y, h2(x, y, 3) < 0.3 ? JUNGLE.earth[1] : JUNGLE.earth[2], 'ground');
  const H = [4, 6, 11, 16, 21, 26][stage]; const len = [5, 8, 11, 15, 18, 21][stage];
  s.shadow(fx + 3, fy, len * 0.8, 2.4, 0.26);
  // the stem: rolled leaf bases, green and wine-red
  for (let y = fy - H; y <= fy; y += 1) for (let dx = -1; dx <= 2; dx += 1) s.set(fx + dx, y, dx < 0 ? '#8ab060' : dx === 2 ? '#3a5a2a' : (y % 5 === 0 ? '#7a3a3a' : '#5a8a40'), tg('wood', '#4a6a34'));
  // big paddle leaves with torn edges and a light midrib
  const paddle = (a, l, k) => {
    const dr = 2 + wilt * 4;
    for (let t = 0; t <= l; t += 0.5) {
      const x = fx + Math.cos(a) * t; const y = fy - H + Math.sin(a) * t * 0.6 + (t / l) ** 2 * dr;
      const wd = Math.sin(Math.PI * Math.min(1, (t / l) * 0.9 + 0.1)) * (2 + l * 0.09);
      for (let q = -wd; q <= wd; q += 0.5) {
        const xx = Math.round(x - Math.sin(a) * q * 0.5); const yy = Math.round(y + Math.cos(a) * q * 0.9);
        if (Math.abs(q) > 1 && (Math.round(t * 2) + k) % 5 === 0) continue; // the tears
        const c = Math.abs(q) < 0.5 ? P[6] : q < 0 ? P[5] : P[3];
        s.set(xx, yy, c, tg('leaf', P[3]));
      }
    }
  };
  const leaves = stage === 0 ? [[-1.4, 1]] : stage === 1 ? [[-2.4, 1], [-0.7, 1]] : [[-2.8, 1], [-0.35, 1], [-2.1, 0.85], [-1.0, 0.9], [-1.6, 0.7]];
  leaves.forEach(([a, l], k) => paddle(a, len * l, k + v));
  if (stage >= 4) {
    // a hanging bunch of bananas and its wine-red flower
    const bx = fx + 4; const by = fy - H + 3;
    for (let y = by; y < by + 3; y += 1) s.set(bx, y, '#5a8a40', tg('wood', '#4a6a34'));
    const Y = stage === 5 ? ['#a87a10', '#e8c030', '#ffe878'] : ['#4a7a2a', '#8ab840', '#c8e070'];
    dab(s, bx - 2, by + 3, ['abcba', 'bcccb', '.bcb.', '..b..'], { a: Y[0], b: Y[1], c: Y[2] }, tg('fruit', Y[1]));
    dab(s, bx - 1, by + 7, ['aba', '.a.'], { a: '#7a1a3a', b: '#c83a5a' }, tg('fl', '#a02a4a'));
  }
}

TREES['bg-rainforest'] = {
  kinds: ['flame', 'jade', 'banana', 'flame', 'jade'],
  draw(s, kind, stage, wilt, v) {
    if (kind === 'flame') return flameTree(s, stage, wilt, v);
    if (kind === 'jade') return jadeVine(s, stage, wilt, v);
    return bananaPlant(s, stage, wilt, v);
  },
};

FLOWERS['bg-rainforest'] = {
  draw(s, kind, stage, wilt, old, v) {
    const pale = (c) => (old ? mix(c, '#fff4f0', 0.14 * old) : c);
    const L = JUNGLE.bright;
    if (stage === 0) { sprouts(s, v, [L[2], L[3], L[5], L[6]], JUNGLE.earth, wilt); return; }
    s.shadow(FX, FY + 1, 7, 1.4, 0.3);
    if (kind === 0) {
      // orchids: two broad leaves, arching sprays of flowers
      for (const [sd, ox] of [[-1, -3], [1, 3]]) for (let y = FY - 5; y <= FY; y += 1) for (let x = FX - 7; x <= FX + 7; x += 1) if (inEll(x, y, FX + ox, FY - 2, 3.2, 2.2)) s.set(x, y, Math.abs(y - (FY - 2)) < 0.6 ? L[5] : x < FX + ox ? L[4] : L[3], tg('leaf', L[3]));
      if (stage === 1) return;
      const O = [['#6a2a9a', '#a85ae0', '#e0b8ff', '#ffe060'], ['#a82a6a', '#f070b0', '#ffc0e0', '#ffe060'], ['#8a8aa0', '#f6f2fa', '#ffffff', '#ff7ab0']][v].map(pale);
      const sp = v === 2 ? [[-1, 1]] : [[-1, 1], [1, 0.8]];
      sp.forEach(([dir, k]) => {
        const pts = []; for (let i = 0; i <= 12 * k; i += 1) { const t = i / (12 * k); const x = Math.round(FX + dir * (t * 7 * k)); const y = Math.round(FY - 4 - Math.sin(t * Math.PI * 0.8) * 9 * k + wilt * t * 3); pts.push([x, y]); s.set(x, y, L[2], tg('stem', L[2])); }
        const n = stage === 2 ? 2 : 3 - (wilt >= 2 ? 1 : 0);
        for (let q = 0; q < n; q += 1) {
          const [x, y] = pts[pts.length - 1 - q * 3];
          if (stage === 2) { s.set(x, y + 1, O[1], tg('fl', O[1])); continue; }
          dab(s, x - 1, y - 1, ['b.b', '.y.', 'aca'], { a: O[1], b: O[2], c: O[0], y: O[3] }, tg('fl', O[1]));
        }
      });
      return;
    }
    if (kind === 1) {
      // bromeliads: a rosette of striped leaves with a red heart
      const len = [0, 5, 8, 9][stage];
      for (const [a, l] of [[-2.7, 0.9], [-2.2, 1], [-1.8, 0.9], [-1.35, 1], [-0.9, 0.9], [-0.45, 1], [-3.1, 0.7], [0, 0.7]]) {
        const ll = len * l;
        for (let t = 0; t < ll; t += 0.5) {
          const x = FX + Math.cos(a) * t * 1.1; const y = FY - 1 + Math.sin(a) * t * 0.85 + (t / ll) ** 2 * (2 + wilt * 1.5);
          const w = 1.4 * (1 - t / ll) + 0.5;
          for (let q = -w; q <= w; q += 0.5) {
            const c = stage === 3 && t > ll - 2 ? pale('#e8504a') : Math.round(t * 1.4) % 3 === 0 ? JUNGLE.lime[6] : q < 0 ? JUNGLE.lime[5] : JUNGLE.lime[4];
            s.set(Math.round(x - Math.sin(a) * q), Math.round(y + Math.cos(a) * q), c, tg('leaf', JUNGLE.lime[3]));
          }
        }
      }
      if (stage >= 2) dab(s, FX - 2, FY - 5, stage === 2 ? ['.rr.', 'rRRr'] : ['..r.r', '.rRrR', 'rRwWR', '.rrwr'], { r: pale('#d8303a'), R: pale('#ff6a5a'), w: '#5ab8d8', W: '#d8f4ff' }, tg('fl', '#c8203a'));
      return;
    }
    if (kind === 2) {
      // birds of paradise: blue-green paddle leaves and the orange and blue crest
      for (const [a, l] of [[-2.4, 7], [-0.8, 7], [-1.7, 9]]) frond(s, FX, FY, a, l * [0, 0.6, 0.9, 1][stage], 1 + wilt, ['#143a3a', '#1e5244', '#2a6a4e', '#3a8458', '#5aa068', '#84bc80', '#b0d8a0'], { w: 1.8, kind: 'leaf', k: Math.round(a * 3) });
      if (stage === 1) return;
      clump(s, v === 1 ? 2 : v, stage, wilt, old, 13, ['#3a7458', '#5a9a6a'], (x, y, i, lean) => {
        if (stage === 2) { dab(s, x - 1, y, ['ab'], { a: '#4a8a6a', b: '#e07a3a' }, tg('fl', '#c86a2a')); return; }
        const d = lean > 0 ? 1 : -1;
        const rows = wilt >= 2 ? ['aab', '..b'] : ['o...', 'oo..', 'BooB', 'aaab'];
        dab(s, x - (d > 0 ? 0 : 3), y - (wilt >= 2 ? 0 : 3), d > 0 ? rows : rows.map((r) => [...r].reverse().join('')), { o: pale('#ff8a2a'), B: '#3a6ae0', a: '#5a8a6a', b: '#3a6a58' }, tg('fl', '#e07a2a'));
        void i;
      });
      return;
    }
    // anthuriums: heart-shaped leaves and glossy red spathes with a yellow spike
    for (const [dx, dy] of [[-4, -4], [4, -5], [0, -7]].slice(0, stage === 1 ? 2 : 3)) dab(s, FX + dx - 2, FY + dy + wilt, ['ab.ba', 'abbba', '.bbb.', '..b..'], { a: L[5], b: L[3] }, tg('leaf', L[3]));
    if (stage === 1) return;
    const A = [['#8a0a1e', '#e0203a', '#ff7a7a', '#ffe060'], ['#a83a6a', '#f07ab0', '#ffc0e0', '#fff0a0'], ['#8a0a1e', '#e0203a', '#ff7a7a', '#ffe060']][v].map(pale);
    [[-2, -10], [3, -9]].slice(0, v === 2 ? 1 : 2).forEach(([dx, dy]) => {
      const x = FX + dx + (wilt >= 2 ? 1 : 0); const y = FY + dy + wilt;
      for (let k = y + 3; k < FY - 3; k += 1) s.set(x, k, L[2], tg('stem', L[2]));
      if (stage === 2) { dab(s, x, y + 1, ['b', 'a'], { a: L[4], b: A[1] }, tg('fl', A[1])); return; }
      dab(s, x - 2, y, wilt >= 2 ? ['.bb.', 'baab', '.bb.'] : ['cb.bc', 'bbybb', '.bbb.', '..a..'], { a: A[0], b: A[1], c: A[2], y: A[3] }, tg('fl', A[1]));
      if (wilt < 2) s.set(x, y - 1, A[3], tg('fl', A[3]));
    });
  },
};

const MORPHO = [['AA.AA', 'AaBaA', '.cBc.', '.c.c.'], ['.A.A.', '.aBa.', '..B..', '.....']];
const HUMMER = [['..ww....', '.ww.....', '.ggggh..', 'tggrhKbb', '..gg....'], ['........', '.ggggh..', 'tggrhKbb', '.ww.....', 'ww......']];
const FROG = [['.ee.ee.', 'eKggKe.', 'gggggggg', 'gwwwwwg.', 'ff...ff.'], ['.ee.ee.', 'eKggKe.', 'ggggggg.', 'gwwwwwgg', 'ff...ff.']];
// The map's toucan (jungleart.js) sitting on the ground, facing right: b black, a its shade, B L its
// lit edge and folded wing; W w the bib; Y o O Q the bill, light to dark, t its tip; e the blue round
// its eye, K the eye; r under the tail; f its feet. Frame 1 (as it hops): its wing a little open.
const TOUCAN_TOP = [
  '.....BBbbYYo..',
  '....BbeKeoooOt',
  '....BbWWWQQQt.',
];
const TOUCAN = [
  [...TOUCAN_TOP, '...BbbWWWw....', '...LBbWWWw....', '..LBBbbWww....', '..LBBbbbbw....', '.aLBbbbbb.....', '.aaBbbbbb.....', 'aaa.abrr......', 'aa...f.f......'],
  [...TOUCAN_TOP, '.L.BbbWWWw....', 'LLBBBbWWWw....', '.LBBbbbWww....', '..aBBbbbbw....', '..aabbbbb.....', '.aaabbbbb.....', 'aaa.abrr......', 'aa...f.f......'],
];

CRITTERS['bg-rainforest'] = [
  { id: 'morpho', frames: 2, size: [7, 6], moves: 'fly', level: 1 },
  { id: 'hummingbird', frames: 2, size: [10, 6], moves: 'fly', level: 2, variants: 2 },
  { id: 'treefrog', frames: 2, size: [10, 7], moves: 'sit', level: 3, variants: 2 },
  { id: 'toucan', frames: 2, size: [16, 13], moves: 'sit', level: 4 },
];
CRITTERS_ART['bg-rainforest'] = {
  morpho: (f) => critterOf('bg-rainforest', MORPHO[f], { A: ['#2a6ae8', 'fur'], a: ['#6ab8ff', 'fur'], c: ['#1a3a9a', 'fur'], B: ['#2a1a2a', 'fur'] }),
  hummingbird: (f, v) => critterOf('bg-rainforest', HUMMER[f], { g: ['#2ab88a', 'fur'], h: ['#3ad8a0', 'fur'], r: [v ? '#c83aa8' : '#e83a3a', 'fur'], w: ['#a8f0e0', 'fx'], t: ['#1a7a6a', 'fur'], b: ['#2a1a2a', 'fur'] }),
  treefrog: (f, v) => critterOf('bg-rainforest', FROG[f], v ? { e: '#3a6ae0', g: '#2a5ad8', w: '#7ab0ff', f: '#1a2a6a' } : { e: '#e83a3a', g: '#4ac84a', w: '#d8f4a8', f: '#ff8a2a' }, { feet: true, shadow: [4, 1] }),
  toucan: (f) => critterOf('bg-rainforest', TOUCAN[f], {
    b: ['#34304c', 'coat'], a: ['#221e34', 'coat'], B: ['#64628c', 'coat'], L: ['#9a9ac4', 'coat'], W: ['#fff2b0', 'coat'], w: ['#f0c850', 'coat'],
    Y: ['#fff3a0', 'coat'], o: ['#ffcc2e', 'coat'], O: ['#ff8a1e', 'coat'], Q: ['#e8601a', 'coat'], t: ['#3a1a14', 'coat'], e: ['#4dabf7', 'coat'], r: ['#e03131', 'coat'], f: '#6a7ab0',
  }, { feet: true, shadow: [5, 1.1], edges: { coat: ['#4a4668', '#221e34'] } }),
};

// ---------- shared: weeping trees, streamers, twinkles ----------

/** A little four-point twinkle in the air (fx: no outline). */
function twinkle(s, x, y, c, core = '#ffffff') {
  s.set(x, y, core, 'fx'); s.set(x - 1, y, c, 'fx'); s.set(x + 1, y, c, 'fx'); s.set(x, y - 1, c, 'fx'); s.set(x, y + 1, c, 'fx');
}

/**
 * A weeping tree: a trunk, a low dome of leaves and a curtain of hanging strands, the middle ones
 * shorter so the trunk shows. o: { P (the dome's leaves), BK, soil, stake, tie, domeP(stage), domeKind(stage),
 * strand(t, lit, x, y) → [colour, kind] for a strand's pixel (t 0 at the top .. 1 at the tip; lit -1..1) }.
 */
function weeping(s, stage, wilt, v, o) {
  const fx = 40; const fy = 80; const { P, BK } = o;
  if (stage === 0) { sapling(s, fx, fy, { BK, P, soil: o.soil, wilt, stake: o.stake, tie: o.tie }); return null; }
  const R = [0, 6, 9, 12.5, 16, 19][stage]; const th = [0, 7, 10, 14, 18, 22][stage];
  const cy = Math.round(fy - th - R * 0.35);
  const flip = v % 2 ? -1 : 1; const tw = GROW.tw[stage];
  s.shadow(fx + 2, fy, R + 2, 2.4 + stage * 0.3, 0.22);
  trunk(s, fx, cy, fy, Math.max(1, tw - 1.5), tw, BK, { roots: stage >= 4 ? stage - 2 : 0, seed: v, lean: ((v % 3) - 1) * 0.8 });
  if (stage >= 3) {
    branch(s, fx, Math.round(cy + R * 0.25), Math.round(fx - R * 0.55 * flip), Math.round(cy - R * 0.15), Math.max(1, tw - 3), BK);
    branch(s, fx, Math.round(cy + R * 0.15), Math.round(fx + R * 0.5 * flip), Math.round(cy - R * 0.25), Math.max(1, tw - 3), BK);
  }
  // the curtain, hanging from under the dome
  const full = (fy - 3 - cy) * (1 - wilt * 0.1);
  for (let x = Math.floor(fx - R * 1.04); x <= fx + R * 1.04; x += 1) {
    const dx = x + 0.5 - fx; const e = Math.abs(dx) / R;
    if (h2(x, v, 23) < 0.12 + wilt * 0.08) continue; // gaps in the curtain
    const mid = 0.42 + 0.58 * Math.min(1, e / 0.5);
    const rim = e > 0.86 ? 1 - (e - 0.86) * 2.6 : 1;
    const len = Math.round(full * mid * rim + (h2(v, x, 24) - 0.5) * 4 - (x % 3 === 0 ? 2 : 0));
    const y0 = Math.round(cy + R * 0.1 - (1 - e * e) * R * 0.1);
    const lit = clamp(-dx / R * 0.7 + ((x + v) % 2 ? -0.45 : 0.3), -1, 1);
    for (let j = 0; j <= len; j += 1) {
      const y = y0 + j;
      // the strands swing out a little at their tips (more when they wilt: they hang limp)
      const xx = x + (j > len * 0.7 && e > 0.6 && wilt < 2 ? Math.sign(dx) : 0);
      const [c, k] = o.strand(j / Math.max(1, len), lit, xx, y);
      s.set(xx, y, c, tg(k, c));
    }
  }
  const tpl = [[0, -0.18, 0.6], [-0.56, 0.06, 0.46], [0.56, 0.08, 0.46], [-0.26, -0.44, 0.42], [0.3, -0.46, 0.4], [0, 0.1, 0.5]];
  const dome = clumpsOf(tpl, fx, cy, R, wilt, flip);
  const DP = (o.domeP && o.domeP(stage)) || P; const kind = (o.domeKind && o.domeKind(stage)) || 'leaf';
  leafMass(s, dome, DP, { seed: v * 7 + stage, squash: 0.72, kind, thin: wilt });
  const box = crownBox(dome);
  const inCrown = (x, y) => s.kind(x, y) === kind && s.get(x, y - 2) && s.get(x - 1, y) && s.get(x + 1, y);
  const keep = (k) => h2(k, stage, 95) > wilt * 0.22;
  return { fx, fy, flip, R, cy, box, clumps: dome, inCrown, keep };
}

/** A soft streamer from (x0, y0) at angle a, len long, drooping, w0 thick at its root, coloured along its length from G. */
function streamer(s, x0, y0, a, len, droop, w0, G, kind, seed = 0) {
  const n = Math.max(4, Math.round(len * 3));
  for (let i = 0; i <= n; i += 1) {
    const t = i / n;
    const cx = x0 + Math.cos(a) * len * t; const cy = y0 + Math.sin(a) * len * t * 0.6 + droop * t * t;
    const nx = -Math.sin(a); const ny = Math.cos(a);
    const w = w0 * (1 - t * 0.78) + 0.35;
    for (let q = -w; q <= w; q += 0.5) {
      const x = Math.round(cx + nx * q); const y = Math.round(cy + ny * q);
      if (t > 0.6 && Math.abs(q) > w * 0.5 && h2(x, y, seed) < 0.25) continue; // a frayed tail
      const gi = clamp(Math.floor(t * G.length + (bayer(x, y) - 0.5) * 1.3), 0, G.length - 1);
      const R = G[gi];
      const c = q < -w * 0.35 ? R[2] : q > w * 0.4 ? R[0] : R[1];
      s.set(x, y, c, tg(kind, R[1]));
    }
  }
}

// ---------- Rainbow Land ----------

const RBOW = {
  hue: ['#ff94b4', '#ffb070', '#ffd84a', '#86da94', '#76bfff', '#b89aff'].map((c) => ramp(c, 3, 3)),
  leaf: ['#22665e', '#2e8266', '#3e9e6e', '#56b878', '#7ccc84', '#a8e09a', '#d6f6c0'],
  bark: ['#5a3656', '#7e4c66', '#a46a76', '#c48c88', '#dcae9e', '#f0d0ba', '#fceadc'],
  cloud: ['#6e5c9c', '#8c7cb8', '#ab9ed0', '#c9c0e4', '#e2ddf2', '#f3f0fb', '#ffffff'],
  soil: ['#8a5a7a', '#a87892', '#c89aae', '#e4c0cc'],
  stem: ['#2e8266', '#46a070', '#6cbe80', '#a0dc96'],
};
const CANE = ['#e4709a', '#ff9ab8', '#ffffff'];

/** A blossom tree in one of the rainbow's colours (v): green and budding, then a cloud of its colour. */
function rainbowBlossom(s, stage, wilt, v) {
  const H = RBOW.hue[v % 6]; const H2 = RBOW.hue[(v + 3) % 6];
  const t = roundTree(s, stage, wilt, v, {
    P: RBOW.leaf, BK: RBOW.bark, soil: RBOW.soil, tpl: v % 2 ? WIDE : ROUND, ry: v % 2 ? 0.78 : 0.86, Rk: 1.05, th: 2,
    stake: CANE, tie: RBOW.hue[(v + 4) % 6][3],
    crownP: (st) => (st >= 4 ? H : null), crownKind: (st) => (st >= 4 ? 'floss' : null),
  });
  if (!t) return;
  const { fx, fy, R, box, inCrown, keep } = t;
  if (stage === 3) sprinkle(box, 5, v + 41, inCrown, (x, y, k) => { if (keep(k)) dab(s, x - 1, y - 1, ['.a.', 'aba', '.a.'], { a: H[4], b: H[6] }, tg('fl', H[3])); });
  if (stage >= 4) {
    sprinkle(box, stage === 4 ? 7 : 11, v + 42, inCrown, (x, y) => dab(s, x - 1, y, ['.g', 'gG'], { g: RBOW.leaf[3], G: RBOW.leaf[4] }, tg('leaf', RBOW.leaf[3])));
    sprinkle(box, 4, v + 43, inCrown, (x, y, k) => { if (keep(k) && h2(x, y, 4) < 0.42) s.set(x, y, h2(x, y, 5) < 0.35 ? '#ffffff' : H[6], tg('fl', H[3])); });
  }
  if (stage === 5) {
    // a few blossoms of the opposite colour, petals drifting, sugar sparkles in the air
    sprinkle(box, 9, v + 44, inCrown, (x, y, k) => { if (keep(k + 2)) dab(s, x - 1, y - 1, ['.a.', 'aba', '.a.'], { a: H2[4], b: '#ffffff' }, tg('fl', H2[3])); });
    petalFall(s, t, [H[4], H[5]]);
    if (wilt < 2) [[-1.15, -0.4], [1.1, -0.7], [-0.6, -1.05]].forEach(([u, w]) => twinkle(s, Math.round(fx + u * R), Math.round(t.cy + w * R), H[5]));
  }
  void fy;
}

/** A rainbow willow: a green dome, its curtain turning to rainbow bands as it grows. */
function rainbowWillow(s, stage, wilt, v) {
  const L = RBOW.leaf;
  const band = (t) => RBOW.hue[clamp(Math.floor(t * 6), 0, 5)];
  const t = weeping(s, stage, wilt, v, {
    P: L, BK: RBOW.bark, soil: RBOW.soil, stake: CANE, tie: RBOW.hue[5][3],
    domeP: (st) => (st >= 4 ? RBOW.hue[0] : null), domeKind: (st) => (st >= 4 ? 'floss' : null),
    strand: (tt, lit, x, y) => {
      const i = clamp(3 + Math.round(lit), 2, 5);
      if (stage <= 2 || (stage === 3 && tt < 0.62)) return [L[i], 'vine'];
      const tb = stage === 3 ? (tt - 0.62) / 0.38 * 0.99 : tt;
      const B = band(tb + (bayer(x, y) - 0.5) * 0.06);
      return [B[clamp(i, 2, 6)], 'fl'];
    },
  });
  if (!t) return;
  const { box, inCrown, keep, fx, R, cy } = t;
  if (stage === 3) sprinkle(box, 5, v + 51, inCrown, (x, y, k) => { if (keep(k)) dab(s, x - 1, y - 1, ['.a.', 'aba', '.a.'], { a: RBOW.hue[0][4], b: '#ffffff' }, tg('fl', RBOW.hue[0][3])); });
  if (stage >= 4) sprinkle(box, 5, v + 52, inCrown, (x, y, k) => { if (keep(k) && h2(x, y, 6) < 0.45) s.set(x, y, '#ffffff', tg('fl', RBOW.hue[0][3])); });
  if (stage === 5 && wilt < 2) [[-1.2, 0.2], [1.25, -0.1], [0.9, -0.85]].forEach(([u, w]) => twinkle(s, Math.round(fx + u * R), Math.round(cy + w * R), RBOW.hue[2][5]));
}

/** A candy-striped trunk (like the candy trees round Rainbow Land). */
const caneTrunk = (s) => (fx, fy, cy, R, tw) => {
  const half = Math.max(1, tw / 2);
  for (let y = Math.round(cy); y <= fy; y += 1) for (let x = Math.floor(fx - half + 0.5); x < fx + half; x += 1) {
    const u = (x + 0.5 - fx) / half; const st = (y + x + 64) % 6 < 3;
    s.set(x, y, st ? (u < 0 ? '#ffffff' : '#f0e4f4') : (u < 0 ? '#ff9ab8' : '#e4709a'), tg('wood', '#c06090'));
  }
};

/** A cloud tree: a puff of cloud on a candy-striped trunk; pastel blossoms in it, then its own little rainbow. */
function cloudTree(s, stage, wilt, v) {
  const C = RBOW.cloud;
  const t = roundTree(s, stage, wilt, v, {
    P: C, BK: RBOW.bark, soil: RBOW.soil, tpl: WIDE, ry: 0.68, Rk: 1.02, th: 3, stake: CANE, tie: RBOW.hue[4][3],
    crownKind: () => 'cloud',
    trunk: (fx, fy, cy, R, tw, flip) => {
      caneTrunk(s)(fx, fy, cy + R * 0.2, R, Math.max(2, tw - 1));
      if (stage === 5 && wilt < 2) {
        // a little rainbow arching over the cloud (behind it)
        const ox = fx; const oy = cy + R * 0.3; const r0 = R * 1.12;
        for (let y = Math.floor(oy - r0 - 1); y <= oy; y += 1) for (let x = Math.floor(ox - r0 - 1); x <= ox + r0 + 1; x += 1) {
          const d = Math.hypot(x + 0.5 - ox, (y + 0.5 - oy) * 1.08);
          const b = Math.floor((r0 - d) / 1.2);
          if (b < 0 || b > 5) continue;
          s.set(x, y, RBOW.hue[b][4], tg('fl', RBOW.hue[b][3]));
        }
      }
      void flip;
    },
  });
  if (!t) return;
  const { fx, R, cy, box, inCrown, keep } = t;
  if (stage >= 3) sprinkle(box, stage === 3 ? 6 : 5, v + 61, inCrown, (x, y, k) => {
    if (!keep(k)) return;
    const H = RBOW.hue[(k + v) % 6];
    if (stage === 3) s.set(x, y, H[4], tg('fl', H[3])); else dab(s, x - 1, y - 1, ['.a.', 'aba', '.a.'], { a: H[4], b: H[6] }, tg('fl', H[3]));
  });
  // a sprinkle of sugar raindrops under it
  if (stage >= 4 && wilt < 2) [[-0.5, 0.55], [0.1, 0.75], [0.6, 0.5], [-0.15, 0.95]].slice(0, stage - 2).forEach(([u, w], k) => { const x = Math.round(fx + u * R); const y = Math.round(cy + w * R); s.set(x, y, RBOW.hue[4][5], 'fx'); s.set(x, y + 1, RBOW.hue[4][3], 'fx'); void k; });
  if (stage === 5 && wilt < 2) twinkle(s, Math.round(fx - R * 1.15), Math.round(cy - R * 0.2), RBOW.hue[2][5]);
}

TREES['bg-rainbow'] = {
  kinds: ['blossom', 'willow', 'blossom', 'cloud', 'blossom'],
  vary: (spot) => ((spot % 6) + 6) % 6, // the blossoms go round the rainbow
  draw(s, kind, stage, wilt, v) {
    if (kind === 'willow') return rainbowWillow(s, stage, wilt, v);
    if (kind === 'cloud') return cloudTree(s, stage, wilt, v);
    return rainbowBlossom(s, stage, wilt, v);
  },
};

FLOWERS['bg-rainbow'] = {
  draw(s, kind, stage, wilt, old, v) {
    const pale = (c) => (old ? mix(c, '#ffffff', 0.16 * old) : c);
    const ST = RBOW.stem;
    if (stage === 0) { sprouts(s, v, ST, RBOW.soil, wilt); return; }
    s.shadow(FX, FY + 1, 7, 1.4, 0.2);
    if (kind === 0) {
      // rainbow tulips: every stem its own colour
      tuft(s, 4, ['#256e58', '#3a9068', '#5cb07a', '#8ed090'], { h: stage === 1 ? 5 : 3, seed: v });
      if (stage === 1) return;
      clump(s, v, stage, wilt, old, 12, ST, (x, y, i) => {
        const P = RBOW.hue[(i * 2 + v) % 6].map(pale);
        if (stage === 2) { dab(s, x, y - 1, ['b', 'a'], { a: ST[2], b: P[3] }, tg('fl', P[3])); return; }
        if (wilt >= 2) { dab(s, x - 1, y - 1, ['b.b', 'aba'], { a: P[1], b: P[3] }, tg('fl', P[3])); return; }
        dab(s, x - 1, y - 3, ['c.b', 'cbb', 'bba', '.a.'], { a: P[1], b: P[3], c: P[5] }, tg('fl', P[3]));
      });
      return;
    }
    if (kind === 1) {
      // cloud flowers: puffs of cloud on silvery stems, a drop of colour in each
      tuft(s, 4, ['#3e7a7a', '#56989a', '#7ab8b4', '#a8d8d0'], { h: stage === 1 ? 4 : 2, seed: v + 2 });
      if (stage === 1) { [[-3, -4], [3, -5]].forEach(([dx, dy]) => dab(s, FX + dx - 1, FY + dy, ['ab', 'bb'], { a: '#c8ece4', b: '#7ab8b4' }, tg('leaf', '#56989a'))); return; }
      const C = RBOW.cloud;
      clump(s, v, stage, wilt, old, 12, ['#56989a', '#7ab8b4'], (x, y, i) => {
        if (stage === 2) { dab(s, x - 1, y - 1, ['ab', 'bb'], { a: C[5], b: C[3] }, tg('cloud', C[3])); return; }
        const H = RBOW.hue[(i + v * 2) % 6];
        if (wilt >= 2) { dab(s, x - 1, y - 1, ['abb', '.bc'], { a: C[4], b: C[3], c: C[2] }, tg('cloud', C[3])); return; }
        dab(s, x - 2, y - 3, ['.ab..', 'aabb.', 'abhbb', '.bbcc'], { a: pale(C[6]), b: pale(C[5]), c: C[3], h: H[4] }, tg('cloud', C[4]));
      });
      return;
    }
    if (kind === 2) {
      // heart blossoms: heart-shaped leaves and hearts in bloom
      const lv = ['#2e8266', '#46a070', '#6cbe80'];
      [[-5, -3], [3, -4], [-1, -6]].slice(0, stage === 1 ? 2 : 3).forEach(([dx, dy]) => dab(s, FX + dx, FY + dy + wilt, ['a.a', 'abb', '.b.'], { a: lv[2], b: lv[1] }, tg('leaf', lv[1])));
      if (stage === 1) return;
      const P = [RBOW.hue[0], ramp('#ff6a9a', 3, 3), RBOW.hue[5]][v].map(pale);
      clump(s, v, stage, wilt, old, 12, ST, (x, y, i) => {
        if (stage === 2) { dab(s, x - 1, y - 1, ['.b', 'ba'], { a: P[2], b: P[4] }, tg('fl', P[3])); return; }
        if (wilt >= 2) { dab(s, x - 1, y - 1, ['b.b', '.a.'], { a: P[2], b: P[3] }, tg('fl', P[3])); return; }
        dab(s, x - 2, y - 3, ['.c.b.', 'cwbbb', 'bbbba', '.bba.', '..a..'], { a: P[1], b: P[3], c: P[5], w: '#ffffff' }, tg('fl', P[3]));
        void i;
      });
      return;
    }
    // lollipop flowers: candy swirls on sugar-white sticks
    if (stage === 1) { tuft(s, 4, ['#256e58', '#3a9068', '#5cb07a', '#8ed090'], { h: 4, seed: v + 9 }); return; }
    tuft(s, 3, ['#256e58', '#3a9068', '#5cb07a', '#8ed090'], { h: 2, seed: v + 9 });
    clump(s, v, stage, wilt, old, 13, ['#d8c8d8', '#f8f0f8'], (x, y, i) => {
      const H = RBOW.hue[(i * 2 + v + 1) % 6];
      if (stage === 2) { dab(s, x - 1, y - 1, ['ab', 'bb'], { a: H[5], b: H[3] }, tg('fl', H[3])); return; }
      const r = wilt >= 2 ? 1.6 : 2.6;
      for (let yy = -3; yy <= 3; yy += 1) for (let xx = -3; xx <= 3; xx += 1) {
        const d = Math.hypot(xx, yy);
        if (d > r) continue;
        const sw = Math.floor(((Math.atan2(yy, xx) + Math.PI) / (Math.PI * 2)) * 4 + d * 0.9) % 2;
        const c = d < 0.6 ? '#ffffff' : sw ? pale(H[xx + yy < 0 ? 4 : 3]) : (xx + yy < 0 ? '#ffffff' : '#f6eef8');
        s.set(x + xx, y - 2 + yy, c, tg('fl', H[2]));
      }
    });
  },
};

const RBFLY = [
  ['rr...rr', 'royByor', '.gyByg.', '.bb.bb.', '.v...v.'],
  ['..r.r..', '..oBo..', '..yBy..', '..gBg..', '.......'],
];
// Foals of the map's unicorn (rainbowlife.js, the Wild West's horse in white): a big head, a short
// body, long legs, a nub of a golden horn, and a short mane and tail in the big one's rainbow.
// A B C D the coat light to dark (D the far legs), U the muzzle, K the eye; M the hair (rainbow
// bands across it, worked out from where each pixel is), N its paler ends; G t the horn; h H the
// hooves (near and far).
const FOAL_TOP = [
  '........B.t....',
  '.......MBMG....',
  '.......MBAAKA..',
  '.......MBAAKAAU',
  '......MMBBBBCUU',
  '......MMBBC....',
  '.MMAAAAMBBBC...',
  'MMBBBBBBBBBC...',
  'MMCBBBCCCBBC...',
];
// the legs: the near pair white (A B), the far pair (D, hooves H) a pixel wide and mostly behind
// them; standing, then one stride (near front forward, near hind back, the far pair the other way)
const UNICORN = [
  [...FOAL_TOP, 'N.ABD....ABD...', '..ABD....ABD...', '..ABD....ABD...', '..ABD....ABD...', '..ABD....ABD...', '..hhH....hhH...'],
  [...FOAL_TOP, 'N.AB.....ABD...', '..AB......AB...', '..AB......AB...', '.ABD......DAB..', '.ABD......D.AB.', 'hh.H......H.hh.'],
];
/** The rainbow across a foal's hair: M and N become band letters 1-5 (N's paler 6-0). */
const rainbowHair = (rows) => rows.map((r, y) => [...r].map((ch, x) => {
  if (ch !== 'M' && ch !== 'N') return ch;
  const k = (((x < 6 ? y + (6 - x) : y - Math.floor(x / 2)) % 5) + 5) % 5; // the tail's bands run down it, the mane's down the neck
  return (ch === 'M' ? '12345' : '67890')[k];
}).join(''));
// the big one's mane (rainbowlife.js MANES): pink, lilac, blue, mint, yellow
const MANE = ['#f783ac', '#b197fc', '#74c0fc', '#8ce99a', '#ffd43b'];
const FOAL_COATS = [
  { A: '#ffffff', B: '#f5f0fd', C: '#ddd2f3', D: '#b4a4dd', U: '#f7b6cf', edge: ['#a896d2', '#7c6aae'] },
  { A: '#fff8fc', B: '#fde4f0', C: '#f4c8dc', D: '#dca4c4', U: '#ff9ec0', edge: ['#d896b8', '#ac6a92'] },
];
function foal(rows, v, o = {}) {
  const K = FOAL_COATS[v] || FOAL_COATS[0];
  const pal = {
    A: [K.A, 'coat'], B: [K.B, 'coat'], C: [K.C, 'coat'], D: [K.D, 'coat'], U: [K.U, 'coat'],
    G: ['#e8b33a', 'horn'], t: ['#fff4b8', 'horn'], h: '#f2c14e', H: '#b8862a', ...o.pal,
  };
  MANE.forEach((c, i) => { pal['12345'[i]] = [c, 'mane']; pal['67890'[i]] = [mix(c, '#ffffff', 0.45), 'mane']; });
  return critterOf('bg-rainbow', rainbowHair(rows), pal, { ...o, edges: { coat: K.edge, horn: ['#8a5a14', '#8a5a14'], wing: K.edge } });
}
// the winged one, flying: its legs tucked up, small wings up (frame 0) and down (frame 1); W w v the
// wing, light to dark
const PEGASUS = [
  ['........B......', '..vW...MBAA....', '..vwW..MBAAKA..', '...vwW.MBAAKAAU', '....vwMMBBBBCUU', '.....WMMBBC....', '.NMAAAAMBBBC...', '.MMBBBBBBBBC...', '.MMCBBCCCBBC...', '.M.CDD...DBC...', '..hH.....Hh....'],
  ['........B......', '.......MBAA....', '.......MBAAKA..', '.......MBAAKAAU', '......MMBBBBCUU', '......MMBBC....', '.NMAAAAMBBBC...', '.MMBvvBBBBBC...', '.MMvWwvCCBBC...', '.M.vWwv.HhBB...', '...vvw.........'],
];

CRITTERS['bg-rainbow'] = [
  { id: 'butterfly', frames: 2, size: [9, 7], moves: 'fly', level: 1, variants: 2 },
  { id: 'cloudbunny', frames: 2, size: [11, 10], moves: 'walk', level: 2 },
  { id: 'unicorn', frames: 2, size: [17, 17], moves: 'walk', level: 3, variants: 2 },
  { id: 'pegasus', frames: 2, size: [16, 13], moves: 'fly', level: 4 },
];
CRITTERS_ART['bg-rainbow'] = {
  butterfly: (f, v) => {
    const H = RBOW.hue.map((r) => r[v ? 5 : 3]);
    return critterOf('bg-rainbow', RBFLY[f], { r: [H[0], 'fur'], o: [H[1], 'fur'], y: [H[2], 'fur'], g: [H[3], 'fur'], b: [H[4], 'fur'], v: [H[5], 'fur'], B: ['#3a2850', 'fur'] });
  },
  cloudbunny: (f) => critterOf('bg-rainbow', RABBIT[f], { f: '#f3f0fb', h: '#ffffff', d: '#c9c0e4', i: '#ffb0c8', e: '#ffffff', n: '#ff8aa8', w: '#ffffff' }, { feet: true, shadow: [4, 1.2] }),
  unicorn: (f, v) => foal(UNICORN[f], v, { feet: true, shadow: [6, 1.3] }),
  pegasus: (f) => foal(PEGASUS[f], 0, { pal: { W: ['#ffffff', 'wing'], w: ['#e2d8f8', 'wing'], v: ['#bcaaec', 'wing'] }, glow: [7, 6, 10, 7, '#fff4fa', 0.25] }),
};

// ---------- the Golden Galaxy ----------

const GAL = {
  leaf: ramp('#6a6ae0', 3, 3),
  teal: ramp('#3ab8b0', 3, 3),
  bark: ['#1e1238', '#2c1a4e', '#3e2866', '#523a80', '#6a5098', '#8a70b4', '#b49ad4'],
  silver: ['#2a2a50', '#3e3e6a', '#585a88', '#7476a6', '#9496c2', '#b8badc', '#e0e2f4'],
  gold: ['#5a2a10', '#8a4a14', '#c07a1c', '#e8a82a', '#fcc83c', '#ffe27a', '#fff6c8'],
  dust: ['#140e3a', '#261c64', '#3a2c84', '#6a5cc8'],
  stem: ['#2a5a7a', '#3a7a94', '#58a0b4', '#8ac8d4'],
  neb: [ramp('#e070c8', 1, 1), ramp('#a070f0', 1, 1), ramp('#5aa0e8', 1, 1), ramp('#60d8e0', 1, 1)],
};
const GSTAKE = ['#c07a1c', '#e8a82a', '#fff6c8'];

/** A star-blossom tree: twilight leaves, gold stars opening all over it, then a halo of starlight. */
function starBlossom(s, stage, wilt, v) {
  const G = GAL.gold;
  const t = roundTree(s, stage, wilt, v, {
    P: GAL.leaf, BK: GAL.bark, soil: GAL.dust, tpl: v % 2 ? OVAL : ROUND, ry: v % 2 ? 1.05 : 0.86, Rk: v % 2 ? 0.9 : 1, th: 2,
    stake: GSTAKE, tie: '#63e6be',
  });
  if (!t) return;
  const { fx, R, cy, box, inCrown, keep } = t;
  const star = (x, y) => dab(s, x - 1, y - 1, ['.a.', 'aba', '.a.'], { a: G[4], b: G[6] }, tg('fl', G[3]));
  const big = (x, y) => dab(s, x - 2, y - 2, ['..a..', '.aba.', 'abwba', '.aba.', '..a..'], { a: G[3], b: G[5], w: '#ffffff' }, tg('fl', G[3]));
  if (stage === 2) sprinkle(box, 5, v + 71, inCrown, (x, y, k) => { if (keep(k) && k % 2) s.set(x, y, G[5], tg('fl', G[3])); });
  if (stage >= 3) sprinkle(box, stage === 3 ? 6 : stage === 4 ? 5 : 4, v + 72, inCrown, (x, y, k) => { if (keep(k)) (stage === 5 && k % 4 === 1 ? big : star)(x, y); });
  if (stage >= 4 && wilt < 2) {
    s.glow(fx, cy, R * 1.25, R * 1.05, G[5], stage === 5 ? 0.22 : 0.12, true);
    [[-1.2, -0.3], [1.15, -0.6], [-0.7, -1.1], [0.8, 0.5]].slice(0, stage === 5 ? 4 : 2).forEach(([u, w]) => twinkle(s, Math.round(fx + u * R), Math.round(cy + w * R), G[5]));
  }
  if (stage === 5) petalFall(s, t, [G[4], G[6]], 10);
}

/** A comet-tail tree: a slender silver tree whose crown becomes a glowing comet head trailing a long tail. */
function cometTree(s, stage, wilt, v) {
  if (stage <= 2) { roundTree(s, stage, wilt, v, { P: GAL.teal, BK: GAL.silver, soil: GAL.dust, stake: GSTAKE, tie: '#ffd43b' }); return; }
  const fx = 40; const fy = 80; const flip = v % 2 ? -1 : 1; const BK = GAL.silver;
  const H = [0, 0, 0, 24, 31, 38][stage] - wilt * 2; const lean = 5 * flip;
  s.shadow(fx + 2, fy, 8 + stage * 2, 2.4 + stage * 0.3, 0.22);
  // the dust ring at its foot
  for (let y = fy - 1; y <= fy + 1; y += 1) for (let x = fx - 6; x <= fx + 6; x += 1) if (inEll(x, y, fx + 0.5, fy + 0.5, 6, 1.6)) s.set(x, y, h2(x, y, 4) < 0.12 ? GAL.gold[5] : y > fy ? GAL.dust[1] : GAL.dust[2], 'ground');
  trunk(s, fx, fy - H, fy, 1.5, Math.max(2.5, GROW.tw[stage] - 2.5), BK, { roots: stage >= 4 ? 1.5 : 1, lean, seed: v });
  const hx = fx + lean; const hy = fy - H; const r = [0, 0, 0, 4.5, 6, 7.5][stage] - wilt * 0.5;
  // the tail: streamers swept back and down from the head, gold to teal to violet
  const TAIL = [
    [GAL.gold[3], GAL.gold[5], GAL.gold[6]],
    [GAL.teal[3], GAL.teal[4], GAL.teal[6]],
    [GAL.neb[2][0], GAL.neb[2][1], GAL.neb[2][2]],
    [GAL.neb[1][0], GAL.neb[1][1], GAL.neb[1][2]],
    [GAL.neb[0][0], GAL.neb[0][1], GAL.neb[0][2]],
  ];
  const back = flip > 0 ? Math.PI : 0; const L = r * (stage === 3 ? 3 : 3.6);
  const sweep = [[-0.32, 1, 1.9], [-0.1, 0.92, 1.6], [0.18, 1.06, 1.8], [0.42, 0.86, 1.5], [0.64, 0.7, 1.3]];
  sweep.forEach(([da, lk, w], k) => {
    const a = back - da * flip; // fanned, mostly downward
    streamer(s, hx - flip * r * 0.4, hy + da * r, a, L * lk, (6 + wilt * 4 + k * 1.5), w * (r / 6) * 1.35, TAIL, 'neb', v + k);
  });
  // the head: a round glowing puff of star-flowers
  leafMass(s, [[hx, hy, r], [hx - flip * r * 0.5, hy + r * 0.25, r * 0.7], [hx + flip * r * 0.25, hy - r * 0.2, r * 0.65]], ['#8a4a14', '#c07a1c', '#e8a82a', '#fcc83c', '#ffe27a', '#fff6c8', '#ffffff'], { seed: v + 3, kind: 'neb', thin: wilt });
  if (wilt < 2) {
    s.glow(hx, hy, r * 2.4, r * 2, '#ffe27a', 0.3, true);
    s.glow(fx, fy, 10, 3, '#ffe27a', 0.25);
    [[-2.6, -0.8], [-3.6, 0.9], [-1.8, 1.6], [1.6, -1.5]].slice(0, stage - 1).forEach(([u, w]) => twinkle(s, Math.round(hx + u * r * flip), Math.round(hy + w * r), GAL.gold[5]));
  }
}

/** A nebula willow: a twilight dome and a curtain of nebula, pink to violet to blue, full of tiny stars. */
function nebulaWillow(s, stage, wilt, v) {
  const N = [GAL.neb[0], GAL.neb[1], GAL.neb[2], GAL.neb[3]];
  const t = weeping(s, stage, wilt, v, {
    P: GAL.leaf, BK: GAL.bark, soil: GAL.dust, stake: GSTAKE, tie: '#f783ac',
    strand: (tt, lit, x, y) => {
      if (stage <= 2) return [GAL.leaf[clamp(3 + Math.round(lit), 2, 5)], 'vine'];
      if (h2(x, y, v + 81) > 0.965 && wilt < 2) return ['#ffffff', 'neb'];
      const ti = (stage === 3 ? tt * 0.6 : tt) * 3.2 + (bayer(x, y) - 0.5) * 0.9 + (v % 2) * 0.4;
      const B = N[clamp(Math.floor(ti), 0, 3)];
      return [B[clamp(1 + Math.round(lit), 0, 2)], 'neb'];
    },
  });
  if (!t) return;
  const { fx, R, cy, box, inCrown, keep } = t;
  if (stage >= 3) sprinkle(box, 5, v + 82, inCrown, (x, y, k) => { if (keep(k) && k % 2 === 0) s.set(x, y, k % 3 ? '#fff6c8' : '#ffffff', tg('fl', GAL.gold[4])); });
  if (stage >= 4 && wilt < 2) {
    s.glow(fx, cy + R * 0.6, R * 1.3, R * 1.1, '#c08af0', stage === 5 ? 0.2 : 0.12, true);
    s.glow(fx, 80, R + 4, 3.5, '#c08af0', 0.3);
  }
  if (stage === 5 && wilt < 2) [[-1.25, -0.2], [1.2, 0.3], [0.5, -1.0]].forEach(([u, w]) => twinkle(s, Math.round(fx + u * R), Math.round(cy + w * R), '#e0b8ff'));
}

TREES['bg-galaxy'] = {
  kinds: ['star', 'comet', 'nebula', 'star', 'comet'],
  draw(s, kind, stage, wilt, v) {
    if (kind === 'comet') return cometTree(s, stage, wilt, v);
    if (kind === 'nebula') return nebulaWillow(s, stage, wilt, v);
    return starBlossom(s, stage, wilt, v);
  },
};

FLOWERS['bg-galaxy'] = {
  draw(s, kind, stage, wilt, old, v) {
    const pale = (c) => (old ? mix(c, '#c8c0e0', 0.16 * old) : c);
    const ST = GAL.stem; const LV = ['#1e3a6a', '#2a5488', '#3a72a4', '#5a96c0'];
    const glow = (x, y, c, k = 0.32) => { if (wilt < 2) s.glow(x + 0.5, y + 0.5, 4, 3.5, c, k, true); };
    if (stage === 0) { sprouts(s, v, ST, GAL.dust, wilt); if (!wilt) s.set(FX + 4, FY + 1, GAL.gold[5], 'ground'); return; }
    s.shadow(FX, FY + 1, 7, 1.4, 0.3);
    if (kind === 0) {
      // star blossoms: gold stars on fine stems, glowing
      tuft(s, 4, LV, { h: stage === 1 ? 4 : 3, seed: v });
      if (stage === 1) return;
      const G = GAL.gold.map(pale);
      clump(s, v, stage, wilt, old, 12, ST, (x, y, i) => {
        if (stage === 2) { dab(s, x, y - 1, ['b', 'a'], { a: ST[2], b: G[4] }, tg('fl', G[3])); return; }
        if (wilt >= 2) { dab(s, x - 1, y - 1, ['a.a', '.b.'], { a: G[3], b: G[4] }, tg('fl', G[3])); return; }
        const C = i % 3 === 2 ? ['#9ad8ff', '#d8f4ff', '#ffffff'] : [G[4], G[5], G[6]];
        dab(s, x - 2, y - 3, ['..a..', 'aabaa', '.bcb.', '.a.a.'], { a: C[0], b: C[1], c: C[2] }, tg('fl', C[0]));
        glow(x, y - 2, C[1]);
      });
      return;
    }
    if (kind === 1) {
      // nebula vines: a trailing vine with puffs of nebula, pink, violet and blue, and tiny stars
      const n = stage === 1 ? 7 : 10;
      const pts = [];
      for (let i = -n; i <= n; i += 1) { const x = FX + i; const y = Math.round(FY - 1 - Math.sin((i + v * 3) * 0.45) * 1.4 - (1 - (i / n) ** 2) * 2 + wilt * 0.4); pts.push([x, y]); s.set(x, y, LV[i % 3 === 0 ? 2 : 1], tg('vine', LV[1])); if (i % 3 === 1) s.set(x, y - 1, LV[3], tg('leaf', LV[2])); }
      if (stage === 1) return;
      const at = [[-8, 0], [-3, 1], [2, 2], [7, 3], [9, 0]].slice(0, stage === 2 ? 3 : 4 + (v === 1 ? 1 : 0));
      at.forEach(([dx, c]) => {
        const [x, y] = pts[clamp(dx + n, 0, pts.length - 1)];
        const B = GAL.neb[(c + v) % 4].map(pale);
        if (stage === 2) { dab(s, x - 1, y - 2, ['ab', 'bb'], { a: B[2], b: B[1] }, tg('fl', B[1])); return; }
        const r = wilt >= 2 ? 1.5 : 2.6;
        for (let yy = -4; yy <= 1; yy += 1) for (let xx = -3; xx <= 3; xx += 1) {
          const d = Math.hypot(xx, (yy + 1.5) * 1.1); if (d > r + (h2(xx + x, yy, 3) - 0.5) * 0.8) continue;
          const l = -(xx * 0.5 + (yy + 1.5) * 0.8) / r + (bayer(x + xx, y + yy) - 0.5) * 0.6;
          s.set(x + xx, y + yy - 1, l > 0.5 ? B[2] : l > -0.3 ? B[1] : B[0], tg('fl', B[1]));
        }
        if (wilt < 2) { s.set(x - 1, y - 3, '#ffffff', tg('fl', B[1])); glow(x, y - 2, B[2], 0.26); }
      });
      return;
    }
    if (kind === 2) {
      // moon lilies: pale lilies opening like little moons, silver light round them
      for (const [dx, h, d] of [[-3, 6, -1], [2, 7, 1], [0, 5, 1]]) for (let k = 0; k < h - wilt; k += 1) s.set(FX + dx + (k > h * 0.6 ? d : 0), FY - k, k > h * 0.5 ? LV[3] : LV[2], tg('leaf', LV[1]));
      if (stage === 1) return;
      const P = [['#8a7ab8', '#c8c0e8', '#f4f0ff', '#ffffff'], ['#8a6aa8', '#e0c8f0', '#fff0ff', '#ffffff'], ['#6a8ab8', '#c0d8f0', '#f0f8ff', '#ffffff']][v].map(pale);
      clump(s, v, stage, wilt, old, 13, ST, (x, y, i) => {
        if (stage === 2) { dab(s, x, y - 2, ['b', 'a', 'a'], { a: ST[2], b: P[1] }, tg('fl', P[1])); return; }
        if (wilt >= 2) { dab(s, x - 1, y - 1, ['b..', 'aba', '.a.'], { a: P[0], b: P[1] }, tg('fl', P[1])); return; }
        dab(s, x - 2, y - 3, ['c.c.b', 'cbybb', '.bbb.', '..a..'], { a: P[0], b: P[1], c: P[3], y: '#ffe27a' }, tg('fl', P[1]));
        glow(x, y - 2, '#e0e0ff', 0.28);
        void i;
      });
      return;
    }
    // planet bulbs: little ringed planets on stems
    tuft(s, 4, LV, { h: stage === 1 ? 3 : 2, seed: v + 5 });
    if (stage === 1) { [[-4, -4], [3, -5]].forEach(([dx, dy]) => dab(s, FX + dx - 1, FY + dy, ['ab.', 'bbb'], { a: LV[3], b: LV[2] }, tg('leaf', LV[1]))); return; }
    const PL = [ramp('#ff9e6a', 3, 3), ramp('#63e6be', 3, 3), ramp('#f783ac', 3, 3), ramp('#b197fc', 3, 3)];
    clump(s, v, stage, wilt, old, 13, ST, (x, y, i) => {
      const P = PL[(i + v) % 4].map(pale); const RG = GAL.gold;
      if (stage === 2) { dab(s, x - 1, y - 1, ['ab', 'bc'], { a: P[5], b: P[3], c: P[2] }, tg('fl', P[3])); return; }
      const r = wilt >= 2 ? 1.6 : 2.4; const cy = y - 2;
      for (let yy = -3; yy <= 3; yy += 1) for (let xx = -3; xx <= 3; xx += 1) {
        const d = Math.hypot(xx, yy); if (d > r) continue;
        const l = -(xx * 0.6 + yy * 0.8) / r;
        s.set(x + xx, cy + yy, P[l > 0.45 ? 5 : l > 0 ? 4 : l > -0.5 ? 3 : 2], tg('fl', P[3]));
      }
      if (wilt < 2) for (let xx = -4; xx <= 4; xx += 1) { const yy = cy + Math.round(xx * -0.3); if (Math.abs(xx) > 2 || yy > cy) s.set(x + xx, yy, Math.abs(xx) > 3 ? RG[4] : RG[5], tg('fl', RG[3])); }
    });
  },
};

const STARSPRITE = [
  ['...b...', '..bba..', 'bbbaaac', '.aKaKc.', '.aaacc.', '.ac.cc.', '.c...c.'],
  ['w..b..w', '..bba..', 'bbbaaac', '.aKaKc.', '.aaacc.', '.ac.cc.', 'wc...cw'],
];
const MOONMOTH = [
  ['AA.....AA', 'AaA.B.AaA', '.AaABAaA.', '..AABAA..', '.cc.B.cc.', '.c.....c.'],
  ['...A.A...', '..AaBaA..', '...ABA...', '....B....', '...c.c...', '.........'],
];
const flipRows = (rows) => rows.map((r) => [...r].reverse().join(''));
const SPACEWHALE = [
  ['.....hhhhhh...tt', '...hbbbbbbbbh.t.', '..bbbsbbbbbbbbt.', '.bKbbbbbbsbbbb..', '.wwwwbbbbbbbb...', '..wwwwwwbbbb....', '....ff..........'],
  ['.....hhhhhh.....', '...hbbbbbbbbh...', '..bbbsbbbbbbbbt.', '.bKbbbbbbsbbbbtt', '.wwwwbbbbbbbb..t', '..wwwwwwbbbb....', '....ff..........'],
].map(flipRows);
const dots = (rows, pts, ch) => rows.map((r, y) => [...r].map((c, x) => (c === 'f' && pts.some(([px, py]) => px === x && py === y) ? ch : c)).join(''));
const STARSTAG = STAG.map((rows) => dots(rows, [[5, 9], [8, 10], [10, 9], [6, 11]], 's'));

CRITTERS['bg-galaxy'] = [
  { id: 'starsprite', frames: 2, size: [9, 9], moves: 'fly', level: 1, variants: 2 },
  { id: 'moonmoth', frames: 2, size: [11, 8], moves: 'fly', level: 2 },
  { id: 'spacewhale', frames: 2, size: [17, 9], moves: 'fly', level: 3 },
  { id: 'stardeer', frames: 2, size: [17, 18], moves: 'walk', level: 4 },
];
CRITTERS_ART['bg-galaxy'] = {
  starsprite: (f, v) => {
    const C = v ? { a: '#c8e8ff', b: '#ffffff', c: '#8ab8f0', w: '#e0f4ff' } : { a: '#ffd43b', b: '#fff6c8', c: '#e8a82a', w: '#fff6c8' };
    return critterOf('bg-galaxy', STARSPRITE[f], { a: [C.a, 'fur'], b: [C.b, 'fur'], c: [C.c, 'fur'], w: [C.w, 'fx'] }, { glow: [3.5, 3.5, 7, 7, C.b, 0.4] });
  },
  moonmoth: (f) => critterOf('bg-galaxy', MOONMOTH[f], { A: ['#c9b8f4', 'fur'], a: ['#fff6c8', 'fur'], B: ['#6a5aa8', 'fur'], c: ['#a890e8', 'fur'] }, { glow: [4.5, 3, 6, 4, '#e0d4ff', 0.25] }),
  spacewhale: (f) => critterOf('bg-galaxy', SPACEWHALE[f], { h: '#a8b4ff', b: '#7a8af0', s: '#fff6c8', w: '#c8c0f4', f: '#5a6ad0', t: '#6a7ae0' }, { glow: [8, 3.5, 10, 6, '#a8b4ff', 0.2] }),
  stardeer: (f) => critterOf('bg-galaxy', STARSTAG[f], { f: '#3e3a9e', h: '#4e4ab8', n: '#4e4ab8', e: '#5a56c8', w: '#fff6c8', l: '#34308a', k: '#ffd43b', g: ['#ffe27a', 'fur'], s: ['#fff6c8', 'fur'] }, { feet: true, shadow: [8, 1.5], glow: [9, 8, 12, 10, '#8a7aff', 0.35] }),
};

// ---------- the Alaskan Fjord ----------
// Evergreens mostly, as in the village's own woods: Sitka spruce and mountain hemlock, with a
// paper birch and a mountain ash (a rowan, red with berries) here and there. Fireweed, lupine,
// forget-me-nots and arctic poppies (or a tuft of cotton grass) in the grass. A blue butterfly,
// ptarmigan, snowshoe hares, a hoary marmot that stands up to whistle, and a bald eagle overhead.

const FJORD = {
  spruce: ['#12303a', '#184440', '#1f5a46', '#2c744c', '#44905a', '#6cb06c', '#a0d08a'],
  hemlock: ['#14303e', '#1b444a', '#245a54', '#31725e', '#4a8c6c', '#70a880', '#a2c89c'],
  birch: ['#26503c', '#377044', '#4c9048', '#66aa4e', '#8cc45c', '#b4dc70', '#dcf09a'],
  rowan: ['#1e463c', '#2c6444', '#3c8446', '#509c48', '#74b652', '#9ccc60', '#c8e88c'],
  bark: ['#3a2a36', '#5a3e3e', '#7a5646', '#9a7456', '#b8946e', '#d0b088', '#e4cca4'],
  white: ['#4a4456', '#7c7888', '#a8a6b4', '#cdcdd6', '#e6e6ec', '#f6f6f8', '#ffffff'],
  soil: ['#3e3440', '#5a4a4e', '#7a6658', '#9a8468'],
  stem: ['#2c6a4a', '#44904e', '#68b45a', '#9cd06c'],
  cone: { a: '#6a4028', b: '#946430', c: '#b88648' },
  under: '#102a34', // the deep shade under a bough
};

/**
 * A conifer grown to a stage: tiers of boughs that droop at their tips, lit from the left, over a
 * short bare trunk. o: { P, BK, H, W (how tall and wide by stage), tier (a tier's height), rag
 * (how uneven the boughs are), nod (the top bends over: a hemlock), cones (from stage 4) }.
 * at: { fx, fy, back } for a second, smaller tree behind the first.
 */
function conifer(s, stage, wilt, v, o, at = {}) {
  const fx = at.fx ?? 40; const fy = at.fy ?? 80; const { P, BK } = o; const soil = o.soil || FJORD.soil;
  const flip = v % 2 ? -1 : 1;
  const lf = tg('leaf', P[3]);
  if (stage === 0) {
    // a seedling in a ring of fresh soil, tied to its stake
    for (let y = fy - 1; y <= fy + 1; y += 1) for (let x = fx - 5; x <= fx + 5; x += 1) if (inEll(x, y, fx + 0.5, fy + 0.5, 5.2, 1.6)) s.set(x, y, Math.abs(x - fx) > 3 || y > fy ? soil[1] : soil[2], 'ground');
    s.set(fx - 2, fy - 1, soil[3], 'ground');
    const SK = ['#a8763e', '#c49060', '#e8c48a'];
    for (let y = fy - 12; y <= fy; y += 1) s.set(fx + 4, y, y === fy - 12 ? SK[2] : SK[1], tg('stake', SK[0]));
    s.set(fx, fy, BK[3], tg('wood', BK[3])); s.set(fx, fy - 1, BK[4], tg('wood', BK[3]));
    const rows = wilt > 1 ? ['...a.', '..ab.', '.abb.', '..bc.', 'abbc.', '.bbcc'] : ['..a..', '..b..', '.abc.', '..b..', '.abc.', 'abbcc', '.abc.', 'aabcc'];
    dab(s, fx - 2, fy - 1 - rows.length, rows, { a: P[5], b: P[4], c: P[2] }, lf);
    s.set(fx + 2, fy - 6, '#e8505a', 'fx'); s.set(fx + 3, fy - 6, '#e8505a', 'fx');
    s.shadow(fx + 1, fy + 1, 4, 1.2, 0.16);
    return null;
  }
  const H = Math.round(o.H[stage] * (at.k || 1)); const W = o.W[stage] * (at.k || 1);
  const bare = Math.max(2, Math.round(H * 0.09));
  const body = H - bare; const top = fy - H;
  const tiers = Math.max(2, Math.round(body / (o.tier || 7))); const tierH = body / tiers;
  s.shadow(fx + 2, fy, W * 0.42 + 1.5, 2 + stage * 0.3, at.back ? 0.14 : 0.2);
  trunk(s, fx, fy - bare - 4, fy, Math.max(1, W * 0.06), Math.max(1.6, W * 0.11), BK, { roots: stage >= 4 ? 1.1 : 0, seed: v });
  const rag = o.rag ?? 1.1;
  const nod = o.nod ? Math.max(2, Math.round(H * 0.09)) : 0;
  const sag = 1 - wilt * 0.05;
  for (let y = 0; y < body; y += 1) {
    const tier = Math.floor(y / tierH); const ph = (y - tier * tierH) / tierH;
    const tt = (y + 1) / body;
    // the leader of a hemlock nods to one side
    const mid = fx + (y < nod ? flip * Math.round((nod - y) * 0.8) : 0);
    const base = (W / 2) * (0.08 + 0.92 * tt ** (o.pow || 1)) * (0.54 + 0.46 * ph) * sag;
    const hl = Math.max(0.6, base + (h2(tier, 1, v + 77) - 0.5) * rag + (h2(y, v, 78) - 0.5) * 0.9);
    const hr = Math.max(0.6, base + (h2(tier, 2, v + 77) - 0.5) * rag + (h2(y, v, 79) - 0.5) * 0.9);
    const x0 = Math.ceil(mid - hl); const x1 = Math.floor(mid + hr);
    for (let x = x0; x <= x1; x += 1) {
      const u = x < mid ? (x - mid) / hl : (x - mid) / hr;
      // a thirsty tree thins at the tips of its boughs
      if (wilt && Math.abs(u) > 0.55 && h2(x, y, v + 81) < wilt * 0.16) continue;
      let k = u < -0.45 ? 5 : u < 0.05 ? 4 : u < 0.5 ? 3 : 2;
      // a dark line under each bough and a light one along the top of the next: the tiers read
      // in summer, and in winter the snow settles along them
      const under = y + 1 < body && Math.floor((y + 1) / tierH) !== tier && h2(x, tier, v + 5) > 0.1;
      const over = tier > 0 && Math.floor((y - 1) / tierH) !== tier;
      if (under) k -= 2; else if (ph > 0.76) k -= 1;
      if (over) k += 1; else if (ph < 0.24 && u < 0.25 && tier > 0) k += 1;
      const n = h2(x, y, 31 + v * 7);
      if (!under && !over) { if (n > 0.86) k += 1; else if (n < 0.16) k -= 1; }
      s.set(x, top + y, under && u >= 0.05 ? FJORD.under : P[clamp(k, 1, 6)], lf);
    }
    // the tips hang a little lower than the bough
    if (y > nod + 2 && Math.floor((y + 1) / tierH) !== tier && W > 9) {
      s.set(x0 - 1, top + y + 1 + (wilt > 1 ? 1 : 0), P[3], lf);
      s.set(x1 + 1, top + y + 1 + (wilt > 1 ? 1 : 0), P[2], lf);
      if (wilt) { s.set(x0 - 1, top + y + 2, P[2], lf); s.set(x1 + 1, top + y + 2, P[1], lf); }
    }
  }
  s.set(fx + (nod ? flip * Math.round(nod * 0.8) + flip : 0), top - 1, P[5], lf);
  // cones hanging under the upper boughs
  if (o.cones && stage >= 4 && !at.back) {
    const n = stage === 4 ? 4 : 7;
    for (let q = 0; q < n; q += 1) {
      if (h2(q, stage, 91) <= wilt * 0.22) continue;
      const tier = 1 + (q % Math.max(1, Math.min(3, tiers - 2)));
      const y = Math.round(top + (tier + 1) * tierH) - 2;
      const half = (W / 2) * (0.08 + 0.92 * (((tier + 1) * tierH) / body)) * 0.8;
      const x = Math.round(fx + (h2(q, v, 92) - 0.5) * 2 * half);
      if (s.kind(x, y) !== 'leaf' || s.kind(x, y + 3) !== 'leaf') continue;
      dab(s, x, y, o.nod ? ['b', 'a'] : ['c', 'b', 'a'], FJORD.cone, tg('fruit', FJORD.cone.b));
    }
  }
  return { fx, fy, top, H, W };
}

const SPRUCE = { P: FJORD.spruce, BK: FJORD.bark, H: [0, 17, 27, 38, 48, 58], W: [0, 11, 15, 21, 27, 31], tier: 7, rag: 1.2, cones: true };
const HEMLOCK = { P: FJORD.hemlock, BK: FJORD.bark, H: [0, 15, 24, 34, 44, 53], W: [0, 9, 13, 17, 21, 25], tier: 5.5, rag: 3, pow: 0.85, nod: true, cones: true };

function fjordConifer(s, kind, stage, wilt, v) {
  const o = kind === 'hemlock' ? HEMLOCK : SPRUCE;
  // a grand one has a young one coming up beside it
  if (stage === 5 && v % 2 === 0) conifer(s, 2, wilt, v + 1, o, { fx: 40 + (v % 4 ? 15 : -15), fy: 79, back: true });
  conifer(s, stage, wilt, v, o);
}

/** A paper birch: a slim white trunk with dark marks, an airy crown; catkins when it is grand. */
function paperBirch(s, stage, wilt, v) {
  const P = FJORD.birch; const BK = FJORD.white;
  const t = roundTree(s, stage, wilt, v, { P, BK, soil: FJORD.soil, tpl: OVAL, ry: 1.16, Rk: 0.74, th: 7, tw: 0.72 });
  if (!t) return;
  const { fx, fy, cy, R, box, inCrown, keep } = t;
  // the bark's dark dashes, and the dark foot of an old trunk
  for (let y = Math.round(cy); y <= fy; y += 1) {
    const xs = [];
    for (let x = fx - 8; x <= fx + 8; x += 1) if (s.kind(x, y) === 'wood') xs.push(x);
    if (!xs.length) continue;
    const r = h2(y, v, 51);
    if (r < 0.34) { const x = xs[Math.floor(h2(v, y, 52) * xs.length)]; s.set(x, y, BK[0], tg('wood', BK[3])); if (xs.length > 2 && r < 0.16 && s.kind(x + 1, y) === 'wood') s.set(x + 1, y, BK[1], tg('wood', BK[3])); }
    if (stage >= 4 && y > fy - 3) xs.forEach((x) => { if (h2(x, y, 53) < 0.6) s.set(x, y, BK[1], tg('wood', BK[3])); });
  }
  if (stage === 5) sprinkle(box, 7, v + 14, inCrown, (x, y, k) => { if (keep(k) && y > cy - R * 0.2) dab(s, x, y, ['a', 'b', 'a'], { a: '#b8a04a', b: '#dcc870' }, tg('fruit', '#b8a04a')); });
}

/** A mountain ash: a small round tree, creamy flower heads, then bunches of berries that ripen red. */
function mountainAsh(s, stage, wilt, v) {
  const P = FJORD.rowan; const BK = ['#342a36', '#4e4046', '#6a5856', '#857266', '#a28e7c', '#bcaa94', '#d6c6ae'];
  const t = roundTree(s, stage, wilt, v, { P, BK, soil: FJORD.soil, tpl: ROUND, ry: 0.8, Rk: 0.82, tw: 0.8 });
  if (!t) return;
  const { fx, fy, flip, box, inCrown, keep } = t;
  const bunch = (x, y, C) => dab(s, x - 1, y - 1, ['ab.', 'bcb', '.ba'], { a: C[0], b: C[1], c: C[2] }, tg('fruit', C[1]));
  const RED = ['#8e1c2c', '#d8343a', '#ff7a5c']; const YOUNG = ['#8a8a2a', '#d4a43a', '#f6d86a'];
  if (stage === 3) sprinkle(box, 6, v + 21, inCrown, (x, y, k) => { if (keep(k)) dab(s, x - 1, y - 1, ['.b.', 'bcb', 'aba'], { a: '#c8c4a8', b: '#f2eed8', c: '#ffffff' }, tg('fl', '#c8c4a8')); });
  if (stage === 4) sprinkle(box, 7, v + 22, inCrown, (x, y, k) => { if (keep(k)) bunch(x, y, k % 3 === 2 ? RED : YOUNG); });
  if (stage === 5) {
    sprinkle(box, 6, v + 23, inCrown, (x, y, k) => { if (keep(k)) bunch(x, y, RED); });
    [[-8, 1], [6, 2], [-2, 3], [10, 1]].forEach(([dx, dy], k) => { if (keep(k + 9)) dab(s, fx + dx * flip, fy + dy - 1, ['ab'], { a: RED[1], b: RED[2] }, tg('fruit', RED[1])); });
  }
}

TREES['bg-fjord'] = {
  kinds: ['spruce', 'hemlock', 'birch', 'spruce', 'rowan', 'spruce', 'hemlock', 'birch', 'spruce', 'rowan'],
  draw(s, kind, stage, wilt, v) {
    if (kind === 'birch') return paperBirch(s, stage, wilt, v);
    if (kind === 'rowan') return mountainAsh(s, stage, wilt, v);
    return fjordConifer(s, kind, stage, wilt, v);
  },
};

const FJFL = {
  fire: ['#7a2a5a', '#b03a7e', '#dc5a9e', '#f08abc', '#ffc4de'],
  lupine: ['#34348a', '#5252c4', '#7c80e4', '#b0b6f8', '#eef0ff'],
  forget: [['#2c5cc0', '#5c98f0', '#a4d0ff', '#ffe060'], ['#2c5cc0', '#5c98f0', '#a4d0ff', '#ffe060'], ['#4a6ad0', '#84a8f4', '#c4dcff', '#fff0a0']],
  poppy: [['#b08a14', '#f2cf3a', '#fff29a', '#d88a1c'], ['#b0a890', '#f4f0e0', '#ffffff', '#f0c83a']],
};

FLOWERS['bg-fjord'] = {
  draw(s, kind, stage, wilt, old, v) {
    if (stage === 0) { sprouts(s, v, FJORD.stem, FJORD.soil, wilt); return; }
    s.shadow(FX, FY + 1, 7, 1.4, 0.18);
    const pale = (c) => (old ? mix(c, '#fff4f0', 0.14 * old) : c);
    const G = FJORD.stem;
    // a point on a stem, k rows down from its top
    const down = (pts, h, k) => pts[Math.max(0, pts.length - 1 - Math.round(k * (pts.length / h)))];
    if (kind === 0) {
      // fireweed: tall red stems, narrow leaves up them, a spire of magenta flowers that opens from
      // the bottom (buds at the tip); past its best the lowest flowers go to white seed fluff
      tuft(s, 4, ['#2a5a44', '#3c7a50', '#5a9a5e', '#88bc74'], { h: stage === 1 ? 5 : 3, seed: v });
      if (stage === 1) { [[-3, -6], [2, -7], [5, -5]].forEach(([dx, dy]) => dab(s, FX + dx - 1, FY + dy, ['a..', '.bb'], { a: '#88bc74', b: '#5a9a5e' }, tg('leaf', '#3c7a50'))); return; }
      const F = FJFL.fire.map(pale);
      const ST = ['#7a4650', '#9a5a5c'];
      CLUMPS[v].forEach(([dx, hf, lean], i) => {
        const h = Math.round(18 * hf - wilt);
        const tx = FX + dx + (wilt >= 2 ? (lean || 1) * (wilt - 1) : 0);
        const pts = stem(s, FX + dx, FY, tx, FY - h + 1, lean * 0.4, ST);
        const spike = stage === 2 ? 4 : Math.min(9, Math.round(h * 0.55));
        // the leaves, alternating up the stem under the flowers
        for (let k = spike + 1; k < h - 1; k += 2) { const [x, y] = down(pts, h, k); const d = (k >> 1) % 2 ? 1 : -1; s.set(x + d, y, G[2], tg('leaf', G[1])); s.set(x + d * 2, y - 1 + (wilt ? 1 : 0), G[3], tg('leaf', G[1])); }
        for (let k = 0; k < spike; k += 1) {
          const [x, y] = down(pts, h, k);
          if (stage === 2) { s.set(x, y, k < 2 ? '#8a5a6a' : F[1], tg('fl', F[1])); continue; }
          if (k < 2) { s.set(x, y, k ? F[1] : '#8a4a66', tg('fl', F[1])); continue; } // buds at the tip
          const seed = old && k >= spike - old * 2;
          if (seed) { s.set(x, y, ST[1], tg('stem', ST[0])); s.set(x - 1, y, '#f6f0f4', tg('fl', '#d8ccd8')); if (k % 2) s.set(x + 1, y - 1, '#ffffff', tg('fl', '#d8ccd8')); continue; }
          s.set(x, y, k % 3 === 1 ? F[1] : F[2], tg('fl', F[2]));
          if (!(wilt >= 2 && k % 2)) { s.set(x - 1, y, k % 3 === 2 ? F[4] : F[3], tg('fl', F[2])); s.set(x + 1, y, k % 3 === 1 ? F[0] : F[1], tg('fl', F[2])); }
          if (k > 3 && k % 3 === i % 3 && wilt < 2) s.set(x + (k % 2 ? 2 : -2), y, F[4], tg('fl', F[2]));
        }
      });
      return;
    }
    if (kind === 1) {
      // Nootka lupine: hands of leaves, fat spikes of blue-violet pea flowers tipped with white
      tuft(s, 5, ['#2a5e48', '#3c7c52', '#5aa060', '#8cc47a'], { h: stage === 1 ? 4 : 3, seed: v + 7 });
      [[-5, -5], [4, -6], [0, -4]].slice(0, stage === 1 ? 3 : 2).forEach(([dx, dy]) => dab(s, FX + dx - 1, FY + dy + (wilt ? 1 : 0), ['a.a', '.b.', 'a.a'], { a: '#8cc47a', b: '#5aa060' }, tg('leaf', '#3c7c52')));
      if (stage === 1) return;
      const P = FJFL.lupine.map(pale);
      CLUMPS[v].forEach(([dx, hf, lean], i) => {
        const h = Math.round(13 * hf - wilt);
        const tx = FX + dx + (wilt >= 2 ? (lean || 1) * (wilt - 1) : 0);
        const pts = stem(s, FX + dx, FY, tx, FY - h + 1, 0, G);
        const spike = stage === 2 ? 4 : 7;
        for (let k = 0; k < spike; k += 1) {
          const [x, y] = down(pts, h, k);
          if (stage === 2) { s.set(x, y, k < 2 ? '#7aa860' : P[1], tg('fl', P[1])); continue; }
          const c = k === 0 ? P[3] : k % 3 === 0 ? P[1] : P[2];
          s.set(x, y, c, tg('fl', P[1]));
          if (k > 0 && !(wilt >= 2 && k % 2)) {
            s.set(x - 1, y, k % 3 === 1 ? P[4] : P[3], tg('fl', P[1])); // the white banner of each flower
            s.set(x + 1, y, k % 3 === 0 ? P[0] : P[1], tg('fl', P[1]));
            if (k > 2 && k < spike - 1 && (k + i) % 2) s.set(x - 2, y, P[2], tg('fl', P[1]));
          }
        }
      });
      return;
    }
    if (kind === 2) {
      // forget-me-nots: a low cushion of leaves starred with small sky-blue flowers, gold-eyed (the buds are pink)
      const LG = ['#2a6044', '#3c8050', '#58a05c', '#86c070'];
      const rx = stage === 1 ? 5.5 : 7.5; const ry = stage === 1 ? 2.6 : 3.8 - wilt * 0.3;
      for (let y = FY - 8; y <= FY; y += 1) for (let x = FX - 9; x <= FX + 9; x += 1) {
        const dx = (x + 0.5 - FX) / rx; const dy = (y + 0.5 - (FY - ry + 1)) / ry;
        if (dx * dx + dy * dy > 1 + (h2(x, y, v + 3) - 0.5) * 0.5) continue;
        const l = -(dx * 0.6 + dy * 0.8) + (bayer(x, y) - 0.5) * 0.4;
        s.set(x, y, LG[l > 0.45 ? 3 : l > 0 ? 2 : l > -0.5 ? 1 : 0], tg('leaf', LG[1]));
      }
      if (stage === 1) return;
      const C = FJFL.forget[v].map(pale);
      const spots = [[-5, -2], [-1, -5], [4, -3], [1, -1], [-3, -7], [3, -7], [7, -1], [-7, 0], [0, -8]].slice(0, 6 + v + (stage === 3 ? 1 : -2));
      spots.forEach(([dx, dy], i) => {
        const x = FX + dx; const y = FY + dy + (wilt >= 2 ? 1 : 0);
        if (stage === 2) { s.set(x, y, i % 2 ? '#f29ac0' : C[1], tg('fl', C[1])); return; }
        if (wilt >= 2 && i % 3 === 0) return;
        dab(s, x - 1, y - 1, i % 3 === 2 ? ['.b.', 'cyb', '.a.'] : ['.c.', 'byb', '.b.'], { a: C[0], b: C[1], c: C[2], y: C[3] }, tg('fl', C[1]));
      });
      if (old === 2) { s.set(FX - 8, FY + 1, C[2], 'ground'); s.set(FX + 7, FY, C[1], 'ground'); }
      return;
    }
    if (v === 2) {
      // cotton grass: a tussock of fine blades, white tufts nodding on thin stalks
      tuft(s, 5, ['#3a6a4a', '#55884e', '#7aa65a', '#a8c672'], { h: stage === 1 ? 6 : 5, seed: 11 });
      if (stage === 1) return;
      [[-5, 0.7, -1], [4, 0.78, 1], [-1, 1, 0], [2, 0.6, 1], [-3, 0.55, -1]].forEach(([dx, hf, lean], i) => {
        const h = Math.round(13 * hf - wilt);
        const tx = FX + dx + lean * (1 + wilt); const ty = FY - h + wilt;
        stem(s, FX + dx, FY, tx, ty, lean * 0.5, ['#6a8a52', '#8aa862']);
        if (stage === 2) { dab(s, tx, ty - 1, ['a', 'b'], { a: '#c8b48a', b: '#8a7a5a' }, tg('fl', '#a8946a')); return; }
        if (wilt >= 2 && i % 2) { s.set(tx, ty, '#e8e4ec', tg('fl', '#c8c4d0')); return; }
        dab(s, tx - 1, ty - 2, ['.w.', 'wWw', 'aww'], { w: pale('#f0eef4'), W: '#ffffff', a: '#d0cedc' }, tg('fl', '#c8c4d0'));
      });
      return;
    }
    // arctic poppies: a rosette of feathery grey-green leaves, hairy stalks, pale yellow (or white) cups
    tuft(s, 5, ['#34624a', '#4a8256', '#6ca266', '#9cc084'], { h: stage === 1 ? 4 : 3, seed: v + 9 });
    if (stage === 1) return;
    const P = FJFL.poppy[v].map(pale);
    clump(s, v, stage, wilt, old, 11, ['#5a8a52', '#7aa862'], (x, y, i, lean) => {
      if (stage === 2) { dab(s, x + (lean > 0 ? 1 : -1), y, ['b', 'a'], { a: '#5a8a52', b: '#4a5a3a' }, tg('fl', '#4a6a42')); return; } // the bud nods
      if (wilt >= 2) { dab(s, x - 1, y, ['bc.', '.ab'], { a: P[0], b: P[1], c: P[2] }, tg('fl', P[1])); return; }
      dab(s, x - 1, y - 2, ['.cc.', 'cbyb', '.ab.'], { a: P[0], b: P[1], c: P[2], y: P[3] }, tg('fl', P[1]));
    });
    if (old === 2) { s.set(FX - 6, FY + 1, FJFL.poppy[v][2], 'ground'); s.set(FX + 5, FY, FJFL.poppy[v][1], 'ground'); }
  },
};

const PTARMIGAN = [
  ['.......rh..', '......hhKo.', '..bbbbhhh..', '.bbmbbbbh..', 'tbbbmbbww..', '.bbbbwwww..', '..wwwwww...', '...f..f....'],
  ['.......rh..', '......hhKo.', '..bbbbhhh..', '.bbmbbbbh..', 'tbbbmbbww..', '.bbbbwwww..', '..wwwwww...', '..f....f...'],
];
const MARMOT = [
  ['............', '............', '............', '........ee..', '..gggggghhh.', '.gggggghhKhn', 'tgggggggwhh.', 'tggggggwww..', '.dd...dd....'],
  ['.....ee.....', '....hhhh....', '....hKhhn...', '....hhhh....', '...gwwwg....', '...gwwwgd...', '...gwwwg....', '..tggwwg....', '.ttdd.dd....'],
];
const EAGLE = [
  ['...BB................', '...BBBB..............', '....BBBBB............', '.....bBBBBBb...WW....', 'TT..bbbbbbbbbbWWKy...', 'TTTbbbbbbbbbbbWWWyy..', '.TT..bbbbbbbbbb......', '.........yy..........'],
  ['.....................', '.....................', '...............WW....', 'TT..bbbbbbbbbbWWKy...', 'TTTbbbbBBBBbbbWWWyy..', '.TT..BBBBBBBbbb......', '....BBBBBB...yy......', '...BBBB..............'],
];

CRITTERS['bg-fjord'] = [
  { id: 'bluebutterfly', frames: 2, size: [7, 6], moves: 'fly', level: 1, variants: 2 },
  { id: 'ptarmigan', frames: 2, size: [12, 10], moves: 'walk', level: 2, variants: 2 },
  { id: 'hare', frames: 2, size: [11, 10], moves: 'walk', level: 2, variants: 2 },
  { id: 'marmot', frames: 2, size: [14, 11], moves: 'sit', level: 3 },
  { id: 'eagle', frames: 2, size: [21, 10], moves: 'fly', level: 4 },
];
CRITTERS_ART['bg-fjord'] = {
  bluebutterfly: (f, v) => {
    const C = [['#5a9af0', '#b8dcff', '#3a6ac8'], ['#fff0a0', '#ffffff', '#e8c040']][v];
    return critterOf('bg-fjord', BUTTERFLY[f], { A: [C[0], 'fur'], a: [C[1], 'fur'], c: [C[2], 'fur'], B: ['#2e2238', 'fur'] });
  },
  // brown and barred in summer, or white as the snow
  ptarmigan: (f, v) => critterOf('bg-fjord', PTARMIGAN[f], v
    ? { h: '#ffffff', b: '#f4f2f6', m: '#e0dce8', w: '#ffffff', t: '#3a2e36', o: '#3a2e36', f: '#e0dce8', r: ['#e03a3a', 'fur'] }
    : { h: '#9a6a42', b: '#8a5e3c', m: '#5a3c2c', w: '#f4eee4', t: '#3a2e36', o: '#3a2e36', f: '#e8e0d4', r: ['#e03a3a', 'fur'] }, { feet: true, shadow: [4, 1.2] }),
  // a snowshoe hare: big white feet and black-tipped ears, brown in summer or white in winter
  hare: (f, v) => {
    const C = v ? { f: '#f0eef4', h: '#ffffff', d: '#dcd8e4' } : { f: '#9a7652', h: '#aa8660', d: '#f2eee8' };
    return critterOf('bg-fjord', RABBIT[f], { f: C.f, h: C.h, d: C.d, i: '#3a2e36', e: C.h, n: '#f48aa0', w: '#ffffff' }, { feet: true, shadow: [4, 1.2] });
  },
  marmot: (f) => critterOf('bg-fjord', MARMOT[f], { g: '#a8a4a0', h: '#6a5a52', w: '#e4dcd0', t: '#7a5a42', d: '#3a2e36', e: '#5a4a44', n: '#3a2e36' }, { feet: true, shadow: [5, 1.3] }),
  eagle: (f) => critterOf('bg-fjord', EAGLE[f], { b: ['#4a3428', 'fur'], B: ['#35241e', 'fur'], W: ['#ffffff', 'fur'], T: ['#f4f2f0', 'fur'], y: ['#f2c22e', 'fur'] }),
};

// ---------- the Wild West ----------
// Desert trees on the pale sand: Fremont cottonwoods (the green of a desert creek; cotton
// drifting off them when grand), palo verdes (green bark, a cloud of yellow in bloom), Joshua
// trees (shaggy forks tipped with spiky rosettes, creamy flower heads), piñon pines (cones),
// honey mesquites (low and spreading, catkins then bean pods) and saguaros (arms, a crown of
// white flowers, then red fruit). Desert marigolds, globemallow, Indian paintbrush and prickly
// pear (yellow blooms that turn to red fruit). A queen butterfly, Gambel's quail, a horned
// lizard, a jackrabbit, a desert tortoise sitting in the sun and a red-tailed hawk overhead.

const WEST = {
  cotton: ['#1c4834', '#2a663c', '#3c8442', '#549e48', '#78ba52', '#a2d464', '#d2ec8c'],
  cottonBark: ['#33232e', '#4c3838', '#685046', '#846a58', '#a2866e', '#bea286', '#dabea2'],
  verde: ['#34502c', '#466a32', '#5e863a', '#78a044', '#98ba54', '#bcd26c', '#e0ea98'],
  verdeBark: ['#263a28', '#344e30', '#4a6a38', '#62843e', '#7e9e4a', '#a0ba60', '#c8d684'],
  verdeBloom: ['#9a6410', '#c88a14', '#e8ac1c', '#f6c830', '#ffdc4a', '#ffec84', '#fff8c4'],
  mesquite: ['#1c3a2c', '#284f32', '#386838', '#4c803e', '#689a48', '#8cb45a', '#bcd27e'],
  mesBark: ['#2a1a22', '#3e2a2e', '#563a36', '#6e4c40', '#8a624c', '#a67c5e', '#c49a76'],
  pinon: ['#142c30', '#1c4036', '#28563c', '#366e46', '#4a8652', '#6aa064', '#98c084'],
  pinonBark: ['#33232e', '#4e3436', '#6e4a40', '#906650', '#b08664', '#cca67e', '#e6c89e'],
  yucca: ['#1a3836', '#244c40', '#326248', '#447a52', '#5e9460', '#86b07a', '#b8d29e'],
  thatch: ['#4a3430', '#6a4c3e', '#8a6a4e', '#a88a62', '#c4a87c'],
  cactus: ['#1a3e36', '#225640', '#2e704a', '#46905a', '#6aae68', '#9ccc80', '#cce6a4'],
  soil: ['#5a3440', '#7e4a46', '#a4664e', '#c4845a'],
  stem: ['#4a6a44', '#5e8250', '#7c9c5e', '#a4bc78'],
  sage: ['#4a5e4c', '#5e7658', '#7a9068', '#9aac80', '#c0cca0'],
  pad: ['#24483e', '#30604a', '#427a52', '#5a9460', '#7cae6e', '#a6cc8e'],
  spine: '#f4ecd0',
};

/** A sapling in the sand: a little stake and its tie (a blue bandana), in a ring of darker turned soil. */
const WSTAKE = { stake: ['#906650', '#b08664', '#e6c89e'], tie: '#3a8ac8' };
const westSapling = (BK, P) => (s, fx, fy, o) => sapling(s, fx, fy, { ...o, BK, P, soil: WEST.soil, ...WSTAKE });

/** A Fremont cottonwood: a broad rounded crown on a pale furrowed trunk; seed catkins at 4, cotton at 5. */
function cottonwood(s, stage, wilt, v, o = {}) {
  const P = o.P || WEST.cotton; const BK = o.BK || WEST.cottonBark;
  const t = roundTree(s, stage, wilt, v, { P, BK, soil: WEST.soil, sapling: o.soil ? null : westSapling(BK, P), tpl: WIDE, ry: 0.82, Rk: 1.06, th: 3, ...WSTAKE, ...o });
  if (!t) return;
  const { fx, fy, R, cy, box, inCrown, keep } = t;
  // deep furrows up the old trunk
  if (stage >= 3) for (let y = Math.round(cy + R * 0.4); y <= fy; y += 1) for (let x = fx - 6; x <= fx + 6; x += 1) if (s.kind(x, y) === 'wood' && s.kind(x - 1, y) === 'wood' && s.kind(x + 1, y) === 'wood' && (x + Math.floor(y / 4)) % 3 === 0) s.set(x, y, BK[2], tg('wood', BK[3]));
  // strings of green seed capsules hang in the crown, then they split and the cotton comes out
  if (stage === 4) sprinkle(box, 6, v + 41, inCrown, (x, y, k) => { if (keep(k)) dab(s, x, y, ['a', 'b', 'a'], { a: '#a8c870', b: '#d4e89a' }, tg('fruit', '#a8c870')); });
  if (stage === 5) {
    sprinkle(box, 6, v + 42, inCrown, (x, y, k) => { if (keep(k)) dab(s, x, y, k % 3 ? ['Ww'] : ['W', 'a'], { w: '#f0eee6', W: '#ffffff', a: '#d8d4cc' }, tg('fl', '#d8d4cc')); });
    // cotton drifting off on the wind, and lying in the sand
    [[-16, -4], [15, -8], [-20, 6], [19, 4], [24, -2], [-9, 12]].forEach(([dx, dy], k) => { if (keep(k + 3)) { s.set(fx + dx, Math.round(cy + dy), '#ffffff', 'fx'); if (k % 2) s.set(fx + dx + 1, Math.round(cy + dy), '#e8e6e0', 'fx'); } });
    for (let k = 0; k < 9; k += 1) { const a = h2(k, 5, 71) * 6.28; const d = 6 + h2(5, k, 72) * (R + 2); const x = Math.round(fx + Math.cos(a) * d); const y = Math.round(fy + Math.sin(a) * d * 0.25); if (!s.get(x, y) && keep(k)) s.set(x, y, k % 3 ? '#fcfaf4' : '#e4e0d8', 'ground'); }
  }
}

/** A palo verde: slim green trunks fanning out under an airy crown; a few yellow flowers at 3, a yellow cloud at 4, petals falling at 5. */
function paloVerde(s, stage, wilt, v) {
  const P = WEST.verde; const BK = WEST.verdeBark; const Y = WEST.verdeBloom;
  const t = roundTree(s, stage, wilt, v, {
    P, BK, soil: WEST.soil, sapling: westSapling(BK, P), tpl: WIDE, ry: 0.7, Rk: 1, th: 4, ...WSTAKE,
    crownP: (st) => (st >= 4 ? Y : null), crownKind: (st) => (st >= 4 ? 'floss' : null),
    // three (or two) slim green trunks from one foot
    trunk: (fx, fy, cy, R, tw, flip) => {
      const n = stage >= 3 ? 3 : stage === 2 ? 2 : 1;
      const tops = [[0, 0], [-0.5, 0.15], [0.45, 0.05]].slice(0, n);
      tops.forEach(([u, dv], i) => branch(s, fx + (i ? (i === 1 ? -1 : 1) : 0), fy, Math.round(fx + u * R * flip), Math.round(cy + R * dv), Math.max(1, Math.round(tw * (i ? 0.3 : 0.45))), BK));
      for (let x = fx - 1; x <= fx + 1; x += 1) s.set(x, fy, BK[3], tg('wood', BK[3]));
    },
  });
  if (!t) return;
  const { box, inCrown, keep } = t;
  if (stage <= 3) {
    // the crown is lacy: little gaps show the green twigs
    const [x0, y0, x1, y1] = box;
    for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) if (inCrown(x, y) && h2(x, y, v + 61) < 0.07) s.set(x, y, BK[4], tg('wood', BK[3]));
  }
  if (stage === 3) sprinkle(box, 5, v + 11, inCrown, (x, y, k) => { if (keep(k)) dab(s, x - 1, y - 1, ['.a.', 'aba', '.a.'], { a: Y[3], b: Y[6] }, tg('fl', Y[2])); });
  if (stage >= 4) {
    // green twigs peeking through the gold
    sprinkle(box, stage === 4 ? 6 : 9, v + 12, inCrown, (x, y) => dab(s, x - 1, y, ['.g', 'gG'], { g: P[3], G: P[4] }, tg('leaf', P[3])));
    sprinkle(box, 4, v + 13, inCrown, (x, y, k) => { if (keep(k) && h2(x, y, 4) < 0.4) s.set(x, y, Y[6], tg('fl', Y[3])); });
  }
  if (stage === 5) petalFall(s, t, [Y[3], Y[5]], 18);
}

/** A honey mesquite: a low, spreading, feathery crown on crooked dark stems; yellow catkins at 4, bean pods at 5. */
function mesquite(s, stage, wilt, v) {
  const P = WEST.mesquite; const BK = WEST.mesBark;
  const t = roundTree(s, stage, wilt, v, {
    P, BK, soil: WEST.soil, sapling: westSapling(BK, P), tpl: WIDE, ry: 0.58, Rk: 1.14, th: 1, ...WSTAKE,
    // crooked stems from one foot, twisting out to the crown's sides
    trunk: (fx, fy, cy, R, tw, flip) => {
      const ty = Math.round(cy + R * 0.2);
      const mid = Math.round((fy + ty) / 2);
      branch(s, fx, fy, fx + 2 * flip, mid, Math.max(1, tw), BK);
      branch(s, fx + 2 * flip, mid, Math.round(fx - R * 0.15 * flip), ty, Math.max(1, tw - 1), BK);
      if (stage >= 2) { branch(s, fx + 2 * flip, mid + 1, Math.round(fx + R * 0.55 * flip), ty + 1, Math.max(1, tw - 2), BK); }
      if (stage >= 3) branch(s, fx, fy - 2, Math.round(fx - R * 0.6 * flip), ty + 2, Math.max(1, tw - 2), BK);
      if (stage >= 4) for (let x = fx - 2; x <= fx + 3; x += 1) s.set(x, fy, BK[x < fx ? 4 : 2], tg('wood', BK[3]));
    },
  });
  if (!t) return;
  const { fx, fy, flip, R, cy, box, inCrown, keep } = t;
  // feathery leaves: a ragged lighter fringe along the crown's top
  const [x0, y0, x1, y1] = box;
  for (let x = x0; x <= x1; x += 1) for (let y = y0; y <= y1; y += 1) if (s.kind(x, y) === 'leaf') { if (h2(x, y, v + 7) < 0.5) s.set(x, y - 1, P[5], tg('leaf', P[3])); break; }
  if (stage === 3 || stage === 4) sprinkle(box, stage === 3 ? 7 : 5, v + 21, inCrown, (x, y, k) => { if (keep(k)) dab(s, x, y - 1, ['a', 'b', 'b'], { a: '#fff4a0', b: '#e8c84a' }, tg('fl', '#d8b03a')); });
  if (stage === 5) {
    // bean pods hanging from the crown's underside, and a few fallen in the sand
    sprinkle(box, 5, v + 23, (x, y) => s.kind(x, y) === 'leaf' && !s.get(x, y + 1) && y > cy, (x, y, k) => { if (keep(k)) dab(s, x, y + 1, k % 2 ? ['a', 'b', 'b', '.b'] : ['a', 'b', 'b', 'c'], { a: '#8a6a2a', b: '#d8b45e', c: '#c49a48' }, tg('fruit', '#b89040')); });
    [[-12, 1], [10, 2], [-4, 3]].forEach(([dx, dy], k) => { if (keep(k + 9)) dab(s, fx + Math.round(dx * flip * R / 19), fy + dy - 1, ['ab.', '.bb'], { a: '#c49a48', b: '#e2c27a' }, tg('fruit', '#b89040')); });
  }
}

/** A piñon pine: a small, round, bushy pine of dark blue-green tufts; cones at 4 and 5. */
const PINON_TPL = [[0, -0.6, 0.42], [-0.45, -0.3, 0.42], [0.42, -0.34, 0.4], [-0.1, -0.15, 0.5], [-0.62, 0.12, 0.38], [0.6, 0.1, 0.38], [0.1, 0.25, 0.46], [-0.3, 0.32, 0.4], [0.28, -0.82, 0.24]];
function pinon(s, stage, wilt, v) {
  const P = WEST.pinon; const BK = WEST.pinonBark;
  const t = roundTree(s, stage, wilt, v, {
    P, BK, soil: WEST.soil, tpl: PINON_TPL, ry: 0.96, Rk: 0.84, th: -7, tw: 1.1, ...WSTAKE,
    // a seedling pine: a little tuft of needles in the turned soil
    sapling: (ss, fx, fy, o) => {
      for (let y = fy - 1; y <= fy + 1; y += 1) for (let x = fx - 5; x <= fx + 5; x += 1) if (inEll(x, y, fx + 0.5, fy + 0.5, 5.2, 1.6)) ss.set(x, y, Math.abs(x - fx) > 3 || y > fy ? WEST.soil[1] : WEST.soil[2], 'ground');
      ss.set(fx, fy, BK[3], tg('wood', BK[3]));
      const rows = o.wilt > 1 ? ['...a.', '..ab.', '.abb.', 'abbcc'] : ['..a..', '.aba.', '..b..', '.abc.', 'abbcc', '.abc.'];
      dab(ss, fx - 2, fy - rows.length, rows, { a: P[5], b: P[4], c: P[2] }, tg('leaf', P[3]));
      ss.shadow(fx + 1, fy + 1, 4, 1.2, 0.16);
    },
  });
  if (!t) return;
  const { box, inCrown, keep } = t;
  // tufts of needles: short light strokes up out of the crown, and spiky tips along its edge
  const [x0, y0, x1, y1] = box;
  for (let y = y0 - 1; y <= y1; y += 1) for (let x = x0 - 1; x <= x1 + 1; x += 1) {
    if (s.kind(x, y) !== 'leaf') continue;
    if (!s.get(x, y - 1) && h2(x, y, v + 3) < 0.45) s.set(x, y - 1, P[h2(x, y, v + 4) < 0.5 ? 5 : 4], tg('leaf', P[3]));
    else if (inCrown(x, y) && h2(x, y, v + 5) < 0.09) dab(s, x, y - 1, ['b', 'a'], { a: P[2], b: P[5] }, tg('leaf', P[3]));
  }
  if (stage >= 4) sprinkle(box, stage === 4 ? 8 : 6, v + 31, inCrown, (x, y, k) => { if (keep(k)) dab(s, x, y, ['ab', 'bc'], { a: '#a87a48', b: '#7a5030', c: '#563424' }, tg('fruit', '#7a5030')); });
}

/**
 * A Joshua tree: a shaggy trunk (its old dead leaves hang down it like thatch) forking into arms,
 * each tipped with a ball of spiky blue-green leaves; creamy flower heads at 4 and 5.
 */
function rosette(s, cx, cy, r, wilt, seed) {
  const P = WEST.yucca; const tag = tg('frond', P[3]); const TH = WEST.thatch;
  // the old leaves hang down under it, dry and straw-coloured
  for (let k = -2; k <= 2; k += 1) for (let d = 1; d <= 2 + ((k + seed) & 1); d += 1) s.set(cx + k, cy + 1 + d, TH[(k + d) & 1 ? 2 : 3], tg('wood', TH[2]));
  const n = 15;
  for (let k = 0; k < n; k += 1) {
    const t = k / (n - 1) - 0.5; // -0.5 (left) .. 0.5 (right)
    const a = -Math.PI / 2 + t * 3.6 + (h2(k, seed, 6) - 0.5) * 0.25;
    const len = r * (0.8 + h2(k, seed, 5) * 0.45) * (1 - wilt * 0.08);
    const low = Math.sin(a) > 0.15; // pointing down: the older, duller leaves
    for (let i = 1; i <= len; i += 1) {
      const droop = wilt ? (i * i * wilt * 0.6) / (len * 2) : 0;
      const x = Math.round(cx + Math.cos(a) * i); const y = Math.round(cy + Math.sin(a) * i * 0.9 + droop);
      let c = t < -0.1 ? P[i > len - 1 ? 6 : 5] : t < 0.15 ? P[4] : P[i > len - 1 ? 4 : 2];
      if (low) c = t < 0 ? P[2] : P[1];
      if (s.kind(x, y) !== 'frond' || !low) s.set(x, y, c, tag);
    }
  }
  // the dense heart of the rosette
  for (let y = -1; y <= 1; y += 1) for (let x = -2; x <= 2; x += 1) if (Math.abs(x) + Math.abs(y) < 3) s.set(cx + x, cy + y, P[x + y < -1 ? 5 : x + y < 1 ? 3 : 2], tag);
}
function joshua(s, stage, wilt, v) {
  const fx = 40; const fy = 80; const flip = v % 2 ? -1 : 1;
  const TH = WEST.thatch;
  const BKR = ['#2a1e24', TH[0], TH[1], TH[2], TH[3], TH[4], '#dcc8a0'];
  if (stage === 0) {
    for (let y = fy - 1; y <= fy + 1; y += 1) for (let x = fx - 5; x <= fx + 5; x += 1) if (inEll(x, y, fx + 0.5, fy + 0.5, 5.2, 1.6)) s.set(x, y, Math.abs(x - fx) > 3 || y > fy ? WEST.soil[1] : WEST.soil[2], 'ground');
    rosette(s, fx, fy - 3, 4, wilt, v);
    s.shadow(fx + 1, fy + 1, 4, 1.2, 0.16);
    return;
  }
  const H = [0, 5, 8, 11, 13, 15][stage]; const R = [0, 4, 4.5, 5, 5.5, 6][stage];
  s.shadow(fx + 3, fy, 6 + stage * 2.6, 2 + stage * 0.3, 0.22);
  // the shaggy trunk: bark below, a skirt of dead leaves above
  const tw = [0, 2, 2, 3, 3.5, 4][stage];
  trunk(s, fx, fy - H, fy, Math.max(2, tw - 1), tw, BKR, { roots: stage >= 4 ? 1.2 : 0, seed: v });
  const shag = (x, y) => { if (s.kind(x, y) === 'wood' && h2(x, y, v + 9) < 0.55) s.set(x, y, ((x + y) % 3 ? TH[3] : TH[1]), tg('wood', TH[2])); };
  for (let y = fy - H; y < fy - Math.round(H * 0.35); y += 1) for (let x = fx - 4; x <= fx + 4; x += 1) shag(x, y);
  // arms: each fork splits in two, up and outwards, with a rosette at every tip
  const tips = [];
  const fork = (x, y, ang, len, depth, w) => {
    const x1 = Math.round(x + Math.cos(ang) * len); const y1 = Math.round(y + Math.sin(ang) * len);
    branch(s, x, y, x1, y1, w, BKR);
    for (let k = 1; k < len; k += 2) shag(Math.round(x + Math.cos(ang) * k), Math.round(y + Math.sin(ang) * k));
    if (depth <= 0) { tips.push([x1, y1]); return; }
    fork(x1, y1, ang - 0.5 - h2(depth, v, 3) * 0.3, len * 0.8, depth - 1, Math.max(2, w - 1));
    fork(x1, y1, ang + 0.45 + h2(v, depth, 4) * 0.3, len * 0.75, depth - 1, Math.max(2, w - 1));
  };
  const top = [fx, fy - H];
  if (stage <= 2) tips.push(top);
  else if (stage === 3) { fork(fx, fy - H + 1, -Math.PI / 2 - 0.6 * flip, 9, 0, 2); fork(fx, fy - H + 1, -Math.PI / 2 + 0.5 * flip, 8, 0, 2); }
  else if (stage === 4) { fork(fx, fy - H + 1, -Math.PI / 2 - 0.65 * flip, 11, 1, 3); fork(fx, fy - H + 1, -Math.PI / 2 + 0.5 * flip, 13, 0, 3); }
  else { fork(fx, fy - H + 1, -Math.PI / 2 - 0.7 * flip, 12, 1, 3); fork(fx, fy - H + 1, -Math.PI / 2 + 0.45 * flip, 14, 1, 3); }
  // the back ones first
  tips.sort((a, b) => a[1] - b[1]).forEach(([x, y], i) => rosette(s, x, y - 1, R, wilt, v + i));
  // creamy flower heads standing up out of some rosettes, then green fruit at 5
  if (stage >= 4) tips.forEach(([x, y], i) => {
    if (h2(i, stage, 91) <= wilt * 0.3 || (i + v) % 2) return;
    const yy = y - Math.round(R * 0.7) - 2;
    dab(s, x - 1, yy - 4, ['.a.', 'aba', 'bcb', 'aba', '.d.'], { a: '#f4ecc8', b: '#e0d4a0', c: '#ffffff', d: WEST.yucca[3] }, tg('fl', '#d8cc98'));
    if (stage === 5) dab(s, x + 1, yy - 1, ['g.', '.g'], { g: '#9ab860' }, tg('fruit', '#7a9a48'));
  });
}

/** A saguaro: a pleated green column that grows arms with age; a crown of white flowers at 4, red fruit splitting open at 5. */
function saguaro(s, stage, wilt, v) {
  const fx = 40; const fy = 80; const flip = v % 2 ? -1 : 1; const C = WEST.cactus;
  const tag = tg('frond', C[3]);
  // a pleated column of half-width r from yTop down to yBot, with a rounded top
  const column = (x0, yTop, yBot, r) => {
    for (let y = yTop; y <= yBot; y += 1) {
      const rr = y === yTop ? r - 1 : y === yTop + 1 && r > 2 ? r - 0.5 : r;
      for (let x = -Math.floor(rr); x <= Math.floor(rr); x += 1) {
        const u = x / (r + 0.5);
        let i = u < -0.55 ? 5 : u < -0.1 ? 4 : u < 0.35 ? 3 : u < 0.7 ? 2 : 1;
        if (r >= 2 && (x + r) % 2 === 1 && y > yTop) i -= 1; // the pleats
        if (y === yTop && x < 1) i = Math.min(6, i + 1);
        s.set(x0 + x, y, C[clamp(i, 0, 6)], tag);
        if (y > yTop + 1 && (x + r) % 2 === 0 && h2(x0 + x, y, v + 3) < 0.06) s.set(x0 + x, y, mix(C[clamp(i, 0, 6)], WEST.spine, 0.6), tag);
      }
    }
  };
  if (stage === 0) {
    // a tiny cactus in the shade of a nurse rock
    for (let y = fy - 1; y <= fy + 1; y += 1) for (let x = fx - 5; x <= fx + 5; x += 1) if (inEll(x, y, fx + 0.5, fy + 0.5, 5.2, 1.6)) s.set(x, y, Math.abs(x - fx) > 3 || y > fy ? WEST.soil[1] : WEST.soil[2], 'ground');
    rockLump(s, fx + 4 * flip, fy, 3, 2, ['#3e1c30', '#5c2634', '#82343a', '#a84a42', '#c4644a', '#da8456', '#eca870'], v);
    column(fx - flip, fy - 3 + (wilt > 1 ? 1 : 0), fy, 1.5);
    s.shadow(fx + 1, fy + 1, 5, 1.2, 0.16);
    return;
  }
  const H = [0, 7, 13, 24, 35, 46][stage]; const r = [0, 2, 2, 3, 3, 4][stage];
  s.shadow(fx + 2, fy, r + 3 + stage * 1.6, 2 + stage * 0.3, 0.22);
  const top = fy - H + (wilt > 1 ? 1 : 0);
  // arms: out from the trunk, then a bend, then up (a thirsty one's arms hang lower)
  const arms = [[], [], [], [[-1, 0.52, 7]], [[-1, 0.55, 10], [1, 0.42, 12]], [[-1, 0.55, 13], [1, 0.4, 16], [1, 0.7, 7]]][stage];
  const ar = r >= 4 ? 3 : 2;
  arms.forEach(([side, at, len]) => {
    const sx = side * flip; const y0 = Math.round(fy - H * at);
    const out = r + ar + 1;
    const ex = fx + sx * out;
    // the elbow: a short fat run out from the trunk
    for (let y = y0 - ar; y <= y0 + ar; y += 1) for (let k = r - 1; k <= out; k += 1) {
      const x = fx + sx * k; const u = (y - y0) / (ar + 0.5);
      if (k > out - ar && Math.hypot((k - (out - ar)) / (ar + 0.5), u) > 1.05) continue;
      s.set(x, y, C[u < -0.4 ? 5 : u < 0.2 ? 4 : u < 0.6 ? 3 : 2], tag);
    }
    const L = Math.round(len * (wilt >= 2 ? 0.6 : 1));
    if (wilt >= 3) column(ex, y0, y0 + Math.round(L * 0.5), ar); // it sags down
    else column(ex, y0 - L, y0, ar);
  });
  column(fx, top, fy, r);
  // a woodpecker's hole in an old one
  if (stage === 5) dab(s, fx - flip, fy - Math.round(H * 0.62), ['a', 'b'], { a: '#1e1420', b: '#3a2a2e' }, tag);
  // flowers on the crowns (the trunk's and the arms' tops), then fruit
  if (stage >= 4) {
    const crowns = [[fx, top]];
    arms.forEach(([side, at, len]) => { if (wilt < 3) crowns.push([fx + side * flip * (r + ar + 1), Math.round(fy - H * at) - Math.round(len * (wilt >= 2 ? 0.6 : 1))]); });
    crowns.forEach(([x, y], i) => {
      if (h2(i, stage, 91) <= wilt * 0.3) return;
      if (stage === 4 || i % 2 === 0) dab(s, x - 2, y - 2, ['.w.w.', 'wWyWw'], { w: '#f4f0e4', W: '#ffffff', y: '#f6d04a' }, tg('fl', '#d8d2c0'));
      if (stage === 5) dab(s, x + (i % 2 ? -1 : 1), y - (i % 2 ? 2 : 1), ['rR', 'rr'], { r: '#c83a3a', R: '#ff7a6a' }, tg('fruit', '#c83a3a'));
    });
    if (stage === 5) dab(s, fx + 6 * flip, fy, ['.R', 'rr'], { r: '#b8303a', R: '#e8505a' }, tg('fruit', '#c83a3a'));
  }
}

TREES['bg-west'] = {
  kinds: ['cottonwood', 'paloverde', 'joshua', 'pinon', 'mesquite', 'saguaro', 'cottonwood', 'paloverde', 'mesquite', 'pinon'],
  draw(s, kind, stage, wilt, v) {
    if (kind === 'cottonwood') return cottonwood(s, stage, wilt, v);
    if (kind === 'paloverde') return paloVerde(s, stage, wilt, v);
    if (kind === 'joshua') return joshua(s, stage, wilt, v);
    if (kind === 'pinon') return pinon(s, stage, wilt, v);
    if (kind === 'mesquite') return mesquite(s, stage, wilt, v);
    return saguaro(s, stage, wilt, v);
  },
};

const WFL = {
  marigold: ['#b07a10', '#e8b420', '#ffdc40', '#fff4a8', '#c86a10'],
  mallow: [['#a8401a', '#e0662a', '#ff9a4a', '#ffc890'], ['#a8401a', '#e0662a', '#ff9a4a', '#ffc890'], ['#b04a4a', '#e8706a', '#ffa49a', '#ffd8cc']],
  brush: [['#7a1420', '#c82a2a', '#f45a36', '#ff9a6a'], ['#8a2a14', '#d8501e', '#ff8a3a', '#ffbc7a'], ['#7a1420', '#c82a2a', '#f45a36', '#ff9a6a']],
  pear: [['#b88a10', '#f0c828', '#fff07a', '#e0782a'], ['#a82a6a', '#e05a9a', '#ffa0c8', '#f0c83a'], ['#b88a10', '#f0c828', '#fff07a', '#e0782a']],
};

FLOWERS['bg-west'] = {
  draw(s, kind, stage, wilt, old, v) {
    if (stage === 0) { sprouts(s, v, WEST.stem, WEST.soil, wilt); return; }
    s.shadow(FX, FY + 1, 7, 1.4, 0.2);
    const pale = (c) => (old ? mix(c, '#fff4e4', 0.14 * old) : c);
    const G = WEST.stem;
    if (kind === 0) {
      // desert marigolds: a woolly silver-green mound, many stems, bright yellow daisies (papery when old)
      const SG = WEST.sage;
      const rx = stage === 1 ? 5.5 : 7; const ry = stage === 1 ? 2.6 : 3.2 - wilt * 0.3;
      for (let y = FY - 7; y <= FY; y += 1) for (let x = FX - 9; x <= FX + 9; x += 1) {
        const dx = (x + 0.5 - FX) / rx; const dy = (y + 0.5 - (FY - ry + 1)) / ry;
        if (dx * dx + dy * dy > 1 + (h2(x, y, v + 3) - 0.5) * 0.6) continue;
        const l = -(dx * 0.6 + dy * 0.8) + (bayer(x, y) - 0.5) * 0.4;
        s.set(x, y, SG[l > 0.45 ? 4 : l > 0 ? 3 : l > -0.5 ? 2 : 1], tg('leaf', SG[2]));
      }
      if (stage === 1) return;
      const P = WFL.marigold.map(pale);
      const stems = [...CLUMPS[v], ...(v === 2 ? [[-6, 0.62, -1], [6, 0.66, 1]] : [[1, 0.6, 1], [-5, 0.55, -1]])];
      stems.forEach(([dx, hf, lean], i) => {
        const h = Math.round(12 * hf - wilt);
        const tx = FX + dx + lean * (wilt ? wilt : 0); const ty = FY - h + wilt;
        stem(s, FX + dx, FY - 2, tx, ty, lean * 0.5, [SG[1], SG[2]]);
        if (stage === 2) { dab(s, tx, ty - 1, ['a', 'g'], { a: '#d8c070', g: SG[2] }, tg('fl', '#d8c070')); return; }
        if (wilt >= 2) { dab(s, tx - 1, ty - 1, ['.y.', 'aaa'], { a: P[0], y: P[4] }, tg('fl', P[1])); return; }
        dab(s, tx - 1, ty - 2, i % 2 ? ['.c.', 'byb', '.a.'] : ['.b.', 'cyb', '.a.'], { a: P[0], b: P[2], c: P[3], y: P[4] }, tg('fl', P[1]));
      });
      if (old === 2) { s.set(FX - 7, FY + 1, P[2], 'ground'); s.set(FX + 6, FY, P[3], 'ground'); }
      return;
    }
    if (kind === 1) {
      // globemallow: silvery lobed leaves, tall wands set with apricot-orange cups (one clump pink)
      tuft(s, 5, ['#4a6450', '#627e5e', '#82a074', '#aec496'], { h: stage === 1 ? 4 : 3, seed: v + 7 });
      [[-5, -5], [4, -6], [0, -4]].slice(0, stage === 1 ? 3 : 2).forEach(([dx, dy]) => dab(s, FX + dx - 1, FY + dy + (wilt ? 1 : 0), ['a.a', 'bab'], { a: '#aec496', b: '#82a074' }, tg('leaf', '#627e5e')));
      if (stage === 1) return;
      const P = WFL.mallow[v].map(pale);
      CLUMPS[v].forEach(([dx, hf, lean], i) => {
        const h = Math.round(15 * hf - wilt);
        const tx = FX + dx + lean + (wilt >= 2 ? (lean || 1) * (wilt - 1) : 0);
        const pts = stem(s, FX + dx, FY, tx, FY - h + 1, lean * 0.6, ['#6a8a62', '#8aa478']);
        const spike = stage === 2 ? 4 : 9;
        for (let k = 0; k < spike; k += 1) {
          const [x, y] = pts[Math.max(0, pts.length - 1 - Math.round(k * (pts.length / h)))];
          if (stage === 2 || k < 2) { if (k % 2 === 0) s.set(x + (k ? 1 : 0), y, k ? P[0] : '#8aa478', tg('fl', P[1])); continue; }
          if (k % 2 === (i % 2)) continue; // the cups sit along the wand, a gap between
          if (wilt >= 2 && k % 4 === 1) continue;
          const d = (k >> 1) % 2 ? 1 : -1;
          dab(s, x + (d > 0 ? 0 : -1), y - 1, d > 0 ? ['bc', 'ab'] : ['cb', 'ba'], { a: P[0], b: P[1], c: k > spike - 3 && old ? P[3] : P[2] }, tg('fl', P[1]));
        }
      });
      return;
    }
    if (kind === 2) {
      // Indian paintbrush: a few narrow leaves up each stem, the tip dipped in scarlet
      tuft(s, 4, ['#3e5e44', '#527a4e', '#6e985a', '#98b874'], { h: stage === 1 ? 4 : 2, seed: v + 5 });
      if (stage === 1) { [[-3, -5], [2, -6], [5, -4]].forEach(([dx, dy]) => dab(s, FX + dx, FY + dy, ['a', 'b', 'b'], { a: '#98b874', b: '#6e985a' }, tg('leaf', '#527a4e'))); return; }
      const P = WFL.brush[v].map(pale);
      const stems = [...CLUMPS[v], ...(v === 2 ? [[0, 0.7, 0]] : [])];
      stems.forEach(([dx, hf, lean], i) => {
        const h = Math.round(13 * hf - wilt);
        const tx = FX + dx + lean * (wilt ? wilt : 0); const ty = FY - h + wilt;
        const pts = stem(s, FX + dx, FY, tx, ty, lean * 0.4, [G[0], G[1]]);
        for (let k = 3; k < h - 4; k += 2) { const [x, y] = pts[Math.max(0, pts.length - 1 - Math.round(k * (pts.length / h)))]; const d = (k >> 1) % 2 ? 1 : -1; s.set(x + d, y - 1, G[2], tg('leaf', G[1])); }
        if (stage === 2) { dab(s, tx - 1, ty - 1, ['.a.', 'bgb', '.g.'], { a: P[1], b: '#7aa060', g: G[1] }, tg('fl', P[1])); return; }
        if (wilt >= 2) { dab(s, tx - 1, ty, ['ab.', '.ba'], { a: P[0], b: P[1] }, tg('fl', P[1])); return; }
        // the brush: bracts tipped bright, darker and green at its foot
        dab(s, tx - 1, ty - 3, ['.d.', 'cdb', 'bcb', 'aba', 'gag'], { a: P[0], b: P[1], c: P[2], d: P[3], g: G[2] }, tg('fl', P[1]));
        if (i === 1 && old) s.set(tx, ty - 3, P[3], tg('fl', P[1]));
      });
      return;
    }
    // prickly pear: flat round pads on pads, spiny; yellow (or magenta) cups along the top rims,
    // and past their best the flowers turn into red-purple fruit
    const PD = WEST.pad;
    const pad = (cx, cy, rx, ry, k) => {
      for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y += 1) for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x += 1) {
        const dx = (x + 0.5 - cx) / rx; const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy > 1) continue;
        const l = -(dx * 0.65 + dy * 0.75) + (bayer(x, y) - 0.5) * 0.3;
        let c = PD[l > 0.55 ? 5 : l > 0.15 ? 4 : l > -0.35 ? 3 : l > -0.75 ? 2 : 1];
        if ((x * 3 + y * 5 + k) % 7 === 0 && dx * dx + dy * dy < 0.6) c = WEST.spine; // the spine clusters
        s.set(x, y, c, tg('leaf', PD[3]));
      }
    };
    const sag = wilt * 0.5;
    const pads = [[-4, -4, 3.5, 4, 0], [4, -5, 3.4, 4.2, 1], [0, -9, 3.2, 3.8, 2], [-6, -11, 2.6, 3, 3], [6, -12, 2.6, 3.2, 4], [1, -15, 2.4, 2.8, 5]];
    const n = stage === 1 ? 2 : stage === 2 ? 4 : 5 + (v === 1 ? 1 : 0);
    const mine = pads.slice(0, n).map(([dx, dy, rx, ry, k]) => [FX + dx + (v === 2 ? -dx * 0.3 : 0), FY + dy + 1 + Math.round(sag * (k + 1) * 0.4), rx * (1 - wilt * 0.06), ry * (1 - wilt * 0.12), k]);
    mine.forEach(([cx, cy, rx, ry, k]) => pad(cx, cy, rx, ry, k));
    if (stage === 1) return;
    const P = WFL.pear[v].map(pale);
    // along each top pad's rim
    const tops = mine.slice(stage === 2 ? 1 : 2);
    tops.forEach(([cx, cy, rx, ry, k], i) => {
      [[-0.6, -0.8], [0.4, -0.95]].slice(0, (k + v) % 2 ? 2 : 1).forEach(([u, w], j) => {
        const x = Math.round(cx + u * rx); const y = Math.round(cy + w * ry) - 1;
        if (stage === 2) { dab(s, x, y, ['a', 'b'], { a: '#c86a5a', b: PD[3] }, tg('fruit', '#c86a5a')); return; }
        const fruit = old === 2 || (old === 1 && (i + j) % 2 === 0);
        if (fruit) { dab(s, x, y - 1, ['rR', 'rr', 'dd'], { r: '#a8284a', R: '#e8506a', d: '#7a1a3a' }, tg('fruit', '#a8284a')); return; }
        if (wilt >= 2 && (i + j) % 2) return;
        dab(s, x - 1, y - 2, ['c.c', 'bcb', 'aya'], { a: P[0], b: P[1], c: P[2], y: P[3] }, tg('fl', P[1]));
      });
    });
  },
};

const QUAIL = [
  ['.......pp..', '........p..', '......rrr..', '..ggggrfKo.', '.ggGggffw..', 'tgggggwgg..', '.gsgsgbbc..', '..ccccccc..', '...l...l...'],
  ['...........', '.......pp..', '........p..', '..ggggrrr..', '.ggGggrfKo.', 'tgggggffw..', '.gsgsgbbc..', '..ccccccc..', '..l...l....'],
];
const HORNED = [
  ['.....s.s..HH.', '...bbbbbbhhhh', 'ttbbmbbmbhhKh', '..bbbbbbbhhn.', '..f..f..f.f..'],
  ['.....s.s..HH.', '...bbbbbbhhhh', 'ttbbmbbmbhhKh', '..bbbbbbbhhn.', '.f..f...f..f.'],
];
const JACKRABBIT = [
  ['.......kk..', '.......ie..', '.......ie..', '.......ie..', '......hhhh.', '...fffhhKh.', '..ffffhhhhn', '.wfffffff..', '..ffffff...', '..ll...ll..', '.ddd...dd..'],
  ['........kk.', '........ie.', '........ie.', '........ie.', '.......hhhh', '..ffffhhhKh', '.fffffhhhhn', 'wffffffff..', '.fffff.ll..', '.ll.....ll.', 'dd.......dd'],
];
const TORTOISE = [
  ['.....cLLLc......', '...cLLcLLLcc....', '..cLLLccLLLcc...', '.ccccccccccccc..', 'rrrrrrrrrrrrrh..', '.ff.ff....ff.f..'],
  ['.....cLLLc......', '...cLLcLLLcc....', '..cLLLccLLLcc.hh', '.cccccccccccchhK', 'rrrrrrrrrrrrrhhn', '.ff.ff....ff.ff.'],
];

CRITTERS['bg-west'] = [
  { id: 'butterfly', frames: 2, size: [7, 6], moves: 'fly', level: 1, variants: 2 },
  { id: 'quail', frames: 2, size: [12, 11], moves: 'walk', level: 2, variants: 2 },
  { id: 'hornedlizard', frames: 2, size: [15, 7], moves: 'walk', level: 2 },
  { id: 'jackrabbit', frames: 2, size: [13, 13], moves: 'walk', level: 3 },
  { id: 'tortoise', frames: 2, size: [18, 8], moves: 'sit', level: 3 },
  { id: 'hawk', frames: 2, size: [21, 10], moves: 'fly', level: 4 },
];
CRITTERS_ART['bg-west'] = {
  // a queen butterfly (orange-brown, a milkweed butterfly of the desert) or a cloudless sulphur
  butterfly: (f, v) => {
    const C = [['#c8642a', '#f0a050', '#7a3018'], ['#f0d040', '#fff4a0', '#c8a020']][v];
    return critterOf('bg-west', BUTTERFLY[f], { A: [C[0], 'fur'], a: [C[1], 'fur'], c: [C[2], 'fur'], B: ['#2a1a26', 'fur'] });
  },
  // Gambel's quail: the cock with his black face and chestnut cap, or the plainer hen; a nodding topknot
  quail: (f, v) => critterOf('bg-west', QUAIL[f], v
    ? { g: '#9a8e8a', G: '#b4aaa2', r: '#9a8e8a', f: '#9a8e8a', w: '#c8bcb0', s: '#c8a888', b: '#d8c8a8', c: '#e8dcc0', l: '#6a5a52', p: ['#4a3a3a', 'fur'], o: '#3a2a2e', t: '#7a6e6a' }
    : { g: '#8a8a9a', G: '#a8a8b8', r: '#b0482a', f: '#2a1a26', w: '#f4f0e8', s: '#a85a3a', b: '#3a2a2e', c: '#e8d8b0', l: '#6a5a52', p: ['#2a1a26', 'fur'], o: '#3a2a2e', t: '#6a6a7a' }, { feet: true, shadow: [4, 1.2] }),
  hornedlizard: (f) => critterOf('bg-west', HORNED[f], { b: '#c89a6a', m: '#7a4a3a', s: ['#f0dcb0', 'fur'], h: '#d0a878', H: ['#f4e4c0', 'fur'], t: '#b08460', n: '#8a6448', f: '#9a7454' }, { feet: true, shadow: [5, 1] }),
  // a black-tailed jackrabbit: long black-tipped ears, long legs
  jackrabbit: (f) => critterOf('bg-west', JACKRABBIT[f], { f: '#b09070', h: '#bc9c7a', i: '#e8b0a0', e: '#bc9c7a', k: '#2a1a26', w: '#f4f0e8', l: '#9a7a5c', d: '#7a5a44', n: '#e88a90' }, { feet: true, shadow: [4, 1.2] }),
  // a desert tortoise in the sun: head in, then out to look round
  tortoise: (f) => critterOf('bg-west', TORTOISE[f], { c: '#7a5a3a', L: '#a88452', r: '#5e4430', h: '#9a8460', n: '#7a6448', f: '#8a7456' }, { feet: true, shadow: [7, 1.3] }),
  hawk: (f) => critterOf('bg-west', EAGLE[f], { b: ['#7a4a30', 'fur'], B: ['#583424', 'fur'], W: ['#a87450', 'fur'], T: ['#d0602e', 'fur'], y: ['#f2c22e', 'fur'] }),
};

// ---------- Zion Canyon ----------
// What grows on the green floor of the canyon and where its walls drip: Fremont cottonwoods by the
// river, bigtooth maples (green, then amber, then scarlet as they grow), ponderosa pines with
// their orange bark, western redbuds (a magenta cloud in bloom), Utah junipers (frosty blue
// berries), Gambel oaks (acorns), and hanging gardens: a ledge of red sandstone that seeps, more
// ferns and flowers on it every week. Columbine, sacred datura, monkeyflower and the Zion shooting
// star. A swallowtail, hummingbirds, a canyon tree frog, a tarantula out for a walk, a ringtail
// and, overhead, a Mexican spotted owl.

const ZION = {
  cotton: ['#1f4a38', '#2f6a40', '#458a46', '#62a64c', '#88c256', '#b2da6a', '#dcf094'],
  cottonBark: ['#3a2a30', '#54403c', '#70584a', '#8c7058', '#aa8c6c', '#c6aa86', '#e0c8a2'],
  maple: ['#234a34', '#34683a', '#4a8640', '#64a04a', '#8abc58', '#b2d46c', '#dcee98'],
  amber: ['#7a3420', '#a85222', '#d07a26', '#eca034', '#fac452', '#ffde80', '#fff2b8'],
  scarlet: ['#5e1626', '#8a2030', '#b83236', '#dc4e3c', '#f27648', '#ffa060', '#ffcc8c'],
  mapleBark: ['#36262e', '#52403e', '#6e5a50', '#8c7664', '#aa947e', '#c6b29a', '#dfd0b8'],
  pine: ['#17383a', '#20503e', '#2f6a44', '#458450', '#669e5a', '#90ba68', '#bed688'],
  pineBark: ['#4a2430', '#74382e', '#9a5034', '#bc6c42', '#d68a56', '#eaaa74', '#f8cc9c'],
  redbud: ['#274a3c', '#386844', '#508650', '#6aa05a', '#8cba68', '#b4d480', '#dcecaa'],
  redbudBloom: ['#701e5c', '#9c3078', '#c84a98', '#e26eb2', '#f296c8', '#fbbedc', '#ffe6f2'],
  redbudBark: ['#2c1e2a', '#463238', '#604846', '#7a5e56', '#94786a', '#b09684', '#ccb6a2'],
  juniper: ['#1e403e', '#2e5a4c', '#44765a', '#5e9068', '#80aa7a', '#a6c490', '#cedeb0'],
  juniperBark: ['#3a2a2e', '#5a4440', '#7a6054', '#9a7e6a', '#b89c84', '#d2baa0', '#e8d6be'],
  oak: ['#2a4a2e', '#3e6634', '#56823c', '#729c46', '#94b656', '#bace70', '#e0e89c'],
  oakBark: ['#30262a', '#4a3c3a', '#66544a', '#82705e', '#9e8c74', '#baa88e', '#d6c6aa'],
  rock: ['#4c2430', '#74343a', '#9c4a42', '#c0664e', '#d8886a', '#ebb08c', '#f8d4b2'],
  cream: ['#8c6a62', '#b08c78', '#d0b090', '#e6ceaa', '#f4e4c6', '#fcf4de', '#ffffff'],
  fern: ['#1c4a36', '#2a6a3e', '#3e8a46', '#5caa50', '#86c860', '#b4e07c', '#dcf4a4'],
  soil: ['#6a3a36', '#8e4e42', '#b46a52', '#d49272'],
  stem: ['#3c7a48', '#569650', '#7ab45e', '#a8d478'],
  sage: ['#3e5e4c', '#52765a', '#6e926a', '#90ae7e', '#b6ca9a', '#dce6c0'],
};
/** A sapling in the red earth, tied to a pale stake with a teal rag. */
const ZSTAKE = { stake: ['#9e7050', '#c09468', '#f0d8ac'], tie: '#2a9a96' };

/** A bigtooth maple: two or three pale stems under a round crown; keys (winged seeds) at 3, an amber crown at 4, scarlet at 5, leaves falling. */
function canyonMaple(s, stage, wilt, v) {
  const P = ZION.maple; const BK = ZION.mapleBark;
  const t = roundTree(s, stage, wilt, v, {
    P, BK, soil: ZION.soil, tpl: ROUND, ry: 0.88, Rk: 0.94, th: 2, ...ZSTAKE,
    crownP: (st) => (st === 5 ? ZION.scarlet : st === 4 ? ZION.amber : null),
    trunk: (fx, fy, cy, R, tw, flip) => {
      const n = stage >= 4 ? 3 : stage >= 2 ? 2 : 1;
      [[-0.1, 0.3], [0.42, 0.05], [-0.48, 0.1]].slice(0, n).forEach(([u, dv], i) => branch(s, fx + (i === 1 ? flip : i === 2 ? -flip : 0), fy, Math.round(fx + u * R * flip), Math.round(cy + R * dv), Math.max(1, Math.round(tw * (i ? 0.45 : 0.62))), BK));
      if (stage >= 4) for (let x = fx - 3; x <= fx + 3; x += 1) s.set(x, fy, BK[x < fx ? 4 : 2], tg('wood', BK[3]));
    },
  });
  if (!t) return;
  const { fx, fy, box, inCrown, keep } = t;
  if (stage === 3) sprinkle(box, 6, v + 21, inCrown, (x, y, k) => { if (keep(k)) dab(s, x - 1, y, ['a.a', '.b.'], { a: '#f0a878', b: '#c8604a' }, tg('fruit', '#c8604a')); });
  if (stage >= 4) {
    // some of it a step behind: green leaves left in the amber, gold ones in the scarlet
    const C = stage === 4 ? [P[4], P[3]] : [ZION.amber[4], ZION.amber[3]];
    sprinkle(box, stage === 4 ? 6 : 7, v + 12, inCrown, (x, y) => dab(s, x - 1, y, ['.a', 'ab'], { a: C[0], b: C[1] }, tg('leaf', C[1])));
  }
  if (stage === 5) {
    const S = ZION.scarlet;
    petalFall(s, t, [S[3], ZION.amber[4]], 22);
    // a drift of them at its foot
    for (let x = fx - 8; x <= fx + 9; x += 1) if (keep(x) && h2(x, v, 33) < 0.6 && !s.get(x, fy + 1)) s.set(x, fy + 1, [S[2], S[4], ZION.amber[3]][Math.abs(x) % 3], 'ground');
  }
}

/** A ponderosa pine: a straight trunk in orange plates, long-needled boughs in separate tufts, wide cones. */
function ponderosa(s, stage, wilt, v) {
  const P = ZION.pine; const BK = ZION.pineBark; const fx = 40; const fy = 80; const flip = v % 2 ? -1 : 1;
  if (stage <= 1) { conifer(s, stage, wilt, v, { P, BK, soil: ZION.soil, H: [0, 16], W: [0, 11], tier: 6, rag: 1.6 }); return; }
  const H = [0, 0, 27, 40, 51, 62][stage]; const W = [0, 0, 8, 10.5, 13, 15.5][stage]; const top = fy - H;
  s.shadow(fx + 2, fy, W * 0.8 + 2, 2.2 + stage * 0.3, 0.2);
  const tw = [0, 0, 2, 3, 4, 5][stage];
  trunk(s, fx, top + 3, fy, 1, tw, BK, { roots: stage >= 4 ? 1.6 : 0, seed: v });
  // the plates of an old one: dark cracks between slabs of orange bark
  if (stage >= 4) for (let y = top + 16; y <= fy; y += 1) for (let x = fx - 4; x <= fx + 4; x += 1) if (s.kind(x, y) === 'wood' && ((y + (x < fx ? 0 : 3)) % 6 === 0 || (x === fx && y % 6 > 2))) s.set(x, y, BK[x < fx ? 2 : 1], tg('wood', BK[3]));
  // the boughs: tufts from the top down, left and right by turns, each on its own limb
  const n = [0, 0, 4, 6, 7, 9][stage]; const low = [0, 0, 0.7, 0.66, 0.64, 0.62][stage]; const r0 = [0, 0, 3.6, 4.2, 4.8, 5.4][stage];
  const tufts = [];
  for (let k = 0; k < n; k += 1) {
    const q = (k + 0.4) / n; const side = (k % 2 ? 1 : -1) * flip;
    const out = W * (0.25 + 0.55 * Math.sqrt(q)) * (0.85 + h2(k, v, 11) * 0.3);
    tufts.push([fx + side * out * 0.72, top + 7 + q * H * low + wilt * 0.6 * q + (h2(v, k, 12) - 0.5) * 2, r0 * (0.72 + 0.42 * q), side]);
  }
  tufts.forEach(([x, y]) => branch(s, fx, Math.round(y + 4), Math.round(x), Math.round(y + 1), 1, BK));
  const clumps = [[fx, top + 4, r0 * 0.62], [fx - flip, top + 8, r0 * 0.8]];
  tufts.forEach(([x, y, r, side]) => { clumps.push([x + side * r * 0.5, y + 0.6, r * 0.8], [x, y, r]); });
  tufts.filter((_, k) => k % 3 === 1).forEach(([, y, r]) => clumps.push([fx, y - 1, r * 0.8]));
  clumps.sort((a, b) => a[1] - b[1]).forEach((c, i) => leafMass(s, [c], P, { seed: v * 7 + i, squash: 0.66, thin: wilt, wob: 1.6 }));
  // the long needles: a ragged light fringe on every tuft, dark strokes under it
  const [x0, y0, x1, y1] = crownBox(clumps);
  for (let y = y0 - 1; y <= y1 + 1; y += 1) for (let x = x0 - 1; x <= x1 + 1; x += 1) {
    if (s.kind(x, y) !== 'leaf') continue;
    if (!s.get(x, y - 1) && h2(x, y, v + 3) < 0.4) s.set(x, y - 1, P[x < fx ? 5 : 4], tg('leaf', P[3]));
    else if (!s.get(x, y + 1) && h2(x, y, v + 4) < 0.35) s.set(x, y + 1, P[1], tg('leaf', P[3]));
  }
  if (stage >= 4) sprinkle([x0, y0 + 8, x1, y1], stage === 4 ? 9 : 7, v + 31, isKind(s, 'leaf'), (x, y, k) => { if (h2(k, stage, 91) > wilt * 0.22 && s.kind(x + 1, y + 2) === 'leaf') dab(s, x, y, ['ab', 'bc', '.c'], { a: '#c08a56', b: '#8a5836', c: '#5a3428' }, tg('fruit', '#8a5836')); });
  if (stage === 5) [[-9, 1], [7, 2]].forEach(([dx, dy], k) => { if (wilt < 2 || k) dab(s, fx + dx * flip, fy + dy - 1, ['ab', 'bc'], { a: '#c08a56', b: '#8a5836', c: '#5a3428' }, tg('fruit', '#8a5836')); });
}

/** A western redbud: a small many-stemmed tree; blossom on its twigs at 3, a magenta cloud at 4, its heart-shaped leaves and pods at 5 too. */
function redbud(s, stage, wilt, v) {
  const P = ZION.redbud; const BK = ZION.redbudBark; const B = ZION.redbudBloom;
  const t = roundTree(s, stage, wilt, v, {
    P, BK, soil: ZION.soil, tpl: WIDE, ry: 0.82, Rk: 0.9, th: 1, ...ZSTAKE,
    crownP: (st) => (st >= 4 ? B : null), crownKind: (st) => (st >= 4 ? 'floss' : null),
    trunk: (fx, fy, cy, R, tw, flip) => {
      const n = stage >= 3 ? 4 : stage;
      [[0.1, 0.2], [-0.5, 0.1], [0.55, 0.1], [-0.2, 0]].slice(0, n).forEach(([u, dv], i) => branch(s, fx + [0, -1, 1, 0][i], fy, Math.round(fx + u * R * flip), Math.round(cy + R * dv), i || stage < 4 ? Math.max(1, Math.round(tw * 0.35)) : 2, BK));
      if (stage >= 3) for (let x = fx - 2; x <= fx + 2; x += 1) s.set(x, fy, BK[x < fx ? 4 : 2], tg('wood', BK[3]));
    },
  });
  if (!t) return;
  const { box, inCrown, keep, cy } = t;
  if (stage === 3) sprinkle(box, 4, v + 11, inCrown, (x, y, k) => { if (keep(k)) dab(s, x - 1, y - 1, ['.b', 'ab', 'a.'], { a: B[3], b: B[5] }, tg('fl', B[2])); });
  if (stage >= 4) {
    sprinkle(box, stage === 4 ? 8 : 6, v + 12, inCrown, (x, y) => dab(s, x - 1, y, ['g.g', 'GgG', '.g.'], { g: P[4], G: P[3] }, tg('leaf', P[3])));
    sprinkle(box, 4, v + 13, inCrown, (x, y, k) => { if (keep(k) && h2(x, y, 4) < 0.45) s.set(x, y, B[6], tg('fl', B[3])); });
  }
  if (stage === 5) {
    sprinkle(box, 6, v + 24, (x, y) => s.kind(x, y) === 'floss' && !s.get(x, y + 1) && y > cy, (x, y, k) => { if (keep(k)) dab(s, x, y + 1, ['a', 'b', 'b'], { a: '#8a3a4a', b: '#c8706a' }, tg('fruit', '#a84e56')); });
    petalFall(s, t, [B[3], B[5]], 14);
  }
}

/** A Utah juniper: a stout twisted trunk in shreds of grey bark, dense blue-green tufts almost to the ground, frosty berries, a bare silver limb when old. */
const JUNI_TPL = [[-0.1, -0.7, 0.36], [0.36, -0.46, 0.4], [-0.5, -0.3, 0.42], [0, -0.24, 0.46], [0.64, -0.02, 0.38], [-0.66, 0.14, 0.38], [0.2, 0.2, 0.46], [-0.26, 0.28, 0.42]];
function canyonJuniper(s, stage, wilt, v) {
  const P = ZION.juniper; const BK = ZION.juniperBark;
  const t = roundTree(s, stage, wilt, v, {
    P, BK, soil: ZION.soil, tpl: JUNI_TPL, ry: 0.94, Rk: 0.88, th: -5, stake: false,
    sapling: (ss, fx, fy, o) => conifer(ss, 0, o.wilt, v, { P, BK, soil: ZION.soil }),
    trunk: (fx, fy, cy, R, tw, flip) => {
      const ty = Math.round(cy + R * 0.1); const mid = Math.round((fy + ty) / 2);
      branch(s, fx, fy, fx + 2 * flip, mid, Math.max(2, tw), BK); branch(s, fx + 2 * flip, mid, fx - 2 * flip, ty, Math.max(1, tw - 1), BK);
      if (stage >= 3) { branch(s, fx + flip, fy - 1, Math.round(fx + R * 0.6 * flip), ty + 3, 2, BK); branch(s, fx, fy - 2, Math.round(fx - R * 0.5 * flip), ty + 3, 2, BK); }
      if (stage >= 4) for (let x = fx - 3; x <= fx + 3; x += 1) s.set(x, fy, BK[x < fx ? 5 : 2], tg('wood', BK[3]));
    },
  });
  if (!t) return;
  const { fx, flip, R, cy, box, inCrown, keep } = t;
  // scaly sprigs: short upright flecks, light on dark
  const [x0, y0, x1, y1] = box;
  for (let y = y0 - 1; y <= y1; y += 1) for (let x = x0 - 1; x <= x1 + 1; x += 1) {
    if (s.kind(x, y) !== 'leaf') continue;
    if (!s.get(x, y - 1) && h2(x, y, v + 3) < 0.35) s.set(x, y - 1, P[4], tg('leaf', P[3]));
    else if (inCrown(x, y) && h2(x, y, v + 5) < 0.08) dab(s, x, y - 1, ['b', 'a'], { a: P[1], b: P[5] }, tg('leaf', P[3]));
  }
  if (stage >= 3) sprinkle(box, [0, 0, 0, 7, 6, 5][stage], v + 31, inCrown, (x, y, k) => { if (keep(k)) dab(s, x, y, k % 3 ? ['a'] : ['ab', 'b.'], { a: '#c8d8f8', b: '#7a92cc' }, tg('fruit', '#7a92cc')); });
  if (stage === 5 && wilt < 3) {
    // the dead limb, silver against the sky
    const bx = Math.round(fx + R * 0.35 * flip); const by = Math.round(cy - R * 0.6);
    branch(s, bx, by, bx + 5 * flip, by - 9, 2, ['#5a4a4e', '#7a6a6a', '#a09090', '#c4b6b0', '#dcd0c6', '#f2eae0', '#ffffff']);
    s.set(bx + 6 * flip, by - 5, '#c4b6b0', tg('wood', '#a09090')); s.set(bx + 7 * flip, by - 6, '#dcd0c6', tg('wood', '#a09090')); s.set(bx + 5 * flip, by - 4, '#c4b6b0', tg('wood', '#a09090'));
  }
}

/** A Gambel oak: a thicket of thin crooked stems, a broken crown of lobed leaves; tassels at 3, acorns at 4 and 5. */
function gambelOak(s, stage, wilt, v) {
  const P = ZION.oak; const BK = ZION.oakBark;
  const t = roundTree(s, stage, wilt, v, {
    P, BK, soil: ZION.soil, tpl: ROUND, ry: 0.78, Rk: 0.94, th: 0, ...ZSTAKE,
    trunk: (fx, fy, cy, R, tw, flip) => {
      const n = stage >= 4 ? 4 : stage >= 2 ? 3 : 1;
      [[0, 0.1, 0], [0.5, 0.2, 3], [-0.5, 0.15, -3], [0.25, 0, 5]].slice(0, n).forEach(([u, dv, foot], i) => {
        const x = fx + (stage >= 3 ? foot * flip : Math.sign(foot)); const mx = x + (i % 2 ? 1 : -1); const my = Math.round((fy + cy) / 2) + 2; const w = Math.max(1, Math.round(tw * (i ? 0.35 : 0.5)));
        branch(s, x, fy - (i > 2 ? 1 : 0), mx, my, w, BK); branch(s, mx, my, Math.round(fx + u * R * flip), Math.round(cy + R * dv), w, BK);
      });
    },
  });
  if (!t) return;
  const { fx, fy, flip, box, inCrown, keep } = t;
  // lobed leaves catching the light
  sprinkle(box, 5, v + 9, inCrown, (x, y) => dab(s, x - 1, y, ['a.a', '.b.'], { a: P[5], b: P[2] }, tg('leaf', P[3])));
  if (stage === 3) sprinkle(box, 7, v + 21, inCrown, (x, y, k) => { if (keep(k)) dab(s, x, y, ['a', 'b', 'a'], { a: '#e8dc70', b: '#c0a83a' }, tg('fl', '#c0a83a')); });
  const acorn = (x, y, ripe) => dab(s, x, y, ['ab', 'cd', '.d'], ripe ? { a: '#a87a4a', b: '#7a5434', c: '#f0b45a', d: '#c07a30' } : { a: '#8a9a54', b: '#6a7a40', c: '#c8d878', d: '#9ab050' }, tg('fruit', ripe ? '#c07a30' : '#8aa048'));
  if (stage >= 4) sprinkle(box, stage === 4 ? 8 : 6, v + 23, inCrown, (x, y, k) => { if (keep(k)) acorn(x, y, stage === 5 && k % 4 !== 3); });
  if (stage === 5) [[-9, 1], [8, 2], [-4, 3]].forEach(([dx, dy], k) => { if (keep(k + 9)) dab(s, fx + dx * flip, fy + dy - 1, ['ab', 'cd'], { a: '#7a5434', b: '#a87a4a', c: '#c07a30', d: '#f0b45a' }, tg('fruit', '#c07a30')); });
}

/**
 * A hanging garden: a ledge of sandstone, cream on red, hollowed where the water seeps out of it.
 * More grows on it every stage: moss and one fern, then a fringe of maidenhair along the seep,
 * then columbine and scarlet monkeyflower, the drips and the clear pool at its foot.
 */
function hangingGarden(s, stage, wilt, v) {
  const fx = 40; const fy = 80; const flip = v % 2 ? -1 : 1; const R = ZION.rock; const C = ZION.cream; const F = ZION.fern;
  const H = [7, 13, 20, 27, 33, 40][stage]; const W = [6, 9, 12.5, 16, 19, 22][stage];
  s.shadow(fx + 3, fy, W + 3, 2 + stage * 0.35, 0.24);
  // its outline goes in and out ledge by ledge, the tall side toward flip, a flat top
  const ledge = Math.max(3, Math.round(3 + stage * 0.7));
  const half = (y, sd) => { const t = (fy - y) / H; const k = Math.floor((fy - y) / ledge); const tall = (sd === 2) === (flip > 0); return W * (tall ? 1 - 0.34 * Math.max(0, t) ** 2.6 : 0.98 - 0.52 * Math.max(0, t) ** 1.7) + (h2(k, sd, v + 5) - 0.5) * W * 0.17 - ((fy - y) % ledge === ledge - 1 ? 1 : 0) - (y === fy - H ? 2 : 0); };
  const tag = tg('rock', R[3]);
  // the hollow: where it is dark, and how far down its arch comes at x
  const ax = fx - W * 0.1 * flip; const aw = W * 0.76; const ah = H * 0.5; const base = fy - Math.max(1, Math.round(H * 0.06));
  const arch = (x) => { const u = (x + 0.5 - ax) / aw; return Math.abs(u) >= 1 ? Infinity : base - ah * (1 - Math.abs(u) ** 2.6) ** 0.6 + (vnoise(x, 5, 4, v + 12) - 0.5) * stage * 0.6; };
  for (let y = fy - H; y <= fy; y += 1) {
    const hl = half(y, 1); const hr = half(y, 2); const t = (fy - y) / H;
    for (let x = Math.ceil(fx - hl); x <= Math.floor(fx + hr); x += 1) {
      const u = x < fx ? (x - fx) / hl : (x - fx) / hr;
      const bend = Math.round(vnoise(x, 3, 9, v + 2) * 3);
      const crown = t > 0.7 + (vnoise(x, 7, 6, v + 8) - 0.5) * 0.12;
      let i = u < -0.55 ? 5 : u < -0.05 ? 4 : u < 0.5 ? 3 : 2;
      const band = (y + bend) % 5;
      if (band === 0) i -= 1; else if (band === 1 && u < 0.3) i += 1;
      if (y - (fy - H) < 2) i = 6;
      if (h2(x, y, v + 3) < 0.05) i -= 1;
      // long streaks of dark varnish run down the red from the rim
      if (!crown && h2(x, v, 14) < 0.1) i -= 1;
      s.set(x, y, (crown ? C : R)[clamp(i, 1, 6)], tag);
      if (stage >= 1 && y > arch(x) && y <= base) {
        const d = y - arch(x);
        // deep shade under the overhang, then the wet back wall, green with moss where the water runs
        const wet = vnoise(x, 2, 3, v + 17) + d / ah * 0.15;
        s.set(x, y, d < 2 ? '#3a1c2a' : d < 3 + bayer(x, y) * 3 ? '#57283a' : wet > 0.62 && wilt < 3 ? (h2(x, y, v + 18) < 0.4 ? '#4a7a44' : '#35593c') : band === 0 ? '#6a3040' : x < ax ? '#8c4648' : '#783a42', tag);
      }
    }
  }
  if (stage === 0) {
    // a damp crack, some moss and the first fern uncurling
    dab(s, fx - 1, fy - 5, ['a', 'ab', '.b', '.a'], { a: '#57283a', b: '#74343a' }, tag);
    dab(s, fx - 4 * flip - 1, fy - 1, ['aba'], { a: F[4], b: F[3] }, tg('moss', F[3]));
    frond(s, fx + flip, fy - 6, flip > 0 ? -0.7 : -2.4, 5, 2 + wilt, F, { w: 1.2, kind: 'leaf', k: 1 });
    frond(s, fx, fy - 6, flip > 0 ? -2.3 : -0.9, 4, 2 + wilt, F, { w: 1.2, kind: 'leaf', k: 2 });
    return;
  }
  // the pool in the hollow, and where it spills out in front
  if (stage >= 2) for (let y = base - Math.round(stage * 0.6); y <= fy; y += 1) for (let x = Math.ceil(ax - aw * 0.8); x <= ax + aw * 0.8; x += 1) {
    if (!inEll(x, y, ax, fy - 1.2, aw * 0.8, 1 + stage * 0.55)) continue;
    const edge = !inEll(x, y - 1, ax, fy - 1.2, aw * 0.8, 1 + stage * 0.55);
    s.set(x, y, wilt >= 3 ? (edge ? '#9c4a42' : '#b46a52') : edge ? '#7accc0' : h2(x >> 1, y, v + 6) < 0.2 ? '#b4e6da' : x < ax ? '#4cacaa' : '#2f8e98', 'water');
  }
  // moss over the top and along the seep, then the ferns hanging from it
  const mossy = (x, y, k) => s.set(x, y, F[k], tg('moss', F[3]));
  for (let x = Math.ceil(fx - W); x <= fx + W; x += 1) {
    let y = fy - H - 2; while (y < fy && !s.get(x, y)) y += 1;
    if (y < fy - H * 0.55 && vnoise(x, 1, 5, v + 21) > 0.62 - stage * 0.05) { mossy(x, y, x < fx ? 5 : 4); if (h2(x, 2, v) < 0.7) mossy(x, y + 1, 3); if (h2(x, 4, v) < 0.25) mossy(x, y - 1, 5); }
  }
  const seep = []; for (let x = Math.ceil(ax - aw) + 1; x < ax + aw - 1; x += 1) seep.push([x, Math.round(arch(x))]);
  const long = [0, 1.6, 2.6, 4, 5.2, 6.6][stage] * (1 - wilt * 0.12);
  seep.forEach(([x, y]) => {
    if (h2(x, 9, v) > [0, 0.55, 0.75, 0.88, 0.95, 1][stage]) return;
    const n = Math.max(1, Math.round(long * (0.45 + h2(x, 5, v + 1) * 0.75)));
    for (let k = -1; k < n; k += 1) s.set(x + (k > 1 && h2(x, k, v) < 0.3 ? 1 : 0), y + k, F[clamp((k < 0 ? 5 : k < n * 0.4 ? 4 : k === n - 1 ? 5 : 3) - (x > ax + aw * 0.4 ? 1 : 0), 1, 6)], tg('leaf', F[3]));
  });
  // whole fronds arching out over the hollow and off the ledges
  if (stage >= 2) [[0.55, 0.98, -2.2], [0.5, 0.98, -0.7], [-0.45, 0.8, -2.5], [-0.85, 0.06, -2], [0.86, 0.06, -1.1], [-0.4, 0.82, -1], [-0.8, 0.05, -1.2]].slice(0, [0, 0, 2, 4, 5, 7][stage]).forEach(([u, t, a], k) => frond(s, Math.round(fx + u * W * flip), Math.round(fy - H * t), a, 3 + stage * 0.8, 3 + wilt, F, { w: 1.6, kind: 'leaf', k }));
  if (stage < 3) return;
  // flowers: gold columbine up on the ledge, scarlet monkeyflower along the seep and by the pool
  const keep = (k) => h2(k, stage, 93) > wilt * 0.24;
  const COL = { a: '#e8a020', b: '#ffd84a', c: '#fff4b0', r: '#e85a3a' }; const MON = { a: '#a81c30', b: '#e83a38', c: '#ff7a5a', y: '#ffd84a' };
  const cols = [[-0.72, 0.6], [0.2, 0.99], [0.68, 0.96], [-0.3, 0.86], [-0.88, 0.42]].slice(0, stage); const mons = [[-0.86, 0.1], [0.72, 0.12], [-0.28, 0.6], [0.3, 0.56], [-0.6, 0.42], [0.62, 0.36], [0.9, 0.24]].slice(0, stage === 3 ? 3 : stage === 4 ? 5 : 7);
  mons.forEach(([u, t], k) => { if (keep(k)) dab(s, Math.round(fx + u * W * flip) - 1, Math.round(fy - H * t) - 1, ['c.c', 'byb', '.a.'], MON, tg('fl', MON.b)); });
  cols.forEach(([u, t], k) => { const x = Math.round(fx + u * W * flip); const y = Math.round(fy - H * t); if (!keep(k + 9)) return; s.set(x, y, F[3], tg('leaf', F[3])); s.set(x, y - 1, F[4], tg('stem', F[3])); dab(s, x - 1, y - 5, ['r.r', 'aba', 'bcb', '.b.'], COL, tg('fl', COL.a)); });
  // the drips
  if (wilt < 2) seep.forEach(([x, y], i) => { if (i % 4 === 2) for (let k = 0; k < 2; k += 1) { const yy = Math.round(y + long + 2 + h2(x, k, v + 4) * (base - y - long - 3)); if (yy < base - 2 && s.kind(x, yy) === 'rock') s.set(x, yy, k ? '#7accc0' : '#dcfaf4', 'water'); } });
}

TREES['bg-zion'] = {
  // one for each spot (bloomspots.js), the narrow and low ones where a path or the pond is close
  kinds: ['cottonwood', 'maple', 'ponderosa', 'hanging', 'redbud', 'juniper', 'oak', 'maple', 'cottonwood', 'juniper', 'juniper', 'maple', 'ponderosa', 'hanging', 'redbud', 'oak', 'juniper', 'maple', 'cottonwood', 'redbud'],
  leafy: { ponderosa: 'ever', juniper: 'ever', hanging: 'ever', cottonwood: 'gold' },
  draw(s, kind, stage, wilt, v) {
    if (kind === 'cottonwood') return cottonwood(s, stage, wilt, v, { P: ZION.cotton, BK: ZION.cottonBark, soil: ZION.soil, ...ZSTAKE });
    if (kind === 'maple') return canyonMaple(s, stage, wilt, v);
    if (kind === 'ponderosa') return ponderosa(s, stage, wilt, v);
    if (kind === 'redbud') return redbud(s, stage, wilt, v);
    if (kind === 'juniper') return canyonJuniper(s, stage, wilt, v);
    if (kind === 'oak') return gambelOak(s, stage, wilt, v);
    return hangingGarden(s, stage, wilt, v);
  },
};

const ZFL = {
  columbine: [['#d89018', '#ffd040', '#fff2a0', '#f0b428', '#fffbe0'], ['#a82434', '#ffd040', '#fff2a0', '#e8483c', '#ff8a6a'], ['#d89018', '#ffd040', '#fff2a0', '#f0b428', '#fffbe0']],
  datura: ['#b8a4d4', '#e8e0f4', '#ffffff', '#d4e09a', '#f8f4c8'],
  monkey: [['#9c1830', '#e03038', '#ff6a50', '#ffd84a'], ['#c87c10', '#f4b81e', '#ffe45a', '#c83a2a'], ['#9c1830', '#e03038', '#ff6a50', '#ffd84a']],
  star: [['#a02a80', '#d850a8', '#f48ccc', '#ffd4ee'], ['#7e2e9a', '#b458cc', '#dc94ec', '#f6d8fc'], ['#a02a80', '#d850a8', '#f48ccc', '#ffd4ee']],
};

FLOWERS['bg-zion'] = {
  draw(s, kind, stage, wilt, old, v) {
    if (stage === 0) { sprouts(s, v, ZION.stem, ZION.soil, wilt); return; }
    s.shadow(FX, FY + 1, 7, 1.4, 0.2);
    const pale = (c) => (old ? mix(c, '#fff4e4', 0.14 * old) : c);
    const G = ZION.stem;
    /** A mound of leaves rx by ry over the foot, in colours C. */
    const mound = (rx, ry, C, seed) => {
      for (let y = FY - Math.ceil(ry * 2); y <= FY; y += 1) for (let x = FX - 11; x <= FX + 11; x += 1) {
        const dx = (x + 0.5 - FX) / rx; const dy = (y + 0.5 - (FY - ry + 1)) / ry;
        if (dx * dx + dy * dy > 1 + (h2(x, y, seed) - 0.5) * 0.55) continue;
        const l = -(dx * 0.6 + dy * 0.8) + (bayer(x, y) - 0.5) * 0.4;
        s.set(x, y, C[l > 0.45 ? 3 : l > 0 ? 2 : l > -0.5 ? 1 : 0], tg('leaf', C[1]));
      }
    };
    if (kind === 0) {
      // columbine (gold, or red and gold): a mound of small blue-green leaves in threes, thin stems, flowers with long spurs
      const LG = ['#2e6450', '#42805c', '#64a070', '#98c890'];
      mound(stage === 1 ? 5.5 : 6.5, stage === 1 ? 2.8 : 3 - wilt * 0.3, LG, v + 3);
      [[-6, -3], [5, -4], [-1, -6], [2, -3]].slice(0, stage === 1 ? 3 : 4).forEach(([dx, dy]) => dab(s, FX + dx - 1, FY + dy + (wilt ? 1 : 0), ['.a.', 'aba'], { a: LG[3], b: LG[1] }, tg('leaf', LG[1])));
      if (stage === 1) return;
      const P = ZFL.columbine[v].map(pale);
      clump(s, v, stage, wilt, old, 15, ['#5a8a5c', '#88b078'], (x, y, i, lean) => {
        if (stage === 2) { dab(s, x - 1, y, ['g.g', '.b.', '.a.'], { g: P[3], b: P[1], a: P[3] }, tg('fl', P[3])); return; }
        if (wilt >= 2) { dab(s, x - 1, y, ['a.a', 'bab'], { a: P[0], b: P[1] }, tg('fl', P[3])); return; }
        // looking down (or out to the side): spurs swept up, a pale cup, a tuft of gold stamens under it
        if (i % 3 === 2) dab(s, x - 2, y - 3, ['d.a.d', '.aba.', 'dbcbd', '.aba.', 'd...d'], { a: P[2], b: P[4], c: '#f0a020', d: P[3] }, tg('fl', P[3]));
        else dab(s, x - 2 + (lean > 0 ? 1 : 0), y - 2, ['d.d.d', 'dDaDd', 'abcba', '.b.b.', '..y..'], { d: P[3], D: P[0], a: P[1], b: P[2], c: '#ffffff', y: '#f0a020' }, tg('fl', P[3]));
      }, { bow: 1 });
      if (old === 2) { s.set(FX - 6, FY + 1, P[1], 'ground'); s.set(FX + 6, FY, P[2], 'ground'); }
      return;
    }
    if (kind === 1) {
      // sacred datura: a wide sprawl of big soft leaves, great white trumpets tinged with violet, and a prickly seed pod after
      const LG = ZION.sage;
      mound(stage === 1 ? 7 : 9.5, stage === 1 ? 2.8 : 3.8 - wilt * 0.35, [LG[0], LG[1], LG[2], LG[3]], v + 5);
      [[-8, -3], [6, -3], [-3, -6], [3, -5], [-1, -2]].slice(0, stage === 1 ? 3 : 5).forEach(([dx, dy], k) => dab(s, FX + dx - 1, FY + dy + (wilt ? 1 : 0), k % 2 ? ['.ab.', 'abcb', '.cb.'] : ['.ab.', 'acba', '.bc.'], { a: LG[4], b: LG[3], c: LG[1] }, tg('leaf', LG[1])));
      if (stage === 1) return;
      const P = ZFL.datura;
      const at = [[-6, -7], [3, -10], [7, -4]].slice(0, v === 2 ? 2 : 3);
      at.forEach(([dx, dy], i) => {
        const x = FX + dx * (v === 1 ? -1 : 1); const y = FY + dy + Math.min(2, wilt);
        for (let k = y + 1; k < FY - 2; k += 1) s.set(x, k, LG[2], tg('stem', LG[1]));
        if (stage === 2) { dab(s, x - 1, y - 2, ['..w', '.wl', 'gw.', 'g..'], { w: P[1], l: P[0], g: P[3] }, tg('fl', P[0])); return; } // a furled trumpet
        if (old === 2 && i === 1) { dab(s, x - 1, y - 1, ['.a.a', 'abb.', '.bba', 'a.a.'], { a: '#b8c88a', b: '#7e9a5e' }, tg('fruit', '#7e9a5e')); return; }
        if (wilt >= 2) { dab(s, x - 1, y, ['.w.', 'wlw', 'g.w'], { w: P[1], l: P[0], g: P[3] }, tg('fl', P[0])); return; }
        // two open wide to the sky, one from the side
        if (i === 2) dab(s, x - 2, y - 3, ['l..Wl', '.WWWw', '.wWw.', 'gw...', 'g....'], { W: P[2], w: P[1], l: P[0], g: P[3] }, tg('fl', P[0]));
        else dab(s, x - 3, y - 3, ['..lWl..', '.WWWWW.', 'lWwgwWl', '.WWgWw.', '.lWWWl.', '...l...'], { W: pale(P[2]), w: P[1], l: P[0], g: P[3] }, tg('fl', P[0]));
      });
      return;
    }
    if (kind === 2) {
      // monkeyflower (scarlet, or the yellow one of the same seeps): leafy stems, flowers with a two-lipped face
      const LG = ['#22603c', '#348048', '#56a452', '#90cc64'];
      tuft(s, 6, LG, { h: stage === 1 ? 4 : 3, seed: v + 7 });
      const stems = [...CLUMPS[v], [v === 2 ? -6 : 6, 0.55, v === 2 ? -1 : 1]];
      const P = ZFL.monkey[v].map(pale);
      stems.forEach(([dx, hf, lean], i) => {
        const h = Math.round((stage === 1 ? 7 : 12) * hf - wilt);
        const tx = FX + dx + lean * (wilt || 0); const ty = FY - h + (wilt >> 1);
        const pts = stem(s, FX + dx, FY, tx, ty, lean * 0.5, [G[0], G[1]]);
        for (let k = stage === 1 ? 1 : 3; k < h - 1; k += 3) { const [x, y] = pts[Math.max(0, pts.length - 1 - Math.round(k * (pts.length / h)))]; for (const d of [-1, 1]) { s.set(x + d, y, LG[2], tg('leaf', LG[1])); s.set(x + d * 2, y - 1 + (wilt ? 1 : 0), LG[3], tg('leaf', LG[1])); } }
        if (stage === 1) return;
        if (stage === 2) { dab(s, tx, ty - 1, ['b', 'a', 'g'], { a: P[0], b: P[1], g: LG[2] }, tg('fl', P[1])); return; }
        if (wilt >= 2) { dab(s, tx - 1, ty - 1, ['ab.', '.ab'], { a: P[0], b: P[1] }, tg('fl', P[1])); return; }
        dab(s, tx - 2, ty - 3, i % 2 ? ['.c.c.', 'cbbbc', '.aya.', 'cbybb', '.b.a.'] : ['.cb..', 'cbbbc', 'bayab', '.bybc', '.a.b.'], { a: P[0], b: P[1], c: P[2], y: P[3] }, tg('fl', P[1]));
        if (i === 0) { const [x, y] = pts[Math.floor(pts.length * 0.45)]; dab(s, x - 3, y - 1, ['cb', 'ya'], { a: P[0], b: P[1], c: P[2], y: P[3] }, tg('fl', P[1])); }
      });
      if (old === 2) { s.set(FX - 7, FY + 1, P[2], 'ground'); s.set(FX + 5, FY, P[1], 'ground'); }
      return;
    }
    // the Zion shooting star: smooth leaves flat on the ground, bare stalks, flowers like darts with their petals blown back
    const LG = ['#2c6a44', '#418650', '#66a85c', '#a0d078'];
    for (const [ox, w] of [[-4, 3.6], [4, 3.6], [0, 2.8]]) for (let y = FY - 4; y <= FY; y += 1) for (let x = FX - 9; x <= FX + 9; x += 1) if (inEll(x, y, FX + ox, FY - 1.4 + (ox ? 0 : -0.8), w, 1.9)) s.set(x, y, Math.abs(y - (FY - 2)) < 0.6 ? LG[3] : x < FX + ox ? LG[2] : LG[1], tg('leaf', LG[1]));
    if (stage === 1) return;
    const P = ZFL.star[v].map(pale);
    CLUMPS[v === 1 ? 0 : v].slice(0, 3).forEach(([dx, hf, lean], n) => {
      const h = Math.round(16 * hf - wilt); const x0 = FX + Math.round(dx * 0.7); const tx = x0 + lean * (1 + wilt); const ty = FY - h;
      stem(s, x0, FY - 1, tx, ty, lean * 0.6, ['#8a5a50', '#a87860']);
      const heads = n === 2 || v === 2 ? [[-3, 1], [3, 1], [0, -1]] : [[-2, 0], [2, 1]];
      heads.forEach(([hx, hy], k) => {
        const x = tx + hx; const y = ty + hy + (wilt >= 2 ? 1 : 0);
        s.set(tx + Math.sign(hx), ty - 1 + (hx ? 0 : 0), '#a87860', tg('stem', '#8a5a50'));
        if (stage === 2) { dab(s, x, y, ['b', 'c'], { b: P[1], c: P[2] }, tg('fl', P[1])); return; }
        if (wilt >= 2 && k % 2) return;
        dab(s, x - 1, y - 2, ['c.c', 'bcb', 'wyw', '.k.'], { b: P[1], c: P[2], w: P[3], y: '#ffd84a', k: '#4a1e3a' }, tg('fl', P[1]));
      });
    });
  },
};

const SWALLOWTAIL = [
  ['kY...Yk', 'YkY.YkY', 'YYkBkYY', '.kYBYk.', '..kBk..', '..k.k..'],
  ['.......', '..Y.Y..', '..YkY..', '..kBk..', '..YBY..', '..k.k..'],
];
const CANYONFROG = [
  ['..ee.ee..', '.eKgsKe..', '.ggsgggs.', 'gsggggsgg', 'gwwwwwwgg', 'ff.f.f.ff'],
  ['..ee.ee..', '.eKgsKe..', '.ggsgggs.', 'gsWWWWsgg', 'gWWWWWWgg', 'ffWWWW.ff'],
];
const TARANTULA = [
  ['.l...l....l...l.', 'l.l.l.l..l.l.l.l', 'l..ll..ll...ll.l', '..bbbb.lhhll....', '.bBBbbbhHHhjj...', '.bbbbbbhhhhjj...', '.lbbbb.lhhl.ll..', 'l..l..l...l..l.l', 'l...l.l...l...l.'],
  ['..l..l.....l..l.', '.l.ll.l...l.ll.l', '.l..l..l.l..l..l', '..bbbbl.hhll....', '.bBBbbbhHHhjj...', '.bbbbbbhhhhjj...', '..bbbbllhhlll...', '.l..l...l..l..l.', 'l..l...l...l.l..'],
];
const RINGTAIL = [
  ['...............e..e.', '.wkkwwkkw......ehhe.', 'kwkkwwkkwwf...hhKWKn', 'kw......wffffffhhwhn', '.........ffffffhww..', '........ffffffff....', '........ff....ff....', '........d.....d.....'],
  ['..wkkww........e..e.', '.kw..wkkw......ehhe.', 'kw.....kkwf...hhKWKn', '........wffffffhhwhn', '.........ffffffhww..', '........ffffffff....', '.......ff......ff...', '.......d........d...'],
];
const SPOTTEDOWL = [
  ['bB.............Bb', 'bsbB..hhhhh..BbsB', '.bbsbhshhhshbsbb.', '..bsbhfKfKfhbsb..', '...bbhffyffhbb...', '....bbswswsbb....', '......wswsw......', '......bsbsb......', '.......ttt.......'],
  ['......hhhhh......', '.....hshhhsh.....', '...bbhfKfKfhbb...', '..bsbhffyffhbsb..', '.bsb.bswswsb.bsb.', '.bb...wswsw...bb.', 'Bs....bsbsb....sB', 'B......ttt......B'],
];

CRITTERS['bg-zion'] = [
  { id: 'swallowtail', frames: 2, size: [9, 8], moves: 'fly', level: 1, variants: 2 },
  { id: 'hummingbird', frames: 2, size: [10, 6], moves: 'fly', level: 2, variants: 2 },
  { id: 'canyonfrog', frames: 2, size: [11, 8], moves: 'sit', level: 2, variants: 2 },
  { id: 'tarantula', frames: 2, size: [16, 9], moves: 'walk', level: 3 },
  { id: 'ringtail', frames: 2, size: [22, 10], moves: 'walk', level: 3 },
  { id: 'spottedowl', frames: 2, size: [19, 11], moves: 'fly', level: 4 },
];
CRITTERS_ART['bg-zion'] = {
  // a western tiger swallowtail, or a mourning cloak (plum wings edged in cream)
  swallowtail: (f, v) => critterOf('bg-zion', SWALLOWTAIL[f], v ? { Y: ['#6a2c48', 'fur'], k: ['#f8e8b0', 'fur'], B: ['#2a1a26', 'fur'] } : { Y: ['#ffd83a', 'fur'], k: ['#3a2430', 'fur'], B: ['#2a1a26', 'fur'] }),
  // a broad-tailed hummingbird (rose throat) or a black-chinned one (violet)
  hummingbird: (f, v) => critterOf('bg-zion', HUMMER[f], { g: [v ? '#4a9a6a' : '#3ab07a', 'fur'], h: [v ? '#2e4a4a' : '#5ad08a', 'fur'], r: [v ? '#9a4ae0' : '#f03a78', 'fur'], w: ['#e4f8f4', 'fx'], t: ['#2a6a5a', 'fur'], b: ['#2a1a26', 'fur'] }),
  // a canyon tree frog, the very colour of its rock (grey or rosy), its throat filling to call
  canyonfrog: (f, v) => critterOf('bg-zion', CANYONFROG[f], v ? { e: '#d8a890', g: '#c89078', s: '#8a5448', w: '#f4dcc4', W: '#fcecd4', f: '#f0b03a' } : { e: '#bcae9c', g: '#a89a88', s: '#6a5e56', w: '#ece2d0', W: '#fcf2dc', f: '#f0b03a' }, { feet: true, shadow: [5, 1.1] }),
  // a desert tarantula out for his autumn walk
  tarantula: (f) => critterOf('bg-zion', TARANTULA[f], { b: '#5e3a30', B: '#8a5a44', h: '#7a5240', H: '#b08468', l: ['#4a2c2a', 'fx'], j: ['#b08468', 'fx'] }, { feet: true, ay: 8, shadow: [7, 1.4] }),
  // a ringtail: huge eyes ringed in white, a banded tail as long as the rest of him
  ringtail: (f) => critterOf('bg-zion', RINGTAIL[f], { f: '#c09a70', h: '#cca880', e: '#e8b8a0', w: '#fcf4e4', W: '#fcf4e4', k: '#3a2830', n: '#4a2c30', d: '#8a6a50' }, { feet: true, shadow: [6, 1.3] }),
  spottedowl: (f) => critterOf('bg-zion', SPOTTEDOWL[f], { b: ['#7a5240', 'fur'], B: ['#543428', 'fur'], s: ['#e8d4b0', 'fur'], h: ['#6a4436', 'fur'], f: ['#d8b890', 'fur'], y: ['#f0c040', 'fur'], w: ['#a87c5c', 'fur'], t: ['#5e3c2e', 'fur'] }),
};

// ---------- The Florida Keys ----------
// Trees of the warm islands: royal poincianas (a wide umbrella of scarlet, petals all over the
// ground), coconut palms bent by old hurricanes, thatch palms with leaves like fans, sea grapes
// (big round leaves, grapes that ripen a few at a time), gumbo-limbos (red bark that peels, so
// people call them tourist trees), lignum vitaes (blue flowers, then golden fruit with red seeds)
// and bougainvilleas in long sprays. Hibiscus, blanket flowers, white spider lilies and birds of
// paradise. A zebra longwing, an anole showing off its throat fan, a ruby-throated hummingbird, a
// white ibis, a hermit crab, a marsh rabbit and a frigatebird high up.

const KEYS = {
  poin: ['#1a463e', '#266244', '#38804a', '#549e50', '#7cbc5c', '#a8d86e', '#d8f098'],
  poinBark: ['#3a2a3c', '#544250', '#746064', '#94807a', '#b29e92', '#cebcac', '#e8dac8'],
  scarlet: ['#84182e', '#ac2634', '#d43a34', '#f05434', '#ff7a42', '#ffa65e', '#ffd694'],
  palm: ['#103a3c', '#184f48', '#24704e', '#3f9456', '#74bc5e', '#b4dc70', '#e8f6a0'],
  trunk: ['#40324a', '#64505c', '#8a7270', '#ae9484', '#ceb49c', '#e8d4b8'],
  thatch: ['#1c4a48', '#2a6654', '#40845e', '#5ea268', '#86be78', '#b4d88e', '#e0f0b4'],
  grape: ['#1a423e', '#26604a', '#3a7e52', '#54985a', '#7ab466', '#a6ce78', '#d6e89e'],
  grapeBark: ['#3a2834', '#5a4248', '#7e6260', '#a08274', '#c0a28c', '#dac2a6', '#eedcc2'],
  gumbo: ['#1c4a3a', '#2a6840', '#428646', '#62a44e', '#88c05c', '#b2d870', '#dcf09c'],
  gumboBark: ['#4a1c2c', '#702c32', '#983e36', '#be563e', '#dc7a4e', '#f0a26e', '#fccc9a'],
  lignum: ['#123836', '#1c5040', '#286a48', '#3c8650', '#5ca25a', '#86be68', '#b8da88'],
  lignumBark: ['#3a3440', '#565058', '#78706e', '#9a9084', '#bab09c', '#d6ccb4', '#ece4cc'],
  vine: ['#1a4438', '#265e40', '#387c48', '#529850', '#76b45c', '#a0ce6c', '#d0e896'],
  soil: ['#7a5a5e', '#a07e72', '#c8a68a', '#ecdcc2'], // crushed coral in the turned earth
  gloss: ['#123a34', '#1c5440', '#2a7048', '#408c4e', '#62a858', '#8ec468', '#c2e08c'],
};
const KSTAKE = { stake: ['#8a7270', '#b4927c', '#f0e0c4'], tie: '#ff7a6a' };
const keysSapling = (BK, P) => (s, fx, fy, o) => sapling(s, fx, fy, { ...o, BK, P, soil: KEYS.soil, ...KSTAKE });

/** A royal poinciana: a flat umbrella far wider than it is tall, on long spreading limbs; some scarlet at 3, all scarlet at 4 and 5. */
const UMBRELLA = [[-0.34, -0.42, 0.34], [0.3, -0.46, 0.36], [0, -0.5, 0.36], [-0.74, -0.06, 0.27], [0.76, -0.08, 0.26], [-0.44, 0, 0.34], [0.46, 0, 0.34], [0, -0.06, 0.38], [-0.2, 0.2, 0.26], [0.24, 0.2, 0.26]];
function poinciana(s, stage, wilt, v) {
  const P = KEYS.poin; const BK = KEYS.poinBark; const R0 = KEYS.scarlet;
  const t = roundTree(s, stage, wilt, v, {
    P, BK, soil: KEYS.soil, sapling: keysSapling(BK, P), tpl: UMBRELLA, ry: 0.62, Rk: 1.18, th: 6, ...KSTAKE,
    crownP: (st) => (st >= 4 ? R0 : null), crownKind: (st) => (st >= 4 ? 'floss' : null),
    trunk: (fx, fy, cy, R, tw, flip) => {
      const fork = Math.round(fy - (fy - cy) * 0.36);
      trunk(s, fx, fork, fy, Math.max(1, tw - 1), tw, BK, { roots: stage >= 4 ? stage - 1.6 : 0, seed: v });
      if (stage < 3) { branch(s, fx, fork, fx, Math.round(cy), Math.max(1, tw - 1), BK); return; }
      // long limbs rising out to the edges of the umbrella
      [[-0.72, 0.18, 1], [0.7, 0.14, 1], [-0.3, -0.1, 0], [0.34, -0.12, 0]].forEach(([u, dv, w]) => branch(s, fx, fork + 1, Math.round(fx + u * R * flip), Math.round(cy + dv * R), Math.max(1, tw - 3 + w), BK));
    },
  });
  if (!t) return;
  const { fx, cy, R, box, inCrown, keep, flip } = t;
  // ferny leaves: a fringe hanging under the umbrella's rim
  const [x0, y0, x1, y1] = box; const kind = stage >= 4 ? 'floss' : 'leaf';
  for (let x = x0; x <= x1; x += 1) for (let y = y1; y > y0; y -= 1) if (s.kind(x, y) === kind) { const h = h2(x, stage, v + 5); if (h < 0.5 && !s.get(x, y + 1)) { s.set(x, y + 1, P[h < 0.25 ? 2 : 3], tg('leaf', P[3])); if (h < 0.18) s.set(x, y + 2, P[2], tg('leaf', P[3])); } break; }
  if (stage === 3) sprinkle(box, 4, v + 11, inCrown, (x, y, k) => { if (keep(k) && y < cy + R * 0.1) dab(s, x - 1, y, ['ab', 'ca'], { a: R0[3], b: R0[5], c: R0[2] }, tg('fl', R0[3])); });
  if (stage >= 4) {
    // sprays of ferny green through the red, and pale gold streaks in the flowers
    sprinkle(box, stage === 4 ? 6 : 8, v + 12, inCrown, (x, y) => dab(s, x - 1, y, ['.gG', 'gG.'], { g: P[2], G: P[4] }, tg('leaf', P[3])));
    sprinkle(box, 4, v + 13, inCrown, (x, y, k) => { if (keep(k) && h2(x, y, 4) < 0.35) s.set(x, y, '#ffe6a8', tg('fl', R0[4])); });
  }
  if (stage === 5) {
    // last year's long dark pods, and the ground red with petals
    [[-15, 0], [6, 1], [17, -1]].forEach(([dx, dy], k) => { const x = fx + dx * flip; let y = Math.round(cy + dy); while (s.get(x, y) && y < cy + 14) y += 1; if (keep(k + 2)) dab(s, x, y, ['a.', 'ab', 'ab', '.b'], { a: '#7a4a3a', b: '#4e2c30' }, tg('fruit', '#5a3434')); });
    petalFall(s, t, [R0[3], R0[4]], 30);
  }
}

/** A coconut palm an old hurricane leaned over: its trunk runs out sideways, then turns up to the light. Golden coconuts from 3. */
const GOLDNUT = { c: '#e0a030', C: '#ffe07a', d: '#9a5e28' };
const GREENNUT = { c: '#7aa83a', C: '#cce878', d: '#4a7030' };
const KPALM_BACK = [[-2.7, 14, 4], [-0.45, 14, 4], [-2.05, 13, 1], [-1.1, 13, 1]];
const KPALM_FRONT = [[3.0, 17, 10], [0.14, 17, 10], [2.55, 14, 11], [0.6, 14, 11], [-1.6, 9, 3], [1.9, 9, 7]];
function coconut(s, stage, wilt, v) {
  const fy = 80; const dir = v % 2 ? -1 : 1; const P = KEYS.palm; const TR = KEYS.trunk;
  if (stage === 0) {
    const fx = 40;
    s.shadow(fx + 1, fy + 1, 5, 1.3, 0.2);
    // a coconut half in the sand, its first leaf still in one piece
    dab(s, fx - 3, fy - 4, ['.cCc.', 'cCccd', 'ccccd', '.ddd.'], GOLDNUT, tg('wood', GOLDNUT.c));
    for (let y = fy - 8; y < fy - 3; y += 1) s.set(fx, y, P[4], tg('frond', P[2]));
    dab(s, fx - 4, fy - 12 + (wilt > 1 ? 2 : 0), ['aa......', '.abb..aa', '..abbab.', '...bbb..'], { a: P[5], b: P[3] }, tg('frond', P[2]));
    return;
  }
  const H = [0, 6, 11, 18, 25, 32][stage]; const B = [0, 2, 4, 7, 10, 12][stage] * (v === 2 ? 0.6 : 1);
  const fx = 40 - Math.round(dir * B * 0.4); const tw = [0, 1.3, 1.6, 1.9, 2.2, 2.5][stage];
  s.shadow(fx + dir * B * 0.7 + 2, fy, 7 + stage * 2.2, 2 + stage * 0.3, 0.22);
  // the trunk, as a run of rounds along its bend
  const at = (t) => [fx + dir * B * (1 - (1 - t) ** 2.4), fy - H * (t ** 1.25)];
  const n = H * 3;
  for (let i = 0; i <= n; i += 1) {
    const t = i / n; const [cx, cy] = at(t); const r = tw - t * 0.6 + (t < 0.1 ? (0.1 - t) * 9 : 0);
    const ring = Math.floor(t * H * 1.1) % 3 === 0;
    for (let y = Math.floor(cy - r); y <= cy + r; y += 1) for (let x = Math.floor(cx - r); x <= cx + r; x += 1) {
      const dx = (x + 0.5 - cx) / r; const dy = (y + 0.5 - cy) / r;
      if (dx * dx + dy * dy > 1.1 || y > fy) continue;
      const l = -(dx * 0.9 + dy * 0.35 * (t < 0.4 ? 1.6 : 0.4));
      s.set(x, y, TR[clamp((l > 0.4 ? 5 : l > -0.15 ? 4 : l > -0.6 ? 3 : 2) - (ring ? 2 : 0), 1, 5)], tg('wood', TR[2]));
    }
  }
  const [cx, cy] = at(1); const k = [0, 0.4, 0.58, 0.74, 0.9, 1.04][stage]; const w = 2.7 * Math.min(1, 0.45 + k * 0.6);
  const j = (q) => (h2(q, v, 43) - 0.5) * 0.22;
  KPALM_BACK.forEach(([a, len, dr], q) => frond(s, cx, cy, a + j(q), len * k, (dr + wilt * 3) * k, P, { back: true, k: q, w }));
  KPALM_FRONT.forEach(([a, len, dr], q) => frond(s, cx, cy, a + j(q + 4), len * k, (dr + wilt * 3.5) * k, P, { k: q + 4, w }));
  if (stage >= 3) {
    // a bunch of coconuts, green ones first, then gold
    [[-3, 2], [3, 3], [0, 5], [-4, 6], [3, 7], [-1, 1]].slice(0, stage === 3 ? 2 : stage === 4 ? 4 : 6).forEach(([dx, dy], q) => {
      if (h2(q, wilt, 5) <= wilt * 0.22) return;
      const N = stage === 3 || q % 4 === 1 ? GREENNUT : GOLDNUT;
      dab(s, Math.round(cx + dx - 1), Math.round(cy + dy - 1), ['.c.', 'cCc', 'ccd', '.d.'], N, tg('fruit', N.c));
    });
  }
  if (stage === 5) [[-9, 1], [11, 0]].forEach(([dx, dy], q) => { if (h2(q, wilt, 3) > wilt * 0.25) dab(s, 40 + dx * dir, fy + dy - 2, ['cc.', 'Ccd', '.dd'], GOLDNUT, tg('wood', GOLDNUT.d)); });
}

/** A palm leaf like a fan: blades all round from one point, folded, their tips free. */
function fanLeaf(s, cx, cy, r, a, P, o = {}) {
  const tag = tg('frond', P[3]);
  for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y += 1) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x += 1) {
    const dx = x + 0.5 - cx; const dy = (y + 0.5 - cy) * 1.12; const d = Math.hypot(dx, dy); let da = Math.atan2(dy, dx) - a;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    if (d > r || Math.abs(da) > 1.75) continue;
    const u = (da + 1.75) / 0.5; const b = Math.floor(u); const f = u - b;
    if (d > r * 0.74 && (f < 0.26 || f > 0.8)) { if (d < r * 0.92) s.set(x, y, P[1], tag); continue; } // the free tips, dark between
    let i = f < 0.3 ? 3 : 4; // the fold in each blade
    if (dy < -r * 0.3) i += 1; else if (dy > r * 0.45) i -= 1;
    if (d > r - 1.1) i = Math.min(6, i + 1);
    if (d < 1.6) i = 5;
    if (o.back) i -= 2;
    if (o.shade) i -= 1;
    s.set(x, y, P[clamp(i, 1, 6)], tag);
  }
}
/** A Florida thatch palm: a slim grey trunk under a round head of fans; strings of white berries at 4 and 5. */
function thatchPalm(s, stage, wilt, v) {
  const fx = 40; const fy = 80; const P = KEYS.thatch; const TR = KEYS.trunk; const flip = v % 2 ? -1 : 1;
  if (stage === 0) {
    for (let y = fy - 1; y <= fy + 1; y += 1) for (let x = fx - 5; x <= fx + 5; x += 1) if (inEll(x, y, fx + 0.5, fy + 0.5, 5.2, 1.6)) s.set(x, y, KEYS.soil[Math.abs(x - fx) > 3 || y > fy ? 1 : 2], 'ground');
    for (const [dx, dy] of [[-3, -6], [3, -7]]) line(fx, fy, fx + dx, fy + dy, (x, y) => s.set(x, y, P[3], tg('stem', P[2])));
    fanLeaf(s, fx - 3, fy - 6 + wilt * 0.6, 3.4, -2.3, P); fanLeaf(s, fx + 3, fy - 7 + wilt * 0.6, 3.6, -0.9, P);
    s.shadow(fx + 1, fy + 1, 4, 1.2, 0.16);
    return;
  }
  const H = [0, 4, 9, 15, 21, 28][stage]; const r = [0, 4.4, 5.6, 6.8, 7.8, 8.8][stage]; const lean = [2, -2, 3, -3][v] * (stage / 5);
  s.shadow(fx + 2, fy, 5 + stage * 2, 2 + stage * 0.3, 0.22);
  const grow = (x0, y0, h, ln, tw, rr, seed) => {
    const [cx, cy] = palmTrunk(s, x0, y0, h, ln, tw, TR, seed);
    // fans on their stalks: the back ones, the low ones, then the front ones
    const reach = rr * 0.86;
    const fans = [[-2.3, 0.95, 1], [-0.8, 0.95, 1], [2.75, 1.15, 0], [0.4, 1.15, 0], [-1.57, 1.15, 0], [-2.75, 0.95, 0], [-0.4, 0.95, 0]].slice(0, stage === 1 ? 5 : 7);
    fans.forEach(([a, d, back], q) => {
      const aa = a + (h2(q, seed, 9) - 0.5) * 0.3; const x = cx + Math.cos(aa) * reach * d; const y = cy + Math.sin(aa) * reach * d * 0.86 + wilt * (Math.sin(aa) > -0.5 ? 1.4 : 0.7);
      line(Math.round(cx), cy, Math.round(x), Math.round(y), (xx, yy) => s.set(xx, yy, P[back ? 2 : 5], tg('frond', P[3])));
      fanLeaf(s, x, y, rr * (0.8 + h2(seed, q, 8) * 0.16) * (1 - wilt * 0.05), aa + (wilt ? Math.sign(Math.cos(aa)) * wilt * 0.12 : 0), P, { back, shade: Math.sin(aa) > 0 });
    });
    return [cx, cy];
  };
  if (stage === 5) grow(fx + 11 * flip, fy - 1, 9, 3 * flip, 1.3, 5, v + 3); // a young one beside it
  const [cx, cy] = grow(fx, fy, H, lean, [0, 1.2, 1.4, 1.6, 1.8, 2.1][stage], r, v);
  if (stage >= 4) [[2 * flip, 4], [6 * flip, 7]].forEach(([dx, dy], q) => {
    if (h2(q, stage, 91) <= wilt * 0.25) return;
    const x = Math.round(cx + dx); const y = Math.round(cy + dy);
    dab(s, x - 1, y, stage === 4 ? ['.g.', 'g.g', '.g.', 'g..', '.g.'] : ['.w.', 'wWw', 'wsw', '.wW', '.w.', 'w..'], { g: '#d8e8a0', w: '#f4f0e4', W: '#ffffff', s: '#c8c4d0' }, tg('fruit', '#c0b8b0'));
  });
}

/** A sea grape: leaves as big and round as plates, red veined, on crooked pale stems; strings of grapes, green at 4, ripening purple a few at a time at 5. */
const ROUNDLEAF = [['.ab.', 'abrc', 'brcc', '.cd.'], ['.abb.', 'abbrc', 'bbrcc', 'brccd', '.cdd.']];
function seaGrape(s, stage, wilt, v) {
  const P = KEYS.grape; const BK = KEYS.grapeBark;
  const t = roundTree(s, stage, wilt, v, {
    P, BK, soil: KEYS.soil, sapling: keysSapling(BK, P), tpl: WIDE, ry: 0.78, Rk: 1, th: -1, ...KSTAKE,
    trunk: (fx, fy, cy, R, tw, flip) => {
      const ty = Math.round(cy + R * 0.25);
      branch(s, fx, fy, fx + 2 * flip, ty, Math.max(1, tw), BK);
      if (stage >= 2) branch(s, fx - flip, fy, Math.round(fx - R * 0.5 * flip), ty, Math.max(1, tw - 2), BK);
      if (stage >= 3) { branch(s, fx + flip, fy - 1, Math.round(fx + R * 0.55 * flip), ty, Math.max(1, tw - 2), BK); for (let x = fx - 2; x <= fx + 2; x += 1) s.set(x, fy, BK[x < fx ? 4 : 2], tg('wood', BK[3])); }
    },
  });
  if (!t) return;
  const { fx, fy, flip, cy, R, box, clumps, keep } = t;
  // one leaf over another, each a round plate with a red vein: lighter up on the lit side, a young bronze one here and there
  const step = stage <= 2 ? 3 : 4;
  sprinkle([box[0] - 1, box[1] - 1, box[2] + 1, box[3] + 1], step, v + 61, (x, y) => clumps.some(([cx, yy, r]) => Math.hypot(x - cx, (y - yy) / 0.78) < r * 1.02), (x, y, k) => {
    if (wilt && h2(k, v, 63) < wilt * 0.1) return;
    const l = -(((x - fx) / R) * 0.5 + ((y - cy) / (R * 0.78)) * 0.75) + (h2(k, 5, v) - 0.5) * 0.5;
    const i = l > 0.45 ? 5 : l > -0.1 ? 4 : l > -0.5 ? 3 : 2;
    const young = stage >= 2 && h2(k, v, 64) < 0.08;
    const C = young ? { a: '#ffc08a', b: '#e88a5a', c: '#c0643e', d: '#8e4438', r: '#ffdca8' } : { a: P[Math.min(6, i + 1)], b: P[i], c: P[i - 1], d: P[i - 2], r: l > -0.1 ? '#d8746a' : '#9a5450' };
    const rows = ROUNDLEAF[stage >= 3 ? (k % 3 ? 1 : 0) : 0];
    dab(s, x - 2, y - 2, rows, C, tg('leaf', young ? '#b0603c' : P[2]));
  });
  if (stage >= 4) {
    // strings of grapes hanging out of the leaves
    const G = [['#7aa84a', '#c0e084', '#4e7a3a'], ['#8a3a7a', '#d68ac0', '#5a2458'], ['#b8506a', '#f49aa0', '#7e3050']];
    [[-0.72, 0.24], [-0.3, 0.42], [0.12, 0.3], [0.52, 0.44], [0.84, 0.14], [-0.1, -0.2], [0.46, -0.22]].slice(0, stage === 4 ? 4 : 7).forEach(([u, w], q) => {
      if (!keep(q + 3)) return;
      const x = Math.round(fx + u * R * flip); const y = Math.round(cy + w * R);
      const c = (n) => (stage === 4 ? G[0] : G[h2(n, q, 65) < 0.24 ? 0 : h2(n, q, 66) < 0.3 ? 2 : 1]);
      [[0, 0], [2, 1], [0, 2], [2, 3], [1, 5]].forEach(([dx, dy], n) => { const C = c(n); dab(s, x + dx - 1, y + dy, ['Aa', 'ab'], { a: C[0], A: C[1], b: C[2] }, tg('fruit', C[2])); });
    });
  }
  if (stage === 5) [[-10, 1], [8, 2], [12, 0]].forEach(([dx, dy], k) => { if (keep(k + 9)) dab(s, fx + dx * flip, fy + dy, ['A', 'a'], { a: '#8a3a7a', A: '#d68ac0' }, tg('fruit', '#5a2458')); });
}

/** A gumbo-limbo: a fat copper-red trunk and limbs that show through an open crown, the bark peeling in papery curls; little red fruits at 5. */
const OPEN = [[-0.1, -0.68, 0.36], [0.42, -0.5, 0.36], [-0.56, -0.4, 0.36], [0.74, -0.04, 0.3], [-0.78, 0.06, 0.28], [0.1, -0.28, 0.36], [-0.32, 0, 0.32], [0.4, 0.14, 0.3]];
function gumboLimbo(s, stage, wilt, v) {
  const P = KEYS.gumbo; const BK = KEYS.gumboBark;
  const limbs = (fx, fy, cy, R, tw, flip) => {
    const fork = Math.round(fy - (fy - cy) * 0.45);
    trunk(s, fx, fork, fy, tw, tw + 1.5, BK, { roots: stage >= 4 ? stage - 2 : 0, seed: v });
    if (stage < 3) { branch(s, fx, fork, fx, Math.round(cy), tw, BK); return; }
    [[-0.62, -0.1, 1], [0.6, -0.2, 1], [0.04, -0.5, 2]].forEach(([u, dv, w]) => branch(s, fx, fork + 1, Math.round(fx + u * R * flip), Math.round(cy + dv * R), Math.max(2, tw - 3 + w), BK));
  };
  const t = roundTree(s, stage, wilt, v, { P, BK, soil: KEYS.soil, sapling: keysSapling(BK, P), tpl: OPEN, ry: 0.86, Rk: 1.04, th: 5, ...KSTAKE, trunk: limbs });
  if (!t) return;
  const { fx, fy, flip, cy, R, box, inCrown, keep } = t;
  if (stage >= 3) {
    // the limbs again, over the leaves behind them, and leaves over the limbs
    const put = s.set.bind(s); const hold = new Set();
    s.set = (x, y, c, tag) => { if (s.kind(x, y) === 'leaf' && h2(x >> 1, y >> 1, v + 71) < 0.5) return; hold.add(`${x},${y}`); put(x, y, c, tag); };
    [[-0.62, -0.1, 0], [0.6, -0.2, 0], [0.04, -0.5, 1]].forEach(([u, dv, w]) => branch(s, fx, Math.round(cy + R * 0.3), Math.round(fx + u * R * flip), Math.round(cy + dv * R), Math.max(1, stage - 3 + w), BK));
    delete s.set;
  }
  // papery curls of bark, lifting off, and the smooth green skin where one has dropped
  if (stage >= 2) for (let y = Math.round(cy + R * 0.55); y < fy - 1; y += 1) for (let x = fx - 7; x <= fx + 7; x += 1) {
    if (s.kind(x, y) !== 'wood') continue; const h = h2(x, y, v + 72);
    if (h < 0.09) { s.set(x, y, '#ffe4bc', tg('wood', BK[3])); if (s.kind(x + 1, y + 1) === 'wood') s.set(x + 1, y + 1, BK[1], tg('wood', BK[3])); } else if (h > 0.93 && stage >= 3) { s.set(x, y, '#a8a860', tg('wood', BK[3])); if (s.kind(x, y + 1) === 'wood') s.set(x, y + 1, '#7e9052', tg('wood', BK[3])); }
  }
  if (stage === 4) sprinkle(box, 6, v + 21, inCrown, (x, y, k) => { if (keep(k)) dab(s, x, y, ['a', 'b'], { a: '#f4f6c0', b: '#c0dc80' }, tg('fl', '#b8d070')); });
  if (stage === 5) sprinkle(box, 6, v + 23, inCrown, (x, y, k) => { if (keep(k)) dab(s, x, y, k % 2 ? ['ab', 'b.'] : ['a.', 'bb'], { a: '#ff8a70', b: '#b02e40' }, tg('fruit', '#a02a3c')); });
}

/** A lignum vitae: a small, slow, very round tree of dark leaves on a pale crooked trunk; blue flowers from 3, golden fruit split round red seeds at 5. */
function lignum(s, stage, wilt, v) {
  const P = KEYS.lignum; const BK = KEYS.lignumBark; const F = ['#3a4ac0', '#6a80f0', '#aebcff', '#f0f2ff'];
  const t = roundTree(s, stage, wilt, v, { P, BK, soil: KEYS.soil, sapling: keysSapling(BK, P), tpl: ROUND, ry: 0.9, Rk: 0.88, th: -1, ...KSTAKE });
  if (!t) return;
  const { fx, fy, flip, box, inCrown, keep } = t;
  // patches of grey and cream on the bark
  for (let y = fy - 13; y <= fy; y += 1) for (let x = fx - 5; x <= fx + 5; x += 1) if (s.kind(x, y) === 'wood' && h2(x >> 1, y >> 1, v + 81) < 0.24) s.set(x, y, BK[2], tg('wood', BK[3]));
  // small paired leaves catching the light
  sprinkle(box, 4, v + 82, inCrown, (x, y, k) => { if (k % 2) dab(s, x, y, ['a.a'], { a: P[5] }, tg('leaf', P[3])); });
  if (stage >= 3) sprinkle(box, stage === 3 ? 6 : 5, v + 83, inCrown, (x, y, k) => {
    if (!keep(k)) return;
    if (stage === 5 && h2(x, y, v + 84) < 0.3) { dab(s, x - 1, y - 1, ['oO', 'ro', 'oo'], { o: '#f09a2a', O: '#ffd86a', r: '#d02a3a' }, tg('fruit', '#c8701e')); return; }
    dab(s, x - 1, y - 1, k % 3 ? ['.c.', 'cwb', '.b.'] : ['c.c', '.w.', 'b.b'], { b: F[1], c: F[2], w: F[3] }, tg('fl', F[0]));
  });
  if (stage === 5) for (let k = 0; k < 12; k += 1) { const x = fx + Math.round((h2(k, v, 9) - 0.5) * 34 * flip); const y = fy + Math.round(h2(v, k, 9) * 4) - 1; if (!s.get(x, y) && keep(k)) s.set(x, y, F[k % 3 ? 1 : 2], 'ground'); }
}

/** A bougainvillea: a mound of papery color throwing out long arching sprays that hang to the ground. */
const BRACTS = [
  ['#6a1a56', '#962468', '#c4347e', '#e64e98', '#fa7ab8', '#ffaad2', '#ffdcec'],
  ['#8a2a24', '#b8402a', '#e06034', '#f88444', '#ffa862', '#ffcc8e', '#ffeac8'],
  ['#4a1c70', '#6c2a92', '#9240b4', '#b45cd0', '#d084e8', '#e6b0f6', '#f8e0ff'],
  ['#6a1a56', '#962468', '#c4347e', '#e64e98', '#fa7ab8', '#ffaad2', '#ffdcec'],
];
function bougain(s, stage, wilt, v) {
  const C = BRACTS[v]; const G = KEYS.vine; const BK = KEYS.grapeBark; const full = stage >= 4;
  const t = bushy(s, stage, wilt, v, {
    P: full ? C : G, BK, soil: KEYS.soil, R: [0, 6, 9, 12, 14, 16], ry: 0.74, every: [0, 9, 8, 5, 6, 6],
    head: (x, y, k) => (full
      ? dab(s, x - 1, y, k % 2 ? ['.g', 'gG'] : ['g.', 'Gg'], { g: G[2], G: G[4] }, tg('leaf', G[3]))
      : dab(s, x - 1, y - 1, ['.c.', 'cwb', '.b.'], { b: C[3], c: C[5], w: '#fff6dc' }, tg('fl', C[3]))),
  });
  if (!t || stage < 3) return;
  const { fx, fy, R, cy, keep } = t;
  // the sprays: up and over, set with bracts, thinner and paler to the tip
  const sprays = [[-1, 1.25, 0.9], [1, 1.3, 0.8], [-0.7, 0.85, 1.25], [0.75, 0.9, 1.3], [0.1, 0.4, 1.45]].slice(0, stage === 3 ? 3 : 5);
  sprays.forEach(([dir, out, up], q) => {
    const L = R * 0.9; const n = Math.round(L * 2);
    for (let i = 0; i <= n; i += 1) {
      const u = i / n; const x = Math.round(fx + dir * R * (0.35 + out * u * 0.8)); const y = Math.min(fy, Math.round(cy - R * 0.3 - Math.sin(u * 2.5) * R * 0.55 * up + u * u * R * (1.1 + wilt * 0.12)));
      if (i % 5 === 0) s.set(x, y, G[4], tg('leaf', G[2]));
      if (!keep(i + q * 7) || i % 2) continue;
      const lit = u < 0.6 ? 1 : 0;
      dab(s, x, y - 1, i % 4 ? ['c.', 'bb'] : ['bc', '.b'], { b: C[3 + (dir < 0 ? 1 : 0)], c: C[5 + lit] }, tg('leaf', C[2]));
    }
  });
  if (full) {
    sprinkle([fx - R, Math.round(cy - R * 0.7), fx + R, fy - 3], 5, v + 91, isKind(s, 'leaf'), (x, y, k) => { if (keep(k) && h2(x, y, 92) < 0.5) s.set(x, y, '#fffae4', tg('fl', C[4])); });
    for (let k = 0; k < stage * 3; k += 1) { const x = fx + Math.round((h2(k, v, 19) - 0.5) * R * 2.6); const y = fy + Math.round(h2(v, k, 19) * 4) - 1; if (!s.get(x, y) && keep(k)) s.set(x, y, C[3 + (k % 3)], 'ground'); }
  }
}

TREES['bg-keys'] = {
  kinds: ['poinciana', 'coconut', 'bougain', 'seagrape', 'gumbolimbo', 'thatchpalm', 'lignum'],
  draw(s, kind, stage, wilt, v) {
    if (kind === 'poinciana') return poinciana(s, stage, wilt, v);
    if (kind === 'coconut') return coconut(s, stage, wilt, v);
    if (kind === 'bougain') return bougain(s, stage, wilt, v);
    if (kind === 'seagrape') return seaGrape(s, stage, wilt, v);
    if (kind === 'gumbolimbo') return gumboLimbo(s, stage, wilt, v);
    if (kind === 'thatchpalm') return thatchPalm(s, stage, wilt, v);
    return lignum(s, stage, wilt, v);
  },
};

const KFL = {
  // rim, petal, light, the dark eye, the long stamen
  hib: [['#b03a1e', '#ff8a3a', '#ffc07a', '#c0204a', '#ffe878'], ['#b0206a', '#ff5a9a', '#ffa6c8', '#8a1450', '#fff0a0'], ['#c08a1a', '#ffd23f', '#fff2a0', '#d03a4a', '#ffffff']],
  blanket: ['#8a1c2c', '#d03a34', '#ff7a4a', '#ffd040', '#fff09a', '#5a2030'],
};

FLOWERS['bg-keys'] = {
  draw(s, kind, stage, wilt, old, v) {
    const G = KEYS.gloss;
    if (stage === 0) { sprouts(s, v, [G[1], G[2], G[4], G[5]], KEYS.soil, wilt); return; }
    s.shadow(FX, FY + 1, 7, 1.4, 0.2);
    const pale = (c) => (old ? mix(c, '#fff4e4', 0.14 * old) : c);
    if (kind === 0) {
      // hibiscus: glossy toothed leaves on a woody stem, and flowers as wide as a plate with a dark eye
      for (let y = FY - 5; y <= FY; y += 1) { s.set(FX, y, KEYS.grapeBark[4], tg('wood', KEYS.grapeBark[2])); s.set(FX + 1, y, KEYS.grapeBark[2], tg('wood', KEYS.grapeBark[2])); }
      const lv = [[-4, -5, 3.6], [4, -5, 3.6], [0, -8, 4.4], [-3, -10, 3], [4, -10, 3]].slice(0, stage === 1 ? 3 : 5).map(([x, y, r]) => [FX + x, FY + y * (stage === 1 ? 0.72 : 1) + 1 + wilt * 0.5, r * (stage === 1 ? 0.78 : 1)]);
      leafMass(s, lv, G, { seed: v + 13, thin: wilt, wob: 2 });
      if (stage === 1) return;
      const C = KFL.hib[v].map(pale);
      (v === 1 ? [[0, -10]] : [[-4, -9], [4, -5]]).forEach(([dx, dy], i) => {
        const x = FX + dx; const y = FY + dy + wilt;
        if (stage === 2) { dab(s, x - 1, y - 2, ['.c.', '.b.', 'ggg'], { b: C[1], c: C[2], g: G[4] }, tg('fl', C[1])); return; }
        if (wilt >= 2 || (old === 2 && i)) { dab(s, x - 1, y - 1, ['gg.', 'bb.', '.ab', '..b'], { a: C[0], b: C[1], g: G[4] }, tg('fl', C[1])); return; } // rolled up, as they do at the end of the day
        dab(s, x - 3, y - 3, ['..cc...', '.cccbb.', 'ccceebb', 'cbeEebb', '.bbeysb', '.ab.bys', '..a.aay'], { a: C[0], b: C[1], c: C[2], e: C[3], E: mix(C[3], MAP[s.map].ink, 0.3), y: C[4], s: C[4] }, tg('fl', C[1]));
      });
      return;
    }
    if (kind === 1) {
      // blanket flowers: a low hairy mound, red wheels with golden tips
      const M = ['#4a6a48', '#628652', '#84a662', '#aec87e'];
      tuft(s, stage === 1 ? 5 : 7, M, { h: stage === 1 ? 3 : 4, seed: v + 4 });
      if (stage === 1) return;
      const C = KFL.blanket.map(pale);
      const stems = [...CLUMPS[v], ...(v === 2 ? [[0, 0.62, 0], [-7, 0.55, -1]] : [[1, 0.55, 1], [-6, 0.5, -1]])];
      stems.forEach(([dx, hf, lean], i) => {
        const tx = FX + dx + lean * (1 + wilt); const ty = FY - Math.round(13 * hf - wilt * 1.4);
        stem(s, FX + dx, FY - 2, tx, ty, lean * 0.4, [M[1], M[2]]);
        if (stage === 2) { dab(s, tx - 1, ty - 1, ['.a.', 'yry', '.g.'], { a: C[2], r: C[1], y: C[3], g: M[2] }, tg('fl', C[1])); return; }
        if (wilt >= 2) { dab(s, tx - 1, ty, ['rkr', 'y.y'], { r: C[0], k: C[5], y: C[3] }, tg('fl', C[1])); return; }
        // past its best: a round seed head
        if (old === 2 && i % 2) { dab(s, tx - 1, ty - 1, ['.a.', 'aba', '.b.'], { a: '#d89a5a', b: C[5] }, tg('fl', C[5])); return; }
        dab(s, tx - 2, ty - 2, i % 2 ? ['.yYy.', 'yrRry', 'YRkry', 'yrrry', '.yyy.'] : ['.YyY.', 'YrrRy', 'yRkRy', 'yrrry', '.y.y.'], { y: C[3], Y: C[4], r: C[1], R: C[2], k: C[5] }, tg('fl', C[1]));
      });
      return;
    }
    if (kind === 2) {
      // spider lilies: a fountain of straps, and white flowers with six long thin petals round a little cup
      const n = stage === 1 ? 5 : 8;
      for (let k = 0; k < n; k += 1) {
        // the outer leaves first, the middle ones over them
        const q = k % 2 ? n - 1 - (k >> 1) : k >> 1; const uu = (q / (n - 1)) * 2 - 1; const L = (stage === 1 ? 7 : 10) - Math.abs(uu) * 1.5;
        for (let i = 0; i <= L; i += 0.5) {
          const t = i / L; const x = Math.round(FX + uu * (1.5 + 8 * t ** 1.3)); const y = Math.round(FY - Math.sin(Math.min(1.57, t * 1.9)) * L * (0.95 - Math.abs(uu) * 0.25) + t * t * (Math.abs(uu) * 3 + wilt * 2.2));
          s.set(x, Math.min(FY, y), G[uu < -0.2 ? 5 : uu < 0.4 ? 4 : 3], tg('leaf', G[2])); s.set(x + 1, Math.min(FY, y), G[uu < 0.2 ? 3 : 2], tg('leaf', G[2]));
        }
      }
      if (stage === 1) return;
      const W = ['#c8c0e0', '#eeeaf8', '#ffffff', '#c8e080', '#f0a83a'].map(pale);
      (v === 1 ? [[-5, 13, -1], [5, 12, 1]] : v === 2 ? [[2, 14, 1]] : [[-3, 15, -1], [6, 11, 1]]).forEach(([dx, h, lean], i) => {
        const tx = FX + dx + lean * wilt; const ty = FY - h + wilt * 2;
        stem(s, FX + Math.sign(dx), FY - 2, tx, ty, 0, [G[3], G[5]]);
        if (stage === 2) { dab(s, tx - 1, ty - 4, ['.w.', '.w.', 'waw', 'ggg'], { w: W[2], a: W[0], g: G[4] }, tg('fl', W[1])); return; }
        if (wilt >= 2 || (old === 2 && i)) { dab(s, tx - 2, ty - 1, ['.ggg.', 'w.a.w', 'a...a'], { w: W[1], a: W[0], g: G[4] }, tg('fl', W[1])); return; }
        dab(s, tx - 5, ty - 5, ['..w.....w..', '...w...w...', '....WWW....', 'ww.WcccW.ww', '..wwcycww..', '...awcwa...', '..a..w..a..', '.a...w...a.', '.....a.....'], { w: W[1], W: W[2], a: W[0], c: W[2], y: W[3] }, tg('fl', W[0]));
        s.set(tx - 1, ty - 4, W[4], tg('fl', W[4])); s.set(tx + 1, ty - 4, W[4], tg('fl', W[4]));
      });
      return;
    }
    // birds of paradise: gray-green paddle leaves, and flowers like a bird's head: a beak, an orange crest, a blue tongue
    const B = ['#1e4a48', '#2e6656', '#48866a', '#6ca680', '#9cc89c', '#d0e6bc'];
    const paddle = (x0, x1, y1, w) => {
      stem(s, x0, FY, x1, y1 + 5, 0, [B[3], B[4]]); s.set(x0 + 1, FY, B[1], tg('leaf', B[1])); s.set(x0, FY - 1, B[2], tg('leaf', B[1])); s.set(x0 + 1, FY - 2, B[1], tg('leaf', B[1]));
      for (let y = y1 - 5; y <= y1 + 5; y += 1) for (let x = Math.floor(x1 - w - 1); x <= x1 + w + 1; x += 1) {
        const dx = (x + 0.5 - x1 - 0.5) / w; const dy = (y - y1) / 5.4; if (dx * dx + dy * dy > 1) continue;
        s.set(x, y, dx > -0.18 && dx < 0.18 ? B[5] : dx < 0 ? ((y & 1) && dx < -0.4 ? B[3] : B[4]) : (y & 1) ? B[2] : B[3], tg('leaf', B[2]));
      }
    };
    const d = wilt * 1.2;
    (stage === 1 ? [[-1, -3, -8, 2.2], [1, 3, -7, 2.2]] : [[-1, -6, -11 + d, 2.6], [1, 5, -9 + d, 2.4], [0, 0, -13 + d, 2.4]]).forEach(([x0, x1, y1, w]) => paddle(FX + x0, FX + x1, Math.round(FY + y1), w));
    if (stage === 1) return;
    const C = ['#c84a1e', '#ff8a2a', '#ffc25a', '#3a4ae0', '#8aa0ff', '#d0405a', '#7ab070'].map(pale);
    (v === 2 ? [[1, 15, 1]] : v === 1 ? [[-4, 12, -1], [5, 15, 1]] : [[-3, 15, -1], [5, 12, 1]]).forEach(([dx, h, dir], i) => {
      const tx = FX + dx; const ty = FY - h + Math.round(d);
      stem(s, FX + (dir > 0 ? 1 : 0), FY, tx, ty, 0, [B[2], B[4]]);
      const put = (rows, pal) => rows.forEach((r, yy) => [...r].forEach((ch, xx) => { if (pal[ch]) s.set(tx + dir * (xx - 2), ty - rows.length + 1 + yy, pal[ch], tg('fl', pal[ch] === C[3] || pal[ch] === C[4] ? C[3] : pal[ch] === C[6] ? B[1] : C[0])); }));
      const pal = { o: C[1], O: C[2], a: C[0], b: C[3], B: C[4], r: C[5], g: C[6] };
      if (stage === 2) { put(['..oO...', 'ggrrrrr', '.gggg..'], pal); return; }
      if (wilt >= 2 || (old === 2 && i)) { put(['a.o....', '.aarb..', 'ggrrrrr', '.gggg..'], pal); return; }
      put(['.O..O...', '.Oo.oO..', '..ooo..B', 'a.aobbb.', '.aaobb..', 'ggrrrrrr', '.gggg...'], pal);
    });
  },
};

const LONGWING = [
  ['kk.....kk', 'kykk.kkyk', '.kyykyyk.', '..kkBkk..', '.kyykyyk.', '..kk.kk..'],
  ['...k.k...', '..kykyk..', '..kykyk..', '...kBk...', '...ykyk..', '...k.k...'],
];
const ANOLE = [
  ['.............gHg..', '...........gggHKgg', 't.....ggGGGGgggww.', 'tt..ggggggggggw...', '.tttgg.f...f.f....', '......f...f..f....'],
  ['............gHg...', '..........gggHKgg.', 't.....gGGGGgggPpp.', 'tt..gggggggggPPpp.', '.tttgg.f...f.fPPp.', '......f...f..f.p..'],
];
const RUBYTHROAT = [
  ['.....W.........', '.....WW........', '......WWw......', '......WWwggg...', '...gGGGGgggKg..', '..gggGGgggrrkkkk', '.tggwwwwwrr....', 'tt..wwww.......', '...............', '...............'],
  ['...............', '...............', '...............', '.........ggg...', '...gGGGGgggKg..', '..ggWWwgggrrkkkk', '.tgWWWwwwrr....', 'tt.WWwww.......', '...WW..........', '...W...........'],
];
const IBIS = [
  ['.........www...', '........wwwKr..', '........ww..rr.', '........ww...r.', '...wwwwwww...r.', '..wwwwwwwww....', '.wwwWWWWwww....', 'kkwwwwwwww.....', 'kk..wwww.......', '.....r.r.......', '.....r.r.......', '.....rrrr......'],
  ['...............', '...............', '...............', '...............', '...wwwwww......', '..wwwwwwwww....', '.wwwWWWWwwwww..', 'kkwwwwww..wwKr.', 'kk..www....wwrr', '....r..r.....r.', '...r....r....r.', '...rr...rr..r..'],
];
const KCRAB = [
  ['...o.......', '..oSo...e.e', '.oSSoo..r.r', 'oSSoSSorrrr', 'ooSSSoorrPP', '.oooooorPPp', '..r.r.r.r..'],
  ['...o.......', '..oSo..e.e.', '.oSSoo.r.r.', 'oSSoSSorrrr', 'ooSSSoorrPP', '.oooooorPPp', '.r.r.r.r...'],
];
const MARSHRABBIT = [
  ['.......ee..', '.......ie..', '......hhhh.', '..fffhhhKh.', '.ffsfffhhhn', 'fffffsfhh..', 'ffsffffff..', '.dd..ddd...'],
  ['........ee.', '........ie.', '...fff.hhhh', '.ffsffhhhKh', 'fffffsffhhn', 'ffsffffff..', '.fff..dd...', 'dd.....dd..'],
];
const FRIGATE = [
  ['.........BB............', '.........BBB...........', '..........BBBB.........', '.BB........BBBBB.......', '...BBB.....BBBBbb......', '.....BBBbbbbbbbbbbKyyy.', '...BBB......bbbbrr...y.', '.BB............rrr.....', '................r......', '.......................'],
  ['.......................', '.......................', '.......................', '.BB....................', '...BBB......bbb........', '.....BBBbbbbbbbbbbKyyy.', '...BBB...BBBBBbbrr...y.', '.BB....BBBBB...rrr.....', '......BBB.......r......', '.....BB................'],
];

CRITTERS['bg-keys'] = [
  { id: 'butterfly', frames: 2, size: [11, 8], moves: 'fly', level: 1, variants: 2 },
  { id: 'anole', frames: 2, size: [20, 8], moves: 'sit', level: 1, variants: 2 },
  { id: 'hummingbird', frames: 2, size: [17, 10], moves: 'fly', level: 2 },
  { id: 'ibis', frames: 2, size: [16, 13], moves: 'walk', level: 2 },
  { id: 'hermitcrab', frames: 2, size: [13, 9], moves: 'walk', level: 3 },
  { id: 'marshrabbit', frames: 2, size: [13, 10], moves: 'walk', level: 3 },
  { id: 'frigatebird', frames: 2, size: [22, 11], moves: 'fly', level: 4 },
];
CRITTERS_ART['bg-keys'] = {
  // a zebra longwing (Florida's state butterfly, black with pale yellow stripes) or an orange gulf fritillary
  butterfly: (f, v) => {
    const C = v ? ['#e8622a', '#ffc06a', '#6a2a2a'] : ['#2c2240', '#fff08a', '#4a3a5a'];
    return critterOf('bg-keys', LONGWING[f], { k: [C[0], 'fur'], y: [C[1], 'fur'], B: [C[2], 'fur'] });
  },
  // a green anole; tapped, it shows the pink fan under its chin (a brown anole's is orange)
  anole: (f, v) => critterOf('bg-keys', ANOLE[f], v
    ? { g: '#9a7050', G: '#c09a70', H: '#b48a60', w: '#e0c8a0', t: ['#7a563e', 'fur'], f: '#7a563e', p: ['#ff9a3a', 'fur'], P: ['#e8542a', 'fur'] }
    : { g: '#4cb04e', G: '#8adc62', H: '#74cc58', w: '#e0f0b8', t: ['#3a9048', 'fur'], f: '#3a9048', p: ['#ff9ab8', 'fur'], P: ['#e8507e', 'fur'] }, { feet: true, shadow: [6, 1] }),
  // a ruby-throated hummingbird: a green back, a red throat, wings too quick to see
  hummingbird: (f) => critterOf('bg-keys', RUBYTHROAT[f], { g: ['#2f9058', 'fur'], G: ['#6ccc70', 'fur'], w: ['#f4f0e4', 'fur'], r: ['#e02848', 'fur'], t: ['#2a5a50', 'fur'], W: ['#cfe0ec', 'fur'], k: ['#2c2140', 'spark'] }),
  // a white ibis poking in the grass with its long bent bill
  ibis: (f) => critterOf('bg-keys', IBIS[f], { w: ['#ffffff', 'fur'], W: ['#d4d8ea', 'fur'], k: ['#3a3454', 'fur'], r: ['#f2603e', 'spark'] }, { ay: 11, shadow: [6, 1.2] }),
  // a hermit crab in a striped shell, its one big claw purple
  hermitcrab: (f) => critterOf('bg-keys', KCRAB[f], { o: ['#fff2dc', 'shell'], S: ['#c87a5a', 'shell'], r: '#b04a34', e: ['#2c2140', 'spark'], P: '#a47ae4', p: '#7a48b8' }, { feet: true, shadow: [5, 1] }),
  marshrabbit: (f) => critterOf('bg-keys', MARSHRABBIT[f], { f: '#7a5440', s: '#a0745a', h: '#8c624a', e: '#6a4636', i: '#d89a8a', n: '#3a2430', d: '#5e3e34' }, { feet: true, shadow: [5, 1.2] }),
  // a magnificent frigatebird: long bent wings, a forked tail, a red throat
  frigatebird: (f) => critterOf('bg-keys', FRIGATE[f], { b: ['#3a3454', 'fur'], B: ['#2a2442', 'fur'], r: ['#f0384a', 'fur'], y: ['#f0e8d8', 'spark'] }),
};

// ---------- Buccaneer Bay: the sunny islands' own fruit trees, flowers and small animals ----------
// Trees the sailors knew: mangoes and breadfruit came here on ships, and the calabash's hard round
// gourds made good cups and bowls. The headlight beetle is real (Pyrophorus noctilucus, a click beetle
// of Cuba, Puerto Rico and Jamaica): two lamps at the back corners of its neck shield, that glow and
// do not flash. Checked 2026-12-25: en.wikipedia.org/wiki/Pyrophorus_noctilucus, and for the Cuban
// parrot's colors animaldiversity.org/accounts/Amazona_leucocephala.
const PIR = {
  mango: ['#123a40', '#1a5044', '#246c4a', '#388a4c', '#5cab50', '#90cc60', '#cdec90'], // (pirateart.js PR.leaf)
  bread: ['#143c3a', '#1e5640', '#2c7448', '#48944c', '#74b454', '#a0cc62', '#d0e68c'],
  cala: ['#1c4a3a', '#2a6442', '#408248', '#629e50', '#8cbc5c', '#b8d870', '#e2f0a0'],
  bark: ['#22182c', '#38242e', '#543430', '#744a38', '#966444', '#b88458', '#d8a878'],
  pale: ['#4a4464', '#6a6480', '#8c7c80', '#ac9a90', '#cab8a4', '#e4d4bc', '#f6ead0'],
  soil: ['#7c5668', '#a87c74', '#cfa27e', '#e6c18e'],
  gloss: ['#123a40', '#1a5044', '#246c4a', '#388a4c', '#5cab50', '#90cc60', '#cdec90'],
};
const PSTAKE = { stake: ['#744a38', '#b88458', '#f0cc9c'], tie: '#c83e40' };
const pirateSapling = (BK, P) => (s, fx, fy, o) => sapling(s, fx, fy, { ...o, BK, P, soil: PIR.soil, ...PSTAKE });
/** A round fruit hanging on its stalk: C = [dark, mid, light, shine]. */
const hangFruit = (s, x, y, rows, C, stalk) => { for (let k = 1; k <= stalk; k += 1) s.set(x + 1, y - k, '#744a38', tg('wood', '#543430')); dab(s, x, y, rows, { a: C[0], b: C[1], c: C[2], w: C[3] }, tg('fruit', C[0])); };

/** A mango tree: a big dark dome, long leaves in drooping bunches, young ones wine red, mangoes on long stalks (green, then gold with a red cheek). */
function mangoTree(s, stage, wilt, v) {
  const P = PIR.mango; const BK = PIR.bark;
  const t = roundTree(s, stage, wilt, v, { P, BK, soil: PIR.soil, sapling: pirateSapling(BK, P), tpl: ROUND, ry: 0.84, Rk: 1.08, th: 0, ...PSTAKE });
  if (!t) return;
  const { fx, fy, flip, cy, R, box, inCrown, keep } = t;
  sprinkle(box, stage < 3 ? 5 : 4, v + 11, inCrown, (x, y, k) => { // hanging bunches of long leaves
    const lit = (x - fx) * 0.5 + (y - cy) < 0; const young = stage >= 2 && h2(k, v, 12) < 0.1; const c = young ? ['#8a3a44', '#c8605a', '#f09a78'] : lit ? [P[3], P[5], P[6]] : [P[2], P[3], P[4]];
    dab(s, x - 1, y - 1, k % 2 ? ['.c.', 'bcb', 'b.b', 'a.a'] : ['cb.', '.cb', '.b.', 'a..'], { a: c[0], b: c[1], c: c[2] }, tg('leaf', young ? '#7a3040' : P[2]));
  });
  if (stage >= 4) [[-0.7, 0.3], [-0.28, 0.42], [0.2, 0.32], [0.64, 0.38], [-0.46, -0.06], [0.4, -0.1], [0.04, 0.02]].slice(0, stage === 4 ? 4 : 7).forEach(([u, w], q) => {
    if (!keep(q + 2)) return; const x = Math.round(fx + u * R * flip); const y = Math.round(cy + w * R);
    hangFruit(s, x, y, stage === 4 ? ['.cb', 'cbb', 'bba', '.a.'] : ['.cb.', 'cwbb', 'ccba', '.bba', '..a.'], stage === 4 ? ['#4e8a3a', '#7ab44c', '#b4d870', '#e8f8a8'] : q % 3 === 1 ? ['#c83e40', '#ea6650', '#fbd04e', '#fff0a0'] : ['#e08a30', '#fbb83e', '#ffe07a', '#fffaec'], 2 + (q % 2));
  });
  if (stage === 5) [[-13, 1], [11, 2], [16, 0]].forEach(([dx, dy], k) => { if (keep(k + 9)) dab(s, fx + dx * flip, fy + dy - 1, ['cb.', 'bba'], { a: '#c83e40', b: '#fbb83e', c: '#ffe07a' }, tg('fruit', '#b0541e')); });
}

/** A calabash tree: long wandering branches with leaves all along them, and great round gourds that grow right on the trunk and limbs. */
function calabash(s, stage, wilt, v) {
  const P = PIR.cala; const BK = PIR.pale;
  const limbs = (fx, fy, cy, R, tw, flip) => {
    const fork = Math.round(fy - (fy - cy) * 0.4); trunk(s, fx, fork, fy, Math.max(1, tw - 1), tw, BK, { roots: stage >= 4 ? stage - 2 : 0, seed: v });
    if (stage < 3) { branch(s, fx, fork, fx, Math.round(cy), Math.max(1, tw - 1), BK); return; }
    [[-0.95, 0.02, 0], [0.92, -0.06, 0], [-0.4, -0.55, 1], [0.42, -0.6, 0]].forEach(([u, dv, w]) => branch(s, fx, fork + 1, Math.round(fx + u * R * flip), Math.round(cy + dv * R), Math.max(1, tw - 3 + w), BK));
  };
  const t = roundTree(s, stage, wilt, v, { P, BK, soil: PIR.soil, sapling: pirateSapling(BK, P), tpl: OPEN, ry: 0.8, Rk: 1.02, th: 5, ...PSTAKE, trunk: limbs });
  if (!t) return;
  const { fx, fy, flip, cy, R, box, inCrown, keep } = t;
  sprinkle(box, 4, v + 21, inCrown, (x, y, k) => { const i = (y < cy ? 5 : 4) - (k % 3 === 0 ? 1 : 0); dab(s, x - 1, y - 1, k % 2 ? ['b.b', '.b.'] : ['.b.', 'b.b'], { b: P[i] }, tg('leaf', P[2])); });
  if (stage >= 3) {
    // the gourds: big as a buddy's head, shiny, a pale sheen at the upper left
    const ripe = stage === 5; const G = ripe ? ['#4a7a3a', '#6ea048', '#a0c85a', '#e0f0a4'] : ['#3a7044', '#5a9850', '#90c468', '#d4f0a0'];
    [[-0.5, 0.42, 2], [0.5, 0.36, 2], [0.04, 0.6, 1], [-0.86, 0.3, 1], [0.86, 0.22, 1]].slice(0, stage === 3 ? 2 : stage === 4 ? 3 : 5).forEach(([u, w, big], q) => {
      if (!keep(q + 1)) return; const x = Math.round(fx + u * R * flip) - 2; const y = Math.round(cy + w * R) - 1; const C = ripe && q % 3 === 2 ? ['#7a4a2e', '#a87048', '#d8a878', '#fff0d0'] : G;
      hangFruit(s, x, y, big === 2 ? ['..bbb..', '.cwcbb.', 'cwccbba', 'cccbbba', 'cbbbbaa', '.bbbaa.', '..aaa..'] : ['.bbb.', 'cwcbb', 'ccbba', 'bbbaa', '.aaa.'], C, 1);
    });
  }
  if (stage === 5) { const x = fx + 12 * flip; if (keep(8)) dab(s, x - 3, fy - 1, ['aeeeeb', '.bcca.', '..ba..'], { a: '#744a38', b: '#966444', c: '#d8a878', e: '#38242e' }, tg('wood', '#543430')); } // a gourd cut in half: a pirate's bowl
}

/** A breadfruit: great leaves cut like hands, in whorls, and bumpy yellow-green fruit as big as a ball. */
const HAND = [['c.c.c..', '.bcbcb.', 'cbbcbbb', '.bbbcba', '..ab.a.'], ['..c.c.c', '.bcbcb.', 'bbbcbbc', 'abcbbb.', '.a.ba..']];
function breadfruit(s, stage, wilt, v) {
  const P = PIR.bread; const BK = PIR.bark;
  const t = roundTree(s, stage, wilt, v, { P, BK, soil: PIR.soil, sapling: pirateSapling(BK, P), tpl: OVAL, ry: 0.92, Rk: 0.96, th: 2, ...PSTAKE });
  if (!t) return;
  const { fx, fy, flip, cy, R, box, clumps, keep } = t;
  sprinkle([box[0], box[1], box[2], box[3]], stage < 3 ? 5 : 6, v + 31, (x, y) => clumps.some(([cx, yy, r]) => Math.hypot(x - cx, (y - yy) / 0.92) < r * 0.96), (x, y, k) => {
    if (wilt && h2(k, v, 33) < wilt * 0.1) return; const l = -(((x - fx) / R) * 0.5 + ((y - cy) / R) * 0.75) + (h2(k, 6, v) - 0.5) * 0.4; const i = l > 0.4 ? 5 : l > -0.1 ? 4 : 3;
    dab(s, x - 3, y - 2, HAND[k % 2], { a: P[i - 2], b: P[i], c: P[Math.min(6, i + 1)] }, tg('leaf', P[2]));
  });
  if (stage >= 3) [[-0.46, 0.34], [0.5, 0.26], [0.02, 0.5], [-0.2, -0.1], [0.36, -0.34], [-0.62, -0.1]].slice(0, stage === 3 ? 2 : stage === 4 ? 4 : 6).forEach(([u, w], q) => {
    if (!keep(q + 4)) return; const x = Math.round(fx + u * R * flip) - 2; const y = Math.round(cy + w * R);
    hangFruit(s, x, y, ['.bcb.', 'cwcbc', 'bcbcb', 'cbcba', '.bab.'], stage === 5 ? ['#8a8a34', '#b8b448', '#e4dc70', '#fff8b4'] : ['#4e8a3a', '#7ab04a', '#a8d064', '#e0f4a0'], 1);
  });
  if (stage === 5 && keep(12)) dab(s, fx - 14 * flip, fy - 2, ['.bcb.', 'cwcba', 'bcbba', '.baa.'], { a: '#8a8a34', b: '#b8b448', c: '#e4dc70', w: '#fff8b4' }, tg('fruit', '#6e6a2a'));
}

TREES['bg-pirate'] = {
  kinds: ['mango', 'coconut', 'calabash', 'frangipani', 'breadfruit', 'banana', 'seagrape'],
  draw(s, kind, stage, wilt, v) {
    if (kind === 'mango') return mangoTree(s, stage, wilt, v);
    if (kind === 'coconut') return coconut(s, stage, wilt, v);
    if (kind === 'calabash') return calabash(s, stage, wilt, v);
    if (kind === 'frangipani') return frangipani(s, stage, wilt, v);
    if (kind === 'breadfruit') return breadfruit(s, stage, wilt, v);
    if (kind === 'banana') return bananaPlant(s, stage, wilt, v);
    return seaGrape(s, stage, wilt, v);
  },
};

/** A broad leaf on its stalk, a pale rib down the middle: w wide, h tall, leaning by lean. */
function oarLeaf(s, x0, x1, top, w, h, P, lean = 0) {
  stem(s, x0, FY, x1, top + h, 0, [P[2], P[3]]);
  for (let k = 0; k <= h; k += 1) {
    const u = k / h; const half = w * Math.sin(Math.PI * Math.min(1, u * 0.86 + 0.1)) ** 0.8; const cx = x1 + lean * (1 - u);
    for (let q = -half; q <= half; q += 1) s.set(Math.round(cx + q), top + k, Math.abs(q) < 0.6 ? P[5] : q < 0 ? ((k + Math.round(q)) % 3 === 0 ? P[3] : P[4]) : (k - Math.round(q)) % 3 === 0 ? P[1] : P[3], tg('leaf', P[2]));
  }
}

FLOWERS['bg-pirate'] = {
  draw(s, kind, stage, wilt, old, v) {
    const G = PIR.gloss;
    if (stage === 0) { sprouts(s, v, [G[1], G[2], G[4], G[5]], PIR.soil, wilt); return; }
    s.shadow(FX, FY + 1, 7, 1.4, 0.2);
    const pale = (c) => (old ? mix(c, '#fff4e4', 0.14 * old) : c); const d = Math.round(wilt * 1.3);
    if (kind === 0) {
      // lobster claws (heliconia): banana leaves, and a zigzag of red claws with gold tips
      (stage === 1 ? [[-1, -3, 9, 2, 6, -1], [1, 4, 8, 2, 5, 1]] : [[-2, -7, 14, 2.6, 9, -2], [2, 7, 13, 2.6, 8, 2], [0, 1, 11, 2.2, 7, 0]]).forEach(([x0, x1, up, w, h, lean]) => oarLeaf(s, FX + x0, FX + x1, FY - up + d, w, h, G, lean));
      if (stage === 1) return;
      const C = ['#94283a', '#d83c40', '#fc7a5a', '#fbd04e', '#7ab04a'].map(pale);
      // each: x, height of the tip, which side the lowest claw points, how many claws
      (v === 2 ? [[0, 18, 1, 4]] : v === 1 ? [[3, 19, 1, 4], [-5, 12, -1, 2]] : [[-2, 19, -1, 4], [6, 12, 1, 2]]).forEach(([dx, h, dir, most], i) => {
        const x = FX + dx; const top = FY - h + d; stem(s, FX + Math.sign(dx), FY, x, top + 2, 0, [G[2], G[4]]);
        if (stage === 2) { dab(s, x - 1, top, ['.y.', 'crc', '.a.'], { a: C[0], r: C[1], c: C[2], y: C[3] }, tg('fl', C[0])); return; }
        const n = wilt >= 2 || (old === 2 && i) ? Math.min(2, most) : most;
        dab(s, x, top - 1, ['y', 'c', 'r'], { y: C[3], c: C[2], r: C[1] }, tg('fl', C[0]));
        for (let k = 0; k < n; k += 1) {
          // a claw like a little boat: a gold rim on top, red under it, its point turned up
          const right = (k % 2 ? dir : -dir) > 0; const rows = k === 0 ? ['..y', 'cy.', 'r..'] : ['...y', '.yyc', 'ccr.', 'ra..'];
          const R2 = right ? rows : rows.map((q) => [...q].reverse().join('')); dab(s, right ? x : x - R2[0].length + 1, top + 1 + k * 3 - (k ? 1 : 0), R2, { a: C[0], r: C[1], c: C[2], y: C[3] }, tg('fl', C[0]));
        }
      });
      return;
    }
    if (kind === 1) {
      // red ginger: torches of overlapping scales over ladders of long leaves
      const n = stage === 1 ? 3 : 5;
      for (let k = 0; k < n; k += 1) { const u = (k / (n - 1)) * 2 - 1; const H = (stage === 1 ? 6 : 12) - Math.abs(u) * 3 - d; const xs = stem(s, FX + Math.round(u * 2), FY, FX + Math.round(u * (stage === 1 ? 4 : 8)), Math.round(FY - H), 0, [G[2], G[3]]); xs.filter((_, i) => i % 5 === 3).forEach(([x, y], i) => { for (const q of [-1, 1]) for (let j = 1; j <= 3; j += 1) s.set(x + q * j, y - 2 + Math.round((j * j) / 5), j === 1 ? G[4] : q < 0 ? G[5] : G[3], tg('leaf', G[2])); if (i % 2) s.set(x, y, G[6], tg('leaf', G[2])); }); }
      if (stage === 1) return;
      const C = (v === 1 ? ['#a02c62', '#e0508a', '#ff9ab8', '#ffe0ea'] : ['#841c34', '#c82c40', '#f45a50', '#ffb090']).map(pale);
      (v === 2 ? [[1, 16]] : [[-4, 15], [4, 17]]).forEach(([dx, h], i) => {
        const x = FX + dx; const y = FY - h + d; stem(s, FX + Math.sign(dx), FY, x, y + 5, 0, [G[3], G[4]]);
        if (stage === 2) { dab(s, x - 1, y + 1, ['.c.', 'cba', 'bba', 'ggg'], { a: C[0], b: C[1], c: C[2], g: G[4] }, tg('fl', C[0])); return; }
        dab(s, x - 2, y - 3, wilt >= 2 || (old === 2 && i) ? ['.....', '..c..', '.bba.', 'cbaba', '.bba.', 'a.b.a', '..a..'] : ['..d..', '.cbc.', '.bcb.', 'dbabc', 'cbcba', 'bacab', 'cbaba', '.aba.'], { a: C[0], b: C[1], c: C[2], d: C[3] }, tg('fl', C[0]));
      });
      return;
    }
    if (kind === 2) {
      // passion flowers: a vine climbing a little stake, purple wheels of threads, and gold fruit when old
      for (let y = FY - 15 + (stage === 1 ? 5 : 0); y <= FY; y += 1) { s.set(FX, y, '#b88458', tg('wood', '#744a38')); s.set(FX + 1, y, '#744a38', tg('wood', '#543430')); }
      const H = stage === 1 ? 9 : 14; for (let k = 0; k <= H * 2; k += 1) { const y = FY - Math.round(k / 2); s.set(Math.round(FX + 0.5 + Math.sin(k / 3.2) * 3.4), y, G[k % 5 ? 3 : 5], tg('leaf', G[2])); }
      for (let k = 0; k < (stage === 1 ? 4 : 8); k += 1) { const y = FY - 2 - Math.round((k / 8) * (stage === 1 ? 14 : 13)); const q = k % 2 ? 1 : -1; const i = q < 0 ? 5 : 4; dab(s, FX + q * 4 - 1 + (q > 0 ? 1 : 0), y - 1 + Math.round(wilt * 0.6), q < 0 ? ['c.b', 'cbb', '.ba'] : ['b.c', 'bbc', 'ab.'], { a: G[2], b: G[i], c: G[Math.min(6, i + 1)] }, tg('leaf', G[2])); }
      if (stage === 1) return;
      const C = ['#5a3a9a', '#8a5ae0', '#c4a0f8', '#fff4ff', '#fbd04e', '#3a2464'].map(pale);
      (v === 1 ? [[-4, 12], [5, 7]] : v === 2 ? [[2, 12]] : [[4, 13], [-5, 7]]).forEach(([dx, h], i) => {
        const x = FX + dx; const y = FY - h + d; if (stage === 2) { dab(s, x - 1, y - 1, ['.w.', 'wcw', 'ggg'], { w: C[3], c: C[2], g: G[4] }, tg('fl', C[1])); return; }
        if (old === 2 && i) { dab(s, x - 1, y - 1, ['.g.', 'ybb', 'yba', '.a.'], { g: G[3], y: '#fff0a0', b: '#fbd04e', a: '#e0a52c' }, tg('fruit', '#b0741e')); return; }
        if (wilt >= 2) { dab(s, x - 1, y - 1, ['wcw', '.b.', '.a.'], { a: C[0], b: C[1], w: C[3], c: C[2] }, tg('fl', C[0])); return; }
        dab(s, x - 4, y - 4, ['...ww.w..', '.wwccbww.', '.wcbabcw.', 'wcbayabcw', '.bayeyab.', 'wcbayabcw', '.wcbabcw.', '.wwbccww.', '..w.ww...'], { w: C[3], c: C[2], b: C[1], a: C[0], y: C[4], e: C[5] }, tg('fl', C[0]));
      });
      return;
    }
    // pride of Barbados: a feathery bush, and heads of ruffled orange and gold petals with long red threads
    const F = ['#246050', '#357c50', '#4f9850', '#90cc60'];
    const lv = [[-4, -4, 3.2], [4, -4, 3.2], [0, -6, 4]].slice(0, stage === 1 ? 2 : 3).map(([x, y, r]) => [FX + x * (stage === 1 ? 0.5 : 1), FY + y + 1 + wilt * 0.4, r * (stage === 1 ? 0.8 : 1)]);
    leafMass(s, lv, ['#1c4a4a', '#246050', '#357c50', '#4f9850', '#74b454', '#a0cc62', '#d0e68c'], { seed: v + 7, thin: wilt, wob: 3 });
    lv.forEach(([cx, cy, r], q) => { // little ferny leaves all over it
      for (let k = 0; k < 9; k += 1) { const a = h2(k, q, v + 3) * 6.3; const e = Math.sqrt(h2(k, q, 9)) * r * 0.9; const x = Math.round(cx + Math.cos(a) * e); const y = Math.round(cy + Math.sin(a) * e * 0.8); dab(s, x - 1, y - 1, k % 2 ? ['c.b', '.b.', 'b.a'] : ['.c.', 'cbb', '.a.'], { a: F[0], b: F[2], c: y < cy ? F[3] : F[2] }, tg('leaf', F[0])); }
    });
    if (stage === 1) return;
    const C = (v === 1 ? ['#c8781c', '#fbb83e', '#ffe07a', '#c83e40'] : ['#a82c34', '#ea5a3c', '#fbd04e', '#ff8a6a']).map(pale);
    (v === 2 ? [[0, 14, 0]] : [[-4, 13, -1], [4, 15, 1]]).forEach(([dx, h, lean], i) => {
      const x = FX + dx; const y = FY - h + d; stem(s, FX + Math.sign(dx), FY - 4, x, y + 3, 0, [F[1], F[2]]);
      if (stage === 2) { dab(s, x - 1, y, ['.c.', 'bcb', '.g.'], { b: C[1], c: C[2], g: F[2] }, tg('fl', C[0])); return; }
      if (wilt >= 2 || (old === 2 && i)) { dab(s, x - 1, y, ['b.c', '.b.', 'g.g', 'g.g'], { b: C[0], c: C[1], g: '#9a7048' }, tg('fl', C[0])); return; }
      dab(s, x - 4, y - 5, lean < 0 ? ['..r...r..', '...r.r..r', '..bcb..r.', '.bccabcb.', 'bcabbccab', '.babcbab.', 'cbcabbcb.', '.b..g..b.'] : ['..r...r..', 'r..r.r...', '.r..bcb..', '.bcbaccb.', 'baccbbacb', '.babcbab.', '.bcbbacbc', '.b..g..b.'], { a: C[0], b: C[1], c: C[2], r: C[3], g: F[2] }, tg('fl', C[0]));
    });
  },
};

const QUIT = [
  ['....kk........', '....kkk.......', '....kkkk.kkk..', '.....kkkkkWWW.', 'wk..kkkkkkkKkb', '.kkkwkkyggg..b', '..kkyyyyyyy...', '....yyyyy.....', '..............'],
  ['..............', '..............', '.........kkk..', '......kkkkWWW.', 'wk..kkkkkkkKkb', '.kkkkkkkyggg.b', '..kkkkyyyyy...', '...kkkyyy.....', '...kk.........'],
];
const CURLY = [
  ['...TTTT...................', '..T....t..................', '.T......t.................', '.T..tt..t..........ggg....', '.t..t...t..sgsgsgsggKggg..', '..t....tt.gsgsgsgggmmgggg.', '...tttttgggggggggggwwwww..', '........twwwwwwwwwf.......', '........ff.......f.f......', '.......f..f.....f...f.....'],
  ['....TTTT..................', '...T....t..........ggg....', '..T......t........gKgggg..', '..T..tt..t..sgsgsggmmgggg.', '..t..t...t.gsgsgsggwwwww..', '...t....ttgsgsgsgggw......', '....ttttgggggggggggw......', '........twwwwwwwwwf.......', '........ff.......f.f......', '.......f..f.....f...f.....'],
];
const COQUI = [
  ['......gKg..', '..GGGgggKg.', '.GggggggggG', 'gdggdgggww.', 'gddggggwww.', '.dddgwwwf..', 'ff.ff..ff..'],
  ['......gKg..', '..GGGgggKg.', '.GggggggggG', 'gdggdggpPPp', 'gddgggpPPPp', '.dddgwwppp.', 'ff.ff..ff..'],
];
const HEADLIGHT = [
  ['............a....', '...BBBBbbb...a...', '..BBbbbbbbbhLLha.', '.bBbsbsbsbbhLLhhe', '.bddddddddbhhhhhh', '.bbbsbsbsbbhLLhhe', '..bbbbbbbbbhLLha.', '....bbbbbb...a...', '...l..l...l.a....'],
  ['.............a...', '...BBBBbbb..a....', '..BBbbbbbbbhLLha.', '.bBbsbsbsbbhLLhhe', '.bddddddddbhhhhhh', '.bbbsbsbsbbhLLhhe', '..bbbbbbbbbhLLha.', '....bbbbbb..a....', '..l..l...l...a...'],
];
const CUBANPARROT = [
  ['......Bb..............', '......BbB.............', '......BbbB............', '.......BbgG...........', '.......bbgG....ggg....', '........bgGg.gggWWW...', '........ggGGgggGWKWo..', 'tt.....gggGGggggGppoo.', '.rtgggggggGggggggppp..', '..rtGgggggGgGgggpp....', '......gGggGgggg.......', '........gggg..........'],
  ['......................', '......................', '......................', '......................', '...............ggg....', '.............gggWWW...', '...........ggggGWKWo..', 'tt...gggggggggggGppoo.', '.rtgggbbbbgGgggggppp..', '..rtBBbbbGggGgggpp....', '...BBbbbgGgggg........', '..BBbb..ggg...........'],
];

CRITTERS['bg-pirate'] = [
  { id: 'bananaquit', frames: 2, size: [15, 10], moves: 'fly', level: 1 },
  { id: 'curlytail', frames: 2, size: [26, 12], moves: 'sit', level: 1, variants: 2 },
  { id: 'coqui', frames: 2, size: [13, 9], moves: 'sit', level: 2 },
  { id: 'headlightbeetle', frames: 2, size: [18, 10], moves: 'walk', level: 3 },
  { id: 'cubanparrot', frames: 2, size: [22, 14], moves: 'fly', level: 4 },
];
CRITTERS_ART['bg-pirate'] = {
  // the sugar bird: black above, a white eyebrow, a yellow belly, a bent bill
  bananaquit: (f) => critterOf('bg-pirate', QUIT[f], { k: ['#4a4456', 'fur'], W: ['#fff6e4', 'fur'], g: ['#b0a8b4', 'fur'], y: ['#ffd23c', 'fur'], w: ['#fff6e4', 'fur'], b: ['#2a2030', 'spark'] }),
  // a curly-tailed lizard, its tail rolled up over its back (sandy, or gray like the rocks)
  curlytail: (f, v) => critterOf('bg-pirate', CURLY[f], v
    ? { g: '#8c869a', s: '#cec8c8', m: '#4a4464', w: '#e8e2da', t: ['#6a6480', 'fur'], T: ['#aea8b2', 'fur'], f: '#6a6480' }
    : { g: '#b88e62', s: '#ecd4a0', m: '#6a4438', w: '#f8e8c4', t: ['#92684a', 'fur'], T: ['#d8b07c', 'fur'], f: '#8a6248' }, { feet: true, shadow: [7, 1] }),
  // a coqui: its throat fills up like a balloon when it sings its name
  coqui: (f) => critterOf('bg-pirate', COQUI[f], { g: '#b88850', G: '#dcb478', d: '#8a5c3c', w: '#f4e2b8', f: '#9a6c44', p: ['#f0d8a0', 'fur'], P: ['#fff4cc', 'fur'] }, { feet: true, shadow: [5, 1] }),
  // a headlight beetle: two green lamps behind its head light its way
  headlightbeetle: (f) => critterOf('bg-pirate', HEADLIGHT[f], { b: '#6a4a3c', B: '#a87c5c', d: '#38242e', s: '#7a5844', h: '#543a38', L: ['#d8ff9a', 'glow'], e: ['#241a34', 'spark'], a: ['#38242e', 'fx'], l: '#38242e' }, { feet: true, shadow: [6, 1.2], glow: [12.5, 4, 8, 7, '#a4f86a', 0.6] }),
  // a Cuban parrot: green, a white forehead, a rosy throat, blue in its wings
  cubanparrot: (f) => critterOf('bg-pirate', CUBANPARROT[f], { g: ['#3f9c48', 'fur'], G: ['#74c458', 'fur'], b: ['#3e74d4', 'fur'], B: ['#2a4aa0', 'fur'], W: ['#fff6ec', 'fur'], p: ['#f0707c', 'fur'], o: ['#f0dcb4', 'spark'], t: ['#e8c84c', 'fur'], r: ['#c83e40', 'fur'] }),
};

// ---------- the API ----------

const cache = new Map();
// a kept picture the phone dropped (pixelkit.js lostCanvas) is painted again
const cached = (key, make) => { let c = cache.get(key); if (!c || lostCanvas(c)) { c = keepMarked(make()); cache.set(key, c); } return c; };

/** A tree for a spot, grown to a stage (0 sapling .. 5 grand), wilted 0..3. Anchored at its foot. */
export function treeArt(mapId, spot, stage, wilt = 0) {
  const map = mapOf(mapId);
  const T = TREES[map] || TREES['bg-meadow'];
  const kind = T.kinds[((spot % T.kinds.length) + T.kinds.length) % T.kinds.length];
  const v = T.vary ? T.vary(spot) : Math.floor(h2(spot, 7, 101) * 4);
  const st = clamp(Math.round(stage), 0, 5); const w = clamp(Math.round(wilt), 0, 3);
  return cached(`t|${map}|${kind}|${v}|${st}|${w}`, () => {
    const s = new Sprite(map, 80, 84, 40, 80, 4);
    T.draw(s, kind, st, w, v);
    wither(s, w, v);
    if (w >= 2 && st > 0) fallenLeaves(s, 40, 80, st, w);
    const c = s.finish();
    if (T.leafy?.[kind]) c.leafy = T.leafy[kind]; // how it takes the autumn (seasonfx.js seasonSprite)
    return c;
  });
}

/** A few tired leaves on the ground round a wilting tree's foot. */
function fallenLeaves(s, fx, fy, stage, wilt) {
  const T = TIRED[s.map];
  const n = wilt === 3 ? 7 : 4;
  for (let k = 0; k < n; k += 1) {
    const a = h2(k, stage, 61) * 6.28; const d = 3 + h2(stage, k, 62) * (4 + stage * 2.5);
    const x = Math.round(fx + Math.cos(a) * d); const y = Math.round(fy + 1 + Math.sin(a) * d * 0.28);
    if (!s.get(x, y)) s.set(x, y, T.brown[1 + (k % 3)], 'ground');
  }
}

/** A clump of flowers of a kind (0..3) at a stage (0 sprout, 1 leaves, 2 bud, 3 bloom). Anchored at its foot. */
export function flowerArt(mapId, kind, stage, wilt = 0, age = 0, v = 0) {
  const map = mapOf(mapId);
  const F = FLOWERS[map] || FLOWERS['bg-meadow'];
  const k = clamp(Math.round(kind), 0, 3); const st = clamp(Math.round(stage), 0, 3); const w = clamp(Math.round(wilt), 0, 3);
  const old = st === 3 ? (age >= 6 ? 2 : age >= 5 ? 1 : 0) : 0;
  const vv = ((Math.round(v) % 3) + 3) % 3;
  return cached(`f|${map}|${k}|${st}|${w}|${old}|${vv}`, () => {
    const s = new Sprite(map, 32, 30, 16, 26, 3);
    F.draw(s, k, st, w, old, vv);
    wither(s, w, k * 3 + vv);
    return s.finish();
  });
}

/** A critter (see CRITTERS for each map's), one frame of its animation, facing right. */
export function critterArt(mapId, which, frame = 0, v = 0) {
  const map = mapOf(mapId);
  const list = CRITTERS[map] || [];
  const c = typeof which === 'number' ? list[which] : list.find((q) => q.id === which);
  if (!c) return null;
  const f = ((Math.round(frame) % c.frames) + c.frames) % c.frames;
  const vv = ((Math.round(v) % (c.variants || 1)) + (c.variants || 1)) % (c.variants || 1);
  return cached(`c|${map}|${c.id}|${f}|${vv}`, () => CRITTERS_ART[map][c.id](f, vv));
}
