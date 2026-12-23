// A fake camera for the page scanner's tests (js/pagescan.js). printPage() prints a Craft
// House sheet into pixels and lets a "robot colorist" color it the way a kid might: flat
// color with scribble texture, some of it over the lines, a part left white, a name scrawled
// in the box, a snack drawn. shoot() then photographs it lying on a cluttered table: tilted,
// turned, lit unevenly with a soft shadow edge and a yellow indoor cast, blurred, noisy, with
// a shiny spot that can sit somewhere else in every frame. Everything is seeded, and shoot()
// also says where any point of the page truly landed, so the tests can measure the scan.
import { rasterSheet, spacesOf, SHEET, ART, MARKERS, STRIP, boxesFor } from '../../js/craftpage.js';
import { distTo, flattenPath, fillPolys } from '../../js/pathkit.js';
import { rng, vnoise, h2, hexRgb } from '../../js/pixelkit.js';

const K = 0.5523;
const oval = (cx, cy, rx, ry) => `M ${cx - rx} ${cy} C ${cx - rx} ${cy - K * ry} ${cx - K * rx} ${cy - ry} ${cx} ${cy - ry} C ${cx + K * rx} ${cy - ry} ${cx + rx} ${cy - K * ry} ${cx + rx} ${cy} C ${cx + rx} ${cy + K * ry} ${cx + K * rx} ${cy + ry} ${cx} ${cy + ry} C ${cx - K * rx} ${cy + ry} ${cx - rx} ${cy + K * ry} ${cx - rx} ${cy} Z`;
const pill = (x, y, w, h, r) => `M ${x + r} ${y} L ${x + w - r} ${y} Q ${x + w} ${y} ${x + w} ${y + r} L ${x + w} ${y + h - r} Q ${x + w} ${y + h} ${x + w - r} ${y + h} L ${x + r} ${y + h} Q ${x} ${y + h} ${x} ${y + h - r} L ${x} ${y + r} Q ${x} ${y} ${x + r} ${y} Z`;

/** A stand-in animal made of overlapping ovals and rounded legs, for tests that should not depend on the real line art. */
export { oval, pill };
export const CRITTER = {
  id: 'test-critter', n: 7, name: 'Round critter', kind: 'animal', fact: 'A round critter is made of ovals.', size: 'm', moves: 'walk',
  parts: [
    { id: 'tail', role: 'tail', z: 1, d: oval(52, 112, 24, 11), pivot: [70, 112] },
    { id: 'leg-bf', role: 'leg-bf', z: 1, d: pill(62, 138, 13, 52, 5), pivot: [68.5, 144] },
    { id: 'leg-ff', role: 'leg-ff', z: 1, d: pill(112, 138, 13, 52, 5), pivot: [118.5, 144] },
    { id: 'body', role: 'body', z: 2, d: oval(108, 125, 52, 30), pivot: [108, 125] },
    { id: 'leg-bn', role: 'leg-bn', z: 3, d: pill(78, 136, 15, 54, 6), pivot: [85.5, 142] },
    { id: 'leg-fn', role: 'leg-fn', z: 3, d: pill(128, 136, 15, 54, 6), pivot: [135.5, 142] },
    { id: 'head', role: 'head', z: 4, d: oval(158, 95, 24, 24), pivot: [150, 105] },
  ],
  lines: [{ d: oval(166, 90, 2.4, 2.4), w: 1.0, on: 'head' }, { d: 'M 166 104 Q 173 109 179 102', w: 1.0, on: 'head' }],
  fills: [],
  guides: [{ d: 'M 90 100 Q 96 125 90 150', w: 0.5, on: 'body' }, { d: 'M 112 97 Q 118 125 112 153', w: 0.5, on: 'body' }],
  eyes: [[166, 90]], feet: 190,
};

/** How the robot colors CRITTER: crayon body, yellow head, a light pencil tail, and one leg left white. */
export const PLAN = {
  seed: 5, over: 1, name: true, snack: true,
  colors: { body: '#e07b28', head: '#f2d83b', tail: { c: '#8f8f8f', cover: 0.45, kind: 'pencil' }, 'leg-fn': '#7b4a2b', 'leg-ff': { c: '#3568c9', kind: 'marker' }, 'leg-bf': '#3f9a4c' },
};

const KINDS = { crayon: { cover: 0.93, rough: 0.3, pitch: 1.8 }, marker: { cover: 0.98, rough: 0.07, pitch: 3 }, pencil: { cover: 0.8, rough: 0.5, pitch: 1 } };
const WHITE = 0.955; const BLACK = 0.17;   // paper and printed black, as a camera sees them (0..1)
const PS = 4;                               // page pixels per millimetre
const TO_LIN = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const lin = (v) => TO_LIN[Math.max(0, Math.min(255, Math.round(v * 255)))];
const TO_SRGB = Float32Array.from({ length: 4097 }, (_, i) => { const v = i / 4096; return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); });
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const LIGHT = [0.75, 0.75, 0.7]; const DARK = [0.04, 0.04, 0.06];

/**
 * Prints a template and colors it. plan: { seed, over (how far color strays over the lines,
 * 0 for none), colors: { partId: '#hex' | { c, cover, kind } }, patches: { patchId: same },
 * paint: [{ part, d, fill, kind }], shapes on a part colored in place of its own color, a later one over an earlier,
 * spaces: [same as a color], every space between a fine page's lines its own color from the list in turn,
 * back (a color for the whole background),
 * name, snack (draw in the boxes), flip: [strip cells to spoil], streaks: { at, pitch, w, gap }
 * (a printer short of ink in one nozzle: light lines across the sheet, w mm thick, every pitch
 * mm from at mm down, each missing gap of the ink, 0..1) }. Returns the page as
 * pictures at three sizes plus what was truly painted: truth[partId] is the part's average
 * color with paper as 255; with plan.spaces, spaces says for each space what color it got.
 */
export function printPage(t, plan = {}) {
  const hi = rasterSheet(t, PS * 2); const w = hi.w >> 1; const h = hi.h >> 1; const n = w * h;
  const ink = new Float32Array(n); const soft = new Float32Array(n); const words = new Float32Array(n); const part = new Uint8Array(n); const box = new Uint8Array(n);
  for (let y = 0, i = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1, i += 1) {
      for (let k = 0; k < 4; k += 1) { const v = hi.ink[(2 * y + (k >> 1)) * hi.w + 2 * x + (k & 1)]; if (v === 1) ink[i] += 0.25; else if (v === 2) soft[i] += 0.25; else if (v === 3) words[i] += 0.25; }
      part[i] = hi.part[2 * y * hi.w + 2 * x]; box[i] = hi.box[2 * y * hi.w + 2 * x];
    }
  }
  for (const c of plan.flip || []) {   // spoil a strip cell: a dark one goes white, a white one dark
    const x0 = Math.round((STRIP.x + c * STRIP.cell) * PS); const y0 = Math.round(STRIP.y * PS); const m = Math.round(STRIP.cell * PS);
    const to = ink[(y0 + (m >> 1)) * w + x0 + (m >> 1)] > 0.5 ? 0 : 1;
    for (let y = y0; y < y0 + m; y += 1) for (let x = x0; x < x0 + m; x += 1) ink[y * w + x] = to;
  }
  if (plan.streaks) {   // each pixel row loses ink for the share of it a streak covers
    const { at = 0, pitch = 1e9, w: sw = 0.4, gap = 0.7 } = plan.streaks;
    for (let y = 0; y < h; y += 1) {
      const y0 = y / PS; const y1 = (y + 1) / PS; let cov = 0;
      for (let k = Math.floor((y0 - at - sw) / pitch); at + k * pitch <= y1; k += 1) { const a = at + k * pitch; cov += Math.max(0, Math.min(y1, a + sw) - Math.max(y0, a)); }
      const keep = 1 - gap * Math.min(1, cov * PS);
      if (keep < 1) for (let x = 0, i = y * w; x < w; x += 1, i += 1) { ink[i] *= keep; words[i] *= keep; }
    }
  }
  const rgb = new Float32Array(n * 3).fill(WHITE); const seed = plan.seed || 1; const over = plan.over ?? 1;
  // one coat of color over the pixels `reach` allows; colors multiply, as real markers and crayons do
  const coat = (spec, k, reach, [bx0, by0, bx1, by1] = [ART.x - 4, ART.y - 4, ART.x + ART.w + 4, ART.y + ART.h + 4]) => {
    const o = typeof spec === 'string' ? { c: spec } : spec; const kind = KINDS[o.kind || 'crayon']; const cover = o.cover ?? kind.cover;
    const [r, g, b] = hexRgb(o.c).map((v) => v / 255); const ang = h2(k, 3, seed) * 3.14; const ca = Math.cos(ang); const sa = Math.sin(ang);
    for (let y = Math.floor(by0 * PS); y < by1 * PS; y += 1) {
      for (let x = Math.floor(bx0 * PS); x < bx1 * PS; x += 1) {
        const i = y * w + x;
        if (!reach(i, x, y)) continue;
        const mx = x / PS; const my = y / PS;
        const stripe = 0.5 + 0.5 * Math.sin((((mx * ca + my * sa) / kind.pitch) + 2.5 * vnoise(mx, my, 7, seed + k)) * 6.2832);
        const a = cover * (1 - kind.rough * (0.55 * (1 - stripe) + 0.45 * vnoise(mx, my, 0.6, seed + k + 50)));
        rgb[3 * i] *= 1 + a * (r - 1); rgb[3 * i + 1] *= 1 + a * (g - 1); rgb[3 * i + 2] *= 1 + a * (b - 1);
      }
    }
  };
  if (plan.back) coat(plan.back, 60, (i) => !part[i], [ART.x - 1.5, ART.y - 1.5, ART.x + ART.w + 1.5, ART.y + ART.h + 1.5]);   // the whole background, as some kids do
  // shapes painted on the parts: which one (1 and up) each pixel shows
  const on = new Uint8Array(n);
  (plan.paint || []).slice(0, 254).forEach((q, k) => {
    const one = new Uint8Array(n); const at = t.parts.findIndex((p) => p.id === q.part) + 1; fillPolys(one, w, h, flattenPath(q.d), 1, { s: PS, x: 0, y: 0 });
    for (let i = 0; i < n; i += 1) if (one[i] && part[i] === at) on[i] = k + 1;
  });
  let spaces = null;
  if (plan.spaces) {
    const q = spacesOf(hi); const list = plan.spaces; spaces = q.area.map((a, i) => (i ? list[(i * 7) % list.length] : null));
    list.forEach((spec, c) => { const mine = new Uint8Array(n); for (let y = 0, i = 0; y < h; y += 1) for (let x = 0; x < w; x += 1, i += 1) { const id = q.of[2 * y * hi.w + 2 * x]; if (id && (id * 7) % list.length === c) mine[i] = 1; } coat(spec, 200 + c, (i) => mine[i]); });
  }
  t.parts.forEach((p, k) => {
    const spec = plan.colors && plan.colors[p.id]; if (!spec) return;
    const mask = new Uint8Array(n); for (let i = 0; i < n; i += 1) mask[i] = part[i] === k + 1 && !on[i] ? 1 : 0;
    const far = over ? distTo(mask, w, h) : null;
    coat(spec, k, (i, x, y) => mask[i] || (over && far[i] / PS < over * Math.max(0, 5 * vnoise(x / PS, y / PS, 10, seed + 90 + k) - 2.4)));
  });
  (plan.paint || []).slice(0, 254).forEach((q, k) => {
    const [x0, y0, x1, y1] = (() => { const pts = flattenPath(q.d).flatMap((f) => f.pts); const xs = pts.filter((v, i) => !(i & 1)); const ys = pts.filter((v, i) => i & 1); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; })();
    coat({ c: q.fill, kind: q.kind || 'marker' }, 100 + k, (i) => on[i] === k + 1, [Math.max(0, x0 - 1), Math.max(0, y0 - 1), x1 + 1, y1 + 1]);
  });
  (t.patches || []).forEach((p, k) => { const spec = plan.patches && plan.patches[p.id]; if (spec) coat(spec, k, (i) => box[i] === 10 + k); });
  const boxes = boxesFor(t);
  if (plan.snack && boxes.snack) {
    const [bx, by, bw, bh] = boxes.snack; const cx = bx + bw / 2; const cy = by + bh / 2 + 2;
    coat('#d63a2f', 70, (i, x, y) => Math.hypot(x / PS - cx, y / PS - cy) < 9, [bx, by, bx + bw, by + bh]);
    coat('#4aa34a', 71, (i, x, y) => Math.hypot(x / PS - cx - 4, y / PS - cy + 11) < 3.5, [bx, by, bx + bw, by + bh]);
  }
  if (plan.name && boxes.name) {   // a wavy scrawl, stamped as dots along its path
    const [bx, by, bw, bh] = boxes.name; const mark = new Float32Array(n);
    for (let s = 0; s <= 1; s += 0.0004) {
      const px = (bx + 7 + s * (bw - 14)) * PS; const py = (by + bh / 2 + 5 * Math.sin(s * 44) * (0.55 + 0.45 * Math.sin(s * 9)) + 1.5 * Math.cos(s * 13)) * PS;
      for (let y = Math.floor(py - 2); y <= py + 2; y += 1) for (let x = Math.floor(px - 2); x <= px + 2; x += 1) { const a = clamp(2.1 - Math.hypot(x + 0.5 - px, y + 0.5 - py), 0, 1); if (a > mark[y * w + x]) mark[y * w + x] = a; }
    }
    for (let i = 0; i < n; i += 1) if (mark[i]) { const m = 1 - 0.75 * mark[i]; rgb[3 * i] *= m; rgb[3 * i + 1] *= m; rgb[3 * i + 2] *= m; }
  }
  // what was painted, measured before the print goes on top: each part's inside, a millimetre clear of any line
  const lines = new Uint8Array(n); for (let i = 0; i < n; i += 1) lines[i] = ink[i] > 0 || soft[i] > 0 ? 1 : 0;
  const clear = distTo(lines, w, h); const sums = t.parts.map(() => [0, 0, 0, 0]);
  for (let i = 0; i < n; i += 1) if (part[i] && clear[i] >= PS) { const s = sums[part[i] - 1]; s[0] += rgb[3 * i]; s[1] += rgb[3 * i + 1]; s[2] += rgb[3 * i + 2]; s[3] += 1; }
  const truth = {}; t.parts.forEach((p, k) => { truth[p.id] = sums[k].slice(0, 3).map((v) => (255 * v) / (sums[k][3] * WHITE)); });
  const patches = {};
  (t.patches || []).forEach((p, k) => {
    const s = [0, 0, 0, 0];
    for (let y = Math.ceil((p.y + 3) * PS); y < (p.y + p.h - 3) * PS; y += 1) for (let x = Math.ceil((p.x + 3) * PS); x < (p.x + p.w - 3) * PS; x += 1) { const i = y * w + x; s[0] += rgb[3 * i]; s[1] += rgb[3 * i + 1]; s[2] += rgb[3 * i + 2]; s[3] += 1; }
    patches[p.id] = s.slice(0, 3).map((v) => (255 * v) / (s[3] * WHITE));
  });
  for (let y = 0, i = 0; y < h; y += 1) {   // the print: grey guides, speckled stand-in words, black ink
    for (let x = 0; x < w; x += 1, i += 1) {
      let m = 1 - 0.35 * soft[i];
      if (words[i] && h2(Math.floor(x / 3.5), Math.floor(y / 3.5), 9) > 0.45) m *= 1 - 0.8 * words[i];
      m *= 1 - ink[i];
      const k = ink[i] * BLACK;
      rgb[3 * i] = rgb[3 * i] * m + k; rgb[3 * i + 1] = rgb[3 * i + 1] * m + k; rgb[3 * i + 2] = rgb[3 * i + 2] * m + k;
    }
  }
  // kept in linear light at full, half and quarter size, so a far-away camera does not see jagged lines
  for (let i = 0; i < rgb.length; i += 1) rgb[i] = lin(rgb[i]);
  const levels = [{ w, h, s: PS, px: rgb }];
  for (let l = 1; l < 3; l += 1) {
    const a = levels[l - 1]; const b = { w: a.w >> 1, h: a.h >> 1, s: a.s / 2 }; b.px = new Float32Array(b.w * b.h * 3);
    for (let y = 0; y < b.h; y += 1) for (let x = 0; x < b.w; x += 1) for (let c = 0; c < 3; c += 1) { const j = (2 * y * a.w + 2 * x) * 3 + c; b.px[(y * b.w + x) * 3 + c] = (a.px[j] + a.px[j + 3] + a.px[j + a.w * 3] + a.px[j + a.w * 3 + 3]) / 4; }
    levels.push(b);
  }
  return { template: t, levels, truth, patches, spaces };
}

// The camera: where each point of the page lands for a pose. Returns the 3 x 3 map from page millimetres to frame pixels.
function pose(W, H, o) {
  const f = 0.8 * Math.max(W, H); const rad = Math.PI / 180; const th = (o.tilt || 0) * rad; const ph = (o.tiltDir ?? 35) * rad; const ro = (o.rot || 0) * rad;
  const c = Math.cos(th); const s = Math.sin(th); const ax = Math.cos(ph); const ay = Math.sin(ph); const cr = Math.cos(ro); const sr = Math.sin(ro);
  const T = [[c + ax * ax * (1 - c), ax * ay * (1 - c), ay * s], [ax * ay * (1 - c), c + ay * ay * (1 - c), -ax * s], [-ay * s, ax * s, c]];
  const R = T.map((r) => [r[0] * cr + r[1] * sr, -r[0] * sr + r[1] * cr]);   // the first two columns of tilt times turn
  const cx = (W - 1) / 2; const cy = (H - 1) / 2; let Z = 400; let tx = 0; let ty = 0; let M = null;
  const [sx, sy] = o.shift || [0, 0];
  for (let pass = 0; pass < 8; pass += 1) {
    const t = [0, 1, 2].map((k) => -R[k][0] * SHEET.w / 2 - R[k][1] * SHEET.h / 2 + [tx, ty, Z][k]);
    M = [f * R[0][0] + cx * R[2][0], f * R[0][1] + cx * R[2][1], f * t[0] + cx * t[2], f * R[1][0] + cy * R[2][0], f * R[1][1] + cy * R[2][1], f * t[1] + cy * t[2], R[2][0], R[2][1], t[2]];
    let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
    for (const [X, Y] of [[0, 0], [SHEET.w, 0], [SHEET.w, SHEET.h], [0, SHEET.h]]) { const d = M[6] * X + M[7] * Y + M[8]; const x = (M[0] * X + M[1] * Y + M[2]) / d; const y = (M[3] * X + M[4] * Y + M[5]) / d; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    Z *= Math.max((x1 - x0) / W, (y1 - y0) / H) / (o.fill || 0.8);
    tx -= (((x0 + x1) / 2 - cx - (sx * (W - (x1 - x0))) / 2) * Z) / f; ty -= (((y0 + y1) / 2 - cy - (sy * (H - (y1 - y0))) / 2) * Z) / f;
  }
  return M;
}
const inverse = (m) => {
  const [a, b, c, d, e, f, g, h, i] = m; const A = e * i - f * h; const B = -(d * i - f * g); const C = d * h - e * g; const det = a * A + b * B + c * C;
  return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, -(a * f - c * d) / det, C / det, -(a * h - b * g) / det, (a * e - b * d) / det];
};

/**
 * Photographs a printed page. o: { size: [w, h], fill (how much of the frame the page spans,
 * 0..1), tilt, tiltDir, rot (degrees), shift: [x, y] (-1..1, off centre), seed, blur (pixels),
 * smear: [x, y] (pixels the hand moved while the shutter was open), noise (grey levels), bend (lens bulge, 0.01 is 1% at the frame's corner), light: { level,
 * grad, shadow, cast: [r, g, b] }, glare: { x, y, r, a } in page millimetres, cover: a marker
 * id or 'strip' hidden under a thumb, clutter (false for a bare table), decoy (a look-alike
 * square on the table), grain (true: floorboards with a fine strong grain), fabric (true, or
 * { pitch (dots apart, in marker squares), dot (a dot's size, as a share of that), turn (the
 * weave's angle), at: [x, y] (a point on its edge, as shares of the frame), dir (which way it
 * lies from there, degrees) }: a dark woven cushion under and beside the page), absent (true: the table with no page on it), curl (mm: a sheet whose
 * top edge bows up, highest right of the middle, falling off toward the bottom) }. Returns { data (RGBA), width, height, at(x, y) }: at() gives the
 * frame pixel where page point (x, y) truly is.
 */
export function shoot(page, o = {}) {
  const [W, H] = o.size || [1280, 720]; const n = W * H; const M = pose(W, H, o); const inv = inverse(M); const seed = o.seed || 1; const rand = rng(seed);
  const L = { level: 0.72, grad: 0.35, shadow: 0.3, cast: [1, 0.88, 0.62], ...o.light };
  const cx = (W - 1) / 2; const cy = (H - 1) / 2; const half = Math.hypot(W, H) / 2; const bend = o.bend || 0;
  const px = new Float32Array(n * 3);
  // the table: wood with a grain, then things lying about
  for (let y = 0, i = 0; y < H; y += 1) for (let x = 0; x < W; x += 1, i += 1) { const g = 0.8 + 0.2 * Math.sin(x * 0.045 + 4 * Math.sin(y * 0.011) + seed); px[3 * i] = 0.2 * g; px[3 * i + 1] = 0.125 * g; px[3 * i + 2] = 0.07 * g; }
  const spot = (X, Y) => { const d = M[6] * X + M[7] * Y + M[8]; return [(M[0] * X + M[1] * Y + M[2]) / d, (M[3] * X + M[4] * Y + M[5]) / d]; };
  const unit = (Math.hypot(spot(SHEET.w, 0)[0] - spot(0, 0)[0], spot(SHEET.w, 0)[1] - spot(0, 0)[1]) / SHEET.w) * 2.5;   // about how many pixels one square of a marker spans
  const put = (x0, y0, x1, y1, fn) => { for (let y = Math.max(0, Math.floor(y0)); y < Math.min(H, y1); y += 1) for (let x = Math.max(0, Math.floor(x0)); x < Math.min(W, x1); x += 1) { const c = fn(x, y); if (c) { px[3 * (y * W + x)] = c[0]; px[3 * (y * W + x) + 1] = c[1]; px[3 * (y * W + x) + 2] = c[2]; } } };
  if (o.clutter !== false) {
    for (let k = 0; k < 14; k += 1) {
      const x = rand() * W; const y = rand() * H; const a = (0.03 + rand() * 0.14) * W; const b = (0.02 + rand() * 0.1) * W; const col = [rand() * 0.8, rand() * 0.8, rand() * 0.8]; const kind = k % 4;
      if (kind === 0) put(x, y, x + a, y + b, () => col);                                                                  // a book
      else if (kind === 1) put(x - b, y - b, x + b, y + b, (u, v) => (Math.hypot(u - x, v - y) < b ? col : null));         // a cup
      else if (kind === 2) put(x, y, x + a, y + b, (u) => (Math.floor((u - x) / 5) % 2 ? LIGHT : DARK));   // a striped mat
      else put(x, y, x + a * 1.5, y + 0.012 * W, () => [0.1 + col[0], 0.1 + col[1], 0.1]);                                 // a crayon
    }
  }
  if (o.grain) {   // floorboards: a fine, strong grain that wanders, with a dark seam between boards
    const board = 0.11 * W; const fine = Math.max(1.6, 0.9 * unit);
    put(0, 0, W, H, (x, y) => {
      const k = Math.floor(x / board); const v = y + 37 * k; const wob = 3 * vnoise(x / 40, v / 300, 1, seed + k);
      const g = Math.abs(x - k * board) < 0.0025 * W ? 0.25 : 0.55 + 0.45 * Math.sin(((x + 9 * Math.sin(v * 0.012 + k)) / fine + wob) * 6.2832) * (0.4 + 0.6 * vnoise(x / 25, v / 200, 1, seed + 7));
      return [0.3 * g, 0.17 * g, 0.09 * g];
    });
  }
  if (o.fabric) {   // a dark woven cushion: rows of light dots on charcoal, every other row half a step along
    const F = { pitch: 1.1, dot: 0.6, turn: 12, at: [0.6, 0.5], dir: 35, ...(o.fabric === true ? {} : o.fabric) };
    const p = F.pitch * unit; const ta = F.turn * Math.PI / 180; const ca = Math.cos(ta) / p; const sa = Math.sin(ta) / p;
    const da = F.dir * Math.PI / 180; const nx = Math.cos(da); const ny = Math.sin(da); const ex = F.at[0] * W; const ey = F.at[1] * H;
    put(0, 0, W, H, (x, y) => {
      const far = (x - ex) * nx + (y - ey) * ny + 6 * Math.sin(((x - ex) * ny - (y - ey) * nx) * 0.01);   // the cushion's edge, a little wavy
      if (far < 0) return null;
      const v = -x * sa + y * ca; const row = Math.round(v); const u = x * ca + y * sa + (row & 1 ? 0.5 : 0); const col = Math.round(u);
      const r = Math.hypot((u - col) / (0.5 * F.dot), (v - row) / (0.6 * F.dot)); const lit = clamp((1 - r) * 2.5, 0, 1) * (0.55 + 0.45 * h2(col, row, seed));
      const g = 0.035 + 0.2 * lit;
      return [g, g, 1.05 * g];
    });
  }
  if (o.decoy) {   // a square with the markers' own pattern, where no marker should be
    const m = 0.006 * W; const x0 = 0.03 * W; const y0 = 0.12 * H;
    put(x0 - m, y0 - m, x0 + 8 * m, y0 + 8 * m, (u, v) => { const r = Math.max(Math.abs(u - x0 - 3.5 * m), Math.abs(v - y0 - 3.5 * m)) / m; return r < 1.5 || (r >= 2.5 && r < 3.5) ? DARK : LIGHT; });
  }
  // the page, sampled from the print at the size nearest the camera's
  const corner = [[0, 0], [SHEET.w, 0], [SHEET.w, SHEET.h], [0, SHEET.h]].map(([X, Y]) => { const d = M[6] * X + M[7] * Y + M[8]; return [(M[0] * X + M[1] * Y + M[2]) / d, (M[3] * X + M[4] * Y + M[5]) / d]; });
  const scale = Math.hypot(corner[1][0] - corner[0][0], corner[1][1] - corner[0][1]) / SHEET.w;
  const lev = page.levels[scale * 2 < PS ? (scale * 4 < PS ? 2 : 1) : 0];
  const thumb = o.cover && (o.cover === 'strip' ? { x: SHEET.w / 2, y: STRIP.y - 4, rx: 30, ry: 16 } : (() => { const m = MARKERS.find((k) => k.id === o.cover); return { x: m.x + (m.x < 60 ? -5 : m.x > 150 ? 5 : 0), y: m.y + (m.id === 'mid' ? 6 : m.y < 60 ? -5 : 5), rx: 17, ry: 19 }; })());
  const pad = 20 + half * Math.abs(bend) * 2;
  const bx0 = Math.max(0, Math.floor(Math.min(...corner.map((p) => p[0])) - pad)); const bx1 = Math.min(W, Math.ceil(Math.max(...corner.map((p) => p[0])) + pad));
  const by0 = Math.max(0, Math.floor(Math.min(...corner.map((p) => p[1])) - pad)); const by1 = Math.min(H, Math.ceil(Math.max(...corner.map((p) => p[1])) + pad));
  const G = o.glare; const glare = new Float32Array(G ? n : 0);
  for (let y = o.absent ? by1 : by0; y < by1; y += 1) {
    for (let x = bx0; x < bx1; x += 1) {
      let ux = x; let uy = y;
      if (bend) { const k = 1 + (bend * ((x - cx) ** 2 + (y - cy) ** 2)) / (half * half); ux = cx + (x - cx) * k; uy = cy + (y - cy) * k; }
      const d = inv[6] * ux + inv[7] * uy + inv[8]; const X = (inv[0] * ux + inv[1] * uy + inv[2]) / d; let Y = (inv[3] * ux + inv[4] * uy + inv[5]) / d;
      if (X < 0 || Y < 0 || X >= SHEET.w || Y >= SHEET.h) continue;
      if (o.curl) Y += o.curl * Math.max(0, 1 - ((X - 0.6 * SHEET.w) / 90) ** 2) * Math.exp(-Y / 30);   // the paper near the top seen this much higher
      if (Y >= SHEET.h) continue;
      const i = 3 * (y * W + x);
      if (thumb && ((X - thumb.x) / thumb.rx) ** 2 + ((Y - thumb.y) / thumb.ry) ** 2 < 1) { px[i] = 0.5; px[i + 1] = 0.3; px[i + 2] = 0.2; continue; }
      const fx = clamp(X * lev.s - 0.5, 0, lev.w - 1.001); const fy = clamp(Y * lev.s - 0.5, 0, lev.h - 1.001); const ix = Math.floor(fx); const iy = Math.floor(fy); const tx = fx - ix; const ty = fy - iy;
      const j = 3 * (iy * lev.w + ix); const r = lev.w * 3; const P = lev.px;
      for (let c = 0; c < 3; c += 1) px[i + c] = (P[j + c] * (1 - tx) + P[j + 3 + c] * tx) * (1 - ty) + (P[j + r + c] * (1 - tx) + P[j + r + 3 + c] * tx) * ty;
      if (G) glare[y * W + x] = (G.a ?? 1.3) * Math.exp(-((X - G.x) ** 2 + (Y - G.y) ** 2) / (2 * G.r * G.r));
    }
  }
  // the light: brighter toward one corner, a soft shadow edge across the frame, a color cast, a little haze
  const ga = 0.9 + seed; const gx = Math.cos(ga); const gy = Math.sin(ga); const sa = 2.3 + seed * 1.7; const nx = Math.cos(sa); const ny = Math.sin(sa); const softW = 0.05 * W;
  const out = new Float32Array(n * 3);
  for (let y = 0, i = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1, i += 1) {
      const g = 0.5 + ((x / W - 0.5) * gx + (y / H - 0.5) * gy) / 1.42;
      const e = clamp(((x - 0.47 * W) * nx + (y - 0.52 * H) * ny) / softW, -1, 1); const sh = 0.5 + 0.25 * e * (3 - e * e);
      const light = L.level * (1 - L.grad * g) * (1 - L.shadow * sh);
      for (let c = 0; c < 3; c += 1) out[3 * i + c] = TO_SRGB[Math.round(4096 * clamp((px[3 * i + c] * light + (G ? glare[i] : 0)) * L.cast[c] + 0.006, 0, 1))];
    }
  }
  // the lens and the sensor: a blur, then noise
  const sig = o.blur ?? 0.9; const R = Math.ceil(sig * 2.2); const kern = new Float32Array(2 * R + 1); let ks = 0;
  for (let k = -R; k <= R; k += 1) { kern[k + R] = Math.exp(-(k * k) / (2 * sig * sig + 1e-9)); ks += kern[k + R]; }
  for (let k = 0; k < kern.length; k += 1) kern[k] /= ks;
  if (sig > 0) {   // across, then down; the frame's outermost pixels are left as they are
    const tmp = Float32Array.from(out);
    for (const [src, dst, step] of [[out, tmp, 3], [tmp, out, 3 * W]]) {
      for (let y = step === 3 ? 0 : R; y < (step === 3 ? H : H - R); y += 1) {
        for (let i = (y * W + (step === 3 ? R : 0)) * 3, end = (y * W + (step === 3 ? W - R : W)) * 3; i < end; i += 1) {
          let v = 0;
          for (let k = -R; k <= R; k += 1) v += kern[k + R] * src[i + k * step];
          dst[i] = v;
        }
      }
    }
  }
  if (o.smear) {   // a moving hand: every pixel becomes the mean along the way moved (the frame's rim is left as it is)
    const [mx, my] = o.smear; const k = Math.ceil(Math.hypot(mx, my)) + 1; const pad = Math.ceil(Math.max(Math.abs(mx), Math.abs(my)) / 2) + 1; const src = Float32Array.from(out);
    for (let y = pad; y < H - pad; y += 1) {
      for (let x = pad; x < W - pad; x += 1) {
        let r = 0; let g = 0; let b = 0;
        for (let q = 0; q < k; q += 1) { const t = q / (k - 1) - 0.5; const j = 3 * (Math.round(y + t * my) * W + Math.round(x + t * mx)); r += src[j]; g += src[j + 1]; b += src[j + 2]; }
        const i = 3 * (y * W + x); out[i] = r / k; out[i + 1] = g / k; out[i + 2] = b / k;
      }
    }
  }
  const data = new Uint8ClampedArray(n * 4); const noise = o.noise ?? 2.5; let state = (seed * 7919 + 13) | 0;
  for (let i = 0; i < n; i += 1) {
    for (let c = 0; c < 3; c += 1) {
      let u = 0; for (let k = 0; k < 3; k += 1) { state = (Math.imul(state, 1664525) + 1013904223) | 0; u += (state >>> 8) / 16777216; }
      data[4 * i + c] = out[3 * i + c] + (u - 1.5) * 2 * noise;
    }
    data[4 * i + 3] = 255;
  }
  const at = (X, Y) => {
    const d = M[6] * X + M[7] * Y + M[8]; const ux = (M[0] * X + M[1] * Y + M[2]) / d; const uy = (M[3] * X + M[4] * Y + M[5]) / d;
    let x = ux; let y = uy;
    for (let k = 0; k < 8 && bend; k += 1) { const q = 1 + (bend * ((x - cx) ** 2 + (y - cy) ** 2)) / (half * half); x = cx + (ux - cx) / q; y = cy + (uy - cy) / q; }
    return [x, y];
  };
  return { data, width: W, height: H, at, scale };
}
