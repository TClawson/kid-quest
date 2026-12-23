// The battle screen's referee (js/battlerules.js): the numbers match the printed cards, the rules
// hold in single cases, and thousands of random battles always come to a proper end.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/battlerules.js';
import { SQUAD_JOBS, SK_JOBS, GUNS, SQUAD_TRAITS, TRAIT_FX, KIT_SQUADS, JOBS } from '../js/tablegames.js';

const squad = (sq, jobs = JOBS) => jobs.map((j) => ({ r: SQUAD_JOBS[sq][j], p: 0 }));
const battle = (mission = 'last', seed = 7, jobs) => {
  const b = R.newBattle('skirmish', [{ kid: 'a', name: 'Ava', squad: 'rangers', figs: squad('rangers', jobs) }, { kid: 'b', name: 'Ben', squad: 'ember', figs: squad('ember', jobs) }], seed);
  R.setMission(b, mission); R.startSkirmish(b); R.rollFirst(b);
  return b;
};
const by = (b, side, job) => b.figs.find((f) => f.side === side && f.job === job);
/** Side goes now, with this figure up. */
const up = (b, side, job) => { b.side = side; b.turn = null; b.phase = 'turn'; assert.ok(R.pick(b, by(b, side, job).id)); return by(b, side, job); };

test('the guns and traits as numbers say what the printed cards say', () => {
  for (const j of JOBS) {
    const [, n, reach] = SK_JOBS[j].gun.match(/^(\d) dic?es? ·(?: up to)? (\w+)$/) || SK_JOBS[j].gun.match(/^(\d) die ·(?: up to)? (\w+)$/);
    assert.equal(GUNS[j].dice, Number(n), j);
    assert.equal(R.RANGES[GUNS[j].reach], reach, j);
  }
  for (const sq of KIT_SQUADS) assert.ok(SQUAD_TRAITS[sq] && TRAIT_FX[sq], `${sq} has its trait in words and in numbers`);
});

test('what a die needs to hit and to save', () => {
  const b = battle();
  const need = (s, j, range, moved = false) => R.hitNeed(by(b, s, j), range, moved);
  assert.deepEqual([0, 1, 2].map((r) => need(0, 'line', r)), [2, 3, 4], 'Ray guns: one easier');
  assert.deepEqual([0, 1, 2].map((r) => need(1, 'line', r)), [3, 4, 5]);
  assert.equal(need(1, 'sharp', 2), 4, 'Long eye');
  assert.equal(need(0, 'sharp', 2), 3, 'Long eye with Ray guns');
  assert.equal(need(1, 'leader', 0, true), 4, 'moving first: one worse');
  assert.equal(need(1, 'line', 1, true), 4, 'Steady');
  const save = (f, x, ...a) => R.saveNeed(by(b, ...f), by(b, ...x), ...a);
  assert.equal(save([1, 'line'], [0, 'line'], 1, false, false), 5);
  assert.equal(save([1, 'line'], [0, 'line'], 1, true, false), 4);
  assert.equal(save([0, 'line'], [1, 'line'], 1, false, false), 4, 'Rock armor');
  assert.equal(save([0, 'line'], [1, 'line'], 1, true, false), 3);
  by(b, 1, 'line').hid = true;
  assert.equal(save([0, 'line'], [1, 'line'], 1, true, false), 3, 'never better than 3');
  assert.equal(save([1, 'sharp'], [0, 'line'], 1, true, true), 5, 'an aimed shot forgets cover');
});

test('the Tide Watch is one harder to hit, and the lamp dazzles only enemies', () => {
  const b = R.newBattle('skirmish', [{ name: 'A', squad: 'tide', figs: squad('tide') }, { name: 'B', squad: 'ember', figs: squad('ember') }], 3);
  R.setMission(b, 'last'); R.startSkirmish(b); R.rollFirst(b);
  const need = (j, range, moved = false) => R.hitNeed(by(b, 1, j), range, moved, by(b, 0, 'line'));
  assert.deepEqual([0, 1, 2].map((r) => need('line', r)), [4, 5, 6], 'Sea fog: one worse');
  assert.equal(need('spec', 2, true), 6, 'a 6 always hits');
  assert.deepEqual([0, 1, 2].map((r) => R.hitNeed(by(b, 0, 'line'), r, false, by(b, 1, 'line'))), [3, 4, 5], 'its own shots are plain');
  up(b, 1, 'line');
  assert.equal(R.fire(b, by(b, 0, 'line').id, 1, false).need, 5, 'the shot knows its target');
  b.shot = null;
  const keeper = up(b, 0, 'hero');
  assert.deepEqual([R.jobAction(keeper).kind, R.jobAction(keeper).enemies], ['burst', true]);
  R.doJob(b, [by(b, 1, 'heavy').id, by(b, 0, 'line').id]);
  assert.equal(by(b, 1, 'heavy').rattled, 1);
  assert.equal(by(b, 0, 'line').rattled, 0, 'never a friend');
});

test('two actions, three for a hero, one when Rattled twice; one shot a turn', () => {
  const b = battle();
  up(b, 0, 'line'); assert.equal(b.turn.left, 2);
  up(b, 0, 'hero'); assert.equal(b.turn.left, 3);
  by(b, 0, 'line').rattled = 2;
  up(b, 0, 'line'); assert.equal(b.turn.left, 1);
  assert.ok(R.giveOrder(b), 'the Leader gives one more'); assert.equal(b.turn.left, 2);
  assert.ok(!R.canOrder(b), 'once a round');
  up(b, 0, 'heavy');
  assert.ok(R.act(b, 'move'));
  assert.match(R.whyNot(b, 'shoot'), /Planted/);
  assert.ok(!R.pick(b, by(b, 0, 'line').id), 'no swapping after an action');
  up(b, 1, 'leader');
  assert.equal(R.fire(b, by(b, 0, 'line').id, 1, false), null, 'the Leader only reaches Short');
  assert.ok(R.fire(b, by(b, 0, 'line').id, 0, false));
});

test('a shot from the dice to the hits, with a Rattled marker either way', () => {
  const b = battle();
  up(b, 0, 'line');
  R.act(b, 'aim');
  const x = by(b, 1, 'line');
  const s = R.fire(b, x.id, 1, false);
  assert.equal(s.dice.length, 3, 'two dice and one for aiming');
  s.dice = [6, 6, 1];
  R.rollSaves(b); assert.equal(b.shot.saves.length, 2);
  b.shot.saves = [1, 1];
  const res = R.finishShot(b);
  assert.deepEqual([res.stuck, res.home, x.out, x.hits], [2, true, true, 2]);
  assert.equal(by(b, 0, 'line').landed, 2);
  up(b, 0, 'line');
  const y = by(b, 1, 'heavy'); // Stone: Tough
  R.fire(b, y.id, 1, false); b.shot.dice = [6, 1]; R.rollSaves(b); b.shot.saves = [1];
  const r2 = R.finishShot(b);
  assert.deepEqual([r2.tough, r2.stuck, y.hits, y.rattled], [true, 0, 0, 1]);
});

test('Undo cannot buy a better roll: the same battle rolls the same dice', () => {
  const b = battle('last', 99);
  up(b, 0, 'line');
  const copy = JSON.parse(JSON.stringify(b));
  const t = by(b, 1, 'line').id;
  assert.deepEqual(R.fire(b, t, 1, false).dice, R.fire(copy, t, 2, true).dice);
});

test('a Heavy asks who stood close; the Rattled markers go to them', () => {
  const b = battle();
  up(b, 1, 'heavy');
  R.fire(b, by(b, 0, 'line').id, 2, false); R.rollSaves(b);
  assert.ok(R.finishShot(b).splash);
  assert.ok(!R.endTurn(b), 'not before it is answered');
  R.splash(b, [by(b, 0, 'sharp').id]);
  assert.equal(by(b, 0, 'sharp').rattled, 1);
  assert.equal(b.shot, null);
});

test('missions: Sparks are carried, dropped and brought home', () => {
  const b = battle('sparks');
  const f = up(b, 0, 'line');
  R.doMission(b, 'grab'); R.doMission(b, 'grab');
  assert.equal(R.sparksLeft(b), 3);
  R.doMission(b, 'home');
  assert.deepEqual(b.score, [2, 0]);
  R.doMission(b, 'grab');
  up(b, 1, 'line');
  f.hits = 1;
  R.fire(b, f.id, 0, false); b.shot.dice = [6, 6]; R.rollSaves(b); b.shot.saves = [1, 1]; R.finishShot(b);
  assert.equal(f.dropped, 1);
  assert.equal(R.sparksLeft(b), 3);
});

test('missions: a breakout of three wins, else the stoppers do', () => {
  const b = battle('breakout');
  for (const j of ['line', 'leader', 'sharp']) { up(b, b.breaker, j); assert.ok(R.doMission(b, 'escape'), j); }
  assert.deepEqual([b.phase, b.winner], ['over', b.breaker]);
  const c = battle('breakout'); c.round = 5; assert.equal(R.decide(c), 1 - c.breaker);
});

test('Starboard: takes, ranks, the quiet turns and the two ways to win', () => {
  const sb = () => { const b = R.newBattle('starboard', [{ name: 'A', squad: 'rangers', figs: squad('rangers') }, { name: 'B', squad: 'ember', figs: squad('ember') }], 1); R.startStarboard(b); return b; };
  let b = sb();
  R.sbPick(b, by(b, 0, 'line').id); R.sbTake(b, by(b, 1, 'line').id); R.sbDone(b);
  assert.deepEqual([b.side, b.quiet, b.moves], [1, 0, 1]);
  R.sbPick(b, by(b, 1, 'sharp').id); assert.ok(R.sbFarRow(b)); assert.ok(by(b, 1, 'sharp').rank); R.sbDone(b);
  R.sbPick(b, by(b, 0, 'line').id); R.sbTake(b, by(b, 1, 'hero').id);
  assert.deepEqual([b.phase, b.winner], ['over', 0]);
  b = sb(); R.sbPick(b, by(b, 0, 'hero').id); R.sbFarRow(b); assert.equal(b.winner, 0);
  b = sb(); for (let i = 0; i < R.QUIET_TURNS; i += 1) R.sbDone(b); assert.equal(b.winner, 'tie');
});

test('records grow on the kids, once, and give a title', () => {
  const b = battle(); b.phase = 'over'; b.winner = 0; by(b, 0, 'line').landed = 3; by(b, 1, 'line').out = true;
  const kids = [{ id: 'a' }, { id: 'b' }];
  const t = R.keepRecords(b, kids);
  assert.equal(t.length, 12);
  assert.deepEqual(R.recordOf(kids[0], 'ranger-rifleman'), { games: 1, wins: 1, hits: 3, home: 0, title: 'Recruit' });
  assert.deepEqual(R.recordOf(kids[1], 'ember-warrior'), { games: 1, wins: 0, hits: 0, home: 1, title: 'Recruit' });
  assert.deepEqual(R.keepRecords(b, kids), []);
  assert.equal(R.recordOf(kids[0], 'ranger-rifleman').games, 1);
});

test('random battles always end, with counts that add up', () => {
  let s = 12345;
  const rnd = (n) => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return Math.floor((s / 4294967296) * n); };
  const wins = {};
  for (let g = 0; g < 3000; g += 1) {
    const mission = R.MISSION_IDS[g % 6];
    const b = battle(mission, g * 977, rnd(2) ? JOBS : JOBS.slice(1, 4));
    let n = 0;
    while (b.phase !== 'over') {
      assert.ok((n += 1) < 5000, `${mission} never ended`);
      if (b.phase === 'roll') { R.rollFirst(b); continue; }
      if (b.phase === 'portal') { R.portalHeld(b, [0, 1, null][rnd(3)]); continue; }
      if (b.shot) {
        if (R.reroll(b) && rnd(2)) R.useReroll(b);
        if (b.shot.stage === 'hit') R.rollSaves(b);
        else if (b.shot.stage === 'save') R.finishShot(b);
        else R.splash(b, b.figs.filter(() => !rnd(4)).map((f) => f.id));
        continue;
      }
      if (!b.turn) { const l = R.ready(b); assert.ok(l.length, 'someone can go'); R.pick(b, l[rnd(l.length)].id); continue; }
      const f = R.figOf(b, b.turn.f);
      const k = rnd(9);
      const foes = R.standing(b, 1 - f.side);
      if (k < 3) R.fire(b, foes[rnd(foes.length)].id, rnd(R.reachOf(f) + 1), rnd(2));
      else if (k === 3) R.act(b, ['move', 'aim', 'hide'][rnd(3)]);
      else if (k === 4) R.doJob(b, b.figs.filter(() => !rnd(3)).map((x) => x.id));
      else if (k === 5) R.giveOrder(b);
      else if (k === 6 && b.beacons) R.turnBeacon(b, rnd(3));
      else if (k === 7) { const m = R.missionMoves(b); if (m.length && !rnd(4)) R.doMission(b, m[rnd(m.length)].id); }
      else if (k === 8 || b.turn.left < 1) R.endTurn(b);
      for (const x of b.figs) assert.ok(x.hits <= x.max && (x.hits < x.max || x.out));
      if (mission === 'sparks') assert.ok(R.sparksLeft(b) >= 0 && b.score[0] + b.score[1] <= R.SPARKS);
    }
    assert.ok([0, 1, 'tie'].includes(b.winner));
    wins[`${mission}:${b.winner}`] = (wins[`${mission}:${b.winner}`] || 0) + 1;
  }
  for (const m of R.MISSION_IDS) assert.ok(wins[`${m}:0`] && wins[`${m}:1`], `${m} can go either way`);
});
