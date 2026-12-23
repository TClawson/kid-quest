// The battle screen's referee (battle.js): the rules of the two tabletop games (tablegames.js) as
// plain state and pure functions, no DOM. The kids move the real figures on the real table; the
// screen rolls the dice, counts the hits and knows whose turn it is.
//
// - One battle is one plain object (it is kept in localStorage as JSON, and Undo is an older copy).
// - The dice come from the battle's own seed, which is part of that object. So Undo and then the
//   same shot rolls the same dice: Undo fixes a wrong tap, it never buys a better roll.
// - What the screen can't see (who touches what, how far, what is in the way) the kids tell it.
//
// A squad joins by having its six figures in tablegames.js SQUAD_JOBS (with its trait in TRAIT_FX
// and SQUAD_TRAITS, its hero and Specialist moves in SK_SQUAD): nothing here names a squad.

import { SQUAD_JOBS, GUNS, TRAIT_FX, SK_SQUAD, perksOf } from './tablegames.js';
import { recipeById } from './craftrecipes.js';

export const RANGES = ['Short', 'Mid', 'Long'];
export const ROUNDS = 5;
export const QUIET_TURNS = 30; // Starboard: this many turns with nothing taken ends it
/** Missions by id, in die order (tablegames.js MISSIONS has their words). */
export const MISSION_IDS = ['sparks', 'portal', 'rescue', 'beacons', 'breakout', 'last'];
export const SPARKS = 5;
export const ESCAPES = 3;

// ---------- dice ----------

/** One die from the battle's own seed (which moves on). */
export function die(b) {
  b.seed = (b.seed + 0x6D2B79F5) | 0;
  let t = b.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return 1 + Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * 6);
}
const dice = (b, n) => Array.from({ length: n }, () => die(b));

// ---------- a battle ----------

/** Which job a recipe does in its squad, or null. */
export function jobOf(recipeId) {
  const r = recipeById(recipeId);
  return Object.entries(SQUAD_JOBS[r?.squad] || {}).find(([, id]) => id === recipeId)?.[0] || null;
}
const perkSet = (recipeId) => perksOf(recipeById(recipeId)).map((p) => p.mat);

/** What a figure counts for when the sides are matched: a Prism figure counts as two. */
export const weight = (recipeId) => (perkSet(recipeId).includes('prism') ? 2 : 1);
/** How uneven two lists of recipe ids are (0: matched; 1: a younger player's extra figure). */
export const mismatch = (a, b) => Math.abs(a.reduce((n, r) => n + weight(r), 0) - b.reduce((n, r) => n + weight(r), 0));

/**
 * A new battle. sides: two of { kid: id or null, name, squad, figs: [{ r: recipe id, p: pose number }] }.
 */
export function newBattle(game, sides, seed) {
  return {
    v: 1,
    game,
    seed: seed | 0,
    phase: game === 'skirmish' ? 'mission' : 'ready',
    round: 1,
    side: 0,
    score: [0, 0],
    sides: sides.map((s) => ({ kid: s.kid || null, name: s.name, squad: s.squad })),
    figs: sides.flatMap((s, side) => s.figs.map((f, i) => {
      const job = jobOf(f.r);
      return { id: `${side}${i}`, side, r: f.r, p: f.p || 0, job, hits: 0, max: job === 'hero' ? 5 : 2, rattled: 0, hid: false, done: false, out: false, used: {}, landed: 0 };
    })),
    turn: null, // the figure up now: { f, left, moved, shot, aimed }
    shot: null, // a shot being rolled
    orders: [false, false], // the Leader's extra action, once a round
    winner: null, // 0, 1 or 'tie'
  };
}
export const figOf = (b, id) => b.figs.find((f) => f.id === id) || null;
/** A side's figures still on the table. */
export const standing = (b, side) => b.figs.filter((f) => f.side === side && !f.out && !f.away);
/** How many of a side's figures were beamed home. */
export const beamed = (b, side) => b.figs.filter((f) => f.side === side && f.out).length;
const other = (side) => 1 - side;

// ---------- Portal Skirmish: the mission and the rounds ----------

/** Roll for the mission. Returns the die. */
export function rollMission(b) { const n = die(b); setMission(b, MISSION_IDS[n - 1]); return n; }
/** Choose the mission. */
export function setMission(b, id) {
  b.mission = id;
  delete b.beacons; delete b.breaker; delete b.breakRoll;
  if (id === 'beacons') b.beacons = [null, null, null];
  if (id === 'breakout') { b.breakRoll = rollOff(b); b.breaker = b.breakRoll[0] > b.breakRoll[1] ? 0 : 1; }
}
/** Two dice that differ (ties are rolled again). */
function rollOff(b) {
  let r;
  do r = dice(b, 2); while (r[0] === r[1]);
  return r;
}
/** The table is set: on to the first round's roll. */
export function startSkirmish(b) { b.phase = 'roll'; }

/** The round's roll for who goes first. Returns the two dice. */
export function rollFirst(b) {
  b.first = rollOff(b);
  b.side = b.first[0] > b.first[1] ? 0 : 1;
  b.phase = 'turn';
  return b.first;
}

/** The figures that can go now. */
export const ready = (b, side = b.side) => standing(b, side).filter((f) => !f.done);

/** A figure steps up: it gets its actions, and what it did on its last turn (cover, dome, wall) ends. */
export function pick(b, id) {
  const f = figOf(b, id);
  if (b.phase !== 'turn' || !f || f.side !== b.side || f.done || f.out || f.away) return false;
  if (b.turn && busy(b)) return false;
  if (b.turn?.f === id) return true;
  b.turn = { f: id, left: f.rattled >= 2 ? 1 : f.job === 'hero' ? 3 : 2, moved: false, shot: false, aimed: false, acts: 0 };
  return true;
}
/** Whether the figure up now has already done something (so another can't be picked instead). */
export const busy = (b) => Boolean(b.turn && (b.turn.acts || b.turn.orders || b.turn.free));

/** The first thing a figure does ends what it kept up since its last turn. */
function begin(b, f) {
  if (!b.turn.acts) { f.hid = false; f.up = null; }
  b.turn.acts += 1;
  b.turn.left -= 1;
}

/** Whether the Leader can give the figure up now an extra action. */
export function canOrder(b) {
  const f = b.turn && figOf(b, b.turn.f);
  return Boolean(f && f.job !== 'leader' && !b.orders[f.side] && standing(b, f.side).some((x) => x.job === 'leader'));
}
export function giveOrder(b) {
  if (!canOrder(b)) return false;
  b.orders[b.side] = true;
  b.turn.left += 1;
  b.turn.orders = true;
  return true;
}

/** A figure's job action: { name, words, kind, once }, or null (Line, Heavy and Sharpshooter have none). */
export function jobAction(f) {
  if (f.job === 'leader') return { name: 'Rally', kind: 'rally' };
  const own = SK_SQUAD[recipeById(f.r)?.squad]?.[f.job]?.[0];
  if (!own) return null;
  return { name: own[0], words: own[1], kind: f.job === 'spec' ? 'raise' : f.job === 'hero' ? (/rolls 1 die/.test(own[1]) ? 'quake' : 'burst') : 'note', once: f.job === 'hero', enemies: /every enemy/.test(own[1]) };
}

/** Why the figure up now can't do something ('' when it can). act: move, shoot, aim, hide, job, beacon. */
export function whyNot(b, act) {
  const t = b.turn;
  const f = t && figOf(b, t.f);
  if (!f) return 'Pick a figure';
  if (t.left < 1) return 'No actions left';
  if (act === 'move') return f.job === 'heavy' && t.shot ? 'Planted: it shot' : '';
  if (act === 'shoot') {
    if (t.shot) return 'One shot a turn';
    if (f.job === 'heavy' && t.moved) return 'Planted: it moved';
    return standing(b, other(f.side)).length ? '' : 'Nobody to shoot';
  }
  if (act === 'aim') return t.shot ? 'It shot already' : t.aimed ? 'Aimed already' : t.left < 2 ? 'No action left to shoot' : f.job === 'heavy' && t.moved ? 'Planted: it moved' : '';
  if (act === 'hide') return f.hid && t.acts ? 'In cover already' : '';
  if (act === 'job') {
    const j = jobAction(f);
    if (!j) return 'No job action';
    if (j.kind === 'rally') return standing(b, f.side).some((x) => x.rattled) ? '' : 'Nobody is Rattled';
    return j.once && f.used.job ? 'Once a game' : '';
  }
  return act === 'beacon' && b.beacons ? '' : 'Not now';
}

/** The simple actions: move, aim, hide (take cover). */
export function act(b, what) {
  if (whyNot(b, what)) return false;
  const f = figOf(b, b.turn.f);
  begin(b, f);
  if (what === 'move') b.turn.moved = true;
  else if (what === 'aim') b.turn.aimed = true;
  else if (what === 'hide') f.hid = true;
  return true;
}

/**
 * The job action. ids: the figures it reaches, as the kids say (Rally: friends within Short; a hero's
 * move: every figure it touches or stomps). Returns what happened: { kind, hits: [{ id, die, save, stuck, home }] }.
 */
export function doJob(b, ids = []) {
  if (whyNot(b, 'job')) return null;
  const f = figOf(b, b.turn.f);
  const j = jobAction(f);
  begin(b, f);
  const out = { kind: j.kind, name: j.name, hits: [] };
  if (j.once) f.used.job = true;
  const them = ids.map((id) => figOf(b, id)).filter((x) => x && !x.out && !x.away);
  if (j.kind === 'rally') { for (const x of them) if (x.side === f.side) x.rattled = 0; return out; }
  if (j.kind === 'raise') { f.up = j.name; return out; }
  for (const x of them) {
    if (x === f || (j.enemies && x.side === f.side)) continue;
    x.rattled += 1;
    if (j.kind !== 'quake') continue;
    const need = hitNeed(f, 0, false);
    const d = die(b);
    const save = d >= need ? die(b) : null;
    const stuck = save !== null && save < saveNeed(f, x, 0, false, false) ? 1 : 0;
    out.hits.push({ id: x.id, die: d, need, save, ...land(b, f, x, stuck) });
  }
  settle(b);
  return out;
}

/** Turn a beacon (1 to 3, from 0) to the side whose figure touches it. */
export function turnBeacon(b, i) {
  if (whyNot(b, 'beacon') || !(i in b.beacons)) return false;
  begin(b, figOf(b, b.turn.f));
  b.beacons[i] = b.side;
  b.score = [0, 1].map((s) => b.beacons.filter((x) => x === s).length);
  return true;
}

// ---------- shooting ----------

/** The number a die needs to hit (x: the target, whose squad may be hard to hit). */
export function hitNeed(f, range, moved, x = null) {
  const squad = recipeById(f.r)?.squad;
  let n = 3 + range;
  if (range === 2 && (f.job === 'sharp' || perkSet(f.r).includes('seaglass'))) n = 4;
  n -= TRAIT_FX[squad]?.hit || 0;
  if (moved && f.job !== 'line') n += 1;
  if (x) n += TRAIT_FX[recipeById(x.r)?.squad]?.dodge || 0;
  return Math.max(2, Math.min(6, n));
}
/** The number the target's die needs to save. */
export function saveNeed(f, x, range, cover, aimed) {
  const fx = TRAIT_FX[recipeById(x.r)?.squad] || {};
  const inCover = (cover || (range === 2 && perkSet(x.r).includes('vine'))) && !(f.job === 'sharp' && aimed);
  const n = 5 - (inCover ? 1 : 0) - (x.hid ? 1 : 0) - (fx.save || 0);
  return Math.max(fx.saveBest || 2, n);
}
/** How far a figure's gun reaches: 0 Short, 1 Mid, 2 Long. */
export const reachOf = (f) => GUNS[f.job].reach;
/** How many dice the figure up now shoots with. */
export const gunDice = (b) => { const f = figOf(b, b.turn.f); return GUNS[f.job].dice + (b.turn.aimed ? 1 : 0); };

/**
 * Fire at a target the stick reaches: rolls the hit dice. The shot then waits in b.shot, stage 'hit',
 * for a reroll (rerolls) or goes on (rollSaves).
 */
export function fire(b, targetId, range, cover) {
  const x = figOf(b, targetId);
  const f = b.turn && figOf(b, b.turn.f);
  if (whyNot(b, 'shoot') || !x || x.side === f.side || x.out || x.away || range > reachOf(f)) return null;
  const n = gunDice(b);
  begin(b, f);
  b.turn.shot = true;
  b.shot = {
    f: f.id, t: x.id, range, cover: Boolean(cover), stage: 'hit',
    need: hitNeed(f, range, b.turn.moved, x), dice: dice(b, n),
    saveNeed: saveNeed(f, x, range, cover, b.turn.aimed), saves: [],
  };
  return b.shot;
}
export const hitsOf = (shot) => shot.dice.filter((d) => d >= shot.need).length;
export const missedSaves = (shot) => shot.saves.filter((d) => d < shot.saveNeed).length;

/** The reroll someone may use now: { kind: 'hot' | 'vet', side, id }, or null. */
export function reroll(b) {
  const s = b.shot;
  if (!s) return null;
  const f = figOf(b, s.f); const x = figOf(b, s.t);
  if (s.stage === 'hit' && hitsOf(s) < s.dice.length) {
    if (perkSet(f.r).includes('ember') && !f.used.hot) return { kind: 'hot', side: f.side, id: f.id };
    if (perkSet(f.r).includes('prism') && f.used.vet !== b.round) return { kind: 'vet', side: f.side, id: f.id };
  }
  if (s.stage === 'save' && missedSaves(s) && perkSet(x.r).includes('prism') && x.used.vet !== b.round) return { kind: 'vet', side: x.side, id: x.id };
  return null;
}
/** Use it: Hot shot rolls every miss again, Veteran one die. Returns the dice places rolled again. */
export function useReroll(b) {
  const r = reroll(b);
  if (!r) return [];
  const s = b.shot;
  const [list, need] = s.stage === 'hit' ? [s.dice, s.need] : [s.saves, s.saveNeed];
  let again = list.map((d, i) => (d < need ? i : -1)).filter((i) => i >= 0);
  if (r.kind === 'vet') again = again.slice(0, 1);
  for (const i of again) list[i] = die(b);
  figOf(b, r.id).used[r.kind] = r.kind === 'vet' ? b.round : true;
  return again;
}
/** The target rolls a save for each hit. */
export function rollSaves(b) {
  if (b.shot?.stage !== 'hit') return [];
  b.shot.stage = 'save';
  b.shot.saves = dice(b, hitsOf(b.shot));
  return b.shot.saves;
}

/** Hits stick to a figure. Returns { stuck, tough, home }. */
function land(b, f, x, n) {
  let stuck = n;
  let tough = false;
  if (stuck && perkSet(x.r).includes('stone') && !x.used.tough) { x.used.tough = true; tough = true; stuck -= 1; }
  stuck = Math.min(stuck, x.max - x.hits);
  x.hits += stuck;
  f.landed += stuck;
  const home = x.hits >= x.max;
  if (home) goHome(b, x);
  return { stuck, tough, home };
}
function goHome(b, x) {
  x.out = true;
  if (x.sparks) x.dropped = x.sparks;
  x.sparks = 0;
  if (b.buddy === x.id) { b.buddy = null; x.dropped = 'buddy'; }
}

/**
 * The saves are done: the hits left stick, the target is Rattled. Returns { stuck, tough, home, saved,
 * splash } (splash: a Heavy's shot rattles whoever stood within 4 cm of the target: see splash()).
 */
export function finishShot(b) {
  const s = b.shot;
  if (!s || s.stage !== 'save') return null;
  const f = figOf(b, s.f); const x = figOf(b, s.t);
  const res = { ...land(b, f, x, missedSaves(s)), saved: s.saves.length - missedSaves(s), splash: f.job === 'heavy' && (s.range === 0 || b.figs.some((y) => !y.out && !y.away && y !== f && y !== x)) };
  if (!x.out) x.rattled += 1;
  s.stage = 'done';
  s.res = res;
  if (!res.splash) endShot(b);
  return res;
}
/** Who else stood within 4 cm of a Heavy's target: each gets a Rattled marker. */
export function splash(b, ids) {
  if (!b.shot?.res?.splash) return false;
  for (const id of ids) { const y = figOf(b, id); if (y && !y.out && !y.away && id !== b.shot.t) y.rattled += 1; }
  endShot(b);
  return true;
}
function endShot(b) { b.shot = null; settle(b); }

// ---------- the mission's own moves (they cost no action: the figure only touches something) ----------

/** What the figure up now can do for the mission: [{ id, name }]. */
export function missionMoves(b) {
  const f = b.turn && figOf(b, b.turn.f);
  if (!f || b.shot) return [];
  const out = [];
  if (b.mission === 'sparks') {
    if (sparksLeft(b)) out.push({ id: 'grab', name: 'Picked up a Spark' });
    if (f.sparks) out.push({ id: 'home', name: f.sparks > 1 ? `Brought ${f.sparks} Sparks home` : 'Brought the Spark home' });
  }
  if (b.mission === 'rescue') {
    if (!b.buddy) out.push({ id: 'buddy', name: 'Took the robot buddy along' });
    if (b.buddy === f.id) out.push({ id: 'saved', name: 'Walked the buddy off our edge' });
  }
  if (b.mission === 'breakout' && b.breaker === f.side) out.push({ id: 'escape', name: 'Got off the far edge' });
  return out;
}
/** The Sparks still lying on the table. */
export const sparksLeft = (b) => SPARKS - b.score[0] - b.score[1] - b.figs.reduce((n, f) => n + (f.sparks || 0), 0);

export function doMission(b, id) {
  if (!missionMoves(b).some((m) => m.id === id)) return false;
  const f = figOf(b, b.turn.f);
  b.turn.free = true;
  if (id === 'grab') f.sparks = (f.sparks || 0) + 1;
  else if (id === 'home') { b.score[f.side] += f.sparks; f.sparks = 0; if (b.score[0] + b.score[1] >= SPARKS) finish(b); }
  else if (id === 'buddy') b.buddy = f.id;
  else if (id === 'saved') finish(b, f.side);
  else if (id === 'escape') {
    f.away = true; f.done = true;
    b.score[f.side] += 1;
    if (b.score[f.side] >= ESCAPES) finish(b, f.side); else { b.turn = null; settle(b); if (b.phase === 'turn') next(b); }
  }
  return true;
}

// ---------- the turn goes round ----------

/** The figure up now is finished: the other side goes, or the round ends. */
export function endTurn(b) {
  if (b.phase !== 'turn' || !b.turn || b.shot) return false;
  const f = figOf(b, b.turn.f);
  if (!b.turn.acts) { f.hid = false; f.up = null; }
  f.done = true;
  b.turn = null;
  next(b);
  return true;
}
function next(b) {
  const o = other(b.side);
  if (ready(b, o).length) b.side = o;
  else if (!ready(b, b.side).length) b.phase = b.mission === 'portal' && b.round >= 2 ? 'portal' : 'rest';
  if (b.phase === 'rest') endRound(b);
}
/** Hold the portal: which side has more figures within Short of it (0, 1 or null for neither). */
export function portalHeld(b, side) {
  if (b.phase !== 'portal') return false;
  if (side === 0 || side === 1) b.score[side] += 1;
  endRound(b);
  return true;
}
function endRound(b) {
  if (b.round >= ROUNDS && decide(b) !== 'tie') { finish(b); return; }
  b.round += 1;
  b.orders = [false, false];
  for (const f of b.figs) f.done = false;
  b.phase = 'roll';
}

/** Whoever leads the mission now: 0, 1 or 'tie'. */
export function decide(b) {
  if (b.mission === 'breakout') return b.score[b.breaker] >= ESCAPES ? b.breaker : other(b.breaker);
  const s = b.mission === 'last' || b.mission === 'rescue' ? [beamed(b, 1), beamed(b, 0)] : b.score;
  return s[0] === s[1] ? 'tie' : s[0] > s[1] ? 0 : 1;
}
function finish(b, winner = null) {
  b.winner = winner ?? decide(b);
  b.phase = 'over';
  b.turn = null;
  b.shot = null;
}
/**
 * After figures leave the table: if a side has nobody left the battle is over, and the side still
 * standing gets what is left of the mission (the Sparks on the table, the rounds of the portal).
 */
function settle(b) {
  if (b.phase !== 'turn' || b.shot) return;
  if (b.turn && figOf(b, b.turn.f).out) b.turn = null;
  const left = [standing(b, 0).length, standing(b, 1).length];
  if (left[0] && left[1]) return;
  if (!left[0] && !left[1]) { finish(b); return; }
  const w = left[0] ? 0 : 1;
  if (b.mission === 'sparks') { b.score[w] = SPARKS - b.score[1 - w]; finish(b); return; }
  if (b.mission === 'portal') { b.score[w] += ROUNDS - Math.max(b.round, 2) + 1; finish(b, b.score[0] === b.score[1] ? w : null); return; }
  finish(b, w);
}

// ---------- Starboard: a clock and a referee for the chess board ----------

export function startStarboard(b, first = 0) { b.phase = 'turn'; b.side = first; b.quiet = 0; b.moves = 0; b.turn = null; }
/** The piece that moves or fires this turn. */
export function sbPick(b, id) {
  const f = figOf(b, id);
  if (b.phase !== 'turn' || !f || f.out || f.side !== b.side || b.turn?.took) return false;
  b.turn = { f: id, took: 0 };
  return true;
}
/** The piece up now took an enemy piece. */
export function sbTake(b, id) {
  const x = figOf(b, id);
  const f = b.turn && figOf(b, b.turn.f);
  if (b.phase !== 'turn' || !f || !x || x.out || x.side === b.side) return false;
  x.out = true;
  f.landed += 1;
  b.turn.took += 1;
  if (x.job === 'hero' || !standing(b, x.side).length) finish(b, f.side);
  return true;
}
/** The piece up now stands on the far row: a trooper ranks up, a hero is picked up and wins. */
export function sbFarRow(b) {
  const f = b.turn && figOf(b, b.turn.f);
  if (b.phase !== 'turn' || !f || f.rank) return false;
  if (f.job === 'hero') finish(b, f.side); else f.rank = true;
  return true;
}
/** The turn is over (it counts toward the quiet turns when nothing was taken). */
export function sbDone(b) {
  if (b.phase !== 'turn') return false;
  b.quiet = b.turn?.took ? 0 : b.quiet + 1;
  b.moves += 1;
  b.turn = null;
  if (b.quiet >= QUIET_TURNS) {
    const n = [standing(b, 0).length, standing(b, 1).length];
    finish(b, n[0] === n[1] ? 'tie' : n[0] > n[1] ? 0 : 1);
  } else b.side = other(b.side);
  return true;
}

// ---------- the figures' records (synced on the kid: kid.craft.fgames[<recipe>] and so on) ----------

export const RECORDS = ['fgames', 'fwins', 'fhits', 'fhome']; // store.js CRAFT_COUNTS: they only grow
const TITLES = [[20, 'Legend'], [10, 'Champion'], [6, 'Old hand'], [3, 'Regular'], [1, 'Recruit']];
/** A figure's record for a kid: { games, wins, hits, home, title }. */
export function recordOf(kid, recipeId) {
  const [games, wins, hits, home] = RECORDS.map((k) => Math.max(0, Math.floor(Number(kid?.craft?.[k]?.[recipeId]) || 0)));
  return { games, wins, hits, home, title: TITLES.find(([n]) => games >= n)?.[1] || '' };
}
/** The battle is over: its figures' records go on their kids. Returns the new titles: [{ kid, r, title }]. */
export function keepRecords(b, kids) {
  if (b.phase !== 'over' || b.kept) return [];
  b.kept = true;
  const titles = [];
  for (const f of b.figs) {
    const kid = kids.find((k) => k.id === b.sides[f.side].kid);
    if (!kid) continue;
    const was = recordOf(kid, f.r).title;
    kid.craft ||= {};
    for (const [key, n] of [['fgames', 1], ['fwins', b.winner === f.side ? 1 : 0], ['fhits', f.landed], ['fhome', f.out ? 1 : 0]]) {
      if (!n) continue;
      kid.craft[key] ||= {};
      kid.craft[key][f.r] = (Number(kid.craft[key][f.r]) || 0) + n;
    }
    const title = recordOf(kid, f.r).title;
    if (title !== was) titles.push({ kid: kid.id, r: f.r, title });
  }
  return titles;
}
/** The battle's star: the figure with the most hits that stuck, the winners' first. */
export function starOf(b) {
  return [...b.figs].sort((x, y) => y.landed - x.landed || (y.side === b.winner) - (x.side === b.winner) || x.out - y.out)[0] || null;
}
