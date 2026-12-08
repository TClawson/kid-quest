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
