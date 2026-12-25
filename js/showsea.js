// The skies and the seas of the secret shows that tell a story over the whole view (oldman.js,
// krakenshow.js): little tiles made once and laid side by side, so a frame costs next to nothing on
// the kids' tablets. V is what the kid sees (mapshow.js), hy the row of the horizon, pal a name in
// SKY and SEA.

import { bayer, clamp, h2, mix } from './pixelkit.js';
import { painted } from './oldmanart.js';

const TAU = Math.PI * 2;

export const SKY = {
  dawn: ['#3a3a86', '#6a4c9c', '#b8609a', '#f0806e', '#ffb45e', '#ffe08a'],
  day: ['#2c7ed0', '#469ce0', '#6cbcec', '#96d8f0', '#c2ecf0', '#e8f8ec'],
  gold: ['#7a3a80', '#c04c74', '#ec6c54', '#ff9a48', '#ffc45a', '#ffeaa0'],
  night: ['#0c1034', '#141a4c', '#1e2a68', '#2c3f86', '#3e5a9e', '#5a7ab0'],
  moon: ['#0a1030', '#10204e', '#1a3470', '#285088', '#3c70a0', '#60a0b4'],
  storm: ['#0c1026', '#141c3a', '#1e2c50', '#2a4264', '#40607c', '#6a8c98'],
};
export const SEA = { // far to near, the light on its crests, its foam
  dawn: ['#e8906e', '#4c4a8e', '#ffc878', '#ffeec0'], day: ['#58b8d8', '#1a5ea4', '#9ae4ec', '#ffffff'], gold: ['#f09a50', '#5c3a80', '#ffd06a', '#fff4c4'],
  night: ['#3a5a98', '#101c50', '#6a94c8', '#b0d0f0'], moon: ['#4a88a8', '#0c2450', '#7ad0d4', '#d4fff4'],
  storm: ['#3c6478', '#0e1c3c', '#5c8a9a', '#cce8e8'],
};
const tiles = new Map(); // made once, kept while the page is open
export const tile = (key, make) => { let c = tiles.get(key); if (!c) { c = make(); tiles.set(key, c); } return c; };
export function lay(ctx, img, x, y, w, h) { // side by side from x on
  for (let X = x; X < x + w; X += img.width) ctx.drawImage(img, 0, 0, img.width, Math.min(h, img.height), X, y, img.width, Math.min(h, img.height));
}
/** Colors from top to bottom, one dithered into the next. */
export const shades = (list, h) => tile(`${list[0]}|${list[1]}|${h}`, () => painted(64, h, (x, y) => list[clamp(Math.floor((y / h) * (list.length - 1) + bayer(x, y)), 0, list.length - 1)], null));
export const LAYERS = 9;
export const WAVE = 256;
/** One row of waves, `i` of LAYERS from the horizon to our feet. */
export const wave = (pal, i) => tile(`wave|${pal}|${i}`, () => {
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
export const rowY = (V, hy, i) => hy + (V.bottom - hy) * (i / LAYERS) ** 1.35;
/** The waves from row `from` to row `to`; `run`: how fast they pass by (the boat is moving). */
export function waves(ctx, V, hy, pal, t, from = 0, to = LAYERS - 1, run = 0) {
  for (let i = from; i <= to; i += 1) {
    const k = i / (LAYERS - 1); const y = Math.round(rowY(V, hy, i) + Math.sin(t * 1.7 + i * 1.3) * (0.6 + k * 2.2) - k * 5);
    const off = (((t * (4 + i * 2.2) * (i % 2 ? 1 : 0.6) + run * (0.15 + k)) % WAVE) + WAVE) % WAVE;
    lay(ctx, wave(pal, i), Math.round(-off), y, V.aw + WAVE, 44);
    if (i < LAYERS - 1) { const img = wave(pal, i); const end = Math.min(V.bottom, Math.round(rowY(V, hy, i + 1)) + 14); for (let Y = y + 44; Y < end; Y += 20) for (let X = Math.round(-off); X < V.aw; X += WAVE) ctx.drawImage(img, 0, 24, WAVE, Math.min(20, end - Y), X, Y, WAVE, Math.min(20, end - Y)); } // (a tall view: the rows lie further apart than a row is high)
    if (i === LAYERS - 1 && y + 44 < V.bottom) { ctx.fillStyle = SEA[pal][1]; ctx.fillRect(0, y + 44, V.aw, V.bottom - y); }
  }
}
export function sky(ctx, V, hy, pal) { const h = Math.ceil(hy - V.top) + 6; lay(ctx, shades(SKY[pal], h), 0, Math.floor(V.top), V.aw, h); }
export function disc(ctx, x, y, r, c) { ctx.fillStyle = c; for (let j = -r; j <= r; j += 1) { const w = Math.round(Math.sqrt(Math.max(0, (r + 0.4) ** 2 - j * j))); ctx.fillRect(Math.round(x) - w, Math.round(y) + j, w * 2 + 1, 1); } }
/** The sun, low and huge, with stripes of haze across it, or a small high one. */
export function sun(ctx, x, y, r, pal) {
  const [a, b, c] = pal === 'day' ? ['#fff0a0', '#fff8d0', '#ffffff'] : ['#ff9a4a', '#ffc45a', '#ffeea8'];
  for (const [k, al] of [[1.7, 0.1], [1.4, 0.14], [1.18, 0.22]]) { ctx.globalAlpha *= al; const was = ctx.globalAlpha; disc(ctx, x, y, Math.round(r * k), a); ctx.globalAlpha = was / al; }
  disc(ctx, x, y, r, a); disc(ctx, x, y - 1, Math.round(r * 0.88), b); disc(ctx, x, y - 2, Math.round(r * 0.66), c);
}
/** Its light on the water, down from the horizon. */
export function glitter(ctx, V, hy, x, r, t, c, a = 1) {
  ctx.fillStyle = c; const was = ctx.globalAlpha;
  for (let y = Math.round(hy) + 2; y < V.bottom; y += 3) {
    const k = (y - hy) / (V.bottom - hy); const wide = r * (0.7 + k * 1.1);
    for (let n = 0; n < 4; n += 1) { const q = h2(y, n, 5); const s = Math.sin(t * (2 + q * 3) + q * 40); if (s < -0.1) continue; ctx.globalAlpha = was * a * (0.35 + 0.5 * s) * (1 - k * 0.5); const w = Math.round((3 + k * 9) * (0.5 + q)); ctx.fillRect(Math.round(x + (h2(y, n, 9) - 0.5) * 2 * wide - w / 2), y, w, 1); }
  }
  ctx.globalAlpha = was;
}
export function stars(ctx, V, hy, t, on) {
  if (on <= 0) return; const was = ctx.globalAlpha;
  for (let i = 0; i < 90; i += 1) { const tw = 0.55 + 0.45 * Math.sin(t * 3 + i * 7); ctx.globalAlpha = was * on * tw; ctx.fillStyle = i % 5 ? '#e4ecff' : '#ffe8b0'; const x = Math.round(h2(i, 1, 3) * V.aw); const y = Math.round(V.top + h2(i, 2, 3) ** 1.3 * (hy - V.top - 6)); ctx.fillRect(x, y, 1, 1); if (i % 14 === 0) { ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3); } }
  ctx.globalAlpha = was;
}
/** Flat-bottomed clouds over the sea. */
export const cloud = (i, pal) => tile(`cloud|${i}|${pal}`, () => {
  const S = SKY[pal]; const C = [mix(S[2], S[4], 0.4), mix(S[4], '#ffffff', 0.35), mix(S[5], '#ffffff', 0.7)]; const w = 70 + i * 24; const h = 16 + i * 5;
  const lobes = Array.from({ length: 6 + i }, (_, k) => [w * (0.14 + 0.72 * (k / (5 + i))), h * (0.98 - Math.sin(((k + 0.6) / (6.2 + i)) * Math.PI) * 0.5 * (0.7 + h2(k, i, 2) * 0.5)), 5 + h2(k, i, 8) * 5 + i * 1.6]);
  return painted(w, h, (x, y) => { let best = null; for (const [cx, cy, r] of lobes) { const d = Math.hypot(x - cx, (y - cy) * 1.1) / r; if (d < 1 && y < h - 1) best = Math.max(best ?? -9, (cy - y) / r + (cx - x) / r * 0.4 + 0.6); } return best === null ? null : C[clamp(Math.floor(best * 1.3 + bayer(x, y) * 0.9 + 0.2), 0, 2)]; }, null);
});
export function clouds(ctx, V, hy, pal, drift) { [0, 1, 2, 1].forEach((k, i) => { const im = cloud(k, pal); const wide = V.aw + im.width + 60; const x = ((((i * 0.31 + 0.12) * wide - drift * (0.5 + i * 0.2)) % wide) + wide) % wide - im.width; ctx.drawImage(im, Math.round(x), Math.round(hy - 14 - im.height - i * (hy - V.top) * 0.17)); }); }
export const line = (ctx, x0, y0, x1, y1, c, sag = 0, w = 1) => { ctx.fillStyle = c; const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) + sag); for (let i = 0; i <= n; i += 1) { const u = i / n; ctx.fillRect(Math.round(x0 + (x1 - x0) * u), Math.round(y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * sag), w, w); } };
