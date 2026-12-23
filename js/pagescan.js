// Page scan: turns camera frames of a printed Craft House page (js/craftpage.js) into a
// small pixel animal. It finds the five square markers, works out how the page is tilted and
// which way up it is, reads the page number strip, nudges the flattened picture onto the
// template's printed lines, evens out the light, takes the middle value of a few frames so a
// shiny spot drops out, then takes the kid's colors from inside each part, shrinks them to a
// sprite of up to 15 colors (32 for a fine page) and packs that for storing. A page's parts overlap, and paper holds
// color only for the part on top: each part is read where it shows, the printed lines and solid
// black shapes are read past, and what a part in front hides is left for the puppet to paint
// in from the part's own colors (js/craftrig.js). track() is the quick version for the live
// camera view; scanPage() is the whole thing. Pure functions on typed arrays, no DOM.
// Frame pixels are counted from the centre of the top-left pixel; page points are millimetres.
import { SHEET, FRAME, MARKERS, MOD, STRIP, WORK, INK, PAPER, stripNumber, sheetItems, rasterSheet, spacesOf, partMasks, boxesFor } from './craftpage.js';
import { flattenPath, distTo } from './pathkit.js';

const now = () => performance.now();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** What to tell the kid while the camera looks for the page (track().hint). */
export const HINTS = {
  none: 'Point the camera at your page.',
  page: 'Show the whole page, with all its black squares.',
  dark: 'Too dark. Find more light.',
  back: 'Move back a little.',
  closer: 'Move a little closer.',
  flat: 'Hold the tablet flat over the page.',
  still: 'Hold still...',
  number: 'Lay the page flat and hold still.',
  ready: 'Got it!',
};
/** What a finished scan may want to say (scanPage().warnings). */
export const WARNINGS = {
  glare: 'Too shiny in places. Tilt the tablet a little and try again.',
  dark: 'It was quite dark. More light gives truer colors.',
  blank: 'Most of it is still white. Bring it to life anyway?',
  page: 'That is a different page from the one you picked.',
  number: 'The page number strip could not be read.',
  frames: 'Some of the pictures were no good and were left out.',
  hidden: 'One black square was hidden.',
};

// ---------- step 1: find the markers ----------

/** A grey copy of an RGBA frame, shrunk by a whole factor f (each grey pixel is the mean of f x f): { data, w, h, f }. */
export function toGrey(rgba, w, h, f = 1) {
  const gw = Math.floor(w / f); const gh = Math.floor(h / f); const g = new Uint8Array(gw * gh);
  if (f === 1) { for (let i = 0, j = 0; i < g.length; i += 1, j += 4) g[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8; return { data: g, w: gw, h: gh, f }; }
  const div = 256 * f * f;
  for (let y = 0, i = 0; y < gh; y += 1) {
    for (let x = 0; x < gw; x += 1, i += 1) {
      let s = 0;
      for (let v = 0; v < f; v += 1) { let j = ((y * f + v) * w + x * f) * 4; for (let u = 0; u < f; u += 1, j += 4) s += rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29; }
      g[i] = s / div;
    }
  }
  return { data: g, w: gw, h: gh, f };
}

let STEPS = new Int16Array(0);        // scratch: brightness steps along one line
let ROWS = new Int16Array(0);         // scratch: rows added up
const HIST_G = new Uint32Array(256); const HIST_N = new Uint32Array(511);   // scratch: grey levels, and pixels off their neighbours
const HIT = new Float64Array(2);      // what cross() found: the pattern's centre and the width of one square

// Looks along a row (or a column) through (x, y), which should be inside a marker's middle
// square, for the six edges of dark, light, dark, light, dark, and checks their spacing is
// 1:1:3:1:1. Edges are the strongest brightness steps, placed to a fraction of a pixel, so
// blur and uneven light do not shift them. Fills HIT and returns true when it is a marker.
function cross(g, w, h, x, y, along, m) {
  const len = along ? w : h; const c0 = Math.round(along ? x : y); const k = Math.round(along ? y : x);
  if (k < 0 || k >= (along ? h : w)) return false;
  const reach = Math.ceil(m * 5.5) + 3; const lo = Math.max(1, c0 - reach); const hi = Math.min(len - 2, c0 + reach); const n = hi - lo + 1;
  if (n < 10 || c0 <= lo || c0 >= hi) return false;
  const step = along ? 1 : w; const base = along ? k * w : k; const D = STEPS;
  let top = 0;
  for (let i = 0; i < n; i += 1) { const d = g[base + (lo + i + 1) * step] - g[base + (lo + i - 1) * step]; D[i] = d; if (d > top) top = d; else if (-d > top) top = -d; }
  if (top < 10) return false;
  const T = top * 0.3; let at = c0 - lo;
  const edge = (dir, sign) => {   // the next step of that sign, walking from `at`
    let i = at;
    while (i > 0 && i < n - 1 && D[i] * sign < T) i += dir;
    if (i <= 0 || i >= n - 1) return NaN;
    while (i + dir > 0 && i + dir < n - 1 && D[i + dir] * sign > D[i] * sign) i += dir;
    at = i + dir;
    const a = D[i - 1] * sign; const b = D[i] * sign; const c = D[i + 1] * sign; const bend = a - 2 * b + c;
    return lo + i + (bend < 0 ? (0.5 * (a - c)) / bend : 0);
  };
  const e2 = edge(-1, -1); const e1 = edge(-1, 1); const e0 = edge(-1, -1);
  at = c0 - lo;
  const e3 = edge(1, 1); const e4 = edge(1, -1); const e5 = edge(1, 1);
  const mm = (e5 - e0) / 7; const tol = mm * 0.5 + 0.4;
  if (!(mm > 1.2) || Math.abs(e1 - e0 - mm) > tol || Math.abs(e2 - e1 - mm) > tol || Math.abs(e4 - e3 - mm) > tol || Math.abs(e5 - e4 - mm) > tol || Math.abs(e3 - e2 - 3 * mm) > 2 * tol) return false;
  HIT[0] = (e0 + e1 + e2 + e3 + e4 + e5) / 6; HIT[1] = mm;
  return true;
}

let LINE = new Int16Array(0);         // scratch: five lines side by side added up
const UNIT = 20;                      // what slopes() gives for a brightness climbing one grey level a pixel

// The slope of the brightness along a stretch of a row (or a column): n pixels from index p,
// `step` apart, into D. It is taken over five lines side by side (`side` apart) and five
// pixels along, so sensor noise mostly cancels. Returns the steepest slope met.
function slopes(g, p, step, side, n, D) {
  const L = LINE; let top = 0;
  for (let i = 0, q = p - 2 * step; i < n + 4; i += 1, q += step) L[i] = g[q - 2 * side] + g[q - side] + g[q] + g[q + side] + g[q + 2 * side];
  for (let i = 0; i < n; i += 1) { const d = L[i + 4] - L[i] + 2 * (L[i + 3] - L[i + 1]); D[i] = d; if (d > top) top = d; else if (-d > top) top = -d; }
  return top;
}

// Are six turns of the slope spaced like a marker's edges? Blur pushes the outer pair out (to
// 4.6 squares from the middle, from 3.5) and pulls the inner pair in (to 0.7, from 1.5), but
// the two let-ups between stay 2.5 squares out, so the square's width u is measured from
// those. `slack` is how far off (pixels) a turn may be placed.
function spaced(e0, e1, e2, e3, e4, e5, slack) {
  const u = (e4 - e1) / 5; const c = (e1 + e4) / 2; const t = 0.25 * u + slack;
  const a = c - e0; const b = e5 - c; const p = c - e2; const q = e3 - c;
  return u > 1.2 && a > 3.5 * u - t && a < 4.6 * u + t && b > 3.5 * u - t && b < 4.6 * u + t && p > 0.7 * u - t && p < 1.5 * u + t && q > 0.7 * u - t && q < 1.5 * u + t && Math.abs(a - b) < 2 * t && Math.abs(p - q) < 2 * t;
}

// cross() for a marker out of focus or smeared by a moving hand. A blurred light ring is no
// longer a bump between two dips, only a shelf on the way down to the dark middle, so the
// brightness steps on its two sides never change sign. What is left of the six edges is the
// rhythm of the slope: steepest down, a let-up, steep down again, then the same climbing out.
// This walks out from the middle over those six turns of the slope, each counted once the
// slope has come back from it by a share of the strongest slope on the line, and checks their
// spacing with spaced().
function softCross(g, w, h, x, y, along, m) {
  const len = along ? w : h; const c0 = Math.round(along ? x : y); const k = Math.round(along ? y : x);
  if (k < 2 || k >= (along ? h : w) - 2) return false;
  const reach = Math.ceil(m * 5.5) + 4; const lo = Math.max(2, c0 - reach); const hi = Math.min(len - 3, c0 + reach); const n = hi - lo + 1;
  if (n < 12 || c0 <= lo || c0 >= hi) return false;
  const step = along ? 1 : w; const D = STEPS;
  const top = slopes(g, (along ? k * w : k) + lo * step, step, along ? w : 1, n, D);
  if (top < 5 * UNIT) return false;
  const P = Math.max(SOFT_P * UNIT, top * 0.08); const need = top * 0.2; let at = c0 - lo; let ok = true;
  const peak = (dir, sign, real) => {   // the next peak of sign * slope, walking from `at`
    let i = at; let best = i; let bv = D[i] * sign;
    for (i += dir; i >= 0 && i < n; i += dir) { const v = D[i] * sign; if (v > bv) { bv = v; best = i; } else if (v < bv - P) break; }
    if (i < 0 || i >= n || best <= 0 || best >= n - 1 || (real && bv < need)) { ok = false; return NaN; }
    at = i;
    const a = D[best - 1] * sign; const c = D[best + 1] * sign; const bend = a - 2 * bv + c;
    return lo + best + (bend < 0 ? (0.5 * (a - c)) / bend : 0);
  };
  const e2 = peak(-1, -1, true); const e1 = ok ? peak(-1, 1, false) : NaN; const e0 = ok ? peak(-1, -1, true) : NaN;
  at = c0 - lo;
  const e3 = ok ? peak(1, 1, true) : NaN; const e4 = ok ? peak(1, -1, false) : NaN; const e5 = ok ? peak(1, 1, true) : NaN;
  if (!ok || !spaced(e0, e1, e2, e3, e4, e5, 0.4)) return false;
  HIT[0] = (e0 + e1 + e2 + e3 + e4 + e5) / 6; HIT[1] = (e4 - e1) / 5;
  return true;
}

// A marker's centre to a fraction of a pixel: the pattern's middle on several rows and
// several columns through the middle square, each set fitted with a line (the square may be
// turned), and the two lines crossed.
function refine(g, w, h, k) {
  const look = k.soft ? softCross : cross;
  for (let pass = 0; pass < 2; pass += 1) {
    const r = Math.max(1, Math.round(0.9 * Math.min(k.mx, k.my))); const fit = [null, null];
    for (let along = 0; along < 2; along += 1) {
      let n = 0; let st = 0; let stt = 0; let sc = 0; let stc = 0; let sm = 0;
      for (let o = -r; o <= r; o += 1) {
        const ok = along ? look(g, w, h, k.x, Math.round(k.y) + o, true, k.mx) : look(g, w, h, Math.round(k.x) + o, k.y, false, k.my);
        if (!ok) continue;
        const t = along ? Math.round(k.y) + o - k.y : Math.round(k.x) + o - k.x;
        n += 1; st += t; stt += t * t; sc += HIT[0]; stc += t * HIT[0]; sm += HIT[1];
      }
      if (n < 2) return;
      const den = n * stt - st * st; const slope = n > 2 && den > 1e-9 ? (n * stc - st * sc) / den : 0;
      fit[along] = [(sc - slope * st) / n, slope, sm / n];
    }
    const [ax, bx, mx] = fit[1]; const [ay, by, my] = fit[0];   // x = ax + bx (y - k.y), y = ay + by (x - k.x)
    const x = (ax + bx * (ay - by * k.x - k.y)) / (1 - bx * by);
    k.y = ay + by * (x - k.x); k.x = x; k.mx = mx; k.my = my;
  }
}

// Is this place shaded like a blurred marker? The middle must be clearly darker than the paper
// past the dark ring on all four sides (by `gap` grey levels), and the place where the two
// rings meet must lie between the two. Each is the mean of 3 x 3 pixels.
function shaded(g, w, h, x, y, mx, my, gap) {
  const at3 = (px, py) => { const u = Math.round(px); const v = Math.round(py); if (u < 1 || v < 1 || u > w - 2 || v > h - 2) return -1e6; const i = v * w + u; return (g[i - w - 1] + g[i - w] + g[i - w + 1] + g[i - 1] + g[i] + g[i + 1] + g[i + w - 1] + g[i + w] + g[i + w + 1]) / 9; };
  const c = at3(x, y);
  for (let k = 0; k < 4; k += 1) {
    const dx = k === 0 ? mx : k === 1 ? -mx : 0; const dy = k === 2 ? my : k === 3 ? -my : 0;
    const paper = at3(x + 4.8 * dx, y + 4.8 * dy) - c; const rings = at3(x + 2.5 * dx, y + 2.5 * dy) - c;
    if (!(paper >= gap) || rings < 0.12 * paper || rings > 0.88 * paper) return false;
  }
  return true;
}

// Where marked() looks, in squares from a marker's centre along its own sides: 9 places in
// the dark middle, 16 round the light ring (its corners last), 12 on the dark ring, and 12 on
// the paper just outside, three a side. Worked out for a marker turned by 0, 15, ... 75
// degrees (a square looks the same every quarter turn); a turned marker's squares measure
// wider along a row, by one over the cosine of the turn from the nearest upright.
const LOOKS = (() => {
  const pts = [];
  for (const b of [-0.8, 0, 0.8]) for (const a of [-0.8, 0, 0.8]) pts.push(a, b);
  for (const [r, t] of [[2, 1.2], [3, 1.5], [4.4, 2]]) {
    for (const o of [-t, 0, t]) pts.push(r, o); for (const o of [-t, 0, t]) pts.push(-r, o); for (const o of [-t, 0, t]) pts.push(o, r); for (const o of [-t, 0, t]) pts.push(o, -r);
    if (r === 2) pts.push(1.9, 1.9, -1.9, 1.9, 1.9, -1.9, -1.9, -1.9);
  }
  return [0, 15, 30, 45, 60, 75].map((deg) => {
    const th = (deg * Math.PI) / 180; const c = Math.cos(th); const sn = Math.sin(th); const k = Math.max(Math.abs(c), Math.abs(sn)); const out = new Float32Array(pts.length);
    for (let i = 0; i < pts.length; i += 2) { out[i] = (pts[i] * c - pts[i + 1] * sn) * k; out[i + 1] = (pts[i] * sn + pts[i + 1] * c) * k; }
    return out;
  });
})();
const SEEN = new Float64Array(49);    // scratch: what marked() saw at each place
const MARKED = 0.12;                  // the least marked() may say of a marker; a blurred one must reach MARKED_SOFT
const MARKED_SOFT = 0.15;

// How surely is the square at (x, y) a marker and not a patch of something patterned (a woven
// cushion's dots line up like a marker's edges along a row and a column, but not all over)?
// A marker's middle is dark all through, its light ring light all the way round, its dark
// ring dark, and there is paper past it on at least three sides. Each is judged against the
// step d from the middle's mean to the light ring's mean: the answer is the worst of how far
// below halfway the middle's second lightest place is, how far above halfway the light ring's
// second darkest, how far under the light ring the dark ring's third lightest, and how far
// over the dark ring the second darkest side of paper, in shares of d (0.5 would be a perfect
// middle and ring), for whichever turn of the marker reads best. A blurred marker's dark ring
// has melted into its light one, so there (`soft`) it is not asked for. Below zero is no marker.
function marked(g, w, h, x, y, mx, my, soft) {
  let best = -1;
  for (const L of LOOKS) {
    const V = SEEN; let ok = true;
    for (let i = 0; i < 49; i += 1) {
      const u = Math.round(x + L[2 * i] * mx); const v = Math.round(y + L[2 * i + 1] * my);
      if (u < 0 || v < 0 || u >= w || v >= h) { if (i < 37) { ok = false; break; } V[i] = -1; } else V[i] = g[v * w + u];
    }
    if (!ok) continue;
    let C = 0; let c1 = -1; let c2 = -1;
    for (let i = 0; i < 9; i += 1) { const v = V[i]; C += v; if (v > c1) { c2 = c1; c1 = v; } else if (v > c2) c2 = v; }
    C /= 9;
    let R = 0; let r1 = 256; let r2 = 256;
    for (let i = 9; i < 25; i += 1) { const v = V[i]; R += v; if (v < r1) { r2 = r1; r1 = v; } else if (v < r2) r2 = v; }
    R /= 16; const d = R - C; const half = C + 0.5 * d;
    if (!(d > 0) || c2 >= half || r2 <= half) continue;
    let O = 0; let o1 = -1; let o2 = -1; let o3 = -1;
    for (let i = 25; i < 37; i += 1) { const v = V[i]; O += v; if (v > o1) { o3 = o2; o2 = o1; o1 = v; } else if (v > o2) { o3 = o2; o2 = v; } else if (v > o3) o3 = v; }
    O /= 12;
    let p1 = 1e9; let p2 = 1e9;
    for (let k = 0; k < 4; k += 1) { const i = 37 + 3 * k; const v = V[i] < 0 || V[i + 1] < 0 || V[i + 2] < 0 ? -1e6 : (V[i] + V[i + 1] + V[i + 2]) / 3; if (v < p1) { p2 = p1; p1 = v; } else if (v < p2) p2 = v; }
    const sc = Math.min((half - c2) / d, (r2 - half) / d, soft ? (p2 - O) / d - 0.05 : Math.min((R - o3) / d, (p2 - O) / d));
    if (sc > best) best = sc;
  }
  return best;
}

const SOFT_P = 1.5;                     // softCross: the least a slope must come back (grey levels a pixel) for a turn to count
const NEED = 5;                       // a page has five markers

// The second, slower look for markers too blurred for brightness steps (see softCross): along
// every row it follows the slope's turns, a turn counting once the slope has come back from
// it by P, and tries each run of six turns that reads steep down, let-up, steep down, steep
// up, let-up, steep up with a marker's spacing. Adds what it confirms to `found`.
function softRows(g, w, h, T, found, near) {
  const P = Math.round(UNIT * clamp(T * 0.14, 1.5, 5)); const real = UNIT * T * 0.15; const e = new Float64Array(6); const ev = new Float64Array(6);
  const V = ROWS.fill(0, 0, w);   // five rows added up, kept up to date from row to row
  for (let y = 0; y < 4; y += 1) for (let x = 0, o = y * w; x < w; x += 1) V[x] += g[o + x];
  for (let y = 2; y < h - 2; y += 1) {
    const o = (y + 2) * w; const gone = y > 2 ? o - 5 * w : -1;
    if (gone < 0) for (let x = 0; x < w; x += 1) V[x] += g[o + x]; else for (let x = 0; x < w; x += 1) V[x] += g[o + x] - g[gone + x];
    let dir = 1; let bv = -1000000; let bx = 2; let turns = 0; let v1 = V[0]; let v2 = V[1]; let v3 = V[2]; let v4 = V[3];
    for (let x = 2; x < w - 2; x += 1) {
      const v5 = V[x + 2]; const v = dir > 0 ? v5 - v1 + 2 * (v4 - v2) : v1 - v5 + 2 * (v2 - v4); v1 = v2; v2 = v3; v3 = v4; v4 = v5;
      if (v > bv) { bv = v; bx = x; continue; }
      if (v >= bv - P) continue;
      // the slope has turned at bx; keep the last six turns
      e[0] = e[1]; e[1] = e[2]; e[2] = e[3]; e[3] = e[4]; e[4] = e[5]; e[5] = bx;
      ev[0] = ev[1]; ev[1] = ev[2]; ev[2] = ev[3]; ev[3] = ev[4]; ev[4] = ev[5]; ev[5] = bv * dir; turns += 1;
      if (dir > 0 && turns >= 6 && ev[5] >= real && ev[3] >= real && ev[2] <= -real && ev[0] <= -real) {
        const m = (e[4] - e[1]) / 5;
        // even stripes fit that spacing too, but a let-up that is a real climb belongs to a sharp marker, whose dark middle is wide
        if (m >= 1.3 && m < w / 30 && (ev[1] < -0.5 * ev[0] || e[3] - e[2] > 2.3 * m) && spaced(e[0], e[1], e[2], e[3], e[4], e[5], 0.8)) {
          const cx = (e[2] + e[3]) / 2; const old = near(cx, y);
          if (old) old.hits += 1;
          else if (softCross(g, w, h, cx, y, false, m)) {
            const cy = HIT[0]; const my = HIT[1];
            if (softCross(g, w, h, cx, cy, true, my) && HIT[1] < 2 * my && my < 2 * HIT[1] && shaded(g, w, h, HIT[0], cy, HIT[1], my, 2.5 * T)) {
              const twin = near(HIT[0], cy);
              if (twin) twin.hits += 1; else if (marked(g, w, h, HIT[0], cy, HIT[1], my, true) >= MARKED_SOFT) found.push({ x: HIT[0], y: cy, mx: HIT[1], my, hits: 1, soft: true });
            }
          }
        }
      }
      dir = -dir; bv = -v; bx = x;
    }
  }
}

// The first, quick look for markers: along every row it follows the brightness steps past T,
// and tries each run of six that reads dark, light, dark, light, dark with a marker's spacing
// (1:1:3:1:1), then checks the place along a column (cross) and all over (marked). Adds what
// it confirms to `found`, and counts another sighting of one already there.
function sharpRows(g, w, h, T, found, near) {
  const e = new Float64Array(6);
  for (let y = 1; y < h - 1; y += 1) {
    const o = y * w; let alt = 0; let last = 0; let rs = 0; let rp = 0; let rv = 0;
    for (let x = 1; x < w; x += 1) {
      const d = x < w - 1 ? g[o + x + 1] - g[o + x - 1] : 0;
      const s = d >= T ? 1 : d <= -T ? -1 : 0;
      if (s === rs) { if (s !== 0 && d * s > rv) { rv = d * s; rp = x; } continue; }
      if (rs !== 0) {   // one edge just ended at rp; keep the last six
        alt = rs !== last ? alt + 1 : 1; last = rs;
        e[0] = e[1]; e[1] = e[2]; e[2] = e[3]; e[3] = e[4]; e[4] = e[5]; e[5] = rp;
        if (rs > 0 && alt >= 6) {
          const m = (e[5] - e[0]) / 7; const tol = 0.6 * m + 0.8;
          if (m >= 1.3 && m < w / 30 && Math.abs(e[1] - e[0] - m) <= tol && Math.abs(e[2] - e[1] - m) <= tol && Math.abs(e[4] - e[3] - m) <= tol && Math.abs(e[5] - e[4] - m) <= tol && Math.abs(e[3] - e[2] - 3 * m) <= 2 * tol) {
            const cx = (e[2] + e[3]) / 2; const old = near(cx, y);
            if (old) old.hits += 1;
            else if (cross(g, w, h, cx, y, false, m)) {
              const cy = HIT[0]; const my = HIT[1];
              if (cross(g, w, h, cx, cy, true, my) && HIT[1] < 2 * my && my < 2 * HIT[1]) {
                const twin = near(HIT[0], cy);
                if (twin) twin.hits += 1; else if (marked(g, w, h, HIT[0], cy, HIT[1], my, false) >= MARKED) found.push({ x: HIT[0], y: cy, mx: HIT[1], my, hits: 1 });
              }
            }
          }
        }
      }
      rs = s; rp = x; rv = d * s;
    }
  }
}

/**
 * The square markers in a grey picture: [{ x, y, mx, my, hits }], best first. (x, y) is a
 * marker's centre, mx and my the width of one of its seven squares measured along a row and
 * along a column. Works on anything from about 2 pixels a square up, and on a picture blurred
 * by about as much as one of those squares is wide (such a marker also carries soft: true,
 * and its squares measure a little wide). A marker is always confirmed along a row and a column,
 * and then all over (marked()), so a patterned cloth or floor does not pass for one. When the
 * page is not all found, it looks again on a copy with thin light streaks closed, as a printer
 * short of ink leaves through the squares; a marker only seen there carries streak: true.
 * A noisy picture (dim live video) is smoothed first, as much as its noise asks for. What comes
 * back is always inside the picture, square-ish, and of a size with the others.
 */
export function findMarkers(g, w, h) {
  if (STEPS.length < Math.max(w, h) + 8) { STEPS = new Int16Array(Math.max(w, h) + 8); ROWS = new Int16Array(STEPS.length); LINE = new Int16Array(STEPS.length); }
  // how big a brightness step counts as an edge: a share of the picture's own contrast
  const hist = HIST_G.fill(0); const rough = HIST_N.fill(0); let count = 0;
  for (let y = 2; y < h; y += 7) for (let x = 2, i = y * w + 2; x < w - 1; x += 7, i += 7) { hist[g[i]] += 1; rough[Math.abs(g[i - 1] - 2 * g[i] + g[i + 1])] += 1; count += 1; }
  let lo = 0; let hi = 255;
  for (let s = 0; lo < 255 && s + hist[lo] < count * 0.05; lo += 1) s += hist[lo];
  for (let s = 0; hi > 0 && s + hist[hi] < count * 0.05; hi -= 1) s += hist[hi];
  const T = clamp((hi - lo) * 0.12, 7, 28);
  // the sensor's noise, from how far a pixel stands off the mean of its two neighbours (the
  // middle such distance; a pixel on a line or an edge does not move it). Noise that could
  // pass for an edge is smoothed away first, more of it with a wider smoothing.
  let med = 0; for (let s = rough[0]; med < 510 && s < count * 0.5; s += rough[med]) med += 1;
  const noise = (med + 0.5) / 1.65; const wide = noise * NOISY * 0.375 > T;
  if (noise * NOISY > T) g = smooth(g, w, h, wide);
  const found = [];
  const near = (x, y) => { for (const k of found) if (Math.abs(x - k.x) < 1.8 * k.mx && Math.abs(y - k.y) < 1.8 * k.my) return k; return null; };
  sharpRows(g, w, h, T, found, near);
  // a sharp picture shows all five this way; when it does not, look again the way that reads blurred ones
  const sure = () => { let n = 0; for (const k of found) if (k.hits >= 2) { found[n] = k; n += 1; } found.length = n; return n; };
  if (sure() < NEED) softRows(g, w, h, T, found, near);   // a place seen only once the first way gets its second chance there
  // still short: look once more on a copy with thin light streaks closed (a printer that skipped a line of ink)
  let o = null;
  if (sure() < NEED) {
    const m = middleSize(found) || (0.8 * Math.min(w, h)) / (SHEET.w / MOD);   // none seen: a page across most of the picture's short side
    if (!(m < STREAK_MIN)) {
      o = closeStreaks(g, w, h, streakSpan(m)); const had = new Set(found);
      sharpRows(o, w, h, T, found, near);
      for (const k of found) if (!had.has(k)) k.streak = true;
    }
  }
  const out = found.filter((k) => k.hits >= 2).sort((a, b) => b.hits - a.hits).slice(0, 8);
  for (const k of out) {
    // once there is a copy without streaks, a sharp marker is placed on it: one found the first way
    // may have had a streak through it that pulled its middle off
    const { x, y, mx, my } = k; refine(o && (k.streak || !k.soft) ? o : g, w, h, k);
    // a fit that ran off (two nearly parallel lines crossed) is not kept
    if (!(Math.abs(k.x - x) < 2 * mx && Math.abs(k.y - y) < 2 * my && k.mx > 0.5 * mx && k.mx < 2 * mx && k.my > 0.5 * my && k.my < 2 * my)) { k.x = x; k.y = y; k.mx = mx; k.my = my; }
  }
  return alike(out.filter((k) => k.x >= 0 && k.y >= 0 && k.x <= w - 1 && k.y <= h - 1 && k.mx > 0 && k.my > 0 && k.mx < 2 * k.my && k.my < 2 * k.mx));
}

const NOISY = 5;                      // noise this many times smaller than an edge's step never passes for one
let SOFT = new Uint8Array(0); let SOFT_T = new Uint16Array(0);   // scratch: the smoothed picture

// A copy of the picture with each pixel the weighted mean of its neighbours: 1 2 1 across and
// down, or 1 4 6 4 1 when `wide`. The outermost pixels are copied as they are.
function smooth(g, w, h, wide) {
  if (SOFT.length < w * h) { SOFT = new Uint8Array(w * h); SOFT_T = new Uint16Array(w * h); }
  const t = SOFT_T; const out = SOFT; const n = w * h;
  if (wide) {
    for (let i = 2; i < n - 2; i += 1) t[i] = g[i - 2] + g[i + 2] + 4 * (g[i - 1] + g[i + 1]) + 6 * g[i];
    for (let y = 0; y < h; y += 1) { const o = y * w; t[o] = 16 * g[o]; t[o + 1] = 16 * g[o + 1]; t[o + w - 2] = 16 * g[o + w - 2]; t[o + w - 1] = 16 * g[o + w - 1]; }
    const w2 = 2 * w;
    for (let i = w2; i < n - w2; i += 1) out[i] = (t[i - w2] + t[i + w2] + 4 * (t[i - w] + t[i + w]) + 6 * t[i] + 128) >> 8;
    for (let i = 0; i < w2; i += 1) { out[i] = g[i]; out[n - 1 - i] = g[n - 1 - i]; }
  } else {
    for (let i = 1; i < n - 1; i += 1) t[i] = g[i - 1] + g[i + 1] + 2 * g[i];
    for (let y = 0; y < h; y += 1) { const o = y * w; t[o] = 4 * g[o]; t[o + w - 1] = 4 * g[o + w - 1]; }
    for (let i = w; i < n - w; i += 1) out[i] = (t[i - w] + t[i + w] + 2 * t[i] + 8) >> 4;
    for (let i = 0; i < w; i += 1) { out[i] = g[i]; out[n - 1 - i] = g[n - 1 - i]; }
  }
  return out.length === n ? out : out.subarray(0, n);
}

// A printer whose head is short of ink in one place leaves thin light streaks across the
// sheet. One through a marker cuts its dark middle (or its dark ring) in two, so the marker no
// longer reads 1:1:3:1:1 across the streak, and its middle is no longer dark all through. On a
// copy where each pixel is the lightest of the darkest within a span (a grey "opening": the
// darkest over the span, then the lightest over it) light lines narrower than the span are
// gone, while the light ring, a whole square wide, and every dark shape keep their size and
// place. The span is a little under half a marker's square (a streak is often a fifth of one,
// and the camera's blur widens it), odd, and never under 3 pixels.
let OPEN = new Uint8Array(0); let OPEN_T = new Uint8Array(0);   // scratch: the copy, and one pass of it
const STREAK_MIN = 3;   // markers this small (pixels a square) are too fine for the copy: their light ring would go too
const streakSpan = (m) => Math.max(3, 2 * Math.floor(0.225 * m) + 1);

// The middle size (pixels a square, the narrower way) of the markers seen on two rows or more, or 0 for none.
function middleSize(det) {
  const sizes = []; for (const k of det) if (k.hits >= 2) sizes.push(Math.min(k.mx, k.my));
  sizes.sort((a, b) => a - b);
  return sizes.length ? sizes[(sizes.length - 1) >> 1] : 0;
}

// The darkest (Min) or lightest (Max) of each pixel and its two neighbours along a row (Row) or
// down a column (Col), from src into dst. At the picture's edge the pixel stands in for the
// missing neighbour. Kept to four plain loops without branches (d >> 31 is -1 when d < 0, so
// b + (d & (d >> 31)) is the smaller of a and b for d = a - b): a paper's grain makes which
// neighbour is darker a coin toss, and a branch on it makes them several times slower.
function rowMin(src, dst, w, h) {
  for (let y = 0; y < h; y += 1) {
    const o = y * w; let a = src[o]; let b = a;
    for (let x = 0; x < w - 1; x += 1) { const c = src[o + x + 1]; let d = a - b; const m = b + (d & (d >> 31)); d = m - c; dst[o + x] = c + (d & (d >> 31)); a = b; b = c; }
    const d = a - b; dst[o + w - 1] = b + (d & (d >> 31));
  }
}
function rowMax(src, dst, w, h) {
  for (let y = 0; y < h; y += 1) {
    const o = y * w; let a = src[o]; let b = a;
    for (let x = 0; x < w - 1; x += 1) { const c = src[o + x + 1]; let d = a - b; const m = a - (d & (d >> 31)); d = m - c; dst[o + x] = m - (d & (d >> 31)); a = b; b = c; }
    const d = a - b; dst[o + w - 1] = a - (d & (d >> 31));
  }
}
function colMin(src, dst, w, h) {
  const n = w * h;
  for (let i = 0; i < w; i += 1) { const d = src[i] - src[i + w]; dst[i] = src[i + w] + (d & (d >> 31)); }
  for (let i = w; i < n - w; i += 1) { const c = src[i + w]; let d = src[i - w] - src[i]; const m = src[i] + (d & (d >> 31)); d = m - c; dst[i] = c + (d & (d >> 31)); }
  for (let i = n - w; i < n; i += 1) { const d = src[i] - src[i - w]; dst[i] = src[i - w] + (d & (d >> 31)); }
}
function colMax(src, dst, w, h) {
  const n = w * h;
  for (let i = 0; i < w; i += 1) { const d = src[i] - src[i + w]; dst[i] = src[i] - (d & (d >> 31)); }
  for (let i = w; i < n - w; i += 1) { const c = src[i + w]; let d = src[i - w] - src[i]; const m = src[i - w] - (d & (d >> 31)); d = m - c; dst[i] = m - (d & (d >> 31)); }
  for (let i = n - w; i < n; i += 1) { const d = src[i] - src[i - w]; dst[i] = src[i] - (d & (d >> 31)); }
}

// The copy of the picture with light lines narrower than k pixels closed (see above).
function closeStreaks(g, w, h, k) {
  const n = w * h; if (OPEN.length < n) { OPEN = new Uint8Array(n); OPEN_T = new Uint8Array(n); }
  const o = OPEN.length === n ? OPEN : OPEN.subarray(0, n); const t = OPEN_T.length === n ? OPEN_T : OPEN_T.subarray(0, n); const r = k >> 1;
  // a span of 2r + 1 is r spans of 3 one after another
  rowMin(g, t, w, h); colMin(t, o, w, h);
  for (let i = 1; i < r; i += 1) { rowMin(o, t, w, h); colMin(t, o, w, h); }
  for (let i = 0; i < r; i += 1) { rowMax(o, t, w, h); colMax(t, o, w, h); }
  return o;
}

// A page's five markers are printed the same size, and a camera that sees the whole page sees
// them within about twice of one another. Of the squares found, keeps those whose size sits
// with the most others (each counting for how often it was seen), in the order given.
function alike(det) {
  if (det.length < 3) return det;
  let best = -1; let bw = -1;
  for (let i = 0; i < det.length; i += 1) {
    const s = det[i].mx * det[i].my; let wt = 0;
    for (const k of det) { const r = (k.mx * k.my) / s; if (r > 1 / ALIKE && r < ALIKE) wt += Math.min(k.hits, 6); }
    if (wt > bw) { bw = wt; best = i; }
  }
  const s = det[best].mx * det[best].my;
  return det.filter((k) => { const r = (k.mx * k.my) / s; return r > 1 / ALIKE && r < ALIKE; });
}
const ALIKE = 2.6 * 2.6;              // how many times bigger (in area) one of a page's markers may look than another

// ---------- step 2: work out the angle ----------

const EQ = new Float64Array(72); const ROW = new Float64Array(9);

// Solves n equations in place. M holds them as rows of [coefficients..., right side]; the
// answer for unknown i ends up in M[i * (n + 1) + n]. False when they pin nothing down.
function solve(M, n) {
  const W = n + 1;
  for (let c = 0; c < n; c += 1) {
    let p = c; for (let r = c + 1; r < n; r += 1) if (Math.abs(M[r * W + c]) > Math.abs(M[p * W + c])) p = r;
    if (Math.abs(M[p * W + c]) < 1e-11) return false;
    if (p !== c) for (let j = c; j < W; j += 1) { const t = M[c * W + j]; M[c * W + j] = M[p * W + j]; M[p * W + j] = t; }
    const d = M[c * W + c]; for (let j = c; j < W; j += 1) M[c * W + j] /= d;
    for (let r = 0; r < n; r += 1) {
      const f = M[r * W + c];
      if (r !== c && f !== 0) for (let j = c; j < W; j += 1) M[r * W + j] -= f * M[c * W + j];
    }
  }
  return true;
}

/**
 * The perspective map that best takes n points src (page) to dst (frame), flat [x0, y0, ...]
 * arrays: nine numbers H with x' = (H0 x + H1 y + H2) / (H6 x + H7 y + 1) and the same for y'
 * with H3..H5. Four points fit exactly, more are a least-squares fit. Null when the points
 * are no good (three on a line).
 */
export function homography(src, dst, n) {
  const ks = 0.01; const kd = 0.002; EQ.fill(0);
  const add = () => { for (let i = 0; i < 8; i += 1) { const r = ROW[i]; if (r !== 0) for (let j = 0; j < 9; j += 1) EQ[i * 9 + j] += r * ROW[j]; } };
  for (let i = 0; i < n; i += 1) {
    const X = src[2 * i] * ks; const Y = src[2 * i + 1] * ks; const x = dst[2 * i] * kd; const y = dst[2 * i + 1] * kd;
    ROW[0] = X; ROW[1] = Y; ROW[2] = 1; ROW[3] = 0; ROW[4] = 0; ROW[5] = 0; ROW[6] = -x * X; ROW[7] = -x * Y; ROW[8] = x; add();
    ROW[0] = 0; ROW[1] = 0; ROW[2] = 0; ROW[3] = X; ROW[4] = Y; ROW[5] = 1; ROW[6] = -y * X; ROW[7] = -y * Y; ROW[8] = y; add();
  }
  if (!solve(EQ, 8)) return null;
  const v = (i) => EQ[i * 9 + 8]; const q = ks / kd;
  return [v(0) * q, v(1) * q, v(2) / kd, v(3) * q, v(4) * q, v(5) / kd, v(6) * ks, v(7) * ks, 1];
}

const PT = new Float64Array(2);
const map = (H, X, Y) => { const d = H[6] * X + H[7] * Y + H[8]; PT[0] = (H[0] * X + H[1] * Y + H[2]) / d; PT[1] = (H[3] * X + H[4] * Y + H[5]) / d; return d; };
const CORNERS = [0, 0, SHEET.w, 0, SHEET.w, SHEET.h, 0, SHEET.h];
const QUAD = new Float64Array(8);

// Could a camera looking at the front of a flat sheet see it like this? The sheet's corners
// must come out as a sane four-sided shape, clockwise, about the right proportions.
function sane(H) {
  for (let i = 0; i < 4; i += 1) { if (map(H, CORNERS[2 * i], CORNERS[2 * i + 1]) <= 0) return false; QUAD[2 * i] = PT[0]; QUAD[2 * i + 1] = PT[1]; }
  const side = [0, 0, 0, 0];
  for (let i = 0; i < 4; i += 1) {
    const a = 2 * i; const b = 2 * ((i + 1) % 4); const c = 2 * ((i + 2) % 4);
    const ux = QUAD[b] - QUAD[a]; const uy = QUAD[b + 1] - QUAD[a + 1];
    if (ux * (QUAD[c + 1] - QUAD[b + 1]) - uy * (QUAD[c] - QUAD[b]) <= 0) return false;
    side[i] = Math.hypot(ux, uy);
  }
  const [t, r, b, l] = side; const shape = ((t + b) / (l + r)) / (SHEET.w / SHEET.h);
  return t < 2.2 * b && b < 2.2 * t && l < 2.2 * r && r < 2.2 * l && shape > 0.55 && shape < 1.8;
}

// Does a marker look the size and slant this map says it should? Checks the width of the
// marker along a row and along a column against the map's local stretch.
function sized(H, m, k) {
  map(H, m.x + 1, m.y); const ax = PT[0]; const ay = PT[1]; map(H, m.x - 1, m.y); const a1x = (ax - PT[0]) / 2; const a1y = (ay - PT[1]) / 2;
  map(H, m.x, m.y + 1); const bx = PT[0]; const by = PT[1]; map(H, m.x, m.y - 1); const a2x = (bx - PT[0]) / 2; const a2y = (by - PT[1]) / 2;
  const det = a1x * a2y - a1y * a2x; if (det <= 0) return false;
  const wide = (MOD * det) / Math.max(Math.abs(a1y), Math.abs(a2y)); const tall = (MOD * det) / Math.max(Math.abs(a1x), Math.abs(a2x));
  return k.mx > 0.7 * wide && k.mx < 1.42 * wide && k.my > 0.7 * tall && k.my < 1.42 * tall;
}

const at = (g, w, h, x, y) => (x >= 0 && y >= 0 && x <= w - 1 && y <= h - 1 ? g[Math.round(y) * w + Math.round(x)] : -1);

const BEND = 4;        // readStrip: how far (mm) a bent sheet may carry the strip's ends up or down
const BEND_STEP = 0.5;

// The strip read with its left end moved down by a and its right end by b (page mm, the
// cells between moved in proportion): { n, ok, margin }, margin being how clearly the least
// clear cell fell on its side of the cut (1 = as clear as the end cells).
function stripAt(g, w, h, H, a, b) {
  const c = STRIP.cell; const bits = []; const yc = STRIP.y + c / 2; const yw = STRIP.y - 3;
  const cell = (xc, y, r) => { let s = 0; for (let k = 0; k < 5; k += 1) { map(H, xc + (k === 1 ? -r : k === 2 ? r : 0), y + (k === 3 ? -r : k === 4 ? r : 0)); const v = at(g, w, h, PT[0], PT[1]); if (v < 0) return -1; s += v; } return s / 5; };
  const ratio = (i) => { const xc = STRIP.x + (i + 0.5) * c; const dy = a + ((b - a) * (i + 0.5)) / STRIP.cells; const v = cell(xc, yc + dy, c / 4); const white = cell(xc, yw + dy, c / 5); return v < 0 || white <= 0 ? NaN : v / white; };
  const no = { n: null, ok: false, margin: 0 };
  const left = ratio(0); const right = ratio(STRIP.cells - 1); const dark = (left + right) / 2; const cut = (1 + dark) / 2;
  if (!(left < 0.62 && right < 0.62) || !(ratio(-1.2) > cut && ratio(STRIP.cells + 0.2) > cut)) return no;
  let margin = Infinity;
  for (let i = 0; i < STRIP.cells; i += 1) { const r = ratio(i); if (Number.isNaN(r)) return no; bits.push(r < cut ? 1 : 0); margin = Math.min(margin, Math.abs(r - cut) / (cut - dark)); }
  const n = stripNumber(bits);
  return { n, ok: n !== null, margin };
}

/**
 * Step 4: reads the page number strip through a page-to-picture map. Returns { n, ok }: ok
 * means the strip was really there (dark end cells, paper beside it) and its check bits
 * agree; n is the number, or null. A wrong check is never guessed at. With bent true (for a
 * map all five markers agree on) a strip that does not read where the map puts it is looked
 * for up to BEND mm above and below, each end on its own, as on a sheet that curls: the
 * clearest read wins, and only when a second, neighbouring place reads the same number.
 */
export function readStrip(g, w, h, H, bent = false) {
  const flat = stripAt(g, w, h, H, 0, 0);
  if (flat.ok || !bent) return { n: flat.n, ok: flat.ok };
  const steps = Math.round((2 * BEND) / BEND_STEP) + 1; const reads = new Array(steps * steps); let best = -1;
  for (let i = 0; i < steps; i += 1) for (let j = 0; j < steps; j += 1) {
    const r = stripAt(g, w, h, H, -BEND + i * BEND_STEP, -BEND + j * BEND_STEP); reads[i * steps + j] = r;
    if (r.ok && (best < 0 || r.margin > reads[best].margin)) best = i * steps + j;
  }
  if (best < 0 || reads[best].margin < 0.25) return { n: null, ok: false };
  const bi = Math.floor(best / steps); const bj = best % steps; const n = reads[best].n;
  for (let i = Math.max(0, bi - 1); i <= Math.min(steps - 1, bi + 1); i += 1) for (let j = Math.max(0, bj - 1); j <= Math.min(steps - 1, bj + 1); j += 1) {
    if ((i !== bi || j !== bj) && reads[i * steps + j].n === n) return { n, ok: true };
  }
  return { n: null, ok: false };
}

const FOURS = [[0, 1, 2, 3], [1, 2, 3, 4], [0, 2, 3, 4], [0, 1, 3, 4], [0, 1, 2, 4]];   // which four markers to stand on
const turn = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - by) - (by - ay) * (cx - bx);

/**
 * Says which found marker is which, and so how the page lies: { H, ids, found, n, strip }.
 * H maps page millimetres to picture pixels, ids[i] is the index in `det` of marker i (in
 * MARKERS order) or -1, n the page number read from the strip. All five found fit only one
 * way. With four there can be more than one way that makes sense, and then the page number
 * strip decides: it only reads true the right way up. Null when nothing fits.
 */
export function layPage(det, g, w, h) {
  const n = det.length; if (n < 4) return null;
  const src = new Float64Array(10); const dst = new Float64Array(10); const maybe = [];
  const finish = (H, ids, found) => { const s = readStrip(g, w, h, H, found === 5); return { H, ids, found, n: s.n, strip: s.ok }; };
  for (const four of FOURS) {
    const M = four.map((i) => MARKERS[i]); const rest = [0, 1, 2, 3, 4].find((i) => !four.includes(i));
    const way = turn(M[0].x, M[0].y, M[1].x, M[1].y, M[2].x, M[2].y);
    for (let i = 0; i < 4; i += 1) { src[2 * i] = M[i].x; src[2 * i + 1] = M[i].y; }
    for (let a = 0; a < n; a += 1) for (let b = 0; b < n; b += 1) for (let c = 0; c < n; c += 1) {
      if (a === b || a === c || b === c || way * turn(det[a].x, det[a].y, det[b].x, det[b].y, det[c].x, det[c].y) <= 0) continue;   // a photo never mirrors the page
      for (let d = 0; d < n; d += 1) {
        if (d === a || d === b || d === c) continue;
        const pick = [a, b, c, d];
        for (let i = 0; i < 4; i += 1) { dst[2 * i] = det[pick[i]].x; dst[2 * i + 1] = det[pick[i]].y; }
        const H = homography(src, dst, 4);
        if (!H || !sane(H) || !pick.every((k, i) => sized(H, M[i], det[k]))) continue;
        const ids = [-1, -1, -1, -1, -1]; four.forEach((m, i) => { ids[m] = pick[i]; });
        // is the fifth marker where this map says it should be?
        map(H, MARKERS[rest].x, MARKERS[rest].y);
        let fifth = -1;
        for (let k = 0; k < n; k += 1) if (!pick.includes(k) && Math.hypot(det[k].x - PT[0], det[k].y - PT[1]) < Math.max(4, 3.5 * det[k].mx)) fifth = k;
        if (fifth < 0) { maybe.push({ H, ids }); continue; }
        ids[rest] = fifth; src[8] = MARKERS[rest].x; src[9] = MARKERS[rest].y; dst[8] = det[fifth].x; dst[9] = det[fifth].y;
        const H5 = homography(src, dst, 5);
        if (H5 && sane(H5) && ids.every((k, i) => { map(H5, MARKERS[i].x, MARKERS[i].y); return Math.hypot(det[k].x - PT[0], det[k].y - PT[1]) < 2 * det[k].mx; })) return finish(H5, ids, 5);
      }
    }
  }
  for (const m of maybe) { const r = finish(m.H, m.ids, 4); if (r.strip) return r; }
  return null;
}

/** A page-to-picture map made on a picture shrunk by f, restated for the full-size frame. */
const upscale = (H, f) => { const o = (f - 1) / 2; return [f * H[0] + o * H[6], f * H[1] + o * H[7], f * H[2] + o * H[8], f * H[3] + o * H[6], f * H[4] + o * H[7], f * H[5] + o * H[8], H[6], H[7], H[8]]; };

const EDGE = 6;         // track: a marker's centre this many of its squares from the picture's edge leaves no room for the sheet's margin (it is 8.5 squares)
const DIM = 120;        // track: paper darker than this grey is too dim to tell why the page was not understood

/**
 * The quick look for the live camera view. Give it a small grey frame (toGrey of a frame
 * about 640 to 960 pixels wide) and the answer from the frame before. Returns { found,
 * markers: [{ id, x, y, r }], corners, n, hint, text, ready }: markers are the squares seen
 * (id is 'tl', 'tr', 'br', 'bl', 'mid', or null while the page is not understood yet),
 * corners the sheet's four corners for drawing an outline, hint a key of HINTS and text its
 * words. Places are in pixels of the grey picture: times its f for pixels of the frame.
 * ready turns true when four or five markers are understood, the page's number is read (a
 * soft picture finds the squares before it can read the strip) and nothing has moved since the
 * frame before: hold that for half a second, then grab frames for scanPage().
 */
export function track(g, w, h, prev = null) {
  const det = findMarkers(g, w, h); const lay = layPage(det, g, w, h);
  const hist = HIST_G.fill(0); let mean = 0; let count = 0; for (let i = 0; i < g.length; i += 41) { mean += g[i]; hist[g[i]] += 1; count += 1; }
  mean /= count;
  let paper = 255; for (let n = 0; paper > 0 && n + hist[paper] < count * 0.05; paper -= 1) n += hist[paper];   // about the paper's grey: one pixel in twenty is lighter
  const markers = det.map((k, i) => ({ id: lay && lay.ids.includes(i) ? MARKERS[lay.ids.indexOf(i)].id : null, x: k.x, y: k.y, r: 3.5 * Math.max(k.mx, k.my) }));
  const out = { found: lay ? lay.found : Math.min(det.length, 3), markers, corners: null, n: lay ? lay.n : null, hint: 'none', ready: false };
  if (!lay) {
    // "move back" only for squares that are surely markers (seen on several rows): when a
    // sheet with squares that big could not fit in the picture whichever way it lay, or when
    // two or more are seen and one sits so near the picture's edge that the sheet's own edge
    // must be cut off
    const real = det.filter((k) => k.hits >= 4); let big = false;
    if (real.length) {
      const sizes = real.map((k) => Math.sqrt(k.mx * k.my)).sort((p, q) => p - q); const m = sizes[(sizes.length - 1) >> 1];
      const edge = EDGE * m;
      big = (SHEET.w / MOD) * m > Math.min(w, h) || (SHEET.h / MOD) * m > Math.max(w, h) || (real.length >= 2 && real.some((k) => k.x < edge || k.x > w - 1 - edge || k.y < edge || k.y > h - 1 - edge));
    }
    out.hint = mean < 40 ? 'dark' : !det.length ? 'none' : big ? 'back' : paper < DIM ? 'dark' : 'page';
  } else {
    const c = []; let off = false; let small = 0;
    for (let i = 0; i < 4; i += 1) { map(lay.H, CORNERS[2 * i], CORNERS[2 * i + 1]); c.push([PT[0], PT[1]]); if (PT[0] < -0.01 * w || PT[1] < -0.01 * h || PT[0] > 1.01 * w || PT[1] > 1.01 * h) off = true; }
    out.corners = c;
    for (const k of det) small += Math.min(k.mx, k.my) / det.length;
    // a tilted tablet sees the far side of the page shorter than the near side, and the whole page squashed
    const side = (i) => Math.hypot(c[(i + 1) % 4][0] - c[i][0], c[(i + 1) % 4][1] - c[i][1]);
    const lean = Math.max(side(0) / side(2), side(2) / side(0), side(1) / side(3), side(3) / side(1));
    const shape = ((side(0) + side(2)) / (side(1) + side(3))) / (SHEET.w / SHEET.h); const squash = Math.max(shape, 1 / shape);
    let moved = Infinity;
    if (prev && prev.corners) { moved = 0; for (let i = 0; i < 4; i += 1) moved = Math.max(moved, Math.hypot(c[i][0] - prev.corners[i][0], c[i][1] - prev.corners[i][1])); }
    out.hint = mean < 40 ? 'dark' : off ? 'back' : lean > 1.45 || squash > 1.26 ? 'flat' : small < 2 ? 'closer' : moved > 0.012 * w ? 'still' : lay.n === null ? 'number' : 'ready';
  }
  out.text = HINTS[out.hint]; out.ready = out.hint === 'ready';
  return out;
}

// ---------- what the scan knows about a page before it sees a photo ----------

const SEARCH = 6;               // how far (working pixels) the fine alignment looks for a printed line
const BX = 8; const BY = 10;    // the sheet is lined up in this many blocks
const CELL = 24;                // the light is measured in cells this many working pixels wide
const GW = Math.ceil(WORK.w / CELL); const GH = Math.ceil(WORK.h / CELL);
const WHITE = 240;              // what blank paper becomes once the light is evened out (room above it for noise)
let PREP = null;                // the last page's maps: one page is scanned at a time

// The page at working size: which pixels belong to which part or box (`use`: the only ones
// whose color the scan needs, or every pixel when all is true), a quarter of the pixels that
// should be blank paper, cell by cell, for measuring the light (`probe`), the same for the
// insides of the parts, which are paper only where the kid left them white (`inner`), how
// far each pixel is from a printed line, in 16ths of a pixel, so color is only taken clear
// of the lines (`clear`; a grey guide, being faint, counts as a pixel further off than it
// is), and for lining a photo up: the
// pixels round the printed lines (`near`, and `wide` a little further out) and for each
// block of the sheet a sample of points along its lines. A fine page also has its small
// spaces numbered (`spaces`, craftpage.js spacesOf).
function prepare(t, all) {
  if (PREP && PREP.t === t && PREP.all === all) return PREP;
  const { w, h, s } = WORK; const n = w * h; const r = rasterSheet(t, s);
  const black = new Uint8Array(n); const soft = new Uint8Array(n); const any = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) { black[i] = r.ink[i] === 1 ? 1 : 0; soft[i] = r.ink[i] > 1 ? 1 : 0; any[i] = r.ink[i] || r.part[i] || r.box[i] ? 1 : 0; }
  const dBlack = distTo(black, w, h); const dSoft = distTo(soft, w, h); const dAny = distTo(any, w, h);
  const clear = new Uint8Array(n); const use = []; const cells = []; const inner = []; const near = []; const wide = []; const edge = Math.round(4 * s);
  for (let k = 0; k < GW * GH; k += 1) { cells.push([]); inner.push([]); }
  for (let y = 0, i = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1, i += 1) {
      clear[i] = Math.min(255, Math.round(16 * Math.min(dBlack[i], dSoft[i] + 1)));
      if (dBlack[i] <= SEARCH + 7) { wide.push(i); if (dBlack[i] <= SEARCH + 2 && x > 3 && y > 3 && x < w - 4 && y < h - 4) near.push(i); }
      if (all || r.part[i] || r.box[i]) use.push(i);
      if (!(x & 1) && !(y & 1) && dAny[i] >= 4 && x >= edge && x < w - edge && y >= edge && y < h - edge) cells[Math.floor(y / CELL) * GW + Math.floor(x / CELL)].push(i);
      if (!(x & 1) && !(y & 1) && r.part[i] && dBlack[i] > 4.5 && dSoft[i] > 2.4) inner[Math.floor(y / CELL) * GW + Math.floor(x / CELL)].push(i);
    }
  }
  const cellAt = new Int32Array(GW * GH + 1); cells.forEach((c, k) => { cellAt[k + 1] = cellAt[k] + c.length; });
  const innerAt = new Int32Array(GW * GH + 1); inner.forEach((c, k) => { innerAt[k + 1] = innerAt[k] + c.length; });
  // the cells outside the picture frame: the margins, where a kid hardly ever colors
  const rim = Uint8Array.from(cells, (c, k) => { const x = ((k % GW) + 0.5) * CELL / s; const y = (Math.floor(k / GW) + 0.5) * CELL / s; return x < FRAME.x || x > FRAME.x + FRAME.w || y < FRAME.y || y > FRAME.y + FRAME.h ? 1 : 0; });
  // points a pixel or so apart along the middle of every printed line that shows, and of the markers' dark rings.
  // They are kept to a fraction of a pixel: rounding them to whole pixels would shift whole lines by up to half a pixel.
  const lists = []; for (let b = 0; b < BX * BY; b += 1) lists.push([]);
  const pad = SEARCH + 6;
  const walk = ({ pts, closed }) => {
    const k = pts.length >> 1; let d = 0;
    for (let i = 0; i < (closed ? k : k - 1); i += 1) {
      const j = (i + 1) % k; const ax = pts[2 * i] * s - 0.5; const ay = pts[2 * i + 1] * s - 0.5; const bx = pts[2 * j] * s - 0.5; const by = pts[2 * j + 1] * s - 0.5; const len = Math.hypot(bx - ax, by - ay);
      for (; d < len; d += 1.3) {
        const x = ax + ((bx - ax) * d) / len; const y = ay + ((by - ay) * d) / len;
        if (x >= pad && y >= pad && x < w - pad && y < h - pad && black[Math.round(y) * w + Math.round(x)]) lists[Math.floor((y * BY) / h) * BX + Math.floor((x * BX) / w)].push(x, y);
      }
      d -= len;
    }
  };
  for (const it of sheetItems(t)) if (it.stroke === 1) flattenPath(it.d).forEach(walk);
  for (const m of MARKERS) { const a = 3 * MOD; walk({ pts: [m.x - a, m.y - a, m.x + a, m.y - a, m.x + a, m.y + a, m.x - a, m.y + a], closed: true }); }
  const blocks = lists.filter((l) => l.length >= 60).map((l) => {
    const step = Math.ceil(l.length / 180); const n = Math.floor(l.length / 2 / step); const at = new Int32Array(n); const wt = new Float32Array(n * 4); let x = 0; let y = 0;
    for (let q = 0; q < n; q += 1) {
      const px = l[2 * q * step]; const py = l[2 * q * step + 1]; const xi = Math.floor(px); const yi = Math.floor(py); const fx = px - xi; const fy = py - yi;
      at[q] = yi * w + xi; wt[4 * q] = (1 - fx) * (1 - fy); wt[4 * q + 1] = fx * (1 - fy); wt[4 * q + 2] = (1 - fx) * fy; wt[4 * q + 3] = fx * fy; x += px / n; y += py / n;
    }
    return { at, wt, x, y };
  });
  PREP = { t, all, part: r.part, spaces: t.fine ? spacesOf(r) : null, clear, use: Int32Array.from(use), probe: Int32Array.from(cells.flat()), cellAt, inner: Int32Array.from(inner.flat()), innerAt, rim, blocks, near: Int32Array.from(near), wide: Int32Array.from(wide), grey: new Uint8Array(n).fill(255), ridge: new Int16Array(n) };
  return PREP;
}

// ---------- steps 3 and 6: flatten the page, then nudge it onto the printed lines ----------

// The sheet in grey as the markers' map sees it, for lining up: only the listed pixels, the ones near a printed line.
function flattenGrey(g, gw, gh, H, out, list) {
  const { w, s } = WORK;
  for (let q = 0; q < list.length; q += 1) {
    const i = list[q]; const u = i % w; const X = (u + 0.5) / s; const Y = ((i - u) / w + 0.5) / s;
    const d = H[6] * X + H[7] * Y + H[8]; const x = (H[0] * X + H[1] * Y + H[2]) / d; const y = (H[3] * X + H[4] * Y + H[5]) / d;
    if (!(x >= 0 && y >= 0 && x < gw - 1 && y < gh - 1)) { out[i] = 255; continue; }
    const xi = x | 0; const yi = y | 0; const fx = x - xi; const fy = y - yi; const j = yi * gw + xi;
    out[i] = (g[j] * (1 - fx) + g[j + 1] * fx) * (1 - fy) + (g[j + gw] * (1 - fx) + g[j + gw + 1] * fx) * fy;
  }
}

// Where the flattened photo has thin dark lines: a pixel scores by how much darker it is
// than the pixels four steps away on BOTH sides, across the line, for the four directions a
// line can run. The edge of a dark colored patch has a darker side, so it scores nothing;
// only lines do, wherever their middle is.
function ridges(F, R, list) {
  const { w } = WORK; const k = 4; const d = 3;
  for (let q = 0; q < list.length; q += 1) {
    const i = list[q]; const c = F[i];
    let a = F[i - k] - c; let b = F[i + k] - c; let best = a < b ? a : b;
    a = F[i - k * w] - c; b = F[i + k * w] - c; let m = a < b ? a : b; if (m > best) best = m;
    a = F[i - d * w - d] - c; b = F[i + d * w + d] - c; m = a < b ? a : b; if (m > best) best = m;
    a = F[i - d * w + d] - c; b = F[i + d * w - d] - c; m = a < b ? a : b; if (m > best) best = m;
    R[i] = best > 0 ? best : 0;
  }
}

const SCORE = new Float32Array((2 * SEARCH + 1) ** 2);
/** The nudge at a point of the working picture (u, v from -1 to 1): c[0..5] shift x, c[6..11] shift y. */
const bendAt = (c, o, u, v) => c[o] + c[o + 1] * u + c[o + 2] * v + c[o + 3] * u * u + c[o + 4] * u * v + c[o + 5] * v * v;

// How the flattened photo must be nudged to sit on the template: for each block of the
// sheet, the shift that puts the template's ink on the photo's dark lines, and how sure that
// is in each direction (a block with one straight line knows nothing along the line). Then
// one smooth, gently bending shift for the whole sheet is fitted through the blocks, so a
// block the kid scribbled over is outvoted. Twelve numbers: bendAt() gives x and y shifts.
function nudge(R, P) {
  const { w, h } = WORK; const S = SEARCH; const n = 2 * S + 1; const obs = []; const none = new Float64Array(12);
  for (const blk of P.blocks) {
    const { at: list, wt } = blk; let best = -1; let bi = 0;
    for (let dy = -S; dy <= S; dy += 1) {
      for (let dx = -S; dx <= S; dx += 1) {
        const o = dy * w + dx; let s = 0;
        for (let k = 0; k < list.length; k += 1) { const q = list[k] + o; s += R[q] * wt[4 * k] + R[q + 1] * wt[4 * k + 1] + R[q + w] * wt[4 * k + 2] + R[q + w + 1] * wt[4 * k + 3]; }
        const i = (dy + S) * n + dx + S; SCORE[i] = s; if (s > best) { best = s; bi = i; }
      }
    }
    const px = bi % n; const py = (bi - px) / n;
    if (px === 0 || py === 0 || px === n - 1 || py === n - 1) continue;   // best at the rim of the search: do not trust it
    const c = SCORE[bi]; const l = SCORE[bi - 1]; const r = SCORE[bi + 1]; const u = SCORE[bi - n]; const d = SCORE[bi + n];
    const a = Math.max(0, 2 * c - l - r); const cc = Math.max(0, 2 * c - u - d); if (a + cc <= 0) continue;
    const lim = Math.sqrt(a * cc) * 0.98; const b = clamp(-(SCORE[bi + n + 1] + SCORE[bi - n - 1] - SCORE[bi + n - 1] - SCORE[bi - n + 1]) / 4, -lim, lim);
    obs.push({ u: (2 * blk.x + 1) / w - 1, v: (2 * blk.y + 1) / h - 1, sx: px - S + (a > 0 ? clamp((r - l) / (2 * a), -0.5, 0.5) : 0), sy: py - S + (cc > 0 ? clamp((d - u) / (2 * cc), -0.5, 0.5) : 0), a, b, c: cc });
  }
  const M = new Float64Array(12 * 13); const phi = new Float64Array(6);
  const fit = (use) => {
    if (use.length < 8) return null;
    M.fill(0); let sure = 0;
    for (const o of use) {
      phi[0] = 1; phi[1] = o.u; phi[2] = o.v; phi[3] = o.u * o.u; phi[4] = o.u * o.v; phi[5] = o.v * o.v; sure += (o.a + o.c) / 2;
      for (let i = 0; i < 6; i += 1) {
        for (let j = 0; j < 6; j += 1) { const p = phi[i] * phi[j]; M[i * 13 + j] += p * o.a; M[i * 13 + 6 + j] += p * o.b; M[(6 + i) * 13 + j] += p * o.b; M[(6 + i) * 13 + 6 + j] += p * o.c; }
        M[i * 13 + 12] += phi[i] * (o.a * o.sx + o.b * o.sy); M[(6 + i) * 13 + 12] += phi[i] * (o.b * o.sx + o.c * o.sy);
      }
    }
    // a pull toward "no shift": faint on slides and stretches, firmer on bends, so a few blocks cannot bend the sheet
    for (let i = 0; i < 12; i += 1) M[i * 13 + i] += sure * (i % 6 === 0 ? 1e-6 : i % 6 < 3 ? 0.002 : 0.02);
    if (!solve(M, 12)) return null;
    const out = new Float64Array(12); for (let i = 0; i < 12; i += 1) out[i] = M[i * 13 + 12];
    return out;
  };
  let c = fit(obs); if (!c) return none;
  const kept = obs.filter((o) => { const rx = bendAt(c, 0, o.u, o.v) - o.sx; const ry = bendAt(c, 6, o.u, o.v) - o.sy; return (o.a * rx * rx + 2 * o.b * rx * ry + o.c * ry * ry) / (o.a + o.c) < 2.25; });
  if (kept.length < obs.length) c = fit(kept);
  if (!c) return none;
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) if (Math.hypot(bendAt(c, 0, u, v), bendAt(c, 6, u, v)) > S + 2) return none;
  return c;
}

// The page in color at working size, for the pixels listed: each is looked up in the frame
// through the markers' map plus the nudge. Pixels the frame does not show come out black.
function flattenRgb(rgba, pw, ph, H, c, out, list) {
  const { w, h, s } = WORK; const row = pw * 4;
  for (let q = 0; q < list.length; q += 1) {
    const p = list[q]; const u = p % w; const v = (p - u) / w; const un = (2 * u + 1) / w - 1; const vn = (2 * v + 1) / h - 1; const i = 3 * p;
    const X = (u + 0.5 + c[0] + c[1] * un + c[2] * vn + c[3] * un * un + c[4] * un * vn + c[5] * vn * vn) / s; const Y = (v + 0.5 + c[6] + c[7] * un + c[8] * vn + c[9] * un * un + c[10] * un * vn + c[11] * vn * vn) / s;
    const d = H[6] * X + H[7] * Y + H[8]; const x = (H[0] * X + H[1] * Y + H[2]) / d; const y = (H[3] * X + H[4] * Y + H[5]) / d;
    if (!(x >= 0 && y >= 0 && x < pw - 1 && y < ph - 1)) { out[i] = 0; out[i + 1] = 0; out[i + 2] = 0; continue; }
    const xi = x | 0; const yi = y | 0; const fx = x - xi; const fy = y - yi; const j = (yi * pw + xi) * 4;
    const a = (1 - fx) * (1 - fy); const b = fx * (1 - fy); const e = (1 - fx) * fy; const f = fx * fy;
    out[i] = rgba[j] * a + rgba[j + 4] * b + rgba[j + row] * e + rgba[j + row + 4] * f;
    out[i + 1] = rgba[j + 1] * a + rgba[j + 5] * b + rgba[j + row + 1] * e + rgba[j + row + 5] * f;
    out[i + 2] = rgba[j + 2] * a + rgba[j + 6] * b + rgba[j + row + 2] * e + rgba[j + row + 6] * f;
  }
}

// How many working pixels one pixel of a frame spans in the middle of the page, measured the way the page looks
// smallest: under 1 for a sharp close frame, about 2 for a small page in a 720p frame.
function coarse(H) {
  const X = SHEET.w / 2; const Y = SHEET.h / 2;
  map(H, X + 1, Y); let x = PT[0]; let y = PT[1]; map(H, X - 1, Y); const across = Math.hypot(x - PT[0], y - PT[1]) / 2;
  map(H, X, Y + 1); x = PT[0]; y = PT[1]; map(H, X, Y - 1); const down = Math.hypot(x - PT[0], y - PT[1]) / 2;
  return WORK.s / Math.min(across, down);
}

/** Where a page point (millimetres) is in a scanned frame: fr is one of scanPage().frames. Returns [x, y] in frame pixels. */
export function pageToFrame(fr, X, Y) {
  const { w, h, s } = WORK; const u = X * s - 0.5; const v = Y * s - 0.5; const un = (2 * u + 1) / w - 1; const vn = (2 * v + 1) / h - 1;
  map(fr.H, (u + 0.5 + bendAt(fr.bend, 0, un, vn)) / s, (v + 0.5 + bendAt(fr.bend, 6, un, vn)) / s);
  return [PT[0], PT[1]];
}

// ---------- step 5: even out the light ----------

const HIST = new Uint16Array(256);

// Fills the cells that are not `held` smoothly from the ones that are: they start at the
// held cells' average (or, when `passes` is given, at what they hold already) and relax
// toward their neighbors until they settle.
function spread(chans, held, passes = 0) {
  const gn = GW * GH;
  for (const ch of chans) {
    let sum = 0; let n = 0; for (let k = 0; k < gn; k += 1) if (held[k]) { sum += ch[k]; n += 1; }
    if (!passes) for (let k = 0; k < gn; k += 1) if (!held[k]) ch[k] = sum / n;
    for (let pass = 0; pass < (passes || 240); pass += 1) {
      for (let q = 0; q < gn; q += 1) {
        const k = pass & 1 ? gn - 1 - q : q; if (held[k]) continue;
        const x = k % GW; let v = 0; let m = 0;
        if (x > 0) { v += ch[k - 1]; m += 1; }
        if (x < GW - 1) { v += ch[k + 1]; m += 1; }
        if (k >= GW) { v += ch[k - GW]; m += 1; }
        if (k < gn - GW) { v += ch[k + GW]; m += 1; }
        ch[k] = v / m;
      }
    }
  }
}

// Divides the shadows and the lamp's color out of a flattened frame, in place. The template
// says where blank paper should be; each cell of the sheet takes the brighter middle of its
// blank pixels as "paper here". Cells where that is not paper after all (colored over, a
// hand) show by their tint, since a shadow dims paper but does not tint it; they and the
// cells with no blank paper (inside a colored animal) are filled in smoothly from around
// them; then parts that turn out to be white are measured as paper too. Paper comes out as
// WHITE in all three channels. A blown-out pixel gets red = 255
// as a flag. Returns how bright the paper was (0 when none was seen).
function evenLight(F, P) {
  const { w } = WORK; const gn = GW * GH; const { probe, cellAt, rim, use } = P;
  const pr = new Float32Array(gn); const pg = new Float32Array(gn); const pb = new Float32Array(gn); const state = new Uint8Array(gn);
  for (let k = 0; k < gn; k += 1) {
    const n = cellAt[k + 1] - cellAt[k]; if (n < 12) continue;
    HIST.fill(0);
    for (let q = cellAt[k]; q < cellAt[k + 1]; q += 1) { const i = 3 * probe[q]; HIST[(F[i] * 77 + F[i + 1] * 150 + F[i + 2] * 29) >> 8] += 1; }
    let lo = 0; let hi = 255;
    for (let s = 0; s + HIST[lo] < n * 0.45; lo += 1) s += HIST[lo];
    for (let s = 0; s + HIST[hi] < n * 0.05; hi -= 1) s += HIST[hi];
    let r = 0; let g = 0; let b = 0; let m = 0;
    for (let q = cellAt[k]; q < cellAt[k + 1]; q += 1) {
      const i = 3 * probe[q]; const l = (F[i] * 77 + F[i + 1] * 150 + F[i + 2] * 29) >> 8;
      if (l >= lo && l <= hi) { r += F[i]; g += F[i + 1]; b += F[i + 2]; m += 1; }
    }
    pr[k] = r / m; pg[k] = g / m; pb[k] = b / m; state[k] = pg[k] < 8 ? 2 : Math.max(pr[k], pg[k], pb[k]) >= 250 ? 4 : 1;
  }
  // Paper at the top of the scale is glare when the rest of the sheet is dimmer. When most of the sheet is up
  // there (a bright photo, a flatbed scan), that is simply how white the paper came out, and it is believed.
  let top = 0; let rest = 0; for (let k = 0; k < gn; k += 1) { if (state[k] === 4) top += 1; else if (state[k] === 1) rest += 1; }
  for (let k = 0; k < gn; k += 1) if (state[k] === 4) state[k] = top > rest ? 1 : 2;
  // the paper's tint drifts smoothly over the sheet (a window on one side, a lamp on the other): fit that drift,
  // starting from the margins in case the whole background was colored in, and drop the cells off it
  const lum = (k) => 0.3 * pr[k] + 0.59 * pg[k] + 0.11 * pb[k];
  const lums = []; for (let k = 0; k < gn; k += 1) if (state[k] === 1) lums.push(lum(k));
  lums.sort((a, b) => a - b); const bright = lums.length ? lums[Math.floor(lums.length * 0.9)] : 255;
  const M = new Float64Array(12); let rims = 0; for (let k = 0; k < gn; k += 1) if (state[k] === 1 && rim[k]) rims += 1;
  for (const [ch, limit] of [[pr, 0.045], [pb, 0.06]]) {
    let pl = null;
    const off = (k) => Math.abs(ch[k] / pg[k] - (pl[0] + (pl[1] * (k % GW)) / GW + (pl[2] * Math.floor(k / GW)) / GH));
    for (let round = 0; round < 3; round += 1) {
      M.fill(0); let n = 0;
      for (let k = 0; k < gn; k += 1) {
        if (state[k] !== 1 || (pl ? off(k) > (round === 1 ? 2 * limit : limit) : !rim[k] && rims > 7)) continue;
        const row = [1, (k % GW) / GW, Math.floor(k / GW) / GH, ch[k] / pg[k]]; n += 1;
        for (let i = 0; i < 3; i += 1) for (let j = 0; j < 4; j += 1) M[i * 4 + j] += row[i] * row[j];
      }
      if (n < 6 || !solve(M, 3)) break;
      pl = [M[3], M[7], M[11]];
    }
    if (pl) for (let k = 0; k < gn; k += 1) if (state[k] === 1 && off(k) > limit) state[k] = 3;
  }
  for (let k = 0; k < gn; k += 1) if (state[k] === 1 && lum(k) < 0.3 * bright) state[k] = 3;
  // A background shaded grey all over passes the tint test like a shadow would. But a real shadow also darkens
  // the margins it crosses: when most cells inside the frame are darker than the margins round them predict,
  // they were colored in, and only the margins are believed.
  if (rims > 7) {
    const L = new Float32Array(gn); const held = new Uint8Array(gn); const q = [];
    for (let k = 0; k < gn; k += 1) if (state[k] === 1 && rim[k]) { L[k] = lum(k); held[k] = 1; }
    spread([L], held);
    for (let k = 0; k < gn; k += 1) if (state[k] === 1 && !rim[k]) q.push(lum(k) / L[k]);
    if (q.length > 5 && q.sort((a, b) => a - b)[q.length >> 1] < 0.94) for (let k = 0; k < gn; k += 1) if (state[k] === 1 && !rim[k]) state[k] = 3;
  }
  let valid = 0; let level = 0;
  for (let k = 0; k < gn; k += 1) { if (state[k] === 1) { valid += 1; level += lum(k); } else state[k] = 0; }
  if (valid) {
    spread([pr, pg, pb], state);
    // Inside the animal nothing says what is paper. But where a part's pixels come out near white with no tint, the kid
    // left it white, and it is paper after all: those cells are measured too, so a shadow's edge that crosses a white
    // part is followed and not smoothed over.
    const { inner, innerAt } = P; let more = 0;
    for (let k = 0; k < gn; k += 1) {
      const n = innerAt[k + 1] - innerAt[k]; if (state[k] || n < 24) continue;
      let r = 0; let g = 0; let b = 0; let m = 0;
      for (let q = innerAt[k]; q < innerAt[k + 1]; q += 1) {
        const i = 3 * inner[q]; const vr = F[i] / pr[k]; const vg = F[i + 1] / pg[k]; const vb = F[i + 2] / pb[k];
        const hi = vr > vg ? (vr > vb ? vr : vb) : vg > vb ? vg : vb; const lo = vr < vg ? (vr < vb ? vr : vb) : vg < vb ? vg : vb;
        if (lo > 0.88 && hi < 1.14 && hi - lo < 0.05 && F[i] < 250) { r += F[i]; g += F[i + 1]; b += F[i + 2]; m += 1; }
      }
      if (m >= 0.7 * n) { pr[k] = r / m; pg[k] = g / m; pb[k] = b / m; state[k] = 1; more += 1; }
    }
    if (more) spread([pr, pg, pb], state, 60);
  } else { pr.fill(255); pg.fill(255); pb.fill(255); }
  // divide, reading the cells smoothly (each pixel sits between four cell centres)
  for (let q = 0; q < use.length; q += 1) {
    const p = use[q]; const x = p % w; const y = (p - x) / w; const i = 3 * p;
    const fx = clamp((x + 0.5) / CELL - 0.5, 0, GW - 1); const x0 = Math.min(GW - 2, fx | 0); const tx = fx - x0;
    const fy = clamp((y + 0.5) / CELL - 0.5, 0, GH - 1); const y0 = Math.min(GH - 2, fy | 0); const ty = fy - y0;
    const k = y0 * GW + x0; const a = (1 - tx) * (1 - ty); const b = tx * (1 - ty); const c = (1 - tx) * ty; const d = tx * ty;
    const g = pg[k] * a + pg[k + 1] * b + pg[k + GW] * c + pg[k + GW + 1] * d;
    if (F[i] >= 250 && F[i + 1] >= 250 && F[i + 2] >= 250 && g < 238) { F[i] = 255; continue; }   // brighter than paper can be here: glare
    const vr = (F[i] * WHITE) / (pr[k] * a + pr[k + 1] * b + pr[k + GW] * c + pr[k + GW + 1] * d); const vg = (F[i + 1] * WHITE) / g; const vb = (F[i + 2] * WHITE) / (pb[k] * a + pb[k + 1] * b + pb[k + GW] * c + pb[k + GW + 1] * d);
    F[i] = vr < 254 ? vr : 254; F[i + 1] = vg < 254 ? vg : 254; F[i + 2] = vb < 254 ? vb : 254;
  }
  return valid ? level / valid : 0;
}

// ---------- step 7: one picture from several frames ----------

// For each pixel the scan needs, one value from the frames, leaving out frames where the
// pixel was blown out: the second darkest. Glare only ever adds light, so the darker frames
// are the truer ones; passing over the very darkest keeps one stray shadow out. A shiny spot
// that moves between frames drops out. A pixel blown out in every frame keeps the flag
// (red = 255).
function middle(flats, list, out) {
  const N = flats.length; const v = new Uint8Array(N);
  for (let q = 0; q < list.length; q += 1) {
    const j = 3 * list[q];
    for (let c = 0; c < 3; c += 1) {
      let m = 0;
      for (let f = 0; f < N; f += 1) {
        if (flats[f][j] === 255) continue;
        let k = m; const x = flats[f][j + c]; m += 1;
        while (k > 0 && v[k - 1] > x) { v[k] = v[k - 1]; k -= 1; }
        v[k] = x;
      }
      out[j + c] = m ? v[m > 2 ? 1 : 0] : 255;
    }
  }
}

// ---------- steps 8 to 10: the colors, the palette, the ink ----------

const LIN = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const hex = (r, g, b) => `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
const unhex = (s) => { const n = parseInt(s.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
// Oklab: a color space where equal steps look about equally big, so "nearest color" means what an eye would say.
function toLab(r, g, b, out, o) {
  const R = LIN[r]; const G = LIN[g]; const B = LIN[b];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B); const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B); const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  out[o] = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s; out[o + 1] = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s; out[o + 2] = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
}
function labHex(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3; const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3; const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const enc = (v) => { const c = clamp(v, 0, 1); return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)); };
  return hex(enc(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), enc(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), enc(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s));
}

// The most colors an animal is kept in, with paper: a fine page is colored with far more pencils.
const COLORS = 15; const COLORS_FINE = 32;
// How far (in Oklab) a whole part's painted color may be from the color it has before the palette makes room for it.
const PART_OFF = 0.02;
/** Is an evened-out color blank paper? Nearly as bright as paper, with almost no tint. */
const isPaper = (light, tint) => light > 0.92 && tint < 0.06;

// Turns evened-out colors (three floats a pixel, paper = 1) into a picture of at most `max`
// colors. `on` marks the pixels that exist. Near-white with almost no tint is paper: it
// becomes the warm PAPER color when paper is true, or an empty pixel when false. Faint grey
// (light pencil) is darkened a little so it shows; anything with a tint is kept as it is, so
// yellow stays yellow. The palette is picked from the picture's own colors: the widest group
// is split at its mean until there are enough, then each color settles on the mean of the
// pixels nearest to it. `on` may number the picture's parts (1 and up): a part that would come
// out in a neighbor's color gets a palette color of its own. No dithering. Returns
// { pal: ['#rrggbb'], px } with 0 for empty.
function paint(rgb, on, n, max, paper) {
  const px = new Uint8Array(n); const lab = new Float32Array(n * 3); const perm = new Uint32Array(n); let count = 0; let papers = 0;
  for (let i = 0; i < n; i += 1) {
    if (!on[i]) continue;
    let r = rgb[3 * i]; let g = rgb[3 * i + 1]; let b = rgb[3 * i + 2];
    const top = Math.max(r, g, b); const tint = top - Math.min(r, g, b); const l = 0.3 * r + 0.59 * g + 0.11 * b;
    if (isPaper(l, tint)) { px[i] = 255; papers += 1; continue; }
    const lift = 1 + 0.7 * (1 - Math.min(1, tint / (0.25 * top + 1e-6))) * (1 - Math.min(1, (1 - l) / 0.5));
    r = 1 - (1 - r) * lift; g = 1 - (1 - g) * lift; b = 1 - (1 - b) * lift;
    toLab(clamp(Math.round(r * 255), 0, 255), clamp(Math.round(g * 255), 0, 255), clamp(Math.round(b * 255), 0, 255), lab, 3 * i);
    perm[count] = i; count += 1;
  }
  const room = max - (paper && papers ? 1 : 0);
  const size = (a, b) => {   // a group of pixels perm[a..b): its widest side and the mean along it
    const lo = [9, 9, 9]; const hi = [-9, -9, -9]; const sum = [0, 0, 0];
    for (let k = a; k < b; k += 1) for (let c = 0; c < 3; c += 1) { const v = lab[3 * perm[k] + c]; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; sum[c] += v; }
    let axis = 0; for (let c = 1; c < 3; c += 1) if (hi[c] - lo[c] > hi[axis] - lo[axis]) axis = c;
    return { a, b, axis, wide: hi[axis] - lo[axis], cut: sum[axis] / (b - a) };
  };
  const groups = count ? [size(0, count)] : [];
  while (groups.length < room) {
    let g = null; for (const q of groups) if (q.wide > 0.035 && q.b - q.a > 1 && (!g || q.wide * (q.b - q.a) ** 0.25 > g.wide * (g.b - g.a) ** 0.25)) g = q;
    if (!g) break;
    let i = g.a; let j = g.b - 1;
    while (i <= j) { if (lab[3 * perm[i] + g.axis] < g.cut) i += 1; else { const t = perm[i]; perm[i] = perm[j]; perm[j] = t; j -= 1; } }
    if (i === g.a || i === g.b) { g.wide = 0; continue; }
    groups.splice(groups.indexOf(g), 1, size(g.a, i), size(i, g.b));
  }
  let K = groups.length; const cen = new Float64Array(room * 3); const tot = new Float64Array(room * 4); const which = new Uint8Array(n);
  groups.forEach((g, k) => { for (let q = g.a; q < g.b; q += 1) { which[perm[q]] = k; for (let c = 0; c < 3; c += 1) cen[3 * k + c] += lab[3 * perm[q] + c] / (g.b - g.a); } });
  const settle = (rounds) => {   // every pixel to its nearest color, and each color to the mean of its pixels
    for (let round = 0; round < rounds; round += 1) {
      tot.fill(0);
      for (let q = 0; q < count; q += 1) {
        const i = perm[q]; let best = 0; let bd = Infinity;
        for (let k = 0; k < K; k += 1) { const d = (lab[3 * i] - cen[3 * k]) ** 2 + (lab[3 * i + 1] - cen[3 * k + 1]) ** 2 + (lab[3 * i + 2] - cen[3 * k + 2]) ** 2; if (d < bd) { bd = d; best = k; } }
        which[i] = best; tot[4 * best] += lab[3 * i]; tot[4 * best + 1] += lab[3 * i + 1]; tot[4 * best + 2] += lab[3 * i + 2]; tot[4 * best + 3] += 1;
      }
      if (round < rounds - 1) for (let k = 0; k < K; k += 1) if (tot[4 * k + 3]) for (let c = 0; c < 3; c += 1) cen[3 * k + c] = tot[4 * k + c] / tot[4 * k + 3];
    }
  };
  settle(4);
  // A part keeps its own color. `on` numbers the parts: where a part, taken as a whole, comes out
  // a different color than it has (a small part painted with a bigger neighbor's color), a
  // color is freed for it, an unused one or else the two colors nearest each other made one,
  // and starts from that part's own mean.
  const reg = new Float64Array(256 * 7); const gap = (x, y) => Math.hypot(cen[3 * x] - cen[3 * y], cen[3 * x + 1] - cen[3 * y + 1], cen[3 * x + 2] - cen[3 * y + 2]);
  for (let pass = 0; pass < 2 * room && K; pass += 1) {
    reg.fill(0);
    for (let q = 0; q < count; q += 1) { const i = perm[q]; const o = 7 * on[i]; const k = 3 * which[i]; for (let c = 0; c < 3; c += 1) { reg[o + c] += lab[3 * i + c]; reg[o + 3 + c] += cen[k + c]; } reg[o + 6] += 1; }
    let part = -1; let off = PART_OFF;
    for (let r = 0; r < 256; r += 1) {
      const o = 7 * r; const m = reg[o + 6]; if (m < 8) continue;
      const d = Math.hypot(reg[o] - reg[o + 3], reg[o + 1] - reg[o + 4], reg[o + 2] - reg[o + 5]) / m; if (d > off) { off = d; part = r; }
    }
    if (part < 0) break;
    let spare = -1;
    if (K < room) { spare = K; K += 1; } else {
      for (let k = 0; k < K && spare < 0; k += 1) if (!tot[4 * k + 3]) spare = k;
      if (spare < 0) {
        let a = -1; let near = off;   // only two colors nearer each other than the part is off: making them one costs less than it mends
        for (let x = 0; x < K; x += 1) for (let y = x + 1; y < K; y += 1) { const d = gap(x, y); if (d < near) { near = d; a = x; spare = y; } }
        if (a < 0) break;
        const wa = tot[4 * a + 3]; const wb = tot[4 * spare + 3];
        for (let c = 0; c < 3; c += 1) cen[3 * a + c] = (cen[3 * a + c] * wa + cen[3 * spare + c] * wb) / (wa + wb);
      }
    }
    for (let c = 0; c < 3; c += 1) cen[3 * spare + c] = reg[7 * part + c] / reg[7 * part + 6];
    settle(3);
  }
  // most-used color first; paper, when it is kept, before them all
  const order = []; for (let k = 0; k < K; k += 1) if (tot[4 * k + 3]) order.push(k);
  order.sort((x, y) => tot[4 * y + 3] - tot[4 * x + 3] || x - y);
  const first = paper && papers ? 1 : 0; const slot = new Uint8Array(K); const pal = first ? [PAPER] : [];
  order.forEach((k, i) => { slot[k] = i + 1 + first; pal.push(labHex(cen[3 * k], cen[3 * k + 1], cen[3 * k + 2])); });
  for (let i = 0; i < n; i += 1) if (on[i]) px[i] = px[i] === 255 ? first : slot[which[i]];
  return { pal, px };
}

// Color grown in under the lines of a sprite, from the pixels that have one (have): a pixel a round, a part's own color first.
function growIn(rgb, have, { w: sw, owner }) {
  const n = owner.length; const todo = []; for (let j = 0; j < n; j += 1) if (owner[j] && !have[j]) todo.push(j);
  for (let round = 0; round < 12 && todo.length; round += 1) {
    const got = [];
    for (const j of todo) {
      if (have[j]) continue;
      const x = j % sw; let r = 0; let g = 0; let b = 0; let m = 0;
      for (const q of [x > 0 ? j - 1 : -1, x < sw - 1 ? j + 1 : -1, j - sw, j + sw]) if (q >= 0 && q < n && have[q] === 1 && (round > 5 || owner[q] === owner[j])) { r += rgb[3 * q]; g += rgb[3 * q + 1]; b += rgb[3 * q + 2]; m += 1; }
      if (m) { rgb[3 * j] = r / m; rgb[3 * j + 1] = g / m; rgb[3 * j + 2] = b / m; got.push(j); }
    }
    for (const j of got) have[j] = 1;
  }
  for (const j of todo) if (!have[j]) { rgb[3 * j] = 1; rgb[3 * j + 1] = 1; rgb[3 * j + 2] = 1; }
}

// Step 8: the kid's colors at sprite size. Every sprite pixel inside the picture belongs to
// the part on top there, and averages the working pixels that fall in it, belong to that same
// part and keep more than `margin` (16ths of a working pixel) clear of printed lines and solid
// black shapes; pixels wholly under a line or a black shape (an eye, an ear tip) take their
// color from their part's neighbors. Outside the shapes nothing is read at all, so coloring
// over the lines cannot leak in.
function takeColors(Mid, P, masks, margin) {
  const { w: sw, h: sh, owner } = masks; const n = sw * sh; const { w, h, s } = WORK; const k = masks.s / s;
  const rgb = new Float32Array(n * 3); const cnt = new Uint16Array(n);
  const u0 = Math.max(0, Math.floor(masks.x * s)); const u1 = Math.min(w, Math.ceil((masks.x + sw / masks.s) * s)); const v0 = Math.max(0, Math.floor(masks.y * s)); const v1 = Math.min(h, Math.ceil((masks.y + sh / masks.s) * s));
  for (let v = v0; v < v1; v += 1) {
    const sy = Math.floor((v + 0.5) * k - masks.y * masks.s); if (sy < 0 || sy >= sh) continue;
    for (let u = u0; u < u1; u += 1) {
      const i = v * w + u; const p = P.part[i]; if (!p || P.clear[i] <= margin || Mid[3 * i] === 255) continue;
      const sx = Math.floor((u + 0.5) * k - masks.x * masks.s); if (sx < 0 || sx >= sw) continue;
      const j = sy * sw + sx; if (owner[j] !== p) continue;
      rgb[3 * j] += Mid[3 * i]; rgb[3 * j + 1] += Mid[3 * i + 1]; rgb[3 * j + 2] += Mid[3 * i + 2]; cnt[j] += 1;
    }
  }
  const have = new Uint8Array(n);
  for (let j = 0; j < n; j += 1) if (cnt[j]) { have[j] = 1; const d = cnt[j] * WHITE; rgb[3 * j] /= d; rgb[3 * j + 1] /= d; rgb[3 * j + 2] /= d; }
  growIn(rgb, have, masks);
  return { rgb, cnt };
}

// Step 8 for a fine page (craftpage.js: thin lines cut its parts into many small spaces). A space may
// be only a few working pixels across, with none of them clear of the lines by `margin`: then the
// ones furthest from a line are read, and what the line's blur darkened there is taken out again. How much ink the
// blur mixes in at each distance is measured on the page itself, in the spaces big enough to have clean pixels too.
// A sprite pixel takes the color of the one space that covers most of it, from that space's pixels in it, or else
// from the whole space, so two spaces never mix; under lines and black shapes color grows in from
// the part's neighboring pixels, as in takeColors.
const BLUR_INK = 0.2 * WHITE;   // printed black in the evened-out picture
function takeFine(Mid, P, masks, margin) {
  const { w: sw, h: sh, owner } = masks; const n = sw * sh; const { w, h, s } = WORK; const k = masks.s / s; const { of, n: many } = P.spaces;
  const most = new Uint8Array(many + 1);   // how clear of the lines each space's clearest pixel is
  for (let i = 0; i < of.length; i += 1) if (of[i] && P.clear[i] > most[of[i]]) most[of[i]] = P.clear[i];
  const least = Float32Array.from(most, (c) => Math.min(margin, 0.6 * c));
  // each space's clean color, from its pixels clear by margin
  const sum = new Float64Array(4 * (many + 1));
  for (let i = 0; i < of.length; i += 1) { const q = of[i]; if (q && P.clear[i] > margin && Mid[3 * i] !== 255) { for (let c = 0; c < 3; c += 1) sum[4 * q + c] += Mid[3 * i + c]; sum[4 * q + 3] += 1; } }
  // the share of ink the blur mixes in, by distance from the lines in quarters of a working pixel
  const bins = (margin >> 2) + 1; const got = new Float64Array(bins); const full = new Float64Array(bins);
  for (let i = 0; i < of.length; i += 1) {
    const q = of[i]; if (!q || P.clear[i] > margin || sum[4 * q + 3] < 8 || Mid[3 * i] === 255) continue;
    const b = P.clear[i] >> 2; const m = sum[4 * q + 3];
    for (let c = 0; c < 3; c += 1) { const clean = sum[4 * q + c] / m - BLUR_INK; if (clean > 40) { full[b] += clean; got[b] += clean - (Mid[3 * i + c] - BLUR_INK); } }
  }
  const mix = new Float32Array(bins); for (let b = bins - 1; b >= 0; b -= 1) mix[b] = full[b] ? clamp(got[b] / full[b], b < bins - 1 ? mix[b + 1] : 0, 0.7) : b < bins - 1 ? mix[b + 1] : 0;
  const u0 = Math.max(0, Math.floor(masks.x * s)); const u1 = Math.min(w, Math.ceil((masks.x + sw / masks.s) * s)); const v0 = Math.max(0, Math.floor(masks.y * s)); const v1 = Math.min(h, Math.ceil((masks.y + sh / masks.s) * s));
  const at = (u, v) => { const x = Math.floor((u + 0.5) * k - masks.x * masks.s); const y = Math.floor((v + 0.5) * k - masks.y * masks.s); return x >= 0 && y >= 0 && x < sw && y < sh ? y * sw + x : -1; };
  // the space that covers most of each sprite pixel
  const tally = new Map(); const space = new Uint16Array(n);
  for (let v = v0; v < v1; v += 1) for (let u = u0; u < u1; u += 1) { const i = v * w + u; const q = of[i]; const j = q ? at(u, v) : -1; if (j >= 0 && owner[j] === P.part[i]) { const key = j * 65536 + q; tally.set(key, (tally.get(key) || 0) + 1); } }
  const best = new Uint16Array(n); for (const [key, c] of tally) { const q = key % 65536; const j = (key - q) / 65536; if (c > best[j]) { best[j] = c; space[j] = q; } }
  const rgb = new Float32Array(n * 3); const cnt = new Uint16Array(n); const mean = new Float64Array(4 * (many + 1));
  for (let v = v0; v < v1; v += 1) {
    for (let u = u0; u < u1; u += 1) {
      const i = v * w + u; const q = of[i]; if (!q || P.clear[i] <= least[q] || Mid[3 * i] === 255) continue;
      const a = P.clear[i] > margin ? 0 : mix[P.clear[i] >> 2]; const j = at(u, v); const mine = j >= 0 && space[j] === q;
      for (let c = 0; c < 3; c += 1) { const x = clamp((Mid[3 * i + c] - a * BLUR_INK) / (1 - a), 0, 254); mean[4 * q + c] += x; if (mine) rgb[3 * j + c] += x; }
      mean[4 * q + 3] += 1; if (mine) cnt[j] += 1;
    }
  }
  const have = new Uint8Array(n);
  for (let j = 0; j < n; j += 1) {
    const q = space[j]; if (cnt[j]) { have[j] = 1; for (let c = 0; c < 3; c += 1) rgb[3 * j + c] /= cnt[j] * WHITE; } else if (q && mean[4 * q + 3]) { have[j] = 1; cnt[j] = 1; for (let c = 0; c < 3; c += 1) rgb[3 * j + c] = mean[4 * q + c] / (mean[4 * q + 3] * WHITE); }
  }
  growIn(rgb, have, masks);
  return { rgb, cnt };
}

/** A sprite ({ w, h, pal, px } and maybe ink) as RGBA bytes for a canvas: empty pixels clear, ink in the game's ink color. */
export function spriteRgba(sp, ink = sp.ink) {
  const out = new Uint8ClampedArray(sp.w * sp.h * 4); const cols = sp.pal.map(unhex); const dark = unhex(INK);
  for (let i = 0; i < sp.w * sp.h; i += 1) {
    const c = ink && ink[i] ? dark : sp.px[i] ? cols[sp.px[i] - 1] : null; if (!c) continue;
    out[4 * i] = c[0]; out[4 * i + 1] = c[1]; out[4 * i + 2] = c[2]; out[4 * i + 3] = 255;
  }
  return out;
}

// ---------- step 11: the boxes ----------

// A box of the evened-out sheet averaged down to W x H cells: colors (paper = 1) and, for each cell, the darkest thing in it.
function shrinkBox(Mid, box, W, H) {
  const { w, s } = WORK; const inset = 1.8; const u0 = Math.ceil((box[0] + inset) * s); const u1 = Math.floor((box[0] + box[2] - inset) * s); const v0 = Math.ceil((box[1] + inset) * s); const v1 = Math.floor((box[1] + box[3] - inset) * s);
  const rgb = new Float32Array(W * H * 3); const cnt = new Uint16Array(W * H); const dark = new Float32Array(W * H);
  for (let v = v0; v < v1; v += 1) {
    for (let u = u0; u < u1; u += 1) {
      const i = 3 * (v * w + u); if (Mid[i] === 255) continue;
      const j = Math.floor(((v - v0) * H) / (v1 - v0)) * W + Math.floor(((u - u0) * W) / (u1 - u0));
      rgb[3 * j] += Mid[i]; rgb[3 * j + 1] += Mid[i + 1]; rgb[3 * j + 2] += Mid[i + 2]; cnt[j] += 1;
      const d = WHITE - Math.min(Mid[i], Mid[i + 1], Mid[i + 2]); if (d > dark[j]) dark[j] = d;
    }
  }
  for (let j = 0; j < W * H; j += 1) { const d = (cnt[j] || 1) * WHITE; for (let c = 0; c < 3; c += 1) rgb[3 * j + c] = cnt[j] ? rgb[3 * j + c] / d : 1; }
  return { rgb, dark };
}

// The name box as a 1-bit picture, 96 x 24, a row at a time, 8 pixels a byte. A cell is ink when the darkest thing in
// it is dark enough, measured against the box's own darkest strokes, so thin light pencil still writes.
function nameTag(Mid, box) {
  const W = 96; const H = 24; const { dark } = shrinkBox(Mid, box, W, H);
  const top = Float32Array.from(dark).sort()[Math.floor(W * H * 0.97)]; const bits = new Uint8Array((W * H) / 8);
  if (top < 26) return { w: W, h: H, bits, blank: true };
  const cut = Math.max(22, 0.45 * top);
  for (let j = 0; j < W * H; j += 1) if (dark[j] >= cut) bits[j >> 3] |= 128 >> (j & 7);
  return { w: W, h: H, bits, blank: false };
}

// The snack box as a 32 x 32 sprite of the kid's own colors, paper left empty. Null when nothing was drawn.
function snackSprite(Mid, box) {
  const W = 32; const { rgb } = shrinkBox(Mid, box, W, W); const sp = paint(rgb, new Uint8Array(W * W).fill(1), W * W, 15, false);
  let drawn = 0; for (let j = 0; j < W * W; j += 1) if (sp.px[j]) drawn += 1;
  return drawn < 8 ? null : { w: W, h: W, pal: sp.pal, px: sp.px };
}

// ---------- step 12: pack ----------

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function b64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]; const b = bytes[i + 1] ?? 0; const c = bytes[i + 2] ?? 0;
    s += B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)] + (i + 1 < bytes.length ? B64[((b & 15) << 2) | (c >> 6)] : '=') + (i + 2 < bytes.length ? B64[c & 63] : '=');
  }
  return s;
}
function unb64(s) {
  const text = s.replace(/=+$/, ''); const out = new Uint8Array(Math.floor((text.length * 3) / 4)); let acc = 0; let bits = 0; let o = 0;
  for (let i = 0; i < text.length; i += 1) { acc = (acc << 6) | B64.indexOf(text[i]); bits += 6; if (bits >= 8) { bits -= 8; out[o] = (acc >> bits) & 255; o += 1; } }
  return out;
}
// Palette numbers, 4 bits a pixel. A run of empty pixels is a 0 followed by its length less one, 3 bits to a nibble, low bits first, the top bit meaning "more".
// wide (a palette of more than 15 colors): a pixel is two nibbles, one more than the number's high half (never 0), then its low half.
function squeeze(px, wide = false) {
  const nib = [];
  for (let i = 0; i < px.length; i += 1) {
    if (px[i]) { if (wide) nib.push(1 + ((px[i] - 1) >> 4), (px[i] - 1) & 15); else nib.push(px[i]); continue; }
    let run = 0; while (i + 1 < px.length && !px[i + 1]) { run += 1; i += 1; }
    nib.push(0);
    do { nib.push((run & 7) | (run > 7 ? 8 : 0)); run >>= 3; } while (run);
  }
  const out = new Uint8Array((nib.length + 1) >> 1);
  for (let k = 0; k < nib.length; k += 1) out[k >> 1] |= k & 1 ? nib[k] : nib[k] << 4;
  return out;
}
function unsqueeze(bytes, n, wide = false) {
  const px = new Uint8Array(n); let k = 0; const nib = () => { const v = k & 1 ? bytes[k >> 1] & 15 : bytes[k >> 1] >> 4; k += 1; return v; };
  for (let i = 0; i < n; i += 1) {
    const v = nib(); if (v) { px[i] = wide ? (v - 1) * 16 + nib() + 1 : v; continue; }
    let run = 0; let shift = 0; let more = 8;
    while (more) { const q = nib(); run |= (q & 7) << shift; shift += 3; more = q & 8; }
    i += run;
  }
  return px;
}
const spritePack = (sp) => ({ w: sp.w, h: sp.h, pal: sp.pal.map((c) => c.slice(1)).join(''), px: b64(squeeze(sp.px, sp.pal.length > 15)) });
const spriteUnpack = (d) => ({ w: d.w, h: d.h, pal: (d.pal.match(/.{6}/g) || []).map((c) => `#${c}`), px: unsqueeze(unb64(d.px), d.w * d.h, d.pal.length > 90) });

/**
 * The stored form of a scan (the art document's own fields): { v: 1, w, h, pal, px, tag,
 * snack }. pal is the colors' hex run together, px the picture in base64 (4 bits a pixel, 8 when pal has
 * more than 15 colors, empty runs squeezed), tag the 96 x 24 name picture in base64 or null, snack a small
 * { w, h, pal, px } or null. The ink and the parts are not stored: partMasks(template) cuts
 * and re-inks the picture on load, and the puppet paints in again what the parts hide.
 */
export function pack(scan) {
  return { v: 1, ...spritePack(scan.lookA), tag: scan.name && !scan.name.blank ? b64(scan.name.bits) : null, snack: scan.snack ? spritePack(scan.snack) : null };
}
/** A stored picture opened up again: { w, h, pal, px, name: { w, h, bits } | null, snack: { w, h, pal, px } | null }. */
export function unpack(doc) {
  return { ...spriteUnpack(doc), name: doc.tag ? { w: 96, h: 24, bits: unb64(doc.tag), blank: false } : null, snack: doc.snack ? spriteUnpack(doc.snack) : null };
}

// ---------- the whole scan ----------

/**
 * Scans three to five grabbed frames ({ data: RGBA bytes, width, height }, as ImageData is)
 * of one page. pages is the list of templates the page may be (PAGES, and PATCHES when the
 * color test may be shown); opts.expect is the id of the page the kid chose, opts.keep adds
 * the flattened, evened-out sheet as `sheet` for looking at.
 *
 * Returns { ok: false, reason, text, frames, timings } when no page could be read, else
 * { ok: true, page, n, markers, frames, lookA, lookB, name, snack, packed, bytes, timings,
 *   warnings, stats }:
 * - page, n: the template's id and number. The strip on the paper wins over opts.expect.
 * - markers: how many of the five squares every used frame showed (4 or 5).
 * - frames: one per frame given, { ok, found, n, H, bend }; pageToFrame() uses the last two.
 * - lookA: { w, h, pal, px, ink } the kid's real coloring: px holds 0 for empty or 1 + an
 *   index into pal (up to 15 '#rrggbb', 32 on a fine page), the color of the part on top at that pixel; ink marks
 *   the template's outlines, lines and solid shapes that show, to draw on top.
 * - lookB: the same shape with every part filled with its main color; colors maps part id
 *   to that color.
 * - name: { w: 96, h: 24, bits, blank } the name box, 1 bit a pixel; snack: a 32 x 32
 *   { w, h, pal, px } or null; both null on a page without those boxes.
 * - packed: pack() of this scan; bytes: its size as JSON.
 * - timings: milliseconds per step and in total.
 * - warnings: [{ code, text }] with code a key of WARNINGS.
 * - stats: { colored, glare, paper } the share of the animal that is not paper, the share
 *   blown out in every frame, and how bright the paper was (0..255).
 * For the PATCHES sheet the answer has `patches` in place of the looks: one
 * { id, medium, press, hue, rgb, light, tint, rough, paper } a box, colors with paper as 255.
 */
export function scanPage(frames, pages, opts = {}) {
  const T = {}; const start = now(); let t0 = start;
  const lap = (k) => { const t = now(); T[k] = (T[k] || 0) + t - t0; t0 = t; };
  const done = (o) => { T.total = now() - start; for (const k of Object.keys(T)) T[k] = Math.round(T[k] * 10) / 10; return { ...o, timings: T }; };
  const seen = frames.map((f) => {
    const g = toGrey(f.data, f.width, f.height, Math.max(1, Math.round(f.width / 1000)));
    return { f, g, lay: layPage(findMarkers(g.data, g.w, g.h), g.data, g.w, g.h) };
  });
  lap('find');
  const info = seen.map((s) => ({ ok: !!s.lay, found: s.lay ? s.lay.found : 0, n: s.lay ? s.lay.n : null }));
  const good = seen.filter((s) => s.lay); const warn = new Set();
  if (!good.length) return done({ ok: false, reason: 'no-page', text: HINTS.page, frames: info });
  // which page: the number most frames read off the strip
  const votes = new Map(); for (const s of good) if (s.lay.n !== null) votes.set(s.lay.n, (votes.get(s.lay.n) || 0) + 1);
  let n = null; for (const [k, v] of votes) if (n === null || v > votes.get(n)) n = k;
  const want = pages.find((p) => p.id === opts.expect); let page = pages.find((p) => p.n === n);
  if (n === null) { page = want; warn.add('number'); } else if (want && page && page.id !== want.id) warn.add('page');
  if (!page) return done({ ok: false, reason: n === null ? 'no-number' : 'unknown-page', text: n === null ? WARNINGS.number : WARNINGS.page, n, frames: info });
  const P = prepare(page, !!opts.keep); lap('prepare');
  const { w, h, s } = WORK; let paper = 0; let markers = 5; let rough = 0;
  for (const sn of good) {
    flattenGrey(sn.g.data, sn.g.w, sn.g.h, sn.lay.H, P.grey, P.wide); ridges(P.grey, P.ridge, P.near);
    const fr = info[seen.indexOf(sn)]; fr.bend = nudge(P.ridge, P); fr.H = upscale(sn.lay.H, sn.g.f); rough = Math.max(rough, coarse(fr.H)); lap('align');
    sn.flat = new Uint8Array(w * h * 3); flattenRgb(sn.f.data, sn.f.width, sn.f.height, fr.H, fr.bend, sn.flat, P.use);
    if (!opts.keep) flattenRgb(sn.f.data, sn.f.width, sn.f.height, fr.H, fr.bend, sn.flat, P.probe);
    lap('flatten');
    paper += evenLight(sn.flat, P) / good.length; markers = Math.min(markers, sn.lay.found); lap('light');
  }
  const Mid = new Uint8Array(w * h * 3); middle(good.map((sn) => sn.flat), P.use, Mid); lap('middle');
  if (good.length < frames.length) warn.add('frames');
  if (markers < 5) warn.add('hidden');
  if (paper < 70) warn.add('dark');
  const warnings = () => [...warn].map((code) => ({ code, text: WARNINGS[code] }));
  const base = { ok: true, page: page.id, n: page.n, markers, frames: info };
  if (opts.keep) base.sheet = { w, h, rgb: Mid };
  if (page.patches) {
    const patches = page.patches.map((p) => {
      let r = 0; let g = 0; let b = 0; let m = 0; let l2 = 0;
      for (let v = Math.ceil((p.y + 3) * s); v < (p.y + p.h - 3) * s; v += 1) for (let u = Math.ceil((p.x + 3) * s); u < (p.x + p.w - 3) * s; u += 1) { const i = 3 * (v * w + u); if (Mid[i] === 255) continue; r += Mid[i]; g += Mid[i + 1]; b += Mid[i + 2]; m += 1; l2 += (0.3 * Mid[i] + 0.59 * Mid[i + 1] + 0.11 * Mid[i + 2]) ** 2; }
      const k = 255 / (WHITE * (m || 1)); const rgb = [r * k, g * k, b * k].map((x) => Math.min(255, Math.round(x))); const light = (0.3 * r + 0.59 * g + 0.11 * b) / (WHITE * (m || 1)); const tint = (Math.max(...rgb) - Math.min(...rgb)) / 255;
      return { id: p.id, medium: p.medium, press: p.press, hue: p.hue, rgb, light: +light.toFixed(3), tint: +tint.toFixed(3), rough: +(Math.sqrt(Math.max(0, l2 / (m || 1) - (light * WHITE) ** 2)) / WHITE).toFixed(3), paper: isPaper(light, tint) };
    });
    lap('colors');
    return done({ ...base, kind: 'patches', patches, warnings: warnings(), stats: { paper: Math.round(paper) } });
  }
  // a printed line's blur darkens the paper beside it, further the coarser the frames: keep that far off the lines
  const masks = partMasks(page); const count = masks.w * masks.h; const { rgb, cnt } = (P.spaces ? takeFine : takeColors)(Mid, P, masks, Math.round(16 * clamp(0.8 + 1.9 * rough, 2.4, 4.8))); lap('colors');
  const A = paint(rgb, masks.owner, count, page.fine ? COLORS_FINE : COLORS, true); lap('reduce');
  // look B: each part's most-used color, counted where the color was really seen
  const paperAt = A.pal[0] === PAPER ? 1 : 0; const tally = page.parts.map(() => new Uint32Array(COLORS_FINE + 2)); let inside = 0; let colored = 0;
  for (let j = 0; j < count; j += 1) if (masks.owner[j] && cnt[j]) { tally[masks.owner[j] - 1][A.px[j]] += 1; inside += 1; if (A.px[j] !== paperAt) colored += 1; }
  const main = tally.map((tl) => { let best = 0; for (let k = 1; k < tl.length; k += 1) if (tl[k] > tl[best]) best = k; return best ? A.pal[best - 1] : PAPER; });
  const palB = [...new Set(main)]; const pxB = new Uint8Array(count); const colors = {};
  for (let j = 0; j < count; j += 1) if (masks.owner[j]) pxB[j] = palB.indexOf(main[masks.owner[j] - 1]) + 1;
  page.parts.forEach((p, k) => { colors[p.id] = main[k]; });
  let glare = 0; let total = 0; for (let i = 0; i < w * h; i += 1) if (P.part[i]) { total += 1; if (Mid[3 * i] === 255) glare += 1; }
  const stats = { colored: +(colored / (inside || 1)).toFixed(3), glare: +(glare / (total || 1)).toFixed(3), paper: Math.round(paper) };
  if (stats.glare > 0.03) warn.add('glare');
  if (stats.colored < 0.08) warn.add('blank');
  const box = boxesFor(page);
  const out = { ...base, lookA: { w: masks.w, h: masks.h, pal: A.pal, px: A.px, ink: masks.ink }, lookB: { w: masks.w, h: masks.h, pal: palB, px: pxB, ink: masks.ink, colors }, name: box.name ? nameTag(Mid, box.name) : null, snack: box.snack ? snackSprite(Mid, box.snack) : null };
  lap('boxes');
  out.packed = pack(out); out.bytes = JSON.stringify(out.packed).length; lap('pack');
  return done({ ...out, warnings: warnings(), stats });
}
