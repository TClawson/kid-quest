// A computer player for Portal Skirmish: it looks at the battle (battlerules.js) and says the next
// thing one of its figures does. The battle screen turns that into an order for the kid who moves the
// real figure ("Heavy to C4, then it shoots the Rifleman"); the balance check (scripts/skirmish-sim.mjs)
// lets it play itself thousands of times.
//
// nextStep(b, level, rnd) reads only the battle, so it can be asked again after every roll, an Undo or
// a restart. It never sees the dice to come.

import * as R from './battlerules.js';
import { distance, walk, homeRim, MIDDLE } from './hexmap.js';

/** How each level plays: what it cares about, how careful it is, and how often it just does something else. */
export const LEVELS = {
  easy: { goal: 0.8, hurt: 0.5, home: 0.5, safe: 0, slip: 1.9 },
  normal: { goal: 1.2, hurt: 0.5, home: 0.8, safe: 0.3, slip: 1, ahead: 0.3 },
  hard: { goal: 1.6, hurt: 0.6, home: 0.9, safe: 0.3, slip: 0.01, ahead: 0.8, beacons: { safe: 0 } }, // in Beacons a bold player does better
};

// ---------- the map as steps to walk ----------

const fields = new WeakMap();
/** Steps from every hex to the nearest of some hexes, past rocks (figures don't count): Map cell to steps. */
function field(L, ids) {
  if (!fields.has(L)) fields.set(L, new Map());
  const mine = fields.get(L);
  const k = ids.join();
  if (!mine.has(k)) {
    const out = new Map();
    for (const id of ids) for (const [c, n] of walk(L.cells[id], 40, (d) => d.kind !== 'rock')) if (!(out.get(c) <= n)) out.set(c, n);
    mine.set(k, out);
  }
  return mine.get(k);
}
const rimIds = (L, side) => homeRim(L, side).map((c) => c.id);

// ---------- what a place is worth ----------

const chance = (need) => Math.max(0, 7 - need) / 6;
/** The odds that one of f's dice at x sticks. */
const sticks = (f, x, range, cover, wall = false) => chance(R.hitNeed(f, range, x)) * (1 - chance(R.saveNeed(f, x, range, cover, wall)));
const choose = (n, k) => { let r = 1; for (let i = 0; i < k; i += 1) r = (r * (n - i)) / (i + 1); return r; };
const atLeast = (n, k, p) => { let s = 0; for (let i = k; i <= n; i += 1) s += choose(n, i) * p ** i * (1 - p) ** (n - i); return s; };

/** How much the mission wants a figure to stand on a cell (about 0 to 2). */
function goalAt(b, f, c, L, ahead = 0) {
  const near = (ids, reach = 9) => { const n = ids.length ? field(L, ids).get(c) : undefined; return n === undefined ? 0 : Math.max(0, 1 - n / reach); };
  const friends = R.standing(b, f.side).filter((x) => x !== f && x.at);
  const closer = (id) => { const F = field(L, [id]); return friends.filter((x) => !x.sparks && F.get(L.cells[x.at]) < F.get(c)).length; };
  const foes = R.standing(b, 1 - f.side).filter((x) => x.at);
  const chase = () => foes.reduce((m, x) => Math.max(m, near([x.at], 8)), 0);
  if (b.spot != null) {
    const place = MIDDLE[b.spot];
    const on = (list) => list.reduce((n, x) => n + (L.cells[x.at].place === place ? (x.job === 'hero' ? 2 : 1) : 0), 0);
    const lead = on(friends) - on(foes);
    const w = lead > 2 ? 0.45 : 1; // enough there already
    const now = c.place === place ? 1.5 * w : near([L.gates[place].id]) * w;
    // where the runaway portal goes next: worth being on the way there already, most of all when the side doesn't need the figure here
    return b.nextSpot == null || !ahead ? now : now + ahead * (lead > 2 ? 2 : 1) * near([L.gates[MIDDLE[b.nextSpot]].id]);
  }
  if (b.mission === 'sparks' || b.mission === 'rescue') {
    if (f.sparks || b.buddy === f.id) return 1.2 + 1.2 * near(rimIds(L, f.side));
    const lying = b.mission === 'sparks' ? b.sparks : [b.buddyAt].filter(Boolean);
    const thief = foes.find((x) => x.sparks || b.buddy === x.id);
    const own = friends.find((x) => x.sparks || b.buddy === x.id);
    return Math.max(0, ...lying.map((id) => near([id]) / (1 + 0.5 * closer(id))), thief ? 0.9 * near([thief.at]) : 0, own ? 0.35 * near([own.at]) : 0);
  }
  if (b.mission === 'beacons') {
    const want = R.middleGates(b).filter((g, i) => b.beacons[i] !== f.side);
    if (!want.length) return 0.6 * Math.max(...R.middleGates(b).map((g) => near([g.id])));
    return Math.max(...want.map((g) => near([g.id]) / (1 + 0.5 * closer(g.id))));
  }
  if (b.mission === 'breakout') return Math.max(1.4 * near(rimIds(L, 1 - f.side), 10), 0.3 * chase());
  return chase();
}
/** What doing the mission's thing is worth. */
const MOVE_WORTH = { grab: 1.3, buddy: 1.6, beacon: 1.4, escape: 2.2 };

/** How much a figure on a cell is likely to be hurt before its next turn (1: sent home). */
function danger(b, f, c, L) {
  let t = 0;
  for (const x of R.standing(b, 1 - f.side)) {
    if (!x.at) continue;
    const d = distance(L.cells[x.at], c);
    const reach = R.reachOf(x, b) + 1;
    if (d > reach + R.stepOf(b, x)) continue;
    const now = R.sight(b, x, { ...f, at: c.id });
    const range = now ? now.range : Math.min(R.reachOf(x, b), Math.max(0, d - 1));
    const dice = R.gunDice(b, x, !now);
    t += (now ? 1 : 0.4) * dice * sticks(x, f, range, R.covered(b, f, c), R.inWall(b, f, c)) * (x.done ? 0.6 : 1);
  }
  return Math.min(1.4, t / (f.max - f.hits)) * (f.job === 'hero' ? 1.6 : 1) * (f.sparks || b.buddy === f.id ? 1.5 : 1);
}

/** The best shot from a cell: { id, v }, or null. */
function bestShot(b, f, c, moved, w) {
  if (b.turn?.f === f.id && b.turn.shot) return null;
  const n = R.gunDice(b, f, moved);
  let best = null;
  for (const x of R.standing(b, 1 - f.side)) {
    const s = x.at && R.sight(b, f, x, c);
    if (!s) continue;
    const p = sticks(f, x, s.range, s.cover, s.wall);
    const need = x.max - x.hits;
    const v = w.hurt * Math.min(need, n * p) * 0.6 + w.home * atLeast(n, need, p) * (x.job === 'hero' ? 1.6 : 1) * (x.sparks || b.buddy === x.id ? 2.4 : 1) * (x.done ? 1 : 1.2) + 0.05;
    if (!best || v > best.v) best = { id: x.id, v };
  }
  return best;
}

/** The best thing a figure can do with the actions it has: { v, step }. */
function plan(b, f, left, w, rnd, deep = false) {
  const L = R.board(b);
  const here = f.at ? L.cells[f.at] : null;
  const moved = b.turn?.f === f.id && b.turn.moved;
  const slip = () => (rnd() - 0.5) * w.slip;
  const step1 = R.stepOf(b, f);
  let best = { v: -9, step: null };
  const offer = (v, step) => { const u = v + slip(); if (u > best.v) best = { v: u, step }; };
  const stand = (c) => w.goal * 0.9 * goalAt(b, f, c, L, w.ahead) - w.safe * danger(b, f, c, L);
  const carries = f.sparks || b.buddy === f.id;
  const bring = (c) => (carries && homeRim(L, f.side).includes(c) ? w.goal * 2.5 : 0);
  const mayslip = R.slips(f) && !(b.turn?.f === f.id && b.turn.slipped);
  // where it stands in the end: after a shot a Wild Runner slips on to the best hex next door
  const worth = (c, shot = false) => (shot && mayslip && !R.holds(b, f, c) ? Math.max(...[c, ...c.near.filter((d) => d.kind !== 'rock' && !b.figs.some((x) => x.at === d.id && !x.out))].map((d) => stand(d) + bring(d))) : stand(c) + bring(c));
  const s0 = here && left > 0 ? bestShot(b, f, here, moved, w) : null;
  const does = (c) => { // the mission's thing on a cell
    const g = R.middleGates(b);
    if (b.mission === 'sparks' && !f.sparks && b.sparks.includes(c.id)) return 'grab';
    if (b.mission === 'rescue' && b.buddyAt === c.id) return 'buddy';
    if (b.mission === 'beacons' && g.some((x, i) => x === c && b.beacons[i] !== f.side)) return 'beacon';
    return b.mission === 'breakout' && c.rim && homeRim(L, 1 - f.side).includes(c) ? 'escape' : null;
  };
  const places = [...(here ? [{ c: here, m: 0 }] : []), ...(left > 0 ? R.stepsFrom(b, f, left * step1).map((x) => ({ c: L.cells[x.id], m: Math.ceil(x.n / step1) })) : [])];
  const near = left > 0 ? R.stepsFrom(b, f, step1) : [];
  for (const { c, m } of places) {
    const rest = left - m;
    let v = worth(c);
    const thing = rest > 0 ? does(c) : null;
    if (thing) v += w.goal * MOVE_WORTH[thing];
    const spare = rest - (thing ? 1 : 0);
    // shoot from here first, or from there after the walk
    const s1 = m && spare > 0 && thing !== 'escape' ? bestShot(b, f, c, true, w) : null;
    const first = s0 && spare > 0 && (!s1 || s0.v >= s1.v);
    const shot = first ? s0 : s1;
    const up = b.turn?.f === f.id ? b.turn : {};
    if (thing !== 'escape' && (shot || up.shot)) v += (shot?.v || 0) + worth(c, true) - worth(c);
    let step;
    if (first) step = { do: 'fire', at: s0.id };
    else if (m) {
      // on the way: the hex of one move that still gets there, the safest
      const via = m === 1 ? c : near.map((x) => L.cells[x.id]).filter((x) => (field(L, [c.id]).get(x) ?? 99) <= (m - 1) * step1).sort((x, y) => danger(b, f, x, L) - danger(b, f, y, L))[0];
      step = via ? { do: 'move', to: via.id } : null;
    } else if (thing) step = { do: 'mission', id: thing };
    if (m === 0 && !step) step = { do: 'end' };
    if (step) offer(v, step);
  }
  // a hero's one big move
  const j = R.jobAction(f);
  if (j?.once && here && left > 0 && !f.used.job) {
    const base = worth(here) + (left > 1 && s0 ? s0.v : 0);
    const hit = R.blasted(b, f);
    if (j.kind === 'fire') for (const c of here.near) { const hot = R.burned(b, f, c.id); if (hot.length) offer(base + 0.6 * hot.reduce((n, x) => n + 3 * sticks(f, x, 0, false), 0) - 0.3, { do: 'job', hex: c.id }); }
    if (j.kind === 'run' && b.turn?.f === f.id && !deep) { const more = plan(b, f, left + 2, w, rnd, true); if (more.v - best.v > 0.9) offer(more.v, { do: 'job' }); }
    if (!['tunnel', 'fire', 'run'].includes(j.kind) && hit.length) offer(base + 0.6 * hit.reduce((n, x) => n + (j.kind === 'quake' ? 2 : 1) * sticks(f, x, 0, false), 0) - 0.3, { do: 'job' });
    if (j.kind === 'tunnel' && b.turn?.f === f.id) for (const c of R.jobHexes(b)) offer(worth(c) + (left > 1 ? bestShot(b, f, c, true, w)?.v || 0 : 0) + 0.45 * R.blasted(b, { ...f, at: c.id }).reduce((n, x) => n + sticks(f, x, 0, false), 0) - 0.35, { do: 'job', hex: c.id });
  }
  return best;
}

/** A Specialist's free job, once everything else is done: the dome, or the hex where a wall helps its side most; null when none helps. */
function freeJob(b, f, w) {
  if (R.whyNot(b, 'job') || !R.jobAction(f).free) return null;
  const L = R.board(b);
  const pals = R.standing(b, f.side).filter((x) => x.at);
  if (R.jobAction(f).kind === 'dome') return pals.some((x) => distance(L.cells[x.at], L.cells[f.at]) <= 1 && L.cells[x.at].kind !== 'forest') ? { do: 'job' } : null;
  const kind = R.jobAction(f).kind;
  if (kind === 'lift') { // under whoever shoots next, best with somebody in range from up there
    let best = null;
    for (const x of pals) {
      if (x === f || !R.jobHexes(b).some((c) => c.id === x.at)) continue;
      const c = L.cells[x.at]; f.lift = c.id;
      const v = (bestShot(b, x, c, false, w)?.v || 0) * (x.done ? 0.35 : 1);
      delete f.lift;
      if (v > (best?.v ?? 0.1)) best = { v, id: c.id };
    }
    return best && { do: 'job', hex: best.id };
  }
  if (kind === 'door') { // where it carries friends that still go this round
    const go = pals.filter((x) => x !== f && !x.done);
    if (!go.length) return null;
    const step = (x) => R.stepOf(b, x) * (x.job === 'hero' ? 3 : 2);
    const gain = () => go.reduce((n, x) => n + Math.max(...R.stepsFrom(b, x, step(x)).map((s) => goalAt(b, x, L.cells[s.id], L, w.ahead)), goalAt(b, x, L.cells[x.at], L, w.ahead)), 0);
    const now = gain();
    let best = null;
    for (const c of R.jobHexes(b)) { f.door = c.id; const d = gain() - now; delete f.door; if (d > (best?.d ?? 0.08)) best = { d, id: c.id }; }
    return best && { do: 'job', hex: best.id };
  }
  const all = () => pals.reduce((n, x) => n + danger(b, x, L.cells[x.at], L), 0);
  const was = f.wall; delete f.wall;
  const now = all();
  let best = null;
  for (const c of R.jobHexes(b)) { f.wall = c.id; const d = now - all(); if (d > (best?.d ?? 0.12)) best = { d, id: c.id }; delete f.wall; }
  if (was) f.wall = was;
  return best && { do: 'job', hex: best.id };
}

/**
 * The next thing the side to move does: { f: figure id, do: 'move' (to), 'fire' (at), 'job' (hex),
 * 'mission' (id), 'order' (the Leader's extra action) or 'end' }. When nobody is up it also chooses the figure (R.pick it first).
 */
export function nextStep(b, level = 'normal', rnd = Math.random) {
  const how = LEVELS[level] || level;
  const w = { ...how, ...how[b.mission] };
  if (b.phase !== 'turn' || b.shot) return null;
  if (b.turn) {
    const f = R.figOf(b, b.turn.f);
    // out of actions: the Leader's order, when there is something left to do with it
    if (b.turn.left < 1 && R.canOrder(b) && plan(b, f, 1, w, rnd).step?.do !== 'end') return { f: f.id, do: 'order' };
    if (R.canSlip(b) && !R.holds(b, f, R.board(b).cells[f.at])) {
      const L = R.board(b); const at = L.cells[f.at];
      const good = (c) => w.goal * 0.9 * goalAt(b, f, c, L, w.ahead) - w.safe * danger(b, f, c, L) + ((f.sparks || b.buddy === f.id) && homeRim(L, f.side).includes(c) ? w.goal * 2.5 : 0) + (rnd() - 0.5) * w.slip * 0.3;
      const to = R.reach(b).map((x) => ({ id: x.id, v: good(L.cells[x.id]) })).sort((x, y) => y.v - x.v)[0];
      if (to && to.v > good(at) + 0.02) return { f: f.id, do: 'move', to: to.id };
    }
    const s = b.turn.left > 0 ? plan(b, f, b.turn.left, w, rnd).step || { do: 'end' } : { do: 'end' };
    return { f: f.id, ...(s.do === 'end' ? freeJob(b, f, w) || s : s) };
  }
  // the figure that gains most by going now
  let best = null;
  for (const f of R.ready(b)) {
    const left = f.job === 'hero' ? 3 : 2;
    const p = plan(b, f, left, w, rnd);
    const L = R.board(b);
    const stay = f.at ? w.goal * 0.9 * goalAt(b, f, L.cells[f.at], L, w.ahead) - w.safe * danger(b, f, L.cells[f.at], L) : 0;
    const v = p.v - stay * 0.8;
    if (!best || v > best.v) best = { v, f, step: p.step };
  }
  return best && { f: best.f.id, ...(best.step || { do: 'end' }) };
}

/** Does a step in the battle. A shot is left waiting in b.shot. Returns whether it could. */
export function doStep(b, s) {
  if (b.turn?.f !== s.f && !R.pick(b, s.f)) return false;
  if (s.do === 'move') return R.moveTo(b, s.to);
  if (s.do === 'fire') return Boolean(R.fire(b, s.at));
  if (s.do === 'job') return Boolean(R.doJob(b, s.hex || null));
  if (s.do === 'mission') return R.doMission(b, s.id);
  if (s.do === 'order') return R.giveOrder(b);
  return R.endTurn(b);
}

/**
 * nextStep for the battle screen: its slips come from the battle itself, so drawing the screen again,
 * a restart or an Undo gives the same order again. They don't touch the battle's dice.
 */
export function robotStep(b, level) {
  let n = 2166136261;
  for (const ch of JSON.stringify([b.seed, b.round, b.turn, b.score, b.figs.map((f) => [f.at, f.hits, f.done])])) n = Math.imul(n ^ ch.charCodeAt(0), 16777619);
  const rnd = () => { n = (n + 0x6D2B79F5) | 0; let t = Math.imul(n ^ (n >>> 15), n | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return nextStep(b, level, rnd);
}
