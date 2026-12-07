// The stars of the secret shows (mapshow.js), painted like the maps' own creatures and landmarks:
// shaded forms lit from the upper left, ramps whose shadows lean violet and lights lean warm, each
// part edged in a darker shade of its own color (near-black only in eyes). Each one is drawn for
// the map it plays on, from what that map has: the Forest Village's owl, the sunset wreck's ghost
// and its parrot, the galleon's octopus, the moon worm of the Moon Base's cave, the star whale of
// the Golden Galaxy, a phoenix of Volcano Island's fire and the island's own tiki folk.
//
// Pictures are painted at the size the show needs (k: 1 on a wide view, where the show draws its
// sprites three map pixels to an art pixel; 2/3 on a narrow one), made once and kept in memory
// (remade if the tablet drops them). The arms and the worm bend along a path, so they are painted
// fresh each frame, pixel by pixel into a scratch picture that is then put on the show's canvas.

import { Buf, mix, h2, vnoise, bayer, clamp, lostCanvas } from './pixelkit.js';
import { toCanvas, bounds, mem } from './castlelife.js';
import { tikiGeo } from './volcanolife.js';

// ---------- helpers ----------

/** Is (x, y) inside a polygon? (cell centers) */
function inPoly(poly, x, y) {
  const px = x + 0.5; const py = y + 0.5; let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const [xi, yi] = poly[i]; const [xj, yj] = poly[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** The nearest point of a polyline to (x, y): its distance d and how far along it, t 0..1. */
function near(pts, x, y) {
  let best = { d: Infinity, t: 0 }; let acc = 0; let total = 0;
  const lens = pts.slice(1).map((p, i) => { const l = Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]); total += l; return l; });
  for (let i = 1; i < pts.length; i += 1) {
    const [x0, y0] = pts[i - 1]; const [x1, y1] = pts[i]; const l = lens[i - 1] || 1e-6;
    const u = clamp(((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / (l * l), 0, 1);
    const d = Math.hypot(x - (x0 + (x1 - x0) * u), y - (y0 + (y1 - y0) * u));
    if (d < best.d) best = { d, t: (acc + u * l) / (total || 1) };
    acc += l;
  }
  return best;
}
/** Fills the cells of a polygon: fn(x, y) gives a color (or null), put under tag. */
function poly(b, pts, fn, tag) {
  const xs = pts.map((p) => p[0]); const ys = pts.map((p) => p[1]);
  for (let y = Math.floor(Math.min(...ys)) - 1; y <= Math.ceil(Math.max(...ys)) + 1; y += 1) {
    for (let x = Math.floor(Math.min(...xs)) - 1; x <= Math.ceil(Math.max(...xs)) + 1; x += 1) {
      if (!inPoly(pts, x, y)) continue;
      const c = fn(x, y);
      if (c) b.set(x, y, c, tag);
    }
  }
}
/** Letter rows into a buffer at (x, y) (rounded): pal maps a letter to [color, tag]. */
function rows(b, x, y, grid, pal) {
  const X = Math.round(x); const Y = Math.round(y);
  grid.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) { const p = pal[r[i]]; if (p) b.set(X + i, Y + j, p[0], p[1]); } });
}
/** An outline in a dark shade of each part's own color: edges[tag] = [lit side, shaded side]. */
const edgeOf = (edges, fallback) => (tag, side) => {
  const e = edges[String(tag || '').split(':')[0]] || edges[fallback];
  if (!e) return null;
  return side === 'bottom' || side === 'right' ? e[1] : e[0];
};
/** A one-pixel rim just inside the outline: a touch of light on the lit side, of shade on the other. */
function rimIn(b, skip = [], light = 0.24, dark = 0.18) {
  const edge = (x, y) => !b.get(x, y) || String(b.tag(x, y)).endsWith(':edge');
  const marks = [];
  b.each((x, y) => {
    const c = b.get(x, y); const t = String(b.tag(x, y));
    if (!c || edge(x, y) || skip.includes(t)) return;
    if (edge(x, y - 1) || edge(x - 1, y)) marks.push([x, y, mix(c, '#fff6dc', light)]);
    else if (edge(x, y + 1) || edge(x + 1, y)) marks.push([x, y, mix(c, '#24143a', dark)]);
  });
  for (const [x, y, c] of marks) b.set(x, y, c);
}
/** Pictures of buffers, cut to the box round all of them (flip mirrors them). */
function pictures(bufs, flip = false) {
  const box = bounds(bufs);
  return { box, w: box.w, h: box.h, pics: bufs.map((b) => toCanvas(b, -box.x0, -box.y0, box.w, box.h, flip)) };
}
/** Keeps what make() returns per key, and makes it again if the tablet has dropped its pictures. */
function keeper(make) {
  const kept = new Map();
  return (k) => {
    const old = kept.get(k);
    if (old && !old.pics.some(lostCanvas)) return old;
    const made = make(k);
    kept.set(k, made);
    return made;
  };
}

// ---------- the owl (Forest Village) ----------

// The Forest Village's owl (meadowlife.js has her on her perch at night), on the wing, seen from
// the front: tawny feathers dark to light, her pale face, breast, eyes, beak and talons.
const FTH = ['#2e1c28', '#4a2e30', '#6a4436', '#8e6248', '#ae8058', '#cca070', '#e6c28e'];
const FACE = ['#9a7a62', '#c8a882', '#e6cfa6', '#f6e8c8', '#fffaf0'];
const BREAST = ['#a8865e', '#ccae84', '#e6d0a8', '#f6e8c8'];
const OWL_EYE = { y: ['#ffe066', 'eye'], Y: ['#f0a020', 'eye'], k: ['#2a1418', 'eye'], W: ['#ffffff', 'eye'] };
const BEAK = ['#7a3a10', '#c86a1e', '#f09a3a', '#ffc070'];
const TALON = ['#6a3a10', '#c88a2a', '#f0b040', '#ffd880'];
const OWL_EDGE = { feather: [FTH[1], FTH[0]], face: [FTH[1], FTH[0]], breast: [FTH[1], FTH[0]], eye: [FTH[1], FTH[0]], beak: [BEAK[0], BEAK[0]], talon: [TALON[0], '#4a2408'] };

// her wings (the left one; the right one is its mirror), in art pixels at k = 1 with her middle at
// x 21: the shoulder, the leading edge out to the tip, and the trailing edge back to the body
const OWL_WINGS = {
  up: { lead: [[15, 16], [12, 10], [7, 4], [3, 0]], trail: [[3, 0], [1, 3], [2, 8], [4.5, 13], [8, 17], [12, 20], [16, 21]] },
  down: { lead: [[15, 15], [10, 17], [6, 21], [2, 27]], trail: [[2, 27], [4, 30], [7.5, 31], [11, 29], [14, 26], [17, 22]] },
};
const OWL_MID = 21;

// Art pixels count from the top of the old owl's picture (k = 1), the show's own measure: she
// flies a little lower in it (OWL_DROP), and the buddy hangs from her talons where it hung from the
// old owl's string (OWL_HANG down), her talons closed round its head (5 rows into its picture).
const OWL_DROP = 4;
const OWL_HANG = 36;
const owlGrip = (k) => Math.round(OWL_HANG * k) + 5;

function owlBuf(pose, k) {
  const b = new Buf(Math.ceil(44 * k), Math.ceil(40 * k), 3);
  const K = (p) => p.map(([x, y]) => [x * k, (y + OWL_DROP) * k]);
  const cx = OWL_MID * k;
  // the wings, behind the body: soft pale coverts along the leading edge, barred flight feathers
  // fanning out behind them, darker toward the tips, each feather's end a little notch
  for (const side of [-1, 1]) {
    const W = OWL_WINGS[pose];
    const flipX = (p) => p.map(([x, y]) => [side < 0 ? x : 2 * OWL_MID - x, y]);
    const lead = K(flipX(W.lead)); const trail = K(flipX(W.trail));
    const shape = [...lead, ...trail.slice(1)];
    const tip = lead[lead.length - 1]; const sh = lead[0];
    const span = Math.hypot(tip[0] - sh[0], tip[1] - sh[1]);
    poly(b, shape, (x, y) => {
      const X = x + 0.5; const Y = y + 0.5;
      const dl = near(lead, X, Y).d; const tr = near(trail, X, Y); const dt = tr.d;
      const v = dl / (dl + dt + 1e-6); // 0 on the leading edge, 1 on the trailing one
      const u = Math.hypot(X - sh[0], Y - sh[1]) / span; // 0 at the shoulder, 1 at the tip
      // the notches between the feathers' ends along the trailing edge
      if (dt < 1 && Math.floor(tr.t * 9 * k + 0.5) !== Math.floor(tr.t * 9 * k + 0.15)) return null;
      if (v < 0.3) return dl < 1 ? FTH[6] : (h2(x, y, 3) < 0.2 ? FTH[4] : FTH[5]);
      const bar = Math.floor(dt / (2 * k + 0.6)) % 2 === 0; // bands across the feathers
      const base = u > 0.6 ? 2 : 3;
      return FTH[bar ? base + 1 : base] ;
    }, 'feather');
  }
  // the body: an egg, lit from the upper left; the breast pale and speckled below the face
  const by = (19 + OWL_DROP) * k; const rx = 7.6 * k; const ryT = 10 * k; const ryB = 11 * k;
  for (let y = Math.floor(by - ryT); y <= by + ryB; y += 1) {
    for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x += 1) {
      const nx = (x + 0.5 - cx) / rx; const ny = (y + 0.5 - by) / (y + 0.5 < by ? ryT : ryB);
      const e = nx * nx + ny * ny;
      if (e > 1) continue;
      const l = -nx * 0.55 - ny * 0.45 + Math.sqrt(Math.max(0, 1 - e)) * 0.5;
      if (y + 0.5 > by + 1.5 * k && Math.abs(nx) < 0.72) {
        let c = BREAST[l > 0.55 ? 3 : l > 0.2 ? 2 : l > -0.2 ? 1 : 0];
        // little brown chevrons down the breast
        const gx = Math.round((x + 0.5 - cx) / (2.6 * k)); const gy = Math.floor((y - by) / (2.6 * k));
        const mx = cx + gx * 2.6 * k + (gy % 2 ? 1.3 * k : 0); const my = by + gy * 2.6 * k + 2 * k;
        if (Math.abs(x + 0.5 - mx) < 0.9 && Math.abs(y + 0.5 - my - Math.abs(x + 0.5 - mx) * 0.6) < 0.6 && y < by + ryB - 1.5) c = FTH[3];
        b.set(x, y, c, 'breast');
      } else {
        b.set(x, y, FTH[l > 0.62 ? 5 : l > 0.3 ? 4 : l > -0.1 ? 3 : l > -0.45 ? 2 : 1], 'feather');
      }
    }
  }
  // ear tufts
  for (const s of [-1, 1]) {
    poly(b, K([[OWL_MID + s * 2.5, 10.5], [OWL_MID + s * 7.2, 5.4], [OWL_MID + s * 6.6, 10.5]]), (x, y) => (y + 0.5 < (7.5 + OWL_DROP) * k ? FTH[2] : s < 0 ? FTH[5] : FTH[3]), 'feather');
  }
  // the face: two round pale discs with a darker ruff round them
  const fy = (14 + OWL_DROP) * k; const fr = 4.7 * k;
  for (const s of [-1, 1]) {
    const fx = cx + s * 3.5 * k;
    for (let y = Math.floor(fy - fr - 1); y <= fy + fr + 1; y += 1) {
      for (let x = Math.floor(fx - fr - 1); x <= fx + fr + 1; x += 1) {
        const d = Math.hypot(x + 0.5 - fx, y + 0.5 - fy) / fr;
        if (d > 1) continue;
        if (s > 0 && x + 0.5 < cx) continue; // the left disc is in front at the middle
        const l = -(x + 0.5 - fx) / fr * 0.5 - (y + 0.5 - fy) / fr * 0.6;
        b.set(x, y, d > 0.82 ? (l > 0 ? FTH[4] : FTH[3]) : FACE[l > 0.35 ? 4 : l > -0.1 ? 3 : l > -0.5 ? 2 : 1], 'face');
      }
    }
  }
  // the eyes, big and gold, and the beak between them
  const eye = k > 0.9 ? ['.yy.', 'yWky', 'ykkY', '.YY.'] : ['yy.', 'yWk', '.kY'];
  const eo = k > 0.9 ? 2 : 1.5;
  for (const s of [-1, 1]) rows(b, cx + s * 3.6 * k - eo, fy - eo, eye, OWL_EYE);
  rows(b, cx - 1, fy + 1.2 * k, k > 0.9 ? ['oO', 'oO', '.o'] : ['oO', '.o'], { o: [BEAK[2], 'beak'], O: [BEAK[1], 'beak'] });
  // the legs, feathered, and the talons (drawn again over the buddy, so they hold on)
  // (the legs first, so the soft feathered thighs sit over their tops)
  const g = owlGrip(k);
  for (const s of [-1, 1]) {
    const lx = Math.round(cx + s * 2.6 * k - 0.5);
    for (let y = Math.round(by + ryB - 2); y < g; y += 1) { b.set(lx, y, TALON[2], 'talon'); b.set(lx + 1, y, TALON[1], 'talon'); }
    const tx = cx + s * 2.8 * k; const ty = by + ryB - 0.5; const trx = 2.6 * k + 0.4; const tr = Math.max(2, (g - 2.5 - ty) * 0.6);
    for (let y = Math.floor(ty - tr); y <= ty + tr; y += 1) {
      for (let x = Math.floor(tx - trx - 1); x <= tx + trx + 1; x += 1) {
        const nx = (x + 0.5 - tx) / trx; const ny = (y + 0.5 - ty) / tr;
        if (nx * nx + ny * ny > 1 || y + 0.5 > g - 2) continue;
        const l = -nx * 0.6 - ny * 0.7;
        b.set(x, y, BREAST[l > 0.35 ? 3 : l > -0.2 ? 2 : 1], 'breast');
      }
    }
  }
  owlTalons(b, k, 'talon');
  return b;
}
/** The talons, curled round (each foot three toes, the claws darker at their tips). */
function owlTalons(b, k, tag) {
  const cx = OWL_MID * k; const ty = owlGrip(k);
  for (const s of [-1, 1]) {
    const lx = Math.round(cx + s * 2.6 * k - 0.5);
    rows(b, lx - 1, ty, ['tTTt', 'c..c'], { t: [TALON[2], tag], T: [TALON[3], tag], c: [TALON[1], tag] });
  }
}
/**
 * The owl's pictures, wings up and down (one size), w x h; mid: her middle from the picture's left;
 * top: how far below the old owl's top her picture's top is; feet: her talons alone (a picture the
 * same size), to draw again over the buddy she carries; hang: where the buddy's top goes, from the
 * old owl's top.
 */
export const owlFrames = keeper((k) => {
  const bufs = ['up', 'down'].map((pose) => { const b = owlBuf(pose, k); b.outline(edgeOf(OWL_EDGE, 'feather')); rimIn(b, ['eye', 'beak', 'talon']); return b; });
  const P = pictures(bufs);
  const fb = new Buf(Math.ceil(44 * k), Math.ceil(40 * k), 3); owlTalons(fb, k, 'talon'); fb.outline(edgeOf(OWL_EDGE, 'talon'));
  const feet = toCanvas(fb, -P.box.x0, -P.box.y0, P.w, P.h);
  return { ...P, up: P.pics[0], down: P.pics[1], feet, pics: [...P.pics, feet], mid: OWL_MID * k - P.box.x0, top: P.box.y0, hang: Math.round(OWL_HANG * k) };
});

// ---------- shared painting ----------

/** A shaded oval (tilted by a radians): fn(l, nx, ny, x, y) gives a cell's color from how lit it is (l about -1..1.4). */
function oval(b, cx, cy, rx, ry, a, fn, tag) {
  const c = Math.cos(a); const s = Math.sin(a); const R = Math.max(rx, ry) + 1;
  for (let y = Math.floor(cy - R); y <= cy + R; y += 1) {
    for (let x = Math.floor(cx - R); x <= cx + R; x += 1) {
      const dx = x + 0.5 - cx; const dy = y + 0.5 - cy;
      const nx = (dx * c + dy * s) / rx; const ny = (-dx * s + dy * c) / ry;
      const e = nx * nx + ny * ny;
      if (e > 1) continue;
      // the light from the upper left, on the oval as it sits (not as it is tilted)
      const wx = dx / R; const wy = dy / R;
      const l = -wx * 0.7 - wy * 0.8 + Math.sqrt(Math.max(0, 1 - e)) * 0.55;
      const col = fn(l, nx, ny, x, y);
      if (col) b.set(x, y, col, tag);
    }
  }
}
/** A ramp step for a light l (cuts: where each step up begins). */
const step = (ramp, l, cuts) => { let i = 0; while (i < cuts.length && l >= cuts[i]) i += 1; return ramp[Math.min(ramp.length - 1, i)]; };

/**
 * A feathered wing from its leading edge (shoulder to tip) and trailing edge (tip back to the body):
 * paint(u, v, dt, t, x, y) colors a cell (u 0 at the shoulder .. 1 at the tip, v 0 on the leading
 * edge .. 1 on the trailing one, dt how far in from the trailing edge, t how far along it); the
 * feathers' ends are notched along the trailing edge, `notches` of them.
 */
function wing(b, lead, trail, notches, paint, tag) {
  const tip = lead[lead.length - 1]; const sh = lead[0];
  const span = Math.hypot(tip[0] - sh[0], tip[1] - sh[1]);
  poly(b, [...lead, ...trail.slice(1)], (x, y) => {
    const X = x + 0.5; const Y = y + 0.5;
    const dl = near(lead, X, Y).d; const tr = near(trail, X, Y);
    if (tr.d < 1 && Math.floor(tr.t * notches + 0.5) !== Math.floor(tr.t * notches + 0.2)) return null;
    return paint(Math.hypot(X - sh[0], Y - sh[1]) / span, dl / (dl + tr.d + 1e-6), tr.d, tr.t, x, y);
  }, tag);
}

// ---------- the parrot (Sunset Beach) ----------

// The scarlet macaw that keeps watch from the wreck's crow's nest (wreckart.js), flying: red, a
// yellow band and green on its wings, blue flight feathers and tail tip, a white face, an ivory beak.
const RED = ['#4a0a22', '#7e1430', '#b81e36', '#e0303e', '#f45a4e', '#ff8a6a', '#ffbe96'];
const YEL = ['#9a5a0a', '#e09a18', '#ffd23f', '#fff09a'];
const GRN = ['#0e4a3a', '#16784a', '#2ea85a', '#5ad070', '#a0ec98'];
const BLU = ['#141e5a', '#1e3a9a', '#2e64d0', '#4a96f0', '#8ac8ff'];
const IVORY = ['#8a7a6a', '#c8b8a0', '#ece2d0', '#fffaf0'];
const PARROT_EDGE = { red: ['#5a0c22', '#38061a'], yel: ['#7a4208', '#5a3006'], grn: ['#0e4a3a', '#082e26'], blu: ['#16205e', '#0c1240'], beak: ['#5a4a3a', '#3a2a22'], face: ['#7a5a62', '#5a3a48'], eye: ['#5a0c22', '#38061a'] };

// its near wing, facing left (k = 1): the shoulder, the leading edge out to the tip, the trailing edge back
const PARROT_WINGS = {
  up: { lead: [[13, 11], [16, 5], [20, 1], [25, 0]], trail: [[25, 0], [26.5, 2], [25, 6], [22.5, 10], [19, 13.5], [15, 15]] },
  down: { lead: [[13, 12], [16, 17], [19, 22], [21, 27]], trail: [[21, 27], [23.5, 26.5], [24.5, 22], [23, 17.5], [20, 14]] },
};

function parrotBuf(pose, k) {
  const b = new Buf(Math.ceil(38 * k), Math.ceil(30 * k), 3);
  const K = (p) => p.map(([x, y]) => [x * k, y * k]);
  // the far wing, a step darker, peeking out behind the body
  if (pose === 'up') wing(b, K([[12, 11], [13.5, 5], [16, 1], [19, 0]]), K([[19, 0], [19.5, 3], [17.5, 8], [15, 12]]), 4, (u, v) => (v < 0.35 ? GRN[1] : BLU[1]), 'blu');
  else wing(b, K([[12, 13], [13, 18], [14, 22], [15, 25]]), K([[15, 25], [17, 24], [17.5, 19], [16, 15]]), 4, (u, v) => (v < 0.35 ? GRN[1] : BLU[1]), 'blu');
  // the tail: long, red at its root, blue toward its tip, the feathers parted down the middle
  poly(b, K([[18, 12.5], [30, 18], [36, 21.2], [36.4, 22.6], [34.5, 23.2], [29, 21.6], [17, 18.5]]), (x, y) => {
    const u = (x + 0.5 - 17 * k) / (19 * k);
    const mid = Math.abs((y + 0.5) - (12.5 + (x + 0.5 - 18 * k) / k * 0.39 + 2.9) * k) < 0.6 * k + 0.2;
    const blue = u > 0.55;
    const R = blue ? BLU : RED;
    return mid ? R[blue ? 1 : 2] : (y + 0.5 < (12.5 + (x + 0.5 - 18 * k) / k * 0.39 + 2.9) * k ? R[blue ? 3 : 4] : R[blue ? 2 : 3]);
  }, 'red');
  b.each((x, y) => { if (b.tag(x, y) === 'red' && x + 0.5 > 26.5 * k) b.set(x, y, b.get(x, y), 'blu'); });
  // the body, tipped down toward its tail, and the head
  oval(b, 15 * k, 14 * k, 7.6 * k, 4.8 * k, 0.38, (l) => step(RED, l, [-0.35, 0, 0.3, 0.62, 0.9]), 'red');
  oval(b, 8.8 * k, 9.2 * k, 4.6 * k, 4.4 * k, 0, (l) => step(RED, l, [-0.4, -0.05, 0.3, 0.62, 0.95]), 'red');
  // the white face round its eye, with fine red lines
  oval(b, 7.6 * k, 10 * k, 2.8 * k, 2.3 * k, 0.2, (l, nx, ny, x, y) => ((y % 2 === 0 && nx < 0.2 && k > 0.9) ? '#f4d2d0' : l > 0.4 ? IVORY[3] : IVORY[2]), 'face');
  // the beak: the ivory upper bill hooked down over the dark lower one
  poly(b, K([[5.4, 11.6], [3.6, 12.4], [3.4, 14.4], [5.2, 14.6], [6.4, 13]]), () => '#2e2230', 'beak');
  poly(b, K([[5.6, 7.2], [3.2, 8], [1.5, 10], [1.1, 12.6], [1.9, 14.1], [2.8, 13.2], [3.9, 11.6], [5.8, 11.4]]), (x, y) => {
    const l = -(x + 0.5 - 3.5 * k) * 0.5 - (y + 0.5 - 10 * k) * 0.6;
    return y + 0.5 > 12.6 * k ? IVORY[0] : l > 1 ? IVORY[3] : l > -1 ? IVORY[2] : IVORY[1];
  }, 'beak');
  // the eye: a pale ring, a dark pupil with a glint
  rows(b, 7.3 * k - (k > 0.9 ? 1 : 0.5), 9.2 * k - (k > 0.9 ? 1 : 0.5), k > 0.9 ? ['.yy', 'ykW', 'ykk'] : ['kW', 'kk'], { y: ['#fff2c0', 'eye'], k: ['#1a0e18', 'eye'], W: ['#ffffff', 'eye'] });
  // the near wing over all: red coverts at the shoulder, a yellow band, green, then blue flight feathers
  const W = PARROT_WINGS[pose];
  wing(b, K(W.lead), K(W.trail), 6, (u, v, dt) => {
    if (v < 0.22 && u < 0.5) return v < 0.08 ? RED[5] : RED[4];
    if (v < 0.36 && u < 0.62) return v < 0.29 ? YEL[3] : YEL[2];
    if (v < 0.5) return u > 0.7 ? BLU[3] : v < 0.43 ? GRN[3] : GRN[2];
    return dt < 1.4 ? BLU[1] : Math.floor(dt / (1.6 * k + 0.4)) % 2 ? BLU[2] : BLU[3];
  }, 'blu');
  b.each((x, y) => {
    const c = b.get(x, y);
    if (b.tag(x, y) !== 'blu') return;
    if (RED.includes(c)) b.set(x, y, c, 'red'); else if (YEL.includes(c)) b.set(x, y, c, 'yel'); else if (GRN.includes(c)) b.set(x, y, c, 'grn');
  });
  // its feet, tucked up under it
  rows(b, 14 * k, 18.6 * k, k > 0.9 ? ['gG.g', '.gg.'] : ['gg'], { g: ['#5a4a5a', 'beak'], G: ['#8a7a8a', 'beak'] });
  return b;
}
/** The parrot's pictures facing left, wings up and down (one size), w x h. */
export const parrotFrames = keeper((k) => {
  const bufs = ['up', 'down'].map((pose) => { const b = parrotBuf(pose, k); b.outline(edgeOf(PARROT_EDGE, 'red')); rimIn(b, ['eye', 'beak', 'face'], 0.16, 0.12); return b; });
  const P = pictures(bufs);
  return { ...P, up: P.pics[0], down: P.pics[1] };
});

// ---------- the ghost ship (Sunset Beach) ----------

// The sunset wreck as it sailed once (wreckart.js), come back as a ghost: a galleon all in glowing
// sea-glass teal, its planks in deepening shades under a bright gunwale and wale, its gun ports and
// stern windows lit from inside, a raised stern castle, one mast with a square mainsail hanging
// from its yard (bellied by a wind that is not there, its hem in tatters, holes worn through it), a
// jib out to the bowsprit, a thin pennant at the masthead, and a ragged hem where it rises out of
// the waves. In art pixels from the old ship's picture's corner (k = 1): its waist deck at row 24,
// where the buddy stands; facing right.
const GH = ['#0e2a32', '#16424a', '#20605e', '#2e8274', '#4aa892', '#7ad2b8', '#b8f4de', '#f0fff8'];
const SAILC = ['#3a7674', '#62a49a', '#8ecabc', '#bce8d8', '#e2fcf0', '#ffffff'];
const SHIP_EDGE = { hull: [GH[1], GH[0]], sail: ['#24585a', '#183e42'], glow: [GH[1], GH[0]], flag: [GH[2], GH[1]], rig: [null, null] };
const DECK = 24;

function shipBuf(k) {
  const b = new Buf(Math.ceil(82 * k), Math.ceil(46 * k), 3);
  const K = (p) => p.map(([x, y]) => [x * k, y * k]);
  const X = (v) => v * k;
  const sm = (v) => { const e = clamp(v, 0, 1); return e * e * (3 - 2 * e); };
  const line = (x0, y0, x1, y1, c, tag = 'rig') => { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5); for (let i = 0; i <= n; i += 1) { const x = Math.round(x0 + ((x1 - x0) * i) / n); const y = Math.round(y0 + ((y1 - y0) * i) / n); if (!b.get(x, y)) b.set(x, y, c, tag); } };
  // the hull: a galleon whose sheer sweeps up to a high stern on the left and to the bow on the
  // right, its sides rounding under to the keel; its planks and wale follow the sweep
  const sheer = (x) => DECK - 9 * sm((17 - x) / 14) - 6 * sm((x - 54) / 22) ** 1.4; // the gunwale's top
  const run = (x) => DECK + 4 - 5 * sm((14 - x) / 11) - 4 * sm((x - 56) / 20) ** 1.4; // the wale
  const keel = (x) => X(36.5) + Math.sin(x / X(3.1)) * 0.6;
  const left = (y) => 3 + 5 * clamp((y - 15) / 22, 0, 1) ** 2;
  const right = (y) => 77 - 13 * clamp((y - 17) / 20, 0, 1) ** 1.7;
  for (let y = Math.floor(X(14)); y <= X(40); y += 1) {
    for (let x = Math.floor(X(2)); x <= X(78); x += 1) {
      const ax = (x + 0.5) / k; const ay = (y + 0.5) / k; const Y = y + 0.5;
      if (ay < sheer(ax) || ax < left(ay) || ax > right(ay)) continue;
      if (Y > keel(x) && Y > keel(x) + Math.sin(x * 1.3) * 0.6 + Math.sin(x * 0.37) * 1.6) continue; // the ragged hem, fraying into wisps
      const d = ay - sheer(ax); const w = ay - run(ax);
      const plank = Math.floor(w / 3); const seam = Math.abs((((w % 3) + 3) % 3) - 2.5) < 0.5 / k;
      const butt = Math.floor(ax / 13 + plank * 0.5) !== Math.floor((ax + 1 / k) / 13 + plank * 0.5);
      let c = seam || butt ? GH[3] : plank % 2 ? GH[4] : GH[5];
      if (d < 1.1 / k + 0.1) c = GH[6]; // the gunwale, catching the light
      else if (d < 2.4 && ax > 16 && ax < 60) c = GH[4]; // the bulwark's inner side shows over the waist
      if (Math.abs(w) < 1.1) c = w < 0 ? GH[6] : GH[3]; // the wale
      // shade: lit toward the stern (the light is on the left), darker toward the bow and the hem
      if (ax > 66 && c !== GH[6]) c = GH[Math.max(1, GH.indexOf(c) - 1)];
      if (ay > 33 && c !== GH[6]) c = GH[Math.max(1, GH.indexOf(c) - 1)];
      b.set(x, y, c, 'hull');
    }
  }
  // the gun ports and the stern windows, lit from inside
  const port = k > 0.9 ? ['.gg.', 'gWwg', 'gwwg', '.gg.'] : ['gg', 'Wg'];
  for (const px of [22, 34, 46, 58]) rows(b, X(px) - 1.5, X(run(px) + 4) - 1.5, port, { g: [GH[5], 'glow'], w: [GH[6], 'glow'], W: [GH[7], 'glow'] });
  for (const wx of [6, 10]) rows(b, X(wx) - 1, X(19), k > 0.9 ? ['ggg', 'gWg', 'gwg'] : ['g', 'W'], { g: [GH[5], 'glow'], w: [GH[6], 'glow'], W: [GH[7], 'glow'] });
  // the bowsprit
  for (let i = 0; i < X(7); i += 0.5) { const x = X(73) + i; const y = X(18) - i * 0.75; b.set(Math.round(x), Math.round(y), GH[5], 'hull'); b.set(Math.round(x), Math.round(y) + 1, GH[3], 'hull'); }
  // the mast, from the masthead to the deck, behind the sail and clear below it
  const mx = Math.round(X(44)); const mtop = Math.round(X(0.4));
  for (let y = mtop; y < Math.round(X(sheer(44))); y += 1) { b.set(mx - 1, y, GH[6], 'hull'); b.set(mx, y, GH[4], 'hull'); if (k > 0.9) b.set(mx + 1, y, GH[3], 'hull'); }
  b.set(mx - 1, mtop - 1, GH[7], 'hull'); b.set(mx, mtop - 1, GH[6], 'hull');
  // the forestay, faint, from the masthead to the bowsprit's tip
  line(mx + 1, mtop + 1, X(79.5), X(12.6), GH[4]);
  const sailTone = (l) => SAILC[l > 0.84 ? 5 : l > 0.62 ? 4 : l > 0.4 ? 3 : l > 0.15 ? 2 : l > -0.1 ? 1 : 0];
  // the jib: a slim triangle from high on the forestay out to the bowsprit, clear of the deck
  const luff = [[57, 4.6], [76.5, 12]];
  poly(b, K([[57, 4.4], [76.5, 11.8], [73, 14.6], [68.5, 16.3], [64, 17.2], [61, 12.6], [58.6, 8.2]]), (x, y) => {
    const d = near(K(luff), x + 0.5, y + 0.5).d / k; // how far from its leading edge
    let l = 0.95 - d * 0.085;
    if (k > 0.9 && Math.abs((d % 4.5) - 4) < 0.45) l -= 0.12; // its cloths
    return sailTone(l);
  }, 'sail');
  // the mainsail, hanging from its yard: taller than it is wide, bellied out toward us and lit
  // on its left, its foot sweeping down in the middle and torn into tatters, two holes worn
  // through it (they show what is behind it) and a tear up from its foot
  const sx0 = X(35.6); const sx1 = X(52.4); const st = X(3); const sb = X(19.6);
  const tear = (x, y) => {
    const h1 = Math.hypot((x - X(39.6)) / X(2.1), (y - X(12.4)) / X(1.8)) + Math.sin(x * 2.1 + y) * 0.12; // low on the lit side
    const h2 = Math.hypot((x - X(48.4)) / X(1.4), (y - X(7.2)) / X(1.5)) + Math.sin(x * 1.7 - y) * 0.1; // high on the far side
    return Math.min(h1, h2);
  };
  for (let y = Math.floor(st); y <= sb + 1; y += 1) {
    const v = (y + 0.5 - st) / (sb - st); const cv = clamp(v, 0, 1);
    const bow = Math.sin(cv * Math.PI * 0.8) * X(1.7);
    for (let x = Math.floor(sx0 - X(2)); x <= sx1 + X(2); x += 1) {
      const X0 = x + 0.5; const Y0 = y + 0.5;
      if (X0 < sx0 - bow || X0 > sx1 + bow) continue;
      const cu = clamp((X0 - sx0) / (sx1 - sx0), 0, 1);
      const tat = Math.floor(cu * 7);
      let foot = sb - (1 - Math.sin(cu * Math.PI)) * X(2.6) + [0.4, 1.4, -0.6, 0.6, -1.2, 0.8, -0.4][tat] * k;
      if (Math.abs(X0 - X(45.6)) < X(0.5) + Math.max(0, Y0 - X(14.5)) * 0.45) foot = Math.min(foot, X(14.5)); // the tear
      if (Y0 > foot) continue;
      const hole = tear(X0, Y0);
      if (hole < 1) { b.set(x, y, '#000000', 'hole'); continue; }
      const nx = -Math.cos(cu * Math.PI) * 0.9; const ny = -Math.cos(cv * Math.PI) * 0.3; const nz = Math.sqrt(Math.max(0.05, 1 - nx * nx - ny * ny));
      let l = -nx * 0.6 - ny * 0.35 + nz * 0.55 + 0.08;
      if (k > 0.9 && Math.abs((((X0 - sx0) % X(4)) + X(4)) % X(4) - X(4) + 0.5) < 0.5) l -= 0.08; // its cloths
      if (hole < 1 + 0.9 / k || Y0 > foot - 1) l -= 0.22; // the worn cloth round a hole and along the hem
      b.set(x, y, sailTone(l), 'sail');
    }
  }
  // its yard, whose arms reach a little past it
  const yy = Math.round(st) - 1;
  for (let x = Math.round(sx0 - X(2.4)); x <= sx1 + X(2.4); x += 1) { b.set(x, yy, GH[6], 'hull'); b.set(x, yy + 1, GH[4], 'hull'); }
  // the sheets from its lower corners down to the gunwale
  line(sx0 - 1, X(17.2), X(31), X(sheer(31)) - 1, GH[4]);
  line(sx1 + 1, X(17.2), X(57), X(sheer(57)) - 1, GH[4]);
  // a thin pennant at the masthead, streaming out to the left
  for (let x = Math.round(X(36.5)); x < mx - 1; x += 1) {
    const u = (mx - 1 - x) / (mx - 1 - X(36.5)); const top = mtop - 1 + Math.sin(u * 5) * X(0.6) + u * X(0.5);
    const hgt = u < 0.3 && k > 0.9 ? 2 : 1;
    if (u > 0.82 && x % 2) continue; // its swallow tail
    for (let y = Math.round(top); y < Math.round(top) + hgt; y += 1) b.set(x, y, y === Math.round(top) ? GH[6] : GH[5], 'flag');
  }
  return b;
}
/** The ghost ship's picture, w x h; deck: the spot on its deck where the buddy stands, from the old ship's corner. */
export const ghostShipPic = keeper((k) => {
  const b = shipBuf(k); b.outline(edgeOf(SHIP_EDGE, 'hull')); rimIn(b, ['glow', 'flag', 'rig', 'hole'], 0.2, 0.14);
  b.each((x, y) => { if (b.tag(x, y) === 'hole') b.del(x, y); }); // the sail's holes, see-through
  const P = pictures([b]);
  return { ...P, pic: P.pics[0], x0: P.box.x0, y0: P.box.y0 };
});

// ---------- the octopus (Under the Sea) ----------

// The galleon's big friendly octopus (galleonart.js), awake: its violet mantle lit from the upper
// left with a shine and a few freckles, big round eyes, rosy cheeks, a smile; under it the roots
// of its arms. calm, up (looking up at the chest it throws) and happy (eyes shut in a grin). In art
// pixels from the old octopus's picture's corner (k = 1), 30 x 27, its face in the top 20 rows.
const OC = ['#2a1850', '#3e2a74', '#583e9a', '#7458bc', '#9278d6', '#b49eea', '#d8ccf8'];
const SK = ['#b884c4', '#eabce4', '#fae6f6'];
const OCTO_EDGE = { octo: [OC[1], OC[0]], eye: [OC[0], OC[0]] };

function octoBuf(mood, k) {
  const b = new Buf(Math.ceil(32 * k), Math.ceil(30 * k), 3);
  const X = (v) => v * k;
  // the roots of its arms, curling out under the mantle
  for (const [x0, y0, x1, y1, s] of [[7, 17, 1.5, 26, -1], [12, 19, 9, 27.5, -1], [18, 19, 21, 27.5, 1], [23, 17, 28.5, 26, 1]]) {
    const n = 14;
    for (let i = 0; i <= n; i += 1) {
      const u = i / n; const r = X(2.6 - u * 1.3);
      const cx = X(x0 + (x1 - x0) * u + s * Math.sin(u * Math.PI) * 1.2); const cy = X(y0 + (y1 - y0) * u);
      for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y += 1) {
        for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x += 1) {
          const nx = (x + 0.5 - cx) / r; const ny = (y + 0.5 - cy) / r;
          if (nx * nx + ny * ny > 1) continue;
          const lit = -nx * 0.6 - ny * 0.4;
          b.set(x, y, OC[lit > 0.3 ? 4 : lit > -0.3 ? 3 : 2], 'octo');
        }
      }
    }
  }
  // the mantle: round, a little wider at the bottom
  const hx = X(15); const hy = X(11.5); const rx = X(11.5); const ry = X(11);
  for (let y = Math.floor(hy - ry - 1); y <= hy + ry + 1; y += 1) {
    for (let x = Math.floor(hx - rx - 2); x <= hx + rx + 2; x += 1) {
      const dx = (x + 0.5 - hx) / rx; const dy = (y + 0.5 - hy) / ry;
      const wid = 1 + clamp(dy, 0, 1) * 0.1;
      if ((dx * dx) / (wid * wid) + (dy < 0 ? dy * dy : (dy * 0.85) ** 2) > 1) continue;
      const z = Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy));
      const lit = -dx * 0.5 - dy * 0.6 + z * 0.5;
      let c = lit > 0.78 ? 6 : lit > 0.5 ? 5 : lit > 0.2 ? 4 : lit > -0.15 ? 3 : 2;
      if (Math.hypot((x + 0.5 - X(9.5)) / X(3.2), (y + 0.5 - X(4.2)) / X(1.8)) < 1) c = 6; // the shine
      if (h2(x, y, 9) < 0.06 && c < 6 && c > 2 && dy < 0.1) c -= 1; // freckles
      b.set(x, y, OC[c], 'octo');
    }
  }
  // the eyes: big and round, looking up at the chest when it flies, shut in a grin when it bursts
  for (const s of [-1, 1]) {
    const ex = hx + s * X(5.2); const ey = X(12); const erx = X(2.9) + 0.2; const ery = X(3.4) + 0.2;
    if (mood === 'happy') {
      rows(b, ex - X(2.5), ey - 0.5, k > 0.9 ? ['.ooo.', 'o...o'] : ['.o.', 'o.o'], { o: [OC[0], 'eye'] });
      continue;
    }
    const look = mood === 'up' ? -1 : 0.3;
    for (let y = Math.floor(ey - ery - 1); y <= ey + ery + 1; y += 1) {
      for (let x = Math.floor(ex - erx - 1); x <= ex + erx + 1; x += 1) {
        const e = ((x + 0.5 - ex) / erx) ** 2 + ((y + 0.5 - ey) / ery) ** 2;
        if (e > 1) continue;
        const px = (x + 0.5 - ex - s * X(0.4)) / (erx * 0.58); const py = (y + 0.5 - ey - look * ery * 0.38) / (ery * 0.58);
        b.set(x, y, px * px + py * py < 1 ? '#1a1030' : e > 0.6 && y + 0.5 > ey ? '#e2dcf4' : '#ffffff', 'eye');
      }
    }
    b.set(Math.round(ex - X(0.9) + s * X(0.4)), Math.round(ey + look * ery * 0.38 - X(0.9)), '#ffffff', 'eye'); // the glint
  }
  // rosy cheeks and a smile (open and laughing when happy)
  for (const s of [-1, 1]) rows(b, hx + s * X(8.6) - 1, X(16.5), k > 0.9 ? ['pP'] : ['p'], { p: ['#e07ab8', 'octo'], P: ['#f4a6d4', 'octo'] });
  if (mood === 'happy') rows(b, hx - 2, X(16.2), k > 0.9 ? ['o...o', 'oRRRo', '.oPo.'] : ['o..o', '.oo.'], { o: [OC[0], 'eye'], R: ['#c83a7a', 'eye'], P: ['#ff8ab8', 'eye'] });
  else rows(b, hx - 1.5, X(16.6), k > 0.9 ? ['o..o', '.oo.'] : ['o.o', '.o.'], { o: [OC[0], 'eye'] });
  return b;
}
/** The octopus's head: calm, up and happy pictures, each w x h, drawn at the old picture's corner plus (x0, y0). */
export const octoFrames = keeper((k) => {
  const moods = ['calm', 'up', 'happy'];
  const bufs = moods.map((m) => { const b = octoBuf(m, k); b.outline(edgeOf(OCTO_EDGE, 'octo')); rimIn(b, ['eye'], 0.14, 0.12); return b; });
  const P = pictures(bufs);
  return { ...P, calm: P.pics[0], up: P.pics[1], happy: P.pics[2], x0: P.box.x0, y0: P.box.y0 };
});

// The octopus's arms rise out of the sea and sway, each a tube along the points the show works
// out each frame: lit on its left, edged in its own darkest violets, a row of pale suckers along
// the side it leans to. Painted pixel by pixel into a scratch picture, then put on the show.
const rgb = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const OCR = OC.map(rgb); const SKR = SK.map(rgb);
let scratch = null;
function scratchFor(w, h) {
  if (!scratch || scratch.c.width !== w || scratch.c.height !== h || lostCanvas(scratch.c)) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    scratch = { c, g, img: g.createImageData(w, h), mask: new Uint8Array(w * h) };
  }
  return scratch;
}
/**
 * Paints the arms onto ctx. arms: [{ pts: [{ x, y }] from the root up, r: the radius at each point
 * (filled out to r + 0.3, edged out to r + 1.3, as the old round puffs were), lean: 1 or -1 }].
 */
export function paintArms(ctx, arms) {
  const w = ctx.canvas.width; const h = ctx.canvas.height;
  const S = scratchFor(w, h); const d = S.img.data; const m = S.mask;
  d.fill(0); m.fill(0);
  let X0 = w; let Y0 = h; let X1 = -1; let Y1 = -1;
  const put = (x, y, c, kind) => {
    const i = y * w + x; const j = i * 4;
    d[j] = c[0]; d[j + 1] = c[1]; d[j + 2] = c[2]; d[j + 3] = 255; m[i] = kind;
    if (x < X0) X0 = x; if (x > X1) X1 = x; if (y < Y0) Y0 = y; if (y > Y1) Y1 = y;
  };
  for (const a of arms) {
    const P = a.pts; const R = a.r; const n = P.length;
    if (!n) continue;
    const rmax = Math.max(...R) + 1.3;
    // which bits of the arm come near each row (each bit runs from one point to the next)
    const by0 = Math.max(0, Math.floor(Math.min(...P.map((p) => p.y)) - rmax - 1)); const by1 = Math.min(h - 1, Math.ceil(Math.max(...P.map((p) => p.y)) + rmax + 1));
    const near = Array.from({ length: by1 - by0 + 1 }, () => []);
    for (let i = 0; i < n; i += 1) {
      const p = P[i]; const q = P[Math.min(n - 1, i + 1)];
      const lo = Math.max(by0, Math.floor(Math.min(p.y, q.y) - rmax - 1)); const hi = Math.min(by1, Math.ceil(Math.max(p.y, q.y) + rmax + 1));
      for (let y = lo; y <= hi; y += 1) near[y - by0].push(i);
    }
    for (let y = by0; y <= by1; y += 1) {
      const Y = y + 0.5; const list = near[y - by0];
      if (!list.length) continue;
      let lx = Infinity; let hx = -Infinity;
      for (const i of list) { const p = P[i]; const q = P[Math.min(n - 1, i + 1)]; lx = Math.min(lx, p.x, q.x); hx = Math.max(hx, p.x, q.x); }
      for (let x = Math.max(0, Math.floor(lx - rmax - 1)); x <= Math.min(w - 1, Math.ceil(hx + rmax + 1)); x += 1) {
        const Xc = x + 0.5;
        let best = Infinity; let vx = 0; let vy = 0; let rr = 1;
        for (const i of list) {
          const p = P[i]; const q = P[Math.min(n - 1, i + 1)];
          const sx = q.x - p.x; const sy = q.y - p.y; const L2 = sx * sx + sy * sy;
          const u = L2 ? clamp(((Xc - p.x) * sx + (Y - p.y) * sy) / L2, 0, 1) : 0;
          const cx = p.x + sx * u; const cy = p.y + sy * u; const r = R[i] + (R[Math.min(n - 1, i + 1)] - R[i]) * u;
          const dd = Math.hypot(Xc - cx, Y - cy) - r;
          if (dd < best) { best = dd; vx = Xc - cx; vy = Y - cy; rr = r; }
        }
        if (best > 1.3) continue;
        if (best > 0.3) { put(x, y, vx + vy * 0.4 < 0 ? OCR[1] : OCR[0], 2); continue; }
        const nx = vx / (rr + 0.3); const ny = vy / (rr + 0.3);
        const lit = -nx * 0.7 - ny * 0.3 + Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)) * 0.45;
        put(x, y, OCR[lit > 0.62 ? 5 : lit > 0.25 ? 4 : lit > -0.2 ? 3 : 2], 1);
      }
    }
    // the suckers, on the side it leans to
    for (let i = 2; i < n - 2; i += 2) {
      const r = R[i]; if (r < 2) continue;
      const p = P[i]; const q = P[i + 1]; const dl = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const ux = (-(q.y - p.y) / dl) * a.lean; const uy = ((q.x - p.x) / dl) * a.lean;
      const sx = Math.round(p.x + ux * (r - 1.1) - 0.5); const sy = Math.round(p.y + uy * (r - 1.1) - 0.5);
      if (sx < 0 || sy < 0 || sx >= w || sy + 1 >= h || m[sy * w + sx] !== 1) continue;
      put(sx, sy, r > 3 ? SKR[1] : SKR[2], 1);
      if (r > 3 && m[(sy + 1) * w + sx] === 1) put(sx, sy + 1, SKR[0], 1);
      const ox = sx - Math.sign(ux || 1);
      if (r > 3.6 && ox >= 0 && m[sy * w + ox] === 1) put(ox, sy, SKR[0], 1);
    }
  }
  if (X1 < 0) return;
  S.g.putImageData(S.img, 0, 0, X0, Y0, X1 - X0 + 1, Y1 - Y0 + 1);
  ctx.drawImage(S.c, X0, Y0, X1 - X0 + 1, Y1 - Y0 + 1, X0, Y0, X1 - X0 + 1, Y1 - Y0 + 1);
}

// ---------- the moon worm (Moon Base) ----------

// The shy fluffy moon worm of the Moon Base's cave (caveart.js), out of its cave to give the buddy
// a ride: a string of soft violet puffs, lit across the body from the upper left, a shade darker
// every other one, each one's edge a soft seam over the next, the whole worm edged in its darkest
// violet; a fluffy tuft at the tip of its tail; its head a fluffy puff with big round eyes, rosy
// cheeks, a happy open smile and two antennae with glowing bulbs. As big as the old one was.
const WM = ['#3a2a6e', '#5a46a0', '#8a76d0', '#b4a2ec', '#d6c8fa', '#f0eaff'];
const WMR = WM.map((c) => rgb(c));
const puffs = new Map();
/** A puff of the worm, r round (fluffy at its edge, ph turns its fluff), as a picture: { c, R } (its middle at R, R). */
function wormPuff(r, dark, ph, lift = 0) {
  const key = `${r}|${dark}|${ph}|${lift}`;
  const old = puffs.get(key);
  if (old && !lostCanvas(old.c)) return old;
  const R = Math.ceil(r) + 2; const [c, g] = mem(R * 2 + 1, R * 2 + 1);
  for (let y = -R; y <= R; y += 1) {
    for (let x = -R; x <= R; x += 1) {
      const a = Math.atan2(y, x); const bump = Math.cos(a * 7 + ph) * 0.5 + 0.4;
      const d = Math.hypot(x, y);
      if (d > r + bump) continue;
      const edge = d > r + bump - 1.1;
      const lit = (-x * 0.6 - y * 0.8) / r + Math.sqrt(Math.max(0, 1 - (d / (r + 1)) ** 2)) * 0.6;
      const k = Math.min(5, (lit > 0.95 ? 5 : lit > 0.55 ? 4 : lit > 0.1 ? 3 : 2) + lift);
      g.fillStyle = edge ? WM[0] : WM[Math.max(1, k - dark)];
      g.fillRect(x + R, y + R, 1, 1);
    }
  }
  const made = { c, R };
  puffs.set(key, made);
  return made;
}
const stamp = (ctx, P, x, y) => ctx.drawImage(P.c, Math.round(x) - P.R, Math.round(y) - P.R);
/** One pixel art grid at (x, y): pal maps a letter to a color. */
function grid(ctx, x, y, g, pal) {
  g.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) { const c = pal[r[i]]; if (c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x) + i, Math.round(y) + j, 1, 1); } } });
}

/**
 * Paints the worm onto ctx: segs (its body from behind the head back, as the show works them out:
 * puff k was 5.5 - 0.12k round, drawn tail first), its head at (hx, hy) (it was 6 round), t the
 * show's clock (the antennae sway).
 */
export function paintWorm(ctx, segs, hx, hy, t) {
  const n = segs.length;
  if (n) {
    // the body, pixel by pixel: each pixel belongs to the frontmost puff over it (the ones nearer
    // the head are in front); it is lit as the round body is (across it, from the upper left), a
    // little darker every other puff, and each puff's front edge is a soft seam over the next one
    const w = ctx.canvas.width; const h = ctx.canvas.height;
    const S = scratchFor(w, h); const d = S.img.data;
    const R = segs.map((_, k) => 6.3 - k * 0.12);
    const dir = segs.map((_, k) => { const a = segs[Math.max(0, k - 1)]; const b = segs[Math.min(n - 1, k + 1)]; const dx = b.x - a.x; const dy = b.y - a.y; const l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; });
    const pad = 9;
    const x0 = Math.max(0, Math.floor(Math.min(...segs.map((p) => p.x)) - pad)); const x1 = Math.min(w - 1, Math.ceil(Math.max(...segs.map((p) => p.x)) + pad));
    const y0 = Math.max(0, Math.floor(Math.min(...segs.map((p) => p.y)) - pad)); const y1 = Math.min(h - 1, Math.ceil(Math.max(...segs.map((p) => p.y)) + pad));
    const bw = x1 - x0 + 1; const bh = y1 - y0 + 1;
    for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) d[(y * w + x) * 4 + 3] = 0;
    // each pixel's puff (the frontmost over it: the puffs are laid tail first) and how far it is
    // from that puff's middle; 255: no puff, but close enough to one to be the outline
    const own = new Uint8Array(bw * bh).fill(254); const dist = new Float32Array(bw * bh);
    const put = (x, y, c) => { const j = (y * w + x) * 4; d[j] = c[0]; d[j + 1] = c[1]; d[j + 2] = c[2]; d[j + 3] = 255; };
    for (let k = n - 1; k >= 0; k -= 1) {
      const { x: sx, y: sy } = segs[k]; const r = R[k];
      for (let y = Math.max(y0, Math.floor(sy - r - 2)); y <= Math.min(y1, Math.ceil(sy + r + 2)); y += 1) {
        for (let x = Math.max(x0, Math.floor(sx - r - 2)); x <= Math.min(x1, Math.ceil(sx + r + 2)); x += 1) {
          const dd = Math.hypot(x + 0.5 - sx, y + 0.5 - sy); const i = (y - y0) * bw + (x - x0);
          if (dd <= r + 0.3) { own[i] = k; dist[i] = dd; } else if (dd <= r + 1.3 && own[i] === 254) own[i] = 255;
        }
      }
    }
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const o = own[(y - y0) * bw + (x - x0)];
        if (o === 254) continue;
        if (o === 255) { put(x, y, WMR[0]); continue; } // the outline round the whole worm, in its darkest violet
        // lit as the round body is (across it, from the upper left), a little darker every other puff
        const [ux, uy] = dir[o]; const vx = x + 0.5 - segs[o].x; const vy = y + 0.5 - segs[o].y;
        const across = (vx * -uy + vy * ux) / (R[o] + 0.6);
        const nx = -uy * across; const ny = ux * across;
        let lit = -nx * 0.6 - ny * 0.8 + Math.sqrt(Math.max(0, 1 - across * across)) * 0.62;
        if (o % 2) lit -= 0.2;
        let c = lit > 0.86 ? 5 : lit > 0.5 ? 4 : lit > 0.12 ? 3 : 2;
        // the seam: this puff's edge, where the one behind it shows
        if (o + 1 < n && dist[(y - y0) * bw + (x - x0)] > R[o] - 0.7 && Math.hypot(x + 0.5 - segs[o + 1].x, y + 0.5 - segs[o + 1].y) <= R[o + 1] + 0.3) c = Math.max(1, c - 1);
        put(x, y, WMR[c]);
      }
    }
    S.g.putImageData(S.img, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    ctx.drawImage(S.c, x0, y0, x1 - x0 + 1, y1 - y0 + 1, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    // the tuft at the tip of its tail, blown back from the way it goes
    const k = n - 1;
    if (k > 8) {
      const a = segs[k - 1]; const dx = segs[k].x - a.x; const dy = segs[k].y - a.y; const dl = Math.hypot(dx, dy) || 1;
      const tx = segs[k].x + (dx / dl) * 5; const ty = segs[k].y + (dy / dl) * 5;
      grid(ctx, tx - 1.5, ty - 1.5, ['.o.o', 'owoW', 'oWwo', '.oo.'], { o: WM[0], w: WM[4], W: WM[5] });
    }
  }
  // the antennae, curving out from the top of its head, and their glowing bulbs
  for (const s of [-1, 1]) {
    const sway = Math.sin(t * 8 + s) * 1.2;
    for (let i = 0; i <= 10; i += 1) {
      const u = i / 10; const x = Math.round(hx + s * (3 + u * 8) + sway * u); const y = Math.round(hy - 4.5 - u * 7 + u * u * 2);
      ctx.fillStyle = WM[0]; ctx.fillRect(x, y, 2, 2);
      ctx.fillStyle = WM[3]; ctx.fillRect(x, y, 1, 1);
    }
    const bx = Math.round(hx + s * 11.5 + sway); const by = Math.round(hy - 10.5);
    grid(ctx, bx - 2, by - 2, ['.ggg.', 'gg.gg', 'g...g', 'gg.gg', '.ggg.'], { g: 'rgba(255,230,120,0.4)' });
    grid(ctx, bx - 1, by - 1, ['.y.', 'yYy', '.y.'], { y: '#ffd43b', Y: '#fffbe0' });
  }
  stamp(ctx, wormPuff(6.75, 0, 2, 1), hx, hy);
  // big round eyes, rosy cheeks, a happy open smile
  for (const s of [-1, 1]) grid(ctx, hx + (s < 0 ? -6 : 2), hy - 3, ['.oo.', 'oWWo', 'oWko', 'okKo', '.oo.'], { o: WM[0], W: '#ffffff', k: '#1a1030', K: '#ffffff' });
  grid(ctx, hx - 7, hy + 2, ['pP'], { p: '#f08ac8', P: '#ffb4dc' });
  grid(ctx, hx + 5, hy + 2, ['Pp'], { p: '#f08ac8', P: '#ffb4dc' });
  grid(ctx, hx - 2, hy + 2, ['o...o', 'oRRRo', '.oPo.'], { o: WM[0], R: '#c83a7a', P: '#ff8ab8' });
}

// ---------- the phoenix and the tiki folk (Volcano Island) ----------

// A phoenix out of the volcano's fire, flying up the map toward us: wings of flame feathers, gold
// at their leading edge through orange to red at their tips, a golden breast, a golden head with a
// little crest, bright eyes and a beak, and a tail of three flame plumes. Edged in deep reds. In art
// pixels from the old phoenix's picture's corner (k = 1, 39 across, its middle at 19.5), its wings
// up and down; its head just under where the buddy rides.
const FIRE = ['#4a0a16', '#8a1620', '#c8302a', '#f0602a', '#ff9a34', '#ffc84a', '#ffec8a', '#fffbe0'];
const PHX_EDGE = { fire: ['#7a1420', '#4a0a16'], gold: ['#9a4a12', '#6a2a10'], eye: ['#6a2a10', '#4a0a16'] };
const PHX_MID = 19.5;
const PHX_WINGS = {
  up: { lead: [[16, 17], [12, 9], [6, 3], [1, 0]], trail: [[1, 0], [0.5, 5], [3, 11], [7, 17], [11, 21], [15.5, 23]] },
  down: { lead: [[16, 16], [10, 19], [4, 24], [0, 30]], trail: [[0, 30], [4, 32], [8, 30.5], [12, 27.5], [16, 24]] },
};

function phoenixBuf(pose, k) {
  const b = new Buf(Math.ceil(42 * k), Math.ceil(40 * k), 3);
  const K = (p) => p.map(([x, y]) => [x * k, y * k]);
  const cx = PHX_MID * k;
  // the tail: three flame plumes, the middle one longest, streaming down behind it
  for (const [dx, len, sway] of [[-3.5, 11, -1.6], [3.5, 11, 1.6], [0, 14, 0]]) {
    const n = 16;
    for (let i = 0; i <= n; i += 1) {
      const u = i / n; const r = (2.6 - u * 1.6 + Math.sin(u * Math.PI) * 0.8) * k;
      const px = cx + (dx * (0.5 + u * 0.6) + Math.sin(u * 3 + (pose === 'up' ? 0 : 1.5)) * sway) * k; const py = (24 + u * len) * k;
      oval(b, px, py, r, r, 0, (l) => step(FIRE, l - u * 0.9, [-0.9, -0.5, -0.15, 0.25, 0.6]), 'fire');
    }
  }
  // the wings, behind the body: flame feathers notched at their tips
  for (const side of [-1, 1]) {
    const W = PHX_WINGS[pose];
    const flip = (p) => p.map(([x, y]) => [side < 0 ? x : 2 * PHX_MID - x, y]);
    wing(b, K(flip(W.lead)), K(flip(W.trail)), Math.max(4, Math.round(7 * k)), (u, v, dt) => {
      if (v < 0.22) return FIRE[u < 0.5 ? 6 : 5]; // the leading edge, gold
      const heat = 1 - v * 0.75 - u * 0.25 + (dt < 1.6 ? -0.25 : 0);
      return step(FIRE, heat, [0.05, 0.25, 0.42, 0.6, 0.8]);
    }, 'fire');
  }
  // the body: a golden breast lit from the upper left
  oval(b, cx, 19 * k, 5.6 * k, 7.4 * k, 0, (l, nx, ny) => step(FIRE.slice(3), l + 0.15 - Math.max(0, ny) * 0.45, [-0.35, 0, 0.4, 0.8]), 'gold');
  // the head, and its crest of three little flames (behind the buddy)
  for (const [dx, h] of [[-2, 4], [0, 5.5], [2, 4]]) poly(b, K([[PHX_MID + dx - 1.4, 9], [PHX_MID + dx + (dx * 0.3), 9 - h], [PHX_MID + dx + 1.4, 9]]), (x, y) => (y + 0.5 < (9 - h * 0.5) * k ? FIRE[4] : FIRE[3]), 'fire');
  oval(b, cx, 11.2 * k, 4.2 * k, 4 * k, 0, (l) => step(FIRE.slice(4), l + 0.2, [-0.2, 0.3, 0.75]), 'gold');
  // bright eyes and a little hooked beak
  const ey = 11 * k;
  for (const s2 of [-1, 1]) rows(b, cx + s2 * 2 * k - (k > 0.9 ? 1 : 0.5), ey - (k > 0.9 ? 1 : 0.5), k > 0.9 ? ['Wk', 'kk'] : ['k'], { W: ['#ffffff', 'eye'], k: ['#2a0a14', 'eye'] });
  rows(b, cx - 1, ey + 1.6 * k, k > 0.9 ? ['bB', '.b'] : ['b'], { b: ['#c86a1e', 'eye'], B: ['#f09a3a', 'eye'] });
  return b;
}
/** The phoenix: wings up and wings down, w x h, drawn at the old picture's corner plus (x0, y0) (its middle mid across). */
export const phoenixFrames = keeper((k) => {
  const bufs = ['up', 'down'].map((pose) => { const b = phoenixBuf(pose, k); b.outline(edgeOf(PHX_EDGE, 'fire')); rimIn(b, ['eye'], 0.2, 0.12); return b; });
  const P = pictures(bufs);
  return { ...P, up: P.pics[0], down: P.pics[1], x0: P.box.x0, y0: P.box.y0, mid: PHX_MID * k };
});

// The tiki folk of Volcano Island (volcanolife.js), as the village draws them, in three of their
// masks: standing, and bowing (the mask and crown dipped forward over the chest, three rows down).
let tikisKept = null;
/** The tikis: pics[i] = [standing, bowing] for mask i; w x h; mid: the middle of the feet across; the feet on the bottom row. */
export function showTikis() {
  if (tikisKept && !tikisKept.pics.flat().some(lostCanvas)) return tikisKept;
  const G = tikiGeo();
  const pics = G.bufs.slice(0, 3).map((looks) => {
    const src = looks.dance0;
    const bow = new Buf(src.W - src.pad * 2, src.H - src.pad * 2, src.pad);
    const below = []; const above = [];
    src.each((x, y) => { const c = src.get(x, y); if (c) (y >= 10 ? below : above).push([x, y, c, src.tag(x, y)]); });
    below.forEach(([x, y, c, t]) => bow.set(x, y, c, t));
    above.forEach(([x, y, c, t]) => bow.set(x, y + 3, c, t));
    return [toCanvas(src, -G.box.x0, -G.box.y0, G.w, G.h), toCanvas(bow, -G.box.x0, -G.box.y0, G.w, G.h)];
  });
  tikisKept = { pics, w: G.w, h: G.h, mid: G.mid };
  return tikisKept;
}

// ---------- the star whale (Golden Galaxy) ----------

// The Golden Galaxy's star whale (starwhaleart.js), a young one, swimming: its body a window onto
// a glowing night sky, periwinkle along its lit back and deep indigo only low on its flank, a soft
// drift of nebula, stars and two little golden constellations in it; a pale pleated belly up to
// its long smile, a pale flipper, a big friendly eye with a twinkle, a pink cheek, its blowhole; its
// tail up behind it in two flukes. Two steps lighter and bluer than the map's big whale and edged
// all round in pale light (the map is dark, so the light edge is the one that reads), so it stands
// out from the big whale and from the sky. Facing right, in art pixels from the old whale's
// picture's corner (k = 1, 96 x 36): its back highest under the buddy, its blowhole where the old
// spout came from. sing: its mouth open in song.
const WSKY = ['#181a4c', '#202666', '#2a3282', '#34409e', '#4152b8', '#5068ce', '#6480e0', '#829cf0', '#a8bcfa'];
const W_RIM = ['#e0e8ff', '#b4c2f6']; // its edge of light: lit side, far side
const BELLY = ['#5a4a90', '#7a6ab4', '#a090d4', '#c4b8ec', '#e2dafa', '#f6f2ff'];
const GD = ['#5a2a10', '#8a4a14', '#c07a1c', '#e8a82a', '#fcc83c', '#ffe27a', '#fff6c8'];
const NEB = ['#c45ab4', '#7e52d6', '#3e8cc8'];
const WINK = '#140c2c';
const W_TOP = [[13, 17.5], [20, 13.5], [28, 9], [36, 5.6], [44, 3.6], [54, 2.6], [64, 3], [74, 5], [82, 8], [88, 12], [92, 16], [94, 19.5], [94.6, 22]];
const W_BOT = [[13, 23.5], [22, 26.6], [32, 29.4], [44, 31.2], [56, 31.8], [66, 31], [76, 29.2], [84, 27.2], [89, 25.6], [92.6, 23.8], [94.6, 22]];
const along = (P, x) => {
  if (x <= P[0][0]) return P[0][1];
  for (let i = 1; i < P.length; i += 1) {
    if (x <= P[i][0]) { const [x0, y0] = P[i - 1]; const [x1, y1] = P[i]; const u = (x - x0) / (x1 - x0); return y0 + (y1 - y0) * (1 - Math.cos(u * Math.PI)) / 2; }
  }
  return null;
};
const W_MOUTH = (x) => 25.2 - ((x - 66) / 28) * 4 - Math.sin(((x - 66) / 28) * Math.PI) * 1.6;

function whaleBuf(mode, k) {
  const b = new Buf(Math.ceil(98 * k), Math.ceil(40 * k), 3);
  const inE = (x, y, cx, cy, rx, ry, a = 0) => { const dx = x + 0.5 - cx * k; const dy = y + 0.5 - cy * k; const c = Math.cos(a); const s2 = Math.sin(a); return ((dx * c + dy * s2) / (rx * k)) ** 2 + ((-dx * s2 + dy * c) / (ry * k)) ** 2 <= 1; };
  const stock = (x, y) => {
    for (let q = 0; q <= 1; q += 0.04) {
      const bx = ((1 - q) ** 2 * 24 + 2 * (1 - q) * q * 11 + q * q * 8) * k; const by = ((1 - q) ** 2 * 20.5 + 2 * (1 - q) * q * 21.5 + q * q * 8) * k;
      if (Math.hypot(x + 0.5 - bx, y + 0.5 - by) <= (5.2 - q * 3.2) * k) return true;
    }
    return false;
  };
  const body = (x, y) => { const X = (x + 0.5) / k; const Y = (y + 0.5) / k; if (X >= 13 && X <= 94.6 && Y >= along(W_TOP, X) && Y <= along(W_BOT, X)) return true; return X < 26 && stock(x, y); };
  const fluke = (x, y) => inE(x, y, 3.8, 6, 4.6, 2.1, 0.5) || inE(x, y, 11.6, 6.2, 4.4, 2, -0.5);
  const fin = (x, y) => inE(x, y, 55, 32.5, 7.4, 2.6, -0.6);
  const bellyTop = (X) => (X >= 66 ? W_MOUTH(X) + 1 : along(W_BOT, X) - clamp((X - 34) / 32, 0, 1) * 7.6);
  // two little constellations, and the faint golden lines that join their stars
  const CONS = [[[30, 15], [36, 11], [42, 14], [48, 9]], [[56, 10], [62, 7], [68, 11], [74, 9]]].map((c) => c.map(([x, y]) => [Math.round(x * k), Math.round(y * k)]));
  const onLine = (x, y) => CONS.some((c) => c.some((p, i) => {
    if (!i) return false;
    const [x0, y0] = c[i - 1]; const [x1, y1] = p; const l = Math.hypot(x1 - x0, y1 - y0);
    const t = clamp(((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / (l * l), 0, 1);
    return Math.hypot(x - (x0 + t * (x1 - x0)), y - (y0 + t * (y1 - y0))) < 0.55 && t > 0.15 && t < 0.85;
  }));
  const H = Math.ceil(40 * k); const Wd = Math.ceil(98 * k);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < Wd; x += 1) {
      const fl = fluke(x, y); const bd = body(x, y);
      if (!fl && !bd) continue;
      const X = (x + 0.5) / k; const Y = (y + 0.5) / k;
      if (bd && X >= 34 && X <= 94 && Y > bellyTop(X)) {
        // the belly: pale, pleated along the bottom
        const fromBot = (along(W_BOT, X) - Y) * k;
        const pleat = Math.round(fromBot) % 2 === 1 && fromBot > 1.5 && X < 91 && k > 0.9;
        let c = pleat ? BELLY[2] : fromBot < 1.5 ? BELLY[1] : X > 52 ? BELLY[4] : BELLY[3];
        if (!pleat && (Y - bellyTop(X)) * k < 1.2 && X > 38) c = BELLY[5];
        b.set(x, y, c, 'belly');
        continue;
      }
      // the sky inside: a rim of light along its back, deeper down low, a nebula drift and stars
      let up = 0; while (up < 4 && (body(x, y - up - 1) || fluke(x, y - up - 1))) up += 1;
      const tt = (bayer(x, y) - 0.5) * 0.3;
      const top = along(W_TOP, clamp(X, 13, 94.6)); const bot = along(W_BOT, clamp(X, 13, 94.6));
      const depth = (Y - top) / Math.max(6, bot - top);
      let dn = 0; while (dn < 2 && (body(x, y + dn + 1) || fluke(x, y + dn + 1))) dn += 1;
      let i = up < 1 ? 8 : up < 2 ? 7 : depth < 0.3 + tt ? 6 : depth < 0.62 + tt ? 5 : depth < 0.8 + tt ? 4 : 3;
      if (fl) i = up < 1 ? 8 : up < 2 ? 6 : 5;
      if (dn < 1 && i < 5) i = 5; // lit again just inside its edge underneath
      let c = WSKY[i];
      const nv = vnoise(x / k, y / k, 9, 77);
      if (i <= 5 && nv > 0.6 + tt && X < 76) c = mix(c, NEB[Math.floor(vnoise(x / k, y / k, 24, 78) * 2.99)], nv > 0.7 ? 0.32 : 0.2);
      if (i <= 6) {
        const st = h2(x, y, 4100);
        if (st > 0.955) c = st > 0.99 ? '#ffffff' : st > 0.975 ? '#ffe9a0' : '#e4e8ff';
        if (onLine(x, y)) c = mix(c, GD[4], i > 5 ? 0.7 : 0.55);
      }
      b.set(x, y, c, 'sky');
    }
  }
  CONS.forEach((c) => c.forEach(([x, y], q) => { b.set(x, y, '#fffbe6', 'star'); if (q % 2 === 0 && k > 0.9) { b.set(x - 1, y, GD[5], 'star'); b.set(x + 1, y, GD[5], 'star'); b.set(x, y - 1, GD[5], 'star'); b.set(x, y + 1, GD[5], 'star'); } }));
  // the flipper, in front, pale like the belly
  for (let y = Math.floor(26 * k); y < H; y += 1) for (let x = Math.floor(44 * k); x < 66 * k; x += 1) {
    if (!fin(x, y)) continue;
    const l = -(((x + 0.5) / k - 55) * 0.5 + ((y + 0.5) / k - 32.5) * 0.9);
    b.set(x, y, l > 0.8 ? BELLY[4] : l > -1 ? BELLY[3] : BELLY[2], 'belly');
  }
  // the blowhole (where the old whale's spout came from)
  const bx = Math.round(75 * k); const by = Math.round(along(W_TOP, 75) * k) + 1;
  b.set(bx - 1, by, WSKY[1], 'face'); b.set(bx, by, WSKY[0], 'face'); if (k > 0.9) b.set(bx + 1, by, WSKY[1], 'face');
  // the eye, a pink cheek, and the long smile (open in song)
  const ex = Math.round(83 * k); const ey = Math.round(17 * k);
  rows(b, ex - 2, ey - 2, k > 0.9 ? ['.www.', 'wkkWw', 'wkkkw', '.wkw.'] : ['ww.', 'wkW', '.w.'], { w: ['#ffffff', 'face'], k: [WINK, 'face'], W: ['#ffffff', 'face'] });
  rows(b, ex + (k > 0.9 ? 1 : 0), ey + Math.round(4 * k), k > 0.9 ? ['.p.p', 'pppp'] : ['pp'], { p: ['#ff9ac8', 'face'] });
  for (let x = Math.floor(66 * k); x < 94.6 * k; x += 1) { const y = Math.round(W_MOUTH((x + 0.5) / k) * k); if (body(x, y)) b.set(x, y, WINK, 'face'); }
  if (mode === 'sing') rows(b, Math.round(86 * k) - 2, Math.round(W_MOUTH(86) * k) - 1, k > 0.9 ? ['.kkkk.', 'kprrpk', 'kprrpk', '.kkkk.'] : ['kkkk', 'kprk', '.kk.'], { k: [WINK, 'face'], p: ['#a03a6a', 'face'], r: ['#ff8ab0', 'face'] });
  b.outline((t, side) => {
    const m = String(t).split(':')[0];
    if (m === 'face' || m === 'star') return null;
    return side === 'top' || side === 'left' ? W_RIM[0] : W_RIM[1]; // light all round, belly and all
  });
  return b;
}
/** The star whale: swimming and singing, w x h, drawn at the old picture's corner plus (x0, y0). */
export const whaleFrames = keeper((k) => {
  const bufs = ['swim', 'sing'].map((m) => whaleBuf(m, k));
  const P = pictures(bufs);
  return { ...P, swim: P.pics[0], sing: P.pics[1], x0: P.box.x0, y0: P.box.y0 };
});
