// The Wild West's moving things, drawn as sprites (westlife.js moves them): the steam train
// (side views for the east-west runs, 3/4 views from above for the north-south runs), the bison
// of the geyser in its moods, the old prospector, the runaway mine cart, bats, vultures,
// tumbleweeds, horses, a cow, the roadrunner and the coyote, a prairie dog.
// Each sprite comes back as a little canvas; the facing ones are drawn facing east (mirror for west).

import { inEll, pixelBuffer, h2 } from './pixelkit.js';
import { WW, westSprite as spr, horseF, HORSE, HORSE_POSES, HORSE_COATS } from './westart.js';

const WD = WW.wood; const ST = WW.steel;
const BOILER = ['#1e1c28', '#2e2c3c', '#44425a', '#62607a', '#8a88a2'];
const CAB = ['#5c1e2a', '#8a2a32', '#b83c3c', '#dc5a48', '#f08a6a'];
const BRASS = ['#7a4a14', '#b07a20', '#e0aa30', '#f8d860', '#fff4b0'];

/** Paints into a fresh w x h canvas. */
function sheet(w, h, paint) {
  const out = pixelBuffer(w, h);
  paint(out.px);
  const c = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (!c) return out;
  c.width = w; c.height = h;
  out.put(c.getContext('2d'));
  return c;
}

const LAMP = '#f8d880';
const COACH = ['#8a5a20', '#b88430', '#e0b048', '#f2cc6a', '#fff0b4'];
const GLASS = ['#5a9cc4', '#9cd0e8', '#e4f6ff'];
const SHADOW = 'rgba(60,24,40,0.26)';

/** A spoked wheel: a red tire, spokes, a brass hub; turn 1 swings the spokes an eighth of a turn. */
function wheel(b, cx, cy, r, turn = 0, c = CAB) {
  for (let y = -r; y <= r; y += 1) for (let x = -r; x <= r; x += 1) {
    const d = Math.hypot(x, y);
    if (d > r + 0.3) continue;
    let col = d > r - 1 ? (y < 0 ? c[3] : c[1]) : d < 1.2 ? BRASS[3] : BOILER[0];
    const spoke = turn ? Math.abs(Math.abs(x) - Math.abs(y)) < 0.6 : (Math.abs(x) < 0.6 || Math.abs(y) < 0.6);
    if (d <= r - 1 && d >= 1.2 && spoke) col = c[2];
    b.set(cx + x, cy + y, col, 'red');
  }
}
/** The shadow a car lays on the track under it (side view). */
const under = (px, w, y) => { px(3, y, SHADOW, w - 6, 1); px(5, y + 1, SHADOW, w - 10, 1); };

/**
 * The locomotive, side view, facing east: an old 4-4-0. A red cab with a lit window, a dark
 * boiler with brass bands, a brass dome and bell, a balloon stack, a headlamp, two big drivers
 * with their rods, a pilot truck and a red cowcatcher. puff 0..1 turns the wheels.
 */
export function locoSide(puff = 0) {
  const f = Math.floor(puff * 4 + 0.001) % 4;
  return sheet(46, 34, (px) => {
    under(px, 46, 31);
    spr(px, 3, 5, 40, 26, (b) => {
      const R = (x, y, w, h, c, t = 'dark') => b.rect(x, y, w, h, c, t);
      // the cab
      R(1, 5, 11, 13, CAB[2], 'red'); R(1, 5, 1, 13, CAB[4], 'red'); R(11, 5, 1, 13, CAB[1], 'red'); R(1, 5, 11, 1, CAB[1], 'red');
      R(-1, 3, 15, 1, BOILER[4]); R(-1, 4, 15, 1, BOILER[1]);
      R(3, 7, 7, 5, CAB[0], 'red'); R(4, 8, 5, 3, LAMP, 'gold'); R(6, 8, 1, 3, CAB[0], 'red'); b.set(4, 8, '#fffbe6', 'gold'); b.set(7, 8, '#fffbe6', 'gold');
      R(2, 14, 9, 1, BRASS[3], 'gold'); R(2, 15, 9, 1, CAB[1], 'red');
      // the boiler: a barrel, light along its shoulder, a little light thrown back up underneath
      const BO = [3, 4, 4, 3, 2, 2, 1, 1, 2];
      for (let y = 8; y < 17; y += 1) R(12, y, 18, 1, BOILER[BO[y - 8]]);
      for (const x of [13, 19, 24]) for (let y = 8; y < 17; y += 1) b.set(x, y, y < 10 ? BRASS[4] : y < 13 ? BRASS[3] : BRASS[1], 'gold');
      // the smokebox
      R(29, 7, 5, 11, BOILER[1]); R(29, 7, 5, 1, BOILER[3]); R(29, 8, 5, 1, BOILER[2]); R(33, 8, 1, 10, BOILER[0]);
      // the dome and the bell
      R(15, 5, 4, 3, BRASS[2], 'gold'); R(16, 4, 2, 1, BRASS[4], 'gold'); R(15, 5, 2, 1, BRASS[4], 'gold'); R(17, 5, 1, 1, BRASS[3], 'gold'); R(18, 6, 1, 2, BRASS[1], 'gold');
      R(21, 5, 2, 2, BRASS[3], 'gold'); b.set(21, 5, BRASS[4], 'gold'); R(21, 7, 2, 1, BOILER[2]);
      // the stack
      [[24, 8], [23, 10], [23, 10], [24, 8], [25, 6], [26, 4], [26, 4], [26, 4], [26, 4]].forEach(([x0, w], k) => {
        for (let i = 0; i < w; i += 1) b.set(x0 + i, k - 2, k === 0 ? BOILER[1] : i === 0 ? BOILER[4] : i === 1 ? BOILER[3] : i === w - 1 ? BOILER[0] : i === w - 2 ? BOILER[1] : BOILER[2], 'dark');
      });
      R(26, 3, 4, 1, BRASS[2], 'gold'); b.set(26, 3, BRASS[4], 'gold');
      // the headlamp
      R(31, 3, 4, 4, BRASS[2], 'gold'); R(31, 3, 4, 1, BRASS[4], 'gold'); R(34, 4, 1, 2, '#fffbe0', 'gold'); R(35, 4, 1, 2, '#fff4b0', 'gold');
      // the running board, the frame, the cylinder
      R(12, 17, 22, 1, BOILER[3]); R(2, 18, 31, 2, BOILER[0]);
      R(28, 18, 6, 4, BOILER[2]); R(28, 18, 6, 1, BOILER[4]); R(33, 19, 1, 3, BRASS[2], 'gold');
      // the cowcatcher
      for (let k = 0; k < 7; k += 1) for (let x = 0; x <= k; x += 1) b.set(34 + x, 18 + k, k === 6 ? CAB[0] : x === k ? CAB[4] : (x + k) % 2 ? CAB[1] : CAB[3], 'red');
      // wheels and rods
      wheel(b, 7, 21, 4, f % 2); wheel(b, 17, 21, 4, f % 2); wheel(b, 25, 23, 2); wheel(b, 31, 23, 2);
      const a = (f * Math.PI) / 2; const dx = Math.round(Math.cos(a) * 2); const dy = Math.round(Math.sin(a) * 2);
      for (let i = 0; i <= 11; i += 1) { const t = i / 11; b.set(Math.round(17 + dx + (28 - 17 - dx) * t), Math.round(21 + dy + (20 - 21 - dy) * t), ST[3], 'steel'); }
      R(7 + dx, 21 + dy, 11, 1, ST[4], 'steel'); b.set(7 + dx, 21 + dy, ST[5], 'steel'); b.set(17 + dx, 21 + dy, ST[5], 'steel');
    });
  });
}
export function tenderSide() {
  return sheet(24, 26, (px) => {
    under(px, 24, 23);
    spr(px, 2, 2, 20, 21, (b) => {
      // coal heaped up
      for (let x = 1; x < 19; x += 1) {
        const top = 5 - Math.round(3.6 * Math.sin((x / 19) * Math.PI) ** 0.7 + h2(x, 1, 3) - 0.5);
        for (let y = top; y < 6; y += 1) b.set(x, y, y === top ? (h2(x, y, 4) < 0.5 ? '#6a6a7a' : '#3e3e4c') : h2(x, y, 4) < 0.3 ? '#3e3e4c' : '#16141c', 'dark');
      }
      // the tank, lined in gold
      b.rect(0, 6, 20, 10, BOILER[2], 'dark'); b.rect(-1, 5, 22, 1, BOILER[4], 'dark'); b.rect(0, 6, 20, 1, BOILER[3], 'dark');
      b.rect(0, 14, 20, 2, BOILER[1], 'dark'); b.rect(0, 6, 1, 10, BOILER[3], 'dark'); b.rect(19, 6, 1, 10, BOILER[1], 'dark');
      for (let x = 2; x < 18; x += 1) { b.set(x, 8, BRASS[3], 'gold'); b.set(x, 12, BRASS[2], 'gold'); }
      for (let y = 8; y < 13; y += 1) { b.set(2, y, BRASS[3], 'gold'); b.set(17, y, BRASS[2], 'gold'); }
      b.rect(0, 16, 20, 1, BOILER[0], 'dark');
      wheel(b, 4, 18, 2); wheel(b, 15, 18, 2);
    });
  });
}
/** The open car where the buddy rides: board sides with stakes. */
export function gondolaSide() {
  return sheet(28, 19, (px) => {
    under(px, 28, 16);
    spr(px, 2, 2, 24, 14, (b) => {
      for (let y = 0; y < 9; y += 1) for (let x = 0; x < 24; x += 1) b.set(x, y, y === 0 ? WD[6] : y % 3 === 0 ? WD[2] : y % 3 === 1 ? WD[5] : WD[4], 'wood');
      for (const x of [4, 9, 14, 19]) for (let y = 1; y < 9; y += 1) { b.set(x, y, WD[1], 'wood'); b.set(x - 1, y, WD[6], 'wood'); }
      for (let y = 0; y < 9; y += 1) { b.set(0, y, ST[4], 'steel'); b.set(23, y, ST[2], 'steel'); }
      b.rect(0, 9, 24, 1, BOILER[0], 'dark');
      wheel(b, 5, 11, 2); wheel(b, 18, 11, 2);
    });
  });
}
/** The passenger coach: a clerestory roof, a row of windows, an open platform at each end. */
export function coachSide() {
  return sheet(32, 25, (px) => {
    under(px, 32, 22);
    spr(px, 2, 3, 28, 19, (b) => {
      b.rect(3, -1, 22, 1, CAB[3], 'red'); b.rect(3, 0, 22, 1, CAB[1], 'red');
      for (let x = 5; x < 24; x += 3) b.set(x, 0, LAMP, 'gold');
      b.rect(-1, 1, 30, 1, CAB[4], 'red'); b.rect(-1, 2, 30, 1, CAB[2], 'red'); b.rect(-1, 3, 30, 1, CAB[0], 'red');
      // the wall: a belt rail, windows
      for (let y = 4; y < 14; y += 1) for (let x = 2; x < 26; x += 1) b.set(x, y, y === 4 ? COACH[1] : y === 10 ? CAB[2] : y === 13 ? COACH[1] : y === 5 ? COACH[3] : COACH[2], 'wood');
      for (let x = 4; x < 24; x += 5) { b.rect(x - 1, 6, 5, 4, COACH[0], 'wood'); b.rect(x, 7, 3, 3, GLASS[1], 'glass'); b.set(x, 7, GLASS[2], 'glass'); b.rect(x, 9, 3, 1, GLASS[0], 'glass'); }
      // the platforms: a post, a rail, a step
      for (const x of [0, 27]) { for (let y = 4; y < 14; y += 1) b.set(x, y, BOILER[2], 'dark'); b.set(x === 0 ? 1 : 26, 9, BOILER[3], 'dark'); b.set(x === 0 ? 1 : 26, 13, BOILER[1], 'dark'); }
      b.rect(0, 14, 28, 1, BOILER[0], 'dark'); b.rect(0, 15, 2, 1, BOILER[1], 'dark'); b.rect(26, 15, 2, 1, BOILER[1], 'dark');
      wheel(b, 4, 16, 2); wheel(b, 9, 16, 2); wheel(b, 18, 16, 2); wheel(b, 23, 16, 2);
    });
  });
}
/** The caboose: red boards, a cupola with a lit window, a platform at each end. */
export function cabooseSide() {
  return sheet(28, 26, (px) => {
    under(px, 28, 23);
    spr(px, 2, 3, 24, 20, (b) => {
      b.rect(7, -1, 10, 1, CAB[2], 'red'); b.rect(7, 0, 10, 1, CAB[0], 'red');
      b.rect(8, 1, 8, 4, CAB[3], 'red'); b.rect(8, 1, 1, 4, CAB[4], 'red'); b.rect(15, 1, 1, 4, CAB[1], 'red');
      b.rect(10, 2, 4, 2, LAMP, 'gold'); b.set(10, 2, '#fffbe6', 'gold');
      b.rect(-1, 5, 26, 1, CAB[2], 'red'); b.rect(-1, 6, 26, 1, CAB[0], 'red');
      for (let y = 7; y < 15; y += 1) for (let x = 2; x < 22; x += 1) b.set(x, y, y === 7 ? CAB[1] : x === 2 ? CAB[4] : x === 21 ? CAB[1] : x % 4 === 1 ? CAB[2] : CAB[3], 'red');
      for (const x of [5, 15]) { b.rect(x - 1, 8, 5, 5, CAB[0], 'red'); b.rect(x, 9, 3, 3, LAMP, 'gold'); b.set(x, 9, '#fffbe6', 'gold'); }
      b.rect(2, 13, 20, 1, BRASS[2], 'gold');
      for (const x of [0, 23]) { for (let y = 7; y < 15; y += 1) b.set(x, y, BOILER[2], 'dark'); b.set(x === 0 ? 1 : 22, 11, BOILER[3], 'dark'); }
      b.rect(0, 15, 24, 1, BOILER[0], 'dark');
      wheel(b, 5, 17, 2); wheel(b, 18, 17, 2);
      b.set(24, 9, '#ff5a4a', 'red');
    });
  });
}

/**
 * The cars on the north-south runs, in the village's 3/4 view: each car's roof seen from
 * above at its full length, and under it the south end of the car (the loco's smokebox, lamp
 * and cowcatcher going south; the back of its cab, the firebox glowing, going north).
 */
export const CAR_LEN = { loco: 34, tender: 18, gondola: 22, coach: 28, caboose: 22 };
export const CAR_FACE = 11;
export function carEnd(kind, dir = 's') {
  const L = CAR_LEN[kind] - 2; const F = CAR_FACE;
  return sheet(26, L + F + 8, (px) => {
    for (let y = F + 6; y < L + F + 5; y += 1) px(20, y, SHADOW, y < L + F + 3 ? 3 : 2, 1);
    px(5, L + F + 4, SHADOW, 15, 1);
    spr(px, 4, 4, 16, L + F, (b) => {
      const R = (x, y, w, h, c, t = 'dark') => b.rect(x, y, w, h, c, t);
      const across = (y0, y1, x0, cols, t = 'dark') => { for (let y = y0; y < y1; y += 1) cols.forEach((c, i) => b.set(x0 + i, y, c, t)); };
      const pick = (pal, idx) => idx.map((i) => pal[i]);
      const cabRoof = (y0, y1) => { across(y0, y1, 0, pick(BOILER, [4, 3, 3, 3, 3, 3, 3, 3, 2, 2, 2, 2, 2, 2, 1, 1])); R(0, y0, 16, 1, BOILER[4]); R(0, y1 - 1, 16, 1, BOILER[1]); R(6, y0 + 3, 4, 3, BOILER[1]); R(6, y0 + 3, 4, 1, BOILER[4]); };
      const boiler = (y0, y1) => { across(y0, y1, 3, pick(BOILER, [2, 3, 4, 4, 3, 3, 2, 2, 1, 1])); across(y0, y1, 1, [CAB[3], CAB[1]], 'red'); across(y0, y1, 13, [CAB[2], CAB[0]], 'red'); };
      const band = (y) => across(y, y + 1, 3, pick(BRASS, [2, 3, 4, 4, 3, 3, 2, 2, 1, 1]), 'gold');
      const dome = (y) => { R(6, y, 4, 4, BRASS[2], 'gold'); R(6, y, 3, 1, BRASS[4], 'gold'); R(6, y + 1, 2, 1, BRASS[3], 'gold'); R(9, y + 1, 1, 3, BRASS[1], 'gold'); };
      const stack = (y) => { // its mouth, then the pipe down to the boiler
        for (let yy = 0; yy < 5; yy += 1) for (let x = 3; x < 13; x += 1) { const e = ((x + 0.5 - 8) / 4.6) ** 2 + ((yy - 2) / 2.5) ** 2; if (e <= 1) b.set(x, y + yy, e < 0.3 ? '#0e0c14' : e < 0.5 ? BOILER[1] : yy < 2 ? BOILER[4] : BOILER[3], 'dark'); }
        across(y + 5, y + 6, 5, pick(BOILER, [3, 3, 2, 2, 1, 1])); across(y + 6, y + 9, 6, pick(BOILER, [3, 2, 1, 1]));
      };
      const wheels = () => {
        R(0, L + F - 3, 16, 1, BOILER[0]); R(4, L + F - 2, 8, 2, '#15101a');
        for (const x of [1, 12]) { R(x, L + F - 2, 3, 1, CAB[2], 'red'); R(x, L + F - 1, 3, 1, CAB[1], 'red'); }
        R(7, L + F - 2, 2, 1, ST[3], 'steel');
      };
      if (kind === 'loco' && dir === 's') {
        cabRoof(0, 10); boiler(10, L); R(0, 10, 16, 1, BOILER[0]);
        band(13); band(22); dome(15); stack(L - 13);
        // the smokebox door, the cylinders, the beam and the cowcatcher
        for (let y = 0; y < 9; y += 1) for (let x = 2; x < 14; x += 1) { const d = Math.hypot(x - 7.5, y - 3.5); if (d < 5.6) b.set(x, L + y, d < 1.2 ? BRASS[3] : d < 4 ? (x + y < 9 ? BOILER[2] : BOILER[1]) : x + y < 11 ? BOILER[4] : BOILER[3], d < 1.2 ? 'gold' : 'dark'); }
        R(0, L + 3, 2, 4, BOILER[3]); R(14, L + 3, 2, 4, BOILER[2]); R(0, L + 3, 2, 1, BRASS[3], 'gold'); R(14, L + 3, 2, 1, BRASS[2], 'gold');
        R(0, L + 7, 16, 1, CAB[4], 'red'); R(0, L + 8, 16, 1, CAB[1], 'red');
        for (let k = 0; k < 3; k += 1) for (let x = 2 - k; x < 14 + k; x += 1) b.set(x, L + 8 + k, k === 2 ? (x % 2 ? CAB[1] : CAB[2]) : x % 2 ? CAB[1] : CAB[3], 'red');
        // the headlamp, up on the smokebox
        R(6, L - 4, 4, 4, BRASS[2], 'gold'); R(6, L - 4, 4, 1, BRASS[4], 'gold'); R(7, L - 2, 2, 2, '#fffbe0', 'gold');
      } else if (kind === 'loco') {
        boiler(0, L - 10); R(3, 0, 10, 1, BOILER[1]); band(8); band(17); stack(1); dome(12);
        cabRoof(L - 10, L);
        // the back of the cab, open to the footplate, the fire glowing
        R(0, L, 16, 8, CAB[2], 'red'); R(0, L, 16, 1, CAB[0], 'red'); R(0, L + 1, 1, 7, CAB[4], 'red'); R(15, L + 1, 1, 7, CAB[1], 'red');
        R(4, L + 1, 8, 7, '#1a1018'); R(6, L + 4, 4, 3, '#e8742a', 'gold'); R(7, L + 5, 2, 2, '#ffd860', 'gold');
        R(1, L + 2, 2, 3, LAMP, 'gold'); R(13, L + 2, 2, 3, LAMP, 'gold');
        wheels();
      } else if (kind === 'tender') {
        R(0, 0, 16, L, BOILER[3]); R(0, 0, 1, L, BOILER[4]); R(15, 0, 1, L, BOILER[1]); R(0, 0, 16, 1, BOILER[4]);
        for (let y = 1; y < L - 1; y += 1) for (let x = 1; x < 15; x += 1) { const n = h2(x, y, 5); const lit = x + y < 12; b.set(x, y, n > 0.84 ? (lit ? '#6a6a7a' : '#4a4a58') : n > 0.5 ? '#2e2e3a' : '#16141c', 'dark'); }
        R(0, L, 16, 8, BOILER[2]); R(0, L, 16, 1, BOILER[4]); R(0, L + 1, 1, 7, BOILER[3]); R(15, L + 1, 1, 7, BOILER[1]); R(0, L + 7, 16, 1, BOILER[1]);
        for (let x = 2; x < 14; x += 1) { b.set(x, L + 2, BRASS[3], 'gold'); b.set(x, L + 5, BRASS[2], 'gold'); }
        for (let y = L + 2; y < L + 6; y += 1) { b.set(2, y, BRASS[3], 'gold'); b.set(13, y, BRASS[2], 'gold'); }
        wheels();
      } else if (kind === 'gondola') {
        // open: the rim, the far wall's inside, the floor
        R(0, 0, 16, L, WD[2], 'wood');
        for (let y = 1; y < L - 1; y += 1) for (let x = 1; x < 15; x += 1) b.set(x, y, y < 5 ? (y % 3 === 0 ? WD[2] : WD[4]) : y === 5 ? WD[0] : x % 4 === 0 ? WD[0] : WD[1], 'wood');
        R(0, 0, 16, 1, WD[6], 'wood'); R(0, 0, 1, L, WD[6], 'wood'); R(15, 0, 1, L, WD[4], 'wood'); R(0, L - 1, 16, 1, WD[6], 'wood');
        for (let y = L; y < L + 8; y += 1) for (let x = 0; x < 16; x += 1) b.set(x, y, (y - L) % 3 === 2 ? WD[2] : (y - L) % 3 === 0 ? WD[5] : WD[4], 'wood');
        for (const x of [4, 11]) for (let y = L; y < L + 8; y += 1) { b.set(x, y, WD[1], 'wood'); b.set(x - 1, y, WD[6], 'wood'); }
        R(0, L, 1, 8, ST[4], 'steel'); R(15, L, 1, 8, ST[2], 'steel');
        wheels();
      } else if (kind === 'coach') {
        across(0, L, 0, pick(CAB, [4, 3, 3, 2, 4, 3, 3, 3, 3, 3, 2, 0, 2, 2, 1, 1]), 'red');
        R(0, 0, 16, 1, CAB[4], 'red'); R(4, 0, 8, 2, CAB[3], 'red'); R(4, L - 2, 8, 2, CAB[2], 'red'); R(0, L - 1, 16, 1, CAB[1], 'red');
        for (let y = 5; y < L - 4; y += 6) R(7, y, 2, 1, BOILER[1]);
        R(0, L, 16, 8, COACH[2], 'wood'); R(0, L, 16, 1, COACH[0], 'wood'); R(0, L + 1, 1, 7, COACH[3], 'wood'); R(15, L + 1, 1, 7, COACH[1], 'wood'); R(0, L + 5, 16, 1, CAB[2], 'red');
        R(5, L + 1, 6, 7, '#7a4a30', 'wood'); R(6, L + 2, 4, 2, GLASS[1], 'glass'); b.set(6, L + 2, GLASS[2], 'glass'); b.set(9, L + 5, BRASS[3], 'gold');
        R(1, L + 2, 3, 2, GLASS[1], 'glass'); R(12, L + 2, 3, 2, GLASS[1], 'glass');
        wheels();
      } else {
        across(0, L, 0, pick(CAB, [3, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 1, 0]), 'red'); R(0, 0, 16, 1, CAB[3], 'red'); R(0, L - 1, 16, 1, CAB[0], 'red');
        // the cupola: its roof, and its south windows
        R(3, 4, 10, 8, CAB[3], 'red'); R(3, 4, 10, 1, CAB[4], 'red'); R(3, 4, 1, 8, CAB[4], 'red'); R(12, 5, 1, 7, CAB[1], 'red');
        R(3, 12, 10, 4, CAB[2], 'red'); R(3, 12, 10, 1, CAB[0], 'red'); R(5, 13, 2, 2, LAMP, 'gold'); R(9, 13, 2, 2, LAMP, 'gold'); R(13, 6, 1, 10, CAB[0], 'red');
        R(0, L, 16, 8, CAB[3], 'red'); R(0, L, 16, 1, CAB[0], 'red'); R(0, L + 1, 1, 7, CAB[4], 'red'); R(15, L + 1, 1, 7, CAB[1], 'red');
        R(6, L + 1, 4, 7, CAB[1], 'red'); R(7, L + 2, 2, 2, LAMP, 'gold'); R(1, L + 6, 4, 1, BOILER[1]); R(11, L + 6, 4, 1, BOILER[1]);
        b.set(2, L + 2, dir === 'n' ? '#ff5a4a' : LAMP, 'gold'); b.set(13, L + 2, dir === 'n' ? '#ff5a4a' : LAMP, 'gold');
        wheels();
      }
    });
  });
}

/** Top views for the north-south runs: a car seen from above, its front to the south. */
export function carTop(kind) {
  const L = { loco: 30, tender: 14, gondola: 22, coach: 26, caboose: 20 }[kind];
  return sheet(22, L + 8, (px) => spr(px, 4, 4, 14, L, (b) => {
    for (let y = 0; y < L; y += 1) for (let x = 0; x < 14; x += 1) {
      let c;
      if (kind === 'loco') {
        if (y < 10) c = x < 2 || x > 11 ? CAB[1] : CAB[3]; // cab roof
        else { const d = Math.abs(x - 6.5); c = d < 2 ? BOILER[4] : d < 4 ? BOILER[3] : d < 5.5 ? BOILER[2] : BOILER[1]; if (x < 1 || x > 12) continue; }
      } else if (kind === 'tender') c = x < 1 || x > 12 || y < 1 ? BOILER[2] : h2(x, y, 5) < 0.5 ? '#2a2a34' : '#14121a';
      else if (kind === 'gondola') c = x < 1 || x > 12 || y < 1 || y > L - 2 ? WD[5] : WD[2];
      else c = x < 2 || x > 11 ? CAB[1] : CAB[2];
      b.set(x, y, c, 'dark');
    }
    if (kind === 'loco') {
      for (const yy of [14, 21]) for (let x = 1; x < 13; x += 1) b.set(x, yy, BRASS[2], 'gold');
      for (let y = 22; y < 27; y += 1) for (let x = 4; x < 10; x += 1) if (inEll(x, y, 7, 24.5, 3, 2.5)) b.set(x, y, y < 24 ? '#3a3848' : '#0e0c14', 'dark');
      b.rect(5, L - 2, 4, 2, '#fff8c0', 'gold');
      b.rect(5, 15, 4, 3, BRASS[3], 'gold');
    }
    if (kind === 'caboose') { b.rect(4, 6, 6, 8, CAB[4], 'red'); b.rect(5, 7, 4, 6, '#f8d880', 'gold'); }
    if (kind === 'coach') for (let y = 2; y < L - 2; y += 4) b.rect(6, y, 2, 2, CAB[4], 'red');
  }));
}

// ---------- the bison of the geyser ----------

const BI = { cape: ['#261719', '#3c2720', '#563a2a', '#735034', '#966c40'], coat: ['#4a3024', '#66442e', '#84603a', '#a47a48', '#c09458'], horn: ['#fff6e4', '#d8ccb8'] };

/**
 * A bison, facing east: the great dark shaggy hump and head, the paler slim hindquarters, a
 * beard, a short horn. mood: 'graze' (head down), 'shock' (stiff, eyes wide, fur on end),
 * 'fly' (legs splayed, eyes wide), 'run' (frame 0 or 1).
 */
export function bisonSprite(mood = 'graze', frame = 0) {
  const puff = mood === 'shock' || mood === 'fly';
  return sheet(44, 36, (px) => {
    if (mood !== 'fly') { px(9, 32, SHADOW, 26, 1); px(11, 33, SHADOW, 22, 1); }
    spr(px, 5, 8, 34, 24, (b) => {
      const s = (x, y, c, t = 'horse') => b.set(x, y, c, t);
      const C = BI.cape; const B = BI.coat; const INKY = '#120a0c';
      // legs: [x, how far the hoof swings, far side?, front?]
      const run = frame ? 1 : -1;
      const LEGS = mood === 'fly' ? [[9, 0, 1, 0, 5], [22, 2, 1, 1, 5], [5, -4, 0, 0, 6], [19, 4, 0, 1, 6]]
        : mood === 'run' ? [[9, -3 * run, 1, 0, 7], [22, 3 * run, 1, 1, 7], [5, 3 * run, 0, 0, 7], [19, -3 * run, 0, 1, 7]]
          : mood === 'shock' ? [[9, 1, 1, 0, 7], [23, 2, 1, 1, 7], [4, -2, 0, 0, 7], [19, -1, 0, 1, 7]]
            : [[9, 0, 1, 0, 7], [22, 0, 1, 1, 7], [5, 0, 0, 0, 7], [19, 0, 0, 1, 7]];
      const leg = ([x0, dx, far, front, n]) => {
        for (let k = 0; k < n; k += 1) {
          const x = x0 + Math.round((k / (n - 1)) * dx); const y = 15 + k;
          const lo = k >= n - 3;
          const a = far ? (front ? C[0] : B[0]) : front ? (lo ? C[1] : C[2]) : lo ? B[1] : B[2];
          const c2 = far ? (front ? C[0] : B[0]) : front ? C[0] : B[0];
          s(x, y, a); s(x + 1, y, c2); if (!lo && !far) s(x + 2, y, c2);
        }
        const hx = x0 + dx; s(hx, 15 + n, INKY, 'dark'); s(hx + 1, 15 + n, INKY, 'dark'); if (!far) s(hx + 2, 15 + n, INKY, 'dark');
      };
      LEGS.filter((l) => l[2]).forEach(leg);
      // the tail: hanging, or up like a flag
      if (mood === 'graze') { s(1, 9, B[1]); s(0, 10, B[1]); s(0, 11, B[0]); s(0, 12, B[0]); s(-1, 13, C[0]); s(0, 13, C[0]); s(-1, 14, C[0]); }
      else { s(1, 8, B[1]); s(0, 7, B[1]); s(0, 6, B[0]); s(-1, 5, B[0]); s(-1, 4, C[0]); s(-2, 3, C[0]); s(-1, 3, C[0]); }
      // hindquarters and barrel: the paler coat, light along the back
      for (let y = 5; y < 18; y += 1) for (let x = 1; x < 24; x += 1) {
        if (!(inEll(x, y, 8, 11.5, 6.8, 5.3) || inEll(x, y, 15, 11.5, 8, 5.2))) continue;
        const v = (y - 6) / 11 + (x < 4 ? 0.12 : 0) + (h2(x, y, 31) - 0.5) * 0.1;
        s(x, y, B[v < 0.1 ? 4 : v < 0.3 ? 3 : v < 0.62 ? 2 : v < 0.86 ? 1 : 0]);
      }
      LEGS.filter((l) => !l[2] && !l[3]).forEach(leg);
      // the hump and the shaggy cape over the shoulders, hanging in a fringe down the forelegs
      for (let y = 0; y < 21; y += 1) for (let x = 12; x < 28; x += 1) {
        const fringe = y > 14 && x > 15 && x < 25 && y < 17 + Math.floor(h2(x, 7, 5) * 3.4);
        if (!(inEll(x, y, 20, 8.5, 7, 8.2) || fringe)) continue;
        let v = (y - 0.5) / 15 + (x - 20) * 0.028;
        if (h2(x, 0, 9) < 0.34 && y % 4 !== 1) v += 0.14; // locks of fur
        s(x, y, C[v < 0.1 ? 4 : v < 0.27 ? 3 : v < 0.56 ? 2 : v < 0.84 ? 1 : 0]);
      }
      LEGS.filter((l) => !l[2] && l[3]).forEach(leg);
      // the head: low to graze, up when it is running or startled
      const hx = mood === 'graze' ? 27 : 28; const hy = mood === 'graze' ? 14 : 9;
      for (let y = -5; y <= 5; y += 1) for (let x = -4; x <= 5; x += 1) {
        const X = hx + x; const Y = hy + y;
        const inHead = inEll(X, Y, hx + 0.5, hy + 0.5, 4.4, 5.2) || (x >= 2 && x <= 5 && y >= 0 && y <= 4 && !(x === 5 && (y === 0 || y === 4)));
        if (inHead) s(X, Y, x === -4 || (x === -3 && Math.abs(y) > 2) ? C[0] : y < -2 ? C[4] : y < 1 ? C[3] : x > 1 && y < 4 ? '#6e4a3c' : y > 2 ? C[1] : C[2]);
      }
      s(hx + 5, hy + 3, INKY, 'dark'); s(hx + 5, hy + 2, '#3a2228'); s(hx + 3, hy + 4, '#3a2228'); s(hx + 4, hy + 4, '#3a2228');
      // the beard
      for (let k = 0; k < 4; k += 1) for (let x = 0; x < 3 - (k > 1 ? 1 : 0) - (k > 2 ? 1 : 0); x += 1) s(hx + x, hy + 6 + k, k % 2 ? C[0] : C[1]);
      // the horn, curving up
      s(hx - 2, hy - 4, BI.horn[1], 'bone'); s(hx - 2, hy - 5, BI.horn[0], 'bone'); s(hx - 1, hy - 6, BI.horn[0], 'bone'); s(hx, hy - 6, BI.horn[0], 'bone');
      // the eye: a calm glint, or a big round shocked eye
      if (puff) { for (let y = -3; y <= 0; y += 1) for (let x = 0; x <= 3; x += 1) if (!((x === 0 || x === 3) && (y === -3 || y === 0))) s(hx + x, hy - 1 + y, '#ffffff', 'white'); s(hx + 2, hy - 2, INKY, 'dark'); s(hx + 2, hy - 3, INKY, 'dark'); }
      else { s(hx + 2, hy - 1, INKY, 'dark'); s(hx + 1, hy - 1, '#f4e6cc', 'bone'); }
      // fur standing on end
      if (puff) for (let x = 2; x < 27; x += 2) {
        let top = -9; for (let y = -4; y < 12; y += 1) if (b.get(x, y)) { top = y; break; }
        if (top === -9 || x >= hx - 2) continue;
        const c = x > 12 ? C[3] : B[4];
        s(x, top - 1, c); s(x, top - 2, c); if (x % 4 === 0) s(x + (x > 12 ? 1 : -1), top - 3, c);
      }
    }, { outline: (tag, side) => { const t = (tag || '').split(':')[0]; return t === 'bone' || t === 'white' ? '#6a5a56' : side === 'top' || side === 'left' ? '#3a2420' : '#140c10'; } });
  });
}

/** The bison tumbling through the air: the fly pose turned a quarter at a time (crisp pixels). */
export function bisonTumble(q) {
  const src = bisonSprite('fly');
  const c = document.createElement('canvas'); c.width = src.height; c.height = src.width;
  if (q % 2 === 0) { c.width = src.width; c.height = src.height; }
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  g.translate(c.width / 2, c.height / 2); g.rotate((q * Math.PI) / 2); g.drawImage(src, -src.width / 2, -src.height / 2);
  return c;
}

// ---------- the mine ----------

/** The old prospector: big white beard, floppy hat, red shirt, a pickaxe up. frame 0/1 runs. */
export function prospector(frame = 0) {
  return sheet(26, 30, (px) => {
    px(6, 27, SHADOW, 12, 1);
    spr(px, 4, 4, 18, 22, (b) => {
      const PAL = { h: '#5e4232', H: '#8a6a4e', i: '#a8845e', f: '#f4c09a', F: '#d89a78', E: '#1a1010', W: '#fbf8f0', w: '#d8d4cc', r: '#c84a3a', R: '#e86a52', q: '#8e2e2c', s: '#3a2a2a', b: '#4a5a7a', B: '#6478a0', c: '#33405e', o: '#2e2224', S: '#c8c8d6', t: '#8a8898', d: '#7a5236', D: '#a4744a', y: '#f0c040' };
      const TAG = { h: 'wood', H: 'wood', i: 'wood', f: 'bone', F: 'bone', E: 'dark', W: 'white', w: 'white', r: 'red', R: 'red', q: 'red', s: 'dark', b: 'blue', B: 'blue', c: 'blue', o: 'dark', S: 'steel', t: 'steel', d: 'wood', D: 'wood', y: 'gold' };
      art(b, [
        '..........tSSSSt..',
        '....hHHHh.S..D.St.',
        '...hHiiHHh...D..t.',
        '...hHHHHHh..D.....',
        '.hhhhhhhhhhhD.....',
        '...FfEffEf.D......',
        '...WfffFfWfD......',
        '..WWWWwWWWff......',
        '..WWWWWWWWRr......',
        '..RWWWWWWwrr......',
        '.RRrWWWWwrrq......',
        '.fRsrWWwrsq.......',
        '.f.srrrrrsq.......',
        '...syrrrrsq.......',
        '...BBBbbbbc.......',
        '...BBbbbbbc.......',
      ], PAL, TAG, 0, 0);
      // legs: striding
      const L = frame ? [[4, -1], [8, 2]] : [[4, 1], [8, -1]];
      for (const [x, d] of L) { for (let y = 16; y < 20; y += 1) { const xx = x + Math.round(((y - 16) / 3) * d); b.set(xx, y, PAL.B, 'blue'); b.set(xx + 1, y, PAL.b, 'blue'); b.set(xx + 2, y, PAL.c, 'blue'); } const fx = x + d; b.rect(fx, 20, 4, 2, PAL.o, 'dark'); }
    });
  });
}
export function mineCart(frame = 0) {
  return sheet(24, 18, (px) => spr(px, 4, 4, 16, 11, (b) => {
    for (let y = 2; y < 8; y += 1) for (let x = 0; x < 16; x += 1) b.set(x, y, y === 2 ? ST[4] : x < 2 ? ST[3] : ST[2], 'steel');
    for (let x = 1; x < 15; x += 1) b.set(x, 1, h2(x, frame, 2) < 0.5 ? '#f6d04a' : '#6a5a5a', 'gold');
    for (const cx of [3, 12]) { for (let y = 8; y < 11; y += 1) for (let x = cx - 1; x <= cx + 1; x += 1) b.set(x, y, ST[1], 'steel'); b.set(cx + (frame ? 1 : -1), 9, ST[4], 'steel'); }
  }));
}
export function bat(frame = 0) {
  return sheet(22, 14, (px) => spr(px, 2, 2, 18, 10, (b) => {
    const body = '#2e1e3a'; const wing = '#4a2e5e'; const wing2 = '#3a2450';
    b.rect(7, 3, 4, 5, body, 'dark'); b.set(7, 2, body, 'dark'); b.set(10, 2, body, 'dark');
    b.set(8, 4, '#ffe04a', 'gold'); b.set(9, 4, '#ffe04a', 'gold');
    const up = frame === 1;
    for (let k = 0; k < 7; k += 1) {
      const y = up ? 4 - Math.round(k * 0.6) : 4 + Math.round(k * 0.3);
      for (const [x, d] of [[6 - k, -1], [11 + k, 1]]) { b.set(x, y, wing, 'dark'); b.set(x, y + 1, k % 2 ? wing2 : wing, 'dark'); if (k > 1 && k % 2 === 0) b.set(x, y + 2, wing2, 'dark'); }
    }
  }, { outline: (t, side) => (side === 'top' || side === 'left' ? '#b89ad0' : '#120a18') }));
}
// ---------- the sky and the plain ----------

/** A vulture gliding, seen from below: long dark wings with pale fingers, a red head. */
export function vultureFly(frame = 0) {
  return sheet(36, 16, (px) => spr(px, 2, 2, 32, 12, (b) => {
    const bank = frame ? 1 : 0;
    for (let x = 0; x < 32; x += 1) {
      const d = Math.abs(x - 15.5); const lift = Math.round(d * 0.15) * (x < 16 ? 1 : -1) * bank;
      const y = 5 + (d > 3 ? Math.round((d - 3) * 0.12) : 0) + lift;
      const th = d < 4 ? 4 : d < 11 ? 3 : 2;
      for (let k = 0; k < th; k += 1) b.set(x, y + k, k === th - 1 && d > 6 ? '#c0b8c8' : d > 12 ? '#3e3848' : '#2a2430', 'dark');
      if (d > 12 && x % 2 === 0) b.set(x, y + th, '#2a2430', 'dark'); // fingered tips
    }
    b.rect(14, 3, 4, 7, '#2a2430', 'dark'); b.rect(15, 1, 2, 2, '#d85050', 'red'); b.set(15, 0, '#d85050', 'red');
    b.rect(14, 10, 4, 2, '#2a2430', 'dark');
  }, { outline: (t, side) => (side === 'bottom' || side === 'right' ? '#120e18' : '#5a5066') }));
}
export function tumbleweed(frame = 0) {
  return sheet(16, 15, (px) => spr(px, 1, 1, 14, 13, (b) => {
    for (let a = 0; a < 90; a += 1) { const t = a * 2.39996 + frame * 0.6; const r = 1 + (a % 6) * 1.05; b.set(Math.round(7 + Math.cos(t) * r), Math.round(6.5 + Math.sin(t) * r * 0.92), a % 4 === 0 ? '#e8c890' : a % 3 ? '#b08850' : '#7a5a34', 'hay'); }
  }, { outline: (t, side) => (side === 'bottom' ? 'rgba(60,24,40,0.5)' : null) }));
}
export function nugget() {
  return sheet(10, 9, (px) => spr(px, 2, 2, 6, 5, (b) => { for (let y = 0; y < 5; y += 1) for (let x = 0; x < 6; x += 1) if (inEll(x, y, 3, 2.5, 3.2, 2.6)) b.set(x, y, x + y < 3 ? '#fff4a0' : x + y < 6 ? '#f6c83a' : '#b8801e', 'gold'); }));
}
/** A letter-grid drawing: each row a string, pal maps letters to colors ('.' empty); tags maps letters to a material (or one tag for all). */
function art(b, rows, pal, tags = 'horse', X = 0, Y = 0) {
  rows.forEach((r, y) => { for (let x = 0; x < r.length; x += 1) { const c = pal[r[x]]; if (c) b.set(X + x, Y + y, c, typeof tags === 'string' ? tags : (tags[r[x]] || tags._)); } });
}
/** A soft outline for the little animals: lighter toward the light, darker underneath. */
const critterEdge = (lit, dark) => (tag, side) => (side === 'top' || side === 'left' ? lit : dark);

/** A prairie dog standing up on its hind legs to look around, paws together. */
export function prairieDog() {
  return sheet(14, 16, (px) => spr(px, 2, 2, 10, 12, (b) => {
    art(b, [
      '...LLLL...',
      '..LLLLLL..',
      '..LELLEL..',
      '..LLNNLL..',
      '...CCCC...',
      '..LCCCCM..',
      '.LLpCCpMM.',
      '.LLCCCCMM.',
      '.LLCCCCMM.',
      '.LLCCCCMM.',
      '.LMLCCMMM.',
      '..MM..MM..',
    ], { L: '#dcae6e', M: '#b4824c', C: '#f6e0b4', E: '#1a1010', N: '#4a2a24', p: '#8e5e34' }, { E: 'dark', _: 'horse' });
  }, { outline: critterEdge('#8a5a34', '#4a2c22') }));
}
/** A horse, facing east: coat (HORSE_COATS) and pose (HORSE_POSES: a name or its number). 44 x 34, hooves on row 30. */
export function horseSprite(coat, pose = 0) {
  return sheet(HORSE.w + 4, HORSE.h + 3, (px) => horseF(px, 2, 2, coat, 1, pose));
}
/** A dairy cow, facing east: black and white patches, a pink nose, a bell. frame 1 steps. */
export function cow(frame = 0) {
  return sheet(36, 26, (px) => {
    px(7, 22, SHADOW, 20, 1); px(9, 23, SHADOW, 16, 1);
    spr(px, 3, 3, 30, 19, (b) => {
      const PAL = { W: '#ffffff', w: '#e8e2de', g: '#bcb4ba', K: '#2a2430', k: '#4a4254', P: '#f8b4bc', p: '#d88894', H: '#f0e6d0', E: '#1a1010', B: '#f0c040', U: '#f8b4bc', O: '#3a2a2e' };
      const TAG = { K: 'dark', k: 'dark', E: 'dark', O: 'dark', P: 'red', p: 'red', U: 'red', B: 'gold', H: 'bone', _: 'white' };
      // far legs, then the body, then near legs
      const legs = (far) => (frame ? [[4, 1], [7, -1], [15, -1], [18, 1]] : [[4, 0], [7, 0], [15, 0], [18, 0]]).forEach(([x, d], i) => {
        if ((i % 2 === 1) !== far) return;
        for (let y = 11; y < 17; y += 1) { const xx = x + (y > 13 ? d : 0); b.set(xx, y, far ? PAL.g : PAL.W, 'white'); b.set(xx + 1, y, far ? PAL.g : PAL.w, 'white'); }
        const hx = x + d; b.set(hx, 17, PAL.O, 'dark'); b.set(hx + 1, 17, PAL.O, 'dark');
      });
      legs(true);
      art(b, [
        '......................H.....',
        '.....................HWWW...',
        '....................kWWWWW..',
        '...WWWKKKkWWWWWWKkkkKWWEWWW.',
        '..WWWKKKKKKWWWWKKKKKWWWWWWWP',
        '.wWWWKKKKKKWWWWWKKKKWWWWWWPP',
        'w.wWWWKKKKWWWWWWWKKKWWWWWpEp',
        'w.wWWWWKKWWWWKKWWWWWwwwwwpp.',
        'w.wWWWWWWWWWKKKKWWWWwB......',
        'w.wwWWWWWWWWKKKKWWWww.......',
        'K..wwwWWWWWWWKKWWWww........',
        'K..wwwwwUUwwwwwwwww.........',
      ], PAL, TAG, 0, 0);
      legs(false);
    }, { outline: (tag, side) => { const t = (tag || '').split(':')[0]; return t === 'dark' ? '#120c14' : t === 'red' ? '#8a4a58' : side === 'top' || side === 'left' ? '#8e8690' : '#4a424e'; } });
  });
}
/** The roadrunner, facing east: a streaky body, a long tail held up, a crest, legs flying. */
export function roadrunner(frame = 0) {
  return sheet(30, 22, (px) => spr(px, 2, 3, 26, 16, (b) => {
    const PAL = { c: '#2a2a44', L: '#8a745c', l: '#a89074', E: '#1a1010', b: '#3a3040', r: '#e85a3a', S: '#5e4e42', s: '#f0dcb8', C: '#f4e6c8', D: '#3e3440', d: '#5a4c58', T: '#f4f0e8' };
    art(b, [
      '................cc........',
      'T..............ccll.......',
      'Dd.............lErlbbbb...',
      '.Dd...........llll........',
      '..Dd..........lLL.........',
      '..DDd.SsSsSsSlLL..........',
      '...DDSsSsSsSsSLL..........',
      '....SSsSsSsSsSCC..........',
      '.....SSSSSSCCCC...........',
      '.......SSCCC..............',
    ], PAL, { E: 'dark', b: 'dark', c: 'dark', r: 'red', _: 'horse' });
    const LEG = '#e0a850'; const leg = (pts) => pts.forEach(([x, y]) => b.set(x, y, LEG, 'gold'));
    if (frame) { leg([[9, 10], [10, 11], [11, 12], [10, 13], [9, 13], [8, 10], [7, 11], [8, 12]]); }
    else { leg([[10, 10], [11, 11], [12, 12], [13, 13], [14, 13], [15, 13], [8, 10], [7, 11], [6, 12], [5, 13], [4, 13], [4, 12]]); }
  }, { outline: critterEdge('#6a5848', '#2a1e24') }));
}
/** The coyote, facing east: scruffy, big ears, a bushy tail; frame 0/1 run, 2 sits panting with its tongue out. */
export function coyote(frame = 0) {
  const PAL = { D: '#5a4436', M: '#8a6a4e', L: '#b08a62', H: '#d2ac7c', C: '#f0dcb4', E: '#1a1010', N: '#1a1010', R: '#f07a8a', K: '#2e2224' };
  const TAG = { E: 'dark', N: 'dark', R: 'red', _: 'horse' };
  return sheet(34, 24, (px) => {
    px(8, 20, SHADOW, 18, 1); px(10, 21, SHADOW, 14, 1);
    spr(px, 3, 3, 28, 17, (b) => {
      if (frame === 2) {
        art(b, [
          '.............D..D...',
          '.............HD.HD..',
          '.............HHHHHH.',
          '............HHHEHHHN',
          '...........LHHHCCCC.',
          '..........LLHHCCRR..',
          '.........LLLHHCC.R..',
          '........MLLLHCC.....',
          '.......MMLLLMCC.....',
          '......MMMLLMMCC.....',
          '.....MMMMMMMMCC.....',
          '.....MMMMMMDMCM.....',
          'KDMM.MMMMMMDMCM.....',
          '.KDMMMMMMMDDMCMM....',
        ], PAL, TAG, 4, 3);
        return;
      }
      const run = frame ? 1 : -1;
      const leg = (x0, dx, far) => { for (let k = 0; k < 6; k += 1) { const x = x0 + Math.round((k / 5) * dx); b.set(x, 9 + k, far ? PAL.D : k > 3 ? PAL.D : PAL.M, 'horse'); if (k < 3 && !far) b.set(x + 1, 9 + k, PAL.D, 'horse'); } };
      leg(9, 3 * run, true); leg(19, -3 * run, true);
      art(b, [
        '....................D..D....',
        '....................HD.HD...',
        '....................HHHHHH..',
        '...........LLLLLLLLHHHEHHHN.',
        '..DML...LLLLLLLLLLLLHHHCCC..',
        '.DMMLLLLLLMMMMMMMLLLLCCC....',
        'KMMMLLMMMMMMMMMMMMMLCC......',
        'KDM...MMMCCCCCCCMMMM........',
        '.K.....MM.......MMM.........',
      ], PAL, TAG, 0, 1);
      leg(7, -3 * run, false); leg(17, 3 * run, false);
    }, { outline: critterEdge('#5a4034', '#2a1a1e') });
  });
}
export { horseF, HORSE, HORSE_POSES, HORSE_COATS };
