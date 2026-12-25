// The Florida Keys' moving things, drawn once each onto little canvases, one art pixel to one
// village pixel, facing right (keyslife.js turns them round): the boat, the crocodile that says it
// is a log, the flamingos, the tiny deer, the sharks (and the ones that only look like sharks), the
// pelican with the pie, Hemingway's six-toed cats, the chickens, the iguana that falls out of trees.
//
// Bigger ones are built from limbs (limb(): a rounded stroke from one point to another, fat at one
// end or the other, lit from the upper left), the small ones are letter grids.

import { bayer, Buf, clamp, inEll, pixelBuffer, grid } from './pixelkit.js';
import { KY } from './keysart.js';

const INK = KY.ink;
const CROC = ['#26382e', '#3c5440', '#587050', '#7a8e60', '#a4b07a', '#ccd09c'];
const BARK = ['#4a3036', '#6a4440', '#8c5e4c', '#ae7e5c', '#cea070', '#e8c690']; // as the driftwood on the beach (keysart.js)
const BELLY = ['#8a8460', '#b8b084', '#dcd4a8', '#f4ecc8'];
const PINK = ['#a83a64', '#d85a84', '#f47e9e', '#ffa6b8', '#ffccd2', '#ffe6e6'];
const FAWN = ['#5e3a34', '#8a5a44', '#b07a54', '#cc9a6c', '#e4bc8e', '#f6dcb4'];
const GREY = ['#2e3a5c', '#4a5c80', '#6a80a2', '#8ea6c0', '#b6cada', '#dceaf0']; // dolphins and sharks
const SANDY = ['#4e3e4a', '#75605e', '#988070', '#b8a088', '#d6c2a2', '#eee0c4']; // the nurse shark
const MANA = ['#4a4a62', '#66687e', '#84889a', '#a4aab4', '#c4cace', '#e0e4e2'];
const HULL = ['#3a6a2e', '#5a942e', '#84bc3c', '#aedc58', '#d8f48c'];
const WOOD = KY.wood; const WHITE = KY.white;

/** A canvas w x h with a sprite painted on it: paint(b) draws into a Buf, then it is outlined. */
export function sheet(w, h, paint, edge = {}) {
  const out = pixelBuffer(w, h);
  const b = new Buf(w - 2, h - 2, 1);
  paint(b);
  b.outline((t, side) => {
    const base = String(t || '').split(':')[0];
    if (base === 'none') return null;
    const e = edge[base] || edge.all || INK;
    return Array.isArray(e) ? (side === 'bottom' || side === 'right' ? e[1] : e[0]) : e;
  });
  b.blit(out.px, 1, 1);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  out.put(c.getContext('2d'));
  return c;
}
/** A rounded stroke from (x0, y0) as fat as r0 to (x1, y1) as fat as r1, shaded from palette P round step `mid`. */
export function limb(b, x0, y0, r0, x1, y1, r1, P, tag, mid = 3, o = {}) {
  const dx = x1 - x0; const dy = y1 - y0; const len = dx * dx + dy * dy || 1;
  const R = Math.max(r0, r1) + 1;
  for (let y = Math.floor(Math.min(y0, y1) - R); y <= Math.max(y0, y1) + R; y += 1) for (let x = Math.floor(Math.min(x0, x1) - R); x <= Math.max(x0, x1) + R; x += 1) {
    const u = clamp(((x + 0.5 - x0) * dx + (y + 0.5 - y0) * dy) / len, 0, 1);
    const r = r0 + (r1 - r0) * u;
    const ex = x + 0.5 - x0 - dx * u; const ey = y + 0.5 - y0 - dy * u;
    if (Math.hypot(ex, ey) > r) continue;
    const l = mid - (ex * 0.45 + ey * 1.05) / Math.max(r, 1) * (o.k ?? 1.5);
    b.set(x, y, P[clamp(Math.round(l + (bayer(x, y) - 0.5) * 0.7), 0, P.length - 1)], tag);
  }
}
/** Runs of limbs: each [x, y, r], joined up. */
export const chain = (b, pts, P, tag, mid, o) => { for (let i = 1; i < pts.length; i += 1) limb(b, ...pts[i - 1], ...pts[i], P, tag, mid, o); };
/** A letter grid on its own canvas, with a dark line round it (or another colour's). */
const rows = (list, pal, edge = INK) => { const w = Math.max(...list.map((r) => r.length)); return sheet(w + 2, list.length + 2, (b) => grid((x, y, c) => b.set(x, y, c, 'a'), 0, 0, list, pal), { a: edge }); };

// ---------- the Key Lime ----------

/** The boat from the side: a little lime green skiff with a white rail, a bench, a flag and a motor. 46 x 26, the water line at row 22. */
export const boatSide = (f = 0) => sheet(46, 26, (b) => {
  // the motor on the back
  b.rect(1, 8, 5, 4, '#4a4a66', 'dark'); b.rect(1, 8, 5, 1, '#8a8aa8', 'dark'); b.rect(1, 9, 1, 3, '#6a6a88', 'dark'); b.rect(2, 10, 3, 1, '#ff7a5a', 'dark'); b.rect(3, 12, 2, 8, '#34344c', 'dark'); b.rect(6, 9, 4, 1, '#34344c', 'dark');
  // its inside, over the near rail
  for (let x = 6; x < 38; x += 1) b.set(x, 11, x % 6 === 0 ? WOOD[2] : WOOD[4], 'hull');
  // the hull: straight at the back, swept up to a point in front
  for (let x = 5; x < 43; x += 1) {
    const u = (x - 5) / 38;
    const top = 12 - Math.round(4.2 * Math.max(0, u - 0.45) ** 1.7 * 3);
    const bottom = u < 0.72 ? 21 : 21 - Math.round(((u - 0.72) / 0.28) ** 1.6 * 11);
    for (let y = top; y <= bottom; y += 1) {
      const d = y - top;
      let c = d === 0 ? WHITE[4] : d === 1 ? WHITE[2] : HULL[clamp(Math.round(3.4 - (d - 2) * 0.42 - (u > 0.8 ? 0.6 : 0) + (bayer(x, y) - 0.5) * 0.7), 0, 4)];
      if (d === 5) c = '#fff6d8'; // a cream line down her side
      b.set(x, y, c, 'hull');
    }
  }
  // the bench the buddy sits on shows either side of it
  b.rect(14, 10, 14, 1, WOOD[5], 'hull');
  // half a lime painted on her bow
  for (let y = -3; y <= 0; y += 1) for (let x = -3; x <= 3; x += 1) if (Math.hypot(x, y) < 3.4) b.set(32 + x, 17 + y, Math.hypot(x, y) > 2.4 ? '#3a7a2a' : x === 0 || x === y || x === -y ? '#f4ffd0' : '#b8ec50', 'hull');
  // a flag that flaps
  b.rect(39, 0, 1, 9, WHITE[3], 'hull');
  for (let x = 0; x < 6; x += 1) for (let y = 0; y < 4; y += 1) b.set(38 - x, y + ((x + f) % 4 < 2 ? 0 : 1), y < 2 ? '#ff7a6a' : '#fff6d8', 'hull');
}, { hull: ['#4a6a4a', '#2c4038'], dark: INK });
/** The boat coming (n false) or going away (n true), a pointed bow and curved sides: 26 x 32, the water line at row 27. */
export const boatEnd = (n = false) => sheet(26, 32, (b) => {
  // her rail seen from a little above: half as wide as `hw` at row y, from the far end to the near one
  const y0 = n ? 1 : 5; const y1 = n ? 18 : 22;
  const hw = (y) => { const u = (y - y0) / (y1 - y0); const v = n ? 1 - u : u; return v < 0.45 ? 9.4 + v * 2.6 : 10.6 * Math.sqrt(Math.max(0, 1 - ((v - 0.45) / 0.56) ** 2.2)); };
  if (!n) { b.rect(9, 0, 7, 5, '#4a4a66', 'dark'); b.rect(9, 0, 7, 1, '#9a9ab8', 'dark'); b.rect(10, 2, 5, 1, '#ff7a5a', 'dark'); }
  // the hull under the rail: it hangs down from the rail's near edge
  for (let x = 1; x < 24; x += 1) {
    let e = -1; for (let y = y0; y <= y1; y += 1) if (Math.abs(x - 12) <= hw(y)) e = y;
    if (e < 0) continue;
    const foot = n ? 27 - Math.round((Math.abs(x - 12) / 11) ** 4 * 3) : Math.min(28, e + 7 - Math.round((Math.abs(x - 12) / 11) ** 2 * 2));
    for (let y = e; y < foot; y += 1) { const d = y - e; b.set(x, y, d === 3 ? '#fff6d8' : !n && x === 12 ? HULL[4] : HULL[clamp(Math.round(3.5 - d * 0.32 - (x > 12 ? 1.1 : 0) + (bayer(x, y) - 0.5) * 0.6), 0, 4)], 'hull'); }
  }
  // inside: boards, a bench, and the white rail all round
  for (let y = y0; y <= y1; y += 1) for (let x = 1; x < 24; x += 1) {
    const dx = Math.abs(x - 12); if (dx > hw(y)) continue;
    const rim = dx > hw(y) - 1.6 || dx > hw(y - 1.4) || dx > hw(y + 1.4) || y < y0 + 1 || (n && y > y1 - 2);
    b.set(x, y, rim ? (dx > hw(y) - 0.7 || x < 12 ? WHITE[4] : WHITE[2]) : x < 12 - hw(y) + 3.4 ? WOOD[1] : (x + 40) % 4 === 0 ? WOOD[2] : WOOD[4], 'hull');
  }
  b.rect(4, n ? 11 : 12, 17, 2, WOOD[5], 'hull'); b.rect(4, n ? 13 : 14, 17, 1, WOOD[1], 'hull');
  if (n) { b.rect(9, 14, 7, 7, '#4a4a66', 'dark'); b.rect(9, 14, 7, 1, '#9a9ab8', 'dark'); b.rect(9, 15, 1, 6, '#6e6e8e', 'dark'); b.rect(10, 17, 5, 1, '#ff7a5a', 'dark'); b.rect(11, 21, 3, 7, '#34344c', 'dark'); }
}, { hull: ['#4a6a4a', '#2c4038'], dark: INK });

// ---------- the crocodile ----------

/**
 * The crocodile, 60 x 20, its feet on row 18. pose: 'log' (flat out, and just like a log: bark,
 * a knot, a broken branch), 'peek' (the log has an eye!), 'up' (on its feet, eyes wide, mouth a little open), 'run0', 'run1'.
 */
export const croc = (pose) => sheet(62, 22, (b) => {
  const low = pose === 'log' || pose === 'peek'; const skin = low ? BARK : CROC;
  const y = low ? 14 : 10; const step = pose === 'run1' ? 1 : 0;
  // the far legs
  if (!low) { limb(b, 21, y + 3, 2, 18 + step * 5, 18, 1.4, skin, 'croc', 1); limb(b, 38, y + 3, 2, 41 - step * 5, 18, 1.4, skin, 'croc', 1); }
  // tail, body, neck, head
  chain(b, [[1, low ? 17 : 9 + step * 4, 0.7], [8, low ? 16.5 : 11 + step * 2, 1.7], [16, y + 1.6, 3], [22, y + 0.6, 4.2]], skin, 'croc', 2.6);
  limb(b, 22, y + 0.6, 4.4, 36, y + 0.6, 4.6, skin, 'croc', 2.6);
  chain(b, [[36, y + 0.6, 4.4], [43, y + 0.8, 3.4]], skin, 'croc', 2.8);
  const hy = low ? y + 1 : y - 0.5;
  if (low) limb(b, 45, hy, 3.2, 57, hy + 1, 1.8, skin, 'croc', 2.8);
  else { // the jaw hanging open
    limb(b, 45, hy + 2.6, 2, 56, hy + 5, 1, skin, 'croc', 2); limb(b, 45, hy - 0.4, 3, 57, hy - 1.6, 1.6, skin, 'croc', 3);
    for (let x = 48; x < 58; x += 1) { b.set(x, Math.round(hy + 1.8 + (x - 48) * 0.12), '#c0485a', 'croc'); if (x % 2) { b.set(x, Math.round(hy + 1.2 - (x - 48) * 0.06), '#fffbe8', 'croc'); b.set(x, Math.round(hy + 2.8 + (x - 48) * 0.18), '#fffbe8', 'croc'); } }
  }
  // the pale belly line and the bumps down its back
  if (!low) for (let x = 14; x < 44; x += 1) { const yy = Math.round(y + 4.2); if (b.get(x, yy)) b.set(x, yy, BELLY[x % 3 ? 1 : 2], 'croc'); }
  if (!low) for (let x = 5; x < 43; x += 3) { for (let yy = 0; yy < 20; yy += 1) if (b.get(x, yy)) { b.set(x, yy - 1, skin[1], 'croc'); b.set(x + 1, yy, skin[4], 'croc'); break; } }
  // its eye, on a bump
  const ex = 45; const ey = Math.round(hy - 3.6);
  if (pose !== 'log') { b.rect(ex - 1, ey, 4, 2, skin[3], 'croc'); b.rect(ex - 1, ey, 4, 1, skin[4], 'croc'); }
  if (pose === 'log') { /* no eye to be seen */ } else if (pose === 'peek') { b.rect(ex - 1, ey, 4, 3, '#ffe27a', 'croc'); b.rect(ex + 1, ey, 1, 3, INK, 'croc'); b.rect(ex - 1, ey - 1, 4, 1, BARK[1], 'croc'); } else { b.rect(ex - 1, ey - 2, 4, 4, '#fffef0', 'croc'); b.rect(ex + 1, ey - 1, 1, 2, INK, 'croc'); }
  if (!low) b.set(56, Math.round(hy - (low ? 0 : 2.6)), skin[0], 'croc');
  // the near legs
  if (!low) { limb(b, 24, y + 3, 2.2, 27 - step * 6, 18, 1.5, skin, 'croc', 2.6); limb(b, 36, y + 3, 2.2, 33 + step * 6, 18, 1.5, skin, 'croc', 2.6); }
  if (low) { // the disguise: long cracks in the bark, a knot, a broken branch and a twig with one leaf
    for (const [x, yy, w] of [[8, 1, 7], [19, -1, 9], [24, 2, 12], [33, 0, 7], [43, 1, 9], [14, 3, 6], [38, 3, 5]]) b.rect(x, y + yy, w, 1, BARK[1], 'croc');
    b.rect(29, y - 2, 5, 3, BARK[1], 'croc'); b.rect(30, y - 1, 3, 1, BARK[4], 'croc'); b.set(31, y - 1, BARK[0], 'croc');
    limb(b, 20, y - 2, 1.8, 17, y - 7, 1.4, BARK, 'croc', 3); b.rect(16, y - 8, 3, 1, BARK[5], 'croc');
    b.rect(38, y - 6, 1, 3, BARK[1], 'croc'); b.rect(39, y - 8, 3, 2, KY.leaf[4], 'croc'); b.set(41, y - 8, KY.leaf[5], 'croc');
  }
}, { croc: pose === 'log' || pose === 'peek' ? ['#4a3036', '#2e1e2a'] : ['#33483a', '#1c2a26'] });
/** Swimming: only its eyes, its nose and the bumps show. 40 x 7. */
export const crocSwim = () => rows([
  '............................YK........',
  '...........................gKKg.......',
  '..g...g..gg.ggg..gggg.gg..gGGGGg...gg.',
  '.gGg.gGggGGgGGGggGGGGgGGggGGGGGGggggGg',
], { g: CROC[2], G: CROC[3], K: INK, Y: '#ffe27a' }, '#22423e');

// ---------- the flamingos ----------

/** 20 x 30, feet on row 28. pose: 'sleep' (one leg, head tucked), 'look' (neck up), 'step0', 'step1', 'eat', 'flat' (fallen on its side: 32 x 14). */
export const flamingo = (pose) => {
  if (pose === 'flat') return sheet(34, 14, (b) => {
    b.rect(20, 5, 12, 1, PINK[1], 'leg'); b.rect(19, 9, 6, 1, PINK[1], 'leg'); b.rect(25, 7, 1, 2, PINK[1], 'leg'); b.rect(31, 4, 1, 3, PINK[1], 'leg');
    limb(b, 10, 7, 4, 17, 7.5, 3.4, PINK, 'pink', 3);
    chain(b, [[8, 6, 1.5], [4, 9.5, 1.4], [2.5, 6, 1.6]], PINK, 'pink', 3);
    b.set(2, 5, '#ffffff', 'pink'); b.set(3, 5, INK, 'pink'); b.rect(0, 7, 1, 3, '#fff0e8', 'pink'); b.set(0, 10, INK, 'pink');
  }, { pink: ['#b84a74', '#8a3058'], leg: '#a8406a' });
  return sheet(22, 32, (b) => {
    const step = pose === 'step1' ? 1 : 0; const walk = pose.startsWith('step');
    // legs
    if (pose === 'sleep') { b.rect(9, 19, 1, 10, PINK[1], 'leg'); b.rect(9, 23, 2, 1, PINK[2], 'leg'); b.rect(9, 28, 4, 1, PINK[1], 'leg'); b.rect(10, 18, 4, 1, PINK[1], 'leg'); b.rect(12, 19, 1, 2, PINK[1], 'leg'); } else {
      b.rect(8 - (walk && step ? 2 : 0), 19, 1, 10, PINK[1], 'leg'); b.rect(8 - (walk && step ? 2 : 0), 28, 3, 1, PINK[1], 'leg');
      b.rect(11 + (walk && !step ? 3 : 0), 19, 1, 10, PINK[2], 'leg'); b.rect(11 + (walk && !step ? 3 : 0), 28, 3, 1, PINK[2], 'leg');
      if (walk) b.rect(step ? 6 : 11, 19, 4, 1, PINK[1], 'leg');
    }
    // the body, a fan of tail feathers
    limb(b, 5, 16, 2.2, 10, 15.5, 4.6, PINK, 'pink', 3); limb(b, 10, 15.5, 4.6, 12, 14.5, 3.8, PINK, 'pink', 3.2);
    b.rect(1, 15, 3, 1, PINK[2], 'pink'); b.rect(2, 17, 3, 1, PINK[1], 'pink'); b.rect(3, 18, 4, 1, '#6a2a50', 'pink');
    for (let i = 0; i < 4; i += 1) b.rect(5 + i, 14 + i, 4, 1, PINK[i % 2 ? 1 : 4], 'pink');
    if (pose === 'sleep') { // its head under its wing
      chain(b, [[13, 13.5, 2], [15, 10.5, 1.5], [13, 8.6, 1.5], [10, 9.8, 1.7]], PINK, 'pink', 3.4);
      b.rect(9, 10, 1, 2, '#fff0e8', 'pink'); b.rect(11, 9, 2, 1, PINK[0], 'pink');
    } else if (pose === 'eat') {
      chain(b, [[13, 13, 2], [17, 14, 1.4], [18.4, 19, 1.3], [17, 23.5, 1.6]], PINK, 'pink', 3.2);
      b.set(17, 23, INK, 'pink'); b.rect(15, 24, 2, 2, '#fff0e8', 'pink'); b.rect(15, 26, 2, 1, INK, 'pink');
    } else {
      chain(b, [[13, 13.5, 2], [16, 10.5, 1.4], [13.4, 7, 1.3], [14.4, 3.4, 1.9]], PINK, 'pink', 3.4);
      b.set(15, 3, pose === 'look' ? '#ffffff' : PINK[4], 'pink'); b.set(15, 3, INK, 'pink'); if (pose === 'look') { b.set(14, 2, '#ffffff', 'pink'); b.set(14, 3, '#ffffff', 'pink'); }
      b.rect(16, 3, 3, 2, '#fff0e8', 'pink'); b.rect(18, 5, 2, 2, INK, 'pink');
    }
  }, { pink: ['#b84a74', '#8a3058'], leg: '#a8406a' });
};

// ---------- the tiny deer ----------

/** A Key deer, tiny (they really are): its back is no higher than the buddy's chin. 17 x 18, hooves on the last row. pose: 'stand', 'graze', 'walk0', 'walk1', 'hop'; buck: little antlers. */
export const deer = (pose, buck = false) => {
  const head = pose === 'graze' ? [] : [
    buck ? '.........h..h..' : '...............', buck ? '.........hh.h..' : '...............',
    '........F..F...', '.......FpFFF...', '........FfefF..', '........FfkfFn.', '........FfffwF.', '........fffF...'];
  const body = pose === 'graze'
    ? ['.w.............', 'wwfffffffff....', 'wFfsffsffsff...', '.FffsffsffFff..', '.FFfffffffFFff.', '..FwwwwwwF.Fff.']
    : ['.w.....fffF....', 'wwfffffffff....', 'wFfsffsffsF....', '.FffsffsffF....', '.FFfffffffF....', '..FwwwwwwF.....'];
  const legs = {
    stand: ['.fF.....fF.....', '.f.F....f.F....', '.f.F....f.F....', '.k.k....k.k....'],
    graze: ['.fF.....fF.FefF', '.f.F....f.FFkfF', '.f.F....f.F.Ffn', '.k.k....k.k.wF.'],
    walk0: ['.fF.....fF.....', 'f..F...f..F....', 'f...F..f...F...', 'k...k..k...k...'],
    walk1: ['..fF.....fF....', '..Ff.....Ff....', '..F.f....F.f...', '..k.k....k.k...'],
    hop: ['.fF.......fF...', 'fF.........fF..', 'k...........k..', '...............'],
  }[pose];
  return rows([...head, ...body, ...legs], { F: FAWN[2], f: FAWN[3], s: FAWN[5], w: '#fffaf0', p: '#ffc0b8', e: '#ffffff', k: INK, n: INK, h: '#e8d4a8' }, '#5e3a34');
};
/** Its head as it swims. 10 x 8. */
export const deerSwim = () => rows([
  '.F..F....',
  'FpFFF....',
  '.FfefF...',
  '.FfkfFn..',
  '.FfffwF..',
  'FFffFF...',
], { F: FAWN[2], f: FAWN[3], p: '#ffc0b8', e: '#ffffff', k: INK, n: INK, w: '#fffaf0' }, '#5e3a34');

// ---------- the water's own ----------

/** Only a fin, cutting along. 12 x 11, the water line at row 10. */
export const fin = () => sheet(14, 12, (b) => { for (let y = 0; y < 10; y += 1) for (let x = Math.round(7.5 - y * 0.75 + (y < 4 ? -0.8 : 0)) - 1; x <= 8 + Math.round((y / 9) ** 2 * 3); x += 1) b.set(x, y, GREY[clamp(Math.round(3.4 - (x - 3) * 0.32 + (bayer(x, y) - 0.5)), 0, 5)], 'fin'); }, { fin: ['#33446a', '#22304e'] });
/** A toy fin on a strap (the manatee's). */
export const toyFin = () => rows(['....oo.', '...oOo.', '..oOoo.', '.oOooo.', 'oOooood', 'bbbbbbb'], { o: '#ff8a3a', O: '#ffc46a', d: '#c8582a', b: '#3a6ad0' }, '#7a3a2a');
/** A dolphin, leaping: 38 x 18, bent like a banana. */
export const dolphin = () => sheet(40, 20, (b) => {
  chain(b, [[3, 14, 1], [9, 9.5, 2.4], [17, 6.6, 4], [25, 7.6, 4], [31, 11, 2.9]], GREY, 'd', 3);
  limb(b, 32, 12, 1.6, 36.5, 14.6, 0.9, GREY, 'd', 3);
  limb(b, 3, 14, 1.2, 0.5, 17, 0.8, GREY, 'd', 2); limb(b, 3, 14, 1.2, 0, 12, 0.8, GREY, 'd', 3);
  limb(b, 17, 3.6, 1.6, 13, 0.4, 0.7, GREY, 'd', 2.4); limb(b, 24, 11, 1.5, 21, 15.5, 0.8, GREY, 'd', 1.6);
  for (let x = 12; x < 33; x += 1) { let y = 19; while (y > 0 && b.tag(x, y) !== 'd') y -= 1; if (y > 6) { b.set(x, y, GREY[5], 'd'); if (x > 17) b.set(x, y - 1, GREY[5], 'd'); } }
  b.set(30, 9, INK, 'd'); b.set(30, 8, '#ffffff', 'd'); b.set(34, 14, GREY[0], 'd'); b.set(33, 13, GREY[0], 'd');
}, { d: ['#3a4c72', '#26345a'] });
/** A hammerhead putting its silly head out: 32 x 20, front on. */
export const hammer = (blink = false) => sheet(34, 20, (b) => {
  limb(b, 16, 9, 6, 16, 17, 7, GREY, 'd', 3);
  limb(b, 4, 6, 3, 28, 6, 3, GREY, 'd', 3.4, { k: 1.2 });
  for (const x of [3, 28]) { b.rect(x - 1, 4, 4, 4, blink ? GREY[2] : '#ffffff', 'd'); if (blink) b.rect(x - 1, 6, 4, 1, GREY[0], 'd'); else { b.rect(x, 5, 2, 2, INK, 'd'); b.set(x, 5, '#ffffff', 'd'); } }
  b.rect(11, 12, 11, 4, GREY[5], 'd'); b.rect(11, 12, 1, 1, INK, 'd'); b.rect(21, 12, 1, 1, INK, 'd'); b.rect(12, 13, 9, 1, INK, 'd'); for (let x = 12; x < 21; x += 2) b.set(x, 14, '#ffffff', 'd'); // a big shy smile
  b.set(14, 8, GREY[1], 'd'); b.set(18, 8, GREY[1], 'd'); b.rect(9, 10, 2, 1, '#ffb0b8', 'd'); b.rect(22, 10, 2, 1, '#ffb0b8', 'd');
}, { d: ['#3a4c72', '#26345a'] });
/** The nurse shark in its hidey hole, whiskers and all: 30 x 16, side on. */
export const nurse = () => sheet(36, 16, (b) => {
  chain(b, [[2, 5, 0.9], [9, 7.6, 1.8], [18, 8, 3.6], [27, 8.6, 3.5], [31, 9.4, 2.4]], SANDY, 'd', 3);
  limb(b, 14, 4.8, 1.6, 11, 1.6, 0.7, SANDY, 'd', 2.6); limb(b, 2, 5, 1.2, 0, 1.6, 0.8, SANDY, 'd', 3); limb(b, 23, 11, 1.6, 19, 14, 0.8, SANDY, 'd', 2);
  for (let x = 14; x < 31; x += 1) b.set(x, 11, SANDY[5], 'd');
  b.rect(28, 7, 2, 2, '#ffffff', 'd'); b.set(29, 7, INK, 'd'); b.set(32, 11, SANDY[4], 'd'); b.set(33, 12, SANDY[4], 'd'); b.set(31, 11, SANDY[0], 'd');
}, { d: ['#66504e', '#433440'] });
/** The manatee: 44 x 20, front on the right; happy. */
export const manatee = (f = 0) => sheet(46, 21, (b) => {
  limb(b, 4, 11 + f, 3.2, 1.6, 12 + f * 2, 3, MANA, 'd', 2.6);
  chain(b, [[5, 11 + f, 2.2], [13, 10, 5], [22, 9.4, 7], [30, 10, 6.4], [37, 11, 4.6]], MANA, 'd', 3);
  limb(b, 39, 12.6, 3.8, 41, 13.4, 3, MANA, 'd', 3.6);
  limb(b, 28, 15, 2.2, 25 + f * 2, 19, 1.4, MANA, 'd', 2.4);
  for (const [x, y] of [[14, 8], [20, 14], [26, 6], [31, 14]]) b.set(x, y, MANA[1], 'd');
  b.rect(12, 5, 5, 1, '#8aa478', 'd'); b.rect(19, 3, 4, 1, '#8aa478', 'd'); // a little moss on its back
  b.set(37, 9, INK, 'd'); b.set(37, 8, '#ffffff', 'd'); b.rect(43, 11, 1, 1, MANA[0], 'd'); b.rect(39, 15, 4, 1, MANA[1], 'd'); b.set(35, 12, '#e8a8b0', 'd'); b.set(36, 12, '#e8a8b0', 'd');
}, { d: ['#5a5a72', '#3a3a52'] });
/** A sea turtle from above, flying along: 24 x 20. */
export const turtle = (f = 0) => sheet(26, 21, (b) => {
  const T = ['#2e5a4a', '#4a8458', '#74ac68', '#a4cc80', '#d4e8a4'];
  const a = f ? 3 : 0;
  limb(b, 15, 5, 1.8, 11 + a, 0.8, 1, T, 't', 2.4); limb(b, 15, 14, 1.8, 11 + a, 18.2, 1, T, 't', 1.8); limb(b, 6, 7, 1.4, 2 + a / 2, 4.6, 0.8, T, 't', 2.4); limb(b, 6, 12, 1.4, 2 + a / 2, 14.4, 0.8, T, 't', 1.8);
  limb(b, 19, 9.5, 2, 21.5, 9.5, 2, T, 't', 3); b.set(22, 8, INK, 't'); b.set(22, 10, INK, 't');
  const P = ['#5a3a30', '#8a5a3c', '#b4804c', '#d8aa68', '#f0d094'];
  for (let y = 2; y < 18; y += 1) for (let x = 3; x < 20; x += 1) if (inEll(x, y, 11.5, 9.5, 8.4, 6.6)) { const cell = (Math.round(x / 4 + (Math.floor(y / 4) % 2) * 0.5) * 4 - (Math.floor(y / 4) % 2) * 2 === x) || y % 4 === 1; b.set(x, y, cell ? P[0] : P[clamp(Math.round(3 - (x - 11) * 0.1 - (y - 9) * 0.22), 1, 4)], 'shell'); }
}, { t: ['#2e5a4a', '#1e3e3a'], shell: ['#5a3a30', '#3e2628'] });

// ---------- birds, cats, and the rest ----------

const PEL = { w: '#fffaf0', W: '#e4dcd0', b: '#8a7068', B: '#6a5058', d: '#4a3844', y: '#ffd25a', o: '#f0a03c', O: '#c8702c', k: INK, e: '#ffffff', c: '#e8b45a', l: '#a8e05a', g: '#7a8a98', C: '#fff6d8' };
/** The pelican: 'sit' on a piling, 'fly0', 'fly1', and 'pie' (sat, a whole pie in its pouch). */
export const pelican = (pose) => rows({
  sit: [
    '......wwww......', '.....wwekw......', '.....wwwwyyo....', '......wwoooooo..', '......ww.ooooooo', '.....www..OOOO..', '.....ww.........', '....www.........', '..bbwwwww.......', '.bBbbbwwww......', 'bBBbbbbwww......', 'bdBBbbbWww......', '.ddBBbbWW.......', '..ddBBWW........', '....g.g.........', '....g.g.........'],
  pie: [
    '......wwww......', '.....wwekw......', '.....wwwwyyoo...', '......wwooooooo.', '......wwocccccco', '.....wwwocccccco', '.....wwwoooooooo', '....wwwwwoooooo.', '..bbwwwwwwooo...', '.bBbbbwwww......', 'bBBbbbbwww......', 'bdBBbbbWww......', '.ddBBbbWW.......', '..ddBBWW........', '....g.g.........', '....g.g.........'],
  fly0: [
    '....dd..................', '....dBB.................', '.....dBBb...............', '......dBBb..wwww........', '.......dBBbwwwekw.......', '..dbbbbbbbbwwwwwwyyo....', '...ddBBbbbwwwwwoooooooo.', '......WWWWWWW...OOOOO...', '........gg..............'],
  fly1: [
    '............wwww........', '...........wwwekw.......', '..dbbbbbbbbwwwwwwyyo....', '...ddBBbbbwwwwwoooooooo.', '......dBBbWWW...OOOOO...', '.....dBBb.gg............', '....dBB.................', '....dd..................'],
}[pose], PEL, '#4a3844');
/** A key lime pie. */
export const pie = () => rows(['...CC..CC...', '..CCCCCCCC..', '.CCllCCllCC.', 'cccccccccccc', '.cOcOcOcOcO.', '..gggggggg..'], { ...PEL, l: '#c8f060' }, '#6a4438');

const CATS = [
  { o: '#e89a4c', O: '#f8c47e', d: '#b8683a', w: '#fff4e0', k: '#6a3428' }, { o: '#5a5a70', O: '#7e7e96', d: '#3e3c54', w: '#f0f0f4', k: '#24223a' },
  { o: '#f4ecdc', O: '#ffffff', d: '#d0c0b0', w: '#ffffff', k: '#6a5a6a' }, { o: '#9a7a5c', O: '#c0a07c', d: '#5e4438', w: '#f8ecd8', k: '#3a2830' },
];
export const CAT_COATS = CATS.length;
/** One of the six-toed cats: 'sit', 'walk0', 'walk1', 'loaf' (asleep), 'five' (up on its back legs, one big paw out). 16 x 15 or so, feet on the last row. */
export const cat = (coat, pose) => rows({
  sit: ['...o...o.....', '...oo.oo.....', '...ooooo..d..', '...oEoEo..oo.', '...owpwo...o.', '....www...oo.', '...ooooo.oo..', '..oowwoooo...', '..oowwoooo...', '..oowwooooo..', '.wwwwwwoooo..', 'wwowwowoooo..'],
  walk0: ['.d...........', '.o....o...o..', '.oo...oo.oo..', '..o...ooooo..', '..oodooEoEo..', '...ooooowpw..', '...oodoowww..', '...oooooooo..', '..oo.o..oo.w.', '..w..ww.w...w', '.ww...w.ww...'],
  walk1: ['d............', 'oo....o...o..', '.o....oo.oo..', '.oo...ooooo..', '..oodooEoEo..', '...ooooowpw..', '...oodoowww..', '...oooooooo..', '....ooo.oo...', '....oww.ww...', '...www.wwww..'],
  loaf: ['..o...o.......', '..oo.oo.dooo..', '..ooooooodooo.', '..okokoooodooo', '..owpwoooooood', '..owwwwooooooo', '...wwwwwoooood'],
  five: ['..o...o....w.w.w', '..oo.oo...wwwwww', '..ooooo...wpwpww', '..oEoEo...wwppw.', '..owpwo..oowwww.', '...www..ooo.....', '..oowwooo.......', '.ooowwoo........', '.ooowwoo........', '.ooowwoo........', 'dooowwooo.......', 'd.wwoowwo.......', 'ddwwowwww.......'],
}[pose], { ...CATS[coat], E: INK, p: '#ff9aa8' }, CATS[coat].k);

const CHICK = { r: '#e0483a', w: '#fff6e0', o: '#e88a3a', O: '#f8b45a', b: '#a8502c', g: '#2e6a5a', G: '#4a9a7a', y: '#ffc84a', k: INK, h: '#c87a4a', H: '#e8a878', d: '#8a4a34' };
/** A Key West rooster ('r0', 'r1', 'crow'), a hen ('h0', 'h1') and a chick ('c0', 'c1'). */
export const chicken = (pose) => rows({
  r0: ['..G........rr..', '.GgG.......orr.', '.GgG......OOkoy', 'Gg.gG.....OOrr.', 'gg.gG....OOOr..', '.g.gbbbbbOOO...', '...gbbobbbOb...', '....bboobbb....', '.....bbbbb.....', '......y..y.....', '.....yy.yy.....'],
  r1: ['..G........rr..', '.GgG.......orr.', '.GgG......OOkoy', 'Gg.gG.....OOrr.', 'gg.gG....OOOr..', '.g.gbbbbbOOO...', '...gbbobbbOb...', '....bboobbb....', '.....bbbbb.....', '.......yy......', '......yyyy.....'],
  crow: ['..G.......rr..y', '.GgG......orr.y', '.GgG.....OOkoyr', 'Gg.gG....OOOrry', 'gg.gG....OOO...', '.g.gbbbbOOOO...', '...gbbobbbOb...', '....bboobbb....', '.....bbbbb.....', '......y..y.....', '.....yy.yy.....'],
  h0: ['.........r..', '........HHk.', 'h.......HHHy', 'hh.....HHr..', 'dhhhhhhHHH..', '.dhhdhhhhh..', '..ddhhhhh...', '....y..y....'],
  h1: ['.........r..', '........HHk.', 'h.......HHHy', 'hh.....HHr..', 'dhhhhhhHHH..', '.dhhdhhhhh..', '..ddhhhhh...', '.....yy.....'],
  c0: ['.yy..', 'yykyo', '.yy..', '.o.o.'], c1: ['.yy..', 'yykyo', '.yy..', '..o..'],
}[pose], { ...CHICK, ...(pose[0] === 'c' && pose !== 'crow' ? { y: '#ffe066', o: '#f08c3a' } : {}) }, pose[0] === 'c' && pose !== 'crow' ? '#a8702c' : '#4a2a34');

const IG = { g: '#6aa83c', G: '#9cd458', d: '#3e7238', s: '#e8a83c', k: INK, e: '#ffffff', b: '#9ac0d8', B: '#d4ecf8' };
/** The iguana: 'hang' (on a palm's trunk), 'stiff' (on its back, legs in the air, blue with cold), 'walk0', 'walk1'. */
export const iguana = (pose) => rows({
  hang: ['..gg..', '.gGkg.', '.gGgg.', 'dgGgd.', '.gGgs.', '.gGgs.', 'dgGgd.', '.gGg..', '..gg..', '..gd..', '...g..', '...gd.', '....d.'],
  stiff: ['....d.......d....', '....b.......b....', '....bd.....db....', '.bbbbbbbbbbbbbb..', 'bkBBBBBBBBBBBbbbd', '.bbbbbbbbbbbb..bd'],
  walk0: ['..........sss....', '......s.s.sggg...', '.....ggggggGkgg..', 'd..ggGGGGGGGggg..', '.dggggggggggg....', '...g.d....g.d....', '..dd.......dd....'],
  walk1: ['..........sss....', '......s.s.sggg...', '.....ggggggGkgg..', '...ggGGGGGGGggg..', 'ddggggggggggg....', '.....gd..gd......', '.....dd...dd.....'],
}[pose], IG, '#2a4630');
export const lime = () => rows(['.lL.', 'lLwl', 'llld', '.dd.'], { l: '#7cc03a', L: '#b8ec60', w: '#f4ffd8', d: '#4e8e2c' }, '#2e5a28');
export const duck = () => rows(['.yy...', 'ykyo..', '.yy..y', 'yyyyyy', '.yyyy.'], { y: '#ffd84a', k: INK, o: '#ff8a3a' }, '#a86a24');
/** A reef fish, in one of four coats. */
export const fish = (k) => rows([['..aab..', 'b.abaa.', 'bbabaka', 'b.abaa.', '..aab..'], ['c.aaa..', 'cabbbka', 'c.aaa..'], ['...a...', 'a.aba..', 'aabbbk.', 'a.aba..', '...a...'], ['b..aaaa.', 'bbaaaaka', 'b..aaaa.']][k % 4], [{ a: '#ffd23f', b: '#3a3a6a', k: INK }, { a: '#4a8af0', b: '#ffe066', c: '#ffe066', k: INK }, { a: '#b45ae0', b: '#ffd84a', k: INK }, { a: '#ff7a5a', b: '#fff0d8', k: INK }][k % 4], ['#6a4a2a', '#2a3a7a', '#5a2a7a', '#8a3030'][k % 4]);
export const penny = () => rows(['.cC.', 'cCcd', '.dd.'], { c: '#d88a4a', C: '#ffd0a0', d: '#a05a30' }, '#6a3a24');

// ---------- what the wreck holds (wreck.js) ----------

const SILVER = { s: '#a8b4cc', S: '#dce6f4', w: '#ffffff', d: '#6a7694' };
const GOLD = { g: '#f0b03a', G: '#ffe28a', w: '#fffbe0', d: '#b06a24' };
const FINDS = {
  coin: [['..SSS...', '.SwSSs..', 'SwSdSss.', 'SSdddss.', 'SSSdSsd.', '.Ssssd..', '..sdd...'], SILVER, '#4a5474'],
  bell: [['...gg...', '..GGgg..', '..GGgg..', '.GwGggd.', '.GGgggd.', 'GGGggggd', 'dddddddd', '...kk...'], { ...GOLD, k: INK }, '#6a3a24'],
  jar: [['..aaa...', '...b....', '.AAaab..', 'AwAaaab.', 'AAAaaab.', '.AAaab..', '..Aab...', '...b....'], { a: '#cc7a50', A: '#eca478', b: '#94503c', w: '#ffd8b4' }, '#5e2e2e'],
  duck: [['...yyy..', '..yykyo.', '..yyyyO.', 'y..yyy..', 'yyyyyyy.', 'yYYyyyy.', '.yyyyy..'], { y: '#ffd84a', Y: '#fff0a0', k: INK, o: '#ff8a3a', O: '#e0602a' }, '#a8642a'],
  chain: [['.gGg....', 'G...g...', 'g...Gg..', '.Gg..gG.', '...g...g', 'gG..g..G', 'G..gG.g.', '.gG..g..'], GOLD, '#7a4420'],
  emerald: [['..ttt...', '.tTwee..', 'tTweeed.', 'tTeeeed.', 'tTeeedd.', '.teedd..', '..ddd...'], { t: '#8af4b4', T: '#d8ffe4', w: '#ffffff', e: '#2ec478', d: '#12805a' }, '#0c4a40'],
  bottle: [['...cc...', '...bb...', '..bBbb..', '.bBppbb.', '.bBprbb.', '.bBppbb.', '.bBprbb.', '..bbbb..'], { c: '#b07a4a', b: '#6ac8b0', B: '#d4fff0', p: '#fff4d0', r: '#d0584a' }, '#1e6a64'],
  astrolabe: [['...gg...', '..GGgg..', '.G.g..d.', 'G..gg..d', 'GgggGggd', 'G..gg..d', '.g..g.d.', '..gddd..'], GOLD, '#6a3a24'],
  anchor: [['...dd...', '..d..d..', '...dd...', '.ssSsss.', '...Ss...', 's..Ss..s', 'Ss.Ss.sd', '.SsSssd.', '...sd...'], { s: '#7a88a4', S: '#b8c4d8', d: '#525e7c' }, '#2a2f4e'],
  crown: [['G..G..g.', 'Gg.Gg.gd', 'GGgGggGd', 'GrGbGrgd', 'GGGggggd', 'dddddddd'], { ...GOLD, r: '#e84a5a', b: '#4a8af0' }, '#7a4420'],
};
/** One of the wreck's finds, 10 x 8 to 11 or so, standing on its last row. */
export const wreckFindPic = (id) => rows(...FINDS[id]);
/** What came up instead: an old boot with weed on its toe, its mouth full of water. */
export const boot = () => rows([
  'ccccc.....', 'cBBbbd....', '.bBbbd....', '.bBbbd....', '.bBbbbd...', '.bBbbbbbg.', '.bBbbBBbbg', 'bbbbbbbbbb', 'eeeeeeeeee', 'ee....eee.',
], { b: '#94604a', B: '#d49a74', c: '#e0b088', d: '#6a4038', e: '#4a3844', g: '#6ac860' }, '#2e1c2c');
/** The buddy in the water with a swim cap on (room for the ears), a mask and a snorkel. Its last row is the water. */
export const diver = () => rows([
  '.oo............', '.ww............', '.rr............', '.rr..aa....aa..', '.rr.aAaa..aaab.', '.rr.aAaaaaaaab.', '.rraAAawwwaaabb',
  '.rraAaawwwaaabb', '.rryyyyyyyyyyyb', '.rrygGwgyygGwgy', '.rrygggGyygggGy', '..rryyyy..yyyyY', '...aaaabbbbbbb.',
], { o: '#ff8a3a', w: '#ffffff', r: '#ff6a5a', a: '#ff5a7a', A: '#ff9aac', b: '#c83a62', y: '#ffd23f', Y: '#d89a28', g: '#5ac4e4', G: '#c8f6ff' }, '#2c2140');
/** The octopus that lives in the wreck, out of the water to its arms: 40 x 31. hat: the captain's. */
export const octopus = (hat = false, blink = false) => sheet(40, 31, (b) => {
  const P = ['#8a2e5e', '#b84472', '#e0688a', '#f890a0', '#ffc0b8'];
  // arms: one held up on each side, two more lying curled on the water
  chain(b, [[12, 27, 2.6], [5, 26, 2.3], [2.6, 19, 1.9], [5, 14, 1.5], [7.6, 15.4, 1.1]], P, 'octo', 2.4);
  chain(b, [[26, 27, 2.6], [33, 26, 2.3], [35.4, 20, 1.9], [33, 16, 1.5], [30.6, 17.6, 1.1]], P, 'octo', 2.1);
  for (const [x, y] of [[4, 22], [3, 18], [34, 22], [34, 19]]) b.set(x, y, P[4], 'octo');
  limb(b, 19, 11, 7.4, 19, 17, 6.6, P, 'octo', 2.7, { k: 1.8 }); limb(b, 19, 18, 6, 19, 26, 7.4, P, 'octo', 2, { k: 1.2 });
  chain(b, [[16, 24, 2.2], [11, 28, 2]], P, 'octo', 3); chain(b, [[22, 24, 2.2], [27, 28, 2]], P, 'octo', 2.6);
  for (const [x, y] of [[14, 8], [22, 6], [24, 10]]) b.rect(x, y, 2, 1, P[4], 'octo');
  for (const x of [13, 21]) { if (blink) b.rect(x, 17, 4, 1, P[0], 'octo'); else { b.rect(x, 14, 4, 5, '#ffffff', 'octo'); b.rect(x + 1, 15, 2, 3, INK, 'octo'); b.set(x + 1, 15, '#ffffff', 'octo'); } }
  b.rect(17, 21, 4, 1, P[0], 'octo'); b.set(16, 20, P[0], 'octo'); b.set(21, 20, P[0], 'octo');
  if (hat) { b.rect(9, 6, 21, 2, '#2c2a4e', 'hat'); b.rect(12, 1, 15, 5, '#3c3a68', 'hat'); b.rect(10, 5, 19, 1, '#ffd25a', 'hat'); b.rect(18, 2, 3, 3, '#ffe9a0', 'hat'); b.rect(13, 1, 13, 1, '#5a5890', 'hat'); }
}, { octo: ['#6a2450', '#48183e'], hat: INK });
