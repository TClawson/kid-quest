// The Florida Keys (the keys map's village) in style B, "soft storybook", like the other villages:
// green coral islands with white sand round them, in water that goes from pale mint over the
// shallows to deep blue in the channels. Two big keys joined by the long bridge (every quest is on
// them), with pastel conch houses with tin roofs and white porches, a key lime grove, Ernest
// Hemingway's house with its sign, cats and pool; and three little keys the boat goes to: the
// mangroves where the crocodile suns itself, the flamingos' sand bar, and the tiny deer's key;
// and a coral reef.
//
// Everything is one canvas pixel per village pixel, painted into one ImageData and shown with a
// single putImageData. villageprops.js calls paintKeys(). The coast itself is in isles.js.

import { mix, rng, h2, vnoise, bayer, Buf, grid, inEll, landBuffer, clamp, pathField, line, inRound } from './pixelkit.js';
import { isleDepth, isleAt } from './isles.js';
import { WRECK } from './wreck.js';
import { palmB, stallB, courtB, umbrellaB, rockB, hammockB, surfboardB } from './sunsetart.js';
import { laundryB, propB, groundShadow } from './meadowart.js';
import { craftSign } from './craftart.js';

// ---------- the palette ----------

export const KY = {
  sand: ['#9c8494', '#c2a8a0', '#dcc6b0', '#ecdcc2', '#f6ead2', '#fdf6e4', '#fffdf4'], // crushed coral, nearly white
  grass: ['#1e5a50', '#2a7454', '#3a9058', '#54aa5e', '#74c268', '#9ed87a', '#ccec98'],
  sea: ['#1c5c9e', '#1e74b2', '#2290c2', '#30aace', '#4cc4d2', '#7adcd6', '#aceeda', '#dcfaea'], // deep to shallow
  weed: ['#1c6a80', '#22808a', '#3a9a90'], // turtle grass on the bottom
  leaf: ['#17443c', '#1f5c44', '#2c7a4a', '#459850', '#6cb658', '#a0d468', '#d6f090'],
  mangrove: ['#1c3f3a', '#2a5a44', '#3e7a4c', '#5c9a54', '#86ba62', '#b8d87e'],
  root: ['#42262e', '#6a3c3a', '#925848', '#b87a5c', '#d8a07c'],
  wood: ['#4a3440', '#6e5050', '#927062', '#b4927c', '#d2b498', '#ead4b6', '#f8ead0'], // silvered dock boards
  white: ['#8a8ab0', '#b4b6d2', '#d8dcec', '#f0f4fa', '#ffffff'],
  tin: ['#5a6a86', '#7c90a8', '#a2b6c6', '#c6d6de', '#e6f0f2'],
  concrete: ['#6a6878', '#8e8c98', '#b2b0b6', '#d0cecc', '#e8e6de', '#f8f6ee'],
  brick: ['#6a3040', '#8e4646', '#b06052', '#cc8068', '#e4a488'],
  glass: ['#3a5a8a', '#6aa0d0', '#a8dcf4', '#e4faff'],
  lit: ['#e09a3a', '#ffcf6a', '#fff0b0'],
  lime: ['#4a8a2a', '#8cc83c', '#c8f060'],
  ink: '#2c2140',
};
const S = KY.sand; const G = KY.grass; const Q = KY.sea; const LF = KY.leaf; const MG = KY.mangrove; const RT = KY.root;
const WD = KY.wood; const WH = KY.white; const TN = KY.tin; const CO = KY.concrete; const BK = KY.brick; const INK = KY.ink;

const EDGE = {
  roof: null, tin: [TN[1], TN[0]], white: [WH[1], WH[0]], wood: [WD[1], WD[0]], leaf: [LF[1], LF[0]], mangrove: [MG[1], MG[0]], root: [RT[1], RT[0]],
  brick: [BK[1], BK[0]], concrete: [CO[1], CO[0]], glass: ['#46608a', '#3a4c74'], pink: ['#b84a7a', '#8e3466'], gold: ['#a8741e', '#7e521c'], red: ['#9a2c40', '#72203a'],
  shell: ['#c47a80', '#965a70'], iron: ['#24503e', '#1a3c34'], cloth: ['#7a5a78', '#5c4260'], hull: ['#4a6a3a', '#34503a'], coral: ['#8a4a7a', '#6a3a6e'],
};
const GROUNDED = new Set(['wood', 'white', 'brick', 'concrete', 'red', 'iron', 'root', 'gold']);
const walls = new Map(); // a painted wall's own outline
function sel(tag, side) {
  const base = (tag || '').split(':')[0];
  const e = base[0] === '#' ? walls.get(base) || walls.set(base, [mix(base, INK, 0.45), mix(base, INK, 0.62)]).get(base) : EDGE[base] || [INK, INK];
  if (side === 'bottom') return GROUNDED.has(base) || base[0] === '#' ? INK : e[1];
  return side === 'right' ? e[1] : e[0];
}
function spr(px, X, Y, w, h, draw, o = {}) {
  const b = new Buf(w, h, o.pad ?? 5);
  draw(b);
  if (o.outline !== null) b.outline(o.outline || sel);
  b.blit(px, X, Y);
}

// ---------- the sea ----------

/** Where the reef lies: how far inside it a point is, 0..1. */
const reefAt = (R, x, y) => (R ? 1 - (((x - R.x) / R.rx) ** 2 + ((y - R.y) / R.ry) ** 2) + (vnoise(x, y, 16, 61) - 0.5) * 0.7 : -1);

function seaF(px, L, wa, seed, up) {
  const { W, H } = L;
  for (let y = -up; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const d = isleDepth(wa, x, y);
    if (d < 0) continue;
    const b = bayer(x, y);
    // how deep: pale over the shore's shelf, sand flats here and there, blue in the open channels and beyond the top edge
    const flat = vnoise(x, y * 1.5, 58, seed) * 0.7 + vnoise(x, y, 19, seed + 1) * 0.3;
    let z = Math.min(5.1, 1.1 + d * 0.12) + (flat - 0.5) * 3.4 + Math.max(0, -y) * 0.016;
    if (d < 9) z = Math.min(z, d * 0.3 + 0.4);
    const r = reefAt(L.reef, x, y);
    if (r > -0.55) { const t = clamp((r + 0.55) / 0.8, 0, 1); z += (2.4 - z) * t * t * (3 - 2 * t); }
    let k = clamp(Math.floor(7 - z + (b - 0.5) * 0.9), 0, 7);
    let c = Q[k];
    // turtle grass: soft dark meadows on the bottom
    const wd = vnoise(x, y * 1.3, 30, seed + 7) * 0.6 + vnoise(x, y, 8, seed + 8) * 0.4;
    if (d > 11 && r < 0 && wd > 0.6 && k > 1 && k < 6) { if (wd > 0.66 || b < (wd - 0.6) / 0.06) c = mix(Q[k], KY.weed[h2(x, y >> 1, seed) < 0.4 ? 0 : 1], 0.5); }
    // light rippling over the bottom, in a net
    const net = Math.abs(vnoise(x * 1.1, y * 1.5, 8, seed + 3) - vnoise(x * 1.1 + 40, y * 1.5 + 9, 8, seed + 4));
    if (net < 0.028 && d > 3 && k > 1) c = Q[Math.min(7, k + 1)];
    // the lace along the shore: a white line, a dry gap, a broken second line
    const lace = d + Math.sin(x / 5 + y / 7) * 0.7;
    if (lace < 1.3) c = '#ffffff';
    else if (lace < 2.6) c = Q[7];
    else if (lace > 5.4 && lace < 6.4 && vnoise(x, y, 7, seed + 5) > 0.46) c = '#f0fff8';
    px(x, y, c);
  }
  // little crests and sparkles out in the open
  for (let y = -up; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const f = h2(x, y, seed + 9);
    if (f > 0.0022) continue;
    const d = isleDepth(wa, x, y);
    if (d < 14 || isleDepth(wa, x + 7, y) < 12) continue;
    if (f < 0.0009) { px(x, y, '#ffffff'); px(x + 1, y, Q[7], 2, 1); } else { px(x + 1, y, Q[6], 4, 1); px(x, y + 1, Q[5]); px(x + 5, y + 1, Q[5]); }
  }
}

const REEF = { pink: ['#a03a7a', '#d85a94', '#ff8ab4', '#ffc4d4'], gold: ['#a0642e', '#d8943c', '#f8c45c', '#ffe8a0'], purple: ['#5a3a94', '#7e5abc', '#a888de', '#d4bcf4'], green: ['#2e7a5a', '#4aa468', '#84cc78', '#c0eca0'], red: ['#a03040', '#d84a48', '#fa7a64', '#ffb498'] };
/** The reef, seen through clear water: brain corals, sea fans, staghorn, all a little blue. */
function reefF(px, R, seed) {
  if (!R) return;
  const rnd = rng(seed); const list = [];
  for (let i = 0; i < 90; i += 1) {
    const x = R.x + (rnd() - 0.5) * 2 * R.rx; const y = R.y + (rnd() - 0.5) * 2 * R.ry;
    if (reefAt(R, x, y) < 0.16 || list.some((q) => Math.hypot(q.x - x, (q.y - y) * 1.3) < 9.5)) continue;
    list.push({ x: Math.round(x), y: Math.round(y), k: rnd(), c: Object.values(REEF)[Math.floor(rnd() * 5)] });
  }
  list.filter((q) => ((q.x - WRECK.x) / 42) ** 2 + ((q.y - WRECK.y + 3) / 23) ** 2 > 1).sort((a, b) => a.y - b.y).forEach(({ x, y, k, c }) => {
    const P = c.map((v) => mix(v, Q[3], 0.24));
    groundShadow(px, x + 1, y + 2, 7, 2.6, 0.2);
    if (k < 0.4) { // brain coral
      const r = 4 + k * 6;
      for (let j = -Math.ceil(r); j < 3; j += 1) for (let i = -Math.ceil(r); i <= r; i += 1) {
        const e = (i / r) ** 2 + (j / (j < 0 ? r * 0.85 : 3)) ** 2; if (e > 1) continue;
        const groove = Math.abs(vnoise(x + i, y + j, 2.6, seed) - 0.5) < 0.1;
        px(x + i, y + j, e > 0.8 && (i > 0 || j > 0) ? P[0] : groove ? P[1] : i + j < -r * 0.5 ? P[3] : P[2]);
      }
    } else if (k < 0.7) { // sea fan
      for (let a = -1.1; a <= 1.1; a += 0.2) line(x, y + 1, x + Math.sin(a) * 9, y - Math.cos(a) * 10, (u, v, t) => { if (t > 0.15) px(u, v, t > 0.75 ? P[2] : P[1]); });
      for (let r = 4; r < 10; r += 3) for (let a = -1; a <= 1; a += 0.09) px(x + Math.sin(a) * r, y - Math.cos(a) * r, P[r > 6 ? 3 : 2]);
      px(x, y - 1, P[0], 1, 3);
    } else if (k < 0.87) { // staghorn
      [[0, -8], [-5, -6], [5, -7], [-7, -2], [7, -3]].forEach(([dx, dy]) => { line(x, y, x + dx, y + dy, (u, v) => { px(u, v, P[2], 2, 1); px(u + 1, v, P[1]); }); px(x + dx, y + dy - 1, P[3], 2, 1); });
    } else { // a barrel sponge
      for (let j = -6; j < 3; j += 1) for (let i = -4; i <= 4; i += 1) { const w = 4 - (j < -4 ? 0.5 : j > 0 ? j : 0); if (Math.abs(i) > w) continue; px(x + i, y + j, j < -4 && Math.abs(i) < 3 ? P[0] : i < -2 ? P[3] : i > 2 ? P[0] : (i & 1) ? P[1] : P[2]); }
    }
  });
}

/**
 * The old ship on the reef (wreck.js): lying on the bottom with her stern broken open and her deck to
 * us, blue with the water over her, sand and coral drifted up against her; only her mast stands out of
 * the sea, with the crow's nest and what is left of a flag.
 */
function wreckF(px, seed) {
  const { x: CX, y: CY, hole } = WRECK;
  const T = ['#3a2434', '#6a3e3a', '#8e5a44', '#b07a52', '#cc9a68', '#e6bc88', '#f4d8a8']; // old timber
  const wet = (c, k = 0.3) => mix(c, Q[2], k * 0.72);
  const axis = (i) => CY - i * 0.16; // she lies a little askew
  groundShadow(px, CX + 1, CY + 13, 34, 5, 0.3);
  for (let i = -35; i <= 34; i += 1) {
    const u = i / 35; const half = 11 * Math.sqrt(Math.max(0, 1 - Math.max(0, u) ** 1.7)); // her bow is to the right
    const top = Math.round(axis(i) - half * 0.86 - (u > 0.45 ? (u - 0.45) * 12 : 0)); const rail = Math.round(axis(i) + half * 0.16); const foot = Math.round(axis(i) + half);
    const broken = i < -17 - (h2(i, 3, seed) - 0.5) * 6; const rib = ((i + 70) % 6) < 2;
    for (let y = top; y <= foot; y += 1) {
      const x = CX + i; let c;
      if (broken) { // only her ribs and her keel are left here
        const low = y > foot - 3; if (!rib && !low) continue;
        if (rib && y < top + ((((i + 70) / 6) | 0) % 3) * 4 + (((i + 70) % 6) ? 1 : 0)) continue; // (each broken off at its own height)
        c = low ? T[y === foot ? 0 : 2] : ((i + 70) % 6) === 0 ? T[4] : T[1];
      } else if (y < rail) { // looking down on her deck: boards, a dark hatch, her far rail
        const seam = (y - top) % 3 === 2;
        c = y < top + 2 ? T[y === top ? 5 : 3] : seam ? T[1] : h2(i >> 2, y, seed) < 0.12 ? T[1] : h2(i >> 2, y, seed) > 0.86 ? T[4] : T[3];
        if (i > 3 && i < 13 && y > top + 3 && y < rail - 1) c = i === 4 || i === 12 || y === top + 4 ? T[0] : (i + y) % 3 === 0 ? T[2] : '#1a1c3a';
      } else { // her side: the near rail, long planks, gun ports
        const d = y - rail; const port = d > 2 && d < 6 && ((i + 60) % 11) < 4 && u < 0.7;
        c = d === 0 ? T[6] : d === 1 ? T[4] : port ? (d === 3 || ((i + 60) % 11) === 0 ? T[0] : '#14142e') : d % 3 === 1 ? T[1] : h2(i >> 3, d, seed + 2) > 0.7 ? T[3] : T[2];
        if (y === foot) c = T[0];
      }
      if (y === top && !broken) px(x, y - 1, wet(T[0], 0.3));
      if (y === foot) px(x, y + 1, wet(T[0], 0.3));
      px(x, y, wet(c, y < rail ? 0.24 : 0.3));
    }
  }
  // her bowsprit, and what hangs from it
  line(CX + 30, CY - 14, CX + 46, CY - 23, (x, y) => { px(x, y - 1, wet(T[5])); px(x, y, wet(T[3])); px(x, y + 1, wet(T[0])); });
  line(CX + 43, CY - 20, CX + 33, CY - 9, (x, y, t) => { if (Math.round(t * 20) % 3) px(x, y, wet(T[1])); });
  // the hole in her side where the buddy goes in, with split boards round it
  for (let j = -5; j <= 5; j += 1) for (let i = -7; i <= 7; i += 1) {
    const r = Math.hypot(i / 7, j / 5) + (h2(i, j, seed + 5) - 0.5) * 0.3; if (r > 1) continue;
    px(hole.x + i, hole.y - 1 + j, r > 0.78 ? wet(T[i < 0 ? 4 : 0], 0.2) : r > 0.5 && j > 0 ? '#1e4a62' : (i === 3 && j < 0) || (i === 2 && j === -3) ? wet(T[2], 0.4) : '#101a38');
  }
  // sand drifted up along her, a few corals and weed growing on her
  for (let i = -36; i <= 34; i += 1) { const y = Math.round(axis(i) + 11 * Math.sqrt(Math.max(0, 1 - Math.max(0, i / 35) ** 1.7))); if (Math.abs(CX + i - hole.x) < 9) continue; const up = Math.round(vnoise(i, 4, 7, seed + 9) * 5) - 1; for (let j = -up; j <= 1; j += 1) px(CX + i, y + j, mix(j === -up ? S[4] : S[3], Q[4], 0.45)); }
  for (const [dx, dy, col] of [[-26, 2, 'pink'], [27, 4, 'gold'], [18, -11, 'purple'], [-8, -9, 'red'], [6, 9, 'green']]) {
    const P = REEF[col].map((v) => mix(v, Q[3], 0.2)); const x = CX + dx; const y = Math.round(axis(dx)) + dy;
    [[0, -6], [-4, -5], [4, -5], [-6, -1], [6, -2]].forEach(([a, b]) => { line(x, y, x + a, y + b, (m, n) => { px(m, n, P[2], 2, 1); px(m + 1, n, P[1]); }); px(x + a, y + b - 1, P[3], 2, 1); });
  }
  // light dancing over her
  for (let y = CY - 20; y < CY + 14; y += 1) for (let x = CX - 34; x < CX + 34; x += 1) if (((x - CX) / 34) ** 2 + ((y - CY + 2) / 13) ** 2 < 1 && Math.abs(vnoise(x, y * 1.6, 8, seed + 11) - vnoise(x + 40, y * 1.6, 8, seed + 12)) < 0.018) px(x, y, 'rgba(172,238,226,0.42)');
  // the mast, out of the water and into the sun
  const mx = CX - 4; const my = CY - 8; const lean = (y) => Math.round((my - y) * 0.16);
  for (let a = 0; a < Math.PI * 2; a += 0.2) { const k = 1 + (h2(Math.round(a * 5), 3, seed + 4) - 0.5) * 0.5; if (h2(Math.round(a * 5), 9, seed + 4) > 0.45) px(Math.round(mx + 1 + Math.cos(a) * 7 * k), Math.round(my + 1 + Math.sin(a) * 2.6 * k), Math.sin(a) > -0.3 ? '#ffffff' : Q[6]); }
  for (let y = my; y > my - 40; y -= 1) { const x = mx + lean(y); px(x - 1, y, INK); px(x, y, T[5]); px(x + 1, y, T[3]); px(x + 2, y, INK); if (y < my - 12 && y % 7 === 0) px(x, y, T[1], 2, 1); }
  { const y = my - 29; const x = mx + lean(y); // the crow's nest
    px(x - 6, y - 5, INK, 14, 8); px(x - 5, y - 4, T[5], 12, 2); for (let i = 0; i < 12; i += 1) px(x - 5 + i, y - 2, i % 3 === 2 ? T[1] : i > 8 ? T[2] : T[3], 1, 4); px(x - 5, y, T[1], 12, 1); }
  { const y = my - 40; const x = mx + lean(y); // the flag, more holes than flag
    grid(px, x + 2, y, ['kkkkkkkkkkkkk.', 'kfffffffffffkk', 'kfffwwwwfffffk', 'kffwkwwkwfffk.', 'kffwwwwwwffk..', 'kfffwkkwfffffk', 'kffffwwffffkk.', 'kfffffffffffk.', 'kkfkkffkkkffkk', '.k.k.kk...kk..'], { k: INK, f: '#4a3f6e', w: '#fff6e0' });
    px(x, y - 1, T[6], 2, 1); }
}

/** A few far keys beyond the top edge, and a sail between them. */
function farKeysF(px, up) {
  if (!up) return;
  const key = (cx, cy, rx) => {
    for (let x = -rx; x <= rx; x += 1) {
      const t = 1 - (x / rx) ** 2; const h = Math.round(3 + t * 6 + vnoise(cx + x, 3, 5, 8) * 5);
      px(cx + x, cy + 1, '#ffffff'); px(cx + x, cy, S[4]); px(cx + x, cy + 2, Q[6]); if ((x & 1) && t > 0.2) px(cx + x, cy + 3, Q[4]);
      if (t > 0.12) for (let j = 1; j <= h; j += 1) px(cx + x, cy - j, j > h - 2 ? MG[4] : j < 3 ? MG[1] : bayer(cx + x, cy - j) < 0.4 ? MG[2] : MG[3]);
    }
  };
  key(66, -26, 25); key(330, -40, 34); key(372, -36, 18); key(196, -70, 22);
  // the sail
  grid(px, 246, -44, ['....w....', '...ww....', '...wwo...', '..wwwoo..', '..wwwoo..', '.wwwwooo.', '.wwwwooo.', 'wwwwwoooo', '....d....', 'rrrrrrrrr', '.RRRRRRR.', '..aaaaa..'], { w: '#ffffff', o: '#ffb060', d: WD[1], r: '#e8566a', R: '#a83a5c', a: Q[6] });
}

// ---------- the land ----------

const TUFT = [['l.l', '.m.'], ['l..l', '.lm.', '.m..'], ['.l.', 'lml'], ['l.', 'ml']];
function landF(px, L, wa, seed, free) {
  const { W, H } = L;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const d = -isleDepth(wa, x, y);
    if (d <= 0) continue;
    const isle = isleAt(wa, x, y); const b = bayer(x, y); const f = h2(x, y, seed + 2);
    const beach = (isle.beach ?? 11) + (vnoise(x, y, 24, seed + 9) - 0.5) * 9;
    let c;
    if (d < beach) {
      // white coral sand: wet at the water, a wrack line of dry weed, dunes above
      c = d < 1.6 ? S[1] : d < 3.4 ? (b < 0.5 ? S[2] : S[3]) : S[4];
      const n = vnoise(x, y, 17, seed + 3);
      if (d >= 3.4) { if (n > 0.62 && b < (n - 0.62) * 8) c = S[5]; else if (n < 0.36 && b < (0.36 - n) * 8) c = S[3]; }
      if (d > 5 && d < 6.4 && vnoise(x, y, 5, seed + 11) > 0.62) c = '#c8aa84';
      if (f < 0.012) c = S[2]; else if (f > 0.99) c = '#ffffff';
      // the grass creeping out over it
      if (beach - d < 3.4 && b < (3.4 - beach + d) / 3.4 * 0.75) c = G[3];
    } else {
      const n = vnoise(x, y, 46, seed) * 0.6 + vnoise(x, y, 15, seed + 1) * 0.4;
      let k = 3;
      if (n > 0.57) k = n > 0.63 || b < (n - 0.57) / 0.06 ? 4 : 3; else if (n < 0.4) k = n < 0.34 || b < (0.4 - n) / 0.06 ? 2 : 3;
      if (isle.mud) { c = [ '#4e7a4e', '#5c8a52', '#6c985a', '#7ea862', '#92b66c'][k]; if (vnoise(x, y, 12, seed + 6) > 0.6) c = b < 0.6 ? '#8a7a5e' : '#7a6a56'; } else c = G[k];
      if (f < 0.03) c = isle.mud ? '#4e7a4e' : G[k - 1]; else if (f > 0.975) c = isle.mud ? '#a6c67c' : G[k + 1];
      if (d < beach + 1.5 && b < 0.5) c = G[2]; // the turf's shaded lip
    }
    px(x, y, c);
  }
  // tufts, flowers, shells
  const rnd = rng(seed + 20);
  for (let i = 0; i < (W * H) / 46; i += 1) {
    const x = Math.floor(rnd() * W); const y = Math.floor(rnd() * H); const k = rnd(); const v = rnd();
    const d = -isleDepth(wa, x, y);
    if (d < 5 || !free(x, y)) continue;
    const isle = isleAt(wa, x, y); const beach = isle.beach ?? 11;
    if (d < beach - 3) {
      if (k > 0.3) continue;
      if (k < 0.1) grid(px, x, y, v < 0.5 ? ['.pP', 'ppp', '.d.'] : ['lm.', 'mmd'], { p: '#ffb8c8', P: '#ffffff', d: '#d07a90', l: '#ffffff', m: '#ffd8a0', d2: '#d8a060' });
      else if (k < 0.15) grid(px, x, y, ['..o..', 'ooOoo', '.oOo.', 'o...o'], { o: '#f07a5a', O: '#ffc09a' });
      else { px(x, y, S[2], 2, 1); px(x, y - 1, '#ffffff'); }
    } else if (d > beach + 3) {
      const thick = vnoise(x, y, 34, seed + 31);
      if (thick < 0.42 && k > 0.35) continue;
      if (k < 0.86) grid(px, x, y, TUFT[Math.floor(v * 4)], { l: G[5], m: G[2] });
      else grid(px, x, y, ['.a.', 'aya', '.a.'], { a: ['#ff7aa8', '#fff6f0', '#ffcf4a', '#ff9a5a'][Math.floor(v * 4)], y: '#ffe890' });
    }
  }
}

/** Lanes of crushed coral, pale pink-white, their edges worn into the grass. */
function lanesF(px, L, seed) {
  const F = pathField(L.paths, 11);
  for (let y = 0; y < L.H; y += 1) for (let x = 0; x < L.W; x += 1) {
    const f = F(x, y); if (f.d > 9) continue;
    if (L.onBridge(x, y)) continue;
    const e = 5.8 + (vnoise(x, y, 6, seed) - 0.5) * 1.8; const b = bayer(x, y);
    if (f.d > e) { if (f.d < e + 1.6 && f.ny > -0.2 && b < 0.6) px(x, y, G[2]); continue; }
    let c = h2(x >> 1, y >> 1, seed + 1) < 0.18 ? '#f2dccc' : '#faecdc';
    if (f.d > e - 1.2) c = f.nx * 0.6 + f.ny > 0 ? '#d8b4a8' : '#ecd2c0';
    else if (h2(x, y, seed + 2) < 0.05) c = '#e4c4b4'; else if (h2(x, y, seed + 3) < 0.05) c = '#ffffff';
    px(x, y, c);
  }
}
/** A round square laid with old brick, and a compass star of white shell in its middle. */
function squareF(px, cx, cy, r, seed) {
  for (let y = cy - r - 1; y <= cy + r + 1; y += 1) for (let x = cx - r - 1; x <= cx + r + 1; x += 1) {
    const dx = x + 0.5 - cx; const dy = (y + 0.5 - cy) * 1.1; const d = Math.hypot(dx, dy);
    if (d > r + 0.4) continue;
    const row = Math.floor(y / 3); const u = x + (row & 1) * 3;
    let c = y % 3 === 0 ? BK[2] : u % 6 === 0 ? BK[2] : h2(Math.floor(u / 6), row, seed) < 0.3 ? BK[4] : h2(Math.floor(u / 6), row, seed) > 0.8 ? '#d49076' : BK[3];
    if (d > r - 2) c = dx + dy > 0 ? '#d0a898' : '#f6e2d2'; else if (d > r - 3) c = BK[1];
    const a = Math.atan2(dy, dx); const star = r * 0.62 * (0.32 + 0.68 * Math.abs(Math.cos(a * 2)) ** 5);
    if (d < star) c = (Math.floor((a / Math.PI) * 4 + 8.0001) & 1) ? '#f2dccc' : '#ffffff';
    if (d < 1.6) c = '#3aa0c0';
    px(x, y, c);
  }
}

// ---------- the long bridge and the docks ----------

/** The long bridge, north to south: an old, sun-bleached roadway that bends a little, on piers that stand in the sea. */
function bridgeF(px, c) {
  const { x: X0, y: Y, w, h } = c;
  const bend = (y) => -Math.round(3.4 * Math.sin(Math.max(0, Math.min(1, (y - Y) / h)) * Math.PI) ** 1.4);
  // its shadow on the water: soft at the edge, broken by the light between the rail's posts
  for (let y = Y + 12; y < Y + h - 6; y += 1) { const x = X0 + bend(y) + w; px(x - 3, y, 'rgba(18,36,92,0.34)', 8, 1); for (let i = 0; i < 6; i += 1) if (bayer(x + 5 + i, y) > i / 6) px(x + 5 + i, y, 'rgba(18,36,92,0.24)'); }
  // the piers: a wide foot of old stone in the water at each side, its crossbeam under the road, sea grass at the tide line
  for (let y = Y + 20; y < Y + h - 10; y += 26) {
    const X = X0 + bend(y);
    for (const [sx, side] of [[X - 6, 0], [X + w - 3, 1]]) {
      spr(px, sx, y, 9, 15, (b) => { b.fill(0, 0, 9, 15, (i, j) => (j < 4 && (side ? i > 6 : i < 2) ? null : j < 4 ? CO[side ? 2 : 4] : j > 11 ? (h2(i, j, y) < 0.5 ? '#4e7a5e' : CO[0]) : i < 2 ? CO[side ? 3 : 5] : i > 6 ? CO[0] : h2(i, j, 9) < 0.16 ? CO[1] : CO[side ? 2 : 3]), 'concrete'); });
      px(sx - 2, y + 15, '#ffffff', 13, 1); px(sx - 1, y + 16, Q[6], 11, 1); px(sx + 1, y + 18, Q[5], 7, 1);
    }
  }
  for (let y = Y; y < Y + h; y += 1) {
    const X = X0 + bend(y);
    for (let i = 0; i < w; i += 1) {
      const x = X + i; const n = h2(i >> 1, y >> 1, 5); const joint = (y - Y) % 26 === 7;
      let v;
      if (i < 1 || i > w - 2) v = i < 1 ? CO[1] : CO[0];
      else if (i < 4 || i > w - 5) v = (i === 1 || i === w - 4) ? CO[5] : (i === 3 || i === w - 2) ? CO[1] : CO[4]; // the rails
      else {
        const wear = vnoise(i, y, 11, 77); // patches the sun and the salt have paled, and darker tyre tracks
        v = wear > 0.62 ? '#dcd4c8' : wear < 0.36 ? '#b6b0b6' : n < 0.1 ? '#bcb6b8' : n > 0.9 ? '#d8d2cc' : '#cac4c2';
        if ((i === 9 || i === w - 10) && wear < 0.62) v = '#bab4b8';
        if (i === 4) v = '#9e98a6'; if (joint) v = '#a49eaa';
        if ((i === w / 2 - 1 || i === w / 2) && (y - Y) % 12 < 7 && n > 0.14) v = '#ffd75a';
        if ((i < 8 || i > w - 9) && vnoise(i, y, 6, 31) > 0.76) v = S[3]; // sand blown up against the rail
      }
      px(x, y, v);
    }
  }
  // rail posts, with a little cap
  for (let y = Y + 2; y < Y + h - 2; y += 13) for (const x of [X0 + bend(y), X0 + bend(y) + w - 5]) { px(x, y, CO[5], 5, 2); px(x, y + 2, CO[2], 5, 2); px(x, y + 4, CO[0], 5, 1); }
}

/** A plank dock on pilings: out into the water from the shore. dir 'v' or 'h'. */
function dockF(px, c, seed) {
  const { x: X, y: Y, w, h } = c; const v = c.dir === 'v';
  for (let y = Y + 4; y < Y + h + 4; y += 1) px(X + 4, y, 'rgba(18,36,92,0.24)', w, 1);
  for (let y = Y; y < Y + h; y += 1) for (let x = X; x < X + w; x += 1) {
    const a = v ? y - Y : x - X; const o = v ? x - X : y - Y; const wide = v ? w : h; const k = Math.floor(a / 4); const p = a % 4; const t = h2(k, seed, 9);
    const lo = h2(k, 1, seed) < 0.25 ? 1 : 0; const hi = wide - (h2(k, 2, seed) < 0.25 ? 1 : 0);
    if (o < lo || o >= hi) continue;
    let col = p === 3 ? WD[1] : p === 0 ? (t < 0.3 ? WD[5] : WD[6]) : t < 0.3 ? WD[3] : t > 0.8 ? WD[5] : WD[4];
    if (o === hi - 1 && p !== 3) col = WD[2];
    if (p === 1 && (o === lo + 2 || o === hi - 4)) col = WD[2];
    px(x, y, col);
  }
  const post = (x, y) => { px(x - 1, y + 9, 'rgba(255,255,255,0.8)', 6, 1); spr(px, x, y, 4, 9, (b) => { b.rect(0, 0, 4, 9, WD[3], 'wood'); b.rect(0, 0, 1, 9, WD[5], 'wood'); b.rect(3, 0, 1, 9, WD[1], 'wood'); b.rect(0, 0, 4, 1, WH[4], 'wood'); b.rect(0, 1, 4, 1, WH[2], 'wood'); }, { pad: 1 }); };
  if (v) { const e = c.end === 'n' ? Y - 2 : Y + h - 7; post(X - 2, e); post(X + w - 2, e); post(X - 2, Y + Math.round(h / 2) - 6); post(X + w - 2, Y + Math.round(h / 2) - 6); } else { const e = c.end === 'w' ? X - 2 : X + w - 3; post(e, Y - 5); post(e, Y + h - 6); }
}

// ---------- houses ----------

function windowF(b, x, y, w, h, shutter, o = {}) {
  b.rect(x - 1, y - 1, w + 2, h + 2, WH[4], 'white');
  b.fill(x, y, w, h, (i, j) => { const u = i - x; const v = j - y; if (u === w >> 1 || v === Math.floor(h / 2)) return WH[3]; return o.lit ? (u + v < 4 ? KY.lit[2] : KY.lit[1]) : u + v < 4 ? KY.glass[3] : u + v < 8 ? KY.glass[2] : KY.glass[1]; }, 'glass');
  if (o.arch) { b.set(x, y, WH[4], 'white'); b.set(x + w - 1, y, WH[4], 'white'); }
  if (shutter) for (const sx of [x - 5, x + w + 1]) b.fill(sx, y - 1, 4, h + 2, (i, j) => ((j - y) % 2 ? shutter : mix(shutter, i === sx ? '#ffffff' : INK, 0.22)), shutter);
  b.rect(x - 2, y + h + 1, w + 4, 1, WH[2], 'white');
}

/** A tin roof: standing seams, lit from the left, rust here and there. rows y0..y1, slanting in to the ridge. */
function tinRoof(b, w, y0, y1, slope, col) {
  const R = col ? [mix(col, INK, 0.5), mix(col, INK, 0.24), col, mix(col, '#fff4dc', 0.28), mix(col, '#ffffff', 0.52)] : TN;
  const tag = col || 'tin';
  for (let y = y0; y <= y1; y += 1) {
    const inset = Math.round(slope * (1 - (y - y0) / (y1 - y0)));
    for (let x = inset - 2; x < w - inset + 2; x += 1) {
      // the seams lean with the hips
      const u = (x - w / 2) * (1 + (inset / w) * 1.2) + w / 2; const s = ((Math.round(u) % 6) + 6) % 6;
      let c = s === 0 ? R[1] : s === 1 ? R[4] : u < w * 0.36 ? R[3] : u > w * 0.8 ? R[1] : R[2];
      if (y === y0) c = R[4]; else if (y >= y1 - 1) c = y === y1 ? R[0] : R[3];
      b.set(x, y, c, tag);
    }
  }
}

/**
 * A conch house: pastel clapboards under a tin roof, a gable with a round window and
 * gingerbread trim, and a deep white porch. o: { wall, roof (null: bare tin), door, shutter, sign, lit }.
 */
function conchF(px, X, Y, w, h, o) {
  groundShadow(px, X + w / 2 + 4, Y + h + 1, w / 2 + 5, 5, 0.26);
  const { wall } = o;
  const board = (y) => (y % 3 === 2 ? mix(wall, INK, 0.2) : y % 3 === 0 ? mix(wall, '#ffffff', 0.34) : wall);
  spr(px, X, Y - 10, w, h + 14, (b) => {
    const top = 10; const eave = top + Math.round(h * 0.36); const floor = h + 9;
    // the walls, then the big roof
    b.fill(3, eave, w - 6, floor - eave, (x, y) => (x === 3 ? '#ffffff' : x > w - 7 ? mix(board(y), INK, 0.16) : board(y)), wall);
    tinRoof(b, w, top, eave, Math.round(w * 0.13), o.roof);
    // the gable in the middle, with its round window
    const gx = w >> 1; const gh = Math.round(h * 0.34); const gt = top - 6;
    for (let y = gt; y < gt + gh; y += 1) {
      const half = Math.round((y - gt) * 0.95);
      for (let x = gx - half - 1; x <= gx + half; x += 1) b.set(x, y, board(y), wall);
      const R = o.roof || TN[2];
      for (const [x, c] of [[gx - half - 3, mix(R, '#ffffff', 0.4)], [gx - half - 2, R], [gx + half + 1, R], [gx + half + 2, mix(R, INK, 0.3)]]) b.set(x, y, c, o.roof || 'tin');
      if (y > gt + 1 && y % 2 === 0) { b.set(gx - half - 1, y, '#ffffff', 'white'); b.set(gx + half, y, '#ffffff', 'white'); } // gingerbread
    }
    for (let j = 0; j < 7; j += 1) for (let i = 0; i < 7; i += 1) { const e = (i - 3) ** 2 + (j - 3) ** 2; if (e < 13) b.set(gx - 4 + i, gt + gh - 10 + j, e > 6 ? '#ffffff' : i === 3 || j === 3 ? WH[2] : i + j < 5 ? KY.glass[3] : KY.glass[2], e > 6 ? 'white' : 'glass'); }
    // the porch: its own low roof, its shade, posts with brackets, a railing, a floor
    const pr = eave + 3; const R = o.roof ? mix(o.roof, '#ffffff', 0.12) : TN[3];
    b.fill(-2, pr, w + 4, 5, (x, y) => (y === pr ? mix(R, '#ffffff', 0.5) : y === pr + 4 ? '#ffffff' : ((x + 60) % 6 === 0 ? mix(R, INK, 0.25) : R)), o.roof || 'tin');
    b.fill(3, pr + 5, w - 6, 4, (x, y) => mix(board(y), INK, 0.3 - (y - pr - 5) * 0.05), wall);
    const wy = pr + 10; const wh = Math.min(12, floor - wy - 7); const dx = gx - 6;
    windowF(b, Math.round(w * 0.2) - 4, wy, 9, wh, o.shutter, { lit: o.lit }); windowF(b, Math.round(w * 0.8) - 5, wy, 9, wh, o.shutter, { lit: o.lit });
    b.rect(dx - 1, wy - 3, 14, floor - wy + 3, '#ffffff', 'white');
    b.fill(dx, wy - 2, 12, floor - wy + 2, (x, y) => { const i = x - dx; const j = y - wy + 2; if (j < 6 && i > 1 && i < 10 && j > 1) return i === 6 ? '#ffffff' : j < 4 ? KY.glass[3] : KY.glass[2]; return i === 0 ? mix(o.door, '#ffffff', 0.35) : i === 11 ? mix(o.door, INK, 0.3) : (i === 2 || i === 9) && j > 8 ? mix(o.door, INK, 0.18) : o.door; }, o.door);
    b.set(dx + 9, wy + 7, '#ffe27a', 'gold'); b.set(dx + 9, wy + 8, '#d89a2a', 'gold');
    const posts = [0, Math.round(w * 0.36) - 2, Math.round(w * 0.64), w - 3];
    // the railing between the posts (open before the door)
    for (const [a, z] of [[posts[0], posts[1]], [posts[2], posts[3]]]) for (let x = a; x < z; x += 1) { b.set(x, floor - 7, '#ffffff', 'white'); if (x % 3 === 0) b.rect(x, floor - 6, 1, 5, WH[3], 'white'); b.set(x, floor - 1, WH[2], 'white'); }
    for (const x of posts) { b.rect(x, pr + 5, 3, floor - pr - 5, '#ffffff', 'white'); b.rect(x + 2, pr + 5, 1, floor - pr - 5, WH[1], 'white'); b.set(x - 1, pr + 5, '#ffffff', 'white'); b.set(x - 2, pr + 5, WH[2], 'white'); b.set(x + 3, pr + 5, WH[2], 'white'); b.set(x - 1, pr + 6, WH[2], 'white'); b.set(x + 3, pr + 6, WH[1], 'white'); }
    b.fill(-2, floor, w + 4, 3, (x, y) => (y === floor ? WD[6] : y === floor + 2 ? WD[2] : x % 5 === 0 ? WD[2] : WD[4]), 'wood');
    b.fill(dx - 1, floor + 3, 14, 2, (x, y) => (y === floor + 3 ? WD[5] : WD[2]), 'wood');
    // what it is
    if (o.sign === 'note' || o.sign === 'pie') {
      const sx = gx - 10; const sy = pr - 5;
      b.rect(sx, sy, 21, 13, WD[2], 'wood'); b.rect(sx + 1, sy + 1, 19, 11, '#fff8e6', 'white');
      if (o.sign === 'note') grid((x, y, c) => b.set(x, y, c, 'white'), sx + 6, sy + 2, ['..nnnnnn', '..nnnnnn', '..n....n', '..n....n', '..n....n', 'nnn..nnn', 'nnn..nnn', '.n....n.'], { n: '#4a3a7a' });
      else grid((x, y, c) => b.set(x, y, c, 'white'), sx + 3, sy + 2, ['....ww........', '..wwwwww......', '.wwwwwwwwwl...', 'gggggggggggll.', 'gGGGGGGGGGGGgg', 'cccccccccccccc', '.cbcbcbcbcbcb.', '..bbbbbbbbbb..'], { w: '#ffffff', g: '#a8dc50', G: '#d8f488', l: '#e8f8c0', c: '#e8b064', b: '#b87a3e' });
    }
    // a flower box and a fern by the door
    for (const x of [posts[1] + 5, posts[2] - 5]) { b.rect(x - 1, floor - 3, 4, 3, '#d8744a', 'red'); for (const [i, j, c] of [[-2, -5, LF[4]], [0, -6, LF[5]], [2, -5, LF[4]], [3, -4, LF[3]], [-1, -4, LF[3]], [1, -4, LF[4]], [0, -5, '#ff7aa8']]) b.set(x + i, floor + j, c, 'leaf'); }
  });
}

/** Ernest Hemingway's house: two tall stories with arched windows, green shutters and an iron gallery all round. 112 x 92. */
function hemingwayF(px, X, Y) {
  const w = 112; const h = 92; const wall = '#f8e6a0'; const GR = '#3f9a6c';
  groundShadow(px, X + w / 2 + 4, Y + h, w / 2 + 6, 6, 0.28);
  spr(px, X, Y, w, h + 4, (b) => {
    const stone = (x, y) => { const r = Math.floor(y / 5); const u = x + (r & 1) * 5; return y % 5 === 4 || u % 10 === 0 ? mix(wall, '#c8a060', 0.4) : h2(Math.floor(u / 10), r, 3) < 0.25 ? '#fdf0ba' : wall; };
    // a chimney, the low hipped roof, the cornice
    b.fill(84, 0, 9, 12, (x, y) => (y < 2 ? BK[4] : x > 90 ? BK[1] : (x + y * 2) % 5 === 0 ? BK[2] : BK[3]), 'brick');
    tinRoof(b, w - 8, 5, 19, 17, '#8a96a8');
    // (tinRoof draws from the left edge: the house's own walls stand under it)
    b.fill(5, 20, w - 18, h - 20, (x, y) => (x > w - 19 ? mix(stone(x, y), INK, 0.14) : stone(x, y)), wall);
    const upper = 24; const deck = 50; const lower = 59; const floor = h - 5;
    const win = (x, y, hh, lit) => { windowF(b, x, y, 9, hh, GR, { arch: true, lit }); b.rect(x + 1, y - 2, 7, 1, '#ffffff', 'white'); };
    // the shade under the roof and under the gallery
    b.fill(5, 20, w - 18, 3, (x, y) => mix(stone(x, y), INK, 0.34 - (y - 20) * 0.07), wall); b.fill(5, deck + 3, w - 18, 4, (x, y) => mix(stone(x, y), INK, 0.34 - (y - deck - 3) * 0.06), wall);
    for (const x of [14, 34, 60, 80]) win(x, upper + 3, 17, x === 60);
    for (const x of [14, 80]) win(x, lower, 17); win(33, lower, 17); win(61, lower, 17);
    // the front door in the middle
    b.rect(45, lower - 3, 13, floor - lower + 3, '#ffffff', 'white'); b.fill(46, lower - 2, 11, floor - lower + 2, (x, y) => (y < lower + 5 ? ((x === 51) ? '#ffffff' : KY.glass[2]) : x === 51 ? mix(GR, INK, 0.4) : x < 48 ? mix(GR, '#ffffff', 0.25) : GR), GR); b.set(53, lower + 11, '#ffe27a', 'gold');
    // the gallery: a floor, an iron rail, thin iron posts up to the roof and down to the porch
    b.fill(-1, deck, w - 6, 3, (x, y) => (y === deck ? '#ffffff' : y === deck + 1 ? WH[2] : WH[0]), 'white');
    b.fill(-1, 19, w - 6, 2, (x, y) => (y === 19 ? '#ffffff' : WH[2]), 'white');
    const IR = '#2f7a58'; const IL = '#5cb082';
    for (let x = 0; x < w - 8; x += 1) { b.set(x, deck - 9, IL, 'iron'); if (x % 3 === 0) b.rect(x, deck - 8, 1, 8, IR, 'iron'); else if (x % 6 === 1) b.set(x, deck - 5, IL, 'iron'); b.set(x, deck - 1, IR, 'iron'); }
    for (const x of [0, 26, 53 - 9, 53 + 7, 76, w - 9]) { b.rect(x, 21, 2, deck - 21, IR, 'iron'); b.rect(x, 21, 1, deck - 21, IL, 'iron'); b.rect(x, deck + 3, 2, floor - deck - 3, IR, 'iron'); b.rect(x, deck + 3, 1, floor - deck - 3, IL, 'iron'); for (const [i, j] of [[-1, 0], [2, 0], [-2, 0], [3, 0], [-1, 1], [2, 1]]) { b.set(x + i, 21 + j, IR, 'iron'); b.set(x + i, deck + 3 + j, IR, 'iron'); } }
    b.fill(-2, floor, w - 4, 4, (x, y) => (y === floor ? '#ffffff' : y === floor + 3 ? CO[1] : x % 9 === 0 ? CO[2] : CO[4]), 'concrete');
    b.fill(42, floor + 4, 19, 3, (x, y) => (y === floor + 4 ? '#ffffff' : CO[2]), 'concrete');
  });
}

// ---------- plants ----------

/** A round leafy crown lit from the upper left, in clumps. */
function crown(b, cx, cy, rx, ry, P, seed, tag) {
  b.fill(Math.floor(cx - rx - 2), Math.floor(cy - ry - 2), Math.ceil(rx * 2 + 4), Math.ceil(ry * 2 + 4), (x, y) => {
    const a = Math.atan2(y - cy, x - cx); const w = 1 + Math.sin(a * 6 + seed) * 0.05 + Math.sin(a * 11 + seed * 2) * 0.045;
    const u = (x + 0.5 - cx) / (rx * w); const v = (y + 0.5 - cy) / (ry * w); const r = u * u + v * v;
    if (r > 1) return null;
    // clumps: each a little dome of its own
    const n = vnoise(x, y, 4.6, seed) - vnoise(x + 1.6, y + 2, 4.6, seed);
    const l = 3.1 - u * 1.1 - v * 1.7 + n * 3.4 + (bayer(x, y) - 0.5) * 0.7 - (r > 0.82 ? 0.7 : 0);
    return P[clamp(Math.round(l), 1, P.length - 1)];
  }, tag);
}
export function limeTreeF(px, X, Y, seed = 0, bare = false) {
  groundShadow(px, X + 16, Y + 33, 13, 3.4, 0.26);
  spr(px, X, Y, 28, 35, (b) => {
    b.fill(12, 20, 5, 14, (x) => (x < 13 ? RT[3] : x > 15 ? RT[1] : RT[2]), 'root'); b.set(11, 33, RT[2], 'root'); b.set(17, 33, RT[1], 'root');
    crown(b, 14, 13, 13, 12.5, LF, seed + 3, 'leaf');
    if (!bare) for (let i = 0; i < 9; i += 1) { const a = i * 2.4 + seed; const r = 3 + (i % 4) * 2.4; const x = Math.round(14 + Math.cos(a) * r * 1.1); const y = Math.round(14 + Math.sin(a) * r); grid((u, v, c) => b.set(u, v, c, 'leaf'), x - 1, y - 1, ['Ll.', 'lly', '.yd'], { L: '#f4ffb0', l: KY.lime[2], y: KY.lime[1], d: KY.lime[0] }); }
  });
}
/** A red mangrove: a low crown standing in the water on its arching prop roots. */
function mangroveF(px, X, Y, seed = 0) {
  for (let k = 0; k < 26; k += 1) if (k % 5) px(X + 5 + k, Y + 33 + (k % 3 ? 0 : 1), 'rgba(255,255,255,0.65)');
  groundShadow(px, X + 19, Y + 32, 17, 3.4, 0.24);
  spr(px, X, Y, 36, 34, (b) => {
    for (const [x0, x1] of [[17, 3], [17, 8], [18, 13], [19, 23], [19, 28], [20, 33]]) for (let t = 0; t <= 1; t += 0.03) { const x = Math.round(x0 + (x1 - x0) * Math.sin(t * Math.PI * 0.5)); const y = Math.round(17 + 16 * (1 - Math.cos(t * Math.PI * 0.5))); b.set(x, y, x1 < 18 ? RT[3] : RT[2], 'root'); b.set(x + 1, y, RT[1], 'root'); }
    crown(b, 18, 11, 17.5, 11, MG, seed + 5, 'mangrove');
  });
}
function hibiscusF(px, X, Y, col = '#ff5a8a', seed = 0) {
  groundShadow(px, X + 10, Y + 14, 9, 2.4, 0.24);
  spr(px, X, Y, 19, 15, (b) => {
    crown(b, 9.5, 8, 9.5, 7, LF, seed, 'leaf');
    for (const [x, y] of [[3, 6], [9, 3], [14, 7], [7, 10]]) grid((u, v, c) => b.set(u, v, c, 'leaf'), x - 1, y - 1, ['.L.', 'LyC', '.C.'], { L: mix(col, '#ffffff', 0.4), C: col, y: '#ffe27a' });
  });
}
/** Bougainvillea: a heap of magenta. */
function bougainF(px, X, Y, seed = 0) {
  groundShadow(px, X + 13, Y + 20, 12, 3, 0.24);
  spr(px, X, Y, 26, 21, (b) => { crown(b, 13, 11, 12.5, 10, ['#5a1e5c', '#8a2a70', '#b83a86', '#dc4e9c', '#f474b4', '#ffa6cc', '#ffd8e6'], seed, 'pink'); for (let i = 0; i < 12; i += 1) b.set(4 + Math.floor(h2(i, 1, seed) * 18), 5 + Math.floor(h2(i, 2, seed) * 13), LF[3 + (i % 2)], 'leaf'); });
}

// ---------- things ----------

/** The sign before Hemingway's house. */
export function signF(px, X, Y) {
  groundShadow(px, X + 14, Y + 26, 13, 2.4, 0.24);
  spr(px, X, Y, 28, 27, (b) => {
    for (const x of [4, 22]) { b.rect(x, 14, 2, 13, WD[3], 'wood'); b.set(x + 1, 16, WD[1], 'wood'); b.rect(x + 1, 14, 1, 13, WD[1], 'wood'); }
    b.rect(0, 1, 28, 17, '#2f7a58', 'iron'); b.rect(1, 2, 26, 15, '#fff6de', 'white'); b.rect(1, 16, 26, 1, '#e4d4b4', 'white');
    // a tiny typewriter-black heading, lines of words, and a cat's face
    b.rect(3, 4, 14, 2, '#3a3050', 'white'); for (const [y, n] of [[8, 14], [10, 12], [12, 14], [14, 9]]) for (let x = 0; x < n; x += 1) if (h2(x >> 1, y, 4) > 0.2) b.set(3 + x, y, '#8a7a90', 'white');
    grid((x, y, c) => b.set(x, y, c, 'white'), 19, 5, ['o...o', 'oo.oo', 'ooooo', 'ogogo', 'oopoo', '.ooo.'], { o: '#f09a48', g: '#2c2140', p: '#ff8aa0' });
    b.rect(8, -2, 12, 3, '#2f7a58', 'iron');
  });
}
/** The swimming pool, its deck, and the famous penny. */
function poolF(px, Z) {
  for (let y = Z.y - 5; y < Z.y + Z.h + 6; y += 1) for (let x = Z.x - 5; x < Z.x + Z.w + 5; x += 1) {
    if (!inRound(x, y, Z.x - 5, Z.y - 5, Z.w + 10, Z.h + 11, 4)) continue;
    const inP = inRound(x, y, Z.x, Z.y, Z.w, Z.h, 5);
    if (!inP) { const t = (Math.floor(x / 7) + Math.floor(y / 5)) & 1; let c = t ? '#f8e8dc' : '#f0d8cc'; if (x % 7 === 0 || y % 5 === 0) c = '#dcbcb0'; if (y > Z.y + Z.h + 4) c = '#a88a90'; if (inRound(x, y, Z.x - 1, Z.y - 1, Z.w + 2, Z.h + 2, 6)) c = '#ffffff'; px(x, y, c); continue; }
    const d = Math.min(y - Z.y, x - Z.x);
    let c = d < 2 ? '#1f86b8' : d < 3 ? '#2a9cca' : '#3cb8dc';
    const net = Math.abs(vnoise(x * 1.2, y * 1.6, 7, 3) - vnoise(x * 1.2 + 30, y * 1.6, 7, 4)); if (net < 0.04 && d > 2) c = '#9cecf4';
    if (d > 2 && (x - Z.x) % 11 === 5 && y < Z.y + 6) c = '#2a9cca';
    px(x, y, c);
  }
  // the ladder, a rubber duck, the penny in its square of concrete
  for (const x of [Z.x + Z.w - 12, Z.x + Z.w - 6]) { px(x, Z.y - 4, WH[4], 1, 8); px(x + 1, Z.y - 3, WH[1], 1, 7); }
  px(Z.x + Z.w - 11, Z.y + 1, WH[2], 5, 1);
  grid(px, Z.x + 14, Z.y + 9, ['.yy...', 'okyy..', '.yyyyy', '.yYYy.', 'wwwwww'], { y: '#ffd84a', Y: '#fff0a0', o: '#ff8a3a', k: INK, w: '#e4faff' });
  grid(px, Z.x + 2, Z.y + Z.h + 1, ['cccccc', 'coOOoc', 'cOPOoc', 'cccccc'], { c: '#c8b8b4', o: '#b8703a', O: '#e89a5a', P: '#ffd09a' });
}
function mileZeroF(px, X, Y) {
  groundShadow(px, X + 7, Y + 25, 6, 1.8, 0.24);
  spr(px, X, Y, 14, 26, (b) => { b.rect(6, 10, 2, 16, WH[3], 'white'); b.rect(7, 10, 1, 16, WH[1], 'white'); b.rect(1, 0, 12, 13, '#2f9a5c', 'iron'); b.rect(2, 1, 10, 11, '#3cb06c', 'iron'); b.rect(2, 1, 10, 1, '#8ae0a4', 'iron'); grid((x, y, c) => b.set(x, y, c, 'white'), 4, 3, ['.ww.', 'w..w', 'w..w', 'w..w', 'w..w', 'w..w', '.ww.'], { w: '#ffffff' }); });
}
/** A stack of crab traps with their painted buoys. */
function trapsF(px, X, Y) {
  groundShadow(px, X + 14, Y + 22, 14, 3, 0.24);
  spr(px, X, Y, 28, 23, (b) => {
    const trap = (x, y) => { b.fill(x, y, 13, 10, (i, j) => { const u = i - x; const v = j - y; return u % 3 === 0 || v === 0 || v === 9 ? (v === 0 ? WD[5] : WD[3]) : v % 3 === 0 ? WD[2] : '#4a4058'; }, 'wood'); };
    trap(0, 13); trap(14, 13); trap(7, 3);
    for (const [x, y, c] of [[2, 9, '#ff6a5a'], [22, 8, '#ffd04a'], [25, 10, '#4ab8f0'], [12, 0, '#ff8ac0']]) grid((u, v, k) => b.set(u, v, k, 'red'), x, y, ['.w.', 'cwc', 'ccc', 'wwc', '.d.'], { c, w: '#ffffff', d: mix(c, INK, 0.4) });
  });
}
/** A big queen conch on a stump, to blow like a horn. */
export function conchShellF(px, X, Y) {
  groundShadow(px, X + 9, Y + 20, 8, 2, 0.24);
  spr(px, X, Y, 20, 21, (b) => {
    b.fill(4, 12, 11, 9, (x) => (x < 6 ? WD[5] : x > 12 ? WD[1] : x % 3 ? WD[3] : WD[2]), 'wood'); b.rect(4, 11, 11, 2, WD[6], 'wood');
    grid((x, y, c) => b.set(x, y, c, 'shell'), 1, 0, ['......o.......', '..o..oOo..o...', '.oOooOOOooOo..', 'oOOOOOOOOOOOo.', 'tOOOppppOOOOOo', '.tOpPPPPpOOOot', '..tpPRRPPpOot.', '...tpPPPPptt..', '....ttpptt....'], { o: '#e8b88a', O: '#fff0d8', t: '#c48a6a', p: '#ff9ab0', P: '#ffc4cc', R: '#e05a80' });
  });
}
/** A pelican's piling, standing in the water. */
function pilingF(px, X, Y) { px(X - 2, Y + 20, '#ffffff', 11, 1); px(X - 1, Y + 21, Q[6], 9, 1); spr(px, X, Y, 7, 20, (b) => { b.fill(0, 0, 7, 20, (x, y) => (y < 2 ? WH[4] : y < 3 ? WH[1] : y > 15 ? (x < 3 ? '#5a8a6a' : '#3a6a5a') : x < 2 ? WD[5] : x > 4 ? WD[1] : WD[3]), 'wood'); }); }
function lampF(px, X, Y) {
  groundShadow(px, X + 5, Y + 29, 4, 1.4, 0.22);
  spr(px, X, Y, 9, 30, (b) => { b.rect(4, 9, 1, 20, '#3a6a6a', 'iron'); b.rect(5, 9, 1, 20, '#24484e', 'iron'); b.rect(3, 27, 4, 3, '#3a6a6a', 'iron'); grid((x, y, c) => b.set(x, y, c, c === '#ffe08a' || c === '#fff8d8' ? 'lamp' : 'iron'), 1, 0, ['...i...', '..iii..', '.iiiii.', '.glllg.', '.gwllg.', '.glllg.', '..glg..', '..iii..', '...i...'], { i: '#3a6a6a', g: '#24484e', l: '#ffe08a', w: '#fff8d8' }); }, { outline: (t, s) => (t?.startsWith('lamp') ? '#24484e' : sel(t, s)) });
}
/** A bicycle leaning on its stand, a basket of limes on the front. */
function bikeF(px, X, Y) {
  groundShadow(px, X + 13, Y + 17, 12, 1.8, 0.22);
  const c = '#ff7a6a';
  grid(px, X, Y, [
    '..................kk......',
    '......kkk.........mk......',
    '.......mm......LlLlmm.....',
    '.......mccccccccbbbbm.....',
    '........cc.....c.bbm......',
    '...kkkk..cc...cc.kkmk.....',
    '..k...ck..cc.cc.k..mk.k...',
    '.k...c..k..cc..k...m...k..',
    '.k..c...k..mm..k...m...k..',
    '.k.ccccccccmm..k.......k..',
    '..k....k...k....k.....k...',
    '...kkkk..........kkkkk....',
  ], { k: '#3a3454', m: '#8a90a8', c, b: '#d8a86a', L: '#d8f488', l: '#8cc83c' });
}
/** A little beached skiff, turned over and painted. */
function skiffUpF(px, X, Y) {
  groundShadow(px, X + 18, Y + 12, 18, 2.6, 0.24);
  spr(px, X, Y, 36, 13, (b) => { b.fill(0, 0, 36, 13, (x, y) => { const u = (x - 17.5) / 18; const t = 11 * (1 - u * u * 0.9) ; if (y < 12 - t || y > 11) return null; const k = y - 12 + t; return k < 1.5 ? '#ffffff' : (x + 3) % 9 === 0 ? '#3aa49a' : k < 5 ? '#7ce0cc' : y > 8 ? '#f47a6a' : '#52c4b4'; }, 'red'); });
}
function coolerF(px, X, Y) { groundShadow(px, X + 7, Y + 10, 7, 1.6, 0.22); spr(px, X, Y, 14, 10, (b) => { b.fill(0, 0, 14, 10, (x, y) => (y < 3 ? (y === 0 ? '#ffffff' : WH[2]) : x < 2 ? '#7ac8f4' : x > 11 ? '#2a6ab0' : '#3e94dc'), 'white'); b.rect(5, 5, 4, 1, '#ffffff', 'white'); }); }

/** A soft pond for the fishers: a blue hole in the lawn with a rim of coral rock. */
function blueHoleF(px, Z, seed) {
  const o = (x, y, g) => { const dx = (x + 0.5 - (Z.x + Z.w / 2)) / (Z.w / 2 + g); const dy = (y + 0.5 - (Z.y + Z.h / 2)) / (Z.h / 2 + g); return 1 - dx * dx - dy * dy + (vnoise(x, y, 11, seed) - 0.5) * 0.12; };
  for (let y = Z.y - 5; y < Z.y + Z.h + 5; y += 1) for (let x = Z.x - 5; x < Z.x + Z.w + 5; x += 1) {
    const r = o(x, y, 0); const b = bayer(x, y);
    if (o(x, y, 4) < 0) continue;
    if (r < 0) { const n = vnoise(x, y, 4, seed + 1); px(x, y, y < Z.y + Z.h / 2 ? (n < 0.4 ? S[2] : S[4]) : n < 0.4 ? S[3] : S[5]); continue; }
    let k = clamp(Math.floor(6.6 - r * 7 + (b - 0.5)), 0, 6);
    if (r < 0.1 && y < Z.y + Z.h / 2) k = 2;
    let c = Q[k];
    const net = Math.abs(vnoise(x, y * 1.6, 7, seed + 3) - vnoise(x + 30, y * 1.6, 7, seed + 4)); if (net < 0.03 && r > 0.1) c = Q[k + 1];
    px(x, y, c);
  }
  for (const [fx, fy, s] of [[0.04, 0.4, 4], [0.12, 0.84, 5], [0.9, 0.2, 4], [0.95, 0.7, 5], [0.66, 1.02, 4], [0.3, -0.03, 3.4]]) rockB(px, Math.round(Z.x + fx * Z.w - s), Math.round(Z.y + fy * Z.h - s), Math.round(s * 2), Math.round(s * 1.5));
}

/** What stands in this village, for villageprops.js PROPS: its size, the ground it blocks and its foot's row. */
export const KEYS_PROPS = {
  hemingway: { w: 112, h: 92, foot: [0, 16, 106, 76], base: 91 },
  limetree: { w: 28, h: 35, foot: [8, 24, 12, 10], base: 33 },
  mangrove: { w: 36, h: 34, foot: [3, 16, 30, 17], base: 32 },
  hibiscus: { w: 19, h: 15, foot: [2, 5, 15, 9], base: 14 },
  bougain: { w: 26, h: 21, foot: [2, 9, 22, 11], base: 20 },
  history: { w: 28, h: 27, foot: [2, 18, 24, 9], base: 26 },
  pool: { w: 66, h: 34, foot: [-3, -3, 62, 34], base: 0, flat: true },
  milezero: { w: 14, h: 26, foot: [4, 20, 6, 6], base: 25 },
  traps: { w: 28, h: 23, foot: [0, 10, 28, 13], base: 22 },
  conchshell: { w: 20, h: 21, foot: [3, 11, 14, 10], base: 20 },
  piling: { w: 7, h: 20, foot: null, base: 19 },
  keylamp: { w: 9, h: 30, foot: [2, 25, 6, 5], base: 29 },
  keybike: { w: 26, h: 18, foot: [0, 9, 25, 9], base: 17 },
  skiffup: { w: 36, h: 13, foot: [0, 3, 36, 10], base: 12 },
  cooler: { w: 14, h: 10, foot: [0, 3, 14, 7], base: 9 },
  hammock: { w: 50, h: 30, foot: null, base: 28 },
};

// ---------- the whole village ----------

export function paintKeys(canvas, L, opts = {}, lib = {}) {
  const up = opts.above || 0; // rows of the sea beyond the top edge (pixelkit.js landBuffer)
  canvas.width = L.W; canvas.height = L.H + up;
  const ctx = canvas.getContext('2d');
  const out = landBuffer(L.W, L.H, up); const { px } = out;
  const seed = L.seed || 1935; const PROPS = lib.PROPS || {}; const areas = opts.areas || [];
  const wa = L.water[0];
  const spots = [...L.slots.morning, ...L.slots.afternoon, L.shop, L.chest, L.start, L.coach].filter(Boolean);
  const free = (x, y) => !L.blockedHard(x, y, 3) && !L.onPath(x, y, 8) && !L.onBridge(x, y) && !areas.some((a) => x > a.x - 7 && x < a.x + a.w + 7 && y > a.y - 6 && y < a.y + a.h + 7) && !spots.some((s) => Math.hypot(s.x - x, s.y - 4 - y) < 9);

  seaF(px, L, wa, seed, up);
  farKeysF(px, up);
  out.mark('built', () => { reefF(px, L.reef, seed + 40); if (L.reef) wreckF(px, seed + 90); });
  landF(px, L, wa, seed + 10, free);
  lanesF(px, L, seed + 30);
  L.plazas.forEach(([x, y, r], i) => squareF(px, x, y, r, seed + 40 + i));
  areas.forEach((a, i) => (a.kind === 'pond' ? blueHoleF(px, a, seed + 70 + i) : courtB(px, a, a.kind, seed + 70 + i)));
  out.mark('built', () => L.crossings.forEach((c, i) => (c.kind === 'long' ? bridgeF(px, c) : dockF(px, c, seed + 50 + i))));

  const DRAW = {
    palm: (p) => palmB(px, p), stall: (p) => stallB(px, p.x, p.y, p.pal), laundry: (p) => laundryB(px, p.x, p.y, p.w || 84), umbrella: (p) => umbrellaB(px, p.x, p.y, p.c), surfboard: (p) => surfboardB(px, p.x, p.y, p.c), rock: (p) => rockB(px, p.x, p.y, p.w || 22, p.h || 16),
    hammock: (p) => hammockB(px, p.x, p.y, p.w || 44),
    hemingway: (p) => hemingwayF(px, p.x, p.y), limetree: (p) => limeTreeF(px, p.x, p.y, p.x + p.y), mangrove: (p) => mangroveF(px, p.x, p.y, p.x), hibiscus: (p) => hibiscusF(px, p.x, p.y, p.c, p.x), bougain: (p) => bougainF(px, p.x, p.y, p.x),
    history: (p) => signF(px, p.x, p.y), pool: (p) => poolF(px, { x: p.x, y: p.y, w: 56, h: 24 }), milezero: (p) => mileZeroF(px, p.x, p.y), traps: (p) => trapsF(px, p.x, p.y), conchshell: (p) => conchShellF(px, p.x, p.y), piling: (p) => pilingF(px, p.x, p.y), keylamp: (p) => lampF(px, p.x, p.y), keybike: (p) => bikeF(px, p.x, p.y), skiffup: (p) => skiffUpF(px, p.x, p.y), cooler: (p) => coolerF(px, p.x, p.y),
  };
  const draw = (p) => (DRAW[p.kind] ? DRAW[p.kind](p) : PROPS[p.kind]?.draw(px, p, rng(seed)));
  L.props.filter((p) => PROPS[p.kind]?.flat).forEach((p) => out.mark('built', () => draw(p)));
  const LEAFY = new Set(['palm', 'limetree', 'mangrove', 'hibiscus', 'bougain', 'garden']);
  const home = L.home; const roof = opts.homeRoof || '#e03131';
  [
    { y: home.y + home.h, draw: () => out.house(() => conchF(px, home.x, home.y, home.w, home.h, { wall: '#fff0b8', roof, door: roof, shutter: roof })) },
    ...L.houses.map((hs) => ({ y: hs.y + hs.h, draw: () => out.house(() => { conchF(px, hs.x, hs.y, hs.w, hs.h, hs); if (hs.craft) craftSign(px, hs); }) })),
    ...L.props.filter((p) => !PROPS[p.kind]?.flat).map((p) => ({ y: p.y + (PROPS[p.kind]?.base ?? 0), draw: () => out.mark(p.kind === 'hemingway' ? 'house' : LEAFY.has(p.kind) ? 'trees' : 'built', () => draw(p)) })),
  ].sort((a, b) => a.y - b.y).forEach((t) => out.at(t.y, t.draw)); // (each with its foot's row, for who walks behind it: behind.js)
  out.put(ctx);
  return canvas;
}
