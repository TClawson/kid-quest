// The photo train's backdrop (js/phototrain.js): the sky's colors, the clouds, the far land,
// the water and the ground the animals stand on. Each is painted once into a picture, in the
// train's fine pixels, the way the lakes and the hills are: lit from the upper left, no
// outlines, far things fading into the air. The game draws these where it used to fill flat
// colors. Where things are (the far land's top line, the horizon, the ground's edges) is as
// it was, so the animals, the castle and the volcano stand where they always did.
import { h2, vnoise, clamp } from './pixelkit.js';
import { C, mixc, lit, Pic, cloudPic, dith, steps } from './lakekit.js';
import { loopNoise } from './fieldground.js';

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

/** How high the far land stands over the horizon at world x (fine pixels); null: open sea (islands). */
export function farTop(kind, wx) {
  if (kind === 'peaks') return 46 + Math.abs(((wx * 0.9) % 180) - 90) * 0.55 + Math.sin(wx / 23) * 6;
  if (kind === 'craters') return 18 + Math.sin(wx / 40) * 6 + Math.sin(wx / 13) * 2;
  if (kind === 'islands') { const isl = Math.sin(wx / 37) * 1.3 + Math.sin(wx / 11) * 0.15 - 0.75; return isl <= 0 ? null : 3 + isl * 34; }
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
  const rock = ROCK.has(kind); const candy = kind === 'candy';
  const tones = (c, haze) => [lit(c, 0.22), lit(c, 0.11), C(c), lit(c, -0.09), lit(c, -0.18)].map((t) => mixc(t, air, haze * thin));
  // each ridge in four strengths of haze
  const HZ0 = [0.06, 0.15, 0.25, 0.36].map((k) => tones(th.hills[0], k));
  const HZ1 = [0, 0.05, 0.1, 0.16].map((k) => tones(th.hills[1], k));
  const snowHz = [0.04, 0.1, 0.18, 0.28].map((k) => SNOW.map((t) => mixc(t, air, k)));
  const sea = kind === 'islands' && th.water ? mixc(th.water[0], th.sky[1], 0.35) : null;
  const base = kind === 'islands' ? up - 3 : up; // (the islands stand in the sea, 3 rows over the horizon)
  const top0 = (wx) => farTop(kind, wx);
  const top1 = (wx) => { const h = farTop(kind, wx); return h === null ? null : kind === 'islands' ? h * 0.4 : nearTop(h, wx); };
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
    const y0 = base - Math.round(hgt) - bump; const y1 = kind === 'islands' ? base - Math.round(hgt * 0.4) : up - Math.round(top1(wx));
    const end = kind === 'islands' ? base : up + down;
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
