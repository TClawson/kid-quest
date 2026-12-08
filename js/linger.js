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
import { LIGHTHOUSE, LAMP_AT } from './lighthouseart.js';
import { COYOTE_HOWL, COYOTE_PAL } from './mapshow.js';
import { whaleFrames } from './showart.js';
import { kingFrames } from './castlelife.js';

const FPS = 15;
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

/** A pixel picture (rows of letters, '.' is empty) in a palette, one map pixel each. */
function sprite(ctx, rows, x0, y0, pal, flip = false, a = 1, s = 1) {
  const x = Math.round(x0); const y = Math.round(y0);
  if (a < 1) ctx.globalAlpha = a;
  rows.forEach((r, yy) => {
    for (let i = 0; i < r.length; i += 1) {
      const c = pal[r[i]];
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(x + (flip ? r.length - 1 - i : i) * s, y + yy * s, s, s);
    }
  });
  if (a < 1) ctx.globalAlpha = 1;
}
/** A soft glow round a spot: three nested squares of light. */
function glow(ctx, x, y, rgb, a, r = 3) {
  for (const [k, al] of [[r, 0.12], [r * 0.6, 0.22], [r * 0.3, 0.4]]) {
    const s = Math.max(1, Math.round(k));
    ctx.fillStyle = `rgba(${rgb}, ${(al * a).toFixed(3)})`;
    ctx.fillRect(Math.round(x) - s, Math.round(y) - s, s * 2 + 1, s * 2 + 1);
  }
}
const inView = (v, x, y, m = 12) => x > v.left - m && x < v.right + m && y > v.top - m && y < v.bottom + m;

/** Spots of the map's land that pass test(r, g, b) (sampled every few pixels), for things to stand on. */
function landSpots(env, test, step = 6) {
  const { W, H, land } = env;
  let px = null;
  try { px = land?.getContext('2d').getImageData(0, 0, W, H).data; } catch { px = null; }
  const out = [];
  if (!px) return out;
  for (let y = 8; y < H - 8; y += step) for (let x = 8; x < W - 8; x += step) {
    const i = (y * W + x) * 4;
    if (test(px[i], px[i + 1], px[i + 2])) out.push({ x, y });
  }
  return out;
}
const pickOf = (list) => list[Math.floor(Math.random() * list.length)];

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

// the little pictures
const GHOST_CRAB = ['.e.e.', 'cCCCc', 'c.C.c'];
const BABY_OCTO = ['..PPP..', '.PPPPP.', '.KPPPK.', '.pPPPp.', 'P.P.P.P', '.P.P.P.'];
const BABY_OCTO_ARMS = ['.P.P.P.', 'P.P.P.P'];
const WORM_HEAD = ['..a.a..', '..a.a..', '.LLLLL.', 'LLELELL', 'LLLpLLL', '.LLLLL.'];
const EGG = ['.oo.', 'oyyo', 'oyyo', 'ooro', '.rr.'];
const CHICK = ['.oo.', 'oeoo', 'ooob', '.y..'];
const FROG = ['.e.e.', 'GGGGG', 'GgGgG', 'G...G'];
const STARFISH = ['.y.', 'yyy', '.y.'];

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
        glow(ctx, x + 5, y + 3, '150, 255, 210', on * 0.8, 8);
        const step = Math.floor(t * 6 + c.i) % 2;
        sprite(ctx, step ? GHOST_CRAB : [GHOST_CRAB[0], GHOST_CRAB[1], '.c.c.'], x, y, { e: '#ffffff', c: '#9ff5d6', C: '#c8fff0' }, false, on * 0.85, 2);
      }
      for (const w of st.wisps) {
        const a = w.a + t * w.sp;
        const x = st.cx + Math.cos(a) * w.r; const y = st.cy - w.h + Math.sin(a * 1.7) * 6;
        if (!inView(v, x, y)) continue;
        const flick = 0.75 + 0.25 * Math.sin(t * 7 + w.r);
        glow(ctx, x, y, '120, 255, 170', on * flick, 8);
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
      const PAL = [{ P: '#f783ac', W: '#ffffff' }, { P: '#b197fc', W: '#ffffff' }, { P: '#63e6be', W: '#ffffff' }];
      const GL = ['247, 131, 172', '177, 151, 252', '99, 230, 190'];
      for (const o of st.octos) {
        // hidden 2 s, peeks 2 s, up and waving 4 s, ducks 1 s, then off somewhere else
        let k = (t - o.at) % 9;
        if (t < o.at) continue;
        if (k < 0.05 && st.spots.length) Object.assign(o, pickOf(st.spots));
        if (k < 2 || !inView(v, o.x, o.y)) continue;
        k -= 2;
        const pal = { ...PAL[o.hue], K: '#2a1838', p: '#ffd0e4' };
        const rows = k < 2 ? BABY_OCTO.slice(0, 3) : k < 6 ? [...BABY_OCTO.slice(0, 4), Math.floor(t * 4) % 2 ? BABY_OCTO[4] : BABY_OCTO_ARMS[0], Math.floor(t * 4) % 2 ? BABY_OCTO[5] : BABY_OCTO_ARMS[1]] : BABY_OCTO.slice(0, 2);
        const blink = Math.floor(t * 3 + o.hue) % 9 === 0;
        const r2 = rows.map((r) => (blink ? r.replace(/K/g, 'P') : r));
        glow(ctx, o.x + 7, o.y + 6, GL[o.hue], on * 0.9, 10);
        sprite(ctx, r2, o.x, o.y + (6 - rows.length) * 2, pal, false, on, 2);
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
      const spots = landSpots(env, (r, g, b) => Math.abs(r - g) < 18 && b >= g - 4 && b - r < 60 && r + g + b > 330 && r + g + b < 620, 8);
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
      const hx = st.from.x + (st.to.x - st.from.x) * u + Math.sin(u * 9) * 6 * (1 - u) * u * 4;
      const hy = st.from.y + (st.to.y - st.from.y) * u + Math.cos(u * 7) * 4 * (1 - u) * u * 4;
      st.head = { x: hx, y: hy, up: k >= 7 };
      if (u < 1) {
        // the ridge of dust it pushes up, highest at its head
        for (let i = 0; i < 40; i += 1) {
          const w = Math.max(0, u - i * 0.012);
          const x = st.from.x + (st.to.x - st.from.x) * w + Math.sin(w * 9) * 6 * (1 - w) * w * 4;
          const y = st.from.y + (st.to.y - st.from.y) * w + Math.cos(w * 7) * 4 * (1 - w) * w * 4;
          const a = on * (1 - i / 40);
          const wd = i < 4 ? 7 : 5;
          ctx.fillStyle = `rgba(240, 238, 250, ${(0.85 * a).toFixed(3)})`;
          ctx.fillRect(Math.round(x) - (wd >> 1), Math.round(y) - 2, wd, 2);
          ctx.fillStyle = `rgba(60, 60, 92, ${(0.5 * a).toFixed(3)})`;
          ctx.fillRect(Math.round(x) - (wd >> 1), Math.round(y), wd, 2);
        }
        if (Math.random() < 0.5) st.dust.add({ x: hx + rand(-2, 2), y: hy - 1, vx: rand(-0.4, 0.4), vy: rand(-0.6, -0.2), g: 0.05, max: 10, c: '230, 228, 240' });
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
      const rows = WORM_HEAD.slice(0, Math.max(2, Math.round(WORM_HEAD.length * rise)));
      const look = Math.floor(k * 2) % 2;
      const pal = { a: '#f783ac', L: '#e5dbff', E: '#2a1838', p: '#f783ac' };
      sprite(ctx, look ? rows : rows.map((r) => r.replace('LELEL', 'ELELL')), h.x - 7, h.y - rows.length * 2, pal, false, env.fade, 2);
      ctx.fillStyle = `rgba(60, 60, 90, ${(0.5 * env.fade).toFixed(3)})`;
      ctx.fillRect(Math.round(h.x) - 9, Math.round(h.y), 18, 2);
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
        const y = v.top + 18 + Math.sin(k * Math.PI * 3) * 8;
        ctx.globalAlpha = on;
        ctx.drawImage(D.fly[Math.floor(t * 6) % 3], Math.round(x), Math.round(y));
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
      glow(ctx, x + 4, y + 5, '255, 160, 60', on * pulse, 10);
      sprite(ctx, EGG, x, y, { o: '#ff922b', y: '#ffe066', r: '#e03131' }, false, on, 2);
      // the chick: out for 5 s every so often, hopping about the egg
      if (t > st.next + 5) st.next = t + rand(18, 32);
      const k = t - st.next;
      if (k > 0 && k < 5) {
        const hop = Math.abs(Math.sin(k * 5)) * 3;
        const cx = x + 12 + Math.sin(k * 1.3) * 14;
        sprite(ctx, CHICK, cx, y + 2 - hop, { o: '#ff922b', e: '#2a1010', b: '#ffd43b', y: '#e8590c' }, Math.cos(k * 1.3) < 0, on, 2);
        if (Math.floor(k * 10) % 4 === 0) st.embers.add({ x: cx + 2, y: y + 1 - hop, vx: rand(-0.3, 0.3), vy: -0.5, max: 12, c: '255, 224, 102' });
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
      for (const s of steps) {
        const a = on * (1 - (t - s.t) / st.keep);
        if (a <= 0) continue;
        BOW.forEach((c, i) => { ctx.fillStyle = `rgba(${c}, ${(0.9 * a).toFixed(3)})`; ctx.fillRect(Math.round(s.x) - 3, Math.round(s.y) - 14 + i * 2, 6, 2); });
      }
    },
    high(ctx, t, env, st) {
      const on = env.fade * ease((t - 6) / 2);
      if (on <= 0.01) return;
      const v = env.view();
      if (Math.random() < 0.6) st.sparks.add({ x: rand(v.left, v.right), y: v.top + rand(0, (v.bottom - v.top) * 0.6), vy: rand(0.15, 0.4), vx: rand(-0.1, 0.1), max: Math.floor(rand(30, 60)), size: Math.random() < 0.25 ? 2 : 1, c: pickOf(['255, 255, 255', '255, 224, 102', '252, 194, 215', '178, 242, 187', '165, 216, 255']) });
      st.sparks.run(ctx, on);
    },
  },

  // The star whale: its portal ring glows, it swims a slow loop over the map now and then, and little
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
    low(ctx, t, env, st) {
      const on = env.fade * ease((t - 7) / 2);
      if (on <= 0.01) return;
      // the portal: a ring of light under the whale that slowly breathes
      const { lm } = st;
      const cx = lm.x + lm.w / 2; const cy = lm.y + lm.h * 0.9; const rx = lm.w * 0.55; const ry = 7;
      const p = 0.6 + 0.4 * Math.sin(t * 1.5);
      for (let i = 0; i < 90; i += 1) {
        const a = (i / 90) * Math.PI * 2 + t * 0.3;
        const tw = (Math.sin(a * 5 + t * 3) + 1) / 2;
        ctx.fillStyle = `rgba(${tw > 0.5 ? '200, 170, 255' : '120, 200, 255'}, ${(on * p * (0.35 + 0.5 * tw)).toFixed(3)})`;
        ctx.fillRect(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), 1, 1);
      }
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
          glow(ctx, x + 3, y + 3, '255, 224, 102', on * 0.6, 5);
          sprite(ctx, STARFISH, x, y, { y: tw ? '#ffffff' : '#ffe066' }, false, on, 2);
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
        ctx.globalAlpha = on * Math.min(1, k * 8, (1 - k) * 8);
        ctx.drawImage(sing ? N.sing : N.swim, Math.round(x + N.x0), Math.round(y + N.y0));
        ctx.globalAlpha = 1;
      }
    },
  },

  // The kapok: a light warm drizzle, a small rainbow over the tree, and frogs on the leaves that croak
  'bg-rainforest': {
    init(env) {
      const spots = landSpots(env, (r, g, b) => g > r + 25 && g > b + 15 && r + g + b < 520, 9);
      const lm = env.lm || { x: env.W / 2, y: env.H / 2, w: 40, h: 30 };
      return { lm, drops: [], frogs: Array.from({ length: 8 }, (_, i) => ({ ...(pickOf(spots) || { x: rand(10, env.W - 10), y: rand(10, env.H - 10) }), ph: rand(0, 6), i })), spots };
    },
    low(ctx, t, env, st) {
      const on = env.fade * ease((t - 7) / 2);
      if (on <= 0.01) return;
      const v = env.view();
      for (const f of st.frogs) {
        // now and then a frog hops to another leaf
        if (Math.floor((t + f.ph * 5) / 14) !== f.hopAt) { f.hopAt = Math.floor((t + f.ph * 5) / 14); if (st.spots.length && t > 10) Object.assign(f, pickOf(st.spots)); }
        if (!inView(v, f.x, f.y)) continue;
        const croak = Math.sin(t * 2 + f.ph * 3) > 0.9;
        sprite(ctx, FROG, f.x, f.y, { e: '#1a1a1a', G: '#37b24d', g: '#8ce99a' }, false, on, 2);
        if (croak) { ctx.fillStyle = `rgba(255, 240, 200, ${on.toFixed(3)})`; ctx.fillRect(Math.round(f.x) + 3, Math.round(f.y) + 8, 5, 3); }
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
      BOW.forEach((c, i) => {
        ctx.fillStyle = `rgba(${c}, ${(0.5 * on).toFixed(3)})`;
        for (let a = Math.PI * 1.08; a < Math.PI * 1.92; a += 0.015) ctx.fillRect(Math.round(cx + Math.cos(a) * (R - i * 2)), Math.round(cy + Math.sin(a) * (R - i * 2) * 0.7), 2, 2);
      });
      // the drizzle: a few short streaks in view
      while (st.drops.length < 45) st.drops.push({ x: rand(v.left, v.right + 30), y: rand(v.top - 40, v.bottom), s: rand(2.5, 3.5) });
      ctx.fillStyle = `rgba(190, 225, 255, ${(0.5 * on).toFixed(3)})`;
      for (const d of st.drops) {
        d.x -= d.s * 0.35; d.y += d.s;
        if (d.y > v.bottom || d.x < v.left - 4) { d.x = rand(v.left, v.right + 30); d.y = v.top - rand(0, 20); }
        ctx.fillRect(Math.round(d.x), Math.round(d.y), 1, 3);
      }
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
        sprite(ctx, howling ? COYOTE_HOWL : COYOTE_HOWL.map((r, j) => (j < 4 ? r.replace(/[NHCDO]/g, '.') : r)), c.x, c.y + (howling ? 0 : 2), COYOTE_PAL, c.flip, on);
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
          ctx.fillStyle = a % 3 ? `rgba(176, 136, 80, ${on.toFixed(3)})` : `rgba(118, 84, 58, ${on.toFixed(3)})`;
          ctx.fillRect(Math.round(w.x + Math.cos(q) * r), Math.round(w.y - hop - 6 + Math.sin(q) * r * 0.9), 1, 1);
        }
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
  const env = { W, H, L: opts.L, lm: opts.lm, night: opts.night, land, view: opts.view, buddy: opts.buddy, fade: 1 };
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
