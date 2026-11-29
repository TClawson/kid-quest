// Pictures of the map chasers (chasers.js) for the sled and ski games: a yeti, Bigfoot, a
// gorilla, a giant gummy bear, two dragons, a big wave, a lava flow, a comet, a shark and a
// flying saucer. Game pixels (the size of the buddies, a head taller), shaded from the top with
// a dark outline, like the rest of the 16-bit art. Every chaser faces RIGHT (it runs after the
// buddy, down the hill).
//
// Frames: 'run0' / 'run1' (the run cycle), 'tell' (winding up: crouched, mouth open),
// 'dash' (the lunge, long and low), 'cheer0' / 'cheer1' (it got you: arms up, laughing).
// chaserPic(id, frame) answers a canvas with .feet (the y of the ground under it) and .nose
// (the x of its front edge), cached in memory (willReadFrequently: the tablet can wipe GPU
// canvases, see lostCanvas).
import { canvas } from './play.js';
import { Buf, inEll, line, ramp, mix, lostCanvas } from './pixelkit.js';
import { CHASERS } from './chasers.js';

const INK = '#1b1430';
export const FRAMES = ['run0', 'run1', 'tell', 'dash', 'cheer0', 'cheer1'];
const G = 40; // the ground line in the drawing
const cache = new Map();

/** A chaser picture (a canvas facing right), cached by id + frame. */
export function chaserPic(id, frame = 'run0') {
  const key = `${id}|${frame}`;
  if (cache.has(key) && !lostCanvas(cache.get(key))) return cache.get(key);
  const ch = CHASERS[id] || CHASERS.yeti;
  const b = new Buf(64, 52, 4);
  const shade = BODIES[ch.body](b, ch.pal, frame, ch) || {};
  finish(b, ch.pal, shade);
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  b.each((x, y) => { if (b.get(x, y)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } });
  const c = canvas(x1 - x0 + 1, y1 - y0 + 1);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  b.each((x, y) => { const col = b.get(x, y); if (col) { ctx.fillStyle = col; ctx.fillRect(x - x0, y - y0, 1, 1); } });
  c.feet = (shade.feet ?? G) - y0;
  c.nose = x1 - x0;
  c.mid = Math.round((shade.mid ?? 22) - x0);
  cache.set(key, c);
  return c;
}

// ---------- drawing helpers ----------
const ell = (b, cx, cy, rx, ry, tag) => b.fill(Math.floor(cx - rx - 1), Math.floor(cy - ry - 1), Math.ceil(rx * 2 + 3), Math.ceil(ry * 2 + 3), (x, y) => (inEll(x, y, cx, cy, rx, ry) ? tag : null), tag);
const thick = (b, x0, y0, x1, y1, w, tag) => line(Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1), (x, y) => b.rect(x - Math.floor(w / 2), y - Math.floor(w / 2), w, w, tag, tag));
const dot = (b, x, y, col, tag = 'fx') => b.set(Math.round(x), Math.round(y), col, tag);
const tri = (b, pts, tag) => {
  const [a, c, d] = pts;
  const xs = pts.map((p) => p[0]); const ys = pts.map((p) => p[1]);
  const s = (p, q, r) => (p[0] - r[0]) * (q[1] - r[1]) - (q[0] - r[0]) * (p[1] - r[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y += 1) for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x += 1) {
    const p = [x + 0.5, y + 0.5]; const d1 = s(p, a, c); const d2 = s(p, c, d); const d3 = s(p, d, a);
    if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) b.set(x, y, tag, tag);
  }
};

/** Eyes: open (o), cross (angry brows, chasing), shut (^ ^ laughing). */
function eyes(b, x, y, mode, gap = 4, white = '#ffffff') {
  for (const dx of [0, gap]) {
    if (mode === 'shut') { dot(b, x + dx - 1, y, INK); dot(b, x + dx, y - 1, INK); dot(b, x + dx + 1, y, INK); continue; }
    dot(b, x + dx, y, white); dot(b, x + dx + 1, y, white); dot(b, x + dx, y + 1, white); dot(b, x + dx + 1, y + 1, INK); dot(b, x + dx, y + 1, INK);
    if (mode === 'cross') { dot(b, x + dx - 1, y - 2 + (dx ? 1 : 0), INK); dot(b, x + dx, y - 1 - (dx ? 0 : 0), INK); dot(b, x + dx + 1, y - 1 - (dx ? 1 : 0), INK); dot(b, x + dx + (dx ? 1 : -1), y - 2 + (dx ? -1 : 1), INK); }
  }
}
/** A mouth: grin (closed smile), roar (open, teeth), laugh (wide open, tongue). */
function mouth(b, x, y, mode, w = 5, inside = '#4c2a6b') {
  if (mode === 'grin') { for (let i = 0; i < w; i += 1) dot(b, x + i, y + (i === 0 || i === w - 1 ? 0 : 1), INK); return; }
  const h = mode === 'laugh' ? 4 : 3;
  for (let i = 0; i < w; i += 1) for (let j = 0; j < h; j += 1) {
    const edge = j === 0 || j === h - 1 || i === 0 || i === w - 1;
    if ((i === 0 || i === w - 1) && (j === 0 || j === h - 1)) continue;
    dot(b, x + i, y + j, edge ? INK : inside);
  }
  if (mode === 'roar') for (let i = 1; i < w - 1; i += 2) { dot(b, x + i, y + 1, '#ffffff'); dot(b, x + i, y + h - 2, '#ffffff'); }
  if (mode === 'laugh') { dot(b, x + 1, y + 1, '#ffffff'); dot(b, x + w - 2, y + 1, '#ffffff'); for (let i = 1; i < w - 1; i += 1) dot(b, x + i, y + h - 2, '#ff8787'); }
}

// ---------- the bodies ----------
const BODIES = {};

/** Yeti, Bigfoot, gorilla, gummy bear: big, round, long arms, flat feet. */
BODIES.biped = function biped(b, pal, frame, ch) {
  const gum = pal.gummy; const ape = ch.id === 'gorilla';
  if (frame === 'dash') {
    // the belly slide: flat out, arms out front, feet kicking behind
    const y = G - 6;
    thick(b, 8, y + 1, 1, y - 1, 4, 'dark'); thick(b, 10, y + 2, 2, y + 3, 4, 'fur');
    ell(b, 20, y, 13, 6, 'fur');
    if (ape) ell(b, 18, y - 3, 9, 3, 'silver');
    thick(b, 30, y - 2, 43, y - 4, 3, 'fur'); ell(b, 44, y - 4, 2.5, 2, 'face');
    ell(b, 34, y - 6, 7, 6, 'fur'); ell(b, 37, y - 5, 4.5, 3.8, 'face');
    eyes(b, 35, y - 8, 'cross', 4); mouth(b, 36, y - 4, 'roar', 5, pal.mouth);
    if (!gum) for (let x = 9; x < 31; x += 3) dot(b, x, y + 6, pal.dark, 'dark');
    if (gum) { dot(b, 14, y - 3, '#ffffff'); dot(b, 15, y - 4, '#ffffff'); }
    return { feet: G, mid: 22 };
  }
  const cheer = frame.startsWith('cheer'); const tell = frame === 'tell';
  const up = frame === 'run1' || frame === 'cheer1' ? 1 : 0;
  const bx = tell ? 19 : 20; const by = (tell ? 26 : 22) - up;
  const hx = bx + (tell ? 7 : cheer ? 1 : 5); const hy = by - (tell ? 9 : 12);
  // legs and big feet
  const step = frame === 'run0' ? 1 : frame === 'run1' ? -1 : 0;
  const legs = tell ? [[-5, -8], [5, 3]] : cheer ? [[-4, -5], [4, 5]] : [[-3, -3 - 6 * step], [3, 3 + 6 * step]];
  for (const [i, [hip, foot]] of legs.entries()) {
    const fy = cheer && up ? G - 2 : G - 1;
    thick(b, bx + hip, by + 6, bx + foot, fy - 1, 4, i === 0 ? 'dark' : 'fur');
    ell(b, bx + foot + 1, fy, 3.5, 1.6, 'sole');
  }
  // the far arm (behind the body)
  if (cheer) thick(b, bx - 4, by - 5, bx - 9, by - 16 - up * 2, 3, 'dark');
  else if (tell) thick(b, bx - 2, by - 5, bx + 8, by - 9, 3, 'dark');
  else thick(b, bx - 1, by - 5, bx + (step > 0 ? -9 : 9), by + 2, 3, 'dark');
  // the body, shaggy edges
  ell(b, bx, by, 9, 10, 'fur');
  if (ape) ell(b, bx - 2, by - 4, 7, 5, 'silver');
  if (gum) { ell(b, bx + 1, by + 2, 5, 5, 'face'); }
  else if (!ape) for (let a = 0.3; a < Math.PI - 0.3; a += 0.35) { const x = Math.round(bx + Math.cos(a) * 9); const y = Math.round(by + Math.sin(a) * 10); b.set(x, y + 1, 'fur', 'fur'); if (Math.round(a * 10) % 2) b.set(x, y + 2, 'fur', 'fur'); }
  else ell(b, bx + 3, by + 2, 4, 5, 'face');
  // the head
  ell(b, hx, hy, 7, 6.5, 'fur');
  if (gum) { ell(b, hx - 5, hy - 6, 2.5, 2.5, 'fur'); ell(b, hx + 5, hy - 6, 2.5, 2.5, 'fur'); }
  else if (ape) { ell(b, hx - 6, hy, 1.5, 2, 'face'); }
  else for (const [dx, dy] of [[-7, 2], [-7, 4], [7, 3], [-2, -7], [1, -7], [4, -6]]) b.set(hx + dx, hy + dy, 'fur', 'fur');
  ell(b, hx + 2, hy + 1, ape ? 5 : 4.5, ape ? 4.5 : 4, 'face');
  if (ape) for (let x = -2; x <= 6; x += 1) b.set(hx + x, hy - 3, 'dark', 'dark'); // brow
  eyes(b, hx - 1, hy - 1, cheer ? 'shut' : 'cross', 4);
  dot(b, hx + 2, hy + 2, pal.dark); dot(b, hx + 3, hy + 2, pal.dark); // nose
  mouth(b, hx, hy + 3, cheer ? 'laugh' : tell ? 'roar' : 'grin', 5, pal.mouth);
  if (gum) { dot(b, hx - 4, hy - 2, '#ffffff'); dot(b, hx - 3, hy - 3, '#ffffff'); dot(b, bx - 5, by - 3, '#ffffff'); dot(b, bx - 4, by - 4, '#ffffff'); dot(b, bx - 5, by - 2, '#ffe3ea'); }
  // the near arm, with a big mitt
  let hand;
  if (cheer) hand = [bx + 8, by - 17 - up * 2];
  else if (tell) hand = [bx + 12, by - 6];
  else hand = [bx + (step > 0 ? 10 : -8), by + 3];
  thick(b, bx + 3, by - 5, hand[0], hand[1], 3, 'fur');
  ell(b, hand[0] + 0.5, hand[1] + 0.5, 2.2, 2, 'face');
  if (cheer && ape) { /* beating its chest: the hand goes on the chest on the off frame */ }
  return { feet: G, mid: bx };
};

/** The dragons: runs on its back legs, wings flapping, a long tail; it swoops and breathes puffs. */
BODIES.dragon = function dragon(b, pal, frame) {
  const up = frame === 'run1' || frame === 'cheer1' ? 1 : 0;
  const cheer = frame.startsWith('cheer'); const tell = frame === 'tell'; const dash = frame === 'dash';
  const bx = 20; const by = dash ? G - 8 : cheer ? 22 - up : tell ? 26 : 25 - up;
  // the far wing
  const wingUp = frame === 'run0' || cheer || dash;
  if (dash) tri(b, [[bx - 2, by - 3], [bx - 18, by - 12], [bx - 10, by + 1]], 'wingb');
  else tri(b, [[bx - 1, by - 5], [bx - 10, by - (wingUp ? 22 : 12)], [bx - 15, by - (wingUp ? 8 : 2)]], 'wingb');
  // tail
  const tail = dash ? [[bx - 8, by + 1], [bx - 18, by + 1], [bx - 26, by - 1]] : cheer ? [[bx - 6, by + 6], [bx - 14, by + 12], [bx - 20, by + 8]] : [[bx - 7, by + 3], [bx - 14, by + 8 - up], [bx - 22, by + 6 + up]];
  thick(b, tail[0][0], tail[0][1], tail[1][0], tail[1][1], 4, 'scale');
  thick(b, tail[1][0], tail[1][1], tail[2][0], tail[2][1], 2, 'scale');
  tri(b, [[tail[2][0] - 3, tail[2][1] - 3], [tail[2][0] + 1, tail[2][1]], [tail[2][0] - 3, tail[2][1] + 3]], 'wing');
  // legs
  if (!dash) {
    const step = frame === 'run0' ? 1 : frame === 'run1' ? -1 : 0;
    for (const [i, s] of [[0, -1], [1, 1]]) {
      const fx = bx + s * 3 + (i ? 5 : -5) * step;
      thick(b, bx + s * 3, by + 4, fx, G - 2, 3, i ? 'scale' : 'scaleb');
      ell(b, fx + 1, G - 1, 2.5, 1.2, 'scaleb');
      dot(b, fx + 3, G - 1, '#ffffff'); // claw
    }
  } else { thick(b, bx - 2, by + 4, bx - 9, by + 6, 3, 'scaleb'); thick(b, bx + 4, by + 4, bx - 3, by + 7, 3, 'scale'); }
  // body and belly
  if (dash) { ell(b, bx, by, 12, 5, 'scale'); ell(b, bx + 1, by + 2, 9, 2.5, 'belly'); } else { ell(b, bx, by, 8, 8, 'scale'); ell(b, bx + 3, by + 2, 4.5, 6, 'belly'); }
  // spikes down the back
  for (let k = 0; k < 4; k += 1) { const sx = bx - 8 + k * 3; const sy = dash ? by - 5 : by - 7 + Math.abs(k - 1); dot(b, sx, sy - 1, pal.horn, 'horn'); dot(b, sx, sy - 2, pal.horn, 'horn'); }
  // neck and head
  const hx = dash ? bx + 15 : cheer ? bx + 6 : tell ? bx + 5 : bx + 9;
  const hy = dash ? by - 3 : cheer ? by - 15 : tell ? by - 12 : by - 13;
  thick(b, bx + 4, by - 4, hx - 1, hy + 2, 4, 'scale');
  ell(b, hx, hy, 5, 4, 'scale');
  ell(b, hx + 5, hy + 1.5, 3.5, 2.3, 'scale'); // snout
  thick(b, hx - 3, hy - 3, hx - 7, hy - 7, 2, 'horn'); thick(b, hx - 1, hy - 4, hx - 3, hy - 8, 2, 'horn');
  eyes(b, hx - 1, hy - 1, cheer ? 'shut' : 'cross', 3);
  dot(b, hx + 7, hy, INK); // nostril
  if (tell || cheer) mouth(b, hx + 2, hy + 2, cheer ? 'laugh' : 'roar', 6, '#7a1f1f');
  else for (let i = 0; i < 6; i += 1) dot(b, hx + 2 + i, hy + 3, INK);
  // smoke puffs (cheer) and a flame flicker (tell, dash)
  if (cheer) { ell(b, hx + 10, hy - 3 - up, 1.6, 1.4, 'smoke'); ell(b, hx + 12, hy - 6 - up, 2.2, 2, 'smoke'); }
  if (tell) { dot(b, hx + 9, hy + 3, pal.fire, 'fire'); dot(b, hx + 10, hy + 2, pal.fire, 'fire'); }
  if (dash) { ell(b, hx + 12, hy + 2, 3.5, 2, 'fire'); ell(b, hx + 16, hy + 2, 2.5, 1.5, 'fire'); dot(b, hx + 11, hy + 2, '#fff3bf', 'fx'); }
  // the near wing
  if (dash) tri(b, [[bx + 2, by - 3], [bx - 14, by - 15], [bx - 4, by + 1]], 'wing');
  else tri(b, [[bx + 1, by - 5], [bx - 6, by - (wingUp ? 24 : 13)], [bx - 11, by - (wingUp ? 9 : 1)]], 'wing');
  return { feet: G, mid: bx };
};

/** The wave, the lava flow and the comet: a big rolling mound (a ball with a tail for the comet) with a face. */
BODIES.flow = function flow(b, pal, frame, ch) {
  const cheer = frame.startsWith('cheer'); const tell = frame === 'tell'; const dash = frame === 'dash';
  const ph = frame === 'run1' || frame === 'cheer1' ? 1 : 0;
  if (ch.id === 'comet') {
    const r = dash ? 8 : 10; const cx = dash ? 40 : 30; const cy = dash ? G - 9 : tell ? G - 18 : G - 15 - ph;
    // the tail: streaks streaming back
    for (let i = 0; i < 7; i += 1) {
      const y = cy - r + 3 + i * ((2 * r - 6) / 6); const len = (dash ? 34 : 24) + ((i * 7 + ph * 5) % 9);
      thick(b, cx - 3, y, cx - len, y + (i - 3) * 0.6, i % 2 ? 2 : 3, i % 3 === 0 ? 'top' : i % 3 === 1 ? 'light' : 'main');
    }
    ell(b, cx, cy, r, r, 'main');
    ell(b, cx - 2, cy - 2, r * 0.55, r * 0.5, 'light');
    if (tell) for (const [dx, dy] of [[r + 3, -r], [r + 4, 0], [-2, -r - 3]]) dot(b, cx + dx, cy + dy, '#fff3bf', 'fx');
    eyes(b, cx, cy - 3, cheer ? 'shut' : 'cross', 4);
    mouth(b, cx + 1, cy + 2, cheer ? 'laugh' : tell ? 'roar' : 'grin', 5, '#3b1d6e');
    if (cheer) for (const [dx, dy] of [[-6, -14], [4, -15], [12, -10], [-10, -9]]) { dot(b, cx + dx, cy + dy - ph * 2, '#ffe066', 'fx'); dot(b, cx + dx + 1, cy + dy - ph * 2 + 1, '#ffffff', 'fx'); }
    return { feet: G, mid: cx };
  }
  const lava = ch.id === 'lava';
  // the profile: low at the back, a tall front, curling over at the top (the wave)
  const len = dash ? 58 : 44; const peak = dash ? 13 : tell ? 34 : cheer ? 30 : 28;
  const crest = dash ? len - 6 : len - 12;
  const hAt = (x) => {
    const k = x / crest;
    let h = k <= 1 ? 8 + (peak - 8) * Math.sin(k * Math.PI / 2) ** 1.3 : peak * Math.cos(((x - crest) / (len - crest)) * Math.PI / 2) ** 0.6;
    h += Math.sin(x / 3.5 + ph * 2) * 1.2;
    return Math.max(0, h);
  };
  for (let x = 0; x <= len; x += 1) {
    const h = Math.round(hAt(x));
    for (let y = 0; y < h; y += 1) b.set(x, G - 1 - y, 'main', 'main');
  }
  // the curl over the front (wave) or a drippy front (lava)
  if (!lava && !dash) { ell(b, crest + 6, G - peak + 1, 6, 4, 'main'); ell(b, crest + 8, G - peak + 4, 3, 2, 'fxhole'); }
  // light band, crest and specks
  for (let x = 1; x < len; x += 1) {
    const h = Math.round(hAt(x)); if (h < 3) continue;
    const top = G - h;
    b.set(x, top, 'top', 'top'); if ((x + ph) % 3) b.set(x, top + 1, 'top', 'top');
    if (h > 6) b.set(x, top + 3 + ((x + ph) % 2), 'light', 'light');
    if (lava && (x * 7 + ph * 3) % 11 === 0 && h > 8) { b.set(x, top + 6, 'light', 'light'); b.set(x + 1, top + 7, 'light', 'light'); b.set(x, top + 8, 'light', 'light'); }
    if (!lava && (x * 5) % 13 === 0 && h > 10) b.set(x, top + 7, 'light', 'light');
  }
  if (!lava && !dash) for (let i = 0; i < 6; i += 1) dot(b, crest + 4 + i * 2, G - peak - 1 - ((i + ph) % 3), '#ffffff', 'fx'); // spray
  if (lava) for (let i = 0; i < 4; i += 1) { const x = 8 + i * 9 + ph * 2; const y = G - Math.round(hAt(x)) - 2 - ((i + ph) % 2) * 2; dot(b, x, y, '#ffd43b', 'fx'); } // pops of lava
  // the face, on the front of the mound
  const fx = dash ? len - 16 : crest - 4; const fy = G - Math.round(hAt(fx)) + (dash ? 3 : 7);
  if (lava || !dash) {
    eyes(b, fx - 2, fy, cheer ? 'shut' : 'cross', 5, pal.eye);
    mouth(b, fx - 1, fy + 4, cheer ? 'laugh' : tell ? 'roar' : 'grin', 6, lava ? '#5c0f0f' : '#0b3d6e');
  } else { eyes(b, fx, fy, 'cross', 5, pal.eye); mouth(b, fx + 1, fy + 3, 'roar', 5, '#0b3d6e'); }
  if (cheer) for (const [dx, dy] of [[-10, -6], [0, -9], [8, -5]]) { dot(b, fx + dx, fy - 14 + dy - ph * 2, lava ? '#ffd43b' : '#a5d8ff', 'fx'); dot(b, fx + dx, fy - 13 + dy - ph * 2, lava ? '#ff922b' : '#ffffff', 'fx'); }
  return { feet: G, mid: Math.round(len * 0.55) };
};

/** The shark: swims along just above the sea floor, tail swishing; it stands on its tail to laugh. */
BODIES.shark = function shark(b, pal, frame) {
  const cheer = frame.startsWith('cheer'); const tell = frame === 'tell'; const dash = frame === 'dash';
  const ph = frame === 'run1' || frame === 'cheer1' ? 1 : 0;
  if (cheer) {
    // up on its tail, fins out, laughing
    const cx = 20; const cy = 22 - ph;
    tri(b, [[cx - 2, G - 1], [cx - 9, G - 2 + ph], [cx - 3, G - 8]], 'fin'); tri(b, [[cx + 2, G - 1], [cx + 9, G - 2 - ph], [cx + 3, G - 8]], 'fin');
    ell(b, cx, cy, 7, 14, 'main');
    ell(b, cx + 2, cy + 3, 4, 10, 'belly');
    tri(b, [[cx - 6, cy - 2], [cx - 14, cy - 8 - ph * 2], [cx - 6, cy + 3]], 'fin'); tri(b, [[cx + 6, cy - 2], [cx + 14, cy - 9 + ph * 2], [cx + 6, cy + 3]], 'fin');
    eyes(b, cx - 3, cy - 8, 'shut', 5); mouth(b, cx - 3, cy - 4, 'laugh', 7, '#7a1f2f');
    return { feet: G, mid: cx };
  }
  const cx = dash ? 24 : 21; const cy = dash ? G - 9 : G - 13; const rx = dash ? 18 : 15; const ry = tell ? 7 : 6;
  // tail
  const t0 = cx - rx + 2; const sw = ph ? 2 : -2;
  tri(b, [[t0 + 2, cy - 1], [t0 - 8, cy - 8 + sw], [t0 - 4, cy]], 'fin'); tri(b, [[t0 + 2, cy + 1], [t0 - 7, cy + 7 + sw], [t0 - 4, cy]], 'fin');
  // body, nose, belly
  ell(b, cx, cy, rx, ry, 'main');
  tri(b, [[cx + rx - 3, cy - ry + 2], [cx + rx + 5, cy + 1], [cx + rx - 3, cy + ry - 1]], 'main');
  for (let x = cx - rx + 4; x < cx + rx + 3; x += 1) for (let y = cy + 1; y < cy + ry + 1; y += 1) if (b.get(x, y)) b.set(x, y, 'belly', 'belly');
  // fins
  tri(b, [[cx - 4, cy - ry + 1], [cx + 1, cy - ry - 9], [cx + 5, cy - ry + 1]], 'fin');
  tri(b, [[cx + 1, cy + 2], [cx - 5, cy + ry + 5 + (ph ? 1 : 0)], [cx + 5, cy + 3]], 'fin');
  // gills, eye, toothy grin
  for (let k = 0; k < 3; k += 1) { dot(b, cx + 6 - k * 2, cy - 1, pal.dark); dot(b, cx + 6 - k * 2, cy, pal.dark); }
  eyes(b, cx + rx - 4, cy - 3, 'cross', 3);
  if (tell || dash) mouth(b, cx + rx - 5, cy + 1, 'roar', 8, '#7a1f2f');
  else { for (let i = 0; i < 8; i += 1) dot(b, cx + rx - 6 + i, cy + 2 - (i > 5 ? i - 5 : 0), INK); for (let i = 0; i < 7; i += 2) dot(b, cx + rx - 5 + i, cy + 3, '#ffffff'); }
  // bubbles
  dot(b, cx + rx + 6, cy - 6 - ph * 2, '#d0ebff', 'fx'); dot(b, cx + rx + 8, cy - 10 + ph, '#ffffff', 'fx');
  return { feet: G, mid: cx };
};

/** The flying saucer: a little alien at the wheel, lights round the rim, a beam that sweeps the ground. */
BODIES.ufo = function ufo(b, pal, frame) {
  const cheer = frame.startsWith('cheer'); const tell = frame === 'tell'; const dash = frame === 'dash';
  const ph = frame === 'run1' || frame === 'cheer1' ? 1 : 0;
  const cx = dash ? 26 : 22; const cy = dash ? G - 12 : G - 16 - ph;
  // the beam
  if (dash || tell) {
    const h = G - cy - 3;
    for (let y = 0; y < (dash ? h : 4); y += 1) { const w = 4 + Math.round(y * 0.5); for (let x = -w; x <= w; x += 1) if ((x + y) % 2 === 0 || dash) b.set(cx + x, cy + 3 + y, (x + y) % 3 ? 'beam' : 'beamb', 'beam'); }
  }
  // the alien in the dome
  const ay = cy - 5; const wave = cheer ? (ph ? -3 : -2) : 0;
  ell(b, cx, cy - 4, 7, 6.5, 'dome');
  ell(b, cx, ay, 3, 2.8, 'alien');
  thick(b, cx - 1, ay - 3, cx - 2, ay - 5, 1, 'alien'); thick(b, cx + 1, ay - 3, cx + 2, ay - 5, 1, 'alien');
  dot(b, cx - 2, ay - 6, '#ffe066', 'fx'); dot(b, cx + 2, ay - 6, '#ffe066', 'fx');
  if (cheer) { thick(b, cx - 3, ay + 2, cx - 6, ay - 1 + wave, 1, 'alien'); thick(b, cx + 3, ay + 2, cx + 6, ay - 1 - wave, 1, 'alien'); }
  eyes(b, cx - 2, ay - 1, cheer ? 'shut' : 'cross', 3, '#ffffff');
  if (cheer) mouth(b, cx - 1, ay + 1, 'laugh', 4, '#2b4a1f'); else for (let i = -1; i <= 1; i += 1) dot(b, cx + i, ay + 2, INK);
  dot(b, cx - 4, cy - 8, '#ffffff', 'fx'); dot(b, cx - 3, cy - 9, '#ffffff', 'fx'); // shine on the glass
  // the saucer
  ell(b, cx, cy + 1, 15, 3.6, 'hull');
  for (let x = cx - 13; x <= cx + 13; x += 1) b.set(x, cy + 3, 'rim', 'rim');
  for (let i = 0; i < 6; i += 1) { const lx = cx - 11 + i * 4.4; const on = cheer || (i + ph) % 2 === 0 || tell; dot(b, lx, cy + 2, on ? (i % 2 ? '#ff6b6b' : '#ffe066') : '#495057'); }
  return { feet: G, mid: cx };
};

// ---------- shading ----------
const SHADED = ['fur', 'dark', 'face', 'sole', 'silver', 'scale', 'scaleb', 'belly', 'wing', 'wingb', 'horn', 'main', 'fin', 'hull', 'rim', 'dome', 'alien', 'smoke'];
function finish(b, pal) {
  const base = {
    fur: pal.fur, dark: pal.dark, face: pal.face, sole: pal.face && mix(pal.face, '#1b1430', 0.25), silver: pal.silver,
    scale: pal.scale, scaleb: pal.scale && mix(pal.scale, '#1b1430', 0.3), belly: pal.belly, wing: pal.wing, wingb: pal.wing && mix(pal.wing, '#1b1430', 0.35), horn: pal.horn,
    main: pal.main, light: pal.light, top: pal.top, fin: pal.fin, hull: pal.hull, rim: pal.rim, dome: pal.dome, alien: pal.alien,
    smoke: '#e9ecef', fire: pal.fire, beam: pal.beam && `${pal.beam}99`, beamb: pal.beam && `${pal.beam}55`,
  };
  const ramps = {};
  const top = (x, y) => !b.get(x, y - 1);
  const bottom = (x, y) => !b.get(x, y + 1) || !b.get(x + 1, y);
  b.map((c, t, x, y) => {
    if (t === 'fxhole') return null;
    if (t === 'beam') return c === 'beamb' ? base.beamb : base.beam;
    if (!(c in base) || !base[c]) return c;
    if (!SHADED.includes(c)) return base[c];
    const r = ramps[c] || (ramps[c] = ramp(base[c], 3, 2));
    if (pal.gummy && (c === 'fur' || c === 'face')) return top(x, y) ? r[5] : bottom(x, y) ? r[2] : r[3];
    return top(x, y) ? r[4] : bottom(x, y) ? r[2] : r[3];
  });
  b.each((x, y) => { if (b.tag(x, y) === 'fxhole') b.del(x, y); });
  // the beam, the spray and the smoke float free; everything else gets a dark outline
  b.outline((t) => (t === 'beam' || t === 'fx' ? null : INK));
}

/** Every chaser and frame (for the art sheet and tests). */
export function allPics() {
  return Object.keys(CHASERS).flatMap((id) => FRAMES.map((f) => ({ id, f, pic: chaserPic(id, f) })));
}
