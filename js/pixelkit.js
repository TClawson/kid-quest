// Small helpers for hand-drawn pixel art on whole village pixels: hue-shifted color ramps,
// fixed-seed randomness and noise, ordered dithering, a sprite buffer that works out
// outlines from a finished silhouette, and a painter that writes straight into ImageData
// (one putImageData for a whole village, instead of a fillRect per pixel).

// ---------- color ----------

export const hexRgb = (h) => { const n = parseInt(h.slice(1, 7), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export const rgbHex = (r, g, b) => `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
/** A solid color part way from a to b (an in-between palette color, not transparency). */
export const mix = (a, b, t) => { const A = hexRgb(a); const B = hexRgb(b); return rgbHex(...A.map((v, i) => v + (B[i] - v) * t)); };

function toHsl(hex) {
  const [r, g, b] = hexRgb(hex).map((v) => v / 255);
  const mx = Math.max(r, g, b); const mn = Math.min(r, g, b); const l = (mx + mn) / 2;
  let h = 0; let s = 0;
  if (mx !== mn) {
    const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = (mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
  }
  return [h, s, l];
}
function fromHsl(h, s, l) {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s; const x = c * (1 - Math.abs(((h / 60) % 2) - 1)); const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return rgbHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}
const toward = (h, target, amt) => { const d = ((target - h + 540) % 360) - 180; return h + Math.sign(d) * Math.min(Math.abs(d), amt); };

/**
 * A hue-shifted ramp round a base color: shadows lean to blue-purple and lights to warm
 * yellow, instead of plain darker and lighter of one hue. Returns dark..light with the base
 * at index `dark`, so any color (a kid's own color too) gets a hand-picked-looking ramp.
 */
export function ramp(base, dark = 3, light = 2) {
  const [h, s, l] = toHsl(base);
  const out = [];
  for (let k = -dark; k <= light; k += 1) {
    if (k === 0) { out.push(base); continue; }
    const a = Math.abs(k);
    let hh = toward(h, k < 0 ? 262 : 52, a * 11);
    let ss = k < 0 ? Math.min(1, s * (1 + 0.04 * a)) : s * (1 - 0.12 * a);
    if (s < 0.1) { hh = k < 0 ? 250 : 45; ss = k < 0 ? 0.1 + 0.04 * a : 0.18 + 0.06 * a; }
    const ll = k < 0 ? l - a * 0.1 : l + a * 0.085;
    out.push(fromHsl(hh, ss, Math.max(0.07, Math.min(0.95, ll))));
  }
  return out;
}

// ---------- randomness (fixed seeds: every drawing comes out the same each time) ----------

export function rng(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** A hash of a cell: 0..1. */
export function h2(x, y, s = 0) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
/** Smooth value noise: 0..1, with features about `scale` pixels across. */
export function vnoise(x, y, scale, s = 0) {
  const fx = x / scale; const fy = y / scale; const ix = Math.floor(fx); const iy = Math.floor(fy);
  const tx = fx - ix; const ty = fy - iy; const sx = tx * tx * (3 - 2 * tx); const sy = ty * ty * (3 - 2 * ty);
  const a = h2(ix, iy, s); const b = h2(ix + 1, iy, s); const c = h2(ix, iy + 1, s); const d = h2(ix + 1, iy + 1, s);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** The ordered-dither threshold for a pixel: 0..1 in a 4 x 4 pattern. */
export const bayer = (x, y) => (BAYER[((y & 3) << 2) | (x & 3)] + 0.5) / 16;

// ---------- a sprite buffer ----------

/**
 * A little grid of colors and material tags to draw a sprite into before it goes on the
 * village, so its outline can be worked out from the finished silhouette. Coordinates are
 * local (0, 0 is the sprite's corner), with pad cells of room on every side.
 */
export class Buf {
  constructor(w, h, pad = 4) { this.pad = pad; this.W = w + pad * 2; this.H = h + pad * 2; this.c = new Array(this.W * this.H).fill(null); this.t = new Array(this.W * this.H).fill(null); }
  i(x, y) { x = Math.round(x) + this.pad; y = Math.round(y) + this.pad; return x < 0 || y < 0 || x >= this.W || y >= this.H ? -1 : y * this.W + x; }
  get(x, y) { const i = this.i(x, y); return i < 0 ? null : this.c[i]; }
  tag(x, y) { const i = this.i(x, y); return i < 0 ? null : this.t[i]; }
  set(x, y, c, t) { const i = this.i(x, y); if (i < 0 || !c) return; this.c[i] = c; if (t !== undefined) this.t[i] = t; }
  del(x, y) { const i = this.i(x, y); if (i >= 0) { this.c[i] = null; this.t[i] = null; } }
  rect(x, y, w, h, c, t) { for (let yy = 0; yy < h; yy += 1) for (let xx = 0; xx < w; xx += 1) this.set(x + xx, y + yy, c, t); }
  /** Paint a shape: fn(x, y) gives a color or null for each cell of the box. */
  fill(x0, y0, w, h, fn, t) { for (let y = y0; y < y0 + h; y += 1) for (let x = x0; x < x0 + w; x += 1) { const c = fn(x, y); if (c) this.set(x, y, c, t); } }
  each(fn) { for (let y = -this.pad; y < this.H - this.pad; y += 1) for (let x = -this.pad; x < this.W - this.pad; x += 1) fn(x, y); }
  /** Recolor filled cells: fn(color, tag, x, y) returns the new color. */
  map(fn) { this.each((x, y) => { const c = this.get(x, y); if (c) { const n = fn(c, this.tag(x, y), x, y); if (n !== c) this.set(x, y, n); } }); }
  /**
   * Outline the silhouette: each empty cell beside a filled one (not diagonally) gets
   * fn(tag, side), where side is the side of the shape it is on: 'top' and 'left' face the
   * light, 'bottom' and 'right' are in shadow. Return null to leave the cell empty.
   */
  outline(fn) {
    const marks = [];
    this.each((x, y) => {
      if (this.get(x, y)) return;
      let side; let tag;
      if (this.get(x, y - 1)) { side = 'bottom'; tag = this.tag(x, y - 1); } else if (this.get(x - 1, y)) { side = 'right'; tag = this.tag(x - 1, y); } else if (this.get(x, y + 1)) { side = 'top'; tag = this.tag(x, y + 1); } else if (this.get(x + 1, y)) { side = 'left'; tag = this.tag(x + 1, y); } else return;
      const c = fn(tag, side);
      if (c) marks.push([x, y, c, tag]);
    });
    marks.forEach(([x, y, c, tag]) => this.set(x, y, c, `${tag || ''}:edge`));
  }
  /**
   * Hand anti-aliasing on curves: a filled cell tucked into a stair step of the outline (edge
   * cells on two sides that meet at its corner) takes an in-between color, so round shapes
   * read smooth with no blur. Only cells with one of `tags`.
   */
  soften(fn, tags) {
    const edge = (x, y) => !this.get(x, y) || String(this.tag(x, y)).endsWith(':edge');
    const marks = [];
    this.each((x, y) => {
      const c = this.get(x, y);
      if (!c || !tags.includes(this.tag(x, y))) return;
      const u = edge(x, y - 1); const d = edge(x, y + 1); const l = edge(x - 1, y); const r = edge(x + 1, y);
      if (u + d + l + r === 2 && ((u || d) && (l || r))) marks.push([x, y, fn(c)]);
    });
    marks.forEach(([x, y, c]) => this.set(x, y, c));
  }
  blit(px, X, Y) { this.each((x, y) => { const c = this.get(x, y); if (c) px(X + x, Y + y, c); }); }
}

/**
 * The same drawing at twice the size with pixels as small as before (the Scale2x rules, as
 * upscale.js does for letter sprites): each cell becomes four, and where two of its neighbors
 * match, the corner between them takes their color, so stair steps become smooth slopes. For a
 * painted sprite before its outline goes on; outline it afterwards for a one-pixel edge.
 */
export function scale2x(src) {
  const w = src.W - src.pad * 2; const h = src.H - src.pad * 2;
  const b = new Buf(w * 2, h * 2, src.pad * 2);
  const at = (x, y) => [src.get(x, y), src.tag(x, y)];
  src.each((x, y) => {
    const E = at(x, y); const B = at(x, y - 1); const D = at(x - 1, y); const F = at(x + 1, y); const H = at(x, y + 1);
    if (!E[0] && !B[0] && !D[0] && !F[0] && !H[0]) return;
    const same = (p, q) => p[0] === q[0];
    const cells = [
      same(D, B) && !same(D, H) && !same(B, F) ? D : E, same(B, F) && !same(B, D) && !same(F, H) ? F : E,
      same(D, H) && !same(D, B) && !same(H, F) ? D : E, same(H, F) && !same(H, D) && !same(F, B) ? F : E,
    ];
    cells.forEach(([c, t], k) => { if (c) b.set(x * 2 + (k & 1), y * 2 + (k >> 1), c, t); });
  });
  return b;
}

/** A letter-grid sprite: rows of characters; pal maps a character to a color ('.' is empty). */
export function grid(put, X, Y, rows, pal, tag) {
  rows.forEach((r, y) => { for (let x = 0; x < r.length; x += 1) { const c = pal[r[x]]; if (c) put(X + x, Y + y, c, tag); } });
}

// ---------- shapes ----------

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Is cell (x, y) inside an ellipse? Cells are tested at their centers. */
export const inEll = (x, y, cx, cy, rx, ry) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1;

/** Calls fn(x, y, t) for whole cells along a line, t going 0..1. */
export const line = (x0, y0, x1, y1, fn) => { const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5)); for (let i = 0; i <= n; i += 1) fn(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), i / n); };

/** An oval in a box: how far into it (x, y) is, 1 in the middle, 0 at the edge, negative outside. */
export const oval = (Z, x, y) => { const dx = (x + 0.5 - (Z.x + Z.w / 2)) / (Z.w / 2); const dy = (y + 0.5 - (Z.y + Z.h / 2)) / (Z.h / 2); return 1 - (dx * dx + dy * dy); };
/** A box grown by g on every side. */
export const grow = (Z, g) => ({ x: Z.x - g, y: Z.y - g, w: Z.w + g * 2, h: Z.h + g * 2 });

/** A rounded box test: inside a w x h box at (x0, y0) with corner radius r. */
export const inRound = (x, y, x0, y0, w, h, r) => {
  const cx = Math.max(x0 + r, Math.min(x0 + w - r, x + 0.5)); const cy = Math.max(y0 + r, Math.min(y0 + h - r, y + 0.5));
  return (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r;
};
/** Is (x, y) inside box Z with corners rounded by rr, grown by g? */
export function roundRect(Z, x, y, g = 0, rr = 10) {
  const qx = Math.max(Z.x + rr - g, Math.min(Z.x + Z.w - rr + g, x + 0.5)); const qy = Math.max(Z.y + rr - g, Math.min(Z.y + Z.h - rr + g, y + 0.5));
  return Math.hypot(x + 0.5 - qx, y + 0.5 - qy) <= rr;
}

/** The whole-cell box [x, y, w, h] round some polylines of [x, y] points, padded by pad. */
export function bbox(lines, pad) {
  const xs = lines.flat().map((p) => p[0]); const ys = lines.flat().map((p) => p[1]);
  const x0 = Math.floor(Math.min(...xs) - pad); const y0 = Math.floor(Math.min(...ys) - pad);
  return [x0, y0, Math.ceil(Math.max(...xs) + pad) - x0, Math.ceil(Math.max(...ys) + pad) - y0];
}

const WIDTHS = [6, 5, 7, 6, 5, 7, 6, 5]; const CUM = WIDTHS.reduce((a, w) => [...a, a[a.length - 1] + w], [0]); const SPAN = CUM[CUM.length - 1];
/** The cobble a point is in: rows 4 high, stones 5 to 7 wide, each row shifted. */
export function cobble(x, y, seed) {
  const row = Math.floor(y / 4); const v = y - row * 4;
  const s = Math.floor(h2(row, 1, seed) * SPAN);
  const q = x + s; const rep = Math.floor(q / SPAN); const m = q - rep * SPAN;
  let i = 0; while (CUM[i + 1] <= m) i += 1;
  const w = WIDTHS[i]; const u = m - CUM[i];
  const id = rep * 8 + i;
  return { u, v, w, row, id, cx: x - u + w / 2, cy: row * 4 + 1.5, mortar: u === w - 1 || v === 3 };
}

/** Stones from seed points: for a cell, the nearest seed k, and gap (small on the joints between two stones). */
export function stones(seeds, sx = 1, sy = 1) {
  return (x, y) => {
    let b1 = Infinity; let b2 = Infinity; let k = -1;
    for (let i = 0; i < seeds.length; i += 1) {
      const dx = (x + 0.5 - seeds[i][0]) * sx; const dy = (y + 0.5 - seeds[i][1]) * sy; const d = dx * dx + dy * dy;
      if (d < b1) { b2 = b1; b1 = d; k = i; } else if (d < b2) b2 = d;
    }
    return { k, gap: Math.sqrt(b2) - Math.sqrt(b1) };
  };
}

/**
 * The nearest point on a set of paths (lists of points, like villagemaps.js paths): its
 * distance d, the signed offset across the path, how far along it is, and the unit normal
 * (nx, ny) from the path's middle out to the cell. Points further than `reach` from every
 * path come back quickly as FAR (d = Infinity).
 */
const FAR = Object.freeze({ d: Infinity, off: 0, along: 0, nx: 0, ny: 0 });
export function pathField(lines, reach = Infinity) {
  const segs = [];
  lines.forEach((pts, li) => {
    let acc = li * 1000;
    for (let i = 1; i < pts.length; i += 1) {
      const [x0, y0] = pts[i - 1]; const [x1, y1] = pts[i]; const len = Math.hypot(x1 - x0, y1 - y0) || 1;
      segs.push({ x0, y0, dx: x1 - x0, dy: y1 - y0, len, acc, bx0: Math.min(x0, x1) - reach, bx1: Math.max(x0, x1) + reach, by0: Math.min(y0, y1) - reach, by1: Math.max(y0, y1) + reach });
      acc += len;
    }
  });
  return (x, y) => {
    let best = null; let bd = Infinity; let bt = 0; let bqx = 0; let bqy = 0;
    for (const s of segs) {
      if (x < s.bx0 || x > s.bx1 || y < s.by0 || y > s.by1) continue;
      const t = Math.max(0, Math.min(1, ((x - s.x0) * s.dx + (y - s.y0) * s.dy) / (s.len * s.len)));
      const qx = s.x0 + t * s.dx; const qy = s.y0 + t * s.dy; const d = Math.hypot(x - qx, y - qy);
      if (d < bd) { bd = d; best = s; bt = t; bqx = qx; bqy = qy; }
    }
    if (!best || bd > reach) return FAR;
    const s = best;
    return { d: bd, off: (s.dx * (y - s.y0) - s.dy * (x - s.x0)) / s.len, along: s.acc + bt * s.len, nx: bd ? (x - bqx) / bd : 0, ny: bd ? (y - bqy) / bd : 0 };
  };
}

// ---------- painting into ImageData ----------

const parsed = new Map();
function rgba(c) {
  let v = parsed.get(c);
  if (v) return v;
  if (c[0] === '#') { const n = hexRgb(c); v = [...n, c.length >= 9 ? parseInt(c.slice(7, 9), 16) / 255 : 1]; }
  else { const m = c.match(/[\d.]+/g).map(Number); v = [m[0], m[1], m[2], m.length > 3 ? m[3] : 1]; }
  parsed.set(c, v);
  return v;
}

/** What a painter can say a pixel is (pixelBuffer mark()). */
export const MARKS = { house: 1, trees: 2, built: 3, lava: 4 };
// the kinds of village things that are leaves all over (the rest that stands up is 'built')
const LEAFY = new Set(['tree', 'bush', 'palm', 'jungletree', 'fern', 'candytree', 'kelp', 'garden', 'bigflower', 'dragonfruit', 'bromeliad', 'orchids']);

/**
 * A W x H picture held as ImageData. px(x, y, color, w, h) fills whole pixels (colors may be
 * #rrggbb, #rrggbbaa or rgba(); see-through colors blend over what is there, like a canvas
 * fillRect). put(ctx) shows it in one go.
 */
export function pixelBuffer(W, H) {
  const data = new Uint8ClampedArray(W * H * 4);
  let marks = null; // what stands where, once something is painted through mark(): one byte a pixel (MARKS)
  let marking = 0;
  let feet = null; // how far down the picture the thing on each pixel stands, once something is painted through at(): its foot's row (0: the ground)
  let foot = 0; let footAt = null;
  const px = (x, y, c, w = 1, h = 1) => {
    if (!c) return;
    x = Math.round(x); y = Math.round(y);
    const [r, g, b, a] = rgba(c);
    const x0 = Math.max(0, x); const y0 = Math.max(0, y); const x1 = Math.min(W, x + Math.round(w)); const y1 = Math.min(H, y + Math.round(h));
    for (let yy = y0; yy < y1; yy += 1) {
      let i = (yy * W + x0) * 4;
      if (a >= 0.5 && x1 > x0) { // what is painted over a thing later stands in front of it
        if (marks) marks.fill(marking, i >> 2, (i >> 2) + x1 - x0);
        if (feet) feet.fill(footAt ? footAt(yy) : foot, i >> 2, (i >> 2) + x1 - x0);
      }
      for (let xx = x0; xx < x1; xx += 1, i += 4) {
        if (a >= 1) { data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255; continue; }
        const da = data[i + 3] / 255; const oa = a + da * (1 - a);
        data[i] = (r * a + data[i] * da * (1 - a)) / oa; data[i + 1] = (g * a + data[i + 1] * da * (1 - a)) / oa; data[i + 2] = (b * a + data[i + 2] * da * (1 - a)) / oa; data[i + 3] = oa * 255;
      }
    }
  };
  /**
   * Paints something (draw() does the painting) and notes which pixels it covers, for the
   * seasons, which can't always tell a thing from the ground by its colors: a roof from the
   * grass behind it, a canopy from a forest floor of the same greens, a wall's walk from a yard.
   * kind: 'house', 'trees' (leaves: snow lies on them as on a crown) or 'built' (walls, cliffs,
   * rails: nothing drifts over them); or 'lava' (the volcano's flow and embers), which the night
   * keeps bright (nightfx.js) and the seasons take no notice of. put() leaves the notes on the canvas as kqMarks (one byte
   * a pixel: MARKS, 0 for the rest); soft shadows on the ground don't count.
   */
  const mark = (kind, draw) => {
    if (!marks) marks = new Uint8Array(W * H);
    const was = marking;
    marking = MARKS[kind] || 0;
    try { draw(); } finally { marking = was; }
  };
  /**
   * Paints something that stands up with its foot on row y of the village (draw() does the
   * painting), and notes that row on every pixel it covers, so the village can hide the part of a
   * buddy that is behind it (behind.js). put() leaves the notes on the canvas as kqFeet (one
   * number a pixel, 0 for the ground, whatever was painted without this or with y 0); like the
   * marks, soft shadows don't count. For many things painted in one go y may be a function: the
   * foot's row for a pixel on row r (wallFoot()).
   */
  const at = (y, draw) => {
    if (!feet) feet = new Uint16Array(W * H);
    const was = [foot, footAt];
    if (typeof y === 'function') footAt = y; else { foot = Math.max(0, Math.round(y)); footAt = null; }
    try { draw(); } finally { [foot, footAt] = was; }
  };
  // a house, and a thing that stands in the village (kind: its prop kind)
  const house = (draw) => mark('house', draw);
  const stand = (kind, draw) => mark(LEAFY.has(kind) ? 'trees' : 'built', draw);
  return { px, data, mark, at, house, stand, put: (ctx) => { ctx.putImageData(new ImageData(data, W, H), 0, 0); if (marks) ctx.canvas.kqMarks = marks; if (feet) ctx.canvas.kqFeet = feet; } };
}

/**
 * A village painter's picture: W x (H + above), with px() in the village's own coordinates. Row 0
 * is still the village's top edge; the `above` rows over it (y < 0) are the land beyond the top,
 * painted in the same go so nothing is cut off at the edge (village.js shows them where the view
 * goes past the top). With above 0 it is a plain pixelBuffer.
 */
export function landBuffer(W, H, above = 0) {
  const out = pixelBuffer(W, H + above);
  if (!above) return out;
  // (data is the village's own rows, so a painter that reads its pixels back finds them where it put them)
  return { ...out, px: (x, y, c, w, h) => out.px(x, Math.round(y) + above, c, w, h), at: (y, draw) => out.at(typeof y === 'function' ? (r) => y(r - above) : y, draw), data: out.data.subarray(above * W * 4) };
}

/**
 * The feet of a village's border of trees or crystals that is painted in one go: along the bottom edge
 * they stand past it (in front of whoever comes near); up the sides and along the top nobody is behind them.
 */
export const wallFoot = (H) => (r) => (r > H - 48 ? H : 0);

/**
 * A px() that paints deeper in shade: every solid color it is given goes a share `t` of the way to
 * `shade` first (the rows of forest beyond a village's top edge, darker row by row).
 */
export function deepPx(px, shade, t) {
  const memo = new Map();
  return (x, y, c, w, h) => {
    if (!c) return;
    let d = memo.get(c);
    if (!d) { d = c.length === 7 && c[0] === '#' ? mix(c, shade, t) : c; memo.set(c, d); }
    px(x, y, d, w, h);
  };
}

// ---------- a night sky ----------

const STARS = ['#6f7eb6', '#b9c6ee', '#fff6dc']; // faint, clear, bright
/**
 * A night sky, for the maps that have a sky behind them (the castle, the Wild West): deep blue,
 * paler toward the horizon in dithered bands, stars thinning out low down, and a full moon with a
 * soft ring round it. o: { W, top: its top row, horizon(x): the first row that is not sky in that
 * column, ramp: colors from high up down to the horizon, seed, moon: { x, y, r }, depth: rows
 * from the horizon up to the darkest blue }. A star is one bright pixel alone in the dark, so
 * the village's moving layer can make it flare (ambient.js).
 */
export function nightSkyB(px, o) {
  const { W, top, horizon, ramp, seed = 0, moon = null, depth = 64 } = o;
  const n = ramp.length - 1;
  for (let x = 0; x < W; x += 1) {
    const hz = Math.ceil(horizon(x));
    for (let y = top; y < hz; y += 1) {
      const t = clamp((hz - y) / depth, 0, 1); // 0 at the horizon, 1 high up
      const md = moon ? Math.hypot(x + 0.5 - moon.x, y + 0.5 - moon.y) : Infinity;
      let v = (1 - t) ** 1.7 * n + (vnoise(x, y, 46, seed + 1) - 0.5) * 0.7;
      if (moon && md < moon.r + 9) v += (1 - (md - moon.r) / 9) * 2.2; // the moon's ring: the sky a step or two paler
      v = clamp(v, 0, n);
      const i = Math.min(n - 1, Math.floor(v));
      px(x, y, bayer(x, y) < v - i ? ramp[i + 1] : ramp[i]);
      if (moon && md < moon.r + 5) continue;
      if (h2(x, y, seed + 31) < 0.013 * (0.25 + 0.75 * t)) { const b = h2(x, y, seed + 32); px(x, y, STARS[b < 0.5 ? 0 : b < 0.86 ? 1 : 2]); }
    }
  }
  if (!moon) return;
  // the moon: lit from the upper left, a little shade on its lower right, three pale seas
  const { x: mx, y: my, r } = moon;
  for (let dy = -r; dy <= r; dy += 1) {
    for (let dx = -r; dx <= r; dx += 1) {
      const d = Math.hypot(dx + 0.5, dy + 0.5);
      if (d > r) continue;
      const y = Math.floor(my) + dy; const x = Math.floor(mx) + dx;
      if (y >= Math.ceil(horizon(clamp(x, 0, W - 1)))) continue; // setting behind the hills
      px(x, y, dx + dy > r * 0.8 ? '#d2d5e8' : dx + dy < -r * 0.7 ? '#fffdf0' : '#f6f1dc');
    }
  }
  for (const [dx, dy] of [[-0.3, -0.35], [0.3, 0.1], [-0.15, 0.45], [-0.1, -0.3]]) {
    const x = Math.floor(mx + dx * r); const y = Math.floor(my + dy * r);
    if (y < Math.ceil(horizon(clamp(x, 0, W - 1)))) px(x, y, '#dcdbd6');
  }
}

let smokeNote = null;
/**
 * Runs a village painter with its chimney smoke left out: returns { result, smoke: [{ x, y, small }] },
 * where each curl would have risen from, for the village on the screen to puff for real
 * (ambient.js). With no one listening a painter paints its still curl, as the previews and the
 * games' backdrops want.
 */
export function liveSmoke(paint) {
  const smoke = [];
  const was = smokeNote;
  smokeNote = smoke;
  try { return { result: paint(), smoke }; } finally { smokeNote = was; }
}
/** For a painter: is live smoke wanted instead of a painted curl at this chimney top? Notes the spot if so. */
export function smokeAt(x, y, o = {}) {
  if (!smokeNote) return false;
  smokeNote.push({ x: Math.round(x), y: Math.round(y), small: Boolean(o.small) });
  return true;
}

/**
 * Has a kept picture been wiped? Chrome on the family's Android tablet can drop a canvas kept on
 * the GPU when memory runs short (2026-11-28: at night, with the village's night colors baked,
 * every kept animal picture went blank in the photo train and Little Bakery while freshly drawn
 * things stayed). Pictures are now kept in memory (willReadFrequently) and redrawn if lost.
 */
export function lostCanvas(c) {
  try { if (c.getContext('2d')?.isContextLost?.()) return true; } catch { return true; }
  return Boolean(c.kqKept) && wipedKept(c);
}

/**
 * A kept picture (marked kqKept: keptCanvas, keepMarked) wiped without Chrome saying so: 2026-12-29
 * the village painted itself from kept pictures that had gone blank while isContextLost() said
 * false. The first look notes one pixel that is painted; later looks (at most two a second, so a
 * picture used each frame costs next to nothing) see whether it is still there.
 */
function wipedKept(c) {
  const now = globalThis.performance?.now?.() ?? Date.now();
  if (c.kqSeenAt !== undefined && now - c.kqSeenAt < 500) return false;
  c.kqSeenAt = now;
  if (!c.width || !c.height) return false;
  let g;
  try { g = c.getContext('2d'); } catch { return false; }
  if (!g) return false;
  try {
    if (c.kqSpot === undefined) {
      const d = g.getImageData(0, 0, c.width, c.height).data;
      c.kqSpot = null;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 0) { c.kqSpot = (i - 3) / 4; break; }
      return false;
    }
    if (c.kqSpot === null) return false;
    return g.getImageData(c.kqSpot % c.width, Math.floor(c.kqSpot / c.width), 1, 1).data[3] === 0;
  } catch { return false; }
}
/** Marks a painted canvas as a kept picture, checked by its pixels too (lostCanvas): one painted pixel is noted now. Returns it. */
export function keepMarked(c) {
  if (!c) return c;
  c.kqKept = true; delete c.kqSpot; delete c.kqSeenAt;
  wipedKept(c); // notes the pixel
  return c;
}

/**
 * A canvas for a picture that is kept (cached) and drawn again later: kept in memory, not on the
 * GPU (willReadFrequently), so Chrome on the tablet does not drop it when memory runs short.
 * Check lostCanvas() before using a kept one anyway, and paint it again if it is gone.
 */
export function keptCanvas(w = 0, h = 0) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d', { willReadFrequently: true });
  c.kqKept = true; // checked by its pixels too (lostCanvas)
  return c;
}

/**
 * Watch a canvas on the screen that is painted once (the village's land) and paint it again if it
 * comes up blank. 2026-12-13 the home map's land went blank on Esther's phone for the fourth time
 * while everything drawn each frame stayed: Chrome on Android can drop a big GPU canvas's pixels
 * (all at once, under memory pressure from the whole phone, not from this app's pictures) without
 * telling the page, or tell it only with a contextrestored that comes when nobody repaints. So:
 * a few pixels that were painted are noted, and every few seconds (and whenever the app comes back
 * to the front) they are read again; all gone means the canvas was wiped, and paint() puts it back.
 * Reading a pixel is cheap on a canvas kept in memory (getContext('2d', { willReadFrequently: true })).
 * Returns { note(), check(), stop() }: note() after painting, check() to look now.
 * gone(): called once the watch has stopped, because the screen is gone.
 */
/**
 * Is a picture that is solid all over (a village's land, a room, the garden yard) blank? Nine pixels
 * on a grid across it, all clear, means it was wiped. 2026-12-29 the land came up blank on Esther's
 * phone with every fix before in place: a kept picture can be wiped without Chrome saying it was
 * lost (isContextLost() false), and then the village painted the blank one, photographed it and
 * watched it, all blank. So a solid picture is checked by what it holds, not by what Chrome says.
 */
export function blankPicture(c) {
  if (!c?.width || !c.height) return true;
  let g;
  try { g = c.getContext('2d'); } catch { return true; }
  if (!g) return false; // not a 2D canvas (a WebGL one, an image): nothing to read
  for (const fy of [0.17, 0.5, 0.83]) {
    for (const fx of [0.17, 0.5, 0.83]) {
      try { if (g.getImageData(Math.floor(c.width * fx), Math.floor(c.height * fy), 1, 1).data[3] > 0) return false; } catch { return false; }
    }
  }
  return true;
}
/** A kept picture that is solid all over and was dropped: lost (lostCanvas), or wiped without a word (blankPicture). */
export const lostPicture = (c) => lostCanvas(c) || blankPicture(c);

export function watchPainted(canvases, paint, { every = 2000, alive = () => true, gone = null, solid = false } = {}) {
  const spots = new Map();
  const at = [[0.5, 0.5], [0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]];
  const px = (c, x, y) => { try { return c.getContext('2d').getImageData(x, y, 1, 1).data[3]; } catch { return -1; } };
  const note = () => {
    for (const c of canvases()) {
      if (!c?.width || !c.height) continue;
      spots.set(c, at.map(([fx, fy]) => [Math.floor(c.width * fx), Math.floor(c.height * fy)]).filter(([x, y]) => px(c, x, y) > 0));
    }
  };
  // solid: the canvases are solid all over, so blank is wiped even if it was blank when noted
  const wiped = (c) => { if (solid && blankPicture(c)) return true; const s = spots.get(c); return Boolean(s?.length) && s.every(([x, y]) => px(c, x, y) === 0); };
  let timer = null;
  const stop = () => {
    clearInterval(timer); timer = null;
    document.removeEventListener('visibilitychange', onFront);
    globalThis.removeEventListener?.('pageshow', onFront);
    globalThis.removeEventListener?.('focus', onFront);
    gone?.();
  };
  const check = () => {
    if (!alive()) { stop(); return false; }
    if (document.visibilityState === 'hidden') return false;
    const cs = canvases().filter(Boolean);
    if (cs.some(lostCanvas)) return false; // Chrome is still getting it back: contextrestored, or the next look
    if (!cs.some(wiped)) return false;
    paint();
    note();
    return true;
  };
  function onFront() { if (document.visibilityState !== 'hidden') check(); }
  timer = setInterval(check, every);
  document.addEventListener('visibilitychange', onFront);
  globalThis.addEventListener?.('pageshow', onFront);
  globalThis.addEventListener?.('focus', onFront);
  return { note, check, stop };
}

// the photos' files (blob URLs), by the <img> showing each: let go once the img leaves the page
const photoUrls = new Map();
function photoOf(c, img) {
  if (blankPicture(c)) return; // never a photo of a wiped picture over a good one
  c.toBlob?.((blob) => {
    for (const [el, url] of photoUrls) if (!el.isConnected) { URL.revokeObjectURL(url); photoUrls.delete(el); }
    if (!blob || !img.isConnected) return;
    const url = URL.createObjectURL(blob);
    const old = photoUrls.get(img);
    photoUrls.set(img, url);
    img.onload = () => { if (old) URL.revokeObjectURL(old); };
    img.src = url;
  });
}

/**
 * Keep a big picture painted once on the screen (the village's land, a room, the garden yard)
 * showing whatever Chrome on the phone does to it. 2026-12-16 the Craft House and then the village
 * went blank on Esther's phone with the pixel watch already in place: the canvases most likely
 * kept their pixels while the screen lost them. So, for each canvas:
 *   - a photo of it (an <img class="kq-photo">, its file taken with toBlob) lies right under it:
 *     an image is the picture Chrome always brings back by itself, so it shows when the canvas doesn't;
 *   - it is painted again when its pixels are found wiped (watchPainted), on contextrestored, and
 *     whenever the app comes back to the front, whatever its pixels say.
 * items: [{ c: canvas, place: CSS for the photo's box (left, top, width, height, z-index) }].
 * paint(): paints them all again. alive(): false once the screen is gone.
 * Returns { snap() }: call after painting something new on them, to take the photos again.
 */
export function keepShown(items, paint, { alive = () => true, every = 2000 } = {}) {
  const shots = items.filter((i) => i.c).map(({ c, place }) => {
    const img = document.createElement('img');
    img.className = 'kq-photo';
    img.alt = ''; img.draggable = false; img.decoding = 'sync';
    img.setAttribute('aria-hidden', 'true');
    img.style.cssText = `position:absolute;${place}`;
    c.before(img);
    return { c, img };
  });
  const snap = () => { for (const s of shots) photoOf(s.c, s.img); };
  // the listener below goes with the watch: left on the page, each one kept its whole old screen in
  // memory (the village: 11 MB of canvases for every redraw) until the app next went to the back
  const gone = () => document.removeEventListener('visibilitychange', onFront);
  const watch = watchPainted(() => shots.map((s) => s.c), () => { paint(); snap(); }, { alive, every, gone, solid: true });
  const again = () => { if (!alive()) return; paint(); watch.note(); snap(); };
  for (const s of shots) s.c.addEventListener('contextrestored', again);
  const onFront = () => {
    if (!alive()) gone();
    else if (document.visibilityState === 'visible') { paint(); watch.note(); snap(); }
  };
  document.addEventListener('visibilitychange', onFront);
  watch.note();
  snap();
  watch.check(); // blank from the start (painted from a wiped kept picture): painted again now
  return { snap, again };
}
