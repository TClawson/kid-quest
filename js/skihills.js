// The finished hills' own things for the ski race seen from behind (js/skiart.js asks for them):
// what stands in their woods, what is in the way on their pistes, their twists' things, their
// shortcuts' ways in, what lines their chutes, and their ground. Painters as in skiart.js: (w, h,
// seed, o) => a Pic at any size, painted at that size (never scaled), lit from the upper left.
//
//   Castle Hill   oaks, clipped cypresses, hay stacks and pennants; towers and curtain walls far off.
//                 In the way: barrels (tall), round hay bales (round), cut stones (low and wide).
//                 The alleys' walls (battlements, torches, banners) and their gate arches
//   Glacier Run   spruces, ice seracs, crags, blocks of blue ice. In the way: ice chunks (tall), rocks
//                 (round), snowdrifts (low and wide). The poles that mark a crevasse's bridge
//   Sunset Dunes  palms, dune grass, beach umbrellas; huts far off. In the way: sandcastles (tall),
//                 crabs (round: two frames of legs), driftwood (low and wide)
import { Pic, pal, mixc, lit, C, pineTree, crownSteps, bareTree, palmTree } from './lakekit.js';
import { SPRUCE, PALM, tower } from './lakelooks.js';
import { h2, rng } from './pixelkit.js';
import { MORE_LOOKS, moreGround } from './skihills2.js';
import { LAST_LOOKS, lastGround } from './skihills3.js';

const WHITE = [255, 255, 255];
const PALE = C('#d6e2f2');
const CLAMP = (v, a, b) => Math.max(a, Math.min(b, v));
const LEAF = pal('#a9e34b', '#74b816', '#5c940d', '#2b8a3e', '#1b5e20');
const AUTUMN = pal('#ffc078', '#fd7e14', '#e8590c', '#c2410c', '#8a2f0a');
const BARK = pal('#8a5a34', '#5a3a22');
const DARKBARK = pal('#5a4634', '#3a2c22');
const CST = pal('#e6e9ee', '#bcc2cc', '#9198a6', '#666e7d', '#454b58'); // the castle's stone
const WOODS = pal('#e9c48a', '#c49058', '#a87444', '#7a5230', '#55381e');
const ICE = pal('#ffffff', '#dff3ff', '#a5d8ff', '#6cb4ec', '#3d7fc0', '#28568e');
const ROCK = pal('#b4bcc8', '#8a93a3', '#636c7d', '#454c5a');
const SAND = pal('#fff1c4', '#f6d792', '#e2b56a', '#bf8c48', '#8f6332');
const DRIFT = pal('#f1ebe0', '#d9cdb9', '#b9a88e', '#8f7f68', '#655744');
const RED = C('#e03131');

/** Snow lying on the tops of a picture: d rows deep (pale on the right third). */
function snowCap(p, d, seed = 0) {
  for (let x = 0; x < p.w; x += 1) {
    let y0 = -1; for (let y = 0; y < p.h; y += 1) if (p.on(x, y)) { y0 = y; break; }
    if (y0 < 0) continue;
    const n = Math.max(1, Math.round(d * (0.7 + 0.5 * h2(x >> 1, 0, seed))));
    for (let k = 0; k < n; k += 1) if (p.on(x, y0 + k)) p.set(x, y0 + k, x > p.w * 0.66 ? PALE : WHITE);
  }
  return p;
}
/** Fills an ellipse (cx, cy, rx, ry) with color(dx, dy) (each in -1..1). */
function ell(p, cx, cy, rx, ry, color) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y += 1) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x += 1) {
    const dx = (x + 0.5 - cx) / rx; const dy = (y + 0.5 - cy) / ry; if (dx * dx + dy * dy > 1) continue;
    const c = color(dx, dy); if (c) p.set(x, y, c);
  }
}
/** Stone courses on a block: rows of ashlar with mortar lines. t: [light, mid, dark, line]; k: which tone (0..2). */
function ashlar(p, x0, y0, w, h, t, seed, tone = (x, y) => 1) {
  const ch = Math.max(2, Math.round(h / 5)); const bl = Math.max(3, Math.round(ch * 2.2));
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const course = Math.floor(y / ch); const stag = course % 2 ? Math.floor(bl / 2) : 0;
    let c = t[CLAMP(tone(x, y), 0, 2)];
    if (ch >= 3 && y % ch === ch - 1) c = mixc(c, t[3], 0.55);
    else if (ch >= 3 && (x + stag + (seed % bl)) % bl === 0) c = mixc(c, t[3], 0.4);
    else if (w > 10 && h2(x >> 1, y, seed) < 0.08) c = mixc(c, t[3], 0.25);
    p.set(x0 + x, y0 + y, c);
  }
}

// ---------- Castle Hill ----------
/** An alley's wall seen end on, a few px of it: o.side -1 the left wall (its face toward you in shade), +1 the right (lit); o.merlon: a battlement on top; o.torch 0/1: a torch's flame frame; o.flag: a hanging banner. */
function wallPic(w, h, seed, o) {
  const p = new Pic(w, h); const top = o.merlon ? 0 : Math.round(h * 0.18); const lit0 = o.side > 0;
  const tone = (x) => { const s = x / Math.max(1, w - 1); const inner = o.side < 0 ? s : 1 - s; return lit0 ? (inner > 0.65 ? 0 : 1) : (inner > 0.65 ? 1 : 2); };
  ashlar(p, 0, top, w, h - top, CST, seed, tone);
  for (let x = 0; x < w; x += 1) { p.set(x, top, CST[0]); if (h > 20) p.set(x, top + 1, lit0 ? CST[0] : CST[1]); }
  if (o.merlon) for (let x = 0; x < w; x += 1) p.set(x, Math.round(h * 0.18), mixc(CST[3], CST[2], 0.5)); // the battlement's foot
  if (o.snow) snowCap(p, Math.max(1, h / 16), seed);
  if (o.flag) { // a banner hanging on the wall, a swallowtail at its foot
    const fw = Math.max(2, Math.round(w * 0.62)); const fx = Math.round((w - fw) / 2); const fy = Math.round(h * 0.24); const fh = Math.round(h * 0.5);
    const [a, b] = o.flag.map(C);
    for (let y = 0; y < fh; y += 1) for (let i = 0; i < fw; i += 1) {
      const u = i / Math.max(1, fw - 1); if (y > fh * 0.8 && Math.abs(u - 0.5) < (y - fh * 0.8) / (fh * 0.2) * 0.5) continue;
      p.set(fx + i, fy + y, Math.abs(u - 0.5) < 0.18 ? b : i === 0 ? lit(a, 0.25) : i === fw - 1 ? lit(a, -0.25) : a);
    }
    for (let i = -1; i <= fw; i += 1) p.set(fx + i, fy - 1, C('#5a3a22'));
  }
  if (o.torch != null && o.torch >= 0) { // an iron bracket and its flame; the stones round it warm
    const tx = Math.round(w / 2); const ty = Math.round(h * 0.5); const u = Math.max(1, Math.round(w / 10));
    for (let y = -3 * u; y <= 3 * u; y += 1) for (let x = -3 * u; x <= 3 * u; x += 1) if (x * x + y * y < 9 * u * u && h2(x, y, seed + o.torch) < 0.5) p.tint(tx + x, ty - 2 * u + y, C('#ffa94d'), 0.35);
    for (let k = 0; k < 2 * u; k += 1) for (let i = 0; i < u; i += 1) p.set(tx - Math.floor(u / 2) + i, ty + k, C('#343a40'));
    const fh = 3 * u + (o.torch ? u : 0); const sway = o.torch ? 1 : -1;
    for (let k = 0; k < fh; k += 1) {
      const half = Math.max(0.5, u * 1.2 * (1 - k / fh)); const cx = tx + (k > fh / 2 ? sway * Math.round(u / 2) : 0);
      for (let x = Math.round(cx - half); x <= Math.round(cx + half - 0.5); x += 1) p.set(x, ty - 1 - k, k < fh * 0.4 && Math.abs(x - cx) < half * 0.5 ? C('#fff3bf') : k > fh * 0.7 ? C('#ff922b') : C('#ffd43b'));
    }
  }
  return p;
}

/** The gate arch where an alley begins: two towers on its walls' ends, a gatehouse over the way with the portcullis drawn up, a crest and two banners. */
function gateArchPic(w, h, seed, o) {
  const p = new Pic(w, h); const tw = Math.max(2, Math.round(w * 0.065)); const mh = Math.max(1, Math.round(h * 0.06));
  const b0 = Math.round(h * 0.2); const b1 = Math.round(h * 0.56); const mid = w / 2; const ow = w - 2 * tw;
  ashlar(p, 0, mh, tw, h - mh, CST, seed, (x) => (x < tw * 0.4 ? 0 : 1));
  ashlar(p, w - tw, mh, tw, h - mh, CST, seed + 1, (x) => (x < tw * 0.4 ? 1 : 2));
  const archTop = (x) => { const u = (x + 0.5 - mid) / (ow / 2); return b1 - Math.round((b1 - b0 - mh) * 0.72 * Math.sqrt(Math.max(0, 1 - u * u))); };
  const ch = Math.max(2, Math.round(h / 14)); const bl = Math.max(4, ch * 2);
  for (let x = tw; x < w - tw; x += 1) {
    const at = archTop(x);
    for (let y = b0 + mh; y < at; y += 1) {
      const stag = Math.floor(y / ch) % 2 ? Math.floor(bl / 2) : 0;
      let c = y < b0 + mh + 2 ? CST[0] : CST[1];
      if (y % ch === ch - 1 || (x + stag) % bl === 0) c = mixc(c, CST[3], 0.45);
      if (y >= at - Math.max(1, Math.round(h / 36))) c = CST[2]; // the arch's stones, in shade
      p.set(x, y, c);
    }
    // the portcullis drawn up: its iron teeth under the arch
    const bar = Math.max(3, Math.round(w / 28));
    if ((x - tw) % bar === Math.floor(bar / 2)) { const n = Math.max(1, Math.round(h * 0.1)); for (let k = 0; k < n; k += 1) p.set(x, at + k, k === n - 1 ? C('#adb5bd') : C('#343a40')); }
    else p.set(x, at, C('#343a40'));
  }
  // battlements: on the towers at the top, on the gatehouse along its top
  const mw = Math.max(1, Math.round(w / 30));
  for (let x = 0; x < w; x += 1) {
    const tow = x < tw || x >= w - tw; const y0 = tow ? 0 : b0;
    if (Math.floor(x / mw) % 2 === 0) for (let k = 0; k < mh; k += 1) p.set(x, y0 + k, k === 0 ? CST[0] : CST[1]);
  }
  // the crest over the arch (a red shield, a gold band) and a banner either side
  const sw = Math.max(3, Math.round(w * 0.06)); const sy = b0 + mh + Math.max(1, Math.round(h * 0.03)); const crest = C('#c92a2a'); const gold = C('#fcc419');
  for (let y = 0; y < Math.round(sw * 1.15); y += 1) { const half = (sw / 2) * (y < sw * 0.55 ? 1 : 1 - (y - sw * 0.55) / (sw * 0.62)); for (let x = Math.round(mid - half); x < Math.round(mid + half); x += 1) p.set(x, sy + y, Math.abs(y - sw * 0.42) < Math.max(0.6, sw * 0.12) ? gold : x < mid - half + 1 ? lit(crest, 0.3) : crest); }
  for (const [bx, col] of [[mid - w * 0.22, '#e64980'], [mid + w * 0.22, '#7048e8']]) {
    const fw = Math.max(2, Math.round(w * 0.045)); const fh = Math.max(3, Math.round(h * 0.26)); const x0 = Math.round(bx - fw / 2);
    for (let y = 0; y < fh; y += 1) for (let i = 0; i < fw; i += 1) { if (y > fh - fw / 2 && Math.abs(i + 0.5 - fw / 2) < (y - (fh - fw / 2))) continue; p.set(x0 + i, sy + y, Math.abs(i + 0.5 - fw / 2) < fw * 0.18 ? gold : i === 0 ? lit(C(col), 0.25) : C(col)); }
  }
  if (o.snow) snowCap(p, Math.max(1, h / 34), seed);
  return p;
}

function barrelPic(w, h, seed, o) {
  const p = new Pic(w, h); const t = WOODS; const hoop = pal('#a3abb6', '#5c6470'); const top = Math.max(1, Math.round(h * 0.14));
  const staves = Math.max(3, Math.round(w / 4));
  for (let y = 0; y < h; y += 1) {
    const v = y / Math.max(1, h - 1); const half = (w / 2) * (0.8 + 0.2 * Math.sin(Math.PI * v));
    for (let x = Math.round(w / 2 - half); x < Math.round(w / 2 + half); x += 1) {
      const s = (x + 0.5 - w / 2) / half;
      let c = s < -0.5 ? t[1] : s > 0.45 ? t[3] : t[2];
      if (w >= 10 && Math.round((s + 1) * staves / 2 * 1.0) !== Math.round((s + 1.06) * staves / 2)) c = lit(c, -0.2); // the staves' joints
      if (Math.abs(v - 0.24) < 0.06 || Math.abs(v - 0.78) < 0.06) c = s < -0.4 ? hoop[0] : hoop[1];
      p.set(x, y, c);
    }
  }
  ell(p, w / 2, top / 2 + 0.5, w * 0.4, Math.max(0.6, top / 2), (dx, dy) => (Math.hypot(dx, dy) > 0.75 ? t[3] : dx + dy < -0.4 ? t[0] : t[1]));
  if (o.snow) snowCap(p, Math.max(1, h / 9), seed);
  return p;
}

/** A round hay bale on its side, seen end on: rings of straw, loose strands at its rim. */
function hayBalePic(w, h, seed, o) {
  const p = new Pic(w, h); const t = pal('#fff3bf', '#f2c94c', '#d4a72c', '#a8811c', '#7a5c12');
  const cx = w / 2; const cy = h / 2; const R = Math.min(w, h) / 2;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const dx = x + 0.5 - cx; const dy = y + 0.5 - cy; const d = Math.hypot(dx, dy);
    if (d > R - (R > 6 && h2(x, y, seed) < 0.25 ? 1 : 0)) continue;
    const a = Math.atan2(dy, dx); const spiral = (d / Math.max(1.6, R / 4) + a / (2 * Math.PI)) % 1;
    const L = -(dx + dy) / R;
    let c = L > 0.35 ? t[0] : L > -0.35 ? t[1] : t[2];
    if (R > 5 && spiral < 0.28) c = lit(c, -0.18);
    if (d > R - 1.2) c = L > 0 ? t[2] : t[3];
    p.set(x, y, c);
  }
  if (o.snow) snowCap(p, Math.max(1, h / 7), seed);
  return p;
}

/** Cut stones: a long ashlar block, a shorter one set on it, chisel marks. Low and wide. */
function cutStonePic(w, h, seed, o) {
  const p = new Pic(w, h); const t = pal('#f1f3f5', '#ced4da', '#a3abb6', '#6e7682', '#495057');
  const block = (x0, y0, bw, bh) => {
    for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) {
      const edge = x === 0 || y === 0; const far = x === bw - 1 || y === bh - 1;
      let c = y < Math.max(1, Math.round(bh * 0.3)) ? t[0] : x > bw * 0.82 ? t[3] : t[1];
      if (edge && y > 0) c = t[0]; if (far) c = t[3];
      if (bw > 8 && h2(x, y, seed + x0) < 0.08) c = t[2];
      p.set(x0 + x, y0 + y, c);
    }
  };
  const lh = Math.max(2, Math.round(h * 0.58)); const uw = Math.max(3, Math.round(w * 0.52)); const ux = Math.round(w * (0.12 + 0.2 * h2(seed, 1, 3)));
  block(ux, 0, uw, h - lh + 1);
  block(0, h - lh, w, lh);
  if (o.snow) snowCap(p, Math.max(1, h / 7), seed);
  return p;
}

/** A clipped cypress: a tall rounded flame of dark leaves. */
function cypressPic(w, h, seed, o) {
  const p = new Pic(w, h); const t = o.autumn ? pal('#9cc46c', '#6a9e4c', '#4a7c3c', '#335c2e', '#22401f') : pal('#7cc46a', '#4c9a50', '#317a42', '#22603a', '#164428');
  const body = h - Math.max(1, Math.round(h * 0.06));
  for (let y = 0; y < body; y += 1) {
    const v = y / body; const half = (w / 2) * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.62 + 0.08)), 0.7) * (v > 0.85 ? 1 - (v - 0.85) * 1.6 : 1);
    for (let x = Math.round(w / 2 - half); x < Math.round(w / 2 + half); x += 1) {
      const s = (x + 0.5 - w / 2) / Math.max(1, half);
      let k = s < -0.45 ? 1 : s > 0.4 ? 3 : 2; if (v < 0.12) k -= 1;
      if (w > 12 && h2(x >> 1, y >> 1, seed) < 0.2) k += s > 0 ? 1 : -1;
      let c = t[CLAMP(k, 0, 4)];
      if (o.snow && h2(x, y >> 1, seed + 3) < 0.22 && s < 0.5) c = s > 0 ? PALE : WHITE;
      p.set(x, y, c);
    }
  }
  for (let y = body; y < h; y += 1) { const x = Math.floor(w / 2); p.set(x, y, BARK[0]); p.set(x - (w > 12 ? 1 : 0), y, BARK[1]); }
  if (o.snow) snowCap(p, Math.max(1, h / 22), seed);
  return p;
}

/** A hay stack: a dome of straw, a pole out of its top. */
function haystackPic(w, h, seed, o) {
  const p = new Pic(w, h); const t = o.autumn ? pal('#ffe8a1', '#e8c060', '#c99a3a', '#9c7424', '#6e5018') : pal('#fff3bf', '#f2d266', '#d4ac3c', '#a8821e', '#7a5c12');
  const pole = Math.max(1, Math.round(w / 18)); const ph = Math.round(h * 0.12);
  for (let y = 0; y < ph + 2; y += 1) for (let i = 0; i < pole; i += 1) p.set(Math.round(w / 2) + i, y, BARK[1]);
  for (let y = ph; y < h; y += 1) {
    const v = (y - ph) / (h - ph); const half = (w / 2) * Math.min(1, Math.sqrt(v * 1.25) * 1.02);
    for (let x = Math.round(w / 2 - half); x < Math.round(w / 2 + half); x += 1) {
      const s = (x + 0.5 - w / 2) / Math.max(1, half);
      let k = s < -0.4 ? 1 : s > 0.45 ? 3 : 2; if (v < 0.25 && s < 0.3) k -= 1; if (v > 0.9) k += 1;
      if (w > 14 && h2(x, y >> 1, seed) < 0.18) k += 1; // straws
      p.set(x, y, t[CLAMP(k, 0, 4)]);
    }
  }
  if (h > 24) for (let x = 0; x < w; x += 1) { const y = Math.round(ph + (h - ph) * 0.55); if (p.on(x, y)) p.set(x, y, t[3]); } // a binding rope
  if (o.snow) snowCap(p, Math.max(1, h / 6), seed);
  return p;
}

/** A pennant on a tall pole, flying: o.f 0/1 its frame, o.cols its two colors. */
function pennantPic(w, h, seed, o) {
  const p = new Pic(w, h); const pole = Math.max(1, Math.round(w / 12)); const [a, b] = o.cols.map(C);
  for (let y = 2; y < h; y += 1) for (let i = 0; i < pole; i += 1) p.set(1 + i, y, i === 0 && pole > 1 ? WOODS[0] : WOODS[3]);
  p.rect(0, 0, pole + 2, Math.max(1, Math.round(h / 30)) + 1, C('#fcc419'));
  const fl = w - pole - 2; const fh = Math.max(2, Math.round(h * 0.2)); const y0 = Math.max(2, Math.round(h * 0.05));
  for (let i = 0; i < fl; i += 1) {
    const u = i / Math.max(1, fl - 1); const half = (fh / 2) * (1 - u * 0.75); const dy = Math.round(Math.sin(u * 3.2 + (o.f ? Math.PI : 0)) * fh * 0.18 * u);
    for (let k = Math.round(-half); k <= Math.round(half); k += 1) {
      if (u > 0.82 && Math.abs(k) < half * 0.5) continue; // the swallowtail
      p.set(pole + 1 + i, y0 + Math.round(fh / 2) + dy + k, Math.abs(k) < half * 0.3 ? b : k < 0 ? lit(a, 0.2) : a);
    }
  }
  return p;
}

/** A round tower far off: stone courses, a slate cone, a flag. */
function towerPic(w, h, seed, o) {
  const p = new Pic(w, h); const tw = Math.max(3, Math.round(w * 0.66)); const rh = Math.round(tw * 0.95); const fl = Math.max(2, Math.round(h * 0.07));
  const roof = o.v % 2 ? pal('#5c7cfa', '#4263eb', '#364fc7') : pal('#ff8787', '#e03131', '#a61e1e');
  tower(p, Math.round((w - tw) / 2), h, tw, h - rh - fl - 1, CST, roof, { roofH: rh, windows: tw > 10 ? [[Math.round(tw / 2) - 1, Math.round(h * 0.55), seed % 2 === 0]] : [] });
  if (o.snow) snowCap(p, Math.max(1, h / 24), seed);
  const mx = Math.round((w - tw) / 2) + Math.floor(tw / 2);
  for (let k = 0; k < fl; k += 1) p.set(mx, h - (h - rh - fl - 1) - rh - 1 - k, CST[3]);
  const fw = Math.max(1, Math.round(fl * 0.8)); p.rect(mx + 1, h - (h - rh - fl - 1) - rh - fl, fw, Math.max(1, Math.round(fl / 2)), C(['#fcc419', '#e64980', '#7048e8'][o.v % 3]));
  return p;
}

/** A stretch of curtain wall far off with a square tower. */
function keepPic(w, h, seed, o) {
  const p = new Pic(w, h); const wh = Math.round(h * 0.55); const tw = Math.max(3, Math.round(w * 0.28)); const tx = Math.round(w * (o.v % 2 ? 0.58 : 0.14));
  ashlar(p, 0, h - wh, w, wh, CST, seed, (x) => (x < w * 0.3 ? 0 : 1));
  const mw = Math.max(1, Math.round(w / 16)); for (let x = 0; x < w; x += 1) if (Math.floor(x / mw) % 2 === 0) for (let k = 1; k <= mw; k += 1) p.set(x, h - wh - k, CST[0]);
  ashlar(p, tx, 0, tw, h, CST, seed + 2, (x) => (x < tw * 0.35 ? 0 : 2));
  for (let x = tx; x < tx + tw; x += 1) if (Math.floor((x - tx) / mw) % 2 === 0) p.set(x, 0, CST[0]);
  if (tw > 6) { const ww = Math.max(1, Math.round(tw / 5)); p.rect(tx + Math.round(tw / 2 - ww / 2), Math.round(h * 0.25), ww, ww * 2, C('#343a40')); }
  if (o.snow) snowCap(p, Math.max(1, h / 22), seed);
  return p;
}

/** A tunnel's inner post in the castle: a stone pillar. */
function pillarPic(w, h, seed, o) {
  const p = new Pic(w, h); ashlar(p, 0, Math.round(h * 0.08), w, h - Math.round(h * 0.08), CST, seed, (x) => (x < w * 0.35 ? 0 : x > w * 0.7 ? 2 : 1));
  for (let x = -0; x < w; x += 1) p.rect(x, 0, 1, Math.max(1, Math.round(h * 0.08)), CST[0]);
  if (o.snow) snowCap(p, Math.max(1, h / 12), seed);
  return p;
}

// the castle's ways in
function drawbridgePic(w, h, seed, o) {
  const p = new Pic(w, h); const tw = Math.max(3, Math.round(w * 0.2)); const beam = Math.max(2, Math.round(h * 0.07)); const by = Math.round(h * 0.16);
  ashlar(p, 0, Math.round(h * 0.06), tw, h - Math.round(h * 0.06), CST, seed, (x) => (x < tw * 0.4 ? 0 : 1));
  ashlar(p, w - tw, Math.round(h * 0.06), tw, h - Math.round(h * 0.06), CST, seed + 3, (x) => (x < tw * 0.4 ? 1 : 2));
  const mw = Math.max(1, Math.round(tw / 4));
  for (const x0 of [0, w - tw]) for (let x = 0; x < tw; x += 1) if (Math.floor(x / mw) % 2 === 0) for (let k = 0; k < Math.max(1, Math.round(h * 0.06)); k += 1) p.set(x0 + x, k, CST[0]);
  for (let y = by; y < by + beam; y += 1) for (let x = tw; x < w - tw; x += 1) p.set(x, y, y === by ? WOODS[1] : WOODS[3]);
  // the chains from the beam's pulleys down to the bridge's lip, and the lip itself
  const lip = h - Math.max(2, Math.round(h * 0.08));
  for (const [xa, xb] of [[tw + 1, Math.round(w * 0.3)], [w - tw - 2, Math.round(w * 0.7)]]) {
    const n = Math.max(4, lip - by);
    for (let i = 0; i <= n; i += 1) { const x = Math.round(xa + ((xb - xa) * i) / n); const y = by + beam + Math.round(((lip - by - beam) * i) / n); p.set(x, y, i % 3 === 0 ? C('#adb5bd') : C('#495057')); }
  }
  for (let y = lip; y < h; y += 1) for (let x = tw; x < w - tw; x += 1) p.set(x, y, y === lip ? WOODS[0] : (x - tw) % Math.max(3, Math.round(w / 14)) === 0 ? WOODS[4] : WOODS[2]);
  if (o.snow) snowCap(p, Math.max(1, h / 30), seed);
  return p;
}
function passagePic(w, h, seed, o) {
  const p = new Pic(w, h); const top = Math.round(h * 0.1);
  ashlar(p, 0, top, w, h - top, CST, seed, (x) => (x < w * 0.2 ? 0 : x > w * 0.8 ? 2 : 1));
  const mw = Math.max(2, Math.round(w / 12)); for (let x = 0; x < w; x += 1) if (Math.floor(x / mw) % 2 === 0) for (let k = 0; k < top; k += 1) p.set(x, k, CST[0]);
  // the doorway: an arched dark opening, the door swung open against the wall
  const dw = Math.round(w * 0.46); const dx = Math.round((w - dw) / 2); const dtop = Math.round(h * 0.34);
  for (let x = dx; x < dx + dw; x += 1) { const u = (x + 0.5 - w / 2) / (dw / 2); const yt = dtop + Math.round((h * 0.12) * (1 - Math.sqrt(Math.max(0, 1 - u * u)))); for (let y = yt; y < h; y += 1) p.set(x, y, y < yt + 1 ? CST[3] : mixc(C('#1b1430'), C('#3b2f4a'), (y - yt) / (h - yt) * 0.6)); }
  const ow = Math.max(2, Math.round(dw * 0.34));
  for (let y = dtop + Math.round(h * 0.06); y < h; y += 1) for (let i = 0; i < ow; i += 1) p.set(dx - ow + i, y, i % Math.max(2, Math.round(ow / 3)) === 0 ? WOODS[4] : Math.abs(y - (dtop + h * 0.3)) < 1 || Math.abs(y - (h * 0.88)) < 1 ? C('#495057') : WOODS[2]);
  // ivy down the right of the wall
  for (let x = Math.round(w * 0.78); x < w; x += 1) { const len = Math.round(h * (0.2 + 0.5 * h2(x, 1, seed))); for (let k = 0; k < len; k += 1) if (h2(x, k, seed + 5) < 0.7) p.set(x, top + k, o.autumn ? AUTUMN[1 + (k % 3)] : LEAF[2 + (k % 3)]); }
  if (o.snow) snowCap(p, Math.max(1, h / 24), seed);
  return p;
}
function moatWallPic(w, h, seed, o) { // a stub of the moat's wall, ice along its top, icicles
  const p = new Pic(w, h); const top = Math.round(h * 0.28);
  ashlar(p, 0, top, w, h - top, CST, seed, (x) => (x < w * 0.35 ? 0 : 1));
  for (let x = 0; x < w; x += 1) for (let k = 0; k < top; k += 1) if (k > top * 0.3 || h2(x, 0, seed) < 0.7) p.set(x, k, k < 2 ? ICE[0] : ICE[2]);
  const n = Math.max(2, Math.round(w / 5));
  for (let i = 0; i < n; i += 1) { const x = Math.round(((i + 0.5) / n) * w); const len = Math.round(h * (0.15 + 0.3 * h2(i, 2, seed))); for (let k = 0; k < len; k += 1) p.set(x, top + k, k < len / 2 ? ICE[2] : ICE[3]); }
  if (o.snow) snowCap(p, Math.max(1, h / 10), seed);
  return p;
}
function stallPic(w, h, seed, o) { // a market stall: a counter, two posts, a striped awning, goods
  const p = new Pic(w, h); const [a, b] = o.cols.map(C); const aw = Math.round(h * 0.28); const ct = Math.round(h * 0.62); const post = Math.max(1, Math.round(w / 14));
  for (let y = aw; y < h; y += 1) for (let i = 0; i < post; i += 1) { p.set(1 + i, y, WOODS[3]); p.set(w - 2 - i, y, WOODS[3]); }
  for (let y = ct; y < h; y += 1) for (let x = 0; x < w; x += 1) p.set(x, y, y === ct ? WOODS[0] : x % Math.max(3, Math.round(w / 6)) === 0 ? WOODS[4] : y < ct + 2 ? WOODS[1] : WOODS[2]);
  const st = Math.max(2, Math.round(w / 7));
  for (let y = 0; y < aw; y += 1) for (let x = -1; x <= w; x += 1) {
    const flap = y >= aw - Math.max(1, Math.round(aw * 0.25));
    if (flap && Math.floor(x / st) % 2 === 1 && (x % st) > st * 0.5) continue; // the scalloped edge
    const c = Math.floor((x + y * 0.4) / st) % 2 ? b : a; p.set(x, y, y < 2 ? lit(c, 0.25) : flap ? lit(c, -0.2) : c);
  }
  const r = rng(seed); const goods = [C('#e03131'), C('#fab005'), C('#2f9e44'), C('#d9a066')];
  for (let i = 0; i < Math.max(3, Math.round(w / 3)); i += 1) { const x = 2 + Math.floor(r() * (w - 4)); const y = ct - 1 - Math.floor(r() * Math.max(1, h * 0.06)); const c = goods[Math.floor(r() * 4)]; p.set(x, y, c); if (w > 30) p.set(x + 1, y, lit(c, -0.2)); }
  if (o.snow) snowCap(p, Math.max(1, h / 14), seed);
  return p;
}
function slimTowerPic(w, h, seed, o) {
  const p = new Pic(w, h); const rh = Math.round(w * 1.1); const fl = Math.max(2, Math.round(h * 0.08));
  tower(p, 0, h, w, h - rh - fl - 1, CST, pal('#ff8787', '#e03131', '#a61e1e'), { roofH: rh, windows: w > 10 ? [[Math.round(w / 2) - 1, Math.round(h * 0.6), true]] : [] });
  if (o.snow) snowCap(p, Math.max(1, h / 30), seed);
  const mx = Math.floor(w / 2); for (let k = 0; k < fl; k += 1) p.set(mx, h - (h - rh - fl - 1) - rh - 1 - k, CST[3]);
  p.rect(mx + 1, h - (h - rh - fl - 1) - rh - fl, Math.max(1, Math.round(fl)), Math.max(1, Math.round(fl / 2)), C(seed % 2 ? '#fcc419' : '#7048e8'));
  return p;
}
function lairPic(w, h, seed, o) { // a cave mouth in dark rock, a red glow inside, two eyes, gold at the threshold
  const p = new Pic(w, h); const t = pal('#7c6f86', '#5c5068', '#41384c', '#2c2534'); const mid = w / 2;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const dx = (x + 0.5 - mid) / (w / 2); const dy = (h - y - 0.5) / h; // a mound
    if (dx * dx + dy * dy * 0.9 > 1 + (h2(x >> 1, y >> 1, seed) - 0.5) * 0.12) continue;
    const L = -(dx * 0.7 + (0.5 - dy) * 0.8);
    p.set(x, y, L > 0.35 ? t[0] : L > -0.2 ? t[1] : L > -0.6 ? t[2] : t[3]);
  }
  const ow = w * 0.27; const ot = Math.round(h * 0.34);
  for (let y = ot; y < h; y += 1) for (let x = Math.round(mid - ow); x < Math.round(mid + ow); x += 1) {
    const u = (x + 0.5 - mid) / ow; const v = (y - ot) / (h - ot); if (v < 0.35 * (1 - Math.sqrt(Math.max(0, 1 - u * u))) * 3) continue;
    const glow = (1 - Math.abs(u)) * v; // brighter low in the middle
    p.set(x, y, glow > 0.55 ? C('#ff922b') : glow > 0.35 ? C('#e8590c') : glow > 0.15 ? C('#a61e1e') : C('#2b0f14'));
  }
  if (w > 20) { const ey = Math.round(ot + (h - ot) * 0.35); const ex = Math.max(1, Math.round(w / 40)); for (const sx of [-1, 1]) p.rect(Math.round(mid + sx * ow * 0.3) - (sx < 0 ? ex : 0), ey, ex, ex, C('#ffe066')); }
  for (let i = 0; i < Math.round(w / 8); i += 1) { const x = Math.round(mid - ow + h2(i, 4, seed) * ow * 2); p.set(x, h - 1, C('#fcc419')); if (w > 40) p.set(x + 1, h - 1, C('#fff3bf')); }
  if (o.snow) snowCap(p, Math.max(1, h / 18), seed);
  return p;
}

// ---------- Glacier Run ----------
/** A serac: a tower of blue glacier ice with a broken top, faces lit and in shade. */
function seracPic(w, h, seed) {
  const p = new Pic(w, h); const r = rng(seed); const n = Math.max(2, Math.round(w / 9));
  const tops = Array.from({ length: n + 1 }, (_, i) => Math.round(h * (0.02 + r() * 0.3) + (i === 0 || i === n ? h * 0.15 : 0)));
  for (let x = 0; x < w; x += 1) {
    const f = (x / w) * n; const i = Math.floor(f); const u = f - i;
    const top = Math.round(tops[i] + (tops[i + 1] - tops[i]) * u);
    const s = x / Math.max(1, w - 1);
    for (let y = top; y < h; y += 1) {
      let k = s < 0.3 ? 1 : s < 0.62 ? 2 : s < 0.85 ? 3 : 4;
      if (u < 0.08 && w > 14) k = Math.min(5, k + 1); // the facet edges
      if (y < top + Math.max(1, h * 0.06)) k = 0; // snow on the broken top
      else if (h2(x >> 1, y >> 2, seed) < 0.06) k = Math.max(1, k - 1);
      if (y > h * 0.9) k = Math.min(5, k + 1);
      p.set(x, y, ICE[k]);
    }
  }
  return p;
}
/** A crag: a spire of grey rock with snow on its ledges. */
function cragPic(w, h, seed, o) {
  const p = new Pic(w, h); const r = rng(seed); const peak = 0.35 + r() * 0.3;
  for (let y = 0; y < h; y += 1) {
    const v = y / h; const half = (w / 2) * Math.min(1, v * 1.15 + 0.05); const cx = w * peak + (w / 2 - w * peak) * v;
    for (let x = Math.round(cx - half); x < Math.round(cx + half); x += 1) {
      const s = (x + 0.5 - cx) / Math.max(1, half);
      let c = s < -0.35 ? ROCK[0] : s < 0.25 ? ROCK[1] : s < 0.7 ? ROCK[2] : ROCK[3];
      const ledge = (y + Math.round(s * 3)) % Math.max(4, Math.round(h / 6)) < Math.max(1, Math.round(h / 28));
      if ((o.snow !== false) && ledge && s < 0.5) c = s < 0 ? WHITE : PALE;
      p.set(x, y, c);
    }
  }
  return snowCap(p, Math.max(1, h / 14), seed);
}
/** A block of glacier ice at the forest's edge: a cube, lit top, darker faces. */
function iceBlockPic(w, h, seed, o) {
  const p = new Pic(w, h); const top = Math.max(2, Math.round(h * 0.3)); const sk = Math.round(w * 0.22);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    if (y < top) { const u = y / top; if (x < Math.round(sk * (1 - u)) || x > w - 1 - Math.round(sk * u * 0.2)) continue; p.set(x, y, o.snow !== false && u < 0.6 ? WHITE : ICE[1]); continue; }
    const front = x < w - sk * 0.8; let c = front ? (x < w * 0.25 ? ICE[2] : ICE[3]) : ICE[4];
    if (h2(x >> 1, y >> 1, seed) < 0.025) c = ICE[1]; if (y > h - 2) c = ICE[5];
    p.set(x, y, c);
  }
  return p;
}
/** A chunk of ice in the way: a pointed shard leaning, its facets lit and dark, a white glint. Tall. */
function iceChunkPic(w, h, seed, o) {
  const p = new Pic(w, h); const lean = (h2(seed, 0, 1) - 0.5) * 0.3;
  for (let y = 0; y < h; y += 1) {
    const v = y / Math.max(1, h - 1); const half = (w / 2) * Math.min(1, 0.15 + v * 1.3); const cx = w / 2 + lean * (1 - v) * w;
    for (let x = Math.round(cx - half); x < Math.round(cx + half); x += 1) {
      const s = (x + 0.5 - cx) / Math.max(1, half);
      p.set(x, y, s < -0.5 ? ICE[1] : s < 0.05 ? ICE[2] : s < 0.6 ? ICE[3] : ICE[4]);
    }
  }
  if (w > 8) { const gx = Math.round(w / 2 + lean * w * 0.5 - w * 0.15); for (let k = 0; k < Math.max(1, Math.round(h * 0.25)); k += 1) p.set(gx, Math.round(h * 0.25) + k, WHITE); }
  if (o.snow) snowCap(p, Math.max(1, h / 14), seed);
  return p;
}
/** A snowdrift: a wind-carved bank rising to a sharp crest, its cornice curling over a blue shadow. Low and wide. */
function snowdriftPic(w, h, seed) {
  const p = new Pic(w, h); const crest = 0.62 + 0.1 * (h2(seed, 2, 3) - 0.5);
  const prof = (u) => (u < crest ? Math.pow(u / crest, 0.8) : Math.max(0, 1 - Math.pow((u - crest) / (1 - crest), 0.6)));
  for (let x = 0; x < w; x += 1) {
    const u = (x + 0.5) / w; const top = Math.round(h - 1 - prof(u) * (h - 1));
    for (let y = top; y < h; y += 1) {
      const lee = u > crest; const below = y - top;
      const v = below / Math.max(1, h - top);
      let c = lee ? (below < Math.max(1, h * 0.12) ? C('#dfe9f5') : v < 0.5 ? C('#9fbbdc') : C('#86a6d0')) : (below < Math.max(1, h * 0.15) ? WHITE : v < 0.55 ? C('#e4edf8') : C('#c5d5ea'));
      if (lee && u < crest + 0.1 && below > 0 && below < h * 0.5) c = C('#6f8fc0'); // the shadow under the cornice
      if (y === h - 1) c = C('#a9bedc');
      p.set(x, y, c);
    }
  }
  return p;
}
/** A bamboo wand with a little flag, marking a crevasse's bridge (o.side +1: the flag to the right). */
function wandPic(w, h, seed, o) {
  const p = new Pic(w, h); const pole = Math.max(1, Math.round(w / 6)); const px = o.side > 0 ? 0 : w - pole;
  for (let y = 0; y < h; y += 1) for (let i = 0; i < pole; i += 1) p.set(px + i, y, y % Math.max(3, Math.round(h / 6)) === 0 ? C('#8a6a2e') : i === 0 ? C('#e8d08a') : C('#c8a85a'));
  // the flag: a pennant of bright orange (no other thing on the glacier is orange), its lower half shaded
  const fh = Math.max(3, Math.round(h * 0.34)); const fw = w - pole;
  for (let y = 0; y < fh; y += 1) { const len = Math.round(fw * (1 - Math.abs(y - fh / 2) / (fh / 2) * 0.8)); for (let i = 0; i < len; i += 1) { const x = o.side > 0 ? pole + i : w - pole - 1 - i; p.set(x, 1 + y, y < fh * 0.3 ? C('#ffa94d') : y < fh * 0.7 ? C('#fd7e14') : C('#d9480f')); } }
  return p;
}
/** A chute's ice wall, a few px of it end on (v: left or right, plain or ridged). */
function iceWallPic(w, h, seed, o) {
  const p = new Pic(w, h); const top = o.tall ? 0 : Math.round(h * 0.14);
  for (let y = top; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const s = x / Math.max(1, w - 1); const inner = o.side < 0 ? s : 1 - s;
    let k = o.side > 0 ? (inner > 0.6 ? 1 : 2) : (inner > 0.6 ? 3 : 4);
    if (h2(x, y >> 2, seed) < 0.1) k = Math.max(1, k - 1);
    if (y < top + Math.max(1, h * 0.1)) k = 0;
    p.set(x, y, ICE[k]);
  }
  return p;
}
function icePostPic(w, h, seed) { // a column of ice in a tunnel
  const p = new Pic(w, h);
  for (let y = 0; y < h; y += 1) { const half = (w / 2) * (0.7 + 0.3 * Math.abs(Math.sin(y / h * Math.PI * 2 + seed))); for (let x = Math.round(w / 2 - half); x < Math.round(w / 2 + half); x += 1) { const s = (x + 0.5 - w / 2) / half; p.set(x, y, s < -0.4 ? ICE[1] : s < 0.3 ? ICE[2] : ICE[3]); } }
  return p;
}
// the glacier's ways in
function snowArchPic(w, h, seed) { // a bridge of snow over the gap: a thick white arch, blue under its bow
  const p = new Pic(w, h); const th = Math.max(2, Math.round(w * 0.16)); const top = Math.max(2, Math.round(h * 0.3));
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const u = (x + 0.5 - w / 2) / (w / 2); const bow = top * (1 - u * u * 0.5);
    const post = x < th || x >= w - th; const beam = y < bow;
    if (!post && !beam) continue;
    const under = beam && y > bow - Math.max(1, Math.round(h * 0.06));
    p.set(x, y, under ? ICE[3] : y < Math.max(1, h * 0.08) ? WHITE : post ? (x < th / 2 || x >= w - th / 2 ? C('#eef4fb') : ICE[1]) : C('#f4f8fc'));
  }
  return p;
}
function iceCavePic(w, h, seed) { // a mouth in the ice, icicles hanging from it, deep blue inside
  const p = new Pic(w, h); const mid = w / 2;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const dx = (x + 0.5 - mid) / (w / 2); const dy = (h - y - 0.5) / h; if (dx * dx + dy * dy * 1.05 > 1) continue;
    const s = dx; p.set(x, y, y < h * 0.12 ? WHITE : s < -0.35 ? ICE[1] : s < 0.35 ? ICE[2] : ICE[3]);
  }
  const ow = w * 0.3; const ot = Math.round(h * 0.38);
  for (let y = ot; y < h; y += 1) for (let x = Math.round(mid - ow); x < Math.round(mid + ow); x += 1) {
    const u = (x + 0.5 - mid) / ow; const v = (y - ot) / (h - ot); if (v < 0.3 * (1 - Math.sqrt(Math.max(0, 1 - u * u))) * 3) continue;
    p.set(x, y, v < 0.2 ? ICE[5] : mixc(ICE[5], C('#0b1d3a'), Math.min(1, v * 1.2)));
  }
  const n = Math.max(3, Math.round(ow / 2));
  for (let i = 0; i < n; i += 1) { const x = Math.round(mid - ow + ((i + 0.5) / n) * ow * 2); const u = (x - mid) / ow; const y0 = ot + Math.round((h - ot) * 0.3 * (1 - Math.sqrt(Math.max(0, 1 - u * u))) * 3) - 1; const len = Math.round(h * (0.06 + 0.1 * h2(i, 3, seed))); for (let k = 0; k < len; k += 1) p.set(x, y0 + k, k < len / 2 ? WHITE : ICE[2]); }
  return p;
}
function moosePic(w, h, seed) { // a moose standing side on, facing the gap: a hump, a long drooping nose, broad flat antlers
  const p = new Pic(w, h); const t = pal('#9a6e4c', '#74503a', '#4e3424', '#2e1e14'); const ant = pal('#f1e3c4', '#d2b98c', '#a88e62');
  const by = Math.round(h * 0.42); const bh = Math.round(h * 0.27); const bx0 = Math.round(w * 0.04); const bx1 = Math.round(w * 0.68);
  const leg = Math.max(1, Math.round(w / 20));
  for (const [lx, d] of [[0.12, 2], [0.22, 1], [0.5, 2], [0.6, 1]]) for (let y = by + bh - 2; y < h; y += 1) for (let i = 0; i < leg; i += 1) p.set(Math.round(w * lx) + i, y, y > h - 3 ? t[3] : t[d]);
  ell(p, (bx0 + bx1) / 2, by + bh / 2, (bx1 - bx0) / 2, bh / 2, (dx, dy) => (dy < -0.45 ? t[0] : dy > 0.45 ? t[2] : t[1]));
  ell(p, bx1 - w * 0.1, by + bh * 0.15, w * 0.13, bh * 0.62, (dx, dy) => (dy < -0.35 ? t[0] : t[1])); // the hump
  // the neck forward and down, the head long, its nose drooping
  const hx = Math.round(w * 0.76); const hy = by + Math.round(bh * 0.2);
  for (let k = 0; k < Math.round(w * 0.1); k += 1) for (let j = 0; j < Math.round(bh * 0.5); j += 1) p.set(hx - Math.round(w * 0.06) + k, hy + j + Math.round(k * 0.3), t[1]);
  for (let k = 0; k < Math.round(w * 0.2); k += 1) { const hh = Math.max(2, Math.round(h * (0.1 - k / w * 0.12))); for (let j = 0; j < hh; j += 1) p.set(hx + k, hy + Math.round(k * 0.55) + j, j < hh * 0.3 ? t[0] : t[1]); }
  const nx = hx + Math.round(w * 0.2); const ny = hy + Math.round(w * 0.2 * 0.55);
  ell(p, nx, ny + h * 0.04, w * 0.04, h * 0.05, () => t[2]);
  for (let k = 0; k < Math.round(h * 0.08); k += 1) p.set(hx + Math.round(w * 0.05), hy + Math.round(h * 0.12) + k, t[2]); // the bell
  if (w > 30) p.set(hx + Math.round(w * 0.06), hy + Math.round(h * 0.03), C('#1b1430'));
  // the antlers: two broad palms spread up and out from the top of the head, tines on their rims
  const ax = hx + Math.round(w * 0.02); const ay = hy - 1;
  for (const side of [-1, 1]) {
    const len = w * 0.17; const n = Math.max(3, Math.round(len));
    for (let i = 0; i <= n; i += 1) {
      const u = i / n; const x = Math.round(ax + side * u * len); const y = Math.round(ay - u * h * 0.08 - Math.sin(u * Math.PI) * h * 0.06);
      const th = Math.max(1, Math.round(h * 0.07 * Math.sin(Math.min(1, u * 1.4) * Math.PI / 2)));
      for (let k = 0; k < th; k += 1) p.set(x, y - k, k === th - 1 ? ant[0] : u < 0.3 ? ant[2] : ant[1]);
      if (u > 0.35 && i % 2 === 0) p.set(x, y - th, ant[0]);
      if (u > 0.35 && i % 2 === 0 && h > 40) p.set(x, y - th - 1, ant[0]);
    }
  }
  return p;
}
function frozenFallPic(w, h, seed) { // a rock face with a waterfall frozen down it
  const p = new Pic(w, h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const s = x / w; if (y < h * (0.1 + 0.2 * Math.abs(s - 0.4) + 0.06 * h2(x >> 2, 0, seed))) continue;
    p.set(x, y, s < 0.3 ? ROCK[1] : s < 0.7 ? ROCK[2] : ROCK[3]);
  }
  const fx = Math.round(w * 0.22); const fw = Math.round(w * 0.5);
  for (let y = Math.round(h * 0.12); y < h; y += 1) for (let x = fx; x < fx + fw; x += 1) {
    const u = (x - fx) / fw; if (h2(x, y >> 3, seed) < 0.06) continue;
    p.set(x, y, Math.floor(u * 6 + Math.sin(y * 0.3) * 0.4) % 2 ? ICE[2] : u < 0.3 ? ICE[0] : ICE[1]);
  }
  return snowCap(p, Math.max(1, h / 16), seed);
}
function warnSignPic(w, h, seed) { // an avalanche sign: a yellow triangle with a black rim, snow tumbling in it, on a striped post
  const p = new Pic(w, h); const post = Math.max(1, Math.round(w / 8)); const th = Math.round(h * 0.55);
  for (let y = Math.round(th * 0.6); y < h; y += 1) for (let i = 0; i < post; i += 1) p.set(Math.round(w / 2 - post / 2) + i, y, Math.floor(y / Math.max(2, Math.round(h / 10))) % 2 ? C('#e03131') : WHITE);
  for (let y = 0; y < th; y += 1) { const half = (w / 2) * (y / th); for (let x = Math.round(w / 2 - half); x < Math.round(w / 2 + half); x += 1) { const edge = y >= th - Math.max(1, Math.round(th / 9)) || Math.abs(x + 0.5 - w / 2) > half - Math.max(1, Math.round(w / 10)); p.set(x, y, edge ? C('#1b1430') : C('#fcc419')); } }
  if (w >= 10) { // a slope and the snow tumbling down it
    const k = Math.max(1, Math.round(th / 10)); const yb = th - 2 * k; const x0 = Math.round(w / 2 - (w / 2) * ((yb - 1) / th) + 2 * k); const x1 = Math.round(w / 2 + (w / 2) * ((yb - 1) / th) - 2 * k);
    for (let x = x0; x < x1; x += 1) { const top = Math.round(yb - ((x - x0) / Math.max(1, x1 - x0)) * th * 0.32); for (let y = top; y < yb; y += 1) p.set(x, y, C('#1b1430')); }
    for (const [fx, fy] of [[0.36, 0.5], [0.46, 0.38], [0.54, 0.56]]) p.rect(Math.round(w * fx), Math.round(th * fy), k + (w > 30 ? 1 : 0), k + (w > 30 ? 1 : 0), C('#1b1430'));
  }
  return p;
}
function auroraPic(w, h, seed) { // the northern lights hung as an arch between two ice posts: green to violet curtains
  const p = new Pic(w, h); const post = Math.max(2, Math.round(w * 0.1)); const cols = pal('#d3f9d8', '#69db7c', '#38d9a9', '#3bc9db', '#9775fa', '#b197fc');
  for (let x = 0; x < w; x += 1) {
    const u = (x + 0.5 - w / 2) / (w / 2); const top = Math.round(h * (0.05 + 0.12 * u * u)); const len = Math.round(h * (0.3 + 0.12 * Math.sin(x * 0.7 + seed)));
    if (x < post || x >= w - post) { for (let y = top; y < h; y += 1) p.set(x, y, x < post / 2 || x >= w - post / 2 ? ICE[1] : ICE[3]); continue; }
    for (let k = 0; k < len; k += 1) { const v = k / len; if (v > 0.55 && h2(x, k, seed) < (v - 0.55) * 2.2) continue; p.set(x, top + k, cols[Math.min(5, Math.floor(v * 3 + (Math.floor(x / 3) % 2) * 0.8 + (u > 0 ? 2 : 0)))]); }
  }
  return p;
}

// ---------- Sunset Dunes ----------
function dunegrassPic(w, h, seed) { // a little sand mound with blades of dune grass
  const p = new Pic(w, h); const r = rng(seed); const mh = Math.max(1, Math.round(h * 0.28));
  ell(p, w / 2, h, w / 2, mh, (dx, dy) => (dx < -0.3 && dy < -0.3 ? SAND[0] : dx > 0.4 ? SAND[2] : SAND[1]));
  const n = Math.max(3, Math.round(w / 3)); const g = pal('#c8d87a', '#94b04c', '#6a8a3a', '#d8c890');
  for (let i = 0; i < n; i += 1) {
    const x0 = Math.round(w * (0.15 + 0.7 * r())); const len = Math.round((h - mh) * (0.5 + 0.5 * r()) + mh * 0.5); const lean = (r() - 0.5) * 0.9;
    for (let k = 0; k < len; k += 1) { const x = Math.round(x0 + lean * k * (k / len)); p.set(x, h - 1 - Math.round(mh * 0.5) - k, k > len - 2 ? g[3] : k % 4 === 0 ? g[0] : i % 2 ? g[1] : g[2]); }
  }
  return p;
}
function umbrellaPic(w, h, seed, o) { // a striped beach umbrella, a little tilted
  const p = new Pic(w, h); const [a, b] = o.cols.map(C); const pole = Math.max(1, Math.round(w / 18)); const ch = Math.round(h * 0.34); const tilt = 0.12;
  for (let y = Math.round(ch * 0.5); y < h; y += 1) for (let i = 0; i < pole; i += 1) p.set(Math.round(w / 2 + (h - y) * tilt * 0.3) + i, y, WHITE);
  const cx = w / 2 + h * tilt * 0.3 * 0.7; const n = 6;
  for (let y = 0; y < ch; y += 1) {
    const v = y / ch; const half = (w / 2) * Math.sqrt(v) * 0.98;
    for (let x = Math.round(cx - half); x < Math.round(cx + half); x += 1) {
      const u = (x + 0.5 - cx) / Math.max(1, half); const seg = Math.floor((Math.asin(CLAMP(u, -1, 1)) / Math.PI + 0.5) * n);
      let c = seg % 2 ? b : a; if (v > 0.85) c = lit(c, -0.25); else if (u < -0.4 && v < 0.6) c = lit(c, 0.2);
      p.set(x, y, c);
    }
  }
  return p;
}
function hutPic(w, h, seed, o) { // a beach hut on stilts, a thatched roof
  const p = new Pic(w, h); const roof = pal('#f2d48a', '#dcae52', '#a8742e', '#7a5220'); const rh = Math.round(h * 0.4); const st = Math.round(h * 0.22);
  const bx = Math.round(w * 0.12); const bw = w - 2 * bx;
  for (let y = h - st; y < h; y += 1) for (const sx of [bx + 1, bx + Math.round(bw / 2), bx + bw - 2]) p.set(sx, y, WOODS[3]);
  for (let y = rh - 2; y < h - st; y += 1) for (let x = bx; x < bx + bw; x += 1) p.set(x, y, x - bx < bw * 0.3 ? WOODS[1] : (x - bx) % Math.max(3, Math.round(bw / 7)) === 0 ? WOODS[3] : WOODS[2]);
  if (bw > 10) { const dw = Math.max(2, Math.round(bw / 5)); p.rect(bx + Math.round(bw * 0.6), rh + Math.round((h - st - rh) * 0.2), dw, h - st - rh - Math.round((h - st - rh) * 0.2), C('#4a3020')); }
  for (let y = 0; y < rh; y += 1) { const half = (w / 2) * (0.2 + 0.8 * (y / rh)); for (let x = Math.round(w / 2 - half); x < Math.round(w / 2 + half); x += 1) { const s = (x + 0.5 - w / 2) / half; p.set(x, y, y >= rh - 2 ? roof[3] : (x + y) % 4 === 0 ? roof[2] : s < -0.3 ? roof[0] : roof[1]); } }
  return p;
}
/** Driftwood: a silver log worn smooth, a broken branch stub, knots. Low and wide. */
function driftwoodPic(w, h, seed) {
  const p = new Pic(w, h); const lh = Math.max(2, Math.round(h * 0.62)); const y0 = h - lh;
  for (let x = 0; x < w; x += 1) {
    const u = x / Math.max(1, w - 1); const taper = Math.round(lh * 0.2 * (u < 0.1 ? 1 - u / 0.1 : u > 0.88 ? (u - 0.88) / 0.12 : 0));
    for (let y = y0 + taper; y < h - Math.round(taper / 2); y += 1) {
      const v = (y - y0) / lh;
      let c = v < 0.3 ? DRIFT[0] : v < 0.7 ? DRIFT[1] : DRIFT[2];
      if (w > 16 && h2(x >> 2, Math.round(v * 3), seed) < 0.14) c = DRIFT[3]; // the grain
      if (y === h - 1) c = DRIFT[3];
      p.set(x, y, c);
    }
  }
  const bx = Math.round(w * (0.55 + 0.15 * h2(seed, 1, 2))); const bl = Math.round(h * 0.6);
  for (let k = 0; k < bl; k += 1) for (let i = 0; i < Math.max(1, Math.round(lh / 3)); i += 1) p.set(bx + Math.round(k * 0.6) + i, y0 - k + Math.round(lh * 0.3), i === 0 ? DRIFT[0] : DRIFT[2]);
  if (w > 20) { const kx = Math.round(w * 0.28); p.set(kx, y0 + Math.round(lh / 2), DRIFT[4]); p.set(kx + 1, y0 + Math.round(lh / 2), DRIFT[3]); }
  return p;
}
/** A sandcastle: a keep with two towers, battlements, a little red flag. Tall. */
function sandcastlePic(w, h, seed) {
  const p = new Pic(w, h); const base = Math.round(h * 0.45); const tw = Math.max(2, Math.round(w * 0.28)); const fl = Math.max(2, Math.round(h * 0.2));
  const fill = (x0, y0, x1, y1) => { for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) { const s = (x - x0) / Math.max(1, x1 - x0 - 1); p.set(x, y, y === y0 ? SAND[0] : s < 0.3 ? SAND[1] : s > 0.75 ? SAND[3] : SAND[2]); } };
  fill(0, h - base, w, h); // the wall
  fill(0, fl + Math.round(h * 0.12), tw, h - base + 1); fill(w - tw, fl + Math.round(h * 0.12), w, h - base + 1); // the towers
  fill(Math.round(w / 2 - tw * 0.55), fl, Math.round(w / 2 + tw * 0.55), h - base + 1); // the keep
  const mw = Math.max(1, Math.round(w / 12));
  for (const [x0, x1, y] of [[0, tw, fl + Math.round(h * 0.12)], [w - tw, w, fl + Math.round(h * 0.12)], [Math.round(w / 2 - tw * 0.55), Math.round(w / 2 + tw * 0.55), fl], [0, w, h - base]]) for (let x = x0; x < x1; x += 1) if (Math.floor((x - x0) / mw) % 2 === 0) p.set(x, y - 1, SAND[1]);
  if (w > 12) p.rect(Math.round(w / 2 - mw), h - Math.round(base * 0.6), 2 * mw, Math.round(base * 0.6), SAND[4]); // the gate
  const fx = Math.round(w / 2); for (let k = 0; k < fl; k += 1) p.set(fx, fl - k, WOODS[3]);
  p.rect(fx + 1, 0, Math.max(1, Math.round(w / 6)), Math.max(1, Math.round(fl / 2)), RED);
  return p;
}
/** A crab: a round red shell, claws up, eyes on stalks; f: which way its legs are (two frames: it shuffles, it does not walk). */
function crabPic(w, h, seed, o) {
  const p = new Pic(w, h); const t = pal('#ffa8a8', '#fa5252', '#e03131', '#a61e1e'); const cy = h * 0.62; const rx = w * 0.3; const ry = h * 0.3;
  const leg = Math.max(1, Math.round(w / 24));
  for (const side of [-1, 1]) for (let i = 0; i < 3; i += 1) { // the legs: out and down, lifted by turns
    const up = (i + (o.f || 0)) % 2; const x0 = w / 2 + side * rx * 0.7; const y0 = cy + ry * (0.1 + i * 0.25);
    const x1 = w / 2 + side * (rx + w * 0.16); const y1 = Math.min(h - 1, y0 + h * (up ? 0.12 : 0.3));
    const n = Math.max(2, Math.round(w * 0.2));
    for (let k = 0; k <= n; k += 1) for (let j = 0; j < leg; j += 1) p.set(Math.round(x0 + (x1 - x0) * k / n), Math.round(y0 - (k < n / 2 ? k * 0.4 : (n - k) * 0.4) + (y1 - y0) * k / n) + j, t[3]);
  }
  for (const side of [-1, 1]) { // the claws, held up
    const cx = w / 2 + side * (rx + w * 0.06); const cyy = cy - ry * 1.3; const r = Math.max(1, w * 0.1);
    for (let k = 0; k < Math.round(ry); k += 1) p.set(Math.round(w / 2 + side * rx * 0.8), Math.round(cy - k), t[2]);
    ell(p, cx, cyy, r, r * 0.85, (dx, dy) => (dy > 0.2 && Math.abs(dx) < 0.25 ? null : dx * side < -0.3 ? t[1] : t[2]));
  }
  ell(p, w / 2, cy, rx, ry, (dx, dy) => (dx + dy < -0.7 ? t[0] : dy > 0.5 ? t[3] : dx > 0.5 ? t[2] : t[1]));
  for (const side of [-1, 1]) { const ex = Math.round(w / 2 + side * rx * 0.35); const k = Math.max(1, Math.round(h * 0.12)); for (let j = 0; j < k; j += 1) p.set(ex, Math.round(cy - ry) - j, t[2]); p.set(ex, Math.round(cy - ry) - k, C('#1b1430')); if (w > 30) p.set(ex + 1, Math.round(cy - ry) - k, C('#1b1430')); }
  return p;
}
function duneWallPic(w, h, seed, o) { // a chute's bank of sand, a few px of it end on, grass on its top
  const p = new Pic(w, h); const top = o.tall ? 0 : Math.round(h * 0.16);
  for (let y = top; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const s = x / Math.max(1, w - 1); const inner = o.side < 0 ? s : 1 - s;
    let k = o.side > 0 ? (inner > 0.6 ? 1 : 2) : (inner > 0.6 ? 2 : 3);
    if ((y + Math.round(x * 0.5)) % Math.max(3, Math.round(h / 7)) === 0) k += 1; // the wind's lines
    p.set(x, y, SAND[CLAMP(k, 0, 4)]);
  }
  const g = pal('#c8d87a', '#94b04c', '#6a8a3a');
  for (let x = 0; x < w; x += 1) if (h2(x, 1, seed) < 0.55) { const len = Math.max(1, Math.round(h * 0.12 * h2(x, 2, seed))); for (let k = 0; k < len; k += 1) p.set(x, top - k, g[(x + k) % 3]); }
  return p;
}
function pilingPic(w, h, seed) { // a wooden piling, barnacles at its foot
  const p = new Pic(w, h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const s = x / Math.max(1, w - 1); p.set(x, y, y > h * 0.78 ? (h2(x, y, seed) < 0.5 ? C('#e9ecef') : C('#868e96')) : s < 0.3 ? WOODS[1] : s > 0.7 ? WOODS[4] : WOODS[3]); }
  for (let x = 0; x < w; x += 1) p.set(x, 0, WOODS[0]);
  return p;
}
// the dunes' ways in
function duneArchPic(w, h, seed) { // a tunnel through a dune: a sand mound, a dark round mouth, grass on top
  const p = new Pic(w, h); const mid = w / 2;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const dx = (x + 0.5 - mid) / (w / 2); const dy = (h - y - 0.5) / h; if (dx * dx + dy * dy * 1.1 > 1) continue;
    const L = -(dx * 0.7 + (0.6 - dy)); p.set(x, y, L > 0.3 ? SAND[0] : L > -0.25 ? SAND[1] : L > -0.7 ? SAND[2] : SAND[3]);
  }
  const ow = w * 0.27; const ot = Math.round(h * 0.4);
  for (let y = ot; y < h; y += 1) for (let x = Math.round(mid - ow); x < Math.round(mid + ow); x += 1) { const u = (x + 0.5 - mid) / ow; const v = (y - ot) / (h - ot); if (v < 0.9 * (1 - Math.sqrt(Math.max(0, 1 - u * u)))) continue; p.set(x, y, v < 0.15 ? SAND[4] : C('#3a2414')); }
  const g = pal('#c8d87a', '#94b04c', '#6a8a3a'); const r = rng(seed);
  for (let i = 0; i < Math.max(3, Math.round(w / 6)); i += 1) { const x0 = Math.round(mid + (r() - 0.5) * w * 0.6); let y0 = 0; while (y0 < h && !p.on(x0, y0)) y0 += 1; const len = Math.round(h * (0.1 + 0.1 * r())); for (let k = 0; k < len; k += 1) p.set(x0 + Math.round((r() - 0.5) * k * 0.4), y0 - k, g[k % 3]); }
  return p;
}
function driftPostPic(w, h, seed) { // a gnarled driftwood post standing
  const p = new Pic(w, h);
  for (let y = 0; y < h; y += 1) { const v = y / h; const half = (w / 2) * (0.55 + 0.25 * Math.sin(v * 7 + seed) * (1 - v)); const cx = w / 2 + Math.sin(v * 4 + seed) * w * 0.12; for (let x = Math.round(cx - half); x < Math.round(cx + half); x += 1) { const s = (x + 0.5 - cx) / Math.max(1, half); p.set(x, y, s < -0.3 ? DRIFT[0] : s < 0.4 ? DRIFT[1] : DRIFT[3]); } }
  const bx = Math.round(w * 0.6); for (let k = 0; k < Math.round(h * 0.18); k += 1) p.set(bx + Math.round(k * 0.8), Math.round(h * 0.25) - Math.round(k * 0.6), DRIFT[2]);
  return p;
}
function tidePoolPic(w, h, seed) { // dark wet rocks with weed and pale barnacles
  const p = new Pic(w, h); const t = pal('#8a8f96', '#5c636c', '#3e444c', '#2a2f36');
  ell(p, w / 2, h, w / 2, h * 0.95, (dx, dy) => (dx + dy < -0.8 ? t[0] : dx > 0.4 ? t[2] : t[1]));
  for (let x = 0; x < w; x += 1) { let y0 = 0; while (y0 < h && !p.on(x, y0)) y0 += 1; if (h2(x, 0, seed) < 0.45) for (let k = 0; k < Math.max(1, Math.round(h * 0.25)); k += 1) p.set(x, y0 + k, k % 2 ? C('#2f9e44') : C('#69db7c')); }
  // (barnacles: little pale knobs in a few clusters low on the rock, each with a dark dot of a mouth when big enough)
  if (w > 10) {
    const u = Math.max(1, Math.round(w / 22));
    for (let k = 0; k < 14; k += 1) {
      const x = Math.round(w * (0.2 + 0.6 * h2(k, 1, seed))); const y = Math.round(h * (0.5 + 0.38 * h2(k, 2, seed)));
      if (!p.on(x, y) || !p.on(x + u, y + u)) continue;
      p.rect(x, y, u, u, C(k % 3 ? '#e9e4d8' : '#cfc8b8'));
      if (u > 1) p.set(x + (u >> 1), y + (u >> 1), C('#5c636c'));
    }
  }
  return p;
}
function pierPic(w, h, seed) { // the pier over the way: pilings, braces, a deck and its rail
  const p = new Pic(w, h); const deck = Math.round(h * 0.18); const rail = Math.round(h * 0.1); const pile = Math.max(2, Math.round(w * 0.08));
  for (const x0 of [0, Math.round(w * 0.12), w - Math.round(w * 0.12) - pile, w - pile]) for (let y = rail + deck; y < h; y += 1) for (let i = 0; i < pile; i += 1) p.set(x0 + i, y, y > h * 0.82 ? (h2(i, y, seed) < 0.5 ? C('#e9ecef') : C('#868e96')) : i < pile / 2 ? WOODS[2] : WOODS[4]);
  for (const [xa, xb] of [[0, Math.round(w * 0.12) + pile], [w - Math.round(w * 0.12) - pile, w]]) { const n = Math.max(3, Math.round(h * 0.5)); for (let i = 0; i <= n; i += 1) { const y = rail + deck + Math.round((h * 0.5 * i) / n); p.set(Math.round(xa + ((xb - xa) * i) / n), y, WOODS[3]); p.set(Math.round(xb - ((xb - xa) * i) / n), y, WOODS[3]); } }
  for (let y = rail; y < rail + deck; y += 1) for (let x = 0; x < w; x += 1) p.set(x, y, y === rail ? WOODS[0] : y > rail + deck - 2 ? WOODS[4] : x % Math.max(3, Math.round(w / 12)) === 0 ? WOODS[3] : WOODS[1]);
  for (let x = 0; x < w; x += 1) { p.set(x, 0, WOODS[1]); if (x % Math.max(4, Math.round(w / 8)) === 0) for (let y = 0; y < rail; y += 1) p.set(x, y, WOODS[2]); }
  return p;
}
function seaStackPic(w, h, seed) { // a rock pillar from the sand, a tiny crab on its top
  const p = new Pic(w, h); const t = pal('#c9a27a', '#a0784e', '#7a5636', '#553a24'); const ct = Math.round(h * 0.18);
  for (let y = ct; y < h; y += 1) { const v = (y - ct) / (h - ct); const half = (w / 2) * (0.6 + 0.4 * v) * (0.9 + 0.1 * Math.sin(y * 0.5 + seed)); for (let x = Math.round(w / 2 - half); x < Math.round(w / 2 + half); x += 1) { const s = (x + 0.5 - w / 2) / half; p.set(x, y, (y + Math.round(s * 2)) % Math.max(3, Math.round(h / 8)) === 0 ? t[3] : s < -0.4 ? t[0] : s < 0.3 ? t[1] : t[2]); } }
  if (w >= 8) { const c = crabPic(Math.max(4, Math.round(w * 0.7)), Math.max(3, ct + 1), seed, { f: 0 }); p.stamp(c, Math.round((w - c.w) / 2), 0); }
  return p;
}
function hullPic(w, h, seed) { // a wrecked ship's hull on its side: curved planks, a hole through, a broken mast
  const p = new Pic(w, h); const t = pal('#a8784c', '#865a36', '#64401f', '#432a12'); const top = Math.round(h * 0.3);
  for (let x = 0; x < w; x += 1) {
    const u = (x + 0.5 - w / 2) / (w / 2); const yt = top + Math.round(h * 0.2 * u * u) + (h2(x >> 2, 0, seed) < 0.2 ? Math.round(h * 0.05) : 0);
    for (let y = yt; y < h; y += 1) { const v = (y - yt) / (h - yt); let c = (y - yt) % Math.max(3, Math.round(h / 9)) === 0 ? t[3] : u < -0.4 ? t[0] : u < 0.4 ? t[1] : t[2]; if (v > 0.85) c = t[3]; p.set(x, y, c); }
  }
  const ow = w * 0.22; const oy = Math.round(h * 0.52);
  ell(p, w / 2, oy + (h - oy) / 2 + 2, ow, (h - oy) / 2 + 2, (dx, dy) => (Math.hypot(dx, dy) > 0.85 ? C('#2a1a0c') : C('#120a06')));
  const mx = Math.round(w * 0.3); for (let k = 0; k < top + Math.round(h * 0.1); k += 1) for (let i = 0; i < Math.max(1, Math.round(w / 40)); i += 1) p.set(mx + i + Math.round(k * 0.15), top + Math.round(h * 0.1) - k, t[2]);
  for (let y = 0; y < Math.round(h * 0.16); y += 1) for (let x = 0; x < Math.round(w * 0.12 * (1 - y / (h * 0.16))); x += 1) p.set(mx + Math.round(w * 0.04) + x, Math.round(h * 0.06) + y, y % 3 ? C('#e9d8b4') : C('#c8b088'));
  return p;
}

// ---------- the hills ----------
/** Each finished hill: kinds(L, T) adds its own things to K (T: skiart.js's painters); its ways in; its chutes' floors; its ground; its texture. */
export const HILL_LOOKS = {
  'bg-castle': {
    kinds(L, T) {
      const snow = L.snow; const autumn = L.autumn;
      const oak = snow
        ? { life: (v) => [58 + v * 6, 78 + v * 8], paint: (w, h, s, o) => bareTree(w, h, s, pal('#8a6a54', '#4a3428'), { snow: true, depth: T.SIZES[o.k] < 0.3 ? 2 : T.SIZES[o.k] < 0.6 ? 3 : 4 }), sink: 1, n: 3 }
        : { life: (v) => [58 + v * 6, 78 + v * 8], paint: (w, h, s) => crownSteps(w, h, s, { leaf: autumn ? AUTUMN : LEAF, trunk: BARK }, {}), sink: 1, n: 3 };
      const wall = (o2) => ({ life: () => [14, 44], paint: (w, h, s, o) => wallPic(w, h, s, { side: o.v % 2 ? 1 : -1, merlon: o.v >= 2, snow, ...o2(o) }), sink: 0, n: 4 });
      return {
        oak,
        cypress: { life: (v) => [22 + v * 3, 62 + v * 8], paint: (w, h, s) => cypressPic(w, h, s, { snow, autumn }), sink: 1, n: 3 },
        haystack: { life: (v) => [44 + v * 5, 40 + v * 4], paint: (w, h, s) => haystackPic(w, h, s, { snow, autumn }), sink: 1, n: 3 },
        pennant: { life: () => [28, 78], paint: (w, h, s, o) => pennantPic(w, h, s, { cols: [['#e64980', '#ffd43b'], ['#7048e8', '#ffd43b'], ['#1c7ed6', '#ffffff']][o.v], f: o.f }), sink: 1, n: 3, frames: 2, fps: 3 },
        tower: { life: (v) => [46 + v * 6, 122 + v * 12], paint: (w, h, s, o) => towerPic(w, h, s, { snow, v: o.v }), sink: 1, n: 3 },
        keep: { life: (v) => [104 + v * 10, 66 + v * 6], paint: (w, h, s, o) => keepPic(w, h, s, { snow, v: o.v }), sink: 1, n: 2 },
        // in the way: tall, round, low and wide
        barrel: { life: (v) => [22 + v * 2, 28 + v * 2], paint: (w, h, s) => barrelPic(w, h, s, { snow }), ink: 4, sink: 1, n: 3 },
        hay: { life: (v) => [28 + v * 2, 26 + v * 2], paint: (w, h, s) => hayBalePic(w, h, s, { snow }), ink: 4, sink: 1, n: 3 },
        stone: { life: (v) => [44 + v * 4, 20 + v * 2], paint: (w, h, s) => cutStonePic(w, h, s, { snow }), ink: 4, sink: 1, n: 3 },
        post: { life: () => [16, 40], paint: (w, h, s) => pillarPic(w, h, s, { snow }), sink: 1 },
        // the alleys: walls (left, right; low, a battlement), torches (two frames), banners, the gate arch
        wall: wall(() => ({})),
        torch: { ...wall((o) => ({ torch: o.f || 0 })), n: 2, frames: 2, fps: 6 },
        wallflag: { ...wall((o) => ({ flag: o.v % 2 ? ['#7048e8', '#ffd43b'] : ['#e64980', '#ffd43b'] })), n: 2 },
        gatearch: { life: () => [2 * 2 * 44 + 2 * 2 * 6 + 2, 104], paint: (w, h, s) => gateArchPic(w, h, s, { snow }), sink: 0 },
      };
    },
    wayins: {
      drawbridge: (o) => ({ life: [84, 72], paint: (w, h, s) => drawbridgePic(w, h, s, o) }),
      passage: (o) => ({ life: [84, 66], paint: (w, h, s) => passagePic(w, h, s, o) }),
      moat: (o, T) => ({ life: [88, 32], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.32, paint: (a, b, q) => moatWallPic(a, b, q, o) }) }),
      market: (o, T) => ({ life: [104, 62], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.36, flip: false, paint: (a, b, q) => stallPic(a, b, q, { ...o, cols: q === s ? ['#e03131', '#ffffff'] : ['#1c7ed6', '#ffd43b'] }) }) }),
      'tower-slide': (o, T) => ({ life: [84, 100], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.26, paint: (a, b, q) => slimTowerPic(a, b, q, o) }), launch: { life: [64, 32], paint: (w, h, s) => T.kickerPic(w, h, s, { face: pal('#f2d49a', '#d9a066', '#c08040', '#8a5a34', '#5e3a1c'), mark: '#e03131', dark: '#fcc419', bales: true }) } }),
      'dragon-lair': (o) => ({ life: [96, 74], paint: (w, h, s) => lairPic(w, h, s, o) }),
    },
    floors: { drawbridge: { under: 'moat', deck: 'plank', hi: 'plankHi' }, moat: { bank: 'stone', bankLo: 'stoneLo' }, market: { line: 'plankHi' } },
    side: 'wall',
  },
  'bg-fjord': {
    kinds(L, T) {
      const snow = L.snow;
      return {
        spruce: { life: (v) => [36 + v * 5, 88 + v * 12], paint: (w, h, s) => pineTree(w, h, s, { leaf: SPRUCE, trunk: DARKBARK }, { snow: true }), sink: 1, n: 3 },
        serac: { life: (v) => [44 + v * 6, 74 + v * 10], paint: (w, h, s) => seracPic(w, h, s), sink: 1, n: 3 },
        crag: { life: (v) => [58 + v * 6, 64 + v * 8], paint: (w, h, s) => cragPic(w, h, s, {}), sink: 1, n: 3 },
        iceblock: { life: (v) => [40 + v * 4, 34 + v * 4], paint: (w, h, s) => iceBlockPic(w, h, s, {}), sink: 1, n: 3 },
        // in the way: tall, round, low and wide
        ice: { life: (v) => [20 + v * 2, 32 + v * 3], paint: (w, h, s) => iceChunkPic(w, h, s, { snow }), ink: 4, sink: 1, n: 3 },
        rock: { life: (v) => [26 + v * 3, 19 + v * 2], paint: (w, h, s) => T.rockPic(w, h, s, { snow: true, tones: ROCK }), ink: 4, sink: 1, n: 3 },
        snowdrift: { life: (v) => [52 + v * 4, 20 + v * 2], paint: (w, h, s) => snowdriftPic(w, h, s), ink: 4, sink: 1, n: 3 },
        post: { life: () => [16, 40], paint: (w, h, s) => icePostPic(w, h, s), sink: 1 },
        wand: { life: () => [17, 54], paint: (w, h, s, o) => wandPic(w, h, s, { side: o.v ? -1 : 1 }), sink: 1, foot: 'pole', n: 2 },
        icewall: { life: () => [16, 46], paint: (w, h, s, o) => iceWallPic(w, h, s, { side: o.v % 2 ? 1 : -1, tall: o.v >= 2 }), sink: 0, n: 4 },
      };
    },
    wayins: {
      'snow-bridge': () => ({ life: [80, 44], paint: (w, h, s) => snowArchPic(w, h, s) }),
      'ice-cave': () => ({ life: [88, 70], paint: (w, h, s) => iceCavePic(w, h, s) }),
      moose: (o, T) => ({ life: [108, 74], paint: (w, h, s) => { const p = new Pic(w, h); p.stamp(moosePic(Math.round(w * 0.42), h, s), 0, 0); const sp = pineTree(Math.round(w * 0.18), Math.round(h * 0.86), s + 3, { leaf: SPRUCE, trunk: DARKBARK }, { snow: true }); p.stamp(sp, w - sp.w, h - sp.h); return p; } }),
      'frozen-falls': (o, T) => ({ life: [94, 78], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.34, paint: (a, b, q) => frozenFallPic(a, b, q) }) }),
      avalanche: (o, T) => ({ life: [76, 62], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.3, flip: false, paint: (a, b, q) => warnSignPic(a, b, q) }), launch: { life: [64, 32], paint: (w, h, s) => T.kickerPic(w, h, s, { mark: '#4dabf7', dark: '#1c3f7a' }) } }),
      aurora: () => ({ life: [96, 96], paint: (w, h, s) => auroraPic(w, h, s) }),
    },
    floors: { 'snow-bridge': { under: 'crack', deck: 'bridgeSnow', hi: 'crackHi' }, 'frozen-falls': { bank: 'iceWall', bankLo: 'crackWall' }, aurora: { line: 'aurora' } },
    side: 'icewall',
  },
  'bg-sunset': {
    kinds(L, T) {
      const trunk = pal('#c9955f', '#8a5a38');
      return {
        palm: { life: (v) => [58 + v * 6, 96 + v * 12], paint: (w, h, s, o) => palmTree(w, h, s, { leaf: PALM, trunk }, [0.22, -0.2, 0.12][o.v], Math.max(1, Math.round(w / 22))), sink: 1, n: 3 },
        dunegrass: { life: (v) => [34 + v * 4, 26 + v * 3], paint: (w, h, s) => dunegrassPic(w, h, s), sink: 1, n: 3 },
        umbrella: { life: () => [42, 50], paint: (w, h, s, o) => umbrellaPic(w, h, s, { cols: [['#e03131', '#ffffff'], ['#1c7ed6', '#ffffff'], ['#fab005', '#ff6b6b']][o.v] }), sink: 1, n: 3 },
        hut: { life: (v) => [72 + v * 6, 62 + v * 4], paint: (w, h, s, o) => hutPic(w, h, s, o), sink: 1, n: 2 },
        // in the way: tall, round, low and wide
        sandcastle: { life: (v) => [28 + v * 2, 34 + v * 3], paint: (w, h, s) => sandcastlePic(w, h, s), ink: 4, sink: 1, n: 3 },
        crab: { life: (v) => [32 + v * 2, 22 + v * 2], paint: (w, h, s, o) => crabPic(w, h, s, { f: o.f }), ink: 4, sink: 1, n: 3, frames: 2, fps: 4 },
        driftwood: { life: (v) => [54 + v * 4, 18 + v * 2], paint: (w, h, s) => driftwoodPic(w, h, s), ink: 4, sink: 1, n: 3 },
        post: { life: () => [14, 40], paint: (w, h, s) => pilingPic(w, h, s), sink: 1 },
        dunewall: { life: () => [18, 40], paint: (w, h, s, o) => duneWallPic(w, h, s, { side: o.v % 2 ? 1 : -1, tall: o.v >= 2 }), sink: 0, n: 4 },
      };
    },
    wayins: {
      'dune-tunnel': () => ({ life: [90, 62], paint: (w, h, s) => duneArchPic(w, h, s) }),
      driftwood: (o, T) => ({ life: [76, 58], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.2, paint: (a, b, q) => driftPostPic(a, b, q) }), launch: { life: [64, 32], paint: (w, h, s) => T.kickerPic(w, h, s, { face: DRIFT.concat([C('#4a3e30')]), mark: '#ffffff', dark: '#1c7ed6', bales: true }) } }),
      'tide-flat': (o, T) => ({ life: [88, 34], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.32, paint: (a, b, q) => tidePoolPic(a, b, q) }) }),
      pier: () => ({ life: [100, 78], paint: (w, h, s) => pierPic(w, h, s) }),
      'crab-path': (o, T) => ({ life: [84, 66], paint: (w, h, s) => T.pairPic(w, h, s, { part: 0.22, paint: (a, b, q) => seaStackPic(a, b, q) }) }),
      shipwreck: () => ({ life: [116, 82], paint: (w, h, s) => hullPic(w, h, s) }),
    },
    floors: { 'tide-flat': { ice: 'wet', bank: 'foam', bankLo: 'wetHi' }, pier: { under: 'sea', deck: 'plank', hi: 'plankHi' }, 'crab-path': { ice: 'lane', line: 'wet' } },
    side: 'dunewall',
  },
  ...MORE_LOOKS, // (Cinder Cone, Mudslide Gully, Red Rock Dunes: js/skihills2.js)
  ...LAST_LOOKS, // (Crater Rim, Rainbow Slide, Golden Comet Trail: js/skihills3.js)
};

/**
 * The finished hills' ground: tones (added to skiart.js's), and a texture: dashes of a few colors
 * strewn on the ground beside the piste (and off the snow band), a world cell at a time.
 *   tex: { mats, n (dashes a cell row), cz (a cell row's depth), len [min, max] (a dash's length), piste (on the piste too, off the band), dz (rows finer than this) }
 */
export function hillGround(map, season, L) {
  const common = { stone: '#bcc2cc', stoneLo: '#7c8492', moat: '#2f5d6e', plank: '#a87444', plankHi: '#d9a066', sea: '#2f9fb0', crack: '#1c3f7a', crackWall: '#4a90d0', crackHi: '#bfe3ff', bridgeSnow: '#ffffff', iceWall: '#a5d8ff', aurora: '#69db7c', wet: '#d19d72', wetHi: '#ffeaa0', wetPink: '#f7b2a6', damp: '#e8c48a', shallow: '#3bc9db', foam: '#ffffff' };
  if (map === 'bg-castle') {
    if (L.hill.snowy) return { tones: common, tex: null };
    if (season === 'autumn') return { tones: { ...common, tex0: '#d9480f', tex1: '#ffd43b', tex2: '#a61e4d' }, tex: { mats: ['tex0', 'tex1', 'tex2'], n: 6, cz: 2, len: [1.5, 2.5], piste: true, dz: 1.6 } };
    return { tones: { ...common, tex0: '#2f8a3a', tex1: '#a9e88c', tex2: '#2f8a3a' }, tex: { mats: ['tex0', 'tex1', 'tex2'], n: 6, cz: 2, len: [1.2, 2], piste: true, dz: 1.6 } };
  }
  // (the glacier's far snow fades to a pale lilac rose, still snow: the sky keeps its peach)
  if (map === 'bg-fjord') return { tones: { ...common, tex0: '#a9cdee', tex1: '#7fb0de', tex2: '#c8e0f5', hazeTo: '#e6dce9' }, tex: { mats: ['tex1', 'tex2', 'tex0'], n: season === 'winter' ? 3 : 6, cz: 5, len: [4, 12], piste: false, dz: 2.6, thin: 2 } };
  if (map === 'bg-sunset') return { tones: { ...common, tex0: '#dcae68', tex1: '#fff6d0', tex2: '#dcae68' }, tex: { mats: ['tex0', 'tex1'], n: 8, cz: 4, len: [10, 24], piste: true, dz: 2.6, thin: 1.4 } };
  return moreGround(map, season, L, common) || lastGround(map, season, L, common);
}
