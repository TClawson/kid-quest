// The land's own small motions, so a village is never a still picture: glints that slide along
// the rivers, the moat, the sea and the bay; lava that glows; sparkles on the rainbow river;
// chimney smoke that rises and thins; stars that flare over the moon and in the galaxy; bubbles
// rising from the sea floor; the sea washing up the sand of Sunset Beach and sliding back; and by
// night a map's own small lights: fireflies in the warm months, glowing plankton under the sea,
// fairy dust in Rainbow Land.
//
//   startAmbient(o)       the moving layer for a village on the screen (village.js mount)
//   ambientPlan(...)      what moves, worked out from the painted land (for tests and previews)
//
// Never a critter (maplife.js) and never weather (seasonfx.js). Everything is found on the painted
// picture itself (the water is where the map's own water colors are, a star is a bright pixel in
// the dark) and drawn in colors taken from it, so the season's tint and the night's colors are
// already in them: no filter, no second pass. A few hundred pixels are drawn six times a second
// on one canvas over the land; no pictures are kept (the tablet can drop a kept canvas: pixelkit.js
// lostCanvas).

import { h2 } from './pixelkit.js';
import { waterBody, openWater, skyline } from './villageprops.js';
import { gorgeRiver } from './westart.js';
import { nightColor } from './nightfx.js';

export const AMBIENT_MS = 160;

// ---------- chimney smoke (where it rises: pixelkit.js liveSmoke, noted while the land is painted) ----------

const SMOKE = ['#ffffff', '#f2eef6', '#d6d0e4']; // lit, body, the cool shade on the bottom-right (meadowart.js smokeB)
const PUFF_LIFE = 34; // frames a puff lives
const PUFF_EVERY = 7; // frames between puffs

/** One round puff, no outline: rows of lit, body and shade. thin: every other pixel (it is going). */
function puff(ctx, cx, cy, r, cols, thin) {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y += 1) {
    const dy = y + 0.5 - cy;
    let run = 0; let last = '';
    for (let x = Math.floor(cx - r), end = Math.ceil(cx + r) + 1; x <= end; x += 1) {
      const dx = x + 0.5 - cx;
      let c = '';
      if (x < end && dx * dx + (dy / 0.9) * (dy / 0.9) < r * r && !(thin && ((x + y) & 1))) c = dx + dy > r * 0.5 ? cols[2] : dx + dy < -r * 0.6 ? cols[0] : cols[1];
      if (c === last) continue;
      if (last) { ctx.fillStyle = last; ctx.fillRect(run, y, x - run, 1); }
      run = x; last = c;
    }
  }
}

function drawSmoke(ctx, spots, n, cols) {
  for (let s = 0; s < spots.length; s += 1) {
    const sp = spots[s];
    const k = sp.small ? 0.62 : 1;
    const off = (s * 3) % PUFF_EVERY;
    // the puffs in the air now, the oldest (highest) first
    for (let born = Math.floor((n - off) / PUFF_EVERY) * PUFF_EVERY + off; n - born < PUFF_LIFE; born -= PUFF_EVERY) {
      const age = n - born; const t = age / PUFF_LIFE;
      const id = born / PUFF_EVERY | 0;
      const rise = (age * 0.95 - age * age * 0.008) * k; // quick off the chimney, slowing as it cools
      const lean = (t * t * 13 + Math.sin(age / 5 + h2(id, s, 3) * 6) * 1.1 * t) * k; // the breeze takes it to the right
      const r = (t < 0.45 ? 1.7 + t * 3.6 : t < 0.8 ? 3.3 : 3.3 - (t - 0.8) * 7) * k * (0.9 + h2(id, s, 5) * 0.2);
      if (r < 0.7) continue;
      puff(ctx, sp.x + 0.5 + lean, sp.y - 2 - rise, r, cols, t > 0.72);
    }
  }
}

// ---------- what moves on a painted land ----------

const lum = (c) => ((c & 255) * 0.299 + ((c >> 8) & 255) * 0.587 + ((c >> 16) & 255) * 0.114) / 255; // c: 0xAABBGGRR, as a Uint32 view reads it
const css = (c) => `rgb(${c & 255},${(c >> 8) & 255},${(c >> 16) & 255})`;
/** A color of the picture pulled toward a light (r, g, b), as CSS. */
const lit = (c, [r, g, b], t) => `rgb(${Math.round((c & 255) + (r - (c & 255)) * t)},${Math.round(((c >> 8) & 255) + (g - ((c >> 8) & 255)) * t)},${Math.round(((c >> 16) & 255) + (b - ((c >> 16) & 255)) * t)})`;

// how each kind of water moves: cell (one glint tried per cell this size), the light it catches
// by day and by night, how far in from the bank, and its beat
const WATERS = {
  river: { cell: [7, 5], day: [[255, 255, 255], 0.82, 0.42], night: [[190, 214, 255], 0.5, 0.24], in: 3.5, span: [15, 14] },
  sea: { cell: [12, 7], day: [[255, 255, 255], 0.78, 0.4], night: [[190, 214, 255], 0.46, 0.22], in: 4, span: [17, 16], sway: true },
  pond: { cell: [7, 5], day: [[255, 255, 255], 0.8, 0.42], night: [[190, 214, 255], 0.48, 0.24], in: 0, span: [17, 16], sway: true },
  lava: { cell: [8, 5], day: [[255, 255, 232], 0.92, 0.6], night: [[255, 255, 232], 0.92, 0.6], in: 4, span: [10, 10], slow: true, sparks: true },
  rainbow: { cell: [9, 7], day: [[255, 255, 255], 0.9, 0.55], night: [[236, 240, 255], 0.6, 0.35], in: 3, span: [18, 22], star: true },
  // the river at the foot of the Wild West's gorge: narrow, quick, deep in the wall's shade
  gorge: { cell: [6, 4], day: [[236, 255, 244], 0.78, 0.4], night: [[190, 214, 255], 0.46, 0.22], in: 2.2, span: [13, 12] },
};
const STAR_MAPS = new Set(['bg-space', 'bg-galaxy']);
const SKY_MAPS = new Set(['bg-castle', 'bg-west', 'bg-zion']); // a sky that is dark only by night
const BUBBLE_MAPS = new Set(['bg-ocean']);
const SURF_MAPS = new Set(['bg-sunset']); // a sea that washes up its sand
// the wash, in frames: a beat from one to the next, running up, standing, sliding back, the wet
// sand drying after it; reach: the most rows of sand it covers
const SURF = { beat: 46, rise: 8, hold: 3, fall: 15, dry: 12, reach: 8 };
// the night's small lights: how many, [core, glow] colors, frames lit, [shortest, spread] of the
// frames between two lightings, how far one drifts about its spot [x, y]; warm: only in the warm
// months (fireflies); near: mostly by the trees and bushes; rise: it floats up as it glows;
// more: so many others close by each one, lighting one after the other (a little wave of light)
const MOTES = {
  'bg-meadow': { count: 34, cols: [['#f6ff7a', '#b6ee3c']], on: 12, span: [16, 26], drift: [9, 6], warm: true, near: true },
  'bg-rainforest': { count: 38, cols: [['#f6ff7a', '#b6ee3c'], ['#d6ff7c', '#86e04c']], on: 12, span: [14, 26], drift: [9, 7], warm: true, near: true },
  'bg-castle': { count: 24, cols: [['#f6ff7a', '#b6ee3c']], on: 12, span: [18, 28], drift: [8, 6], warm: true, near: true },
  'bg-sunset': { count: 18, cols: [['#f6ff7a', '#b6ee3c']], on: 12, span: [20, 30], drift: [8, 6], warm: true, near: true },
  // (always summer in the Keys: fireflies every night by the mangroves and the gardens)
  'bg-keys': { count: 34, cols: [['#f6ff7a', '#b6ee3c'], ['#fff6a8', '#f2c84c']], on: 12, span: [16, 28], drift: [9, 6], near: true },
  // (and in Buccaneer Bay, where it is summer all year too)
  'bg-pirate': { count: 34, cols: [['#f6ff7a', '#b6ee3c'], ['#fff6a8', '#f2c84c']], on: 12, span: [16, 28], drift: [9, 6], near: true },
  'bg-ocean': { count: 30, cols: [['#e8fffc', '#5cf0e0'], ['#e4f6ff', '#6cc4ff']], on: 16, span: [20, 36], drift: [3, 4], more: 2 },
  'bg-rainbow': { count: 22, cols: [['#ffe4f8', '#f490dc'], ['#e0fff4', '#7ee8c4'], ['#fffacc', '#f2d45c']], on: 12, span: [16, 26], drift: [4, 3], near: true, rise: true, more: 2 },
};
/** Are the fireflies out? From the middle of spring to the first weeks of autumn. se: { season, progress } (none: summer). */
export const warmNight = (se) => !se || se.season === 'summer' || (se.season === 'spring' && se.progress >= 0.4) || (se.season === 'autumn' && se.progress < 0.34);

/**
 * Where a sea washes up its sand: for each column of the shore, the row the wash starts from
 * (just above the painted foam), how many rows of bare sand lie above it there (none by a river's
 * mouth, a boat or anything else standing on the shore, fewer beside them) and when the wash
 * reaches it; and the colors of the picture's own shallow water and foam.
 * Returns { cols: [x, row, rows, lag ...], water, foam, y0, y1 } or null.
 */
function surfPlan(L, px, up, body, others) {
  const { W, H } = L;
  const at = (x, y) => px[(y + up) * W + x];
  const [bx0, by0, bx1, by1] = body.box;
  // the shore: in each column, the first row of the sea going down (the top of its painted line of foam)
  const shore = new Int16Array(W).fill(-1);
  for (let x = bx0; x < bx1; x += 1) for (let y = by0; y < by1; y += 1) if (body.depth(x, y) >= 0) { shore[x] = y; break; }
  const dry = (x) => shore[x] - 1; // the first row of sand above it
  // what bare sand looks like here: the colors found all along the shore (a boat's or a rock's are
  // found only where it lies), away from anything standing there
  const tally = new Map(); const stretches = new Set();
  const count = (m, c) => m.set(c, (m.get(c) || 0) + 1);
  const sea = new Map(); const surf = new Map();
  for (let x = bx0; x < bx1; x += 1) {
    if (shore[x] < SURF.reach + 6 || shore[x] + 8 >= H) continue;
    stretches.add(x >> 4);
    for (let k = 0; k < SURF.reach + 3; k += 1) {
      const y = dry(x) - k; if (L.blockedHard(x, y, 6)) continue;
      const c = at(x, y); let where = tally.get(c);
      if (!where) { where = new Set(); tally.set(c, where); }
      where.add(x >> 4);
    }
    count(sea, at(x, shore[x] + 5)); count(sea, at(x, shore[x] + 6)); count(surf, at(x, shore[x]));
  }
  if (!stretches.size) return null;
  const sand = new Set([...tally].filter(([, where]) => where.size >= stretches.size * 0.4).map(([c]) => c));
  const most = (m) => [...m].sort((a, b) => b[1] - a[1])[0][0];
  // the sheet of water is the color of the shallows just behind the line of foam
  const foam = most(surf);
  sea.delete(foam);
  if (!sea.size) return null;
  const shallow = most(sea);
  // how many rows of bare sand in each column, tapering off beside whatever stands in the way
  const rows = new Int8Array(W);
  for (let x = bx0; x < bx1; x += 1) {
    if (shore[x] < SURF.reach + 6 || shore[x] + 8 >= H) continue;
    let m = 0;
    while (m < SURF.reach) {
      const y = dry(x) - m;
      if (!sand.has(at(x, y)) || L.blockedHard(x, y, 1) || others.some((b) => b.depth(x, y) > -4)) break;
      m += 1;
    }
    rows[x] = m;
  }
  // (round-shouldered: its reach grows with the root of the way from what stops it, so a short
  // stretch of open sand between two snow drifts gets a low lobe and not a spike)
  const gap = new Int16Array(W);
  for (let x = bx0, d = 0; x < bx1; x += 1) { d = rows[x] ? d + 1 : 0; gap[x] = d; }
  for (let x = bx1 - 1, d = 0; x >= bx0; x -= 1) { d = rows[x] ? d + 1 : 0; gap[x] = Math.min(gap[x], d); }
  for (let x = bx0; x < bx1; x += 1) if (rows[x]) rows[x] = Math.max(1, Math.min(rows[x], Math.round(1.5 * Math.sqrt(gap[x]) - 0.5)));
  for (let x = bx0 + 1; x < bx1; x += 1) rows[x] = Math.min(rows[x], rows[x - 1] + 1);
  for (let x = bx1 - 2; x >= bx0; x -= 1) rows[x] = Math.min(rows[x], rows[x + 1] + 1);
  const cols = []; let y0 = Infinity; let y1 = -Infinity;
  for (let x = bx0; x < bx1; x += 1) {
    if (rows[x] < 1) continue;
    // the wash comes in at a slant: it reaches the east end of the beach some seconds after the west
    cols.push(x, dry(x), rows[x], Math.round(x * 0.07 + 4 * Math.sin(x / 37)));
    y0 = Math.min(y0, dry(x) - rows[x]); y1 = Math.max(y1, dry(x));
  }
  return cols.length ? { cols, water: css(shallow), foam: css(foam), y0, y1 } : null;
}

/**
 * What moves on a village: { glints, stars, bubbles, motes, surf } found on its picture. px: Uint32 pixels of
 * the picture as shown (W wide, rows from -up: the strip above the top edge first), o: { night,
 * areas: the green's ponds, season: { season, progress } }. Glints are [x, y, dx, dy, bright, dim, span, at, kind: 0 a glint, 1 a sparkle, 2 a slow glint, 3 a spark]; stars
 * [x, y, flare, arm, off, span, at]; bubbles [x, y, span, at]; motes [x, y, driftX, driftY, span,
 * at, core, glow, lit, rise].
 */
export function ambientPlan(L, px, up, o = {}) {
  const { W, H } = L;
  const at = (x, y) => (x < 0 || x >= W || y < -up || y >= H ? 0 : px[(y + up) * W + x]);
  const night = Boolean(o.night);
  const glints = []; const stars = []; const bubbles = []; const motes = []; let surf = null;
  const bodies = [
    ...L.water.filter((wa) => WATERS[wa.kind]).map((wa) => waterBody(L, wa)),
    ...(L.gorge ? [{ ...gorgeRiver(L), kind: 'gorge' }] : []),
    ...(o.areas || []).filter((a) => a.kind === 'pond').map((a) => ({
      kind: 'pond', box: [Math.max(0, a.x), Math.max(0, a.y), Math.min(W, a.x + a.w), Math.min(H, a.y + a.h)],
      // an oval in its box (meadowart.js pondB), in pixels in from the rim, near enough
      depth: (x, y) => (1 - Math.hypot((x + 0.5 - a.x - a.w / 2) / (a.w / 2), (y + 0.5 - a.y - a.h / 2) / (a.h / 2))) * Math.min(a.w, a.h) * 0.5,
    })),
  ];
  if (bodies.length) {
    const { isOpen: openAt } = openWater(L, px, up, bodies);
    bodies.forEach((b, k) => {
      const K = WATERS[b.kind];
      if (!b.open.size) return;
      const isOpen = (x, y) => openAt(k, x, y);
      const [x0, y0, x1, y1] = b.box; const [cw, ch] = K.cell;
      const [light, hi, lo] = night ? K.night : K.day;
      for (let cy = y0; cy < y1; cy += ch) for (let cx = x0; cx < x1; cx += cw) {
        const x = cx + Math.floor(h2(cx, cy, 211) * cw); const y = cy + Math.floor(h2(cx, cy, 223) * ch);
        if (x >= x1 - 2 || y >= y1 || b.depth(x + 1, y) < K.in) continue;
        // which way the water runs here: along its line (a sea or a pond sways side to side, row by row)
        let dx = 1; let dy = 0;
        if (K.star) { dx = 0; } else if (K.sway || !b.wa) { dx = (y >> 2) & 1 ? 1 : -1; } else {
          let best = Infinity;
          const pts = b.wa.pts;
          for (let s = 1; s < pts.length; s += 1) {
            const [ax, ay] = pts[s - 1]; const [bx, by] = pts[s];
            const vx = bx - ax; const vy = by - ay; const l = vx * vx + vy * vy || 1;
            const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / l));
            const d = Math.hypot(x - ax - t * vx, y - ay - t * vy);
            if (d < best) { best = d; const m = Math.sqrt(l); dx = Math.round(vx / m); dy = Math.round(vy / m); }
          }
          if (!dx && !dy) dx = 1;
        }
        // the whole of its little slide must be open water (not a lily pad, a rock, ice, a boat)
        const reach = K.star ? [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] : [[0, 0], [1, 0], [2, 0], [dx, dy], [2 + dx, dy], [2 * dx, 2 * dy], [1 + 2 * dx, 2 * dy]];
        if (!reach.every(([ax, ay]) => isOpen(x + ax, y + ay))) continue;
        const c = px[(y + up) * W + x];
        const span = K.span[0] + Math.floor(h2(x, y, 227) * K.span[1]);
        glints.push([x, y, dx, dy, lit(c, light, hi), lit(c, light, lo), span, Math.floor(h2(x, y, 229) * span), K.star ? 1 : K.slow ? 2 : 0]);
        // lava spits: now and then a spark jumps up from it and dies
        if (K.sparks && h2(x, y, 271) < 0.3) { const sp = 34 + Math.floor(h2(x, y, 277) * 50); glints.push([x + 1, y, h2(x, y, 281) < 0.5 ? -1 : 1, 0, '#fff3a0', '#ff8a2a', sp, Math.floor(h2(x, y, 283) * sp), 3]); }
      }
    });
    // the sea washing up the sand
    if (SURF_MAPS.has(L.id)) {
      const k = bodies.findIndex((b) => b.kind === 'sea');
      if (k >= 0) surf = surfPlan(L, px, up, bodies[k], bodies.filter((b, j) => j !== k));
    }
  }
  // stars: bright pixels alone in the dark (the moon's sky and its rift, the galaxy's ground and
  // its river of stars), a share of them flaring in turn
  // ...and by night the stars of a map's own sky (the castle's, the Wild West's: nightfx.js), there only
  const sky = !STAR_MAPS.has(L.id) && night && SKY_MAPS.has(L.id) ? skyline(L) : null;
  if (STAR_MAPS.has(L.id) || sky) {
    for (let y = -up + 1, low = sky ? Math.min(H - 1, 64) : H - 1; y < low; y += 1) for (let x = 1; x < W - 1; x += 1) {
      if (sky && sky(x, y) !== 1) continue;
      const c = at(x, y);
      if (lum(c) < (night ? 0.5 : 0.7)) continue;
      const dark = night ? 0.3 : 0.42;
      const around = [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)];
      if (around.some((a) => lum(a) > dark) || h2(x, y, 233) > 0.3) continue;
      if (!sky && y >= 0 && (L.covered(x, y) || L.blockedHard(x, y, 1))) continue;
      const span = 22 + Math.floor(h2(x, y, 239) * 46);
      stars.push([x, y, night ? 'rgb(236,240,255)' : '#ffffff', lit(around[0], [150, 166, 232], night ? 0.5 : 0.7), css(around[0]), span, Math.floor(h2(x, y, 241) * span)]);
    }
  }
  // bubbles from the sea floor: a few spots on the open sand, each letting one go now and then
  if (BUBBLE_MAPS.has(L.id)) {
    for (let tries = 0; bubbles.length < 12 && tries < 300; tries += 1) {
      const x = 30 + Math.floor(h2(tries, 5, 251) * (W - 60)); const y = 70 + Math.floor(h2(tries, 7, 257) * (H - 110));
      if (L.covered(x, y) || L.covered(x, y - 30) || L.blockedHard(x, y, 6) || L.inWater(x, y, 8)) continue;
      if (bubbles.some((b) => Math.hypot(b[0] - x, b[1] - y) < 64)) continue;
      const span = 44 + Math.floor(h2(x, y, 263) * 26);
      bubbles.push([x, y, span, Math.floor(h2(x, y, 269) * span * 2)]);
    }
  }
  // the night's small lights: spots in the dark (never on a roof, never where a lamp or a window
  // lights the ground), most of them by the trees and the bushes
  const M = night ? MOTES[L.id] : null;
  if (M && (!M.warm || warmNight(o.season))) {
    for (let tries = 0, spots = 0; spots < M.count && tries < M.count * 40; tries += 1) {
      const x = 22 + Math.floor(h2(tries, 11, 307) * (W - 44)); const y = 26 + Math.floor(h2(tries, 13, 311) * (H - 52));
      if (L.covered(x, y) || lum(at(x, y)) > 0.44) continue;
      if (M.near && !L.blockedHard(x, y, 16) && h2(tries, 17, 313) > 0.3) continue;
      if (motes.some((m) => Math.hypot(m[0] - x, m[1] - y) < 12)) continue;
      spots += 1;
      const span = M.on + M.span[0] + Math.floor(h2(x, y, 317) * M.span[1]);
      const first = Math.floor(h2(x, y, 349) * span * 3);
      for (let k = 0; k <= (M.more || 0); k += 1) {
        const [core, glow] = M.cols[Math.floor(h2(x, y, 331 + k) * M.cols.length)];
        const mx = k ? x + Math.round((h2(x, y, 353 + k) - 0.5) * 14) : x; const my = k ? y + Math.round((h2(x, y, 359 + k) - 0.5) * 11) : y;
        motes.push([mx, my, M.drift[0] * (0.6 + h2(mx, my, 337) * 0.4), M.drift[1] * (0.6 + h2(mx, my, 347) * 0.4), span, first + k * 4, core, glow, M.on, M.rise ? 1 : 0]);
      }
    }
  }
  return { glints, stars, bubbles, motes, surf };
}

// ---------- drawing ----------

const BUBBLE = ['#e6fbff', '#9fd8ee'];

/**
 * The wash at frame n: in each column a thin sheet of water up the sand with foam at its edge,
 * quick up, a moment still, slower back (the foam breaking up as it goes), and the wet sand it
 * leaves drying after it. Each wash reaches its own scalloped line.
 */
function drawSurf(ctx, S, n, night) {
  const { beat, rise, hold, fall, dry, reach } = SURF;
  const c = S.cols; const N = c.length / 4;
  const wet = new Int8Array(N); const sheet = new Int8Array(N); const foam = new Uint8Array(N);
  for (let i = 0; i < N; i += 1) {
    const x = c[i * 4]; const t = n - c[i * 4 + 3];
    const p = ((t % beat) + beat) % beat; const wave = Math.floor(t / beat);
    if (p >= rise + hold + fall + dry) continue;
    const far = Math.min(c[i * 4 + 2], Math.max(1, Math.round(reach * (0.58 + 0.26 * Math.sin(x / 15 + wave * 2.1) + 0.16 * Math.sin(x / 6.1 + wave * 4.7)))));
    let r = 0; let edge = 1;
    if (p < rise) { const u = 1 - (p + 1) / rise; r = far * (1 - u * u); edge = 2; }
    else if (p < rise + hold) r = far;
    else {
      const v = (p - rise - hold + 1) / (fall + dry);
      wet[i] = Math.round(far * (1 - v * v));
      if (p < rise + hold + fall) { const u = (p - rise - hold + 1) / fall; r = far * (1 - u * u); edge = u < 0.5 ? ((x + wave) % 3 ? 1 : 0) : ((x + wave) & 1); }
    }
    sheet[i] = Math.round(r); foam[i] = sheet[i] > 0 ? edge : 0;
  }
  // (row k of a column is k - 1 rows above where its wash starts)
  ctx.fillStyle = night ? 'rgb(8,10,40)' : 'rgb(96,52,60)';
  ctx.globalAlpha = night ? 0.22 : 0.17;
  for (let i = 0; i < N; i += 1) if (wet[i] > sheet[i]) ctx.fillRect(c[i * 4], c[i * 4 + 1] - wet[i] + 1, 1, wet[i] - sheet[i]);
  // the sheet of water: the sea's own shallow color, thinner in its last row under the foam
  ctx.fillStyle = S.water;
  ctx.globalAlpha = 0.86;
  for (let i = 0; i < N; i += 1) if (sheet[i] > 2) ctx.fillRect(c[i * 4], c[i * 4 + 1] - sheet[i] + 3, 1, sheet[i] - 2);
  ctx.globalAlpha = 0.6;
  for (let i = 0; i < N; i += 1) if (sheet[i] > 1) ctx.fillRect(c[i * 4], c[i * 4 + 1] - sheet[i] + 2, 1, 1);
  ctx.fillStyle = S.foam;
  ctx.globalAlpha = 1;
  for (let i = 0; i < N; i += 1) {
    if (!foam[i]) continue;
    const h = foam[i] === 2 && sheet[i] > 2 && (c[i * 4] + sheet[i]) % 3 ? 2 : 1;
    ctx.fillRect(c[i * 4], c[i * 4 + 1] - sheet[i] + 1, 1, h);
  }
}

/** Draws frame n of the plan. view: { top, bottom } in village rows, to skip what can't be seen. */
function drawPlan(ctx, P, n, view, cols) {
  const { glints, stars, bubbles, motes = [] } = P;
  const top = view ? view.top - 6 : -Infinity; const bottom = view ? view.bottom + 6 : Infinity;
  if (P.surf && P.surf.y1 >= top && P.surf.y0 <= bottom) drawSurf(ctx, P.surf, n, cols.night);
  for (let i = 0; i < glints.length; i += 1) {
    const g = glints[i];
    if (g[1] < top || g[1] > bottom) continue;
    const kind = g[8];
    const p = ((kind === 2 ? n >> 1 : n) + g[7]) % g[6];
    const x = g[0]; const y = g[1];
    if (kind === 3) {
      // a spark: up fast, slowing, drifting to one side, yellow then orange, gone
      if (p > 6) continue;
      ctx.fillStyle = p < 3 ? g[4] : g[5];
      ctx.fillRect(x + (p > 3 ? g[2] : 0), y - [1, 3, 5, 6, 7, 7, 6][p], 1, 1);
      continue;
    }
    if (p > 3) continue;
    if (kind === 1) {
      // a sparkle: a point, a little cross, a point
      if (p === 3) continue;
      ctx.fillStyle = g[4];
      ctx.fillRect(x, y, 1, 1);
      if (p === 1) { ctx.fillStyle = g[5]; ctx.fillRect(x - 1, y, 1, 1); ctx.fillRect(x + 1, y, 1, 1); ctx.fillRect(x, y - 1, 1, 1); ctx.fillRect(x, y + 1, 1, 1); }
      continue;
    }
    // a glint: it comes up, slides a pixel or two the way the water runs, and goes
    if (p === 0) { ctx.fillStyle = g[5]; ctx.fillRect(x, y, 2, 1); }
    else if (p === 1) { ctx.fillStyle = g[4]; ctx.fillRect(x, y, 3, 1); }
    else if (p === 2) { ctx.fillStyle = g[4]; ctx.fillRect(x + g[2], y + g[3], 3, 1); }
    else { ctx.fillStyle = g[5]; ctx.fillRect(x + 2 * g[2], y + 2 * g[3], 2, 1); }
  }
  for (let i = 0; i < stars.length; i += 1) {
    const s = stars[i];
    if (s[1] < top || s[1] > bottom) continue;
    const p = (n + s[6]) % s[5];
    if (p > 3) continue;
    const x = s[0]; const y = s[1];
    // it dims for a moment, flares into a little cross, and settles
    if (p === 0) { ctx.fillStyle = s[4]; ctx.fillRect(x, y, 1, 1); }
    else if (p < 3) { ctx.fillStyle = s[2]; ctx.fillRect(x, y, 1, 1); ctx.fillStyle = s[3]; ctx.fillRect(x - 1, y, 1, 1); ctx.fillRect(x + 1, y, 1, 1); ctx.fillRect(x, y - 1, 1, 1); ctx.fillRect(x, y + 1, 1, 1); }
  }
  for (let i = 0; i < motes.length; i += 1) {
    const m = motes[i];
    const t = n + m[5]; const p = t % m[4]; const on = m[8];
    if (p >= on) continue;
    // where it has drifted to: a slow loop about its spot (and up, if it is the rising kind)
    const x = m[0] + Math.round(Math.sin(t * 0.11 + m[5]) * m[2]);
    const y = m[1] + Math.round(Math.sin(t * 0.073 + m[5] * 1.7) * m[3]) - (m[9] ? p >> 1 : 0);
    if (y < top || y > bottom) continue;
    // it comes up dim, swells (a soft cross of light about it, then a wider glow), and goes again
    const q = Math.min(p, on - 1 - p);
    ctx.fillStyle = q < 2 ? m[7] : m[6];
    ctx.fillRect(x, y, 1, 1);
    if (q < 2) continue;
    ctx.fillStyle = m[7];
    ctx.globalAlpha = q < 4 ? 0.42 : 0.62;
    ctx.fillRect(x - 1, y, 1, 1); ctx.fillRect(x + 1, y, 1, 1); ctx.fillRect(x, y - 1, 1, 1); ctx.fillRect(x, y + 1, 1, 1);
    if (q >= 4) {
      ctx.globalAlpha = 0.24;
      ctx.fillRect(x - 1, y - 1, 1, 1); ctx.fillRect(x + 1, y - 1, 1, 1); ctx.fillRect(x - 1, y + 1, 1, 1); ctx.fillRect(x + 1, y + 1, 1, 1);
      ctx.globalAlpha = 0.13;
      ctx.fillRect(x - 2, y, 1, 1); ctx.fillRect(x + 2, y, 1, 1); ctx.fillRect(x, y - 2, 1, 1); ctx.fillRect(x, y + 2, 1, 1);
    }
    ctx.globalAlpha = 1;
  }
  for (let i = 0; i < bubbles.length; i += 1) {
    const b = bubbles[i];
    // a little string of bubbles on the way up from each spot (a big one, then smaller ones after
    // it), wobbling as they go; then the spot rests
    for (let j = 0; j < 3; j += 1) {
      const age = (n + b[3]) % (b[2] * 2) - j * 5;
      if (age < 0 || age >= b[2] - j * 6) continue;
      const y = b[1] - Math.round(age * 0.8); const x = b[0] + [0, 2, -1][j] + Math.round(Math.sin((age + j * 4 + b[3]) / 3.4) * 1.3);
      if (y < top || y > bottom) continue;
      // the first one swells as it climbs: a point, a little ring, a round bubble with the light on its shoulder
      const size = age < 4 ? 0 : j === 0 ? (age < 14 ? 2 : 3) : j === 1 ? 1 : 0;
      if (size === 3) {
        if (age >= b[2] - 1) {
          // it pops: four specks flying apart
          ctx.fillStyle = cols.bubble[0];
          ctx.fillRect(x - 2, y - 2, 1, 1); ctx.fillRect(x + 2, y - 2, 1, 1); ctx.fillRect(x - 2, y + 2, 1, 1); ctx.fillRect(x + 2, y + 2, 1, 1);
          continue;
        }
        ctx.fillStyle = cols.bubble[1];
        ctx.fillRect(x - 1, y - 2, 3, 1); ctx.fillRect(x - 1, y + 2, 3, 1); ctx.fillRect(x - 2, y - 1, 1, 3); ctx.fillRect(x + 2, y - 1, 1, 3);
        ctx.fillStyle = cols.bubble[0];
        ctx.fillRect(x - 1, y - 2, 2, 1); ctx.fillRect(x - 2, y - 1, 1, 2); ctx.fillRect(x - 1, y - 1, 1, 1);
      } else if (size === 2) {
        // a ring with a glint
        ctx.fillStyle = cols.bubble[1];
        ctx.fillRect(x, y - 1, 1, 1); ctx.fillRect(x - 1, y, 1, 1); ctx.fillRect(x + 1, y, 1, 1); ctx.fillRect(x, y + 1, 1, 1);
        ctx.fillStyle = cols.bubble[0];
        ctx.fillRect(x - 1, y - 1, 1, 1);
      } else if (size === 1) { ctx.fillStyle = cols.bubble[1]; ctx.fillRect(x, y, 2, 2); ctx.fillStyle = cols.bubble[0]; ctx.fillRect(x, y, 1, 1); }
      else { ctx.fillStyle = cols.bubble[0]; ctx.fillRect(x, y, 1, 1); }
    }
  }
}

const plans = new WeakMap(); // the plan for a shown land, kept while that picture is

/**
 * Starts the moving layer of a village. o: { L, land: the land as shown (tinted, at night in the
 * night's colors), beyond: the strip above its top edge, as shown, night, smoke: [{ x, y, small }]
 * (liveSmoke), areas: the green's ponds, season: { season, progress }, after: the element to put
 * the canvas after, view(): the rows on the screen, now: work out what moves at once (tests) }. Returns the canvas (its kqAmbient(n) draws frame n, for previews and tests).
 */
export function startAmbient(o) {
  const { L, land, beyond } = o;
  const { W, H } = L;
  const up = beyond ? beyond.height : 0;
  const canvas = document.createElement('canvas');
  canvas.className = 'v-ambient';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = W; canvas.height = H + up;
  canvas.style.cssText = `top:${-up}px;width:${W}px;height:${H + up}px`;
  o.after.after(canvas);
  const ctx = canvas.getContext('2d');
  const smoke = o.smoke || [];
  const key = `${o.night ? 'n' : 'd'}|${(o.areas || []).map((a) => `${a.kind}${a.x},${a.y}`).join(';')}`;
  const reduce = Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  let P = plans.get(land);
  if (!P || P.key !== key) {
    P = { glints: [], stars: [], bubbles: [], motes: [], surf: null, key, ready: false };
    plans.set(land, P);
  }
  // what moves is worked out from the picture a moment after the village is up (a big bay takes a
  // while on the tablet), once for each picture; the smoke needs no working out and starts at once
  const plan = P;
  const work = () => {
    if (plan.ready) return;
    plan.ready = true;
    try {
      const px = new Uint32Array(W * (H + up));
      if (up) px.set(new Uint32Array(beyond.getContext('2d').getImageData(0, 0, W, up).data.buffer), 0);
      px.set(new Uint32Array(land.getContext('2d').getImageData(0, 0, W, H).data.buffer), up * W);
      Object.assign(plan, ambientPlan(L, px, up, { night: o.night, areas: o.areas, season: o.season }));
    } catch { /* a picture that can't be read: the land just stays still */ }
  };
  if (!reduce && !P.ready) { if (o.now) work(); else setTimeout(() => { if (canvas.isConnected) work(); }, 250); }
  const mapId = L.id;
  const cols = {
    smoke: o.night ? SMOKE.map((c) => nightColor(c, mapId)) : SMOKE,
    bubble: o.night ? BUBBLE.map((c) => nightColor(c, mapId)) : BUBBLE,
    night: Boolean(o.night),
  };
  const draw = (n) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H + up);
    ctx.translate(0, up);
    drawPlan(ctx, P, n, o.view?.(), cols);
    if (smoke.length) drawSmoke(ctx, smoke, n, cols.smoke);
  };
  canvas.kqAmbient = (n) => { canvas.kqHeld = true; draw(n); };
  canvas.kqPlan = P;
  // the frame is the clock's, so a village drawn again (family sync) carries on where it was
  let last = Math.floor(performance.now() / AMBIENT_MS);
  draw(reduce ? 0 : last);
  // with reduced motion: one still frame (the chimneys keep their smoke), nothing ticking
  if (!reduce) {
    const timer = setInterval(() => {
      if (!canvas.isConnected) { clearInterval(timer); return; }
      if (canvas.kqHeld || document.visibilityState === 'hidden') return;
      const n = Math.floor(performance.now() / AMBIENT_MS);
      if (n === last) return;
      last = n;
      draw(n);
    }, AMBIENT_MS);
  }
  return canvas;
}
