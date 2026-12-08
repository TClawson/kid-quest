// The fishing lakes' pictures (js/fishing.js): each lake's sky, the land across the water, the
// water itself, the lake bed and the bank the buddies fish from. Painted once for a game, in
// the lake's fine pixels (Z for each game pixel; the sizes here are in fine pixels at Z = 2).
//
// Three layers, so the view has depth when the boat rows out and the clouds can drift:
//   sky     the sky and the far hills (moves at PAR of the boat's speed)
//   clouds  little pictures that drift over the sky, behind the far shore
//   field   the far shore, the water, the bed and the bank (clear where the sky shows)
//
// What each lake looks like is in js/lakelooks.js; the shapes they share in js/lakekit.js.
import { vnoise, h2, bayer, clamp, rng } from './pixelkit.js';
import { C, mixc, lit, pal, fade, steps, dith, smooth, Pic, skyFill, cloudPic, stoneAt } from './lakekit.js';
import { LOOKS } from './lakelooks.js';

/** How much of the boat's way the sky and the far hills move. */
export const PAR = 0.3;

const SNOW = pal('#ffffff', '#eef3fa', '#d3deee', '#b4c4dc');

/**
 * Paints a fishing game's lake. g: the Fishing game (its size, surface, bank, bed and spot).
 * Returns { field, sky, clouds: [{ pic, x, y, v }], span, live }: canvases in fine pixels. A
 * cloud is drawn over the sky at ((x + t * v) mod span) - its width. live: what moves in this
 * lake's sky ({ stars: [[x, y]], embers, ... }), for fishing.js to draw each frame.
 */
export function paintLake(g) {
  const { Z, W, H } = g; const sp = g.spot;
  const FW = W * Z; const FH = H * Z; const FS = g.surface * Z; const BX = g.bankX * Z;
  const look = LOOKS[sp.far] || LOOKS.trees;
  const VW = g.fieldW * Z; const SW = VW + Math.ceil(g.camMax * Z * PAR) + 2;
  const sky = new Pic(SW, FS); const fld = new Pic(FW, FH);
  const bedF = (i) => { const gx = i / Z; const g0 = Math.floor(gx); const t = gx - g0; return Math.round((g.bedAt(g0) * (1 - t) + g.bedAt(g0 + 1) * t) * Z); };
  const A = { g, Z, sp, FW, FH, FS, BX, VW, SW, sky, fld, look, bedF, r: rng(77), snowy: Boolean(g.snowy), top: FS - 3 * Z, live: {} };
  // With the boat the view never reaches the picture's left edge (the boat's stern stops at the
  // bank), so what stands on the bank moves to the part of it a kid who rows in can see:
  //   edge   where the tall thing at the picture's edge stands (look.frame)
  //   at(f)  a place f of the way along the bank's top that shows (look.props)
  const left = g.boat ? g.camMin * Z : 0;
  A.left = left; A.edge = clamp(BX - 60, 0, left); A.vis = BX - left >= 30 ? left : 0;
  A.at = (f) => Math.round(A.vis + (BX - A.vis) * f);
  /** fn(x) for a thing that stands once in each stretch of the far shore: first in view from the bank. */
  A.along = (first, fn) => { const r = rng(Math.round(first * 1000) + 5); for (let x = BX + (VW - BX) * first; x < FW - 20; x += VW * (0.9 + r() * 0.5)) fn(Math.round(x), r); };
  // ----- the sky and the far land
  skyFill(sky, (A.snowy && look.wintersky) || look.sky);
  look.back?.(A);
  // ----- clouds
  const clouds = []; const span = SW + 200;
  const cl = (A.snowy && look.winterclouds) || look.clouds;
  if (cl) {
    const cr = rng(31); const band = pal(...cl.tones);
    const count = Math.max(3, Math.round((cl.n * span * Math.max(1, FS / 110)) / 640));
    for (let i = 0; i < count; i += 1) {
      const far = i % 3 === 2; const w = Math.round((far ? 26 + cr() * 20 : 44 + cr() * 44) * (cl.wide ?? 1)); const h = Math.max(5, Math.round(w * (far ? 0.26 : 0.34) * (cl.thick ?? 1)));
      const y = Math.round(FS * (far ? 0.4 + cr() * 0.2 : 0.03 + cr() * 0.32));
      const tn = far ? fade(band, look.sky[Math.min(look.sky.length - 1, 3)], 0.35) : band;
      clouds.push({ pic: cloudPic(w, h, 100 + i * 7, tn, cl.flat ?? 0.5).canvas(), x: Math.round(((i + cr() * 0.7) / count) * span), y, v: (far ? 1.1 : 2 + cr() * 1.2) * (cl.speed ?? 1) });
    }
    clouds.sort((a, b) => a.v - b.v);
  }
  // ----- the far shore (and December's snow lying on it)
  look.far(A);
  if (A.snowy) snowOn(fld, BX - 30, FW, FS);
  // ----- the water, with the far shore lying on it
  paintWater(A);
  // ----- the ground: the bed, and the bank the buddies stand on
  paintGround(A);
  for (const d of A.drifters || []) clouds.push(d);
  return { field: fld.canvas(), sky: sky.canvas(), clouds, span, live: A.live };
}

/** Snow on top of whatever stands in the picture between x0 and x1, above row y1. */
function snowOn(p, x0, x1, y1) {
  for (let x = Math.max(0, x0); x < Math.min(p.w, x1); x += 1) for (let y = 1; y < y1; y += 1) {
    if (!p.on(x, y) || p.on(x, y - 1)) continue;
    p.set(x, y, SNOW[0]);
    if (p.on(x, y + 1) && h2(x, y, 5) < 0.6) p.set(x, y + 1, SNOW[1]);
  }
}

/** The water from the surface down: bands of color, light slanting in, and far water behind. */
function paintWater(A) {
  const { fld, FW, FH, FS, BX, sp, look } = A;
  const wc = sp.water;
  const band = steps([lit(wc[0], 0.1), wc[0], wc[1], wc[2], lit(wc[2], -0.14)], 4);
  const depth = FH - FS; const beams = look.beams ?? 1;
  // the far water: low rises on the bottom, a long way off, a shade darker than the water before them
  const far1 = (x) => FS + depth * (0.66 - 0.16 * vnoise(x, 0, 90, 41)) - 3 * Math.abs(Math.sin(x * 0.09 + 4 * vnoise(x, 5, 30, 42)));
  const far2 = (x) => FS + depth * (0.84 - 0.14 * vnoise(x, 0, 60, 43));
  for (let x = 0; x < FW; x += 1) {
    const f1 = far1(x); const f2 = far2(x);
    for (let y = FS; y < FH; y += 1) {
      const k = (y - FS) / depth;
      let v = k * (band.length - 1);
      // light slanting down from the surface, in beams of uneven width
      if (k < 0.8 && beams) v -= smooth(0.52, 0.74, vnoise(x + (y - FS) * 0.5, 0, 24, 7) * 0.7 + vnoise(x + (y - FS) * 0.5, 0, 9, 8) * 0.3) * 2.6 * beams * (1 - k / 0.8);
      if (y > f1) v += 0.9;
      if (y > f2) v += 0.9;
      // the top of the water is lighter: the sky lies on it
      const j = y - FS;
      if (j < 9) v -= (1 - j / 9) * 3;
      fld.set(x, y, dith(band, clamp(v, 0, band.length - 1), x, y));
    }
  }
  // the far shore lies on the water upside down, broken by ripples
  const R = 14; const shine = lit(wc[0], 0.25);
  for (let x = BX; x < FW; x += 1) {
    for (let j = 1; j <= R; j += 1) {
      const sx = x + Math.round(Math.sin(j * 1.1 + x * 0.05) * (j / 6)); const sy = FS - 1 - j * 2;
      if (sy < 0 || !fld.on(sx, sy)) continue;
      if (j % 4 === 3 && h2(x >> 2, j, 5) < 0.6) continue; // a ripple's light line cuts across
      if (bayer(x, j) < (j - 4) / (R - 4)) continue;
      const c = fld.get(sx, sy); const under = fld.get(x, FS + j);
      fld.set(x, FS + j, mixc(mixc(c, under, 0.45), wc[1], 0.25));
    }
    fld.set(x, FS, shine);
  }
}

/** Plain earth in layers: dark soil under the turf, a pale seam, darker and stonier further down. */
const soil = (A, L) => {
  const s = [lit(L[2], -0.32), L[2], lit(L[2], 0.12), lit(L[2], -0.14), lit(L[2], -0.3)];
  return (x, y, d0) => {
    const d = d0 + 10 * (vnoise(x, 0, 60, 51) - 0.5) + 3 * (vnoise(x, y, 9, 52) - 0.5);
    const th = bayer(x, y) * 4;
    let c = d < 7 + th ? s[0] : d < 38 + th ? s[1] : d < 43 + th ? s[2] : d < 96 + th * 2 ? s[3] : s[4];
    const hsh = h2(x, y, 53);
    if (hsh < 0.035) c = lit(c, -0.2); else if (hsh > 0.975) c = lit(c, 0.16);
    return c;
  };
};

/** The ground in cross-section: the lake bed, the earth under it, and the bank. */
function paintGround(A) {
  const { fld, g, Z, FW, FH, FS, BX, sp, look, bedF, top } = A;
  const y0 = FS + 2 * Z; // where the bed begins, at the foot of the bank's edge
  const K = g.slopeK; const norm = Math.hypot(1, K); const footX = BX + g.slopeRun * Z;
  const [b1, b2] = sp.bed.map(C); const b3 = lit(b2, -0.18); const lip = lit(b1, 0.22);
  const L = sp.land.map(C);
  const earth = (look.earth || soil)(A, L);
  const wetTo = mixc(b3, lit(L[2], -0.3), 0.5);
  const bricks = sp.bedKind === 'bricks';
  // D: how far into the ground a pixel is from the water. The bed's own stuff lies on top, then
  // earth, wet and dark near the water
  const ground = (D, x, y) => {
    const th = bayer(x, y);
    if (D < 18 + th * 6) {
      let c = D < 4 + th * 3 ? b1 : D < 11 + th * 5 ? b2 : b3;
      if (bricks) {
        const k = Math.round(D); const row = Math.floor(k / (3 * Z)); const off = row % 2 ? 3 * Z : 0;
        if (k % (3 * Z) === 0 || (x + off) % (6 * Z) === 0) c = lit(b2, -0.25); else if (k % (3 * Z) === 1) c = lit(c, 0.1);
      } else { const hsh = h2(x, y, 54); if (hsh < 0.05) c = lit(c, -0.18); else if (hsh > 0.965) c = lit(c, 0.18); }
      return c;
    }
    const e = earth(x, y, y - top);
    const wet = 0.62 * clamp(1 - (D - 18) / 56, 0, 1);
    return wet > 0.02 ? mixc(e, wetTo, wet) : e;
  };
  /** How far into the ground (x, y) is; under 0: not ground. */
  A.into = (x, y) => {
    if (x < BX) return y < top ? -1 : y <= y0 ? BX - x : ((y - y0) - (x - BX) * K) / norm;
    const k = y - bedF(x); return k < 0 ? -1 : k * (1 / norm + (1 - 1 / norm) * clamp((x - footX + 12) / 24, 0, 1));
  };
  for (let x = 0; x < FW; x += 1) {
    if (x < BX) {
      for (let y = top; y < FH; y += 1) fld.set(x, y, y <= y0 ? earth(x, y, y - top) : ground(((y - y0) - (x - BX) * K) / norm, x, y));
      continue;
    }
    const bt = bedF(x); const kk = 1 / norm + (1 - 1 / norm) * clamp((x - footX + 12) / 24, 0, 1);
    for (let y = bt; y < FH; y += 1) fld.set(x, y, y === bt ? lip : ground((y - bt) * kk, x, y));
  }
  // stones in the earth, more of them deeper down
  const r = rng(91); const st = look.stone ? pal(...look.stone) : [lit(mixc(L[2], '#adb5bd', 0.45), 0.28), mixc(L[2], '#adb5bd', 0.45), lit(mixc(L[2], '#adb5bd', 0.4), -0.3)];
  const area = BX * (FH - top) + (FW - BX) * 30;
  for (let i = 0; i < (look.stones ?? 1) * area / 700; i += 1) {
    const x = Math.floor(r() * Math.min(FW, footX + 40)); const y = top + 12 + Math.floor(r() * (FH - top - 12));
    const rx = 2 + r() * 3.5; const ry = 1.4 + r() * 2;
    const deep = (y - top) / (FH - top);
    if (r() > 0.25 + deep * 0.9 || A.into(x, y - 4) < 24 || A.into(x + 6, y) < 24 || A.into(x - 6, y) < 24) continue;
    for (let dx = -Math.ceil(rx); dx <= Math.ceil(rx); dx += 1) fld.tint(x + dx, y + Math.ceil(ry) + 1, [27, 20, 48], 0.22);
    stoneAt(fld, x, y, rx, ry, st, i);
  }
  look.secret?.(A, ...secretSpot(A));
  look.frame?.(A);
  turf(A, L);
  look.props?.(A);
  bedThings(A);
}

/**
 * Where the bank's secret lies. From the shore: in the middle of the bank. With the boat the view
 * stops short of the picture's left edge and the row buttons lie over its bottom left corner: the
 * secret goes where the most earth shows beside them when the boat is in (if any does).
 */
function secretSpot(A) {
  const { g, Z, BX, FH, top, left } = A;
  const home = [Math.round(BX * 0.42), Math.round(top + (FH - top) * 0.52)];
  if (!left) return home;
  const k = g.zoom * Z; const hudX = left + 58 * k; const hudY = (g.vH - 44) * k; const foot = BX + g.slopeRun * Z + 30;
  let best = home; let room = 13;
  for (let y = top + 22; y < FH - 12; y += 2) for (let x = left + 14; x < foot; x += 2) {
    const d = A.into(x, y); if (d < 0) break;
    const c = Math.min(d - 8, x - left, FH - y, y - top - 10, Math.max(hudY - y, x - hudX));
    if (c > room) { room = c; best = [x, y]; }
  }
  return best;
}

/** The top of the bank: grass with tufts and flowers, sand, bare rock or icing; snow in December. */
function turf(A, L) {
  const { fld, BX, top, look, snowy } = A; const kind = look.turf || 'grass'; const r = rng(63);
  if (snowy) {
    // a blanket of snow with soft drifts on it
    for (let x = 0; x < BX + 2; x += 1) {
      const up = Math.round(2 + 2.2 * vnoise(x, 0, 18, 71) + 1.2 * vnoise(x, 0, 5, 72)); const deep = 7 + Math.round(2 * vnoise(x, 3, 9, 73));
      for (let k = -up; k < deep; k += 1) { if (x >= BX && k > 3 - (x - BX) * 2) continue; fld.set(x, top + k, k < -up + 2 ? SNOW[0] : k < 2 ? (bayer(x, k) < 0.3 ? SNOW[0] : SNOW[1]) : k < deep - 2 ? SNOW[1] : k < deep - 1 ? SNOW[2] : SNOW[3]); }
    }
    return;
  }
  if (kind === 'grass') {
    const G = [lit(L[0], 0.24), L[0], L[1], lit(L[1], -0.22)];
    for (let x = 0; x < BX; x += 1) {
      const deep = 5 + Math.round(2 * vnoise(x, 0, 7, 61)) + (h2(x, 1, 62) < 0.3 ? 2 : 0);
      for (let k = 0; k < deep; k += 1) fld.set(x, top + k, k === 0 ? G[0] : k < 3 ? G[1] : k < deep - 1 ? G[2] : G[3]);
      // fine roots hang down from the turf here and there
      if (h2(x, 2, 64) < 0.13) { let rx = x; const len = 4 + Math.floor(h2(x, 3, 64) * 12); const rc = lit(L[2], 0.18); for (let k = 0; k < len; k += 1) { if (h2(x, k, 65) < 0.3) rx += h2(x, k, 66) < 0.5 ? -1 : 1; fld.set(rx, top + deep + k, rc); } }
    }
    // tufts of blades, taller in the middle of each, and single blades between
    for (let x = 1; x < BX - 1;) {
      const n = 2 + Math.floor(r() * 4); const tall = 2 + Math.floor(r() * 4);
      for (let i = 0; i < n; i += 1) { const hgt = Math.max(1, Math.round(tall * (1 - Math.abs(i - (n - 1) / 2) / n))); for (let k = 1; k <= hgt; k += 1) fld.set(x + i, top - k, k === hgt ? G[0] : i % 2 ? G[1] : G[2]); }
      x += n + 1 + Math.floor(r() * 5);
    }
    // the turf hangs over the bank's edge
    for (let k = 0; k < 5; k += 1) { fld.set(BX, top + k, k < 2 ? G[1] : G[2]); if (k > 0 && k < 4) fld.set(BX + 1, top + k, G[2]); } fld.set(BX + 2, top + 2, G[3]);
    // flowers
    const fl = look.flowers ? pal(...look.flowers) : null;
    if (fl) for (let x = 5 + Math.floor(r() * 8); x < BX - 4; x += 9 + Math.floor(r() * 14)) {
      const c = fl[Math.floor(r() * fl.length)]; const hgt = 3 + Math.floor(r() * 3);
      for (let k = 1; k < hgt; k += 1) fld.set(x, top - k, G[2]);
      fld.set(x, top - hgt, c); fld.set(x - 1, top - hgt, c); fld.set(x + 1, top - hgt, c); fld.set(x, top - hgt - 1, c); fld.set(x, top - hgt + 1, c); fld.set(x, top - hgt, mixc(c, '#ffd43b', 0.75));
    }
    return;
  }
  const T = [lit(L[0], 0.26), L[0], mixc(L[0], L[1], 0.5), L[1]];
  if (kind === 'icing') {
    // icing that runs down over the edge of the cake in drips
    for (let x = 0; x < BX + 3; x += 1) {
      const drip = 4 + Math.round(5 * Math.max(0, Math.sin(x * 0.42 + 2 * vnoise(x, 0, 9, 74))) ** 2 + 2 * vnoise(x, 2, 4, 75));
      for (let k = -1; k < drip; k += 1) { if (x >= BX && k > 5 - (x - BX) * 2) continue; fld.set(x, top + k, k === -1 ? T[0] : k === drip - 1 ? T[3] : k < 2 ? T[1] : T[2]); }
      if (h2(x, 4, 76) < 0.3) fld.set(x, top, [255, 255, 255]);
    }
    return;
  }
  // sand or bare rock: a light top, darker below, with pebbles or cracks
  for (let x = 0; x < BX; x += 1) {
    const deep = 4 + Math.round(3 * vnoise(x, 0, 11, 61));
    for (let k = 0; k < deep; k += 1) fld.set(x, top + k, k === 0 ? T[0] : k < 2 ? T[1] : bayer(x, k) < 0.5 ? T[2] : T[3]);
    if (kind === 'rock' && h2(x, 6, 77) < 0.08) for (let k = 0; k < 3 + Math.floor(h2(x, 7, 77) * 5); k += 1) fld.set(x + (k > 2 ? 1 : 0), top + k, lit(L[1], -0.3));
    if (kind === 'sand' && h2(x, 6, 77) < 0.06) { fld.set(x, top - 1, T[1]); fld.set(x + 1, top - 1, T[0]); }
  }
}

/** Stones lying on the lake bed and down the slope, half sunk in it. */
function bedThings(A) {
  const { fld, FW, BX, sp, look, bedF, g, Z } = A; const r = rng(55);
  const [b1, b2] = sp.bed.map(C);
  const tones = look.bedStone ? pal(...look.bedStone) : [lit(mixc(b1, '#c8ccd4', 0.4), 0.2), mixc(b1, '#9aa0aa', 0.35), lit(b2, -0.25)];
  if (sp.bedKind !== 'bricks') for (let x = BX + 14; x < Math.min(FW, g.deepX * Z - 20); x += 12 + Math.floor(r() * 46)) {
    const rx = 2.5 + r() * 4; const ry = 1.6 + r() * 2.4; const y = bedF(x) - Math.round(ry * 0.3);
    stoneAt(fld, x, y, rx, ry, tones, x);
    if (look.moss && r() < 0.7) for (let dx = -Math.floor(rx * 0.7); dx <= rx * 0.5; dx += 1) fld.set(x + dx, y - Math.round(ry * Math.sqrt(Math.max(0, 1 - (dx / rx) ** 2))), C(look.moss));
    if (r() < 0.5) stoneAt(fld, x + Math.round(rx) + 2, bedF(x + Math.round(rx) + 2), 1.8, 1.3, tones, x + 1);
  }
  look.bed?.(A);
}

// ---------- what moves ----------

/**
 * What moves in a lake's sky, drawn over the sky layer and under the far shore. ox: where the
 * layer's left edge is on the canvas; W: the canvas's width; FS: the water's row.
 */
export function skyLife(ctx, live, t, ox, W, FS) {
  const P = (col, x, y, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(x + ox, y, w, h); };
  // the brightest stars flare, each in its own time
  if (live.stars) live.stars.forEach(([x, y], i) => {
    if (x + ox < -2 || x + ox > W + 2) return;
    const ph = Math.sin(t * (1.1 + (i % 5) * 0.23) + i * 2.4);
    if (ph > 0.72) { P('#ffffff', x - 2, y, 5, 1); P('#ffffff', x, y - 2, 1, 5); }
    else if (ph < -0.8) P('rgba(10,10,40,0.7)', x - 1, y - 1, 3, 3);
  });
  if (live.beacon && t % 1.8 < 0.9) { const [x, y] = live.beacon; P('rgba(255,90,90,0.45)', x - 2, y - 2, 5, 5); P('#ffd0d0', x, y); }
  // the northern lights: curtains of green that sway, violet along their tops (each colour set once and
  // its strength as the alpha, rounded as the colour strings were: no string made for each column)
  if (live.aurora) {
    const a2 = (v) => Math.round(v * 100) / 100; const x0 = -ox - ((-ox) % 2);
    const waveAt = (x) => Math.sin(x * 0.021 + t * 0.35) + 0.6 * Math.sin(x * 0.047 - t * 0.22);
    const foldAt = (x, wave) => 0.5 + 0.5 * Math.sin(x * 0.13 + t * 0.9 + wave * 2);
    ctx.save();
    ctx.fillStyle = 'rgb(177,151,252)';
    for (let x = x0; x < -ox + W; x += 2) { const wave = waveAt(x); ctx.globalAlpha = a2(0.28 * foldAt(x, wave)); ctx.fillRect(x + ox, Math.round(FS * (0.2 + 0.07 * wave)) - 3, 2, 4); }
    ctx.fillStyle = 'rgb(105,240,174)';
    for (let x = x0; x < -ox + W; x += 2) {
      const wave = waveAt(x); const fold = foldAt(x, wave); const top = Math.round(FS * (0.2 + 0.07 * wave)); const len = Math.round(FS * (0.16 + 0.1 * fold));
      ctx.globalAlpha = a2(0.2 + 0.4 * fold); ctx.fillRect(x + ox, top, 2, Math.round(len * 0.4));
      ctx.globalAlpha = a2(0.1 + 0.2 * fold); ctx.fillRect(x + ox, top + Math.round(len * 0.4), 2, Math.round(len * 0.35));
      ctx.globalAlpha = a2(0.04 + 0.1 * fold); ctx.fillRect(x + ox, top + Math.round(len * 0.75), 2, Math.round(len * 0.25));
    }
    ctx.restore();
  }
  // sparks climbing off the lava
  if (live.embers) for (let i = 0; i < 22; i += 1) {
    const ph = (t * (0.11 + (i % 4) * 0.02) + i * 0.137) % 1; const x = -ox + ((i * 131.7) % (W + 40)) - 20 + Math.sin(t * 0.9 + i) * 6 + ph * 14;
    const y = FS - 4 - ph * FS * 0.8; if (ph > 0.9) continue;
    P(ph < 0.35 ? '#ffe066' : ph < 0.65 ? '#ff922b' : 'rgba(224,49,49,0.7)', Math.round(x), Math.round(y), i % 3 ? 1 : 2, i % 3 ? 1 : 2);
  }
}

/** What moves on the lake's own layer (the near bank and the far shore). ox: the layer's left edge on the canvas. */
export function fieldLife(ctx, live, t, ox, W) {
  const P = (col, x, y, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(x + ox, y, w, h); };
  const seen = (x) => x + ox > -30 && x + ox < W + 30;
  if (live.torch && seen(live.torch[0])) { // a flame that leaps and leans
    const [x, y] = live.torch; const f = Math.floor(t * 9) % 4; const lean = [0, 1, 0, -1][f]; const tall = [6, 7, 5, 7][f];
    P('rgba(255,180,60,0.22)', x - 5, y - tall - 3, 12, tall + 6);
    for (let k = 0; k < tall; k += 1) { const w = k < 2 ? 4 : k < tall - 2 ? 3 : k < tall - 1 ? 2 : 1; P(k < 3 ? '#ffe066' : k < tall - 2 ? '#ff922b' : '#e8590c', x - Math.floor(w / 2) + 1 + (k > 3 ? lean : 0), y - k, w, 1); }
    P('#fff9db', x, y - 1, 2, 2);
  }
  if (live.blink && seen(live.blink[0]) && t % 1.2 < 0.6) { const [x, y] = live.blink; P('rgba(105,219,124,0.4)', x - 1, y - 1, 4, 4); P('#d3f9d8', x, y, 2, 2); }
  if (live.glints) live.glints.forEach(([x, y], i) => { // light running off a crystal's tip
    if (!seen(x)) return;
    const ph = (t * 0.7 + i * 0.37) % 2; if (ph > 1) return; const n = Math.round(Math.sin(Math.PI * ph) * 4);
    P('#ffffff', x - n, y, 2 * n + 1, 1); P('#ffffff', x, y - n, 1, 2 * n + 1);
  });
  if (live.falls) for (const [x, y, w, h] of live.falls) { // water falling: streaks sliding down, spray at the foot
    if (!seen(x)) continue;
    for (let i = 0; i < 9; i += 1) { const col = i % w; const ph = (t * (1.3 + (i % 3) * 0.3) + i * 0.31) % 1; P(i % 2 ? '#bfe8f0' : '#8fd0e0', x + col, Math.round(y + ph * (h - 5)), 1, 4); }
    for (let i = 0; i < 6; i += 1) { const ph = (t * 1.6 + i / 6) % 1; P('#ffffff', Math.round(x + w / 2 + (i - 2.5) * 3 * (0.4 + ph)), Math.round(y + h - 2 - Math.sin(Math.PI * ph) * 5), 1, 1); }
  }
}
