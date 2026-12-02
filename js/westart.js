// The Wild West (the west map's village) in style B, "soft storybook", like the other villages:
// hue-shifted colors, selective outlines, soft dithered edges. High desert: sandy red earth with
// silver sagebrush, a row of blue snow-topped mountains along the top, red rock mesas with
// striped cliffs, and a deep gorge across the middle with a green river at its foot. A frontier
// town in the north (ranch house, store, depot, corral, windmill), a steam railway that runs
// round the whole village (over a timber trestle across the gorge and through a tunnel in the
// big mesa), a rope bridge for walkers, a geyser basin with bright hot pools, an old mine in the
// mesa's cliff, and a little south town with the opera house and a red barn.
//
// Everything is one canvas pixel per village pixel, painted into one ImageData and shown with a
// single putImageData. villageprops.js calls paintWest() for the west map.

import { mix, rng, h2, vnoise, bayer, Buf, inEll, pixelBuffer, clamp, oval, grow, inRound, pathField } from './pixelkit.js';

// ---------- the palette ----------

export const WW = {
  sand: ['#5a3440', '#7e4a46', '#a4664e', '#c4845a', '#d8a068', '#e8bc84', '#f4d6a4', '#fcecc8'], // base 4
  red: ['#3e1c30', '#5c2634', '#82343a', '#a84a42', '#c4644a', '#da8456', '#eca870', '#f8cc96'], // mesa rock
  cream: ['#9a6a5e', '#c09078', '#dcb494', '#f0d4b0', '#fcecd0'],
  far: ['#3a3466', '#4c4882', '#625fa0', '#807cba', '#a6a2d2', '#d2d0ec', '#f4f4fc'],
  sage: ['#34463e', '#465c4a', '#5e7658', '#7a9068', '#9aac80', '#c0cca0', '#e2e8c4'],
  cactus: ['#1a3e36', '#225640', '#2e704a', '#46905a', '#6aae68', '#9ccc80'],
  wood: ['#33232e', '#4e3436', '#6e4a40', '#906650', '#b08664', '#cca67e', '#e6c89e'],
  gray: ['#3a3440', '#55505a', '#767078', '#9a9498', '#c0bab8', '#e2dcd4'], // weathered boards
  steel: ['#26222e', '#403c4a', '#625e6e', '#8c8898', '#bab6c4', '#e6e4ee'],
  water: ['#163c50', '#1c5a64', '#247876', '#3a9888', '#62b8a0', '#a0dcc0', '#dcf6e6'],
  pool: ['#123a78', '#1a5aa8', '#2a80cc', '#4aa8e2', '#86d0f0', '#d0f2fc'],
  sinter: ['#a49a8c', '#c8beae', '#e2dacb', '#f4eee2', '#fffcf4'],
  mat: ['#7a2e1e', '#b04a24', '#dc7a2c', '#f0a83a', '#f6d24a', '#e8e07a'], // bacterial mats: rust to yellow
  roofR: ['#4a1e2e', '#6e2a32', '#963a3a', '#b8523e', '#d47250'],
  paint: { red: '#b8423c', blue: '#4a6ea8', green: '#4a8a5a', yellow: '#e0b040', white: '#f0e6d4' },
  ink: '#2a1a26',
};
const S = WW.sand; const R = WW.red; const CR = WW.cream; const F = WW.far; const SG = WW.sage; const CA = WW.cactus;
const WD = WW.wood; const GY = WW.gray; const ST = WW.steel; const WA = WW.water; const INK = WW.ink;

// selective outlines: [lit side, shaded side] per material; things on the ground get ink underneath
const EDGE = {
  wood: [WD[1], WD[0]], gray: [GY[1], GY[0]], roof: [WW.roofR[1], WW.roofR[0]], steel: [ST[1], ST[0]], cactus: [CA[1], CA[0]],
  sage: [SG[1], SG[0]], rock: [R[2], R[1]], cream: [CR[0], R[1]], cloth: ['#a89a8a', '#7a6a62'], red: ['#6e2430', '#4a1a28'],
  bone: ['#a89c8c', '#7a6e66'], gold: ['#8a5a1e', '#6a4018'], hay: ['#9a7a3a', '#6a5030'], dark: [INK, INK], glass: [WD[1], WD[0]],
  horse: ['#5a3428', '#3a2024'], white: [GY[2], GY[1]], blue: ['#2c3e6a', '#22304e'], green: ['#285a3a', '#1e4430'],
};
const GROUNDED = new Set(['wood', 'gray', 'steel', 'cactus', 'rock', 'red', 'bone', 'hay', 'horse', 'white', 'blue', 'green', 'cream']);
function wsel(tag, side) {
  const base = (tag || '').split(':')[0];
  const e = EDGE[base] || [INK, INK];
  if (side === 'bottom') return GROUNDED.has(base) ? INK : e[1];
  return side === 'right' ? e[1] : e[0];
}
/** A sprite drawn into a buffer, outlined selectively, put on the village. */
function spr(px, X, Y, w, h, draw, o = {}) {
  const b = new Buf(w, h, o.pad ?? 4);
  const put = (tag) => (x, y, c) => b.set(x, y, c, tag);
  draw(b, put);
  b.outline(o.outline || wsel);
  if (o.soften) b.soften((c) => mix(c, INK, 0.25), o.soften);
  b.blit(px, X, Y);
}
function shadow(px, cx, cy, rx, ry, a = 0.22) {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y += 1) for (let x = Math.floor(cx - rx); x <= cx + rx; x += 1) {
    const d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2;
    if (d <= 1) px(x, y, `rgba(60,24,40,${d < 0.45 ? a : a * 0.55})`);
  }
}

// ---------- the ground: red desert earth, caliche, sagebrush ----------

function groundF(px, L, seed) {
  const { W, H } = L;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const n = vnoise(x, y, 40, seed); const m = vnoise(x, y, 11, seed + 1); const b = bayer(x, y); const f = h2(x, y, seed + 2);
    let c = S[4];
    const t = n * 0.7 + m * 0.3;
    if (t < 0.32) c = b < (0.32 - t) * 6 ? S[3] : S[4];
    else if (t > 0.66) c = b < (t - 0.66) * 6 ? S[5] : S[4];
    if (vnoise(x, y, 23, seed + 5) > 0.74 && b < 0.5) c = S[5]; // pale caliche flats
    if (f < 0.035) c = S[3]; else if (f > 0.975) c = S[6];
    for (const z of L.zones || []) {
      const k = 1 - (((x + 0.5 - z.x) / z.rx) ** 2 + ((y + 0.5 - z.y) / z.ry) ** 2) + (vnoise(x, y, 9, seed + 7) - 0.5) * 0.5;
      if (k < 0 || (k < 0.18 && b > k * 5.5)) continue;
      if (z.kind === 'salt') c = k < 0.35 ? (b < 0.5 ? '#e4c8a0' : S[5]) : f < 0.06 ? '#d8c4a8' : m < 0.45 ? '#eadcc4' : '#f2e6d0';
      else c = m < 0.35 ? R[4] : m < 0.7 ? R[5] : R[6];
    }
    // little pebbles
    if (h2(x >> 1, y >> 1, seed + 3) > 0.992) c = f < 0.5 ? R[3] : CR[2];
    px(x, y, c);
  }
}

/** Little plants scattered over the open ground: sage tufts, dry grass, flowers, stones. */
function plantsF(px, L, seed, free) {
  const rnd = rng(seed);
  const n = Math.round((L.W * L.H) / 120);
  for (let i = 0; i < n; i += 1) {
    const x = Math.floor(rnd() * L.W); const y = Math.floor(rnd() * L.H); const k = rnd();
    if (!free(x, y, 2)) continue;
    if (k < 0.42) { // dry grass
      const g = rnd() < 0.5 ? S[6] : '#c8b46a';
      px(x, y, g); px(x - 1, y - 1, g); px(x + 1, y - 2, '#b4a058'); px(x, y + 1, S[3]);
    } else if (k < 0.7) { // a little sage tuft
      for (let a = -2; a <= 2; a += 1) for (let bb = -1; bb <= 1; bb += 1) if (inEll(x + a, y + bb, x + 0.5, y + 0.5, 2.6, 1.7)) px(x + a, y + bb, bb < 0 ? SG[4] : bb > 0 ? SG[2] : SG[3]);
      px(x - 1, y - 1, SG[5]); px(x - 2, y + 2, 'rgba(60,24,40,0.25)', 5, 1);
    } else if (k < 0.8) { // desert flowers: globemallow and paintbrush
      const fl = rnd() < 0.5 ? ['#e8542e', '#ff8a4a'] : ['#e8c23a', '#fff07a'];
      px(x, y + 1, SG[2]); px(x, y, fl[0]); px(x - 1, y - 1, fl[1]); px(x + 1, y - 1, fl[0]);
    } else if (k < 0.9) { // a flat stone
      px(x, y, CR[2], 3, 1); px(x, y + 1, R[3], 3, 1); px(x + 1, y - 1, CR[3]);
    } else { // cracks in the dry ground
      for (let j = 0; j < 4; j += 1) px(x + j, y + (j % 2), S[2]);
    }
  }
}

/** A dusty wagon road, with ruts. */
function pathsF(px, L, seed, skip) {
  const Fd = pathField(L.paths, 10);
  for (let y = 0; y < L.H; y += 1) for (let x = 0; x < L.W; x += 1) {
    const f = Fd(x, y);
    if (f.d > 9 || skip(x, y)) continue;
    const b = bayer(x, y);
    const edge = 5.4 + (vnoise(x, y, 6, seed) - 0.5) * 2.4;
    if (f.d > edge) { if (f.d < edge + 2.6 && b < ((edge + 2.6 - f.d) / 2.6) * 0.8) px(x, y, S[5]); continue; }
    const pe = h2(x >> 1, y >> 1, seed + 1);
    let c = pe < 0.2 ? S[5] : pe > 0.85 ? S[7] : S[6];
    if (f.d > edge - 1.2) c = f.nx + f.ny < 0 ? S[4] : S[5];
    // two wheel ruts
    if (Math.abs(Math.abs(f.off) - 2.6) < 0.7 && b < 0.7) c = S[5];
    if (h2(x, y, seed + 2) < 0.04) c = S[4];
    px(x, y, c);
  }
}

function plazaF(px, cx, cy, r, seed) {
  for (let y = cy - r - 3; y <= cy + r + 3; y += 1) for (let x = cx - r - 3; x <= cx + r + 3; x += 1) {
    const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) + (vnoise(x, y, 5, seed) - 0.5) * 2;
    if (d > r + 2) continue;
    const b = bayer(x, y);
    if (d > r) { if (b < (r + 2 - d) / 2) px(x, y, S[5]); continue; }
    // packed earth with flagstones
    const cell = h2(Math.floor((x + (Math.floor(y / 6) % 2) * 4) / 8), Math.floor(y / 6), seed);
    let c = cell < 0.4 ? CR[3] : cell < 0.75 ? S[6] : CR[2];
    if (y % 6 === 5 || (x + (Math.floor(y / 6) % 2) * 4) % 8 === 7) c = S[4];
    px(x, y, c);
  }
}

// ---------- the far mountains along the top ----------

function farF(px, L, seed) {
  const { W } = L;
  // two rows of ranges: the far blue one with snow, a nearer purple-red ridge
  for (let x = 0; x < W; x += 1) {
    const far = 2 + 18 * vnoise(x, 0, 30, seed) + 10 * vnoise(x, 3, 11, seed + 1);
    // the near range: mesa-topped ridges, flat tops with steep ends
    const mt = vnoise(x, 7, 40, seed + 2);
    const near = 30 + (mt > 0.55 ? -8 : mt > 0.45 ? (0.55 - mt) * 80 - 8 : 0) + 6 * vnoise(x, 7, 18, seed + 8) + 2 * vnoise(x, 9, 5, seed + 3);
    for (let y = 0; y < 62; y += 1) {
      const b = bayer(x, y);
      if (y >= near) {
        // the near ridge fades into the ground at its foot
        const k = (y - near) / 12;
        if (y > 50 && b < (y - 50) / 10) continue;
        if (y > near && y - near > 3 && y - near < 5 && x % 3) { px(x, y, R[5]); continue; }
        const lit = vnoise(x, y, 9, seed + 4) > 0.5 + (x % 37 < 18 ? 0.1 : -0.05);
        px(x, y, k > 0.9 ? (b < 0.5 ? R[4] : S[3]) : lit ? R[4] : R[3]);
        if (y === Math.floor(near)) px(x, y, R[5]);
      } else if (y >= far) {
        const snow = y < far + 6 + 4 * vnoise(x, 1, 7, seed + 5);
        if (y > near - 5 && b < 0.5) { px(x, y, F[4]); continue; } // haze at the foot of the far range
        const side = vnoise(x, y, 8, seed + 6) > 0.5;
        px(x, y, snow ? (side ? F[6] : F[5]) : side ? F[3] : F[2]);
      } else {
        // the sky (only peeks out in the corners)
        px(x, y, y < 4 ? '#8ec8ec' : '#a8d8f0');
      }
    }
  }
}

// ---------- the mesas: flat tops, striped cliffs, scree at the foot ----------

const GBANDS = [R[5], R[5], R[4], CR[2], R[4], R[5], R[6], R[4], CR[3], R[5], R[3], R[4]];
const BANDS = [R[4], R[5], R[4], CR[2], R[3], R[4], R[5], CR[3], R[4], R[3]];

/**
 * A mesa: plateau top from `top` down to the rim, cliff from the rim to `base`, between x0 and
 * x1. Holes in its cliff (tunnel, mine) are drawn later over it.
 */
function mesaF(px, m, seed) {
  const { x0, x1, top, rim, base } = m;
  const yT = (x) => top + 2 * vnoise(x, 0, 30, seed) + 0.8 * vnoise(x, 0, 9, seed + 13) + (x - x0 < 8 ? (8 - (x - x0)) * 1.1 : 0) + (x1 - x < 8 ? (8 - (x1 - x)) * 1.1 : 0);
  const yR = (x) => rim + 1.6 * vnoise(x, 1, 24, seed + 1) - 0.8;
  const yB = (x) => base + 2 * vnoise(x, 2, 7, seed + 2);
  const cx0 = (y) => x0 + 9 * vnoise(0, y, 16, seed + 3) - 4 + (y > rim ? (y - rim) * -0.08 : 0);
  const cx1 = (y) => x1 - 9 * vnoise(1, y, 16, seed + 4) + 4 + (y > rim ? (y - rim) * 0.08 : 0);
  for (let x = Math.floor(x0 - 8); x <= x1 + 8; x += 1) {
    for (let y = Math.floor(top - 2); y <= base + 10; y += 1) {
      const l = cx0(y); const r = cx1(y);
      const t = yT(x); const rr = yR(x); const bb = yB(x);
      const b = bayer(x, y);
      // scree fanning out at the foot, and the mesa's shadow cast east along the ground
      if (y > bb - 1) {
        if (x > r && x < r + 10 && y < bb + 8) px(x, y, 'rgba(60,24,40,0.18)');
        const fan = (y - bb) / 10;
        if (x > l - 5 * fan && x < r + 5 * fan && fan < 1 && b < (1 - fan) * 0.9 && h2(x, y, seed + 9) < 0.7) px(x, y, h2(x >> 1, y, seed) < 0.5 ? R[3] : CR[1]);
        continue;
      }
      if (x < l || x > r || y < t) continue;
      if (y < rr) {
        // the plateau top: sun-baked rock with sage
        const n = vnoise(x, y, 12, seed + 5) * 0.7 + vnoise(x, y, 4, seed + 11) * 0.3;
        let c = n < 0.36 ? R[5] : n < 0.4 ? (b < 0.5 ? R[5] : S[4]) : n < 0.64 ? S[4] : n < 0.68 ? (b < 0.5 ? S[4] : S[5]) : S[5];
        if (vnoise(x, y, 9, seed + 12) > 0.8) c = R[4];
        if (y < t + 1.5 || x < l + 1.5) c = R[7];
        else if (y > rr - 2.2) c = y > rr - 1.2 ? R[7] : R[6];
        if (h2(x, y, seed + 6) > 0.975) c = SG[2];
        if (h2(x >> 1, y >> 1, seed + 7) > 0.988) { c = SG[4]; }
        if (x > r - 1.5) c = R[4];
        px(x, y, c);
        continue;
      }
      // the cliff face: bands, dark gullies, lit left, shade on the right
      const d = y - rr;
      const band = BANDS[Math.floor((d + 2 * vnoise(x, 0, 13, seed + 8)) / 4) % BANDS.length];
      let c = band;
      const gul = vnoise(x, 0, 5, seed + 10);
      if (gul < 0.22) c = mix(c, R[1], 0.55);
      else if (gul < 0.34 && b < 0.5) c = mix(c, R[1], 0.3);
      if (gul > 0.8 && b < 0.5) c = mix(c, '#ffe0b0', 0.25);
      const shade = (x - l) / (r - l);
      if (shade > 0.78) c = mix(c, R[0], (shade - 0.78) * 2.2);
      if (x < l + 1.5) c = mix(c, R[7], 0.5);
      if (d < 1.2) c = R[2]; // the rim's shadow line
      if (y > bb - 2) c = INK;
      px(x, y, c);
    }
  }
}

/** A small butte at the map's edge (no holes, smaller). */
const butte = (px, x0, x1, top, rim, base, seed) => mesaF(px, { x0, x1, top, rim, base }, seed);

// ---------- the gorge ----------

/** The gorge's middle line and its half width at x. */
export function gorgeAt(G, x) {
  const P = G.pts; const HW = G.hw;
  const lerp = (arr, k) => { if (x <= arr[0][0]) return arr[0][k]; for (let i = 1; i < arr.length; i += 1) if (x <= arr[i][0]) { const t = (x - arr[i - 1][0]) / (arr[i][0] - arr[i - 1][0]); return arr[i - 1][k] + (arr[i][k] - arr[i - 1][k]) * t; } return arr[arr.length - 1][k]; };
  const cy = lerp(P, 1) + 2.4 * Math.sin(x / 17) + 1.2 * Math.sin(x / 6.3);
  const hw = x < P[0][0] ? -1 : lerp(HW, 1) + 1.4 * Math.sin(x / 9.1 + 1);
  return { cy, hw, yN: cy - hw, yS: cy + hw, face: hw * 1.05 };
}

function gorgeF(px, L, seed) {
  const G = L.gorge;
  for (let x = Math.floor(G.pts[0][0]) - 2; x < L.W; x += 1) {
    const g = gorgeAt(G, x);
    if (g.hw < 1) continue;
    const yN = g.yN; const yS = g.yS; const fb = yN + g.face; // the foot of the north wall
    for (let y = Math.floor(yN - 3); y <= yS + 3; y += 1) {
      const b = bayer(x, y);
      if (y < yN) { if (y >= yN - 2) px(x, y, y < yN - 1 ? S[6] : S[7]); continue; }
      if (y > yS) { if (y <= yS + 2 && b < 0.6) px(x, y, 'rgba(60,24,40,0.3)'); continue; }
      if (y < fb) {
        // the north wall's striped face, carved into buttresses and gullies, darkening down into the gorge
        const d = y - yN;
        const gul = vnoise(x, 0, 7, seed + 1) * 0.7 + vnoise(x, 0, 3, seed + 9) * 0.3;
        const sag = (gul - 0.5) * 5; // the bands bow down in the gullies
        const bi = Math.floor((d + sag + 2 * vnoise(x, 0, 19, seed)) / 5);
        let c = GBANDS[((bi % GBANDS.length) + GBANDS.length) % GBANDS.length];
        if (gul < 0.36) c = mix(c, R[1], 0.25 + (0.36 - gul) * 2); // gullies in shade
        else if (gul > 0.66) c = mix(c, '#ffe6b8', (gul - 0.66) * 0.9); // buttresses catch the sun
        // the edge between them, a crisp dark line on the gully's east side
        if (Math.abs(gul - 0.36) < 0.025 && d > 2) c = mix(c, R[0], 0.4);
        c = mix(c, R[0], clamp((d / g.face) ** 1.4 * 0.7, 0, 0.62));
        if (d < 1) c = R[7]; else if (d < 2) c = R[6];
        px(x, y, c);
        continue;
      }
      // the floor: rubble banks and the green river
      const fl = yS - fb; const v = (y - fb) / Math.max(1, fl);
      const mid = 0.5 + 0.12 * Math.sin(x / 21 + 2);
      const rw = 0.22 + 0.08 * vnoise(x, 1, 15, seed + 2);
      const inRiver = Math.abs(v - mid) < rw;
      let c;
      if (inRiver) {
        const e = rw - Math.abs(v - mid);
        c = e < 0.05 ? WA[4] : e < 0.1 ? WA[2] : WA[1];
        if (h2(Math.floor(x / 4), y, seed + 3) > 0.86 && (x + y) % 2) c = WA[5];
        if (vnoise(x, y, 7, seed + 4) > 0.8 && b < 0.4) c = WA[6]; // riffles
      } else {
        c = h2(x >> 1, y >> 1, seed + 5) < 0.5 ? R[3] : R[2];
        if (h2(x, y, seed + 6) > 0.9) c = CR[1];
        if (v < 0.16 || (v < 0.24 && b < 0.5)) c = mix(c, R[0], 0.45); // the shade at the wall's foot
      }
      // the south wall hides in shadow: a dark lip
      if (y > yS - 3) c = y > yS - 1 ? S[6] : y > yS - 2 ? S[3] : R[1];
      if (inRiver && y > yS - 5 && y <= yS - 3) c = mix(c, R[0], 0.4);
      px(x, y, c);
    }
  }
}

// ---------- the railway ----------

/** The track's middle line, a loop with round corners (smooth enough for the rails). */
/** A smooth curve through points (Catmull-Rom), closed into a loop or open; n steps per span. */
export function smoothPts(P, closed = false, n = 8) {
  const out = []; const N = P.length;
  const g = (i) => (closed ? P[(i + N) % N] : P[Math.max(0, Math.min(N - 1, i))]);
  const spans = closed ? N : N - 1;
  for (let i = 0; i < spans; i += 1) {
    const [p0, p1, p2, p3] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
    for (let k = 0; k < n; k += 1) {
      const t = k / n; const t2 = t * t; const t3 = t2 * t;
      out.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  out.push(closed ? out[0] : P[N - 1]);
  return out;
}

export function railLoop(box, r) {
  const { x0, y0, x1, y1 } = box;
  const pts = [];
  const arc = (cx, cy, a0) => { for (let i = 0; i <= 8; i += 1) { const a = a0 + (i / 8) * (Math.PI / 2); pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } };
  arc(x1 - r, y0 + r, -Math.PI / 2); arc(x1 - r, y1 - r, 0); arc(x0 + r, y1 - r, Math.PI / 2); arc(x0 + r, y0 + r, Math.PI);
  pts.push(pts[0]);
  return pts;
}

function railF(px, L, seed, skip) {
  const Fd = pathField([L.rail], 9);
  for (let y = 0; y < L.H; y += 1) for (let x = 0; x < L.W; x += 1) {
    const f = Fd(x, y);
    if (f.d > 8 || skip(x, y)) continue;
    const b = bayer(x, y); const a = f.off;
    // ballast
    let c = null;
    if (f.d < 6.5 || (f.d < 8 && b < (8 - f.d) / 2)) c = h2(x, y, seed) < 0.5 ? GY[3] : GY[4];
    if (f.d > 5.5 && c) c = GY[2];
    // ties every 4
    const ta = ((f.along % 4) + 4) % 4;
    if (Math.abs(a) < 5.2 && ta < 2) c = ta < 1 ? WD[2] : WD[1];
    // two rails
    if (Math.abs(Math.abs(a) - 3) < 0.6) c = ST[4];
    else if (Math.abs(Math.abs(a) - 3) < 1.2 && Math.abs(a) > 3) c = ST[2];
    if (c) px(x, y, c);
  }
}

/** The timber trestle across the gorge: bents standing on the gorge floor, the deck on top. */
function trestleF(px, L, x, seed) {
  const G = L.gorge;
  const g = gorgeAt(G, x);
  const yN = Math.round(g.yN) - 4; const yS = Math.round(g.yS) + 4;
  const w = 14; const X = x - w / 2;
  // bents, back (north) to front: two raking legs, a plumb post, girts and X braces, each outlined
  const bents = [];
  for (let yb = yN + 8; yb < yS - 10; yb += 24) bents.push(yb);
  for (const yb of bents) {
    const foot = Math.min(yb + g.face + 8, g.yS - 1);
    const hgt = foot - yb;
    if (hgt < 4) continue;
    const at = (k) => { const s = 3 + (k / hgt) * 10; return [Math.round(X + 1 - s), Math.round(X + w - 2 + s)]; };
    // its shadow on the floor
    for (let xx = at(hgt)[0] + 3; xx <= at(hgt)[1] + 5; xx += 1) px(xx, foot + 1, 'rgba(30,10,20,0.35)');
    for (let k = 0; k <= hgt; k += 1) {
      const [lx, rx] = at(k); const y = yb + k; const mx = Math.round(X + w / 2 - 1);
      // girts every 8 rows: a full beam
      if (k % 8 === 0) { for (let xx = lx - 1; xx <= rx + 1; xx += 1) { px(xx, y - 1, INK); px(xx, y, WD[5]); px(xx, y + 1, WD[3]); px(xx, y + 2, INK); } continue; }
      // X braces between girts
      const t = (k % 8) / 8;
      px(Math.round(lx + (rx - lx) * t), y, WD[4]); px(Math.round(rx - (rx - lx) * t), y, WD[3]);
      // legs: ink, light, mid, ink
      for (const xx of [lx, rx, mx]) { px(xx - 1, y, INK); px(xx, y, WD[5]); px(xx + 1, y, WD[3]); px(xx + 2, y, INK); }
    }
  }
  // the deck
  for (let y = yN; y <= yS; y += 1) for (let xx = Math.round(X) - 1; xx <= X + w; xx += 1) {
    const e = xx - X;
    let c = (y % 4) < 2 ? WD[4] : WD[3];
    if (e < 0 || e >= w - 1) c = e < 0 ? WD[5] : WD[0];
    if (Math.abs(e - 3.5) < 0.6 || Math.abs(e - 9.5) < 0.6) c = ST[4];
    else if (Math.abs(e - 4.2) < 0.6 || Math.abs(e - 10.2) < 0.6) c = ST[2];
    px(xx, y, c);
  }
  for (let y = yN; y <= yS; y += 1) px(Math.round(X + w), y, 'rgba(30,10,20,0.4)', 2, 1);
}

/** A rope bridge across the gorge for walkers: planks on ropes, sagging a little. */
function ropeBridgeF(px, B, seed) {
  const { x: X, y: Y, w, h } = B;
  for (let y = Y; y < Y + h; y += 1) {
    const t = (y - Y) / h; const sag = Math.sin(t * Math.PI);
    for (let x = X + 2; x < X + w - 2; x += 1) {
      const pl = Math.floor((y - Y) / 3);
      const gap = (y - Y) % 3 === 2;
      let c = gap ? 'rgba(40,10,20,0.6)' : h2(pl, 0, seed) < 0.3 ? WD[3] : WD[4];
      if (!gap && x === X + 2) c = WD[5];
      if (!gap && sag > 0.5 && x === X + w - 3) c = WD[2];
      px(x, y, c);
    }
    // rope rails, with posts at each end
    px(X, y, WD[5]); px(X + 1, y, '#e8d4a4'); px(X + w - 2, y, '#c8b484'); px(X + w - 1, y, WD[1]);
    if ((y - Y) % 6 === 0) { px(X + 1, y, WD[2]); px(X + w - 2, y, WD[2]); }
  }
  for (const [x, y] of [[X - 1, Y - 3], [X + w - 3, Y - 3], [X - 1, Y + h - 2], [X + w - 3, Y + h - 2]]) {
    spr(px, x, y - 4, 4, 8, (bb) => { bb.rect(0, 0, 4, 8, WD[3], 'wood'); bb.rect(0, 0, 1, 8, WD[5], 'wood'); bb.rect(3, 0, 1, 8, WD[1], 'wood'); bb.rect(0, 0, 4, 1, WD[6], 'wood'); });
  }
}

// ---------- hot springs and the geyser ----------

/** A hot pool: deep blue middle, sinter rim, rings of orange and yellow mats. */
function hotPoolF(px, p, seed) {
  const Z = { x: p.x - p.rx, y: p.y - p.ry, w: p.rx * 2, h: p.ry * 2 };
  for (let y = Z.y - 8; y < Z.y + Z.h + 8; y += 1) for (let x = Z.x - 10; x < Z.x + Z.w + 10; x += 1) {
    const k = oval(Z, x, y) + (vnoise(x, y, 5, seed) - 0.5) * 0.12;
    const b = bayer(x, y);
    if (k < -0.9) continue;
    let c;
    if (k > 0.55) c = k > 0.8 ? WW.pool[0] : k > 0.68 ? WW.pool[1] : WW.pool[2];
    else if (k > 0.42) c = WW.pool[3];
    else if (k > 0.32) c = WW.pool[4];
    else if (k > 0.22) c = WW.sinter[3];
    else if (k > 0.05) c = p.mats ? WW.mat[5] : WW.sinter[2];
    else if (k > -0.3) c = p.mats ? (k > -0.12 ? WW.mat[3] : WW.mat[2]) : WW.sinter[1];
    else if (k > -0.65) { if (!p.mats || b > (k + 0.65) * 2.6) { if (b < 0.6) c = WW.sinter[1]; } else c = WW.mat[1]; }
    else if (b < (k + 0.9) * 2.4) c = WW.sinter[2];
    if (!c) continue;
    if (k > 0.55 && h2(x, y, seed + 1) > 0.97) c = WW.pool[5];
    // a bright north edge where the light catches the water
    if (k > 0.3 && k < 0.42 && y < p.y) c = '#ffffff';
    px(x, y, c);
  }
}

/** The watering hole under the windmill: muddy banks, green-blue water, reeds and hoof prints. */
function waterholeF(px, Z, seed) {
  for (let y = Z.y - 6; y < Z.y + Z.h + 6; y += 1) for (let x = Z.x - 8; x < Z.x + Z.w + 8; x += 1) {
    const k = oval(Z, x, y) + (vnoise(x, y, 6, seed) - 0.5) * 0.16;
    const b = bayer(x, y); const north = y < Z.y + Z.h / 2;
    if (k < -0.5) continue;
    let c;
    if (k < -0.25) { if (b < (k + 0.5) * 3) c = S[3]; }
    else if (k < 0) c = h2(x, y, seed + 2) < 0.15 ? S[1] : S[2]; // the mud
    else if (k < 0.1) c = north ? WA[1] : WA[5];
    else c = k > 0.55 ? WA[1] : k > 0.3 ? WA[2] : WA[3];
    if (c && k > 0.15 && h2(x >> 2, y, seed + 3) > 0.9 && (x + y) % 2) c = WA[5];
    if (c) px(x, y, c);
  }
  // reeds at the ends, hoof prints in the mud
  for (const [fx, fy] of [[0.04, 0.4], [0.1, 0.75], [0.92, 0.3], [0.96, 0.62]]) {
    const x = Math.round(Z.x + fx * Z.w); const y = Math.round(Z.y + fy * Z.h);
    for (let k = 0; k < 5; k += 1) { px(x + (k % 3) - 1, y - k, k < 2 ? SG[2] : SG[4]); }
    px(x, y - 5, '#7a4a2a'); px(x + 1, y - 6, '#7a4a2a');
  }
  for (let i = 0; i < 8; i += 1) { const t = i / 8 * Math.PI * 2; px(Math.round(Z.x + Z.w / 2 + Math.cos(t) * (Z.w / 2 + 1)), Math.round(Z.y + Z.h / 2 + Math.sin(t) * (Z.h / 2 + 1)), S[0]); }
}

/** The geyser's cone of sinter, with a steaming vent. */
function geyserConeF(px, x, y) {
  // a flat apron of sinter round the cone, with bands of orange and yellow mats where the runoff spreads
  const A = { x: x - 30, y: y - 8, w: 60, h: 30 };
  for (let yy = A.y; yy < A.y + A.h + 4; yy += 1) for (let xx = A.x - 4; xx < A.x + A.w + 4; xx += 1) {
    const k = oval(A, xx, yy) + (vnoise(xx, yy, 5, 7) - 0.5) * 0.25; const b = bayer(xx, yy);
    if (k < -0.15 || (k < 0 && b > (k + 0.15) * 6)) continue;
    let c = k > 0.6 ? WW.sinter[3] : k > 0.4 ? WW.sinter[2] : k > 0.25 ? WW.mat[5] : k > 0.12 ? WW.mat[4] : WW.mat[3];
    if (k <= 0.05) c = WW.mat[2];
    if (Math.sin((xx - x) * 0.5 + (yy - y) * 0.15) > 0.85 && k < 0.5 && k > 0.1) c = WW.mat[3]; // channels
    px(xx, yy, c);
  }
  shadow(px, x + 2, y + 2, 18, 5, 0.16);
  spr(px, x - 16, y - 13, 32, 15, (b) => {
    for (let yy = 0; yy < 15; yy += 1) for (let xx = 0; xx < 32; xx += 1) {
      if (yy < 3 && Math.abs(xx - 15.5) > 3 + yy) continue;
      const w = 4 + yy * 0.75 + (yy > 9 ? (yy - 9) * 1.4 : 0); // a low mound, wider at the foot
      if (Math.abs(xx - 15.5) > w) continue;
      const tier = Math.floor(yy / 3.5);
      let c = xx < 15.5 - w * 0.3 ? WW.sinter[2] : xx > 15.5 + w * 0.45 ? '#8a8278' : WW.sinter[1];
      if (yy % 4 === 3) c = '#7a7268'; // terrace lips, in shade
      if (yy % 4 === 0) c = xx > 18 ? WW.sinter[2] : WW.sinter[3];
      if (yy % 4 === 0 && xx < 16) c = WW.sinter[4];
      if (tier >= 2 && Math.abs(xx - 15.5) > w - 2) c = yy % 2 ? WW.mat[3] : WW.mat[4];
      b.set(xx, yy, c, 'white');
    }
    // the vent, wet and dark
    for (let xx = 12; xx < 20; xx += 1) b.set(xx, 0, xx < 14 || xx > 17 ? '#6a5a5a' : '#2a1e22', 'dark');
    for (let xx = 13; xx < 19; xx += 1) b.set(xx, 1, '#4a3a3a', 'dark');
  });
  // a little steam
  for (let k = 0; k < 14; k += 1) { const yy = y - 16 - k; const xx = x + Math.round(Math.sin(k / 2.5) * 2); if (k % 2 === 0) px(xx - 1, yy, 'rgba(255,255,255,0.5)', 3, 1); }
}

// ---------- buildings ----------

/** Horizontal clapboards: a wall in a color. */
function boards(b, x0, y0, w, h, base, tag) {
  const r = [mix(base, INK, 0.35), mix(base, INK, 0.15), base, mix(base, '#fff6dc', 0.25)];
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const v = y % 4;
    let c = v === 3 ? r[0] : v === 0 ? r[3] : r[2];
    if (h2(x >> 3, (y >> 2) + 50, 7) < 0.12 && v === 1) c = r[1];
    b.set(x0 + x, y0 + y, c, tag);
  }
}
function window4(b, x, y, w = 8, h = 9, lit = false) {
  b.rect(x - 1, y - 1, w + 2, h + 2, WD[5], 'wood');
  for (let yy = 0; yy < h; yy += 1) for (let xx = 0; xx < w; xx += 1) {
    let c = lit ? (yy < h / 2 ? '#ffe9a0' : '#f6c860') : (xx + yy < 5 ? '#b8e4f4' : '#5a8aa8');
    if (xx === Math.floor(w / 2) || yy === Math.floor(h / 2)) c = WD[4];
    b.set(x + xx, y + yy, c, 'glass');
  }
  b.rect(x - 2, y + h + 1, w + 4, 1, WD[2], 'wood');
}

/** The ranch house: a long log-and-board house with a porch along the front and a red roof. */
function ranchF(px, X, Y, w, h, o) {
  shadow(px, X + w / 2 + 3, Y + h, w / 2 + 2, 5, 0.25);
  const roof = o.roof || '#c84a3a'; const rr = [mix(roof, INK, 0.5), mix(roof, INK, 0.28), roof, mix(roof, '#fff0d0', 0.22)];
  const rh = Math.round(h * 0.42);
  spr(px, X, Y - 6, w, h + 6, (b) => {
    // chimney
    b.rect(w - 22, 0, 8, 12, R[4], 'red'); b.rect(w - 22, 0, 8, 2, R[6], 'red'); b.rect(w - 16, 2, 2, 10, R[2], 'red');
    // roof: rows of shingles, a ridge, eaves overhanging
    for (let y = 6; y < 6 + rh; y += 1) for (let x = 0; x < w; x += 1) {
      const v = (y - 6) % 4; const off = Math.floor((y - 6) / 4) % 2 ? 3 : 0;
      let c = v === 3 ? rr[0] : v === 0 ? rr[3] : rr[2];
      if ((x + off) % 6 === 0 && v !== 0) c = rr[1];
      if (y === 6) c = mix(roof, '#ffffff', 0.4);
      if (x < 2) c = rr[3]; else if (x > w - 3) c = rr[0];
      b.set(x, y, c, 'roof');
    }
    // the wall: logs
    const wy = 6 + rh; const wh = h - rh - 2;
    for (let y = wy; y < wy + wh; y += 1) for (let x = 3; x < w - 3; x += 1) {
      const v = (y - wy) % 5;
      let c = v === 0 ? WD[5] : v === 4 ? WD[2] : v === 3 ? WD[3] : WD[4];
      if ((x === 3 || x === w - 4) && v < 3) c = WD[6];
      b.set(x, y, c, 'wood');
    }
    // porch roof (a lower lean-to over the front), posts
    const py = wy + 2;
    for (let x = 0; x < w; x += 1) { b.set(x, py, rr[3], 'roof'); b.set(x, py + 1, rr[2], 'roof'); b.set(x, py + 2, rr[0], 'roof'); }
    for (const x of [4, Math.round(w * 0.36), Math.round(w * 0.64), w - 6]) b.rect(x, py + 3, 2, wh - 5, WD[5], 'wood');
    // windows and the door (the kid's color)
    window4(b, 14, py + 8, 10, 9, false); window4(b, w - 26, py + 8, 10, 9, false);
    const dx = Math.round(w / 2 - 6);
    b.rect(dx - 1, py + 5, 14, wh - 6, WD[1], 'wood');
    b.rect(dx, py + 6, 12, wh - 7, o.door || '#e03131', 'red');
    b.rect(dx + 1, py + 7, 4, wh - 9, mix(o.door || '#e03131', '#ffffff', 0.2), 'red');
    b.set(dx + 9, py + 6 + Math.round((wh - 7) / 2), '#ffd84a', 'gold');
    // porch floor and steps
    b.rect(1, h + 1, w - 2, 3, WD[3], 'wood'); b.rect(1, h + 1, w - 2, 1, WD[5], 'wood');
    b.rect(dx - 2, h + 4, 16, 2, WD[4], 'wood');
    // a horseshoe over the door, a rocking chair
    b.set(dx + 5, py + 4, '#9a9aa8', 'steel'); b.set(dx + 6, py + 4, '#9a9aa8', 'steel'); b.set(dx + 4, py + 3, '#9a9aa8', 'steel'); b.set(dx + 7, py + 3, '#9a9aa8', 'steel');
    b.rect(w - 14, h - 6, 6, 1, WD[1], 'wood'); b.rect(w - 14, h - 12, 1, 7, WD[1], 'wood'); b.rect(w - 15, h - 1, 8, 1, WD[2], 'wood');
  });
}

/** A false-fronted building: a tall square face with a sign, a porch roof, a boardwalk. */
function frontF(px, X, Y, w, h, o) {
  shadow(px, X + w / 2 + 3, Y + h, w / 2 + 2, 5, 0.25);
  const wall = o.wall || '#5a8ab8';
  spr(px, X, Y - 10, w, h + 10, (b) => {
    // the side roof behind the false front (peeks out)
    for (let y = 10; y < 22; y += 1) for (let x = 4; x < w - 4; x += 1) b.set(x, y, y % 3 === 0 ? GY[1] : GY[2], 'gray');
    // the false front with its stepped top
    const top = (x) => (x < 6 || x > w - 7 ? 12 : x < 14 || x > w - 15 ? 6 : 0);
    for (let x = 0; x < w; x += 1) for (let y = top(x); y < h + 4; y += 1) {
      const v = y % 4; let c = v === 3 ? mix(wall, INK, 0.3) : v === 0 ? mix(wall, '#fff6dc', 0.22) : wall;
      if (x === 0) c = mix(wall, '#ffffff', 0.25); else if (x === w - 1) c = mix(wall, INK, 0.4);
      b.set(x, y, c, 'wood');
    }
    // cornice trim on the steps
    for (let x = 0; x < w; x += 1) { const t = top(x); b.set(x, t, WW.paint.white, 'white'); b.set(x, t + 1, mix(WW.paint.white, INK, 0.2), 'white'); }
    // the sign board
    const sw = w - 24; const sx = 12;
    b.rect(sx - 1, 7, sw + 2, 12, WD[1], 'wood'); b.rect(sx, 8, sw, 10, WW.paint.white, 'white');
    if (o.sign === 'note') {
      // a big music note
      const nx = sx + Math.round(sw / 2) - 4;
      b.rect(nx, 13, 3, 3, '#3a2a4a', 'dark'); b.rect(nx + 6, 12, 3, 3, '#3a2a4a', 'dark'); b.rect(nx + 2, 9, 1, 5, '#3a2a4a', 'dark'); b.rect(nx + 8, 9, 1, 4, '#3a2a4a', 'dark'); b.rect(nx + 2, 9, 7, 1, '#3a2a4a', 'dark'); b.rect(nx + 2, 10, 7, 1, '#3a2a4a', 'dark');
      for (let i = 0; i < 4; i += 1) { b.set(sx + 3 + i * 2, 10, '#d4a020', 'gold'); b.set(sx + sw - 4 - i * 2, 15, '#d4a020', 'gold'); }
    } else if (o.sign === 'bread') {
      const nx = sx + Math.round(sw / 2) - 6;
      for (let yy = 0; yy < 6; yy += 1) for (let xx = 0; xx < 12; xx += 1) if (inEll(xx, yy, 6, 4, 6, 3.8)) b.set(nx + xx, 10 + yy, yy < 2 ? '#f0b060' : yy < 4 ? '#d88838' : '#a85a28', 'gold');
      b.set(nx + 3, 11, '#fff0c0', 'gold'); b.set(nx + 6, 11, '#fff0c0', 'gold'); b.set(nx + 9, 11, '#fff0c0', 'gold');
    }
    // porch roof on posts
    const py = Math.round(h * 0.46);
    for (let x = -2; x < w + 2; x += 1) { b.set(x, py, GY[4], 'gray'); b.set(x, py + 1, GY[3], 'gray'); b.set(x, py + 2, GY[1], 'gray'); }
    for (const x of [-1, Math.round(w / 3), Math.round((2 * w) / 3), w - 1]) b.rect(x, py + 3, 2, h - py + 1, WD[5], 'wood');
    // big shop windows and the door (swinging doors at the music hall)
    window4(b, 6, py + 7, 12, 11, o.lit); window4(b, w - 18, py + 7, 12, 11, o.lit);
    const dx = Math.round(w / 2 - 6);
    b.rect(dx - 1, py + 5, 14, h - py - 1, WD[1], 'wood');
    if (o.sign === 'note') {
      b.rect(dx, py + 6, 12, h - py - 2, '#2a1e2a', 'dark');
      b.rect(dx, py + 9, 5, 9, WD[4], 'wood'); b.rect(dx + 7, py + 9, 5, 9, WD[4], 'wood');
      for (let k = 0; k < 4; k += 1) { b.set(dx + 1, py + 10 + k * 2, WD[2], 'wood'); b.set(dx + 8, py + 10 + k * 2, WD[2], 'wood'); }
    } else {
      b.rect(dx, py + 6, 12, h - py - 2, o.door || WD[3], 'wood');
      b.rect(dx + 2, py + 8, 8, 6, '#b8e4f4', 'glass');
    }
    // the boardwalk
    b.rect(-3, h + 4, w + 6, 4, WD[4], 'wood');
    for (let x = -3; x < w + 3; x += 5) b.rect(x, h + 4, 1, 4, WD[2], 'wood');
    b.rect(-3, h + 4, w + 6, 1, WD[6], 'wood');
  });
}

/** The railway depot: low, a deep overhanging roof, a bay window for the station master, a sign. */
function depotF(px, X, Y) {
  const w = 70; const h = 40;
  shadow(px, X + w / 2 + 3, Y + h + 2, w / 2 + 4, 5, 0.25);
  spr(px, X, Y, w, h + 10, (b) => {
    const rr = ['#2e3e5a', '#3c5274', '#4e6a92', '#6a88b0', '#9ab4d4'];
    for (let y = 0; y < 18; y += 1) for (let x = -4 + Math.round(y / 4); x < w + 4 - Math.round(y / 4) * 0 ; x += 1) {
      const v = y % 3; let c = v === 2 ? rr[1] : v === 0 ? rr[3] : rr[2];
      if (y === 0) c = rr[4];
      if (y === 17) c = rr[0];
      b.set(x, y, c, 'blue');
    }
    // the wall: yellow boards, white trim
    for (let y = 18; y < h + 2; y += 1) for (let x = 2; x < w - 2; x += 1) { const v = y % 4; b.set(x, y, v === 3 ? '#b88a3a' : v === 0 ? '#f8d888' : '#e8b858', 'wood'); }
    // the bay window and windows
    b.rect(w / 2 - 9, 20, 18, 16, WW.paint.white, 'white');
    window4(b, w / 2 - 7, 22, 14, 11, false);
    window4(b, 8, 23, 8, 10); b.rect(w - 22, 21, 12, h - 20, '#6a3a30', 'wood'); b.rect(w - 20, 23, 8, 6, '#b8e4f4', 'glass');
    // the station sign on the roof edge
    b.rect(w / 2 - 14, 13, 28, 6, WW.paint.white, 'white');
    for (let i = 0; i < 9; i += 1) b.set(w / 2 - 11 + i * 3, 15 + (i % 2), '#2a2a3a', 'dark');
    // brackets under the eaves
    for (const x of [0, 12, w - 14, w - 2]) { b.set(x, 18, WD[2], 'wood'); b.set(x + 1, 19, WD[2], 'wood'); }
    // platform
    b.rect(-8, h + 2, w + 16, 7, GY[4], 'gray');
    for (let x = -8; x < w + 8; x += 6) b.rect(x, h + 2, 1, 7, GY[2], 'gray');
    b.rect(-8, h + 2, w + 16, 1, GY[5], 'gray');
    // a luggage cart and a bell
    b.rect(-6, h - 4, 8, 4, WD[3], 'wood'); b.rect(-6, h - 6, 3, 2, '#a06a3a', 'wood'); b.rect(-2, h - 7, 4, 3, '#7a4a3a', 'wood');
    b.rect(w + 2, 18, 1, h - 16, ST[2], 'steel'); b.rect(w, 16, 5, 4, '#d4a020', 'gold');
  });
}

/** A water tank on legs by the track, with its spout. */
function waterTowerF(px, X, Y) {
  shadow(px, X + 13, Y + 50, 15, 4, 0.22);
  spr(px, X, Y, 26, 50, (b) => {
    // legs and braces
    for (let y = 26; y < 50; y += 1) { const s = Math.round((y - 26) / 6); b.set(3 - s, y, WD[2], 'wood'); b.set(4 - s, y, WD[3], 'wood'); b.set(21 + s, y, WD[2], 'wood'); b.set(22 + s, y, WD[1], 'wood'); b.set(12, y, WD[2], 'wood'); b.set(13, y, WD[3], 'wood'); }
    for (let k = 0; k < 18; k += 1) { b.set(3 + k, 30 + Math.round(k * 0.8), WD[2], 'wood'); b.set(22 - k, 30 + Math.round(k * 0.8), WD[1], 'wood'); }
    // the tank: staves with iron hoops, a cone lid
    for (let y = 6; y < 27; y += 1) for (let x = 1; x < 25; x += 1) {
      let c = x % 3 === 0 ? WD[3] : WD[4];
      if (x < 4) c = WD[5]; else if (x > 20) c = WD[2];
      if (y === 10 || y === 18 || y === 25) c = ST[1];
      b.set(x, y, c, 'wood');
    }
    for (let y = 0; y < 7; y += 1) for (let x = 12 - y * 2; x < 14 + y * 2; x += 1) b.set(x, y, y === 0 ? GY[5] : x < 13 ? GY[4] : GY[2], 'gray');
    // the spout, hanging up
    b.rect(23, 18, 2, 3, ST[2], 'steel'); for (let k = 0; k < 8; k += 1) b.set(25 + Math.round(k * 0.4), 18 + k, ST[3], 'steel');
  });
}

/** The windmill over the stock tank: a lattice tower, a wheel of blades, a tail vane. */
function windmillF(px, X, Y) {
  shadow(px, X + 10, Y + 50, 10, 3, 0.2);
  spr(px, X, Y, 22, 52, (b) => {
    for (let y = 14; y < 52; y += 1) { const s = (52 - y) / 38 * 6; b.set(Math.round(4 + s), y, GY[1], 'gray'); b.set(Math.round(17 - s), y, GY[0], 'gray'); }
    for (let y = 18; y < 52; y += 6) for (let x = Math.round(4 + (52 - y) / 38 * 6); x <= 17 - (52 - y) / 38 * 6; x += 1) b.set(x, y, GY[2], 'gray');
    // the wheel
    for (let a = 0; a < 18; a += 1) {
      const t = (a / 18) * Math.PI * 2;
      for (let r = 3; r < 10; r += 1) b.set(Math.round(11 + Math.cos(t) * r), Math.round(9 + Math.sin(t) * r * 0.95), r > 7 ? GY[5] : a % 2 ? GY[4] : GY[3], 'steel');
    }
    b.rect(10, 8, 3, 3, ST[1], 'steel');
    // the tail vane
    b.rect(12, 9, 9, 1, ST[2], 'steel'); b.rect(18, 6, 4, 5, '#c84a3a', 'red');
  });
}

/** The red barn: a gambrel roof, white X doors, a hayloft door. */
function barnF(px, X, Y) {
  const w = 64; const h = 54;
  shadow(px, X + w / 2 + 3, Y + h, w / 2 + 2, 5, 0.25);
  spr(px, X, Y, w, h, (b) => {
    const top = (x) => { const d = Math.abs(x - w / 2); return d < 14 ? 0 + d * 0.15 : d < 26 ? 2 + (d - 14) * 0.7 : 10 + (d - 26) * 2.5; };
    for (let x = 0; x < w; x += 1) for (let y = Math.round(top(x)); y < 22; y += 1) {
      const v = y % 3; let c = v === 2 ? GY[1] : GY[2];
      if (y === Math.round(top(x))) c = GY[4];
      if (x > w / 2 + 10) c = mix(c, INK, 0.2);
      b.set(x, y, c, 'gray');
    }
    for (let y = 22; y < h; y += 1) for (let x = 2; x < w - 2; x += 1) {
      let c = x % 4 === 0 ? '#86283a' : '#b0383a';
      if (x < 4) c = '#d0584a'; else if (x > w - 5) c = '#6e2232';
      b.set(x, y, c, 'red');
    }
    // the doors with white X frames
    const dx = w / 2 - 13;
    b.rect(dx, 32, 26, h - 32, '#962e38', 'red');
    for (let y = 32; y < h; y += 1) { const t = (y - 32) / (h - 33); b.set(dx, y, '#f4ecdc', 'white'); b.set(dx + 12, y, '#f4ecdc', 'white'); b.set(dx + 13, y, '#f4ecdc', 'white'); b.set(dx + 25, y, '#f4ecdc', 'white'); b.set(Math.round(dx + t * 12), y, '#f4ecdc', 'white'); b.set(Math.round(dx + 12 - t * 12), y, '#f4ecdc', 'white'); b.set(Math.round(dx + 13 + t * 12), y, '#f4ecdc', 'white'); b.set(Math.round(dx + 25 - t * 12), y, '#f4ecdc', 'white'); }
    b.rect(dx, 31, 26, 1, '#f4ecdc', 'white');
    // hayloft
    b.rect(w / 2 - 6, 18, 12, 10, '#f4ecdc', 'white'); b.rect(w / 2 - 5, 19, 10, 8, '#3a2026', 'dark');
    for (let x = w / 2 - 5; x < w / 2 + 5; x += 1) for (let y = 23; y < 27; y += 1) if (h2(x, y, 3) > 0.35) b.set(x, y, h2(x, y, 4) < 0.5 ? '#e8c860' : '#c8a040', 'hay');
  });
}

// ---------- the mine, the tunnel ----------

/** A timber-framed hole in a cliff: the train's tunnel (big, stone arch) or the mine (timbers). */
function portalF(px, X, Y, w, h, kind) {
  if (kind === 'north') {
    // the tunnel's north mouth: a dark cut into the plateau top, timbered, the rails running in
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
      const edge = x < 3 || x >= w - 3;
      px(X + x, Y + y, edge ? (x === 0 || x === w - 1 ? WD[1] : WD[4]) : y < 3 ? WD[3] : y < 6 ? '#24161e' : '#120a10');
    }
    for (let x = -2; x < w + 2; x += 1) { px(X + x, Y - 1, WD[5]); px(X + x, Y, WD[3]); px(X + x, Y + 1, INK); }
    return;
  }
  spr(px, X, Y, w, h, (b) => {
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
      const inside = kind === 'tunnel' ? inRound(x, y, 4, 4, w - 8, h + 6, (w - 8) / 2) : x >= 4 && x < w - 4 && y >= 5;
      if (inside) { const d = Math.min(x - 4, w - 5 - x, y - 4); b.set(x, y, d < 2 ? '#1a1018' : d < 4 ? '#24161e' : '#120a10', 'dark'); continue; }
      if (kind === 'tunnel') {
        if (!inRound(x, y, 0, 0, w, h + 10, w / 2)) continue;
        const st = h2(Math.floor((x + (Math.floor(y / 4) % 2) * 3) / 6), Math.floor(y / 4), 9);
        let c = st < 0.5 ? CR[2] : CR[1];
        if (y % 4 === 3 || (x + (Math.floor(y / 4) % 2) * 3) % 6 === 5) c = CR[0];
        b.set(x, y, c, 'cream');
      } else {
        // timbers: two posts and a cap
        if (y < 5) b.set(x, y, y === 0 ? WD[5] : y === 4 ? WD[1] : WD[3], 'wood');
        else if (x < 4) b.set(x, y, x === 0 ? WD[5] : x === 3 ? WD[1] : WD[3], 'wood');
        else if (x >= w - 4) b.set(x, y, x === w - 4 ? WD[4] : x === w - 1 ? WD[0] : WD[2], 'wood');
      }
    }
    if (kind === 'mine') {
      // a sign over the hole, a lantern on a nail
      // a crooked MINE sign
      const sx = w / 2 - 10;
      for (let yy = -9; yy < -1; yy += 1) for (let xx = -1; xx < 22; xx += 1) b.set(sx + xx, yy + Math.round(xx * 0.08), yy === -9 ? WD[6] : WD[4], 'wood');
      const L5 = { M: ['1...1', '11.11', '1.1.1', '1...1', '1...1'], I: ['1', '1', '1', '1', '1'], N: ['1..1', '11.1', '1.11', '1..1', '1..1'], E: ['111', '1..', '11.', '1..', '111'] };
      let lx = sx + 2;
      for (const ch of 'MINE') { const g = L5[ch]; g.forEach((row, ry) => [...row].forEach((c, rx) => { if (c === '1') b.set(lx + rx, -8 + ry + Math.round((lx + rx - sx) * 0.08), '#3a2026', 'dark'); })); lx += g[0].length + 1; }
      b.rect(w - 2, 10, 4, 5, '#f6c84a', 'gold'); b.rect(w - 1, 11, 2, 3, '#fff4b0', 'gold'); b.set(w - 1, 9, ST[2], 'steel');
    }
  }, { pad: kind === 'mine' ? 12 : 4 });
}

/** Mine cart rails from the mine's mouth, with a cart (it rolls out in the life layer). */
function cartRailsF(px, pts) {
  const Fd = pathField([pts], 5);
  const xs = pts.map((p) => p[0]); const ys = pts.map((p) => p[1]);
  for (let y = Math.min(...ys) - 5; y < Math.max(...ys) + 5; y += 1) for (let x = Math.min(...xs) - 5; x < Math.max(...xs) + 5; x += 1) {
    const f = Fd(x, y); if (f.d > 3.5) continue;
    let c = null;
    if ((((f.along % 4) + 4) % 4) < 1.5) c = WD[2];
    if (Math.abs(Math.abs(f.off) - 2) < 0.6) c = ST[3];
    if (c) px(x, y, c);
  }
}
function oreCartF(px, X, Y) {
  shadow(px, X + 7, Y + 11, 8, 2, 0.25);
  spr(px, X, Y, 14, 11, (b) => {
    for (let y = 2; y < 9; y += 1) for (let x = 1 + (y - 2) * 0.2; x < 13 - (y - 2) * 0.2; x += 1) b.set(Math.round(x), y, y === 2 ? ST[4] : x < 4 ? ST[3] : ST[2], 'steel');
    for (let x = 2; x < 12; x += 1) { b.set(x, 1, h2(x, 1, 2) < 0.5 ? '#f6d04a' : '#8a6a5a', 'gold'); if (x > 3 && x < 10) b.set(x, 0, h2(x, 0, 3) < 0.4 ? '#fff09a' : '#6a5a5a', 'gold'); }
    b.rect(2, 9, 3, 2, ST[0], 'steel'); b.rect(9, 9, 3, 2, ST[0], 'steel');
  });
}

// ---------- props ----------

function saguaroF(px, X, Y, s = 1, seed = 0) {
  const h = Math.round(30 * s); const w = 22;
  shadow(px, X + 11, Y + h, 6, 2, 0.22);
  spr(px, X, Y, w, h + 1, (b) => {
    const trunk = (x0, y0, y1, r) => { for (let y = y0; y < y1; y += 1) for (let x = -r; x <= r; x += 1) { const c = x < -r + 1 ? CA[5] : x < 0 ? CA[4] : x === 0 ? CA[3] : x < r ? CA[2] : CA[1]; b.set(x0 + x, y, (y + x) % 3 === 0 && Math.abs(x) < r ? mix(c, '#ffffff', 0.1) : c, 'cactus'); } for (let x = -r + 1; x < r; x += 1) b.set(x0 + x, y0 - 1, CA[4], 'cactus'); };
    trunk(11, 2, h, 3);
    const al = Math.round(h * (0.35 + 0.1 * h2(seed, 1)));
    const ar = Math.round(h * (0.45 + 0.1 * h2(seed, 2)));
    // left arm: out then up
    for (let x = 4; x < 9; x += 1) for (let y = 0; y < 4; y += 1) b.set(x, al + y + 6, y === 0 ? CA[4] : CA[2], 'cactus');
    trunk(5, al - 2, al + 9, 2);
    if (h2(seed, 3) > 0.25) { for (let x = 14; x < 19; x += 1) for (let y = 0; y < 4; y += 1) b.set(x, ar + y + 4, y === 0 ? CA[4] : CA[2], 'cactus'); trunk(18, ar - 4, ar + 7, 2); }
    // a flower on top sometimes
    if (h2(seed, 4) > 0.5) { b.set(10, 0, '#fff4e0', 'white'); b.set(11, 0, '#fff4e0', 'white'); b.set(12, 0, '#f6d04a', 'gold'); }
  }, { soften: ['cactus'] });
}
function pricklyF(px, X, Y, seed = 0) {
  shadow(px, X + 7, Y + 11, 7, 2, 0.2);
  spr(px, X, Y, 16, 12, (b) => {
    const pad = (cx, cy, rx, ry) => { for (let y = -ry; y <= ry; y += 1) for (let x = -rx; x <= rx; x += 1) if (inEll(cx + x, cy + y, cx + 0.5, cy + 0.5, rx + 0.3, ry + 0.3)) b.set(cx + x, cy + y, x + y < -1 ? CA[4] : x + y > 1 ? CA[2] : CA[3], 'cactus'); };
    pad(5, 8, 3, 3); pad(10, 8, 3, 3); pad(7, 4, 3, 2); pad(12, 3, 2, 2);
    for (const [x, y] of [[7, 1], [12, 0], [3, 5]]) if (h2(seed, x) > 0.3) b.set(x, y, '#e8486a', 'red');
  }, { soften: ['cactus'] });
}
function sageF(px, X, Y, r = 6, seed = 0) {
  shadow(px, X + r, Y + r + 1, r + 1, 2, 0.18);
  spr(px, X, Y, r * 2 + 2, r + 3, (b) => {
    for (let y = 0; y < r + 3; y += 1) for (let x = 0; x < r * 2 + 2; x += 1) {
      const k = ((x + 0.5 - r - 1) / (r + 0.5)) ** 2 + ((y + 0.5 - (r + 3) * 0.62) / ((r + 3) * 0.6)) ** 2;
      if (k > 1 || (k > 0.72 && h2(x, y, seed) < 0.5)) continue;
      const lit = y < (r + 3) * 0.45 - (x - r) * 0.1;
      const n = h2(x >> 1, y >> 1, seed + 1);
      b.set(x, y, lit ? (n < 0.4 ? SG[5] : SG[4]) : n < 0.4 ? SG[2] : SG[3], 'sage');
    }
  });
}
function rockF(px, X, Y, r = 5, seed = 0) {
  shadow(px, X + r + 1, Y + r * 1.3, r + 1, 2, 0.2);
  spr(px, X, Y, r * 2 + 2, Math.round(r * 1.5) + 1, (b) => {
    const hh = Math.round(r * 1.5);
    for (let y = 0; y <= hh; y += 1) for (let x = 0; x < r * 2 + 2; x += 1) {
      if (!inEll(x, y, r + 1, hh * 0.62, r + 0.6 + (h2(seed, y) - 0.5), hh * 0.62)) continue;
      const lit = x + y < r + 2; const top = y < hh * 0.35;
      b.set(x, y, top ? R[6] : lit ? R[5] : x > r + 2 ? R[3] : R[4], 'rock');
    }
  });
}
function deadTreeF(px, X, Y) {
  shadow(px, X + 10, Y + 34, 7, 2, 0.2);
  spr(px, X, Y, 22, 35, (b) => {
    const limb = (x0, y0, x1, y1, w) => { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)); for (let i = 0; i <= n; i += 1) { const x = Math.round(x0 + ((x1 - x0) * i) / n); const y = Math.round(y0 + ((y1 - y0) * i) / n); for (let k = 0; k < w; k += 1) b.set(x + k, y, k === 0 ? GY[4] : k === w - 1 ? GY[1] : GY[3], 'gray'); } };
    limb(9, 34, 10, 10, 3); limb(10, 18, 3, 8, 2); limb(11, 14, 18, 4, 2); limb(4, 9, 1, 4, 1); limb(17, 5, 20, 3, 1); limb(10, 10, 9, 2, 2);
  });
}
function skullF(px, X, Y) {
  spr(px, X, Y, 14, 7, (b) => {
    b.rect(4, 1, 6, 5, '#f4ecdc', 'bone'); b.rect(5, 6, 4, 1, '#e0d4c0', 'bone');
    b.set(5, 3, '#3a2a2a', 'dark'); b.set(8, 3, '#3a2a2a', 'dark');
    // horns curling up
    for (const [x, y] of [[3, 1], [2, 1], [1, 0], [0, -1], [10, 1], [11, 1], [12, 0], [13, -1]]) b.set(x, y, '#e8dcc4', 'bone');
  });
}
function wagonF(px, X, Y) {
  shadow(px, X + 20, Y + 24, 21, 3, 0.25);
  spr(px, X, Y, 40, 25, (b) => {
    // the canvas cover: hoops
    for (let y = 0; y < 13; y += 1) for (let x = 3; x < 35; x += 1) {
      if (!inRound(x, y, 3, 0, 32, 20, 9)) continue;
      let c = (x - 3) % 8 === 0 ? '#d8ccb4' : '#f4ecdc';
      if (y < 3) c = '#fffaf0'; if (x > 30) c = '#c8bca4';
      b.set(x, y, c, 'cloth');
    }
    b.rect(30, 3, 5, 9, '#3a2a2e', 'dark');
    // the box
    b.rect(2, 13, 34, 6, WD[3], 'wood'); b.rect(2, 13, 34, 1, WD[5], 'wood');
    for (let x = 2; x < 36; x += 6) b.rect(x, 14, 1, 5, WD[1], 'wood');
    // wheels
    const wheel = (cx, cy, r) => { for (let a = 0; a < 32; a += 1) { const t = (a / 32) * Math.PI * 2; b.set(Math.round(cx + Math.cos(t) * r), Math.round(cy + Math.sin(t) * r), WD[1], 'wood'); } for (let a = 0; a < 6; a += 1) { const t = (a / 6) * Math.PI; for (let k = -r + 1; k < r; k += 1) b.set(Math.round(cx + Math.cos(t) * k), Math.round(cy + Math.sin(t) * k), WD[4], 'wood'); } b.set(cx, cy, ST[2], 'steel'); };
    wheel(8, 20, 4); wheel(30, 20, 4);
    b.rect(36, 16, 6, 1, WD[2], 'wood');
  });
}
function hayF(px, X, Y) {
  shadow(px, X + 7, Y + 9, 8, 2, 0.22);
  spr(px, X, Y, 14, 9, (b) => {
    for (let y = 0; y < 9; y += 1) for (let x = 0; x < 14; x += 1) { let c = y < 2 ? '#f6dc7a' : (x + y) % 3 ? '#e0b848' : '#c89838'; if (x > 11) c = '#b0842e'; b.set(x, y, c, 'hay'); }
    b.rect(4, 0, 1, 9, '#8a6a3a', 'hay'); b.rect(10, 0, 1, 9, '#8a6a3a', 'hay');
  });
}
function barrelF(px, X, Y) {
  shadow(px, X + 4, Y + 10, 5, 2, 0.22);
  spr(px, X, Y, 9, 11, (b) => {
    for (let y = 0; y < 11; y += 1) for (let x = 0; x < 9; x += 1) { let c = x < 2 ? WD[5] : x > 6 ? WD[2] : WD[4]; if (y === 2 || y === 8) c = ST[1]; if (y === 0) c = WD[3]; b.set(x, y, c, 'wood'); }
  });
}
function troughF(px, X, Y) {
  spr(px, X, Y, 26, 12, (b) => {
    // a hitching rail with a water trough
    b.rect(0, 0, 26, 2, WD[4], 'wood'); b.rect(1, 2, 2, 10, WD[3], 'wood'); b.rect(23, 2, 2, 10, WD[2], 'wood');
    b.rect(4, 6, 18, 5, WD[3], 'wood'); b.rect(5, 6, 16, 2, WA[3], 'glass'); b.rect(6, 6, 6, 1, WA[5], 'glass');
  });
}
function lanternF(px, X, Y) {
  spr(px, X, Y, 6, 22, (b) => {
    b.rect(2, 4, 2, 18, WD[2], 'wood'); b.rect(0, 0, 6, 5, ST[1], 'steel'); b.rect(1, 1, 4, 3, '#ffd870', 'gold');
  });
}
function signpostF(px, X, Y) {
  spr(px, X, Y, 16, 20, (b) => {
    b.rect(7, 2, 2, 18, WD[2], 'wood');
    b.rect(0, 3, 14, 5, WD[4], 'wood'); b.set(14, 4, WD[4], 'wood'); b.set(14, 5, WD[4], 'wood'); b.set(15, 5, WD[4], 'wood');
    b.rect(2, 10, 14, 4, WD[3], 'wood'); b.set(1, 11, WD[3], 'wood'); b.set(0, 12, WD[3], 'wood');
    for (let i = 0; i < 4; i += 1) { b.set(2 + i * 3, 5, WD[1], 'wood'); b.set(4 + i * 3, 12, WD[1], 'wood'); }
  });
}
/** A rail fence round the corral. */
function fenceF(px, x0, y0, w, h, gap) {
  const post = (x, y) => spr(px, x, y - 9, 3, 10, (b) => { b.rect(0, 0, 3, 10, WD[3], 'wood'); b.rect(0, 0, 1, 10, WD[5], 'wood'); b.rect(0, 0, 3, 1, WD[6], 'wood'); });
  const railH = (x, y, len) => { for (let k = 0; k < len; k += 1) { px(x + k, y - 7, WD[5]); px(x + k, y - 6, WD[2]); px(x + k, y - 3, WD[5]); px(x + k, y - 2, WD[2]); } };
  const railV = (x, y, len) => { for (let k = 0; k < len; k += 1) { px(x, y + k - 6, WD[4]); px(x + 1, y + k - 6, WD[2]); } };
  railH(x0, y0, w); railV(x0, y0, h); railV(x0 + w - 2, y0, h);
  for (let x = x0; x <= x0 + w; x += 16) post(x - 1, y0);
  for (let y = y0 + 16; y < y0 + h; y += 16) { post(x0 - 1, y); post(x0 + w - 2, y); }
  // the front rail, with a gate gap
  for (let k = 0; k < w; k += 1) { if (gap && k > gap[0] && k < gap[1]) continue; px(x0 + k, y0 + h - 7, WD[5]); px(x0 + k, y0 + h - 6, WD[2]); px(x0 + k, y0 + h - 3, WD[5]); px(x0 + k, y0 + h - 2, WD[2]); }
  for (let x = x0; x <= x0 + w; x += 16) if (!gap || x - x0 <= gap[0] || x - x0 >= gap[1]) post(x - 1, y0 + h);
}

/** A horse standing: side view, bay or paint or gray or palomino; frame 1 lifts a front and a back hoof (trotting). */
export function horseF(px, X, Y, coat = 'bay', dir = 1, frame = 0) {
  const C = { bay: ['#3e1e1c', '#6e3424', '#9a5232', '#c07a4a'], paint: ['#4a2a24', '#8a5038', '#ece4d4', '#ffffff'], gray: ['#4a4a5a', '#7a7a8a', '#a8a8b4', '#d4d4dc'], palomino: ['#7a5020', '#b8843a', '#dcae5e', '#f4d494'] }[coat];
  const mane = coat === 'palomino' ? '#f8f0dc' : coat === 'gray' ? '#3a3a48' : '#24161a';
  const inPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i]; const [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  const NECK = [[12, 7], [16, 1.5], [19.5, 1.5], [19.5, 5], [17.5, 11], [14, 11]];
  const HEAD = [[17, 0.5], [20, -0.5], [24.6, 5], [24.6, 7.2], [22.5, 8], [18.5, 5]];
  shadow(px, X + 12, Y + 20, 11, 2, 0.25);
  spr(px, X, Y + 2, 26, 19, (b) => {
    const s = (x, y, c, t = 'horse') => b.set(dir > 0 ? x : 25 - x, y, c, t);
    for (let y = -1; y < 19; y += 1) for (let x = 0; x < 26; x += 1) {
      const cx = x + 0.5; const cy = y + 0.5;
      const body = ((cx - 9.5) / 7) ** 2 + ((cy - 9) / 3.6) ** 2 <= 1;
      const neck = inPoly(cx, cy, NECK); const head = inPoly(cx, cy, HEAD);
      if (!body && !neck && !head) continue;
      let c = cy < 7 ? C[3] : cy > 11 ? C[1] : C[2];
      if (head) c = cx > 22 ? C[1] : cy < 3 ? C[3] : C[2];
      if (coat === 'paint' && body && h2(x >> 1, y >> 1, 5) > 0.5) c = cy > 10 ? '#d8d0c0' : C[3];
      s(x, y, c);
    }
    // mane down the neck's top, forelock, ears, eye, nostril
    for (let k = 0; k <= 6; k += 1) { const x = Math.round(16 - k * 0.62); const y = Math.round(1.5 + k * 0.85); s(x, y, mane); s(x - 1, y + 1, mane); }
    s(18, 0, mane); s(17, -1, C[1]); s(18, -2, C[1]); s(19, -1, C[2]);
    s(20, 2, '#120a0e', 'dark'); s(24, 6, '#120a0e', 'dark');
    // legs: two front, two back, dark hooves; trotting lifts a pair
    const legs = [[4, 0, frame ? -1 : 0], [7, 0, 0], [14, 0, 0], [16, 0, frame ? -1 : 0]];
    for (const [x, , lift] of legs) {
      const y1 = lift ? 15 : 17;
      for (let y = 12; y <= y1; y += 1) s(x + (lift && y > 14 ? 1 : 0), y, x === 7 || x === 16 ? C[2] : C[1]);
      s(x + (lift ? 1 : 0), y1 + 1, '#1a1014', 'dark');
    }
    // tail: from the rump, falling
    for (let k = 0; k < 8; k += 1) { s(2 - Math.round(k * 0.25), 7 + k, mane); if (k > 1 && k < 6) s(3 - Math.round(k * 0.25), 7 + k, mane); }
  });
}

/** A hoodoo: a tall knobbly spire of striped rock with a cap stone balanced on top. */
function hoodooF(px, X, Y, hgt = 26, seed = 0) {
  shadow(px, X + 6, Y + hgt, 7, 2, 0.22);
  spr(px, X, Y, 13, hgt + 1, (b) => {
    for (let y = 4; y <= hgt; y += 1) {
      const t = (y - 4) / (hgt - 4);
      const w = 2.2 + Math.sin(t * 7 + seed) * 0.9 + t * 2.4;
      for (let x = 0; x < 13; x += 1) {
        const dx = x + 0.5 - 6.5; if (Math.abs(dx) > w) continue;
        let c = BANDS[Math.floor(y / 3) % BANDS.length];
        if (dx < -w + 1.2) c = mix(c, '#ffe6b8', 0.3); else if (dx > w * 0.35) c = mix(c, R[1], 0.4);
        b.set(x, y, c, 'rock');
      }
    }
    for (let y = 0; y < 5; y += 1) for (let x = 2; x < 11; x += 1) if (inEll(x, y, 6.5, 2.5, 4.6, 2.6)) b.set(x, y, y < 2 ? CR[3] : x > 7 ? CR[0] : CR[2], 'cream');
  });
}
/** A prairie dog mound: a ring of dug earth round a dark hole. */
function moundF(px, X, Y) {
  for (let y = -3; y <= 3; y += 1) for (let x = -5; x <= 5; x += 1) {
    if (!inEll(X + x, Y + y, X + 0.5, Y + 0.5, 5.4, 3.4)) continue;
    const hole = inEll(X + x, Y + y, X + 0.5, Y + 0.5, 1.8, 1.2);
    px(X + x, Y + y, hole ? '#2a1418' : y < 0 ? S[6] : x > 2 ? S[2] : S[3]);
  }
}

/** A bison grazing: dark shaggy hump, head down. */
export function bisonF(px, X, Y, dir = 1) {
  shadow(px, X + 12, Y + 16, 12, 2, 0.26);
  spr(px, X, Y, 26, 17, (b) => {
    const s = (x, y, c, t = 'horse') => b.set(dir > 0 ? x : 25 - x, y, c, t);
    for (let y = 3; y < 12; y += 1) for (let x = 3; x < 20; x += 1) if (inEll(x, y, 11, 8, 8.5, 5)) s(x, y, y < 6 ? '#8a5a3a' : y > 10 ? '#3a2420' : '#5a3a2a');
    // the shaggy hump and the head, low
    for (let y = 1; y < 12; y += 1) for (let x = 13; x < 24; x += 1) if (inEll(x, y, 18, 7, 5.5, 6)) s(x, y, y < 5 ? '#6a4630' : '#3e2822');
    for (let y = 8; y < 15; y += 1) for (let x = 20; x < 26; x += 1) if (inEll(x, y, 23, 11.5, 3, 3.5)) s(x, y, y < 10 ? '#3a2420' : '#2a1a1a');
    s(23, 9, '#f4ecdc', 'bone'); s(22, 10, '#1a1014', 'dark'); s(24, 15, '#3a2420');
    for (let y = 11; y < 16; y += 1) { s(6, y, '#3a2420'); s(9, y, '#4a2e24'); s(15, y, '#3a2420'); s(18, y, '#4a2e24'); }
    for (let k = 0; k < 4; k += 1) s(2 - (k > 1 ? 1 : 0), 6 + k, '#2a1a1a');
  });
}

/** A vulture perched, hunched: black body, bald red head. */
export function vultureF(px, X, Y) {
  spr(px, X, Y, 9, 10, (b) => {
    for (let y = 3; y < 10; y += 1) for (let x = 1; x < 8; x += 1) if (inEll(x, y, 4.5, 6.5, 3.5, 3.6)) b.set(x, y, y < 5 ? '#4a4050' : '#2a2430', 'dark');
    b.rect(3, 0, 3, 3, '#c84a4a', 'red'); b.set(5, 1, '#f4ecdc', 'bone'); b.set(6, 2, '#e8c890', 'bone');
    b.rect(2, 3, 5, 1, '#e8e0d8', 'white'); // the ruff
  });
}

// ---------- the painter ----------

export function paintWest(canvas, L, opts = {}, lib = {}) {
  canvas.width = L.W;
  canvas.height = L.H;
  const ctx = canvas.getContext('2d');
  const out = pixelBuffer(L.W, L.H);
  const { px } = out;
  const seed = L.seed || 1849;
  const { W, H } = L;
  const PROPS = lib.PROPS || {};
  const areas = opts.areas || [];
  const G = L.gorge;
  const inGorge = (x, y, pad = 0) => { const g = gorgeAt(G, x); return g.hw > 0 && y > g.yN - pad && y < g.yS + pad; };
  const mesas = L.mesas || [];
  const inMesa = (x, y, pad = 0) => mesas.some((m) => x > m.x0 - pad && x < m.x1 + pad && y > m.top - pad && y < m.base + pad);
  const railF0 = pathField([L.rail], 12);
  const onRail = (x, y, pad = 0) => railF0(x, y).d < 8 + pad;
  const inArea = (x, y, pad) => areas.some((a) => x > a.x - pad && x < a.x + a.w + pad && y > a.y - pad && y < a.y + a.h + pad);
  const spots = [...L.slots.morning, ...L.slots.afternoon, L.shop, L.chest, L.start, L.coach].filter(Boolean);

  groundF(px, L, seed);
  farF(px, L, seed + 90);
  const free = (x, y, pad = 4) => x > 4 && y > 50 && x < W - 4 && y < H - 4 && !inGorge(x, y, 6 + pad) && !inMesa(x, y, pad) && !L.blockedHard(x, y, pad) && !L.onPath(x, y, pad + 6) &&
    !inArea(x, y, pad + 4) && !onRail(x, y, pad) && !spots.some((s) => Math.hypot(s.x - x, s.y - 4 - y) < 7 + pad);
  plantsF(px, L, seed + 1, free);
  pathsF(px, L, seed + 30, (x, y) => inGorge(x, y, 1));
  L.plazas.forEach(([x, y, r], i) => plazaF(px, x, y, r, seed + 40 + i));
  gorgeF(px, L, seed + 2);
  (L.hot || []).forEach((p, i) => hotPoolF(px, p, seed + 60 + i));
  railF(px, L, seed + 5, (x, y) => inGorge(x, y, 2));
  if (L.cartRails) cartRailsF(px, L.cartRails);
  areas.forEach((a) => {
    if (a.kind === 'pond') waterholeF(px, a, seed + 77);
    else pitchF(px, a, seed + 70);
  });

  // the gorge's crossings
  L.crossings.forEach((c) => { if (c.kind === 'rope') ropeBridgeF(px, c, seed + 51); });
  trestleF(px, L, L.trestle, seed + 52);

  const DRAW = {
    saguaro: (p) => saguaroF(px, p.x, p.y, p.s || 1, p.x + p.y),
    prickly: (p) => pricklyF(px, p.x, p.y, p.x),
    sage: (p) => sageF(px, p.x, p.y, p.r || 6, p.x + p.y),
    rock: (p) => rockF(px, p.x, p.y, p.r || 5, p.x * 3 + p.y),
    deadtree: (p) => deadTreeF(px, p.x, p.y),
    skull: (p) => skullF(px, p.x, p.y),
    wagon: (p) => wagonF(px, p.x, p.y),
    hay: (p) => hayF(px, p.x, p.y),
    barrel: (p) => barrelF(px, p.x, p.y),
    trough: (p) => troughF(px, p.x, p.y),
    lantern: (p) => lanternF(px, p.x, p.y),
    signpost: (p) => signpostF(px, p.x, p.y),
    depot: (p) => depotF(px, p.x, p.y),
    watertower: (p) => waterTowerF(px, p.x, p.y),
    windmill: (p) => windmillF(px, p.x, p.y),
    barn: (p) => barnF(px, p.x, p.y),
    geyser: (p) => geyserConeF(px, p.x, p.y),
    orecart: (p) => oreCartF(px, p.x, p.y),
    horse: (p) => horseF(px, p.x, p.y, p.coat, p.dir || 1),
    bison: (p) => bisonF(px, p.x, p.y, p.dir || 1),
    vulture: (p) => vultureF(px, p.x, p.y),
    hoodoo: (p) => hoodooF(px, p.x, p.y, p.h || 26, p.x),
    mound: (p) => moundF(px, p.x, p.y),
    corral: (p) => fenceF(px, p.x, p.y, p.w, p.h, p.gap),
  };
  const BASE = { saguaro: 30, prickly: 11, sage: 8, rock: 6, deadtree: 34, skull: 6, wagon: 24, hay: 9, barrel: 10, trough: 12, lantern: 22, signpost: 20, depot: 48, watertower: 50, windmill: 51, barn: 54, geyser: 0, orecart: 11, horse: 18, bison: 16, vulture: 10, corral: 0, mound: 0 };
  const baseH = (p) => (p.kind === 'hoodoo' ? p.h || 26 : null);
  const draw = (p) => (DRAW[p.kind] ? DRAW[p.kind](p) : PROPS[p.kind]?.draw(px, p, rng(seed)));
  const baseOf = (p) => p.y + (baseH(p) ?? BASE[p.kind] ?? PROPS[p.kind]?.base ?? 0);
  const flat = (p) => ['geyser', 'corral', 'mound'].includes(p.kind) || PROPS[p.kind]?.flat;

  L.props.filter(flat).forEach(draw);
  const home = L.home;
  const looks = [{ wall: '#4a7ab0', sign: 'bread', door: '#7a4a3a' }, { wall: '#9a5a8a', sign: 'note', lit: true }];
  const stand = [
    { y: home.y + home.h, draw: () => ranchF(px, home.x, home.y, home.w, home.h, { roof: opts.homeRoof || '#c84a3a', door: opts.homeRoof || '#e03131' }) },
    ...L.houses.map((hs, i) => ({ y: hs.y + hs.h, draw: () => frontF(px, hs.x, hs.y, hs.w, hs.h, { ...looks[i % looks.length], ...hs }) })),
    ...L.props.filter((p) => !flat(p)).map((p) => ({ y: baseOf(p), draw: () => draw(p) })),
    ...mesas.map((m, i) => ({ y: m.base, draw: () => { mesaF(px, m, seed + 200 + i * 17); (m.holes || []).forEach((hh) => portalF(px, hh.x, hh.y, hh.w, hh.h, hh.kind)); } })),
    ...(L.buttes || []).map((m, i) => ({ y: m.base, draw: () => butte(px, m.x0, m.x1, m.top, m.rim, m.base, seed + 300 + i * 13) })),
  ].sort((a, b) => a.y - b.y);
  stand.forEach((t) => t.draw());

  out.put(ctx);
  canvas.west = { L, opts, lib };
  return canvas;
}

/** The soccer pitch: dry grass with chalk lines and hay-bale goals. */
function pitchF(px, Z, seed) {
  for (let y = Z.y - 3; y < Z.y + Z.h + 3; y += 1) for (let x = Z.x - 4; x < Z.x + Z.w + 4; x += 1) {
    const inside = inRound(x, y, Z.x - 4, Z.y - 3, Z.w + 8, Z.h + 6, 6);
    if (!inside) continue;
    const st = Math.floor((x - Z.x) / 10) % 2;
    let c = st ? '#d6ac6a' : '#cc9e5e';
    if (h2(x, y, seed) > 0.9) c = '#bca060';
    if (!inRound(x, y, Z.x - 2, Z.y - 1, Z.w + 4, Z.h + 2, 5)) c = bayer(x, y) < 0.5 ? S[5] : '#cc9e5e';
    const lx = x - Z.x; const ly = y - Z.y;
    if ((lx === 0 || lx === Z.w - 1 || ly === 0 || ly === Z.h - 1) && lx >= 0 && ly >= 0 && lx < Z.w && ly < Z.h) c = '#f4ecdc';
    if (lx === Math.floor(Z.w / 2) && ly >= 0 && ly < Z.h) c = '#f4ecdc';
    if (Math.abs(Math.hypot(lx - Z.w / 2, (ly - Z.h / 2) * 1.3) - 7) < 0.6) c = '#f4ecdc';
    px(x, y, c);
  }
  for (const gx of [Z.x - 2, Z.x + Z.w - 8]) hayF(px, gx, Z.y + Z.h / 2 - 5);
}

export { gorgeF, mesaF, railF };
export const clampW = clamp;
export const growW = grow;

export { spr as westSprite, shadow as westShadow };
