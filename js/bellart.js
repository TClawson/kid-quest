// The giant ship's bell on the far south beach of Buccaneer Bay, the pirate map's landmark, drawn for
// the village at one art pixel per village pixel (BELL.w x BELL.h). It is green with age and crusted
// with barnacles, and it hangs from three stone arms with stone suckers that come up out of the rock.
// A sculpture, surely.
//
// Resting, the bell only stirs a little in the wind, and now and then the tip of one stone arm gives
// the smallest twitch and freezes again. Tapped, it swings: rings of sound run off it, the barnacles
// open their eyes, the stone suckers glow the green of the deep and the tip rolls up like the arm of
// something alive. While the map's show plays it all keeps going.
//
// startBell() redraws the picture about fifteen times a second; village.js uses it for the landmark
// whose art is 'bell'. krakenshow.js paints the same bell into its first scene (paintBell).

import { bayer, clamp, h2, inEll, mix, vnoise, Buf, grid, pixelBuffer } from './pixelkit.js';
import { painted } from './oldmanart.js';
import { PR } from './pirateart.js';
import { Layer, arm, armPal, curve, through } from './krakenart.js';

export const BELL = { w: 84, h: 98 };
const W = BELL.w; const H = BELL.h;
const INK = PR.ink; const RK = PR.rock; const S = PR.sand; const GO = PR.gold;
const PIVOT = [41, 19]; // where the bell hangs from
const BRONZE = ['#3a2434', '#6a3e2c', '#9a662c', '#c8923a', '#ecc25c', '#fff0ae'];
const VERD = ['#1c4650', '#2c6c68', '#46988a', '#74c4a8', '#b4ecc8'];
const STONE = armPal(['#2e2a48', '#403a58', '#565070', '#706a86', '#8c869c', '#aaa6b4', '#cac6ca', '#e8e2da'], ['#3a3654', '#5a5474', '#827c92', '#aca8b4', '#d4d0d0'], INK);
const AWAKE = armPal(['#2e2a48', '#403a58', '#565070', '#706a86', '#8c869c', '#aaa6b4', '#cac6ca', '#e8e2da'], ['#0e6a6a', '#1ea48c', '#4ce0a8', '#a4ffcc', '#f0fff0'], INK);

const kept = new Map();
const keep = (key, make) => { let c = kept.get(key); if (!c) { c = make(); kept.set(key, c); } return c; };

// ---------- the bell ----------

const SIZE = 74;
const halfAt = (d) => (d < 5 ? 11 * Math.sqrt(Math.max(0, 1 - ((5 - d) / 5) ** 2)) : d < 25 ? 11 + (d - 5) * 0.13 : d < 36 ? 13.6 + ((d - 25) / 11) ** 1.7 * 7.4 : 21);
const BARN = [[-9, 30, 3], [-4, 33, 2.4], [-13, 35, 2.4], [8, 13, 2.6], [11, 17, 2], [13, 33, 2.8], [-8, 9, 2]]; // how far from its middle, down from its top, how big
/** The bell swung by `turn` (radians), its hanging point at the middle of the top (SIZE / 2, 6). awake: its barnacles look at you. */
const bellPic = (turn, awake) => keep(`bell|${turn}|${awake}`, () => {
  const c = Math.cos(-turn); const s = Math.sin(-turn);
  return painted(SIZE, 64, (X, Y) => {
    const dx = (X + 0.5 - SIZE / 2) / 1.13; const dy = (Y + 0.5 - 6) / 1.13; const x = dx * c - dy * s; const y = dx * s + dy * c; const d = bayer(X, Y) - 0.5;
    const loop = Math.hypot(x / 1.1, y - 1); if (loop < 5 && loop > 2.2 && y < 4.4) return BRONZE[clamp(Math.round(2.6 - x * 0.3 - y * 0.2 + d), 1, 4)]; // the loop it hangs by
    const q = y - 4; const hw = halfAt(q); if (q < 0 || q > 38 || Math.abs(x) > hw) {
      // the clapper under it, and its rope
      const cl = Math.hypot(x - turn * -16, y - 44); if (cl < 4 && q > 38) return BRONZE[clamp(Math.round(2.4 - (x + turn * 16) * 0.4 - (y - 44) * 0.3 + d), 0, 4)];
      return null;
    }
    const u = x / hw; const sag = Math.sqrt(Math.max(0, 1 - u * u)) * 1.8;
    for (const [bx, by, r] of BARN) { // barnacles: little stone volcanoes
      const e = Math.hypot(x - bx, (q - by) * 1.1); if (e > r + 0.7) continue; if (e > r) return '#5a4a5a';
      if (awake && r > 2.3) return e < 1.1 ? '#140a26' : e < 2.1 ? '#fffbe0' : '#b8b0a4'; if (e < r * 0.42) return '#4a3c50'; return e < r * 0.75 && x < bx ? '#fffbf0' : x < bx ? '#e8dcc8' : '#b0a49c';
    }
    const band = q - sag + 1.8; let l = 3.2 - (u + 0.42) * 1.9 - Math.max(0, Math.abs(u) - 0.8) * 3; if (u > -0.62 && u < -0.36) l += 1; // the shine down its side
    if ((band > 6.4 && band < 7.6) || (band > 26 && band < 27.4) || (band > 33 && band < 34)) l -= 1.7; if ((band > 7.6 && band < 8.6) || (band > 27.4 && band < 28.6)) l += 0.9;
    if (q > 36.4) l += u < 0.3 ? 0.8 : 0; // its lip
    // a skull cast into its side, worn smooth
    const sk = ['.sssss.', 'sssssss', 's..s..s', 's..s..s', 'sss.sss', '.sssss.', '.s.s.s.'][Math.floor(band - 12)]?.[Math.floor(x + 3.5)]; if (sk === 's') l += 1.2; else if (sk === '.' && band < 17) l -= 1.1;
    const old = vnoise(x + 40, q * 0.8, 6, 5) * 0.62 + vnoise(x, q, 3, 9) * 0.22 + (q / 38) * 0.32 + (band > 6 && band < 8 ? 0.12 : 0) - (Math.hypot(x, band - 16) < 7 ? 0.3 : 0);
    return old > 0.66 ? VERD[clamp(Math.round(l * 0.8 + d * 0.9), 0, 4)] : BRONZE[clamp(Math.round(l + d * 0.9), 0, 5)];
  }, INK);
});

// ---------- the rock and the stone arms ----------

/** The rock the arms grow out of, with sand, shells and weed round it (front: only what lies in front of the arms). */
const rockPic = (front) => keep(`rock|${front}`, () => {
  const out = pixelBuffer(W, H);
  if (!front) for (let y = 78; y < H; y += 1) for (let x = 0; x < W; x += 1) if (inEll(x, y, 44, 91, 41, 7) && bayer(x, y) < 0.7) out.px(x, y, 'rgba(60,40,80,0.24)');
  const b = new Buf(W, H, 1);
  const stone = (cx, cy, rx, ry, n) => b.fill(Math.floor(cx - rx), Math.floor(cy - ry), Math.ceil(rx * 2 + 1), Math.ceil(ry * 2 + 1), (x, y) => {
    const u = (x + 0.5 - cx) / rx; const v = (y + 0.5 - cy) / ry; if (u * u + v * v + (vnoise(x, y, 5, n) - 0.5) * 0.3 > 1) return null;
    if (v < -0.35 && vnoise(x, y, 4, n + 7) > 0.5) return PR.grass[clamp(Math.round(3.6 - u - v + (bayer(x, y) - 0.5)), 2, 5)]; // moss on its top
    return RK[clamp(Math.round(3.3 - u * 1.1 - v * 1.7 + (h2(x, y, n) < 0.1 ? -1 : 0) + (bayer(x, y) - 0.5) * 0.8), 0, 6)];
  }, 'rock');
  if (!front) { stone(43, 85, 30, 8, 3); } else {
    stone(15, 90, 11, 5.4, 11); stone(70, 90, 11, 5.4, 12); stone(43, 92.5, 15, 3.6, 13); stone(29, 93, 5, 3, 14); stone(58, 93, 5, 3, 15);
    grid((x, y, c) => b.set(x, y, c, 'shell'), 33, 89, ['..p..', '.pPp.', 'pPpPp', '.www.'], { p: '#ea8a7a', P: '#ffd0b8', w: '#fff6dc' });
    grid((x, y, c) => b.set(x, y, c, 'shell'), 50, 91, ['.oo.', 'oOod', '.dd.'], { o: GO[2], O: GO[4], d: GO[1] }); // a gold coin that somebody lost
  }
  b.outline((t, side) => (side === 'bottom' ? INK : t === 'shell' ? '#8a4a4a' : side === 'right' ? RK[0] : RK[1]));
  b.blit(out.px, 0, 0);
  if (front) for (let x = 3; x < W - 3; x += 1) { const y = 95 + Math.round(Math.sin(x * 0.7) * 0.8); if (h2(x, 1, 8) < 0.72) out.px(x, y, S[h2(x, 2, 8) < 0.5 ? 3 : 5], 1, 1 + (x % 2)); } // sand blown up against it
  const c = document.createElement('canvas'); c.width = W; c.height = H; out.put(c.getContext('2d')); return c;
});
let layers = null;
/** The arms: the one behind, whose tip is free (roll: how far it is rolled up), and the two that hold the bell. */
function arms(ctx, x, y, roll, glow) {
  const key = `${roll.toFixed(2)}|${glow}`; layers ||= { back: new Layer(W, H), front: new Layer(W, H) };
  if (layers.key !== key) {
    layers.key = key; layers.back.clear(); layers.front.clear(); const pal = glow ? AWAKE : STONE;
    arm(layers.back, curve({ x: 50, y: 88, a: -1.2, len: 104, bend: -0.62, curl: 5 + roll * 2.4, roll: 0.6 - roll * 0.06 }), 6.6, 1.3, { pal });
    arm(layers.front, through([[16, 91], [8, 72], [7, 44], [15, 20], [31, 8], [45, 8], [50, 16], [44, 22], [38, 19]]), 7.2, 2, { pal });
    arm(layers.front, through([[70, 91], [79, 74], [78, 54], [70, 40], [60, 33], [54, 37], [57, 43]]), 6.8, 1.8, { pal, side: -1 });
  }
  layers.back.put(ctx, x, y); return () => layers.front.put(ctx, x, y);
}

/** The whole landmark with its corner at (X, Y): swing (radians), roll 0..1 (the free tip), awake; rope: how far its rope is pulled [dx, dy]. */
export function paintBell(ctx, X, Y, { swing = 0, roll = 0, awake = false, rope = [0, 0] } = {}) {
  ctx.drawImage(rockPic(false), X, Y); const front = arms(ctx, X, Y, roll, awake);
  const q = Math.round(swing * 20) / 20; ctx.drawImage(bellPic(q, awake), X + PIVOT[0] - SIZE / 2, Y + PIVOT[1] - 6);
  // the rope from its clapper
  const x0 = X + PIVOT[0] - Math.sin(q) * 48; const y0 = Y + PIVOT[1] + Math.cos(q) * 52; const x1 = x0 + rope[0] - q * 4; const y1 = Y + 85 + rope[1];
  const n = Math.ceil(Math.max(2, Math.hypot(x1 - x0, y1 - y0))); for (let i = 0; i <= n; i += 1) { const x = Math.round(x0 + ((x1 - x0) * i) / n + Math.sin((i / n) * Math.PI) * (rope[0] ? 0 : 1.4)); const y = Math.round(y0 + ((y1 - y0) * i) / n); ctx.fillStyle = INK; ctx.fillRect(x - 1, y, 4, 1); ctx.fillStyle = i % 3 ? '#f0d8a4' : '#b88a5c'; ctx.fillRect(x, y, 2, 1); }
  ctx.fillStyle = INK; ctx.fillRect(Math.round(x1) - 2, Math.round(y1), 6, 5); ctx.fillStyle = PR.red[3]; ctx.fillRect(Math.round(x1) - 1, Math.round(y1), 4, 4); ctx.fillStyle = PR.red[4]; ctx.fillRect(Math.round(x1) - 1, Math.round(y1), 2, 1);
  front(); ctx.drawImage(rockPic(true), X, Y);
  return [x1, y1];
}

/** How far the bell swings, `k` seconds after the tap. */
const swingAt = (k) => Math.sin(k * 4.6) * 0.42 * Math.min(1, k * 4) * Math.exp(-Math.max(0, k - 1.6) * 0.5);

/**
 * Starts the bell on its canvas. Returns step(now), to call every animation frame.
 * host.dataset.wake (a performance.now() time) wakes it for a while; while the map's show plays (the
 * village has .show-on) it keeps going.
 */
export function startBell(canvas, host) {
  const ctx = canvas.getContext('2d');
  let last = -1;
  return (now) => {
    const f = Math.floor(now / 66);
    if (f === last) return;
    last = f;
    const t = now / 1000;
    const show = !!host?.closest?.('.village')?.classList.contains('show-on');
    const k = show ? (now % 7200) / 1000 : (now - Number(host?.dataset.wake || -1e9)) / 1000;
    const on = k >= 0 && k < 7.2;
    // at rest a twitch of the tip every nine seconds, quick and then dead still again
    const w = t % 9; const twitch = w > 6 && w < 6.9 ? Math.sin(((w - 6) / 0.9) * Math.PI) * 0.35 : 0;
    const roll = on ? 0.5 - 0.5 * Math.cos(Math.min(k, 7.2 - k) * 2.6) : twitch;
    const swing = on ? swingAt(k) : Math.sin(t * 1.1) * 0.03;
    ctx.clearRect(0, 0, W, H);
    paintBell(ctx, 0, 0, { swing, roll: Math.round(roll * 12) / 12, awake: on && k > 0.5 && k < 6.6 });
    if (on) for (let n = 0; n < 3; n += 1) { // the sound of it, running off in rings
      const q = (k * 0.9 - n / 3 + 3) % 1; if (k * 0.9 < n / 3 || k > 5.4) continue; ctx.fillStyle = `rgba(255,240,176,${((1 - q) * 0.9).toFixed(2)})`; const r = 20 + q * 26;
      for (let a = 0; a < 56; a += 1) { const g = (a / 56) * Math.PI * 2; if (Math.abs(Math.sin(g)) > 0.62 || a % 4 === 3) continue; ctx.fillRect(Math.round(PIVOT[0] + Math.cos(g) * r), Math.round(PIVOT[1] + 24 + Math.sin(g) * r), 1, 1); }
    }
    if (on && k < 1.4) for (let i = 0; i < 9; i += 1) { const q = k * 1.4 + h2(i, 1, 2) * 0.5; if (q > 1) continue; ctx.fillStyle = mix(RK[4], RK[6], h2(i, 3, 2)); ctx.fillRect(Math.round(8 + h2(i, 2, 2) * 68), Math.round(12 + h2(i, 4, 2) * 30 + q * q * 40), 1 + (i % 2), 1); } // dust off the stone
  };
}
