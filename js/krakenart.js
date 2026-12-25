// The pictures of Buccaneer Bay's secret show (krakenshow.js): the kraken (a head with one eye as tall
// as a ship, its mouth, and arms that curl), the pirate ship, Bony Tony, the crab crew, the ghosts and
// their galleon, the anchors, the cannon.
//
// An arm is a curve with a thick end and a thin one. It is painted slice by slice across the curve,
// from its root to its tip, so it can bend and roll up any way it likes, its suckers stay on its inner
// side, and where it rolls over itself the later part lies on top with its own dark line round it. It
// is painted anew each frame into a Layer (numbers in memory, shown in one go), which is quick enough
// for a dozen arms at once. The stone arms of the bell (bellart.js) are painted by the same hand.

import { bayer, clamp, hexRgb, h2, inEll, mix, vnoise, Buf, grid } from './pixelkit.js';
import { painted } from './oldmanart.js';
import { sheet, limb, chain } from './keyssprites.js';
import { PR } from './pirateart.js';

export const INK = '#1c1030';
const TAU = Math.PI * 2;
const kept = new Map();
export const keep = (key, make) => { let c = kept.get(key); if (c) { kept.delete(key); kept.set(key, c); } else { c = make(); kept.set(key, c); if (kept.size > 190) kept.delete(kept.keys().next().value); } return c; };

/** Its skin, dark to light: plum in the shade, rose and peach in the light. */
export const SKIN = ['#2c123c', '#4c1c58', '#722c74', '#9c4088', '#c65c94', '#e688a0', '#fbb8ae', '#ffe0c8'];
export const UNDER = ['#6e3068', '#a85c88', '#dc94a0', '#f8c8b4', '#fff0dc']; // its arms' inner side, and the suckers

// ---------- painting arms ----------

const word = (c) => { const [r, g, b] = hexRgb(c); return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0; };
/** Colors for arms: skin, under (five each way from dark to light), ink. far: sunk this much into the color `haze`. */
export function armPal(skin, under, ink = INK, haze = null, far = 0) {
  const k = (c) => word(haze ? mix(c, haze, far) : c);
  return { skin: skin.map(k), under: under.map(k), ink: k(ink) };
}
export const ARM = armPal(SKIN, UNDER);

/** A picture held as numbers: arms are painted into it, then it is laid on a canvas in one go. */
export class Layer {
  constructor(w, h) { this.w = w; this.h = h; this.px = new Uint32Array(w * h); this.y0 = h; this.y1 = 0; }
  clear() { if (this.y1 > this.y0) this.px.fill(0, this.y0 * this.w, this.y1 * this.w); this.y0 = this.h; this.y1 = 0; }
  put(ctx, x = 0, y = 0) {
    const a = this.y0; const n = this.y1 - this.y0; if (n <= 0) return;
    if (!this.c) { this.c = document.createElement('canvas'); this.c.width = this.w; this.c.height = this.h; this.g = this.c.getContext('2d'); this.data = new ImageData(new Uint8ClampedArray(this.px.buffer), this.w, this.h); }
    this.g.putImageData(this.data, 0, 0, 0, a, this.w, n);
    ctx.drawImage(this.c, 0, a, this.w, n, x, y + a, this.w, n);
  }
}

/**
 * A curve that starts at (x, y) going the way `a` (radians, -PI/2 is up) for `len` pixels, bends by
 * `bend` radians along the way and then rolls up by `curl` more toward its tip (`roll`: where the
 * rolling starts, 0..1), with a wave of `sway` running along it (`ph`: where the wave is).
 */
export function curve({ x, y, a, len, bend = 0, curl = 0, roll = 0.55, sway = 0, ph = 0 }) {
  const out = []; let px = x; let py = y; const n = Math.max(2, Math.round(len));
  for (let i = 0; i <= n; i += 1) {
    const u = i / n; const c = u > roll ? ((u - roll) / (1 - roll)) ** 1.7 : 0;
    const q = a + bend * u + curl * c + sway * Math.sin(ph + u * 5) * u;
    out.push([px, py]); px += Math.cos(q); py += Math.sin(q);
  }
  return out;
}
/** A curve through points, a step a pixel. */
export function through(pts) {
  const P = [pts[0], ...pts, pts.at(-1)]; const raw = [];
  for (let i = 1; i < P.length - 2; i += 1) {
    const [p0, p1, p2, p3] = [P[i - 1], P[i], P[i + 1], P[i + 2]]; const n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1])));
    for (let k = 0; k < n; k += 1) { const t = k / n; raw.push([0, 1].map((d) => 0.5 * (2 * p1[d] + (p2[d] - p0[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t * t + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * t ** 3))); }
  }
  raw.push(pts.at(-1)); return raw;
}

/**
 * Paints an arm along a curve: r0 thick at its root, r1 at its tip; side 1 or -1: which side its
 * suckers are on (1: the right hand side, going along it); from, to: only this part of it (0..1).
 */
export function arm(L, path, r0, r1, { pal = ARM, side = 1, from = 0, to = 1, flat = null, suckers = true } = {}) {
  const { w, h, px } = L; const n = path.length - 1; let ph = 0; const lit = pal.skin.length - 1;
  const ang = (i) => { const a = path[Math.max(0, i - 2)]; const b = path[Math.min(n, i + 2)]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  let last = ang(0); let lo = L.y0; let hi = L.y1;
  for (let i = 0; i <= n; i += 1) {
    const u = i / n; const [x, y] = path[i]; const a = ang(i); let turn = a - last; if (turn > Math.PI) turn -= TAU; if (turn < -Math.PI) turn += TAU; last = a;
    const r = r1 + (r0 - r1) * (1 - u) ** 0.9; const step = i ? Math.hypot(x - path[i - 1][0], y - path[i - 1][1]) : 1; const gap = r * 0.95 + 1.6; ph += step / gap;
    if (u < from || u > to || x < -r - 2 || x > w + r + 2 || y < -r - 2 || y > h + r + 2) continue;
    const subs = Math.min(4, Math.max(1, Math.ceil((step + r * Math.abs(turn)) / 0.8)));
    for (let k = 0; k < subs; k += 1) {
      const back = k / subs; const q = a - turn * back; const nx = -Math.sin(q); const ny = Math.cos(q); const cx = x - Math.cos(q) * step * back; const cy = y - Math.sin(q) * step * back;
      const f = ph - (step / gap) * back; const fr = f - Math.floor(f) - 0.5; const bump = suckers && r > 2.6 && Math.abs(fr) < 0.34 ? Math.sqrt(0.34 ** 2 - fr * fr) * 0.75 : 0;
      const top = r * (1 + (side > 0 ? bump * 0.55 : 0)); const bot = r * (1 + (side < 0 ? bump * 0.55 : 0));
      for (let v = -bot - 1.05; v <= top + 1.05; v += 0.62) {
        const X = Math.round(cx + nx * v); const Y = Math.round(cy + ny * v); if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        if (Y < lo) lo = Y; if (Y >= hi) hi = Y + 1;
        const at = Y * w + X; if (flat) { px[at] = flat; continue; }
        if (v < -bot || v > top) { px[at] = pal.ink; continue; }
        const e = v / r; const s = e * side; const d = bayer(X, Y) - 0.5; const l = -(nx * e * 0.5 + ny * e * 1.02); // how far it faces the light, up and to the left
        if (s > 0.22) {
          const cup = suckers ? Math.hypot(fr * 0.95, (s - 0.68) * 0.62) : 1;
          if (cup < 0.13) px[at] = pal.under[0]; else if (cup < 0.34) px[at] = pal.under[clamp(Math.round(3.2 + l * 1.1 + d * 0.6), 1, 4)]; else px[at] = pal.under[clamp(Math.round(1.1 + l * 1.3 + d * 0.8), 0, 3)];
        } else {
          const spot = s < -0.1 && Math.abs(fr) < 0.2 && Math.abs(s + 0.5) < 0.24 && Math.floor(f) % 2 === 0 ? 0.9 : 0; // pale freckles down its back
          px[at] = pal.skin[clamp(Math.round(lit * 0.5 + l * lit * 0.42 + spot + d * 0.95), 1, lit)];
        }
      }
    }
  }
  // its tip, rounded
  if (to >= 1) { const [x, y] = path[n]; const a = ang(n); for (let j = -r1 - 1; j <= r1 + 1; j += 1) for (let i = -r1 - 1; i <= r1 + 1; i += 1) { const d = Math.hypot(i, j); if (d > r1 + 1 || i * Math.cos(a) + j * Math.sin(a) < 0) continue; const X = Math.round(x + i); const Y = Math.round(y + j); if (X < 0 || Y < 0 || X >= w || Y >= h) continue; if (Y < lo) lo = Y; if (Y >= hi) hi = Y + 1; px[Y * w + X] = flat || (d > r1 ? pal.ink : pal.skin[clamp(Math.round(lit * 0.5 - j * 0.6 - i * 0.3), 1, lit)]); } }
  L.y0 = lo; L.y1 = hi;
}
export const flatWord = word;

// ---------- its head ----------

// at size 1 its head is 236 wide and 214 high; its eye's middle is 88 down, its mouth's 170 down, both in the middle
export const HEAD = { w: 236, h: 214, eye: 88, mouth: 171, r: 52 };
/** Half its width, y rows down from its top. */
const wideAt = (y) => (y < 104 ? 110 * Math.sqrt(Math.max(0, 1 - ((104 - y) / 104) ** 2.15)) : y < 176 ? 110 - 7 * Math.sin(((y - 104) / 72) * Math.PI * 0.62) ** 2 : 103.5 + ((y - 176) / 38) ** 2 * 14);
const SPOTS = [[-52, 34, 9], [-34, 20, 5], [-70, 56, 6], [40, 24, 8], [62, 44, 11], [80, 68, 5], [22, 12, 4], [-88, 92, 7], [91, 104, 8], [-12, 18, 6], [-94, 122, 4], [-60, 14, 3], [84, 128, 4]];
/** Its head from the front with no face on it: `size` times as big; flat: only its shape, in one color; haze: [color, how far it is sunk into it]. */
export const head = (size = 1, { flat = null, haze = null } = {}) => keep(`head|${size}|${flat}|${haze}`, () => {
  const w = Math.ceil(HEAD.w * size); const h = Math.ceil(HEAD.h * size); const P = haze ? SKIN.map((c) => mix(c, haze[0], haze[1])) : SKIN;
  return painted(w, h, (X, Y) => {
    const x = (X + 0.5) / size - HEAD.w / 2; const y = (Y - 1) / size; if (y < 0) return null; const hw = wideAt(y); if (Math.abs(x) > hw) return null; if (flat) return flat;
    const nx = x / hw; const ny = y < 104 ? (y - 104) / 104 : (y - 104) / 260; const d = bayer(X, Y) - 0.5;
    let l = 3.7 - nx * 1.35 - ny * 2 - Math.max(0, Math.abs(nx) - 0.62) * 3.4 + (vnoise(x, y, 17, 4) - 0.5) * 0.8;
    const shine = ((x + 48) / 34) ** 2 + ((y - 30 - (x + 48) * -0.35) / 11) ** 2; if (shine < 1) l += 1.7 * (1 - shine) + 0.3; // the wet light on its brow
    for (const [sx, sy, r] of SPOTS) { const q = Math.hypot((x - sx) / (1 - Math.abs(sx) / 260), y - sy) / r; if (q < 1) l += q < 0.62 ? 0.9 : -0.75; }
    // the hollow round its eye, and the folds beside its mouth
    const e = Math.hypot(x, (y - HEAD.eye) * 1.02) / HEAD.r; if (e < 1.42) l -= (1.42 - e) * 2.6 * (y > HEAD.eye ? 0.55 : 1); if (e > 1.36 && e < 1.42 && y < HEAD.eye) l += 0.8;
    const cheek = Math.hypot((Math.abs(x) - 88) / 1.3, y - 158); if (cheek < 13) l += 0.9 - cheek * 0.05;
    if (y > 194) l -= (y - 194) * 0.06;
    let c = P[clamp(Math.round(l + d * 0.95), 1, 7)];
    if (cheek < 11 && !haze) c = mix(c, '#ff7a86', 0.34);
    return c;
  }, flat ? null : haze ? mix(INK, haze[0], haze[1] * 0.8) : INK);
});

const WHITE = ['#c08a90', '#e4c0a4', '#f8e6bc', '#fffbe6'];
const IRIS = ['#0c3a50', '#12606a', '#1c8c80', '#40bc8c', '#90e29a', '#e4f8a4'];
/**
 * Its eye: open 0..1; look [x, y] -1..1; mood 'calm', 'sad' (its lid droops at the ends, its pupil is huge), 'pain' (squeezed),
 * 'wow' (tiny pupil), 'happy' (smiling shut when open is low); wet 0..1: how high the tears stand in it. A square, R its half.
 */
export const eye = (size, { open = 1, look = [0, 0], mood = 'calm', wet = 0 } = {}) => {
  const o = Math.round(open * 8) / 8; const lx = Math.round(look[0] * 5) / 5; const ly = Math.round(look[1] * 5) / 5; const wt = Math.round(wet * 5) / 5;
  return keep(`eye|${size}|${o}|${lx}|${ly}|${mood}|${wt}`, () => {
    const R = HEAD.r * size; const S = Math.ceil(R * 2 + 14 * size);
    return painted(S, S, (X, Y) => {
      const x = (X + 0.5 - S / 2) / R; const y = (Y + 0.5 - S / 2) / R; const e = Math.hypot(x, y); const d = bayer(X, Y) - 0.5; if (e > 1.12) return null;
      // where the lids are: the upper one comes down, the lower one a little up
      const arc = Math.sqrt(Math.max(0, 1 - Math.min(1, x * x)));
      let up = -arc * (o * 2 - 1) - (1 - o) * 0.24 * arc; let low = arc * (0.62 + 0.38 * o);
      if (mood === 'sad') up += (x * x) * 0.5 - 0.06 + (1 - o) * 0.1; if (mood === 'pain') { up = Math.max(up, -arc * o * 0.9 + 0.06 - x * x * 0.1); low = Math.min(low, arc * o * 0.9 + 0.1); }
      if (mood === 'happy') low = Math.min(low, arc * (0.9 - (1 - o) * 1.05) - (1 - x * x) * (1 - o) * 0.55 + 0.02);
      const shut = o < 0.07 || (mood === 'happy' && o < 0.3); if (shut) { const m = mood === 'happy' ? 0.3 - arc * 0.62 : arc * 0.5 - 0.05; if (Math.abs(x) < 0.93 && Math.abs(y - m) * R < (mood === 'happy' ? 2.6 : 1.5) * size + 0.4) return INK; up = 9; }
      if (y > up && y < low && e < 1) {
        const near = Math.min(y - up, low - y) * R; if (near < 1.4 * size) return INK;
        const ix = x - lx * 0.36; const iy = y - ly * 0.34 - 0.03; const i = Math.hypot(ix, iy) / 0.62; const pr = mood === 'wow' ? 0.24 : mood === 'sad' ? 0.74 : mood === 'pain' ? 0.4 : 0.56;
        const water = 1 - y - 0; // the tears stand on its lower lid
        if (wt && low - y < wt * 0.52 * arc + Math.sin(x * 7) * 0.02) { const q = low - y; return q > wt * 0.52 * arc - 0.05 ? '#ffffff' : (i < 1 ? (i < pr ? '#2a4a8a' : '#4cc0c8') : ['#7ac8f0', '#a8e4fa', '#d4f6ff'][clamp(Math.round(1 + d * 1.2 - x), 0, 2)]); }
        // the lights in it, big and small
        if (Math.hypot(ix + 0.24, iy + 0.27) < 0.15 || Math.hypot(ix - 0.2, iy - 0.22) < 0.07 || (mood === 'sad' && Math.hypot(ix - 0.27, iy + 0.2) < 0.06)) return '#ffffff';
        if (i < pr) return i > pr - 0.12 && iy > 0 ? '#2a1c58' : '#140a26';
        if (i < 1) { const a = Math.atan2(iy, ix); const ray = Math.abs(Math.sin(a * 11 + Math.sin(a * 5) * 1.4)); if (i > 0.9) return IRIS[0]; return IRIS[clamp(Math.round(1.4 + iy * 4.2 + ray * 1.3 + (1 - i) * 0.8 + d), 1, 5)]; }
        const shade = (y - up) * R < 7 * size ? 1.3 : 0; return WHITE[clamp(Math.round(3.1 - Math.max(0, e - 0.55) * 3.2 - shade - x * 0.4 + d * 0.8), 0, 3)] + '';
      }
      // its lids: thick, wrinkled, lighter where the light falls
      if (e >= 1) return e > 1.09 ? null : SKIN[clamp(Math.round(4.3 - x * 1.5 - y * 1.7 - (e - 1) * 5 + d * 0.9), 1, 7)];
      if (y <= up) { const w = (shut ? (mood === 'happy' ? 0.3 - arc * 0.62 : arc * 0.5) : up) - y; const fold = w > 0 && Math.abs(((w * 5.2) % 1.5) - 0.75) < 0.13 && w < 0.95 && o < 0.8 ? -1.2 : 0; return SKIN[clamp(Math.round(5 - (y + 0.9) * 1.1 - x * 1.1 - Math.max(0, e - 1) * 4 + fold + d * 0.9), 1, 7)]; }
      return SKIN[clamp(Math.round(3.4 - x * 1.1 + (y - low) * 1.2 + d * 0.9), 1, 7)];
    }, null);
  });
};

const GUM = ['#5a1438', '#8e2448', '#c8405c', '#f07078']; const TOOTH = ['#a87c74', '#d8b48c', '#f4deb0', '#fff6dc', '#ffffff'];
export const MOUTH = { w: 170, h: 96, sore: 23 }; // sore: how far right of its middle the tooth with the anchor is
const teeth = (at) => at.slice(1).map((x, i) => [(x + at[i]) / 2, x - at[i]]); const uppers = teeth([-72, -56, -38, -17, 9, 37, 55, 72]); const lowers = teeth([-58, -39, -20, 0, 19, 38, 57]);
/**
 * Its mouth: 'glum' (shut, wobbling: f 0 or 1), 'ah' (wide open; gap: the sore tooth is out), 'grit' (clenched), 'oh' (round), 'grin', 'smile' (shut).
 * throb 0..3: how red the gum over the sore tooth is.
 */
export const mouth = (size, mood, { f = 0, gap = false, throb = 0 } = {}) => keep(`mouth|${size}|${mood}|${f}|${gap}|${throb}`, () => painted(Math.ceil(MOUTH.w * size), Math.ceil(MOUTH.h * size), (X, Y) => {
  const x = (X + 0.5) / size - MOUTH.w / 2; const y = (Y + 0.5) / size - MOUTH.h / 2; const d = bayer(X, Y) - 0.5; const thin = 1.6 / size;
  const lip = (q) => SKIN[clamp(Math.round(q + d * 0.8), 1, 7)];
  if (mood === 'glum' || mood === 'smile') {
    const k = mood === 'glum' ? 1 : -1; const W = mood === 'glum' ? 42 : 56; if (Math.abs(x) > W + 5) return null;
    const m = k * ((x / W) ** 2 * 15 - 8) + (mood === 'glum' ? Math.sin(x * 0.3 + f * Math.PI) * 2 : 0); const q = y - m;
    if (Math.abs(x) > W) return Math.hypot(Math.abs(x) - W, q) < 4 ? INK : null;
    if (Math.abs(q) < 1.7) return INK; if (q > 0 && q < 8 * (1 - (x / W) ** 2)) return lip(5.4 - q * 0.35); if (q < 0 && q > -3.4) return lip(2.4); if (q > 0 && q < 10 * (1 - (x / W) ** 2)) return lip(1.6);
    return null;
  }
  if (mood === 'oh') { const e = Math.hypot(x / 20, y / 24); if (e > 1.22) return null; if (e > 1) return lip(4.6 - y * 0.05 - x * 0.04); if (e > 0.92) return INK; return y > 8 ? GUM[2] : y > 5 ? GUM[1] : '#2a0a26'; }
  // the wide ones: where the upper and the lower lip are
  const W = mood === 'ah' ? 72 : mood === 'grit' ? 66 : 76; const t = x / W; if (Math.abs(t) > 1.12) return null; const c = Math.sqrt(Math.max(0, 1 - t * t));
  const up = mood === 'grin' ? -10 - 20 * (t * t) + 2 : mood === 'grit' ? -13 * c ** 0.5 + Math.sin(x * 0.24 + f * 3) * 1.4 : -30 * c ** 0.62 + 4; const low = mood === 'grin' ? -28 + 56 * c ** 0.85 : mood === 'grit' ? 15 * c ** 0.5 + Math.sin(x * 0.2 + f * 3) * 1.4 : 42 * c ** 0.7;
  if (Math.abs(t) >= 1 || y < up || y > low) {
    const o = Math.max(up - y, y - low); if (Math.abs(t) >= 1) { const cy = mood === 'grin' ? -28 : 2; const r = Math.hypot(Math.abs(x) - W, y - cy); return r < 6 ? (r < 3.4 ? INK : lip(4.6)) : null; }
    return o < 1.8 ? INK : o < 7.5 ? (y < up ? lip(5.6 - o * 0.35 - t) : lip(5 - o * 0.5 - t)) : null;
  }
  const dn = y - up; const du = low - y;
  const row = (list, dist, tall, lowRow) => {
    for (let n = 0; n < list.length; n += 1) {
      const [cx, w] = list[n]; const sore = !lowRow && n === 4; if (sore && gap) continue;
      const q = (x - cx) / (w / 2 - 0.4); if (Math.abs(q) > 1) continue; const long = (tall + (n % 3) * 1.6 + (sore ? 7 : 0)) * (1 - 0.32 * Math.abs(q) ** 3.4); const gum = 4 + Math.abs(q) ** 2 * 3 + (sore ? 3 : 0);
      if (dist < gum) return sore && throb ? ['#e0384c', '#ff4a4a', '#ff7a6a'][throb - 1] : GUM[clamp(Math.round(2.4 + d - (lowRow ? 0.6 : 0)), 1, 3)];
      if (dist > long) return dist < long + thin + 0.6 ? '#3a1030' : null;
      if (Math.abs(q) > 1 - (2.2 * thin) / (w / 2)) return '#6a3a4a';
      return TOOTH[clamp(Math.round((sore ? 2.6 : 3.4) - q * 0.9 - (dist / long) * 0.7 * (lowRow ? -1 : 1) + d * 0.7 - (n % 3 === 1 ? 0.6 : 0)), 0, 4)];
    }
    if (dist < 4) return GUM[1]; return null;
  };
  if (mood === 'grin' || mood === 'ah') {
    const a = row(uppers, dn, mood === 'ah' ? 17 : 18, false); if (a) return a; const b = row(lowers, du, mood === 'ah' ? 11 : 8, true); if (b && !(mood === 'grin' && Math.abs(t) > 0.7)) return b;
    const tongue = ((x + 4) / 40) ** 2 + ((y - (mood === 'ah' ? 34 : 24)) / (mood === 'ah' ? 20 : 12)) ** 2; if (tongue < 1) return Math.abs(x + 4) < 1.2 && tongue < 0.7 ? GUM[1] : GUM[clamp(Math.round(2.9 - tongue * 1.2 + d * 0.8), 1, 3)];
    return dn < 24 ? '#2a0a26' : '#3c0f30';
  }
  const mid = (up + low) / 2 + Math.sin(x * 0.5) * 1.2; if (Math.abs(y - mid) < 1.2) return INK; const a = row(uppers, y < mid ? dn : 99, 30, false); return y < mid ? (a || '#3c0f30') : (row(lowers, du, 30, true) || '#3c0f30');
}, null));

/** The whole face at (x, y): its head's middle at the top. o: size, eye: {...}, mouth: [mood, {...}], haze. */
export function face(ctx, x, y, o) {
  const s = o.size || 1; const hd = head(s); const ey = eye(s, o.eye); const [m, mo] = o.mouth; const mt = mouth(s, m, mo);
  ctx.drawImage(hd, Math.round(x - hd.width / 2), Math.round(y)); ctx.drawImage(ey, Math.round(x - ey.width / 2), Math.round(y + HEAD.eye * s - ey.height / 2)); ctx.drawImage(mt, Math.round(x - mt.width / 2), Math.round(y + HEAD.mouth * s - mt.height / 2));
}

// ---------- the ship ----------

const TAR = PR.tar; const SAIL = PR.sail; const GOLD = PR.gold; const IRON = PR.iron; const BONE = PR.bone; const RED = PR.red;
const patchOf = (list, x, y) => list.find(([a, b, w, h]) => x >= a && x < a + w && y >= b && y < b + h);
/** Where things are on the ship's picture: its water line, the wheel's deck, the middle deck, the bow, its mast tops. */
export const SHIP = { w: 158, h: 146, water: 130, wheel: [27, 82], waist: 100, bow: [128, 92], top: [64, 8], fore: [104, 26] };
const deckAt = (x) => (x < 46 ? 82 + Math.max(0, 14 - x) * -0.25 : x < 112 ? 100 : 92 - (x - 112) * 0.12); // the top of her rail
const keelAt = (x) => (x < 16 ? 122 + (x - 6) * 1.5 : x < 112 ? 138 : 138 - ((x - 112) / 34) ** 1.9 * 42);
/** A sail between two yards: bellied out, seamed, patched. */
function sailOn(b, x0, x1, y0, y1, belly, patches, seed) {
  b.fill(x0 - 4, y0, x1 - x0 + 12, y1 - y0 + 8, (x, y) => {
    const v = (y - y0) / (y1 - y0); if (v < 0) return null; const puff = Math.sin(Math.min(1, v) * Math.PI * 0.9) * belly; const l = x0 - v * 2 + puff * 0.35; const r = x1 + v * 2 + puff; if (x < l || x > r) return null;
    const u = (x - l) / (r - l); if (y > y1 - 4 * Math.sin(u * Math.PI) + 2.4) return null;
    if ([0.18, 0.86].some((h, i) => Math.hypot(u - h, v - 0.8 + i * 0.3) < 0.035)) return '#3a2c4c'; // a hole or two
    const p = patchOf(patches, x, y); const fold = 2.7 - (u - 0.35) * 2 - (v - 0.4) * 0.9 + Math.sin(u * 13 + v * 2.4 + seed) * 0.5 + (bayer(x, y) - 0.5) * 0.9;
    if (p) { const [a, q, w, h, c] = p; if (x === a || x === a + w - 1 || y === q || y === q + h - 1) return (x + y) % 3 ? SAIL[4] : mix(c, INK, 0.45); return mix(c, fold > 2.6 ? '#ffffff' : INK, fold > 2.6 ? 0.18 : fold < 1.6 ? 0.2 : 0); }
    if (Math.abs(((u * 4) % 1) - 0.5) < 0.05) return SAIL[1];
    return SAIL[clamp(Math.round(fold), 0, 4)];
  }, 'sail');
}
/** The pirate ship from the side, her bow to the right, two masts, patched sails: SHIP.w x SHIP.h. rolled: her sails are rolled up on their yards (in a storm). */
export const ship = (rolled = false) => keep(`ship|${rolled}`, () => sheet(SHIP.w, SHIP.h, (b) => {
  const yard = (x0, x1, y) => { for (let x = x0; x <= x1; x += 1) { const t = Math.abs((x - x0) / (x1 - x0) - 0.5) * 2; b.set(x, y, TAR[t > 0.9 ? 3 : 5], 'wood'); b.set(x, y + 1, TAR[t > 0.9 ? 2 : 3], 'wood'); } };
  const mast = (x, y0, y1, r) => { for (let y = y0; y < y1; y += 1) for (let k = -r; k <= r; k += 1) b.set(x + k, y, TAR[clamp(Math.round(4.6 - (k + r) * (3 / (2 * r)) + (y % 17 < 2 ? -2 : 0)), 1, 6)], 'wood'); };
  const rope = (x0, y0, x1, y1, c = '#4a3444') => { const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))); for (let i = 0; i <= n; i += 1) { const x = Math.round(x0 + ((x1 - x0) * i) / n); const y = Math.round(y0 + ((y1 - y0) * i) / n); if (!b.get(x, y)) b.set(x, y, c, 'none'); } };
  // bowsprit, masts, yards and sails
  for (let i = 0; i < 26; i += 1) { b.rect(130 + i, Math.round(88 - i * 0.62), 1, 3, TAR[4], 'wood'); b.set(130 + i, Math.round(88 - i * 0.62), TAR[6], 'wood'); }
  mast(104, 24, 98, 1); mast(64, 7, 102, 2);
  const roll = (x0, x1, y) => b.fill(x0, y, x1 - x0, 7, (x, yy) => { const lump = 3.1 + Math.sin(x * 0.55 + x0) * 0.8; const v = (yy + 0.5 - y - 2.6) / lump; if (Math.abs(v) > 1) return null; return (x - x0) % 9 === 4 ? RED[2] : SAIL[clamp(Math.round(2.4 - v * 1.6 + (bayer(x, yy) - 0.5) * 0.8), 0, 4)]; }, 'sail');
  if (rolled) { roll(92, 117, 30); roll(87, 124, 53); roll(48, 82, 23); roll(41, 89, 51); } else {
  sailOn(b, 92, 117, 31, 49, 5, [[108, 36, 7, 7, '#7a9ac0']], 1); sailOn(b, 87, 124, 54, 84, 8, [[94, 64, 9, 9, '#c86a5a'], [112, 72, 8, 7, '#d8a84a']], 2);
  sailOn(b, 48, 82, 24, 46, 6, [[54, 31, 8, 8, '#8ab07a']], 3); sailOn(b, 41, 89, 52, 88, 9, [[50, 72, 10, 9, '#7a9ac0'], [76, 58, 10, 10, '#c86a5a'], [62, 78, 7, 7, '#d8a84a']], 4); }
  yard(89, 120, 29); yard(84, 126, 52); yard(45, 85, 22); yard(38, 91, 50);
  // the skull on her biggest sail
  if (!rolled) grid((x, y, c) => b.set(x, y, c, 'sail'), 58, 55, ['..sssssssss..', '.sssssssssss.', '.sssssssssss.', '.ss...s...ss.', '.ss...s...ss.', '.sss.sss.sss.', '..ssss.ssss..', '...sssssss...', '...s.s.s.s...'], { s: '#4a3448' });
  // the crow's nest
  b.fill(55, 9, 19, 8, (x, y) => (Math.abs(x - 64) <= 9 - (y - 9) * 0.45 ? (y === 9 ? TAR[6] : (x % 4 === 0) ? TAR[2] : TAR[clamp(4 - Math.round((x - 60) / 6), 2, 5)]) : null), 'wood');
  rope(64, 9, 14, 80); rope(64, 24, 100, 98); rope(104, 26, 154, 73); rope(104, 30, 72, 98); rope(64, 9, 104, 26);
  // the hull
  b.fill(2, 70, 150, 72, (x, y) => {
    const t = deckAt(x); const k = keelAt(x); const back = 6 - (y - 82) * 0.05 + Math.max(0, y - 112) * 0.35; if (x < back || x > 146 || y < t || y > k) return null; const dd = y - t;
    if (dd < 2) return TAR[dd < 1 ? 7 : 5]; if (dd < 7 && x > 46 && x < 112) return (x - 46) % 6 < 2 ? TAR[5] : dd > 5.9 ? TAR[2] : TAR[1]; // the open rail of the middle deck
    if (dd < 3.4) return TAR[1];
    const run = (y - (x > 46 && x < 112 ? 107 : t)) / 5; const seam = ((run % 1) + 1) % 1 < 0.2; const l = 3.9 - (y - 100) * 0.052 - Math.max(0, x - 118) * 0.035 + (h2(x >> 3, Math.floor(run), 3) - 0.5) * 1.1 + (bayer(x, y) - 0.5) * 0.7;
    const band = y > 106 - Math.max(0, x - 112) * 0.3 && y < 110.4 - Math.max(0, x - 112) * 0.3; if (band) return y < 107.6 - Math.max(0, x - 112) * 0.3 ? RED[3] : RED[2];
    if (y > 131) return ['#2a4a4a', '#3a6a58', '#54886a'][clamp(Math.round(1.2 + (h2(x, y, 7) - 0.5) * 2), 0, 2)]; // weed below the water line
    if (seam) return TAR[1]; return TAR[clamp(Math.round(l), 1, 6)];
  }, 'hull');
  // the high stern: windows with a warm light, gold trim, a big lantern
  for (const x of [13, 23, 33]) { b.rect(x, 91, 8, 9, GOLD[1], 'hull'); b.rect(x + 1, 92, 6, 7, PR.lit[1], 'hull'); b.rect(x + 1, 92, 6, 2, PR.lit[2], 'hull'); b.rect(x + 4, 92, 1, 7, GOLD[0], 'hull'); b.rect(x + 1, 95, 6, 1, GOLD[0], 'hull'); }
  b.rect(7, 102, 40, 1, GOLD[3], 'hull'); b.rect(7, 103, 40, 1, GOLD[1], 'hull');
  grid((x, y, c) => b.set(x, y, c, 'gold'), 3, 66, ['..g..', '.gGg.', 'gLlLg', 'gLlLg', 'gLlLg', '.gGg.', '..g..', '..g..', '..g..', '..gg.', '...gg', '....g', '....g'], { g: GOLD[1], G: GOLD[3], L: PR.lit[1], l: PR.lit[2] });
  // cannon ports, two of them looking out
  for (const x of [58, 76, 94]) { b.rect(x, 113, 9, 9, TAR[0], 'hull'); b.rect(x, 111, 9, 2, RED[2], 'hull'); b.rect(x + 2, 115, 5, 5, IRON[2], 'hull'); b.rect(x + 2, 115, 5, 1, IRON[4], 'hull'); b.rect(x + 3, 117, 3, 2, IRON[0], 'hull'); }
  // the figurehead: a grumpy parrot
  grid((x, y, c) => b.set(x, y, c, 'gold'), 145, 84, ['.ggg.', 'gGGgg', 'gKGgb', 'gGgbb', '.ggg.', 'ggg..', '.gg..'], { g: GOLD[2], G: GOLD[3], K: INK, b: RED[3] });
  // the ship's wheel
  b.rect(38, 74, 2, 9, TAR[3], 'wood'); for (let q = 0; q < 24; q += 1) { const a = (q / 24) * TAU; b.set(Math.round(38.5 + Math.cos(a) * 5), Math.round(70.5 + Math.sin(a) * 6), TAR[q % 2 ? 6 : 5], 'wood'); } for (let q = 0; q < 8; q += 1) { const a = (q / 8) * TAU; for (const r of [2, 3, 7, 8]) b.set(Math.round(38.5 + Math.cos(a) * r * 0.85), Math.round(70.5 + Math.sin(a) * r), TAR[4], 'wood'); } b.rect(38, 70, 2, 2, GOLD[3], 'wood');
}, { hull: ['#2c1c30', INK], wood: ['#3a2434', '#2c1c30'], sail: ['#6a5468', '#54405a'], gold: ['#6a3c1c', '#4a2a20'], none: 'none' }));
/** Her flag, flying to the right from (x, y), flapping. */
export function flag(ctx, x, y, t, wind = 1) {
  const rows = ['kkkkkkkkkkkkkkkkkkkk', 'kkkkkkkwwwwwwkkkkkkk', 'kkkkkkwwwwwwwwkkkkkk', 'kkkkkkwKKwwKKwkkkkkk', 'kkkkkkwKKwwKKwkkkkkk', 'kkkkkkwwwKKwwwkkkkkk', 'kkkwkkkwwwwwwkkkwkkk', 'kkkkwwkkwKwKwkwwkkkk', 'kkkkkkwwkkkkwwkkkkkk', 'kkkkwwkkwwwwkkwwkkkk', 'kkkwkkkkkkkkkkkkwkkk', 'kkkkkkkkkkkkkkkkkkkk'];
  for (let i = 0; i < 20; i += 1) { const dy = Math.round(Math.sin(t * 9 - i * 0.42) * 2.2 * (i / 20) * wind + (1 - wind) * i * 0.7); const up = Math.cos(t * 9 - i * 0.42) > 0.2; for (let j = -1; j <= 12; j += 1) { const e = j < 0 || j > 11 || i === 19; ctx.fillStyle = e ? INK : rows[j][i] === 'w' ? (up ? BONE[4] : BONE[2]) : up ? '#3c3458' : '#2a2342'; ctx.fillRect(Math.round(x) + i, Math.round(y) + j + dy, 1, 1); } }
}
/** Any picture, recolored from its own light and dark: list dark to light; a: how solid; k: this much of its size (its pixels stay whole). */
export const tinted = (key, pic, list, a = 255, k = 1) => keep(`tint|${key}`, () => {
  const c = document.createElement('canvas'); c.width = Math.round(pic.width * k); c.height = Math.round(pic.height * k); const g = c.getContext('2d'); g.drawImage(pic, 0, 0, c.width, c.height); const im = g.getImageData(0, 0, c.width, c.height); const d = im.data; const P = list.map(hexRgb);
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 110) d[i + 3] = 0; else { const v = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255; const x = (i >> 2) % c.width; const y = Math.floor((i >> 2) / c.width); const p = P[clamp(Math.floor(v * P.length + (bayer(x, y) - 0.5) * 0.8), 0, P.length - 1)]; d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2]; d[i + 3] = a; }
  g.putImageData(im, 0, 0); return c;
});
/** Any picture twice as big with pixels as small as before (Scale2x: stair steps become slopes), its dark line one pixel wide again. */
export function twice(pic) {
  const w = pic.width; const h = pic.height; const rd = document.createElement('canvas'); rd.width = w; rd.height = h; const rg = rd.getContext('2d'); rg.imageSmoothingEnabled = false; rg.drawImage(pic, 0, 0); const raw = rg.getImageData(0, 0, w, h).data;
  const src = new Uint32Array(raw.buffer); const g = (x, y) => (x < 0 || y < 0 || x >= w || y >= h || (src[y * w + x] >>> 24) < 128 ? 0 : (src[y * w + x] | 0xff000000) >>> 0); const W = w * 2; const H = h * 2; const out = new Uint32Array(W * H);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const E = g(x, y); const B = g(x, y - 1); const D = g(x - 1, y); const F = g(x + 1, y); const K = g(x, y + 1); const i = y * 2 * W + x * 2;
    out[i] = D === B && D !== K && B !== F ? D : E; out[i + 1] = B === F && B !== D && F !== K ? F : E; out[i + W] = D === K && D !== B && K !== F ? D : E; out[i + W + 1] = K === F && K !== D && F !== B ? F : E;
  }
  const thin = out.slice(); for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const i = y * W + x; if (out[i] && (!x || !y || x === W - 1 || y === H - 1 || !out[i - 1] || !out[i + 1] || !out[i - W] || !out[i + W])) thin[i] = 0; }
  const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(thin.buffer), W, H), 0, 0); return c;
}
export const GHOSTLY = ['#1c5a62', '#2c8078', '#4cac94', '#84d8b4', '#c0f8d8', '#f0fff4'];

// ---------- the crew ----------

const letters = (key, rows, pal, edge = INK) => keep(`let|${key}`, () => sheet(Math.max(...rows.map((r) => r.length)) + 2, rows.length + 2, (b) => grid((x, y, c) => b.set(x, y, c, 'a'), 0, 0, rows, pal), { a: edge }));
const CRABS = {
  walk0: ['.....bbbbbb......', 'oo..bBbBbbbbb..oo', 'oo...w..w..b...oo', '.ro..k..k.....or.', '.rrroOOOOOOoorrr.', '...rOOoooooorr...', '...roowwwwoorr...', '....rrooooorr....', '...r.rr..rr.r....', '..r..r....r..r...'],
  walk1: ['.....bbbbbb......', '.oo.bBbBbbbbb.oo.', '.oo..w..w..b..oo.', '..ro.k..k....or..', '..rroOOOOOOoorr..', '...rOOoooooorr...', '...roowwwwoorr...', '....rrooooorr....', '....rr.rr..r.r...', '...r..r.....r....'],
  up: ['oo...bbbbbb....oo', 'oo..bBbBbbbbb..oo', '.r...w..w..b...r.', '.rr..k..k.....rr.', '..rroOOOOOOoorr..', '...rOOoooooorr...', '...roowwwwoorr...', '....rrooooorr....', '...r.rr..rr.r....', '..r..r....r..r...'],
  eek: ['oo...bbbbbb....oo', 'oo..bBbBbbbbb..oo', '.r..www.www....r.', '.rr.wkw.wkw...rr.', '..rroOOOOOOoorr..', '...rOOoooooorr...', '...rookkkkoorr...', '....rrokkoorr....', '...r.rr..rr.r....', '..r..r....r..r...'],
};
/** One of the crab crew, with a bandanna: 19 x 12. pose: 'walk0', 'walk1', 'up' (claws high), 'eek'. */
export const crab = (pose, k = 0) => letters(`crab|${pose}|${k % 3}`, CRABS[pose], { r: '#b03a38', o: '#e8604a', O: '#ff9a72', w: '#fff6e0', k: INK, b: ['#3a5ab4', '#e0a52c', '#38905c'][k % 3], B: ['#8ab0f4', '#fff0a0', '#96dc90'][k % 3] }, '#4a1430');

/** Bony Tony, the skeleton pirate, 34 x 46, his feet on the last row. pose: 'stand', 'eek' (arms up), 'jump', 'dance0', 'dance1'; head: his skull only (to look out of a barrel). */
export const tony = (pose) => keep(`tony|${pose}`, () => sheet(36, 48, (b) => {
  const bone = (...pts) => { for (let i = 1; i < pts.length; i += 1) { const [x0, y0] = pts[i - 1]; const [x1, y1] = pts[i]; const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 1.4); for (let q = 0; q <= n; q += 1) { const x = Math.round(x0 + ((x1 - x0) * q) / n); const y = Math.round(y0 + ((y1 - y0) * q) / n); b.set(x, y, BONE[4], 'bone'); b.set(x + 1, y, BONE[2], 'bone'); } } for (const [x, y] of pts) { b.set(x - 1, y, BONE[3], 'bone'); b.set(x + 1, y - 1, BONE[4], 'bone'); b.set(x + 1, y + 1, BONE[1], 'bone'); } };
  const P = { stand: [[[13, 24], [8, 29], [9, 35]], [[21, 24], [26, 29], [25, 35]], [[15, 34], [13, 39], [13, 44]], [[19, 34], [21, 39], [21, 44]]], eek: [[[13, 24], [6, 20], [4, 12]], [[21, 24], [28, 20], [30, 12]], [[15, 34], [10, 38], [14, 44]], [[19, 34], [24, 38], [20, 44]]], jump: [[[13, 24], [5, 21], [2, 15]], [[21, 24], [29, 21], [32, 15]], [[15, 34], [8, 36], [5, 42]], [[19, 34], [26, 36], [29, 41]]], dance0: [[[13, 24], [6, 21], [8, 13]], [[21, 24], [27, 29], [23, 34]], [[15, 34], [9, 38], [6, 43]], [[19, 34], [19, 39], [20, 44]]], dance1: [[[13, 24], [7, 29], [11, 34]], [[21, 24], [28, 21], [26, 13]], [[15, 34], [15, 39], [14, 44]], [[19, 34], [25, 38], [28, 43]]] }[pose];
  const tip = pose === 'dance0' ? -1 : pose === 'dance1' ? 1 : 0;
  P.forEach((q) => bone(...q)); for (const q of [P[2], P[3]]) b.rect(q[2][0] - 1, q[2][1], 5, 2, BONE[3], 'bone');
  // his ribs under an open waistcoat, his hips with a sash
  bone([17, 21], [17, 34]); for (const [y, w] of [[23, 4], [25, 5], [27, 5], [29, 4]]) { b.rect(17 - w + 1, y, w * 2, 1, BONE[4], 'bone'); b.set(17 + w, y, BONE[2], 'bone'); }
  for (let y = 22; y < 33; y += 1) { b.rect(11, y, 3 - (y > 29 ? 1 : 0), 1, y % 5 ? '#2f6a8c' : '#4a94b0', 'coat'); b.rect(21, y, 3, 1, y % 5 ? '#1f4a6a' : '#2f6a8c', 'coat'); }
  b.rect(12, 32, 11, 3, RED[2], 'coat'); b.rect(12, 32, 11, 1, RED[3], 'coat'); b.rect(11, 34, 2, 5, RED[2], 'coat'); b.rect(16, 32, 3, 3, GOLD[3], 'coat');
  skull(b, 17 + tip, 14, pose === 'eek' || pose === 'jump');
}, { bone: ['#5c4a5c', INK], coat: ['#1c2a4a', INK], hat: [INK, INK] }));
function skull(b, x, y, eek) { // its middle at (x, y)
  b.fill(x - 8, y - 9, 17, 14, (X, Y) => (inEll(X, Y, x, y - 1, 7.4, 6.4) ? BONE[clamp(Math.round(3.6 - (X - x) * 0.13 - (Y - y + 1) * 0.14 + (bayer(X, Y) - 0.5) * 0.7), 1, 4)] : null), 'bone');
  const jaw = eek ? 3 : 0; b.rect(x - 4, y + 4, 9, 2, BONE[3], 'bone'); b.rect(x - 4, y + 5 + jaw, 9, 2, BONE[2], 'bone'); if (jaw) b.rect(x - 3, y + 6, 7, jaw - 1, INK, 'bone'); for (let q = -3; q <= 3; q += 2) { b.set(x + q, y + 5, '#6a5a68', 'bone'); b.set(x + q, y + 6 + jaw, '#6a5a68', 'bone'); }
  b.fill(x - 6, y - 4, 13, 7, (X, Y) => (inEll(X, Y, x - 2.5, y + 0.5, 2.7, eek ? 3.2 : 2.6) || inEll(X, Y, x + 4, y + 0.5, 2.7, eek ? 3.2 : 2.6) ? INK : null), 'bone'); b.set(x - 3, y, '#ffe066', 'bone'); b.set(x + 3, y, '#ffe066', 'bone'); if (eek) { b.set(x - 2, y, '#ffe066', 'bone'); b.set(x + 4, y, '#ffe066', 'bone'); }
  b.rect(x, y + 3, 2, 1, INK, 'bone');
  // a captain's hat much too big for him
  b.fill(x - 13, y - 14, 27, 11, (X, Y) => { const u = (X - x) / 12.5; if (Math.abs(u) > 1) return null; const lo = y - 5 - (1 - u * u) * -1.6; const hi = y - 6 - (1 - Math.abs(u) ** 1.6) * 7 - (Math.abs(u) > 0.7 ? (Math.abs(u) - 0.7) * 9 : 0); if (Y < hi || Y > lo) return null; return Y - hi < 1.2 ? GOLD[3] : ['#1e1a38', '#2e2850', '#443c6e'][clamp(Math.round(1.4 - u + (bayer(X, Y) - 0.5) * 0.8), 0, 2)]; }, 'hat');
  b.rect(x - 1, y - 10, 3, 3, BONE[4], 'hat'); b.set(x - 1, y - 9, INK, 'hat'); b.set(x + 1, y - 9, INK, 'hat');
}
/** A barrel; who is in it: null, 'tony' (his skull looks out), 'hat' (only his hat shows). 30 x 46, the barrel's foot on the last row. */
export const barrel = (who = null) => keep(`barrel|${who}`, () => sheet(32, 48, (b) => {
  if (who) skull(b, 15, who === 'hat' ? 27 : 18, who === 'tony');
  b.fill(3, 22, 25, 24, (x, y) => { const v = (y - 34) / 12; const w = 11.6 - v * v * 2.4; const u = (x + 0.5 - 15.5) / w; if (Math.abs(u) > 1) return null; if (y < 24) return who ? (Math.abs(u) > 0.75 ? TAR[6] : null) : y < 23 ? TAR[6] : TAR[1]; const hoop = [27, 28, 40, 41].includes(y); const l = 4.4 - (u + 0.4) * 2.4 + (bayer(x, y) - 0.5) * 0.8; if (hoop) return IRON[clamp(Math.round(l - 1), 0, 4)]; if (Math.abs(((u * 3.2 + 9) % 1) - 0.5) < 0.07) return TAR[1]; return TAR[clamp(Math.round(l), 1, 6)]; }, 'wood');
}, { wood: ['#2c1c30', INK], bone: ['#5c4a5c', INK], hat: [INK, INK] }));

const GH = GHOSTLY;
/** A pirate ghost, 24 x 30. mood: 'boo', 'eek', 'joy'; f: how its hem waves; paddle: its arms reach down over the side. */
export const ghost = (mood, f = 0, paddle = 0) => keep(`ghost|${mood}|${f}|${paddle}`, () => painted(30, 34, (X, Y) => {
  const x = X - 14.5; const y = Y - 1; const d = bayer(X, Y) - 0.5;
  // a floppy pirate hat
  if (y >= 0 && y < 9) { const lo = 7.6 + (x / 11) ** 2 * -2; const hi = 7 - Math.sqrt(Math.max(0, 1 - (x / 11) ** 2)) * 7; if (Math.abs(x) < 11 && y >= hi && y <= lo) return y - hi < 1 ? GH[5] : Math.abs(x) < 1.6 && y > 2 && y < 5 ? GH[5] : GH[1]; }
  if (paddle) { const s = Math.abs(x); if (s > 8 && s < 13.4 && y > 17 && y < 29) { const reach = 19 + (s - 8) * 0.7; const w = Math.abs(x - Math.sign(x) * (10.6 + (paddle === 2 ? -1.4 : 0.8) * ((y - 18) / 10))); if (w < 1.9 && y > reach - 2) return y > 26 ? GH[5] : GH[4]; } } else { const s = Math.abs(x); const a = mood === 'eek' ? -1 : mood === 'joy' ? (f % 2 ? -0.9 : 0.1) * Math.sign(x) : 0.35; const q = s - 8; if (q > 0 && q < 5.4 && Math.abs(y - 18 - q * a * 1.7) < 2.1 - q * 0.12) return q > 4 ? GH[5] : GH[4]; }
  const w = y < 16 ? 9 * Math.sqrt(Math.max(0, 1 - ((16 - y) / 11) ** 2.4)) : 9 + (y - 16) * 0.06; if (y < 6 || Math.abs(x) > w) return null; const hem = 28 + Math.sin(x * 0.9 + f * 1.6) * 2.4; if (y > hem) return null;
  const big = mood === 'eek' ? 2.9 : 1.9; for (const ex of [-3.6, 3.6]) { const q = Math.hypot(x - ex, (y - 12.6) * 0.85); if (mood === 'joy') { if (Math.abs(x - ex) < 2.4 && Math.abs(y - 12.4 - Math.abs(x - ex) * 0.7) < 0.9) return '#123c48'; } else if (q < big) return mood === 'eek' && q > 1.4 ? '#ffffff' : '#123c48'; }
  const m = Math.hypot(x / (mood === 'joy' ? 3.4 : mood === 'eek' ? 2.6 : 1.8), (y - 18.6) / (mood === 'eek' ? 3.4 : 1.8)); if (m < 1 && !(mood === 'joy' && y < 18)) return '#123c48';
  if (mood !== 'eek' && Math.hypot(Math.abs(x) - 6.4, y - 16) < 1.5) return '#f8b0b0';
  return GH[clamp(Math.round(4.7 - x * 0.09 - (y - 10) * 0.075 + d * 0.8), 3, 5)];
}, '#1c6a6c'));

// ---------- anchors, the cannon and what flies out of it ----------

/** An old anchor turned by `turn`, `size` 1: 34 from its ring to its foot. shine: new gold-bright iron; tooth: the kraken's tooth is still on it. Its middle is the middle of the picture. */
export const anchor = ({ turn = 0, size = 1, shine = false, tooth = false, rust = 0 } = {}) => keep(`anchor|${turn.toFixed(2)}|${size}|${shine}|${tooth}|${rust}`, () => {
  const S = Math.ceil(48 * size) + 4; const c = Math.cos(-turn); const s = Math.sin(-turn); const P = shine ? ['#4a5a8c', '#7a96c4', '#b4d0ec', '#e8f8ff', '#ffffff'] : [['#3c2c40', '#5e4450', '#80605c', '#a4806c', '#c8a488'], ['#4a2430', '#744038', '#a05c40', '#c47c4c', '#e0a468'], ['#30304a', '#4c4c68', '#6c6c86', '#9090a4', '#b8b8c4']][rust % 3];
  return painted(S, S, (X, Y) => {
    const dx = (X + 0.5 - S / 2) / size; const dy = (Y + 0.5 - S / 2) / size; const x = dx * c - dy * s; const y = dx * s + dy * c; const d = bayer(X, Y) - 0.5; const lit = (nx, ny) => P[clamp(Math.round(2.2 - (nx * c + ny * -s) * 1.1 - (nx * s + ny * c) * 0 - (dy > 0 ? 0.2 : -0.2) + d * 0.8 + (h2(X >> 1, Y >> 1, 3) > 0.85 && !shine ? -1 : 0)), 0, 4)];
    if (tooth) { const tx = x + 15; const ty = y - 6; const w = 8 - Math.max(0, ty) * 0.35 - Math.max(0, -ty - 7) * 0.9; if (Math.abs(tx) < w && ty > -10 && ty < 10 - Math.max(0, 2.6 - Math.abs(tx)) * 1.8) { const root = ty > 5.4; return root ? '#f0a08c' : TOOTH[clamp(Math.round(3.3 - tx * 0.12 + d * 0.8), 1, 4)]; } }
    const ring = Math.hypot(x, y + 17.5); if (ring < 4.4 && ring > 2) return lit(x / 4, 0);
    if (Math.abs(x) < 2.3 && y > -14 && y < 16) return lit(x / 2.3, 0);
    if (Math.abs(y + 9.5) < 1.9 && Math.abs(x) < 10) return lit(0, (y + 9.5) / 2) && P[clamp(Math.round(2.6 - (y + 9.5) * 0.8 + d * 0.6), 0, 4)]; if (Math.hypot(Math.abs(x) - 10.4, y + 9.5) < 2.4) return P[3];
    const r = Math.hypot(x, y - 1); if (y > 3 && r < 17 - Math.abs(x) * 0.02 && r > 12.6 + Math.abs(x) * 0.09) return lit(0, 0.6 - (r - 12) * 0.2);
    const a = Math.abs(x); if (y < 8.5 && y > -2 && a > 9.6 + (y + 2) * 0.12 && a < 18.8 - Math.abs(y - 4.4) * 0.6 + 0.4) return lit(x / 18, 0); // its flukes
    return null;
  });
});
/** The cannon, its mouth to the left and a little up; hot: its fuse is burning. 50 x 32, its wheels on the last row. */
export const cannon = () => keep('cannon', () => sheet(52, 34, (b) => {
  limb(b, 37, 16, 9, 9, 8.4, 6.6, IRON, 'iron', 1.8, { k: 1.7 }); for (const u of [0, 0.36, 0.8]) limb(b, 9 + 28 * u, 8.4 + 7.6 * u, 7.6 + u * 2.4, 11 + 28 * u, 9 + 7.6 * u, 7.6 + u * 2.4, IRON, 'iron', 2.9, { k: 1.8 });
  b.fill(0, 0, 12, 18, (x, y) => (inEll(x, y, 5, 7.6, 3, 5) ? '#0e0a1c' : null), 'iron'); limb(b, 46, 18, 3, 47, 18.4, 3, IRON, 'iron', 2.4); b.rect(38, 5, 2, 3, '#e8c898', 'fuse');
  b.fill(14, 20, 32, 7, (x, y) => (x > 16 + (26 - y) * 0.6 ? TAR[clamp(Math.round(5 - (y - 20) * 0.5), 2, 5)] : null), 'wood');
  for (const x of [21, 39]) b.fill(x - 6, 20, 13, 13, (X, Y) => { const r = Math.hypot(X - x, Y - 26); return r > 5.6 ? null : r > 4 ? TAR[5] : r < 1.6 ? GOLD[3] : Math.abs(X - x) < 1 || Math.abs(Y - 26) < 1 ? TAR[4] : TAR[1]; }, 'wood');
}, { iron: [IRON[0], '#0e0a1c'], wood: ['#2c1c30', INK] }));
export const ball = () => keep('ball', () => painted(15, 15, (x, y) => { const r = Math.hypot(x - 7, y - 7); return r > 5.6 ? null : Math.hypot(x - 5, y - 4.6) < 1.5 ? '#e8f0ff' : IRON[clamp(Math.round(2.6 - (x - 7) * 0.22 - (y - 7) * 0.28 + (bayer(x, y) - 0.5) * 0.6), 0, 4)]; }));
/** A lantern, lit or blown out: 12 x 20, hung from the middle of its top. */
export const lantern = (lit) => letters(`lamp|${lit}`, ['...gg...', '..g..g..', '..gggg..', '.gggggg.', '.gLllLg.', '.gLwwLg.', '.gLwwLg.', '.gLllLg.', '.gLllLg.', '.gggggg.', '..gggg..'], lit ? { g: '#6a4a3c', L: '#ffb03a', l: '#ffd86a', w: '#fffbe0' } : { g: '#3a3244', L: '#28304c', l: '#34405e', w: '#46567a' });
/** The buddy's cutlass, held up. */
export const cutlass = () => letters('cutlass', ['......ww', '.....wWs', '....wWs.', '...wWs..', '...wWs..', '..wWs...', '..wWs...', '.gWs....', 'ggggg...', '.bg.g...', '.bgg....'], { w: '#ffffff', W: '#d4e4f4', s: '#8ca4c4', g: GOLD[2], b: TAR[4] });
/** One huge tear, `size` 1..3 (14, 22, 30 high). */
export const tear = (size) => keep(`tear|${size}`, () => { const h = 6 + size * 9; const w = 4 + size * 6; return painted(w + 2, h + 2, (X, Y) => { const x = X + 0.5 - (w + 2) / 2; const y = (Y - 1) / h; if (y < 0 || y > 1) return null; const hw = (w / 2) * (y < 0.62 ? (y / 0.62) ** 1.25 : Math.sqrt(Math.max(0, 1 - ((y - 0.62) / 0.4) ** 2))); if (Math.abs(x) > hw) return null; if (Math.hypot(x + w * 0.16, (y - 0.6) * h) < w * 0.12) return '#ffffff'; return ['#4aa4e0', '#7accf4', '#b4ecfc', '#e8fcff'][clamp(Math.round(1.6 - x / w * 2.4 + (y - 0.5) * 1.2 + (bayer(X, Y) - 0.5) * 0.7), 0, 3)]; }, '#1c4a8c'); });
