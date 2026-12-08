// The ski race's pictures, seen from behind (js/skiview.js draws them). Every thing on the slope is
// a ladder of thirteen sizes, from an eighth to twice life size: steps of the square root of two up
// to half life size (far off, where a step is a pixel or two), then of the fourth root of two (1.19
// times) from half life size up, so that a near thing never jumps in size. Each size is its own
// pixel picture, PAINTED at that size: the game's painters (pineTree, bareTree, crownTree from
// js/lakekit.js) take any size, and the rest are painted here the same way. Nothing is ever scaled
// smoothly. The three farthest sizes are hazed toward the far snow, so that a thing comes out of
// the haze as a few pixels and never pops in.
//
// Sizes are in fine pixels (2 for each game pixel): "life size" is what a thing measures next to
// the skier. Everything is painted before "Go" (paintSteps, a slice at a time), never during a race.
//
// Pinecone Hill and Reef Slope have their own things here, Castle Hill, Glacier Run and Sunset Dunes
// theirs in js/skihills.js, in every season; the other maps use the meadow's trees and rocks tinted
// to the hill's palette (hillFor) until their own come. Each shortcut has its own way in (WAYINS,
// and the finished hills' own), the jump shortcuts their own ramp. A thing may have two frames
// (a flag flying, a torch, a crab's legs): both are painted, and the view shows them by turns.
import { Pic, pal, mixc, lit, C, pineTree, crownSteps, bareTree } from './lakekit.js';
import { SPRUCE } from './lakelooks.js';
import { h2, rng } from './pixelkit.js';
import { hillFor } from './slopes.js';
import { courseFor } from './skicourses.js';
import { HILL_LOOKS, hillGround } from './skihills.js';

const FAR = 4; // sizes below half life size: 1/8, 1/(4 root 2), 1/4, 1/(2 root 2)
const STEP = 4; // from half life size up: this many steps for each doubling
export const SIZES = [...Array.from({ length: FAR }, (_, k) => 2 ** ((k - 6) / 2)), ...Array.from({ length: 2 * STEP + 1 }, (_, i) => 0.5 * 2 ** (i / STEP))];
/** Life size's step (the buddy beside you), and the last one (twice life size). */
export const LIFE = FAR + STEP; export const TOP = SIZES.length - 1;
const SPLIT = Math.sqrt(SIZES[FAR - 1] * SIZES[FAR]); // between the coarse steps and the fine ones
/** The ladder's step for a scale: the nearest size (by ratio). */
export const sizeK = (s) => (s < SPLIT ? Math.max(0, Math.min(FAR - 1, Math.round(2 * Math.log2(Math.max(1e-6, s)) + 6))) : Math.max(FAR, Math.min(TOP, FAR + Math.round(STEP * Math.log2(s / 0.5)))));
export const HAZE = [0.72, 0.5, 0.28];

const PINE = pal('#84c86a', '#4f9e54', '#367e48', '#26603c', '#1a4630');
const BARK = pal('#8a5a34', '#5a3a22');
const DARKBARK = pal('#5a4634', '#3a2c22');
const FROST = pal('#ffffff', '#e4edf8', '#b4c4da', '#8898b4', '#5c6a8a');
const LEAF = pal('#a9e34b', '#74b816', '#5c940d', '#2b8a3e', '#1b5e20');
const BUSH = pal('#8ce99a', '#51cf66', '#2f9e44', '#2b8a3e', '#1b5e20');
const AUTUMN = pal('#ffc078', '#fd7e14', '#e8590c', '#c2410c', '#8a2f0a');
const WOOD = pal('#e9c48a', '#c49058', '#8a5a34');
const STONE = pal('#dee2e6', '#a5acb6', '#6e7682', '#474d57');
const HAY = pal('#ffe8a1', '#f2c94c', '#d4a72c', '#9c7417');
const ICE = pal('#ffffff', '#e7f5ff', '#a5d8ff', '#74c0fc', '#4d8fc4');
const INK = C('#2a1838');
const WHITE = [255, 255, 255];
const PALE = C('#d6e2f2');

/** A painter's picture: painters are plain (a Pic) or generators that paint a few rows a step. */
function* run(x) { return x && typeof x.next === 'function' ? yield* x : x; }

/** A 1-pixel ink ring round a picture (the things that matter in the game have one). */
function inked(src) {
  const p = new Pic(src.w + 2, src.h + 2); p.stamp(src, 1, 1);
  const ring = [];
  for (let y = 0; y < p.h; y += 1) for (let x = 0; x < p.w; x += 1) if (!p.on(x, y) && (p.on(x - 1, y) || p.on(x + 1, y) || p.on(x, y - 1) || p.on(x, y + 1))) ring.push([x, y]);
  for (const [x, y] of ring) p.set(x, y, INK);
  return p;
}

// ---------- painters: (w, h, seed, o) => Pic, at any size ----------
function rockPic(w, h, seed, o) {
  const p = new Pic(w, h); const t = o.tones || STONE;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const dx = (x + 0.5 - w / 2) / (w / 2); const dy = (y + 0.5 - h) / h; // a dome, its foot the bottom row
    const e = dx * dx + dy * dy + (w > 10 ? (h2(x >> 1, y >> 1, seed) - 0.5) * 0.22 : 0);
    if (e > 1) continue;
    const L = -(dx * 0.6 + (dy + 0.5) * 0.9) + (w > 12 ? (h2(x, y, seed + 3) - 0.5) * 0.25 : 0);
    let c = L > 0.5 ? t[0] : L > -0.05 ? t[1] : L > -0.5 ? t[2] : t[3];
    if (o.snow && dy < -0.5 + 0.16 * Math.sin(dx * 3 + seed)) c = dx > 0.35 ? PALE : WHITE;
    p.set(x, y, c);
  }
  return p;
}

function stumpPic(w, h, seed, o) {
  const p = new Pic(w, h); const top = Math.max(1, Math.round(h * 0.3)); const bark = o.bark || BARK;
  for (let y = Math.floor(top / 2); y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const s = x / Math.max(1, w - 1);
    const flare = y >= h - Math.max(1, Math.round(h * 0.15)) ? 0 : (w > 6 ? 1 : 0);
    if (x < flare || x > w - 1 - flare) continue;
    let c = s < 0.35 ? bark[0] : s > 0.72 ? lit(bark[1], -0.25) : bark[1];
    if (w > 8 && h2(x, y >> 1, seed) < 0.18) c = lit(c, -0.2);
    p.set(x, y, c);
  }
  // the cut top: pale wood, a ring or two, then snow on it
  const rx = w / 2 - (w > 6 ? 1 : 0); const ry = top / 2;
  for (let y = 0; y < top; y += 1) for (let x = 0; x < w; x += 1) {
    const dx = (x + 0.5 - w / 2) / rx; const dy = (y + 0.5 - ry) / Math.max(0.5, ry);
    const e = dx * dx + dy * dy; if (e > 1) continue;
    p.set(x, y, o.snow && e < 0.8 ? (dx > 0.4 ? PALE : WHITE) : Math.round(Math.sqrt(e) * 3) % 2 ? WOOD[1] : WOOD[0]);
  }
  return p;
}

function logPic(w, h, seed, o) {
  const p = new Pic(w, h); const end = Math.max(2, Math.round(h * 0.7)); const bark = o.bark || BARK;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w - Math.floor(end / 2); x += 1) {
    const s = y / Math.max(1, h - 1);
    let c = s < 0.3 ? bark[0] : s > 0.75 ? lit(bark[1], -0.3) : bark[1];
    if (w > 16 && h2(x >> 1, y, seed) < 0.2) c = lit(c, -0.18);
    if (o.snow && s < 0.34 && h2(x >> 1, 0, seed + 1) < 0.85) c = s < 0.15 ? WHITE : PALE;
    if (o.moss && s < 0.3 && h2(x >> 1, 1, seed + 2) < 0.4) c = s < 0.15 ? C('#94d82d') : C('#5c940d');
    p.set(x, y, c);
  }
  // the cut end on the right, lit: rings of pale wood
  const cx = w - end / 2 - 0.5; const cy = (h - 1) / 2;
  for (let y = 0; y < h; y += 1) for (let x = Math.floor(cx - end / 2); x < w; x += 1) {
    const e = Math.hypot((x - cx) / (end / 2), (y - cy) / (h / 2));
    if (e <= 1) p.set(x, y, e > 0.8 ? bark[1] : Math.round(e * 4) % 2 ? WOOD[1] : WOOD[0]);
  }
  return p;
}

function kickerPic(w, h, seed, o) {
  // a ramp seen from behind: its face rises away from you to the lip (lit, so it is brighter there),
  // ridges across it, its two sides in shade, and the lip striped so that it reads from far off
  const p = new Pic(w, h); const face = o.face || pal('#ffffff', '#e8f0f9', '#d2e0ef', '#a9bdd6', '#7d93b4');
  const mark = C(o.mark || '#fab005'); const dark = C(o.dark || '#3b3358');
  const lip = Math.max(1, Math.round(h * 0.16)); const ridge = Math.max(3, Math.round(h / 4));
  for (let y = 0; y < h; y += 1) {
    const t = y / Math.max(1, h - 1); const half = (w / 2) * (0.74 + 0.26 * t);
    const xa = Math.round(w / 2 - half); const xb = Math.round(w / 2 + half); const side = Math.max(1, Math.round(w * 0.07));
    for (let x = xa; x < xb; x += 1) {
      let c = t < 0.4 ? face[0] : t < 0.75 ? face[1] : face[2];
      if (h >= 8 && y > lip + 1 && (y - lip) % ridge === 0) c = face[2];
      if (o.bales && h >= 10 && Math.floor((x - xa) / Math.max(3, Math.round(w / 6))) % 2 && (y - lip) % ridge !== 0) c = lit(c, -0.08); // the bales' ends
      if (x < xa + side) c = face[3]; else if (x >= xb - side) c = face[4];
      if (h >= 6 && y === h - 1) c = face[3];
      p.set(x, y, c);
    }
  }
  const x0 = Math.round(w / 2 - (w / 2) * 0.74); const x1 = Math.round(w / 2 + (w / 2) * 0.74); const dash = Math.max(2, Math.round(w / 8));
  for (let x = x0; x < x1; x += 1) for (let y = 0; y < lip; y += 1) p.set(x, y, o.foam ? (h2(x, y, seed) < 0.6 ? WHITE : C('#d0ebff')) : Math.floor((x - x0) / dash) % 2 === 0 ? mark : dark);
  return p;
}

function flagPic(w, h, seed, o) {
  // a gate's flag: a pole and a panel toward the gate's middle (o.side +1: the panel on the right)
  const p = new Pic(w, h); const col = C(o.col); const pole = Math.max(1, Math.round(w / 9));
  const px = o.side > 0 ? 0 : w - pole;
  for (let y = 0; y < h; y += 1) for (let i = 0; i < pole; i += 1) p.set(px + i, y, i === 0 && pole > 1 ? C('#ffffff') : C('#495057'));
  const top = Math.max(0, Math.round(h * 0.04)); const ph = Math.max(2, Math.round(h * 0.42)); const pw = w - pole;
  for (let y = top; y < top + ph; y += 1) for (let i = 0; i < pw; i += 1) {
    const x = o.side > 0 ? pole + i : pw - 1 - i;
    const t = (y - top) / ph; const s = i / Math.max(1, pw - 1);
    let c = col;
    if (t < 0.15) c = lit(col, 0.35); else if (t > 0.85 || s > 0.88) c = lit(col, -0.3);
    if (ph > 8 && Math.abs(t - 0.5) < 0.09) c = C('#ffffff'); // a white stripe across
    p.set(x, y, c);
  }
  return p;
}

export const RARITY_COLORS = { common: '#d08a5a', uncommon: '#74c0fc', legendary: '#ffd43b' }; // bronze, blue, gold
export const RARITIES = ['common', 'uncommon', 'legendary'];
function signPic(w, h, seed, o) {
  // a shortcut's sign: a wooden post, a board in the shortcut's color with a darker rim, and a white
  // arrow pointing into the trees (o.side +1: to the right)
  const p = new Pic(w, h); const col = C(o.col || RARITY_COLORS.common);
  const post = Math.max(1, Math.round(w / 9)); const cx = Math.floor(w / 2 - post / 2);
  const by = o.snow && h > 10 ? 1 : 0; const bh = Math.max(3, Math.round(h * 0.42));
  for (let y = by + bh - 1; y < h; y += 1) for (let i = 0; i < post; i += 1) p.set(cx + i, y, i === 0 && post > 1 ? BARK[0] : BARK[1]);
  for (let y = by; y < by + bh; y += 1) for (let x = 0; x < w; x += 1) {
    const rim = y === by || y === by + bh - 1 || x === 0 || x === w - 1;
    p.set(x, y, rim ? lit(col, -0.42) : y === by + 1 && bh > 4 ? lit(col, 0.3) : (x + y) % 7 === 0 && w > 14 ? lit(col, -0.12) : col);
  }
  const ay = by + Math.floor(bh / 2); const dir = o.side > 0 ? 1 : -1;
  const a0 = Math.round(w * 0.2); const a1 = Math.round(w * 0.8) - 1; const tip = dir > 0 ? a1 : a0;
  const head = Math.max(1, Math.min(Math.floor(bh / 2) - 1, Math.round(w / 7)));
  for (let x = a0; x <= a1; x += 1) { p.set(x, ay, WHITE); if (bh >= 7 && w >= 20) p.set(x, ay + 1, WHITE); }
  for (let k = 1; k <= head; k += 1) for (let j = -k; j <= k + (bh >= 7 && w >= 20 ? 1 : 0); j += 1) p.set(tip - dir * k, ay + j, WHITE);
  if (o.snow && h > 10) for (let x = 1; x < w - 1; x += 1) p.set(x, 0, x === 1 || x === w - 2 ? PALE : WHITE);
  return p;
}

function postPic(w, h) {
  // the finish arch's posts: red and white bands
  const p = new Pic(w, h); const band = Math.max(1, Math.round(h / 8));
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const red = Math.floor(y / band) % 2 === 0;
    p.set(x, y, red ? (x < w / 2 ? C('#ff6b6b') : C('#c92a2a')) : (x < w / 2 ? WHITE : C('#d0d7e2')));
  }
  return p;
}

function bannerPic(w, h) {
  const p = new Pic(w, h); const cell = Math.max(1, Math.round(h / 3));
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) p.set(x, y, (Math.floor(x / cell) + Math.floor(y / cell)) % 2 ? C('#1b1430') : WHITE);
  return p;
}

function machinePic(w, h, seed, o) {
  // a snow machine at the piste's edge: a yellow fan housing on legs, its nozzle toward the band
  const p = new Pic(w, h); const body = pal('#ffe066', '#fab005', '#e67700', '#495057'); const leg = Math.max(1, Math.round(w / 10));
  const top = Math.round(h * 0.2); const bot = Math.round(h * 0.72);
  for (let y = bot; y < h; y += 1) { for (let i = 0; i < leg; i += 1) { p.set(Math.round(w * 0.25) + i, y, body[3]); p.set(Math.round(w * 0.7) + i, y, body[3]); } }
  const cx = w / 2; const cy = (top + bot) / 2; const R = Math.min(w * 0.42, (bot - top) / 2);
  for (let y = top; y < bot; y += 1) for (let x = 0; x < w; x += 1) {
    const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (d > R) continue;
    p.set(x, y, d > R - Math.max(1, R * 0.22) ? (x < cx ? body[1] : body[2]) : d < R * 0.25 ? body[3] : h2(x, y, seed) < 0.5 ? C('#868e96') : C('#adb5bd'));
  }
  for (let y = top - Math.round(h * 0.12); y < top + 1; y += 1) for (let x = Math.round(cx - w * 0.08); x < Math.round(cx + w * 0.08); x += 1) p.set(x, y, body[3]);
  return p;
}

// ---------- the reef ----------
const CORALS = ['#ff8787', '#f783ac', '#ffa94d', '#b197fc', '#ffd43b', '#ff6b6b'];
function brainPic(w, h, seed) {
  const p = new Pic(w, h); const col = C(CORALS[seed % CORALS.length]);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const dx = (x + 0.5 - w / 2) / (w / 2); const dy = (y + 0.5 - h) / h; if (dx * dx + dy * dy > 1) continue;
    const groove = w > 8 && Math.sin(dx * 9 + Math.sin(dy * 7 + seed) * 1.6) > 0.5;
    p.set(x, y, groove ? lit(col, -0.3) : dx + dy < -0.7 ? lit(col, 0.3) : dx > 0.5 ? lit(col, -0.15) : col);
  }
  return p;
}
function branchPic(w, h, seed, o = {}) {
  const p = new Pic(w, h); const col = C(o.col || CORALS[(seed + 2) % CORALS.length]); const r = rng(seed + 5);
  const th = Math.max(1, Math.round(w / 14));
  const grow = (x, y, a, len, d) => {
    const n = Math.max(1, Math.round(len));
    for (let i = 0; i < n; i += 1) { const qx = Math.round(x + Math.cos(a) * i); const qy = Math.round(y + Math.sin(a) * i); for (let k = 0; k < th; k += 1) p.set(qx + k, qy, k === th - 1 && th > 1 ? lit(col, -0.25) : col); if (i === n - 1 && d >= 2) p.set(qx, qy - 1, lit(col, 0.45)); }
    if (d < 3 && len > 2) for (const da of [-0.55, 0.5]) grow(x + Math.cos(a) * len, y + Math.sin(a) * len, a + da + (r() - 0.5) * 0.25, len * 0.7, d + 1);
  };
  grow(w / 2, h - 1, -Math.PI / 2, h * 0.36, 0);
  return p;
}
function fanPic(w, h, seed) {
  const p = new Pic(w, h); const col = C(CORALS[(seed + 3) % CORALS.length]); const R = Math.min(w / 2, h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const dx = (x + 0.5 - w / 2) / (w / 2); const dy = (h - y - 0.5) / h; const d = Math.hypot(dx, dy); if (d > 1) continue;
    const a = Math.atan2(dy, dx); const ring = Math.round(d * R / Math.max(1.5, R / 5)) % 3 === 0;
    if (R < 5 || Math.floor(a * 7) % 2 === 0 || ring) p.set(x, y, ring ? lit(col, -0.2) : col);
  }
  return p;
}
function kelpPic(w, h, seed) {
  const p = new Pic(w, h); const r = rng(seed); const tn = pal('#7ce0b0', '#34a874', '#1c7a5a');
  const n = Math.max(1, Math.min(3, Math.round(w / 6)));
  for (let s = 0; s < n; s += 1) {
    const x0 = Math.round(((s + 0.5) / n) * w); const hh = Math.round(h * (0.65 + r() * 0.35)); const q = r() * 6;
    for (let k = 0; k < hh; k += 1) {
      const sx = x0 + Math.round(Math.sin(k * (8 / h) + q) * (w / 10) * (k / hh + 0.15)); const y = h - 1 - k;
      p.set(sx, y, k % 6 < 3 ? tn[1] : tn[2]); if (w > 8) p.set(sx + 1, y, tn[2]);
      if (w > 10 && k % 5 === 2 && k > 3) { const d = (k / 5) % 2 < 1 ? -1 : 1; p.set(sx + d * 2, y, tn[0]); p.set(sx + d * 3, y - 1, tn[0]); }
    }
  }
  return p;
}
function anemonePic(w, h, seed) {
  const p = new Pic(w, h); const foot = C(['#f06595', '#ff922b', '#9775fa'][seed % 3]); const arm = C(['#ffc9de', '#ffe066', '#e5dbff'][seed % 3]);
  const n = Math.max(3, Math.round(w / 2.5)); const top = Math.round(h * 0.55);
  for (let i = 0; i < n; i += 1) {
    const u = n > 1 ? i / (n - 1) : 0.5; const len = top * (1 - Math.abs(u - 0.5) * 0.6);
    for (let k = 0; k < len; k += 1) p.set(Math.round(w / 2 + (u - 0.5) * w * 0.9 * (0.4 + 0.6 * k / len)), top - k, k > len - 2 ? lit(arm, 0.4) : i % 2 ? arm : lit(arm, -0.15));
  }
  for (let y = top; y < h; y += 1) for (let x = 0; x < w; x += 1) { const dx = (x + 0.5 - w / 2) / (w * 0.42); const dy = (y + 0.5 - h) / (h - top + 0.5); if (dx * dx + dy * dy <= 1.05) p.set(x, y, dx < -0.3 ? lit(foot, 0.25) : dx > 0.4 ? lit(foot, -0.2) : foot); }
  return p;
}
function clamPic(w, h) {
  const p = new Pic(w, h); const sh = pal('#e9d2b4', '#c8a884', '#8a6a4c'); const lip = C('#7048e8');
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const dx = (x + 0.5 - w / 2) / (w / 2); const dy = (y + 0.5 - h) / h; if (dx * dx + dy * dy > 1) continue;
    const rib = w > 8 && Math.floor((dx + 1) * w / 4) % 2 === 0;
    p.set(x, y, Math.abs(dy + 0.5) < 0.12 ? lip : rib ? sh[1] : dx < -0.3 ? sh[0] : dx > 0.5 ? sh[2] : sh[1]);
  }
  return p;
}
function urchinPic(w, h) {
  const p = new Pic(w, h); const body = pal('#9775fa', '#5f3dc4', '#3b2a80'); const cx = w / 2; const cy = h * 0.62; const R = Math.min(w, h) * 0.32;
  const spines = Math.max(6, Math.round(w * 1.4));
  for (let i = 0; i < spines; i += 1) { const a = Math.PI + (i / (spines - 1)) * Math.PI; for (let k = R; k < R * 1.8; k += 0.7) p.set(Math.round(cx + Math.cos(a) * k), Math.round(cy + Math.sin(a) * k), body[2]); }
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const d = Math.hypot(x + 0.5 - cx, (y + 0.5 - cy) * 1.1); if (d <= R && y < h) p.set(x, y, d < R * 0.5 && x < cx ? body[0] : body[1]); }
  return p;
}

// ---------- the ways in: one for each shortcut, over or beside its gap ----------
/** An arch over the gap: two posts and a bowed top (o: tones [light, mid, dark], snow, hole: a dark mouth). */
function archPic(w, h, seed, o) {
  const p = new Pic(w, h); const t = o.tones; const th = Math.max(1, Math.round(w * 0.12)); const top = Math.max(2, Math.round(h * 0.22));
  if (o.hole) for (let y = top; y < h; y += 1) for (let x = th; x < w - th; x += 1) { const u = (x - w / 2) / (w / 2 - th); if (y > top + Math.abs(u) * h * 0.12) p.set(x, y, lit(C('#1b1430'), 0.08 + 0.1 * (y / h))); }
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const u = (x + 0.5 - w / 2) / (w / 2); const bow = top * (1 - u * u * 0.6);
    const post = x < th || x >= w - th; const beam = y < bow;
    if (!post && !beam) continue;
    if (post && y < bow * 0.4 && !beam) continue;
    let c = (post ? (x < th ? x < th / 2 : x < w - th / 2) : y < bow * 0.45) ? t[0] : t[1];
    if (h2(x >> 1, y >> 1, seed) < 0.18) c = t[2];
    if (o.snow && y < Math.max(1, bow * 0.35)) c = h2(x, 0, seed) < 0.8 ? WHITE : PALE;
    if (o.weed && post && h2(x, y >> 1, seed + 2) < 0.3) c = C('#2f9e44');
    p.set(x, y, c);
  }
  return p;
}
/** Two things standing either side of the gap: paint(w, h, seed) each, on a picture as wide as the gap. */
function* pairPic(w, h, seed, o) {
  const p = new Pic(w, h); const pw = Math.max(1, Math.round(w * o.part)); const ph = Math.max(1, Math.round(h * (o.tall ?? 1)));
  const a = yield* run(o.paint(pw, ph, seed)); const b = yield* run(o.paint(pw, ph, seed + 7));
  p.stamp(a, 0, h - ph); p.stamp(b, w - pw, h - ph, o.flip !== false);
  return p;
}
function balePic(w, h, seed) { // a round hay bale, seen end on: spiral rings
  const p = new Pic(w, h); const cx = w / 2; const cy = h / 2; const R = Math.min(w, h) / 2;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (d > R) continue; const ring = Math.round(d / Math.max(1.5, R / 4)) % 2; p.set(x, y, d > R - 1 ? HAY[3] : ring ? HAY[1] : x + y < w ? HAY[0] : HAY[2]); }
  return p;
}
function bankPic(w, h, seed) { // a snowbank hung with icicles
  const p = new Pic(w, h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const dx = (x + 0.5 - w / 2) / (w / 2); const dy = (y + 0.5 - h * 0.62) / (h * 0.62); if (dx * dx + dy * dy > 1 || y > h * 0.62) continue;
    p.set(x, y, dy < -0.4 ? WHITE : dx > 0.3 ? ICE[2] : ICE[1]);
  }
  const n = Math.max(2, Math.round(w / 4));
  for (let i = 0; i < n; i += 1) { const x = Math.round(((i + 0.5) / n) * w); const len = Math.round(h * (0.2 + 0.25 * h2(i, 0, seed))); for (let k = 0; k < len; k += 1) p.set(x, Math.round(h * 0.6) + k, k < len / 2 ? ICE[2] : ICE[3]); }
  return p;
}
function ropePostsPic(w, h, seed, o) { // two posts with a rope between them, along the bridge's start
  const p = new Pic(w, h); const th = Math.max(1, Math.round(w / 16)); const wood = o.wood || BARK; const rope = C(o.rope || '#e9d2b4');
  for (const x0 of [0, w - th]) for (let y = Math.round(h * 0.1); y < h; y += 1) for (let i = 0; i < th; i += 1) p.set(x0 + i, y, i === 0 && th > 1 ? lit(wood[0], 0.2) : wood[0]);
  for (let x = th; x < w - th; x += 1) { const u = (x - w / 2) / (w / 2); p.set(x, Math.round(h * (0.18 + 0.12 * (1 - u * u))), rope); }
  if (o.snow) for (const x0 of [0, w - th]) for (let i = -1; i <= th; i += 1) p.set(x0 + i, Math.round(h * 0.1) - 1, WHITE);
  return p;
}
function* appleTreePic(w, h, seed, o) {
  const p = yield* crownSteps(w, h, seed, { leaf: o.leaf || LEAF, trunk: BARK }, { crown: 0.7 });
  const r = rng(seed + 9); const n = Math.max(2, Math.round(w / 5));
  for (let i = 0; i < n; i += 1) { const x = Math.round(w * (0.15 + r() * 0.7)); const y = Math.round(h * (0.12 + r() * 0.45)); if (p.on(x, y)) { p.set(x, y, C('#e03131')); if (w > 24) p.set(x + 1, y, C('#c92a2a')); } }
  return p;
}
function bubbleColumnPic(w, h, seed) { // a little anemone puffing a column of bubbles
  const p = anemonePic(w, Math.max(2, Math.round(h * 0.3)), seed); const q = new Pic(w, h); q.stamp(p, 0, h - p.h);
  for (let k = 0; k < 6; k += 1) { const y = Math.round(h * (0.62 - k * 0.11)); const x = Math.round(w / 2 + Math.sin(k * 1.7 + seed) * w * 0.15); const r2 = Math.max(0, Math.round(w / 12) - (k > 3 ? 1 : 0)); for (let j = -r2; j <= r2; j += 1) for (let i = -r2; i <= r2; i += 1) if (i * i + j * j <= r2 * r2 + 0.5) q.set(x + i, y + j, i + j < 0 ? WHITE : C('#a5d8ff')); }
  return q;
}
function turtlePic(w, h, seed) { // a green sea turtle from behind: the shell's plates, the back flippers out
  const p = new Pic(w, h); const sh = pal('#8ce99a', '#40c057', '#2b8a3e', '#1b5e20'); const skin = pal('#c0eb75', '#82c91e');
  const cx = w / 2; const cy = h * 0.55;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const fl = Math.abs(x + 0.5 - cx) > w * 0.28 && y > h * 0.6 && Math.abs(x + 0.5 - cx) < w * 0.5 && (y - h * 0.6) < (h * 0.35) * (1 - (Math.abs(x + 0.5 - cx) - w * 0.28) / (w * 0.22));
    if (fl) { p.set(x, y, (x + y) % 5 ? skin[1] : skin[0]); continue; }
    const dx = (x + 0.5 - cx) / (w * 0.36); const dy = (y + 0.5 - cy) / (h * 0.45); const e = dx * dx + dy * dy; if (e > 1) continue;
    const plate = (Math.round(dx * 2.2 + 3) + Math.round(dy * 2 + 3)) % 2;
    p.set(x, y, e > 0.8 ? sh[3] : dy < -0.5 ? sh[0] : plate ? sh[1] : sh[2]);
  }
  return p;
}
function flukePic(w, h, seed) { // a whale's tail lifting out of the sea floor's sand beside the gap
  const p = new Pic(w, h); const t = pal('#4c6ef5', '#364fc7', '#1e2a78', '#dbe4ff');
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const u = (x + 0.5 - w / 2) / (w / 2); const v = y / h;
    const stalk = Math.abs(u) < 0.16 + v * 0.1 && v > 0.35;
    const lobe = v < 0.45 && Math.abs(u) > 0.05 && v > 0.1 + 0.25 * (1 - Math.abs(u)) * Math.abs(u) * 2 && v < 0.2 + 0.3 * (1 - Math.abs(u));
    if (!stalk && !lobe) continue;
    p.set(x, y, v > 0.85 ? t[3] : u < -0.1 ? t[0] : u > 0.2 ? t[2] : t[1]);
  }
  return p;
}

/**
 * Each shortcut's way in: life [w, h] (fine px, centered on the gap), its painter, and for a jump
 * its ramp (launch). Kinds without their own (the plain maps) use their kind's.
 */
const kindWay = {
  tunnel: (o) => ({ life: [72, 60], paint: (w, h, s) => archPic(w, h, s, { tones: o.wood || pal('#8a5a34', '#6e4520', '#4a2e16'), snow: o.snow }) }),
  // a jump's way in: two striped marker poles either side of the gap (its own ramp is just inside)
  jump: () => ({ life: [68, 44], paint: (w, h, s) => pairPic(w, h, s, { part: 0.12, paint: (a, b) => postPic(a, b) }) }),
  ice: () => ({ life: [80, 26], paint: (w, h, s) => pairPic(w, h, s, { part: 0.34, paint: bankPic }) }),
  bridge: (o) => ({ life: [64, 34], paint: (w, h, s) => ropePostsPic(w, h, s, { snow: o.snow }) }),
  ride: (o) => ({ life: [72, 40], paint: (w, h, s) => pairPic(w, h, s, { part: 0.18, paint: (a, b, q) => signPic(a, b, q, { col: '#ffd43b', side: 1, snow: o.snow }) }) }),
};
export const WAYINS = {
  'fox-den': (o) => ({ life: [76, 62], paint: (w, h, s) => { const a = archPic(w, h, s, { tones: pal('#8a6a54', '#5a3a22', '#3a2416'), snow: o.snow, hole: true }); return a; } }),
  'hay-ramp': () => ({ life: [84, 30], paint: (w, h, s) => pairPic(w, h, s, { part: 0.3, tall: 0.95, paint: balePic }), launch: { life: [64, 30], paint: (w, h, s) => kickerPic(w, h, s, { face: pal('#fff3bf', '#ffe066', '#f2c94c', '#d4a72c', '#9c7417'), mark: '#e03131', bales: true }) } }),
  creek: () => ({ life: [80, 26], paint: (w, h, s) => pairPic(w, h, s, { part: 0.34, paint: bankPic }) }),
  'log-bridge': (o) => ({ life: [64, 34], paint: (w, h, s) => ropePostsPic(w, h, s, { snow: o.snow }) }),
  orchard: (o) => ({ life: [96, 70], paint: (w, h, s) => pairPic(w, h, s, { part: 0.4, paint: (a, b, q) => appleTreePic(a, b, q, { leaf: o.autumn ? AUTUMN : LEAF }) }) }),
  'pond-bridge': () => ({ life: [72, 52], paint: (w, h, s) => archPic(w, h, s, { tones: pal('#e7f5ff', '#a5d8ff', '#74c0fc') }) }),
  'kelp-gap': () => ({ life: [76, 70], paint: (w, h, s) => archPic(w, h, s, { tones: pal('#7ce0b0', '#34a874', '#1c7a5a'), weed: true }) }),
  current: () => ({ life: [80, 56], paint: (w, h, s) => pairPic(w, h, s, { part: 0.3, paint: bubbleColumnPic }) }),
  'sea-cave': () => ({ life: [80, 64], paint: (w, h, s) => archPic(w, h, s, { tones: pal('#9fb4c8', '#6e8296', '#4c5e72'), hole: true }) }),
  'coral-arch': () => ({ life: [76, 58], paint: (w, h, s) => archPic(w, h, s, { tones: pal('#ffa8a8', '#f783ac', '#c2255c') }) }),
  turtle: () => ({ life: [96, 36], paint: (w, h, s) => pairPic(w, h, s, { part: 0.36, paint: turtlePic }) }),
  'whale-wake': () => ({ life: [96, 64], paint: (w, h, s) => pairPic(w, h, s, { part: 0.34, paint: flukePic }), launch: { life: [64, 30], paint: (w, h, s) => kickerPic(w, h, s, { face: pal('#d0ebff', '#a5d8ff', '#74c0fc', '#4dabf7', '#1c7ed6'), foam: true }) } }),
};
const BIG_RAMP = (o) => ({ life: [64, 30], paint: (w, h, s) => kickerPic(w, h, s, o.snow ? {} : { face: pal('#ffffff', '#f2f6fb', '#dbe6f2', '#bccddf', '#93a8c4') }) });

/** The look of a map in a season: own (its own things) or plain (the meadow's, tinted), snow on things, autumn. */
export function lookOf(map, season) {
  const hill = hillFor(map, season);
  const own = hill.id === 'bg-meadow' || hill.id === 'bg-ocean' || !!HILL_LOOKS[hill.id];
  return { hill, id: hill.id, own, sea: hill.id === 'bg-ocean', snow: hill.snowy && hill.surface === 'snow', autumn: hill.surface === 'leaves', green: !hill.snowy && hill.id === 'bg-meadow' };
}

/** Five tones from a light and a dark color (the plain maps' trees). */
const fiveOf = (a, b) => [lit(C(a), 0.3), C(a), mixc(a, b, 0.5), C(b), lit(C(b), -0.3)];

/**
 * Each kind: life: (v) => [w, h] at life size for variant v (fine pixels); paint(w, h, seed, o); ink:
 * an ink ring from this step up; sink: rows of the foot that stand in the snow; n: variants.
 */
export function kindsFor(map, season) {
  const L = lookOf(map, season); const snow = L.snow; const hz = L.hill.hazards;
  const props = L.hill.pal.props;
  const leaf = L.own ? (L.autumn ? AUTUMN : PINE) : fiveOf(props[0], props[1]);
  const trunk = L.own ? BARK : pal(props[2] || '#8a5a34', lit(C(props[2] || '#8a5a34'), -0.3));
  const stone = L.own ? STONE : [lit(C(L.hill.pal.ground[0]), 0.4), mixc(STONE[1], L.hill.pal.ground[1], 0.4), mixc(STONE[2], L.hill.pal.ground[2], 0.4), STONE[3]];
  const flat = pal('#ffffff', '#f2f6fb', '#dbe6f2', '#bccddf', '#93a8c4');
  const K = {
    kicker: { life: () => [60, 20], paint: (w, h, s) => kickerPic(w, h, s, snow ? {} : { face: flat }), ink: 4, sink: 0 },
    bigkick: { life: () => [80, 32], paint: (w, h, s) => kickerPic(w, h, s, snow ? {} : { face: flat }), ink: 4, sink: 0 },
    flagR: { life: () => [15, 40], paint: (w, h, s, o) => flagPic(w, h, s, { col: '#e03131', side: o.v ? -1 : 1 }), sink: 0, foot: 'pole', n: 2 },
    flagB: { life: () => [15, 40], paint: (w, h, s, o) => flagPic(w, h, s, { col: '#1c7ed6', side: o.v ? -1 : 1 }), sink: 0, foot: 'pole', n: 2 },
    flagY: { life: () => [15, 40], paint: (w, h, s, o) => flagPic(w, h, s, { col: '#fab005', side: o.v ? -1 : 1 }), sink: 0, foot: 'pole', n: 2 },
    // v: rarity x 2 + (pointing right ? 1 : 0)
    sign: { life: () => [30, 34], paint: (w, h, s, o) => signPic(w, h, s, { side: o.v % 2 ? 1 : -1, col: RARITY_COLORS[RARITIES[o.v >> 1]], snow }), ink: 3, sink: 1, n: 6 },
    finpost: { life: () => [8, 70], paint: (w, h) => postPic(w, h), sink: 0 },
    banner: { life: () => [360, 14], paint: (w, h) => bannerPic(w, h), sink: 0, lift: 56 },
    machine: { life: () => [26, 30], paint: (w, h, s) => machinePic(w, h, s), ink: 4, sink: 1 },
  };
  const HL = HILL_LOOKS[L.id];
  if (HL) Object.assign(K, HL.kinds(L, TOOLS));
  else if (L.sea) Object.assign(K, {
    brain: { life: (v) => [28 + v * 4, 18 + v * 3], paint: (w, h, s) => brainPic(w, h, s), ink: 4, sink: 1, n: 3 },
    branch: { life: (v) => [34 + v * 6, 40 + v * 8], paint: (w, h, s) => branchPic(w, h, s), sink: 1, n: 3 },
    fan: { life: (v) => [36 + v * 5, 34 + v * 5], paint: (w, h, s) => fanPic(w, h, s), sink: 1, n: 3 },
    kelp: { life: (v) => [26 + v * 4, 90 + v * 14], paint: (w, h, s) => kelpPic(w, h, s), sink: 1, n: 3 },
    anemone: { life: (v) => [26 + v * 3, 20 + v * 2], paint: (w, h, s) => anemonePic(w, h, s), sink: 1, n: 3 },
    rock: { life: (v) => [24 + v * 4, 15 + v * 2], paint: (w, h, s) => rockPic(w, h, s, { tones: pal('#9fb4c8', '#6e8296', '#4c5e72', '#34445a') }), ink: 4, sink: 1, n: 3 },
    clam: { life: () => [24, 14], paint: (w, h, s) => clamPic(w, h, s), ink: 4, sink: 1 },
    urchin: { life: () => [20, 16], paint: (w, h, s) => urchinPic(w, h, s), ink: 4, sink: 1 },
    post: { life: () => [22, 30], paint: (w, h, s) => branchPic(w, h, s), sink: 1 },
  });
  else {
    Object.assign(K, {
      pine: { life: (v) => [34 + v * 5, 84 + v * 12], paint: (w, h, s) => pineTree(w, h, s, { leaf: L.own ? PINE : leaf, trunk }, { snow }), sink: 1, n: 3 },
      bush: { life: (v) => [30 + v * 5, 18 + v * 3], paint: (w, h, s) => crownSteps(w, h, s, { leaf: snow ? FROST : L.own ? (L.autumn ? AUTUMN : BUSH) : leaf, trunk }, { crown: 1, trunk: 0 }), sink: 1, n: 3 },
      post: { life: () => [18, 38], paint: (w, h, s) => pineTree(w, h, s, { leaf: L.own ? SPRUCE : leaf, trunk: DARKBARK }, { snow }), sink: 1 },
    });
    if (L.own) Object.assign(K, {
      oak: snow
        ? { life: (v) => [56 + v * 6, 76 + v * 8], paint: (w, h, s, o) => bareTree(w, h, s, pal('#8a6a54', '#4a3428'), { snow: true, depth: SIZES[o.k] < 0.3 ? 2 : SIZES[o.k] < 0.6 ? 3 : 4 }), sink: 1, n: 3 }
        : { life: (v) => [56 + v * 6, 76 + v * 8], paint: (w, h, s) => crownSteps(w, h, s, { leaf: L.autumn ? AUTUMN : LEAF, trunk: BARK }, {}), sink: 1, n: 3 },
      rock: { life: (v) => [24 + v * 4, 15 + v * 2], paint: (w, h, s) => rockPic(w, h, s, { snow }), ink: 4, sink: 1, n: 3 },
      stump: { life: (v) => [17 + v * 2, 16 + v * 2], paint: (w, h, s) => stumpPic(w, h, s, { snow }), ink: 4, sink: 1, n: 3 },
      log: { life: (v) => [50 + v * 4, 13 + v], paint: (w, h, s) => logPic(w, h, s, { snow, moss: L.green }), ink: 4, sink: 1, n: 3 },
    });
    else {
      // a broad tree in the hill's colors (bare and snowy in a snowy winter)
      K.oak = snow
        ? { life: (v) => [56 + v * 6, 76 + v * 8], paint: (w, h, s, o) => bareTree(w, h, s, [trunk[0], trunk[1]], { snow: true, depth: SIZES[o.k] < 0.3 ? 2 : SIZES[o.k] < 0.6 ? 3 : 4 }), sink: 1, n: 3 }
        : { life: (v) => [56 + v * 6, 76 + v * 8], paint: (w, h, s) => crownSteps(w, h, s, { leaf, trunk }, {}), sink: 1, n: 3 };
    }
    if (!L.own) for (const [i, kind] of hz.entries()) {
      // the hill's own hazards, for now as the meadow's rock, stump and log in its colors
      K[kind] = i === 1 ? { life: (v) => [17 + v * 2, 16 + v * 2], paint: (w, h, s) => stumpPic(w, h, s, { snow, bark: trunk }), ink: 4, sink: 1, n: 3 }
        : { life: (v) => [24 + v * 4, 15 + v * 2], paint: (w, h, s) => rockPic(w, h, s + i * 13, { snow, tones: stone }), ink: 4, sink: 1, n: 3 };
    }
  }
  // the ways in (and the jumps' ramps) of every shortcut on this hill
  for (const sc of courseFor(L.id).shortcuts) {
    const mine = HL?.wayins[sc.id] || (L.own && WAYINS[sc.id]);
    const own = mine ? mine({ snow, autumn: season === 'autumn' }, TOOLS) : kindWay[sc.kind]({ snow });
    if (own) K[`wayin-${sc.id}`] = { life: () => own.life, paint: own.paint, ink: 4, sink: 0 };
    if (sc.kind === 'jump') { const lr = own?.launch || BIG_RAMP({ snow }); K[`launch-${sc.id}`] = { life: () => lr.life, paint: lr.paint, ink: 4, sink: 0 }; }
  }
  return K;
}

/** skiart.js's painters, for js/skihills.js. */
const TOOLS = { SIZES, rockPic, kickerPic, archPic, pairPic, signPic, postPic, balePic, logPic, run };

/** One size of one thing (its frame f): the picture alone, before it is put on a canvas. A generator (big ones in a few steps). */
export function* thingPic(K, kind, v, k, haze, bannerW, f = 0) {
  const d = K[kind]; const s = SIZES[k];
  let [lw, lh] = d.life(v);
  if (kind === 'banner' && bannerW) lw = bannerW;
  const w = Math.max(1, Math.round(lw * s)); const h = Math.max(1, Math.round(lh * s));
  let pic = yield* run(d.paint(w, h, 11 + v * 37 + kind.length * 101, { k, v, f }));
  if (w * h > 6000) yield; // (a big one: its ink ring in a step of its own)
  let ax = (w - 1) / 2; let ay = h - 1 - Math.round((d.sink || 0) * Math.min(1, s * 2));
  if (d.foot === 'pole') ax = v ? w - 1 : 0;
  if (d.foot === 'flagpole') ax = v ? 0 : w - 1; // (a wind flag: its pole on the side the wind comes from)
  if (d.ink != null && k >= d.ink) { pic = inked(pic); ax += 1; ay += 1; }
  if (k < 3 && haze) { const q = HAZE[k]; for (let i = 0; i < pic.d.length; i += 4) if (pic.d[i + 3]) { pic.d[i] += (haze[0] - pic.d[i]) * q; pic.d[i + 1] += (haze[1] - pic.d[i + 1]) * q; pic.d[i + 2] += (haze[2] - pic.d[i + 2]) * q; } }
  return { ax: Math.round(ax), ay, w: pic.w, h: pic.h, lift: d.lift ? Math.round(d.lift * s) : 0, pic };
}

/** One size of one thing: { c: canvas, ax, ay, w, h, lift, pic } (ax, ay: the middle of its foot). A generator (big ones in a few steps). */
function* painted(K, kind, v, k, haze, bannerW, f = 0) {
  const t = yield* thingPic(K, kind, v, k, haze, bannerW, f);
  return { ...t, c: t.pic.canvas(), u32: new Uint32Array(t.pic.d.buffer) };
}

/**
 * Paints every size of every thing a slope needs, one picture a step (a generator: skiview.js runs
 * it a slice at a time before "Go"). kinds: only these (the finish banner, painted for each slope).
 * Fills into.L with `${kind}:${v}` -> [13 sizes] and counts into.count.
 */
export function* paintSteps(map, season, haze, bannerW, into, kinds = null) {
  const K = kindsFor(map, season);
  for (const kind of kinds || Object.keys(K)) {
    const d = K[kind]; if (!d) continue;
    // (a thing with two frames: the second is its own kind, `${kind}~1`, shown by turns d.fps times a second)
    for (let f = 0; f < (d.frames || 1); f += 1) {
      const name = f ? `${kind}~${f}` : kind;
      if (f) (into.alt ||= {})[kind] = { kind: name, fps: d.fps || 3 };
      for (let v = 0; v < (d.n || 1); v += 1) {
        const row = [];
        for (let k = 0; k < SIZES.length; k += 1) { into.at = `${name}:${v}:${k}`; row.push(yield* painted(K, kind, v, k, haze, bannerW, f)); into.count += 1; yield; }
        into.L.set(`${name}:${v}`, row);
      }
    }
  }
}

// ---------- the ground's colors ----------
/**
 * The ground's materials for a map in a season: each a near color, fading to the haze in a few
 * dithered steps (skiview.js). Snow in winter (and on the glacier); the map's own ground otherwise,
 * with a band of snow down it.
 */
export function groundTones(map, season) {
  const L = lookOf(map, season); const own = hillGround(L.id, season, L);
  const base = baseTones(L);
  return own ? { ...base, ...own.tones } : base;
}
/** The ground's texture (the finished hills): see js/skihills.js hillGround. */
export function groundTex(map, season) { const L = lookOf(map, season); return hillGround(L.id, season, L)?.tex || null; }
/** What a chute's floor is made of, where its shortcut has its own: { under, deck, hi (a bridge), bank, bankLo, ice (an ice chute), lane, line (a ride) }. */
export function floorOf(map, id) { return HILL_LOOKS[map]?.floors?.[id] || null; }

function baseTones(L) {
  const common = { band: '#ffffff', bandRung: '#e6eef8', ice: '#a5d8ff', iceHi: '#e7f5ff', powder: '#ffffff', powderHi: '#e8eef8', glint: '#ffffff', mark: '#e03131', ring: '#ff922b', light: '#fff9db', bank: '#ffffff', bankLo: '#a5c8e8', pond: '#4d8fc4', pondIce: '#d0ebff', trench: '#1e3a5f', coral: '#f783ac', coralHi: '#ffc9de', log: '#8a5a34', logHi: '#b07a48', gully: '#4c6a8c' };
  if (L.sea) return { ...common,
    floor: '#c9ab6e', floorDark: '#b8975a', deep: '#e3cc96', piste: '#efd8a2', rung: '#e2c78c', edge: '#c8a464',
    ice: '#bfe8f7', powder: '#78b874', powderHi: '#a8d8a0', shadow: '#b89a60', lane: '#e8d6a8', gully: '#3a6e96', track: '#d9bf86', print: '#a88a54', mark: '#e8590c', light: '#fff4c4', bankLo: '#bfe8f7' };
  if (L.hill.snowy) return { ...common,
    floor: '#d8e2ee', floorDark: '#c4d2e4', deep: '#ffffff', piste: '#f1f5fb', rung: '#dfe8f3', edge: '#c3d2e4',
    shadow: '#c4d0e2', lane: '#eef3f9', track: '#cfdbea', print: '#9aaec6', bandRung: '#ffffff' };
  // the map's own ground: its hill colors (the meadow's grass or leaves), the snow band on it
  const g = L.hill.pal.ground; const mx = (a, b, t) => { const c = mixc(a, b, t); return `#${c.map((n) => n.toString(16).padStart(2, '0')).join('')}`; };
  return { ...common,
    floor: mx(g[1], g[2], 0.5), floorDark: g[2], deep: g[1], piste: g[0], rung: mx(g[0], g[1], 0.3), edge: mx(g[0], g[2], 0.5),
    shadow: mx(g[0], g[2], 0.45), lane: mx(g[0], '#ffffff', 0.35), track: mx(g[0], g[1], 0.45), print: g[2], powder: '#f8f9fa' };
}
