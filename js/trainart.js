// The photo train's backdrop (js/phototrain.js): the sky's colors, the clouds, the far land,
// the water and the ground the animals stand on. Each is painted once into a picture, in the
// train's fine pixels, the way the lakes and the hills are: lit from the upper left, no
// outlines, far things fading into the air. The game draws these where it used to fill flat
// colors. Where things are (the far land's top line, the horizon, the ground's edges) is as
// it was, so the animals, the castle and the volcano stand where they always did.
import { h2, vnoise, clamp, rng, mix, bayer, Buf, keptCanvas } from './pixelkit.js';
import { C, mixc, lit, Pic, cloudPic, dith, steps } from './lakekit.js';
import { loopNoise } from './fieldground.js';
import { PR } from './pirateart.js';
import { SKULLROCK, FARSHIP } from './fieldart.js';

// ---------- the sky ----------

/**
 * The sky's colors from the top down: [r, g, b] for a pixel (x, y), the two colors dithered
 * into each other in 16 steps (the same every 4 pixels across, so a strip 4 wide can be tiled).
 * reach: the row where the lower color is reached.
 */
export function skyTone(top, bot, reach) {
  const band = steps([top, bot], 15);
  return (x, y) => dith(band, clamp(y / reach, 0, 1) * 15, x, y);
}

/** Four clouds of a color, shaded toward the sky above them: canvases, the largest 66 x 21. */
export function trainClouds(col, skyTop) {
  const tones = [C(col), mixc(col, skyTop, 0.1), mixc(col, skyTop, 0.24), mixc(col, skyTop, 0.4)];
  return [[58, 19], [42, 14], [66, 21], [48, 16]].map(([w, h], i) => cloudPic(w, h, 40 + i * 9, tones, 0.4).canvas());
}

// ---------- the far land ----------

/**
 * Zion's great walls: how high one row of them (0: far off, 1: near) stands at world x. Sheer blocks
 * with flat, broken tops and gaps between; in the Narrows they stand close and very tall.
 */
function cliffTop(kind, wx, row) {
  const slot = kind === 'narrows'; const cell = row ? (slot ? 120 : 210) : (slot ? 90 : 128);
  const lo = row ? (slot ? 84 : 58) : (slot ? 96 : 52); const hi = row ? (slot ? 116 : 104) : (slot ? 122 : 86);
  let best = row ? 12 + Math.sin(wx / 37) * 3 : slot ? 60 : 24 + Math.sin(wx / 53) * 6; const i0 = Math.floor(wx / cell);
  for (let i = i0 - 1; i <= i0 + 1; i += 1) {
    if (row && !slot && h2(i, 13) < 0.3) continue; // a gap: the valley opens up
    const w = cell * (0.55 + 0.4 * h2(i, 11 + row)); const x0 = i * cell + (cell - w) * h2(i, 17 + row); const e = Math.min(wx - x0, x0 + w - wx); if (e < -16) continue;
    const h = lo + (hi - lo) * h2(i, 14 + row); const step = h2(Math.floor((wx - x0) / 17), i, 5) * 9;
    best = Math.max(best, e < 0 ? 12 + (16 + e) * 1.1 : Math.min(h - step, h * 0.72 + e * 4) + Math.sin(wx / 5) * 0.7);
  }
  return best;
}

/** Far land that stands in the open sea: the evening islands, the low green Florida Keys, and the pirates' islands. */
export const seaLand = (kind) => kind === 'islands' || kind === 'keys' || kind === 'buccaneer';

/** How high the far land stands over the horizon at world x (fine pixels); null: open sea (islands). */
export function farTop(kind, wx) {
  if (kind === 'peaks') return 46 + Math.abs(((wx * 0.9) % 180) - 90) * 0.55 + Math.sin(wx / 23) * 6;
  if (kind === 'craters') return 18 + Math.sin(wx / 40) * 6 + Math.sin(wx / 13) * 2;
  if (kind === 'islands') { const isl = Math.sin(wx / 37) * 1.3 + Math.sin(wx / 11) * 0.15 - 0.75; return isl <= 0 ? null : 3 + isl * 34; }
  if (kind === 'keys') { const isl = Math.sin(wx / 61) * 1.1 + Math.sin(wx / 23) * 0.35 - 0.35; return isl <= 0 ? null : 3 + Math.min(1, isl * 2.2) * 8 + Math.abs(Math.sin(wx / 7)) * 2.4; } // low green mangrove keys
  if (kind === 'buccaneer') { const isl = Math.sin(wx / 71) * 1.15 + Math.sin(wx / 27 + 1) * 0.4 - 0.45; return isl <= 0 ? null : 3 + Math.min(1, isl * 1.6) * 9 + Math.max(0, isl - 0.35) * 24 + Math.abs(Math.sin(wx / 9)) * 2.6; } // jungle islands with a hill in the middle
  if (kind === 'reef') return 24 + Math.abs(Math.sin(wx / 9)) * 7 + Math.sin(wx / 31) * 8;
  if (kind === 'volcano') { const d = Math.abs((((wx % 760) + 760) % 760) - 380); return Math.max(16 + Math.sin(wx / 23) * 5, 112 - d * 0.62); }
  if (kind === 'jungle') return 36 + Math.abs(Math.sin(wx / 11)) * 9 + Math.abs(Math.sin(wx / 29)) * 9;
  if (kind === 'spires') { const cell = Math.floor(wx / 46); const d = Math.abs((((wx % 46) + 46) % 46) - 23); return 14 + Math.sin(wx / 30) * 4 + (h2(cell, 3) > 0.4 ? Math.max(0, 40 + h2(cell, 4) * 60 - d * 5) : 0); }
  if (kind === 'cliffs' || kind === 'narrows') return Math.max(cliffTop(kind, wx, 0), cliffTop(kind, wx, 1));
  return 26 + Math.sin(wx / 47) * 10 + Math.sin(wx / 17) * 4;
}
/** The nearer of the far land's two ridges: how high its top is at world x. */
const nearTop = (hgt, wx) => hgt * 0.45 + 6 + Math.sin(wx / 29) * 3;

/** The far land is painted in stretches this wide; up: rows over the horizon, down: under it. */
export const FAR = { per: 256, up: 128, down: 80 };
const ROCK = new Set(['peaks', 'craters', 'volcano', 'spires', 'islands']);
const SNOW = [[255, 255, 255], [238, 243, 250], [213, 224, 238], [185, 200, 220]];
const SPRINKLES = ['#ff6b6b', '#ffd43b', '#4dabf7', '#ffffff', '#b197fc'].map(C);

/**
 * One stretch of the far land (th: the map's theme; kind: th.far; cell: which stretch). Two
 * ridges: the farther one hazier and fading behind the nearer one's top. Rock (peaks, cones,
 * spires) shows its lit and its shaded faces and the gullies running down them; woods show
 * the tree tops.
 */
export function paintFarCell(th, kind, cell) {
  if (kind === 'cliffs' || kind === 'narrows') return paintCliffs(th, kind, cell);
  const { per, up, down } = FAR; const p = new Pic(per, up + down);
  const air = C(th.sky[1]); const thin = th.stars ? 0.3 : 1;
  const isles = seaLand(kind); const rock = ROCK.has(kind); const candy = kind === 'candy';
  const tones = (c, haze) => [lit(c, 0.22), lit(c, 0.11), C(c), lit(c, -0.09), lit(c, -0.18)].map((t) => mixc(t, air, haze * thin));
  // each ridge in four strengths of haze
  const HZ0 = [0.06, 0.15, 0.25, 0.36].map((k) => tones(th.hills[0], k));
  const HZ1 = [0, 0.05, 0.1, 0.16].map((k) => tones(th.hills[1], k));
  const snowHz = [0.04, 0.1, 0.18, 0.28].map((k) => SNOW.map((t) => mixc(t, air, k)));
  const sea = isles && th.water ? mixc(th.water[0], th.sky[1], 0.35) : null;
  const base = isles ? up - 3 : up; // (the islands stand in the sea, 3 rows over the horizon)
  const top0 = (wx) => farTop(kind, wx);
  const top1 = (wx) => { const h = farTop(kind, wx); return h === null ? null : isles ? h * 0.4 : nearTop(h, wx); };
  // which way the land faces k rows below its top: 1 toward the light (it rises to the right),
  // -1 away. The line between the two wanders down from each top, as a mountain's ridge does.
  const face = (f, wx, k, gain) => {
    const at = wx - (k * 0.22 + Math.sin(k * 0.4 + 2) * 1.8 + (h2(k >> 2, 3, 6) - 0.5) * 3);
    return clamp((((f(at + 3) ?? 0) - (f(at - 3) ?? 0)) / 6) * gain, -1, 1);
  };
  // rock: a face in the light, a face in shade, gullies running down both
  const rockTone = (L, wx, j, k) => 2 - L * 1.6 + (h2(Math.floor((wx + k * (L >= 0 ? 0.6 : -0.6)) / 3), 9, 5) < 0.2 ? 0.9 : 0) + (vnoise(wx, j, 7, 3) - 0.5) * 0.5;
  // woods: clumps of tree tops, light, mid and dark, lighter along the top
  const woodTone = (L, wx, j, k, hgt) => {
    if (k === 0) return 0;
    const n = vnoise(wx * 1.1, j * 2.2, 5, 3) + (k < 4 ? 0.22 : 0) - 0.25 * (k / Math.max(8, hgt)) + L * 0.1;
    return n > 0.62 ? 1 : n < 0.34 ? 3.6 : 2;
  };
  for (let u = 0; u < per; u += 1) {
    const wx = cell * per + u; const hgt = top0(wx);
    if (hgt === null) continue;
    const wood = !rock && !candy;
    const bump = wood && !th.snow ? Math.round(h2(wx >> 1, 7, 2) * 1.6) : 0; // tree tops along the crest
    const y0 = base - Math.round(hgt) - bump; const y1 = isles ? base - Math.round(hgt * 0.4) : up - Math.round(top1(wx));
    const end = isles ? base : up + down;
    const snowLine = kind === 'peaks' ? base - hgt + 14 + Math.sin(wx / 7) * 3 + (h2(wx >> 1, 3, 6) - 0.5) * 4 : -1;
    const icing = candy ? 2 + Math.round(Math.abs(Math.sin(wx / 5)) * 2) : th.snow && kind !== 'peaks' ? 2 + Math.round(h2(wx >> 2, 5, 8) * 1.4) : 0;
    const h1 = y1 < end ? up - y1 : 1;
    for (let j = Math.max(0, y0); j < end; j += 1) {
      if (j < y1) { // the farther ridge: hazier toward the nearer one's top
        const k = j - y0; const hv = 3 * clamp(1 - (y1 - j) / 46, 0, 1); const L = face(top0, wx, k, 2);
        const hz = dith(HZ0, hv, u, j + 2);
        if (j < snowLine + (L < 0 ? -3 : 2) || (kind === 'peaks' && j < snowLine + 14 && h2(Math.floor((wx + k * (L >= 0 ? 0.6 : -0.6)) / 3), 9, 5) > 0.74)) p.set(u, j, dith(dith(snowHz, hv, u, j + 2), 1.4 - L * 1.4 + (vnoise(wx, j, 6, 4) - 0.5) * 0.7, u, j));
        else if (k < icing) p.set(u, j, dith(snowHz, hv, u, j)[k >= icing - 1 && candy ? 2 : 0]);
        else if (candy && h2(wx, j, 11) > 0.988) p.set(u, j, SPRINKLES[Math.floor(h2(wx, j, 12) * SPRINKLES.length)]);
        else p.set(u, j, dith(hz, candy ? 2 - L * 1.2 + (vnoise(wx, j, 12, 3) - 0.5) * 1.2 : wood ? woodTone(L, wx, j, k, hgt) : rockTone(L, wx, j, k), u, j));
      } else { // the nearer ridge
        const k = j - y1; const hv = 3 * clamp(1 - (up - j) / 30, 0, 1); const L = face(top1, wx, k, 2.6);
        const hz = dith(HZ1, hv, u, j + 2);
        if (candy && h2(wx, j, 13) > 0.99) p.set(u, j, SPRINKLES[Math.floor(h2(wx, j, 14) * SPRINKLES.length)]);
        else p.set(u, j, dith(hz, candy ? 2 - L * 1.2 + (vnoise(wx, j, 12, 6) - 0.5) * 1.2 - (k < 1 ? 1.5 : 0) : wood ? woodTone(L, wx, j + 31, k, h1) : rockTone(L, wx, j + 31, k) - (k < 1 ? 1 : 0), u, j));
      }
    }
    // an island on the evening sea: a light line where it meets the water, and its dark mirror below
    if (sea) {
      p.set(u, base - 1, mixc(th.hills[1], [255, 240, 210], 0.35));
      const deep = Math.round(hgt * 0.45);
      for (let k = 0; k < deep; k += 1) if ((k + (h2(wx >> 2, k, 3) > 0.5 ? 1 : 0)) % 3 !== 2 && h2(wx >> 1, k, 4) > k / (deep * 1.3)) p.set(u, base + k, mixc(sea, th.hills[1], 0.42 - (k / deep) * 0.25));
    }
  }
  return p;
}

/**
 * Zion's walls, one stretch: Navajo sandstone, cream on top and red below, the cream running down
 * in tongues; dark streaks where rain ran down, upright cracks, thin lines of old dunes, pines on the
 * rims and cottonwoods at the foot. The far row is hazed toward the sky.
 */
function paintCliffs(th, kind, cell) {
  const { per, up, down } = FAR; const p = new Pic(per, up + down); const air = th.sky[1]; const snow = th.snow;
  const red = ['#5a2834', '#7e3a3c', '#a44e42', '#c06a50', '#d68a66', '#e8ac86'].map(C); const cream = ['#b08c7c', '#cbab90', '#e2c8a6', '#f3e2c4', '#fdf5e2'].map(C); const wood = (th.leaf ? [lit(th.leaf[0], -0.4), lit(th.leaf[0], -0.2), C(th.leaf[0]), lit(th.leaf[0], 0.25)] : ['#2c5440', '#437848', '#649a4c', '#98c060'].map(C));
  const haze = (cs, k) => cs.map((c) => mixc(c, air, k));
  const rows = [{ red: haze(red, 0.42), cream: haze(cream, 0.34), wood: haze(wood, 0.38) }, { red, cream, wood }];
  for (let u = 0; u < per; u += 1) {
    const wx = cell * per + u;
    for (const row of [0, 1]) {
      const at = (x) => cliffTop(kind, x, row); const h = Math.round(at(wx)); const S = rows[row]; const y0 = up - h; const s0 = 40 * row;
      const turn = clamp((at(wx + 4) - at(wx - 4)) / 26, -1, 1);
      const fold = vnoise(wx, 3, 13, s0 + 2) * 0.6 + vnoise(wx, 3, 4, s0 + 3) * 0.4; const crack = h2(wx, 9, s0) < 0.045;
      const tongue = 0.34 + 0.16 * (vnoise(wx, 0, 22, s0 + 4) - 0.5) + 0.26 * (vnoise(wx, 0, 5, s0 + 5) - 0.5); const wet = vnoise(wx, 0, 4, s0 + 6) > 0.7;
      const talus = 9 + 5 * vnoise(wx, 0, 16, s0 + 7); // fallen rock and trees at its foot
      for (let y = Math.max(0, y0); y < up + down; y += 1) {
        const k = y - y0; const t = k / Math.max(30, h);
        if (h < 34 || y > up - talus) { // the wooded foot
          const n = vnoise(wx * 1.1, y * 1.8, 6, s0 + 8) + (k < 3 && h < 34 ? 0.15 : 0); const c = S.wood[n > 0.62 ? 3 : n > 0.46 ? 2 : n > 0.3 ? 1 : 0];
          p.set(u, y, snow && n > 0.56 ? C('#eef3fa') : c); continue;
        }
        if (k < 2 && vnoise(wx, 0, 6, s0 + 9) > 0.52) { p.set(u, y, snow ? C('#ffffff') : S.wood[k ? 0 : 1]); continue; } // pines on the rim
        if (snow && k < 4) { p.set(u, y, C('#f4f8fd')); continue; }
        const isCream = t < tongue; const band = isCream ? S.cream : S.red;
        let v = (isCream ? 2.7 : 2.9) - turn * -1.4 + (fold - 0.5) * 3.2 - (k < 3 ? -0.9 : 0);
        if (crack && k > 5) v -= 1.6; if (wet && t < 0.75) v -= 1.1;
        if ((k + Math.round(6 * vnoise(wx, 0, 40, s0 + 10))) % 17 < 1) v -= 0.9;
        p.set(u, y, dith(band, clamp(v, 0, band.length - 1), u, y));
      }
    }
  }
  return p;
}

// ---------- the ground and the water ----------

/**
 * The middle ground, where the animals stand: g = the theme's ground colors. A picture P wide
 * that joins itself left to right (it goes by with the animals), `rows` tall from the light
 * line along its top: a paler upper bank whose edge wanders, then the field down to the track.
 */
export function paintTrainGround(g, rows, P = 512) {
  const p = new Pic(P, rows); const N = loopNoise(P);
  const g0 = C(g[0]); const g1 = C(g[1]);
  const A = [lit(g0, 0.1), lit(g0, 0.04), g0, lit(g0, -0.06)];
  const B = [lit(g1, 0.09), lit(g1, 0.03), g1, lit(g1, -0.07), lit(g1, -0.13)];
  const rim = [lit(g0, 0.42), lit(g0, 0.25)];
  for (let x = 0; x < P; x += 1) {
    const edge = 18 + (N(x, 0, 42, 2) - 0.5) * 9 + (N(x, 0, 10, 3) - 0.5) * 3;
    for (let k = 0; k < rows; k += 1) {
      if (k < 2) { p.set(x, k, rim[N(x, 0, 14, 1) > 0.62 && k === 0 ? 0 : 1]); continue; }
      const d = k - edge;
      if (d < 0) p.set(x, k, dith(A, 1.6 + (N(x, k * 2.2, 26, 4) - 0.5) * 2.6 - (k < 5 ? 0.5 : 0), x, k));
      else p.set(x, k, dith(B, 1.7 + (N(x, k * 2.2, 34, 5) - 0.5) * 2.4 + (d < 2 ? 1.6 : 0) + Math.min(0.8, d / 60), x, k));
    }
  }
  return p;
}

/**
 * The water between the far shore and the near one: w = its three colors from far to near,
 * dithered into each other; the far land mirrored darkly along its top; short still ripples,
 * more of them far off. W x rows; `span` rows from the far shore to the near one.
 */
export function paintTrainWater(w, far, W, rows, span) {
  const p = new Pic(W, rows); const band = steps(w, 4);
  const dark = mixc(w[0], far, 0.4);
  for (let j = 0; j < rows; j += 1) {
    const k = clamp(j / span, 0, 1);
    for (let x = 0; x < W; x += 1) {
      let c = dith(band, clamp(k * 3 - 0.4, 0, 2) * 4, x, j);
      if (j < 7 && h2(x >> 2, j, 2) > j / 8) c = mixc(c, dark, 0.75 - j * 0.07); // the far shore in the water
      else if (h2(x >> 3, j, 5) > 0.93 + k * 0.05 && (j & 1)) c = lit(c, 0.12);
      p.set(x, j, c);
    }
  }
  for (let x = 0; x < W; x += 1) if (h2(x >> 2, 0, 9) > 0.35) p.set(x, 0, lit(w[0], 0.3)); // a pale line along the far shore
  return p;
}

// ---------- the Florida Keys' own scenery ----------
// Painted once each (four of every kind) and drawn as pictures: mangroves on their arched
// roots, coconut palms, sea grapes, coral rock full of holes, sea oats, driftwood, a pastel
// conch house, a key lime tree, a queen conch and the dock pilings the pelicans sit on.

const K = {
  leaf: ['#17443c', '#1f5c44', '#2c7a4a', '#459850', '#6cb658', '#a0d468'],
  mang: ['#16382f', '#1f4e3c', '#2f6c46', '#4b8c4e', '#74ae5a', '#a8d070'],
  root: ['#42262e', '#6a3c3a', '#925848', '#b87a5c', '#d8a07c'],
  wood: ['#4a3440', '#6e5050', '#927062', '#b4927c', '#d2b498', '#ead4b6'],
  rock: ['#6e5f74', '#94838c', '#baa8a4', '#d8c8b8', '#eee2cc', '#fbf4e2'],
};
const HOUSES = [['#c8607a', '#f08a9a', '#ffb4b4', '#ffd6cc'], ['#3a9aa0', '#66c4bc', '#98e0d0', '#c8f4e0'], ['#c89a3a', '#f0c45a', '#ffe08a', '#fff2bc'], ['#7a6ab8', '#a08ed8', '#c4b4f0', '#e2d8fc']];

/** A leafy lump at cx, cy: clumps of leaves lit from the upper left. t: six greens, dark to light. */
function leafLump(b, cx, cy, rx, ry, t, seed) {
  b.fill(Math.floor(cx - rx), Math.floor(cy - ry), Math.ceil(rx * 2) + 1, Math.ceil(ry * 2) + 1, (x, y) => {
    const u = (x - cx) / rx; const v = (y - cy) / ry; const wob = (vnoise(x, y, 3.5, seed) - 0.5) * 0.45;
    if (u * u + v * v > 1 + wob) return null;
    const l = 2.6 - (u * 0.75 + v * 1.15) * 1.25 + (vnoise(x, y, 3, seed + 4) - 0.5) * 2.6 + (bayer(x, y) - 0.5) * 0.7;
    return t[clamp(Math.round(l), 0, 5)];
  }, 'leaf');
}
/** A line w wide with a light left (or top) side. */
function limb(b, x0, y0, x1, y1, w, t, tag, bow = 0) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.6)); const flat = Math.abs(x1 - x0) > Math.abs(y1 - y0);
  for (let i = 0; i <= n; i += 1) {
    const k = i / n; const x = x0 + (x1 - x0) * k + Math.sin(k * Math.PI) * bow; const y = y0 + (y1 - y0) * k;
    for (let j = 0; j < w; j += 1) { const c = t[clamp(Math.round(3 - (j / Math.max(1, w - 1)) * 2), 0, t.length - 1)]; if (flat) b.set(x, y + j - w / 2, c, tag); else b.set(x + j - w / 2, y, c, tag); }
  }
}
const KEYS_ART = {
  mangrove(b, r, v) { // red mangrove: a round crown standing on arched stilt roots
    const cx = 36; const f = 57; const top = 17 + (v % 2) * 3;
    for (const [dx, h] of [[-25, 17], [25, 18], [-16, 21], [17, 22], [-7, 16], [8, 17]]) {
      const n = 60; const y0 = f - h;
      for (let i = 0; i <= n; i += 1) { // out from the trunk, over the top of the arch, straight down into the mud
        const k = i / n; const x = cx + dx * Math.sin(k * Math.PI / 2); const y = y0 - 3 * Math.sin(k * Math.PI) + h * k ** 3;
        const far = Math.abs(dx) < 10; b.set(x, y, K.root[far ? 1 : dx < 0 ? 3 : 2], 'root'); b.set(x + 1, y, K.root[far ? 0 : 1], 'root');
      }
    }
    limb(b, cx, f - 16, cx, top + 6, 5, K.root, 'root', 2); limb(b, cx, top + 20, cx - 13, top + 8, 3, K.root, 'root'); limb(b, cx, top + 22, cx + 14, top + 9, 3, K.root, 'root');
    for (const [x, y, rx, ry] of [[cx + 17, top + 7, 13, 9], [cx - 18, top + 6, 13, 9], [cx + 6, top - 3, 16, 11], [cx - 8, top + 1, 15, 11], [cx + 4, top + 10, 11, 6]]) leafLump(b, x + (r() - 0.5) * 3, y, rx, ry, K.mang, v * 7 + x);
    for (let i = 0; i < 5; i += 1) { const x = cx - 22 + i * 11; const y = top + 12 + Math.round(r() * 2); b.rect(x, y, 1, 5, '#8ab84e', 'root'); } // the long seeds that hang from it
  },
  palm(b, r, v) { // a coconut palm, leaning with the sea wind
    const f = 91; const lean = [9, -8, 5, -11][v]; const tx = 36 + lean; const ty = 24 + (v % 2) * 5;
    const fr = [[-2.9, 25], [-0.2, 25], [-2.45, 25], [-0.7, 25], [-1.95, 20], [-1.2, 20], [2.85, 20], [0.3, 20]];
    fr.forEach(([a, L], i) => {
      const tone = i < 2 ? 2 : i > 5 ? 1 : 3; const ax = Math.cos(a) * L; const ay = Math.sin(a) * L * 0.75;
      for (let s = 0; s <= 1; s += 0.012) {
        const x = tx + ax * s; const y = ty + ay * s + s * s * L * 0.62; const drop = Math.round(6 * Math.sin(Math.PI * Math.min(1, s * 0.86 + 0.1)));
        for (let k = 1; k <= drop; k += 1) if (Math.round(x + k * Math.sign(ax) * 0.4) % 3 !== 0 || k < 3) b.set(x + k * Math.sign(ax) * 0.45, y + k, K.leaf[clamp(tone - (k > drop - 2 ? 1 : 0), 0, 5)], 'leaf');
        b.set(x, y, K.leaf[Math.min(5, tone + (ax < 0 ? 2 : 1))], 'leaf');
      }
    });
    for (let y = ty; y <= f; y += 1) {
      const k = (f - y) / (f - ty); const x = 36 - lean * 0.2 + lean * 1.2 * k ** 1.6; const w = k < 0.07 ? 7 : k < 0.14 ? 5 : 4;
      for (let j = 0; j < w; j += 1) b.set(x - w / 2 + j, y, K.wood[(y - f) % 5 === 0 ? 1 : j < w * 0.4 ? 4 : j < w * 0.75 ? 3 : 2], 'root');
    }
    for (const [dx, dy] of [[-5, 5], [1, 6], [-2, 8]]) { b.rect(tx + dx, ty + dy, 4, 4, '#7a9a3a', 'nut'); b.set(tx + dx, ty + dy, '#c8d86a'); b.set(tx + dx + 3, ty + dy + 3, '#4e6a2e'); }
  },
  seagrape(b, r, v) { // round flat leaves like plates, some red, and hanging green grapes
    limb(b, 22, 26, 16, 14, 2, K.root, 'root'); limb(b, 22, 26, 29, 13, 2, K.root, 'root');
    leafLump(b, 21, 17, 17, 10, K.leaf.slice(0, 3).concat(K.leaf.slice(0, 3)), v);
    for (let i = 0; i < 30; i += 1) {
      const a = r() * 6.28; const q = Math.sqrt(r()); const x = Math.round(21 + Math.cos(a) * q * 16); const y = Math.round(15.5 + Math.sin(a) * q * 9.5);
      const l = clamp(Math.round(3.4 - (x - 21) / 16 - (y - 15) / 7), 2, 5); const c = r() < 0.12 ? ['#a03a3a', '#d8603e'] : [K.leaf[l - 1], K.leaf[l]];
      b.rect(x - 1, y - 2, 4, 5, c[0], 'leaf'); b.rect(x - 2, y - 1, 6, 3, c[0], 'leaf'); b.rect(x - 1, y - 2, 3, 3, c[1], 'leaf'); b.set(x + 1, y, c[0]);
    }
    for (const x of [13, 27]) for (let k = 0; k < 7; k += 1) { b.rect(x + (k % 2), 17 + k, 2, 1, k % 3 ? '#a8c85a' : '#d8e88a', 'leaf'); }
  },
  reefrock(b, r, v) { // old coral rock: pale, lumpy and full of holes
    b.fill(0, 0, 36, 20, (x, y) => {
      const u = (x - 17.5) / 16; const h = Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 2.6)) * 15 + (vnoise(x, 1, 5, v) - 0.5) * 6;
      if (Math.abs(u) > 1 || y < 19 - h) return null;
      const l = 4.6 - (y - (19 - h)) * 0.2 - u * 0.9 + (vnoise(x, y, 3, v + 2) - 0.5) * 2 + (bayer(x, y) - 0.5) * 0.6;
      return K.rock[clamp(Math.round(l), 1, 5)];
    }, 'rock');
    for (let i = 0; i < 9; i += 1) { const x = 5 + Math.round(r() * 24); const y = 7 + Math.round(r() * 9); if (!b.get(x, y) || !b.get(x + 1, y - 2)) continue; b.rect(x, y, 2, 2, K.rock[0], 'rock'); b.set(x + 1, y + 2, K.rock[5], 'rock'); }
    const sx = 23 - v * 3; if (b.get(sx, 13)) for (const [x, y] of [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2], [1, 3], [3, 1], [-1, 1]]) b.set(sx + x, 10 + y, (x + y) % 2 ? '#a88a78' : '#8a6e6e', 'rock'); // a fossil brain coral
  },
  seaoats(b, r) { // sea oats: thin blades with heavy golden heads that nod in the wind
    for (let i = 0; i < 15; i += 1) {
      const x0 = 8 + i * 1.3 + r() * 2; const h = 13 + r() * 14; const bow = 3 + r() * 7;
      for (let k = 0; k <= h; k += 1) b.set(x0 + bow * (k / h) ** 2, 33 - k, i % 3 ? '#7a9a4a' : k < h / 2 ? '#4e7a42' : '#a8bc5e', 'oat');
      if (i % 3 === 0) for (let k = 0; k < 9; k += 1) { const x = x0 + bow + k * 0.55; const y = 33 - h - 3 + k * 1.1; b.rect(x, y, 2, 1, k % 2 ? '#e8c87a' : '#c89a4e', 'oat'); b.set(x - 1 + (k % 2) * 3, y, '#f6e2a4', 'oat'); }
    }
  },
  driftwood(b, r, v) { // a silver log the sea brought in
    limb(b, 2, 14, 40, 11, 7, K.wood, 'root'); limb(b, 28, 9, 34, 2, 3, K.wood, 'root'); limb(b, 10, 10, 6, 5, 2, K.wood, 'root');
    for (let i = 0; i < 6; i += 1) { const x = 5 + Math.round(r() * 26); b.rect(x, 11 + (i % 3), 5, 1, K.wood[i % 2 ? 1 : 2], 'root'); }
    b.rect(38, 8, 3, 6, K.wood[5], 'root'); b.rect(39, 10, 1, 2, K.wood[2], 'root');
    if (v % 2) for (const [x, y] of [[17, 9], [19, 10], [16, 11]]) { b.set(x, y, '#f8f0e4', 'root'); b.set(x + 1, y, '#c8b4b0', 'root'); } // barnacles
  },
  conchhouse(b, r, v) { // a wooden conch house up on posts: a tin roof, white trim, shutters and a porch
    const h = HOUSES[v]; const W = ['#a8a8c8', '#d8dcec', '#ffffff']; const T = ['#5a6a86', '#7c90a8', '#a2b6c6', '#c6d6de', '#e6f0f2'];
    for (let x = 6; x < 72; x += 12) b.rect(x, 52, 3, 7, K.rock[x % 24 ? 2 : 1], 'post');
    b.rect(8, 22, 62, 29, h[1], 'wall'); for (let y = 23; y < 51; y += 3) b.rect(8, y, 62, 1, h[2], 'wall'); b.rect(8, 22, 62, 4, h[0], 'wall'); b.rect(62, 26, 8, 25, mix(h[1], h[0], 0.6), 'wall');
    b.fill(2, 4, 74, 20, (x, y) => { const half = 13 + (y - 4) * 1.3; const u = x - 39; if (Math.abs(u) > half) return null; return y > 21 ? T[0] : (x + 1) % 5 === 0 ? T[1] : T[clamp(Math.round(3.4 - u / 22 - (y - 4) * 0.05 + (bayer(x, y) - 0.5)), 1, 4)]; }, 'roof');
    b.fill(29, 2, 22, 14, (x, y) => { const u = Math.abs(x - 39.5); return u > (y - 2) * 0.95 ? null : u > (y - 2) * 0.95 - 2 ? W[2] : h[2]; }, 'wall'); b.rect(37, 9, 5, 5, '#5a7fb0', 'wall'); b.rect(37, 9, 2, 2, '#c8ecfa', 'wall');
    for (const x of [13, 51]) { b.rect(x - 1, 29, 12, 13, W[2], 'wall'); b.rect(x + 2, 30, 6, 11, '#4e78ac', 'wall'); b.rect(x + 2, 30, 3, 5, '#a8dcf4', 'wall'); b.rect(x + 2, 35, 6, 1, W[2], 'wall'); for (const q of [x, x + 8]) for (let y = 30; y < 41; y += 1) b.rect(q, y, 2, 1, y % 2 ? '#2e7a78' : '#54a89c', 'wall'); }
    b.rect(32, 28, 14, 23, W[2], 'wall'); b.rect(34, 30, 10, 21, '#c8584e', 'wall'); b.rect(35, 32, 3, 7, '#e88470', 'wall'); b.rect(40, 32, 3, 7, '#e88470', 'wall'); b.set(42, 42, '#ffe08a', 'wall');
    for (const x of [4, 24, 52, 72]) { b.rect(x, 24, 2, 27, W[2], 'post'); b.set(x + 1, 30, W[0]); }
    for (const [x0, x1] of [[6, 24], [54, 72]]) { b.rect(x0, 43, x1 - x0, 1, W[2], 'post'); for (let x = x0 + 1; x < x1; x += 3) b.rect(x, 44, 1, 7, W[1], 'post'); }
    b.rect(2, 51, 74, 2, W[1], 'post'); b.rect(2, 53, 74, 1, W[0], 'post');
    b.rect(32, 54, 14, 2, W[2], 'post'); b.rect(30, 57, 18, 2, W[1], 'post');
  },
  keylime(b, r, v) { // a small thorny tree full of little yellow-green limes
    limb(b, 22, 44, 21, 20, 4, K.root, 'root', 1); limb(b, 21, 28, 12, 18, 2, K.root, 'root'); limb(b, 21, 27, 31, 18, 2, K.root, 'root');
    for (const [x, y, rx, ry] of [[32, 18, 10, 8], [11, 17, 10, 8], [22, 11, 14, 10], [21, 20, 11, 7]]) leafLump(b, x, y, rx, ry, K.leaf, v * 5 + x);
    for (let i = 0; i < 13; i += 1) { const a = i * 2.4; const q = Math.sqrt((i + 0.5) / 13); const x = Math.round(21 + Math.cos(a) * q * 16); const y = Math.round(15 + Math.sin(a) * q * 9); b.rect(x, y, 3, 3, '#c0dc3e', 'leaf'); b.set(x, y, '#f4ff9a', 'leaf'); b.set(x + 2, y + 2, '#7a9a2a', 'leaf'); }
    for (const x of [15, 28]) { b.rect(x, 43, 3, 2, '#d0e04a', 'root'); }
  },
  conch(b) { // a queen conch: a spiky tan spire and a wide pink lip
    b.fill(0, 0, 18, 13, (x, y) => { const u = x - 3; const top = 7 - Math.min(u, 7) * 0.75 + Math.max(0, u - 9) * 0.6 + (x % 3 === 0 ? -1 : 0); return u < 0 || u > 13 || y < top || y > 12 - Math.max(0, 4 - u) * 0.8 ? null : ['#a86a4a', '#d89a6a', '#f4cc98', '#fff0cc'][clamp(Math.round(2.6 - (y - top) * 0.3), 0, 3)]; }, 'shell');
    b.fill(7, 6, 10, 7, (x, y) => { const e = ((x - 11.5) / 4.6) ** 2 + ((y - 9.5) / 3) ** 2; return e > 1 ? null : e > 0.55 ? '#ffd0c4' : y > 9 ? '#f08a8e' : '#d85a72'; }, 'shell');
  },
  piling(b, r, v) { // dock pilings, tied together with rope, white where the gulls and pelicans sit
    for (const [x, y, w] of [[7, 13 + v * 2, 6], [23, 9, 7], [15, 0, 8]]) {
      b.fill(x, y, w, 66 - y, (px, py) => { const u = (px - x) / (w - 1); return K.wood[clamp(Math.round(4.6 - u * 3.4 + (h2(px, py >> 3, v) - 0.5) * 1.1), 0, 5)]; }, 'root');
      b.rect(x, y, w, 2, '#f4f0ea', 'root'); b.rect(x + 1, y + 2, 2, 2 + (v % 3), '#e4dcd8', 'root');
      for (let i = 0; i < w; i += 1) { const n = 5 + Math.round(h2(i, x, v) * 5); b.rect(x + i, 66 - n, 1, n, i % 2 ? '#3a7a5a' : '#2a5a4c', 'root'); }
    }
    for (let k = 0; k < 4; k += 1) for (let x = 6; x < 31; x += 1) b.set(x, 26 + k * 2 + Math.round(Math.sin((x - 6) / 8) * 1.4), (x + k) % 3 ? '#e4c48a' : '#a87a4e', 'rope');
  },
};
// ---------- Buccaneer Bay's own scenery (the village's palette, js/pirateart.js) ----------
/** A barrel: bulging staves lit from the left, iron hoops, a lid you can just see. */
function keg(b, x, y, w, h, open = false) {
  b.fill(x - 1, y, w + 2, h, (X, Y) => {
    const v = (Y - y + 0.5) / h; const half = w / 2 - 1.6 + 2.2 * Math.sin(v * Math.PI); const u = (X + 0.5 - x - w / 2) / half; if (Math.abs(u) > 1) return null;
    const hoop = Math.abs(v - 0.2) < 0.055 || Math.abs(v - 0.8) < 0.055; const l = 5.3 - Math.abs(u + 0.35) * 3.4 - (v > 0.9 ? 1 : 0);
    return hoop ? PR.iron[clamp(Math.round(l - 1.6), 1, 4)] : PR.tar[clamp(Math.round(l - (Math.floor((u + 1) * 3.2) !== Math.floor((u + 1 + 2 / w) * 3.2) ? 1.3 : 0)), 2, 6)];
  }, 'root');
  b.fill(x + 1, y - 2, w - 2, 5, (X, Y) => { const e = ((X + 0.5 - x - w / 2) / (w / 2 - 1.4)) ** 2 + ((Y + 0.5 - y) / 2.4) ** 2; return e > 1 ? null : e > 0.62 ? PR.tar[6] : open ? PR.tar[1] : PR.tar[Y < y ? 6 : 5]; }, 'root');
}
Object.assign(KEYS_ART, {
  kegs(b, r, v) { // the smugglers' barrels, one on top, and a coil of rope
    keg(b, 2, 18, 17, 21); keg(b, 27, 19, 17, 20, v === 2); keg(b, 15, 21, 16, 19); if (v !== 2) keg(b, 9, 2, 16, 18);
    for (let k = 0; k < 4; k += 1) b.fill(38 - k, 38 - k * 2, 11 + (k % 2), 3, (X, Y) => ((X + Y) % 3 ? '#e4c48a' : '#a87a4e'), 'rope');
    if (v % 2) { b.rect(20, 28, 6, 5, PR.bone[3], 'bone'); b.rect(21, 30, 1, 2, PR.ink); b.rect(24, 30, 1, 2, PR.ink); b.set(22, 33, PR.bone[2]); b.set(24, 33, PR.bone[2]); } // a skull painted on one
  },
  skullrock(b, r, v) { // a boulder the sea carved into a skull: deep eyes, a nose, a row of teeth, moss on top
    const R = PR.rock;
    if (v > 1) { // (half of them are only boulders, mossy on top)
      b.fill(0, 0, 58, 50, (x, y) => {
        const u = (x - 28) / 23; const h = (Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 2.4)) * 25 + (vnoise(x, 1, 7, v) - 0.5) * 9) * (u > 0.25 ? 0.72 : 1); if (Math.abs(u) > 1 || y < 49 - h) return null;
        const k = y - (49 - h); if (k < 2.5 + vnoise(x, 0, 4, v + 5) * 5) return PR.leaf[clamp(Math.round(5.2 - k * 0.4 - u + (vnoise(x, y, 2.5, v) - 0.5) * 2.4), 1, 6)];
        const crack = vnoise(x * 0.9 + y * 0.5, y * 0.4, 5, v + 8); return R[clamp(Math.round(5 - k * 0.09 - u * 1.3 - (u > 0.25 && u < 0.33 ? 1.4 : 0) - (Math.abs(crack - 0.5) < 0.035 ? 1.6 : 0) + (vnoise(x, y, 4, v + 7) - 0.5) * 1.5 + (bayer(x, y) - 0.5) * 0.7), 1, 6)];
      }, 'rock');
      return;
    }
    b.fill(0, 0, 58, 50, (x, y) => {
      const u = (x - 28) / 25; const wob = (vnoise(x, y, 6, v + 3) - 0.5) * 0.16; const cr = u * u + ((y - 21) / 20) ** 2; const jaw = Math.abs(u) < 0.66 + (y - 34) * 0.006 && y > 28 && y < 50;
      if (cr > 1 + wob && !jaw) return null;
      const l = 4.7 - (u * 0.9 + ((y - 22) / 24) * 1.2) * 1.5 + (vnoise(x, y, 4, v + 7) - 0.5) * 1.7 + (bayer(x, y) - 0.5) * 0.7; return R[clamp(Math.round(l), 1, 6)];
    }, 'rock');
    for (const ex of [17, 37]) b.fill(ex - 7, 15, 15, 15, (x, y) => { const e = ((x - ex) / 6.2) ** 2 + ((y - 22) / 6.4) ** 2; return e > 1.12 ? null : e > 0.82 ? (y > 23 ? R[6] : R[1]) : e > 0.5 ? R[0] : PR.ink; }, 'rock');
    b.fill(24, 29, 7, 7, (x, y) => (Math.abs(x - 27) > (y - 28) * 0.55 ? null : y > 34 ? R[1] : PR.ink), 'rock');
    for (let k = 0; k < 6; k += 1) { const x = 13 + k * 5; b.rect(x, 40, 4, 6, R[k < 3 ? 6 : 5], 'rock'); b.rect(x + 4, 39, 1, 8, PR.ink, 'rock'); b.rect(x, 46, 4, 1, R[2], 'rock'); } b.rect(12, 39, 30, 1, R[1], 'rock');
    b.fill(8, 0, 42, 12, (x, y) => (b.get(x, y) && y < 3.5 + vnoise(x, 0, 5, v + 11) * 7 + Math.abs(x - 28) * 0.17 && b.tag(x, y) === 'rock' ? PR.leaf[clamp(Math.round(4.8 - y * 0.3 + (vnoise(x, y, 2.5, v) - 0.5) * 3 - (x - 28) * 0.05), 1, 6)] : null), 'leaf');
    for (const x of [12, 44]) for (let k = 0; k < 9 + (x % 5); k += 1) b.set(x + (k % 4 === 2 ? 1 : 0), 7 + k, PR.leaf[k % 2 ? 3 : 4], 'leaf'); // creepers
  },
  wreck(b, r, v) { // what is left of an old ship: ribs, the planks still on them, and the prow
    const T = PR.tar;
    for (const [x, h, bow] of [[10, 25, -6], [22, 33, -5], [34, 37, -3], [46, 34, 3]]) limb(b, x + bow, 49 - h, x, 49, 4, T.slice(2, 7), 'root', bow * 0.9);
    for (let k = 0; k < 4; k += 1) { const y = 46 - k * 6; const x0 = 5 + k * 2 + Math.round(r() * 5); const x1 = 62 - k * (5 + v) - Math.round(r() * 5); for (let x = x0; x < x1; x += 1) { const yy = y - Math.round(((x - 30) / 30) ** 2 * 2); if ((x === x0 || x === x1 - 1) && r() < 0.7) continue; for (let j = 0; j < 5; j += 1) b.set(x, yy + j, T[clamp(Math.round((j === 0 ? 6.4 : j === 4 ? 2.6 : 4.8) + (vnoise(x, k * 9, 6, v) - 0.5) * 2 - x / 60), 2, 7)], 'root'); if (x % 12 === 5) b.set(x, yy + 2, PR.iron[1], 'root'); } }
    limb(b, 60, 48, 68, 16, 5, T.slice(2, 7), 'root', -4); limb(b, 66, 20, 77, 11, 3, T.slice(3, 8), 'root'); // the prow and its bowsprit
    for (let k = 0; k < 12; k += 1) for (let j = 0; j < 8 - (k > 8 ? k - 7 : 0) + (k % 3); j += 1) b.set(33 + k, 11 + j + Math.round(Math.sin(k / 3) * 1.4), k < 2 ? PR.sail[1] : j === 0 ? PR.sail[4] : PR.sail[(k + j) % 5 ? 3 : 2], 'sail'); // a rag of sail
    for (let i = 0; i < 9; i += 1) { const x = 6 + Math.round(r() * 52); b.rect(x, 47 - Math.round(r() * 5), 2, 1, i % 2 ? '#6aa86a' : '#f4ead0', 'root'); }
  },
  shipmast(b) { // an old mast with a yard, for birds to sit on (the bottom rows repeat: phototrain.js makes it as tall as it needs)
    b.fill(15, 0, 8, 66, (x, y) => PR.tar[clamp(Math.round(6.4 - ((x - 15) / 7) * 3.6 + (h2(x, y >> 3, 5) - 0.5) * 1.1), 2, 7)], 'root');
    b.rect(15, 0, 8, 2, PR.gold[3], 'root'); b.rect(15, 2, 8, 1, PR.gold[1], 'root');
    for (let y = 22; y < 66; y += 1) if (Math.floor((y - 22) / 2) % 2 === 0 && y < 40) for (let x = 14; x < 24; x += 1) b.set(x, y, (x + y) % 3 ? '#e4c48a' : '#a87a4e', 'rope');
    for (let k = 0; k < 14; k += 1) for (let j = 0; j < 9 - (k > 10 ? (k - 10) * 2 : 0); j += 1) b.set(23 + k, 5 + j + Math.round(Math.sin(k / 2.6)), j === 0 ? PR.red[3] : k % 5 === 4 ? PR.red[1] : PR.red[2], 'flag');
  },
  buriedchest(b, r, v) { // a treasure chest half in the sand, its lid up, gold spilling out
    const T = PR.tar; const G = PR.gold;
    b.fill(4, 2, 31, 12, (x, y) => { const u = (x - 19.5) / 15; const top = 2 + u * u * 1.5; return Math.abs(u) > 1 || y < top ? null : x < 7 || x > 32 || Math.abs(x - 19.5) < 2 ? G[clamp(Math.round(3.6 - (y - 2) * 0.25), 1, 4)] : T[clamp(Math.round(5.6 - (y - 2) * 0.35 - (y % 4 === 1 ? 1 : 0)), 1, 6)]; }, 'root');
    b.rect(5, 12, 29, 3, T[0], 'root');
    b.fill(5, 9, 29, 9, (x, y) => { const h = 5.5 - ((x - 19) / 14) ** 2 * 4 + (h2(x >> 1, 3, v) - 0.5) * 2.4; return y < 15 - h ? null : (x * 3 + y * 5) % 7 === 0 ? G[4] : (x + y * 2) % 5 === 0 ? G[1] : G[3 - ((x + y) % 2)]; }, 'gold');
    b.fill(4, 15, 31, 11, (x, y) => (x < 7 || x > 32 || Math.abs(x - 19.5) < 2.2 || y < 17 ? G[clamp(Math.round(3.4 - (y - 15) * 0.22 - x / 40), 0, 4)] : T[clamp(Math.round(5.6 - (y - 15) * 0.25 - x / 28 - (y % 4 === 0 ? 1.4 : 0)), 1, 6)]), 'root'); b.rect(18, 17, 4, 5, PR.iron[1], 'root'); b.rect(19, 18, 2, 2, PR.ink, 'root');
    b.fill(0, 20, 40, 8, (x, y) => { const h = 3.2 + Math.sin(x / 6 + v) * 1.8 + (Math.abs(x - 19) / 19) * -1; return y < 27 - h ? null : PR.sand[clamp(Math.round(5.6 - (y - 27 + h) * 0.6), 2, 6)]; }, 'sand');
    for (const [x, y] of [[10, 25], [27, 24], [35, 26]]) { b.rect(x, y, 3, 2, G[3], 'gold'); b.set(x, y, G[4]); b.set(x + 2, y + 1, G[1]); }
  },
  oldanchor(b, r, v) { // a rusty anchor leaning in the sand, a rope still through its ring
    const I = PR.iron; const s = v % 2 ? -1 : 1; const X = (x) => (s > 0 ? x : 39 - x);
    limb(b, X(24), 7, X(17), 40, 4, I, 'iron'); limb(b, X(14), 13, X(32), 17, 3, I, 'iron');
    for (let a = 0.1; a < Math.PI - 0.1; a += 0.04) { const x = 17 + Math.cos(a) * 14; const y = 29 + Math.sin(a) * 12; b.rect(X(x) - 1, y, 3, 3, I[clamp(Math.round(3.4 - Math.sin(a) * 1.4), 1, 4)], 'iron'); }
    for (const x of [2, 32]) { b.fill(X(x) - 4, 24, 9, 8, (p, q) => (Math.abs(p - X(x)) <= (q - 23) * 0.6 ? I[q < 27 ? 4 : 2] : null), 'iron'); }
    for (let a = 0; a < 6.3; a += 0.12) b.set(X(25) + Math.cos(a) * 3.4, 4 + Math.sin(a) * 3.4, I[a > 3 ? 4 : 2], 'iron');
    for (let k = 0; k < 26; k += 1) b.rect(X(27) + s * Math.sin(k / 5) * 3, 6 + k * 1.35, 2, 2, k % 3 ? '#e4c48a' : '#a87a4e', 'rope');
    b.fill(0, 38, 40, 8, (x, y) => (y < 45 - 4.5 * Math.sqrt(Math.max(0, 1 - ((x - 19) / 19) ** 2)) ? null : PR.sand[clamp(Math.round(5.8 - (y - 41) * 0.6), 2, 6)]), 'sand');
  },
  bananatree(b, r, v) { // a wild banana: great paddle leaves with torn edges, a bunch hanging under them
    const f = 63; const tx = 34 + (v % 2 ? 3 : -3); const ty = 27; limb(b, tx, ty, 34, f, 6, ['#4a6a3a', '#6a8a44', '#8aa850', '#b0c468', '#d4dc8c'], 'leaf', 1); for (let y = ty + 6; y < f; y += 7) b.rect(tx - 2, y, 5, 1, '#5a5a34', 'leaf');
    [[-2.75, 27, 1], [-0.35, 27, 1], [-2.3, 28, 3], [-0.85, 27, 2], [-1.85, 25, 3], [-1.3, 26, 4], [2.75, 20, 2], [0.4, 20, 1]].forEach(([a, L, tone]) => {
      const ax = Math.cos(a) * L; const ay = Math.sin(a) * L; const s0 = Math.sign(ax) || 1;
      for (let s = 0.08; s <= 1; s += 0.012) {
        const x = tx + ax * s; const y = ty + ay * s + s * s * L * 0.5; const w = 6.2 * Math.sin(Math.PI * Math.min(1, s * 0.92 + 0.06)) ** 0.7; const tear = Math.floor(s * 15) % 4 === 3;
        for (let k = -w; k <= w; k += 1) { if (tear && Math.abs(k) > w * 0.45) continue; b.set(x + (Math.abs(ay) > Math.abs(ax) ? k : k * 0.25 * s0), y + (Math.abs(ay) > Math.abs(ax) ? Math.abs(k) * 0.35 : k * 0.8 + Math.abs(k) * 0.2), PR.leaf[clamp(tone + (k < 0 ? 1 : 0) - (Math.abs(k) > w - 1 ? 1 : 0) + (Math.floor(s * 15) % 2 ? 0 : 1) - 0, 1, 6)], 'leaf'); }
        b.set(x, y, PR.leaf[6], 'leaf');
      }
    });
    const bx = tx + (v % 2 ? -8 : 7); limb(b, tx, ty + 1, bx, ty + 6, 2, ['#4a6a3a', '#6a8a44', '#8aa850', '#b0c468', '#d4dc8c'], 'leaf');
    for (let j = 0; j < 4; j += 1) for (let i = 0; i < 4; i += 1) { const x = bx - 4 + i * 2 + (j % 2); const y = ty + 6 + j * 3; b.rect(x, y, 2, 4, v === 3 ? ['#a8c850', '#7a9a3a'][i % 2] : [PR.gold[3], PR.gold[2]][i % 2], 'fruit'); b.set(x, y, PR.gold[4], 'fruit'); } b.rect(bx - 1, ty + 18, 3, 4, '#8a3a5a', 'fruit');
  },
  lookout(b, r, v) { // a pirate lookout: a hut on stilts with a palm roof, a ladder and the black flag
    const T = PR.tar; const f = 81;
    for (const x of [9, 24, 41, 55]) limb(b, x + (x < 32 ? 3 : -3), 45, x, f, 3, T.slice(2, 7), 'root'); limb(b, 12, 76, 52, 53, 2, T.slice(1, 5), 'root'); limb(b, 12, 53, 53, 76, 2, T.slice(1, 5), 'root');
    b.rect(5, 43, 56, 4, T[4], 'root'); b.rect(5, 43, 56, 1, T[7], 'root'); b.rect(5, 46, 56, 1, T[2], 'root');
    b.fill(12, 25, 42, 18, (x, y) => T[clamp(Math.round(5.7 - (x - 12) / 18 - ((x - 12) % 6 === 5 ? 1.6 : 0) + (h2(x, y >> 2, v) - 0.5)), 2, 7)], 'wall');
    b.rect(18, 29, 10, 8, PR.ink, 'wall'); b.rect(19, 30, 8, 6, PR.lit[1], 'wall'); b.rect(19, 30, 4, 3, PR.lit[2], 'wall'); b.rect(22, 29, 1, 8, T[2], 'wall'); b.rect(17, 37, 12, 1, T[7], 'wall'); b.rect(37, 28, 10, 15, PR.ink, 'wall'); b.rect(38, 29, 8, 14, T[2], 'wall');
    b.fill(3, 8, 60, 21, (x, y) => { const half = 7 + (y - 8) * 1.32; const u = x - 32.5; if (Math.abs(u) > half + (h2(x, 1, v) < 0.4 && y > 24 ? 0 : -1) || y > 25 + Math.round(h2(x, 2, v) * 3)) return null; const row = (y - 8) % 5; const c = ['#6e4a3a', '#9a7048', '#c49c5c', '#e4c47c', '#f6e2a4']; return c[clamp(Math.round(3.5 - u / 24 - (row === 4 ? 1.7 : 0) + (h2(x, Math.floor((y - 8) / 5), 7) - 0.5) * 1.5), 0, 4)]; }, 'roof');
    for (let y = 46; y < f; y += 1) { b.set(43, y, T[6], 'rope'); b.set(49, y, T[4], 'rope'); if (y % 5 === 0) b.rect(43, y, 7, 1, T[6], 'rope'); }
    b.rect(32, 0, 2, 10, T[5], 'root'); for (let k = 0; k < 17; k += 1) for (let j = 0; j < 10; j += 1) b.set(34 + k, 0 + j + Math.round(Math.sin(k / 3 + v) * 1.1 + 1), k % 7 === 5 ? PR.iron[0] : PR.iron[1], 'flag'); b.rect(40, 3, 5, 3, PR.bone[4], 'flag'); b.rect(41, 6, 3, 1, PR.bone[3], 'flag'); b.set(41, 4, PR.ink, 'flag'); b.set(43, 4, PR.ink, 'flag'); b.set(39, 8, PR.bone[3], 'flag'); b.set(45, 8, PR.bone[3], 'flag');
  },
});
let sights = null;
/** Far things on the pirates' sea: Skull Rock on its island and a ship under full sail (the ball games' own pictures: js/fieldart.js). */
export function buccaneerSights() {
  if (sights) return sights;
  sights = { skull: SKULLROCK.canvas(), ship: FARSHIP.canvas() }; return sights;
}
/** [width, height, x of the middle at the foot] of each kind's picture. */
const KEYS_BOX = { mangrove: [72, 58, 36], palm: [72, 92, 36], seagrape: [44, 28, 21], reefrock: [36, 20, 17], seaoats: [38, 34, 17], driftwood: [44, 17, 21], conchhouse: [78, 59, 39], keylime: [44, 46, 21], conch: [18, 13, 9], piling: [38, 66, 19], kegs: [50, 40, 23], skullrock: [58, 50, 28], wreck: [80, 50, 34], shipmast: [38, 66, 19], buriedchest: [40, 28, 20], oldanchor: [40, 46, 20], bananatree: [70, 64, 34], lookout: [66, 82, 32] };
const KEYS_EDGE = { leaf: '#14342f', root: '#3a2430', nut: '#3a4a2a', rock: '#6a5a72', oat: '#5e7a42', post: '#7a7a9c', wall: '#5a4a6a', roof: '#4a5674', shell: '#7a4242', rope: '#6a4438', bone: PR.ink, sail: '#6a5468', flag: PR.ink, iron: PR.ink, gold: PR.gold[0], sand: null, fruit: '#6a4a1c' };
export const KEYS_PROPS = Object.keys(KEYS_ART);
const keysPics = new Map();
/** One of the four pictures of a kind of Keys scenery: { pic: canvas, x, y: from its foot to the picture's corner }. */
export function keysProp(kind, v = 0) {
  const key = `${kind}:${v & 3}`; let it = keysPics.get(key);
  if (!it) {
    const [w, h, ax] = KEYS_BOX[kind]; const b = new Buf(w, h, 2);
    KEYS_ART[kind](b, rng(kind.length * 31 + v), v & 3);
    if (kind !== 'seaoats') b.outline((t, side) => (side === 'bottom' ? null : KEYS_EDGE[t] === null ? null : KEYS_EDGE[t] || '#3a2430'));
    const pic = keptCanvas(b.W, b.H); const x = pic.getContext('2d');
    b.each((i, j) => { const c = b.get(i, j); if (c) { x.fillStyle = c; x.fillRect(i + b.pad, j + b.pad, 1, 1); } });
    it = { pic, x: -ax - b.pad, y: -h - b.pad + 1 }; keysPics.set(key, it);
  }
  return it;
}

let bridgePic = null;
/** One arch of the old sea bridge, far away: 24 wide, joined end to end (its foot in the water at row 17). */
export function bridgeArch() {
  if (bridgePic) return bridgePic;
  const p = new Pic(24, 22); const c = ['#fff6e2', '#e6d8cc', '#c4b6ba', '#9c94a8'].map(C); const sea = C('#5cc0cc');
  for (let x = 0; x < 24; x += 1) {
    p.set(x, 4, c[0]); p.set(x, 5, c[1]); p.set(x, 6, c[2]); if (x % 4 === 0) p.set(x, 3, c[1]);
    const u = Math.abs(x - 11.5); const arch = u > 9 ? 17 : 8 + Math.round(9 - Math.sqrt(Math.max(0, 81 - u * u)));
    for (let y = 7; y < arch; y += 1) p.set(x, y, u > 9 && x > 12 ? c[1] : y > arch - 2 ? c[3] : c[u > 9 ? 1 : 2]);
    for (let y = 17; y < 22; y += 1) if (u > 8 && (y + x) % 2) p.set(x, y, mixc(sea, c[2], 0.55 - (y - 17) * 0.1));
  }
  bridgePic = p.canvas(); return bridgePic;
}
