// The last finished hills for the ski race seen from behind (js/skihills.js puts them beside the
// others): what stands in their woods, what is in the way, their ways in, their chutes' sides, their
// ground and their twists' tones. Painters as in skiart.js: (w, h, seed, o) => a Pic at any size,
// painted at that size (never scaled), lit from the upper left.
//
//   Crater Rim          moon dust under a black sky (no air: the far dust keeps its grey to the
//                       horizon). Crystals, explorers' flags, satellite dishes, landers on their legs.
//                       In the way: small craters (flat, a lit rim), moon rocks (round), antennas (tall)
//   Rainbow Slide       pink and violet candy ground, sprinkles. Clouds, lollipops, big mushrooms,
//                       candy canes. In the way: gumdrops (round), cloud puffs (low and wide), little
//                       candy canes (tall)
//   Golden Comet Trail  gold star dust under a violet sky. Stars on stalks, small planets, comets. In
//                       the way: asteroids (round), starbursts (tall), golden rings (low and wide)
// Each thing in the way has a lit upper edge as well as its ink ring (the far ground fades dark here).
import { Pic, pal, mixc, lit, C, dith } from './lakekit.js';
import { h2, rng, vnoise } from './pixelkit.js';
import { ell, litTop, domePic, ballPic, steamPic } from './skihills2.js';

const CLAMP = (v, a, b) => Math.max(a, Math.min(b, v));
const WHITE = [255, 255, 255];
const INKY = C('#1b1430');

/** A five-pointed star (cx, cy, outer radius ro, inner ri, turned a), lit from the upper left. t: [glint, lit, mid, shade]. */
function starAt(p, cx, cy, ro, ri, t, a = -Math.PI / 2) {
  const pts = Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? ri : ro; const b = a + (i * Math.PI) / 5; return [cx + Math.cos(b) * r, cy + Math.sin(b) * r]; });
  for (let y = Math.floor(cy - ro); y <= Math.ceil(cy + ro); y += 1) for (let x = Math.floor(cx - ro); x <= Math.ceil(cx + ro); x += 1) {
    const px = x + 0.5; const py = y + 0.5; let inside = false;
    for (let i = 0, j = 9; i < 10; j = i, i += 1) { const [xi, yi] = pts[i]; const [xj, yj] = pts[j]; if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside; }
    if (!inside) continue;
    const L = -((px - cx) * 0.6 + (py - cy) * 0.8) / ro;
    p.set(x, y, L > 0.45 ? t[0] : L > 0.05 ? t[1] : L > -0.35 ? t[2] : t[3]);
  }
}

/**
 * A puffy cloud: round tops on a flat bottom, lit from the upper left (lakekit.js cloudPic's look, each
 * lobe summed only across its own chord in each row, with a square root, not Math.hypot: the big clouds
 * are painted in a fifth of the time, the same pixels).
 * tones: [top, body, shade, under].
 */
function cloudPic(w, h, seed, tones, flat = 0.5) {
  const p = new Pic(w, h); const r = rng(seed); const n = Math.max(3, Math.round(w / 8));
  const best = new Float32Array(w * h).fill(-9); const lt = new Float32Array(w * h);
  for (let i = 0; i < n; i += 1) {
    const env = Math.sin(Math.PI * ((i + 0.5) / n)) ** 0.8;
    const rad0 = Math.max(2, h * (0.22 + 0.42 * env) * (0.75 + r() * 0.4));
    const cx = w * 0.08 + (w * 0.84 * (i + 0.5)) / n + (r() - 0.5) * 3;
    const rad = Math.max(1.5, Math.min(rad0, cx + 0.5, w - cx + 0.5)); // (the end lobes inside the picture: round ends, never a cut side)
    const cy = h - 1 - rad * (flat + 0.25 * r());
    const y0 = Math.max(0, Math.floor(cy - rad / 1.15)); const y1 = Math.min(h - 1, Math.ceil(cy + rad / 1.15)); const x0 = Math.max(0, Math.floor(cx - rad)); const x1 = Math.min(w - 1, Math.ceil(cx + rad));
    const r2 = rad * rad;
    for (let y = y0; y <= y1; y += 1) {
      const dy = (y + 0.5 - cy) * 1.15; const dy2 = dy * dy; if (dy2 > r2) continue;
      const half = Math.sqrt(r2 - dy2); const xa = Math.max(x0, Math.floor(cx - half)); const xb = Math.min(x1, Math.ceil(cx + half)); // (only across the lobe's chord in this row)
      for (let x = xa, o = y * w + xa; x <= xb; x += 1, o += 1) {
        const dx = x + 0.5 - cx; const d2 = dx * dx + dy2; if (d2 > r2) continue;
        const e = rad - Math.sqrt(d2); if (e < best[o]) continue;
        best[o] = e; lt[o] = -(dx * 0.45 + dy * 0.9) / rad;
      }
    }
  }
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const o = y * w + x; if (best[o] < 0) continue;
    const low = (h - 1 - y) / h; // near the flat bottom it is in shade
    let v = 1.25 - lt[o] * 1.5 + (0.3 - Math.min(0.3, low)) * 4 + (vnoise(x, y, 4, seed) - 0.5) * 0.6;
    if (y >= h - 2) v = Math.max(v, 2.4);
    p.set(x, y, dith(tones, CLAMP(v, 0, tones.length - 1), x, y));
  }
  return p;
}

// ---------- Crater Rim ----------
const MOON = pal('#e2e4f0', '#b4b8d2', '#8a8eae', '#5e6286'); // lit, mid, shade, deep
const CRYST = pal('#ffffff', '#a5f3fc', '#3bc9db', '#1098ad', '#0b5f70'); // glint, light, mid, dark, deep
const METAL = pal('#f8f9fa', '#ced4da', '#8e96a0', '#4f5660');
const FOIL = pal('#fff3bf', '#ffd43b', '#e8a317', '#9a6408');
const MOONRIM = C('#ffffff');

/** A cluster of crystals: pointed columns from the foot, leaning out, the tallest in the middle; a light facet, a glint. */
function crystalPic(w, h, seed) {
  const p = new Pic(w, h); const r = rng(seed); const n = w < 10 ? 2 : 3 + (seed % 2);
  const order = [...Array(n).keys()].sort((a, b) => Math.abs(b - (n - 1) / 2) - Math.abs(a - (n - 1) / 2)); // (the outer ones behind)
  for (const i of order) {
    const u = n > 1 ? i / (n - 1) - 0.5 : 0; const ch = h * (1 - Math.abs(u) * 0.9) * (0.85 + r() * 0.15); const cw = Math.max(2, w * (0.34 - Math.abs(u) * 0.12));
    const lean = u * 0.5; const bx = w / 2 + u * w * 0.5;
    for (let y = 0; y < ch; y += 1) {
      const tip = Math.min(1, (y + 1) / Math.max(2, ch * 0.28)); const half = Math.max(0.5, (cw / 2) * tip); const cx = bx + lean * (ch - y) * 0.6;
      for (let x = Math.round(cx - half); x <= Math.round(cx + half - 0.5); x += 1) {
        const s = (x + 0.5 - cx) / half; const k = s < -0.5 ? 1 : s < -0.05 ? 2 : s < 0.12 && ch > 10 ? 0 : 3;
        p.set(CLAMP(x, 0, w - 1), h - ch + y, CRYST[Math.abs(u) > 0.3 ? Math.min(4, k + 1) : k]);
      }
    }
    p.set(Math.round(bx + lean * ch * 0.6), Math.round(h - ch), WHITE);
  }
  return p;
}
/** An explorer's flag on the moon: a pole, a bar along its top, the flag hanging stiff from it (no air, no wind). o.v: its colors. */
function moonFlagPic(w, h, seed, o) {
  const p = new Pic(w, h); const cols = [['#ff922b', '#ffffff'], ['#3bc9db', '#ffd43b'], ['#9775fa', '#ffffff']][o.v % 3];
  const pole = Math.max(1, Math.round(w / 10)); for (let y = 0; y < h; y += 1) for (let i = 0; i < pole; i += 1) p.set(i, y, i === 0 ? METAL[0] : METAL[2]);
  const fw = w - pole; const fh = Math.max(2, Math.round(h * 0.4)); const bar = Math.max(1, Math.round(h / 40));
  for (let x = pole; x < w; x += 1) for (let k = 0; k < bar; k += 1) p.set(x, k, METAL[1]);
  const a = C(cols[0]); const b = C(cols[1]);
  for (let y = bar; y < bar + fh; y += 1) for (let x = pole; x < w; x += 1) {
    const u = (x - pole) / fw; const v = (y - bar) / fh; let c = a;
    if (o.v % 3 === 0 && Math.abs(u - 0.35) < 0.14 + 0.0 * v && Math.abs(v - 0.5) < 0.2) c = b; // a white square
    if (o.v % 3 === 1 && (u - 0.4) ** 2 + (v - 0.5) ** 2 < 0.05 && (u - 0.48) ** 2 + (v - 0.45) ** 2 > 0.035) c = b; // a crescent
    if (o.v % 3 === 2 && Math.floor(v * 4) % 2) c = b; // stripes
    if (fw > 8 && Math.floor(u * 6) % 2 === 1 && y === bar + fh - 1) c = lit(c, -0.2); // its ripples
    p.set(x, y, c);
  }
  return p;
}
/** A satellite dish: a round bowl tilted up to the sky on a pedestal, a feed on three struts at its middle. */
function dishPic(w, h, seed) {
  const p = new Pic(w, h); const rx = w * 0.48; const ry = h * 0.3; const cx = w / 2; const cy = ry + 1;
  const ped = Math.max(2, Math.round(w * 0.12));
  for (let y = Math.round(cy); y < h; y += 1) { const t = (y - cy) / (h - cy); const half = ped / 2 + (y > h * 0.86 ? (y - h * 0.86) * 1.2 : 0); for (let x = Math.round(cx - half); x < Math.round(cx + half); x += 1) p.set(x, y, x < cx ? METAL[1] : METAL[2]); if (t > 0.98) break; }
  // the bowl: its back (lower) rim, then its inside lit across, a darker ring near its edge
  ell(p, cx, cy, rx, ry, (dx, dy) => { const e = Math.hypot(dx, dy); if (e > 0.86) return dy > 0 ? METAL[3] : METAL[2]; const L = -(dx * 0.4) + dy * 0.6; return L > 0.25 ? METAL[0] : L > -0.25 ? METAL[1] : METAL[2]; });
  const fy = Math.round(cy - ry * 0.9); // the feed, out in front of the bowl's middle
  if (w > 10) { p.line(cx - rx * 0.6, cy + ry * 0.2, cx, fy, METAL[3]); p.line(cx + rx * 0.6, cy + ry * 0.2, cx, fy, METAL[3]); }
  p.line(cx, cy, cx, fy, METAL[3]); p.set(cx, fy, C('#ff6b6b')); if (w > 16) p.set(cx + 1, fy, C('#ff6b6b'));
  return p;
}
/** A lander standing on its four legs: a gold-foil body, the grey cabin on top with its dark window, the legs splayed out to round foot pads. */
function landerPic(w, h, seed) {
  const p = new Pic(w, h); const cx = w / 2; const bodyT = Math.round(h * 0.34); const bodyB = Math.round(h * 0.62); const bw = w * 0.28;
  const leg = Math.max(1, Math.round(w / 34));
  for (const s of [-1, -0.38, 0.38, 1]) { // the legs (the back two shorter, a little in)
    const back = Math.abs(s) < 0.5; const x0 = cx + s * bw * (back ? 0.9 : 0.8); const x1 = cx + s * w * (back ? 0.3 : 0.46); const y1 = h - 2 - (back ? Math.round(h * 0.05) : 0);
    p.line(x0, bodyB - 1, x1, y1, back ? METAL[3] : METAL[2], leg);
    p.line(x0, bodyT + (bodyB - bodyT) * 0.5, (x0 + x1) / 2, (bodyB + y1) / 2, METAL[3], 1); // a strut
    for (let i = -Math.max(1, Math.round(w / 22)); i <= Math.max(1, Math.round(w / 22)); i += 1) { p.set(x1 + i, y1 + 1, METAL[back ? 2 : 1]); if (w > 30) p.set(x1 + i, y1, METAL[back ? 2 : 1]); }
  }
  for (let y = bodyT; y < bodyB; y += 1) for (let x = Math.round(cx - bw); x < Math.round(cx + bw); x += 1) { const s = (x + 0.5 - cx) / bw; let c = s < -0.4 ? FOIL[0] : s < 0.3 ? FOIL[1] : FOIL[2]; if (w > 20 && h2(x >> 1, y >> 1, seed) < 0.2) c = FOIL[Math.min(3, (s < -0.4 ? 0 : s < 0.3 ? 1 : 2) + 1)]; p.set(x, y, c); }
  const ct = Math.round(h * 0.12); const cw = w * 0.22; // the cabin
  for (let y = ct; y < bodyT; y += 1) { const half = cw * (0.8 + 0.2 * (y - ct) / Math.max(1, bodyT - ct)); for (let x = Math.round(cx - half); x < Math.round(cx + half); x += 1) p.set(x, y, x < cx - half * 0.3 ? METAL[0] : x < cx + half * 0.4 ? METAL[1] : METAL[2]); }
  ell(p, cx - cw * 0.2, (ct + bodyT) / 2, Math.max(0.8, cw * 0.28), Math.max(0.8, (bodyT - ct) * 0.26), () => C('#1b2440')); // its window
  for (let y = 0; y < ct; y += 1) p.set(cx + cw * 0.5, y, METAL[2]); // an antenna
  return p;
}
/** A small crater lying flat in the dust: a raised rim lit along its far side, its near inner wall lit, its far one in shade. */
function craterPic(w, h, seed) {
  const p = new Pic(w, h);
  ell(p, w / 2, h / 2, w / 2, h / 2, (dx, dy) => {
    const e = Math.hypot(dx, dy); const n = (h2(Math.round(dx * 7), Math.round(dy * 4), seed) - 0.5) * 0.12;
    if (e > 0.8 + n) return dy < -0.1 && dx < 0.4 ? MOONRIM : dy < 0.3 ? MOON[0] : MOON[1]; // the rim: lit along its far side
    if (e > 0.55) return dy < 0 ? MOON[3] : MOON[1]; // the inner walls: the far one in shade, the near one lit
    return dy < -0.15 ? MOON[3] : MOON[2]; // its floor, the far wall's shadow lying on it
  });
  return p;
}
function moonRockPic(w, h, seed) {
  const p = ballPic(w, h, seed, MOON);
  for (let k = 0; k < Math.round(w / 5); k += 1) { const x = Math.round(w * (0.3 + 0.5 * h2(k, 1, seed))); const y = Math.round(h * (0.35 + 0.45 * h2(k, 2, seed))); if (p.on(x, y) && p.on(x + 1, y)) { p.set(x, y, MOON[3]); if (w > 14) p.set(x + 1, y, MOON[2]); } } // little pits
  return litTop(p, MOONRIM);
}
/** An antenna mast (tall): a box at its foot, a thin lattice mast, two little cross-rods and a red light at its top. */
function antennaPic(w, h, seed) {
  const p = new Pic(w, h); const cx = Math.round(w / 2); const bh = Math.max(2, Math.round(h * 0.16)); const bw = Math.max(2, Math.round(w * 0.7));
  for (let y = h - bh; y < h; y += 1) for (let x = cx - Math.round(bw / 2); x < cx - Math.round(bw / 2) + bw; x += 1) p.set(x, y, y === h - bh ? METAL[0] : x < cx ? METAL[1] : METAL[2]);
  const mw = Math.max(1, Math.round(w * 0.16));
  for (let y = 2; y < h - bh; y += 1) for (let i = 0; i < mw; i += 1) p.set(cx - Math.floor(mw / 2) + i, y, i === 0 ? METAL[0] : (y + i) % 3 === 0 && mw > 1 ? METAL[3] : METAL[2]);
  for (const f of [0.22, 0.42]) { const y = Math.round(h * f); const half = Math.max(1, Math.round(w * (f < 0.3 ? 0.42 : 0.3))); for (let x = cx - half; x <= cx + half; x += 1) p.set(x, y, METAL[1]); }
  p.set(cx, 0, C('#ff6b6b')); p.set(cx, 1, C('#e03131')); if (w > 8) p.set(cx - 1, 0, C('#ffc9c9'));
  return litTop(p, MOONRIM);
}
/** A chute's bank of grey moon rock, a few px of it end on: lumps along its top, lit; mottled, pitted, darker toward its foot. */
function regoWallPic(w, h, seed, o) {
  const p = new Pic(w, h); const top = o.tall ? 0 : Math.round(h * 0.2);
  for (let x = 0; x < w; x += 1) {
    const yt = top + Math.round(h2(x >> 1, 0, seed) * h * 0.08); const s = x / Math.max(1, w - 1); const inner = o.side < 0 ? s : 1 - s;
    const face = o.side > 0 ? inner > 0.6 : inner <= 0.6; // (the face toward the light)
    for (let y = yt; y < h; y += 1) {
      const v = (face ? 0.9 : 1.9) + ((y - yt) / h) * 0.8 + (vnoise(x, y, 3, seed) - 0.5) * 1.2;
      p.set(x, y, y === yt ? MOONRIM : y < yt + 2 ? MOON[0] : dith(MOON, CLAMP(v, 0.6, 3), x, y));
    }
  }
  for (let k = 0; k < Math.round((w * h) / 90); k += 1) { const x = Math.round(w * h2(k, 5, seed)); const y = Math.round(top + 3 + (h - top - 4) * h2(k, 6, seed)); if (p.on(x, y) && p.on(x + 1, y)) { p.set(x, y, MOON[3]); p.set(x + 1, y, MOON[2]); p.set(x, y + 1, MOON[0]); } } // little pits, lit on their lower lip
  return p;
}
/** A lava tube's mouth on the moon: a grey mound, a round dark mouth, cold blue deep inside. */
function moonTubePic(w, h, seed) {
  const p = domePic(w, h, seed, MOON); const mw = w * 0.3; const mh = h * 0.56; const my = h - mh / 2;
  ell(p, w / 2, my, mw, mh / 2 + 1, (dx, dy) => { const e = dx * dx + dy * dy; return e > 0.8 ? MOON[3] : mixc(C('#0d1022'), C('#3b5bdb'), Math.max(0, (dy + 0.1) * 0.4) * (1 - e)); });
  return litTop(p, MOONRIM);
}
/** A little moon rover from behind: six wheels, a flat body, a solar panel over it, a mast with its camera. */
function roverPic(w, h, seed) {
  const p = new Pic(w, h); const wr = Math.max(1, Math.round(h * 0.16)); const by = h - wr * 2 - Math.max(1, Math.round(h * 0.08));
  for (const s of [-1, 1]) for (let k = 0; k < 3; k += 1) { const cx = w / 2 + s * w * (0.36 - k * 0.04); const cy = h - wr - 1 - k * Math.round(h * 0.03); ell(p, cx, cy, wr * (1 - k * 0.12), wr, (dx, dy) => (Math.hypot(dx, dy) < 0.45 ? METAL[1] : k ? METAL[3] : C('#343a40'))); }
  for (let y = by - Math.round(h * 0.14); y < by; y += 1) for (let x = Math.round(w * 0.16); x < Math.round(w * 0.84); x += 1) p.set(x, y, x < w * 0.45 ? FOIL[1] : FOIL[2]); // its body
  const py = by - Math.round(h * 0.2); for (let x = Math.round(w * 0.04); x < Math.round(w * 0.96); x += 1) for (let k = 0; k < Math.max(1, Math.round(h * 0.05)); k += 1) p.set(x, py + k, (x >> 1) % 3 ? C('#364fc7') : C('#748ffc')); // its solar panel
  const mx = Math.round(w * 0.66); for (let y = Math.round(h * 0.08); y < py; y += 1) p.set(mx, y, METAL[2]);
  ell(p, mx, Math.round(h * 0.1), Math.max(1, w * 0.06), Math.max(1, h * 0.06), () => METAL[1]); p.set(mx, Math.round(h * 0.1), C('#1b2440'));
  return p;
}
/** A comet's tail streaming up beside the gap: icy blue wisps, white at their foot. */
const COMETTAIL = pal('#ffffff', '#c5f6fa', '#66d9e8', '#3b8fd0');
function tailPic(w, h, seed, o) { return steamPic(w, h, seed, { f: o?.f || 0, base: 0.35, tones: COMETTAIL }); }
/** The wormhole: a ring standing on its rim, glowing violet, the stars of somewhere else swirling inside it. */
function wormholePic(w, h, seed) {
  const p = new Pic(w, h); const cx = w / 2; const cy = h / 2; const rx = w / 2; const ry = h / 2;
  const RING = pal('#f3d9fa', '#da77f2', '#9c36b5', '#5f3dc4');
  ell(p, cx, cy, rx, ry, (dx, dy) => {
    const e = Math.hypot(dx, dy);
    if (e > 0.78) { const L = -(dx * 0.6 + dy * 0.8); return e > 0.94 ? RING[3] : L > 0.3 ? RING[0] : L > -0.3 ? RING[1] : RING[2]; }
    const a = Math.atan2(dy, dx) + e * 5; const arm = ((a * 3) / (2 * Math.PI)) % 1;
    if (h2(Math.round(dx * 20), Math.round(dy * 20), seed) < 0.04) return WHITE;
    return (arm + 1) % 1 < 0.3 ? C('#3b2470') : e < 0.25 ? C('#0c0618') : C('#1a1033');
  });
  return p;
}

// ---------- Rainbow Slide ----------
const PUFF = pal('#ffffff', '#fff0f6', '#fcc2d7', '#e599f7'); // top, body, shade, under
const STEM = pal('#fff9f0', '#ffe8cc', '#f0c08a', '#c08a5a');
const CANES = [['#ff4d6d', '#ffffff'], ['#20c997', '#ffffff'], ['#845ef7', '#fff0f6']];
const GUMS = [pal('#ffb3d1', '#ff6b9d', '#d6336c', '#9c1e4a'), pal('#b2f2bb', '#51cf66', '#2b8a3e', '#1b5e3a'), pal('#fff3bf', '#ffd43b', '#f08c00', '#b35900')];
const CANDYRIM = C('#ffffff');

/** A cloud sitting on the ground: round puffy tops, a flat underside in lilac shade. */
function cloudBushPic(w, h, seed) { return cloudPic(w, h, seed, PUFF, 0.42); }
/** A lollipop: a swirled disc on a white stick (o.v: its colors). */
function lollipopPic(w, h, seed, o) {
  const p = new Pic(w, h); const rad = Math.max(1.5, w / 2 - 0.5); const cx = w / 2; const cy = rad + 0.5; const cols = [['#ff6b9d', '#ffffff'], ['#ffd43b', '#ff922b'], ['#74c0fc', '#e599f7']][(o?.v || 0) % 3];
  const sw = Math.max(1, Math.round(w * 0.1)); for (let y = Math.round(cy); y < h; y += 1) for (let i = 0; i < sw; i += 1) p.set(Math.round(cx - sw / 2) + i, y, i === 0 ? WHITE : C('#dee2e6'));
  const a = C(cols[0]); const b = C(cols[1]);
  ell(p, cx, cy, rad, rad, (dx, dy) => {
    const d = Math.hypot(dx, dy); const band = Math.floor(((Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI)) * 6 + d * 2.6 + (seed % 3)) % 2;
    let c = band ? a : b; const L = -(dx * 0.55 + dy * 0.7);
    if (d > 0.84 && L < -0.2) c = lit(c, -0.22); else if (L > 0.5 && d > 0.4 && d < 0.75 && w > 8) c = lit(c, 0.55);
    return c;
  });
  return p;
}
/** A big mushroom: a round cap with pale spots (o.v: red, violet or mint), gills in shade under it, a thick cream stem. */
function mushroomPic(w, h, seed, o) {
  const p = new Pic(w, h); const cap = [pal('#ff8787', '#fa5252', '#c92a2a', '#7a1414'), pal('#d0bfff', '#9775fa', '#6741d9', '#3b1f8a'), pal('#96f2d7', '#38d9a9', '#0ca678', '#086b4c')][(o?.v || 0) % 3];
  const ch = Math.round(h * 0.5); const sw = w * 0.2; const cx = w / 2;
  for (let y = Math.round(ch * 0.8); y < h; y += 1) { const half = sw * (1 + Math.max(0, (y - h * 0.82) / (h * 0.18)) * 0.35); for (let x = Math.round(cx - half); x < Math.round(cx + half); x += 1) { const s = (x + 0.5 - cx) / half; p.set(x, y, s < -0.3 ? STEM[0] : s < 0.4 ? STEM[1] : STEM[2]); } }
  for (let x = Math.round(w * 0.1); x < Math.round(w * 0.9); x += 1) { p.set(x, ch, STEM[3]); if (h > 20) p.set(x, ch - 1, STEM[2]); } // the gills' shade
  ell(p, cx, ch, w / 2, ch, (dx, dy) => {
    if (dy > 0) return null;
    const L = -(dx * 0.6 + dy * 0.8); let c = L > 0.7 ? cap[0] : L > 0.15 ? cap[1] : L > -0.35 ? cap[2] : cap[3];
    const sx = Math.round(dx * 3.2 + 4); const sy = Math.round(dy * 2.4 + 4); if (w > 12 && h2(sx, sy, seed) < 0.3 && Math.hypot(dx * 3.2 + 4 - sx, dy * 2.4 + 4 - sy) < 0.32) c = L > 0 ? WHITE : C('#fff0f6');
    return c;
  });
  return p;
}
/** A candy cane: a striped stick hooked over at its top (cols: [stripe, ground]). */
function canePic(w, h, seed, cols) {
  const p = new Pic(w, h); const t = Math.max(1, Math.round(w * 0.36)); const hr = (w - t) / 2; const a = C(cols[0]); const b = C(cols[1]);
  const stripe = (x, y) => (Math.floor((x + y) / Math.max(2, t * 0.9)) % 2 ? a : b);
  const sx = Math.round(w - t); // the stick, down the right side
  for (let y = Math.round(hr + t / 2); y < h; y += 1) for (let i = 0; i < t; i += 1) { let c = stripe(sx + i, y); if (i === t - 1 && t > 2) c = lit(c, -0.25); else if (i === 0 && t > 2) c = lit(c, 0.15); p.set(sx + i, y, c); }
  const cx = w / 2; const cy = hr + t / 2; // the hook, over to the left and down a little
  for (let k = 0; k <= 40; k += 1) { const an = Math.PI * (k / 40); const x = cx + Math.cos(an) * hr; const y = cy - Math.sin(an) * hr; for (let i = 0; i < t; i += 1) for (let j = 0; j < t; j += 1) p.set(x - t / 2 + i, y - t / 2 + j, stripe(Math.round(x + i), Math.round(y + j))); }
  for (let y = Math.round(cy); y < Math.round(cy + hr * 0.6); y += 1) for (let i = 0; i < t; i += 1) p.set(i, y, stripe(i, y));
  return p;
}
/** A gumdrop (round): a sugared dome, sparkles of sugar on it, lit from the upper left. */
function gumdropPic(w, h, seed, o) {
  const p = domePic(w, h, seed, GUMS[(o?.v || 0) % 3]);
  for (let k = 0; k < Math.round(w * h / 40); k += 1) { const x = Math.round(w * h2(k, 3, seed)); const y = Math.round(h * h2(k, 4, seed)); if (p.on(x, y) && p.on(x, y - 1)) p.set(x, y, WHITE); }
  return litTop(p, CANDYRIM);
}
/** A cloud puff lying low on the ground (low and wide): white, a lilac underside. */
function puffPic(w, h, seed) { return litTop(cloudPic(w, h, seed + 5, PUFF, 0.62), CANDYRIM); }
/** A chute's bank of candy, a few px of it end on: pink and white bands slanting like a cane's, its top lit, its end in pink shade. */
function candyWallPic(w, h, seed, o) {
  const p = new Pic(w, h); const top = o.tall ? 0 : Math.round(h * 0.18); const band = Math.max(3, Math.round(h / 7));
  for (let y = top; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const s = x / Math.max(1, w - 1); const inner = o.side < 0 ? s : 1 - s; const pink = Math.floor((y - top + x * o.side * 0.6 + band * 4) / band) % 2;
    let c = pink ? C('#ff8cc6') : C('#fff0f6'); if (inner < 0.4) c = pink ? C('#e8649f') : C('#fcc2d7');
    if (y === top) c = WHITE; p.set(x, y, c);
  }
  return p;
}
/** An arch in the rainbow's bands, a dark way in under it (the color tunnel) or the sky through it (the rainbow bridge). */
const BOW = ['#ff6b6b', '#ffa94d', '#ffd43b', '#69db7c', '#4dabf7', '#9775fa'];
function bowPic(w, h, seed, o) {
  const p = new Pic(w, h); const cx = w / 2; const ro = w / 2; const ri = ro * (o.thin ? 0.72 : 0.62); const cy = h - 1;
  const sy = (h - 1) / ro; // (a bow as tall as the picture)
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const dx = x + 0.5 - cx; const dy = (cy - y - 0.5) / sy; const d = Math.hypot(dx, dy);
    if (d > ro) continue;
    if (d < ri) { if (o.hole) p.set(x, y, lit(INKY, 0.06 + 0.08 * (y / h))); continue; }
    const k = Math.floor(((ro - d) / (ro - ri)) * BOW.length); let c = C(BOW[CLAMP(k, 0, BOW.length - 1)]);
    if (dx < -ro * 0.3 && dy > ro * 0.3) c = lit(c, 0.2);
    p.set(x, y, c);
  }
  if (o.clouds) { const cw = Math.round(w * 0.3); const chh = Math.max(3, Math.round(h * 0.26)); p.stamp(cloudPic(cw, chh, seed, PUFF, 0.4), 0, h - chh); p.stamp(cloudPic(cw, chh, seed + 3, PUFF, 0.4), w - cw, h - chh); }
  return p;
}
/** A white unicorn standing side on: a gold horn, a pink and violet mane and tail. */
function unicornPic(w, h, seed) {
  const p = new Pic(w, h); const B = pal('#ffffff', '#f1f3f5', '#d0c8e0'); const legH = h * 0.36; const by = h - legH; const bx0 = w * 0.18; const bx1 = w * 0.74;
  ell(p, (bx0 + bx1) / 2, by - h * 0.12, (bx1 - bx0) / 2, h * 0.16, (dx, dy) => (dy > 0.4 ? B[2] : dx < -0.2 && dy < 0 ? B[0] : B[1]));
  const lw = Math.max(1, Math.round(w * 0.07));
  for (const lx of [bx0 + w * 0.06, bx0 + w * 0.16, bx1 - w * 0.14, bx1 - w * 0.04]) for (let y = Math.round(by - h * 0.05); y < h; y += 1) for (let i = 0; i < lw; i += 1) p.set(lx + i, y, y > h - 2 ? C('#b197fc') : i ? B[2] : B[1]);
  const nx = bx1 - w * 0.04; // the neck up to the head
  for (let y = Math.round(h * 0.18); y < by - h * 0.12; y += 1) for (let i = 0; i < Math.max(2, Math.round(w * 0.12)); i += 1) p.set(nx + i + (by - h * 0.12 - y) * 0.2, y, B[1]);
  ell(p, nx + w * 0.16, h * 0.17, w * 0.13, h * 0.08, (dx, dy) => (dy > 0.3 ? B[2] : B[0]));
  p.set(nx + w * 0.2, h * 0.15, INKY); // its eye
  p.line(nx + w * 0.12, h * 0.1, nx + w * 0.2, 0, C('#fcc419'), Math.max(1, Math.round(w / 30))); // its horn
  const mane = [C('#f783ac'), C('#b197fc'), C('#74c0fc')];
  for (let y = Math.round(h * 0.1); y < by - h * 0.1; y += 1) p.set(nx - 1 + (by - y) * 0.18, y, mane[Math.floor(y / 2) % 3]);
  for (let k = 0; k < Math.round(h * 0.3); k += 1) p.line(bx0, by - h * 0.18, bx0 - w * 0.12, by - h * 0.18 + k, mane[k % 3]); // its tail
  return p;
}
/** A pot of gold: a round black pot heaped with gold coins, a glint or two. */
function potPic(w, h, seed) {
  const p = new Pic(w, h); const ph = Math.round(h * 0.62);
  ell(p, w / 2, h - ph / 2, w / 2, ph / 2, (dx, dy) => { const L = -(dx * 0.6 + dy * 0.8); return L > 0.4 ? C('#5c5f66') : L > -0.2 ? C('#343a40') : C('#1b1d21'); });
  for (let x = 0; x < w; x += 1) p.set(x, h - ph, C('#495057'));
  ell(p, w / 2, h - ph, w * 0.46, h - ph, (dx, dy) => { if (dy > 0) return null; const n = h2(Math.round(dx * 6), Math.round(dy * 6), seed); return n < 0.1 ? WHITE : n < 0.45 ? C('#ffd43b') : n < 0.8 ? C('#fcc419') : C('#e8a317'); });
  return p;
}

// ---------- Golden Comet Trail ----------
const GOLD = pal('#fffbe6', '#ffe066', '#fcc419', '#e67700', '#9a5200'); // glint, lit, mid, shade, deep
const VIOLET = pal('#e5dbff', '#b197fc', '#7048e8', '#4c2f9e', '#2b1a5e');
const ROCKG = pal('#d8c8b4', '#a8927a', '#76624e', '#4a3c30');
const GOLDRIM = C('#fff9db');
const PLANETS = [pal('#c5f6fa', '#66d9e8', '#1098ad', '#0b4f5c'), pal('#ffd8d8', '#ff8787', '#e03131', '#8a1c1c'), pal('#e5dbff', '#b197fc', '#7048e8', '#3b1f8a')];

/** A star on a stalk: a gold five-pointed star at the top of a thin violet stalk, two leaves along it. */
function starStalkPic(w, h, seed) {
  const p = new Pic(w, h); const ro = Math.max(2, w / 2 - 0.5); const cy = ro + 0.5; const sw = Math.max(1, Math.round(w / 12));
  for (let y = Math.round(cy); y < h; y += 1) for (let i = 0; i < sw; i += 1) p.set(Math.round(w / 2 - sw / 2) + i + Math.round(Math.sin(y / h * 3 + seed) * w * 0.04), y, i ? VIOLET[3] : VIOLET[2]);
  if (h > 20) for (const [f, s] of [[0.62, -1], [0.78, 1]]) { const y0 = h * f; for (let k = 0; k < Math.round(w * 0.3); k += 1) { p.set(w / 2 + s * k, y0 - k * 0.5, VIOLET[k < 2 ? 2 : 1]); p.set(w / 2 + s * k, y0 - k * 0.5 + 1, VIOLET[3]); } }
  starAt(p, w / 2, cy, ro, ro * 0.45, [GOLD[0], GOLD[1], GOLD[2], GOLD[3]]);
  return p;
}
/** A small planet resting on the ground (o.v: its colors; the first and the last with a ring round it, tilted). */
function planetPic(w, h, seed, o) {
  const p = new Pic(w, h); const v = (o?.v || 0) % 3; const t = PLANETS[v]; const ringed = v !== 1; const rad = ringed ? Math.min(h / 2, w * 0.34) : Math.min(w, h) / 2; const cx = w / 2; const cy = h - rad;
  const ring = (front) => { for (let a = 0; a < Math.PI * 2; a += 0.02) { const x = cx + Math.cos(a) * w * 0.49; const y = cy + Math.sin(a) * rad * 0.32 - Math.cos(a) * rad * 0.12; if ((Math.sin(a) > 0) !== front) continue; p.set(x, y, front ? GOLD[1] : GOLD[3]); if (w > 24) p.set(x, y + 1, front ? GOLD[2] : GOLD[4]); } };
  if (ringed) ring(false);
  ell(p, cx, cy, rad, rad, (dx, dy) => { const L = -(dx * 0.6 + dy * 0.8); let c = L > 0.5 ? t[0] : L > -0.05 ? t[1] : L > -0.5 ? t[2] : t[3]; if (v === 1 && w > 12 && Math.floor((dy + 1) * 4 + h2(0, Math.round(dy * 9), seed) * 0.6) % 2) c = lit(c, -0.12); return c; });
  if (ringed) ring(true);
  return p;
}
/** A comet come down to the ground: its bright head at the foot, its tail streaming up and back behind it. */
function cometPic(w, h, seed) {
  const p = new Pic(w, h); const hr = Math.max(1.5, w * 0.22); const hx = w * 0.3; const hy = h - hr - 0.5;
  const T = pal('#ffffff', '#c5f6fa', '#66d9e8', '#9775fa', '#5f3dc4');
  for (let y = 0; y < hy; y += 1) { // the tail, off to the right as it rises: bright at the head, a little wider, fading to violet and fraying into single pixels at its far end
    const u = 1 - y / hy; const half = hr * (0.95 + 0.55 * u); const cx = hx + (w - hx - half) * u ** 1.2 * 0.9;
    const fray = CLAMP((u - 0.58) / 0.42, 0, 1) ** 1.4; // (0 over its nearer part, 1 at the far end)
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x += 1) {
      const s = Math.abs(x + 0.5 - cx) / half; if (s > 1) continue;
      const keep = 1 - fray * 0.97 - (s > 0.7 ? 0.45 : 0) * (0.4 + fray); if (h2(x, y, seed) >= keep) continue;
      p.set(x, y, T[CLAMP(Math.floor(u * 3.2 + s * 1.2), 1, 4)]);
    }
  }
  ell(p, hx, hy, hr, hr, (dx, dy) => (Math.hypot(dx + 0.25, dy + 0.25) < 0.55 ? T[0] : T[1]));
  return p;
}
/** An asteroid (round): a lumpy rock, craters pocking it, its upper edge lit gold. */
function asteroidPic(w, h, seed) {
  const p = new Pic(w, h); const r = rng(seed);
  ell(p, w / 2, h / 2, w / 2, h / 2, (dx, dy) => { const a = Math.atan2(dy, dx); const lump = 0.82 + 0.18 * Math.sin(a * 3 + seed) * Math.cos(a * 2 + seed * 0.7); if (Math.hypot(dx, dy) > lump) return null; const L = -(dx * 0.6 + dy * 0.8); return L > 0.45 ? ROCKG[0] : L > -0.1 ? ROCKG[1] : L > -0.55 ? ROCKG[2] : ROCKG[3]; });
  for (let k = 0; k < Math.max(1, Math.round(w / 8)); k += 1) { const cx = w * (0.3 + r() * 0.45); const cy = h * (0.35 + r() * 0.4); const cr = Math.max(0.8, w * 0.08); ell(p, cx, cy, cr, cr * 0.8, (dx, dy) => (p.on(cx + dx * cr, cy + dy * cr) ? (dy < 0 ? ROCKG[3] : ROCKG[1]) : null)); }
  return litTop(p, GOLDRIM);
}
/** A starburst (tall): a spiky burst of gold rays standing on its point, its long rays up and down. */
function starburstPic(w, h, seed) {
  const p = new Pic(w, h); const cx = w / 2; const cy = h * 0.52; const n = 8;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const dx = (x + 0.5 - cx) / (w / 2); const dy = (y + 0.5 - cy) / (h * 0.5); const d = Math.hypot(dx, dy); const a = Math.atan2(dy, dx);
    const ray = Math.abs(Math.cos((a * n) / 2)) ** 3; const len = 0.4 + 0.6 * ray * (Math.abs(Math.sin(a)) > 0.7 ? 1 : 0.75);
    if (d > len) continue;
    const L = -(dx * 0.6 + dy * 0.8) * 0.6 + (1 - d / len) * 0.8; p.set(x, y, d < 0.22 ? GOLD[0] : L > 0.55 ? GOLD[1] : L > 0.15 ? GOLD[2] : GOLD[3]);
  }
  return litTop(p, GOLDRIM);
}
/** A golden ring lying tilted on the ground (low and wide): a thick hoop, its far side seen through, lit on top. */
function goldRingPic(w, h, seed) {
  const p = new Pic(w, h);
  ell(p, w / 2, h / 2, w / 2, h / 2, (dx, dy) => { const e = Math.hypot(dx, dy); if (e < 0.58) return null; const L = -(dx * 0.4 + dy * 0.9); return e > 0.9 ? GOLD[dy > 0 ? 4 : 2] : L > 0.35 ? GOLD[0] : L > -0.2 ? GOLD[1] : GOLD[3]; });
  return litTop(p, GOLDRIM);
}
/** A chute's bank of violet star stone, a few px of it end on: gold specks in it, its top lit. */
function starWallPic(w, h, seed, o) {
  const p = new Pic(w, h); const top = o.tall ? 0 : Math.round(h * 0.2);
  for (let y = top; y < h; y += 1) for (let x = 0; x < w; x += 1) { const s = x / Math.max(1, w - 1); const inner = o.side < 0 ? s : 1 - s; let c = (o.side > 0 ? inner > 0.6 : inner <= 0.6) ? VIOLET[2] : VIOLET[3]; if (h2(x, y, seed) < 0.06) c = GOLD[1]; if (y === top) c = VIOLET[0]; p.set(x, y, c); }
  return p;
}
/** A hoop standing on its rim (the ring slide's way in): gold, lit on its left. */
function hoopPic(w, h, seed) {
  const p = new Pic(w, h);
  ell(p, w / 2, h / 2, w / 2, h / 2, (dx, dy) => { const e = Math.hypot(dx, dy); if (e < 0.72) return null; const L = -(dx * 0.7 + dy * 0.6); return L > 0.3 ? GOLD[0] : L > -0.3 ? GOLD[1] : GOLD[3]; });
  return p;
}
/** The star gate: two pillars of violet stone and a lintel, gold stars along it, the way through dark. */
function starGatePic(w, h, seed) {
  const p = new Pic(w, h); const pw = Math.max(2, Math.round(w * 0.16)); const lt = Math.max(2, Math.round(h * 0.2));
  for (let y = lt; y < h; y += 1) for (let x = pw; x < w - pw; x += 1) p.set(x, y, lit(INKY, 0.05 + 0.08 * (y / h)));
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const post = x < pw || x >= w - pw; if (!post && y >= lt) continue; p.set(x, y, y === 0 ? VIOLET[0] : (post ? (x < pw ? x < pw / 2 : x < w - pw / 2) : y < lt / 2) ? VIOLET[1] : VIOLET[2]); }
  const n = Math.max(2, Math.round(w / 18)); for (let k = 0; k < n; k += 1) starAt(p, (w * (k + 0.5)) / n, lt / 2, Math.max(1.5, lt * 0.45), Math.max(0.8, lt * 0.2), [GOLD[0], GOLD[1], GOLD[2], GOLD[3]]);
  return p;
}
/** A nebula's cloud beside the gap: pink and violet, lit pale at its top. */
function nebulaPic(w, h, seed) { return cloudPic(w, h, seed, pal('#ffdeeb', '#f783ac', '#b197fc', '#7048e8'), 0.5); }
/** A sun flare looping up beside the gap: an arch of fire, white-hot inside, orange to red outside. */
function flarePic(w, h, seed) {
  const p = new Pic(w, h); const F = pal('#fff9db', '#ffd43b', '#ff922b', '#e8590c', '#c92a2a'); const cx = w / 2; const t = Math.max(1.5, w * 0.2);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const dx = (x + 0.5 - cx) / (w / 2 - t / 2); const dy = (h - y - 0.5) / (h - t / 2); const d = Math.hypot(dx, dy) - 1; const ad = Math.abs(d) * (w / 2) / t;
    if (ad > 0.5 + (h2(x, y, seed) - 0.5) * 0.3) continue;
    p.set(x, y, F[CLAMP(Math.floor(ad * 2 * 4.2 + (y / h) * 0.6), 0, 4)]);
  }
  return p;
}
/** The black hole: a black disc, a ring of glowing gold dust round it, tilted, its near side over the disc. */
function blackHolePic(w, h, seed) {
  const p = new Pic(w, h); const cx = w / 2; const cy = h / 2; const rad = Math.min(w * 0.3, h * 0.42);
  const ring = (front) => ell(p, cx, cy, w / 2, h * 0.2, (dx, dy) => { const e = Math.hypot(dx, dy); if (e < 0.55) return null; if ((dy > 0) !== front && Math.hypot((dx * w) / 2, dy * h * 0.2) < rad) return null; return e > 0.88 ? GOLD[3] : h2(Math.round(dx * 14), Math.round(dy * 6), seed) < 0.2 ? GOLD[0] : e > 0.72 ? GOLD[2] : GOLD[1]; });
  ring(false);
  ell(p, cx, cy, rad, rad, (dx, dy) => (Math.hypot(dx, dy) > 0.9 ? VIOLET[3] : C('#06030c')));
  ring(true);
  return p;
}

// ---------- the hills ----------
/** Each hill as in js/skihills.js HILL_LOOKS: kinds(L, T), its ways in, its chutes' floors, its sides. */
export const LAST_LOOKS = {
  'bg-space': {
    kinds() {
      return {
        crystal: { life: (v) => [30 + v * 5, 46 + v * 10], paint: (w, h, s) => crystalPic(w, h, s), sink: 1, n: 3 },
        moonflag: { life: () => [30, 66], paint: (w, h, s, o) => moonFlagPic(w, h, s, o), sink: 1, n: 3 },
        dish: { life: (v) => [52 + v * 8, 62 + v * 8], paint: (w, h, s) => dishPic(w, h, s), sink: 1, n: 2 },
        lander: { life: (v) => [96 + v * 12, 90 + v * 10], paint: (w, h, s) => landerPic(w, h, s), sink: 1, n: 2 },
        // in the way: low and wide (lying flat), round, tall
        crater: { life: (v) => [46 + v * 4, 14 + v], paint: (w, h, s) => craterPic(w, h, s), ink: 4, sink: 0, n: 3 },
        moonrock: { life: (v) => [26 + v * 3, 22 + v * 3], paint: (w, h, s) => moonRockPic(w, h, s), ink: 4, sink: 1, n: 3 },
        antenna: { life: (v) => [18 + v * 2, 40 + v * 4], paint: (w, h, s) => antennaPic(w, h, s), ink: 4, sink: 1, n: 3 },
        post: { life: () => [12, 40], paint: (w, h, s) => antennaPic(w, h, s), sink: 1 },
        regowall: { life: () => [16, 40], paint: (w, h, s, o) => regoWallPic(w, h, s, { side: o.v % 2 ? 1 : -1, tall: o.v >= 2 }), sink: 0, n: 4 },
      };
    },
    wayins: {
      'crater-rim': (o, T) => ({ life: [88, 40], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.3, paint: (a, b, q) => moonRockPic(a, b, q) }), launch: { life: [64, 32], paint: (w, h, s) => T.kickerPic(w, h, s, { face: pal('#eef0f8', '#d4d6e6', '#b4b8d2', '#8a8eae', '#5e6286'), mark: '#3bc9db', dark: '#3a3d5c' }) } }),
      'lava-tube': () => ({ life: [96, 66], paint: (w, h, s) => moonTubePic(w, h, s) }),
      dish: (o, T) => ({ life: [100, 60], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.36, paint: (a, b, q) => dishPic(a, b, q) }) }),
      rover: (o, T) => ({ life: [96, 34], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.34, paint: (a, b, q) => roverPic(a, b, q) }) }),
      'comet-tail': (o, T) => ({ life: [88, 80], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.26, paint: (a, b, q) => tailPic(a, b, q) }) }),
      wormhole: () => ({ life: [84, 84], paint: (w, h, s) => wormholePic(w, h, s) }),
    },
    floors: { 'lava-tube': { lane: 'tubeFloor' }, dish: { ice: 'dishIce', bank: 'metal', bankLo: 'metalLo' }, rover: { ice: 'lane', line: 'tread' }, 'comet-tail': { ice: 'cometIce', line: 'cometHi' }, wormhole: { lane: 'wormLane' } },
    side: 'regowall',
  },
  'bg-rainbow': {
    kinds() {
      return {
        cloud: { life: (v) => [62 + v * 8, 34 + v * 4], paint: (w, h, s) => cloudBushPic(w, h, s), sink: 1, n: 3 },
        lollipop: { life: (v) => [22 + v * 3, 58 + v * 8], paint: (w, h, s, o) => lollipopPic(w, h, s, o), sink: 1, n: 3 },
        mushroom: { life: (v) => [48 + v * 6, 52 + v * 8], paint: (w, h, s, o) => mushroomPic(w, h, s, o), sink: 1, n: 3 },
        canetree: { life: (v) => [26 + v * 3, 80 + v * 10], paint: (w, h, s, o) => canePic(w, h, s, CANES[o.v % 3]), sink: 1, n: 3 },
        bigcloud: { life: (v) => [140 + v * 20, 64 + v * 8], paint: (w, h, s) => cloudBushPic(w, h, s), sink: 1, n: 2 },
        // in the way: round, low and wide, tall
        gumdrop: { life: (v) => [26 + v * 2, 24 + v * 2], paint: (w, h, s, o) => gumdropPic(w, h, s, o), ink: 4, sink: 1, n: 3 },
        cloudpuff: { life: (v) => [48 + v * 4, 18 + v * 2], paint: (w, h, s) => puffPic(w, h, s), ink: 4, sink: 1, n: 3 },
        candycane: { life: (v) => [16 + v, 36 + v * 3], paint: (w, h, s, o) => litTop(canePic(w, h, s, CANES[o.v % 3]), CANDYRIM), ink: 4, sink: 1, n: 3 },
        post: { life: () => [14, 40], paint: (w, h, s, o) => lollipopPic(w, h, s, o), sink: 1 },
        candywall: { life: () => [16, 40], paint: (w, h, s, o) => candyWallPic(w, h, s, { side: o.v % 2 ? 1 : -1, tall: o.v >= 2 }), sink: 0, n: 4 },
      };
    },
    wayins: {
      'cloud-hop': (o, T) => ({ life: [100, 46], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.36, paint: (a, b, q) => cloudBushPic(a, b, q) }), launch: { life: [64, 32], paint: (w, h, s) => T.kickerPic(w, h, s, { face: pal('#ffffff', '#fff0f6', '#ffdeeb', '#fcc2d7', '#e599f7'), mark: '#ff8cc6', dark: '#7950f2' }) } }),
      'candy-gate': (o, T) => ({ life: [84, 84], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.24, paint: (a, b, q) => canePic(a, b, q, CANES[0]) }) }),
      'color-tunnel': () => ({ life: [88, 66], paint: (w, h, s) => bowPic(w, h, s, { hole: true }) }),
      unicorn: (o, T) => ({ life: [108, 60], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.4, paint: (a, b, q) => unicornPic(a, b, q) }) }),
      'gold-pot': (o, T) => ({ life: [92, 30], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.3, paint: (a, b, q) => potPic(a, b, q) }) }),
      'rainbow-bridge': () => ({ life: [112, 64], paint: (w, h, s) => bowPic(w, h, s, { thin: true, clouds: true }) }),
    },
    floors: { 'candy-gate': { under: 'syrup', deck: 'candyDeck', hi: 'candyHi' }, 'gold-pot': { ice: 'goldIce', bank: 'candyHi', bankLo: 'candyDeck' }, unicorn: { ice: 'lane', line: 'sparkle' }, 'rainbow-bridge': { under: 'skyGap', deck: 'rainbowDeck', hi: 'candyHi' } },
    side: 'candywall',
  },
  'bg-galaxy': {
    kinds() {
      return {
        starstalk: { life: (v) => [26 + v * 3, 58 + v * 10], paint: (w, h, s) => starStalkPic(w, h, s), sink: 1, n: 3 },
        planet: { life: (v) => [52 + v * 6, 40 + v * 6], paint: (w, h, s, o) => planetPic(w, h, s, o), sink: 1, n: 3 },
        comet: { life: (v) => [30 + v * 4, 72 + v * 10], paint: (w, h, s) => cometPic(w, h, s), sink: 1, n: 3 },
        bigplanet: { life: (v) => [120 + v * 16, 92 + v * 12], paint: (w, h, s, o) => planetPic(w, h, s, { v: o.v ? 2 : 0 }), sink: 1, n: 2 },
        // in the way: round, tall, low and wide
        asteroid: { life: (v) => [26 + v * 3, 24 + v * 3], paint: (w, h, s) => asteroidPic(w, h, s), ink: 4, sink: 1, n: 3 },
        starburst: { life: (v) => [22 + v * 2, 36 + v * 4], paint: (w, h, s) => starburstPic(w, h, s), ink: 4, sink: 1, n: 3 },
        ring: { life: (v) => [46 + v * 4, 16 + v * 2], paint: (w, h, s) => goldRingPic(w, h, s), ink: 4, sink: 1, n: 3 },
        post: { life: () => [14, 40], paint: (w, h, s) => starStalkPic(w, h, s), sink: 1 },
        starwall: { life: () => [16, 42], paint: (w, h, s, o) => starWallPic(w, h, s, { side: o.v % 2 ? 1 : -1, tall: o.v >= 2 }), sink: 0, n: 4 },
      };
    },
    wayins: {
      'ring-slide': (o, T) => ({ life: [92, 56], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.3, paint: (a, b, q) => hoopPic(a, b, q) }) }),
      asteroids: (o, T) => ({ life: [92, 40], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.32, paint: (a, b, q) => asteroidPic(a, b, q) }), launch: { life: [64, 32], paint: (w, h, s) => T.kickerPic(w, h, s, { face: pal('#e8dccc', '#d8c8b4', '#a8927a', '#76624e', '#4a3c30'), mark: '#ffd43b', dark: '#4c2f9e' }) } }),
      'star-gate': () => ({ life: [92, 70], paint: (w, h, s) => starGatePic(w, h, s) }),
      nebula: (o, T) => ({ life: [100, 52], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.38, paint: (a, b, q) => nebulaPic(a, b, q) }) }),
      'sun-flare': (o, T) => ({ life: [88, 64], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.3, paint: (a, b, q) => flarePic(a, b, q) }) }),
      'black-hole': () => ({ life: [100, 70], paint: (w, h, s) => blackHolePic(w, h, s) }),
    },
    floors: { 'ring-slide': { ice: 'ringIce', bank: 'gold', bankLo: 'goldLo' }, nebula: { ice: 'nebula', line: 'nebulaHi' }, 'sun-flare': { under: 'void', deck: 'flare', hi: 'flareHi' }, 'black-hole': { ice: 'void', line: 'goldLine' } },
    side: 'starwall',
  },
};

/**
 * Their ground (as js/skihills.js hillGround): tones added to the common ones, and the texture.
 *   Crater Rim: the dust's own greys (no air: the far dust fades only to a lighter grey), pebbles and
 *   pits strewn on it. Rainbow Slide: pink, violet, candy sprinkles. Golden Comet Trail: gold dust
 *   glinting, fading to the violet sky.
 * The pads' and the wells' tones (skiview.js): pad the plate, padRim its lit rim, padHi a chevron,
 * padHot the lit one, padDim all of it once ridden; well the swirl, wellCore its black middle, wellArm
 * and wellArmLo its arms (gold, violet toward the rim), wellRim its edge.
 */
export function lastGround(map, season, L, common) {
  if (map === 'bg-space') {
    return {
      tones: { ...common, floor: '#8c90b3', floorDark: '#767a9e', deep: '#a3a7c6', piste: '#cfd1e3', rung: '#c3c6da', edge: '#a9adc9', shadow: '#aaadc8', lane: '#dcdeec', track: '#b3b6cf', print: '#7b7fa3', hazeTo: '#9a9ebf',
        tubeFloor: '#5e6286', dishIce: '#eef0f8', metal: '#ced4da', metalLo: '#8e96a0', tread: '#8a8eae', cometIce: '#c5f6fa', cometHi: '#66d9e8', wormLane: '#3b2470', tex0: '#8a8eaf', tex1: '#eceef6', tex2: '#9a9ebf' },
      tex: { mats: ['tex0', 'tex1', 'tex0', 'tex2'], n: 6, cz: 3, len: [1, 2.5], piste: true, dz: 2 },
    };
  }
  if (map === 'bg-rainbow') {
    return {
      tones: { ...common, pad: '#2b1660', padRim: '#7ee8fa', padHi: '#ffd43b', padHot: '#fffbe6', padDim: '#6a50a8',
        syrup: '#e64980', candyDeck: '#fff0f6', candyHi: '#ff8cc6', goldIce: '#ffe066', sparkle: '#ffffff', skyGap: '#a5d8ff', rainbowDeck: '#ffd43b', tex0: '#fff3bf', tex1: '#99e9f2', tex2: '#ffffff' },
      tex: { mats: ['tex0', 'tex1', 'tex2'], n: 6, cz: 3, len: [1, 2], piste: true, dz: 2 },
    };
  }
  if (map === 'bg-galaxy') {
    return {
      tones: { ...common, well: '#2a1450', wellCore: '#0c0618', wellArm: '#ffd43b', wellArmLo: '#9a6cf0', wellRim: '#4a2a8a', hazeTo: '#7a5aa6',
        ringIce: '#fff3bf', gold: '#fcc419', goldLo: '#b8860b', nebula: '#f783ac', nebulaHi: '#e5dbff', void: '#1a1033', flare: '#ff922b', flareHi: '#ffd43b', goldLine: '#ffd43b', tex0: '#fff9db', tex1: '#ffffff', tex2: '#d99a0a' },
      tex: { mats: ['tex0', 'tex2', 'tex1'], n: 7, cz: 3, len: [1, 2], piste: true, dz: 2 },
    };
  }
  return null;
}
