// The rules of Coral Cove (cove.js draws it): which water each ocean animal keeps to, how the
// swimmers stay out of one another's way, which of the two places the back door opens on, the trail a finger stirs and who follows it, the
// school of little fish, and what the lines under the panel say. Pure, no DOM.

import { COVE, sandTop } from './coveart.js';
import { isAlive } from './craftalive.js';
import { playsLittle } from './littlerules.js';
import { newestOf } from './preserveview.js';
import { h2, clamp } from './pixelkit.js';

/**
 * Where each animal lives, for the middle of its body in panel pixels: x and y the stretch and the
 * depths it swims in, at where it starts. Like shelves in the water: the turtle, the jellyfish and the
 * manta ray side by side in the light near the top, the seahorse in the kelp, the lionfish at the reef and the
 * octopus in the deep under them, so they seldom hide one another. A page not here gets the open water.
 */
export const WATERS = {
  'reef-turtle': { x: [70, 400], y: [46, 84], at: 262 },
  'reef-jelly': { x: [400, 620], y: [44, 76], at: 470 },
  'reef-manta': { x: [600, 900], y: [46, 88], at: 740 },
  'reef-lionfish': { x: [330, 660], y: [130, 154], at: 560 },
  'reef-seahorse': { x: [96, 330], y: [118, 158], at: 176 },
  'reef-octopus': { x: [650, 890], y: [138, 172], at: 800 },
};
const OPEN = { x: [80, 880], y: [50, 150], at: 480 };
/** The jellyfish glows in the kid's own colors after dark, and is awake then. */
export const NIGHT_GLOW = ['reef-jelly'];

/** The kid's ocean pages alive here (here(id): this device holds the picture), in page order. */
export const coveCast = (kid, pages, here = () => true) => pages.filter((p) => p.zone === 'reef' && p.kind === 'animal' && isAlive(kid, p.id) && here(p.id)).sort((a, b) => a.n - b.n);

/**
 * Where an animal w x h pixels big starts and may go: { x, y, room: [left, right], depth: [up, down] }, x and y its
 * middle and the others how far from there it goes. All of it stays under the surface, over the sand and in the panel.
 */
export function watersOf(id, w, h, seed = 1) {
  const q = WATERS[id] || OPEN; const hw = Math.ceil(w / 2) + 2; const hh = Math.ceil(h / 2) + 1;
  const x0 = Math.max(hw, q.x[0]); const x1 = Math.max(x0, Math.min(COVE.W - hw, q.x[1]));
  let floor = COVE.H; for (let x = x0; x <= x1; x += 8) floor = Math.min(floor, sandTop(x) + 6);
  const y1 = Math.max(COVE.top + hh, Math.min(floor - hh, q.y[1])); const y0 = Math.min(y1, Math.max(COVE.top + hh, q.y[0]));
  const x = Math.round(clamp(q.at, x0, x1)); const y = Math.round(y0 + (y1 - y0) * (0.25 + 0.5 * h2(seed, 1, 201)));
  return { x, y, room: [x0 - x, x1 - x], depth: [y0 - y, y1 - y] };
}

/**
 * Which place the back door opens on, 'cove' or 'hollow'. last: { place, newest } from when the kid last went back in this
 * session, or null. There again; but first, or once another animal came to life since, where their newest one lives.
 */
export function doorTo(kid, pages, last = null) {
  const newest = newestOf(kid, [...pages].sort((a, b) => a.n - b.n).filter((p) => p.kind === 'animal' && isAlive(kid, p.id)))?.id || null;
  if (last && last.newest === newest) return { place: last.place, newest };
  return { place: pages.find((p) => p.id === newest)?.zone === 'reef' ? 'cove' : 'hollow', newest };
}

// ---------- out of one another's way ----------

/** How far apart two bodies are as a share of their sizes, 1 when they just touch: a, b { x, y, w, h }. */
export const gap = (a, b) => Math.max(Math.abs(a.x - b.x) / ((a.w + b.w) / 2), Math.abs(a.y - b.y) / ((a.h + b.h) / 2));

/**
 * Who should steer elsewhere so nobody stays in front of another: [{ id, to: [x, y] }]. list: { id, x, y (its middle), w, h, to
 * ([x, y] where it is going), room, depth (absolute: [from, to] for its middle), still (it stays: asleep, or busy) }.
 * Of two that are over one another, or both on the way to one spot, the smaller makes way, to the clearest of a
 * few places in its own water.
 */
export function apart(list, rnd = Math.random) {
  const moves = [];
  const clear = (c, x, y) => Math.min(9, ...list.filter((o) => o !== c).map((o) => Math.min(gap({ ...c, x, y }, o), o.still ? 9 : gap({ ...c, x, y }, { ...o, x: o.to[0], y: o.to[1] }))));
  for (let i = 0; i < list.length; i += 1) for (let j = i + 1; j < list.length; j += 1) {
    const a = list[i]; const b = list[j];
    if (gap(a, b) > 0.85 && gap({ ...a, x: a.to[0], y: a.to[1] }, { ...b, x: b.to[0], y: b.to[1] }) > 0.7) continue;
    const c = a.still ? b : b.still || a.w * a.h <= b.w * b.h ? a : b;
    if (c.still || moves.some((m) => m.id === c.id) || clear(c, c.to[0], c.to[1]) > 0.95) continue;   // on its way out already
    let best = null;
    for (let k = 0; k < 10; k += 1) {
      const x = c.room[0] + rnd() * (c.room[1] - c.room[0]); const y = c.depth[0] + rnd() * (c.depth[1] - c.depth[0]); const s = Math.min(1.6, clear(c, x, y)) - Math.abs(x - c.x) / 900;
      if (!best || s > best.s) best = { s, to: [x, y] };
    }
    moves.push({ id: c.id, to: best.to });
  }
  return moves;
}

// ---------- stir the water ----------

/** How long a stirred spot bubbles (or glows, at night), ms; how long a finger is held still before it stirs; how far off an animal still notices, panel pixels. */
export const STIR_MS = 3000;
export const HOLD_MS = 220;
export const NOTICE = 260;
/** Adds where the finger is to the trail, with spots in between when it went far since the last one (one that is still fresh). Returns how many were added: 0 when it hardly moved. */
export function stirAt(trail, x, y, t) {
  const p = trail[trail.length - 1]; const d = p ? Math.hypot(p.x - x, p.y - y) : 0; if (p && d < 5) return 0;
  const n = p && t - p.t < 400 ? Math.min(40, Math.max(1, Math.round(d / 6))) : 1;
  for (let i = 1; i <= n; i += 1) trail.push(i === n ? { x, y, t } : { x: p.x + ((x - p.x) * i) / n, y: p.y + ((y - p.y) * i) / n, t });
  return n;
}
/** Who follows a trail that starts at (x, y): the nearest that is awake and near enough, or null. list: { id, x, y, still }. */
export function whoFollows(list, x, y) {
  let best = null; for (const a of list) { const d = Math.hypot(a.x - x, a.y - y); if (!a.still && d <= NOTICE && (!best || d < best.d)) best = { a, d }; }
  return best && best.a;
}

// ---------- the school of little fish ----------

/** Where the little silver fish are at t seconds: { x, y, face, wide }. shoo: { at, x } when they were tapped: they burst apart and hurry off, then gather. */
export function schoolAt(seed, t, shoo = null) {
  const d = shoo ? t - shoo.at : Infinity; const rush = d < 4 ? 90 * (1 - Math.exp(-d * 1.6)) : shoo ? 90 : 0; const round = 2 * (COVE.W + 160);
  const u = (((t * 11 + rush + seed * 37) % round) + round) % round; const face = u < round / 2 ? 1 : -1;
  return { x: face > 0 ? u - 80 : COVE.W + 80 - (u - round / 2), y: 78 + 16 * Math.sin(t / 7 + seed) + 6 * Math.sin(t / 3), face, wide: d < 4 ? 1 + 1.8 * Math.exp(-d * 0.9) * Math.min(1, d * 5) : 1 };
}

// ---------- the lines under the panel ----------

/** The line under an empty Cove. */
export const COVE_EMPTY = 'Nobody lives here yet. Color an ocean page, bring it to life at the camera, and it will swim here!';
export const COVE_HINTS = {
  tap: 'Tap an animal to see its card.',
  stir: 'Hold a finger on the water, then draw. It leaves bubbles!',
  glow: 'Hold a finger on the water, then draw. At night it glows!',
  bed: 'Shh, they are asleep. Hold a finger down and draw!',
  dark: 'Come back after dark: the jellyfish glows.',
};
/** The hint line. o: animals (how many live here), stirred (the kid has stirred the water since they came), night, bed (bedtime), jelly (a jellyfish lives here). */
export function coveHint({ animals = 0, stirred = false, night = false, bed = false, jelly = false } = {}) {
  if (!stirred) return bed && animals ? COVE_HINTS.bed : night ? COVE_HINTS.glow : COVE_HINTS.stir;
  return !animals ? '' : jelly && !night ? COVE_HINTS.dark : COVE_HINTS.tap;
}
/** What a tap on a tile not alive here says: where its page is, or how to bring it here. rack: the page is on the kid's rack. */
export function coveTile(kid, page, { away = false, rack = false } = {}) {
  const name = page.name.toLowerCase();
  if (away) return `The ${name} lives on another tablet.`;
  if (rack) return `Color the ${name} page, then bring it to life at the camera.`;
  return playsLittle(kid) ? `A brother or sister can share the ${name} page with you.` : `The ${name} page is hiding in one of your chores.`;
}
