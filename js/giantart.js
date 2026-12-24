// The Stone Giant, Zion Canyon's landmark, drawn for the village at one art pixel per village
// pixel (GIANT.w x GIANT.h): a long-necked dinosaur curled up asleep for so long that it has
// turned to sandstone, its back in layers, junipers and flowers growing on it, its head on the
// ground. Resting, it snores: its side rises, sand trickles, a bird sits on its nose. Tapped, it
// opens one gold eye, lifts its great neck with stones rolling off, looks the buddy over, rumbles
// hello and lies down again. While the map's show plays it stays up, swaying.

import { mix, h2, vnoise, bayer, Buf, inEll, pixelBuffer, clamp } from './pixelkit.js';
import { ZN } from './zionart.js';

export const GIANT = { w: 150, h: 92 };
const W = GIANT.w; const H = GIANT.h;
const R = ZN.red; const C = ZN.cream; const INK = ZN.ink; const PN = ZN.pine; const G = ZN.grass;
const RAMP = [R[1], R[2], R[3], R[4], R[5], R[6], R[7], C[4]];
const STAGES = 9; // how many pictures of the neck, from asleep (0) to up (8)

/** One stone pixel: light l (-1..1), v the row of the layers it belongs to. */
function stone(l, v, x, y) {
  let k = 4 + l * 2.4 + (bayer(x, y) - 0.5) * 0.8;
  const band = ((v % 7) + 7) % 7;
  if (band < 1) k -= 1.4; else if (band < 2.2) k += 0.6;
  if (vnoise(x, y, 4, 8) > 0.74) k -= 0.6;
  let c = RAMP[clamp(Math.round(k), 0, 7)];
  if (band > 4.2 && band < 5.4 && l > -0.3) c = mix(c, C[3], 0.5); // a pale layer
  return c;
}
const outline = (b) => b.outline((t, side) => (t === 'base' ? null : String(t).startsWith('stone') ? (side === 'bottom' ? INK : side === 'right' ? R[0] : R[1]) : String(t).startsWith('leaf') ? (side === 'bottom' || side === 'right' ? PN[0] : PN[1]) : null));

/** The body: the great layered back, the haunch, the tail wrapped round in front, the feet, the garden on top. */
function paintBody(breath) {
  const out = pixelBuffer(W, H); const { px } = out;
  for (let y = 70; y < H; y += 1) for (let x = 0; x < W; x += 1) { const e = ((x + 0.5 - 74) / 74) ** 2 + ((y + 0.5 - 82) / 9) ** 2; if (e < 1 && (e < 0.7 || bayer(x, y) < 0.6)) px(x, y, 'rgba(44,26,60,0.26)'); }
  const b = new Buf(W, H, 2);
  const mass = (cx, cy, rx, ry, lay = 0) => { for (let y = Math.floor(cy - ry); y <= cy + ry; y += 1) for (let x = Math.floor(cx - rx); x <= cx + rx; x += 1) { const u = (x + 0.5 - cx) / rx; const v = (y + 0.5 - cy) / ry; const q = u * u + v * v; if (q > 1) continue; const l = -u * 0.55 - v * 0.85 + 0.1 - (q > 0.8 ? 0.25 : 0); b.set(x, y, stone(l, y * 1.1 + u * u * 10 + lay, x, y), 'stone'); } };
  const top = breath ? -1 : 0;
  mass(66, 53, 50, 32 - top, 0); // the back
  mass(96, 60, 26, 24, 3); // the shoulder
  mass(38, 63, 27, 22, 5); // the haunch
  for (let k = 0; k < 7; k += 1) { const x = 30 + k * 12; const y = 53 + top - Math.round(31 * Math.sqrt(1 - ((x - 66) / 50) ** 2)); for (let j = 0; j < 5; j += 1) for (let i = -j; i <= j; i += 1) b.set(x + i, y - 4 + j, i < 0 ? C[4] : i > 1 ? R[4] : R[6], 'stone'); } // plates along the spine
  // the tail, coming round in front
  for (let k = 0; k <= 60; k += 1) { const t = k / 60; const r = 8.5 * (1 - t) ** 0.8 + 1.6; mass(14 + t * 66 - Math.sin(t * Math.PI) * 3, 76 + Math.sin(t * Math.PI) * 6 - t * 2, r, r * 0.86, k * 0.4); }
  mass(102, 80, 13, 7, 2); mass(28, 80, 5, 4, 1);
  for (const x of [93, 99, 105]) b.rect(x, 83, 4, 3, C[4], 'stone'); // toenails
  // what has grown on it
  const bush = (cx, cy, r) => { for (let y = Math.floor(cy - r); y <= cy + r; y += 1) for (let x = Math.floor(cx - r); x <= cx + r; x += 1) if (inEll(x, y, cx, cy, r, r * 0.9)) { const l = (cx - x + (cy - y) * 1.4) / r; b.set(x, y, l > 0.7 ? PN[5] : l > 0 ? PN[4] : l > -0.8 ? PN[3] : PN[2], 'leaf'); } };
  for (let x = 34; x < 100; x += 1) { const y0 = 53 + top - 31 * Math.sqrt(Math.max(0, 1 - ((x - 66) / 50) ** 2)); const deep = 3 + 6 * vnoise(x, 1, 8, 12); for (let y = Math.floor(y0); y < y0 + deep; y += 1) if (b.get(x, y) && h2(x, y, 5) < 0.86) b.set(x, y, y < y0 + 1.5 ? G[5] : h2(x, y, 6) < 0.4 ? G[2] : G[4], 'leaf'); if (h2(x, 2, 9) > 0.8) b.set(x, Math.floor(y0) + 1, ['#ff8a6a', '#fff4e0', '#ffd84a', '#c88af0'][x % 4], 'flower'); }
  bush(50, 21 + top, 7); bush(57, 17 + top, 6); bush(82, 22 + top, 5.5);
  b.rect(52, 26 + top, 2, 4, ZN.bark[2], 'leaf');
  outline(b); b.blit(px, 0, 0);
  return out;
}

/** The neck and head at a stage: 0 stretched on the ground asleep, STAGES - 1 up and looking left at you. */
function neckLine(s) {
  const t = s / (STAGES - 1); const e = t * t * (3 - 2 * t);
  const lerp = (a, c) => a + (c - a) * e;
  // shoulder, two bends, head
  return [[104, 58], [lerp(128, 122), lerp(62, 44)], [lerp(136, 128), lerp(74, 22)], [lerp(122, 114), lerp(80, 14)]];
}
const bez = (P, t) => { const u = 1 - t; return [0, 1].map((k) => u ** 3 * P[0][k] + 3 * u * u * t * P[1][k] + 3 * u * t * t * P[2][k] + t ** 3 * P[3][k]); };
export const headAt = (s) => neckLine(s)[3];
function paintNeck(s, eye) {
  const out = pixelBuffer(W, H); const b = new Buf(W, H, 2); const P = neckLine(s);
  const ball = (cx, cy, rx, ry, lay, tag = 'stone') => { for (let y = Math.floor(cy - ry); y <= cy + ry; y += 1) for (let x = Math.floor(cx - rx); x <= cx + rx; x += 1) { const u = (x + 0.5 - cx) / rx; const v = (y + 0.5 - cy) / ry; if (u * u + v * v > 1) continue; b.set(x, y, stone(-u * 0.6 - v * 0.7 + 0.15, lay, x, y), tag); } };
  for (let k = 0; k <= 70; k += 1) { const t = k / 70; const [x, y] = bez(P, t); const r = 12.5 - 7 * t; ball(x, y, r, r, k * 0.55, k < 16 ? 'base' : 'stone'); }
  const [hx, hy] = P[3];
  // the head: a long gentle muzzle, facing left, a brow, nostrils
  ball(hx - 1, hy - 1, 10, 7.4, 2); ball(hx - 9, hy + 1.6, 7.6, 5.4, 4); ball(hx - 1, hy - 5, 6, 3.6, 1);
  const X = Math.round(hx); const Y = Math.round(hy);
  if (eye === 0) { b.rect(X - 4, Y - 2, 6, 1, R[0], 'stone'); b.set(X - 5, Y - 3, R[0], 'stone'); b.set(X + 2, Y - 3, R[0], 'stone'); }
  else { b.rect(X - 4, Y - 4, 6, eye === 1 ? 2 : 4, '#ffd23a', 'eye'); b.rect(X - 2, Y - 4, 2, eye === 1 ? 2 : 4, '#2a1420', 'eye'); if (eye === 2) b.set(X - 3, Y - 4, '#fffbe0', 'eye'); b.rect(X - 4, Y - 5, 6, 1, R[2], 'stone'); b.rect(X - 3, Y - 7, 5, 1, R[3], 'stone'); }
  b.rect(X - 14, Y - 1, 2, 1, R[0], 'stone');
  for (let k = 0; k < 10; k += 1) b.set(X - 15 + k, Y + 4 + (k > 7 ? -1 : 0) + (k < 2 ? -1 : 0), R[0], 'stone'); // a mouth that always smiles a little
  outline(b); b.blit(out.px, 0, 0);
  return out;
}

let cache = null;
const art = () => {
  if (cache) return cache;
  const pic = (o) => { const c = document.createElement('canvas'); c.width = W; c.height = H; o.put(c.getContext('2d')); return c; };
  cache = { body: [0, 1].map((k) => pic(paintBody(k))), neck: Array.from({ length: STAGES }, (_, s) => [0, 1, 2].map((e) => (e === 0 && s > 5 ? null : pic(paintNeck(s, e))))) };
  cache.neck.forEach((n, s) => { n[0] ||= pic(paintNeck(s, 0)); });
  return cache;
};
const Z = ['###', '..#', '.#.', '#..', '###'];

/** Starts the giant on its canvas; returns step(now), to call every animation frame (it redraws about ten times a second). */
export function startGiant(canvas, host) {
  const ctx = canvas.getContext('2d'); const A = art(); let last = -1;
  const dot = (x, y, c, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  return (now) => {
    const f = Math.floor(now / 100); if (f === last) return; last = f;
    const since = now - Number(host?.dataset.wake || -1e9);
    const village = host?.closest?.('.village')?.classList; const show = !!village?.contains('show-on'); const lasting = !!village?.contains('linger-on');
    const on = show || (since > -100 && since < 7600);
    const lift = show ? 1 : on ? clamp(Math.min((since - 700) / 1500, (7300 - since) / 1500), 0, 1) : 0;
    const s = Math.round(lift * (STAGES - 1));
    const eye = !on ? (lasting ? 1 : 0) : f % 34 < 2 ? 0 : lift > 0.3 ? 2 : 1;
    const t = now / 1000; const breath = Math.sin(t * 1.5) > 0 ? 1 : 0;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(A.body[on ? 0 : breath], 0, 0);
    const sway = lift === 1 ? Math.round(Math.sin(t * 1.6) * 1.4) : 0;
    ctx.drawImage(A.neck[s][eye], sway, 0);
    const [hx, hy] = headAt(s);
    if (lift > 0 && lift < 1) for (let k = 0; k < 14; k += 1) { const q = (t * 1.7 + h2(k, 1, 3)) % 1; dot(108 + h2(k, 2, 3) * 26, hy + 8 + q * (84 - hy - 8), k % 3 ? R[6] : C[4], k % 4 ? 1 : 2, k % 4 ? 1 : 2); } // sand and pebbles rolling off
    if (!on) {
      // snoring: Zs drift up from its nose, a little dust blown along the ground
      for (let n = 0; n < 2; n += 1) { const q = (t / 3.6 + n / 2) % 1; if (q > 0.85) continue; const x = hx - 8 - q * 10 + Math.sin(q * 8) * 2; const y = hy - 10 - q * 26; Z.forEach((row, j) => { for (let i = 0; i < 3; i += 1) if (row[i] === '#') { dot(x + i + 1, y + j + 1, 'rgba(44,26,40,0.5)'); dot(x + i, y + j, '#fffaea'); } }); }
      if (breath) for (let k = 0; k < 4; k += 1) dot(hx - 18 - ((f + k * 3) % 10), hy + 3 + (k % 2), 'rgba(244,222,184,0.8)');
      // the canyon wren that sits on its nose, hopping up at each snore
      const bx = Math.round(hx - 3); const by = Math.round(hy - 12) - (breath && f % 10 < 3 ? 2 : 0);
      dot(bx, by, '#b0683e', 5, 3); dot(bx + 4, by - 1, '#7a4430'); dot(bx + 5, by - 2, '#7a4430'); dot(bx - 1, by - 1, '#fbf3e4', 3, 2); dot(bx - 1, by - 1, '#1e1418'); dot(bx - 3, by, '#3a2a30', 2, 1); dot(bx + 1, by + 3, '#3a2a30'); dot(bx + 3, by + 3, '#3a2a30');
    }
  };
}
