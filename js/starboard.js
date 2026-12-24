// Starboard's board: which moves the rules allow, and what a move does. The battle screen (battle.js)
// uses it when a kid plays against the robot, the robot (starboardai.js) to think ahead, and
// scripts/starboard-sim.mjs to play thousands of games. Pure: no DOM.
//
// Squares are numbers: 0 is the left end of side 0's back row, 63 the right end of side 1's, all seen
// from side 0. squareName() gives the name a kid reads, a1 to h8, from that kid's own seat.
//
// A position is small and fast to change and change back: { b: 64 squares (EMPTY, CRATER or a piece's
// number), at: each piece's square or -1, plain: which pieces are only a checker, up: whose turn, quiet, over }. Pieces are numbered 0 to 5 for
// side 0 and 6 to 11 for side 1, in the order of JOBS (tablegames.js). A move is { i: piece, to: square,
// take: [pieces], via: the squares of a jump, ray: true for a shot (the piece stays) }.

import { JOBS, SB_REACH, SB_ACROSS } from './tablegames.js';
import * as R from './battlerules.js';

export const EMPTY = -1;
export const CRATER = -2;
const [HERO, LEADER, LINE, HEAVY, SHARP, SPEC] = JOBS.map((_, i) => i);
const NONE = [];

// ---------- the board's geometry ----------

const ANY = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
const table = (list) => Array.from({ length: 64 }, (_, s) => list.map(([x, y]) => {
  const c = (s % 8) + x; const r = (s >> 3) + y;
  return c < 0 || c > 7 || r < 0 || r > 7 ? -1 : r * 8 + c;
}));
const NEXT = table(ANY); // the square next door in each direction, or -1
const KING = NEXT.map((l) => l.filter((s) => s >= 0));
const KNIGHT = table([[-2, -1], [-2, 1], [2, -1], [2, 1], [-1, -2], [1, -2], [-1, 2], [1, 2]]).map((l) => l.filter((s) => s >= 0));
const DOWN = 1; const UP = 6; // ANY's straight directions
const RAYS = { [LINE]: [[DOWN, 3, 4, UP], [DOWN, 3, 4, UP]], [HEAVY]: [[UP], [DOWN]], [SHARP]: [[0, 2, 5, 7], [0, 2, 5, 7]] };
const REACH = { [LINE]: SB_REACH.line, [HEAVY]: SB_REACH.heavy, [SHARP]: SB_REACH.sharp };

export const sideOf = (i) => (i > 5 ? 1 : 0);
/** Whether a square is on the row a side wants to reach. */
export const isFar = (s, side) => (s >> 3) === (side ? 0 : 7);
/** Whether a square is in a side's back two rows, where it sets up. */
export const isHome = (s, side) => (side ? s >= 48 : s < 16);
/** Whether craters may lie on a square: the middle four rows. */
export const isMiddle = (s) => s >= 16 && s < 48;
/** A square's name from the seat of a side: a1 is that player's own left corner. */
export const squareName = (s, seat = 0) => { const q = seat ? 63 - s : s; return `${'abcdefgh'[q % 8]}${(q >> 3) + 1}`.toUpperCase(); };

// ---------- positions ----------

/** A position from the two sides' squares (in the order of JOBS, -1 for a piece that is gone) and the craters. */
export function position(at, craters, up = 0, plain = NONE) {
  const p = { b: new Int8Array(64).fill(EMPTY), at: Int8Array.from(at), plain: Array.from({ length: 12 }, (_, i) => Boolean(plain[i])), up, quiet: 0, across: [0, 0], lost: [0, 0], over: null };
  for (const c of craters) p.b[c] = CRATER;
  p.at.forEach((s, i) => { if (s >= 0) p.b[s] = i; });
  return p;
}
export const copy = (p) => ({ ...p, b: p.b.slice(), at: p.at.slice(), across: [...p.across], lost: [...p.lost] });

const friendBeside = (p, i) => KING[p.at[i]].some((s) => p.b[s] >= 0 && sideOf(p.b[s]) === sideOf(i));
// A plain piece is a checker (a king for the hero) for a figure its kid has not made yet: it steps and
// jumps like every piece, a hero still takes by stepping, but it has no power of its own.

/** Whether rays can't hit a piece: a hero beside any friend (Bodyguard), a trooper beside its Specialist (Shield). */
export function raySafe(p, i) {
  if (i % 6 === HERO) return !p.plain[i] && friendBeside(p, i);
  const spec = sideOf(i) * 6 + SPEC;
  return i !== spec && !p.plain[spec] && p.at[spec] >= 0 && KING[p.at[i]].includes(p.at[spec]);
}
/** The enemy piece a ray takes, or -1: it stops at the first thing in its way. */
function rayHits(p, i, dir, reach) {
  let s = p.at[i];
  for (let n = 0; n < reach; n += 1) {
    s = NEXT[s][dir];
    if (s < 0) return -1;
    const x = p.b[s];
    if (x === EMPTY) continue;
    return x >= 0 && sideOf(x) !== sideOf(i) && !raySafe(p, x) ? x : -1;
  }
  return -1;
}

/** Every move of the side that is up. loud: only the ones that take a piece or get one across (the robot's look-ahead). */
export function moves(p, loud = false) {
  const out = [];
  const me = p.up;
  const { b } = p;
  for (let j = 0; j < 6; j += 1) {
    const i = me * 6 + j;
    const from = p.at[i];
    if (from < 0) continue;
    const own = !p.plain[i]; // its own power
    const lands = j === HERO || (own && (j === LEADER || j === SPEC)); // these take by landing on an enemy
    const go = (s) => {
      const x = b[s];
      if (x === EMPTY) { if (!loud || isFar(s, me)) out.push({ i, to: s, take: NONE }); } else if (lands && x >= 0 && sideOf(x) !== me) out.push({ i, to: s, take: [x] });
    };
    for (let d = 0; d < 8; d += 1) {
      const s = NEXT[from][d];
      if (s < 0) continue;
      go(s);
      if (own && j === LEADER && b[s] === EMPTY && NEXT[s][d] >= 0) go(NEXT[s][d]);
    }
    if (own && j === SPEC) for (const s of KNIGHT[from]) go(s);
    if (own && RAYS[j]) for (const d of RAYS[j][me]) { const x = rayHits(p, i, d, REACH[j]); if (x >= 0) out.push({ i, to: from, take: [x], ray: true }); }
    if (j === HERO) continue;
    // jumps like checkers, on and on; a piece that gets across is picked up there
    const jump = (at, take, via) => {
      for (let d = 0; d < 8; d += 1) {
        const over = NEXT[at][d];
        const x = over < 0 ? EMPTY : b[over];
        if (x < 0 || sideOf(x) === me || take.includes(x)) continue;
        const s = NEXT[over][d];
        if (s < 0 || (b[s] !== EMPTY && s !== from)) continue;
        const m = { i, to: s, take: [...take, x], via: [...via, s] };
        out.push(m);
        if (!isFar(s, me)) jump(s, m.take, m.via);
      }
    };
    jump(from, NONE, NONE);
  }
  return out;
}

/** The pieces of both sides that a ray could take right now. */
export const inRays = (p) => [0, 1].flatMap((up) => moves({ ...p, up }, true).filter((m) => m.ray).map((m) => m.take[0]));

/** Does a move. Returns what unmake() needs. */
export function make(p, m) {
  const me = p.up;
  const u = { m, from: p.at[m.i], quiet: p.quiet, over: p.over, were: m.take.length ? m.take.map((x) => p.at[x]) : NONE, across: false };
  for (const x of m.take) { p.b[p.at[x]] = EMPTY; p.at[x] = -1; p.lost[1 - me] += 1; if (x % 6 === HERO) p.over = me; }
  p.b[u.from] = EMPTY; p.b[m.to] = m.i; p.at[m.i] = m.to;
  if (!m.ray && isFar(m.to, me)) {
    u.across = true;
    if (m.i % 6 === HERO) p.over = me;
    else { p.b[m.to] = EMPTY; p.at[m.i] = -1; p.across[me] += 1; if (p.across[me] >= SB_ACROSS) p.over = me; }
  }
  p.quiet = m.take.length || u.across ? 0 : p.quiet + 1;
  p.up = 1 - me;
  if (p.over === null && p.quiet >= R.QUIET_TURNS) p.over = quietWinner(p);
  return u;
}
export function unmake(p, u) {
  const { m } = u;
  p.up = 1 - p.up;
  p.quiet = u.quiet; p.over = u.over;
  if (u.across && m.i % 6 !== HERO) p.across[p.up] -= 1;
  p.b[m.to] = EMPTY; p.b[u.from] = m.i; p.at[m.i] = u.from;
  m.take.forEach((x, k) => { p.b[u.were[k]] = x; p.at[x] = u.were[k]; p.lost[1 - p.up] -= 1; });
}
/** How far a side's hero has come: 0 on its back row. */
export const heroRow = (p, side) => { const s = p.at[side * 6]; return s < 0 ? -1 : side ? 7 - (s >> 3) : s >> 3; };
/** Who wins when nothing happens for too long: more pieces, else the hero that is farther ahead. */
function quietWinner(p) {
  const d = p.lost[1] - p.lost[0] || heroRow(p, 0) - heroRow(p, 1);
  return d > 0 ? 0 : d < 0 ? 1 : 'tie';
}

// ---------- the battle on the screen ----------

/** A battle's figure of a piece number, and back. */
export const figAt = (b, i) => b.figs.find((f) => f.side === sideOf(i) && f.job === JOBS[i % 6]);
export const numberOf = (f) => f.side * 6 + JOBS.indexOf(f.job);

/** The battle as a position. */
export function positionOf(b) {
  const at = Array.from({ length: 12 }, (_, i) => { const f = figAt(b, i); return f && !f.out && !f.away && f.sq != null ? f.sq : -1; });
  const p = position(at, b.craters || [], b.side, at.map((_, i) => figAt(b, i)?.plain));
  p.quiet = b.quiet || 0;
  p.across = [0, 1].map((s) => b.figs.filter((f) => f.side === s && f.away).length);
  p.lost = [0, 1].map((s) => R.beamed(b, s));
  return p;
}
/** The squares a kid taps to say a move: the landing squares, or the enemy a ray hits. */
export const tapsOf = (p, m) => (m.via ? m.via : [m.ray ? p.at[m.take[0]] : m.to]);

/**
 * What a kid says their piece did, square by square (tapsOf): { move } when that is a whole move and the
 * only one, { more: true, move } when it may stop there or jump on, or { no: true } when no move goes there.
 * Who says it is not this file's business: taps on the screen today, a board that feels its pieces one day.
 */
export function moveSaid(b, f, path) {
  const p = positionOf(b); const i = numberOf(f);
  const fit = moves(p).filter((m) => { const t = tapsOf(p, m); return m.i === i && path.every((s, k) => t[k] === s); });
  const move = fit.find((m) => tapsOf(p, m).length === path.length);
  return !fit.length ? { no: true } : fit.length === 1 && move ? { move } : { more: true, move };
}
/**
 * Puts a piece where it really stands, whatever the screen thought: no move, no turn. Whoever the screen
 * thought was there changes places with it. Returns that piece's id, '' for nobody, or null when nobody can stand there.
 */
export function putAt(b, id, s) {
  const f = R.figOf(b, id);
  if (!f || f.sq == null || b.craters.includes(s) || isFar(s, f.side)) return null;
  const x = b.figs.find((y) => y.sq === s && !y.out && !y.away);
  if (x === f) return '';
  if (x && isFar(f.sq, x.side)) return null;
  if (x) x.sq = f.sq;
  f.sq = s;
  return x ? x.id : '';
}

/** Does a move in the battle: takes, a piece that gets across, the end of the turn. */
export function playMove(b, m) {
  const f = figAt(b, m.i);
  if (!f || !R.sbPick(b, f.id)) return false;
  for (const x of m.take) { const t = figAt(b, x); R.sbTake(b, t.id); t.sq = null; }
  f.sq = m.to;
  if (b.phase === 'over') return true;
  if (!m.ray && isFar(m.to, f.side)) { R.sbAcross(b); if (f.away) f.sq = null; }
  if (b.phase !== 'over') R.sbDone(b);
  return true;
}

// ---------- setting up against the robot ----------

/** Starts the setup on the screen's board: the kid's pieces, the robot's, then the craters in turns. */
export function startSetup(b, robotSquares) {
  const bot = b.sides[0].ai ? 0 : 1;
  b.phase = 'place'; b.step = 'mine'; b.craters = [];
  b.figs.forEach((f) => { f.sq = f.side === bot ? robotSquares[JOBS.indexOf(f.job)] : null; });
}
/** The kid's piece that has no square yet, in the order of JOBS, or null. */
export const toPlace = (b) => b.figs.find((f) => !b.sides[f.side].ai && f.sq == null) || null;
/** Whose crater comes next: the kid's first, then in turns; null when all four lie. */
export const craterTurn = (b) => (b.craters.length >= 4 ? null : b.craters.length % 2 ? 'robot' : 'kid');
/** Whether a crater can go on a square. */
export const craterFits = (b, s) => isMiddle(s) && !b.craters.includes(s);
