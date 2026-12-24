// What the fishing lakes are painted with (js/lakeart.js, js/lakelooks.js): colors, a picture
// in the lake's fine pixels, and the shapes the lakes share: skies, clouds, hills, mountains,
// trees. Everything is lit from the upper left, and nothing has an ink outline: outlines are
// for the things that matter in the game (logs, lily pads, fish), which fishing.js draws.
import { hexRgb, vnoise, h2, bayer, clamp, rng, keptCanvas } from './pixelkit.js';

export const TAU = Math.PI * 2;

// ---------- color ----------
const HEX = new Map();
/** '#rrggbb' as [r, g, b]. */
export const C = (h) => { let c = HEX.get(h); if (!c) { c = hexRgb(h); HEX.set(h, c); } return c; };
const rgbOf = (c) => (typeof c === 'string' ? C(c) : c);
/** A color part way from a to b. */
export const mixc = (a, b, t) => { const A = rgbOf(a); const B = rgbOf(b); return [Math.round(A[0] + (B[0] - A[0]) * t), Math.round(A[1] + (B[1] - A[1]) * t), Math.round(A[2] + (B[2] - A[2]) * t)]; };
/** Lighter (k > 0, toward white) or darker (k < 0, toward ink). */
export const lit = (c, k) => mixc(c, k > 0 ? [255, 255, 255] : [27, 20, 48], Math.abs(k));
export const pal = (...hexes) => hexes.map(rgbOf);
/** A set of colors, each moved toward one color: far things fade into the sky. */
export const fade = (cols, to, k) => cols.map((c) => mixc(c, to, k));
/** Colors with n steps between each pair: a smooth band to dither along. */
export const steps = (cols, n) => { const out = []; for (let k = 0; k < cols.length - 1; k += 1) for (let s = 0; s < n; s += 1) out.push(mixc(cols[k], cols[k + 1], s / n)); out.push(rgbOf(cols[cols.length - 1])); return out; };
/** The color at v along a band (0 .. length - 1), dithered between its two neighbours. */
export const dith = (band, v, x, y) => band[clamp(Math.floor(v) + (v - Math.floor(v) > bayer(x, y) ? 1 : 0), 0, band.length - 1)];
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- a picture in fine pixels ----------
export class Pic {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint8ClampedArray(w * h * 4); }

  set(x, y, c) {
    x = Math.round(x); y = Math.round(y); // (half a pixel off would write into the wrong bytes)
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const o = (y * this.w + x) * 4; const d = this.d;
    d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
  }

  on(x, y) { x = Math.round(x); y = Math.round(y); return x >= 0 && y >= 0 && x < this.w && y < this.h && this.d[(y * this.w + x) * 4 + 3] > 0; }

  get(x, y) { const o = (Math.round(y) * this.w + Math.round(x)) * 4; return [this.d[o], this.d[o + 1], this.d[o + 2]]; }

  rect(x, y, w, h, c) { for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) this.set(x + i, y + j, c); }

  /** Mixes what is there toward c. */
  tint(x, y, c, k) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const o = (y * this.w + x) * 4; const d = this.d;
    if (!d[o + 3]) return;
    d[o] += (c[0] - d[o]) * k; d[o + 1] += (c[1] - d[o + 1]) * k; d[o + 2] += (c[2] - d[o + 2]) * k;
  }

  line(x0, y0, x1, y1, c, w = 1) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5));
    for (let i = 0; i <= n; i += 1) { const x = Math.round(x0 + ((x1 - x0) * i) / n); const y = Math.round(y0 + ((y1 - y0) * i) / n); for (let k = 0; k < w; k += 1) this.set(x + k, y, c); }
  }

  /** Another picture laid on this one, its left top corner at x, y (mirrored when flip). */
  stamp(src, x, y, flip = false) {
    x = Math.round(x); y = Math.round(y);
    for (let j = 0; j < src.h; j += 1) {
      const yy = y + j; if (yy < 0 || yy >= this.h) continue;
      for (let i = 0; i < src.w; i += 1) {
        const o = (j * src.w + (flip ? src.w - 1 - i : i)) * 4;
        if (!src.d[o + 3]) continue;
        const xx = x + i; if (xx < 0 || xx >= this.w) continue;
        const p = (yy * this.w + xx) * 4;
        this.d[p] = src.d[o]; this.d[p + 1] = src.d[o + 1]; this.d[p + 2] = src.d[o + 2]; this.d[p + 3] = 255;
      }
    }
  }

  canvas() {
    const c = keptCanvas(this.w, this.h); // (painted once and shown for a whole game: Chrome must not drop it)
    const x = c.getContext('2d'); const img = x.createImageData(this.w, this.h);
    img.data.set(this.d); x.putImageData(img, 0, 0);
    return c;
  }
}

/** A little picture drawn by hand: rows of letters, each letter a color in `key` ('.' is clear). */
export function art(rows, key) {
  const p = new Pic(Math.max(...rows.map((r) => r.length)), rows.length);
  const cols = Object.fromEntries(Object.entries(key).map(([k, v]) => [k, rgbOf(v)]));
  rows.forEach((row, y) => { for (let x = 0; x < row.length; x += 1) if (cols[row[x]]) p.set(x, y, cols[row[x]]); });
  return p;
}

// ---------- sky ----------

/** A band of sky from the top of the picture down to row y1, dithered. */
export function skyFill(p, cols, y1 = p.h) {
  const band = steps(cols, 4);
  for (let y = 0; y < y1; y += 1) { const v = (y / Math.max(1, y1 - 1)) * (band.length - 1); for (let x = 0; x < p.w; x += 1) p.set(x, y, dith(band, v, x, y)); }
}

/** Stars: most of them small and dim, a few bright with rays. Returns the bright ones' places. */
export function starField(p, y1, n, seed, cols) {
  const r = rng(seed); const bright = [];
  for (let i = 0; i < n; i += 1) {
    const x = Math.floor(r() * p.w); const y = Math.floor(r() * y1); const c = cols[i % cols.length]; const k = r();
    if (k < 0.72) p.set(x, y, mixc(c, p.get(x, y), 0.45));
    else if (k < 0.93) p.set(x, y, c);
    else { p.set(x, y, [255, 255, 255]); for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) p.set(x + dx, y + dy, mixc(c, p.get(clamp(x + dx, 0, p.w - 1), clamp(y + dy, 0, p.h - 1)), 0.35)); bright.push([x, y]); }
  }
  return bright;
}

/** A ball lit from the upper left (a planet, a moon, a sun): tone(x, y, v) may change a pixel's color. */
export function orb(p, cx, cy, rad, tones, tone = null) {
  for (let y = Math.floor(cy - rad); y <= cy + rad; y += 1) for (let x = Math.floor(cx - rad); x <= cx + rad; x += 1) {
    const dx = x + 0.5 - cx; const dy = y + 0.5 - cy; if (dx * dx + dy * dy > rad * rad) continue;
    const v = clamp((0.5 + (dx * 0.55 + dy * 0.65) / rad * 0.62) * (tones.length - 1), 0, tones.length - 1);
    const c = dith(tones, v, x, y);
    p.set(x, y, tone ? tone(x, y, c, v) || c : c);
  }
}

/**
 * A puffy cloud: round tops on a flat bottom, lit from the upper left.
 * tones: [top, body, shade, under].
 */
export function cloudPic(w, h, seed, tones, flat = 0.5) {
  const p = new Pic(w, h); const r = rng(seed);
  const lobes = []; const n = Math.max(3, Math.round(w / 8));
  for (let i = 0; i < n; i += 1) {
    const env = Math.sin(Math.PI * ((i + 0.5) / n)) ** 0.8;
    const rad = Math.max(2, h * (0.22 + 0.42 * env) * (0.75 + r() * 0.4));
    const cx = w * 0.08 + (w * 0.84 * (i + 0.5)) / n + (r() - 0.5) * 3;
    lobes.push([cx, h - 1 - rad * (flat + 0.25 * r()), rad]);
  }
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    let best = -9; let L = 0;
    for (const [cx, cy, rad] of lobes) {
      const dx = x + 0.5 - cx; const dy = (y + 0.5 - cy) * 1.15; const d = Math.hypot(dx, dy);
      if (d > rad || rad - d < best) continue;
      best = rad - d; L = -(dx * 0.45 + dy * 0.9) / rad;
    }
    if (best < 0) continue;
    const low = (h - 1 - y) / h; // near the flat bottom it is in shade
    let v = 1.25 - L * 1.5 + (0.3 - Math.min(0.3, low)) * 4 + (vnoise(x, y, 4, seed) - 0.5) * 0.6;
    if (y >= h - 2) v = Math.max(v, 2.4);
    p.set(x, y, dith(tones, clamp(v, 0, tones.length - 1), x, y));
  }
  return p;
}

// ---------- far land ----------

/**
 * A row of hills or far land along the foot row `base`: top(x) is how high it stands at x,
 * tone(x, y, k, hgt) the color k rows below its top.
 */
export function ridge(p, base, top, tone, x0 = 0, x1 = p.w) {
  for (let x = Math.max(0, Math.round(x0)); x < Math.min(p.w, Math.round(x1)); x += 1) {
    const hgt = Math.round(top(x)); if (hgt <= 0) continue;
    for (let y = Math.max(0, base - hgt); y < base; y += 1) p.set(x, y, tone(x, y, y - (base - hgt), hgt));
  }
}

/** Wooded hills: a bumpy line of tree tops, lighter along the top, with clumps of light and dark. */
export function woodedHills(p, base, o) {
  const { amp, low = 0.35, scale, seed, cols, bump = 2, N = vnoise, P = 0 } = o; // cols: [rim, light, mid, dark]
  // (N, P: a noise that comes round again every P pixels, for a row of hills that joins itself)
  const f = P ? (TAU * Math.round((P * 0.37) / TAU)) / P : 0.37; const kx = P ? 1 : 1.1;
  const top = (x) => amp * (low + (1 - low) * N(x, 0, scale, seed)) + bump * Math.abs(Math.sin(x * f + 5 * N(x, 9, 11, seed)));
  ridge(p, base, top, (x, y, k, hgt) => {
    if (k === 0) return cols[0];
    const n = N(x * kx, y * 2.2, 5, seed + 3) + (k < 4 ? 0.22 : 0) - 0.25 * (k / hgt);
    return n > 0.62 ? cols[1] : n < 0.34 ? cols[3] : cols[2];
  });
}

/** Smooth bare hills (dunes, candy hills, crater rims): light on the left of each rise. */
export function softHills(p, base, o) {
  const { amp, low = 0.3, scale, seed, cols, N = vnoise } = o; // cols: [rim, light, mid, dark]; N: as for woodedHills
  const top = (x) => amp * (low + (1 - low) * N(x, 0, scale, seed));
  ridge(p, base, top, (x, y, k, hgt) => {
    if (k === 0) return cols[0];
    const rise = top(x + 3) - top(x - 3); // rising to the right: this side faces the light
    const v = 1.6 - rise * 0.9 + (k / Math.max(1, hgt)) * 0.9 + (N(x, y, 6, seed + 5) - 0.5) * 0.5;
    return dith(cols.slice(1), clamp(v - 0.6, 0, 2), x, y);
  });
}

/**
 * Mountains: a row of peaks, each with a face in the light and a face in shade, and snow on top
 * when `snow` (the share of a peak's height that is white).
 * cols: { lit, dark, snow, snowDark }; haze: [color, how much] fades their feet.
 */
export function peaks(p, base, o) {
  const { seed, gap = [50, 90], hgt = [40, 70], slope = [0.9, 1.3], cols, snow = 0, haze = null, hazeH = 18 } = o;
  const r = rng(seed); const list = [];
  for (let x = -80; x < p.w + 80; x += gap[0] + r() * (gap[1] - gap[0])) list.push({ x: Math.round(x), h: hgt[0] + r() * (hgt[1] - hgt[0]), sl: slope[0] + r() * (slope[1] - slope[0]), sr: slope[0] + r() * (slope[1] - slope[0]), s: r() });
  const lit2 = mixc(cols.lit, cols.dark, 0.4); const dark2 = lit(cols.dark, -0.14);
  for (let x = 0; x < p.w; x += 1) {
    let best = null; let bh = 0;
    for (const k of list) { const hh = k.h - (x < k.x ? (k.x - x) * k.sl : (x - k.x) * k.sr); if (hh > bh) { bh = hh; best = k; } }
    if (!best) continue;
    bh += 2.5 * (vnoise(x, 0, 6, seed + 1) - 0.5);
    const topY = Math.round(base - bh);
    for (let y = Math.max(0, topY); y < base; y += 1) {
      const down = y - (base - best.h); // rows below this peak's own top
      const ridgeX = best.x + down * 0.2 + Math.sin(down * 0.4 + best.s * 9) * 1.8 + (h2(down >> 2, 3, seed) - 0.5) * 3;
      const sun = x < ridgeX;
      let c = sun ? cols.lit : cols.dark;
      if (h2(Math.round(x + (sun ? down * 0.55 : -down * 0.55)), 7, seed + best.x) < 0.14) c = sun ? lit2 : dark2;
      if (snow && down < best.h * snow + 5 * (vnoise(x, 0, 5, seed + 2) - 0.5) + (sun ? 2 : -2)) c = sun ? cols.snow : cols.snowDark;
      if (haze) { const f = clamp(1 - (base - y) / hazeH, 0, 1) * haze[1]; if (f > 0 && bayer(x, y) < f) c = haze[0]; }
      p.set(x, y, c);
    }
  }
}

/** A flat-topped rock: a cliff over a skirt of rubble, with bands of color across it. cols: { top, lit, face, shade, band }. */
export function mesa(p, base, cx, hw, hh, cols, seed) {
  for (let k = 0; k < hh; k += 1) {
    const t = k / hh; const cliff = t > 0.42;
    const half = Math.round(cliff ? hw + (vnoise(k, cx, 5, seed) - 0.5) * 2 : hw + (0.42 - t) * hh * 0.8);
    for (let x = cx - half; x <= cx + half; x += 1) {
      const s = (x - cx) / half;
      let c = s < -0.4 ? cols.lit : s > 0.5 ? cols.shade : cols.face;
      if (cliff) {
        if (Math.floor((k + 2 * vnoise(x, 0, 18, seed)) / 5) % 2 === 0) c = mixc(c, cols.band, 0.4);
        if (h2(x, 1, seed) < 0.12 && h2(x, k >> 3, seed) < 0.6) c = lit(c, -0.14);
      } else if (bayer(x, k) < 0.3 + 0.3 * s) c = mixc(c, cols.band, 0.35);
      if (k === hh - 1) c = cols.top;
      p.set(x, base - 1 - k, c);
    }
  }
}

/** A round rock, lit from the upper left. tones: [light, mid, dark]. */
export function stoneAt(p, cx, cy, rx, ry, tones, seed = 0) {
  for (let dy = -Math.ceil(ry); dy <= Math.ceil(ry); dy += 1) for (let dx = -Math.ceil(rx); dx <= Math.ceil(rx); dx += 1) {
    const e = (dx / rx) ** 2 + (dy / ry) ** 2; if (e > 1) continue;
    const l = -((dx / rx) * 0.5 + (dy / ry) * 0.85) + (h2(cx + dx, cy + dy, seed) - 0.5) * 0.3;
    p.set(cx + dx, cy + dy, l > 0.4 ? tones[0] : l < -0.45 ? tones[2] : tones[1]);
  }
}

// ---------- trees ----------

/**
 * A leafy tree: a crown of round clumps on a trunk, lit from the upper left.
 * P: { leaf: [bright, light, mid, dark, deep], trunk: [light, dark] }.
 */
export function crownTree(w, h, seed, P, o = {}) {
  const it = crownSteps(w, h, seed, P, o);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}

/** crownTree a few rows at a time (a generator returning the same picture: the ski race paints in slices). */
export function* crownSteps(w, h, seed, P, o = {}) {
  const p = new Pic(w, h); const r = rng(seed);
  const ch = Math.round(h * (o.crown ?? 0.74)); const cx = w / 2; const cy = ch / 2;
  // the trunk first (the crown covers its top)
  const tw = o.trunk === 0 ? 0 : Math.max(2, Math.round(w * (o.trunk ?? 0.11)));
  for (let y = Math.round(ch * 0.7); y < h && tw; y += 1) {
    const flare = y > h - 3 ? 1 : 0;
    for (let i = -flare; i < tw + flare; i += 1) p.set(Math.round(cx - tw / 2) + i, y, i < tw / 2 ? P.trunk[0] : P.trunk[1]);
  }
  const lobes = [[cx, cy, Math.min(w, ch) * 0.34]];
  const n = o.lobes ?? Math.max(5, Math.round((w + ch) / 9));
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * TAU + r() * 0.6; const rad = Math.min(w, ch) * (0.2 + r() * 0.12);
    lobes.push([cx + Math.cos(a) * (w / 2 - rad - 0.5), cy + Math.sin(a) * (ch / 2 - rad - 0.5), rad]);
  }
  const tones = P.leaf; const big = w >= 40;
  // (each pixel goes to the lobe it lies deepest in, the last of any as deep. A row weighs only the lobes
  // that reach it, a pixel only those that reach its column and could be deeper than the best yet: a
  // lobe is left out only where it could not count (by a margin far wider than any rounding), so the
  // picture is the same as weighing every lobe at every pixel)
  const nl = lobes.length; const LX = new Float64Array(nl); const LY = new Float64Array(nl); const LR = new Float64Array(nl); const near = new Int32Array(nl);
  lobes.forEach(([lx, ly, rad], i) => { LX[i] = lx; LY[i] = ly; LR[i] = rad; });
  const E = 1e-7; const d8 = p.d;
  for (let y = 0; y < ch; y += 1) {
    if (y % 8 === 7) yield;
    const fy = y + 0.5; let m = 0;
    for (let i = 0; i < nl; i += 1) if (Math.abs(fy - LY[i]) <= LR[i] + E) near[m++] = i;
    if (!m) continue;
    for (let x = 0; x < w; x += 1) {
      const fx = x + 0.5; let best = -9; let L = 0;
      for (let j = 0; j < m; j += 1) {
        const i = near[j]; const rad = LR[i]; const dx = fx - LX[i];
        const reach = (best > 0 ? rad - best : rad) + E; if (reach <= 0 || Math.abs(dx) > reach) continue;
        const dy = fy - LY[i]; if (dx * dx + dy * dy > reach * reach) continue;
        const d = Math.hypot(dx, dy);
        if (d > rad || rad - d < best) continue;
        best = rad - d; L = -(dx * 0.55 + dy * 0.8) / rad;
      }
      if (best < 0) continue;
      const G = -(((x - cx) / (w / 2)) * 0.35 + ((y - cy) / (ch / 2)) * 0.6);
      let v = 2.1 - (L * 0.55 + G * 0.6) * 2.3 + (vnoise(x, y, big ? 4 : 2.5, seed) - 0.5) * (big ? 1.1 : 0.7);
      if (big) { const dab = h2(x >> 1, y, seed + 9); if (dab < 0.14) v -= 0.9; else if (dab > 0.88) v += 0.9; }
      const c = big ? dith(tones, clamp(v, 0, 4), x, y) : tones[clamp(Math.round(v), 0, 4)];
      const at = (y * w + x) * 4; d8[at] = c[0]; d8[at + 1] = c[1]; d8[at + 2] = c[2]; d8[at + 3] = 255;
    }
  }
  // the underside of the crown is in shade
  for (let x = 0; x < w; x += 1) for (let y = ch - 1; y > 0; y -= 1) { if (!p.on(x, y)) continue; if (!p.on(x, y + 1) || y === ch - 1) p.set(x, y, tones[4]); break; }
  return p;
}

/** A spruce or a pine: tiers of boughs, lit on the left. P as for crownTree; snow: white on each tier. */
export function pineTree(w, h, seed, P, o = {}) {
  const p = new Pic(w, h); const cx = (w - 1) / 2; const tiers = o.tiers ?? Math.max(3, Math.round(h / 7));
  const body = h - 3; const white = [255, 255, 255]; const pale = [214, 226, 242];
  for (let y = 0; y < body; y += 1) {
    const t = (y + 1) / body; const f = (t * tiers) % 1;
    const half = Math.max(0.5, (w / 2) * (0.18 + 0.82 * t) * (0.5 + 0.5 * f));
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x += 1) {
      const s = (x - cx) / Math.max(1, half);
      let tone = s < -0.35 ? 1 : s > 0.3 ? 3 : 2;
      if (f > 0.78 || y === body - 1) tone = Math.min(4, tone + 1);
      if (f < 0.2 && s < 0 && y > 1) tone = 0;
      if (h2(x, y, seed) < 0.12) tone = Math.min(4, tone + 1);
      let c = P.leaf[tone];
      if (o.snow && (f < 0.34 || y < 3) && h2(x, y, seed + 4) < 0.85) c = s > 0.3 ? pale : white;
      p.set(x, y, c);
    }
  }
  for (let y = body; y < h; y += 1) { p.set(Math.floor(cx), y, P.trunk[0]); p.set(Math.floor(cx) + 1, y, P.trunk[1]); }
  return p;
}

/** A palm: a trunk that leans by `lean` (its top's x, as a share of its height), fronds that droop. */
export function palmTree(w, h, seed, P, lean = 0.2, thick = 2) {
  const p = new Pic(w, h); const r = rng(seed); const R = Math.min(w * 0.48, h * 0.42);
  const bx = lean >= 0 ? R * 0.6 : w - 1 - R * 0.6; const tx = clamp(bx + lean * h, R * 0.5, w - 1 - R * 0.5); const ty = R * 0.75;
  // fronds behind the trunk's top first
  const fronds = [[-2.75, 1], [-2.25, 0.95], [-1.75, 0.8], [-1.3, 0.85], [-0.8, 0.95], [-0.35, 1], [0.15, 0.8], [3.35, 0.8]];
  fronds.forEach(([a, len], i) => {
    const L = R * len * (0.85 + r() * 0.25); const tone = a > -0.2 || a < -2.9 ? 3 : i % 2 ? 1 : 2;
    for (let s = 0; s <= 1; s += 1 / (L * 1.6)) {
      const x = tx + Math.cos(a) * L * s; const y = ty + Math.sin(a) * L * s * 0.8 + s * s * L * 0.55;
      p.set(Math.round(x), Math.round(y), P.leaf[tone]);
      if (s > 0.12) { const drop = 1 + Math.round(2.4 * Math.sin(Math.PI * Math.min(1, s * 1.1))); for (let k = 1; k <= drop; k += 1) if ((Math.round(x) + k) % 2 === 0 || k === 1) p.set(Math.round(x), Math.round(y) + k, P.leaf[Math.min(4, tone + (k > 1 ? 1 : 0))]); }
      if (s < 0.9 && i % 2 === 0) p.set(Math.round(x), Math.round(y) - 1, P.leaf[0]);
    }
  });
  // the trunk: narrow, ringed, a little wider at the foot
  const n = h - Math.round(ty);
  for (let k = 0; k <= n; k += 1) {
    const t = k / n; const x = Math.round(bx + (tx - bx) * (1 - (1 - t) ** 1.7)); const y = h - 1 - k;
    const wd = thick + (t < 0.12 ? 1 : 0);
    for (let i = 0; i < wd; i += 1) p.set(x + i - (wd > thick ? 1 : 0), y, k % 4 === 0 ? P.trunk[1] : i < wd / 2 ? P.trunk[0] : mixc(P.trunk[0], P.trunk[1], 0.55));
  }
  // coconuts under the crown
  p.set(Math.round(tx) - 1, Math.round(ty) + 1, P.trunk[1]); p.set(Math.round(tx) + 2, Math.round(ty) + 1, P.trunk[1]); p.set(Math.round(tx) + 1, Math.round(ty) + 2, lit(P.trunk[1], -0.2));
  return p;
}

/** A tree with no leaves: a trunk that forks and forks again. cols: [light, dark]; snow lies on the boughs. */
export function bareTree(w, h, seed, cols, o = {}) {
  const p = new Pic(w, h); const r = rng(seed);
  const bough = (x, y, a, len, wd, depth) => {
    const x1 = x + Math.cos(a) * len; const y1 = y + Math.sin(a) * len;
    const n = Math.ceil(len * 1.5);
    for (let i = 0; i <= n; i += 1) {
      const px = Math.round(x + ((x1 - x) * i) / n); const py = Math.round(y + ((y1 - y) * i) / n);
      for (let k = 0; k < wd; k += 1) p.set(px + k, py, k === 0 && wd > 1 ? cols[0] : cols[1]);
      if (o.snow && Math.abs(Math.cos(a)) > 0.35 && depth > 0) p.set(px, py - 1, [255, 255, 255]);
    }
    if (depth >= (o.depth ?? 4) || len < 3) return;
    const kids = depth === 0 ? 3 : 2;
    for (let i = 0; i < kids; i += 1) bough(x1, y1, a + (i - (kids - 1) / 2) * (0.75 + r() * 0.3) + (r() - 0.5) * 0.3, len * (0.62 + r() * 0.16), Math.max(1, wd - 1), depth + 1);
  };
  bough(w / 2, h - 1, -Math.PI / 2 + (o.lean ?? 0), h * (o.trunk ?? 0.36), Math.max(2, Math.round(w / 14)), 0);
  return p;
}

/** Reeds and cattails standing in the shallows: thin stems, long blades, a few brown heads. cols: [stem, blade, light, head]. */
export function reeds(p, x0, base, n, tall, seed, cols) {
  const r = rng(seed);
  for (let i = 0; i < n; i += 1) {
    const x = x0 + Math.round(i * 2.2 + r() * 2); const hgt = Math.round(tall * (0.55 + r() * 0.45)); const lean = (r() - 0.5) * 0.3;
    const head = r() < 0.55;
    for (let k = 0; k < hgt; k += 1) p.set(Math.round(x + lean * k), base - k, k % 5 === 4 ? cols[2] : cols[0]);
    if (head) for (let k = 0; k < 4; k += 1) { p.set(Math.round(x + lean * (hgt + k)), base - hgt - k, cols[3]); if (k > 0 && k < 3) p.set(Math.round(x + lean * (hgt + k)) + 1, base - hgt - k, lit(cols[3], -0.25)); }
    else { // a blade that bends over
      const dir = r() < 0.5 ? -1 : 1; const len = 3 + Math.floor(r() * 4);
      for (let k = 0; k < len; k += 1) p.set(Math.round(x + lean * hgt) + dir * (k + 1), base - hgt + Math.round((k * k) / 5), cols[1]);
    }
  }
}

/** A saguaro: a ribbed column with an arm or two. cols: [light, mid, dark]. */
export function saguaro(h, seed, cols, flower = null) {
  const r = rng(seed); const w = 17; const p = new Pic(w, h); const cx = 8;
  const column = (x, y0, y1) => { for (let y = y0; y <= y1; y += 1) for (let i = -2; i <= 1; i += 1) { if (y === y0 && (i === -2 || i === 1)) continue; p.set(x + i, y, i === -2 ? cols[0] : i === 1 ? cols[2] : (y + i) % 3 === 0 && i === -1 ? cols[0] : cols[1]); } };
  column(cx, 0, h - 1);
  const arm = (dir, at, up) => { const ax = cx + dir * 6; for (let i = 2; i <= 6; i += 1) { p.set(cx + dir * i - (dir < 0 ? 1 : 0), at, cols[1]); p.set(cx + dir * i - (dir < 0 ? 1 : 0), at + 1, cols[2]); } column(ax, at - up, at); };
  if (r() < 0.9) arm(-1, Math.round(h * (0.45 + r() * 0.2)), Math.round(h * (0.2 + r() * 0.15)));
  if (r() < 0.75) arm(1, Math.round(h * (0.35 + r() * 0.2)), Math.round(h * (0.18 + r() * 0.15)));
  if (flower) { p.set(cx - 1, 0, flower); p.set(cx, 0, flower); }
  return p;
}

/** A lollipop: a swirled disc on a stick. */
export function lollipop(rad, stick, a, b, seed = 0) {
  const w = rad * 2 + 1; const p = new Pic(w, w + stick); const cx = rad; const cy = rad;
  for (let y = w - 2; y < w + stick; y += 1) { p.set(cx, y, [255, 255, 255]); p.set(cx + 1, y, [222, 214, 230]); }
  for (let y = 0; y < w; y += 1) for (let x = 0; x < w; x += 1) {
    const dx = x - cx; const dy = y - cy; const d = Math.hypot(dx, dy); if (d > rad + 0.3) continue;
    const band = Math.floor(((Math.atan2(dy, dx) + Math.PI) / TAU) * 6 + d * 0.55 + seed) % 2;
    let c = band ? rgbOf(a) : rgbOf(b);
    const l = -(dx * 0.55 + dy * 0.7) / rad;
    if (d > rad - 1.2 && l < -0.2) c = lit(c, -0.22); else if (l > 0.55 && d > rad * 0.45 && d < rad * 0.8) c = lit(c, 0.55);
    p.set(x, y, c);
  }
  return p;
}

/** A crystal: a pointed column with a light facet and a dark one. cols: [glint, light, mid, dark]. */
export function crystal(w, h, cols, lean = 0) {
  const p = new Pic(w + Math.abs(Math.round(lean * h)) + 1, h); const off = lean < 0 ? Math.abs(Math.round(lean * h)) : 0;
  for (let y = 0; y < h; y += 1) {
    const tip = Math.min(1, (y + 1) / Math.max(2, h * 0.3)); const half = Math.max(0.5, (w / 2) * tip);
    const cx = off + w / 2 + lean * (h - 1 - y);
    for (let x = Math.round(cx - half); x <= Math.round(cx + half - 0.5); x += 1) {
      const s = (x + 0.5 - cx) / half;
      p.set(x, y, s < -0.55 ? cols[1] : s < -0.1 ? cols[2] : s < 0.08 ? cols[0] : cols[3]);
    }
  }
  p.set(Math.round(off + w / 2 + lean * (h - 1)), 0, [255, 255, 255]);
  return p;
}
