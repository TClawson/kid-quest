// Buccaneer Bay in the visitor ball games (review 1, 2026-12-25: one feeling a map, "the ship
// rolls"). The games are played on the pirate ship's deck, and the deck tilts: slowly to one side,
// a moment there, and slowly to the other. Downhill is fast and uphill is slow (tag, football),
// the puck slides to the low side (hockey), and now and then the ball is a cannonball (keepy-uppy).
// The numbers of each game are in js/mapplay.js and js/tagfun.js.
//
// You see which way it tilts by the lanterns (they hang straight down, so they lean to the low
// side), by the sea behind the rail, and by the coconuts that roll about on the deck.
import { PR } from './pirateart.js';
import { lostCanvas, h2, bayer, clamp } from './pixelkit.js';

/** One full roll, to the right and to the left and back (seconds), and how flat its ends are (1: a plain wave). */
export const ROLL = { period: 12, hold: 1.5 };
/** How far the deck tilts at time t: 1 the right side is lowest, -1 the left side, 0 level. */
export const rollAt = (t) => clamp(Math.sin((t / ROLL.period) * Math.PI * 2) * ROLL.hold, -1, 1);
/** How much faster (downhill) or slower (uphill) something goes that heads dx, dy on a deck tilted by roll. k: { down, up }, the most it is. */
export function slopeSpeed(roll, dx, dy, k) {
  const d = Math.hypot(dx, dy); if (d < 0.5) return 1;
  const s = roll * (dx / d);
  return s > 0 ? 1 + (k.down - 1) * s : 1 + (1 - k.up) * s;
}

const Z = 2; // fine pixels to a game pixel
const kept = new Map();
const pic = (key, w, h, make) => {
  let c = kept.get(key);
  if (!c || lostCanvas(c)) { c = document.createElement('canvas'); c.width = w; c.height = h; make(c.getContext('2d')); kept.set(key, c); }
  return c;
};
const rows = (x, grid, key, x0 = 0, y0 = 0) => grid.forEach((row, j) => [...row].forEach((ch, i) => { if (key[ch]) { x.fillStyle = key[ch]; x.fillRect(x0 + i, y0 + j, 1, 1); } }));

const LANTERN = [
  '.....kk.....',
  '....kIIk....',
  '...kkiikk...',
  '..kIiiiidk..',
  '.kIiiiiiddk.',
  '.kkkkkkkkkk.',
  '..kyWYYyok..',
  '..kWWWYyok..',
  '..kWWWWYok..',
  '..kYWWWYok..',
  '..kyYWYyok..',
  '..kyyYyook..',
  '.kkkkkkkkkk.',
  '.kIiiiiiddk.',
  '..kkkkkkkk..',
];
const LKEY = { k: PR.ink, I: PR.iron[4], i: PR.iron[3], d: PR.iron[2], W: '#fffbe0', Y: PR.lit[2], y: PR.lit[1], o: PR.lit[0] };

/**
 * A ship's lantern on a rope from the top of the screen, its hook at x (game pixels), `long` px of rope.
 * It hangs straight down while the ship tilts under it, so it leans to the low side.
 */
export function drawLantern(ctx, x, t, long = 9, ph = 0) {
  const a = rollAt(t - 0.25 - ph) * 0.62 + Math.sin(t * 2.6 + ph * 9) * 0.05; const sx = Math.sin(a); const cy = Math.cos(a);
  const half = (v) => Math.round(v * Z) / Z;
  for (let k = 0; k < long * Z; k += 1) { const u = k / Z; ctx.fillStyle = PR.ink; ctx.fillRect(half(x + sx * u) - 0.5, half(cy * u), 1.5, 0.5); ctx.fillStyle = k % 4 < 2 ? PR.tar[7] : PR.tar[5]; ctx.fillRect(half(x + sx * u), half(cy * u), 0.5, 0.5); }
  const hx = half(x + sx * long); const hy = half(cy * long);
  // its light, two soft steps that flicker
  const glow = 0.13 + 0.03 * Math.sin(t * 7 + ph * 5);
  for (const [r, k] of [[11, 0.7], [7.5, 1]]) { ctx.fillStyle = `rgba(255,214,120,${(glow * k).toFixed(3)})`; for (let j = -r; j <= r; j += 0.5) { const w = half(Math.sqrt(Math.max(0, r * r - j * j))); ctx.fillRect(half(hx + sx * 5) - w, hy + cy * 5 + j, w * 2, 0.5); } }
  // the lantern itself leans with the rope: its rows step sideways, so every pixel stays whole
  const c = pic('lantern', 12, 15, (g) => rows(g, LANTERN, LKEY));
  for (let j = 0; j < 15; j += 1) ctx.drawImage(c, 0, j, 12, 1, half(hx - 3 + sx * (j / Z)), hy + j / Z, 6, 0.5);
}
/** The lanterns over a field `W` wide, two of them, clear of the score and of the fans' seats. */
export const drawLanterns = (ctx, W, t) => { drawLantern(ctx, W * 0.27, t); drawLantern(ctx, W * 0.73, t, 7, 0.12); };

const NUTS = [
  ['..kkkk..', '.kLLbbk.', 'kLlbbbdk', 'klbbbbdk', 'kbbbbddk', 'kbbbdddk', '.kddddk.', '..kkkk..'],
];
const NKEY = { k: '#2c1620', L: '#c89468', l: '#a87048', b: '#84502e', d: '#5e3424' };
/**
 * Coconuts that got loose on the deck: they roll to the low side and back. They only show the
 * tilt; nobody trips over one. x0..x1: the part of the field in view; y0..y1: the deck.
 */
export function drawCoconuts(ctx, t, x0, x1, y0, y1) {
  const swing = -Math.cos((t / ROLL.period) * Math.PI * 2) * 34; const gap = 96;
  const c = pic('nut', 8, 8, (g) => rows(g, NUTS[0], NKEY));
  for (let i = Math.floor((x0 - 60) / gap); i * gap < x1 + 60; i += 1) {
    const x = i * gap + 40 + h2(i, 3) * 30 + swing * (0.8 + 0.35 * h2(i, 5)); const y = y0 + 7 + h2(i, 7) * (y1 - y0 - 14);
    if (x < x0 - 6 || x > x1 + 6) continue;
    const X = Math.round(x * Z) / Z; const Y = Math.round(y * Z) / Z;
    ctx.fillStyle = 'rgba(60,30,30,0.28)'; ctx.fillRect(X - 1.5, Y + 1.5, 4.5, 1);
    ctx.drawImage(c, X - 2, Y - 2, 4, 4);
    // the three dark eyes go round as it rolls
    const a = x / 2; ctx.fillStyle = '#3a1c18';
    for (const q of [0, 0.7, 1.4]) { const u = Math.sin(a + q); if (Math.cos(a + q) > -0.15) ctx.fillRect(Math.round((x + u * 1.2) * Z) / Z - 0.5 + 0.5, Math.round((y - 0.6 + q * 0.7) * Z) / Z, 0.5, 0.5); }
  }
}

/** Hockey's sign of the tilt: sea water that came over the rail runs down the deck to the low side and back (no coconuts: they look too much like the puck). */
export function drawRunoff(ctx, t, x0, x1, y0, y1) {
  const r = rollAt(t); const swing = -Math.cos((t / ROLL.period) * Math.PI * 2) * 44; const gap = 23; const n = Math.floor((x1 - x0 + 120) / gap);
  for (let i = 0, k = Math.floor((x0 - 60) / gap); i <= n; i += 1, k += 1) {
    const x = k * gap + h2(k, 13) * 12 + swing * (0.7 + 0.6 * h2(k, 15)); const y = y0 + 6 + h2(k, 17) * (y1 - y0 - 12); const len = 2 + Math.abs(r) * (4 + 7 * h2(k, 19)); const d = r < 0 ? 1 : -1; // (its tail is uphill)
    const X = Math.round(x * Z) / Z; const Y = Math.round(y * Z) / Z;
    ctx.fillStyle = 'rgba(52,130,160,0.4)'; ctx.fillRect(d > 0 ? X : X - len, Y + 0.5, len, 0.5);
    ctx.fillStyle = 'rgba(214,244,244,0.95)'; ctx.fillRect(d > 0 ? X : X - len * 0.8, Y, len * 0.8, 0.5); ctx.fillStyle = '#ffffff'; ctx.fillRect(X - 0.5, Y - 0.5, 1.5, 1.5);
  }
}

// ---------- the ship's deck ----------
/**
 * The deck's planks, in fine pixels: (x, y) => a color as [r, g, b]. cols: [light, main, dark, seam] as
 * [r, g, b]; P: the ground comes round again every P pixels (tag), 0: it does not; N: its noise.
 */
export function deckTone(cols, mixc, lit, N, P = 0, BH = 11) {
  const [hi, main, dark, seam] = cols; const nail = mixc(seam, dark, 0.25); const LEN = P ? P / Math.max(1, Math.round(P / 142)) : 142;
  const tones = [main, mixc(main, hi, 0.4), mixc(main, dark, 0.28), mixc(main, hi, 0.18), mixc(main, dark, 0.14)];
  const n = P ? Math.round(P / LEN) : 0;
  return (x, y) => {
    const row = Math.floor(y / BH); const v = y - row * BH;
    const at = x + Math.floor(h2(row, 1, 61) * LEN); const m = Math.floor(((at % LEN) + LEN) % LEN); let id = Math.floor(at / LEN); if (n) id = ((id % n) + n) % n;
    if (v === BH - 1) return h2(x >> 2, row, 7) < 0.12 ? mixc(seam, dark, 0.5) : seam; // tar in the seams
    if (m === 0) return seam;
    const c = tones[Math.floor(h2(id, row, 62) * 5)];
    // the pegs that hold each plank's ends, a glint above each
    if (m === 4 || m === Math.floor(LEN) - 5) { if (v === 3 || v === BH - 4) return nail; if (v === 2 || v === BH - 5) return lit(c, 0.3); }
    if (v === 0) return lit(c, 0.26);
    if (v === BH - 2) return mixc(c, dark, 0.55);
    const wear = N(x, y * 2.2, 44, 63) * 0.7 + N(x, y * 2, 9, 64) * 0.3; // scrubbed pale where everybody walks
    if (wear > 0.62 + (bayer(x, y) - 0.5) * 0.06) return mixc(c, hi, 0.6);
    // the grain: long thin strokes, and a knot now and then
    const k = h2(Math.floor(((at % LEN) + LEN) % LEN / 17), row, 66); const kx = (m % 17) - 8; const ky = v - 5;
    if (k < 0.028) { const e = Math.hypot(kx * 0.7, ky); if (e < 1.2) return mixc(dark, seam, 0.4); if (e < 2.5) return dark; }
    return N(x, y * 9 + row * 31, 16, 67) > 0.64 ? mixc(c, dark, 0.38) : c;
  };
}

// ---------- hockey: the treasure chests ----------
/**
 * A goal that is an open treasure chest, seen from above: its box open toward the rink and heaped with
 * gold, its round lid thrown back behind. px(k, j, color) paints one fine pixel k back from the
 * mouth and j down; D and H: its size; inner(k, j): how far inside its outline a spot is (js/propart.js).
 */
export function paintChest(px, D, H, inner) {
  const T = PR.tar; const G = PR.gold; const I = PR.iron; const lid = D - 5; // the lid takes the back
  for (let j = 0; j < H; j += 1) {
    const band = [4, 5, 6, H - 7, H - 6, H - 5].includes(j); const mid = Math.abs(j - (H - 1) / 2) < 2;
    for (let k = 0; k < D; k += 1) {
      const d = inner(k, j); if (d < 0) continue;
      if (d === 0) { px(k, j, PR.ink); continue; }
      if (k >= lid) { // the lid: a round back of planks, lit along its top, with iron bands
        const u = (k - lid) / (D - lid); const c = u < 0.2 ? T[1] : j % 7 === 0 ? T[2] : T[clamp(Math.round(5.6 - u * 2.6 - (j / H) * 1.3), 2, 6)];
        px(k, j, band ? I[clamp(Math.round(4 - u * 2.4 - (j / H)), 1, 4)] : mid && k > D - 4 ? G[3] : c); continue;
      }
      if (d <= 2) { px(k, j, band ? (d === 1 ? I[4] : I[2]) : j < H / 2 ? (d === 1 ? T[6] : T[4]) : (d === 1 ? T[4] : T[3])); continue; }
      // the gold: coins on coins, each with a light edge; dark in the gaps, a gem here and there
      const cx = Math.floor(k / 3); const cj = Math.floor((j + (cx % 2) * 1.5) / 3); const r = h2(cx, cj, 8); const e = (k % 3) + Math.floor((j + (cx % 2) * 1.5) % 3);
      const deep = k < 2 ? 0.8 : 0;
      px(k, j, r < 0.07 ? (e < 2 ? '#ffb0b8' : PR.red[2]) : r < 0.12 ? (e < 2 ? '#c8fff0' : '#2ea08a') : G[clamp(Math.round((e < 1 ? 4 : e < 3 ? 3 : 2) - deep + (r > 0.8 ? 0.6 : 0)), 1, 4)]);
    }
  }
}

// ---------- keepy-uppy: the cannonball ----------
/** The smoke a cannonball trails, and the puff where it was kicked off. c: { x, y, h, t0, trail: [[x, y, t]...] }. */
export function drawSmoke(ctx, t, c) {
  for (const [x, y, at, big] of c.trail) {
    const u = (t - at) / (big ? 0.7 : 0.45); if (u < 0 || u >= 1) continue;
    const r = (big ? 2.5 : 1) + u * (big ? 5 : 2.2); const gx = Math.round(x * Z) / Z; const gy = Math.round((y - u * (big ? 5 : 2)) * Z) / Z;
    for (const [q, col] of [[r, `rgba(120,112,140,${(0.55 * (1 - u)).toFixed(2)})`], [r - 0.75, `rgba(238,232,226,${(0.8 * (1 - u)).toFixed(2)})`]]) {
      if (q <= 0) continue; ctx.fillStyle = col;
      for (let j = -q; j <= q; j += 0.5) { const w = Math.round(Math.sqrt(Math.max(0, q * q - j * j)) * Z) / Z; if (w > 0) ctx.fillRect(gx - w, gy + j, w * 2, 0.5); }
    }
  }
}

// ---------- tag: what stands on the deck ----------
const T0 = PR.tar;
/** Things to run round on a deck, where another map has a bush, a rock or a hay bale: a crate, a coil of rope, a keg. r: how big. */
export function drawDeckThing(ctx, kind, x, y, r) {
  const c = pic(`${kind}${r}`, r * 4 + 8, r * 5 + 8, (g) => {
    const cx = r * 2 + 4; const by = r * 5 + 4; const R = r * 2; const P = (col, i, j, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(Math.round(i), Math.round(j), w, h); };
    const el = (ex, ey, a, b, f) => { for (let j = Math.floor(ey - b); j <= ey + b; j += 1) for (let i = Math.floor(ex - a); i <= ex + a; i += 1) { const u = (i + 0.5 - ex) / a; const v = (j + 0.5 - ey) / b; const d = u * u + v * v; if (d <= 1) { const q = f(u, v, d, i, j); if (q) P(q, i, j); } } };
    if (kind === 'bush') { // a crate: a lid of boards, a front of boards with a cross brace
      const w = R; const h = Math.round(r * 2.1); const top = by - h; const lidH = Math.round(r * 1.3);
      P(PR.ink, cx - w, top - lidH - 1, w * 2, h + lidH + 2); P(PR.ink, cx - w - 1, top - lidH, w * 2 + 2, h + lidH);
      for (let i = -w; i < w; i += 1) {
        for (let j = 0; j < lidH; j += 1) P(j % 4 === 3 ? T0[4] : i < -w + 2 || j === 0 ? T0[7] : i > w - 3 ? T0[5] : (i * 7 + j * 3) % 11 === 0 ? T0[5] : T0[6], cx + i, top - lidH + j);
        for (let j = 0; j < h; j += 1) { const e = i < -w + 3 || i > w - 4 || j < 3 || j > h - 4; const x2 = Math.abs((i + w) / (w * 2) - j / h) < 0.09; P(j === 0 ? T0[3] : e || x2 ? (i < -w + 1 || j === 1 || (x2 && !e) ? T0[6] : T0[5]) : (i + w) % 6 === 5 ? T0[2] : T0[4 - (i > w * 0.3 ? 1 : 0)], cx + i, top + j); }
      }
      for (const [i, j] of [[-w + 1, 2], [w - 2, 2], [-w + 1, h - 2], [w - 2, h - 2]]) P(PR.iron[1], cx + i, top + j);
    } else if (kind === 'rock') { // a coil of thick rope, its end lying out on the deck
      const n = Math.max(3, Math.round(r * 0.55)); const th = 4;
      el(cx, by - 4, R + 1, r * 0.85 + 2, () => PR.ink);
      for (let k = 0; k < n; k += 1) {
        const cy = by - 5 - k * th * 0.75; const a = R - (k % 2); const b = r * 0.8;
        el(cx, cy, a + 1, b + 1, () => PR.ink);
        el(cx, cy, a, b, (u, v, d, i, j) => { const tw = (i + j * (u < 0 ? 1 : -1) + 200) % 5; return v > 0.55 || d > 0.8 ? (tw === 0 ? T0[4] : u > 0.4 ? T0[5] : T0[6]) : tw === 0 ? T0[5] : u + v < -0.2 ? '#fff0cc' : T0[7]; });
        if (k === n - 1) { el(cx, cy, a * 0.5, b * 0.45, (u, v, d) => (d > 0.7 ? T0[4] : T0[1])); }
      }
      for (let k = 0; k < r * 1.2; k += 1) { const i = cx + R * 0.6 + k; const j = by - 1 + Math.round(Math.sin(k / 3) * 1.4); P(PR.ink, i, j - 2, 1, 5); P(k % 4 ? T0[7] : T0[5], i, j - 1); P(k % 4 ? T0[6] : T0[4], i, j, 1, 2); }
    } else { // a keg standing up: staves, iron hoops, a dark head
      const h = Math.round(r * 3.1); const top = by - h;
      for (let j = 0; j <= h; j += 1) {
        const v = j / h; const w = Math.round(R * (0.78 + 0.2 * Math.sin(v * Math.PI))); P(PR.ink, cx - w - 1, top + j, w * 2 + 2);
        const hoop = Math.abs(v - 0.22) < 1.8 / h || Math.abs(v - 0.78) < 1.8 / h || Math.abs(v - 0.5) < 0.6 / h;
        for (let i = -w; i < w; i += 1) { const u = i / w; const l = clamp(Math.round(5.4 - Math.abs(u + 0.35) * 3.4), 2, 6); P(hoop ? PR.iron[clamp(Math.round(4 - Math.abs(u + 0.35) * 2.8), 1, 4)] : (i + w) % Math.max(4, Math.round(r * 0.7)) === 0 ? T0[Math.max(1, l - 2)] : T0[l], cx + i, top + j); }
      }
      const w = Math.round(R * 0.78); el(cx, top, w + 1, r * 0.6 + 1, () => PR.ink); el(cx, top, w, r * 0.6, (u, v, d, i) => (d > 0.72 ? T0[6] : (i + 200) % 4 === 0 ? T0[3] : u < 0 ? T0[5] : T0[4]));
    }
  });
  ctx.fillStyle = 'rgba(50,24,30,0.3)';
  for (let i = -r - 1; i <= r + 2; i += 0.5) { const w = Math.round(Math.sqrt(Math.max(0, (r + 2) ** 2 - i * i)) * 0.36 * Z) / Z; ctx.fillRect(x + i + 1, y - w + 0.5, 0.5, w * 2); }
  ctx.drawImage(c, x - r - 2, y - r * 2.5 - 2, r * 2 + 4, r * 2.5 + 4);
}
