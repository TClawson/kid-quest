// Moon Base's moving things (maplife.js runs them): little aliens wander about and wave, and
// now and then a rocket comes down on its landing pad, waits a while and blasts off again.
//
// Painted with the village's toolkit (pixelkit.js), lit from the upper left: the rocket is a
// storybook rocket, a red nose cone and fins on a round white hull with a brass-rimmed porthole,
// rivets catching the light and a steel nozzle; its flame is white hot at the nozzle and cools to
// orange and red; the launch smoke rolls out in soft billows. The aliens are little round-headed
// folk with big shiny eyes and glowing antennae, each in a space suit. Outlines are a dark shade
// of each part's own color. Pictures are made once and kept on small canvases (remade if the
// tablet drops them); the flame, the porthole, the pad's lights and the antennae stay lit at night.

import { Buf, lostCanvas, mix, h2 } from './pixelkit.js';
import { toCanvas, bounds } from './castlelife.js';
import { partyAt } from './maplife.js';

const FPS = 12.5;
const rand = (a, b) => a + Math.random() * (b - a);

// ---------- shared with galaxylife.js and volcanolife.js ----------

const LV = (() => { const v = [-0.5, -0.6, 0.62]; const n = Math.hypot(...v); return v.map((a) => a / n); })();
/** How lit a point of a rounded form is, 0..1, from where it is across the form (nx, ny: -1..1). */
export const lit = (nx, ny) => { const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)); return Math.max(0, nx * LV[0] + ny * LV[1] + nz * LV[2]); };
/** A level of a ramp for a light 0..1 (cuts: the light where each step up begins). */
export const level = (l, cuts) => { let i = 0; while (i < cuts.length && l >= cuts[i]) i += 1; return i; };
/** Letter rows into a buffer at (x, y): pal maps a letter to [color, tag]. */
export function rows(b, x, y, grid, pal) {
  grid.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) { const p = pal[r[i]]; if (p) b.set(x + i, y + j, p[0], p[1]); } });
}
/** An outline that is a dark shade of each part's own color: edges[tag] = [lit side, shaded side]. */
export const edgeBy = (edges, fallback) => (tag, side) => {
  const e = edges[(tag || '').split(':')[0]] || edges[fallback];
  if (!e) return null;
  return side === 'bottom' || side === 'right' ? e[1] : e[0];
};
/** The pixels of a buffer with a given tag, as [x, y, color] in a picture cut at box and mirrored or not. */
export function tagged(b, tag, box, flip) {
  const out = [];
  b.each((x, y) => { if (b.tag(x, y) === tag && b.get(x, y)) { const X = x - box.x0; out.push([flip ? box.w - 1 - X : X, y - box.y0, b.get(x, y)]); } });
  return out;
}
/** Pixels [x, y, color] at (x0, y0). */
export const dots = (ctx, x0, y0, px) => { for (const [x, y, c] of px) { ctx.fillStyle = c; ctx.fillRect(x0 + x, y0 + y, 1, 1); } };

// ---------- the rocket ----------

// dark to light
const RED = ['#4e0c1c', '#7e1626', '#b0222e', '#dc3438', '#f8615e', '#ffa3a0'];
const HULL = ['#4a4f74', '#6c7298', '#959bbd', '#c3c7dc', '#e8eaf3', '#ffffff'];
const STEEL = ['#262838', '#3e4158', '#5e627e', '#8a8ea8', '#b8bccf', '#e2e4ee'];
const BRASS = ['#5e3a0e', '#9a6418', '#d49a28', '#f6c84a', '#fff0a8'];
const GLASS = ['#0e2a52', '#1a4a8a', '#2e74c4', '#5aa8ec', '#a8dcff', '#ffffff'];
// the porthole by night: the cabin light on behind the glass
const CABIN = ['#c8782a', '#f2b24a', '#ffd97a', '#fff2c0', '#ffffff'];
const ROCKET_EDGE = { red: ['#6a1222', '#420818'], hull: ['#5c6188', '#3c4064'], steel: ['#2e3044', '#1c1d2c'], brass: ['#6a4410', '#4a2e0a'], glass: ['#5c6188', '#3c4064'] };

// the nose cone's width, row by row from its tip
const NOSE = [1, 3, 3, 5, 5, 7, 7, 9, 9, 9, 11, 11];
const CX = 10.5; // the middle of the hull (the middle of column 10)

// a round form's shade across it, from its left edge (p 0) to its right (p 1): lit a third of the
// way in, turned away on the right (indexes into a six-step ramp)
const ROUND = [[0.08, 3], [0.2, 4], [0.42, 5], [0.55, 4], [0.68, 3], [0.82, 2], [1.01, 1]];
const across = (p) => ROUND.find(([e]) => p < e)[1];

/** The rocket standing up, 21 x 34 before its outline: nose cone, hull, porthole, fins, nozzle. */
function rocketBuf() {
  const b = new Buf(21, 34, 2);
  const put = (x, y, c, t) => b.set(x, y, c, t);
  const at = (x, x0, w) => (w > 1 ? (x - x0 + 0.5) / w : 0.3);
  // the hull: a round white body, rows 12..28, columns 5..15
  for (let y = 12; y <= 28; y += 1) for (let x = 5; x <= 15; x += 1) put(x, y, HULL[across(at(x, 5, 11))], 'hull');
  // the nose cone: red, round, a shine down its lit side
  NOSE.forEach((w, y) => {
    const x0 = 10 - (w - 1) / 2;
    for (let i = 0; i < w; i += 1) put(x0 + i, y, RED[Math.min(5, across(at(x0 + i, x0, w)) + (y < 3 ? 0 : 0))], 'red');
  });
  put(10, 0, RED[4], 'red');
  // a brass ring where the cone meets the hull
  for (let x = 5; x <= 15; x += 1) put(x, 12, BRASS[Math.max(0, across(at(x, 5, 11)) - 1)], 'brass');
  // the porthole: a brass rim, blue glass with a white glint
  const pcx = 10.5; const pcy = 17;
  for (let y = 13; y <= 21; y += 1) for (let x = 6; x <= 15; x += 1) {
    const dx = x + 0.5 - pcx; const dy = y + 0.5 - pcy; const d = Math.hypot(dx, dy);
    if (d > 3.75) continue;
    const k = (dx + dy) / Math.max(0.01, d);
    if (d > 2.6) put(x, y, BRASS[k < -0.75 ? 4 : k < 0.2 ? 3 : k < 0.8 ? 2 : 1], 'brass');
    else put(x, y, dy < -0.6 && dx < 1.2 ? GLASS[1] : (dx + dy > 1.6 ? GLASS[3] : GLASS[2]), 'glass');
  }
  put(9, 15, GLASS[5], 'glass'); put(10, 15, GLASS[4], 'glass'); put(9, 16, GLASS[4], 'glass');
  // a red band round the hull, rivets on it catching the light
  for (let x = 5; x <= 15; x += 1) {
    const s = across(at(x, 5, 11));
    put(x, 23, RED[Math.min(5, s)], 'red'); put(x, 24, RED[Math.max(1, s - 1)], 'red');
  }
  for (const x of [6, 9, 12]) put(x, 23, x < 11 ? RED[5] : RED[4], 'red');
  // a seam above the band
  for (let x = 5; x <= 15; x += 1) put(x, 22, HULL[Math.max(1, across(at(x, 5, 11)) - 2)], 'hull');
  // the fins: swept back, the near ones out to each side, the front one edge on in the middle
  const fin = (side) => {
    const poly = side < 0 ? [[5.5, 18.5], [1.6, 25], [0, 29.5], [0, 33.6], [3.2, 33.6], [5.5, 30.5]] : [[15.5, 18.5], [19.4, 25], [21, 29.5], [21, 33.6], [17.8, 33.6], [15.5, 30.5]];
    for (let y = 18; y <= 33; y += 1) for (let x = side < 0 ? 0 : 15; x <= (side < 0 ? 5 : 20); x += 1) {
      if (!inPoly(poly, x, y)) continue;
      if (b.get(x, y) && y < 29) continue;
      // flat panels: the left fin faces the light (its leading edge brightest), the right one is turned away
      const lead = side < 0 ? x + y * 0.62 < 17.4 : 20 - x + y * 0.62 < 17.4;
      put(x, y, side < 0 ? RED[lead ? 5 : 4] : RED[lead ? 3 : 2], 'red');
    }
  };
  fin(-1); fin(1);
  // rivets on the fins
  put(2, 31, RED[5], 'red'); put(2, 32, RED[3], 'red');
  put(18, 31, RED[3], 'red'); put(18, 32, RED[1], 'red');
  // the skirt under the hull, and the steel nozzle flaring out under it
  for (let x = 6; x <= 14; x += 1) put(x, 29, STEEL[across(at(x, 6, 9))], 'steel');
  [[30, 7], [31, 7], [32, 9], [33, 9]].forEach(([y, w]) => {
    const x0 = 10 - (w - 1) / 2;
    for (let i = 0; i < w; i += 1) put(x0 + i, y, STEEL[Math.max(1, across(at(x0 + i, x0, w)) - (y > 31 ? 0 : 1))], 'steel');
  });
  for (let x = 8; x <= 12; x += 1) put(x, 33, x === 8 ? STEEL[1] : STEEL[0], 'steel'); // its dark mouth
  // the front fin, edge on: a red blade down the middle
  for (let y = 28; y <= 33; y += 1) { put(10, y, RED[3], 'red'); put(9, y, RED[5], 'red'); put(11, y, RED[1], 'red'); }
  return b;
}

// ---------- the aliens ----------

// Three kinds: skin dark to light (K D G L H), their suit (T S s), the glow on the antennae.
export const ALIEN_PALS = [
  { skin: ['#1d5236', '#2e8048', '#4cb95c', '#8de39a', '#d2f7d6'], suit: ['#3b2a78', '#5f3dc4', '#8b6cf7', '#bba4ff'], bulb: '#ffe45c' },
  { skin: ['#3a560f', '#5c900f', '#94d42e', '#c4eb7a', '#efffd0'], suit: ['#7a2c0e', '#d24a12', '#ff8e2b', '#ffc07c'], bulb: '#ff9ab0' },
  { skin: ['#0b4f5e', '#0c8096', '#22b4cc', '#6ad8e8', '#d4f8fc'], suit: ['#7a1a3e', '#c2255c', '#f0659a', '#faa8c8'], bulb: '#ffe45c' },
];
const EYE = '#1a1430'; const EYE_LO = '#3d3f8e'; const MOUTH = '#5a1a2e'; const BOOT = ['#262634', '#424258', '#6e6e8c'];
// The alien facing right (11 x 15 before its outline): o antenna bulbs, a stalks, H L G D skin,
// W E F its big shiny eyes, C cheeks, M P its smile and tongue, s S T suit, Y belt buckle, b B boots.
const A_TOP = [
  '..o.....o..',
  '...a...a...',
  '..HLLLGG...',
  '.HLLGGGGD..',
  'HLLGGGGGDD.',
  'LLGWEGWEGD.',
  'LGGEFGEFDD.',
  'GGCGMMMGCD.',
  '.GGGGPGGD..',
  '..DDDDDD...',
];
const A_LOOK = {
  stand: [...A_TOP, '..sSSSST...', '.GsSYSSTG..', '..sSSSST...', '..sT..sT...', '..bB..bB...'],
  step: [...A_TOP, '..sSSSST...', '.GsSYSSTG..', '..sSSSST...', '.sT....sT..', '.bB....bB..'],
  // waving: the front arm up beside its head, the hand out and then up high
  wave0: [...A_TOP.slice(0, 6), 'LGGEFGEFDDG', 'GGCGMMMGCDG', '.GGGGPGGDT.', '..DDDDDDT..', '..sSSSST...', '.GsSYSST...', '..sSSSST...', '..sT..sT...', '..bB..bB...'],
  wave1: [...A_TOP.slice(0, 4), 'HLLGGGGGDDG', 'LLGWEGWEGDG', 'LGGEFGEFDT.', 'GGCGMMMGCT.', '.GGGGPGGDT.', '..DDDDDDT..', '..sSSSST...', '.GsSYSST...', '..sSSSST...', '..sT..sT...', '..bB..bB...'],
};
export const ALIEN_LOOKS = Object.keys(A_LOOK);

/** An alien in one of its looks, in a palette: a Buf, outlined. */
function alienBuf(look, P) {
  const b = new Buf(11, 15, 2);
  const K = P.skin; const S = P.suit;
  const pal = {
    o: [P.bulb, 'bulb'], a: [K[1], 'skin'], H: [K[4], 'skin'], L: [K[3], 'skin'], G: [K[2], 'skin'], D: [K[1], 'skin'],
    W: ['#ffffff', 'eye'], E: [EYE, 'eye'], F: [EYE_LO, 'eye'], C: [mix(K[2], '#ff7a9c', 0.55), 'skin'], M: [MOUTH, 'eye'], P: ['#ff8a9e', 'eye'],
    s: [S[3], 'suit'], S: [S[2], 'suit'], T: [S[1], 'suit'], Y: ['#ffd84a', 'gold'], b: [BOOT[1], 'boot'], B: [BOOT[0], 'boot'],
  };
  rows(b, 0, 0, A_LOOK[look], pal);
  b.outline(edgeBy({ skin: [K[0], K[0]], bulb: [K[0], K[0]], suit: [S[0], S[0]], gold: [S[0], S[0]], boot: ['#14141e', '#14141e'], eye: [K[0], K[0]] }, 'skin'));
  return b;
}

/** Is (x, y) inside a polygon? (cell centers) */
function inPoly(poly, x, y) {
  const px = x + 0.5; const py = y + 0.5; let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const [xi, yi] = poly[i]; const [xj, yj] = poly[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// ---------- the landing pad ----------

const PAD = ['#2a2c42', '#40435e', '#5c6082', '#7f83a6', '#a3a7c4', '#c9cce0'];
const HAZARD = ['#e8b22a', '#ffd54a'];
/** The round landing pad seen from above at a slant, 31 x 12: a steel plate with a yellow H and a striped side. */
function padBuf() {
  const b = new Buf(31, 12, 2);
  const cx = 15.5; const cy = 4.5; const rx = 15.6; const ry = 4.7;
  const inTop = (x, y) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1;
  // the side: a band under the plate's front edge, yellow and dark stripes, darker to the right
  for (let x = 0; x < 31; x += 1) {
    let yb = -1; for (let y = 0; y < 10; y += 1) if (inTop(x, y)) yb = y;
    if (yb < 0) continue;
    for (let k = 1; k <= 3; k += 1) {
      const y = yb + k; const right = x > 20;
      const stripe = Math.floor((x + y) / 2) % 2 === 0;
      b.set(x, y, k === 3 ? PAD[0] : stripe ? HAZARD[right ? 0 : 1] : PAD[right ? 0 : 1], 'pad');
    }
  }
  for (let y = 0; y < 10; y += 1) for (let x = 0; x < 31; x += 1) {
    if (!inTop(x, y)) continue;
    const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry);
    const back = y + 0.5 < cy;
    // the rim: bright along the back, a step darker along the front; a groove ring inside; the plate
    let c = PAD[3];
    if (d > 0.84) c = back ? PAD[5] : PAD[4];
    else if (d > 0.66 && d < 0.76) c = PAD[2];
    else if (x + y < 14) c = PAD[4];
    b.set(x, y, c, 'pad');
  }
  // the yellow H
  rows(b, 11, 3, ['y.......y', 'yyyyyyyyY', 'y.......Y'], { y: [HAZARD[1], 'pad'], Y: [HAZARD[0], 'pad'] });
  b.outline(edgeBy({ pad: ['#3a3d58', '#1c1d2e'] }, 'pad'));
  return b;
}
// its lights, at the two ends and the back (in the buffer's own pixels), and their colors on and off
const PAD_LIGHTS = [[1, 3], [29, 3], [15, 0]];
const LIGHT_ON = ['#ff5a5a', '#ffd0c8']; const LIGHT_OFF = '#6a2232';

// ---------- the flame and the smoke ----------

const FIRE = ['#fffbe6', '#ffe066', '#ffa94d', '#ff6b2a', '#e2402a'];
/** The exhaust under the nozzle, (x, y) the middle of its mouth: len rows, flickering with f. */
function flame(ctx, x, y, len, f, deck = 0) {
  const sway = [0, 1, 0, -1][f % 4];
  if (deck) {
    // it hits the pad's deck and splashes out sideways under the smoke, never through the pad
    const w = 2 + (f % 2);
    for (let dx = -w - 2; dx <= w + 2; dx += 1) {
      const k = Math.abs(dx);
      ctx.fillStyle = FIRE[k < 2 ? 1 : k <= w ? 2 : 3];
      ctx.fillRect(x + dx, y + len, 1, 1);
      if (k <= w) { ctx.fillStyle = FIRE[k < 2 ? 0 : 2]; ctx.fillRect(x + dx, y + len - 1, 1, 1); }
    }
  }
  for (let j = 0; j < len; j += 1) {
    const hw = j < 2 ? 2.5 + j : Math.max(0.5, 3.5 - ((j - 2) / Math.max(1, len - 3)) * 3.2);
    const off = j > len * 0.55 ? sway : 0;
    for (let dx = -Math.floor(hw); dx <= Math.floor(hw); dx += 1) {
      const t = j / len + (Math.abs(dx) / (hw + 0.6)) * 0.62;
      ctx.fillStyle = FIRE[t < 0.3 ? 0 : t < 0.52 ? 1 : t < 0.74 ? 2 : t < 0.92 ? 3 : 4];
      ctx.fillRect(x + dx + off, y + j, 1, 1);
    }
  }
  if (deck) return;
  // a spark or two let go below the tip
  if (f % 2 === 0) { ctx.fillStyle = FIRE[2]; ctx.fillRect(x - sway, y + len + 1, 1, 1); }
  if (f % 3 === 1) { ctx.fillStyle = FIRE[3]; ctx.fillRect(x + 1 + sway, y + len + 2, 1, 1); }
}

// moon dust and exhaust smoke: lavender greys, dark to light
const DUST = ['#5e5c80', '#7c7a9e', '#9d9bbc', '#bebcd6', '#dddcec', '#f4f4fa'];
/**
 * A soft billow of smoke: a round puff lit from the upper left, darker underneath, no outline (its
 * rim is see-through by half, so it sits softly on the ground); thin 0..1 lets it go, in a few
 * even steps of see-through; shades: dark to light.
 */
export function billow(ctx, cx, cy, r, thin, shades, lift = 0) {
  const a = Math.round((1 - thin) * 4) / 4;
  if (a <= 0) return;
  const x0 = Math.round(cx); const y0 = Math.round(cy); const R = Math.max(0.8, r);
  const n = shades.length - 1;
  for (let dy = -Math.ceil(R); dy <= Math.ceil(R); dy += 1) for (let dx = -Math.ceil(R); dx <= Math.ceil(R); dx += 1) {
    const nx = dx / (R + 0.35); const ny = dy / (R + 0.35); const e = nx * nx + ny * ny;
    if (e > 1) continue;
    const l = lit(nx * 0.95, ny * 0.95) + lift;
    ctx.globalAlpha = e > 0.72 ? a * 0.5 : a;
    ctx.fillStyle = shades[Math.max(0, Math.min(n, Math.round(l * n * 1.05 - 0.2)))];
    ctx.fillRect(x0 + dx, y0 + dy, 1, 1);
  }
  ctx.globalAlpha = 1;
}

// ---------- the pictures, made once ----------

// Where the old letter rocket stood: 22 x 35 with its outline, on a pad 32 wide from pad.x, so its
// middle was 16 in from pad.x and its last row 34 down from its top (the landing and the launch
// are timed by that height).
const OLD_H = 35;
const PAD_MID = 15; // the new pad's (and the rocket's) middle column, from pad.x

let rocketGeoKept = null;
/** The rocket's drawing and its measures, worked out without any canvas. */
export function rocketGeo() {
  if (rocketGeoKept) return rocketGeoKept;
  const b = rocketBuf(); b.outline(edgeBy(ROCKET_EDGE, 'hull'));
  const box = bounds([b]);
  // by night the porthole shows the cabin light: the glass in warm light, brighter up to the glint
  const cabin = tagged(b, 'glass', box, false).map(([x, y]) => { const gx = x + box.x0; const gy = y + box.y0; const d = Math.hypot(gx + 0.5 - 9.6, gy + 0.5 - 15.6); return [x, y, CABIN[d < 1 ? 4 : d < 2 ? 3 : d < 3 ? 2 : 1]]; });
  const P = padBuf(); const pbox = bounds([P]);
  rocketGeoKept = {
    b, box, w: box.w, h: box.h, mid: 10 - box.x0, mouth: { x: 10 - box.x0, y: 34 - box.y0 }, cabin,
    pad: { b: P, box: pbox, w: pbox.w, h: pbox.h, lights: PAD_LIGHTS.map(([x, y]) => [x - pbox.x0, y - pbox.y0]) },
  };
  return rocketGeoKept;
}
let alienGeoKept = null;
/** The aliens' drawings, bufs[kind][look], all one size; mid: the middle of the head from the picture's left. */
export function alienGeo() {
  if (alienGeoKept) return alienGeoKept;
  const bufs = ALIEN_PALS.map((P) => Object.fromEntries(ALIEN_LOOKS.map((look) => [look, alienBuf(look, P)])));
  const box = bounds(bufs.flatMap((k) => Object.values(k)));
  const bulbs = Object.fromEntries(ALIEN_LOOKS.map((look) => [look, [0, 1].map((f) => tagged(bufs[0][look], 'bulb', box, !f).map(([x, y]) => [x, y]))]));
  alienGeoKept = { bufs, box, w: box.w, h: box.h, mid: 5 - box.x0, bulbs };
  return alienGeoKept;
}
let kept = null;
/** The pictures (kept in memory, remade if the tablet drops them). */
function pictures() {
  if (kept && !lostCanvas(kept.rocket)) return kept;
  const R = rocketGeo(); const A = alienGeo();
  kept = {
    rocket: toCanvas(R.b, -R.box.x0, -R.box.y0, R.w, R.h),
    pad: toCanvas(R.pad.b, -R.pad.box.x0, -R.pad.box.y0, R.pad.w, R.pad.h),
    aliens: A.bufs.map((k) => Object.fromEntries(ALIEN_LOOKS.map((look) => [look, [0, 1].map((f) => toCanvas(k[look], -A.box.x0, -A.box.y0, A.w, A.h, !f))]))),
  };
  return kept;
}

// ---------- the life ----------

/** Little aliens wander the moon and wave, and a rocket lands on its pad, waits, then blasts off. */
export function spaceLife(m) {
  const aliens = [];
  const n = Math.max(4, Math.floor(m.ah / 60));
  for (let i = 0; i < n; i += 1) {
    const spot = m.openSpot({ top: (i * m.ah) / n + 10, bottom: ((i + 1) * m.ah) / n - 10 });
    if (spot) aliens.push({ ...spot, home: spot.x, dir: i % 2 ? 1 : -1, kind: i % ALIEN_PALS.length, wave: 0, pause: 0 });
  }
  // the pad sits below the village ponds and fields when buddies are visiting
  const pad = m.pad || { x: m.wall + 4, y: m.section?.dataset?.areas ? 74 : 48 };
  const park = pad.y - OLD_H + 2; // the old rocket's top when it stood on the pad
  let rocket = { phase: 'away', t: 0, y: -40 };
  let next = 2500;
  const smoke = []; // billows of exhaust and dust, which roll out and thin away after the rocket
  let seen = null; // where things were drawn this frame, for the night's glow
  /** The rocket's picture's corner for the old rocket's top y. */
  const rocketAt = (y) => { const R = rocketGeo(); return { x: pad.x + PAD_MID - R.mid, y: Math.round(y) + OLD_H - R.h }; };
  const puffOut = (k, big) => {
    // out to both sides along the pad, a little apart each time (no chance: the tests run on a fixed one)
    const R = rocketGeo();
    for (const side of [-1, 1]) {
      const j = h2(k, side, 9);
      smoke.push({ x: pad.x + PAD_MID + side * (3 + j * 4), y: pad.y + 1 - j * 2, vx: side * (big ? 0.55 + j * 0.5 : 0.35 + j * 0.25), vy: big ? -0.06 - j * 0.05 : -0.03, r: big ? 2.2 + j : 1.3 + j * 0.6, grow: big ? 0.075 : 0.05, life: 0, max: big ? Math.round(FPS * (2.4 + j)) : Math.round(FPS * 1.2), seed: k * 2 + side });
    }
    return R;
  };
  return {
    step(t) {
      for (const a of aliens) {
        if (a.pause > 0) { a.pause -= 1; continue; }
        a.x += a.dir * 0.3;
        if (Math.abs(a.x - a.home) > 10) a.dir *= -1;
        if (Math.random() < 0.01) { a.pause = 25; a.wave = 25; }
        if (a.wave > 0) a.wave -= 1;
      }
      const r = rocket;
      if (r.phase === 'away' && t > next) rocket = { phase: 'landing', y: pad.y - OLD_H - 80, v: 2.2 };
      else if (r.phase === 'landing') {
        r.v = Math.max(0.35, (park - r.y) / 12);
        r.y += r.v;
        if (r.y >= park - 0.5) { r.y = park; rocket = { phase: 'parked', y: r.y, until: t + 6000 }; for (let k = 0; k < 2; k += 1) puffOut(k, false); }
      } else if (r.phase === 'parked' && t > r.until) rocket = { phase: 'launch', y: r.y, v: 0.2, t: 0 };
      else if (r.phase === 'launch') {
        r.v *= 1.12; r.y -= r.v; r.t += 1;
        if (r.t <= 22 && r.t % 2 === 0) puffOut(r.t, true);
        if (r.y < -OLD_H - 60) { rocket = { phase: 'away' }; next = t + rand(14000, 22000); }
      }
      for (const s of smoke) { s.x += s.vx; s.y += s.vy; s.vx *= 0.95; s.r += s.grow; s.life += 1; }
      for (let i = smoke.length - 1; i >= 0; i -= 1) if (smoke[i].life >= smoke[i].max) smoke.splice(i, 1);
    },
    draw(ctx, frame) {
      ctx.imageSmoothingEnabled = false;
      const P = pictures(); const R = rocketGeo(); const A = alienGeo();
      seen = { aliens: [], rocket: null, frame };
      // the landing pad, its lights blinking in turn
      ctx.drawImage(P.pad, pad.x - 1, pad.y - 7);
      seen.pad = { x: pad.x - 1, y: pad.y - 7 };
      padLights(ctx, frame);
      for (const a of aliens) {
        const walking = a.pause <= 0;
        const look = a.wave > 0 ? `wave${Math.floor(frame / 3) % 2}` : walking && frame % 6 < 3 ? 'step' : 'stand';
        const f = a.dir < 0 ? 0 : 1;
        const mid = f ? A.mid : A.w - A.mid;
        const [x, y] = partyAt(ctx, a.x + 6.5 - mid, a.y - (walking && frame % 6 < 3 ? 1 : 0), A.w, A.h);
        ctx.drawImage(P.aliens[a.kind][look][f], x, y);
        seen.aliens.push({ x, y, bulbs: A.bulbs[look][f], c: ALIEN_PALS[a.kind].bulb });
      }
      const r = rocket;
      if (r.phase !== 'away') {
        const at = rocketAt(r.y);
        const [x, y] = partyAt(ctx, at.x, at.y, R.w, R.h);
        ctx.drawImage(P.rocket, x, y);
        const fire = r.phase !== 'parked' ? (r.phase === 'launch' ? 10 + [0, 3, 1, 4][frame % 4] : 5 + Math.round(Math.min(2.2, r.v) * 1.4) + [0, 1, 0, 2][frame % 4]) : 0;
        // low over the pad the flame stops at the deck (just past the middle of the plate)
        const room = Math.max(1, pad.y + 2 - (y + R.mouth.y));
        seen.rocket = { x, y, fire: Math.min(fire, room), deck: fire > room ? 1 : 0 };
        if (seen.rocket.fire) flame(ctx, x + R.mouth.x, y + R.mouth.y, seen.rocket.fire, frame, seen.rocket.deck);
      }
      // the smoke rolls over the pad and the foot of the rocket
      for (const s of smoke) {
        const k = s.life / s.max;
        billow(ctx, s.x, s.y, s.r, Math.max(0, (k - 0.45) * 1.8), DUST, 0.12 + k * 0.25);
        billow(ctx, s.x + Math.sign(s.vx) * s.r * 0.7, s.y - s.r * 0.35, s.r * 0.65, Math.max(0, (k - 0.4) * 1.8), DUST, 0.2 + k * 0.25);
      }
    },
    // what gives its own light by night, drawn over the night's colors (maplife.js): the flame, the
    // porthole, the pad's lights and the aliens' antennae
    glow(ctx) {
      if (!seen) return;
      padLights(ctx, seen.frame);
      for (const a of seen.aliens) { ctx.fillStyle = a.c; for (const [x, y] of a.bulbs) ctx.fillRect(a.x + x, a.y + y, 1, 1); }
      if (seen.rocket) {
        const R = rocketGeo();
        dots(ctx, seen.rocket.x, seen.rocket.y, R.cabin);
        if (seen.rocket.fire) flame(ctx, seen.rocket.x + R.mouth.x, seen.rocket.y + R.mouth.y, seen.rocket.fire, seen.frame, seen.rocket.deck);
      }
    },
    /** For previews and tests: the rocket comes now. */
    hurry() { if (rocket.phase === 'away') next = 0; },
    /** Who is about (for tests): the aliens (x, y: the old sprite's corner; foot: where they stand), the rocket's picture and the pad. */
    about: () => {
      const R = rocketGeo(); const A = alienGeo();
      return {
        aliens: aliens.map((a) => ({ x: a.x, y: a.y, home: a.home, dir: a.dir, wave: a.wave, pause: a.pause, w: A.w, h: A.h, foot: { x: a.x + 6.5, y: a.y + A.h - 1 } })),
        rocket: rocket.phase === 'away' ? { phase: 'away' } : { phase: rocket.phase, ...rocketAt(rocket.y), w: R.w, h: R.h, fire: rocket.phase !== 'parked' },
        pad: { x: pad.x - 1, y: pad.y - 7, w: R.pad.w, h: R.pad.h, mid: pad.x + PAD_MID },
        smoke: smoke.length,
      };
    },
  };
  function padLights(ctx, frame) {
    const L = rocketGeo().pad.lights; const { x, y } = seen.pad;
    L.forEach(([lx, ly], i) => {
      const on = (Math.floor(frame / 4) + i) % 3 !== 2 && frame % 8 < 6 - i;
      ctx.fillStyle = on ? LIGHT_ON[0] : LIGHT_OFF; ctx.fillRect(x + lx, y + ly, 2, 1);
      if (on) { ctx.fillStyle = LIGHT_ON[1]; ctx.fillRect(x + lx, y + ly, 1, 1); }
    });
  }
}

export const _test = { rocketBuf, ROCKET_EDGE, alienBuf, padBuf };
