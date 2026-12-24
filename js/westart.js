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

import { mix, rng, h2, vnoise, bayer, Buf, inEll, landBuffer, clamp, oval, grow, inRound, pathField, smokeAt, pixelBuffer, nightSkyB } from './pixelkit.js';
import { craftSign } from './craftart.js';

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
  bone: ['#a89c8c', '#7a6e66'], gold: ['#8a5a1e', '#6a4018'], hay: ['#9a7a3a', '#6a5030'], dark: [INK, INK], glass: [WD[1], WD[0]], water: [WD[1], WD[0]],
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

// ---------- the ground: sun-bleached desert floor, sagebrush flats ----------

/** The open ground's own ramp: paler and yellower than the red rock, so the mesas stand out of it. */
const GR = ['#b47650', '#c68a5c', '#d59b66', '#dfaa70', '#e7b87e', '#efc892', '#f7daaa'];

function groundF(px, L, seed) {
  const { W, H } = L;
  const zones = L.zones || [];
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const b = bayer(x, y); const f = h2(x, y, seed + 2);
    // big soft patches in three close tones, with narrow dithered seams
    const n = vnoise(x, y, 54, seed) * 0.55 + vnoise(x, y, 21, seed + 1) * 0.3 + vnoise(x, y, 8, seed + 4) * 0.15;
    let k = 3;
    if (n < 0.41) k = n > 0.38 && b < (n - 0.38) / 0.03 ? 3 : 2;
    else if (n > 0.6) k = n < 0.63 && b > (n - 0.6) / 0.03 ? 3 : 4;
    // pale hardpan flats
    const fl = vnoise(x, y, 38, seed + 6) * 0.7 + vnoise(x, y, 11, seed + 7) * 0.3;
    if (fl > 0.66) k = fl < 0.69 && b > (fl - 0.66) / 0.03 ? k : Math.min(5, k + 1);
    // long thin wind streaks
    const st = vnoise(x, y * 6, 34, seed + 5);
    if (st > 0.8 && (st > 0.83 || b < 0.5)) k = Math.min(5, k + 1);
    else if (st < 0.17 && (st < 0.14 || b < 0.5)) k = Math.max(1, k - 1);
    // the edges of the map sink a little into shade, to frame the village
    const e = Math.min(x, W - 1 - x, H - 1 - y);
    if (e < 30 && b < ((30 - e) / 30) * 0.85) k = Math.max(1, k - 1);
    let c = GR[k];
    // a little grain, a pebble now and then
    if (f < 0.006) c = GR[Math.max(0, k - 2)]; else if (f > 0.994) c = GR[Math.min(6, k + 2)];
    for (const z of zones) {
      const q = 1 - (((x + 0.5 - z.x) / z.rx) ** 2 + ((y + 0.5 - z.y) / z.ry) ** 2) + (vnoise(x, y, 9, seed + 7) - 0.5) * 0.5;
      if (q < 0 || (q < 0.18 && b > q * 5.5)) continue;
      if (z.kind === 'salt') c = sinterAt(x, y, q, seed);
      else { const m = vnoise(x, y, 11, seed + 1); c = m < 0.35 ? mix(R[5], GR[2], 0.4) : m < 0.7 ? mix(R[5], GR[3], 0.55) : mix(R[6], GR[4], 0.5); }
    }
    px(x, y, c);
  }
}

/** The sinter flat round the geyser: pale crusted terraces, their lips catching the light, wet runnels. */
function sinterAt(x, y, q, seed) {
  const b = bayer(x, y);
  // terraces: the contour lines of a bumpy field
  const t = q * 3.4 + vnoise(x, y, 16, seed + 31) * 2.2;
  const fr = t - Math.floor(t);
  let c = fr < 0.1 ? '#fffaf0' : fr > 0.9 ? '#d9cdbd' : fr > 0.62 ? '#ece3d5' : '#f4ecdf';
  if (q < 0.34) c = fr > 0.9 ? '#d6c0a2' : (q < 0.2 ? b < 0.5 : b < 0.25) ? '#ecd6b4' : '#f0e2cc'; // the stained outer crust
  if (h2(x, y, seed + 32) < 0.01) c = '#cdc0b2';
  return c;
}

const TUFT = {
  sage1: ['..lll..', '.lmlml.', 'lmmmmmd', '.mdmdd.'],
  sage2: ['.ll..', 'lmml.', 'mmmd.', '.dd..'],
  sage3: ['.lml', 'mmd.'],
  grass1: ['y...y', '.y.y.', '.yoy.', '..o..'],
  grass2: ['.y..', 'y.y.', '.oy.'],
  stone1: ['.hh.', 'hmmd', '.dd.'],
  stone2: ['hm', 'dd'],
  bloom1: ['.r.r.', '..g..', '.rg..'],
  bloom2: ['w.w', '.g.'],
};

/** Little plants over the open ground, growing in drifts: sagebrush flats, dry grass, a few flowers, stones. */
function plantsF(px, L, seed, free) {
  const rnd = rng(seed);
  const n = Math.round((L.W * L.H) / 60);
  const put = (rows, x, y, pal) => rows.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) { const c = pal[r[i]]; if (c) px(x + i, y + j, c); } });
  for (let i = 0; i < n; i += 1) {
    const x = Math.floor(rnd() * L.W); const y = Math.floor(rnd() * L.H); const k = rnd(); const v = rnd();
    // drifts: thick in some places, bare in others
    const dn = vnoise(x, y, 64, seed + 20) * 0.65 + vnoise(x, y, 23, seed + 21) * 0.35;
    const hab = vnoise(x, y, 40, seed + 22);
    if (rnd() > (dn > 0.56 ? 0.95 : dn > 0.46 ? 0.3 : 0.07)) continue;
    if (!free(x, y, 3)) continue;
    const sh = 'rgba(70,30,44,0.22)';
    if (hab > 0.47 ? k < 0.62 : k < 0.2) { // sagebrush
      const rows = v < 0.3 ? TUFT.sage1 : v < 0.7 ? TUFT.sage2 : TUFT.sage3;
      const blue = h2(x, y, seed + 23) < 0.35;
      px(x + 1, y + rows.length, sh, rows[0].length - 1, 1);
      put(rows, x, y, { l: blue ? '#c6d4b4' : SG[5], m: blue ? '#9cb294' : SG[4], d: blue ? '#6e8a74' : SG[2] });
    } else if (k < 0.78) { // dry grass
      const rows = v < 0.5 ? TUFT.grass1 : TUFT.grass2;
      put(rows, x, y, { y: v < 0.25 ? '#f4dc9a' : '#e2c47a', o: '#b89858' });
      px(x + 1, y + rows.length, sh, 2, 1);
    } else if (k < 0.86) { // flowers: paintbrush, desert marigold, white primrose
      if (v < 0.4) put(TUFT.bloom1, x, y, { r: '#e8542e', g: SG[3] });
      else if (v < 0.75) put(TUFT.bloom1, x, y, { r: '#f2c63a', g: SG[3] });
      else put(TUFT.bloom2, x, y, { w: '#fff6e6', g: SG[3] });
    } else if (k < 0.96) { // stones
      const rows = v < 0.5 ? TUFT.stone1 : TUFT.stone2;
      const red = v * 7 % 1 < 0.5;
      put(rows, x, y, { h: red ? R[7] : CR[4], m: red ? R[5] : CR[2], d: red ? R[3] : CR[0] });
      px(x + 1, y + rows.length, sh, rows[0].length - 1, 1);
    } else { // a crack in the hardpan
      let cx = x; let cy = y;
      for (let j = 0; j < 7; j += 1) { px(cx, cy, GR[1]); cx += 1; if (h2(cx, cy, seed + j) < 0.4) cy += h2(cx, j, seed) < 0.5 ? 1 : -1; }
    }
  }
}

/** A dusty wagon road: pale packed earth, two wheel ruts, soft shoulders. */
function pathsF(px, L, seed, skip) {
  const Fd = pathField(L.paths, 11);
  for (let y = 0; y < L.H; y += 1) for (let x = 0; x < L.W; x += 1) {
    const f = Fd(x, y);
    if (f.d > 10 || skip(x, y)) continue;
    const b = bayer(x, y);
    const edge = 5.6 + (vnoise(x, y, 7, seed) - 0.5) * 2.2;
    if (f.d > edge) { if (f.d < edge + 3 && b < ((edge + 3 - f.d) / 3) * 0.9) px(x, y, f.d < edge + 1 ? GR[5] : GR[4]); continue; }
    const pe = h2(x >> 1, y >> 1, seed + 1);
    let c = pe < 0.16 ? GR[5] : pe > 0.88 ? '#fdebc6' : GR[6];
    if (f.d > edge - 1.3) c = f.nx * 0.6 + f.ny > 0 ? GR[4] : GR[5]; // the shoulder: shaded on the south and east
    // two wheel ruts, the ridge between them a little grassy
    const ar = Math.abs(Math.abs(f.off) - 2.6);
    if (ar < 0.7) c = h2(x, y, seed + 3) < 0.75 ? GR[4] : GR[3];
    else if (Math.abs(f.off) < 0.8 && h2(x >> 1, y, seed + 4) < 0.1) c = '#d8c482';
    if (h2(x, y, seed + 2) < 0.02) c = GR[4];
    px(x, y, c);
  }
}

function plazaF(px, cx, cy, r, seed) {
  for (let y = cy - r - 3; y <= cy + r + 3; y += 1) for (let x = cx - r - 3; x <= cx + r + 3; x += 1) {
    const d = Math.hypot(x + 0.5 - cx, (y + 0.5 - cy) * 1.12) + (vnoise(x, y, 5, seed) - 0.5) * 2;
    if (d > r + 2) continue;
    const b = bayer(x, y);
    if (d > r) { if (b < (r + 2 - d) / 2) px(x, y, GR[5]); continue; }
    // flagstones laid in packed earth
    const row = Math.floor(y / 6); const u = x + (row % 2) * 4;
    const cell = h2(Math.floor(u / 8), row, seed);
    let c = cell < 0.34 ? '#f1d7ac' : cell < 0.7 ? '#f8e2ba' : '#ebcc9e';
    if (y % 6 === 0) c = mix(c, '#ffffff', 0.25);
    if (y % 6 === 5 || u % 8 === 7) c = cell < 0.5 ? '#cfa57c' : '#d8b088';
    if (d > r - 1.5 && b < 0.5) c = GR[5];
    px(x, y, c);
  }
}

// ---------- the far country along the top: sky, snow peaks, a red rim of mesas ----------

const ridged = (x, sc, s) => 1 - Math.abs(2 * vnoise(x, 0, sc, s) - 1);
const peaksF = (seed) => (x) => 27 - 19 * ridged(x, 60, seed) ** 1.25 - 6 * ridged(x + 40, 22, seed + 1) - 1.5 * ridged(x, 7, seed + 2); // the snow peaks' crest
const FAR_EDGE = 43; // where the plain meets the far ranges
/**
 * What stands behind the town at (x, y), rows above the top edge below zero: 1 the sky, 2 the far
 * ranges (snow peaks, foothills, the red rim), 0 the plain itself. The seasons ask (seasonfx.js):
 * no snow settles on the sky.
 */
export function skyOfWest(L) {
  const far = peaksF((L.seed || 1849) + 90);
  const crest = Float32Array.from({ length: L.W }, (_, x) => far(x));
  return (x, y) => (y < crest[x] ? 1 : y < FAR_EDGE ? 2 : 0);
}
// fair-weather clouds, flat underneath. pal: [underside, the row over it, top]
const CLOUD_DAY_HI = ['#cfe2f4', '#e8f2fb', '#ffffff'];
const CLOUD_DAY_LOW = ['#dcebf8', '#ffffff', '#ffffff'];
/** The clouds of the big sky beyond the top edge. */
function cloudsHighF(px, pal) {
  for (const [cx, cy, w] of [[118, -20, 34], [262, -46, 46], [386, -28, 26], [36, -58, 30], [340, -80, 38], [176, -78, 22]]) {
    for (let x = -w / 2; x < w / 2; x += 1) {
      const u = (x + w / 2) / w;
      const hgt = Math.max(0, Math.round((w / 6) * Math.max(Math.sin(u * Math.PI) * 0.75, 0.9 * Math.exp(-(((u - 0.36) / 0.16) ** 2)), 0.7 * Math.exp(-(((u - 0.68) / 0.13) ** 2))) - 0.2));
      for (let k = 0; k < hgt; k += 1) px(cx + x, cy - k, k === 0 ? pal[0] : k === 1 && hgt > 3 ? pal[1] : pal[2]);
    }
  }
}
/** The small clouds low over the peaks (never in front of them). */
function cloudsLowF(px, far, pal) {
  for (const [cx, cy, w] of [[66, 7, 24], [292, 10, 30], [404, 5, 20]]) {
    for (let x = -w / 2; x < w / 2; x += 1) {
      const u = (x + w / 2) / w;
      const hgt = Math.max(0, Math.round(4.2 * Math.max(Math.sin(u * Math.PI) * 0.75, 0.9 * Math.exp(-(((u - 0.36) / 0.16) ** 2)), 0.7 * Math.exp(-(((u - 0.68) / 0.13) ** 2))) - 0.2));
      for (let k = 0; k < hgt; k += 1) { const yy = cy - k; if (yy < far(cx + x) - 1) px(cx + x, yy, k === 0 ? pal[0] : pal[1]); }
    }
  }
}

// The same sky by night (nightfx.js shows it where the day's sky was): the desert's deep violet
// blue, thick with stars, a full moon over the range, thin moonlit clouds; the hawks have gone to roost.
const NIGHTW = ['#0d0b2c', '#14113a', '#1c184a', '#28215c', '#372d70'];
const CLOUD_NIGHT_W = ['#241f52', '#2e2862', '#3c3478'];
/**
 * The Wild West's sky at night: { data: RGBA rows from `up` above the top edge down to `rows`
 * below it, up, rows } (see-through where there is no sky).
 */
export function nightSkyOfWest(L, up) {
  const seed = (L.seed || 1849) + 90;
  const rows = 30;
  const buf = pixelBuffer(L.W, up + rows);
  const px = (x, y, c, w, h) => buf.px(x, Math.round(y) + up, c, w, h);
  const far = peaksF(seed);
  nightSkyB(px, { W: L.W, top: -up, horizon: far, ramp: NIGHTW, seed: seed + 50, moon: { x: 150, y: 6, r: 6 }, depth: 84 });
  cloudsHighF(px, CLOUD_NIGHT_W);
  cloudsLowF(px, far, [CLOUD_NIGHT_W[0], CLOUD_NIGHT_W[2], CLOUD_NIGHT_W[2]]);
  return { data: buf.data, up, rows };
}

function farF(px, L, seed, up = 0) {
  const { W } = L;
  // the crest of each range, top to bottom of the picture: far snow peaks, mauve foothills, the red rim
  const far = peaksF(seed);
  const hill = (x) => 31 - 4 * vnoise(x, 3, 50, seed + 3) - 3 * ridged(x, 19, seed + 4) - vnoise(x, 5, 6, seed + 17);
  // the rim: separate mesas and buttes standing on the plain's far edge (HZ), each a cliff over a talus apron
  const HZ = FAR_EDGE; const CL = 6;
  const top = new Array(W + 40); const apron = new Array(W + 40);
  for (let i = 0; i < W + 40; i += 1) {
    const x = i - 20;
    const m = vnoise(x, 7, 44, seed + 5); const m2 = vnoise(x, 9, 12, seed + 6);
    let h = HZ;
    if (m > 0.54) h = HZ - 10 - Math.round(2 * vnoise(x, 2, 30, seed + 19));
    top[i] = h;
  }
  // lone buttes and spires here and there
  for (let k = 0; k < 9; k += 1) {
    const bx = Math.floor(h2(k, 1, seed + 21) * (W + 20)); const bw = 4 + Math.floor(h2(k, 2, seed + 21) * 6); const bh = 8 + Math.floor(h2(k, 3, seed + 21) * 7);
    for (let i = bx; i < bx + bw && i < W + 40; i += 1) top[i] = Math.min(top[i], HZ - bh + (i === bx || i === bx + bw - 1 ? 1 : 0));
  }
  for (let i = 0; i < W + 40; i += 1) {
    let a = HZ;
    for (let j = Math.max(0, i - 12); j < Math.min(W + 40, i + 13); j += 1) if (top[j] < HZ) a = Math.min(a, top[j] + CL + Math.abs(i - j) * 0.9);
    apron[i] = a;
  }
  const SKY = ['#84c0e8', '#9ccff0', '#b4def4', '#cdeaf6'];
  const SNOW = ['#ffffff', '#e4e6f8', '#bcbce4']; const ROCK = ['#9c98cc', '#7c78b6', '#625e9e'];
  for (let x = 0; x < W; x += 1) {
    const hf = far(x); const hh = hill(x); const T = top[x + 20]; const A = apron[x + 20];
    const mesa = T < HZ;
    const east = mesa && top[x + 22] > T; // the last columns of a mesa: its east face, in shade
    const west = mesa && top[x + 18] > T;
    for (let y = 0; y < 64; y += 1) {
      const b = bayer(x, y);
      if (mesa && y >= T && y < T + CL) {
        const d = y - T;
        let c = east ? R[2] : west ? R[6] : R[4];
        if (d === 0) c = R[7];
        else if (!east && !west && h2(x, 3, seed + 8) < 0.2) c = R[3]; // joints in the rock
        else if (d === 2 && !east) c = CR[2]; // a pale band
        else if (d === CL - 1) c = east ? R[1] : R[3];
        px(x, y, c);
      } else if (y >= A && y < HZ + 1) {
        // talus aprons
        const t = (y - A) / Math.max(1, HZ - A);
        let c = vnoise(x, y * 2, 6, seed + 9) < 0.45 ? R[5] : mix(R[6], GR[3], 0.35);
        if (y === Math.ceil(A) && mesa) c = R[3];
        if (b < t * 0.7 - 0.15) c = mix(R[6], GR[3], 0.6);
        px(x, y, c);
      } else if (y >= HZ) {
        // the plain's far edge, hazy, then the ground takes over
        if (y > HZ + 9 || b < (y - HZ - 1) / 8) continue;
        px(x, y, y === HZ ? '#c99a84' : b < 0.5 ? '#dcae8a' : '#d6a27e');
      } else if (y >= hh) {
        // dusty mauve foothills, hazy at the foot
        const d = y - hh;
        let c = d < 1 ? '#c9a6b4' : vnoise(x, y * 3, 8, seed + 11) < 0.4 ? '#9a7896' : '#a98499';
        if (b < (d - 3) / 6) c = '#c29a9c';
        if (y > HZ - 4 && b < (y - HZ + 4) / 4) c = '#d0a390';
        px(x, y, c);
      } else if (y >= hf) {
        // snow peaks: the west faces in the light, the east in blue shade; snow down to a ragged line
        const d = y - hf;
        const sl = far(x + 1.5 - d * 0.5) - far(x - 1.5 - d * 0.5);
        const lit = sl + (vnoise(x, y, 5, seed + 12) - 0.5) * 0.8 < 0.15;
        const tall = ridged(x, 60, seed);
        const snowLine = 2 + 8 * tall + 3 * vnoise(x, 1, 5, seed + 13) + (lit ? 1 : -1.5);
        let c;
        if (d < snowLine) c = lit ? SNOW[0] : SNOW[2];
        else if (d < snowLine + 2 && h2(x, y >> 1, seed + 14) < 0.45) c = lit ? SNOW[1] : SNOW[2];
        else c = lit ? ROCK[0] : ROCK[1];
        if (d >= snowLine + 1 && vnoise(x, y, 4, seed + 15) < 0.22) c = lit ? ROCK[1] : ROCK[2];
        if (!lit && d < snowLine && d > 0 && vnoise(x, y, 3, seed + 18) < 0.3) c = SNOW[1];
        // haze where the peaks stand behind the foothills
        if (y > hh - 5 && b < (y - hh + 5) / 6) c = '#bdb8dc';
        px(x, y, c);
      } else {
        // the sky: deeper blue at the top, pale at the horizon
        const t = y / 24; const i = Math.min(3, Math.floor(t * 3.4 + (b - 0.5) * 0.9));
        px(x, y, SKY[Math.max(0, i)]);
      }
    }
  }
  // beyond the top edge: the big sky, bluer the higher it goes, with fair-weather clouds and two hawks circling
  if (up) {
    const HI = ['#84c0e8', '#74b4e4', '#65a7de', '#5899d6', '#4d8ccc'];
    for (let y = -up; y < 0; y += 1) for (let x = 0; x < W; x += 1) px(x, y, HI[clamp(Math.floor((-y / up) * 4.3 + (bayer(x, y) - 0.5) * 0.9), 0, 4)]);
    cloudsHighF(px, CLOUD_DAY_HI);
    for (const [hx, hy] of [[214, -24], [228, -31]]) { px(hx, hy, '#4a3a4e', 3, 1); px(hx + 3, hy + 1, '#4a3a4e'); px(hx + 4, hy, '#4a3a4e', 3, 1); px(hx - 1, hy - 1, '#4a3a4e'); px(hx + 7, hy - 1, '#4a3a4e'); }
  }
  cloudsLowF(px, far, CLOUD_DAY_LOW);
}

// ---------- the mesas: flat tops, striped cliffs, scree at the foot ----------

const GBANDS = [R[5], R[5], R[4], CR[2], R[4], R[5], R[6], R[4], CR[3], R[5], R[3], R[4]];
const BANDS = [R[4], R[5], R[4], CR[2], R[3], R[4], R[5], CR[3], R[4], R[3]];
/** A mesa's top in the sun: a little redder than the plain, so it reads as rock. */
const MT = ['#d6936a', '#e2a577', '#eab585', '#f4c898'];
/** The softer layers under the caprock, top to bottom. */
const STRATA = [R[5], CR[2], R[4], R[5], R[3], R[5], CR[3], R[4], R[5], R[3], R[4], R[5]];
const SHADE = 'rgba(64,26,52,0.26)';

/**
 * A mesa: its flat top from `top` down to the rim, a cliff from the rim to `base`, between x0
 * and x1. The cliff is hard caprock with joints over softer banded layers that weather into
 * ribs, and a talus slope at the foot. Holes in the cliff (tunnel, mine) are drawn later over it.
 */
function mesaF(px, m, seed) {
  const { x0, x1, top, rim, base } = m;
  const Hc = base - rim; const holes = (m.holes || []).filter((hh) => hh.kind !== 'north');
  const yT = (x) => top + (x - x0 < 6 ? (6 - (x - x0)) ** 1.3 * 0.55 : 0) + (x1 - x < 6 ? (6 - (x1 - x)) ** 1.3 * 0.55 : 0);
  const yR = (x) => rim + Math.round(vnoise(x, 1, 34, seed + 1) * 1.4 - 0.7);
  const yB = (x) => base + 2 * vnoise(x, 2, 7, seed + 2);
  const cx0 = (y) => x0 + 7 * vnoise(0, y, 14, seed + 3) - 3 + (y > rim ? (y - rim) * -0.07 : 0);
  const cx1 = (y) => x1 - 7 * vnoise(1, y, 14, seed + 4) + 3 + (y > rim ? (y - rim) * 0.07 : 0);
  // how high the talus climbs the cliff at x (an apron, heaped up here and there; none round the portals)
  const hx0 = holes.length ? Math.min(...holes.map((hh) => hh.x)) - 8 : 1e9; const hx1 = holes.length ? Math.max(...holes.map((hh) => hh.x + hh.w)) + 8 : -1e9;
  const talus = (x) => {
    let k = 0.17 + 0.16 * vnoise(x, 0, 26, seed + 20) + 0.05 * vnoise(x, 0, 7, seed + 21);
    const dd = x < hx0 ? hx0 - x : x > hx1 ? x - hx1 : 0;
    if (dd < 22) k *= (dd / 22) ** 1.5;
    return Hc * k;
  };
  const rib = (x, Li, per) => vnoise(x + Li * 37, Li * 11, per, seed + 10) * 0.65 + vnoise(x + Li * 13, Li * 5, per * 0.4, seed + 11) * 0.35;
  for (let x = Math.floor(x0 - 10); x <= x1 + 22; x += 1) {
    const t = yT(x); const rr = yR(x); const bb = yB(x); const tl = talus(x);
    for (let y = Math.floor(top - 2); y <= base + 12; y += 1) {
      const l = cx0(y); const r = cx1(y);
      const b = bayer(x, y);
      // the mesa's shadow, cast east and a little south along the ground
      if (x > r && y > t + 5 + (x - r) * 0.7 && y < bb + 4 - (x - r) * 0.25) {
        const far = (x - r) / 16;
        if (far < 1 && (far < 0.7 || b < (1 - far) / 0.3)) px(x, y, SHADE);
        continue;
      }
      if (y > bb - 1) {
        // the foot: a line of shade, then scree scattered out over the ground
        if (x > l - 2 && x < r + 2) {
          if (y < bb + 2) px(x, y, SHADE);
          const fan = (y - bb) / 9;
          if (fan < 1 && b < (1 - fan) * 0.8 && h2(x, y, seed + 9) < 0.55) px(x, y, h2(x >> 1, y, seed) < 0.5 ? mix(R[5], GR[2], 0.4) : R[4]);
          else if (fan < 1.2 && h2(x >> 1, y >> 1, seed + 14) > 0.965) { px(x, y, CR[3], 2, 1); px(x, y + 1, R[3], 2, 1); }
        }
        continue;
      }
      if (x < l || x > r || y < t) continue;
      if (y < rr) {
        // the plateau top: flat sun-baked rock
        const n = vnoise(x, y, 30, seed + 5) * 0.6 + vnoise(x, y, 9, seed + 11) * 0.4;
        let k = 1;
        if (n < 0.4) k = n > 0.37 && b < (n - 0.37) / 0.03 ? 1 : 0;
        else if (n > 0.62) k = n < 0.65 && b > (n - 0.62) / 0.03 ? 1 : 2;
        let c = MT[k];
        const back = rr - y;
        // joints in the rock, running with the rim
        const jw = back + 1.5 * vnoise(x, 3, 22, seed + 12);
        if ((Math.abs(jw - 7) < 0.5 || Math.abs(jw - 16) < 0.5) && vnoise(x, 5, 12, seed + 13) > 0.38) c = MT[0];
        if (h2(x, y, seed + 6) > 0.994) c = MT[3];
        if (back < 1.2) c = '#ffe2b6'; else if (back < 2.4) c = MT[3]; // the lip, bright in the sun
        if (y < t + 1) c = R[4]; else if (y < t + 2) c = MT[2];
        if (x < l + 1.5) c = MT[3]; else if (x > r - 2) c = MT[0];
        px(x, y, c);
        continue;
      }
      const d = y - rr;
      const cap = Hc * 0.3 + 2 * vnoise(x, 0, 40, seed + 9); // the caprock's depth here
      const foot = bb - tl;
      let c;
      if (y >= foot) {
        // talus: a slope of scree, in the cliff's shade at the top
        const u = (y - foot) / Math.max(1, tl);
        const n = vnoise(x, y * 1.6, 6, seed + 22);
        c = n < 0.4 ? mix(R[4], GR[1], 0.35) : n > 0.7 ? mix(R[6], GR[3], 0.45) : mix(R[5], GR[2], 0.4);
        if (u < 0.22 && b < 0.75 - u * 3) c = mix(R[3], R[1], 0.25);
        if (h2(x, y, seed + 23) > 0.975) c = CR[3]; else if (h2(x, y, seed + 24) > 0.97) c = R[3];
        if (y - foot < 1 && b < 0.5) c = mix(R[4], GR[1], 0.35);
      } else if (d < cap) {
        // caprock: a wall of hard rock, fluted and split by joints, lit from the west
        const xs = x + Math.round(vnoise(x * 0.4, y, 5, seed + 16) * 2 - 1);
        const r0 = rib(xs, 0, 11); const dr = rib(xs + 1, 0, 11) - rib(xs - 1, 0, 11);
        c = r0 > 0.62 ? R[5] : r0 > 0.44 ? mix(R[4], R[5], 0.5) : R[4];
        if (dr > 0.05) c = mix(R[5], '#ffd9a8', 0.32); else if (dr < -0.05) c = R[3];
        if (r0 < 0.24) c = mix(R[2], R[1], 0.35); // a deep joint
        if (Math.abs(d - cap * 0.55 - vnoise(x, 2, 15, seed + 17) * 3) < 0.6 && r0 >= 0.24 && vnoise(x, 4, 9, seed + 18) > 0.35) c = mix(c, R[2], 0.35); // a bedding line
        if (d < 1.2) c = R[2]; // the rim's shadow line
        else if (d < 2.2 && r0 >= 0.24) c = mix(c, R[2], 0.3);
        const under = cap - d + (r0 - 0.5) * 3; // the caprock's ragged lower edge, in shade
        if (under < 2) c = mix(c, R[1], under < 1 ? 0.62 : 0.3);
      } else {
        // the softer banded layers: ledges, bowing down into the gullies that run through them all
        const wob = Math.round(vnoise(x * 0.5, y, 7, seed + 26) * 3);
        const gAt = (xx) => vnoise(xx + wob, 0, 9, seed + 25) * 0.7 + vnoise(xx, 0, 4, seed + 27) * 0.3;
        const g3 = (xx) => Math.max(gAt(xx - 1), gAt(xx), gAt(xx + 1)); // (the highest of three, so no gully is a hairline)
        const g1 = g3(x); const g0 = g1 < 0.33 ? 0.2 : g3(x - 1) < 0.33 || g3(x + 1) < 0.33 ? 0.34 : Math.max(0.4, g1);
        const dw = d - cap + 1.3 * vnoise(x, 0, 21, seed + 8) - (g0 < 0.4 ? (0.4 - g0) * 5 : 0);
        const Li = Math.max(0, Math.floor(dw / 5)); const fr = dw - Li * 5;
        c = STRATA[(Li + (m.band || 0)) % STRATA.length];
        if (g0 < 0.3) c = mix(c, R[1], 0.38); // a gully, in shade
        else if (g0 < 0.36) c = mix(c, R[1], 0.18);
        else if (g0 > 0.7 && fr >= 1) c = mix(c, '#ffe2b4', 0.16); // a buttress catching the light
        if (fr < 1 && g0 >= 0.3) c = mix(c, '#ffe6c0', 0.34); else if (fr > 4) c = mix(c, R[1], 0.26); // ledges: light on top, shade below
        if (dw < 1.5) c = mix(c, R[1], 0.3);
      }
      const shade = (x - l) / (r - l);
      if (shade > 0.8) c = mix(c, '#3a1a3a', Math.min(0.42, (shade - 0.8) * 2.4));
      else if (shade < 0.03) c = mix(c, '#ffe2b4', 0.35);
      px(x, y, c);
    }
  }
  // sage and stones on the top
  const rnd = rng(seed + 30);
  const count = Math.round(((x1 - x0) * (rim - top)) / 150);
  for (let i = 0; i < count; i += 1) {
    const x = Math.round(x0 + 8 + rnd() * (x1 - x0 - 18)); const y = Math.round(top + 4 + rnd() * (rim - top - 10)); const v = rnd();
    if ((m.holes || []).some((hh) => hh.kind === 'north' && x > hh.x - 8 && x < hh.x + hh.w + 6 && y < hh.y + hh.h + 6)) continue;
    const rows = v < 0.3 ? TUFT.sage2 : v < 0.65 ? TUFT.sage3 : v < 0.85 ? TUFT.grass2 : TUFT.stone1;
    const pal = v < 0.65 ? { l: SG[5], m: SG[4], d: SG[2] } : v < 0.85 ? { y: '#f0d894', o: '#b89858' } : { h: CR[4], m: CR[2], d: R[3] };
    px(x + 1, y + rows.length, 'rgba(70,30,44,0.22)', rows[0].length - 1, 1);
    rows.forEach((rw, j) => { for (let q = 0; q < rw.length; q += 1) { const c = pal[rw[q]]; if (c) px(x + q, y + j, c); } });
  }
}

/** A small butte at the map's edge (no holes, smaller). */
const butte = (px, x0, x1, top, rim, base, seed) => mesaF(px, { x0, x1, top, rim, base, band: 3 }, seed);

// ---------- the gorge ----------

/** The gorge's middle line and its half width at x. */
export function gorgeAt(G, x) {
  const P = G.pts; const HW = G.hw;
  const lerp = (arr, k) => { if (x <= arr[0][0]) return arr[0][k]; for (let i = 1; i < arr.length; i += 1) if (x <= arr[i][0]) { const t = (x - arr[i - 1][0]) / (arr[i][0] - arr[i - 1][0]); return arr[i - 1][k] + (arr[i][k] - arr[i - 1][k]) * t; } return arr[arr.length - 1][k]; };
  const cy = lerp(P, 1) + 2.4 * Math.sin(x / 17) + 1.2 * Math.sin(x / 6.3);
  const hw = x < P[0][0] ? -1 : lerp(HW, 1) + 1.4 * Math.sin(x / 9.1 + 1);
  return { cy, hw, yN: cy - hw, yS: cy + hw, face: hw * 1.05 };
}

/**
 * The gorge's floor at x and the river on it: fb the floor's top row (the foot of the north wall),
 * fl how deep the floor is, mid the river's middle as a share of that, rw its half width likewise.
 */
function gorgeFloor(G, x, seed) {
  const g = gorgeAt(G, x); const fb = g.yN + g.face;
  return { fb, fl: g.yS - fb, mid: 0.53 + 0.13 * Math.sin(x / 23 + 2) + 0.04 * Math.sin(x / 8.3), rw: 0.2 + 0.07 * vnoise(x, 1, 17, seed + 2) };
}
/**
 * The river in the gorge as a body of water (villageprops.js waterBody), for the land's moving
 * layer (ambient.js): its kind, its box, how far into the water a point is (in pixels, negative
 * on the gravel) and the line it runs along.
 */
export function gorgeRiver(L) {
  const G = L.gorge; const seed = (L.seed || 1849) + 2; // the seed paintWest gives gorgeF
  const x0 = Math.max(0, Math.floor(G.pts[0][0]));
  let y0 = Infinity; let y1 = -Infinity;
  for (let x = x0; x < L.W; x += 4) { const g = gorgeAt(G, x); if (g.hw >= 1) { y0 = Math.min(y0, g.cy); y1 = Math.max(y1, g.yS); } }
  return {
    kind: 'river', wa: { pts: G.pts },
    box: [x0, Math.max(0, Math.floor(y0) - 2), L.W, Math.min(L.H, Math.ceil(y1) + 2)],
    depth: (x, y) => {
      if (gorgeAt(G, x).hw < 1) return -9;
      const { fb, fl, mid, rw } = gorgeFloor(G, x, seed);
      return (rw - Math.abs((y - fb) / Math.max(1, fl) - mid)) * fl;
    },
  };
}

function gorgeF(px, L, seed) {
  const G = L.gorge;
  // where the gorge begins: rills cut back into the plain from its head
  const [hx, hy] = G.pts[0];
  for (const [dy0, len] of [[-0.55, 30], [0.1, 40], [0.6, 24]]) {
    let x = hx + 2; let y = hy + 1;
    for (let k = 0; k < len; k += 1) {
      const w = k < len * 0.4 ? 2 : 1;
      px(Math.round(x), Math.round(y) - 1, GR[5]); px(Math.round(x), Math.round(y), k < len * 0.6 ? R[3] : GR[1], 1, w); px(Math.round(x), Math.round(y) + w, k < len * 0.6 ? GR[1] : GR[2]);
      x -= 1; y += dy0 + (vnoise(k, dy0 * 10, 4, seed + 40) - 0.5) * 1.6;
    }
  }
  for (let x = Math.floor(G.pts[0][0]) - 2; x < L.W; x += 1) {
    const g = gorgeAt(G, x);
    if (g.hw < 1) continue;
    const yN = g.yN; const yS = g.yS;
    const { fb, fl, mid, rw } = gorgeFloor(G, x, seed); // fb: the foot of the north wall
    for (let y = Math.floor(yN - 3); y <= yS + 3; y += 1) {
      const b = bayer(x, y);
      if (y < yN) { if (y >= yN - 2) px(x, y, y < yN - 1 ? '#f7daaa' : '#fdeccb'); continue; }
      if (y > yS) { if (y <= yS + 2 && b < 0.6) px(x, y, 'rgba(60,24,40,0.3)'); continue; }
      if (y < fb) {
        // the north wall's striped face, carved into buttresses and gullies, darkening down into the gorge
        const d = y - yN;
        const gul = vnoise(x, 0, 7, seed + 1) * 0.7 + vnoise(x, 0, 3, seed + 9) * 0.3;
        const sag = (gul - 0.5) * 5; // the bands bow down in the gullies
        const dd = d + sag + 2 * vnoise(x, 0, 19, seed);
        const bi = Math.floor(dd / 5); const fr = dd - bi * 5;
        let c = GBANDS[((bi % GBANDS.length) + GBANDS.length) % GBANDS.length];
        if (fr < 1 && gul >= 0.36) c = mix(c, '#ffe6c0', 0.22); // ledges
        if (gul < 0.36) c = mix(c, R[1], 0.25 + (0.36 - gul) * 2); // gullies in shade
        else if (gul > 0.66) c = mix(c, '#ffe6b8', (gul - 0.66) * 0.9); // buttresses catch the sun
        // the edge between them, a crisp dark line on the gully's east side
        if (Math.abs(gul - 0.36) < 0.025 && d > 2) c = mix(c, R[0], 0.4);
        c = mix(c, '#3a1838', clamp((d / g.face) ** 1.5 * 0.62, 0, 0.56));
        if (d < 1) c = R[7]; else if (d < 2) c = R[6];
        px(x, y, c);
        continue;
      }
      // the floor: rubble under the wall, gravel bars, the green river
      const v = (y - fb) / Math.max(1, fl);
      const e = (rw - Math.abs(v - mid)) * fl; // how far into the river (or, negative, out on the bank)
      let c;
      if (e > 0) {
        c = e < 1 ? WA[5] : e < 2.2 ? WA[3] : e < 4.2 ? WA[2] : WA[1];
        // the current: short light dashes, drifting along
        const row = Math.round(y - (fb + mid * fl)); const u = x + row * 3 + Math.floor(h2(row, 0, seed + 3) * 9);
        if (e >= 2 && ((u % 9) + 9) % 9 < 3 && h2(Math.floor(u / 9), row, seed + 3) > 0.45) c = e < 4.2 ? WA[4] : WA[3];
        if (e > 2.5 && h2(x, y, seed + 4) > 0.988) c = WA[6];
      } else {
        const out = -e;
        const peb = h2(x >> 1, y, seed + 5);
        c = out < 1.3 ? '#c49a74' : out < 4 ? (peb < 0.3 ? '#b47e5e' : '#c08c66') : peb < 0.25 ? R[3] : peb > 0.9 ? mix(R[5], CR[1], 0.4) : mix(R[3], R[4], 0.55);
        if (out > 2 && h2(x >> 1, y >> 1, seed + 6) > 0.955) c = y % 2 ? R[2] : CR[2]; // a boulder
        const sh = v < mid ? (0.3 - v) / 0.3 : 0; // the shade at the wall's foot
        if (sh > 0 && (sh > 0.45 || b < sh * 2.2)) c = mix(c, '#3a1838', 0.42);
      }
      // the south wall hides in shadow: a dark lip
      if (y > yS - 3) c = y > yS - 1 ? '#f7daaa' : y > yS - 2 ? S[3] : R[1];
      else if (y > yS - 6 && (y > yS - 4 || b < 0.5)) c = mix(c, '#3a1838', 0.38);
      px(x, y, c);
    }
  }
  // willows and tamarisk along the water
  const rnd = rng(seed + 50);
  for (let x = Math.floor(G.pts[0][0]) + 30; x < L.W - 4; x += 5 + Math.floor(rnd() * 16)) {
    const g = gorgeAt(G, x); const { fb, fl, mid, rw } = gorgeFloor(G, x, seed);
    if (fl < 12 || Math.abs(x - L.trestle) < 22 || L.crossings.some((cr) => x > cr.x - 8 && x < cr.x + cr.w + 6)) continue;
    const north = rnd() < 0.6;
    const y = Math.round(fb + (north ? mid - rw : mid + rw) * fl + (north ? -3 : 1));
    if (y > g.yS - 7 || y < fb + 2) continue;
    const big = rnd() < 0.5;
    const rows = big ? ['.lll.', 'lmmmd', 'mmddd', '.sss.'] : ['.ll.', 'lmmd', '.ss.'];
    rows.forEach((rw2, j) => { for (let i = 0; i < rw2.length; i += 1) { const c = { l: CA[5], m: CA[4], d: CA[2], s: 'rgba(30,10,30,0.4)' }[rw2[i]]; if (c) px(x + i, y + j - 2, c); } });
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

const BAL = ['#7c7480', '#978f98', '#aca4a8', '#c2bcbc'];
/** One cell of track: (a) across from the middle, (t) along it in pixels; null off the ties and rails. */
function trackCell(a, t) {
  const r = Math.abs(a) - 3;
  if (Math.abs(r) < 0.62) return ST[5];
  const ta = ((t % 4) + 4) % 4;
  if (Math.abs(a) < 5.4 && ta < 2) return Math.abs(a) > 4.4 ? WD[1] : ta < 1 ? WD[3] : WD[1];
  return null;
}

function railF(px, L, seed, skip) {
  const Fd = pathField([L.rail], 10);
  for (let y = 0; y < L.H; y += 1) for (let x = 0; x < L.W; x += 1) {
    const f = Fd(x, y);
    if (f.d > 8.6 || skip(x, y)) continue;
    const b = bayer(x, y); const a = f.off;
    // the ballast bed: gravel, lit on its north-west shoulder, in shade on the south-east
    let c = null;
    const side = f.nx * 0.5 + f.ny; // > 0: this side faces south-east
    if (f.d < 6.4) { const g = h2(x >> 1, y, seed); c = g < 0.3 ? BAL[1] : g > 0.85 ? BAL[3] : BAL[2]; if (f.d > 5.3) c = side > 0 ? BAL[0] : BAL[3]; }
    else if (f.d < 7.4) { if (side > 0) c = 'rgba(64,26,52,0.3)'; else if (b < 0.5) c = BAL[2]; }
    else if (side > 0 && b < 0.5) c = 'rgba(64,26,52,0.2)';
    const tc = trackCell(a, f.along);
    if (tc) c = tc;
    else if (Math.abs(a) < 5.4) { const r = Math.abs(a) - 3; if (r > 0.6 && r < 1.5 && side > 0) c = BAL[0]; } // the rail's shadow
    if (c) px(x, y, c);
  }
}

/**
 * The timber trestle across the gorge: bents standing on the gorge floor (the deck hides their
 * middles, so their raked legs show as a lattice either side), the track carried over on top.
 */
function trestleF(px, L, x, seed) {
  const G = L.gorge;
  const g = gorgeAt(G, x);
  const yN = Math.round(g.yN) - 5; const yS = Math.round(g.yS) + 5;
  const w = 15; const X = x - 7; // the deck: X .. X + w - 1
  const lip = Math.round(g.yS) - 2; const depth = Math.round(g.face) + 1;
  const wood = (xx, yy, c) => { if (yy <= lip) px(xx, yy, c); };
  for (let yb = Math.round(g.yN) + 2; yb < lip - 6; yb += 17) {
    const foot = yb + depth;
    const reach = (k) => 2 + Math.round((k / depth) * 11); // how far the raked leg stands out at depth k
    // the bent's shadow on the floor
    for (let xx = X - reach(depth) + 3; xx <= X + w + reach(depth) + 6; xx += 1) if (foot + 1 <= lip) px(xx, foot + 1, 'rgba(30,10,30,0.35)');
    for (const sgn of [-1, 1]) {
      const edge = sgn < 0 ? X - 1 : X + w; // just outside the deck
      for (let k = 0; k <= depth; k += 1) {
        const y = yb + k; const out = reach(k);
        const bay = Math.floor(k / 9); const kk = k - bay * 9;
        // diagonal braces, one each bay, behind the posts
        const t = kk / 9; const bx = edge + sgn * Math.round(bay % 2 ? t * out : (1 - t) * out);
        wood(bx, y, WD[2]);
        // the plumb post by the deck, the raked leg outside
        wood(edge, y, sgn < 0 ? WD[4] : WD[2]); wood(edge + sgn, y, sgn < 0 ? WD[2] : WD[1]);
        const lx = edge + sgn * out;
        wood(lx, y, sgn < 0 ? WD[5] : WD[3]); wood(lx + sgn, y, sgn < 0 ? WD[3] : WD[1]);
        // girts: beams across, light on top
        if (kk === 0 && k > 0) for (let q = 0; q <= out + 1; q += 1) { wood(edge + sgn * q, y, WD[5]); wood(edge + sgn * q, y + 1, WD[3]); wood(edge + sgn * q, y + 2, WD[0]); }
      }
      // a footing stone
      const fx = edge + sgn * reach(depth);
      if (foot <= lip) { px(fx - 1, foot, CR[2], 3, 1); px(fx - 1, foot + 1, R[2], 3, 1); }
    }
  }
  // the deck: stringers either side, the ties and rails carried across
  for (let y = yN; y <= yS; y += 1) for (let xx = X - 1; xx <= X + w; xx += 1) {
    const a = xx - x;
    let c = trackCell(a, y);
    if (!c) c = 'rgba(30,10,30,0.55)'; // between the ties you see down into the gorge
    if (xx === X - 1) c = WD[6]; else if (xx === X) c = WD[4]; else if (xx === X + w - 1) c = WD[3]; else if (xx === X + w) c = WD[1];
    if (y === yN || y === yS) c = xx < X + 1 || xx > X + w - 2 ? c : WD[2];
    px(xx, y, c);
  }
  for (let y = yN + 2; y <= yS; y += 1) px(X + w + 1, y, 'rgba(30,10,30,0.4)', 2, 1);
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

/** A hot spring: a deep blue well, turquoise shallows, then rings of yellow, orange and rust mats that streak out over the sinter. */
function hotPoolF(px, p, seed) {
  const Z = { x: p.x - p.rx, y: p.y - p.ry, w: p.rx * 2, h: p.ry * 2 };
  const POOL = WW.pool; const MAT = WW.mat;
  for (let y = Z.y - 10; y < Z.y + Z.h + 10; y += 1) for (let x = Z.x - 14; x < Z.x + Z.w + 14; x += 1) {
    const ang = Math.atan2((y + 0.5 - p.y) / p.ry, (x + 0.5 - p.x) / p.rx);
    const ray = vnoise(ang * 3 + 40, seed, 1, seed + 2) * 0.6 + vnoise(x, y, 4, seed + 3) * 0.4; // tendrils: the mats reach further out along some rays
    const k = oval(Z, x, y) + (vnoise(x, y, 6, seed) - 0.5) * 0.2;
    const b = bayer(x, y);
    const out = -k - ray * 0.5; // how far outside the water's edge, less along a tendril
    let c = null;
    if (k > 0.72) c = POOL[0];
    else if (k > 0.56) c = k < 0.6 && b < 0.5 ? POOL[0] : POOL[1];
    else if (k > 0.42) c = k < 0.46 && b < 0.5 ? POOL[1] : POOL[2];
    else if (k > 0.3) c = '#3cb8cc';
    else if (k > 0.2) c = '#7fdcc8';
    else if (k > 0.1) c = '#d6f0a0';
    else if (k > 0) c = MAT[5];
    else if (out < 0.02) c = MAT[4];
    else if (out < 0.2) c = MAT[3];
    else if (out < 0.4) c = out > 0.34 && b < 0.5 ? MAT[1] : MAT[2];
    else if (out < 0.56) { if (b < (0.56 - out) / 0.16 + 0.15) c = MAT[1]; }
    if (!c) continue;
    if (k > 0.5 && h2(x, y, seed + 1) > 0.975) c = POOL[4];
    // the light on the water along its north edge
    if (k > 0.2 && k < 0.3 && y < p.y - p.ry * 0.3) c = '#f4fff8';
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

/** Hot water running off over the sinter: a wandering streak of yellow and orange mats with a thread of water down it. */
function runoffF(px, x0, y0, x1, y1, seed, w0 = 2.4) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)) * 2; const P = [];
  for (let i = 0; i <= n; i += 1) {
    const t = i / n; const wob = (vnoise(i, seed, 16, seed + 1) - 0.5) * 10 * Math.sin(t * Math.PI);
    const nx = -(y1 - y0) / (n / 2); const ny = (x1 - x0) / (n / 2);
    P.push([x0 + (x1 - x0) * t + nx * wob, y0 + (y1 - y0) * t + ny * wob, w0 * (1 - t * 0.55), t]);
  }
  const X0 = Math.floor(Math.min(x0, x1)) - 8; const X1 = Math.ceil(Math.max(x0, x1)) + 8;
  const Y0 = Math.floor(Math.min(y0, y1)) - 6; const Y1 = Math.ceil(Math.max(y0, y1)) + 6;
  for (let Y = Y0; Y <= Y1; Y += 1) for (let X = X0; X <= X1; X += 1) {
    let best = 9; let bd = 9; let bt = 0;
    for (const [cx, cy, w, t] of P) { const d = Math.hypot((X + 0.5 - cx) * 0.85, (Y + 0.5 - cy) * 1.3); if (d - w < best) { best = d - w; bd = d; bt = t; } }
    if (best > 1.2) continue;
    if (best > 0) { if (bayer(X, Y) < 0.62 - best * 0.4) px(X, Y, '#f0c888'); continue; }
    px(X, Y, bd < 0.75 ? (bt < 0.85 ? '#c8f0e4' : WW.mat[5]) : best > -0.9 ? WW.mat[3] : best > -1.6 ? WW.mat[4] : WW.mat[5]);
  }
}

/**
 * The geyser: a broad low cone of gray-white sinter built up in three stepped terraces (each a
 * bright shelf over a short fluted riser), with an open crater of hot blue water on top and
 * yellow and orange mats where the water runs off down its side. (x, y) is the middle of its
 * foot; the crater is at (x, y - 16).
 */
function geyserConeF(px, x, y, seed = 7) {
  const SI = ['#7e7080', '#a3948e', '#c4b6a2', '#e0d4c0', '#f4ecdc', '#fffcf4'];
  // runoff channels, down to the pools
  runoffF(px, x + 9, y + 1, x + 35, y + 44, seed + 3, 2.6);
  runoffF(px, x - 10, y + 2, x - 28, y + 18, seed + 5, 2.4);
  shadow(px, x + 6, y + 1, 23, 5, 0.2);
  const w = 44; const h = 24; const cx = 22;
  // tiers, bottom up: [middle x, middle y of the shelf, rx, ry, riser height]
  const TIERS = [[cx, 16.5, 20, 5, 4], [cx - 1, 10.5, 14, 3.8, 4], [cx, 5, 8.8, 2.9, 4]];
  spr(px, x - cx, y - 21, w, h, (b) => {
    TIERS.forEach(([tx, ty, rx, ry, rise], i) => {
      const inTop = (xx, yy) => {
        const lump = 1 + 0.16 * (vnoise(xx, i * 9, 3.2, seed + i) - 0.5);
        return ((xx + 0.5 - tx) / (rx * lump)) ** 2 + ((yy + 0.5 - ty) / ry) ** 2;
      };
      for (let yy = 0; yy < h; yy += 1) for (let xx = 0; xx < w; xx += 1) {
        const e = inTop(xx, yy); const u = (xx + 0.5 - tx) / rx;
        if (e <= 1) {
          // the shelf: bright, its near lip brightest, the far side under the next tier in shade
          let k = 4;
          if (e > 0.7 && yy + 0.5 > ty) k = 5;
          if (u > 0.55 && yy + 0.5 < ty + 1) k = 3;
          if (h2(xx, yy, seed + i) < 0.08) k = 3;
          b.set(xx, yy, SI[k], 'white');
          continue;
        }
        if (yy + 0.5 < ty) continue;
        let d = 0; for (let k = 1; k <= rise; k += 1) if (inTop(xx, yy - k) <= 1) { d = k; break; }
        if (!d) continue;
        // the riser: fluted with drip columns, lit on the left, in shade on the right and at its foot
        let k = u < -0.4 ? 3 : u < 0.3 ? 2 : 1;
        if (h2(xx, i, seed + 4) < 0.34) k -= 1;
        if (d === rise) k -= 1;
        b.set(xx, yy, SI[clamp(k, 0, 3)], 'white');
      }
    });
    // the crater: a dark far wall, hot blue water, a bright near lip
    const [tx, ty] = TIERS[2];
    for (let yy = 0; yy < 10; yy += 1) for (let xx = 0; xx < w; xx += 1) {
      const e = ((xx + 0.5 - tx) / 5.6) ** 2 + ((yy + 0.5 - ty + 0.4) / 1.9) ** 2;
      if (e > 1) continue;
      const r = yy - Math.round(ty - 0.4 - 1.9);
      b.set(xx, yy, r <= 0 ? '#4a3848' : r === 1 ? (Math.abs(xx + 1 - tx) < 2 ? '#d8f8fa' : '#58c8de') : '#2e9cc0', 'dark');
    }
    // wet streaks where the water runs down: yellow and orange mats
    for (let yy = 7; yy < h - 1; yy += 1) {
      const sx = Math.round(tx + 4 + (yy - 8) * 0.36 + Math.sin(yy * 0.9) * 0.7);
      if (b.get(sx, yy)) b.set(sx, yy, yy % 3 ? WW.mat[4] : WW.mat[3], 'gold');
      if (yy > 13 && b.get(sx + 1, yy)) b.set(sx + 1, yy, WW.mat[3], 'gold');
      const sx2 = Math.round(tx - 5 - (yy - 8) * 0.42 + Math.sin(yy * 1.3) * 0.6);
      if (yy > 9 && b.get(sx2, yy)) b.set(sx2, yy, yy % 4 ? WW.mat[4] : WW.mat[5], 'gold');
    }
  }, { outline: (tag, side) => (side === 'bottom' ? '#5e4e5a' : side === 'right' ? '#75656e' : '#b3a69c') });
  // a little steam drifting off
  for (const [dx, dy, wd] of [[-1, -17, 3], [0, -19, 4], [1, -21, 3], [2, -24, 4], [1, -26, 2], [3, -29, 3], [4, -31, 2]]) px(x + dx - 1, y + dy, 'rgba(255,255,255,0.55)', wd, 1);
}

/** A dead tree standing in the sinter, bleached gray, its foot crusted white (the hot ground killed it). */
function snagF(px, X, Y, seed = 0) {
  shadow(px, X + 5, Y + 18, 5, 1.5, 0.2);
  spr(px, X, Y, 10, 19, (b) => {
    const v = h2(seed, 3) < 0.5;
    for (let y = 2; y < 19; y += 1) { b.set(4, y, y > 14 ? '#f4eee2' : GY[4], 'gray'); b.set(5, y, y > 14 ? '#cfc6ba' : GY[2], 'gray'); }
    b.set(4, 1, GY[3], 'gray'); b.set(v ? 5 : 4, 0, GY[3], 'gray');
    for (const [x0, y0, dx, n] of v ? [[3, 8, -1, 3], [6, 5, 1, 3], [6, 11, 1, 2]] : [[3, 5, -1, 3], [6, 8, 1, 4], [3, 12, -1, 2]]) for (let k = 0; k < n; k += 1) b.set(x0 + dx * k, y0 - k, k === n - 1 ? GY[3] : GY[4], 'gray');
    b.set(3, 18, '#f4eee2', 'gray'); b.set(6, 18, '#cfc6ba', 'gray');
  });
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
    for (let y = 6; y < 6 + rh; y += 1) {
      const inset = Math.round(7 * (1 - (y - 6) / (rh - 1)) ** 1.2); // the gable ends slant in toward the ridge
      for (let x = inset; x < w - inset; x += 1) {
        const v = (y - 6) % 4; const off = Math.floor((y - 6) / 4) % 2 ? 3 : 0;
        let c = v === 3 ? rr[0] : v === 0 ? rr[3] : rr[2];
        if ((x + off) % 6 === 0 && v !== 0) c = rr[1];
        if (y === 6) c = mix(roof, '#ffffff', 0.4);
        if (x < inset + 2) c = mix(roof, '#fff0d0', 0.36); else if (x > w - inset - 3) c = rr[0];
        if (y >= 4 + rh) c = mix(c, INK, y === 5 + rh ? 0.34 : 0.16); // the eave
        b.set(x, y, c, 'roof');
      }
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
    for (let x = 3; x < w - 3; x += 1) { b.set(x, py + 3, WD[1], 'wood'); b.set(x, py + 4, WD[2], 'wood'); } // its shade on the logs
    for (const x of [4, Math.round(w * 0.36), Math.round(w * 0.64), w - 6]) { b.rect(x, py + 3, 2, wh - 5, WD[5], 'wood'); b.rect(x + 1, py + 3, 1, wh - 5, WD[3], 'wood'); }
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
    const cx = w - 17; const cy = h - 11;
    b.rect(cx, cy, 1, 8, WD[1], 'wood'); b.rect(cx + 1, cy + 1, 2, 4, WD[5], 'wood'); b.rect(cx + 1, cy + 3, 6, 1, WD[2], 'wood');
    b.rect(cx, cy + 6, 7, 1, WD[6], 'wood'); b.rect(cx, cy + 7, 7, 1, WD[2], 'wood'); b.rect(cx + 6, cy + 4, 1, 6, WD[1], 'wood'); b.rect(cx, cy + 8, 1, 2, WD[1], 'wood');
    b.rect(cx - 1, cy + 10, 9, 1, WD[1], 'wood'); b.set(cx - 2, cy + 9, WD[1], 'wood'); b.set(cx + 8, cy + 9, WD[1], 'wood');
  });
  // smoke from the chimney (the village on the screen puffs its own: ambient.js)
  if (!smokeAt(X + w - 17, Y - 6, { small: true })) for (const [dx, dy, r] of [[0, -9, 2], [3, -14, 2], [1, -19, 1], [4, -23, 1]]) for (let y = -r; y <= r; y += 1) for (let x = -r; x <= r; x += 1) if (x * x + y * y <= r * r + 0.5) px(X + w - 18 + dx + x, Y + dy + y, x + y < 0 ? 'rgba(255,255,255,0.8)' : 'rgba(236,226,220,0.7)');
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
    for (let x = 0; x < w; x += 1) { b.set(x, py + 3, mix(wall, INK, 0.42), 'wood'); b.set(x, py + 4, mix(wall, INK, 0.24), 'wood'); }
    for (const x of [-1, Math.round(w / 3), Math.round((2 * w) / 3), w - 1]) { b.rect(x, py + 3, 2, h - py + 1, WD[5], 'wood'); b.rect(x + 1, py + 3, 1, h - py + 1, WD[3], 'wood'); }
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
    b.rect(4, 6, 18, 5, WD[3], 'wood'); b.rect(5, 6, 16, 2, WA[3], 'water'); b.rect(6, 6, 6, 1, WA[5], 'water');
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
function fenceF(px, x0, y0, w, h, gap, at) {
  // the ground inside, trampled: churned darker dirt, hoof prints, wisps of straw
  for (let y = y0 - 4; y < y0 + h - 1; y += 1) for (let x = x0 + 1; x < x0 + w - 1; x += 1) {
    const ex = Math.min(x - x0, x0 + w - 1 - x, y - (y0 - 5), y0 + h - 1 - y);
    const n = vnoise(x, y, 13, 71) * 0.7 + vnoise(x, y, 5, 72) * 0.3;
    const k = Math.min(1, ex / 6) * (0.5 + n * 0.7);
    if (k > 0.72 || bayer(x, y) < (k - 0.3) / 0.42) px(x, y, n < 0.36 ? GR[1] : n > 0.68 ? GR[3] : GR[2]);
  }
  const rnd = rng(x0 * 7 + y0);
  for (let i = 0; i < 30; i += 1) {
    const x = Math.round(x0 + 6 + rnd() * (w - 14)); const y = Math.round(y0 + rnd() * (h - 10));
    if (rnd() < 0.62) { px(x, y, GR[0]); px(x + 1, y + 1, GR[0]); px(x + 2, y, GR[0]); } else { px(x, y, '#f6e0a0', 2, 1); px(x + 2, y + 1, '#d8b868', 2, 1); }
  }
  const post = (x, y) => spr(px, x, y - 9, 3, 10, (b) => { b.rect(0, 0, 3, 10, WD[3], 'wood'); b.rect(0, 0, 1, 10, WD[5], 'wood'); b.rect(0, 0, 3, 1, WD[6], 'wood'); });
  const railH = (x, y, len) => { for (let k = 0; k < len; k += 1) { px(x + k, y - 7, WD[5]); px(x + k, y - 6, WD[2]); px(x + k, y - 3, WD[5]); px(x + k, y - 2, WD[2]); } };
  const railV = (x, y, len) => { for (let k = 0; k < len; k += 1) { px(x, y + k - 6, WD[4]); px(x + 1, y + k - 6, WD[2]); } };
  at(y0, () => railH(x0, y0, w)); railV(x0, y0, h); railV(x0 + w - 2, y0, h);
  at(y0, () => { for (let x = x0; x <= x0 + w; x += 16) post(x - 1, y0); });
  for (let y = y0 + 16; y < y0 + h; y += 16) { post(x0 - 1, y); post(x0 + w - 2, y); }
  // the front rail, with a gate gap
  at(y0 + h, () => {
  for (let k = 0; k < w; k += 1) { if (gap && k > gap[0] && k < gap[1]) continue; px(x0 + k, y0 + h - 7, WD[5]); px(x0 + k, y0 + h - 6, WD[2]); px(x0 + k, y0 + h - 3, WD[5]); px(x0 + k, y0 + h - 2, WD[2]); }
  for (let x = x0; x <= x0 + w; x += 16) if (!gap || x - x0 <= gap[0] || x - x0 >= gap[1]) post(x - 1, y0 + h);
  });
}

// ---------- horses ----------
// A horse is put together from hand-drawn parts (the barrel, three necks: head up, grazing,
// stretched out at a gallop, three tails) and four legs drawn from their joints, so every gait
// comes from the same drawing. It faces east in a 40 x 31 box; the hooves stand on row 28.
// Letters: A B C D the coat from light to dark, M N the mane, U the muzzle, n the nostril,
// E the eye, F a blaze down the nose (only some coats have one).

export const HORSE = { w: 40, h: 31, ground: 28, mid: 17 };
const H_TORSO = [
  [11, 11, 'AAAA'],
  [12, 10, 'BAAAAAAABBB'],
  [13, 9, 'BAAABBBBBBBBBB'],
  [14, 9, 'BBBBBBBBBBCBBBBB'],
  [15, 9, 'CBBBBBCBBBCBBBBBB'],
  [16, 9, 'CBBBBBCCCCCBBBBBCC'],
  [17, 9, 'CBBBBBCCCCCBBBBCC'],
  [18, 9, 'CBBBBCCCCCCBBBCC'],
  [19, 15, 'DDDDD'],
];
const H_NECK = {
  up: [
    [2, 27, 'B'],
    [3, 26, 'CBA'],
    [4, 24, 'NMMBAM'],
    [5, 23, 'NMBBBAAA'],
    [6, 22, 'NMMBBBBEAA'],
    [7, 21, 'NMBBBBBBBBAF'],
    [8, 20, 'NMMBBBBCCCBBF'],
    [9, 19, 'NMBBBBBCC'], [9, 29, 'CBBBF'],
    [10, 19, 'NMMBBBCC'], [10, 31, 'CBUn'],
    [11, 18, 'NMBBBBBCC'], [11, 31, 'CUUU'],
    [12, 21, 'BBBBCC'], [12, 32, 'CU'],
    [13, 23, 'BBCCC'],
    [14, 25, 'BCC'],
    [15, 26, 'CC'],
  ],
  // grazing: the neck slopes down, the nose at the ground
  down: [
    [11, 18, 'NM'],
    [12, 21, 'NM'],
    [13, 23, 'NMM'],
    [14, 25, 'NMM'],
    [15, 26, 'BNMM'],
    [16, 27, 'BBNMM'],
    [17, 26, 'CBBBNMM'],
    [18, 25, 'CCBBBBNM'],
    [19, 25, 'DCCBBBBNMM'],
    [20, 26, 'DCCBBBBNMM'], [20, 36, 'B'],
    [21, 27, 'DCCBBBBMMBA'],
    [22, 29, 'DCCBBBAAA'],
    [23, 31, 'CBBBBEA'],
    [24, 30, 'CCBBBBAA'],
    [25, 30, 'CCBBBBAF'],
    [26, 31, 'CCBBBAF'],
    [27, 32, 'CBBBAF'],
    [28, 33, 'CBUUn'],
    [29, 34, 'UUU'],
  ],
  // at a gallop: the neck stretched out, the ears back, the mane flying
  run: [
    [6, 28, 'CB'],
    [7, 24, 'NNMMMBBA'],
    [8, 22, 'NMMMMMBBBBAAA'],
    [9, 20, 'NMMMMMBBBBBBEAAA'],
    [10, 20, 'NMMMBBBBBBBCCBBBAF'],
    [11, 19, 'NMMBBBBBBBC'], [11, 32, 'CBBBUn'],
    [12, 21, 'BBBBBBCC'], [12, 34, 'CUUU'],
    [13, 23, 'BBBCC'], [13, 35, 'CU'],
    [14, 25, 'BCC'],
    [15, 26, 'CC'],
  ],
};
const H_TAIL = {
  hang: [
    [12, 8, 'MM'], [13, 7, 'NM'], [14, 6, 'NMM'], [15, 5, 'NMMM'], [16, 5, 'NMM'], [17, 4, 'NMMM'], [18, 4, 'NMMM'],
    [19, 4, 'NMM'], [20, 4, 'NMM'], [21, 5, 'NM'], [22, 5, 'NMM'], [23, 6, 'MM'], [24, 7, 'M'],
  ],
  flow: [[12, 5, 'NMMM'], [13, 3, 'NMMMM'], [14, 2, 'NMMM'], [15, 1, 'NMMM'], [16, 1, 'NMM'], [17, 1, 'NMM'], [18, 1, 'NM'], [19, 2, 'M']],
  fly: [[10, 0, 'NN'], [11, 1, 'NMMNNN'], [12, 2, 'NMMMMMM'], [13, 3, 'MMMMM'], [14, 2, 'MM']],
};
// Legs: nh near hind, fh far hind, nf near front, ff far front. Each is its joints [x, y, width]
// from the body down to the fetlock, then the hoof [x, y, w, h]. dy lifts the body.
const H_POSES = {
  stand: {
    neck: 'up', tail: 'hang',
    nh: [[[11.5, 15, 5], [11, 18, 4], [10.5, 21, 3], [11, 22, 2], [11, 27, 2]], [10, 28, 3, 1]],
    fh: [[[13, 16, 4], [12, 21, 3], [12, 22, 2], [12, 27, 2]], [11, 28, 3, 1]],
    nf: [[[21.5, 16, 3], [21.5, 21, 3], [21, 22, 2], [21, 27, 2]], [20, 28, 3, 1]],
    ff: [[[22.5, 16, 3], [22, 22, 2], [22, 27, 2]], [21, 28, 3, 1]],
  },
  trot1: {
    neck: 'up', tail: 'flow',
    nf: [[[21.5, 16, 3], [25, 19.5, 3], [25.5, 20.5, 2], [24.5, 24, 2]], [24, 25, 2, 2]],
    ff: [[[22, 16, 3], [21, 22, 2], [20.5, 27, 2]], [19, 28, 3, 1]],
    nh: [[[11.5, 15, 5], [9.5, 18, 4], [8, 21, 3], [8, 22, 2], [7, 27, 2]], [6, 28, 3, 1]],
    fh: [[[13, 16, 4], [13.5, 21, 3], [14, 22, 2], [15, 26, 2]], [14, 27, 3, 1]],
  },
  trot2: {
    neck: 'up', tail: 'flow', dy: -1,
    nf: [[[21.5, 15, 3], [22, 21, 3], [22, 22, 2], [22, 27, 2]], [21, 28, 3, 1]],
    ff: [[[22, 15, 3], [23, 20, 2], [21.5, 23, 2]], [20, 24, 2, 2]],
    nh: [[[11.5, 14, 5], [11, 17, 4], [10, 20, 3], [10.5, 21, 2], [12, 25, 2]], [11, 26, 3, 1]],
    fh: [[[13, 15, 4], [13, 21, 3], [13, 22, 2], [13.5, 27, 2]], [13, 28, 3, 1]],
  },
  trot3: {
    neck: 'up', tail: 'flow',
    nf: [[[21.5, 16, 3], [21, 21, 3], [20.5, 22, 2], [20, 27, 2]], [19, 28, 3, 1]],
    ff: [[[22.5, 16, 3], [26, 20, 2], [25.5, 24, 2]], [25, 25, 2, 2]],
    nh: [[[11.5, 15, 5], [12, 18, 4], [13, 21, 3], [13.5, 22, 2], [14.5, 26, 2]], [14, 27, 3, 1]],
    fh: [[[12, 16, 4], [9.5, 21, 3], [9, 22, 2], [8, 27, 2]], [7, 28, 3, 1]],
  },
  trot4: {
    neck: 'up', tail: 'flow', dy: -1,
    nf: [[[21.5, 15, 3], [23, 19.5, 3], [23, 20.5, 2], [21.5, 23.5, 2]], [20, 24, 2, 2]],
    ff: [[[22.5, 15, 3], [23, 22, 2], [23, 27, 2]], [22, 28, 3, 1]],
    nh: [[[11.5, 14, 5], [11, 17, 4], [10.5, 21, 3], [11, 22, 2], [11, 27, 2]], [10, 28, 3, 1]],
    fh: [[[13, 15, 4], [13.5, 20, 3], [13.5, 21, 2], [15, 25, 2]], [14, 26, 3, 1]],
  },
  gallop1: {
    neck: 'run', tail: 'fly', dy: -1,
    nf: [[[21.5, 15, 3], [24.5, 19, 3], [24.5, 20, 2], [21, 22.5, 2]], [19, 22, 2, 2]],
    ff: [[[22.5, 15, 3], [26, 19.5, 2], [23, 22.5, 2]], [21, 23, 2, 2]],
    nh: [[[11.5, 14, 5], [12.5, 17, 4], [12, 20.5, 3], [12.5, 21, 2], [16, 24.5, 2]], [16, 25, 3, 1]],
    fh: [[[13.5, 15, 4], [14.5, 20, 3], [15, 21, 2], [18.5, 24, 2]], [18, 25, 3, 1]],
  },
  gallop2: {
    neck: 'run', tail: 'fly',
    nh: [[[11.5, 15, 5], [11, 18, 4], [10, 21, 3], [10.5, 22, 2], [11.5, 27, 2]], [11, 28, 3, 1]],
    fh: [[[13, 16, 4], [13.5, 21, 3], [14, 22, 2], [15.5, 27, 2]], [15, 28, 3, 1]],
    nf: [[[21.5, 16, 3], [26, 18.5, 3], [27, 19, 2], [30.5, 21, 2]], [31, 21, 2, 2]],
    ff: [[[22.5, 16, 3], [26.5, 20.5, 2], [29.5, 23.5, 2]], [30, 24, 2, 2]],
  },
  gallop3: {
    neck: 'run', tail: 'fly', dy: -1,
    nh: [[[11, 14, 5], [8, 16.5, 4], [5.5, 19, 3], [5, 19.5, 2], [1.5, 21, 2]], [0, 21, 2, 2]],
    fh: [[[12.5, 15, 4], [8.5, 19.5, 3], [8, 20, 2], [4.5, 22.5, 2]], [3, 23, 2, 2]],
    nf: [[[21.5, 15, 3], [26.5, 17, 3], [27.5, 17.5, 2], [32, 19, 2]], [33, 19, 2, 2]],
    ff: [[[22.5, 15, 3], [27, 19, 2], [31, 21.5, 2]], [32, 22, 2, 2]],
  },
  gallop4: {
    neck: 'run', tail: 'fly',
    nf: [[[21.5, 16, 3], [22.5, 21, 3], [22.5, 22, 2], [23.5, 27, 2]], [23, 28, 3, 1]],
    ff: [[[22.5, 16, 3], [25, 21.5, 2], [26.5, 26, 2]], [26, 27, 3, 1]],
    nh: [[[11, 15, 5], [8.5, 18, 4], [6, 20.5, 3], [5.5, 21, 2], [3, 19.5, 2]], [1, 18, 2, 2]],
    fh: [[[12.5, 16, 4], [9, 20.5, 3], [8.5, 21, 2], [5, 22, 2]], [3, 22, 2, 2]],
  },
  graze: {
    neck: 'down', tail: 'hang',
    nh: [[[11.5, 15, 5], [11, 18, 4], [10.5, 21, 3], [11, 22, 2], [11, 27, 2]], [10, 28, 3, 1]],
    fh: [[[13, 16, 4], [12, 21, 3], [12, 22, 2], [12, 27, 2]], [11, 28, 3, 1]],
    nf: [[[21.5, 16, 3], [22.5, 21, 3], [22.5, 22, 2], [23, 27, 2]], [22, 28, 3, 1]],
    ff: [[[22, 16, 3], [20.5, 22, 2], [20, 27, 2]], [19, 28, 3, 1]],
  },
};
export const HORSE_POSES = Object.keys(H_POSES);
const H_COATS = {
  bay: { A: '#cc8a52', B: '#aa6038', C: '#84432c', D: '#562a26', M: '#2a1a22', N: '#4a2e34', U: '#4a2a2a', low: ['#6e3e2e', '#4a2a28', '#2e1c24'], hoof: ['#4a3a3e', '#1e1418'], edge: ['#6a3428', '#3a1c22'] },
  paint: { A: '#c07a4c', B: '#9a5432', C: '#763a28', D: '#522622', M: '#f4ead8', N: '#ffffff', U: '#eab4a4', F: '#fff8ec', socks: 4, hoof: ['#6a5a56', '#3a2a2e'], edge: ['#6a3428', '#3a1c22'], patch: true },
  palomino: { A: '#f8dc98', B: '#e4b868', C: '#c28e48', D: '#966430', M: '#f6ecd4', N: '#ffffff', U: '#c49066', F: '#fff6e0', socks: 2, hoof: ['#6a5040', '#4a3424'], edge: ['#96622e', '#6e4426'] },
  black: { A: '#6a6478', B: '#46424e', C: '#2e2a36', D: '#1c1822', M: '#15121a', N: '#2e2a36', U: '#3a3440', F: '#fff8ec', socks: 1, hoof: ['#3a3640', '#16121a'], edge: ['#2a2632', '#120e16'] },
  buckskin: { A: '#f2d08c', B: '#dcae66', C: '#b88848', D: '#8c6032', M: '#2a1a22', N: '#4a2e34', U: '#3e2828', low: ['#6a4630', '#463028', '#2e1c24'], hoof: ['#4a3a3e', '#1e1418'], edge: ['#8e5e30', '#5e3a26'] },
  gray: { A: '#e6e6ee', B: '#c0c0cc', C: '#9494a8', D: '#66667e', M: '#4c4c60', N: '#70708a', U: '#5e5a6c', low: ['#9a9ab0', '#74748c', '#565670'], hoof: ['#4a4658', '#26222e'], edge: ['#6c6c84', '#3e3a50'], dapple: true },
};
export const HORSE_COATS = Object.keys(H_COATS);
const H_WHITE = ['#fff8ec', '#f0e6d6', '#d4c8ba', '#a89c96'];

/**
 * A horse in a buffer: coat (bay, paint, palomino, gray, or a coat of the same shape) and pose
 * (stand, graze, trot1..4, gallop1..4, or a pose of the same shape, whose neck and tail may be
 * rows of their own). raw: no outline yet, for a sprite that adds a rider or a horn first and
 * outlines the lot (horseEdge).
 */
export function horseBuf(coat, pose, raw = false) {
  const K = typeof coat === 'object' ? coat : (H_COATS[coat] || H_COATS.bay);
  const P = typeof pose === 'object' ? pose : (H_POSES[pose] || H_POSES.stand);
  const b = new Buf(HORSE.w, HORSE.h, 2);
  const dy = P.dy || 0;
  // a paint's white patches (tobiano: over the withers and the croup), a gray's dapples
  const white = (x, y) => K.patch && (inEll(x, y, 21.5, 11 + dy, 3.2, 6) || inEll(x, y, 12, 10.5 + dy, 3.4, 2.6) || inEll(x, y, 15.5, 14.5 + dy, 2.6, 1.7) || inEll(x, y, 14, 16 + dy, 1.6, 1.3));
  const body = (ch, x, y) => {
    if (white(x, y)) return [H_WHITE[{ A: 0, B: 1, C: 2, D: 3 }[ch]], 'white'];
    if (K.dapple && ch === 'B' && h2(x >> 1, y >> 1, 77) > 0.62 && (x + y) % 2 === 0) return [K.A, 'coat'];
    return [K[ch], 'coat'];
  };
  const stamp = (rows, oy) => rows.forEach(([y, x0, s]) => { for (let i = 0; i < s.length; i += 1) {
    const ch = s[i]; const x = x0 + i; let c; let t = 'coat';
    if (ch === '.') continue;
    if ('ABCD'.includes(ch)) [c, t] = body(ch, x, y);
    else if (ch === 'M' || ch === 'N') { c = K[ch]; t = 'mane'; }
    else if (ch === 'F') { c = K.F || K.A; t = K.F ? 'white' : 'coat'; }
    else if (ch === 'U') c = K.U;
    else if (ch === 'E' || ch === 'n') { c = '#160c12'; t = 'dark'; }
    b.set(x, y + oy, c, t);
  } });
  const limb = ([pts, hoof], far, sock) => {
    const cell = (x, y, j, w, low, k) => {
      let c; let t = 'coat';
      if (far) c = low && K.low ? K.low[2] : K.D;
      else if (low && K.low) c = j === w - 1 && w > 1 ? K.low[1] : K.low[0];
      else c = j === w - 1 && w > 1 ? K.C : K.B;
      if (!far && !low && white(x, y)) { c = j === w - 1 && w > 1 ? H_WHITE[2] : H_WHITE[1]; t = 'white'; }
      if (sock && low && k) { c = far ? H_WHITE[3] : j === w - 1 && w > 1 ? H_WHITE[2] : H_WHITE[0]; t = 'white'; }
      b.set(x, y, c, t);
    };
    for (let i = 1; i < pts.length; i += 1) {
      const [x0, y0, w0] = pts[i - 1]; const [x1, y1, w1] = pts[i]; const low = i === pts.length - 1;
      const steep = Math.abs(y1 - y0) >= Math.abs(x1 - x0);
      const n = Math.max(1, Math.round(steep ? Math.abs(y1 - y0) : Math.abs(x1 - x0)));
      for (let k = 0; k <= n; k += 1) {
        const t = k / n; const cx = x0 + (x1 - x0) * t; const cy = y0 + (y1 - y0) * t; const w = Math.max(1, Math.round(w0 + (w1 - w0) * t - 0.01));
        const sk = low && t > (K.socks === 4 ? 0.15 : 0.45);
        if (steep) { const xs = Math.round(cx - w / 2); for (let j = 0; j < w; j += 1) cell(xs + j, Math.round(cy), j, w, low, sk); }
        else { const ys = Math.round(cy - w / 2); for (let j = 0; j < w; j += 1) cell(Math.round(cx), ys + j, j, w, low, sk); }
      }
    }
    const [hx, hy, hw, hh] = hoof;
    for (let yy = 0; yy < hh; yy += 1) for (let xx = 0; xx < hw; xx += 1) b.set(hx + xx, hy + yy, far ? K.hoof[1] : xx === hw - 1 ? K.hoof[1] : K.hoof[0], 'hoof');
  };
  const nSock = K.socks || 0;
  limb(P.ff, true, nSock >= 4); limb(P.fh, true, nSock >= 3);
  stamp(Array.isArray(P.tail) ? P.tail : H_TAIL[P.tail], dy - 2);
  stamp(H_TORSO, dy - 2);
  limb(P.nh, false, nSock >= 1); limb(P.nf, false, nSock >= 2);
  stamp(Array.isArray(P.neck) ? P.neck : H_NECK[P.neck], dy - 2);
  if (!raw) b.outline(horseEdge(K));
  return b;
}
/** The horse's outline for a coat: a dark shade of the coat, of the mane, ink under the hooves. */
export function horseEdge(K) {
  return (tag, side) => {
    const t = (tag || '').split(':')[0];
    if (t === 'white') return side === 'bottom' || side === 'right' ? '#8a7a76' : '#b0a49c';
    if (t === 'mane') return mix(K.M, INK, side === 'bottom' || side === 'right' ? 0.6 : 0.4);
    if (t === 'hoof' || t === 'dark') return INK;
    return side === 'bottom' ? mix(K.edge[1], INK, 0.4) : side === 'right' ? K.edge[1] : K.edge[0];
  };
}
/** A pose of the rig by name (its legs, neck, tail and lift dy), to build new poses from. */
export const horsePose = (name) => H_POSES[name];

/** A horse on the village: (X, Y) is the corner of its 40 x 31 box; dir -1 faces west. pose: a name, or 0 standing, 1.. the trot. */
export function horseF(px, X, Y, coat = 'bay', dir = 1, pose = 'stand') {
  const name = typeof pose === 'number' ? (HORSE_POSES[pose] || 'stand') : pose;
  const b = horseBuf(coat, name);
  shadow(px, X + (dir > 0 ? 17 : HORSE.w - 18), Y + HORSE.ground + 1, 11, 2, 0.24);
  b.each((x, y) => { const c = b.get(x, y); if (c) px(X + (dir > 0 ? x : HORSE.w - 1 - x), Y + y, c); });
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
  for (let y = -4; y <= 5; y += 1) for (let x = -9; x <= 9; x += 1) {
    const e = ((x + 0.5) / 7.8) ** 2 + ((y + 0.5) / 3.9) ** 2;
    if (e > 1) { if (e < 1.4 && y > 0 && x > -6 && bayer(X + x, Y + y) < 0.55) px(X + x, Y + y, 'rgba(60,24,40,0.2)'); continue; }
    const hole = ((x + 0.5) / 3.3) ** 2 + ((y + 0.1) / 1.8) ** 2;
    let c;
    if (hole < 1) c = y < 0 ? '#1e0e14' : '#3c2024'; // the burrow
    else if (hole < 2.1) c = y >= 0 ? '#fff0cc' : GR[3]; // its lip: the near side catches the light
    else c = y < -1 ? GR[6] : x > 3 ? GR[2] : y > 2 ? GR[3] : GR[5];
    if (hole >= 2.1 && h2(X + x, Y + y, 5) > 0.9) c = GR[1];
    px(X + x, Y + y, c);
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
  const up = opts.above || 0; // rows of the land beyond the top edge, painted along with it (pixelkit.js landBuffer)
  canvas.width = L.W;
  canvas.height = L.H + up;
  const ctx = canvas.getContext('2d');
  const out = landBuffer(L.W, L.H, up);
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
  farF(px, L, seed + 90, up);
  const free = (x, y, pad = 4) => x > 4 && y > 50 && x < W - 4 && y < H - 4 && !inGorge(x, y, 6 + pad) && !inMesa(x, y, pad) && !L.blockedHard(x, y, pad) && !L.onPath(x, y, pad + 6) &&
    !inArea(x, y, pad + 4) && !onRail(x, y, pad) && !spots.some((s) => Math.hypot(s.x - x, s.y - 4 - y) < 7 + pad);
  plantsF(px, L, seed + 1, free);
  pathsF(px, L, seed + 30, (x, y) => inGorge(x, y, 1));
  L.plazas.forEach(([x, y, r], i) => plazaF(px, x, y, r, seed + 40 + i));
  out.mark('built', () => gorgeF(px, L, seed + 2));
  (L.hot || []).forEach((p, i) => hotPoolF(px, p, seed + 60 + i));
  out.mark('built', () => { railF(px, L, seed + 5, (x, y) => inGorge(x, y, 2)); if (L.cartRails) cartRailsF(px, L.cartRails); });
  areas.forEach((a) => {
    if (a.kind === 'pond') waterholeF(px, a, seed + 77);
    else pitchF(px, a, seed + 70);
  });

  // the gorge's crossings
  L.crossings.forEach((c) => { if (c.kind === 'rope') ropeBridgeF(px, c, seed + 51); });
  out.mark('built', () => trestleF(px, L, L.trestle, seed + 52));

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
    snag: (p) => snagF(px, p.x, p.y, p.x),
    orecart: (p) => oreCartF(px, p.x, p.y),
    horse: (p) => horseF(px, p.x, p.y, p.coat, p.dir || 1, p.pose || 'stand'),
    bison: (p) => bisonF(px, p.x, p.y, p.dir || 1),
    vulture: (p) => vultureF(px, p.x, p.y),
    hoodoo: (p) => hoodooF(px, p.x, p.y, p.h || 26, p.x),
    mound: (p) => moundF(px, p.x, p.y),
    corral: (p) => fenceF(px, p.x, p.y, p.w, p.h, p.gap, out.at),
  };
  const BASE = { saguaro: 30, prickly: 11, sage: 8, rock: 6, deadtree: 34, skull: 6, wagon: 24, hay: 9, barrel: 10, trough: 12, lantern: 22, signpost: 20, depot: 48, watertower: 50, windmill: 51, barn: 54, geyser: 0, snag: 19, orecart: 11, horse: 28, bison: 16, vulture: 10, corral: 0, mound: 0 };
  const baseH = (p) => (p.kind === 'hoodoo' ? p.h || 26 : null);
  const draw = (p) => (DRAW[p.kind] ? DRAW[p.kind](p) : PROPS[p.kind]?.draw(px, p, rng(seed)));
  const baseOf = (p) => p.y + (baseH(p) ?? BASE[p.kind] ?? PROPS[p.kind]?.base ?? 0);
  const flat = (p) => ['geyser', 'corral', 'mound'].includes(p.kind) || PROPS[p.kind]?.flat;

  L.props.filter(flat).forEach(draw);
  // what each standing thing is, for the seasons (pixelkit.js MARKS): snow lies on a barn's roof
  // as on a house's and on the sagebrush as on a crown, and doesn't drift over the rest
  const STANDS = { depot: 'house', barn: 'house', sage: 'trees' };
  const home = L.home;
  const looks = [{ wall: '#4a7ab0', sign: 'bread', door: '#7a4a3a' }, { wall: '#9a5a8a', sign: 'note', lit: true }];
  const stand = [
    { y: home.y + home.h, draw: () => out.house(() => ranchF(px, home.x, home.y, home.w, home.h, { roof: opts.homeRoof || '#c84a3a', door: opts.homeRoof || '#e03131' })) },
    ...L.houses.map((hs, i) => ({ y: hs.y + hs.h, draw: () => out.house(() => { frontF(px, hs.x, hs.y, hs.w, hs.h, { ...looks[i % looks.length], ...hs }); if (hs.craft) craftSign(px, hs); }) })),
    // (the depot's own foot is its wall's: people walk on the platform before it)
    ...L.props.filter((p) => !flat(p)).map((p) => ({ y: baseOf(p), foot: p.kind === 'depot' ? p.y + 40 : undefined, draw: () => out.mark(STANDS[p.kind] || 'built', () => draw(p)) })),
    ...mesas.map((m, i) => ({ y: m.base, draw: () => out.mark('built', () => { mesaF(px, m, seed + 200 + i * 17); (m.holes || []).forEach((hh) => portalF(px, hh.x, hh.y, hh.w, hh.h, hh.kind)); }) })),
    ...(L.buttes || []).map((m, i) => ({ y: m.base, draw: () => out.mark('built', () => butte(px, m.x0, m.x1, m.top, m.rim, m.base, seed + 300 + i * 13)) })),
  ].sort((a, b) => a.y - b.y);
  stand.forEach((t) => out.at(t.foot ?? t.y, t.draw)); // (each with its foot's row, for who walks behind it: behind.js)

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
