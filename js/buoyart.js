// The great striped buoy at the southern end of the road, the Florida Keys' landmark, drawn for the
// village at one art pixel per village pixel (BUOY.w x BUOY.h). It looks a lot like the famous one in
// Key West... and a lot like a giant's fishing bobber. It stands in a round tide pool, with one of
// Hemingway's six-toed cats asleep on top.
//
// Resting, the cat breathes and flicks its tail and the pool glints. Tapped, something down there
// takes a nibble: the buoy twitches, twitches again, and is yanked right under with the cat on it,
// eyes like saucers; then it pops up, the cat goes flying, lands back on top all fluffed up, and a
// shark looks out of the pool to see what it caught. While the map's show plays it all keeps going.
//
// startBuoy() redraws the picture about fifteen times a second; village.js uses it for the landmark
// whose art is 'buoy'.

import { bayer, Buf, inEll, pixelBuffer, clamp, h2, vnoise } from './pixelkit.js';
import { KY } from './keysart.js';

export const BUOY = { w: 84, h: 112 };
const W = BUOY.w; const H = BUOY.h;
const INK = KY.ink; const S = KY.sand; const Q = KY.sea;
const CX = 42; // the buoy's middle
const POOL = { x: 42, y: 97, rx: 32, ry: 9.5 };
const TOP = 20; // the row its flat top sits on, at rest
const LEN = 78; // how tall it is, down to where it goes into the water

const RED = ['#6e2038', '#a02c40', '#cc3e44', '#e8604e', '#ff8a6a'];
const BLACK = ['#1c1830', '#2c2640', '#403a58', '#5c5678', '#807a9c'];
const YELLOW = ['#a06a24', '#d0942c', '#f0bc3c', '#ffd85a', '#fff0a0'];

// a little 3 x 5 alphabet for what is painted on it
const FONT = {
  S: '.##|#..|.#.|..#|##.', O: '###|#.#|#.#|#.#|###', U: '#.#|#.#|#.#|#.#|###', T: '###|.#.|.#.|.#.|.#.', H: '#.#|#.#|###|#.#|#.#', E: '###|#..|##.|#..|###', R: '##.|#.#|##.|#.#|#.#',
  N: '##.|#.#|#.#|#.#|#.#', M: '#.#|###|###|#.#|#.#', P: '##.|#.#|##.|#..|#..', I: '#|#|#|#|#', L: '#..|#..|#..|#..|###', C: '###|#..|#..|#..|###', B: '##.|#.#|##.|#.#|##.', A: '.#.|#.#|###|#.#|#.#', 9: '###|#.#|###|..#|..#', 0: '###|#.#|#.#|#.#|###',
};
const wide = (text) => [...text].reduce((n, c) => n + (FONT[c] ? FONT[c].split('|')[0].length + 1 : 2), -1);
function letters(put, text, x0, y0, c) {
  let x = x0;
  for (const ch of text) {
    const g = FONT[ch]?.split('|');
    if (g) g.forEach((r, y) => [...r].forEach((k, i) => { if (k === '#') put(x + i, y0 + y, c); }));
    x += g ? g[0].length + 1 : 2;
  }
}

/** Half its width, so many rows down from its top: a flat cap, sloping shoulders, a long drum, a wider foot. */
const halfAt = (y) => (y < 5 ? 11 : y < 9 ? 11 + (y - 5) * 0.6 : y < 22 ? 13.4 + (y - 9) * 0.66 : y < 66 ? 22 : Math.min(25, 22 + (y - 66) * 1.2));
const bandAt = (y) => (y < 9 ? RED : y < 23 ? BLACK : y < 41 ? BLACK : y < 45 ? RED : y < 62 ? YELLOW : y < 66 ? BLACK : RED);

function buoySprite() {
  const b = new Buf(56, LEN, 2);
  const cx = 28;
  for (let y = 0; y < LEN; y += 1) {
    const hw = halfAt(y);
    for (let x = Math.ceil(cx - hw); x < cx + hw; x += 1) {
      const u = (x + 0.5 - cx) / hw; // -1 at the left, 1 at the right
      // the bands curve down in front, as they do round a barrel
      const sag = Math.sqrt(Math.max(0, 1 - u * u)) * 2.6;
      const P = bandAt(y - sag + 2.6);
      let l = 2.1 - (u + 0.35) * 1.5 - Math.max(0, Math.abs(u) - 0.8) * 3;
      if (u > -0.62 && u < -0.42) l += 1.1; // the long shine down its side
      if (vnoise(x, y, 5, 3) > 0.74) l -= 0.5; // salt and years
      if (y > LEN - 9) l -= 0.5;
      b.set(x, y, P[clamp(Math.round(l + (bayer(x, y) - 0.5) * 0.9), 0, 4)], 'buoy');
    }
  }
  // its flat top, seen a little from above
  for (let y = -2; y < 3; y += 1) for (let x = cx - 12; x <= cx + 12; x += 1) if (inEll(x, y, cx, 0.6, 11, 2.7)) b.set(x, y, y < 0 ? RED[4] : RED[3], 'buoy');
  // what is painted on it
  const say = (text, y, c) => { const x0 = Math.round(cx - wide(text) / 2) + 1; letters((x, yy, col) => { const u = (x + 0.5 - cx) / 22; b.set(x, yy + Math.round(Math.sqrt(Math.max(0, 1 - u * u)) * 2.6 - 1), col, 'buoy'); }, text, x0, y, c); };
  say('90 MILES', 24, '#fff6dc'); say('TO CUBA', 31, '#fff6dc');
  say('SOUTHERN', 45, '#3a1e3a'); say('MOST POINT', 52, '#3a1e3a');
  // a few rust runs and barnacles near the water
  for (let i = 0; i < 16; i += 1) { const x = cx - 20 + Math.floor(h2(i, 1, 7) * 40); const y = 68 + Math.floor(h2(i, 2, 7) * 7); b.set(x, y, KY.white[2], 'buoy'); b.set(x + 1, y, KY.white[0], 'buoy'); }
  b.outline((t, side) => (side === 'bottom' ? null : side === 'right' ? INK : '#3c2a4c'));
  const out = pixelBuffer(60, LEN + 4);
  b.blit(out.px, 2, 3);
  const c = document.createElement('canvas'); c.width = 60; c.height = LEN + 4;
  out.put(c.getContext('2d'));
  return c;
}

/** The pool and the ring of coral stones round it: the part behind the buoy, and the part in front. */
function poolSprites() {
  const back = pixelBuffer(W, H); const front = pixelBuffer(W, H);
  // its soft shade on the grass
  for (let y = 86; y < H; y += 1) for (let x = 0; x < W; x += 1) if (inEll(x, y, POOL.x + 2, POOL.y + 4, 39, 11) && bayer(x, y) < 0.7) back.px(x, y, 'rgba(30,60,60,0.2)');
  for (let y = 84; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const e = ((x + 0.5 - POOL.x) / POOL.rx) ** 2 + ((y + 0.5 - POOL.y) / POOL.ry) ** 2;
    if (e > 1) continue;
    const v = 5.4 - (1 - e) * 5 + (y - POOL.y) * 0.08 + (bayer(x, y) - 0.5);
    back.px(x, y, Q[clamp(Math.round(v), 0, 6)]);
  }
  // the stones, back row first, then the front row on its own picture
  const N = 22;
  for (const half of [0, 1]) for (let i = 0; i < N; i += 1) {
    const a = (i / N) * Math.PI * 2 + 0.1;
    const inFront = Math.sin(a) > 0.12;
    if (inFront !== Boolean(half)) continue;
    const x = POOL.x + Math.cos(a) * (POOL.rx + 1.5); const y = POOL.y + Math.sin(a) * (POOL.ry + 1.2);
    const rx = 4.2 + h2(i, 5, 3) * 1.4; const ry = 3 + h2(i, 6, 3) * 0.8;
    const b = new Buf(12, 9, 2);
    b.fill(0, 0, 12, 9, (xx, yy) => {
      if (!inEll(xx, yy, 6, 4.5, rx, ry)) return null;
      const l = 4 - ((xx - 6) / rx) * 0.8 - ((yy - 4.5) / ry) * 1.6 + (h2(xx + i * 9, yy, 9) < 0.14 ? -1 : 0);
      return S[clamp(Math.round(l + (bayer(xx, yy) - 0.5) * 0.6), 1, 6)];
    }, 'stone');
    b.outline((t, side) => (side === 'bottom' ? INK : side === 'right' ? '#6e5a72' : S[0]));
    b.blit((inFront ? front : back).px, Math.round(x - 6), Math.round(y - 4.5));
  }
  return [back, front].map((p) => { const c = document.createElement('canvas'); c.width = W; c.height = H; p.put(c.getContext('2d')); return c; });
}

// ---------- the cat: an orange six-toed one ----------
const CAT_PAL = { K: '#4a2430', o: '#e08a3c', O: '#f8b458', d: '#b0602e', w: '#fff4e0', p: '#ff9aa8', e: '#ffffff', E: '#241830', g: '#8ad060' };
const CAT = {
  // curled up asleep
  sleep: [
    '...K..K........',
    '..KoKKoK.KKKK..',
    '..KooooKKOOdOK.',
    '..KdKoKdOOdOOoK',
    '.KKwwwwoodOOdoK',
    'KoddoowwooooooK',
    '.KKKKKKKKKKKKK.',
  ],
  // sat bolt upright, eyes like saucers
  shock: [
    '..K....K....',
    '.KoK..KoK...',
    '.KooKKooK...',
    'KoeeooeeoK..',
    'KoeEooEeoK..',
    'KoeeooeeoK..',
    '.KowppwoK.KK',
    '..KwKKwK.KoK',
    '..KooooK.KoK',
    '.KowwwwoKdoK',
    '.KowwwwooooK',
    'KwwKwwKwwoK.',
    '.KKKKKKKKK..',
  ],
  // flying, legs out like a star, tail like a brush
  fly: [
    'K.....K..K.....K',
    'KwK...KoKoK..KwK',
    '.KoK.KoooooKKoK.',
    '..KoKoeeoeeKoK..',
    '...KooeEoEeoK...',
    '...KoooppoooK...',
    '..KoodoKKodooK..',
    '.KoKKoooooKKoK..',
    'KwK..KoKKoK.KwK.',
    'K....KwK.KoK..K.',
    '......K..KooK...',
    '..........KooK..',
    '...........KK...',
  ],
  // back on its perch, puffed up to twice its size
  puff: [
    '..K.K..K.K..K',
    '.KoKoKKoKoKKo',
    '.KooooooooKoo',
    'KooeeooeeooKo',
    'KooEeooEeooKo',
    '.KoowppwooKoo',
    'KooowKKwooooK',
    '.KoowwwwoooK.',
    'KooowwwwoooK.',
    '.KwwowwowwK..',
    '..KKKKKKKK...',
  ],
};
// a shark having a look (front on), and its fin
const SHARK = [
  '........KK........',
  '.......KccK.......',
  '......KcccbK......',
  '....KKcccccbKK....',
  '...KccccccccbbK...',
  '..KcwwKccccwwKbK..',
  '..KcwEKccccwEKbK..',
  '..KccccccccccbbK..',
  '..KwwwwwwwwwwwbK..',
  '..KwKtKtKtKtKwbK..',
  '...KwtttttttwwK...',
  '....KwwwwwwwwK....',
];
const SHARK_PAL = { K: '#26304e', c: '#8aa4c0', b: '#64809e', w: '#f0f6fa', E: '#1a1830', t: '#ffffff' };

const rowsOn = (ctx, rows, X, Y, pal, stop = Infinity) => rows.forEach((r, y) => { if (Y + y < stop) for (let x = 0; x < r.length; x += 1) { const c = pal[r[x]]; if (c) { ctx.fillStyle = c; ctx.fillRect(Math.round(X + x), Math.round(Y + y), 1, 1); } } });

let cache = null;
const art = () => { if (!cache) { const [back, front] = poolSprites(); cache = { back, front, buoy: buoySprite() }; } return cache; };

/** How far under the buoy is, `k` seconds after the nibble (map pixels; below 0 it is up out of the water). */
function sink(k) {
  if (k < 0 || k > 7.2) return null;
  if (k < 0.35) return Math.sin((k / 0.35) * Math.PI) * 4; // a nibble
  if (k < 0.8) return 0;
  if (k < 1.1) return Math.sin(((k - 0.8) / 0.3) * Math.PI) * 6; // another
  if (k < 1.5) return 0;
  if (k < 1.8) return ((k - 1.5) / 0.3) ** 2 * 56; // and GULP
  if (k < 2.9) return 56 + Math.sin(k * 26) * 2;
  if (k < 3.15) return 56 - ((k - 2.9) / 0.25) * 68; // up it pops
  const b = k - 3.15;
  return -12 * Math.exp(-b * 1.3) * Math.cos(b * 7.4);
}

/**
 * Starts the buoy on its canvas. Returns step(now), to call every animation frame.
 * host.dataset.wake (a performance.now() time) wakes it for a while; while the map's show plays (the
 * village has .show-on) it keeps going.
 */
export function startBuoy(canvas, host) {
  const ctx = canvas.getContext('2d');
  const A = art();
  let last = -1; let drops = []; let was = 0;
  return (now) => {
    const f = Math.floor(now / 66);
    if (f === last) return;
    last = f;
    const t = now / 1000;
    const show = !!host?.closest?.('.village')?.classList.contains('show-on');
    const k = show ? (now % 7600) / 1000 : (now - Number(host?.dataset.wake || -1e9)) / 1000;
    const on = k >= 0 && k < 7.2;
    const s = on ? sink(k) : Math.sin(t * 1.4) * 0.8;
    const lean = on && k > 3.1 ? Math.sin((k - 3.1) * 7) * 3 * Math.exp(-(k - 3.1) * 0.9) : on && k < 3 ? 0 : Math.sin(t * 0.9) * 0.6;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(A.back, 0, 0);
    // rings on the pool, quicker while something is going on
    const speed = on ? 1.6 : 0.35;
    for (let n = 0; n < 2; n += 1) {
      const p = (t * speed + n / 2) % 1;
      ctx.fillStyle = `rgba(236,255,250,${((1 - p) * 0.8).toFixed(2)})`;
      const rx = 23 + p * 8; const ry = 6 + p * 2.6;
      for (let a = 0; a < 44; a += 1) { const q = (a / 44) * Math.PI * 2; if ((a + n * 3) % 5 < 3) ctx.fillRect(Math.round(CX + Math.cos(q) * rx), Math.round(POOL.y + Math.sin(q) * ry), 1, 1); }
    }
    // the buoy, down to the water line: rows lower down lean less
    const y0 = Math.round(TOP + s);
    const water = (x) => POOL.y + 1 + Math.sqrt(Math.max(0, 1 - ((x - CX) / 26) ** 2)) * 3.4;
    for (let y = 0; y < A.buoy.height; y += 1) {
      const yy = y0 - 3 + y;
      if (yy > POOL.y + 5) break;
      const dx = Math.round(CX - 30 + lean * (1 - y / LEN));
      // where the water curves round it
      const half = yy <= POOL.y + 1 ? 30 : Math.sqrt(Math.max(0, 1 - ((yy - POOL.y - 1) / 3.4) ** 2)) * 26;
      if (half <= 0) break;
      ctx.drawImage(A.buoy, Math.round(30 - half), y, Math.round(half * 2), 1, dx + Math.round(30 - half), yy, Math.round(half * 2), 1);
    }
    ctx.fillStyle = 'rgba(240,255,250,0.85)';
    if (s < 50) for (let x = -25; x <= 25; x += 1) if ((x * 3 + f) % 7 < 5) ctx.fillRect(CX + x, Math.round(water(CX + x)), 1, 1);
    // the cat
    const perch = TOP + s;
    const cx = CX + lean;
    if (!on || k < 0.85) {
      const breathe = Math.sin(t * 2) > 0.3 ? 0 : 1;
      const y = perch - 6;
      rowsOn(ctx, CAT.sleep.slice(0, 3), cx - 8, y + (breathe ? 0 : -0.4), CAT_PAL); rowsOn(ctx, CAT.sleep.slice(3), cx - 8, y + 3, CAT_PAL);
      if (Math.floor(t * 1.5) % 5 === 0) { ctx.fillStyle = CAT_PAL.o; ctx.fillRect(Math.round(cx + 7), Math.round(y + 3), 2, 1); ctx.fillStyle = CAT_PAL.w; ctx.fillRect(Math.round(cx + 9), Math.round(y + 2), 1, 1); }
      // z's drift up
      const p = (t / 2.4) % 1;
      if (!on) { ctx.fillStyle = `rgba(255,255,255,${(1 - p).toFixed(2)})`; const zx = Math.round(cx - 7 - p * 5 + Math.sin(t * 3)); const zy = Math.round(y - 3 - p * 10); ctx.fillRect(zx, zy, 3, 1); ctx.fillRect(zx + 1, zy + 1, 1, 1); ctx.fillRect(zx, zy + 2, 3, 1); }
    } else if (k < 2.95) rowsOn(ctx, CAT.shock, cx - 6 + (k > 1.8 ? (f % 2) : 0), perch - 12, CAT_PAL, water(CX));
    else if (k < 4.15) { // up it goes, and down again
      const u = (k - 2.95) / 1.2;
      rowsOn(ctx, CAT.fly, cx - 8 + Math.sin(u * 9) * 3, Math.max(0, perch - 12 - Math.sin(u * Math.PI) * 26), CAT_PAL);
    } else rowsOn(ctx, CAT.puff, cx - 6 + (k < 5.6 ? f % 2 : 0), perch - 10, CAT_PAL);
    // splashes when it goes under and when it pops up
    if (on && ((was < 1.75 && k >= 1.75) || (was < 3 && k >= 3))) {
      for (let i = 0; i < 26; i += 1) { const a = -Math.PI * (0.12 + Math.random() * 0.76); const v = 26 + Math.random() * 44; drops.push({ x: CX + (Math.random() - 0.5) * 30, y: POOL.y, vx: Math.cos(a) * v * 0.8, vy: Math.sin(a) * v, c: i % 3 ? Q[6] : '#ffffff' }); }
    }
    was = on ? k : 0;
    drops = drops.filter((d) => { d.x += d.vx * 0.066; d.y += d.vy * 0.066; d.vy += 130 * 0.066; ctx.fillStyle = d.c; ctx.fillRect(Math.round(d.x), Math.round(d.y), 1, 2); return d.y < POOL.y + 6; });
    // the one that did it has a look
    if (on && k > 4.5 && k < 6.9) {
      const up = clamp(Math.min((k - 4.5) / 0.3, (6.9 - k) / 0.3), 0, 1);
      const line = POOL.y + 6;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, line); ctx.clip();
      const X = 12 + (k > 5.6 ? 1 : 0);
      rowsOn(ctx, SHARK, X, line - Math.round(11 * up), SHARK_PAL);
      if (k > 5.7 && k < 6.1) { ctx.fillStyle = SHARK_PAL.c; ctx.fillRect(X + 11, line - Math.round(11 * up) + 5, 2, 2); ctx.fillStyle = SHARK_PAL.K; ctx.fillRect(X + 11, line - Math.round(11 * up) + 6, 2, 1); } // a wink
      ctx.restore();
      ctx.fillStyle = '#ffffff'; for (let x = 12; x < 32; x += 1) if ((x + f) % 4) ctx.fillRect(x, line, 1, 1);
    }
    ctx.drawImage(A.front, 0, 0);
  };
}
