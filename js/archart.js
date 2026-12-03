// The red rock arch, the Wild West's landmark, drawn for the village at one art pixel per village
// pixel (ARCH.w x ARCH.h): a tall natural arch of red sandstone (like Delicate Arch), its cap
// rock pale and its legs deep orange-red, standing on the rim of a smooth slickrock bowl with a
// rain pothole, a trail cairn, a sage bush, a prickly pear and a collared lizard on a warm ledge.
//
// Resting, the lizard does its push-ups, heat shimmers off the rock, a hawk circles far off and
// now and then a tumbleweed rolls by. Tapped, the sun sets right through the arch (the far blue
// mountains show in it) and lights the rock glowing orange; a coyote pops up on top and howls,
// "AWOOO", the canyon howls back, the coyote looks round puzzled, a tumbleweed rolls past in the
// silence, and it tries again. While the map's show plays it all keeps going.
//
// The still parts are painted once into ImageData and canvases; startArch() redraws the moving
// parts about ten times a second. village.js uses it for the landmark whose art is 'arch'.

import { mix, h2, vnoise, bayer, Buf, grid, inEll, pixelBuffer, clamp } from './pixelkit.js';
import { WW } from './westart.js';

export const ARCH = { w: 124, h: 110 };
const W = ARCH.w; const H = ARCH.h;
const R = WW.red; // mesa rock, dark to light
const INK = WW.ink;
const CAP = ['#a65a4c', '#c4785e', '#dc9a76', '#ecb890', '#f6d2aa', '#fde8c8']; // the pale cap rock
const BASE = ['#4a1e2c', '#6a2a32', '#8a3a3a', '#a64e44', '#bc6450']; // the dark soft band at its feet
const SL = ['#763840', '#9c5258', '#c07264', '#d8947a', '#eab290', '#f6ceaa', '#fde6c8']; // slickrock, pinker than the sand
const SKY = ['#4e3482', '#7a3c8c', '#b44a86', '#e2647a', '#f88c5c', '#ffb85c', '#ffe08c'];
const FAR = ['#3e3266', '#55468a', '#7464a8', '#e8e4f6']; // the far mountains through the arch
const GLOW = '#ff9038';
const SAGE = WW.sage; const CA = WW.cactus;

// ---------- the shape ----------

const wob = (v, a, b) => Math.sin(v / a) * b;
/** The top of the span (and the shoulders), row by column: highest left of the middle, a long slope down to the thin right leg. */
const topY = (x) => (x < 30 ? 27 + 21 * ((x - 30) / 24) ** 2 : 27 + 13 * ((x - 30) / 32) ** 2) + wob(x, 3.1, 1.1) + wob(x + 5, 1.7, 0.5);
/** The outer edge of the left leg (thick, leaning out at its foot), and of the thin right leg. */
const legL = (y) => 15 - 0.1 * (y - 38) + wob(y, 4.2, 0.9);
const legR = (y) => (y < 50 ? 63 - (y - 40) * 0.2 : y < 80 ? 61 - (y - 50) * 0.2 : 55 + (y - 80) * 0.42) + wob(y, 3.6, 0.6);
/** The hole: a tall rounded window, the right leg pinched at its ankle. */
function inOpen(x, y) {
  if (y < 45) return false;
  const hw = y < 58 ? 13 * Math.sqrt((y - 44) / 14) : 13 + (y - 58) * 0.05;
  const c = 37 + (y - 45) * 0.05;
  const ankle = y > 70 && y < 90 ? 1.4 * Math.sin((Math.PI * (y - 70)) / 20) : 0;
  return x + 0.5 > c - hw && x + 0.5 < c + hw + ankle;
}
const inArch = (x, y) => y >= topY(x) && y <= 94 && x + 0.5 >= legL(y) && x + 0.5 <= legR(y) && !inOpen(x, y) && y >= 26;
/** The slickrock: a broad smooth dome under the arch, and a lower ledge running off to the right. */
const domeTop = (x) => 83 + 15 * ((x - 42) / 52) ** 2;
const inDome = (x, y) => x >= 4 && x <= 96 && y >= domeTop(x) && y <= 104 - 4 * ((x - 50) / 50) ** 4;
const inLedge = (x, y) => inEll(x, y, 100, 98, 21, 7.5) && y <= 104;
const inSlick = (x, y) => inDome(x, y) || inLedge(x, y);
const POTHOLE = { x: 69, y: 91.5, rx: 4.6, ry: 1.7 };
const LIZ = { x: 92, y: 87 }; // the lizard's corner (it faces left, along the ledge)
const COY = { x: 27, foot: 27 }; // the coyote's corner and the row its feet stand on

// ---------- the still parts ----------

function paintBack() {
  const out = pixelBuffer(W, H);
  const { px } = out;
  // its shadow on the sand
  for (let y = 98; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const e = Math.min(((x + 0.5 - 56) / 56) ** 2 + ((y + 0.5 - 104) / 5) ** 2, ((x + 0.5 - 104) / 20) ** 2 + ((y + 0.5 - 104) / 4) ** 2);
    if (e < 1 && bayer(x, y) < 0.8) px(x, y, `rgba(70,28,40,${e < 0.5 ? 0.24 : 0.13})`);
  }
  const b = new Buf(W, H, 2);
  const lvl = (ramp, l, x, y, mid) => ramp[clamp(Math.round(mid + l + (bayer(x, y) - 0.5) * 0.9), 0, ramp.length - 1)];

  // the slickrock, the dome first: a lit top, a rounder front face swirled with cross-bedding
  for (let y = 80; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    if (!inSlick(x, y)) continue;
    const dome = inDome(x, y);
    const top = dome ? domeTop(x) : 98 - 7.5 * Math.sqrt(Math.max(0, 1 - ((x + 0.5 - 100) / 21) ** 2));
    const d = y - top; // rows down from its top
    let l = d < 1.5 ? 1.4 : d < 4 ? 0.7 : d < 8 ? 0 : -0.8;
    l -= (x - (dome ? 30 : 92)) * 0.012;
    // cross-bedding: thin curved lines sweeping down the face
    const swirl = (x * 0.45 + (y - 88) ** 2 * 0.12 + wob(x, 6, 1.5)) % 7;
    if (d > 3 && swirl < 0.9) l -= 0.9;
    if (vnoise(x, y, 5, 4) > 0.72) l += 0.5;
    // the arch's shadow, falling right and down onto the rock at its feet
    if (inArch(x - 3, y - 2)) l -= 1.1;
    b.set(x, y, lvl(SL, l, x, y, 3), 'slick');
  }
  // the rain pothole on the dome: a little pool of sky
  for (let y = 88; y < 95; y += 1) for (let x = 62; x < 77; x += 1) {
    if (!inEll(x, y, POTHOLE.x, POTHOLE.y, POTHOLE.rx, POTHOLE.ry)) continue;
    const rim = !inEll(x, y - 1, POTHOLE.x, POTHOLE.y, POTHOLE.rx, POTHOLE.ry);
    b.set(x, y, rim ? SL[1] : (x + y) % 5 === 0 ? WW.pool[5] : y < POTHOLE.y ? WW.pool[3] : WW.pool[2], 'pool');
  }

  // the arch
  const archPx = [];
  for (let y = 24; y <= 94; y += 1) {
    // the runs of rock across this row (one across the span, two through the legs)
    let x = 0;
    while (x < W) {
      if (!inArch(x, y)) { x += 1; continue; }
      let e = x; while (e + 1 < W && inArch(e + 1, y)) e += 1;
      for (let xx = x; xx <= e; xx += 1) {
        const u = e > x ? (xx - x) / (e - x) : 0.5; // 0 at the lit left side of the run, 1 at the shaded right
        let l = 0.9 - u * 1.9;
        const fromTop = y - topY(xx);
        if (fromTop < 1.2) l += 1.6; // its top, catching the sun
        else if (fromTop < 3) l += 0.6;
        // under the span, over the hole: in its own shadow
        if (inOpen(xx, y + 1) || inOpen(xx, y + 2)) l -= 1.3;
        // the inside of each leg: the right leg's inner side faces the light, the left's is shaded
        if (inOpen(xx - 1, y) || inOpen(xx - 2, y)) l += 0.7;
        if (inOpen(xx + 1, y)) l -= 0.6;
        // bedding: faint wavy lines across, and dark desert varnish streaked down from the top
        if ((y + wob(xx, 7, 1.4) + 400) % 6 < 0.8) l -= 0.7;
        const streak = h2(xx, 0, 41);
        if (streak < 0.16 && fromTop < 6 + streak * 90) l -= 0.9;
        if (vnoise(xx, y, 3, 9) > 0.74) l += 0.45;
        if (vnoise(xx, y, 2, 13) < 0.16) l -= 0.5;
        // which rock: the pale cap on top, the red body, the dark soft band at its feet
        const capLine = topY(xx) + 6.5 + wob(xx, 4, 1.4);
        const footLine = 86 + wob(xx, 3, 1.2);
        let c;
        if (y < capLine) c = lvl(CAP, l, xx, y, 3);
        else if (y > footLine) c = lvl(BASE, l, xx, y, 3);
        else c = lvl(R, l, xx, y, 4);
        b.set(xx, y, c, 'arch');
        archPx.push([xx, y]);
      }
      x = e + 1;
    }
  }

  // a cairn of stacked stones by the ledge, marking the trail
  grid((x, y, c) => b.set(x, y, c, 'stone'), 86, 85, [
    '..ab..',
    '.abbc.',
    '..bc..',
    '.abbbc',
    'abbbbc',
    '.bbcc.',
  ], { a: '#e8d8c4', b: '#b8a494', c: '#7e6c66' });
  // a silver sage bush at the dome's left foot
  for (const [cx, cy, r] of [[7, 100, 3.6], [11, 98.5, 3.4], [14, 101, 2.8], [4, 102, 2.4]]) {
    for (let y = Math.floor(cy - r); y <= cy + r; y += 1) for (let x = Math.floor(cx - r); x <= cx + r; x += 1) {
      if (!inEll(x, y, cx, cy, r, r * 0.8)) continue;
      const l = -((x + 0.5 - cx) * 0.5 + (y + 0.5 - cy) * 0.9) / r;
      b.set(x, y, l > 0.35 ? SAGE[5] : l > -0.1 ? SAGE[4] : l > -0.5 ? SAGE[3] : SAGE[2], 'sage');
    }
  }
  [[6, 97], [10, 96], [13, 98]].forEach(([x, y]) => b.set(x, y, SAGE[6], 'sage'));
  // a prickly pear at the end of the ledge, two pads and a pink fruit
  for (const [cx, cy, rx, ry] of [[116, 99, 3.2, 4.2], [112, 101.5, 2.6, 3.4], [119, 95.5, 2.2, 2.9]]) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y += 1) for (let x = Math.floor(cx - rx); x <= cx + rx; x += 1) {
      if (!inEll(x, y, cx, cy, rx, ry)) continue;
      const l = -((x + 0.5 - cx) / rx * 0.7 + (y + 0.5 - cy) / ry * 0.5);
      b.set(x, y, (x * 3 + y * 5) % 7 === 0 ? CA[5] : l > 0.3 ? CA[4] : l > -0.3 ? CA[3] : CA[2], 'cactus');
    }
  }
  b.set(119, 92, '#e8507a', 'fruit'); b.set(120, 92, '#ff7aa0', 'fruit'); b.set(113, 97.5, '#e8507a', 'fruit');
  // pebbles on the sand
  [[22, 106], [30, 105], [78, 106], [92, 106], [4, 106], [120, 106]].forEach(([x, y], i) => { b.set(x, y, i % 2 ? SL[2] : R[3], 'stone'); b.set(x + 1, y, SL[1], 'stone'); });

  b.outline((t, side) => {
    const k = String(t).split(':')[0];
    if (k === 'pool') return null;
    if (k === 'arch') return side === 'bottom' ? INK : side === 'right' ? R[1] : R[2];
    if (k === 'slick') return side === 'bottom' ? '#4a2230' : side === 'right' ? SL[0] : SL[1];
    if (k === 'sage') return side === 'bottom' || side === 'right' ? SAGE[0] : SAGE[1];
    if (k === 'cactus') return side === 'bottom' || side === 'right' ? CA[0] : CA[1];
    if (k === 'fruit') return '#8a2a44';
    if (k === 'stone') return side === 'bottom' ? INK : '#5a4a4a';
    return null;
  });
  b.blit(px, 0, 0);
  // the first filled row in each column (the coyote stands on it and hides behind it)
  const solidTop = Array.from({ length: W }, (_, x) => { for (let y = 0; y < H; y += 1) if (b.get(x, y)) return y; return H; });
  return { data: out.data, b, archPx, solidTop };
}

/** Four canvases that dither in more and more of a picture (a quarter, a half, three quarters, all of it). */
function staged(paint) {
  const full = pixelBuffer(W, H);
  paint(full.px);
  return [1, 2, 3, 4].map((k) => {
    const d = new Uint8ClampedArray(full.data);
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (bayer(x, y) >= k / 4) d[(y * W + x) * 4 + 3] = 0;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    c.getContext('2d').putImageData(new ImageData(d, W, H), 0, 0);
    return c;
  });
}

/** Where the sky shows through the hole (over the slickrock behind it). */
const holeAt = (x, y) => inOpen(x, y) && y <= 94 && !inSlick(x, y) && x + 0.5 > legL(y) && x + 0.5 < legR(y) + 3;
/** The far mountains seen through the hole: a jagged blue line with snow on the peaks. */
const farTop = (x) => 80 + Math.abs(((x * 0.55 + 3) % 9) - 4.5) * 1.1 + wob(x, 2.3, 0.8) - (x > 30 && x < 40 ? 4 - Math.abs(x - 35) : 0);

function paintGlow(b) {
  return staged((px) => {
    b.each((x, y) => {
      const c = b.get(x, y); const t = String(b.tag(x, y));
      if (!c) return;
      if (t.startsWith('pool')) { px(x, y, (x + y) % 4 === 0 ? '#fff0b0' : '#ffb460'); return; }
      if (!t.startsWith('arch') && !t.startsWith('slick')) return;
      // nearer the hole (where the sun is), the hotter it burns
      let near = 9;
      for (let r = 1; r < 9 && near === 9; r += 1) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) if (holeAt(x + dx, y + dy)) { near = r; break; }
      const k = t.startsWith('slick') ? 0.3 : near <= 1 ? 0.78 : near <= 3 ? 0.6 : near <= 6 ? 0.46 : 0.38;
      px(x, y, mix(c, near <= 1 && !t.endsWith('edge') ? '#ffd890' : GLOW, k));
    });
  });
}
function paintSky() {
  return staged((px) => {
    for (let y = 40; y <= 94; y += 1) for (let x = 0; x < W; x += 1) {
      if (!holeAt(x, y)) continue;
      const u = clamp((y - 46) / 38, 0, 1) * (SKY.length - 1) + (bayer(x, y) - 0.5) * 0.9;
      px(x, y, SKY[clamp(Math.round(u), 0, SKY.length - 1)]);
    }
  });
}
function paintFar() {
  return staged((px) => {
    for (let y = 70; y <= 94; y += 1) for (let x = 0; x < W; x += 1) {
      if (!holeAt(x, y)) continue;
      const top = farTop(x);
      if (y < top) continue;
      const d = y - top;
      px(x, y, d < 1.5 && top < 80 ? FAR[3] : d < 3 && (x % 3) ? FAR[2] : d < 6 ? FAR[1] : FAR[0]);
    }
  });
}

// ---------- the critters ----------

const COY_PAL = { D: '#4a3830', M: '#8a6a4e', L: '#b08a62', H: '#d2ac7c', C: '#f4e2bc', E: '#1a1010', N: '#1a1010', R: '#e0607a', K: '#2e2224', O: '#5a2a30' };
// sitting on its haunches, facing right, 15 x 14: looking round, howling with its nose to the sky,
// and puzzled with its head on one side
const COYOTE = {
  look: [
    '.........D.D...',
    '.........HDHD..',
    '.........HHHHH.',
    '........HHHEHHN',
    '........LHHCCC.',
    '.......LLHCC...',
    '.......LLLCC...',
    '......MLLLCC...',
    '.....MMLLLCC...',
    '....MMMLLLCC...',
    '...MMMMLLMCC...',
    '.KDMMMMMLLMCM..',
    'KDMMMMMMMMMCM..',
    '..DDDMMDDDMDD..',
  ],
  howl: [
    '............N..',
    '...........HC..',
    '...D......HHO..',
    '...HD....HHCOO.',
    '....HHHHHEHC...',
    '.....HHHHHCC...',
    '......LLHHC....',
    '......LLLCC....',
    '.....MLLLCC....',
    '....MMLLLCC....',
    '...MMMLLMCC....',
    '.KDMMMMMLLMCM..',
    'KDMMMMMMMMMCM..',
    '..DDDMMDDDMDD..',
  ],
  huh: [
    '..........D....',
    '.........HD.D..',
    '........HHHHD..',
    '........HHEHHH.',
    '.........HHHCCN',
    '........LHHCCC.',
    '.......LLLCC...',
    '......MLLLCC...',
    '.....MMLLLCC...',
    '....MMMLLLCC...',
    '...MMMMLLMCC...',
    '.KDMMMMMLLMCM..',
    'KDMMMMMMMMMCM..',
    '..DDDMMDDDMDD..',
  ],
};
const COY_H = 14;
/** The tip of its nose in each pose (where the howl comes out), from its corner. */
const SNOUT = { look: [14, 3], howl: [12, 0], huh: [14, 4] };

// the collared lizard, facing left along the ledge: low, then up on its front legs
const LIZARD = {
  down: [
    '...........',
    '.YYk.......',
    'YEYkGgGGTTT',
    '.l..l.l..lT',
  ],
  up: [
    '.YYk.......',
    'YEYkGgGG...',
    '.l..lGgGTTT',
    '.l..l.l..lT',
  ],
};
const LIZ_PAL = { Y: '#f4d04a', E: '#1a1010', k: '#1a1418', G: '#2ea89a', g: '#7ad6c0', T: '#c8a464', l: '#2a6a62' };

// a little 3 x 5 alphabet for the howl
const GLYPH = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  W: ['#...#', '#...#', '#.#.#', '#.#.#', '.#.#.'],
  O: ['.#.', '#.#', '#.#', '#.#', '.#.'],
  '?': ['##.', '..#', '.#.', '...', '.#.'],
  '!': ['#', '#', '#', '.', '#'],
};

let cache = null;
const art = () => {
  if (cache) return cache;
  const back = paintBack();
  const tumble = [0, 1, 2, 3].map((f) => {
    const p = pixelBuffer(11, 10);
    for (let a = 0; a < 70; a += 1) {
      const t = a * 2.39996 + f * 0.8; const r = 0.8 + (a % 6) * 0.78;
      p.px(Math.round(5 + Math.cos(t) * r), Math.round(4.6 + Math.sin(t) * r * 0.92), a % 4 === 0 ? '#ecd09a' : a % 3 ? '#b08850' : '#76543a');
    }
    const c = document.createElement('canvas'); c.width = 11; c.height = 10;
    p.put(c.getContext('2d'));
    return c;
  });
  cache = { img: new ImageData(back.data, W, H), glow: paintGlow(back.b), sky: paintSky(), far: paintFar(), solidTop: back.solidTop, tumble };
  return cache;
};

/**
 * Starts the arch on its canvas. Returns step(now), to call every animation frame; it redraws
 * about ten times a second. host.dataset.wake (a performance.now() time) wakes it for a while;
 * while the map's show plays (the village has .show-on) it keeps going.
 */
export function startArch(canvas, host) {
  const ctx = canvas.getContext('2d');
  const A = art();
  let last = -1;
  const dot = (x, y, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); };
  const rows = (r, X, Y, pal, clip = null) => r.forEach((row, y) => { for (let x = 0; x < row.length; x += 1) { const c = pal[row[x]]; if (c && (!clip || clip(Math.round(X + x), Math.round(Y + y)))) dot(X + x, Y + y, c); } });
  /** A word in the little alphabet, each letter bobbing; ink: its outline (or none). */
  const word = (text, X, Y, n, color, ink, t, bob = 1) => {
    let x = X;
    [...text].forEach((ch, i) => {
      const g = GLYPH[ch];
      if (i < n && g) {
        const y = Y + Math.round(Math.sin(t * 7 + i * 1.1) * bob) - (ch === 'O' ? Math.min(2, i - 2) * 0 : 0);
        if (ink) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) rows(g, x + dx, y + dy, { '#': ink });
        rows(g, x, y, { '#': color });
      }
      x += (g ? g[0].length : 3) + 1;
    });
  };
  return (now) => {
    const f = Math.floor(now / 100);
    if (f === last) return;
    last = f;
    const t = now / 1000;
    const since = now - Number(host?.dataset.wake || -1e9);
    const show = !!host?.closest?.('.village')?.classList.contains('show-on');
    const k = show ? now % 8000 : since; // in the show the whole tale plays again every 8 seconds
    const on = show || (since > -100 && since < 7200);
    ctx.clearRect(0, 0, W, H);
    ctx.putImageData(A.img, 0, 0);

    // the sunset through the hole, and the rock glowing in it
    const glow = !on ? 0 : show ? 1 : clamp(Math.min(k / 900, (7100 - k) / 900), 0, 1);
    if (glow > 0) {
      const stage = clamp(Math.ceil(glow * 4) - 1, 0, 3);
      ctx.drawImage(A.sky[stage], 0, 0);
      // the sun sinks through the hole and down behind the far mountains
      const sp = show ? (now % 8000) / 8000 : clamp((k - 200) / 5600, 0, 1);
      const sx = 37 + sp * 1.5; const sy = 44 + sp * 48;
      for (let y = -7; y <= 7; y += 1) for (let x = -7; x <= 7; x += 1) {
        const d = Math.hypot(x, y);
        const X = Math.round(sx + x); const Y = Math.round(sy + y);
        if (d > 7.2 || !holeAt(X, Y)) continue;
        // a ring of haze, the disc, and stripes of sky across its lower half
        if (d > 5.6) { if (bayer(X, Y) < 0.5) dot(X, Y, '#ffd27a'); continue; }
        if (y > 1 && (y % 3 === 0)) continue;
        dot(X, Y, d < 2.5 ? '#fffbe6' : d < 4.2 ? '#fff0a8' : '#ffd060');
      }
      ctx.drawImage(A.far[stage], 0, 0);
      ctx.drawImage(A.glow[stage], 0, 0);
    }

    // heat shimmer rising off the warm rock
    if (!on) {
      for (let n = 0; n < 4; n += 1) {
        const p = (t / 2.2 + n / 4) % 1;
        const x0 = [72, 84, 100, 108][n]; const y0 = [86, 84, 88, 90][n] - p * 12;
        for (let j = 0; j < 4; j += 1) dot(x0 + Math.round(Math.sin(t * 5 + j * 1.3 + n) * 1), y0 - j, `rgba(255,248,226,${(0.32 * (1 - p)).toFixed(2)})`);
      }
    }

    // a hawk circling far off over the canyon
    {
      const a = t / 1.6;
      const hx = 100 + Math.cos(a) * 15; const hy = 12 + Math.sin(a) * 5;
      const flap = Math.floor(t * 4) % 6 === 0;
      const back = Math.sin(a) < 0; // further off, a little paler
      rows(flap ? ['#...#', '.#.#.', '..#..'] : ['##.##', '..#..'], hx - 2, hy - 1, { '#': back ? '#6a4a56' : '#3a2430' });
    }

    // the collared lizard on the ledge: push-ups, quick ones when it's all going on
    {
      const fast = on;
      const up = fast ? Math.floor(f / 2) % 2 === 0 : (Math.floor(t * 2.5) % 9 < 4 && Math.floor(t * 2.5) % 2 === 0);
      rows(up ? LIZARD.up : LIZARD.down, LIZ.x, LIZ.y, LIZ_PAL);
    }

    // a tumbleweed rolls by: now and then, and in the awkward quiet after the echo
    {
      const roll = (p) => {
        if (p <= 0 || p >= 1) return;
        const x = -12 + p * (W + 16);
        const hop = Math.abs(Math.sin(p * Math.PI * 5)) * 4;
        ctx.drawImage(A.tumble[Math.floor(p * 40) % 4], Math.round(x), Math.round(97 - hop));
      };
      if (on) roll((k - 3500) / 2200);
      else roll(((t % 17) - 11) / 4.5);
    }

    // the coyote: pops up on top, howls, hears the canyon howl back, looks round, tries again
    if (on && k > 1100 && k < 6900) {
      const rise = k < 1400 ? (1400 - k) / 300 : k > 6500 ? (k - 6500) / 300 : 0;
      const pose = (k > 1900 && k < 3300) || (k > 4700 && k < 5700) ? 'howl' : (k > 3500 && k < 4700) ? 'huh' : 'look';
      const X = COY.x; const Y = COY.foot - COY_H + 1 + Math.round(clamp(rise, 0, 1) * (COY_H + 1));
      // it's behind the top of the rock until it climbs out
      const behind = (x, y) => x < 0 || x >= W || y < A.solidTop[x];
      const ink = Object.fromEntries(Object.keys(COY_PAL).map((c) => [c, '#2a1820']));
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) rows(COYOTE[pose], X + dx, Y + dy, ink, behind);
      rows(COYOTE[pose], X, Y, COY_PAL, behind);
      if (pose === 'howl') {
        const first = k < 3300;
        const s = first ? (k - 1900) / 1400 : (k - 4700) / 1000;
        const text = first ? 'AWOOO' : 'AWOO!';
        const [nx, ny] = SNOUT.howl;
        word(text, X + nx + 3, Y + ny - 2 - Math.round(s * 4), Math.ceil(s * 7), '#fff6dc', '#7a2e3a', t);
      }
      if (pose === 'huh') {
        const [nx] = SNOUT.huh;
        word('?', X + nx - 4, Y - 7 + Math.round(Math.sin(t * 6)), 1, '#fff6dc', '#7a2e3a', t, 0);
      }
    }
    // the echo, softer, from the far side of the canyon
    if (on) {
      const echo = (k0, text, alpha) => {
        const s = (k - k0) / 1100;
        if (s <= 0 || s >= 1) return;
        word(text, 2, 10 - Math.round(s * 5), Math.ceil(s * 8), `rgba(255,246,220,${(alpha * (1 - s * s)).toFixed(2)})`, null, t);
      };
      echo(3300, 'AWOOO', 0.8);
      echo(4200, 'WOO', 0.45);
      echo(5800, 'OO', 0.4);
    }
  };
}
