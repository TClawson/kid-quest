// Zion Canyon (the southern Utah map's village) in style B, "soft storybook", like the other
// villages: hue-shifted colors, selective outlines, soft dithered edges. A green valley floor
// between towering sandstone walls (salmon red at the foot, cream at the crown, streaked with
// desert varnish), and the Virgin River running through all of it: out of the slot of the Narrows
// at the top, past the raft beach, across the middle under a timber bridge and away down the west
// side in white water. A park village in the north (stone and timber lodges with green roofs),
// Angels Landing with its zigzag trail, a weeping alcove that echoes, a campground with thieving
// squirrels, a slickrock bike trail, goblin rocks, and dinosaur bones that poke out of the stone.
//
// Everything is one canvas pixel per village pixel, painted into one ImageData and shown with a
// single putImageData. villageprops.js calls paintZion() for the southern Utah map.

import { mix, rng, h2, vnoise, bayer, inEll, landBuffer, clamp, oval, inRound, pathField, smokeAt, pixelBuffer, nightSkyB, wallFoot } from './pixelkit.js';
import { westSprite as spr0, westShadow as shadow, smoothPts } from './westart.js';
import { craftSign } from './craftart.js';

// ---------- the palette ----------

export const ZN = {
  red: ['#43202e', '#692c36', '#8f403c', '#b05745', '#c87152', '#db8f68', '#ecb088', '#f8d2ae'], // the lower walls
  cream: ['#a07c70', '#bf9c86', '#d8bc9c', '#ebd6b6', '#f7e9ce', '#fffaea'], // the crowns
  slick: ['#a45a4c', '#c47a60', '#dc9a78', '#ebb692', '#f5d0b0', '#fce6cc'], // smooth slickrock underfoot
  grass: ['#4e6e40', '#648648', '#7c9e50', '#94b45a', '#b0c86a', '#cfdc8a'], // base 3
  sand: ['#a8745a', '#c4906a', '#dab084', '#e8c89c', '#f4deb8', '#fcf0d4'],
  road: ['#8e4a42', '#ac6050', '#c47a62', '#d49078', '#e2a88e', '#efc4aa'], // Zion's roads are red
  leaf: ['#27523c', '#3a6e42', '#548c48', '#76ac50', '#9ecb62', '#cde886'], // cottonwoods
  gold: ['#7a4a26', '#a8702a', '#d09a34', '#eebe48', '#fadc74', '#fff2a8'],
  pine: ['#1c3c36', '#28523e', '#387048', '#528c50', '#76a85a', '#a2c670'],
  bark: ['#4a3236', '#6a4a42', '#8c6852', '#ae8c6c', '#d0b490'],
  wood: ['#382430', '#573a36', '#7a5240', '#9e7050', '#c09468', '#dcb888', '#f0d8ac'],
  stone: ['#5c3c42', '#84584e', '#a8765e', '#c69474', '#deb494', '#f2d6b8'],
  water: ['#1c5468', '#237084', '#2f8e98', '#4cacaa', '#7accc0', '#b4e6da', '#f0fcf6'],
  far: ['#7a6a9c', '#9a84ac', '#bc9cb4', '#dcb8b8', '#f0d4c0', '#fcecd8'],
  bone: ['#8c7264', '#c4ac90', '#ead9ba', '#fbf3de'],
  ink: '#2c1a28',
};
const R = ZN.red; const CR = ZN.cream; const SL = ZN.slick; const G = ZN.grass; const SD = ZN.sand; const RD = ZN.road;
const LF = ZN.leaf; const PN = ZN.pine; const BK = ZN.bark; const WD = ZN.wood; const ST = ZN.stone; const WA = ZN.water; const FR = ZN.far; const BN = ZN.bone; const INK = ZN.ink;

const EDGE = {
  wood: [WD[1], WD[0]], stone: [ST[1], ST[0]], roof: ['#24443c', '#1a3032'], leaf: [LF[1], LF[0]], pine: [PN[1], PN[0]], bark: [BK[1], BK[0]],
  rock: [R[2], R[1]], cream: [CR[0], R[1]], slick: [SL[0], R[1]], bone: [BN[1], BN[0]], cloth: ['#8a5a3a', '#6a4236'], steel: ['#55505e', '#38343f'], raft: ['#1c3c78', '#142a58'],
  glass: [WD[1], WD[0]], dark: [INK, INK], red: ['#7a2430', '#541a28'], gold: ['#8a5a1e', '#6a4018'], white: ['#8a8494', '#66606e'], cactus: ['#2a5a42', '#1c4236'], sage: ['#5a6e58', '#46584a'],
};
const GROUNDED = new Set(['wood', 'stone', 'bark', 'rock', 'cream', 'slick', 'bone', 'cloth', 'steel', 'raft', 'red', 'white', 'cactus', 'sage', 'gold']);
function zsel(tag, side) {
  const base = (tag || '').split(':')[0];
  const e = EDGE[base] || [INK, INK];
  if (side === 'bottom') return GROUNDED.has(base) ? INK : e[1];
  return side === 'right' ? e[1] : e[0];
}
/** A sprite drawn into a buffer, outlined selectively in Zion's colors, put on the village. */
export const zspr = (px, X, Y, w, h, draw, o = {}) => spr0(px, X, Y, w, h, draw, { outline: zsel, ...o });
const spr = zspr;
const NIGHT = '#3a1a38';

// ---------- the valley floor ----------

function groundF(px, L, seed) {
  const { W, H } = L; const zones = L.zones || [];
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const b = bayer(x, y); const f = h2(x, y, seed + 2);
    const n = vnoise(x, y, 50, seed) * 0.55 + vnoise(x, y, 19, seed + 1) * 0.3 + vnoise(x, y, 7, seed + 4) * 0.15;
    let k = 3;
    if (n < 0.42) k = n > 0.39 && b < (n - 0.39) / 0.03 ? 3 : 2;
    else if (n > 0.6) k = n < 0.63 && b > (n - 0.6) / 0.03 ? 3 : 4;
    const e = Math.min(x, W - 1 - x, H - 1 - y);
    if (e < 26 && b < ((26 - e) / 26) * 0.8) k = Math.max(1, k - 1);
    let c = G[k];
    // short strokes of grass
    if (f < 0.035) c = G[Math.max(0, k - 1)]; else if (f > 0.975) c = G[Math.min(5, k + 1)];
    // the red earth shows through in patches
    const s = vnoise(x, y, 44, seed + 6) * 0.65 + vnoise(x, y, 12, seed + 7) * 0.35;
    if (s > 0.63 && (s > 0.67 || b < (s - 0.63) / 0.04)) c = s > 0.74 && f > 0.5 ? SD[3] : f > 0.94 ? SD[1] : SD[2];
    for (const z of zones) {
      const q = 1 - (((x + 0.5 - z.x) / z.rx) ** 2 + ((y + 0.5 - z.y) / z.ry) ** 2) + (vnoise(x, y, 13, seed + 8) - 0.5) * 0.5;
      if (q < 0 || (q < 0.1 && b > q * 9)) continue;
      c = z.kind === 'slick' ? slickAt(x, y, q, seed) : (h2(x >> 1, y, seed + 9) < 0.2 ? SD[2] : f > 0.95 ? SD[4] : SD[3]);
    }
    px(x, y, c);
  }
}

/** Slickrock: old dunes turned to stone, their layers sweeping across it in long curves. */
function slickAt(x, y, q, seed) {
  const b = bayer(x, y);
  // each set of layers leans its own way (cross-bedding)
  const set = Math.floor((y + 9 * vnoise(x, y, 40, seed + 40)) / 19);
  const slope = (h2(set, 3, seed) - 0.5) * 1.3;
  const v = y + slope * x + 7 * vnoise(x, y, 30, seed + 41 + set);
  const fr = ((v % 6) + 6) % 6;
  const tone = vnoise(x, y, 26, seed + 42);
  let k = tone < 0.4 ? 2 : tone > 0.64 ? 4 : 3;
  if (Math.abs(tone - 0.4) < 0.03 && b < 0.5) k = 3;
  if (fr < 1) k -= 1; else if (fr >= 2 && fr < 3.2) k = Math.min(5, k + (b < 0.6 ? 1 : 0));
  if (q < 0.12) k = Math.max(1, k - 1);
  let c = SL[clamp(k, 0, 5)];
  if (h2(x, y, seed + 43) > 0.994) c = SL[1];
  return c;
}

/** A low dome of slickrock, its layers wrapping round it. */
function domeF(px, [cx, cy, rx, ry], seed) {
  for (let y = Math.floor(cy - ry); y <= cy + ry + 3; y += 1) for (let x = Math.floor(cx - rx - 2); x <= cx + rx + 4; x += 1) {
    const u = (x + 0.5 - cx) / rx; const v = (y + 0.5 - cy) / ry; const wob = (vnoise(x, y, 9, seed) - 0.5) * 0.16; const q = u * u + v * v + wob; const b = bayer(x, y);
    if (q > 1) { if (v > 0.1 && ((u - 0.05) ** 2 + (v - 0.14) ** 2) + wob < 1) px(x, y, 'rgba(100,40,52,0.38)'); continue; }
    // height by a slanting light from the north-west; bands of layers at even heights
    const l = -u * 0.55 - v * 0.95; const z = Math.sqrt(Math.max(0, 1 - q)); const band = (((z * ry * 0.85 + vnoise(x, y, 14, seed + 1) * 2.5) % 4) + 4) % 4;
    let k = l > 0.55 ? 5 : l > 0.05 + (b - 0.5) * 0.2 ? 4 : l > -0.45 + (b - 0.5) * 0.2 ? 3 : l > -0.8 ? 2 : 1;
    if (band < 1) k -= 1;
    px(x, y, SL[clamp(k, 0, 5)]);
  }
}

const TUFT = {
  grass1: ['l...l', '.l.d.', '.dld.'], grass2: ['.l.', 'ldl', '.d.'],
  tall: ['y..y', '.yy.', '.dy.', '.dd.'],
  flower: ['.f.', 'fcf', '.g.'], bell: ['f.f', '.g.', 'gg.'],
  stone: ['.hh.', 'hmmd', '.dd.'], stone2: ['hm', 'dd'],
};
function plantsF(px, L, seed, free) {
  const rnd = rng(seed); const n = Math.round((L.W * L.H) / 52);
  const put = (rows, x, y, pal) => rows.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) { const c = pal[r[i]]; if (c) px(x + i, y + j, c); } });
  for (let i = 0; i < n; i += 1) {
    const x = Math.floor(rnd() * L.W); const y = Math.floor(rnd() * L.H); const k = rnd(); const v = rnd();
    const dn = vnoise(x, y, 48, seed + 20);
    if (rnd() > (dn > 0.55 ? 0.9 : dn > 0.42 ? 0.4 : 0.12) || !free(x, y, 3)) continue;
    if (k < 0.5) put(v < 0.6 ? TUFT.grass1 : TUFT.grass2, x, y, { l: G[5], d: G[1] });
    else if (k < 0.66) put(TUFT.tall, x, y, { y: '#e8d88a', d: '#a89a4e' });
    else if (k < 0.88) { // penstemon, columbine, paintbrush, evening primrose
      const [f, c] = v < 0.3 ? ['#e8503a', '#ffb070'] : v < 0.55 ? ['#b46ae0', '#f0d0ff'] : v < 0.8 ? ['#fff4e0', '#f8d040'] : ['#f8c83a', '#c8781e'];
      put(v < 0.55 ? TUFT.bell : TUFT.flower, x, y, { f, c, g: G[1] });
    } else put(v < 0.5 ? TUFT.stone : TUFT.stone2, x, y, { h: SL[4], m: SL[2], d: SL[0] });
  }
}

/** The red park road: smooth, warm, with a pale edge and a few fallen leaves. */
function pathsF(px, L, seed, skip) {
  const Fd = pathField(L.paths, 11);
  for (let y = 0; y < L.H; y += 1) for (let x = 0; x < L.W; x += 1) {
    const f = Fd(x, y);
    if (f.d > 10 || skip(x, y)) continue;
    const b = bayer(x, y); const edge = 5.8 + (vnoise(x, y, 8, seed) - 0.5) * 1.6;
    if (f.d > edge) { if (f.d < edge + 2.6 && b < (edge + 2.6 - f.d) / 2.6) px(x, y, f.d < edge + 1 ? SD[2] : SD[3]); continue; }
    const pe = h2(x >> 1, y >> 1, seed + 1);
    let c = pe < 0.12 ? RD[3] : pe > 0.9 ? RD[5] : RD[4];
    if (f.d > edge - 1.2) c = f.nx * 0.6 + f.ny > 0 ? RD[2] : RD[5];
    if (h2(x, y, seed + 2) < 0.014) c = RD[2];
    px(x, y, c);
  }
}
function plazaF(px, cx, cy, r, seed) {
  for (let y = cy - r - 3; y <= cy + r + 3; y += 1) for (let x = cx - r - 3; x <= cx + r + 3; x += 1) {
    const d = Math.hypot(x + 0.5 - cx, (y + 0.5 - cy) * 1.14);
    if (d > r + 1.5) continue;
    // sandstone flags laid in rings
    const ring = Math.floor(d / 5); const a = Math.atan2(y - cy, x - cx) / (Math.PI * 2) + 0.5;
    const cells = Math.max(1, ring * 6); const u = a * cells + (ring % 2) * 0.5; const id = h2(Math.floor(u) % cells, ring, seed);
    let c = id < 0.3 ? SL[3] : id < 0.7 ? SL[4] : SL[2];
    const w = (u - Math.floor(u)) * ((Math.PI * 2 * Math.max(d, 1)) / cells);
    if (d % 5 < 1 || (ring > 0 && w < 1)) c = SL[1];
    if (d > r) c = SL[0];
    px(x, y, c);
  }
}

// ---------- the sky and the towers along the top ----------

const FAR_EDGE = 46;
const ridge = (x, sc, s) => 1 - Math.abs(2 * vnoise(x, 0, sc, s) - 1);
/** The crest of the far towers: flat-topped temples and steps between them. */
const crestF = (seed) => (x) => {
  const n = vnoise(x, 2, 46, seed); const n2 = vnoise(x, 5, 17, seed + 1);
  const step = n > 0.62 ? 8 : n > 0.5 ? 14 : n > 0.36 ? 21 : 28; // the temples' tops, the saddles between
  return step + n2 * 5 + ridge(x, 6, seed + 2) * 1.6;
};
/** What stands behind the village at (x, y): 1 the sky, 2 the far towers, 0 the village itself. */
export function skyOfZion(L) {
  const crest = Float32Array.from({ length: L.W }, (_, x) => crestF((L.seed || 1919) + 90)(x));
  return (x, y) => (y < crest[x] ? 1 : y < FAR_EDGE ? 2 : 0);
}
function cloudsF(px, list, pal, below = () => Infinity) {
  for (const [cx, cy, w] of list) for (let x = -w / 2; x < w / 2; x += 1) {
    const u = (x + w / 2) / w;
    const hgt = Math.max(0, Math.round((w / 6) * Math.max(Math.sin(u * Math.PI) * 0.7, 0.95 * Math.exp(-(((u - 0.4) / 0.17) ** 2)), 0.65 * Math.exp(-(((u - 0.72) / 0.12) ** 2))) - 0.2));
    for (let k = 0; k < hgt; k += 1) if (cy - k < below(cx + x) - 1) px(cx + x, cy - k, k === 0 ? pal[0] : k === 1 && hgt > 3 ? pal[1] : pal[2]);
  }
}
const CLOUDS_HI = [[84, -24, 40], [226, -52, 50], [360, -30, 34], [20, -66, 28], [300, -82, 36], [430, -72, 26]];
const CLOUDS_LOW = [[70, 6, 20], [250, 5, 26]];
const NIGHTZ = ['#0c0c30', '#14143e', '#1c1c4e', '#2a2862', '#3e3474'];
const CLOUD_NIGHT = ['#262456', '#302e66', '#403c7c'];
/** The night's sky here (Zion is a dark-sky park): { data, up, rows } as nightSkyOfWest's. */
export function nightSkyOfZion(L, up) {
  const seed = (L.seed || 1919) + 90; const rows = 40;
  const buf = pixelBuffer(L.W, up + rows);
  const px = (x, y, c, w, h) => buf.px(x, Math.round(y) + up, c, w, h);
  const crest = crestF(seed);
  nightSkyB(px, { W: L.W, top: -up, horizon: crest, ramp: NIGHTZ, seed: seed + 50, moon: { x: 268, y: -20, r: 6 }, depth: 92 });
  cloudsF(px, CLOUDS_HI.slice(3), CLOUD_NIGHT);
  return { data: buf.data, up, rows };
}
function farF(px, L, seed, up) {
  const { W } = L; const crest = crestF(seed);
  const SKY = ['#5aa4dc', '#74b8e6', '#94ccee', '#b6def4', '#d4ecf6'];
  const HI = ['#5aa4dc', '#4e98d4', '#438bcb', '#397ebf', '#3072b4'];
  for (let y = -up; y < FAR_EDGE; y += 1) for (let x = 0; x < W; x += 1) {
    const b = bayer(x, y);
    px(x, y, y < 0 ? HI[clamp(Math.floor((-y / Math.max(1, up)) * 4.3 + (b - 0.5) * 0.9), 0, 4)] : SKY[clamp(Math.floor((y / 32) * 5 + (b - 0.5) * 0.9), 0, 4)]);
  }
  cloudsF(px, CLOUDS_HI, ['#cfe2f2', '#ecf5fb', '#ffffff']);
  cloudsF(px, CLOUDS_LOW, ['#dcecf6', '#ffffff', '#ffffff'], crest);
  for (let x = 0; x < W; x += 1) {
    const T = crest(x); const lit = crest(x + 2) - crest(x - 2);
    const flute = vnoise(x, 1, 5, seed + 5) * 0.6 + vnoise(x, 2, 2, seed + 6) * 0.4;
    for (let y = Math.ceil(T); y < FAR_EDGE + 10; y += 1) {
      const b = bayer(x, y); const d = y - T;
      const bench = 34 + 4 * vnoise(x, 9, 22, seed + 7); // the wooded bench at the towers' feet
      if (y >= FAR_EDGE) { if (b < 1 - (y - FAR_EDGE) / 10) px(x, y, vnoise(x, y, 6, seed + 9) < 0.5 ? G[1] : G[2]); continue; }
      let c;
      if (y > bench) {
        c = vnoise(x, y * 1.5, 4, seed + 8) < 0.42 ? '#5e7a5c' : '#7c9464';
        if (y > FAR_EDGE - 5) c = b < 0.5 ? G[1] : G[2];
        if (y < bench + 1) c = '#a88e84';
      } else {
        // cream above, rose below, washed with air
        const t = clamp((y - T) / (bench - T), 0, 1);
        c = t < 0.35 + (b - 0.5) * 0.14 ? FR[4] : t < 0.62 + (b - 0.5) * 0.14 ? FR[3] : FR[2];
        if (flute < 0.36) c = t < 0.4 ? FR[3] : FR[1]; else if (flute > 0.66) c = t < 0.6 ? FR[5] : FR[3];
        if (lit > 3) c = FR[1]; // a wall turned away from the sun
        if (d < 1) c = FR[5];
      }
      px(x, y, c);
    }
  }
}

// ---------- the great walls ----------

/**
 * A sandstone wall or temple between x0 and x1, its foot on `base`. rim: about where its face
 * begins; crown: how deep its rounded slickrock top reaches back over the rim; amp: how jagged the
 * rim is; cream: the share of the face that is pale; drop: how far its shoulders fall at the sides
 * ([west, east], 0 where it runs off the map); check: the crossed grooves of Checkerboard Mesa;
 * slot: { x, w } a slot canyon cut right through it; alcoves: [{ x, y, rx, ry }] arched hollows.
 */
export function wallShape(m, seed) {
  const { x0, x1, rim, base } = m; const amp = m.amp ?? 12; const drop = m.drop || [18, 18]; const wd = x1 - x0;
  const yR = (x) => {
    const u = (x - x0) / wd;
    const n = vnoise(x, 1, 26, seed + 1); const st = n > 0.58 ? 0 : n > 0.4 ? 0.45 : 1; // steps, like the temples
    return Math.round(rim + amp * (st * 0.7 + vnoise(x, 2, 7, seed + 2) * 0.3) + drop[0] * Math.max(0, 1 - u * 4) ** 1.7 + drop[1] * Math.max(0, 1 - (1 - u) * 4) ** 1.7);
  };
  const crown = (x) => { const u = clamp((x - x0) / wd, 0, 1); return (m.crown ?? 12) * Math.sin(Math.PI * clamp(u * 0.84 + 0.08, 0, 1)) ** 0.6 * (0.7 + 0.5 * vnoise(x, 3, 15, seed + 3)); };
  return { yR, yT: (x) => yR(x) - crown(x), xl: (y) => x0 + 4 * vnoise(1, y, 12, seed + 4) - (y - rim) * 0.05, xr: (y) => x1 - 4 * vnoise(2, y, 12, seed + 5) + (y - rim) * 0.05, yB: (x) => base + 2 * vnoise(x, 4, 8, seed + 6) };
}
export function wallF(px, m, seed) {
  const S = wallShape(m, seed); const { x0, x1, rim, base } = m;
  const flute = (x) => vnoise(x, 0, 15, seed + 10) * 0.6 + vnoise(x, 0, 5, seed + 11) * 0.4;
  const cream = m.cream ?? 0.42;
  const talus = (x) => 7 + 13 * vnoise(x, 0, 24, seed + 20) + 3 * vnoise(x, 0, 6, seed + 21);
  for (let x = Math.floor(x0 - 8); x <= x1 + 18; x += 1) {
    const r = S.yR(x); const t0 = S.yT(x); const bb = S.yB(x); const Hf = bb - r;
    const f0 = flute(x); const df = flute(x + 1) - flute(x - 1);
    const streak = vnoise(x, 7, 3.2, seed + 12); const sTop = vnoise(x, 8, 9, seed + 13) * 0.5; const sLen = 0.25 + vnoise(x, 9, 6, seed + 14) * 0.6;
    for (let y = Math.floor(Math.min(t0, rim - 24)); y <= base + 9; y += 1) {
      const l = S.xl(y); const rr = S.xr(y); const b = bayer(x, y);
      if (x > rr && x1 < 446 && y > r + 14 + (x - rr) && y < bb + 3) { // its shadow on the grass
        const a = (x - rr) / 13; if (a < 1 && (a < 0.6 || b < (1 - a) / 0.4)) px(x, y, 'rgba(44,26,60,0.26)');
        continue;
      }
      if (x < l || x > rr || y < t0) continue;
      if (y > bb) { if (y < bb + 2) px(x, y, 'rgba(44,26,60,0.28)'); else if (h2(x >> 1, y >> 1, seed + 15) > 0.93 && b < 0.7) px(x, y, SL[h2(x >> 1, y >> 1, seed + 15) > 0.965 ? 4 : 1]); continue; }
      let c;
      if (y < r) {
        // the slickrock crown seen from above, pale, with sweeping layers
        const v = y * 1.6 + 5 * vnoise(x, y, 18, seed + 16) + x * 0.12; const fr = ((v % 5) + 5) % 5;
        c = fr < 1 ? CR[2] : fr < 2.4 ? CR[4] : CR[3];
        if (y > r - 1.5) c = CR[5]; if (y < t0 + 1) c = CR[1];
      } else {
        const d = y - r; const t = d / Math.max(1, Hf);
        const wob = (vnoise(x, y, 11, seed + 17) - 0.5) * 0.12 + (b - 0.5) * 0.05;
        const q = t + wob;
        // cream, then peach, then red, deepest at the foot
        const ramp = q < cream * 0.55 ? 0 : q < cream ? 1 : q < cream + 0.16 ? 2 : q < cream + 0.4 ? 3 : 4;
        const base0 = [CR[4], CR[3], R[6], R[5], R[4]][ramp]; const dark0 = [CR[2], CR[1], R[4], R[3], R[2]][ramp]; const lite0 = [CR[5], CR[4], R[7], R[6], R[5]][ramp];
        c = base0;
        if (df > 0.035) c = lite0; else if (df < -0.035) c = dark0; // buttresses: lit from the west
        if (f0 < 0.27) c = mix(dark0, R[1], 0.35); // a deep joint
        // the layers show faintly
        const lay = (y + 3 * vnoise(x, y, 20, seed + 18)) % 13;
        if (lay < 1 && f0 > 0.3) c = mix(c, R[2], 0.18);
        if (m.check) {
          // the checkerboard: layers lean one way, the cracks cross them
          const a = y - x * 0.18 + 2 * vnoise(x, y, 12, seed + 19); const e = x + y * 0.1 + 2 * vnoise(y, x, 10, seed + 22);
          if (((a % 5) + 5) % 5 < 1) c = mix(c, R[3], 0.42); else if (((e % 7) + 7) % 7 < 1) c = mix(c, R[3], 0.34); else if (((a % 5) + 5) % 5 < 2) c = mix(c, '#ffffff', 0.25);
        } else if (streak > 0.6 && t > sTop && t < sTop + sLen && b < (1 - (t - sTop) / sLen) * 1.6) c = mix(c, '#54283a', streak > 0.72 ? 0.46 : 0.26); // desert varnish
        if (d < 1) c = CR[5]; else if (d < 2) c = mix(c, R[2], 0.3); // the lip and the shade under it
        const tl = talus(x);
        if (y > bb - tl && !m.check) { // rubble and brush at the foot
          const n = vnoise(x, y * 1.4, 5, seed + 23);
          c = n < 0.36 ? R[3] : n > 0.66 ? SL[3] : SL[2];
          if (y < bb - tl + 1.5) c = R[2];
          if (vnoise(x, y, 7, seed + 24) > 0.6) c = b < 0.35 ? LF[1] : b < 0.7 ? G[2] : G[4];
        }
      }
      const u = (x - l) / Math.max(1, rr - l);
      if (x1 < 446 && rr - x < 12 && b < 1.2 - (rr - x) / 12) c = mix(c, NIGHT, 0.3); else if (x0 > 2 && u < 0.03) c = mix(c, '#fff0d0', 0.3);
      px(x, y, c);
    }
  }
  for (const a of m.alcoves || []) alcoveF(px, a, seed + 30);
  if (m.slot) slotF(px, m, S, seed + 40);
  // pines and brush along the crown
  const rnd = rng(seed + 50); const n = m.trees ?? Math.round((x1 - x0) / 9);
  for (let i = 0; i < n; i += 1) {
    const x = Math.round(x0 + 7 + rnd() * (x1 - x0 - 14)); const v = rnd();
    if (x < 3 || x > 444 || (m.slot && Math.abs(x - m.slot.x) < m.slot.w)) continue;
    const y = Math.round(S.yR(x) - 1 - rnd() * 5);
    if (y < S.yT(x)) continue;
    const s = v < 0.5 ? ['.a.', '.a.', 'abb', 'abb', '.k.'] : v < 0.8 ? ['..a..', '.aab.', '.abb.', 'aabbb', '.abb.', '..k..'] : ['.ab', 'abb'];
    s.forEach((row, j) => { for (let q = 0; q < row.length; q += 1) { const c = { a: PN[3], b: PN[1], k: BK[1] }[row[q]]; if (c) px(x + q - 1, y + j - s.length + 1, c); } });
  }
}

/** A blind arch: a smooth hollow under a clean curve, deep in shade, with ferns and moss where water seeps. */
function alcoveF(px, a, seed) {
  const { x: cx, y: cy, rx, ry } = a; // (cx, cy) the middle of its floor
  for (let y = cy - ry - 2; y <= cy; y += 1) for (let x = cx - rx - 2; x <= cx + rx + 2; x += 1) {
    const q = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2;
    if (q > 1.16) continue;
    if (q > 1) { px(x, y, x < cx ? R[4] : CR[3]); continue; } // the arch's edge
    const b = bayer(x, y); const v = (cy - y) / ry; const w = q + (b - 0.5) * 0.1 - (x - cx) / rx * 0.14;
    let c = w > 0.84 ? R[1] : w > 0.62 ? R[2] : v > 0.4 ? mix(R[2], R[3], 0.5) : R[3];
    if (vnoise(x, 0, 3, seed) > 0.62 && v > 0.15) c = mix(c, R[0], 0.3);
    if (a.wet) {
      if (v < 0.42 && vnoise(x, y, 5, seed + 1) > 0.4 + v * 0.4) c = b < 0.3 ? LF[1] : b < 0.7 ? LF[2] : LF[4];
      if (v < 0.36 && h2(x, y, seed + 2) > 0.965) c = h2(y, x, seed) < 0.5 ? '#f0503a' : '#f8d84a';
    }
    px(x, y, c);
  }
}

/** The Narrows: a slot canyon, dark and deep, its fluted walls catching the light high up, the river filling its floor. */
function slotF(px, m, S, seed) {
  const { x: sx, w } = m.slot; const Y0 = Math.round(S.yT(sx)) - 1;
  for (let y = Y0; y <= m.base + 3; y += 1) {
    const t = clamp((y - Y0) / (m.base - Y0), 0, 1);
    const mid = sx + 4 * Math.sin(y / 13 + 1) * (1 - t); const hw = w / 2 * (0.3 + 0.7 * t ** 1.3) + 1.5 * vnoise(0, y, 8, seed);
    for (let x = Math.floor(mid - hw - 3); x <= mid + hw + 3; x += 1) {
      const u = (x + 0.5 - mid) / hw; const b = bayer(x, y); const au = Math.abs(u);
      if (au > 1) { if (Math.abs(x + 0.5 - mid) < hw + 1.5) px(x, y, u < 0 ? R[2] : CR[4]); continue; }
      // the walls bend in and out: long flutes, lit from above on the east side
      const v = Math.sin(x * 0.9 + 5 * vnoise(x, y, 15, seed + 1) + y / 17) * 0.5 + 0.5;
      const lightDown = (1 - t) * 0.9 + (u > 0 ? 0.25 : 0);
      let c = au < 0.34 ? (t < 0.3 ? '#5a3258' : '#2e1c3e') : v * lightDown > 0.5 ? '#d8855a' : v * lightDown > 0.28 ? '#a8544c' : v > 0.4 ? '#6e3448' : '#4a2640';
      if (au > 0.34 && au < 0.5 && b < 0.5) c = '#3a2040';
      if (t > 0.86) c = au < 0.8 ? mix(WA[1], '#1e2a4a', 0.6 - 0.1 * b) : '#4a2640'; // the river's floor, in shade
      if (t > 0.86 && au < 0.8 && h2(x >> 2, y, seed + 9) > 0.88) c = WA[3];
      px(x, y, c);
    }
  }
}

/** The trail up Angels Landing: a ledge cut into the face, and a chain to hold on to near the top. */
function trailF(px, pts, chainFrom) {
  for (let i = 1; i < pts.length; i += 1) {
    const [ax, ay] = pts[i - 1]; const [bx, by] = pts[i]; const n = Math.ceil(Math.hypot(bx - ax, by - ay));
    for (let k = 0; k <= n; k += 1) {
      const x = Math.round(ax + ((bx - ax) * k) / n); const y = Math.round(ay + ((by - ay) * k) / n);
      px(x, y - 1, 'rgba(67,32,46,0.35)'); px(x, y, SL[5]); px(x, y + 1, SL[3]); px(x, y + 2, R[2]); px(x, y + 3, 'rgba(67,32,46,0.4)');
    }
  }
  for (let i = chainFrom; i < pts.length; i += 1) {
    const [ax, ay] = pts[i - 1]; const [bx, by] = pts[i]; const n = Math.ceil(Math.hypot(bx - ax, by - ay));
    for (let k = 0; k <= n; k += 1) {
      const x = Math.round(ax + ((bx - ax) * k) / n); const y = Math.round(ay + ((by - ay) * k) / n);
      if (k % 9 === 0) px(x, y - 6, '#4a4654', 1, 5); else if (k % 2) px(x, y - 5 + (k % 9 > 2 && k % 9 < 7 ? 1 : 0), '#d8d4e0');
    }
  }
}

// ---------- the Virgin River ----------

/** How white the water is at a point along the river (0 calm to 1 the wildest), from the map's rapids: [[x, y, r]]. */
export const rapidAt = (L, x, y) => (L.rapids || []).reduce((m, [rx, ry, r]) => Math.max(m, 1 - Math.hypot(x - rx, y - ry) / r), 0);
function riverF(px, L, depth, seed) {
  const wa = L.water[0]; const Fd = pathField([wa.pts], 30);
  const xs = wa.pts.map((p) => p[0]); const x0 = Math.max(0, Math.floor(Math.min(...xs) - 28)); const x1 = Math.min(L.W, Math.ceil(Math.max(...xs) + 28));
  const narrows = wa.pts[0][1];
  for (let y = narrows - 4; y < L.H; y += 1) for (let x = x0; x < x1; x += 1) {
    const d = depth(wa, x, y);
    if (d < -9) continue;
    const b = bayer(x, y); const f = Fd(x, y); const nz = vnoise(x, y, 9, seed);
    if (d < 0) {
      if (y < narrows + 14) continue; // inside the slot there is no bank
      const reach = 5 + nz * 5;
      if (d < -reach) { if (d < -reach - 2 || b < 0.5) continue; }
      const p = h2(x >> 1, y >> 1, seed + 1);
      px(x, y, d > -1.4 ? SD[0] : p < 0.16 ? '#b8a89c' : p > 0.86 ? SD[5] : d > -3.4 ? SD[2] : SD[3]);
      continue;
    }
    const w = rapidAt(L, x, y);
    let k = d < 1.4 ? 5 : d < 3.4 ? 3 : d < 7 ? 2 : 1;
    if (d >= 3 && d < 9 && b < 0.3) k = Math.max(1, k - (d > 6 ? 1 : 0));
    // the current: dashes that run along it
    const row = Math.round(f.off / 1.6); const u = f.along + h2(row, 4, seed) * 40; const cell = Math.floor(u / 11);
    if (d > 1.5 && ((u % 11) + 11) % 11 < 4.5 && h2(cell, row, seed + 3) > 0.72) k = Math.min(5, k + 2);
    let c = WA[k];
    if (w > 0) {
      // white water: standing waves across the current, foam between the rocks
      const wave = Math.sin(f.along * 0.62 + vnoise(x, y, 7, seed + 6) * 9 + Math.abs(f.off) * 0.18); const brk = vnoise(x, y, 5, seed + 7);
      if (wave > 1.2 - w * 0.95 && brk > 0.34) c = wave > 1.45 - w * 0.9 && brk > 0.5 ? WA[6] : WA[5];
      else if (h2(x, y, seed + 5) < w * 0.09) c = WA[6];
      else if (wave < -0.5 && d > 2) c = WA[1]; else if (d > 2 && wave > 0.2) c = WA[3];
    } else if (d > 4 && h2(x, y, seed + 4) > 0.993) c = WA[6];
    if (y < narrows + 36) c = mix(c, '#1e2a4a', 0.55 * clamp((narrows + 36 - y) / 18, 0, 1)); // still in the shade of the Narrows
    px(x, y, c);
  }
}
/** A wet boulder in the river, foam piled on its upstream side. */
function riverRockF(px, X, Y, r, seed) {
  for (let y = -r; y <= r; y += 1) for (let x = -r - 3; x <= r + 3; x += 1) if (inEll(x, y, 0, 0, r + 2.6, r * 0.8 + 1.4) && h2(X + x, Y + y, seed) < 0.75) px(X + x, Y + y, WA[6]);
  spr(px, X - r, Y - r, r * 2 + 1, r * 2, (b) => {
    for (let y = 0; y < r * 2; y += 1) for (let x = 0; x <= r * 2; x += 1) if (inEll(x, y, r + 0.5, r, r + 0.3, r * 0.86)) b.set(x, y, y > r * 1.35 ? R[2] : x + y < r * 1.5 ? SL[4] : x > r * 1.4 ? R[4] : SL[2], 'rock');
  });
}
/** The timber bridge: planks from bank to bank, log rails, stone piers. */
function bridgeF(px, B, seed) {
  const { x: X, y: Y, w, h } = B;
  for (let y = Y + 6; y < Y + h + 5; y += 1) for (let x = X + w; x < X + w + 5; x += 1) px(x, y, 'rgba(28,30,60,0.28)');
  for (let y = Y; y < Y + h; y += 1) for (let x = X; x < X + w; x += 1) {
    const pl = Math.floor((y - Y) / 4); const v = (y - Y) % 4; const s = h2(pl, 1, seed);
    let c = v === 3 ? WD[1] : v === 0 ? WD[5] : s < 0.3 ? WD[3] : WD[4];
    if (v !== 3 && h2(x >> 2, y, seed + 1) < 0.08) c = WD[3];
    px(x, y, c);
  }
  for (const rx of [X - 1, X + w - 3]) {
    for (let y = Y - 5; y < Y + h - 2; y += 1) { px(rx, y, WD[5]); px(rx + 1, y, WD[4]); px(rx + 2, y, WD[2]); px(rx + 3, y, WD[0]); }
    for (let k = 0; k <= 4; k += 1) { const y = Math.round(Y - 9 + (k * (h + 1)) / 4); spr(px, rx - 1, y, 5, 11, (b) => { b.rect(0, 0, 5, 11, WD[3], 'wood'); b.rect(0, 0, 2, 11, WD[5], 'wood'); b.rect(4, 0, 1, 11, WD[1], 'wood'); b.rect(0, 0, 5, 2, WD[6], 'wood'); }); }
  }
}

// ---------- the green's pond and pitch ----------

/** A beaver pond: clear green water, cattails, a few lily pads. */
function pondF(px, Z, seed) {
  for (let y = Z.y - 6; y < Z.y + Z.h + 6; y += 1) for (let x = Z.x - 8; x < Z.x + Z.w + 8; x += 1) {
    const k = oval(Z, x, y) + (vnoise(x, y, 7, seed) - 0.5) * 0.14; const b = bayer(x, y);
    if (k < -0.34) continue;
    let c = null;
    if (k < -0.12) { if (b < (k + 0.34) * 5) c = SD[2]; } else if (k < 0) c = SD[0];
    else if (k < 0.08) c = y < Z.y + Z.h / 2 ? WA[1] : WA[5]; else c = k > 0.6 ? WA[1] : k > 0.3 ? WA[2] : WA[3];
    if (c && k > 0.15 && h2(x >> 2, y, seed + 3) > 0.92) c = WA[5];
    if (c) px(x, y, c);
  }
  for (const [fx, fy] of [[0.05, 0.35], [0.12, 0.8], [0.9, 0.24], [0.95, 0.66]]) for (let q = 0; q < 3; q += 1) {
    const x = Math.round(Z.x + fx * Z.w) + q * 2 - 2; const y = Math.round(Z.y + fy * Z.h) + (q % 2);
    px(x, y - 7, LF[2], 1, 8); px(x, y - 9 - (q % 2), '#7a4a2a', 1, 3);
  }
  for (const [fx, fy] of [[0.3, 0.72], [0.66, 0.3], [0.72, 0.36]]) { const x = Math.round(Z.x + fx * Z.w); const y = Math.round(Z.y + fy * Z.h); px(x, y, LF[3], 5, 2); px(x + 1, y - 1, LF[4], 3, 1); px(x + 2, y, WA[2]); }
}
function pitchF(px, Z, seed) {
  for (let y = Z.y - 3; y < Z.y + Z.h + 3; y += 1) for (let x = Z.x - 4; x < Z.x + Z.w + 4; x += 1) {
    if (!inRound(x, y, Z.x - 4, Z.y - 3, Z.w + 8, Z.h + 6, 6)) continue;
    const lx = x - Z.x; const ly = y - Z.y;
    let c = Math.floor(lx / 11) % 2 ? '#8cb858' : '#7cab50';
    if (h2(x, y, seed) > 0.94) c = '#a2c86a';
    if (!inRound(x, y, Z.x - 2, Z.y - 1, Z.w + 4, Z.h + 2, 5)) c = bayer(x, y) < 0.5 ? c : G[3];
    const edge = (lx === 0 || lx === Z.w - 1 || ly === 0 || ly === Z.h - 1) && lx >= 0 && ly >= 0 && lx < Z.w && ly < Z.h;
    if (edge || (lx === Math.floor(Z.w / 2) && ly >= 0 && ly < Z.h) || Math.abs(Math.hypot(lx - Z.w / 2, (ly - Z.h / 2) * 1.3) - 7) < 0.6) c = '#f6f2dc';
    px(x, y, c);
  }
  for (const gx of [Z.x - 2, Z.x + Z.w - 8]) spr(px, gx, Math.round(Z.y + Z.h / 2 - 7), 10, 14, (b) => { b.rect(0, 0, 10, 14, '#dfe6ea', 'white'); for (let y = 2; y < 13; y += 2) for (let x = 1 + ((y / 2) % 2); x < 9; x += 2) b.set(x, y, '#a8b4c0', 'white'); b.rect(0, 0, 10, 2, '#ffffff', 'white'); });
}

// ---------- plants ----------

/** A cottonwood: a broad crown in heaps of bright leaves on a pale furrowed trunk. 30 x 38, its foot at row 36. */
export function cottonF(px, X, Y, seed = 0, pal = LF) {
  shadow(px, X + 16, Y + 36, 12, 3, 0.22);
  spr(px, X, Y, 30, 38, (b) => {
    for (let y = 20; y < 37; y += 1) { const w = 2.4 + (y > 33 ? (y - 33) * 0.7 : 0) + (y < 25 ? (25 - y) * 0.4 : 0); for (let x = 0; x < 30; x += 1) { const u = x + 0.5 - 15; if (Math.abs(u) < w) b.set(x, y, u < -w * 0.3 ? BK[4] : (x * 2 + y) % 5 === 0 || u > w * 0.5 ? BK[1] : BK[3], 'bark'); } }
    const cl = [[15, 7, 7], [8, 12, 6.8], [22, 11.5, 7], [5.5, 18.5, 5.2], [24.5, 18.5, 5.2], [15, 15.5, 8], [11, 22, 5], [19.5, 22, 5]].map(([x, y, r], i) => [x + (h2(i, seed, 1) - 0.5) * 2, y + (h2(i, seed, 2) - 0.5) * 2, r]);
    for (const [cx, cy, r] of cl.sort((p, q) => p[1] - q[1])) for (let y = Math.floor(cy - r); y <= cy + r; y += 1) for (let x = Math.floor(cx - r); x <= cx + r; x += 1) {
      if (x < 0 || x > 29 || y < 0) continue;
      const q = ((x + 0.5 - cx) / r) ** 2 + ((y + 0.5 - cy) / r) ** 2; if (q > 1) continue;
      const l = (cx - x - 0.5 + (cy - y - 0.5) * 1.3) / r + (h2(x, y, seed + 3) - 0.5) * 0.7;
      b.set(x, y, l > 1.05 ? pal[5] : l > 0.45 ? pal[4] : l > -0.45 ? pal[3] : l > -1 ? pal[2] : pal[1], 'leaf');
    }
  }, { soften: ['leaf'] });
}
/** A ponderosa pine, tall and narrow: 20 x 46, foot at row 44. */
export function ponderF(px, X, Y, seed = 0) {
  shadow(px, X + 11, Y + 44, 8, 2.4, 0.22);
  spr(px, X, Y, 20, 46, (b) => {
    b.rect(8, 30, 4, 15, '#b0684a', 'bark'); b.rect(8, 30, 1, 15, '#d08a60', 'bark'); b.rect(11, 30, 1, 15, '#7a4438', 'bark'); for (let y = 32; y < 45; y += 4) b.rect(9, y, 2, 1, '#7a4438', 'bark');
    for (let y = 0; y < 37; y += 1) { const tier = (y % 8) / 8; const w = 1 + (y / 37) * 7 + tier * 2.6 - (h2(y, seed, 5) < 0.4 ? 1 : 0); for (let x = 0; x < 20; x += 1) { const u = x + 0.5 - 10; if (Math.abs(u) > w) continue; const l = -u / w - tier * 1.1 + (h2(x, y, seed) - 0.5) * 0.8; b.set(x, y, l > 0.5 ? PN[5] : l > 0 ? PN[4] : l > -0.7 ? PN[3] : l > -1.3 ? PN[2] : PN[1], 'pine'); } }
  });
}
/** A juniper: low, twisted, blue-green, with frosty berries. 18 x 17, foot at row 16. */
export function juniperF(px, X, Y, seed = 0) {
  shadow(px, X + 10, Y + 16, 9, 2.2, 0.2);
  spr(px, X, Y, 18, 17, (b) => {
    b.rect(7, 12, 3, 5, BK[2], 'bark'); b.rect(9, 12, 1, 5, BK[0], 'bark'); b.set(6, 13, BK[2], 'bark');
    for (let y = 0; y < 14; y += 1) for (let x = 0; x < 18; x += 1) { const q = Math.min(...[[9, 5, 5.5], [5, 9, 5], [13, 8.5, 5]].map(([cx, cy, r]) => ((x + 0.5 - cx) / r) ** 2 + ((y + 0.5 - cy) / r) ** 2)); if (q > 1 - h2(x, y, seed) * 0.2) continue; const l = (8 - x) / 9 + (5 - y) / 7 + (h2(x, y, seed + 1) - 0.5) * 0.7; b.set(x, y, l > 0.6 ? '#9cbc8a' : l > 0 ? '#6e9a72' : l > -0.7 ? '#4c7a60' : '#325a4e', 'pine'); if (h2(x, y, seed + 2) > 0.95) b.set(x, y, '#b0c4e8', 'pine'); }
  });
}
function yuccaF(px, X, Y) {
  shadow(px, X + 7, Y + 14, 6, 1.6, 0.2);
  spr(px, X, Y, 14, 15, (b) => { b.rect(6, 0, 2, 9, '#a8b870', 'sage'); for (const [x, y] of [[5, 1], [8, 0], [5, 4], [8, 3], [6, 6], [4, 6], [9, 6]]) b.rect(x, y, 2, 2, '#fff8e4', 'white'); for (const [dx, hgt] of [[-6, 5], [-4, 8], [-2, 9], [0, 9], [2, 9], [4, 8], [6, 5]]) for (let k = 0; k < hgt; k += 1) b.set(7 + Math.round((dx * k) / hgt), 14 - k, k > hgt - 3 ? '#c8d8a0' : dx < 0 ? '#86a878' : '#5e8462', 'cactus'); });
}
function pearF(px, X, Y) {
  shadow(px, X + 7, Y + 11, 6, 1.6, 0.2);
  spr(px, X, Y, 15, 12, (b) => { for (const [cx, cy, rx, ry] of [[7.5, 8, 3.6, 3.8], [3.5, 5, 3, 3.4], [11.5, 4.5, 3, 3.6]]) for (let y = 0; y < 12; y += 1) for (let x = 0; x < 15; x += 1) if (inEll(x, y, cx, cy, rx, ry)) b.set(x, y, (x * 2 + y * 3) % 7 === 0 ? '#e8f0c0' : x < cx ? '#7ab074' : '#4e8a5c', 'cactus'); for (const [x, y] of [[3, 1], [11, 0], [13, 2], [8, 4]]) b.rect(x, y, 2, 1, '#f06aa0', 'red'); });
}
function brushF(px, X, Y, r = 6, seed = 0) {
  shadow(px, X + r, Y + r + 1, r + 1, 2, 0.18);
  spr(px, X, Y, r * 2 + 2, r + 3, (b) => { for (let y = 0; y < r + 3; y += 1) for (let x = 0; x < r * 2 + 2; x += 1) { const k = ((x + 0.5 - r - 1) / (r + 0.5)) ** 2 + ((y + 0.5 - (r + 3) * 0.62) / ((r + 3) * 0.6)) ** 2; if (k > 1 || (k > 0.72 && h2(x, y, seed) < 0.5)) continue; const n = h2(x >> 1, y >> 1, seed + 1); b.set(x, y, y < (r + 3) * 0.42 ? (n < 0.4 ? '#e2d880' : '#b4c488') : n < 0.4 ? '#6e8a68' : '#8ca67c', 'sage'); } });
}
export function boulderF(px, X, Y, r = 6, seed = 0) {
  shadow(px, X + r + 1, Y + r * 1.4, r + 1, 2.2, 0.22);
  const h = Math.round(r * 1.5);
  spr(px, X, Y, r * 2 + 2, h + 1, (b) => { for (let y = 0; y <= h; y += 1) for (let x = 0; x < r * 2 + 2; x += 1) { if (!inEll(x, y, r + 1, h * 0.6, r + 0.4 + (h2(seed, y >> 1) - 0.5), h * 0.6)) continue; const v = (y + x * 0.2 + h2(seed, 1) * 4) % 4; let c = y < h * 0.34 ? SL[4] : x < r * 0.7 ? SL[3] : x > r * 1.4 ? R[3] : R[5]; if (v < 1) c = mix(c, R[2], 0.25); b.set(x, y, c, 'rock'); } });
}
/** A goblin: a mushroom of soft red rock with, if you look long enough, a face (its eyes are zionlife.js's). */
export function goblinF(px, X, Y, h = 22, seed = 0) {
  const w = 16; shadow(px, X + 9, Y + h, 8, 2.4, 0.24);
  const capH = Math.round(h * 0.5);
  spr(px, X, Y, w, h + 1, (b) => {
    for (let y = 0; y <= h; y += 1) {
      const u = y / capH; const hw = y < capH ? 7.4 * Math.sin(Math.PI * clamp(0.16 + u * 0.7, 0, 1)) ** 0.7 : 4.2 + (y - capH) / (h - capH) * 2.4 + Math.sin(y * 1.3 + seed) * 0.6;
      for (let x = 0; x < w; x += 1) { const q = x + 0.5 - 8 - (y < capH ? (h2(seed, 3) - 0.5) * 2 : 0); if (Math.abs(q) > hw) continue; let c = q < -hw * 0.4 ? R[6] : q > hw * 0.45 ? R[3] : R[5]; if (y < 2) c = SL[5]; else if (y % 5 === 4) c = mix(c, R[2], 0.35); if (y >= capH && y < capH + 2) c = R[2]; b.set(x, y, c, 'rock'); }
    }
  });
}

// ---------- the park village ----------

const roofRamp = (base) => [mix(base, INK, 0.5), mix(base, INK, 0.28), base, mix(base, '#fff4d4', 0.24), mix(base, '#fff4d4', 0.45)];
/** Rough blocks of sandstone. */
function masonry(b, x0, y0, w, h, seed) {
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const row = Math.floor(y / 5); const u = x + Math.floor(h2(row, 1, seed) * 7); const cell = Math.floor(u / 8); const id = h2(cell, row, seed + 2);
    let c = id < 0.25 ? ST[2] : id < 0.7 ? ST[3] : id < 0.92 ? ST[4] : '#b88a78';
    if (y % 5 === 4 || u % 8 === 7) c = ST[1]; else if (y % 5 === 0) c = mix(c, '#fff0d8', 0.3);
    b.set(x0 + x, y0 + y, c, 'stone');
  }
}
function windowZ(b, x, y, w, h, lit) {
  b.rect(x - 1, y - 1, w + 2, h + 2, WD[2], 'wood');
  for (let yy = 0; yy < h; yy += 1) for (let xx = 0; xx < w; xx += 1) { let c = lit ? (yy < h / 2 ? '#ffe9a0' : '#f6c860') : xx + yy < (w + h) * 0.4 ? '#c0e6f2' : '#5e90ac'; if (xx === Math.floor(w / 2) || yy === Math.floor(h / 2)) c = WD[4]; b.set(x + xx, y + yy, c, 'glass'); }
  b.rect(x - 2, y + h + 1, w + 4, 1, WD[5], 'wood');
}
/**
 * A park lodge: boulder walls below, dark timbers above, a wide shingled gable in front with log
 * ends poking out, a stone chimney. o: { roof, door, sign: 'bread' or 'note', lit }.
 */
export function lodgeF(px, X, Y, w, h, o = {}) {
  shadow(px, X + w / 2 + 3, Y + h, w / 2 + 3, 5, 0.26);
  const rr = roofRamp(o.roof || '#4a7a5e'); const rh = Math.round(h * 0.5); const seed = o.seed || X * 3 + Y; const mid = Math.floor(w / 2);
  spr(px, X, Y - 8, w, h + 8, (b) => {
    const T = 8;
    // the chimney, river stones
    const chx = o.sign === 'note' ? 9 : w - 20; masonry(b, chx, 0, 10, 18, seed + 5); b.rect(chx - 1, 0, 12, 2, ST[4], 'stone');
    // the walls
    const wy = T + rh - 3; const wh = h - rh + 3;
    for (let y = 0; y < wh; y += 1) for (let x = 4; x < w - 4; x += 1) { const v = y % 5; b.set(x, wy + y, v === 0 ? WD[4] : v === 4 ? WD[1] : v === 3 ? WD[2] : WD[3], 'wood'); }
    masonry(b, 3, T + h - 12, w - 6, 12, seed); b.rect(3, T + h - 13, w - 6, 1, ST[5], 'stone');
    // the roof: long rows of shingles, slanting in at the ends
    for (let y = 0; y < rh; y += 1) {
      const inset = Math.round(9 * (1 - y / (rh - 1)));
      for (let x = inset; x < w - inset; x += 1) {
        const v = y % 4; const off = Math.floor(y / 4) % 2 ? 3 : 0; let c = v === 3 ? rr[0] : v === 0 ? rr[3] : rr[2];
        if ((x + off) % 6 === 0 && v) c = rr[1]; if (h2((x + off) / 6 | 0, y >> 2, seed) < 0.14 && v && v < 3) c = rr[3];
        if (y === 0) c = rr[4]; if (x < inset + 2) c = rr[4]; else if (x > w - inset - 3) c = rr[0]; if (y >= rh - 2) c = mix(c, INK, 0.25);
        b.set(x, T + y, c, 'roof');
      }
    }
    for (let x = 6; x < w - 5; x += 8) b.rect(x, T + rh, 2, 2, WD[5], 'wood'); // log ends under the eave
    // the front gable
    const gw = 17; const gt = T + 5; const gb = T + rh + 2;
    for (let y = gt; y < gb; y += 1) { const hw = Math.min(gw, ((y - gt) / (gb - gt - 2)) * gw + 1); for (let x = Math.round(mid - hw - 2); x < mid + hw + 2; x += 1) { const u = Math.abs(x + 0.5 - mid); const edge = u > hw - 1.6; b.set(x, y, edge ? (x < mid ? rr[4] : rr[1]) : (x - mid + 40) % 4 === 0 ? WD[2] : WD[4], edge ? 'roof' : 'wood'); } }
    for (let y = gb; y < T + h - 12; y += 1) for (let x = mid - gw + 2; x < mid + gw - 2; x += 1) b.set(x, y, (x - mid + 40) % 4 === 0 ? WD[2] : WD[4], 'wood');
    // the sign in the gable
    const sx = mid - 7; const sy = gb - 11;
    if (o.sign) { b.rect(sx - 1, sy - 1, 16, 12, WD[1], 'wood'); b.rect(sx, sy, 14, 10, '#f8ecd0', 'cloth'); }
    if (o.sign === 'note') { b.rect(sx + 3, sy + 6, 3, 2, '#3a2a4a', 'dark'); b.rect(sx + 9, sy + 5, 3, 2, '#3a2a4a', 'dark'); b.rect(sx + 5, sy + 1, 1, 6, '#3a2a4a', 'dark'); b.rect(sx + 11, sy + 1, 1, 5, '#3a2a4a', 'dark'); b.rect(sx + 5, sy + 1, 7, 2, '#3a2a4a', 'dark'); }
    if (o.sign === 'bread') for (let yy = 0; yy < 6; yy += 1) for (let xx = 0; xx < 12; xx += 1) if (inEll(xx, yy, 6, 4, 6, 3.8)) b.set(sx + 1 + xx, sy + 2 + yy, yy < 2 ? '#f0b060' : yy < 4 ? '#d88838' : '#a85a28', 'gold');
    if (!o.sign) { windowZ(b, mid - 4, gb - 9, 8, 7, o.lit); }
    // windows, the door, its step
    const wny = T + h - 24; windowZ(b, 9, wny, 11, 9, o.lit); windowZ(b, w - 20, wny, 11, 9, o.lit);
    const dh = 19; const dy = T + h - dh; b.rect(mid - 7, dy - 1, 14, dh + 1, WD[1], 'wood'); b.rect(mid - 6, dy, 12, dh, o.door || '#7a4a34', 'red'); b.rect(mid - 5, dy + 1, 2, dh - 2, mix(o.door || '#7a4a34', '#ffffff', 0.22), 'red'); b.rect(mid + 3, dy + 1, 2, dh - 2, mix(o.door || '#7a4a34', INK, 0.22), 'red'); b.rect(mid - 3, dy + 3, 6, 5, o.lit ? '#ffe9a0' : '#c0e6f2', 'glass'); b.rect(mid + 3, dy + 11, 1, 2, '#ffd84a', 'gold');
    b.rect(mid - 9, T + h, 18, 3, ST[4], 'stone'); b.rect(mid - 9, T + h + 2, 18, 1, ST[2], 'stone');
  });
  const cx = X + (o.sign === 'note' ? 14 : w - 15);
  if (!smokeAt(cx, Y - 9, { small: true })) for (const [dx, dy, r] of [[0, -5, 2], [3, -10, 2], [1, -15, 1]]) for (let y = -r; y <= r; y += 1) for (let x = -r; x <= r; x += 1) if (x * x + y * y <= r * r + 0.5) px(cx + dx + x, Y - 6 + dy + y, 'rgba(255,255,255,0.75)');
}
/** The shop's stall: a park kiosk with a striped awning, water bottles, hats and maps on the counter. */
function kioskF(px, X, Y) {
  shadow(px, X + 23, Y + 31, 23, 3.4, 0.24);
  spr(px, X, Y, 44, 32, (b) => {
    for (const x of [2, 39]) { b.rect(x, 9, 3, 22, WD[4], 'wood'); b.rect(x + 2, 9, 1, 22, WD[2], 'wood'); }
    b.rect(5, 11, 34, 9, '#5a3a3a', 'wood');
    for (const [x, c] of [[8, '#4a9ad0'], [12, '#e85a4a'], [16, '#4a9ad0'], [24, '#f0c040'], [30, '#6ab05a']]) { b.rect(x, 13, 3, 6, c, 'red'); b.set(x + 1, 12, '#f4f4f4', 'white'); }
    b.rect(0, 20, 44, 3, WD[6], 'wood'); b.rect(0, 22, 44, 1, WD[3], 'wood'); masonry(b, 1, 23, 42, 8, 7);
    for (let y = 0; y < 10; y += 1) for (let x = 0; x < 44; x += 1) { const s = Math.floor(x / 6) % 2; const lip = y > 7; if (y === 9 && x % 6 > 3) continue; b.set(x, y, s ? (lip ? '#d8c8a8' : y < 2 ? '#ffffff' : '#fbf0d8') : lip ? '#2e6a58' : y < 2 ? '#6ab492' : '#418a70', 'cloth'); }
    b.rect(18, 24, 9, 6, '#fbf0d8', 'cloth'); b.rect(20, 25, 5, 1, '#c05a48', 'red'); b.rect(20, 27, 5, 1, '#5a8a6a', 'red');
  });
}

// ---------- things to use ----------

/** A blue river raft, seen a little from above: fat tubes round a floor with two thwarts. 34 x 18. */
export function raftB(b, X = 0, Y = 0) {
  for (let y = 0; y < 17; y += 1) for (let x = 0; x < 34; x += 1) {
    const o = inEll(x, y, 17, 8.2, 17, 8.2); if (!o) continue;
    const inn = inEll(x, y, 17, 7.4, 12.4, 4.4);
    let c;
    if (inn) c = Math.abs(x - 12) < 1.5 || Math.abs(x - 22) < 1.5 ? (y < 7 ? '#ffd95a' : '#e0a832') : y < 5 ? '#24344e' : '#3a4e6e';
    else c = y < 4 ? '#8ac4ff' : y < 8 ? '#4a90ea' : y < 12 ? '#2f70cc' : '#1f529c';
    if (!inn && y > 10 && x % 8 === 3) c = '#ffd95a'; // the grab line
    b.set(X + x, Y + y, c, 'raft');
  }
  b.rect(X + 14, Y + 13, 6, 2, '#ffffff', 'raft');
}
const raftF = (px, X, Y) => { shadow(px, X + 18, Y + 16, 17, 3, 0.25); spr(px, X, Y, 34, 17, (b) => raftB(b)); };
function boardF(px, X, Y, icon) { // a brown park sign on two posts, with a white picture
  shadow(px, X + 11, Y + 21, 9, 1.8, 0.22);
  spr(px, X, Y, 22, 22, (b) => {
    b.rect(3, 10, 2, 12, WD[4], 'wood'); b.rect(17, 10, 2, 12, WD[3], 'wood'); b.rect(0, 0, 22, 14, '#6e4432', 'wood'); b.rect(0, 0, 22, 1, '#96684a', 'wood'); b.rect(0, 13, 22, 1, '#4a2c28', 'wood');
    const P = { raft: ['...h.....h....', '..hhh...hhh...', 'w..h..h..h..w.', '.wwwwwwwwwww..', '..wwwwwwwww...', '.b..bb..bb..b.', 'b.bb..bb..bb..'],
      bike: ['.....ww.......', '......w..ww...', '..ww.wwww.ww..', '.w..ww.ww...w.', '.w..w.ww.w..w.', '..ww......ww..'],
      hike: ['.....ww.......', '.....ww....w..', '....www...w...', '...wwwww.w....', '....ww..w.....', '...ww.w.w.....', '..w....ww.....'],
      echo: ['.w......w...w.', 'www..w...w...w', 'www...w..w...w', 'www...w..w...w', 'www..w...w...w', '.w......w...w.'],
      nofeed: ['....rrrrrr....', '...rr.ww..r...', '..r.rwwww..r..', '..r..rwwww.r..', '..r.wwrww..r..', '...rwwwwr.r...', '....rrrrrr....'],
      dino: ['..........www.', '.........ww.w.', '........www...', '..wwwwwwww....', '.wwwwwwww.....', 'w..ww..ww.....', '...w....w.....'] }[icon] || [];
    P.forEach((row, y) => { for (let x = 0; x < row.length; x += 1) { const c = { w: '#fbf3e0', b: '#8ad0f0', h: '#ffd95a', r: '#f05a48' }[row[x]]; if (c) b.set(4 + x, 3 + y, c, 'cloth'); } });
  });
}
function tentF(px, X, Y, col = '#e8843a') {
  shadow(px, X + 16, Y + 21, 16, 3, 0.24); const rr = roofRamp(col);
  spr(px, X, Y, 32, 22, (b) => { for (let y = 0; y < 22; y += 1) for (let x = 0; x < 32; x += 1) { const hw = 1 + (y / 21) * 14.5; const u = x + 0.5 - 16; if (Math.abs(u) > hw) continue; const door = Math.abs(u) < (y - 6) * 0.42; let c = u < -hw * 0.5 ? rr[3] : u < 0 ? rr[2] : u > hw * 0.6 ? rr[1] : rr[2]; if (door) c = Math.abs(u) > (y - 6) * 0.42 - 1.2 ? rr[4] : '#3a2838'; b.set(x, y, c, 'cloth'); } b.rect(15, -2, 2, 3, WD[4], 'wood'); });
}
function tableF(px, X, Y) {
  shadow(px, X + 17, Y + 15, 17, 3, 0.24);
  spr(px, X, Y, 34, 16, (b) => { b.rect(0, 9, 34, 3, WD[5], 'wood'); b.rect(0, 11, 34, 1, WD[2], 'wood'); for (const x of [6, 25]) { b.rect(x, 7, 3, 8, WD[2], 'wood'); } b.rect(3, 2, 28, 5, '#fbf0d8', 'cloth'); for (let y = 2; y < 7; y += 1) for (let x = 3; x < 31; x += 1) if ((((x - 3) >> 1) + ((y - 2) >> 1)) % 2) b.set(x, y, '#e2584a', 'cloth'); b.rect(3, 6, 28, 1, '#b8463c', 'cloth'); });
  // the lunch
  spr(px, X + 6, Y - 3, 12, 7, (b) => { b.rect(0, 1, 12, 6, '#c88a4a', 'wood'); b.rect(0, 1, 12, 1, '#e8b474', 'wood'); for (let x = 1; x < 12; x += 3) b.rect(x, 2, 1, 5, '#96602e', 'wood'); b.rect(2, 0, 8, 1, '#96602e', 'wood'); });
  spr(px, X + 22, Y - 1, 6, 6, (b) => { for (let y = 0; y < 5; y += 1) for (let x = 0; x < 6; x += 1) if (inEll(x, y, 3, 5, 3, 4.6)) b.set(x, y, y > 3 ? '#e84a58' : y > 2 ? '#f8f0d0' : '#4a9a4a', 'red'); });
}
/** The lemonade stand of southern Utah: the fry sauce hut. */
function campfireF(px, X, Y) {
  for (let a = 0; a < 9; a += 1) { const t = (a / 9) * Math.PI * 2; const x = Math.round(X + 8 + Math.cos(t) * 7); const y = Math.round(Y + 6 + Math.sin(t) * 4); px(x - 1, y - 1, ST[4], 3, 1); px(x - 1, y, ST[2], 3, 2); px(x - 1, y + 2, INK, 3, 1); }
  px(X + 4, Y + 5, WD[1], 9, 2); px(X + 5, Y + 4, WD[3], 7, 1); px(X + 7, Y + 3, '#f0a040', 3, 2); px(X + 8, Y, '#f8d860', 1, 4); px(X + 7, Y + 2, '#f07a30', 1, 2); px(X + 9, Y + 1, '#f07a30', 1, 3);
}
function lampF(px, X, Y) { shadow(px, X + 3, Y + 23, 3, 1.4, 0.2); spr(px, X, Y, 7, 24, (b) => { b.rect(2, 7, 3, 17, WD[3], 'wood'); b.rect(2, 7, 1, 17, WD[5], 'wood'); b.rect(0, 0, 7, 2, '#3a6452', 'roof'); b.rect(1, 2, 5, 5, '#ffe9a0', 'gold'); b.rect(3, 2, 1, 5, '#fffbe0', 'gold'); }); }
function cairnF(px, X, Y) { shadow(px, X + 4, Y + 11, 4, 1.4, 0.2); spr(px, X, Y, 9, 12, (b) => { for (const [x, y, w, c] of [[0, 8, 9, SL[2]], [1, 5, 7, SL[4]], [2, 2, 5, SL[2]], [3, 0, 3, SL[4]]]) { b.rect(x, y, w, 3, c, 'rock'); b.rect(x, y + 2, w, 1, SL[0], 'rock'); } }); }
function bikerackF(px, X, Y) {
  shadow(px, X + 15, Y + 15, 15, 2, 0.2);
  spr(px, X, Y, 30, 16, (b) => { const wheel = (cx, cy) => { for (let a = 0; a < 24; a += 1) { const t = (a / 24) * Math.PI * 2; b.set(Math.round(cx + Math.cos(t) * 4), Math.round(cy + Math.sin(t) * 4), '#3a3644', 'steel'); } b.set(cx, cy, '#c8c4d0', 'steel'); };
    for (const [ox, c] of [[0, '#e85a4a'], [11, '#4a9ad0']]) { wheel(ox + 5, 11); wheel(ox + 14, 11); for (let k = 0; k < 6; k += 1) { b.set(ox + 5 + k, 11 - k, c, 'red'); b.set(ox + 9 + Math.round(k * 0.8), 11 - k, c, 'red'); b.set(ox + 7 + k, 6, c, 'red'); } b.rect(ox + 7, 4, 3, 1, '#3a3644', 'steel'); b.rect(ox + 13, 3, 3, 1, '#3a3644', 'steel'); b.rect(ox + 13, 3, 1, 4, '#8a8694', 'steel'); } });
}
/** The dirt jump of the bike trail. */
function kickerF(px, X, Y) {
  shadow(px, X + 10, Y + 12, 11, 2, 0.22);
  spr(px, X, Y, 20, 13, (b) => { for (let x = 0; x < 20; x += 1) { const top = Math.round(12 - 11 * (x / 19) ** 1.6); for (let y = top; y < 13; y += 1) b.set(x, y, y < top + 2 ? SL[5] : x > 16 ? R[3] : y % 4 === 3 ? R[4] : SL[2], 'rock'); } });
}

// ---------- bones in the stone ----------

const BONES = {
  skull: ['....wwwww...', '..wwwwwwwww.', '.wwkwwwwkwwww', '.wwwwwwwwwwww', 'wwwwwwwwwwww.', 'w.w.w.w.wwd..', '..........d..'],
  ribs: ['w..w..w..w..', '.w..w..w..w.', '.wd.wd.wd.wd', '.wd.wd.wd.wd', 'wd.wd.wd.wd.', 'wwwwwwwwwwww'],
  leg: ['ww........ww', 'wwww.wwwwwww', '.wwwwwwwwwww', 'wwwddddddww.', 'ww........ww'],
  tail: ['w...........', 'wwd.........', '.wwwd..w....', '...wwwwwwd..', '......wwwwww', '.........ddw'],
  claw: ['....www..', '..wwwwd..', '.wwwd....', 'wwd...ww.', 'wd...wwd.', 'w...ww...', '....w....'],
  track: ['..k...k...k', '..k...k..kk', '..kk..k.kk.', '...kk.kkk..', '....kkkk...', '....kkk....', '.....k.....'],
};
function boneF(px, p, o = 0) {
  // a footprint is one of three: it walked this way
  if (p.part === 'track' && !o) { boneF(px, { ...p, x: p.x - 15, y: p.y + 7 }, 1); boneF(px, { ...p, x: p.x - 30, y: p.y + 1 }, 1); }
  const rows = BONES[p.part]; rows.forEach((r, y) => { for (let x = 0; x < r.length; x += 1) { const ch = r[x]; if (ch === '.') continue; if (p.part === 'track') { px(p.x + x, p.y + y, R[2]); px(p.x + x, p.y + y + 1, SL[5]); } else { px(p.x + x, p.y + y + 1, 'rgba(67,32,46,0.5)'); } } }); if (p.part !== 'track') rows.forEach((r, y) => { for (let x = 0; x < r.length; x += 1) { const c = { w: y === 0 || rows[y - 1][x] === '.' || !rows[y - 1][x] ? BN[3] : BN[2], d: BN[1], k: R[1] }[r[x]]; if (c) px(p.x + x, p.y + y, c); } }); }

// ---------- the painter ----------

/** What each of Zion's things is: how big, what it stands on (villageprops.js PROPS lists them). */
export const ZION_PROPS = {
  cottonwood: { w: 30, h: 38, foot: [9, 26, 12, 11], base: 36 }, ponderosa: { w: 20, h: 46, foot: [5, 38, 10, 7], base: 44 }, juniper: { w: 18, h: 17, foot: [3, 8, 12, 8], base: 16 },
  yucca: { w: 14, h: 15, foot: [3, 9, 8, 5], base: 14 }, pear: { w: 15, h: 12, foot: [2, 6, 11, 5], base: 11 }, brush: { w: 14, h: 9, foot: null, base: 8 }, sandrock: { w: 14, h: 10, foot: [1, 3, 12, 6], base: 9 },
  goblin: { w: 16, h: 22, foot: [1, 14, 14, 8], base: 22 }, raft: { w: 34, h: 17, foot: [2, 4, 30, 12], base: 16 }, parksign: { w: 22, h: 22, foot: [2, 16, 18, 5], base: 21 }, tent: { w: 32, h: 22, foot: [2, 8, 28, 13], base: 21 },
  picnic: { w: 34, h: 16, foot: [0, 4, 34, 11], base: 15 }, campfire: { w: 16, h: 12, foot: [0, 2, 16, 8], base: 10, flat: true }, parklamp: { w: 7, h: 24, foot: [1, 19, 5, 4], base: 23 }, cairn: { w: 9, h: 12, foot: [0, 7, 9, 4], base: 11 },
  bikerack: { w: 30, h: 16, foot: [0, 8, 30, 7], base: 15 }, kicker: { w: 20, h: 13, foot: null, base: 12 },
};

/**
 * Paints Zion Canyon. opts: { homeRoof: the kid's color, areas: the green's pond and pitch, above:
 * rows of land beyond the top edge }. lib: { waterDepth, PROPS } from villageprops.js.
 */
export function paintZion(canvas, L, opts = {}, lib = {}) {
  const up = opts.above || 0;
  canvas.width = L.W; canvas.height = L.H + up;
  const ctx = canvas.getContext('2d'); const out = landBuffer(L.W, L.H, up); const { px } = out;
  const seed = L.seed || 1919; const { W, H } = L; const PROPS = lib.PROPS || {}; const areas = opts.areas || [];
  const walls = L.mesas || [];
  const inWall = (x, y, pad) => walls.some((m) => x > m.x0 - pad && x < m.x1 + pad && y > m.top - pad && y < m.base + pad);
  const inArea = (x, y, pad) => areas.some((a) => x > a.x - pad && x < a.x + a.w + pad && y > a.y - pad && y < a.y + a.h + pad);
  const spots = [...L.slots.morning, ...L.slots.afternoon, L.shop, L.chest, L.start, L.coach].filter(Boolean);
  const inZone = (x, y) => (L.zones || []).some((z) => ((x - z.x) / z.rx) ** 2 + ((y - z.y) / z.ry) ** 2 < 1.05);

  groundF(px, L, seed);
  farF(px, L, seed + 90, up);
  const free = (x, y, pad = 4) => x > 4 && y > 54 && x < W - 6 && y < H - 4 && !inWall(x, y, pad) && !L.blockedHard(x, y, pad) && !L.onPath(x, y, pad + 6) && lib.waterDepth(L.water[0], x, y) < -11 && !inArea(x, y, pad + 4) && !inZone(x, y) && !spots.some((s) => Math.hypot(s.x - x, s.y - 4 - y) < 7 + pad);
  plantsF(px, L, seed + 1, free);
  pathsF(px, L, seed + 30, (x, y) => lib.waterDepth(L.water[0], x, y) > -4);
  L.plazas.forEach(([x, y, r], i) => plazaF(px, x, y, r, seed + 40 + i));
  riverF(px, L, lib.waterDepth, seed + 2);
  (L.boulders || []).forEach(([x, y, r], i) => riverRockF(px, x, y, r, seed + 60 + i));
  (L.domes || []).forEach((d, i) => domeF(px, d, seed + 80 + i * 7));
  if (L.bikeTrail) {
    // the trail: rubber-dark tracks on the rock, and white painted dashes, as on the real slickrock trails
    const T = L.bikeTrail; let run = 0;
    for (let i = 1; i < T.length; i += 1) { const [ax, ay] = T[i - 1]; const [bx, by] = T[i]; const len = Math.hypot(bx - ax, by - ay); for (let k = 0; k < len; k += 0.5) { const x = Math.round(ax + ((bx - ax) * k) / len); const y = Math.round(ay + ((by - ay) * k) / len); px(x - 1, y - 1, 'rgba(122,52,56,0.16)', 4, 4); run += 0.5; if (run % 11 < 5) px(x, y, '#fffdf4', 2, 2); } }
  }
  areas.forEach((a) => (a.kind === 'pond' ? pondF(px, a, seed + 77) : pitchF(px, a, seed + 70)));
  L.crossings.forEach((c) => out.mark('built', () => bridgeF(px, c, seed + 51)));
  (L.bones || []).filter((p) => p.ground).forEach((p) => boneF(px, p));

  const DRAW = {
    cottonwood: (p) => cottonF(px, p.x, p.y, p.x + p.y), ponderosa: (p) => ponderF(px, p.x, p.y, p.x), juniper: (p) => juniperF(px, p.x, p.y, p.x * 3 + p.y), yucca: (p) => yuccaF(px, p.x, p.y), pear: (p) => pearF(px, p.x, p.y),
    brush: (p) => brushF(px, p.x, p.y, p.r || 6, p.x + p.y), sandrock: (p) => boulderF(px, p.x, p.y, p.r || 6, p.x * 3 + p.y), goblin: (p) => goblinF(px, p.x, p.y, p.h || 22, p.x), raft: (p) => raftF(px, p.x, p.y), parksign: (p) => boardF(px, p.x, p.y, p.icon),
    tent: (p) => tentF(px, p.x, p.y, p.col), picnic: (p) => tableF(px, p.x, p.y), campfire: (p) => campfireF(px, p.x, p.y), parklamp: (p) => lampF(px, p.x, p.y), cairn: (p) => cairnF(px, p.x, p.y), bikerack: (p) => bikerackF(px, p.x, p.y), kicker: (p) => kickerF(px, p.x, p.y), stall: (p) => kioskF(px, p.x, p.y),
  };
  const draw = (p) => (DRAW[p.kind] ? DRAW[p.kind](p) : PROPS[p.kind]?.draw(px, p, rng(seed)));
  const baseOf = (p) => p.y + (p.kind === 'goblin' ? p.h || 22 : p.kind === 'sandrock' ? Math.round((p.r || 6) * 1.5) : PROPS[p.kind]?.base ?? 0);
  L.props.filter((p) => PROPS[p.kind]?.flat).forEach(draw);
  const LEAFY = new Set(['cottonwood', 'ponderosa', 'juniper', 'brush']);
  const home = L.home;
  const stand = [
    { y: home.y + home.h, draw: () => out.house(() => lodgeF(px, home.x, home.y, home.w, home.h, { roof: opts.homeRoof || '#c84a3a', door: opts.homeRoof || '#e03131' })) },
    ...L.houses.map((hs) => ({ y: hs.y + hs.h, draw: () => out.house(() => { lodgeF(px, hs.x, hs.y, hs.w, hs.h, { ...hs, lit: hs.music }); if (hs.craft) craftSign(px, hs); }) })),
    ...L.props.filter((p) => !PROPS[p.kind]?.flat).map((p) => ({ y: baseOf(p), draw: () => out.mark(LEAFY.has(p.kind) ? 'trees' : 'built', () => draw(p)) })),
    ...walls.map((m, i) => ({ y: m.base, draw: () => out.mark('built', () => { wallF(px, m, seed + 200 + i * 17); if (m.trail) trailF(px, L.hike, 38); (L.bones || []).filter((p) => p.wall === i).forEach((p) => boneF(px, p)); }) })),
  ].sort((a, b) => a.y - b.y);
  stand.forEach((t) => out.at(t.y, t.draw));
  out.put(ctx);
  return canvas;
}
export { smoothPts as zionSmooth, wallFoot as zionFoot };
