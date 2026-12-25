// Animal pictures for the photo train (js/phototrain.js) and the critter album.
//
// Every animal is drawn from a body plan with its own colors and parts, the way
// fishart.js draws every fish from one shape with a look. Pictures are in fine
// pixels (the game draws them at Z = 2 fine pixels for each game pixel, like the
// fish), with a dark outline worked out from the silhouette, light from the top
// left and a darker belly side, so a small animal still reads at a glance. The
// four-legged plan goes further: it is modelled in the round and lit, shade by shade,
// with jointed legs (see "light and form" and "four legs" below).
//
// An animal faces LEFT (the way the scenery runs past the train). Frames:
//   'stand'  side on, head forward
//   'walk'   side on, legs apart (walk/run cycles swap stand and walk)
//   'pose'   stopped, head turned to the camera: both eyes, a little shine
//   'peek'   only the head and shoulders (out of a burrow, over a log, out of water)
//   'fly'    wings up (birds and bugs; 'stand' is wings down)
//
// look: { plan, len (body length in fine pixels), fur, belly?, dark?, eye?, nose?, beak?,
//   ears: 'point' | 'long' | 'round' | 'tuft' | 'none', tail: 'bushy' | 'short' | 'long' |
//   'ring' | 'fan' | 'none', legs (leg length as a share of len), horns: 'antler' | 'palm' |
//   'curl' | 'spike' | 'horn' | 'prong' | 'hook' | null, mark: 'spots' | 'stripes' | 'mask' | 'blaze' | 'chest' |
//   'cap' | 'wingbar' | 'shell' | 'glow' | 'collar' | 'diamonds' | 'beads' | null, accent, extra: 'mane' | 'hump' | 'crest' |
//   'beard' | 'tusks' | 'wings' | 'sparkle' | 'halo' | null, shag (a bison's shaggy front, its color),
//   runs (a bird that runs: legs apart on 'walk', wings folded), rattle (a rattlesnake's tail) }
// plan: 'quad' (deer, fox, bear...), 'hop' (rabbits, hares), 'small' (squirrels, otters on land),
//   'bird' (perching birds), 'big-bird' (owls, eagles, standing upright), 'wader' (herons,
//   flamingos), 'swim' (seals, otters, whales: a back out of the water), 'frog', 'lizard',
//   'bug' (butterflies, dragonflies), 'crab', 'snail', 'turkey' (fans its tail when it poses)
// Zion's: bat bigEars (a spotted bat's huge ears, this color inside), snake mark 'kings' (rings of
//   fur / dark / belly / dark all the way round), small mark 'speckle' (accent flecks on the back), 'croc' (a crocodile), 'manatee', 'rooster' (cape: its neck feathers)
import { canvas } from './play.js';
import { Buf, inEll, line, ramp, mix, clamp, lostCanvas } from './pixelkit.js';

const INK = '#1b1430';
const mixPale = (c) => (c.toLowerCase() === '#ffffff' ? '#eef1f7' : c);
const cache = new Map();

/** An animal picture (a canvas, facing left), cached by look + frame. */
export function critterPic(look, frame = 'stand') {
  const key = `${JSON.stringify(look)}|${frame}`;
  if (cache.has(key) && !lostCanvas(cache.get(key))) return cache.get(key);
  // room all round: a mane, a raised wing, a moose's palms and the December trimmings (a lantern,
  // stardust) reach out past the box, and with too little room they are cut off flat
  const pad = Math.max(16, Math.ceil(look.len * 0.6));
  const b = new Buf(Math.ceil(look.len * 2.4), Math.ceil(look.len * 2.4), pad);
  const draw = PLANS[look.plan] || PLANS.quad;
  b.hd = null; b.neck = null; b.palms = []; b.lit = null;
  const box = draw(b, look, frame) || {};
  if (look.xmas) dress(b, look, frame, box);
  finish(b, look);
  for (const [x, y, col] of box.after || []) if (!b.get(x, y)) b.set(x, y, col, 'after');
  // crop to what was drawn
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  b.each((x, y) => { if (b.get(x, y)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } });
  if (!Number.isFinite(x0)) { x0 = 0; y0 = 0; x1 = 1; y1 = 1; }
  const c = canvas(x1 - x0 + 1, y1 - y0 + 1);
  const ctx = c.getContext('2d', { willReadFrequently: true }); // kept in memory, not on the GPU: see lostCanvas
  b.each((x, y) => { const col = b.get(x, y); if (col) { ctx.fillStyle = col; ctx.fillRect(x - x0, y - y0, 1, 1); } });
  // where the eye is and where the feet are, in the cropped picture
  c.feet = (box?.feet ?? y1) - y0;
  c.eye = box?.eye ? [box.eye[0] - x0, box.eye[1] - y0] : null;
  cache.set(key, c);
  return c;
}

// tags: 'fur' (main color, shaded), 'belly', 'dark', 'accent', 'eye', 'shine', 'nose', 'horn', 'beak'
function finish(b, look) {
  const fur = ramp(look.fur, 3, 2);
  const belly = ramp(look.belly || look.fur, 3, 2);
  const dark = look.dark || fur[0];
  const shell = ramp(look.shell || look.fur, 3, 2);
  // white animals get a blue-grey underside, so they still show on snow
  const pale = (h) => { const n = parseInt(h.slice(1, 7), 16); return ((n >> 16) + ((n >> 8) & 255) + (n & 255)) / 3 > 225; };
  if (pale(look.fur)) { fur[2] = '#c5cee0'; fur[3] = mixPale(fur[3]); }
  // a plan that models its animal's form (the four-legged one) has put a light on each pixel: shade by it
  const soft = b.lit ? shadeByLight(b, look) : null;
  // shade the fur: light along the top edge, darker toward the bottom edge
  const top = (x, y) => !b.get(x, y - 1);
  const bottom = (x, y) => !b.get(x, y + 1);
  b.map((c, t, x, y) => {
    if (t === 'fur') return top(x, y) ? fur[4] : bottom(x, y) || !b.get(x + 1, y) ? fur[2] : fur[3];
    if (t === 'belly') return top(x, y) ? belly[4] : pale(look.belly || look.fur) && bottom(x, y) ? '#c5cee0' : belly[3];
    if (t === 'dark') return dark;
    if (t === 'shell') return top(x, y) ? shell[4] : bottom(x, y) ? shell[2] : shell[3];
    if (t === 'shag') { const sh = ramp(look.shag, 3, 2); return top(x, y) ? sh[4] : bottom(x, y) || !b.get(x + 1, y) ? sh[2] : (x * 3 + y * 5) % 7 === 0 ? sh[4] : sh[3]; }
    if (t === 'accent') return look.accent || '#e03131';
    if (t === 'horn') return look.hornCol ? (top(x, y) ? '#fff3bf' : bottom(x, y) ? '#e8a200' : look.hornCol) : top(x, y) ? '#e9d8b4' : '#b08d57';
    if (t === 'beak') return look.beak || '#f59f00';
    return c;
  });
  // December trimmings that stick out get an outline in their own darker color, not ink; a shaded coat
  // its own dark shade (a little lighter on the lit top and left)
  b.outline((t, side) => (t === 'palm' ? PALM.edge : look.xmas && t in XOUT ? XOUT[t] : soft?.[t] ? soft[t][side === 'top' || side === 'left' ? 0 : 1] : INK));
}

// ---------- light and form ----------
// A plan that models its animal in the round (the four-legged one) gives each pixel it paints a light
// value in b.lit: its surface turned toward a light from the upper left, a little in front (-1 away,
// 1 full on). finish() turns that into one of the shades of the pixel's own material, so a back is
// lit and a belly is in shade, a shoulder and a haunch are round, and a far leg is darker than a near one.
const LIGHT = [-0.55, -0.65, 0.52];
const lightOf = (nx, ny, nz) => (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) / Math.max(1e-6, Math.hypot(nx, ny, nz));
const setLit = (b, x, y, v) => { const i = b.i(x, y); if (i >= 0 && b.lit) b.lit[i] = v; };
const litPx = (b, x, y, tag, v) => { b.set(x, y, tag, tag); setLit(b, x, y, v); };
const cellXY = (b, i) => [(i % b.W) - b.pad, Math.floor(i / b.W) - b.pad];

/**
 * Six shades of a color, dark to light (the base at [3]): shadows go toward a deep cool purple and
 * lights toward a warm cream, so a black bear's sheen stays grey (not olive) and a fox stays orange.
 * A white coat gets blue-grey shadows and stays white on top.
 */
function shadesOf(hex) {
  const n = parseInt(hex.slice(1, 7), 16); const lum = ((n >> 16) + ((n >> 8) & 255) + (n & 255)) / 3;
  if (lum > 225) return [mix(hex, '#3e4868', 0.5), mix(hex, '#56608a', 0.38), mix(hex, '#8a94b8', 0.3), mix(hex, '#dfe4ef', 0.55), hex, '#ffffff'];
  return [mix(hex, '#2b1d44', 0.62), mix(hex, '#2b1d44', 0.44), mix(hex, '#2b1d44', 0.23), hex, mix(hex, '#ffe9a8', 0.2), mix(hex, '#fff2cc', 0.4)];
}

/** Runs fn and returns the cells it painted (the shared parts, head() and tail(), know nothing of light). */
function painted(b, fn) {
  const got = new Set();
  b.set = function set(x, y, c, t) { Buf.prototype.set.call(this, x, y, c, t); const i = this.i(x, y); if (i >= 0 && c) got.add(i); };
  try { fn(); } finally { delete b.set; }
  return got;
}

/** Light for a small part (an ear, a tail, a beard) from its own shape: rounded off over `depth` pixels from its edge. */
function partLight(b, cells, depth = 2.5, bias = 0, joined = null) {
  const W = b.W; const d = new Map(); let front = [];
  const open = (j) => !cells.has(j) && !joined?.has(j); // where the part ends (not where it grows out of another)
  for (const i of cells) if ([i - 1, i + 1, i - W, i + W].some(open)) { d.set(i, 1); front.push(i); }
  for (let k = 2; k <= 5 && front.length; k += 1) { const nx = []; for (const i of front) for (const j of [i - 1, i + 1, i - W, i + W]) if (cells.has(j) && !d.has(j)) { d.set(j, k); nx.push(j); } front = nx; }
  const h = (i, from) => { if (!cells.has(i)) return open(i) ? 0 : h(from); const t = Math.min(1, (d.get(i) ?? 5) / depth); return Math.sqrt(1 - (1 - t) ** 2) * depth; };
  for (const i of cells) b.lit[i] = lightOf(-(h(i + 1, i) - h(i - 1, i)) / 2, -(h(i + W, i) - h(i - W, i)) / 2, 1) + bias;
}

/** finish() for a lit picture: each shaded material's pixels get the shade their light asks for. Returns the outline colors. */
function shadeByLight(b, look) {
  const fur = shadesOf(look.fur);
  const uc = underColors(look);
  const mats = { fur, belly: shadesOf(look.belly || look.fur), shag: shadesOf(look.shag || look.fur), dark: shadesOf(look.dark || fur[0]), accent: shadesOf(look.accent || '#e03131'), hoof: shadesOf(mix(look.dark || fur[0], '#2a2226', 0.5)), under: shadesOf(uc.under), step: shadesOf(uc.step) };
  const always = new Set(['fur', 'belly', 'shag', 'under', 'step']); // the rest only where the plan lit them
  const level = (t, v) => (t === 'dark' || t === 'hoof' ? (v > 0.6 ? 4 : v > 0.15 ? 3 : 2) : v > 0.88 ? 5 : v > 0.68 ? 4 : v > 0.26 ? 3 : v > -0.1 ? 2 : v > -0.45 ? 1 : 0);
  const lv = new Map();
  b.each((x, y) => {
    const t = b.tag(x, y); const i = b.i(x, y);
    if (!b.get(x, y) || !mats[t]) return;
    let v = b.lit[i];
    if (Number.isNaN(v)) {
      if (!always.has(t)) return;
      v = !b.get(x, y - 1) ? 0.7 : !b.get(x, y + 1) || !b.get(x + 1, y) ? -0.1 : 0.35; // not modelled: lit on top, shaded underneath
    }
    lv.set(i, [t, level(t, v)]);
  });
  // a lone pixel of one shade amid another is noise: it takes its neighbors' shade
  const W = b.W; const fix = [];
  for (const [i, [t, l]] of lv) {
    const ns = [i - 1, i + 1, i - W, i + W].map((j) => lv.get(j)).filter((q) => q && q[0] === t);
    if (ns.length < 3 || ns.some((q) => q[1] === l)) continue;
    const count = {}; for (const q of ns) count[q[1]] = (count[q[1]] || 0) + 1;
    fix.push([i, Number(Object.entries(count).sort((a, c) => c[1] - a[1])[0][0])]);
  }
  for (const [i, l] of fix) lv.get(i)[1] = l;
  for (const [i, [t, l]] of lv) { const [x, y] = cellXY(b, i); b.set(x, y, mats[t][l], `${t}~`); }
  const edge = {};
  for (const [t, m] of Object.entries(mats)) edge[`${t}~`] = [mix(m[0], INK, 0.45), mix(m[0], INK, 0.7)];
  return edge;
}

// ---------- shared parts ----------
const ell = (b, cx, cy, rx, ry, tag, col = tag) => b.fill(Math.floor(cx - rx - 1), Math.floor(cy - ry - 1), Math.ceil(rx * 2 + 3), Math.ceil(ry * 2 + 3), (x, y) => (inEll(x, y, cx, cy, rx, ry) ? col : null), tag);
const thick = (b, x0, y0, x1, y1, w, tag) => line(x0, y0, x1, y1, (x, y) => b.rect(x - Math.floor(w / 2), y, w, 1, tag, tag));
const px = (b, x, y, tag) => b.set(x, y, tag, tag);

/** Eyes: side on one eye, posing two (and a shine). */
function eyes(b, look, hx, hy, r, frame) {
  const col = look.eye || INK;
  if (look.bigEyes) { // night animals (aye-aye, loris, flying squirrel): big round eyes that catch the light
    const ds = frame === 'pose' ? [-Math.max(2, Math.round(r * 0.5)), Math.max(1, Math.round(r * 0.5)) - 1] : [-Math.max(2, Math.round(r * 0.45))];
    for (const d of ds) { b.rect(hx + d, hy - 1, 2, 2, col, 'eye'); b.set(hx + d, hy - 1, '#ffffff', 'shine'); }
    return [hx, hy];
  }
  if (frame === 'pose') {
    const d = Math.max(1, Math.round(r * 0.45));
    for (const ex of [hx - d, hx + d]) { b.set(ex, hy, col, 'eye'); if (r >= 4) b.set(ex, hy - 1, col, 'eye'); b.set(ex, hy - (r >= 4 ? 1 : 0), col, 'eye'); }
    b.set(hx - d, hy - (r >= 4 ? 1 : 0), '#ffffff', 'shine');
    b.set(hx + d, hy - (r >= 4 ? 1 : 0), '#ffffff', 'shine');
    return [hx, hy];
  }
  const ex = hx - Math.max(1, Math.round(r * 0.4));
  b.set(ex, hy, col, 'eye'); if (r >= 4) b.set(ex, hy - 1, col, 'eye');
  if (r >= 4) b.set(ex, hy - 1, '#ffffff', 'shine');
  return [ex, hy];
}

function ears(b, look, hx, hy, r, frame) {
  const kind = look.ears || 'point';
  const pose = frame === 'pose';
  if (kind === 'mule') { // a mule deer's huge ears, held out to the sides (leaning back when you see it from the side)
    const E = pose ? [[-0.6, -0.5, -2, -1.25], [0.6, -0.5, 2, -1.25]] : [[0.2, -0.8, 1.2, -2], [0.5, -0.5, 2, -1.25]];
    for (const [x0, y0, x1, y1] of E) {
      for (let t = 0; t <= 1; t += 0.08) ell(b, hx + r * (x0 + (x1 - x0) * t), hy + r * (y0 + (y1 - y0) * t), r * (0.16 + 0.24 * Math.sin(t * 2.7)), r * (0.16 + 0.24 * Math.sin(t * 2.7)), 'fur');
      for (let t = 0.35; t <= 0.8; t += 0.08) b.set(Math.round(hx + r * (x0 + (x1 - x0) * t)), Math.round(hy + r * (y0 + (y1 - y0) * t)), mix(look.fur, '#2b1a1a', 0.45), 'earIn');
    }
    return;
  }
  const spots = pose ? [hx - r * 0.6, hx + r * 0.6] : [hx + r * 0.2, hx + r * 0.65];
  for (const ex of spots) {
    const x = Math.round(ex);
    if (kind === 'point') { for (let k = 0; k < Math.max(2, r * 0.8); k += 1) b.rect(x - Math.floor((r * 0.8 - k) / 2.2), Math.round(hy - r - k + 1), Math.max(1, Math.round((r * 0.8 - k) / 1.1)), 1, 'fur', 'fur'); px(b, x, Math.round(hy - r + 1), 'dark'); }
    if (kind === 'tuft') { for (let k = 0; k < r; k += 1) b.rect(x - Math.floor((r - k) / 3), Math.round(hy - r - k + 1), Math.max(1, Math.round((r - k) / 1.5)), 1, 'fur', 'fur'); px(b, x, Math.round(hy - 2 * r + 1), 'dark'); px(b, x, Math.round(hy - 2 * r), 'dark'); }
    if (kind === 'long') { const L = Math.round(r * 2.2); b.rect(x - 1, Math.round(hy - r - L + 2), 2, L, 'fur', 'fur'); px(b, x, Math.round(hy - r - L + 2), 'fur'); if (look.dark) px(b, x - 1, Math.round(hy - r - L + 2), 'dark'); }
    if (kind === 'lynx') { for (let k = 0; k < Math.max(2, r * 0.7); k += 1) b.rect(x - Math.floor((r * 0.7 - k) / 2.2), Math.round(hy - r - k + 1), Math.max(1, Math.round((r * 0.7 - k) / 1.1)), 1, 'fur', 'fur'); const ty = Math.round(hy - r - r * 0.7 + 1); px(b, x, ty, 'dark'); px(b, x, ty - 1, 'dark'); px(b, x, ty - 2, 'dark'); }
    if (kind === 'round') ell(b, x, hy - r + 0.5, Math.max(1.2, r * 0.38), Math.max(1.2, r * 0.38), 'fur');
  }
}

function horns(b, look, hx, hy, r, frame) {
  const k = look.horns; if (!k) return;
  const pose = frame === 'pose';
  const bases = pose ? [hx - r * 0.5, hx + r * 0.5] : [hx + r * 0.3];
  for (const bx of bases) {
    const x = Math.round(bx); const y = Math.round(hy - r);
    const dir = pose ? (bx < hx ? -1 : 1) : 1;
    if (k === 'antler') { // branching, deer and elk
      thick(b, x, Math.round(hy - r * 0.72), x, y, 1, 'horn'); // the base, rooted in the skull (no gap above the head)
      thick(b, x, y, x + dir * Math.round(r * 0.6), y - r * 1.6, 1, 'horn');
      thick(b, x + dir * Math.round(r * 0.3), y - r * 0.8, x - dir * Math.round(r * 0.3), y - r * 1.4, 1, 'horn');
      thick(b, x + dir * Math.round(r * 0.5), y - r * 1.3, x + dir * Math.round(r * 1.1), y - r * 1.8, 1, 'horn');
    } else if (k === 'palm') { // moose: a broad flat paddle each side, on a short thick beam out of the skull
      if (pose) palm(b, Math.round(hx + dir * r * 0.42), Math.round(hy - r * 0.7), dir, r);
      else { palm(b, Math.round(hx + r * 0.02), Math.round(hy - r * 0.8), -1, r); palm(b, Math.round(hx + r * 0.42), Math.round(hy - r * 0.78), 1, r); }
    } else if (k === 'ram') { // a big old ram's horns: thick, ringed, sweeping back, down and round to the cheek
      const n = 26; for (let i = 0; i <= n; i += 1) {
        const q = i / n; const a = -1.9 + q * 4.6; const R = r * (0.78 - q * 0.16); const cx = pose ? hx + dir * r * 1.15 : hx + r * 0.75; const cy = hy - r * 0.3; const w = r * (0.36 - q * 0.2);
        ell(b, cx + (pose ? dir : 1) * Math.cos(a) * R, cy + Math.sin(a) * R, Math.max(0.8, w), Math.max(0.8, w), i % 5 === 4 ? 'ridge' : 'ram', i % 5 === 4 ? '#a5814e' : q > 0.55 ? '#d8b87c' : '#ecd5a0');
      }
    } else if (k === 'curl') { // bighorn / ram
      for (let a = 0; a < 6; a += 0.4) { const rr = r * 0.25 + a * r * 0.11; px(b, Math.round(x + dir * (Math.cos(a) * rr + r * 0.3)), Math.round(y + Math.sin(a) * rr - r * 0.2), 'horn'); px(b, Math.round(x + dir * (Math.cos(a) * rr + r * 0.3)) + 1, Math.round(y + Math.sin(a) * rr - r * 0.2), 'horn'); }
    } else if (k === 'spike') { // mountain goat: short black daggers
      thick(b, x, y, x + dir * 1, y - Math.round(r * 0.6), 2, 'dark');
      thick(b, x + dir * 1, y - Math.round(r * 0.6), x + dir * Math.round(r * 0.7), y - Math.round(r * 1.05), 2, 'dark');
    } else if (k === 'prong') { // pronghorn: black horns straight up, a short prong forward, tips hooked back
      const hgt = Math.max(4, Math.round(r * 1.4));
      thick(b, x, Math.round(hy - r * 0.7), x, y - hgt, 1, 'dark');
      px(b, x + dir, y - hgt - 1, 'dark'); px(b, x + 2 * dir, y - hgt, 'dark');
      px(b, x - dir, y - Math.round(hgt * 0.55), 'dark'); px(b, x - 2 * dir, y - Math.round(hgt * 0.55) - 1, 'dark');
    } else if (k === 'hook') { // bison: short, thick, black horns curving out and up
      const o = pose ? dir : 1;
      thick(b, x, y + 1, x + o * Math.round(r * 0.45), y, 2, 'dark');
      thick(b, x + o * Math.round(r * 0.45), y, x + o * Math.round(r * 0.6), y - Math.round(r * 0.45), 1, 'dark');
      if (!pose) { thick(b, x - Math.round(r * 0.5), y + 1, x - Math.round(r * 0.8), y - Math.round(r * 0.3), 1, 'dark'); }
    } else if (k === 'horn') { // one unicorn horn in the middle
      const hx0 = pose ? hx : x - 1;
      for (let t = 0; t < r * (look.rainbow ? 2.2 : 1.4); t += 1) px(b, Math.round(hx0 - (pose ? 0 : t * 0.3)), Math.round(y - t), t % 2 ? 'accent' : 'horn');
      if (pose) break;
    }
  }
  if (k === 'palm') shadePalms(b);
}

// a moose's antler palms: bone, lit from the top, with their own dark brown outline (not ink)
const PALM = { lt: '#f2e2b8', md: '#d4b077', sh: '#b48a52', dk: '#94683a', edge: '#5e3f1c' };

/**
 * One antler palm: a 3-wide beam out of the skull at (x0, y0), then a broad scoop reaching out
 * (d: -1 forward/left, 1 back/right), rising at its far end, with tines along its top edge and
 * round its tip. Its top edge goes in b.palms (inner end first), for the lights.
 */
function palm(b, x0, y0, d, r) {
  const ex = Math.round(x0 + d * r * 0.4); const ey = Math.round(y0 - r * 0.28);
  thick(b, x0, y0 + 1, ex, ey, 3, 'palm');
  const W = Math.max(9, Math.round(r * 1.6));
  const edge = [];
  let tipTop = 0; let tipBot = 0;
  for (let u = 0; u <= W; u += 1) {
    const t = u / W;
    const bot = ey + 1 - t * t * r * 0.32; // nearly flat underneath, scooping up a little at the far end
    const top = bot - r * (0.36 + 0.42 * Math.sin(Math.min(1, t * 1.45) * Math.PI / 2)) - t ** 1.5 * r * 0.18;
    const x = ex + d * (u - 1);
    for (let y = Math.round(top); y <= Math.round(bot); y += 1) b.set(x, y, PALM.md, 'palm');
    // tines along the top edge
    if (t > 0.22 && u % 3 === 2 && u < W) { const n = t > 0.6 ? 3 : 2; for (let k = 1; k <= n; k += 1) b.set(x + (k === n && t > 0.6 ? d : 0), Math.round(top) - k, PALM.md, 'palm'); }
    edge.push([x, Math.round(top)]);
    tipTop = Math.round(top); tipBot = Math.round(bot);
  }
  // tines round the tip, pointing out
  const tx = ex + d * (W - 1);
  for (let y = tipTop + 1; y <= tipBot - 1; y += 2) { b.set(tx + d, y, PALM.md, 'palm'); b.set(tx + 2 * d, y - 1, PALM.md, 'palm'); }
  b.palms?.push({ d, edge, tip: [tx, tipTop, tipBot] });
}

function shadePalms(b) {
  const is = (x, y) => b.tag(x, y) === 'palm' && b.get(x, y);
  const marks = [];
  b.each((x, y) => {
    if (!is(x, y)) return;
    const up = is(x, y - 1); const dn = is(x, y + 1); const dn2 = is(x, y + 2);
    marks.push([x, y, !up ? PALM.lt : !dn ? PALM.dk : !dn2 ? ((x + y) & 1 ? PALM.sh : PALM.dk) : (x + y) % 4 === 0 && !is(x, y + 3) ? PALM.sh : PALM.md]);
  });
  for (const [x, y, c] of marks) b.set(x, y, c);
}

/** A side-on (or turned) head. Returns the eye position. */
function head(b, look, hx, hy, r, frame) {
  const pose = frame === 'pose';
  ears(b, look, hx, hy, r, frame);
  ell(b, hx, hy, r, r * 0.92, 'fur');
  let snout = look.snout ?? 0.9;
  if (!pose && snout > 0) {
    // muzzle forward (to the left)
    ell(b, hx - r * 0.85, hy + r * 0.25, r * 0.65 * snout, r * 0.5, look.muzzle ? 'belly' : 'fur');
    b.set(Math.round(hx - r * 0.85 - r * 0.6 * snout), Math.round(hy + r * 0.1), look.nose || INK, 'nose');
  } else if (pose) {
    ell(b, hx, hy + r * 0.45, r * 0.45, r * 0.32, look.muzzle ? 'belly' : 'fur');
    b.set(Math.round(hx), Math.round(hy + r * 0.3), look.nose || INK, 'nose');
    if (look.trunk) { thick(b, Math.round(hx), Math.round(hy + r * 0.2), Math.round(hx - r * 0.3), Math.round(hy + r * 1.25), Math.max(2, Math.round(r * 0.5)), 'fur'); b.rect(Math.round(hx - r * 0.3) - 1, Math.round(hy + r * 1.25), 3, 2, look.nose, 'nose'); } // a solenodon's long bendy nose
  }
  if (look.star) { const nx = pose ? hx : hx - r * 0.85 - r * 0.6 * snout; const ny = pose ? hy + r * 0.35 : hy + r * 0.15; for (let k = 0; k < 8; k += 1) { const a = (k / 8) * Math.PI * 2; b.set(Math.round(nx + Math.cos(a) * 2), Math.round(ny + Math.sin(a) * 2), look.star, 'star'); } }
  if (look.mark === 'mask') {
    for (let x = -r; x <= r; x += 1) if (Math.abs(x) > (pose ? 0.6 : -1)) { px(b, Math.round(hx + x), Math.round(hy - 0.5), 'dark'); px(b, Math.round(hx + x), Math.round(hy + 0.5), 'dark'); if (look.brow) px(b, Math.round(hx + x), Math.round(hy - 1.5), 'belly'); }
  }
  if (look.extra === 'ruff') for (const s of pose ? [-1, 1] : [1]) {
    const jx = pose ? hx + s * r * 0.95 : hx + r * 0.35; const jy = hy + r * 0.55;
    for (let k = 0; k < 3; k += 1) { px(b, Math.round(jx + s * k * 0.6), Math.round(jy + k), 'fur'); px(b, Math.round(jx + s * k * 0.6) - s, Math.round(jy + k), 'fur'); }
    px(b, Math.round(jx + s * 1.5), Math.round(jy + 3), 'dark');
  }
  if (look.mark === 'blaze') for (let y = -r; y < r * 0.4; y += 1) px(b, Math.round(pose ? hx : hx - r * 0.3), Math.round(hy + y), 'belly');
  if (look.extra === 'beard') thick(b, Math.round(hx - (pose ? 0 : r * 0.5)), Math.round(hy + r * 0.8), Math.round(hx - (pose ? 0 : r * 0.6)), Math.round(hy + r * 1.6), 2, 'fur');
  if (look.extra === 'tusks') { // a boar's tusks: little white curls at the corners of the snout
    const tus = pose ? [[hx - r * 0.5, hy + r * 0.55], [hx + r * 0.5, hy + r * 0.55]] : [[hx - r * 0.85 - r * 0.25 * snout, hy + r * 0.55]];
    for (const [tx, ty] of tus) { b.set(Math.round(tx), Math.round(ty), '#f8f1e3', 'tusk'); b.set(Math.round(tx), Math.round(ty) - 1, '#f8f1e3', 'tusk'); b.set(Math.round(tx) + (pose ? 0 : 1), Math.round(ty) - 2, '#f8f1e3', 'tusk'); }
  }
  horns(b, look, hx, hy, r, frame);
  b.hd = { x: hx, y: hy, r, ry: r * 0.92, pose };
  return eyes(b, look, hx, hy - (pose ? 0 : 0.3), r, frame);
}

function tail(b, look, tx, ty, r, frame) {
  const k = look.tail || 'short';
  if (k === 'none') return;
  if (k === 'short') ell(b, tx + r * 0.3, ty - r * 0.2, r * 0.45, r * 0.35, look.tailTag || 'fur');
  if (k === 'bushy' && look.tailUp) { for (let t = 0; t <= 1; t += 0.1) ell(b, tx + r * 0.2 + Math.sin(t * 2.6) * r * 0.9, ty - t * r * 1.9, r * (0.35 + t * 0.3), r * (0.35 + t * 0.3), 'fur'); return; }
  if (k === 'bushy') { for (let t = 0; t <= 1; t += 0.1) ell(b, tx + r * 0.4 + t * r * 1.3, ty + t * r * 0.6 - Math.sin(t * 3) * r * 0.5, r * (0.35 + t * 0.35), r * (0.35 + t * 0.3), 'fur'); if (look.tip) ell(b, tx + r * 1.8, ty + r * 0.5, r * 0.35, r * 0.3, 'belly'); }
  if (k === 'long') thick(b, tx, ty, tx + r * 1.6, ty + r * (frame === 'walk' ? 0.2 : 0.9), Math.max(1, Math.round(r * 0.35)), 'fur');
  if (k === 'ring') { for (let t = 0; t <= 1; t += 0.08) { const x = tx + t * r * 1.8; const y = ty + t * r * 0.5 - Math.sin(t * 3.2) * r * 0.6; ell(b, x, y, r * 0.35, r * 0.35, Math.floor(t * 6) % 2 ? 'dark' : 'fur'); } }
  if (k === 'fan') { for (let a = -0.9; a <= 0.9; a += 0.3) thick(b, tx, ty, tx + Math.cos(a) * r * 1.4, ty + Math.sin(a) * r * 1.2 - r * 0.6, 1, look.tailTag || 'accent'); }
}

// ---------- body plans ----------
const PLANS = {
  /** Four legs: deer, fox, moose, bear, lynx, goat, wolf (fourLegs() below). */
  quad: (b, look, frame) => fourLegs(b, look, frame),

  /** Rabbits and hares: round body, big back foot, long ears. */
  hop(b, look, frame) {
    const L = look.len;
    const by = L * 1.0; const bx = L * 0.7; const feet = Math.round(by + L * 0.35);
    if (frame === 'peek') {
      const eye = head(b, { ...look, snout: 0.4 }, bx - L * 0.15, by, L * 0.24, 'pose');
      return { feet: Math.round(by + L * 0.25), eye };
    }
    if (look.roo) { // a kangaroo: upright, a thick tail that props it up, big back feet
      const jump = frame === 'walk' ? L * 0.12 : 0;
      thick(b, Math.round(bx + L * 0.2), Math.round(by + L * 0.1 - jump), Math.round(bx + L * 0.75), feet - 1 - Math.round(jump * 0.5), Math.max(2, Math.round(L * 0.12)), 'fur');
      ell(b, bx + L * 0.05, feet - 1 - jump, L * 0.3, L * 0.07, 'fur');
      ell(b, bx, by - jump, L * 0.26, L * 0.4, 'fur');
      if (look.belly) ell(b, bx - L * 0.08, by + L * 0.05 - jump, L * 0.14, L * 0.26, 'belly');
      thick(b, Math.round(bx - L * 0.2), Math.round(by - L * 0.15 - jump), Math.round(bx - L * 0.32), Math.round(by + L * 0.02 - jump), 2, 'fur');
      const eye = head(b, { ...look, snout: 0.5, ears: look.ears || 'point' }, bx - L * 0.14, by - L * 0.5 - jump, L * 0.18, frame);
      return { feet, eye };
    }
    const stretch = frame === 'walk' ? 1.25 : 1;
    ell(b, bx + L * 0.05, by + L * 0.02, L * 0.42 * stretch, L * 0.32 / stretch, 'fur');
    // back foot and front paw
    ell(b, bx + L * 0.25, feet - 1, L * 0.24, L * 0.08, 'fur');
    thick(b, Math.round(bx - L * 0.28 - (frame === 'walk' ? L * 0.15 : 0)), Math.round(by + L * 0.1), Math.round(bx - L * 0.3 - (frame === 'walk' ? L * 0.25 : 0)), feet, 2, 'fur');
    if (look.tail === 'long') thick(b, Math.round(bx + L * 0.35), Math.round(by + L * 0.1), Math.round(bx + L * 0.95), Math.round(feet - 1), Math.max(2, Math.round(L * 0.09)), 'fur'); // a kangaroo's big tail
    else tail(b, { ...look, tail: 'short', tailTag: look.belly ? 'belly' : 'fur' }, bx + L * 0.4, by - L * 0.05, L * 0.2, frame);
    const r = L * 0.22;
    const eye = head(b, { ...look, snout: look.snout ?? 0.45, ears: look.ears || 'long' }, bx - L * 0.35, by - L * (look.tall ?? 0.25) + (frame === 'walk' ? L * 0.08 : 0), r, frame);
    if (look.dark && look.ears === 'long') { /* black ear tips (hares) are drawn by ears() */ }
    return { feet, eye };
  },

  /** Low and long: squirrels, chipmunks, raccoons, marmots, otters on land, foxes in the snow (smallLegs() below). */
  small: (b, look, frame) => (look.mark === 'skunk' && frame === 'pose' ? handstand(b, look) : smallLegs(b, look, frame)),

  /** Perching birds: cardinals, jays, puffins, parrots, toucans. Wings out on 'fly'. */
  bird(b, look, frame) {
    if (look.form) return formBird(b, look, frame);
    const L = look.len;
    const by = L * 0.9; const bx = L * 0.8; const feet = Math.round(by + L * 0.42);
    const fly = frame === 'fly' || (frame === 'walk' && !look.runs);
    if (!fly) {
      const legT = look.feet ? 'feet' : 'dark'; const legC = look.feet || 'dark';
      const run = frame === 'walk' ? Math.round(L * 0.2) : 0; // a runner's legs scissor apart
      thick(b, Math.round(bx - 1), Math.round(by + L * 0.2), Math.round(bx - 1 - run), feet, 1, legT === 'feet' ? 'feet' : 'dark');
      thick(b, Math.round(bx + 2), Math.round(by + L * 0.2), Math.round(bx + 2 + run), feet, 1, legT === 'feet' ? 'feet' : 'dark');
      if (look.feet) { b.each((x, y) => { if (b.tag(x, y) === 'feet') b.set(x, y, legC, 'feet'); }); b.rect(Math.round(bx - 4), feet, 4, 1, legC, 'feet'); b.rect(Math.round(bx + 1), feet, 4, 1, legC, 'feet'); }
    }
    // tail
    if (look.tail === 'long') thick(b, Math.round(bx + L * 0.25), Math.round(by + L * 0.05), Math.round(bx + L * 0.75), Math.round(by + L * (fly ? 0.05 : 0.45)), 2, look.tailTag || 'fur');
    else thick(b, Math.round(bx + L * 0.25), Math.round(by + L * 0.05), Math.round(bx + L * 0.5), Math.round(by + L * (fly ? 0.05 : 0.3)), 2, look.tailTag || 'fur');
    if (look.train && frame === 'pose') { // the peacock fans his train up behind him
      for (let a = Math.PI * 1.05; a <= Math.PI * 1.95; a += 0.025) for (let rr = L * 0.25; rr < L * 0.95; rr += 1) b.set(Math.round(bx + L * 0.15 + Math.cos(a) * rr), Math.round(by + L * 0.1 + Math.sin(a) * rr), 'accent', 'accent');
      for (let a = Math.PI * 1.1; a <= Math.PI * 1.9; a += 0.14) for (const rr of [L * 0.62, L * 0.86]) { const ex = Math.round(bx + L * 0.15 + Math.cos(a) * rr); const ey = Math.round(by + L * 0.1 + Math.sin(a) * rr); ell(b, ex, ey, 1.6, 1.6, 'eyespot', '#fcc419'); b.set(ex, ey, '#1c3d8a', 'eyespot'); }
    } else if (look.train) { // trailing behind
      for (let k = 0; k < L * 0.9; k += 1) { const hh = Math.max(1, Math.round(L * 0.1 * (1 - k / (L * 1.2)))); for (let y = -hh; y <= hh; y += 1) b.set(Math.round(bx + L * 0.2 + k), Math.round(by + L * 0.15 + k * (fly ? 0 : 0.25) + y), 'accent', 'accent'); if (k % 6 === 4) b.set(Math.round(bx + L * 0.2 + k), Math.round(by + L * 0.15 + k * (fly ? 0 : 0.25)), '#fcc419', 'eyespot'); }
    }
    ell(b, bx, by, L * 0.32, L * 0.25, 'fur');
    if (look.belly) ell(b, bx - L * 0.08, by + L * 0.1, L * 0.2, L * 0.14, 'belly');
    // wing
    if (fly) {
      const up = frame === 'fly';
      for (let t = 0; t < 4; t += 1) thick(b, Math.round(bx - L * 0.05), Math.round(by - L * 0.05), Math.round(bx + L * (0.1 + t * 0.12)), Math.round(by + (up ? -L * (0.7 - t * 0.08) : L * (0.35 - t * 0.05))), 2, t === 3 && look.mark === 'wingbar' ? 'accent' : 'fur');
    } else {
      ell(b, bx + L * 0.06, by - L * 0.02, L * 0.22, L * 0.15, look.wingTag || 'fur');
      if (look.mark === 'wingbar') thick(b, Math.round(bx - L * 0.05), Math.round(by), Math.round(bx + L * 0.2), Math.round(by), 1, 'accent');
    }
    const r = L * 0.2;
    const hx = bx - L * 0.28; const hy = by - L * 0.3;
    b.hd = { x: hx, y: hy, r, ry: r, pose: frame === 'pose' };
    if (look.extra === 'crest') { thick(b, Math.round(hx), Math.round(hy - r), Math.round(hx + r * 0.8), Math.round(hy - r * 2), 2, 'fur'); }
    ell(b, hx, hy, r, r, 'fur');
    if (look.mark === 'cap') ell(b, hx, hy - r * 0.5, r * 0.9, r * 0.45, 'dark');
    if (look.mark === 'mask') ell(b, hx - r * 0.4, hy + r * 0.1, r * 0.55, r * 0.45, 'dark');
    if (look.mark === 'chest') ell(b, hx + r * 0.1, hy + r * 1.2, r * 0.7, r * 0.6, 'accent');
    if (look.face) { ell(b, hx - r * 0.15, hy + r * 0.1, r * 0.7, r * 0.6, 'face', look.face); if (look.tufts) for (let k = 0; k < 4; k += 1) b.set(Math.round(hx + r * 0.4 + k), Math.round(hy - r * 0.5 + k * 0.6), look.tufts, 'tuft'); }
    // beak
    const bl = Math.max(2, Math.round(L * (look.bill ?? 0.14)));
    const pose = frame === 'pose';
    if (pose) { b.rect(Math.round(hx - 1), Math.round(hy + r * 0.3), 2, Math.max(1, Math.round(bl * 0.6)), 'beak', 'beak'); }
    else for (let k = 0; k < bl; k += 1) b.rect(Math.round(hx - r - k), Math.round(hy + (look.bigBill ? -1 : 0)), 1, look.fineBill ? 1 : Math.max(1, Math.round((look.bigBill ? 4 : 2) * (1 - k / bl))) + 1, 'beak', 'beak');
    const eye = eyes(b, look, hx, hy - 0.5, Math.max(4, r), frame);
    return { feet, eye };
  },

  /** Owls and eagles: upright, broad. Owls turn their whole face to you. */
  'big-bird'(b, look, frame) {
    const L = look.len;
    const by = L * 0.95; const bx = L * 0.75; const feet = Math.round(by + L * 0.45);
    const fly = frame === 'fly' || frame === 'walk';
    if (fly) {
      const up = frame === 'fly';
      ell(b, bx, by, L * 0.35, L * 0.18, 'fur');
      for (let s = -1; s <= 1; s += 2) for (let t = 0; t < 5; t += 1) thick(b, Math.round(bx + s * L * 0.05), Math.round(by - L * 0.05), Math.round(bx + s * L * (0.25 + t * 0.12)), Math.round(by + (up ? -L * (0.5 - t * 0.05) : L * (0.25 + t * 0.02))), 2, t > 3 && look.mark === 'wingbar' ? 'dark' : 'fur');
      ell(b, bx - L * 0.35, by - L * 0.08, L * 0.15, L * 0.14, look.headTag || 'fur');
      b.rect(Math.round(bx - L * 0.5 - 2), Math.round(by - L * 0.08), 3, 2, 'beak', 'beak');
      if (look.tail !== 'none') thick(b, Math.round(bx + L * 0.3), Math.round(by), Math.round(bx + L * 0.55), Math.round(by), 3, look.tailTag || 'fur');
      if (look.tailBand) thick(b, Math.round(bx + L * 0.46), Math.round(by - 1), Math.round(bx + L * 0.46), Math.round(by + 2), 2, 'accent');
      return { feet: Math.round(by + L * 0.2), eye: [Math.round(bx - L * 0.38), Math.round(by - L * 0.1)] };
    }
    thick(b, Math.round(bx - 2), Math.round(by + L * 0.3), Math.round(bx - 2), feet, 2, 'beak');
    thick(b, Math.round(bx + 2), Math.round(by + L * 0.3), Math.round(bx + 2), feet, 2, 'beak');
    if (!look.owl) { // hawks and eagles: slimmer, leaning forward, tail showing below
      thick(b, Math.round(bx + L * 0.1), Math.round(by + L * 0.2), Math.round(bx + L * 0.2), Math.round(feet + L * 0.08), 4, look.tailTag || 'fur');
      if (look.tailBand) for (const k of [0.45, 0.62]) thick(b, Math.round(bx + L * (0.1 + 0.1 * k)) - 1, Math.round(by + L * 0.2 + (feet - by - L * 0.12) * k), Math.round(bx + L * (0.1 + 0.1 * k)) + 4, Math.round(by + L * 0.2 + (feet - by - L * 0.12) * k), 1, 'accent');
      ell(b, bx + L * 0.04, by + L * 0.08, L * 0.22, L * 0.3, 'fur');
      ell(b, bx - L * 0.06, by - L * 0.14, L * 0.19, L * 0.24, 'fur');
      if (look.belly) ell(b, bx - L * 0.1, by, L * 0.12, L * 0.22, 'belly');
      ell(b, bx + L * 0.1, by + L * 0.02, L * 0.13, L * 0.32, 'fur'); // folded wing down to the tail
      thick(b, Math.round(bx + L * 0.12), Math.round(by + L * 0.2), Math.round(bx + L * 0.18), Math.round(by + L * 0.38), 2, 'dark');
      const r = L * 0.2; const hx = bx - L * 0.2; const hy = by - L * 0.42;
      ell(b, hx, hy, r, r * 0.9, look.headTag || 'fur');
      if (frame === 'pose') {
        for (const s2 of [-1, 1]) { const ex = Math.round(hx + s2 * r * 0.45); b.rect(ex - 1, Math.round(hy) - 1, 2, 2, look.eye || INK, 'eye'); b.set(ex - 1, Math.round(hy) - 1, '#ffffff', 'shine'); b.rect(ex - 1, Math.round(hy) - 2, 3, 1, 'dark', 'dark'); }
        b.rect(Math.round(hx), Math.round(hy + r * 0.25), 2, 2, 'beak', 'beak'); b.set(Math.round(hx), Math.round(hy + r * 0.25) + 2, 'beak', 'beak');
        return { feet, eye: [Math.round(hx), Math.round(hy)] };
      }
      // hooked beak: out, then down at the tip
      const bx0 = Math.round(hx - r);
      b.rect(bx0 - 3, Math.round(hy), 4, 2, 'beak', 'beak'); b.set(bx0 - 3, Math.round(hy) + 2, 'beak', 'beak'); b.set(bx0 - 4, Math.round(hy) + 1, 'beak', 'beak');
      const ex = Math.round(hx - r * 0.35); const ey = Math.round(hy - 1);
      b.rect(ex - 1, ey - 1, 2, 2, look.eye || INK, 'eye'); b.set(ex - 1, ey - 1, '#ffffff', 'shine');
      b.rect(ex - 2, ey - 2, 4, 1, 'dark', 'dark'); // brow
      return { feet, eye: [ex, ey] };
    }
    ell(b, bx, by, L * 0.3, L * 0.4, 'fur');
    if (look.belly) ell(b, bx - L * 0.06, by + L * 0.06, L * 0.18, L * 0.28, 'belly');
    if (look.mark === 'spots') for (let k = 0; k < 7; k += 1) px(b, Math.round(bx - L * 0.15 + ((k * 5) % 7)), Math.round(by - L * 0.1 + ((k * 3) % 6) * 2), 'dark');
    ell(b, bx + L * 0.12, by, L * 0.16, L * 0.3, 'fur'); // folded wing
    const r = L * 0.22;
    const hx = bx - L * 0.05; const hy = by - L * 0.48;
    const owl = look.owl;
    ell(b, hx, hy, r * 1.05, r, look.headTag || 'fur');
    if (owl && look.ears === 'tuft') for (const s of [-1, 1]) thick(b, Math.round(hx + s * r * 0.6), Math.round(hy - r * 0.7), Math.round(hx + s * r * 0.85), Math.round(hy - r * 1.4), 2, 'fur');
    if (owl || frame === 'pose') {
      // a face toward you: owls always, eagles when they pose
      if (owl) { ell(b, hx - r * 0.42, hy, r * 0.42, r * 0.42, 'belly'); ell(b, hx + r * 0.42, hy, r * 0.42, r * 0.42, 'belly'); }
      const blink = owl && frame !== 'pose' && frame !== 'stand';
      for (const s of [-1, 1]) {
        const ex = Math.round(hx + s * r * 0.42); const ey = Math.round(hy);
        if (blink) b.rect(ex - 1, ey, 2, 1, INK, 'eye');
        else { b.rect(ex - 1, ey - 1, 2, 2, look.eye || INK, 'eye'); if (look.eye) b.set(ex, ey, INK, 'eye'); b.set(ex - 1, ey - 1, '#ffffff', 'shine'); }
      }
      b.rect(Math.round(hx), Math.round(hy + r * 0.3), 1, 2, 'beak', 'beak');
      return { feet, eye: [Math.round(hx), Math.round(hy)] };
    }
    for (let k = 0; k < 3; k += 1) b.rect(Math.round(hx - r - k), Math.round(hy), 1, 3 - k, 'beak', 'beak');
    const eye = eyes(b, look, hx - 1, hy - 0.5, Math.max(4, r), frame);
    return { feet, eye };
  },

  /** Herons, cranes, flamingos: long legs, long neck. */
  wader(b, look, frame) {
    if (look.form) return formBird(b, look, frame);
    const L = look.len;
    const bx = L * 0.8; const by = L * 0.9; const feet = Math.round(by + L * 0.9);
    const fly = frame === 'fly' || frame === 'walk';
    if (fly) thick(b, Math.round(bx), Math.round(by + L * 0.1), Math.round(bx + L * 0.5), Math.round(by + L * 0.12), 1, 'beak');
    else { thick(b, Math.round(bx - 1), Math.round(by + L * 0.1), Math.round(bx - 2), feet, 1, 'beak'); thick(b, Math.round(bx + 2), Math.round(by + L * 0.1), Math.round(bx + 3), feet, 1, 'beak'); b.rect(Math.round(bx - 4), feet, 3, 1, 'beak', 'beak'); b.rect(Math.round(bx + 1), feet, 3, 1, 'beak', 'beak'); }
    // body: a sloped oval (tail end low)
    ell(b, bx, by, L * 0.28, L * 0.13, 'fur'); ell(b, bx + L * 0.16, by + L * 0.05, L * 0.16, L * 0.09, 'fur');
    if (fly) for (const up of [true]) for (let t = 0; t < 4; t += 1) thick(b, Math.round(bx), Math.round(by), Math.round(bx + L * (0.05 + t * 0.12)), Math.round(by + (frame === 'fly' === up ? -L * 0.6 : L * 0.3)), 2, t === 3 ? 'dark' : 'fur');
    const hx = bx - L * (fly ? 0.65 : 0.3); const hy = by - L * (fly ? 0.05 : 0.65);
    if (fly) thick(b, Math.round(bx - L * 0.2), Math.round(by - L * 0.05), Math.round(hx + 1), Math.round(hy + 1), 2, 'fur');
    else { // an S-curved neck
      const mx = bx - L * 0.12; const my = by - L * 0.35;
      thick(b, Math.round(bx - L * 0.2), Math.round(by - L * 0.05), Math.round(mx), Math.round(my), 2, 'fur');
      thick(b, Math.round(mx), Math.round(my), Math.round(hx + 1), Math.round(hy + 2), 2, 'fur');
    }
    ell(b, hx, hy, L * 0.09, L * 0.08, look.face ? 'face' : 'fur', look.face || 'fur');
    const bl = Math.round(L * (look.bill ?? 0.3));
    if (frame === 'pose') b.rect(Math.round(hx - 1), Math.round(hy + 1), 2, Math.round(bl * 0.4), 'beak', 'beak');
    else thick(b, Math.round(hx - 2), Math.round(hy), Math.round(hx - 2 - bl), Math.round(hy + (look.bent ? 3 : 1)), 1, 'beak');
    if (look.mark === 'cap') thick(b, Math.round(hx - 1), Math.round(hy - 1), Math.round(hx + L * 0.15), Math.round(hy - 2), 1, 'dark');
    const eye = eyes(b, look, hx + 1, hy - 0.5, 3, frame === 'pose' ? 'pose' : 'stand');
    if (look.xmas) { // a hat and a scarf for the December flamingo
      b.hd = { x: hx, y: hy, r: L * 0.1, ry: L * 0.09, pose: frame === 'pose' };
      b.neck = fly ? null : { x0: bx - L * 0.12, y0: by - L * 0.35, x1: hx + 1, y1: hy + 2, w: 3, tm: 0.3 }; // (no scarf in the air: the neck lies flat)
    }
    return { feet, eye };
  },

  /** In the water: a back, a head, and (whales) a fin or a tail. Only the part above the water line is drawn. */
  swim(b, look, frame) {
    const L = look.len;
    const wy = Math.round(L * 0.9); // the water line
    const bx = L * 0.8;
    const kind = look.swim || 'head'; // 'head' (seal, otter), 'back' (whale, orca, dolphin), 'float' (otter on its back)
    if (kind === 'leap') { // a dolphin jumping in an arc: a beak, a smile, a fin and a fluke
      const hgt = L * (frame === 'walk' ? 0.32 : 0.42); const th = Math.max(3, Math.round(L * 0.13));
      const pt = (t) => [bx - L * 0.5 + t * L, wy - Math.sin(t * Math.PI) * hgt];
      for (let t = 0.08; t <= 0.92; t += 0.02) { const [x, y] = pt(t); const w = Math.round(th * (0.55 + Math.sin(t * Math.PI) * 0.5)); b.rect(Math.round(x), Math.round(y - w / 2), 1, w, 'fur', 'fur'); }
      for (let t = 0.2; t <= 0.8; t += 0.03) { const [x, y] = pt(t); b.set(Math.round(x), Math.round(y + th * 0.4), 'belly', 'belly'); }
      const [hx, hy] = pt(0.12); const [fx, fy] = pt(0.5); const [tx, ty] = pt(0.9);
      thick(b, Math.round(hx - 1), Math.round(hy + 1), Math.round(hx - 4), Math.round(hy + 3), 2, 'fur'); // the beak
      b.set(Math.round(hx - 1), Math.round(hy + 2), INK, 'smile'); b.set(Math.round(hx), Math.round(hy + 2), INK, 'smile');
      b.set(Math.round(hx + 1), Math.round(hy - 1), INK, 'eye');
      for (let k = 0; k < 4; k += 1) b.rect(Math.round(fx - k * 0.4), Math.round(fy - th * 0.5 - k), Math.max(1, 3 - k), 1, 'dark', 'dark');
      for (const s of [-1, 1]) thick(b, Math.round(tx), Math.round(ty), Math.round(tx + 3), Math.round(ty + s * 3), 1, 'fur');
      const after = [];
      for (let x = Math.round(bx - L * 0.6); x <= Math.round(bx + L * 0.6); x += 1) if ((x & 3) !== 3) after.push([x, wy + 1, '#ffffff']);
      return { feet: wy, eye: [Math.round(hx + 1), Math.round(hy - 1)], after };
    }
    if (kind === 'back') {
      const arch = frame === 'walk' ? 0.6 : frame === 'pose' ? 1 : 0.8;
      for (let x = -L * 0.5; x <= L * 0.5; x += 1) { const hgt = Math.round(L * (look.back ?? 0.16) * arch * Math.cos((x / L) * Math.PI)); for (let y = 0; y < hgt; y += 1) b.set(Math.round(bx + x), wy - y, 'fur', 'fur'); }
      if (look.rostrum) { thick(b, Math.round(bx - L * 0.5), wy - Math.round(L * 0.03), Math.round(bx - L * 0.6), wy - 1, 2, 'fur'); b.set(Math.round(bx - L * 0.44), wy - Math.round(L * 0.08 * arch) - 1, INK, 'eye'); }
      if (look.roundSnout) { ell(b, bx - L * 0.5, wy - L * 0.06, L * 0.07, L * 0.06, 'fur'); b.set(Math.round(bx - L * 0.5), wy - Math.round(L * 0.08), INK, 'eye'); b.set(Math.round(bx - L * 0.56), wy - Math.round(L * 0.04), INK, 'nose'); }
      if (look.fin) { const fh = Math.round(L * (look.fin === 'tall' ? 0.32 : look.fin === 'mid' ? 0.2 : 0.12) * arch); for (let k = 0; k < fh; k += 1) b.rect(Math.round(bx + L * 0.05 - k * 0.25), wy - Math.round(L * 0.15 * arch) - k, Math.max(1, Math.round((fh - k) * 0.45)), 1, 'dark', 'dark'); }
      if (look.mark === 'patch') { ell(b, bx - L * 0.3, wy - L * 0.09 * arch, Math.max(2, L * 0.05), Math.max(1.4, L * 0.025), 'belly'); ell(b, bx + L * 0.16, wy - L * 0.17 * arch, L * 0.08, L * 0.03, 'accent'); }
      if (frame === 'pose' && look.fluke !== false) { // the tail fluke up out of the water
        const fx = bx + L * 0.42; const fw = Math.max(7, L * 0.13); const ftop = wy - Math.round(L * 0.26);
        thick(b, Math.round(fx), wy, Math.round(fx + 1), ftop + 2, Math.max(2, Math.round(L * 0.03)), 'fur');
        for (const sd of [-1, 1]) for (let t = 0; t <= 1; t += 0.1) { const x = fx + 1 + sd * t * fw; const y = ftop + 2 - Math.sin(t * Math.PI * 0.8) * 2 - t * 2; b.rect(Math.round(x), Math.round(y), 1, Math.max(2, Math.round(4 - t * 2)), 'fur', 'fur'); }
      }
      if (frame === 'pose' && look.spout !== false) { // a puff of spray over the blowhole
        const sx = bx - L * 0.3; const sy = wy - Math.round(L * (look.back ?? 0.16)) - 4;
        for (const [dx, dy, rr] of [[0, 0, 2.2], [-3, -3, 2.6], [3, -3, 2.6], [0, -6, 3]]) ell(b, sx + dx, sy + dy, rr, rr * 0.8, 'spray', '#e7f5ff');
      }
      return { feet: wy, eye: [Math.round(bx - L * 0.35), wy - 2] };
    }
    if (kind === 'beaver') { // a beaver swimming: a long low back, its flat scaly tail behind; it lifts its head to show you its orange teeth
      const pose = frame === 'pose'; const up = frame === 'peek' ? 0.6 : 1; const r = L * 0.19;
      for (let k = 0; k < L * 0.36; k += 1) { const th = Math.round(L * 0.05 + Math.sin(Math.min(1, k / (L * 0.3)) * 1.9) * L * 0.05); const y0 = wy - Math.round(k * (pose ? 0.42 : 0.12)) - th; for (let y = 0; y <= th + (pose ? 1 : 0); y += 1) b.set(Math.round(bx + L * 0.36 + k), y0 + y, (k + y * 2) % 4 === 0 ? mix(look.dark, '#ffffff', 0.22) : look.dark, 'paddle'); }
      ell(b, bx + L * 0.14, wy, L * 0.36, L * 0.2 * up, 'fur');
      const hx = bx - L * 0.26; const hy = wy - L * (pose ? 0.24 : 0.12) * up;
      ell(b, bx - L * 0.14, wy - L * 0.03, L * 0.2, L * (pose ? 0.22 : 0.14) * up, 'fur');
      for (const ex of pose ? [hx - r * 0.75, hx + r * 0.75] : [hx + r * 0.45]) ell(b, ex, hy - r * 0.75, 1.7, 1.6, 'dark');
      ell(b, hx, hy, r * 1.05, r * 0.92, 'fur');
      if (pose) {
        ell(b, hx, hy + r * 0.42, r * 0.62, r * 0.4, 'belly'); b.rect(Math.round(hx) - 1, Math.round(hy + r * 0.1), 3, 2, look.nose || INK, 'nose');
        b.rect(Math.round(hx) - 1, Math.round(hy + r * 0.62), 3, 3, '#f59f3a', 'teeth'); b.set(Math.round(hx), Math.round(hy + r * 0.62) + 1, '#b5651d', 'teeth');
        for (const s2 of [-1, 1]) { const ex = Math.round(hx + s2 * r * 0.5); b.rect(ex, Math.round(hy - r * 0.25), 1, 2, INK, 'eye'); b.set(ex, Math.round(hy - r * 0.25), '#ffffff', 'shine'); }
      } else {
        ell(b, hx - r * 0.75, hy + r * 0.25, r * 0.55, r * 0.45, 'belly'); b.rect(Math.round(hx - r * 1.3), Math.round(hy), 2, 2, look.nose || INK, 'nose');
        b.rect(Math.round(hx - r * 1.05), Math.round(hy + r * 0.55), 2, 2, '#f59f3a', 'teeth');
        b.rect(Math.round(hx - r * 0.3), Math.round(hy - r * 0.35), 1, 2, INK, 'eye'); b.set(Math.round(hx - r * 0.3), Math.round(hy - r * 0.35), '#ffffff', 'shine');
      }
      b.each((x, y) => { if (y > wy) b.del(x, y); });
      const after = [];
      for (let x = Math.round(bx - L * 0.55); x <= Math.round(bx + L * 0.75); x += 1) if ((x & 3) !== 2) after.push([x, wy + 1, '#ffffff']);
      return { feet: wy, eye: [Math.round(hx), Math.round(hy)], after };
    }
    if (kind === 'swan') { // a swan gliding: a white body on the water, an S-curved neck, an orange beak
      ell(b, bx, wy - L * 0.08, L * 0.32, L * 0.12, 'fur');
      ell(b, bx + L * 0.08, wy - L * 0.16, L * 0.2, L * 0.09, 'fur'); // folded wings, raised
      const pose = frame === 'pose';
      const nx = bx - L * 0.26; const hx = bx - L * (pose ? 0.3 : 0.36); const hy = wy - L * 0.5;
      thick(b, Math.round(nx), Math.round(wy - L * 0.1), Math.round(nx - L * 0.06), Math.round(wy - L * 0.3), 3, 'fur');
      thick(b, Math.round(nx - L * 0.06), Math.round(wy - L * 0.3), Math.round(hx + 1), Math.round(hy + 2), 3, 'fur');
      ell(b, hx, hy, L * 0.07, L * 0.06, 'fur');
      if (pose) { b.rect(Math.round(hx) - 1, Math.round(hy + 2), 2, 3, 'beak', 'beak'); for (const s2 of [-1, 1]) b.set(Math.round(hx + s2 * 2), Math.round(hy), INK, 'eye'); }
      else { b.rect(Math.round(hx - L * 0.07) - 3, Math.round(hy), 4, 2, 'beak', 'beak'); b.set(Math.round(hx - L * 0.07), Math.round(hy - 1), 'dark', 'dark'); b.set(Math.round(hx - 1), Math.round(hy - 1), INK, 'eye'); }
      b.each((x, y) => { if (y > wy) b.del(x, y); });
      const after = [];
      for (let x = Math.round(bx - L * 0.45); x <= Math.round(bx + L * 0.4); x += 1) if ((x & 3) !== 2) after.push([x, wy + 1, '#ffffff']);
      return { feet: wy, eye: [Math.round(hx), Math.round(hy)], after };
    }
    if (kind === 'float') { // otter on its back: pale face, paws on the chest holding a shell, feet up
      ell(b, bx, wy - L * 0.06, L * 0.34, L * 0.11, 'fur');
      ell(b, bx - L * 0.02, wy - L * 0.12, L * 0.2, L * 0.06, 'belly');
      for (const fx of [bx + L * 0.28, bx + L * 0.36]) { thick(b, Math.round(fx), Math.round(wy - L * 0.1), Math.round(fx + 1), Math.round(wy - L * 0.24), 2, 'dark'); }
      const hr = L * 0.15; const hx = bx - L * 0.36; const hy = wy - L * 0.14;
      ell(b, hx, hy, hr, hr * 0.9, 'belly');
      for (const s2 of [-1, 1]) ell(b, hx + s2 * hr * 0.7, hy - hr * 0.8, 1.3, 1.3, 'fur');
      for (const s2 of [-1, 1]) { b.set(Math.round(hx + s2 * hr * 0.4), Math.round(hy - 1), INK, 'eye'); }
      if (frame === 'pose') for (const s2 of [-1, 1]) b.set(Math.round(hx + s2 * hr * 0.4), Math.round(hy - 2), '#ffffff', 'shine');
      b.rect(Math.round(hx) - 1, Math.round(hy + 1), 2, 1, INK, 'nose');
      // forepaws on the chest, holding a shell
      thick(b, Math.round(bx - L * 0.16), Math.round(wy - L * 0.12), Math.round(bx - L * 0.1), Math.round(wy - L * 0.22), 2, 'dark');
      ell(b, bx - L * 0.12, wy - L * 0.24, 2, 1.5, 'accent');
      const after = [];
      for (let x = Math.round(bx - L * 0.55); x <= Math.round(bx + L * 0.45); x += 1) if ((x & 3) !== 3) after.push([x, wy + 1, '#ffffff']);
      return { feet: wy, eye: [Math.round(hx), Math.round(hy)], after };
    }
    if (look.seal) { // a round dome head looking at you, big dark eyes, whiskers, a ripple
      const r = L * (look.headR ?? 0.18); const up = frame === 'peek' ? 0.55 : 1;
      ell(b, bx + r * 1.3, wy, r * 1.5, r * 0.55, 'fur'); // back hump behind
      const hx = bx - r * 0.2; const hy = wy - r * 0.9 * up;
      ell(b, hx, wy - r * 0.2, r * 1.0, r * 0.9 * up + 1, 'fur');
      ell(b, hx, hy, r * 1.2, r * 0.95, 'fur');
      const pose = frame === 'pose' || frame === 'peek';
      const exs = pose ? [hx - r * 0.5, hx + r * 0.5] : [hx - r * 0.75, hx + r * 0.05];
      ell(b, pose ? hx : hx - r * 0.55, hy + r * 0.45, r * 0.5, r * 0.32, 'belly');
      for (const ex of exs) { b.rect(Math.round(ex) - 1, Math.round(hy) - 1, 2, 2, INK, 'eye'); b.set(Math.round(ex) - 1, Math.round(hy) - 1, '#ffffff', 'shine'); }
      const nx = Math.round(pose ? hx : hx - r * 0.75); b.rect(nx - 1, Math.round(hy + r * 0.3), 2, 1, INK, 'nose');
      for (const s2 of [-1, 1]) { b.set(nx + s2 * 2, Math.round(hy + r * 0.5), '#f1f3f5', 'whisker'); b.set(nx + s2 * 3, Math.round(hy + r * 0.45), '#f1f3f5', 'whisker'); }
      if (look.mark === 'spots') for (let k = 0; k < 4; k += 1) px(b, Math.round(hx + r * 0.6 + k * 2), Math.round(hy - r * 0.4 + (k % 2) * 2), 'dark');
      b.each((x, y) => { if (y > wy) b.del(x, y); });
      const after = [];
      for (let x = Math.round(hx - r * 2); x <= Math.round(bx + r * 2.6); x += 1) if ((x & 3) !== 1) after.push([x, wy + 1, '#ffffff']);
      return { feet: wy, eye: [Math.round(hx), Math.round(hy)], after };
    }
    // a head and neck out of the water (seal, otter, turtle, crocodile eyes)
    const r = L * (look.headR ?? 0.16);
    const up = frame === 'peek' ? 0.5 : 1;
    thick(b, Math.round(bx), wy, Math.round(bx - r * 0.2), Math.round(wy - r * 1.3 * up), Math.round(r * 1.6), 'fur');
    if (look.shell) ell(b, bx + r * 1.6, wy, r * 2.2, r * 0.9, 'shell');
    const eye = head(b, look, bx - r * 0.2, wy - r * 1.6 * up, r, frame === 'peek' ? 'pose' : frame);
    if (look.whiskers) for (const s of [-1, 1]) thick(b, Math.round(bx - r * 0.2 + s * r * (frame === 'pose' ? 0.7 : 0) - (frame === 'pose' ? 0 : r)), Math.round(wy - r * 1.3 * up), Math.round(bx - r * 0.2 + s * r * 1.4 - (frame === 'pose' ? 0 : r)), Math.round(wy - r * 1.2 * up), 1, 'belly');
    // cut everything below the water line
    b.each((x, y) => { if (y > wy) b.del(x, y); });
    return { feet: wy, eye };
  },

  /** Frogs and toads: crouched, big eyes on top. */
  frog(b, look, frame) {
    const L = look.len;
    const bx = L * 0.7; const by = L * 0.8; const feet = Math.round(by + L * 0.25);
    const jump = frame === 'walk';
    if (jump) { thick(b, Math.round(bx + L * 0.2), Math.round(by), Math.round(bx + L * 0.7), Math.round(by + L * 0.15), 2, 'fur'); thick(b, Math.round(bx - L * 0.2), Math.round(by), Math.round(bx - L * 0.5), Math.round(by + L * 0.1), 2, 'fur'); }
    else { ell(b, bx + L * 0.22, by + L * 0.12, L * 0.18, L * 0.12, 'fur'); thick(b, Math.round(bx - L * 0.2), Math.round(by), Math.round(bx - L * 0.25), feet, 2, 'fur'); }
    ell(b, bx, by, L * 0.34, L * 0.2, 'fur');
    ell(b, bx - L * 0.06, by + L * 0.08, L * 0.24, L * 0.1, 'belly');
    if (look.mark === 'spots') for (let k = 0; k < 4; k += 1) px(b, Math.round(bx - L * 0.1 + k * 2.3), Math.round(by - L * 0.08 + (k % 2) * 2), 'dark');
    const pose = frame === 'pose';
    const spots = pose ? [bx - L * 0.14, bx + L * 0.06] : [bx - L * 0.18];
    for (const ex of spots) { ell(b, ex, by - L * 0.18, 2, 2, 'fur'); b.set(Math.round(ex), Math.round(by - L * 0.2), look.eye || INK, 'eye'); if (pose) b.set(Math.round(ex) - 1, Math.round(by - L * 0.21), '#ffffff', 'shine'); }
    if (pose && look.croak !== false) ell(b, bx - L * 0.3, by + L * 0.08, L * 0.12, L * 0.1, 'accent'); // throat puffed out
    return { feet, eye: [Math.round(spots[0]), Math.round(by - L * 0.2)] };
  },

  /** Lizards, salamanders, iguanas, crocodiles: long and low. */
  lizard(b, look, frame) {
    if (look.form) return formLizard(b, look, frame);
    const L = look.len;
    const bx = L * 0.7; const by = L * 0.8; const feet = Math.round(by + L * 0.12);
    const sw = frame === 'walk' ? 2 : 0;
    if (look.mantis) { // a mantis shrimp: a jointed body, a fan tail, eyes on stalks, folded clubs
      for (let i = 0; i < 4; i += 1) thick(b, Math.round(bx - L * 0.12 + i * L * 0.09), Math.round(by + L * 0.05), Math.round(bx - L * 0.13 + i * L * 0.09 + (i % 2 ? sw : -sw) / 2), feet, 1, 'accent');
      for (let i = 0; i < 6; i += 1) ell(b, bx - L * 0.22 + i * L * 0.1, by - L * 0.02, L * 0.065, L * (0.11 - i * 0.01), 'fur');
      for (let i = 1; i < 6; i += 1) for (let y = -2; y <= 1; y += 1) px(b, Math.round(bx - L * 0.27 + i * L * 0.1), Math.round(by - L * 0.02 + y), 'dark');
      for (const s2 of [-1, 0, 1]) thick(b, Math.round(bx + L * 0.33), Math.round(by - L * 0.02), Math.round(bx + L * 0.47), Math.round(by - L * 0.02 + s2 * L * 0.09), 2, 'accent');
      const hx = bx - L * 0.33; const hy = by - L * 0.03;
      ell(b, hx, hy, L * 0.09, L * 0.08, 'face', look.face || 'fur');
      thick(b, Math.round(hx - 1), Math.round(hy + L * 0.05), Math.round(hx - L * 0.11), Math.round(hy + L * 0.1), 2, 'accent');
      thick(b, Math.round(hx - L * 0.11), Math.round(hy + L * 0.1), Math.round(hx - L * 0.08), Math.round(hy + L * 0.16), 2, 'accent');
      thick(b, Math.round(hx - L * 0.06), Math.round(hy - L * 0.03), Math.round(hx - L * 0.26), Math.round(hy - L * 0.13), 1, 'dark');
      const eyesAt = frame === 'pose' ? [-2, 2] : [-1];
      for (const d of eyesAt) {
        thick(b, Math.round(hx + d), Math.round(hy - L * 0.05), Math.round(hx + d * 1.5), Math.round(hy - L * 0.13), 1, 'face');
        b.rect(Math.round(hx + d * 1.5) - 1, Math.round(hy - L * 0.17), 2, 2, '#3bc9db', 'eye');
        b.set(Math.round(hx + d * 1.5) - 1, Math.round(hy - L * 0.17), '#ffffff', 'shine');
      }
      return { feet, eye: [Math.round(hx), Math.round(hy - L * 0.16)] };
    }
    for (const [i, lx] of [bx - L * 0.2, bx + L * 0.15].entries()) thick(b, Math.round(lx), Math.round(by), Math.round(lx + (i ? sw : -sw) - 1), feet, 1, 'fur');
    const ry = L * (look.bodyH ?? 0.08);
    ell(b, bx, by, L * 0.28, ry, 'fur');
    thick(b, Math.round(bx + L * 0.25), Math.round(by), Math.round(bx + L * 0.75), Math.round(by + (frame === 'walk' ? -2 : 2)), Math.max(1, Math.round(L * (look.tailW ?? 0.06))), 'fur');
    b.body = { x: bx, y: by, rx: L * 0.28, ry };
    if (look.mark === 'beads') { // a Gila monster: bumpy beaded skin, black blotches over the pink, bands down the tail
      const dots = [];
      b.each((x, y) => { if (b.tag(x, y) !== 'fur' || !b.get(x, y)) return; const tail = x > bx + L * 0.24; if (tail ? Math.floor((x - bx) / 3) % 2 === 0 : hash(x >> 1, y >> 1, 7) < 0.5) dots.push([x, y]); });
      for (const [x, y] of dots) b.set(x, y, 'dark', 'dark');
    }
    if (look.tailCol) b.each((x, y) => { if (b.tag(x, y) === 'fur' && x > bx + L * 0.27) b.set(x, y, look.tailCol, 'tailCol'); }); // a whiptail's bright blue tail
    if (look.mark === 'whip') for (const dy of [-0.45, 0.35]) for (let x = Math.round(bx - L * 0.26); x < bx + L * 0.27; x += 1) px(b, x, Math.round(by + ry * dy), 'accent'); // pale stripes from nose to tail
    if (look.extra === 'crest') for (let k = 0; k < L * 0.5; k += 2) px(b, Math.round(bx - L * 0.2 + k), Math.round(by - L * 0.1), 'accent');
    if (look.mark === 'spots') for (let k = 0; k < 4; k += 1) px(b, Math.round(bx - L * 0.15 + k * 3), Math.round(by - 1), 'accent');
    if (look.mark === 'stripes') for (let k = 0; k < 4; k += 1) px(b, Math.round(bx - L * 0.15 + k * 3), Math.round(by), 'dark');
    const hx = bx - L * 0.33; const hy = by - (frame === 'pose' ? L * 0.08 : L * 0.02);
    ell(b, hx, hy, L * 0.1, L * 0.065, look.face ? 'face' : 'fur', look.face || 'fur');
    b.hd = { x: hx, y: hy, r: L * 0.1, ry: L * 0.065, pose: frame === 'pose' };
    if (look.throat) ell(b, hx + L * 0.02, hy + L * 0.06, L * 0.07, L * 0.04, 'throat', look.throat);
    if (look.collar) for (const dx of [0.1, 0.14]) for (let y = -2; y <= 2; y += 1) b.set(Math.round(hx + L * dx), Math.round(hy + y), INK, 'dark');
    if (frame === 'pose') { b.set(Math.round(hx - L * 0.05), Math.round(hy - 1), INK, 'eye'); b.set(Math.round(hx + L * 0.03), Math.round(hy - 1), INK, 'eye'); }
    else b.set(Math.round(hx - L * 0.03), Math.round(hy - 1), INK, 'eye');
    return { feet, eye: [Math.round(hx), Math.round(hy - 1)] };
  },

  /** Butterflies, moths, dragonflies, bees, fireflies. 'fly' = wings up. */
  bug(b, look, frame) {
    const L = look.len;
    const bx = L * 0.7; const by = L * 0.7;
    const up = frame === 'fly';
    const pose = frame === 'pose' || frame === 'stand';
    if (look.dragon) {
      thick(b, Math.round(bx - L * 0.35), Math.round(by), Math.round(bx + L * 0.45), Math.round(by), 1, 'fur');
      for (const s of [-1, 1]) for (const dx of [-0.12, 0.05]) thick(b, Math.round(bx + dx * L), Math.round(by), Math.round(bx + dx * L + 1), Math.round(by + s * L * (up ? 0.35 : 0.25)), 2, 'belly');
      ell(b, bx - L * 0.38, by, 1.5, 1.5, 'fur');
      return { feet: Math.round(by + 2), eye: [Math.round(bx - L * 0.38), Math.round(by)] };
    }
    if (look.beetle) { // a tiger beetle, side on: a shiny shell on six long legs, big eyes, curved jaws
      const run = frame === 'walk' || frame === 'fly';
      for (let i = 0; i < 3; i += 1) {
        const lx = bx - L * 0.22 + i * L * 0.24; const s2 = run ? (i % 2 ? 2 : -2) : 0;
        thick(b, Math.round(lx), Math.round(by + L * 0.08), Math.round(lx + s2 - 1), Math.round(by + L * 0.34), 1, 'dark');
      }
      ell(b, bx + L * 0.06, by, L * 0.4, L * 0.2, 'fur');
      thick(b, Math.round(bx - L * 0.2), Math.round(by - L * 0.1), Math.round(bx + L * 0.4), Math.round(by - L * 0.06), 1, 'belly');
      if (look.mark === 'spots') for (const [a, c] of [[0, -0.06], [0.18, 0.04], [-0.12, 0.06]]) px(b, Math.round(bx + a * L), Math.round(by + c * L), 'accent');
      const hx = bx - L * 0.42; const hy = by + L * 0.02;
      ell(b, hx, hy, L * 0.14, L * 0.12, 'fur');
      thick(b, Math.round(hx - L * 0.1), Math.round(hy + L * 0.06), Math.round(hx - L * 0.2), Math.round(hy + L * 0.02), 1, 'accent');
      b.rect(Math.round(hx - 1), Math.round(hy - 2), 2, 2, look.eye || '#212529', 'eye');
      if (frame === 'pose') b.rect(Math.round(hx + 2), Math.round(hy - 2), 2, 2, look.eye || '#212529', 'eye');
      return { feet: Math.round(by + L * 0.34), eye: [Math.round(hx), Math.round(hy - 2)] };
    }
    const span = up ? 0.25 : pose ? 0.5 : 0.4;
    for (const s of [-1, 1]) {
      ell(b, bx + s * L * span * 0.55, by - L * 0.12, L * span * 0.5, L * 0.22, 'fur');
      ell(b, bx + s * L * span * 0.45, by + L * 0.12, L * span * 0.38, L * 0.15, look.belly ? 'belly' : 'fur');
      if (look.mark === 'spots') { px(b, Math.round(bx + s * L * span * 0.7), Math.round(by - L * 0.15), 'accent'); px(b, Math.round(bx + s * L * span * 0.4), Math.round(by + L * 0.12), 'accent'); }
      if (look.mark === 'stripes') thick(b, Math.round(bx + s * 1), Math.round(by - L * 0.2), Math.round(bx + s * L * span), Math.round(by - L * 0.25), 1, 'dark');
    }
    thick(b, Math.round(bx), Math.round(by - L * 0.2), Math.round(bx), Math.round(by + L * 0.22), 1, 'dark');
    thick(b, Math.round(bx), Math.round(by - L * 0.22), Math.round(bx - 2), Math.round(by - L * 0.38), 1, 'dark');
    thick(b, Math.round(bx), Math.round(by - L * 0.22), Math.round(bx + 2), Math.round(by - L * 0.38), 1, 'dark');
    if (look.mark === 'glow') ell(b, bx, by + L * 0.2, 1.5, 1.5, 'accent');
    return { feet: Math.round(by + L * 0.25), eye: [Math.round(bx), Math.round(by - L * 0.2)] };
  },

  /** Bats: a furry body, big ears, wings of skin stretched over long fingers. */
  bat(b, look, frame) {
    const L = look.len;
    const bx = L * 0.9; const by = L * 0.7;
    const up = frame === 'fly' ? -1 : frame === 'walk' ? 0.4 : -0.3;
    for (const s of [-1, 1]) {
      const tipX = bx + s * L * 0.85; const tipY = by + up * L * 0.35;
      for (let t = 0; t <= 1; t += 0.04) {
        const x = bx + (tipX - bx) * t; const top = by - L * 0.05 + (tipY - by) * t;
        const bottom = by + L * 0.12 + (tipY - by) * t * 0.6 - Math.abs(Math.sin(t * Math.PI * 3)) * L * 0.1;
        for (let y = Math.round(top); y <= Math.round(Math.max(top, bottom)); y += 1) b.set(Math.round(x), y, 'belly', 'belly');
      }
      thick(b, Math.round(bx), Math.round(by - L * 0.05), Math.round(tipX), Math.round(tipY), 1, 'dark');
    }
    if (look.fisher) { // a fishing bat: long legs and big hooked feet (posing, it shows off its catch)
      for (const s of [-1, 1]) { thick(b, Math.round(bx + s * 1.5), Math.round(by + L * 0.12), Math.round(bx + s * L * 0.1), Math.round(by + L * 0.36), 1, 'dark'); for (const d of [-1, 0, 1]) b.set(Math.round(bx + s * L * 0.1 + d), Math.round(by + L * 0.38) + (d ? 1 : 0), '#d8c8b0', 'claw2'); }
      if (frame === 'pose') { const fy = Math.round(by + L * 0.46); ell(b, bx - 1, fy, L * 0.17, L * 0.07, 'catch', '#a8c4d4'); for (let k = 0; k < L * 0.26; k += 1) b.set(Math.round(bx - L * 0.15 + k), Math.round(fy - L * 0.04), '#e8f8fc', 'catch'); for (const s of [-1, 1]) thick(b, Math.round(bx + L * 0.14), fy, Math.round(bx + L * 0.24), Math.round(fy + s * L * 0.07), 1, 'dark'); b.set(Math.round(bx - L * 0.13), fy, INK, 'eye'); }
    }
    ell(b, bx, by, L * 0.14, L * 0.2, 'fur');
    if (look.bigEars) for (const s of [-1, 1]) { ell(b, bx + s * L * 0.15, by - L * 0.4, L * 0.105, L * 0.2, 'ear', look.bigEars); ell(b, bx + s * L * 0.15, by - L * 0.37, L * 0.045, L * 0.13, 'earIn', mix(look.bigEars, '#7a2a4a', 0.35)); } // (as long as its body)
    else for (const s of [-1, 1]) thick(b, Math.round(bx + s * L * 0.07), Math.round(by - L * 0.25), Math.round(bx + s * L * 0.12), Math.round(by - L * 0.42), 2, 'fur');
    if (look.mark === 'spots') for (const [dx, dy] of [[-0.07, 0.0], [0.07, 0.0], [0, 0.12]]) ell(b, bx + dx * L, by + dy * L, 1.3, 1.3, 'spot', '#ffffff'); // white patches on its shoulders and rump
    if (look.bigEars) ell(b, bx, by - L * 0.15, L * 0.1, L * 0.09, 'fur');
    const pose = frame === 'pose';
    b.set(Math.round(bx - 2), Math.round(by - L * 0.15), INK, 'eye'); b.set(Math.round(bx + 2), Math.round(by - L * 0.15), INK, 'eye');
    if (pose) { b.set(Math.round(bx - 2), Math.round(by - L * 0.16), '#ffffff', 'shine'); }
    return { feet: Math.round(by + L * 0.25), eye: [Math.round(bx), Math.round(by - L * 0.15)] };
  },

  /** Crabs: wide shell, claws up when posing. */
  crab(b, look, frame) {
    const L = look.len;
    const bx = L * 0.8; const by = L * 0.8; const feet = Math.round(by + L * 0.2);
    for (let k = 0; k < 3; k += 1) for (const s of [-1, 1]) thick(b, Math.round(bx + s * L * 0.15), Math.round(by), Math.round(bx + s * L * (0.32 + k * 0.05)), Math.round(feet - (k === 1 && frame === 'walk' ? 1 : 0)), 1, 'fur');
    ell(b, bx, by, L * 0.28, L * 0.15, 'fur');
    if (look.mark === 'shell') { // a hermit crab's borrowed snail shell on its back
      const sc = look.shellCol || '#e9d8b4'; const sx = bx + L * 0.12; const sy = by - L * 0.22;
      ell(b, sx, sy, L * 0.3, L * 0.26, 'shell', sc);
      for (let a = 0; a < 9; a += 0.5) b.set(Math.round(sx + Math.cos(a) * a * 0.55), Math.round(sy + Math.sin(a) * a * 0.55), '#8d6e63', 'shellLine');
    } else if (look.mark === 'bauble') bauble(b, look, bx + L * 0.14, by - L * 0.26, L * 0.29, frame); // a Christmas bauble for a shell
    const up = frame === 'pose' || frame === 'walk';
    for (const s of [-1, 1]) {
      const cx = bx + s * L * 0.35; const cy = by - (up ? L * 0.3 : L * 0.05);
      thick(b, Math.round(bx + s * L * 0.2), Math.round(by - 1), Math.round(cx), Math.round(cy), 1, 'fur');
      const big = look.bigClaw && s < 0 ? 1.45 : 1; // a hermit crab's one big claw (it shuts the door with it)
      ell(b, cx, cy, L * 0.09 * big, L * 0.08 * big, look.claw ? 'claw' : 'fur', look.claw || 'fur');
    }
    if (look.mark === 'bauble') { // eyes on stalks, poking out in front of the bauble
      const ex = Math.round(bx - L * 0.2); const ey = Math.round(by - L * 0.12);
      for (const d of frame === 'pose' ? [-2, 1] : [-1, 1]) { b.rect(ex + d, ey, 1, 3, 'fur', 'fur'); b.rect(ex + d - (d < 0 ? 0 : 0), ey - 2, 2, 2, INK, 'eye'); b.set(ex + d, ey - 2, '#ffffff', 'shine'); }
      return { feet, eye: [ex, ey - 2] };
    }
    for (const s of [-1, 1]) { b.set(Math.round(bx + s * 2), Math.round(by - L * 0.2), 'fur', 'fur'); b.set(Math.round(bx + s * 2), Math.round(by - L * 0.2) - 1, INK, 'eye'); }
    return { feet, eye: [Math.round(bx), Math.round(by - L * 0.2)] };
  },

  /** Snakes: a long wavy body along the ground; on 'pose' the head and neck rise up to look. */
  snake(b, look, frame) {
    const L = look.len;
    const bx = L * 0.3; const by = L * 0.85; const feet = Math.round(by + 2);
    const ph = frame === 'walk' ? Math.PI : 0;
    const w = look.girth ?? Math.max(3, Math.round(L * 0.09));
    const up = frame === 'pose' ? 1 : 0;
    let prev = null;
    for (let t = 0; t <= 1; t += 0.02) {
      const x = bx + t * L * 1.05;
      const y = by + Math.sin(t * Math.PI * 3 + ph) * L * 0.05 * (0.4 + t);
      const ww = Math.max(1, Math.round(w * (t > 0.8 ? (1 - t) * 5 : 1)));
      if (prev) thick(b, Math.round(prev[0]), Math.round(prev[1]), Math.round(x), Math.round(y), ww, 'fur');
      prev = [x, y];
      if (look.mark === 'stripes' && Math.round(t * 50) % 6 === 0) px(b, Math.round(x), Math.round(y - 1), 'accent');
      if (look.mark === 'spots' && Math.round(t * 50) % 5 === 0) px(b, Math.round(x), Math.round(y), 'dark');
      if (look.mark === 'diamonds' && t < 0.8 && Math.round(t * 50) % 4 === 0) { // a diamondback's dark diamonds with pale edges
        const X = Math.round(x); const Y = Math.round(y);
        for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) px(b, X + dx, Y + dy, 'dark');
        px(b, X, Y, 'belly');
      }
      if (look.rattle && t > 0.8 && Math.round(t * 50) % 2 === 0) px(b, Math.round(x), Math.round(y), 'dark'); // black and white rings by the rattle
    }
    if (look.mark === 'kings') b.each((x, y) => { // a mountain kingsnake's rings, all the way round: red, black, white, black
      const k = Math.floor((x - bx) + 44) % 11; if (b.tag(x, y) !== 'fur' || x < bx + 1) return;
      if (k < 2) b.set(x, y, 'dark', 'dark'); else if (k < 5) b.set(x, y, '#fff4dc', 'ring'); else if (k < 7) b.set(x, y, 'dark', 'dark');
    });
    if (look.rattle) { // the rattle: a few beads of old skin at the very tip, buzzing when it poses
      const ex = bx + L * 1.05; const ey = by + Math.sin(Math.PI * 3 + ph) * L * 0.05 * 1.4 - (frame === 'pose' ? 3 : 0);
      for (let k = 0; k < 4; k += 1) { b.rect(Math.round(ex + k * 1.5), Math.round(ey) - 1, 1, 2, k % 2 ? 'belly' : 'accent', k % 2 ? 'belly' : 'accent'); }
    }
    // the neck and head: down along the ground, or raised to look at the camera
    const hx = bx - L * 0.06; const hy = by - up * L * 0.28;
    thick(b, Math.round(bx), Math.round(by), Math.round(hx + 1), Math.round(hy + 1), w, 'fur');
    ell(b, hx, hy, L * 0.07, L * 0.05, look.headTag || 'fur');
    if (look.mark === 'kings' && up) b.each((x, y) => { const k = by - 3 - y; if (b.tag(x, y) !== 'fur' || k < 0 || x > bx + w / 2) return; const q = k % 11; if (q > 3 && q < 6) b.set(x, y, 'dark', 'dark'); else if (q > 5 && q < 9) b.set(x, y, '#fff4dc', 'ring'); else if (q > 8) b.set(x, y, 'dark', 'dark'); });
    if (look.mark === 'kings') { ell(b, hx + L * 0.03, hy + (up ? L * 0.05 : 0), L * 0.03, L * 0.045, 'belly'); b.rect(Math.round(hx - L * 0.07), Math.round(hy + 1), 2, 2, 'belly', 'belly'); }
    b.hd = { x: hx, y: hy, r: L * 0.07, ry: L * 0.05, pose: Boolean(up) };
    if (up) { b.set(Math.round(hx - 2), Math.round(hy - 1), INK, 'eye'); b.set(Math.round(hx + 1), Math.round(hy - 1), INK, 'eye'); b.set(Math.round(hx - L * 0.09), Math.round(hy + 1), '#e03131', 'tongue'); b.set(Math.round(hx - L * 0.09) - 1, Math.round(hy + 2), '#e03131', 'tongue'); }
    else b.set(Math.round(hx - 2), Math.round(hy - 1), INK, 'eye');
    return { feet, eye: [Math.round(hx), Math.round(hy - 1)] };
  },

  /**
   * A crocodile: long and low, a slim snout with teeth, a row of scutes down its back to a saw-edged
   * tail. It lies on its belly, walks high on its legs, and on 'pose' opens its mouth at the camera.
   */
  croc(b, look, frame) {
    const k = look.len / 66; const R = ramp(look.fur, 3, 2); const Y = ramp(look.belly, 2, 1);
    const up = frame === 'walk' ? 3 * k : 0; const open = frame === 'pose' ? 1 : 0;
    const X0 = Math.round(12 * k); const N = Math.round(104 * k); const feet = Math.round(70 * k); const g = feet - up;
    const at = (P, u) => { let i = 1; while (i < P.length - 1 && u > P[i][0]) i += 1; const [a, c] = [P[i - 1], P[i]]; const t = clamp((u - a[0]) / (c[0] - a[0]), 0, 1); return a[1] + (c[1] - a[1]) * t * t * (3 - 2 * t); };
    // heights over the ground along its length, from the snout's tip (0) to the tail's tip (1)
    const TOP = [[0, 6], [0.02, 7.5], [0.05, 6.5], [0.14, 7.5], [0.18, 10.5], [0.22, 10], [0.27, 10.5], [0.4, 14.5], [0.52, 13], [0.62, 9.5], [0.8, 6.5], [0.94, 4.5], [1, 2.5]];
    const BOT = [[0, 3.5], [0.2, 2.5], [0.3, 1.5], [0.38, 0.5], [0.55, 0.5], [0.66, 1], [0.9, 1], [1, 1.5]];
    const leg = (u, dir, far) => { // a short leg, its elbow out, and a clawed foot
      const x = Math.round(X0 + u * N + (far ? 5 * k : 0)); const y0 = g - 5 * k; const st = frame === 'walk' ? dir * (far ? -3 : 3) * k : 0;
      line(x, y0, x + 2 * k, g - 2 * k, (i, j) => b.rect(i - 2, j, Math.round(5 * k), 1, far ? R[1] : R[2], 'croc'));
      line(x + 2 * k, g - 2 * k, x + st, feet, (i, j) => b.rect(i - 1, j, Math.round(3 * k) + 1, 1, far ? R[1] : R[2], 'croc'));
      for (let q = 0; q < 3; q += 1) b.rect(Math.round(x + st - 4 * k + q * 2), feet, 1, 1, far ? R[2] : Y[2], 'croc');
      if (!far) b.rect(Math.round(x + st - 3 * k), feet - 1, Math.round(5 * k), 1, R[3], 'croc');
    };
    leg(0.31, 1, true); leg(0.58, -1, true);
    const jaw = 0.17; // the mouth: this far along
    for (let i = 0; i <= N; i += 1) {
      const u = i / N; const x = X0 + i;
      let t = at(TOP, u) * k; const bo = at(BOT, u) * k;
      const lift = open && u < jaw + 0.06 ? Math.round((1 - u / (jaw + 0.06)) * 10 * k + 1) : 0; // the upper jaw swings up
      const lip = 5 * k;
      for (let h = Math.round(bo); h <= Math.round(t); h += 1) {
        const f = (h - bo) / Math.max(1, t - bo); const y = Math.round(g - h - (h >= lip && u < jaw + 0.06 ? lift : 0));
        const band = u > 0.62 ? Math.floor(i / (4 * k)) % 2 === 0 : (Math.floor((i + h * 2) / (5 * k)) % 3 === 0 && f > 0.45);
        const col = f < 0.24 ? Y[f < 0.1 ? 1 : 2] : f > 0.86 ? R[4] : f > 0.6 ? (band ? R[2] : R[3]) : f > 0.42 ? (band ? R[1] : R[3]) : R[2];
        b.set(x, y, col, 'croc');
      }
      if (lift) for (let h = 0; h < lift; h += 1) if (u > 0.03) b.set(x, Math.round(g - lip - h), u > jaw - 0.02 ? '#b8485a' : h < lift * 0.5 ? '#f08a96' : '#8a2c46', 'mouth');
      // scutes: a double row of low plates along the back, a saw of tall ones along the tail
      if (u > 0.29 && u < 0.97) { const per = Math.round((u > 0.6 ? 5 : 4) * k); const q = i % per; const tall = u > 0.6 ? 3 : 2; if (q < tall) for (let h = 1; h <= tall - q; h += 1) b.set(x, Math.round(g - t) - h, h === tall - q ? R[3] : R[1], 'croc'); }
      // teeth along the lip: they show even when its mouth is shut
      if (u > 0.02 && u < jaw - 0.01 && i % 3 === 0) { b.set(x, Math.round(g - lip) - 1 + (open ? 0 : 1), '#ffffff', 'tooth'); if (lift > 2) { b.set(x + 1, Math.round(g - lip - lift) + 1, '#ffffff', 'tooth'); b.set(x + 1, Math.round(g - lip - lift) + 2, '#ffffff', 'tooth'); } else if (!open) b.set(x + 1, Math.round(g - lip) + 1, R[0], 'croc'); }
    }
    leg(0.3, -1, false); leg(0.56, 1, false);
    // the eye on its bump, with a gold ring; and its nostril
    const ex = Math.round(X0 + 0.185 * N); const ey = Math.round(g - 10 * k - (open ? 2 : 0));
    b.rect(ex - 2, ey - 1, 5, 1, R[4], 'croc'); b.rect(ex - 2, ey, 4, 2, '#f6d84a', 'eye'); b.rect(ex - 1, ey, 1, 2, INK, 'eye'); b.set(ex, ey, '#ffffff', 'shine');
    if (open) { b.rect(ex + 6, ey - 2, 4, 1, R[4], 'croc'); b.rect(ex + 6, ey - 1, 3, 2, '#f6d84a', 'eye'); b.rect(ex + 7, ey - 1, 1, 2, INK, 'eye'); }
    b.set(X0 + 2, Math.round(g - 7 * k - (open ? 10 * k : 0)), R[0], 'nose');
    return { feet, eye: [ex, ey] };
  },

  /** A manatee come up to breathe: a big soft back, a whiskery muzzle, a flipper and a round paddle tail. */
  manatee(b, look, frame) {
    const k = look.len / 60; const F = look.fur; const R = [mix(F, '#3a3658', 0.75), mix(F, '#4e4e70', 0.5), mix(F, '#6a7088', 0.35), mix(F, '#b4beb8', 0.35), mix(F, '#dcdcc8', 0.55)]; const pose = frame === 'pose'; const dip = frame === 'walk' ? 2 : 0;
    const feet = Math.round(44 * k); const X0 = Math.round(10 * k); const N = Math.round(74 * k); const g = feet + dip;
    const o = (cx, cy, rx, ry, base = 0, rim = false) => b.fill(Math.floor(cx - rx - 1), Math.floor(cy - ry - 1), Math.ceil(rx * 2 + 3), Math.ceil(ry * 2 + 3), (x, y) => {
      if (y > feet || !inEll(x, y, cx, cy, rx, ry)) return null;
      const l = -((x - cx) / rx) * 0.4 - ((y - cy) / ry) * 0.85 + base + (((x + y * 2) & 3) / 3 - 0.5) * 0.16;
      if (rim && x > cx + rx * 0.35 && !inEll(x, y, cx, cy, rx - 1.2, ry - 1.2)) return R[0]; // (a crease between the head and the body)
      return R[l > 0.72 ? 4 : l > 0.1 ? 3 : l > -0.62 ? 2 : 1];
    }, 'croc');
    // the tail, one round paddle, lifted out of the water behind it
    for (let i = 0; i < 10; i += 1) o(X0 + N * 0.8 + i * 1.1 * k, g - 4 * k - i * 0.6 * k, (5 - i * 0.12) * k, (5 - i * 0.2) * k, -0.2);
    o(X0 + N * 0.97, g - 12 * k, 8 * k, 6 * k);
    for (let i = 0; i < 4; i += 1) b.rect(Math.round(X0 + N * 0.95 + i * 3 * k), Math.round(g - (13 - (i % 2)) * k), 1, Math.round(5 * k), R[1], 'croc');
    o(X0 + N * 0.5, g - 5 * k, 27 * k, 15 * k); // the body, and folds in its thick skin
    for (const [u, h] of [[0.36, 9], [0.6, 7], [0.72, 5]]) for (let q = 0; q < h * k; q += 1) b.set(Math.round(X0 + N * u + Math.sin(q / 4) * 1.5), Math.round(g - 13 * k + q), R[1], 'croc');
    for (const [u, v] of [[0.44, 16], [0.5, 18], [0.55, 16]]) b.rect(Math.round(X0 + N * u), Math.round(g - v * k), 3, 1, '#9cc07e', 'croc'); // a little green algae grows on its back
    const hx = X0 + 12 * k; const hy = g - (pose ? 11 : 7) * k;
    o(hx + 5 * k, hy + 3 * k, 10 * k, 9 * k); o(hx, hy, 9.5 * k, 8 * k, 0.15, true);
    if (pose) { // looking at the camera
      o(hx, hy + 4 * k, 7.5 * k, 5 * k, 0.45);
      const mx = Math.round(hx); const my = Math.round(hy + 2 * k);
      b.rect(mx - 3, my - 1, 2, 2, R[0], 'nose'); b.rect(mx + 2, my - 1, 2, 2, R[0], 'nose'); b.rect(mx - 3, my + 5, 7, 1, R[0], 'nose'); b.set(mx - 4, my + 4, R[0], 'nose'); b.set(mx + 4, my + 4, R[0], 'nose'); b.rect(mx, my + 2, 1, 3, R[1], 'nose');
      for (const d of [-6, 6]) { b.set(mx + d, my + 2, '#f4ead8', 'nose'); b.set(mx + d - Math.sign(d), my + 4, '#f4ead8', 'nose'); }
      for (const d of [-6, 5]) { b.rect(mx + d, my - 5, 2, 2, INK, 'eye'); b.set(mx + d, my - 5, '#ffffff', 'shine'); }
      return { feet, eye: [mx - 5, my - 4] };
    }
    o(hx - 7 * k, hy + 2.5 * k, 5.5 * k, 5 * k, 0.25); // the square whiskery muzzle
    const mx = Math.round(hx - 11 * k); const my = Math.round(hy);
    b.rect(mx + 1, my, 2, 1, R[0], 'nose'); b.rect(mx, my + 5, 6, 1, R[0], 'nose'); b.set(mx + 6, my + 4, R[0], 'nose');
    for (const [a, c] of [[1, 2], [3, 3], [1, 4], [5, 2]]) b.set(mx + a, my + c, '#f4ead8', 'nose');
    b.rect(Math.round(hx - 2 * k), Math.round(hy - 2 * k), 2, 2, INK, 'eye'); b.set(Math.round(hx - 2 * k), Math.round(hy - 2 * k), '#ffffff', 'shine');
    o(hx + 13 * k, g - 1 * k, 4 * k, 7 * k, -0.25); // a flipper
    return { feet, eye: [Math.round(hx - 2 * k), Math.round(hy - 2 * k)] };
  },

  /** A rooster: red comb and wattles, a golden cape of neck feathers, a big arching green-black tail. */
  rooster(b, look, frame) {
    const k = look.len / 24; const F = ramp(look.fur, 3, 2); const G = ramp(look.cape, 3, 2); const T = ramp(look.dark, 2, 3);
    const fly = frame === 'fly'; const pose = frame === 'pose'; const walk = frame === 'walk';
    const bx = 24 * k; const by = 25 * k; const feet = Math.round(39 * k);
    const o = (cx, cy, rx, ry, P, tag, turn = 0) => b.fill(Math.floor(cx - rx - 1), Math.floor(cy - ry - 1), Math.ceil(rx * 2 + 3), Math.ceil(ry * 2 + 3), (x, y) => {
      if (!inEll(x, y, cx, cy, rx, ry)) return null;
      const l = -((x - cx) / rx) * 0.55 - ((y - cy) / ry) * 0.7 + (((x + y * 2 + turn) % 5) === 0 ? -0.35 : 0);
      return P[l > 0.55 ? 4 : l > 0 ? 3 : l > -0.55 ? 2 : 1];
    }, tag);
    // tail: sickle feathers, the longest arching over and down
    for (const [len, a, c] of [[13, -0.35, 2], [15, -0.75, 3], [15, -1.1, 4], [12, -1.45, 3]]) for (let t = 0; t <= 1; t += 0.02) {
      const x = bx + 6 * k + Math.cos(a + t * 1.25) * len * k * t; const y = by - 3 * k + Math.sin(a + t * 1.25) * len * k * t;
      b.rect(Math.round(x) - 1, Math.round(y), t > 0.85 ? 1 : 3, 2, T[Math.min(5, c - (t > 0.6 ? 1 : 0))], 'tail');
    }
    if (fly) for (let q = 0; q < 5; q += 1) line(bx, by, bx + (q * 3 - 1) * k, by - (15 - q * 1.6) * k, (x, y) => b.rect(x - 1, y, 3, 1, q % 2 ? F[2] : F[3], 'fur2'));
    // legs, yellow with a spur
    const step = walk ? 4 * k : 0;
    if (!fly) for (const [dx, s] of [[-2, -1], [3, 1]]) { const x = Math.round(bx + dx * k); line(x, by + 6 * k, x + s * step, feet, (i, j) => b.rect(i, j, 2, 1, '#e8a83a', 'leg')); b.rect(Math.round(x + s * step) - 3, feet, 5, 1, '#c8842a', 'leg'); }
    o(bx, by, 9 * k, 7 * k, F, 'fur2'); o(bx + 1 * k, by + 3 * k, 6 * k, 4 * k, T, 'dark2');
    if (!fly) { o(bx + 2.5 * k, by - 0.5 * k, 5.5 * k, 3.6 * k, F, 'wing', 2); b.rect(Math.round(bx - 1), Math.round(by + 2 * k), Math.round(7 * k), 1, T[4], 'wing'); }
    // the cape of neck feathers, then the head
    const hx = bx - (pose ? 7 : 8) * k; const hy = by - 13 * k;
    for (let t = 0; t <= 1; t += 0.04) o(hx + 1 + (bx - 5 * k - hx) * t, hy + 1 + (by - 2 * k - hy) * t, (2.6 + t * 3) * k, 3 * k, G, 'cape', Math.round(t * 9));
    o(hx, hy, 3.4 * k, 3.2 * k, G, 'cape');
    const red = ['#8e1c2c', '#c8283a', '#f04848', '#ff8a7a'];
    for (const [dx, h] of [[-2, 3], [0, 5], [2, 4], [4, 2]]) for (let q = 0; q < h; q += 1) b.rect(Math.round(hx + dx - 1), Math.round(hy - 3 * k - q), 2, 1, q === h - 1 ? red[3] : q ? red[2] : red[1], 'comb');
    if (pose) {
      b.rect(Math.round(hx) - 3, Math.round(hy) - 1, 6, 3, red[2], 'comb'); b.rect(Math.round(hx) - 1, Math.round(hy), 2, 2, '#fcc419', 'bill'); b.rect(Math.round(hx) - 2, Math.round(hy) + 2, 1, 3, red[1], 'comb'); b.rect(Math.round(hx) + 1, Math.round(hy) + 2, 1, 3, red[1], 'comb');
      for (const d of [-3, 2]) { b.set(Math.round(hx) + d, Math.round(hy) - 1, INK, 'eye'); }
      b.set(Math.round(hx) - 3, Math.round(hy) - 2, '#ffffff', 'shine'); b.set(Math.round(hx) + 2, Math.round(hy) - 2, '#ffffff', 'shine');
    } else {
      b.rect(Math.round(hx) - 3, Math.round(hy) - 1, 4, 3, red[2], 'comb'); b.rect(Math.round(hx) - 6, Math.round(hy), 3, 1, '#fcc419', 'bill'); b.rect(Math.round(hx) - 5, Math.round(hy) + 1, 2, 1, '#d8921e', 'bill'); b.rect(Math.round(hx) - 3, Math.round(hy) + 2, 2, 3, red[1], 'comb');
      b.set(Math.round(hx) - 1, Math.round(hy) - 1, INK, 'eye');
    }
    return { feet, eye: [Math.round(hx), Math.round(hy) - 1] };
  },

  /** A horseshoe crab: a round domed shell, a smaller back shell and a long spike tail. */
  horseshoe(b, look, frame) {
    const L = look.len;
    const bx = L * 0.6; const by = L * 0.8; const feet = Math.round(by + 2);
    const tail = frame === 'pose' ? -0.18 : frame === 'walk' ? 0.04 : 0;
    thick(b, Math.round(bx + L * 0.42), Math.round(by), Math.round(bx + L * 0.95), Math.round(by - L * (0.05 + tail)), 1, 'dark');
    ell(b, bx + L * 0.3, by - L * 0.04, L * 0.15, L * 0.1, 'fur');
    for (let k = 0; k < 4; k += 1) px(b, Math.round(bx + L * 0.24 + k * 2), Math.round(by + L * 0.04), 'dark');
    ell(b, bx, by - L * 0.06, L * 0.32, L * 0.16, 'fur');
    for (let x = Math.round(bx - L * 0.3); x <= Math.round(bx + L * 0.3); x += 1) b.set(x, Math.round(by + L * 0.08), 'belly', 'belly');
    thick(b, Math.round(bx - L * 0.25), Math.round(by - L * 0.08), Math.round(bx + L * 0.2), Math.round(by - L * 0.16), 1, 'belly');
    const ey = Math.round(by - L * 0.1);
    b.set(Math.round(bx - L * 0.12), ey, INK, 'eye');
    if (frame === 'pose') b.set(Math.round(bx + L * 0.02), ey, INK, 'eye');
    return { feet, eye: [Math.round(bx - L * 0.12), ey] };
  },

  /** A squid: a long mantle with fins at the back, big eyes, arms trailing in front. */
  squid(b, look, frame) {
    const L = look.len;
    const bx = L * 0.75; const by = L * 0.6;
    const pose = frame === 'pose';
    const flap = frame === 'walk' ? 1 : 0;
    for (const s of [-1, 1]) ell(b, bx + L * 0.28, by + s * L * (0.1 + flap * 0.02), L * 0.14, L * 0.06, 'belly');
    ell(b, bx + L * 0.08, by, L * 0.3, L * 0.1, 'fur');
    if (look.mark === 'spots') for (let k = 0; k < 5; k += 1) px(b, Math.round(bx - L * 0.05 + k * L * 0.08), Math.round(by - L * 0.03 + (k % 2) * 2), 'accent');
    ell(b, bx - L * 0.25, by + L * 0.01, L * 0.08, L * 0.08, 'fur');
    for (let k = 0; k < 5; k += 1) {
      const a = (k - 2) * (pose ? 0.28 : 0.12);
      thick(b, Math.round(bx - L * 0.3), Math.round(by + L * 0.02), Math.round(bx - L * 0.3 - Math.cos(a) * L * 0.3), Math.round(by + L * 0.02 + Math.sin(a) * L * 0.3), 1, k % 2 ? 'fur' : 'dark');
    }
    const ex = pose ? [bx - L * 0.29, bx - L * 0.2] : [bx - L * 0.26];
    for (const x of ex) { ell(b, x, by - L * 0.02, 1.6, 1.6, 'belly'); b.set(Math.round(x), Math.round(by - L * 0.02), INK, 'eye'); }
    return { feet: Math.round(by + L * 0.15), eye: [Math.round(ex[0]), Math.round(by - L * 0.02)] };
  },

  /** Snails and slugs. */
  snail(b, look, frame) {
    const L = look.len;
    const bx = L * 0.7; const by = L * 0.9; const feet = Math.round(by + 1);
    thick(b, Math.round(bx - L * 0.45), feet - 1, Math.round(bx + L * 0.3), feet - 1, 2, 'belly');
    if (look.shell === false) { // a sea slug: a soft body with frilly gills on the back
      ell(b, bx - L * 0.05, by - L * 0.06, L * 0.4, L * 0.1, 'fur');
      for (let k = 0; k < 5; k += 1) { const gx = bx - L * 0.25 + k * L * 0.12; thick(b, Math.round(gx), Math.round(by - L * 0.12), Math.round(gx + (k % 2 ? 1 : -1)), Math.round(by - L * 0.3 - (k % 2) * 2), 2, k % 2 ? 'accent' : 'fur'); }
      if (look.mark === 'spots') for (let k = 0; k < 4; k += 1) px(b, Math.round(bx - L * 0.3 + k * L * 0.15), Math.round(by - L * 0.05), 'accent');
    } else {
      ell(b, bx, by - L * 0.2, L * 0.26, L * 0.24, 'fur');
      if (look.fat) for (let a = 1; a < 13; a += 0.12) px(b, Math.round(bx + Math.cos(a) * a * L * 0.0165), Math.round(by - L * 0.2 + Math.sin(a) * a * L * 0.0155), 'dark');
      else for (let a = 0; a < 9; a += 0.5) px(b, Math.round(bx + Math.cos(a) * a * 0.55), Math.round(by - L * 0.2 + Math.sin(a) * a * 0.55), 'dark');
    }
    if (look.fat) { // a snail close up: a plump foot, a round head and two eyes on stalks
      const p = frame === 'pose' ? 1 : 0; const hx = bx - L * 0.42; const hy = feet - L * (0.13 + p * 0.1);
      for (let x = Math.round(bx - L * 0.46); x <= bx + L * 0.42; x += 1) { const h = Math.max(1, Math.round(L * 0.1 * Math.min(1, (bx + L * 0.44 - x) / (L * 0.2)))); for (let y = 0; y < h; y += 1) if (b.tag(x, feet - y) !== 'dark') b.set(x, feet - y, y === 0 ? 'accent' : 'belly', y === 0 ? 'accent' : 'belly'); }
      thick(b, Math.round(hx + L * 0.08), feet - 3, Math.round(hx), Math.round(hy), 4, 'belly'); ell(b, hx, hy, L * 0.1, L * 0.085, 'belly');
      for (const [dx, h] of [[-0.05, 0.26], [0.05, 0.22]]) { const ex = Math.round(hx + dx * L - (dx < 0 ? 1 : 0)); const ey = Math.round(hy - L * h); thick(b, Math.round(hx + dx * L * 0.7), Math.round(hy - 2), ex, ey, 1, 'belly'); b.rect(ex, ey, 2, 2, INK, 'eye'); b.set(ex, ey, '#ffffff', 'shine'); }
      b.rect(Math.round(hx - L * 0.07), Math.round(hy + L * 0.03), 2, 1, INK, 'smile');
      return { feet, eye: [Math.round(hx), Math.round(hy)] };
    }
    const out = frame === 'pose' ? L * 0.3 : L * 0.2;
    thick(b, Math.round(bx - L * 0.42), feet - 2, Math.round(bx - L * 0.45), Math.round(feet - 2 - out), 1, 'belly');
    b.set(Math.round(bx - L * 0.45), Math.round(feet - 3 - out), INK, 'eye');
    return { feet, eye: [Math.round(bx - L * 0.45), Math.round(feet - 3 - out)] };
  },
  /** Fish: an oval body, a forked tail, a back fin. shape 'shark' is long with a tall fin; 'tall' is deep (angelfish, tangs). */
  fish(b, look, frame) {
    const L = look.len;
    const shark = look.shape === 'shark';
    const ry = L * (look.depth ?? (shark ? 0.13 : 0.22));
    const bx = L * 0.75; const by = L * 0.75;
    const sw = frame === 'walk' ? 1 : frame === 'fly' ? -1 : 0;
    // tail
    const tx = bx + L * 0.36; const tw = L * (shark ? 0.22 : 0.18); const th = Math.max(3, ry * (shark ? 1.5 : 1.1));
    for (let k = 0; k <= tw; k += 1) {
      const f = k / tw; const up = th * (0.25 + f * 0.75) * (shark ? 1.2 : 1); const dn = th * (0.25 + f * 0.75) * (shark ? 0.7 : 1);
      const off = Math.round(sw * f * 2);
      for (let y = Math.round(by - up) + off; y <= Math.round(by + dn) + off; y += 1) if (!(f > 0.65 && Math.abs(y - by - off) < th * (f - 0.65) * 1.6)) { const c = look.tailTop && y < by + off ? 'accent' : look.tailTag || 'fur'; b.set(Math.round(tx + k), y, c, c); }
    }
    ell(b, bx, by, L * (shark ? 0.42 : 0.4), ry, 'fur');
    if (shark || look.belly) ell(b, bx - L * 0.05, by + ry * 0.45, L * 0.32, ry * 0.45, 'belly');
    // back fin (and a belly fin)
    if (look.sail) { // a sailfish's tall sail, with dark rays
      const x0 = Math.round(bx - L * 0.28); const x1 = Math.round(bx + L * 0.2); const top = ry * 1.7;
      for (let x = x0; x <= x1; x += 1) { const f = (x - x0) / (x1 - x0); const hgt = Math.round(top * (f < 0.25 ? 0.6 + f * 1.6 : 1 - (f - 0.25) * 0.9)); for (let y = 1; y <= hgt; y += 1) b.set(x, Math.round(by - ry - y + 1), (x - x0) % 3 === 0 ? 'dark' : 'accent', (x - x0) % 3 === 0 ? 'dark' : 'accent'); }
    }
    if (look.bill) thick(b, Math.round(bx - L * 0.4), Math.round(by), Math.round(bx - L * 0.4 - look.bill * L), Math.round(by - 1), 1, 'dark');
    if (look.jaw) { const jl = look.jaw * L; for (let k = 0; k <= jl; k += 1) b.set(Math.round(bx - L * 0.38 - k), Math.round(by + ry * 0.45), k > jl - 3 ? '#f0503c' : 'dark', 'dark'); } // a halfbeak: only its lower jaw is long, with a red tip
    if (look.wings) { // a flying fish's long fins: swept out like wings when it leaps
      const out = frame === 'stand' || frame === 'pose' ? 0.25 : 1;
      for (let k = 0; k < L * 0.42; k += 1) { const x = Math.round(bx - L * 0.15 + k); const y = Math.round(by - k * 0.45 * out); b.set(x, y, 'accent', 'accent'); b.set(x, y + 1, 'accent', 'accent'); if (k % 3 === 0) b.set(x, y + 2, 'dark', 'dark'); }
    }
    const fh = look.fin === false || look.sail ? 0 : shark ? ry * 1.5 : ry * 0.6;
    for (let k = 0; k < fh; k += 1) b.rect(Math.round(bx - L * 0.05 + k * (shark ? 0.45 : 0.6)), Math.round(by - ry - k), Math.max(1, Math.round((fh - k) * (shark ? 0.6 : 1.4))), 1, look.finTag || 'dark', look.finTag || 'dark');
    if (look.finTip) for (let k = Math.round(fh * 0.6); k < fh; k += 1) b.set(Math.round(bx - L * 0.05 + k * (shark ? 0.45 : 0.6)), Math.round(by - ry - k), look.finTip, 'tip');
    thick(b, Math.round(bx - L * 0.12), Math.round(by + ry * 0.4), Math.round(bx - L * 0.02 + (frame === 'walk' ? 1 : 0)), Math.round(by + ry * 0.4 + Math.max(2, ry * 0.5)), 1, look.finTag || 'dark');
    if (look.mark === 'bands') for (const f of [-0.22, 0.05, 0.3]) { const x = Math.round(bx + f * L); for (let y = -ry; y <= ry; y += 1) if (b.get(x, Math.round(by + y))) { px(b, x, Math.round(by + y), 'accent'); px(b, x + 1, Math.round(by + y), 'accent'); px(b, x - 1, Math.round(by + y), 'dark'); px(b, x + 2, Math.round(by + y), 'dark'); } }
    if (look.mark === 'spots') for (let sx = Math.round(bx - L * 0.32); sx < bx + L * 0.4; sx += 3) for (let sy = Math.round(by - ry); sy < by + ry * 0.3; sy += 3) { const jx = sx + ((sy * 7) % 2); if (b.tag(jx, sy) === 'fur' && b.tag(jx, sy - 1) && b.tag(jx + 1, sy)) b.set(jx, sy, look.spotColor || '#e7f5ff', 'spot'); }
    if (look.mark === 'stripe') thick(b, Math.round(bx - L * 0.3), Math.round(by), Math.round(bx + L * 0.35), Math.round(by), 1, 'accent');
    if (look.mark === 'scales') for (let k = 0; k < 10; k += 1) px(b, Math.round(bx - L * 0.2 + (k % 5) * L * 0.1), Math.round(by - ry * 0.3 + Math.floor(k / 5) * ry * 0.6), 'dark');
    // head: a beak (parrotfish), a face color, the eye
    const hx = bx - L * 0.3; const hy = by - ry * 0.25;
    if (look.face) ell(b, hx + 1, hy + 1, L * 0.1, ry * 0.75, 'face', look.face);
    if (look.beak && !look.bill) b.rect(Math.round(bx - L * 0.43), Math.round(by), 2, 2, 'beak', 'beak');
    if (look.glow) b.rect(Math.round(hx) - 1, Math.round(hy) + 2, 3, 2, look.glow, 'glow');
    const pose = frame === 'pose';
    b.rect(Math.round(hx) - 1, Math.round(hy) - 1, 2, 2, look.eye || INK, 'eye');
    if (pose || L > 26) b.set(Math.round(hx) - 1, Math.round(hy) - 1, '#ffffff', 'shine');
    if (pose) b.rect(Math.round(bx - L * 0.42), Math.round(by + 1), 2, 1, INK, 'mouth');
    return { feet: Math.round(by + ry + 1), eye: [Math.round(hx), Math.round(hy)] };
  },

  /** Jellyfish and comb jellies: a see-through dome, trailing arms. 'fly' squeezes the dome (a pulse). */
  jelly(b, look, frame) {
    const L = look.len;
    const bx = L * 0.6; const top = L * 0.3;
    const squeeze = frame === 'fly' ? 0.8 : 1;
    const rx = L * 0.32 * squeeze; const ry = L * 0.24 / squeeze;
    const comb = look.comb;
    for (let y = 0; y <= (comb ? ry * 2 : ry); y += 1) {
      const yy = comb ? y - ry : y - ry;
      const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (yy * yy) / (ry * ry))));
      b.rect(Math.round(bx - half), Math.round(top + y), half * 2 + 1, 1, 'fur', 'fur');
    }
    const bottom = Math.round(top + (comb ? ry * 2 : ry));
    if (look.mark === 'rings') for (const s of [-1, 1]) for (const dx of [0.3, 0.6]) ell(b, bx + s * rx * dx - s, top + ry * 0.6, 1.4, 1.4, 'accent');
    if (comb) {
      const rain = ['#ff6b6b', '#ffd43b', '#69db7c', '#4dabf7', '#b197fc'];
      for (const s of [-0.6, -0.2, 0.2, 0.6]) for (let y = 1; y < ry * 2; y += 1) b.set(Math.round(bx + s * rx * Math.sqrt(Math.max(0, 1 - ((y - ry) / ry) ** 2))), Math.round(top + y), rain[(Math.floor(y / 2) + Math.round(s * 5) + 5 + (frame === 'walk' ? 1 : 0)) % rain.length], 'comb');
      for (const s of [-1, 1]) for (let y = 0; y < L * 0.5; y += 1) b.set(Math.round(bx + s * rx * 0.5 + Math.sin(y / 3 + s) * 1.5), bottom + 1 + y, 'belly', 'belly');
    } else {
      const wav = frame === 'walk' ? 1 : frame === 'fly' ? -1 : 0;
      for (let k = 0; k < 5; k += 1) {
        const ax = bx - rx * 0.8 + (k * rx * 1.6) / 4;
        for (let y = 0; y < L * (k % 2 ? 0.55 : 0.4); y += 1) b.set(Math.round(ax + Math.sin(y / 3 + k + wav) * 1.2), bottom + 1 + y, k % 2 ? 'belly' : 'dark', k % 2 ? 'belly' : 'dark');
      }
    }
    const pose = frame === 'pose';
    if (pose && look.eye !== false) for (const s of [-1, 1]) { b.set(Math.round(bx + s * rx * 0.3), Math.round(top + ry * 0.55), INK, 'eye'); b.set(Math.round(bx + s * rx * 0.3), Math.round(top + ry * 0.55) - 1, '#ffffff', 'shine'); }
    return { feet: Math.round(bottom + L * 0.3), eye: [Math.round(bx), Math.round(top + ry * 0.5)] };
  },

  /** Octopuses: a round head, big eyes, eight curling arms (spread wide when it poses). */
  octopus(b, look, frame) {
    const L = look.len;
    const bx = L * 0.75; const by = L * 0.55; const feet = Math.round(by + L * 0.42);
    const pose = frame === 'pose';
    for (let k = 0; k < 8; k += 1) {
      const a = Math.PI * (0.1 + (k / 7) * 0.8);
      const reach = L * (pose ? 0.55 : 0.42);
      let x = bx + Math.cos(a) * L * 0.12; let y = by + L * 0.12;
      const curl = (k % 2 ? 1 : -1) * (frame === 'walk' ? 1.4 : 1);
      for (let t = 0; t < 1; t += 0.06) {
        const dir = a + Math.sin(t * 3 + k) * 0.3 * curl;
        x += Math.cos(dir) * reach * 0.06 * (pose ? 1.4 : 1); y += Math.max(0.2, Math.sin(dir)) * reach * 0.06 * (pose ? 0.6 : 1);
        const w = t < 0.6 ? 2 : 1;
        b.rect(Math.round(x), Math.round(Math.min(y, feet)), w, w, k < 4 ? 'fur' : 'dark', k < 4 ? 'fur' : 'dark');
        if (t > 0.2 && Math.round(t * 16) % 3 === 0) b.set(Math.round(x), Math.round(Math.min(y, feet)) + 1, 'belly', 'belly');
      }
    }
    ell(b, bx + L * 0.05, by - L * 0.08, L * 0.2, L * 0.22, 'fur');
    ell(b, bx - L * 0.02, by + L * 0.1, L * 0.16, L * 0.08, 'fur');
    if (look.mark === 'spots') for (let k = 0; k < 6; k += 1) px(b, Math.round(bx - L * 0.06 + (k % 3) * 3), Math.round(by - L * 0.18 + Math.floor(k / 3) * 4), 'belly');
    const ex = pose ? [bx - L * 0.08, bx + L * 0.06] : [bx - L * 0.1];
    for (const x of ex) { ell(b, x, by + L * 0.04, 2, 2, 'belly'); b.rect(Math.round(x) - 1, Math.round(by + L * 0.04), 2, 1, INK, 'eye'); if (pose) b.set(Math.round(x), Math.round(by + L * 0.04) - 1, '#ffffff', 'shine'); }
    return { feet, eye: [Math.round(ex[0]), Math.round(by + L * 0.04)] };
  },

  /** Rays: a diamond seen a little from above, wings flapping, a long thin tail. */
  ray(b, look, frame) {
    const L = look.len;
    const bx = L * 0.6; const by = L * 0.6;
    const flap = frame === 'fly' ? -1 : frame === 'walk' ? 1 : 0;
    const head = [bx - L * 0.32, by]; const tailB = [bx + L * 0.22, by];
    const up = [bx + L * 0.02, by - L * 0.34 + flap * L * 0.08]; const dn = [bx + L * 0.02, by + L * 0.26 + flap * L * 0.06];
    const inTri = (x, y, a, b2, c) => { const s1 = (b2[0] - a[0]) * (y - a[1]) - (b2[1] - a[1]) * (x - a[0]); const s2 = (c[0] - b2[0]) * (y - b2[1]) - (c[1] - b2[1]) * (x - b2[0]); const s3 = (a[0] - c[0]) * (y - c[1]) - (a[1] - c[1]) * (x - c[0]); return (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0); };
    for (let y = Math.floor(by - L * 0.5); y <= by + L * 0.4; y += 1) for (let x = Math.floor(bx - L * 0.4); x <= bx + L * 0.3; x += 1) {
      if (inTri(x, y, head, up, tailB)) b.set(x, y, 'fur', 'fur');
      else if (inTri(x, y, head, dn, tailB)) b.set(x, y, 'belly', 'belly');
    }
    thick(b, Math.round(tailB[0]), Math.round(by), Math.round(bx + L * 0.75), Math.round(by + (frame === 'walk' ? 2 : 1)), 1, 'dark');
    // the two horn-like fins by the mouth (mantas), and the eye
    for (const dy of [-2, 2]) thick(b, Math.round(head[0]), Math.round(by + dy), Math.round(head[0] - 3), Math.round(by + dy * 1.5), 1, 'fur');
    if (look.mark === 'spots') for (let k = 0; k < 10; k += 1) { const sx = Math.round(bx - L * 0.12 + ((k * 7) % 10) * L * 0.025); const sy = Math.round(by - L * 0.18 + ((k * 3) % 5) * 2); if (b.tag(sx, sy) === 'fur') px(b, sx, sy, 'accent'); }
    const ex = Math.round(head[0] + 4); const ey = Math.round(by - 2);
    b.set(ex, ey, INK, 'eye');
    if (frame === 'pose') { b.set(ex, ey - 1, '#ffffff', 'shine'); b.rect(Math.round(head[0]) - 1, Math.round(by), 3, 1, INK, 'mouth'); }
    return { feet: Math.round(dn[1] + 2), eye: [ex, ey] };
  },

  /** Turtles and tortoises: a domed shell with plates, a head on a neck. look.flippers for sea turtles (they swim). */
  turtle(b, look, frame) {
    const L = look.len;
    const sea = look.flippers;
    const bx = L * 0.75; const by = L * 0.8; const feet = Math.round(by + L * (sea ? 0.12 : 0.18));
    const domeH = L * (sea ? 0.2 : look.dome ?? 0.32);
    const sw = frame === 'walk' ? 2 : 0;
    if (sea) {
      const up = frame === 'fly' ? -1 : frame === 'walk' ? 0.5 : 0.2;
      thick(b, Math.round(bx - L * 0.2), Math.round(by - 1), Math.round(bx - L * 0.12 + 1), Math.round(by + up * L * 0.35 + L * 0.12), 3, 'fur');
      thick(b, Math.round(bx + L * 0.28), Math.round(by), Math.round(bx + L * 0.4), Math.round(by + L * 0.1), 2, 'fur');
    } else {
      for (const [i, lx] of [bx - L * 0.22, bx + L * 0.2].entries()) { b.rect(Math.round(lx + (i ? sw : -sw)) - 2, Math.round(by), Math.max(3, Math.round(L * 0.08)), feet - Math.round(by) + 1, 'fur', 'fur'); b.rect(Math.round(lx + (i ? sw : -sw)) - 2, feet, Math.max(3, Math.round(L * 0.08)), 1, 'dark', 'dark'); }
    }
    // shell
    for (let x = -L * 0.36; x <= L * 0.36; x += 1) {
      const h = Math.round(domeH * Math.sqrt(Math.max(0, 1 - (x / (L * 0.36)) ** 2)));
      for (let y = 0; y <= h; y += 1) b.set(Math.round(bx + x), Math.round(by - y), 'shell', 'shell');
    }
    b.rect(Math.round(bx - L * 0.38), Math.round(by), Math.round(L * 0.76), 2, 'belly', 'belly');
    for (let k = -2; k <= 2; k += 1) { const x = Math.round(bx + k * L * 0.13); for (let y = 2; y < domeH * 0.85; y += 1) if (b.get(x, Math.round(by - y))) px(b, x, Math.round(by - y), 'dark'); }
    thick(b, Math.round(bx - L * 0.3), Math.round(by - domeH * 0.45), Math.round(bx + L * 0.3), Math.round(by - domeH * 0.45), 1, 'dark');
    // neck and head (out in front)
    const r = L * (look.headR ?? 0.1);
    const reach = look.neck ?? 0.18;
    const pose = frame === 'pose';
    const hx = bx - L * (0.36 + reach) + (pose ? L * 0.04 : 0); const hy = by - domeH * (sea ? 0.2 : 0.35) - (pose ? r : 0);
    thick(b, Math.round(bx - L * 0.3), Math.round(by - domeH * 0.15), Math.round(hx + r * 0.5), Math.round(hy + r * 0.3), Math.max(2, Math.round(r * 1.2)), 'fur');
    ell(b, hx, hy, r * 1.15, r * 0.9, 'fur');
    if (pose) { for (const s of [-1, 1]) { b.set(Math.round(hx + s * r * 0.5), Math.round(hy - 1), INK, 'eye'); b.set(Math.round(hx + s * r * 0.5), Math.round(hy - 2), '#ffffff', 'shine'); } b.rect(Math.round(hx) - 1, Math.round(hy + r * 0.5), 3, 1, 'dark', 'dark'); }
    else { b.set(Math.round(hx - r * 0.4), Math.round(hy - 1), INK, 'eye'); b.rect(Math.round(hx - r * 1.1), Math.round(hy + r * 0.3), Math.round(r * 0.8), 1, 'dark', 'dark'); }
    return { feet, eye: [Math.round(hx), Math.round(hy - 1)] };
  },

  /** A wild turkey: a big dark bronze body on long legs, a bare blue and red head on a thin neck; it fans its tail for the camera. */
  turkey(b, look, frame) {
    const L = look.len; const bx = L * 0.85; const by = L * 0.85; const feet = Math.round(by + L * 0.46); const pose = frame === 'pose'; const walk = frame === 'walk'; const fly = frame === 'fly';
    if (pose) { // the fan: feathers in rings of bronze, black and cream
      for (let a = Math.PI * 0.98; a <= Math.PI * 2.02; a += 0.02) for (let q = L * 0.12; q < L * 0.56; q += 0.7) {
        const f = q / (L * 0.56); const rib = Math.floor(((a - Math.PI) / Math.PI) * 11 + 11) % 2;
        const t = f > 0.93 ? 'cream' : f > 0.8 ? 'black' : f > 0.72 ? 'copper' : rib ? 'fur' : 'wing';
        b.set(Math.round(bx + L * 0.1 + Math.cos(a) * q), Math.round(by - L * 0.02 + Math.sin(a) * q), { cream: '#f0d8a8', black: '#2b1d1a', copper: '#c8743a', wing: mix(look.fur, '#1b1430', 0.35) }[t] || 'fur', t);
      }
    } else { for (let k = 0; k < L * 0.4; k += 1) { const w = 2 + Math.round(k * 0.12); const x = bx + L * 0.24 + k; const y = by + L * 0.02 + k * 0.55; for (let j = -w; j <= w; j += 1) b.set(Math.round(x), Math.round(y + j), k > L * 0.36 ? '#f0d8a8' : k > L * 0.31 ? '#2b1d1a' : 'fur', k > L * 0.31 ? 'copper' : 'fur'); } }
    const sw = walk ? L * 0.13 : 0;
    for (const [dx, s] of [[-0.02, -1], [0.1, 1]]) { const fx = Math.round(bx + dx * L + s * sw); thick(b, Math.round(bx + dx * L), Math.round(by + L * 0.2), fx, feet, 1, 'leg'); b.rect(fx - 3, feet, 5, 1, '#d8788a', 'leg'); b.set(fx + 2, feet - 1, '#d8788a', 'leg'); }
    b.each((x, y) => { if (b.tag(x, y) === 'leg') b.set(x, y, '#d8788a', 'leg'); });
    ell(b, bx, by, L * 0.31, L * 0.25, 'fur'); ell(b, bx - L * 0.14, by + L * 0.02, L * 0.2, L * 0.22, 'fur');
    // scales of bronze and green shining on the breast, the barred wing
    for (let j = -3; j < 5; j += 1) for (let i = -4; i < 3; i += 1) { const x = Math.round(bx - L * 0.16 + i * 3 + (j & 1)); const y = Math.round(by + j * 3 - 2); if (b.tag(x, y) === 'fur' && inEll(x, y, bx - L * 0.1, by, L * 0.24, L * 0.2)) px(b, x, y, (i + j) % 3 ? 'accent' : 'belly'); }
    if (fly) for (let t = 0; t < 5; t += 1) thick(b, Math.round(bx), Math.round(by - 2), Math.round(bx + L * (0.05 + t * 0.12)), Math.round(by - L * (0.6 - t * 0.07)), 3, t % 2 ? 'dark' : 'fur');
    else for (let j = 0; j < L * 0.24; j += 1) for (let i = 0; i < L * 0.36 - j * 0.6; i += 1) b.set(Math.round(bx - L * 0.02 + i + j * 0.4), Math.round(by - L * 0.09 + j), (i + (j >> 1)) % 4 < 2 ? mix(look.fur, '#1b1430', 0.4) : mix(look.fur, '#f0d8a8', 0.45), 'wingbars');
    // the neck and the bare head: blue, with red wattles and a snood hanging over the bill
    const hx = bx - L * (pose ? 0.16 : 0.42); const hy = by - L * (pose ? 0.37 : 0.46); const r = L * (pose ? 0.11 : 0.085);
    for (let k = 0; k <= 12; k += 1) { const q = k / 12; ell(b, bx - L * 0.24 + (hx - bx + L * 0.24) * q, by - L * 0.12 + (hy - by + L * 0.12) * q, L * 0.075 * (1 - q * 0.4), L * 0.06, q > 0.45 ? 'red' : 'fur', q > 0.45 ? '#d8404a' : 'fur'); }
    ell(b, hx, hy, r * 1.15, r, 'blue', '#7ab4e0');
    if (pose) { b.rect(Math.round(hx) - 1, Math.round(hy + 1), 2, 2, 'beak', 'beak'); b.rect(Math.round(hx) + 1, Math.round(hy), 1, 5, '#d8404a', 'red'); for (const s of [-1, 1]) { b.set(Math.round(hx + s * 2), Math.round(hy - 1), INK, 'eye'); } } else { b.rect(Math.round(hx - r - 3), Math.round(hy), 3, 2, 'beak', 'beak'); b.rect(Math.round(hx - r - 1), Math.round(hy - 1), 1, 4, '#d8404a', 'red'); b.set(Math.round(hx - 1), Math.round(hy - 1), INK, 'eye'); }
    thick(b, Math.round(bx - L * 0.3), Math.round(by + L * 0.06), Math.round(bx - L * 0.32), Math.round(by + L * 0.24), 1, 'dark'); // his beard
    return { feet, eye: [Math.round(hx), Math.round(hy - 1)] };
  },

  /** Penguins: upright, a white front, flippers, a waddle. They turn their white tummy to you when they pose. */
  penguin(b, look, frame) {
    const L = look.len;
    const bx = L * 0.7; const by = L * 0.85; const feet = Math.round(by + L * 0.42);
    const pose = frame === 'pose';
    const tilt = frame === 'walk' ? 1 : 0;
    b.rect(Math.round(bx - L * 0.12) - tilt, feet - 1, Math.round(L * 0.1), 2, look.feet || '#495057', 'feet');
    b.rect(Math.round(bx + L * 0.04) + tilt, feet - 1, Math.round(L * 0.1), 2, look.feet || '#495057', 'feet');
    ell(b, bx + tilt * 0.5, by, L * 0.22, L * 0.4, 'fur');
    if (pose) ell(b, bx, by + L * 0.06, L * 0.15, L * 0.32, 'belly');
    else ell(b, bx - L * 0.07, by + L * 0.06, L * 0.12, L * 0.32, 'belly');
    for (const s of pose ? [-1, 1] : [1]) thick(b, Math.round(bx + s * L * 0.18), Math.round(by - L * 0.15), Math.round(bx + s * L * (0.28 + tilt * 0.04)), Math.round(by + L * 0.15), 2, 'fur');
    const hx = bx - (pose ? 0 : L * 0.04); const hy = by - L * 0.42;
    ell(b, hx, hy, L * 0.15, L * 0.14, 'fur');
    if (look.accent) { if (pose) for (const s of [-1, 1]) ell(b, hx + s * L * 0.13, hy + L * 0.06, L * 0.04, L * 0.08, 'accent'); else ell(b, hx + L * 0.05, hy + L * 0.06, L * 0.05, L * 0.09, 'accent'); }
    if (look.face) for (const s of pose ? [-1, 1] : [1]) thick(b, Math.round(hx + s * L * 0.02 - (pose ? 0 : L * 0.08)), Math.round(hy - L * 0.05), Math.round(hx + s * L * 0.1), Math.round(hy + L * 0.1), 1, 'belly');
    if (pose) { b.rect(Math.round(hx) - 1, Math.round(hy + L * 0.04), 2, 2, 'beak', 'beak'); for (const s of [-1, 1]) { b.set(Math.round(hx + s * L * 0.06), Math.round(hy - 1), INK, 'eye'); b.set(Math.round(hx + s * L * 0.06), Math.round(hy - 2), '#ffffff', 'shine'); } }
    else { b.rect(Math.round(hx - L * 0.15) - 2, Math.round(hy + 1), 3, 2, 'beak', 'beak'); b.set(Math.round(hx - L * 0.06), Math.round(hy - 1), INK, 'eye'); }
    return { feet, eye: [Math.round(hx), Math.round(hy - 1)] };
  },
};

// ---------- four legs ----------
// The four-legged plan (deer, foxes, bears, bison, cats...) is modelled in the round. The body is a
// barrel with the chest and shoulders in front and the rump and haunch behind (and a hump where
// there is one), melted into each other and into the neck, so the neck grows out of the shoulders.
// Each leg is jointed for its kind: a deer's knee, hock and hoof, a fox's wrist, hock and paw, a
// bear's thick pillar and flat foot, a pig's trotter. The far pair is darker and set behind the
// near pair, so there are four legs to count. Light comes from the upper left (see LIGHT).
// The picture keeps every size and anchor the games know: the head, ears, horns and tail are drawn
// where they always were, the body fills the same oval, and the feet stand on the same row.

/** The kind of feet: hooves (deer, goats, bison), trotters (pigs, a tapir, a sheep), a bear's flat paws, or paws. */
const footOf = (look) => (look.hooves ? 'hoof' : (look.legW ?? 0) >= 0.13 ? 'bear' : look.extra === 'tusks' || (look.bulk ?? 0.42) >= 0.55 || ((look.snout ?? 0) >= 1.6 && look.tail === 'none') ? 'trotter' : 'paw');
const smax = (a, c, k) => { const h = Math.max(k - Math.abs(a - c), 0) / k; return Math.max(a, c) + h * h * k * 0.25; };

/**
 * One leg's joints, from inside the body down to the ground: [x, y, width]. c is the leg's column,
 * yt where it starts inside the body, yb the body's underside, w the leg's width.
 */
function legRig(kind, front, c, yt, yb, feet, w) {
  const H = Math.max(3, feet - yb); const g = (f) => feet - f * H; // so far up the leg (a share of what shows under the body)
  if (kind === 'hoof') {
    return front
      ? [[c + 0.45 * w, yt, 1.9 * w], [c + 0.25 * w, yb + 0.08 * H, 1.5 * w], [c, g(0.47), w], [c, g(0.41), 1.15 * w], [c, g(0.34), 0.8 * w], [c, g(0.15), 0.75 * w], [c - 0.1 * w, g(0.1), 0.95 * w], [c - 0.3 * w, feet - 2, 0.8 * w]]
      : [[c - 0.45 * w, yt, 2.8 * w], [c - 0.2 * w, yb + 0.06 * H, 2.3 * w], [c + 0.5 * w, g(0.52), 1.25 * w], [c + 0.75 * w, g(0.45), 1.1 * w], [c + 0.55 * w, g(0.37), 0.8 * w], [c + 0.4 * w, g(0.15), 0.75 * w], [c + 0.25 * w, g(0.1), 0.95 * w], [c + 0.05 * w, feet - 2, 0.8 * w]];
  }
  if (kind === 'trotter') {
    return front
      ? [[c + 0.35 * w, yt, 1.8 * w], [c + 0.15 * w, yb + 0.1 * H, 1.35 * w], [c, g(0.45), 1.0 * w], [c - 0.1 * w, feet - 1, 0.9 * w]]
      : [[c - 0.4 * w, yt, 2.4 * w], [c - 0.15 * w, yb + 0.1 * H, 1.8 * w], [c + 0.35 * w, g(0.45), 1.0 * w], [c + 0.1 * w, feet - 1, 0.9 * w]];
  }
  if (kind === 'bear') {
    return front
      ? [[c + 0.2 * w, yt, 1.3 * w], [c + 0.1 * w, yb + 0.25 * H, 1.15 * w], [c, g(0.25), 1.0 * w], [c - 0.05 * w, feet - 2, 1.0 * w]]
      : [[c - 0.3 * w, yt, 1.6 * w], [c - 0.1 * w, yb + 0.15 * H, 1.3 * w], [c + 0.12 * w, g(0.32), 1.0 * w], [c + 0.1 * w, feet - 2, 0.95 * w]];
  }
  return front // paws
    ? [[c + 0.45 * w, yt, 2.0 * w], [c + 0.25 * w, yb + 0.1 * H, 1.5 * w], [c, g(0.32), 1.0 * w], [c, g(0.2), 1.0 * w], [c - 0.25 * w, feet - 2, 0.9 * w]]
    : [[c - 0.45 * w, yt, 3.0 * w], [c - 0.15 * w, yb + 0.1 * H, 2.3 * w], [c + 0.6 * w, g(0.42), 1.1 * w], [c + 0.45 * w, g(0.32), 0.9 * w], [c + 0.15 * w, feet - 2, 0.9 * w]];
}

/** Paints a leg, row by row (column by column where it runs flat), lit as a round limb; darker toward the ground. */
function limb(b, pts, tag, bias, yb, feet, low = null) {
  const cells = [];
  for (let i = 1; i < pts.length; i += 1) {
    const [x0, y0, w0] = pts[i - 1]; const [x1, y1, w1] = pts[i];
    const steep = Math.abs(x1 - x0) < 2 || Math.abs(y1 - y0) * 1.4 >= Math.abs(x1 - x0); // painted in rows unless it runs flat
    const n = Math.max(1, Math.ceil(steep ? Math.abs(y1 - y0) : Math.abs(x1 - x0))); // a step of at most a pixel, so no row is skipped
    for (let k = 0; k <= n; k += 1) {
      const t = k / n; const cx = x0 + (x1 - x0) * t; const cy = y0 + (y1 - y0) * t; const w = Math.max(1, Math.round(w0 + (w1 - w0) * t));
      const down = clamp((cy - yb) / Math.max(1, feet - yb), 0, 1);
      for (let j = 0; j < w; j += 1) {
        const u = w === 1 ? -0.2 : (((j + 0.5) / w) * 2 - 1) * (w < 3 ? 0.75 : 0.9); // across the leg: -1 at its left (or top) edge
        const nz = Math.sqrt(Math.max(0, 1 - u * u * 0.8));
        const x = steep ? Math.round(cx - w / 2) + j : Math.round(cx); const y = steep ? Math.round(cy) : Math.round(cy - w / 2) + j;
        const t2 = low && cy >= low ? 'belly' : tag;
        litPx(b, x, y, t2, (steep ? lightOf(u, 0.15, nz) : lightOf(0.15, u, nz)) + bias - 0.18 * down);
        cells.push([x, y]);
      }
    }
  }
  return cells;
}

/** A hoof: two rows, a little longer at the toe (in front, to the left). */
function hoofAt(b, x, feet, w, bias, small = false) {
  const hw = Math.max(2, Math.round(w * (small ? 0.9 : 1.05))); const x0 = Math.round(x - hw / 2);
  if (small) { for (let j = 0; j < hw; j += 1) litPx(b, x0 + j, feet, 'hoof', (j === 0 ? 0.6 : 0.2) + bias); return; }
  for (let j = 0; j < hw; j += 1) litPx(b, x0 + j, feet - 1, 'hoof', (j === 0 ? 0.75 : 0.4) + bias);
  for (let j = hw >= 3 ? -1 : 0; j < hw; j += 1) litPx(b, x0 + j, feet, 'hoof', (j <= 0 ? 0.35 : 0.05) + bias);
}

/** A paw (or a bear's flat foot): two rows reaching forward from the leg, the toes rounded. */
function pawAt(b, x, feet, w, tag, bias, long = 1) {
  const pw = Math.max(3, Math.round(w * 1.45 * long) + 1); const x0 = Math.round(x - pw * 0.62);
  for (let j = 1; j < pw; j += 1) litPx(b, x0 + j, feet - 1, tag, (j === 1 ? 0.75 : 0.5) + bias);
  for (let j = 0; j < pw; j += 1) litPx(b, x0 + j, feet, tag, (j === 0 ? 0.3 : -0.05) + bias);
}

/**
 * The pale underside: a band along the bottom of the body from x0 to x1, following its curve, widest in
 * the middle and tapering to a point at each end, with one blended row (coat mixed with belly, the
 * 'step') along its top edge so it never ends in a straight line. Colors: see underColors().
 */
function underside(b, body, x0, x1, deep) {
  const xc = (x0 + x1) / 2; const half = Math.max(1, (x1 - x0) / 2);
  const bottom = new Map(); for (const i of body) { const [x, y] = cellXY(b, i); if (!(bottom.get(x) >= y)) bottom.set(x, y); }
  for (let x = Math.floor(x0); x <= Math.ceil(x1); x += 1) {
    const d = (x + 0.5 - xc) / half; const bot = bottom.get(x);
    if (Math.abs(d) >= 1 || bot === undefined) continue;
    const n = Math.round(deep * (1 - d * d));
    for (let k = 0; k <= n; k += 1) {
      const y = bot - k; const i = b.i(x, y);
      if (!body.has(i) || b.tag(x, y) !== 'fur') continue;
      if (k === n) { b.set(x, y, 'step', 'step'); continue; } // the blended top edge keeps the coat's own light
      b.set(x, y, 'under', 'under'); b.lit[i] = k === 0 ? 0.05 : 0.42 + 0.3 * b.lit[i]; // pale, lit from the ground; shaded along the very bottom
    }
  }
}

/** The underside's colors: the belly color, or on a big dark coat a pale belly blended halfway in (a lighter underside, not a patch). */
function underColors(look) {
  const belly = look.belly || look.fur; const lum = (h) => { const n = parseInt(h.slice(1, 7), 16); return ((n >> 16) + ((n >> 8) & 255) + (n & 255)) / 3; };
  const under = look.plan !== 'small' && lum(look.fur) < 90 && lum(belly) - lum(look.fur) > 50 ? mix(belly, look.fur, 0.5) : belly; // a small animal's pale front is who it is (a marten's yellow bib)
  return { under, step: mix(look.fur, under, 0.5) };
}

/**
 * The body: one long round form, its back and belly lines drawn as profiles (the withers and the croup,
 * a slight saddle between them, the brisket deep in front, a lean animal's belly tucked up toward the
 * flank), with a hump where it has one, and the neck melted in. Its surface is a barrel with the
 * shoulder and the haunch swelling out of it, lit by its slope: the back lit along its length, the
 * belly in shade, the shoulder and haunch round. Returns the cells.
 */
function quadBody(b, look, S) {
  const { L, bx, by, bodyH, N0, N1, r0, r1 } = S;
  const lean = (look.bulk ?? 0.42) >= 0.55 ? 0 : 1;
  const xL = bx - L * 0.48; const xR = bx + L * 0.48; const ry = bodyH * 0.5;
  const bump = (t, c, wd) => Math.exp(-(((t - c) / wd) ** 2));
  const smooth = (e0, e1, t) => { const q = clamp((t - e0) / (e1 - e0), 0, 1); return q * q * (3 - 2 * q); };
  // the profile at t (0 the chest, 1 the rump): its top and bottom rows
  const prof = (t) => {
    const u = 2 * t - 1; const half = ry * (1 - Math.abs(u) ** 2.25) ** (1 / 2.25);
    const top = by - half - ry * (0.08 * bump(t, 0.24, 0.12) + 0.04 * bump(t, 0.78, 0.1) - 0.05 * bump(t, 0.52, 0.16));
    const bot = by + half * (1 - lean * 0.3 * smooth(0.5, 0.86, t)) + ry * 0.07 * bump(t, 0.2, 0.14);
    return [top, bot];
  };
  const hump = look.extra === 'hump' ? { x: bx - L * 0.2, y: by - bodyH * 0.45, rx: L * 0.2, ry: bodyH * 0.25 } : null;
  const dx = N1[0] - N0[0]; const dy = N1[1] - N0[1]; const len2 = dx * dx + dy * dy || 1;
  // each part: [field (inside > 0), height of its surface]
  const parts = (px, py) => {
    const out = [];
    const t = (px - xL) / (xR - xL);
    if (t > -0.05 && t < 1.05) {
      const [top, bot] = prof(clamp(t, 0, 1)); const mid = (top + bot) / 2; const half = Math.max(0.5, (bot - top) / 2);
      const v = (py - mid) / half; const u = 2 * t - 1; const f = 1 - v * v - Math.abs(u) ** 8;
      out.push([f, half * Math.sqrt(Math.max(0, 1 - v * v)) * Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 6))]);
    }
    if (hump) { const u = (px - hump.x) / hump.rx; const v = (py - hump.y) / hump.ry; const f = 1 - u * u - v * v; out.push([f, ry * 0.6 * Math.sqrt(Math.max(0, f))]); }
    const tn = clamp(((px - N0[0]) * dx + (py - N0[1]) * dy) / len2, 0, 1); const qx = px - (N0[0] + dx * tn); const qy = py - (N0[1] + dy * tn);
    const rad = r0 + (r1 - r0) * tn; const fn = 1 - (qx * qx + qy * qy) / (rad * rad);
    out.push([fn, rad * Math.sqrt(Math.max(0, fn))]);
    return out;
  };
  const inside = (px, py) => { const ps = parts(px, py); let F = ps[0][0]; for (let i = 1; i < ps.length; i += 1) F = smax(F, ps[i][0], 0.35); return F > 0; };
  // the shoulder and the haunch (and the thigh under it) swell out of the barrel
  const sk = lean ? 1 : 0.55; const sw = lean ? 1 : 1.35; // a heavy animal's are broad and low
  const swell = [
    [bx - L * 0.29, by - bodyH * 0.08, L * 0.1 * sw, bodyH * 0.34 * sw, 0.22 * sk], // the shoulder
    [bx + L * 0.3, by - bodyH * 0.12, L * 0.12 * sw, bodyH * 0.32 * sw, 0.24 * sk], // the haunch
    [bx + L * 0.25, by + bodyH * 0.28, L * 0.08 * sw, bodyH * 0.24 * sw, 0.14 * sk], // the thigh
  ];
  const height = (px, py) => {
    let soft = 0; for (const [, h] of parts(px, py)) soft += Math.exp(h * 1.2);
    let z = Math.log(soft) / 1.2; // a soft max, so the neck melts into the shoulders
    for (const [sx, sy, wx, wy, a] of swell) z += a * ry * Math.exp(-(((px - sx) / wx) ** 2) - (((py - sy) / wy) ** 2));
    return z;
  };
  const cells = new Set();
  const x0 = Math.floor(Math.min(xL, N0[0] - r0, N1[0] - r1)) - 2; const x1 = Math.ceil(Math.max(xR, N0[0] + r0, N1[0] + r1)) + 2;
  const y0 = Math.floor(Math.min(by - ry * 1.3, N0[1] - r0, N1[1] - r1, hump ? hump.y - hump.ry : Infinity)) - 2; const y1 = Math.ceil(by + ry * 1.3) + 2;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const px = x + 0.5; const py = y + 0.5;
      if (!inside(px, py)) continue;
      const e = 0.5; const gx = (height(px + e, py) - height(px - e, py)) / (2 * e); const gy = (height(px, py + e) - height(px, py - e)) / (2 * e);
      litPx(b, x, y, 'fur', lightOf(-gx, -gy, 1)); cells.add(b.i(x, y));
    }
  }
  return cells;
}

/**
 * Head lighting: rounded off from its own outline (lit along the top and the front of the face, in
 * shade under the jaw), with a gentle fall of light across the skull from the upper left.
 */
function headLight(b, cells, look, hx, hy, r, neck = null) {
  partLight(b, cells, Math.max(2, r * 0.5), 0.02, neck);
  for (const i of cells) {
    const [x, y] = cellXY(b, i); const u = (x + 0.5 - hx) / r; const v = (y + 0.5 - hy) / r;
    if (u * u + v * v < 1.3) b.lit[i] += clamp(-(u * 0.55 + v * 0.65), -0.8, 0.8) * 0.22;
  }
}

/** Spots, each kind its own way, only on the coat (not the pale belly): a giraffe's patches, a jaguar's rosettes, a lynx's dots. */
function quadSpots(b, look, S, body) {
  const { L } = S; const tag = look.spotTag || 'belly';
  const onCoat = (x, y) => body.has(b.i(x, y)) && b.tag(x, y) === 'fur';
  const big = !look.hooves && L >= 40 && tag === 'dark';
  const sp = Math.max(4, Math.round(L * (look.hooves ? 0.12 : big ? 0.16 : 0.11)));
  let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
  for (const i of body) { const [x, y] = cellXY(b, i); minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  const seeds = []; // a grid shaken about, every other row shifted half a step
  for (let gy = minY, row = 0; gy <= maxY + sp; gy += sp, row += 1) for (let gx = minX - sp; gx <= maxX + sp; gx += sp) seeds.push([gx + (row % 2) * sp * 0.5 + (hash(gx, gy, 5) - 0.5) * sp * 0.7, gy + (hash(gx, gy, 6) - 0.5) * sp * 0.6]);
  if (look.hooves) { // a giraffe: patches, each its own size, round-cornered, the coat showing between
    for (const [sx, sy] of seeds) {
      const pw = 2 + Math.floor(hash(sx, sy, 7) * 2.6); const ph = 2 + Math.floor(hash(sx, sy, 8) * 1.8); const x0 = Math.round(sx - pw / 2); const y0 = Math.round(sy - ph / 2);
      for (let j = 0; j < ph; j += 1) for (let i = 0; i < pw; i += 1) {
        if (pw >= 3 && ph >= 3 && (i === 0 || i === pw - 1) && (j === 0 || j === ph - 1)) continue; // the corners cut
        if (onCoat(x0 + i, y0 + j)) b.set(x0 + i, y0 + j, tag, tag);
      }
    }
    return;
  }
  for (const [sx, sy] of seeds) {
    const x = Math.round(sx); const y = Math.round(sy);
    if (!onCoat(x, y) || !onCoat(x, y - 1) || !onCoat(x, y + 1)) continue;
    if (big) { // a rosette: a broken ring around a darker middle
      const ring = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]]; const gap = Math.floor(hash(x, y, 8) * 8);
      ring.forEach(([ddx, ddy], k) => { if (((k - gap + 8) % 8) > 1 && onCoat(x + ddx, y + ddy)) b.set(x + ddx, y + ddy, tag, tag); });
      setLit(b, x, y, b.lit[b.i(x, y)] - 0.35);
    } else { b.set(x, y, tag, tag); if (hash(x, y, 9) < 0.45 && onCoat(x + 1, y)) b.set(x + 1, y, tag, tag); }
  }
}

/** Stripes: a tiger's, from the back down the sides; an okapi's (hooved), across the haunch (and its legs, in fourLegs). */
function quadStripes(b, look, S, body) {
  const { L, bx, by, bodyH } = S;
  const onBody = (x, y) => body.has(b.i(x, y)) && (b.tag(x, y) === 'fur' || b.tag(x, y) === 'belly');
  if (look.hooves) {
    for (let y = Math.round(by - bodyH * 0.25); y <= by + bodyH; y += 1) {
      if (Math.floor((y - Math.round(by - bodyH * 0.25)) / 2) % 2) continue;
      const x0 = Math.round(bx + L * (0.1 + hash(y, 3, 11) * 0.06));
      for (let x = x0; x <= bx + L * 0.5; x += 1) if (onBody(x, y)) { b.set(x, y, 'dark', 'dark'); setLit(b, x, y, Math.min(0.3, b.lit[b.i(x, y)])); }
    }
    return;
  }
  const n = 7;
  for (let k = 0; k < n; k += 1) {
    const x0 = Math.round(bx - L * 0.24 + k * L * 0.085 + (k % 2 ? 0 : 1));
    let top = null; for (let y = Math.round(by - bodyH); y < by + bodyH; y += 1) if (onBody(x0, y)) { top = y; break; }
    if (top === null) continue;
    let bot = top; while (onBody(x0, bot + 1)) bot += 1;
    const len = Math.round((bot - top) * (k % 2 ? 0.62 : 0.86));
    for (let j = 0; j <= len; j += 1) {
      const x = x0 + Math.round(j * 0.3) - Math.round((j / Math.max(1, len)) ** 2 * 1.5); const y = top + j;
      if (onBody(x, y)) b.set(x, y, 'dark', 'dark');
      if (j < len * 0.55 && onBody(x + 1, y)) b.set(x + 1, y, 'dark', 'dark');
    }
  }
}

function fourLegs(b, look, frame) {
  const L = look.len; const legs = (look.legs ?? 0.5) * L;
  const bodyH = L * (look.bulk ?? 0.42);
  const by = L * 0.3 + bodyH * 0.5 + L * 0.35; // body middle
  const bx = L * 0.75;
  const feet = Math.round(by + bodyH * 0.35 + legs);
  const r = L * (look.headR ?? 0.2);
  b.lit = new Float32Array(b.W * b.H).fill(NaN);
  if (frame === 'peek') { // head and shoulders over a log
    const sh = painted(b, () => ell(b, bx - L * 0.3, by + bodyH * 0.2, L * 0.28, bodyH * 0.45, 'fur'));
    partLight(b, sh, 3);
    let eye;
    const hc = painted(b, () => { eye = (look.extra === 'wings' ? dragonHead : head)(b, look, bx - L * 0.45, by - bodyH * 0.25, r, 'pose'); });
    headLight(b, hc, look, bx - L * 0.45, by - bodyH * 0.25, r, sh);
    return { feet: Math.round(by + bodyH * 0.55), eye };
  }
  const neck = look.neck ?? 0.35;
  const hx = bx - L * 0.5 - r * 0.2 + (look.headIn ?? 0) * L; const hy = by - bodyH * 0.35 - neck * L * 0.6;
  const neckW = Math.max(2, Math.round(r * 1.2));
  const N0 = [bx - L * 0.36, by - bodyH * 0.1]; const N1 = [hx + r * 0.3, hy + r * 0.3];
  const S = { L, bx, by, bodyH, N0, N1, r0: neckW * 0.78, r1: neckW * 0.5 };
  // legs: the far pair first (darker, behind the body), the near pair last (in front)
  const kind = footOf(look);
  const w = Math.max(2, Math.round(L * (look.legW ?? 0.08)));
  const yb = by + bodyH * 0.44; // the underside, where the legs come out
  const yt = by + bodyH * 0.08; // where a leg starts, inside the body
  const fly = look.flies && (frame === 'fly' || frame === 'walk');
  const walk = frame === 'walk' && !fly;
  const stride = L * 0.12; const pivot = by - bodyH * 0.1;
  const fx = bx - L * 0.31; const hx2 = bx + L * 0.28; const set = w <= 2 ? 2 : Math.round(w * 0.6); // the far legs sit a little behind the near ones
  const LEGS = [
    { front: true, far: true, c: fx + set, ph: 1 },
    { front: false, far: true, c: hx2 - set, ph: -1 },
    { front: true, far: false, c: fx, ph: -1 },
    { front: false, far: false, c: hx2, ph: 1 },
  ];
  const leg = (q) => {
    const bias = q.far ? -0.42 : 0.04;
    let pts = legRig(kind, q.front, q.c, q.far ? yt : by + bodyH * (q.front ? 0.24 : 0.12), yb, feet, w);
    if (!q.far) pts = [[pts[0][0] + (q.front ? 0.25 : -0.25) * w, pts[0][1] - Math.max(1, w * 0.6), pts[0][2] * 0.6], ...pts]; // a near leg's top rounds into the body
    let foot = [pts[pts.length - 1][0], feet];
    if (fly) { // up in the air: the front legs folded under the chest, the hind legs kicked out behind
      const ext = frame === 'fly' ? 1 : 0.75; const H = feet - yb; const c = q.c;
      // the tucked front hoof ends where it always did (the picture's bottom row)
      const low = Math.round(Math.round(by + bodyH * 0.2) + legs * 0.75) + 1;
      pts = q.front
        ? [[c + 0.35 * w, yt, 1.7 * w], [c + 0.15 * w, yb + 0.05 * H, 1.35 * w], [c - L * 0.1 * ext - 0.4 * w, yb + 0.3 * H, w], [c - L * 0.02 * ext, low - 2, 0.8 * w]]
        : [[c - 0.4 * w, yt, 2.5 * w], [c, yb + 0.02 * H, 2.0 * w], [c + L * 0.15 * ext, yb + 0.2 * H, 1.1 * w], [c + L * 0.3 * ext, yb + (0.62 - ext * 0.12) * legs - (yb - yt) * 0.5, 0.8 * w]];
      foot = pts[pts.length - 1];
      limb(b, pts, 'fur', bias, yb, feet);
      if (q.front) hoofAt(b, foot[0], low, w, bias);
      else { const hy0 = Math.round(foot[1]); for (let k = -1; k <= 0; k += 1) for (let j = 0; j < 2; j += 1) litPx(b, Math.round(foot[0]) + 1 + j, hy0 + k, 'hoof', 0.3 + bias); }
      return;
    }
    if (walk) { // a stride: one diagonal pair reaches forward, the other pushes back; the body stays put
      const s = q.ph * stride * -1;
      pts = pts.map(([x, y, ww]) => [x - s * clamp((y - pivot) / (feet - pivot), 0, 1), y, ww]);
      foot = [foot[0] - s, feet];
    }
    const cells = limb(b, pts, 'fur', bias, yb, feet, look.paler ? feet - legs * 0.35 : null);
    if (look.mark === 'stripes' && look.hooves) for (const [x, y] of cells) if (y > yb - 1 && y < feet - (feet - yb) * 0.45 && Math.floor((y - yb) / 2) % 2 === 0) b.set(x, y, 'dark', 'dark'); // an okapi's striped legs
    if (kind === 'hoof') hoofAt(b, foot[0], feet, w, bias);
    else if (kind === 'trotter') hoofAt(b, foot[0], feet, w, bias, true);
    else pawAt(b, foot[0], feet, w, look.paler ? 'belly' : 'fur', bias, kind === 'bear' ? (q.front ? 1.05 : 1.25) : 1);
    if (look.shag && q.front && !q.far) { // a bison's woolly chaps
      const wool = painted(b, () => ell(b, q.c + w * 0.2 - (walk ? q.ph * stride * 0.2 : 0), by + bodyH * 0.5, L * 0.065, bodyH * 0.32, 'shag'));
      partLight(b, wool, 2, 0.05);
    }
  };
  const others = new Set(); const keep = (cells) => { for (const i of cells) others.add(i); return cells; }; // parts drawn as they always were
  for (const q of LEGS.filter((l) => l.far)) leg(q);
  // the body and the neck
  const body = quadBody(b, look, S);
  if (look.belly) underside(b, body, fx + w * 1.1, hx2 - w * 1.5, Math.max(2, bodyH * ((look.bulk ?? 0.42) >= 0.55 ? 0.26 : 0.32))); // from behind the elbow to the flank
  if (look.shag) { // a bison's thick wool over the hump and shoulders, in locks
    const sx = bx - L * 0.22; const sy = by - bodyH * 0.12; const srx = L * 0.28; const sry = bodyH * 0.6;
    const wool = new Set();
    b.fill(Math.floor(sx - srx - 1), Math.floor(sy - sry - 1), Math.ceil(srx * 2 + 3), Math.ceil(sry * 2 + 3), (x, y) => (inEll(x, y, sx, sy, srx, sry) ? 'shag' : null), 'shag');
    b.each((x, y) => { if (b.tag(x, y) === 'shag' && b.get(x, y)) wool.add(b.i(x, y)); });
    keep(wool);
    for (const i of wool) {
      const [x, y] = cellXY(b, i); const u = (x + 0.5 - sx) / srx; const v = (y + 0.5 - sy) / sry;
      const lock = hash(x, y >> 1, 21) < 0.3 ? 0.22 : hash(x, (y + 1) >> 1, 22) < 0.2 ? -0.2 : 0;
      b.lit[i] = lightOf(u * 0.55, v, Math.sqrt(Math.max(0.05, 1 - v * v - 0.3 * u * u))) + lock;
    }
  }
  if (look.extra === 'mane') { // along the crest of the neck to the withers: the top rows of the coat, shaggy at the edge, thinning out behind
    const RB = ['#ff6b6b', '#ffa94d', '#ffe066', '#69db7c', '#4dabf7', '#b197fc'];
    const xa = Math.round(N1[0]); const xb = Math.round(bx - L * 0.2); const mane = new Set();
    for (let x = xa; x <= xb; x += 1) {
      let top = null; for (let y = Math.round(N1[1] - r * 2); y < by; y += 1) if (body.has(b.i(x, y))) { top = y; break; }
      if (top === null) continue;
      const f = (x - xa) / Math.max(1, xb - xa);
      const deep = Math.max(1, Math.round(Math.max(3, r * 0.75) * (1 - f * 0.55)) + (hash(x, 3, 12) < 0.4 ? 1 : 0));
      const up = f > 0.9 ? 0 : 1 + (hash(x, 4, 13) < 0.5 && f < 0.7 ? 1 : 0); // it stands up off the crest
      for (let y = top - up; y < top + deep; y += 1) {
        if (look.rainbow) b.set(x, y, RB[(y - top + 1 + 6) % 6], 'rb'); else b.set(x, y, 'accent', 'accent');
        mane.add(b.i(x, y));
      }
    }
    partLight(b, mane, 2, 0.1);
  }
  if (look.rainbow) keep(painted(b, () => { const RB = ['#ff6b6b', '#ffa94d', '#ffe066', '#69db7c', '#4dabf7', '#b197fc']; for (let k = 0; k < 6; k += 1) thick(b, Math.round(bx + L * 0.45), Math.round(by - bodyH * 0.25 + k), Math.round(bx + L * 0.75), Math.round(by + bodyH * 0.6 + k * 1.2 + (frame === 'walk' ? -3 : 0)), 1, 'rb'); b.each((x, y) => { if (b.tag(x, y) === 'rb' && b.get(x, y) === 'rb') b.set(x, y, RB[((y % 6) + 6) % 6], 'rb'); }); }));
  if (look.mark === 'spots') quadSpots(b, look, S, body);
  if (look.mark === 'stripes') quadStripes(b, look, S, body);
  const tl = keep(painted(b, () => (look.extra === 'wings' ? dragonTail : tail)(b, look, bx + L * 0.45, by - bodyH * 0.2, L * 0.18, frame)));
  if (look.extra === 'wings') backSpines(b, body, bx - L * 0.3, bx + L * 0.4);
  partLight(b, tl, look.tail === 'bushy' ? 3 : 2, 0.05);
  // neck and head, in front (left)
  b.neck = { x0: N0[0], y0: N0[1], x1: hx + r * 0.3, y1: hy + r * 0.3, w: neckW };
  b.body = { x: bx, y: by, rx: L * 0.48, ry: bodyH * 0.5 };
  const onBody = (x, y) => body.has(b.i(x, y)) && b.tag(x, y) === 'fur';
  if (look.mark === 'chest') b.each((x, y) => { if (onBody(x, y) && inEll(x, y, bx - L * 0.4, by, r * 0.6, bodyH * 0.35)) b.set(x, y, 'belly', 'belly'); });
  if (look.mark === 'collar') line(Math.round(bx - L * 0.36), Math.round(by - bodyH * 0.45), Math.round(bx - L * 0.42), Math.round(by + bodyH * 0.3), (x, y) => { for (const xx of [x - 1, x]) if (onBody(xx, y)) b.set(xx, y, 'belly', 'belly'); }); // a javelina's pale collar
  if (look.dewlap) partLight(b, keep(painted(b, () => thick(b, Math.round(hx + r * 0.1), Math.round(hy + r * 0.8), Math.round(hx + r * 0.2), Math.round(hy + r * 1.7), 2, 'fur'))), 1.5);
  if (look.lion) { const mane = painted(b, () => { ell(b, hx + r * 0.1, hy + r * 0.1, r * 1.7, r * 1.6, 'accent'); for (let k = 0; k < 10; k += 1) { const a = (k / 10) * Math.PI * 2; px(b, Math.round(hx + Math.cos(a) * r * 1.9), Math.round(hy + Math.sin(a) * r * 1.8), 'accent'); } }); partLight(b, keep(mane), 4); }
  if (look.shag) partLight(b, keep(painted(b, () => thick(b, Math.round(hx - r * 0.2), Math.round(hy + r * 0.6), Math.round(hx - r * 0.1), Math.round(hy + r * 1.7), Math.max(2, Math.round(r * 0.6)), 'shag'))), 2);
  // the near legs, in front of the body
  for (const q of LEGS.filter((l) => !l.far)) leg(q);
  let eye;
  const hc = keep(painted(b, () => { eye = (look.extra === 'wings' ? dragonHead : head)(b, look, hx, hy, r, frame); }));
  headLight(b, hc, look, hx, hy, r, body);
  if (look.darkHead) b.each((x, y) => { if (b.tag(x, y) === 'fur' && hc.has(b.i(x, y))) b.set(x, y, 'shag', 'shag'); }); // an elk's dark brown head
  else if (look.shag && frame !== 'peek') partLight(b, keep(painted(b, () => ell(b, hx + r * 0.25, hy - r * 0.35, r * 0.75, r * 0.6, 'shag'))), 2, 0.1);
  if (look.extra === 'wings') { // a bat's wing: a membrane on three fingers, spread from the shoulder (raised on 'pose', low on 'walk')
    const wl = look.wingL ?? 1; const lift = frame === 'walk' ? 0.4 : frame === 'pose' ? 2.2 : 1.4;
    const tips = [0, 1, 2, 3].map((t) => [bx + L * (0.05 + t * 0.12) * wl, by - bodyH * lift * wl + t * t * 2.2]); // where the old fan's ribs ended: the wing reaches as far
    const S = [bx - L * 0.1, by - bodyH * 0.3];
    if (frame === 'walk') { // folded along the back: the wrist up over the shoulder, the fingers laid back, the membrane draped on the side
      const wr = [bx - L * 0.02 * wl, by - bodyH * 0.9 * wl];
      batWing(b, keep, S, wr, [[bx + L * 0.4 * wl, by - bodyH * 0.8 * wl], [bx + L * 0.38 * wl, by - bodyH * 0.3], [bx + L * 0.26 * wl, by + bodyH * 0.02]], [bx + L * 0.05, by - bodyH * 0.1]);
    } else {
      const Wr = [S[0] + (tips[0][0] - S[0]) * 0.45 + 1, S[1] + (tips[0][1] - S[1]) * 0.45];
      const rot = (a) => { const dx = tips[0][0] - Wr[0]; const dy = tips[0][1] - Wr[1]; return [Wr[0] + dx * Math.cos(a) - dy * Math.sin(a), Wr[1] + dx * Math.sin(a) + dy * Math.cos(a)]; };
      batWing(b, keep, S, Wr, [tips[0], rot(0.8), rot(1.55)], [bx + L * 0.2, by - bodyH * 0.38]); // the first finger to the old fan's top tip, so it reaches as high
    }
  }
  keepEdges(b, look, frame, { L, bx, by, bodyH, w, fly }, others);
  return { feet, eye };
}

/**
 * The picture's edges stay where the game has always had them (the camera's box, where it stands):
 * where the body or a leg is the animal's outermost part, its edge is moved to the column the old
 * oval body and straight legs reached (at most a pixel or two: trimmed off, or a hoof drawn on).
 */
function keepEdges(b, look, frame, S, others) {
  const { L, bx, by, bodyH, w, fly } = S;
  let oL = Infinity; let oR = -Infinity; let oT = Infinity; // the old oval body's extent
  const rx = L * 0.48; const ry = bodyH * 0.5;
  for (let y = Math.floor(by - ry - 1); y <= by + ry + 1; y += 1) for (let x = Math.floor(bx - rx - 1); x <= bx + rx + 1; x += 1) if (inEll(x, y, bx, by, rx, ry)) { oL = Math.min(oL, x); oR = Math.max(oR, x); oT = Math.min(oT, y); }
  if (!fly) { // the old straight legs: the far hind one swung back on 'walk', the far front one forward
    const sw = frame === 'walk' ? L * 0.12 : 0; const half = Math.floor(w / 2);
    oR = Math.max(oR, Math.round(bx + L * 0.3 + 1 + sw) - half + w - 1);
    oL = Math.min(oL, Math.round(bx - L * 0.32 + (sw ? 1 - sw : -1)) - half);
  }
  let xMin = Infinity; let xMax = -Infinity; let yMin = Infinity; let aMin = Infinity; let aMax = -Infinity;
  for (const i of others) { const [x, y] = cellXY(b, i); if (!b.get(x, y)) continue; xMin = Math.min(xMin, x); xMax = Math.max(xMax, x); yMin = Math.min(yMin, y); }
  b.each((x, y) => { if (b.get(x, y)) { aMin = Math.min(aMin, x); aMax = Math.max(aMax, x); } });
  const wantR = Math.max(oR, xMax); const wantL = Math.min(oL, xMin); const wantT = Math.min(oT, yMin);
  b.each((x, y) => { if (b.get(x, y) && (x > wantR || x < wantL || y < wantT)) b.del(x, y); });
  // short of the old edge: carry the outermost row out to it
  const grow = (from, to, dir) => {
    let best = null; b.each((x, y) => { if (x === from && b.get(x, y) && (!best || y > best[1])) best = [x, y]; });
    if (!best) return;
    for (let x = from + dir; dir > 0 ? x <= to : x >= to; x += dir) { b.set(x, best[1], b.get(best[0], best[1]), b.tag(best[0], best[1])); setLit(b, x, best[1], b.lit[b.i(best[0], best[1])]); }
  };
  if (aMax < wantR) grow(aMax, wantR, 1);
  if (aMin > wantL) grow(aMin, wantL, -1);
}

// ---------- the castle dragon ----------
// The one winged four-legged animal: a long snout with a nostril and a mouth line, two horns swept back,
// a row of spines down its back, a spade at the end of its tail, and a bat's wing. Each part reaches
// exactly as far as the part it replaces did (worked out on a scratch buffer), so the picture keeps its size.

/** Where an old drawing reached: drawn on a scratch buffer the size of b. */
function ghost(b, fn) {
  const g = new Buf(b.W - 2 * b.pad, b.H - 2 * b.pad, b.pad); g.hd = null; g.palms = [];
  fn(g);
  const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, cells: [] };
  g.each((x, y) => { if (!g.get(x, y)) return; box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x); box.y0 = Math.min(box.y0, y); box.y1 = Math.max(box.y1, y); box.cells.push([x, y]); });
  return box;
}

/** Fills a polygon (a list of [x, y]): fn(x, y) for each cell whose middle is inside. */
function fillPoly(pts, fn) {
  const xs = pts.map((p) => p[0]); const ys = pts.map((p) => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y += 1) {
    for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x += 1) {
      let inside = false; const px0 = x + 0.5; const py0 = y + 0.5;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) { const [xi, yi] = pts[i]; const [xj, yj] = pts[j]; if ((yi > py0) !== (yj > py0) && px0 < ((xj - xi) * (py0 - yi)) / (yj - yi) + xi) inside = !inside; }
      if (inside) fn(x, y);
    }
  }
}

/** A curved horn from base to tip (bowing by `bow`, + is up and back), tapering from 4 wide to a point, bone colored; the far one darker. */
function horn(b, x0, y0, x1, y1, bow, far = false) {
  const n = Math.max(4, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2)); const nx = -(y1 - y0); const ny = x1 - x0; const nl = Math.hypot(nx, ny) || 1;
  for (let i = 0; i <= n; i += 1) {
    const t = i / n; const k = 4 * t * (1 - t) * bow; const cx = x0 + (x1 - x0) * t + (nx / nl) * k; const cy = y0 + (y1 - y0) * t + (ny / nl) * k;
    const rad = 1.75 * (1 - t) + 0.45 * t;
    for (let y = Math.floor(cy - rad); y <= Math.ceil(cy + rad); y += 1) for (let x = Math.floor(cx - rad); x <= Math.ceil(cx + rad); x += 1) {
      if (Math.hypot(x - cx, y - cy) > rad) continue;
      if (far) b.set(x, y, '#9a8058', 'hornFar'); else b.set(x, y, 'horn', 'horn');
    }
  }
  if (far) b.set(x1, y1, '#9a8058', 'hornFar'); else b.set(x1, y1, 'horn', 'horn');
}

/**
 * The dragon's head (in place of head()): side on, a smaller skull and a long tapering snout that ends
 * where the old muzzle did, a nostril near its tip, a mouth line, a brow, two horns swept back to where
 * the old horn's tip was; turned to the camera, the old face with two nostrils and two curved horns.
 */
function dragonHead(b, look, hx, hy, r, frame) {
  const pose = frame === 'pose';
  const old = ghost(b, (g) => head(g, look, hx, hy, r, frame));
  const noHorns = { ...look, horns: null };
  if (pose) {
    const eye = head(b, noHorns, hx, hy, r, frame);
    const ny = Math.round(hy + r * 0.3); b.set(Math.round(hx), ny, 'fur', 'fur'); b.set(Math.round(hx) - 1, ny, look.nose || INK, 'nose'); b.set(Math.round(hx) + 1, ny, look.nose || INK, 'nose'); // two nostrils
    for (const s of [-1, 1]) { // the old daggers' path, curved and in bone
      const x = Math.round(hx + s * r * 0.5); const y = Math.round(hy - r);
      const tx = x + s * Math.round(r * 0.7); const ty = y - Math.round(r * 1.05);
      horn(b, x, y + 1, tx, ty, -s * r * 0.18); b.set(tx - 1, ty, 'horn', 'horn'); // its tip two wide, as the old one's was
    }
    return eye;
  }
  const xt = old.x0; // the snout's tip: where the old muzzle ended
  ell(b, hx + r * 0.08, hy - r * 0.04, r * 0.86, r * 0.8, 'fur');
  const top = (x) => { const t = clamp((x - xt) / (hx - r * 0.2 - xt), 0, 1); return hy - r * 0.08 - t * r * 0.42; }; // the bridge of the nose, rising to the brow
  const bot = (x) => { const t = clamp((x - xt) / (hx + r * 0.1 - xt), 0, 1); return hy + r * 0.46 + t * r * 0.3; }; // the jaw
  for (let x = xt; x <= Math.round(hx); x += 1) {
    const end = x === xt; // a rounded tip
    for (let y = Math.round(top(x)) + (end ? 1 : 0); y <= Math.round(bot(x)) - (end ? 1 : 0); y += 1) b.set(x, y, 'fur', 'fur');
  }
  b.set(xt + 2, Math.round(top(xt + 2)) + 1, look.nose || INK, 'nose'); // the nostril
  line(xt + 1, Math.round(hy + r * 0.3), Math.round(hx - r * 0.55), Math.round(hy + r * 0.4), (x, y) => b.set(x, y, 'dark', 'dark')); // the mouth
  const ex = hx - Math.max(1, Math.round(r * 0.4));
  for (let k = -1; k <= 2; k += 1) b.set(Math.round(ex + k), Math.round(hy - r * 0.42) - (k > 0 ? 1 : 0), 'dark', 'dark'); // the brow
  // two horns swept back: the near one's tip where the old horn's was, the far one shorter, behind
  let tip = null; for (const [x, y] of old.cells) if (y === old.y0 && (!tip || x > tip[0])) tip = [x, y];
  horn(b, Math.round(hx + r * 0.68), Math.round(hy - r * 0.55), tip[0] + Math.round(r * 0.45), tip[1] + Math.round(r * 0.4), r * 0.1, true);
  horn(b, Math.round(hx + r * 0.15), Math.round(hy - r * 0.7), tip[0], tip[1], r * 0.12);
  b.hd = { x: hx, y: hy, r, ry: r * 0.92, pose };
  return eyes(b, look, hx, hy - 0.3, r, frame);
}

/** The dragon's tail: the old long tail, tapering, ending in a spade whose point is where the old tail's end was. */
function dragonTail(b, look, tx, ty, r, frame) {
  const old = ghost(b, (g) => tail(g, look, tx, ty, r, frame));
  let tip = null; for (const [x, y] of old.cells) if (x === old.x1 && (!tip || y > tip[1])) tip = [x, y];
  const dx = tip[0] - tx; const dy = tip[1] - ty; const len = Math.hypot(dx, dy) || 1; const ux = dx / len; const uy = dy / len;
  const w0 = Math.max(1, Math.round(r * 0.35)); const back = Math.max(5, r * 0.8); const half = Math.max(2.5, r * 0.42);
  const end = [tip[0] - ux * back * 0.75, tip[1] - uy * back * 0.75]; // where the tail goes into the spade
  const n = Math.ceil(len * 1.5);
  for (let i = 0; i <= n; i += 1) { const t = i / n; const x = tx + (end[0] - tx) * t; const y = ty + (end[1] - ty) * t; const ww = Math.max(1, Math.round(w0 * (1 - t * 0.55))); b.rect(Math.round(x) - Math.floor(ww / 2), Math.round(y), ww, 1, 'fur', 'fur'); }
  const px0 = -uy; const py0 = ux; const at = (f, side) => [tip[0] - ux * back * f + px0 * half * side + 0.5, tip[1] - uy * back * f + py0 * half * side + 0.5];
  fillPoly([[tip[0] + 0.5, tip[1] + 0.5], at(0.55, 1), at(1, 0.55), at(0.72, 0), at(1, -0.55), at(0.55, -1)], (x, y) => b.set(x, y, 'accent', 'accent')); // an arrowhead with two barbs
  b.set(tip[0], tip[1], 'accent', 'accent');
}

/** A row of spines down the back, from x0 to x1: little red teeth leaning back, standing on the topline. */
function backSpines(b, body, x0, x1) {
  const topAt = new Map(); for (const i of body) { const [x, y] = cellXY(b, i); if (!(topAt.get(x) <= y)) topAt.set(x, y); }
  const cells = new Set();
  for (let x = Math.round(x0); x <= x1; x += 4) {
    const y = topAt.get(x); if (y === undefined) continue;
    const hgt = 3 - (x > x1 - 6 ? 1 : 0);
    for (let k = 0; k < hgt; k += 1) for (let j = 0; j < hgt - k; j += 1) { const cx = x + j + Math.floor(k / 2); const cy = y - 1 - k; if (!b.get(cx, cy)) { b.set(cx, cy, 'accent', 'accent'); cells.add(b.i(cx, cy)); } }
  }
  for (const i of cells) b.lit[i] = 0.55;
}

/**
 * A bat's wing: the forearm from the shoulder S to the wrist Wr, three fingers fanning back from the wrist
 * to `fingers` (three points), the membrane between them scalloped
 * along its trailing edge and joined to the back at `root`; a little claw at the wrist. Lit along its top.
 */
function batWing(b, keep, S, Wr, fingers, root) {
  const [T0, M, T3] = fingers;
  const scallop = (a, c, bowTo) => { const out = []; for (let k = 1; k < 6; k += 1) { const t = k / 6; const q = 4 * t * (1 - t) * 0.22; out.push([a[0] + (c[0] - a[0]) * t + (bowTo[0] - (a[0] + c[0]) / 2) * q, a[1] + (c[1] - a[1]) * t + (bowTo[1] - (a[1] + c[1]) / 2) * q]); } return out; };
  const poly = [S, Wr, T0, ...scallop(T0, M, Wr), M, ...scallop(M, T3, Wr), T3, ...scallop(T3, root, Wr), root];
  const wing = keep(painted(b, () => {
    fillPoly(poly.map(([x, y]) => [x + 0.5, y + 0.5]), (x, y) => b.set(x, y, 'accent', 'accent'));
    thick(b, Math.round(S[0]), Math.round(S[1]), Math.round(Wr[0]), Math.round(Wr[1]), 2, 'dark'); // the forearm
    for (const T of [T0, M, T3]) thick(b, Math.round(Wr[0]), Math.round(Wr[1]), Math.round(T[0]), Math.round(T[1]), 1, 'dark'); // the fingers
    b.set(Math.round(Wr[0]) - 1, Math.round(Wr[1]) - 1, 'horn', 'horn'); b.set(Math.round(Wr[0]) - 2, Math.round(Wr[1]) - 1, 'horn', 'horn'); // the claw
  }));
  let y0 = Infinity; let y1 = -Infinity; for (const i of wing) { const y = cellXY(b, i)[1]; y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  // each panel of membrane its own light, as it folds between the fingers: the front one catching the light
  const ang = (P) => Math.atan2(P[1] - Wr[1], P[0] - Wr[0]); const a0 = ang(T0); const aM = ang(M); const a3 = ang(T3);
  const turn = (a) => { let d = a - a0; while (d < -Math.PI) d += 2 * Math.PI; while (d > Math.PI) d -= 2 * Math.PI; return d; };
  for (const i of wing) {
    const [x, y] = cellXY(b, i); const t = b.tag(x, y); const f = (y - y0) / Math.max(1, y1 - y0);
    if (t === 'dark') { b.lit[i] = 0.7 - 0.4 * f; continue; }
    if (t !== 'accent') continue;
    const d = turn(ang([x + 0.5, y + 0.5]));
    b.lit[i] = (d < turn(aM) ? 0.75 : d < turn(a3) ? 0.5 : 0.3) - 0.2 * f;
  }
}

// ---------- small four-legged animals ----------
// The 'small' plan (squirrels, chipmunks, the raccoon, the badger, the red panda, martens...) in the same
// manner as the four-legged one: an egg of a body lit in the round with a shoulder and a haunch, short
// legs that can be counted (the far pair darker, set behind), a little paw on each, the pale underside
// as a band, the head joined to the body. Masks, stripes, ringed tails and quills are drawn as they
// always were, on top, and shaded with the rest. Every size, the feet row, the eye and b.body stay.

/** An oval of coat (exactly ell()'s cells), lit as a rounded egg with swells: [x, y, rx, ry, height] each. */
function egg(b, cx, cy, rx, ry, swells = []) {
  const cells = painted(b, () => ell(b, cx, cy, rx, ry, 'fur'));
  const h = (x, y) => { const u = (x - cx) / rx; const v = (y - cy) / ry; let z = ry * Math.sqrt(Math.max(0, 1 - u * u - v * v)); for (const [sx, sy, wx, wy, a] of swells) z += a * ry * Math.exp(-(((x - sx) / wx) ** 2) - (((y - sy) / wy) ** 2)); return z; };
  for (const i of cells) { const [x, y] = cellXY(b, i); const px0 = x + 0.5; const py0 = y + 0.5; b.lit[i] = lightOf(-(h(px0 + 0.5, py0) - h(px0 - 0.5, py0)), -(h(px0, py0 + 0.5) - h(px0, py0 - 0.5)), 1); }
  return cells;
}

/** A spotted skunk's last warning: up on its front paws, its back feet and its plume of a tail in the air, looking right at you. */
function handstand(b, look) {
  const L = look.len; const bx = L * 0.75; const feet = Math.round(L * 1.27); const by = feet - L * 0.5; const w = Math.max(2, Math.round(L * 0.085));
  for (let t = 0; t <= 1; t += 0.05) ell(b, bx + L * 0.06 + Math.sin(t * 2.4) * L * 0.16, by - L * 0.3 - t * L * 0.4, L * (0.08 + 0.07 * Math.sin(t * 3)), L * 0.09, t > 0.55 ? 'accent' : 'fur');
  for (const s of [-1, 1]) { thick(b, Math.round(bx + s * L * 0.08), Math.round(by - L * 0.2), Math.round(bx + s * L * 0.24), Math.round(by - L * 0.42), w, 'fur'); thick(b, Math.round(bx + s * L * 0.1), Math.round(by + L * 0.2), Math.round(bx + s * L * 0.15), feet, w, 'fur'); b.rect(Math.round(bx + s * L * 0.15) - 2, feet, 4, 1, 'fur', 'fur'); }
  ell(b, bx, by, L * 0.17, L * 0.32, 'fur');
  for (const dx of [-0.09, 0.02, 0.1]) for (let y = -0.22; y < 0.16; y += 0.02) if (Math.floor(y * 20 + dx * 40 + 20) % 4) px(b, Math.round(bx + dx * L), Math.round(by + y * L), 'accent');
  const hx = bx; const hy = by + L * 0.27; const r = L * 0.17;
  const eye = head(b, look, hx, hy, r, 'pose'); ell(b, hx, hy - r * 0.55, 1.6, 1.4, 'accent');
  return { feet, eye };
}

function smallLegs(b, look, frame) {
  const L = look.len;
  const by = L * 0.95; const bx = L * 0.75; const feet = Math.round(by + L * 0.32);
  b.lit = new Float32Array(b.W * b.H).fill(NaN);
  const quills = () => { const q = painted(b, () => quillCoat(b, look, b.body, frame)); const coat = new Set([...q].filter((i) => b.tag(...cellXY(b, i)) === 'dark')); partLight(b, coat, 3, 0.1); };
  const headOn = (hx, hy, r, f, joined) => { let eye; const hc = painted(b, () => { eye = head(b, look, hx, hy, r, f); }); headLight(b, hc, look, hx, hy, r, joined); return eye; };
  if (frame === 'peek') {
    if (look.quills) { b.body = { x: bx - L * 0.21, y: by - L * 0.15, rx: L * 0.34, ry: L * 0.3, peek: true }; quills(); }
    const sh = egg(b, bx - L * 0.2, by + L * 0.15, L * 0.22, L * 0.22);
    const eye = headOn(bx - L * 0.22, by - L * 0.12, L * 0.2, 'pose', sh);
    return { feet: Math.round(by + L * 0.3), eye };
  }
  const w = Math.max(2, Math.round(L * 0.085));
  if (frame === 'pose' && look.sits) { // sitting up: an upright egg on its hind feet, the forepaws held to the chest
    const cx = bx - L * 0.1; const rx = L * 0.2; const ry = L * 0.34;
    b.body = { x: cx, y: by, rx, ry, upright: true };
    if (look.quills) quills();
    // the hind feet, flat on the ground row (the far one darker, behind)
    const x0 = Math.round(bx - L * 0.22); const fw = Math.round(L * 0.3); const half = Math.ceil(fw / 2);
    for (let j = 0; j < fw; j += 1) litPx(b, x0 + j, feet - 1, 'fur', j < half ? (j === 0 ? 0.6 : 0.3) : -0.25);
    const body = egg(b, cx, by, rx, ry, [[cx - rx * 0.35, by - ry * 0.35, rx * 0.5, ry * 0.3, 0.12], [cx + rx * 0.2, by + ry * 0.55, rx * 0.6, ry * 0.3, 0.18]]);
    if (look.belly) { // the pale front, its edge blended into the coat
      const under = painted(b, () => ell(b, bx - L * 0.15, by + L * 0.05, L * 0.12, L * 0.24, 'under'));
      for (const i of under) { const [x, y] = cellXY(b, i); if (!body.has(i)) continue; const edge = [[1, 0], [0, -1], [0, 1]].some(([dx, dy]) => b.tag(x + dx, y + dy) === 'fur'); if (edge) b.set(x, y, 'step', 'step'); else b.lit[i] = 0.35 + 0.35 * b.lit[i]; }
    }
    // the forepaws, from the shoulder down to the chest
    limb(b, [[cx - rx * 0.1, by - ry * 0.3, w * 1.2], [cx - rx * 0.55, by - ry * 0.05, w], [cx - rx * 0.75, by + ry * 0.05, w]], 'fur', 0.12, by - ry, by);
    const tl = painted(b, () => tail(b, look, bx + L * 0.05, by + L * 0.15, L * 0.22, frame)); partLight(b, tl, look.tail === 'bushy' ? 3 : 2, 0.05, body);
    const eye = headOn(bx - L * 0.12, by - L * 0.42, L * 0.18, 'pose', body);
    return { feet, eye };
  }
  const bh = L * (look.bodyH ?? 0.2);
  const walk = frame === 'walk'; const sw = walk ? L * 0.08 : 0;
  const yt = by + bh * 0.2; const yb = by + bh * 0.8; const H = Math.max(2, feet - yb);
  const set = w + 1; // a gap between the near leg and the far one, so four short legs can be counted
  const cols = look.manyLegs ? [bx - L * 0.3, bx - L * 0.1, bx + L * 0.1, bx + L * 0.28] : [bx - L * 0.28, bx + L * 0.22];
  const legs = []; // the far one of each pair behind (toward the middle), then the near one; a walk swings them in diagonal pairs
  cols.forEach((c, k) => { const front = k < cols.length / 2; const s = front ? 1 : -1; const ph = k % 2 ? 1 : -1; if (!look.manyLegs) legs.push({ c: c + s * set, front, far: true, ph: -ph }); legs.push({ c, front, far: false, ph }); }); // (a water bear's row of legs is enough)
  const leg = (q) => {
    const bias = q.far ? -0.42 : 0.3; const c = q.c; // the near legs catch the light (so even black legs show a pair)
    let pts = q.front ? [[c + 0.3 * w, yt, 1.5 * w], [c + 0.1 * w, yb + 0.3 * H, w], [c - 0.1 * w, feet, w]] : [[c - 0.4 * w, yt, 2.1 * w], [c + 0.2 * w, yb + 0.35 * H, 1.1 * w], [c, feet, w]];
    const s = q.ph * sw; pts = pts.map(([x, y, ww]) => [x + s * clamp((y - by) / (feet - by), 0, 1), y, ww]);
    const cells = limb(b, pts, 'dark', bias, yb, feet);
    let toe = Infinity; for (const [x, y] of cells) if (y === feet) toe = Math.min(toe, x);
    if (toe < Infinity) litPx(b, toe - 1, feet, 'dark', 0.3 + bias); // a paw: a toe forward
  };
  for (const q of legs.filter((l) => l.far)) leg(q);
  b.body = { x: bx, y: by, rx: L * 0.4, ry: bh };
  if (look.quills) quills();
  const body = egg(b, bx, by, L * 0.4, bh, [[bx - L * 0.24, by - bh * 0.1, L * 0.1, bh * 0.6, 0.2], [bx + L * 0.22, by - bh * 0.15, L * 0.12, bh * 0.6, 0.24]]);
  if (look.spines) { // a hedgehog: a spiky coat over the back
    for (let k = -0.32; k <= 0.42; k += 0.09) { const sx = bx + k * L; const sy = by - bh * Math.sqrt(Math.max(0, 1 - (k / 0.42) ** 2)) * 0.95; thick(b, Math.round(sx), Math.round(sy + 2), Math.round(sx + 1), Math.round(sy - 2), 1, 'dark'); }
    ell(b, bx + L * 0.05, by - bh * 0.15, L * 0.32, bh * 0.7, 'dark');
    for (let k = 0; k < 7; k += 1) px(b, Math.round(bx - L * 0.2 + k * L * 0.08), Math.round(by - bh * 0.3 + (k % 2) * 2), 'fur');
  }
  if (look.belly) underside(b, body, cols[0] - w * 0.2, cols[cols.length - 1] + w * 0.2, Math.max(2, bh * 0.85));
  if (look.mark === 'spines') for (let x = -L * 0.34; x <= L * 0.36; x += 2) { const hh = Math.round(bh * Math.sqrt(Math.max(0, 1 - (x / (L * 0.4)) ** 2))); for (let k = 0; k < 3; k += 1) px(b, Math.round(bx + x + k * 0.5), Math.round(by - hh - k + 1), k === 2 ? 'belly' : 'dark'); }
  if (look.mark === 'stripes') for (let k = 0; k < 3; k += 1) thick(b, Math.round(bx - L * 0.25), Math.round(by - L * 0.12 + k * 3), Math.round(bx + L * 0.3), Math.round(by - L * 0.12 + k * 3), 1, k === 1 ? 'belly' : 'dark');
  if (look.mark === 'speckle') for (let k = 0; k < 16; k += 1) px(b, Math.round(bx - L * 0.3 + ((k * 7) % 16) * L * 0.04), Math.round(by - bh * 0.75 + (k % 4) * bh * 0.32), 'accent');
  if (look.mark === 'skunk') { // a spotted skunk: white stripes that break into dashes
    for (const [dy, a, z] of [[-0.62, -0.3, 0.3], [-0.12, -0.22, 0.08], [0.32, -0.3, -0.05]]) for (let x = Math.round(bx + a * L); x < bx + z * L; x += 1) for (let j = 0; j < 2; j += 1) px(b, x, Math.round(by + bh * dy + Math.sin((x - bx) / 5) + j), 'accent');
    for (const [dx, dy] of [[0.16, 0.0], [0.26, -0.2], [0.2, 0.45], [0.3, 0.3]]) ell(b, bx + dx * L, by + dy * bh, 1.6, 1.4, 'accent');
  }
  const tl = painted(b, () => tail(b, look, bx + L * 0.35, by - L * 0.05, L * 0.22, frame)); partLight(b, tl, look.tail === 'bushy' ? 3 : 2, 0.05, body);
  for (const q of legs.filter((l) => !l.far)) leg(q);
  const eye = headOn(bx - L * 0.42, by - L * 0.12, L * (look.headR ?? 0.18), frame, body);
  return { feet, eye };
}

// ---------- December animals (js/critters.js, december: true) ----------
// look.xmas lists the trimmings drawn over the body plan, before the shading and the outline.
// Each trimming is shaded by hand in its own hue-shifted ramp, and where it sticks out of the
// body it is outlined in its own darker color (cloth, glass, gold), not in ink: the soft
// storybook selective outline. Glows are 'after' pixels: dithered, outside the outline.
const XOUT = {
  hat: '#8f1d2c', fluff: '#8d96b4', pom: '#8d96b4', gold: '#8a5200', bell: '#8a5200', star: '#8a5200',
  scarf: '#1f5e33', lantern: '#2b2118', holly: '#1f5e33', berry: '#7a1424', glass: '#6b1222',
  pop: '#24170f', cran: '#24170f', string: '#24170f', collar: '#6b1020', wire: null, bulb: null,
};
const RED = ramp('#e03131'); // dark..light, the base at [3]
const GREEN = ramp('#2f9e44');
const GOLD = ['#7a4a00', '#a86400', '#e8a200', '#fcc419', '#ffe066', '#fff3bf'];
const SNOW = ['#9aa3bf', '#b9c1d6', '#d5dbe7', '#eef1f6', '#ffffff', '#ffffff'];
const BULBS = ['#ff6b6b', '#ffd43b', '#69db7c', '#4dabf7', '#f783ac'];
const hash = (x, y, s = 0) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** A letter-grid sprite; pal maps a letter to a color, tags to a tag (or one tag for all). */
const spr = (b, X, Y, rows, pal, tags) => rows.forEach((row, j) => { for (let i = 0; i < row.length; i += 1) { const c = pal[row[i]]; if (c) b.set(X + i, Y + j, c, typeof tags === 'string' ? tags : tags[row[i]]); } });

/** Light from the top left over one tag's pixels: light on top, dark along the bottom and right. */
function shadeTag(b, tag, dk, md, lt) {
  const same = (x, y) => b.tag(x, y) === tag && b.get(x, y);
  const marks = [];
  b.each((x, y) => { if (same(x, y)) marks.push([x, y, !same(x, y - 1) ? lt : !same(x, y + 1) || !same(x + 1, y) ? dk : md]); });
  for (const [x, y, c] of marks) b.set(x, y, c);
}

function dress(b, look, frame, box) {
  const after = box.after || (box.after = []);
  const hd = b.hd;
  for (const t of [].concat(look.xmas)) {
    if (t === 'santa' && hd) santaHat(b, hd);
    if (t === 'bobble' && hd) bobbleHat(b, hd);
    if (t === 'scarf' && b.neck) scarf(b, look, frame);
    if (t === 'lantern' && hd) lantern(b, look, hd, frame, after);
    if (t === 'lights') antlerLights(b, frame, after);
    if (t === 'holly' && hd) holly(b, hd);
    if (t === 'candy') candyBill(b);
    if (t === 'ginger') ginger(b, look, frame, box);
    if (t === 'garland' && b.body) garland(b, look, frame);
    if (t === 'sneeze' && frame === 'pose' && hd) sneeze(hd, after);
    if (t === 'bells' && b.neck) bellCollar(b, look);
    if (t === 'stardust' && (frame === 'fly' || frame === 'walk') && b.body) stardust(b, look, frame, after);
    else if (t === 'stardust') stardustSettling(b, look, frame, box, after);
    if (t === 'twinkle' && box.eye) twinkleTips(b, look, frame, after);
    if (t === 'patches' && b.body) patches(b, look);
  }
  shadeTag(b, 'pom', SNOW[1], SNOW[3], SNOW[4]);
  if (look.claw) { const c = ramp(look.claw); shadeTag(b, 'claw', c[2], c[3], c[4]); }
}

/** A Santa hat: a red cone leaning back with a floppy tip and a pompom, on a white fur brim. */
function santaHat(b, hd) {
  const w = Math.max(7, Math.round(hd.r * 1.6));
  const cx = hd.x + (hd.pose ? 0 : hd.r * 0.35);
  const base = Math.round(hd.y - hd.ry * 0.8);
  const bh = w >= 10 ? 3 : 2; const H = Math.round(w * 0.85);
  let tx = cx; let ty = base - bh;
  for (let k = 0; k < H; k += 1) {
    const t = k / Math.max(1, H - 1);
    const half = Math.max(0.5, (w / 2 - 0.7) * (1 - t * 0.9));
    const xc = cx + t * t * w * 0.42; const y = base - bh - k;
    const a = Math.round(xc - half); const z = Math.max(a, Math.round(xc + half) - 1);
    for (let x = a; x <= z; x += 1) b.set(x, y, z > a && x === a ? RED[4] : z - a > 1 && x === z ? RED[2] : RED[3], 'hat');
    tx = Math.round(xc); ty = y;
  }
  // the tip flops over the back, with a pompom on the end
  b.set(tx + 1, ty, RED[3], 'hat'); b.set(tx + 1, ty + 1, RED[2], 'hat'); b.set(tx + 2, ty + 1, RED[2], 'hat'); b.set(tx + 2, ty + 2, RED[1], 'hat');
  ell(b, tx + 3, ty + 3.4, 1.6, 1.6, 'pom', '#ffffff');
  // the brim: soft white fur, a little bumpy
  const x0 = Math.round(cx - w / 2);
  for (let j = 0; j < bh; j += 1) for (let x = x0; x < x0 + w; x += 1) b.set(x, base - j, j === bh - 1 ? SNOW[4] : j === 0 ? ((x & 1) ? SNOW[2] : SNOW[3]) : SNOW[3], 'fluff');
  b.set(x0 - 1, base - 1, SNOW[3], 'fluff'); b.set(x0 + w, base - 1, SNOW[2], 'fluff');
}

/** A knitted bobble hat: red and white stripes, a ribbed cuff, a big pompom. */
function bobbleHat(b, hd) {
  const w = Math.round(hd.r * 2.15); const cx = hd.x + (hd.pose ? 0 : hd.r * 0.15);
  const base = Math.round(hd.y - hd.ry * 0.38); const h = Math.round(w * 0.42);
  const x0 = Math.round(cx - w / 2);
  for (let k = 0; k < h; k += 1) {
    const t = (k + 0.5) / h; const half = (w / 2 - 0.3) * Math.sqrt(Math.max(0, 1 - t * t));
    const a = Math.round(cx - half); const z = Math.round(cx + half) - 1; const y = base - 2 - k;
    const rp = Math.floor(k / 2) % 2 ? SNOW : RED;
    for (let x = a; x <= z; x += 1) b.set(x, y, x <= a + 1 && k > 0 ? rp[4] : x >= z - 1 ? rp[2] : (x + k) % 4 === 0 ? rp[2] : rp[3], 'hat');
  }
  for (let j = 0; j < 2; j += 1) for (let x = x0 - 1; x <= x0 + w; x += 1) b.set(x, base - j, j ? (x & 1 ? RED[4] : RED[3]) : (x & 1 ? RED[2] : RED[1]), 'hat');
  ell(b, cx + 0.5, base - 2 - h - 1.2, Math.max(2, hd.r * 0.36), Math.max(2, hd.r * 0.34), 'pom', '#ffffff');
}

/** A knitted scarf round the neck, a stripe knitted in, one end flying out behind (or hanging down the front). */
function scarf(b, look, frame) {
  const n = b.neck; const tm = n.tm ?? 0.68;
  const G = look.scarf ? ramp(look.scarf) : GREEN; const S = look.scarfStripe ? ramp(look.scarfStripe) : RED;
  const xm = n.x0 + (n.x1 - n.x0) * tm; const ym = n.y0 + (n.y1 - n.y0) * tm;
  const slope = (n.x1 - n.x0) / ((n.y1 - n.y0) || 1);
  const rows = n.rows ?? 3; const w = n.w + 2;
  let left = null; let right = null;
  for (let j = 0; j < rows; j += 1) {
    const y = Math.round(ym) - 1 + j; const a = Math.round(xm + slope * (y - ym) - w / 2);
    for (let i = 0; i < w; i += 1) {
      const stripe = j === 1 && i % 4 === 1;
      const col = stripe ? S[3] : j === 0 ? (i >= w - 2 ? G[3] : G[4]) : i >= w - 2 || j === rows - 1 ? G[2] : G[3];
      b.set(a + i, y, col, 'scarf');
    }
    if (j === rows - 1) { left = [a, y]; right = [a + w - 1, y]; }
  }
  // the loose end, knitted in stripes, with a fringe
  const len = n.endLen ?? Math.max(5, Math.round(n.w * 1.1)) + (n.hang ? 1 : 0);
  for (let k = 0; k < len; k += 1) {
    const cols = Math.floor(k / 2) % 2 ? S : G;
    let x; let y;
    if (n.hang) { x = left[0] + Math.round(w * 0.18) + (k > len - 3 ? 1 : 0); y = left[1] + 1 + k; } // hanging down the front
    else { x = right[0] - 1 + Math.round(k * 0.75); y = right[1] - 1 + Math.round(k * 0.5) + (frame === 'walk' && k > 2 ? 1 : 0); } // flying out behind
    b.set(x, y, cols[4], 'scarf'); b.set(x + 1, y, cols[3], 'scarf'); b.set(x + 2, y, cols[2], 'scarf');
    if (k === len - 1) { b.set(x, y + 1, cols[3], 'scarf'); b.set(x + 2, y + 1, cols[2], 'scarf'); }
  }
}

/** A lantern held by its handle in the mouth, glowing. */
function lantern(b, look, hd, frame, after) {
  const pose = hd.pose;
  const mx = Math.round(pose ? hd.x : hd.x - hd.r * 0.85 - hd.r * 0.6 * (look.snout ?? 0.9) + 1);
  const my = Math.round(hd.y + hd.r * (pose ? 0.62 : 0.42));
  const big = hd.r >= 8;
  const rows = big ? ['...k...', '..k.k..', '..kkk..', '.kKKKk.', 'kyyWyyk', 'kyWWWyk', 'kyyWyyk', 'kyyYyyk', 'koooook', '.kkkkk.', '.k...k.'] : ['..k..', '.k.k.', '.kKk.', 'kyWyk', 'kWWWk', 'kyYyk', '.kkk.'];
  const pal = { k: '#3b3a4a', K: '#6b6a80', y: '#ffd43b', Y: '#fcc419', W: '#fff9db', o: '#f59f00' };
  const w = rows[0].length; const X = mx - Math.floor(w / 2) - (pose ? 0 : 1); const Y = my;
  spr(b, X, Y, rows, pal, 'lantern');
  // the glow: warm light round the glass, dithered, fading out
  const gx = X + w / 2 - 0.5; const gy = Y + rows.length * 0.6;
  const R = big ? 9 : 7;
  for (let y = Math.floor(gy - R); y <= gy + R; y += 1) for (let x = Math.floor(gx - R); x <= gx + R; x += 1) {
    const d = Math.hypot(x - gx, (y - gy) * 1.1);
    if (d > R) continue;
    const near = d < R * 0.55;
    const band = d < R * 0.4 ? 0 : d < R * 0.7 ? 1 : 2;
    if (band === 0 ? (x + y) % 2 === 0 : band === 1 ? x % 2 === 0 && y % 2 === 0 : (x + 2 * y) % 6 === 0) after.push([x, y, band === 0 ? '#ffe066' : band === 1 ? '#ffec99' : '#fff3bf']);
  }
}

/**
 * A string of Christmas lights wound along a moose's antlers: along the top edge of each palm,
 * draped over the skull between them, and down round the tip of the back palm. Every bulb sits
 * on the palm, so nothing hangs in the air.
 */
function antlerLights(b, frame, after) {
  const P = [...b.palms].sort((p, q) => p.edge[0][0] - q.edge[0][0]); if (!P.length) return;
  const along = (p) => p.edge.map(([x, y]) => [x, y + 1]); // just inside the top edge, inner end first
  let pts = [];
  if (P.length === 2 && P[0].d < 0 && P[1].d > 0) {
    // forward palm from its tip in to the skull, over the head, then out along the back palm
    const a = along(P[0]).reverse(); const c = along(P[1]);
    pts = [...a, ...c];
  } else for (const p of P) pts.push(...along(p));
  const last = P[P.length - 1];
  const [tx, t0, t1] = last.tip;
  for (let y = t0 + 2; y <= t1 - 1; y += 1) pts.push([tx - last.d, y]); // down round the tip
  const off = { walk: 2, fly: 1, peek: 3, pose: 4 }[frame] || 0; // the colors move along from frame to frame: they twinkle
  let d = 0; let n = 0; let prev = '';
  const bulbs = [];
  for (let i = 1; i < pts.length; i += 1) {
    const [a, c] = [pts[i - 1], pts[i]];
    line(a[0], a[1], c[0], c[1], (x, y) => {
      if (prev === `${x},${y}`) return; prev = `${x},${y}`;
      if (b.tag(x, y) !== 'bulb') b.set(x, y, '#2b5d2b', 'wire');
      d += 1;
      if (d % 4 === 2) { bulbs.push([x, y, BULBS[(n + off) % BULBS.length]]); n += 1; }
    });
  }
  for (const [x, y, col] of bulbs) {
    // a 2 x 2 bulb hanging from the wire onto the palm, lit at its top left
    b.set(x, y + 1, mix(col, '#ffffff', 0.6), 'bulb'); b.set(x + 1, y + 1, col, 'bulb'); b.set(x, y + 2, col, 'bulb'); b.set(x + 1, y + 2, mix(col, '#7a3060', 0.2), 'bulb');
    const glow = mix(col, '#ffffff', 0.5);
    for (const [gx, gy] of [[x - 1, y + 1], [x + 2, y + 2], [x, y + 3], [x + 1, y], [x - 1, y + 3], [x + 2, y]]) after.push([gx, gy, glow]);
  }
}

/** A sprig of holly on the head: two leaves and red berries. */
function holly(b, hd) {
  const rows = ['l.....l', 'Gl...lG', '.GGbGG.', '..bBb..'];
  const X = Math.round(hd.x + (hd.pose ? -3 : hd.r * 0.15 - 2)); const Y = Math.round(hd.y - hd.ry - 3);
  spr(b, X, Y, rows, { l: '#69db7c', G: '#2f9e44', b: '#c92a2a', B: '#ff8787' }, { l: 'holly', G: 'holly', b: 'berry', B: 'berry' });
}

/** A candy-cane bill: red and white stripes, slanting. */
function candyBill(b) {
  const marks = [];
  b.each((x, y) => { if (b.tag(x, y) === 'beak') marks.push([x, y]); });
  for (const [x, y] of marks) {
    const red = ((x + y) >> 1) & 1; const top = b.tag(x, y - 1) !== 'beak' && b.tag(x, y - 1) !== 'cane';
    b.set(x, y, red ? (top ? '#ff6b6b' : '#e03131') : (top ? '#ffffff' : '#eef1f6'), 'cane');
  }
}

/** Gingerbread: white icing piped along the back, icing cuffs, gumdrop buttons and an icing smile. */
function ginger(b, look, frame, box) {
  const B = b.body; const hd = b.hd;
  const ICE = '#ffffff';
  if (B && !B.upright) {
    const gums = [['#ff6b6b', '#ffc9c9'], ['#51cf66', '#d3f9d8'], ['#fcc419', '#fff3bf']];
    gums.forEach(([c, l], k) => { const gx = Math.round(B.x - B.rx * 0.45 + k * B.rx * 0.42); const gy = Math.round(B.y + B.ry * 0.05); spr(b, gx, gy, ['.l.', 'ccc'], { l, c }, 'gum'); });
  } else if (B) {
    // standing up to face you, arms out, like a gingerbread man: icing cuffs, buttons down the front
    for (const s of [-1, 1]) {
      const ax = B.x + s * B.rx * 1.75; const ay = B.y - B.ry * 0.5;
      thick(b, Math.round(B.x + s * B.rx * 0.6), Math.round(B.y - B.ry * 0.28), Math.round(ax), Math.round(ay), 3, 'fur');
      for (let k = -1; k <= 1; k += 1) b.set(Math.round(ax - s * 2) + (k === 0 ? s : 0), Math.round(ay) + k, ICE, 'icing');
      const lx = B.x + s * B.rx * 0.5;
      thick(b, Math.round(lx), Math.round(B.y + B.ry * 0.6), Math.round(lx + s * B.rx * 0.25), box.feet - 1, 3, 'fur');
    }
    const gums = [['#ff6b6b', '#ffc9c9'], ['#51cf66', '#d3f9d8'], ['#fcc419', '#fff3bf']];
    gums.forEach(([c, l], k) => spr(b, Math.round(B.x - 2), Math.round(B.y - B.ry * 0.42 + k * B.ry * 0.36), ['.l.', 'ccc'], { l, c }, 'gum'));
    // icing scallops round the tummy's edge
    for (let a = 0.25; a < Math.PI - 0.25; a += 0.22) b.set(Math.round(B.x + Math.cos(a) * B.rx * 0.78), Math.round(B.y + Math.sin(a) * B.ry * 0.82), ICE, 'icing');
  }
  // piped icing all the way round, one pixel in from the edge, like on a gingerbread cookie (it
  // reads even small and fast on the train): every fur pixel that is not on the edge but touches one
  const filled = (x, y) => Boolean(b.get(x, y));
  const fur = (x, y) => b.tag(x, y) === 'fur' && filled(x, y);
  const onEdge = (x, y) => filled(x, y) && (!filled(x - 1, y) || !filled(x + 1, y) || !filled(x, y - 1) || !filled(x, y + 1));
  const [eyeX, eyeY] = box.eye || [-99, -99];
  const pipe = [];
  b.each((x, y) => {
    if (!fur(x, y) || onEdge(x, y)) return;
    if (Math.abs(x - eyeX) <= 2 && Math.abs(y - eyeY) <= 1) return; // not across the eye
    let near = false;
    for (let dy = -1; dy <= 1 && !near; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if ((dx || dy) && fur(x + dx, y + dy) && onEdge(x + dx, y + dy)) { near = true; break; }
    if (near) pipe.push([x, y]);
  });
  for (const [x, y] of pipe) b.set(x, y, ICE, 'icing');
  // icing cuffs round the feet
  const fy = box.feet - 2; const cuffs = [];
  b.each((x, y) => { if (y === fy && b.tag(x, y) === 'dark') cuffs.push(x); });
  for (const x of cuffs) b.set(x, fy, ICE, 'icing');
  if (!hd) return;
  // an icing smile (and an icing eyebrow) on the face
  if (hd.pose) {
    const y = Math.round(hd.y + hd.r * 0.68);
    for (const [dx, dy] of [[-2, 0], [-1, 1], [0, 1], [1, 1], [2, 0]]) b.set(Math.round(hd.x) + dx, y + dy, ICE, 'icing');
    for (const s of [-1, 1]) b.set(Math.round(hd.x + s * hd.r * 0.62), Math.round(hd.y + hd.r * 0.35), '#ffa8c5', 'icing');
  } else {
    const y = Math.round(hd.y + hd.r * 0.6);
    for (const [dx, dy] of [[-1, 0], [0, 1], [1, 1]]) b.set(Math.round(hd.x - hd.r * 0.7) + dx, y + dy, ICE, 'icing');
    b.set(Math.round(hd.x + hd.r * 0.05), Math.round(hd.y + hd.r * 0.3), '#ffa8c5', 'icing');
  }
}

/** A porcupine's coat of quills: a dark cape over the back, spiky round the edge with pale tips, flowing back. */
function quillCoat(b, look, B, frame) {
  const tip = look.quillTip || '#f1e3c8'; const mid = look.quillMid || '#8a7462';
  const cx = B.x + (B.upright ? B.rx * 0.4 : B.peek ? 0 : B.rx * 0.1); const cy = B.y - (B.upright ? B.ry * 0.05 : B.peek ? 0 : B.ry * 0.32);
  const rx = B.rx * (B.upright || B.peek ? 0.9 : 1.0); const ry = B.ry * (B.upright || B.peek ? 1.0 : 1.08);
  ell(b, cx, cy, rx, ry, 'dark');
  const [a0, a1, sw] = B.peek ? [Math.PI * 0.9, Math.PI * 2.1, 0] : B.upright ? [Math.PI * 1.45, Math.PI * 2.45, 0.5] : [Math.PI * 1.05, Math.PI * 2.2, 0.62];
  const n = Math.round(((a1 - a0) * (rx + ry)) / 2 / 1.6);
  for (let i = 0; i <= n; i += 1) {
    const phi = a0 + ((a1 - a0) * i) / n + (frame === 'walk' ? 0.04 : 0);
    const c = Math.cos(phi); const s = Math.sin(phi);
    let nx = c / rx; let ny = s / ry; const m = Math.hypot(nx, ny); nx /= m; ny /= m;
    const dx = nx * Math.cos(sw) - ny * Math.sin(sw); const dy = nx * Math.sin(sw) + ny * Math.cos(sw);
    const f = i / n; const len = (i % 2 ? 2.5 : 4) * (B.peek ? 0.55 + 0.6 * Math.sin(Math.PI * f) : 0.6 + 0.6 * Math.sin(Math.PI * Math.min(1, 0.15 + f)));
    const x0 = cx + c * (rx - 1.5); const y0 = cy + s * (ry - 1.5);
    line(x0, y0, x0 + dx * (len + 1.5), y0 + dy * (len + 1.5), (x, y, t) => b.set(x, y, t > 0.7 ? tip : 'dark', t > 0.7 ? 'quill' : 'dark'));
  }
  // streaks of lighter quills on the cape, flowing back
  for (let k = 0; k < 9; k += 1) {
    const u = -0.7 + (k % 5) * 0.34 + (k > 4 ? 0.17 : 0); const v = k > 4 ? -0.15 : -0.55;
    const x0 = cx + u * rx; const y0 = cy + v * ry * Math.sqrt(Math.max(0, 1 - u * u));
    if (b.tag(Math.round(x0), Math.round(y0)) !== 'dark') continue;
    line(x0, y0, x0 + 3.2, y0 + 1.4 + u, (x, y) => { if (b.tag(x, y) === 'dark') b.set(x, y, mid, 'quill2'); });
  }
}

/**
 * A garland of popcorn and cranberries draped over the quills in swags: 2 x 2 beads, white
 * popcorn and red cranberries (every third), each ringed in dark so they read as beads even small.
 */
function garland(b, look, frame) {
  const B = b.body; const L = look.len;
  const POP = ['#ffffff', '#ffffff', '#fff4d6', '#e9d6a8']; const CRAN = ['#ff8787', '#e03131', '#e03131', '#a61e1e']; // top left, top right, bottom left, bottom right
  const RING = '#24170f';
  const swags = B.upright ? 1 : 2;
  const xa = B.upright ? B.x - B.rx * 0.2 : B.peek ? B.x - B.rx * 0.82 : B.x - B.rx * 0.6;
  const xb = B.upright ? B.x + B.rx * 1.3 : B.peek ? B.x + B.rx * 0.82 : B.x + B.rx * 0.85;
  const beads = [];
  let i = 0;
  if (B.peek) { // peeking out: the garland wound round its crown of quills, over the head
    const rx = B.rx * 0.72; const ry = B.ry * 0.8; const n = Math.max(3, Math.round((Math.PI * 0.8 * (rx + ry)) / 2 / 3));
    for (let k = 0; k <= n; k += 1) { const a = Math.PI * (1.1 + (0.8 * k) / n); beads.push([Math.round(B.x + Math.cos(a) * rx - 0.5), Math.round(B.y + Math.sin(a) * ry - 0.5), k % 3 === 1]); }
  } else for (let x = Math.round(xa); x <= xb - 1; x += 3) {
    const u = (x - xa) / (xb - xa);
    const k = (u * swags) % 1;
    const top = B.upright ? B.y - B.ry * 0.55 + u * B.ry * 0.5
      : B.peek ? B.y - B.ry * 0.62 * Math.sqrt(Math.max(0, 1 - ((x - B.x) / (B.rx * 0.95)) ** 2))
        : B.y - B.ry * Math.sqrt(Math.max(0, 1 - ((x - B.x) / (B.rx * 1.05)) ** 2)) - L * 0.07;
    const y = Math.round(top + Math.sin(k * Math.PI) * L * 0.11 + (frame === 'walk' && k > 0.5 ? 1 : 0));
    beads.push([x, y, i % 3 === 2]);
    i += 1;
  }
  const mine = new Set(beads.flatMap(([x, y]) => [`${x},${y}`, `${x + 1},${y}`, `${x},${y + 1}`, `${x + 1},${y + 1}`]));
  // the dark ring round each bead, over the coat (where a bead sticks out, the outline does it)
  for (const [x, y] of beads) for (let dy = -1; dy <= 2; dy += 1) for (let dx = -1; dx <= 2; dx += 1) {
    if (mine.has(`${x + dx},${y + dy}`) || !b.get(x + dx, y + dy)) continue;
    b.set(x + dx, y + dy, RING, 'string');
  }
  for (const [x, y, cran] of beads) {
    const c = cran ? CRAN : POP; const t = cran ? 'cran' : 'pop';
    b.set(x, y, c[0], t); b.set(x + 1, y, c[1], t); b.set(x, y + 1, c[2], t); b.set(x + 1, y + 1, c[3], t);
  }
}

/** Patches of a second color over the shoulder and hip (the Christmas iguana's green on red). */
function patches(b, look) {
  const B = b.body; const c = ramp(look.accent);
  for (const [fx, fy, w, h] of [[-0.55, -0.2, 4, 2], [-0.4, 0.4, 3, 2], [0.35, -0.1, 4, 2], [0.62, 0.5, 2, 1]]) {
    const x0 = Math.round(B.x + fx * B.rx); const y0 = Math.round(B.y + fy * B.ry);
    for (let j = 0; j < h; j += 1) for (let i = 0; i < w - (j && i === 0 ? 1 : 0); i += 1) if (b.tag(x0 + i + j, y0 + j) === 'fur') b.set(x0 + i + j, y0 + j, j ? c[2] : c[3], 'patch');
  }
}

/** A salty sneeze (marine iguanas sneeze out the salt from the sea water). */
function sneeze(hd, after) {
  const rows = ['.w..w..', 'w.wwb.w', '.wwbw..', 'w.bw.w.', '..w....'];
  const X = Math.round(hd.x - hd.r * 1.15) - rows[0].length; const Y = Math.round(hd.y - 3);
  rows.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) if (r[i] !== '.') after.push([X + i, Y + j, r[i] === 'w' ? '#ffffff' : '#d0ebff']); });
}

/** A red collar with a golden jingle bell. */
function bellCollar(b, look) {
  const n = b.neck; let low = null; let last = null;
  line(n.x0, n.y0, n.x1, n.y1, (x, y, t) => {
    if (t < 0.5 || t > 0.66 || last === y) return; last = y;
    const a = x - Math.floor(n.w / 2);
    for (let i = 0; i < n.w; i += 1) b.set(a + i, y, i === 0 ? RED[4] : i === n.w - 1 ? RED[2] : RED[3], 'collar');
    if (!low || y >= low[1]) low = [a + Math.floor(n.w / 2) - 1, y];
  });
  if (!low) return;
  const big = n.w >= 7;
  spr(b, low[0] - (big ? 1 : 0), low[1] + 1, big ? ['.lm.', 'lmmd', 'mmdd', '.kk.'] : ['lm.', 'mmd', '.k.'], { l: GOLD[5], m: GOLD[3], d: GOLD[2], k: GOLD[0] }, 'bell');
}

/** Stardust streaming out behind a flying reindeer. */
function stardust(b, look, frame, after) {
  const B = b.body; const L = look.len;
  const x0 = B.x + B.rx * 0.7; const y0 = B.y - B.ry * 0.1; const span = L * 1.15; const ph = frame === 'walk' ? 1 : 0;
  for (let x = Math.round(x0); x < x0 + span; x += 1) {
    const u = (x - x0) / span;
    const yc = y0 - u * L * 0.18 + Math.sin(u * 6 + ph) * 1.2;
    const spread = 1 + u * L * 0.1;
    for (let y = Math.floor(yc - spread); y <= yc + spread; y += 1) {
      const h = hash(x, y, ph + 7);
      const core = Math.abs(y - yc) < 0.8 + u;
      if (h < (core ? 0.75 : 0.32) * (1 - u * 0.85)) after.push([x, y, core && h < 0.3 ? '#ffd43b' : h < 0.12 ? '#ffffff' : '#ffe8a3']);
    }
  }
  // a few twinkles in the trail
  for (let k = 0; k < 3; k += 1) {
    const sx = Math.round(x0 + span * (0.25 + k * 0.27)); const sy = Math.round(y0 - (0.25 + k * 0.27) * L * 0.18 + (k % 2 ? -4 : 4) + ph);
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) after.push([sx + dx, sy + dy, dx || dy ? '#fff3bf' : '#ffffff']);
  }
}

/** Standing still, the stardust it brought settles round it: a glittering drift at its hooves and a few twinkles. */
function stardustSettling(b, look, frame, box, after) {
  const L = look.len; const feet = box.feet ?? 0;
  let x0 = Infinity; let x1 = -Infinity;
  b.each((x, y) => { if (b.get(x, y) && y >= feet - 1) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); } });
  if (!Number.isFinite(x0)) return;
  // glitter on the ground round the hooves
  for (let x = x0 - 4; x <= x1 + 6; x += 1) for (let y = feet - 1; y <= feet + 1; y += 1) {
    const h = hash(x, y, 31);
    if (h < (y === feet + 1 ? 0.3 : 0.18)) after.push([x, y, h < 0.07 ? '#ffffff' : h < 0.17 ? '#ffd43b' : '#ffe8a3']);
  }
  // specks still drifting down, and twinkles
  const top = box.eye ? box.eye[1] : feet - L * 0.8;
  for (let k = 0; k < 14; k += 1) {
    const x = Math.round(x0 - 3 + hash(k, 1, 33) * (x1 - x0 + 8)); const y = Math.round(top + hash(k, 2, 33) * (feet - top));
    if (!b.get(x, y)) after.push([x, y, k % 3 ? '#ffe8a3' : '#ffffff']);
  }
  const ph = frame === 'pose' ? 1 : 0;
  for (let k = 0; k < 2; k += 1) {
    const sx = Math.round(k ? x1 + 3 : x0 - 2); const sy = Math.round(feet - L * (0.25 + 0.2 * ((k + ph) % 2)));
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (!b.get(sx + dx, sy + dy)) after.push([sx + dx, sy + dy, dx || dy ? '#fff3bf' : '#ffffff']);
  }
}

/** Little star glints at the tips of golden antlers. */
function twinkleTips(b, look, frame, after) {
  const tips = [];
  b.each((x, y) => { if (b.tag(x, y) === 'horn' && !b.get(x, y - 1) && !b.get(x - 1, y) && !b.get(x + 1, y)) tips.push([x, y]); });
  tips.sort((p, q) => p[1] - q[1]);
  tips.slice(0, frame === 'pose' ? 3 : 2).forEach(([x, y], i) => {
    if ((i + ({ walk: 1, fly: 1 }[frame] || 0)) % 2 && frame !== 'pose') return;
    for (const [dx, dy] of [[0, -1], [-1, -2], [1, -2], [0, -3]]) after.push([x + dx, y + dy, dy === -2 && dx === 0 ? '#ffffff' : '#fff3bf']);
    after.push([x, y - 2, '#ffffff']);
  });
}

/** A Christmas bauble the hermit crab wears for a shell: shiny glass, a gold band, a gold cap. */
function bauble(b, look, cx, cy, R, frame) {
  const rp = ramp(look.bauble || '#e03131', 3, 2);
  b.fill(Math.floor(cx - R - 1), Math.floor(cy - R - 1), Math.ceil(R * 2 + 3), Math.ceil(R * 2 + 3), (x, y) => {
    if (!inEll(x, y, cx, cy, R, R)) return null;
    const dx = (x + 0.5 - cx) / R; const dy = (y + 0.5 - cy) / R; const dz = Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy));
    const lit = -dx * 0.4 - dy * 0.55 + dz * 0.7; // light from the top left
    if (dz < 0.45 && dx > 0.05 && dy > 0.2) return rp[2]; // the rim in shadow, then a little light bounced up from the sand
    return lit > 0.92 ? rp[4] : lit > 0.45 ? rp[3] : lit > 0.05 ? rp[2] : rp[1];
  }, 'glass');
  // a soft reflected light along the lower right rim
  for (let a = 0.35; a < 1.1; a += 0.1) b.set(Math.round(cx + Math.cos(a) * (R - 1.6)), Math.round(cy + Math.sin(a) * (R - 1.6)), rp[3], 'glass');
  // the gold band round the middle, curving with the glass
  for (let x = Math.ceil(cx - R); x <= cx + R; x += 1) {
    const u = (x + 0.5 - cx) / R; if (Math.abs(u) > 0.96) continue;
    const y = Math.round(cy + 0.3 + (1 - u * u) * R * 0.14);
    if (b.tag(x, y) !== 'glass') continue;
    b.set(x, y, u < -0.2 ? GOLD[4] : u > 0.55 ? GOLD[2] : GOLD[3], 'gold');
    if (b.tag(x, y + 1) === 'glass') b.set(x, y + 1, u > 0.4 ? GOLD[1] : GOLD[2], 'gold');
  }
  // a window glint
  const gx = Math.round(cx - R * 0.45); const gy = Math.round(cy - R * 0.5);
  b.set(gx, gy, '#ffffff', 'glass'); b.set(gx + 1, gy, '#ffffff', 'glass'); b.set(gx, gy + 1, '#ffffff', 'glass'); b.set(gx + 2, gy - 1, rp[5], 'glass'); b.set(gx - 1, gy + 2, rp[5], 'glass');
  // the gold cap and its hanging loop, tipped back
  const capX = Math.round(cx + R * 0.25); const capY = Math.round(cy - R - 1);
  spr(b, capX - 2, capY - 3, ['.kk..', 'k..k.', 'lmmmd', 'lmmdd'], { k: GOLD[2], l: GOLD[4], m: GOLD[3], d: GOLD[1] }, 'gold');
}

/** Christmas tree worms: two spiral crowns, like little Christmas trees, out of a tube in the coral. */
PLANS.treeworm = function treeworm(b, look, frame) {
  const L = look.len;
  const bx = L * 0.6; const base = Math.round(L * 1.0);
  const out = frame === 'peek' ? 0.45 : 1;
  const twist = { walk: 1, fly: 2 }[frame] || 0;
  // the lump of brain coral it lives in
  const R = L * 0.4; const ch = L * 0.2;
  for (let x = -Math.ceil(R); x <= Math.ceil(R); x += 1) {
    const f = Math.sqrt(Math.max(0, 1 - ((x + 0.5) / R) ** 2)); const h = Math.round(ch * f);
    for (let y = -h; y <= 1; y += 1) b.set(Math.round(bx + x), base + 2 + y, 'shell', 'shell');
  }
  for (const [gy, ph] of [[0.4, 0], [0.75, 2]]) for (let x = -Math.round(R) + 2; x < R - 2; x += 1) {
    const X = Math.round(bx + x); const Y = base + 2 - Math.round(ch * (1 - gy)) + Math.round(Math.sin(x * 0.85 + ph) * 1.1);
    if (b.tag(X, Y) === 'shell' && b.tag(X, Y - 1) === 'shell') px(b, X, Y, 'dark');
  }
  // the tube, and the worm's face peeking out of it
  b.rect(Math.round(bx - L * 0.14), base - 3, Math.round(L * 0.28) + 1, 4, 'belly', 'belly');
  // the two crowns: spiral cones in tiers
  const H = Math.round(L * 0.6 * out); const W = L * 0.32;
  const cols = [look.fur, look.accent || look.fur];
  const tips = [];
  for (const [i, s] of [-1, 1].entries()) {
    const cx = bx + s * L * 0.15; const top = base - 4 - H; const rp = ramp(cols[i], 3, 2);
    for (let k = 0; k <= H; k += 1) {
      const t = k / H; const tier = k % 3;
      const half = 0.5 + t * (W / 2 - 0.5) + (tier === 2 && k > 2 ? 0.9 : 0);
      const a = Math.round(cx - half); const z = Math.round(cx + half);
      for (let x = a; x <= z; x += 1) {
        // tiers like a little fir tree (light on top, dark under each), and a pale stripe winding up round them: the spiral
        const wind = ((x - a) + k + twist * 2 + i * 2) % 6 === 0;
        const col = wind ? rp[5] : tier === 2 ? (x >= z - 1 ? rp[1] : rp[2]) : tier === 0 ? (x <= a + 1 ? rp[5] : rp[4]) : x >= z ? rp[2] : rp[3];
        b.set(x, top + k, col, 'plume');
      }
    }
    tips.push([Math.round(cx), top - 1]);
  }
  // little gold stars on top of the crowns
  for (const [tx, ty] of tips) spr(b, tx - 1, ty - 2, ['.l.', 'lmd', '.d.'], { l: GOLD[5], m: GOLD[3], d: GOLD[2] }, 'star');
  // the worm itself, peeking out of the tube under its crowns
  const pose = frame === 'pose';
  const ex = Math.round(bx); const ey = base - 1;
  const look2 = frame === 'walk' ? 1 : frame === 'fly' ? -1 : 0; // it looks about
  for (const d of [-2, 1]) { b.set(ex + d + look2, ey, INK, 'eye'); b.set(ex + d + look2, ey - 1, INK, 'eye'); if (pose) b.set(ex + d, ey - 1, '#ffffff', 'shine'); }
  if (pose) { b.set(ex - 1, ey + 1, '#e8590c', 'mouth'); b.set(ex, ey + 1, '#e8590c', 'mouth'); }
  return { feet: base + 3, eye: [ex, ey] };
};

/** A yeti: upright and shaggy, long arms, big flat feet, a blue face. Waves when it poses. */
PLANS.yeti = function yeti(b, look, frame) {
  const L = look.len;
  const bx = L * 0.8; const by = L * 1.05;
  const bw = L * 0.27; const bh = L * 0.31;
  const feet = Math.round(by + bh + L * 0.13);
  const hr = L * 0.21;
  const pose = frame === 'pose'; const peek = frame === 'peek'; const front = pose || peek;
  const hx = bx - (front ? 0 : L * 0.06); const hy = by - bh - hr * 0.45;
  const face = look.face || '#8fa2e6'; const fr = ramp(face, 3, 2);
  const aw = Math.max(3, Math.round(L * 0.1));
  const mitt = (x, y) => ell(b, x, y, L * 0.065, L * 0.06, 'mitt', fr[2]);
  if (!peek) {
    const sw = frame === 'walk' ? 2 : 0;
    for (const [i, s] of [[0, -1], [1, 1]]) {
      const lx = bx + s * bw * 0.45 + (i ? -sw : sw);
      thick(b, Math.round(lx), Math.round(by + bh * 0.4), Math.round(lx), feet - 1, Math.max(3, Math.round(L * 0.13)), i && !front ? 'dark' : 'fur');
      ell(b, lx - (front ? 0 : L * 0.05), feet - 1, L * 0.11, L * 0.05, 'sole', fr[3]);
    }
    // arms behind the body (side on, the far arm; posing, the waving arm goes up)
    const arm = (sx, sy, ex, ey, tag) => {
      if (tag === 'fur') thick(b, Math.round(sx) + 1, Math.round(sy) + 1, Math.round(ex) + 1, Math.round(ey) + 1, aw, 'dark'); // a shadow down its back edge, so a white arm shows on a white body
      thick(b, Math.round(sx), Math.round(sy), Math.round(ex), Math.round(ey), aw, tag); mitt(ex, ey + 1);
    };
    const up = frame === 'fly';
    if (front) {
      arm(bx - bw * 0.75, by - bh * 0.45, bx - bw * 1.3, by - bh * (pose ? 1.45 : 0.2), 'fur');
      arm(bx + bw * 0.75, by - bh * 0.45, bx + bw * 1.15, by + bh * 0.45, 'fur');
    } else if (up) {
      arm(bx + bw * 0.2, by - bh * 0.5, bx + bw * 0.7, by - bh * 1.6, 'dark');
    } else arm(bx + bw * 0.25, by - bh * 0.5, bx + bw * 0.6 - sw, by + bh * 0.45, 'dark');
    ell(b, bx, by, bw, bh, 'fur');
    // shaggy: tufts hanging off the bottom edge and the sides
    for (let a = 0.2; a < Math.PI - 0.2; a += 0.3) { const x = Math.round(bx + Math.cos(a) * bw * 0.95); const y = Math.round(by + Math.sin(a) * bh); px(b, x, y + 1, 'fur'); if (Math.round(a * 10) % 2) px(b, x, y + 2, 'fur'); }
    for (const s of [-1, 1]) for (let k = 0; k < 3; k += 1) px(b, Math.round(bx + s * (bw + 1)), Math.round(by - bh * 0.2 + k * 3), 'fur');
    if (!front) {
      if (up) arm(bx - bw * 0.3, by - bh * 0.5, bx - bw * 0.75, by - bh * 1.65, 'fur');
      else arm(bx - bw * 0.3, by - bh * 0.45, bx - bw * 0.8 + sw, by + bh * 0.4, 'fur');
    }
    if (look.belly) ell(b, bx - (front ? 0 : bw * 0.2), by + bh * 0.15, bw * 0.55, bh * 0.55, 'belly');
  } else {
    ell(b, bx, hy + hr * 1.7, bw * 0.95, hr * 1.0, 'fur'); // shoulders
  }
  // the head, with a shaggy fringe
  ell(b, hx, hy, hr * 1.05, hr * 0.95, 'fur');
  for (const s of [-1, 1]) { px(b, Math.round(hx + s * hr * 1.1), Math.round(hy + hr * 0.3), 'fur'); px(b, Math.round(hx + s * hr * 1.05), Math.round(hy + hr * 0.6), 'fur'); }
  let eye;
  if (front) {
    ell(b, hx, hy + hr * 0.18, hr * 0.72, hr * 0.58, 'face', fr[3]);
    for (let x = -1; x <= 1; x += 1) b.set(Math.round(hx + x), Math.round(hy - hr * 0.42), 'fur', 'fur'); // a fringe of fur over the face
    for (const s of [-1, 1]) { const ex = Math.round(hx + s * hr * 0.36) - (s < 0 ? 1 : 0); b.set(ex, Math.round(hy), INK, 'eye'); b.set(ex, Math.round(hy) - 1, INK, 'eye'); b.set(ex, Math.round(hy) - 1, '#ffffff', 'shine'); }
    b.set(Math.round(hx) - 1, Math.round(hy + hr * 0.2), fr[0], 'nose'); b.set(Math.round(hx), Math.round(hy + hr * 0.2), fr[0], 'nose');
    const my = Math.round(hy + hr * 0.5);
    for (const [dx, dy] of [[-2, 0], [-1, 1], [0, 1], [1, 1], [2, 0]]) b.set(Math.round(hx) + dx - 1 + 1, my + dy, INK, 'mouth');
    b.set(Math.round(hx) - 1, my + 2, '#ffffff', 'tooth'); b.set(Math.round(hx) + 1, my + 2, '#ffffff', 'tooth');
    eye = [Math.round(hx), Math.round(hy)];
  } else {
    ell(b, hx - hr * 0.5, hy + hr * 0.2, hr * 0.62, hr * 0.55, 'face', fr[3]);
    const ex = Math.round(hx - hr * 0.62); const ey = Math.round(hy);
    b.set(ex, ey, INK, 'eye'); b.set(ex, ey - 1, INK, 'eye'); b.set(ex, ey - 1, '#ffffff', 'shine');
    b.set(ex - 1, ey - 2, 'fur', 'fur'); b.set(ex, ey - 2, 'fur', 'fur'); b.set(ex + 1, ey - 2, 'fur', 'fur'); // shaggy brow
    b.set(Math.round(hx - hr * 1.08), Math.round(hy + hr * 0.15), fr[0], 'nose');
    b.set(Math.round(hx - hr * 0.95), Math.round(hy + hr * 0.55), INK, 'mouth'); b.set(Math.round(hx - hr * 0.75), Math.round(hy + hr * 0.6), INK, 'mouth');
    eye = [ex, ey];
  }
  b.hd = { x: hx, y: hy, r: hr, ry: hr * 0.95, pose: front };
  b.neck = { x0: hx + (front ? 0 : hr * 0.15), y0: hy + hr * 1.35, x1: hx, y1: hy + hr * 0.55, w: Math.round(hr * 1.8), tm: 0.55, hang: front, endLen: peek ? 2 : null };
  b.body = peek ? null : { x: bx, y: by, rx: bw, ry: bh };
  return { feet: peek ? Math.round(hy + hr * 2.6) : feet, eye };
};

// ---------- Buccaneer Bay's animals: birds, lizards, a monkey and a whale modelled in the round ----------
// These are built from lit balls and tubes (orb, tube) like the four-legged plan. A part is either a
// tag of the look ('fur', 'belly', 'dark', 'accent', 'shag') or a color of its own ('#...').
const toneAt = (sh, v) => sh[v > 0.88 ? 5 : v > 0.68 ? 4 : v > 0.26 ? 3 : v > -0.1 ? 2 : v > -0.45 ? 1 : 0];
const shadeMemo = new Map();
const shadesFor = (hex) => { if (!shadeMemo.has(hex)) shadeMemo.set(hex, shadesOf(hex)); return shadeMemo.get(hex); };
const partPx = (b, x, y, part, v) => { if (part[0] === '#') { b.set(x, y, toneAt(shadesFor(part), v), 'part'); setLit(b, x, y, v); } else litPx(b, x, y, part, v); };
const startForm = (b) => { b.lit = new Float32Array(b.W * b.H).fill(NaN); };
/** A lit ball (an egg when rx and ry differ), turned by rot; fn(u, v) may pick another part for a cell (u: -1 front to 1 back, v: -1 top to 1 bottom). */
function orb(b, cx, cy, rx, ry, part, { bias = 0, rot = 0, fn = null } = {}) {
  const R = Math.max(rx, ry) + 1; const co = Math.cos(rot); const si = Math.sin(rot);
  for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R); y += 1) for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x += 1) {
    const dx = x + 0.5 - cx; const dy = y + 0.5 - cy; const u = (dx * co + dy * si) / rx; const v = (dy * co - dx * si) / ry; const d = u * u + v * v;
    if (d > 1) continue;
    const nx = u / rx; const ny = v / ry; const k = Math.sqrt(d) / Math.max(1e-6, Math.hypot(nx, ny));
    partPx(b, x, y, (fn && fn(u, v, x, y)) || part, lightOf((nx * co - ny * si) * k, (ny * co + nx * si) * k, Math.sqrt(1 - d)) + bias);
  }
}
/** A lit tube through points [x, y, r]: limbs, necks and tails. fn(t) may pick another part along it (t: 0 to 1). */
function tube(b, pts, part, { bias = 0, fn = null } = {}) {
  const at = []; let total = 0;
  for (let i = 1; i < pts.length; i += 1) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  let run = 0;
  for (let i = 1; i < pts.length; i += 1) {
    const [x0, y0, r0] = pts[i - 1]; const [x1, y1, r1] = pts[i]; const d = Math.hypot(x1 - x0, y1 - y0); const n = Math.max(1, Math.ceil(d * 1.5));
    for (let k = 0; k <= n; k += 1) at.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, r0 + ((r1 - r0) * k) / n, (run + (d * k) / n) / (total || 1)]);
    run += d;
  }
  const got = new Map();
  for (const [x, y, r, t] of at) {
    const R = Math.max(0.5, r);
    for (let yy = Math.floor(y - R); yy <= Math.ceil(y + R); yy += 1) for (let xx = Math.floor(x - R); xx <= Math.ceil(x + R); xx += 1) {
      const dx = xx + 0.5 - x; const dy = yy + 0.5 - y; const q = (dx * dx + dy * dy) / (R * R); if (q > 1) continue;
      const key = `${xx},${yy}`; const old = got.get(key); if (!old || q < old[2]) got.set(key, [xx, yy, q, lightOf(dx / R, dy / R, Math.sqrt(1 - q)), t]);
    }
  }
  for (const [x, y, , v, t] of got.values()) partPx(b, x, y, (fn && fn(t, x, y)) || part, v + bias);
}
/** A smooth curve through a few points (for tails and necks). */
const curve = (pts, n = 6) => {
  const out = []; const P = (i) => pts[clamp(i, 0, pts.length - 1)];
  for (let i = 0; i < pts.length - 1; i += 1) for (let k = 0; k < n; k += 1) {
    const t = k / n; const [a, p, q, z] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
    out.push(p.map((_, j) => 0.5 * (2 * p[j] + (q[j] - a[j]) * t + (2 * a[j] - 5 * p[j] + 4 * q[j] - z[j]) * t * t + (3 * p[j] - a[j] - 3 * q[j] + z[j]) * t * t * t)));
  }
  out.push(pts[pts.length - 1]); return out;
};
/** One eye, big enough to read: a colored ring if the animal has one, a dark middle and a shine. */
function formEye(b, x, y, look, big) {
  x = Math.round(x); y = Math.round(y);
  if (look.eye && big) { b.rect(x - 1, y - 1, 3, 3, look.eye, 'eye'); b.rect(x - 1, y, 2, 1, INK, 'eye'); b.rect(x, y - 1, 1, 2, INK, 'eye'); b.set(x - 1, y - 1, '#ffffff', 'shine'); return; }
  b.rect(x - 1, y - 1, 2, 2, INK, 'eye'); b.set(x - 1, y - 1, '#ffffff', 'shine');
  if (look.eyeRing) for (const [i, j] of [[-2, -1], [-2, 0], [1, -1], [1, 0], [-1, -2], [0, -2], [-1, 1], [0, 1]]) b.set(x + i, y + j, look.eyeRing, 'eye');
}

// how each bird's head is painted: (u, v) from -1 (front, top) to 1 (back, bottom); turned to you, u runs both ways from the middle
const BIRD_HEADS = {
  bananaquit: (u, v) => (v > -0.42 && v < -0.02 && u > -0.75 ? '#fff6e4' : v > 0.42 && u < 0.35 ? '#a8a4ac' : null),
  parrot: (u, v) => (v > 0.12 && u < 0.4 ? '#f0707c' : u < -0.05 && v < 0.12 ? '#fff6ec' : null),
  tody: (u, v) => (v > 0.4 && u < 0.5 ? '#e83e44' : v > 0.05 && v <= 0.4 && u > 0.05 && u < 0.8 ? '#5cb4e8' : u < -0.6 && v > -0.35 ? '#f4dc50' : null),
  tropic: (u, v) => (v > -0.3 && v < 0.12 && u > -0.7 ? '#2a2636' : null),
  heron: (u, v) => (v < -0.5 ? '#f8ecb4' : v > -0.02 && v < 0.5 && u > -0.45 ? '#f6f2ea' : null),
  booby: (u) => (u < -0.62 ? '#e8d890' : null),
  crest: (u, v) => (v > 0.45 ? '#8a9290' : null),
  nighthawk: (u, v) => (v > 0.5 ? '#f4ead8' : null),
};

/**
 * A bird in the round (look.form: true on the 'bird' and 'wader' plans). look: tilt (how upright it
 * sits), fat, headR, neck (a heron's, as a share of len), legs, feet, head (BIRD_HEADS), beak, beak2 (the
 * lower half), billKind 'curve' | 'spear' | 'flat' | 'hook' | 'needle' | 'tiny', tail 'short' | 'long' |
 * 'streamer' | 'notch', wing (its color), wingTip, wingBar, span (how long its wings are), crest, rump, flank.
 */
function formBird(b, look, frame) {
  startForm(b);
  const L = look.len; const fly = frame === 'fly' || (frame === 'walk' && !look.runs); const pose = frame === 'pose';
  const bx = L * 0.95; const by = L * 1.05; const th = fly ? 0.12 : look.tilt ?? 0.75;
  const a = L * (look.body ?? 0.3); const c = L * (look.fat ?? 0.19); const r = L * (look.headR ?? 0.17);
  const co = Math.cos(th); const si = Math.sin(th); // along the body, from the tail up to the head: (-co, -si)
  const on = (t, s = 0) => [bx + co * t * a - si * s * c, by + si * t * a + co * s * c]; // t: -1 chest, 1 rump; s: -1 back, 1 belly
  const wing = look.wing || 'fur'; const tip = look.wingTip || 'dark';
  const legLen = fly ? 0 : L * (look.legs ?? 0.15); const feet = Math.round(by + c * 0.8 + si * a * 0.35 + legLen);
  // a wing in the air: a long blade from the shoulder, its flight feathers along the back edge
  const airWing = (far) => {
    const up = frame === 'fly' ? -1 : 0.72; const S = L * (look.span ?? 0.72); const [x, y] = on(-0.35, -0.5); const o = far ? -L * 0.07 : 0; const chord = L * (look.chord ?? 0.3);
    const root = [x + o, y]; const back = [x + o + chord, y + L * 0.05]; const el = [x + o + S * 0.12, y + up * S * 0.55]; const end = [x + o + S * 0.5, y + up * S]; const mid = [x + o + chord + S * 0.16, y + up * S * 0.5];
    fillPoly([root, el, end, mid, back], (X, Y) => {
      const t = clamp((Y + 0.5 - y) / (up * S), 0, 1); const lead = t < 0.55 ? root[0] + (el[0] - root[0]) * (t / 0.55) : el[0] + (end[0] - el[0]) * ((t - 0.55) / 0.45);
      const w = clamp((X + 0.5 - lead) / (chord * (1 - t * 0.6)), 0, 1);
      const feather = w > 0.42 && (Math.round(X * 0.7 - up * Y * 0.55 + 64) % 3 === 0);
      const part = look.wingBar && t > 0.6 && t < 0.72 ? look.wingBar : t > 0.72 || w > 0.8 ? tip : wing;
      partPx(b, X, Y, part, (w < 0.2 ? 0.8 : w < 0.5 ? 0.45 : 0.2) - (feather ? 0.45 : 0) - (far ? 0.5 : 0) + (up > 0 ? -0.1 : 0.05));
    });
  };
  if (fly) airWing(true);
  // the tail
  { const [tx, ty] = on(0.85, -0.1); const kind = look.tail || 'short'; const D = L * (kind === 'long' ? 0.42 : kind === 'notch' ? 0.34 : 0.24);
    const dx = fly ? 0.99 : Math.cos(Math.min(1.15, th * 1.1)); const dy = fly ? 0.1 : Math.sin(Math.min(1.15, th * 1.1));
    tube(b, [[tx - dx * 2, ty - dy * 2, c * 0.55], [tx + dx * D, ty + dy * D, c * (look.tailW ?? 0.34)]], look.tailCol || wing, { bias: -0.12, fn: (t) => (look.tailEnd && t > 0.72 ? look.tailEnd : null) });
    if (kind === 'streamer') for (const s of [0, 1]) { // two long white feathers, streaming out behind
      const q = L * (s ? 1.02 : 1.2); const x0 = tx + dx * D * 0.7; const y0 = ty + dy * D * 0.7 + s * 2;
      for (let k = 0; k <= q; k += 1) { const t = k / q; const w = fly ? Math.sin(t * 4 + (frame === 'fly' ? 0 : 2)) * L * 0.06 : t * t * L * 0.34; b.set(Math.round(x0 + k * (fly ? 0.98 : 0.8)), Math.round(y0 + (fly ? w + s * t * 4 : k * 0.34 - w + s * t * 3)), t > 0.6 ? '#ffffff' : '#eef1f6', 'plume'); }
    } }
  // the legs
  if (!fly) {
    const col = look.feet || '#4a3a3a'; const step = frame === 'walk' ? L * 0.1 : 0; const lw = L > 30 && !look.neck ? 2 : 1; const long = legLen > L * 0.3;
    for (const [i, s] of [[0, 1], [1, -1]]) {
      const [x, y] = on(0.12 - i * 0.22, 0.6); const X = Math.round(bx - L * 0.03) + (i ? -1 : 1) * Math.max(2, L * 0.065) + s * step; const f = Math.round(X); const kn = long ? (y + feet) / 2 : null; const cc = i ? col : mix(col, '#2b1d44', 0.3);
      line(Math.round((x + X) / 2), Math.round(y), long ? Math.round(X + 1) : f, long ? Math.round(kn) : feet, (p, q) => b.rect(p, q, lw, 1, cc, 'leg'));
      if (long) line(Math.round(X + 1), Math.round(kn), f, feet, (p, q) => b.rect(p, q, lw, 1, cc, 'leg'));
      const toe = Math.max(2, Math.round(L * (look.toe ?? 0.08))); b.rect(f - toe, feet, toe + lw + 1, look.web ? 2 : 1, cc, 'leg');
    }
  }
  // the body: its back in the coat's color, a pale front
  orb(b, bx, by, a * 1.12, c * 1.08, 'fur', { rot: th, fn: (u, v) => (look.belly && v > (look.bib ?? 0.02) - u * 0.12 ? (look.flank && u > -0.1 && v < 0.55 ? look.flank : 'belly') : look.rump && u > 0.55 && v < 0.1 ? look.rump : null) });
  if (look.scallop) b.each((x, y) => { if (b.tag(x, y) === 'fur' && (x + (Math.floor(y / 3) % 2) * 2) % 4 === 0 && y % 3 === 0) litPx(b, x, y, 'fur', -0.05); });
  if (look.streaks) b.each((x, y) => { if (b.tag(x, y) === 'belly' && (x * 2 + y) % 5 === 0 && y % 3 !== 0) partPx(b, x, y, look.streaks, 0.3); });
  if (!fly) { // the folded wing: a leaf shape down the side, feathers and a dark tip
    const [wx, wy] = on(0.3, -0.12);
    orb(b, wx, wy, a * 0.95, c * 0.66, wing, { rot: th * 1.05, bias: 0.06, fn: (u, v) => (u > 0.52 ? tip : look.wingBar && u > -0.32 && u < -0.12 ? look.wingBar : v > 0.45 && u > -0.5 ? tip : null) });
    const nearW = (u, v) => { const x = wx + Math.cos(th) * u * a * 0.95 - Math.sin(th) * v * c * 0.66; const y = wy + Math.sin(th) * u * a * 0.95 + Math.cos(th) * v * c * 0.66; return [Math.round(x), Math.round(y)]; };
    if (L > 20) for (let u = 0; u < 0.85; u += 0.06) { const [x, y] = nearW(u, 0.05); partPx(b, x, y, u > 0.52 ? tip : wing, -0.2); }
  }
  // the neck and the head
  let [hx, hy] = on(-1.02, fly ? -0.35 : -0.55); if (!fly) hy -= r * 0.25;
  if (look.neck) { // a heron: a thick folded neck (stretched up when it stands tall)
    const [nx, ny] = on(-0.75, -0.1); const N = L * look.neck * (fly ? 0.4 : 1); hx = nx - N * (fly ? 1 : 0.42); hy = ny - N * (fly ? 0.05 : 1.05);
    tube(b, curve([[nx, ny, c * 0.8], [nx - N * 0.28, ny - N * 0.25, r * 0.95], [nx - N * 0.02, ny - N * 0.62, r * 0.72], [hx + r * 0.2, hy + r * 0.3, r * 0.8]]), 'fur');
  }
  if (look.crest) for (let k = 0; k < 3; k += 1) tube(b, [[hx + r * 0.1 * k, hy - r * 0.6, r * 0.42], [hx + r * (0.45 + k * 0.42), hy - r * (look.crest === 'spike' ? 2.3 - k * 0.45 : 1.15 - k * 0.25), 0.6]], look.crestCol || 'fur', { bias: 0.15, fn: (t) => (look.crestTip && t > 0.6 ? look.crestTip : null) });
  const paint = BIRD_HEADS[look.head];
  orb(b, hx, hy, r * 1.06, r, look.hood ? 'dark' : 'fur', { fn: paint ? (u, v) => paint(pose ? 0.9 - Math.abs(u) * 0 - (1 - Math.abs(u)) * (v > 0.3 || look.head === 'parrot' ? 1.7 : 0.6) : u, v) : null });
  if (look.plumes) for (const s of [0, 1]) line(Math.round(hx + r * 0.7), Math.round(hy - r * 0.5 + s), Math.round(hx + r * 2.1), Math.round(hy + r * (0.25 + s * 0.5)), (x, y) => b.set(x, y, look.plumes, 'plume'));
  // the bill
  const B = Math.max(2, L * (look.bill ?? 0.14)); const up = shadesFor(look.beak || '#4a3a38'); const lo = shadesFor(look.beak2 || look.beak || '#4a3a38'); const kind = look.billKind || 'spear';
  const X0 = Math.round(hx - r * 0.86); const Y0 = Math.round(hy + r * 0.12);
  if (pose) { // pointing at you: a small wedge, light on top
    const w = kind === 'hook' ? 2 : kind === 'needle' || kind === 'curve' ? 1 : Math.max(1, Math.round(r * 0.3)); const h = Math.max(2, Math.round(Math.min(B * 0.55, r * 0.55))); const X = Math.round(hx - w / 2);
    for (let k = 0; k <= h; k += 1) for (let i = 0; i < Math.max(1, Math.round(w * 1.4 * (1 - (k / (h + 1)) * 0.7))); i += 1) b.set(X + i, Y0 + k, k > h * 0.55 ? lo[2] : i ? up[3] : up[4], 'beak');
  } else if (kind === 'hook') { // a parrot's: short, deep, bent right down
    const w = Math.round(r * 0.75); for (let k = 0; k <= w; k += 1) { const h = Math.round(r * 0.8 * (1 - (k / w) ** 2 * 0.35)); for (let j = 0; j < h; j += 1) b.set(X0 - k + 1, Y0 - Math.round(r * 0.3) + Math.round((k / w) ** 2 * r * 0.5) + j, j === 0 ? up[5] : k > w - 1 || j > h - 2 ? up[2] : up[4], 'beak'); }
  } else for (let k = 0; k <= B; k += 1) {
    const t = k / B; const drop = kind === 'curve' ? t * t * B * 0.36 : kind === 'spear' ? t * B * 0.1 : 0; const hh = kind === 'needle' || kind === 'curve' ? (t < 0.45 ? 2 : 1) : kind === 'flat' ? 2 : Math.max(1, Math.round((look.deep ?? 0.42) * r * 2 * (1 - t) ** 0.8));
    for (let j = 0; j < hh; j += 1) b.set(X0 - k, Math.round(Y0 + drop - hh / 2 + j), hh > 1 && j >= hh / 2 ? lo[3] : j === 0 ? up[4] : up[3], 'beak');
  }
  // the eyes
  const ey = hy - r * 0.18; const big = r >= 5.5;
  if (pose) { const d = Math.max(2, r * 0.52); const pl = { ...look, eyeRing: null }; formEye(b, hx - d + 0.5, ey, pl, big); formEye(b, hx + d + 0.5, ey, pl, big); if (look.eyeRing) for (const s of [-1, 1]) b.rect(Math.round(hx + s * d + 0.5) - 1, Math.round(ey) + 1, 2, 1, look.eyeRing, 'eye'); } else formEye(b, hx - r * 0.25, ey, look, big);
  if (fly) airWing(false);
  b.hd = { x: hx, y: hy, r, ry: r, pose };
  b.neck = { x0: hx + r * 0.7, y0: hy + r * 1.2, x1: hx, y1: hy, w: Math.max(3, Math.round(r * 1.3)), tm: 0.35 };
  return { feet: fly ? Math.round(by + c) : feet, eye: [Math.round(hx - (pose ? 0 : r * 0.25)), Math.round(ey)] };
}

/**
 * A lizard in the round (look.form on the 'lizard' plan). look: curl (it rolls its tail up over its back
 * like a spring), horns ('rhino': three little ones on its snout), spines, bands, jowl.
 */
function formLizard(b, look, frame) {
  startForm(b);
  const L = look.len; const pose = frame === 'pose'; const walk = frame === 'walk'; const H = L * (look.bodyH ?? 0.1);
  const bx = L * 0.8; const by = L * 1.0; const feet = Math.round(by + H * 0.6 + L * 0.1); const lift = pose ? L * 0.05 : 0;
  const leg = (x, far, fwd) => { const s = walk ? (far === fwd ? 1 : -1) * L * 0.05 : 0; const k = fwd ? -1 : 1; const y0 = by + H * 0.2; tube(b, [[x, y0, H * 0.42], [x + k * L * 0.05 + s, y0 + (feet - y0) * 0.35, H * 0.34], [x + k * L * 0.015 + s, feet - 0.8, H * 0.24], [x - L * 0.04 + s, feet - 0.2, H * 0.2]], 'fur', { bias: far ? -0.45 : 0.08 }); for (let i = 0; i < 2; i += 1) b.set(Math.round(x - L * 0.055 + s - i * 1.2), feet, far ? 'dark' : 'fur', far ? 'dark' : 'fur'); };
  leg(bx - L * 0.13, true, true); leg(bx + L * 0.2, true, false);
  // the tail: long and low, or rolled up over its back
  const T0 = [bx + L * 0.2, by, H * 0.72];
  let pts = [T0, [bx + L * 0.4, by + H * 0.35, H * 0.5], [bx + L * 0.66, by + H * 0.55 - (walk ? 1 : 0), H * 0.3], [bx + L * 0.92, by + H * (walk ? 0.2 : 0.75), 0.6]];
  if (look.curl) { const cx = bx + L * 0.42; const cy = by - L * 0.17; const R = L * 0.13; pts = [T0, [bx + L * 0.36, by + H * 0.1, H * 0.5]]; for (let i = 0; i <= 12; i += 1) { const t = i / 12; const g = 1.35 - t * Math.PI * (pose ? 3.0 : 2.6); const q = R * (1 - t * 0.72); pts.push([cx + Math.cos(g) * q, cy + Math.sin(g) * q, H * (0.46 - t * 0.24)]); } }
  tube(b, look.curl ? pts : curve(pts), 'fur', { fn: (t) => (look.bands && t > 0.25 && Math.floor(t * 11) % 2 ? look.bands : null) });
  orb(b, bx + L * 0.03, by, L * 0.27, H, 'fur', { rot: pose ? 0.14 : 0.03, fn: (u, v) => (v > 0.45 ? 'belly' : look.speck && (hash(Math.round(u * L * 0.27), Math.round(v * H), 3) > 0.8) ? look.speck : null) });
  if (look.bars) b.each((x, y) => { if (b.tag(x, y) === 'fur' && x > bx - L * 0.2 && x < bx + L * 0.28 && y > by - H && y < by + H * 0.3 && Math.floor((x + (y - by) * 0.4) / (L * 0.05)) % 2) partPx(b, x, y, look.bars, 0.3 - ((y - by) / H) * 0.4); });
  // the neck and the head
  const r = L * (look.headR ?? 0.085); const hx = bx - L * 0.36; const hy = by - H * 0.5 - lift;
  tube(b, [[bx - L * 0.17, by - H * 0.05, H * 0.75], [hx + r * 0.5, hy + r * 0.2, r * 0.85]], 'fur', { fn: (t, x, y) => (y > (by + hy) / 2 + H * 0.45 ? 'belly' : null) });
  if (look.jowl) orb(b, hx + r * 0.5, hy + r * 0.75, r * 0.85, r * 0.65, look.jowl);
  leg(bx - L * 0.19, false, true); leg(bx + L * 0.15, false, false);
  if (look.spines) for (let k = 0; k < L * 0.62; k += 2) { const x = Math.round(hx + r * 0.4 + k); let y = Math.round(by - H * 2.2); while (y < by && !b.get(x, y)) y += 1; const n = k < L * 0.24 ? 2 : 1; for (let j = 1; j <= n; j += 1) partPx(b, x + (j > 1 ? 1 : 0), y - j, look.spines, 0.5); }
  if (pose) { // looking at you
    orb(b, hx, hy, r * 1.12, r * 0.98, 'fur', { fn: (u, v) => (v > 0.42 ? 'belly' : null) });
    for (const s of [-1, 1]) formEye(b, hx + s * r * 0.62 + 0.5, hy - r * 0.25, look, false);
    for (const s of [-1, 1]) b.set(Math.round(hx + s), Math.round(hy + r * 0.18), INK, 'nose');
    line(Math.round(hx - r * 0.5), Math.round(hy + r * 0.52), Math.round(hx + r * 0.5), Math.round(hy + r * 0.52), (x, y) => b.set(x, y, mix(look.fur, INK, 0.7), 'mouth'));
    if (look.horns === 'rhino') for (const [d, h] of [[0, 4], [-3, 2], [3, 2]]) for (let k = 0; k < h; k += 1) b.set(Math.round(hx + d), Math.round(hy - r * 0.35 - k), k === h - 1 ? '#fff2d0' : '#d8c49a', 'horn2');
  } else {
    orb(b, hx, hy, r * 1.1, r * 0.92, 'fur', { fn: (u, v) => (v > 0.5 ? 'belly' : null) });
    orb(b, hx - r * 0.95, hy + r * 0.2, r * 0.95, r * 0.62, 'fur', { fn: (u, v) => (v > 0.35 ? 'belly' : null) });
    if (look.mask) line(Math.round(hx - r * 0.6), Math.round(hy - r * 0.05), Math.round(hx + r * 1.4), Math.round(hy + r * 0.1), (x, y) => { b.set(x, y, look.mask, 'mask'); b.set(x, y + 1, look.mask, 'mask'); });
    line(Math.round(hx - r * 1.8), Math.round(hy + r * 0.38), Math.round(hx - r * 0.2), Math.round(hy + r * 0.45), (x, y) => b.set(x, y, mix(look.fur, INK, 0.65), 'mouth'));
    formEye(b, hx - r * 0.3, hy - r * 0.25, look, false);
    if (look.horns === 'rhino') for (const [d, h] of [[1.7, 3], [1.15, 3], [0.7, 2]]) for (let k = 0; k < h; k += 1) b.set(Math.round(hx - r * d - k * 0.4), Math.round(hy - r * 0.32 - k), k === h - 1 ? '#fff2d0' : '#d8c49a', 'horn2');
  }
  b.hd = { x: hx, y: hy, r: r * 1.1, ry: r, pose }; b.neck = { x0: bx - L * 0.17, y0: by, x1: hx + r * 0.6, y1: hy, w: Math.max(4, Math.round(H * 1.5)), tm: 0.55, rows: 3 };
  return { feet, eye: [Math.round(hx - (pose ? 0 : r * 0.3)), Math.round(hy - r * 0.25)] };
}

/** A monkey: on all fours with its tail in an arch, or sitting up to look at you with a mango in its hands. look: face, cheek, brow. */
PLANS.monkey = function monkey(b, look, frame) {
  startForm(b);
  const L = look.len; const pose = frame === 'pose'; const peek = frame === 'peek'; const walk = frame === 'walk'; const r = L * (look.headR ?? 0.16);
  const bx = L * 0.85; const by = L * 1.0; const feet = Math.round(by + L * 0.34); const face = look.face || '#3a2c34'; const cheek = look.cheek || '#f4ecc8'; const brow = look.brow || '#fff2c8';
  const headAt = (hx, hy, front) => {
    for (const s of front ? [-1, 1] : [1]) { orb(b, hx + s * r * (front ? 0.98 : 0.3), hy + r * 0.05, r * 0.3, r * 0.36, face, { bias: 0.1 }); }
    const whiskers = () => { for (const s of front ? [-1, 1] : [1]) tube(b, [[hx + s * r * (front ? 0.7 : 0.02), hy + r * 0.5, r * 0.44], [hx + s * r * (front ? 1.15 : 0.62), hy + r * (front ? 0.15 : 0.02), r * 0.2]], cheek, { bias: 0.05 }); }; // pale, brushed out and up
    if (front) whiskers();
    orb(b, hx, hy, r, r * 0.98, 'fur'); if (!front) whiskers();
    const fx = front ? hx : hx - r * 0.5;
    orb(b, fx, hy - r * 0.18, r * (front ? 0.74 : 0.55), r * 0.42, brow, { bias: 0.1 });
    orb(b, fx, hy + r * 0.22, r * (front ? 0.62 : 0.56), r * 0.62, face, { bias: 0.12 });
    orb(b, front ? hx : hx - r * 0.86, hy + r * 0.5, r * 0.38, r * 0.32, face, { bias: 0.3 }); // the muzzle
    if (front) { for (const s of [-1, 1]) formEye(b, hx + s * r * 0.36 + 0.5, hy + r * 0.05, { eyeRing: null }, false); b.rect(Math.round(hx - r * 0.2), Math.round(hy + r * 0.62), Math.max(2, Math.round(r * 0.45)), 1, mix(face, '#f0a090', 0.6), 'mouth'); } else formEye(b, hx - r * 0.55, hy + r * 0.05, {}, false);
    for (const s of front ? [-1, 1] : [0]) b.set(Math.round(hx + s * r * 0.36 - (front ? 0 : r * 0.55)), Math.round(hy - r * 0.32), brow, 'brow');
    b.hd = { x: hx, y: hy, r, ry: r, pose: front }; return [Math.round(front ? hx : hx - r * 0.55), Math.round(hy)];
  };
  if (peek) { orb(b, bx, by + r * 1.3, r * 1.25, r * 1.0, 'fur'); return { feet: Math.round(by + r * 2), eye: headAt(bx, by, true) }; }
  if (pose) {
    tube(b, curve([[bx + L * 0.12, feet - 2, L * 0.055], [bx + L * 0.4, feet - L * 0.05, L * 0.05], [bx + L * 0.52, by - L * 0.1, L * 0.045], [bx + L * 0.36, by - L * 0.34, L * 0.045], [bx + L * 0.5, by - L * 0.46, L * 0.05]]), 'fur', { bias: -0.08, fn: (t) => (t > 0.86 ? 'accent' : null) });
    orb(b, bx, by + L * 0.08, L * 0.2, L * 0.27, 'fur', { fn: (u, v) => (Math.abs(u + 0.12) < 0.58 - v * 0.1 && v > -0.75 ? 'belly' : null) });
    for (const s of [-1, 1]) { orb(b, bx + s * L * 0.17, by + L * 0.21, L * 0.11, L * 0.12, 'fur', { bias: s > 0 ? -0.12 : 0.05 }); tube(b, [[bx + s * L * 0.17, feet - 1.2, L * 0.05], [bx + s * L * 0.08 - L * 0.04, feet - 0.6, L * 0.045]], face, { bias: 0.15 }); }
    orb(b, bx - L * 0.01, by + L * 0.05, L * 0.075, L * 0.085, '#f0a030', { fn: (u, v) => (u - v > 0.55 ? '#e05a3c' : null) }); b.set(Math.round(bx), Math.round(by - L * 0.05), '#4a7a3a', 'leaf'); b.set(Math.round(bx + 1), Math.round(by - L * 0.05) - 1, '#6cae4c', 'leaf'); // a ripe mango
    for (const s of [-1, 1]) { tube(b, [[bx + s * L * 0.16, by - L * 0.08, L * 0.055], [bx + s * L * 0.21, by + L * 0.06, L * 0.045], [bx + s * L * 0.08, by + L * 0.07, L * 0.04]], 'fur', { bias: s > 0 ? -0.15 : 0.1, fn: (t) => (t > 0.82 ? face : null) }); }
    return { feet, eye: headAt(bx - L * 0.02, by - L * 0.3, true) };
  }
  const sw = walk ? L * 0.09 : 0; const yb = by - L * 0.06;
  const leg = (x, far, hind, s) => { const y0 = yb + L * 0.03; tube(b, hind ? [[x, y0, L * 0.085], [x - L * 0.05 + s * 0.4, y0 + (feet - y0) * 0.45, L * 0.055], [x + L * 0.03 + s, y0 + (feet - y0) * 0.75, L * 0.038], [x + s, feet - 1, L * 0.036]] : [[x, y0, L * 0.06], [x + L * 0.015 + s * 0.5, y0 + (feet - y0) * 0.5, L * 0.042], [x + s, feet - 1, L * 0.036]], 'fur', { bias: far ? -0.45 : 0.05, fn: (t) => (t > 0.86 ? face : null) }); b.rect(Math.round(x + s - L * 0.06), feet, Math.round(L * 0.09), 1, mix(face, far ? INK : '#8a6a70', 0.25), 'paw'); };
  leg(bx - L * 0.15, true, false, sw); leg(bx + L * 0.24, true, true, -sw);
  tube(b, curve([[bx + L * 0.24, yb - L * 0.04, L * 0.05], [bx + L * 0.42, yb - L * 0.22, L * 0.045], [bx + L * 0.62, yb - L * (walk ? 0.34 : 0.4), L * 0.04], [bx + L * 0.8, yb - L * (walk ? 0.2 : 0.3), L * 0.042], [bx + L * 0.86, yb - L * (walk ? 0.02 : 0.12), L * 0.05]]), 'fur', { fn: (t) => (t > 0.86 ? 'accent' : null) });
  tube(b, [[bx + L * 0.19, yb - L * 0.01, L * 0.14], [bx, yb + L * 0.0, L * 0.12], [bx - L * 0.2, yb - L * 0.03, L * 0.125]], 'fur', { fn: (t, x, y) => (y > yb + L * 0.075 ? 'belly' : null) });
  leg(bx - L * 0.22, false, false, -sw); leg(bx + L * 0.18, false, true, sw);
  return { feet, eye: headAt(bx - L * 0.36, yb - L * 0.13, false) };
};

/** A Portuguese man o' war: a pink and violet balloon with a frilly sail along its top, blue curls trailing in the water. */
PLANS.manowar = function manowar(b, look, frame) {
  startForm(b);
  const L = look.len; const bx = L * 0.8; const wy = Math.round(L * 0.95); const lean = { walk: -0.1, fly: 0.12, pose: 0 }[frame] ?? 0.04; const after = [];
  const R = L * 0.4; const H = L * (frame === 'peek' ? 0.14 : 0.21); const cy = wy - H * 0.75;
  for (let k = 0; k < 9; k += 1) { // the long blue strings, going out of sight below
    const x0 = bx - L * 0.24 + k * L * 0.062; const len = L * (0.26 + 0.24 * hash(k, 5)); const col = ['#2c62c4', '#4a90e0', '#6c5cd0'][k % 3];
    for (let j = 0; j < len; j += 1) { const x = Math.round(x0 + Math.sin(j * 0.5 + k * 1.3 + (frame === 'walk' ? 1.6 : 0)) * 1.4 + j * 0.12); after.push([x, wy + 1 + j, j > len * 0.7 ? '#8cc0f0' : col]); if (j % 3 === 1 && k % 2 === 0) after.push([x + 1, wy + 1 + j, '#8cc0f0']); }
  }
  const crest = []; // the sail: a pleated ridge
  for (let k = 0; k <= 12; k += 1) { const t = k / 12; const x = bx - R * 0.72 + t * R * 1.5; const y = cy - H * Math.sqrt(Math.max(0, 1 - ((x - bx) / (R * 1.02)) ** 2)) + 1; crest.push([x, y, H * (0.42 + 0.42 * Math.sin(t * Math.PI))]); }
  for (const [x, y, h] of crest) for (let j = 0; j < h; j += 1) { const X = Math.round(x + lean * j * 2); const f = Math.round(x) % 4; for (let i = 0; i < 3; i += 1) b.set(X + i, Math.round(y - j), j > h - 2 ? '#ff9ad4' : f < 2 ? '#e8a4e8' : '#c884dc', 'part'); }
  orb(b, bx, cy, R, H, look.fur, { rot: lean, fn: (u, v) => (v > 0.35 ? '#5a7ee0' : u < -0.6 ? '#d890e0' : v < -0.45 ? '#f0b8ee' : null) });
  tube(b, [[bx - R * 0.8, cy - H * 0.05, H * 0.42], [bx - R * 1.14, cy - H * 0.35 + lean * 8, H * 0.2]], '#d890e0');
  for (let x = Math.round(bx - R * 0.5); x < bx + R * 0.1; x += 1) b.set(x, Math.round(cy - H * 0.5 + Math.abs(x - bx + R * 0.2) * 0.1), '#ffffff', 'shine'); // it shines like glass
  for (let k = 0; k < 11; k += 1) { const x = bx - R * 0.72 + k * R * 0.15; tube(b, [[x, wy - 2, 1.6], [x + (k % 2 ? 1 : -1), wy + 1, 1]], k % 3 === 1 ? '#7a5cd4' : '#3c78d8', { bias: 0.1 }); }
  for (let x = Math.round(bx - R * 1.25); x <= bx + R * 1.2; x += 1) if ((x & 3) !== 2) after.push([x, wy + 2, '#ffffff']);
  return { feet: wy, eye: [Math.round(bx - R * 0.3), Math.round(cy)], after };
};

/** A sperm whale at the surface: a great square head, a wrinkled back with its bumps, and a puff that leans forward. */
PLANS.spermwhale = function spermwhale(b, look, frame) {
  startForm(b);
  const L = look.len; const wy = Math.round(L * 0.95); const x0 = L * 0.28; const W = L * 1.04; const after = []; const pose = frame === 'pose'; const rise = { pose: 1.24, walk: 0.9, peek: 0.6 }[frame] ?? 1.04;
  const top = (t) => { // the height of its back along its length
    if (t < 0.045) return 0.17 * Math.sqrt(1 - ((0.045 - t) / 0.045) ** 2) + 0.012; if (t < 0.36) return 0.182 - (pose ? (t - 0.045) * 0.1 : 0);
    if (t < 0.46) return 0.182 - (pose ? 0.0315 : 0) - ((t - 0.36) / 0.1) * 0.042; const base = 0.14 - (pose ? 0.0315 : 0) - ((t - 0.46) / 0.54) ** 1.5 * 0.13;
    return base + 0.036 * Math.exp(-(((t - 0.68) / 0.035) ** 2)) + (t > 0.74 && t < 0.92 ? 0.01 * (1 + Math.sin(t * 110)) : 0);
  };
  for (let x = 0; x <= W; x += 1) {
    const t = x / W; const h = top(t) * L * rise; const dh = (top(Math.min(1, t + 0.02)) - top(Math.max(0, t - 0.02))) * L * rise; if (h < 0.8) continue;
    for (let j = 0; j < h; j += 1) { const v = j / h; const X = Math.round(x0 + x); const ang = v * 1.35; let part = 'fur'; let bias = 0;
      if (t > 0.38 && t < 0.72 && (Math.floor(j + Math.sin(x * 0.35) * 1.2) % 4 === 0) && v < 0.8 && (x % 11) < 8) bias = -0.32; // prune skin
      if (t < 0.31 && v < 0.12) part = 'belly'; if (t > 0.03 && t < 0.3 && hash(x >> 1, j, 9) > 0.97) part = 'accent'; // old scratches from squid
      partPx(b, X, wy - j, part, lightOf(t < 0.05 ? -(1 - t / 0.05) * 1.2 : -dh / 6, -Math.sin(ang), Math.cos(ang)) + bias + (v > 0.9 ? 0.12 : 0)); }
  }
  const ex = Math.round(x0 + W * 0.335); const ey = Math.round(wy - L * 0.045 * rise); b.rect(ex - 1, ey - 1, 3, 1, 'dark', 'dark'); formEye(b, ex, ey + 1, {}, false);
  line(Math.round(x0 + W * 0.06), Math.round(wy - 1), Math.round(x0 + W * 0.29), Math.round(wy - 2), (x, y) => b.set(x, y, mix(look.fur, INK, 0.55), 'mouth'));
  const nx = Math.round(x0 + W * 0.055); const ny = Math.round(wy - top(0.055) * L * rise); b.rect(nx, ny, 3, 1, 'dark', 'dark'); // the blowhole, at the very front, on the left
  if (frame !== 'walk') for (let k = 0; k < (pose ? 170 : 80); k += 1) { const t = hash(k * 7 + 3, k * 13 + 1, 2) ** 0.7; const far = L * (pose ? 0.3 : 0.19) * t; const spread = (hash(k * 5 + 1, k * 11 + 7, 4) - 0.5) * (1 + far * 0.85); after.push([Math.round(nx - far * 0.7 + spread * 0.7), Math.round(ny - 1 - far * 0.8 - spread * 0.62), t > 0.8 ? '#d4ecf6' : '#ffffff']); }
  for (let x = Math.round(x0 - 4); x <= x0 + W + 2; x += 1) { if ((x & 3) !== 3) after.push([x, wy + 1, '#ffffff']); if ((x % 7) < 3) after.push([x, wy + 2, '#d8f0f4']); }
  return { feet: wy, eye: [ex, ey], after };
};

/** Every body plan, for tests and the art preview. */
export const PLAN_NAMES = Object.keys(PLANS);
