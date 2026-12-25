// What the ball games' fields are made of (js/fieldart.js paints with these): each map's own
// ground (mown grass, sand, the sea floor, moon dust, cobbles...) and its own rink, in fine
// pixels. The colors come from js/fieldlooks.js. The ground stays calm, a few close tones and
// small things lying on it, so a ball, a ring or a buddy's shadow always shows on top.
import { vnoise, h2, bayer, rng } from './pixelkit.js';
import { C, mixc, lit, Pic, stoneAt } from './lakekit.js';
import { deckTone } from './deckroll.js';
import { STARFISH, SHELL, CONCH } from './lakelooks.js';

const WHITE = [255, 255, 255];
const INK = [27, 20, 48];

/** A line of waves down the field: 1 on a crest, -1 in the shade just behind it, else 0. */
const crest = (f, x, y, at) => (f(x, y) > at ? 1 : f(x, y - 1) > at ? -1 : 0);
/** About how many pixels (x, y) is from the line where f crosses `level`: a thread of even width. */
const off = (f, x, y, level) => { const v = f(x, y); return Math.abs(v - level) / Math.max(Math.hypot(f(x + 1, y) - v, f(x, y + 1) - v), 1e-4); };
/** Is noise v over `at`? With a dithered edge, so a patch of other ground has a soft rim. */
const patch = (v, at, x, y) => v > at + (bayer(x, y) - 0.5) * 0.09;

/**
 * Smooth noise like vnoise, but the same again every P pixels across: for a ground that goes
 * on forever (tag). Its features are about `scale` across, fitted so that a whole number fill P.
 */
export const loopNoise = (P) => (x, y, scale, s = 0) => {
  const n = Math.max(1, Math.round(P / scale)); const fx = (x / P) * n; const fy = y / scale;
  const ix = Math.floor(fx); const iy = Math.floor(fy);
  const tx = fx - ix; const ty = fy - iy; const sx = tx * tx * (3 - 2 * tx); const sy = ty * ty * (3 - 2 * ty);
  const x0 = ((ix % n) + n) % n; const x1 = (x0 + 1) % n;
  const a = h2(x0, iy, s); const b = h2(x1, iy, s); const c = h2(x0, iy + 1, s); const d = h2(x1, iy + 1, s);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
};

// ---------- the ground ----------
// Each kind: (cols, look) => (x, y) => color. cols: [main, second, speck] as [r, g, b].
const GROUND = {
  // mown grass: stripes the mower left, the blades lying in long strokes up and down them
  mown([a, b, s], look, N, P) {
    const T = [b, a].map((c) => [lit(c, 0.11), lit(c, 0.045), c, mixc(c, s, 0.28), mixc(c, s, 0.7)]);
    const ST = 2 * Math.round(P / 48); // (how many stripes fit a ground that repeats)
    return (x, y) => {
      const t = T[(P ? Math.floor((x * ST) / P) : Math.floor(x / 24)) & 1];
      const n = N(x, y * 0.28, 3.5, 3) * 0.65 + N(x, y, 16, 4) * 0.35;
      const k = h2(x, y, 31);
      if (k < 0.022) return t[4];
      if (k > 0.982) return t[0];
      return n > 0.6 ? t[1] : n < 0.38 ? t[3] : t[2];
    };
  },
  // sand: ripples the wind left, light on their crests
  sand([a, b, s], look, N, P) {
    const hi = lit(a, 0.3); const lo = mixc(a, s, 0.5);
    const wave = (x, y) => Math.sin(y * 0.42 + N(x, y, 30, 2) * 8 + N(x, y, 8, 5) * 1.4) + (N(x, y, 40, 6) - 0.5);
    return (x, y) => {
      const w = crest(wave, x, y, 1.12);
      if (w > 0) return hi;
      if (w < 0) return lo;
      const k = h2(x, y, 31);
      if (k < 0.03) return s;
      if (k > 0.985) return hi;
      return patch(N(x, y, 26, 2), 0.6, x, y) ? b : a;
    };
  },
  // the sea floor: the light of the waves above lies on it in a net
  ripples([a, b, s], look, N, P) {
    const hi = lit(b, 0.22); const sand = C('#e9d29a'); const soft = mixc(a, b, 0.45);
    const net = (x, y) => N(x, y * 1.5, 24, 3); const net2 = (x, y) => N(x + 90, y * 1.5, 19, 8);
    const wave = (x, y) => Math.sin(y * 0.3 + N(x, y, 40, 3) * 7) + (N(x, y, 50, 6) - 0.5);
    return (x, y) => {
      // (broken lines: the light comes and goes)
      const lit1 = N(x, y, 44, 12) > 0.44; const d1 = lit1 ? off(net, x, y, 0.5) : 9;
      if (d1 < 0.7) return off(net2, x, y, 0.5) < 4 ? hi : b;
      const k = h2(x, y, 31);
      if (k < 0.008) return s;
      if (k > 0.994) return sand;
      if (crest(wave, x, y, 1.2) > 0) return mixc(a, s, 0.35);
      return patch(N(x, y, 30, 5), 0.58, x, y) ? soft : a;
    };
  },
  // moon dust: little craters, each with a lit wall and a wall in shade
  dust([a, b, s], look, N, P) {
    const hi = lit(a, 0.34); const lo = lit(s, -0.18); const floor = mixc(a, s, 0.45); const CS = 30;
    return (x, y) => {
      const gx = Math.floor(x / CS); const gy = Math.floor(y / CS);
      if (h2(gx, gy, 41) < 0.5 && !(P && (gx + 1) * CS > P)) {
        const rad = 2.2 + h2(gx, gy, 43) * 4.2;
        const dx = x - (gx * CS + 8 + Math.floor(h2(gx, gy, 42) * (CS - 16))); const dy = (y - (gy * CS + 7 + Math.floor(h2(gx, gy, 44) * (CS - 14)))) * 1.5;
        const d = Math.hypot(dx, dy); const l = (dx * 0.6 + dy * 0.8) / rad;
        if (d < rad) return l < -0.25 ? lo : l > 0.35 ? hi : floor;
        if (d < rad + 1.3) return l < -0.1 ? hi : l > 0.5 ? s : a;
      }
      const k = h2(x, y, 31);
      if (k < 0.035) return s;
      if (k > 0.985) return hi;
      return patch(N(x, y, 34, 6), 0.6, x, y) ? b : patch(N(x, y, 11, 7), 0.76, x, y) ? mixc(a, s, 0.22) : a;
    };
  },
  // a cobbled yard: stones lit along their top and left, moss in the joints
  cobbles([a, b, s], look, N, P) {
    const WD = [9, 11, 8, 12, 10]; const SPAN = 50; const moss = C('#6a9a4a'); const mid = mixc(a, b, 0.5);
    // (on a ground that repeats the stones are a touch wider or narrower, so that whole ones fit)
    const k = P ? (Math.round(P / SPAN) * SPAN) / P : 1;
    const stone = (x, row) => {
      let q = x + Math.floor(h2(row, 1, 2) * SPAN); if (P) q = ((q % P) + P) % P;
      const u = q * k; let m = u % SPAN; let i = 0; while (i < 4 && m >= WD[i]) { m -= WD[i]; i += 1; }
      return Math.floor(u / SPAN) * 5 + i;
    };
    return (x, y) => {
      const row = Math.floor(y / 6); const v = y - row * 6; const id = stone(x, row);
      if (v === 5 || stone(x + 1, row) !== id) return h2(x >> 1, y >> 1, 5) < 0.1 ? moss : s;
      const tone = h2(id, row, 3);
      let c = tone < 0.3 ? a : tone < 0.62 ? mid : tone < 0.9 ? b : lit(s, 0.16);
      if (v === 0 || stone(x - 1, row) !== id) c = lit(c, 0.16); else if (v === 4 || stone(x + 2, row) !== id) c = lit(c, -0.1);
      else if (h2(x, y, 31) < 0.04) c = lit(c, -0.08);
      return c;
    };
  },
  // ash and black rock: here and there a crack where it still glows
  ash([a, b, s], look, N, P, calm) {
    // (calm: the cracks have gone cold, for a game where what glows on the ground is a danger)
    const glow = calm ? lit(s, -0.35) : C('#ffb02e'); const red = calm ? lit(s, -0.12) : C('#e8590c'); const warm = calm ? mixc(a, s, 0.5) : mixc(a, '#a02c14', 0.5); const hi = lit(b, 0.12);
    const vein = (x, y) => N(x, y, 46, 6);
    return (x, y) => {
      if (N(x, y, 70, 9) > 0.5) {
        const d = off(vein, x, y, 0.5);
        if (d < 0.6) return glow;
        if (d < 1.5) return red;
        if (d < 3 && bayer(x, y) < 0.5) return warm;
      }
      const k = h2(x, y, 31);
      if (k < 0.04) return s;
      if (k > 0.985) return hi;
      return patch(N(x, y, 20, 2), 0.58, x, y) ? b : patch(N(x, y, 7, 3), 0.78, x, y) ? mixc(a, s, 0.35) : a;
    };
  },
  // the forest floor: thick grass in clumps
  leaves([a, b, s], look, N, P) {
    const hi = lit(b, 0.16); const deep = mixc(a, s, 0.4);
    return (x, y) => {
      const k = h2(x, y, 31);
      if (k < 0.03) return s;
      if (k > 0.975) return hi;
      const n = N(x, y, 12, 4) * 0.7 + N(x, y * 0.5, 4, 6) * 0.3;
      return patch(n, 0.6, x, y) ? b : patch(1 - n, 0.66, x, y) ? deep : a;
    };
  },
  // packed snow: long soft drifts, blue in their shade
  snow([a, b, s], look, N, P) {
    const ice = C('#d0ebff'); const shade = mixc(a, s, 0.6); const dusk = mixc(a, s, 0.28);
    const slant = P ? (2 * Math.PI * Math.round((0.012 * P) / (2 * Math.PI))) / P : 0.012;
    const wave = (x, y) => Math.sin(y * 0.19 + x * slant + N(x, y, 70, 3) * 8) + 0.6 * (N(x, y, 48, 4) - 0.5);
    return (x, y) => {
      const w = crest(wave, x, y, 1.06);
      if (w > 0) return WHITE;
      if (w < 0) return shade;
      const k = h2(x, y, 31);
      if (k > 0.994) return ice;
      if (k < 0.012) return s;
      // the lee of each drift lies in a soft blue shade
      const v = wave(x, y - 5);
      if (v > 0.5 && bayer(x, y) < (v - 0.5) * 1.1) return dusk;
      return patch(N(x, y, 26, 3), 0.62, x, y) ? b : a;
    };
  },
  // packed red dirt: pebbles, cracks where it dried
  desert([a, b, s], look, N, P) {
    const hi = C('#f6e0b4'); const crack = mixc(a, s, 0.55);
    const split = (x, y) => N(x, y, 30, 7);
    return (x, y) => {
      if (N(x, y, 60, 8) > 0.52 && off(split, x, y, 0.5) < 0.6) return crack;
      const k = h2(x, y, 31);
      if (k < 0.02) return s;
      if (k > 0.988) return hi;
      return patch(N(x, y, 26, 5), 0.62, x, y) ? b : patch(N(x, y, 8, 6), 0.8, x, y) ? mixc(a, b, 0.5) : a;
    };
  },
  // Zion's valley floor: grass in soft patches, and red sand showing through where it is thin
  valley([a, b, s], look, N, P) {
    const hi = lit(b, 0.2); const deep = mixc(a, s, 0.55); const sand = C('#d8b080'); const sand2 = C('#c89a6e'); const rim = mixc(a, sand, 0.4);
    return (x, y) => {
      const k = h2(x, y, 31); const t = N(x, y * 1.5, 58, 9) * 0.75 + N(x, y * 1.5, 13, 10) * 0.25;
      if (patch(t, 0.69, x, y)) return k < 0.05 ? sand2 : k > 0.985 ? lit(sand, 0.3) : patch(N(x, y, 9, 11), 0.62, x, y) ? mixc(sand, sand2, 0.5) : sand;
      if (t > 0.655) return rim;
      if (k < 0.03) return s;
      if (k > 0.98) return hi;
      const n = N(x, y * 0.6, 14, 4) * 0.65 + N(x, y * 0.35, 4, 6) * 0.35;
      return patch(n, 0.6, x, y) ? b : patch(1 - n, 0.64, x, y) ? deep : a;
    };
  },
  // a coral island: thick green grass with drifts of white coral sand showing through
  coral([a, b, s], look, N, P) {
    const hi = lit(b, 0.24); const deep = mixc(a, s, 0.4); const sand = C('#f2e4c6'); const pale = C('#fdf6e4'); const rim = mixc(s, '#c2a8a0', 0.35);
    const drift = (x, y) => N(x, y * 1.7, 46, 21) * 0.75 + N(x, y * 1.3, 11, 22) * 0.25;
    return (x, y) => {
      const v = drift(x, y); const k = h2(x, y, 31);
      if (v > 0.66) { // sand: the grass's edge throws a little shade on it
        if (drift(x, y - 2) <= 0.66) return C('#d4c096');
        return k < 0.05 ? C('#dcc8a4') : k > 0.93 ? pale : sand;
      }
      if (v > 0.645) return bayer(x, y) < 0.6 ? rim : deep; // tufts along the rim
      if (k < 0.03) return s;
      if (k > 0.978) return hi;
      const n = N(x, y * 0.45, 5, 4) * 0.55 + N(x, y, 18, 6) * 0.45;
      return patch(n, 0.6, x, y) ? b : patch(1 - n, 0.64, x, y) ? deep : a;
    };
  },
  // a pirate ship's deck: honey planks with tar in the seams, scrubbed pale where the crew walks
  planks: ([a, b, s], look, N, P) => deckTone([b, a, s, C(look.seam)], mixc, lit, N, P),
  // Rainbow Land: stripes of icing, each with a shine down its left side
  candy(cols, look, N, P) {
    const S = look.stripes.map((h) => { const c = C(h); return [lit(c, 0.6), c, lit(c, -0.06)]; });
    const n = Math.round(P / 32);
    return (x, y) => {
      const i = P ? Math.floor((x * n) / P) : Math.floor(x / 32);
      const t = S[i % S.length]; const u = P ? x - Math.ceil((i * P) / n) : x % 32;
      if (u === 2 || u === 3) return h2(x, y >> 3, 9) < 0.8 ? t[0] : t[1];
      if (P ? Math.floor(((x + 1) * n) / P) !== i : u === 31) return t[2];
      return h2(x, y, 31) > 0.992 ? WHITE : t[1];
    };
  },
  // the Golden Galaxy: deep violet, clouds of light, star dust
  starry([a, b, s], look, N, P) {
    const gold = C('#ffd43b'); const pale = C('#fff3bf'); const rose = mixc(a, '#d050c8', 0.3);
    return (x, y) => {
      const k = h2(x, y, 31);
      if (k < 0.005) return gold;
      if (k > 0.996) return pale;
      const n = N(x, y * 1.4, 52, 3) * 0.7 + N(x, y, 13, 4) * 0.3;
      if (n > 0.56 && bayer(x, y) < (n - 0.56) * 5) return b;
      const m = N(x + 300, y * 1.4, 44, 5);
      if (m > 0.66 && bayer(x, y) < (m - 0.66) * 4) return rose;
      return patch(1 - N(x, y, 14, 8), 0.78, x, y) ? mixc(a, s, 0.5) : a;
    };
  },
};

const pal3 = [C('#f0b890'), C('#c87a5a'), C('#8a4a3c')];

/** Small things lying on a ground: daisies, shells, pebbles, sprinkles... */
function scatter(p, tex, cols, r, loop) {
  const [a, , s] = cols; const area = p.w * p.h;
  // (on a ground that repeats nothing lies across its edge, where it would be cut in two)
  const x0 = loop ? 6 : 2; const x1 = loop ? p.w - 12 : p.w - 2;
  const each = (per, fn) => { for (let i = 0; i < area / per; i += 1) fn(x0 + Math.floor(r() * (x1 - x0)), 8 + Math.floor(r() * (p.h - 12))); };
  const pebble = (x, y, tones) => { const rx = 1.2 + r() * 1.6; p.tint(x - 1, y + 2, INK, 0.2); p.tint(x, y + 2, INK, 0.2); p.tint(x + 1, y + 2, INK, 0.2); stoneAt(p, x, y, rx, rx * 0.75, tones, x); };
  if (tex === 'mown') {
    const yel = C('#ffd43b'); const clover = mixc(a, s, 0.75);
    each(2600, (x, y) => { for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) p.set(x + dx, y + dy, WHITE); p.set(x, y, yel); });
    each(1800, (x, y) => { p.set(x, y, clover); p.set(x + 2, y, clover); p.set(x + 1, y + 1, clover); });
  } else if (tex === 'sand') {
    each(9000, (x, y) => p.stamp(r() < 0.5 ? SHELL : STARFISH, x, y));
    each(3600, (x, y) => pebble(x, y, [lit(a, 0.35), mixc(a, s, 0.5), mixc(s, INK, 0.25)]));
  } else if (tex === 'ripples') {
    each(8000, (x, y) => p.stamp(r() < 0.5 ? SHELL : STARFISH, x, y));
    each(3200, (x, y) => pebble(x, y, [lit(a, 0.4), mixc(a, s, 0.6), mixc(s, INK, 0.3)]));
    // tufts of sea grass
    const g = [C('#2f9e6a'), C('#63d2a0')];
    each(4200, (x, y) => { for (let i = -1; i <= 1; i += 1) for (let k = 0; k < 4 - Math.abs(i); k += 1) p.set(x + i * 2 + (k > 2 ? i : 0), y - k, g[(i + k) & 1]); });
  } else if (tex === 'dust') {
    each(3000, (x, y) => pebble(x, y, [lit(a, 0.4), mixc(a, s, 0.6), lit(s, -0.25)]));
  } else if (tex === 'ash') {
    each(2600, (x, y) => pebble(x, y, [lit(a, 0.22), mixc(a, s, 0.7), lit(s, -0.3)]));
  } else if (tex === 'leaves') {
    // fallen leaves, a flower here and there
    const leaf = [C('#b8d85a'), C('#d8c04a'), C('#b0803e'), C('#8ce99a')]; const fl = [C('#ff6b6b'), C('#f783ac'), C('#ffd43b'), WHITE];
    each(700, (x, y) => { const c = leaf[Math.floor(r() * leaf.length)]; const d = r() < 0.5 ? 1 : -1; p.set(x, y, c); p.set(x + 1, y, c); p.set(x + 1 + d, y + d, lit(c, -0.2)); });
    each(4200, (x, y) => { const c = fl[Math.floor(r() * fl.length)]; for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) p.set(x + dx, y + dy, c); p.set(x, y, C('#fff3bf')); });
  } else if (tex === 'desert') {
    each(2600, (x, y) => pebble(x, y, [lit(a, 0.32), mixc(a, s, 0.7), lit(s, -0.3)]));
    // tufts of dry grass
    const g = [C('#b8a86a'), C('#8a9a5a')];
    each(3000, (x, y) => { for (let i = -1; i <= 1; i += 1) for (let k = 0; k < 3 - Math.abs(i); k += 1) p.set(x + i * 2, y - k, g[(i + 1) & 1]); p.tint(x + 1, y + 1, INK, 0.2); });
  } else if (tex === 'valley') {
    // tufts of grass, a red pebble here and there, the canyon's wildflowers (columbine gold, paintbrush red, aster violet)
    const g = [lit(cols[1], 0.18), mixc(a, s, 0.9)]; const fl = [C('#ffd84a'), C('#f0704c'), C('#c8a4f0'), WHITE];
    each(1500, (x, y) => { for (let i = -1; i <= 1; i += 1) for (let k = 0; k < 3 - Math.abs(i); k += 1) p.set(x + i * 2, y - k, g[(i + 1) & 1]); p.tint(x + 1, y + 1, INK, 0.15); });
    each(5200, (x, y) => pebble(x, y, pal3));
    each(3000, (x, y) => { const c = fl[Math.floor(r() * fl.length)]; p.set(x, y + 1, mixc(a, s, 1)); p.set(x, y, c); p.set(x - 1, y - 1, c); p.set(x + 1, y - 1, c); p.set(x, y - 1, C('#fff3bf')); });
  } else if (tex === 'coral') {
    // pink conch shells, fallen hibiscus flowers, bits of white coral
    each(11000, (x, y) => { p.tint(x + 2, y + 4, INK, 0.25); p.tint(x + 3, y + 4, INK, 0.25); p.stamp(CONCH, x, y); });
    const fl = [C('#ff6b8a'), C('#ffb84a'), C('#fff4f0')];
    each(4600, (x, y) => { const c = fl[Math.floor(r() * fl.length)]; for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) p.set(x + dx, y + dy, dy > 0 || dx > 0 ? lit(c, -0.14) : c); p.set(x, y, C('#ffe27a')); });
    each(2600, (x, y) => pebble(x, y, [C('#fffdf4'), C('#ecdcc2'), C('#9c8494')]));
  } else if (tex === 'candy') {
    const sp = ['#ff6b6b', '#ffd43b', '#4dabf7', '#69db7c', '#b197fc', '#ffffff'].map(C);
    each(380, (x, y) => { const c = sp[Math.floor(r() * sp.length)]; const up = r() < 0.5; p.set(x, y, c); p.set(x + (up ? 0 : 1), y + (up ? 1 : 0), c); });
  } else if (tex === 'starry') {
    const st = [C('#ffd43b'), C('#fff3bf'), WHITE, C('#d0bfff')];
    each(2400, (x, y) => { const c = st[Math.floor(r() * st.length)]; for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) p.set(x + dx, y + dy, mixc(c, a, 0.35)); p.set(x, y, WHITE); });
  } else if (tex === 'snow') {
    // glints where the sun catches a crystal
    each(3400, (x, y) => { p.set(x, y, WHITE); p.set(x + 1, y, C('#d0ebff')); p.set(x, y + 1, C('#d0ebff')); });
  }
}

/**
 * The ground of a field, w x h fine pixels, as a Pic. look: the map's look (js/fieldlooks.js).
 * o.cols: other colors than the look's own ([main, second, speck] as hex: football mows its own
 * stripes); o.shade: how many rows at the top lie in the shade of what stands behind the field;
 * o.dim: all of it darker (the ground round a rink); o.loop: its right edge joins its left
 * edge without a seam, so copies side by side make one endless ground (tag); o.calm: nothing
 * in it glows (tag, where a glow on the ground is a lava vent).
 */
export function groundPic(look, w, h, o = {}) {
  const cols = (o.cols || look.ground).map(C); const tex = look.tex;
  const tone = (GROUND[tex] || GROUND.mown)(cols, look, o.loop ? loopNoise(w) : vnoise, o.loop ? w : 0, o.calm);
  const p = new Pic(w, h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) p.set(x, y, tone(x, y));
  scatter(p, tex, cols, rng(o.seed || 19), o.loop);
  const sh = o.shade ?? 1;
  if (sh) for (let y = 0; y < 6; y += 1) for (let x = 0; x < w; x += 1) p.tint(x, y, INK, [0.3, 0.24, 0.16, 0.12, 0.07, 0.04][y] * sh);
  if (o.dim) for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) p.tint(x, y, INK, o.dim);
  return p;
}

// ---------- the rinks ----------
/** What a rink is made of: (R) => (x, y) => color, in fine pixels. R: the look's rink. */
function iceTone(R) {
  const ice = C(R.ice); const scuff = C(R.scuff);
  if (R.mud) { // a muddy clearing: soft patches, a rut here and there, a little standing water
    const clod = C('#5c3a1e'); const wet = lit(ice, 0.2); const rut = (x, y) => vnoise(x * 0.4, y, 22, 6);
    return (x, y) => {
      const k = h2(x, y, 17);
      if (k < 0.02) return clod;
      if (k > 0.993) return wet;
      if (vnoise(x, y, 50, 7) > 0.56 && off(rut, x, y, 0.5) < 0.6) return lit(scuff, -0.1);
      const n = vnoise(x, y, 26, 4);
      if (patch(n, 0.74, x, y)) return wet; // a puddle
      return patch(n, 0.56, x, y) ? scuff : ice;
    };
  }
  if (R.starry) { // the star rink: night you can skate on
    const gold = C('#ffd43b'); const glow = mixc(ice, '#7048e8', 0.35);
    return (x, y) => {
      const k = h2(x, y, 17);
      if (k < 0.008) return gold;
      if (k > 0.995) return WHITE;
      const n = vnoise(x + y * 0.5, y, 40, 3);
      return n > 0.6 && bayer(x, y) < (n - 0.6) * 4 ? glow : vnoise(x, y, 12, 4) > 0.72 ? scuff : ice;
    };
  }
  if (R.marble) { // the great hall: squares of marble, veined, a fine joint between them
    const vein = C('#ced4da'); const joint = C('#b4bcc6'); const grain = (x, y) => vnoise(x, y, 22, 9) + 0.25 * vnoise(x, y, 6, 10);
    return (x, y) => {
      const u = x % 48; const v = y % 48;
      if (u === 0 || v === 0) return joint;
      const base = (Math.floor(x / 48) + Math.floor(y / 48)) % 2 ? ice : scuff;
      if (u === 1 || v === 1) return lit(base, 0.5);
      if (vnoise(x, y, 60, 14) > 0.5 && off(grain, x, y, 0.6) < 0.6) return mixc(base, vein, 0.8);
      return base;
    };
  }
  if (R.candy) { // the candy rink: stripes of icing, glossy along one edge
    const hi = lit(ice, 0.7); const lo = lit(scuff, -0.05);
    return (x, y) => {
      const d = (((x + y) % 48) + 48) % 48;
      if (d < 12) return d === 0 ? lo : d < 3 ? lit(scuff, 0.35) : scuff;
      return h2(x, y, 17) > 0.993 ? WHITE : d === 12 ? hi : ice;
    };
  }
  if (R.slick) { // polished slickrock: the lines of old sand dunes sweep across it, bed over bed
    const hi = lit(ice, 0.45); const rose = mixc(scuff, '#d08a6a', 0.35);
    return (x, y) => {
      const bed = Math.floor((y + 9 * vnoise(x, 0, 90, 21) + x * 0.06) / 34); const v = (y + 9 * vnoise(x, 0, 90, 21) + x * 0.06) / 34 - bed;
      if (v * 34 < 1) return rose; // where one bed of dunes lies on the next
      const lean = (h2(bed, 1, 23) - 0.5) * 1.6; const w = (x * lean * 0.5 + (v * 34) * (1 + 0.8 * v) + 5 * vnoise(x, y, 44, 24 + bed)) / 6.5; const f = w - Math.floor(w); const d = h2(Math.floor(w), bed, 25);
      if (f < 0.16) return d < 0.55 ? scuff : mixc(ice, scuff, 0.5);
      if (f < 0.32 && d < 0.4) return hi;
      return h2(x, y, 17) < 0.012 ? scuff : vnoise(x, y, 40, 26) > 0.64 && bayer(x, y) < 0.35 ? hi : ice;
    };
  }
  if (R.planks) return deckTone([C(R.hi), ice, scuff, C(R.seam)], mixc, lit, vnoise, 0, 9); // the main deck, scrubbed with sand till it is silver
  if (R.deck) { // the boat dock: long boards painted sea green a while ago, worn silver where feet go
    const BH = 9; const seam = C('#5c7884'); const wood = C('#d2c4b0'); const woodD = C('#b09c8c'); const nail = C('#70808a');
    const tones = [ice, mixc(ice, scuff, 0.35), lit(ice, 0.2), mixc(ice, '#e8dcc4', 0.3)];
    return (x, y) => {
      const row = Math.floor(y / BH); const v = y - row * BH; const LEN = 118;
      const u = (x + Math.floor(h2(row, 1, 61) * LEN)); const m = u % LEN; const id = Math.floor(u / LEN);
      if (v === BH - 1) return seam;
      if (m === 0) return seam;
      const c = tones[Math.floor(h2(id, row, 62) * 4)];
      if ((m === 3 || m === LEN - 3) && (v === 2 || v === 6)) return nail;
      const wear = vnoise(x * 0.35, y, 18, 63) * 0.7 + vnoise(x * 0.5, y * 1.6, 5, 64) * 0.3;
      if (wear > 0.66 + (bayer(x, y) - 0.5) * 0.05) return vnoise(x * 0.12, y * 1.5, 2.2, 65) > 0.6 ? woodD : wood;
      if (v === 0) return lit(c, 0.35);
      if (v === BH - 2) return mixc(c, scuff, 0.7);
      return vnoise(x * 0.1, y * 1.4 + row * 9, 2.4, 66) > 0.68 ? mixc(c, scuff, 0.5) : c; // the grain
    };
  }
  if (R.salt) { // a salt flat: the crust dries into plates of every shape, low ridges between them
    const CS = 26; const shade = lit(scuff, -0.06);
    const at = (gx, gy) => [gx * CS + 3 + h2(gx, gy, 21) * (CS - 6), gy * CS + 3 + h2(gx, gy, 22) * (CS - 6)];
    // how much nearer the nearest plate's middle is than the next one's: small on a ridge
    const edge = (x, y) => {
      const gx = Math.floor(x / CS); const gy = Math.floor(y / CS); let d1 = 1e9; let d2 = 1e9;
      for (let j = -1; j <= 1; j += 1) for (let i = -1; i <= 1; i += 1) { const [px, py] = at(gx + i, gy + j); const d = Math.hypot(x - px, (y - py) * 1.25); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
      return d2 - d1;
    };
    return (x, y) => {
      const e = edge(x, y);
      if (e < 1.1) return scuff;
      if (e < 2.4) return edge(x - 1, y - 1) < e ? WHITE : shade; // lit on the side that faces the light
      return h2(x, y, 17) < 0.015 ? WHITE : ice;
    };
  }
  // ice (and wet sand, the sea floor, the moon base's floor): a sheen that slants across it,
  // and the thin marks skates leave. Black glass shines brighter and shows a glint of fire.
  const sheen = lit(ice, R.dark ? 0.12 : 0.4); const deep = R.dark ? lit(ice, -0.25) : mixc(ice, scuff, 0.5); const fire = C('#ff922b');
  const cut1 = (x, y) => vnoise(x * 0.45, y, 30, 9); const cut2 = (x, y) => vnoise(x, y * 0.5, 34, 12);
  return (x, y) => {
    const s = vnoise(x + y * 0.8, (y - x * 0.25) * 0.25, 16, 5) * 0.75 + vnoise(x + y * 0.8, y, 60, 6) * 0.25;
    const k = h2(x, y, 17);
    // skate marks: long shallow curves, broken here and there
    if (vnoise(x, y, 26, 11) > 0.5 && off(cut1, x, y, 0.5) < 0.55) return scuff;
    if (vnoise(x, y, 30, 13) > 0.56 && off(cut2, x, y, 0.5) < 0.55) return scuff;
    if (R.dark && k > 0.997) return fire;
    if (s > 0.6 && bayer(x, y) < (s - 0.6) * 7) return sheen;
    if (s < 0.3 && bayer(x, y) < (0.3 - s) * 5) return deep;
    return k < 0.012 ? scuff : ice;
  };
}

/** A rink's ice, w x h fine pixels, as a Pic (the game cuts its shape out of it). */
export function icePic(look, w, h) {
  const tone = iceTone(look.rink); const p = new Pic(w, h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) p.set(x, y, tone(x, y));
  return p;
}

