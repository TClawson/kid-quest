// The rope engine (js/ropekit.js) and the first knots (js/knots.js): crossings found and put in
// order, marks checked, the knot determinant, the snug picture, and the guide's steps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layKnot, checkKnot, crossingOrder, crossingSequence, knotDeterminant, determinantOf, linkSum, ropeSteps, ropeGuide } from '../js/ropekit.js';
import { OVERHAND, FIGURE_EIGHT, SQUARE, BOWLINE, stopperKnotsGuide, squareKnotGuide, bowlineGuide } from '../js/knots.js';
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

// ---------- the square knot ----------

// the same picture with other marks: [the yellow rope's, the green rope's]
const marked = (knot, marks, more = {}) => ({ ...knot, ...more, ropes: knot.ropes.map((r, i) => ({ ...r, marks: marks[i] })) });
// the second half knot (the top row of crossings) tied like the first: a granny
const GRANNY = marked(SQUARE, ['UOUOUO', 'OUOUOU']);

test('the square knot: six crossings, every one between the two ropes, the green end over, under, over twice', () => {
  for (const snug of [false, true]) {
    const lay = layKnot(SQUARE, { snug });
    assert.deepEqual(lay.errors, []);
    assert.equal(lay.crossings.length, 6);
    assert.deepEqual(crossingOrder(lay), [[1, 2, 3, 4, 5, 6], [3, 2, 1, 6, 5, 4]], 'yellow meets them left to right and back; green the other way');
    assert.equal(crossingSequence(lay), '1U 2O 3U 4U 5O 6U | 3O 2U 1O 6O 5U 4O +++---');
    assert.equal(crossingSequence(lay), SQUARE.seq);
    for (const c of lay.crossings) assert.notEqual(c.v[0].rope, c.v[1].rope, 'no rope crosses itself');
    assert.deepEqual(lay.visits[1].map((v) => v.mark).join(''), 'OUOOUO', 'right over left and under (and up), then left over right and under (and up)');
  }
  assert.deepEqual(checkKnot(SQUARE), []);
  assert.throws(() => determinantOf(SQUARE), /one rope/);
});

test('square or granny: the ropes wind around each other 0 times in a square knot, 6 in a granny', () => {
  for (const snug of [false, true]) assert.equal(linkSum(layKnot(SQUARE, { snug })), 0);
  // each half knot alone is three crossings of one hand: the first +3, the second -3
  const hands = crossingSequence(layKnot(SQUARE)).split(' ').pop();
  assert.equal(hands, '+++---');
  // the granny: nothing wrong with its marks, each crossing once over and once under
  for (const snug of [false, true]) {
    const lay = layKnot(GRANNY, { snug });
    assert.deepEqual(lay.errors, []);
    assert.equal(linkSum(lay), 6);
    assert.equal(crossingSequence(lay).split(' ').pop(), '++++++');
  }
  const why = checkKnot(GRANNY).join('\n');
  assert.match(why, /the crossings run .*, not 1U 2O 3U 4U 5O 6U \| 3O 2U 1O 6O 5U 4O \+\+\+---: this is another knot/, 'the written sequence refuses it');
  // without the written sequence the link sum alone refuses it, loose and snug
  const alone = checkKnot({ ...GRANNY, seq: null });
  assert.deepEqual(alone, ['the ropes wind around each other +6, not 0: one half is tied the wrong way round (a granny knot)', 'snug: the ropes wind around each other +6, not 0: one half is tied the wrong way round (a granny knot)']);
  assert.throws(() => ropeSteps(GRANNY), /square: .*granny|square: .*another knot/, 'a granny is never drawn as a square knot');
  assert.throws(() => ropeSteps({ ...GRANNY, seq: null }), /a granny knot/);
  // the other granny (the first half tied like the second) is the mirror one: -6
  const other = marked(SQUARE, ['OUOUOU', 'UOUOUO'], { seq: null });
  assert.equal(linkSum(layKnot(other)), -6);
  assert.match(checkKnot(other).join('\n'), /wind around each other -6, not 0/);
  // one crossing the wrong way up: +2 or -2, refused too
  const slip = marked(SQUARE, ['OOUUOU', 'OUUOUO'], { seq: null });
  assert.deepEqual(layKnot(slip).errors, []);
  assert.equal(Math.abs(linkSum(layKnot(slip))), 2);
  assert.ok(checkKnot(slip).length > 0);
  // what the sum cannot tell, the written sequence does: the mirror square knot (left over right
  // first) winds 0 times as well, and is refused only because its picture is another one
  const mirror = marked(SQUARE, ['OUOOUO', 'UOUUOU']);
  assert.equal(linkSum(layKnot(mirror)), 0);
  assert.deepEqual(checkKnot({ ...mirror, seq: null }), []);
  assert.match(checkKnot(mirror).join('\n'), /this is another knot/);
  // a rope that crosses only itself has nothing to wind around
  assert.equal(linkSum(layKnot(OVERHAND)), 0);
});

test('the square knot pulled snug is the same knot, and tighter', () => {
  const [loose, tight] = [layKnot(SQUARE), layKnot(SQUARE, { snug: true })];
  assert.equal(crossingSequence(tight), crossingSequence(loose));
  assert.deepEqual(crossingOrder(tight), crossingOrder(loose));
  loose.ropes.forEach((r, i) => assert.ok(tight.ropes[i].len < r.len, `rope ${i + 1} is shorter`));
  // a snug picture with the green rope drawn in a mirror is refused
  const wrong = { ...SQUARE, ropes: [SQUARE.ropes[0], { ...SQUARE.ropes[1], snug: SQUARE.ropes[1].snug.map(([x, y]) => [x, 140 - y]) }] };
  assert.ok(checkKnot(wrong).some((e) => /^snug: /.test(e)));
});

test('the square knot\'s steps: two ropes, two red ends, one move a picture, at most fourteen words', () => {
  const steps = ropeSteps(SQUARE);
  assert.equal(steps.length, 6);
  assert.ok(SQUARE.steps.length >= 4 && SQUARE.steps.length <= 7);
  assert.deepEqual(steps.map((s) => count(s.svg, /data-crossing=/g)), [0, 2, 2, 4, 6, 6], 'a crossing shows once both its ropes are there');
  steps.forEach((s, k) => {
    const last = k === steps.length - 1;
    assert.match(s.svg, /^<svg class="gk-pic gk-rope" viewBox="0 0 200 140"/);
    assert.ok(wordCount(s.words) <= MAX_WORDS, `step ${k + 1}: ${wordCount(s.words)} words`);
    assert.equal(count(s.svg, /rk-arrow/g) > 0, !last, 'an arrow for the next move on every picture but the last');
    assert.ok(!/NaN|undefined/.test(s.svg), 'no broken numbers');
    assert.equal(count(s.svg, /stroke="#e03131"/g), 2, 'both working ends are red');
    assert.match(s.svg, /#5fae7e/, 'the green rope');
    assert.match(s.svg, /stroke="#e4f6ea" stroke-width="3.4"/, 'with dots, not twist marks: the ropes differ in gray too');
    assert.match(s.svg, /stroke="#b47a22" stroke-width="1.15"/, 'the yellow rope keeps its twist marks');
  });
  // one rope moves at a time: green, yellow, green, green
  const moved = steps.slice(1, 5).map((s, k) => s.to.map((e, i) => e > steps[k].to[i] + 1));
  assert.deepEqual(moved, [[false, true], [true, false], [false, true], [false, true]]);
  // in the green rope's first move the arrow goes over the yellow end and dives under the yellow rope
  assert.ok(count(steps[0].svg, /stroke="#1864c7"/g) >= 3, 'the arrow is drawn in pieces: it dives');
});

test('the guide "Square knot": on the shelf after the stopper knots, with two ropes on its card', () => {
  const guide = squareKnotGuide();
  assert.deepEqual(checkGuide(guide), []);
  assert.equal(guide.steps.length, 1 + SQUARE.steps.length);
  assert.equal(guide.steps[0].title, 'What you need');
  assert.match(guide.steps[0].svg, /two ropes or thick cords/);
  assert.match(guide.steps[0].svg, /#5fae7e/, 'the card shows the second rope too');
  for (const s of guide.steps) assert.ok(wordCount(s.words) <= 14, s.words);
  const ids = guide.steps.flatMap((s) => [...s.svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
  assert.equal(new Set(ids).size, ids.length, 'no id twice on the printed page');
  assert.deepEqual(GUIDES.filter((g) => !g.paint).map((g) => g.id), ['pixel-buddy', 'sketch-fox', 'stopper-knots', 'square-knot', 'bowline', 'starboard', 'portal-skirmish']);
  const info = GUIDES.find((g) => g.id === 'square-knot');
  assert.equal(info.title, 'Square knot');
  assert.deepEqual(info.make({}).steps.map((s) => s.title), guide.steps.map((s) => s.title));
  assert.equal(info.badge.pic.length, 5);
  for (const row of info.badge.pic) { assert.equal(row.length, 5); for (const ch of row) assert.ok(ch === '.' || info.badge.pal[ch], `badge color ${ch}`); }
  // the stopper knots' card is as it was: one rope
  assert.match(stopperKnotsGuide().steps[0].svg, /a rope or a thick cord/);
});

test('an arrow for a move that crosses itself dives under its own path', () => {
  // the whole loop is one move: the arrow meets itself where the rope will cross
  const moving = (marks) => ({ ...LOOP, crossings: 1, ropes: [{ ...LOOP.ropes[0], marks }], steps: [{ to: 0.8, title: 'A rope', words: 'Lay it flat.' }, { title: 'A loop', words: 'Make a loop.' }] });
  const cased = (svg) => count(svg, /stroke="#fffdf6" stroke-width="7.8"/g); // the pieces of arrow drawn on top
  const [under, over] = ['OU', 'UO'].map((m) => { assert.deepEqual(checkKnot(moving(m)), []); return ropeSteps(moving(m))[0].svg; });
  assert.equal(count(under, /data-crossing=/g), 0, 'no rope crosses yet: only the arrow does');
  assert.equal(cased(under), 2, 'the end will go under: the arrow stops at its own path and goes on behind it');
  assert.equal(cased(over), 2, 'the end will go over: the earlier part of the arrow is the one that is cut');
  assert.notEqual(under, over);
  // the overhand's arrows never cross themselves: one piece, two where it dives under the rope, the two pull arrows
  assert.deepEqual(ropeSteps(OVERHAND).map((s) => cased(s.svg)), [1, 2, 2, 0]);
});

// ---------- the bowline ----------

// the same picture with one crossing the other way up (both its marks swapped)
function flipped(knot, n) {
  const lay = layKnot(knot);
  const marks = lay.visits[0].map((v) => (v.c.n === n ? (v.mark === 'O' ? 'U' : 'O') : v.mark)).join('');
  return withRope(knot, () => ({ marks }));
}

test('the bowline: seven crossings, met as the rabbit story says', () => {
  for (const snug of [false, true]) {
    const lay = layKnot(BOWLINE, { snug });
    assert.deepEqual(lay.errors, []);
    assert.equal(lay.crossings.length, 7);
    assert.deepEqual(crossingOrder(lay), [[1, 2, 3, 4, 5, 6, 2, 7, 5, 6, 1, 7, 3, 4]]);
    // the hole closes over the long part (2U ... 2O); the end comes up the hole (5U 6O), goes
    // behind the tree (1U) and back down the hole (7O 3O 4U)
    assert.equal(crossingSequence(lay), '1O 2U 3U 4O 5O 6U 2O 7U 5U 6O 1U 7O 3O 4U +-++--+');
    assert.equal(crossingSequence(lay), BOWLINE.seq);
  }
  assert.deepEqual(checkKnot(BOWLINE), []);
  // the picture stands the way the story is told: the tree comes down from the top, the rabbit
  // goes behind it above the hole, and the loop hangs below
  const lay = layKnot(BOWLINE);
  const [tree, hole] = [lay.crossings[0], lay.crossings[1]];
  assert.ok(BOWLINE.ropes[0].pts[0][1] < 0 && Math.abs(tree.x - hole.x) < 1 && tree.y < hole.y - 40, 'the tree stands up');
  assert.ok(Math.max(...lay.ropes[0].p.map((q) => q.y)) > hole.y + 120, 'the loop hangs below the hole');
  assert.throws(() => determinantOf(BOWLINE), /the working end is shut inside the knot/, 'its end finishes inside the loop: no determinant');
});

test('a wrong bowline is refused: in a mirror, the hole the wrong way up, the rabbit in front of the tree, the end outside', () => {
  const mirror = withRope(BOWLINE, (r) => ({ pts: r.pts.map(([x, y]) => [BOWLINE.box[0] - x, y]), snug: r.snug.map(([x, y]) => [BOWLINE.box[0] - x, y]) }));
  assert.deepEqual(layKnot(mirror).errors, [], 'nothing wrong with the mirror picture itself');
  assert.match(checkKnot(mirror).join('\n'), /the crossings run 1O 2U 3U 4O 5O 6U 2O 7U 5U 6O 1U 7O 3O 4U -\+--\+\+-, not .*: this is another knot/);
  assert.throws(() => ropeSteps(mirror), /bowline: .*another knot/);
  // the hole made with the long part on top (crossing 2), the end passed in front of the tree
  // (crossing 1), and any other single crossing the other way up
  for (const n of [1, 2, 3, 4, 5, 6, 7]) {
    const wrong = flipped(BOWLINE, n);
    assert.deepEqual(layKnot(wrong).errors, [], `crossing ${n} flipped is a picture one could draw`);
    assert.match(checkKnot(wrong).join('\n'), /this is another knot/, `crossing ${n} the other way up`);
    assert.throws(() => ropeSteps(wrong), /another knot/);
  }
  // the end must finish inside the loop: a knot that says otherwise is refused, and so is one whose end is outside
  assert.match(checkKnot({ ...BOWLINE, inside: false }).join('\n'), /the working end finishes inside the loop, and must finish outside it/);
  assert.match(checkKnot({ ...OVERHAND, inside: true }).join('\n'), /the working end finishes outside the loop, and must finish inside it/);
  const coil = { id: 'coil', box: [200, 140], inside: true, ropes: [{ marks: '', pts: [[8, 128], [150, 128], [188, 70], [100, 10], [20, 62], [62, 104], [122, 102], [142, 70], [100, 50]] }], steps: [{ title: 'Coil', words: 'Coil it.' }] };
  assert.deepEqual(checkKnot(coil), []);
});

test('the bowline pulled snug is the same knot, and its steps are four moves and the pull', () => {
  const [loose, tight] = [layKnot(BOWLINE), layKnot(BOWLINE, { snug: true })];
  assert.equal(crossingSequence(tight), crossingSequence(loose));
  assert.ok(tight.ropes[0].len < loose.ropes[0].len, 'and it is tighter');
  const steps = ropeSteps(BOWLINE);
  assert.equal(steps.length, 5);
  assert.deepEqual(steps.map((s) => count(s.svg, /data-crossing=/g)), [1, 3, 4, 7, 7], 'the hole; up the hole; behind the tree; down the hole; snug');
  steps.forEach((s, k) => {
    const last = k === steps.length - 1;
    assert.ok(wordCount(s.words) <= MAX_WORDS, `step ${k + 1}: ${wordCount(s.words)} words`);
    assert.equal(count(s.svg, /rk-arrow/g) > 0, !last, 'an arrow for the next move on every picture but the last');
    assert.equal(count(s.svg, /class="gk-draw" pathLength="1"/g), last ? 0 : 1);
    assert.ok(!/NaN|undefined/.test(s.svg), 'no broken numbers');
  });
  for (let k = 1; k < steps.length - 1; k += 1) assert.ok(steps[k].to[0] > steps[k - 1].to[0]);
});

test('the guide "Bowline": on the shelf after the square knot', () => {
  const guide = bowlineGuide();
  assert.deepEqual(checkGuide(guide), []);
  assert.equal(guide.steps.length, 1 + BOWLINE.steps.length);
  for (const s of guide.steps) assert.ok(wordCount(s.words) <= 14, s.words);
  const ids = guide.steps.flatMap((s) => [...s.svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
  assert.equal(new Set(ids).size, ids.length, 'no id twice on the printed page');
  const info = GUIDES.find((g) => g.id === 'bowline');
  assert.equal(info.title, 'Bowline');
  assert.deepEqual(info.make({}).steps.map((s) => s.title), guide.steps.map((s) => s.title));
  assert.equal(info.badge.pic.length, 5);
  for (const row of info.badge.pic) { assert.equal(row.length, 5); for (const ch of row) assert.ok(ch === '.' || info.badge.pal[ch], `badge color ${ch}`); }
});
