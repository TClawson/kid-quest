import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, defaultTasks, addDays } from '../js/logic.js';
import { CRITTERS } from '../js/critters.js';
import { LITTLE_MAPS, JAR_MAX, newLittle, playsLittle, starsEarned, jarStars, spendStar, littleFreeOn, nextPuzzle, advancePuzzle, readyToMoveUp, puzzleStage, setPuzzleStage, stageLayout, guestMaps, isGuestMap, toggleGuestMap, leaveGuestMap, GUEST_MAX, roundAnimal, mapOf, cleanPuzzle, recordRound, roundStats, ROUNDS_KEPT, nextAnimal, earnSticker, puzzleSize, voiceOf } from '../js/littlerules.js';

const day = '2026-11-25';
function family({ since = addDays(day, -2), on = true } = {}) {
  const s = emptyState();
  const tasks = defaultTasks();
  const kid = { id: 'kid_a', name: 'A', tasks, startDate: addDays(day, -30), buddy: { species: 'cat', outfit: {} }, owned: [] };
  if (on) { kid.littleGames = true; kid.little = newLittle(since); }
  s.kids.push(kid);
  return { s, kid, tasks };
}
const done = (s, key, ids, status = 'done') => {
  s.log[key] = s.log[key] || {};
  s.log[key].kid_a = { tasks: Object.fromEntries(ids.map((id) => [id, { status }])) };
};

test('every map has six real animals, each with a voice', () => {
  const ids = new Set(CRITTERS.map((c) => c.id));
  assert.equal(Object.keys(LITTLE_MAPS).length, 14);
  for (const [map, m] of Object.entries(LITTLE_MAPS)) {
    assert.equal(m.animals.length, 6, map);
    assert.equal(m.voices.length, 6, map);
    assert.equal(new Set(m.animals).size, 6, `${map}: no repeats`);
    // a map's animals come with the photo train's critters (until then the game uses the meadow's)
    if (['bg-west', 'bg-zion', 'bg-pirate'].includes(map) && !CRITTERS.some((c) => c.map === map)) continue;
    for (const a of m.animals) {
      assert.ok(ids.has(a), `${a} is a real critter`);
      assert.equal(CRITTERS.find((c) => c.id === a).map, map, `${a} lives on ${map}`);
    }
  }
  assert.equal(voiceOf('fjord-otter'), 'whistle');
});

test('stars count chores done since the switch went on, not before and not waiting for a parent', () => {
  const { s, kid, tasks } = family();
  done(s, addDays(day, -5), tasks.slice(0, 3).map((t) => t.id)); // before the switch
  done(s, addDays(day, -1), tasks.slice(0, 2).map((t) => t.id));
  done(s, day, [tasks[0].id]);
  s.log[day].kid_a.tasks[tasks[1].id] = { status: 'pending' };
  assert.equal(starsEarned(s, kid, day), 3);
  assert.equal(jarStars(s, kid, day), 3);
});

test('a kid without the switch has no stars and cannot spend', () => {
  const { s, kid, tasks } = family({ on: false });
  done(s, day, tasks.map((t) => t.id));
  assert.equal(playsLittle(kid), false);
  assert.equal(jarStars(s, kid, day), 0);
  assert.equal(spendStar(s, kid, day), false);
});

test('spending takes one star out, and an empty jar says no', () => {
  const { s, kid, tasks } = family();
  done(s, day, tasks.slice(0, 2).map((t) => t.id));
  assert.equal(spendStar(s, kid, day), true);
  assert.equal(jarStars(s, kid, day), 1);
  assert.equal(spendStar(s, kid, day), true);
  assert.equal(spendStar(s, kid, day), false);
  assert.equal(jarStars(s, kid, day), 0);
  assert.equal(kid.little.visits, 2);
});

test('the jar holds ten; using a full jar leaves nine, not all the extra stars', () => {
  const { s, kid, tasks } = family({ since: addDays(day, -3) });
  for (let i = 0; i < 3; i += 1) done(s, addDays(day, -i), tasks.slice(0, 5).map((t) => t.id)); // 15 earned
  assert.equal(jarStars(s, kid, day), JAR_MAX);
  assert.equal(spendStar(s, kid, day), true);
  assert.equal(jarStars(s, kid, day), JAR_MAX - 1);
});

test('new animals come first; after that any of the map\'s six', () => {
  const kid = { little: newLittle(day) };
  const seen = new Set();
  for (let i = 0; i < 6; i += 1) {
    const a = nextAnimal(kid, 'bg-fjord', () => 0.5);
    assert.ok(!seen.has(a));
    seen.add(a);
    earnSticker(kid, a);
  }
  assert.equal(seen.size, 6);
  assert.ok(LITTLE_MAPS['bg-fjord'].animals.includes(nextAnimal(kid, 'bg-fjord', () => 0.99)));
  // an unknown map falls back to the meadow
  assert.ok(LITTLE_MAPS['bg-meadow'].animals.includes(nextAnimal({}, 'bg-nowhere')));
});

test('meeting an animal again fills a heart (up to three); gold stays gold', () => {
  const kid = { little: newLittle(day) };
  assert.deepEqual(earnSticker(kid, 'meadow-frog'), { gold: false, hearts: 0 });
  assert.deepEqual(earnSticker(kid, 'meadow-frog', true), { gold: true, hearts: 1 });
  earnSticker(kid, 'meadow-frog'); earnSticker(kid, 'meadow-frog');
  assert.deepEqual(kid.little.stickers['meadow-frog'], { gold: true, hearts: 3 });
});

test('puzzles grow from 2 to 4 to 6 pieces', () => {
  assert.deepEqual(puzzleSize(0), [2, 1]);
  assert.deepEqual(puzzleSize(3), [2, 2]);
  assert.deepEqual(puzzleSize(8), [3, 2]);
});

test('on a family vacation day the little games are free: no star used, no limit', () => {
  const { s, kid, tasks } = family();
  done(s, day, tasks.slice(0, 1).map((t) => t.id)); // one star in the jar
  s.settings.vacation = { on: true, days: { [day]: true } };
  assert.equal(littleFreeOn(s, day), true);
  assert.equal(littleFreeOn(s, addDays(day, 1)), false);
  for (let i = 0; i < 5; i += 1) assert.equal(spendStar(s, kid, day), true);
  assert.equal(jarStars(s, kid, day), 1, 'the jar keeps its star for after the vacation');
  assert.equal(kid.little.visits, 5);
  // the day after, visits cost a star again
  assert.equal(spendStar(s, kid, addDays(day, 1)), true);
  assert.equal(spendStar(s, kid, addDays(day, 1)), false);
});

test('now and then an animal visits from a sibling\'s map', () => {
  const kid = { little: newLittle(day) };
  // a low roll brings a visitor, a high one keeps her own map
  const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };
  const visit = roundAnimal(kid, 'bg-meadow', ['bg-fjord', 'bg-meadow'], seq(0.05, 0, 0));
  assert.equal(visit.theme, 'bg-fjord');
  assert.equal(mapOf(visit.id), 'bg-fjord');
  const home = roundAnimal(kid, 'bg-meadow', ['bg-fjord'], seq(0.9, 0));
  assert.equal(home.theme, 'bg-meadow');
  // no siblings (or only her own map): always her own animals
  assert.equal(roundAnimal(kid, 'bg-ocean', [], seq(0)).theme, 'bg-ocean');
  assert.equal(roundAnimal(kid, 'bg-ocean', ['bg-ocean'], seq(0)).theme, 'bg-ocean');
});

test('a clean puzzle: few wrong drops and little help', () => {
  assert.equal(cleanPuzzle({ pieces: 6, wrong: 2, helped: 1 }), true);
  assert.equal(cleanPuzzle({ pieces: 6, wrong: 3 }), false);
  assert.equal(cleanPuzzle({ pieces: 2, wrong: 1 }), false);
  assert.equal(cleanPuzzle({ pieces: 4, wrong: 0, helped: 2 }), false);
});

test('rounds are kept (the last twenty) and counted for the parent', () => {
  const kid = { little: newLittle(day) };
  for (let i = 0; i < 25; i += 1) recordRound(kid, 'bakery', { day: addDays(day, i % 3), ok: i % 2 === 0 });
  recordRound(kid, 'bakery', { day, ok: false, left: true });
  assert.equal(kid.little.rounds.bakery.length, ROUNDS_KEPT);
  const st = roundStats(kid, 'bakery');
  assert.equal(st.played, 10);
  assert.equal(st.left, 1);
  assert.equal(st.ok, 5); // rounds 16, 18, 20, 22 and 24
  assert.equal(st.days, 3);
  assert.deepEqual(roundStats(kid, 'puzzle'), { played: 0, ok: 0, left: 0, days: 0 });
});

test('guest maps: up to two, only while she plays the little games, never hers to keep', () => {
  const { kid } = family();
  kid.buddy.outfit = { background: 'bg-ocean' };
  const own = ['bg-meadow', 'bg-ocean'];
  assert.equal(toggleGuestMap(kid, 'bg-rainbow'), true);
  assert.equal(toggleGuestMap(kid, 'bg-castle'), true);
  assert.equal(toggleGuestMap(kid, 'bg-fjord'), false, `no more than ${GUEST_MAX}`);
  assert.deepEqual(guestMaps(kid), ['bg-rainbow', 'bg-castle']);
  // she goes to visit rainbow land
  kid.homeMap = 'bg-ocean'; kid.buddy.outfit.background = 'bg-rainbow';
  assert.equal(leaveGuestMap(kid, own), false, 'a guest map she may visit stays');
  // little games off: no guest maps, and she's back home
  delete kid.littleGames;
  assert.deepEqual(guestMaps(kid), []);
  assert.equal(isGuestMap(kid, 'bg-rainbow'), false);
  assert.equal(leaveGuestMap(kid, own), true);
  assert.equal(kid.buddy.outfit.background, 'bg-ocean');
  // back on, and a parent takes rainbow land away while she's there
  kid.littleGames = true; kid.buddy.outfit.background = 'bg-rainbow';
  toggleGuestMap(kid, 'bg-rainbow');
  assert.equal(leaveGuestMap(kid, own), true);
  assert.equal(kid.buddy.outfit.background, 'bg-ocean');
  // a map of her own never moves
  assert.equal(leaveGuestMap(kid, own), false);
});

const pz = (dayKey, ok, extra = {}) => ({ day: dayKey, ok, pieces: 6, ...extra });

test('puzzles: Level 1 to 2a after 12 rounds over 3 days with 8 of the last 10 clean', () => {
  const kid = { littleGames: true, little: { ...newLittle(day), puzzles: 12 } };
  kid.little.rounds = { puzzle: Array.from({ length: 11 }, (_, i) => pz(addDays(day, i % 3), true)) };
  assert.equal(readyToMoveUp(kid), false, 'only 11 rounds');
  kid.little.rounds.puzzle.push(pz(day, false));
  kid.little.rounds.puzzle.push(pz(day, false));
  assert.equal(readyToMoveUp(kid), true, '13 rounds, 8 of the last 10 clean');
  kid.little.rounds.puzzle.push(pz(day, false));
  assert.equal(readyToMoveUp(kid), false, 'only 7 of the last 10');
  // all on one day doesn't do it
  const one = { littleGames: true, little: { ...newLittle(day), puzzles: 12, rounds: { puzzle: Array.from({ length: 12 }, () => pz(day, true)) } } };
  assert.equal(readyToMoveUp(one), false);
  // shadow and familiar rounds don't count
  kid.little.rounds.puzzle = Array.from({ length: 12 }, (_, i) => pz(addDays(day, i % 3), true, i < 3 ? { shadow: true } : {}));
  assert.equal(readyToMoveUp(kid), false);
});

test('puzzles: each step of Level 2 after 4 clean rounds, and a parent can hold her', () => {
  const kid = { littleGames: true, little: { ...newLittle(day), puzzles: 20, pstage: '2a', rounds: { puzzle: [] } } };
  for (let i = 0; i < 3; i += 1) kid.little.rounds.puzzle.push(pz(day, true, { stage: '2a' }));
  kid.little.rounds.puzzle.push(pz(day, true, { stage: '1', familiar: true }));
  assert.equal(advancePuzzle(kid), null);
  kid.little.rounds.puzzle.push(pz(day, true, { stage: '2a' }));
  assert.equal(advancePuzzle(kid), '2b');
  assert.equal(kid.little.pNew, '2b');
  assert.deepEqual(stageLayout('2c'), { cols: 3, rows: 3, jigsaw: true, ghost: 'outline' });
  setPuzzleStage(kid, '2b', true);
  for (let i = 0; i < 4; i += 1) kid.little.rounds.puzzle.push(pz(day, true, { stage: '2b' }));
  assert.equal(advancePuzzle(kid), null, 'held');
  setPuzzleStage(kid, '2b', false);
  assert.equal(advancePuzzle(kid), '2c');
  assert.equal(advancePuzzle(kid), null, '2c is the top for now');
});

test('puzzles: the next round (familiar, shadow match, the hand showing how)', () => {
  const kid = { littleGames: true, little: { ...newLittle(day), puzzles: 20, pstage: '2a', rounds: { puzzle: [] } } };
  const R = kid.little.rounds.puzzle;
  let p = nextPuzzle(kid, 0, 0);
  assert.equal(p.stage, '2a'); assert.equal(p.jigsaw, true); assert.equal(p.demo, true); assert.equal(p.shadow, false, 'no shadows until the jigsaw is known');
  // new to Level 2: the last round of a visit is a familiar one (six square pieces)
  p = nextPuzzle(kid, 2, 0.9);
  assert.equal(p.familiar, true); assert.equal(p.jigsaw, false); assert.equal(p.cols * p.rows, 6);
  for (let i = 0; i < 6; i += 1) R.push(pz(day, true, { stage: '2a' }));
  p = nextPuzzle(kid, 2, 0.9);
  assert.equal(p.familiar, false); assert.equal(p.demo, false);
  assert.equal(nextPuzzle(kid, 0, 0.1).shadow, true, 'about one in three is a shadow match');
  assert.equal(nextPuzzle(kid, 0, 0.1).demo, true, 'the first shadow matches are shown');
  // two hard rounds, or leaving in the middle: a familiar one next
  R.push(pz(day, false, { stage: '2a' })); R.push(pz(day, false, { stage: '2a' }));
  assert.equal(nextPuzzle(kid, 0, 0.9).familiar, true);
  R.push(pz(day, true, { stage: '1', familiar: true }));
  assert.equal(nextPuzzle(kid, 0, 0.9).familiar, false, 'then back to the new level');
  R.push({ day, ok: false, left: true, stage: '2a' });
  assert.equal(nextPuzzle(kid, 0, 0.9).familiar, true);
  // Level 1 is as before
  assert.equal(puzzleStage({ little: {} }), '1');
  assert.equal(nextPuzzle({ little: { puzzles: 0 } }).cols, 2);
});
