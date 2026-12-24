// The battle screen's referee (js/battlerules.js): the numbers match the printed cards, the rules
// hold in single cases, and thousands of random battles always come to a proper end.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/battlerules.js';
import { homeRim, distance } from '../js/hexmap.js';
import { SQUAD_JOBS, SK_JOBS, GUNS, SQUAD_TRAITS, TRAIT_FX, KIT_SQUADS, JOBS, MISSIONS, HERO_GUNS, SKIES, figureCard } from '../js/tablegames.js';

const squad = (sq, jobs = JOBS) => jobs.map((j) => ({ r: SQUAD_JOBS[sq][j], p: 0 }));
const battle = (mission = 'portal', seed = 7, jobs = JOBS, squads = ['rangers', 'ember']) => {
  const b = R.newBattle('skirmish', squads.map((sq, i) => ({ kid: 'ab'[i], name: ['Ava', 'Ben'][i], squad: sq, figs: squad(sq, jobs) })), seed);
  // always the same map: A to G in order, none turned, so A left up, D in the center, G right down
  b.map = { t: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], r: [0, 0, 0, 0, 0, 0, 0] };
  R.setMission(b, mission); R.startSkirmish(b); R.rollFirst(b);
  return b;
};
const by = (b, side, job) => b.figs.find((f) => f.side === side && f.job === job);
/** Side goes now, with this figure up (standing on a hex). */
const up = (b, side, job, at) => { b.side = side; b.turn = null; b.phase = 'turn'; const f = by(b, side, job); f.done = false; if (at) f.at = at; assert.ok(R.pick(b, f.id)); return f; };
const put = (b, side, job, at) => { const f = by(b, side, job); f.at = at; return f; };
/** Rolls the shot as told: the hit dice, then the saves. */
const roll = (b, dice, saves = []) => { b.shot.dice = dice; R.rollSaves(b); b.shot.saves = saves; return R.finishShot(b); };
/** Everybody left this round has gone. */
const endRound = (b) => {
  for (const f of b.figs) if (!f.out && !f.away) f.done = true;
  const f = R.standing(b, b.side)[0] || R.standing(b, 1 - b.side)[0];
  b.side = f.side; f.done = false; b.turn = null; R.pick(b, f.id); R.endTurn(b);
};

test('the guns, traits and goals as numbers say what the printed cards say', () => {
  for (const sq of KIT_SQUADS) assert.ok(figureCard(sq, 'hero').includes(`${HERO_GUNS[sq].dice} dice · up to ${HERO_GUNS[sq].reach + 1} hex`), `${sq}: its hero's own gun`);
  assert.equal(new Set(KIT_SQUADS.map((sq) => JSON.stringify(HERO_GUNS[sq]))).size, KIT_SQUADS.length, 'no two heroes alike');
  for (const j of JOBS.slice(1)) {
    const [, n, reach] = SK_JOBS[j].gun.match(/^(\d) dice · up to (\d) hexes$/);
    assert.equal(GUNS[j].dice, Number(n), j);
    assert.equal(GUNS[j].reach + 1, Number(reach), j);
  }
  for (const sq of KIT_SQUADS) assert.ok(SQUAD_TRAITS[sq] && TRAIT_FX[sq], `${sq} has its trait in words and in numbers`);
  MISSIONS.forEach((m, i) => { const goal = R.GOALS[R.MISSION_IDS[i]]; if (goal > 1) assert.match(m[2], new RegExp(`First to ${goal}\\b`), m[0]); });
});

test('what a die needs to hit and to save', () => {
  const b = battle();
  const need = (s, j, range) => R.hitNeed(by(b, s, j), range);
  assert.deepEqual([0, 1, 2].map((r) => need(0, 'line', r)), [2, 3, 4], 'Ray guns: one easier');
  assert.deepEqual([0, 1, 2].map((r) => need(1, 'line', r)), [3, 4, 5]);
  assert.equal(need(1, 'sharp', 2), 4, 'Long eye');
  assert.equal(need(0, 'sharp', 2), 3, 'Long eye with Ray guns');
  const save = (f, x, ...a) => R.saveNeed(by(b, ...f), by(b, ...x), ...a);
  assert.equal(save([1, 'line'], [0, 'line'], 1, false), 5);
  assert.equal(save([1, 'line'], [0, 'line'], 1, true), 4, 'in forest');
  assert.equal(save([0, 'line'], [1, 'line'], 1, false), 4, 'Rock armor');
  assert.equal(save([0, 'line'], [1, 'line'], 1, true), 3);
  assert.equal(save([0, 'line'], [1, 'hero'], 1, true), 5, 'a hero: no cover, and no Rock armor');
  assert.equal(save([1, 'sharp'], [0, 'line'], 1, true), 5, 'forest never helps against a Sharpshooter');
  const t = battle('portal', 3, JOBS, ['tide', 'ember']);
  assert.deepEqual([0, 1, 2].map((r) => R.hitNeed(by(t, 1, 'line'), r, by(t, 0, 'line'))), [4, 5, 6], 'Sea fog: one worse');
  assert.deepEqual([0, 1, 2].map((r) => R.hitNeed(by(t, 0, 'line'), r, by(t, 1, 'line'))), [3, 4, 5], 'its own shots are plain');
});

test('figures step on at their own outside edge and walk two hexes, round rocks and enemies', () => {
  const b = battle();
  const L = R.board(b);
  const f = up(b, 0, 'line');
  assert.equal(f.at, null);
  assert.deepEqual([R.whyNot(b, 'move'), R.whyNot(b, 'shoot')], ['', 'Move onto the map first']);
  const rim = homeRim(L, 0).map((c) => c.id);
  const on = R.reach(b);
  assert.ok(on.filter((x) => x.n === 1).every((x) => rim.includes(x.id)), 'the first hex is on the rim of its home');
  assert.ok(on.every((x) => L.cells[x.id].kind !== 'rock'));
  assert.ok(!R.moveTo(b, 'D1'), 'not right into the center');
  assert.ok(R.moveTo(b, on[0].id)); assert.equal(b.turn.left, 1);
  up(b, 0, 'line', 'D1');
  const all = R.reach(b).map((x) => x.id);
  assert.ok(!all.includes('D6') && !all.includes('D1'), 'a rock, and where it stands');
  put(b, 0, 'leader', 'D2'); assert.ok(!R.reach(b).some((x) => x.id === 'D2'), 'one figure to a hex');
  const before = R.reach(b).length;
  for (const [j, at] of [['line', 'D3'], ['heavy', 'D4'], ['sharp', 'D5']]) put(b, 1, j, at);
  assert.ok(R.reach(b).length < before, 'enemies are in the way');
  for (const x of R.reach(b)) assert.ok(!['D3', 'D4', 'D5'].includes(x.id));
});

test('two actions, three for a hero; one shot a turn; the Leader gives one more', () => {
  const b = battle();
  up(b, 0, 'hero', 'A1'); assert.equal(b.turn.left, 3);
  up(b, 0, 'line', 'A3'); assert.equal(b.turn.left, 2);
  put(b, 1, 'line', 'D1');
  assert.ok(R.giveOrder(b)); assert.equal(b.turn.left, 3);
  assert.ok(!R.canOrder(b), 'once a round');
  up(b, 0, 'heavy', 'D2');
  assert.equal(R.gunDice(b), 4);
  assert.ok(R.moveTo(b, 'D7'));
  assert.deepEqual([R.whyNot(b, 'shoot'), R.gunDice(b)], ['', 2], 'it may shoot, with two dice fewer');
  assert.ok(!R.pick(b, by(b, 0, 'line').id), 'no swapping after an action');
  assert.ok(R.fire(b, by(b, 1, 'line').id)); roll(b, [1, 1]);
  assert.equal(R.whyNot(b, 'shoot'), 'No actions left');
  up(b, 0, 'line', 'A1'); assert.equal(R.gunDice(b), 3); R.moveTo(b, R.reach(b)[0].id); assert.equal(R.gunDice(b), 4, 'Charge');
  up(b, 0, 'sharp', 'D3'); R.fire(b, by(b, 1, 'line').id); roll(b, [1, 1, 1]);
  assert.equal(R.whyNot(b, 'shoot'), 'One shot a turn');
});

test('who can be shot: the hexes are counted, rocks and walls block, forest and figures do not', () => {
  const b = battle();
  const L = R.board(b);
  const f = up(b, 0, 'line', 'D1');
  const x = by(b, 1, 'line');
  for (const c of L.list) {
    if (c.id === 'D1' || c.kind === 'rock') continue;
    x.at = c.id;
    const s = R.sight(b, f, x);
    const d = distance(L.cells.D1, c);
    if (d > 3) assert.equal(s, null, c.id);
    if (s) assert.deepEqual([s.range, s.cover], [d - 1, c.kind === 'forest'], c.id);
  }
  // straight through the rock D6 there is no shot; the other way there is one
  const [rock, d1] = [L.cells.D6, L.cells.D1];
  const past = (c) => L.list.find((y) => y.q === d1.q + 2 * (c.q - d1.q) && y.r === d1.r + 2 * (c.r - d1.r));
  x.at = past(rock).id; assert.equal(R.sight(b, f, x), null);
  const forest = L.cells.D2;
  assert.equal(forest.kind, 'forest');
  x.at = past(forest).id; put(b, 0, 'leader', 'D2');
  assert.ok(R.sight(b, f, x), 'over a friend in a forest');
  by(b, 0, 'leader').at = null;
  const w = put(b, 1, 'spec', 'G1'); w.up = 'wall'; w.wall = 'D2';
  assert.equal(R.sight(b, f, x), null, 'a wall is a rock');
  up(b, 0, 'leader', 'D1'); f.at = null; w.wall = null; w.up = null;
  x.at = L.list.find((c) => distance(c, d1) === 3 && c.kind !== 'rock').id;
  assert.ok(!R.targets(b).length, 'the Leader reaches only two hexes');
});

test('a shot from the dice to the hits; beamed home at the last box', () => {
  const b = battle();
  up(b, 0, 'line', 'D1');
  const x = put(b, 1, 'line', 'D4');
  const s = R.fire(b, x.id);
  assert.deepEqual([s.dice.length, s.need, s.saveNeed], [3, 2, 4]);
  const res = roll(b, [6, 6, 1], [1, 1]);
  assert.deepEqual([res.stuck, res.home, x.out, x.hits, x.at, b.shot], [2, true, true, 2, null, null]);
  assert.equal(by(b, 0, 'line').landed, 2);
  up(b, 0, 'line');
  const y = put(b, 1, 'heavy', 'D4'); // Stone: Tough
  R.fire(b, y.id);
  const r2 = roll(b, [6, 1, 1], [1]);
  assert.deepEqual([r2.tough, r2.stuck, y.hits], [true, 0, 0]);
});

test('Undo cannot buy a better roll: the same battle rolls the same dice', () => {
  const b = battle('portal', 99);
  up(b, 0, 'line', 'D1'); put(b, 1, 'line', 'D4');
  const copy = JSON.parse(JSON.stringify(b));
  const t = by(b, 1, 'line').id;
  assert.deepEqual(R.fire(b, t).dice, R.fire(copy, t).dice);
});

test('the Specialists: a dome is cover, a wall is a rock, both until their next turn', () => {
  const b = battle('portal', 7, JOBS, ['rangers', 'ember']);
  const eng = up(b, 0, 'spec', 'D1');
  const pal = put(b, 0, 'line', 'D4'); const far = put(b, 0, 'leader', 'A1');
  const L = R.board(b);
  assert.ok(R.doJob(b)); assert.equal(b.turn.left, 2, 'free');
  assert.equal(R.whyNot(b, 'job'), 'Once a turn');
  assert.ok(R.covered(b, pal, L.cells.D4) && R.covered(b, eng, L.cells.D1));
  assert.ok(!R.covered(b, far, L.cells.A1));
  R.endTurn(b);
  up(b, 0, 'spec'); R.endTurn(b);
  assert.ok(!R.covered(b, pal, L.cells.D4), 'gone at its next turn');
  up(b, 1, 'spec', 'D3');
  const spots = R.jobHexes(b).map((c) => c.id);
  assert.ok(!spots.includes('D1') && !spots.includes('D4') && spots.every((id) => distance(L.cells[id], L.cells.D3) === 1), 'a free hex next to it, never a gate');
  assert.equal(R.doJob(b, 'A1'), null);
  assert.ok(R.doJob(b, 'D2')); assert.ok(R.solid(b, L.cells.D2));
  const shaper = by(b, 1, 'spec');
  up(b, 0, 'line'); R.fire(b, shaper.id); shaper.used.tough = true; roll(b, [6, 6, 1], [1, 1]);
  assert.ok(shaper.out && !R.solid(b, L.cells.D2), 'beamed home: the wall is gone');
  const t = battle('portal', 7, JOBS, ['tide', 'ember']);
  up(t, 0, 'spec', 'D1');
  assert.ok(R.jobHexes(t).some((c) => distance(c, L.cells.D1) === 2), 'the wave rolls up to two hexes');
});

test('the heroes: a tunnel, a quake for every enemy next to it, a lamp for enemies up to two away; once a game', () => {
  const b = battle();
  const rider = up(b, 0, 'hero', 'D1');
  put(b, 1, 'line', 'D4');
  assert.deepEqual(R.doJob(b, 'D3').hits.map((h) => [h.id, h.dice.length]), [[by(b, 1, 'line').id, 1]], 'whoever it comes up next to');
  assert.equal(rider.at, 'D3');
  assert.equal(R.whyNot(b, 'job'), 'Once a game');
  up(b, 0, 'hero', 'A1'); rider.used = {};
  assert.equal(R.doJob(b, 'G1'), null, 'too far');
  const king = up(b, 1, 'hero', 'D1'); rider.at = 'A2';
  assert.equal(R.whyNot(b, 'job'), 'No enemy close enough');
  put(b, 0, 'line', 'D3'); put(b, 1, 'line', 'D4'); put(b, 0, 'heavy', 'A3');
  const q = R.doJob(b);
  assert.deepEqual(q.hits.map((h) => h.id).sort(), [by(b, 0, 'line').id], 'never a friend');
  assert.ok(q.hits.every((h) => h.dice.length === 2)); assert.ok(king.used.job);
  const t = battle('portal', 3, JOBS, ['tide', 'ember']);
  up(t, 0, 'hero', 'D1'); put(t, 0, 'line', 'D3'); put(t, 1, 'line', 'D4');
  assert.deepEqual(R.doJob(t).hits.map((h) => [h.id, h.dice.length]), [[by(t, 1, 'line').id, 1]]);
});

test('the Wild Runners slip away: 1 free hex after a shot, once a turn', () => {
  const b = battle('portal', 7, JOBS, ['wild', 'ember']);
  const L = R.board(b);
  const f = up(b, 0, 'line', 'D1'); const foe = put(b, 1, 'leader', 'D4');
  R.fire(b, foe.id); roll(b, [1, 1, 1]);
  assert.ok(!R.canSlip(b), 'an action left: a move is a move');
  assert.ok(R.reach(b).some((x) => distance(L.cells[x.id], L.cells.D1) === 2));
  assert.ok(R.moveTo(b, 'D2')); assert.equal(b.turn.left, 0);
  assert.ok(R.canSlip(b)); assert.equal(R.whyNot(b, 'move'), '');
  assert.ok(R.reach(b).length && R.reach(b).every((x) => distance(L.cells[x.id], L.cells.D2) === 1), 'one hex');
  assert.ok(R.moveTo(b, 'D1')); assert.equal(b.turn.left, 0, 'free');
  assert.equal(f.at, 'D1');
  assert.equal(R.whyNot(b, 'move'), 'No actions left', 'once');
  R.endTurn(b);
  up(b, 0, 'leader', 'D1'); f.at = 'A1'; R.moveTo(b, 'D2'); R.moveTo(b, 'D1');
  assert.ok(!R.canSlip(b), 'never without a shot');
  up(b, 1, 'line', 'D3'); R.fire(b, by(b, 0, 'leader').id); roll(b, [1, 1, 1]); R.moveTo(b, 'D2');
  assert.ok(!R.canSlip(b), 'nor the other squads');
});

test('the Castle Guard\'s shield wall: a trooper saves one easier with a friend up to 2 hexes away', () => {
  const b = battle('portal', 7, JOBS, ['castle', 'rangers']);
  const x = put(b, 0, 'line', 'D1'); const pal = put(b, 0, 'leader', 'D4');
  const f = up(b, 1, 'line', 'E1');
  assert.ok(distance(R.board(b).cells.D1, R.board(b).cells.D4) <= 2);
  assert.ok(R.inWall(b, x) && R.inWall(b, pal));
  assert.equal(R.saveNeed(f, x, 1, false, R.inWall(b, x)), 4);
  assert.equal(R.saveNeed(f, x, 1, true, R.inWall(b, x)), 3, 'in forest as well');
  pal.at = 'A1'; assert.ok(!R.inWall(b, x), 'too far');
  pal.at = 'D4'; pal.out = true; assert.ok(!R.inWall(b, x), 'beamed home');
  pal.out = false; const queen = put(b, 0, 'hero', 'D2'); assert.ok(!R.inWall(b, queen), 'a hero is too big for it');
});

test('the lifting tree: a friend shoots over rocks with one die more, until the Seedkeeper\'s next turn', () => {
  const b = battle('portal', 7, JOBS, ['wild', 'ember']);
  const L = R.board(b);
  // two hexes in a line with a rock between them
  const step = (c, d) => L.at.get(`${2 * d.q - c.q},${2 * d.r - c.r}`);
  const [a, , c] = L.list.flatMap((x) => x.near.filter((r) => r.kind === 'rock').map((r) => [x, r, step(x, r)])).find(([x, , y]) => y && x.kind !== 'rock' && y.kind !== 'rock');
  const pal = put(b, 0, 'line', a.id); const foe = put(b, 1, 'line', c.id);
  assert.equal(R.sight(b, pal, foe), null, 'a rock in the way');
  const n = R.gunDice(b, pal, false);
  const seat = L.list.find((x) => !['rock', 'gate'].includes(x.kind) && distance(x, a) === 1 && !R.standsOn(b, x.id));
  up(b, 0, 'spec', seat.id);
  assert.ok(R.jobHexes(b).some((x) => x.id === a.id) && R.jobHexes(b).every((x) => R.standsOn(b, x.id)?.side === 0), 'under friends only');
  assert.ok(R.doJob(b, a.id)); assert.equal(b.turn.left, 2, 'free');
  assert.ok(R.sight(b, pal, foe) && R.lifted(b, pal));
  assert.equal(R.gunDice(b, pal, false), n + 1);
  assert.equal(R.sight(b, foe, pal), null, 'the rock still helps it');
  R.endTurn(b); up(b, 0, 'spec'); R.endTurn(b);
  assert.ok(!R.lifted(b, pal), 'gone at her next turn');
});

test('two doors: friends step from one to the other, enemies don\'t', () => {
  const b = battle('portal', 7, JOBS, ['castle', 'ember']);
  const L = R.board(b);
  const g = up(b, 0, 'spec', 'D2');
  const far = R.jobHexes(b).find((c) => distance(c, L.cells.D2) === 3);
  assert.ok(far && R.jobHexes(b).every((c) => c.kind !== 'gate' && c.kind !== 'rock'));
  const pal = put(b, 0, 'line', L.cells.D2.near.find((c) => c.kind !== 'rock' && distance(c, far) >= 3).id);
  const foe = put(b, 1, 'line', L.cells.D2.near.find((c) => c.kind !== 'rock' && c.id !== pal.at).id);
  assert.ok(!R.stepsFrom(b, pal, 2).some((x) => x.id === far.id));
  assert.ok(R.doJob(b, far.id));
  assert.ok(R.stepsFrom(b, pal, 2).some((x) => x.id === far.id && x.n === 2), 'onto his hex, out of the other door');
  assert.ok(!R.stepsFrom(b, foe, 2).some((x) => x.id === far.id && distance(L.cells[foe.at], far) > 2), 'not for enemies');
  g.out = true; assert.ok(!R.stepsFrom(b, pal, 2).some((x) => x.id === far.id));
});

test('the new heroes: a wild run gives 1 more action, dragon fire burns along a straight line until a rock', () => {
  const w = battle('portal', 7, JOBS, ['wild', 'castle']);
  up(w, 0, 'hero', 'D1');
  assert.deepEqual(R.doJob(w).hits, []); assert.equal(w.turn.left, 4, 'free, and one more');
  assert.equal(R.whyNot(w, 'job'), 'Once a turn'); R.endTurn(w);
  up(w, 0, 'hero'); assert.equal(R.whyNot(w, 'job'), 'Once a game');
  const L = R.board(w);
  const q = up(w, 1, 'hero', 'D4'); w.figs.filter((f) => f.side === 0).forEach((f) => { f.at = null; });
  assert.equal(R.whyNot(w, 'job'), 'Nobody in the way');
  const here = L.cells.D4;
  const line = (c) => [1, 2, 3].map((i) => L.at.get(`${here.q + (c.q - here.q) * i},${here.r + (c.r - here.r) * i}`));
  const way = here.near.find((c) => line(c).every((x) => x && x.kind !== 'rock'));
  const [a, , z] = line(way);
  put(w, 0, 'line', a.id); put(w, 0, 'heavy', z.id); put(w, 1, 'line', line(way)[1].id);
  assert.deepEqual(R.jobHexes(w).map((c) => c.id), [way.id]);
  const hits = R.doJob(w, way.id).hits;
  assert.deepEqual(hits.map((h) => h.id), [by(w, 0, 'line').id, by(w, 0, 'heavy').id], 'both enemies, never the friend between them');
  assert.ok(hits.every((h) => h.dice.length === 3)); assert.ok(q.used.job); assert.equal(w.turn.left, 2);
});

test('Sparks are picked up, dropped where a figure is beamed home, and carried to the own edge', () => {
  const b = battle('sparks');
  assert.deepEqual(b.sparks, ['C1', 'D1', 'E1']);
  const f = up(b, 0, 'line', 'D1');
  assert.ok(R.doMission(b, 'grab'));
  assert.deepEqual([f.sparks, b.sparks, b.turn.left], [1, ['C1', 'E1'], 1]);
  assert.ok(!R.missionMoves(b).length, 'one at a time');
  up(b, 1, 'line', 'D4'); R.fire(b, f.id); roll(b, [6, 6, 1], [1, 1]);
  assert.deepEqual([f.dropped, f.sparks, b.sparks], ['spark', 0, ['C1', 'E1', 'D1']]);
  const g = up(b, 0, 'leader', 'D1'); R.doMission(b, 'grab');
  g.at = 'A1';
  assert.ok(R.moveTo(b, homeRim(R.board(b), 0).find((c) => c.place === 0 && R.reach(b).some((x) => x.id === c.id)).id));
  assert.deepEqual([b.score, g.sparks, b.sparks.filter((x) => x === 'D1').length], [[1, 0], 0, 1], 'a point, and the Spark is back on the center gate');
  b.score = [2, 0]; up(b, 0, 'leader', 'A1').sparks = 1;
  R.moveTo(b, homeRim(R.board(b), 0).find((c) => R.reach(b).some((x) => x.id === c.id)).id);
  assert.deepEqual([b.phase, b.winner, b.score], ['over', 0, [3, 0]], 'the third one wins at once');
});

test('Rescue: the buddy waits on the center gate and wins it for who brings it home twice', () => {
  const b = battle('rescue');
  b.score = [0, 1];
  const f = up(b, 1, 'line', 'D1');
  assert.ok(R.doMission(b, 'buddy')); assert.deepEqual([b.buddy, b.buddyAt], [f.id, null]);
  f.at = 'G1';
  R.moveTo(b, homeRim(R.board(b), 1).find((c) => R.reach(b).some((x) => x.id === c.id)).id);
  assert.deepEqual([b.phase, b.winner], ['over', 1]);
});

test('beamed home: back next round beside the map, as good as new', () => {
  const b = battle('sparks');
  const x = put(b, 1, 'line', 'D4');
  up(b, 0, 'line', 'D1'); R.fire(b, x.id); roll(b, [6, 6, 6], [1, 1, 1]);
  assert.deepEqual([x.out, x.homes, R.standing(b, 1).length], [true, 1, 5]);
  endRound(b);
  assert.deepEqual([b.phase, b.round], ['roll', 2]);
  assert.ok(b.back.includes(x.id));
  assert.deepEqual([x.out, x.hits, x.at, x.homes], [false, 0, null, 1]);
});

test('the portal counts by itself, a hero for two; the first to the goal wins', () => {
  const b = battle('portal');
  put(b, 0, 'line', 'D2'); put(b, 0, 'heavy', 'D3'); put(b, 1, 'hero', 'D4');
  assert.deepEqual(R.portalCount(b), [2, 2]); assert.equal(R.portalHeld(b), null);
  put(b, 1, 'line', 'D5'); assert.equal(R.portalHeld(b), 1);
  for (const r of [1, 2]) { endRound(b); assert.deepEqual([b.round, b.score], [r + 1, [0, r]]); R.rollFirst(b); }
  endRound(b);
  assert.deepEqual([b.phase, b.winner, b.score], ['over', 1, [0, 3]]);
  const d = battle('portal'); // nobody reaches the goal: more points after round 5; a tie plays on
  for (let r = 1; r <= 5; r += 1) { endRound(d); if (d.phase === 'roll') R.rollFirst(d); }
  assert.deepEqual([d.phase, d.round], ['turn', 6]);
  put(d, 0, 'line', 'D2'); endRound(d);
  assert.deepEqual([d.phase, d.winner], ['over', 0]);
});

test('beacons score at the end of every round', () => {
  const c = battle('beacons');
  up(c, 0, 'line', 'D1'); assert.ok(R.doMission(c, 'beacon')); assert.ok(!R.missionMoves(c).length, 'it is ours already');
  up(c, 0, 'leader', 'C1'); R.doMission(c, 'beacon');
  assert.deepEqual([c.beacons, c.score], [[0, 0, null], [0, 0]], 'not before the round ends');
  endRound(c); assert.deepEqual(c.score, [2, 0]);
  R.rollFirst(c); endRound(c); assert.deepEqual(c.score, [4, 0], 'they keep scoring');
});

test('Breakout: runners come back, and the round is finished before anybody wins', () => {
  const b = battle('breakout');
  const door = homeRim(R.board(b), 1).filter((c) => c.kind !== 'rock').map((c) => c.id);
  up(b, 0, 'line', 'D1'); assert.ok(!R.doMission(b, 'escape'), 'only at the far edge');
  for (const j of ['line', 'leader', 'sharp', 'heavy', 'spec']) { up(b, 0, j, door[0]); assert.ok(R.doMission(b, 'escape'), j); }
  assert.deepEqual([b.phase, b.score], ['turn', [5, 0]], 'the other side still has its turns');
  endRound(b);
  assert.deepEqual([b.phase, b.winner], ['over', 0]);
  const c = battle('breakout');
  up(c, 0, 'line', door[0]); R.doMission(c, 'escape'); endRound(c);
  assert.ok(!by(c, 0, 'line').away && c.back.includes(by(c, 0, 'line').id));
});

test('a hero with something to carry moves one hex at a time', () => {
  const b = battle('sparks');
  const f = up(b, 0, 'hero', 'D1');
  const far = R.reach(b).length;
  R.doMission(b, 'grab');
  assert.ok(f.sparks && R.reach(b).length < far && R.reach(b).every((x) => x.n === 1));
});

test('the portal weather changes every round after the first', () => {
  const b = battle('portal');
  assert.equal(b.sky, undefined);
  const seen = new Set();
  for (let n = 0; n < 60; n += 1) { const c = battle('portal', n * 77); put(c, 0, 'line', 'A1').hits = 1; endRound(c); R.rollFirst(c); seen.add(c.sky); assert.equal(c.sky, SKIES[c.skyDie - 1][0]); assert.equal(by(c, 0, 'line').hits, c.sky === 'mend' ? 0 : 1); }
  assert.deepEqual([...seen].sort(), ['clear', 'fog', 'mend', 'surge', 'wind']);
  const f = up(b, 0, 'line', 'D1');
  const far = R.reach(b).length;
  b.sky = 'wind'; assert.ok(R.reach(b).length > far);
  b.sky = 'surge'; assert.equal(R.gunDice(b), 4);
  b.sky = 'fog'; assert.equal(R.reachOf(f, b), 1);
});

test('the runaway portal jumps to one of the three middle gates each round', () => {
  const seen = new Set();
  for (let n = 0; n < 40; n += 1) seen.add(battle('runaway', n * 31).spot);
  assert.deepEqual([...seen].sort(), [0, 1, 2]);
  assert.equal(battle('portal').spot, 1, 'the other portal stays in the center');
  const b = battle('runaway', 5);
  for (let round = 1; round <= R.ROUNDS; round += 1) {
    const next = b.nextSpot;
    assert.equal(next === undefined, round === R.ROUNDS, 'every round but the last says where it jumps next');
    b.round += 1; b.phase = 'roll'; R.rollFirst(b);
    if (next !== undefined) assert.equal(b.spot, next, 'and there it goes');
  }
});

test('Starboard: takes, troopers across, the quiet turns and the ways to win', () => {
  const sb = () => { const b = R.newBattle('starboard', [{ name: 'A', squad: 'rangers', figs: squad('rangers') }, { name: 'B', squad: 'ember', figs: squad('ember') }], 1); R.startStarboard(b); return b; };
  let b = sb();
  R.sbPick(b, by(b, 0, 'line').id); R.sbTake(b, by(b, 1, 'line').id); R.sbDone(b);
  assert.deepEqual([b.side, b.quiet, b.moves], [1, 0, 1]);
  R.sbPick(b, by(b, 1, 'sharp').id); assert.ok(R.sbAcross(b)); assert.ok(by(b, 1, 'sharp').away); assert.equal(b.phase, 'turn', 'one across is not enough'); R.sbDone(b); assert.equal(b.quiet, 0);
  R.sbPick(b, by(b, 0, 'line').id); R.sbTake(b, by(b, 1, 'hero').id);
  assert.deepEqual([b.phase, b.winner], ['over', 0]);
  b = sb(); R.sbPick(b, by(b, 0, 'hero').id); R.sbAcross(b); assert.equal(b.winner, 0, 'a hero across wins');
  b = sb();
  for (const job of ['line', 'heavy']) { R.sbPick(b, by(b, 0, job).id); R.sbAcross(b); if (job === 'line') { R.sbDone(b); R.sbDone(b); } }
  assert.deepEqual([b.phase, b.winner], ['over', 0], 'and so do two troopers');
  b = sb(); for (let i = 0; i < R.QUIET_TURNS; i += 1) R.sbDone(b);
  assert.equal(b.phase, 'ahead', 'even: the kids say whose hero is farther ahead'); R.sbAhead(b, 1); assert.equal(b.winner, 1);
  b = sb(); R.sbPick(b, by(b, 0, 'line').id); R.sbTake(b, by(b, 1, 'line').id); R.sbDone(b);
  for (let i = 0; i < R.QUIET_TURNS; i += 1) R.sbDone(b);
  assert.equal(b.winner, 0, 'the one who lost fewer pieces wins');
});

test('records grow on the kids, once, and give a title', () => {
  const b = battle(); b.phase = 'over'; b.winner = 0; by(b, 0, 'line').landed = 3; by(b, 1, 'line').homes = 2;
  const kids = [{ id: 'a' }, { id: 'b' }];
  const t = R.keepRecords(b, kids);
  assert.equal(t.length, 12);
  assert.deepEqual(R.recordOf(kids[0], 'ranger-rifleman'), { games: 1, wins: 1, hits: 3, home: 0, title: 'Recruit' });
  assert.deepEqual(R.recordOf(kids[1], 'ember-warrior'), { games: 1, wins: 0, hits: 0, home: 2, title: 'Recruit' });
  assert.deepEqual(R.keepRecords(b, kids), []);
  assert.equal(R.recordOf(kids[0], 'ranger-rifleman').games, 1);
});

test('random battles always end, with counts that add up', () => {
  let s = 12345;
  const rnd = (n) => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return Math.floor((s / 4294967296) * n); };
  const wins = {};
  for (let g = 0; g < 1200; g += 1) {
    const mission = R.MISSION_IDS[g % 6];
    const b = battle(mission, g * 977, rnd(2) ? JOBS : JOBS.slice(1, 4), [KIT_SQUADS[g % 5], KIT_SQUADS[(g + 1 + rnd(4)) % 5]]);
    R.newMap(b); R.setMission(b, mission); if (mission === 'runaway') b.spot = 1;
    let n = 0;
    while (b.phase !== 'over') {
      assert.ok((n += 1) < 20000, `${mission} never ended`);
      if (b.phase === 'roll') { if (b.round > 40) { b.phase = 'over'; b.winner = 'tie'; break; } R.rollFirst(b); continue; }
      if (b.shot) {
        if (R.reroll(b) && rnd(2)) R.useReroll(b);
        if (b.shot.stage === 'hit') R.rollSaves(b); else R.finishShot(b);
        continue;
      }
      if (!b.turn) { const l = R.ready(b); assert.ok(l.length, 'someone can go'); R.pick(b, l[rnd(l.length)].id); continue; }
      const m = R.missionMoves(b);
      const k = rnd(8);
      if (m.length && rnd(4)) R.doMission(b, m[0].id);
      else if (k < 4 && !R.whyNot(b, 'move')) { const l = R.reach(b); R.moveTo(b, l[rnd(l.length)].id); }
      else if (k < 6 && !R.whyNot(b, 'shoot')) { const l = R.targets(b); R.fire(b, l[rnd(l.length)].id); }
      else if (k === 6 && !R.whyNot(b, 'job')) { const l = R.jobHexes(b); R.doJob(b, l.length ? l[rnd(l.length)].id : null); }
      else if (k === 7 || b.turn.left < 1) R.endTurn(b);
      const L = R.board(b);
      const on = b.figs.filter((x) => x.at).map((x) => x.at);
      assert.equal(new Set(on).size, on.length, 'one figure to a hex');
      for (const x of b.figs) assert.ok(x.hits <= x.max && (x.hits < x.max || x.out) && (!x.at || (!x.out && !x.away && L.cells[x.at].kind !== 'rock')));
      if (mission === 'sparks') assert.equal(b.sparks.length + b.figs.filter((x) => x.sparks).length, 3);
      if (mission === 'rescue' && b.phase !== 'over') assert.ok(Boolean(b.buddy) !== Boolean(b.buddyAt), 'the buddy is on a hex or with a figure');
    }
    assert.ok([0, 1, 'tie'].includes(b.winner));
    wins[`${mission}:${b.winner}`] = (wins[`${mission}:${b.winner}`] || 0) + 1;
  }
  for (const m of R.MISSION_IDS) assert.ok(wins[`${m}:0`] && wins[`${m}:1`], `${m} can go either way`);
});

test('real dice: the kids tell how many were good, and that is what happens', () => {
  const b = battle('runaway', 3);
  b.round = 2; b.phase = 'roll';
  assert.deepEqual(R.roundDice(b), ['first', 'next', 'sky'], 'the gate for this round is known already');
  R.rollFirst(b, { first: 1, next: 5, sky: 3 });
  assert.deepEqual([b.side, b.nextSpot, b.sky], [1, 2, SKIES[2][0]]);
  delete b.sky;
  up(b, 0, 'line', 'D1');
  const x = put(b, 1, 'line', 'D4');
  R.fire(b, x.id, 2);
  assert.deepEqual([b.shot.dice.length, R.hitsOf(b.shot)], [3, 2]);
  R.rollSaves(b, 1);
  assert.deepEqual([R.missedSaves(b.shot), R.finishShot(b).stuck, x.hits], [1, 1, 1]);
  // a reroll: Hot shot on the misses
  const c = battle('portal', 3, JOBS, ['rangers', 'ember']);
  up(c, 0, 'line', 'D1'); const y = put(c, 1, 'line', 'D4');
  R.fire(c, y.id, 1);
  if (R.reroll(c)) { const n = R.useReroll(c, 1).length; assert.equal(R.hitsOf(c.shot), 2, `${n} rolled again, one more hit`); }
  // a hero's big move: the dice for each enemy it reaches
  const d = battle();
  up(d, 1, 'hero', 'D1'); const z = put(d, 0, 'line', 'D2');
  assert.deepEqual(R.blastOf(d).map((e) => [e.id, e.dice]), [[z.id, 2]]);
  assert.equal(R.doJob(d, null, [{ hits: 2, saved: 0 }]).hits[0].home, true);
});

test('why a figure cannot be where the kid says, and why it cannot shoot', () => {
  const b = battle();
  up(b, 0, 'line');
  const L = R.board(b);
  for (const c of L.list) assert.equal(R.whyNotThere(b, c.id) === '', R.reach(b).some((x) => x.id === c.id), c.id);
  assert.equal(R.whyNotThere(b, 'D1'), 'edge');
  up(b, 0, 'line', 'D1');
  put(b, 1, 'line', 'D4');
  assert.equal(R.whyNotThere(b, 'D1'), 'here');
  assert.equal(R.whyNotThere(b, 'D4'), 'taken');
  assert.equal(R.whyNotThere(b, L.list.find((c) => c.kind === 'rock').id), 'rock');
  assert.equal(R.whyNotThere(b, L.list.find((c) => c.kind !== 'rock' && distance(c, L.cells.D1) > 3).id), 'far');
  assert.equal(R.whyNoShot(b, by(b, 1, 'line').id), '');
  assert.equal(R.whyNoShot(b, by(b, 1, 'heavy').id), 'off');
  put(b, 1, 'heavy', L.list.find((c) => c.kind !== 'rock' && distance(c, L.cells.D1) > 3).id);
  assert.equal(R.whyNoShot(b, by(b, 1, 'heavy').id), 'far');
});

test('a figure is put where it really stands; whoever was thought to be there changes places', () => {
  const b = battle();
  const f = put(b, 0, 'line', 'D1'); const x = put(b, 1, 'line', 'D4');
  assert.equal(R.putAt(b, f.id, 'D4'), x.id);
  assert.deepEqual([f.at, x.at], ['D4', 'D1']);
  assert.equal(R.putAt(b, x.id, null), '');
  assert.equal(x.at, null);
  assert.equal(R.putAt(b, f.id, R.board(b).list.find((c) => c.kind === 'rock').id), null);
  assert.equal(f.at, 'D4');
});
