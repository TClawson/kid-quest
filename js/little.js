// Little games for the littlest: Little Bakery (the kitchen in the village) and Animal Puzzles
// (the puzzle box in the buddy's room). Pictures only, big buttons, nothing timed and nothing
// that can go wrong. Rules and the star jar are in littlerules.js.
//
// One full-screen overlay with a 16:10 stage. Its screens:
//   hub     the star jar, the buddy (tap it for a hop), a door to each game and the sticker book
//   bakery  an animal comes in its map's way and shows the cookie it wants; the kid picks a cutter
//           and a frosting (the wished one sparkles right away), taps or drags on the cookie for
//           sprinkles, taps candies on and rings the bell; the cookie bakes and the animal eats it
//           in three bites. The last round of a visit is a free cookie for her buddy, no wish.
// Now and then the animal is a visitor from a sibling's map (its own cutter, frosting and page
// in the sticker book). How each round went is kept (opts.onResult) for the levels to come.
//   puzzle  a picture of a map animal cut into 2, 4 or 6 pieces: drag a piece near its spot, or
//           tap a piece and then the spot it goes in (a wrong spot sends it back to the tray)
//   book    the map's six stickers (shadows until met), hearts for repeat visits, gold ones
// A visit (one star) is VISIT_ROUNDS rounds. In a game the house button has to be held to leave,
// so a palm on the corner doesn't end it. A little hand points at what to tap after a while.

import { critterById } from './critters.js';
import { critterPic } from './critterart.js';
import { LITTLE_MAPS, littleMap, voiceOf, roundAnimal, mapOf, cleanPuzzle, stageLayout, VISIT_ROUNDS, GOLD_CHANCE, JAR_MAX } from './littlerules.js';
import { keptCanvas } from './pixelkit.js';
import { paintOutdoor, paintPuzzleScene, paintKitchen, paintGhost, paintBookStrip, littleProps, stickerUrl, haloUrl, glowUrl, paintIcon } from './littleart.js';

const INK = '#2a1838';
const N = 48; // the cookie's pixels
const CUST_WIDE = 34; // cqw: the most a customer takes at the counter, clear of the cake plate (css/little.css .lt-customer, .lt-plate)
const DARK_SCENES = ['bg-galaxy', 'bg-space']; // their puzzle scenes have a night sky, where a dark shadow can't be seen
const RAINBOW = ['#ff6b6b', '#ffa94d', '#ffe066', '#69db7c', '#74c0fc', '#b197fc'];
const BASE_FROST = ['#ff9ec4', '#74c0fc', '#ffe066'];
const SHAPES = ['circle', 'heart', 'star'];


const rnd = (n) => Math.floor(Math.random() * n);
const pick = (a) => a[rnd(a.length)];

// ---------------- sound: little synth blips, and a call for each animal ----------------
let actx = null;
let soundOn = true;
function tone(f, t = 0.12, type = 'square', vol = 0.06, delay = 0, slide = 0) {
  if (!soundOn) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(); const g = actx.createGain(); const at = actx.currentTime + delay;
    o.type = type; o.frequency.setValueAtTime(f, at); if (slide) o.frequency.exponentialRampToValueAtTime(slide, at + t);
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + t);
    o.connect(g).connect(actx.destination); o.start(at); o.stop(at + t + 0.02);
  } catch { /* no sound on this device */ }
}
function noise(t = 0.15, vol = 0.05, hp = 3000) {
  if (!soundOn) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const b = actx.createBuffer(1, Math.ceil(actx.sampleRate * t), actx.sampleRate); const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = actx.createBufferSource(); const g = actx.createGain(); const f = actx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = hp; g.gain.value = vol;
    s.buffer = b; s.connect(f).connect(g).connect(actx.destination); s.start();
  } catch { /* no sound on this device */ }
}
const SFX = {
  pop: () => tone(520, 0.08, 'triangle', 0.07, 0, 880),
  squish: () => tone(220, 0.3, 'sine', 0.14, 0, 90),
  shake: () => noise(0.1, 0.05),
  plink: () => { tone(784, 0.08, 'triangle', 0.08); tone(1175, 0.1, 'triangle', 0.06, 0.06); },
  ding: () => { tone(1318, 0.6, 'sine', 0.1); tone(1975, 0.7, 'sine', 0.05, 0.02); },
  crunch: () => noise(0.12, 0.12, 900),
  chime: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.2, 'triangle', 0.07, i * 0.09)),
  snap: () => tone(700, 0.06, 'square', 0.05, 0, 1200),
  star: () => [1046, 1318, 1568].forEach((f, i) => tone(f, 0.12, 'triangle', 0.06, i * 0.07)),
  soft: () => [660, 880].forEach((f, i) => tone(f, 0.2, 'sine', 0.07, i * 0.12)),
  whoosh: () => noise(0.35, 0.04, 600),
};
const VOICES = {
  squeak: () => [0, 0.14].forEach((d) => tone(1400, 0.08, 'sine', 0.08, d, 2000)),
  chitter: () => [0, 0.07, 0.14, 0.21].forEach((d) => tone(1100 + rnd(300), 0.05, 'square', 0.04, d)),
  tweet: () => [0, 0.16, 0.32].forEach((d, i) => tone(2000 + i * 200, 0.1, 'sine', 0.07, d, 2800)),
  grunt: () => { tone(110, 0.35, 'sawtooth', 0.07, 0, 80); tone(90, 0.3, 'sawtooth', 0.05, 0.3, 70); },
  whistle: () => tone(900, 0.4, 'sine', 0.08, 0, 1600),
  ribbit: () => [0, 0.18].forEach((d) => tone(180, 0.12, 'square', 0.07, d, 260)),
  blub: () => [0, 0.12, 0.24].forEach((d) => tone(300, 0.1, 'sine', 0.1, d, 700)),
  click: () => [0, 0.08, 0.16].forEach(() => noise(0.03, 0.12, 2000)),
  baa: () => { tone(420, 0.5, 'sawtooth', 0.05, 0, 380); tone(430, 0.5, 'triangle', 0.04, 0, 390); },
};
const call = (id) => (VOICES[voiceOf(id)] || VOICES.squeak)();

// ---------------- pixel helpers ----------------
// every canvas here is kept in memory, not on the GPU (pixelkit.js keptCanvas): Chrome on the tablet
// drops GPU canvases when memory runs short, and these stay on screen (the scene, the puzzle picture,
// its ghost and pieces, the cookie)
function mk(w, h) { const c = keptCanvas(w, h); c.className = 'lt-pix'; return c; }
function img(src) { const i = new Image(); i.src = src; i.className = 'lt-pix'; i.draggable = false; i.alt = ''; return i; }
function sprite(rows, pal) {
  const c = mk(rows[0].length, rows.length); const x = c.getContext('2d');
  rows.forEach((r, y) => [...r].forEach((ch, xx) => { if (pal[ch]) { x.fillStyle = pal[ch]; x.fillRect(xx, y, 1, 1); } }));
  return c.toDataURL();
}
const STAR = ['....#....', '...#y#...', '###yyy###', '#yyyyyyy#', '.#yyyyy#.', '..#yyy#..', '.#yy#yy#.', '#yy#.#yy#', '###...###'];
// the empty jar's hint says "a chore, then a star": a teddy put away, a shirt put on, an arrow, the
// star. Drawn like the star (an ink outline, flat fills) and shown at its pixel size (emptyHint).
// None is taller than 10 pixels (12 of the cloud's): between its bumps the cloud is 13 high inside.
// The teddy sits facing her: round ears, a cream muzzle, tummy and foot pads.
const TEDDY = ['.##......##.', '#cc######cc#', '#bbbbbbbbbb#', '.#b#bbbb#b#.', '.#bbc##cbb#.', '..#bbccbb#..', '.#b######b#.', '#bb#cccc#bb#', '#ccbccccbcc#', '.##########.'];
// the game's shirt (iconart.js 'shirt': its shape and its blue), with the outline
const SHIRT = ['..##..##..', '.#aa##aa#.', '#aaaaaaaa#', '#aaaaaaaa#', '.#aaaaaa#.', '.#aaaaaa#.', '.#aaaaaa#.', '.#aaaaaa#.', '.#aaaaaa#.', '..######..'];
const THEN = ['.....#...', '.....##..', '.....###.', '#########', '#########', '.....###.', '.....##..', '.....#...'];
let ART = null; // sprites, made on first open (they need a canvas)
function art() {
  if (ART) return ART;
  ART = {
    star: sprite(STAR, { '#': INK, y: '#ffd43b' }),
    teddy: sprite(TEDDY, { '#': INK, b: '#b8743a', c: '#f4d8a8' }),
    shirt: sprite(SHIRT, { '#': INK, a: '#5ab0f0' }),
    then: sprite(THEN, { '#': INK }),
    heart: sprite(['.##..##.', '#pp##pw#', '#ppppppw', '#pppppp#', '.#pppp#.', '..#pp#..', '...##...'], { '#': INK, p: '#ff5c8a', w: '#ffc2d4' }),
    heartEmpty: sprite(['.##..##.', '#ee##ee#', '#eeeeee#', '#eeeeee#', '.#eeee#.', '..#ee#..', '...##...'], { '#': '#cbb99a', e: '#fff6e6' }),
    sparkle: sprite(['...#...', '...y...', '..yyy..', '#yyWyy#', '..yyy..', '...y...', '...#...'], { '#': '#fff3a0', y: '#ffd43b', W: '#ffffff' }),
  };
  return ART;
}
const picCache = new Map();
/** An animal's picture as a data URL (frame 'pose' or 'stand'), with its size. */
function animalPic(id, frame = 'pose') {
  const key = `${id}|${frame}`;
  if (picCache.has(key)) return picCache.get(key);
  const c = critterById(id);
  const cv = critterPic(c.look, frame);
  const p = { url: cv.toDataURL(), w: cv.width, h: cv.height, name: c.name };
  picCache.set(key, p);
  return p;
}
const ARROW = '<svg viewBox="0 0 8 10" shape-rendering="crispEdges"><path fill="#2a1838" d="M1 0h2v1h1v1h1v1h1v1h1v2H6v1H5v1H4v1H3v1H1v-1H0V9h1V1H0V0z"/><path fill="#ffd43b" d="M2 2h1v1h1v1h1v2H4v1H3v1H2z"/></svg>';
const HAND = '<svg viewBox="0 0 12 14" shape-rendering="crispEdges"><path fill="#2a1838" d="M4 0h2v1h1v4h2v1h2v1h1v5h-1v2H4v-1H3v-1H2v-1H1V8H0V6h2v1h1V1h1z"/><path fill="#fff" d="M4 1h2v5h1V6h2v1h2v5h-1v1H5v-1H4v-1H3v-1H2V8H1V7h1v1h2z"/></svg>';
const HOUSE = '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><path fill="#2a1838" d="M8 1 1 8h2v7h4v-4h2v4h4V8h2z"/><path fill="#ffd43b" d="M8 3 4 7v7h2v-4h4v4h2V7z"/></svg>';
const BOOK = '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><path fill="#2a1838" d="M2 2h12v12H2z"/><path fill="#d9467a" d="M3 3h10v10H3z"/><path fill="#ffd43b" d="M8 5l1 2h2l-2 1 1 2-2-1-2 1 1-2-2-1h2z"/></svg>';

// ---------------- cookies ----------------
function shapePath(ctx, shape, s) {
  const c = N / 2;
  ctx.beginPath();
  if (shape === 'circle') ctx.arc(c, c, 21 * s, 0, Math.PI * 2);
  else if (shape === 'heart') { ctx.save(); ctx.translate(c, c + 2); ctx.scale(s, s); ctx.moveTo(0, 18); ctx.bezierCurveTo(-30, -2, -18, -26, 0, -10); ctx.bezierCurveTo(18, -26, 30, -2, 0, 18); ctx.restore(); }
  else if (shape === 'star') { for (let i = 0; i < 10; i += 1) { const r = (i % 2 ? 10 : 23) * s; const a = -Math.PI / 2 + i * Math.PI / 5; ctx.lineTo(c + r * Math.cos(a), c + 2 + r * Math.sin(a)); } }
  else if (shape === 'flower') { for (let i = 0; i < 5; i += 1) { const a = -Math.PI / 2 + i * 2 * Math.PI / 5; ctx.moveTo(c + 13 * s * Math.cos(a) + 10 * s, c + 13 * s * Math.sin(a)); ctx.arc(c + 13 * s * Math.cos(a), c + 13 * s * Math.sin(a), 10 * s, 0, Math.PI * 2); } ctx.moveTo(c + 12 * s, c); ctx.arc(c, c, 12 * s, 0, Math.PI * 2); }
  else if (shape === 'fish') { ctx.ellipse(c - 3, c, 16 * s, 11 * s, 0, 0, Math.PI * 2); ctx.moveTo(c + 9 * s, c); ctx.lineTo(c + 22 * s, c - 11 * s); ctx.lineTo(c + 22 * s, c + 11 * s); }
  else if (shape === 'leaf') { ctx.save(); ctx.translate(c, c); ctx.rotate(-0.6); ctx.scale(s, s); ctx.moveTo(0, -22); ctx.quadraticCurveTo(20, 0, 0, 22); ctx.quadraticCurveTo(-20, 0, 0, -22); ctx.restore(); }
  else if (shape === 'shell') { ctx.moveTo(c, c + 20 * s); ctx.arc(c, c + 2, 21 * s, Math.PI * 1.05, Math.PI * 1.95); ctx.closePath(); }
  else if (shape === 'cactus') { ctx.save(); ctx.translate(c, c); ctx.scale(s, s); const pill = (x0, y0, w, h) => { const r = Math.min(w, h) / 2; ctx.moveTo(x0 + w, y0 + r); ctx.arc(x0 + w - r, y0 + r, r, 0, -Math.PI, true); ctx.lineTo(x0, y0 + h - r); ctx.arc(x0 + r, y0 + h - r, r, Math.PI, 0, true); ctx.closePath(); }; pill(-6, -22, 12, 44); pill(-20, -10, 8, 18); const bar = (x0, y0, w, h) => { ctx.moveTo(x0, y0); ctx.lineTo(x0, y0 + h); ctx.lineTo(x0 + w, y0 + h); ctx.lineTo(x0 + w, y0); ctx.closePath(); }; bar(-18, 2, 14, 7); pill(12, -16, 8, 18); bar(4, -4, 14, 7); ctx.restore(); }
  // a long-necked dinosaur: a round body, a tail, a neck up with a small head, two stubby legs
  else if (shape === 'dino') { ctx.save(); ctx.translate(c, c); ctx.scale(s, s); ctx.moveTo(-23, 3); ctx.quadraticCurveTo(-15, 4, -13, -1); ctx.quadraticCurveTo(-7, -10, 3, -5); ctx.quadraticCurveTo(7, -8, 6, -15); ctx.quadraticCurveTo(7, -23, 15, -22); ctx.quadraticCurveTo(23, -21, 22, -16); ctx.quadraticCurveTo(21, -13, 15, -13); ctx.quadraticCurveTo(17, 2, 12, 8); ctx.lineTo(12, 19); ctx.lineTo(4, 19); ctx.lineTo(4, 12); ctx.lineTo(-4, 12); ctx.lineTo(-4, 19); ctx.lineTo(-12, 19); ctx.lineTo(-13, 9); ctx.quadraticCurveTo(-18, 9, -23, 3); ctx.restore(); }
  // a pirate ship: a fat hull with its bow up, one big sail full of wind, a flag
  else if (shape === 'ship') { ctx.save(); ctx.translate(c, c); ctx.scale(s, s); ctx.moveTo(-22, 5); ctx.lineTo(-3, 7); ctx.lineTo(-3, 4); ctx.lineTo(-15, 4); ctx.quadraticCurveTo(-9, -6, -13, -15); ctx.lineTo(-3, -15); ctx.lineTo(-3, -23); ctx.lineTo(9, -20); ctx.lineTo(3, -16); ctx.lineTo(3, -15); ctx.lineTo(11, -15); ctx.quadraticCurveTo(20, -6, 14, 4); ctx.lineTo(3, 4); ctx.lineTo(3, 7); ctx.lineTo(23, 2); ctx.quadraticCurveTo(21, 19, 10, 21); ctx.lineTo(-11, 21); ctx.quadraticCurveTo(-21, 18, -22, 5); ctx.restore(); }
  else if (shape === 'cloud') { [[-10, 4, 10], [0, -4, 13], [11, 3, 10], [0, 8, 11]].forEach(([dx, dy, r]) => { ctx.moveTo(c + dx * s + r * s, c + dy * s); ctx.arc(c + dx * s, c + dy * s, r * s, 0, Math.PI * 2); }); }
  else if (shape === 'crown') { ctx.save(); ctx.translate(c, c); ctx.scale(s, s); ctx.moveTo(-20, 14); ctx.lineTo(-20, -12); ctx.lineTo(-10, 0); ctx.lineTo(0, -18); ctx.lineTo(10, 0); ctx.lineTo(20, -12); ctx.lineTo(20, 14); ctx.restore(); }
  else if (shape === 'drop') { ctx.save(); ctx.translate(c, c + 4); ctx.scale(s, s); ctx.moveTo(0, -24); ctx.quadraticCurveTo(18, -2, 16, 6); ctx.arc(0, 6, 16, 0, Math.PI); ctx.quadraticCurveTo(-18, -2, 0, -24); ctx.restore(); }
  else if (shape === 'sun') { for (let i = 0; i < 24; i += 1) { const r = (i % 2 ? 17 : 23) * s; const a = i * Math.PI / 12; ctx.lineTo(c + r * Math.cos(a), c + r * Math.sin(a)); } }
  else if (shape === 'moon') { ctx.arc(c, c, 21 * s, Math.PI * 0.35, Math.PI * 1.65); ctx.arc(c + 10 * s, c - 2 * s, 15 * s, Math.PI * 1.5, Math.PI * 0.5, true); }
  ctx.closePath();
}
const maskCache = new Map();
function mask(shape, s) {
  const k = shape + s;
  if (maskCache.has(k)) return maskCache.get(k);
  const c = mk(N, N); const x = c.getContext('2d'); x.fillStyle = '#000'; shapePath(x, shape, s); x.fill('nonzero');
  const d = x.getImageData(0, 0, N, N).data; const m = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i += 1) m[i] = d[i * 4 + 3] > 120 ? 1 : 0;
  maskCache.set(k, m);
  return m;
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}
const CANDIES = {
  cherry: [' ...g ', '  .g. ', ' rrr  ', 'rWrrr ', 'rrrrr ', ' rrr  '],
  choc: [' kkk ', 'kKkkk', 'kkkkk', 'kkkkk', ' kkk '],
  gum: ['  G  ', ' GwG ', 'GwGGG', 'GGGGG', 'GGGGG'],
};
const CANDY_COLORS = { g: '#2f9e44', '.': '#2f9e44', r: '#e03131', W: '#ffc9c9', k: '#5c3b1e', K: '#8d6240', G: '#40c057', w: '#d3f9d8' };
function drawCandy(x, k, cx, cy) {
  CANDIES[k].forEach((row, y) => [...row].forEach((ch, xx) => { if (CANDY_COLORS[ch]) { x.fillStyle = CANDY_COLORS[ch]; x.fillRect(cx - 2 + xx, cy - 3 + y, 1, 1); } }));
}
/** A cookie: { shape (null: a dough ball), frost, sprinkles, candies, bites }. */
function drawCookie(cv, ck) {
  const x = cv.getContext('2d'); x.clearRect(0, 0, N, N);
  const bites = ck.bites || [];
  const raw = ck.shape ? mask(ck.shape, 1) : mask('circle', 0.55);
  const bitten = (xx, yy) => bites.some(([bx, by, r]) => (xx - bx) ** 2 + (yy - by) ** 2 < r * r);
  const inD = (xx, yy) => xx >= 0 && yy >= 0 && xx < N && yy < N && raw[yy * N + xx] && !bitten(xx, yy);
  const fm = ck.frost ? mask(ck.shape, 0.8) : null;
  const inF = (xx, yy) => fm && xx >= 0 && yy >= 0 && xx < N && yy < N && fm[yy * N + xx];
  for (let yy = 0; yy < N; yy += 1) {
    for (let xx = 0; xx < N; xx += 1) {
      if (!inD(xx, yy)) continue;
      const edge = !inD(xx + 1, yy) || !inD(xx - 1, yy) || !inD(xx, yy + 1) || !inD(xx, yy - 1);
      let col = edge ? INK : (!inD(xx + 2, yy + 2) ? '#b8783c' : (!inD(xx - 2, yy - 2) ? '#f2c98a' : '#dca05c'));
      if (!ck.shape && !edge) col = !inD(xx + 2, yy + 2) ? '#d7a86e' : '#f0cf9c';
      if (!edge && inF(xx, yy)) {
        const base = ck.frost === 'rainbow' ? RAINBOW[Math.floor(yy / 7) % 6] : ck.frost;
        col = !inF(xx + 1, yy + 1) ? shade(base, 0.8) : (!inF(xx - 1, yy - 1) ? shade(base, 1.1) : base);
      }
      x.fillStyle = col; x.fillRect(xx, yy, 1, 1);
    }
  }
  for (const p of ck.sprinkles || []) {
    if (!inD(p.x, p.y)) continue;
    x.fillStyle = p.c;
    if (p.k === 'snow' || p.k === 'star') { x.fillRect(p.x, p.y - 1, 1, 3); x.fillRect(p.x - 1, p.y, 3, 1); }
    else if (p.k === 'leaf') { x.fillRect(p.x, p.y, 2, 1); x.fillRect(p.x + 1, p.y - 1, 1, 1); }
    else if (p.k === 'bubble') { x.fillRect(p.x, p.y, 2, 2); x.fillStyle = '#fff'; x.fillRect(p.x, p.y, 1, 1); }
    else if (p.k === 'flower') { x.fillRect(p.x - 1, p.y, 3, 1); x.fillRect(p.x, p.y - 1, 1, 3); x.fillStyle = '#fff3a0'; x.fillRect(p.x, p.y, 1, 1); }
    else x.fillRect(p.x, p.y, p.h ? 2 : 1, p.h ? 1 : 2);
  }
  for (const c of ck.candies || []) if (inD(c.x, c.y)) drawCandy(x, c.k, c.x, c.y);
}

/** The icon on the bakery's door sign in the village (a frosted heart cookie), as a canvas. */
export function cookieIcon() {
  const c = mk(N, N);
  drawCookie(c, { shape: 'heart', frost: '#ff9ec4', sprinkles: [{ x: 18, y: 18, c: '#fff' }, { x: 27, y: 20, c: '#ffe066', h: 1 }, { x: 22, y: 26, c: '#74c0fc' }], candies: [{ k: 'cherry', x: 24, y: 18 }] });
  return c;
}

// ---------------- the overlay ----------------
let openOne = null;

/**
 * Opens the little games. opts: {
 *   kid, theme: the kid's map, start: 'bakery' | 'puzzle' | 'hub', buddy: the buddy's svg markup,
 *   sound: whether to play sounds, newStars: stars that came in since the jar was last seen (they fly in),
 *   stars(): the stars in the jar now, spend(): takes one out for a visit (false when empty),
 *   free(): whether visits cost nothing today (a family vacation day: the doors take no star),
 *   stickers(): kid.little.stickers, puzzles(): puzzles finished so far,
 *   onRound({ kind, animal, gold }): a round was won (save the sticker; a puzzle counts too),
 *   onResult({ kind, ok, left, pieces }): how a round went (a matched wish, a clean puzzle, or left
 *     in the middle); the buddy's free cookie isn't counted,
 *   visitors: the maps of her siblings (now and then an animal visits from one of them),
 *   onClose(),
 * }
 * Returns a function that closes it.
 */
export function openLittle(opts) {
  if (openOne) openOne();
  soundOn = opts.sound !== false;
  const A = art();
  // a map whose animals aren't in the photo train yet uses the meadow's
  const theme = littleMap(opts.theme).animals.every((a) => critterById(a)) ? opts.theme : 'bg-meadow';
  const LM = littleMap(theme);
  const ready = (t) => Boolean(LITTLE_MAPS[t]) && LITTLE_MAPS[t].animals.every((a) => critterById(a));
  const visitors = [...new Set(opts.visitors || [])].filter((t) => t !== theme && ready(t));
  // her map's own pictures for the props (littleart.js): the boxes stay as they are; each screen's
  // (and what shows later on one: the say bubble, the oven) are painted the first time they show
  const root = document.createElement('div');
  root.className = 'little';
  root.dataset.game = 'Little games'; // for this device's record of restarts (diary.js)
  const dressed = new Set();
  const dress = (part) => {
    if (dressed.has(part)) return;
    dressed.add(part);
    for (const [k, u] of Object.entries(littleProps(theme, part))) root.style.setProperty(`--lt-${k}`, `url("${u}")`);
  };
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Little games');
  root.innerHTML = '<div class="lt-stage"><canvas class="lt-scene" width="240" height="150"></canvas><div class="lt-screen"></div><div class="lt-jar" aria-label="Star jar"><div class="lt-glass"></div></div></div>';
  document.body.appendChild(root);
  const stage = root.querySelector('.lt-stage');
  const screen = root.querySelector('.lt-screen');
  const sceneCv = root.querySelector('.lt-scene');
  sceneCv.getContext('2d', { willReadFrequently: true }); // kept in memory, like mk()'s
  const jar = root.querySelector('.lt-jar');
  const $ = (s) => screen.querySelector(s);

  let timers = [];
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };
  let intervals = [];
  const every = (fn, ms) => { const t = setInterval(fn, ms); intervals.push(t); return t; };
  const clearIntervals = () => { intervals.forEach(clearInterval); intervals = []; };
  let cur = 'hub';
  let visit = null;
  let firstHub = true; // the hub shown as it opens
  let live = null; // a counted round that's still going, { kind, stage, ... } (for "left in the middle")
  let puzzle = null; // the puzzle being done: its plan and animal, and the pieces put in so far

  // the stage fills the screen at 16:10
  const fit = () => {
    const vw = window.innerWidth; const vh = window.innerHeight;
    const w = Math.min(vw, vh * 1.6);
    stage.style.width = `${Math.floor(w)}px`; stage.style.height = `${Math.floor(w / 1.6)}px`;
  };
  fit();
  // (a puzzle's pieces are placed by the pixel, so it is laid out again, the same one with the same
  // pieces in; once it's done it's left alone to finish its little celebration)
  const onResize = () => { fit(); if (cur === 'puzzle' && live) showPuzzle(puzzle); };
  window.addEventListener('resize', onResize);

  // ---- idle hint: a hand points at the next thing to tap ----
  let hintTarget = null; let hintTimer = null; let handEl = null;
  const resetHint = () => {
    clearTimeout(hintTimer); if (handEl) { handEl.remove(); handEl = null; }
    if (!hintTarget) return;
    hintTimer = setTimeout(() => {
      const el = hintTarget && hintTarget();
      if (!el || !el.isConnected) return;
      const r = el.getBoundingClientRect(); const s = stage.getBoundingClientRect();
      handEl = document.createElement('div'); handEl.className = 'lt-hand'; handEl.innerHTML = HAND;
      handEl.style.left = `${r.left - s.left + r.width * 0.55}px`; handEl.style.top = `${r.top - s.top + r.height * 0.45}px`;
      stage.appendChild(handEl);
    }, 4000);
  };
  const hint = (fn) => { hintTarget = fn; resetHint(); };
  stage.addEventListener('pointerdown', resetHint, true);

  // ---- the jar ----
  const renderJar = (n = opts.stars()) => {
    const g = root.querySelector('.lt-glass'); g.innerHTML = '';
    for (let i = 0; i < Math.min(JAR_MAX, n); i += 1) g.appendChild(img(A.star));
  };
  const flyStars = (n) => {
    const have = opts.stars();
    renderJar(Math.max(0, have - n));
    for (let i = 0; i < n; i += 1) {
      later(() => {
        const s = img(A.star); s.className = 'lt-pix lt-fly';
        const r = stage.getBoundingClientRect(); const j = jar.getBoundingClientRect();
        s.style.left = `${r.width * 0.5}px`; s.style.top = `${r.height * 0.9}px`;
        stage.appendChild(s); SFX.star();
        requestAnimationFrame(() => requestAnimationFrame(() => { s.style.left = `${j.left - r.left + j.width * 0.35}px`; s.style.top = `${j.top - r.top + j.height * 0.5}px`; s.style.transform = 'scale(.6)'; }));
        later(() => { s.remove(); renderJar(Math.max(0, have - n + i + 1)); }, 750);
      }, 500 + i * 500);
    }
  };

  // ---- bits shared by the screens ----
  const backBtn = (hold = true) => {
    const b = document.createElement('button'); b.className = 'lt-btn lt-home'; b.innerHTML = HOUSE;
    b.setAttribute('aria-label', hold ? 'Hold to go back' : 'Go back');
    const leave = () => {
      SFX.pop();
      if (live) { opts.onResult?.({ ...live, ok: false, left: true }); live = null; }
      if (cur === 'hub') close(); else showHub();
    };
    if (!hold) { b.onclick = leave; return b; }
    let t = null;
    b.addEventListener('pointerdown', () => { b.classList.add('holding'); clearTimeout(t); t = setTimeout(leave, 900); }); // (two fingers: one hold)
    const stop = () => { b.classList.remove('holding'); clearTimeout(t); };
    b.addEventListener('pointerup', stop); b.addEventListener('pointerleave', stop); b.addEventListener('pointercancel', stop);
    b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') leave(); });
    return b;
  };
  const visitBar = () => {
    const v = document.createElement('div'); v.className = `lt-visit${cur === 'bakery' ? ' aside' : ''}`;
    for (let i = 0; i < VISIT_ROUNDS; i += 1) { const s = img(A.star); if (i >= visit.done) s.classList.add('left'); v.appendChild(s); }
    return v;
  };
  const popUp = (src, left, top) => { const h = img(src); h.className = 'lt-pix lt-float'; h.style.left = `${left}cqw`; h.style.top = `${top}cqw`; screen.appendChild(h); later(() => h.remove(), 1500); };
  const confetti = (n) => {
    for (let i = 0; i < n; i += 1) {
      const c = document.createElement('div'); c.className = 'lt-confetti'; c.style.background = pick(RAINBOW);
      c.style.left = `${rnd(100)}cqw`; c.style.top = `${-2 + rnd(10)}cqw`; c.style.animationDelay = `${Math.random() * 0.4}s`;
      screen.appendChild(c); later(() => c.remove(), 2200);
    }
  };
  const stickerEl = (id) => {
    const st = opts.stickers()[id];
    const w = document.createElement('div'); w.className = `lt-sticker${st ? ' got' : ''}${st?.gold ? ' gold' : ''}`;
    dressSticker(w, id, false);
    w.appendChild(img(animalPic(id).url));
    if (st) { const h = document.createElement('div'); h.className = 'lt-hearts'; for (let i = 0; i < 3; i += 1) h.appendChild(img(i < (st.hearts || 0) ? A.heart : A.heartEmpty)); w.appendChild(h); }
    return w;
  };
  // a painted sticker (littleart.js): a dashed place on the page, a white sticker or a gold one
  function dressSticker(w, id, big) {
    const st = opts.stickers()[id];
    w.style.setProperty('--lt-st', `url("${stickerUrl(st ? (st.gold ? 'gold' : 'got') : 'spot', mapOf(id), big)}")`);
    if (st?.gold) w.style.setProperty('--lt-halo', `url("${haloUrl(big)}")`);
  }
  const showSticker = (id) => {
    const s = stickerEl(id); s.classList.add('lt-new'); dressSticker(s, id, true); screen.appendChild(s); SFX.chime();
    later(() => s.remove(), 1700);
  };
  const win = (kind, id, gold) => opts.onRound?.({ kind, animal: id, gold });
  const roundDone = () => {
    visit.done += 1;
    $('.lt-visit')?.replaceWith(visitBar());
    later(() => {
      if (visit.done >= VISIT_ROUNDS) { confetti(30); SFX.chime(); later(showHub, 1600); } else (visit.kind === 'bakery' ? showBakery : showPuzzle)();
    }, 900);
  };
  const startVisit = (kind) => {
    if (!opts.spend()) { emptyHint(); return; }
    renderJar(); SFX.pop();
    visit = { kind, done: 0 };
    if (kind === 'bakery') showBakery(); else showPuzzle();
  };
  const emptyHint = () => {
    SFX.soft();
    const bud = $('.lt-buddy'); if (bud) { bud.classList.remove('jump'); void bud.offsetWidth; bud.classList.add('jump'); }
    $('.lt-say')?.remove(); dress('say');
    const say = document.createElement('div'); say.className = 'lt-say'; say.setAttribute('aria-label', 'Do a chore to get a star');
    for (const [src, rows] of [[A.teddy, TEDDY], [A.shirt, SHIRT], [A.then, THEN], [A.star, STAR]]) {
      const i = img(src); i.style.width = `${rows[0].length / 2}cqw`; i.style.height = `${rows.length / 2}cqw`; say.appendChild(i); // half a cqw a pixel
    }
    screen.appendChild(say); later(() => say.remove(), 3000);
  };
  const reset = () => { clearTimers(); clearIntervals(); hint(null); screen.innerHTML = ''; };

  // ---- the hub ----
  function showHub() {
    reset(); visit = null; cur = 'hub'; jar.hidden = false; renderJar(); dress('hub');
    paintOutdoor(sceneCv, theme);
    const bud = document.createElement('div'); bud.className = 'lt-buddy'; bud.innerHTML = opts.buddy || ''; screen.appendChild(bud);
    bud.onclick = () => { bud.classList.remove('jump'); void bud.offsetWidth; bud.classList.add('jump'); VOICES.squeak(); popUp(A.heart, 47, 30); };
    const free = Boolean(opts.free?.());
    const stars = opts.stars();
    const door = (left, icon, label, kind) => {
      const d = document.createElement('button'); d.className = `lt-btn lt-door${stars || free ? '' : ' empty'}${free ? ' free' : ''}`; d.style.left = left; d.dataset.kind = kind; d.setAttribute('aria-label', label);
      d.appendChild(icon);
      // a vacation day's doors are free: no star on the door
      if (!free) { const c = img(A.star); c.className = 'lt-pix lt-cost'; d.appendChild(c); }
      d.onclick = () => startVisit(kind);
      screen.appendChild(d);
    };
    door('8cqw', cookieIcon(), 'Little bakery', 'bakery');
    door('70cqw', puzzleIcon(), 'Animal puzzles', 'puzzle');
    const pd = $('.lt-door[data-kind="puzzle"]');
    if ((opts.puzzleStage?.() || '1') !== '1') { const r = document.createElement('div'); r.className = 'lt-ribbon'; pd.appendChild(r); }
    // (not on the hub that's only passed through on the way into a game)
    const passing = firstHub && !(opts.newStars > 0) && (opts.start === 'bakery' || opts.start === 'puzzle');
    firstHub = false;
    if (!passing && opts.takeLevelUp?.()) {
      later(() => {
        confetti(40); SFX.chime(); pd.classList.add('levelup');
        bud.classList.remove('jump'); void bud.offsetWidth; bud.classList.add('jump');
        for (let i = 0; i < 6; i += 1) later(() => popUp(A.sparkle, 68 + rnd(22), 50 + rnd(14)), i * 140);
      }, 500);
    }
    const bk = document.createElement('button'); bk.className = 'lt-btn lt-bookbtn'; bk.setAttribute('aria-label', 'Sticker book'); bk.innerHTML = BOOK;
    bk.onclick = () => { SFX.pop(); showBook(); }; screen.appendChild(bk);
    screen.appendChild(backBtn(false));
    hint(() => (opts.stars() || free ? $('.lt-door') : bud));
  }
  function puzzleIcon() {
    const p = animalPic(LM.animals[0]);
    const n = Math.max(4, Math.ceil((p.w + 2) / 10), Math.ceil((p.h + 3) / 7)); const W = 10 * n; const H = 7 * n;   // a big animal gets a picture of more pixels, so the whole of it shows at one pixel a pixel
    const pi = mk(W, H); const tmp = mk(W, H); const small = mk(40, 28);
    paintIcon(small, theme);
    const ai = new Image();
    ai.onload = () => {
      const tx = tmp.getContext('2d'); tx.imageSmoothingEnabled = false; const s = Math.max(1, Math.floor(22 / Math.max(ai.width, ai.height)));
      tx.drawImage(small, 0, 0, W, H);
      tx.drawImage(ai, Math.round((W - ai.width * s) / 2), H - 2 - ai.height * s, ai.width * s, ai.height * s);
      const px = pi.getContext('2d'); const w = W / 2; const h = Math.floor(H / 2); const line = Math.round(n / 4);
      [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([i, j]) => px.drawImage(tmp, i * w, j * h, w, j ? H - h : h, i * w + (i ? line : -line) * (j ? 1 : 0), j * h, w, j ? H - h : h));
      px.fillStyle = INK; px.fillRect(w - line, 0, line, H); px.fillRect(0, h - line, W, line);
    };
    ai.src = p.url;
    return pi;
  }

  // ---- the bakery ----
  function showBakery() {
    reset(); cur = 'bakery'; jar.hidden = true; dress('bakery');
    paintKitchen(sceneCv, theme);
    screen.appendChild(backBtn()); screen.appendChild(visitBar());
    const counter = document.createElement('div'); counter.className = 'lt-counter'; screen.appendChild(counter);
    // the last round of a visit: a free cookie for her own buddy, no wish and not counted
    const free = Boolean(visit) && visit.done === VISIT_ROUNDS - 1;
    const pickd = free ? { id: null, theme } : nextFor();
    const { id } = pickd;
    const RM = littleMap(pickd.theme); // the map the customer comes from (a visitor brings its own)
    const enter = free ? 'hop' : RM.enter;
    const gold = !free && Math.random() < GOLD_CHANCE;
    const cust = document.createElement('div'); cust.className = `lt-customer enter-${enter}${gold ? ' shiny' : ''}${free ? ' lt-buddycust' : ''}`;
    let cimg;
    if (free) { cust.innerHTML = opts.buddy || ''; cimg = cust; } else {
      const pic = animalPic(id);
      const tall = Math.min(Math.max(26, Math.min(40, pic.h / 1.3)), (CUST_WIDE * 1.6 * pic.h) / pic.w);   // a long, low one is no wider than the room beside the plate (the stage is 16:10)
      cust.style.height = `${tall}%`;
      if (tall < 26) cust.style.bottom = '31%';   // low ones stand on the counter's edge, so it does not hide a face near the ground (the dolphin's)
      cimg = img(pic.url); cust.appendChild(cimg);
      // a gold one glows: a stepped halo the size of its box and 3 cqw (7.2 pixels) round it
      if (gold) { const h = tall * 1.5; cust.style.setProperty('--lt-glow', `url("${glowUrl(Math.round(h * pic.w / pic.h + 14.4), Math.round(h + 14.4))}")`); }
    }
    screen.appendChild(cust);
    const voice = () => (free ? VOICES.squeak() : call(id));
    live = free ? null : { kind: 'bakery' };
    later(() => { cust.classList.remove(`enter-${enter}`); if (['swim', 'float', 'beam'].includes(enter)) cust.classList.add('floaty'); voice(); }, 1600);
    if (enter === 'swim') {
      dress('bub');
      const bubbles = () => { for (let i = 0; i < 3; i += 1) { const b = document.createElement('div'); b.className = 'lt-bub'; b.style.left = `${4 + rnd(90)}cqw`; b.style.top = `${40 + rnd(20)}cqw`; screen.appendChild(b); later(() => b.remove(), 2100); } };
      bubbles(); every(bubbles, 1400);
    }
    if (enter === 'drop') { dress('vine'); const vine = document.createElement('div'); vine.className = 'lt-vine'; screen.appendChild(vine); }
    if (enter === 'slide' || enter === 'beam') SFX.whoosh();
    const shapes = [...SHAPES, RM.cutter]; const frosts = [...BASE_FROST, RM.frost];
    const wish = free ? null : { shape: pick(shapes), frost: pick(frosts) };
    const bub = document.createElement('div'); bub.className = 'lt-bubble';
    if (free) { const h = img(A.heart); h.className = 'lt-pix lt-wishheart'; bub.appendChild(h); } else {
      const bc = mk(N, N);
      drawCookie(bc, { ...wish, sprinkles: [{ x: 20, y: 20, c: '#fff' }, { x: 27, y: 24, c: '#fff', h: 1 }, { x: 23, y: 29, c: '#fff' }] });
      bub.appendChild(bc);
    }
    bub.style.opacity = 0; screen.appendChild(bub); later(() => { bub.style.opacity = 1; SFX.pop(); }, 1700);
    // the wished cutter or frosting: a sparkle on the wish and a happy hop, right away
    const yes = () => {
      SFX.star();
      const r = bub.getBoundingClientRect(); const st = stage.getBoundingClientRect(); const cq = st.width / 100;
      for (let i = 0; i < 3; i += 1) later(() => popUp(A.sparkle, (r.left - st.left) / cq + rnd(Math.max(1, Math.round(r.width / cq) - 4)), (r.top - st.top) / cq + rnd(6)), i * 120);
      cust.animate([{ translate: '0 0' }, { translate: '0 -3cqw' }, { translate: '0 0' }], 380);
    };
    const plate = document.createElement('div'); plate.className = 'lt-plate'; screen.appendChild(plate);
    const ck = { shape: null, frost: null, sprinkles: [], candies: [], bites: [] };
    const cw = document.createElement('div'); cw.className = 'lt-cookie'; const cv = mk(N, N); cw.appendChild(cv); screen.appendChild(cw);
    const oven = document.createElement('div'); oven.className = 'lt-oven'; screen.appendChild(oven);
    const tray = document.createElement('div'); tray.className = 'lt-tray'; screen.appendChild(tray);
    const redraw = () => drawCookie(cv, ck);
    redraw();
    let step = 'shape';
    const btn = (drawFn, onTap, label, key) => { const b = document.createElement('button'); b.className = 'lt-btn'; b.setAttribute('aria-label', label); if (key) b.dataset.k = key; const c = mk(N, N); drawFn(c); b.appendChild(c); b.onclick = () => onTap(b); tray.appendChild(b); return b; };
    // the hand points at the wished one (any one for the buddy's free cookie)
    const wished = (k) => (wish ? [...tray.querySelectorAll('.lt-btn')].find((b) => b.dataset.k === k) : tray.querySelector('.lt-btn'));
    const stepShapes = () => {
      step = 'shape'; tray.innerHTML = '';
      shapes.forEach((s) => btn((c) => drawCookie(c, { shape: s }), () => { ck.shape = s; SFX.pop(); if (wish && s === wish.shape) yes(); redraw(); stepFrost(); }, `${s} cutter`, s));
      hint(() => wished(wish?.shape));
    };
    const stepFrost = () => {
      step = 'frost'; tray.innerHTML = '';
      frosts.forEach((f) => btn((c) => {
        const x = c.getContext('2d'); const mm = mask('circle', 0.75);
        for (let yy = 0; yy < N; yy += 1) for (let xx = 0; xx < N; xx += 1) if (mm[yy * N + xx]) { const e = !mm[(yy + 1) * N + xx + 1] || !mm[(yy - 1) * N + xx - 1]; x.fillStyle = e ? INK : (f === 'rainbow' ? RAINBOW[Math.floor(yy / 6) % 6] : f); x.fillRect(xx, yy, 1, 1); }
      }, () => { ck.frost = f; SFX.squish(); if (wish && f === wish.frost) yes(); redraw(); stepDecorate(); }, 'frosting', f));
      hint(() => wished(wish?.frost));
    };
    const stepDecorate = () => {
      step = 'decorate'; tray.innerHTML = '';
      Object.keys(CANDIES).forEach((k) => btn((c) => { const x = c.getContext('2d'); x.save(); x.scale(6, 6); drawCandy(x, k, 3.5, 4.5); x.restore(); }, (b) => {
        const dm = mask(ck.shape, 0.7); let px; let py; let tries = 0;
        do { px = 8 + rnd(32); py = 8 + rnd(32); tries += 1; } while (!dm[py * N + px] && tries < 60);
        ck.candies.push({ k, x: px, y: py }); SFX.plink(); redraw();
        cw.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.05)' }, { transform: 'scale(1)' }], 200);
        b.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-2cqw)' }, { transform: 'translateY(0)' }], 250);
      }, k));
      const sep = document.createElement('div'); sep.className = 'lt-sep'; tray.appendChild(sep);
      const bell = btn((c) => {
        const x = c.getContext('2d'); x.fillStyle = INK; x.fillRect(8, 36, 32, 5); x.fillRect(22, 6, 4, 5);
        x.beginPath(); x.moveTo(10, 36); x.quadraticCurveTo(10, 10, 24, 10); x.quadraticCurveTo(38, 10, 38, 36); x.fill();
        x.fillStyle = '#ffd43b'; x.beginPath(); x.moveTo(13, 34); x.quadraticCurveTo(13, 13, 24, 13); x.quadraticCurveTo(35, 13, 35, 34); x.fill();
        x.fillStyle = '#fff3bf'; x.fillRect(17, 18, 3, 12);
      }, () => bake(), 'Ring the bell');
      bell.classList.add('lt-bell');
      hint(() => (ck.sprinkles.length + ck.candies.length > 12 ? bell : cw));
    };
    // tap or drag on the cookie: the map's sprinkles, with some rainbow ones mixed in
    let painting = false; let last = 0;
    const sprinkleAt = (e) => {
      const r = cv.getBoundingClientRect();
      const px = Math.floor((e.clientX - r.left) / r.width * N); const py = Math.floor((e.clientY - r.top) / r.height * N);
      for (let i = 0; i < 6; i += 1) { const rb = Math.random() < 0.35; ck.sprinkles.push({ x: px + rnd(11) - 5, y: py + rnd(11) - 5, c: rb ? pick(RAINBOW) : pick(RM.sprinkle), h: rnd(2), k: rb ? 'dots' : RM.bits }); }
      if (ck.sprinkles.length > 600) ck.sprinkles.splice(0, ck.sprinkles.length - 600);
      const now = performance.now(); if (now - last > 90) { SFX.shake(); last = now; }
      if (ck.sprinkles.length > 30) $('.lt-bell')?.classList.add('ready');
      if (enter === 'swim') { const b = document.createElement('div'); b.className = 'lt-bub'; const s = stage.getBoundingClientRect(); b.style.left = `${e.clientX - s.left}px`; b.style.top = `${e.clientY - s.top}px`; screen.appendChild(b); later(() => b.remove(), 2100); }
      redraw();
    };
    cw.addEventListener('pointerdown', (e) => {
      if (step === 'shape' || step === 'frost') {
        cw.animate([{ transform: 'rotate(-4deg)' }, { transform: 'rotate(4deg)' }, { transform: 'none' }], 250);
        tray.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-1.5cqw)' }, { transform: 'none' }], 300);
        return;
      }
      if (step !== 'decorate') return;
      painting = true; try { cw.setPointerCapture(e.pointerId); } catch { /* fine */ } sprinkleAt(e);
    });
    cw.addEventListener('pointermove', (e) => { if (painting) sprinkleAt(e); });
    cw.addEventListener('pointerup', () => { painting = false; });
    cw.addEventListener('pointercancel', () => { painting = false; });
    const bake = () => {
      step = 'bake'; hint(null); tray.innerHTML = ''; cw.classList.add('baking'); dress('oven'); later(() => oven.classList.add('on'), 400);
      later(() => { SFX.ding(); oven.classList.remove('on'); cw.classList.remove('baking'); }, 2300);
      later(() => {
        // the cookie goes to the animal's mouth, then three crunchy bites
        const cr = cust.getBoundingClientRect(); const wr = cw.getBoundingClientRect();
        cw.classList.add('to-mouth');
        cw.style.transform = `translate(${cr.right - wr.left - wr.width * 0.25}px, ${cr.top + Math.min(cr.height * 0.25 + wr.height * 0.2, cr.height * 0.6) - wr.top - wr.height * 0.5}px) scale(.55)`;
        bub.remove();
        const match = Boolean(wish) && ck.shape === wish.shape && ck.frost === wish.frost;
        if (wish) { live = null; opts.onResult?.({ kind: 'bakery', ok: match }); }
        [0, 1, 2].forEach((n) => later(() => {
          ck.bites.push([4 + n * 9 + rnd(3), 18 + rnd(12), 9 + n * 2]); if (n === 2) ck.bites.push([30, 24, 30]);
          redraw(); SFX.crunch();
          const s = stage.getBoundingClientRect();
          for (let i = 0; i < 5; i += 1) { const c = document.createElement('div'); c.className = 'lt-crumb'; c.style.left = `${cr.right - s.left + rnd(30)}px`; c.style.top = `${cr.top - s.top + cr.height * 0.4}px`; c.style.setProperty('--dx', `${rnd(10) - 5}cqw`); screen.appendChild(c); later(() => c.remove(), 800); }
        }, 1000 + n * 550));
        later(() => {
          cw.remove(); cust.classList.remove('floaty'); cust.classList.add('hop'); voice();
          if (!free && pickd.theme === 'bg-rainbow') { const g = ck.frost === 'rainbow' ? ['#ff8ad8', '#74c0fc'] : [ck.frost, ck.frost]; cimg.style.filter = `drop-shadow(0 0 1.4cqw ${g[0]}) drop-shadow(0 0 1.4cqw ${g[1]})`; }
          for (let i = 0; i < (match ? 8 : 4); i += 1) later(() => popUp(match && i % 2 ? A.sparkle : A.heart, 8 + rnd(18), 16 + rnd(10)), i * 150);
          if (match) confetti(18);
          if (!free) { win('bakery', id, gold); later(() => showSticker(id), 1000); }
          later(() => { if (cur === 'bakery') roundDone(); }, 2600);
        }, 2800);
      }, 2800);
    };
    stepShapes();
  }
  const nextFor = () => roundAnimal({ little: { stickers: opts.stickers() } }, theme, visitors);

  // ---- the puzzles ----
  // Each round's plan comes from the rules (littlerules.js nextPuzzle): its stage and pieces
  // (square or jigsaw, the picture or just an outline underneath), a familiar round (one step
  // easier), a shadow match, and whether the buddy's hand shows how first.
  const S = 4; // a jigsaw piece is drawn at 4 canvas pixels a picture pixel, so its edge is smooth
  const KNOB = 0.28; // a knob's room around a piece, as a part of its shorter side

  /** The outline of a jigsaw piece (w x h, at 0,0) with each side's knob: 1 out, -1 in, 0 flat. */
  function piecePath(x, w, h, m, [top, right, bottom, left]) {
    const side = (x0, y0, x1, y1, sign) => {
      const L = Math.hypot(x1 - x0, y1 - y0); const ux = (x1 - x0) / L; const uy = (y1 - y0) / L;
      const nx = uy; const ny = -ux; const k = sign * m * 0.9;
      const P = (t, d) => [x0 + ux * L * t + nx * d, y0 + uy * L * t + ny * d];
      if (!sign) { x.lineTo(x1, y1); return; }
      x.lineTo(...P(0.38, 0));
      x.bezierCurveTo(...P(0.42, k * 0.45), ...P(0.3, k), ...P(0.5, k));
      x.bezierCurveTo(...P(0.7, k), ...P(0.58, k * 0.45), ...P(0.62, 0));
      x.lineTo(x1, y1);
    };
    x.beginPath(); x.moveTo(0, 0);
    side(0, 0, w, 0, top); side(w, 0, w, h, right); side(w, h, 0, h, bottom); side(0, h, 0, 0, left);
    x.closePath();
  }

  /** A puzzle's knobs: for each piece [top, right, bottom, left], neighbours always fitting. */
  function knobs(cols, rows) {
    const rnd2 = () => (Math.random() < 0.5 ? 1 : -1);
    const across = []; const down = []; // across[j][i]: between (i, j) and (i + 1, j); down[j][i]: between (i, j) and (i, j + 1)
    for (let j = 0; j < rows; j += 1) { across.push([]); down.push([]); for (let i = 0; i < cols; i += 1) { across[j].push(rnd2()); down[j].push(rnd2()); } }
    return (i, j) => [
      j > 0 ? -down[j - 1][i] : 0,
      i < cols - 1 ? across[j][i] : 0,
      j < rows - 1 ? down[j][i] : 0,
      i > 0 ? -across[j][i - 1] : 0,
    ];
  }

  // where loose pieces wait: a grid right of the board, kept clear of the screen's edges
  // (an Android edge swipe goes back), each piece shrunk to fit its cell
  const trayCells = (n, fw, fh, sw, sh) => {
    const tc = n > 6 ? 3 : 2; const tr = Math.ceil(n / tc);
    const x0 = sw * 0.6; const w = sw * 0.34; const y0 = sh * 0.16; const h = sh * 0.76;
    const cw = w / tc; const ch = h / tr;
    const pk = Math.min(1, (cw * 0.92) / fw, (ch * 0.92) / fh);
    const spots = [];
    for (let n2 = 0; n2 < n; n2 += 1) { const c = n2 % tc; const r = Math.floor(n2 / tc); spots.push([x0 + c * cw + (cw - fw * pk) / 2, y0 + r * ch + (ch - fh * pk) / 2]); }
    return { pk, spots: spots.sort(() => Math.random() - 0.5) };
  };

  // the buddy's hand shows how: it sits on `el`, then the two glide to (x, y) and `done` runs
  const demoMove = (el, x, y, fw, fh, done) => {
    const hand = document.createElement('div'); hand.className = 'lt-hand lt-demohand'; hand.innerHTML = HAND;
    const at = (hx, hy) => { hand.style.left = `${hx}px`; hand.style.top = `${hy}px`; };
    later(() => { at(el.offsetLeft + fw * 0.4, el.offsetTop + fh * 0.4); screen.appendChild(hand); SFX.pop(); }, 700);
    later(() => {
      el.classList.add('flying'); el.style.setProperty('--s', 1); el.style.left = `${x}px`; el.style.top = `${y}px`;
      at(x + fw * 0.5, y + fh * 0.5);
    }, 1500);
    later(() => { hand.remove(); done(); }, 2050);
  };

  /** again: the puzzle that was on the screen, to lay out anew (the tablet was turned). */
  function showPuzzle(again = null) {
    reset(); cur = 'puzzle'; jar.hidden = true; dress('puzzle');
    const back = backBtn();
    paintOutdoor(sceneCv, theme); screen.appendChild(back); screen.appendChild(visitBar());
    const plan = again?.plan || opts.nextPuzzle?.(visit ? visit.done : 0) || { stage: '1', ...stageLayout('1', opts.puzzles?.() || 0) };
    // (placed: the pieces in their spots; wrong: a piece put on another piece's spot; helped: placed after its spot glowed)
    const now = again || { plan, ...nextFor(), gold: Math.random() < GOLD_CHANCE, placed: new Set(), wrong: 0, helped: 0 };
    puzzle = now;
    if (plan.shadow) { showShadows(now); return; }
    const { id, theme: from, gold } = now; // a visitor's picture is of its own map
    live = { kind: 'puzzle', stage: plan.stage, ...(plan.familiar ? { familiar: true } : {}) };
    const PW = 120; const PH = 80;
    const pic = mk(PW, PH); const bare = mk(PW, PH);
    for (const c of [pic, bare]) paintPuzzleScene(c, from);
    const a = new Image();
    a.onload = () => {
      if (!back.isConnected) return; // left, or laid out again, before the picture was ready
      const x = pic.getContext('2d'); x.imageSmoothingEnabled = false;
      // the animal fills most of the picture
      const s = Math.max(1, Math.floor(Math.min(PH * 0.78 / a.height, PW * 0.8 / a.width)));
      const ax = Math.round(PW / 2 - a.width * s / 2); const ay = Math.round(PH * 0.9 - a.height * s);
      x.drawImage(a, ax, ay, a.width * s, a.height * s);
      // the outline levels: the scene with the animal as a grey shape, nothing more
      const sil = mk(PW, PH); const sx = sil.getContext('2d'); sx.imageSmoothingEnabled = false;
      sx.drawImage(bare, 0, 0);
      const shape = mk(PW, PH); const shx = shape.getContext('2d'); shx.imageSmoothingEnabled = false;
      shx.drawImage(a, ax, ay, a.width * s, a.height * s); shx.globalCompositeOperation = 'source-in'; shx.fillStyle = '#8a8078'; shx.fillRect(0, 0, PW, PH);
      sx.drawImage(shape, 0, 0);
      if (gold) [x, bare.getContext('2d')].forEach((g) => { g.strokeStyle = '#ffd43b'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, PW - 3, PH - 3); });
      build({ ax, ay, aw: a.width * s }, sil);
    };
    a.src = animalPic(id).url;

    function build(apos, sil) {
      const sw = screen.clientWidth; const sh = screen.clientHeight; const bd = 0.6 * sw / 100;
      const bw = sw * 0.5; const bh = bw * PH / PW; const bx = sw * 0.07; const by = (sh - bh) / 2 + sh * 0.04;
      const { cols, rows, jigsaw } = plan; const pw = PW / cols; const ph = PH / rows; const k = bw / PW;
      const m = jigsaw ? Math.min(pw, ph) * KNOB : 0; // room for the knobs, in picture pixels
      const fw = (pw + 2 * m) * k; const fh = (ph + 2 * m) * k; // a piece's whole size on the board
      const board = document.createElement('div'); board.className = 'lt-board';
      Object.assign(board.style, { left: `${bx}px`, top: `${by}px`, width: `${bw + 2 * bd}px`, height: `${bh + 2 * bd}px` });
      const ghost = mk(PW, PH); ghost.classList.add('ghost');
      paintGhost(ghost, plan.ghost === 'outline' ? sil : pic, cols, rows);
      board.appendChild(ghost);
      // on the outline levels the faint picture waits underneath, to come back if she gets stuck
      let full = null;
      if (plan.ghost === 'outline') { full = mk(PW, PH); full.classList.add('ghost', 'lt-fullghost'); paintGhost(full, pic, cols, rows); board.appendChild(full); }
      const slotsEl = document.createElement('div'); slotsEl.className = 'lt-slots';
      slotsEl.style.gridTemplate = `repeat(${rows}, 1fr) / repeat(${cols}, 1fr)`; slotsEl.style.inset = `${bd}px`;
      board.appendChild(slotsEl); screen.appendChild(board);
      const pieces = []; let done = 0; let demoing = false;
      // more help when it's hard: after 2 wrong drops a picked piece's spot glows sooner, after 4 the picture comes back
      const oops = (n = 1) => { now.wrong += n; if (now.wrong >= 4 && full) full.classList.add('on'); };
      oops(0);
      const { pk, spots } = trayCells(cols * rows, fw, fh, sw, sh);
      let picked = null; let helpTimer = null;
      const unpick = () => { if (picked) picked.classList.remove('picked'); picked = null; clearTimeout(helpTimer); slotsEl.querySelectorAll('.pulse').forEach((d) => d.classList.remove('pulse')); };
      const home = (c) => { c.classList.add('flying'); c.style.setProperty('--s', pk); c.style.left = `${c.dataset.hx}px`; c.style.top = `${c.dataset.hy}px`; setTimeout(() => c.classList.remove('flying'), 460); };
      const placePicked = (i) => {
        if (!picked) return;
        const c = picked; unpick();
        const cell = slotsEl.children[i].getBoundingClientRect(); const sr = screen.getBoundingClientRect();
        c.style.setProperty('--s', 1); c.classList.add('flying'); c.style.left = `${cell.left - sr.left - m * k}px`; c.style.top = `${cell.top - sr.top - m * k}px`;
        if (Number(c.dataset.idx) === i) { setTimeout(c.snap, 460); return; }
        oops();
        // the wrong spot: a little wiggle, then it hops back to the tray to try again
        setTimeout(() => { c.animate([{ rotate: '0deg' }, { rotate: '-8deg' }, { rotate: '8deg' }, { rotate: '0deg' }], 350); SFX.soft(); }, 460);
        setTimeout(() => home(c), 900);
      };
      for (let i = 0; i < cols * rows; i += 1) { const d = document.createElement('div'); d.addEventListener('pointerdown', () => placePicked(i)); slotsEl.appendChild(d); }
      const edges = jigsaw ? knobs(cols, rows) : null;
      const slots = []; for (let j = 0; j < rows; j += 1) for (let i = 0; i < cols; i += 1) slots.push([i, j]);
      slots.forEach(([i, j], n) => {
        let c;
        if (jigsaw) {
          // a jigsaw piece: the picture cut along its knobs, with a light rim and a dark edge
          c = mk(Math.round((pw + 2 * m) * S), Math.round((ph + 2 * m) * S));
          const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
          x.scale(S, S); x.translate(m, m);
          x.save(); piecePath(x, pw, ph, m, edges(i, j)); x.clip();
          x.drawImage(pic, -i * pw, -j * ph, PW, PH);
          x.restore();
          piecePath(x, pw, ph, m, edges(i, j));
          x.lineJoin = 'round'; x.strokeStyle = 'rgba(255, 248, 231, 0.9)'; x.lineWidth = 0.9; x.stroke();
          x.strokeStyle = INK; x.lineWidth = 0.45; x.stroke();
          c.classList.add('lt-piece', 'jig');
        } else {
          c = mk(Math.round(pw), Math.round(ph)); c.getContext('2d').drawImage(pic, i * pw, j * ph, pw, ph, 0, 0, pw, ph);
          c.classList.add('lt-piece');
        }
        c.style.width = `${fw}px`; c.style.height = `${fh}px`;
        const tx = bx + bd + (i * pw - m) * k; const ty = by + bd + (j * ph - m) * k;
        c.style.setProperty('--s', pk);
        const [x0, y0] = spots[n];
        Object.assign(c.dataset, { idx: j * cols + i, hx: x0, hy: y0, tx, ty });
        c.style.left = `${x0}px`; c.style.top = `${y0}px`;
        screen.appendChild(c); pieces.push(c);
        let ox = 0; let oy = 0; let drag = false; let sx = 0; let sy = 0;
        const put = () => { c.classList.remove('flying'); c.classList.add('done'); c.style.left = `${tx}px`; c.style.top = `${ty}px`; done += 1; };
        c.snap = () => {
          if (!c.isConnected) return; // it was still flying to its spot when the screen changed
          put(); SFX.snap(); now.placed.add(n);
          if (c.dataset.helped) now.helped += 1;
          if (done === pieces.length) finish();
        };
        if (now.placed.has(n)) { c.style.setProperty('--s', 1); put(); } // it was in already, before the tablet was turned
        c.addEventListener('pointerdown', (e) => {
          if (demoing || c.classList.contains('done') || c.classList.contains('flying')) return;
          drag = true; sx = e.clientX; sy = e.clientY; try { c.setPointerCapture(e.pointerId); } catch { /* fine */ } c.classList.add('dragging');
          const sc = parseFloat(c.style.getPropertyValue('--s')) || 1; c.style.setProperty('--s', 1);
          ox = (e.clientX - c.offsetLeft) / sc; oy = (e.clientY - c.offsetTop) / sc;
          c.style.left = `${e.clientX - ox}px`; c.style.top = `${e.clientY - oy}px`; SFX.pop();
        });
        c.addEventListener('pointermove', (e) => { if (!drag) return; c.style.left = `${e.clientX - ox}px`; c.style.top = `${e.clientY - oy}px`; });
        const up = (e) => {
          if (!drag) return;
          drag = false; c.classList.remove('dragging');
          if (Math.hypot(e.clientX - sx, e.clientY - sy) < 10) {
            // a tap picks the piece up; then she taps the spot where it goes
            const was = picked === c; unpick();
            c.style.left = `${c.dataset.hx}px`; c.style.top = `${c.dataset.hy}px`; c.style.setProperty('--s', pk);
            if (!was) { picked = c; c.classList.add('picked'); helpTimer = setTimeout(() => { slotsEl.children[Number(c.dataset.idx)].classList.add('pulse'); c.dataset.helped = '1'; }, now.wrong >= 2 ? 4000 : 8000); }
            return;
          }
          unpick();
          // a drag lands if it's dropped anywhere near its own spot
          if (Math.hypot(c.offsetLeft - tx, c.offsetTop - ty) < Math.max(pw, ph) * k * 0.6) c.snap();
          else {
            // let go over another piece's spot: that's a wrong drop (anywhere else is just putting it down)
            const sr = screen.getBoundingClientRect(); const cx = c.offsetLeft + fw / 2 + sr.left; const cy = c.offsetTop + fh / 2 + sr.top;
            const over = [...slotsEl.children].findIndex((d) => { const r = d.getBoundingClientRect(); return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom; });
            if (over >= 0 && over !== Number(c.dataset.idx)) oops();
            home(c);
          }
        };
        c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
      });
      hint(() => pieces.find((p) => !p.classList.contains('done')));
      // the first jigsaws: the buddy's hand puts one piece in to show how
      if (plan.demo && !now.placed.size) {
        demoing = true; const c = pieces[0];
        demoMove(c, Number(c.dataset.tx), Number(c.dataset.ty), fw * pk, fh * pk, () => { demoing = false; c.snap(); });
      }
      function finish() {
        hint(null); clearTimeout(helpTimer);
        opts.onResult?.({ ...live, ok: cleanPuzzle({ pieces: pieces.length, wrong: now.wrong, helped: now.helped }), pieces: pieces.length });
        live = null;
        later(() => {
          call(id); confetti(26);
          win('puzzle', id, gold);
          pieces.forEach((pc) => pc.remove());
          board.replaceChildren(bare);
          const al = document.createElement('div'); al.className = 'lt-alive';
          Object.assign(al.style, { left: `${bx + bd + apos.ax * k}px`, top: `${by + bd + apos.ay * k}px`, width: `${apos.aw * k}px` });
          al.appendChild(img(animalPic(id).url)); screen.appendChild(al);
          // it hops about in its picture
          let t = 0;
          every(() => { t += 1; al.style.translate = `${Math.sin(t / 2) * 2}cqw ${t % 2 ? -1 : 0}cqw`; }, 260);
          later(() => showSticker(id), 1000);
          later(() => { if (cur === 'puzzle') roundDone(); }, 3000);
        }, 250);
      }
    }
  }

  // ---- the shadow match: four of the map's animals go into their dark shadows in the scene ----
  function showShadows(now) {
    const { plan, id, theme: from, gold } = now; // the round's own animal (its sticker) is one of the four
    const others = littleMap(from).animals.filter((x) => x !== id).sort(() => Math.random() - 0.5).slice(0, 3);
    now.four ||= [id, ...others].sort(() => Math.random() - 0.5);
    const { four } = now;
    live = { kind: 'puzzle', stage: plan.stage, shadow: true };
    const sw = screen.clientWidth; const sh = screen.clientHeight; const bd = 0.6 * sw / 100;
    const PW = 120; const PH = 80;
    const bw = sw * 0.5; const bh = bw * PH / PW; const bx = sw * 0.07; const by = (sh - bh) / 2 + sh * 0.04;
    const board = document.createElement('div'); board.className = 'lt-board';
    Object.assign(board.style, { left: `${bx}px`, top: `${by}px`, width: `${bw + 2 * bd}px`, height: `${bh + 2 * bd}px` });
    const scene = mk(PW, PH); paintPuzzleScene(scene, from); board.appendChild(scene); screen.appendChild(board);
    // every animal and its shadow are the same size, so the shape is what matches
    const boxW = bw * 0.42; const boxH = bh * 0.42;
    const holes = four.map((a, n) => {
      const hx = bx + bd + (n % 2) * bw / 2 + (bw / 2 - boxW) / 2; const hy = by + bd + Math.floor(n / 2) * bh / 2 + (bh / 2 - boxH) / 2;
      const d = document.createElement('div'); d.className = `lt-shadow${DARK_SCENES.includes(from) ? ' light' : ''}`; d.dataset.idx = n;
      Object.assign(d.style, { left: `${hx}px`, top: `${hy}px`, width: `${boxW}px`, height: `${boxH}px` });
      const im = img(animalPic(a).url); im.className = 'lt-pix'; d.appendChild(im); screen.appendChild(d);
      return { d, x: hx, y: hy };
    });
    const { pk, spots } = trayCells(4, boxW, boxH, sw, sh);
    let done = 0; let picked = null; let demoing = false;
    const animals = [];
    const home = (c) => { c.classList.add('flying'); c.style.setProperty('--s', pk); c.style.left = `${c.dataset.hx}px`; c.style.top = `${c.dataset.hy}px`; setTimeout(() => c.classList.remove('flying'), 460); };
    const unpick = () => { if (picked) picked.classList.remove('picked'); picked = null; };
    const placePicked = (n) => {
      if (!picked) return;
      const c = picked; unpick();
      c.style.setProperty('--s', 1); c.classList.add('flying'); c.style.left = `${holes[n].x}px`; c.style.top = `${holes[n].y}px`;
      if (Number(c.dataset.idx) === n) { setTimeout(c.snap, 460); return; }
      now.wrong += 1;
      setTimeout(() => { c.animate([{ rotate: '0deg' }, { rotate: '-8deg' }, { rotate: '8deg' }, { rotate: '0deg' }], 350); SFX.soft(); }, 460);
      setTimeout(() => home(c), 900);
    };
    holes.forEach((h, n) => h.d.addEventListener('pointerdown', () => placePicked(n)));
    four.forEach((a, n) => {
      const c = document.createElement('div'); c.className = 'lt-piece lt-critter';
      const im = img(animalPic(a).url); im.className = 'lt-pix'; c.appendChild(im);
      Object.assign(c.style, { width: `${boxW}px`, height: `${boxH}px` });
      const [x0, y0] = spots[n];
      Object.assign(c.dataset, { idx: n, hx: x0, hy: y0 });
      c.style.setProperty('--s', pk); c.style.left = `${x0}px`; c.style.top = `${y0}px`;
      screen.appendChild(c); animals.push(c);
      const put = () => { c.classList.remove('flying'); c.classList.add('done'); c.style.left = `${holes[n].x}px`; c.style.top = `${holes[n].y}px`; holes[n].d.classList.add('filled'); done += 1; };
      c.snap = () => {
        if (!c.isConnected) return; // it was still flying to its shadow when the screen changed
        put(); SFX.snap(); call(a); now.placed.add(n);
        if (done === 4) finish();
      };
      if (now.placed.has(n)) { c.style.setProperty('--s', 1); put(); } // it was in already, before the tablet was turned
      let ox = 0; let oy = 0; let drag = false; let sx = 0; let sy = 0;
      c.addEventListener('pointerdown', (e) => {
        if (demoing || c.classList.contains('done') || c.classList.contains('flying')) return;
        drag = true; sx = e.clientX; sy = e.clientY; try { c.setPointerCapture(e.pointerId); } catch { /* fine */ } c.classList.add('dragging');
        const sc = parseFloat(c.style.getPropertyValue('--s')) || 1; c.style.setProperty('--s', 1);
        ox = (e.clientX - c.offsetLeft) / sc; oy = (e.clientY - c.offsetTop) / sc;
        c.style.left = `${e.clientX - ox}px`; c.style.top = `${e.clientY - oy}px`; SFX.pop();
      });
      c.addEventListener('pointermove', (e) => { if (!drag) return; c.style.left = `${e.clientX - ox}px`; c.style.top = `${e.clientY - oy}px`; });
      const up = (e) => {
        if (!drag) return;
        drag = false; c.classList.remove('dragging');
        if (Math.hypot(e.clientX - sx, e.clientY - sy) < 10) {
          const was = picked === c; unpick();
          c.style.left = `${c.dataset.hx}px`; c.style.top = `${c.dataset.hy}px`; c.style.setProperty('--s', pk);
          if (!was) { picked = c; c.classList.add('picked'); }
          return;
        }
        unpick();
        const cx = c.offsetLeft + boxW / 2; const cy = c.offsetTop + boxH / 2;
        const near = holes.findIndex((h) => Math.abs(cx - (h.x + boxW / 2)) < boxW * 0.5 && Math.abs(cy - (h.y + boxH / 2)) < boxH * 0.5);
        if (near === n) c.snap();
        else { if (near >= 0 && !holes[near].d.classList.contains('filled')) now.wrong += 1; home(c); }
      };
      c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    });
    hint(() => animals.find((p) => !p.classList.contains('done')));
    if (plan.demo && !now.placed.size) {
      demoing = true; const c = animals[0]; const h = holes[Number(c.dataset.idx)];
      demoMove(c, h.x, h.y, boxW * pk, boxH * pk, () => { demoing = false; c.snap(); });
    }
    function finish() {
      hint(null);
      opts.onResult?.({ ...live, ok: now.wrong <= 1, pieces: 4 });
      live = null;
      later(() => {
        confetti(26);
        win('puzzle', id, gold);
        animals.forEach((c, n) => later(() => c.animate([{ translate: '0 0' }, { translate: '0 -3cqw' }, { translate: '0 0' }], 400), n * 150));
        later(() => showSticker(id), 1000);
        later(() => { if (cur === 'puzzle') roundDone(); }, 3000);
      }, 250);
    }
  }

  // ---- the sticker book: her map's six first, then a page for each map a visitor came from ----
  const bookPages = () => {
    const met = new Set(Object.keys(opts.stickers()).map(mapOf));
    return [theme, ...Object.keys(LITTLE_MAPS).filter((t) => t !== theme && met.has(t) && ready(t))];
  };
  function showBook(page = 0) {
    reset(); cur = 'book'; jar.hidden = true; dress('book');
    const pages = bookPages(); const at = Math.max(0, Math.min(pages.length - 1, page)); const pt = pages[at];
    paintOutdoor(sceneCv, pt);
    const b = document.createElement('div'); b.className = 'lt-book'; b.dataset.map = pt;
    // a visitor's page has its map's sky along the top, so each page looks like where they live
    // (in an album of littleart.js's, her own page has her map there too)
    if (pt !== theme) { const sky = mk(160, 20); paintBookStrip(sky, pt); sky.className = 'lt-booksky'; b.appendChild(sky); }
    littleMap(pt).animals.forEach((a) => {
      const s = stickerEl(a);
      s.onclick = () => { if (!opts.stickers()[a]) { SFX.soft(); return; } call(a); s.classList.remove('wiggle'); void s.offsetWidth; s.classList.add('wiggle'); };
      b.appendChild(s);
    });
    screen.appendChild(b);
    const turn = (dir, n) => { const t = document.createElement('button'); t.className = `lt-btn lt-turn ${dir}`; t.setAttribute('aria-label', dir === 'next' ? 'Next page' : 'Page before'); t.innerHTML = ARROW; t.onclick = () => { SFX.pop(); showBook(n); }; screen.appendChild(t); };
    if (at > 0) turn('prev', at - 1);
    if (at < pages.length - 1) turn('next', at + 1);
    const back = backBtn(false); back.onclick = () => { SFX.pop(); showHub(); }; screen.appendChild(back);
  }

  function close() {
    if (!root.isConnected) return;
    reset(); clearTimeout(hintTimer);
    window.removeEventListener('resize', onResize);
    root.remove();
    openOne = null;
    opts.onClose?.();
  }
  openOne = close;

  showHub();
  if (opts.newStars > 0) flyStars(Math.min(JAR_MAX, opts.newStars));
  else if (opts.start === 'bakery' || opts.start === 'puzzle') later(() => startVisit(opts.start), 300);
  root.close = close; // for tests
  return close;
}
