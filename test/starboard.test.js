// Starboard's board (js/starboard.js), the robot that plays it (js/starboardai.js) and the words of its moves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../js/starboard.js';
import * as R from '../js/battlerules.js';
import { LEVELS, bestMove, robotMove, robotCrater, randomSetup, random } from '../js/starboardai.js';
import { starboardMap, moveWords } from '../js/starboardview.js';
import { JOBS, KIT_SQUADS, LOOK, SQUAD_JOBS, SB_REACH } from '../js/tablegames.js';

/** A square's number from its name (side 0's seat). */
const sq = (n) => 'abcdefgh'.indexOf(n[0]) + (Number(n[1]) - 1) * 8;
/** A position from { hero: 'a1', ... } for each side. */
const pos = (a, b, craters = [], up = 0) => S.position([a, b].flatMap((s) => JOBS.map((j) => (s[j] ? sq(s[j]) : -1))), craters.map(sq), up);
const of = (p, side, job) => S.moves(p).filter((m) => m.i === side * 6 + JOBS.indexOf(job));
const steps = (list) => list.filter((m) => !m.ray).map((m) => S.squareName(m.to).toLowerCase()).sort().join(' ');
const shots = (p, side, job) => of(p, side, job).filter((m) => m.ray).map((m) => JOBS[m.take[0] % 6]);
const HEROES = [{ hero: 'a1' }, { hero: 'h8' }];

test('every piece steps one square any way; the Leader goes two, the Specialist jumps like a knight', () => {
  const p = pos({ hero: 'a1', leader: 'd4', line: 'd5', heavy: 'h1' }, HEROES[1], ['e5']);
  assert.equal(steps(of(p, 0, 'heavy')), 'g1 g2 h2');
  assert.equal(steps(of(p, 0, 'leader')), 'b2 b4 b6 c3 c4 c5 d2 d3 e3 e4 f2 f4', 'not over pieces or craters');
  const k = pos({ hero: 'a1', spec: 'b1' }, HEROES[1], ['b2']);
  assert.equal(steps(of(k, 0, 'spec')), 'a2 a3 c1 c2 c3 d2', 'its knight jump goes over a crater');
});

test('rays: their reach, forward only for the Heavy, stopped by the first piece or crater', () => {
  assert.deepEqual(SB_REACH, { line: 3, sharp: 4, heavy: 5 });
  assert.deepEqual(shots(pos({ hero: 'a1', line: 'd1' }, { hero: 'h8', heavy: 'd4' }), 0, 'line'), ['heavy']);
  assert.deepEqual(shots(pos({ hero: 'a1', line: 'd1' }, { hero: 'h8', heavy: 'd5' }), 0, 'line'), []);
  assert.deepEqual(shots(pos({ hero: 'a1', heavy: 'd2' }, { hero: 'h8', line: 'd7', sharp: 'd1' }), 0, 'heavy'), ['line'], 'nothing behind it');
  assert.deepEqual(shots(pos({ hero: 'a1', line: 'c3' }, { hero: 'h8', heavy: 'd7' }, [], 1), 1, 'heavy'), []);
  assert.deepEqual(shots(pos({ hero: 'a1', line: 'd2' }, { hero: 'h8', heavy: 'd7' }, [], 1), 1, 'heavy'), ['line'], 'side 1 fires down the board');
  assert.deepEqual(shots(pos({ hero: 'a1', sharp: 'b2' }, { hero: 'h8', line: 'f6' }), 0, 'sharp'), ['line']);
  assert.deepEqual(shots(pos({ hero: 'a1', sharp: 'b2' }, { hero: 'h8', line: 'f6' }, ['d4']), 0, 'sharp'), [], 'a crater stops it');
  assert.deepEqual(shots(pos({ hero: 'a1', sharp: 'b2', line: 'c3' }, { hero: 'h8', line: 'f6' }), 0, 'sharp'), [], 'a friend is in the way');
});

test('Bodyguard and Shield keep rays off, but not a piece that lands or jumps', () => {
  const guarded = pos({ hero: 'a1', line: 'd1', leader: 'd2' }, { hero: 'd4', line: 'e5' });
  assert.deepEqual(shots(pos({ hero: 'a1', line: 'd1' }, { hero: 'd4', line: 'e5' }), 0, 'line'), []);
  assert.deepEqual(shots(pos({ hero: 'a1', line: 'd1' }, { hero: 'd4', line: 'f6' }), 0, 'line'), ['hero']);
  assert.ok(of(guarded, 0, 'leader').some((m) => m.take[0] === 6), 'the Leader walks onto the guarded hero');
  assert.deepEqual(shots(pos({ hero: 'a1', line: 'd1' }, { hero: 'h8', heavy: 'd4', spec: 'e5' }), 0, 'line'), []);
  assert.deepEqual(shots(pos({ hero: 'a1', line: 'd1' }, { hero: 'h8', spec: 'd4', heavy: 'e5' }), 0, 'line'), ['spec'], 'nobody shields the Specialist');
  assert.deepEqual(S.inRays(pos({ hero: 'a1', line: 'd1' }, { hero: 'h8', line: 'd4' })).sort(), [2, 8], 'both can fire at each other');
});

test('jumps take one piece after another; troopers across are picked up and two of them win', () => {
  const p = pos({ hero: 'a1', line: 'a3' }, { hero: 'h8', heavy: 'b4', sharp: 'd6' });
  const m = of(p, 0, 'line').find((x) => x.take.length === 2);
  assert.deepEqual(m.via.map((s) => S.squareName(s)), ['C5', 'E7']);
  assert.ok(of(p, 0, 'line').some((x) => x.via?.length === 1), 'it may also stop after one');
  assert.ok(!of(p, 0, 'hero').some((x) => x.via));
  const q = pos({ hero: 'a1', line: 'a7', heavy: 'c7' }, { hero: 'h7' });
  S.make(q, of(q, 0, 'line').find((x) => S.isFar(x.to, 0)));
  assert.deepEqual([q.over, q.across[0], q.at[2]], [null, 1, -1]);
  S.make(q, S.moves(q)[0]);
  S.make(q, of(q, 0, 'heavy').find((x) => S.isFar(x.to, 0)));
  assert.equal(q.over, 0);
});

test('a move taken back leaves the position as it was, all through random games that always end', () => {
  const ends = {};
  for (let g = 0; g < 150; g += 1) {
    const r = random(g);
    const p = S.position([...randomSetup(0, r), ...randomSetup(1, r)], [18, 29, 34, 45], g & 1);
    let n = 0;
    while (p.over === null) {
      assert.ok((n += 1) < 2000);
      const list = S.moves(p);
      const was = JSON.stringify(p);
      const loud = S.moves(p, true).map((m) => JSON.stringify(m));
      for (const m of list) {
        const u = S.make(p, m); S.unmake(p, u);
        assert.equal(JSON.stringify(p), was);
        assert.equal(loud.includes(JSON.stringify(m)), m.take.length > 0 || S.isFar(m.to, p.up), 'the short list has what takes or gets across');
      }
      // the squares a kid taps say which move it is
      const taps = list.map((m) => `${m.i}:${S.tapsOf(p, m).join()}`);
      assert.equal(new Set(taps).size, taps.length);
      S.make(p, list[Math.floor(r() * list.length)]);
    }
    ends[p.over] = (ends[p.over] || 0) + 1;
  }
  assert.ok(ends[0] && ends[1]);
});

const battle = (level = 'hard', bot = 1) => {
  const b = R.newBattle('starboard', [0, 1].map((s) => ({ name: `P${s}`, ai: s === bot ? level : '', squad: KIT_SQUADS[s], figs: JOBS.map((j) => ({ r: SQUAD_JOBS[KIT_SQUADS[s]][j], p: 0 })) })), 77);
  const r = random(5);
  S.startSetup(b, randomSetup(bot, r));
  const mine = randomSetup(1 - bot, r);
  while (S.toPlace(b)) { const f = S.toPlace(b); f.sq = mine[JOBS.indexOf(f.job)]; }
  while (S.craterTurn(b)) b.craters.push(S.craterTurn(b) === 'kid' ? [...Array(64).keys()].find((s) => S.craterFits(b, s)) : robotCrater(b, r));
  return b;
};

test('a battle on the screen agrees with the board, from both seats, until somebody wins', () => {
  for (const bot of [0, 1]) for (let g = 0; g < 4; g += 1) {
    const b = battle('normal', bot);
    b.seed = g;
    assert.equal(new Set(b.craters).size, 4);
    R.startStarboard(b, g & 1);
    const p = S.positionOf(b);
    const r = random(g * 7 + bot);
    let n = 0;
    while (b.phase !== 'over') {
      assert.ok((n += 1) < 2000);
      const m = b.sides[b.side].ai ? robotMove(b) : bestMove(p, 'normal', r);
      if (b.sides[b.side].ai) {
        assert.deepEqual(robotMove(b), m, 'asked again, it says the same');
        const w = moveWords(b, m, 1 - bot, (f) => f.job);
        assert.match(w.words, /[A-H][1-8]/);
        assert.match(starboardMap(b, 1 - bot, [LOOK.rangers, LOOK.ember], { order: m }), /^<svg/);
      }
      S.make(p, m);
      assert.ok(S.playMove(b, m));
      if (b.phase === 'over') break;
      const now = S.positionOf(b);
      assert.deepEqual([[...now.at], [...now.b], now.quiet, now.up, now.across, now.lost], [[...p.at], [...p.b], p.quiet, p.up, p.across, p.lost]);
    }
    assert.equal(p.over, b.winner);
  }
});

test('names of squares are read from the kid\'s own seat', () => {
  assert.equal(S.squareName(0, 0), 'A1');
  assert.equal(S.squareName(63, 1), 'A1');
  assert.equal(S.squareName(sq('d5'), 1), 'E4');
});

test('the robot takes a hero it can take and sees a win; every level is better than the one below', () => {
  const p = pos({ hero: 'a1', line: 'd1' }, { hero: 'd4', heavy: 'h7' });
  for (const l of ['normal', 'hard']) assert.equal(bestMove(p, { ...LEVELS[l], miss: 0 }, random(1)).take[0], 6, l);
  const wins = (a, b) => { let w = 0; for (let g = 0; g < 16; g += 1) { const r = random(g * 3 + 1); const q = S.position([...randomSetup(0, r), ...randomSetup(1, r)], [18, 29, 34, 45], (g >> 1) & 1); const seat = g & 1; while (q.over === null) S.make(q, bestMove(q, (q.up === seat) ? a : b, r)); w += q.over === 'tie' ? 0.5 : q.over === seat ? 1 : 0; } return w; };
  assert.ok(wins('normal', 'easy') > 9, 'normal beats easy');
  assert.ok(wins({ ...LEVELS.hard, most: 4000 }, 'normal') > 9, 'hard beats normal');
});

test('a paper piece for a figure not made yet only steps and jumps', () => {
  const plain = (p, ...jobs) => { for (const j of jobs) p.plain[JOBS.indexOf(j)] = true; return p; };
  assert.deepEqual(shots(plain(pos({ hero: 'a1', line: 'd1' }, { hero: 'h8', heavy: 'd4' }), 'line'), 0, 'line'), []);
  assert.equal(steps(of(plain(pos({ hero: 'a1', leader: 'h1' }, { hero: 'h8' }), 'leader'), 0, 'leader')), 'g1 g2 h2');
  assert.equal(steps(of(plain(pos({ hero: 'a1', spec: 'h1' }, { hero: 'h8' }), 'spec'), 0, 'spec')), 'g1 g2 h2');
  assert.deepEqual(of(plain(pos({ hero: 'a1', leader: 'c3' }, { hero: 'h8', line: 'd4' }), 'leader'), 0, 'leader').filter((m) => m.take.length).map((m) => m.via.length), [1], 'by jumping, not by landing');
  const p = pos({ hero: 'd4', spec: 'e4' }, { hero: 'h8', line: 'd6' }, [], 1);
  assert.deepEqual(shots(p, 1, 'line'), []);
  assert.deepEqual(shots(plain(p, 'hero'), 1, 'line'), ['hero'], 'no Bodyguard');
});

test('a kid says the squares: one move, a jump that may go on, or no move at all; a piece can be put right', () => {
  const b = battle('easy', 1);
  R.startStarboard(b, 0);
  const at = { hero: 'a1', line: 'a3' }; const foe = { hero: 'h8', heavy: 'b4', sharp: 'd6' };
  b.craters = [];
  for (const f of b.figs) { const s = (f.side ? foe : at)[f.job]; f.sq = s ? sq(s) : null; }
  const line = b.figs.find((f) => f.side === 0 && f.job === 'line');
  assert.deepEqual(S.moveSaid(b, line, [sq('h5')]), { no: true });
  assert.equal(S.moveSaid(b, line, [sq('a4')]).move.to, sq('a4'));
  const one = S.moveSaid(b, line, [sq('c5')]);
  assert.equal(one.more, true); assert.equal(one.move.take.length, 1, 'it may stop there');
  assert.equal(S.moveSaid(b, line, [sq('c5'), sq('e7')]).move.take.length, 2);
  const heavy = b.figs.find((f) => f.side === 1 && f.job === 'heavy');
  assert.equal(S.putAt(b, line.id, sq('b4')), heavy.id);
  assert.deepEqual([line.sq, heavy.sq], [sq('b4'), sq('a3')]);
  assert.equal(S.putAt(b, line.id, sq('b8')), null, 'on the far row it would be picked up');
});
