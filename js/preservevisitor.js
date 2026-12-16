// Oak Hollow's visitor of the day (craftpreserve.js draws it into the panel): picked from the kid's
// id and the day like a daily draw, so it is the same all day and another tomorrow. By day a
// butterfly (7 x 6 pixels, two wing frames, in the day's colors) flutters about over the meadow
// round its resting place; a tap shoos it away and it comes back AWAY seconds later. At night a
// few fireflies drift and blink over one plot. Pure: positions are worked out from the time,
// drawing goes through put(x, y, css).

import { HOLLOW } from './preserveart.js';

const WINGS = [['#f59f00', '#ffe8a3'], ['#e64980', '#fcc2d7'], ['#4dabf7', '#e7f5ff'], ['#9775fa', '#f3f0ff'], ['#f76707', '#fff4e6']];
const RESTS = [[176, 140], [292, 132], [356, 140], [214, 146], [440, 136]];   // over the open meadow, panel pixels
// wings open, wings up (a antenna, b body, w wing, s its spot)
const FLY = [
  ['.a...a.', '..aba..', 'wwwbwww', 'wswbwsw', '.wwbww.', '.w.b.w.'],
  ['.a...a.', '..aba..', '..wbw..', '.wsbsw.', '..wbw..', '...b...'],
];
/** Seconds a shooed butterfly stays away; it takes 2 to fly off and 3 to come back in. */
export const AWAY = 20;

/** The visitor of the day for a kid: { seed, wing [color, spot], rest [x, y] (panel pixels), plot (the home whose plot the night's fireflies drift over) }. */
export function visitorOf(kidId, day, H = HOLLOW) {
  let h = 2166136261;
  for (const ch of `${kidId}|visitor|${day}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const seed = 1 + ((h >>> 0) % 99991);
  return { seed, wing: WINGS[seed % WINGS.length], rest: RESTS[Math.floor(seed / 5) % RESTS.length], plot: H.homes[Math.floor(seed / 25) % H.homes.length].id };
}

/** Where the butterfly's middle is at t seconds ([x, y]), or null while it is away. shoo: { at, from } when it was tapped (at a time, from a place), or null. */
export function butterflyAt(v, t, shoo = null, H = HOLLOW) {
  const p = v.seed % 7; const [rx, ry] = v.rest;
  const home = [rx + 18 * Math.sin(t * 0.6 + p) + 5 * Math.sin(t * 1.7), ry - 8 + 5 * Math.sin(t * 0.9 + p) - 3 * Math.abs(Math.sin(t * 3.1))];
  const d = shoo ? t - shoo.at : Infinity;
  if (d < 2) return [shoo.from[0] + 120 * d, shoo.from[1] - 70 * d];   // up and away
  if (d < AWAY) return null;
  if (d < AWAY + 3) { const u = (d - AWAY) / 3; return [H.W + 8 + (home[0] - H.W - 8) * u, 8 + (home[1] - 8) * u]; }   // back in from the right
  return home;
}

/** Draws the butterfly with its middle at [x, y]; its wings beat faster while it flies off. */
export function paintButterfly(put, v, [x, y], t, fast = false) {
  const pal = { a: '#3b2235', b: '#3b2235', w: v.wing[0], s: v.wing[1] };
  const rows = FLY[Math.floor(t * (fast ? 14 : 7)) % 2]; const X = Math.round(x) - 3; const Y = Math.round(y) - 3;
  rows.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) if (pal[r[i]]) put(X + i, Y + j, pal[r[i]]); });
}

/** Draws a few fireflies drifting and blinking over the visitor's plot at t seconds. */
export function paintFireflies(put, v, t, H = HOLLOW) {
  const h = H.homes.find((p) => p.id === v.plot); if (!h) return;
  for (let i = 0; i < 4; i += 1) {
    const u = t + i * 1.9 + (v.seed % 97);
    if (Math.sin(u * 1.4) < -0.2) continue;
    const x = Math.round(h.x + 34 * Math.sin(u * 0.31 + i)); const y = Math.round(h.y - 26 + 10 * Math.sin(u * 0.47 + i * 2));
    put(x, y, '#e8f4a0'); put(x - 1, y, 'rgba(232,244,160,0.35)'); put(x + 1, y, 'rgba(232,244,160,0.35)'); put(x, y - 1, 'rgba(232,244,160,0.25)');
  }
}
