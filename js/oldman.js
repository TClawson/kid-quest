// The Florida Keys' secret show: a story of an old fisherman and the greatest fish he ever met, told
// without a word, after the book Hemingway wrote about these waters. (Taylor, 2026-12-24: "Can we do
// something epic based on the old man and the sea instead?")
//
// The tide comes in over the whole map, and the kid's buddy goes along in the old man's skiff:
//   DAWN   they sail out under a patched sail
//   DEEP   far below the boat something enormous comes up to look at the bait, and takes it
//   TOW    it pulls the skiff along through sunset, night and sunrise
//   LEAP   it comes up out of the sea in front of the sun, and the old man takes off his hat to it
//   SHARKS on the way home they come for it, and get bonked on the nose, but there are too many
//   HOME   by moonlight, with only its bones beside the skiff, longer than the skiff; the cats salute it
//   LIONS  the old man sleeps and dreams of the lions playing on the beach, and of the great fish, whole again
// and the tide goes out again. The music (SHOW_TUNES in songs.js) is written to these times.
//
// Every picture is one map pixel to one pixel (oldmanart.js). The skies and the waves are little
// tiles made once and laid side by side, so a frame costs next to nothing on the kids' tablets.

import { bayer, clamp, h2, mix, vnoise } from './pixelkit.js';
import { painted, marlin, FISH, hull, sail, oldMan, sleeper, shark, lion } from './oldmanart.js';
import { cat, pelican, CAT_COATS } from './keyssprites.js';

const AT = { deep: 3.53, tow: 6.87, leap: 10.2, sharks: 13.53, home: 18.53, lions: 21.87, out: 25.7, end: 27.2 };
const BURST = 11.03; // on the beat
const BONKS = [[13.95, 1, 'man'], [14.79, -1, 'man'], [15.62, 1, 'buddy'], [16.45, -1, 'man']]; // when, from which side, who
const rand = (a, b) => a + Math.random() * (b - a);
const ease = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };
const span = (t, a, b) => ease((t - a) / (b - a));
const TAU = Math.PI * 2;

// ---------- sky and sea ----------

const SKY = {
  dawn: ['#3a3a86', '#6a4c9c', '#b8609a', '#f0806e', '#ffb45e', '#ffe08a'],
  day: ['#2c7ed0', '#469ce0', '#6cbcec', '#96d8f0', '#c2ecf0', '#e8f8ec'],
  gold: ['#7a3a80', '#c04c74', '#ec6c54', '#ff9a48', '#ffc45a', '#ffeaa0'],
  night: ['#0c1034', '#141a4c', '#1e2a68', '#2c3f86', '#3e5a9e', '#5a7ab0'],
  moon: ['#0a1030', '#10204e', '#1a3470', '#285088', '#3c70a0', '#60a0b4'],
};
const SEA = { // far to near, the light on its crests, its foam
  dawn: ['#e8906e', '#4c4a8e', '#ffc878', '#ffeec0'], day: ['#58b8d8', '#1a5ea4', '#9ae4ec', '#ffffff'], gold: ['#f09a50', '#5c3a80', '#ffd06a', '#fff4c4'],
  night: ['#3a5a98', '#101c50', '#6a94c8', '#b0d0f0'], moon: ['#4a88a8', '#0c2450', '#7ad0d4', '#d4fff4'],
};
const tiles = new Map();
const tile = (key, make) => { let c = tiles.get(key); if (!c) { c = make(); tiles.set(key, c); } return c; };
function lay(ctx, img, x, y, w, h) { // side by side from x on
  for (let X = x; X < x + w; X += img.width) ctx.drawImage(img, 0, 0, img.width, Math.min(h, img.height), X, y, img.width, Math.min(h, img.height));
}
/** Colors from top to bottom, one dithered into the next. */
const shades = (list, h) => tile(`${list[0]}|${list[1]}|${h}`, () => painted(64, h, (x, y) => list[clamp(Math.floor((y / h) * (list.length - 1) + bayer(x, y)), 0, list.length - 1)], null));
const LAYERS = 9;
const WAVE = 256;
/** One row of waves, `i` of LAYERS from the horizon to our feet. */
const wave = (pal, i) => tile(`wave|${pal}|${i}`, () => {
  const [far, near, light, foam] = SEA[pal]; const k = i / (LAYERS - 1); const base = mix(far, near, k ** 0.75); const amp = 0.6 + k * 3.4;
  const C = [base, mix(base, near, 0.35), mix(base, light, 0.34), mix(base, light, 0.72), foam];
  const top = (x) => amp * 1.5 + amp * Math.sin((x / WAVE) * TAU * (8 - Math.round(k * 3)) + i * 2.1) + amp * 0.5 * Math.sin((x / WAVE) * TAU * (15 - Math.round(k * 5)) + i) + amp * 0.7 * Math.sin((x / WAVE) * TAU * 3 + i * 3.7) - amp * 0.4;
  return painted(WAVE, 44, (x, y) => {
    const d = y - top(x); if (d < 0) return null; const crest = 1 - top(x) / (amp * 3);
    if (d < 1) return crest > 0.72 && k > 0.2 ? C[4] : C[3];
    if (d < 1.6 + crest * 3 * k + bayer(x, y) * 2) return C[2];
    const run = h2(Math.floor((x + y * 3) / (4 + i)), y, i); if (run > 0.955) return C[2];
    return bayer(x, y) < (d / 40) * 0.8 ? C[1] : C[0];
  }, null);
});
const rowY = (V, hy, i) => hy + (V.bottom - hy) * (i / LAYERS) ** 1.35;
/** The waves from row `from` to row `to`; `run`: how fast they pass by (the boat is moving). */
function waves(ctx, V, hy, pal, t, from = 0, to = LAYERS - 1, run = 0) {
  for (let i = from; i <= to; i += 1) {
    const k = i / (LAYERS - 1); const y = Math.round(rowY(V, hy, i) + Math.sin(t * 1.7 + i * 1.3) * (0.6 + k * 2.2) - k * 5);
    const off = (((t * (4 + i * 2.2) * (i % 2 ? 1 : 0.6) + run * (0.15 + k)) % WAVE) + WAVE) % WAVE;
    lay(ctx, wave(pal, i), Math.round(-off), y, V.aw + WAVE, 44);
    if (i === LAYERS - 1 && y + 44 < V.bottom) { ctx.fillStyle = SEA[pal][1]; ctx.fillRect(0, y + 44, V.aw, V.bottom - y); }
  }
}
function sky(ctx, V, hy, pal) { const h = Math.ceil(hy - V.top) + 6; lay(ctx, shades(SKY[pal], h), 0, Math.floor(V.top), V.aw, h); }
function disc(ctx, x, y, r, c) { ctx.fillStyle = c; for (let j = -r; j <= r; j += 1) { const w = Math.round(Math.sqrt(Math.max(0, (r + 0.4) ** 2 - j * j))); ctx.fillRect(Math.round(x) - w, Math.round(y) + j, w * 2 + 1, 1); } }
/** The sun, low and huge, with stripes of haze across it, or a small high one. */
function sun(ctx, x, y, r, pal) {
  const [a, b, c] = pal === 'day' ? ['#fff0a0', '#fff8d0', '#ffffff'] : ['#ff9a4a', '#ffc45a', '#ffeea8'];
  for (const [k, al] of [[1.7, 0.1], [1.4, 0.14], [1.18, 0.22]]) { ctx.globalAlpha *= al; const was = ctx.globalAlpha; disc(ctx, x, y, Math.round(r * k), a); ctx.globalAlpha = was / al; }
  disc(ctx, x, y, r, a); disc(ctx, x, y - 1, Math.round(r * 0.88), b); disc(ctx, x, y - 2, Math.round(r * 0.66), c);
}
/** Its light on the water, down from the horizon. */
function glitter(ctx, V, hy, x, r, t, c, a = 1) {
  ctx.fillStyle = c; const was = ctx.globalAlpha;
  for (let y = Math.round(hy) + 2; y < V.bottom; y += 3) {
    const k = (y - hy) / (V.bottom - hy); const wide = r * (0.7 + k * 1.1);
    for (let n = 0; n < 4; n += 1) { const q = h2(y, n, 5); const s = Math.sin(t * (2 + q * 3) + q * 40); if (s < -0.1) continue; ctx.globalAlpha = was * a * (0.35 + 0.5 * s) * (1 - k * 0.5); const w = Math.round((3 + k * 9) * (0.5 + q)); ctx.fillRect(Math.round(x + (h2(y, n, 9) - 0.5) * 2 * wide - w / 2), y, w, 1); }
  }
  ctx.globalAlpha = was;
}
function stars(ctx, V, hy, t, on) {
  if (on <= 0) return; const was = ctx.globalAlpha;
  for (let i = 0; i < 90; i += 1) { const tw = 0.55 + 0.45 * Math.sin(t * 3 + i * 7); ctx.globalAlpha = was * on * tw; ctx.fillStyle = i % 5 ? '#e4ecff' : '#ffe8b0'; const x = Math.round(h2(i, 1, 3) * V.aw); const y = Math.round(V.top + h2(i, 2, 3) ** 1.3 * (hy - V.top - 6)); ctx.fillRect(x, y, 1, 1); if (i % 14 === 0) { ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3); } }
  ctx.globalAlpha = was;
}
/** Flat-bottomed clouds over the sea. */
const cloud = (i, pal) => tile(`cloud|${i}|${pal}`, () => {
  const S = SKY[pal]; const C = [mix(S[2], S[4], 0.4), mix(S[4], '#ffffff', 0.35), mix(S[5], '#ffffff', 0.7)]; const w = 70 + i * 24; const h = 16 + i * 5;
  const lobes = Array.from({ length: 6 + i }, (_, k) => [w * (0.14 + 0.72 * (k / (5 + i))), h * (0.98 - Math.sin(((k + 0.6) / (6.2 + i)) * Math.PI) * 0.5 * (0.7 + h2(k, i, 2) * 0.5)), 5 + h2(k, i, 8) * 5 + i * 1.6]);
  return painted(w, h, (x, y) => { let best = null; for (const [cx, cy, r] of lobes) { const d = Math.hypot(x - cx, (y - cy) * 1.1) / r; if (d < 1 && y < h - 1) best = Math.max(best ?? -9, (cy - y) / r + (cx - x) / r * 0.4 + 0.6); } return best === null ? null : C[clamp(Math.floor(best * 1.3 + bayer(x, y) * 0.9 + 0.2), 0, 2)]; }, null);
});
function clouds(ctx, V, hy, pal, drift) { [0, 1, 2, 1].forEach((k, i) => { const im = cloud(k, pal); const wide = V.aw + im.width + 60; const x = ((((i * 0.31 + 0.12) * wide - drift * (0.5 + i * 0.2)) % wide) + wide) % wide - im.width; ctx.drawImage(im, Math.round(x), Math.round(hy - 14 - im.height - i * (hy - V.top) * 0.17)); }); }
const line = (ctx, x0, y0, x1, y1, c, sag = 0, w = 1) => { ctx.fillStyle = c; const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) + sag); for (let i = 0; i <= n; i += 1) { const u = i / n; ctx.fillRect(Math.round(x0 + (x1 - x0) * u), Math.round(y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * sag), w, w); } };

const zed = (ctx, x, y, s, c) => { const X = Math.round(x); const Y = Math.round(y); ctx.fillStyle = c; ctx.fillRect(X, Y, s, 1); ctx.fillRect(X, Y + s - 1, s, 1); for (let i = 0; i < s; i += 1) ctx.fillRect(X + s - 1 - i, Y + i, 1, 1); };

// ---------- the skiff and its crew ----------

const OX = 26; const OY = 88; // where the hull's corner is on the boat's own canvas
let deck = null;
/**
 * The skiff, its stern at x, on the water at y. o: tilt (its bow up: below 0), man (his pose), back (he
 * looks the other way), blink, buddy (its picture), hop (the buddy jumps), sail (how full) or null (rolled up), oar.
 */
function skiff(ctx, x, y, o) {
  if (!deck) { deck = document.createElement('canvas'); deck.width = 140; deck.height = 122; }
  const c = deck.getContext('2d'); c.imageSmoothingEnabled = false; c.clearRect(0, 0, 140, 122);
  const mast = (from) => { for (const [dx, col] of [[-1, '#1e1838'], [0, '#e8c898'], [1, '#9c7458'], [2, '#74504a'], [3, '#1e1838']]) { c.fillStyle = col; c.fillRect(OX + 48 + dx, OY + from, 1, 16 - from); } };
  if (o.sail !== undefined && o.sail !== null) { mast(-14); c.drawImage(sail(o.sail), OX + 48 - 46, OY - 74); } else { // rolled up against the mast
    mast(-56); c.fillStyle = '#6a5650'; c.fillRect(OX + 43, OY - 46, 6, 40); c.fillStyle = '#ecdcba'; c.fillRect(OX + 44, OY - 45, 4, 38); c.fillStyle = '#b09a88'; c.fillRect(OX + 47, OY - 45, 1, 38); c.fillStyle = '#a8443c'; for (const q of [-38, -26, -14]) c.fillRect(OX + 43, OY + q, 6, 1);
  }
  const mx = OX + 23; const my = OY + 20; // his feet
  const oar = (x0, y0, x1, y1) => { line(c, x0, y0 + 1, x1, y1 + 1, '#4a3240', 0, 3); line(c, x0, y0, x1, y1, '#d8b080', 0, 2); const a = Math.atan2(y1 - y0, x1 - x0); for (let q = 0; q < 13; q += 1) disc(c, x1 + Math.cos(a) * q, y1 + Math.sin(a) * q, 3, '#4a3240'); for (let q = 0; q < 13; q += 1) disc(c, x1 + Math.cos(a) * q, y1 + Math.sin(a) * q, 2, q % 5 === 2 ? '#c86a5a' : '#e8c898'); };
  c.save(); c.translate(mx, my); if (o.back) c.scale(-1, 1);
  if (o.man === 'up') oar(4, -36, -22, -56); if (o.man === 'bonk') oar(8, -18, 42, -4);
  c.drawImage(oldMan(o.man, o.blink), -16, -45); c.restore();
  if (o.buddy && !o.hop) c.drawImage(o.buddy, OX + 53, OY - 21 + (o.bob || 0), 26, 26);
  c.drawImage(hull(), OX - 1, OY - 1);
  const tilt = o.tilt || 0; // a column at a time, so its lines stay fine
  for (let sx = 0; sx < 140; sx += 4) ctx.drawImage(deck, sx, 0, 4, 122, Math.round(x - OX) + sx, Math.round(y - OY - 19 + (sx - OX - 42) * tilt), 4, 122);
}
const spray = (S, x, y, n, wide = 10, up = 3, c = ['#ffffff', '#d8f4f4', '#9adcec']) => { for (let k = 0; k < n; k += 1) S.parts.add({ x: x + rand(-wide, wide), y, vx: rand(-1.5, 1.5), vy: rand(-up, -up * 0.3), g: 0.17, max: 26, size: k % 3 ? 1 : 2, c: c[k % c.length] }); };

// ---------- the scenes ----------

const horizon = (V) => Math.round(V.top + V.h * 0.44);
const water = (V) => Math.round(V.top + V.h * 0.7); // where the skiff floats
const HERE = 5; // the rows of waves behind the skiff

function dawn(ctx, t, V, S) {
  const hy = horizon(V); const by = water(V); const x = -100 + (V.aw * 0.5 + 62) * span(t, 0.5, 4.4) + t * 3; const bob = Math.sin(t * 2.4) * 2;
  sky(ctx, V, hy, 'dawn'); clouds(ctx, V, hy, 'dawn', t * 5);
  const sx = V.aw * 0.72; sun(ctx, sx, hy + 14 - t * 5, Math.round(V.h * 0.1), 'dawn');
  waves(ctx, V, hy, 'dawn', t, 0, HERE); glitter(ctx, V, hy, sx, V.h * 0.1, t, '#fff0b0');
  skiff(ctx, x, by + bob, { tilt: Math.sin(t * 2.4 + 1) * 0.03, man: 'steer', blink: t % 2.1 < 0.12, buddy: S.buddyPic, bob: Math.floor(t * 3) % 2, sail: 1 });
  waves(ctx, V, hy, 'dawn', t, HERE + 1);
  // gulls
  for (let i = 0; i < 4; i += 1) { const gx = Math.round(V.aw * (0.2 + i * 0.16) + t * 9); const gy = Math.round(V.top + V.h * (0.13 + (i % 3) * 0.05)); const up = Math.floor(t * 5 + i) % 2; ctx.fillStyle = '#fff4e4'; ctx.fillRect(gx - 3, gy - up, 3, 1); ctx.fillRect(gx, gy + 1, 2, 1); ctx.fillRect(gx + 2, gy - up, 3, 1); }
}

const DEPTHS = ['#7ad8dc', '#3cb0cc', '#2488b8', '#1a64a0', '#144684', '#102e66', '#0c1e4a', '#080f30'];
function deep(ctx, t, V, S, frame) {
  const u = t - AT.deep; const H = Math.round(V.h * 1.5); const cam = V.h * 0.5 * span(u, 0.2, 1.7); const Y = (y) => Math.round(V.top + y - cam);
  lay(ctx, shades(DEPTHS, H), 0, Y(0), V.aw, H);
  const cx = Math.round(V.aw * 0.56);
  // shafts of light
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 7; k += 1) { const x = V.aw * (k / 6) + Math.sin(t * 0.6 + k * 2) * 12; const w = 9 + (k % 3) * 7; const g = ctx.createLinearGradient(0, Y(0), 0, Y(V.h * 0.95)); g.addColorStop(0, `rgba(150, 230, 230, ${(0.13 + 0.05 * Math.sin(t * 1.4 + k)).toFixed(3)})`); g.addColorStop(1, 'rgba(150, 230, 230, 0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, Y(0)); ctx.lineTo(x + w, Y(0)); ctx.lineTo(x + w * 2 - V.h * 0.26, Y(V.h * 0.95)); ctx.lineTo(x - w - V.h * 0.26, Y(V.h * 0.95)); ctx.fill(); }
  ctx.restore();
  // the sea from below, and the skiff on it, very small now
  for (let x = 0; x < V.aw; x += 2) { const y = Math.sin(x * 0.12 + t * 3) * 1.5 + Math.sin(x * 0.05 - t * 2) * 1.5; ctx.fillStyle = '#e0fff4'; ctx.fillRect(x, Y(9 + y), 2, 1); ctx.fillStyle = '#aef0e8'; if ((x >> 1) % 3) ctx.fillRect(x, Y(11 + y), 2, 2); }
  for (let i = -15; i <= 15; i += 1) { ctx.fillStyle = '#12304e'; ctx.fillRect(cx + i, Y(9), 1, Math.round(9 * Math.sqrt(1 - (i / 15.5) ** 2))); } ctx.fillStyle = '#12304e'; ctx.fillRect(cx - 24, Y(12), 10, 2);
  // little fish that suddenly have somewhere else to be
  const scare = Math.max(0, u - 1.2);
  for (let i = 0; i < 26; i += 1) { const a = i * 2.4; const sx = cx + Math.cos(a + t * 0.8) * (22 + (i % 5) * 9) + (i % 2 ? 1 : -1) * scare ** 2 * 170; const sy = V.h * 0.62 + Math.sin(a * 1.3 + t) * (14 + (i % 4) * 8) - scare * 30; ctx.fillStyle = i % 3 ? '#c4ecec' : '#ffe08a'; ctx.fillRect(Math.round(sx), Y(sy), 3, 1); ctx.fillRect(Math.round(sx) + (i % 2 ? -1 : 3), Y(sy) - 1, 1, 3); }
  // the line, and the bait on it; the enormous thing that comes up under it
  const big = V.aw > 260 ? 2 : 1.4; const tug = span(u, 2.55, 2.75); const baitY = V.h * 0.5 + V.h * 0.42 * span(u, 0, 1.4) + tug * 26;
  const nose = V.aw * -0.1 + (cx + V.aw * 0.1) * span(u, 0.9, 2.6) + Math.max(0, u - 2.6) ** 2 * 520; // the tip of its bill
  const im = marlin({ size: big, bend: 0, turn: -0.12 }); const fy = V.h * 0.98 + Math.sin(u * 2) * 3; const x = Math.round(nose - im.width + 4); const y = Y(fy) - Math.round(im.height * 0.3);
  const seen = span(u, 1.3, 2.2); // first only a darker dark
  if (u > 0.9) { ctx.globalAlpha = 0.75; ctx.drawImage(marlin({ size: big, bend: 0, turn: -0.12, flat: '#0a1238' }), x, y); ctx.globalAlpha = seen; ctx.drawImage(im, x, y); ctx.globalAlpha = 1; }
  const hx = cx + tug * 30; line(ctx, cx + 14, Y(12), hx, Y(baitY), '#e8fff8');
  if (tug < 0.5) { ctx.fillStyle = '#dfe8f0'; ctx.fillRect(hx - 3, Y(baitY), 7, 3); ctx.fillStyle = '#7a90c0'; ctx.fillRect(hx - 3, Y(baitY), 7, 1); ctx.fillStyle = '#dfe8f0'; ctx.fillRect(hx - 5, Y(baitY) - 1, 1, 4); ctx.fillStyle = '#ffd05a'; ctx.fillRect(hx, Y(baitY) + 3, 1, 3); ctx.fillRect(hx - 2, Y(baitY) + 5, 2, 1); }
  if (u > 2.55 && frame % 2 === 0) for (let k = 0; k < 6; k += 1) S.parts.add({ x: hx + rand(-10, 10), y: Y(baitY) + rand(-8, 8), vy: rand(-3, -1), vx: rand(-1, 1), max: 20, ring: k % 2 === 0, size: 2, c: '#d8fff4' });
}

// the sun goes down, the moon goes over, the sun comes up: [seconds into the scene, sky]
const DAYS = [[0, 'gold'], [0.6, 'gold'], [1.2, 'night'], [2.3, 'night'], [2.95, 'dawn'], [3.34, 'dawn']];
function tow(ctx, t, V, S, frame) {
  const u = t - AT.tow; const hy = horizon(V); const by = water(V); let i = 0; while (i < DAYS.length - 2 && u > DAYS[i + 1][0]) i += 1;
  const a = DAYS[i][1]; const b = DAYS[i + 1][1]; const k = ease((u - DAYS[i][0]) / (DAYS[i + 1][0] - DAYS[i][0])); const run = u * 210;
  const both = (fn) => { fn(a); if (a !== b && k > 0) { ctx.globalAlpha = k; fn(b); ctx.globalAlpha = 1; } };
  both((p) => sky(ctx, V, hy, p));
  const dark = (a === 'night' ? 1 - k : 0) + (b === 'night' ? k : 0); stars(ctx, V, hy, t, dark);
  // the sun and the moon chase each other over the sky
  for (const [from, to, moon] of [[-1.7, 1.15, false], [0.75, 2.75, true], [2.5, 6.2, false]]) { const q = (u - from) / (to - from); if (q <= 0 || q >= 1) continue; const x = V.aw * (0.06 + q * 0.88); const y = hy + 14 - Math.sin(q * Math.PI) * (hy - V.top) * 0.74; if (moon) { disc(ctx, x, y, 12, '#fff6d4'); disc(ctx, x - 4, y - 3, 2, '#e0d4b4'); disc(ctx, x + 4, y + 4, 3, '#ece2c4'); } else sun(ctx, x, y, 15, 'gold'); }
  both((p) => clouds(ctx, V, hy, p, run * 0.4)); both((p) => waves(ctx, V, hy, p, t, 0, HERE, run));
  const x = Math.round(V.aw > 260 ? V.aw * 0.17 : -8) + Math.sin(u * 5) * 3; const bob = Math.sin(t * 9) * 2.5; const end = [V.aw * 0.96 + 16, by + 24];
  // what is pulling them: its shape under the waves, as long as the view is wide
  const im = marlin({ turn: 0.05, bend: 0.0, flat: '#0c1440' }); const fx = Math.max(x + 104, V.aw * 0.72 - 40) + Math.sin(u * 3) * 8;
  line(ctx, x + 47, by - 12 + bob, end[0], end[1], '#fff8e0');
  skiff(ctx, x, by + bob, { tilt: -0.1 + Math.sin(t * 9 + 1) * 0.03, man: 'hold', blink: dark > 0.6, buddy: S.buddyPic, bob: Math.floor(t * 9) % 2 });
  both((p) => waves(ctx, V, hy, p, t, HERE + 1, HERE + 2, run));
  ctx.globalAlpha = 0.42; ctx.drawImage(im, 0, 26, im.width, im.height - 26, Math.round(fx), by + 14, im.width, im.height - 26); ctx.globalAlpha = 1;
  both((p) => waves(ctx, V, hy, p, t, HERE + 3, LAYERS - 1, run));
  spray(S, x + 82, by - 2, 4, 5, 3.4); if (frame % 2) spray(S, x + 4, by + 3, 2, 6, 1.4);
  // its fin cuts the water, and flying fish get out of the way
  const im2 = Math.round(fx + 118); for (let q = 0; q < 15; q += 1) { ctx.fillStyle = q < 3 ? '#5a7ede' : '#242f80'; ctx.fillRect(im2 - Math.round((15 - q) * 0.7) + 8, by + 6 + q, Math.max(1, Math.round(q * 0.9)), 1); } spray(S, im2 + 10, by + 20, 2, 8, 2);
  for (let n = 0; n < 5; n += 1) { const q = (u - 0.5 - n * 0.5) / 0.75; if (q <= 0 || q >= 1) continue; const px = Math.round(V.aw * (1.02 - n * 0.06) - q * V.aw * 0.62); const py = Math.round(by + 10 - n * 4 - Math.sin(q * Math.PI) * 44); ctx.fillStyle = '#e8f8ff'; ctx.fillRect(px, py, 7, 2); ctx.fillStyle = '#4a7ac8'; ctx.fillRect(px, py - 1, 6, 1); ctx.fillStyle = '#b8ecf4'; const f = Math.floor(t * 14) % 2; ctx.fillRect(px + 2, py - 3 - f, 3, 2 + f); ctx.fillRect(px + 7, py - 1, 2, 1); ctx.fillRect(px + 7, py + 2, 2, 1); }
}

const LEAPS = 10;
const leapSize = (V) => (V.aw > 260 ? 1.55 : 1);
/** Where it is in its leap, and how it is turned: q 0 out of the water, 1 back in. It hangs in the air at the top. */
function leapAt(V, q) {
  const by = water(V); const h = Math.min(by - V.top - 34, 190); const w = V.aw > 260 ? 150 : 44; const cx = V.aw > 260 ? V.aw * 0.64 : V.aw * 0.54;
  return { x: cx + (q - 0.5) * w, y: by + 92 * leapSize(V) - Math.sin(q * Math.PI) ** 0.8 * (h + 6 + 40 * (leapSize(V) - 1) + 92 * leapSize(V) - 64), turn: -1.42 + 2.5 * q ** 1.25 };
}
function leap(ctx, t, V, S, frame) {
  const u = t - BURST; const hy = horizon(V); const by = water(V); const calm = t < BURST; const sx = V.aw > 260 ? V.aw * 0.64 : V.aw * 0.56; const r = Math.round(Math.min(V.h * 0.25, V.aw * 0.42));
  const T = calm ? t * 0.5 : t * 0.5; // the sea holds its breath
  sky(ctx, V, hy, 'dawn'); clouds(ctx, V, hy, 'dawn', t * 3);
  if (!calm) { // the light bursts out round it
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; const on = span(u, 0, 0.3) * 0.16;
    for (let k = 0; k < 16; k += 1) { const a = (k / 16) * TAU + t * 0.16; ctx.fillStyle = `rgba(255, 214, 130, ${on.toFixed(3)})`; ctx.beginPath(); ctx.moveTo(sx, hy - r * 0.4); ctx.lineTo(sx + Math.cos(a - 0.09) * 420, hy - r * 0.4 + Math.sin(a - 0.09) * 420); ctx.lineTo(sx + Math.cos(a + 0.09) * 420, hy - r * 0.4 + Math.sin(a + 0.09) * 420); ctx.fill(); } ctx.restore();
  }
  sun(ctx, sx, hy - r * 0.4, r, 'dawn'); waves(ctx, V, hy, 'dawn', T, 0, HERE); glitter(ctx, V, hy, sx, r, t, '#fff4c0');
  // quick up, slow at the top, quick down
  const q = clamp(u / 2.05, 0, 1); const at = q < 0.5 ? 0.5 - 0.5 * (1 - q * 2) ** 1.9 : 0.5 + 0.5 * (q * 2 - 1) ** 1.9; const up = !calm && q < 1;
  const x = Math.round(V.aw > 260 ? V.aw * 0.07 : -8); const p = leapAt(V, at); if (S.cut !== 'leap') { S.cut = 'leap'; S.parts.list = []; } const rock = calm ? 0 : Math.sin(u * 5) * 3 * Math.max(0, 1 - u * 0.4);
  // the line: it goes slack, and then up and up
  if (up) line(ctx, x + 50, by - 14, p.x + Math.cos(p.turn) * FISH * 0.28 * leapSize(V), p.y + Math.sin(p.turn) * FISH * 0.28 * leapSize(V), '#fff8e0', 12); else if (calm) line(ctx, x + 47, by - 12, x + 110, by + 8, '#fff8e0', 14 * span(t, AT.leap, AT.leap + 0.5));
  skiff(ctx, x, by + rock, { tilt: calm ? 0 : Math.sin(u * 5) * 0.05, man: calm || u < 0.55 ? 'hold' : 'hat', buddy: S.buddyPic, bob: calm ? 0 : -Math.abs(Math.sin(u * 8)) * 5 });
  if (up) {
    const n = Math.round(at * LEAPS); const g = leapAt(V, n / LEAPS); const im = marlin({ size: leapSize(V), turn: g.turn, bend: [-0.8, -0.4, 0.2, 0.7, 0.9][Math.min(4, Math.floor((n / (LEAPS + 1)) * 5))] });
    ctx.save(); ctx.beginPath(); ctx.rect(0, V.top, V.aw, by + 14 - V.top); ctx.clip(); ctx.drawImage(im, Math.round(p.x - im.width / 2), Math.round(p.y - im.height / 2)); ctx.restore();
    // the sea runs off it
    for (let k = 0; k < 9; k += 1) { const l = rand(-0.45, 0.35) * FISH * leapSize(V); const wx = p.x + Math.cos(p.turn) * l; const wy = p.y + Math.sin(p.turn) * l + 8; if (wy < by + 8) S.parts.add({ x: wx, y: wy, vx: rand(-0.5, 0.5), vy: rand(0, 0.8), g: 0.14, max: 30, size: k % 3 ? 1 : 2, c: ['#ffffff', '#ffe8b0', '#b8ecf4'][k % 3], star: k === 0 }); }
  }
  if (calm && t > BURST - 0.45) { ctx.fillStyle = '#ffeec0'; const w = 18 + (t - BURST + 0.45) * 60; for (let k = -w; k < w; k += 3) ctx.fillRect(Math.round(sx - 30 + k), Math.round(by + 8 + (k / w) ** 2 * 4), 2, 1); }
  if (u > 0 && u < 0.35) spray(S, p.x, by + 6, 34, 26, 7.5); if (u > 1.9 && u < 2.25) spray(S, leapAt(V, 1).x + 26, by + 6, 46, 40, 9);
  waves(ctx, V, hy, 'dawn', T, HERE + 1);
  // the splash fills everything
  const white = (t - (BURST + 1.98)) / 0.5; if (white > 0) curtain(ctx, V, ease(white), t);
}
const foamTile = () => tile('foam', () => painted(128, 128, (x, y) => { const k = Math.min(x, 40) / 40; const w = (X) => vnoise(X, y * 1.4, 6, 6) * 0.7 + vnoise(X, y, 15, 2) * 0.3; const n = w(x) * k + w(x + 128) * (1 - k) + (bayer(x, y) - 0.5) * 0.16; return n > 0.7 ? '#b4e2ee' : n > 0.6 ? '#dff4f8' : '#ffffff'; }, null));
/** A wall of white water, up from below: k 0..1. */
function curtain(ctx, V, k, t) {
  const im = foamTile(); const run = Math.round(t * 160);
  for (let x = 0; x < V.aw; x += 2) {
    const lump = Math.max(...[0, 1, 2].map((n) => { const c = (x + n * 37 + 11) % (46 + n * 14); const r = 23 + n * 7; return Math.sqrt(Math.max(0, r * r - (c - r) ** 2)) * 0.8; }));
    const y = Math.round(V.bottom + 24 - (V.h + 60) * k * (0.82 + 0.26 * vnoise(x, 3, 50, 2)) - lump);
    ctx.fillStyle = '#7cc4dc'; ctx.fillRect(x, y - 2, 2, 2);
    for (let Y = y; Y < V.bottom;) { const sy = (((Y - y + run) % 128) + 128) % 128; const h = Math.min(128 - sy, V.bottom - Y); ctx.drawImage(im, x % 128, sy, 2, h, x, Y, 2, h); Y += h; }
  }
}

/** The fish beside the boat, tied on: its middle at (x, y). */
const BESIDE = 72; // how far ahead of the skiff's stern the fish's middle is
function catchBeside(ctx, x, y, bites) { // (x, y: the skiff's stern, at the water)
  const im = marlin({ bites }); const mx = x + BESIDE;
  ctx.drawImage(im, Math.round(mx - im.width / 2), Math.round(y + 9 - im.height / 2));
  for (const [q, u] of [[6, 0], [38, 1], [70, 2]]) { ctx.fillStyle = '#7a5440'; ctx.fillRect(Math.round(x + q), Math.round(y - 10 - (u === 2 ? 2 : 0)), 2, 12 + u * 2); ctx.fillStyle = '#e8c898'; ctx.fillRect(Math.round(x + q), Math.round(y - 10 - (u === 2 ? 2 : 0)), 1, 12 + u * 2); } // tied on
}
function bonkStar(ctx, x, y, k) {
  const r = 7 + k * 12; ctx.globalAlpha = 1 - k ** 3; const p = (rr, c) => { ctx.fillStyle = c; ctx.beginPath(); for (let i = 0; i < 16; i += 1) { const a = (i / 16) * TAU + 0.2; const q = i % 2 ? rr * 0.45 : rr; ctx.lineTo(Math.round(x + Math.cos(a) * q), Math.round(y + Math.sin(a) * q)); } ctx.fill(); };
  p(r + 3, '#1e1838'); p(r + 1, '#ffd84a'); p(r * 0.6, '#ffffff'); ctx.globalAlpha = 1;
}
function sharks(ctx, t, V, S, frame) {
  const u = t - AT.sharks; const hy = horizon(V); const by = water(V); const cx = Math.round(V.aw / 2); const x = cx - (V.aw > 260 ? 68 : 58); const bob = Math.sin(t * 3) * 2;
  sky(ctx, V, hy, 'gold'); clouds(ctx, V, hy, 'gold', t * 4); const sx = V.aw * 0.2; sun(ctx, sx, hy - 8, Math.round(V.h * 0.08), 'gold');
  waves(ctx, V, hy, 'gold', t, 0, HERE, u * 30); glitter(ctx, V, hy, sx, V.h * 0.08, t, '#fff0b0');
  const frenzy = t > 17.0; const now = BONKS.find(([at]) => t > at - 0.42 && t < at + 0.34); const hit = now && t >= now[0];
  let pose = 'steer'; let back = false; if (now && now[2] === 'man') { pose = hit ? 'bonk' : 'up'; back = now[1] < 0; } if (frenzy) { pose = Math.floor(t * 6) % 2 ? 'bonk' : 'up'; back = Math.floor(t * 3) % 2 === 0; } if (t > 18.1) { pose = 'steer'; back = false; }
  const jump = now && now[2] === 'buddy' ? clamp((t - now[0] + 0.42) / 0.9, 0, 1) : 0;
  skiff(ctx, x, by + bob, { tilt: Math.sin(t * 3 + 1) * 0.03 + (hit ? 0.03 * now[1] : 0), man: pose, back, buddy: S.buddyPic, bob: Math.floor(t * 6) % 2, hop: jump > 0 && jump < 1, sail: 1 });
  let bites = BONKS.filter(([at]) => t > at - 0.12).length; if (frenzy) bites = Math.min(12, 4 + Math.floor((t - 17) * 7.4));
  catchBeside(ctx, x, by + bob, bites);
  waves(ctx, V, hy, 'gold', t, HERE + 1, LAYERS - 1, u * 30);
  // fins, round and round
  for (let i = 0; i < 5; i += 1) { const on = span(u, 0.1 + i * 0.12, 0.6 + i * 0.12) - span(t, 18, 18.4); if (on <= 0) continue; const a = t * (1.1 + (i % 2) * 0.4) + i * 1.26; const fx = Math.round(cx + Math.cos(a) * (V.aw * 0.36 + (i % 3) * 12)); const fy = Math.round(by + 34 + Math.sin(a) * 13 + (i % 2) * 8); const d = Math.sin(a) > 0 ? -1 : 1; for (let q = 0; q < 17 * on; q += 1) { ctx.fillStyle = q === 0 ? '#1a2850' : '#4c7cb2'; const w = Math.max(1, Math.round(q * 0.75)); ctx.fillRect(fx - (d > 0 ? w : 0), Math.round(fy - 17 * on + q), w, 1); ctx.fillStyle = '#1a2850'; ctx.fillRect(d > 0 ? fx : fx - 1, Math.round(fy - 17 * on + q), 1, 1); } ctx.fillStyle = '#fff4c4'; ctx.fillRect(fx - 11, fy, 23, 1); ctx.fillRect(fx + d * -16, fy + 2, 8, 1); }
  // up they come, one after the other, and are sent off again
  BONKS.forEach(([at, side, who], n) => {
    const a = (t - at + 0.62) / 0.62; const away = (t - at) / 0.9; const tx = side > 0 ? x + 118 : x - 6; const ty = by;
    if (a > 0 && a < 1) { const px = tx + side * (1 - a) * 74; const py = ty + (1 - a) * 60 - Math.sin(a * Math.PI) * 26; const im = shark(a > 0.55 ? 'bite' : 'shut'); ctx.save(); ctx.translate(Math.round(px), Math.round(py)); ctx.scale(-side, 1); ctx.rotate(-0.5 + a * 0.6); ctx.drawImage(im, -50, -20); ctx.restore(); if (a < 0.3) spray(S, px, by + 30, 5, 12, 3.5); }
    if (away >= 0 && away < 1) {
      const px = tx + side * away * (V.aw * 0.5 + 60); const py = ty - Math.sin(away * 2.6) * V.h * 0.42 + away * away * 40; ctx.save(); ctx.translate(Math.round(px), Math.round(py)); ctx.scale(-side, 1); ctx.rotate(Math.round(-away * 9 * 4) / 4); ctx.drawImage(shark('dizzy'), -33, -20); ctx.restore();
      if (frame % 2 === 0) S.parts.add({ x: px, y: py, max: 14, star: true, c: '#ffe066' }); if (away < 0.34) bonkStar(ctx, tx - side * 8, ty - 16, away / 0.34);
    }
    if (who === 'buddy' && jump > 0 && jump < 1 && S.buddyPic) { const jx = x + 53 + (tx + 6 - x - 53 - 13) * Math.sin(jump * Math.PI); const jy = by - 34 - Math.sin(jump * Math.PI * 2 % Math.PI) * 34 * (jump < 0.5 ? 1 : 0.8) + (Math.abs(jump - 0.5) < 0.12 ? 4 : 0); ctx.drawImage(S.buddyPic, Math.round(jx), Math.round(jy), 26, 26); }
  });
  if (frenzy && t < 18.25) { // and then they all come at once
    for (let k = 0; k < 4; k += 1) { const q = (((t - 17) * 2.3 + k * 0.27) % 1); const side = k % 2 ? 1 : -1; const px = x + 52 + [-52, 84, 4, 40][k] + side * (1 - q) * 26; const py = by + 44 - Math.sin(q * Math.PI) * 32; ctx.save(); ctx.beginPath(); ctx.rect(0, V.top, V.aw, by + 36 - V.top); ctx.clip(); ctx.translate(Math.round(px), Math.round(py)); ctx.scale(-side, 1); ctx.rotate(-0.7 + q * 1.4); ctx.drawImage(shark(q < 0.5 ? 'bite' : 'shut'), -44, -20); ctx.restore(); }
    spray(S, cx + rand(-80, 80), by + 20, 14, 30, 5, ['#ffffff', '#fff0c4', '#ffd49a']);
  }
  const open = u / 0.45; if (open < 1) { ctx.globalAlpha = 1 - ease(open); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, V.top, V.aw, V.h); ctx.globalAlpha = 1; }
}

const pierAt = (V) => V.aw * (V.aw > 260 ? 0.68 : 0.7);
const moored = (V) => (V.aw > 260 ? pierAt(V) - 172 : -8); // where the skiff comes to rest
function home(ctx, t, V, S, frame) {
  const u = t - AT.home; const hy = horizon(V); const by = water(V); const wide = V.aw > 260; const pier = pierAt(V);
  sky(ctx, V, hy, 'moon'); stars(ctx, V, hy, t, 1);
  const mx = V.aw * 0.34; const my = V.top + V.h * 0.2; for (const [r, a] of [[30, 0.06], [24, 0.08]]) { ctx.globalAlpha *= a; const was = ctx.globalAlpha; disc(ctx, mx, my, r, '#d8f4ff'); ctx.globalAlpha = was / a; } disc(ctx, mx, my, 18, '#fff8dc'); disc(ctx, mx - 6, my - 4, 3, '#e4dcc0'); disc(ctx, mx + 5, my + 6, 4, '#ece4c8'); disc(ctx, mx + 7, my - 7, 2, '#e4dcc0');
  // the town on its hill, most of it asleep
  for (let x = Math.round(V.aw * 0.5); x < V.aw; x += 1) { const k = (x - V.aw * 0.5) / (V.aw * 0.5); const h = Math.round(4 + 12 * Math.min(1, k * 2) + vnoise(x, 1, 9, 4) * 7); ctx.fillStyle = '#12244a'; ctx.fillRect(x, hy - h, 1, h + 4); }
  for (let i = 0; i < 7; i += 1) { const x = Math.round(V.aw * (0.57 + i * 0.062)); const y = hy - 13 - (i % 3) * 4; ctx.fillStyle = '#0e1a3a'; ctx.fillRect(x, y, 11, 14); for (let q = 0; q < 6; q += 1) ctx.fillRect(x - 1 + q, y - q, 13 - q * 2, 1); ctx.fillStyle = i % 3 === 1 ? '#ffd87a' : '#1e3260'; ctx.fillRect(x + 3, y + 4, 3, 3); }
  waves(ctx, V, hy, 'moon', t * 0.6, 0, HERE); glitter(ctx, V, hy, mx, 20, t, '#f4fff0');
  const go = 1 - (1 - clamp(u / 2.1, 0, 1)) ** 2; const x = -150 + (moored(V) + 150) * go; const nod = u > 2.75; const bob = Math.sin(t * 2) * 1.5;
  skiff(ctx, x, by + bob, { tilt: Math.sin(t * 2 + 1) * 0.02, man: u > 1.7 && !nod ? 'pat' : 'steer', blink: nod || t % 1.9 < 0.2, buddy: S.buddyPic, bob: 1, sail: 0 });
  catchBeside(ctx, x, by + bob, 12);
  // the pier, a lantern, and everybody who got up to see
  const py = by - 12; ctx.fillStyle = '#1e1838'; ctx.fillRect(Math.round(pier), py - 1, V.aw, 8); ctx.fillStyle = '#6a6488'; ctx.fillRect(Math.round(pier) + 1, py, V.aw, 2); ctx.fillStyle = '#463f68'; ctx.fillRect(Math.round(pier) + 1, py + 2, V.aw, 4); ctx.fillStyle = '#1e1838'; for (let q = pier + 9; q < V.aw; q += 11) ctx.fillRect(Math.round(q), py, 1, 6);
  for (let q = pier + 4; q < V.aw; q += 38) { ctx.fillStyle = '#1e1838'; ctx.fillRect(Math.round(q) - 1, py - 6, 9, 60); ctx.fillStyle = '#5a5278'; ctx.fillRect(Math.round(q), py - 5, 7, 58); ctx.fillStyle = '#7e78a0'; ctx.fillRect(Math.round(q), py - 5, 2, 58); }
  const lx = Math.round(pier + (wide ? 118 : 38)); ctx.fillStyle = '#1e1838'; ctx.fillRect(lx, py - 42, 2, 42); ctx.globalAlpha *= 0.16; disc(ctx, lx - 4, py - 34, 24, '#ffd070'); disc(ctx, lx - 4, py - 34, 14, '#ffe8a0'); ctx.globalAlpha /= 0.16; ctx.fillRect(lx - 8, py - 42, 10, 2); ctx.fillStyle = '#ffe08a'; ctx.fillRect(lx - 7, py - 38, 6, 8); ctx.fillStyle = '#fffbe0'; ctx.fillRect(lx - 5, py - 36, 2, 4);
  const n = wide ? 6 : 2; for (let i = 0; i < n; i += 1) { const salute = u > 1.15 + i * 0.12; const im = cat(i % CAT_COATS, salute ? 'five' : 'sit'); const cxx = Math.round(pier + 16 + i * 19); ctx.save(); ctx.translate(cxx, py - im.height + 1 - (salute && u < 1.35 + i * 0.12 ? 3 : 0)); if (!salute) { ctx.drawImage(im, 0, 0); } else { ctx.translate(im.width, 0); ctx.scale(-1, 1); ctx.drawImage(im, 0, 0); } ctx.restore(); }
  waves(ctx, V, hy, 'moon', t * 0.6, HERE + 1);
  if (nod) zed(ctx, x + 34 + (u - 2.75) * 8, by - 40 - (u - 2.75) * 22, 4, '#fff4e0');
  // the sea glows where they pass
  if (frame % 2 === 0) for (let k = 0; k < 4; k += 1) S.parts.add({ x: x + rand(-50, 130), y: by + rand(12, 30), vx: -0.2, max: 26, size: 1, c: k % 2 ? '#8affe0' : '#d8fff4', glow: 'rgba(110, 255, 220, 0.5)' });
}

const SAND = ['#c87a56', '#e0986a', '#f0b880', '#fbd49a', '#ffe8b8'];
const beachTile = (h) => tile(`beach|${h}`, () => painted(160, h, (x, y) => (h2(x, y, 7) > 0.985 ? SAND[1] : SAND[clamp(Math.round(3.6 - (y / h) * 2.2 + (vnoise(x, y * 2.4, 16, 4) - 0.5) * 1.6 + (bayer(x, y) - 0.5) * 0.9), 0, 4)]), null));
function lions(ctx, t, V, S, frame) {
  const u = t - AT.lions; const hy = Math.round(V.top + V.h * 0.4); const shore = Math.round(V.top + V.h * 0.6); const wide = V.aw > 260; const sx = V.aw * (wide ? 0.56 : 0.6); const r = Math.round(Math.min(V.h * 0.2, V.aw * 0.36));
  sky(ctx, V, hy, 'gold'); sun(ctx, sx, hy - r * 0.35, r, 'gold'); clouds(ctx, V, hy, 'gold', t * 3); waves(ctx, V, hy, 'gold', t * 0.6, 0, 5); glitter(ctx, V, hy, sx, r, t, '#fff4c4');
  { // and far out, whole again, the great fish leaps
    const q = (u - 1.9) / 1.5; const y0 = hy + (shore - hy) * 0.45;
    if (q > 0 && q < 1) { const im = marlin({ size: 0.42, turn: Math.round((q - 0.5) * 8) * 0.25, bend: q < 0.5 ? -0.5 : 0.6 }); ctx.save(); ctx.beginPath(); ctx.rect(0, V.top, V.aw, y0 - V.top); ctx.clip(); ctx.drawImage(im, Math.round(sx + (q - 0.5) * 90 - im.width / 2), Math.round(y0 + 26 - Math.sin(q * Math.PI) * 84 - im.height / 2)); ctx.restore(); ctx.fillStyle = '#fff4d0'; for (let k = 0; k < 14; k += 1) { const e = q < 0.3 ? q / 0.3 : q > 0.75 ? (q - 0.75) / 0.25 : 1; if (e >= 1) break; ctx.fillRect(Math.round(sx + (q < 0.5 ? -34 : 34) + (k - 7) * 3 * e), Math.round(y0 - Math.sin(e * Math.PI) * (4 + (k * 5) % 9)), 2, 1); } }
  }
  const bh = Math.ceil(V.bottom - shore) + 20; const edge = (x) => shore + Math.sin(x * 0.035 + 1) * 6 + Math.sin(x * 0.011 + t * 0.2) * 5 + Math.sin(t * 1.5) * 3;
  const sand = beachTile(bh); for (let x = 0; x < V.aw; x += 2) { const y = Math.round(edge(x)); ctx.drawImage(sand, x % 160, 0, 2, bh, x, y, 2, bh); ctx.fillStyle = '#c87a56'; ctx.fillRect(x, y, 2, 3); ctx.fillStyle = '#fffbe4'; ctx.fillRect(x, y - 2, 2, 2); if ((x >> 1) % 4) ctx.fillRect(x, y - 5 + Math.round(Math.sin(x * 0.2)), 2, 1); }
  const list = []; const put = (im, x, y, flip = false, shade = 0.8) => list.push([y, () => { ctx.save(); ctx.globalAlpha *= 0.28; ctx.fillStyle = '#6a2c50'; const w = im.width * shade; ctx.fillRect(Math.round(x - w / 2), Math.round(y) - 1, Math.round(w), 2); ctx.fillRect(Math.round(x - w / 2) + 3, Math.round(y) + 1, Math.round(w) - 6, 1); ctx.restore(); ctx.save(); ctx.translate(Math.round(x), Math.round(y) - im.height + 1); if (flip) ctx.scale(-1, 1); ctx.drawImage(im, -Math.round(im.width / 2), 0); ctx.restore(); }]);
  const step = Math.floor(t * 5) % 2 ? 'walk0' : 'walk1'; const q = Math.floor(t * 7) % 2 ? 'walk0' : 'walk1'; const mid = shore + (V.bottom - shore) * 0.5;
  // the king comes down along the water and sits down in front of the sun
  const kx = -30 + (V.aw * (wide ? 0.5 : 0.52) + 30) * clamp(u / 2.2, 0, 1); put(lion('king', u < 2.2 ? step : 'sit'), kx, shore + 30);
  put(lion('queen', 'lie'), V.aw * (wide ? 0.8 : 0.76), mid + 6, true); if (wide) put(lion('queen', u < 3 ? step : 'sit'), V.aw * 1.04 - V.aw * 0.35 * clamp(u / 3, 0, 1), shore + 26, true);
  // two cubs and the buddy, round and round, and a pounce that misses
  const loop = (k) => { const a = u * 2.1 - k * 0.75; return [V.aw * (wide ? 0.56 : 0.6) + Math.cos(a) * (wide ? 74 : 38), mid + 26 + Math.sin(a) * 15, Math.sin(a) > 0]; };
  const [b0, b1] = loop(0); if (S.buddyPic) list.push([b1, () => { const hop = Math.abs(Math.sin(u * 7)) * 10; ctx.save(); ctx.globalAlpha *= 0.28; ctx.fillStyle = '#6a2c50'; ctx.fillRect(Math.round(b0) - 8, Math.round(b1) - 1, 16, 2); ctx.restore(); ctx.drawImage(S.buddyPic, Math.round(b0) - 13, Math.round(b1 - 25 - hop), 26, 26); }]);
  for (const k of [1, 2]) { const [cx, cy, left] = loop(k); const leap2 = Math.max(0, Math.sin(u * 3.4 + k * 2)) ** 3 * 16; put(lion('cub', leap2 > 2 ? 'play' : q), cx, cy - leap2, left); }
  put(lion('cub', Math.floor(t * 3) % 2 ? 'play' : 'sit'), V.aw * (wide ? 0.7 : 0.3), wide ? mid + 6 : shore + 44, false);
  // and the old man, fast asleep, with the sand under him and his hat over his eyes
  const sl = [wide ? V.aw * 0.17 : 38, V.bottom - 12]; put(sleeper(Math.floor(t * 1.2) % 2), sl[0], sl[1], false, 0.9);
  list.sort((a, b) => a[0] - b[0]).forEach(([, fn]) => fn());
  for (let k = 0; k < 3; k += 1) { const z = (t * 0.5 + k / 3) % 1; const zx = Math.round(sl[0] - 6 + z * 16 + Math.sin(z * 7) * 3); const zy = Math.round(sl[1] - 28 - z * 30); const s = 3 + Math.round(z * 3); ctx.save(); ctx.globalAlpha *= 1 - z; zed(ctx, zx, zy, s, '#5a2a50'); ctx.restore(); }
  if (frame % 3 === 0 && t < AT.out) S.parts.add({ x: rand(0, V.aw), y: rand(shore, V.bottom), vy: -0.4, vx: rand(-0.2, 0.2), max: 36, size: 1, c: '#fff4c0' });
}

/** Clips to the water's side of a wavy edge at height y (dir 1: below it), and lays foam along it. */
function under(ctx, V, y, t, draw, foam = true) {
  const at = (x) => y + Math.sin(x * 0.06 + t * 5) * 5 + Math.sin(x * 0.021 - t * 3) * 7;
  ctx.save(); ctx.beginPath(); ctx.moveTo(0, V.bottom + 2); for (let x = 0; x <= V.aw + 4; x += 4) ctx.lineTo(x, Math.round(at(x))); ctx.lineTo(V.aw + 4, V.bottom + 2); ctx.closePath(); ctx.clip(); draw(); ctx.restore();
  if (foam) for (let x = 0; x < V.aw; x += 2) { const Y = Math.round(at(x)); ctx.fillStyle = '#ffffff'; ctx.fillRect(x, Y - 1, 2, 3); if ((x * 7 + Math.floor(t * 9)) % 5 < 2) ctx.fillRect(x, Y + 4, 2, 1); ctx.fillStyle = '#bdeee8'; ctx.fillRect(x, Y + 2, 2, 1); }
}

export const OLD_MAN = {
  dur: AT.end,
  lights: true, // it has skies of its own, day and night
  scene: true, // it covers the whole view
  quake: [[6.1, 6.4], [BURST, BURST + 0.25], [13, 13.4]],
  sfx: [[0, 'whoosh'], [0.5, 'splash'], [3.6, 'splash'], [4.4, 'whale'], [6.15, 'boing'], [6.7, 'splash'], [6.9, 'whoosh'], [7.6, 'splash'], [8.6, 'splash'], [9.6, 'splash'],
    [10.75, 'rumble'], [BURST, 'cannon'], [BURST, 'splash'], [11.5, 'sparkle'], [13.0, 'boom'], [13.1, 'splash'], ...BONKS.flatMap(([t]) => [[t - 0.55, 'splash'], [t, 'pop'], [t, 'boing'], [t + 0.05, 'whee']]), [17, 'splash'], [17.35, 'splash'], [17.7, 'splash'], [20.3, 'sparkle'], [22, 'sparkle'], [25.8, 'whoosh']],
  init(S, V) {
    S.buddyPic = null;
    // the big pictures are made one at a time while the skiff sails out, so nothing stutters later
    const big = V.aw > 260 ? 2 : 1.4; const bend = (n) => [-0.8, -0.4, 0.2, 0.7, 0.9][Math.min(4, Math.floor((n / (LEAPS + 1)) * 5))];
    const scenery = (pal) => [() => { for (let i = 0; i < 5; i += 1) wave(pal, i); }, () => { for (let i = 5; i < LAYERS; i += 1) wave(pal, i); }, () => { shades(SKY[pal], Math.ceil(horizon(V) - V.top) + 6); [0, 1, 2].forEach((k) => cloud(k, pal)); }];
    S.todo = [{ size: big, bend: 0, turn: -0.12, flat: '#0a1238' }, { size: big, bend: 0, turn: -0.12 }, () => shades(DEPTHS, Math.round(V.h * 1.5)), ...['day', 'gold', 'night'].flatMap(scenery), { turn: 0.05, bend: 0, flat: '#0c1440' }, ...Array.from({ length: LEAPS + 1 }, (_, n) => ({ size: leapSize(V), turn: leapAt(V, n / LEAPS).turn, bend: bend(n) })), ...Array.from({ length: 13 }, (_, bites) => ({ bites })), foamTile, ...scenery('moon'), () => beachTile(Math.ceil(V.bottom - Math.round(V.top + V.h * 0.6)) + 20)];
  },
  step(ctx, t, V, S, frame) {
    ctx.imageSmoothingEnabled = false;
    S.buddyPic = S.buddy?.complete && S.buddy.naturalWidth ? S.buddy : null;
    if (S.todo.length && frame) { const job = S.todo.shift(); if (typeof job === 'function') job(); else marlin(job); }
    const cut = (at, len = 0.2) => { if (S.cut !== at) { S.cut = at; S.parts.list = []; } return clamp((t - at) / len, 0, 1); };
    if (t < AT.deep + 0.55) {
      const top = V.bottom + 20 - (V.h + 50) * span(t, 0, 1.5);
      if (t < 1.6) under(ctx, V, top, t, () => dawn(ctx, t, V, S)); else dawn(ctx, t, V, S);
      if (t > AT.deep) under(ctx, V, V.bottom + 10 - (V.h + 40) * ease((t - AT.deep) / 0.55), t, () => deep(ctx, t, V, S, frame)); // down we go
    } else if (t < AT.tow) deep(ctx, t, V, S, frame);
    else if (t < AT.tow + 0.4) { cut(AT.tow); tow(ctx, t, V, S, frame); under(ctx, V, V.top - 20 + (V.h + 50) * ease((t - AT.tow) / 0.4), t, () => deep(ctx, AT.tow - 0.001, V, S, 1)); } // and up again
    else if (t < AT.leap) tow(ctx, t, V, S, frame);
    else if (t < AT.sharks) leap(ctx, t, V, S, frame);
    else if (t < AT.home) { cut(AT.sharks); sharks(ctx, t, V, S, frame); } else if (t < AT.lions) { // the evening goes dark, and the moon is up
      const k = cut(AT.home, 0.7); if (k < 0.5) sharks(ctx, AT.home - 0.001, V, S, 1); else home(ctx, t, V, S, frame);
      if (k < 1) { ctx.fillStyle = `rgba(12, 16, 52, ${(1 - Math.abs(k * 2 - 1)).toFixed(3)})`; ctx.fillRect(0, V.top, V.aw, V.h); }
    } else {
      const show = () => { // the dream opens round the old man
        const k = cut(AT.lions, 0.9); if (k >= 1) { lions(ctx, t, V, S, frame); return; }
        home(ctx, AT.lions - 0.001, V, S, 1); const c = [moored(V) + 24, water(V) - 26]; const r = ease(k) ** 1.4 * Math.hypot(V.aw, V.h);
        ctx.save(); ctx.beginPath(); for (let a = 0; a < TAU; a += 0.06) { const q = r + Math.sin(a * 9 + t * 5) * 4; ctx.lineTo(Math.round(c[0] + Math.cos(a) * q), Math.round(c[1] + Math.sin(a) * q)); } ctx.clip(); lions(ctx, t, V, S, frame); ctx.restore();
        for (let a = 0; a < TAU; a += 2.4 / Math.max(8, r)) { const q = r + Math.sin(a * 9 + t * 5) * 4; ctx.fillStyle = Math.floor(a * 40) % 3 ? '#fff4c0' : '#ffc45a'; ctx.fillRect(Math.round(c[0] + Math.cos(a) * q), Math.round(c[1] + Math.sin(a) * q), 3, 3); }
      };
      if (t < AT.out) show(); else under(ctx, V, V.top - 20 + (V.h + 50) * span(t, AT.out, AT.end - 0.1), t, show); // the tide goes out
    }
  },
};
