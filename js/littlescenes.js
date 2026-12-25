// The toddler games' places (littleart.js): each map's outdoors behind the hub, the puzzles and the
// album, the puzzle picture's backdrop and the view from the bakery's window, painted in the game's
// soft storybook style (like houseart.js and meadowart.js), and the small painting kit littleart.js
// shares with them. Pure painting into pixel bytes: nothing here touches the page.
//
// The world behind has no ink outline, only edges in a darker shade of its own color, and stays
// calm where she plays. Each map's landmark stands far off: fainter, shifted toward the air (or the
// water), at least 6 art pixels from the doors, their stars, the jar and the buddy (HUB_KEEP). On the
// hub the ground behind the buddy (its box and 4 art pixels round it) is the map's plain ground:
// no path, flowers, rocks or rim in it, at most a wide flat area of another ground tone. In a
// puzzle picture it and everything tall keep out of the box the map's animals can fill (the
// puzzle's `keep`), so the corners and the sky carry what tells the pieces apart.
//
// Textures come in clusters of two pixels and more (an art pixel is rarely a whole number of device
// pixels: one-pixel checkers or stripes would shimmer).

import { mix, h2, vnoise, Buf } from './pixelkit.js';
import { PR } from './pirateart.js';
import { skullRock, pirateShip, shipHouse } from './pirateshapes.js';

export const INK = '#2a1838';

// ---------- the painting kit ----------

/** A random number for the 2 x 2 cell a pixel is in (textures never go finer than two pixels). */
export const cell = (x, y, s) => h2(x >> 1, y >> 1, s);
/** A stepped wave: a boundary that moves in whole steps of two pixels. */
export const wave = (x, a, f, ph, s = 0) => 2 * Math.round((Math.sin(x / f + ph) * a + (vnoise(x, 0, 9, s) - 0.5) * a) / 2);
export const inEllipse = (x, y, cx, cy, rx, ry) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1;
/** Colors (an array, or an object of arrays) mixed toward a haze: how far things are faded. */
export const fade = (P, haze, t) => (Array.isArray(P) ? P.map((c) => (Array.isArray(c) ? fade(c, haze, t) : mix(c, haze, t))) : Object.fromEntries(Object.entries(P).map(([k, v]) => [k, typeof v === 'string' ? mix(v, haze, t) : fade(v, haze, t)])));

/** Paints with a Buf (pixelkit.js) and puts it down; edge(tag, side) colors its outline (null: none). */
export function sprite(px, X, Y, w, h, draw, edge = null) {
  const b = new Buf(w, h, 2);
  draw(b);
  if (edge) b.outline(edge);
  b.blit(px, X, Y);
  return b;
}
/** An outline in a darker (shaded sides) or lighter-dark (lit sides) shade of the thing's own color. */
export const selfEdge = (pal) => (tag, side) => {
  const p = pal[(tag || '').split(':')[0]];
  if (!p) return null;
  return side === 'bottom' || side === 'right' ? p[1] : p[0];
};
/** An ink outline (for what she can touch). */
export const inkEdge = () => INK;

// colors as [r, g, b, a], parsed once ('#rrggbb', '#rrggbbaa' or 'rgba(...)')
const RGBA = new Map();
function rgbaOf(c) {
  let v = RGBA.get(c);
  if (v) return v;
  if (c[0] === '#') { const n = parseInt(c.slice(1, 7), 16); v = [n >> 16, (n >> 8) & 255, n & 255, c.length >= 9 ? parseInt(c.slice(7, 9), 16) / 255 : 1]; }
  else { const m = c.match(/[\d.]+/g).map(Number); v = [m[0], m[1], m[2], m.length > 3 ? m[3] : 1]; }
  RGBA.set(c, v);
  return v;
}
/**
 * A W x H picture as bytes, painted by fn(px, W, H): px(x, y, color, w, h) fills a rectangle (a
 * see-through color blends over what is there, as in pixelkit's pixelBuffer). px.bytes is the buffer.
 * Lean on purpose: a backdrop is a hundred thousand calls of px, the same color many times in a row.
 */
export function paint(W, H, fn) {
  const data = new Uint8ClampedArray(W * H * 4);
  let last = null; let r = 0; let g = 0; let b = 0; let a = 1;
  const px = (x, y, c, w = 1, h = 1) => {
    if (!c) return;
    if (c !== last) { const v = rgbaOf(c); r = v[0]; g = v[1]; b = v[2]; a = v[3]; last = c; }
    if (w === 1 && h === 1 && a >= 1 && (x | 0) === x && (y | 0) === y) { // one whole pixel, the most common call
      if (x >= 0 && y >= 0 && x < W && y < H) { const i = (y * W + x) * 4; data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255; }
      return;
    }
    x = Math.round(x); y = Math.round(y);
    const x0 = Math.max(0, x); const y0 = Math.max(0, y); const x1 = Math.min(W, x + Math.round(w)); const y1 = Math.min(H, y + Math.round(h));
    for (let yy = y0; yy < y1; yy += 1) {
      let i = (yy * W + x0) * 4;
      if (a >= 1) { for (let xx = x0; xx < x1; xx += 1, i += 4) { data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255; } continue; }
      for (let xx = x0; xx < x1; xx += 1, i += 4) {
        const da = data[i + 3] / 255; const oa = a + da * (1 - a);
        data[i] = (r * a + data[i] * da * (1 - a)) / oa; data[i + 1] = (g * a + data[i + 1] * da * (1 - a)) / oa; data[i + 2] = (b * a + data[i + 2] * da * (1 - a)) / oa; data[i + 3] = oa * 255;
      }
    }
  };
  px.bytes = { data, W, H };
  fn(px, W, H);
  return { px, data };
}
/** Copies a painted picture's pixels (src: { data, W, H }) into px at X, Y; mask(x, y) may skip some. */
export function copyInto(px, X, Y, src, mask = null) {
  const dst = px.bytes;
  for (let y = 0; y < src.H; y += 1) {
    for (let x = 0; x < src.W; x += 1) {
      if (mask && !mask(x, y)) continue;
      const i = (y * src.W + x) * 4;
      if (dst) {
        const tx = X + x; const ty = Y + y;
        if (tx < 0 || ty < 0 || tx >= dst.W || ty >= dst.H) continue;
        const j = (ty * dst.W + tx) * 4;
        dst.data[j] = src.data[i]; dst.data[j + 1] = src.data[i + 1]; dst.data[j + 2] = src.data[i + 2]; dst.data[j + 3] = 255;
      } else px(X + x, Y + y, `rgba(${src.data[i]},${src.data[i + 1]},${src.data[i + 2]},1)`);
    }
  }
}

/**
 * Things in a scene (a tree, a cottage, the landmark, a flower, the path): painted through T(name, draw).
 * When o.boxes is a list, each thing's box is noted in it, and when o.marks is a Map, each pixel a
 * thing paints is marked with its name (y * 1000 + x: name), for the checks of what stands where.
 */
export function things(px, o) {
  return (name, draw) => {
    if (!o.boxes && !o.marks) { draw(px); return; }
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    const rec = (x, y, c, w = 1, h = 1) => {
      if (c && w > 0 && h > 0) {
        const x0 = Math.round(x); const y0 = Math.round(y); const x1 = x0 + Math.round(w); const y1 = y0 + Math.round(h);
        b[0] = Math.min(b[0], x0); b[1] = Math.min(b[1], y0); b[2] = Math.max(b[2], x1); b[3] = Math.max(b[3], y1);
        if (o.marks) for (let yy = y0; yy < y1; yy += 1) for (let xx = x0; xx < x1; xx += 1) o.marks.set(yy * 1000 + xx, name);
      }
      px(x, y, c, w, h);
    };
    rec.bytes = px.bytes;
    draw(rec);
    if (b[0] < Infinity && o.boxes) o.boxes.push({ name, box: b });
  };
}

/**
 * What she touches on the hub (art pixels: the doors and their shadows, the doors' stars, the jar,
 * the buddy as it bobs, the book and house buttons). The backdrop stays calm there, and a landmark
 * keeps at least 6 pixels away (calm(x, y, 6)).
 */
export const HUB_KEEP = [[19.2, 75.6, 72, 130.1], [168, 75.6, 220.8, 130.1], [61.8, 71.4, 76.2, 85.8], [210.6, 71.4, 225, 85.8], [105.6, 4.8, 134.4, 38.4], [98.4, 85.2, 141.6, 130.8], [5.3, 5.3, 29.3, 31], [216, 4.8, 235.2, 25.7]];
/**
 * Whether a pixel is at least g pixels clear of all the boxes. Whole pixels near the stage are
 * looked up in a mask made on first use (the scatter asks thousands of times a picture).
 */
export const clearOf = (boxes, g = 0) => {
  const MX = 16; const MW = 272; const MH = 192; // the mask: x from -16 to 255, y from -16 to 175
  let mask = null;
  return (x, y) => {
    const i = x + MX; const j = y + MX;
    if (i >= 0 && i < MW && j >= 0 && j < MH && Math.floor(x) === x && Math.floor(y) === y) {
      if (!mask) {
        mask = new Uint8Array(MW * MH).fill(1);
        // a whole pixel x is in a box's reach when x0 - g - 1 < x < x1 + g (and so for y)
        for (const [x0, y0, x1, y1] of boxes) {
          const a = Math.max(0, Math.floor(x0 - g - 1) + 1 + MX); const b = Math.min(MW, Math.ceil(x1 + g) + MX);
          for (let jj = Math.max(0, Math.floor(y0 - g - 1) + 1 + MX); jj < Math.min(MH, Math.ceil(y1 + g) + MX); jj += 1) if (b > a) mask.fill(0, jj * MW + a, jj * MW + b);
        }
      }
      return mask[j * MW + i] === 1;
    }
    for (const [x0, y0, x1, y1] of boxes) if (!(x + 1 <= x0 - g || x >= x1 + g || y + 1 <= y0 - g || y >= y1 + g)) return false;
    return true;
  };
};
/** vnoise(x, y, scale, s) (pixelkit.js), the same numbers, keeping the last cell's corners (for a walk over the pixels). */
export function noiser(scale, s) {
  let cx = NaN; let cy = NaN; let a = 0; let b = 0; let c = 0; let d = 0;
  return (x, y) => {
    const fx = x / scale; const fy = y / scale; const ix = Math.floor(fx); const iy = Math.floor(fy);
    if (ix !== cx || iy !== cy) { cx = ix; cy = iy; a = h2(ix, iy, s); b = h2(ix + 1, iy, s); c = h2(ix, iy + 1, s); d = h2(ix + 1, iy + 1, s); }
    const tx = fx - ix; const ty = fy - iy; const sx = tx * tx * (3 - 2 * tx); const sy = ty * ty * (3 - 2 * ty);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}
/**
 * Ground in bands down a column from y0 (e: the bands' tops; C: far to near), with soft patches of
 * the next band's colors where noise(x, y) says, from band `first` on; painted in runs of one color.
 */
function groundColumn(px, x, y0, H, e, C, noise, first) {
  const last = C.length - 1; let k = 0; let run = null; let from = y0;
  for (let y = y0; y < H; y += 1) {
    while (k < e.length && y >= e[k]) k += 1;
    let c = C[Math.min(k, last)];
    if (noise && k > first) { const n = noise(x, y * 1.7); if (n > 0.74) c = C[Math.min(k, last) - 1]; else if (n < 0.2 && k + 1 < C.length) c = C[k + 1]; }
    if (c !== run) { if (run !== null) px(x, from, run, 1, y - from); run = c; from = y; }
  }
  if (run !== null) px(x, from, run, 1, H - from);
}
const hubBusy = clearOf(HUB_KEEP, 2);
/** Where small things may go on a hub: 2 art px clear of what she touches, 4 clear of the buddy. */
const buddyCalm = clearOf([HUB_KEEP[5]], 4);
const hubOk = (x, y) => hubBusy(x, y) && buddyCalm(x, y);

/** The sky in soft stepped bands (C: top to bottom), down to `bottom`. */
export function skyBands(px, W, top, bottom, C, seed, amp = 2.2) {
  const n = C.length; const edges = [];
  for (let x = 0; x < W; x += 1) {
    for (let k = 1; k < n; k += 1) edges[k - 1] = Math.round(top + (bottom - top) * (k / n) * 1.04) + wave(x, amp, 19 + k * 5, k * 1.5, seed + k);
    // down the column a band at a time: band k from y until its edge (a band's index only grows going down)
    let k = 0; let y = top;
    while (y < bottom) {
      while (k < n - 1 && y >= edges[k]) k += 1;
      const end = k < n - 1 ? Math.min(bottom, edges[k]) : bottom;
      px(x, y, C[k], 1, end - y); y = end;
    }
  }
}
/**
 * Ground in soft wavy bands from the horizon (C: far to near, lighter far off), with big soft
 * patches of two pixels and more. at: the bands' tops below the horizon.
 */
export function groundBands(px, W, H, hz, C, seed, at = [6, 18, 40], patches = true) {
  const noise = patches ? noiser(24, seed + 9) : null;
  for (let x = 0; x < W; x += 1) groundColumn(px, x, hz, H, at.map((d, k) => hz + d + wave(x, 1.6 + k * 0.4, 17 + k * 6, k + 1, seed + k)), C, noise, 0);
}
/** Scatters small things over the ground: fn(x, y, near, j) for spots where ok(x, y). */
export function scatter(W, H, top, ok, fn, seed, step = [4, 3]) {
  for (let y = top; y < H; y += step[1]) {
    for (let x = 1; x < W; x += step[0]) {
      const ox = x + Math.floor(h2(x, y, seed + 1) * 3); const oy = y + Math.floor(h2(x, y, seed + 2) * 2);
      if (!ok(ox, oy)) continue;
      fn(ox, oy, (oy - top) / (H - top), h2(x, y, seed));
    }
  }
}

// ---------- pieces of the outdoors ----------

/** A puffy cloud on a flat bottom (w wide, its tallest heap about h high), lit from above; no outline. */
export function cloud(px, x0, y0, w, h, P, seed) {
  const yb = y0 + h; const heaps = [];
  const n = Math.max(2, Math.round(w / 10));
  for (let i = 0; i < n; i += 1) {
    const t = (i + 0.5) / n; const r = h * (0.5 + 0.5 * Math.sin(Math.PI * t)) * (0.85 + 0.3 * h2(i, 3, seed));
    heaps.push([x0 + w * t, yb - r * 0.55, r]);
  }
  const inside = (x, y) => {
    if (y >= yb) return false;
    for (let i = 0; i < heaps.length; i += 1) { const [cx, cy, r] = heaps[i]; if ((x + 0.5 - cx) ** 2 + ((y + 0.5 - cy) * 1.1) ** 2 <= r * r) return true; }
    return false;
  };
  for (let y = Math.floor(y0 - h); y < yb; y += 1) {
    for (let x = Math.floor(x0 - h); x < x0 + w + h; x += 1) {
      if (!inside(x, y)) continue;
      const up = yb - y;
      let k = up <= 2 ? 1 : 2;
      if (up <= 1 && !inside(x - 1, y)) k = 0;
      if (!inside(x, y - 2) || (!inside(x - 2, y) && !inside(x, y - 1))) k = 3; // the lit tops
      if (k === 2 && up <= 4 && cell(x, y, seed) > 0.6) k = 1;
      px(x, y, P[k]);
    }
  }
}

/**
 * Round heaps (a tree's crown, a bush, a cloud bank), lit from the upper left: each heap a little
 * lighter on top, its lower right in shade, and a darker rim where it lies over the heap behind.
 * L: colors dark..light.
 */
export function crown(px, heaps, L, seed, rim = true) {
  // which pixels a heap already covers (to rim the heaps in front), over the heaps' box
  let X0 = Infinity; let Y0 = Infinity; let X1 = -Infinity; let Y1 = -Infinity;
  for (const [cx, cy, r] of heaps) { X0 = Math.min(X0, Math.floor(cx - r - 1)); Y0 = Math.min(Y0, Math.floor(cy - r - 1)); X1 = Math.max(X1, cx + r + 1); Y1 = Math.max(Y1, cy + r + 1); }
  const OW = Math.floor(X1) - X0 + 1; const OH = Math.floor(Y1) - Y0 + 1; const owned = new Uint8Array(Math.max(0, OW * OH));
  const own = (x, y) => x >= X0 && y >= Y0 && x - X0 < OW && y - Y0 < OH && owned[(y - Y0) * OW + x - X0] === 1;
  const sorted = [...heaps].sort((a, b) => a[1] - b[1]);
  sorted.forEach(([cx, cy, r], hi) => {
    for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y += 1) {
      for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x += 1) {
        const dx = (x + 0.5 - cx) / r; const dy = (y + 0.5 - cy) / r; const d = Math.hypot(dx, dy);
        const rough = (cell(x, y, seed + hi) - 0.5) * 0.18;
        if (d > 1 + rough) continue;
        const lit = -0.6 * dx - 0.8 * dy + (cell(x, y, seed + 7) - 0.5) * 0.35;
        let k = lit > 0.55 ? 3 : lit > 0.05 ? 2 : lit > -0.5 ? 1 : 0;
        if (rim && d > 0.86 + rough && dy > -0.2 && own(x, y + 2)) k = 0;
        k = Math.min(k, L.length - 1);
        px(x, y, L[k]);
        owned[(y - Y0) * OW + x - X0] = 1;
      }
    }
  });
}
/** A row of round far trees along y (a forest's edge), hazy. */
export function treeRow(px, x0, x1, y, P, seed, big = 1) {
  const heaps = [];
  for (let x = x0; x < x1; x += 7 + Math.floor(h2(x, 1, seed) * 5)) {
    const r = (5 + h2(x, 2, seed) * 4) * big;
    heaps.push([x, y - r * 0.8 - h2(x, 3, seed) * 3 * big, r]);
  }
  crown(px, heaps, P, seed, true);
}
/** A little flower: a plus of petals round a center (3 x 3), or a dot of two. F: [dark, petal, heart]. */
export function flower(px, x, y, F, small) {
  if (small) { px(x, y, F[1], 2, 1); px(x, y + 1, F[0], 2, 1); return; }
  px(x, y - 1, F[1], 2, 1); px(x - 1, y, F[1], 1, 2); px(x + 2, y, F[1], 1, 2); px(x, y + 2, F[0], 2, 1);
  px(x, y, F[2], 2, 2);
}
/** A tuft of grass: a little V of blades. */
export function tuft(px, x, y, c, c2) {
  px(x, y - 2, c, 1, 3); px(x + 2, y - 3, c, 1, 4); px(x + 4, y - 2, c, 1, 3); px(x + 1, y, c2, 3, 1);
}
/** A rounded stone or rock (w wide), lit from the upper left. R: colors dark..light. */
export function rock(px, x0, base, w, R, seed = 47, hr = 0.55) {
  const h = Math.round(w * hr);
  for (let y = base - h; y < base; y += 1) for (let x = x0; x < x0 + w; x += 1) {
    const dx = (x + 0.5 - x0 - w / 2) / (w / 2); const dy = (y + 0.5 - base) / h;
    if (dx * dx + dy * dy > 1) continue;
    const lit = -0.5 * dx - 0.85 * dy + (cell(x, y, seed) - 0.5) * 0.2;
    px(x, y, lit > 0.75 ? R[3] : lit > 0.35 ? R[2] : lit > -0.1 ? R[1] : R[0]);
  }
}
/** Light coming down: wide slanting shafts of see-through white, fading in steps. */
export function rays(px, top, bottom, shafts, tint = '235,250,255', k = 1) {
  for (const [x0, w, lean] of shafts) {
    for (let y = top; y < bottom; y += 1) {
      const t = (y - top) / (bottom - top);
      const a = (t < 0.4 ? 0.16 : t < 0.7 ? 0.11 : 0.06) * k;
      px(Math.round(x0 + (y - top) * lean), y, `rgba(${tint},${a})`, w, 1);
    }
  }
}
/** A strand of kelp or a hanging vine: a wavy stalk with leaves to either side. K: dark..light. */
export function kelp(px, x0, base, h, K, seed, leaves = true, dir = -1) {
  for (let i = 0; i < h; i += 1) {
    const y = base + dir * i; const x = Math.round(x0 + Math.sin(i / 7 + seed) * 2.2);
    px(x, y, K[1], 2, 1); px(x, y, K[2], 1, 1);
    if (leaves && i > 4 && i % 6 === seed % 6) {
      const d = (i / 6) % 2 < 1 ? -1 : 1;
      px(x + (d < 0 ? -3 : 2), y - 1, K[2], 3, 2); px(x + (d < 0 ? -4 : 4), y - 2, K[3] || K[2], 2, 1);
    }
  }
}
/** Branching coral: a fan of round-tipped branches. C: colors dark..light. */
export function coral(px, cx, base, h, C, seed) {
  const tips = [[-0.8, 0.7], [-0.35, 1], [0.15, 0.85], [0.6, 0.95], [0.95, 0.6]];
  for (const [i, [a, l]] of tips.entries()) {
    const len = h * l * (0.85 + 0.3 * h2(i, 1, seed));
    for (let t = 0; t <= len; t += 0.5) {
      const x = Math.round(cx + a * t * 0.55 + Math.sin(t / 3 + i) * 0.8); const y = Math.round(base - t);
      px(x, y, t > len - 2 ? C[3] : a < 0 ? C[2] : C[1], 2, 1);
    }
  }
  px(Math.round(cx - 2), base - 1, C[0], 5, 2);
}
/** A starfish (5 x 5). */
export function starfish(px, x, y, c, c2) { px(x + 2, y, c, 1, 2); px(x, y + 2, c, 5, 1); px(x + 1, y + 1, c, 3, 2); px(x + 1, y + 3, c, 1, 2); px(x + 3, y + 3, c, 1, 2); px(x + 2, y + 2, c2, 1, 1); }
/** A scallop shell (5 x 4). N: dark..light. */
export function shell(px, x, y, N) { px(x + 1, y, N[3], 3, 1); px(x, y + 1, N[3], 5, 2); px(x + 1, y + 1, N[2], 1, 2); px(x + 3, y + 1, N[2], 1, 2); px(x + 2, y + 3, N[1], 1, 1); }
/** A bubble of 3 x 3 or 2 x 2. */
export function bubble(px, x, y, big) {
  if (big) { px(x, y, '#cff4ff', 3, 3); px(x + 1, y + 1, '#8ed8f0', 2, 2); px(x, y, '#ffffff', 1, 1); }
  else { px(x, y, '#cff4ff', 2, 2); px(x, y, '#ffffff', 1, 1); }
}
/** A little fish or bird far off (4 x 2). */
export function fishy(px, x, y, c, flip) { px(x + (flip ? 1 : 0), y, c, 3, 2); px(x + (flip ? 0 : 3), y, c, 1, 1); px(x + (flip ? 0 : 3), y + 1, c, 1, 1); }
/** A bird far off: a soft little V (5 x 2). */
export function bird(px, x, y, c) { px(x, y, c, 2, 1); px(x + 3, y, c, 2, 1); px(x + 1, y + 1, c, 3, 1); }
/** A few stars in a night sky: points and little crosses, clear of the boxes she touches when ok() says. */
export function stars(px, W, top, bottom, n, C, seed, ok = () => true) {
  for (let i = 0; i < n; i += 1) {
    const x = Math.floor(h2(i, 1, seed) * W); const y = top + Math.floor(h2(i, 2, seed) * (bottom - top));
    if (!ok(x, y)) continue;
    const c = C[Math.floor(h2(i, 3, seed) * C.length)];
    if (h2(i, 4, seed) > 0.86) { px(x, y - 1, c, 1, 3); px(x - 1, y, c, 3, 1); } else px(x, y, c, h2(i, 5, seed) > 0.6 ? 2 : 1, 1);
  }
}

// ---------- Forest Village ----------

export const MEADOW = {
  sky: ['#6ab4e6', '#80c1ec', '#97ceef', '#b0daf1', '#c9e6f1', '#ddefee'],
  cloud: ['#c8dcec', '#dfecf5', '#f2f8fb', '#ffffff'],
  hill: ['#86b8a2', '#97c5aa', '#a9d1b2'],
  far: ['#4f8f6a', '#5f9f6e', '#73b073', '#8cc27c'], // the far forest
  leaf: ['#2f6a4f', '#3f8a4c', '#54a752', '#6cb85a', '#8dd263', '#b8e37a'],
  grass: ['#a6dc6e', '#8dd263', '#7cca5c', '#68bf55', '#54a752'], // far to near
  dirt: ['#b58658', '#cfa06a', '#e2b97e', '#efd09a'],
  thatch: ['#8a5a40', '#b9844a', '#dba95c', '#efcb7c'],
  wash: ['#c9aeb2', '#e8d6cc', '#fbf0e0', '#fffaf0'],
  wood: ['#4a2a36', '#7a4436', '#a8663e', '#cc8a50', '#e8b674', '#f8dca0'],
  flowers: [['#c0487a', '#f58cb0', '#ffd2e2'], ['#d08a1a', '#ffd23f', '#fff4a8'], ['#b8aed0', '#f6f2fa', '#ffffff'], ['#6a4ab0', '#a07ee0', '#d8c4ff']],
  oakLeaf: ['#4f8a6a', '#5f9c6e', '#73ae76', '#8cc283'],
  oakBark: ['#6d5a62', '#82706e', '#99887e'],
};

/**
 * The Great Oak far away (its crown about s * 60 pixels across): a broad crown of heaps, wider than
 * it is tall, on a thick trunk forking into great limbs, its roots spread wide, the owl's hollow dark.
 */
function farOak(px, cx, base, s, P) {
  const L = P.oakLeaf; const B = P.oakBark;
  const r = (v) => v * s;
  for (let y = Math.round(base - r(24)); y < base; y += 1) {
    const t = (y - (base - r(24))) / r(24);
    const hw = r(5.5) + Math.max(0, t - 0.55) ** 2 * r(40);
    for (let x = Math.floor(cx - hw); x <= cx + hw; x += 1) {
      const u = (x + 0.5 - cx) / hw;
      if (t > 0.72 && Math.abs(Math.abs(u) - 0.55) < 0.08 && y > base - r(3)) continue;
      px(x, y, u < -0.3 ? B[2] : u > 0.45 ? B[0] : B[1]);
    }
  }
  for (const [dir, len] of [[-1, 15], [0.15, 12], [1, 16]]) {
    for (let i = 0; i < r(len); i += 1) {
      const y = base - r(21) - i; const x = cx + dir * i * 0.9;
      px(Math.round(x - r(1.6)), Math.round(y), dir < 0 ? B[2] : B[1], Math.max(2, Math.round(r(3.2) * (1 - i / r(len) * 0.4))), 1);
    }
  }
  const C = [[-26, 4, 8], [-17, -4, 10], [-6, -10, 11], [7, -11, 11], [18, -5, 10], [27, 3, 8], [-20, 8, 8], [-8, 3, 11], [6, 2, 12], [19, 7, 9], [-12, 12, 7], [1, 11, 8], [13, 12, 7], [-2, -4, 9]];
  crown(px, C.map(([x, y, rr]) => [cx + r(x), base - r(40) + r(y), r(rr)]), L, 41);
  if (s >= 0.4) px(Math.round(cx - r(2.5)), Math.round(base - r(17)), B[0], 2, 2); // the owl's hollow
}

/** A far thatched cottage of the Forest Village (20 x 17): whitewashed walls, a round thatch roof, a chimney puff. */
function cottage(px, X, Y, P, door) {
  const T = P.thatch; const WS = P.wash; const Wd = P.wood;
  sprite(px, X, Y, 20, 17, (b) => {
    b.rect(3, 8, 14, 8, WS[2], 'wall'); b.rect(3, 14, 14, 2, WS[1], 'wall'); b.rect(14, 8, 3, 8, WS[1], 'wall');
    b.rect(door ? 5 : 11, 10, 3, 6, Wd[2], 'door'); b.rect(door ? 5 : 11, 10, 3, 1, Wd[3], 'door');
    b.rect(door ? 11 : 5, 10, 3, 3, '#86c4ec', 'glass'); b.set(door ? 12 : 6, 10, '#cdeefc', 'glass');
    for (let y = 0; y < 9; y += 1) {
      for (let x = 0; x < 20; x += 1) {
        const dx = (x + 0.5 - 10) / 10.5; const dy = (y + 0.5 - 9) / 9;
        if (dx * dx + dy * dy > 1) continue;
        const lit = -0.5 * dx - 0.85 * dy;
        b.set(x, y, y >= 7 ? T[1] : lit > 0.7 ? T[3] : lit > 0.2 ? T[2] : T[1], 'thatch');
      }
    }
    b.rect(14, 0, 2, 3, '#b0524a', 'brick'); b.set(14, 0, '#d4785c', 'brick');
  }, selfEdge({ wall: [WS[0], WS[0]], door: [Wd[1], Wd[0]], glass: [Wd[1], Wd[1]], thatch: [T[0], T[0]], brick: ['#7a3a46', '#7a3a46'] }));
  px(X + 15, Y - 4, '#f2f4f6', 3, 2); px(X + 17, Y - 7, '#e6ebef', 2, 2);
}

/**
 * The meadow outside the village: sky and clouds, far hills with the Great Oak on one, the forest's
 * edge and cottages, a quiet meadow with a dirt path and flowers along the edges.
 * o: hz (the meadow's top), hills (how high the far hills rise), lm [x, base, s] (the oak), clouds,
 * cottages, trees (the forest edge's size), path [x at the front, x far off, half-width at the front,
 * far], ok(x, y) (where small things may go), blooms.
 */
function meadowLand(px, W, H, o) {
  const T = things(px, o); const hz = o.hz; const M = MEADOW;
  skyBands(px, W, 0, hz, M.sky, 0);
  for (const [cx, cy, w, h, s] of o.clouds || []) T('cloud', (p) => cloud(p, cx, cy, w, h, M.cloud, s));
  // the far hills, rising under the oak; then the oak, hazy
  const far = fade(M, M.sky[4], o.haze ?? 0.3);
  const [lx, lb, ls] = o.lm || [-999, 0, 1];
  const top0 = hz - (o.hills ?? 6);
  const hill = (x) => Math.min(top0 - Math.round(Math.sin(x / 31 + 0.6) * 2 + Math.sin(x / 13)), Math.round(top0 - (top0 - lb) * Math.exp(-(((x - lx) / (40 * ls + 8)) ** 2))));
  for (let x = 0; x < W; x += 1) { const t = hill(x); for (let y = t; y < hz; y += 1) px(x, y, y - t < 2 ? M.hill[2] : y - t < 5 ? M.hill[1] : M.hill[0]); }
  if (o.lm) T('landmark', (p) => farOak(p, lx, lb + 1, ls, far));
  treeRow(px, -6, W + 8, hz + 1, M.far, 5, o.trees ?? 0.7);
  for (const [x, y, d] of o.cottages || []) T('cottage', (p) => cottage(p, x, y, M, d));
  groundBands(px, W, H, hz, M.grass, 3, o.bands || [5, 16, 36]);
  if (o.path) {
    const [x0, x1, w0, w1] = o.path; const D = M.dirt;
    T('path', (p) => {
      for (let y = hz + 1; y < H; y += 1) {
        const t = (y - hz) / (H - hz);
        const cx = x1 + (x0 - x1) * t + Math.sin(t * 5.2) * 5 * t; const hw = w1 + (w0 - w1) * t;
        for (let x = Math.floor(cx - hw - 1); x <= cx + hw + 1; x += 1) {
          const u = (x + 0.5 - cx) / hw; const ragged = (cell(x, y, 17) - 0.5) * 0.3;
          if (Math.abs(u) > 1 + ragged) continue;
          p(x, y, Math.abs(u) > 0.78 + ragged ? D[1] : u < -0.2 && cell(x, y, 19) > 0.55 ? D[3] : D[2]);
        }
      }
    });
  }
  const ok = o.ok || (() => true);
  scatter(W, H, hz + 6, ok, (x, y, near, j) => {
    if (j < 0.05 * near + 0.012) T('tuft', (p) => tuft(p, x, y, near > 0.5 ? M.grass[4] : M.grass[3], M.grass[3]));
    else if (j > 1 - 0.06 * near * near) T('flower', (p) => flower(p, x, y, M.flowers[Math.floor(h2(x, y, 26) * 4)], near < 0.35));
  }, 23);
  for (const [x, y, k] of o.blooms || []) T('flower', (p) => flower(p, x, y, M.flowers[k], false));
}

const meadow = {
  hub: (px, W, H, o = {}) => meadowLand(px, W, H, {
    ...o, hz: 70, hills: 5, lm: [184, 60, 0.55],
    clouds: [[38, 36, 30, 7, 1], [146, 12, 40, 9, 2], [64, 10, 20, 5, 4], [196, 38, 14, 4, 3]],
    cottages: [[40, 50, true], [140, 52, false]],
    path: [86, 48, 8, 1.5], ok: hubOk,
    blooms: [[4, 140, 0], [10, 144, 1], [230, 138, 0], [234, 145, 2], [86, 146, 1], [156, 144, 3], [44, 141, 2], [196, 142, 1]],
  }),
  // the puzzle picture: the oak small in the top right corner, a cottage at the left edge, a path
  // and flowers low at the edges; nothing tall where the animal stands
  puzzle: (px, W, H, o = {}) => meadowLand(px, W, H, {
    ...o, hz: 46, hills: 3, lm: [111, 44, 0.27], trees: 0.42,
    clouds: [[2, 8, 14, 4, 7], [104, 4, 12, 3, 8], [40, 1, 24, 3, 9]],
    cottages: [[-3, 30, true]],
    path: [4, 8, 7, 1.5], ok: clearOf([o.keep || [20, 5, 100, 75]], 0),
    blooms: [[3, 70, 0], [10, 76, 1], [104, 70, 3], [112, 76, 0], [56, 77, 2], [84, 77, 1], [30, 77, 3]],
  }),
  // through the bakery's window (64 x 52)
  view: (px, W, H) => meadowLand(px, W, H, {
    hz: 34, hills: 4, lm: [44, 30, 0.4], trees: 0.6, haze: 0.2,
    clouds: [[6, 10, 16, 4, 11], [40, 4, 12, 3, 12]], cottages: [[2, 20, true]],
    blooms: [[10, 46, 0], [50, 44, 1], [30, 48, 2]], ok: () => false,
  }),
  strip: 50, // the album's top strip: rows from here (the far hills, the cottages and the meadow's edge)
  icon: { sky: ['#97ceef', '#c9e6f1'], ground: ['#8dd263', '#68bf55'] },
};

// ---------- Under the Sea ----------

export const OCEAN = {
  water: ['#8fdcf2', '#74cfee', '#62c2e9', '#55b5e2', '#4ca8da', '#469dd2'],
  far: ['#3b86b6', '#4592c0', '#529fc8'],
  kelpFar: ['#357f9e', '#3f8ca8'],
  floor: ['#6fb7c0', '#86c8c6', '#9ed6cc', '#b5e2d2', '#cbecd8', '#def4de'],
  kelp: ['#1f4a38', '#2c6040', '#3e7a48', '#589650', '#7cb45a', '#a8d06a'],
  rock: ['#4a6a8a', '#5f82a2', '#7898b6', '#94b0c8'],
  coral: [['#b8456a', '#e0607e', '#ff8787', '#ffb0b0'], ['#c0581e', '#f08c3a', '#ffa94d', '#ffd08a'], ['#7a4ab0', '#a678e0', '#c8a0f4', '#e4ccff']],
  wood: ['#2a2630', '#3c3538', '#544841', '#6c5c4c', '#86735a', '#a28d6c'],
  pearl: ['#8aa4c8', '#b4cadf', '#d8e6f0', '#f2f8fc'],
  brass: ['#4a2e1e', '#7a4e22', '#b07a2a', '#dca640', '#f8d470', '#fff0b0'],
  nacre: ['#a8709a', '#d090b8', '#eab4d0', '#f8d8e8', '#fff0f6'],
  shipWood: ['#4a6a84', '#56788f', '#64879c', '#7495a7'],
  octo: ['#6e6cb4', '#8380c4', '#9a96d4', '#b2aee2'],
};
/** A sea anemone: a tuft of soft pink arms on a little foot. */
function anemone(px, x, y) {
  px(x + 1, y + 3, '#c0587a', 5, 2);
  for (let i = 0; i < 4; i += 1) { const ax = x + i * 2; px(ax, y + (i % 2), '#ff9ac0', 2, 3 - (i % 2)); px(ax, y + (i % 2), '#ffd0e2', 1, 1); }
}
/** A big clam, a little open, a pearl inside. */
function clam(px, x, y) {
  const N = OCEAN.nacre;
  px(x, y - 4, N[2], 10, 2); px(x + 1, y - 5, N[3], 8, 1); px(x, y - 2, '#5a3a5a', 10, 1); px(x + 4, y - 2, '#ffffff', 2, 1);
  px(x, y - 1, N[1], 10, 2); px(x + 1, y + 1, N[0], 8, 1);
}

/** The Kraken's ship far off: the old galleon broken in two on a bank of sand, the sleepy octopus between. */
function farShip(px, X, base, s, P) {
  const Wd = P.shipWood; const O = P.octo;
  const r = (v) => Math.round(v * s);
  for (let y = base - r(5); y < base; y += 1) for (let x = X - r(4); x < X + r(64); x += 1) if (inEllipse(x, y, X + r(30), base, r(36), r(6))) px(x, y, P.bank);
  for (let x = X; x < X + r(26); x += 1) {
    const t = (x - X) / r(26);
    const top = base - r(14) - r(10) * (1 - t) + r(3) * t * t;
    const bot = base - r(2) - r(4) * (1 - t) ** 2;
    for (let y = Math.round(top); y < bot; y += 1) px(x, y, y - top < 2 ? Wd[3] : (y - top) % Math.max(2, r(5)) < 1 ? Wd[0] : Wd[1]);
  }
  for (let x = X + r(34); x < X + r(60); x += 1) {
    const t = (x - X - r(34)) / r(26);
    const top = base - r(16) - (t > 0.55 ? r(9) : r(3) * t);
    const bot = base - r(2) - r(3) * t * t;
    for (let y = Math.round(top); y < bot; y += 1) px(x, y, y - top < 2 ? Wd[3] : (y - top) % Math.max(2, r(5)) < 1 ? Wd[0] : Wd[2]);
  }
  px(X + r(50), base - r(21), P.glow, 2, 2); px(X + r(55), base - r(21), P.glow, 2, 2);
  for (let i = 0; i < r(22); i += 1) px(Math.round(X + r(44) + i * 0.25), base - r(24) - i, Wd[1], 2, 1);
  px(X + r(46), base - r(40), P.sail, Math.max(2, r(6)), Math.max(2, r(5)));
  for (let y = base - r(28); y < base - r(8); y += 1) {
    for (let x = X + r(22); x < X + r(40); x += 1) {
      const dx = (x + 0.5 - (X + r(31))) / r(9); const dy = (y + 0.5 - (base - r(19))) / r(9.5);
      if (dx * dx + dy * dy > 1) continue;
      px(x, y, -0.55 * dx - 0.8 * dy > 0.45 ? O[3] : -0.55 * dx - 0.8 * dy > -0.2 ? O[2] : O[1]);
    }
  }
  if (s >= 0.5) {
    px(X + r(27), base - r(18), O[0], 2, 1); px(X + r(33), base - r(18), O[0], 2, 1); // closed eyes
    px(X + r(26), base - r(16), P.cheek, 2, 1); px(X + r(35), base - r(16), P.cheek, 2, 1);
  }
  const arm = (pts) => { for (let i = 1; i < pts.length; i += 1) { const [a, b] = pts[i - 1]; const [c, d] = pts[i]; const n = Math.max(Math.abs(c - a), Math.abs(d - b)) * s * 1.5 + 1; for (let k = 0; k <= n; k += 1) px(Math.round(X + r(a + (c - a) * k / n)), Math.round(base - r(b + (d - b) * k / n)), O[1], 2, 2); } };
  arm([[24, 11], [18, 13], [12, 12], [8, 9]]); arm([[25, 9], [20, 6], [16, 3]]);
  arm([[38, 11], [44, 14], [50, 13], [54, 10]]); arm([[37, 9], [42, 5], [47, 3]]);
}
/** A glass dome house of the village far off: a pearl base with a lit window, a dome of colored glass with light ribs. */
function farDome(px, cx, base, w, tint, haze, t) {
  const h = Math.round(w * 0.6); const g = [mix(tint, '#1a3a6a', 0.25), tint, mix(tint, '#ffffff', 0.35)].map((c) => mix(c, haze, t));
  const pb = ['#e4eef6', '#a8c0d4', '#c8dae8', '#e8f4fa'].map((c) => mix(c, haze, t));
  for (let y = base - 5; y < base; y += 1) for (let x = Math.round(cx - w / 2); x < cx + w / 2; x += 1) px(x, y, y === base - 5 ? pb[0] : x > cx + w / 4 ? pb[1] : pb[2]);
  px(Math.round(cx - 1), base - 4, '#ffd47a', 2, 2);
  for (let y = base - 5 - h; y < base - 5; y += 1) {
    for (let x = Math.round(cx - w / 2); x < cx + w / 2; x += 1) {
      const dx = (x + 0.5 - cx) / (w / 2); const dy = (y + 0.5 - (base - 5)) / h;
      if (dx * dx + dy * dy > 1) continue;
      const rib = Math.abs(dx) < 0.08 || Math.abs(Math.abs(dx) - 0.58) < 0.07 || Math.abs(dy + 0.5) < 0.07;
      px(x, y, rib ? pb[3] : -0.6 * dx - 0.8 * dy > 0.6 ? g[2] : dx > 0.4 ? g[0] : g[1]);
    }
  }
}

/**
 * The sea floor near the village: light from the surface, far reefs and kelp, the Kraken's ship and
 * the glass domes, pale sand with ripples where the buddy and the doors stand, coral and shells
 * along the edges. o: hz (where the near floor begins), lm [X, base, s] (the ship), domes, rays,
 * fish, farKelp, ledge (a rock the ship lies on), rocks, corals, anemones, clams, kelp, stars,
 * shells, bubbles, ok(x, y).
 */
function oceanLand(px, W, H, o) {
  const T = things(px, o); const hz = o.hz; const O = OCEAN; const Wt = O.water;
  skyBands(px, W, 0, hz, Wt, 10, 2.4);
  for (let x = 0; x < W; x += 1) { const d = 2 + wave(x, 1.5, 7, 0.4, 13); px(x, 0, '#c8f0fa', 1, Math.max(1, d)); if ((x >> 1) % 7 === 2) px(x, d, '#e6f8fc', 1, 1); }
  if (o.rays) T('rays', (p) => rays(p, 3, Math.round(hz * 0.85), o.rays));
  for (const [x, y, flip] of o.fish || []) T('fish', (p) => fishy(p, x, y, '#3f8fbf', flip));
  // the far reef along the horizon, low
  const rh = o.reef ?? 6;
  const reef = (x) => hz - rh - Math.round(Math.max(0, Math.sin(x / 19 + 1)) * rh * 0.6 + Math.sin(x / 7) * 1.2);
  for (let x = 0; x < W; x += 1) { const t = reef(x); for (let y = t; y < hz + 2; y += 1) px(x, y, y - t < 2 ? O.far[2] : O.far[1]); }
  for (const [x, h, s] of o.farKelp || []) T('kelp', (p) => kelp(p, x, hz, h, O.kelpFar, s, true));
  const haze = Wt[3]; const ft = o.haze ?? 0.35;
  for (const [x, b, w, t] of o.domes || []) T('dome', (p) => farDome(p, x, b, w, t, haze, ft * 0.7));
  if (o.ledge) T('rock', (p) => { const [x0, y0] = o.ledge; for (let y = y0; y < hz + 2; y += 1) for (let x = x0 + Math.max(0, Math.round((y0 + 3 - y) * 1.5)); x < W; x += 1) px(x, y, x - x0 < 3 ? O.far[2] : O.far[1]); });
  if (o.lm) {
    const P = { ...fade({ shipWood: O.shipWood, octo: O.octo }, haze, ft), bank: mix('#8cc4c4', haze, ft), glow: mix('#9ef0dc', haze, ft * 0.5), sail: mix('#a8d4c4', haze, ft), cheek: mix('#d8a8e0', haze, ft) };
    T('landmark', (p) => farShip(p, o.lm[0], o.lm[1], o.lm[2], P));
  }
  // the floor: pale sand, deeper-tinted far off, soft ripples and patches of light
  const F = O.floor;
  for (let x = 0; x < W; x += 1) {
    const e1 = hz + 4 + wave(x, 1.6, 15, 1, 21); const e2 = hz + 14 + wave(x, 2, 21, 2, 22); const e3 = hz + 34 + wave(x, 2.4, 27, 3, 23);
    for (let y = hz; y < H; y += 1) {
      let k = y < e1 ? 0 : y < e2 ? 1 : y < e3 ? 2 : 3;
      const rp = (y + Math.round(Math.sin(x / 9) * 2)) % 9;
      if (k >= 2 && rp < 2 && vnoise(x, y, 14, 25) > 0.55) k -= 1;
      if (k >= 2 && vnoise(x * 1.3, y * 2, 16, 26) > 0.72) k += 1;
      px(x, y, F[Math.min(k, F.length - 1)]);
    }
  }
  for (const [x, y, w] of o.rocks || []) T('rock', (p) => rock(p, x, y, w, O.rock));
  for (const [x, y, k, h] of o.corals || []) T('coral', (p) => coral(p, x, y, h, O.coral[k], x));
  for (const [x, y] of o.anemones || []) T('anemone', (p) => anemone(p, x, y));
  for (const [x, y] of o.clams || []) T('clam', (p) => clam(p, x, y));
  for (const [x, y, h] of o.kelp || []) T('kelp', (p) => kelp(p, x, y, h, O.kelp, x % 6, true));
  for (const [x, y] of o.stars || []) T('starfish', (p) => starfish(p, x, y, '#ff922b', '#ffd08a'));
  for (const [x, y] of o.shells || []) T('shell', (p) => shell(p, x, y, O.nacre));
  for (const [x, y, big] of o.bubbles || []) T('bubble', (p) => bubble(p, x, y, big));
  const ok = o.ok || (() => true);
  scatter(W, H, hz + 6, (x, y) => ok(x, y - 3) && ok(x + 2, y - 3) && ok(x, y) && ok(x + 2, y), (x, y, near, j) => {
    if (j < 0.035 * near) T('pebble', (p) => p(x, y, F[1], 2, 1));
    else if (j > 1 - 0.03 * near) T('grass', (p) => { p(x, y - 2, O.kelp[3], 1, 3); p(x + 2, y - 3, O.kelp[3], 1, 4); p(x + 1, y, O.kelp[2], 2, 1); });
  }, 41, [5, 4]);
}

const ocean = {
  hub: (px, W, H, o = {}) => oceanLand(px, W, H, {
    ...o, hz: 70, reef: 5, lm: [150, 63, 0.74],
    rays: [[20, 12, 0.35], [80, 8, 0.3], [150, 14, 0.32], [214, 8, 0.3]],
    fish: [[48, 44, false], [54, 47, false], [50, 50, false], [178, 14, true], [184, 17, true]],
    farKelp: [[8, 30, 1], [14, 22, 4], [232, 34, 2]],
    domes: [[56, 66, 18, '#e08ab8'], [83, 67, 12, '#7ec8b8']],
    ok: hubOk,
    rocks: [[0, 150, 22], [218, 150, 24]],
    corals: [[16, 142, 0, 12], [228, 142, 1, 11], [88, 149, 2, 6], [152, 149, 0, 6]],
    anemones: [[6, 136], [222, 137]], clams: [[176, 148]], kelp: [[2, 140, 40], [236, 140, 34]],
    stars: [[44, 141], [196, 143]], shells: [[14, 133], [216, 129], [140, 146]],
    bubbles: [[34, 56, true], [38, 48, false], [206, 46, true], [210, 40, false]],
  }),
  // the puzzle picture: the ship small on a ledge in the top right corner, a dome at the left edge,
  // coral and shells low at the edges; nothing tall where the animal swims
  puzzle: (px, W, H, o = {}) => oceanLand(px, W, H, {
    ...o, hz: 48, reef: 3, lm: [99, 14, 0.3], ledge: [108, 13], haze: 0.25,
    rays: [[2, 6, 0.1]], fish: [[30, 6, false], [36, 9, false], [62, 4, true]],
    domes: [[6, 48, 10, '#e08ab8']],
    corals: [[4, 79, 0, 10], [114, 79, 1, 9]], kelp: [[1, 79, 22]],
    stars: [[108, 68]], shells: [[60, 76], [8, 66]], bubbles: [[44, 2, true], [16, 30, false]],
    ok: clearOf([o.keep || [13, 15, 107, 75]], 0),
  }),
  // through the bakery's porthole (46 x 46)
  view: (px, W, H) => oceanLand(px, W, H, {
    hz: 30, reef: 4, lm: [8, 29, 0.5], haze: 0.2,
    rays: [[4, 6, 0.3], [30, 6, 0.3]], fish: [[30, 10, false], [35, 13, false]], farKelp: [[3, 18, 1], [42, 16, 2]],
    corals: [[6, 45, 0, 7], [40, 45, 1, 6]], shells: [[24, 40]], ok: () => false,
  }),
  strip: 50,
  icon: { sky: ['#62c2e9', '#8fdcf2'], ground: ['#b5e2d2', '#9ed6cc'] },
};

// ---------- a land: the bones every map on dry land shares ----------

/**
 * A map's outdoors on land, the same bones on every map: the sky in bands and what is in it
 * (M.sky), the far land with the landmark faded toward the air (M.far), the near ground in soft
 * bands from its edge (M.edge(x): where the ground begins), maybe a wide flat patch of another
 * ground tone under the buddy (o.patch, in M.patch), a path,
 * the map's things (o.items: [kind, ...args], painted by M.items[kind]) and small things scattered
 * where ok(x, y) (M.small).
 * o: hz (the horizon), lm [x, base, s] (the landmark), patch, path, items, ok, haze, and what
 * the map's own painters read.
 */
export function land(px, W, H, o, M) {
  const T = things(px, o); const hz = o.hz;
  skyBands(px, W, 0, hz + 2, o.skyC || M.skyC, M.seed, M.amp ?? 2.2);
  M.sky?.(T, px, W, hz, o);
  M.far?.(T, px, W, hz, o);
  const edge = (x) => Math.round((M.edge ? M.edge(x, o) : hz));
  const G = o.groundC || M.ground; const at = o.bands || [5, 16, 36];
  // soft patches of the next band's color (never of a beach along the horizon: M.beach)
  const noise = noiser(24, M.seed + 12);
  for (let x = 0; x < W; x += 1) groundColumn(px, x, Math.max(0, edge(x)), H, at.map((d, k) => hz + d + wave(x, 1.6 + k * 0.4, 17 + k * 6, k + 1, M.seed + 3 + k)), G, noise, M.beach ? 1 : 0);
  M.near?.(T, px, W, H, hz, o);
  if (o.patch) T('patch', (p) => groundPatch(p, o.patch, M.patch, M.seed + 5));
  if (o.path) {
    const [x0, x1, w0, w1] = o.path; const D = M.path;
    T('path', (p) => {
      for (let y = hz + 1; y < H; y += 1) {
        const t = (y - hz) / (H - hz);
        const cx = x1 + (x0 - x1) * t + Math.sin(t * 5.2) * 5 * t; const hw = w1 + (w0 - w1) * t;
        for (let x = Math.floor(cx - hw - 1); x <= cx + hw + 1; x += 1) {
          const u = (x + 0.5 - cx) / hw; const ragged = (cell(x, y, 17) - 0.5) * 0.3;
          if (Math.abs(u) > 1 + ragged || y < edge(x)) continue;
          p(x, y, Math.abs(u) > 0.78 + ragged ? D[0] : u < -0.2 && cell(x, y, 19) > 0.55 ? D[2] : D[1]);
        }
      }
    });
  }
  for (const [kind, ...a] of o.items || []) T(M.names?.[kind] || kind, (p) => M.items[kind](p, ...a));
  // small things (at most 6 x 6 from where they stand) only where all of them is clear (asked only
  // where M.small paints something: it paints through T)
  const ok = o.ok || (() => true);
  const clear = (x, y) => ok(x - 1, y - 4) && ok(x + 5, y - 4) && ok(x - 1, y + 2) && ok(x + 5, y + 2) && y >= edge(x) + 3;
  let sx = 0; let sy = 0; const Tc = (name, draw) => { if (clear(sx, sy)) T(name, draw); };
  scatter(W, H, hz + 6, () => true, (x, y, near, j) => { sx = x; sy = y; M.small(Tc, x, y, near, j); }, M.seed + 23);
}

/**
 * A wide, flat area of one other ground tone (cx, cy, rx, ry, rx at least 3 ry): shadowed snow, damp
 * sand, a crater's shallow floor. Its edge wanders (no ring, no rim, no dither), painted in row runs.
 */
function groundPatch(px, [cx, cy, rx, ry], c, seed) {
  const noise = noiser(10, seed);
  for (let y = Math.floor(cy - ry - 3); y <= cy + ry + 3; y += 1) {
    let from = null;
    for (let x = Math.floor(cx - rx - 6); x <= cx + rx + 7; x += 1) {
      const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry) + (noise(x, y * 2.2) - 0.5) * 0.45;
      const inside = x < cx + rx + 6 && d <= 1;
      if (inside && from === null) from = x;
      if (!inside && from !== null) { px(from, y, c, x - from, 1); from = null; }
    }
  }
}
/** A rise in the far land: a smooth bump to `base` round the landmark's x (the land it stands on). */
export const rise = (x, top0, [lx, lb, ls], k = 40) => Math.min(top0, Math.round(top0 - (top0 - lb) * Math.exp(-(((x - lx) / (k * ls + 8)) ** 2))));
/** Fills each column from top(x) down to bottom with C: [lit edge, under it, body]. */
export function ridge(px, W, top, bottom, C, lit = 2, mid = 5) {
  for (let x = 0; x < W; x += 1) { const t = top(x); for (let y = t; y < bottom; y += 1) px(x, y, y - t < lit ? C[0] : y - t < mid ? C[1] : C[2]); }
}
/** A palm (h high, its trunk leaning by `lean` at the top): a ringed trunk and drooping fronds. P: { trunk, frond }. */
export function palm(px, x0, base, h, lean, P, len = 0) {
  const Tk = P.trunk; const F = P.frond;
  let cx = x0;
  for (let i = 0; i < h; i += 1) { const t = i / h; cx = Math.round(x0 + lean * t * t); px(cx, base - i, (i >> 1) % 2 ? Tk[1] : Tk[2], 2, 1); px(cx + 2, base - i, Tk[0], 1, 1); }
  const cy = base - h; const L = len || Math.max(7, Math.min(20, Math.round(h * 0.3)));
  for (const [a, d] of [[-2.9, 1], [-2.3, 1.1], [-1.6, 0.8], [-0.85, 1.1], [-0.25, 1], [-3.3, 0.7], [0.15, 0.7]]) {
    for (let t = 0; t < L * d; t += 0.5) {
      const u = t / (L * d); const x = Math.round(cx + 1 + Math.cos(a) * t); const y = Math.round(cy + Math.sin(a) * t * 0.55 + u * u * L * 0.55);
      px(x, y, u < 0.7 ? F[2] : F[1], 2, 1); if (u < 0.75) px(x, y + 1, F[0], 2, 1); if (u < 0.4) px(x, y - 1, F[3], 1, 1);
    }
  }
  px(cx, cy + 1, '#6a4a2e', 2, 2); px(cx + 2, cy + 2, '#80583a', 2, 2);
}

// ---------- Sunset beach ----------

export const SUNSET = {
  sky: ['#d98aa8', '#eb98a2', '#f4aa96', '#f9bd92', '#fccf98', '#fde0aa'],
  sun: ['#ffd88a', '#ffe8a8', '#fff4cc'],
  cloud: ['#e6889e', '#f2a2ac', '#fcc4bc', '#ffe0d0'],
  sea: ['#b296c4', '#a6a2cc', '#98b2d4', '#8cc0d8', '#9ccedc'],
  sand: ['#dcc09a', '#f3d8a6', '#eecf98', '#e7c48c'],
  palm: { trunk: ['#7a5a3e', '#a07c56', '#bf9a6c'], frond: ['#33704a', '#4a8a52', '#64a45e', '#8cc070'] },
  wreck: { hull: ['#5e5266', '#74667a', '#8a7a8c', '#a08ea0'], sail: ['#d8c8cc', '#ece0e0'], bar: '#e8c8a0', glow: '#b8f0c8' },
  shell: ['#c890a0', '#e8b4bc', '#f8d4d8', '#fff0ee'],
  oats: ['#b89a5a', '#d4b874'],
};
/**
 * The ghost ship far off: an old galleon run aground on a sand bar and listing a little, its stern
 * castle high, its foremast snapped, its sails hanging in tatters from the yards, a pale light aft.
 */
function farWreck(px, X, base, s, P) {
  const r = (v) => Math.round(v * s); const Hl = P.hull;
  for (let y = base - r(4); y < base + 1; y += 1) for (let x = X - r(4); x < X + r(64); x += 1) if (inEllipse(x, y, X + r(30), base + 1, r(36), r(5))) px(x, y, P.bar);
  const tilt = (x) => Math.round((x - X) * 0.07); // down toward the bow
  for (let x = X; x < X + r(56); x += 1) {
    const t = (x - X) / r(56);
    const deck = base - r(12) + tilt(x) - (t < 0.24 ? r(6) : 0) - (t > 0.86 ? r(2) : 0);
    const keel = base - r(1) - Math.round(r(4) * (1 - Math.abs(t * 2 - 1) ** 2)) + tilt(x) * 0;
    for (let y = deck; y < Math.min(keel + r(3), base); y += 1) {
      const d = y - deck;
      px(x, y, d < Math.max(1, r(2)) ? Hl[3] : (y - base) % Math.max(4, r(5)) === 0 ? Hl[0] : t > 0.62 ? Hl[1] : Hl[2]);
    }
  }
  px(X + r(4), base - r(15), P.glow, Math.max(2, r(3)), Math.max(2, r(2))); px(X + r(10), base - r(15), P.glow, Math.max(2, r(2)), Math.max(2, r(2)));
  for (let i = 0; i < r(10); i += 1) px(X + r(56) + i, base - r(13) + tilt(X + r(56)) - Math.round(i * 0.5), Hl[1], 1, 1); // the bowsprit
  const mast = (mx, h) => { const x = X + r(mx); const b = base - r(12) + tilt(x); px(x, b - r(h), Hl[0], Math.max(1, r(2)), r(h)); return [x, b - r(h)]; };
  const sail = (x, y, w, h, seed) => {
    px(x - (w >> 1), y, Hl[0], w, 1);
    for (let yy = 1; yy <= h; yy += 1) for (let xx = 0; xx < w; xx += 1) {
      if (yy > h * 0.45 && h2((xx >> 1) + seed, yy >> 1, 93) > 0.62 - yy / h * 0.2) continue;
      px(x - (w >> 1) + xx, y + yy, xx < w * 0.45 ? P.sail[1] : P.sail[0], 1, 1);
    }
  };
  const [mx, my] = mast(26, 36);
  sail(mx + 1, my + r(4), r(16), r(11), 1); sail(mx + 1, my + r(18), r(20), r(10), 5);
  px(mx, my - r(3), P.sail[0], Math.max(2, r(5)), Math.max(1, r(2)));
  const [fx, fy] = mast(44, 16);
  sail(fx + 1, fy + r(3), r(12), r(8), 9);
  px(fx - 1, fy - 1, Hl[1], Math.max(2, r(3)), 1);
}
/** The sun low over the sea (radius R), its glow round it in steps. */
function sun(px, cx, cy, R, S) {
  for (let y = Math.floor(cy - R - 3); y <= cy + R + 3; y += 1) for (let x = Math.floor(cx - R - 3); x <= cx + R + 3; x += 1) {
    const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
    if (d <= R) px(x, y, d > R - 2 ? S[1] : S[2]); else if (d <= R + 3) px(x, y, 'rgba(255,236,170,0.35)');
  }
}
/** A shell or a starfish on the sand. */
function beachBit(px, x, y, k) {
  if (k === 0) shell(px, x, y, SUNSET.shell);
  else if (k === 1) starfish(px, x, y, '#f08c5a', '#ffd0a0');
  else { px(x, y, '#f0e4d8', 3, 2); px(x + 1, y - 1, '#fffaf2', 2, 1); px(x, y + 2, '#c8a888', 3, 1); } // a pale pebble
}
const sunsetMap = {
  skyC: SUNSET.sky, seed: 120, amp: 1.6, ground: SUNSET.sand, patch: '#c4a888', // damp sand
  edge: (x, o) => o.shore + wave(x, 1.4, 13, 2, 121),
  sky(T, px, W, hz, o) {
    if (o.sun) T('sky', (p) => sun(p, o.sun[0], hz, o.sun[1], SUNSET.sun));
    for (const [cx, cy, w, h, s] of o.clouds || []) T('cloud', (p) => cloud(p, cx, cy, w, h, SUNSET.cloud, s));
    for (const [x, y] of o.birds || []) T('bird', (p) => bird(p, x, y, '#b07890'));
  },
  // the sea down to the shore: deeper far off, the sun's path on it, the wreck on its bar, foam along the edge
  far(T, px, W, hz, o) {
    const S = SUNSET.sea; const shore = (x) => o.shore + wave(x, 1.4, 13, 2, 121);
    for (let x = 0; x < W; x += 1) {
      const e = [hz + 2, hz + 5, hz + 9, hz + 14].map((d, k) => d + wave(x, 1, 11 + k * 4, k, 125 + k));
      for (let y = hz; y < shore(x) + 1; y += 1) { let k = 0; while (k < e.length && y >= e[k]) k += 1; px(x, y, S[Math.min(k, S.length - 1)]); }
    }
    if (o.sun) {
      T('light', (p) => {
        for (let y = hz + 1; y < o.shore - 1; y += 2) {
          const w = Math.max(2, Math.round(o.sun[1] * 1.4 * (1 - (y - hz) / (o.shore - hz + 4)))); const j = Math.round((h2(y, 1, 127) - 0.5) * 4);
          p(o.sun[0] - (w >> 1) + j, y, y - hz < 4 ? SUNSET.sun[2] : SUNSET.sun[1], w, 1);
        }
      });
    }
    if (o.lm) {
      const haze = SUNSET.sea[1]; const t = o.haze ?? 0.42;
      const P = { hull: fade(SUNSET.wreck.hull, haze, t), sail: fade(SUNSET.wreck.sail, haze, t * 0.8), bar: mix(SUNSET.wreck.bar, haze, t * 0.7), glow: mix(SUNSET.wreck.glow, haze, t * 0.5) };
      T('landmark', (p) => farWreck(p, o.lm[0], o.lm[1], o.lm[2], P));
    }
    for (let x = 0; x < W; x += 1) if (cell(x, 0, 129) > 0.3) px(x, shore(x) - 1, '#f4f0f0', 1, 1);
  },
  items: {
    palm: (p, x, base, h, lean, len) => palm(p, x, base, h, lean, SUNSET.palm, len),
    bit: (p, x, y, k) => beachBit(p, x, y, k),
    oats: (p, x, y) => tuft(p, x, y, SUNSET.oats[1], SUNSET.oats[0]),
  },
  names: { bit: 'shell', oats: 'tuft' },
  small(T, x, y, near, j) {
    if (j < 0.03 * near + 0.008) T('tuft', (p) => tuft(p, x, y, SUNSET.oats[1], SUNSET.oats[0]));
    else if (j > 1 - 0.05 * near * near) T('shell', (p) => beachBit(p, x, y, Math.floor(h2(x, y, 131) * 3)));
    else if (j > 0.5 && j < 0.5 + 0.03 * near) T('pebble', (p) => p(x, y, '#d8b88a', 2, 1));
  },
};
const sunset = {
  hub: (px, W, H, o = {}) => land(px, W, H, {
    ...o, hz: 56, shore: 68, sun: [58, 11], lm: [150, 61, 0.7],
    clouds: [[24, 14, 40, 8, 1], [152, 8, 36, 7, 2], [62, 34, 22, 5, 4]],
    birds: [[34, 40], [42, 36], [206, 40]],
    patch: [120, 124, 40, 11], ok: hubOk,
    items: [['palm', 3, 150, 84, 8, 16], ['palm', 234, 148, 70, -5, 14], ['bit', 10, 142, 0], ['bit', 90, 144, 1], ['bit', 150, 145, 0], ['bit', 202, 141, 2], ['oats', 82, 136], ['oats', 160, 138]],
  }, sunsetMap),
  // the puzzle picture: the wreck small in the top right corner, a palm at the left edge, shells low
  puzzle: (px, W, H, o = {}) => land(px, W, H, {
    ...o, hz: 36, shore: 46, sun: [6, 7], lm: [108.6, 40, 0.17], haze: 0.32, bands: [3, 14, 30],
    // a later dusk over wet sand: the pale ghost crab stands out on both
    skyC: ['#c47aa6', '#d286a4', '#e092a0', '#ea9e98', '#f0aa92', '#f2b48e'], groundC: ['#b4927e', '#c6a28a', '#be9a84', '#b6927e'],
    clouds: [[26, 3, 24, 5, 5], [76, 6, 18, 4, 6]], birds: [[48, 16]],
    items: [['palm', 1, 80, 44, 2, 7], ['bit', 20, 76, 0], ['bit', 60, 77, 1], ['bit', 100, 76, 2], ['oats', 112, 74]],
    ok: clearOf([o.keep || [12, 7, 108, 75]], 0),
  }, sunsetMap),
  view: (px, W, H) => land(px, W, H, {
    hz: 24, shore: 36, sun: [14, 7], lm: [26, 30, 0.46], haze: 0.3, bands: [3, 10, 20],
    clouds: [[30, 5, 20, 5, 7]], items: [['palm', 58, 52, 34, -4, 9], ['bit', 12, 46, 0]], ok: () => false,
  }, sunsetMap),
  strip: 40,
  icon: { sky: ['#f9bd92', '#fccf98'], ground: ['#eecf98', '#e7c48c'] },
};

// ---------- the Wild West ----------

export const WEST = {
  sky: ['#5fa8e0', '#74b4e4', '#8cc2e6', '#a8d0e6', '#c8dee4', '#ece4d4'],
  cloud: ['#c8dcec', '#e2ecf4', '#f4f8fb', '#ffffff'],
  mesa: ['#e8a888', '#d48e70', '#c07a60'], // lit top, face, shade
  arch: ['#a8503a', '#c4664a', '#d8805c', '#eaa07a'], // shade..light, in bands
  sand: ['#f0d4a4', '#ebc894', '#e4bc86', '#dcb07a'],
  trail: ['#d8b080', '#e8c898', '#f4dcb0'],
  cactus: ['#2e6a3a', '#3f8a4a', '#58a656', '#7cc070'],
  rock: ['#9a4a3a', '#b8604a', '#d0805e', '#e4a07c'],
  flowers: [['#c0487a', '#f58cb0', '#ffd2e2'], ['#d08a1a', '#ffd23f', '#fff4a8'], ['#c8501e', '#ff8a3c', '#ffd08a']],
};
/** The red rock arch far off: two legs of banded red rock and the span between them, lit on the left. */
function farArch(px, cx, base, s, P) {
  const r = (v) => v * s; const A = P.arch;
  const w = r(26); const h = r(34);
  for (let y = Math.round(base - h); y < base; y += 1) {
    for (let x = Math.floor(cx - w - r(4)); x <= cx + w + r(4); x += 1) {
      const u = (x + 0.5 - cx) / w; const v = (base - y - 0.5) / h; // v: 0 at the foot, 1 at the top
      const outer = Math.abs(u) <= 1 - v * v * 0.18 + (v < 0.2 ? (0.2 - v) * 0.6 : 0);
      const top = v <= 1 - u * u * 0.22;
      const hole = (u / 0.62) ** 2 + ((v + 0.05) / 0.74) ** 2 < 1;
      if (!outer || !top || hole) continue;
      const band = Math.floor((base - y) / Math.max(2, r(4))) % 3;
      const lit = u < -0.55 || (v > 0.86 && u < 0.4);
      const shade = u > 0.62 || (hole === false && (u / 0.62) ** 2 + ((v + 0.05 - 0.06) / 0.74) ** 2 < 1);
      px(x, y, shade ? A[0] : lit ? A[3] : band === 1 ? A[1] : A[2]);
    }
  }
}
/** Flat-topped mesas along the horizon: [x0, x1, height] each, sloping sides. */
function mesas(px, list, hz, M) {
  for (const [x0, x1, h] of list) {
    for (let x = Math.floor(x0 - h * 0.6); x < x1 + h * 0.6; x += 1) {
      const side = x < x0 ? (x0 - x) / (h * 0.6) : x >= x1 ? (x - x1) / (h * 0.6) : 0;
      const top = Math.round(hz - h * (1 - side * 0.85) + (x >= x0 && x < x1 ? 0 : 1));
      for (let y = top; y < hz + 1; y += 1) px(x, y, y - top < 2 ? M[0] : x >= x1 - 3 || side > 0.3 && x > x0 ? M[2] : M[1]);
    }
  }
}
/** A saguaro (h high): a ribbed trunk and two arms turned up. C: dark..light. */
function saguaro(px, x, base, h, C, flip = false) {
  const col = (cx, y0, y1) => { for (let y = y0; y < y1; y += 1) { px(cx, y, C[3], 1, 1); px(cx + 1, y, C[2], 2, 1); px(cx + 3, y, C[1], 1, 1); } px(cx + 1, y0 - 1, C[2], 2, 1); };
  col(x, base - h, base);
  const arm = (side, at, len, up) => {
    const ax = side < 0 ? x - len : x + 4; const ay = base - at;
    px(ax, ay, C[1], len, 3); px(ax, ay, C[2], len, 1);
    col(side < 0 ? ax : ax + len - 4, ay - up, ay + 1);
  };
  arm(flip ? 1 : -1, Math.round(h * 0.45), 4, Math.round(h * 0.32));
  arm(flip ? -1 : 1, Math.round(h * 0.62), 3, Math.round(h * 0.24));
  px(x, base - 1, C[0], 4, 1);
}
function barrel(px, x, y) {
  const C = WEST.cactus;
  px(x, y - 4, C[2], 6, 4); px(x + 1, y - 5, C[2], 4, 1); px(x, y - 4, C[3], 1, 3); px(x + 4, y - 4, C[1], 2, 4); px(x + 2, y - 4, C[1], 1, 3);
  px(x + 2, y - 6, '#f58cb0', 2, 1); px(x + 2, y - 7, '#ffd2e2', 1, 1);
}
const westMap = {
  skyC: WEST.sky, seed: 140, ground: WEST.sand, path: WEST.trail,
  sky(T, px, W, hz, o) {
    for (const [cx, cy, w, h, s] of o.clouds || []) T('cloud', (p) => cloud(p, cx, cy, w, h, WEST.cloud, s));
    for (const [x, y] of o.birds || []) T('bird', (p) => bird(p, x, y, '#5a7a9a'));
  },
  far(T, px, W, hz, o) {
    const haze = o.skyC ? o.skyC[4] : WEST.sky[4]; const t = o.haze ?? 0.36;
    mesas(px, o.mesas || [], hz, fade(WEST.mesa, haze, t + 0.12));
    if (o.lm) {
      const top0 = hz - 2; ridge(px, W, (x) => rise(x, top0, o.lm, 30), hz + 1, fade(WEST.mesa, haze, t));
      T('landmark', (p) => farArch(p, o.lm[0], o.lm[1] + 1, o.lm[2], { arch: fade(WEST.arch, haze, t) }));
    }
  },
  items: {
    saguaro: (p, x, base, h, flip) => saguaro(p, x, base, h, WEST.cactus, flip),
    barrel: (p, x, y) => barrel(p, x, y),
    rock: (p, x, y, w) => rock(p, x, y, w, WEST.rock, 53),
    bloom: (p, x, y, k) => flower(p, x, y, WEST.flowers[k], false),
  },
  names: { bloom: 'flower' },
  small(T, x, y, near, j) {
    if (j < 0.025 * near + 0.006) T('tuft', (p) => tuft(p, x, y, '#b8a060', '#a08850'));
    else if (j > 1 - 0.035 * near * near) T('flower', (p) => flower(p, x, y, WEST.flowers[Math.floor(h2(x, y, 141) * 3)], near < 0.4));
    else if (j > 0.5 && j < 0.5 + 0.025 * near) T('pebble', (p) => { p(x, y, WEST.rock[2], 2, 1); p(x, y + 1, WEST.rock[1], 2, 1); });
  },
};
const west = {
  hub: (px, W, H, o = {}) => land(px, W, H, {
    ...o, hz: 66, lm: [172, 62, 0.95], mesas: [[22, 58, 14], [74, 86, 7], [212, 244, 10]],
    clouds: [[26, 34, 30, 6, 1], [150, 10, 34, 7, 2], [72, 12, 18, 4, 3]], birds: [[60, 30], [66, 27]],
    path: [152, 176, 7, 1.5], ok: hubOk,
    items: [['saguaro', 6, 146, 46, false], ['saguaro', 228, 144, 38, true], ['barrel', 84, 144], ['barrel', 150, 146], ['rock', 0, 150, 12], ['rock', 210, 150, 14], ['bloom', 92, 140, 0], ['bloom', 160, 141, 1], ['bloom', 46, 144, 2]],
  }, westMap),
  // the puzzle picture: the arch small in the top right corner, a saguaro at the left edge, the near
  // ground green prairie (the tan animals stand out on it)
  puzzle: (px, W, H, o = {}) => land(px, W, H, {
    ...o, hz: 44, lm: [108.5, 40, 0.3], mesas: [[28, 50, 5], [-6, 8, 7]], haze: 0.5, bands: [3, 12, 26],
    groundC: ['#c8c890', '#b4c486', '#a4b87c', '#98ae72'],
    clouds: [[30, 4, 22, 5, 5], [70, 10, 14, 3, 6]],
    items: [['saguaro', 3, 78, 30, false], ['barrel', 100, 78], ['bloom', 30, 77, 0], ['bloom', 70, 77, 2], ['bloom', 112, 76, 1]],
    ok: clearOf([o.keep || [24, 9, 96, 75]], 0),
  }, westMap),
  view: (px, W, H) => land(px, W, H, {
    hz: 30, lm: [42, 28, 0.5], mesas: [[4, 16, 5]], haze: 0.35, bands: [3, 10, 20],
    clouds: [[8, 6, 16, 4, 7]], items: [['saguaro', 8, 50, 22, false], ['barrel', 52, 48]], ok: () => false,
  }, westMap),
  strip: 42,
  icon: { sky: ['#8cc2e6', '#c8dee4'], ground: ['#ebc894', '#dcb07a'] },
};

// ---------- Zion Canyon ----------

export const ZION = {
  sky: ['#6fb4e4', '#86c2ea', '#9fd0ee', '#b9ddf0', '#d2e8f0', '#e8f0ea'],
  cloud: ['#c8dcec', '#e0ecf5', '#f3f8fb', '#ffffff'],
  wall: ['#fff4dc', '#f8e2c2', '#f0c4a0', '#e4a482', '#d48a70', '#c47660'], // the rim's light, cream, then down to red
  giant: ['#a45448', '#c06e56', '#d88a68', '#e8a884', '#f6cfae'], // shade..light
  moss: ['#4f8a4c', '#68a656', '#8cc266', '#b0d882'],
  grass: ['#bcd888', '#a8cc70', '#98be60', '#88b054'], // far to near
  river: ['#f0d8b0', '#4fb0b0', '#b4ece2'], // its sandy bank, the water, the light on it
  leaf: ['#4a8a48', '#62a650', '#84c25c', '#aedb78'],
  pine: ['#2f6a4c', '#3f8256', '#56a05e', '#6cb468', '#94cc7c'],
  bark: ['#6a4a42', '#8e6a56', '#b08c70'],
  rock: ['#a45448', '#c87258', '#e09a78', '#f6c8a4'],
  flowers: [['#c8402a', '#ff7a5a', '#ffe08a'], ['#d08a1a', '#ffd23f', '#fff4a8'], ['#6a4ab0', '#b494ec', '#ffffff']],
};
/**
 * The Stone Giant far off, asleep: a long-necked dinosaur of banded sandstone, curled up on the grass
 * with its chin on the ground, its eye shut and a small garden on its back (s * 66 wide, s * 34 tall).
 */
function farGiant(px, cx, base, s, P) {
  const G = P.giant; const M = P.moss; const r = (v) => v * s;
  // [x, up, rx, ry] of each lump, back to front; the neck and the tail are rows of small ones
  const row = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));
  const bez = (t, a, b, c, d) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d;
  const parts = [
    ...row(14, (t) => [-16 - 15 * t, 6.5 - 5 * t, 7 - 5.2 * t, 6 - 4.4 * t]),
    [-6, 12, 18.5, 17.5],
    ...row(22, (t) => [bez(t, 6, 13, 27, 23), bez(t, 14, 29, 29, 8), 7 - 2.4 * t, 7 - 2.4 * t]),
    [-14, 7, 9.5, 9], [8, 6, 8.5, 8.5], [26.5, 5.6, 8.4, 5.8],
  ];
  const at = (x, y) => { for (let i = parts.length - 1; i >= 0; i -= 1) { const [a, b, c, d] = parts[i]; const u = ((x + 0.5 - cx) / s - a) / c; const v = ((base - y - 0.5) / s - b) / d; if (u * u + v * v <= 1) return [i, u, v]; } return null; };
  for (let y = Math.floor(base - r(36)); y < base; y += 1) for (let x = Math.floor(cx - r(36)); x <= cx + r(38); x += 1) {
    const h = at(x, y); if (!h) continue;
    const [i, u, v] = h; const big = i > 38; const lit = -0.5 * u + 0.8 * v;
    let k = lit > 0.62 ? 4 : lit > 0.12 ? 3 : lit > -0.5 ? 2 : 1;
    const band = Math.floor((base - y + 2 * Math.sin(x / r(9))) / Math.max(2, r(3))) % 3 === 0; // its layers
    if (i > 36 && i < 39) k = u * u + v * v > 0.84 && v > 0 ? 1 : Math.min(3, Math.max(2, k)); // the hip and the shoulder: part of the body
    if (band && k > 1) k -= 1;
    if (big && u * u + v * v > 0.86 && v > -0.3 && (at(x, y - 1) || [i])[0] !== i) k = 1; // a soft line where one lump lies on the next
    px(x, y, G[k]);
  }
  // the garden on its back, a little tree in it
  const tops = [[-18, 25.5, 3.6], [-12.5, 29, 4.2], [-6, 31.5, 5], [0, 29.5, 3.6]];
  crown(px, tops.map(([x, up, rr]) => [cx + r(x), base - r(up), r(rr)]), M, 181);
  // asleep: an eye shut in a smile, a nostril, a cheek
  if (s < 0.45) return;
  const ex = Math.round(cx + r(25)); const ey = Math.round(base - r(6.6)); const n = Math.max(1, Math.round(r(1)));
  px(ex - n, ey - 1, P.ink, n, 1); px(ex, ey, P.ink, 2 * n, 1); px(ex + 2 * n, ey - 1, P.ink, n, 1);
  if (s >= 0.8) { px(ex + 7, ey - 1, G[1], 1, 1); px(ex + 3, ey + 4, G[0], 5, 1); px(ex + 2, ey + 3, G[0], 1, 1); px(ex - 3, ey + 1, '#f29a86', 3, 2); }
}
/** The canyon's walls: [x0, x1, height, seed] each: rounded cream crowns going down to red, soft streaks, a green foot. */
function canyonWalls(px, list, hz, Z) {
  for (const [x0, x1, h, sd] of list) {
    const foot = h * 0.5; const n = noiser(9, 190 + sd);
    for (let x = Math.floor(x0 - foot); x < x1 + foot; x += 1) {
      const side = x < x0 ? (x0 - x) / foot : x >= x1 ? (x - x1) / foot : 0; const u = clamp01((x - x0) / (x1 - x0));
      const step = side ? 0.5 * (1 - side) ** 1.6 : u < 0.16 || u > 0.86 ? 0.72 : 0.9 + 0.1 * Math.sin(u * Math.PI); // shoulders, then the crown
      const top = Math.round(hz - h * step - (side ? 0 : 2 * (n(x, 0) - 0.5)));
      for (let y = top; y < hz + 1; y += 1) {
        const t = 1 - (hz - y) / h; let k = y - top < 2 ? 0 : 1 + Math.floor(clamp01(t + (n(x, 40) - 0.5) * 0.16) * 4.4);
        if (y - top >= 2 && k < 5 && cell(x, 3, 191 + sd) > 0.72 && t < 0.4 + 0.5 * cell(x, 5, 192 + sd)) k += 1; // streaks down from the rim
        if (u > 0.82 && y - top >= 2) k = Math.min(5, k + 1);
        px(x, y, Z.wall[k]);
      }
    }
  }
}
const clamp01 = (v) => Math.max(0, Math.min(1, v));
/** A cottonwood (h high): a pale trunk under a round bright crown. */
function cottonwood(px, x, base, h) {
  const B = ZION.bark; const R = h * 0.26; const tw = Math.max(2, Math.round(h / 12));
  px(x - tw, base - Math.round(h * 0.5), B[1], tw * 2, Math.round(h * 0.5)); px(x - tw, base - Math.round(h * 0.5), B[2], Math.max(1, tw - 1), Math.round(h * 0.5)); px(x - tw - 1, base - 2, B[1], tw * 2 + 2, 2);
  crown(px, [[x - R * 0.9, base - h * 0.52, R * 0.8], [x + R * 0.9, base - h * 0.54, R * 0.8], [x - R * 0.5, base - h * 0.74, R * 0.85], [x + R * 0.55, base - h * 0.72, R * 0.8], [x, base - h * 0.6, R]], ZION.leaf, 183);
}
/** A goblin rock (10 x 14): a round head on a stubby body, two sleepy friendly eyes. */
function goblin(px, x, y) {
  const R = ZION.rock;
  px(x + 1, y - 14, R[2], 8, 7); px(x, y - 13, R[2], 10, 5); px(x + 1, y - 14, R[3], 6, 2); px(x, y - 13, R[3], 2, 3); px(x + 8, y - 12, R[1], 2, 4); px(x + 2, y - 7, R[0], 6, 1);
  px(x + 2, y - 6, R[2], 6, 2); px(x + 1, y - 4, R[2], 8, 4); px(x + 1, y - 4, R[3], 2, 3); px(x + 7, y - 6, R[1], 2, 6); px(x + 1, y - 1, R[1], 8, 1);
  px(x + 2, y - 11, '#fff6e4', 2, 2); px(x + 6, y - 11, '#fff6e4', 2, 2); px(x + 3, y - 11, '#5a2a2e', 1, 2); px(x + 7, y - 11, '#5a2a2e', 1, 2); px(x + 4, y - 9, R[0], 2, 1);
}
/** A yucca: a fan of blue-green blades and a tall stalk of cream bells. */
function yucca(px, x, y, tall) {
  for (const [dx, h] of [[-4, 3], [-3, 5], [-1, 7], [1, 7], [3, 5], [4, 3]]) for (let i = 0; i < h; i += 1) px(x + Math.round(dx * i / h), y - i, i > h / 2 ? '#a8cc98' : '#6e9c78', 1, 1);
  if (tall) { px(x, y - 15, '#a8b878', 1, 9); for (const [dx, dy] of [[-1, -16], [1, -14], [-2, -13], [1, -11]]) px(x + dx, y + dy, dy % 2 ? '#fffaf0' : '#f2e4c4', 2, 2); }
}
/** A low prickly pear in flower. */
function pricklyPear(px, x, y) {
  const C = ZION.pine;
  for (const [dx, dy] of [[0, -4], [5, -4], [2, -8], [7, -8]]) { px(x + dx, y + dy, C[2], 4, 4); px(x + dx, y + dy, C[4], 1, 3); px(x + dx + 3, y + dy + 1, C[1], 1, 3); }
  px(x + 3, y - 10, '#f58cb0', 2, 2); px(x + 8, y - 10, '#ffd23f', 2, 2); px(x + 3, y - 10, '#ffd2e2', 1, 1);
}
/** The river's middle [x, y] at t (0 at the fall, 1 at the front), and how wide it is there: it winds round behind the buddy. */
const riverAt = ([a, b, c, d], t) => { const k = (i) => (1 - t) ** 3 * a[i] + 3 * (1 - t) ** 2 * t * b[i] + 3 * (1 - t) * t * t * c[i] + t ** 3 * d[i]; const y = k(1); return [k(0), y, 2.4 + 7.6 * clamp01((y - a[1]) / (d[1] - a[1]))]; };
const inRiver = (P, x, y, g) => { for (let t = 0; t <= 1; t += 0.02) { const [cx, cy, w] = riverAt(P, t); if (Math.abs(x + 2 - cx) < w + g && Math.abs(y - 1 - cy) < w * 0.4 + g) return true; } return false; };
const HUB_RIVER = [[56, 67], [112, 71], [186, 60], [158, 156]];
const zionMap = {
  skyC: ZION.sky, seed: 180, ground: ZION.grass,
  near(T, px, W, H, hz, o) {
    if (!o.river) return;
    const [bank, water, light] = ZION.river;
    T('river', (p) => {
      for (const [c, g] of [[bank, 1.6], [water, 0]]) for (let t = 0; t <= 1; t += 0.004) {
        const [cx, cy, w] = riverAt(o.river, t); const hh = Math.max(1, w * 0.4 + g * 0.5);
        for (let y = Math.round(cy - hh); y < Math.min(H, cy + hh); y += 1) { const k = Math.sqrt(Math.max(0, 1 - ((y + 0.5 - cy) / hh) ** 2)); const x0 = Math.round(cx - (w + g) * k); const x1 = Math.round(cx + (w + g) * k); if (y > hz && x1 > x0) p(x0, y, c, x1 - x0, 1); }
      }
      // light on the ripples: strokes here and there across it (never down the middle, like a road's)
      for (let t = 0.3, i = 0; t < 0.98; t += 0.026, i += 1) { const [cx, cy, w] = riverAt(o.river, t); const u = [-0.6, 0.35, -0.1, 0.62, -0.42, 0.1][i % 6]; const n = 2 + Math.round(h2(i, 1, 187) * w * 0.45); p(Math.round(cx + u * w - n / 2), Math.round(cy + h2(i, 2, 187) * 2), light, n, 1); if (w > 5 && i % 3 === 0) p(Math.round(cx + u * w), Math.round(cy) + 3, mix(water, light, 0.5), n, 1); }
    });
  },
  sky(T, px, W, hz, o) {
    for (const [cx, cy, w, h, s] of o.clouds || []) T('cloud', (p) => cloud(p, cx, cy, w, h, ZION.cloud, s));
    for (const [x, y] of o.birds || []) T('bird', (p) => bird(p, x, y, '#5a7a9a'));
  },
  // the canyon's walls, a thin fall down one of them, green hills; the giant asleep on its own rise
  far(T, px, W, hz, o) {
    const haze = (o.skyC || ZION.sky)[4]; const t = o.haze ?? 0.3;
    canyonWalls(px, o.back || [], hz, { wall: fade(ZION.wall, haze, t + 0.26) }); canyonWalls(px, o.walls || [], hz, { wall: fade(ZION.wall, haze, t) });
    if (o.fall) T('fall', (p) => { const [x, y0] = o.fall; for (let y = y0; y < hz - 2; y += 1) p(x, y, (y >> 1) % 3 === 0 ? '#dceff4' : '#ffffff', 2, 1); p(x - 2, hz - 4, '#f4fbfb', 6, 2); });
    treeRow(px, -4, W + 6, hz + 1, fade(ZION.moss, haze, t), 184, o.trees ?? 0.5);
    if (o.lm) {
      ridge(px, W, (x) => rise(x, hz, o.lm, 26), hz + 1, [ZION.grass[0], mix(ZION.grass[0], ZION.grass[1], 0.5), ZION.grass[1]].map((c) => mix(c, haze, t * 0.4)));
      T('landmark', (p) => farGiant(p, o.lm[0], o.lm[1] + 2, o.lm[2], { giant: fade(ZION.giant, haze, t * 0.8), moss: fade(ZION.moss, haze, t * 0.8), ink: mix('#5a2a2e', haze, t * 0.5) }));
    }
    for (const [x, y, k] of o.zs || []) T('zzz', (p) => { p(x, y, '#ffffff', k, 1); for (let i = 1; i < k - 1; i += 1) p(x + k - 1 - i, y + i, '#ffffff', 1, 1); p(x, y + k - 1, '#ffffff', k, 1); });
  },
  items: {
    cottonwood: (p, x, base, h) => cottonwood(p, x, base, h),
    pine: (p, x, base, h) => spruce(p, x, base, h, ZION.pine),
    goblin: (p, x, y) => goblin(p, x, y),
    yucca: (p, x, y, tall) => yucca(p, x, y, tall),
    pear: (p, x, y) => pricklyPear(p, x, y),
    rock: (p, x, y, w) => rock(p, x, y, w, ZION.rock, 57),
    bloom: (p, x, y, k) => flower(p, x, y, ZION.flowers[k], false),
  },
  names: { bloom: 'flower' },
  small(T, x, y, near, j) {
    if (j < 0.03 * near + 0.008) T('tuft', (p) => tuft(p, x, y, '#74a04a', '#6a9444'));
    else if (j > 1 - 0.04 * near * near) T('flower', (p) => flower(p, x, y, ZION.flowers[Math.floor(h2(x, y, 186) * 3)], near < 0.4));
    else if (j > 0.5 && j < 0.5 + 0.02 * near) T('pebble', (p) => { p(x, y, ZION.rock[3], 2, 1); p(x, y + 1, ZION.rock[2], 2, 1); });
  },
};
const zion = {
  hub: (px, W, H, o = {}) => land(px, W, H, {
    ...o, hz: 66, lm: [178, 64, 1], back: [[92, 126, 28, 3]], walls: [[14, 74, 44, 1], [226, 262, 48, 2]], fall: [56, 26],
    clouds: [[84, 14, 24, 5, 1], [146, 10, 32, 6, 2], [34, 10, 18, 4, 3]], birds: [[92, 40], [98, 37]], zs: [[210, 46, 5], [217, 38, 7]],
    river: HUB_RIVER, ok: (x, y) => hubOk(x, y) && !inRiver(HUB_RIVER, x, y, 5) && !(x > 214 && y > 98) && !(x > 74 && x < 92 && y > 128),
    items: [['cottonwood', 7, 146, 44], ['pine', 234, 146, 40], ['goblin', 80, 147], ['yucca', 94, 147, false], ['pear', 206, 148], ['rock', 18, 150, 12], ['bloom', 34, 144, 0], ['bloom', 48, 146, 1], ['bloom', 176, 143, 2], ['bloom', 188, 146, 0]],
  }, zionMap),
  // the puzzle picture: the giant small in the top right corner, a ponderosa at the left edge, the
  // canyon's green floor under the animal
  puzzle: (px, W, H, o = {}) => land(px, W, H, {
    ...o, hz: 42, lm: [107, 41, 0.38], walls: [[-4, 12, 24, 1]], back: [[28, 56, 14, 3], [62, 80, 11, 5]], haze: 0.26, trees: 0.35, bands: [3, 12, 26],
    clouds: [[34, 4, 22, 5, 5], [72, 9, 14, 3, 6]],
    items: [['pine', 4, 78, 30], ['bloom', 30, 77, 0], ['bloom', 66, 78, 1], ['bloom', 100, 77, 2], ['pear', 106, 79]],
    ok: clearOf([o.keep || [24, 9, 96, 75]], 0),
  }, zionMap),
  view: (px, W, H) => land(px, W, H, {
    hz: 32, lm: [42, 32, 0.5], walls: [[2, 20, 20, 1]], back: [[30, 58, 14, 3]], haze: 0.24, trees: 0.4, bands: [3, 10, 20],
    clouds: [[24, 5, 16, 4, 7]], items: [['cottonwood', 7, 50, 24], ['bloom', 30, 44, 0], ['bloom', 50, 46, 1]], ok: () => false,
  }, zionMap),
  strip: 44,
  icon: { sky: ['#9fd0ee', '#d2e8f0'], ground: ['#a8cc70', '#88b054'] },
};

// ---------- the Florida Keys ----------

export const KEYS = {
  sky: ['#56b4ea', '#6cc0ee', '#84ccf0', '#9ed8f0', '#bce4ee', '#dcf2ec'],
  cloud: ['#bcd8ec', '#dcecf6', '#f4fafd', '#ffffff'],
  sea: ['#2c8cc4', '#3aa6cc', '#54bfd0', '#7ad6d2', '#a8ecd8'], // far (deep) to near (shallow)
  grass: ['#fdf4de', '#a8dc80', '#86cc6c', '#6cbc62', '#56a85c'], // the white sand, then the lawn
  lane: ['#dcbcac', '#f4dfd0', '#fff2e6'],
  bridge: ['#7c98b0', '#a4bac8', '#ccdae0', '#eef4f4'],
  buoy: { red: ['#a83a48', '#d84a4a', '#f47a62'], black: ['#3c3854', '#524e6c', '#7a7694'], yellow: ['#c8922e', '#f4c03c', '#ffe48a'] },
  key: ['#3a8a6c', '#54a474', '#7cc084'],
  palm: { trunk: ['#8a7270', '#ae9484', '#d4bc9c'], frond: ['#1f6a50', '#349058', '#58b05c', '#a0d86c'] },
  leaf: ['#1f6048', '#2f7c4c', '#4a9c52', '#78c062', '#acdc74'],
  scarlet: ['#a02a38', '#d03c36', '#ee5a3a', '#ff8a52', '#ffba7a'],
  bark: ['#6e5a62', '#94807a', '#bca89a'],
  shell: ['#d07a86', '#f4a8a4', '#ffd0c0', '#fff0e0'],
  lime: ['#4e8e2c', '#7cc03a', '#b8ec60', '#f4ffd0'],
  flowers: [['#c03a70', '#ff6a9c', '#ffe27a'], ['#d0702a', '#ff9a4a', '#ffe8a0'], ['#b8b0d0', '#ffffff', '#ffd860']],
};
/** The long bridge far off, from x0 to x1: a pale roadway on arches that stand in the sea. */
function farBridge(px, x0, x1, base, h, P) {
  const n = 10; const top = base - h;
  for (let x = x0; x < x1; x += 1) {
    const u = ((x - x0) % n) / n; const arch = Math.sqrt(Math.max(0, 1 - ((u - 0.5) / 0.38) ** 2)); // 0 at a pier, 1 under the crown
    px(x, top, P[3], 1, 1); px(x, top + 1, P[2], 1, 1);
    for (let y = top + 2; y < base; y += 1) if (arch === 0 || y < top + 2 + (1 - arch) * (h - 2)) px(x, y, u < 0.2 || u > 0.9 ? P[1] : P[0]);
  }
}
/** The great striped buoy far off on its little key (about 44 * s wide, 62 * s high): red, black, red, yellow, black, red. */
function farBuoy(px, cx, base, s, P, land) {
  for (let y = Math.floor(base - 5 * s); y < base + 3 * s; y += 1) for (let x = Math.floor(cx - 36 * s); x < cx + 36 * s; x += 1) if (inEllipse(x, y, cx, base, 34 * s, 4.5 * s)) px(x, y, y < base - 2 * s ? land[2] : y < base ? land[1] : '#fdf4de');
  const h = 62 * s; const top = Math.round(base - h);
  for (let y = top; y < base; y += 1) {
    const v = (y - top) / h;
    const hw = (v < 0.07 ? 11 : v < 0.26 ? 11 + (v - 0.07) * 58 : v < 0.88 ? 22 : 24) * s;
    for (let x = Math.floor(cx - hw); x < cx + hw; x += 1) {
      const u = (x + 0.5 - cx) / hw; const w = v - Math.sqrt(Math.max(0, 1 - u * u)) * 0.035; // the bands curve round it
      const B = w < 0.1 ? P.red : w < 0.5 ? P.black : w < 0.57 ? P.red : w < 0.79 ? P.yellow : w < 0.85 ? P.black : P.red;
      px(x, y, u < -0.45 ? B[2] : u > 0.45 ? B[0] : B[1]);
    }
  }
  if (s > 0.5) { // two lines of writing, too far to read
    px(Math.round(cx - 11 * s), Math.round(top + h * 0.34), '#e8e4ec', Math.round(22 * s), 1); px(Math.round(cx - 9 * s), Math.round(top + h * 0.42), '#e8e4ec', Math.round(18 * s), 1);
    px(Math.round(cx - 12 * s), Math.round(top + h * 0.68), '#8a6a4a', Math.round(24 * s), 1);
  }
}
/** A royal poinciana: a flat red umbrella on spreading limbs (w: half its width). */
function poinciana(px, x, base, h, w, B, C) {
  const cy = base - h;
  for (let y = cy; y < base; y += 1) { const t = (y - cy) / h; const hw = Math.max(1, w * 0.07 * (1 + Math.max(0, t - 0.75) * 3)); px(Math.round(x - hw), y, B[2], Math.ceil(hw), 1); px(Math.round(x), y, B[0], Math.ceil(hw), 1); }
  for (const d of [-0.7, -0.3, 0.35, 0.72]) for (let i = 0; i < w; i += 1) { const t = i / w; px(Math.round(x + d * w * t), Math.round(base - h * 0.5 - t * h * 0.45), d < 0 ? B[2] : B[1], Math.max(2, Math.round((1 - t) * w * 0.12)), 1); }
  const H = [[-0.8, 0.02, 0.2], [0.82, 0.03, 0.2], [-0.5, -0.1, 0.27], [0.5, -0.12, 0.27], [-0.1, -0.24, 0.27], [0.22, -0.22, 0.25], [-0.32, 0.06, 0.24], [0.3, 0.07, 0.24], [0, 0, 0.27]];
  crown(px, H.map(([u, v, r]) => [x + u * w, cy + v * w, r * w]), C, 193);
}
/** A hibiscus bush: a round heap of leaves, wide open flowers. F: [dark, petal, heart]. */
function hibiscus(px, x, base, r, F) {
  crown(px, [[x - r * 0.7, base - r * 0.6, r * 0.62], [x + r * 0.7, base - r * 0.6, r * 0.62], [x, base - r * 0.95, r * 0.8]], KEYS.leaf, 195);
  for (const [u, v] of [[-0.75, -0.9], [0.05, -1.35], [0.7, -0.75], [-0.1, -0.5]]) {
    const X = Math.round(x + u * r); const Y = Math.round(base + v * r);
    px(X - 2, Y - 1, F[1], 6, 3); px(X - 1, Y - 2, F[1], 4, 5); px(X - 1, Y - 2, mix(F[1], '#ffffff', 0.4), 2, 2); px(X + 2, Y + 1, F[0], 2, 1); px(X, Y, F[0], 2, 1); px(X + 1, Y - 1, F[2], 2, 1);
  }
}
/** A queen conch on the sand: knobs along the top, a wide pink lip. */
function conch(px, x, y) {
  const C = KEYS.shell;
  px(x + 2, y - 7, C[2], 3, 2); px(x + 7, y - 8, C[2], 3, 2); px(x + 1, y - 5, C[3], 13, 2); px(x, y - 3, C[2], 16, 1); px(x + 2, y - 2, C[2], 12, 1); px(x + 5, y - 1, C[2], 6, 1);
  px(x + 5, y - 4, C[1], 8, 2); px(x + 6, y - 2, C[1], 5, 1); px(x + 7, y - 3, C[0], 4, 1); px(x + 2, y - 7, C[3], 1, 1); px(x + 7, y - 8, C[3], 1, 1); px(x + 1, y - 2, C[0], 2, 1); px(x + 5, y, '#d8c8a4', 7, 1);
}
/** Two key limes in the grass, one cut in half. */
function limes(px, x, y) {
  const L = KEYS.lime;
  px(x + 1, y - 4, L[1], 3, 5); px(x, y - 3, L[1], 5, 3); px(x + 1, y - 3, L[2], 2, 1); px(x + 2, y, L[0], 2, 1);
  px(x + 7, y - 4, L[0], 4, 5); px(x + 6, y - 3, L[0], 6, 3); px(x + 7, y - 3, L[3], 4, 3); px(x + 8, y - 3, L[2], 1, 1); px(x + 10, y - 1, L[2], 1, 1); px(x + 9, y - 2, L[2], 1, 1);
}
const keysMap = {
  skyC: KEYS.sky, seed: 190, ground: KEYS.grass, path: KEYS.lane, beach: true,
  edge: (x, o) => o.shore + wave(x, 1.4, 14, 1, 191),
  sky(T, px, W, hz, o) {
    for (const [cx, cy, w, h, s] of o.clouds || []) T('cloud', (p) => cloud(p, cx, cy, w, h, KEYS.cloud, s));
    for (const [x, y] of o.birds || []) T('bird', (p) => bird(p, x, y, '#5a84a4'));
  },
  // the sea, deep blue far off and mint over the shallows; low green keys, the long bridge, the buoy
  far(T, px, W, hz, o) {
    const S = KEYS.sea; const shore = (x) => o.shore + wave(x, 1.4, 14, 1, 191); const deep = o.shore - hz;
    for (let x = 0; x < W; x += 1) {
      const e = [0.16, 0.36, 0.58, 0.8].map((d, k) => hz + Math.round(d * deep) + wave(x, 1, 12 + k * 4, k, 192 + k));
      for (let y = hz; y < shore(x) + 1; y += 1) { let k = 0; while (k < e.length && y >= e[k]) k += 1; px(x, y, k > 0 && k < 4 && (y - hz) % 4 === 1 && cell(x, y, 197) > 0.84 ? S[Math.min(4, k + 1)] : S[k]); }
    }
    const haze = (o.skyC || KEYS.sky)[4]; const t = o.haze ?? 0.3;
    for (const [cx, w, h] of o.keys || []) for (let x = cx - w; x <= cx + w; x += 1) {
      const u = 1 - ((x - cx) / w) ** 2; const hh = Math.round(h * u ** 0.6 + (cell(x, 1, 198) - 0.5) * 2); const K = fade(KEYS.key, haze, t);
      if (hh > 0) { px(x, hz + 1 - hh, K[1], 1, hh); px(x, hz + 1 - hh, K[2], 1, 1); if (hh > 2) px(x, hz - 1, K[0], 1, 2); }
      px(x, hz + 1, '#fdf4de', 1, 1);
    }
    if (o.bridge) T('bridge', (p) => farBridge(p, o.bridge[0], o.bridge[1], hz + 2, o.bridge[2], fade(KEYS.bridge, haze, t * 0.7)));
    if (o.lm) T('landmark', (p) => farBuoy(p, o.lm[0], o.lm[1], o.lm[2], fade(KEYS.buoy, haze, t), fade(KEYS.key, haze, t)));
    for (let x = 0; x < W; x += 1) { if (cell(x, 0, 199) > 0.22) px(x, shore(x) - 1, '#ffffff', 1, 1); if (cell(x, 2, 199) > 0.6) px(x, shore(x) - 4, '#e4fcf0', 1, 1); }
  },
  items: {
    palm: (p, x, base, h, lean, len) => palm(p, x, base, h, lean, KEYS.palm, len),
    poinciana: (p, x, base, h, w) => poinciana(p, x, base, h, w, KEYS.bark, KEYS.scarlet),
    hibiscus: (p, x, base, r, k) => hibiscus(p, x, base, r, KEYS.flowers[k]),
    conch: (p, x, y) => conch(p, x, y),
    limes: (p, x, y) => limes(p, x, y),
    bloom: (p, x, y, k) => flower(p, x, y, KEYS.flowers[k], false),
  },
  names: { bloom: 'flower', conch: 'shell' },
  small(T, x, y, near, j) {
    if (near < 0.1) return; // the sand
    if (j < 0.05 * near + 0.01) T('tuft', (p) => tuft(p, x, y, '#a4dc78', '#4a9854'));
    else if (j > 1 - 0.04 * near * near) T('flower', (p) => flower(p, x, y, KEYS.flowers[Math.floor(h2(x, y, 201) * 3)], near < 0.45));
    else if (j > 0.5 && j < 0.5 + 0.02 * near) T('pebble', (p) => { p(x, y, '#fdf4de', 2, 1); p(x, y + 1, '#c8c0a0', 2, 1); });
  },
};
const keys = {
  hub: (px, W, H, o = {}) => land(px, W, H, {
    ...o, hz: 50, shore: 68, lm: [160, 60, 0.62], bridge: [0, 104, 7], keys: [[112, 14, 5], [222, 26, 6]], bands: [22, 34, 56, 76],
    clouds: [[34, 12, 38, 8, 1], [156, 6, 34, 7, 2], [72, 26, 20, 4, 3]], birds: [[60, 34], [67, 31], [196, 32]],
    path: [152, 146, 7, 2], ok: hubOk,
    items: [['palm', 4, 146, 92, 9, 16], ['poinciana', 249, 122, 48, 20], ['hibiscus', 231, 148, 10, 0], ['hibiscus', 84, 150, 8, 1], ['conch', 20, 146], ['limes', 200, 146], ['bloom', 160, 142, 2], ['bloom', 46, 142, 0]],
  }, keysMap),
  // the puzzle picture: the buoy small in the top right corner, the bridge along the horizon, a leaning palm at the left edge
  puzzle: (px, W, H, o = {}) => land(px, W, H, {
    ...o, hz: 30, shore: 42, lm: [109.5, 33, 0.4], bridge: [10, 92, 5], keys: [[4, 9, 4]], haze: 0.3, bands: [15, 22, 32, 44],
    clouds: [[28, 3, 24, 5, 5], [72, 8, 16, 4, 6]], birds: [[52, 14]],
    items: [['palm', 1, 80, 52, 3, 8], ['hibiscus', 113, 80, 6, 0], ['conch', 8, 77], ['limes', 58, 78], ['bloom', 36, 77, 1], ['bloom', 90, 77, 2]],
    ok: clearOf([o.keep || [12, 7, 108, 75]], 0),
  }, keysMap),
  view: (px, W, H) => land(px, W, H, {
    hz: 22, shore: 35, lm: [47, 27, 0.4], bridge: [0, 34, 5], haze: 0.28, bands: [15, 20, 26, 34],
    clouds: [[8, 5, 20, 5, 7]], items: [['palm', 5, 52, 36, 4, 9], ['hibiscus', 56, 53, 6, 0]], ok: () => false,
  }, keysMap),
  strip: 34,
  icon: { sky: ['#84ccf0', '#7ad6d2'], ground: ['#a8dc80', '#6cbc62'] },
};

// ---------- Buccaneer Bay ----------

export const PIRATE = {
  sky: ['#5cb4c0', '#7cc4c0', '#a0d4c0', '#c4e2c0', '#e6eabc', '#f8e8b4'],
  cloud: ['#ecc8a8', '#fae0bc', '#fff2d8', PR.bone[4]],
  sea: [PR.sea[3], PR.sea[4], '#48b4b4', PR.sea[5], PR.sea[6]], // far (deep) to near (shallow)
  sand: [PR.sand[6], '#f7dfae', PR.sand[4], '#ebcc98', PR.sand[3]],
  lane: [PR.sand[3], PR.sand[5], PR.sand[6]],
  isle: [PR.leaf[2], PR.leaf[3], PR.leaf[4]],
  palm: { trunk: [PR.tar[3], PR.tar[5], PR.tar[6]], frond: [PR.leaf[1], PR.leaf[3], PR.leaf[4], PR.leaf[5]] },
  flowers: [[PR.red[1], PR.red[3], PR.gold[4]], [PR.gold[1], PR.gold[3], PR.bone[4]]],
};
/** A chest in the sand with its lid up and its gold showing (22 x 17). */
function chest(px, x, y) {
  const T = PR.tar; const G = PR.gold;
  px(x + 2, y - 17, T[4], 18, 6); px(x + 3, y - 18, T[5], 16, 2); px(x + 3, y - 15, T[1], 16, 5); px(x + 2, y - 17, G[2], 1, 7); px(x + 19, y - 17, G[1], 1, 7);
  for (const [a, b, w] of [[4, 12, 14], [6, 14, 5], [12, 13, 5]]) px(x + a, y - b, G[3], w, 4);
  px(x + 6, y - 14, G[4], 3, 1); px(x + 13, y - 13, G[4], 2, 1); px(x + 9, y - 11, G[2], 3, 1); px(x + 15, y - 11, G[2], 2, 1); px(x + 10, y - 13, PR.red[2], 2, 2); px(x + 10, y - 13, PR.red[4], 1, 1);
  px(x + 1, y - 10, T[4], 20, 10); px(x + 1, y - 10, G[3], 20, 2); px(x + 1, y - 8, T[1], 20, 1); px(x + 1, y - 7, T[5], 14, 1); px(x + 1, y - 4, T[2], 20, 1); px(x + 18, y - 8, T[3], 3, 8); px(x + 1, y - 1, T[1], 20, 1);
  px(x + 4, y - 9, G[2], 2, 8); px(x + 4, y - 9, G[3], 1, 8); px(x + 16, y - 9, G[1], 2, 8); px(x + 9, y - 9, G[3], 4, 4); px(x + 10, y - 7, T[0], 2, 2);
  px(x - 1, y, PR.sand[2], 24, 1); px(x + 24, y - 2, G[3], 3, 2); px(x + 24, y, G[1], 3, 1); px(x - 4, y - 1, G[3], 3, 2); px(x - 4, y - 1, G[4], 1, 1);
}
/** A barrel (w wide), its hoops and the light on its staves. */
function keg(px, x, base, w, h) {
  const T = PR.tar;
  for (let j = 0; j < h; j += 1) {
    const f = (j + 0.5) / h; const b = Math.round(Math.sin(Math.PI * f) * w * 0.12); const hoop = Math.abs(f - 0.22) < 0.06 || Math.abs(f - 0.78) < 0.06;
    for (let i = -b; i < w + b; i += 1) { const u = (i + b + 0.5) / (w + 2 * b); px(x + i, base - 1 - j, hoop ? (u < 0.35 ? PR.iron[3] : u < 0.75 ? PR.iron[2] : PR.iron[1]) : u < 0.12 ? T[4] : u < 0.4 ? T[6] : u < 0.62 ? T[5] : u < 0.85 ? T[4] : T[3]); }
  }
  px(x + 1, base - h - 1, T[6], w - 2, 1); px(x + 2, base - h, T[3], w - 4, 1); px(x - 1, base, PR.sand[2], w + 3, 1);
}
/** An old anchor leaning in the sand. */
function oldAnchor(px, x, base) {
  const I = PR.iron; px(x + 5, base - 20, I[3], 4, 1); px(x + 4, base - 19, I[3], 1, 3); px(x + 9, base - 19, I[2], 1, 3); px(x + 5, base - 16, I[2], 4, 1);
  px(x, base - 14, PR.tar[5], 14, 1); px(x, base - 13, PR.tar[3], 14, 1); px(x + 6, base - 15, I[3], 1, 14); px(x + 7, base - 15, I[2], 1, 14); px(x + 8, base - 13, I[1], 1, 12);
  for (let k = 0; k < 7; k += 1) { const y = base - 1 - Math.round((k / 6) ** 2 * 6); px(x + 6 - k, y - 1, I[3], 1, 2); px(x + 8 + k, y - 1, I[2], 1, 2); }
  px(x - 1, base - 9, I[3], 3, 2); px(x + 13, base - 9, I[2], 3, 2); px(x + 2, base, PR.sand[2], 14, 1);
}
/** X marks the spot: a dashed trail in the sand and a red cross. */
function xSpot(px, x, y) {
  for (let i = 0; i < 5; i += 1) { px(x + i, y - 5 + i, PR.red[2], 2, 1); px(x + 4 - i, y - 5 + i, PR.red[2], 2, 1); }
  for (const [a, b] of [[-6, -3], [-12, -2], [-18, 0]]) px(x + a, y + b, PR.tar[5], 3, 1);
}
const pirateMap = {
  skyC: PIRATE.sky, seed: 330, ground: PIRATE.sand, path: PIRATE.lane, beach: true,
  edge: (x, o) => o.shore + wave(x, 1.4, 15, 2, 331),
  sky(T, px, W, hz, o) {
    for (const [cx, cy, w, h, s] of o.clouds || []) T('cloud', (p) => cloud(p, cx, cy, w, h, PIRATE.cloud, s));
    for (const [x, y] of o.birds || []) T('bird', (p) => bird(p, x, y, '#5a8a94'));
  },
  // the lagoon, jungle islands, Skull Rock on one of them, the ship at anchor
  far(T, px, W, hz, o) {
    const S = PIRATE.sea; const shore = (x) => o.shore + wave(x, 1.4, 15, 2, 331); const deep = o.shore - hz; const haze = PIRATE.sky[4]; const t = o.haze ?? 0.28;
    for (let x = 0; x < W; x += 1) {
      const e = [0.16, 0.36, 0.58, 0.8].map((d, k) => hz + Math.round(d * deep) + wave(x, 1, 12 + k * 4, k, 332 + k));
      for (let y = hz; y < shore(x) + 1; y += 1) { let k = 0; while (k < e.length && y >= e[k]) k += 1; px(x, y, k > 0 && k < 4 && (y - hz) % 4 === 1 && cell(x, y, 337) > 0.84 ? S[Math.min(4, k + 1)] : S[k]); }
    }
    const isle = (cx, w, h, base, K) => { for (let x = Math.round(cx - w); x <= cx + w; x += 1) { const u = 1 - ((x - cx) / w) ** 2; const hh = Math.round(h * u ** 0.55 + Math.abs(Math.sin(x * 0.5)) * 1.6 * u); for (let k = 0; k < hh; k += 1) px(x, base - 1 - k, k > hh - 2 ? K[2] : cell(x, base - k, 338) > 0.62 ? K[2] : cell(x, base - k, 338) < 0.24 ? K[0] : K[1]); px(x, base, PR.sand[6], 1, 1); } };
    for (const [cx, w, h] of o.isles || []) isle(cx, w, h, hz + 1, fade(PIRATE.isle, haze, t + 0.12));
    if (o.lm) T('landmark', (p) => { const [cx, base, R] = o.lm; const put = (x, y, c) => p(x, y, c); const K = fade(PIRATE.isle, haze, t); for (let x = Math.round(cx - R * 1.45); x <= cx + R * 1.45; x += 1) { const u = 1 - ((x - cx) / (R * 1.45)) ** 2; const hh = Math.round(R * 0.3 * u ** 0.6 + (cell(x, 2, 339) - 0.5) * 2); for (let k = 0; k < hh; k += 1) p(x, base - 1 - k, k > hh - 2 ? K[2] : K[cell(x, base - k, 340) > 0.5 ? 1 : 0]); p(x, base, PR.sand[6], 1, 1); } skullRock(put, cx, base - 1, R, { g: 2, haze, t }); });
    if (o.ship) T('ship', (p) => { const [x, base, L, flip] = o.ship; pirateShip((a, b, c) => p(a, b, c), x, base, L, { g: 2, haze, t: t * 0.45, flip }); for (let i = -3; i < L + 4; i += 1) if (cell(x + i, 5, 341) > 0.35) p(x + i, base, '#e4fcec', 1, 1); });
    for (let x = 0; x < W; x += 1) { if (cell(x, 0, 342) > 0.22) px(x, shore(x) - 1, '#ffffff', 1, 1); if (cell(x, 2, 342) > 0.6) px(x, shore(x) - 4, '#dcf8e4', 1, 1); }
  },
  items: {
    palm: (p, x, base, h, lean, len) => palm(p, x, base, h, lean, PIRATE.palm, len),
    house: (p, x, base, w) => { shipHouse((a, b, c) => p(a, b, c), x, base, w, { g: 2, haze: PIRATE.sky[5], t: 0.12 }); p(Math.round(x - w * 0.42), base, PR.sand[2], Math.round(w * 0.84), 1); },
    chest: (p, x, y) => chest(p, x, y),
    barrel: (p, x, y, w, h) => keg(p, x, y, w, h),
    anchor: (p, x, y) => oldAnchor(p, x, y),
    spot: (p, x, y) => xSpot(p, x, y),
    fern: (p, x, y, r) => crown(p, [[x - r * 0.7, y - r * 0.5, r * 0.6], [x + r * 0.7, y - r * 0.5, r * 0.6], [x, y - r * 0.8, r * 0.75]], [PR.leaf[1], PR.leaf[2], PR.leaf[4], PR.leaf[5]], 343),
  },
  small(T, x, y, near, j) {
    if (j < 0.012 * near) T('coin', (p) => { p(x, y, PR.gold[3], 3, 2); p(x, y, PR.gold[4], 1, 1); p(x, y + 2, PR.gold[1], 3, 1); });
    else if (j > 1 - 0.03 * near) T('tuft', (p) => tuft(p, x, y, PR.leaf[4], PR.leaf[3]));
    else if (j > 0.5 && j < 0.5 + 0.035 * near) T('pebble', (p) => { p(x, y, PR.sand[6], 2, 1); p(x, y + 1, PR.sand[2], 2, 1); });
  },
};
// (nothing small on top of the big things)
const pirateClear = clearOf([[0, 60, 15, 150], [14, 124, 50, 150], [70, 124, 92, 150], [217, 124, 240, 150], [219, 72, 240, 102], [170, 138, 203, 149], [75, 62, 100, 84]], 0);
const pirateOk = (x, y) => hubOk(x, y) && pirateClear(x, y);
const pirate = {
  hub: (px, W, H, o = {}) => land(px, W, H, {
    ...o, hz: 50, shore: 68, lm: [168, 60, 18], ship: [38, 62, 42], isles: [[14, 26, 8], [116, 22, 6], [226, 26, 9]], bands: [22, 34, 56, 76],
    clouds: [[70, 8, 26, 6, 1], [184, 10, 22, 5, 2], [4, 36, 24, 5, 3]], birds: [[92, 30], [99, 27], [206, 32]],
    ok: pirateOk,
    items: [['house', 87, 82, 20], ['house', 239, 100, 34], ['palm', 2, 146, 94, 10, 16], ['chest', 21, 147], ['fern', 5, 148, 7], ['barrel', 222, 146, 12, 15], ['barrel', 234, 149, 12, 15], ['spot', 194, 146], ['anchor', 74, 149]],
  }, pirateMap),
  // the puzzle picture: Skull Rock small in the top right corner, the ship at the left, a palm at the left edge
  puzzle: (px, W, H, o = {}) => land(px, W, H, {
    ...o, hz: 30, shore: 42, lm: [108, 35, 10], ship: [7, 37, 20], isles: [[58, 16, 4]], haze: 0.24, bands: [15, 22, 32, 44],
    clouds: [[46, 3, 24, 5, 5], [70, 13, 16, 3, 6]], birds: [[62, 18]],
    items: [['palm', 0, 80, 36, 3, 8], ['chest', 95, 79], ['fern', 3, 80, 5], ['spot', 58, 78]],
    ok: clearOf([o.keep || [12, 7, 108, 75], [88, 58, 120, 80]], 0),
  }, pirateMap),
  view: (px, W, H) => land(px, W, H, {
    hz: 24, shore: 36, lm: [42, 29, 9], ship: [6, 33, 17], isles: [[8, 14, 4]], haze: 0.24, bands: [15, 20, 26, 34],
    clouds: [[26, 3, 18, 4, 7]], items: [['palm', 3, 52, 38, 3, 8], ['barrel', 52, 51, 8, 10]], ok: () => false,
  }, pirateMap),
  strip: 40,
  icon: { sky: [PIRATE.sky[1], PR.sea[5]], ground: [PR.sand[5], PR.sand[3]] },
};

// ---------- the Fjord ----------

export const FJORD = {
  sky: ['#76aada', '#88b6e0', '#9cc2e4', '#b0cee8', '#c6dcee', '#dceaf2'],
  cloud: ['#c4d4e4', '#dce6f0', '#eef4f8', '#ffffff'],
  rock: ['#9aaec4', '#8496b0', '#6e809c'], // lit, face, shade
  snow: ['#c8d8e8', '#e4eef6', '#ffffff'],
  water: ['#5a8cbc', '#5284b4', '#4a7cac', '#6a9cc8'],
  ground: ['#e8f0f6', '#dfe9f2', '#d4e2ee', '#c8daea'],
  spruce: ['#1f4a3a', '#2a5e48', '#3a7458', '#cfe0ec', '#ffffff'],
  light: { body: ['#c8d0dc', '#e8eef4', '#ffffff'], red: ['#a83a3c', '#c84e4a'], dark: '#3a3a4a', lamp: '#ffe88a', skerry: ['#5a6a7a', '#7a8a9a'] },
  heather: [['#7a3a7a', '#b070b0', '#e0b0e0'], ['#a83a3c', '#e06a5a', '#ffc0b0']],
};
/** Snowy peaks along the horizon: [x, height, half-width] each, lit on the left, snow on top. */
function peaks(px, W, list, bottom, R, S, seed) {
  const top = (x) => Math.min(bottom, ...list.map(([cx, h, w]) => Math.round(bottom - h * Math.max(0, 1 - Math.abs(x + 0.5 - cx) / w) - (cell(x, 0, seed) - 0.5) * 2)));
  for (let x = 0; x < W; x += 1) {
    const t = top(x); const pk = list.reduce((a, b) => (Math.abs(x - b[0]) / b[2] < Math.abs(x - a[0]) / a[2] ? b : a));
    const lit = x < pk[0]; const snowTo = t + Math.max(2, Math.round(pk[1] * 0.28 + wave(x, 1.5, 5, 1, seed)));
    for (let y = t; y < bottom; y += 1) px(x, y, y < snowTo ? (lit ? S[2] : S[1]) : y - snowTo < 2 ? S[0] : lit ? R[0] : (y - t) % 9 < 5 ? R[1] : R[2]);
  }
}
/** The lighthouse far off on its skerry: a white tower with two red bands, its gallery and lamp, a red dome. */
function farLighthouse(px, cx, base, s, P) {
  const r = (v) => Math.round(v * s); const L = P.light;
  for (let y = base - r(5); y < base + 1; y += 1) for (let x = cx - r(14); x < cx + r(14); x += 1) if (inEllipse(x, y, cx, base + 1, r(13), r(6))) px(x, y, (x - cx) + (base - y) * 2 > r(6) ? L.skerry[1] : L.skerry[0]);
  px(cx - r(10), base - r(4), P.snow[1], r(8), Math.max(1, r(1))); // snow on the rock
  const h = r(30); const y0 = base - r(4) - h;
  for (let y = y0; y < base - r(4); y += 1) {
    const t = (y - y0) / h; const hw = r(3) + Math.round(t * r(2.2));
    const band = (t > 0.22 && t < 0.38) || (t > 0.6 && t < 0.76);
    for (let x = cx - hw; x <= cx + hw; x += 1) px(x, y, band ? (x < cx ? L.red[1] : L.red[0]) : x < cx - 1 ? L.body[2] : x > cx + 1 ? L.body[0] : L.body[1]);
  }
  px(cx - r(4), y0 - 1, L.dark, r(8) + 1, Math.max(1, r(1))); // the gallery
  px(cx - r(2), y0 - r(4), L.lamp, r(4) + 1, r(3)); px(cx - r(2), y0 - r(4), L.dark, 1, r(3)); px(cx + r(2), y0 - r(4), L.dark, 1, r(3));
  for (let y = 0; y < r(3); y += 1) px(cx - r(3) + y, y0 - r(4) - 1 - y, L.red[0], Math.max(1, r(6) + 1 - 2 * y), 1);
}
/** A snowy spruce: tiers of dark needles, snow along each tier's top. */
function spruce(px, x, base, h, C) {
  px(x - 1, base - 3, '#5a3a2a', 2, 3);
  const tiers = Math.max(3, Math.round(h / 6));
  for (let i = 0; i < tiers; i += 1) {
    const ty = base - 3 - Math.round((i + 1) * (h - 3) / tiers); const hw = Math.round((tiers - i) * h / tiers / 2.6) + 1;
    for (let k = 0; k < Math.round(h / tiers) + 2; k += 1) {
      const w = Math.max(1, Math.round(hw * (k + 1) / (Math.round(h / tiers) + 2)));
      px(x - w, ty + k, C[1], w, 1); px(x, ty + k, C[0], w, 1); if (k === 0 || w < 2) px(x - w, ty + k, C[2], 1, 1);
    }
    px(x - hw, ty + Math.round(h / tiers) + 1, C[3], hw, 1); px(x - Math.round(hw / 2), ty + Math.round(h / tiers), C[4], Math.round(hw / 2) + 1, 1);
  }
  px(x - 1, base - h - 1, C[4], 2, 2);
}
const fjordMap = {
  skyC: FJORD.sky, seed: 160, ground: FJORD.ground, patch: '#a4bcdc', // snow in a cloud's blue shadow
  edge: (x, o) => o.shore + wave(x, 1.2, 11, 3, 161),
  sky(T, px, W, hz, o) {
    for (const [cx, cy, w, h, s] of o.clouds || []) T('cloud', (p) => cloud(p, cx, cy, w, h, FJORD.cloud, s));
    for (const [x, y] of o.birds || []) T('bird', (p) => bird(p, x, y, '#6a7a8a'));
  },
  // the fjord's walls rising on either side, the water between them, the lighthouse on its skerry
  far(T, px, W, hz, o) {
    const haze = (o.skyC || FJORD.sky)[4]; const t = o.haze ?? 0.4;
    peaks(px, W, o.peaks || [], hz, fade(FJORD.rock, haze, t), fade(FJORD.snow, haze, t * 0.5), 163);
    const Wt = o.waterC || FJORD.water; const shore = (x) => o.shore + wave(x, 1.2, 11, 3, 161);
    for (let x = 0; x < W; x += 1) for (let y = hz; y < shore(x) + 1; y += 1) px(x, y, y === hz ? mix(Wt[3], haze, 0.3) : (y - hz) % 4 === 1 && cell(x, y, 165) > 0.7 ? Wt[3] : y - hz < 3 ? Wt[0] : Wt[1]);
    if (o.lm) {
      const L = fade({ body: FJORD.light.body, red: FJORD.light.red, skerry: FJORD.light.skerry }, Wt[0], t + 0.1);
      T('landmark', (p) => farLighthouse(p, o.lm[0], o.lm[1], o.lm[2], { light: { ...FJORD.light, ...L, dark: mix(FJORD.light.dark, Wt[0], t), lamp: mix(FJORD.light.lamp, Wt[0], t * 0.5) }, snow: FJORD.snow }));
    }
    for (let x = 0; x < W; x += 1) if (cell(x, 1, 167) > 0.45) px(x, shore(x) - 1, FJORD.snow[1], 1, 1);
  },
  items: {
    spruce: (p, x, base, h) => spruce(p, x, base, h, FJORD.spruce),
    rock: (p, x, y, w) => { rock(p, x, y, w, ['#5a6a7a', '#7a8a9a', '#9aaaba', '#c4d0dc'], 59); p(x + 2, y - Math.round(w * 0.55), '#ffffff', w - 4, 2); },
    bloom: (p, x, y, k) => flower(p, x, y, FJORD.heather[k], false),
  },
  names: { bloom: 'flower' },
  small(T, x, y, near, j) {
    if (j < 0.02 * near + 0.006) T('tuft', (p) => tuft(p, x, y, '#8aa080', '#6e8a64'));
    else if (j > 1 - 0.02 * near * near) T('flower', (p) => flower(p, x, y, FJORD.heather[Math.floor(h2(x, y, 168) * 2)], true));
    else if (j > 0.5 && j < 0.5 + 0.03 * near) T('pebble', (p) => p(x, y, '#c4d4e2', 2, 1));
  },
};
const fjord = {
  hub: (px, W, H, o = {}) => land(px, W, H, {
    ...o, hz: 60, shore: 68, lm: [174, 63, 0.95], peaks: [[14, 30, 34], [50, 22, 26], [92, 12, 22], [214, 26, 30], [244, 34, 26]],
    clouds: [[58, 10, 34, 7, 1], [176, 6, 26, 5, 2]], birds: [[140, 30], [146, 27]],
    patch: [120, 124, 40, 11], ok: hubOk,
    items: [['spruce', 6, 146, 40], ['spruce', 14, 150, 28], ['spruce', 232, 148, 36], ['rock', 84, 148, 12], ['rock', 150, 150, 10], ['bloom', 96, 142, 0], ['bloom', 160, 140, 1]],
  }, fjordMap),
  // the puzzle picture: a summer day on the fjord's green shore (the white goat and the pale otter
  // stand out on it), the lighthouse small in the top right corner, a spruce at the left edge
  puzzle: (px, W, H, o = {}) => land(px, W, H, {
    ...o, hz: 36, shore: 42, lm: [115, 38, 0.3], peaks: [[0, 12, 18], [40, 6, 20], [80, 5, 18], [124, 14, 16]], haze: 0.3, bands: [3, 12, 26],
    skyC: ['#4e88c4', '#5a92ca', '#669cd0', '#72a6d4', '#7eaed6', '#8ab6da'], groundC: ['#8aa47a', '#7e9a6c', '#728e62', '#68845a'],
    clouds: [[30, 3, 22, 5, 5], [74, 8, 16, 3, 6]],
    items: [['spruce', 2, 79, 18], ['bloom', 24, 77, 0], ['bloom', 64, 78, 1], ['bloom', 100, 77, 0], ['rock', 110, 80, 9]],
    ok: clearOf([o.keep || [11, -13, 110, 75]], 0),
  }, fjordMap),
  view: (px, W, H) => land(px, W, H, {
    hz: 30, shore: 38, lm: [40, 33, 0.5], peaks: [[6, 18, 18], [60, 20, 18]], haze: 0.3, bands: [3, 10, 20],
    clouds: [[20, 6, 16, 4, 7]], items: [['spruce', 6, 50, 22]], ok: () => false,
  }, fjordMap),
  strip: 40,
  icon: { sky: ['#9cc2e4', '#c6dcee'], ground: ['#dfe9f2', '#c8daea'] },
};

// ---------- the Castle ----------

export const CASTLE = {
  stone: ['#8a8a9c', '#a4a4b4', '#bebeca', '#d8d8e2'], // shade..light
  slate: ['#4a5078', '#5a6290', '#7078a8'],
  flag: ['#d8403a', '#f0b030', '#3a6ab8'],
  dragon: ['#3a8a4a', '#5ab05a', '#8ad07a', '#f0a030'],
  path: ['#a8a494', '#c4c0ae', '#dcd8c6'],
  oak: { leaf: ['#2f6a4f', '#3f8a4c', '#54a752', '#6cb85a'], bark: ['#5a3a2a', '#7a5238', '#9a6a48'] },
};
/**
 * The castle far off: a gatehouse between two round towers, crenellated, its portcullis down, slate
 * cones with pennants on the towers, and the baby dragon curled on the wall between them.
 */
function farCastle(px, cx, base, s, P) {
  const r = (v) => Math.round(v * s); const St = P.stone;
  const wall = (x0, x1, top) => {
    for (let y = top; y < base; y += 1) for (let x = x0; x < x1; x += 1) {
      const row = Math.floor((y - top) / Math.max(2, r(4))); const joint = (y - top) % Math.max(2, r(4)) === 0 && y > top + 1 && s > 0.5;
      px(x, y, joint ? St[0] : x < x0 + Math.max(1, r(2)) ? St[3] : x >= x1 - Math.max(1, r(2)) ? St[0] : row % 2 ? St[1] : St[2]);
    }
    for (let x = x0; x < x1; x += Math.max(2, r(4))) px(x, top - Math.max(1, r(2)), St[2], Math.max(1, r(2)), Math.max(1, r(2)));
  };
  const tower = (tx, h) => {
    const hw = r(5);
    wall(tx - hw, tx + hw, base - r(h));
    for (let i = 0; i < r(9); i += 1) { const w = Math.max(1, Math.round((hw + 1) * (1 - i / r(9)))); px(tx - w, base - r(h) - i - 1, i < r(9) * 0.3 ? P.slate[1] : P.slate[2], w, 1); px(tx, base - r(h) - i - 1, P.slate[0], w, 1); }
    const ft = base - r(h) - r(9); px(tx, ft - r(4), St[0], 1, r(4)); px(tx + 1, ft - r(4), P.flag[0], Math.max(2, r(3)), Math.max(1, r(2)));
    px(tx - 1, base - r(h) + r(5), P.dark, Math.max(1, r(2)), Math.max(2, r(3)));
  };
  wall(cx - r(10), cx + r(10), base - r(20));
  // the gate: a round-topped arch, the portcullis down
  for (let y = base - r(11); y < base; y += 1) for (let x = cx - r(4); x < cx + r(4); x += 1) {
    if (y < base - r(7) && Math.hypot(x + 0.5 - cx, y + 0.5 - (base - r(7))) > r(4)) continue;
    px(x, y, (x - cx + 40) % Math.max(2, r(3)) === 0 || (base - y) % Math.max(2, r(3)) === 0 ? P.grid : P.dark);
  }
  tower(cx - r(13), 31); tower(cx + r(13), 28);
  // the baby dragon, curled on the wall, its little wings up
  const D = P.dragon; const dy = base - r(21);
  px(cx - r(4), dy - r(3), D[1], r(8), r(3)); px(cx - r(4), dy - r(3), D[2], r(4), 1); px(cx + r(3), dy - r(5), D[1], r(3), r(3)); px(cx + r(4), dy - r(4), P.dark, 1, 1);
  px(cx - r(2), dy - r(6), D[0], r(3), r(3)); px(cx - r(1), dy - r(7), D[2], Math.max(1, r(2)), 1); px(cx - r(6), dy - r(2), D[1], r(2), 1);
}
const castleMap = {
  skyC: MEADOW.sky, seed: 186, ground: MEADOW.grass, path: CASTLE.path,
  sky(T, px, W, hz, o) {
    for (const [cx, cy, w, h, s] of o.clouds || []) T('cloud', (p) => cloud(p, cx, cy, w, h, MEADOW.cloud, s));
    for (const [x, y] of o.birds || []) T('bird', (p) => bird(p, x, y, '#5a7a9a'));
  },
  far(T, px, W, hz, o) {
    const haze = (o.skyC || MEADOW.sky)[4]; const t = o.haze ?? 0.46;
    const H = fade(MEADOW, haze, t);
    const top0 = hz - (o.hills ?? 5);
    for (let x = 0; x < W; x += 1) {
      const tp = o.lm ? rise(x, top0 - Math.round(Math.sin(x / 23) * 2), o.lm, 30) : top0 - Math.round(Math.sin(x / 23) * 2);
      for (let y = tp; y < hz + 1; y += 1) px(x, y, y - tp < 2 ? H.hill[2] : y - tp < 5 ? H.hill[1] : H.hill[0]);
    }
    if (o.lm) {
      const P = { stone: fade(CASTLE.stone, haze, t), slate: fade(CASTLE.slate, haze, t), flag: fade(CASTLE.flag, haze, t * 0.6), dragon: fade(CASTLE.dragon, haze, t * 0.7), dark: mix('#3a3448', haze, t), grid: mix('#6a6478', haze, t) };
      T('landmark', (p) => farCastle(p, o.lm[0], o.lm[1] + 1, o.lm[2], P));
    }
    treeRow(px, -6, W + 8, hz + 1, fade(MEADOW.far, haze, 0.15), 185, o.trees ?? 0.5);
  },
  items: {
    oak: (p, x, base, sz) => { const B = CASTLE.oak.bark; p(x - 1, base - Math.round(sz * 1.2), B[1], 3, Math.round(sz * 1.2)); p(x - 1, base - Math.round(sz * 1.2), B[2], 1, Math.round(sz * 1.2)); crown(p, [[x - sz * 0.6, base - sz * 1.6, sz * 0.7], [x + sz * 0.5, base - sz * 1.7, sz * 0.75], [x, base - sz * 2.2, sz * 0.8]], CASTLE.oak.leaf, x); },
    bush: (p, x, base, sz) => crown(p, [[x, base - sz * 0.6, sz * 0.7], [x + sz * 0.8, base - sz * 0.5, sz * 0.6]], CASTLE.oak.leaf, x + 3),
    bloom: (p, x, y, k) => flower(p, x, y, MEADOW.flowers[k], false),
    rock: (p, x, y, w) => rock(p, x, y, w, CASTLE.stone, 61),
  },
  names: { bloom: 'flower', oak: 'tree' },
  small(T, x, y, near, j) {
    if (j < 0.045 * near + 0.01) T('tuft', (p) => tuft(p, x, y, near > 0.5 ? MEADOW.grass[4] : MEADOW.grass[3], MEADOW.grass[3]));
    else if (j > 1 - 0.05 * near * near) T('flower', (p) => flower(p, x, y, MEADOW.flowers[Math.floor(h2(x, y, 181) * 4)], near < 0.35));
  },
};
const castle = {
  hub: (px, W, H, o = {}) => land(px, W, H, {
    ...o, hz: 68, hills: 6, lm: [176, 60, 1.05],
    clouds: [[40, 30, 34, 7, 1], [150, 8, 30, 6, 2], [70, 8, 18, 4, 3]], birds: [[60, 46], [66, 43]],
    path: [152, 178, 7, 1.5], ok: hubOk,
    items: [['oak', 6, 150, 14], ['oak', 232, 148, 12], ['bush', 84, 150, 5], ['bush', 148, 150, 4], ['rock', 194, 150, 8], ['bloom', 92, 142, 0], ['bloom', 160, 141, 3], ['bloom', 44, 145, 1]],
  }, castleMap),
  // the puzzle picture: the castle small in the top right corner, an oak at the left edge, under a
  // deeper blue sky (the white swan stands out)
  puzzle: (px, W, H, o = {}) => land(px, W, H, {
    ...o, hz: 46, hills: 3, lm: [112, 42, 0.32], trees: 0.38, haze: 0.3, bands: [3, 14, 30],
    skyC: ['#4e90d0', '#5a9ad4', '#66a4d8', '#72acdc', '#7eb4de', '#8abce0'],
    clouds: [[30, 3, 22, 5, 5], [76, 8, 16, 3, 6]],
    items: [['oak', 4, 80, 7], ['bloom', 24, 77, 0], ['bloom', 60, 78, 1], ['bloom', 96, 77, 3], ['bush', 110, 80, 3]],
    ok: clearOf([o.keep || [16, -12, 104, 75]], 0),
  }, castleMap),
  view: (px, W, H) => land(px, W, H, {
    hz: 34, hills: 4, lm: [40, 30, 0.6], trees: 0.5, haze: 0.25, bands: [3, 10, 20],
    clouds: [[6, 8, 16, 4, 7]], items: [['oak', 6, 52, 8]], ok: () => false,
  }, castleMap),
  strip: 40,
  icon: { sky: ['#97ceef', '#c9e6f1'], ground: ['#8dd263', '#68bf55'] },
};

// ---------- Volcano island ----------

export const VOLCANO = {
  sky: ['#78b6e0', '#8ac0e2', '#a0cae2', '#b8d4e0', '#d0dedc', '#e8e4d2'],
  smoke: ['#8a8088', '#a49aa2', '#beb4ba', '#d8d0d4'],
  cone: ['#7a6068', '#64505a', '#54424c'], // lit, face, shade
  lava: ['#c8401e', '#ff7a2c', '#ffb050', '#ffe08a'],
  sand: ['#7e6a64', '#72605a', '#685650', '#5e4e48'], // black sand, far to near
  stone: ['#6a6a74', '#84848e', '#9e9ea8', '#babac2'],
  moss: ['#4a7a3a', '#6a9a4a', '#8ab85a'],
  basalt: ['#3a3640', '#4e4a54', '#625e68'],
  palm: { trunk: ['#6a4a34', '#8a6a4a', '#a8865c'], frond: ['#2a6a3a', '#3f8a4a', '#58a656', '#7cc070'] },
  green: ['#86b066', '#78a45a', '#6c9850', '#628c48'], // the highlands (the puzzle picture)
  flowers: [['#a8203a', '#e8405a', '#ffb0b8'], ['#d08a1a', '#ffd23f', '#fff4a8']],
};
/** The volcano far off (its peak `h` over the horizon at x): dark slopes lit on the left, furrowed, lava running from the glowing crater. */
function volcanoCone(px, cx, hz, h, w, P) {
  for (let x = Math.floor(cx - w); x < cx + w; x += 1) {
    const u = (x + 0.5 - cx) / w; const top = Math.round(hz - h * Math.min(0.86, 1 - Math.abs(u)) / 0.86 - (cell(x, 0, 191) - 0.5) * 2);
    const furrow = Math.abs(u) > 0.2 && (x >> 1) % 4 === 0;
    for (let y = top; y < hz + 1; y += 1) {
      const lava = Math.abs(x - cx - Math.round(Math.sin((y - top) / 4) * 1.5) - (u < 0 ? -3 : 3)) < 1 && y - top < h * 0.55 && Math.abs(u) < 0.3;
      const lit = u < -0.1 - (y - top) * 0.004 ? 0 : u > 0.3 ? 2 : 1;
      px(x, y, y - top < 2 && Math.abs(u) < 0.15 ? P.lava[2] : lava ? P.lava[1] : furrow && y - top > 3 ? P.cone[Math.min(2, lit + 1)] : P.cone[lit]);
    }
  }
}
/** Smoke rising from the crater: puffs growing as they drift (n of them). */
function plume(px, x, y, n, C, drift = 3) {
  for (let i = n - 1; i >= 0; i -= 1) {
    const cx = x + i * drift; const cy = y - i * 6; const r = 2.5 + i * 1.3;
    for (let yy = Math.floor(cy - r); yy <= cy + r; yy += 1) for (let xx = Math.floor(cx - r); xx <= cx + r; xx += 1) {
      const d = Math.hypot(xx + 0.5 - cx, yy + 0.5 - cy); if (d > r) continue;
      px(xx, yy, (xx - cx) + (yy - cy) < -r * 0.5 ? C[3] : (xx - cx) + (yy - cy) > r * 0.6 ? C[1] : C[2]);
    }
  }
}
/** The stone face far off, on its platform of basalt: a long head with a mossy cap, ears, a big nose, eyes closed. */
function farFace(px, cx, base, s, P) {
  const r = (v) => Math.round(v * s); const S = P.stone;
  for (let y = base - r(5); y < base; y += 1) for (let x = cx - r(14); x < cx + r(14); x += 1) px(x, y, (x - cx + 40) % Math.max(3, r(7)) === 0 || y === base - r(5) ? P.basalt[2] : (base - y) % Math.max(2, r(3)) === 0 ? P.basalt[0] : P.basalt[1]);
  const y0 = base - r(5) - r(30);
  for (let y = y0; y < base - r(5); y += 1) {
    const t = (y - y0) / r(30); const hw = r(7) + Math.round(t * r(1.5));
    for (let x = cx - hw; x <= cx + hw; x += 1) px(x, y, x < cx - hw + Math.max(1, r(2)) ? S[3] : x > cx + hw - Math.max(1, r(3)) ? S[0] : t > 0.85 ? S[1] : S[2]);
  }
  px(cx - r(10), y0 + r(10), S[1], r(3), r(9)); px(cx + r(8), y0 + r(10), S[0], r(3), r(9)); // ears
  px(cx - r(8), y0 - r(2), P.moss[1], r(16) + 1, r(4)); px(cx - r(7), y0 - r(3), P.moss[2], r(10), Math.max(1, r(2))); // the mossy cap
  px(cx - r(5), y0 + r(9), S[0], r(4), Math.max(1, r(1))); px(cx + r(2), y0 + r(9), S[0], r(4), Math.max(1, r(1))); // eyes, closed
  px(cx - r(1), y0 + r(10), S[1], r(3), r(9)); px(cx + r(1), y0 + r(12), S[0], Math.max(1, r(2)), r(7)); // the nose
  px(cx - r(4), y0 + r(23), S[0], r(8), Math.max(1, r(1))); // a calm mouth
}
const volcanoMap = {
  skyC: VOLCANO.sky, seed: 200, ground: [VOLCANO.sand[1], ...VOLCANO.green], beach: true,
  sky(T, px, W, hz, o) {
    for (const [cx, cy, w, h, s] of o.clouds || []) T('cloud', (p) => cloud(p, cx, cy, w, h, MEADOW.cloud, s));
    if (o.smoke) T('cloud', (p) => plume(p, ...o.smoke, VOLCANO.smoke));
    for (const [x, y] of o.birds || []) T('bird', (p) => bird(p, x, y, '#5a6a8a'));
  },
  far(T, px, W, hz, o) {
    const haze = (o.skyC || VOLCANO.sky)[4]; const t = o.haze ?? 0.35;
    const P = { cone: fade(VOLCANO.cone, haze, t), lava: fade(VOLCANO.lava, haze, t * 0.4) };
    if (o.cone) volcanoCone(px, o.cone[0], hz, o.cone[1], o.cone[2], P);
    // the sea along the horizon, and the far shore
    px(0, hz - 2, mix('#5a9ac8', haze, 0.3), W, 1); px(0, hz - 1, '#4a8ac0', W, 2);
    if (o.lm) T('landmark', (p) => farFace(p, o.lm[0], o.lm[1], o.lm[2], { stone: fade(VOLCANO.stone, haze, t), moss: fade(VOLCANO.moss, haze, t), basalt: fade(VOLCANO.basalt, haze, t) }));
  },
  items: {
    palm: (p, x, base, h, lean, len) => palm(p, x, base, h, lean, VOLCANO.palm, len),
    rock: (p, x, y, w) => { rock(p, x, y, w, ['#2e2a30', '#3e3a40', '#524e56', '#6a666e'], 67); p(x + Math.round(w * 0.4), y - 2, VOLCANO.lava[0], 2, 1); },
    bloom: (p, x, y, k) => flower(p, x, y, VOLCANO.flowers[k], false),
    pear: (p, x, y) => { const C = ['#3a7a3a', '#58a656', '#7cc070']; p(x, y - 6, C[1], 4, 6); p(x, y - 6, C[2], 1, 5); p(x - 3, y - 9, C[1], 4, 5); p(x + 3, y - 10, C[0], 4, 5); p(x - 2, y - 10, '#ffd23f', 2, 1); },
  },
  names: { bloom: 'flower', pear: 'cactus' },
  small(T, x, y, near, j) {
    if (j < 0.025 * near + 0.006) T('pebble', (p) => { p(x, y, '#4a3c3a', 2, 1); p(x, y - 1, '#8a7670', 1, 1); });
    else if (j > 1 - 0.03 * near * near) T('fern', (p) => { p(x, y - 2, '#4a8a3a', 1, 3); p(x + 2, y - 3, '#58a050', 1, 4); p(x + 4, y - 2, '#4a8a3a', 1, 3); p(x + 1, y, '#3a6a30', 3, 1); });
    else if (j > 0.5 && j < 0.5 + 0.018 * near) T('shell', (p) => shell(p, x, y, ['#a89088', '#c8b0a4', '#e0ccc0', '#f4e8dc']));
  },
};
const volcano = {
  hub: (px, W, H, o = {}) => land(px, W, H, {
    ...o, hz: 66, cone: [52, 34, 52], lm: [176, 63, 0.9], bands: [9, 20, 40], haze: 0.25,
    smoke: [52, 28, 4], clouds: [[150, 8, 30, 6, 3], [196, 40, 16, 4, 4]], birds: [[110, 50], [116, 47]],
    ok: hubOk,
    items: [['palm', 3, 150, 80, 8, 16], ['palm', 234, 148, 66, -5, 14], ['rock', 86, 150, 12], ['rock', 146, 150, 10], ['pear', 202, 146], ['bloom', 94, 142, 0], ['bloom', 160, 140, 1], ['bloom', 40, 145, 0]],
  }, volcanoMap),
  // the puzzle picture: the green highlands (the dark tortoise and iguana stand out on them, and so
  // does the white penguin), the stone face small in the top right corner, smoke in the sky band
  puzzle: (px, W, H, o = {}) => land(px, W, H, {
    ...o, hz: 44, cone: [-4, 10, 18], lm: [113, 41, 0.28], haze: 0.3, bands: [3, 12, 26],
    skyC: ['#6aaedc', '#78b6de', '#88bede', '#98c4de', '#a8cadc', '#b8d0da'], groundC: VOLCANO.green, smoke: [2, 30, 3, 2], clouds: [[50, 4, 22, 5, 6], [86, 9, 14, 3, 7]],
    items: [['palm', 2, 80, 40, 2, 7], ['bloom', 26, 77, 0], ['bloom', 64, 78, 1], ['bloom', 98, 77, 0]],
    ok: clearOf([o.keep || [14, 15, 107, 75]], 0),
  }, volcanoMap),
  view: (px, W, H) => land(px, W, H, {
    hz: 32, cone: [20, 20, 24], lm: [50, 32, 0.45], haze: 0.25, bands: [3, 10, 20],
    smoke: [20, 10, 2, 2], items: [['palm', 60, 52, 30, -4, 9]], ok: () => false,
  }, volcanoMap),
  strip: 40,
  icon: { sky: ['#a0cae2', '#d0dedc'], ground: ['#72605a', '#5e4e48'] },
};

// ---------- the Rainforest ----------

export const RAINFOREST = {
  sky: ['#8cc4b4', '#9accb8', '#a8d4bc', '#b8dcc2', '#c8e4ca', '#dceed6'],
  mist: ['#c8e0cc', '#dcecdc', '#eef6ee', '#ffffff'],
  canopy: [['#4a8a6a', '#5a9a72', '#6aaa7a', '#7cb884'], ['#3a7a4a', '#4a8c50', '#5c9e58', '#70b062'], ['#2a6438', '#36763e', '#468a46', '#5a9e50']], // far to near
  floor: ['#58985a', '#4a8a4e', '#3e7c44', '#346e3c'],
  kapok: { bark: ['#6e6458', '#8a8070', '#a49a88'], crown: ['#4a8058', '#5a9060', '#6ca06a', '#80b076'] },
  leaf: ['#1f5c2a', '#2f7d3b', '#4a9a48', '#6cb85a', '#9cd47a'],
  flowers: [['#a8203a', '#ff5a5a', '#ffd23f'], ['#d07a1a', '#ffb347', '#fff0a8'], ['#a03a8a', '#e070c8', '#ffd0f0']],
};
/** The kapok far off, standing over the canopy: buttress roots, a tall pale trunk, a wide flat crown. */
function farKapok(px, cx, base, s, P) {
  const r = (v) => v * s; const B = P.bark;
  for (let y = Math.round(base - r(44)); y < base; y += 1) {
    const t = (base - y) / r(44); const hw = r(3.2) + (t < 0.16 ? (0.16 - t) * r(70) : 0);
    for (let x = Math.floor(cx - hw); x <= cx + hw; x += 1) {
      const u = (x + 0.5 - cx) / hw;
      if (t < 0.16 && Math.abs(u) > 0.3 && Math.abs(u) < 0.55 && t < 0.1) continue; // between the buttresses
      px(x, y, u < -0.3 ? B[2] : u > 0.4 ? B[0] : B[1]);
    }
  }
  for (const [dir, len] of [[-1, 14], [1, 15]]) for (let i = 0; i < r(len); i += 1) px(Math.round(cx + dir * i), Math.round(base - r(40) - i * 0.35), B[1], 2, Math.max(1, Math.round(r(1.6))));
  const heaps = [];
  for (let i = -5; i <= 5; i += 1) heaps.push([cx + r(i * 4.2), base - r(46) + Math.abs(i) * r(0.4), r(5.5 - Math.abs(i) * 0.25)]);
  crown(px, heaps, P.crown, 77);
}
/** The forest's edge: layer on layer of round crowns, misty far off. */
function canopy(px, W, hz, layers, P, seed) {
  layers.forEach(([y, big], i) => treeRow(px, -8, W + 8, y, P[Math.min(i, P.length - 1)], seed + i, big));
}
/** A clump of long leaves fanning up from the ground (h long), drooping at their tips, lit along their tops. */
function leafClump(px, x, base, h, L, dir = 1) {
  for (const [a, k] of [[-2.5, 0.8], [-2.05, 1], [-1.6, 0.9], [-1.15, 1], [-0.7, 0.75]]) {
    const ang = dir > 0 ? a : -Math.PI - a; const len = h * k;
    for (let t = 0; t < len; t += 0.5) {
      const u = t / len; const w = u < 0.5 ? 3 : u < 0.8 ? 2 : 1;
      const X = Math.round(x + Math.cos(ang) * t); const Y = Math.round(base + Math.sin(ang) * t + u * u * len * 0.28);
      px(X, Y, L[2], w, 1); px(X, Y - 1, L[3], Math.max(1, w - 1), 1); if (w > 1) px(X, Y + 1, L[1], w, 1);
    }
  }
}
const rainMap = {
  skyC: RAINFOREST.sky, seed: 220, ground: RAINFOREST.floor,
  sky(T, px, W, hz, o) {
    for (const [cx, cy, w, h, s] of o.clouds || []) T('cloud', (p) => cloud(p, cx, cy, w, h, RAINFOREST.mist, s));
    for (const [x, y] of o.birds || []) T('bird', (p) => bird(p, x, y, '#4a6a5a'));
  },
  far(T, px, W, hz, o) {
    const haze = (o.skyC || RAINFOREST.sky)[4]; const t = o.haze ?? 0.4;
    const layers = o.layers || [[hz - 12, 1.1], [hz - 5, 0.9], [hz + 2, 0.8]];
    canopy(px, W, hz, layers.slice(0, 1), [fade(RAINFOREST.canopy[0], haze, t)], 221);
    px(0, layers[1][0] - 3, mix(RAINFOREST.canopy[1][0], haze, t * 0.5), W, hz - layers[1][0] + 4); // the shade under the nearer crowns
    if (o.lm) T('landmark', (p) => farKapok(p, o.lm[0], o.lm[1], o.lm[2], { bark: fade(RAINFOREST.kapok.bark, haze, t), crown: fade(RAINFOREST.kapok.crown, haze, t) }));
    canopy(px, W, hz, layers.slice(1), RAINFOREST.canopy.slice(1).map((c, i) => fade(c, haze, t * (0.5 - i * 0.25))), 224);
  },
  items: {
    leaf: (p, x, base, h, dir) => leafClump(p, x, base, h, RAINFOREST.leaf, dir),
    vine: (p, x, h) => kelp(p, x, 0, h, RAINFOREST.leaf, x % 6, true, 1),
    bloom: (p, x, y, k) => flower(p, x, y, RAINFOREST.flowers[k], false),
    fern: (p, x, y) => { const L = RAINFOREST.leaf; for (const [dx, d] of [[-1, -1], [1, 1], [0, 0]]) for (let i = 0; i < 7; i += 1) p(x + dx * i, y - i + Math.round(i * i * 0.08) - (d ? 0 : 2), i > 4 ? L[3] : L[2], 2, 1); },
    shroom: (p, x, y) => { p(x + 1, y - 2, '#f4ead8', 2, 3); p(x, y - 4, '#e05a3a', 4, 2); p(x + 1, y - 4, '#ffffff', 1, 1); },
  },
  names: { bloom: 'flower', leaf: 'plant', fern: 'plant' },
  small(T, x, y, near, j) {
    if (j < 0.03 * near + 0.008) T('tuft', (p) => tuft(p, x, y, RAINFOREST.leaf[3], RAINFOREST.leaf[2]));
    else if (j > 1 - 0.035 * near * near) T('flower', (p) => flower(p, x, y, RAINFOREST.flowers[Math.floor(h2(x, y, 225) * 3)], near < 0.4));
    else if (j > 0.5 && j < 0.5 + 0.015 * near) T('leaf', (p) => { p(x, y, '#b8843a', 3, 1); p(x + 1, y - 1, '#d4a050', 2, 1); });
  },
};
const rainforest = {
  hub: (px, W, H, o = {}) => land(px, W, H, {
    ...o, hz: 70, lm: [180, 64, 1], layers: [[60, 1.1], [66, 0.9], [72, 0.8]],
    clouds: [[30, 22, 40, 6, 1], [120, 44, 36, 5, 2], [196, 8, 20, 4, 3]], birds: [[70, 30], [76, 27]],
    ok: hubOk,
    items: [['vine', 36, 30], ['vine', 44, 18], ['vine', 204, 26], ['leaf', 6, 146, 30, 1], ['leaf', 234, 148, 28, -1], ['fern', 90, 148], ['fern', 152, 148], ['shroom', 80, 144], ['bloom', 94, 140, 0], ['bloom', 160, 141, 1], ['bloom', 200, 144, 2]],
  }, rainMap),
  // the puzzle picture: the kapok small in the top right corner, a big leaf at the left edge, the
  // floor deep green (the bright tree frog stands out on it)
  puzzle: (px, W, H, o = {}) => land(px, W, H, {
    ...o, hz: 44, lm: [110, 42, 0.32], layers: [[38, 0.6], [42, 0.5], [46, 0.45]], haze: 0.35, bands: [3, 12, 26],
    groundC: ['#3e7c44', '#346e3c', '#2c6234', '#26582e'],
    clouds: [[34, 3, 24, 4, 5], [70, 7, 16, 3, 6]],
    items: [['leaf', 2, 80, 16, 1], ['vine', 6, 20], ['bloom', 30, 77, 0], ['bloom', 66, 78, 1], ['bloom', 102, 77, 2], ['fern', 112, 80]],
    ok: clearOf([o.keep || [25, 11, 96, 75]], 0),
  }, rainMap),
  view: (px, W, H) => land(px, W, H, {
    hz: 32, lm: [40, 34, 0.55], layers: [[26, 0.7], [30, 0.6], [34, 0.55]], haze: 0.3, bands: [3, 10, 20],
    clouds: [[6, 8, 16, 3, 7]], items: [['vine', 8, 20], ['leaf', 60, 52, 16, -1]], ok: () => false,
  }, rainMap),
  strip: 42,
  icon: { sky: ['#a8d4bc', '#c8e4ca'], ground: ['#4a8a4e', '#346e3c'] },
};

// ---------- Rainbow land, the candy map ----------

export const CANDY = {
  sky: ['#a8d4f4', '#b6dcf6', '#c6e2f6', '#d6e8f4', '#e6eef4', '#f4f0f4'],
  cloud: ['#e4d8f0', '#f2eaf8', '#fcf8fc', '#ffffff'],
  bow: ['#ff6b6b', '#ffa94d', '#ffe066', '#69db7c', '#74c0fc', '#b197fc'],
  hills: [['#f6a8c8', '#f8bcd6', '#fcd4e4'], ['#c8a8ec', '#d6bcf2', '#e4d0f6'], ['#ffc8a0', '#ffd8b8', '#ffe6d0']], // pink, lilac, peach: shade, face, icing
  mint: ['#c8f0d0', '#b0e6c0', '#9cdcb0', '#88d2a2'],
  icing: ['#f4b8d0', '#f8cce0', '#fce0ec'],
  gold: ['#b07a10', '#e0a820', '#ffd23f', '#fff0a0'],
  pot: ['#4a3e58', '#5e5270', '#786c88'],
  gum: ['#ff6b8a', '#ffa94d', '#69db7c', '#74c0fc', '#b197fc', '#ffe066'],
};
/** The rainbow far off: an arc of the six colors from a cloud island down into the pot of gold. */
function farRainbow(px, cx, base, s, P) {
  const R = 30 * s; const band = Math.max(1, Math.round(2 * s));
  for (let y = Math.floor(base - R - 1); y < base; y += 1) for (let x = Math.floor(cx - R - 1); x <= cx + R + 1; x += 1) {
    const d = Math.hypot(x + 0.5 - cx, y + 0.5 - base); const k = Math.floor((R - d) / band);
    if (k >= 0 && k < 6) px(x, y, P.bow[k]);
  }
  // the cloud island at its left foot, the pot of gold at its right
  const r = (v) => Math.round(v * s);
  cloud(px, cx - R - r(8), base - r(6), r(18), r(6), P.cloud, 9);
  const px0 = Math.round(cx + R - r(9)); const py = base;
  for (let y = py - r(8); y < py; y += 1) { const t = (y - (py - r(8))) / r(8); const hw = r(5) + Math.round(Math.sin(t * Math.PI) * r(1.5)); px(px0 + r(4) - hw, y, P.pot[1], hw * 2, 1); px(px0 + r(4) - hw, y, P.pot[2], Math.max(1, r(2)), 1); }
  for (let i = 0; i < r(10); i += 1) px(px0 - r(1) + i, py - r(8) - Math.round(Math.sin(i / r(10) * Math.PI) * r(3)), i % 3 ? P.gold[2] : P.gold[3], 1, Math.max(1, r(3)));
  px(px0 - r(1), py - r(9), P.pot[0], r(10), Math.max(1, r(1)));
}
/** Candy hills: round hills with a lick of icing along their tops. [x, height, half-width, kind]. */
function candyHills(px, list, hz, P) {
  for (const [cx, h, w, k] of list) {
    const C = P[k];
    for (let x = Math.floor(cx - w); x < cx + w; x += 1) {
      const u = (x + 0.5 - cx) / w; const top = Math.round(hz - h * Math.sqrt(Math.max(0, 1 - u * u)));
      for (let y = top; y < hz + 1; y += 1) px(x, y, y - top < 2 + ((x >> 1) % 3 === 0 && y - top < 4 ? 2 : 0) ? C[2] : u > 0.45 ? C[0] : C[1]);
    }
  }
}
function lollipop(px, x, base, h, c) {
  px(x, base - h, '#fff8f0', 1, h); px(x + 1, base - h, '#e8d8d0', 1, h);
  const cy = base - h - 4;
  for (let y = cy - 5; y <= cy + 5; y += 1) for (let xx = x - 5; xx <= x + 6; xx += 1) {
    const d = Math.hypot(xx + 0.5 - (x + 1), y + 0.5 - cy); if (d > 5.4) continue;
    const a = Math.atan2(y + 0.5 - cy, xx + 0.5 - (x + 1)); px(xx, y, Math.floor(a * 1.6 / Math.PI * 2 + d * 0.9 + 8) % 2 ? c : '#ffffff');
  }
}
function gumdrop(px, x, y, c) {
  const l = mix(c, '#ffffff', 0.45); const d = mix(c, '#6a2a4a', 0.25);
  px(x + 1, y - 5, c, 4, 1); px(x, y - 4, c, 6, 4); px(x + 1, y - 5, l, 2, 1); px(x + 1, y - 3, l, 1, 1); px(x + 4, y - 3, d, 2, 3); px(x + 2, y - 2, '#ffffff', 1, 1);
}
function cane(px, x, base, h) {
  for (let i = 0; i < h; i += 1) px(x, base - i, ((i >> 1) % 2) ? '#ff5a7a' : '#ffffff', 2, 1);
  for (let i = 0; i < 4; i += 1) px(x + 2 + i, base - h - (i === 0 || i === 3 ? 1 : 2), (i >> 1) % 2 ? '#ff5a7a' : '#ffffff', 1, 2);
  px(x + 5, base - h, '#ff5a7a', 1, 2);
}
const rainbowMap = {
  skyC: CANDY.sky, seed: 240, ground: CANDY.mint, path: CANDY.icing,
  sky(T, px, W, hz, o) {
    for (const [cx, cy, w, h, s] of o.clouds || []) T('cloud', (p) => cloud(p, cx, cy, w, h, CANDY.cloud, s));
  },
  far(T, px, W, hz, o) {
    const haze = (o.skyC || CANDY.sky)[4]; const t = o.haze ?? 0.4;
    candyHills(px, o.hills || [], hz + 1, CANDY.hills.map((C) => fade(C, haze, t * 0.5)));
    if (o.lm) T('landmark', (p) => farRainbow(p, o.lm[0], o.lm[1] + 1, o.lm[2], { bow: fade(CANDY.bow, haze, t), cloud: CANDY.cloud, gold: fade(CANDY.gold, haze, t * 0.6), pot: fade(CANDY.pot, haze, t) }));
  },
  items: {
    lolly: (p, x, base, h, k) => lollipop(p, x, base, h, CANDY.gum[k]),
    gum: (p, x, y, k) => gumdrop(p, x, y, CANDY.gum[k]),
    cane: (p, x, base, h) => cane(p, x, base, h),
  },
  names: { lolly: 'lollipop', gum: 'gumdrop', cane: 'candy cane' },
  small(T, x, y, near, j) {
    if (j < 0.02 * near + 0.006) T('tuft', (p) => tuft(p, x, y, '#7cc890', '#94d8ac'));
    else if (j > 1 - 0.03 * near * near) T('gumdrop', (p) => gumdrop(p, x, y, CANDY.gum[Math.floor(h2(x, y, 241) * 6)]));
    else if (j > 0.5 && j < 0.5 + 0.03 * near) T('sprinkle', (p) => p(x, y, CANDY.gum[Math.floor(h2(x, y, 242) * 6)], 2, 1));
  },
};
const rainbow = {
  hub: (px, W, H, o = {}) => land(px, W, H, {
    ...o, hz: 66, lm: [178, 62, 0.9], hills: [[20, 16, 34, 0], [70, 11, 28, 2], [214, 14, 30, 1], [122, 7, 26, 1]],
    clouds: [[30, 30, 34, 7, 1], [92, 10, 22, 5, 2], [212, 38, 16, 4, 3]],
    path: [152, 174, 7, 1.5], ok: hubOk,
    items: [['lolly', 8, 146, 26, 0], ['lolly', 230, 148, 22, 4], ['cane', 216, 146, 18], ['cane', 20, 148, 14], ['gum', 86, 146, 2], ['gum', 150, 148, 4], ['gum', 194, 144, 5]],
  }, rainbowMap),
  // the puzzle picture: the rainbow small in the top right corner, a lollipop at the left edge
  puzzle: (px, W, H, o = {}) => land(px, W, H, {
    ...o, hz: 46, lm: [118, 44, 0.24], hills: [[10, 6, 20, 0], [60, 4, 24, 2], [100, 5, 18, 1]], haze: 0.3, bands: [3, 14, 30],
    clouds: [[34, 3, 22, 5, 5], [76, 8, 16, 3, 6]],
    items: [['lolly', 6, 80, 18, 0], ['gum', 26, 80, 2], ['gum', 66, 80, 5], ['gum', 98, 80, 4], ['cane', 112, 80, 10]],
    ok: clearOf([o.keep || [15, 9, 106, 75]], 0),
  }, rainbowMap),
  view: (px, W, H) => land(px, W, H, {
    hz: 34, lm: [36, 32, 0.6], hills: [[4, 8, 16, 0], [60, 6, 16, 1]], haze: 0.25, bands: [3, 10, 20],
    clouds: [[6, 6, 16, 4, 7]], items: [['lolly', 58, 52, 16, 4], ['gum', 8, 50, 0]], ok: () => false,
  }, rainbowMap),
  strip: 40,
  icon: { sky: ['#c6e2f6', '#e6eef4'], ground: ['#b4e8c4', '#94d8ac'] },
};

// ---------- Space (the moon) ----------

export const SPACE = {
  sky: ['#121830', '#161d38', '#1a2240', '#1f2848', '#252f52', '#2c385c'],
  stars: ['#ffffff', '#fff4c0', '#c8d8ff'],
  ground: ['#a4aabc', '#989eb2', '#8c92a8', '#82889e'],
  dark: ['#525870', '#4a5068', '#424860', '#3c4258'], // the puzzle picture's ground, in the dark
  crater: ['#b0b6c8', '#7e849c', '#6c7290'], // lit near rim, bowl, far rim
  hill: ['#8a90a6', '#767c94', '#646a82'],
  crystal: [['#5a3aa8', '#8a68e0', '#c4b0ff'], ['#2a7a9a', '#4ab0d0', '#a8eaff']],
  earth: ['#2a5aa8', '#3a78c8', '#5aa0e0', '#4a9a5a', '#6ab86a', '#ffffff'],
  worm: ['#c88aa0', '#e8a8bc', '#f8d0dc'],
};
/** A planet: a lit disc (C: sea dark, sea, sea light, land, land light, cloud), land in patches, a ring if asked. */
function planet(px, cx, cy, R, C, ring) {
  if (ring) for (let x = Math.floor(cx - R * 1.9); x <= cx + R * 1.9; x += 1) { const u = (x + 0.5 - cx) / (R * 1.9); const y = Math.round(cy + u * R * 0.35); if (Math.abs(u) <= 1 && Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > R - 0.5) px(x, y, ring[0], 1, 1), px(x, y + 1, ring[1], 1, 1); }
  for (let y = Math.floor(cy - R); y <= cy + R; y += 1) for (let x = Math.floor(cx - R); x <= cx + R; x += 1) {
    const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (d > R) continue;
    const lit = (cx - x) * 0.7 + (cy - y) * 0.7; const land = vnoise(x * 1.3, y * 1.3, 5, 251) > 0.58; const cl = vnoise(x, y * 2, 4, 252) > 0.8;
    px(x, y, cl ? C[5] : land ? (lit > R * 0.2 ? C[4] : C[3]) : lit > R * 0.35 ? C[2] : lit > -R * 0.3 ? C[1] : C[0]);
  }
  if (ring) for (let x = Math.floor(cx - R * 1.9); x <= cx + R * 1.9; x += 1) { const u = (x + 0.5 - cx) / (R * 1.9); const y = Math.round(cy + u * R * 0.35); if (Math.abs(u) <= 1 && y > cy - 1 && Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= R + 0.5) px(x, y + 1, ring[0], 1, 1); }
}
/** A crater (rx x ry): a bowl, its far rim in shade, its near rim lit. */
function crater(px, cx, cy, rx, ry, C) {
  for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y += 1) for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x += 1) {
    const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry); if (d > 1) continue;
    // the far wall inside the bowl in shade (a crescent under the far rim)
    const shade = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy - ry * 0.25) / ry) > 0.86 && y < cy;
    px(x, y, d > 0.86 ? (y < cy ? C[2] : C[0]) : shade ? C[2] : C[1]);
  }
}
/** A cluster of crystals (h tall): three pointed prisms, lit on the left. C: dark, mid, light. */
function crystals(px, x, base, h, C) {
  for (const [dx, k, lean] of [[0, 1, 0], [-4, 0.6, -0.3], [4, 0.7, 0.3]]) {
    const H = Math.round(h * k);
    for (let i = 0; i < H; i += 1) { const w = Math.max(1, Math.round(3 * (1 - Math.max(0, i - H + 4) / 4))); const X = Math.round(x + dx + lean * i); px(X, base - i, C[1], w, 1); px(X, base - i, C[2], 1, 1); if (w > 2) px(X + w - 1, base - i, C[0], 1, 1); }
  }
}
/** The moon worm's hill far off: a round grey hill, the dark mouth of its cave, the worm's sleepy head out of it, crystals on the hill. */
function farCave(px, cx, base, s, P) {
  const r = (v) => Math.round(v * s); const Hl = P.hill;
  for (let y = base - r(22); y < base; y += 1) for (let x = cx - r(24); x < cx + r(24); x += 1) {
    const u = (x + 0.5 - cx) / r(24); const v = (base - y - 0.5) / r(22); if (u * u + v * v > 1) continue;
    px(x, y, u < -0.3 && v > 0.2 ? Hl[0] : u > 0.45 ? Hl[2] : Hl[1]);
  }
  for (let y = base - r(11); y < base; y += 1) for (let x = cx - r(7); x < cx + r(7); x += 1) if (Math.hypot((x + 0.5 - cx) / r(7), (y + 0.5 - base) / r(11)) <= 1) px(x, y, P.mouth);
  // the worm: three round segments out of the cave, its head resting, eyes closed
  const W = P.worm;
  for (const [dx, dy, rr] of [[-3, 2, 3], [0, 4, 3.4], [4, 5, 3.6]]) for (let y = Math.floor(base - r(dy) - r(rr)); y <= base - r(dy) + r(rr); y += 1) for (let x = Math.floor(cx + r(dx) - r(rr)); x <= cx + r(dx) + r(rr); x += 1) if (Math.hypot(x + 0.5 - cx - r(dx), y + 0.5 - base + r(dy)) <= r(rr)) px(x, y, (x - cx - r(dx)) + (y - base + r(dy)) < -r(1) ? W[2] : W[1]);
  if (s >= 0.6) { px(cx + r(3), base - r(6), P.mouth, Math.max(1, r(1.5)), 1); px(cx + r(6), base - r(6), P.mouth, Math.max(1, r(1.5)), 1); }
  crystals(px, cx - r(14), base - r(12), r(9), P.crystal[0]); crystals(px, cx + r(13), base - r(10), r(7), P.crystal[1]); crystals(px, cx - r(2), base - r(20), r(6), P.crystal[1]);
}
const spaceMap = {
  skyC: SPACE.sky, seed: 260, ground: SPACE.ground, amp: 1.4, patch: '#70768c', // a wide crater's shallow floor
  sky(T, px, W, hz, o) {
    T('star', (p) => stars(p, W, 2, hz - 2, o.stars || 70, SPACE.stars, 261, o.starOk || (() => true)));
    if (o.earth) T('sky', (p) => planet(p, ...o.earth, SPACE.earth));
  },
  far(T, px, W, hz, o) {
    const haze = (o.skyC || SPACE.sky)[5]; const t = o.haze ?? 0.35;
    ridge(px, W, (x) => (o.lm ? rise(x, hz - 3 - Math.round(Math.max(0, Math.sin(x / 17)) * 3), o.lm, 26) : hz - 3 - Math.round(Math.max(0, Math.sin(x / 17)) * 3)), hz + 1, fade(SPACE.hill, haze, t + 0.15));
    if (o.lm) T('landmark', (p) => farCave(p, o.lm[0], o.lm[1] + 1, o.lm[2], { hill: fade(SPACE.hill, haze, t), mouth: mix('#1a1e30', haze, t * 0.5), worm: fade(SPACE.worm, haze, t * 0.6), crystal: SPACE.crystal.map((c) => fade(c, haze, t * 0.6)) }));
  },
  near(T, px, W, H, hz, o) { for (const [x, y, rx, ry] of o.craters || []) T('crater', (p) => crater(p, x, y, rx, ry, (o.groundC || SPACE.ground) === SPACE.dark ? ['#363c52', '#3a4058', '#30364a'] : SPACE.crater)); },
  items: {
    crystals: (p, x, base, h, k) => crystals(p, x, base, h, SPACE.crystal[k]),
    rock: (p, x, y, w) => rock(p, x, y, w, ['#5a6078', '#767c94', '#9298ae', '#b4bacc'], 71),
  },
  names: { crystals: 'crystal' },
  small(T, x, y, near, j) {
    if (j < 0.02 * near + 0.006) T('pebble', (p) => { p(x, y, '#6a7088', 2, 1); p(x, y - 1, '#c0c6d6', 1, 1); });
    else if (j > 1 - 0.02 * near * near) T('crystal', (p) => { p(x, y - 2, SPACE.crystal[1][1], 1, 3); p(x + 1, y - 1, SPACE.crystal[1][2], 1, 2); });
  },
};
const space = {
  hub: (px, W, H, o = {}) => land(px, W, H, {
    ...o, hz: 64, lm: [176, 61, 1], earth: [62, 24, 9], starOk: clearOf(HUB_KEEP, 2),
    patch: [120, 124, 40, 11], ok: hubOk,
    craters: [[40, 140, 10, 3], [196, 144, 12, 3], [84, 74, 7, 2], [156, 70, 6, 1.5]],
    items: [['crystals', 8, 146, 14, 0], ['crystals', 230, 148, 12, 1], ['rock', 86, 150, 12], ['rock', 150, 150, 9], ['crystals', 210, 140, 7, 0]],
  }, spaceMap),
  // the puzzle picture: in the dark (the white bunny and fox and the grey owl stand out), the
  // worm's hill small in the top right corner, Earth in the top left
  puzzle: (px, W, H, o = {}) => land(px, W, H, {
    ...o, hz: 46, lm: [116, 43, 0.26], earth: [6, 6, 5], stars: 30, haze: 0.3, bands: [3, 14, 30], groundC: SPACE.dark,
    craters: [[30, 78, 8, 2], [90, 78, 7, 2]],
    items: [['crystals', 5, 80, 7, 0], ['rock', 104, 80, 8]],
    ok: clearOf([o.keep || [13, 9, 107, 75]], 0),
  }, spaceMap),
  view: (px, W, H) => land(px, W, H, {
    hz: 30, lm: [30, 28, 0.55], earth: [8, 8, 5], stars: 16, haze: 0.25, bands: [3, 8, 16],
    items: [['crystals', 6, 46, 8, 1]], ok: () => false,
  }, spaceMap),
  strip: 40,
  icon: { sky: ['#1a2240', '#2c385c'], ground: ['#989eb2', '#82889e'] },
};

// ---------- the Galaxy ----------

export const GALAXY = {
  sky: ['#1c1038', '#231446', '#2a1954', '#331e62', '#3c2470', '#472b7e'],
  stars: ['#ffffff', '#fff0b0', '#c8e8ff', '#ffd0f0'],
  nebula: ['#6a3a8e', '#8a4a9e', '#4a5aa8'], // magenta, rose, blue: the soft clouds of the night
  ground: ['#a493d8', '#9886cc', '#8c7ac0', '#806eb4'], // the lilac crystal plain
  teal: ['#3a8a94', '#327e8a', '#2a7280', '#246876'], // the puzzle picture's teal ground
  hill: ['#7a6ab8', '#6a5aa8', '#5c4c98'],
  crystal: [['#5a3aa8', '#8a68e0', '#c4b0ff'], ['#1f7a80', '#3ab0b0', '#9af0e8'], ['#a03a7a', '#d868a8', '#ffc0e0']],
  whale: ['#3a3a8a', '#5a64b8', '#8a9ad8', '#c4d0f4'], // deep edge, back, belly, light
  pool: ['#3a7ab0', '#5aa8d4', '#a8e4f4'],
  planet: ['#9a4a6a', '#c06a88', '#e8a0b4', '#d08a5a', '#f0b884', '#ffe8d8'],
  ring: ['#f0d890', '#b89a58'],
};
/** The nebula: soft clouds of color over the night, in steps (no gradient), thinning out near the boxes in `keep` (the jar's glass). */
function nebula(px, W, top, bottom, sky, N, seed, keep = []) {
  const tints = new Map(); // sky color -> [nebula color][faint, strong]
  const n1 = noiser(34, seed); const n2 = noiser(9, seed + 1); const n3 = noiser(70, seed + 2);
  for (let y = top; y < bottom; y += 1) {
    const s = sky(y); if (!tints.has(s)) tints.set(s, N.map((c) => [mix(s, c, 0.28), mix(s, c, 0.5)]));
    const T = tints.get(s);
    for (let x = 0; x < W; x += 1) {
      const n0 = n1(x * 0.7, y * 1.5);
      if (n0 < 0.55) continue; // the rest adds at most 0.06: no nebula here
      let d = 99; for (let i = 0; i < keep.length; i += 1) { const B = keep[i]; d = Math.min(d, Math.hypot(Math.max(0, B[0] - x - 0.5, x + 0.5 - B[2]), Math.max(0, B[1] - y - 0.5, y + 0.5 - B[3]))); }
      const n = n0 + (n2(x, y) - 0.5) * 0.12 - Math.max(0, 12 - d) / 12 * 0.5;
      if (n < 0.62) continue;
      px(x, y, T[Math.floor(n3(x, y) * N.length)][n > 0.74 ? 1 : 0]);
    }
  }
}
/** The star whale far off, asleep in the air over a pool of starlight: stars along its back, a spout of stars. */
function farWhale(px, cx, base, s, P) {
  const r = (v) => Math.round(v * s); const Wh = P.whale;
  for (let y = base - r(4); y <= base; y += 1) for (let x = cx - r(20); x <= cx + r(20); x += 1) {
    const d = Math.hypot((x + 0.5 - cx) / r(20), (y + 0.5 - base + r(1.5)) / Math.max(1, r(3)));
    if (d <= 1) px(x, y, d > 0.8 ? P.pool[0] : Math.abs(y + 0.5 - base + r(1.5)) < 0.8 && d < 0.6 ? P.pool[2] : P.pool[1]);
  }
  const by = base - r(13);
  for (let y = by - r(7); y <= by + r(6); y += 1) for (let x = cx - r(16); x <= cx + r(14); x += 1) {
    const u = (x + 0.5 - cx) / (x < cx ? r(16) : r(14)); const v = (y + 0.5 - by) / (y < by ? r(7) : r(6));
    if (u * u + v * v > 1) continue;
    px(x, y, v > 0.35 ? Wh[2] : u < -0.3 && v < -0.2 ? Wh[3] : Wh[1]);
  }
  // the tail: a narrowing stem up to the right, the fluke on it
  for (let i = 0; i < r(9); i += 1) { const x = cx + r(13) + i; const y = by - Math.round(i * 0.7); px(x, y - Math.max(1, r(2.5 - i * 0.2)), Wh[1], 1, Math.max(1, r(4 - i * 0.3))); }
  const fx = cx + r(21); const fy = by - r(7);
  px(fx - r(2), fy - r(2), Wh[1], Math.max(1, r(3)), Math.max(1, r(2))); px(fx, fy - r(3), Wh[1], Math.max(1, r(3)), Math.max(1, r(2))); px(fx - r(1), fy, Wh[0], Math.max(1, r(2)), 1);
  px(cx - r(4), by + r(4), Wh[0], Math.max(1, r(6)), Math.max(1, r(2))); // the flipper
  if (s >= 0.6) { px(cx - r(10), by - r(1), Wh[0], r(3), 1); px(cx - r(13), by + r(2), Wh[0], r(5), 1); }
  for (const [dx, dy] of [[-8, -6], [-2, -7], [4, -6], [9, -4]]) px(cx + r(dx), by + r(dy), P.star, Math.max(1, r(1.5)), 1);
  for (const [dx, dy] of [[-9, -10], [-12, -12], [-6, -12], [-9, -14]]) px(cx + r(dx), by + r(dy), P.star, 1, 1);
}
const galaxyMap = {
  skyC: GALAXY.sky, seed: 280, ground: GALAXY.ground, amp: 1.8,
  sky(T, px, W, hz, o) {
    const C = o.skyC || GALAXY.sky; const band = (y) => C[Math.min(C.length - 1, Math.floor((y / (hz + 2)) * C.length))];
    nebula(px, W, 0, hz - 2, band, GALAXY.nebula, o.nebSeed || 281, o.nebKeep);
    T('star', (p) => stars(p, W, 2, hz - 2, o.stars || 70, GALAXY.stars, 282, o.starOk || (() => true)));
    if (o.planet) T('sky', (p) => planet(p, ...o.planet, GALAXY.planet, GALAXY.ring));
  },
  far(T, px, W, hz, o) {
    const haze = (o.skyC || GALAXY.sky)[5]; const t = o.haze ?? 0.35;
    ridge(px, W, (x) => hz - 2 - Math.round(Math.max(0, Math.sin(x / 13 + 1)) * 3), hz + 1, fade(GALAXY.hill, haze, t + 0.1));
    if (o.lm) T('landmark', (p) => farWhale(p, o.lm[0], o.lm[1] + 1, o.lm[2], { whale: fade(GALAXY.whale, haze, t), pool: fade(GALAXY.pool, haze, t * 0.6), star: mix('#fff0b0', haze, t * 0.5) }));
  },
  items: {
    crystals: (p, x, base, h, k) => crystals(p, x, base, h, GALAXY.crystal[k]),
    rock: (p, x, y, w) => rock(p, x, y, w, ['#4a3a7a', '#5e4c94', '#7664ac', '#9484c4'], 73),
  },
  names: { crystals: 'crystal' },
  small(T, x, y, near, j) {
    if (j < 0.02 * near + 0.006) T('pebble', (p) => { p(x, y, '#6a5aa4', 2, 1); p(x, y - 1, '#c8bcec', 1, 1); });
    else if (j > 1 - 0.025 * near * near) { const C = GALAXY.crystal[Math.floor(h2(x, y, 283) * 3)]; T('crystal', (p) => { p(x, y - 2, C[1], 1, 3); p(x + 1, y - 1, C[2], 1, 2); }); }
    else if (j > 0.5 && j < 0.5 + 0.02 * near) T('star flower', (p) => { p(x, y - 1, '#fff0b0', 1, 1); p(x - 1, y, '#fff0b0', 3, 1); p(x, y, '#ffffff', 1, 1); p(x, y + 1, '#fff0b0', 1, 1); });
  },
};
const galaxy = {
  hub: (px, W, H, o = {}) => land(px, W, H, {
    ...o, hz: 64, lm: [182, 62, 1], planet: [58, 26, 8], starOk: clearOf(HUB_KEEP, 2), nebKeep: [HUB_KEEP[4]],
    ok: hubOk,
    items: [['crystals', 8, 146, 16, 0], ['crystals', 230, 148, 14, 1], ['rock', 86, 150, 11], ['crystals', 150, 148, 8, 2], ['crystals', 206, 142, 8, 0]],
  }, galaxyMap),
  // the puzzle picture: on teal ground (the violet animals stand out), the whale small in the top
  // right corner, the ringed planet in the top left
  puzzle: (px, W, H, o = {}) => land(px, W, H, {
    ...o, hz: 46, lm: [110, 43, 0.34], planet: [7, 7, 4], stars: 30, haze: 0.3, bands: [3, 14, 30], groundC: GALAXY.teal, nebSeed: 284,
    items: [['crystals', 5, 80, 7, 2], ['crystals', 112, 80, 9, 0]],
    ok: clearOf([o.keep || [18, 7, 102, 75]], 0),
  }, galaxyMap),
  view: (px, W, H) => land(px, W, H, {
    hz: 30, lm: [30, 28, 0.55], planet: [8, 8, 5], stars: 16, haze: 0.25, bands: [3, 8, 16],
    items: [['crystals', 6, 46, 8, 1]], ok: () => false,
  }, galaxyMap),
  strip: 40,
  icon: { sky: ['#231446', '#472b7e'], ground: ['#9886cc', '#806eb4'] },
};

// ---------- the maps ----------

/** Each map's places: hub(px, W, H), puzzle(px, W, H, { keep, boxes }), view(px, W, H), strip, icon. */
export const SCENES = {
  'bg-meadow': meadow,
  'bg-ocean': ocean,
  'bg-sunset': sunset,
  'bg-west': west,
  'bg-zion': zion,
  'bg-keys': keys,
  'bg-pirate': pirate,
  'bg-fjord': fjord,
  'bg-castle': castle,
  'bg-volcano': volcano,
  'bg-rainforest': rainforest,
  'bg-rainbow': rainbow,
  'bg-space': space,
  'bg-galaxy': galaxy,
};
