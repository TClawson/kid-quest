// The shapes that say "Buccaneer Bay" from far away, for more than one picture: Skull Rock, a
// pirate ship and a house made of an upturned ship. The fishing lake (js/lakelooks.js) paints them
// in its fine pixels, the toddler games (js/littlescenes.js) in their art pixels.
//
// Each is painted with set(x, y, '#rrggbb') and sizes itself. Lit from the upper left, edges in a
// darker shade of their own color, no ink. o.haze and o.t: the air's color, and how far the thing
// is faded into it. o.g: the grain, how many pixels wide the finest texture is (the toddler games: 2).
import { mix, h2, vnoise, bayer, clamp } from './pixelkit.js';
import { PR } from './pirateart.js';

const faded = (o) => { const kept = new Map(); return (c) => { if (!o.t) return c; let v = kept.get(c); if (!v) { v = mix(c, o.haze, o.t); kept.set(c, v); } return v; }; };
/** The tone at v along a ramp, dithered in grains between its neighbours. */
const tone = (ramp, v, x, y, g) => ramp[clamp(Math.floor(v + (g > 1 ? (h2(Math.floor(x / g), Math.floor(y / g), 5) - 0.5) * 0.5 + 0.5 : bayer(x, y))), 0, ramp.length - 1)];
const SCREAM = ['.WWWWW.', 'WWWWWWW', 'W..W..W', 'WWW.WWW', '.WWWWW.', '.W.W.W.'];
const GRIN = ['.WWW.', 'W.W.W', 'WWWWW', '.W.W.'];

/** A jolly roger, w x h, blown to the right of (x, y). */
export function jollyRoger(set, x, y, w, h, F = (c) => c) {
  const S = w >= 15 ? SCREAM : GRIN; const sx = Math.round((w - S[0].length) / 2); const sy = Math.round((h - S.length) / 2);
  for (let i = 0; i < w; i += 1) for (let j = 0; j < h; j += 1) {
    const wavy = Math.round(Math.sin((i / w) * 5.5) * Math.min(1.4, h * 0.12) * (i / w + 0.3)); if (i === w - 1 && j % 3 === 1) continue;
    const bone = S[j - sy]?.[i - sx] === 'W';
    set(x + i, y + j + wavy, F(bone ? PR.bone[3] : Math.cos((i / w) * 5.5) > 0.35 ? '#3a3850' : PR.iron[0]));
  }
}

/** Skull Rock, about 2 R wide and 2.3 R high, standing on row base; o.lamps: lanterns lit in its eyes. */
export function skullRock(set, cx, base, R, o = {}) {
  const F = faded(o); const g = o.g || 1; const K = PR.rock; const n = (x, y, s, k) => vnoise(x / g, y / g, s / g, k);
  const eye = (u, v) => Math.min(((u + 0.4) / 0.27) ** 2 + ((v - 1.2 + (u + 0.4) * 0.25) / 0.25) ** 2, ((u - 0.38) / 0.25) ** 2 + ((v - 1.2 - (u - 0.38) * 0.25) / 0.25) ** 2);
  const half = (v) => {
    const dome = v > 0.72 && v < 2.32 ? Math.sqrt(Math.max(0, 1 - ((v - 1.42) / 0.9) ** 2)) : 0;
    const cheek = v > 0.5 && v < 1.2 ? 0.86 - 0.5 * Math.max(0, 0.78 - v) : 0;
    const jaw = v <= 0.62 ? 0.6 + 0.05 * Math.sin(v * 9) : 0;
    const foot = v < 0.2 ? 1.12 - v * 2 : 0;
    return Math.max(dome, cheek, jaw, foot);
  };
  const y0 = Math.round(base - 2.36 * R);
  for (let y = y0; y < base; y += 1) {
    const v = (base - y - 0.5) / R; const hw = half(v); if (hw <= 0) continue;
    for (let x = Math.floor(cx - 1.25 * R); x <= cx + 1.25 * R; x += 1) {
      const u = (x + 0.5 - cx) / R; const wob = (n(x, y, 7, 31) - 0.5) * 0.1; if (Math.abs(u) > hw + wob) continue;
      const e = eye(u, v); const nose = v > 0.76 && v < 1.03 && Math.abs(u + 0.01) < 0.17 * ((1.05 - v) / 0.28) && !(v < 0.84 && Math.abs(u) < 0.03);
      if (e < 1 || nose) { // the hollows: dark, a little light on the lower lip
        const deep = nose ? 0 : e; set(x, y, F(deep > 0.72 && v < 1.12 ? K[1] : o.lamps && !nose && e < 0.12 ? PR.lit[2] : o.lamps && !nose && e < 0.34 ? PR.lit[1] : o.lamps && !nose && e < 0.6 ? '#7a4048' : '#1e1a34')); continue;
      }
      // round the dome, the brow standing out over the eyes, the cheeks sunk in
      let L = 3.5 - u * 1.5 + (v - 1.35) * 1.5;
      if (e < 1.7) L += v > 1.24 ? 1.3 : v < 1.08 ? 0.5 : -0.2;
      if (v < 0.78 && v > 0.48) L -= 0.9 * Math.min(1, Math.abs(u) / 0.45); else if (v <= 0.48) L += 0.3;
      if (Math.abs(u) > hw - 0.12 && u > 0) L -= 1.2; else if (Math.abs(u) > hw - 0.1) L += 0.4;
      L += (n(x, y * 1.8, 9, 32) - 0.5) * 2; // ledges in the stone
      const crack = Math.abs(n(x, y * 0.6, 15, 33) - 0.5) < 0.016 && v > 0.9; if (crack) L -= 1.6;
      if (v > 0.24 && v < 0.5 && Math.abs(u) < 0.52) { // the teeth
        const q = ((u + 0.52) / 1.04) * 6; const f = q - Math.floor(q); const chip = Math.floor(q) === 4 ? 0.13 : 0;
        if (v < 0.265 + chip || f < Math.max(0.16, 1 / (R * 0.17)) * 0.9) { set(x, y, F('#1e1a34')); continue; }
        L = 5.6 - f * 1.6 - u * 0.6 - (v > 0.45 ? 1.2 : 0);
      }
      let c = tone(K, L, x, y, g);
      // jungle on its head, hanging down in vines, and round its feet
      const vine = n(x, 3, 4, 34); const cap = 1.86 + 0.2 * u * u - (vine > 0.55 ? (vine - 0.55) * 2.6 : 0) + (n(x, y, 5, 35) - 0.5) * 0.12;
      const low = 0.16 + 0.34 * Math.max(0, Math.abs(u) - 0.5) + (n(x, 8, 5, 36) - 0.5) * 0.22;
      if (v > cap || v < low) c = PR.leaf[clamp(Math.round((v > cap ? 3.6 : 2.6) - u * 1.3 + (n(x, y, 3.2, 37) - 0.5) * 5 - (v > cap && v < cap + 0.07 ? 1.5 : 0)), 0, 6)];
      set(x, y, F(c));
    }
  }
}

/**
 * A pirate ship at anchor, its waterline on row base, hull L long, its masts about 0.92 L high,
 * its bow to the right (o.flip: to the left).
 */
export function pirateShip(set0, x0, base, L, o = {}) {
  const F = faded(o); const g = o.g || 1; const T = PR.tar; const G = PR.gold; const S = PR.sail;
  const set = (u, h, c) => { const x = Math.round(u); set0(o.flip ? x0 + L - x : x0 + x, base - 1 - Math.round(h), F(c)); };
  const line = (u0, h0, u1, h1, c, w = 1) => { const n = Math.ceil(Math.hypot(u1 - u0, h1 - h0) * 1.3); for (let i = 0; i <= n; i += 1) for (let k = 0; k < w; k += 1) set(u0 + ((u1 - u0) * i) / n + k, h0 + ((h1 - h0) * i) / n, c); };
  const deck = (q) => L * (q < 0.13 ? 0.29 : q < 0.3 ? 0.225 : q < 0.76 ? 0.15 + 0.03 * ((q - 0.5) / 0.26) ** 2 : 0.2 + (q - 0.76) * 0.12);
  const masts = [[0.2, 0.68, 0.24], [0.5, 0.92, 0.33], [0.77, 0.76, 0.27]]; const w = Math.max(1, Math.round(L / 60));
  // the ropes behind the sails
  const rope = mix(T[3], S[1], 0.35);
  line(L * 1.13, L * 0.36, L * 0.77, L * 0.74, rope); line(L * 1.05, L * 0.31, L * 0.77, L * 0.52, rope); line(L * 0.77, L * 0.74, L * 0.5, L * 0.6, rope); line(L * 0.5, L * 0.9, L * 0.2, L * 0.5, rope); line(L * 0.2, L * 0.66, L * 0.01, L * 0.29, rope);
  for (const [q, h] of masts) for (const s of [-1, 1]) line(L * (q + s * 0.055), deck(q), L * q, L * h * 0.72, rope);
  // the bowsprit
  line(L * 0.93, L * 0.215, L * 1.15, L * 0.37, T[1], w); line(L * 0.93, L * 0.215 + 1, L * 1.15, L * 0.37 + 1, T[4], w);
  for (const [q, h, sw] of masts) {
    const X = L * q; for (let y = deck(q) - 2; y < L * h; y += 1) for (let k = 0; k <= w; k += 1) set(X + k, y, k ? T[1] : T[4]);
    // the sails, three yards of canvas full of wind
    const tiers = [[0.36, 0.57, 1], [0.6, 0.8, 0.78], [0.83, 0.97, 0.52]];
    tiers.forEach(([lo, hi, k], ti) => {
      if (ti === 2 && L < 50) return;
      const y1 = L * h * hi; const y2 = Math.max(deck(q) + 2, L * h * lo); const W = L * sw * k; const H = y1 - y2; const dark = q === 0.5 && ti === 1 && !o.white;
      for (let j = 0; j <= H; j += 1) {
        const f = j / H; const belly = Math.sin(Math.PI * Math.min(1, f * 0.62 + 0.08)) * L * 0.028; const ww = (W / 2) * (0.88 + 0.12 * f);
        for (let i = Math.round(-ww); i <= Math.round(ww); i += 1) {
          const s = i / ww; if (f > 0.9 && Math.abs(s) < 0.72 && (f - 0.9) * 10 > 0.35 + Math.abs(s) * 0.9) continue; // the foot's curve
          let t = 3.9 - f * 1.5 - Math.max(0, s) * 1.5 + (Math.abs(s + 0.35) < 0.3 ? 0.5 : 0);
          if (L >= 60 && Math.abs(((s + 1) * 2.5) % 1 - 0.5) > 0.5 - 0.6 / ww * 2.5) t -= 0.8; // seams
          if (s > 1 - 2.4 / ww || f > 0.93) t -= 0.9;
          const D = [PR.iron[0], PR.iron[0], '#2a2740', PR.iron[1], '#45425c'];
          set(X + i + belly, y1 - j, tone(dark ? D : S, clamp(t, 0, 4), i, j, g));
        }
      }
      if (dark) { const B = H >= 11 ? SCREAM : GRIN; const bx = X + L * 0.026 - B[0].length / 2 + 0.5; const by = y1 - H * 0.5 + B.length / 2; B.forEach((row, j) => { for (let i = 0; i < row.length; i += 1) if (row[i] === 'W') set(o.flip ? bx + row.length - 1 - i : bx + i, by - j, PR.bone[3]); }); }
      for (let i = Math.round(-W / 2 - 1); i <= W / 2 + 1; i += 1) { set(X + i, y1 + 1, T[4]); set(X + i, y1, T[2]); }
    });
    // the crow's nest on the main mast
    if (q === 0.5) for (let i = -Math.round(L * 0.035); i <= L * 0.035; i += 1) { const y = L * h * 0.815; set(X + i, y, T[2]); set(X + i, y + 1, T[4]); if (L >= 50) set(X + i, y + 2, i < 0 ? T[5] : T[3]); }
  }
  // the hull
  for (let q = -0.04; q <= 1.02; q += 0.4 / L) {
    const u = q * L; const top = deck(clamp(q, 0, 1)); const lo = q < 0.05 ? (0.05 - q) * L * 1.5 : q > 0.86 ? L * 0.21 * clamp((q - 0.86) / 0.155, 0, 1) ** 1.5 : 0;
    for (let h = Math.round(lo); h <= top; h += 1) {
      const d = top - h; const wale = L * 0.135 + L * 0.03 * ((q - 0.5) / 0.5) ** 2;
      let c = tone(T, 3.4 - (d / (L * 0.2)) * 1.2 - q * 0.9 + (h2(Math.floor(u / (4 * g)), Math.floor(h / g), 41) - 0.5) * 0.9, u, h, g);
      if (Math.floor(h) % (g + 2) === 0 && d > 1) c = mix(c, T[0], 0.4); // the planks
      if (h < 1 + L * 0.012) c = T[0]; else if (h < L * 0.035) c = mix(PR.red[1], T[1], 0.3); // the boot line, wet
      if (d < 1) c = G[3]; else if (d < 1.6 + L / 90) c = T[1];
      if (Math.abs(h - wale) < 0.6 + L / 200) c = G[2]; else if (h < wale && h > wale - 1.6) c = T[1];
      if (q < 0.29 && h > wale + 2 && d > 1) c = tone([PR.red[0], PR.red[1], PR.red[2]], 1.9 - q * 4, u, h, g); // the painted aft castle
      set(u, h, c);
    }
  }
  // gun ports along the side, lit windows aft, the rail's gaps, the stern lantern
  const pw = Math.max(1, Math.round(L / 40)); for (let q = 0.34; q < 0.86; q += 0.1) for (let i = 0; i <= pw; i += 1) for (let j = 0; j < pw + 1; j += 1) set(L * q + i, L * 0.082 + j, j === pw ? PR.red[2] : '#1c1424');
  for (const q of [0.03, 0.11, 0.2]) for (let i = 0; i < pw + 1; i += 1) for (let j = 0; j < pw + 1; j += 1) set(L * q + i, L * 0.185 + j, i + j > pw ? PR.lit[1] : PR.lit[2]);
  for (const [i, j, c] of [[0, 1, T[1]], [0, 2, PR.lit[1]], [0, 3, PR.lit[2]], [1, 2, PR.lit[0]], [1, 3, PR.lit[1]], [0, 4, G[2]]]) set(-L * 0.015 + i, L * 0.29 + j, c);
  // the flag
  const fw = Math.max(8, Math.round(L * 0.15)); const fh = Math.max(6, Math.round(L * 0.1)); const X = L * 0.5; for (let k = 0; k < fh + 2; k += 1) set(X, L * 0.92 + k, T[3]);
  jollyRoger((x, y, c) => set0(x, y, c), o.flip ? x0 + L - Math.round(X) + 1 : x0 + Math.round(X) + 1, base - 1 - Math.round(L * 0.92) - fh - 1, fw, fh, F);
}

/** A house whose roof is an upturned ship: w wide, about 0.72 w high, its foot on row base. */
export function shipHouse(set0, cx, base, w, o = {}) {
  const F = faded(o); const g = o.g || 1; const T = PR.tar; const H = w * 0.44; const wall = Math.round(w * 0.24); const set = (x, y, c) => set0(Math.round(x), Math.round(y), F(c));
  // the wall under it: pale planks, a door, a round window
  for (let x = Math.round(-w * 0.38); x <= w * 0.38; x += 1) for (let k = 0; k < wall; k += 1) {
    let c = x < -w * 0.34 ? PR.sand[4] : x > w * 0.24 ? T[4] : x % (g + 3) === 0 ? T[5] : k > wall - 1 - w * 0.05 ? T[4] : PR.tar[6];
    const dx = Math.abs(x - w * 0.1); if (dx < w * 0.085 && k < wall * 0.82) c = dx > w * 0.085 - 1.1 || k > wall * 0.82 - 1.2 ? PR.gold[2] : x < w * 0.1 ? PR.red[2] : PR.red[1];
    const d = Math.hypot(x + w * 0.17, k - wall * 0.5); if (d < w * 0.075) c = d > w * 0.075 - 1.1 ? PR.gold[2] : x + w * 0.17 < 0 ? PR.lit[2] : PR.lit[1];
    set(cx + x, base - 1 - k, c);
  }
  // the hull, keel up: cut off flat at the stern, the bow running out to its stem on the right,
  // with all a ship has on its side: a gold wale, gun ports (now windows), a red boot line, the keel
  const prof = (x) => { const s = x / (w * 0.5); if (s < -1 || s > 1.1) return 0; return s < -0.86 ? H * (0.62 + 0.34 * ((s + 1) / 0.14)) : s < 0.35 ? H * (0.96 + 0.04 * Math.cos(s * 2)) : H * (0.96 - 0.8 * ((s - 0.35) / 0.75) ** 2); };
  for (let x = Math.round(-w * 0.5); x <= w * 0.55; x += 1) {
    const s = x / (w * 0.5); const top = prof(x); const lift = s > 0.5 ? (s - 0.5) * H * 0.32 : 0; const row = 2 + g;
    for (let k = Math.round(lift); k <= top; k += 1) {
      const kk = k - Math.round(lift); const f = kk / H; const strake = Math.floor(kk / row);
      let c = tone(T, 2.3 + f * 2.2 - s * 1.2 + (h2(Math.floor((x + strake * 5) / (7 * g)), strake, 43) - 0.5) * 1.1, x, k, g);
      if (kk % row === 0) c = mix(c, T[0], 0.4);
      const wale = Math.round(H * 0.34); const boot = Math.round(H * 0.6);
      if (kk === wale) c = G4(s, PR.gold); else if (kk === wale - 1) c = T[1];
      if (kk >= boot && kk < boot + Math.max(1, H * 0.07)) c = s < 0.1 ? PR.red[2] : PR.red[1];
      if (kk > boot + H * 0.08 && vnoise(x / g, k / g, 3, 44) > 0.7) c = s < 0 ? PR.leaf[4] : PR.leaf[3]; // the sea's moss, still on it
      if (kk < 1.2) c = G4(s, PR.gold); else if (kk < 2.2) c = T[0];
      if (s < -0.88) c = mix(c, PR.tar[6], 0.3); // the flat stern in the light
      if (top - k < 1) c = s < 0.4 ? T[6] : T[4];
      set(cx + x, base - wall - k + 1, c);
    }
  }
  const pw = Math.max(1, Math.round(w / 22)); for (const q of [-0.32, -0.13, 0.06, 0.25]) for (let i = -1; i <= pw + 1; i += 1) for (let j = -1; j <= pw + 1; j += 1) { const edge = i < 0 || j < 0 || i > pw || j > pw; if (edge && w < 40) continue; set(cx + w * q + i, base - wall - H * 0.1 - j, edge ? T[1] : i + j < pw ? PR.lit[2] : PR.lit[1]); }
  // the keel along the top with its rudder standing up at the stern, a tin chimney
  for (let x = Math.round(-w * 0.44); x <= w * 0.5; x += 1) { const top = prof(x); set(cx + x, base - wall - Math.round(top), x < w * 0.2 ? T[6] : T[4]); set(cx + x, base - wall - Math.round(top) + 1, T[1]); }
  for (let k = 0; k < w * 0.13; k += 1) for (let i = 0; i < Math.max(2, w * 0.09 - k * 0.3); i += 1) set(cx - w * 0.46 + i, base - wall - H * 0.86 - k, i ? T[3] : T[6]);
  const ch = Math.round(w * 0.2); for (let k = 0; k < ch; k += 1) for (let i = 0; i < Math.max(2, Math.round(w * 0.065)); i += 1) set(cx + w * 0.12 + i, base - wall - H - k, k > ch - 3 ? PR.iron[i ? 2 : 4] : PR.iron[i ? 1 : 3]);
}
const G4 = (s, G) => (s < -0.2 ? G[3] : s < 0.6 ? G[2] : G[1]);
