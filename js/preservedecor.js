// Oak Hollow's little things (step 7): the eight decorations a kid is given as gifts, each in three
// color variants; the daily finds tucked in the panel; the wish bubbles over the animals; the
// shared heart row; the leaf-wrapped gift bundle; and silhouettes of the finds and decorations for
// the collection rows on a light card. Painted like the panel itself (preserveart.js, style B):
// warm hue-shifted ramps, ordered dithering, each thing edged in a darker shade of its own color
// and in ink only where it stands on the ground, a soft contact shadow, and a night that is its own
// palette pass (every color has its night counterpart, darker, bluer and greyer like the panel's
// NIGHT palette; a lantern's light keeps its own warm colors). Kept calmer than the kids' crayon
// animals. Pure: everything draws through put(x, y, css) in panel pixels (see-through colors are
// meant to blend, as a canvas fillRect does), so it works in node.
//
// Exports: paintDecor, decorBox, paintDecorSilhouette (DECOR_IDS, VARIANTS); paintFind,
// paintFindSilhouette, findSize (FIND_IDS); paintWish, wishInside, paintWishIcon, paintHomeBubble (WISH_KINDS);
// paintHeart, paintHearts, paintHeartPop (HEART); paintGift; nightOf. Anchors: a thing on the
// ground goes by its feet, [x, y] the middle of its lowest row (the ink under it lands on y + 1,
// its contact shadow round y); the bird house by the point it hangs from; a bubble by its tail's
// tip; a heart by its top left corner.

import { Buf, ramp, rgbHex, hexRgb, bayer, h2, inEll, inRound, clamp } from './pixelkit.js';
import { groundShadow } from './preserveart.js';

// ---------- colors ----------

function toHsl(hex) {
  const [r, g, b] = hexRgb(hex).map((v) => v / 255);
  const mx = Math.max(r, g, b); const mn = Math.min(r, g, b); const l = (mx + mn) / 2;
  let h = 0; let s = 0;
  if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = (mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60; }
  return [h, s, l];
}
function fromHsl(h, s, l) {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s; const x = c * (1 - Math.abs(((h / 60) % 2) - 1)); const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return rgbHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}
const nights = new Map();
/**
 * A day color's night counterpart, worked out the way the panel's NIGHT palette relates to its DAY
 * one: about half as light, much greyer, the hue pulled toward the night's blue-violet (a strong
 * color, like the thicket's berries, keeps more of its own hue so a red roof still reads red).
 */
export function nightOf(hex) {
  let n = nights.get(hex);
  if (n) return n;
  const [h, s, l] = toHsl(hex);
  const strong = s > 0.42 && l < 0.78; const d = ((262 - h + 540) % 360) - 180; const keep = strong ? 0.62 : 0.25;
  n = fromHsl(h + d * (1 - keep), clamp(strong ? s * 0.42 + 0.05 : s * 0.22 + 0.03, 0, 0.4), clamp(l * (strong ? 0.5 : 0.52) - 0.03, 0.05, 0.6));
  nights.set(hex, n);
  return n;
}
const ramp5 = (base) => ramp(base, 2, 2);
const pair = (day, night) => ({ day, night: night || day.map(nightOf) });
// the panel's own materials (preserveart.js DAY and NIGHT), five steps each, dark to light
const MAT = {
  wood: pair(['#4a2a36', '#7a4436', '#a8663e', '#cc8a50', '#e8b674'], ['#1e1824', '#2c2432', '#3c3244', '#504658', '#665c6e']),
  leaf: pair(['#2f5a44', '#3e7048', '#52864e', '#6a9c58', '#88b466'], ['#0e1a26', '#14222e', '#1a2c36', '#22363e', '#2c4448']),
  moss: pair(['#2c4a38', '#3f6a42', '#56854a', '#74a056', '#98bc68'], ['#0e1a20', '#142428', '#1a3030', '#223c3a', '#2c4a44']),
  stone: pair(['#4e4a66', '#6e6a86', '#9894aa', '#c0bcc8', '#e2dfe8'], ['#1c1c2c', '#2a2a3e', '#3a3a52', '#4c4c64', '#5e5e78']),
  bark: pair(['#3a2430', '#5a3634', '#7a4c3c', '#9a6648', '#b8845a'], ['#120e18', '#1c1622', '#261e2c', '#322836', '#3e3442']),
  water: pair(['#3d6488', '#4e7ea6', '#6698c0', '#86b4d8', '#acd0e8', '#dcf0f6'], ['#0c1630', '#122042', '#1a2c56', '#24406c', '#385888', '#eeead0']),
  grass: pair(['#3a6646', '#4a7a4c', '#5a8b52', '#6a9a57', '#7caa5e'], ['#14222e', '#1a2c38', '#203640', '#28404a', '#304a52']),
  iron: pair(['#22202e', '#34303f', '#4a4456', '#625a6e', '#857c8e'], ['#0c0a12', '#14121c', '#1e1a28', '#2a2534', '#3a3446']),
  cream: pair(['#8e7c86', '#b4a49e', '#d6c8b4', '#ece2cc', '#faf4e4'], ['#2a2838', '#383648', '#4a4858', '#5c5a6c', '#6e6c80']),
};
const INK = { day: '#3b2235', night: '#0a0812' };
const SHADE = { day: [42, 24, 56], night: [4, 6, 18] };
const tone = (night) => (night ? 'night' : 'day');
/** A five-step ramp from a base color, for day or night (cached). */
const tints = new Map();
function tint(base, night) {
  const k = `${base}|${night ? 1 : 0}`;
  let r = tints.get(k);
  if (!r) { r = ramp5(base); if (night) r = r.map(nightOf); tints.set(k, r); }
  return r;
}
const pickD = (R, v, x, y, soft = 0.5) => {
  v = clamp(v, 0, R.length - 1); const i = Math.min(R.length - 2, Math.floor(v)); const f = v - i;
  const lo = 0.5 - soft / 2; return f < lo ? R[i] : f > 1 - lo ? R[i + 1] : bayer(x, y) < (f - lo) / soft ? R[i + 1] : R[i];
};

// ---------- a sprite: a Buf of material-tagged cells, edged and placed by its anchor ----------

const HOLE = '#ff00ff';
/**
 * Edges a sprite the panel's way: an empty cell beside a filled one takes a darker shade of the
 * filled cell's own material (its ramp's [1] on the lit top and left, [0] on the right and under
 * it), and the panel's ink only under a cell that stands on the ground (foot(x, y) for the empty
 * cell under it). Cells marked HOLE are gaps that stay open (a bench's slats). Tags in `bare` get no edge.
 */
function edge(b, rampOf, foot, ink, bare = null) {
  const marks = [];
  b.each((x, y) => {
    if (b.get(x, y)) return;
    let side; let t;
    if (b.get(x, y - 1)) { side = 'bottom'; t = b.tag(x, y - 1); } else if (b.get(x - 1, y)) { side = 'right'; t = b.tag(x - 1, y); } else if (b.get(x, y + 1)) { side = 'top'; t = b.tag(x, y + 1); } else if (b.get(x + 1, y)) { side = 'left'; t = b.tag(x + 1, y); } else return;
    if (t === 'hole' || (bare && bare.has(t))) return;
    const R = rampOf(t); if (!R) return;
    marks.push([x, y, side === 'bottom' ? (foot(x, y) ? ink : R[0]) : side === 'right' ? R[0] : R[1], `${t}:edge`]);
  });
  marks.forEach(([x, y, c, t]) => b.set(x, y, c, t));
  b.each((x, y) => { if (b.tag(x, y) === 'hole') b.del(x, y); });
}
/** Letter rows into a Buf: pal maps a letter to [color, tag]. */
function rows(b, X, Y, rs, pal) {
  rs.forEach((r, y) => { for (let x = 0; x < r.length; x += 1) { const p = pal[r[x]]; if (p) b.set(X + x, Y + y, p[0], p[1]); } });
}
/** Copies a finished piece into a sprite at X, Y (what is copied later stands in front). */
function stamp(dst, src, X, Y) { src.each((x, y) => { const c = src.get(x, y); if (c) dst.set(X + x, Y + y, c, src.tag(x, y)); }); }
/** Cylinder shading across a round thing: u -1 (lit left) .. 1 (shaded right) to a ramp step. */
const cyl = (u) => 3.5 - (u + 1) * 1.45;

// ---------- the eight decorations ----------

/** Each decoration's three color variants (their own colors; wood, stone and leaves come from the panel). */
export const VARIANTS = {
  mushrooms: [{ name: 'brick red', cap: '#b65a4e' }, { name: 'chestnut', cap: '#a57850' }, { name: 'lilac', cap: '#8e74aa' }],
  birdbath: [{ name: 'grey stone', st: null }, { name: 'sandstone', st: '#c49c78' }, { name: 'mossy', st: '#8a9c8a', moss: true }],
  lantern: [{ name: 'black iron', fr: null }, { name: 'copper green', fr: '#5e907e' }, { name: 'barn red', fr: '#a8564a' }],
  flowers: [{ name: 'rose', fl: '#d47a94', mid: '#f2d65a' }, { name: 'buttercup', fl: '#e6c24e', mid: '#c87a3a', cup: true }, { name: 'bluebell', fl: '#7e8cd2', mid: '#f4f0f8', bell: true }],
  bench: [{ name: 'oak', wd: null }, { name: 'weathered', wd: '#9a8c80' }, { name: 'sage paint', wd: '#78a088' }],
  stones: [{ name: 'grey', st: null }, { name: 'sandstone', st: '#bc9476' }, { name: 'mossy slate', st: '#7e8c9e', moss: true }],
  birdhouse: [{ name: 'red roof', roof: '#a8564a', body: null }, { name: 'blue', roof: '#6e6a86', body: '#6e96bc' }, { name: 'green roof', roof: '#5e8c5a', body: '#e2d2b0' }],
  pinwheel: [{ name: 'red', a: '#c8604e', b: '#efe2c6' }, { name: 'blue', a: '#5e7cba', b: '#ead07c' }, { name: 'pink', a: '#d47e9c', b: '#7cb8b0' }],
};
export const DECOR_IDS = Object.keys(VARIANTS);

// Each builder paints into a Buf in its own pixels and says where its anchor is: { b, ax, ay (the
// feet point: the middle of the lowest row, which stands on the ground), shadow: [dx, rx, ry] or
// null, ground(put, X, Y, x, y) (flat on the ground, under it) or null, glow(put, X, Y) (light over
// it) or null }, with either edged: true (it edged its own pieces, each on its own feet) or
// ramps (tag to ramp) and foot(x, y) for edge().

function mushrooms(V, n) {
  const T = tone(n); const C = tint(V.cap, n); const S = MAT.cream[T]; const spot = n ? nightOf('#f4ecd8') : '#f4ecd8';
  const b = new Buf(28, 12, 3);
  const kinds = [
    ['.4.', '432', '.S.'],
    ['.44.', '4w32', '3322', '.Sg.', '.Ss.'],
    ['..443..', '.4w4332', '4433w32', '3332221', '..gSg..', '..SSs..'],
  ];
  const pal = { 4: [C[4], 'cap'], 3: [C[3], 'cap'], 2: [C[2], 'cap'], 1: [C[1], 'cap'], w: [spot, 'cap'], S: [S[4], 'stem'], s: [S[3], 'stem'], g: [S[1], 'stem'] };
  // round a ring on the ground: [middle x, feet row, size], the back ones first (smaller), the front ones over them
  for (const [x, y, k] of [[7, 4, 0], [13, 3, 1], [20, 4, 0], [2, 7, 1], [26, 7, 1], [18, 10, 1], [9, 10, 2]]) {
    const g = kinds[k]; const w = g[0].length; const h = g.length; const p = new Buf(w, h, 2);
    rows(p, 0, 0, g, pal);
    edge(p, (t) => (t === 'cap' ? C : t === 'stem' ? S : null), (xx, yy) => yy >= h, INK[T]);
    stamp(b, p, x - (w >> 1), y - h + 1);
  }
  return {
    b, edged: true, ax: 14, ay: 10, shadow: null,
    ground: (put, X, Y, x0, y0) => { // the fairy ring: a ring of darker, lusher grass round them
      const c = n ? 'rgba(6,16,22,0.34)' : 'rgba(34,76,46,0.34)';
      for (let y = -7; y <= 2; y += 1) for (let x = -17; x <= 17; x += 1) {
        const d = Math.hypot((x + 0.5) / 14.5, (y + 0.5 + 2.5) / 4);
        if (d > 0.8 && d < 1.06 && bayer(x, y) < 0.75) put(x0 + x, y0 + y, c);
      }
    },
  };
}

function birdbath(V, n) {
  const T = tone(n); const S = V.st ? tint(V.st, n) : MAT.stone[T]; const Wt = MAT.water[T]; const M = MAT.moss[T];
  const b = new Buf(14, 15, 3); const cx = 7;
  const hw = (y) => (y <= 2 ? 0 : y <= 6 ? 7 - (y - 2) ** 2 * 0.36 : y <= 11 ? 1.6 + (y === 9 ? 0.6 : 0) : y === 12 ? 2.6 : 4.2 + (y - 13) * 0.6);
  for (let y = 0; y < 15; y += 1) for (let x = 0; x < 14; x += 1) {
    const u = (x + 0.5 - cx);
    if (y <= 3) { // the basin's rim seen from a little above, the water inside it
      if (!inEll(x, y, cx, 2, 7, 2.2)) continue;
      const inner = inEll(x, y, cx, 2.2, 5.4, 1.15);
      if (inner) { b.set(x, y, y <= 1 ? Wt[n ? 1 : 2] : u < -1 ? Wt[n ? 3 : 4] : Wt[n ? 2 : 3], 'water'); continue; }
      b.set(x, y, y <= 1 ? S[u < 2 ? 4 : 3] : y === 3 ? S[pickIdx(u / 7)] : S[3], 'st');
      continue;
    }
    const w = hw(y); if (Math.abs(u) > w) continue;
    let v = cyl(u / w); if (y === 4) v -= 1.2; // under the rim's lip
    if (y >= 7 && y <= 11 && y !== 9) v -= 0.3;
    b.set(x, y, pickD(S, v, x, y), 'st');
  }
  if (!n) b.set(4, 2, Wt[5], 'water');
  else b.set(8, 2, Wt[5], 'water'); // the moon's glint in the water
  if (V.moss) for (const [x, y] of [[3, 13], [4, 13], [4, 12], [8, 14], [9, 14], [10, 13], [6, 9], [1, 3], [2, 4], [11, 3]]) b.set(x, y, M[x % 2 ? 3 : 2], 'st');
  return { b, ax: cx, ay: 14, foot: (x, y) => y > 14, ramps: { st: S, water: null }, shadow: [1, 7, 2] };
}
const pickIdx = (u) => (u < -0.5 ? 3 : u < 0.4 ? 2 : 1);

function lantern(V, n, t) {
  const T = tone(n); const F = V.fr ? tint(V.fr, n) : MAT.iron[T]; const Wd = MAT.wood[T];
  const b = new Buf(12, 24, 3);
  const flick = n ? (Math.sin(t * 7.3) + Math.sin(t * 11.1) > 0.6 ? 1 : 0) : 0;
  const G = n ? ['#ffd27a', '#ffe9a8', '#fff8dc'] : ['#c8b48e', '#e8dcc0', '#f6f0e0'];
  rows(b, 0, 0, [
    '..44........',
    '.4321.......',
    '..32fFFFFf..',
    '..32.....f..',
    '..32....fff.',
    '..32...fFFFf',
    '..32..fFFFFf',
    '..32..fagaaf',
    '..32..fgcGaf',
    '..32..fgcaaf',
    '..32..faaaaf',
    '..32..fFFFFf',
    '..32...f..f.',
    '..32........',
    '..32........',
    '..42........',
    '..32........',
    '..32........',
    '..31........',
    '..32........',
    '..32........',
    '..42........',
    '.1321.......',
    '.2321.......',
  ], {
    4: [Wd[4], 'wd'], 3: [Wd[3], 'wd'], 2: [Wd[2], 'wd'], 1: [Wd[1], 'wd'], f: [F[1], 'fr'], F: [F[3], 'fr'],
    a: [G[flick ? 1 : 0], 'glass'], g: [G[1], 'glass'], G: [G[2], 'glass'], c: [n ? G[2] : MAT.cream[T][3], 'glass'],
  });
  const c = [9, 9];
  return {
    b, ax: 2, ay: 23, foot: (x, y) => y > 23, ramps: { wd: Wd, fr: F }, bare: new Set(['glass']), shadow: [1, 4, 1.6],
    ground: n ? (put, X, Y) => { // a warm pool of light on the ground under it
      for (let y = -3; y <= 3; y += 1) for (let x = -3; x <= 21; x += 1) {
        const d = Math.hypot((x + 0.5 - c[0]) / 11.5, (y + 0.5) / 2.8); if (d >= 1) continue;
        const band = d + (bayer(x, y) - 0.5) * 0.2;
        put(X + x, Y + 23 + y, `rgba(255,204,120,${band < 0.5 ? 0.2 : band < 0.8 ? 0.12 : 0.06})`);
      }
    } : null,
    glow: n ? (put, X, Y) => { // the light round the lantern in three soft rings, and on the post's near side
      for (let y = -11; y <= 11; y += 1) for (let x = -11; x <= 11; x += 1) {
        const d = Math.hypot(x, y * 1.08) + (bayer(x, y) - 0.5) * 0.9; if (d > 11 || d < 2.2) continue;
        put(X + c[0] + x, Y + c[1] + y, `rgba(255,214,130,${((d < 4.5 ? 0.2 : d < 7.5 ? 0.11 : 0.05) * (flick ? 1.15 : 1)).toFixed(3)})`);
      }
      for (let y = 4; y < 16; y += 1) put(X + 3, Y + y, `rgba(255,190,110,${y < 13 ? 0.3 : 0.16})`);
    } : null,
  };
}

function flowers(V, n) {
  const T = tone(n); const Lf = MAT.leaf[T]; const Fl = tint(V.fl, n); const mid = n ? nightOf(V.mid) : V.mid;
  const p = new Buf(20, 12, 2);
  // a clump of leaves: a dense base and pointed blades standing up out of it
  for (let y = 7; y < 12; y += 1) for (let x = 0; x < 20; x += 1) {
    if (![[6, 11.4, 5.6, 3.6], [13.5, 11.4, 5.8, 3.8], [10, 10.6, 4, 2.6]].some(([cx, cy, rx, ry]) => inEll(x, y, cx, cy, rx, ry)) || y > 11) continue;
    p.set(x, y, pickD(Lf, 3 - (y - 7) * 0.55 - (x > 15 ? 0.5 : 0) + (h2(x >> 1, y, 5) - 0.5) * 1.2, x, y), 'leaf');
  }
  for (const [bx, h, lean] of [[2, 4, -1.6], [5, 6, -0.8], [8, 5, 0.2], [11, 6, -0.4], [14, 5, 0.9], [17, 4, 1.7], [10, 3, 1.2]]) {
    for (let k = 0; k < h; k += 1) {
      const x = Math.round(bx + (lean * k) / h); const y = 9 - k;
      p.set(x, y, k === h - 1 ? Lf[4] : Lf[3], 'leaf');
      if (k < h - 2) p.set(x + 1, y, Lf[2], 'leaf');
    }
  }
  edge(p, (t) => (t === 'leaf' ? Lf : null), (x, y) => y > 11, INK[T]);
  // flowers on stems over the leaves (no edge: small and bright, like the meadow's own)
  const heads = [[3, 2], [7, 0], [11, 2], [15, 0], [18, 3], [9, 5], [14, 4]];
  heads.forEach(([x, y], i) => {
    for (let k = y + 2; k < 8; k += 1) if (p.tag(x, k) !== 'leaf') p.set(x, k, Lf[1], 'stem');
    if (V.bell) rows(p, x - 1, y, ['.s.', 'pPp', 'ppd', 'p.d'], { s: [Lf[3], 'stem'], p: [Fl[3], 'fl'], P: [Fl[4], 'fl'], d: [Fl[1], 'fl'] });
    else if (V.cup) rows(p, x - 1, y, ['P.p', 'PmP', '.p.'], { P: [Fl[4], 'fl'], p: [Fl[2], 'fl'], m: [mid, 'fl'] });
    else rows(p, x - 1, y, ['.P.', 'pmp', '.d.'], { P: [Fl[3], 'fl'], p: [Fl[i % 3 ? 2 : 3], 'fl'], d: [Fl[1], 'fl'], m: [mid, 'fl'] });
  });
  return { b: p, edged: true, ax: 10, ay: 11, shadow: [0, 10, 2] };
}

function bench(V, n) {
  const T = tone(n); const Wd = V.wd ? tint(V.wd, n) : MAT.wood[T];
  const b = new Buf(22, 11, 3);
  rows(b, 0, 0, [
    '.34444434444444344443.',
    '.22222212222222122221.',
    '.32~~~~~~~~~~~~~~~~21.',
    '.34444434444444344441.',
    '.21~~~~~~~~~~~~~~~~21.',
    '3444443444444434444443',
    '2222222122222221222221',
    '1100000000000000000011',
    '.32~~~~~~~~~~~~~~~~21.',
    '.32~~~~~~~~~~~~~~~~21.',
    '.32~~~~~~~~~~~~~~~~21.',
  ], { 4: [Wd[4], 'wd'], 3: [Wd[3], 'wd'], 2: [Wd[2], 'wd'], 1: [Wd[1], 'wd'], 0: [Wd[0], 'wd'], '~': [HOLE, 'hole'] });
  return { b, ax: 11, ay: 10, foot: (x, y) => y > 10, ramps: { wd: Wd }, shadow: [0, 12, 2] };
}

function stones(V, n) {
  const T = tone(n); const S = V.st ? tint(V.st, n) : MAT.stone[T]; const M = MAT.moss[T]; const G = MAT.grass[T];
  const b = new Buf(30, 9, 3);
  // flat stones in a path going back to the right: [middle x, feet row, half width, half depth], the back ones first
  [[26, 4, 2.7, 1], [19.5, 5.5, 3.3, 1.2], [12, 7, 4, 1.5], [3.5, 8.5, 4.4, 1.7]].forEach(([cx, feet, rx, ry], k) => {
    const w = Math.ceil(rx * 2) + 1; const h = Math.ceil(ry * 2) + 2; const pc = w / 2; const cy = ry + 0.2;
    const p = new Buf(w, h, 2);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
      const top = inEll(x, y, pc, cy, rx, ry); const side = !top && y > cy && inEll(x, y - 1, pc, cy, rx, ry);
      if (!top && !side) continue;
      const u = (x + 0.5 - pc) / rx; const v = (y + 0.5 - cy) / ry;
      let c = side ? S[u < 0.2 ? 2 : 1] : pickD(S, 3.8 - u * 0.9 - v * 0.8 + (h2(x, y, 9 + k) - 0.5) * 0.5, x, y);
      if (V.moss && (top ? h2(x, y, 13 + k) < 0.3 && Math.abs(u) > 0.45 : h2(x, 1, 15 + k) < 0.35)) c = M[top ? 3 : 2];
      p.set(x, y, c, 'st');
    }
    edge(p, () => S, (x, y) => !p.get(x, y - 2) && y > cy, INK[T]);
    let low = 0; p.each((x, y) => { if (p.get(x, y)) low = Math.max(low, y); });
    stamp(b, p, Math.round(cx - pc), Math.round(feet) - low);
  });
  for (const [x, y] of [[8, 8], [16, 6], [23, 5], [0, 8]]) { b.set(x, y, G[2], 'grass'); b.set(x + (x % 2), y - 1, G[4], 'grass'); }
  return { b, edged: true, ax: 14, ay: 8, shadow: null };
}

function birdhouse(V, n, t, o) {
  const T = tone(n); const R = tint(V.roof, n); const B = V.body ? tint(V.body, n) : MAT.wood[T]; const Wd = MAT.wood[T];
  const b = new Buf(12, 22, 3);
  const cord = o.hang === 'branch' ? clamp(Math.round(o.cord ?? 5), 1, 30) : 0;
  for (let k = 0; k < cord; k += 1) b.set(5 + (k % 3 === 2 ? 1 : 0) * 0, k, n ? '#3a3446' : '#6a5a4e', 'cord');
  rows(b, 0, cord, [
    '.....43.....',
    '....4432....',
    '...443322...',
    '..44433322..',
    '.4443333221.',
    '443333322211',
    '.1bBbbbbbb1.',
    '..bBbbbbbd..',
    '..bBbobbbd..',
    '..bBokkobd..',
    '..bBokkobd..',
    '..bBbobbbd..',
    '..bBbpPbbd..',
    '..bBbbbbbd..',
    '.wwwwwwwwww.',
  ], {
    4: [R[4], 'roof'], 3: [R[3], 'roof'], 2: [R[2], 'roof'], 1: [R[1], 'roof'],
    B: [B[4], 'body'], b: [B[3], 'body'], d: [B[1], 'body'], k: [n ? '#0c0a12' : '#2e2030', 'body'], o: [B[1], 'body'],
    p: [Wd[2], 'body'], P: [Wd[4], 'body'], w: [Wd[2], 'base'],
  });
  return {
    b, ax: 5.5, ay: 0, foot: () => false, ramps: { roof: R, body: B, base: Wd, cord: null }, shadow: null, hang: true,
    ground: o.hang === 'branch' ? null : (put, X, Y) => { // its shadow on the bark it is nailed to
      for (let y = cord + 6; y < cord + 17; y += 1) for (let x = 2; x < 13; x += 1) if (x > 9 || y > cord + 15) put(X - 6 + x + 1, Y + y, `rgba(${SHADE[T].join(',')},0.28)`);
    },
  };
}

function pinwheel(V, n, t, o) {
  const T = tone(n); const A = tint(V.a, n); const Bc = tint(V.b, n); const Wd = MAT.wood[T];
  const frame = o.frame ?? (Math.floor((t || 0) * 6) % 2);
  const b = new Buf(13, 22, 3);
  const st = new Buf(1, 12, 2); for (let y = 0; y < 12; y += 1) st.set(0, y, Wd[y > 9 ? 2 : 3], 'wd');
  edge(st, () => Wd, (x, y) => y >= 12, INK[T]);
  stamp(b, st, 6, 9);
  // four vanes like the pinwheel quilt block: each half of a quarter of the square, folded (lighter) along its long edge; turned 45 degrees in the second frame
  const w = new Buf(11, 11, 2); const R = 4.5; const th = frame ? Math.PI / 4 : 0; const cs = Math.cos(th); const sn = Math.sin(th);
  for (let y = 0; y < 11; y += 1) for (let x = 0; x < 11; x += 1) {
    const dx = x - 5; const dy = y - 5;
    if (!dx && !dy) { w.set(x, y, n ? '#6e6880' : '#f6efe0', 'pin'); continue; }
    let u = dx * cs + dy * sn; let v = -dx * sn + dy * cs;
    for (let k = 0; k < 4; k += 1) {
      if (v >= -R - 0.2 && v <= -0.5 && u >= -0.5 && u <= -v + 0.2) {
        const C = k % 2 ? Bc : A; const f = (u + 0.5) / (-v + 0.7);
        w.set(x, y, C[f > 0.6 ? 4 : k === 1 || k === 2 ? 2 : 3], k % 2 ? 'vb' : 'va');
        break;
      }
      [u, v] = [v, -u];
    }
  }
  edge(w, (t2) => (t2 === 'va' ? A : t2 === 'vb' ? Bc : null), () => false, INK[T]);
  stamp(b, w, 1, 0);
  return { b, edged: true, ax: 6, ay: 20, shadow: [0, 3, 1.2] };
}

const BUILD = { mushrooms, birdbath, lantern, flowers, bench, stones, birdhouse, pinwheel };
function built(id, variant, night, t = 0, o = {}) {
  const V = VARIANTS[id][((variant % 3) + 3) % 3];
  const s = BUILD[id](V, night, t, o);
  const T = tone(night);
  if (!s.edged) edge(s.b, (tag) => (tag in s.ramps ? s.ramps[tag] : null), s.foot, INK[T], s.bare || null);
  return s;
}
const cellsOf = (s, fn) => s.b.each((x, y) => { const c = s.b.get(x, y); if (c) fn(x, y, c); });

/**
 * Paints decoration `id` (DECOR_IDS) in color variant 0, 1 or 2 with its anchor at [x, y]: for
 * all but the bird house the anchor is its feet, the middle of the ground row it stands on (its
 * lowest pixels sit on row y, the ink under them on y + 1, like the panel's sign posts). The bird
 * house hangs: its anchor is the point it hangs from, the top of its roof when it is nailed to a
 * trunk (o.hang 'trunk', the default) or the top of a cord o.cord pixels long tied to a branch
 * (o.hang 'branch'). o: { night, t (seconds: the pinwheel turns, the lantern flickers), frame,
 * hang, cord }. Paint it after the ground and before what stands in front of it.
 */
export function paintDecor(put, id, variant, [x, y], o = {}) {
  if (!BUILD[id]) return;
  const night = Boolean(o.night); const s = built(id, variant, night, o.t || 0, o);
  const X = Math.round(x - s.ax); const Y = Math.round(y - s.ay);
  if (s.ground) s.ground(put, X, Y, Math.round(x), Math.round(y));
  if (s.shadow) groundShadow(put, night, Math.round(x) + s.shadow[0], Math.round(y) + 0.5, s.shadow[1], s.shadow[2]);
  cellsOf(s, (cx, cy, c) => put(X + cx, Y + cy, c));
  if (s.glow) s.glow(put, X, Y);
}

/** A decoration's box round its anchor: { x, y, w, h } with x, y the top left corner's offset from the anchor (for taps and spacing). */
export function decorBox(id, variant = 0, o = {}) {
  const s = built(id, variant, false, 0, o);
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  cellsOf(s, (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
  return { x: Math.round(x0 - s.ax), y: Math.round(y0 - s.ay), w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

const SIL = '#4a3f5c';
/** A decoration's dark silhouette for the set strip on a light card, anchored like paintDecor; got: paint the decoration itself (by day, no shadow). */
export function paintDecorSilhouette(put, id, [x, y], got = false, variant = 0) {
  if (!BUILD[id]) return;
  const s = built(id, variant, false, 0, { frame: 0 });
  const X = Math.round(x - s.ax); const Y = Math.round(y - s.ay);
  cellsOf(s, (cx, cy, c) => put(X + cx, Y + cy, got ? c : SIL));
}

// ---------- the daily finds ----------

// Each find as letter rows (drawn with its bottom middle on the anchor) and its colors by day.
const FINDS = {
  acorn: { r: ['..k...', '.bCCb.', 'bcCccb', 'abbbba', '.hNnm.', '.NnNm.', '.nnmm.', '..mo..'], c: { k: '#5a3e30', a: '#5a4030', b: '#7a5a3c', c: '#9a7450', C: '#b89068', n: '#b0743c', N: '#cc8e4e', h: '#e8b070', m: '#86522e', o: '#5e3a2a' } },
  oakleaf: { r: ['...r...', '..rRr..', 'R.rRr.r', 'RRrvrrd', '.Rrvrd.', 'R.rvr.d', 'RRrvrdd', '.rrvdd.', '...v...'], c: { r: '#c05a40', R: '#d8784e', d: '#94383a', v: '#7a2a30' } },
  feather: { r: ['......wW.', '.....wWWw', '....wWsww', '...wWsww.', '..wWswd..', '.wWsdw...', '.Wsdd....', '.s.......', 's........'], c: { w: '#d8d4e2', W: '#f6f4fa', s: '#8e8aa2', d: '#b0acc2' } },
  robinegg: { r: ['.hbb.', 'hbbbb', 'bbbbd', 'bbbbd', 'bbbdd', '.dde.'], c: { h: '#e2f6f0', b: '#9cd6d0', d: '#70aab0', e: '#4e8090' } },
  snailshell: { r: ['..hhb...', '.hbbbd..', 'hbdddbd.', 'bdbhdbd.', 'bdbddbdd', '.dbbbdbd', '..dddddd'], c: { b: '#d0a272', h: '#ecc68e', d: '#8a5e44' } },
  pinecone: { r: ['..s..', '.aba.', 'bacab', 'acaca', 'bacab', 'acaca', '.bab.', '..a..'], c: { s: '#5a3634', a: '#5e3a32', b: '#8a5a42', c: '#b8845a' } },
  ladybug: { r: ['..kkk..', 'lrRkRrl', '.Rkrrk.', 'lrrkrrl', '.rkkrd.', 'l.ddd.l'], c: { k: '#2a1e2a', l: '#2a1e2a', r: '#c84e42', R: '#e8826a', d: '#8e2e36' } },
  clover: { r: ['.LL.LL.', 'LlLvLlL', '.LlvlL.', 'vvvcvvv', '.LlvlL.', 'LlLvLlL', '.LL.LL.', '...s...', '....s..'], c: { L: '#5a9e50', l: '#88c26a', v: '#3a7444', c: '#2e663e', s: '#3a7444' } },
  riverstone: { r: ['..bbbb..', '.bhbbbbd', 'bbwwwwbd', '.dddddd.'], c: { b: '#8e96ac', h: '#c4cad6', w: '#b0b8c8', d: '#646a84' } },
  mushroom: { r: ['.rRRr.', 'rRwrRr', 'rrrrwd', '.gSSg.', '..Ss..', '..Ss..'], c: { r: '#c8524a', R: '#e07a62', w: '#f4ecd8', d: '#94363c', g: '#b4a49a', S: '#efe6d2', s: '#c8bca8' } },
  beetle: { r: ['a...a', '.aha.', 'lhgbl', '.gGb.', 'lgGbl', '.gbb.', 'l.b.l'], c: { a: '#2a2436', h: '#2e3a4a', g: '#3e8a7a', G: '#8ad0b0', b: '#24525a', l: '#2a2436' } },
  mapleseed: { r: ['...sSs...', '..wsSsw..', '.wWw.wWw.', 'wWWw.wWWw', 'wWw...wWw', '.w.....w.'], c: { w: '#d0a466', W: '#ecca8c', s: '#8a5a3a', S: '#b07a4a' } },
  dandelion: { r: ['.p.p.p.', 'p.pPp.p', '.pPcPp.', 'ppcccpp', '.pPcPp.', 'p.pPp.p', '.p.s.p.', '...s...', '...s...'], c: { p: '#dcd8e6', P: '#f8f6fc', c: '#c8b890', s: '#6a9a58' } },
  twig: { r: ['.....ll.', '....lLl.', '....Ll..', '...t....', '..tt....', '.tT.....', 'tT......', 't.......'], c: { t: '#6a4234', T: '#9a6648', l: '#5a9a4e', L: '#8cc066' } },
  pebble: { r: ['.hhb.', 'hWbbd', 'bbbdd', '.ddd.'], c: { h: '#f2f0fa', W: '#ffffff', b: '#d2cee4', d: '#9690b2' } },
  berries: { r: ['..l....', '.lLl...', '..ls...', '.rs.r..', 'rRrrRr.', 'rrdrrd.', '.d..d..'], c: { l: '#4a8a46', L: '#78b060', s: '#5a6a3a', r: '#c4485e', R: '#ec8a90', d: '#86283e' } },
  walnut: { r: ['..hb...', '.bwhwb.', 'bwbhbwd', 'bbwhwbd', 'bwbhbwd', '.bwhwd.', '..ddd..'], c: { b: '#b88e60', h: '#e0bc8a', w: '#8a6444', d: '#76543a' } },
  robinfeather: { r: ['...oO', '..oOd', '..oSd', '.oSod', '.oSd.', 'o.Sd.', '.gSd.', 'ggS..', 's....'], c: { o: '#c4683e', O: '#e08c58', S: '#f2d6bc', d: '#8e4632', g: '#a8a4ba', s: '#6e6a86' } },
  moth: { r: ['.a...a.', '..a.a..', 'wWwbwWw', 'WewbweW', 'wwwbwwd', '.wd.wd.'], c: { a: '#6a5a4c', b: '#5a4a3e', w: '#c8b89e', W: '#e6dac4', e: '#8a7058', d: '#9a8670' } },
  acorncap: { r: ['..k..', 'aCCCa', 'bkkkb', '.bbb.'], c: { k: '#4a3030', a: '#7a5a3c', C: '#b89068', b: '#9a7450' } },
};
export const FIND_IDS = Object.keys(FINDS);
/** A find's size in pixels: { w, h } (it is drawn with its bottom middle on the anchor). */
export const findSize = (id) => ({ w: FINDS[id].r[0].length, h: FINDS[id].r.length });

function drawFind(put, id, [x, y], color) {
  const F = FINDS[id]; const w = F.r[0].length; const h = F.r.length;
  const X = Math.round(x) - (w >> 1); const Y = Math.round(y) - h + 1;
  F.r.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) { const c = F.c[r[i]]; if (c) put(X + i, Y + j, color(c)); } });
  return { X, Y, w, h };
}
const moonlit = (c) => mixHex(nightOf(c), c, 0.22);
const seedOf = (id) => { let s = 7; for (const ch of id) s = (s * 31 + ch.charCodeAt(0)) % 9973; return s; };

/**
 * Paints a daily find lying in the panel, its bottom middle on [x, y] (the ground row), with a
 * small contact shade and now and then a soft glint at its top corner (about once every five to
 * eight seconds for a third of a second: enough to catch an eye that is looking, not a beacon).
 * o: { night, t (seconds) }.
 */
export function paintFind(put, id, [x, y], o = {}) {
  if (!FINDS[id]) return;
  const night = Boolean(o.night);
  groundShadow(put, night, Math.round(x) + 0.5, Math.round(y) + 1.5, findSize(id).w / 2 + 0.5, 0.9, 0.16);
  const box = drawFind(put, id, [x, y], night ? moonlit : (c) => c);
  const t = o.t || 0; const s = seedOf(id); const period = 5 + (s % 4); const u = (t + (s % 13) * 0.61) % period;
  if (u > 0.36) return;
  const f = u < 0.12 ? 0 : u < 0.24 ? 1 : 0;
  const gx = box.X + box.w - 1; const gy = box.Y;
  const hi = night ? '#eef2ff' : '#ffffff'; const lo = night ? 'rgba(220,228,255,0.55)' : 'rgba(255,255,250,0.7)';
  put(gx, gy, hi);
  if (f) { put(gx - 1, gy, lo); put(gx + 1, gy, lo); put(gx, gy - 1, lo); put(gx, gy + 1, lo); }
}

const FOUND_NOT = '#4a3f5c';
/** A find for the collection row on a plain light card: a dark silhouette until it is found, then the thing itself; anchored like paintFind. */
export function paintFindSilhouette(put, id, [x, y], found = false) {
  if (!FINDS[id]) return;
  drawFind(put, id, [x, y], found ? (c) => c : () => FOUND_NOT);
}

// ---------- wish bubbles ----------

export const WISH_KINDS = ['snack', 'pat', 'hide', 'trick'];
const BUBBLE = {
  day: { paper: '#fbf8f2', shade: '#e4dcea', line: '#5a4a6a' },
  night: { paper: '#d6d6ea', shade: '#aeb0cc', line: '#1c1a30' },
  dimday: { paper: '#dcd8e2', shade: '#c8c2d2', line: '#9890a6' },
  dimnight: { paper: '#8a8aa6', shade: '#76769a', line: '#2a2840' },
};
const ICONS = {
  snack: { r: ['....gg...', '...gGg...', '..rsg....', '.rRrrrr..', 'rRhrrrrd.', 'rrRrrrrd.', 'rrrrrrdd.', '.rrrrdd..', '..dddd...'], c: { g: '#4a8a46', G: '#78b060', s: '#5a6a3a', r: '#c4485e', R: '#e2707e', h: '#f6c0c4', d: '#86283e' } },
  pat: { r: ['...o.o...', '..ohohoo.', '..ohohoho', '.oohohoho', 'ohohhhhho', 'ohhhhhhho', '.ohhhhhdo', '..ohhhdo.', '...oooo..'], c: { o: '#8a5a48', h: '#f0c8a2', d: '#d8a07e' } },
  hide: { r: ['.........', '.oo...oo.', 'oWko.oWko', 'oWko.oWko', 'LlLlLlLlL', 'lLlLlllLl', 'llllLllll', '.ddddddd.'], c: { o: '#5a4a6a', W: '#ffffff', k: '#3b2235', L: '#7ab462', l: '#4e8c48', d: '#356a3e' } },
  trick: { r: ['....s....', '...sSs...', '...sSs...', 'ssssSssss', '.sSSSSSd.', '..sSSSd..', '..sSdSd..', '.sSd.dSd.', '.sd...dd.'], c: { s: '#d8a838', S: '#f6d65e', d: '#b0782a' } },
};
/** Where a wish bubble's clear 9 x 9 inside is, for a bubble whose tail tip is at [x, y]: { x, y, w, h } in panel pixels. */
export function wishInside([x, y]) { return { x: Math.round(x) - 4, y: Math.round(y) - 20, w: 9, h: 9 }; }
const ROUND = 5;

function bubbleBody(put, B, X, Y, w, h) { // a rounded body, its top left corner at X, Y (outline included)
  for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) {
    if (!inRound(i, j, 0, 0, w, h, ROUND)) continue;
    const edge = !inRound(i - 1, j, 0, 0, w, h, ROUND) || !inRound(i + 1, j, 0, 0, w, h, ROUND) || !inRound(i, j - 1, 0, 0, w, h, ROUND) || !inRound(i, j + 1, 0, 0, w, h, ROUND);
    const sh = !edge && (!inRound(i + 2, j, 0, 0, w, h, ROUND) || !inRound(i, j + 2, 0, 0, w, h, ROUND));
    put(X + i, Y + j, edge ? B.line : sh ? B.shade : B.paper);
  }
}
function bubbleTail(put, B, x, y) { // two little bubbles stepping down to the tip at x, y, a pixel apart
  const tiny = ['.o.', 'oPo', '.o.']; const small = ['.oo.', 'oPPo', 'oPPo', '.oo.'];
  tiny.forEach((r, j) => { for (let i = 0; i < 3; i += 1) if (r[i] !== '.') put(x - 1 + i, y - 2 + j, r[i] === 'o' ? B.line : B.paper); });
  small.forEach((r, j) => { for (let i = 0; i < 4; i += 1) if (r[i] !== '.') put(x - 3 + i, y - 7 + j, r[i] === 'o' ? B.line : B.paper); });
}
const muted = (hex, B) => { const a = hexRgb(hex); const p = hexRgb(B.paper); const g = (a[0] + a[1] + a[2]) / 3; return rgbHex(...a.map((v, i) => (v * 0.35 + g * 0.65) * 0.55 + p[i] * 0.45)); };

/**
 * Paints a wish bubble over an animal: a small thought bubble whose tail tip is at [x, y] (just
 * over the animal's head), holding the wish's icon (WISH_KINDS). The snack's icon is a generic
 * berry; o.icon false leaves the 9 x 9 inside clear for the kid's own snack (wishInside gives its
 * corner). o: { night, dim (before chores: greyed), icon }. Returns the inside's box.
 */
export function paintWish(put, kind, [x, y], o = {}) {
  const B = BUBBLE[(o.dim ? 'dim' : '') + tone(o.night)];
  const inn = wishInside([x, y]);
  bubbleBody(put, B, inn.x - 3, inn.y - 3, 15, 15);
  bubbleTail(put, B, Math.round(x), Math.round(y));
  const I = ICONS[kind];
  if (I && o.icon !== false) {
    const night = Boolean(o.night);
    const col = (c) => (o.dim ? muted(c, B) : night ? mixHex(c, nightOf(c), 0.3) : c);
    I.r.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) { const c = I.c[r[i]]; if (c) put(inn.x + i, inn.y + j, col(c)); } });
  }
  return inn;
}
/** A wish's icon alone (9 x 9, no bubble) with its top left corner at [x, y]: the snack's berry stands in for a kid who drew no snack. */
export function paintWishIcon(put, kind, [x, y]) {
  const I = ICONS[kind]; if (!I) return;
  I.r.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) { const c = I.c[r[i]]; if (c) put(x + i, y + j, c); } });
}
const mixHex = (a, b, t) => { const A = hexRgb(a); const Bv = hexRgb(b); return rgbHex(...A.map((v, i) => v + (Bv[i] - v) * t)); };

/** A home's outline bitmap, as rows of letters ('.' or ' ' off) or { w, h, data } (0/1, row by row), to { w, h, on(i, j) }. */
function bitmap(m) {
  if (Array.isArray(m)) return { w: Math.max(...m.map((r) => r.length)), h: m.length, on: (i, j) => Boolean(m[j]?.[i]) && m[j][i] !== '.' && m[j][i] !== ' ' };
  return { w: m.w, h: m.h, on: (i, j) => Boolean(m.data[j * m.w + i]) };
}
/**
 * Paints a thought bubble holding a home's outline (12 to 16 pixels across: pass its pixels as a
 * small bitmap) with its tail tip at [x, y], for an animal camping by its home's ghost. o: { night,
 * dim }. Returns the bubble's box { x, y, w, h }.
 */
export function paintHomeBubble(put, outline, [x, y], o = {}) {
  const B = BUBBLE[(o.dim ? 'dim' : '') + tone(o.night)]; const m = bitmap(outline);
  const w = m.w + 6; const h = m.h + 6; const X = Math.round(x) - (w >> 1) + 1; const Y = Math.round(y) - 9 - h + 1;
  bubbleBody(put, B, X, Y, w, h);
  bubbleTail(put, B, Math.round(x), Math.round(y));
  const ink = o.dim ? B.line : o.night ? '#3a3456' : '#6a5878';
  for (let j = 0; j < m.h; j += 1) for (let i = 0; i < m.w; i += 1) if (m.on(i, j)) put(X + 3 + i, Y + 3 + j, ink);
  return { x: X, y: Y, w, h };
}

// ---------- a number over an animal ----------

const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001010010', '111101111101111', '111101111001111'];
/**
 * A small round paper badge holding a number (0 to 9), its bottom middle at [x, y]: the step of a
 * "copy me" trick the animal is showing. o: { night }. Returns its box { x, y, w, h }.
 */
export function paintNumber(put, n, [x, y], o = {}) {
  const B = BUBBLE[tone(o.night)]; const X = Math.round(x) - 5; const Y = Math.round(y) - 11;
  bubbleBody(put, B, X, Y, 11, 11);
  const g = DIGITS[Math.max(0, Math.min(9, Math.floor(n)))];
  for (let j = 0; j < 5; j += 1) for (let i = 0; i < 3; i += 1) if (g[j * 3 + i] === '1') put(X + 4 + i, Y + 3 + j, o.night ? '#1c1a30' : '#3b2235');
  return { x: X, y: Y, w: 11, h: 11 };
}

// ---------- the heart row ----------

/** A heart's size and the row's step, in panel pixels. */
export const HEART = { w: 9, h: 8, step: 11 };
const HEART_ROWS = ['.ooo.ooo.', 'ohhFoFFFo', 'ohFFFFFFo', 'oFFFFFFdo', '.oFFFFdo.', '..oFFdo..', '...odo...', '....o....'];
const HEART_COL = {
  day: { o: '#7a2a44', F: '#d8506a', h: '#f6a2ac', d: '#a83a52' },
  night: { o: '#200e1e', F: '#c04a66', h: '#e48a9c', d: '#8a2e4c' },
};
/** One heart with its top left corner at [x, y]: full (rose) or empty (a pale see-through heart in a dark line, so it reads on leaves and sky). o: { night }. */
export function paintHeart(put, [x, y], full, o = {}) {
  const C = HEART_COL[tone(o.night)];
  HEART_ROWS.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) {
    const ch = r[i]; if (ch === '.') continue;
    if (full) put(x + i, y + j, C[ch]);
    else put(x + i, y + j, ch === 'o' ? (o.night ? 'rgba(10,8,18,0.75)' : 'rgba(59,34,53,0.7)') : ch === 'h' ? 'rgba(255,240,244,0.55)' : 'rgba(255,236,242,0.32)');
  } });
}
/** A heart's own pixels: [x, y] in its box. */
const HEART_PX = HEART_ROWS.flatMap((r, j) => [...r].map((ch, i) => (ch === '.' ? null : [i, j])).filter(Boolean));
/** The pixels just outside a heart (beside or over or under one of its own), for a 1 pixel line round it: [x, y] from its box's top left. */
export const HEART_RING = (() => {
  const own = new Set(HEART_PX.map(([i, j]) => `${i},${j}`)); const ring = new Map();
  for (const [i, j] of HEART_PX) for (const [u, v] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) if (!own.has(`${u},${v}`)) ring.set(`${u},${v}`, [u, v]);
  return [...ring.values()];
})();
/** The row of five hearts, the first `n` full, its top left corner at [x, y]. o: { night, ring (a dark 1 pixel line round each, so they read over leaves and sky alike) }. */
export function paintHearts(put, [x, y], n, o = {}) {
  if (o.ring) for (let i = 0; i < 5; i += 1) for (const [u, v] of HEART_RING) put(x + i * HEART.step + u, y + v, o.night ? '#0a0812' : '#2a1830');
  for (let i = 0; i < 5; i += 1) paintHeart(put, [x + i * HEART.step, y], i < n, o);
}
/**
 * A heart popping into its place (frame 0, 1, 2: a few frames apart, then the full heart), with
 * the same top left corner as the heart: frame 0 a bigger heart, 1 the heart with a burst of
 * sparkles round it, 2 the heart with the last sparkles further out. Reaches 3 pixels past its box.
 */
export function paintHeartPop(put, [x, y], frame, o = {}) {
  const C = HEART_COL[tone(o.night)]; const sp = o.night ? '#f8e8b0' : '#fff4c0';
  if (frame === 0) {
    const big = ['.ooo...ooo.', 'ohhFo.oFFFo', 'ohhFFoFFFFo', 'ohFFFFFFFFo', 'oFFFFFFFFdo', '.oFFFFFFdo.', '..oFFFFdo..', '...oFFdo...', '....odo....', '.....o.....'];
    big.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) if (r[i] !== '.') put(x - 1 + i, y - 1 + j, C[r[i]]); });
    return;
  }
  paintHeart(put, [x, y], true, o);
  const cx = x + 4; const cy = y + 3;
  const far = frame === 1 ? 6 : 8;
  for (const [dx, dy] of [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]]) {
    const r = dx && dy ? far - 1.5 : far;
    const px = Math.round(cx + dx * r); const py = Math.round(cy + dy * r * 0.8);
    put(px, py, frame === 1 ? sp : `${sp}aa`);
    if (frame === 1 && !(dx && dy)) put(px - dx, py - dy, `${sp}99`);
  }
}

// ---------- the gift bundle ----------

const AUTUMN = pair(['#6e3438', '#984a3c', '#bc6a40', '#d68e50', '#eab070'], ['#24161e', '#38202a', '#4c2c34', '#603c40', '#74504e']);
/**
 * The gift: a bundle wrapped in a big autumn leaf (warm, so it shows on the green) and tied at
 * the top with a bow of green grass, the leaf's tip poking up out of the knot. About 13 x 12 pixels, its bottom middle on [x, y] (the
 * ground row). It wiggles now and then (two frames: upright, tipped); o: { night, t, frame, leaf (a base color) }.
 */
export function paintGift(put, [x, y], o = {}) {
  const night = Boolean(o.night); const T = tone(night);
  const t = o.t || 0; const frame = o.frame ?? ((t % 2.4) < 0.6 ? Math.floor(t * 8) % 2 : 0);
  const L = o.leaf ? tint(o.leaf, night) : AUTUMN[T]; const G = night ? MAT.leaf.night : ['#2f5a44', '#3e7a48', '#5a9a4e', '#86bc62', '#a8d07a'];
  const b = new Buf(13, 12, 2);
  for (let yy = 3; yy < 12; yy += 1) for (let xx = 0; xx < 13; xx += 1) {
    if (!inEll(xx, yy, 6.5, 8.3, 5.7, 3.9) && !(yy < 6 && xx >= 5 && xx <= 7)) continue;
    const u = (xx + 0.5 - 6.5) / 5.7; const v = (yy + 0.5 - 8.3) / 3.9;
    const flap = xx + 0.5 > 6 + (yy - 4) * 0.55; // the leaf's far half, folded over the near one
    b.set(xx, yy, pickD(L, (flap ? 2.2 : 3.1) - u * 0.8 - v * 0.9, xx, yy), 'leaf');
  }
  for (let yy = 5; yy < 12; yy += 1) { const xx = Math.floor(6 + (yy - 4) * 0.55); if (b.get(xx, yy)) b.set(xx, yy, L[4], 'leaf'); } // the folded edge, catching the light
  for (const [xx, yy] of [[3, 7], [2, 8], [4, 10]]) b.set(xx, yy, L[2], 'leaf'); // veins on the near half
  rows(b, 2, 0, ['.....l...', '....lL...', 'GG..k..GG', 'gGGgkgGGg', '.g..g..g.'], { L: [L[4], 'leaf'], l: [L[3], 'leaf'], G: [G[4], 'tie'], g: [G[2], 'tie'], k: [G[1], 'tie'] });
  edge(b, (tag) => (tag === 'leaf' ? L : tag === 'tie' ? [G[0], G[1]] : null), (xx, yy) => yy > 11, INK[T]);
  groundShadow(put, night, Math.round(x) + 0.5, Math.round(y) + 0.5, 7, 1.8);
  const X = Math.round(x) - 6; const Y0 = Math.round(y) - 11;
  b.each((xx, yy) => { const c = b.get(xx, yy); if (c) put(X + xx + (frame && yy < 7 ? 1 : 0), Y0 + yy + (frame && yy < 2 ? 1 : 0), c); }); // tipped: the top leans over
}
