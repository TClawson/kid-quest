// Buccaneer Bay's secret show: what was at the bottom of the lagoon, told without a word.
// (Taylor, 2026-12-25: "We totally need a pirate map". Taylor likes the shows grand and funny.)
//
// The kid's buddy rings the giant bell on the south beach, and something hears it:
//   BELL     the sound runs out over the sea, the sky goes dark, the lanterns blow out one by one
//   STORM    the ship breaks loose; for one flash of lightning there is a huge shape under her
//   ARMS     arms rise all round, taller than the masts; even the ghosts paddle away
//   EYE      they lift the ship out of the sea to an eye as tall as she is, and it is crying
//   TOOTH    it has an anchor stuck in a tooth, and the buddy has an idea
//   KNOT     the oldest trick there is: a rope round the tooth, and the other end round a cannonball
//   BOOM     out it comes, and lands far away among the old anchors (so that is where they come from)
//   SUNRISE  the storm splits open; a grin with a gap in it, a hug that is much too hard, a new hat
//   DANCE    everybody dances, the ghosts too; it puts the ship back at her dock, sinks, and waves
// The music (SHOW_TUNES in songs.js) is written to the times in AT.
//
// Every picture is one map pixel to one pixel (krakenart.js); the skies and waves are the little
// tiles of showsea.js. The arms are painted anew each frame, a few at a time.

import { bayer, clamp, h2, mix, vnoise } from './pixelkit.js';
import { SKY, SEA, LAYERS, tile, lay, shades, wave, waves, sky, disc, sun, glitter, stars, cloud, clouds, line } from './showsea.js';
import { painted } from './oldmanart.js';
import { PR } from './pirateart.js';
import { paintBell } from './bellart.js';
import {
  Layer, arm, curve, through, armPal, ARM, SKIN, INK, HEAD, MOUTH, SHIP, GHOSTLY, flatWord, head, eye, mouth, face, ship, flag, tinted,
  crab, tony, barrel, ghost, anchor, cannon, ball, lantern, cutlass, tear, twice, keep,
} from './krakenart.js';

/** When each shot starts, in seconds. BOOM is the music's one big hit. */
export const AT = { bell: 0, storm: 3, arms: 6.5, eye: 10, tooth: 13.5, knot: 16.5, boom: 20, sunrise: 22, dance: 25.5, end: 28 };
// and the moments inside them that something is heard or seen to
const LAND = 21.4; const SNAP = 3.5; const BOLTS = [3.95, 5.3]; const TEAR = [12.55, 13.05]; const IDEA = 15.7;
const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const ease = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };
const span = (t, a, b) => ease((t - a) / (b - a));
const lerp = (a, b, k) => a + (b - a) * k;
const tallView = (V) => V.h > V.aw * 1.05;
const MID = 5; // the rows of waves behind whatever floats

// ---------- weather ----------

/** The storm's clouds, a tile laid side by side: heavy bellies, lighter where the lightning is (`lit`). */
const stormTile = (lit) => tile(`storm|${lit}`, () => {
  const W = 256; const H = 74; const C = lit ? ['#54709a', '#7a9cc0', '#a8cce0', '#dcf4f8'] : ['#0a0e22', '#121932', '#1c2846', '#2c3e5e'];
  const lobes = []; for (let i = 0; i < 44; i += 1) lobes.push([h2(i, 1, 6) * W, h2(i, 2, 6) ** 0.7 * (H - 20), 13 + h2(i, 3, 6) * 15]); lobes.sort((a, b) => a[1] - b[1]);
  return painted(W, H, (x, y) => {
    let c = null; for (const [cx, cy, r] of lobes) { let dx = Math.abs(x - cx); dx = Math.min(dx, W - dx) * (x - cx > 0 ? 1 : -1); const e = Math.hypot(dx * 0.82, y - cy) / r; if (e < 1) c = 0.4 + ((cy - y) / r) * 1.1 - dx / r * 0.4 + (e > 0.86 && y > cy ? 0.8 : 0); }
    if (c === null) return y < 14 ? C[0] : null; return C[clamp(Math.round(1 + c * 1.2 + (bayer(x, y) - 0.5) * 0.9), 0, 3)];
  }, null);
});
function stormClouds(ctx, V, t, lit = false) { const im = stormTile(lit); const y = Math.round(V.top); lay(ctx, im, -Math.round((t * 26) % 256) - 100, y - 4, V.aw + 360, 74); lay(ctx, im, -Math.round((t * 44 + 120) % 256), y - 28, V.aw + 256, 74); }
function rain(ctx, V, t, k = 1) {
  ctx.fillStyle = '#9cc4d8'; const was = ctx.globalAlpha; const n = Math.round(V.aw * V.h * 0.0011 * k);
  for (let i = 0; i < n; i += 1) { const q = (h2(i, 1, 4) + t * (1.9 + h2(i, 3, 4) * 0.8)) % 1; const x = Math.round(((h2(i, 2, 4) * (V.aw + 90) - q * 80) % (V.aw + 90))); const y = Math.round(V.top - 10 + q * (V.h + 20)); ctx.globalAlpha = was * (0.35 + h2(i, 5, 4) * 0.4); ctx.fillRect(x, y, 1, 4); ctx.fillRect(x - 1, y + 4, 1, 4); ctx.fillRect(x - 2, y + 8, 1, 3); }
  ctx.globalAlpha = was;
}
function bolt(ctx, x, y0, y1, seed) {
  let X = x; let Y = y0; const pts = [[X, Y]]; while (Y < y1) { Y += 7 + h2(Y | 0, seed, 1) * 10; X += (h2(Y | 0, seed, 2) - 0.5) * 26; pts.push([X, Y]); }
  const run = (p, w) => { for (let i = 1; i < p.length; i += 1) { line(ctx, ...p[i - 1], ...p[i], '#8ab8e8', 0, w + 2); } for (let i = 1; i < p.length; i += 1) line(ctx, p[i - 1][0] + 1, p[i - 1][1], p[i][0] + 1, p[i][1], '#ffffff', 0, w); };
  run(pts, 2); for (const n of [2, 4]) { const p = pts[n]; if (!p) continue; const s = n === 2 ? 1 : -1; run([p, [p[0] + s * 13, p[1] + 9], [p[0] + s * 19, p[1] + 24], [p[0] + s * 33, p[1] + 33]], 1); }
}
/** How bright the lightning is just now: 0..1, a flash that flickers once. */
const flash = (t, at) => { const u = t - at; return u < 0 || u > 0.55 ? 0 : u < 0.1 ? 1 : u < 0.16 ? 0.25 : u < 0.36 ? 1 : 1 - (u - 0.36) / 0.19; };
/** Splashes and drops. */
const spray = (S, x, y, n, wide = 10, up = 3, c = ['#ffffff', '#cce8f0', '#7ab4cc']) => { for (let k = 0; k < n; k += 1) S.parts.add({ x: x + rand(-wide, wide), y, vx: rand(-1.4, 1.4), vy: rand(-up, -up * 0.3), g: 0.17, max: 26, size: k % 3 ? 1 : 2, c: c[k % c.length] }); };
function burst(ctx, x, y, k, r = 16, col = '#ffd84a') {
  if (k < 0 || k >= 1) return; const R = r * (0.5 + k * 0.9); const p = (q, c) => { ctx.fillStyle = c; ctx.beginPath(); for (let i = 0; i < 20; i += 1) { const a = (i / 20) * TAU + 0.2; const z = i % 2 ? q * 0.5 : q; ctx.lineTo(Math.round(x + Math.cos(a) * z), Math.round(y + Math.sin(a) * z)); } ctx.fill(); };
  const was = ctx.globalAlpha; ctx.globalAlpha = was * (1 - k ** 3); p(R + 3, INK); p(R + 1, col); p(R * 0.6, '#ffffff'); ctx.globalAlpha = was;
}
/** Short rays round a point (an idea, a gleam). */
function rays(ctx, x, y, r0, r1, n, c, turn = 0) { ctx.fillStyle = c; for (let i = 0; i < n; i += 1) { const a = (i / n) * TAU + turn; for (let r = r0; r < r1; r += 1) ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), r < (r0 + r1) / 2 ? 2 : 1, r < (r0 + r1) / 2 ? 2 : 1); } }
const heart = (ctx, x, y, c = '#ff5a7a') => { ctx.fillStyle = INK; const R = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...']; R.forEach((r, j) => [...r].forEach((q, i) => { if (q === '#') ctx.fillRect(Math.round(x) + i - 1, Math.round(y) + j - 1, 3, 3); })); R.forEach((r, j) => [...r].forEach((q, i) => { if (q === '#') { ctx.fillStyle = j < 2 && i < 3 && i > 0 ? '#ffc0cc' : c; ctx.fillRect(Math.round(x) + i, Math.round(y) + j, 1, 1); } })); };

// ---------- who is there ----------

/** The buddy, 26 x 26, its feet at (x, y); wet: dripping. */
function buddy(ctx, S, x, y, { wet = false, lean = 0, close: near = false } = {}) {
  if (!S.buddyPic) return; let im = S.buddyPic;
  if (near) { // twice as big, its pixels as fine as ever
    if (!S.bigPic) { const c = document.createElement('canvas'); c.width = 24; c.height = 24; c.getContext('2d').drawImage(im, 0, 0, 24, 24); S.bigPic = twice(c); const w = document.createElement('canvas'); w.width = 48; w.height = 48; const g = w.getContext('2d'); g.drawImage(S.bigPic, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(70, 140, 230, 0.34)'; g.fillRect(0, 0, 48, 48); S.bigWet = w; }
    ctx.save(); ctx.translate(Math.round(x), Math.round(y) - 23); if (lean) ctx.rotate(lean); ctx.drawImage(wet ? S.bigWet : S.bigPic, -24, -24); ctx.restore(); return;
  }
  if (wet) { if (!S.wetPic) { const c = document.createElement('canvas'); c.width = 26; c.height = 26; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(im, 0, 0, 26, 26); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(70, 140, 230, 0.34)'; g.fillRect(0, 0, 26, 26); S.wetPic = c; } im = S.wetPic; }
  if (!lean) { ctx.drawImage(im, Math.round(x) - 13, Math.round(y) - 25, 26, 26); return; }
  ctx.save(); ctx.translate(Math.round(x), Math.round(y) - 12); ctx.rotate(lean); ctx.drawImage(im, -13, -13, 26, 26); ctx.restore();
}
const at = (ctx, im, x, y, flip = false) => { // a picture standing with its feet's middle at (x, y)
  if (!flip) { ctx.drawImage(im, Math.round(x - im.width / 2), Math.round(y) - im.height + 1); return; }
  ctx.save(); ctx.translate(Math.round(x), Math.round(y) - im.height + 1); ctx.scale(-1, 1); ctx.drawImage(im, -Math.round(im.width / 2), 0); ctx.restore();
};
const PAD = [20, 46]; let deck = null;
/**
 * The ship with everybody on it; (x, y): the left end of her picture, on her water line. o: tilt (her bow down: above 0),
 * t (for the flag), crew(c, X, Y): draws whoever is behind her rail, front(c, X, Y): whoever is in front, (X, Y) her picture's
 * corner there; rolled: her sails are rolled up; squash: squeezed by this much (0..1); im: another picture of her.
 */
function shipAt(ctx, x, y, o) {
  const W = SHIP.w + PAD[0] * 2; const H = SHIP.h + PAD[1] + 16; if (!deck) { deck = document.createElement('canvas'); deck.width = W; deck.height = H; }
  const c = deck.getContext('2d'); c.imageSmoothingEnabled = false; c.clearRect(0, 0, W, H); const [X, Y] = PAD;
  flag(c, X + SHIP.top[0] + 3, Y - 7, o.t, o.wind ?? 1); c.fillStyle = INK; c.fillRect(X + SHIP.top[0] - 1, Y - 10, 4, 20); c.fillStyle = PR.tar[5]; c.fillRect(X + SHIP.top[0], Y - 9, 2, 19);
  o.crew?.(c, X, Y); c.drawImage(o.im || ship(o.rolled), X, Y); o.front?.(c, X, Y);
  const tilt = o.tilt || 0; const sq = o.squash || 0; const top = Math.round(y - SHIP.water - Y);
  if (sq) { // hugged: narrower in the middle, bulging up and down
    const w = Math.round(W * (1 - sq * 0.4)); for (let i = 0; i < w; i += 1) { const u = i / w; const k = Math.sin(u * Math.PI); const g = 1 + sq * 0.2 * k; ctx.drawImage(deck, Math.floor(u * W), 0, 1, H, Math.round(x - X + (W - w) / 2) + i, Math.round(top + (Y + SHIP.h) * (1 - g)), 1, Math.round(H * g)); }
    return;
  }
  if (!tilt) { ctx.drawImage(deck, Math.round(x - X), top); return; }
  for (let sx = 0; sx < W; sx += 3) ctx.drawImage(deck, sx, 0, 3, H, Math.round(x - X) + sx + 0, Math.round(top + (sx - W / 2) * tilt), 3, H);
}
const layerOf = (S, V, n) => { const k = `layer${n}`; if (!S[k]) S[k] = new Layer(Math.ceil(V.aw), Math.ceil(V.bottom)); S[k].clear(); return S[k]; };
const FAR = armPal(SKIN, ['#6e3068', '#a85c88', '#dc94a0', '#f8c8b4', '#fff0dc'], INK, '#22345a', 0.42);
/** Two times as big, for the scenes up close. */
const big = (key, pic) => keep(`big|${key}`, () => twice(pic));
/** The waves of a storm, each row heaving on its own. */
function heavy(ctx, V, hy, t, from, to) { for (let i = from; i <= to; i += 1) waves(ctx, V, hy + Math.round(Math.sin(t * 2.5 - i * 0.9) * (1 + i * 0.9)), 'storm', t * 2.2, i, i); }

// ---------- 1: BELL ----------

const sandTile = (h, night) => tile(`psand|${h}|${night}`, () => painted(160, h, (x, y) => { const c = h2(x, y, 7) > 0.985 ? PR.sand[1] : PR.sand[clamp(Math.round(5 - (y / h) * 2.6 + (vnoise(x, y * 2.4, 16, 4) - 0.5) * 1.6 + (bayer(x, y) - 0.5) * 0.9), 1, 6)]; return night ? mix(c, '#141c46', night) : c; }, null));
/** A beach across the bottom of the view, its edge at y(x), with foam. */
function beach(ctx, V, y, night, t) { const top = Math.floor(V.top + V.h * 0.4); const im = sandTile(Math.ceil(V.bottom - top), night); for (let x = 0; x < V.aw; x += 2) { const Y = Math.round(y(x)); if (Y >= V.bottom) continue; ctx.drawImage(im, x % 160, 0, 2, V.bottom - Y, x, Y, 2, V.bottom - Y); ctx.fillStyle = mix(PR.sand[0], '#141c46', night); ctx.fillRect(x, Y, 2, 3); ctx.fillStyle = mix('#ffffff', '#4a6a9a', night); ctx.fillRect(x, Y - 2, 2, 2); if ((x >> 1) % 4) ctx.fillRect(x, Y - 5 + Math.round(Math.sin(x * 0.2 + t)), 2, 1); } }
const BLOWN = (i) => 1.55 + i * 0.22; // when the lanterns go out, the farthest first
const RINGS = [0.25, 0.95, 1.65];
function bell(ctx, t, V, S, frame) {
  const tall = tallView(V); const hy = Math.round(V.top + V.h * 0.42); const dark = span(t, 1, 2.7); const bx = tall ? 26 : Math.round(V.aw * 0.1); const by = V.bottom - (tall ? 176 : 122);
  const both = (fn) => { fn('gold'); if (dark > 0) { ctx.globalAlpha = dark; fn('storm'); ctx.globalAlpha = 1; } };
  both((p) => sky(ctx, V, hy, p)); if (dark < 1) { ctx.globalAlpha = 1 - dark; sun(ctx, V.aw * 0.5, hy - 4, Math.round(V.h * 0.09), 'gold'); ctx.globalAlpha = 1; }
  // the storm comes over from the right, a wall of cloud
  { const front = V.aw * (1.1 - 1.35 * span(t, 0.9, 2.6)); ctx.save(); ctx.beginPath(); ctx.moveTo(V.aw, V.top); for (let y = V.top; y <= hy; y += 4) ctx.lineTo(Math.round(front + (y - V.top) * 0.9 + Math.sin(y * 0.14 + t * 2) * 8 + Math.sin(y * 0.05) * 14), y); ctx.lineTo(V.aw, hy); ctx.closePath(); ctx.clip(); sky(ctx, V, hy, 'storm'); stormClouds(ctx, V, t * 1.6); ctx.restore(); }
  both((p) => waves(ctx, V, hy, p, t * (1 + dark), 0, 3)); if (dark < 1) glitter(ctx, V, hy, V.aw * 0.5, V.h * 0.09, t, '#fff0b0', 1 - dark);
  // the ship at her dock
  const sx = tall ? V.aw - 130 : V.aw - 190; const sy = Math.round(V.top + V.h * (tall ? 0.56 : 0.64)); const rock = Math.sin(t * 2.2) * (1 + dark * 2);
  // and something enormous that turns over in its sleep, far out
  const hump = span(t, 2.1, 2.9); if (hump > 0) { const cx = tall ? V.aw * 0.3 : V.aw * 0.44; const w = 58; const y0 = hy + 16; for (let i = -w; i <= w; i += 1) { const h = Math.sqrt(1 - (i / w) ** 2) * 13 * hump; ctx.fillStyle = '#1a2c50'; ctx.fillRect(Math.round(cx + i), Math.round(y0 - h), 1, Math.ceil(h) + 3); ctx.fillStyle = '#9cc4d0'; ctx.fillRect(Math.round(cx + i), Math.round(y0 - h), 1, 1); if ((i + frame) % 5 < 3) ctx.fillRect(Math.round(cx + i * 1.08), y0 + 3, 1, 1); } }
  shipAt(ctx, sx, sy + rock, { t, tilt: rock * 0.006, wind: 0.35 + dark * 0.65 }); both((p) => waves(ctx, V, hy, p, t * (1 + dark), 4, LAYERS - 1));
  const edge = (x) => V.bottom - (tall ? 112 : 70) + Math.max(0, x - bx - (tall ? 90 : 120)) ** 1.25 * (tall ? 0.42 : 0.3) + Math.sin(x * 0.05) * 3 + Math.sin(t * 1.5) * 2;
  // the jetty with its lanterns, from the beach out to the ship
  const n = tall ? 4 : 6; const x0 = bx + (tall ? 104 : 150); const y0 = by + (tall ? 72 : 76); const x1 = sx + 16; const y1 = sy + 2; const P = (i) => [lerp(x0, x1, i / (n - 1)), lerp(y0, y1, i / (n - 1))];
  for (let x = Math.min(x0, x1) - 12; x < Math.max(x0, x1) + 10; x += 1) { const y = Math.round(lerp(y0, y1, (x - x0) / (x1 - x0))); const c = (k) => mix(PR.tar[k], '#141c46', dark * 0.5); ctx.fillStyle = INK; ctx.fillRect(Math.round(x), y - 1, 1, 7); ctx.fillStyle = c(6); ctx.fillRect(Math.round(x), y, 1, 1); ctx.fillStyle = c(x % 9 < 1 ? 1 : 4); ctx.fillRect(Math.round(x), y + 1, 1, 3); if (Math.round(x) % 24 < 4) { ctx.fillStyle = c(2); ctx.fillRect(Math.round(x), y + 5, 1, 16); } }
  beach(ctx, V, edge, dark * 0.62, t);
  for (let i = 0; i < n; i += 1) {
    const [x, y] = P(i); const on = t < BLOWN(n - 1 - i); ctx.fillStyle = INK; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 27, 4, 28); ctx.fillStyle = mix(PR.tar[4], '#141c46', dark * 0.5); ctx.fillRect(Math.round(x), Math.round(y) - 26, 2, 27);
    if (on) for (const [r, a] of [[17, 0.14], [10, 0.2]]) { ctx.globalAlpha = a; disc(ctx, x + 1, y - 29, r, '#ffc452'); } ctx.globalAlpha = 1; const im = lantern(on); ctx.drawImage(im, Math.round(x + 1 - im.width / 2), Math.round(y) - 36);
    const off = t - BLOWN(n - 1 - i); if (off >= 0 && off < 0.06) for (let k = 0; k < 7; k += 1) S.parts.add({ x, y: y - 30, vx: rand(-2.6, -0.8), vy: rand(-0.8, 0.1), max: 22, size: 2, c: k % 2 ? '#8a94b0' : '#c4cce0' });
  }
  // the bell, and the buddy hanging on its rope
  const swing = t < 0.2 ? 0 : Math.sin((t - 0.2) * 4.5) * 0.42 * Math.min(1, t * 2); const pull = Math.max(0, Math.sin((t - 0.2) * 4.5 + 2.4)); const bud = [bx + 104, by + 97];
  const end = paintBell(ctx, bx, by, { swing, roll: Math.round(span(t, 1.9, 2.7) * 10) / 10, awake: t > 2, rope: [bud[0] - bx - 41 - pull * -5, -9 + pull * 8] });
  buddy(ctx, S, end[0] + 11, bud[1] - (1 - pull) * 11, { lean: Math.round(pull * 4) * 0.05 }); ctx.fillStyle = PR.red[3]; ctx.fillRect(Math.round(end[0]) - 1, Math.round(end[1]), 4, 4);
  // rings of sound, over the land and out over the sea
  const c0 = [bx + 41, by + 44];
  for (const r0 of RINGS) { const u = (t - r0) / 1.5; if (u <= 0 || u >= 1) continue; const r = 26 + u * V.aw * 0.9; ctx.globalAlpha = (1 - u) ** 0.7; for (let w = 0; w < 3; w += 1) { ctx.fillStyle = ['#ffffff', '#ffe08a', '#fbd04e'][w]; const n2 = Math.round(r * 2.4); for (let q = 0; q < n2; q += 1) { if ((q >> 2) % 3 === w % 3 && w) continue; const a = (q / n2) * TAU; const x = Math.round(c0[0] + Math.cos(a) * (r - w)); const y = Math.round(c0[1] + Math.sin(a) * (r - w) * 0.8); if (x >= 0 && x < V.aw && y > V.top && y < V.bottom) ctx.fillRect(x, y, 2, 2); } } } ctx.globalAlpha = 1;
  if (dark > 0.6 && frame % 2) S.parts.add({ x: rand(V.aw * 0.4, V.aw), y: rand(hy, V.bottom), vx: -5, vy: 0.4, max: 12, size: 1, c: '#a8c8d8' });
}

// ---------- 2: STORM ----------

const DEEP = ['#5ab4b8', '#3a92a4', '#24708e', '#185274', '#103a5c', '#0c2848'];
const SHADOW = '#081226';
function storm(ctx, t, V, S, frame) {
  const u = t - AT.storm; const hy = Math.round(V.top + V.h * 0.36); const by = Math.round(hy + (V.bottom - hy) * (5 / LAYERS) ** 1.35 + 5); const f1 = flash(t, BOLTS[0]); const f2 = flash(t, BOLTS[1]); const lit = Math.max(f1, f2);
  const heave = Math.sin(t * 2.5) * 9; const tilt = Math.sin(t * 2.5 + 1.1) * 0.17; const x = Math.round(V.aw / 2 - SHIP.w / 2 + Math.sin(t * 1.1) * 6 + 20 * span(t, SNAP, 6.5) - 8);
  sky(ctx, V, hy, 'storm'); stormClouds(ctx, V, t * 2, lit > 0.5); if (f1 > 0.4) bolt(ctx, V.aw * 0.82, V.top + 20, hy + 6, 3); if (f2 > 0.4) bolt(ctx, V.aw * 0.13, V.top + 20, hy + 8, 9);
  if (lit > 0.3) { ctx.fillStyle = `rgba(190, 220, 255, ${(lit * 0.24).toFixed(2)})`; ctx.fillRect(0, V.top, V.aw, V.h); }
  heavy(ctx, V, hy, t, 0, 3);
  if (f2 > 0.3) { // for one flash the sea is clear as glass, and there it is, under her keel
    const top = by + heave * 0.6 - 2; const h = Math.ceil(V.bottom - top) + 12; const edge = (q) => Math.round(top + Math.sin(q * 0.05 + t * 5) * 4 + Math.sin(q * 0.13) * 2);
    heavy(ctx, V, hy, t, 4, 4); ctx.save(); ctx.beginPath(); ctx.moveTo(0, V.bottom); for (let q = 0; q <= V.aw + 2; q += 2) { ctx.lineTo(q, edge(q)); ctx.lineTo(q + 2, edge(q)); } ctx.lineTo(V.aw + 4, V.bottom); ctx.clip(); lay(ctx, shades(DEEP, Math.ceil(V.h * 0.6) + 10), 0, top - 7, V.aw, h); ctx.restore();
    const im = head(1, { flat: SHADOW }); const cx = V.aw / 2 + 8; const L = layerOf(S, V, 0); const dark = flatWord(SHADOW); const root = V.bottom + 26;
    for (const [a, len, bend, curl] of [[-2.9, 230, 0.5, 3.6], [-2.55, 190, 0.1, -4], [-0.24, 230, -0.5, -3.6], [-0.6, 190, -0.1, 4], [-2.2, 150, -0.3, -4.4], [-0.94, 150, 0.3, 4.4]]) arm(L, curve({ x: cx + Math.cos(a) * 60, y: root - 24, a, len: len * (V.aw / 427) ** 0.5, bend, curl, sway: 0.2, ph: t * 3 }), 14, 2, { flat: dark });
    L.put(ctx); ctx.drawImage(im, Math.round(cx - im.width / 2), Math.round(by + 26)); const ey = Math.round(by + 26 + (tallView(V) ? HEAD.eye : 66)); { for (let i = -34; i <= 34; i += 1) { const w = Math.sqrt(1 - (i / 34) ** 2) * 9; const Y = ey - 28 + Math.round((i / 34) ** 2 * -5); ctx.fillStyle = Math.abs(i) < 3 ? SHADOW : Math.abs(i) < 14 ? '#4cbc9c' : '#f4f8c4'; ctx.fillRect(Math.round(cx + i), Math.round(Y - w), 1, Math.ceil(w * 2)); } }
    ctx.fillStyle = '#e8fff8'; for (let q = 0; q < V.aw; q += 2) ctx.fillRect(q, edge(q), 2, 2);
  } else heavy(ctx, V, hy, t, 4, 4);
  // everybody holds on, or does not
  const slide = Math.sin(t * 2.5 + 0.2) * 21; const eek = t > 5.2;
  shipAt(ctx, x, by + heave, { t: t * 1.6, tilt, rolled: true, wind: 1.2, crew: (c, X, Y) => {
    for (let k = 0; k < 3; k += 1) at(c, crab(eek || Math.abs(Math.cos(t * 2.5 + 0.2)) > 0.6 ? 'eek' : 'walk0', k), X + 78 + slide + (k - 1) * 16, Y + 103 - (k === 1 ? 2 : 0));
    buddy(c, S, X + 24, Y + 85 + Math.round(Math.sin(t * 9)), { lean: -tilt * 1.2 });
  } });
  if (f2 <= 0.3) heavy(ctx, V, hy, t, 5, LAYERS - 1);
  // the rope to the dock: tight, tighter, gone
  const px = Math.round(-6 - 90 * span(t, SNAP + 0.1, SNAP + 1)); const hx = x + 8; const hyy = by + heave - 42 - tilt * -90; ctx.fillStyle = INK; ctx.fillRect(px, by - 34, 18, V.h); ctx.fillStyle = PR.tar[3]; ctx.fillRect(px, by - 33, 16, V.h); ctx.fillStyle = PR.tar[5]; ctx.fillRect(px, by - 33, 5, V.h);
  if (t < SNAP) { line(ctx, px + 14, by - 22, hx, hyy, INK, 2, 3); line(ctx, px + 14, by - 22, hx, hyy, '#e8c898', 2, 1); } else if (t < SNAP + 0.6) { const k = (t - SNAP) / 0.6; const mx = (px + 14 + hx) / 2; line(ctx, px + 14, by - 22, lerp(mx, px + 4, k), by - 40 - 30 * Math.sin(k * 3), '#e8c898', -14, 2); line(ctx, hx, hyy, lerp(mx, hx - 14, k), hyy + 30 * k - 24 * Math.sin(k * 3), '#e8c898', -16, 2); burst(ctx, mx, by - 32, k * 1.4, 13); }
  if (frame % 2 === 0) spray(S, x + (tilt > 0 ? 146 : 14), by + heave, 5, 9, 4.5);
  rain(ctx, V, t);
}

// ---------- 3: ARMS ----------

function arms(ctx, t, V, S, frame) {
  const u = t - AT.arms; const hy = Math.round(V.top + V.h * 0.4); const near = tallView(V) ? MID : MID + 1; const by = Math.round(tallView(V) ? hy + (V.bottom - hy) * (near / LAYERS) ** 1.35 + 7 : V.top + V.h * 0.76); const W = V.aw; const x = Math.round(W * 0.5 - SHIP.w / 2); const heave = Math.sin(t * 2.4) * 3;
  sky(ctx, V, hy, 'storm'); stormClouds(ctx, V, t * 2, flash(t, 8.7) > 0.5); if (flash(t, 8.7) > 0.4) bolt(ctx, W * 0.7, V.top + 20, hy, 5); waves(ctx, V, hy, 'storm', t * 1.8, 0, 1);
  // the ghosts' galleon: along it comes, full of BOO; then it sees them
  { const see = 8.15; const flee = 8.55; const g = tinted('ghostship', ship(), GHOSTLY, 226, 0.62); const gx = t < see ? -110 + (W * 0.165 + 110) * ease((u + 0.35) / 1.5)   : W * 0.165 - Math.max(0, t - flee) ** 1.7 * 105; const gy = hy + 21 + Math.sin(t * 3) * 1.5; const back = t > flee; const f = Math.floor(t * 9) % 3; const scared = t > see;
    ctx.save(); if (back) { ctx.translate(Math.round(gx) + 98, 0); ctx.scale(-1, 1); } else ctx.translate(Math.round(gx), 0);
    ctx.drawImage(g, 0, Math.round(gy) - 81);
    for (let i = 0; i < 3; i += 1) { const im = ghost(scared ? 'eek' : 'boo', f, back ? 1 + ((Math.floor(t * 10) + i) % 2) : 0); ctx.drawImage(im, 8 + i * 24, Math.round(gy) - 46 - (scared && !back ? 7 + ((i + frame) % 2) * 2 : Math.round(Math.sin(t * 5 + i) * 2)) + (back ? 11 : 0)); } ctx.restore();
    if (back) { for (let k = 0; k < 3; k += 1) S.parts.add({ x: gx + rand(20, 100), y: gy + rand(-3, 3), vx: rand(0.6, 2), vy: rand(-2.2, -0.6), g: 0.16, max: 16, size: 1, c: '#e8fff8' }); ctx.fillStyle = '#c8f0e0'; for (let k = 0; k < 5; k += 1) ctx.fillRect(Math.round(gx + 104 + ((k * 7 + frame * 3) % 14)), Math.round(gy - 50 + k * 10), 14 + (k % 3) * 6, 1); }
    if (scared && !back) for (let i = 0; i < 3; i += 1) { ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(gx + 21 + i * 24), Math.round(gy - 66), 2, 6); ctx.fillRect(Math.round(gx + 21 + i * 24), Math.round(gy - 58), 2, 2); } }
  waves(ctx, V, hy, 'storm', t * 1.8, 2, 3);
  // up they come, one after the other, and hang over the masts
  const s = Math.min(1.25, V.h / 267) * (tallView(V) ? 0.92 : 1); const put = (list, L, pal, base) => list.forEach(([fx, a, len, bend, curl, r, d], i) => { const k = ease((u - d) / 0.95); if (k <= 0) return; const side = curl > 0 ? 1 : -1; const l = len * s; const y0 = base + (1 - k) * l * 0.95; arm(L, curve({ x: W * fx, y: y0, a: a + Math.sin(t * 1.3 + i * 2) * 0.05, len: l, bend, curl: curl + Math.sin(t * 2 + i) * 0.7, sway: 0.3, ph: t * 2.6 + i * 1.7 }), r, 1.7, { pal, side }); if (k < 0.7) spray(S, W * fx, base + 4, 5, 14, 5); });
  const back = layerOf(S, V, 0); put([[0.365, -1.7, 240, 0.3, 4.6, 12, 0.5], [0.72, -1.4, 238, -0.36, -4.6, 12, 0.75], [0.5, -1.66, 216, -0.14, -5.4, 10, 1.15], [0.6, -1.5, 206, 0.2, 5.4, 10, 1.35]], back, FAR, by + 8); back.put(ctx); waves(ctx, V, hy, 'storm', t * 1.8, 4, near - 1);
  // Bony Tony has seen enough
  const leap = clamp((t - 8.75) / 0.55, 0, 1); const shiver = Math.floor(t * 20) % 2;
  shipAt(ctx, x, by + heave, { t: t * 1.4, tilt: Math.sin(t * 2.4 + 1) * 0.05, rolled: true, crew: (c, X, Y) => {
    for (let k = 0; k < 2; k += 1) at(c, crab('eek', k), X + 56 + k * 13 + (k ? -1 : 1) * shiver, Y + 103); buddy(c, S, X + 24, Y + 85 - (t > 7.4 && t < 8 ? Math.abs(Math.sin(t * 10)) * 5 : 0));
  }, front: (c, X, Y) => {
    if (leap >= 1) at(c, barrel(t > 9.45 ? 'hat' : 'tony'), X + 118 + (t > 9.45 ? shiver : 0), Y + 104); else { if (leap < 0.6) { at(c, barrel(), X + 118, Y + 104); } const k = leap; at(c, tony(k > 0 ? 'jump' : t > 7.6 ? 'eek' : 'stand'), X + 86 + 32 * k, Y + 104 - Math.sin(k * Math.PI) * 40 - (k > 0.5 ? (k - 0.5) * 30 : 0) - (k === 0 && t > 7.6 ? shiver : 0)); if (leap >= 0.6) at(c, barrel(), X + 118, Y + 104); }
  } });
  waves(ctx, V, hy, 'storm', t * 1.8, near, near);
  const front = layerOf(S, V, 1); put([[0.09, -1.95, 280, 0.9, 5, 16, 0.15], [0.87, -1.2, 290, -0.95, -5, 16, 0.35], ...(tallView(V) ? [] : [[0.98, -1.5, 200, 0.1, -4.4, 13, 1.2]])], front, ARM, by + 50); front.put(ctx);
  waves(ctx, V, hy, 'storm', t * 1.8, near + 1); rain(ctx, V, t, 0.7);
}

// ---------- 4: EYE ----------

/** Where the head and the ship are in the scenes where it holds her up beside its eye. */
/** The first row of waves in front of its chin. */
const CHIN = (V) => (tallView(V) ? 2 : MID + 1);
const HOLD = (V) => (tallView(V) ? { cx: V.aw * 0.56, top: V.top + V.h * 0.1, x: V.aw * 0.5 - 104, y: V.top + V.h * 0.9 } : { cx: V.aw * 0.665, top: V.top - 3, x: V.aw * 0.665 - 190, y: V.top + V.h * 0.81 });
function holding(S, V, x, y, grip) { // its arms round the ship: what lies behind her, and in front
  const k = grip; const lay2 = [layerOf(S, V, 0), layerOf(S, V, 1)]; const B = V.bottom + 40; const T = SHIP.water;
  const L1 = through([[x - 34, B], [x - 38 + 4 * k, y + 20], [x - 16, y - 20], [x + 26, y - 14], [x + 58, y - 34], [x + 62, y - 62], [x + 46, y - 74], [x + 34, y - 64], [x + 42, y - 56]]);
  const L2 = through([[x + 176, B], [x + 168, y + 16], [x + 140, y - 2], [x + 104, y - 6], [x + 80, y - 26], [x + 84, y - 50], [x + 98, y - 60], [x + 106, y - 50], [x + 98, y - 45]]);
  for (const [p, r, side, cut] of [[L1, 13, -1, 0.66], [L2, 12.4, 1, 0.68]]) { arm(lay2[0], p, r, 1.8, { side }); arm(lay2[1], p, r, 1.8, { side, to: cut }); }
  return lay2;
}
function eyeScene(ctx, t, V, S, frame) {
  const u = t - AT.eye; const hy = Math.round(V.top + V.h * 0.46); const H = HOLD(V); const rise = span(u, 0.1, 1.2); const up = 1 - rise; const bob = Math.sin(t * 1.9) * 2; const wob = Math.sin(t * 1.9 + 0.8) * 2;
  sky(ctx, V, hy, 'storm'); stormClouds(ctx, V, t * 1.4, false); waves(ctx, V, hy, 'storm', t * 1.2, 0, CHIN(V) - 1);
  // the arms behind it
  const far = layerOf(S, V, 2); [[-96, -2, 210, -0.5, -4.6], [100, -1.1, 210, 0.5, 4.6], [58, -1.36, 236, 0.44, 5]].forEach(([dx, a, len, bend, curl], i) => arm(far, curve({ x: H.cx + dx, y: V.bottom - 10 + up * 120, a, len: len * (tallView(V) ? 1.4 : 1), bend, curl: curl + Math.sin(t * 1.6 + i) * 0.6, sway: 0.3, ph: t * 2 + i }), 12, 1.7, { pal: FAR, side: curl > 0 ? 1 : -1 })); far.put(ctx);
  // the head comes up out of the sea, water running off it; its eye is still shut
  const top = H.top + up * V.h * 0.95 + bob; const wake = span(t, 11.25, 11.75); const sad = t > 12.15; const cry = clamp((t - 12.1) / 0.5, 0, 1) * (t > TEAR[0] + 0.12 ? 0.55 : 1); const blink = t > 11.95 && t < 12.05;
  face(ctx, H.cx, top, { eye: { open: blink ? 0.2 : sad ? 0.9 : wake, mood: sad ? 'sad' : 'calm', look: wake > 0.5 ? [-0.75, sad ? 0.55 : 0.4] : [0, 0], wet: sad ? cry : 0 }, mouth: ['glum', { f: sad ? Math.floor(t * 9) % 2 : 0 }] });
  if (u < 2) for (let k = 0; k < 5; k += 1) { const a = rand(-1, 1); S.parts.add({ x: H.cx + a * 106, y: top + 34 + a * a * 60 + rand(0, 40), vy: rand(0.4, 1.6), g: 0.16, max: 26, size: k % 3 ? 1 : 2, c: ['#ffffff', '#bfe4ee', '#7ab4cc'][k % 3] }); }
  if (u > 0.15 && u < 1.1) spray(S, H.cx + rand(-110, 110), V.bottom - 26, 9, 20, 6);
  waves(ctx, V, hy, 'storm', t * 1.2, CHIN(V), MID + 2);
  const x = Math.round(H.x); const y = Math.round(H.y + up * 34 + wob); if (rise > 0.5 && t < 12.6) for (let k = 0; k < 3; k += 1) S.parts.add({ x: x + rand(20, 124), y: y + 8, vy: 0.6, g: 0.18, max: 14, size: k % 2 + 1, c: '#bfe4ee' }); const [bk, fr] = holding(S, V, x, y, rise); const hit = t - TEAR[1]; const wet = hit > 0.05;
  bk.put(ctx); const sword = span(t, 11.55, 11.8) * (1 - span(t, 12.3, 12.6));
  shipAt(ctx, x, y, { t, rolled: true, tilt: Math.sin(t * 2) * 0.012 + (hit > 0 && hit < 0.3 ? 0.04 : 0), crew: (c, X, Y) => {
    for (let k = 0; k < 2; k += 1) at(c, crab('eek', k), X + 58 + k * 15, Y + 103); at(c, barrel(t > 11.2 && t < 11.75 ? 'tony' : 'hat'), X + 26, Y + 92);
  }, front: (c, X, Y) => { const [bx, bY] = [X + 124, Y + 93]; buddy(c, S, bx, bY - (t > 11.55 && t < 12 ? Math.abs(Math.sin((t - 11.55) * 7)) * 5 : 0), { wet }); if (sword > 0.05) { const im = cutlass(); c.save(); c.translate(bx + 12, bY - 11); c.rotate(0.5 - sword * 0.5); c.drawImage(im, -2, -12); c.restore(); } } });
  if (sword > 0.9 && t < 12.1) rays(ctx, x + 145, y - 72 + 0, 3, 7, 4, '#ffffff', t * 2);
  fr.put(ctx);
  // the tear: it swells on the lid, rolls down, and finds the buddy
  const b = [x + 124, y - SHIP.water + 72]; const from = [H.cx - 35, top + HEAD.eye + 34]; const k = (t - TEAR[0]) / (TEAR[1] - TEAR[0]); const grow = t < TEAR[0] ? (t - 12.25) / 0.3 : 1;
  if (grow > 0 && k < 1) { const im = tear(grow < 0.4 ? 1 : grow < 0.8 ? 2 : 3); const q = Math.max(0, k) ** 2; ctx.drawImage(im, Math.round(lerp(from[0], b[0], Math.min(1, q * 1.6)) - im.width / 2), Math.round(lerp(from[1], b[1] + 12, q) - (k <= 0 ? 4 : im.height * 0.5))); }
  if (hit >= 0 && hit < 0.3) { for (let i = 0; i < 26; i += 1) { const a = -Math.PI * (0.05 + Math.random() * 0.9); const v = rand(1.5, 5); S.parts.add({ x: b[0] + rand(-8, 8), y: b[1] + 14, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0.22, max: 24, size: i % 3 ? 2 : 1, c: ['#ffffff', '#b4ecfc', '#7accf4', '#4aa4e0'][i % 4] }); } for (let i = -17; i <= 17; i += 1) { const h = Math.sqrt(1 - (i / 17.5) ** 2) * 30 * (1 - hit * 2.6); if (h <= 0) continue; ctx.fillStyle = i % 5 === 0 ? '#ffffff' : i < -4 ? '#b4ecfc' : '#7accf4'; ctx.fillRect(Math.round(b[0] + i), Math.round(b[1] + 22 - h), 1, Math.ceil(h)); } }
  if (wet && frame % 3 === 0) S.parts.add({ x: b[0] + rand(-10, 10), y: b[1] + rand(4, 18), vy: 0.5, g: 0.14, max: 16, size: 1, c: '#a8e4fa' });
  waves(ctx, V, hy, 'storm', t * 1.2, MID + 3); if (u < 1.6) rain(ctx, V, t, 0.5 * (1 - span(u, 0.8, 1.6)));
}

// ---------- 5, 6 and the first moment of 7: up close, TOOTH, KNOT and BOOM ----------

const CLOSE = 1.45; // how big its head is here
/** Where everything is up close: the head (cx, top), the mouth, the sore tooth, the deck in front (its right end, its boards), who stands where. */
const NEAR = (V) => {
  const tall = tallView(V); const cx = Math.round(tall ? V.aw * 0.6 : V.aw * 0.695); const top = Math.round(tall ? V.top + V.h * 0.02 : V.top - V.h * 0.19); const my = top + HEAD.mouth * CLOSE; const tooth = [cx + MOUTH.sore * CLOSE, my - 12 * CLOSE];
  return { cx, top, my, tooth, deckY: Math.round(tall ? V.bottom - 44 : V.bottom - 30), deckX: Math.round(tall ? V.aw * 0.78 : V.aw * 0.44), ring: [tooth[0] - 27, tooth[1] + 45], bud: tall ? 172 : 152, gun: 66 };
};
/** The deck of the ship, close: boards, a rail, the foot of her mast. */
function nearDeck(ctx, V, N) {
  const im = tile(`deck|${N.deckX}|${V.bottom - N.deckY}`, () => painted(N.deckX + 14, Math.ceil(V.bottom - N.deckY) + 12, (x, y) => {
    const end = N.deckX - Math.max(0, y - 6) * 0.5; if (x > end || y < 1) return null; const T = PR.tar; const d = (bayer(x, y) - 0.5) * 0.8;
    if (y < 7) return T[clamp(Math.round(5.6 - y * 0.25 - ((x * 0.6 + y * 3) % 17 < 1 ? 2.4 : 0) + d), 1, 7)]; if (y < 9) return T[1]; if (y < 12) return PR.gold[y < 10 ? 3 : 1];
    const row = (y - 12) / 7; if ((row % 1) < 0.16 || (Math.floor(x + Math.floor(row) * 23) % 46) < 1) return T[1]; return T[clamp(Math.round(4 - row * 0.5 + (h2(Math.floor((x + Math.floor(row) * 23) / 46), Math.floor(row), 5) - 0.5) + d), 1, 5)];
  }));
  // her mast, going up out of the picture
  const mast = [INK, 7, 6, 6, 5, 5, 5, 4, 4, 4, 3, 3, 3, 2, 2, INK]; mast.forEach((c, i) => { ctx.fillStyle = typeof c === 'number' ? PR.tar[c] : c; ctx.fillRect(8 + i, V.top, 1, N.deckY - V.top + 2); }); for (let y = V.top + 18; y < N.deckY; y += 58) { ctx.fillStyle = PR.iron[1]; ctx.fillRect(8, y, 16, 7); ctx.fillStyle = PR.iron[3]; ctx.fillRect(8, y, 16, 1); }
  ctx.drawImage(im, 0, N.deckY - 1);
}
function close(ctx, t, V, S, frame) {
  const N = NEAR(V); const hy = Math.round(V.top + V.h * 0.55); const boom = t >= AT.boom; const k7 = t - AT.boom; const bob = Math.round(Math.sin(t * 1.9) * 1.6); const top = N.top + bob; const tooth = [N.tooth[0], N.tooth[1] + bob]; const ring = [N.ring[0], N.ring[1] + bob];
  sky(ctx, V, hy, 'storm'); stormClouds(ctx, V, t * 1.2, false); waves(ctx, V, hy, 'storm', t, 0, LAYERS - 1);
  const beat = (t * 2.2) % 1; const throb = boom ? 0 : beat < 0.18 ? 3 : beat < 0.38 ? 2 : beat < 0.55 ? 1 : 0; const ah = t > 13.85;
  const tied = t > 17.45; const tug = tied && t < 18.2 ? 0.6 : 0; const hide = span(t, 19.05, 19.45) * (boom ? 1 - span(k7, 0.02, 0.2) : 1); const peek = t > 19.5 && t < 19.8;
  const e = boom ? { open: 1, mood: 'wow', look: [0, 0] } : t < 15.75 ? { open: t > 14.55 && t < 14.65 ? 0.2 : 0.85, mood: 'sad', look: [-0.6, 0.8], wet: 0.3 } : t < 16.5 ? { open: 0.95, mood: 'sad', look: [-0.8, 0.8], wet: 0.2 } : t < 17.1 ? { open: 1, mood: 'sad', look: [lerp(-0.8, 0.1, span(t, 16.6, 17.1)), 1] } : tug || t < 17.5 ? { open: 0.45, mood: 'pain', look: [0, 1] } : hide > 0.5 && !peek ? { open: 0, mood: 'pain' } : { open: 0.9, mood: 'sad', look: [-1, 0.75] };
  face(ctx, N.cx, top, { size: CLOSE, eye: e, mouth: ah ? ['ah', { throb, gap: boom && k7 > 0.1 }] : ['glum', { f: Math.floor(t * 9) % 2 }] });
  // the anchor in its tooth, and how that feels
  if (ah && (!boom || k7 < 0.1)) {
    const im = anchor({ turn: -2.36 + (throb ? 0.05 : 0), size: 1.4 }); ctx.drawImage(im, Math.round(tooth[0] - 13 - im.width / 2), Math.round(tooth[1] + 26 - im.height / 2));
    if (!boom) { ctx.fillStyle = '#ff5a4a'; const r = 26 + beat * 22; ctx.globalAlpha = (1 - beat) * 0.95; for (const a0 of [-0.55, -1.25, -1.95, -2.6]) for (let q = -0.2; q <= 0.2; q += 0.025) { const x = tooth[0] + Math.cos(a0 + q) * r; const y = tooth[1] - 4 + Math.sin(a0 + q) * r; ctx.fillRect(Math.round(x), Math.round(y), 3, 3); } ctx.globalAlpha = 1; }
  }
  // the tip of an arm: there. THERE.
  const point = span(t, 14, 14.4) * (1 - span(t, 15.9, 16.4)); const L = layerOf(S, V, 0);
  if (point > 0) { const jab = Math.max(0, Math.sin(t * 9)) * 6; const out = (1 - point) * 150; const p = [tooth[0] + 13 + jab, tooth[1] + 13 + jab * 0.4]; arm(L, through([[V.aw + 30 + out, V.bottom + 30], [V.aw - 6 + out, V.bottom - 70], [Math.min(V.aw - 8, p[0] + 84) + out, p[1] - 22], [p[0] + 46 + out, p[1] - 26], [p[0] + 18 + out, p[1] - 8], [p[0] + out, p[1]]]), 17, 2.2, { side: 1 }); }
  // I cannot look
  if (hide > 0) { const y = top + HEAD.eye * CLOSE + (peek ? -40 : 0); const d = (1 - hide) * V.aw * 0.8; const X = N.cx; arm(L, through([[V.aw + 60 + d, V.bottom - 30], [X + 128 + d, y + 66], [X + 86 + d, y + 18], [X + 30 + d, y + 7], [X - 50 + d, y + 11], [X - 104 + d, y + 2], [X - 124 + d, y - 26], [X - 104 + d, y - 42], [X - 90 + d, y - 26]]), 74, 16, { side: 1 }); }
  L.put(ctx);
  nearDeck(ctx, V, N);
  // the buddy, dripping; then it has an idea
  const dy = N.deckY + 3; const wet = t < 16.4; const pivot = [N.bud + (ring[0] - N.bud) * 0.42, V.top - 60]; const swing = t > 16.5 && t < 18.2; const muzzle = [N.gun - 44, dy - 48]; const home = [N.bud, dy]; let hand = null;
  const pal = (x, y, o) => buddy(ctx, S, x, y, { ...o, close: true }); const one = (x, y, p, k) => at(ctx, big(`crab|${p}|${k}`, crab(p, k)), x, y);
  const lx = N.bud; const lyy = dy - 104; // the lantern over its head
  if (t < 16.6) { const on = t > IDEA; ctx.fillStyle = '#4a3444'; ctx.fillRect(lx, V.top, 2, lyy - V.top + 4); if (on) { ctx.globalAlpha = 0.2; disc(ctx, lx, lyy + 16, 46, '#ffc452'); ctx.globalAlpha = 0.3; disc(ctx, lx, lyy + 16, 29, '#ffe08a'); ctx.globalAlpha = 1; const k = ((t - IDEA) % 0.4) / 0.4; rays(ctx, lx, lyy + 16, 24 + k * 14, 36 + k * 18, 10, '#fff0a0', 0.3); } const im = big(`lamp|${on}`, lantern(on)); ctx.drawImage(im, lx - Math.floor(im.width / 2), lyy); }
  const loaded = t > 19.05; const gunX = N.gun + (boom ? Math.round(16 * Math.exp(-k7 * 5)) : 0); const iron = big('ball', ball()); const rest = [N.gun + 62, dy - 12]; const ballAt = t < 18.55 ? rest : null; const lift = clamp((t - 18.55) / 0.5, 0, 1);
  const load = () => { const bx = [lerp(rest[0], muzzle[0] - 4, ease(lift)), rest[1] - Math.sin(Math.min(1, lift * 1.1) * Math.PI * 0.62) * 62]; ctx.drawImage(iron, Math.round(bx[0]) - 15, Math.round(bx[1]) - 15); one(bx[0] - 13, bx[1] + 32, 'up', 0); one(bx[0] + 14, bx[1] + 33, 'up', 1); return bx; };
  let bx = null; if (t < 18.5) one(N.gun - 40, dy + 4, t < IDEA ? 'eek' : 'up', 0);
  at(ctx, big('cannon', cannon()), gunX, dy + 5);
  if (t < 18.5) one(N.gun + 16, dy + 9, t < IDEA ? 'eek' : 'walk0', 1);
  if (ballAt) { ctx.drawImage(iron, ballAt[0] - 15, ballAt[1] - 15); bx = ballAt; } else if (!loaded) bx = load();
  if (swing) { // over to the tooth, a knot, and back with the other end
    const q = t < 17.1 ? ease((t - 16.5) / 0.6) : t < 17.62 ? 1 : 1 - ease((t - 17.62) / 0.56); const a = [home[0], home[1] - 24]; const b = [ring[0] - 20, ring[1] + 2]; const x = lerp(a[0], b[0], q); const y = lerp(a[1], b[1], q) + Math.sin(q * Math.PI) * 10; hand = [x + 6, y - 20];
    line(ctx, pivot[0], pivot[1], hand[0], hand[1], INK, 0, 4); line(ctx, pivot[0] + 1, pivot[1], hand[0] + 1, hand[1], '#e8c898', 0, 2); pal(x, y + 24, { lean: Math.round((t < 17.1 ? -Math.cos(q * Math.PI) : t < 17.62 ? Math.sin(t * 40) * 0.25 : Math.cos(q * Math.PI)) * 5) * 0.07 });
    if (t < 17.1 && frame % 2 === 0) S.parts.add({ x, y, max: 10, size: 2, c: '#ffffff' }); if (t > 17.12 && t < 17.6 && frame % 2 === 0) S.parts.add({ x: ring[0] + rand(-10, 10), y: ring[1] + rand(-10, 10), vx: rand(-1, 1), vy: rand(-1, 0), max: 12, star: true, c: '#fff0a0' });
  } else if (t < 16.5) { const hop = t > IDEA && t < IDEA + 0.6 ? Math.abs(Math.sin((t - IDEA) * 10)) * 14 : 0; pal(home[0], home[1] - hop, { wet }); if (wet && frame % 2 === 0) S.parts.add({ x: home[0] + rand(-20, 20), y: home[1] - rand(6, 38), vy: 0.4, g: 0.14, max: 16, size: 2, c: '#a8e4fa' }); } else if (!boom) { // the other end round the ball; then the fuse
    const tie = t < 18.55; pal(tie ? N.gun + 88 : t > 19.15 ? gunX + 62 : N.gun + 98, dy - (tie ? (Math.floor(t * 16) % 2) * 2 : 0)); if (t > 19.15) { one(N.gun - 44, dy + 4, 'eek', 0); one(N.gun + 100, dy + 6, 'eek', 1); }
    if (t > 19.3) { const f = [gunX + 25, dy - 57]; rays(ctx, f[0], f[1], 1, 7 + (frame % 3) * 4, 8, frame % 2 ? '#fff0a0' : '#ff8a3a', t * 7); for (let k = 0; k < 2; k += 1) S.parts.add({ x: f[0], y: f[1], vx: rand(-2, 2), vy: rand(-2.6, -0.3), g: 0.12, max: 13, size: 1 + k, c: k ? '#ffe066' : '#ffffff' }); if (frame % 2) S.parts.add({ x: f[0], y: f[1] - 3, vx: rand(-0.3, 0.3), vy: -0.9, max: 20, size: 3, c: '#8a94b0' }); }
  }
  // the rope between them
  const string = (x0, y0, x1, y1, sag) => { line(ctx, x0 - 1, y0 - 1, x1 - 1, y1 - 1, INK, sag, 4); line(ctx, x0, y0, x1, y1, '#f0d8a4', sag, 2); };
  const knot = () => { ctx.fillStyle = INK; ctx.fillRect(Math.round(ring[0]) - 7, Math.round(ring[1]) - 7, 14, 13); ctx.fillStyle = '#f0d8a4'; ctx.fillRect(Math.round(ring[0]) - 6, Math.round(ring[1]) - 6, 12, 11); ctx.fillStyle = '#b88a5c'; for (let q = 1; q < 12; q += 3) ctx.fillRect(Math.round(ring[0]) - 6 + q, Math.round(ring[1]) - 6, 1, 11); };
  if (tied && !boom) { const to = hand || (t < 18.55 ? [ballAt[0] + 10, ballAt[1] - 6] : bx || [muzzle[0], muzzle[1] + 6]); string(ring[0], ring[1], to[0], to[1], t < 18.2 ? 12 : loaded ? 16 : 14); knot(); }
  if (boom) { // tight as a string, and POP
    const out = [-6, dy - 60]; pal(gunX + 66, dy - Math.abs(Math.sin(k7 * 9)) * 12); one(N.gun - 44, dy + 4, 'up', 0); one(N.gun + 108, dy + 6, 'up', 1);
    const q = clamp((k7 - 0.1) / 0.5, 0, 1); const ax = lerp(tooth[0] - 10, -50, q); const ay = lerp(tooth[1] + 20, V.top + V.h * 0.12, q) - Math.sin(q * Math.PI) * 34;
    if (k7 < 0.1) { string(ring[0], ring[1], out[0], out[1], 0); knot(); } else if (q < 1) { string(ax, ay, out[0] - 20, lerp(out[1], V.top, q), 0); const im = anchor({ turn: Math.round((-2.36 - k7 * 13) * 5) / 5, size: 1.6, shine: true, tooth: true }); ctx.drawImage(im, Math.round(ax - im.width / 2), Math.round(ay - im.height / 2)); for (let k = 0; k < 4; k += 1) S.parts.add({ x: ax + rand(-14, 14), y: ay + rand(-14, 14), vx: rand(-0.5, 0.5), vy: rand(-0.4, 0.6), max: 18, star: k % 2 === 0, c: k % 2 ? '#ffffff' : '#ffe066' }); }
    burst(ctx, tooth[0], tooth[1] + 8, (k7 - 0.08) / 0.27, 40); burst(ctx, muzzle[0] - 2, muzzle[1], k7 / 0.32, 38, '#ff9a3a');
    if (k7 < 0.3) for (let k = 0; k < 9; k += 1) S.parts.add({ x: muzzle[0], y: muzzle[1], vx: rand(-5, 0.5), vy: rand(-2.4, 1), drag: 0.9, max: 26, size: 4, c: ['#c4cce0', '#8a94b0', '#e8ecf8'][k % 3] });
    if (k7 < 0.06) { ctx.fillStyle = 'rgba(255, 250, 230, 0.85)'; ctx.fillRect(0, V.top, V.aw, V.h); }
  }
}

// ---------- 7: where it comes down ----------

const OLD = [[0.07, 0.62, 1.5, 0.35, 0], [0.2, 0.86, 1.2, -0.7, 1], [0.27, 0.58, 1, 2.6, 2], [0.4, 0.56, 1.3, 0.12, 1], [0.86, 0.6, 1.5, -0.3, 0], [0.74, 0.55, 1, 0.8, 2], [0.95, 0.88, 1.3, 2.3, 1], [0.76, 0.9, 1.1, -2.6, 2]];
function graveyard(ctx, t, V, S, frame) {
  const u = t - 20.72; const hy = Math.round(V.top + V.h * 0.4); const light = span(t, 21.3, 22); sky(ctx, V, hy, 'storm'); if (light > 0) { ctx.globalAlpha = light * 0.55; sky(ctx, V, hy, 'dawn'); ctx.globalAlpha = 1; } stormClouds(ctx, V, t, false); waves(ctx, V, hy, 'storm', t, 0, 2);
  beach(ctx, V, (x) => V.top + V.h * 0.52 + Math.sin(x * 0.03 + 1) * 5 + Math.sin(t * 1.5) * 2, 0.42 - light * 0.12, t);
  const put = (im, x, y, sink) => { const h = Math.round(im.height * (1 - sink)); ctx.globalAlpha = 0.3; ctx.fillStyle = '#1a1440'; ctx.fillRect(Math.round(x - im.width * 0.36), Math.round(y) - 1, Math.round(im.width * 0.8), 3); ctx.globalAlpha = 1; ctx.drawImage(im, 0, 0, im.width, h, Math.round(x - im.width / 2), Math.round(y) - h, im.width, h); ctx.fillStyle = PR.sand[3]; ctx.globalAlpha = 0.6; ctx.fillRect(Math.round(x - im.width * 0.3), Math.round(y) - 1, Math.round(im.width * 0.6), 2); ctx.globalAlpha = 1; };
  const s = [V.aw * 0.55, V.top + V.h * 0.8]; const q = clamp(u / (LAND - 20.72), 0, 1); const down = t >= LAND; const near = OLD.filter(([, y]) => y >= 0.8);
  OLD.filter(([, y]) => y < 0.8).forEach(([x, y, size, turn, rust]) => put(anchor({ size, turn, rust }), V.aw * x, V.top + V.h * (y + 0.06), 0.22));
  if (!down) { const x = lerp(V.aw + 40, s[0], q); const y = lerp(V.top + V.h * 0.3, s[1] - 26, q ** 1.5) - Math.sin(q * Math.PI) * V.h * 0.26; const im = anchor({ turn: Math.round((1.2 - (1 - q) * 9) * 5) / 5, size: 1.5, shine: true, tooth: true }); ctx.globalAlpha = 0.3 * q; ctx.fillStyle = '#1a1440'; ctx.fillRect(Math.round(x) - 14, Math.round(s[1]), 28, 3); ctx.globalAlpha = 1; ctx.drawImage(im, Math.round(x - im.width / 2), Math.round(y - im.height / 2)); for (let k = 0; k < 4; k += 1) S.parts.add({ x: x + rand(-14, 14), y: y + rand(-14, 14), max: 20, star: k % 2 === 0, c: k % 2 ? '#ffffff' : '#ffe066' }); } else {
    const k = t - LAND; const wob = Math.sin(k * 30) * 0.12 * Math.exp(-k * 7); put(anchor({ turn: Math.round((0.28 + wob) * 20) / 20, size: 1.5, shine: true, tooth: true }), s[0], s[1] + 4, 0.16); if (k < 0.12) spray(S, s[0], s[1], 24, 24, 4.4, [PR.sand[3], PR.sand[5], PR.sand[1]]);
    const g = (k - 0.2) / 0.4; if (g > 0 && g < 1) rays(ctx, s[0] + 8, s[1] - 58, 2, 2 + Math.sin(g * Math.PI) * 13, 4, '#ffffff', 0); // new and shiny
    at(ctx, crab(k < 0.3 ? 'eek' : 'up', 1), s[0] - 62, s[1] + 6 - (k < 0.3 ? Math.sin(k * 10) * 12 : 0));
  }
  if (!down) at(ctx, crab('walk0', 1), s[0] - 62, s[1] + 6); near.forEach(([x, y, size, turn, rust]) => put(anchor({ size, turn, rust }), V.aw * x, V.top + V.h * (y + 0.06), 0.2));
}

// ---------- 8: SUNRISE ----------

const HAT = 0.7; // how big its head is when it wears the ship
const openArms = (L, V, t, cx, y, s, n = 4, lift = 0) => { for (let i = 0; i < n; i += 1) { const sd = i % 2 ? 1 : -1; const k = i >> 1; arm(L, curve({ x: cx + sd * (66 + k * 26) * s, y, a: -Math.PI / 2 + sd * (0.5 + k * 0.42 - lift), len: (150 + k * 30) * s, bend: sd * 0.4, curl: sd * (4.4 + Math.sin(t * 5 + i) * 0.8), sway: 0.34, ph: t * 5 + i * 1.6 }), 13 * s, 1.7, { side: sd }); } };
function dawnSky(ctx, V, hy, t) {
  sky(ctx, V, hy, 'dawn'); const r = Math.round(Math.min(V.h * 0.24, V.aw * 0.4)); const sx = V.aw * 0.5;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (let k = 0; k < 16; k += 1) { const a = (k / 16) * TAU + t * 0.12; ctx.fillStyle = 'rgba(255, 214, 130, 0.13)'; ctx.beginPath(); ctx.moveTo(sx, hy); ctx.lineTo(sx + Math.cos(a - 0.09) * 460, hy + Math.sin(a - 0.09) * 460); ctx.lineTo(sx + Math.cos(a + 0.09) * 460, hy + Math.sin(a + 0.09) * 460); ctx.fill(); } ctx.restore();
  sun(ctx, sx, hy - r * 0.3, r, 'dawn'); clouds(ctx, V, hy, 'dawn', t * 4);
}
function sunrise(ctx, t, V, S, frame) {
  const u = t - AT.sunrise; const hy = Math.round(V.top + V.h * 0.5); const tall = tallView(V); dawnSky(ctx, V, hy, t); waves(ctx, V, hy, 'dawn', t, 0, t < 24.05 ? CHIN(V) - 1 : MID + 1); glitter(ctx, V, hy, V.aw / 2, V.h * 0.24, t, '#fff4c0');
  const hop = t >= 24.05;
  if (!hop) {
    const H = HOLD(V); const hug = span(t, 23.05, 23.3) * (1 - span(t, 23.85, 24.05)); const cx = lerp(H.cx, tall ? H.cx : V.aw * 0.6, hug); const top = H.top + Math.sin(t * 5) * 2 - hug * 3; const L0 = layerOf(S, V, 2); openArms(L0, V, t, cx, V.bottom - 6, 1.1, 4, 0.1); L0.put(ctx);
    face(ctx, cx, top, { eye: hug > 0.4 ? { open: 0, mood: 'happy' } : { open: u > 0.75 && u < 0.88 ? 0 : 1, mood: 'happy', look: [-0.5, 0.35] }, mouth: ['grin', { gap: true }] });
    if (u > 0.25 && u < 0.75) { const g = (u - 0.25) / 0.5; const p = [cx + 4 - 40, top + HEAD.mouth + -8]; rays(ctx, p[0], p[1], 2, 2 + Math.sin(g * Math.PI) * 15, 4, '#ffffff', 0); } // ting
    waves(ctx, V, hy, 'dawn', t, CHIN(V), MID + 2);
    const x = Math.round(H.x + (tall ? 0 : hug * 26)); const y = Math.round(H.y - hug * (tall ? 34 : 14) + Math.sin(t * 5) * 2); const [bk, fr] = holding(S, V, x + hug * 4, y, 1); bk.put(ctx);
    shipAt(ctx, x, y, { t, squash: hug * (1 + Math.sin(t * 22) * 0.12), crew: (c, X, Y) => { for (let k = 0; k < 2; k += 1) at(c, crab(hug > 0.3 ? 'eek' : 'up', k), X + 58 + k * 15, Y + 103 - (hug > 0.3 ? 0 : Math.abs(Math.sin(t * 9 + k)) * 4)); }, front: (c, X, Y) => { buddy(c, S, X + 124, Y + 93 - (hug > 0.3 ? 0 : Math.abs(Math.sin(t * 9)) * 6)); at(c, tony(hug > 0.3 ? 'eek' : Math.floor(t * 6) % 2 ? 'dance0' : 'dance1'), X + 24, Y + 84); } }); fr.put(ctx);
    if (hug > 0.5) { for (let i = 0; i < 4; i += 1) { const k = ((t * 0.9 + i / 4) % 1); heart(ctx, x + 30 + i * 34 + Math.sin(k * 7 + i) * 6, y - 96 - k * 54, i % 2 ? '#ff8ab0' : '#ff5a7a'); } if (frame % 3 === 0) for (let k = 0; k < 4; k += 1) S.parts.add({ x: x + rand(20, 130), y: y - rand(10, 34), vx: rand(-2.4, 2.4), vy: rand(-2.4, -0.4), g: 0.2, max: 24, size: 2, c: k % 2 ? PR.tar[5] : PR.tar[6] }); ctx.fillStyle = '#ffffff'; for (const sd of [-1, 1]) for (let k = 0; k < 3; k += 1) line(ctx, x + 79 + sd * 92, y - 58 + k * 13, x + 79 + sd * (102 + (frame % 2) * 3), y - 62 + k * 16, '#fff4c0', 0, 2); }
    waves(ctx, V, hy, 'dawn', t, MID + 3);
  } else { // she makes a very fine hat
    const cx = V.aw / 2; const fall = ease((t - 24.05) / 0.28); const land = t - 24.33; const bounce = land > 0 ? Math.sin(land * 17) * 6 * Math.exp(-land * 5) : 0; const sway = Math.sin(t * 6) * 5; const top = Math.round(V.bottom - (tall ? 210 : 151) + bounce + Math.abs(Math.sin(t * 6)) * -3); const sy = top + 23 - (1 - fall) * 80;
    const L = layerOf(S, V, 0); // two arms juggle, the others hold on to the sea
    const hands = [-1, 1].map((sd) => { const reach = Math.min(138, V.aw * 0.4); const p = Math.sin(t * 10.5 + (sd > 0 ? Math.PI : 0)); return [cx + sd * reach, top + 26 + p * 9, sd]; });
    for (const [x, y, sd] of hands) arm(L, through([[cx + sd * 46, V.bottom + 14], [cx + sd * 92, V.bottom - 22], [x + sd * 14, y + 62], [x + sd * 15, y + 18], [x + sd * 2, y + 4], [x - sd * 10, y + 9], [x - sd * 12, y + 2]]), 13, 3, { side: -sd });
    for (const sd of [-1, 1]) arm(L, curve({ x: cx + sd * 96, y: V.bottom + 8, a: -Math.PI / 2 + sd * 1.12, len: 132, bend: sd * -0.3, curl: sd * 4.6, sway: 0.3, ph: t * 6 }), 10, 1.6, { side: sd });
    L.put(ctx); face(ctx, cx + sway * 0.4, top, { size: HAT, eye: { open: land > 0 && land < 0.16 ? 0.5 : 1, mood: 'happy', look: [Math.sin(t * 5.2) * 0.8, -0.75] }, mouth: ['grin', { gap: true }] });
    shipAt(ctx, cx - 77 + sway, sy, { t, tilt: Math.sin(t * 6 + 1) * 0.045, crew: (c, X, Y) => { for (let k = 0; k < 2; k += 1) at(c, crab('up', k), X + 58 + k * 15, Y + 103 - Math.abs(Math.sin(t * 8 + k)) * 3); }, front: (c, X, Y) => { buddy(c, S, X + 124, Y + 93 - Math.abs(Math.sin(t * 8)) * 5); at(c, tony(Math.floor(t * 5) % 2 ? 'dance0' : 'dance1'), X + 24, Y + 84); } });
    if (land > 0 && land < 0.1) spray(S, cx, top + 20, 10, 60, 2.4, ['#ffffff', '#fff0b0', '#ffd49a']);
    // five cannonballs, over and over
    if (land > 0) for (let i = 0; i < 5; i += 1) { const q = (t * 0.95 + i / 5) % 1; const across = q < 0.5; const v = across ? q * 2 : q * 2 - 1; const [a, b] = across ? [hands[0], hands[1]] : [hands[1], hands[0]]; const x = lerp(a[0], b[0], v); const y = lerp(a[1], b[1], v) - 4 - Math.sin(v * Math.PI) * (across ? Math.min(top - V.top + 12, 190) : Math.min(top - V.top - 14, 150)); const im = ball(); ctx.drawImage(im, Math.round(x - 7), Math.round(y - 7)); }
    waves(ctx, V, hy, 'dawn', t, 7);
  }
  // the storm, torn in two, slides off the picture
  const gap = span(u, 0, 0.95); if (gap < 1) { const im = tile(`curtain|${Math.ceil(V.h)}`, () => { const im2 = document.createElement('canvas'); im2.width = 256; im2.height = Math.ceil(V.h) + 20; const g = im2.getContext('2d'); g.fillStyle = '#121932'; g.fillRect(0, 0, 256, im2.height); for (let y = im2.height; y > -74; y -= 38) g.drawImage(stormTile(false), 0, y - 20); for (let y = im2.height; y > -74; y -= 38) { g.drawImage(stormTile(false), 128, y - 39); g.drawImage(stormTile(false), -128, y - 39); } return im2; });
    for (let y = 0; y < V.h; y += 2) { const e = Math.sin(y * 0.09 + 1) * 9 + Math.sin(y * 0.035) * 16 + Math.sin(y * 0.21) * 3; const w = V.aw / 2 * (1 - gap) - gap * 24; const l = Math.round(w + e); const r = Math.round(V.aw - w + e); for (let X = l - 256; X > -256; X -= 256) ctx.drawImage(im, 0, y, 256, 2, X, V.top + y, 256, 2); if (l > -256) ctx.drawImage(im, 0, y, 256, 2, l - 256, V.top + y, 256, 2); for (let X = r; X < V.aw; X += 256) ctx.drawImage(im, 0, y, 256, 2, X, V.top + y, 256, 2); ctx.fillStyle = '#ffe8a8'; ctx.fillRect(l, V.top + y, 3, 2); ctx.fillRect(r - 3, V.top + y, 3, 2); ctx.fillStyle = '#ff9a7a'; ctx.fillRect(l - 3, V.top + y, 3, 2); ctx.fillRect(r, V.top + y, 3, 2); } }
}

// ---------- 9: DANCE ----------

function dance(ctx, t, V, S, frame) {
  const tall = tallView(V); const hy = Math.round(V.top + V.h * 0.5); const sink = span(t, 26.85, 27.45); const s = HAT; const cx = tall ? V.aw * 0.66 : V.aw * 0.655; const by = Math.round(V.top + V.h * (tall ? 0.82 : 0.85)); const beat = (k = 0) => Math.abs(Math.sin((t * 2 + k) * Math.PI)); const top = V.bottom - (tall ? 214 : 176) - beat() * 5 + sink * 250;
  dawnSky(ctx, V, hy, t); waves(ctx, V, hy, 'dawn', t, 0, MID); glitter(ctx, V, hy, V.aw / 2, V.h * 0.24, t, '#fff4c0');
  // its arms are the dance floor: whoever dances stands on top of the bend
  const L = layerOf(S, V, 0); const spots = []; const out = Math.min(1, (V.aw - cx) / 158); const sway = Math.sin(t * TAU) * 7;
  for (const sd of [-1, 1]) { const X = (d) => cx + sd * d * out; const y = top - (tall ? 14 : 0) + sway * sd * 0.6;
    arm(L, through([[X(60), top + 150], [X(84), top + 70], [X(74), y + 16], [X(88), y - 20], [X(112), y - 27], [X(136), y - 13], [X(140), y + 12], [X(124), y + 20], [X(118), y + 8]]), 17, 2.4, { side: -sd });
    spots.push([X(88), y - 25, sd < 0 ? 'g' : 'c'], [X(115), y - 30, 'g']); }
  spots.push([cx, top + 3, 'c']);
  L.put(ctx); face(ctx, cx, top, { size: s, eye: sink > 0.1 ? { open: 0.9, mood: 'happy', look: [-0.7, 0] } : beat() < 0.35 ? { open: 0, mood: 'happy' } : { open: 1, mood: 'happy', look: [Math.sin(t * 5) * 0.7, 0] }, mouth: [sink > 0 ? 'smile' : 'grin', sink > 0 ? {} : { gap: true }] });
  if (sink < 0.35) spots.forEach(([x, y, who], i) => { const up = beat(i * 0.25) * 9 + sink * 60; if (who === 'c') at(ctx, crab('up', i), x, y - up); else at(ctx, ghost('joy', (Math.floor(t * 8) + i) % 4), x, y - 1 - up); }); else spots.filter(([, , who]) => who !== 'c').forEach((q, i) => { at(ctx, ghost('joy', (Math.floor(t * 8) + i) % 4), V.aw * (0.5 + i * 0.13), V.top + V.h * 0.42 - (t - 27) * 34 + Math.sin(t * 5 + i * 2) * 5); }); // (and the ghosts float off home)
  waves(ctx, V, hy, 'dawn', t, MID + 1, MID + 1); if (sink > 0 && sink < 1) spray(S, cx + rand(-80, 80), by - 6, 6, 20, 3.4, ['#ffffff', '#fff0c4', '#ffd49a']);
  // the ship is put back at her dock
  const x = Math.round(tall ? -12 : V.aw * 0.075); const down = ease((t - AT.dance) / 0.42); const y = by - (1 - down) * 90 + Math.sin(t * 3) * 1.5; const F = layerOf(S, V, 1); const let2 = span(t, 25.95, 26.3);
  if (let2 < 1) arm(F, through([[cx - 60 - let2 * 10, V.bottom + 20], [x + 172 + let2 * 40, y + 6 + let2 * 40], [x + 130 + let2 * 60, y - 6 + let2 * 60], [x + 88 + let2 * 80, y - 14 + let2 * 70], [x + 60 + let2 * 100, y - 4 + let2 * 70]]), 12, 2, { side: 1 });
  const f = Math.floor(t * 4) % 2;
  shipAt(ctx, x, y, { t, tilt: Math.sin(t * TAU) * 0.02, crew: (c, X, Y) => { for (let k = 0; k < 3; k += 1) at(c, crab('up', k), X + 56 + k * 17, Y + 103 - beat(k * 0.33) * 8); }, front: (c, X, Y) => { at(c, tony(f ? 'dance0' : 'dance1'), X + 20, Y + 84 - beat() * 4); buddy(c, S, X + 126, Y + 93 - beat(0.5) * 11, { lean: sink > 0.4 ? 0 : (f ? 1 : -1) * 0.14 }); } });
  if (down > 0.9 && t < 26) spray(S, x + rand(10, 150), by, 7, 16, 3.4, ['#ffffff', '#fff0c4', '#ffd49a']);
  F.put(ctx); waves(ctx, V, hy, 'dawn', t, MID + 2, MID + 2);
  // the jetty in front of her
  const jy = by + 6; const jx = x + (tall ? 118 : 146); ctx.fillStyle = INK; ctx.fillRect(0, jy - 1, jx + 1, 9); ctx.fillStyle = PR.tar[6]; ctx.fillRect(0, jy, jx, 2); ctx.fillStyle = PR.tar[4]; ctx.fillRect(0, jy + 2, jx, 5); ctx.fillStyle = PR.tar[1]; for (let q = 6; q < jx; q += 12) ctx.fillRect(q, jy, 1, 7);
  for (let q = 12; q < jx; q += 44) { ctx.fillStyle = INK; ctx.fillRect(q - 1, jy - 9, 9, V.h); ctx.fillStyle = PR.tar[3]; ctx.fillRect(q, jy - 8, 7, V.h); ctx.fillStyle = PR.tar[5]; ctx.fillRect(q, jy - 8, 2, V.h); } line(ctx, jx - 2, jy - 4, x + 134, y - 28, '#f0d8a4', 6, 2);
  // one arm, waving
  const wv = span(t, 27.2, 27.5); if (wv > 0) { const G = layerOf(S, V, 2); arm(G, curve({ x: cx, y: by + 14 + (1 - wv) * 150, a: -1.57 + Math.sin(t * 9) * 0.13, len: 158, bend: 0.1 + Math.sin(t * 9) * 0.55, curl: 3.6 + Math.sin(t * 9 - 0.7) * 1.4, sway: 0.2, ph: t * 4 }), 12, 1.8, { side: 1 }); G.put(ctx); }
  waves(ctx, V, hy, 'dawn', t, MID + 3);
  if (frame % 2 === 0 && t < 27.4) S.parts.add({ x: rand(0, V.aw), y: V.top - 4, vx: rand(-0.4, 0.4), vy: rand(1.4, 2.6), max: 80, size: 2, c: ['#ff5a7a', '#ffe066', '#7af0c0', '#8ad0ff', '#ffffff'][frame % 5] }); // hurrah
}

// ---------- the whole story ----------

export const KRAKEN = {
  dur: AT.end,
  lights: true, // it has skies of its own, day and night
  scene: true, // it covers the whole view
  quake: [[2.2, 2.7], [BOLTS[0], BOLTS[0] + 0.25], [BOLTS[1], BOLTS[1] + 0.4], [6.6, 7.6], [10.2, 11], [TEAR[1], TEAR[1] + 0.2], [AT.boom, AT.boom + 0.4], [LAND, LAND + 0.25], [23.2, 23.8], [24.33, 24.45]],
  sfx: [[1.55, 'whoosh'], [2.2, 'rumble'], [3, 'whoosh'], [SNAP, 'pop'], [SNAP + 0.02, 'boing'], [BOLTS[0] + 0.05, 'boom'], [4.6, 'splash'], [BOLTS[1] + 0.05, 'boom'], [5.4, 'whale'], [6.65, 'rumble'], [6.75, 'splash'], [7.1, 'splash'], [7.5, 'splash'], [7.9, 'splash'], [8.2, 'hoot'], [8.75, 'boom'], [8.8, 'whee'], [9.3, 'pop'],
    [10.15, 'splash'], [10.3, 'rumble'], [10.7, 'splash'], [11.7, 'sparkle'], [TEAR[0], 'boing'], [TEAR[1], 'splash'], [13.9, 'whale'], [IDEA, 'sparkle'], [16.5, 'whoosh'], [17.15, 'boing'], [17.62, 'whoosh'], [18.55, 'pop'], [19.05, 'pop'], [19.3, 'whoosh'],
    [AT.boom, 'cannon'], [AT.boom, 'boom'], [AT.boom + 0.1, 'pop'], [AT.boom + 0.15, 'whee'], [LAND, 'boom'], [LAND + 0.2, 'sparkle'], [22.3, 'sparkle'], [23.1, 'boing'], [23.9, 'pop'], [24.33, 'boing'], [24.8, 'whee'], [25.9, 'splash'], [26.95, 'splash'], [27.3, 'whale']],
  init(S, V) {
    S.buddyPic = null; S.wetPic = null; S.bigPic = null;
    // the big pictures are made one at a time from the first scene on, so that nothing stutters later
    const scenery = (pal) => [() => { for (let i = 0; i < 5; i += 1) wave(pal, i); }, () => { for (let i = 5; i < LAYERS; i += 1) wave(pal, i); }];
    const eyes = (size, list) => list.map((o) => () => eye(size, o));
    S.todo = [() => ship(true), () => shades(DEEP, Math.ceil(V.h * 0.6)), () => stormTile(true), () => head(1, { flat: SHADOW }), () => tinted('ghostship', ship(), GHOSTLY, 226, 0.62), () => head(1), () => head(CLOSE), () => head(HAT), ...scenery('dawn'), () => [0, 1, 2].forEach((k) => cloud(k, 'dawn')), () => [0, 1].forEach((f) => mouth(1, 'glum', { f })),
      ...[0, 1, 2, 3].map((throb) => () => mouth(CLOSE, 'ah', { throb })), () => mouth(CLOSE, 'ah', { gap: true }), ...[1, HAT].map((s) => () => mouth(s, 'grin', { gap: true })), ...eyes(CLOSE, [{ open: 0.85, mood: 'sad', look: [-0.6, 0.8], wet: 0.3 }, { open: 0.95, mood: 'sad', look: [-0.8, 0.8], wet: 0.2 }, { open: 0.45, mood: 'pain', look: [0, 1] }, { open: 1, mood: 'wow' }, { open: 0.9, mood: 'sad', look: [-1, 0.75] }]), ...eyes(1, [{ open: 1, look: [-0.75, 0.4] }, { open: 0.9, mood: 'sad', look: [-0.75, 0.55] }])];
  },
  step(ctx, t, V, S, frame) {
    ctx.imageSmoothingEnabled = false;
    S.buddyPic = S.buddy?.complete && S.buddy.naturalWidth ? S.buddy : null;
    if (S.todo.length && frame) S.todo.shift()();
    const cut = (name) => { if (S.cut !== name) { S.cut = name; S.parts.list = []; } };
    if (t < AT.storm) {
      cut('bell'); const k = t / 0.55;
      if (k < 1) { // the picture opens round the bell itself
        const c = V.spot || { x: V.cx, y: V.mid }; const r = 20 + ease(k) ** 1.4 * Math.hypot(V.aw, V.h); ctx.save(); ctx.beginPath(); for (let a = 0; a < TAU; a += 0.06) { const q = r + Math.sin(a * 9 + t * 5) * 4; ctx.lineTo(Math.round(c.x + Math.cos(a) * q), Math.round(c.y + Math.sin(a) * q)); } ctx.clip(); bell(ctx, t, V, S, frame); ctx.restore();
        for (let a = 0; a < TAU; a += 2.4 / Math.max(8, r)) { const q = r + Math.sin(a * 9 + t * 5) * 4; const x = Math.round(c.x + Math.cos(a) * q); const y = Math.round(c.y + Math.sin(a) * q); if (x < -3 || x > V.aw || y < V.top - 3 || y > V.bottom) continue; ctx.fillStyle = Math.floor(a * 40) % 3 ? '#fff0a0' : '#fbd04e'; ctx.fillRect(x, y, 3, 3); }
      } else bell(ctx, t, V, S, frame);
    } else if (t < AT.arms) { cut('storm'); storm(ctx, t, V, S, frame); } else if (t < AT.eye) { cut('arms'); arms(ctx, t, V, S, frame); } else if (t < AT.tooth) { cut('eye'); eyeScene(ctx, t, V, S, frame); } else if (t < 20.72) { cut('close'); close(ctx, t, V, S, frame); } else if (t < AT.sunrise) { cut('grave'); graveyard(ctx, t, V, S, frame); } else if (t < AT.dance) { cut(t < 24.05 ? 'sunrise' : 'hat'); sunrise(ctx, t, V, S, frame); } else { cut('dance'); dance(ctx, t, V, S, frame); }
    // a blink of dark (or of light) from one scene to the next
    for (const [at2, c] of [[AT.storm, '190, 220, 255'], [AT.arms, '10, 14, 34'], [AT.eye, '10, 14, 34'], [AT.tooth, '10, 14, 34'], [AT.dance, '255, 240, 190']]) { const k = 1 - Math.abs(t - at2 - 0.02) / 0.12; if (k > 0) { ctx.fillStyle = `rgba(${c}, ${Math.min(1, k).toFixed(2)})`; ctx.fillRect(0, V.top, V.aw, V.h); } }
  },
};
