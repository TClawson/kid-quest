// The battle screen's referee (battle.js): the rules of the two tabletop games (tablegames.js) as
// plain state and pure functions, no DOM. The kids move the real figures on the real table and roll
// real dice; the screen counts the hits and knows whose turn it is.
//
// - One battle is one plain object (it is kept in localStorage as JSON, and Undo is an older copy).
// - The kids tell how many of their dice were good enough (told): fire, useReroll, rollSaves, doJob
//   and rollFirst take that. Without it they roll from the battle's own seed: that is for the
//   computer playing itself (scripts/skirmish-sim.mjs) and the tests.
// - Portal Skirmish lies on a map of hexes (hexmap.js) that the screen knows, so it also knows who
//   stands where: range, cover and who holds a portal are worked out here, never asked. It never
//   shows it: the table is the game. How a move gets here (moveTo, putAt) is not this file's business:
//   taps today, a board that feels its figures one day.
//   A figure that is not on the map yet (or was beamed home) has at: null.
// - In Starboard two kids only tell the screen what was taken. Against the robot the screen knows the
//   whole board (starboard.js): each figure's square is in sq.
//
// A squad joins by having its six figures in tablegames.js SQUAD_JOBS (with its trait in TRAIT_FX
// and SQUAD_TRAITS, its hero and Specialist moves in SK_SQUAD): nothing here names a squad.

import { SQUAD_JOBS, GUNS, TRAIT_FX, SK_SQUAD, HERO_BOXES, HERO_GUNS, OWN_GUNS, HEAVY_MOVED, LINE_MOVED, SKIES, SB_ACROSS, perksOf } from './tablegames.js';
import { recipeById } from './craftrecipes.js';
import { layout, dealMap, distance, blocked, walk, homeRim, MIDDLE } from './hexmap.js';

export const ROUNDS = 5;
export const QUIET_TURNS = 30; // Starboard: this many turns in a row with nothing taken and nobody across end it
/** Missions by id, in die order (tablegames.js MISSIONS has their words). */
export const MISSION_IDS = ['sparks', 'portal', 'rescue', 'beacons', 'breakout', 'runaway'];
/** The points that win each mission before the last round. */
export const GOALS = { sparks: 3, portal: 3, rescue: 2, beacons: 7, breakout: 5, runaway: 3 };
/** A move goes this many hexes. */
export const STEP = 2;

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
/** n dice on the table, of which so many were good enough: sixes and ones say as much. */
const asTold = (n, good) => Array.from({ length: n }, (_, i) => (i < good ? 6 : 1));
const cast = (b, n, good = null) => (good === null ? dice(b, n) : asTold(n, good));

// ---------- a battle ----------

/** Which job a recipe does in its squad, or null. */
export function jobOf(recipeId) {
  const r = recipeById(recipeId);
  return Object.entries(SQUAD_JOBS[r?.squad] || {}).find(([, id]) => id === recipeId)?.[0] || null;
}
const squadOf = (f) => recipeById(f.r)?.squad;
const perkSet = (recipeId) => perksOf(recipeById(recipeId)).map((p) => p.mat);

/** What a figure counts for when the sides are matched: a Prism figure counts as two. */
export const weight = (recipeId) => (perkSet(recipeId).includes('prism') ? 2 : 1);
/** How uneven two lists of recipe ids are (0: matched; 1: a younger player's extra figure). */
export const mismatch = (a, b) => Math.abs(a.reduce((n, r) => n + weight(r), 0) - b.reduce((n, r) => n + weight(r), 0));

/**
 * A new battle. sides: two of { kid: id or null, name, squad, ai: '' or a level (skirmishai.js), figs: [{ r: recipe id, p: pose number, plain: a checker stands in for it (Starboard) }] }.
 */
export function newBattle(game, sides, seed) {
  const b = {
    v: 3, // 3: Portal Skirmish on hexes
    game,
    seed: seed | 0,
    phase: game === 'skirmish' ? 'mission' : 'ready',
    round: 1,
    side: 0,
    score: [0, 0],
    sides: sides.map((s) => ({ kid: s.kid || null, name: s.name, squad: s.squad, ...(s.ai ? { ai: s.ai } : {}) })), // ai: the computer player's level
    figs: sides.flatMap((s, side) => s.figs.map((f, i) => {
      const job = jobOf(f.r);
      return { id: `${side}${i}`, side, r: f.r, p: f.p || 0, job, hits: 0, max: job === 'hero' ? HERO_BOXES : 2, done: false, out: false, homes: 0, used: {}, landed: 0, ...(f.plain ? { plain: true } : {}) };
    })),
    turn: null, // the figure up now: { f, left, moved, shot, acts, orders }
    shot: null, // a shot being rolled
    orders: [false, false], // the Leader's extra action, once a round
    winner: null, // 0, 1 or 'tie'
  };
  if (game === 'skirmish') { for (const f of b.figs) f.at = null; newMap(b); }
  return b;
}
/** Another map, from the battle's own dice. */
export function newMap(b) { b.map = dealMap(() => { die(b); return ((b.seed >>> 8) % 65536) / 65536; }); }
/** The map worked out (hexmap.js layout). */
export const board = (b) => { let L = boards.get(b.map); if (!L) boards.set(b.map, L = layout(b.map)); return L; };
const boards = new WeakMap(); // a dealt map never changes: newMap() deals another object
const cellOf = (b, f) => (f.at ? board(b).cells[f.at] : null);
/** Who stands on a hex, or undefined. */
export const standsOn = (b, id) => b.figs.find((f) => f.at === id && !f.out && !f.away);
/** Whether a hex can't be entered or shot through: a rock, or a wall somebody keeps up. */
export const solid = (b, c) => c.kind === 'rock' || b.figs.some((f) => f.wall === c.id);
export const figOf = (b, id) => b.figs.find((f) => f.id === id) || null;
/** A side's figures still on the table. */
export const standing = (b, side) => b.figs.filter((f) => f.side === side && !f.out && !f.away);
/** How many of a side's figures are off the board (Starboard's score). */
export const beamed = (b, side) => b.figs.filter((f) => f.side === side && f.out).length;
const other = (side) => 1 - side;

// ---------- Portal Skirmish: the mission and the rounds ----------

/** Roll for the mission. Returns the die. */
export function rollMission(b) { const n = die(b); setMission(b, MISSION_IDS[n - 1]); return n; }
/** Choose the mission. */
export function setMission(b, id) {
  b.mission = id;
  delete b.beacons; delete b.spot; delete b.nextSpot; delete b.sparks; delete b.buddyAt;
  const gates = MIDDLE.map((p) => board(b).gates[p].id);
  if (id === 'beacons') b.beacons = [null, null, null];
  if (id === 'portal') b.spot = 1;
  if (id === 'sparks') b.sparks = gates; // each hex with a Spark on it (twice: two Sparks)
  if (id === 'rescue') b.buddyAt = gates[1];
}
/** The three gates in the middle column, top to bottom: the missions happen there. */
export const middleGates = (b) => MIDDLE.map((p) => board(b).gates[p]);
/** Two dice that differ (ties are rolled again). */
function rollOff(b) {
  let r;
  do r = dice(b, 2); while (r[0] === r[1]);
  return r;
}
/** The table is set: on to the first round's roll. */
export function startSkirmish(b) { b.phase = 'roll'; }

/** The dice a round starts with, in order: 'first' (each side one), 'spot' and 'next' (the runaway portal's gate now and next round), 'sky' (the portal weather). */
export function roundDice(b) {
  const away = b.mission === 'runaway';
  return ['first', ...(away && b.nextSpot == null ? ['spot'] : []), ...(away && b.round < ROUNDS ? ['next'] : []), ...(b.round > 1 ? ['sky'] : [])];
}
/** The gate a die says for the runaway portal: 0 top, 1 center, 2 bottom. */
export const gateOf = (n) => Math.floor((n - 1) / 2);
/** The round's roll for who goes first (and where the runaway portal jumps). told: what roundDice() asks for, first as the side that rolled higher. Returns the two dice. */
export function rollFirst(b, told = null) {
  b.first = told ? [told.first ? 1 : 2, told.first ? 2 : 1] : rollOff(b);
  b.side = b.first[0] > b.first[1] ? 0 : 1;
  if (b.mission === 'runaway') { // its gate now (0 top, 1 center, 2 bottom), and the one it jumps to next round
    const gate = (k) => gateOf(told?.[k] ?? die(b));
    b.spot = b.nextSpot ?? gate('spot');
    if (b.round < ROUNDS) b.nextSpot = gate('next'); else delete b.nextSpot;
  }
  if (b.round > 1) {
    b.skyDie = told?.sky ?? die(b);
    b.sky = SKIES[b.skyDie - 1][0];
    if (b.sky === 'mend') for (const f of b.figs) if (f.at && f.hits) f.hits -= 1;
  }
  b.phase = 'turn';
  return b.first;
}

/** How many hexes a move of a figure goes this round: a hero that carries something is slow. */
export const stepOf = (b, f) => (f.job === 'hero' && (f.sparks || b.buddy === f.id) ? 1 : STEP) + (b.sky === 'wind' ? 1 : 0);

/** The figures that can go now. */
export const ready = (b, side = b.side) => standing(b, side).filter((f) => !f.done);

/** A figure steps up: it gets its actions, and what it kept up since its last turn (dome, wall) ends. */
export function pick(b, id) {
  const f = figOf(b, id);
  if (b.phase !== 'turn' || !f || f.side !== b.side || f.done || f.out || f.away) return false;
  if (b.turn && busy(b)) return false;
  if (b.turn?.f === id) return true;
  b.turn = { f: id, left: f.job === 'hero' ? 3 : 2, moved: false, shot: false, acts: 0 };
  return true;
}
/** Whether the figure up now has already done something (so another can't be picked instead). */
export const busy = (b) => Boolean(b.turn && (b.turn.acts || b.turn.orders));

/** The first thing a figure does ends what it kept up since its last turn. */
function begin(b, f, cost = 1) {
  if (!b.turn.acts) down(f);
  b.turn.acts += 1;
  b.turn.left -= cost;
}
/** A figure's dome or wall goes away. */
function down(f) { f.up = null; delete f.wall; delete f.lift; delete f.door; }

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

/** A figure's job action: { name, words, kind, once, free, hex }, or null (only the hero and the Specialist have one). hex: it needs one (jobHexes). */
export function jobAction(f) {
  const own = SK_SQUAD[recipeById(f.r)?.squad]?.[f.job]?.[0];
  if (!own) return null;
  const [name, words, kind] = own;
  return { name, words, kind, once: f.job === 'hero', free: f.job === 'spec' || kind === 'run', hex: ['wall', 'wave', 'tunnel', 'lift', 'door', 'fire'].includes(kind) };
}
/** The hexes a wall, a wave or a tunnel can go to now. */
export function jobHexes(b) {
  const f = b.turn && figOf(b, b.turn.f);
  const j = f?.at && jobAction(f);
  if (!j?.hex) return [];
  const here = cellOf(b, f);
  if (j.kind === 'fire') return here.near.filter((c) => burned(b, f, c.id).length); // which way
  if (j.kind === 'lift') return standing(b, f.side).filter((x) => x.at && distance(cellOf(b, x), here) <= 2).map((x) => cellOf(b, x));
  const far = { wall: 1, wave: 2, tunnel: 3, door: 3 }[j.kind];
  return board(b).list.filter((c) => c !== here && distance(c, here) <= far && !solid(b, c) && !standsOn(b, c.id) && (j.kind === 'tunnel' || c.kind !== 'gate'));
}

/** Whether a figure may move on after its shot (the Wild Runners' trait). */
export const slips = (f) => Boolean(TRAIT_FX[squadOf(f)]?.slip);
/** Whether the figure up now is out of actions and still has that free move: 1 hex, once a turn. */
export function canSlip(b) {
  const f = b.turn && figOf(b, b.turn.f);
  return Boolean(f?.at && slips(f) && b.turn.left < 1 && b.turn.shot && !b.turn.slipped);
}
/** Why the figure up now can't do something ('' when it can). act: move, shoot, job. */
export function whyNot(b, act) {
  const t = b.turn;
  const f = t && figOf(b, t.f);
  if (!f) return 'Pick a figure';
  const j = act === 'job' ? jobAction(f) : null;
  if (t.left < 1 && !j?.free && !(act === 'move' && canSlip(b))) return 'No actions left';
  if (act === 'move') return reach(b).length ? '' : 'No way out';
  if (!f.at) return 'Move onto the map first';
  if (act === 'shoot') return t.shot ? 'One shot a turn' : targets(b).length ? '' : 'Nobody in range';
  if (!j) return 'No job action';
  if (j.free && t.job) return 'Once a turn';
  if (j.once && f.used.job) return 'Once a game';
  if (BLAST[j.kind] && !j.hex) return blasted(b, f).length ? '' : 'No enemy close enough';
  return !j.hex || jobHexes(b).length ? '' : { fire: 'Nobody in the way', lift: 'Nobody close enough' }[j.kind] || 'No room';
}
// the heroes' moves that hit everybody around: how many hexes away, the dice at each (a tunnel: where it comes up)
const BLAST = { tunnel: { far: 1, dice: 1 }, quake: { far: 1, dice: 2 }, lamp: { far: 2, dice: 1 }, fire: { far: 0, dice: 3 } };
/** Who a hero's quake or lamp reaches now. */
export function blasted(b, f) {
  const k = BLAST[jobAction(f)?.kind];
  const here = cellOf(b, f);
  return k && here ? b.figs.filter((y) => y !== f && y.at && !y.out && !y.away && y.side !== f.side && distance(here, cellOf(b, y)) <= k.far) : [];
}

/** Who a hero's line of fire reaches, the way of a hex next to it: 3 hexes, until a rock. */
export function burned(b, f, way) {
  const L = board(b); const a = cellOf(b, f); const to = L.cells[way]; const out = [];
  if (!a || !to) return out;
  for (let i = 1; i <= 3; i += 1) {
    const c = L.at.get(`${a.q + (to.q - a.q) * i},${a.r + (to.r - a.r) * i}`);
    if (!c || solid(b, c)) break;
    const x = standsOn(b, c.id);
    if (x && x.side !== f.side) out.push(x);
  }
  return out;
}

/** Where a figure can be after so many steps: [{ id, n }] (n steps), its own hex left out. Off the map it comes on at its own side. */
export function stepsFrom(b, f, steps) {
  const L = board(b);
  const block = new Set(b.figs.filter((x) => x.at && x.side !== f.side && !x.out && !x.away).map((x) => x.at));
  const open = (c) => !solid(b, c) && !block.has(c.id);
  const maker = b.figs.find((x) => x.door && x.side === f.side && x.at && !x.out); // the Glassbinder's doors join two hexes
  const ends = maker && [L.cells[maker.at], L.cells[maker.door]];
  const w = walk(f.at ? L.cells[f.at] : homeRim(L, f.side), steps, open, ends && ((c) => (c === ends[0] ? [ends[1]] : c === ends[1] ? [ends[0]] : [])));
  return [...w].filter(([c]) => c.id !== f.at && !standsOn(b, c.id)).map(([c, n]) => ({ id: c.id, n }));
}
/** Where the figure up now can move with one action. */
export const reach = (b) => stepsFrom(b, figOf(b, b.turn.f), canSlip(b) ? 1 : stepOf(b, figOf(b, b.turn.f)));
/** Why the figure up now can't be on a hex after one move: '' when it can, 'here', 'rock', 'wall', 'taken', 'edge' (it steps on at its own edge) or 'far'. */
export function whyNotThere(b, id) {
  const f = figOf(b, b.turn.f); const c = board(b).cells[id];
  if (f.at === id) return 'here';
  if (c.kind === 'rock') return 'rock';
  if (solid(b, c)) return 'wall';
  if (standsOn(b, id)) return 'taken';
  return reach(b).some((x) => x.id === id) ? '' : f.at ? 'far' : 'edge';
}
/**
 * Puts a figure where it really stands (a hex, or null for beside the map), whatever the screen thought:
 * no move, no action. Whoever the screen thought was there changes places with it. Returns that figure's id, '' for nobody, or null when nobody can stand there.
 */
export function putAt(b, id, at) {
  const f = figOf(b, id);
  if (!f || f.out || f.away || (at && solid(b, board(b).cells[at]))) return null;
  const x = at && standsOn(b, at);
  if (x === f) return '';
  if (x) x.at = f.at;
  f.at = at;
  return x ? x.id : '';
}
/** Move the figure up now to a hex. */
export function moveTo(b, id) {
  if (whyNot(b, 'move') || !reach(b).some((x) => x.id === id)) return false;
  const f = figOf(b, b.turn.f);
  const slip = canSlip(b);
  begin(b, f, slip ? 0 : 1);
  if (slip) b.turn.slipped = true;
  f.at = id;
  b.turn.moved = true;
  arrive(b, f);
  return true;
}
/** The dice a hero's big move needs (on or toward a hex): [{ id, dice, need, saveNeed }], one for each enemy it reaches. */
export function blastOf(b, hex = null) {
  const f = figOf(b, b.turn.f);
  const { kind } = jobAction(f) || {};
  if (!BLAST[kind]) return [];
  return (kind === 'fire' ? burned(b, f, hex) : blasted(b, kind === 'tunnel' ? { ...f, at: hex } : f))
    .map((x) => ({ id: x.id, dice: BLAST[kind].dice, need: hitNeed(f, 0, x), saveNeed: saveNeed(f, x, 0, false) }));
}
/** The job action (on a hex, when it needs one). told: for each of blastOf() { hits, saved }. Returns what happened: { kind, name, hits: [{ id, dice, need, saves, saveNeed, stuck, home }] }, or null. */
export function doJob(b, hex = null, told = null) {
  if (whyNot(b, 'job')) return null;
  const f = figOf(b, b.turn.f);
  const j = jobAction(f);
  if (j.hex && !jobHexes(b).some((c) => c.id === hex)) return null;
  const out = { kind: j.kind, name: j.name, hits: [] };
  const blast = blastOf(b, hex);
  begin(b, f, j.free ? 0 : 1);
  b.turn.job = true;
  if (j.once) f.used.job = true;
  if (['dome', 'wall', 'wave'].includes(j.kind)) { f.up = j.name; if (hex) f.wall = hex; return out; }
  if (j.kind === 'lift' || j.kind === 'door') { f.up = j.name; f[j.kind] = hex; return out; }
  if (j.kind === 'run') { b.turn.left += 1; return out; }
  if (j.kind === 'tunnel') { f.at = hex; b.turn.moved = true; }
  blast.forEach(({ id, dice: n, need, saveNeed: sn }, i) => {
    const d = cast(b, n, told && told[i].hits);
    const saves = cast(b, d.filter((v) => v >= need).length, told && told[i].saved);
    out.hits.push({ id, dice: d, need, saves, saveNeed: sn, ...land(b, f, figOf(b, id), saves.filter((v) => v < sn).length) });
  });
  if (j.kind === 'tunnel') arrive(b, f);
  settle(b);
  return out;
}

// ---------- shooting ----------

/** What a figure's gun (standing at a cell) makes of a target: { range, cover }, or null when it can't shoot it. */
export function sight(b, f, x, from = cellOf(b, f)) {
  const to = cellOf(b, x);
  if (!from || !to) return null;
  const range = distance(from, to) - 1;
  if (range < 0 || range > reachOf(f, b) || (!lifted(b, f, from) && blocked(board(b), from, to, (c) => solid(b, c)))) return null;
  return { range, cover: covered(b, x, to), wall: inWall(b, x, to) };
}
/** Whether a figure on a cell stands on the Seedkeeper's lifting tree. */
export const lifted = (b, f, c = cellOf(b, f)) => Boolean(c) && b.figs.some((y) => y.lift === c.id && y.side === f.side && !y.out);
/** Whether a trooper on a cell is in its squad's shield wall: a friend stands up to 2 hexes away. */
export const inWall = (b, x, c = cellOf(b, x)) => Boolean(c && x.job !== 'hero' && TRAIT_FX[squadOf(x)]?.wall
  && b.figs.some((y) => y.id !== x.id && y.side === x.side && y.at && !y.out && !y.away && distance(cellOf(b, y), c) <= 2));
/** Whether a figure standing on a cell is in cover: in a forest, or beside a friend's shield dome. */
export const covered = (b, x, c) => c.kind === 'forest'
  || b.figs.some((y) => y.up && !y.wall && !y.lift && !y.door && y.side === x.side && !y.out && y.at && (y === x || distance(cellOf(b, y), c) === 1));
/** Who the figure up now can shoot: [{ id, range, cover }]. */
export function targets(b) {
  const f = figOf(b, b.turn.f);
  return standing(b, other(f.side)).map((x) => ({ id: x.id, ...sight(b, f, x) })).filter((s) => s.range !== undefined);
}

/** The number a die needs to hit (x: the target, whose squad may be hard to hit). */
export function hitNeed(f, range, x = null) {
  const squad = recipeById(f.r)?.squad;
  let n = 3 + range;
  if (range === 2 && (f.job === 'sharp' || perkSet(f.r).includes('seaglass'))) n = 4;
  n -= TRAIT_FX[squad]?.hit || 0;
  if (x) n += TRAIT_FX[recipeById(x.r)?.squad]?.dodge || 0;
  return Math.max(2, Math.min(6, n));
}
/** The number the target's die needs to save. A hero is too big for cover, and a save trait is for troopers. wall: it is in a shield wall. */
export function saveNeed(f, x, range, cover, wall = false) {
  const hero = x.job === 'hero';
  const fx = (!hero && TRAIT_FX[recipeById(x.r)?.squad]) || {};
  const inCover = !hero && (cover || (range === 2 && perkSet(x.r).includes('vine'))) && f.job !== 'sharp';
  return Math.max(fx.saveBest || 2, 5 - (inCover ? 1 : 0) - (fx.save || 0) - (wall ? 1 : 0));
}
/** A figure's gun: its job's, or its own. */
const gunOf = (f) => { const { squad } = recipeById(f.r); return OWN_GUNS[squad]?.[f.job] || (f.job === 'hero' && HERO_GUNS[squad]) || GUNS[f.job]; };
/** How far a figure's gun reaches: 0 Short (1 hex), 1 Mid (2), 2 Long (3). */
export const reachOf = (f, b = null) => Math.min(gunOf(f).reach, b?.sky === 'fog' ? 1 : 2);
/** How many dice the figure up now shoots with (a Heavy that moved: fewer, a Line figure that moved: more). */
export const gunDice = (b, f = figOf(b, b.turn.f), moved = b.turn.moved) => gunOf(f).dice - (f.job === 'heavy' && moved ? HEAVY_MOVED : 0) + (f.job === 'line' && moved ? LINE_MOVED : 0) + (b.sky === 'surge' ? 1 : 0) + (lifted(b, f) && !(b.turn?.f === f.id && moved && !b.turn.moved) ? 1 : 0);

/** Why the figure up now can't shoot a target: '' when it can, 'off' (it is not on the map), 'far' or 'rock'. */
export function whyNoShot(b, id) {
  const f = figOf(b, b.turn.f); const x = figOf(b, id);
  if (!x.at) return 'off';
  if (sight(b, f, x)) return '';
  return distance(cellOf(b, f), cellOf(b, x)) - 1 > reachOf(f, b) ? 'far' : 'rock';
}
/** How many hexes away a figure is from the one up now. */
export const hexesTo = (b, id) => distance(cellOf(b, figOf(b, b.turn.f)), cellOf(b, figOf(b, id)));

/** Fire at a target: rolls the hit dice (hits: how many of them hit, when they were real). The shot then waits in b.shot, stage 'hit', for a reroll or goes on (rollSaves). */
export function fire(b, targetId, hits = null) {
  const x = figOf(b, targetId);
  const s = !whyNot(b, 'shoot') && targets(b).find((t) => t.id === targetId);
  if (!s) return null;
  const f = figOf(b, b.turn.f);
  const n = gunDice(b);
  begin(b, f);
  b.turn.shot = true;
  b.shot = {
    f: f.id, t: x.id, range: s.range, cover: s.cover, stage: 'hit',
    need: hitNeed(f, s.range, x), dice: cast(b, n, hits),
    saveNeed: saveNeed(f, x, s.range, s.cover, s.wall), saves: [],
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
/** Use it: Hot shot rolls every miss again, Veteran one die. good: how many of those were good this time. Returns the dice places rolled again. */
export function useReroll(b, good = null) {
  const r = reroll(b);
  if (!r) return [];
  const s = b.shot;
  const [list, need] = s.stage === 'hit' ? [s.dice, s.need] : [s.saves, s.saveNeed];
  let again = list.map((d, i) => (d < need ? i : -1)).filter((i) => i >= 0);
  if (r.kind === 'vet') again = again.slice(0, 1);
  cast(b, again.length, good).forEach((n, k) => { list[again[k]] = n; });
  figOf(b, r.id).used[r.kind] = r.kind === 'vet' ? b.round : true;
  return again;
}
/** The target rolls a save for each hit. saved: how many it saved, when the dice were real. */
export function rollSaves(b, saved = null) {
  if (b.shot?.stage !== 'hit') return [];
  b.shot.stage = 'save';
  b.shot.saves = cast(b, hitsOf(b.shot), saved);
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
  if (x.sparks) { b.sparks.push(x.at); x.dropped = 'spark'; }
  x.sparks = 0;
  if (b.buddy === x.id) { b.buddy = null; b.buddyAt = x.at; x.dropped = 'buddy'; }
  x.out = true;
  x.homes += 1;
  x.at = null;
  down(x);
}

/** The saves are done: the hits left stick, and the turn goes on. Returns { stuck, tough, home, saved }. */
export function finishShot(b) {
  const s = b.shot;
  if (!s || s.stage !== 'save') return null;
  const f = figOf(b, s.f); const x = figOf(b, s.t);
  const res = { saved: s.saves.length - missedSaves(s), ...land(b, f, x, missedSaves(s)) };
  b.shot = null;
  settle(b);
  return res;
}

// ---------- the mission's own moves ----------

/** A figure has come to a hex: it may have brought something home. */
function arrive(b, f) {
  if (!homeRim(board(b), f.side).some((c) => c.id === f.at)) return;
  if (f.sparks) { b.score[f.side] += 1; f.sparks = 0; b.sparks.push(middleGates(b)[1].id); if (b.score[f.side] >= GOALS.sparks) finish(b, f.side); }
  if (b.buddy === f.id) { b.score[f.side] += 1; b.buddy = null; b.buddyAt = middleGates(b)[1].id; if (b.score[f.side] >= GOALS.rescue) finish(b, f.side); }
}

/** What the figure up now can do for the mission, each an action: [{ id, name }]. */
export function missionMoves(b) {
  const f = b.turn && figOf(b, b.turn.f);
  if (!f?.at || b.shot || b.turn.left < 1) return [];
  if (b.mission === 'sparks' && !f.sparks && b.sparks.includes(f.at)) return [{ id: 'grab', name: 'Pick up the Spark' }];
  if (b.mission === 'rescue' && b.buddyAt === f.at) return [{ id: 'buddy', name: 'Take the robot buddy along' }];
  if (b.mission === 'beacons') { const i = middleGates(b).findIndex((c) => c.id === f.at); if (i >= 0 && b.beacons[i] !== f.side) return [{ id: 'beacon', name: 'Turn the beacon' }]; }
  if (b.mission === 'breakout' && homeRim(board(b), other(f.side)).some((c) => c.id === f.at)) return [{ id: 'escape', name: 'Run off the map' }];
  return [];
}

export function doMission(b, id) {
  if (!missionMoves(b).some((m) => m.id === id)) return false;
  const f = figOf(b, b.turn.f);
  begin(b, f);
  if (id === 'grab') { f.sparks = 1; b.sparks.splice(b.sparks.indexOf(f.at), 1); arrive(b, f); }
  else if (id === 'buddy') { b.buddy = f.id; b.buddyAt = null; arrive(b, f); }
  else if (id === 'beacon') b.beacons[middleGates(b).findIndex((c) => c.id === f.at)] = f.side;
  else if (id === 'escape') {
    f.away = true; f.done = true; f.at = null;
    b.score[f.side] += 1; // the round is finished before anybody wins
    b.turn = null;
    next(b);
  }
  return true;
}

/** Whether a figure standing on a cell keeps its side's beacon safe (nobody can turn it while somebody stands there). */
export const holds = (b, f, c) => b.mission === 'beacons' && middleGates(b).some((g, i) => g === c && b.beacons[i] === f.side);

// ---------- the turn goes round ----------

/** The figure up now is finished: the other side goes, or the round ends. */
export function endTurn(b) {
  if (b.phase !== 'turn' || !b.turn || b.shot) return false;
  const f = figOf(b, b.turn.f);
  if (!b.turn.acts) down(f);
  f.done = true;
  b.turn = null;
  next(b);
  return true;
}
function next(b) {
  const o = other(b.side);
  if (ready(b, o).length) b.side = o;
  else if (!ready(b, b.side).length) endRound(b);
}
/** The portal missions: how many figures each side has on the portal's big tile (a hero counts as two). */
export function portalCount(b) {
  const place = MIDDLE[b.spot];
  return [0, 1].map((s) => standing(b, s).reduce((n, f) => n + (cellOf(b, f)?.place === place ? (f.job === 'hero' ? 2 : 1) : 0), 0));
}
/** Who holds the portal now: 0, 1 or null. */
export function portalHeld(b) {
  if (b.spot == null) return null;
  const [x, y] = portalCount(b);
  return x === y ? null : x > y ? 0 : 1;
}
function endRound(b) {
  const held = portalHeld(b);
  if (held !== null) b.score[held] += 1;
  if (b.beacons) for (const s of b.beacons) if (s !== null) b.score[s] += 1;
  const w = decide(b);
  if (w !== 'tie' && (b.round >= ROUNDS || b.score[w] >= GOALS[b.mission])) { finish(b, w); return; }
  b.round += 1;
  b.orders = [false, false];
  b.back = []; // who comes back now, on its own edge and as good as new
  for (const f of b.figs) {
    f.done = false;
    if (!f.out && !f.away) continue;
    b.back.push(f.id);
    if (f.out) f.hits = 0;
    f.out = false; f.away = false;
  }
  b.phase = 'roll';
}

/** Whoever leads the mission now: 0, 1 or 'tie'. */
export const decide = (b) => (b.score[0] === b.score[1] ? 'tie' : b.score[0] > b.score[1] ? 0 : 1);
function finish(b, winner = null) {
  b.winner = winner ?? decide(b);
  b.phase = 'over';
  b.turn = null;
  b.shot = null;
}
/** After figures leave the table. A side with nobody left waits: its figures are back next round. */
function settle(b) {
  if (b.phase === 'turn' && !b.shot && b.turn && figOf(b, b.turn.f).out) b.turn = null;
}

// ---------- Starboard: a clock and a referee for the chess board ----------

export function startStarboard(b, first = 0) { b.phase = 'turn'; b.side = first; b.quiet = 0; b.moves = 0; b.turn = null; }
/** The piece that moves or fires this turn. */
export function sbPick(b, id) {
  const f = figOf(b, id);
  if (b.phase !== 'turn' || !f || f.out || f.away || f.side !== b.side || b.turn?.took) return false;
  b.turn = { f: id, took: 0 };
  return true;
}
/** The piece up now took an enemy piece. */
export function sbTake(b, id) {
  const x = figOf(b, id);
  const f = b.turn && figOf(b, b.turn.f);
  if (b.phase !== 'turn' || !f || !x || x.out || x.away || x.side === b.side) return false;
  x.out = true;
  f.landed += 1;
  b.turn.took += 1;
  if (x.job === 'hero') finish(b, f.side);
  return true;
}
/** The piece up now got to the far row: the rescue ship picks it up. A hero wins there, and so do SB_ACROSS troopers. */
export function sbAcross(b) {
  const f = b.turn && figOf(b, b.turn.f);
  if (b.phase !== 'turn' || !f || f.away) return false;
  b.turn.took += 1; // something happened: the quiet turns start again
  if (f.job === 'hero') { finish(b, f.side); return true; }
  f.away = true;
  if (acrossOf(b, f.side) >= SB_ACROSS) finish(b, f.side);
  return true;
}
/** How many of a side's troopers got across. */
export const acrossOf = (b, side) => b.figs.filter((f) => f.side === side && f.away).length;
/** The turn is over (it counts toward the quiet turns when nothing was taken and nobody got across). */
export function sbDone(b) {
  if (b.phase !== 'turn') return false;
  b.quiet = b.turn?.took ? 0 : b.quiet + 1;
  b.moves += 1;
  b.turn = null;
  b.side = other(b.side);
  if (b.quiet < QUIET_TURNS) return true;
  const d = beamed(b, 1) - beamed(b, 0);
  if (d) finish(b, d > 0 ? 0 : 1);
  else if (b.craters) { // the screen knows the board
    const [x, y] = [0, 1].map((s) => { const q = b.figs.find((f) => f.side === s && f.job === 'hero').sq >> 3; return s ? 7 - q : q; });
    finish(b, x === y ? 'tie' : x > y ? 0 : 1);
  } else b.phase = 'ahead'; // it has to ask whose hero is farther ahead
  return true;
}
/** The kids' answer: the side whose hero is farther ahead wins, or 'tie'. */
export function sbAhead(b, who) { if (b.phase !== 'ahead') return false; finish(b, who); return true; }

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
    if (!kid || f.plain) continue;
    const was = recordOf(kid, f.r).title;
    kid.craft ||= {};
    for (const [key, n] of [['fgames', 1], ['fwins', b.winner === f.side ? 1 : 0], ['fhits', f.landed], ['fhome', f.homes || (f.out ? 1 : 0)]]) {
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
  return b.figs.filter((f) => !f.plain).sort((x, y) => y.landed - x.landed || (y.side === b.winner) - (x.side === b.winner) || x.out - y.out)[0] || null;
}
