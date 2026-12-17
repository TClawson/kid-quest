// Oak Hollow, the first scene of the nature preserve behind the Craft House: where the kids'
// colored animals live. In the village's soft storybook style (style B, like meadowart.js and
// gardenart.js): warm hue-shifted ramps, ordered dithering, selective outlines (each thing edged
// in a darker shade of its own color, ink only where it stands on the ground). One art pixel per
// animal pixel: the living animals (craftlive.js, 44 to 72 px long) stand on the same grid.
//
// Seen from the side like a stage, not from above like the garden: sky over a soft tree line,
// then a meadow with depth (nearer is lower). The panel is twice as wide as a tablet shows at once
// (HOLLOW.view): the kids drag to see the rest. An old oak frames the left edge, its roots running
// into an earth bank. Four home plots, left to right, each with a little wooden sign (a picture,
// no words) waiting for its home picture: the den (the bank and roots at the back), the great oak
// (open ground and fallen acorns, a mossy stump beside it for a perch), the berry thicket (low
// bushes at the back) and the pond (still water that mirrors the sky, a muddy near edge). Between
// them open meadow with a few quiet things at its back (a fallen log, a few rocks, tall grass and
// cattails by the pond), and a tree line that varies along the way (a far hill, a tall pair of trees).
// Kept calmer and lower in contrast than the animals, so the kids' crayon colors pop.
//
// Night is its own palette pass (the same scene in night colors, a moon in the sky and the pond),
// not a tint. Pure pixels (hollowPixels) work in node; only paintHollow needs a canvas.

import { mix, h2, vnoise, bayer, Buf, grid, inEll, pixelBuffer, nightSkyB, clamp } from './pixelkit.js';

const W = 960; const H = 184;
const MB = 114; // the meadow's back edge: the tree line stands on it

/**
 * Oak Hollow's plan, in panel pixels (one animal pixel each).
 *  view: about how much of the panel's width a tablet shows at once (the rest is a drag away).
 *  ground: the feet rows animals may stand on, back to front. walk: the x range they roam.
 *  homes: each plot's middle (x) and the feet row a home picture's bottom stands on (y).
 *  signs: each plot's sign post foot. perch: the stump's flat top (x middle, y the feet row, w
 *  the usable width). pond: the water's near edge y from x0 to x1 (the water itself fills about
 *  x0 - 12 .. x1 + 16, rows 146 .. y - 1: walkers keep in front of it there), and feet, a
 *  hopper's feet row on the mud strip in front of the water.
 */
export const HOLLOW = {
  W, H, view: 480,
  ground: [146, 180],
  walk: [16, 944],
  homes: [
    { id: 'oak-den', x: 100, y: 162 },
    { id: 'oak-tree', x: 340, y: 154 },
    { id: 'oak-thicket', x: 610, y: 156 },
    { id: 'oak-pond', x: 900, y: 170 },
  ],
  signs: { 'oak-den': { x: 36, y: 160 }, 'oak-tree': { x: 350, y: 156 }, 'oak-thicket': { x: 580, y: 158 }, 'oak-pond': { x: 826, y: 166 } },
  perch: { x: 436, y: 128, w: 30 },
  pond: { x0: 848, x1: 942, y: 172, feet: 176 },
};

// ---------- palettes: day and night, the same keys ----------

const DAY = {
  sky: ['#8cc2e8', '#a2cfec', '#b8dbee', '#cde5ee', '#e0eee6'],
  cloud: ['#c6dae8', '#e4eef2', '#fbfcf8'],
  far: ['#86ad9e', '#9bbfab', '#b2cfb6'],
  near: ['#3f6c50', '#4f7f58', '#619060', '#78a46a'],
  g: ['#3a6646', '#4a7a4c', '#5a8b52', '#6a9a57', '#7caa5e', '#93bb6c', '#b0cf82'],
  earth: ['#4a3036', '#5e3e3a', '#765040', '#8e6548', '#a87d56', '#c49a6c'],
  bark: ['#3a2430', '#5a3634', '#7a4c3c', '#9a6648', '#b8845a', '#d4a676'],
  moss: ['#3f6a42', '#56854a', '#74a056', '#98bc68'],
  leaf: ['#2f5a44', '#3e7048', '#52864e', '#6a9c58', '#88b466'],
  water: ['#3d6488', '#4e7ea6', '#6698c0', '#86b4d8', '#acd0e8', '#dcf0f6'],
  refl: ['#3f6a6c', '#4f7e7a'],
  mud: ['#4e3a3a', '#6a4e44', '#86664e', '#a08260'],
  wood: ['#4a2a36', '#7a4436', '#a8663e', '#cc8a50', '#e8b674'],
  stone: ['#6e6a86', '#9894aa', '#c0bcc8'],
  berry: ['#8a2a44', '#c0405a', '#ec8a90'],
  icon: { paw: '#5a3634', leaf: '#4a8a46', berry: '#c0405a', drop: '#4a86c8' },
  fl: ['#f4f0f8', '#f2d65a', '#c8b0e8'],
  ink: '#3b2235', sh: [42, 24, 56],
};
const NIGHT = {
  sky: ['#131a3a', '#1a2448', '#223058', '#2c3e68', '#3a4e78'],
  far: ['#1f2b48', '#263454', '#2e3e5e'],
  near: ['#121c2e', '#18263a', '#1f3044', '#283c4c'],
  g: ['#14222e', '#1a2c38', '#203640', '#28404a', '#304a52', '#3a565c', '#486468'],
  earth: ['#16121e', '#1e1826', '#28202e', '#322838', '#3e3242', '#4c3e4e'],
  bark: ['#120e18', '#1c1622', '#261e2c', '#322836', '#3e3442', '#4e4452'],
  moss: ['#142428', '#1a3030', '#223c3a', '#2c4a44'],
  leaf: ['#0e1a26', '#14222e', '#1a2c36', '#22363e', '#2c4448'],
  water: ['#0c1630', '#122042', '#1a2c56', '#24406c', '#385888', '#eeead0'],
  refl: ['#0e1a2a', '#132434'],
  mud: ['#16121a', '#201a24', '#2a222e', '#362e3a'],
  wood: ['#1e1824', '#2c2432', '#3c3244', '#504658', '#665c6e'],
  stone: ['#2a2a3e', '#3a3a52', '#4c4c64'],
  berry: ['#3a1a2e', '#5a2a40', '#7a4058'],
  icon: { paw: '#1a141e', leaf: '#5a8a7a', berry: '#a04a6a', drop: '#5a86c8' },
  fl: ['#7e8aa4', '#8a8a6a', '#6e6a96'],
  ink: '#0a0812', sh: [4, 6, 18],
  moon: { x: 896, y: 30, r: 7 },   // over the pond, which mirrors it
};

const shade = (P, a) => `rgba(${P.sh.join(',')},${a})`;
/** A dithered pick along a ramp: v (0 .. ramp.length - 1) as flat patches with dithered borders. */
const pick = (R, v, x, y, soft = 0.3) => {
  v = clamp(v, 0, R.length - 1); const i = Math.min(R.length - 2, Math.floor(v)); const f = v - i;
  const lo = 0.5 - soft / 2; return f < lo ? R[i] : f > 1 - lo ? R[i + 1] : bayer(x, y) < (f - lo) / soft ? R[i + 1] : R[i];
};
function shadowEll(px, P, cx, cy, rx, ry, a = 0.18) {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y += 1) for (let x = Math.floor(cx - rx); x <= cx + rx; x += 1) {
    const d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2;
    if (d <= 1) px(x, y, shade(P, d < 0.45 ? a : a * 0.55));
  }
}
/** A soft oval contact shadow, as the painted things have: put(x, y, css) for each pixel, in the day's or night's shade. */
export const groundShadow = (put, night, cx, cy, rx, ry, a = 0.22) => shadowEll(put, night ? NIGHT : DAY, cx, cy, rx, ry, a);

/** The night's deep blue that animals and homes lean toward at night. */
export const NIGHT_BLUE = [19, 26, 58];
/** RGBA pixels moved `amount` of the way toward NIGHT_BLUE, as a new array (alpha kept). */
export function nightTint(data, amount = 0.18) {
  const out = new Uint8ClampedArray(data);
  for (let i = 0; i < out.length; i += 4) if (out[i + 3]) for (let c = 0; c < 3; c += 1) out[i + c] += (NIGHT_BLUE[c] - out[i + c]) * amount;
  return out;
}

/** Shades a Buf's silhouette (all of one tag) from its ramp R: lit where the top or left is open, dark at the bottom and right. */
function rimLight(b, R, lit = 4, mid = 3, dk = 1, tex = null) {
  b.map((c, t, x, y) => {
    if (c !== '?') return c;
    const up = !b.get(x, y - 1); const lf = !b.get(x - 1, y); const dn = !b.get(x, y + 1); const rt = !b.get(x + 1, y);
    if (up) return R[lit]; if (dn) return R[dk]; if (lf) return R[lit]; if (rt) return R[dk + 1];
    return tex ? tex(x, y) : R[mid];
  });
}
const edges = (P, R) => (t, side) => (side === 'bottom' ? P.ink : side === 'right' ? R[0] : R[1]);

// ---------- the sky and the tree line ----------

/**
 * A line of round crowns: each column's top row, and which crown is on top there. lift(x): how
 * many rows higher the crowns stand round x (a far hill); more: extra crowns { cx, r, b }.
 */
function crowns(seed, step, base, r0, r1, dip = 5, lift = () => 0, more = []) {
  const top = new Float32Array(W).fill(H); const who = new Int16Array(W).fill(-1); const cs = [];
  const add = ({ cx, r, b }) => {
    cs.push({ cx, r, b });
    for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(W, cx + r); x += 1) {
      const t = b - Math.sqrt(Math.max(0, r * r - (x + 0.5 - cx) ** 2)) * 0.85;
      if (t < top[x]) { top[x] = t; who[x] = cs.length - 1; }
    }
  };
  for (let i = -1; i * step < W + step; i += 1) {
    const cx = i * step + h2(i, 1, seed) * step * 0.7;
    add({ cx, r: r0 + h2(i, 2, seed) * (r1 - r0), b: base + h2(i, 3, seed) * dip - lift(cx) });
  }
  more.forEach(add);
  return { top, who, cs };
}
/** A smooth bump: 0 outside x0 .. x1, `rows` in its middle. */
const hump = (x, x0, x1, rows) => (x <= x0 || x >= x1 ? 0 : rows * Math.sin((Math.PI * (x - x0)) / (x1 - x0)) ** 2);
// the far line rises into a long hill behind the thicket and settles low behind the pond; the near
// line has a tall pair of crowns in the open meadow between the thicket and the pond
const FAR = crowns(31, 17, 99, 12, 25, 10, (x) => hump(x, 500, 800, 9) - hump(x, 820, 980, 5));
const NEAR = crowns(57, 15, 114, 9, 16, 5, (x) => hump(x, 230, 300, 3), [{ cx: 742, r: 21, b: 116 }, { cx: 764, r: 15, b: 115 }]);

function sky(px, P, night) {
  if (night) { nightSkyB(px, { W, top: 0, horizon: (x) => FAR.top[x], ramp: P.sky, seed: 9, moon: P.moon, depth: 80 }); return; }
  for (let x = 0; x < W; x += 1) for (let y = 0; y < FAR.top[x]; y += 1) px(x, y, pick(P.sky, (y / 92) * 4 + (vnoise(x, y, 40, 3) - 0.5) * 0.5, x, y, 0.8));
  // a few soft clouds, low in contrast
  for (const [cx, cy, n] of [[150, 22, 4], [318, 40, 3], [446, 16, 3], [66, 50, 2], [574, 30, 2], [668, 12, 4], [784, 44, 3], [930, 20, 2]]) {
    const inC = (x, y) => y <= cy + 2 && Array.from({ length: n }, (_, k) => k).some((k) => inEll(x, y, cx + (k - (n - 1) / 2) * 8, cy - (k % 2 ? 1 : 3) + (k === 0 || k === n - 1 ? 2 : 0), 6.5, 4.5));
    for (let y = cy - 9; y <= cy + 2; y += 1) for (let x = cx - n * 5 - 6; x <= cx + n * 5 + 6; x += 1) {
      if (!inC(x, y)) continue;
      px(x, y, y >= cy + 1 ? P.cloud[0] : !inC(x, y - 1) || !inC(x - 1, y - 1) ? P.cloud[2] : P.cloud[1]);
    }
  }
}

function treeLine(px, P) {
  for (let x = 0; x < W; x += 1) {
    const f = FAR.cs[FAR.who[x]];
    for (let y = Math.ceil(FAR.top[x]); y < MB; y += 1) {
      const s = ((x + 0.5 - f.cx) * 0.8 + (y - (f.b - f.r * 0.5))) / f.r;
      px(x, y, y - FAR.top[x] < 1.5 && s < -0.2 ? P.far[2] : pick(P.far, 1.2 - s * 0.9 - (y > 100 ? (y - 100) / 12 : 0), x, y));
    }
    const c = NEAR.cs[NEAR.who[x]];
    for (let y = Math.ceil(NEAR.top[x]); y < MB; y += 1) {
      const s = ((x + 0.5 - c.cx) * 0.75 + (y - (c.b - c.r * 0.55))) / c.r;
      let v = 1.6 - s * 1.3 + (vnoise(x, y, 3, 5) - 0.5) * 0.8;
      if (y > MB - 5) v -= (y - (MB - 5)) * 0.35; // the shade at the trees' feet
      px(x, y, pick(P.near, v, x, y));
    }
  }
}

// ---------- the meadow ----------

function meadow(px, P) {
  for (let y = MB; y < H; y += 1) {
    const t = (y - MB) / (H - MB);
    for (let x = 0; x < W; x += 1) {
      let v = 5.1 - t * 2.4 + (vnoise(x, y * 1.8, 22, 11) - 0.5) * 1.3 + (vnoise(x, y, 6, 12) - 0.5) * 0.4;
      if (y < MB + 5) v -= (MB + 5 - y) * 0.45; // the tree line's shade on the meadow's back edge
      px(x, y, pick(P.g, v, x, y));
    }
  }
  // grass blades standing up, taller nearer
  for (let gy = MB + 2; gy < H; gy += 4) for (let gx = 0; gx < W; gx += 5) {
    const x = gx + Math.floor(h2(gx, gy, 21) * 5); const y = gy + Math.floor(h2(gy, gx, 22) * 4);
    if (h2(x, y, 23) < 0.45) continue;
    const t = (y - MB) / (H - MB); const hgt = 1 + Math.floor(t * 2.5 + h2(x, y, 24) * 1.5);
    const v = 5.1 - t * 2.4;
    for (let k = 0; k < hgt; k += 1) px(x + (k === hgt - 1 && h2(x, 1, 25) < 0.5 ? 1 : 0), y - k, k === hgt - 1 ? P.g[clamp(Math.round(v + 1), 0, 6)] : P.g[clamp(Math.round(v - 1), 0, 6)]);
  }
  // a few little flowers in clumps, mostly toward the back (as many again over the right half)
  for (let i = 0; i < 44; i += 1) {
    const s = i < 22 ? 26 : 126; const cx = i < 22 ? 20 + h2(i, 1, s) * 440 : W / 2 + h2(i, 1, s) * (W / 2 - 20); const cy = MB + 6 + h2(i, 2, s) ** 1.6 * 60; const c = P.fl[i % 3];
    for (let j = 0; j < 4; j += 1) { const x = Math.round(cx + (h2(i, j, s + 1) - 0.5) * 12); const y = Math.round(cy + (h2(j, i, s + 2) - 0.5) * 5); px(x, y, c); px(x, y + 1, P.g[2]); }
  }
}

// ---------- the den: an earth bank with the old oak's roots ----------

const BANK = [[-4, 86], [30, 92], [72, 97], [112, 103], [140, 114], [162, 132], [178, 149]];
const bankTop = (x) => {
  for (let i = 1; i < BANK.length; i += 1) if (x <= BANK[i][0]) { const [x0, y0] = BANK[i - 1]; const [x1, y1] = BANK[i]; const t = (x - x0) / (x1 - x0); return y0 + (y1 - y0) * (1 - Math.cos(t * Math.PI)) / 2; }
  return H;
};
const FOOT = 149;
// right behind the den's plot (a home HOME_LONG = 96 wide on it) the bank is calm: lighter, softer earth, no roots
const DEN = HOLLOW.homes[0];
const calm = (x) => clamp((50 - Math.abs(x + 0.5 - DEN.x)) / 10, 0, 1);
const quad = (a, b, c, t) => (1 - t) ** 2 * a + 2 * (1 - t) * t * b + t * t * c;
function rootCurve(b, [p0, p1, p2], w0, w1) {
  for (let i = 0; i <= 80; i += 1) {
    const t = i / 80; const x = quad(p0[0], p1[0], p2[0], t); const y = quad(p0[1], p1[1], p2[1], t); const r = w0 + (w1 - w0) * t;
    if (calm(x) > 0.2) continue;
    for (let yy = Math.floor(y - r); yy <= y + r; yy += 1) for (let xx = Math.floor(x - r); xx <= x + r; xx += 1) if (inEll(xx, yy, x, y, r, r * 0.8)) b.set(xx, yy, '?', 'root');
  }
}
function bank(px, P) {
  for (let x = 0; x < 180; x += 1) {
    const top = bankTop(x); const cap = 3 + Math.floor(vnoise(x, 0, 5, 31) * 3) + (h2(x, 0, 32) < 0.18 ? 2 : 0);
    for (let y = Math.floor(top); y < FOOT + Math.round(vnoise(x, 1, 9, 33) * 2); y += 1) {
      const d = y - top;
      if (d < 0) continue;
      if (d < cap) { px(x, y, d < 1 ? P.g[6] : d < 2 ? P.g[5] : pick(P.g, 4.4 - d * 0.3, x, y)); continue; }
      if (d < cap + 1) { px(x, y, P.earth[1]); continue; }
      const n = vnoise(x / 3, y, 3, 34); const low = clamp((y - (FOOT - 14)) / 14, 0, 1); const c = calm(x);
      const v = 3.2 + (n - 0.5) * 2 - low * 1.6 - (d < cap + 3 ? 0.8 : 0);
      px(x, y, pick(P.earth, v * (1 - c) + (4 + (n - 0.5) * 0.6 - low * 0.6 - (d < cap + 3 ? 0.4 : 0)) * c, x, y));
      if (!c && h2(x, y, 35) < 0.003) { px(x, y, P.earth[5]); px(x + 1, y, P.earth[4]); px(x, y + 1, P.earth[1], 2, 1); }
    }
  }
  // the old oak's roots: over the bank's top, down its face and into the ground
  const b = new Buf(190, 80, 6); const Y0 = 84;
  const roots = [
    [[[4, 14], [56, 6], [118, 22]], 4.5, 2], [[[100, 18], [136, 26], [152, 58]], 3, 1.6],
    [[[6, 30], [54, 26], [62, 64]], 4, 2.2], [[[8, 46], [30, 52], [38, 66]], 3.5, 1.8], [[[44, 40], [86, 46], [96, 66]], 2.6, 1.4],
  ];
  roots.forEach(([pts, w0, w1]) => rootCurve(b, pts, w0, w1));
  rimLight(b, P.bark, 4, 3, 1, (x, y) => (h2(x, y >> 1, 36) < 0.22 ? P.bark[2] : P.bark[3]));
  b.map((c, t, x, y) => (t === 'root' && !b.get(x, y - 1) && vnoise(x, y, 4, 37) > 0.6 ? P.moss[3] : t === 'root' && !b.get(x, y - 2) && vnoise(x, y, 4, 37) > 0.66 ? P.moss[2] : c));
  b.outline(edges(P, P.bark));
  b.blit(px, 0, Y0);
  // ferns and a few flowers at the bank's foot
  for (const [x, h] of [[24, 9], [154, 7], [168, 6]]) fern(px, P, x, FOOT + 1, h);
  for (const [x, y, c] of [[42, 150, 0], [48, 151, 0], [130, 151, 2], [136, 150, 0]]) { px(x, y, P.fl[c]); px(x, y + 1, P.g[2]); }
}
function fern(px, P, x, y, h) {
  for (let k = 0; k < h; k += 1) {
    const yy = y - k; const ww = Math.max(1, Math.round((h - k) * 0.5));
    px(x, yy, P.leaf[2]);
    if (k % 2 === 1) { px(x - ww, yy, P.leaf[3]); px(x + ww, yy + 1, P.leaf[1]); for (let i = 1; i < ww; i += 1) { px(x - i, yy, P.leaf[3]); px(x + i, yy, P.leaf[2]); } }
  }
  px(x, y - h, P.leaf[4]);
}

// ---------- the left edge: the old oak's trunk and its crown overhead ----------

function oldOak(px, P) {
  const edge = (y) => 13 + Math.sin(y / 9) * 1.2 + Math.max(0, y - 96) ** 2 * 0.006;
  for (let y = 0; y < FOOT + 1; y += 1) {
    const e = edge(y);
    for (let x = 0; x < e; x += 1) {
      const fur = vnoise(x * 3, y / 4, 4, 41) + (h2(x, 0, 42) - 0.5) * 0.3;
      let c = fur < 0.32 ? P.bark[1] : fur > 0.7 ? P.bark[3] : P.bark[2];
      if (x > e - 2) c = P.bark[1]; else if (x > e - 4 && c !== P.bark[1]) c = P.bark[2];
      if (y > 70 && vnoise(x, y, 5, 43) > 0.68 && x < e - 3) c = vnoise(x, y, 2, 44) > 0.5 ? P.moss[2] : P.moss[1];
      px(x, y, c);
    }
    px(Math.floor(e), y, P.ink);
  }
  // the crown hangs over the top left corner, seen from under
  const lumps = [[-2, 4, 14], [16, 8, 12], [34, 4, 13], [52, 7, 11], [70, 3, 11], [88, 5, 9], [104, 1, 8], [26, 14, 9], [6, 18, 10], [46, 15, 7]];
  const inC = (x, y) => lumps.some(([cx, cy, r]) => inEll(x, y, cx, cy, r, r * 0.8));
  for (let y = 0; y < 30; y += 1) for (let x = 0; x < 120; x += 1) {
    if (!inC(x, y)) continue;
    const under = !inC(x, y + 2); const n = vnoise(x, y, 3, 45);
    px(x, y, !inC(x, y + 1) ? P.near[0] : under ? P.near[1] : n > 0.62 ? P.near[3] : n < 0.3 ? P.near[1] : P.near[2]);
    if (h2(x, y, 46) < 0.05 && !under) px(x, y, P.leaf[4]);
  }
  // a limb under the leaves
  for (let x = 10; x < 58; x += 1) { const y = Math.round(20 - (x - 10) * 0.22); px(x, y, P.bark[2]); px(x, y + 1, P.bark[1]); if (x < 30) px(x, y - 1, P.bark[3]); }
}

// ---------- the great oak's plot and the stump ----------

function oakPlot(px, P) {
  const X = HOLLOW.homes.find((h) => h.id === 'oak-tree').x;   // fallen acorns and leaves round the plot
  const acorn = (x, y) => { px(x, y, P.bark[1]); px(x + 1, y, P.bark[2]); px(x, y + 1, P.wood[3]); px(x + 1, y + 1, P.wood[2]); px(x, y + 2, P.wood[2]); px(x + 1, y + 2, P.wood[1]); };
  const leaf = (x, y, c) => { px(x, y, c[1]); px(x + 1, y, c[0]); px(x + 2, y + 1, c[0]); px(x + 1, y + 1, c[1]); };
  for (const [x, y] of [[-28, 150], [10, 158], [28, 151], [-14, 162], [18, 166]]) acorn(X + x, y);
  for (const [x, y, k] of [[-20, 156, 0], [0, 150, 1], [34, 160, 0], [-36, 162, 1], [8, 170, 1]]) leaf(X + x, y, k ? [P.wood[2], P.wood[3]] : [P.bark[2], P.bark[4]]);
}

function stump(px, P) {
  const { x: X, y: Y } = HOLLOW.perch; const cx = 22; const tz = 3; const rx = 20.5; const ry = 3.3;
  shadowEll(px, P, X + 3, Y + 23, 28, 3.4, 0.22);
  const b = new Buf(45, 26, 4);
  const hw = (y) => 19.5 + Math.max(0, y - 15) ** 2 * 0.08 + Math.sin(y / 2.3) * 0.3;
  b.fill(-4, 0, 53, 24, (x, y) => {
    if (inEll(x, y, cx, tz, rx, ry)) return 'top';
    if (y >= tz && y <= 22 && Math.abs(x + 0.5 - cx) <= hw(y) && !(y === 22 && Math.abs(x + 0.5 - cx) > hw(y) - 3)) return 'side';
    return null;
  }, 'stump');
  b.map((c, t, x, y) => {
    if (c === 'top') {
      const r = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - tz) / ry);
      if (r > 0.86) return x < cx && vnoise(x, y, 3, 51) > 0.35 ? P.moss[3] : P.bark[3];
      return r < 0.12 ? P.wood[2] : Math.floor(r * 5) % 2 ? P.wood[3] : P.wood[4];
    }
    const u = (x + 0.5 - cx) / hw(y); const fur = h2(x, 0, 52) < 0.3 || h2(x + 1, 0, 52) < 0.12;
    let v = u < -0.7 ? 4 : u > 0.65 ? 1 : 3 - (u > 0.2 ? 1 : 0);
    if (fur && u > -0.85) v -= 1;
    if (y > 20) v -= 1;
    let col = P.bark[clamp(v, 0, 5)];
    if (u < 0.1 && y < tz + 3 + vnoise(x, 0, 3, 53) * 9 && vnoise(x, y, 2.5, 54) > 0.35) col = u < -0.5 ? P.moss[3] : P.moss[2];
    return col;
  });
  // a shelf fungus on the shaded side
  for (const [x, y, w] of [[33, 11, 5], [34, 12, 4]]) for (let i = 0; i < w; i += 1) b.set(x + i, y, y === 11 ? P.wood[4] : P.wood[2]);
  b.outline(edges(P, P.bark));
  b.blit(px, X - cx, Y - tz);
}

// ---------- quiet things at the open meadow's back (all behind the feet rows) ----------

/** A fallen log lying along the meadow's back, x0 .. x0 + len, its underside on row y: moss on top, the cut end's rings at the right. */
function fallenLog(px, P, x0, y, len) {
  shadowEll(px, P, x0 + len / 2 + 2, y + 0.5, len / 2 + 4, 1.6, 0.2);
  const b = new Buf(len + 2, 9, 2); const r = 3.6; const cy = 4.5;
  b.fill(0, 0, len + 1, 9, (x, yy) => (Math.abs(yy + 0.5 - cy) <= r - (x === 0 && Math.abs(yy + 0.5 - cy) > 2 ? 1 : 0) ? '?' : null), 'log');
  rimLight(b, P.bark, 3, 2, 1, (x, yy) => (h2(x >> 1, yy, 96) < 0.25 ? P.bark[1] : yy < cy ? P.bark[3] : P.bark[2]));
  b.map((c, t, x, yy) => (!b.get(x, yy - 1) && vnoise(x, 0, 4, 97) > 0.45 ? P.moss[3] : !b.get(x, yy - 2) && vnoise(x, 1, 4, 97) > 0.55 ? P.moss[2] : c));
  for (let yy = 1; yy < 8; yy += 1) for (let x = len - 2; x <= len; x += 1) if (b.get(x, yy)) b.set(x, yy, Math.hypot(x - (len - 1), yy + 0.5 - cy) < 1.6 ? P.wood[3] : P.wood[4]);   // the cut end
  b.set(len - 1, Math.floor(cy), P.wood[2]);
  b.outline(edges(P, P.bark));
  b.blit(px, x0, y - 8);
}
/** A low rock (w x h) sitting on row y, x its middle: lit from the top left, moss on its crown. */
function rock(px, P, x, y, w, h) {
  shadowEll(px, P, x + 1, y + 0.5, w / 2 + 2, 1.4, 0.2);
  const b = new Buf(w + 2, h + 2, 2); const cx = (w + 1) / 2;
  b.fill(0, 0, w + 2, h + 2, (u, v) => (inEll(u, v, cx, h + 1, w / 2, h) && v <= h ? '?' : null), 'rock');
  rimLight(b, P.stone, 2, 1, 0, (u, v) => (u < cx - 1 && v < h * 0.6 ? P.stone[2] : P.stone[1]));
  b.map((c, t, u, v) => (!b.get(u, v - 1) && u > cx - w * 0.3 && u < cx + w * 0.15 ? P.moss[2] : c));
  b.outline((t, side) => (side === 'bottom' ? P.ink : side === 'right' ? P.stone[0] : P.stone[1]));
  b.blit(px, Math.round(x - cx), y - h - 1);
}
/** Tall meadow grass, a few blades leaning, rooted on row y from x0 to x1, with a cattail or two. */
function tallGrass(px, P, x0, x1, y, seed) {
  for (let x = x0; x <= x1; x += 1) {
    if (h2(x, 0, seed) < 0.45 + 0.4 * Math.abs((x - (x0 + x1) / 2) / ((x1 - x0) / 2)) ** 2) continue;   // thicker in the middle
    const hgt = 6 + Math.floor(h2(x, 1, seed) * 9); const lean = h2(x, 2, seed) < 0.5 ? -1 : 1;
    for (let k = 0; k < hgt; k += 1) px(x + (k > hgt * 0.6 ? lean : 0), y - k, k > hgt - 3 ? P.g[5] : k < 2 ? P.g[2] : P.g[3]);
    if (h2(x, 3, seed) < 0.12) {   // a cattail: a brown head 2 wide and 4 tall, lit on the left, a thin spike over it
      const cx = x + lean - (lean > 0 ? 1 : 0);
      for (let k = 0; k < 4; k += 1) { px(cx, y - hgt - k, P.wood[k === 0 ? 1 : 2]); px(cx + 1, y - hgt - k, P.wood[1]); }
      px(cx + (lean > 0 ? 1 : 0), y - hgt - 4, P.leaf[3]);
    }
  }
}

function meadowThings(px, P) {
  rock(px, P, 240, 143, 7, 4);                                          // between the den and the great oak
  rock(px, P, 498, 143, 11, 6); rock(px, P, 512, 144, 6, 4);           // between the stump and the thicket
  fallenLog(px, P, 722, 142, 38);                                       // in the open meadow before the pond
  tallGrass(px, P, 772, 812, 145, 98);                                  // tall grass and cattails by the pond
}

// ---------- the berry thicket ----------

function thicket(px, P) {
  const X = HOLLOW.homes.find((h) => h.id === 'oak-thicket').x;
  const bushes = [[X - 20, 145, 15, 12], [X + 4, 143, 20, 17], [X + 28, 146, 14, 11], [X - 8, 147, 10, 7]];
  bushes.forEach(([cx, by, rx, ry]) => shadowEll(px, P, cx + 2, by, rx + 3, 2.5, 0.2));
  const b = new Buf(90, 36, 4); const X0 = X - 44; const Y0 = 112;
  const lumps = [];
  bushes.forEach(([cx, by, rx, ry], i) => { for (let k = 0; k < 5; k += 1) { const a = Math.PI * (0.15 + 0.7 * (k / 4)); lumps.push([cx - X0 + Math.cos(a) * rx * 0.55, by - Y0 - ry * 0.45 - Math.sin(a) * ry * 0.45, rx * 0.55, ry * 0.55, i]); } lumps.push([cx - X0, by - Y0 - ry * 0.4, rx, ry * 0.62, i]); });
  b.fill(0, 0, 90, 36, (x, y) => {
    const l = lumps.find(([lx, ly, rx, ry]) => inEll(x, y, lx, ly, rx, ry));
    if (!l || y > bushes[l[4]][1] - Y0) return null;
    const s = ((x + 0.5 - l[0]) * 0.8 + (y + 0.5 - l[1])) / l[2];
    const n = h2(x >> 1, y >> 1, 61 + l[4]);
    return pick(P.leaf, 2.3 - s * 1.4 + (n - 0.5) * 0.9, x, y, 0.5);
  }, 'leaf');
  for (let i = 0; i < 26; i += 1) {
    const x = Math.floor(h2(i, 1, 62) * 86); const y = Math.floor(h2(i, 2, 62) * 30);
    if (!b.get(x, y) || !b.get(x + 1, y + 1) || !b.get(x, y - 1)) continue;
    b.set(x, y, P.berry[1]); b.set(x + 1, y, P.berry[0]); b.set(x, y - 1, P.berry[2]);
  }
  b.outline((t, side) => (side === 'top' || side === 'left' ? P.leaf[1] : P.leaf[0])); // leaves on the ground: no ink line
  b.blit(px, X0, Y0);
}

// ---------- the pond ----------

const PZ = { x0: HOLLOW.pond.x0 - 12, x1: HOLLOW.pond.x1 + 16, yf: 146, yn: HOLLOW.pond.y };   // the painted water
const inPond = (x, y) => { const cx = (PZ.x0 + PZ.x1) / 2; const rx = (PZ.x1 - PZ.x0) / 2; const cy = (PZ.yf + PZ.yn) / 2; const ry = (PZ.yn - PZ.yf) / 2; return Math.abs((x + 0.5 - cx) / rx) ** 5 + Math.abs((y + 0.5 - cy) / ry) ** 2 <= 1; };
function pond(px, P, night) {
  const moon = P.moon;
  for (let x = PZ.x0 - 3; x <= PZ.x1 + 3; x += 1) {
    let last = -1;
    for (let y = PZ.yf - 2; y <= PZ.yn + 1; y += 1) {
      if (!inPond(x, y)) { if (inPond(x, y + 1)) px(x, y, P.g[1]); continue; } // the far bank's lip, in shade
      last = y;
      const u = (y - PZ.yf) / (PZ.yn - PZ.yf);
      let c;
      if (!inPond(x, y - 1)) c = P.water[0];
      else if (u < 0.3) c = pick(P.refl, (0.3 - u) * 6 + (vnoise(x, y, 4, 71) - 0.5), x, y);
      else c = pick(P.water, Math.min(night ? 3.9 : 5, 1.6 + Math.min(u - 0.3, 0.45) * 6 - (u > 0.88 ? 1.2 : 0)), x, y, 0.6);
      if (u > 0.3 && u < 0.9 && h2(x >> 2, y, 72) < 0.07) c = P.water[night ? 3 : 5];
      if (u < 0.3 && h2(x >> 2, y, 73) < 0.1) c = P.water[1];
      px(x, y, c);
    }
    if (last < 0) continue;
    // the near edge: a strip of mud, then grass
    px(x, last + 1, P.mud[2]); px(x, last + 2, P.mud[1]); px(x, last + 3, bayer(x, last + 3) < 0.5 ? P.mud[1] : P.g[2]);
    if (h2(x, 1, 74) < 0.06) { px(x, last + 1, P.stone[2]); px(x + 1, last + 1, P.stone[1]); px(x, last + 2, P.stone[0]); }
  }
  // the moon in the water
  if (moon) for (let y = PZ.yf + 4; y < PZ.yn - 1; y += 2) {
    const hw = 1 + Math.floor((y - PZ.yf) / 6 + h2(y, 0, 75) * 2); const x0 = moon.x - hw + Math.round((h2(y, 1, 75) - 0.5) * 3);
    for (let i = 0; i < hw * 2; i += 1) if (h2(x0 + i, y, 76) > 0.22) px(x0 + i, y, i === 0 || i === hw * 2 - 1 ? P.water[4] : P.water[5]);
  }
  // lily pads, flat on the water
  for (const [u, y, f] of [[30, 156, 1], [80, 163, 0], [102, 151, 0]]) {
    const x = PZ.x0 + u;
    px(x + 1, y, P.leaf[4], 5, 1); px(x, y + 1, P.leaf[2], 3, 1); px(x + 4, y + 1, P.leaf[2], 3, 1); px(x + 1, y + 2, P.water[1], 6, 1);
    if (f) { px(x + 2, y - 1, P.berry[2]); px(x + 3, y - 1, P.fl[1]); px(x + 4, y - 1, P.berry[2]); px(x + 3, y - 2, P.berry[2]); }
  }
  // reeds and cattails at the far bank
  for (const [u, n] of [[8, 4], [24, 2], [102, 3], [116, 5]]) reedClump(px, P, PZ.x0 + u, PZ.yf + 1, n, 10, 433 + u, 356 + u);
}
/** A clump of n reeds rooted on row y round x, `tall` about their height; their heights seeded by seed and hx. */
function reedClump(px, P, x, y, n, tall, seed, hx = x) {
  for (let i = 0; i < n; i += 1) {
    const bx = x + i * 2 - n; const hgt = tall - 3 + Math.floor(h2(i, hx, seed) * 7); const lean = i < n / 2 ? -1 : 1;
    for (let k = 0; k < hgt; k += 1) px(bx + (k > hgt * 0.65 ? lean : 0), y - k, k > hgt - 2 ? P.leaf[4] : i % 2 ? P.leaf[3] : P.leaf[2]);
    if (h2(i, y, seed) < 0.5) { const cx = bx + lean; px(cx, y - hgt - 1, P.wood[2]); px(cx, y - hgt - 2, P.wood[1]); px(cx, y - hgt - 3, P.wood[1]); px(cx, y - hgt - 4, P.leaf[3]); }
  }
}

// ---------- the sign posts ----------

const ICONS = {
  paw: ['.p.p.', 'p...p', '.ppp.', 'ppppp', '.ppp.'],
  leaf: ['..l..', '.lll.', 'llsll', '.lsl.', '..s..'],
  berry: ['...g.', '..g..', '.b.b.', 'bBbbb', '.bbB.'],
  drop: ['..d..', '.ddd.', 'dDddd', 'ddddd', '.ddd.'],
};
/** A sign post and its shadow fit in this box round its foot (HOLLOW.signs): left of x, up from y, w x h. */
export const SIGN_BOX = { left: 10, up: 22, w: 21, h: 25 };
const SIGN_ICON = { 'oak-den': 'paw', 'oak-tree': 'leaf', 'oak-thicket': 'berry', 'oak-pond': 'drop' };
function sign(px, P, x, y, icon) {
  shadowEll(px, P, x + 2, y, 6, 1.6, 0.22);
  const b = new Buf(15, 20, 2);
  b.rect(6, 9, 2, 11, '?', 'post');
  b.fill(0, 0, 15, 10, (xx, yy) => ((xx === 0 || xx === 14) && (yy === 0 || yy === 9) ? null : '?'), 'board');
  rimLight(b, P.wood, 4, 3, 1, (xx, yy) => (yy === 4 ? P.wood[2] : P.wood[3]));
  b.outline(edges(P, P.wood));
  const I = P.icon;
  grid((xx, yy, c) => b.set(xx, yy, c), 5, 2, ICONS[icon], { p: I.paw, l: I.leaf, s: mix(I.leaf, P.ink, 0.35), b: I.berry, B: P.berry[2], g: I.leaf, d: I.drop, D: P.water[5] });
  b.blit(px, x - 7, y - 19);
}

// ---------- what stands in front of the animals ----------

function front(px, P) {
  for (let x = 2; x < W; x += 4) {
    if (h2(x, 0, 81) < 0.55 || (x > PZ.x0 + 8 && x < PZ.x1 - 10)) continue;
    const n = 2 + Math.floor(h2(x, 1, 81) * 3);
    for (let i = 0; i < n; i += 1) {
      const bx = x + i * 2 - n; const hgt = 3 + Math.floor(h2(i, x, 82) * 5); const lean = (i - n / 2) * 0.25;
      for (let k = 0; k < hgt; k += 1) px(Math.round(bx + lean * k * 0.5), H - 1 - k, k > hgt - 2 ? P.g[4] : i % 2 ? P.g[1] : P.g[2]);
    }
  }
  reedClump(px, P, PZ.x0 + 4, PZ.yn + 6, 4, 16, 91, 360);
  reedClump(px, P, PZ.x1 - 2, PZ.yn + 5, 3, 13, 92, 476);
}

// ---------- the whole hollow ----------

const kept = new Map();

/** The scenery an animal can hide behind, as hollowPixels' owner names it. */
export const SCENERY = { oak: 1, bank: 2, thicket: 3, stump: 4, sign: 5, reeds: 6 };

/**
 * Oak Hollow's pixels, without a canvas: { back, front, owner }. back and front are HOLLOW.W x
 * HOLLOW.H RGBA bytes (Uint8ClampedArray): back is the scene; front is clear except what stands
 * in front of the animals. owner is one byte a pixel: the SCENERY painted last over that pixel
 * (the old oak's trunk and crown, the den's bank with its roots and ferns, the thicket's bushes,
 * the stump, the sign posts, the grass and reeds in front), 0 for the rest. bare: for each sign
 * post (HOLLOW.signs) the scene under it, { x, y, w, h, data } (SIGN_BOX round its foot), to paint
 * over a sign whose home has grown. Kept per night value: shared, don't change them.
 */
export function hollowPixels(night = false) {
  const key = night ? 'night' : 'day';
  if (kept.has(key)) return kept.get(key);
  const P = night ? NIGHT : DAY;
  const img = pixelBuffer(W, H); const fr = pixelBuffer(W, H);
  const owner = new Uint8Array(W * H); let who = 0;
  const owns = (put) => (x, y, c, w = 1, h = 1) => {   // put, noting who painted each solid pixel last (a soft shadow does not count)
    put(x, y, c, w, h);
    if (!c || (/^rgba/.test(c) && Number(c.slice(c.lastIndexOf(',') + 1, -1)) < 0.5)) return;
    x = Math.round(x); y = Math.round(y);
    for (let yy = Math.max(0, y); yy < Math.min(H, y + Math.round(h)); yy += 1) for (let xx = Math.max(0, x); xx < Math.min(W, x + Math.round(w)); xx += 1) owner[yy * W + xx] = who;
  };
  const px = owns(img.px);
  const as = (id, paint) => { who = SCENERY[id] || 0; paint(); who = 0; };
  sky(px, P, night);
  treeLine(px, P);
  meadow(px, P);
  oakPlot(px, P);
  meadowThings(px, P);
  as('bank', () => bank(px, P));
  as('thicket', () => thicket(px, P));
  as('stump', () => stump(px, P));
  pond(px, P, night);
  if (night) for (const [x, y] of [[158, 120], [214, 140], [262, 128], [392, 122], [488, 136], [530, 124], [676, 140], [718, 126], [790, 132], [880, 146]]) { px(x, y, '#e8f4a0'); px(x + 1, y, 'rgba(232,244,160,0.35)'); px(x - 1, y, 'rgba(232,244,160,0.35)'); }
  as('oak', () => oldOak(px, P));
  const bare = {};   // the scene under each sign post, kept before it is painted
  for (const [id, s] of Object.entries(HOLLOW.signs)) {
    const x0 = s.x - SIGN_BOX.left; const y0 = s.y - SIGN_BOX.up; const { w, h } = SIGN_BOX; const data = new Uint8ClampedArray(4 * w * h);
    for (let v = 0; v < h; v += 1) for (let u = 0; u < w; u += 1) { const x = x0 + u; const y = y0 + v; if (x >= 0 && y >= 0 && x < W && y < H) data.set(img.data.subarray(4 * (y * W + x), 4 * (y * W + x) + 4), 4 * (v * w + u)); }
    bare[id] = { x: x0, y: y0, w, h, data };
  }
  as('sign', () => Object.entries(HOLLOW.signs).forEach(([id, s]) => sign(px, P, s.x, s.y, SIGN_ICON[id])));
  as('reeds', () => front(owns(fr.px), P));
  const out = { back: img.data, front: fr.data, owner, bare };
  kept.set(key, out);
  return out;
}

/**
 * Paints Oak Hollow into canvas (HOLLOW.W x HOLLOW.H). o: { night }. Returns { front }: a canvas
 * the same size, clear except what stands in front of the animals (a few grass blades along the
 * bottom, the pond's near reeds), or null where no canvas can be made.
 */
export function paintHollow(canvas, o = {}) {
  const pic = hollowPixels(Boolean(o.night));
  canvas.width = W; canvas.height = H;
  canvas.getContext('2d').putImageData(new ImageData(pic.back, W, H), 0, 0);
  const doc = canvas.ownerDocument || globalThis.document;
  const front = doc ? doc.createElement('canvas') : typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : null;
  if (!front) return { front: null };
  front.width = W; front.height = H;
  front.getContext('2d').putImageData(new ImageData(pic.front, W, H), 0, 0);
  return { front };
}
