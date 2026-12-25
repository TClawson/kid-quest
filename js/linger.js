// What a map's secret show leaves behind. After the show (mapshow.js), something of it stays on
// the whole map for as long as the kid stays outside in the village: the Great Oak's fireflies
// spread over the map and keep blinking, the fjord's northern lights stay reflected in the bay
// while the lighthouse's beam goes round. It stays for the rest of the day (Taylor, 2026-12-07),
// through visits indoors and after the app is closed, and fades when the day changes; tapping the
// landmark again plays the show again.
//
// Drawn on two canvases in the village's world, one map pixel to one canvas pixel, so they move
// with the camera: a low one just over the land (a dusk tint by day, and lights on the water),
// under the villagers, the buttons and the landmark; and a high one over everything in the world
// (fireflies, the beam). Never a CSS filter on a canvas (nightfx.js): colours go into the pixels.

import { dateKey } from './logic.js';
import { lostCanvas, keptCanvas } from './pixelkit.js';
import { LIGHTHOUSE, LAMP_AT } from './lighthouseart.js';
import { COYOTE_HOWL, COYOTE_SIT, COYOTE_PAL } from './mapshow.js';
import { whaleFrames, paintWorm } from './showart.js';
import { kingFrames } from './castlelife.js';
import { sprite as inked, CRAB, draw as drawRows } from './maplife.js';
import { nightColor, nightSprite } from './nightfx.js';
import { isleDepth } from './isles.js';
import { marlin, lion } from './oldmanart.js';
import { Layer, arm, armPal, curve, anchor, SKIN, UNDER } from './krakenart.js';
import { boneBed } from './zionbones.js';

const FPS = 15;
const BONES = [348, 718]; const LION = [254, 718]; // on the Florida Keys' south beach: the middle of what lies there, and its foot
const WAVER = [60, 392]; const NEW_ANCHOR = [372, 712]; // in Buccaneer Bay: where the arm comes out of the lagoon, and the foot of the new anchor
const rand = (a, b) => a + Math.random() * (b - a);
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const ease = (x) => { const k = clamp01(x); return k * k * (3 - 2 * k); };

// ---------- which kid has which lasting show today ----------

// Kept on this device (not synced: each kid has the tablet to themselves), so it lasts the day
// even if the app is closed: { kid id: { theme, day, at: Date.now() when the show was tapped } }.
const KEY = 'kidquest.linger';
const load = () => { try { return JSON.parse(globalThis.localStorage?.getItem(KEY) || '{}') || {}; } catch { return {}; } };
const save = (all) => { try { globalThis.localStorage?.setItem(KEY, JSON.stringify(all)); } catch { /* no storage: it lasts till the app closes */ } };
const on = new Map(Object.entries(load()));

/** The show was tapped: its lasting effect is on for this kid, on this map, for the rest of today. */
export function lingerOn(kidId, theme, day = dateKey()) {
  if (!LINGER[theme]) return;
  on.set(kidId, { theme, day, at: Date.now() });
  save(Object.fromEntries(on));
}
/** Takes the lasting effect off for a kid (until the landmark is tapped again). */
export function lingerEnd(kidId) { on.delete(kidId); save(Object.fromEntries(on)); }
/** The lasting effect that is on for this kid on this map today, or null. */
export function lingerFor(kidId, theme, day = dateKey()) {
  const e = on.get(kidId);
  if (!e) return null;
  if (e.day !== day) { lingerEnd(kidId); return null; }
  return e.theme === theme ? e : null;
}
export const hasLinger = (theme) => Boolean(LINGER[theme]);

// ---------- the effects, one per map ----------
// Each: tint (by day: [r, g, b, alpha] laid over the land, so the lights read; none at night),
// init(env) -> st, low(ctx, t, env, st) and high(ctx, t, env, st), drawn each frame. t is seconds
// since the effect started (it starts while the show is still on, so things come out of the
// landmark), env: { W, H, L, lm (the landmark, map px), night, view(), buddy(), fade (0..1) }.

/** Fireflies: they come out of the oak, spread over the map, and wander round a spot each. */
function fireflies(env, n) {
  const { W, H, lm } = env;
  const from = lm ? { x: lm.x + lm.w * 0.5, y: lm.y + lm.h * 0.4 } : { x: W / 2, y: H / 2 };
  return Array.from({ length: n }, (_, i) => {
    const follow = i < 8; // a few keep close to the buddy wherever it goes
    return {
      x: from.x + rand(-8, 8), y: from.y + rand(-6, 6),
      hx: rand(8, W - 8), hy: rand(8, H - 8), follow,
      out: rand(0, 6), // when it leaves the tree
      ph: rand(0, 100), sp: rand(0.25, 0.55), r: follow ? rand(14, 34) : rand(10, 30),
      blink: rand(2.2, 4.2), warm: Math.random() < 0.35,
    };
  });
}
function drawFirefly(ctx, f, t, a) {
  // a slow blink: on for most of the cycle, a soft swell up and down
  const k = ((t + f.ph) % f.blink) / f.blink;
  const glow = k < 0.62 ? Math.sin((k / 0.62) * Math.PI) : 0;
  if (glow < 0.06) return;
  const x = Math.round(f.x); const y = Math.round(f.y);
  const core = f.warm ? '255, 224, 102' : '216, 245, 162';
  ctx.fillStyle = `rgba(${core}, ${(0.14 * glow * a).toFixed(3)})`;
  ctx.fillRect(x - 3, y - 1, 8, 4); ctx.fillRect(x - 1, y - 3, 4, 8); ctx.fillRect(x - 2, y - 2, 6, 6);
  ctx.fillStyle = `rgba(${core}, ${(0.45 * glow * a).toFixed(3)})`;
  ctx.fillRect(x - 1, y, 4, 2); ctx.fillRect(x, y - 1, 2, 4);
  ctx.fillStyle = `rgba(255, 255, 225, ${(0.95 * glow * a).toFixed(3)})`;
  ctx.fillRect(x, y, 2, 2);
}

/** Where the sea is (the map's water marked bay or sea, where the land's pixels are water). */
function seaMask(env) {
  const { W, H, L, land } = env;
  const m = document.createElement('canvas');
  m.width = W; m.height = H;
  const c = m.getContext('2d');
  c.strokeStyle = '#fff'; c.lineCap = 'round'; c.lineJoin = 'round';
  for (const w of L.water || []) {
    if (w.kind !== 'sea' && !w.bay) continue;
    c.lineWidth = w.w;
    c.beginPath();
    w.pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    if (w.pts.length === 2 && Math.hypot(w.pts[1][0] - w.pts[0][0], w.pts[1][1] - w.pts[0][1]) < 1) c.lineTo(w.pts[0][0] + 0.1, w.pts[0][1]);
    c.stroke();
  }
  const shape = c.getImageData(0, 0, W, H).data;
  let px = null;
  try { px = land?.getContext('2d').getImageData(0, 0, W, H).data; } catch { px = null; }
  const raw = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i += 1) {
    if (shape[i * 4 + 3] < 128) continue;
    if (px) {
      // open water only: not the ice floes, the shingle or the snow on the rocks (at night the
      // land is all blues, so only how light it is tells)
      const r = px[i * 4]; const g = px[i * 4 + 1]; const b = px[i * 4 + 2];
      if (env.night ? r + g + b > 330 : r + g + b > 420 || b < r + 12) continue;
    }
    raw[i] = 1;
  }
  // most of its neighbours must be water too: no speckles from the water's dither
  const mask = new Uint8Array(W * H);
  for (let y = 1; y < H - 1; y += 1) {
    for (let x = 1; x < W - 1; x += 1) {
      let n = 0;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) n += raw[(y + dy) * W + x + dx];
      if (n >= 6) mask[y * W + x] = 1;
    }
  }
  return mask;
}

// the reflected curtains: [how far down the bay (0..1 of its height), colours from the foot up]
const BANDS = [
  [0.12, [[110, 255, 140], [60, 235, 255], [150, 120, 255]]],
  [0.3, [[90, 255, 170], [110, 255, 140], [190, 110, 255]]],
  [0.5, [[60, 235, 255], [110, 255, 140], [255, 90, 220]]],
  [0.72, [[110, 255, 140], [150, 120, 255], [255, 120, 200]]],
];
const mixStops = (stops, u) => {
  const k = clamp01(u) * (stops.length - 1); const i = Math.min(stops.length - 2, Math.floor(k)); const f = k - i;
  return [0, 1, 2].map((j) => stops[i][j] + (stops[i + 1][j] - stops[i][j]) * f);
};

const GLOWS = ['130, 255, 240', '150, 210, 255', '190, 255, 170'];
const pick3 = (list) => list[Math.floor(Math.random() * list.length)];
export const LINGER = {
  // The Great Oak: the fireflies stay
  'bg-meadow': {
    tint: [14, 20, 58, 0.4],
    init(env) { return { flies: fireflies(env, 64) }; },
    high(ctx, t, env, st) {
      const v = env.view(); const b = env.buddy();
      if (!st.placed) {
        // put back after a redraw: they are out already, each round its spot
        st.placed = true;
        if (t > 16) for (const f of st.flies) { f.x = f.follow ? b.x : f.hx; f.y = f.follow ? b.y - 10 : f.hy; }
      }
      for (const f of st.flies) {
        const go = ease((t - 4.5 - f.out) / 9); // out of the tree after the show, then off to its spot
        const hx = f.follow ? b.x + Math.cos(f.ph) * f.r : f.hx;
        const hy = f.follow ? b.y - 10 + Math.sin(f.ph * 1.7) * f.r * 0.6 : f.hy;
        const wx = Math.sin(t * f.sp + f.ph) * f.r + Math.sin(t * f.sp * 2.3 + f.ph * 3) * 5;
        const wy = Math.cos(t * f.sp * 0.8 + f.ph * 2) * f.r * 0.6 + Math.sin(t * 1.7 + f.ph) * 2;
        const tx = hx + wx * go; const ty = hy + wy * go;
        const k = f.follow ? 0.06 : 0.02 + go * 0.04;
        if (t > 4.5 + f.out) { f.x += (tx - f.x) * k; f.y += (ty - f.y) * k; }
        if (t < 4.5 + f.out) continue; // still in the tree
        if (f.x < v.left - 6 || f.x > v.right + 6 || f.y < v.top - 6 || f.y > v.bottom + 6) continue;
        drawFirefly(ctx, f, t, env.fade * ease((t - 4.5 - f.out) / 1.2));
      }
    },
  },

  // The lighthouse: the northern lights stay reflected in the bay, and the beam keeps going round
  'bg-fjord': {
    tint: [10, 16, 52, 0.4],
    init(env) {
      const mask = seaMask(env);
      let top = env.H; let bottom = 0;
      for (let y = 0; y < env.H; y += 1) for (let x = 0; x < env.W; x += 4) if (mask[y * env.W + x]) { top = Math.min(top, y); bottom = Math.max(bottom, y); }
      const buf = document.createElement('canvas'); buf.width = env.W; buf.height = env.H;
      return { mask, top, bottom: Math.min(bottom, top + 260), buf, bctx: buf.getContext('2d'), img: null };
    },
    low(ctx, t, env, st) {
      const { W } = env;
      const v = env.view();
      const y0 = Math.max(st.top, Math.floor(v.top)); const y1 = Math.min(env.H - 1, Math.ceil(v.bottom));
      if (y1 <= y0) return;
      const glow = env.fade * ease((t - 2) / 6);
      if (glow <= 0.01) return;
      const h = y1 - y0 + 1;
      if (!st.img || st.img.height !== h) st.img = st.bctx.createImageData(W, h);
      const d = st.img.data;
      d.fill(0);
      const span = st.bottom - st.top;
      BANDS.forEach(([at, stops], bi) => {
        for (let x = 0; x < W; x += 1) {
          // each curtain's reflection: streaks hanging down from a swaying foot, as the light
          // shows in still water, broken up by the ripples
          const foot = st.top + span * at + Math.sin(x / 41 + t * 0.5 + bi * 2.1) * 10 + Math.sin(x / 17 - t * 0.8 + bi) * 3;
          const tall = 14 + 9 * Math.sin(x / 23 + t * 1.1 + bi * 1.3);
          const swell = 0.55 + 0.45 * Math.sin(x / 57 - t * 0.6 + bi * 1.9);
          const ray = swell * (0.75 + 0.25 * Math.sin(x / 4 + t * 4 + bi * 3));
          for (let k = 0; k < tall; k += 1) {
            const y = Math.round(foot + k);
            if (y < y0 || y > y1) continue;
            // ripples: some rows shift a pixel, some are left dark
            const rip = Math.sin(y * 1.3 + t * 3.1);
            if (rip > 0.82) continue;
            const xx = x + (rip < -0.5 ? 1 : 0);
            if (xx >= W || !st.mask[y * W + xx]) continue;
            const u = k / tall;
            const c = mixStops(stops, u * 0.9);
            const a = ray * (1 - u * 0.8) * 0.8 * glow;
            const i = ((y - y0) * W + xx) * 4;
            // add up where curtains cross
            d[i] = Math.min(255, Math.max(d[i], c[0])); d[i + 1] = Math.min(255, Math.max(d[i + 1], c[1])); d[i + 2] = Math.min(255, Math.max(d[i + 2], c[2]));
            d[i + 3] = Math.min(255, d[i + 3] + a * 255);
          }
        }
      });
      // glints of light on the swell, here and there over the whole bay
      for (let n = 0; n < 60; n += 1) {
        const g = Math.floor(t * 3 + n * 0.37);
        const r1 = Math.abs(Math.sin(n * 127.1 + g * 311.7) * 43758.5453) % 1;
        const r2 = Math.abs(Math.sin(n * 269.5 + g * 183.3) * 43758.5453) % 1;
        const x = Math.floor(r1 * W); const y = Math.floor(st.top + r2 * (env.H - st.top));
        if (y < y0 || y > y1) continue;
        const c = BANDS[n % 4][1][n % 3];
        for (let k = 0; k < 2 + (n % 3); k += 1) {
          if (x + k >= W || !st.mask[y * W + x + k]) continue;
          const i = ((y - y0) * W + x + k) * 4;
          d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = Math.max(d[i + 3], 170 * glow);
        }
      }
      st.bctx.putImageData(st.img, 0, 0);
      ctx.drawImage(st.buf, 0, 0, W, h, 0, y0, W, h);
    },
    high(ctx, t, env) {
      const lm = env.lm;
      if (!lm) return;
      const s = lm.w / LIGHTHOUSE.w;
      const lamp = { x: lm.x + LAMP_AT.x * s, y: lm.y + LAMP_AT.y * s };
      const on = env.fade * ease((t - 8.6) / 1.5); // the show draws its own beam till then
      if (on <= 0.01) return;
      // two arms that sweep round the lamp, out over the bay (the ring flattened: we look down on it)
      const turn = t * 1.1;
      const REACH = 170;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const side of [0, Math.PI]) {
        const a = turn + side;
        const ex = lamp.x + Math.cos(a) * REACH; const ey = lamp.y + Math.sin(a) * REACH * 0.6;
        const len = Math.hypot(ex - lamp.x, ey - lamp.y) || 1;
        const nx = -(ey - lamp.y) / len; const ny = (ex - lamp.x) / len;
        // brighter when it swings toward us (down the map)
        const toUs = 0.55 + 0.45 * Math.max(0, Math.sin(a));
        for (const [wide, shine] of [[len * 0.13, 0.22], [len * 0.045, 0.3]]) {
          const grad = ctx.createLinearGradient(lamp.x, lamp.y, ex, ey);
          grad.addColorStop(0, `rgba(255, 246, 190, ${(on * shine * toUs).toFixed(3)})`);
          grad.addColorStop(0.55, `rgba(255, 240, 170, ${(on * shine * toUs * 0.45).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(255, 236, 160, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(lamp.x + nx * 1.5, lamp.y + ny * 1.5);
          ctx.lineTo(ex + nx * wide, ey + ny * wide);
          ctx.lineTo(ex - nx * wide, ey - ny * wide);
          ctx.lineTo(lamp.x - nx * 1.5, lamp.y - ny * 1.5);
          ctx.fill();
        }
      }
      ctx.restore();
      // the lamp's own glow
      ctx.fillStyle = `rgba(255, 246, 200, ${(on * 0.35).toFixed(3)})`;
      ctx.fillRect(Math.round(lamp.x) - 4, Math.round(lamp.y) - 2, 9, 5);
      ctx.fillRect(Math.round(lamp.x) - 2, Math.round(lamp.y) - 4, 5, 9);
    },
  },
};

// ---------- the other maps ----------

/**
 * A pixel picture in the maps' own way (maplife.js): rows of letters, one map pixel each, the shape
 * wrapped in the game's ink (K), dancing at the family party. At night its colours go through the
 * map's night (nightfx.js), as the villagers and critters do, unless it is a light (lit).
 */
function critter(ctx, env, rows, x, y, pal, flip = false, a = 1, lit = false) {
  if (a <= 0.01) return;
  if (a < 1) ctx.globalAlpha = a;
  drawRows(ctx, x, y, rows, env.night && !lit ? nightPal(pal, env.theme) : pal, flip, false);
  if (a < 1) ctx.globalAlpha = 1;
}
const nightPals = new WeakMap();
function nightPal(pal, mapId) {
  let p = nightPals.get(pal);
  if (!p) { p = Object.fromEntries(Object.entries(pal).map(([k, c]) => [k, nightColor(c, mapId)])); nightPals.set(pal, p); }
  return p;
}
/** A picture (a canvas) as it looks at night on this map, or as it is by day. */
const ZION_BEDS = [[88, 708], [139, 699], [190, 708], [328, 699], [390, 708]];
const byNight = (env, pic) => (env.night ? nightSprite(pic, env.theme) : pic);

// a 4 x 4 ordered dither, for pools of light that fade out in pixels the way the night's lamps do
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const pools = new Map();
/** A round pool of light, r round, dithered out to its edge (a picture, kept). */
function poolPic(rgb, r) {
  const key = `${rgb}|${r}`;
  if (pools.has(key) && !lostCanvas(pools.get(key))) return pools.get(key);
  const n = r * 2 + 1;
  const c = keptCanvas(n, n); // kept in memory (pixelkit.js lostCanvas)
  const g = c.getContext('2d');
  for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) {
    const d = Math.hypot(x - r, y - r) / (r + 0.5);
    if (d >= 1) continue;
    const k = 1 - d;
    // a soft core, then a dithered ring that thins out
    const a = k > 0.55 ? 0.5 : k > 0.3 ? 0.32 : k * 2.2 > BAYER[(y % 4) * 4 + (x % 4)] ? 0.22 : 0;
    if (!a) continue;
    g.fillStyle = `rgba(${rgb}, ${a})`;
    g.fillRect(x, y, 1, 1);
  }
  pools.set(key, c);
  return c;
}
/** A soft round pool of light round a spot. */
function glow(ctx, x, y, rgb, a, r = 3) {
  if (a <= 0.01) return;
  const R = Math.max(2, Math.round(r));
  ctx.globalAlpha = clamp01(a);
  ctx.drawImage(poolPic(rgb, R), Math.round(x) - R, Math.round(y) - R);
  ctx.globalAlpha = 1;
}
const inView = (v, x, y, m = 12) => x > v.left - m && x < v.right + m && y > v.top - m && y < v.bottom + m;

/**
 * Spots of the map's land that pass test(r, g, b) (sampled every few pixels), for things to stand
 * on, off the houses and props. Read from the land as it is by day, so they are the same spots by
 * night (the night's land has other colours).
 */
function landSpots(env, test, step = 6, pad = 6) {
  const { W, H, L } = env;
  let px = null;
  try { px = env.dayLand?.getContext('2d').getImageData(0, 0, W, H).data; } catch { px = null; }
  const out = [];
  if (!px) return out;
  for (let y = 8; y < H - 8; y += step) for (let x = 8; x < W - 8; x += step) {
    const i = (y * W + x) * 4;
    if (L?.blocked?.(x, y, pad)) continue;
    if (env.blocks?.some(([bx, by, bw, bh]) => x > bx - pad && x < bx + bw + pad && y > by - pad && y < by + bh + pad)) continue; // December's tree and lanterns
    if (test(px[i], px[i + 1], px[i + 2])) out.push({ x, y });
  }
  return out;
}
const pickOf = (list) => list[Math.floor(Math.random() * list.length)];
/** Halfway between two #rrggbb colours. */
const mixHex = (a, b) => `#${[1, 3, 5].map((i) => Math.round((parseInt(a.slice(i, i + 2), 16) + parseInt(b.slice(i, i + 2), 16)) / 2).toString(16).padStart(2, '0')).join('')}`;
const weedCol = (env, c) => (env.night ? nightColor(c, env.theme) : c);
/** A spot of the list, taken out of it with its near neighbours (closer than gap), so the next one is elsewhere. */
function apart(list, gap) {
  if (!list.length) return null;
  const p = pickOf(list);
  const left = list.filter((q) => Math.hypot(q.x - p.x, q.y - p.y) >= gap);
  if (left.length) { list.length = 0; list.push(...left); }
  return p;
}

/** A little particle list: dots that move, fall and fade. */
function parts() {
  const list = [];
  return {
    add(p) { list.push({ life: 0, vx: 0, vy: 0, g: 0, size: 1, ...p }); },
    run(ctx, a) {
      for (let i = list.length - 1; i >= 0; i -= 1) {
        const p = list[i];
        p.life += 1; p.x += p.vx; p.y += p.vy; p.vy += p.g;
        if (p.life > p.max) { list.splice(i, 1); continue; }
        const f = 1 - p.life / p.max;
        ctx.fillStyle = `rgba(${p.c}, ${(a * Math.min(1, f * 1.6)).toFixed(3)})`;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
    },
    get n() { return list.length; },
  };
}
/** The buddy's trail: where its feet have been, newest last, each with the time it stepped there. */
function trail(st, env, t, gap) {
  const b = env.buddy();
  const last = st.steps[st.steps.length - 1];
  if (!last || Math.hypot(b.x - last.x, b.y - last.y) >= gap) st.steps.push({ x: b.x, y: b.y, t, n: (last?.n || 0) + 1 });
  while (st.steps.length && t - st.steps[0].t > st.keep) st.steps.shift();
  return st.steps;
}

// the little pictures, in the maps' own way: one map pixel each, inked, lit from the top left
// (maplife.js sprite() wraps each in its outline)
// a ghost crab: the beach's own crab (maplife.js) in pale glowing greens
const GHOST_PAL = { l: '#f0fffa', r: '#a8f5dc', d: '#62cdb0', o: '#3a9a84', e: '#ffffff', p: '#2a1838' };
// a baby octopus, front on: l light, g body, d shade, W eye white, k pupil, p cheek; arms in two waves
const BABY_OCTO = [
  inked(['..lll..', '.llggg.', 'lgggggd', 'gWkgWkd', 'gpgggpd', '.gdgdg.', 'g.g.g.g', 'd.d.d.d']),
  inked(['..lll..', '.llggg.', 'lgggggd', 'gWkgWkd', 'gpgggpd', '.gdgdg.', '.g.g.g.', 'd.d.d.d']),
];
const BABY_OCTO_BLINK = inked(['..lll..', '.llggg.', 'lgggggd', 'gkkgkkd', 'gpgggpd', '.gdgdg.', 'g.g.g.g', 'd.d.d.d']);
const OCTO_PALS = [['#ffd0e4', '#f783ac', '#c2255c'], ['#e5dbff', '#b197fc', '#7048e8'], ['#c3fae8', '#63e6be', '#0ca678']].map(([l, g, d]) => ({ l, g, d, W: '#ffffff', k: '#1a1030', p: '#ff8fab' }));
// a phoenix egg: Y shine, y gold, o orange, r red
const EGG = inked(['.yy.', 'yYyo', 'yyoo', 'yorr', 'oorr', '.rr.']);
const EGG_PAL = { Y: '#fffbe0', y: '#ffe066', o: '#ff922b', r: '#e03131' };
// the phoenix chick, facing right: f its flame crest, y gold, Y shine, o orange, r red wing tip, k eye, B b beak and feet
const CHICK = [
  inked(['...f...', '..ff...', '.yyyy..', 'yYyyky.', 'yyyyyBb', 'oyyyyy.', 'roooyo.', '.rooo..', '..b.b..']),
  inked(['...f...', '..ff...', '.yyyy..', 'yYyyky.', 'yyyyyBb', 'oyyyyy.', 'rroooo.', '.rooo..', '.b...b.']),
];
const CHICK_PAL = { f: '#ff6b2b', y: '#ffd43b', Y: '#fff3bf', o: '#ff922b', k: '#2a1010', B: '#ffa94d', b: '#d9480f', r: '#e03131' };
// a red-eyed tree frog, front on: l light, g green, d shade, b belly, R red eyes, k pupils, o orange
// toes; croaking, its throat puffs out (y, Y)
const FROG = inked(['.RR...RR.', 'RkR...RkR', 'lllgggggg', 'lggggggdd', 'gbbbbbbgd', 'ogbbbbbgo', 'o.o...o.o']);
const FROG_CROAK = inked(['.RR...RR.', 'RkR...RkR', 'lllgggggg', 'lggggggdd', 'gbyyyyygd', 'ogyYYYygo', 'o.yyyyy.o']);
const FROG_PAL = { l: '#8ce99a', g: '#40c057', d: '#2b8a3e', b: '#e9fac8', R: '#f03e3e', k: '#1a1010', o: '#ff922b', y: '#fff3bf', Y: '#ffffff' };
const STARFISH = inked(['..y..', 'yyyyy', '.yYy.', '.y.y.']);
const STAR_PAL = { y: '#ffe066', Y: '#fff9db' };
const STAR_TWINKLE = { y: '#fff3bf', Y: '#ffffff' };
// the moon worm's head, as the show and the cave paint it (showart.js paintWorm): four pictures, its
// antennae swaying; the head's middle at (WORM.x, WORM.y)
const WORM = { w: 34, h: 30, x: 17, y: 19 };
let wormHeads = null;
function wormHead(i) {
  if (!wormHeads || wormHeads.some(lostCanvas)) {
    wormHeads = [0, 1, 2, 3].map((k) => {
      const c = keptCanvas(WORM.w, WORM.h); // kept in memory (pixelkit.js lostCanvas)
      paintWorm(c.getContext('2d'), [], WORM.x, WORM.y, (k / 4) * ((Math.PI * 2) / 8));
      return c;
    });
  }
  return wormHeads[i % 4];
}
// the dust it pushes up as it tunnels, in the moon's own greys: a light top and a shadow under
const MOUND = inked(['.lll.', 'lllmm', 'mmmmd'], false);
const MOUND_PAL = { l: '#d6d4e4', m: '#a9a7bc', d: '#7c7a96' };

Object.assign(LINGER, {
  // The ghost ship wreck: glowing ghost crabs scuttle round it, will-o'-wisps float over it, and the
  // buddy leaves glowing green footprints wherever it goes
  'bg-sunset': {
    tint: [20, 26, 70, 0.34],
    init(env) {
      const lm = env.lm || { x: env.W / 2, y: env.H / 2, w: 40, h: 30 };
      const cx = lm.x + lm.w / 2; const cy = lm.y + lm.h * 0.8;
      return {
        cx, cy, steps: [], keep: 14,
        crabs: Array.from({ length: 5 }, (_, i) => ({ x: cx + rand(-60, 60), y: cy + rand(-4, 22), ph: rand(0, 6), r: rand(10, 24), sp: rand(0.3, 0.6), i })),
        wisps: Array.from({ length: 5 }, () => ({ a: rand(0, 6.3), r: rand(18, 46), h: rand(10, 30), sp: rand(0.15, 0.3) })),
      };
    },
    low(ctx, t, env, st) {
      // footprints, left and right, fading
      const steps = trail(st, env, t, 5);
      for (const s of steps) {
        const a = env.fade * (1 - (t - s.t) / st.keep);
        if (a <= 0) continue;
        const side = s.n % 2 ? -2 : 1;
        ctx.fillStyle = `rgba(120, 255, 170, ${(0.7 * a).toFixed(3)})`;
        ctx.fillRect(Math.round(s.x) + side, Math.round(s.y) - 1, 2, 1);
        ctx.fillStyle = `rgba(120, 255, 170, ${(0.25 * a).toFixed(3)})`;
        ctx.fillRect(Math.round(s.x) + side - 1, Math.round(s.y) - 2, 4, 3);
      }
    },
    high(ctx, t, env, st) {
      const v = env.view(); const on = env.fade * ease((t - 7) / 2);
      if (on <= 0.01) return;
      for (const c of st.crabs) {
        const x = c.x + Math.sin(t * c.sp + c.ph) * c.r; const y = c.y + Math.sin(t * 0.2 + c.ph) * 2;
        if (!inView(v, x, y)) continue;
        glow(ctx, x + 6, y + 4, '150, 255, 210', on * 0.7, 9);
        const legs = Math.floor(t * 6 + c.i) % 2; const snap = Math.floor(t * 1.5 + c.i * 0.7) % 4 === 0 ? 1 : 0;
        critter(ctx, env, CRAB[legs][snap], x, y, GHOST_PAL, false, on * 0.9, true);
      }
      for (const w of st.wisps) {
        const a = w.a + t * w.sp;
        const x = st.cx + Math.cos(a) * w.r; const y = st.cy - w.h + Math.sin(a * 1.7) * 6;
        if (!inView(v, x, y)) continue;
        const flick = 0.75 + 0.25 * Math.sin(t * 7 + w.r);
        glow(ctx, x, y, '120, 255, 170', on * flick, 7);
        ctx.fillStyle = `rgba(235, 255, 240, ${(on * flick).toFixed(3)})`;
        ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 3);
      }
    },
  },

  // The Kraken's ship: little glowing octopuses hide all over the map and peek out; bubbles stream
  // up from the wreck
  'bg-ocean': {
    init(env) {
      const spots = landSpots(env, (r, g, b) => b > r + 20 && r + g + b > 120 && r + g + b < 520, 10);
      const lm = env.lm || { x: env.W / 2, y: env.H / 2, w: 40, h: 30 };
      return {
        spots, lm, bubbles: parts(), last: 0,
        octos: Array.from({ length: 16 }, (_, i) => ({ ...(pickOf(spots) || { x: rand(20, env.W - 20), y: rand(20, env.H - 20) }), at: i * 0.7 + rand(0, 2), hue: i % 3 })),
      };
    },
    high(ctx, t, env, st) {
      const v = env.view(); const on = env.fade * ease((t - 7) / 2);
      if (on <= 0.01) return;
      const GL = ['247, 131, 172', '177, 151, 252', '99, 230, 190'];
      for (const o of st.octos) {
        // hidden 2 s, peeks 2 s, up and waving 4 s, ducks 1 s, then off somewhere else
        let k = (t - o.at) % 9;
        if (t < o.at) continue;
        if (k < 0.05 && st.spots.length) Object.assign(o, pickOf(st.spots));
        if (k < 2 || !inView(v, o.x, o.y)) continue;
        k -= 2;
        // peeking: only its head over the sand; up: all of it, arms waving; ducking: the top of its head
        const blink = Math.floor(t * 3 + o.hue) % 9 === 0;
        const full = blink ? BABY_OCTO_BLINK : BABY_OCTO[Math.floor(t * 4) % 2];
        const rows = k < 2 ? full.slice(0, 6) : k < 6 ? full : full.slice(0, 3);
        glow(ctx, o.x + 4, o.y + 6, GL[o.hue], on * 0.8, 8);
        critter(ctx, env, rows, o.x, o.y + full.length - rows.length, OCTO_PALS[o.hue], false, on, true);
      }
      // bubbles from the wreck
      if (t - st.last > 0.2) {
        st.last = t;
        for (let i = 0; i < 3; i += 1) st.bubbles.add({ x: st.lm.x + st.lm.w * rand(0.25, 0.75), y: st.lm.y + st.lm.h * rand(0.3, 0.7), vx: rand(-0.15, 0.15), vy: rand(-0.9, -0.5), max: Math.floor(rand(50, 90)), size: Math.random() < 0.4 ? 3 : 2, c: '208, 235, 255' });
      }
      st.bubbles.run(ctx, on * 0.8);
    },
  },

  // The moon worm's cave: the worm tunnels under the dust (a ripple you can follow) and pops up from
  // a different crater each time
  'bg-space': {
    init(env) {
      const spots = landSpots(env, (r, g, b) => Math.abs(r - g) < 18 && b >= g - 4 && b - r < 60 && r + g + b > 330 && r + g + b < 620, 8, 14);
      const lm = env.lm || { x: env.W / 2, y: env.H / 2, w: 40, h: 30 };
      return { spots, from: { x: lm.x + lm.w * 0.3, y: lm.y + lm.h }, to: null, start: 9, dust: parts() };
    },
    low(ctx, t, env, st) {
      if (!st.spots.length) return;
      const on = env.fade;
      // a trip: 7 s under the dust, 3 s up looking round, then the next
      if (!st.to) {
        const near = st.spots.filter((p) => { const d = Math.hypot(p.x - st.from.x, p.y - st.from.y); return d > 60 && d < 170; });
        st.to = pickOf(near.length ? near : st.spots);
      }
      const k = t - st.start;
      if (k < 0) return;
      const u = Math.min(1, k / 7);
      const at = (w) => ({
        x: st.from.x + (st.to.x - st.from.x) * w + Math.sin(w * 9) * 6 * (1 - w) * w * 4,
        y: st.from.y + (st.to.y - st.from.y) * w + Math.cos(w * 7) * 4 * (1 - w) * w * 4,
      });
      const hd = at(u);
      st.head = { x: hd.x, y: hd.y, up: k >= 7 };
      if (u < 1) {
        // a bending row of little dust mounds behind it, the newest highest, settling as it goes
        const pal = env.night ? nightPal(MOUND_PAL, env.theme) : MOUND_PAL;
        const len = Math.hypot(st.to.x - st.from.x, st.to.y - st.from.y) || 1;
        const gap = 3.5 / len; // a mound every few map pixels, one running into the next
        for (let w = u, i = 0; w > 0 && i < 44; w -= gap, i += 1) {
          const p = at(w);
          if (env.L?.blocked?.(p.x, p.y, 0)) continue; // not over the houses
          const a = on * (1 - i / 44);
          const rows = i < 4 ? MOUND : MOUND.slice(1);
          ctx.globalAlpha = a;
          drawRows(ctx, p.x - 2, p.y - rows.length + 1, rows, pal, false, false);
          ctx.globalAlpha = 1;
        }
        if (Math.random() < 0.5) st.dust.add({ x: hd.x + rand(-2, 2), y: hd.y - 2, vx: rand(-0.4, 0.4), vy: rand(-0.6, -0.2), g: 0.05, max: 10, c: env.night ? '150, 150, 190' : '214, 212, 228' });
      }
      st.dust.run(ctx, on);
      if (k > 10) { st.from = st.to; st.to = null; st.start = t + rand(2, 5); }
    },
    high(ctx, t, env, st) {
      const h = st.head;
      if (!h?.up || !st.to) return;
      const k = t - st.start - 7; // 0 .. 3
      const rise = Math.min(1, k * 3) - Math.max(0, (k - 2.6) * 3);
      if (rise <= 0) return;
      // the hole it comes up from, and its head over the rim (the part still under the dust hidden)
      const hx = Math.round(h.x); const hy = Math.round(h.y);
      const hole = env.night ? nightPal(MOUND_PAL, env.theme) : MOUND_PAL;
      ctx.globalAlpha = env.fade;
      ctx.fillStyle = '#2a1838'; ctx.fillRect(hx - 8, hy, 16, 2);
      ctx.fillStyle = hole.d; ctx.fillRect(hx - 9, hy + 2, 18, 1); ctx.fillRect(hx - 10, hy, 1, 2); ctx.fillRect(hx + 8, hy, 1, 2);
      ctx.fillStyle = hole.l; ctx.fillRect(hx - 9, hy - 1, 18, 1);
      const pic = byNight(env, wormHead(Math.floor(t * 4)));
      const show = Math.round((WORM.y + 7) * rise); // rows of it above the rim
      if (show > 0) ctx.drawImage(pic, 0, 0, WORM.w, show, hx - WORM.x, hy - show, WORM.w, show); // the top of it first
      ctx.globalAlpha = 1;
    },
  },

  // The Dragon King's gatehouse: gold glints float up from the dragon's hoard, the Dragon King
  // flies over the castle now and then, and once in a while a firework pops over it
  'bg-castle': {
    init(env) {
      const lm = env.lm || { x: env.W / 2, y: env.H / 2, w: 60, h: 60 };
      return { lm, glints: parts(), bang: parts(), nextFly: 12, nextBang: 18 };
    },
    high(ctx, t, env, st) {
      const on = env.fade * ease((t - 7) / 2);
      if (on <= 0.01) return;
      const v = env.view(); const { lm } = st;
      // the hoard in the gateway glints, and sparkles drift up from it
      if (Math.random() < 0.5) st.glints.add({ x: lm.x + lm.w * rand(0.36, 0.64), y: lm.y + lm.h * rand(0.78, 0.92), vx: rand(-0.1, 0.1), vy: rand(-0.6, -0.25), max: Math.floor(rand(25, 45)), size: Math.random() < 0.3 ? 2 : 1, c: pickOf(['255, 224, 102', '255, 255, 255', '252, 196, 25']) });
      st.glints.run(ctx, on);
      // the Dragon King's flight: 12 s across the top of the view, wings beating
      if (t > st.nextFly + 12) st.nextFly = t + rand(25, 40);
      const k = (t - st.nextFly) / 12;
      if (k > 0 && k < 1) {
        const D = kingFrames(1);
        const x = env.W + 10 - k * (env.W + D.w + 20);
        const y = v.top + 52 + Math.sin(k * Math.PI * 3) * 8; // under the top bar
        ctx.globalAlpha = on;
        ctx.drawImage(byNight(env, D.fly[Math.floor(t * 6) % 3]), Math.round(x), Math.round(y));
        ctx.globalAlpha = 1;
        if (Math.random() < 0.4) st.glints.add({ x: x + D.w * 0.6, y: y + D.h * 0.6, vy: 0.4, vx: 0.3, max: 18, c: '255, 224, 102' });
      }
      // a firework now and then
      if (t > st.nextBang) {
        st.nextBang = t + rand(25, 45);
        const bx = lm.x + lm.w / 2 + rand(-50, 50); const by = Math.max(v.top + 20, lm.y - rand(20, 45));
        const c = pickOf(['255, 224, 102', '255, 107, 107', '116, 192, 252', '178, 242, 187']);
        for (let i = 0; i < 32; i += 1) { const a = (i / 32) * Math.PI * 2; st.bang.add({ x: bx, y: by, vx: Math.cos(a) * rand(0.9, 1.7), vy: Math.sin(a) * rand(0.9, 1.7), g: 0.04, max: 24, size: 2, c }); }
      }
      st.bang.run(ctx, on);
    },
  },

  // The volcano's stone face: embers float up from the volcano with a red glow, and a phoenix egg
  // glows in the moss on the stone's head; now and then a chick hops out and back in
  'bg-volcano': {
    tint: [40, 16, 40, 0.3],
    init(env) {
      const v = (env.L.props || []).find((p) => p.kind === 'volcano' || p.type === 'volcano' || p.name === 'volcano');
      const crater = v ? { x: v.x + 60, y: v.y + 14 } : { x: 360, y: 30 };
      const lm = env.lm || { x: env.W / 2, y: env.H / 2, w: 40, h: 30 };
      // the lava river: points along it, for embers to rise from all down the map
      const lava = [];
      for (const w of env.L.water || []) {
        if (w.kind !== 'lava') continue;
        for (let i = 1; i < w.pts.length; i += 1) {
          const [x0, y0] = w.pts[i - 1]; const [x1, y1] = w.pts[i];
          for (let u = 0; u < 1; u += 0.05) lava.push({ x: x0 + (x1 - x0) * u, y: y0 + (y1 - y0) * u, w: w.w });
        }
      }
      return { crater, lava, egg: { x: lm.x + lm.w * 0.36, y: lm.y + lm.h * 0.1 }, fall: { x: lm.x + lm.w * 0.9, y: lm.y, h: lm.h }, embers: parts(), next: 14 };
    },
    low(ctx, t, env, st) {
      const on = env.fade * ease((t - 6) / 3);
      if (on <= 0.01) return;
      const p = 0.75 + 0.25 * Math.sin(t * 1.4);
      for (const [r, a] of [[34, 0.07], [22, 0.1], [12, 0.14]]) {
        ctx.fillStyle = `rgba(255, 90, 30, ${(a * p * on).toFixed(3)})`;
        ctx.fillRect(Math.round(st.crater.x - r), Math.round(st.crater.y - r * 0.6), r * 2, Math.round(r * 1.2));
      }
    },
    high(ctx, t, env, st) {
      const on = env.fade * ease((t - 6) / 3);
      if (on <= 0.01) return;
      const vw = env.view();
      for (const q of st.lava) if (Math.random() < 0.05 && inView(vw, q.x, q.y)) st.embers.add({ x: q.x + rand(-q.w / 3, q.w / 3), y: q.y + rand(-q.w / 4, q.w / 4), vx: rand(-0.2, 0.2), vy: rand(-0.7, -0.3), max: Math.floor(rand(20, 45)), size: Math.random() < 0.25 ? 2 : 1, c: pickOf(['255, 224, 102', '255, 146, 43', '240, 62, 62']) });
      // sparks off the stone's lava fall, right where the kid is after the show
      for (let i = 0; i < 2; i += 1) st.embers.add({ x: st.fall.x + rand(4, 12), y: st.fall.y + st.fall.h * rand(0.25, 0.9), vx: rand(-0.25, 0.35), vy: rand(-0.8, -0.3), max: Math.floor(rand(20, 40)), size: Math.random() < 0.3 ? 2 : 1, c: pickOf(['255, 224, 102', '255, 146, 43', '240, 62, 62']) });
      for (let i = 0; i < 2; i += 1) st.embers.add({ x: st.crater.x + rand(-8, 8), y: st.crater.y + rand(-2, 2), vx: rand(-0.35, 0.35), vy: rand(-0.9, -0.35), g: 0.004, max: Math.floor(rand(30, 70)), size: Math.random() < 0.2 ? 2 : 1, c: pickOf(['255, 224, 102', '255, 146, 43', '240, 62, 62']) });
      st.embers.run(ctx, on);
      // the egg, glowing as it breathes
      const { x, y } = st.egg;
      const pulse = 0.6 + 0.4 * Math.sin(t * 2.2);
      glow(ctx, x + 3, y + 4, '255, 160, 60', on * pulse, 8);
      critter(ctx, env, EGG, x, y, EGG_PAL, false, on, true);
      // the chick: out for 5 s every so often, hopping about the egg
      if (t > st.next + 5) st.next = t + rand(18, 32);
      const k = t - st.next;
      if (k > 0 && k < 5) {
        const hop = Math.abs(Math.sin(k * 5)) * 3;
        const cx = x + 9 + (Math.sin(k * 1.3) + 1) * 7; // beside the egg, not over it
        // a firebird: at night its crest and shine keep their ember, the rest takes the night
        st.chickPal ||= env.night ? { ...nightPal(CHICK_PAL, env.theme), f: CHICK_PAL.f, Y: CHICK_PAL.Y, y: mixHex(CHICK_PAL.y, nightColor(CHICK_PAL.y, env.theme)) } : CHICK_PAL;
        critter(ctx, env, CHICK[Math.floor(k * 6) % 2], cx, y - 3 - hop, st.chickPal, Math.cos(k * 1.3) < 0, on, true);
        if (Math.floor(k * 10) % 4 === 0) st.embers.add({ x: cx + 4, y: y - 3 - hop, vx: rand(-0.3, 0.3), vy: -0.5, max: 12, c: '255, 224, 102' });
      }
    },
  },

  // The pot of gold: the buddy leaves a short rainbow wherever it walks, and sparkles drift down
  'bg-rainbow': {
    init() { return { steps: [], keep: 6, sparks: parts() }; },
    low(ctx, t, env, st) {
      const on = env.fade * ease((t - 6) / 2);
      if (on <= 0.01) return;
      const steps = trail(st, env, t, 1.5);
      const BOW = ['224, 49, 49', '255, 146, 43', '255, 212, 59', '81, 207, 102', '51, 154, 240', '92, 124, 250', '204, 93, 232'];
      // each step lays the seven bands side by side across the way the buddy walks, so the trail is
      // a ribbon of rainbow whichever way it goes
      steps.forEach((s, j) => {
        const a = on * (1 - (t - s.t) / st.keep);
        if (a <= 0) return;
        const p = steps[Math.max(0, j - 1)]; const q = steps[Math.min(steps.length - 1, j + 1)];
        let dx = q.x - p.x; let dy = q.y - p.y; const l = Math.hypot(dx, dy);
        if (l < 0.5) { dx = 1; dy = 0; } else { dx /= l; dy /= l; }
        const nx = -dy; const ny = dx; // across
        BOW.forEach((c, i) => {
          ctx.fillStyle = `rgba(${c}, ${(0.9 * a).toFixed(3)})`;
          const o = (i - 3) * 2 * (nx < 0 || (nx === 0 && ny < 0) ? -1 : 1); // red always on the upper or left side
          ctx.fillRect(Math.round(s.x + nx * o) - 1, Math.round(s.y - 7 + ny * o) - 1, 2, 2);
        });
      });
    },
    high(ctx, t, env, st) {
      const on = env.fade * ease((t - 6) / 2);
      if (on <= 0.01) return;
      const v = env.view();
      if (Math.random() < 0.6) st.sparks.add({ x: rand(v.left, v.right), y: v.top + rand(0, (v.bottom - v.top) * 0.6), vy: rand(0.15, 0.4), vx: rand(-0.1, 0.1), max: Math.floor(rand(30, 60)), size: Math.random() < 0.25 ? 2 : 1, c: pickOf(['255, 255, 255', '255, 224, 102', '252, 194, 215', '178, 242, 187', '165, 216, 255']) });
      st.sparks.run(ctx, on);
    },
  },

  // The star whale (its landmark already has its ring of planets): it swims a slow loop over the map now and then, and little
  // schools of starfish wander out
  'bg-galaxy': {
    tint: [20, 10, 50, 0.3],
    init(env) {
      const lm = env.lm || { x: env.W / 2, y: env.H / 2, w: 40, h: 30 };
      return {
        lm, nextSwim: 14,
        schools: Array.from({ length: 4 }, () => ({ x: rand(0, env.W), y: rand(40, env.H - 40), vx: rand(0.15, 0.35) * (Math.random() < 0.5 ? -1 : 1), ph: rand(0, 6) })),
      };
    },
    high(ctx, t, env, st) {
      const on = env.fade * ease((t - 7) / 2);
      if (on <= 0.01) return;
      const v = env.view();
      for (const s of st.schools) {
        s.x += s.vx; if (s.x < -20) s.x = env.W + 20; if (s.x > env.W + 20) s.x = -20;
        for (let i = 0; i < 5; i += 1) {
          const x = s.x - Math.sign(s.vx) * i * 10 + Math.sin(t + i) * 2; const y = s.y + Math.sin(t * 1.4 + i * 1.3 + s.ph) * 4 + (i % 2) * 7;
          if (!inView(v, x, y)) continue;
          const tw = Math.sin(t * 4 + i + s.ph) > 0.6;
          glow(ctx, x + 3, y + 3, '255, 224, 102', on * 0.5, 5);
          critter(ctx, env, STARFISH, x, y, tw ? STAR_TWINKLE : STAR_PAL, false, on, true);
        }
      }
      // the whale's swim: 22 s across the map and back round
      if (t > st.nextSwim + 22) st.nextSwim = t + rand(20, 35);
      const k = (t - st.nextSwim) / 22;
      if (k > 0 && k < 1) {
        const N = whaleFrames(2 / 3);
        const x = -N.w + k * (env.W + N.w * 2);
        const y = Math.max(v.top + 10, Math.min(v.bottom - N.h - 10, v.top + (v.bottom - v.top) * 0.3 + Math.sin(k * Math.PI * 2) * 30));
        const sing = Math.sin(k * 20) > 0.85;
        const a = on * Math.min(1, k * 8, (1 - k) * 8);
        const pic = sing ? N.sing : N.swim;
        // at night a little toned, as the big whale on its landmark is
        ctx.globalAlpha = a;
        ctx.drawImage(env.night ? nightSprite(pic, env.theme) : pic, Math.round(x + N.x0), Math.round(y + N.y0));
        if (env.night) { ctx.globalAlpha = a * 0.45; ctx.drawImage(pic, Math.round(x + N.x0), Math.round(y + N.y0)); }
        ctx.globalAlpha = 1;
      }
    },
  },

  // The kapok: a light warm drizzle, a small rainbow over the tree, and frogs on the leaves that croak
  'bg-rainforest': {
    init(env) {
      const spots = landSpots(env, (r, g, b) => g > r + 25 && g > b + 15 && r + g + b < 520, 9);
      const lm = env.lm || { x: env.W / 2, y: env.H / 2, w: 40, h: 30 };
      const free = [...spots];
      return { lm, drops: [], frogs: Array.from({ length: 8 }, (_, i) => ({ ...(apart(free, 30) || { x: rand(10, env.W - 10), y: rand(10, env.H - 10) }), ph: rand(0, 6), i })), spots };
    },
    low(ctx, t, env, st) {
      const on = env.fade * ease((t - 7) / 2);
      if (on <= 0.01) return;
      const v = env.view();
      for (const f of st.frogs) {
        // now and then a frog hops to another leaf
        if (Math.floor((t + f.ph * 5) / 14) !== f.hopAt) { f.hopAt = Math.floor((t + f.ph * 5) / 14); if (st.spots.length && t > 10) { const far = st.spots.filter((p) => st.frogs.every((o) => o === f || Math.hypot(o.x - p.x, o.y - p.y) > 24)); Object.assign(f, pickOf(far.length ? far : st.spots)); } }
        if (!inView(v, f.x, f.y)) continue;
        const croak = Math.sin(t * 2 + f.ph * 3) > 0.9; // its throat puffs out
        critter(ctx, env, croak ? FROG_CROAK : FROG, f.x - 5, f.y - 8, FROG_PAL, false, on);
      }
    },
    high(ctx, t, env, st) {
      const on = env.fade * ease((t - 7) / 2);
      if (on <= 0.01) return;
      const v = env.view();
      // a little rainbow over the kapok
      const { lm } = st;
      const cx = lm.x + lm.w / 2; const cy = lm.y + lm.h * 0.35; const R = lm.w * 0.62;
      const BOW = ['224, 49, 49', '255, 146, 43', '255, 212, 59', '81, 207, 102', '51, 154, 240', '132, 94, 247'];
      const bowA = env.night ? 0.12 : 0.5; // a moonbow at night: faint
      BOW.forEach((c, i) => {
        ctx.fillStyle = `rgba(${c}, ${(bowA * on).toFixed(3)})`;
        for (let a = Math.PI * 1.08; a < Math.PI * 1.92; a += 0.015) ctx.fillRect(Math.round(cx + Math.cos(a) * (R - i * 2)), Math.round(cy + Math.sin(a) * (R - i * 2) * 0.7), 2, 2);
      });
      // the drizzle: a few short streaks in view
      while (st.drops.length < 45) st.drops.push({ x: rand(v.left, v.right + 30), y: rand(v.top - 40, v.bottom), s: rand(2.5, 3.5) });
      ctx.fillStyle = `rgba(190, 225, 255, ${((env.night ? 0.3 : 0.5) * on).toFixed(3)})`;
      for (const d of st.drops) {
        d.x -= d.s * 0.35; d.y += d.s;
        if (d.y > v.bottom || d.x < v.left - 4) { d.x = rand(v.left, v.right + 30); d.y = v.top - rand(0, 20); }
        ctx.fillRect(Math.round(d.x), Math.round(d.y), 1, 3);
      }
    },
  },

  // The Stone Giant's monsoon: after rain, waterfalls run off every cliff in the canyon, with mist and
  // a scrap of rainbow at the foot of each, and the dinosaurs lie in their beds again, washed clean
  'bg-zion': {
    tint: [60, 90, 130, 0.1],
    init(env) {
      const falls = (env.L.mesas || []).flatMap((m, i) => [0.24, 0.62, 0.86].slice(0, m.x1 - m.x0 > 90 ? 3 : 2).map((u, k) => {
        const x = Math.round(m.x0 + (m.x1 - m.x0) * u); const w = 3 + ((i + k) % 3);
        return { x, w, top: m.rim - 6 + ((k * 5) % 7), foot: m.base - 4 - ((i * 3 + k) % 5), ph: i * 1.7 + k };
      })).filter((f) => f.x > 4 && f.x < env.W - 6 && !(env.L.mesas[0].slot && Math.abs(f.x - env.L.mesas[0].slot.x) < 24) && !(env.L.bones || []).some((b) => !b.ground && f.x > b.x - 6 && f.x < b.x + 24 && b.y > f.top && b.y < f.foot));
      return { falls };
    },
    low(ctx, t, env, st) {
      const on = env.fade * ease((t - 6) / 3); if (on <= 0.01) return;
      const v = env.view(); const dim = env.night ? 0.45 : 1;
      ctx.globalAlpha = env.fade * ease((t - 13.8) / 0.8); ZION_BEDS.forEach(([x, y], k) => ctx.drawImage(byNight(env, boneBed(k, 8)), x - 29, y - 14)); ctx.globalAlpha = 1;
      for (const f of st.falls) {
        if (f.x < v.left - 20 || f.x > v.right + 20 || f.foot < v.top || f.top > v.bottom) continue;
        const len = (f.foot - f.top) * Math.min(1, on * 1.4);
        for (let y = 0; y < len; y += 1) { const spread = f.w + (y / len) * 2; for (let x = 0; x < spread; x += 1) { const n = (((x * 17 + Math.floor(y - t * 46 + f.ph * 9) * 5) % 13) + 13) % 13; ctx.fillStyle = `rgba(${n < 4 ? '255, 255, 255' : n < 9 ? '196, 230, 240' : '128, 190, 208'}, ${(on * dim * (n < 9 ? 0.85 : 0.6)).toFixed(2)})`; ctx.fillRect(Math.round(f.x - spread / 2 + x + Math.sin(y * 0.13 + f.ph)), Math.round(f.top + y), 1, 1); } }
        if (!env.night) ['255, 90, 90', '255, 200, 80', '110, 210, 120', '90, 160, 250'].forEach((c, i) => { ctx.fillStyle = `rgba(${c}, ${(on * 0.4).toFixed(2)})`; for (let a = Math.PI * 1.1; a < Math.PI * 1.9; a += 0.06) ctx.fillRect(Math.round(f.x + Math.cos(a) * (14 - i)), Math.round(f.foot + 1 + Math.sin(a) * (12 - i)), 1, 1); });
        for (let k = 0; k < 9; k += 1) { const q = (t * 0.7 + k / 9 + f.ph) % 1; ctx.fillStyle = `rgba(240, 250, 255, ${(on * dim * 0.6 * (1 - q)).toFixed(2)})`; ctx.fillRect(Math.round(f.x + Math.cos(k * 2.4) * (3 + q * 9)), Math.round(f.foot - q * 7 + (k % 3)), 2, 1); }
      }
    },
  },

  // The striped buoy, after the story of the old man and the sea: the evening's glow stays on the
  // islands, the sea twinkles with little glowing things that light up round the boat (and the buddy
  // at the water's edge), the great fish's bones lie on the beach with one of the dream's lions asleep
  // beside them, and far out a marlin leaps in a shower of light
  'bg-keys': {
    tint: [120, 40, 90, 0.26],
    init(env) {
      const wa = env.L.water[0]; const sea = (x, y) => isleDepth(wa, x, y);
      const lights = [];
      while (lights.length < 420) { const x = rand(2, env.W - 2); const y = rand(2, env.H - 2); if (sea(x, y) > 3) lights.push({ x, y, ph: rand(0, 30), sp: rand(0.5, 1.3), c: pick3(GLOWS) }); }
      const spots = []; // where there is room for a leap
      for (let n = 0; n < 4000 && spots.length < 40; n += 1) { const x = rand(50, env.W - 50); const y = rand(60, env.H - 20); if ([-34, 0, 34].every((d) => sea(x + d, y) > 9) && (x < 180 || x > 268 || y < 250 || y > 460)) spots.push([x, y]); }
      return { lights, spots, sea, leap: null, next: 32, night: (c) => (env.night ? nightSprite(c, env.theme) : c) };
    },
    low(ctx, t, env, st) {
      const on = env.fade * ease((t - 3) / 5);
      if (on <= 0.01) return;
      const v = env.view(); const b = env.buddy();
      if (t > 4) { // (they come while the show covers the whole view)
        ctx.globalAlpha = env.fade; const at = (im, x, y, flip) => { ctx.save(); ctx.translate(x, y - im.height); if (flip) ctx.scale(-1, 1); ctx.drawImage(st.night(im), -Math.round(im.width / 2), 0); ctx.restore(); };
        if (inView(v, BONES[0], BONES[1], 60)) at(marlin({ size: 0.6, bites: 12, turn: -0.2 }), BONES[0], BONES[1]);
        if (inView(v, LION[0], LION[1], 40)) { at(lion('king', 'lie'), LION[0], LION[1]); const q = Math.floor(t / 1.7) % 6; at(lion('cub', q === 1 || q === 4 ? 'play' : q === 5 ? 'lie' : 'sit'), LION[0] + 33, LION[1] + 2, true); }
        ctx.globalAlpha = 1;
      }
      for (const l of st.lights) {
        if (!inView(v, l.x, l.y)) continue;
        const near = Math.max(0, 1 - Math.hypot(l.x - b.x, l.y - b.y) / 60);
        const k = Math.max(near, Math.max(0, Math.sin(t * l.sp + l.ph)) ** 4);
        if (k < 0.05) continue;
        const x = Math.round(l.x + Math.sin(t * 0.6 + l.ph) * 2); const y = Math.round(l.y);
        ctx.fillStyle = `rgba(${l.c}, ${(on * k * 0.95).toFixed(3)})`; ctx.fillRect(x, y, k > 0.6 ? 2 : 1, 1);
        if (k > 0.75) { ctx.fillStyle = `rgba(${l.c}, ${(on * 0.35).toFixed(3)})`; ctx.fillRect(x - 1, y, 4, 1); ctx.fillRect(x, y - 1, 2, 3); }
      }
    },
    high(ctx, t, env, st) {
      const on = env.fade * ease((t - 8) / 2);
      if (on <= 0.01) return;
      const v = env.view();
      if (!st.leap && t > st.next) { const s = st.spots.filter(([x, y]) => inView(v, x, y, -20)); const p = s[Math.floor(Math.random() * s.length)]; if (p) st.leap = { x: p[0], y: p[1], t0: t, dir: Math.random() < 0.5 ? -1 : 1 }; else st.next = t + 3; }
      const j = st.leap;
      if (!j) return;
      const u = (t - j.t0) / 1.6;
      if (u > 1.4) { st.leap = null; st.next = t + rand(12, 24); return; }
      const px = (w) => j.x + j.dir * (w - 0.5) * 60; const py = (w) => j.y - Math.sin(w * Math.PI) * 32;
      if (u < 1) {
        ctx.save(); ctx.globalAlpha = on; ctx.beginPath(); ctx.rect(0, 0, env.W, Math.round(j.y)); ctx.clip();
const im = st.night(marlin({ size: 0.42, turn: Math.round((u - 0.5) * 8) * 0.25, bend: u < 0.5 ? -0.5 : 0.6 })); ctx.translate(Math.round(px(u)), Math.round(py(u))); ctx.scale(j.dir, 1); ctx.drawImage(im, -Math.round(im.width / 2), -Math.round(im.height / 2)); ctx.restore();
      }
      for (let k = 0; k < 16; k += 1) { const w = u - k * 0.03; if (w <= 0 || w >= 1) continue; ctx.fillStyle = `rgba(${GLOWS[k % 3]}, ${(on * (1 - k / 16)).toFixed(3)})`; ctx.fillRect(Math.round(px(w) + Math.sin(k * 9) * 5), Math.round(py(w) + 6 + Math.cos(k * 7) * 5), 1 + (k % 3 === 0), 1); }
    },
  },
  // The ship's bell, after the story of the kraken with the toothache: one arm of the kraken stays up in
  // the lagoon and waves (harder when the buddy comes near, and now and then it ducks and pops up again;
  // its suckers glow by night), gold coins lie all along the beaches, and in the anchor graveyard stands one shiny new anchor with a tooth on it
  'bg-pirate': {
    tint: [110, 40, 90, 0.2],
    init(env) {
      const wa = env.L.water[0]; const col = env.night ? (c) => nightColor(c, env.theme) : (c) => c; const coins = [];
      for (let n = 0; n < 20000 && coins.length < 90; n += 1) { const x = Math.round(rand(6, env.W - 6)); const y = Math.round(rand(8, env.H - 8)); const d = isleDepth(wa, x, y); if (d < -4 && d > -17 && coins.every((c) => Math.hypot(c.x - x, c.y - y) > 9)) coins.push({ x, y, heap: Math.random() < 0.22, ph: rand(0, 7), at: rand(3, 9) }); }
      return { coins, layer: new Layer(120, 130), pal: armPal(SKIN.map(col), env.night ? ['#1c2a6a', '#1e7a94', '#2ec8b0', '#8af8d0', '#f0fff0'] : UNDER, col('#241830')), gold: env.night ? ['#141440', '#f8e0a0', '#c09a5c', '#74587a'] : ['#5a3020', '#fff0a0', '#fbd04e', '#d08a28'], foam: col('#e8fff8'), wet: col('#62ccbe'), duck: 0, near: 0, night: (c) => (env.night ? nightSprite(c, env.theme) : c) };
    },
    low(ctx, t, env, st) {
      if (t < 3) return; // (they come while the show covers the whole view)
      const v = env.view(); const b = env.buddy(); ctx.globalAlpha = env.fade;
      const [INK2, G1, G2, G3] = st.gold; const coin = (x, y) => { ctx.fillStyle = INK2; ctx.fillRect(x - 2, y - 1, 6, 3); ctx.fillRect(x - 1, y - 2, 4, 5); ctx.fillStyle = G2; ctx.fillRect(x - 1, y - 1, 4, 3); ctx.fillStyle = G1; ctx.fillRect(x - 1, y - 1, 2, 1); ctx.fillStyle = G3; ctx.fillRect(x + 1, y + 1, 2, 1); };
      for (const c of st.coins) {
        if (t < c.at || !inView(v, c.x, c.y, 8)) continue;
        if (c.heap) { coin(c.x - 4, c.y + 1); coin(c.x + 3, c.y + 2); coin(c.x, c.y - 1); } else coin(c.x, c.y);
        const g = (t * 0.45 + c.ph) % 5; if (g < 0.35) { const r = g < 0.1 || g > 0.25 ? 1 : 2; ctx.fillStyle = '#ffffff'; ctx.fillRect(c.x - r, c.y - 2, r * 2 + 1, 1); ctx.fillRect(c.x, c.y - 2 - r, 1, r * 2 + 1); }
      }
      if (inView(v, NEW_ANCHOR[0], NEW_ANCHOR[1], 40)) {
        const im = st.night(anchor({ size: 1, shine: true, tooth: true })); const x = Math.round(NEW_ANCHOR[0] - im.width / 2); const y = NEW_ANCHOR[1] - im.height + 5; ctx.drawImage(im, x, y);
        const g = (t % 3.2) / 0.5; if (g < 1) { const r = Math.round(Math.sin(g * Math.PI) * 5); const X = NEW_ANCHOR[0] - 1; const Y = y + 9; ctx.fillStyle = '#ffffff'; ctx.fillRect(X - r, Y, r * 2 + 1, 1); ctx.fillRect(X, Y - r, 1, r * 2 + 1); }
      }
      if (inView(v, WAVER[0], WAVER[1], 90)) {
        const close = Math.hypot(b.x - WAVER[0], b.y - WAVER[1]) < 130; st.near += ((close ? 1 : 0) - st.near) * 0.08; st.ph = (st.ph || 0) + (0.13 + st.near * 0.2);
        const q = (t % 17) / 17; const up = Math.min(ease((t - 4) / 1.2), q > 0.94 ? Math.abs(q - 0.97) / 0.03 : 1); const L = st.layer; const w = Math.sin(st.ph); const [X, Y] = WAVER;
        L.clear(); arm(L, curve({ x: 60, y: 118 + (1 - up) * 108, a: -1.6 + w * 0.12, len: 124, bend: 0.12 + w * 0.5, curl: 3.4 + Math.sin(st.ph - 0.8) * 1.3, sway: 0.2, ph: st.ph * 0.6 }), 10, 1.6, { pal: st.pal, side: 1 });
        for (let y = 112; y < 130; y += 1) L.px.fill(0, y * 120, (y + 1) * 120); // (the rest of it is under water)
        ctx.fillStyle = st.wet; for (const r of [0, 1]) { const k = (t * 0.5 + r / 2) % 1; ctx.globalAlpha = env.fade * (1 - k) * 0.8; for (let a = 0; a < 6.28; a += 0.09) ctx.fillRect(Math.round(X + Math.cos(a) * (12 + k * 20)), Math.round(Y + Math.sin(a) * (4 + k * 6)), 2, 1); }
        ctx.globalAlpha = env.fade; L.put(ctx, X - 60, Y - 112); ctx.fillStyle = st.foam; for (let i = -12; i <= 12; i += 1) { const y = Math.round(Y - 1 + Math.sqrt(1 - (i / 13) ** 2) * 3 + Math.sin(t * 4 + i) * 0.8); ctx.fillRect(X + i, y, 1, 1 + ((i + Math.floor(t * 5)) % 3 === 0)); }
      }
      ctx.globalAlpha = 1;
    },
  },
  // The red rock arch: the sunset stays as a warm dusk, coyotes sit on the rocks and answer each
  // other's howls across the map, and a tumbleweed rolls by now and then
  'bg-west': {
    tint: [80, 30, 70, 0.3],
    init(env) {
      const rocks = (env.L.props || []).filter((p) => (p.kind || p.type || p.name) === 'rock' && p.x > 20 && p.x < env.W - 20);
      const seats = rocks.length >= 4 ? rocks.map((p) => ({ x: p.x, y: p.y })) : [{ x: 270, y: 230 }, { x: 182, y: 470 }, { x: 268, y: 352 }, { x: 302, y: 689 }];
      const pick4 = seats.sort(() => Math.random() - 0.5).slice(0, 4);
      return { coyotes: pick4.map((s, i) => ({ x: s.x - 6, y: s.y - 16, flip: i % 2 === 1 })), howl: 0, weed: null, nextWeed: 12 };
    },
    high(ctx, t, env, st) {
      const on = env.fade * ease((t - 8) / 2);
      if (on <= 0.01) return;
      const v = env.view();
      // they howl in turn, one answering another every few seconds
      const turn = Math.floor(t / 2.5) % (st.coyotes.length + 2);
      st.coyotes.forEach((c, i) => {
        if (!inView(v, c.x, c.y, 20)) return;
        const howling = turn === i;
        critter(ctx, env, howling ? COYOTE_HOWL : COYOTE_SIT, c.x, c.y, COYOTE_PAL, c.flip, on);
        if (howling) {
          const k = (t % 2.5) / 2.5;
          ctx.fillStyle = `rgba(255, 246, 220, ${(on * (1 - k)).toFixed(3)})`;
          for (let n = 0; n < 3; n += 1) ctx.fillRect(Math.round(c.x + (c.flip ? -2 - n * 3 : 12 + n * 3)), Math.round(c.y - 2 - n * 2 - k * 6), 2, 1);
        }
      });
      // a tumbleweed
      if (!st.weed && t > st.nextWeed) st.weed = { x: -12, y: rand(v.top + 30, v.bottom - 20), s: rand(0.8, 1.3) };
      if (st.weed) {
        const w = st.weed;
        w.x += w.s;
        const hop = Math.abs(Math.sin(w.x / 9)) * 5;
        for (let a = 0; a < 40; a += 1) {
          const q = a * 2.39996 + w.x / 3; const r = 1 + (a % 6);
          ctx.globalAlpha = on;
          ctx.fillStyle = a % 3 ? weedCol(env, '#b08850') : weedCol(env, '#76543a');
          ctx.fillRect(Math.round(w.x + Math.cos(q) * r), Math.round(w.y - hop - 6 + Math.sin(q) * r * 0.9), 1, 1);
        }
        ctx.globalAlpha = 1;
        if (w.x > env.W + 12) { st.weed = null; st.nextWeed = t + rand(15, 30); }
      }
    },
  },
});

// ---------- on the village ----------

/**
 * Puts a map's lasting effect on the village's world. opts: { theme, W, H, L, lm, night, land
 * (the land's canvas), view: () => { top, bottom, left, right } in map px, buddy: () => { x, y },
 * since: ms since the show was tapped (0 = just now: things come out of the landmark; later
 * = already out, as after a redraw) }. Returns { stop(fadeMs) }, or null if the map has none.
 */
export function mountLinger(world, opts) {
  const def = LINGER[opts.theme];
  if (!def || world.querySelector('.v-linger')) return null;
  const { W, H } = opts;
  const mk = (cls, z) => {
    const c = document.createElement('canvas');
    c.className = `v-linger ${cls}`;
    c.width = W; c.height = H;
    c.setAttribute('aria-hidden', 'true');
    c.style.cssText = `position:absolute;left:0;top:0;width:${W}px;height:${H}px;pointer-events:none;image-rendering:pixelated;z-index:${z}`;
    return c;
  };
  const low = mk('low', 1);
  const high = def.high ? mk('high', 9400) : null;
  const land = world.querySelector('.village-land');
  // over the land and what is painted on it (the night's twinkles, December's lights), under all that stands
  const under = world.querySelector('.v-xmas') || world.querySelector('.v-fringe') || land;
  if (under) under.after(low); else world.prepend(low);
  if (high) world.append(high);
  const village = world.closest('.village');
  village?.classList.add('linger-on');
  const lctx = low.getContext('2d'); const hctx = high?.getContext('2d');
  const env = { W, H, L: opts.L, lm: opts.lm, night: opts.night, land, dayLand: opts.dayLand || land, blocks: opts.blocks || [], theme: opts.theme, view: opts.view, buddy: opts.buddy, fade: 1 };
  const st = def.init?.(env) || {};
  low.kq = { st, env }; // for tests and previews
  const reduce = Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  // a redraw (sync, a new chore) puts it back already out, not from the start
  const start = performance.now() - Math.max(0, opts.since || 0);
  let fadeIn = reduce || opts.since > 12000 ? 1 : 0;
  let fadeOut = null;
  const day = dateKey();
  let last = 0;
  const frame = (now) => {
    const t = (now - start) / 1000;
    fadeIn = Math.min(1, fadeIn + 1 / (FPS * 2.5));
    env.fade = fadeIn * (fadeOut ? clamp01(1 - (now - fadeOut.at) / fadeOut.ms) : 1);
    lctx.clearRect(0, 0, W, H);
    if (def.tint && !env.night) {
      const [r, g, b, a] = def.tint;
      lctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(a * env.fade * ease(t / 3)).toFixed(3)})`;
      const v = env.view();
      lctx.fillRect(Math.max(0, Math.floor(v.left) - 2), Math.max(0, Math.floor(v.top) - 2), Math.ceil(v.right - v.left) + 4, Math.ceil(v.bottom - v.top) + 4);
    }
    def.low?.(lctx, t, env, st);
    if (hctx) { hctx.clearRect(0, 0, W, H); def.high(hctx, t, env, st); }
  };
  const stopNow = () => { low.remove(); high?.remove(); village?.classList.remove('linger-on'); };
  const tick = (now) => {
    if (!low.isConnected) { high?.remove(); return; }
    if (fadeOut && now - fadeOut.at >= fadeOut.ms) { stopNow(); return; }
    if (!fadeOut && dateKey() !== day) fadeOut = { at: now, ms: 2500 }; // a new day: it fades away
    if (document.visibilityState !== 'hidden' && now - last >= 1000 / FPS - 2) { last = now; frame(now); }
    requestAnimationFrame(tick);
  };
  if (reduce) { frame(start + 20000); return { stop: stopNow }; }
  requestAnimationFrame(tick);
  return { stop: (ms = 0) => { if (!ms) stopNow(); else fadeOut = { at: performance.now(), ms }; } };
}
