// The pictures of the Florida Keys' secret show (oldman.js): the old fisherman, his skiff with the
// patched sail, the marlin that is longer than the boat, the sharks, the lions he dreams about.
//
// The marlin is worked out point by point (fishAt), so it can be drawn at any size, turned and bent
// any way, and with bites taken out of it (down to its bones), and its pixels always stay fine.

import { bayer, clamp, hexRgb, h2, vnoise, inEll } from './pixelkit.js';
import { sheet, limb, chain } from './keyssprites.js';

const INK = '#1e1838';
const kept = new Map();
const keep = (key, make) => { let c = kept.get(key); if (!c) { c = make(); kept.set(key, c); if (kept.size > 160) kept.delete(kept.keys().next().value); } return c; };

/** A w x h canvas painted by at(x, y) -> a color or null, with a line of `edge` round it (null: none). */
export function painted(w, h, at, edge = INK) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const data = new Uint8ClampedArray(w * h * 4); const rgb = new Map();
  const put = (i, col) => { let v = rgb.get(col); if (!v) { v = hexRgb(col); rgb.set(col, v); } data[i] = v[0]; data[i + 1] = v[1]; data[i + 2] = v[2]; data[i + 3] = 255; };
  const full = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const col = at(x, y); if (col) { full[y * w + x] = 1; put((y * w + x) * 4, col); } }
  if (edge) for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const i = y * w + x; if (!full[i] && ((x && full[i - 1]) || (x < w - 1 && full[i + 1]) || (y && full[i - w]) || (y < h - 1 && full[i + w]))) put(i * 4, edge); }
  c.getContext('2d').putImageData(new ImageData(data, w, h), 0, 0);
  return c;
}
/** A height along a row of [u, height] points, smoothly in between. */
const along = (pts, u) => { if (u <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i += 1) if (u <= pts[i][0]) { const [a, ya] = pts[i - 1]; const [b, yb] = pts[i]; const k = (u - a) / (b - a); return ya + (yb - ya) * k * k * (3 - 2 * k) * 0.5 + (yb - ya) * k * 0.5; } return pts.at(-1)[1]; };

// ---------- the marlin ----------

export const FISH = 190; // how long it is, tail to the tip of its bill, in map pixels (the skiff is 84)
const TOPS = [[20, 2.2], [38, 4.2], [68, 9], [98, 13.6], [122, 15.6], [136, 12.4], [147, 6], [153, 2.4]];
const BOTS = [[20, 2.2], [38, 4.4], [68, 10], [98, 13.8], [120, 13], [135, 9.4], [146, 4.4], [153, 1]];
const BACK = ['#131745', '#1c2a72', '#2443a4', '#2f6cd2', '#45a0ea', '#86d2f2', '#c6e8f0', '#eef8f8', '#ffffff'];
const FIN = ['#161a4c', '#242f80', '#3450b4', '#5a7ede'];
const BONE = ['#7e6c74', '#b8a694', '#e2d4b8', '#fbf2dc'];
const ribs = (u, v, w) => { const k = (((u + Math.abs(v) * 0.7) % 6.5) + 6.5) % 6.5; return k < 1.9 && w < 0.94; };

/** The marlin at a point: u along it (0 its tail, 190 its bill), v down from its middle. bones: how it looks once it is eaten. */
function fishAt(u, v, x, y, bones) {
  const dith = bayer(x, y) - 0.5; const a = Math.abs(v);
  // its tail: a great crescent
  if (u < 26 && a < 30) {
    const front = 25 - a * 0.74 - (a > 20 ? (a - 20) * 0.1 : 0); const back = 15 - a * 0.36 + (a < 6 ? (6 - a) * 0.5 : 0);
    if (u <= front && u >= back) return bones ? (Math.floor(a * 0.8 + u * 0.25) % 3 ? BONE[2] : BONE[1]) : FIN[clamp(Math.round(1.6 - (v > 0 ? 0.7 : -0.6) + (front - u < 2 ? 1 : 0) + dith), 0, 3)];
  }
  // its bill
  if (u > 150 && u <= FISH) { const r = 2.5 * (1 - (u - 150) / 44); const c = -1.6 - (u - 150) * 0.05; if (Math.abs(v - c) <= r) return bones ? (v < c ? BONE[3] : BONE[1]) : v < c - r * 0.2 ? BACK[2] : BACK[clamp(Math.round(5 + dith), 4, 6)]; if (u > 164) return null; }
  const top = along(TOPS, u); const bot = along(BOTS, u);
  if (u < 20 || u > 164) return null;
  // the fins: the high one on its back, folded down behind; a long one at its side; a small one under it
  const over = -v - top;
  if (over > 0 && u > 56) {
    const s = u + over * 0.55; const high = s > 137 ? 0 : s > 126 ? 23 * (1 - ((s - 126) / 11) ** 2) : s > 108 ? 8 + 15 * ((s - 108) / 18) ** 1.6 : s > 60 ? 4 + 4 * ((s - 60) / 48) : 0;
    if (over < high && !(bones && over > high * 0.62)) return bones ? (s % 5 < 1.6 ? BONE[2] : null) : s % 5 < 1.2 ? FIN[0] : FIN[clamp(Math.round(1.3 + over / Math.max(high, 1) * 1.6 + dith), 0, 3)];
    return null;
  }
  if (v > bot && u > 58 && u < 80) { const d = v - bot; const s = u + d * 0.6; if (d < 11 && s > 72 - (11 - d) * 0.5 && s < 80 - d * 0.35) return bones ? BONE[1] : FIN[clamp(Math.round(1 + dith), 0, 3)]; }
  const w = v < 0 ? v / top : v / bot;
  // its long side fin, swept back
  if (!bones) { const fu = (127 - u) / 30; if (fu > 0 && fu < 1) { const mid = 5 + fu * 21; const r = 3.4 * (1 - fu) + 0.5; if (Math.abs(v - mid) < r) return FIN[v < mid - r * 0.3 ? 3 : 1]; } }
  if (Math.abs(w) > 1) return null;
  const eye = Math.hypot(u - 140, v + 2.6);
  if (bones) {
    if (u > 126) return eye < 3.6 ? INK : u > 143 && v > 1 && v < 2.2 ? INK : u < 131 && a > 2.4 && Math.floor(a) % 3 === 0 ? null : BONE[clamp(Math.round(2.3 - w * 1.2 + dith), 0, 3)];
    if (a < 2.1) return u % 6.5 < 1.3 ? BONE[1] : v < -0.4 ? BONE[3] : BONE[2];
    return ribs(u, v, Math.abs(w)) ? (v < 0 ? BONE[3] : BONE[2]) : null;
  }
  if (eye < 3.5) return eye < 1.9 ? (u < 140 && v < -2.6 && eye > 0.5 ? '#ffffff' : INK) : eye < 2.8 ? '#ffd84a' : BACK[0];
  if (u > 142 && v > 1.2 && v < 2.3) return BACK[0]; // its mouth
  if (u > 128 && u < 131.4 && a < 9 - Math.abs(u - 129)) return BACK[u < 129.6 ? 1 : 4]; // its gill
  let l = w < -0.9 ? 3 : w < -0.05 ? 1 + (w + 0.9) * 1.8 : w < 0.16 ? 3.4 + (w + 0.05) * 6 : w < 0.8 ? 5 + (w - 0.16) * 3.6 : 6;
  l += (vnoise(u, v, 6, 3) - 0.5) * 0.7;
  const band = (((u + w * 4) % 12) + 12) % 12;
  if (band < 3 && u < 126 && u > 34 && w > -0.82 && w < 0.42) return ['#6a56d0', '#8a7cf0', '#a8a8ff'][clamp(Math.round(0.8 + w * 1.6 + dith), 0, 2)]; // its lavender stripes
  return BACK[clamp(Math.round(l + dith * 0.9), 0, 8)];
}

// where the sharks bite, in turn: [along it, down it, how big]
export const BITES = [[108, 7, 14], [44, -2, 13], [116, -9, 13], [66, -5, 15], [86, 7, 15], [120, 6, 13], [34, 3, 10], [84, -10, 14], [58, 8, 14], [128, -11, 12], [100, -4, 15], [76, 2, 16]];
/**
 * The marlin, drawn turned by `turn` (radians), bent by `bend` (-1..1: its nose and tail up or down),
 * `size` times as long, with the first `bites` bites gone; 'flat': only its dark shape. Its middle is
 * the middle of the canvas.
 */
export const marlin = ({ turn = 0, bend = 0, size = 1, bites = 0, flat = null } = {}) => keep(`marlin|${turn.toFixed(2)}|${bend.toFixed(1)}|${size}|${bites}|${flat}`, () => {
  const R = FISH * 0.53 * size; const c = Math.cos(-turn); const s = Math.sin(-turn);
  const w = Math.ceil(Math.abs(c) * R * 2 + Math.abs(s) * 74 * size) + 6; const h = Math.ceil(Math.abs(s) * R * 2 + Math.abs(c) * 74 * size + Math.abs(bend) * 14 * size) + 6;
  return painted(w, h, (x, y) => {
    const dx = (x + 0.5 - w / 2) / size; const dy = (y + 0.5 - h / 2) / size;
    const p = dx * c - dy * s; const u = p + FISH / 2; if (u < 0 || u > FISH) return null;
    const v = dx * s + dy * c - bend * 14 * ((p / (FISH / 2)) ** 2 - 0.3); if (Math.abs(v) > 42) return null;
    let gone = bites >= BITES.length && u > 26 && u < 128;
    for (let i = 0; !gone && i < bites; i += 1) { const [bu, bv, br] = BITES[i]; const a = Math.atan2(v - bv, u - bu); gone = Math.hypot(u - bu, v - bv) < br + Math.abs(Math.sin(a * 6)) * 2 - 1; }
    const col = fishAt(u, v, x, y, gone || bites >= BITES.length);
    return col && flat ? flat : col;
  }, flat ? null : INK);
});

// ---------- the skiff ----------

const HULL = ['#24465a', '#2f6a78', '#44929a', '#66b8b4', '#9adad0'];
const PLANK = ['#4a3240', '#74504a', '#9c7458', '#c49c70', '#e8c898'];
/** Its rail, and its keel, at x of 84 (the bow at the right). */
export const rail = (x) => (x > 30 ? 10 - 8 * ((x - 30) / 54) ** 2 : 10 - 3 * ((30 - x) / 30) ** 2);
const keel = (x) => 25 - Math.max(0, (x - 48) / 36) ** 2 * 21 - Math.max(0, (10 - x) / 10) * 3;
/** The hull's near side: old boards under faded paint. 86 x 30, its rail at rail(x) + 1. */
export const hull = () => keep('hull', () => painted(86, 30, (X, Y) => {
  const x = X - 1; const y = Y - 1; if (x < 0 || x > 83) return null; const t = rail(x); const k = keel(x); if (y < t || y > k) return null;
  const d = y - t; const run = d / Math.max(k - t, 1);
  if (d < 1) return PLANK[4]; if (d < 2.2) return PLANK[2]; if (d < 3) return PLANK[0];
  const seam = Math.abs(((run * 4) % 1) - 0.06) < 0.09 && run < 0.95; const worn = vnoise(x, y * 2.2, 7, 5) > 0.68;
  const l = 2.7 - run * 1.9 + (h2(x >> 2, Math.floor(run * 4), 2) - 0.5) * 0.7 + (bayer(X, Y) - 0.5) * 0.6;
  if (seam) return worn ? PLANK[0] : HULL[0];
  return worn ? PLANK[clamp(Math.round(l), 0, 3)] : HULL[clamp(Math.round(l + 0.5), 0, 4)];
}));
/** The mast with the sail, patched and patched again: 54 x 62; the mast is at x 46, its foot goes on below. */
export const sail = (full = 0) => keep(`sail|${full}`, () => painted(54, 62, (X, Y) => {
  const x = X - 1; const y = Y - 1;
  if (x >= 45 && x <= 47 && y >= 0) return PLANK[x === 45 ? 3 : x === 46 ? 2 : 1];
  if (y < 3 || x > 45) return null;
  const boom = 44 - (45 - x) * 0.06; if (y > boom && y < boom + 2 && x > 1) return PLANK[2];
  const u = (y - 3) / 41; if (u > 1 || u < 0) return null; const edge = 45 - 42 * u - Math.sin(u * Math.PI) * (3 + full * 3); if (x < edge) return null;
  const patch = [[22, 28, 9, 9, '#c86a5a'], [33, 14, 8, 8, '#7a9ac0'], [12, 38, 9, 6, '#d8a84a'], [34, 33, 9, 9, '#8ab07a']].find(([a, b, w, h]) => x >= a && x < a + w && y >= b && y < b + h);
  const fold = Math.sin((x - edge) * 0.32 + y * 0.1) * 0.8 + (bayer(X, Y) - 0.5) * 0.8;
  if (patch) { const [a, b, w, h, c] = patch; const rim = x === a || y === b || x === a + w - 1 || y === b + h - 1; return rim ? ((x + y) % 3 ? '#f8ecd0' : '#8a6a5a') : fold > 0.4 ? mixUp(c) : c; }
  return ['#b09a88', '#d2bfa2', '#ecdcba', '#fbf2d8'][clamp(Math.round(2.1 + fold - (x < edge + 2 ? 1 : 0)), 0, 3)];
}));
const mixUp = (c) => { const [r, g, b] = hexRgb(c); return `#${[r, g, b].map((v) => Math.round(v + (255 - v) * 0.25).toString(16).padStart(2, '0')).join('')}`; };

// ---------- the old man ----------

const SKIN = ['#6a3430', '#94503c', '#bc7250', '#d8946a', '#f0b88c'];
const SHIRT = ['#3e4a76', '#56699c', '#7690c0', '#9cb6da', '#c6daee'];
const HAT = ['#8a5c30', '#b88640', '#dcb05a', '#f2d484', '#fff0b4'];
const HAIR = ['#a4a4bc', '#cccede', '#eceef4', '#ffffff'];
const edges = { skin: '#4a2430', shirt: '#28305a', hat: '#5e3a2a', hair: '#6c6a8a', wood: '#3a2430', trousers: '#33283a' };
function strawHat(b, x, y) { // its brim's middle
  b.fill(x - 6, y - 7, 12, 8, (X, Y) => (inEll(X, Y, x, y - 1, 5.6, 6) ? (Y > y - 3 ? '#a8443c' : HAT[clamp(Math.round(3.2 - (X - x) * 0.2 - (Y - y + 4) * 0.2 + (bayer(X, Y) - 0.5)), 0, 4)]) : null), 'hat');
  b.fill(x - 11, y - 2, 22, 5, (X, Y) => (inEll(X, Y, x, y + 0.6, 10.6, 2.2) ? HAT[Y < y ? 4 : Y > y ? 1 : (X & 1) ? 3 : 2] : null), 'hat');
}
function oldHead(b, x, y, hat, shut) { // a face burned by the sun, looking right; a white beard
  b.fill(x - 7, y - 7, 15, 15, (X, Y) => (inEll(X, Y, x, y, 6.4, 6.6) ? SKIN[clamp(Math.round(3 - (Y - y) * 0.16 - (x - X) * 0.1 + (bayer(X, Y) - 0.5) * 0.6), 1, 4)] : null), 'skin');
  b.rect(x - 7, y - 3, 3, 7, HAIR[1], 'hair'); b.rect(x - 6, y - 4, 2, 5, HAIR[2], 'hair');
  if (!hat) b.fill(x - 7, y - 8, 14, 6, (X, Y) => (inEll(X, Y, x - 0.5, y - 1, 6.8, 7) && Y < y - 3 ? HAIR[Y < y - 5 ? 3 : 2] : null), 'hair');
  // beard and moustache
  b.fill(x - 4, y + 1, 12, 9, (X, Y) => (inEll(X, Y, x + 1.6, y + 3, 5.6, 5.6) && Y > y + 1.5 ? HAIR[clamp(Math.round(2.6 - (Y - y - 3) * 0.3 - (x + 2 - X) * 0.12 + (h2(X, Y, 4) - 0.5) * 0.8), 0, 3)] : null), 'hair');
  b.rect(x + 2, y + 1, 6, 1, HAIR[3], 'hair'); b.rect(x + 6, y - 1, 2, 2, SKIN[4], 'skin'); // his nose
  if (shut) { b.rect(x + 2, y - 1, 3, 1, SKIN[0], 'skin'); } else { b.rect(x + 3, y - 2, 2, 2, '#2f6ad0', 'skin'); b.set(x + 4, y - 2, '#ffffff', 'skin'); b.rect(x + 2, y - 4, 4, 1, HAIR[2], 'skin'); } // eyes the color of the sea
  b.set(x - 1, y, SKIN[1], 'skin'); b.set(x, y - 2, SKIN[1], 'skin');
  if (hat) strawHat(b, x, y - 5);
}
/** The old man from the side, looking right: 46 x 46, his feet at (16, 45). 'steer', 'hold' (the line), 'hat' (off, held high), 'up' and 'bonk' (the oar), 'pat'. */
export const oldMan = (pose, blink = false) => keep(`man|${pose}|${blink}`, () => sheet(46, 46, (b) => {
  const lean = { steer: 0, hold: -4, hat: 0, up: -2, bonk: 4, pat: 2 }[pose]; const hx = 15 + lean * 1.4; const hy = 17;
  const arm = (...pts) => { chain(b, pts.map(([x, y], i) => [x, y, i ? 2 : 2.7]), SHIRT, 'shirt', 2.2); const [x, y] = pts.at(-1); b.fill(x - 3, y - 3, 6, 6, (X, Y) => (inEll(X, Y, x, y, 2.4, 2.3) ? SKIN[Y < y ? 4 : 2] : null), 'skin'); };
  const S = [13 + lean, 27]; // his shoulder
  // the far arm
  if (pose === 'hold') arm(S, [22 + lean, 29], [29 + lean, 26]); if (pose === 'up') arm(S, [20, 20], [22, 13]); if (pose === 'bonk') arm(S, [24, 27], [31, 28]); if (pose === 'hat') arm(S, [12, 33], [18, 36]);
  limb(b, 13 + lean * 0.8, 27, 5.4, 14, 38, 5.6, SHIRT, 'shirt', 2.4);
  limb(b, 14, 40, 5.4, 15, 45, 4.8, ['#4a3c48', '#6a5660', '#8a7474'], 'trousers', 1.1);
  b.rect(15 + Math.round(lean * 0.4), 33, 4, 4, '#c86a5a', 'shirt'); b.rect(15 + Math.round(lean * 0.4), 33, 4, 1, '#e8a08a', 'shirt'); // his shirt has been patched as often as the sail
  oldHead(b, hx, hy, pose !== 'hat', blink);
  if (pose === 'steer') arm(S, [9, 33], [4, 34]);
  if (pose === 'hold') arm([S[0] + 1, 28], [20 + lean, 33], [27 + lean, 30]);
  if (pose === 'up') arm([S[0] + 1, 28], [21, 25], [24, 18]);
  if (pose === 'bonk') arm([S[0] + 1, 28], [22, 32], [28, 31]);
  if (pose === 'pat') arm([S[0] + 1, 28], [24, 32], [31, 35]);
  if (pose === 'hat') { arm([S[0] + 1, 27], [21, 20], [24, 12]); strawHat(b, 27, 8); }
}, edges));
/** He is asleep on the sand, against his folded sail, his hat over his face: 58 x 26. */
export const sleeper = (breath = 0) => keep(`sleep|${breath}`, () => sheet(58, 26, (b) => {
  limb(b, 5, 17, 6, 12, 14, 5, ['#b09a88', '#d2bfa2', '#ecdcba', '#fbf2d8'], 'sail', 2);
  limb(b, 14, 16 - breath, 5.4, 28, 19, 5, SHIRT, 'shirt', 2.4);
  chain(b, [[29, 20, 4], [38, 14, 3.2], [43, 21, 2.7]], ['#4a3c48', '#6a5660', '#8a7474'], 'trousers', 1.2); chain(b, [[29, 21, 4], [41, 21, 3], [48, 21.5, 2.5]], ['#4a3c48', '#6a5660', '#8a7474'], 'trousers', 1);
  b.rect(49, 17, 3, 6, SKIN[3], 'skin'); b.rect(44, 19, 4, 4, SKIN[2], 'skin');
  oldHead(b, 13, 10 - breath, false, true); strawHat(b, 15, 8 - breath);
  chain(b, [[18, 17 - breath, 2.4], [24, 20, 2]], SHIRT, 'shirt', 3); b.rect(24, 18, 3, 3, SKIN[4], 'skin');
}, { ...edges, sail: '#6a5650' }));

// ---------- the sharks ----------

const MAKO = ['#22345e', '#35568a', '#4c7cb2', '#74a6cc', '#a8cede', '#dcecee', '#ffffff'];
/** A shark coming up out of the sea, its nose to the right: 66 x 40. mood: 'bite', 'shut', 'dizzy'. */
export const shark = (mood) => keep(`shark|${mood}`, () => sheet(66, 40, (b) => {
  // tail, body, nose
  for (let k = 0; k <= 12; k += 1) { const u = k / 12; b.rect(Math.round(9 - u * 8), Math.round(20 - u * 14), Math.round(5 - u * 3), 2, MAKO[u < 0.5 ? 2 : 3], 'sh'); b.rect(Math.round(9 - u * 6), Math.round(21 + u * 9), Math.round(4 - u * 2), 1, MAKO[1], 'sh'); }
  b.fill(4, 6, 60, 30, (x, y) => {
    const u = (x - 8) / 54; if (u < 0 || u > 1) return null;
    const mid = 21 - u * 3; const r = 2 + 9.4 * Math.sin(Math.PI * Math.min(1, u * 0.86 + 0.04)) ** 0.8 * (u > 0.72 ? 1 - ((u - 0.72) / 0.28) ** 1.8 * 0.75 : 1); const w = (y - mid) / r; if (Math.abs(w) > 1) return null;
    if (mood === 'bite' && u > 0.7) { const jaw = (u - 0.7) / 0.3; if (w > 0.05 && w < 0.05 + jaw * 1.4) return w < 0.05 + 0.24 || w > jaw * 1.4 - 0.2 ? ((x & 1) ? '#ffffff' : '#e8485a') : '#7a1e3a'; }
    return w > 0.28 + (h2(x >> 1, 0, 3) - 0.5) * 0.12 ? MAKO[w > 0.8 ? 4 : 6] : MAKO[clamp(Math.round(2.2 - (w + 0.2) * 1.4 + (bayer(x, y) - 0.5) * 0.9), 0, 5)];
  }, 'sh');
  for (let y = 0; y < 10; y += 1) for (let x = Math.round(33 - y * 0.9); x <= 35 + (y ** 2) * 0.03; x += 1) b.set(x, 3 + y, MAKO[x < 34 - y * 0.5 ? 3 : 1], 'sh'); // the fin everybody knows
  for (let k = 0; k < 9; k += 1) b.rect(36 - k, 28 + k, 6 - Math.floor(k * 0.6), 1, MAKO[k < 3 ? 2 : 1], 'sh'); // a side fin
  for (const x of [40, 42, 44]) b.rect(x, 17, 1, 5, MAKO[0], 'sh');
  if (mood === 'shut') b.rect(50, 22, 9, 1, MAKO[0], 'sh');
  if (mood === 'dizzy') { b.rect(48, 24, 8, 1, MAKO[0], 'sh'); b.fill(47, 11, 8, 8, (x, y) => (inEll(x, y, 51, 15, 3.6, 3.6) ? ((x - 51 + y - 15) % 2 === 0 && (x === 51 || y === 15 || Math.abs(x - 51) === Math.abs(y - 15)) ? INK : '#ffffff') : null), 'sh'); } else { b.rect(50, 14, 3, 3, INK, 'sh'); b.set(50, 14, '#ffffff', 'sh'); b.rect(49, 12, 5, 1, MAKO[0], 'sh'); }
}, { sh: ['#1a2850', '#121a3c'] }));

// ---------- the lions ----------

const GOLD = ['#8a4a2c', '#b86e38', '#dc984a', '#f4c068', '#ffe09a', '#fff4d0'];
const MANE = ['#4e2630', '#7a3a2e', '#a4552e', '#ca7a38'];
/**
 * A lion on the beach, its face to us, its body to the left of it: 46 x 40 (a cub 26 x 24), feet on the last row.
 * who: 'king' (a mane), 'queen', 'cub'; pose: 'walk0', 'walk1', 'sit', 'lie', 'play' (chest down, tail up).
 */
export const lion = (who, pose) => keep(`lion|${who}|${pose}`, () => {
  const cub = who === 'cub'; const k = cub ? 0.56 : 1; const W = cub ? 27 : 46; const H = cub ? 25 : 41;
  return sheet(W, H, (b) => {
    const L = (x0, y0, r0, x1, y1, r1, mid = 3, P = GOLD, tag = 'lion') => limb(b, x0 * k, y0 * k + (cub ? 1 : 0), r0 * k, x1 * k, y1 * k + (cub ? 1 : 0), r1 * k, P, tag, mid);
    const foot = 38; const low = pose === 'lie' ? 8 : 0; const hx = pose === 'sit' ? 29 : 32; const hy = pose === 'play' ? 24 : pose === 'lie' ? 19 : pose === 'sit' ? 13 : 14;
    const leg = (x, top, sx, mid) => { L(x, top, 3.4, x + sx, foot - 2, 2.4, mid); L(x + sx, foot - 1.6, 2.3, x + sx + 1.6, foot - 1.4, 2.1, mid + 1); };
    // tail with a tuft
    const tail = pose === 'play' ? [[6, 17], [2, 9], [7, 4]] : pose === 'sit' ? [[10, 35], [3, 36], [1.5, 31]] : [[7, 20 + low], [2, 24 + low * 0.9], [2, 30 + low * 0.4]];
    for (let i = 1; i < 3; i += 1) L(...tail[i - 1], 1.5, ...tail[i], 1.3, 2.6); L(...tail[2], 2.6, tail[2][0] + 0.5, tail[2][1] - 1, 1.8, 1.6, MANE, 'mane');
    if (pose === 'sit') { L(12, 33, 6.6, 15, 30, 6.4, 2.6); leg(14, 34, 3, 2.4); L(14, 30, 7, 25, 21, 7, 3); leg(23, 24, -1, 2.2); leg(28, 24, 1, 3); } else if (pose === 'lie') { L(10, 32, 6, 28, 30, 6.6, 3); L(12, 35, 3, 19, 36, 2.4, 2.4); L(27, 35, 3, 38, 36, 2.4, 3.2); } else if (pose === 'play') { leg(9, 22, 0, 2); L(10, 20, 6.4, 28, 31, 6, 3); leg(13, 24, 1, 3); L(27, 33, 3, 38, 36, 2.4, 3.2); L(25, 35, 2.6, 34, 36.6, 2.2, 2.4); } else { const s = pose === 'walk0' ? 3 : -2; leg(11, 26, -s, 1.8); leg(27, 26, s, 1.8); L(10, 21, 6.2, 29, 21, 6.6, 3); leg(12, 26, s, 3); leg(29, 26, -s, 3); }
    if (who === 'king') for (let a = 0; a < Math.PI * 2; a += 0.42) L(hx + Math.cos(a) * 5, hy + Math.sin(a) * 5.4 + 1, 4.8, hx + Math.cos(a) * 8.6, hy + Math.sin(a) * 9 + 2, 3.4, 1.7 - Math.sin(a) * 0.7, MANE, 'mane');
    for (const s of [-1, 1]) { L(hx + s * 5.4, hy - 5.8, 2.7, hx + s * 5.8, hy - 6.6, 2.3, 3); b.set(Math.round((hx + s * 5.6) * k), Math.round((hy - 6) * k + (cub ? 1 : 0)), '#c86a5a', 'lion'); }
    L(hx, hy - 0.6, cub ? 8 : 7.2, hx, hy + 1, cub ? 7.6 : 6.6, 3.3); L(hx - 1, hy + 4, 3, hx + 1, hy + 4, 3, 4.6);
    const X = Math.round(hx * k); const Y = Math.round(hy * k) + (cub ? 1 : 0); const d = cub ? 2 : 4;
    if (pose === 'lie' || (pose === 'sit' && who === 'queen')) { b.rect(X - d, Y, 3, 1, MANE[0], 'lion'); b.rect(X + d - 2, Y, 3, 1, MANE[0], 'lion'); } else { b.rect(X - d, Y - 1, 2, cub ? 2 : 3, INK, 'lion'); b.rect(X + d - 1, Y - 1, 2, cub ? 2 : 3, INK, 'lion'); b.set(X - d, Y - 1, '#ffffff', 'lion'); b.set(X + d - 1, Y - 1, '#ffffff', 'lion'); }
    b.rect(X - 1, Y + (cub ? 1 : 2), 3, cub ? 1 : 2, '#6a2c34', 'lion'); if (!cub) { b.rect(X, Y + 4, 1, 2, '#8a4a3c', 'lion'); b.rect(X - 2, Y + 6, 5, 1, '#8a4a3c', 'lion'); }
  }, { lion: ['#6e3a2c', '#54283a'], mane: ['#3a1c2c', '#2c1428'] });
});
