// Pictures of the map chasers (chasers.js) for the sled and ski games: a yeti, Bigfoot, a
// gorilla, a giant gummy bear, two dragons, a big wave, a lava flow, a comet, a shark, a
// flying saucer, a stampeding bison and a very cross turkey and a giant key lime. Game pixels (the size of the buddies, a head taller), shaded from the top with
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
import { Pic, C } from './lakekit.js';

const INK = '#1b1430';
export const FRAMES = ['run0', 'run1', 'tell', 'dash', 'cheer0', 'cheer1'];
const G = 40; // the ground line in the drawing
const cache = new Map();

/** A chaser picture (a canvas facing right), cached by id + frame. */
export function chaserPic(id, frame = 'run0') {
  const key = `${id}|${frame}`;
  if (cache.has(key) && !lostCanvas(cache.get(key))) return cache.get(key);
  const { b, feet, mid } = chaserBuf(id, frame);
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  b.each((x, y) => { if (b.get(x, y)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } });
  const c = canvas(x1 - x0 + 1, y1 - y0 + 1);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  b.each((x, y) => { const col = b.get(x, y); if (col) { ctx.fillStyle = col; ctx.fillRect(x - x0, y - y0, 1, 1); } });
  c.feet = feet - y0;
  c.nose = x1 - x0;
  c.mid = Math.round(mid - x0);
  cache.set(key, c);
  return c;
}

/** A chaser's frame as game pixels, before it becomes a canvas: { b (a Buf), feet, mid } (also for js/chaserbacks.js; pad: room round the drawing, 20 is enough for raised arms, horns and wing tips). */
export function chaserBuf(id, frame = 'run0', pad = 20) {
  const ch = CHASERS[id] || CHASERS.yeti;
  const b = new Buf(64, 52, pad);
  const shade = BODIES[ch.body](b, ch.pal, frame, ch) || {};
  finish(b, ch.pal, shade);
  return { b, feet: shade.feet ?? G, mid: shade.mid ?? 22 };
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

/** Eyes: 'cross' (chasing: a slanted brow over each), 'open', 'shut' (^ ^ laughing), 'glow' (lava). big: 3 px eyes. */
function eyes(b, x, y, mode, gap = 4, white = '#ffffff', big = false) {
  const n = big ? 3 : 2;
  for (const [i, dx] of [[0, 0], [1, gap]]) {
    if (mode === 'shut') { dot(b, x + dx - 1, y + 1, INK); dot(b, x + dx, y, INK); dot(b, x + dx + 1, y, INK); dot(b, x + dx + n, y + 1, INK); continue; }
    if (mode === 'glow') { for (let a = -1; a <= n; a += 1) for (let c = -1; c <= n; c += 1) dot(b, x + dx + a, y + c, '#3b0a0a'); }
    for (let a = 0; a < n; a += 1) for (let c = 0; c < n; c += 1) dot(b, x + dx + a, y + c, mode === 'glow' ? '#fff3bf' : white);
    dot(b, x + dx + n - 1, y + n - 1, mode === 'glow' ? '#ff922b' : INK); if (big) dot(b, x + dx + n - 2, y + n - 1, mode === 'glow' ? '#ffd43b' : INK);
    if (mode === 'cross' || mode === 'glow') {
      // one clean slanted line, low on the inside (toward the other eye)
      for (let k = 0; k <= n; k += 1) dot(b, x + dx - 1 + k + (i ? 1 : 0), y - 1 - (i ? k : n - k) * 0.5 - 0.5, INK);
    }
  }
}
/** A mouth: grin (closed smile), roar (open, teeth), laugh (wide open, tongue). w x h. */
function mouth(b, x, y, mode, w = 5, inside = '#4c2a6b', h = null) {
  if (mode === 'grin') { for (let i = 0; i < w; i += 1) dot(b, x + i, y + (i === 0 || i === w - 1 ? 0 : 1), INK); return; }
  h = h || (mode === 'laugh' ? 4 : 3);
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

/**
 * Yeti, Bigfoot, gorilla, gummy bear: big (a third bigger than the buddies), round, long arms,
 * flat feet. Each its own: the yeti has horns and a tuft, Bigfoot a cone head and the longest
 * arms, the gorilla runs on its knuckles and beats its chest, the gummy bear is see-through
 * shiny with little round ears.
 */
BODIES.biped = function biped(b, pal, frame, ch) {
  const gum = pal.gummy; const ape = ch.id === 'gorilla'; const yeti = ch.id === 'yeti'; const foot = ch.id === 'bigfoot';
  const k = 1.35; const K = (v) => v * k;
  const head = (hx, hy, mode, mouthMode) => {
    if (foot) { ell(b, hx, hy - K(1), K(7), K(7.5), 'fur'); ell(b, hx - K(1), hy - K(6.5), K(4), K(3), 'fur'); } else ell(b, hx, hy, K(7), K(6.5), 'fur');
    if (gum) { ell(b, hx - K(5), hy - K(5.5), K(2), K(2), 'fur'); ell(b, hx + K(4), hy - K(6), K(2), K(2), 'fur'); }
    if (yeti) { thick(b, hx - K(4), hy - K(5), hx - K(7), hy - K(9), 2, 'horn'); dot(b, hx - K(7) - 1, hy - K(9), 'horn', 'horn'); thick(b, hx + K(3), hy - K(6), hx + K(5), hy - K(10), 2, 'horn'); dot(b, hx + K(6), hy - K(10) - 1, 'horn', 'horn'); for (const dx of [-1, 0, 1]) b.set(hx + dx, hy - K(7) - 1 - Math.abs(dx === 0 ? 1 : 0), 'fur', 'fur'); }
    if (ape) ell(b, hx - K(6), hy, K(1.5), K(2), 'face');
    if (!gum && !ape) for (const [dx, dy] of [[-7, 2], [-7, 4], [7, 3]]) b.set(Math.round(hx + K(dx)), Math.round(hy + K(dy)), 'fur', 'fur');
    // the face: gummy has none of its own (no snout), just eyes and a smile on the head
    if (!gum) ell(b, hx + K(2), hy + K(1.2), K(ape ? 5 : 4.6), K(ape ? 4.6 : 4.2), 'face');
    if (ape) for (let x = -2; x <= 6; x += 1) b.set(Math.round(hx + K(x)), Math.round(hy - K(2.6)), 'dark', 'dark');
    eyes(b, Math.round(hx - K(1.5)), Math.round(hy - K(1)), mode, 5, '#ffffff', true);
    if (!gum) { dot(b, hx + K(2.2), hy + K(2.2), pal.dark); dot(b, hx + K(2.2) + 1, hy + K(2.2), pal.dark); }
    const big = mouthMode !== 'grin';
    mouth(b, Math.round(hx - K(0.5)), Math.round(hy + K(3)), mouthMode, big ? 7 : 6, pal.mouth, big ? 5 : null);
    if (gum) { dot(b, hx - K(4), hy - K(2), '#ffffff'); dot(b, hx - K(3), hy - K(3), '#ffffff'); }
  };
  if (frame === 'dash') {
    if (ape) {
      // the gorilla's charge: a rolling ball of gorilla
      const cx = 24; const cy = G - K(8);
      ell(b, cx, cy, K(9), K(8), 'fur'); ell(b, cx - K(2), cy - K(3), K(6), K(4), 'silver');
      thick(b, cx + K(5), cy + K(4), cx + K(12), cy + K(6), 4, 'fur'); ell(b, cx + K(12), cy + K(6), 2.5, 2, 'face');
      ell(b, cx + K(6), cy - K(2), K(4.5), K(4), 'face');
      eyes(b, Math.round(cx + K(3)), Math.round(cy - K(4)), 'cross', 4, '#ffffff', false); mouth(b, Math.round(cx + K(4)), Math.round(cy), 'roar', 6, pal.mouth);
      for (const a of [0.5, 2, 3.6, 5]) dot(b, cx - Math.cos(a) * K(12), cy + Math.sin(a) * K(3), '#ffffff', 'fx'); // dust
      return { feet: G, mid: cx };
    }
    // the belly slide: flat out, arms out front, feet kicking behind
    const y = G - K(6);
    thick(b, K(8), y + 1, K(1), y - 1, 5, 'dark'); thick(b, K(10), y + 3, K(2), y + 4, 5, 'fur');
    ell(b, K(20), y, K(13), K(6), 'fur');
    thick(b, K(30), y - 2, K(44), y - K(4), 4, 'fur'); ell(b, K(45), y - K(4), K(2.5), K(2), 'face');
    if (yeti) { thick(b, K(31), y - K(11), K(28), y - K(15), 2, 'horn'); thick(b, K(36), y - K(12), K(37), y - K(16), 2, 'horn'); }
    ell(b, K(35), y - K(6), K(7), K(6), 'fur'); if (!gum) ell(b, K(38), y - K(5), K(4.5), K(3.8), 'face');
    eyes(b, Math.round(K(34)), Math.round(y - K(9)), 'cross', 5, '#ffffff', true); mouth(b, Math.round(K(36)), Math.round(y - K(5)), 'roar', 6, pal.mouth);
    for (let x = 0; x < 5; x += 1) dot(b, K(46) + x * 2, y + 2 + (x % 2), '#ffffff', 'fx'); // spray
    if (gum) { dot(b, K(14), y - K(3), '#ffffff'); dot(b, K(15), y - K(4), '#ffffff'); }
    return { feet: G, mid: K(22) };
  }
  const cheer = frame.startsWith('cheer'); const tell = frame === 'tell';
  const up = frame === 'run1' || frame === 'cheer1' ? 2 : 0;
  // the gorilla knuckle-runs, leaning far forward
  const lean = ape && !cheer && !tell ? K(3) : 0;
  const bx = 20 + lean * 0.3; const by = G - K(tell ? 13 : 17) - up + (ape && !cheer && !tell ? K(3) : 0);
  const hx = bx + (tell ? K(-1) : cheer ? K(1) : K(5)) + lean; const hy = by - K(tell ? 12 : 12) + (ape && !cheer && !tell ? K(4) : 0);
  // legs and big feet
  const step = frame === 'run0' ? 1 : frame === 'run1' ? -1 : 0;
  const legs = tell ? [[-5, -9], [5, 5]] : cheer ? [[-4, -5], [4, 5]] : [[-3, -3 - 6 * step], [3, 3 + 6 * step]];
  for (const [i, [hip, ft]] of legs.entries()) {
    const fy = G - 1 - (cheer && up ? 2 : 0);
    thick(b, bx + K(hip), by + K(6), bx + K(ft), fy - 1, 5, i === 0 ? 'dark' : 'fur');
    ell(b, bx + K(ft) + 1, fy, K(3.5), K(1.6), 'sole');
  }
  const reach = foot ? 1.3 : 1;
  // the far arm (behind the body)
  if (cheer) thick(b, bx - K(4), by - K(5), bx - K(10), by - K(17) - up, 4, 'dark');
  else if (tell) thick(b, bx - K(3), by - K(6), bx - K(11), by - K(16), 4, 'dark');
  else if (ape) thick(b, bx + K(2), by - K(3), bx + K(9) - step * K(4), G - 2, 4, 'dark');
  else thick(b, bx - K(1), by - K(5), bx + K(step > 0 ? -9 : 9) * reach, by + K(3) * reach, 4, 'dark');
  // the body, shaggy edges
  ell(b, bx, by, K(9), K(10), 'fur');
  if (ape) ell(b, bx - K(2), by - K(4), K(7), K(5), 'silver');
  if (gum) ell(b, bx + K(1), by + K(2), K(5), K(5), 'tummy');
  else if (!ape) for (let a = 0.3; a < Math.PI - 0.3; a += 0.3) { const x = Math.round(bx + Math.cos(a) * K(9)); const y = Math.round(by + Math.sin(a) * K(10)); b.set(x, y + 1, 'fur', 'fur'); if (Math.round(a * 10) % 2) b.set(x, y + 2, 'fur', 'fur'); }
  else ell(b, bx + K(3), by + K(2), K(4), K(5), 'face');
  head(hx, hy, cheer ? 'shut' : 'cross', cheer ? 'laugh' : tell ? 'roar' : 'grin');
  // the near arm, with a big mitt
  let hand;
  if (cheer && ape && up) hand = [bx + K(4), by - K(1)]; // beating its chest
  else if (cheer) hand = [bx + K(8), by - K(17) - up];
  else if (tell) hand = [bx + K(7), by - K(17)];
  else if (ape) hand = [bx + K(9) + step * K(4), G - 2];
  else hand = [bx + K(step > 0 ? 10 : -8) * reach, by + K(3) * reach];
  thick(b, bx + K(3), by - K(5), hand[0], hand[1], 4, 'fur');
  ell(b, hand[0] + 0.5, hand[1] + 0.5, K(2.2), K(2), 'face');
  if (cheer && ape && up) for (const [dx, dy] of [[-3, -3], [3, -4]]) dot(b, bx + K(dx) + K(9), by + K(dy), '#ffe066', 'fx'); // thump!
  if (gum) { dot(b, bx - K(5), by - K(3), '#ffffff'); dot(b, bx - K(4), by - K(4), '#ffffff'); dot(b, bx - K(5), by - K(2), '#ffffff'); }
  return { feet: G, mid: bx };
};

/** The dragons: runs on its back legs, wings flapping, a long tail; it swoops and breathes puffs. A third bigger than the buddies. */
BODIES.dragon = function dragon(b, pal, frame) {
  const k = 1.3; const K = (v) => v * k;
  const up = frame === 'run1' || frame === 'cheer1' ? 1 : 0;
  const cheer = frame.startsWith('cheer'); const tell = frame === 'tell'; const dash = frame === 'dash';
  const bx = K(20); const by = dash ? G - K(8) : cheer ? G - K(18) - up : tell ? G - K(14) : G - K(15) - up;
  const wingUp = frame === 'run0' || cheer || dash || tell;
  // a wing with a scalloped trailing edge
  const wing = (x, y, tipx, tipy, backx, backy, tag) => {
    tri(b, [[x, y], [tipx, tipy], [backx, backy]], tag);
    for (let i = 1; i < 3; i += 1) { const sx = backx + (tipx - backx) * i / 3; const sy = backy + (tipy - backy) * i / 3; ell(b, sx + (x - sx) * 0.15, sy + (y - sy) * 0.15, 1.5, 1.5, tag); }
    thick(b, x, y, tipx, tipy, 1, 'bone');
  };
  // the far wing, offset back and smaller
  if (dash) wing(bx - K(4), by - K(3), bx - K(20), by - K(11), bx - K(12), by + K(1), 'wingb');
  else wing(bx - K(4), by - K(4), bx - K(13), by - (wingUp ? K(20) : K(9)), bx - K(17), by - (wingUp ? K(6) : 0), 'wingb');
  // tail
  const tail = dash ? [[bx - K(8), by + 1], [bx - K(18), by + 1], [bx - K(26), by - 1]] : cheer ? [[bx - K(6), by + K(6)], [bx - K(14), by + K(12)], [bx - K(20), by + K(8)]] : [[bx - K(7), by + K(3)], [bx - K(14), by + K(8) - up], [bx - K(22), by + K(6) + up]];
  thick(b, tail[0][0], tail[0][1], tail[1][0], tail[1][1], 5, 'scale');
  thick(b, tail[1][0], tail[1][1], tail[2][0], tail[2][1], 3, 'scale');
  tri(b, [[tail[2][0] - 4, tail[2][1] - 4], [tail[2][0] + 1, tail[2][1]], [tail[2][0] - 4, tail[2][1] + 4]], 'wing');
  // legs
  if (!dash) {
    const step = frame === 'run0' ? 1 : frame === 'run1' ? -1 : tell ? 0.6 : 0;
    for (const [i, s] of [[0, -1], [1, 1]]) {
      const fx = bx + K(s * 3 + (i ? 5 : -5) * step);
      thick(b, bx + K(s * 3), by + K(4), fx, G - 2, 4, i ? 'scale' : 'scaleb');
      ell(b, fx + 1, G - 1, K(2.5), K(1.2), 'scaleb');
      dot(b, fx + 4, G - 1, '#ffffff'); dot(b, fx + 3, G - 1, '#ffffff'); // claws
    }
  } else { thick(b, bx - K(2), by + K(4), bx - K(9), by + K(6), 4, 'scaleb'); thick(b, bx + K(4), by + K(4), bx - K(3), by + K(7), 4, 'scale'); }
  // body and belly
  if (dash) { ell(b, bx, by, K(12), K(5), 'scale'); ell(b, bx + 1, by + K(2), K(9), K(2.5), 'belly'); } else { ell(b, bx, by, K(8), K(8), 'scale'); ell(b, bx + K(3), by + K(2), K(4.5), K(6), 'belly'); for (let j = -3; j < 7; j += 2) b.set(Math.round(bx + K(3)), Math.round(by + K(j)), 'bellyb', 'bellyb'); }
  // spikes down the back
  for (let i = 0; i < 4; i += 1) { const sx = bx - K(8) + K(i * 3); const sy = dash ? by - K(5) : by - K(7) + Math.abs(i - 1); dot(b, sx, sy - 1, 'horn', 'horn'); dot(b, sx, sy - 2, 'horn', 'horn'); dot(b, sx - 1, sy - 1, 'horn', 'horn'); }
  // neck and head (the tell: reared back, mouth wide)
  const hx = dash ? bx + K(15) : cheer ? bx + K(6) : tell ? bx + K(3) : bx + K(9);
  const hy = dash ? by - K(3) : cheer ? by - K(15) : tell ? by - K(15) : by - K(13);
  thick(b, bx + K(4), by - K(4), hx - 1, hy + 2, 5, 'scale');
  ell(b, hx, hy, K(5), K(4), 'scale');
  ell(b, hx + K(5), hy + K(1.5), K(3.5), K(2.3), 'scale'); // snout
  // horns: thin, swept back, a pixel at the tip
  line(Math.round(hx - K(2)), Math.round(hy - K(3)), Math.round(hx - K(7)), Math.round(hy - K(5)), (x, y, t) => b.rect(x, y, t < 0.6 ? 2 : 1, 1, 'horn', 'horn'));
  line(Math.round(hx), Math.round(hy - K(4)), Math.round(hx - K(4)), Math.round(hy - K(7)), (x, y, t) => b.rect(x, y, t < 0.6 ? 2 : 1, 1, 'horn', 'horn'));
  eyes(b, Math.round(hx - 1), Math.round(hy - 1), cheer ? 'shut' : 'cross', 4, '#ffffff', true);
  dot(b, hx + K(7), hy, INK); // nostril
  if (tell || cheer) mouth(b, Math.round(hx + K(2)), Math.round(hy + K(2)), cheer ? 'laugh' : 'roar', 8, '#7a1f1f', 5);
  else for (let i = 0; i < 7; i += 1) dot(b, hx + K(2) + i, hy + K(3), INK);
  // smoke puffs (cheer), a flame flicker (tell), a puff of breath ahead (dash)
  const fireDot = (x, y) => { dot(b, x, y, 'fire', 'fire'); };
  if (cheer) { ell(b, hx + K(10), hy - K(3) - up, 2, 1.8, 'smoke'); ell(b, hx + K(12), hy - K(6) - up, 2.6, 2.4, 'smoke'); }
  if (tell) { fireDot(hx + K(10), hy + K(4)); fireDot(hx + K(11), hy + K(3)); fireDot(hx + K(12), hy + K(4)); }
  if (dash) { ell(b, hx + K(12), hy + K(2), 4, 2.5, 'fire'); ell(b, hx + K(17), hy + K(2), 3, 2, 'fire'); for (const [dx, dy] of [[13, -1], [16, 4], [19, 0]]) dot(b, hx + K(dx), hy + K(dy), '#ffffff', 'fx'); }
  // the near wing
  if (dash) wing(bx + 2, by - K(3), bx - K(14), by - K(15), bx - K(4), by + K(1), 'wing');
  else wing(bx + 1, by - K(5), bx - K(5), by - (wingUp ? K(24) : K(12)), bx - K(11), by - (wingUp ? K(9) : -1), 'wing');
  return { feet: G, mid: bx };
};

/** The wave, the lava flow, the comet and the avalanche snowball: big, rolling, with a face. */
BODIES.flow = function flow(b, pal, frame, ch) {
  const cheer = frame.startsWith('cheer'); const tell = frame === 'tell'; const dash = frame === 'dash';
  const ph = frame === 'run1' || frame === 'cheer1' ? 1 : 0;
  if (ch.id === 'comet' || ch.id === 'snowball') {
    const snow = ch.id === 'snowball';
    const r = dash ? 10 : snow ? 13 : 11; const cx = dash ? 44 : 32; const cy = G - r - (dash ? 0 : snow ? 0 : 5) - (tell ? 4 : 0) - (snow ? 0 : ph);
    // the trail: streaks (comet) or tumbling snow chunks (snowball)
    if (snow) {
      for (let i = 0; i < 9; i += 1) { const x = cx - r - 3 - ((i * 7 + ph * 4) % 22); const y = G - 2 - ((i * 5) % 9) - (dash ? 0 : 2); const w = 2 + (i % 2); b.rect(x, y, w, w, 'puff', 'fx'); if (i % 3 === 0) dot(b, x + w + 1, y - 1, '#ffffff'); }
    } else for (let i = 0; i < 7; i += 1) {
      const y = cy - r + 3 + i * ((2 * r - 6) / 6); const len = (dash ? 36 : 24) + ((i * 7 + ph * 5) % 9) + (tell ? -6 : 0);
      thick(b, cx - 3, y, cx - len, y + (i - 3) * 0.6, i % 2 ? 2 : 3, i % 3 === 0 ? 'top' : i % 3 === 1 ? 'light' : 'main');
    }
    ell(b, cx, cy, r, r, 'main');
    if (snow) {
      // a rolling snowball: chunks of rock and stick turning with it
      for (let i = 0; i < 5; i += 1) { const a = i * 1.26 + ph * 0.6 + (dash ? 1 : 0); const x = cx + Math.cos(a) * r * 0.7; const y = cy + Math.sin(a) * r * 0.7; if (Math.sin(a) > -0.3 && Math.cos(a) < 0.3) { dot(b, x, y, '#868e96', 'fx'); dot(b, x + 1, y, '#495057', 'fx'); } }

    } else for (const [dx, dy] of [[-r + 3, -3], [-r + 5, 3], [-2, -r + 3], [3, r - 3]]) { dot(b, cx + dx, cy + dy, '#fff3bf', 'fx'); } // sparkles in the comet
    if (tell) for (const [dx, dy] of [[r + 3, -r], [r + 4, 0], [-2, -r - 3]]) dot(b, cx + dx, cy + dy, snow ? '#ffffff' : '#fff3bf', 'fx');
    eyes(b, cx - 1, cy - 4, cheer ? 'shut' : 'cross', 5, '#ffffff', true);
    mouth(b, cx, cy + 2, cheer ? 'laugh' : tell ? 'roar' : 'grin', tell || cheer ? 7 : 6, snow ? '#4c6ef5' : '#3b1d6e', tell ? 5 : null);
    if (cheer) for (const [dx, dy] of [[-6, -16], [4, -17], [12, -12], [-12, -10]]) { dot(b, cx + dx, cy + dy - ph * 2, snow ? '#d0ebff' : '#ffe066', 'fx'); dot(b, cx + dx + 1, cy + dy - ph * 2 + 1, '#ffffff', 'fx'); }
    return { feet: G, mid: cx };
  }
  const lava = ch.id === 'lava';
  if (lava) {
    // a lumpy mound of lava: crust plates on top, glowing cracks, drips at the front
    const len = dash ? 58 : 46; const tall = dash ? 14 : tell ? 32 : 28;
    const bumps = [[0.25, 0.65], [0.55, 0.85], [0.78, 1]];
    const hAt = (x) => {
      const u = x / len; let h = 0;
      for (const [c, hh] of bumps) h = Math.max(h, tall * hh * Math.max(0, 1 - ((u - c) / 0.24) ** 2) ** 0.7);
      return Math.max(h, u < 0.95 ? 5 : 0) + Math.sin(x / 2.7 + ph * 2) * 0.8;
    };
    for (let x = 0; x <= len; x += 1) { const h = Math.round(hAt(x)); for (let y = 0; y < h; y += 1) b.set(x, G - 1 - y, 'main', 'main'); }
    // drips off the front edge
    for (const [dx, dl] of [[-3, 3 + ph], [-7, 2]]) { const x = len + dx; const top = G - Math.round(hAt(x)); for (let y = 0; y < dl; y += 1) b.set(x + 1, top + 2 + y, 'main', 'main'); }
    // crust plates on top
    for (let x = 1; x < len; x += 1) { const h = Math.round(hAt(x)); if (h < 4) continue; const top = G - h; if (Math.floor((x + ph) / 5) % 3 !== 2) { b.set(x, top, 'crust', 'crust'); if (x % 5) b.set(x, top + 1, 'crust', 'crust'); } }
    // glowing cracks through the body
    for (let i = 0; i < 5; i += 1) { const x0 = 5 + i * 9; const top = G - Math.round(hAt(x0)); line(x0, top + 4, x0 + 3 - (i % 2) * 5, G - 3, (x, y) => { if (b.get(x, y)) b.set(x, y, 'light', 'light'); }); }
    for (let i = 0; i < 4; i += 1) { const x = 8 + i * 10 + ph * 2; const y = G - Math.round(hAt(x)) - 2 - ((i + ph) % 2) * 2; dot(b, x, y, '#ffd43b', 'fx'); } // pops of lava
    const fx = dash ? len - 18 : Math.round(len * 0.66); const fy = G - Math.round(hAt(fx)) + (dash ? 3 : 7);
    eyes(b, fx - 3, fy, cheer ? 'shut' : 'glow', 6, '#fff3bf', true);
    mouth(b, fx - 2, fy + 5, cheer ? 'laugh' : tell ? 'roar' : 'grin', tell || cheer ? 9 : 8, '#3b0a0a', tell ? 5 : null);
    if (cheer) for (const [dx, dy] of [[-10, -6], [0, -9], [8, -5]]) { dot(b, fx + dx, fy - 14 + dy - ph * 2, '#ffd43b', 'fx'); dot(b, fx + dx, fy - 13 + dy - ph * 2, '#ff922b', 'fx'); }
    return { feet: G, mid: Math.round(len * 0.55) };
  }
  // the wave: low at the back, a tall face, a lip curling over the front, thick foam on top
  const len = dash ? 58 : 46; const peak = dash ? 14 : tell ? 38 : cheer ? 34 : 32;
  const crest = dash ? len - 6 : len - 14;
  const hAt = (x) => {
    const u = x / crest;
    let h = u <= 1 ? 7 + (peak - 7) * Math.sin(u * Math.PI / 2) ** 1.4 : peak * (1 - (x - crest) / (len - crest)) ** 0.5;
    h += Math.sin(x / 3.5 + ph * 2) * 1;
    return Math.max(0, h);
  };
  for (let x = 0; x <= len; x += 1) { const h = Math.round(hAt(x)); for (let y = 0; y < h; y += 1) b.set(x, G - 1 - y, 'main', 'main'); }
  if (!dash) {
    // the lip curls forward over a hollow (the concave face)
    const lx = crest + 3; const ly = G - peak + 3;
    ell(b, lx + 5, ly - 1, 8, 4.5, 'main');
    ell(b, lx + 11, ly + 2, 3, 3, 'main');
    ell(b, lx + 4, ly + 6, 5, 4.5, 'fxhole');
    ell(b, lx + 10, ly + 6, 2.5, 3, 'fxhole');
  }
  // thick foam along the top, a light band and specks
  for (let x = 1; x < len + 14; x += 1) {
    let top = null; for (let y = 0; y < 52; y += 1) if (b.get(x, y)) { top = y; break; }
    if (top == null || top > G - 3) continue;
    for (let j = 0; j < 3; j += 1) if (j < 2 || (x + ph) % 3) b.set(x, top + j, 'top', 'top');
    if ((x + ph) % 4 === 0) b.set(x, top - 1, 'top', 'top');
    if (b.get(x, top + 5) === 'main') b.set(x, top + 5 + ((x + ph) % 2), 'light', 'light');
    if ((x * 5) % 13 === 0 && b.get(x, top + 10) === 'main') b.set(x, top + 10, 'light', 'light');
  }
  if (!dash) for (let i = 0; i < 7; i += 1) dot(b, crest + 6 + i * 2, G - peak - 3 - ((i + ph) % 3), '#ffffff', 'fx'); // spray
  const fx = dash ? len - 18 : crest - 10; const fy = G - Math.round(hAt(fx)) + (dash ? 3 : 9);
  eyes(b, fx - 3, fy, cheer ? 'shut' : 'cross', 6, '#ffffff', true);
  mouth(b, fx - 2, fy + 5, cheer ? 'laugh' : tell ? 'roar' : 'grin', tell || cheer ? 9 : 8, '#0b3d6e', tell ? 5 : null);
  if (cheer) for (const [dx, dy] of [[-10, -6], [0, -9], [8, -5]]) { dot(b, fx + dx, fy - 16 + dy - ph * 2, '#a5d8ff', 'fx'); dot(b, fx + dx, fy - 15 + dy - ph * 2, '#ffffff', 'fx'); }
  return { feet: G, mid: Math.round(len * 0.55) };
};

/** The shark: swims along just above the sea floor, tail swishing; it stands on its tail to laugh. */
BODIES.shark = function shark(b, pal, frame) {
  const cheer = frame.startsWith('cheer'); const tell = frame === 'tell'; const dash = frame === 'dash';
  const ph = frame === 'run1' || frame === 'cheer1' ? 1 : 0;
  if (cheer) {
    const cx = 20; const cy = 22 - ph;
    tri(b, [[cx - 2, G - 1], [cx - 9, G - 2 + ph], [cx - 3, G - 8]], 'fin'); tri(b, [[cx + 2, G - 1], [cx + 9, G - 2 - ph], [cx + 3, G - 8]], 'fin');
    ell(b, cx, cy, 7, 14, 'main');
    ell(b, cx + 2, cy + 3, 4, 10, 'belly');
    tri(b, [[cx - 6, cy - 2], [cx - 14, cy - 8 - ph * 2], [cx - 6, cy + 3]], 'fin'); tri(b, [[cx + 6, cy - 2], [cx + 14, cy - 9 + ph * 2], [cx + 6, cy + 3]], 'fin');
    eyes(b, cx - 4, cy - 9, 'shut', 6); mouth(b, cx - 3, cy - 4, 'laugh', 7, '#7a1f2f');
    return { feet: G, mid: cx };
  }
  const cx = dash ? 24 : 21; const cy = dash ? G - 9 : tell ? G - 14 : G - 13; const rx = dash ? 18 : 15; const ry = 6;
  // the tell: nose up, tail down, jaws wide (it rears back to lunge)
  const tilt = tell ? -0.18 : 0;
  const t0 = cx - rx + 2; const sw = tell ? 4 : ph ? 2 : -2;
  tri(b, [[t0 + 2, cy - 1], [t0 - 8, cy - 8 + sw], [t0 - 4, cy]], 'fin'); tri(b, [[t0 + 2, cy + 1], [t0 - 7, cy + 7 + sw], [t0 - 4, cy]], 'fin');
  b.fill(cx - rx - 1, cy - ry - 8, rx * 2 + 3, ry * 2 + 16, (x, y) => (inEll(x, y + (x - cx) * tilt, cx, cy, rx, ry) ? 'main' : null), 'main');
  const ny = cy + (rx) * tilt;
  tri(b, [[cx + rx - 3, ny - ry + 2], [cx + rx + 5, ny + 1], [cx + rx - 3, ny + ry - 1]], 'main');
  for (let x = cx - rx + 4; x < cx + rx + 3; x += 1) for (let y = cy + 1 - Math.round((x - cx) * -tilt); y < cy + ry + 6; y += 1) if (b.get(x, y) === 'main') b.set(x, y, 'belly', 'belly');
  tri(b, [[cx - 4, cy - ry + 1], [cx + 1, cy - ry - 9], [cx + 5, cy - ry + 1]], 'fin');
  tri(b, [[cx + 1, cy + 2], [cx - 5, cy + ry + 5 + ph], [cx + 5, cy + 3]], 'fin');
  for (let i = 0; i < 3; i += 1) { dot(b, cx + 6 - i * 2, cy - 1 + (tell ? -1 : 0), pal.dark); dot(b, cx + 6 - i * 2, cy + (tell ? -1 : 0), pal.dark); }
  eyes(b, cx + rx - 5, Math.round(ny) - 4, 'cross', 3, '#ffffff', false);
  if (tell) mouth(b, cx + rx - 6, Math.round(ny), 'roar', 10, '#7a1f2f', 6);
  else if (dash) mouth(b, cx + rx - 5, Math.round(ny) + 1, 'roar', 8, '#7a1f2f', 4);
  else { for (let i = 0; i < 8; i += 1) dot(b, cx + rx - 6 + i, cy + 2 - (i > 5 ? i - 5 : 0), INK); for (let i = 0; i < 7; i += 2) dot(b, cx + rx - 5 + i, cy + 3, '#ffffff'); }
  dot(b, cx + rx + 6, cy - 6 - ph * 2, '#d0ebff', 'fx'); dot(b, cx + rx + 8, cy - 10 + ph, '#ffffff', 'fx');
  return { feet: G, mid: cx };
};

/** The flying saucer: a little alien at the wheel, lights round the rim; it skims in low and rakes its beam forward. */
BODIES.ufo = function ufo(b, pal, frame) {
  const cheer = frame.startsWith('cheer'); const tell = frame === 'tell'; const dash = frame === 'dash';
  const ph = frame === 'run1' || frame === 'cheer1' ? 1 : 0;
  const cx = 26; const cy = dash ? G - 9 : tell ? G - 22 : G - 20 - ph;
  const tilt = dash ? 0.12 : tell ? -0.1 : 0;
  // the beam: rakes forward along the ground (dash), warming up (tell)
  if (dash) for (let y = 0; y < G - cy - 4; y += 1) for (let x = -2 - y * 0.3; x <= 3 + y * 1.4; x += 1) b.set(Math.round(cx + 6 + x + y * 0.6), cy + 4 + y, (Math.round(x) + y) % 3 ? 'beam' : 'beamb', 'beam');
  if (tell) for (let y = 0; y < 5; y += 1) for (let x = -3 - y; x <= 3 + y; x += 1) if ((x + y + ph) % 2 === 0) b.set(cx + x + 6, cy + 5 + y, 'beam', 'beam');
  // the alien in the dome
  const ay = cy - 7 + Math.round(tilt * 10);
  ell(b, cx, cy - 6, 10, 9, 'dome');
  ell(b, cx + 1, ay, 5, 4.5, 'alien');
  thick(b, cx - 2, ay - 4, cx - 4, ay - 8, 1, 'alien'); thick(b, cx + 3, ay - 4, cx + 5, ay - 8, 1, 'alien');
  ell(b, cx - 4, ay - 9, 1.2, 1.2, 'antenna'); ell(b, cx + 5, ay - 9, 1.2, 1.2, 'antenna');
  if (cheer) { thick(b, cx - 4, ay + 4, cx - 8, ay - 1 - ph * 2, 2, 'alien'); thick(b, cx + 5, ay + 4, cx + 9, ay - 1 - (1 - ph) * 2, 2, 'alien'); }
  // big black alien eyes
  if (cheer) eyes(b, cx - 2, ay - 1, 'shut', 5);
  else for (const dx of [-2, 3]) { b.rect(cx + dx, ay - 1, 2, 3, INK, 'fx'); dot(b, cx + dx, ay - 1, '#ffffff'); if (!tell) dot(b, cx + dx - 1 + (dx > 0 ? 3 : 0), ay - 2, '#2b8a3e'); }
  if (cheer || tell) mouth(b, cx - 1, ay + 2, cheer ? 'laugh' : 'roar', 5, '#2b4a1f', 4); else for (let i = -1; i <= 2; i += 1) dot(b, cx + i, ay + 3 - (i === -1 || i === 2 ? 1 : 0), INK);
  dot(b, cx - 6, cy - 11, '#ffffff', 'fx'); dot(b, cx - 5, cy - 12, '#ffffff', 'fx'); dot(b, cx - 7, cy - 9, '#ffffff', 'fx'); // shine on the glass
  // the saucer
  b.fill(cx - 22, cy - 8, 45, 16, (x, y) => (inEll(x, y - (x - cx) * tilt, cx, cy + 1, 20, 4.5) ? 'hull' : null), 'hull');
  for (let x = cx - 18; x <= cx + 18; x += 1) b.set(x, Math.round(cy + 4 + (x - cx) * tilt), 'rim', 'rim');
  for (let i = 0; i < 8; i += 1) { const lx = cx - 16 + i * 4.6; const on = cheer || (i + ph) % 2 === 0 || tell; const ly = Math.round(cy + 2 + (lx - cx) * tilt); dot(b, lx, ly, on ? (i % 2 ? '#ff6b6b' : '#ffe066') : '#495057'); dot(b, lx + 1, ly, on ? (i % 2 ? '#ff6b6b' : '#ffe066') : '#495057'); }
  return { feet: G, mid: cx };
};

/**
 * The bison stampede (the west): a huge shaggy bison, dark cape over the hump and front legs,
 * paler hindquarters, a beard and short curved horns. It gallops (legs reaching, then
 * gathered), paws the ground and snorts for the tell, charges head-down in a cloud of dust,
 * and rears up laughing when it gets you.
 */
BODIES.bison = function bison(b, pal, frame) {
  const cheer = frame.startsWith('cheer'); const tell = frame === 'tell'; const dash = frame === 'dash';
  const ph = frame === 'run1' || frame === 'cheer1' ? 1 : 0;
  // rearing up for the cheer: the whole bison turns up about its hind feet
  const piv = [16, G]; const ang = cheer ? -0.3 - ph * 0.05 : 0; const ca = Math.cos(ang); const sa = Math.sin(ang);
  const low = dash ? 2 : 0;
  // a third bigger than the buddies, like the other chasers
  const k = 1.25; const S = (x, y) => [6 + (x - 2) * k, G + (y + low - G) * k];
  const T = (x, y) => { const [sx, sy] = S(x, y); const [qx, qy] = S(...piv); return [qx + (sx - qx) * ca - (sy - qy) * sa, qy + (sx - qx) * sa + (sy - qy) * ca]; };
  const E = (x, y, rx, ry, tag) => { const [px, py] = T(x, y); ell(b, px, py, rx * k, ry * k, tag); };
  const L = (x0, y0, x1, y1, w, tag) => { const [a0, b0] = T(x0, y0); const [a1, b1] = T(x1, y1); thick(b, a0, b0, a1, b1, Math.round(w * k), tag); };
  const D = (x, y, col, tag = 'fx') => { const [px, py] = T(x, y); dot(b, px, py, col, tag); };
  // legs: [hip x, hip y, knee dx, foot x, foot y, tag]; feet on the ground except when rearing or pawing
  const legs = dash ? { hf: [12, -14, -5, 2, 0], hn: [16, -13, -3, 8, 0], ff: [31, -14, 5, 42, 0], fn: [34, -13, 6, 47, -1] }
    : tell ? { hf: [12, -14, 1, 12, 0], hn: [16, -13, 1, 17, 0], ff: [30, -14, 2, 31, 0], fn: [34, -13, 6, 38, -6] }
      : cheer ? { hf: [12, -14, 1, 11, 0], hn: [16, -13, 1, 18, 0], ff: [30, -14, 6, 33, -6 + ph], fn: [34, -13, 7, 38, -5 - ph] }
        : ph ? { hf: [12, -14, 2, 15, 0], hn: [16, -13, 2, 21, 0], ff: [30, -14, -2, 27, 0], fn: [34, -13, -2, 31, 0] }
          : { hf: [12, -14, -4, 4, 0], hn: [16, -13, -3, 9, 0], ff: [30, -14, 4, 39, 0], fn: [34, -13, 5, 43, 0] };
  const leg = ([hx, hy, kd, fx, fy], tag, w) => {
    const kx = (hx + fx) / 2 + kd * 0.5; const ky = G + hy / 2 + fy / 2 - 1;
    L(hx, G + hy, kx, ky, w, tag); L(kx, ky, fx, G - 1 + fy, w - 1, tag);
    const [px, py] = T(fx, G - 1 + fy); b.rect(Math.round(px) - 1, Math.round(py), 3, 2, 'hoof', 'hoof');
  };
  // dust kicked up behind (and a cloud when it charges)
  const dust = dash ? [[-2, -3, 4], [-6, -6, 3], [-9, -2, 3], [-12, -7, 2], [0, -9, 2], [-4, -11, 2]] : cheer ? [] : [[2 - ph * 3, -2, 2], [-2 - ph, -4, 2], [-5 + ph, -1, 1]];
  for (const [dx, dy, r] of dust) { const [cx0, cy0] = T(6 + dx, G + dy); for (let y = -r; y <= r; y += 1) for (let x = -r - 1; x <= r + 1; x += 1) if (inEll(x, y, 0, 0, r + 0.5, r * 0.8 + 0.5)) dot(b, cx0 + x, cy0 + y, y < 0 ? '#f4d6a4' : '#d8a068'); }
  // the far legs, the tail
  leg(legs.hf, 'dark', 4); leg(legs.ff, 'dark', 4);
  if (dash || frame === 'run1') { L(6, G - 23, 1, G - 29, 2, 'silver'); D(0, G - 30, '#3c2720', 'dark'); D(1, G - 31, '#3c2720', 'dark'); }
  else { L(6, G - 23, 3, G - 16, 2, 'silver'); D(3, G - 15, '#3c2720', 'dark'); D(2, G - 15, '#3c2720', 'dark'); }
  // hindquarters and belly (the paler coat), then the near hind leg
  E(13, G - 20, 8.5, 7, 'silver'); E(22, G - 19, 9, 8, 'silver');
  leg(legs.hn, 'silver', 5);
  // the hump and the shaggy cape, hanging in a fringe over the front legs
  E(29, G - 23, 9.5, 11, 'fur'); E(24, G - 27, 6, 5, 'fur');
  for (let x = 24; x <= 36; x += 2) L(x, G - 16, x + (dash ? -1 : 0), G - 11 + ((x / 2) % 2), 2, 'fur');
  leg(legs.fn, 'fur', 5);
  // the big head, low and forward (lower still for the tell and the charge), the beard
  const hd = dash ? [44, G - 13] : tell ? [40, G - 12] : cheer ? [41, G - 18] : [39, G - 16];
  const [hx, hy] = hd;
  E(hx, hy, 6, 6.5, 'fur'); E(hx - 3, hy - 4, 4, 4, 'fur');
  L(hx - 1, hy + 5, hx - 1, hy + 9, 3, 'fur'); L(hx + 1, hy + 5, hx + 1, hy + 8, 2, 'fur');
  E(hx + 4.5, hy + 2.5, 3.6, 3.4, 'face');
  // short horns, curving up and in
  // short horns on top of the head: out, then hooking up (the far one a step behind)
  for (const ox of [-4, 1]) { L(hx + ox, hy - 5, hx + ox - 2, hy - 8, 1, 'horn'); L(hx + ox - 2, hy - 8, hx + ox - 1, hy - 11, 1, 'horn'); }
  const [ex, ey] = T(hx - 2, hy - 1);
  eyes(b, Math.round(ex), Math.round(ey), cheer ? 'shut' : 'cross', 5, '#ffffff', true);
  const [mx, my] = T(hx + 2, hy + 4);
  mouth(b, Math.round(mx), Math.round(my), cheer ? 'laugh' : tell ? 'roar' : 'grin', cheer || tell ? 6 : 5, pal.mouth, cheer || tell ? 4 : null);
  D(hx + 7, hy + 1, '#2a1a26', 'dark');
  // snorts: puffs from the nose for the tell, a burst of dust and speed lines for the charge
  if (tell) for (const [dx, dy] of [[10, 1], [12, -1], [13, 2], [15, 0]]) D(hx + dx, hy + dy - ph, '#ffffff');
  if (dash) for (let i = 0; i < 4; i += 1) for (let j = 0; j < 5 + i; j += 1) dot(b, 2 - j * 2, G - 30 + i * 6, j % 2 ? '#ffffff' : '#f4d6a4', 'fx');
  if (cheer) for (const [dx, dy] of [[8, -12], [14, -8], [2, -16]]) { const [px, py] = T(hx + dx, hy + dy - ph * 2); dot(b, px, py, '#fff3bf', 'fx'); dot(b, px + 1, py + 1, '#ffd43b', 'fx'); }
  const [mid] = T(24, G - 20);
  return { feet: G, mid: Math.round(mid) };
};

/**
 * The very cross turkey (Zion): a plump bronze wild turkey, its tail a great fan with pale tips, a
 * bare blue head, red wattles and a snood that wobbles over its beak. It runs like a small
 * dinosaur, draws its head back and rattles its fan for the tell, folds up flat and stretches out
 * beak first to peck, and flaps on the spot, gobbling, when it gets you.
 */
BODIES.turkey = function turkey(b, pal, frame) {
  const cheer = frame.startsWith('cheer'); const tell = frame === 'tell'; const dash = frame === 'dash';
  const ph = frame === 'run1' || frame === 'cheer1' ? 1 : 0;
  const bx = dash ? 24 : 23; const by = dash ? G - 11 : cheer ? G - 14 - ph * 3 : tell ? G - 12 : G - 15 - ph;
  // the tail: a fan of feathers, each dark, then rust, a dark bar and a pale tip; folded out behind when it pecks
  const fan = (cx, cy, R, a0, a1, n) => {
    for (let y = Math.floor(cy - R - 1); y <= cy + R + 1; y += 1) for (let x = Math.floor(cx - R - 1); x <= cx + R + 1; x += 1) {
      const dx = x + 0.5 - cx; const dy = y + 0.5 - cy; let a = Math.atan2(-dy, dx); if (a < a0 - 0.01) a += Math.PI * 2; if (a < a0 || a > a1) continue;
      const u = ((a - a0) / (a1 - a0)) * n; const f = u - Math.floor(u); const d = Math.hypot(dx, dy); const r = R * (1 - 0.09 * (Math.abs(f - 0.5) * 2) ** 3);
      if (d > r) continue; const q = d / R;
      const t = f < 0.1 && q > 0.35 ? 'dark' : q > 0.88 ? 'horn' : q > 0.78 ? 'dark' : q > 0.56 ? 'silver' : q > 0.48 ? 'dark' : 'silver';
      b.set(x, y, t, t);
    }
  };
  if (dash) fan(bx - 5, by - 1, 22, Math.PI * 0.86, Math.PI * 1.1, 4);
  else fan(bx - 6, by - 3, tell ? 23 : cheer ? 22 : 20 + ph, tell ? 0.12 : 0.3 + ph * 0.05, tell ? 3.5 : 3.36, 9);
  // legs: long, pink, three toes; running, leaping (the peck), dancing (the cheer)
  const leg = (hx, kx, ky, fx, fy) => { thick(b, hx, by + 6, kx, ky, 3, 'fur'); thick(b, kx, ky, fx, fy - 1, 2, 'hoof'); for (const t of [-2, 0, 1, 2, 3]) b.set(Math.round(fx + t), Math.round(fy - (t === -2 ? 1 : 0)), 'hoof', 'hoof'); };
  if (dash) { leg(bx - 5, bx - 9, by + 8, bx - 15, by + 6); leg(bx - 1, bx - 4, by + 9, bx - 10, by + 9); }
  else if (tell) { leg(bx - 4, bx - 6, G - 5, bx - 5, G - 1); leg(bx + 4, bx + 3, G - 5, bx + 6, G - 1); }
  else if (cheer) { leg(bx - 4, bx - 5, by + 9, bx - 7 - ph * 2, ph ? by + 12 : G - 1); leg(bx + 4, bx + 5, by + 9, bx + 6 + ph * 2, ph ? by + 12 : G - 1); }
  else if (ph) { leg(bx - 3, bx - 6, by + 10, bx - 11, G - 5); leg(bx + 3, bx + 2, by + 10, bx + 1, G - 1); }
  else { leg(bx - 3, bx - 5, by + 9, bx - 9, G - 1); leg(bx + 3, bx + 8, by + 8, bx + 12, G - 2); }
  // the neck and the plump body, a sheen of green on the breast, the scruffy beard
  const hx = dash ? bx + 22 : tell ? bx + 5 : cheer ? bx + 9 : bx + 14; const hy = dash ? by - 3 : tell ? by - 19 : cheer ? by - 18 : by - 14;
  if (cheer) for (const [sx, k] of [[-1, 0], [1, 1]]) { const up = (ph + k) % 2; tri(b, [[bx + sx * 4, by - 5], [bx + sx * 19, by - (up ? 17 : 7)], [bx + sx * 9, by + 4]], 'dark'); }
  thick(b, bx + 7, by - 3, hx - 1, hy + 3, 5, 'face');
  ell(b, bx, by, dash ? 12 : 11, dash ? 7 : 8.5, 'fur'); ell(b, bx + 6, by - 1, 5.5, dash ? 5 : 6.5, 'fur');
  for (const [dx, dy] of [[8, -3], [9, 0], [8, 3], [5, -4], [6, 1], [5, 4]]) b.rect(Math.round(bx + dx), Math.round(by + dy), 2, 1, 'light', 'light');
  if (!dash) thick(b, bx + 11, by + 2, bx + 12 + ph, by + 8, 1, INK);
  // the near wing: tucked in, its long feathers barred; flapping when it gobbles
  if (cheer) { const wy = by + (ph ? 7 : -13); tri(b, [[bx + 3, by - 4], [bx - 17, wy], [bx - 2, by + 5]], 'dark'); for (const q of [0.35, 0.6, 0.85]) thick(b, bx - 17 * q, by + (wy - by) * q - 1, bx - 13 * q - 1, by + (wy - by) * q + 3, 1, 'horn'); }
  if (!cheer) { ell(b, bx - 2, by + (dash ? -1 : 1), 7.5, 4.5, 'dark'); for (let i = 0; i < 4; i += 1) thick(b, bx - 7 + i * 3, by + (dash ? 0 : 2), bx - 8 + i * 3, by + (dash ? 2 : 4), 1, i % 2 ? 'horn' : 'silver'); }
  // the head: blue, a red crown, wattles under the beak, the snood over it
  ell(b, hx, hy, 5, 4.8, 'face');
  for (let x = -3; x <= 3; x += 1) b.set(Math.round(hx + x), Math.round(hy - 4 - (Math.abs(x) < 2 ? 1 : 0)), 'fire', 'fire');
  const open = tell || cheer; const jaw = open ? 3 : dash ? 1 : 0;
  if (open) b.fill(Math.round(hx + 3), Math.round(hy), 5, 4, () => pal.mouth, 'fx');
  tri(b, [[hx + 3, hy - 2.5], [hx + 11, hy + 1 - (open ? 1.5 : 0)], [hx + 3, hy + 1.5]], 'beak');
  tri(b, [[hx + 3, hy + 1 + jaw], [hx + 9, hy + 2 + jaw * 1.2], [hx + 3, hy + 3.5 + jaw]], 'beak');
  thick(b, hx + 4, hy - 3, hx + 5 - (ph ? 1 : 0), hy + 2 + ph, 2, 'fire'); // the snood
  ell(b, hx + 2, hy + 6 + jaw * 0.6, 2.2, 3 + ph * 0.5, 'fire'); // the wattles
  eyes(b, Math.round(hx - 3), Math.round(hy - 2), cheer ? 'shut' : 'cross', 4, '#ffffff', true);
  // feathers shaken loose, a rattle round the fan (tell), speed lines (the peck)
  if (tell) for (const [dx, dy] of [[-30, -10], [-27, -20], [-17, -27], [-4, -28]]) { dot(b, bx + dx, by + dy, '#ffe066'); dot(b, bx + dx + 1, by + dy, '#ffe066'); }
  if (dash) for (let i = 0; i < 3; i += 1) for (let j = 0; j < 5 + i; j += 1) dot(b, 4 - j * 2, by - 6 + i * 8, j % 2 ? '#ffffff' : '#f0c8a8');
  if (cheer) for (const [dx, dy] of [[-22, -20], [16, -24], [22, -14]]) { const y = by + dy - 4 + ph * 4; for (let k = 0; k < 3; k += 1) dot(b, bx + dx + k, y + k * 0.7, k ? '#b8642e' : '#f8e6c0'); }
  return { feet: G, mid: bx };
};

// ---------- the giant key lime (the Florida Keys) ----------
/** The rind from the light to the shade; and the white-green of a juice drop. */
const RIND = ['#f0fca0', '#cdee62', '#a8d840', '#7cba38', '#549638', '#3a7440'];
const JUICE = ['#f4ffc4', '#c8ec6c', '#8cc83c'];
/** The rind's color at a place on the ball (x, y from its middle, 1 at its edge): round, lit from the upper left, a little light coming back up from the sand. */
const rindAt = (x, y) => { const d = Math.hypot(x, y); const v = (x * 0.55 + y * 0.8) * 2 + d * d * 1.3 - (d > 0.82 && y > 0.3 ? 0.9 : 0) + 1.35; return Math.max(1, Math.min(4, Math.round(v))); };

/** From the side: it rolls along on its rim, two leaves flapping on its stem like a tuft of hair, dimples turning with it, juice flying. */
BODIES.lime = function lime(b, pal, frame) {
  const cheer = frame.startsWith('cheer'); const tell = frame === 'tell'; const dash = frame === 'dash';
  const ph = frame === 'run1' || frame === 'cheer1' ? 1 : 0;
  const rx = dash ? 17 : tell ? 17 : 15; const ry = dash ? 11 : tell ? 12 : 15; const cx = dash ? 38 : 28; const cy = G - ry - (cheer ? 3 + ph * 3 : dash ? 1 : 0);
  // juice and sand flying behind
  if (!cheer) for (let i = 0; i < (dash ? 13 : 7); i += 1) { const x = cx - rx - 3 - ((i * 7 + ph * 4) % (dash ? 26 : 15)); const y = G - 2 - ((i * 5 + ph * 3) % (dash ? 17 : 11)); dot(b, x, y, JUICE[i % 3]); if (i % 3 === 0) { dot(b, x + 1, y, JUICE[1]); dot(b, x, y + 1, JUICE[2]); dot(b, x + 1, y + 1, JUICE[2]); } }
  if (dash) for (let i = 0; i < 4; i += 1) for (let j = 0; j < 9 + (i % 2) * 5; j += 1) if (j % 4) dot(b, cx - rx - 2 - j, cy - 7 + i * 4, i % 2 ? '#ffffff' : RIND[1]);
  // the leaves and the stem
  const leaf = (dir, up) => { const x0 = cx + dir; const y0 = cy - ry - 2; for (let i = 0; i <= 10; i += 1) { const u = i / 10; const x = x0 + dir * i; const y = y0 - Math.sin(u * 2.2) * up + (dir > 0 && dash ? -2 * u : 0); const w = Math.round(Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.08)) * 2.4); for (let q = -w; q <= w; q += 1) b.set(Math.round(x), Math.round(y + q), q === 0 ? '#8ed46c' : q < 0 ? '#4cb058' : '#2c7c4c', 'leaf'); } };
  if (dash) { leaf(-1, 2); leaf(-1, -3); } else { leaf(-1, tell ? 1 : 5 + ph * 2); leaf(1, tell ? 0 : 6 - ph * 2); }
  b.rect(cx - 1, cy - ry - 4, 3, 6, '#7c5c3c', 'stem'); b.set(cx - 1, cy - ry - 4, '#c49a60', 'stem');
  // the ball
  b.fill(cx - rx - 1, cy - ry - 1, rx * 2 + 3, ry * 2 + 3, (x, y) => (inEll(x, y, cx, cy, rx, ry) ? RIND[rindAt((x - cx) / rx, (y - cy) / ry)] : null), 'rind');
  // dimples that turn as it rolls, a shine that stays
  const turn = ph * 0.5 + (dash ? 0.9 : 0);
  for (let i = 0; i < 16; i += 1) { const a = i * 2.4 + turn; const q = 0.35 + 0.5 * ((i * 0.37) % 1); const u = Math.cos(a) * q; const v = Math.sin(a) * q; if (u > -0.32 && v > -0.55 && v < 0.62 && u < 0.7) continue; const x = Math.round(cx + u * rx); const y = Math.round(cy + v * ry); b.set(x, y, RIND[Math.min(5, rindAt(u, v) + 1)], 'rind'); b.set(x - 1, y - 1, RIND[Math.max(0, rindAt(u, v) - 1)], 'rind'); }
  for (const [dx, dy] of [[-0.62, -0.42], [-0.56, -0.52], [-0.48, -0.6], [-0.38, -0.66], [-0.68, -0.28]]) { b.rect(Math.round(cx + dx * rx), Math.round(cy + dy * ry), 2, 1, '#fbffe0', 'rind'); }
  // the face; pink cheeks
  const fx = cx + (dash ? 5 : 2); const fy = cy - (dash ? 4 : tell ? 5 : 5);
  eyes(b, fx - 2, fy, cheer ? 'shut' : 'cross', 7, '#ffffff', true);
  mouth(b, fx - 2, fy + 5, cheer ? 'laugh' : tell || dash ? 'roar' : 'grin', tell || cheer ? 10 : 8, pal.mouth, tell || cheer ? 6 : dash ? 5 : null);
  for (const dx of [-5, 9]) for (let i = 0; i < 2; i += 1) dot(b, fx + dx + i, fy + 4, '#f0a47c', 'rind');
  if (cheer) for (const [dx, dy] of [[-15, -14], [-8, -22], [9, -23], [16, -15], [19, -6]]) { dot(b, cx + dx, cy + dy - ph * 2 + 4, JUICE[0]); dot(b, cx + dx, cy + dy - ph * 2 + 5, JUICE[1]); dot(b, cx + dx + 1, cy + dy - ph * 2 + 5, JUICE[2]); }
  if (tell) for (const [dx, dy] of [[-19, 6], [-21, 9], [19, 7], [21, 10]]) dot(b, cx + dx, cy + dy, JUICE[1]);
  return { feet: G, mid: cx };
};

/**
 * The lime from behind, for the ski race (as js/chaserbacks.js draws the others): rolling away
 * down the hill, so its stem and its tip are at its sides and the dimples, and a fruit sticker,
 * go round over the top. frame: js/chaserbacks.js BACK_FRAMES; f: fine pixels to a game pixel.
 * Returns { pic, ax, ay, top } (ax, ay: its foot; top: the first row of its body).
 */
export function limeBack(frame, f) {
  const lunge = frame === 'lunge'; const rise = frame === 'rise'; const tired = frame === 'tired'; const ph = frame === 'run1' ? 1 : 0;
  const [rx, ry, lift] = lunge ? [10.4, 8.4, 0.5] : rise ? [20, 19.5, 2] : tired ? [15.5, 9.5, 0] : [15, 14.2, ph];
  const half = lunge ? 13 : 31; const up = ry * 2 + lift + (rise ? 14 : 12); const ink = Math.max(1, Math.round(f * 0.6));
  const w = Math.ceil(half * 2 * f); const h = Math.ceil((up + 3) * f); const ax = Math.round(half * f); const ay = Math.round(up * f);
  const p = new Pic(w, h); const col = RIND.map(C); const cy = -ry - lift;
  const blob = (x0, y0, x1, y1, fn) => { for (let y = Math.floor(ay + y0 * f); y <= ay + y1 * f; y += 1) for (let x = Math.floor(ax + x0 * f); x <= ax + x1 * f; x += 1) { const c = fn((x + 0.5 - ax) / f, (y + 0.5 - ay) / f); if (c) p.set(x, y, c); } };
  // the stem and leaves at its left end (up over the lunge's narrow lane), the tip at its right
  const leaf = (bx, by, a, len, wd) => { const ca = Math.cos(a); const sa = Math.sin(a); blob(Math.min(bx, bx + ca * len) - wd - 1, Math.min(by, by + sa * len) - wd - 1, Math.max(bx, bx + ca * len) + wd + 1, Math.max(by, by + sa * len) + wd + 1, (x, y) => { const u = ((x - bx) * ca + (y - by) * sa) / len; const v = -(x - bx) * sa + (y - by) * ca; if (u < 0 || u > 1) return null; const m = wd * Math.sin(Math.PI * u ** 0.8); if (Math.abs(v) > m) return null; return C(Math.abs(v) < 0.35 ? '#8ed46c' : (ca >= 0 ? v < 0 : v > 0) ? '#4cb058' : '#2c7c4c'); }); };
  const nub = lunge ? 1 : 2; blob(-rx - nub, cy - 2.4, -rx + 2, cy + 2.4, (x, y) => (Math.abs(y - cy) < 2 ? C(y < cy ? '#b48c58' : '#7c5c3c') : null)); blob(rx - 2, cy - 3, rx + nub, cy + 3, (x, y) => (Math.abs(y - cy) < 2.6 - (x - rx) * 0.6 ? col[y < cy - 1 ? 2 : 4] : null));
  if (lunge) { leaf(-6.5, cy - ry * 0.7, -1.9, 8, 2.1); leaf(-5, cy - ry * 0.8, -1.2, 7, 1.9); } else { const s = tired ? 0.9 : -0.6 - ph * 0.25; leaf(-rx, cy - 1, Math.PI - s, tired ? 8 : 9.5, 2.7); leaf(-rx + 1, cy - 2, tired ? Math.PI + 0.25 : -2 + ph * 0.2, 9, 2.5); }
  // the ball: lit from the upper left
  blob(-rx, cy - ry, rx, cy + ry, (x, y) => { const u = x / rx; const v = (y - cy) / ry; return u * u + v * v > 1 ? null : col[rindAt(u, v)]; });
  // what goes round with it: dimples, and the sticker
  const turn = lunge ? 0.7 : ph * 0.45 + (rise ? 0.2 : 0);
  for (let i = 0; i < 40; i += 1) { const u = (((i * 0.618) % 1) * 2 - 1) * 0.88; const a = ((i * 0.37 + turn / 6.28) % 1) * Math.PI * 2; if (Math.cos(a) < 0.15) continue; const v = Math.sin(a) * Math.sqrt(1 - u * u); if (u * u + v * v > 0.8) continue; const x = u * rx; const y = cy + v * ry; const t = rindAt(u, v); const s = 0.6; blob(x - s, y - s, x + s, y + s, (gx, gy) => (Math.hypot(gx - x, gy - y) < s ? col[Math.min(5, t + 1)] : null)); if (f > 1.3) blob(x - 1, y - 1, x - 0.4, y - 0.4, () => col[Math.max(0, t - 1)]); }
  { const v = lunge ? -0.1 : ph ? -0.02 : 0.28; const sx = rx * 0.34; const sy = cy + v * ry; const sq = Math.sqrt(1 - v * v); blob(sx - 5, sy - 4, sx + 5, sy + 4, (x, y) => { const e = ((x - sx) / 4.4) ** 2 + ((y - sy) / (3.3 * sq)) ** 2; if (e > 1) return null; if (e > 0.62) return C('#fffaf0'); const gy = (y - sy) / sq; return C(gy > 0.7 ? '#2c94c4' : Math.hypot(x - sx, gy - 0.7) < 1.7 ? '#fff0a0' : gy > -0.6 ? '#ff8a5c' : '#ffb454'); }); } // (a sticker with a sunset on it)
  // the shine
  blob(-rx, cy - ry, 0, cy, (x, y) => { const u = (x / rx + 0.46) / 0.24; const v = ((y - cy) / ry + 0.56) / 0.12; const e = (u * 0.8 + v * 0.5) ** 2 + (v * 0.85 + u * 0.45) ** 2; return e < 1 ? C('#fbffe0') : null; });
  // ink round it all, drawn into the empty pixels
  const on = new Uint8Array(w * h); for (let i = 0; i < w * h; i += 1) on[i] = p.d[i * 4 + 3] ? 1 : 0;
  const at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && on[y * w + x]; const K = C(INK); let top = h;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { if (on[y * w + x]) { top = Math.min(top, y); continue; } let near = false; for (let d = 1; d <= ink && !near; d += 1) near = at(x - d, y) || at(x + d, y) || at(x, y - d) || at(x, y + d); if (near) p.set(x, y, K); }
  // juice flying off it, with no ink
  const drops = lunge ? [[-11.6, -5, 0.9], [11.6, -6, 0.9], [-12, -11, 0.6], [12, -12, 0.6], [4, -20, 0.8], [8, -18, 0.6]] : rise ? [[-23, -12, 1.4], [23, -16, 1.4], [-20, -30, 1], [19, -33, 1.1], [4, -42, 1.2], [12, -40, 0.8]] : tired ? [[17, -1.4, 1.2], [21, -0.9, 0.9], [-18, -1, 1]] : [[-20 + ph * 2, -6 - ph * 3, 1.2], [20 - ph, -9 + ph * 3, 1.2], [18 + ph * 2, -20 - ph * 2, 0.9], [5 - ph * 2, -32 + ph, 1], [23, -3 - ph * 2, 0.8]];
  for (const [x, y, r] of drops) blob(x - r, y - r * 1.3, x + r, y + r * 1.3, (gx, gy) => (((gx - x) / r) ** 2 + ((gy - y) / (r * 1.3)) ** 2 <= 1 ? C(gy < y - r * 0.3 ? JUICE[0] : gx < x + r * 0.3 ? JUICE[1] : JUICE[2]) : null));
  return { pic: p, ax, ay, top: Math.max(0, top - ink) };
}
/** Chasers whose back is drawn here: (frame, fine pixels to a game pixel) => { pic, ax, ay, top }. */
export const OWN_BACKS = { lime: limeBack };

// ---------- shading ----------
const SHADED = ['hoof', 'tummy', 'bellyb', 'crust', 'stick', 'bone', 'antenna', 'fur', 'dark', 'face', 'sole', 'silver', 'scale', 'scaleb', 'belly', 'wing', 'wingb', 'horn', 'main', 'fin', 'hull', 'rim', 'dome', 'alien', 'smoke', 'beak'];
function finish(b, pal) {
  const base = {
    hoof: pal.hoof, fur: pal.fur, dark: pal.dark, face: pal.face, sole: pal.face && mix(pal.face, '#1b1430', 0.25), silver: pal.silver,
    tummy: pal.face, bellyb: pal.belly && mix(pal.belly, '#1b1430', 0.18), crust: pal.top, stick: '#6e4520', bone: pal.wing && mix(pal.wing, '#1b1430', 0.45), antenna: '#ffe066',
    scale: pal.scale, scaleb: pal.scale && mix(pal.scale, '#1b1430', 0.3), belly: pal.belly, wing: pal.wing, wingb: pal.wing && mix(pal.wing, '#1b1430', 0.35), horn: pal.horn,
    main: pal.main, light: pal.light, top: pal.top, fire: pal.fire, fin: pal.fin, hull: pal.hull, rim: pal.rim, dome: pal.dome, alien: pal.alien,
    beak: pal.beak, smoke: '#e9ecef', beam: pal.beam && `${pal.beam}99`, beamb: pal.beam && `${pal.beam}55`,
  };
  const ramps = {};
  const top = (x, y) => !b.get(x, y - 1);
  const bottom = (x, y) => !b.get(x, y + 1) || !b.get(x + 1, y);
  b.map((c, t, x, y) => {
    if (t === 'fxhole') return null;
    if (t === 'beam') return c === 'beamb' ? base.beamb : base.beam;
    if (c === 'puff') return pal.dark;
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
