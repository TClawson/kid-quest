// Coral Cove, the ocean behind the Craft House's back door: where the ocean pages' animals live
// (js/cove.js). In the village's soft storybook style like Oak Hollow (preserveart.js): warm
// hue-shifted ramps, ordered dithering, each thing edged in a darker shade of its own color. One art
// pixel per animal pixel.
//
// Seen from the side, from under the water: a sliver of sky and the moving surface at the top, then
// open water that gets deeper and bluer on the way down and to the right, then pale rippled sand.
// Kelp grows from the sand to the light at the left, a low coral garden stands in the middle, and at
// the right the sand falls away before a hazy arch and a rock wall. Three clear stretches of sand are
// for the kid's home pages (COVE.homes). The water where the animals swim is kept almost plain, so the
// kids' colors stand out; what is detailed stays at the bottom and the edges.
//
// Night is its own palette, not a tint: indigo water, the moon's path on the surface, and small
// blue-green lights in the corals. Everything here is pure pixels (covePixels, kelpPixels, shaftPixels,
// netPixels, surfPixels) or painted through put(x, y, css): no page needed.

import { mix, h2, vnoise, bayer, Buf, inEll, pixelBuffer, clamp, line } from './pixelkit.js';

const W = 960; const H = 216;

/**
 * Coral Cove's plan, in panel pixels (one animal pixel each).
 *  view: about how much of the width a tablet shows at once. surface: the water's top row; top: the highest row a
 *  swimmer's back reaches. homes: where the kid's home pages stand (x their middle, on the sand), way: how an animal is in it, 'among' (between its back and
 *  its front: the kelp), 'cave' (behind it, seen in its opening) or 'through' (behind it, seen in its opening and round it: the arch),
 *  hover: how many rows over the doorway's floor it hangs (in a cave its face is in the middle of the opening, under the arch nearly). buoy: the rope with the oak-leaf
 *  sign that leads back up to Oak Hollow (x, and its sign's box).
 */
export const COVE = {
  W, H, view: 480, surface: 13, top: 22,
  homes: [{ id: 'reef-kelp', x: 126, way: 'among', hover: 48 }, { id: 'reef-coral', x: 486, way: 'cave' }, { id: 'reef-arch', x: 762, way: 'through', hover: 36 }],
  buoy: { x: 74, sign: [64, 34, 21, 17] },
};
/** The sand's top row at x: a gentle rise at the kelp and the reef, falling away to the right. */
export const sandTop = (x) => {
  const u = clamp((x - 640) / 190, 0, 1);
  return Math.round(182 - 4 * Math.exp(-(((x - 60) / 120) ** 2)) - 5 * Math.exp(-(((x - 470) / 170) ** 2)) + 15 * u * u * (3 - 2 * u) + 1.6 * Math.sin(x / 43 + 1) + 1.1 * Math.sin(x / 17));
};

// ---------- palettes: day and night, the same keys ----------

const DAY = {
  sky: ['#a9d8f0', '#cbe8f3'], cloud: '#f4fafa', foam: ['#fbfff8', '#dff8ee', '#b9ecdf'],
  water: ['#c9f1e6', '#a6e4de', '#84d3d9', '#67c1d2', '#4fadc8', '#3e97ba', '#327fa8', '#296891', '#215279'],
  far: '#4a8fb4', near: '#347199', arch: ['#7ccad8', '#8fdce0'],
  sand: ['#5f7f8e', '#87999a', '#aeb39e', '#d0c9a4', '#e8dfb4', '#f7f0cc'],
  rock: ['#26384f', '#37506a', '#4c6a80', '#688897', '#8ba9ab', '#b1c8bf'],
  deep: ['#1d3350', '#264463', '#325877', '#42708d', '#578aa0'],
  weed: ['#2b5244', '#3f7048', '#5f9048', '#8bb04c', '#bccb5e', '#e4e08a'],
  grass: ['#28594c', '#3b7a56', '#5a9a5c', '#86bb68'],
  pink: ['#7d2f55', '#b34a74', '#de7494', '#f5a3ac', '#fdd0c8'],
  orange: ['#83392f', '#bd5b3a', '#e88a50', '#f7b679', '#fde0ab'],
  purple: ['#43356f', '#64509a', '#8d75c4', '#b6a2e2', '#dccff5'],
  yellow: ['#7d5c2c', '#b38a37', '#e0b84e', '#f4da82', '#fdf1b8'],
  green: ['#27594f', '#3e8468', '#68b083', '#9bd29a', '#cfecb8'],
  blue: ['#25406f', '#3a63a0', '#5c8bc8', '#8fb8e2', '#c9e2f4'],
  wood: ['#4a2a36', '#7a4436', '#a8663e', '#cc8a50', '#e8b674'], leaf: ['#3a7a40', '#74b44c'],
  rope: ['#8a6a4a', '#cfae7c'], buoy: ['#8c2c34', '#d24a44', '#f07c62', '#fbf5e4', '#cfc6bc'],
  shell: ['#c07f6a', '#f2c4a4', '#fdebd2'], star: ['#a8452f', '#e07a4a', '#f7b07a'],
  ink: '#1c2a44', sh: [18, 44, 78],
};
const NIGHT = {
  sky: ['#0e1535', '#1a2450'], cloud: '#2b3768', foam: ['#8fb4d8', '#4f74a8', '#355688'],
  water: ['#2c5288', '#234575', '#1d3a66', '#183159', '#14294d', '#112242', '#0e1c38', '#0b162e', '#091126'],
  far: '#122448', near: '#0c1a38', arch: ['#3f6aa8', '#20427a'],
  sand: ['#0e1830', '#16233d', '#1f304b', '#2a3e59', '#374e68', '#4a6479'],
  rock: ['#080f20', '#0e182d', '#15223a', '#1e2f48', '#2a3f58', '#3a526a'],
  deep: ['#0a1530', '#101f40', '#182c54', '#223c6a', '#305288'],
  weed: ['#0a1a26', '#10262f', '#173439', '#214542', '#2f584d', '#436e5c'],
  grass: ['#0b1c28', '#112a34', '#193a40', '#264e4e'],
  pink: ['#2a1440', '#4a2460', '#743a7c', '#9c5597', '#c07db4'],
  orange: ['#2c1836', '#522a4c', '#7f4158', '#a86068', '#c98a82'],
  purple: ['#19174a', '#2d2a6c', '#474092', '#695fb8', '#938ad8'],
  yellow: ['#2b2644', '#4b3f5e', '#776270', '#a58a7c', '#ccb092'],
  green: ['#0c2a3a', '#144852', '#1f6d6e', '#349086', '#5cb8a2'],
  blue: ['#101f4c', '#1b3a72', '#2b5a98', '#437fbe', '#6fa8dc'],
  wood: ['#1e1824', '#2c2432', '#3c3244', '#504658', '#665c6e'], leaf: ['#2a5a52', '#4a8a76'],
  rope: ['#252438', '#40405a'], buoy: ['#2a1830', '#54304a', '#7a4c62', '#8f9ab8', '#5c6688'],
  shell: ['#33344e', '#4c4f6c', '#6e7490'], star: ['#33243c', '#543c54', '#77586c'],
  ink: '#060a18', sh: [2, 5, 16], glow: ['#2fd6c4', '#8ffbe4'], moon: 566,
};
/** The night's deep blue that the animals lean toward in the Cove after dark. */
export const COVE_BLUE = [16, 30, 66];

const shade = (P, a) => `rgba(${P.sh.join(',')},${a})`;
/** A dithered pick along a ramp: v (0 .. ramp.length - 1) as flat patches with dithered borders. */
const pick = (R, v, x, y, soft = 0.4) => {
  v = clamp(v, 0, R.length - 1); const i = Math.min(R.length - 2, Math.floor(v)); const f = v - i; const lo = 0.5 - soft / 2;
  return f < lo ? R[i] : f > 1 - lo ? R[i + 1] : bayer(x, y) < (f - lo) / soft ? R[i + 1] : R[i];
};
const bump = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));

// ---------- the water, from the surface down ----------

/** How deep the water looks at a pixel, as a place on the water ramp (0 the light at the top, 8 the deepest). */
const depthAt = (x, y) => {
  const d = clamp((y - COVE.surface) / 168, 0, 1);
  return 0.5 + 5 * d ** 0.82 + 1.9 * clamp((x - 600) / 300, 0, 1) * (0.35 + 0.65 * d) - 0.8 * bump(x, 470, 210) * (1 - 0.5 * d) + (vnoise(x, y * 2.4, 46, 5) - 0.5) * 0.55;
};

function water(px, P, night) {
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    if (y < COVE.surface - 2) { px(x, y, pick(P.sky, (y / 11) * 0.95 + 0.05, x, y, 0.8)); continue; }
    let v = depthAt(x, y);
    if (night) { const m = bump(x + (y - 13) * 0.35, P.moon, 26 + y * 0.35); v -= 1.7 * m * (1 - y / 230); }   // the moon's light comes down in a broad soft path
    px(x, y, pick(P.water, v, x, y, 0.55));
  }
  // a few flat clouds over the water
  for (const [cx, w] of [[52, 26], [214, 40], [372, 22], [598, 34], [742, 24], [884, 44]]) for (let x = 0; x < w; x += 1) {
    const h = 1 + Math.round(2.4 * Math.sin((Math.PI * (x + 0.5)) / w) * (0.7 + 0.5 * h2(cx + (x >> 2), 0, 3))); for (let k = 0; k < h; k += 1) px(cx + x, 7 - k, k === 0 ? mix(P.cloud, P.sky[1], 0.45) : P.cloud);
  }
}

/** Round heads side by side: each column's top row and which head is on top there. */
function crowns(seed, step, base, r0, r1) {
  const top = new Float32Array(W).fill(H); const lit = new Float32Array(W);
  for (let cx = -r1; cx < W + r1; cx += step * (0.6 + 0.8 * h2(cx, 1, seed))) {
    const r = r0 + (r1 - r0) * h2(cx, 2, seed); const b = base(cx);
    for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(W, cx + r); x += 1) { const t = b - Math.sqrt(Math.max(0, r * r - (x + 0.5 - cx) ** 2)) * 0.8; if (t < top[x]) { top[x] = t; lit[x] = (cx - x) / r; } }
  }
  return { top, lit };
}

/** Far away, in haze: reef heads, thin kelp at the left and the arch at the right, each barely darker than its water. */
function haze(px, P) {
  const at = (x, y, c, a) => { if (x >= 0 && x < W) px(x, y, mix(pick(P.water, depthAt(x, y), x, y, 0.55), c, a)); };
  // the arch: a ring of rock standing on the far bottom
  const A = { x: 846, y: 178 };
  for (let y = 58; y < 196; y += 1) for (let x = 740; x < W; x += 1) {
    const r = Math.hypot((x - A.x) / 0.98, (y - A.y) * 1.02) + (vnoise(x, y, 9, 21) - 0.5) * 12; const inner = Math.hypot((x - A.x + 3) / 0.82, (y - A.y - 6) * 0.86) + (vnoise(x, y, 7, 22) - 0.5) * 7;
    if (r <= 92 && inner < 50) { at(x, y, P.arch[1], 0.55 * clamp((50 - inner) / 12, 0.35, 1) * clamp((y - 90) / 40, 0.5, 1)); continue; }   // the brighter water seen through it
    if (r > 92) continue;
    if ((r > 89.6 && y < A.y - 8 && bayer(x, y) < 0.8) || (inner < 51.6 && x > A.x)) { at(x, y, P.arch[0], 0.6); continue; }   // the light on its back and in its opening
    at(x, y, P.near, clamp(0.68 + (r - inner > 40 ? 0.04 : 0) + (r > 92 && y < A.y ? -0.2 : 0) + (inner < 51 ? 0.14 : 0) + (vnoise(x, y * 1.5, 6, 23) > 0.62 ? 0.12 : 0) - 0.12 * clamp((150 - y) / 90, 0, 1), 0.3, 0.9));
  }
  // far kelp: thin upright strips that fade upward
  for (let i = 0; i < 15; i += 1) {
    const x0 = 8 + i * 19 + h2(i, 1, 31) * 9; const t = 40 + h2(i, 2, 31) * 60;
    for (let y = Math.round(t); y < 178; y += 1) { const x = Math.round(x0 + 3 * Math.sin(y / 23 + i)); const a = 0.3 * clamp((y - t) / 50, 0.2, 1); at(x, y, P.near, a); at(x + 1, y, P.near, a); if ((y + i * 5) % 11 < 4) { const s = (y + i * 5) % 22 < 11 ? 1 : -1; for (let k = 1; k < 6; k += 1) at(x + (s > 0 ? 1 : 0) + s * k, y - (k >> 1), P.near, a * 0.8); } }
  }
  const back = crowns(41, 30, (x) => 172 - 9 * bump(x, 300, 110) - 14 * bump(x, 600, 90) + 22 * clamp((x - 690) / 90, 0, 1), 10, 24);
  const mid = crowns(42, 22, (x) => 181 - 7 * bump(x, 210, 60) - 8 * bump(x, 690, 60) + 20 * clamp((x - 690) / 120, 0, 1), 7, 16);
  for (let x = 0; x < W; x += 1) {
    for (let y = Math.max(20, Math.floor(back.top[x])); y < 206; y += 1) at(x, y, P.far, y < back.top[x] + 2 ? 0.2 : back.lit[x] > 0.25 && bayer(x, y) < 0.5 ? 0.3 : 0.42);
    for (let y = Math.max(20, Math.floor(mid.top[x])); y < 210; y += 1) at(x, y, P.near, y < mid.top[x] + 2 ? 0.34 : mid.lit[x] > 0.25 && bayer(x, y) < 0.5 ? 0.46 : 0.6);
  }
}

function sand(px, P) {
  for (let x = 0; x < W; x += 1) {
    const t = sandTop(x); const dark = 1.25 * clamp((x - 640) / 240, 0, 1);
    for (let y = t; y < H; y += 1) {
      const d = y - t; const wave = Math.sin((y * 1.9 + 5 * vnoise(x, y, 30, 52) + 2.2 * Math.sin(x / 27)) * 1.25);   // ripples, wider toward us
      let v = 3.5 - dark + (d === 0 ? 1.1 : 0) - clamp(d / 34, 0, 1) * 0.75 + (vnoise(x, y * 1.6, 34, 51) - 0.5) * 1.3;
      if (d > 3) v += wave > 0.8 ? 0.5 : wave < -0.8 ? -0.5 : 0;
      px(x, y, pick(P.sand, v, x, y, 0.45));
      if (d > 2 && h2(x, y, 53) < 0.006) px(x, y, P.sand[h2(y, x, 53) < 0.5 ? 1 : 5]);
    }
  }
}

function shadow(px, P, cx, cy, rx, ry, a = 0.26) {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y += 1) for (let x = Math.floor(cx - rx); x <= cx + rx; x += 1) { const d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2; if (d <= 1) px(x, y, shade(P, d < 0.45 ? a : a * 0.55)); }
}
/** The faint shadow of something swimming over the sand: put(x, y, css); up: how far over the sand it is. */
export function sandShadow(put, night, x, up, rx, row = null) {
  const a = 0.2 * clamp(1 - up / 120, 0, 1); if (a < 0.03) return;
  shadow(put, night ? NIGHT : DAY, x, Math.min(H - 5, row ?? sandTop(clamp(x, 0, W - 1)) + 9), rx * (0.7 + 0.3 * (1 - up / 160)), 2.6, a);
}

// ---------- rocks, corals and small things ----------

const soft = (R) => (t, side) => (side === 'bottom' || side === 'right' ? R[0] : mix(R[0], R[1], 0.55));
/** A Buf's shape (all '?') shaded from its ramp by how it faces the light: from the top left, over an oval. */
function shadeOval(b, R, cx, cy, rx, ry, seed, rough = 0.7) {
  b.map((c, t, x, y) => (c !== '?' ? c : pick(R, 2.5 - (((x + 0.5 - cx) / rx) * 0.75 + ((y + 0.5 - cy) / ry) * 1.25) * 1.35 + (vnoise(x, y, 4, seed) - 0.5) * rough * 2, x, y, 0.5)));
}

function boulder(px, P, cx, by, rx, ry, seed, R = P.rock) {
  shadow(px, P, cx + 3, by, rx + 3, 2.6); const b = new Buf(rx * 2 + 2, ry + 4, 3);
  b.fill(0, 0, rx * 2 + 2, ry + 3, (x, y) => (((x - rx) / rx) ** 2 + ((y - ry - 1) / ry) ** 2 + (vnoise(x, y, 6, seed) - 0.5) * 0.5 < 0.95 ? '?' : null), 'rock');
  shadeOval(b, R, rx, ry * 0.8, rx, ry, seed, 1);
  b.map((c, t, x, y) => (Math.abs(vnoise(x * 1.2, y, 7, seed + 9) - 0.5) < 0.035 ? R[1] : c));
  b.outline(soft(R)); b.blit(px, cx - rx, by - ry - 1);
}

/** Brain coral: a round head with a maze of grooves. */
function brain(px, P, cx, by, rx, ry, R, seed) {
  shadow(px, P, cx + 2, by, rx + 3, 2.4); const b = new Buf(rx * 2 + 1, ry + 3, 3);
  b.fill(0, 0, rx * 2 + 1, ry + 2, (x, y) => (inEll(x, y, rx + 0.5, ry + 1, rx + 0.4, ry) ? '?' : null), 'brain');
  shadeOval(b, R, rx, ry * 0.85, rx, ry, seed, 0.3);
  b.map((c, t, x, y) => { const m = Math.sin(vnoise(x * 1.1, y * 1.25, 8, seed) * 26); const i = R.indexOf(c); return m > 0.55 && i > 0 ? R[i - 1] : m < -0.75 && i >= 0 && i < R.length - 1 ? R[i + 1] : c; });
  b.outline(soft(R)); b.blit(px, cx - rx, by - ry - 1);
}

/** A sea fan: a flat fan of fine branches. */
function fan(px, P, cx, by, h, R, seed, lean = 0) {
  shadow(px, P, cx + 1, by, 6, 1.6); const b = new Buf(h * 3, h * 2, 4); const X = Math.round(h * 1.5); const Y = h * 2 - 2;
  const grow = (x, y, a, len, n) => {
    const x1 = x + Math.cos(a) * len; const y1 = y + Math.sin(a) * len; line(x, y, x1, y1, (u, v) => { b.set(u, v, R[n > 3 ? 1 : n > 1 ? 2 : 3], 'fan'); if (n > 4) b.set(u + 1, v, R[1], 'fan'); });
    if (!n) { b.set(x1, y1, R[4], 'fan'); return; }
    const w = 0.3 + 0.12 * h2(n, x1, seed); grow(x1, y1, a - w, len * (0.8 + 0.16 * h2(x1, y1, seed)), n - 1); grow(x1, y1, a + w * (0.8 + 0.4 * h2(y1, n, seed)), len * (0.8 + 0.16 * h2(y1, x1, seed)), n - 1);
  };
  grow(X, Y, -Math.PI / 2 + lean, h * 0.25, 5);
  const web = []; b.each((x, y) => { if (!b.get(x, y) && ((b.get(x - 1, y) && b.get(x + 1, y)) || (b.get(x, y - 1) && b.get(x, y + 1)))) web.push([x, y]); }); web.forEach(([x, y]) => b.set(x, y, R[(x + y) % 3 ? 1 : 0], 'fan'));
  b.outline((t, side) => (side === 'bottom' || side === 'right' ? R[0] : null)); b.blit(px, cx - X, by - Y);
}

/** Staghorn: stubby branches with pale tips. */
function staghorn(px, P, cx, by, h, R, seed) {
  shadow(px, P, cx + 2, by, h * 0.6, 2); const b = new Buf(h * 2, h + 4, 4); const X = h; const Y = h + 2;
  const grow = (x, y, a, len, n) => {
    const x1 = x + Math.cos(a) * len; const y1 = Math.min(Y - 2, y + Math.sin(a) * len); line(x, y, x1, y1, (u, v) => { b.set(u, v, R[2], 'horn'); b.set(u - 1, v, R[3], 'horn'); if (n) b.set(u + 1, v, R[1], 'horn'); });
    if (!n) { b.set(x1, y1, R[4], 'horn'); b.set(x1 - 1, y1, R[4], 'horn'); b.set(x1, y1 - 1, R[4], 'horn'); return; }
    grow(x1, y1, a - 0.36 - 0.2 * h2(x1, n, seed), len * 0.82, n - 1); grow(x1, y1, a + 0.32 + 0.24 * h2(y1, n, seed), len * 0.8, n - 1);
  };
  for (const a of [-2.3, -1.72, -1.25, -0.75]) grow(X + (a + 1.55) * 5, Y, a, h * 0.32, 2);
  b.outline(soft(R)); b.blit(px, cx - X, by - Y);
}

/** Tube sponges: a bunch of pipes, dark inside. */
function tubes(px, P, cx, by, list, R) {
  shadow(px, P, cx + 2, by, 10, 2.2); const b = new Buf(48, 44, 3);
  for (const [dx, h, w] of list) {
    const x0 = 24 + dx - (w >> 1); const y0 = 42 - h;
    b.fill(x0, y0, w, h, (x, y) => { const u = (x - x0 + 0.5) / w; return h2(x, y >> 1, 7 + dx) < 0.1 ? R[1] : u < 0.28 ? R[3] : u < 0.68 ? R[2] : R[1]; }, `t${dx}`);
    b.rect(x0, y0 - 1, w, 1, R[4], `t${dx}`); b.rect(x0 + 1, y0, w - 2, 1, R[0], `t${dx}`); b.rect(x0 + 1, y0 + 1, w - 2, 1, mix(R[0], R[1], 0.5), `t${dx}`);
  }
  b.outline(soft(R)); b.blit(px, cx - 24, by - 42);
}

/** Table coral: a broad cap with drooping edges on a thick foot that widens into it, and a small shelf low on one side. */
function table(px, P, cx, by, w, h, R, seed) {
  shadow(px, P, cx + 2, by, w * 0.42, 2.2); const b = new Buf(w + 12, h + 12, 3); const m = (w + 12) >> 1; const Y = h + 10; const cap = Y - h;
  const plate = (x0, y0, r, n, fat) => b.fill(0, 0, w + 12, h + 12, (x, y) => {
    const u = (x + 0.5 - x0) / r; if (Math.abs(u) > 1) return null; const t = y0 + 3.4 * u * u + 1.6 * (vnoise(x, n, 3, seed) - 0.5); const k = y - t; const thick = fat * Math.sqrt(1 - u ** 4);
    return k < 0 || k > thick ? null : k < 1.1 ? (h2(x, n, seed) < 0.5 ? R[4] : R[3]) : k < thick * 0.6 ? (h2(x >> 1, y, seed) < 0.25 ? R[3] : R[2]) : k < thick - 1 ? R[1] : R[0];
  }, `p${n}`);
  plate(m - w * 0.27, cap + h * 0.52, w * 0.2, 3, 4);
  b.fill(0, cap, w + 12, h + 1, (x, y) => { const f = clamp((y - cap) / h, 0, 1); const r = w * (0.34 * (1 - f) ** 2.2 + 0.09 + 0.07 * f ** 5); return Math.abs(x + 0.5 - m) > r ? null : x < m - r * 0.35 ? R[2] : x > m + r * 0.4 ? R[0] : R[1]; }, 'foot');
  plate(m, cap - 3, w * 0.5, 1, 6.5);
  b.outline(soft(R)); b.blit(px, cx - m, by - Y);
}

/** An anemone: a crown of soft fingers with bright tips. */
function anemone(px, P, cx, by, r, R, tip, seed) {
  shadow(px, P, cx + 1, by, r + 2, 2); const b = new Buf(r * 3, r * 2 + 4, 3); const X = Math.round(r * 1.5); const Y = r * 2 + 2;
  b.fill(X - Math.round(r * 0.6), Y - 4, Math.round(r * 1.2) + 1, 5, (x) => (x < X - r * 0.2 ? R[2] : R[1]), 'foot');
  const n = Math.round(r * 1.5); for (let i = 0; i < n; i += 1) {
    const u = (i / (n - 1)) * 2 - 1; const len = r * (1.25 - 0.45 * u * u) * (0.85 + 0.3 * h2(i, 3, seed)); const c = R[i % 3 === 0 ? 3 : i % 3 === 1 ? 2 : 1];
    for (let k = 0; k <= len; k += 0.5) { const f = k / len; const x = X + u * r * (0.45 + 0.75 * f) + Math.sin(f * 4 + i) * 0.9; const y = Y - 4 - k * (1 - 0.28 * Math.abs(u) * f); b.set(x, y, f > 0.86 ? tip : c, 'arm'); if (f < 0.6) b.set(x + 1, y, R[1], 'arm'); }
  }
  b.outline((t, side) => (side === 'top' ? null : R[0])); b.blit(px, cx - X, by - Y);
}

/** A giant clam: a wavy shell standing open, blue lips along its edge. */
function clam(px, P, cx, by, rx) {
  shadow(px, P, cx + 1, by, rx + 3, 2.4); const b = new Buf(rx * 2 + 3, 20, 3); const R = P.shell; const Y = 18;
  b.fill(0, 0, rx * 2 + 3, 20, (x, y) => { const u = (x - rx - 1) / rx; if (Math.abs(u) > 1) return null; const lip = Y - 9 - 2.2 * Math.cos(u * 9.4) * (1 - u * u) + 5 * u * u; const low = Y - 1 - 5 * u * u; return y < lip || y > low ? null : y < lip + 1 ? P.blue[4] : y < lip + 3 ? P.blue[2] : (Math.cos(u * 9.4) > 0.2 ? R[2] : Math.cos(u * 9.4) > -0.5 ? R[1] : R[0]); }, 'clam');
  b.fill(0, 0, rx * 2 + 3, 20, (x, y) => { const u = (x - rx - 1) / (rx * 0.94); if (Math.abs(u) > 1 || b.get(x, y)) return null; const top = Y - 14 - 2 * Math.cos(u * 9.4) * (1 - u * u) + 7 * u * u; return y < top || y > Y - 5 ? null : y < top + 1.5 ? R[1] : P.blue[y < top + 3 ? 1 : 0]; }, 'back');
  b.outline(soft([mix(P.ink, R[0], 0.45), R[0]])); b.blit(px, cx - rx - 1, by - Y);
}

function tuft(px, P, x, y, n, tall, seed) {
  for (let i = 0; i < n; i += 1) { const h = tall * (0.55 + 0.6 * h2(i, x, seed)); const lean = (i - (n - 1) / 2) * 0.5 + (h2(x, i, seed) - 0.5); for (let k = 0; k < h; k += 1) px(Math.round(x + i * 1.6 - n * 0.8 + lean * (k / h) ** 1.6 * 4), y - k, k > h - 2 ? P.grass[3] : i % 2 ? P.grass[2] : P.grass[1]); }
}
function star(px, P, x, y) {
  for (const [dx, dy, c] of [[0, -3, 1], [0, -2, 1], [-3, -1, 1], [-2, -1, 1], [-1, -1, 2], [0, -1, 2], [1, -1, 1], [2, -1, 1], [3, -1, 0], [-1, 0, 1], [0, 0, 2], [1, 0, 1], [-1, 1, 1], [1, 1, 0], [-2, 2, 1], [2, 2, 0]]) px(x + dx, y + dy, P.star[c]);
}
function scallop(px, P, x, y) { for (const [dy, x0, w] of [[0, 2, 1], [1, 1, 3], [2, 0, 5], [3, 0, 5], [4, 1, 3]]) for (let i = 0; i < w; i += 1) px(x + x0 + i, y + dy, dy === 4 ? P.shell[0] : (x0 + i) % 2 ? P.shell[1] : P.shell[2]); }
function urchin(px, P, x, y) { const R = P.purple; for (let a = 0; a < 12; a += 1) { const u = Math.PI + (Math.PI * a) / 11; line(x, y, x + Math.cos(u) * 6, y + Math.sin(u) * 6, (i, j) => px(i, j, R[1])); } for (let j = -3; j <= 0; j += 1) for (let i = -3; i <= 3; i += 1) if (inEll(i, j, 0.5, 0.5, 3.4, 3.6)) px(x + i, y + j, i + j < -2 ? R[2] : R[0]); }

function reef(px, P) {
  const s = (x) => sandTop(x) + 3;
  // the kelp's foot, left
  boulder(px, P, 14, s(14) + 5, 26, 24, 61); boulder(px, P, 46, s(46) + 6, 15, 10, 62);
  tubes(px, P, 30, s(30) + 9, [[-5, 13, 5], [2, 18, 6], [8, 10, 5]], P.purple);
  brain(px, P, 196, s(196) + 4, 13, 10, P.green, 63); boulder(px, P, 226, s(226) + 5, 19, 13, 64); anemone(px, P, 208, s(208) + 11, 6, P.pink, P.yellow[3], 65);
  // the coral garden, on either side of the clear stretch in the middle: the tall and the pale at the back, round heads in front
  boulder(px, P, 356, s(356) + 2, 46, 17, 66); boulder(px, P, 406, s(406) + 3, 22, 10, 60);
  fan(px, P, 326, s(326) - 2, 40, P.purple, 67, -0.12); table(px, P, 366, s(366) - 8, 46, 20, P.orange, 68); fan(px, P, 402, s(402) - 4, 26, P.pink, 59, 0.16);
  staghorn(px, P, 392, s(392) + 5, 21, P.yellow, 70); tubes(px, P, 424, s(424) + 7, [[-5, 10, 4], [0, 16, 5], [6, 8, 4]], P.blue); brain(px, P, 344, s(344) + 8, 21, 18, P.pink, 69);
  brain(px, P, 374, s(374) + 10, 10, 8, P.green, 58); anemone(px, P, 316, s(316) + 10, 8, P.green, P.pink[3], 71); anemone(px, P, 410, s(410) + 12, 6, P.purple, P.pink[4], 57);
  boulder(px, P, 604, s(604) + 2, 42, 16, 72); boulder(px, P, 560, s(560) + 4, 16, 8, 56);
  fan(px, P, 630, s(630) - 2, 46, P.pink, 73, 0.1); table(px, P, 590, s(590) - 9, 38, 17, P.green, 55); staghorn(px, P, 566, s(566) + 3, 20, P.blue, 74); tubes(px, P, 646, s(646) + 7, [[-7, 17, 5], [0, 26, 6], [7, 13, 5]], P.orange);
  brain(px, P, 614, s(614) + 9, 18, 15, P.yellow, 75); brain(px, P, 584, s(584) + 11, 11, 9, P.purple, 76); anemone(px, P, 552, s(552) + 12, 7, P.orange, P.yellow[4], 77); anemone(px, P, 634, s(634) + 13, 5, P.blue, P.blue[4], 54);
  // toward the deep, right
  clam(px, P, 748, s(748) + 9, 13);
  boulder(px, P, 694, s(694) + 4, 14, 10, 78, P.deep); boulder(px, P, 712, s(712) + 7, 9, 6, 79, P.deep);
  for (const [x, n, h] of [[92, 5, 11], [158, 4, 9], [172, 5, 13], [262, 6, 12], [286, 4, 8], [300, 5, 10], [444, 4, 8], [530, 4, 9], [668, 5, 11], [680, 3, 8]]) tuft(px, P, x, s(x) + 2, n, h, 81);
  star(px, P, 142, s(142) + 13); star(px, P, 520, s(520) + 17); star(px, P, 732, s(732) + 9); scallop(px, P, 108, s(108) + 17); scallop(px, P, 276, s(276) + 15); scallop(px, P, 462, s(462) + 14); scallop(px, P, 654, s(654) + 17); urchin(px, P, 252, s(252) + 9); urchin(px, P, 676, s(676) + 11);
}

/** Where the rock wall at the right begins in a row. */
const wallEdge = (y) => 934 - 16 * bump(y, 52, 22) - 13 * bump(y, 118, 20) - 26 * clamp((y - 150) / 60, 0, 1) + (vnoise(0, y, 9, 91) - 0.5) * 10 + 22 * clamp((40 - y) / 22, 0, 1);
/** The rock wall that frames the right edge, with ledges and a few soft things growing on them. */
function wall(px, P) {
  for (let y = 18; y < H; y += 1) { const e = wallEdge(y); for (let x = Math.floor(e); x < W; x += 1) {
    const d = x - e; const up = wallEdge(y - 4) - e;   // a ledge's top catches the light
    const v = 2 + (d < 1.5 ? -1.2 : 0) + clamp(up * 0.35, -1.4, 1.6) - clamp(d / 60, 0, 1) - y / 190 + (vnoise(x, y * 1.4, 7, 92) - 0.5) * 1.8; px(x, y, d < 1 && up > -0.5 ? mix(P.deep[4], P.arch[0], 0.5) : pick(P.deep, v, x, y, 0.5));
  } }
  fan(px, P, 921, 44, 20, P.purple, 93, -0.5); anemone(px, P, 926, 108, 5, P.orange, P.yellow[3], 94); tubes(px, P, 934, 170, [[-7, 9, 4], [-2, 14, 5], [4, 8, 4]], P.blue);
}

/** The buoy at the surface, its rope down to a stone, and the wooden sign on it: an oak leaf, the way up to Oak Hollow. */
function buoy(px, P) {
  const { x, sign } = COVE.buoy; const foot = sandTop(x) + 6;
  for (let y = 18; y < foot; y += 1) { const u = x + Math.round(1.2 * Math.sin(y / 26)); px(u, y, P.rope[(y >> 1) % 2]); }
  boulder(px, P, x, foot + 1, 7, 5, 95);
  const b = new Buf(15, 15, 2); b.fill(0, 0, 15, 15, (i, j) => (inEll(i, j, 7.5, 8, 6.6, 6.2) ? (j < 5 ? P.buoy[i < 6 ? 2 : 1] : j < 9 ? P.buoy[i < 10 ? 3 : 4] : P.buoy[i < 6 ? 1 : 0]) : null), 'buoy'); b.rect(6, 0, 3, 2, P.buoy[4], 'buoy'); b.outline(() => P.ink); b.blit(px, x - 7, 5);
  const [sx, sy, w, h] = sign; const s = new Buf(w, h, 2); s.fill(0, 0, w, h, (i, j) => ((i === 0 || i === w - 1) && (j === 0 || j === h - 1) ? null : j === 0 || i === 0 ? P.wood[4] : j === h - 1 || i === w - 1 ? P.wood[2] : (j === 6 || j === 12) ? P.wood[2] : P.wood[3]), 'board'); s.outline(() => P.wood[0]);
  ['..ll.......', '.lLLl...u..', 'lLLLl..uuu.', '.lLLl.uu.uu', 'lLLLl.u...u', '.lLl.......', '..l........', '..l........'].forEach((r, j) => [...r].forEach((c, i) => { if (c !== '.') s.set(5 + i, 4 + j, c === 'l' ? P.leaf[0] : c === 'L' ? P.leaf[1] : P.wood[0]); }));
  s.blit(px, sx, sy);
}

// ---------- the whole cove ----------

const kept = new Map();
const once = (key, make) => { if (!kept.has(key)) kept.set(key, make()); return kept.get(key); };

/** Coral Cove's still pixels (RGBA, COVE.W x COVE.H), by day or by night. Kept: shared, don't change them. */
export function covePixels(night = false) {
  return once(`cove ${night}`, () => {
    const P = night ? NIGHT : DAY; const { px, data } = pixelBuffer(W, H);
    const grown = new Uint8Array(W * H); const mark = (x, y, c, w, h) => { px(x, y, c, w, h); if (c && c[0] === '#' && x >= 0 && x < W && y >= 0 && y < H) grown[Math.round(y) * W + Math.round(x)] = 1; };
    water(px, P, night); haze(px, P); wall(px, P); sand(px, P); reef(mark, P); buoy(px, P);
    if (night) for (let i = 0; i < 420; i += 1) {   // small living lights on the corals
      const x = Math.round(300 + 370 * h2(i, 1, 96)); const y = Math.round(sandTop(x) - 44 + h2(i, 2, 96) * 50); if (!grown[y * W + x]) continue;
      px(x, y, i % 3 ? P.glow[0] : P.glow[1]); if (i % 4 === 0) for (const [u, v] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) px(x + u, y + v, 'rgba(47,214,196,0.35)');
    }
    if (night) for (let i = 0; i < 26; i += 1) { const y = 40 + Math.round(132 * h2(i, 3, 96)); const x = Math.round(wallEdge(y) + 1 + 22 * h2(i, 4, 96) ** 2); px(x, y, i % 3 ? P.glow[0] : P.glow[1]); if (i % 3 === 0) for (const [u, v] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) px(x + u, y + v, 'rgba(47,214,196,0.35)'); }   // and on the wall
    return data;
  });
}

/** How many pictures a sway of the kelp and a roll of the surface take. */
export const KELP_STEPS = 16;
export const SURF_STEPS = 8;
/** The kelp's stalks: [x, height, seed, how far it leans]; the ones in front of the animals. */
const STALKS = { back: [[8, 168, 1, 8], [24, 150, 2, 10], [40, 166, 3, 7], [58, 118, 4, 9], [206, 128, 5, -6], [222, 158, 6, 6], [240, 108, 7, 8]], front: [[-3, 172, 8, 12], [16, 92, 9, 9]] };
/** The box the kelp's pictures cover: from the panel's top left corner. */
export const KELP_BOX = { w: 290, h: H };

function stalk(px, P, x, tall, seed, lean, turn, dim) {
  const R = P.weed; const base = sandTop(clamp(x, 0, W - 1)) + 8; const at = (k) => x + lean * (k / tall) ** 1.5 + (1 + 6 * (k / tall) ** 1.4) * Math.sin(turn + seed * 1.7 - k / 30);
  for (let k = 0; k < tall; k += 1) { const u = Math.round(at(k)); px(u, base - k, R[1 - (dim ? 1 : 0)]); px(u + 1, base - k, R[2 - (dim ? 1 : 0)]); }
  for (let k = 14, i = 0; k < tall; k += 9, i += 1) {   // a blade at each joint, by turns left and right, a float at its foot
    const s = (i + seed) % 2 ? 1 : -1; const u = at(k); const y = base - k; const len = 13 - 4 * Math.abs(k / tall - 0.5) + 3 * h2(i, seed, 97); const flap = Math.sin(turn + seed - k / 24 - 0.8) * 0.28;
    for (let j = 0; j <= len; j += 0.5) { const f = j / len; const bx = u + s * (2 + j); const by = y - j * (0.62 + flap * s) + f * f * 5; const wide = 2.6 * Math.sin(Math.PI * Math.min(1, f * 0.94 + 0.06)); for (let q = -wide; q <= wide; q += 1) { const lit = q < -wide * 0.2 ? 1 : 0; px(Math.round(bx), Math.round(by + q), R[clamp((i % 3 === 0 ? 4 : 3) - (lit ? 0 : 1) - (dim ? 2 : 0), 0, 5)]); } }
    px(Math.round(u + s * 2), Math.round(y - 1), R[dim ? 3 : 5]); px(Math.round(u + s * 2), Math.round(y), R[dim ? 2 : 4]); px(Math.round(u + s * 3), Math.round(y - 1), R[dim ? 2 : 4]);
  }
}
/** The kelp at one step of its sway, clear all round: { w, h, data }. front: the stalks nearest to us, darker. */
export function kelpPixels(night = false, step = 0, front = false) {
  return once(`kelp ${night} ${step} ${front}`, () => {
    const { px, data } = pixelBuffer(KELP_BOX.w, KELP_BOX.h); const turn = (step / KELP_STEPS) * 2 * Math.PI;
    for (const [x, tall, seed, lean] of STALKS[front ? 'front' : 'back']) stalk(px, night ? NIGHT : DAY, x, tall, seed, lean, turn, front);
    return { ...KELP_BOX, data };
  });
}

/** The light coming down through the water, clear all round: two sets that take turns (k 0 and 1), as wide as the panel and SHAFT_H high. */
export const SHAFT_H = 176;
export function shaftPixels(night = false, k = 0) {
  return once(`shaft ${night} ${k}`, () => {
    const { px, data } = pixelBuffer(W, SHAFT_H); const rgb = night ? '150,190,240' : '250,255,236';
    const list = night ? (k ? [[NIGHT.moon - 18, 11]] : [[NIGHT.moon + 10, 15]]) : k ? [[286, 18], [372, 9], [504, 26], [650, 14], [836, 16]] : [[318, 10], [430, 24], [560, 11], [604, 18], [760, 14], [150, 12]];
    for (const [x0, wide] of list) for (let y = COVE.surface + 3; y < SHAFT_H; y += 1) {
      const f = (y - COVE.surface) / (SHAFT_H - COVE.surface); const w = wide * (0.7 + 0.9 * f); const c = x0 - (y - COVE.surface) * 0.42; const a = (night ? 0.12 : 0.32) * (1 - f) ** 0.8;
      for (let x = Math.floor(c - w / 2); x < c + w / 2; x += 1) { const e = Math.min(x - c + w / 2, c + w / 2 - x) / 3; const q = a * clamp(e, 0.35, 1); const s = Math.floor(q * 40 + bayer(x, y)) / 40; if (s > 0) px(x, y, `rgba(${rgb},${s.toFixed(3)})`); }
    }
    return { w: W, h: SHAFT_H, data };
  });
}

/** The net of light that the waves throw on the sand, NET_H rows from NET_TOP down, clear between its threads; at night only a few dapples in the moon's path. */
export const NET_STEPS = 12;
export const NET_TOP = 172;
export const NET_H = H - NET_TOP;
export function netPixels(night = false, step = 0) {
  return once(`net ${night} ${step}`, () => {
    const { px, data } = pixelBuffer(W, NET_H); const t = (step / NET_STEPS) * 2 * Math.PI; const rgb = night ? '120,164,226' : '255,252,222';
    for (let x = 0; x < W; x += 1) for (let y = sandTop(x) + 1; y < H; y += 1) {
      const d = (y - sandTop(x)) / 34; const n = vnoise(x + 7 * Math.cos(t), y * 2.7 + 7 * Math.sin(t), 17, 121) + 0.5 * (vnoise(x - 5 * Math.sin(t), y * 2.7 + 5 * Math.cos(t), 8, 122) - 0.5); const near = Math.abs(n - 0.5); if (near > 0.05) continue;
      const a = (night ? 0.24 * bump(x, NIGHT.moon - 70, 190) : 0.5 - 0.3 * clamp((x - 640) / 240, 0, 1)) * (near < 0.022 ? 1 : 0.45) * (1 - 0.35 * d); if (a > 0.03) px(x, y - NET_TOP, `rgba(${rgb},${a.toFixed(3)})`);
    }
    return { w: W, h: NET_H, data };
  });
}

/** The water's surface at one step of its roll, SURF_H rows from the panel's top, clear over and under it. */
export const SURF_H = 24;
export function surfPixels(night = false, step = 0) {
  return once(`surf ${night} ${step}`, () => {
    const P = night ? NIGHT : DAY; const { px, data } = pixelBuffer(W, SURF_H); const t = (step / SURF_STEPS) * 2 * Math.PI;
    for (let x = 0; x < W; x += 1) {
      const y = COVE.surface - 1 + Math.round(1.1 * Math.sin(x / 13 + t) + 0.9 * Math.sin(x / 29 - t) + 0.5 * Math.sin(x / 7 + 2 * t)); const m = night ? bump(x, P.moon, 34) : 1;
      px(x, y, night ? mix(P.foam[1], P.foam[0], m) : P.foam[0]); px(x, y + 1, night ? mix(P.foam[2], P.foam[0], m * 0.8) : P.foam[bayer(x, y) < 0.6 ? 1 : 2]);
      for (let k = 2; k < 9; k += 1) { const g = Math.sin(x / (5 + k) + k * 2.1 + t * (k % 2 ? 1 : -1)) + 0.6 * Math.sin(x / 11 - k + t); if (g > 0.95 + k * 0.07 - (night ? 0.7 * m - 0.55 : 0)) px(x, y + k, night ? mix(P.water[0], P.foam[0], m * 0.85) : P.foam[k < 4 ? 1 : 2]); }   // glints under it
    }
    return { w: W, h: SURF_H, data };
  });
}

/** A small school of silver fish round (x, y), n of them; t seconds; face 1 or -1; wide: how far apart they are (more when scared). */
export function paintSchool(put, night, x, y, t, { n = 11, face = 1, wide = 1 } = {}) {
  const c = night ? ['#2c4a78', '#48699a', '#7f9fc4'] : ['#3f7fa4', '#a8dce4', '#f0fcf8'];
  for (let i = 0; i < n; i += 1) {
    const fx = Math.round(x + ((i % 4) * 11 - 16 + 5 * h2(i, 1, 98)) * wide * -face + 2 * Math.sin(t * 1.3 + i)); const fy = Math.round(y + (Math.floor(i / 4) * 8 - 8 + 5 * h2(i, 2, 98)) * wide + 1.5 * Math.sin(t * 1.9 + i * 2)); const s = Math.floor(t * 6 + i) % 2;
    for (const [u, v, k] of [[2, 0, 1], [1, 0, 2], [0, 0, 1], [-1, 0, 1], [1, -1, 0], [0, -1, 0], [-1, -1, 0], [0, 1, 1], [-2, 0, 0], [-3, s ? -1 : 0, 0], [-3, s ? 1 : 0, 0]]) put(fx + u * face, fy + v, c[k]);
  }
}

/** A bubble r pixels across (1 to 9) at (x, y). */
export function paintBubble(put, night, x, y, r, a = 1) {
  x = Math.round(x); y = Math.round(y); const rim = night ? `rgba(150,196,236,${0.75 * a})` : `rgba(240,255,250,${0.9 * a})`; const shine = `rgba(255,255,255,${a})`;
  if (r > 4) {   // a big one: a ring with a clear middle and a glint
    const m = r / 2; for (let j = 0; j < r; j += 1) for (let i = 0; i < r; i += 1) { const d = Math.hypot(i + 0.5 - m, j + 0.5 - m); if (d <= m && d > m - 1.1) put(x + i, y + j, rim); else if (d < m) put(x + i, y + j, `rgba(255,255,255,${(night ? 0.08 : 0.2) * a})`); }
    const g = Math.max(1, Math.round(r * 0.28)); put(x + g, y + g, shine); put(x + g + 1, y + g, shine); put(x + g, y + g + 1, shine); return;
  }
  if (r < 2) { put(x, y, rim); return; }
  if (r < 3) { put(x, y, shine); put(x + 1, y, rim); put(x, y + 1, rim); put(x + 1, y + 1, rim); return; }
  if (r < 4) { for (const [u, v] of [[1, 0], [0, 1], [2, 1], [1, 2]]) put(x + u, y + v, rim); put(x + 1, y + 1, `rgba(255,255,255,${0.2 * a})`); return; }
  for (const [u, v] of [[1, 0], [2, 0], [0, 1], [0, 2], [3, 1], [3, 2], [1, 3], [2, 3]]) put(x + u, y + v, rim); put(x + 1, y + 1, shine); for (const [u, v] of [[2, 1], [1, 2], [2, 2]]) put(x + u, y + v, `rgba(255,255,255,${0.16 * a})`);
}

/** A speck of the sea sparkle that lights up where the water is stirred at night; a from 1 down to 0 as it fades. */
export function paintSparkle(put, x, y, a) {
  x = Math.round(x); y = Math.round(y); put(x, y, `rgba(190,255,240,${a})`); const s = `rgba(47,214,196,${0.55 * a})`; put(x - 1, y, s); put(x + 1, y, s); put(x, y - 1, s); put(x, y + 1, s);
}
