// Zion Canyon's secret show (mapshow.js): the dinosaur skeletons that a monsoon washes out of the
// ground, and their extreme sports gear. One skeleton that can be put in any pose, five skulls
// (a raptor, a T. rex with its little arms, a Triceratops, a Pteranodon and a dome-headed
// Pachycephalosaurus), a hatchling, and a mountain bike, a kayak, a sandboard, a hang glider, a
// climbing rope and a raft. Each picture is a little canvas, made once; they face east.

import { h2, line, pixelBuffer, vnoise } from './pixelkit.js';
import { ZN, zspr } from './zionart.js';

const made = new Map();
/** A w x h picture, painted once and kept under its name. */
function pic(name, w, h, paint) {
  if (made.has(name)) return made.get(name);
  const out = pixelBuffer(w, h); paint(out.px);
  const c = document.createElement('canvas'); c.width = w; c.height = h; out.put(c.getContext('2d'));
  made.set(name, c);
  return c;
}
const DARK = '#4a2a3a';
const NEAR = ['#fffaea', '#f0e2c4', '#d0b490']; const FAR = ['#d0b490', '#b89878', '#94765e'];
const letters = (b, rows, pal, X, Y, tag = 'bone') => rows.forEach((r, y) => { for (let x = 0; x < r.length; x += 1) { const c = pal[r[x]]; if (c) b.set(Math.round(X) + x, Math.round(Y) + y, c, tag); } });

// w lit bone, m shaded, k a hole. at: where the neck joins; jaw: its hinge and length; hat: where a helmet sits
const SKULLS = {
  raptor: { at: [2, 5], jaw: [3, 7, 10], hat: [1, -1, 9], rows: ['..wwwww.......', '.wwwwwwww.....', 'wwkkkwwwwwww..', 'wwkkkwwwmwwkw.', 'mwkkwwwwwwwwww', 'mwwwwwwwwwwwww', '.mmmw.w.w.w.w.'] },
  rex: { at: [2, 7], jaw: [4, 10, 14], hat: [2, -1, 11], rows: ['...wwwwwww.......', '..wwwwwwwwwww....', '.wwwkkkwwwwwwww..', '.wwkkkkwwmmwwwww.', 'wwwkkkwwwmmwwkkww', 'wwwwwwwwwwwwwkkww', 'mwwmmmwwwwwwwwwww', 'mwwmmmwwwwwwwwwww', '.mmmmwwwwwwwwwwwm', '.....w.w.w.w.w.w.'] },
  trike: { at: [5, 10], jaw: [9, 14, 9], hat: null, rows: ['..mw.wm.............', '.wwwwwww.........ww.', 'mwwwwwwwww.....www..', 'wwmmwwwwww...www....', 'wmmmmwwwwwwwwww.....', 'wwmmwwwwwwwww.......', 'mwwwwwwwwwwww....ww.', 'wwwmmwwwwkkkwwwwww..', 'wwmmmmwwwkkkwwwww...', '.wwmmwwwwkkwwwwwww..', '.mwwwwwwwwwwwwwkwww.', '..mmwwwwwwwwwwwwwwww', '....mmmmwwwwwwwwwwww', '.........w.w.w..mwww'] },
  ptero: { at: [9, 9], jaw: [11, 11, 17], hat: null, rows: ['ww..........................', 'mwww........................', '.mwwww......................', '..mwwwww....................', '....mwwwwww.................', '......wwwwwww...............', '.......wwkkkwww.............', '.......wwkkkwwwwwww.........', '.......mwwkwwwwmmwwwwwww....', '........mwwwwwwwwwwwwwwwwwww', '..........mmmmmmmwwwwwwwww..'] },
  pachy: { at: [3, 8], jaw: [5, 10, 7], hat: null, rows: ['....wwwww.....', '...wwwwwwww...', '..wwwwwwwwww..', '..wwwwwwwwww..', 'w.wwwwwwwwwww.', 'mwwwwwwwwwwww.', 'w.mwwkkkwwwwww', 'mwmwwkkkwwwkkw', '..mwwwkwwwwwww', '...mwwwwwwwwww', '....mm.w.w.w..'] },
};
const HELMET = { raptor: ['#c8303a', '#f0503e', '#ff9478'], rex: ['#2a6ac0', '#4a90ea', '#9accff'] };

/**
 * One skeleton in a pose. o: { skull, hip, neck, head: [x, y] (head: where the neck meets the
 * skull), hands and feet: [far, near] with elbows and knees, tail: [length, rise, curl], open: how
 * far its mouth is open }.
 */
function bones(b, o) {
  const limb = (pts, far, fat) => {
    const C = far ? FAR : NEAR;
    for (let i = 0; i < pts.length - 1; i += 1) line(...pts[i].map(Math.round), ...pts[i + 1].map(Math.round), (x, y) => { for (let k = 0; k < fat; k += 1) b.set(x, y + k, C[k === 0 ? 0 : 1], far ? 'far' : 'bone'); });
    pts.slice(1, -1).forEach(([x, y]) => { b.rect(Math.round(x) - 1, Math.round(y) - 1, 3, 3, C[1], far ? 'far' : 'bone'); b.set(Math.round(x) - 1, Math.round(y) - 1, C[0], far ? 'far' : 'bone'); });
  };
  const foot = ([x, y], far) => { const C = far ? FAR : NEAR; b.rect(Math.round(x) - 1, Math.round(y), 6, 2, C[1], far ? 'far' : 'bone'); b.rect(Math.round(x) - 1, Math.round(y), 5, 1, C[0], far ? 'far' : 'bone'); b.set(Math.round(x) + 5, Math.round(y) - 1, C[0], far ? 'far' : 'bone'); };
  const claw = ([x, y], far) => { const C = far ? FAR : NEAR; const X = Math.round(x); const Y = Math.round(y); b.rect(X, Y, 2, 2, C[0], far ? 'far' : 'bone'); b.set(X + 2, Y - 1, C[0], far ? 'far' : 'bone'); b.set(X + 2, Y + 1, C[0], far ? 'far' : 'bone'); b.set(X + 1, Y - 2, C[0], far ? 'far' : 'bone'); };
  const [hip, neck, head] = [o.hip, o.neck, o.head]; const sh = [neck[0] - 1, neck[1] + 3];
  const leg = (i) => { limb([[hip[0], hip[1] + 1], o.knees[i], o.feet[i]], !i, 2); foot(o.feet[i], !i); };
  const arm = (i) => { limb([sh, o.elbows[i], o.hands[i]], !i, o.thin ? 1 : 2); claw(o.hands[i], !i); };
  leg(0); arm(0);
  const [len, rise, curl] = o.tail; // a string of knobs
  for (let k = Math.round(len / 2); k >= 0; k -= 1) { const t = k / (len / 2); const x = hip[0] - 2 - t * len; const y = hip[1] - t * rise + Math.sin(t * 3.1) * curl; const r = k < 3 ? 4 : t < 0.6 ? 3 : 2; b.rect(Math.round(x), Math.round(y - r / 2), 2, r, k % 2 ? NEAR[1] : NEAR[0], 'bone'); }
  // ribs under the spine, the shoulder and the hip
  const dx = neck[0] - hip[0]; const dy = neck[1] - hip[1]; const L = Math.hypot(dx, dy); const nx = -dy / L; const ny = dx / L;
  for (let k = 1; k <= 5; k += 1) { const t = k / 6; const x = hip[0] + dx * t; const y = hip[1] + dy * t; const r = 9 - Math.abs(k - 3.4) * 1.4; for (let q = 0; q <= r; q += 0.5) { const bend = Math.sin((q / r) * 1.9) * 2; b.set(Math.round(x + nx * q + (dx / L) * bend), Math.round(y + ny * q + (dy / L) * bend), q < r * 0.6 ? NEAR[0] : NEAR[1], 'bone'); } }
  limb([hip, neck], false, 3); b.rect(Math.round(hip[0]) - 2, Math.round(hip[1]) - 1, 5, 5, NEAR[1], 'bone'); b.rect(Math.round(hip[0]) - 2, Math.round(hip[1]) - 1, 4, 2, NEAR[0], 'bone');
  for (let k = 0; k <= 6; k += 1) { const t = k / 6; b.rect(Math.round(neck[0] + (head[0] - neck[0]) * t + Math.sin(t * 3.1) * 1.5) - 1, Math.round(neck[1] + (head[1] - neck[1]) * t), 3, 2, NEAR[k % 2], 'bone'); }
  leg(1);
  // the skull: the jaw first, then the rest over it
  const K = SKULLS[o.skull]; const X = head[0] - K.at[0]; const Y = head[1] - K.at[1]; const gape = o.open ?? 2;
  const [jx, jy, jl] = K.jaw;
  for (let x = 0; x < jl; x += 1) { const d = Math.round(gape * (x / jl)); b.rect(Math.round(X + jx + x), Math.round(Y + jy + d), 1, 2, x % 3 === 1 ? NEAR[0] : NEAR[1], 'bone'); if (gape > 2 && x > 3 && x % 2 && x < jl - 1) b.rect(Math.round(X + jx + x), Math.round(Y + jy + 1), 1, Math.max(0, d - 1), '#b03a4a', 'mouth'); }
  letters(b, K.rows, { w: NEAR[0], m: NEAR[2], k: '#3a1e34' }, X, Y);
  if (K.hat && o.hat !== false) {
    const [hx, hy, hw] = K.hat; const C = HELMET[o.skull];
    for (let y = -4; y <= 1; y += 1) { const half = (hw / 2) * Math.sqrt(1 - (Math.min(0, y) / 4.7) ** 2) + (y === 1 ? 1 : 0); for (let x = -half; x <= half; x += 1) b.set(Math.round(X + hx + hw / 2 + x), Math.round(Y + hy + y + 1), y === 1 ? C[0] : (Math.round(x + 40) % 4 === 0 && y > -3) ? C[0] : y < -2 || x < -half * 0.4 ? C[2] : C[1], 'hat'); }
  }
  if (o.shades) { const ex = { raptor: [1, 2, 8], rex: [2, 3, 9], trike: [8, 7, 8], ptero: [8, 6, 9], pachy: [4, 6, 9] }[o.skull]; b.rect(Math.round(X + ex[0]), Math.round(Y + ex[1]), ex[2], 3, '#1e1430', 'hat'); b.rect(Math.round(X + ex[0]) + 1, Math.round(Y + ex[1]), 2, 1, '#8ad4ff', 'hat'); b.rect(Math.round(X + ex[0]) + 5, Math.round(Y + ex[1]), 2, 1, '#8ad4ff', 'hat'); }
  arm(1);
}
const OUT = { pad: 2, outline: () => DARK };

// ---------- up out of the ground, and dancing ----------

export const CREW = ['raptor', 'trike', 'rex', 'pachy', 'ptero'];
/** One of them dancing on the spot: 70 x 62, its feet on row 58. beat 0..3. */
export const dancer = (skull, beat, shades = false) => pic(`dance|${skull}|${beat}|${shades}`, 70, 62, (px) => {
  zspr(px, 0, 0, 70, 62, (b) => {
    const up = beat % 2 ? 0 : 3; const s = beat < 2; const small = skull === 'rex';
    const hip = [29, 38 + up]; const neck = [36, 26 + up]; const head = [39 + (s ? 1 : -1), 17 + up];
    const reach = small ? 6 : 13; const hand = (high, far) => [neck[0] + (small ? 5 : high ? 17 : 11) + (far ? 3 : 0), neck[1] + (high ? 4 - reach : 6)];
    bones(b, {
      skull, hip, neck, head, shades, thin: small, open: beat % 2 ? 5 : 2, tail: [small ? 24 : 21, s ? 9 : 2, s ? 4 : -4],
      elbows: [[neck[0] + (small ? 4 : 11), neck[1] + 5], [neck[0] + (small ? 3 : 8), neck[1] + 8]], hands: [hand(!s, true), hand(s, false)],
      knees: s ? [[36, 46 + up], [33, 47 + up]] : [[24, 47 + up], [34, 46 + up]], feet: s ? [[43, 48 + up], [27, 56]] : [[17, 50 + up], [32, 56]],
    });
  }, OUT);
});

// ---------- the sports ----------

/** The raptor on a mountain bike: 66 x 62, its wheels on row 57. frame 0..1. */
export const biker = (frame = 0) => pic(`bike|${frame}`, 66, 62, (px) => {
  const wheel = (cx, cy) => {
    for (let y = -9; y <= 9; y += 1) for (let x = -9; x <= 9; x += 1) { const d = Math.hypot(x, y); if (d > 6.6 && d <= 9) px(cx + x, cy + y, d > 8.4 ? '#17121f' : (Math.floor(Math.atan2(y, x) * 4 + frame * 0.5 + 20) % 2) ? '#2e2838' : '#4a4456'); }
    for (let a = 0; a < 4; a += 1) { const t = (a / 4) * Math.PI + (frame ? 0.39 : 0); for (let k = -6; k <= 6; k += 1) px(Math.round(cx + Math.cos(t) * k), Math.round(cy + Math.sin(t) * k), '#c8c4d4'); }
    px(cx - 1, cy - 1, '#fff6e4', 2, 2);
  };
  wheel(17, 48); wheel(47, 48);
  zspr(px, 0, 0, 66, 62, (b) => {
    const seg = (x0, y0, x1, y1, c, d) => line(x0, y0, x1, y1, (x, y) => { b.set(x, y, c, 'bike'); b.set(x, y + 1, d, 'bike'); });
    seg(17, 48, 23, 37, '#4ad0c8', '#1c8a8e'); seg(23, 37, 40, 34, '#8af0e0', '#2aa8a4'); seg(40, 34, 30, 49, '#4ad0c8', '#1c8a8e'); seg(23, 37, 30, 49, '#4ad0c8', '#1c8a8e'); seg(17, 48, 30, 49, '#4ad0c8', '#1c8a8e');
    seg(41, 31, 47, 48, '#fadc74', '#d09a34'); b.rect(19, 34, 8, 2, '#2a2236', 'bike'); b.rect(40, 29, 6, 2, '#2a2236', 'bike');
    bones(b, { skull: 'raptor', hip: [23, 30], neck: [35, 19], head: [40, 12], open: 5, tail: [17, 12, 3], elbows: [[41, 26], [38, 27]], hands: [[44, 28], [43, 28]], knees: frame ? [[31, 37], [33, 40]] : [[33, 40], [31, 36]], feet: frame ? [[27, 45], [30, 53]] : [[31, 53], [27, 45]] });
  }, OUT);
});

/** The T. rex in a kayak, its little arms on a very long paddle: 84 x 58, afloat on row 50. frame 0..3. */
export const kayaker = (frame = 0) => pic(`kayak|${frame}`, 84, 58, (px) => {
  zspr(px, 0, 0, 84, 58, (b) => {
    bones(b, { skull: 'rex', hip: [36, 44], neck: [41, 29], head: [45, 21], open: frame % 2 ? 6 : 3, thin: true, tail: [18, 20, 4], elbows: [[45, 35], [44, 36]], hands: [[49, 33], [47, 34]], knees: [[40, 48], [42, 48]], feet: [[44, 48], [46, 48]] });
    const Y = ['#a87414', '#e0a020', '#ffd23a', '#fff2a8'];
    for (let x = 6; x <= 78; x += 1) { const u = (x - 42) / 36; const top = Math.round(43 + (Math.abs(u) ** 3) * -7); const low = Math.round(52 - (u * u) * 8); for (let y = top; y <= low; y += 1) if (!(Math.abs(u) < 0.24 && y < top + 2)) b.set(x, y, y === top ? Y[3] : y > low - 2 ? Y[0] : y > low - 4 ? Y[1] : (x > 14 && x < 24) || (x > 58 && x < 66) ? '#f0503e' : Y[2], 'boat'); }
    // the paddle, a blade up and a blade down
    const a = [0.62, 0.2, -0.62, -0.2][frame]; const C = Math.cos(a); const S = Math.sin(a); const [hx, hy] = [48, 34];
    for (let k = -27; k <= 27; k += 0.5) { const x = Math.round(hx + C * k); const y = Math.round(hy + S * k); if (Math.abs(k) > 19) b.rect(x - 1, y - 2, 3, 5, '#ff6a4a', 'red'); else { b.set(x, y, '#dcd8e8', 'pole'); b.set(x, y + 1, '#7a7490', 'pole'); } }
  }, OUT);
});

/** The Triceratops on a sandboard, arms out: 72 x 62, the board on row 57. frame 0..1. */
export const boarder = (frame = 0) => pic(`board|${frame}`, 72, 62, (px) => {
  zspr(px, 0, 0, 72, 62, (b) => {
    for (let x = 12; x <= 56; x += 1) { const lift = x < 17 ? 17 - x : x > 50 ? x - 50 : 0; const y = 55 - Math.round(lift * 0.6); b.set(x, y, '#d8b0ff', 'board'); b.set(x, y + 1, x % 9 < 4 ? '#f05a9a' : '#8a5ae0', 'board'); b.set(x, y + 2, x % 9 < 4 ? '#c03a7a' : '#8a5ae0', 'board'); b.set(x, y + 3, '#5a3aa0', 'board'); }
    bones(b, { skull: 'trike', hip: [29, 38 + frame], neck: [36, 26 + frame], head: [40, 19 + frame], open: 4, tail: [20, 12 + frame * 3, 4], elbows: [[44, 26 + frame * 2], [27, 26 - frame * 2]], hands: [[52, 22 + frame * 3], [19, 20 - frame * 3]], knees: [[41, 44], [23, 45]], feet: [[43, 53], [21, 53]] });
  }, OUT);
});

/** The Pteranodon, which has wings, under a hang glider: 96 x 66. frame 0..1. */
export const glider = (frame = 0) => pic(`glide|${frame}`, 96, 66, (px) => {
  zspr(px, 0, 0, 96, 66, (b) => {
    const COL = ['#f0503e', '#ff9a3a', '#ffd84a', '#5ad080', '#4aa8f0', '#9a6af0'];
    for (let x = 4; x <= 90; x += 1) { const u = (x - 52) / 46; const top = Math.round(8 + (u < 0 ? u * u * 11 : u * u * 6)); const d = Math.round(9 * (1 - u * u) + 2 + (Math.sin(x / 4 + frame * 2) > 0.4 ? 1 : 0)); const c = COL[Math.min(5, Math.floor((x - 4) / 14.6))]; for (let y = 0; y <= d; y += 1) b.set(x, top + y, y === 0 ? '#fff6e4' : c, 'sail'); }
    for (const [x0, x1] of [[44, 34], [56, 62]]) line(x0, 18, x1, 43, (x, y) => b.set(x, y, '#dcd8e8', 'pole'));
    line(34, 43, 62, 43, (x, y) => { b.set(x, y, '#dcd8e8', 'pole'); b.set(x, y + 1, '#7a7490', 'pole'); });
    // its body stretched out flat behind, its own wings folded
    bones(b, { skull: 'ptero', hip: [30, 38], neck: [47, 34], head: [53, 33], open: 4, tail: [7, 2, 1], elbows: [[54, 38], [47, 40]], hands: [[58, 42], [48, 42]], knees: [[21, 42], [20, 40 + frame]], feet: [[12, 41 + frame * 2], [10, 43 - frame * 2]] });
  }, OUT);
});

/** The Pachycephalosaurus on a climbing rope, walking down nothing: 62 x 66, the rope at column 38. frame 0 feet on the wall, 1 swinging out. */
export const climber = (frame = 0) => pic(`climb|${frame}`, 62, 66, (px) => {
  zspr(px, 0, 0, 62, 66, (b) => {
    for (let y = 0; y < 66; y += 1) { b.set(38, y, y % 4 < 2 ? '#ff6ab0' : '#ffe05a', 'rope'); b.set(39, y, y % 4 < 2 ? '#c03a84' : '#c89a2a', 'rope'); }
    bones(b, { skull: 'pachy', hip: [27, 42], neck: [30, 28], head: [31, 20], open: frame ? 6 : 2, tail: [16, -6 - frame * 5, 3], elbows: [[37, 27], [35, 34]], hands: [[37, 17 + frame * 3], [37, 38]], knees: frame ? [[38, 42], [36, 46]] : [[36, 38], [36, 44]], feet: frame ? [[43, 49], [40, 53]] : [[47, 38], [47, 47]] });
    b.rect(24, 40, 8, 2, '#2a6ac0', 'hat'); b.rect(31, 41, 7, 1, '#9accff', 'hat');
  }, OUT);
});

/** A hatchling's skeleton, sitting in a truck's inner tube on a rope: 34 x 30, afloat on row 25. */
export const tuber = (frame = 0) => pic(`tube|${frame}`, 34, 30, (px) => {
  zspr(px, 0, 0, 34, 30, (b) => {
    for (let k = 0; k < 6; k += 1) b.rect(15 + (k % 2), 10 + k * 2, 3, 2, NEAR[k % 2], 'bone');
    for (const s of [-1, 1]) line(16, 12, 16 + s * 8, frame ? 3 : 7, (x, y) => { b.set(x, y, NEAR[0], 'bone'); });
    letters(b, ['..wwwww...', '.wwwwwwww.', 'wwkkwwwwww', 'wwkkwwwwkw', 'mwwwwwwwww', '..mmw.w.w.'], { w: NEAR[0], m: NEAR[2], k: '#3a1e34' }, 13, frame ? 2 : 3);
    for (let y = -6; y <= 6; y += 1) for (let x = -14; x <= 14; x += 1) { const d = Math.hypot(x / 14, y / 6); if (d < 0.99 && !(d < 0.5 && y < 2)) b.set(16 + x, 20 + y, y < -3 ? '#fff2a0' : d > 0.84 ? '#c8801e' : Math.abs(x + y) % 9 < 2 ? '#ff6ab0' : '#ffd23a', 'tube'); }
  }, OUT);
});

/** The big raft, in two halves to sit people between: 74 x 34. part 'back' or 'front'. */
export const bigRaft = (part) => pic(`raft|${part}`, 74, 34, (px) => {
  zspr(px, 0, 0, 74, 34, (b) => {
    const C = ['#8a1e3a', '#c8303a', '#f0503e', '#ff8a6a', '#ffd0b0'];
    for (let y = -14; y <= 14; y += 1) for (let x = -35; x <= 35; x += 1) {
      const d = Math.hypot(x / 35, y / 13); const e = Math.hypot(x / 25, (y + 1) / 7); if (d > 0.995) continue;
      const front = y > 0 && e > 1; if ((part === 'front') !== front) continue;
      const tube = e > 1; b.set(37 + x, 17 + y, !tube ? '#4a2a3e' : front ? (y > 10 || d > 0.95 ? C[0] : d > 0.86 ? C[1] : e < 1.25 ? C[4] : (Math.abs(x) % 18 < 3) ? '#fff6e4' : C[2]) : d > 0.94 ? C[3] : C[2], 'raft');
    }
  }, OUT);
});
/** A skeleton in the raft, from the waist up, arms in the air: 40 x 44. frame 0..1. */
export const rafter = (skull, frame = 0) => pic(`crew|${skull}|${frame}`, 48, 46, (px) => {
  zspr(px, 0, 0, 48, 46, (b) => {
    const n = [17, 28 - frame * 2];
    bones(b, { skull, hip: [15, 42], neck: n, head: [n[0] + 2, n[1] - 8], open: frame ? 6 : 3, tail: [2, 0, 0], elbows: [[n[0] + 9, n[1] - 1], [n[0] - 8, n[1]]], hands: [[n[0] + 14, n[1] - 12 + frame * 3], [n[0] - 11, n[1] - 12 + frame * 3]], knees: [[20, 43], [20, 43]], feet: [[22, 43], [22, 43]], hat: skull === 'rex' });
    for (let y = 0; y < 12; y += 1) for (let x = -5; x < 7; x += 1) if (!(y < 3 && Math.abs(x) < 2)) b.set(n[0] + x, n[1] + 3 + y, x === 0 ? '#5a2a1e' : y === 6 ? '#fff0a0' : x < -1 ? '#ffaa4a' : '#f07a2a', 'vest');
  }, OUT);
});

// ---------- the ground ----------

/** A bed of bones in the dirt, half dug out by the rain: 58 x 24. washed 0 (a hump of dirt) .. 8 (all of them bare), or 'empty' once they have left. */
export const boneBed = (seed, washed) => pic(`bed|${seed}|${washed}`, 58, 24, (px) => {
  const D = ['#5e2c30', '#7e3e38', '#9c5442', '#bc6c50', '#d48a64', '#eab088'];
  const inside = (x, y) => Math.hypot((x - 29) / 28, (y - 15) / 8) + (vnoise(x, y, 5, seed) - 0.5) * 0.16;
  for (let y = 5; y < 24; y += 1) for (let x = 0; x < 58; x += 1) { const d = inside(x, y); if (d < 1) px(x, y, d > 0.9 ? D[3] : y < 11 ? D[0] : h2(x, y, seed) < 0.14 ? D[2] : D[1]); }
  if (washed === 'empty') return;
  zspr(px, 0, 0, 58, 24, (b) => {
    const seg = (x0, y0, x1, y1, f = 2) => { line(x0, y0, x1, y1, (x, y) => { b.set(x, y, NEAR[0], 'bone'); if (f > 1) b.set(x, y + 1, NEAR[2], 'bone'); }); };
    letters(b, SKULLS[seed % 2 ? 'raptor' : 'pachy'].rows, { w: NEAR[0], m: NEAR[2], k: '#3a1e34' }, 6, 8 - (seed % 2 ? 0 : 2));
    for (let k = 0; k < 5; k += 1) { seg(25 + k * 4, 17, 23 + k * 4, 10 + (k % 2), 1); } seg(22, 17, 44, 16); seg(42, 11, 51, 15); for (const [x, y] of [[41, 10], [51, 14], [51, 17]]) b.rect(x, y, 2, 2, NEAR[0], 'bone');
  }, { pad: 1, outline: () => DARK });
  // the dirt on top, coming away
  if (washed < 8) for (let y = 0; y < 23; y += 1) for (let x = 1; x < 57; x += 1) {
    const rim = 22 - Math.sqrt(Math.max(0, 1 - ((x - 29) / 28) ** 2)) * 19 + (vnoise(x, 1, 6, seed) - 0.5) * 3; if (y < rim || inside(x, Math.max(15, y)) > 1) continue;
    if (washed && vnoise(x, y * 0.5, 6, seed + 3) * 0.7 + (x / 58) * 0.3 + h2(x, y, 9) * 0.1 < washed / 8) continue;
    const u = (y - rim) / 12; px(x, y, u < 0.12 ? D[5] : (vnoise(x, y, 4, seed) > 0.62 ? D[3] : u < 0.5 ? D[4] : D[3]));
  }
});

/** Red-brown flood water, 128 x 48, to lay side by side. frame 0..3. */
export const flood = (frame = 0) => pic(`flood|${frame}`, 128, 48, (px) => {
  const C = ['#74383a', '#8e4a40', '#aa5f4a', '#c67e5e', '#e4ac84', '#f8e0c0'];
  const wrap = (x, y, s, k) => { const u = x / 128; return vnoise(x + frame * 3, y, s, k) * (1 - u) + vnoise(x - 128 + frame * 3, y, s, k) * u; };
  for (let y = 0; y < 48; y += 1) for (let x = 0; x < 128; x += 1) { const n = wrap(x * 0.4, y * 1.5, 5, 4) * 0.7 + wrap(x, y * 3, 7, 9) * 0.3 + (y < 6 ? 0.12 : 0); px(x, y, n > 0.76 ? C[5] : n > 0.67 ? C[4] : n > 0.55 ? C[3] : n > 0.4 ? C[2] : n > 0.27 ? C[1] : C[0]); }
});

/** A take-off ramp of red rock: 44 x 26. */
export const ramp = () => pic('ramp', 44, 26, (px) => {
  const R = ZN.slick; for (let x = 0; x < 44; x += 1) { const top = Math.round(24 - (x / 43) ** 1.7 * 22); for (let y = top; y < 26; y += 1) px(x, y, y === top ? DARK : y < top + 3 ? R[5] : (y + Math.round(x * 0.2)) % 6 === 0 ? R[1] : R[3]); }
  for (let y = 2; y < 26; y += 1) px(43, y, DARK);
});

const DIGITS = { 1: ['.#.', '##.', '.#.', '.#.', '###'], 0: ['###', '#.#', '#.#', '#.#', '###'], 9: ['###', '#.#', '###', '..#', '###'], '.': ['.', '.', '.', '.', '#'], 5: ['###', '#..', '###', '..#', '###'] };
/** A judge's card on a stick, with a score on it. */
export const scoreCard = (score) => pic(`score|${score}`, 24, 28, (px) => {
  px(11, 16, '#5a3a2a', 2, 12); px(1, 0, DARK, 22, 17); px(2, 1, '#fff9e8', 20, 15); px(2, 14, '#e8d4b0', 20, 2);
  const w = [...score].reduce((n, c) => n + DIGITS[c][0].length * 2 + 1, -1); let x = 12 - Math.floor(w / 2);
  for (const c of score) { DIGITS[c].forEach((r, j) => [...r].forEach((q, i) => { if (q === '#') px(x + i * 2, 3 + j * 2, '#d8302e', 2, 2); })); x += DIGITS[c][0].length * 2 + 1; }
});
