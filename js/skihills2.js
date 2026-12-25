// More finished hills for the ski race seen from behind (js/skihills.js has the first three and puts
// these beside them): what stands in their woods, what is in the way, their twists' things, their
// ways in, their chutes' sides, their ground. Painters as in skiart.js: (w, h, seed, o) => a Pic at
// any size, painted at that size (never scaled), lit from the upper left.
//
//   Cinder Cone     black lava rock spires, dead trees, ferns, a few palms, steam rising; cinder
//                   cones far off. In the way (each with a lit upper edge, the ground is dark): lava
//                   rocks with glowing cracks (low and wide), boulders (round), obsidian shards
//                   (tall). Its steam vents: a ring of pale stones, a column puffing in two frames
//   Mudslide Gully  kapoks on buttress roots, ferns, big leaves, vines hanging from a bough. In the
//                   way: arched roots (tall), puddles (round and flat), mossy logs (low and wide)
//   Red Rock Dunes  saguaros, sagebrush, hoodoos; red buttes far off. In the way: small cacti (tall),
//                   barrels on their sides (round), cow skulls (low and wide). The wind's flags (two
//                   frames, blowing left or right) and the tumbleweed (two frames, rolling)
//   Slickrock Slide cottonwoods, ponderosas, junipers, goblin rocks with a face; Zion's cream and
//                   red cliffs far off. In the way: cairns (tall), red boulders (round), dinosaur
//                   bones (low and wide). The Narrows' walls: sculpted red rock, hanging gardens that
//                   drip (two frames) and flowers on them, a stone arch where each begins
//   Shave Ice Mountain  (the Florida Keys) straws, paper umbrellas, rounds of key lime; giant spoons
//                   and whole scoops far off. In the way: cherries (round), wedges of lime (low and
//                   wide), ice cubes (tall)
//   Salt Mountain   (Buccaneer Bay) heaps of sea salt, palms, dry scrub, flamingos; windmills far off, their
//                   sails turning (two frames). In the way: blocks of salt (tall), wheelbarrows full
//                   of it (low and wide), barrels (round); salt carts in a row under the big kickers
import { Pic, pal, mixc, lit, C, bareTree, palmTree, pineTree, crownTree, crownSteps, saguaro } from './lakekit.js';
import { PALM } from './lakelooks.js';
import { h2, rng } from './pixelkit.js';
import { PR } from './pirateart.js';

const CLAMP = (v, a, b) => Math.max(a, Math.min(b, v));
const WHITE = [255, 255, 255];

/** Fills an ellipse (cx, cy, rx, ry) with color(dx, dy) (each in -1..1; null leaves it). */
export function ell(p, cx, cy, rx, ry, color) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y += 1) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x += 1) {
    const dx = (x + 0.5 - cx) / rx; const dy = (y + 0.5 - cy) / ry; if (dx * dx + dy * dy > 1) continue;
    const c = color(dx, dy); if (c) p.set(x, y, c);
  }
}
/** The top pixel (or n) of every column in color c: the lit upper edge that reads on dark ground. */
export function litTop(p, c, n = 1) {
  for (let x = 0; x < p.w; x += 1) { let k = 0; for (let y = 0; y < p.h && k < n; y += 1) { if (p.on(x, y)) { p.set(x, y, c); k += 1; } else if (k) break; } }
  return p;
}
/** A dome of rock, its foot the bottom row. t: [lit, mid, shade, deep]. */
export function domePic(w, h, seed, t) {
  const p = new Pic(w, h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const dx = (x + 0.5 - w / 2) / (w / 2); const dy = (y + 0.5 - h) / h;
    if (dx * dx + dy * dy + (w > 10 ? (h2(x >> 1, y >> 1, seed) - 0.5) * 0.22 : 0) > 1) continue;
    const L = -(dx * 0.6 + (dy + 0.5) * 0.9) + (w > 12 ? (h2(x, y, seed + 3) - 0.5) * 0.25 : 0);
    p.set(x, y, L > 0.5 ? t[0] : L > -0.05 ? t[1] : L > -0.5 ? t[2] : t[3]);
  }
  return p;
}
/** A round body (a ball, a boulder) lit from the upper left. t: [lit, mid, shade, deep]. */
export function ballPic(w, h, seed, t) {
  const p = new Pic(w, h);
  ell(p, w / 2, h / 2, w / 2, h / 2, (dx, dy) => { const L = -(dx * 0.6 + dy * 0.8) + (w > 12 ? (h2(Math.round(dx * 9), Math.round(dy * 9), seed) - 0.5) * 0.3 : 0); return L > 0.45 ? t[0] : L > -0.1 ? t[1] : L > -0.6 ? t[2] : t[3]; });
  return p;
}
/** A fern: fronds arching out from the foot, leaflets down both sides of each. leaf: five tones. */
function fernPic(w, h, seed, leaf) {
  const p = new Pic(w, h); const r = rng(seed); const n = Math.max(3, Math.round(w / 7));
  for (let i = 0; i < n; i += 1) {
    const u = n > 1 ? i / (n - 1) - 0.5 : 0; const a = -Math.PI / 2 + u * 2.5 + (r() - 0.5) * 0.2; const L = h * (0.85 + r() * 0.2);
    const tone = Math.abs(u) > 0.35 ? 3 : i % 2 ? 1 : 2;
    for (let s = 0; s <= 1; s += 1 / (L * 1.6)) {
      const x = w / 2 + Math.cos(a) * L * s * (w / h) * 0.55; const y = h - 1 + Math.sin(a) * L * s * (1 - 0.5 * s * Math.abs(Math.cos(a)));
      p.set(x, y, leaf[tone]);
      if (s > 0.12 && s < 0.94 && w > 8) { const lf = Math.max(1, Math.round((1 - s) * w * 0.06)); for (let k = 1; k <= lf; k += 1) { p.set(x - k, y + k * 0.5, leaf[Math.min(4, tone + 1)]); p.set(x + k, y + k * 0.5, leaf[Math.max(0, tone - 1)]); } }
    }
  }
  return p;
}
/** A plume of steam: narrow at its foot, billowing wider as it rises in rounded lobes, leaning a little
 * with the air; lit on the left, cool grey on the right and under each lobe, a rounded top (f: its frame,
 * the lobes risen half a lobe). base: its width at the foot (a share of w). */
export function steamPic(w, h, seed, o = {}) {
  const p = new Pic(w, h); const f = o.f || 0; const base = o.base ?? 0.3; const T = o.tones || STEAM;
  const lobe = Math.max(3, w * 0.55); const ph = (seed % 7) * 0.9 + (f ? Math.PI : 0); const lean = ((seed % 5) - 2) * 0.04;
  const cap = Math.min(h * 0.25, w * 0.5);
  for (let y = 0; y < h; y += 1) {
    const t = 1 - y / Math.max(1, h - 1); // 0 the foot, 1 the top
    const lv = (h - 1 - y) / lobe + ph / Math.PI; const li = Math.floor(lv); const fr = lv - li; // which lobe, and where in it (0 its foot)
    const bump = Math.sin(fr * Math.PI);
    let half = (w / 2) * (base + (1 - base) * Math.min(1, t * 1.3)) * (0.66 + 0.34 * bump);
    if (y < cap) half *= Math.sqrt(Math.max(0, 1 - ((cap - y) / cap) ** 2)); // the rounded top
    const cx = w / 2 + lean * (h - y) + (li % 2 ? 1 : -1) * w * 0.07 * Math.min(1, t * 2);
    if (half < 0.5) continue;
    for (let x = Math.round(cx - half); x <= Math.round(cx + half - 0.5); x += 1) {
      const sx = (x + 0.5 - cx) / half;
      if (Math.abs(sx) > 0.84 && w > 8 && h2(x, y, seed) < 0.45) continue; // (a soft, ragged edge)
      if (t < 0.12 && w > 10 && (x + y) % 2 && Math.abs(sx) > 0.4) continue; // (the jet, thin at its foot)
      let k = sx < -0.3 ? 0 : sx < 0.4 ? 1 : 2;
      if (w > 10 && fr < 0.16 + 0.22 * sx * sx && sx > -0.55) k = Math.min(3, k + 1); // the shade where a lobe tucks under the one above
      p.set(x, y, T[k]);
    }
  }
  return p;
}

// ---------- Cinder Cone ----------
const BASALT = pal('#8a8494', '#5e5866', '#403b48', '#2a2630'); // lit, mid, shade, deep
const RIM = C('#d8cfc6'); // the lit upper edge
const GLOW = pal('#fff3bf', '#ffd43b', '#ff922b', '#e8590c', '#a61e1e'); // white-hot to deep red
const STEAM = pal('#ffffff', '#e9ecf0', '#c9cfd7', '#9aa3ae');
const SMOKE = pal('#b4aaa8', '#968c8c', '#7a7074', '#5e5660'); // the woods' fumaroles: thin grey wisps
const FERN = pal('#c0eb75', '#82c91e', '#5c940d', '#2b8a3e', '#1b4d2a');
const OBSID = pal('#e5dbff', '#5a5076', '#2e283e', '#16121e');
const CINDER = pal('#8a5a48', '#6a4234', '#4a2c24', '#2e1a16');
const STONES = pal('#ece6dc', '#c9c1b5', '#958c80', '#4e463f'); // a vent's ring

/** A spire of black lava rock: a jagged column narrowing upward, ledges catching the light. */
function spirePic(w, h, seed) {
  const p = new Pic(w, h); const r = rng(seed); const lean = (r() - 0.5) * 0.3; const step = Math.max(3, Math.round(h / 9));
  for (let y = 0; y < h; y += 1) {
    const t = y / Math.max(1, h - 1);
    const half = (w / 2) * (0.22 + 0.78 * t ** 0.75) * (0.82 + 0.3 * h2(0, Math.floor(y / step), seed));
    const mx = w / 2 + lean * (h - y) * 0.25;
    for (let x = Math.round(mx - half); x < Math.round(mx + half); x += 1) {
      const s = (x + 0.5 - mx) / half;
      let c = s < -0.4 ? BASALT[1] : s < 0.35 ? BASALT[2] : BASALT[3];
      if (w > 10 && h2(x >> 1, y >> 1, seed + 2) < 0.12) c = BASALT[3];
      if (y % step === 0 && s < 0.4) c = BASALT[0];
      p.set(x, y, c);
    }
  }
  return litTop(p, RIM);
}
/** A cinder cone far off: a red-brown heap, a dark crater at its top, steam from it. */
function conePic(w, h, seed) {
  const p = new Pic(w, h); const top = Math.round(h * 0.35); const cw = w * 0.16;
  for (let y = top; y < h; y += 1) {
    const t = (y - top) / Math.max(1, h - top); const half = cw + (w / 2 - cw) * t;
    for (let x = Math.round(w / 2 - half); x < Math.round(w / 2 + half); x += 1) {
      const s = (x + 0.5 - w / 2) / half; let c = s < -0.3 ? CINDER[0] : s < 0.4 ? CINDER[1] : CINDER[2];
      if ((y + Math.round(Math.abs(s) * 6)) % Math.max(3, Math.round(h / 8)) === 0) c = CINDER[2];
      p.set(x, y, c);
    }
  }
  for (let x = Math.round(w / 2 - cw); x < Math.round(w / 2 + cw); x += 1) p.set(x, top, CINDER[3]);
  const sw = Math.max(3, Math.round(w * 0.3)); p.stamp(steamPic(sw, top + 1, seed, { base: 0.5 }), Math.round(w / 2 - sw / 2 + w * 0.04), 0);
  return p;
}
/** Glowing cracks across a rock: zigzags, a bright core in the longer ones. */
function cracksOn(p, seed, n) {
  const r = rng(seed);
  for (let i = 0; i < n; i += 1) {
    let x = p.w * (0.2 + r() * 0.6); let y = p.h * (0.4 + r() * 0.4); const dir = r() < 0.5 ? -1 : 1; const len = p.w * (0.3 + r() * 0.25);
    for (let k = 0; k < len; k += 1) {
      if (!p.on(x, y) || !p.on(x, y - 1) || !p.on(x, y + 1)) break;
      p.set(x, y, k > 1 && k < len - 2 && p.w > 22 ? GLOW[1] : GLOW[2]); if (p.w > 30) p.set(x, y + 1, GLOW[3]);
      x += dir; if (r() < 0.4) y += r() < 0.5 ? -1 : 1;
    }
  }
  return p;
}
function lavaRockPic(w, h, seed) { return litTop(cracksOn(domePic(w, h, seed, BASALT), seed + 5, Math.max(1, Math.round(w / 16))), RIM); }
function boulderPic(w, h, seed) {
  const p = ballPic(w, h, seed, BASALT);
  for (let k = 0; k < Math.round(w / 6); k += 1) { const x = Math.round(w * (0.25 + 0.5 * h2(k, 1, seed))); const y = Math.round(h * (0.3 + 0.5 * h2(k, 2, seed))); if (p.on(x, y) && p.on(x + 1, y)) { p.set(x, y, BASALT[3]); p.set(x + 1, y, BASALT[3]); } } // pits
  return litTop(p, RIM);
}
/** Shards of obsidian: black glass in two or three blades, a lit facet and a glint on each. */
function obsidianPic(w, h, seed) {
  const p = new Pic(w, h); const r = rng(seed);
  const blade = (cx, bw, bh, lean) => {
    for (let y = 0; y < bh; y += 1) {
      const tip = Math.min(1, (y + 1) / Math.max(2, bh * 0.45)); const half = Math.max(0.5, (bw / 2) * tip); const x0 = cx + lean * (bh - 1 - y);
      for (let x = Math.round(x0 - half); x <= Math.round(x0 + half - 0.5); x += 1) { const s = (x + 0.5 - x0) / half; p.set(x, h - bh + y, s < -0.45 ? OBSID[1] : s < 0.05 ? OBSID[2] : OBSID[3]); }
    }
    p.set(Math.round(cx + lean * (bh - 1)), h - bh, OBSID[0]);
  };
  blade(w * 0.3, w * 0.42, Math.round(h * 0.62), -0.12 - r() * 0.1);
  blade(w * 0.66, w * 0.5, h, 0.04 + r() * 0.06);
  if (w > 12) for (let k = 0; k < 2; k += 1) { const y = Math.round(h * (0.35 + 0.3 * k)); const x = Math.round(w * 0.58); if (p.on(x, y)) p.set(x, y, OBSID[0]); }
  return litTop(p, C('#b9aee0'));
}
/** A steam vent: a ring of pale stones round a dark, glowing mouth, a column of steam puffing up from it (f: the frame). */
function ventPic(w, h, seed, o) {
  const p = new Pic(w, h); const rh = Math.max(3, Math.round(w * 0.32)); const cy = h - rh / 2; const n = Math.max(6, Math.round(w / 5));
  const stone = (dx, dy, front) => {
    const e = dx * dx + dy * dy; if (front != null && (dy > 0) !== front) return null;
    if (e < 0.4) return front != null ? null : mixc(C('#2a1a14'), GLOW[3], Math.max(0, 0.45 - e) * 0.8); // the mouth, warm deep in
    const a = Math.atan2(dy, dx); const k = Math.floor(((a + Math.PI) / (2 * Math.PI)) * n + 0.5 * (e > 0.7 ? 1 : 0));
    if (w > 16 && Math.abs(((a + Math.PI) / (2 * Math.PI)) * n - Math.round(((a + Math.PI) / (2 * Math.PI)) * n)) < 0.08) return STONES[3];
    const L = -(dx * 0.5 + dy * 0.9) + (h2(k, 0, seed) - 0.5) * 0.4;
    return L > 0.3 ? STONES[0] : L > -0.35 ? STONES[1] : STONES[2];
  };
  ell(p, w / 2, cy, w / 2, rh / 2, (dx, dy) => stone(dx, dy, null));
  const sw = Math.max(3, Math.round(w * 0.8)); const sh = h - Math.round(rh * 0.35);
  p.stamp(steamPic(sw, sh, seed + (o.v || 0) * 5, { f: o.f, base: 0.28 }), Math.round((w - sw) / 2), 0);
  ell(p, w / 2, cy, w / 2, rh / 2, (dx, dy) => stone(dx, dy, true)); // the ring's front over the column's foot
  return p;
}
/** A wisp of steam rising from a crack in the woods (two frames). */
function wispPic(w, h, seed, o) {
  const p = new Pic(w, h); p.stamp(steamPic(w, h - 1, seed, { f: o.f, base: 0.2, tones: SMOKE }), 0, 0); // (grey: the vents' steam alone is white)
  for (let x = Math.round(w * 0.3); x < Math.round(w * 0.7); x += 1) p.set(x, h - 1, x % 3 ? BASALT[2] : GLOW[3]);
  return p;
}
/** A chute's bank of columnar basalt, a few px of it end on: the columns' joints, its top lit. */
function basaltWallPic(w, h, seed, o) {
  const p = new Pic(w, h); const top = o.tall ? 0 : Math.round(h * 0.22); const cw = Math.max(2, Math.round(w / 3));
  for (let x = 0; x < w; x += 1) {
    const col = Math.floor(x / cw); const yt = top + Math.round(h2(col, 0, seed) * h * 0.1); const s = (x % cw) / cw;
    for (let y = yt; y < h; y += 1) { let c = (o.side > 0 ? s < 0.45 : s > 0.55) ? BASALT[1] : BASALT[2]; if (x % cw === 0) c = BASALT[3]; if (y === yt) c = RIM; p.set(x, y, c); }
  }
  return p;
}
/** A lava tube's mouth: a mound of black rock, a round dark mouth glowing red deep inside, glow dripping at its lip. */
function lavaTubePic(w, h, seed) {
  const p = domePic(w, h, seed, BASALT); const mw = w * 0.3; const mh = h * 0.52; const my = h - mh / 2;
  ell(p, w / 2, my, mw, mh / 2 + 1, (dx, dy) => { const e = dx * dx + dy * dy; return e > 0.8 ? BASALT[3] : mixc(C('#1a0f0c'), GLOW[3], Math.max(0, (dy + 0.2) * 0.55) * (1 - e)); });
  for (let k = 0; k < 5; k += 1) { const x = Math.round(w / 2 + (k - 2) * mw * 0.38); const y0 = Math.round(my - mh / 2); for (let j = 0; j < 1 + (k % 3); j += 1) p.set(x, y0 + j, j ? GLOW[2] : GLOW[1]); }
  return litTop(p, RIM);
}
/** A hot spring's basin: a ring of stone, turquoise water, steam over it. */
function springPic(w, h, seed) {
  const p = new Pic(w, h); const bh = Math.max(3, Math.round(h * 0.34));
  p.stamp(steamPic(Math.round(w * 0.8), h - Math.round(bh * 0.4), seed, { base: 0.5 }), Math.round(w * 0.1), 0);
  ell(p, w / 2, h - bh / 2, w / 2, bh / 2, (dx, dy) => { const e = dx * dx + dy * dy; if (e > 0.55) return dy < 0 ? STONES[1] : STONES[2]; return dy < -0.2 ? C('#a5f3fc') : C('#22b8cf'); });
  return p;
}
/** A torch on a pole by the lava river: a basket of fire (the raft's way in). */
function tikiPic(w, h, seed) {
  const p = new Pic(w, h); const pole = Math.max(1, Math.round(w * 0.22)); const px = Math.round((w - pole) / 2); const fh = Math.round(h * 0.3);
  for (let y = fh; y < h; y += 1) for (let i = 0; i < pole; i += 1) p.set(px + i, y, i === 0 ? C('#a87444') : C('#6a4428'));
  for (let i = -1; i <= pole; i += 1) { p.set(px + i, fh, C('#3a2c22')); p.set(px + i, fh + 1, C('#3a2c22')); }
  for (let k = 0; k < fh; k += 1) { const half = Math.max(0.5, (w / 2) * (1 - k / fh) * (0.7 + 0.3 * Math.sin(k + seed))); for (let x = Math.round(w / 2 - half); x <= Math.round(w / 2 + half - 0.5); x += 1) p.set(x, fh - 1 - k, k < fh * 0.4 && Math.abs(x + 0.5 - w / 2) < half * 0.5 ? GLOW[0] : k > fh * 0.65 ? GLOW[3] : GLOW[1]); }
  return p;
}


// ---------- Mudslide Gully ----------
const JUNGLE = pal('#b2f2bb', '#69db7c', '#37b24d', '#2b8a3e', '#1b5e3a');
const KAPOK = pal('#c9bfb2', '#a39888', '#7a6e60', '#544a3e'); // a kapok's pale grey bark
const MUDT = pal('#c08a52', '#9a6a3a', '#6e4a28', '#4a3018');
const BARKJ = pal('#9a7a5a', '#6a4e34');

/** A kapok: a tall pale trunk on buttress roots flaring out like fins, a broad flat crown high up. */
function kapokPic(w, h, seed) {
  const p = new Pic(w, h); const r = rng(seed); const cx = w / 2; const tw = Math.max(2, Math.round(w * 0.12)); const ch = Math.round(h * 0.4); const fy = Math.round(h * 0.78);
  for (let y = Math.round(ch * 0.6); y < h; y += 1) {
    let half = tw / 2; if (y > fy) half += ((y - fy) / (h - fy)) ** 1.4 * w * 0.3; // the buttresses flare
    for (let x = Math.round(cx - half); x < Math.round(cx + half); x += 1) {
      const s = (x + 0.5 - cx) / half; let c = s < -0.3 ? KAPOK[0] : s < 0.35 ? KAPOK[1] : KAPOK[2];
      if (y > fy && half > tw && Math.abs(Math.abs(s) - 0.55) < 0.08) c = KAPOK[3]; // the fins' shadow lines
      if (h2(x, y >> 2, seed) < 0.06) c = KAPOK[3];
      p.set(x, y, c);
    }
  }
  // the crown: wide, flat-topped clumps (shade under them)
  const n = Math.max(3, Math.round(w / 12));
  for (let i = 0; i < n; i += 1) {
    const u = n > 1 ? i / (n - 1) : 0.5; const rx = w * 0.17 * (1 - 0.35 * Math.abs(u - 0.5) * 2); const ry = ch * 0.3; const lx = rx + 0.5 + (w - 2 * rx - 1) * u; const ly = ch * (0.42 + 0.3 * Math.abs(u - 0.5) * 2) + (r() - 0.5) * ch * 0.12; // (inside the picture: never cut straight)
    ell(p, lx, ly, rx, ry, (dx, dy) => { const L = -(dx * 0.5 + dy * 0.85) + (w > 30 ? (h2(Math.round(lx + dx * rx), Math.round(ly + dy * ry), seed) - 0.5) * 0.5 : 0); return L > 0.5 ? JUNGLE[1] : L > 0 ? JUNGLE[2] : L > -0.5 ? JUNGLE[3] : JUNGLE[4]; });
  }
  return p;
}
/** Elephant's ears: stalks rising from the foot, each ending in a broad heart-shaped leaf that hangs
 * from it, its tip drooping outward and down; two rounded lobes up by the stalk, a pale midrib, the
 * left half lit and the right in shade, the back leaves darker. */
function bigLeafPic(w, h, seed) {
  const p = new Pic(w, h); const r = rng(seed); const n = w < 48 ? 3 : 4;
  const order = [...Array(n).keys()].sort((a, b) => Math.abs(b - (n - 1) / 2) - Math.abs(a - (n - 1) / 2)); // the outer (back) leaves first
  const L = Math.min(w * 0.48, h * 0.6); const W = L * 0.36; // a leaf's length, stalk to tip, and its half width
  for (const i of order) {
    const u = n > 1 ? i / (n - 1) - 0.5 : 0; const back = Math.abs(u) > 0.3; const sh = back ? 1 : 0;
    const ax = w / 2 + u * w * 0.36; const ay = h * (0.08 + Math.abs(u) * 0.24) + r() * h * 0.05; // where the stalk meets the leaf, at the notch
    const ang = Math.PI / 2 - Math.sign(u) * (0.2 + Math.abs(u) * 0.8) + (r() - 0.5) * 0.1; // the midrib's way from the stalk (pi/2 straight down)
    const ca = Math.cos(ang); const sa = Math.sin(ang); const lf = 0.6 * sa - 0.8 * ca; // across the leaf toward the light (upper left)
    const sx = w / 2 + u * w * 0.06;
    for (let y = Math.ceil(ay); y < h; y += 1) { const t = (y - ay) / Math.max(1, h - ay); p.set(Math.round(ax + (sx - ax) * t ** 0.6), y, back ? JUNGLE[4] : JUNGLE[3]); } // the stalk
    // (only over the leaf's own box, inside the picture)
    const cx = [-0.3 * L, L].flatMap((s) => [-W, W].map((t) => ax + s * ca - t * sa)); const cy = [-0.3 * L, L].flatMap((s) => [-W, W].map((t) => ay + s * sa + t * ca));
    const x0 = Math.max(0, Math.floor(Math.min(...cx))); const x1 = Math.min(w - 1, Math.ceil(Math.max(...cx))); const y0 = Math.max(0, Math.floor(Math.min(...cy))); const y1 = Math.min(h - 1, Math.ceil(Math.max(...cy)));
    for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) {
      const dx = x + 0.5 - ax; const dy = y + 0.5 - ay; const s = (dx * ca + dy * sa) / L; const t = (-dx * sa + dy * ca) / W; // along the midrib, across it
      if (s < -0.3 || s > 1) continue;
      const v = (s - 0.25) / (s < 0.25 ? 0.55 : 0.75); const half = s < 0.25 ? Math.sqrt(Math.max(0, 1 - v * v)) : 1 - v * v; // two round lobes, full sides tapering to a point
      const at = Math.abs(t); if (at > half) continue;
      if (s < 0.1 && at < (0.1 - s) * 1.5) continue; // the notch between the lobes
      const lt = t * lf; // > 0: the half facing the light
      let c = lt > 0 ? JUNGLE[1 + sh] : JUNGLE[2 + sh];
      if (at > half - 0.14 && W > 5) c = lt > 0 ? JUNGLE[2 + sh] : JUNGLE[3 + sh]; // a darker rim
      if (at < 0.05 + 0.5 / W && s > 0.08 && s < 0.9) c = back ? JUNGLE[1] : JUNGLE[0]; // the midrib
      else if (W > 9 && s > 0.15 && s < 0.85) { const q = s * 5 - at * 1.6 + 2; if (Math.abs(q - Math.floor(q) - 0.5) > 0.5 - 1.2 / W) c = lt > 0 ? JUNGLE[0 + sh] : JUNGLE[1 + sh]; } // side veins, sweeping back to the midrib
      p.set(x, y, c);
    }
  }
  return p;
}
/** Vines hanging from a bough: a mossy trunk up one side, the bough reaching across the top from it,
 * green ropes with leaves along them hanging down, some longer. */
function vinePic(w, h, seed) {
  const p = new Pic(w, h); const r = rng(seed); const left = seed % 2 === 0;
  const tw = Math.max(2, Math.round(w * 0.13)); const tx = left ? Math.round(w * 0.04) : w - Math.round(w * 0.04) - tw; // the trunk
  const bh = Math.max(2, Math.round(h * 0.07)); const by = (x) => Math.round(h * 0.05 + ((left ? x : w - 1 - x) / w) * h * 0.06 + Math.sin(x / w * 4 + seed) * h * 0.012); // the bough sags a little away from the trunk
  for (let y = 0; y < h; y += 1) {
    const flare = y > h * 0.86 ? Math.round(((y - h * 0.86) / (h * 0.14)) ** 1.5 * tw * 0.7) : 0;
    for (let x = tx - flare; x < tx + tw + flare; x += 1) { const s = (x + 0.5 - tx - tw / 2) / (tw / 2 + flare); p.set(x, y, h2(x, y >> 1, seed) < 0.12 ? JUNGLE[3] : s < -0.35 ? BARKJ[0] : BARKJ[1]); }
  }
  for (let x = 0; x < w; x += 1) { const y0 = by(x); for (let k = 0; k < bh; k += 1) p.set(x, y0 + k, k === 0 ? JUNGLE[2] : k === 1 ? BARKJ[0] : BARKJ[1]); } // moss on its top
  const nl = Math.max(2, Math.round(w / 16)); // tufts of leaves along the bough, a bigger one over the trunk
  for (let i = 0; i <= nl; i += 1) {
    const lx = i === 0 ? tx + tw / 2 : (left ? i / nl : 1 - i / nl) * (w - tw) + (left ? tw : 0); const big = i === 0;
    const rx = Math.max(1.5, w * (big ? 0.16 : 0.08)); const ry = Math.max(1.2, h * (big ? 0.06 : 0.03)); const ly = by(Math.round(CLAMP(lx, 0, w - 1))) - ry * 0.3;
    ell(p, lx, ly, rx, ry, (dx, dy) => { const L = -(dx * 0.5 + dy * 0.85) + (rx > 4 ? (h2(Math.round(dx * 5), Math.round(dy * 4), seed + i) - 0.5) * 0.5 : 0); return L > 0.45 ? JUNGLE[1] : L > -0.1 ? JUNGLE[2] : JUNGLE[3]; });
  }
  const n = Math.max(3, Math.round(w / 7));
  for (let i = 0; i < n; i += 1) {
    const x0 = Math.round(((i + 0.5) / n) * w); if (x0 >= tx - 1 && x0 <= tx + tw) continue;
    const len = h * (0.4 + r() * 0.45);
    for (let y = by(x0) + bh; y < len; y += 1) {
      const x = x0 + Math.round(Math.sin(y / Math.max(4, h * 0.12) + i) * Math.max(1, w * 0.02));
      p.set(x, y, JUNGLE[3]);
      if (y % Math.max(3, Math.round(h / 14)) === 0) { p.set(x - 1, y, JUNGLE[1]); p.set(x + 1, y + 1, JUNGLE[2]); if (w > 30) p.set(x - 2, y + 1, JUNGLE[2]); }
    }
  }
  return p;
}
/** An arched root rising out of the mud and down again (tall): bark, a lit top, a dark gap under it. */
function rootPic(w, h, seed) {
  const p = new Pic(w, h); const th = Math.max(2, Math.round(w * 0.22));
  for (let x = 0; x < w; x += 1) {
    const u = (x + 0.5) / w * 2 - 1; const top = Math.round((h - th) * (1 - Math.sqrt(Math.max(0, 1 - u * u)) * 0.92) * 0.9);
    const leg = Math.abs(u) > 0.62;
    for (let y = top; y < (leg ? h : top + th); y += 1) { const k = y - top; p.set(x, y, k === 0 ? BARKJ[0] : k < th * 0.45 ? lit(BARKJ[0], -0.1) : BARKJ[1]); }
  }
  for (let x = 0; x < w; x += 1) if (h2(x, 0, seed) < 0.35) p.set(x, h - 1, MUDT[1]); // mud at its feet
  return p;
}
/** A puddle lying in the mud: a muddy rim, the sky's pale green in the water, a glint or two. */
function puddlePic(w, h, seed) {
  const p = new Pic(w, h);
  ell(p, w / 2, h / 2, w / 2, h / 2, (dx, dy) => { const e = dx * dx + dy * dy; if (e > 0.62) return dy < 0 ? MUDT[2] : MUDT[0]; return dy < -0.25 ? C('#4a6a5a') : e < 0.2 && dx < 0 ? C('#d3f9d8') : C('#7fae8c'); });
  for (let k = 0; k < Math.max(1, Math.round(w / 14)); k += 1) { const x = Math.round(w * (0.3 + 0.4 * h2(k, 0, seed))); const y = Math.round(h * 0.55); if (p.on(x, y)) { p.set(x, y, WHITE); p.set(x + 1, y, WHITE); } }
  return p;
}
/** A bank of earth along a chute: dark soil, roots poking out, ferns on its top. */
function rootWallPic(w, h, seed, o) {
  const p = new Pic(w, h); const top = o.tall ? 0 : Math.round(h * 0.2);
  for (let y = top; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const s = x / Math.max(1, w - 1); const inner = o.side < 0 ? s : 1 - s; let k = o.side > 0 ? (inner > 0.6 ? 1 : 2) : (inner > 0.6 ? 2 : 3);
    if ((y * 3 + x * 5 + seed) % 17 === 0) k = 0; // a root's end
    p.set(x, y, MUDT[CLAMP(k, 0, 3)]);
  }
  for (let x = 0; x < w; x += 1) { const len = Math.max(1, Math.round(h * 0.16 * h2(x, 2, seed))); for (let k = 0; k < len; k += 1) p.set(x, top - k, JUNGLE[(x + k) % 3 + 1]); }
  return p;
}
/** A waterfall over a cave's mouth: a mossy cliff, a white curtain of water falling, spray at its foot. */
function waterfallPic(w, h, seed) {
  const p = domePic(w, h, seed, pal('#8a9a8a', '#62705f', '#45503f', '#2e3628'));
  const fw = w * 0.42; const fx = (w - fw) / 2;
  for (let y = Math.round(h * 0.12); y < h; y += 1) for (let x = Math.round(fx); x < Math.round(fx + fw); x += 1) {
    if (!p.on(x, y) && y < h * 0.5) continue;
    const band = Math.floor((x - fx) / Math.max(1, fw / 6)) % 2; const fall = (y + band * 3 + (x * 7) % 5) % Math.max(4, Math.round(h / 8)) === 0;
    p.set(x, y, fall ? C('#a5d8ff') : band ? WHITE : C('#e7f5ff'));
  }
  for (let x = Math.round(fx - w * 0.06); x < Math.round(fx + fw + w * 0.06); x += 1) if (h2(x, 1, seed) < 0.6) for (let k = 0; k < Math.max(1, Math.round(h * 0.08)); k += 1) p.set(x, h - 1 - k, k % 2 ? C('#d0ebff') : WHITE);
  for (let x = 0; x < w; x += 1) if (h2(x, 3, seed) < 0.5) { const yt = (() => { for (let y = 0; y < h; y += 1) if (p.on(x, y)) return y; return h; })(); p.set(x, yt, JUNGLE[2]); p.set(x, yt + 1, JUNGLE[3]); }
  return p;
}
/** A vine swing between two trunks: a bough over the gap, a vine hanging in a loop. */
function vineSwingPic(w, h, seed) {
  const p = new Pic(w, h); const tw = Math.max(2, Math.round(w * 0.1));
  for (const x0 of [0, w - tw]) for (let y = 0; y < h; y += 1) for (let i = 0; i < tw; i += 1) p.set(x0 + i, y, i < tw / 2 ? KAPOK[1] : KAPOK[2]);
  const by = Math.round(h * 0.12); for (let x = 0; x < w; x += 1) for (let k = 0; k < Math.max(2, Math.round(h * 0.06)); k += 1) p.set(x, by + k, k ? BARKJ[1] : BARKJ[0]);
  const vx = Math.round(w * 0.55); const vl = Math.round(h * 0.62);
  for (let y = by; y < by + vl; y += 1) p.set(vx + Math.round(Math.sin((y - by) / vl * 2) * w * 0.05), y, JUNGLE[3]);
  for (let a = 0; a < 6.3; a += 0.15) p.set(vx + Math.round(Math.cos(a) * w * 0.05), by + vl + Math.round(Math.sin(a) * h * 0.04), JUNGLE[2]);
  for (let x = 0; x < w; x += 3) { p.set(x, by - 1, JUNGLE[2]); if (h2(x, 0, seed) < 0.5) p.set(x + 1, by - 2, JUNGLE[1]); }
  return p;
}
/** A gateway of the old temple: stepped grey stone, a dark doorway, moss on its steps. */
function templePic(w, h, seed) {
  const p = new Pic(w, h); const steps = 4; const sh = h / steps; const ST = pal('#c9c6b8', '#a19e8e', '#7a776a', '#4e4c44');
  for (let k = 0; k < steps; k += 1) {
    const half = (w / 2) * (0.45 + 0.55 * (k + 1) / steps); const y0 = Math.round(k * sh); const y1 = Math.round((k + 1) * sh);
    for (let y = y0; y < y1; y += 1) for (let x = Math.round(w / 2 - half); x < Math.round(w / 2 + half); x += 1) { const s = (x + 0.5 - w / 2) / half; let c = y === y0 ? ST[0] : s < -0.4 ? ST[1] : s < 0.5 ? ST[2] : ST[3]; if (y === y0 && h2(x, k, seed) < 0.3) c = JUNGLE[2]; p.set(x, y, c); }
  }
  const dw = w * 0.2; const dh = h * 0.42;
  for (let y = Math.round(h - dh); y < h; y += 1) for (let x = Math.round(w / 2 - dw / 2); x < Math.round(w / 2 + dw / 2); x += 1) p.set(x, y, C('#1a1612'));
  return p;
}
/** Wet rocks in the river with white water breaking round them (the rapids' way in). */
function rapidRockPic(w, h, seed) {
  const p = domePic(w, Math.round(h * 0.8), seed, pal('#9aa4a8', '#6c767c', '#4a5258', '#30363c'));
  const q = new Pic(w, h); q.stamp(p, 0, h - p.h);
  for (let x = 0; x < w; x += 1) if (h2(x, 0, seed) < 0.7) for (let k = 0; k < Math.max(1, Math.round(h * 0.18 * h2(x, 1, seed))); k += 1) q.set(x, h - 1 - k, k % 2 ? C('#d0ebff') : WHITE);
  return q;
}

// ---------- Red Rock Dunes ----------
const CACTUS = pal('#8fce7a', '#4f9a5a', '#2e704a', '#1e4e34');
const SAGE = pal('#c6d2b0', '#9aac80', '#748a62', '#52664a');
const REDROCK = pal('#f2a478', '#d97a52', '#b05a44', '#82343a', '#5a2430'); // lit to deep
const BONE = pal('#fffaf0', '#ece2cc', '#c8b898', '#8a7a62');
const STAVE = pal('#d9a066', '#a87444', '#7a5230', '#4a3420');

/** A saguaro at any size: a ribbed column, an arm or two turning up, a lit left side. */
function saguaroPic(w, h, seed) {
  const p = new Pic(w, h); const r = rng(seed); const cw = Math.max(2, Math.round(w * 0.3)); const cx = Math.round(w / 2 - cw / 2);
  const column = (x0, y0, y1, ww) => { for (let y = y0; y <= y1; y += 1) for (let i = 0; i < ww; i += 1) { if (y === y0 && ww > 2 && (i === 0 || i === ww - 1)) continue; const s = i / Math.max(1, ww - 1); p.set(x0 + i, y, s < 0.3 ? CACTUS[0] : s > 0.75 ? CACTUS[2] : ww > 4 && i % 2 ? CACTUS[2] : CACTUS[1]); } };
  column(cx, 0, h - 1, cw);
  const aw = Math.max(1, Math.round(cw * 0.75));
  const arm = (dir, at, up) => { const ax = dir < 0 ? Math.max(0, cx - Math.round(w * 0.3)) : Math.min(w - aw, cx + cw + Math.round(w * 0.3) - aw); for (let x = Math.min(ax, cx); x <= Math.max(ax + aw, cx + cw) - 1; x += 1) for (let k = 0; k < aw; k += 1) p.set(x, at + k, k === 0 ? CACTUS[1] : CACTUS[2]); column(ax, at - up, at + aw - 1, aw); };
  if (r() < 0.9) arm(-1, Math.round(h * (0.42 + r() * 0.15)), Math.round(h * (0.18 + r() * 0.12)));
  if (r() < 0.7) arm(1, Math.round(h * (0.32 + r() * 0.15)), Math.round(h * (0.14 + r() * 0.12)));
  return p;
}
/** Sagebrush: a low round bush of small grey-green clumps. */
function sagePic(w, h, seed) {
  const p = new Pic(w, h);
  ell(p, w / 2, h * 0.58, w / 2, h * 0.58, (dx, dy) => { if (dy > 0.75) return null; const n = h2(Math.round(dx * w * 0.4), Math.round(dy * h * 0.4), seed); if (dx * dx + dy * dy > 0.7 && n < 0.4) return null; const L = -(dx * 0.6 + dy * 0.8) + (n - 0.5) * 0.6; return L > 0.4 ? SAGE[0] : L > -0.1 ? SAGE[1] : L > -0.55 ? SAGE[2] : SAGE[3]; });
  for (let x = Math.round(w * 0.35); x < Math.round(w * 0.65); x += 2) p.set(x, h - 1, STAVE[3]);
  return p;
}
/** Bands of red rock: a stripe every few rows, lighter and darker (s: across, -1 to 1). */
const rockBand = (y, s, h, seed) => { const b = Math.floor((y + Math.round(h2(0, Math.floor(y / 3), seed) * 2)) / Math.max(2, Math.round(h / 10))) % 3; const k = (s < -0.35 ? 1 : s < 0.4 ? 2 : 3) + (b === 2 ? 1 : 0) - (b === 0 && s < 0.4 ? 1 : 0); return REDROCK[CLAMP(k, 0, 4)]; };
/** A hoodoo: a tall knobbly pillar of banded red rock, a darker cap stone on top. */
function hoodooPic(w, h, seed) {
  const p = new Pic(w, h); const capH = Math.max(2, Math.round(h * 0.12));
  for (let y = capH; y < h; y += 1) {
    const t = (y - capH) / Math.max(1, h - capH); const half = (w / 2) * (0.4 + 0.25 * Math.sin(t * 7 + seed) * 0.5 + 0.35 * t) ;
    for (let x = Math.round(w / 2 - half); x < Math.round(w / 2 + half); x += 1) p.set(x, y, rockBand(y, (x + 0.5 - w / 2) / half, h, seed));
  }
  for (let y = 0; y < capH; y += 1) for (let x = Math.round(w * 0.12); x < Math.round(w * 0.88); x += 1) p.set(x, y, y === 0 ? REDROCK[2] : x < w * 0.4 ? REDROCK[3] : REDROCK[4]);
  return p;
}
/** A butte far off: a wide flat-topped hill of banded red rock, steep sides, a lit left face. */
function buttePic(w, h, seed) {
  const p = new Pic(w, h); const top = Math.round(h * 0.05); const cap = w * 0.32;
  for (let y = top; y < h; y += 1) {
    const t = (y - top) / Math.max(1, h - top); const half = cap + (w / 2 - cap) * (t < 0.7 ? t * 0.25 : 0.175 + (t - 0.7) * 2.75);
    for (let x = Math.round(w / 2 - half); x < Math.round(w / 2 + half); x += 1) p.set(x, y, y === top ? REDROCK[1] : rockBand(y, (x + 0.5 - w / 2) / half, h, seed));
  }
  return p;
}
/** A small cactus (a prickly pear): flat oval pads stacked, spines as dots, a pink flower. */
function pricklyPic(w, h, seed) {
  const p = new Pic(w, h); const r = rng(seed);
  const pad = (cx, cy, rx, ry) => ell(p, cx, cy, rx, ry, (dx, dy) => { const L = -(dx * 0.6 + dy * 0.8); const c = L > 0.35 ? CACTUS[0] : L > -0.3 ? CACTUS[1] : CACTUS[2]; return w > 14 && h2(Math.round(cx + dx * rx * 1.5), Math.round(cy + dy * ry * 1.5), seed) < 0.08 ? C('#fff3bf') : c; });
  pad(w / 2, h * 0.75, w * 0.3, h * 0.25); pad(w * 0.32, h * 0.42, w * 0.22, h * 0.2); pad(w * 0.66, h * 0.36, w * 0.24, h * 0.22); pad(w * 0.5, h * 0.15, w * 0.16, h * 0.14);
  const fx = Math.round(w * 0.5 + (r() - 0.5) * 2); p.set(fx, 0, C('#f06595')); p.set(fx + 1, 0, C('#f783ac')); if (w > 16) p.set(fx, 1, C('#e64980'));
  return p;
}
/** A barrel lying on its side, its end toward you (round): staves, two iron hoops, a lit rim. */
function barrelEndPic(w, h, seed) {
  const p = new Pic(w, h);
  ell(p, w / 2, h / 2, w / 2, h / 2, (dx, dy) => { const e = Math.sqrt(dx * dx + dy * dy); if (e > 0.88) return C('#3a3f45'); if (e > 0.8) return dx + dy < 0 ? STAVE[0] : STAVE[2]; const ring = Math.abs(e - 0.45) < 0.06; const st = Math.floor((dx + 1) * 3.5) % 2; return ring ? STAVE[3] : st ? STAVE[1] : lit(STAVE[1], 0.12); });
  return p;
}
/** A cow's skull lying in the sand, its horns spread wide (low and wide). */
function skullPic(w, h, seed) {
  const p = new Pic(w, h); const sw = w * 0.3; const cx = w / 2;
  for (let x = 0; x < w; x += 1) { const u = (x + 0.5 - cx) / (w / 2); if (Math.abs(u) < 0.25) continue; const y = Math.round(h * 0.35 - Math.abs(u) ** 3 * h * 0.3); const th = Math.max(1, Math.round(h * 0.16 * (1 - Math.abs(u) * 0.6))); for (let k = 0; k < th; k += 1) p.set(x, y + k, k === 0 ? BONE[0] : BONE[2]); }
  ell(p, cx, h * 0.55, sw / 2, h * 0.45, (dx, dy) => { const L = -(dx * 0.5 + dy * 0.8); return L > 0.3 ? BONE[0] : L > -0.3 ? BONE[1] : BONE[2]; });
  for (const sx of [-1, 1]) ell(p, cx + sx * sw * 0.2, h * 0.48, Math.max(0.6, sw * 0.1), Math.max(0.6, h * 0.1), () => C('#3a2a20')); // its eyes
  ell(p, cx, h * 0.85, Math.max(0.6, sw * 0.14), Math.max(0.6, h * 0.1), () => BONE[3]);
  return p;
}
/** A chute's wall of red rock, a few px of it end on: its bands, its top lit. */
function canyonWallPic(w, h, seed, o) {
  const p = new Pic(w, h); const top = o.tall ? 0 : Math.round(h * 0.18);
  for (let y = top; y < h; y += 1) for (let x = 0; x < w; x += 1) { const s = x / Math.max(1, w - 1); const inner = o.side < 0 ? s : 1 - s; p.set(x, y, y === top ? REDROCK[0] : rockBand(y, o.side > 0 ? (inner > 0.6 ? -0.6 : 0) : (inner > 0.6 ? 0 : 0.6), h, seed)); }
  return p;
}
/** The wind's flag: a pole, a long pennant streaming out the way the wind blows (o.v 0 left, 1 right), flapping in two frames. */
function windFlagPic(w, h, seed, o) {
  const p = new Pic(w, h); const dir = o.v ? 1 : -1; const pole = Math.max(1, Math.round(w / 12)); const px = dir > 0 ? 0 : w - pole;
  for (let y = 0; y < h; y += 1) for (let i = 0; i < pole; i += 1) p.set(px + i, y, i === 0 && pole > 1 ? C('#e9ecef') : C('#5c4a3a'));
  const fh = Math.max(2, Math.round(h * 0.28)); const fl = w - pole;
  for (let i = 0; i < fl; i += 1) {
    const t = i / Math.max(1, fl - 1); const half = fh / 2 * (1 - t * 0.75); const wave = Math.round(Math.sin(t * 5 + (o.f ? 2 : 0)) * fh * 0.18 * t);
    for (let y = Math.round(fh / 2 - half); y < Math.round(fh / 2 + half); y += 1) p.set(px + (dir > 0 ? pole + i : -1 - i), Math.round(h * 0.04) + y + wave, Math.floor(t * 4) % 2 ? C('#ffffff') : C('#e03131'));
  }
  return p;
}
/** A tumbleweed: a ball of dry twigs, see-through in places (f: turned a little, the next frame). */
function weedPic(w, h, seed, o) {
  const p = new Pic(w, h); const r = rng(seed); const n = Math.max(4, Math.round(w * 0.7)); const T = pal('#e8d098', '#c8a868', '#9a7a48');
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2 + (o.f ? 0.4 : 0) + r() * 0.3; const b = a + 1.6 + r() * 1.2;
    p.line(w / 2 + Math.cos(a) * w * 0.46, h / 2 + Math.sin(a) * h * 0.46, w / 2 + Math.cos(b) * w * 0.46, h / 2 + Math.sin(b) * h * 0.46, T[i % 3]);
  }
  return p;
}
/** A slot canyon's mouth: two tall walls of banded red rock leaning together, a narrow dark slit between. */
function slotPic(w, h, seed) {
  const p = new Pic(w, h);
  for (let y = 0; y < h; y += 1) {
    const t = y / Math.max(1, h - 1); const gap = w * (0.06 + 0.18 * t);
    for (let x = 0; x < w; x += 1) { const d = Math.abs(x + 0.5 - w / 2); const edge = (w / 2) * (0.7 + 0.3 * t); if (d > edge) continue; p.set(x, y, d < gap / 2 ? C('#2a1418') : rockBand(y, x < w / 2 ? -0.5 : 0.5, h, seed)); }
  }
  return p;
}
/** A mine's way in: a timber frame (two posts, a lintel), the dark inside, rails going in. */
function minePic(w, h, seed) {
  const p = domePic(w, h, seed, [REDROCK[1], REDROCK[2], REDROCK[3], REDROCK[4]]);
  const fw = w * 0.42; const fx = Math.round((w - fw) / 2); const fy = Math.round(h * 0.3); const tw = Math.max(2, Math.round(w * 0.06));
  for (let y = fy; y < h; y += 1) for (let x = fx; x < fx + fw; x += 1) p.set(x, y, C('#1a1210'));
  for (let y = fy; y < h; y += 1) for (let i = 0; i < tw; i += 1) { p.set(fx + i, y, i ? STAVE[2] : STAVE[0]); p.set(fx + fw - tw + i, y, i ? STAVE[2] : STAVE[0]); }
  for (let x = fx - tw; x < fx + fw + tw; x += 1) for (let k = 0; k < tw; k += 1) p.set(x, fy - k, k ? STAVE[2] : STAVE[0]);
  for (const rx of [0.38, 0.62]) for (let y = Math.round(h * 0.75); y < h; y += 1) p.set(Math.round(w * (0.5 + (rx - 0.5) * (0.5 + 0.5 * (y - h * 0.75) / (h * 0.25)))), y, C('#adb5bd'));
  return p;
}
/** A railroad trestle seen end on: two bents of timbers braced in an X, a deck with its rails on top. */
function trestlePic(w, h, seed) {
  const p = new Pic(w, h); const tw = Math.max(1, Math.round(w * 0.04)); const dh = Math.max(2, Math.round(h * 0.08));
  for (let x = 0; x < w; x += 1) for (let k = 0; k < dh; k += 1) p.set(x, k, k ? STAVE[2] : STAVE[0]);
  for (const x0 of [w * 0.08, w * 0.92 - tw]) for (let y = dh; y < h; y += 1) for (let i = 0; i < tw; i += 1) p.set(x0 + i - (y / h) * w * 0.04 * (x0 < w / 2 ? 1 : -1), y, STAVE[1]);
  for (let k = 0; k < 2; k += 1) { const y0 = dh + k * (h - dh) / 2; const y1 = y0 + (h - dh) / 2; p.line(w * 0.1, y0, w * 0.9, y1, STAVE[2], tw); p.line(w * 0.9, y0, w * 0.1, y1, STAVE[2], tw); p.line(w * 0.08, y1, w * 0.92, y1, STAVE[1], tw); }
  return p;
}
/** A white heap of salt, crusted, with a little red flag on it (the salt flat's way in). */
function saltPic(w, h, seed) {
  const p = domePic(w, Math.round(h * 0.55), seed, pal('#ffffff', '#f1f3f5', '#dee2e6', '#adb5bd'));
  const q = new Pic(w, h); q.stamp(p, 0, h - p.h);
  const fx = Math.round(w * 0.55); for (let y = Math.round(h * 0.05); y < h - p.h * 0.6; y += 1) q.set(fx, y, C('#5c4a3a'));
  for (let y = 0; y < Math.max(2, Math.round(h * 0.18)); y += 1) for (let x = 1; x <= Math.max(2, Math.round(w * 0.3)) * (1 - y / Math.max(2, h * 0.18)); x += 1) q.set(fx + x, Math.round(h * 0.05) + y, C('#e03131'));
  return q;
}
/** A natural stone arch: two legs of banded red rock, a span over the gap, sky through it. */
function stoneArchPic(w, h, seed) {
  const p = new Pic(w, h); const leg = w * 0.22; const span = Math.round(h * 0.3);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const u = (x + 0.5 - w / 2) / (w / 2 - leg); const inner = Math.abs(u) < 1 && y > span * (0.6 + 0.4 * (1 - Math.sqrt(Math.max(0, 1 - u * u)))) + span * 0.4 * Math.sqrt(Math.max(0, 1 - u * u)) * 0;
    const under = Math.abs(u) < 1 && y > span + (h - span) * 0.15 * (u * u) - (h - span) * 0.15;
    if (under) continue;
    p.set(x, y, rockBand(y, x < w * 0.5 ? -0.5 : 0.5, h, seed));
  }
  return p;
}
/** A railroad crossing sign: a white X on a post, a gold band on it (the golden spike's way in). */
function crossbuckPic(w, h, seed) {
  const p = new Pic(w, h); const pole = Math.max(1, Math.round(w * 0.12)); const px = Math.round((w - pole) / 2);
  for (let y = Math.round(h * 0.2); y < h; y += 1) for (let i = 0; i < pole; i += 1) p.set(px + i, y, i ? C('#868e96') : C('#dee2e6'));
  const s = Math.max(2, Math.round(w * 0.9)); const t = Math.max(1, Math.round(w * 0.16)); const cy = Math.round(h * 0.2);
  p.line(w / 2 - s / 2, cy - s * 0.3, w / 2 + s / 2, cy + s * 0.3, WHITE, t); p.line(w / 2 - s / 2, cy + s * 0.3, w / 2 + s / 2, cy - s * 0.3, WHITE, t);
  for (let y = Math.round(h * 0.55); y < Math.round(h * 0.62); y += 1) for (let i = -1; i <= pole; i += 1) p.set(px + i, y, C('#fcc419'));
  return p;
}

// ---------- Slickrock Slide (Zion Canyon) ----------
const ZRED = pal('#f8d2ae', '#ecb088', '#db8f68', '#c4644a', '#a44e42', '#7c3638', '#542430'); // the walls' foot, light to deep
const ZCREAM = pal('#fffaea', '#f7e9ce', '#ebd6b6', '#d8bc9c', '#bf9c86', '#a07c70'); // their crown
const ZBONE = pal('#fffaea', '#ead9ba', '#c4ac90', '#8c7264');
const ZLEAF = pal('#d8ec94', '#a8d068', '#7cb054', '#548c48', '#3a6e42'); const ZGOLD = pal('#fff2a8', '#fadc74', '#eebe48', '#d09a34', '#a8702a');
const ZPINE = pal('#a2c670', '#6c9c54', '#46804a', '#2c5e42', '#1c3c36'); const ZJUNI = pal('#b8d0a0', '#86a87c', '#5e8a68', '#426c58', '#2c4e46');
/** Snow on every ledge's top (n px deep), blue on the shaded right. */
function whiten(p, n, seed = 0) {
  for (let x = 0; x < p.w; x += 1) { let y0 = 0; while (y0 < p.h && !p.on(x, y0)) y0 += 1; const k0 = Math.max(1, Math.round(n * (0.6 + 0.7 * h2(x >> 1, 3, seed)))); for (let k = 0; k < k0; k += 1) if (p.on(x, y0 + k)) p.set(x, y0 + k, x > p.w * 0.66 ? C('#d6e2f2') : WHITE); }
  return p;
}
/** Zion's red rock at a place: thin sweeping layers, lit on the left (s: across, -1 to 1). */
const zrock = (x, y, s, h, seed) => { const e = Math.max(3, Math.round(h / 9)); const b = (((y + Math.round(x * 0.25 * (h2(Math.floor(y / (e * 3)), 5, seed) - 0.5) * 2)) % e) + e) % e; const k = (s < -0.5 ? 1 : s < 0.1 ? 2 : s < 0.6 ? 3 : 4) + (b === 0 && h > 12 ? 1 : 0); return ZRED[CLAMP(k, 0, 6)]; };
/** A great wall far off: cream at the crown, red at the foot, split by joints, streaked with dark varnish; trees on its top. */
function cliffPic(w, h, seed, o) {
  const p = new Pic(w, h); const r = rng(seed); const nb = 4; const cuts = [0]; for (let i = 1; i < nb; i += 1) cuts.push(i / nb + (r() - 0.5) * 0.12); cuts.push(1);
  const tops = Array.from({ length: nb }, (_, i) => h * (0.06 + (i === 0 || i === nb - 1 ? 0.14 : 0) + r() * 0.1));
  for (let x = 0; x < w; x += 1) {
    const u = (x + 0.5) / w; let i = 0; while (i < nb - 1 && u > cuts[i + 1]) i += 1;
    const v = (u - cuts[i]) / (cuts[i + 1] - cuts[i]); const slope = Math.max(0, 0.05 - Math.min(u, 1 - u)) * 14 * h; const top = Math.round(tops[i] + (Math.abs(v - 0.5) * 2) ** 4 * h * 0.06 + slope);
    const streak = h2(Math.round(x / Math.max(1, w / 60)), 1, seed);
    for (let y = Math.max(0, top); y < h; y += 1) {
      const t = (y - tops[i]) / (h - tops[i]); const line = 0.46 + (h2(x >> 1, 2, seed) - 0.5) * 0.16 + (streak < 0.2 ? 0.14 : 0); const side = v > 0.8 ? 2 : v > 0.55 ? 1 : 0;
      let c = t < line ? ZCREAM[Math.min(5, 1 + side + (streak > 0.86 ? 1 : 0))] : ZRED[Math.min(6, 2 + side + (streak > 0.8 ? 1 : 0) + (t > 0.9 ? 1 : 0))];
      if (v > 0.97 && w > 24) c = ZRED[5];
      p.set(x, y, y === top ? ZCREAM[0] : c);
    }
    if (!o.snow && w > 16 && h2(x, 7, seed) < 0.3) for (let k = 1; k <= Math.max(1, Math.round(h * 0.035)); k += 1) p.set(x, top - k, ZPINE[k % 2 ? 3 : 2]);
  }
  return o.snow ? whiten(p, h * 0.05, seed) : p;
}
/** A goblin rock: a fat round cap on a waist, two sleepy eyes that look at the piste (as on the sled hill). */
function goblinPic(w, h, seed, o) {
  const p = new Pic(w, h); const cap = h * 0.5;
  for (let y = Math.round(cap * 0.7); y < h; y += 1) { const t = (y - cap * 0.7) / (h - cap * 0.7); const half = w * (0.25 + 0.16 * t * t + 0.03 * Math.sin(t * 9 + seed)); for (let x = Math.round(w / 2 - half); x < Math.round(w / 2 + half); x += 1) p.set(x, y, zrock(x, y, (x + 0.5 - w / 2) / half + 0.25, h, seed)); }
  ell(p, w / 2, cap / 2, w / 2, cap / 2, (dx, dy) => { const L = -(dx * 0.6 + dy * 0.85); return L > 0.62 ? ZRED[0] : L > 0.2 ? ZRED[1] : L > -0.3 ? ZRED[2] : L > -0.7 ? ZRED[3] : ZRED[5]; });
  if (w > 9) {
    const e = Math.max(1.2, w * 0.13); const ey = cap * 0.56;
    for (const sx of [-1, 1]) { ell(p, w / 2 + sx * w * 0.19, ey, e, e, (dx, dy) => (dy < (o.v % 2 && sx > 0 ? 0.1 : -0.25) ? ZRED[4] : C('#fffaea'))); if (w > 14) p.rect(Math.round(w / 2 + sx * w * 0.19 - e * 0.3), Math.round(ey), Math.max(1, Math.round(e * 0.7)), Math.max(1, Math.round(e * 0.7)), C('#2a1a26')); }
    const mw = Math.max(1, Math.round(w * 0.12)); p.rect(Math.round(w / 2 - mw), Math.round(cap * 1.12), mw * 2, Math.max(1, Math.round(h * 0.03)), C('#542430'));
  }
  return o.snow ? whiten(p, h * 0.08, seed) : p;
}
/** A cairn: flat stones stacked, each a little smaller, the top one crooked. */
function cairnPic(w, h, seed, o) {
  const p = new Pic(w, h); const n = h > 12 ? 5 : 3; let y1 = h;
  for (let i = 0; i < n; i += 1) { const sh = (h * (1.25 - i * 0.12)) / n; const y0 = i === n - 1 ? 0 : y1 - sh * 0.92; const sw = w * (1 - i * 0.15) * (0.92 + h2(i, 1, seed) * 0.08); const cx = w / 2 + (h2(i, 2, seed) - 0.5) * w * 0.14; const T = i % 2 ? ZCREAM : ZRED; ell(p, cx, (y0 + y1) / 2, sw / 2, (y1 - y0) / 2, (dx, dy) => { const L = -(dx * 0.4 + dy * 0.9); return L > 0.45 ? T[1] : L > -0.1 ? T[2] : L > -0.6 ? T[3] : T[5]; }); y1 = y0 + (y1 - y0) * 0.1; }
  return o.snow ? whiten(p, h * 0.07, seed) : p;
}
/** Dinosaur bones poking out of the ground: a cage of ribs, a great leg bone with knobbly ends lying before it (low and wide). */
function dinoBonePic(w, h, seed, o) {
  const p = new Pic(w, h); const th = Math.max(1, Math.round(w / 16)); const n = w > 14 ? 4 : 3;
  for (let i = 0; i < n; i += 1) { const x0 = w * (0.16 + (i / (n - 1)) * 0.5); const top = h * (i === 0 ? 0.2 : i === n - 1 ? 0.16 : 0.02); const m = Math.ceil(h * 2); for (let k = 0; k <= m; k += 1) { const t = k / m; const x = x0 + w * 0.2 * (1 - t) ** 2.2; const y = top + (h - top) * t ** 1.5; for (let j = 0; j < th; j += 1) p.set(Math.round(x) + j, Math.round(y), j === 0 ? ZBONE[0] : j === th - 1 ? ZBONE[3] : ZBONE[1]); } }
  const y0 = Math.round(h * 0.66); const bh = Math.max(2, Math.round(h * 0.22));
  for (let x = Math.round(w * 0.1); x < w * 0.9; x += 1) for (let k = 0; k < bh; k += 1) p.set(x, y0 + k, k === 0 ? ZBONE[0] : k > bh * 0.7 ? ZBONE[2] : ZBONE[1]);
  for (const cx of [0.08, 0.92]) for (const cy of [0.64, 0.86]) ell(p, w * cx, h * cy, w * 0.085, h * 0.16, (dx, dy) => { const L = -(dx * 0.6 + dy * 0.8); return L > 0.2 ? ZBONE[0] : L > -0.5 ? ZBONE[1] : ZBONE[2]; });
  return o.snow ? whiten(p, 1, seed) : p;
}
/**
 * A wall of the Narrows, a few px of it end on: red rock scooped by the river into waves, pale at each
 * wave's lip, wet and dark at its foot. o.garden: a hanging garden of ferns whose drips fall (o.f: the
 * frame); o.bloom: red and yellow flowers on it.
 */
function narrowsWallPic(w, h, seed, o) {
  const p = new Pic(w, h); const top = o.tall ? 0 : Math.round(h * 0.07); const wv = Math.max(4, h / 5);
  for (let y = top; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const s = x / Math.max(1, w - 1); const inner = o.side < 0 ? s : 1 - s; const q = ((((y + inner * wv * 0.16 + (h2(seed, 6, 1) - 0.5) * wv * 0.3) % wv) + wv) % wv) / wv; // where in its wave: 0 the lip, then the hollow
    let k = (o.side > 0 ? 2 : 3) + (q < 0.14 ? -1 : q > 0.42 && q < 0.86 ? 1 : 0) + (inner < 0.3 ? 1 : 0); if (y > h * 0.88) k += 1;
    p.set(x, y, y === top || (y === top + 1 && h > 24) ? ZCREAM[1] : y < h * 0.16 ? ZCREAM[CLAMP(k, 1, 5)] : ZRED[CLAMP(k, 0, 6)]);
  }
  if (o.snow) whiten(p, h / 22, seed);
  if (o.garden || o.bloom) {
    const y0 = h * 0.34; const n = Math.max(3, Math.round(w * 0.9));
    for (let i = 0; i < n; i += 1) { const x = Math.round((i / Math.max(1, n - 1)) * (w - 1)); const len = Math.round(h * (0.1 + 0.14 * h2(i, 4, seed)) * (1 - Math.abs(i / n - 0.5) * 0.7)); for (let k = -Math.round(h * 0.03); k < len; k += 1) p.set(x + (k > len * 0.6 ? (i % 2 ? 1 : -1) : 0), Math.round(y0 + k), o.snow ? (k > len * 0.7 ? C('#ffffff') : C('#a5d8ff')) : ZLEAF[k > len * 0.7 ? 1 : (i + k) % 3 ? 3 : 2]); }
    if (o.bloom && !o.snow) for (let i = 0; i < Math.max(3, Math.round(w / 2.5)); i += 1) { const u = Math.max(1, Math.round(w / 12)); p.rect(Math.round(h2(i, 8, seed) * (w - u)), Math.round(y0 + h * 0.16 * h2(i, 9, seed)), u, u, C(i % 3 ? '#ff5a3c' : '#ffd43b')); }
    if (o.garden) for (let i = 0; i < 3; i += 1) { const x = Math.round(w * (0.2 + i * 0.3)); const y = Math.round(h * (0.56 + ((i * 0.37 + (o.f ? 0.5 : 0)) % 1) * 0.36)); for (let k = 0; k < Math.max(1, Math.round(h / 28)); k += 1) p.set(x, y + k, C('#d8f4f0')); }
  }
  return p;
}
/** Where the Narrows begin: a natural arch of red and cream rock from wall to wall, ferns hanging from it, the sky through it. */
function narrowsArchPic(w, h, seed, o) {
  const p = new Pic(w, h); const leg = Math.max(2, Math.round(w * 0.065)); const mid = w / 2;
  for (let x = 0; x < w; x += 1) {
    const u = (x + 0.5 - mid) / (mid - leg); const top = Math.round(h * (0.08 + 0.1 * u * u + 0.05 * (h2(x >> 3, 1, seed) - 0.5) + (Math.abs(u) > 0.93 ? -0.04 : 0)));
    const under = Math.abs(u) >= 1 ? h : Math.round(h * (0.36 + 0.5 * (1 - Math.sqrt(1 - Math.abs(u) ** 2.6)) + 0.02 * Math.sin(x / Math.max(2, w / 30))));
    for (let y = Math.max(0, top); y < under; y += 1) { const c = y < h * 0.2 ? ZCREAM[CLAMP(1 + (u > 0.3 ? 1 : 0) + ((y - top) % Math.max(3, Math.round(h / 16)) === 0 ? 1 : 0), 0, 5)] : zrock(x, y, u * 0.8, h * 0.5, seed); p.set(x, y, y === top ? ZCREAM[0] : y >= under - Math.max(1, h / 40) && Math.abs(u) < 1 ? ZRED[6] : c); }
    if (Math.abs(u) < 0.9 && w > 20 && h2(x, 5, seed) < 0.6) { const n = Math.round(h * (0.03 + 0.07 * h2(x, 6, seed))); for (let k = 0; k < n; k += 1) p.set(x, under + k, o.snow ? C(k % 2 ? '#dff3ff' : '#a5d8ff') : ZLEAF[k === n - 1 ? 1 : 2 + (x % 2)]); if (!o.snow && h2(x, 9, seed) < 0.12) p.set(x, under + n, C('#ff5a3c')); }
  }
  return o.snow ? whiten(p, h * 0.03, seed) : p;
}
/** A slab of red rock, end on: a chute's side. */
function redWallPic(w, h, seed, o) {
  const p = new Pic(w, h); const top = o.tall ? 0 : Math.round(h * 0.18);
  for (let y = top; y < h; y += 1) for (let x = 0; x < w; x += 1) { const s = x / Math.max(1, w - 1); const inner = o.side < 0 ? s : 1 - s; p.set(x, y, y === top ? ZRED[0] : zrock(x, y, o.side > 0 ? (inner > 0.6 ? -0.6 : 0) : (inner > 0.6 ? 0.3 : 0.8), h, seed)); }
  return o.snow ? whiten(p, h / 14, seed) : p;
}
/** The Narrows' way in: two tall walls that lean together, cream above and red below, blue-green river coming out of the slit. */
function narrowsMouthPic(w, h, seed, o) {
  const p = new Pic(w, h);
  for (let y = 0; y < h; y += 1) {
    const t = y / Math.max(1, h - 1); const bend = Math.sin(t * 7 + 1) * w * 0.035; const gap = w * (0.05 + 0.16 * t);
    for (let x = 0; x < w; x += 1) {
      const d = x + 0.5 - w / 2 - bend; const edge = (w / 2) * (0.66 + 0.34 * t); if (Math.abs(x + 0.5 - w / 2) > edge || (y < h * 0.05 * h2(x >> 2, 1, seed) * 2)) continue;
      const a = Math.abs(d); let c = t < 0.3 + (h2(x >> 1, 2, seed) - 0.5) * 0.12 ? ZCREAM[d < 0 ? 2 : 3] : zrock(x, y, d < 0 ? -0.2 : 0.4, h, seed);
      if (a < gap / 2) c = t > 0.86 ? C(a < gap * 0.2 ? '#7accc0' : '#2f8e98') : C(t < 0.5 ? '#6e2e34' : '#2c1428'); else if (a < gap / 2 + Math.max(1, w / 28)) c = d < 0 ? ZRED[4] : ZRED[0];
      p.set(x, y, c);
    }
  }
  return o.snow ? whiten(p, h * 0.04, seed) : p;
}
/** A dome of slickrock, its old dune layers sweeping over it, a painted white bike dash on it. */
function slickDomePic(w, h, seed, o) {
  const p = new Pic(w, h); const T = pal('#fce6cc', '#f5d0b0', '#ebb692', '#dc9a78', '#c47a60', '#a45a4c');
  ell(p, w / 2, h, w / 2, h, (dx, dy) => { const L = -(dx * 0.6 + (dy + 0.5) * 0.9); const line = w > 9 && (((dy * h + dx * dx * h * 0.7 + dx * 3) % 4) + 4) % 4 < 1; return T[CLAMP((L > 0.45 ? 0 : L > 0 ? 2 : L > -0.45 ? 3 : 4) + (line ? 1 : 0), 0, 5)]; });
  if (w > 12) p.rect(Math.round(w * 0.42), Math.round(h * 0.4), Math.max(2, Math.round(w * 0.16)), Math.max(1, Math.round(h * 0.07)), WHITE);
  return o.snow ? whiten(p, h * 0.1, seed) : p;
}
/** The footbridge over the Virgin River, end on: two stone piers, big timber beams, a rail each side, the river under it. */
function footbridgePic(w, h, seed) {
  const p = new Pic(w, h); const W5 = pal('#f0d8ac', '#dcb888', '#c09468', '#9e7050', '#573a36'); const dk = Math.round(h * 0.56);
  for (let y = Math.round(h * 0.8); y < h; y += 1) for (let x = Math.round(w * 0.1); x < w * 0.9; x += 1) p.set(x, y, C(h2(x >> 2, y, seed) < 0.16 ? '#b4e6da' : y % 3 ? '#2f8e98' : '#4cacaa'));
  for (const x0 of [0, w * 0.82]) for (let y = dk; y < h; y += 1) for (let x = 0; x < w * 0.18; x += 1) p.set(x0 + x, y, h2(Math.floor((x + (Math.floor(y / 4) % 2) * 2) / 5), y >> 2, seed) < 0.5 ? C('#c69474') : C('#a8765e'));
  for (let x = 0; x < w; x += 1) for (let k = 0; k < Math.max(2, h * 0.14); k += 1) p.set(x, dk + k, k === 0 ? W5[0] : k < h * 0.08 ? W5[2] : W5[4]);
  const t = Math.max(1, Math.round(w / 26));
  for (const [a, b] of [[0.02, 0.24], [0.76, 0.98]]) { for (const x0 of [a, b]) for (let y = Math.round(h * 0.04); y < dk; y += 1) for (let i = 0; i < t * 1.5; i += 1) p.set(w * x0 + i - (x0 > 0.9 ? t : 0), y, i ? W5[3] : W5[1]); for (const v of [0.12, 0.32]) for (let x = Math.round(w * a); x < w * b; x += 1) for (let k = 0; k < t; k += 1) p.set(x, h * v + k, k ? W5[3] : W5[0]); }
  return p;
}
/** An Emerald Pool: water falling over a red lip hung with ferns, into a green pool. */
function emeraldPic(w, h, seed, o) {
  const p = new Pic(w, h); const lip = Math.round(h * 0.22);
  for (let y = 0; y < h * 0.86; y += 1) for (let x = 0; x < w; x += 1) { const u = (x + 0.5 - w / 2) / (w / 2); if (y < h * 0.12 * u * u) continue; p.set(x, y, y > lip && Math.abs(u) < 0.75 ? C(y < lip * 1.5 ? '#542430' : '#7c3638') : zrock(x, y, u, h, seed)); }
  for (let x = Math.round(w * 0.16); x < w * 0.84; x += 1) { if (h2(x, 2, seed) < 0.55) { const n = h * (0.05 + 0.1 * h2(x, 3, seed)); for (let k = 0; k < n; k += 1) p.set(x, lip + k, o.snow ? C('#dff3ff') : ZLEAF[1 + (x % 3)]); } }
  for (let x = Math.round(w * 0.4); x < w * 0.62; x += 1) for (let y = lip - 1; y < h * 0.84; y += 1) if (h2(x, y >> 1, seed) < 0.72) p.set(x, y, C(h2(x, 1, seed) < 0.5 ? '#ffffff' : '#b4e6da'));
  ell(p, w / 2, h * 0.86, w / 2, h * 0.14, (dx, dy) => (Math.hypot(dx + 0.05, dy + 0.4) < 0.4 ? C('#d8f4e4') : dy < -0.5 ? C('#1f7a5a') : (Math.round(dy * 5) + 9) % 2 ? C('#38b27c') : C('#2a9668')));
  return o.snow ? whiten(p, h * 0.05, seed) : p;
}
/** Angels Landing: a tall thin fin of rock, a zigzag of trail up it, the chain on its posts. */
function finPic(w, h, seed, o) {
  const p = new Pic(w, h);
  for (let y = 0; y < h; y += 1) { const t = y / h; const half = (w / 2) * (0.2 + 0.8 * t ** 0.8) * (0.94 + 0.06 * Math.sin(y * 0.8 + seed)); for (let x = Math.round(w / 2 - half); x < Math.round(w / 2 + half); x += 1) { const s = (x + 0.5 - w / 2) / half; p.set(x, y, t < 0.36 + (h2(x, 1, seed) - 0.5) * 0.14 ? ZCREAM[s < -0.3 ? 1 : s < 0.4 ? 2 : 4] : zrock(x, y, s, h, seed)); } }
  if (w > 9) for (let i = 0; i < 4; i += 1) { const y = h * (0.9 - i * 0.2); const a = w * (0.5 - 0.3 * (0.95 - i * 0.2)); const b = w - a; p.line(i % 2 ? a : b, y, i % 2 ? b : a, y - h * 0.18, ZCREAM[0], Math.max(1, Math.round(w / 16))); }
  return o.snow ? whiten(p, h * 0.04, seed) : p;
}
/** A slab of stone standing on end with a dinosaur's three-toed footprint in it. */
function trackSlabPic(w, h, seed, o) {
  const p = new Pic(w, h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const top = h * (0.05 + 0.1 * h2(Math.floor(x / Math.max(2, w / 5)), 1, seed)); const half = (w / 2) * (0.86 + 0.14 * (y / h)); if (y < top || Math.abs(x + 0.5 - w / 2) > half) continue; p.set(x, y, x < w * 0.12 || y < top + 1.5 ? ZRED[0] : x > w * 0.86 ? ZRED[4] : h2(x >> 1, y >> 1, seed) < 0.1 ? ZRED[3] : ZRED[2]); }
  const cx = w / 2; const cy = h * 0.6; const d = C('#692c36'); const th = Math.max(1, Math.round(w * 0.15));
  for (const [ax, ay] of [[-0.33, -0.17], [0, -0.36], [0.33, -0.17]]) { p.line(cx - th / 2, cy, cx - th / 2 + ax * w * 0.7, cy + ay * h * 0.7, d, th); if (th > 1) p.line(cx - th / 4, cy, cx - th / 4 + ax * w, cy + ay * h, d, Math.ceil(th / 2)); }
  ell(p, cx, cy + th * 0.4, th * 1.05, th * 1.15, () => d);
  return o.snow ? whiten(p, h * 0.05, seed) : p;
}

/** A kapok's stump on its buttress roots (the fallen kapok bridge's way in). */
/** A big kapok's stump, cut flat (the log bridge's ends): a broad pale trunk on flaring buttress fins,
 * its cut face an ellipse of pale wood with rings and a dark rim of bark. */
function kapokStump(w, h, seed) {
  const p = new Pic(w, h); const cx = w / 2; const tw = w * 0.56; const ry = Math.max(1, Math.round(tw * 0.22)); const fy = h * 0.55;
  for (let y = ry; y < h; y += 1) {
    const half = tw / 2 + (y > fy ? ((y - fy) / (h - fy)) ** 1.6 * (w / 2 - tw / 2) : 0);
    for (let x = Math.round(cx - half); x < Math.round(cx + half); x += 1) {
      const s = (x + 0.5 - cx) / half; let c = s < -0.3 ? KAPOK[0] : s < 0.35 ? KAPOK[1] : KAPOK[2];
      if (y > fy && half > tw / 2 + 1 && Math.abs(Math.abs(s) - 0.6) < 0.09) c = KAPOK[3]; // the fins' shadow lines
      if (h2(x, y >> 2, seed) < 0.06) c = KAPOK[3];
      p.set(x, y, c);
    }
  }
  ell(p, cx, ry, tw / 2, ry, (dx, dy) => { const e = Math.sqrt(dx * dx + dy * dy); if (e > 0.82) return KAPOK[2]; return tw > 10 && Math.abs(((e * 3.2) % 1) - 0.5) < 0.14 ? C('#c8a878') : C('#e9d8b4'); }); // the cut face
  return p;
}
/** A cane post in a chute (the tunnels' posts to weave round). */
function saguaroLess(w, h) { const p = new Pic(w, h); const tw = Math.max(2, Math.round(w * 0.4)); const x0 = Math.round((w - tw) / 2); for (let y = 0; y < h; y += 1) for (let i = 0; i < tw; i += 1) p.set(x0 + i, y, y % Math.max(4, Math.round(h / 5)) === 0 ? JUNGLE[4] : i < tw / 2 ? JUNGLE[1] : JUNGLE[3]); return p; }
/** A weathered fence post (the slot canyon's posts). */
function fencePost(w, h) { const p = new Pic(w, h); const tw = Math.max(2, Math.round(w * 0.45)); const x0 = Math.round((w - tw) / 2); for (let y = 0; y < h; y += 1) for (let i = 0; i < tw; i += 1) p.set(x0 + i, y, y === 0 ? STAVE[0] : i < tw / 2 ? STAVE[1] : STAVE[2]); return p; }

// ---------- Shave Ice Mountain (the Florida Keys) ----------
const SHAVE = pal('#ffffff', '#ecfaff', '#cfeef8', '#a2d4e8', '#74aed0'); // shave ice, lit to deep
const LIMEP = pal('#eaffa8', '#b4e052', '#7cb83a', '#4a8a2e', '#2a5e30'); // key lime
const PULP = pal('#fbffe0', '#e2f4a0', '#bcdc68');
const HIBI = pal('#ffb8cc', '#f8608c', '#d83a72', '#a0285e', '#6a1e4c');
const ORNG = pal('#ffe08a', '#ffb23e', '#f8842a', '#c8582c', '#8a3a30');
const SYRUPS = [LIMEP, HIBI, ORNG];
const SILVER = pal('#ffffff', '#e2e8f4', '#b0bcd4', '#7a88aa', '#4a547c');
const WAFER = pal('#ffe2a4', '#f0b868', '#cc8a48', '#96583a', '#643a30');
const STICK = pal('#f6dcae', '#d2a46c', '#94643e');

/** A drinking straw stuck in the ice: striped slantwise, a bend at the top on the tall ones (its short end open). */
function strawPic(w, h, seed, o = {}) {
  const p = new Pic(w, h); const T = [HIBI, LIMEP, ORNG][(o.v || 0) % 3];
  const tw = Math.max(2, Math.round(o.straight ? w * 0.7 : w * 0.34)); const ry = Math.max(1, Math.round(tw * 0.22)); const st = Math.max(3, tw * 1.1);
  const tone = (u, along) => { const on = ((((along + u * tw * 0.7) / st) % 1) + 1) % 1 < 0.5; const k = u < 0.2 ? 0 : u < 0.6 ? 1 : u < 0.85 ? 2 : 3; return on ? T[k] : k === 0 ? WHITE : [SHAVE[0], SHAVE[1], SILVER[1], SILVER[2]][k]; };
  const flip = (o.v || 0) % 2 === 1; const X = (x) => (flip ? w - 1 - x : x);
  if (o.straight) {
    const x0 = Math.round((w - tw) / 2);
    for (let y = ry; y < h; y += 1) for (let i = 0; i < tw; i += 1) p.set(x0 + i, y, tone(i / Math.max(1, tw - 1), y));
    ell(p, w / 2, ry, tw / 2, ry, (dx, dy) => (dx * dx + dy * dy > 0.55 ? SILVER[1] : T[4]));
    return p;
  }
  const x0 = Math.round(w * 0.06); const bend = Math.round(h * 0.2);
  for (let y = bend; y < h; y += 1) for (let i = 0; i < tw; i += 1) p.set(X(x0 + i), y, tone((flip ? tw - 1 - i : i) / Math.max(1, tw - 1), y));
  // the bendy part: ridges closing round the corner, then the short end leaning up and out
  const cx = x0 + tw / 2; const ex = w - 1 - tw * 0.4; const ey = ry + tw * 0.35; const n = Math.max(4, Math.ceil(Math.hypot(ex - cx, bend - ey) * 2));
  for (let i = 0; i <= n; i += 1) {
    const t = i / n; const mx = cx + (ex - cx) * t; const my = bend + (ey - bend) * Math.sin(t * Math.PI / 2) ** 0.9;
    for (let k = 0; k < tw; k += 1) { const s = (k + 0.5) / tw - 0.5; const px = mx + s * tw * (0.85 - t * 0.5); const py = my + s * tw * (0.35 + t * 0.6); p.set(X(px), py, t < 0.42 && tw > 3 && Math.floor(t * 18) % 2 ? SILVER[2] : tone(0.5 + s * (flip ? -1 : 1), -t * h * 0.3)); }
  }
  if (tw > 2) ell(p, X(ex + tw * 0.12), ey, Math.max(1, tw * 0.3), Math.max(1, tw * 0.46), (dx, dy) => (dx * dx + dy * dy > 0.5 ? SILVER[1] : T[4]));
  return p;
}
/** A paper umbrella, its stick in the ice: ribs, a painted ring and a flower on its paper, light coming through the left side. */
function parasolPic(w, h, seed, o = {}) {
  const p = new Pic(w, h); const T = [HIBI, ORNG, LIMEP][(o.v || 0) % 3]; const D = [ORNG, LIMEP, HIBI][(o.v || 0) % 3];
  const ch = Math.round(h * 0.42); const sw = Math.max(1, Math.round(w * 0.045)); const n = w > 20 ? 8 : 4;
  for (let y = Math.round(h * 0.1); y < h; y += 1) for (let i = 0; i < sw; i += 1) p.set(w / 2 - sw / 2 + i, y, i === 0 ? STICK[0] : STICK[1 + (i > sw / 2 ? 1 : 0)]);
  for (let y = 0; y < ch; y += 1) {
    const t = (y + 1) / ch; const half = (w / 2) * Math.min(1, t ** 0.72);
    for (let x = Math.floor(w / 2 - half); x < Math.ceil(w / 2 + half); x += 1) {
      const u = (x + 0.5 - w / 2) / Math.max(0.5, half); if (Math.abs(u) > 1) continue;
      const seg = (Math.asin(CLAMP(u, -1, 1)) / Math.PI + 0.5) * n; const f = seg - Math.floor(seg);
      // the rim hangs in scallops between the ribs
      if (y > ch - 1 - Math.round(ch * 0.16 * (4 * f * (1 - f) < 0.6 ? 0 : 1)) && y === ch - 1 && w > 12) continue;
      const L = -u * 0.7 - t * 0.35 + (f < 0.5 ? 0.12 : -0.1);
      let c = L > 0.2 ? T[0] : L > -0.35 ? T[1] : L > -0.75 ? T[2] : T[3];
      if (t > 0.6 && t < 0.74) c = L > -0.35 ? D[0] : D[1]; // the painted ring
      if (w > 24 && Math.floor(seg) % 2 === 0 && Math.hypot((f - 0.5) * 2.4, (t - 0.42) * 7) < 0.8) c = L > -0.3 ? WHITE : T[0]; // petals
      if (w > 16 && f < 0.08) c = T[3];
      if (y === ch - 1 || t > 0.95) c = T[3];
      p.set(x, y, c);
    }
  }
  p.rect(Math.round(w / 2 - sw), 0, sw * 2, Math.max(1, Math.round(h * 0.04)), D[1]);
  return p;
}
/** A round of key lime stood on edge in the ice: green rind, white pith, eight wedges of pale pulp with a shine. */
function limeSlicePic(w, h, seed) {
  const p = new Pic(w, h); const R = w / 2; const cy = Math.max(R, h * 0.62);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const dx = (x + 0.5 - R) / R; const dy = (y + 0.5 - cy) / cy; const d = Math.hypot(dx, dy); if (d > 1) continue;
    const L = -(dx * 0.6 + dy * 0.8); let c;
    if (d > 0.88) c = L > 0.3 ? LIMEP[1] : L > -0.3 ? LIMEP[2] : LIMEP[3];
    else if (d > 0.78) c = L > -0.2 ? PULP[0] : PULP[1];
    else { const a = (Math.atan2(dy, dx) / Math.PI) * 4 + 0.5 + 8; const f = Math.abs((a % 1) - 0.5); c = d < 0.12 || (f > 0.5 - 0.07 / Math.max(0.2, d)) ? PULP[0] : L > 0.25 ? PULP[1] : h2(Math.floor(a), Math.round(d * 6), seed) < 0.3 ? LIMEP[1] : PULP[2]; if (w > 20 && f > 0.1 && f < 0.17 && d > 0.35 && d < 0.6 && L > 0.1) c = WHITE; }
    p.set(x, y, c);
  }
  return p;
}
/** A big silver spoon stood up in the ice by its handle, the sky in its bowl. */
function spoonPic(w, h, seed) {
  const p = new Pic(w, h); const bh = h * 0.42; const hw = Math.max(1, w * 0.1);
  for (let y = Math.round(bh * 0.9); y < h; y += 1) { const t = (y - bh) / (h - bh); const half = hw * (0.8 + t * 0.9); for (let x = Math.round(w / 2 - half); x < Math.round(w / 2 + half); x += 1) { const u = (x + 0.5 - w / 2) / half; p.set(x, y, u < -0.45 ? SILVER[0] : u < 0.2 ? SILVER[1] : u < 0.65 ? SILVER[2] : SILVER[3]); } }
  ell(p, w / 2, bh / 2, w / 2, bh / 2, (dx, dy) => {
    const d = Math.hypot(dx, dy); if (d > 0.84) return dx + dy < -0.2 ? SILVER[0] : dx + dy < 0.5 ? SILVER[2] : SILVER[3];
    const s = -(dx * 0.5 + dy * 0.85); if (w > 12 && Math.hypot(dx + 0.34, dy + 0.42) < 0.2) return WHITE;
    return s > 0.3 ? C('#8ed4f0') : s > 0 ? C('#c4ecf6') : s > -0.45 ? SILVER[1] : SILVER[2]; // the sky, the sea's line, the ice
  });
  return p;
}
/** Syrup poured over a dome of ice: how far down it has run at u across (0 the top, 1 the foot). */
const drip = (u, seed, n = 9) => { const k = Math.floor((u + 1) * n); return 0.3 + 0.38 * h2(k, 3, seed) + 0.1 * Math.cos((((u + 1) * n) % 1 - 0.5) * Math.PI); };
/** A scoop of shave ice as big as a hill, far off: crumbly ice, one syrup running down it, a cherry on top. */
function scoopPic(w, h, seed, o = {}) {
  const p = new Pic(w, h); const T = SYRUPS[(o.v ?? 0) % 3]; const top = Math.round(h * 0.16); const H = h - top;
  for (let y = top; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const u = (x + 0.5 - w / 2) / (w / 2); const v = (y + 0.5 - top) / H; const edge = Math.sqrt(Math.max(0, 1 - (1 - v) ** 2));
    if (Math.abs(u) > edge + (w > 24 ? (h2(0, y >> 1, seed) - 0.5) * 0.05 : 0)) continue;
    const s = u / Math.max(0.2, edge); const g = h2(x >> 1, y >> 1, seed); const L = -(s * 0.65 + (v - 0.45) * 0.7) + (g - 0.5) * 0.35;
    const syr = v < drip(s, seed);
    const R = syr ? T : SHAVE; let c = L > 0.42 ? R[0] : L > -0.05 ? R[1] : L > -0.45 ? R[2] : R[3];
    if (syr && v > drip(s, seed) - 0.05) c = L > 0 ? T[2] : T[3];
    p.set(x, y, c);
  }
  p.stamp(cherryPic(Math.max(2, Math.round(w * 0.14)), Math.max(3, Math.round(h * 0.24)), seed), w / 2 - w * 0.07, 0);
  return p;
}
/** A cherry: round and glossy, its stem bent over (in the way: round). */
function cherryPic(w, h, seed) {
  const p = new Pic(w, h); const R = pal('#ffa8a8', '#f4445c', '#c81e4a', '#8a163e'); const bh = Math.min(h * 0.72, w); const y0 = h - bh;
  ell(p, w / 2, y0 + bh / 2, w / 2, bh / 2, (dx, dy) => { const L = -(dx * 0.6 + dy * 0.8); if (w > 7 && Math.hypot(dx + 0.36, dy + 0.42) < 0.22) return WHITE; return L > 0.5 ? R[0] : L > -0.15 ? R[1] : L > -0.6 ? R[2] : R[3]; });
  const n = Math.max(3, Math.round(h)); for (let i = 0; i <= n; i += 1) { const t = i / n; const x = w * (0.5 + 0.3 * Math.sin(t * 1.5)); const y = (y0 + bh * 0.14) * (1 - t); p.set(x, y, t > 0.8 ? LIMEP[2] : LIMEP[3]); if (w > 14) p.set(x + 1, y, LIMEP[4]); }
  return p;
}
/** A wedge of lime lying on its rind, its cut side toward you (in the way: low and wide). */
function limeWedgePic(w, h, seed) {
  const p = new Pic(w, h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const dx = (x + 0.5 - w / 2) / (w / 2); const dy = (y + 0.5) / h; const d = Math.hypot(dx, dy); if (d > 1) continue;
    const L = -dx * 0.8 + (1 - dy) * 0.4; let c;
    if (d > 0.86) c = L > 0.35 ? LIMEP[1] : L > -0.3 ? LIMEP[2] : LIMEP[3]; else if (d > 0.74 || dy < 0.1) c = L > 0 ? PULP[0] : PULP[1];
    else { const a = (Math.atan2(dy, dx) / Math.PI) * 4; const f = Math.abs((a % 1) - 0.5); c = f > 0.42 ? PULP[0] : L > 0.35 ? PULP[1] : L > -0.3 ? PULP[2] : LIMEP[1]; if (w > 24 && f > 0.12 && f < 0.2 && d > 0.4 && d < 0.6) c = WHITE; }
    p.set(x, y, c);
  }
  return p;
}
/** An ice cube standing on a corner: a lit top, two sides, a shine, a bubble (in the way: tall and square). */
function iceCubePic(w, h, seed) {
  const p = new Pic(w, h); const I = pal('#ffffff', '#d4f4ff', '#8cd4f0', '#4c9cd0', '#2c62a0'); const q = h * 0.28;
  for (let x = 0; x < w; x += 1) {
    const u = Math.abs(x + 0.5 - w / 2) / (w / 2); const yt = q * (1 - (1 - u)); const t0 = Math.round(q * u); const t1 = Math.round(q * (2 - u)); const y1 = Math.round(h - q * 0.6 * u);
    for (let y = Math.min(t0, Math.round(yt)); y < y1; y += 1) {
      const left = x < w / 2; let c = y < t1 ? I[0] : left ? I[1] : I[2];
      if (y >= t1 && w > 9) { const b = x === 0 || x === w - 1 || y >= y1 - 1; if (Math.abs(x + 0.5 - w / 2) < Math.max(0.6, w * 0.035) || y === t1) c = I[0]; else if (b) c = left ? I[2] : I[3]; else if (left && (x + y) % Math.max(5, Math.round(w / 3)) === 0) c = WHITE; else if (!left && y > h * 0.7) c = I[3]; }
      p.set(x, y, c);
    }
  }
  if (w > 12) { p.set(w * 0.68, h * 0.55, I[0]); p.set(w * 0.3, h * 0.72, I[2]); p.set(w * 0.62, h * 0.18, I[1]); p.set(w * 0.4, h * 0.24, I[1]); }
  return p;
}
/** A chute's side: a bank of packed shave ice, one syrup run into it from the top. */
function shaveWallPic(w, h, seed, o) {
  const p = new Pic(w, h); const top = o.tall ? 0 : Math.round(h * 0.18); const T = SYRUPS[(o.tall ? 1 : 0) + (o.side > 0 ? 1 : 0)];
  for (let y = top; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const s = x / Math.max(1, w - 1); const inner = o.side < 0 ? s : 1 - s; const v = (y - top) / (h - top); const run = 0.22 + 0.16 * Math.sin(x * 1.1 + seed + o.side);
    const k = (o.side > 0 ? (inner > 0.6 ? 0 : 1) : inner > 0.6 ? 1 : 2) + (v > 0.75 ? 1 : 0); let c = v < run ? T[k] : SHAVE[k];
    if (v >= run && w > 6 && h2(x >> 1, y >> 1, seed) < 0.16) c = SHAVE[Math.min(4, k + 1)];
    if (y === top) c = v < run ? T[0] : WHITE;
    p.set(x, y, c);
  }
  return p;
}
/** The straw tunnel's mouth: a straw as big as a pipe lying in the ice, its open end toward you. */
function strawMouthPic(w, h, seed) {
  const p = new Pic(w, h); const q = domePic(w, Math.round(h * 0.66), seed, [SHAVE[0], SHAVE[1], SHAVE[2], SHAVE[3]]); p.stamp(q, 0, h - q.h);
  const cx = w / 2; const R = Math.min(w * 0.36, h * 0.56); const cy = h - R * 0.8; const n = 14;
  ell(p, cx, cy, R, R, (dx, dy) => {
    const d = Math.hypot(dx, dy); if (d > 0.76) { const on = Math.floor((Math.atan2(dy, dx) / Math.PI / 2 + 1) * n) % 2; const L = -(dx * 0.6 + dy * 0.8); return on ? (L > 0.3 ? HIBI[0] : L > -0.4 ? HIBI[1] : HIBI[2]) : L > -0.2 ? WHITE : SILVER[1]; }
    const a = ((Math.atan2(dy, dx) / Math.PI / 2 + 1) * 5 + d * 2.4) % 1; const deep = d < 0.3 ? 1 : 0; // the stripes twisting away inside
    return d > 0.7 ? HIBI[4] : a < 0.5 ? (deep ? C('#5a1a48') : HIBI[3]) : deep ? C('#7a5a86') : C('#b490b0');
  });
  return p;
}
/** A slice of key lime pie on its crust, whipped cream on top, a lime round in it (each end of the pie bridge). */
function piePic(w, h, seed) {
  const p = new Pic(w, h); const top = Math.round(h * 0.3); const crust = Math.max(1, Math.round(h * 0.16));
  for (let y = top; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const s = x / Math.max(1, w - 1); const back = s > 0.82; const low = y >= h - crust; let c;
    if (back || low) c = WAFER[(s < 0.3 ? 0 : s < 0.7 ? 1 : 2) + (h2(x >> 1, y >> 1, seed) < 0.25 ? 1 : 0)];
    else c = y < top + Math.max(1, h * 0.06) ? C('#fffbd8') : s < 0.3 ? C('#fbf4a8') : s < 0.6 ? C('#f2e688') : C('#dccb68');
    p.set(x, y, c);
  }
  for (let i = 0; i < 3; i += 1) ell(p, w * (0.18 + i * 0.27), top, w * 0.15, h * 0.12, (dx, dy) => (dx + dy < 0.1 ? WHITE : dx + dy < 0.8 ? SILVER[1] : SILVER[2]));
  const r = limeSlicePic(Math.max(3, Math.round(w * 0.34)), Math.max(3, Math.round(h * 0.34)), seed); p.stamp(r, w * 0.4, 0);
  return p;
}
/** A hibiscus in flower: five wide petals, a dark eye, a long yellow brush, two leaves. */
function hibiscusPic(w, h, seed) {
  const p = new Pic(w, h); const cx = w / 2; const cy = Math.min(h * 0.42, w * 0.48); const R = Math.min(w * 0.5, h * 0.42);
  for (let y = Math.round(cy); y < h; y += 1) { p.set(cx, y, LIMEP[3]); if (w > 14) p.set(cx + 1, y, LIMEP[4]); }
  for (const sd of [-1, 1]) ell(p, cx + sd * w * 0.2, h * 0.84, w * 0.2, h * 0.09, (dx, dy) => (dy < 0 ? LIMEP[2] : LIMEP[3]));
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const dx = (x + 0.5 - cx) / R; const dy = (y + 0.5 - cy) / R; const d = Math.hypot(dx, dy); const a = Math.atan2(dy, dx) + Math.PI / 2; const f = Math.cos(a * 5);
    if (d > 0.82 + 0.18 * f) continue; const L = -(dx * 0.6 + dy * 0.8);
    let c = d < 0.24 ? HIBI[4] : f < -0.82 ? HIBI[3] : L > 0.3 ? HIBI[0] : L > -0.35 ? HIBI[1] : HIBI[2];
    if (w > 18 && d > 0.3 && d < 0.7 && Math.abs(Math.sin(a * 5)) < 0.18 && f > 0) c = HIBI[2]; // a fold down each petal
    p.set(x, y, c);
  }
  p.line(cx, cy, cx + R * 0.42, cy - R * 0.5, ORNG[0], Math.max(1, Math.round(w / 18))); ell(p, cx + R * 0.46, cy - R * 0.54, Math.max(1, R * 0.13), Math.max(1, R * 0.13), () => ORNG[1]);
  return p;
}
/** The green flash: the sun's last sliver on the sea, its top edge gone green, a green ray up; the way in under a gate of ice. */
// ---------- Salt Mountain (Buccaneer Bay) ----------
const SALT = pal('#ffffff', '#f4eef0', '#dcd0dc', '#b8aac4', '#8c80a4');
const TAR = PR.tar.map(C); const IRON = PR.iron.map(C); const PLEAF = pal(PR.leaf[6], PR.leaf[5], PR.leaf[4], PR.leaf[3], PR.leaf[2]);

/** A heap of sea salt, raked up into a cone: grooves run down it, its shade is lilac. o.cart: how much of a cone (0 to 1: flatter). */
function saltHeapPic(w, h, seed) {
  const p = new Pic(w, h); const cx = w * (0.46 + 0.08 * h2(seed, 1, 2)); const two = w > 24;
  const cone = (ox, top, hw) => {
    for (let y = Math.round(top); y < h; y += 1) {
      const t = (y - top) / Math.max(1, h - top); const half = hw * (1 - (1 - t) ** 1.25) + (h2(y >> 1, seed, 5) - 0.5) * (w > 16 ? 2 : 0) + 0.6;
      for (let x = Math.ceil(ox - half); x <= ox + half; x += 1) {
        const u = (x + 0.5 - ox) / Math.max(1, half); const g = w > 14 ? (h2(Math.round(u * 9), Math.round(t * 5), seed + 1) - 0.5) * 0.5 : 0; const L = -u * 0.95 - t * 0.25 + 0.3 + g;
        p.set(x, y, L > 0.45 ? SALT[0] : L > -0.02 ? SALT[1] : L > -0.5 ? SALT[2] : SALT[3]);
      }
    }
  };
  if (two) cone(cx + w * 0.24, h * 0.34, w * 0.27);
  cone(cx - (two ? w * 0.05 : 0), 0, w * (two ? 0.44 : 0.48));
  if (w > 30) for (let k = 0; k < w / 4; k += 1) { const x = Math.floor(h2(k, 2, seed) * w); const y = Math.floor(h * 0.3 + h2(k, 3, seed) * h * 0.65); if (p.on(x, y) && p.on(x - 1, y - 1)) { p.set(x, y, WHITE); p.set(x + 1, y + 1, SALT[3]); } }
  return p;
}
/** A block of rough sea salt: top, a lit side and a shaded one, chips out of its corners. */
function saltBlockPic(w, h, seed) {
  const p = new Pic(w, h); const mid = Math.round(w * 0.58); const bk = w * 0.42; const deep = Math.max(1, h * 0.15);
  for (let x = 0; x < w; x += 1) {
    const y0 = Math.round(deep * (x < bk ? 1 - x / bk : (x - bk) / (w - bk))); // the top's far edges, up to its far corner
    const yF = Math.round(deep + deep * 1.1 * (x < mid ? x / mid : 1 - (x - mid) / (w - mid))); // and its near ones, a corner toward you
    for (let y = y0; y < h - Math.round(deep * (x < mid ? 1 - x / mid : (x - mid) / (w - mid))); y += 1) {
      const n = h2(x >> 1, y >> 1, seed);
      p.set(x, y, y < yF ? (n < 0.12 ? SALT[1] : SALT[0]) : y === yF ? SALT[0] : x < mid ? (n < 0.14 ? SALT[2] : n > 0.92 ? SALT[0] : SALT[1]) : n < 0.16 ? SALT[4] : n > 0.86 ? SALT[2] : SALT[3]);
    }
  }
  if (w > 12) { p.line(Math.round(w * 0.2), Math.round(h * 0.42), Math.round(w * 0.36), Math.round(h * 0.7), SALT[3]); p.line(Math.round(w * 0.36), Math.round(h * 0.7), Math.round(w * 0.3), Math.round(h * 0.86), SALT[3]); }
  return p;
}
/** The salt in a cart or a barrow: a mound between x0 and x1 rising from row y. */
const mound = (p, x0, x1, y, hh, seed) => { const m = (x0 + x1) / 2; const hw = (x1 - x0) / 2; for (let x = Math.round(x0); x <= x1; x += 1) { const u = (x + 0.5 - m) / hw; const n = hh * Math.sqrt(Math.max(0, 1 - u * u)); for (let k = 0; k < n; k += 1) { const L = -u * 0.7 + k / hh - 0.3 + (h2(x >> 1, k >> 1, seed) - 0.5) * 0.4; p.set(x, y - k, L > 0.35 ? SALT[0] : L > -0.15 ? SALT[1] : SALT[2]); } } };
/** A wheelbarrow piled with salt, from the side: a wooden tray, its wheel at the left, its handles at the right. */
function wheelbarrowPic(w, h, seed) {
  const p = new Pic(w, h); const y0 = Math.round(h * 0.42); const y1 = Math.round(h * 0.78);
  mound(p, w * 0.12, w * 0.74, y0, h * 0.42, seed);
  for (let y = y0; y <= y1; y += 1) { const t = (y - y0) / Math.max(1, y1 - y0); for (let x = Math.round(w * (0.08 + t * 0.14)); x <= w * (0.78 - t * 0.12); x += 1) p.set(x, y, y === y0 ? TAR[7] : y === y1 ? TAR[2] : w > 14 && (y - y0) % Math.max(3, Math.round(h * 0.13)) === 0 ? TAR[3] : x < w * 0.4 ? TAR[6] : TAR[5]); }
  const lw = Math.max(1, Math.round(h * 0.08)); p.line(w * 0.6, y0 + h * 0.18, w - 1, y0 - h * 0.02, TAR[4]); for (let k = 0; k < lw; k += 1) p.line(w * 0.6, y0 + h * 0.18 + k, w - 1, y0 - h * 0.02 + k, k ? TAR[3] : TAR[6]);
  for (let y = y1; y < h; y += 1) for (let k = 0; k < lw + 1; k += 1) p.set(w * 0.66 + k + (y - y1) * 0.2, y, k ? TAR[2] : TAR[5]); // the leg
  const R = h * 0.24; ell(p, w * 0.17, h - R, R, R, (dx, dy) => { const d = Math.hypot(dx, dy); return d > 0.7 ? IRON[dx + dy < -0.3 ? 3 : 1] : d < 0.28 ? IRON[3] : Math.abs(dx) < 0.18 || Math.abs(dy) < 0.18 ? TAR[6] : TAR[2]; });
  return p;
}
/** A salt cart, low and wide: a plank bed heaped with salt on two wheels, seen from behind and above. */
function saltCartPic(w, h, seed) {
  const p = new Pic(w, h); const y0 = Math.round(h * 0.44); const y1 = Math.round(h * 0.76);
  mound(p, w * 0.08, w * 0.92, y0, h * 0.44, seed);
  p.rect(Math.round(w * 0.03), y0, Math.round(w * 0.94), Math.max(1, Math.round(h * 0.07)), TAR[7]);
  for (let y = y0 + Math.max(1, Math.round(h * 0.07)); y <= y1; y += 1) for (let x = Math.round(w * 0.05); x < w * 0.95; x += 1) { const u = Math.floor((x / w) * 7); p.set(x, y, y === y1 ? TAR[1] : w > 20 && Math.floor(((x + 1) / w) * 7) !== u ? TAR[2] : [TAR[6], TAR[5], TAR[4]][(u + seed) % 3]); }
  if (w > 20) for (const u of [0.13, 0.87]) p.rect(Math.round(w * u) - 1, y0, 2, y1 - y0 + 1, IRON[2]);
  const R = h * 0.27; for (const u of [0.2, 0.8]) ell(p, w * u, h - R, R, R, (dx, dy) => { const d = Math.hypot(dx, dy); return d > 0.72 ? IRON[dx + dy < -0.3 ? 3 : 1] : d < 0.26 ? IRON[4] : Math.abs(dx - dy) < 0.24 || Math.abs(dx + dy) < 0.24 ? TAR[6] : TAR[1]; });
  return p;
}
/** A windmill that pumps sea water into the salt ponds: a white stone tower, a thatched cap, four sails of canvas (f: its frame). */
function windmillPic(w, h, seed, o = {}) {
  const p = new Pic(w, h); const cx = w / 2; const hub = h * 0.36; const top = h * 0.3; const W1 = w * 0.13; const W2 = w * 0.22;
  for (let y = Math.round(top); y < h; y += 1) { const t = (y - top) / (h - top); const hw = W1 + (W2 - W1) * t; for (let x = Math.ceil(cx - hw); x <= cx + hw; x += 1) { const u = (x + 0.5 - cx) / hw; const n = h2(Math.floor((x + (y >> 2 & 1) * 3) / 5), y >> 2, seed); const L = -u * 0.8 + (n - 0.5) * 0.4; p.set(x, y, w > 24 && y % 4 === 0 && n < 0.5 ? SALT[2] : L > 0.35 ? PR_SAIL[4] : L > -0.25 ? PR_SAIL[3] : L > -0.6 ? PR_SAIL[2] : PR_SAIL[1]); } }
  for (let y = Math.round(h * 0.16); y <= top + 1; y += 1) { const t = (y - h * 0.16) / (top + 1 - h * 0.16); const hw = W1 * (0.2 + 1.05 * t); for (let x = Math.ceil(cx - hw); x <= cx + hw; x += 1) p.set(x, y, t > 0.9 ? TAR[2] : x < cx - hw * 0.2 ? TAR[6] : x < cx + hw * 0.4 ? TAR[5] : TAR[4]); }
  if (w > 20) { p.rect(Math.round(cx - w * 0.05), Math.round(h * 0.86), Math.round(w * 0.1), h, TAR[2]); p.rect(Math.round(cx - w * 0.03), Math.round(h * 0.58), Math.max(2, Math.round(w * 0.06)), Math.max(2, Math.round(h * 0.05)), TAR[1]); }
  const R = w * 0.48; for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + (o.f ? Math.PI / 4 : 0) + 0.2; const ca = Math.cos(a); const sa = Math.sin(a);
    for (let s = 0.16; s <= 1; s += 0.5 / R) { const x = cx + ca * R * s; const y = hub + sa * R * s; if (s > 0.28) for (let k = 0; k < w * 0.12; k += 0.6) p.set(x - sa * k, y + ca * k, Math.floor(s * 9) % 2 && w > 30 ? PR_SAIL[3] : k > w * 0.09 ? PR_SAIL[2] : PR_SAIL[4]); p.set(x, y, TAR[3]); if (w > 24) p.set(x + sa, y - ca, TAR[5]); }
  }
  ell(p, cx, hub, Math.max(1, w * 0.045), Math.max(1, w * 0.045), (dx, dy) => (dx + dy < 0 ? IRON[4] : IRON[1]));
  return p;
}
const PR_SAIL = PR.sail.map(C);
/** Dry scrub on the salt flats: a low grey-green bush with yellow flowers. */
function scrubPic(w, h, seed) {
  const p = crownTree(w, h, seed, { leaf: PLEAF.map((c) => mixc(c, SALT[2], 0.22)), trunk: [TAR[5], TAR[3]] }, { crown: 1, trunk: 0 });
  for (let k = 0; k < w / 4; k += 1) { const x = Math.floor(w * (0.12 + 0.76 * h2(k, 1, seed))); const y = Math.floor(h * (0.15 + 0.6 * h2(k, 2, seed))); if (p.on(x, y)) p.set(x, y, C(k % 2 ? PR.gold[3] : PR.red[4])); }
  return p;
}
/** A flamingo wading by the salt ponds, seen from the side. */
function saltFlamingoPic(w, h, seed) {
  const p = new Pic(w, h); const F = pal('#ffe0e4', '#ff9cac', '#f4708c', '#c84a78'); const th = Math.max(1, Math.round(w * 0.05));
  for (const x of [0.5, 0.6]) for (let y = Math.round(h * 0.56); y < h; y += 1) p.set(w * x + (x > 0.55 && y > h * 0.76 ? 1 : 0), y, F[x > 0.55 ? 3 : 2]);
  ell(p, w * 0.58, h * 0.47, w * 0.34, h * 0.13, (dx, dy) => { const L = -(dx * 0.4 + dy * 0.9); return L > 0.4 ? F[0] : L > -0.1 ? F[1] : L > -0.6 ? F[2] : F[3]; });
  for (let k = 0; k < w * 0.12; k += 1) p.set(w * 0.86 + k * 0.6, h * 0.48 + k * 0.6, C(PR.ink));
  const down = seed % 2; const pts = down ? [[0.3, 0.44], [0.16, 0.42], [0.12, 0.6], [0.16, 0.78]] : [[0.3, 0.44], [0.2, 0.32], [0.3, 0.2], [0.22, 0.09]];
  for (let i = 0; i < 3; i += 1) for (let k = 0; k <= th; k += 1) p.line(w * pts[i][0] + k, h * pts[i][1], w * pts[i + 1][0] + k, h * pts[i + 1][1], k ? F[2] : F[1]);
  const [hx, hy] = pts[3]; ell(p, w * hx, h * hy, w * 0.09, h * 0.045, () => F[1]); p.line(w * hx - w * 0.08, h * hy + h * 0.02, w * hx - w * 0.13, h * hy + h * 0.06, C('#fff0e0')); p.set(w * hx - w * 0.13, h * hy + h * 0.07, C(PR.ink)); if (w > 14) p.set(w * hx, h * hy - 1, C(PR.ink));
  return p;
}
/** A chute's side: a bank of raked salt held up by old boards. */
function saltWallPic(w, h, seed, o) {
  const p = new Pic(w, h); const top = o.tall ? 0 : Math.round(h * 0.18);
  for (let y = top; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const v = (y - top) / (h - top); const crest = 0.34 + 0.12 * Math.sin(x * 0.9 + seed + o.side); const s = o.side < 0 ? x / w : 1 - x / w; const lit1 = o.side > 0 ? 0 : 1;
    let c; if (v < crest) c = y === top ? WHITE : SALT[Math.min(3, (s > 0.6 ? 0 : 1) + lit1 + (h2(x >> 1, y >> 1, seed) < 0.2 ? 1 : 0))];
    else { const b = Math.floor((v - crest) * 5); const e = (v - crest) * 5 - b; c = e < 0.16 ? TAR[1] : TAR[Math.max(2, 5 - lit1 - (b % 2) + (s > 0.6 ? 1 : 0))]; if (w > 7 && x % Math.round(w * 0.8) < 2) c = TAR[2]; }
    p.set(x, y, c);
  }
  return p;
}
/** An old post with a coil of rope and a lantern. */
function saltPostPic(w, h) {
  const p = new Pic(w, h); const x0 = Math.round(w * 0.36); const bw = Math.max(2, Math.round(w * 0.3));
  for (let y = Math.round(h * 0.06); y < h; y += 1) for (let i = 0; i < bw; i += 1) p.set(x0 + i, y, y < h * 0.1 ? TAR[7] : i === 0 ? TAR[6] : i === bw - 1 ? TAR[2] : TAR[4 + (y >> 2) % 2]);
  for (let y = Math.round(h * 0.4); y < h * 0.54; y += 1) for (let i = -1; i <= bw; i += 1) p.set(x0 + i, y, PR_SAIL[(i + y) % 3 ? 3 : 1]);
  if (w > 7) { ell(p, w * 0.2, h * 0.24, w * 0.16, h * 0.08, (dx, dy) => C(PR.lit[Math.hypot(dx, dy) < 0.6 ? 2 : 1])); p.line(w * 0.2, h * 0.14, x0, h * 0.12, IRON[2]); }
  return p;
}
/** The smugglers' tunnel: a mine mouth of old timbers in the foot of a heap of salt, a lantern lit inside. */
function saltTunnelPic(w, h, seed) {
  const p = new Pic(w, h); const q = saltHeapPic(w, h, seed); p.stamp(q, 0, 0); const cx = w / 2; const hw = w * 0.27; const top = h * 0.42; const th = Math.max(2, Math.round(w * 0.055));
  for (let y = Math.round(top); y < h; y += 1) for (let x = Math.round(cx - hw); x <= cx + hw; x += 1) { const d = Math.hypot((x - cx) / hw, (y - h * 0.72) / (h * 0.4)); p.set(x, y, d < 0.34 ? C('#a86a34') : d < 0.62 ? C('#5e3a34') : C(PR.ink)); }
  for (const sx of [-1, 1]) for (let y = Math.round(top); y < h; y += 1) for (let k = 0; k < th; k += 1) p.set(cx + sx * hw + (sx < 0 ? k : -k), y, TAR[k === 0 && sx < 0 ? 6 : k === th - 1 ? 2 : (y >> 2) % 3 ? 4 : 5]);
  for (let x = Math.round(cx - hw - th); x <= cx + hw + th; x += 1) for (let k = 0; k < th + 1; k += 1) p.set(x, top - k, k === th ? TAR[7] : k ? TAR[5] : TAR[2]);
  ell(p, cx, h * 0.6, w * 0.035, h * 0.055, (dx, dy) => C(PR.lit[Math.hypot(dx, dy) < 0.6 ? 2 : 1])); p.line(cx, top, cx, h * 0.55, IRON[2]);
  return p;
}
/** A gangplank's gate: a tall post with a rope coming off it and a red flag. */
function gangPostPic(w, h, seed) {
  const p = new Pic(w, h); const x0 = Math.round(w * 0.4); const bw = Math.max(2, Math.round(w * 0.16)); const y0 = Math.round(h * 0.1);
  for (let y = y0; y < h; y += 1) for (let i = 0; i < bw; i += 1) p.set(x0 + i, y, i === 0 ? TAR[6] : i === bw - 1 ? TAR[2] : TAR[(y >> 2) % 4 ? 5 : 4]);
  ell(p, x0 + bw / 2, y0, bw * 0.8, bw * 0.8, (dx, dy) => C(PR.gold[dx + dy < -0.2 ? 4 : dx + dy < 0.5 ? 3 : 2]));
  for (let k = 0; k < w * 0.42; k += 1) { const s = Math.round(Math.sin(k * 0.5 + seed) * 1); for (let q = 0; q < h * 0.2 * (1 - k / (w * 0.6)); q += 1) p.set(x0 + bw + k, y0 + 3 + q + s, C(PR.red[q < 2 ? 3 : k > w * 0.25 ? 1 : 2])); }
  for (let k = 0; k < w; k += 1) { const y = h * 0.5 + Math.sin((k / w) * Math.PI) * h * 0.16; p.set(k, y, PR_SAIL[k % 3 ? 4 : 1]); p.set(k, y + 1, PR_SAIL[1]); }
  return p;
}
/** The salt palace: an arch of carved salt with towers, a chandelier of crystals shining in it. */
function saltPalacePic(w, h, seed) {
  const p = new Pic(w, h); const cx = w / 2;
  const wall = (x0, x1, top) => { for (let y = Math.round(top); y < h; y += 1) for (let x = Math.round(x0); x < x1; x += 1) { const u = (x - x0) / (x1 - x0); const n = h2((x + ((y >> 2) & 1) * 3) >> 2, y >> 2, seed); p.set(x, y, y < top + 1.5 ? WHITE : (w > 40 && y % 4 === 0) ? SALT[2] : u < 0.2 ? SALT[0] : u > 0.8 ? SALT[3] : n < 0.25 ? SALT[2] : SALT[1]); } };
  const spire = (x, y, r, hh) => { for (let k = 0; k < hh; k += 1) { const q = r * (k / hh); for (let i = -q; i <= q; i += 1) p.set(x + i, y - hh + k, i < -q * 0.2 ? C('#fff4f6') : i < q * 0.5 ? C('#f6b4c4') : C('#cc7c9c')); } p.set(x, y - hh - 1, C(PR.gold[3])); };
  wall(w * 0.16, w * 0.84, h * 0.3);
  for (let k = 0; k < 7; k += 1) p.rect(Math.round(w * (0.2 + k * 0.09)), Math.round(h * 0.26), Math.max(1, Math.round(w * 0.045)), Math.round(h * 0.05), SALT[k > 4 ? 2 : 0]);
  for (const [a, b] of [[0, 0.2], [0.8, 1]]) { wall(w * a, w * b, h * 0.24); spire(w * (a + b) / 2, h * 0.25, w * 0.12, h * 0.24); if (w > 30) p.rect(Math.round(w * (a + b) / 2) - 1, Math.round(h * 0.4), Math.max(2, Math.round(w * 0.035)), Math.round(h * 0.1), C(PR.lit[1])); }
  spire(cx, h * 0.27, w * 0.1, h * 0.22);
  const R = w * 0.25; const ay = h * 0.66; for (let y = Math.round(ay - R); y < h; y += 1) for (let x = Math.round(cx - R); x <= cx + R; x += 1) { const d = y < ay ? Math.hypot(x - cx, y - ay) : Math.abs(x - cx); if (d > R) continue; const g = Math.hypot((x - cx) / R, (y - ay + R * 0.3) / R); p.set(x, y, d > R * 0.86 ? (x < cx ? SALT[0] : SALT[3]) : g < 0.3 ? C('#fff6d8') : g < 0.55 ? C('#ffd9a0') : g < 0.85 ? C('#d890a4') : C('#84507c')); }
  for (let k = -3; k <= 3; k += 1) { const x = cx + k * R * 0.16; const y = ay - R * 0.28 + Math.abs(k) * R * -0.06; p.set(x, y, WHITE); p.set(x, y + 1, C(PR.gold[4])); p.set(x, y + 2, C('#c8f0f8')); } p.line(cx, ay - R * 0.84, cx, ay - R * 0.3, C(PR.gold[2]));
  return p;
}
function flashPic(w, h, seed) {
  const p = new Pic(w, h); const th = Math.max(2, Math.round(w * 0.12)); const sea = h * 0.66; const r = w * 0.24;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const u = (x + 0.5 - w / 2) / (w / 2); const bow = h * 0.2 * (1 - Math.sqrt(Math.max(0, 1 - u * u))) * 1.6; if (y < bow) continue;
    if (x < th || x >= w - th || y < bow + h * 0.13) { const L = x < th ? 1 - x / th : x >= w - th ? -0.4 : 0.6 - (y - bow) / (h * 0.13); p.set(x, y, h2(x >> 1, y >> 1, seed) < 0.14 ? SHAVE[3] : L > 0.4 ? SHAVE[0] : L > -0.1 ? SHAVE[1] : SHAVE[2]); continue; }
    const dx = x + 0.5 - w / 2; const dy = y - sea; const d = Math.hypot(dx, dy);
    if (y < sea) { let c = [C('#6a4a9c'), C('#c85a8c'), C('#ff8a5c'), C('#ffbe6a')][CLAMP(Math.floor(((y - bow) / (sea - bow)) * 4), 0, 3)]; if (d < r) c = d > r * 0.76 ? C('#5cf08a') : d > r * 0.6 ? C('#d8ff8a') : C('#fff0a0'); else if (d < r * 1.35) c = C('#3ac87a'); else if (Math.abs(dx) < w * 0.03) c = C('#9affa8'); p.set(x, y, c); } else p.set(x, y, (Math.round(y - sea) % 3 === 0 && Math.abs(dx) < r * (1.1 - (y - sea) / h)) ? C('#8affa0') : y - sea < h * 0.08 ? C('#3a7ab0') : C('#2a5490'));
  }
  return p;
}

// ---------- the hills ----------
/** Each hill as in js/skihills.js HILL_LOOKS: kinds(L, T), its ways in, its chutes' floors, its sides. */
export const MORE_LOOKS = {
  'bg-volcano': {
    kinds(L, T) {
      const trunk = pal('#b08a6a', '#6a4a34');
      return {
        spire: { life: (v) => [30 + v * 5, 84 + v * 14], paint: (w, h, s) => spirePic(w, h, s), sink: 1, n: 3 },
        deadtree: { life: (v) => [48 + v * 6, 70 + v * 8], paint: (w, h, s, o) => litTop(bareTree(w, h, s, pal('#7a685e', '#3e302a'), { depth: T.SIZES[o.k] < 0.3 ? 2 : T.SIZES[o.k] < 0.6 ? 3 : 4 }), C('#a8968a')), sink: 1, n: 3 },
        fern: { life: (v) => [34 + v * 4, 24 + v * 3], paint: (w, h, s) => fernPic(w, h, s, FERN), sink: 1, n: 3 },
        palm: { life: (v) => [54 + v * 6, 92 + v * 12], paint: (w, h, s, o) => palmTree(w, h, s, { leaf: PALM, trunk }, [0.2, -0.18, 0.1][o.v], Math.max(1, Math.round(w / 22))), sink: 1, n: 3 },
        steam: { life: () => [18, 64], paint: (w, h, s, o) => wispPic(w, h, s, o), sink: 0, n: 2, frames: 2, fps: 2 },
        cone: { life: (v) => [120 + v * 16, 76 + v * 8], paint: (w, h, s) => conePic(w, h, s), sink: 1, n: 2 },
        // in the way: low and wide, round, tall (each with a lit upper edge)
        lavarock: { life: (v) => [48 + v * 4, 22 + v * 2], paint: (w, h, s) => lavaRockPic(w, h, s), ink: 4, sink: 1, n: 3 },
        boulder: { life: (v) => [28 + v * 3, 26 + v * 3], paint: (w, h, s) => boulderPic(w, h, s), ink: 4, sink: 1, n: 3 },
        obsidian: { life: (v) => [22 + v * 2, 36 + v * 4], paint: (w, h, s) => obsidianPic(w, h, s), ink: 4, sink: 1, n: 3 },
        post: { life: () => [16, 40], paint: (w, h, s) => spirePic(w, h, s), sink: 1 },
        basaltwall: { life: () => [16, 44], paint: (w, h, s, o) => basaltWallPic(w, h, s, { side: o.v % 2 ? 1 : -1, tall: o.v >= 2 }), sink: 0, n: 4 },
        // the twist: a steam vent (two frames of steam, two variants that sway apart)
        vent: { life: () => [44, 112], paint: (w, h, s, o) => ventPic(w, h, s, o), sink: 0, n: 2, frames: 2, fps: 3 },
      };
    },
    wayins: {
      'lava-tube': () => ({ life: [96, 70], paint: (w, h, s) => lavaTubePic(w, h, s) }),
      obsidian: (o, T) => ({ life: [84, 44], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.26, paint: (a, b, q) => obsidianPic(a, b, q) }) }),
      'steam-lift': (o, T) => ({ life: [84, 96], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.3, paint: (a, b, q) => ventPic(a, b, q, { f: 0, v: 0 }) }), launch: { life: [64, 32], paint: (w, h, s) => T.kickerPic(w, h, s, { face: pal('#a8a2ae', '#8a8494', '#6e6878', '#4e4858', '#34303c'), mark: '#ff922b', dark: '#2a2630' }) } }),
      'palm-grove': (o, T) => ({ life: [104, 96], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.4, paint: (a, b, q) => palmTree(a, b, q, { leaf: PALM, trunk: pal('#b08a6a', '#6a4a34') }, 0.32, Math.max(1, Math.round(a / 20))) }) }),
      'hot-spring': (o, T) => ({ life: [96, 60], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.34, paint: (a, b, q) => springPic(a, b, q) }) }),
      'lava-raft': (o, T) => ({ life: [80, 66], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.16, paint: (a, b, q) => tikiPic(a, b, q) }) }),
    },
    floors: { obsidian: { ice: 'obsidian', bank: 'basalt', bankLo: 'basaltLo' }, 'hot-spring': { under: 'spring', deck: 'plank', hi: 'plankHi' }, 'lava-raft': { ice: 'lavaRiver', line: 'plank' }, 'palm-grove': { ice: 'lane', line: 'tex1' } },
    side: 'basaltwall',
  },
  'bg-rainforest': {
    kinds(L, T) {
      return {
        kapok: { life: (v) => [72 + v * 8, 128 + v * 14], paint: (w, h, s) => kapokPic(w, h, s), sink: 1, n: 3 },
        bigleaf: { life: (v) => [56 + v * 6, 60 + v * 6], paint: (w, h, s) => bigLeafPic(w, h, s), sink: 1, n: 3 },
        fern: { life: (v) => [36 + v * 4, 26 + v * 3], paint: (w, h, s) => fernPic(w, h, s, JUNGLE), sink: 1, n: 3 },
        vine: { life: (v) => [58 + v * 6, 104 + v * 10], paint: (w, h, s) => vinePic(w, h, s), sink: 1, n: 3 },
        // in the way: tall, round and flat, low and wide
        root: { life: (v) => [28 + v * 3, 34 + v * 3], paint: (w, h, s) => rootPic(w, h, s), ink: 4, sink: 1, n: 3 },
        puddle: { life: (v) => [42 + v * 4, 14 + v], paint: (w, h, s) => puddlePic(w, h, s), ink: 4, sink: 0, n: 3 },
        log: { life: (v) => [52 + v * 4, 16 + v], paint: (w, h, s) => T.logPic(w, h, s, { moss: true, bark: BARKJ }), ink: 4, sink: 1, n: 3 },
        post: { life: () => [14, 40], paint: (w, h, s) => saguaroLess(w, h, s), sink: 1 },
        rootwall: { life: () => [16, 42], paint: (w, h, s, o) => rootWallPic(w, h, s, { side: o.v % 2 ? 1 : -1, tall: o.v >= 2 }), sink: 0, n: 4 },
      };
    },
    wayins: {
      vine: (o, T) => ({ life: [96, 92], paint: (w, h, s) => vineSwingPic(w, h, s), launch: { life: [64, 32], paint: (w, h, s) => T.kickerPic(w, h, s, { face: pal('#d9b48a', '#b08a5a', '#8a6a44', '#6a4e34', '#4a3420'), mark: '#69db7c', dark: '#2b5a2e', bales: true }) } }),
      waterfall: () => ({ life: [100, 86], paint: (w, h, s) => waterfallPic(w, h, s) }),
      'log-bridge': (o, T) => ({ life: [96, 40], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.3, paint: (a, b, q) => kapokStump(a, b, q) }) }),
      fern: (o, T) => ({ life: [96, 64], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.5, paint: (a, b, q) => fernPic(a, b, q, JUNGLE) }) }),
      rapids: (o, T) => ({ life: [92, 40], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.3, paint: (a, b, q) => rapidRockPic(a, b, q) }) }),
      temple: () => ({ life: [104, 80], paint: (w, h, s) => templePic(w, h, s) }),
    },
    floors: { 'log-bridge': { under: 'river', deck: 'bark', hi: 'barkHi' }, rapids: { ice: 'river', line: 'riverHi' }, temple: { ice: 'temple', bank: 'stone', bankLo: 'stoneLo' } },
    side: 'rootwall',
  },
  'bg-west': {
    kinds(L, T) {
      return {
        saguaro: { life: (v) => [34 + v * 4, 84 + v * 12], paint: (w, h, s) => saguaroPic(w, h, s), sink: 1, n: 3 },
        sagebrush: { life: (v) => [32 + v * 4, 20 + v * 3], paint: (w, h, s) => sagePic(w, h, s), sink: 1, n: 3 },
        hoodoo: { life: (v) => [30 + v * 4, 96 + v * 14], paint: (w, h, s) => hoodooPic(w, h, s), sink: 1, n: 3 },
        butte: { life: (v) => [150 + v * 20, 80 + v * 10], paint: (w, h, s) => buttePic(w, h, s), sink: 1, n: 2 },
        // in the way: tall, round, low and wide
        cactus: { life: (v) => [24 + v * 2, 32 + v * 3], paint: (w, h, s) => pricklyPic(w, h, s), ink: 4, sink: 1, n: 3 },
        barrel: { life: (v) => [26 + v * 2, 26 + v * 2], paint: (w, h, s) => barrelEndPic(w, h, s), ink: 4, sink: 1, n: 3 },
        cowskull: { life: (v) => [46 + v * 4, 18 + v * 2], paint: (w, h, s) => skullPic(w, h, s), ink: 4, sink: 1, n: 3 },
        post: { life: () => [12, 38], paint: (w, h, s) => fencePost(w, h, s), sink: 1 },
        canyonwall: { life: () => [16, 46], paint: (w, h, s, o) => canyonWallPic(w, h, s, { side: o.v % 2 ? 1 : -1, tall: o.v >= 2 }), sink: 0, n: 4 },
        // the wind: its flags (blowing left, right) and the tumbleweed
        windflag: { life: () => [36, 60], paint: (w, h, s, o) => windFlagPic(w, h, s, o), sink: 1, foot: 'flagpole', n: 2, frames: 2, fps: 5 },
        weed: { life: () => [24, 22], paint: (w, h, s, o) => weedPic(w, h, s, o), ink: 5, sink: 0, frames: 2, fps: 6 },
      };
    },
    wayins: {
      'slot-canyon': () => ({ life: [92, 96], paint: (w, h, s) => slotPic(w, h, s) }),
      'mine-rails': () => ({ life: [100, 70], paint: (w, h, s) => minePic(w, h, s) }),
      trestle: () => ({ life: [96, 60], paint: (w, h, s) => trestlePic(w, h, s) }),
      'salt-flat': (o, T) => ({ life: [88, 40], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.3, paint: (a, b, q) => saltPic(a, b, q) }) }),
      'stone-arch': (o, T) => ({ life: [108, 84], paint: (w, h, s) => stoneArchPic(w, h, s), launch: { life: [64, 32], paint: (w, h, s) => T.kickerPic(w, h, s, { face: pal('#f8c088', '#f2a478', '#d97a52', '#b05a44', '#82343a'), mark: '#ffffff', dark: '#82343a' }) } }),
      'golden-spike': (o, T) => ({ life: [84, 62], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.22, paint: (a, b, q) => crossbuckPic(a, b, q) }) }),
    },
    floors: { trestle: { under: 'canyon', deck: 'plank', hi: 'plankHi' }, 'salt-flat': { ice: 'salt', bank: 'salt', bankLo: 'tex0' }, 'mine-rails': { ice: 'tex0', line: 'rail' }, 'golden-spike': { ice: 'rail', line: 'gold' } },
    side: 'canyonwall',
  },
  'bg-zion': {
    kinds(L, T) {
      const snow = L.snow; const bark = pal('#c87c58', '#7a4438');
      const wall = (o2) => ({ life: () => [14, 66], paint: (w, h, s, o) => narrowsWallPic(w, h, s, { side: o.v % 2 ? 1 : -1, tall: o.v >= 2, snow, ...o2(o) }), sink: 0, n: 4 });
      return {
        ponderosa: { life: (v) => [36 + v * 5, 92 + v * 14], paint: (w, h, s) => pineTree(w, h, s, { leaf: ZPINE, trunk: bark }, { snow }), sink: 1, n: 3 },
        cottonwood: snow
          ? { life: (v) => [62 + v * 6, 78 + v * 8], paint: (w, h, s, o) => bareTree(w, h, s, pal('#c8b094', '#8c6852'), { snow: true, depth: T.SIZES[o.k] < 0.3 ? 2 : T.SIZES[o.k] < 0.6 ? 3 : 4 }), sink: 1, n: 3 }
          : { life: (v) => [62 + v * 6, 78 + v * 8], paint: (w, h, s) => crownSteps(w, h, s, { leaf: L.autumn ? ZGOLD : ZLEAF, trunk: pal('#d0b490', '#8c6852') }, {}), sink: 1, n: 3 },
        juniper: { life: (v) => [40 + v * 5, 36 + v * 5], paint: (w, h, s) => { const p = crownTree(w, h, s, { leaf: ZJUNI, trunk: pal('#9c7a62', '#5a3e38') }, { crown: 0.84, trunk: 0.12 }); return snow ? whiten(p, h * 0.12, s) : p; }, sink: 1, n: 3 },
        goblin: { life: (v) => [34 + v * 4, 46 + v * 7], paint: (w, h, s, o) => goblinPic(w, h, s, { snow, v: o.v }), sink: 1, n: 3 },
        cliff: { life: (v) => [170 + v * 24, 112 + v * 12], paint: (w, h, s) => cliffPic(w, h, s, { snow }), sink: 1, n: 2 },
        // in the way: tall, round, low and wide
        cairn: { life: (v) => [22 + v * 2, 34 + v * 3], paint: (w, h, s) => cairnPic(w, h, s, { snow }), ink: 4, sink: 1, n: 3 },
        redrock: { life: (v) => [28 + v * 3, 25 + v * 2], paint: (w, h, s) => { const p = domePic(w, h, s, [ZRED[0], ZRED[2], ZRED[3], ZRED[5]]); return snow ? whiten(p, h * 0.12, s) : p; }, ink: 4, sink: 1, n: 3 },
        dinobone: { life: (v) => [46 + v * 4, 22 + v * 2], paint: (w, h, s) => dinoBonePic(w, h, s, { snow }), ink: 4, sink: 1, n: 3 },
        post: { life: () => [14, 40], paint: (w, h, s) => redWallPic(w, h, s, { side: 1, tall: true, snow }), sink: 1 },
        redwall: { life: () => [16, 46], paint: (w, h, s, o) => redWallPic(w, h, s, { side: o.v % 2 ? 1 : -1, tall: o.v >= 2, snow }), sink: 0, n: 4 },
        // the Narrows (the alleys' names are Castle Hill's: js/skislope.js): walls, hanging gardens that drip (two frames), flowers, the arch
        wall: wall(() => ({})),
        torch: { ...wall((o) => ({ garden: true, f: o.f || 0 })), n: 2, frames: 2, fps: 3 },
        wallflag: { ...wall(() => ({ bloom: true })), n: 2 },
        gatearch: { life: () => [2 * 2 * 44 + 2 * 2 * 6 + 2, 122], paint: (w, h, s) => narrowsArchPic(w, h, s, { snow }), sink: 0 },
      };
    },
    wayins: {
      narrows: (o) => ({ life: [96, 104], paint: (w, h, s) => narrowsMouthPic(w, h, s, o) }),
      slickrock: (o, T) => ({ life: [96, 40], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.36, paint: (a, b, q) => slickDomePic(a, b, q, o) }) }),
      'river-bridge': () => ({ life: [100, 58], paint: (w, h, s) => footbridgePic(w, h, s) }),
      'emerald-pools': (o, T) => ({ life: [104, 62], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.36, paint: (a, b, q) => emeraldPic(a, b, q, o) }) }),
      'angels-landing': (o, T) => ({ life: [96, 100], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.3, paint: (a, b, q) => finPic(a, b, q, o) }), launch: { life: [64, 32], paint: (w, h, s) => T.kickerPic(w, h, s, { face: pal('#fce6cc', '#ebb692', '#dc9a78', '#a45a4c', '#692c36'), mark: '#ffffff', dark: '#692c36' }) } }),
      'dino-tracks': (o, T) => ({ life: [92, 58], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.28, paint: (a, b, q) => trackSlabPic(a, b, q, o) }) }),
    },
    floors: { slickrock: { ice: 'salt', bank: 'streakHi', bankLo: 'tex2' }, 'river-bridge': { under: 'river', deck: 'plank', hi: 'plankHi' }, 'emerald-pools': { ice: 'spring', line: 'riverHi' }, 'dino-tracks': { ice: 'crust', line: 'scorch' } },
    side: 'redwall',
  },
  'bg-pirate': {
    kinds() {
      const trunk = [TAR[6], TAR[3]];
      return {
        palm: { life: (v) => [58 + v * 6, 94 + v * 12], paint: (w, h, s, o) => palmTree(w, h, s, { leaf: PLEAF, trunk }, [0.22, -0.2, 0.12][o.v], Math.max(1, Math.round(w / 22))), sink: 1, n: 3 },
        saltheap: { life: (v) => [78 + v * 14, 50 + v * 9], paint: (w, h, s) => saltHeapPic(w, h, s), sink: 1, n: 3 },
        scrub: { life: (v) => [34 + v * 5, 20 + v * 3], paint: (w, h, s) => scrubPic(w, h, s), sink: 1, n: 3 },
        flamingo: { life: (v) => [30 + v * 2, 46 + v * 3], paint: (w, h, s, o) => saltFlamingoPic(w, h, o.v), sink: 0, n: 2 },
        windmill: { life: (v) => [104 + v * 8, 128 + v * 10], paint: (w, h, s, o) => windmillPic(w, h, s, o), sink: 1, n: 2, frames: 2, fps: 2 },
        // in the way: tall, low and wide, round
        saltblock: { life: (v) => [28 + v * 2, 32 + v * 2], paint: (w, h, s) => saltBlockPic(w, h, s), ink: 4, sink: 1, n: 3 },
        wheelbarrow: { life: (v) => [48 + v * 3, 28 + v * 2], paint: (w, h, s) => wheelbarrowPic(w, h, s), ink: 4, sink: 1, n: 3 },
        barrel: { life: (v) => [28 + v * 2, 28 + v * 2], paint: (w, h, s) => barrelEndPic(w, h, s), ink: 4, sink: 1, n: 3 },
        saltcart: { life: (v) => [54 + v * 4, 28 + v * 2], paint: (w, h, s, o) => saltCartPic(w, h, o.v), ink: 4, sink: 1, n: 3 },
        post: { life: () => [16, 42], paint: (w, h) => saltPostPic(w, h), sink: 1 },
        saltwall: { life: () => [16, 42], paint: (w, h, s, o) => saltWallPic(w, h, s, { side: o.v % 2 ? 1 : -1, tall: o.v >= 2 }), sink: 0, n: 4 },
      };
    },
    wayins: {
      'salt-tunnel': () => ({ life: [104, 76], paint: (w, h, s) => saltTunnelPic(w, h, s) }),
      'windmill-hop': (o, T) => ({ life: [116, 92], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.42, paint: (a, b, q) => windmillPic(a, b, q) }), launch: { life: [64, 32], paint: (w, h, s) => T.kickerPic(w, h, s, { face: [TAR[7], TAR[6], TAR[5], TAR[3], TAR[2]], mark: '#ffffff', dark: PR.red[2] }) } }),
      'salt-pan': (o, T) => ({ life: [96, 46], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.36, paint: (a, b, q) => saltHeapPic(a, b, q) }) }),
      gangplank: (o, T) => ({ life: [96, 72], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.3, paint: (a, b, q) => gangPostPic(a, b, q) }) }),
      'pink-pond': (o, T) => ({ life: [96, 62], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.36, paint: (a, b, q) => saltFlamingoPic(a, b, q) }) }),
      'salt-palace': () => ({ life: [112, 98], paint: (w, h, s) => saltPalacePic(w, h, s) }),
    },
    floors: { 'salt-pan': { ice: 'brine', bank: 'plankHi', bankLo: 'plank' }, gangplank: { under: 'brine', deck: 'plank', hi: 'plankHi' }, 'pink-pond': { ice: 'pink', line: 'pinkHi' }, 'salt-palace': { ice: 'lane', line: 'gold' } },
    side: 'saltwall',
  },
  'bg-keys': {
    kinds(L, T) {
      return {
        straw: { life: (v) => [36 + v * 3, 92 + v * 12], paint: (w, h, s, o) => strawPic(w, h, s, o), sink: 1, n: 3 },
        parasol: { life: (v) => [64 + v * 6, 72 + v * 8], paint: (w, h, s, o) => parasolPic(w, h, s, o), sink: 1, n: 3 },
        limeslice: { life: (v) => [40 + v * 4, 32 + v * 3], paint: (w, h, s) => limeSlicePic(w, h, s), sink: 1, n: 3 },
        spoon: { life: (v) => [42 + v * 4, 122 + v * 12], paint: (w, h, s) => spoonPic(w, h, s), sink: 1, n: 2 },
        scoop: { life: (v) => [136 + v * 14, 92 + v * 8], paint: (w, h, s, o) => scoopPic(w, h, s, o), sink: 1, n: 3 },
        // in the way: round, low and wide, tall
        cherry: { life: (v) => [26 + v * 2, 34 + v * 2], paint: (w, h, s) => cherryPic(w, h, s), ink: 4, sink: 1, n: 3 },
        limewedge: { life: (v) => [48 + v * 4, 20 + v * 2], paint: (w, h, s) => limeWedgePic(w, h, s), ink: 4, sink: 1, n: 3 },
        icecube: { life: (v) => [28 + v * 2, 30 + v * 2], paint: (w, h, s) => iceCubePic(w, h, s), ink: 4, sink: 1, n: 3 },
        post: { life: () => [14, 40], paint: (w, h, s) => strawPic(w, h, s, { straight: true }), sink: 1 },
        shavewall: { life: () => [16, 42], paint: (w, h, s, o) => shaveWallPic(w, h, s, { side: o.v % 2 ? 1 : -1, tall: o.v >= 2 }), sink: 0, n: 4 },
      };
    },
    wayins: {
      'straw-tunnel': () => ({ life: [100, 72], paint: (w, h, s) => strawMouthPic(w, h, s) }),
      'umbrella-hop': (o, T) => ({ life: [108, 82], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.38, paint: (a, b, q) => parasolPic(a, b, q, { v: q % 3 }) }), launch: { life: [64, 32], paint: (w, h, s) => T.kickerPic(w, h, s, { face: pal('#fff6fa', '#ffc4d6', '#f88cae', '#d8487c', '#96305e'), mark: '#ffffff', dark: '#e8487c' }) } }),
      'spoon-slide': (o, T) => ({ life: [92, 92], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.3, paint: (a, b, q) => spoonPic(a, b, q) }) }),
      'pie-bridge': (o, T) => ({ life: [108, 50], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.36, paint: (a, b, q) => piePic(a, b, q) }) }),
      'hibiscus-river': (o, T) => ({ life: [100, 60], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.4, paint: (a, b, q) => hibiscusPic(a, b, q) }) }),
      'green-flash': () => ({ life: [100, 84], paint: (w, h, s) => flashPic(w, h, s) }),
    },
    floors: { 'spoon-slide': { ice: 'silver', bank: 'silverHi', bankLo: 'silverLo' }, 'pie-bridge': { under: 'syrup0', deck: 'pie', hi: 'pieHi' }, 'hibiscus-river': { ice: 'syrup1', line: 'syrup1Hi' }, 'green-flash': { ice: 'syrup0', line: 'flash' } },
    side: 'shavewall',
  },
};

/**
 * Their ground (as js/skihills.js hillGround): tones added to the common ones, and the texture.
 * Cinder Cone: dark ash, embers (small, deep red: the lava's orange and yellow are its own).
 */
export function moreGround(map, season, L, common) {
  // Salt Mountain: white salt with a blush of pink in its shade, grains and raked lines in it, pale sand under the palms
  if (map === 'bg-pirate') return { tones: { ...common, floor: '#e4d8dc', floorDark: '#ccc0d0', deep: '#fffdfb', piste: '#f8f2f2', rung: '#e8dfe6', edge: '#c4b6cc', shadow: '#cbbfd2', lane: '#fffaf6', track: '#d8ccd8', print: '#a498b4', bankLo: '#c8bad0', hazeTo: '#e0ecea', plank: PR.tar[5], plankHi: PR.tar[7], pink: '#f6a8bc', pinkHi: '#ffe4e8', brine: PR.sea[6], brineHi: '#ffffff', gold: PR.gold[3], tex0: '#d6cad8', tex1: '#ffffff', tex2: '#f0d4da' }, tex: { mats: ['tex0', 'tex1', 'tex2', 'tex0'], n: 7, cz: 3, len: [1, 4], piste: true, dz: 2 } };
  if (map === 'bg-volcano') return { tones: { ...common, lava: '#ff6b1a', lavaHi: '#ffd43b', lavaHot: '#fff3bf', crust: '#2b1a14', crustHi: '#6e4232', scorch: '#5a3a30', basalt: '#5e5866', basaltLo: '#2a2630', obsidian: '#2e283e', spring: '#22b8cf', lavaRiver: '#ff6b1a', tex0: '#57504c', tex1: '#8a8480', tex2: '#9c2a1a', hazeTo: '#6a4640' }, tex: { mats: ['tex0', 'tex1', 'tex0', 'tex1', 'tex2'], n: 7, cz: 3, len: [1, 3], piste: true, dz: 2 } };
  if (map === 'bg-rainforest') return { tones: { ...common, smear: '#5a3a1e', smearHi: '#8a5a30', river: '#3a8a8a', riverHi: '#d0ebff', bark: '#7a5a3a', barkHi: '#b08a5a', temple: '#a19e8e', tex0: '#6e4a28', tex1: '#e6fcf5', tex2: '#5a3a1e' }, tex: { mats: ['tex0', 'tex2', 'tex0', 'tex1'], n: 7, cz: 3, len: [1, 4], piste: true, dz: 2 } };
  if (map === 'bg-west') return { tones: { ...common, streak: '#fff0d8', streakHi: '#ffffff', canyon: '#5a2430', salt: '#f8f9fa', rail: '#6a5a50', gold: '#fcc419', tex0: '#d9805a', tex1: '#ffe0c0', tex2: '#d9805a' }, tex: { mats: ['tex0', 'tex1'], n: 8, cz: 4, len: [10, 24], piste: true, dz: 2.6, thin: 1.4 } };
  if (map === 'bg-zion') {
    const z = { ...common, plank: '#9e7050', plankHi: '#dcb888', river: '#2f8e98', riverHi: '#b4e6da', spring: '#38b27c', salt: '#ebb692', streakHi: '#fce6cc', crust: '#dc9a78', scorch: '#8f403c', tex0: '#c47a60', tex1: '#fce6cc', tex2: '#a45a4c' };
    if (L.hill.snowy) return { tones: { ...z, tex0: '#dc9a78', tex1: '#b0c4de' }, tex: { mats: ['tex0', 'tex1', 'tex1'], n: 3, cz: 5, len: [4, 12], piste: false, dz: 2.6, thin: 2 } };
    // (the valley's grass under its trees, and slickrock's old dune layers on the piste)
    const g = season === 'autumn' ? ['#a8a454', '#8a8444'] : ['#94b45a', '#7c9e50'];
    return { tones: { ...z, floor: g[0], floorDark: g[1] }, tex: { mats: ['tex0', 'tex1'], n: 8, cz: 4, len: [10, 24], piste: true, dz: 2.6, thin: 1.4 } };
  }
  // Shave Ice Mountain: pale blue ice, crumbs of it, drips of the three syrups; its syrup rivers (skiview.js), a tone, a shine, a dark edge and the ice it has soaked into for each flavor
  if (map === 'bg-keys') return { tones: { ...common, floor: '#c4e4f0', floorDark: '#aad2e4', deep: '#fbfeff', piste: '#eaf7fc', rung: '#d8eef7', edge: '#a8d4e8', shadow: '#b8d8ea', lane: '#eefaff', track: '#c6e4f0', print: '#86b8d4', bankLo: '#9ed2e8', hazeTo: '#cdeef4',
    syrup0: '#8ed23e', syrup0Hi: '#dcf88a', syrup0Lo: '#5a9c34', syrup0Ice: '#d6f2b4', syrup1: '#f0527e', syrup1Hi: '#ffb4c8', syrup1Lo: '#b42e64', syrup1Ice: '#fbc8d8', syrup2: '#ff9a34', syrup2Hi: '#ffdc8c', syrup2Lo: '#d0642c', syrup2Ice: '#ffe0b4',
    silver: '#ccd6e8', silverHi: '#ffffff', silverLo: '#8c9aba', pie: '#f2e688', pieHi: '#e0a85c', flash: '#eaffd0', tex0: '#bfe2f0', tex1: '#ffffff', tex2: '#a4d2e8' }, tex: { mats: ['tex0', 'tex1', 'tex2', 'tex1'], n: 7, cz: 3, len: [1, 3.5], piste: true, dz: 2 } };
  return null;
}
