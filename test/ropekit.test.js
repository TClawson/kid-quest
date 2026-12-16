// The rope engine (js/ropekit.js) and the first knots (js/knots.js): crossings found and put in
// order, marks checked, the knot determinant, the snug picture, and the guide's steps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layKnot, checkKnot, crossingOrder, crossingSequence, knotDeterminant, determinantOf, ropeSteps, ropeGuide } from '../js/ropekit.js';
import { OVERHAND, FIGURE_EIGHT, stopperKnotsGuide } from '../js/knots.js';
import { checkGuide, wordCount, MAX_WORDS } from '../js/guidekit.js';
import { GUIDES } from '../js/craftguides.js';

const withRope = (knot, change) => ({ ...knot, ropes: knot.ropes.map((r) => ({ ...r, ...change(r) })) });
const count = (s, re) => (s.match(re) || []).length;

test('the overhand: three crossings, met 1 2 3 1 2 3, over and under in turn', () => {
  const lay = layKnot(OVERHAND);
  assert.deepEqual(lay.errors, []);
  assert.equal(lay.crossings.length, 3);
  assert.deepEqual(crossingOrder(lay), [[1, 2, 3, 1, 2, 3]]);
  assert.equal(crossingSequence(lay), '1U 2O 3U 1O 2U 3O ---');
  assert.deepEqual(checkKnot(OVERHAND), []);
});

test('the figure-eight: four crossings, met 1 2 3 4 2 1 4 3, over and under in turn', () => {
  const lay = layKnot(FIGURE_EIGHT);
  assert.deepEqual(lay.errors, []);
  assert.equal(lay.crossings.length, 4);
  assert.deepEqual(crossingOrder(lay), [[1, 2, 3, 4, 2, 1, 4, 3]]);
  assert.equal(crossingSequence(lay), '1O 2U 3O 4U 2O 1U 4O 3U --++');
  assert.deepEqual(checkKnot(FIGURE_EIGHT), []);
});

test('every crossing is met twice, and in order along the rope', () => {
  for (const knot of [OVERHAND, FIGURE_EIGHT]) for (const snug of [false, true]) {
    const lay = layKnot(knot, { snug });
    const seen = new Map();
    for (const v of lay.visits[0]) seen.set(v.c.n, (seen.get(v.c.n) || 0) + 1);
    assert.deepEqual([...seen.values()], lay.crossings.map(() => 2), knot.id);
    for (let k = 1; k < lay.visits[0].length; k += 1) assert.ok(lay.visits[0][k].s > lay.visits[0][k - 1].s);
    for (const c of lay.crossings) assert.ok(c.over === 0 || c.over === 1, 'one strand is over');
  }
});

test('a wrong mark string is refused, and says what is wrong', () => {
  const twice = withRope(OVERHAND, () => ({ marks: 'UOUOUU' }));
  assert.match(checkKnot(twice).join('\n'), /crossing 3 is marked under both times the rope meets it \(mark 3 and mark 6\): one must be O, the other U/);
  const short = withRope(OVERHAND, () => ({ marks: 'UOUOU' }));
  assert.match(checkKnot(short).join('\n'), /rope 1 meets 6 crossings but has 5 marks \("UOUOU"\)/);
  const odd = withRope(OVERHAND, () => ({ marks: 'UOUOUX' }));
  assert.match(checkKnot(odd).join('\n'), /marks are O \(over\) and U \(under\) only/);
  for (const bad of [twice, short, odd]) assert.throws(() => ropeSteps(bad), /overhand: /, 'a wrong knot is never drawn');
  // marks that agree with each other but tie another knot: the determinant tells
  const flipped = withRope(OVERHAND, () => ({ marks: 'OOUUUO' }));
  assert.match(checkKnot(flipped).join('\n'), /the knot determinant is 1, not 3/);
  // spaces, commas and small letters are fine
  assert.deepEqual(checkKnot(withRope(OVERHAND, () => ({ marks: 'u o u, o u o' }))), []);
});

test('the knot determinant: 3 for the overhand, 5 for the figure-eight, loose and snug', () => {
  for (const snug of [false, true]) {
    assert.equal(determinantOf(OVERHAND, { snug }), 3);
    assert.equal(determinantOf(FIGURE_EIGHT, { snug }), 5);
  }
});

test('flipping any single crossing changes the determinant', () => {
  for (const snug of [false, true]) {
    for (const n of [1, 2, 3]) assert.equal(determinantOf(OVERHAND, { snug, flip: n }), 1, `overhand, crossing ${n}: it falls apart`);
    for (const n of [1, 2, 3, 4]) assert.notEqual(determinantOf(FIGURE_EIGHT, { snug, flip: n }), 5, `figure-eight, crossing ${n}`);
  }
});

const LOOP = {
  id: 'loop', name: 'A loop', box: [200, 140],
  ropes: [{ marks: 'OU', pts: [[10, 80], [60, 80], [130, 72], [152, 40], [120, 12], [88, 36], [94, 80], [104, 128]] }],
  steps: [{ title: 'A loop', words: 'Make a loop.' }],
};

test('a loop that is no knot gives 1, whichever strand is on top', () => {
  assert.equal(layKnot(LOOP).crossings.length, 1);
  assert.deepEqual(checkKnot({ ...LOOP, crossings: 1, det: 1 }), []);
  assert.equal(determinantOf(LOOP), 1);
  assert.equal(determinantOf(withRope(LOOP, () => ({ marks: 'UO' }))), 1);
  assert.equal(determinantOf(LOOP, { flip: 1 }), 1);
  assert.match(checkKnot({ ...LOOP, det: 3 }).join('\n'), /the knot determinant is 1, not 3/);
  assert.match(checkKnot({ ...LOOP, crossings: 3 }).join('\n'), /1 crossings found, 3 expected/);
});

test('the determinant from crossings alone is exact', () => {
  assert.equal(knotDeterminant([], ''), 1);
  assert.equal(knotDeterminant([1, 1], 'OU'), 1);
  assert.equal(knotDeterminant([1, 2, 3, 1, 2, 3], 'OUOUOU'), 3);
  assert.equal(knotDeterminant([1, 2, 3, 1, 2, 3], 'UOOOUU'), 1, 'one crossing of the overhand flipped');
  assert.equal(knotDeterminant([1, 2, 3, 4, 2, 1, 4, 3], 'OUOUOUOU'), 5);
  assert.equal(knotDeterminant(['a', 'b', 'c', 'd', 'e', 'a', 'b', 'c', 'd', 'e'], 'OUOUOUOUOU'), 5, 'the five-crossing star');
  // a long twisted rope, 61 crossings: far past what floating point elimination keeps whole
  const n = 61;
  const order = [...Array(2 * n).keys()].map((k) => k % n);
  assert.equal(knotDeterminant(order, 'OU'.repeat(n)), n);
  assert.throws(() => knotDeterminant([1, 2, 1], 'OUO'), /met twice/);
  assert.throws(() => knotDeterminant([1, 1], 'OO'), /once over and once under/);
});

test('the snug picture is the same knot: the same crossings in the same order, the same way up', () => {
  for (const knot of [OVERHAND, FIGURE_EIGHT]) {
    assert.ok(knot.ropes[0].snug, `${knot.id} has a snug picture`);
    assert.equal(crossingSequence(layKnot(knot, { snug: true })), crossingSequence(layKnot(knot)), knot.id);
    assert.deepEqual(crossingOrder(layKnot(knot, { snug: true })), crossingOrder(layKnot(knot)), knot.id);
    assert.ok(layKnot(knot, { snug: true }).ropes[0].len < layKnot(knot).ropes[0].len, 'and it is tighter');
  }
  // a snug picture drawn in a mirror is another knot (the left-handed one): refused
  const mirror = withRope(OVERHAND, (r) => ({ snug: r.snug.map(([x, y]) => [x, 140 - y]) }));
  assert.match(checkKnot(mirror).join('\n'), /snug: the tight picture is not the loose knot/);
  // and so is the overhand's snug picture under the figure-eight
  const other = withRope(FIGURE_EIGHT, () => ({ snug: OVERHAND.ropes[0].snug }));
  assert.ok(checkKnot(other).length > 0);
});

test('grazes, near misses and crossings too close to draw are errors', () => {
  const two = (a, b, marks = ['O', 'U']) => ({ id: 't', box: [200, 140], ropes: [{ pts: a, marks: marks[0] }, { pts: b, marks: marks[1] }], steps: [{ title: 'T', words: 'Cross them.' }] });
  assert.deepEqual(checkKnot(two([[10, 70], [190, 70]], [[100, 10], [100, 130]])), [], 'a clean cross is fine');
  assert.match(checkKnot(two([[10, 70], [190, 70]], [[10, 58], [190, 82]])).join('\n'), /crossing 1 near \(100, 70\) is a graze: the strands meet at 8 degrees, and need 30/);
  assert.match(checkKnot(two([[10, 70], [190, 70]], [[10, 80], [190, 80]], ['', ''])).join('\n'), /rope 1 runs 10 from rope 2 near .* without crossing there \(a graze\)/);
  assert.match(checkKnot(two([[10, 70], [190, 70]], [[84, 10], [94, 70], [100, 110], [106, 70], [116, 10]], ['OU', 'UO'])).join('\n'), /crossings 1 and 2 are [\d.]+ apart[^:]*: too close to draw/);
  assert.match(checkKnot(two([[10, 70], [190, 70]], [[100, 10], [100, 82]])).join('\n'), /rope 2 ends on crossing 1: make the end longer/);
  assert.throws(() => ropeSteps(two([[10, 70], [190, 70]], [[10, 58], [190, 82]])), /graze/);
});

test('two ropes: crossings between them are found and marked; the determinant is for one rope', () => {
  const knot = {
    id: 'cross', box: [200, 140],
    ropes: [{ pts: [[20, 70], [180, 70]], marks: 'O' }, { pts: [[100, 12], [100, 128]], marks: 'U' }],
    objects: [{ kind: 'post', at: [40, 30], r: 10 }, { kind: 'ring', at: [160, 110], r: 12, front: [200, 340] }],
    steps: [{ to: [1, 0], title: 'One rope', words: 'Lay the first rope flat.' }, { title: 'The other', words: 'Lay the second rope under it.' }],
  };
  const lay = layKnot(knot);
  assert.deepEqual(crossingOrder(lay), [[1], [1]]);
  assert.equal(lay.crossings[0].over, 0, 'the first rope is over');
  assert.deepEqual(checkKnot(knot), []);
  const steps = ropeSteps(knot);
  assert.equal(count(steps[0].svg, /data-crossing=/g), 0, 'no crossing while one rope is missing');
  assert.match(steps[1].svg, /data-crossing="1" data-over="1"/);
  assert.match(steps[1].svg, /#93d3a2/, 'the second rope has its own color');
  assert.throws(() => determinantOf(knot), /one rope/);
  assert.match(checkKnot({ ...knot, ropes: [knot.ropes[0], { ...knot.ropes[1], marks: 'O' }] }).join('\n'), /crossing 1 is marked over both times .*mark 1 of rope 1 and mark 1 of rope 2/);
});

test('an end shut inside the knot cannot be joined far away: no determinant', () => {
  const coil = { id: 'coil', box: [200, 140], ropes: [{ marks: '', pts: [[8, 128], [150, 128], [188, 70], [100, 10], [20, 62], [62, 104], [122, 102], [142, 70], [100, 50]] }], steps: [{ title: 'Coil', words: 'Coil it.' }] };
  assert.deepEqual(layKnot(coil).errors, []);
  assert.throws(() => determinantOf(coil), /the working end is shut inside the knot/);
});

test('the steps: the rope laid so far, a crossing once both its strands are there, the new part drawing itself', () => {
  const crossingsShown = (knot) => ropeSteps(knot).map((s) => count(s.svg, /data-crossing=/g));
  assert.deepEqual(crossingsShown(OVERHAND), [0, 1, 3, 3]);
  assert.deepEqual(crossingsShown(FIGURE_EIGHT), [1, 2, 4, 4]);
  for (const knot of [OVERHAND, FIGURE_EIGHT]) {
    const steps = ropeSteps(knot);
    assert.equal(steps.length, knot.steps.length);
    steps.forEach((s, k) => {
      assert.match(s.svg, /^<svg class="gk-pic gk-rope" viewBox="0 0 200 140"/);
      assert.ok(wordCount(s.words) <= MAX_WORDS, `${knot.id} step ${k + 1}: ${wordCount(s.words)} words`);
      const last = k === steps.length - 1;
      assert.equal(count(s.svg, /class="gk-draw" pathLength="1"/g), last ? 0 : 1, 'the part laid in this step draws itself; the snug picture is whole');
      assert.equal(count(s.svg, /<mask id="rk-/g), last ? 0 : 1);
      assert.equal(count(s.svg, /rk-arrow/g) > 0, !last, 'an arrow for the next move on every picture but the last');
      assert.ok(!/NaN|undefined/.test(s.svg), 'no broken numbers');
      assert.equal(new Set(steps.map((x) => (x.svg.match(/mask id="([^"]+)"/) || [])[1]).filter(Boolean)).size, steps.length - 1, 'each picture has its own mask');
    });
    // each step lays more rope than the one before
    for (let k = 1; k < steps.length - 1; k += 1) assert.ok(steps[k].to[0] > steps[k - 1].to[0]);
  }
  // a step that stops on a crossing is refused
  const stops = { ...OVERHAND, steps: OVERHAND.steps.map((s, k) => (k === 1 ? { ...s, to: 10.1 } : s)) };
  assert.match(checkKnot(stops).join('\n'), /step 2 ends on crossing 1: move its end/);
  const wordy = { ...OVERHAND, steps: OVERHAND.steps.map((s, k) => (k === 0 ? { ...s, words: 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen' } : s)) };
  assert.match(checkKnot(wordy).join('\n'), /step 1: a title and at most 14 words \(15\)/);
});

test('the guide "Overhand and figure-eight": a whole guide of at most fourteen words a step, on the shelf', () => {
  const guide = stopperKnotsGuide();
  assert.deepEqual(checkGuide(guide), []);
  assert.equal(guide.steps.length, 1 + OVERHAND.steps.length + FIGURE_EIGHT.steps.length);
  assert.equal(guide.steps[0].title, 'What you need');
  for (const s of guide.steps) assert.ok(wordCount(s.words) <= 14, s.words);
  assert.deepEqual(guide.steps.slice(1).map((s) => s.knot), ['overhand', 'overhand', 'overhand', 'overhand', 'figure-eight', 'figure-eight', 'figure-eight', 'figure-eight']);
  const ids = guide.steps.flatMap((s) => [...s.svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
  assert.equal(new Set(ids).size, ids.length, 'no id twice on the printed page');
  const info = GUIDES.find((g) => g.id === 'stopper-knots');
  assert.equal(info.title, 'Overhand and figure-eight');
  assert.deepEqual(info.make({}).steps.map((s) => s.title), guide.steps.map((s) => s.title));
  assert.throws(() => ropeGuide({ id: 'x', title: 'X', knots: [{ ...OVERHAND, det: 5 }] }), /the knot determinant is 3, not 5/);
});
