// The secret shows: when a kid finishes a map's treasure map, a landmark appears on that map.
// Tapping it plays a big show of about 8 seconds across the part of the map the kid is
// looking at, with the kid's buddy joining in. Drawn on a canvas over the map at the map's
// pixel size, like the moving things in maplife.js. Music and sounds: SHOW_SONGS in songs.js
// and playShowAudio in music.js (the times in each show's sfx line up with what it draws).

import {
  draw,
  MONKEY_DANCE, NOTE, SLOTH_WAVE, CAPY_CALM,
} from './maplife.js';
import { kingFrames, dragonFrames, knightFrames } from './castlelife.js';
import { jaguarFrames, toucanFrames } from './jungleart.js';
import { unicornFrames, unicornGeo, MANES } from './rainbowlife.js';
import { upscale, thinOutline } from './upscale.js';
import { ORCA_LEAP, FJORD_PAL } from './fjordlife.js';
import { outlined, CHEST_CLOSED, CHEST_PALS } from './treasure-art.js';
import { owlFrames, parrotFrames, ghostShipPic, octoFrames, paintArms, paintWorm, phoenixFrames, showTikis, whaleFrames } from './showart.js';

import * as BONES from './zionbones.js';
import { nightColor, nightSprite } from './nightfx.js';
import { VILLAGE_MAPS } from './villagemaps.js';

import * as KEYS from './keyssprites.js';

const FPS = 20;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
/** 0 to 1 as t goes from a to b. */
const span = (t, a, b) => ease((t - a) / (b - a));

// ---------- sprites, drawn big ----------

const scaled = new Map();
/** A sprite drawn onto its own canvas at `scale` map pixels per art pixel (cached). */
function big(key, rows, pal, scale = 2, flip = false) {
  const k = `${key}|${scale}|${flip}`;
  if (scaled.has(k)) return scaled.get(k);
  const w = Math.max(...rows.map((r) => r.length));
  const c = document.createElement('canvas');
  c.width = w * scale;
  c.height = rows.length * scale;
  const x = c.getContext('2d');
  // the art is smoothed up (Scale2x / Scale3x) rather than blown up, so its pixels stay the
  // size of the land's pixels and its edges stay fine
  const padded = rows.map((r) => r.padEnd(w, '.'));
  let fine = padded; let n = scale;
  if (n === 4) { fine = upscale(upscale(padded, 2), 2); n = 1; } else if (n === 2 || n === 3) { fine = upscale(padded, n); n = 1; }
  if (fine !== padded) fine = thinOutline(fine, scale - 1);
  x.scale(n, n);
  draw(x, 0, 0, fine, pal, flip);
  if (fine !== padded) fineDetail(x, c.width, c.height);
  scaled.set(k, c);
  return c;
}
/** Lit top-left edges, shaded bottom-right edges and a little texture, one pixel at a time (like the village's drawings). */
function fineDetail(x, w, h) {
  const img = x.getImageData(0, 0, w, h);
  const d = img.data;
  const OUTLINE = [42, 24, 56];
  const filled = (px, py) => {
    if (px < 0 || py < 0 || px >= w || py >= h) return false;
    const i = (py * w + px) * 4;
    return d[i + 3] > 0 && !(d[i] === OUTLINE[0] && d[i + 1] === OUTLINE[1] && d[i + 2] === OUTLINE[2]);
  };
  const src = new Uint8ClampedArray(d);
  for (let py = 0; py < h; py += 1) {
    for (let px = 0; px < w; px += 1) {
      if (!filled(px, py)) continue;
      let k = 0;
      if (!filled(px, py - 1) || !filled(px - 1, py)) k = 0.22;
      else if (!filled(px, py + 1) || !filled(px + 1, py)) k = -0.18;
      else { const t = Math.sin(px * 127.1 + py * 311.7) * 43758.5453; const f = t - Math.floor(t); k = f < 0.12 ? -0.08 : f > 0.9 ? 0.07 : 0; }
      if (!k) continue;
      const i = (py * w + px) * 4;
      const to = k > 0 ? [255, 255, 255] : [27, 20, 48];
      for (let ch = 0; ch < 3; ch += 1) d[i + ch] = Math.round(src[i + ch] + (to[ch] - src[i + ch]) * Math.abs(k));
    }
  }
  x.putImageData(img, 0, 0);
}
const blit = (ctx, img, x, y) => ctx.drawImage(img, Math.round(x), Math.round(y));

const CHEST = outlined(CHEST_CLOSED);
const RAINBOW = ['#e03131', '#ff922b', '#ffd43b', '#51cf66', '#339af0', '#5c7cfa', '#cc5de8'];
const FIREWORK = [['#ff6b6b', '#ffe066'], ['#74c0fc', '#ffffff'], ['#b2f2bb', '#ffe066'], ['#f783ac', '#ffffff'], ['#ffd43b', '#ff922b'], ['#d0bfff', '#ffffff']];

// ---------- particles ----------

class Parts {
  constructor() { this.list = []; }
  add(p) { this.list.push({ vx: 0, vy: 0, g: 0, drag: 1, life: 0, max: 30, size: 1, ...p }); }
  step() {
    for (const p of this.list) {
      p.fx?.(p);
      p.vx *= p.drag;
      p.vy = p.vy * p.drag + p.g;
      p.x += p.vx;
      p.y += p.vy;
      p.life += 1;
    }
    this.list = this.list.filter((p) => p.life < p.max);
  }
  draw(ctx) {
    for (const p of this.list) {
      const c = typeof p.c === 'function' ? p.c(p) : p.c;
      const x = Math.round(p.x);
      const y = Math.round(p.y);
      if (p.glow) {
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = p.glow;
        ctx.fillRect(x - 1, y - 1, 3, 3);
        ctx.globalAlpha = 1;
      }
      if (p.ring) {
        ctx.fillStyle = c;
        const r = p.size;
        ctx.fillRect(x - r, y, 1, 1); ctx.fillRect(x + r, y, 1, 1); ctx.fillRect(x, y - r, 1, 1); ctx.fillRect(x, y + r, 1, 1);
        continue;
      }
      if (p.star) {
        ctx.fillStyle = c;
        ctx.fillRect(x - 1, y, 3, 1);
        ctx.fillRect(x, y - 1, 1, 3);
        continue;
      }
      ctx.fillStyle = c;
      ctx.fillRect(x, y, p.size, p.size);
    }
  }
}

/** A firework: a ring of sparks that fall and fade. */
function burst(S, x, y, n = 48, colors = pick(FIREWORK), speed = 2.6) {
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2 + rand(-0.1, 0.1);
    const v = speed * rand(0.6, 1.1);
    S.parts.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0.05, drag: 0.93, max: Math.floor(rand(22, 36)), size: i % 3 ? 1 : 2, c: (p) => (p.life % 4 < 2 ? colors[0] : colors[1]) });
  }
  for (let i = 0; i < 6; i += 1) {
    S.parts.add({ x, y, vx: rand(-0.6, 0.6), vy: rand(-0.6, 0.6), max: 14, star: true, c: '#ffffff' });
  }
}

/** Something that flies from a to b in `dur` seconds along an arc, and bursts at the end. */
function shell(S, t0, from, to, dur = 0.7, then = burst) {
  S.shells.push({ t0, from, to, dur, then, done: false });
}
function stepShells(ctx, t, S, color = '#ffe066') {
  for (const sh of S.shells) {
    if (sh.done || t < sh.t0) continue;
    const u = (t - sh.t0) / sh.dur;
    if (u >= 1) { sh.done = true; sh.then(S, sh.to.x, sh.to.y); continue; }
    const x = sh.from.x + (sh.to.x - sh.from.x) * u;
    const y = sh.from.y + (sh.to.y - sh.from.y) * u - Math.sin(u * Math.PI) * 18;
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
    S.parts.add({ x, y, max: 6, c: '#ffffff' });
  }
}

/** The kid's buddy, drawn from its picture (S.buddy is an Image, or null). */
function buddyAt(ctx, S, x, y, size = 20) {
  if (S.buddy?.complete && S.buddy.naturalWidth) ctx.drawImage(S.buddy, Math.round(x), Math.round(y), size, size);
}

/**
 * Where on the galloping unicorn's picture (facing right) its tail ends, for the trail of stars,
 * and the top of its back over the middle of the horse, for the buddy's ride. lift: how far over
 * its back the buddy was carried on the old letter unicorn (its back 13 down, the buddy's
 * spot 2 down).
 */
function unicornSpots() {
  const G = unicornGeo(); const b = G.made.gallop[0][0]; const { box } = G;
  let tail = null;
  b.each((x, y) => { if (b.get(x, y) && (!tail || x < tail.x)) tail = { x, y }; });
  const mid = Math.floor(G.foot[1].x + box.x0);
  let top = -20;
  while (top < 40 && b.tag(mid, top) !== 'coat') top += 1;
  return { tail: { x: tail.x - box.x0 + 1, y: tail.y - box.y0 }, back: { x: mid - box.x0, y: top - box.y0 }, lift: 11 };
}

// ---------- the shows, one per map ----------
// Each: dur (seconds), quake: [[from, to]] seconds the map shakes, sfx: [[seconds, kind]],
// init(S, V), step(ctx, t, V, S, frame). V is what the kid can see, in map pixels:
// { aw, top, bottom, h, mid, cx, spot: the landmark's center (or the bottom of the view) }.

export const SHOWS = {
  'bg-meadow': {
    dur: 8,
    quake: [[0, 0.8]],
    sfx: [[0, 'rumble'], [0.3, 'hoot'], [1, 'sparkle'], [2, 'whoosh'], [3, 'sparkle'], [4.5, 'hoot'], [6, 'sparkle']],
    init(S, V) { owlFrames(V.big / 3); }, // painted now, not as she swoops in
    step(ctx, t, V, S, frame) {
      // fireflies pour out of the oak and swirl up the map
      if (t > 0.8 && t < 5.5) {
        for (let i = 0; i < 6; i += 1) {
          S.parts.add({
            x: V.spot.x + rand(-6, 6), y: V.spot.y + rand(-4, 4), vx: rand(-1, 1), vy: rand(-2.6, -0.8), max: Math.floor(rand(50, 90)),
            ph: rand(0, 6), fx: (p) => { p.vx = Math.sin(p.life * 0.15 + p.ph) * 1.3; }, glow: '#d8f5a2',
            c: (p) => ((p.life + Math.floor(p.ph * 3)) % 10 < 7 ? '#ffe066' : '#d8f5a2'),
          });
        }
      }
      // the owl swoops across with the buddy hanging on
      if (t > 2 && t < 7.5) {
        const u = (t - 2) / 5.5;
        const x = -20 + u * (V.aw + 40);
        const y = V.top + V.h * 0.3 + Math.sin(u * Math.PI * 3) * V.h * 0.12;
        // (the Forest Village's owl, showart.js: the buddy hangs from her talons, which close over it)
        const O = owlFrames(V.big / 3);
        blit(ctx, frame % 4 < 2 ? O.up : O.down, x - O.mid, y + O.top);
        buddyAt(ctx, S, x - 10, y + O.hang);
        blit(ctx, O.feet, x - O.mid, y + O.top);
      }
    },
  },

  'bg-sunset': {
    dur: 8,
    sfx: [[0, 'splash'], [0.6, 'rumble'], [2, 'cannon'], [2.7, 'boom'], [2.8, 'cannon'], [3.5, 'boom'], [3.6, 'squawk'], [3.6, 'cannon'], [4.3, 'boom'], [4.4, 'cannon'], [5.1, 'boom'], [5.2, 'cannon'], [5.4, 'squawk'], [5.9, 'boom'], [6.6, 'splash']],
    init(S, V) {
      // the ghost ship (showart.js) stands where the old letter ship stood, and its size (78 x 42 at
      // three map pixels to an art pixel) still places the buddy, the cannons and the wisps
      S.ship = { width: 26 * V.big, height: 14 * V.big };
      S.sx = V.cx - S.ship.width / 2;
      ghostShipPic(V.big / 3); parrotFrames(V.big / 3); // painted now, not mid-show
      [2, 2.8, 3.6, 4.4, 5.2].forEach((t0, i) => {
        shell(S, t0, { x: S.sx + 12 + i * 8, y: V.bottom - 30 }, { x: rand(12, V.aw - 12), y: V.top + rand(10, V.h * 0.45) });
      });
    },
    step(ctx, t, V, S, frame) {
      const rise = span(t, 0, 1.5) - span(t, 6.5, 8);
      const y = V.bottom + 4 - rise * (S.ship.height + 6) + Math.sin(t * 3) * 1.5;
      // waves the ship rises out of
      const G = ghostShipPic(V.big / 3);
      ctx.globalAlpha = 0.8;
      blit(ctx, G.pic, S.sx + G.x0, y + G.y0);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#4dabf7';
      for (let x = 0; x < V.aw; x += 4) ctx.fillRect(x, Math.round(V.bottom - 3 + Math.sin(x / 6 + t * 4) * 1.5), 3, 4);
      if (rise > 0.2 && frame % 3 === 0) S.parts.add({ x: rand(S.sx, S.sx + S.ship.width), y: y + rand(0, 20), vy: -0.4, max: 18, c: '#c3fae8' });
      // the buddy stands on deck and jumps each time a cannon fires
      if (rise > 0.5) {
        const jump = [2, 2.8, 3.6, 4.4, 5.2].some((c) => t > c && t < c + 0.35) ? 5 : 0;
        buddyAt(ctx, S, S.sx + S.ship.width * 0.18, y + 8 * V.big - 19 - jump);
      }
      stepShells(ctx, t, S, '#212529');
      // the parrot
      if (t > 3.2 && t < 7.6) {
        const u = (t - 3.2) / 4.4;
        const P = parrotFrames(V.big / 3);
        blit(ctx, frame % 4 < 2 ? P.up : P.down, V.aw + 10 - u * (V.aw + 40), V.top + 12 + Math.sin(u * 12) * 4);
      }
    },
  },

  'bg-ocean': {
    dur: 8,
    quake: [[0, 1]],
    sfx: [[0, 'rumble'], [0.8, 'splash'], [1.6, 'splash'], [3.4, 'whoosh'], [4.5, 'pop'], [4.55, 'coins'], [4.7, 'pop'], [5, 'pop'], [6.6, 'splash']],
    init(S, V) {
      S.arms = [0.06, 0.2, 0.8, 0.94].map((f, i) => ({ x: f * V.aw, ph: i * 1.7, lean: f < 0.5 ? 1 : -1 }));
      octoFrames(V.big / 3); // painted now, not mid-show
    },
    step(ctx, t, V, S) {
      const up = span(t, 0, 1.6) - span(t, 6.4, 8);
      const tips = [];
      const arms = [];
      for (const a of S.arms) {
        const n = Math.floor(up * Math.min(38, V.h * 0.17));
        let tip = { x: a.x, y: V.bottom };
        const pts = [];
        const r = [];
        for (let i = 0; i < n; i += 1) {
          const x = a.x + Math.sin(t * 2.5 + i * 0.22 + a.ph) * i * 0.35 + a.lean * i * 0.4;
          const y = V.bottom + 4 - i * 3;
          pts.push({ x, y });
          r.push(Math.max(1.5, 5 - i * 0.11));
          tip = { x, y };
        }
        arms.push({ pts, r, lean: a.lean });
        tips.push(tip);
      }
      // (the galleon's octopus's arms, showart.js: shaded tubes with suckers along them)
      paintArms(ctx, arms);
      // the buddy jumps from tentacle to tentacle
      if (t > 1.6 && t < 6.6) {
        const order = [1, 0, 1, 2, 3, 2, 1, 2];
        const u = (t - 1.6) / 0.625;
        const k = Math.min(order.length - 2, Math.floor(u));
        const f = u - k;
        const a = tips[order[k]];
        const b = tips[order[k + 1]];
        const air = f > 0.35;
        const g = air ? (f - 0.35) / 0.65 : 0;
        const x = air ? a.x + (b.x - a.x) * g : a.x;
        const y = air ? a.y + (b.y - a.y) * g - Math.sin(g * Math.PI) * Math.max(14, Math.abs(b.x - a.x) * 0.35) : a.y;
        buddyAt(ctx, S, x - 10, y - 22);
        if (air && f < 0.45) S.parts.add({ x: a.x, y: a.y - 2, vx: rand(-0.6, 0.6), vy: -0.6, max: 20, ring: true, size: 1, c: '#d0ebff' });
      }
      // the octopus pops up and throws a treasure chest, which bursts into bubbles and coins
      const oy = V.bottom - span(t, 1, 2) * 20 + span(t, 6.5, 7.5) * 24;
      // the galleon's octopus (showart.js), where the old letter one was (10 art pixels wide); it
      // looks up at the chest as it throws it, and laughs when it bursts
      const O = octoFrames(V.big / 3);
      const ox = V.cx - 5 * V.big;
      if (t > 3.4 && t < 4.5) {
        const u = (t - 3.4) / 1.1;
        const chest = big('chest', CHEST, CHEST_PALS.gold, V.big - 1);
        blit(ctx, chest, V.cx - 10, oy - u * (oy - V.top - V.h * 0.25) - Math.sin(u * Math.PI) * 10);
      }
      if (t >= 4.5 && !S.popped) {
        S.popped = true;
        const y = V.top + V.h * 0.25;
        for (let i = 0; i < 30; i += 1) S.parts.add({ x: V.cx, y, vx: rand(-2, 2), vy: rand(-2.5, 0.5), g: 0.12, max: 50, size: 2, c: (p) => (p.life % 6 < 3 ? '#fcc419' : '#ffe066') });
        for (let i = 0; i < 24; i += 1) S.parts.add({ x: V.cx + rand(-10, 10), y: y + rand(-6, 6), vx: rand(-0.6, 0.6), vy: rand(-1.6, -0.5), max: 50, ring: true, size: Math.floor(rand(1, 4)), c: '#d0ebff' });
      }
      blit(ctx, t >= 4.5 ? O.happy : t >= 3.2 ? O.up : O.calm, ox + O.x0, oy + O.y0);
      if (t > 1 && t < 7 && Math.random() < 0.4) S.parts.add({ x: rand(0, V.aw), y: V.bottom, vy: -rand(0.5, 1.2), max: 60, ring: true, size: 1, c: '#d0ebff' });
    },
  },

  'bg-space': {
    dur: 8.5,
    quake: [[0, 1.4], [7.4, 8]],
    sfx: [[0, 'rumble'], [1, 'boing'], [1.4, 'whoosh'], [2.8, 'whoosh'], [4.2, 'whoosh'], [5.6, 'whoosh'], [7.2, 'boing'], [7.4, 'rumble']],
    init(S) { S.trail = []; },
    step(ctx, t, V, S) {
      // a figure of eight over the map, coming up out of the ground and going back down
      const start = { x: V.spot.x, y: V.bottom + 12 };
      let hx;
      let hy;
      const loop = (u) => ({ x: V.cx + Math.sin(u) * V.aw * 0.32, y: V.mid + Math.sin(2 * u) * V.h * 0.2 });
      if (t < 1.2) {
        const p = loop(0);
        const u = span(t, 0.4, 1.2);
        hx = start.x + (p.x - start.x) * u;
        hy = start.y + (p.y - start.y) * u;
      } else if (t < 7.2) {
        const p = loop(((t - 1.2) / 6) * Math.PI * 4);
        hx = p.x; hy = p.y;
      } else {
        const p = loop(Math.PI * 4);
        const u = span(t, 7.2, 8);
        hx = p.x + (start.x - p.x) * u;
        hy = p.y + (start.y + 20 - p.y) * u;
      }
      S.trail.push({ x: hx, y: hy });
      if (t > 0.4 && t < 1.4) for (let i = 0; i < 3; i += 1) S.parts.add({ x: start.x + rand(-10, 10), y: V.bottom - 4, vx: rand(-1, 1), vy: rand(-1.5, -0.3), max: 20, size: 2, c: '#adb5bd' });
      // body segments every 4 pixels back along the path the head took
      const segs = [];
      let acc = 0;
      for (let i = S.trail.length - 1; i > 0 && segs.length < 22; i -= 1) {
        const a = S.trail[i];
        const b = S.trail[i - 1];
        const L = Math.hypot(a.x - b.x, a.y - b.y);
        let pos = 4 - acc;
        while (pos <= L && segs.length < 22) {
          segs.push({ x: a.x + ((b.x - a.x) * pos) / L, y: a.y + ((b.y - a.y) * pos) / L });
          pos += 4;
        }
        acc = L - (pos - 4);
      }
      // (the moon worm of the Moon Base's cave, showart.js: shaded puffs, its face, antennae and tuft)
      paintWorm(ctx, segs, hx, hy, t);
      // the buddy rides on its head
      if (t > 1 && t < 7.4) buddyAt(ctx, S, hx - 10, hy - 25);
    },
  },

  'bg-castle': {
    dur: 8,
    sfx: [[0, 'whoosh'], [1.5, 'roar'], [2.1, 'boom'], [2.7, 'boom'], [3.3, 'boom'], [3.9, 'boom'], [4.5, 'boom'], [5.1, 'boom'], [5.7, 'boom'], [6.6, 'whoosh']],
    init(S, V) {
      // the Dragon King: the castle's dragon in gold, twice its size (castlelife.js kingFrames)
      S.king = kingFrames(V.big > 2 ? 2 : 1);
      [1.6, 2.2, 2.8, 3.4, 4, 4.6, 5.2].forEach((t0) => shell(S, t0, { x: 0, y: 0 }, { x: rand(10, V.aw - 10), y: V.top + rand(8, V.h * 0.35) }, 0.5));
    },
    step(ctx, t, V, S, frame) {
      const K = S.king;
      const hx = V.cx - K.w / 2 + 6;
      const hy = V.mid - K.h / 2;
      const inn = span(t, 0, 1.4);
      const out = span(t, 6.4, 8);
      const x = hx + (1 - inn) * (V.aw * 0.8) - out * (V.aw * 0.9);
      const y = hy - (1 - inn) * V.h * 0.4 - out * V.h * 0.5 + Math.sin(t * 4) * 3;
      // its wings beat up, across and down and back, once every six frames
      const flap = frame % 6 < 3;
      const wings = [0, 0, 1, 2, 2, 1][frame % 6];
      const roaring = t > 1.5 && t < 5.6 && frame % 12 < 9;
      blit(ctx, (roaring ? K.roar : K.fly)[wings], x, y);
      // the buddy rides on the Dragon King's back
      buddyAt(ctx, S, x + K.seat.x - 10, y + K.seat.y - 19 + (flap ? -1 : 1));
      // fireworks out of its mouth
      for (const sh of S.shells) if (!sh.started) { sh.from = { x: x + K.mouth.x, y: y + K.mouth.y }; if (t >= sh.t0) sh.started = true; }
      stepShells(ctx, t, S, '#ff922b');
      if (roaring) for (let i = 0; i < 2; i += 1) S.parts.add({ x: x + K.mouth.x - K.scale, y: y + K.mouth.y + K.scale, vx: rand(-2.5, -1), vy: rand(-1.5, 0.5), max: 12, size: 2, c: (p) => (p.life < 5 ? '#ffe066' : '#ff922b') });
      // the knight and the little dragon dance: the knight's horse where the old letter knight's
      // stood (13.5 in, its hooves 22 down), the dragon's tail and feet where the old one's were
      if (t > 1.6 && t < 7.4) {
        const hop = (k) => (Math.floor(t * 4) + k) % 2 ? 3 : 0;
        const N = knightFrames();
        blit(ctx, N.looks.stand[1][0], V.aw * 0.25 - 12 + 13.5 - N.foot[1].x, V.bottom - 26 + 22 - hop(0) - N.foot[1].y);
        const D = dragonFrames();
        blit(ctx, D.fly[0][hop(1) ? 0 : 2], V.aw * 0.75 + 25 - D.w, V.bottom - 24 + 18 - hop(1) - D.feet);
      }
    },
  },

  'bg-volcano': {
    dur: 8,
    quake: [[0, 1.6]],
    sfx: [[0, 'rumble'], [0.9, 'boom'], [1.5, 'boom'], [2.2, 'whoosh'], [2.6, 'screech'], [4.4, 'whoosh'], [5, 'screech'], [6.5, 'sparkle']],
    init(S, V) { phoenixFrames(V.big / 3); showTikis(); }, // painted now, not mid-show
    step(ctx, t, V, S, frame) {
      if (t > 0.8 && t < 3) {
        for (let i = 0; i < 6; i += 1) S.parts.add({ x: V.spot.x + rand(-4, 4), y: V.spot.y, vx: rand(-1.6, 1.6), vy: rand(-5, -2.5), g: 0.14, max: 40, size: 2, c: pick(['#e03131', '#ff922b', '#ffd43b']) });
      }
      // the phoenix zigzags up the map leaving fire behind
      if (t > 2 && t < 7.2) {
        const u = (t - 2) / 5.2;
        const x = V.cx + Math.sin(u * Math.PI * 3) * V.aw * 0.32;
        const y = V.bottom - u * (V.h + 40);
        // (a phoenix of the volcano's fire, showart.js, where the old letter one flew: 13 art pixels
        // across, 12 down with its wings up and 11 with them down)
        const P = phoenixFrames(V.big / 3);
        blit(ctx, frame % 4 < 2 ? P.up : P.down, x - P.mid + P.x0, y + P.y0);
        buddyAt(ctx, S, x - 10, y - 14 + (frame % 4 < 2 ? 0 : 2));
        const tail = y + (frame % 4 < 2 ? 12 : 11) * V.big;
        for (let i = 0; i < 3; i += 1) S.parts.add({ x: x + rand(-6, 6), y: tail - 2, vx: rand(-0.4, 0.4), vy: rand(0.2, 1), max: 22, size: 2, c: (p) => (p.life < 6 ? '#ffe066' : p.life < 14 ? '#ff922b' : '#e03131') });
      }
      // the tikis bow
      if (t > 2.5 && t < 7.6) {
        const bow = Math.floor(t * 2) % 2;
        // (the island's tiki folk as the village draws them, volcanolife.js, standing where the old
        // letter ones stood, 10 x 19; they bow their masks)
        const T = showTikis();
        [0.2, 0.5, 0.8].forEach((f, i) => blit(ctx, T.pics[i][bow], V.aw * f - T.mid - 0.5, V.bottom - 1 - T.h + (i === 1 ? -2 : 0)));
      }
    },
  },

  'bg-rainbow': {
    dur: 8,
    sfx: [[0.3, 'coins'], [0.6, 'sparkle'], [1.4, 'sparkle'], [2.2, 'whee'], [3, 'neigh'], [3.5, 'sparkle'], [4.6, 'neigh'], [5.2, 'sparkle'], [6.4, 'sparkle']],
    step(ctx, t, V, S, frame) {
      const R = Math.min(V.aw * 0.45, V.h * 0.7);
      const cx = V.cx;
      const cy = V.bottom - 6;
      const grow = span(t, 0.5, 2);
      const fade = 1 - span(t, 7, 8);
      ctx.globalAlpha = fade;
      for (let k = 0; k < RAINBOW.length; k += 1) {
        const r = R - k * 3;
        ctx.fillStyle = RAINBOW[k];
        for (let a = 0; a <= Math.PI * grow; a += 1.5 / r) ctx.fillRect(Math.round(cx - Math.cos(a) * r), Math.round(cy - Math.sin(a) * r), 3, 3);
      }
      ctx.globalAlpha = 1;
      if (t > 0.3 && t < 2.6 && frame % 2 === 0) S.parts.add({ x: V.spot.x, y: V.spot.y, vx: rand(-1.5, 1.5), vy: rand(-3.5, -2), g: 0.15, max: 30, size: 2, c: '#fcc419' });
      // the buddy slides down the rainbow
      if (t > 2.2 && t < 5.2) {
        const a = Math.PI * (1 - span(t, 2.2, 5.2));
        const x = cx - Math.cos(a) * (R + 2);
        const y = cy - Math.sin(a) * (R + 2);
        buddyAt(ctx, S, x - 10, y - 20);
        S.parts.add({ x: x + rand(-3, 3), y: y - 2, max: 16, star: true, c: pick(RAINBOW) });
      }
      // flying unicorns; the buddy jumps off the end of the rainbow onto the last one
      const U = unicornFrames(); const at = S.uni || (S.uni = unicornSpots());
      const ride = {};
      [0, 1, 2].forEach((i) => {
        const t0 = 2.6 + i * 0.6;
        if (t < t0 || t > t0 + 4.2) return;
        const u = (t - t0) / 4.2;
        const x = -U.w - 6 + u * (V.aw + U.w + 36);
        const y = V.top + V.h * (0.12 + i * 0.13) + Math.sin(u * 10 + i) * 3;
        const c = Math.floor(frame / 3);
        // the map's gallop (12.5 pictures a second), the rainbow running down its hair
        blit(ctx, U.looks.gallop[1][Math.floor((frame * 5) / 8) % 4][(5 - ((c + i) % 5)) % 5], x, y);
        if (frame % 2 === 0) S.parts.add({ x: x + at.tail.x, y: y + at.tail.y, max: 14, star: true, c: MANES[(c + i) % 5] });
        if (i === 2) { ride.x = x + at.back.x; ride.y = y + at.back.y - at.lift; }
      });
      if (t >= 5.2 && ride.x !== undefined) {
        const from = { x: cx + R + 2, y: cy };
        const g = span(t, 5.2, 5.8);
        const x = from.x + (ride.x - from.x) * g;
        const y = from.y + (ride.y - from.y) * g - Math.sin(g * Math.PI) * 20;
        buddyAt(ctx, S, x - 10, y - 18);
      }
    },
  },

  'bg-galaxy': {
    dur: 8.5,
    sfx: [[0, 'warp'], [1.6, 'whale'], [3, 'sparkle'], [4.2, 'whale'], [5, 'sparkle'], [7, 'warp']],
    // the star whale (showart.js) swims where the old letter whale swam, and that one's size (32 x 12
    // art pixels) still places the buddy on its back and its spout
    init(S, V) { S.whale = { width: 32 * V.big, height: 12 * V.big }; whaleFrames(V.big / 3); },
    step(ctx, t, V, S, frame) {
      const px = V.aw * 0.14;
      const py = V.mid;
      const open = span(t, 0, 1.2) - span(t, 7, 8);
      // the portal: three rings of turning dots
      [['#cc5de8', 1], ['#5c7cfa', -1.4], ['#f783ac', 1.8]].forEach(([c, spin], k) => {
        const r = open * (16 - k * 4);
        ctx.fillStyle = c;
        for (let i = 0; i < 18; i += 1) {
          const a = (i / 18) * Math.PI * 2 + t * spin;
          ctx.fillRect(Math.round(px + Math.cos(a) * r * 0.6), Math.round(py + Math.sin(a) * r), 2, 2);
        }
      });
      // meteors
      if (t > 0.8 && t < 7.5 && frame % 5 === 0) {
        const x = rand(V.aw * 0.3, V.aw + 20);
        S.parts.add({ x, y: V.top - 4, vx: -2.2, vy: 2.2, max: 30, size: 2, c: '#ffffff', fx: (p) => S.parts.list.length < 400 && S.parts.add({ x: p.x, y: p.y, max: 8, c: '#ffe066' }) });
      }
      // the whale swims out of the portal and across the map
      if (t > 1.2 && t < 8) {
        const w = S.whale;
        const u = (t - 1.2) / 6.6;
        const x = px - w.width + u * (V.aw + w.width * 1.3);
        const y = py - w.height / 2 + Math.sin(t * 2) * 4;
        // it sings (its mouth open) through the first long note of each of its songs
        const N = whaleFrames(V.big / 3);
        const sing = (t > 1.6 && t < 3.2) || (t > 4.2 && t < 5.8);
        blit(ctx, sing ? N.sing : N.swim, x + N.x0, y + N.y0);
        buddyAt(ctx, S, x + w.width * 0.42 - 10, y - 15);
        if ((t > 3 && t < 3.8) || (t > 5 && t < 5.8)) {
          for (let i = 0; i < 3; i += 1) S.parts.add({ x: x + w.width - 7 * V.big, y: y + V.big, vx: rand(-1.2, 1.2), vy: rand(-3, -1.5), g: 0.08, max: 30, star: true, c: pick(['#ffe066', '#ffffff', '#fff3bf']) });
        }
      }
    },
  },

  'bg-rainforest': {
    dur: 8.5,
    sfx: [[0, 'rumble'], [0.5, 'boom'], [1.1, 'splash'], [2.4, 'squawk'], [3.4, 'boom'], [4.6, 'roar'], [5.1, 'whoosh'], [6.3, 'splash'], [7.2, 'sparkle']],
    init(S) { S.notes = []; },
    step(ctx, t, V, S, frame) {
      const rain = span(t, 0.4, 1.4) - span(t, 6.6, 7.6);
      // dark clouds, then rain
      ctx.fillStyle = `rgba(20, 30, 60, ${0.3 * rain})`;
      ctx.fillRect(0, V.top, V.aw, V.h);
      if (t > 0.5 && t < 0.62) { ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(0, V.top, V.aw, V.h); }
      for (let i = 0; i < Math.round(rain * 9); i += 1) S.parts.add({ x: rand(0, V.aw + 20), y: V.top - 4 + rand(0, 10), vx: -0.8, vy: 4.5, max: Math.ceil(V.h / 4.5) + 2, c: '#a5d8ff' });
      // the rain fills a pool at the bottom, and the capybara floats in on its swim ring
      const pool = span(t, 1, 4);
      ctx.fillStyle = '#1c9c8c';
      ctx.fillRect(0, Math.round(V.bottom - 1 - pool * 7 + Math.sin(t * 3)), V.aw, 10);
      if (pool > 0.5) draw(ctx, -20 + span(t, 3, 7.5) * (V.aw + 30), V.bottom - 12 - pool * 4 + Math.sin(t * 4) * 1.5, CAPY_CALM, { c: '#b07443', C: '#8b5a2b', n: '#5c3a1e', e: '#ffffff', r: '#ff6b6b', w: '#ffffff' });
      // the monkey troupe drops in and does the rain dance
      const mx = [0.14, 0.3, 0.7, 0.86];
      const drop = span(t, 1, 1.6);
      const my = V.bottom - 40;
      mx.forEach((f, i) => {
        if (t < 1 || t > 7.6) return;
        const y = V.top + (my - V.top) * drop;
        const k = (Math.floor(t * 5) + i) % 3;
        const mk = big(`monkey${k}`, MONKEY_DANCE[k], { f: '#8b5a2b', F: '#e8590c', t: '#f1c27d', b: '#d9a066' }, V.big - 1);
        blit(ctx, mk, f * V.aw - mk.width / 2, y - mk.height + 14 - ((Math.floor(t * 6) + i) % 2 ? 2 : 0));
        if (frame % 9 === i * 2) S.notes.push({ x: f * V.aw, y: y - 4, life: 0 });
      });
      for (const n of S.notes) { n.life += 1; n.y -= 0.8; n.x += Math.sin(n.life / 3) * 0.6; }
      S.notes = S.notes.filter((n) => n.life < 30);
      for (const n of S.notes) draw(ctx, n.x, n.y, NOTE, { s: n.life % 8 < 4 ? '#ffe066' : '#ffffff' });
      // the sloth hangs from a vine and waves, very slowly
      ctx.fillStyle = '#2f9e44';
      ctx.fillRect(0, Math.round(V.top + 6), V.aw, 2);
      if (t > 0.8) draw(ctx, V.aw * 0.62, V.top + 7, SLOTH_WAVE[Math.floor(t * 1.2) % 2], { a: '#a68a64', A: '#7f6545', m: '#d8bf94', e: '#4a3220', n: '#3b2a1a', c: '#3b2a1a' });
      // toucans fly across (jungleart.js: facing left, wings up, folded, down, folded; as wide as
      // the old ones were in the middle, 3 px in from each end)
      const T = toucanFrames();
      [0, 1, 2].forEach((i) => {
        const t0 = 2.2 + i * 0.5;
        if (t < t0 || t > t0 + 3.4) return;
        const x = V.aw + 10 - ((t - t0) / 3.4) * (V.aw + 40);
        const y = V.top + 18 + i * 9 + Math.sin(t * 6 + i) * 2;
        blit(ctx, T.look.calm[[0, 1, 2, 1][(frame + i) % 4]][0], x + 3 - T.body.x, y - T.body.y);
      });
      // the jaguar bounds across, and the buddy jumps on its back for a ride: stretched out in the
      // air, gathered on its feet where it touches down (jungleart.js, twice the map's size where
      // the old one was), the two pictures lined up at the seat on its back
      const J = jaguarFrames(V.big - 1);
      const JW = J.leap.w;
      const ju = span(t, 4.6, 7.4);
      const jx = -JW - 4 + ju * (V.aw + JW + 30);
      const air = Math.sin(Math.min(1, Math.max(0, (t - 4.6) / 2.8)) * Math.PI * 3) ** 2;
      const pose = air > 0.2 ? J.leap : J.stand;
      const jy = my + 14 - pose.h - air * 14;
      if (t > 4.6 && t < 7.6) blit(ctx, pose.pic, jx + J.leap.seat.x - pose.seat.x, jy);
      const onBack = t > 4.6 && jx + J.leap.seat.x >= V.cx;
      if (onBack) buddyAt(ctx, S, jx + J.leap.seat.x - 10, jy + pose.seat.y - 19);
      else if (t > 1.6) buddyAt(ctx, S, V.cx - 10, my - 8 - ((Math.floor(t * 6)) % 2 ? 4 : 0));
      if (t > 6.8 && t < 7.6 && frame % 2 === 0) S.parts.add({ x: rand(0, V.aw), y: V.top + rand(0, V.h * 0.5), max: 16, star: true, c: pick(RAINBOW) });
    },
  },
};

// The Alaskan Fjord: night falls, the lighthouse's beam sweeps round, the northern lights
// ripple across the sky in three curtains, and the orcas leap out of the bay one after another.
// The last one, the big bull, jumps right across with the buddy on its back.
// Each curtain of light: how far down the view its foot hangs, how tall its rays stand, and its
// colours from the foot up (green at the bottom, as the real ones are, through to violet and rose).
const AURORA = [
  [0.04, 50, [[110, 255, 140], [60, 235, 255], [150, 120, 255], [255, 90, 220]]],
  [0.15, 60, [[255, 110, 210], [205, 110, 255], [110, 150, 255], [80, 240, 255]]],
  [0.27, 54, [[150, 255, 110], [255, 240, 120], [255, 150, 110], [255, 90, 170]]],
  [0.39, 44, [[80, 255, 220], [110, 170, 255], [190, 110, 255], [255, 110, 200]]],
];
/** The shape of a picture in one pale colour: drawn a pixel out from it, it is an edge of light. */
function lit(img, key, scale) {
  const k = `${key}|${scale}|lit`;
  if (scaled.has(k)) return scaled.get(k);
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = '#a8ecf0';
  x.fillRect(0, 0, c.width, c.height);
  scaled.set(k, c);
  return c;
}
const mix = (stops, u) => {
  const k = Math.max(0, Math.min(0.9999, u)) * (stops.length - 1); const i = Math.floor(k); const f = k - i;
  return stops[i].map((v, j) => Math.round(v + (stops[i + 1][j] - v) * f));
};
// the orcas of the show: [its middle breaks the surface at, from x, to x (off the lighthouse),
// where on the water, how high, size, the buddy rides it]
const FJORD_LEAPS = [
  [2.2, -110, -32, -4, 23, 1], [2.95, 12, 82, 8, 21, 1], [3.75, -46, -114, 13, 21, 1], [4.55, 82, 12, 12, 22, 1],
  [5.5, -106, 74, 20, 50, 1.5, true],
  [7.05, -108, -34, 5, 22, 1], [7.3, 10, 80, 14, 21, 1],
];
const LEAP_G = 170; // how hard the leaps fall, in map pixels a second each second (gentler than life, to watch them)
const LEAP_BEND = 0.9; // the most a body arches from nose to tail, in radians
SHOWS['bg-fjord'] = {
  dur: 9.5,
  sfx: [[0, 'whoosh'], [1.1, 'sparkle'], [2.1, 'splash'], [2.9, 'whale'], [3.1, 'splash'], [3.8, 'splash'], [4.6, 'splash'], [5.4, 'whee'], [5.5, 'splash'], [7.0, 'splash'], [7.9, 'sparkle'], [8.3, 'splash']],
  init(S) {
    S.stars = Array.from({ length: 46 }, () => [Math.random(), Math.random(), Math.random()]);
    S.wet = {};
  },
  step(ctx, t, V, S, frame) {
    const spot = V.now(); // the lighthouse, wherever the view has it now
    const night = span(t, 0, 1.2) - span(t, 8, 9.2);
    const glow = span(t, 0.9, 2.2) - span(t, 7.7, 8.9);
    ctx.fillStyle = `rgba(6, 10, 40, ${(0.68 * night).toFixed(3)})`;
    ctx.fillRect(0, V.top, V.aw, V.h);
    for (const [sx, sy, ph] of S.stars) {
      const tw = Math.sin(t * 3 + ph * 20);
      if (tw < -0.3) continue;
      ctx.fillStyle = `rgba(255, 255, 255, ${(night * (0.45 + 0.5 * tw)).toFixed(3)})`;
      ctx.fillRect(Math.round(sx * V.aw), Math.round(V.top + sy * V.h * 0.5), 1, 1);
    }
    // the northern lights: each curtain is columns of light that add up where they cross, bright
    // along its foot and climbing through its colours, its rays flickering as it sways
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    AURORA.forEach(([at, height, stops], b) => {
      for (let x = 0; x < V.aw; x += 2) {
        const sway = Math.sin(x / 46 + t * 0.9 + b * 2.1) * 11 + Math.sin(x / 19 - t * 1.4 + b) * 4;
        const foot = V.top + V.h * at + 30 + sway;
        const tall = height * (0.7 + 0.3 * Math.sin(x / 27 + t * 1.8 + b * 1.3)) * (0.4 + 0.6 * glow);
        // slow swells of brightness along the curtain, quick flickers in its rays
        const swell = 0.62 + 0.38 * Math.sin(x / 61 - t * 0.7 + b * 1.9);
        const ray = glow * swell * (0.72 + 0.28 * Math.sin(x / 5 + t * 6 + b * 3));
        if (ray <= 0.03) continue;
        // the colours drift along the curtain too, so no two stretches match
        const drift = 0.16 * Math.sin(x / 83 + t * 0.5 + b * 2.7);
        const onTower = Math.abs(x + 1 - spot.x) < 13;
        const N = 12;
        for (let k = 0; k < N; k += 1) {
          const u = k / (N - 1);
          const c = mix(stops, u * 0.9 + drift + 0.05);
          // each step ends where the next begins, so no line shows between them
          const y1 = Math.round(foot - (tall * k) / N); const y0 = Math.round(foot - (tall * (k + 1)) / N);
          if (y1 <= y0) continue;
          // the lighthouse stands in front of the lights: they are faint where they cross its tower
          const a = ray * (1 - u * 0.86) * 0.56 * (onTower && y1 > spot.y - 56 && y0 < spot.y + 50 ? 0.16 : 1);
          ctx.fillStyle = `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a.toFixed(3)})`;
          ctx.fillRect(x, y0, 2, y1 - y0);
        }
        const dim = onTower && foot > spot.y - 56 && foot < spot.y + 50 ? 0.16 : 1;
        ctx.fillStyle = `rgba(225, 255, 230, ${(ray * 0.55 * dim).toFixed(3)})`;
        ctx.fillRect(x, Math.round(foot), 2, 1);
        // a soft glow hanging under the foot
        const c0 = stops[0];
        ctx.fillStyle = `rgba(${c0[0]}, ${c0[1]}, ${c0[2]}, ${(ray * 0.13 * dim).toFixed(3)})`;
        ctx.fillRect(x, Math.round(foot) + 1, 2, 5);
      }
    });
    ctx.restore();
    // the lights shimmer on the water round the lighthouse
    const sea = Math.min(V.bottom - 30, spot.y + 74);
    for (let i = 0; i < 40; i += 1) {
      const g = Math.floor((frame + i * 3) / 5);
      const h = Math.sin(i * 127.1 + g * 311.7) * 43758.5453; const r = h - Math.floor(h);
      const h2 = Math.sin(i * 269.5 + g * 183.3) * 43758.5453; const r2 = h2 - Math.floor(h2);
      const c = AURORA[i % AURORA.length][2][i % 4];
      ctx.fillStyle = `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${(glow * 0.6).toFixed(3)})`;
      ctx.fillRect(Math.round(spot.x - 150 + r * 300), Math.round(sea - 76 + r2 * 108), 3 + (i % 3), 1);
    }
    // the lighthouse's beam: two bright arms that sweep right round the lamp like the hands of a
    // clock, out over the bay (we look down on it a little, so the ring they sweep is flattened)
    const lamp = { x: spot.x, y: spot.y - 38 };
    const turn = t * 1.9;
    const REACH = 190;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const side of [0, Math.PI]) {
      const a = turn + side;
      const ex = lamp.x + Math.cos(a) * REACH; const ey = lamp.y + Math.sin(a) * REACH * 0.62;
      const len = Math.hypot(ex - lamp.x, ey - lamp.y) || 1;
      const nx = -(ey - lamp.y) / len; const ny = (ex - lamp.x) / len;
      // a wide soft arm, and a narrow bright one inside it
      for (const [wide, shine] of [[len * 0.15, 0.4], [len * 0.055, 0.5]]) {
        const grad = ctx.createLinearGradient(lamp.x, lamp.y, ex, ey);
        grad.addColorStop(0, `rgba(255, 246, 190, ${(night * shine).toFixed(3)})`);
        grad.addColorStop(0.6, `rgba(255, 240, 170, ${(night * shine * 0.5).toFixed(3)})`);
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
    const halo = ctx.createRadialGradient(lamp.x, lamp.y, 1, lamp.x, lamp.y, 18);
    halo.addColorStop(0, `rgba(255, 246, 200, ${(night * 0.9).toFixed(3)})`);
    halo.addColorStop(0.4, `rgba(255, 240, 180, ${(night * 0.4).toFixed(3)})`);
    halo.addColorStop(1, 'rgba(255, 244, 190, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(lamp.x - 18, lamp.y - 18, 36, 36);
    ctx.restore();
    // the orcas: the middle of each one flies like a thrown ball (steady across, slowing to the top
    // and falling away again), and its body arches gently along that path without ever stretching
    FJORD_LEAPS.forEach(([t0, fx, tx, dy, high, size, rides], i) => {
      const u = (t - t0) / Math.sqrt((8 * high) / LEAP_G);
      const base = sea + dy;
      const x0 = Math.max(24, Math.min(V.aw - 24, spot.x + fx)); const x1 = Math.max(24, Math.min(V.aw - 24, spot.x + tx));
      const dir = x1 < x0 ? -1 : 1; const run = Math.abs(x1 - x0);
      const W = ORCA_LEAP[0].length * size; const H = ORCA_LEAP.length * size;
      // how long before its middle the nose is through the surface (and after it, the tail)
      const lead = W / 2 / Math.hypot(run, 4 * high);
      const wet = (key, x) => {
        if (S.wet[key]) return;
        S.wet[key] = true;
        for (let k = 0; k < 18 * size; k += 1) S.parts.add({ x: x + rand(-6, 6) * size, y: base, vx: rand(-1.4, 1.4), vy: rand(-3.2, -0.8), g: 0.22, max: Math.floor(rand(12, 22)), c: k % 3 ? '#dff4fa' : '#ffffff' });
      };
      if (u >= -lead) wet(`out${i}`, x0);
      if (u >= 1 - lead) wet(`in${i}`, x1);
      if (u < -lead - 0.08 || u > 1 + lead + 0.08) return;
      // the middle: a straight run up to the surface, the leap, a straight run down from it
      const air = Math.max(0, Math.min(1, u));
      const vy = -4 * high * (1 - 2 * air);
      const mid = { x: run * u, y: u < 0 ? vy * u : u > 1 ? vy * (u - 1) : -4 * high * u * (1 - u) };
      const head = Math.atan2(vy, run);
      // the arch: as tight as the path where the middle is, up to what a body can do, and easing in
      // and out as the body passes through the surface
      const arch = span(u, -lead, lead) - span(u, 1 - lead, 1 + lead);
      const curve = Math.min(LEAP_BEND / W, (run * 8 * high) / Math.hypot(run, vy) ** 3) * arch;
      const img = big('orca-leap', ORCA_LEAP, FJORD_PAL.orca, size === 1 ? 1 : 3);
      const rim = lit(img, 'orca-leap', size === 1 ? 1 : 3);
      const k = img.width / ORCA_LEAP[0].length; // the picture's pixels per art pixel
      ctx.save();
      ctx.beginPath(); ctx.rect(0, V.top, V.aw, base + 2 - V.top); ctx.clip(); // it comes out of the water
      const STRIP = 2; // art pixels in each slice of the body
      let saddle = null;
      const slices = [];
      for (let c = 0; c < ORCA_LEAP[0].length; c += STRIP) {
        // how far ahead of the middle this slice is (the nose leads), along a body of fixed length
        const s = (c + STRIP / 2 - ORCA_LEAP[0].length / 2) * size;
        const tilt = head + curve * s;
        const px = curve > 1e-5 ? mid.x + (Math.sin(tilt) - Math.sin(head)) / curve : mid.x + s * Math.cos(head);
        const py = curve > 1e-5 ? mid.y - (Math.cos(tilt) - Math.cos(head)) / curve : mid.y + s * Math.sin(head);
        const sl = { c, p: { x: x0 + dir * px, y: base + py }, tilt };
        slices.push(sl);
        if (rides && !saddle && c >= 18) saddle = sl;
      }
      const X = -STRIP * size / 2 - 0.5; const wide = STRIP * size + 1;
      const each = (paint) => slices.forEach((sl) => {
        ctx.save();
        ctx.translate(sl.p.x, sl.p.y);
        if (x1 < x0) ctx.scale(-1, 1);
        ctx.rotate(sl.tilt);
        paint(sl);
        ctx.restore();
      });
      // an edge of light round it first, or its black back would be lost against the night
      ctx.globalAlpha = night * 0.8;
      each((sl) => { for (const [dx, dy] of [[0, -1], [0, 1]]) ctx.drawImage(rim, sl.c * k, 0, STRIP * k, img.height, X + dx, -H / 2 + dy, wide, H); });
      ctx.globalAlpha = 1;
      each((sl) => ctx.drawImage(img, sl.c * k, 0, STRIP * k, img.height, X, -H / 2, wide, H));
      // the buddy rides the big one, holding on behind its fin
      if (saddle) {
        ctx.save();
        ctx.translate(saddle.p.x, saddle.p.y);
        if (x1 < x0) ctx.scale(-1, 1);
        ctx.rotate(saddle.tilt);
        buddyAt(ctx, S, -16, -H / 2 - 9, 16);
        ctx.restore();
      }
      ctx.restore();
      if (u > 0 && u < 1 && frame % 2 === 0) S.parts.add({ x: x0 + dir * (mid.x - W * 0.4), y: base + mid.y + 3, vy: 0.6, g: 0.1, max: 12, c: '#cfeaf2' });
    });
    // a last shower of light as the night lifts
    if (t > 7.7 && t < 8.7 && frame % 2 === 0) for (let k = 0; k < 3; k += 1) { const c = pick(pick(AURORA)[2]); S.parts.add({ x: rand(0, V.aw), y: V.top + rand(0, V.h * 0.5), vy: 0.7, max: 18, star: true, c: `rgb(${c[0]}, ${c[1]}, ${c[2]})` }); }
  },
};

// The Wild West: the sun sets right through the red rock arch and lights the desert orange, the
// stars come out, coyotes pop up all over and howl (AWOOO!), the canyon howls back, and the
// buddy rides a giant tumbleweed across the desert, howling along. Then the night lifts.
const DUSK = [[255, 196, 110], [250, 140, 90], [214, 90, 120], [120, 60, 140], [40, 30, 90]]; // from the horizon up
const HOWL_GLYPH = { A: ['.#.', '#.#', '###', '#.#', '#.#'], W: ['#...#', '#...#', '#.#.#', '#.#.#', '.#.#.'], O: ['.#.', '#.#', '#.#', '#.#', '.#.'], '!': ['#', '#', '#', '.', '#'] };
/** A word in a little 3 x 5 alphabet, each letter bobbing, outlined in ink (or not, for the echo). */
function howlWord(ctx, text, X, Y, n, color, ink, t, size = 1) {
  let x = X;
  [...text].forEach((ch, i) => {
    const g = HOWL_GLYPH[ch];
    if (!g) { x += 4 * size; return; }
    if (i < n) {
      const y = Y + Math.round(Math.sin(t * 7 + i * 1.1) * size);
      const put = (dx, dy, c) => { ctx.fillStyle = c; g.forEach((row, ry) => { for (let rx = 0; rx < row.length; rx += 1) if (row[rx] === '#') ctx.fillRect(Math.round(x + rx * size + dx), Math.round(y + ry * size + dy), size, size); }); };
      if (ink) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) put(dx, dy, ink);
      put(0, 0, color);
    }
    x += (g[0].length + 1) * size;
  });
}
export const COYOTE_HOWL = outlined([
  '.........N...',
  '........HC...',
  '...D...HHO...',
  '..DHD.HHCO...',
  '..DHHHHHC....',
  '...HHEHH.....',
  '....HHHH.....',
  '....LLHC.....',
  '...LLLCC.....',
  '..MLLLCC.....',
  '.MMLLLCC.....',
  'MMMLLMCC.....',
  'KMMMMLLMCM...',
  '.DDDMDDMDD...',
]);
// resting between howls: sitting on its haunches, head level, ears up (as on the arch, archart.js)
export const COYOTE_SIT = outlined([
  '.......D.D...',
  '.......HDHD..',
  '.......HHHHH.',
  '......HHHEHHN',
  '......LHHCCC.',
  '.....LLHCC...',
  '.....LLLCC...',
  '....MLLLCC...',
  '...MMLLLCC...',
  '..MMMLLLCC...',
  '.MMMMLLMCC...',
  'MMMMMMLLMCM..',
  'KMMMMMMMMMCM.',
  '.DDDMMDDDMDD.',
]);
export const COYOTE_PAL = { D: '#5a4436', M: '#8a6a4e', L: '#b08a62', H: '#d2ac7c', C: '#f4e2bc', E: '#1a1010', N: '#1a1010', O: '#5a2a30', K: '#2e2224' };
// the coyotes of the show: [when it pops up, where across the view (0..1), how far down (0..1), facing left]
const WEST_COYOTES = [[2.4, 0.16, 0.78, false], [3.0, 0.8, 0.7, true], [3.5, 0.5, 0.86, false], [5.9, 0.3, 0.62, true], [6.2, 0.68, 0.9, false]];
SHOWS['bg-west'] = {
  dur: 9,
  sfx: [[0, 'whoosh'], [1.2, 'sparkle'], [2.5, 'whee'], [3.1, 'whee'], [3.6, 'whee'], [4.4, 'hoot'], [4.9, 'boing'], [5.5, 'boing'], [6.0, 'whee'], [6.3, 'whee'], [7.6, 'sparkle']],
  init(S) {
    S.stars = Array.from({ length: 50 }, () => [Math.random(), Math.random(), Math.random()]);
  },
  step(ctx, t, V, S, frame) {
    const spot = V.now(); // the arch, wherever the view has it now
    const dusk = span(t, 0, 1.6) - span(t, 7.6, 8.9);
    const night = span(t, 1.6, 3) - span(t, 7.2, 8.4);
    // the sky goes gold, then rose and violet, from the arch's horizon up
    for (let y = Math.floor(V.top); y < V.bottom; y += 2) {
      const u = Math.max(0, Math.min(1, (spot.y - y) / (V.h * 0.9) + 0.25)) * (1 + night * 0.8);
      const c = mix(DUSK, Math.min(1, u));
      ctx.fillStyle = `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${(dusk * (0.32 + night * 0.24)).toFixed(3)})`;
      ctx.fillRect(0, y, V.aw, 2);
    }
    for (const [sx, sy, ph] of S.stars) {
      const tw = Math.sin(t * 3 + ph * 20);
      if (tw < -0.3) continue;
      ctx.fillStyle = `rgba(255, 246, 220, ${(night * (0.45 + 0.5 * tw)).toFixed(3)})`;
      ctx.fillRect(Math.round(sx * V.aw), Math.round(V.top + sy * V.h * 0.55), 1, 1);
    }
    // the sun sinks down to the arch and sets behind its top, rays fanning out round it
    const set = spot.y - 40; // the top of the arch: the sun goes down behind it
    const sun = { x: spot.x - 18, y: V.top + 10 + (set + 6 - V.top - 10) * span(t, 0, 2.8) };
    const above = () => { ctx.beginPath(); ctx.rect(0, V.top, V.aw, Math.max(0, set - V.top)); ctx.clip(); };
    ctx.save();
    above();
    ctx.globalCompositeOperation = 'lighter';
    const rays = (1 - span(t, 2.4, 3.4)) * dusk;
    for (let k = 0; k < 12; k += 1) {
      const a = Math.PI + (k / 11) * Math.PI + Math.sin(t * 0.8 + k) * 0.03;
      ctx.fillStyle = `rgba(255, 190, 110, ${(rays * 0.14).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(sun.x, sun.y);
      ctx.lineTo(sun.x + Math.cos(a - 0.05) * 200, sun.y + Math.sin(a - 0.05) * 200);
      ctx.lineTo(sun.x + Math.cos(a + 0.05) * 200, sun.y + Math.sin(a + 0.05) * 200);
      ctx.fill();
    }
    ctx.restore();
    if (t < 3.2) {
      ctx.save();
      above();
      for (const [r, c] of [[16, 'rgba(255, 170, 90, 0.25)'], [12, '#ffb058'], [9, '#ffd070'], [5, '#fff2b8']]) {
        ctx.fillStyle = c;
        ctx.beginPath(); ctx.arc(Math.round(sun.x), Math.round(sun.y), r, 0, Math.PI * 2); ctx.fill();
      }
      // stripes of sky across its lower half
      ctx.fillStyle = 'rgba(214, 90, 120, 0.9)';
      for (let k = 2; k < 12; k += 3) ctx.fillRect(Math.round(sun.x - 12), Math.round(sun.y + k), 24, 1);
      ctx.restore();
    }
    // a big moon comes up as the stars come out
    if (night > 0) {
      const mx = V.aw * 0.82; const my = V.top + V.h * 0.16 + (1 - night) * 20;
      ctx.globalAlpha = night;
      ctx.fillStyle = '#fff3c8'; ctx.beginPath(); ctx.arc(Math.round(mx), Math.round(my), 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8d8a8'; ctx.fillRect(Math.round(mx - 3), Math.round(my - 2), 3, 2); ctx.fillRect(Math.round(mx + 2), Math.round(my + 3), 2, 2);
      ctx.globalAlpha = 1;
    }
    // coyotes pop up all over and howl at the moon
    const img = big('coyote-howl', COYOTE_HOWL, COYOTE_PAL, 2);
    const imgL = big('coyote-howl', COYOTE_HOWL, COYOTE_PAL, 2, true);
    const word = V.big > 2 ? 2 : 1;
    WEST_COYOTES.forEach(([t0, fx, fy, left], i) => {
      const u = t - t0;
      if (u < 0 || u > 2.6) return;
      const pop = Math.min(1, u / 0.25) * (u > 2.3 ? (2.6 - u) / 0.3 : 1);
      const x = Math.round(fx * V.aw - img.width / 2); const foot = Math.round(V.top + fy * V.h);
      ctx.save();
      ctx.beginPath(); ctx.rect(x - 4, V.top, img.width + 8, foot - V.top); ctx.clip(); // up out of the ground
      blit(ctx, left ? imgL : img, x, foot - img.height * pop);
      ctx.restore();
      // a little mound of dirt where it popped up
      ctx.fillStyle = '#a4664e'; ctx.fillRect(x + 2, foot - 1, img.width - 4, 2);
      if (u > 0.3 && u < 2.2) {
        const s = (u - 0.3) / 1.9;
        const sx = left ? x - 22 * word : x + img.width - 4;
        howlWord(ctx, i % 2 ? 'AWOO!' : 'AWOOO', sx, foot - img.height - 10 - s * 14, Math.ceil(s * 8), '#fff6dc', '#7a2e3a', t, word);
      }
    });
    // the canyon howls back, softer and softer
    [[4.3, 0.06, 'AWOOO', 0.7], [4.9, 0.55, 'WOO', 0.45], [5.4, 0.3, 'OO', 0.3]].forEach(([t0, fx, text, a]) => {
      const s = (t - t0) / 1.2;
      if (s <= 0 || s >= 1) return;
      howlWord(ctx, text, fx * V.aw, V.top + V.h * 0.32 - s * 10, Math.ceil(s * 8), `rgba(255, 246, 220, ${(a * (1 - s * s)).toFixed(3)})`, null, t, 2);
    });
    // the buddy rides a giant tumbleweed across the desert, bouncing, howling along
    if (t > 4.6 && t < 8) {
      const u = (t - 4.6) / 3.4;
      const R = 13;
      const x = -R * 2 + u * (V.aw + R * 4);
      const hop = Math.abs(Math.sin(u * Math.PI * 4)) * 22;
      const y = V.bottom - 24 - hop;
      const spin = t * 7;
      for (let a = 0; a < 140; a += 1) {
        const q = a * 2.39996 + spin; const r = 1.5 + (a % 9) * (R / 9);
        ctx.fillStyle = a % 4 === 0 ? '#ecd09a' : a % 3 ? '#b08850' : '#76543a';
        ctx.fillRect(Math.round(x + Math.cos(q) * r), Math.round(y + Math.sin(q) * r * 0.92), 2, 1);
      }
      buddyAt(ctx, S, x - 10, y - R - 17);
      if (hop < 2 && frame % 2 === 0) for (let k = 0; k < 4; k += 1) S.parts.add({ x: x + rand(-8, 8), y: y + R, vx: rand(-1, 1), vy: rand(-1.4, -0.4), g: 0.08, max: 14, c: k % 2 ? '#e8bc84' : '#c4845a' });
      if (u > 0.3 && u < 0.75) howlWord(ctx, 'AWOO!', x + 8, y - R - 26, 5, '#fff6dc', '#7a2e3a', t);
    }
    // shooting stars as the night lifts
    if (t > 6.8 && t < 8 && frame % 6 === 0) {
      const sx = rand(V.aw * 0.2, V.aw); const sy = V.top + rand(4, V.h * 0.3);
      for (let k = 0; k < 6; k += 1) S.parts.add({ x: sx - k * 2, y: sy + k, vx: -2.6, vy: 1.3, max: 10 + k, star: k === 0, c: k ? '#ffe8b0' : '#ffffff' });
    }
  },
};

// Zion Canyon: the monsoon comes. Rain pours off the Stone Giant and a flash flood runs over the
// ground, washing the dirt off a row of old bones and picking the buddy up in a raft. The sun comes
// out, the dinosaurs' skeletons climb out of the ground, and they have the best day in 66 million
// years: a backflip on a mountain bike, sandboarding off the giant's back, a hang glider, a climbing
// rope, a kayak and the raft, with the goblin rocks holding up the scores. They end with a dance, and lie
// down in their beds again.
// (S.crew: where each one's bones lie, across the screen; the ground they are in is by the giant's feet.)
SHOWS['bg-zion'] = {
  dur: 15,
  lights: true,
  sfx: [[0, 'whoosh'], [0.7, 'thunder'], [1.1, 'rain'], [1.7, 'rumble'], [2.1, 'thunder'], [2.2, 'splash'], [2.6, 'rain'], [3.3, 'splash'], [3.7, 'sparkle'], [4.6, 'rumble'], [4.8, 'pop'], [4.96, 'pop'], [5.12, 'pop'], [5.28, 'pop'], [5.44, 'pop'],
    [6.0, 'boing'], [6.3, 'boing'], [6.6, 'splash'], [7.1, 'whee'], [8.6, 'sparkle'], [8.8, 'whee'], [9.5, 'splash'], [10.1, 'whee'], [11.5, 'splash'], [12.4, 'boing'], [12.9, 'boing'], [13.4, 'boing'], [13.9, 'sparkle']],
  quake: [[0.7, 1.1], [1.7, 2.5], [4.6, 5]],
  init(S, V) {
    const Z = VILLAGE_MAPS['bg-zion']; S.giant = { x: Z.landmark.x + Z.landmark.w / 2, y: Z.landmark.y + Z.landmark.h / 2 };
    S.rocks = Z.props.filter((p) => p.kind === 'goblin').map((p) => ({ x: p.x - S.giant.x, y: p.y - S.giant.y, h: p.h }));
    S.drops = Array.from({ length: 220 }, () => [Math.random(), Math.random(), rand(0.7, 1.3)]);
    S.puffs = Array.from({ length: 34 }, (_, k) => [(k / 34) + rand(-0.03, 0.03), rand(0, 1), rand(11, 20) * (V.big > 2 ? 1.25 : 1)]);
    // where they lie: a line across the ground, with room left for the buddy's raft (and the river)
    const home = V.now().x - 85; const a = V.aw > 300 ? 62 : 0; const left = Math.max(0, home - 40 - a); const right = Math.max(0, V.aw - home - 40);
    const n = Math.round((5 * left) / (left + right)); const up = V.aw > 300 ? 9 : 30;
    S.crew = BONES.CREW.map((skull, k) => ({ skull, x: k < n ? a + (left * (k + 0.5)) / n : home + 40 + (right * (k - n + 0.5)) / (5 - n), up: (k % 2) * up })).map((c, k) => ({ ...c, x: Math.min(c.x, V.aw - 36), to: V.aw > 300 ? Math.min(c.x, V.aw - 36) : 30 + ((V.aw - 64) * k) / 4, lift: ((k + (V.aw > 300 ? 0 : 1)) % 2) * up })); // (to, lift: its place in the dance)
    // (at night the bones and their gear glow in the dark: only the land's things take the night's colors)
    S.at = V.night ? (img) => nightSprite(img, 'bg-zion') : (img) => img; S.col = V.night ? (c) => nightColor(c, 'bg-zion') : (c) => c;
  },
  step(ctx, t, V, S, frame) {
    const spot = V.now(); const ground = Math.min(spot.y + 92, V.bottom - 32); // where the bones lie and the skeletons dance
    const lift = 1.75 + Math.max(0, spot.x - 85 + 30) / (V.aw * 0.85); // when the flood reaches the buddy
    const at = (img, x, y, turn = 0, flip = 1, foot = img.height) => { ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(turn); ctx.scale(flip, 1); ctx.drawImage(img, -Math.round(img.width / 2), -foot); ctx.restore(); };
    const spray = (x, y, n, wide = 14, c = ['#e4ac84', '#f8e0c0', '#c67e5e']) => { for (let k = 0; k < n; k += 1) S.parts.add({ x: x + rand(-wide, wide), y, vx: rand(-1.6, 1.6), vy: rand(-3.2, -1), g: 0.2, max: 16, size: k % 3 ? 1 : 2, c: S.col(pick(c)) }); };
    const dust = (x, y, n) => spray(x, y, n, 10, ['#eab088', '#bc6c50', '#f4deb8']);
    ctx.canvas.classList.toggle('buddy-away', t > lift && t < 14.8); // (it is in the raft: village.css)
    ctx.imageSmoothingEnabled = false;

    // ---- the sky ----
    const storm = span(t, 0, 1) - span(t, 3.5, 4.4);
    ctx.fillStyle = `rgba(48, 32, 66, ${(storm * 0.48).toFixed(3)})`; ctx.fillRect(0, V.top, V.aw, V.h);
    const bow = span(t, 3.8, 5) - span(t, 13.6, 14.5);
    if (bow > 0) ['224, 60, 60', '255, 150, 50', '255, 216, 70', '90, 206, 110', '60, 160, 240', '140, 100, 246'].forEach((c, i) => {
      ctx.strokeStyle = `rgba(${c}, ${(bow * (V.night ? 0.28 : 0.5)).toFixed(3)})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(V.aw / 2, V.top + V.h * 0.72, V.aw * 0.47 - i * 4, V.h * 0.6 - i * 4, 0, Math.PI, Math.PI + Math.PI * span(t, 3.8, 5.2)); ctx.stroke();
    });

    // ---- the ground: the rain washes the dirt off the bones ----
    const front = -30 + (t - 1.7) * V.aw * 0.85; // the head of the flood
    S.crew.forEach((c, k) => {
      const y = ground - c.up; const born = 4.8 + k * 0.16;
      const show = span(t, 0.2, 0.9) - span(t, 13.4, 14.4); if (show <= 0) return;
      const wash = Math.max(0, Math.min(8, Math.floor(((t - 1.1) / 0.8) * 2) + Math.floor((front - c.x) / (V.aw * 0.11)))); // (a little by the rain, the rest by the flood)
      ctx.globalAlpha = show; ctx.drawImage(S.at(BONES.boneBed(k, t < born ? wash : 'empty')), Math.round(c.x - 29), Math.round(y - 14)); ctx.globalAlpha = 1;
      if (wash > 0 && wash < 8 && frame % 2 === 0) S.parts.add({ x: c.x + rand(-26, 26), y: y + rand(-6, 4), vx: rand(1, 2.4), vy: rand(0, 0.5), g: 0.02, max: 14, size: 2, c: S.col(pick(['#9c5442', '#bc6c50', '#7e3e38'])) });
    });

    // ---- the flash flood: a wall of red water from the west, and then a river along the bottom ----
    const low = V.bottom - 21; const high = Math.max(spot.y + 34, low - 34);
    const sink = span(t, 2.9, 3.8); const gone = span(t, 12.2, 13.3); const river = high + (low - high) * sink + (V.bottom + 6 - low) * gone;
    const level = (x) => river + Math.sin(x * 0.07 + t * 5) * 1.6 + Math.sin(x * 0.19 - t * 7) - (x > front - 60 ? Math.sin(Math.min(1, (front - x) / 60) * Math.PI) * 11 : 0) + (x > front - 14 ? ((x - front + 14) / 14) ** 2 * 30 : 0);
    const water = (x0, x1) => { // (in strips, so its top can wave)
      if (t < 1.7 || gone >= 1) return;
      const tex = S.at(BONES.flood(Math.floor(t * 8) % 4)); const foam = S.col('#fff2dc'); const run = Math.floor(t * 90);
      for (let x = x0; x < Math.min(x1, front); x += 3) {
        const y = Math.round(level(x)); const h = Math.ceil(V.bottom - y); if (h <= 0) continue;
        const sx = (((x - run) % 126) + 126) % 126;
        ctx.globalAlpha = 0.95; ctx.drawImage(tex, sx, 0, 3, Math.min(48, h), x, y, 3, Math.min(48, h)); if (h > 48) ctx.drawImage(tex, sx, 0, 3, Math.min(48, h - 48), x, y + 48, 3, Math.min(48, h - 48)); ctx.globalAlpha = 1;
        ctx.fillStyle = foam; ctx.fillRect(x, y - 1, 3, 2); if ((x + run) % 5 < 2) ctx.fillRect(x, y + 2, 2, 1);
      }
    };
    if (t > 1.7 && front < V.aw + 20) spray(front - 4, level(front - 22) + 4, 5, 8);

    // the buddy's raft: the flood lifts it off the ground by the giant, and after that it rides
    const home = spot.x - 85; let rx = home;
    if (t > 6.6) { const u = (t - 6.6) / 5.4; const wide = V.aw + 90; rx = u < 1 ? -45 + (((home + 45 + u * wide * 2) % wide) + wide) % wide : home; }
    const afloat = Math.max(0, Math.min(1, (t - lift) / 0.3)); const ry = Math.min(level(rx) + 5, V.bottom - 6); const turn = Math.sin(t * 6) * 0.1 + (t > 6.6 && t < 12 ? Math.cos(t * 4) * 0.1 : 0);
    const inRaft = t > 6.4 && t < 12.6;
    const raftNow = () => {
      if (t < lift || t > 14.8) return;
      const bob = Math.sin(t * 7) * 2; const f = Math.floor(t * 5) % 2;
      ctx.save(); ctx.translate(Math.round(rx), Math.round(ry + bob + (1 - afloat) * 10)); ctx.rotate(gone > 0.6 ? 0 : turn);
      ctx.drawImage(BONES.bigRaft('back'), -37, -26);
      if (inRaft) { ctx.drawImage(BONES.rafter('trike', f), -46, -52); ctx.drawImage(BONES.rafter('raptor', 1 - f), 4, -50); }
      buddyAt(ctx, S, -13, -34 - (inRaft && f ? 3 : 0), 26);
      ctx.drawImage(BONES.bigRaft('front'), -37, -26); ctx.restore();
      if (t > 6.6 && t < 12 && frame % 2 === 0) spray(rx + 34, ry - 2, 3, 5);
    };

    // ---- up they come ----
    const cheer = Math.floor(t * 4) % 4;
    if (t < 6.8) S.crew.forEach((c, k) => {
      const born = 4.8 + k * 0.16; if (t < born) return; const y = ground - c.up; const rise = span(t, born, born + 0.6); const go = 6.0 + k * 0.12; const u = Math.max(0, t - go);
      const img = BONES.dancer(c.skull, rise < 1 ? 0 : (cheer + k) % 4); const h = Math.round(img.height * rise);
      if (rise < 1) { ctx.drawImage(img, 0, 0, img.width, Math.max(1, h), Math.round(c.x - 34 + (frame % 2 ? 1 : -1)), Math.round(y - h + 4), img.width, Math.max(1, h)); if (frame % 2) dust(c.x, y, 3); return; }
      if (u > 0 && u < 0.06) dust(c.x, y, 10);
      at(img, c.x, y + 4 - u * 330 + u * u * 130, u * 5 * (k % 2 ? 1 : -1)); // off they go
    });

    // ---- the extreme sports ----
    const on = t > 6.4 && t < 12.5; const f2 = Math.floor(t * 9) % 2;
    // a hang glider, for one who has wings: across, round a loop, and back
    if (on) for (const [t0, dir] of [[6.5, 1], [9.7, -1]]) {
      const u = (t - t0) / 2.9; if (u < 0 || u > 1) continue;
      const x = -60 + u * (V.aw + 120); const l = Math.max(0, Math.min(1, (u - 0.4) / 0.24)); const a = l * Math.PI * 2; const y = V.top + 74 + Math.sin(u * 7) * 6;
      ctx.save(); ctx.translate(Math.round((dir > 0 ? x : V.aw - x) + Math.sin(a) * 24 * dir), Math.round(y - (1 - Math.cos(a)) * -16)); ctx.scale(dir, 1); ctx.rotate(-a + Math.sin(u * 9) * 0.08); ctx.drawImage(BONES.glider(f2), -48, -32); ctx.restore();
      if (frame % 2 === 0) S.parts.add({ x: (dir > 0 ? x : V.aw - x) - dir * 40, y: y + 6, max: 12, star: true, c: '#ffffff' });
    }
    // down a rope: kick off, swing out, slide, and again (on a phone at the right, clear of the chores' bubbles)
    if (on) {
      const u = (t - 6.5) / 5.6; const x = V.aw > 300 ? Math.max(34, Math.min(V.aw * 0.1, spot.x - 150)) : V.aw - 26; const kick = (u * 6) % 1; const out = Math.sin(kick * Math.PI);
      const y = V.top - 30 + (Math.floor(u * 6) + ease(kick)) / 6 * (Math.min(ground - 26, spot.y + 40) - V.top + 40); const img = BONES.climber(out > 0.35 ? 1 : 0); const lean = out * (V.aw > 300 ? 0.24 : 0.07);
      ctx.save(); ctx.translate(Math.round(x), V.top - 20); ctx.rotate(lean); const L = y - V.top + 20;
      for (let q = 0; q < L; q += 2) { ctx.fillStyle = q % 4 ? '#ffe05a' : '#ff6ab0'; ctx.fillRect(-1, q, 2, 2); }
      ctx.drawImage(img, -38, Math.round(L) - 20); ctx.restore();
    }
    // the mountain bike: down the rocks, off the ramp, a double backflip over the giant, and the judges
    const r0 = Math.max(22, spot.x - 112); const r1 = Math.min(V.aw - 26, spot.x + 104); const flat = spot.y + 50;
    if (on) for (const [t0, spins] of [[6.7, 1], [9.6, 2]]) {
      const u = (t - t0) / 2.6; if (u < -0.1 || u > 1.1) continue;
      const rampUp = Math.min(1, span(u, -0.1, 0.05), 1 - span(u, 0.95, 1.1)); ctx.globalAlpha = rampUp; ctx.drawImage(S.at(BONES.ramp()), Math.round(r0 - 40), Math.round(flat - 24)); ctx.globalAlpha = 1;
      let x; let y; let a = 0;
      if (u < 0.2) { const q = u / 0.2; x = -36 + (r0 + 36) * q; const on2 = Math.max(0, (x - r0 + 40) / 44); y = flat - on2 ** 1.7 * 22; a = -on2 * 0.55; } else if (u < 0.76) { const q = (u - 0.2) / 0.56; x = r0 + (r1 - r0) * q; y = flat - 22 * (1 - q) - Math.sin(q * Math.PI) * Math.min(124, spot.y - V.top + 30); a = -0.55 * (1 - q) - q * Math.PI * 2 * spins; if (frame % 2 === 0) S.parts.add({ x, y: y - 24, max: 14, star: true, c: pick(['#fff4c0', '#c8f0ff', '#ffd0c0']) }); } else { const q = (u - 0.76) / 0.24; x = r1 + (V.aw + 50 - r1) * q; y = flat - Math.abs(Math.sin(q * 6)) * 5 * (1 - q); if (q < 0.12) dust(x, flat, 6); }
      if (u < 0) continue;
      ctx.save(); ctx.translate(Math.round(x), Math.round(y - 27)); ctx.rotate(a); ctx.drawImage(BONES.biker(Math.floor(t * 12) % 2), -33, -30); ctx.restore();
      // the goblin rocks give it scores
      if (u > 0.8) S.rocks.slice(1, 5).forEach((g, k) => { const pop2 = Math.min(1, (u - 0.8 - k * 0.03) * 14); if (pop2 > 0) ctx.drawImage(BONES.scoreCard(k === 2 && spins === 1 ? '9.5' : '10'), Math.round(spot.x + g.x - 3), Math.round(spot.y + g.y - 26 * pop2)); });
    }
    // a sandboard down the giant's back, off the end of its tail, all the way round, and away
    if (on) for (const t0 of [7.6, 10.3]) {
      const u = (t - t0) / 1.9; if (u < 0 || u > 1) continue; let x; let y; let a; const [x0, y0, x2, y2] = [spot.x - 12, spot.y - 34, spot.x - 66, spot.y + 26];
      if (u < 0.42) { const q = (u / 0.42) ** 1.5; x = x0 + (x2 - x0) * q; y = y0 + (y2 - y0) * q * q; a = -0.15 - q * 0.6; if (frame % 2 === 0) dust(x + 18, y, 2); } else { const q = (u - 0.42) / 0.58; x = x2 + (-60 - x2) * q; y = y2 - Math.sin(q * 2.6) * 62 + q * 8; a = -0.5 - q * Math.PI * 2; }
      ctx.save(); ctx.translate(Math.round(x), Math.round(y - 26)); ctx.scale(-1, 1); ctx.rotate(-a); ctx.drawImage(BONES.boarder(f2), -35, -31); ctx.restore();
    }
    // on the river: the raft, then the kayak, which does a roll, towing the hatchling in its tube
    if (on) {
      const wide = V.aw + 150; const u = (t - 6.6) / 5.4; const x = ((home + 45 + wide * 0.5 + u * wide * 2) % wide) - 50; const y = Math.min(level(x) + 2, V.bottom - 8); const roll = Math.max(0, Math.min(1, (((t - 6.6) % 2.7) - 1.1) / 0.6)); const leap = Math.sin(roll * Math.PI) * 34;
      ctx.fillStyle = '#fff2dc'; const bx = x - 74; const by = Math.min(level(bx) + 6, V.bottom - 6) - Math.abs(Math.sin(t * 5)) * 9;
      for (let q = 0; q <= 1; q += 0.05) ctx.fillRect(Math.round(x - 36 + (bx + 14 - x + 36) * q), Math.round((y - leap - 6) * (1 - q) + (by - 6) * q + Math.sin(q * Math.PI) * 5), 2, 1);
      at(BONES.tuber(f2), bx, by, Math.sin(t * 8) * 0.2, 1, 24);
      ctx.save(); ctx.translate(Math.round(x), Math.round(y - leap - 16)); ctx.rotate(roll * Math.PI * 2 + Math.sin(t * 6) * 0.1); ctx.drawImage(BONES.kayaker(Math.floor(t * 8) % 4), -42, -34); ctx.restore();
      if ((roll > 0 && roll < 0.14) || roll > 0.88 && roll < 1) spray(x, y - 4, 8, 26);
    }
    raftNow();
    water(0, V.aw + 3);

    // ---- everybody dances ----
    if (t > 12.3) S.crew.forEach((c, k) => {
      const y = ground - c.lift; const u = (t - 12.3 - k * 0.08) / 0.5; if (u < 0) return; const bed = 13.9 + k * 0.1; if (t >= bed) { if (t < bed + 0.06) dust(c.to, y, 18); return; } const beat = Math.floor((t - 12.3) * 5) % 4;
      const fall = Math.min(1, u); const hop = u > 1 ? Math.abs(Math.sin((t - 12.3) * 5 * Math.PI / 2)) * 7 : 0;
      ctx.fillStyle = 'rgba(40, 20, 50, 0.3)'; ctx.fillRect(Math.round(c.to - 14), Math.round(y + 2), 28, 2);
      at(BONES.dancer(c.skull, beat, true), c.to, y + 4 - (1 - fall * fall) * (y - V.top + 60) - hop);
      if (u > 0.95 && u < 1.1) dust(c.to, y, 6);
    });
    if (t > 12.6 && frame % 2 === 0) S.parts.add({ x: rand(0, V.aw), y: V.top + rand(0, V.h * 0.7), vy: 0.6, max: 20, size: 2, c: pick(['#f0503e', '#ffd84a', '#5ad080', '#4aa8f0', '#ff6ab0']) });

    // ---- the storm, over everything ----
    if (storm > 0.05) {
      ctx.fillStyle = `rgba(206, 226, 250, ${(storm * 0.7).toFixed(3)})`;
      for (const [x, y, v] of S.drops) { const yy = (y + t * v * 2.4) % 1; ctx.fillRect(Math.round(((x - yy * 0.22 + 1) % 1) * V.aw), Math.round(V.top + yy * V.h), 1, 7); }
    }
    const pour = span(t, 0.9, 1.7) - span(t, 3.6, 4.4);
    if (pour > 0) for (const [dx, y0, w, h] of [[-54, 2, 4, 38], [-34, -14, 3, 52], [-8, -16, 4, 54], [12, -8, 3, 46]]) {
      const len = h * span(t, 0.9, 1.7);
      for (let y = 0; y < len; y += 1) for (let x = 0; x < w; x += 1) { const n = (((x * 13 + Math.floor(y - t * 60) * 7) % 11) + 11) % 11; ctx.fillStyle = `rgba(${n < 4 ? '255, 255, 255' : n < 8 ? '190, 228, 240' : '110, 180, 204'}, ${(pour * 0.55).toFixed(2)})`; ctx.fillRect(Math.round(spot.x + dx + x + Math.sin(y * 0.2) * 2), Math.round(spot.y + y0 + y), 1, 1); }
    }
    const slide = 1 - span(t, 0, 0.9) + span(t, 3.5, 4.7);
    if (slide < 1) for (const [u, d, r] of S.puffs) {
      const x = u * V.aw * 1.1 + (u < 0.5 ? -1 : 1) * slide * V.aw * 0.7; const y = V.top + 4 + d * 16;
      for (const [k, c] of [[0, '#4a4668'], [-3, '#6e6a8c'], [-6, '#9490b0']]) { ctx.fillStyle = S.col(c); ctx.beginPath(); ctx.arc(Math.round(x + k * 0.6), Math.round(y + k), Math.round(r + k * 0.8), 0, Math.PI * 2); ctx.fill(); }
    }
    const bolt = (t > 0.7 && t < 0.8) || (t > 0.9 && t < 0.98) || (t > 2.1 && t < 2.22);
    if (bolt) { ctx.fillStyle = 'rgba(255, 250, 220, 0.5)'; ctx.fillRect(0, V.top, V.aw, V.h); let x = V.aw * (t < 2 ? 0.24 : 0.78); ctx.fillStyle = '#fffbe0'; for (let y = V.top; y < V.top + V.h * 0.5; y += 4) { x += (((y * 7) % 11) - 5) * 1.1; ctx.fillRect(Math.round(x), y, 3, 5); } }
  },
};

// The Florida Keys: the sun goes down behind the giant buoy, as everybody in Key West comes out to
// watch every evening. Hemingway's cats leap through a burning hoop and sit down to watch, the last bit of sun goes in
// with a green flash, the sky fills with key lime fireworks, and the dolphins leap across with the
// buddy on the biggest one's back.
const KEYS_DUSK = [[255, 214, 120], [255, 150, 90], [240, 90, 110], [150, 60, 150], [50, 40, 110]];
const twice = (img) => { // a sprite's canvas at two map pixels a pixel (kept)
  if (img.kqTwice) return img.kqTwice;
  const c = document.createElement('canvas'); c.width = img.width * 2; c.height = img.height * 2;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(img, 0, 0, c.width, c.height);
  img.kqTwice = c;
  return c;
};
const slices = new Map();
/** A slice of key lime `r` map pixels round, juicy and a little see-through: rind, white pith, eight wedges. */
function limeSlice(r) {
  if (slices.has(r)) return slices.get(r);
  const c = document.createElement('canvas'); c.width = r * 2 + 3; c.height = c.width; const x = c.getContext('2d');
  for (let j = -r - 1; j <= r + 1; j += 1) for (let i = -r - 1; i <= r + 1; i += 1) {
    const d = Math.hypot(i, j) / r; if (d > 1.02) continue;
    const a = ((Math.atan2(j, i) / Math.PI) * 4 + 8.5) % 1; const side = Math.min(a, 1 - a) * d * r * 0.78; // how far from the line between two wedges
    const lit = (i + j) / r < -0.35;
    x.fillStyle = d > 0.9 ? '#3e8a2c' : d > 0.82 ? '#8ed24a' : d > 0.72 || side < 0.8 || d < 0.1 ? 'rgba(248, 255, 224, 0.95)'
      : side < 1.7 || d > 0.66 ? 'rgba(214, 248, 120, 0.9)' : lit ? 'rgba(196, 240, 92, 0.86)' : 'rgba(158, 220, 66, 0.84)';
    x.fillRect(i + r + 1, j + r + 1, 1, 1);
  }
  slices.set(r, c);
  return c;
}
const BUOY_AT = { x: 70, y: 634 }; // the middle of the buoy's picture on the map (villagemaps.js)
SHOWS['bg-keys'] = {
  dur: 9.4,
  lights: true, // a sun and fireworks: they shine at night too, not in the night's colors
  sfx: [[0, 'whoosh'], [1.1, 'whee'], [1.7, 'whee'], [2.3, 'whee'], [2.9, 'whee'], [3.9, 'sparkle'], [4.6, 'boing'], [5.0, 'whee'], [5.4, 'sparkle'], [5.9, 'whee'], [6.6, 'sparkle'], [7.6, 'sparkle']],
  init(S) {
    S.cats = [0, 1, 2, 3].map((c) => Object.fromEntries(['walk0', 'walk1', 'sit'].map((p) => [p, KEYS.cat(c, p)])));
    S.dolphin = KEYS.dolphin();
    S.booms = [[4.5, 0.2, 0.2], [5.1, 0.78, 0.16], [5.7, 0.48, 0.12], [6.3, 0.14, 0.32], [6.8, 0.84, 0.36], [7.2, 0.5, 0.26]];
  },
  step(ctx, t, V, S, frame) {
    const spot = V.now();
    const X = (x) => Math.round(spot.x + x - BUOY_AT.x); const Y = (y) => Math.round(spot.y + y - BUOY_AT.y); // a spot of the map, on screen
    const dusk = span(t, 0, 1.8) - span(t, 8.1, 9.2);
    const night = span(t, 3.9, 5) - span(t, 7.7, 8.9);
    for (let y = Math.floor(V.top); y < V.bottom; y += 2) {
      const c = mix(KEYS_DUSK, Math.max(0, Math.min(1, (spot.y - y) / (V.h * 0.95) + 0.3 + night * 0.4)));
      ctx.fillStyle = `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${(dusk * (0.3 + night * 0.26)).toFixed(3)})`;
      ctx.fillRect(0, y, V.aw, 2);
    }
    // the sun goes down behind the buoy
    const set = spot.y - 34;
    if (t < 4) {
      const from = Math.max(V.top + 14, set - 52); const y = from + (set + 16 - from) * span(t, 0.4, 3.8);
      ctx.save(); ctx.beginPath(); ctx.rect(0, V.top, V.aw, Math.max(0, set - V.top)); ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 14; k += 1) {
        const a = Math.PI + (k / 13) * Math.PI + Math.sin(t * 0.7 + k) * 0.04;
        ctx.fillStyle = `rgba(255, 180, 90, ${(dusk * 0.13).toFixed(3)})`;
        ctx.beginPath(); ctx.moveTo(spot.x, y); ctx.lineTo(spot.x + Math.cos(a - 0.05) * 240, y + Math.sin(a - 0.05) * 240); ctx.lineTo(spot.x + Math.cos(a + 0.05) * 240, y + Math.sin(a + 0.05) * 240); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      for (const [r, c] of [[24, 'rgba(255, 150, 80, 0.25)'], [18, '#ff9a4a'], [15, '#ffbe5a'], [9, '#ffe89a']]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(Math.round(spot.x), Math.round(y), r, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = 'rgba(240, 90, 110, 0.9)';
      for (let k = 3; k < 17; k += 4) ctx.fillRect(Math.round(spot.x - 17), Math.round(y + k), 34, 1 + (k > 10 ? 1 : 0));
      ctx.restore();
    }
    // Hemingway's cats come out from behind the buoy, leap through the burning hoop the buddy holds
    // up, and sit down in a row to watch; before the lights go they are off again the same way
    if (t > 0.4 && t < 9.1) {
      const up = Math.min(span(t, 0.4, 0.8), 1 - span(t, 3.4, 3.8)); const H = [122, 640]; const R = 15 * up;
      const ring = (from, to) => { for (let a = from; a < to; a += 0.12) { ctx.fillStyle = Math.round(a * 8 + frame) % 3 ? '#ffb03a' : '#fff0a0'; ctx.fillRect(Math.round(X(H[0]) + Math.cos(a) * R * 0.45), Math.round(Y(H[1]) + Math.sin(a) * R), 2, 2); if (a > Math.PI && Math.random() < 0.2) S.parts.add({ x: X(H[0]) + Math.cos(a) * R * 0.45, y: Y(H[1]) + Math.sin(a) * R, vy: -0.8, max: 9, c: pick(['#ff7a3a', '#ffd05a']) }); } };
      if (up > 0) { ctx.fillStyle = '#6e5050'; ctx.fillRect(X(H[0]), Math.round(Y(H[1]) + R), 2, 8); ring(Math.PI / 2, Math.PI * 1.5); }
      S.cats.forEach((set4, i) => {
        const seat = 197 - i * 15; const go = (t - 1 - i * 0.6) / 1.2; const home = (t - 7 - (3 - i) * 0.25) / 1.1;
        if (go <= 0 || home >= 1) return;
        const u = home > 0 ? 1 - home : Math.min(1, go); // 0 behind the buoy, 0.6 down on the grass, 1 on its spot
        const x = u < 0.6 ? 86 + (u / 0.6) * 66 : 152 + ((u - 0.6) / 0.4) * (seat - 152);
        const y = u < 0.6 ? 668 + (u / 0.6) * 24 - Math.sin((u / 0.6) * Math.PI) * 38 : 692;
        const im = set4[u >= 1 ? 'sit' : u < 0.6 ? 'walk1' : `walk${Math.floor(t * 10) % 2}`];
        ctx.save(); ctx.beginPath(); ctx.rect(X(99), V.top, V.aw, V.h); ctx.clip();
        ctx.translate(X(x), Y(y)); if (home > 0) ctx.scale(-1, 1); ctx.drawImage(im, -Math.round(im.width / 2), -im.height); ctx.restore();
      });
      if (up > 0) ring(-Math.PI / 2, Math.PI / 2);
    }
    // the green flash!
    const flash = t > 3.7 && t < 5 ? 1 - Math.abs(t - 4) / (t < 4 ? 0.3 : 1) : 0;
    if (flash > 0) {
      ctx.fillStyle = `rgba(90, 255, 130, ${(flash * 0.55).toFixed(3)})`; ctx.fillRect(0, V.top, V.aw, V.h);
      const r = (t - 3.7) * 260;
      for (let a = 0; a < Math.PI * 2; a += 4 / Math.max(8, r)) { ctx.fillStyle = `rgba(230, 255, 200, ${flash.toFixed(3)})`; ctx.fillRect(Math.round(spot.x + Math.cos(a) * r), Math.round(set + Math.sin(a) * r), 2, 2); }
    }
    // key lime fireworks: each bursts open into a slice, and drips
    S.booms.forEach(([t0, fx, fy]) => {
      const u = (t - t0) / 1.5; const x = Math.round(fx * V.aw); const y = V.top + fy * V.h;
      if (u > -0.3 && u <= 0) { ctx.fillStyle = '#f4ffd0'; ctx.fillRect(x, Math.round(y - u * V.h), 2, 5); ctx.fillStyle = 'rgba(190, 240, 90, 0.6)'; ctx.fillRect(x, Math.round(y - u * V.h) + 5, 2, 7); }
      if (u <= 0 || u >= 1) return;
      const im = limeSlice(Math.max(2, Math.round(ease(u * 3) * 22))); const at = y + u * u * 10;
      ctx.globalAlpha = 1 - u ** 4; ctx.drawImage(im, Math.round(x - im.width / 2), Math.round(at - im.height / 2)); ctx.globalAlpha = 1;
      if (u < 0.1) for (let k = 0; k < 14; k += 1) { const q = Math.random() * Math.PI * 2; const v = rand(1.5, 3.4); S.parts.add({ x, y, vx: Math.cos(q) * v, vy: Math.sin(q) * v, g: 0.05, max: 18, size: k % 3 ? 1 : 2, c: pick(['#f4ffd0', '#b8ec50', '#ffe89a']) }); }
      if (u > 0.4 && Math.random() < 0.6) S.parts.add({ x: x + rand(-18, 18), y: at + rand(6, 20), vy: 0.6, g: 0.06, max: 20, c: pick(['#d8f88a', '#9ee04a', '#ffffff']) });
    });
    // three dolphins leap up out of the channel, the buddy on the last one: from water to water, in
    // front of the beach (on a narrow screen all of them west of the dock)
    const wide = X(430) < V.aw + 6; const base = Math.min(Y(764), V.bottom - 6);
    [[4.6, 44, 152, 70], [5.2, wide ? 226 : 52, wide ? 336 : 158, 84], [5.9, wide ? 284 : 46, wide ? 400 : 156, 100]].forEach(([t0, x0, x1, high], i) => {
      const u = (t - t0) / 1.6;
      if (u < 0 || u > 1) return;
      const img = twice(S.dolphin); const x = X(x0 + (x1 - x0) * u); const y = base + 14 - Math.sin(u * Math.PI) * (high + 14);
      ctx.save();
      ctx.beginPath(); ctx.rect(0, V.top, V.aw, base - V.top); ctx.clip();
      ctx.translate(x, Math.round(y)); ctx.rotate((u - 0.5) * 2.2);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      if (i === 2) buddyAt(ctx, S, -14, -img.height / 2 - 12, 20);
      ctx.restore();
      if ((u < 0.14 || u > 0.86) && frame % 2 === 0) for (let k = 0; k < 6; k += 1) S.parts.add({ x: x + rand(-12, 12), y: base, vx: rand(-1.4, 1.4), vy: rand(-3, -1), g: 0.18, max: 20, size: k % 2 ? 1 : 2, c: k % 2 ? '#aceeda' : '#ffffff' });
      else if (frame % 2 === 0) S.parts.add({ x: x - 26, y: y + 8, vy: 0.5, g: 0.08, max: 14, c: '#dcfaea' });
    });
  },
};

const running = new WeakMap();

/** Whether a show is playing on this map right now. */
export const showPlaying = (section) => running.has(section);

/**
 * Play the show for a map theme on the village's show layer (.v-show, with its canvas.map-land).
 * opts: { buddy: Image or null, spot: { x, y } landmark center in CSS pixels in the map, onDone,
 * spotNow: () => the same, asked again each frame by a show that hangs on the landmark (V.now) }.
 * Returns the show (for its sfx) or null if there is none or one is playing.
 */
export function playShow(section, theme, { buddy = null, spot = null, spotNow = null, scale = 4, onDone } = {}) {
  const def = SHOWS[theme];
  const land = section.querySelector('canvas.map-land');
  if (!def || !land || running.has(section)) return null;
  const z = Number(land.dataset.z) || 1; // the land is drawn with z fine pixels per map pixel
  const aw = land.width / z;
  const ah = land.height / z;
  const canvas = document.createElement('canvas');
  canvas.className = 'map-show';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = aw;
  canvas.height = ah;
  canvas.style.width = `${aw * scale}px`;
  canvas.style.height = `${ah * scale}px`;
  section.append(canvas);
  section.classList.toggle('own-light', Boolean(def.lights));
  const ctx = canvas.getContext('2d');
  // the part of the map on screen
  const r = section.getBoundingClientRect();
  let top = Math.max(0, -r.top) / scale;
  let bottom = Math.min(r.height, (window.innerHeight || r.height) - r.top) / scale;
  if (bottom < top + 60) { top = 0; bottom = ah; }
  // sprites are drawn bigger on a wide screen
  const V = { aw, top, bottom, h: bottom - top, mid: (top + bottom) / 2, cx: aw / 2, big: aw > 160 ? 3 : 2, night: Boolean(section.closest('.village.night')) };
  const sp = spot ? { x: spot.x / scale, y: spot.y / scale } : null;
  V.spot = sp && sp.y > top && sp.y < bottom ? sp : { x: aw / 2, y: bottom - 8 };
  // where the landmark is this frame (the view may still be moving), or where it was at the start
  V.now = () => { const q = spotNow?.(); return q && sp && V.spot === sp ? { x: q.x / scale, y: q.y / scale } : V.spot; };
  const S = { parts: new Parts(), shells: [], buddy };
  def.init?.(S, V);
  let frame = 0;
  const total = Math.round(def.dur * FPS);
  const timer = setInterval(() => {
    if (!canvas.isConnected) { stop(); return; }
    const t = frame / FPS;
    const quake = (def.quake || []).some(([a, b]) => t >= a && t < b);
    section.classList.toggle('map-quake', quake);
    ctx.clearRect(0, 0, aw, ah);
    def.step(ctx, t, V, S, frame);
    S.parts.step();
    S.parts.draw(ctx);
    canvas.style.opacity = String(1 - span(t, def.dur - 0.4, def.dur));
    frame += 1;
    if (frame > total) stop();
  }, 1000 / FPS);
  function stop() {
    clearInterval(timer);
    canvas.remove();
    section.classList.remove('map-quake');
    running.delete(section);
    onDone?.();
  }
  running.set(section, stop);
  return def;
}
