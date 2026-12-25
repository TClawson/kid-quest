// Buccaneer Bay (the pirate map's village) in style B, "soft storybook": Port Barnacle, a town of
// ships turned upside down on gold sand; a green lagoon with a real pirate ship at the dock and an
// old rope bridge; and Skull Island, jungle round a cliff that is a giant skull, with the treasure
// heap in its mouth, the Shanty Hall, the cook's stew pot, a graveyard of anchors and the far beach
// where the kraken's bell stands.
//
// Everything is one canvas pixel per village pixel, painted into one ImageData and shown with a
// single putImageData. villageprops.js calls paintPirate(). The coast itself is in isles.js, the
// things that move (and the ship's flag) in piratelife.js.

import { mix, rng, h2, vnoise, bayer, Buf, grid, landBuffer, clamp, pathField, line } from './pixelkit.js';
import { isleDepth, isleAt } from './isles.js';
import { palmB, stallB, courtB, rockB, hammockB } from './sunsetart.js';
import { laundryB, groundShadow } from './meadowart.js';
import { craftSign } from './craftart.js';

// ---------- the palette ----------

/** Buccaneer Bay's colors: gold sand, a green lagoon, dark tarred ships, bone, coral reds and lantern light. */
export const PR = {
  sand: ['#7c5668', '#a87c74', '#cfa27e', '#e6c18e', '#f2d5a2', '#fae6bc', '#fff6dc'],
  grass: ['#1c4a4a', '#246050', '#357c50', '#4f9850', '#74b454', '#a0cc62', '#d0e68c'],
  sea: ['#143c6c', '#17548a', '#1a70a0', '#1f8eae', '#34aeb6', '#62ccbe', '#9ce4cc', '#d8f8e4'], // deep to shallow
  leaf: ['#123a40', '#1a5044', '#246c4a', '#388a4c', '#5cab50', '#90cc60', '#cdec90'],
  tar: ['#22182c', '#38242e', '#543430', '#744a38', '#966444', '#b88458', '#d8a878', '#f0cc9c'], // ships' timber
  rock: ['#2e2a48', '#4a4464', '#6a6480', '#8c869a', '#aea8b2', '#cec8c8', '#e8e2da'], // Skull Rock
  bone: ['#8a7a84', '#b8a89c', '#ddd0b4', '#f4ead0', '#fffaec'],
  red: ['#641c34', '#94283a', '#c83e40', '#ea6650', '#fc9a72'],
  gold: ['#7a4a1c', '#b0741e', '#e0a52c', '#fbd04e', '#fff0a0'],
  sail: ['#9a8492', '#c4b0a8', '#e4d4bc', '#f6ead0', '#fffaea'],
  iron: ['#1c1a2e', '#34324a', '#54526c', '#7e7c94', '#b0aec0'],
  glass: ['#24406c', '#3e74a4', '#8cc8e0', '#e0f8fc'],
  lit: ['#e08a30', '#ffc452', '#fff0b0'],
  ink: '#241a34',
};

const S = PR.sand; const G = PR.grass; const Q = PR.sea; const LF = PR.leaf; const T = PR.tar; const RK = PR.rock;
const RD = PR.red; const GD = PR.gold; const SL = PR.sail; const IR = PR.iron; const INK = PR.ink;

const EDGE = {
  roof: [T[1], T[0]], wood: [T[2], T[0]], glass: [T[1], T[0]], gold: ['#6a3c1c', '#4a2a20'], leaf: [LF[1], LF[0]], rock: [RK[1], RK[0]], iron: [IR[0], IR[0]], cloth: ['#6a5468', '#54405a'], paper: ['#8a5a44', '#5c3a3a'], bone: ['#6a5a6c', '#4a3e54'], lamp: [T[1], T[0]], flame: ['#94283a', '#641c34'], shell: ['#8a8a94', '#5c5a70'],
};
const GROUNDED = new Set(['wood', 'iron', 'rock', 'bone', 'gold']);
function sel(tag, side) {
  const base = (tag || '').split(':')[0]; const e = EDGE[base] || [INK, INK];
  if (side === 'bottom') return GROUNDED.has(base) ? INK : e[1];
  return side === 'right' ? e[1] : e[0];
}
function spr(px, X, Y, w, h, draw, o = {}) {
  const b = new Buf(w, h, o.pad ?? 6);
  draw(b);
  if (o.outline !== null) b.outline(o.outline || sel);
  b.blit(px, X, Y);
}
/** A color from a ramp by how light it is, softly dithered. */
const tone = (P, l, x, y, k = 0.8) => P[clamp(Math.round(l + (bayer(x, y) - 0.5) * k), 0, P.length - 1)];

// ---------- the sea ----------

function seaP(px, L, wa, seed, up) {
  const { W, H } = L;
  for (let y = -up; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const d = isleDepth(wa, x, y);
    if (d < 0) continue;
    const b = bayer(x, y);
    // shallow and green in the lagoon between the shores, deep blue outside it
    const inside = clamp(1 - Math.max(0, Math.abs(y - 372) - 60) / 60, 0, 1) * clamp((440 - Math.abs(x - 224) * 1.6) / 160, 0, 1);
    const flat = vnoise(x, y * 1.5, 62, seed) * 0.7 + vnoise(x, y, 21, seed + 1) * 0.3;
    let z = Math.min(5.8 - inside * 1.7, 1.2 + d * 0.11) + (flat - 0.5) * 2.6 + Math.max(0, -y) * 0.016;
    if (d < 9) z = Math.min(z, d * 0.3 + 0.4);
    // the dark water under the ship
    const sh = ((x - 292) / 88) ** 2 + ((y - 402) / 17) ** 2; if (sh < 1.3) z += (1.3 - sh) * 1.7;
    const k = clamp(Math.floor(7 - z + (b - 0.5) * 0.9), 0, 7);
    let c = Q[k];
    const wd = vnoise(x, y * 1.3, 28, seed + 7) * 0.6 + vnoise(x, y, 8, seed + 8) * 0.4;
    if (d > 11 && wd > 0.62 && k > 1 && k < 6 && (wd > 0.67 || b < (wd - 0.62) / 0.05)) c = mix(Q[k], '#145a5c', 0.42);
    const net = Math.abs(vnoise(x * 1.1, y * 1.5, 8, seed + 3) - vnoise(x * 1.1 + 40, y * 1.5 + 9, 8, seed + 4));
    if (net < 0.026 && d > 3 && k > 1) c = Q[Math.min(7, k + 1)];
    const lace = d + Math.sin(x / 5 + y / 7) * 0.7;
    if (lace < 1.3) c = '#ffffff'; else if (lace < 2.6) c = Q[7]; else if (lace > 5.4 && lace < 6.4 && vnoise(x, y, 7, seed + 5) > 0.46) c = '#eefff6';
    px(x, y, c);
  }
  for (let y = -up; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const f = h2(x, y, seed + 9); if (f > 0.0022) continue;
    if (isleDepth(wa, x, y) < 14 || isleDepth(wa, x + 7, y) < 12) continue;
    if (f < 0.0009) { px(x, y, '#ffffff'); px(x + 1, y, Q[7], 2, 1); } else { px(x + 1, y, Q[6], 4, 1); px(x, y + 1, Q[5]); px(x + 5, y + 1, Q[5]); }
  }
}

/** Beyond the top edge: far jungle isles, sea stacks, and a black sail between them. */
function farP(px, up) {
  if (!up) return;
  const isle = (cx, cy, rx, peak) => {
    for (let x = -rx; x <= rx; x += 1) {
      const t = 1 - (x / rx) ** 2; const h = Math.round(2 + t * peak + vnoise(cx + x, 3, 6, 8) * 5);
      px(cx + x, cy + 1, '#ffffff'); px(cx + x, cy, S[4]); px(cx + x, cy + 2, Q[5]); if ((x & 1) && t > 0.2) px(cx + x, cy + 3, Q[4]);
      if (t > 0.12) for (let j = 1; j <= h; j += 1) px(cx + x, cy - j, j > h - 2 ? LF[4] : j < 3 ? LF[1] : tone(LF, 2.6 - x / rx, cx + x, cy - j));
    }
  };
  isle(74, -30, 34, 14); isle(388, -44, 40, 10); isle(204, -74, 24, 6);
  for (const [x, y, h] of [[132, -22, 15], [142, -18, 9], [336, -26, 12]]) for (let j = 0; j < h; j += 1) for (let i = 0; i < 6 - j * 0.25; i += 1) { px(x + i + j * 0.12, y - j, j < 1 ? '#ffffff' : RK[clamp(4 - i, 1, 5)]); }
  grid(px, 258, -58, ['.....k.....', '....kk.....', '..kkkkk.k..', '.kkwkwkkkk.', '.kkkwkkkkk.', '.kkkkkkkkk.', '.....t..t..', 'g.tttttttt.', 'ttttttttt..', '.ttttttt...', '..aaaaaaa..'], { k: '#2a2342', w: '#f4ead0', t: T[2], g: GD[2], a: Q[6] });
}

// ---------- the land ----------

const TUFT = [['l.l', '.m.'], ['l..l', '.lm.', '.m..'], ['.l.', 'lml'], ['l.', 'ml']];
function landP(px, L, wa, seed, free) {
  const { W, H } = L;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const d = -isleDepth(wa, x, y);
    if (d <= 0) continue;
    const isle = isleAt(wa, x, y); const b = bayer(x, y); const f = h2(x, y, seed + 2);
    // Port Barnacle stands on open sand with patches of grass; Skull Island is green right down to its beach
    const n = vnoise(x, y, 46, seed) * 0.6 + vnoise(x, y, 15, seed + 1) * 0.4;
    const beach = (isle.beach ?? (isle.id === 'north' ? 20 : 13)) + (vnoise(x, y, 26, seed + 9) - 0.5) * 12 + (isle.id === 'north' ? Math.max(0, n - 0.5) * 340 : Math.max(0, n - 0.66) * 160);
    let c;
    if (d < beach) {
      c = d < 1.6 ? S[1] : d < 3.4 ? (b < 0.5 ? S[2] : S[3]) : S[4];
      const m = vnoise(x, y, 19, seed + 3);
      if (d >= 3.4) { if (m > 0.6 && b < (m - 0.6) * 8) c = S[5]; else if (m < 0.38 && b < (0.38 - m) * 8) c = S[3]; }
      // the wind's ripples in the sand
      if (d > 8 && Math.sin((x * 0.25 + y + vnoise(x, y, 14, seed + 12) * 14) * 0.9) > 0.93 && vnoise(x, y, 22, seed + 13) > 0.56) c = S[3];
      if (d > 5 && d < 6.4 && vnoise(x, y, 5, seed + 11) > 0.62) c = S[2];
      if (f < 0.01) c = S[2]; else if (f > 0.99) c = S[6];
      if (beach - d < 3.4 && b < (3.4 - beach + d) / 3.4 * 0.75) c = G[3];
    } else {
      let k = 3;
      if (n > 0.57) k = n > 0.63 || b < (n - 0.57) / 0.06 ? 4 : 3; else if (n < 0.4) k = n < 0.34 || b < (0.4 - n) / 0.06 ? 2 : 3;
      c = G[k]; if (f < 0.03) c = G[k - 1]; else if (f > 0.975) c = G[k + 1];
      if (d < beach + 1.5 && b < 0.5) c = G[2];
    }
    px(x, y, c);
  }
  const rnd = rng(seed + 20);
  for (let i = 0; i < (W * H) / 50; i += 1) {
    const x = Math.floor(rnd() * W); const y = Math.floor(rnd() * H); const k = rnd(); const v = rnd();
    if (-isleDepth(wa, x, y) < 5 || !free(x, y)) continue;
    const m = vnoise(x, y, 46, seed) * 0.6 + vnoise(x, y, 15, seed + 1) * 0.4; const isle = isleAt(wa, x, y); const d = -isleDepth(wa, x, y);
    const beach = (isle.beach ?? (isle.id === 'north' ? 20 : 13)) + (vnoise(x, y, 26, seed + 9) - 0.5) * 12 + (isle.id === 'north' ? Math.max(0, m - 0.5) * 340 : Math.max(0, m - 0.66) * 160);
    if (d < beach - 3) {
      if (k > 0.34) continue;
      if (k < 0.08) grid(px, x, y, v < 0.5 ? ['.pP', 'ppp', '.d.'] : ['lm.', 'mmd'], { p: '#ffb8a8', P: '#ffffff', d: '#c06a78', l: '#ffffff', m: '#ffe0b0' });
      else if (k < 0.12) grid(px, x, y, ['..o..', 'ooOoo', '.oOo.', 'o...o'], { o: RD[3], O: RD[4] });
      else if (k < 0.15) grid(px, x, y, ['b...b', 'bbbbb', 'b...b'], { b: PR.bone[3] }); // a bone
      else if (k < 0.18) grid(px, x, y, ['...ggg', '..gGgg', '.ggg..', 'gg....'], { g: '#5a8a7a', G: '#8ac0a4' }); // a green bottle's neck
      else { px(x, y, S[2], 2, 1); px(x, y - 1, S[6]); }
    } else if (d > beach + 3) {
      if (vnoise(x, y, 34, seed + 31) < 0.42 && k > 0.35) continue;
      if (k < 0.88) grid(px, x, y, TUFT[Math.floor(v * 4)], { l: G[5], m: G[2] });
      else grid(px, x, y, ['.a.', 'aya', '.a.'], { a: [RD[3], '#fff6dc', GD[3], '#c88af0'][Math.floor(v * 4)], y: '#ffe890' });
    }
  }
}

/** Trodden sand lanes with worn edges, a plank or a footprint here and there. */
function lanesP(px, L, seed) {
  const F = pathField(L.paths, 12);
  for (let y = 0; y < L.H; y += 1) for (let x = 0; x < L.W; x += 1) {
    const f = F(x, y); if (f.d > 10 || L.onBridge(x, y)) continue;
    const e = 6.2 + (vnoise(x, y, 7, seed) - 0.5) * 2.4; const b = bayer(x, y);
    if (f.d > e) { if (f.d < e + 1.8 && b < 0.45) px(x, y, S[2]); continue; }
    let c = h2(x >> 1, y >> 1, seed + 1) < 0.16 ? S[4] : S[5];
    if (f.d > e - 1.3) c = f.nx * 0.6 + f.ny > 0 ? S[2] : S[3]; else if (h2(x, y, seed + 2) < 0.045) c = S[3]; else if (h2(x, y, seed + 3) < 0.04) c = S[6];
    const step = f.along % 26; if (Math.abs(f.off - (step < 13 ? 1.8 : -1.8)) < 1.1 && (step % 13) < 2.6 && h2(Math.floor(f.along / 13), 3, seed) < 0.3 && f.d < 4) c = S[3];
    px(x, y, c);
  }
}
/** A round square laid with old deck planks, a brass rim round it and a compass rose burnt into its middle. */
function squareP(px, cx, cy, r, seed) {
  for (let y = cy - r - 2; y <= cy + r + 2; y += 1) for (let x = cx - r - 2; x <= cx + r + 2; x += 1) {
    const dx = x + 0.5 - cx; const dy = (y + 0.5 - cy) * 1.1; const d = Math.hypot(dx, dy);
    if (d > r + 1) continue;
    const row = Math.floor((y - cy + 200) / 4); const q = (y - cy + 200) % 4; const u = x + (row % 3) * 9; const t = h2(Math.floor(u / 22), row, seed);
    let c = q === 3 ? T[3] : u % 22 === 0 ? T[3] : tone(T, 5.1 + (t - 0.5) * 1.6 + (q === 0 ? 0.6 : 0), x, y, 0.5);
    if (q === 1 && (u % 22 === 2 || u % 22 === 20)) c = T[2];
    const a = Math.atan2(dy, dx); const star = r * 0.66 * (0.26 + 0.74 * Math.abs(Math.cos(a * 2)) ** 6); const ring = Math.abs(d - r * 0.44);
    if (d < star) c = (Math.floor((a / Math.PI) * 4 + 8.0001) & 1) ? RD[2] : SL[3]; else if (ring < 0.8) c = T[2];
    if (d < 2) c = GD[3];
    if (d > r - 0.4) c = T[1]; else if (d > r - 2.6) c = dx + dy < -r * 0.4 ? GD[3] : dx + dy > r * 0.5 ? GD[1] : GD[2];
    px(x, y, c);
  }
}

// ---------- the bridge and the dock ----------

/** The old rope bridge: planks of every width that sag and gap over the water, rope rails, one new plank. */
function ropeBridgeP(px, c, seed) {
  const { x: X, y: Y, w, h } = c;
  const sway = (y) => Math.round(2.6 * Math.sin(((y - Y) / h) * Math.PI * 2) * Math.sin(((y - Y) / h) * Math.PI));
  for (let y = Y + 10; y < Y + h - 4; y += 1) if (y % 5 < 4) px(X + sway(y) + 9, y + 4, 'rgba(12,30,74,0.26)', w - 6, 1);
  let y = Y; let i = 0;
  while (y < Y + h) {
    const k = h2(i, 1, seed); const hh = k < 0.25 ? 3 : k > 0.8 ? 5 : 4; const s = sway(y); const lo = 3 + Math.round(h2(i, 2, seed) * 2); const hi = w - 3 - Math.round(h2(i, 3, seed) * 2);
    const tilt = (h2(i, 4, seed) - 0.5) * 2.4; const P = i === 21 ? GD : T; const base = i === 21 ? 3 : 4.4 + (h2(i, 5, seed) - 0.5) * 1.8;
    if (h2(i, 6, seed) > 0.05 || i < 4) for (let j = 0; j < hh; j += 1) for (let x = lo; x < hi; x += 1) { const yy = y + j + Math.round(tilt * ((x - w / 2) / w)); px(X + s + x, yy, j === hh - 1 ? P[1] : tone(P, base + (j === 0 ? 1 : 0) - (x > hi - 3 ? 1 : 0), x, yy, 0.5)); if (j === 1 && (x === lo + 1 || x === hi - 2)) px(X + s + x, yy, T[1]); }
    y += hh + 1; i += 1;
  }
  // the ropes: a rail each side, hung from the posts, tied to the planks
  for (const [ox, side] of [[1, 0], [w - 3, 1]]) for (let q = Y - 2; q < Y + h + 2; q += 1) { const s = sway(q); const x = X + s + ox + Math.round(Math.sin((q - Y) * 0.13) * 0.6); px(x, q, q % 4 < 2 ? SL[2] : S[2], 2, 1); px(x + 2, q, side ? 'rgba(36,26,52,0.35)' : T[2]); if (q % 9 === 0) { px(side ? x - 2 : x + 2, q, S[2], 2, 1); } }
  for (const q of [Y - 6, Y + h - 6]) for (const ox of [-3, w - 3]) spr(px, X + ox, q - 8, 6, 17, (b) => { b.fill(0, 0, 6, 17, (x, yy) => (yy < 2 ? T[7] : tone(T, 6 - x * 0.9, x, yy)), 'wood'); b.rect(0, 6, 6, 1, SL[3], 'wood'); b.rect(0, 7, 6, 1, S[2], 'wood'); b.rect(0, 9, 6, 1, SL[3], 'wood'); b.rect(0, 10, 6, 1, S[1], 'wood'); });
}
/** The ship's dock: broad planks on piles, a gangplank up to her deck at its end. */
function shipDockP(px, c, seed) {
  const { x: X, y: Y, w, h } = c;
  px(X + 5, Y + 6, 'rgba(12,30,74,0.26)', w, h);
  for (let y = Y; y < Y + h; y += 1) for (let x = X; x < X + w; x += 1) {
    const k = Math.floor((y - Y) / 5); const p = (y - Y) % 5; const t = h2(k, seed, 9); const o = x - X;
    const lo = h2(k, 1, seed) < 0.3 ? 1 : 0; const hi = w - (h2(k, 2, seed) < 0.3 ? 1 : 0); if (o < lo || o >= hi) continue;
    let col = p === 4 ? T[2] : tone(T, 5.2 + (t - 0.5) * 1.6 + (p === 0 ? 0.8 : 0) - (o > hi - 4 ? 1 : 0), x, y, 0.5);
    if (p === 2 && (o === lo + 2 || o === hi - 4)) col = T[1];
    px(x, y, col);
  }
  for (let y = Y + 20; y < Y + h; y += 32) for (const x of [X - 2, X + w - 3]) { px(x - 1, y + 9, 'rgba(255,255,255,0.8)', 7, 1); spr(px, x, y, 5, 10, (b) => { b.fill(0, 0, 5, 10, (i, j) => (j < 2 ? T[7] : j > 7 ? '#3a6a58' : tone(T, 5 - i, i, j)), 'wood'); }, { pad: 1 }); }
  // a mooring rope coiled on its end
  grid(px, X + 3, Y + h - 14, ['..sSSs..', '.sSssSs.', 'sSs..sSs', 'sSs..sSs', '.sSssSs.', '..ssss..'], { s: S[2], S: SL[3] });
  // the gangplank
  for (let i = 0; i < 22; i += 1) { const y = Y + h - 26 - Math.round(i * 0.35); px(X + w - 3 + i, y, i % 5 === 4 ? T[2] : T[6], 1, 2); px(X + w - 3 + i, y + 2, i % 5 === 4 ? T[1] : T[5], 1, 6); px(X + w - 3 + i, y + 8, T[1]); }
}

// ---------- houses: ships turned upside down ----------

/** A round brass porthole. */
function porthole(b, cx, cy, r, lit) {
  b.fill(cx - r - 1, cy - r - 1, r * 2 + 3, r * 2 + 3, (x, y) => { const d = Math.hypot(x - cx, y - cy); if (d > r + 0.6) return null; if (d > r - 1.1) return x + y < cx + cy - 1 ? GD[3] : x + y > cx + cy + 2 ? GD[1] : GD[2]; return null; }, 'gold');
  b.fill(cx - r, cy - r, r * 2 + 1, r * 2 + 1, (x, y) => { const d = Math.hypot(x - cx, y - cy); if (d > r - 1.1) return null; const u = x - cx + y - cy; return lit ? (u < -1 ? PR.lit[2] : PR.lit[1]) : u < -2 ? PR.glass[3] : u < 1 ? PR.glass[2] : PR.glass[1]; }, 'glass');
}
/**
 * A house made of a ship: her hull upside down for a roof, keel up, barnacles and moss on it, a painted
 * stripe where the water used to come; the cabin under it is ship's boards, with portholes, a round-topped
 * door and a lantern. o: { wall, stripe (the kid's color on their own roof), door, sign, lit, flip }.
 */
function hullHouseP(px, X, Y, w, h, o) {
  groundShadow(px, X + w / 2 + 4, Y + h + 1, w / 2 + 6, 5, 0.26);
  const stripe = o.stripe; const ST = [mix(stripe, INK, 0.5), mix(stripe, INK, 0.24), stripe, mix(stripe, '#fff4dc', 0.35)];
  spr(px, X, Y - 14, w, h + 18, (b) => {
    const eave = Math.round(h * 0.6) + 12; const floor = h + 13; const wx = 7;
    const W2 = o.wall; const board = (x, y) => { const k = Math.floor((x + 40) / 5); const s = (x + 40) % 5; const v = (h2(k, 4, w) - 0.5) * 0.24; const c = v > 0 ? mix(W2, '#ffffff', v) : mix(W2, INK, -v); return s === 4 ? mix(W2, INK, 0.36) : s === 0 ? mix(c, '#ffffff', 0.22) : c; };
    // the cabin
    b.fill(wx, eave - 5, w - wx * 2, floor - eave + 5, (x, y) => { let c = board(x, y); if (y < eave + 4) c = mix(c, INK, 0.36 - Math.max(0, y - eave) * 0.07); if (x > w - wx - 4) c = mix(c, INK, 0.18); return c; }, 'wood');
    b.rect(wx - 1, floor - 1, w - wx * 2 + 2, 2, T[2], 'wood');
    for (const x of [wx - 1, w - wx - 2]) { b.rect(x, eave - 4, 3, floor - eave + 4, T[4], 'wood'); b.rect(x, eave - 4, 1, floor - eave + 4, T[6], 'wood'); }
    // the hull: a boat's side view with her keel in the air, the bow swept up at the right
    const top = (x) => { const u = (x - w / 2) / (w / 2 + 3); return Math.round(5 + (eave - 9) * Math.abs(u) ** (u > 0 ? 2.5 : 3.4)); };
    const rim = (x) => { const u = (x - w / 2) / (w / 2 + 3); return eave - Math.round(1.5 * u * u) + (u > 0.8 ? -Math.round((u - 0.8) * 16) : 0); };
    for (let x = -5; x < w + 5; x += 1) {
      const y0 = top(x); const y1 = rim(x); if (y0 > y1) continue;
      for (let y = y0; y <= y1; y += 1) {
        const v = (y - y0) / Math.max(1, y1 - y0); const rows = 7; const r = v * rows; const f = r - Math.floor(r); const u = (x - w / 2) / (w / 2);
        const n = h2(Math.floor((x + Math.floor(r) * 23) / 46), Math.floor(r), w); const joint = (x + Math.floor(r) * 23 + 230) % 46 === 0;
        let l = 5.2 - v * 2.2 - Math.max(0, u) * 1.2 + (n - 0.5) * 1.1 + (f < 0.22 ? 0.9 : 0);
        let c; if (joint) c = T[1]; else if (f > 0.86) c = T[v > 0.6 ? 1 : 2]; else c = tone(T, l, x, y, 0.7);
        if (Math.floor(r) === 4 || Math.floor(r) === 5) { l = 2.6 - Math.max(0, u) * 1.2 + (f < 0.2 && Math.floor(r) === 4 ? 1 : 0) - (Math.floor(r) === 5 ? 0.4 : 0); c = f > 0.9 && Math.floor(r) === 5 ? ST[0] : ST[clamp(Math.round(l + (bayer(x, y) - 0.5) * 0.7), 0, 3)]; if (h2(x >> 1, y >> 1, w + 5) > 0.95) c = T[4]; }
        // green weed left on her bottom
        const moss = vnoise(x, y, 9, w + 2) - v * 0.55; if (moss > 0.5 && v < 0.5) c = tone(LF, 3.4 - v * 3 - u, x, y, 1.4);
        b.set(x, y, c, 'roof');
      }
      // the wale along her rim, where the bulbs hang in December
      b.set(x, y1, T[5], 'roof'); b.set(x, y1 + 1, T[2], 'roof');
    }
    // her keel along the top, sweeping up into the stem over the bow
    for (let x = 6; x < w - 4; x += 1) { const y = top(x); b.set(x, y - 1, T[6], 'roof'); b.set(x, y, T[3], 'roof'); if (x > w * 0.2 && x < w * 0.72) { b.set(x, y - 2, T[6], 'roof'); b.set(x, y - 1, T[4], 'roof'); } }
    // the rudder standing up over her stern, on its two iron straps
    b.fill(3, 0, 9, top(8) + 8, (x, y) => (y < 2 && x > 8 ? null : y === 7 || y === 13 ? IR[2] : x < 5 ? T[6] : x > 9 ? T[2] : T[4]), 'roof');
    // barnacles in bunches
    for (let i = 0; i < 9; i += 1) { const x = Math.round(w * (0.12 + h2(i, 1, w) * 0.76)); const y = top(x) + 4 + Math.round(h2(i, 2, w) * (eave - top(x)) * 0.34); grid((u, v, c) => { if (b.get(u, v)) b.set(u, v, c, 'roof'); }, x, y, i % 3 ? ['.w.', 'wkg', '.g.'] : ['.w.w.', 'wkgkg', '.gwg.', '.wkg.', '..g..'], { w: '#eae4dc', g: '#a49cae', k: '#4a3f58' }); }
    // a stovepipe on the left
    const sx = Math.round(w * 0.24); const sy = top(sx); b.fill(sx, sy - 11, 6, 13, (x) => IR[clamp(3 - (x - sx) + (x === sx ? 1 : 0), 1, 4)], 'iron'); b.rect(sx - 1, sy - 13, 8, 3, IR[3], 'iron'); b.rect(sx - 1, sy - 13, 8, 1, IR[4], 'iron');
    // portholes and the door
    const dx = (w >> 1) - 7; const wy = Math.round((eave + floor) / 2);
    for (const x of [Math.round(w * 0.24), Math.round(w * 0.76)]) porthole(b, x, wy, 5, o.lit);
    b.fill(dx - 2, eave + 2, 18, floor - eave - 2, (x, y) => { const i = x - dx + 2; const j = y - eave - 2; return j < 4 && Math.hypot(i - 8.5, (j - 6) * 1.2) > 9.4 ? null : i < 2 ? T[6] : i > 15 ? T[3] : T[5]; }, 'wood');
    b.fill(dx, eave + 4, 14, floor - eave - 4, (x, y) => { const i = x - dx; const j = y - eave - 4; if (j < 3 && Math.hypot(i - 6.5, (j - 5) * 1.2) > 7.4) return null; const c = i % 4 === 3 ? mix(o.door, INK, 0.36) : i % 4 === 0 ? mix(o.door, '#ffffff', 0.28) : o.door; return j === 5 || j === floor - eave - 9 ? (i < 9 ? IR[2] : c) : c; }, 'wood');
    b.rect(dx + 10, wy + 3, 2, 2, GD[3], 'gold');
    // the ship's lantern by the door
    grid((x, y, c) => b.set(x, y, c, c === PR.lit[1] || c === PR.lit[2] ? 'lamp' : 'iron'), dx + 18, eave + 3, ['.i.', 'iii', 'lLl', 'lLl', 'iii'], { i: IR[2], l: PR.lit[1], L: PR.lit[2] });
    b.fill(dx - 3, floor + 1, 20, 3, (x, y) => (y === floor + 1 ? T[6] : x % 5 === 0 ? T[2] : T[4]), 'wood');
    // what it is, on a board hung over the door
    if (o.sign === 'note' || o.sign === 'pie') {
      const sx2 = (w >> 1) - 12; const sy2 = eave - 12; b.rect(sx2, sy2, 25, 13, T[2], 'wood'); b.rect(sx2 + 1, sy2 + 1, 23, 11, SL[3], 'cloth'); b.rect(sx2 + 1, sy2 + 11, 23, 1, SL[2], 'cloth');
      if (o.sign === 'note') grid((x, y, c) => b.set(x, y, c, 'cloth'), sx2 + 9, sy2 + 2, ['..nnnnnn', '..nnnnnn', '..n....n', '..n....n', '..n....n', 'nnn..nnn', 'nnn..nnn', '.n....n.'], { n: '#4a3a7a' });
      else grid((x, y, c) => b.set(x, y, c, 'cloth'), sx2 + 4, sy2 + 2, ['....bbbbbbbb....', '..bbBBBBBBBBbb..', '.bBBkBBkBBkBBBb.', 'bBBBBBBBBBBBBBBd', 'bBkBBkBBBkBBkBBd', '.bBBBBBBBBBBBBd.', '..ddkBBBkBBBdd..', '....dddddddd....'], { b: '#e0a060', B: '#f8cc8c', d: '#a8663a', k: '#8a4a30' }); // a ship's biscuit
    }
  });
}

// ---------- Skull Rock ----------

/** Where the loot stands in the skull's mouth, for piratelife.js. */
export const CAVE = { x: 335, y: 630, w: 62 };
/** The cliff that is a giant skull, its jaw dropped: a cave with the treasure heap in it. 146 x 146. */
function skullRockP(px, X, Y) {
  const R = 58; const cx = X + 73; const base = Y + 141; const n = (x, y, s, k) => vnoise(x, y, s, k);
  groundShadow(px, cx + 5, base, 72, 8, 0.3);
  const eye = (u, v) => Math.min(((u + 0.4) / 0.27) ** 2 + ((v - 1.27 + (u + 0.4) * 0.25) / 0.25) ** 2, ((u - 0.38) / 0.25) ** 2 + ((v - 1.27 - (u - 0.38) * 0.25) / 0.25) ** 2);
  const half = (v) => Math.max(v > 0.72 && v < 2.36 ? Math.sqrt(Math.max(0, 1 - ((v - 1.46) / 0.9) ** 2)) * 1.03 : 0, v > 0.55 && v < 1.25 ? 0.92 - 0.45 * Math.max(0, 0.82 - v) : 0, v <= 0.72 ? 0.82 + 0.05 * Math.sin(v * 9) : 0, v < 0.22 ? 1.2 - v * 1.7 : 0);
  const mouth = (u, v) => v < 0.62 - 0.55 * u * u && Math.abs(u) < 0.56 - Math.max(0, 0.12 - v) * 0.3; // the cave
  spr(px, X, Y, 146, 144, (b) => {
    for (let y = 0; y < 141; y += 1) {
      const v = (141 - y - 0.5) / R; const hw = half(v); if (hw <= 0) continue;
      for (let x = 0; x < 146; x += 1) {
        const u = (x + 0.5 - 73) / R; const wob = (n(x, y, 7, 31) - 0.5) * 0.09; if (Math.abs(u) > hw + wob) continue;
        const e = eye(u, v); const nose = v > 0.82 && v < 1.09 && Math.abs(u + 0.01) < 0.17 * ((1.11 - v) / 0.28) && !(v < 0.9 && Math.abs(u) < 0.03);
        if (e < 1 || nose) { const c = nose ? '#1e1a34' : e > 0.8 && v < 1.2 ? RK[1] : e > 0.62 && v > 1.3 ? '#16122a' : '#1e1a34'; b.set(x, y, c, 'rock'); continue; }
        // the teeth hang from the roof of the cave (one is gold, one is gone), the cave is warm inside
        const roof = 0.62 - 0.55 * u * u;
        if (Math.abs(u) < 0.6 && v < roof + 0.05 && v > roof - 0.15) {
          const q = ((u + 0.6) / 1.2) * 8; const k = Math.floor(q); const f = q - k; const len = 0.15 - (k % 3) * 0.02;
          if (k !== 5 && f > 0.1 && f < 0.94 && v > roof - len && Math.abs(u) < 0.56) { const P = k === 2 ? GD : PR.bone; b.set(x, y, tone(P, (P.length - 1) - f * 1.7 - (v < roof - len + 0.03 ? 1 : 0), x, y, 0.6), k === 2 ? 'gold' : 'bone'); continue; }
          if (v < roof) { b.set(x, y, '#1a1228', 'rock'); continue; }
        }
        if (mouth(u, v)) {
          const glow = 1 - Math.hypot(u * 1.5, (v - 0.12) * 2.2); b.set(x, y, v < 0.05 ? tone(S, 2.4 + glow, x, y) : glow > 0.62 ? '#7a4438' : glow > 0.42 + (bayer(x, y) - 0.5) * 0.12 ? '#54303a' : glow > 0.2 + (bayer(x, y) - 0.5) * 0.12 ? '#382038' : '#201530', 'rock'); continue;
        }
        let L = 3.6 - u * 1.5 + (v - 1.4) * 1.4;
        if (e < 1.75) L += v > 1.31 ? 1.3 : v < 1.14 ? 0.5 : -0.2;
        if (v < 0.86 && v > 0.55) L -= 0.7 * Math.min(1, Math.abs(u) / 0.5);
        if (Math.abs(u) > hw - 0.12) L += u > 0 ? -1.2 : 0.4;
        if (Math.abs(u) < 0.66 && v < roof + 0.13) L += v < roof + 0.08 ? -1.4 : 0.6;
        L += (n(x, y * 1.8, 9, 32) - 0.5) * 2.2 + (n(x, y, 3, 39) - 0.5) * 0.8;
        if (Math.abs(n(x, y * 0.6, 15, 33) - 0.5) < 0.014 && v > 0.9) L -= 1.7;
        let c = tone(RK, L, x, y); let t = 'rock';
        const vine = n(x, 3, 4, 34); const cap = 1.95 + 0.2 * u * u - (vine > 0.52 ? (vine - 0.52) * 2.8 : 0) + (n(x, y, 5, 35) - 0.5) * 0.12;
        const low = 0.1 + 0.42 * Math.max(0, Math.abs(u) - 0.62) + (n(x, 8, 5, 36) - 0.5) * 0.2;
        if (v > cap || (v < low && Math.abs(u) > 0.6)) { c = LF[clamp(Math.round((v > cap ? 3.7 : 2.8) - u * 1.3 + (n(x, y, 3.2, 37) - 0.5) * 5 - (v > cap && v < cap + 0.06 ? 1.5 : 0)), 0, 6)]; t = 'leaf'; }
        b.set(x, y, c, t);
      }
    }
  });
  // two torches, one at each side of the mouth
  for (const x of [cx - 44, cx + 40]) spr(px, x, base - 34, 5, 30, (b) => { b.fill(1, 9, 3, 21, (i) => T[6 - i], 'wood'); b.rect(0, 8, 5, 2, IR[3], 'iron'); grid((u, v, c) => b.set(u, v, c, 'flame'), 0, 0, ['..o..', '.oo..', '.oyo.', 'oyyo.', 'oywyo', 'oywyo', '.oyo.', '.ooo.'], { o: RD[3], y: GD[3], w: GD[4] }); }, { pad: 2 });
}

// ---------- things ----------

const LETTERS = (b, x, y, rows, pal, tag) => grid((u, v, c) => b.set(u, v, c, tag), x, y, rows, pal);
/** The post with today's treasure map nailed on it. */
function huntP(px, X, Y) {
  groundShadow(px, X + 15, Y + 34, 13, 2.4, 0.24);
  spr(px, X, Y, 30, 36, (b) => {
    for (const x of [6, 21]) b.fill(x, 4, 3, 32, (i) => T[6 - (i - x)], 'wood');
    b.fill(2, 6, 26, 21, (x, y) => ((y - 6) % 7 === 6 ? T[2] : tone(T, 4.6 - (x > 24 ? 1 : 0), x, y)), 'wood');
    b.fill(4, 7, 22, 19, (x, y) => (h2(x >> 1, y >> 1, 4) > 0.8 && (x < 6 || x > 23 || y < 9 || y > 23) ? null : x + y < 18 ? SL[4] : h2(x, y, 8) < 0.1 ? S[3] : S[5]), 'paper');
    for (const [x, y] of [[7, 21], [8, 19], [10, 18], [12, 19], [14, 17], [15, 15]]) b.set(x, y, '#7a4a38', 'paper');
    LETTERS(b, 17, 11, ['r..r', '.rr.', '.rr.', 'r..r'], { r: RD[2] }, 'paper'); LETTERS(b, 7, 10, ['.gg.', 'gGgg', '.t..', '.t..'], { g: LF[3], G: LF[4], t: T[4] }, 'paper');
    for (const x of [5, 24]) b.set(x, 8, RD[3], 'paper');
  });
}
function lampP(px, X, Y) {
  groundShadow(px, X + 4, Y + 29, 4, 1.4, 0.22);
  spr(px, X, Y, 9, 30, (b) => { b.fill(1, 2, 2, 28, (x) => T[x === 1 ? 6 : 3], 'wood'); b.rect(1, 2, 7, 2, T[5], 'wood'); b.set(6, 4, IR[2], 'iron'); LETTERS(b, 4, 5, ['.iii.', 'iiiii'], { i: IR[2] }, 'iron'); LETTERS(b, 4, 7, ['lLLwl', 'lLwwl', 'lLwLl', 'lLLLl'], { l: PR.lit[1], L: PR.lit[1], w: PR.lit[2] }, 'lamp'); b.rect(4, 11, 5, 1, IR[2], 'iron'); });
}
function barrelAt(b, x, y, w = 13, h = 15) {
  b.fill(x, y, w, h, (i, j) => { const u = (i - x + 0.5) / w - 0.5; const v = (j - y) / (h - 1); if (Math.abs(u) > 0.42 + 0.08 * Math.sin(v * Math.PI)) return null; if (j - y < 3) return j - y === 1 && Math.abs(u) < 0.3 ? T[3] : T[6]; const hoop = j - y === 5 || j - y === h - 4; return hoop ? IR[u < 0 ? 3 : 1] : (i - x) % 3 === 0 ? T[2] : tone(T, 5 - u * 4, i, j); }, 'wood');
}
function barrelsP(px, X, Y) {
  groundShadow(px, X + 20, Y + 24, 20, 3.4, 0.26);
  spr(px, X, Y, 40, 26, (b) => { barrelAt(b, 8, 0); barrelAt(b, 0, 10); barrelAt(b, 14, 11); barrelAt(b, 27, 8); });
}
function cratesP(px, X, Y) {
  groundShadow(px, X + 14, Y + 22, 14, 3, 0.24);
  spr(px, X, Y, 28, 24, (b) => {
    const box = (x, y, w, h) => b.fill(x, y, w, h, (i, j) => { const u = i - x; const v = j - y; if (v < 3) return v === 0 ? T[7] : T[6]; if (u < 2 || u > w - 3 || v < 5 || v > h - 3) return u > w - 3 ? T[3] : T[5]; return Math.abs(u - (v - 4) * ((w - 4) / (h - 6)) - 2) < 1 ? T[5] : v % 3 === 0 ? T[2] : T[4]; }, 'wood');
    box(6, 0, 14, 12); box(0, 11, 14, 13); box(14, 12, 14, 12);
    LETTERS(b, 18, 17, ['.b.b.', 'bbbbb', 'bkbkb', '.bbb.', '.b.b.'], { b: SL[3], k: INK }, 'wood');
  });
}
/** A ship's wheel on a stand, twice as big as it need be. */
function wheelP(px, X, Y) {
  groundShadow(px, X + 13, Y + 26, 11, 2, 0.24);
  spr(px, X, Y, 26, 27, (b) => {
    b.fill(8, 20, 10, 7, (x, y) => tone(T, 4.4 - (x - 8) * 0.25 + (y === 20 ? 1 : 0), x, y), 'wood');
    for (let q = 0; q < 8; q += 1) { const a = (q / 8) * Math.PI * 2; for (let r = 2; r < 12.6; r += 0.5) b.set(Math.round(12.5 + Math.cos(a) * r), Math.round(12 + Math.sin(a) * r), T[r > 10 ? 6 : 5], 'wood'); }
    b.fill(0, 0, 26, 26, (x, y) => { const d = Math.hypot(x - 12.5, y - 12); return Math.abs(d - 8.4) < 1.4 ? tone(T, 5.4 - (x - 12.5 + y - 12) * 0.13, x, y) : d < 2.6 ? GD[x + y < 24 ? 3 : 2] : null; }, 'wood');
  });
}
/** An anchor standing in the ground, tilted; big: how much of it. */
function anchorAt(b, cx, y, s, rust, tilt = 0) {
  const P = rust ? ['#4a2a34', '#7a4238', '#a8603e', '#cc8452', '#e8ac74'] : IR; const h = 26 * s;
  const at = (u, v, c) => { const x = Math.round(cx + u * s + (v / 26) * tilt * -s * 6); const yy = Math.round(y + v * s); b.set(x, yy, c, 'iron'); };
  const k = 0.5 / s;
  for (let v = 4; v < 26; v += k) for (let u = -1.2; u <= 1.2; u += k) at(u, v, P[u < -0.2 ? 4 : u < 0.6 ? 3 : 1]);
  for (let u = -7; u <= 7; u += k) for (let v = 6; v < 8.4; v += k) at(u, v, P[v < 7 ? 4 : 2]);
  for (let a = 0; a < 6.3; a += 0.06) for (const r of [2.2, 3]) at(Math.cos(a) * r, 1.6 + Math.sin(a) * r, P[Math.sin(a) + Math.cos(a) < 0 ? 4 : 2]);
  for (let a = 0.25; a < Math.PI - 0.25; a += 0.03) for (let r = 9; r < 11.6; r += k) at(Math.cos(a) * r * 1.05, 15.5 + Math.sin(a) * r, P[r < 10 ? 3 : Math.cos(a) < 0 ? 2 : 1]);
  for (const d of [-1, 1]) for (let i = 0; i < 6; i += k) for (let j = 0; j < 6 - i; j += k) at(d * (12.6 - i * 0.9) + d * -j * 0.2, 19 - j, P[d < 0 ? 4 : 2]);
  return h;
}
function anchorP(px, X, Y) { groundShadow(px, X + 12, Y + 30, 12, 2.4, 0.26); spr(px, X, Y, 24, 32, (b) => { anchorAt(b, 12, 3, 1.08, false, 0.4); }); mound(px, X + 12, Y + 31, 11); }
/** A little drift of sand round something's foot. */
function mound(px, cx, y, r) { for (let x = -r; x <= r; x += 1) { const h = Math.round((1 - (x / r) ** 2) * 3 + vnoise(cx + x, y, 4, 3) * 1.4); for (let j = 0; j < h; j += 1) px(cx + x, y - j, j === h - 1 ? S[5] : S[x > r * 0.4 ? 3 : 4]); } }
function anchorsP(px, X, Y) {
  groundShadow(px, X + 38, Y + 52, 36, 4, 0.2);
  for (const [cx, y, s, rust, t] of [[14, 2, 0.9, 1, 0.6], [60, 0, 0.86, 0, -0.7], [36, 5, 1.55, 1, -0.4], [10, 26, 0.8, 0, -0.5], [66, 24, 0.95, 1, 0.8]]) { const h = Math.round(27 * s); spr(px, X + cx - 26, Y + y, 52, h, (b) => anchorAt(b, 26, 2, s, rust, t)); mound(px, X + cx, Y + y + h + 1, Math.round(12 * s)); }
  // a sign: R.I.P.
  spr(px, X + 38, Y + 44, 17, 11, (b) => { b.fill(0, 0, 17, 9, (x, y) => (y === 8 ? T[3] : T[6]), 'wood'); LETTERS(b, 2, 2, ['kk..k.kk.', 'k.k.k.k.k', 'kk..k.kk.', 'k.k.k.k..'], { k: T[1] }, 'wood'); b.rect(7, 9, 2, 3, T[3], 'wood'); });
}
function cannonP(px, X, Y) {
  groundShadow(px, X + 16, Y + 16, 15, 2.4, 0.26);
  spr(px, X, Y, 32, 18, (b) => {
    b.fill(2, 1, 28, 10, (x, y) => { const t = (x - 2) / 28; const c = 7 - t * 2.4; const r = 4.6 - t * 1.4 + (x > 26 ? 0.9 : 0); const v = (y + 0.5 - c) / r; return Math.abs(v) > 1 ? null : x === 9 || x === 18 ? IR[3] : IR[clamp(Math.round(2.4 - v * 1.7 + (bayer(x, y) - 0.5) * 0.7), 0, 4)]; }, 'iron');
    b.fill(3, 11, 20, 3, (x, y) => T[y === 11 ? 5 : 3], 'wood');
    for (const cx of [7, 19]) b.fill(cx - 4, 9, 9, 9, (x, y) => { const d = Math.hypot(x - cx, y - 13); return d > 4.2 ? null : d > 2.8 ? T[x + y < cx + 13 ? 6 : 3] : d < 1.2 ? GD[3] : T[2]; }, 'wood');
  });
  for (const [x, y] of [[26, 12], [30, 14], [28, 9]]) spr(px, X + x, Y + y, 4, 4, (b) => { b.fill(0, 0, 4, 4, (i, j) => IR[i + j < 2 ? 4 : i + j < 5 ? 2 : 1], 'iron'); }, { pad: 1 });
}
function fernP(px, X, Y, seed = 0) {
  groundShadow(px, X + 10, Y + 13, 9, 2, 0.24);
  spr(px, X, Y, 20, 14, (b) => { for (let i = 0; i < 9; i += 1) { const a = -Math.PI * (0.04 + (i / 8) * 0.92); const len = 9 + h2(i, 1, seed) * 3; for (let t = 0; t < 1; t += 0.05) { const x = 10 + Math.cos(a) * len * t; const y = 12 + Math.sin(a) * len * t * 1.05 + t * t * 5; const k = 4.6 - (i / 8) * 2 + (1 - t); b.set(x, y, LF[clamp(Math.round(k), 1, 6)], 'leaf'); if (Math.round(t * 20) % 2) { b.set(x, y - 1, LF[clamp(Math.round(k + 0.8), 1, 6)], 'leaf'); b.set(x, y + 1, LF[clamp(Math.round(k - 1.4), 0, 6)], 'leaf'); } } } });
}
function flowerbushP(px, X, Y, col, seed) {
  groundShadow(px, X + 10, Y + 14, 9, 2.4, 0.24);
  spr(px, X, Y, 19, 15, (b) => {
    b.fill(0, 0, 19, 15, (x, y) => { const u = (x - 9.5) / 9.5; const v = (y - 8) / 7; if (u * u + v * v > 1 + (vnoise(x, y, 3, seed) - 0.5) * 0.3) return null; return LF[clamp(Math.round(3.2 - u - v * 1.6 + (vnoise(x, y, 4, seed) - 0.5) * 3), 1, 6)]; }, 'leaf');
    for (const [x, y] of [[3, 6], [9, 3], [14, 7], [7, 10]]) LETTERS(b, x - 1, y - 1, ['.L.', 'LyC', '.C.'], { L: mix(col, '#ffffff', 0.4), C: col, y: '#ffe27a' }, 'leaf');
  });
}
/** The cook's stew pot on its fire. */
function potP(px, X, Y) {
  groundShadow(px, X + 20, Y + 42, 20, 3.6, 0.28);
  spr(px, X, Y, 40, 44, (b) => {
    // a tripod of poles over it
    for (const [x0, x1] of [[3, 19], [37, 21], [20, 20]]) line(x0, 42, x1, 1, (x, y) => { b.set(x, y, T[5], 'wood'); b.set(x + 1, y, T[3], 'wood'); });
    b.rect(20, 3, 1, 12, IR[3], 'iron');
    // fire and logs
    b.fill(8, 36, 24, 6, (x, y) => ((x + y) % 7 < 2 ? T[5] : T[2]), 'wood');
    for (let x = 9; x < 31; x += 1) { const h = 4 + vnoise(x, 2, 3, 6) * 9; for (let j = 0; j < h; j += 1) b.set(x, 39 - j, j < h * 0.35 ? GD[4] : j < h * 0.7 ? GD[3] : RD[3], 'flame'); }
    b.fill(5, 14, 31, 22, (x, y) => { const u = (x - 20) / 15.5; const v = (y - 23) / 12; if (y > 17 && u * u + v * v > 1) return null; if (y <= 17 && Math.abs(u) > 0.94) return null; if (y < 17) return y === 14 ? IR[4] : Math.abs(u) > 0.84 ? IR[3] : null; return IR[clamp(Math.round(2.2 - u * 1.4 - v * 0.8 + (bayer(x, y) - 0.5) * 0.8), 0, 4)]; }, 'iron');
    b.fill(7, 15, 27, 3, (x, y) => (h2(x >> 1, y, 5) > 0.75 ? '#f0a04a' : h2(x, y, 6) > 0.8 ? '#e8ecb0' : ['#a8c04a', '#86a43a'][y & 1]), 'leaf');
    LETTERS(b, 13, 11, ['.bb....', 'bbbbbbb', '.bb....'], { b: PR.bone[3] }, 'bone'); // a bone sticking out
  });
}
function hammockP(px, X, Y) { palmB(px, { x: X - 4, y: Y - 2 }); palmB(px, { x: X + 52, y: Y + 2 }); hammockB(px, X + 12, Y + 24, 52); }

/** What stands in this village, for villageprops.js PROPS: its size, the ground it blocks and its foot's row. */
export const PIRATE_PROPS = {
  hunt: { w: 30, h: 36, foot: [4, 26, 22, 9], base: 35 },
  pirlamp: { w: 9, h: 30, foot: [2, 25, 6, 5], base: 29 },
  barrels: { w: 40, h: 26, foot: [0, 10, 40, 15], base: 25 },
  crates: { w: 28, h: 24, foot: [0, 10, 28, 13], base: 23 },
  bigwheel: { w: 26, h: 27, foot: [2, 18, 22, 8], base: 26 },
  anchorp: { w: 24, h: 32, foot: [2, 22, 20, 9], base: 31 },
  cannonold: { w: 32, h: 18, foot: [0, 7, 32, 10], base: 17 },
  fern: { w: 20, h: 14, foot: [3, 6, 14, 7], base: 13 },
  pirateship: { w: 216, h: 188, foot: null, base: 184 },
  skullrock: { w: 146, h: 146, foot: [4, 40, 138, 98], base: 140 },
  stewpot: { w: 40, h: 44, foot: [4, 24, 32, 19], base: 43 },
  anchors: { w: 76, h: 56, foot: [2, 18, 72, 36], base: 55 },
  hammockp: { w: 84, h: 52, foot: [6, 42, 72, 9], base: 51 },
};

/** Where the ship lies: her picture's corner (krakenart.js SHIP is its size; piratelife.js draws her). */
export const MOORED = { x: 206, y: 268 };

// ---------- the whole village ----------

export function paintPirate(canvas, L, opts = {}, lib = {}) {
  const up = opts.above || 0;
  canvas.width = L.W; canvas.height = L.H + up;
  const ctx = canvas.getContext('2d');
  const out = landBuffer(L.W, L.H, up); const { px } = out;
  const seed = L.seed || 1718; const PROPS = lib.PROPS || {}; const areas = opts.areas || [];
  const wa = L.water[0];
  const spots = [...L.slots.morning, ...L.slots.afternoon, L.shop, L.chest, L.start, L.coach].filter(Boolean);
  const free = (x, y) => !L.blockedHard(x, y, 3) && !L.onPath(x, y, 8) && !L.onBridge(x, y) && !areas.some((a) => x > a.x - 7 && x < a.x + a.w + 7 && y > a.y - 6 && y < a.y + a.h + 7) && !spots.some((s) => Math.hypot(s.x - x, s.y - 4 - y) < 9);
  seaP(px, L, wa, seed, up);
  farP(px, up);
  landP(px, L, wa, seed + 10, free);
  lanesP(px, L, seed + 30);
  L.plazas.forEach(([x, y, r], i) => squareP(px, x, y, r, seed + 40 + i));
  areas.forEach((a, i) => (a.kind === 'pond' ? lagoonP(px, a, seed + 70 + i) : courtB(px, a, a.kind, seed + 70 + i)));
  out.mark('built', () => L.crossings.forEach((c, i) => (c.kind === 'rope' ? ropeBridgeP(px, c, seed + 50 + i) : shipDockP(px, c, seed + 50 + i))));

  const DRAW = {
    palm: (p) => palmB(px, p), stall: (p) => stallB(px, p.x, p.y, p.pal), laundry: (p) => laundryB(px, p.x, p.y, p.w || 84), rock: (p) => rockB(px, p.x, p.y, p.w || 22, p.h || 16),
    hunt: (p) => huntP(px, p.x, p.y), pirlamp: (p) => lampP(px, p.x, p.y), barrels: (p) => barrelsP(px, p.x, p.y), crates: (p) => cratesP(px, p.x, p.y), bigwheel: (p) => wheelP(px, p.x, p.y), anchorp: (p) => anchorP(px, p.x, p.y),
    cannonold: (p) => cannonP(px, p.x, p.y), fern: (p) => fernP(px, p.x, p.y, p.x), hibiscus: (p) => flowerbushP(px, p.x, p.y, p.c, p.x), skullrock: (p) => skullRockP(px, p.x, p.y), stewpot: (p) => potP(px, p.x, p.y), anchors: (p) => anchorsP(px, p.x, p.y), hammockp: (p) => hammockP(px, p.x, p.y),
    pirateship: () => {},
  };
  const draw = (p) => (DRAW[p.kind] ? DRAW[p.kind](p) : PROPS[p.kind]?.draw(px, p, rng(seed)));
  L.props.filter((p) => PROPS[p.kind]?.flat).forEach((p) => out.mark('built', () => draw(p)));
  const LEAFY = new Set(['palm', 'fern', 'hibiscus', 'garden', 'hammockp']);
  const home = L.home; const roof = opts.homeRoof || '#e03131';
  [
    { y: home.y + home.h, draw: () => out.house(() => hullHouseP(px, home.x, home.y, home.w, home.h, { wall: '#e0b070', stripe: roof, door: roof })) },
    ...L.houses.map((hs) => ({ y: hs.y + hs.h, draw: () => out.house(() => { hullHouseP(px, hs.x, hs.y, hs.w, hs.h, { ...hs, stripe: hs.shutter }); if (hs.craft) craftSign(px, hs); }) })),
    ...L.props.filter((p) => !PROPS[p.kind]?.flat).map((p) => ({ y: p.y + (PROPS[p.kind]?.base ?? 0), draw: () => out.mark(LEAFY.has(p.kind) ? 'trees' : 'built', () => draw(p)) })),
  ].sort((a, b) => a.y - b.y).forEach((t) => out.at(t.y, t.draw));
  out.put(ctx);
  return canvas;
}

/** A tide pool for the fishers: a green hole in the ground with a rim of dark rock. */
function lagoonP(px, Z, seed) {
  const o = (x, y, g) => { const dx = (x + 0.5 - (Z.x + Z.w / 2)) / (Z.w / 2 + g); const dy = (y + 0.5 - (Z.y + Z.h / 2)) / (Z.h / 2 + g); return 1 - dx * dx - dy * dy + (vnoise(x, y, 11, seed) - 0.5) * 0.12; };
  for (let y = Z.y - 5; y < Z.y + Z.h + 5; y += 1) for (let x = Z.x - 5; x < Z.x + Z.w + 5; x += 1) {
    const r = o(x, y, 0); if (o(x, y, 4) < 0) continue;
    if (r < 0) { const n = vnoise(x, y, 4, seed + 1); px(x, y, y < Z.y + Z.h / 2 ? (n < 0.4 ? S[1] : S[3]) : n < 0.4 ? S[2] : S[4]); continue; }
    const k = r < 0.1 && y < Z.y + Z.h / 2 ? 2 : clamp(Math.floor(6.6 - r * 6 + (bayer(x, y) - 0.5)), 0, 6);
    const net = Math.abs(vnoise(x, y * 1.6, 7, seed + 3) - vnoise(x + 30, y * 1.6, 7, seed + 4)); px(x, y, net < 0.03 && r > 0.1 ? Q[k + 1] : Q[k]);
  }
  for (const [fx, fy, s] of [[0.04, 0.4, 4], [0.12, 0.84, 5], [0.9, 0.2, 4], [0.95, 0.7, 5], [0.66, 1.02, 4], [0.3, -0.03, 3.4]]) rockB(px, Math.round(Z.x + fx * Z.w - s), Math.round(Z.y + fy * Z.h - s), Math.round(s * 2), Math.round(s * 1.5));
}
