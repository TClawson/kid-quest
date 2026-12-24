// The computer player for Portal Skirmish (js/skirmishai.js): it only does what the rules allow, plays
// every mission to its end, gives the same order when it is asked twice, and its levels differ.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/battlerules.js';
import { robotStep, doStep, LEVELS } from '../js/skirmishai.js';
import { SQUAD_JOBS, KIT_SQUADS, JOBS } from '../js/tablegames.js';

/** A whole battle between two levels; returns the winner. */
function play(levels, mission, seed, squads, jobs = JOBS.slice(1, 4)) {
  const b = R.newBattle('skirmish', squads.map((sq, i) => ({ name: sq, squad: sq, ai: levels[i], figs: jobs.map((j) => ({ r: SQUAD_JOBS[sq][j], p: 0 })) })), seed);
  assert.deepEqual(b.sides.map((s) => s.ai), levels);
  R.setMission(b, mission); R.startSkirmish(b);
  for (let n = 0; b.phase !== 'over'; n += 1) {
    assert.ok(n < 3000, `${mission} never ended`);
    if (b.phase === 'roll') { if (b.round > 12) return 'tie'; R.rollFirst(b); continue; }
    if (b.shot) { if (R.reroll(b)) R.useReroll(b); if (b.shot.stage === 'hit') R.rollSaves(b); else R.finishShot(b); continue; }
    const s = robotStep(b, levels[b.side]);
    if (n % 9 === 0) assert.deepEqual(robotStep(JSON.parse(JSON.stringify(b)), levels[b.side]), s, 'asked again, the same order');
    assert.ok(doStep(b, s), `${mission}: the rules allow ${JSON.stringify(s)}`);
  }
  return b.winner;
}

test('it plays every mission with every squad, by the rules, to the end', () => {
  assert.deepEqual(Object.keys(LEVELS), ['easy', 'normal', 'hard']);
  R.MISSION_IDS.forEach((m, i) => { for (let n = 0; n < 2; n += 1) play(['normal', 'hard'], m, 100 * i + n, [KIT_SQUADS[(i + 2 * n) % 5], KIT_SQUADS[(i + 3 * n + 1) % 5]], n ? JOBS : undefined); });
});

test('hard beats easy nearly always', () => {
  let won = 0;
  for (let n = 0; n < 18; n += 1) {
    const flip = n % 2;
    const w = play(flip ? ['easy', 'hard'] : ['hard', 'easy'], R.MISSION_IDS[n % 6], 31 * n + 5, ['rangers', 'rangers']);
    won += w === flip ? 1 : 0;
  }
  assert.ok(won >= 13, `${won} of 18`);
});
