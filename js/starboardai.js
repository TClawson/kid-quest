// The robot that plays Starboard: it looks a few moves ahead on the board (starboard.js) and picks one.
// It never peeks: its own setup is chosen before the kid's pieces are on the screen. The same battle
// gives the same move again, so Undo, a redraw or a restart never change its mind.

import { moves, make, unmake, raySafe, positionOf, sideOf, isMiddle, craterFits } from './starboard.js';

/**
 * How each level plays: how many moves ahead it looks, how far it follows a fight after that (calm), how
 * much its judgement wobbles (100 is about a Leader), how often it overlooks a move, and the most
 * positions it looks at (so it answers quickly on the station too).
 */
export const LEVELS = {
  easy: { ahead: 1, calm: 1, slip: 75, miss: 0.25 },
  normal: { ahead: 2, calm: 2, slip: 50, miss: 0.08 },
  hard: { ahead: 5, calm: 4, slip: 3, miss: 0, most: 40000 },
};

/** What the robot thinks things are worth. scripts/starboard-sim.mjs also plays other styles. */
export const TASTE = { piece: [0, 110, 85, 85, 90, 90], row: [0, 3, 6, 11, 18, 30, 48], hero: [0, 4, 7, 14, 29, 54, 100], guard: 14, across: 170 };
const WIN = 1e5;

/** A stream of numbers from 0 to 1 from a seed. Close seeds give streams that have nothing to do with each other. */
export function random(seed) {
  let n = Math.imul(seed ^ 0x9E3779B9, 0x85EBCA6B); n = Math.imul(n ^ (n >>> 13), 0xC2B2AE35); n ^= n >>> 16;
  return () => { n = (n + 0x6D2B79F5) | 0; let t = Math.imul(n ^ (n >>> 15), n | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** How good a position is for the side that is up. */
function worth(p, w) {
  let v = (p.across[0] - p.across[1]) * w.across;
  for (let i = 0; i < 12; i += 1) {
    const s = p.at[i];
    if (s < 0) continue;
    const side = sideOf(i); const j = i % 6;
    const row = side ? 7 - (s >> 3) : s >> 3;
    const x = j === 0 ? w.hero[row] + (raySafe(p, i) ? w.guard : 0) : w.piece[j] + w.row[row];
    v += side ? -x : x;
  }
  return p.up ? -v : v;
}

let seen = 0; let most = Infinity; // positions looked at for this move
const loudness = (m) => { let v = m.to > 55 || m.to < 8 ? 300 : 0; for (const x of m.take) v += x % 6 ? 900 : 1e4; return v; };
/** The likely best first: then most of the others need no look. */
function sorted(list) { for (const m of list) m.v = loudness(m); return list.sort((a, b) => b.v - a.v); }
const ended = (p, deep) => (p.over === 'tie' ? 0 : (p.over === p.up ? 1 : -1) * (WIN - deep));

/** The best the side that is up can get (between lo and hi). calm: only takes and crossings are left to look at. */
function search(p, ahead, calm, lo, hi, deep, w) {
  seen += 1;
  if (p.over !== null) return ended(p, deep);
  if (seen > most) return 0;
  const quiet = ahead <= 0;
  if (quiet) {
    const v = worth(p, w);
    if (v >= hi || calm <= 0) return v;
    if (v > lo) lo = v;
  }
  for (const m of sorted(moves(p, quiet))) {
    const u = make(p, m);
    const v = -search(p, ahead - 1, quiet ? calm - 1 : calm, -hi, -lo, deep + 1, w);
    unmake(p, u);
    if (seen > most) return 0;
    if (v > lo) { lo = v; if (lo >= hi) return lo; }
  }
  return lo;
}

/** The moves with what the level thinks of each, best first: [{ m, v }]. all: exact numbers for every move. */
export function think(p, level, rnd, all = false) {
  const l = LEVELS[level] || level;
  const w = l.taste || TASTE;
  let list = sorted(moves(p)).map((m) => ({ m, v: 0, now: 0, off: (rnd() - 0.5) * l.slip, tie: rnd() }));
  const kept = list.filter(() => rnd() >= l.miss);
  if (kept.length) list = kept;
  seen = 0; most = Infinity;
  for (let d = 1; d <= l.ahead; d += 1) {
    if (d > 1) most = l.most || Infinity;
    let best = -2 * WIN;
    for (const x of list) {
      const u = make(p, x.m);
      x.now = -search(p, d - 1, l.calm, -2 * WIN, all ? 2 * WIN : -(best - l.slip - 1), 1, w);
      unmake(p, u);
      if (seen > most) break;
      if (x.now > best) best = x.now;
    }
    if (seen > most) break; // out of time: what the last whole look said
    for (const x of list) x.v = x.now;
    list.sort((a, b) => b.v + b.off - a.v - a.off || a.tie - b.tie);
    if (Math.abs(best) > WIN / 2) break; // won or lost: no need to look further
  }
  return list;
}
export const bestMove = (p, level, rnd) => think(p, level, rnd)[0]?.m || null;

/** The robot's move in the battle on the screen. */
export function robotMove(b) {
  const p = positionOf(b);
  let n = 2166136261;
  for (const ch of JSON.stringify([b.seed, b.moves, b.side, [...p.at]])) n = Math.imul(n ^ ch.charCodeAt(0), 16777619);
  return bestMove(p, b.sides[b.side].ai, random(n));
}

/** Six squares in a side's back two rows, in the order of JOBS: anywhere, but the hero at the back beside a friend. */
export function randomSetup(side, rnd) {
  for (;;) {
    const all = [...Array(16).keys()];
    for (let i = 15; i > 0; i -= 1) { const k = Math.floor(rnd() * (i + 1)); [all[i], all[k]] = [all[k], all[i]]; }
    const a = all.slice(0, 6);
    if (a[0] < 8 && a.slice(1).some((s) => Math.abs((s % 8) - (a[0] % 8)) < 2)) return side ? a.map((s) => 63 - s) : a;
  }
}
/** Where a robot's crater goes: anywhere for an easy one, in the way of the other hero for the rest. */
export function robotCrater(b, rnd) {
  const bot = b.sides[0].ai ? 0 : 1;
  const free = [...Array(64).keys()].filter((s) => isMiddle(s) && craterFits(b, s));
  const hero = b.figs.find((f) => f.side !== bot && f.job === 'hero');
  const near = b.sides[bot].ai === 'easy' ? [] : free.filter((s) => Math.abs((s % 8) - (hero.sq % 8)) < 2);
  const list = near.length ? near : free;
  return list[Math.floor(rnd() * list.length)];
}
