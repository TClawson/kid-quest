// The grass loop's rhythm (js/craftshow.js startPlay, playBeat, shown, moveSet): how a Craft
// House animal's frames are played, beat by beat. A walk goes on as it always has; a hop is
// six frames in the air and a sit; a bird on its perch stirs and then stands still; an animal
// blinks only while it stands, and turns round only on the ground.
import test from 'node:test';
import assert from 'node:assert/strict';
import { moveSet, startPlay, playBeat, shown } from '../js/craftshow.js';
import { STRIDE } from '../js/craftrig.js';

// Stand-in frames: all that the loop needs of a frame is to tell one from another.
const frame = (name) => ({ w: 4, h: 4, data: new Uint8ClampedArray(64), name });
const puppet = (n, more = {}) => ({ walk: Array.from({ length: n }, (_, i) => frame(`move ${i}`)), stand: frame('stand'), blink: frame('blink'), sleep: frame('sleep'), ...more });
const ANIMAL = { kind: 'animal', moves: 'walk' };
const WALKER = moveSet(puppet(4), ANIMAL);
const HOPPER = moveSet(puppet(6, { lift: [0, 4, 10, 14, 10, 3], step: [0, 3, 4, 4, 4, 2], hold: [2, 1, 1, 1, 1, 1], rest: 10 }), { kind: 'animal', moves: 'hop' });
const PERCHER = moveSet(puppet(4, { lift: [0, 0, 0, 0], step: [0, 0, 0, 0], hold: [4, 4, 2, 3], rest: 22 }), { kind: 'animal', moves: 'perch' });

/** Plays `beats` beats and tells each: { x, dir, name (the frame shown, by its stand-in name), lift }. */
function film(all, way, beats) {
  const P = startPlay(way); const out = [];
  for (let b = 0; b < beats; b += 1) {
    if (b) playBeat(P, all, way);
    const now = shown(P, all, way);
    const side = P.dir > 0 ? all.right : all.left;
    const name = now.frame === side.stand ? 'stand' : now.frame === side.blink ? 'blink' : `move ${side.walk.indexOf(now.frame)}`;
    out.push({ x: P.x, dir: P.dir, name, lift: now.lift });
  }
  return out;
}

test('a puppet that says nothing of how it is played walks a stride a frame, a beat each, with no rest', () => {
  assert.deepEqual([WALKER.right.step, WALKER.right.lift, WALKER.right.hold, WALKER.rest], [[STRIDE, STRIDE, STRIDE, STRIDE], [0, 0, 0, 0], [1, 1, 1, 1], 0]);
  const still = moveSet(puppet(4), { kind: 'animal', moves: 'perch' });
  assert.deepEqual(still.right.step, [0, 0, 0, 0]);
  assert.equal(moveSet(puppet(4), { kind: 'home' }).home, true);
  // what it is told is kept, and nonsense is not: a hold is at least a beat, nothing is negative
  const odd = moveSet(puppet(4, { lift: [0, -2, 3, 0], step: [1, -1, 2, 0], hold: [0, 2, 1, 1], rest: -3 }), ANIMAL);
  assert.deepEqual([odd.right.lift, odd.right.step, odd.right.hold, odd.rest], [[0, 0, 3, 0], [1, 0, 2, 0], [1, 2, 1, 1], 0]);
  assert.deepEqual(moveSet(puppet(4, { hold: [1, 2] }), ANIMAL).right.hold, [1, 1, 1, 1], 'a list of the wrong length is not used');
  // both ways hold the same frames turned round, sleep among them
  assert.notEqual(WALKER.left.stand, WALKER.right.stand); assert.equal(WALKER.left.walk.length, 4); assert.ok(WALKER.right.sleep && WALKER.left.sleep);
});

test('a walk goes on as it always has: a frame and a stride a beat, a stop to blink, a rest and a turn at each end', () => {
  // the walk's loop as it was first written, told again here on its own
  const old = (end, beats) => {
    const P = { x: 0, dir: 1, i: 0, steps: 0, pause: 0, turn: false, blink: false }; const out = [];
    for (let b = 0; b < beats; b += 1) {
      if (b) {
        P.blink = false;
        if (P.pause) {
          P.pause -= 1;
          if (P.pause === 3) P.blink = true;
          if (!P.pause && P.turn) { P.dir = -P.dir; P.turn = false; }
        } else {
          P.i += 1; P.steps += 1; P.x += P.dir * STRIDE;
          if (P.x >= end || P.x <= 0) { P.x = Math.max(0, Math.min(end, P.x)); P.pause = 10; P.turn = true; } else if (P.steps % 24 === 0) P.pause = 6;
        }
      }
      out.push({ x: P.x, dir: P.dir, name: P.blink ? 'blink' : P.pause ? 'stand' : `move ${P.i % 4}`, lift: 0 });
    }
    return out;
  };
  for (const end of [77, 120, 31]) assert.deepEqual(film(WALKER, { travels: true, end, mid: false, stay: false }, 600), old(end, 600), `a strip with ${end} pixels to walk`);
  assert.equal(startPlay({ travels: true, end: 80, mid: true }).x, 40, 'the reveal starts it in the middle');
});

test('a hop: six frames up and down, forward only in the air, then a sit; it turns after landing, never in the air', () => {
  const way = { travels: true, end: 40, mid: false, stay: false }; const f = film(HOPPER, way, 400);
  // the first round: the duck (shown from the start and for its two beats), the five frames of the hop, then the sit
  assert.deepEqual(f.slice(0, 8).map((b) => b.name), ['move 0', 'move 0', 'move 1', 'move 2', 'move 3', 'move 4', 'move 5', 'stand']);
  assert.deepEqual(f.slice(0, 8).map((b) => b.lift), [0, 0, 4, 10, 14, 10, 3, 0]);
  assert.deepEqual(f.slice(0, 8).map((b) => b.x), [0, 0, 3, 7, 11, 15, 17, 17]);
  assert.deepEqual(f.slice(7, 17).map((b) => b.name === 'stand' || b.name === 'blink'), Array(10).fill(true), 'it sits for its rest');
  assert.equal(f[17].name, 'move 0', 'and ducks again');
  for (let b = 1; b < f.length; b += 1) {
    if (f[b].x !== f[b - 1].x) assert.ok(f[b].lift > 0, `beat ${b}: it travels only off the ground`);
    if (f[b].dir !== f[b - 1].dir) assert.ok(f[b - 1].lift === 0 && (f[b - 1].name === 'stand' || f[b - 1].name === 'blink'), `beat ${b}: it turns after standing, on the ground`);
    if (f[b].name === 'blink') assert.equal(f[b].lift, 0, 'a blink on the ground');
    assert.ok(f[b].x >= 0 && f[b].x <= way.end, 'inside the strip');
  }
  assert.ok(f.some((b) => b.dir < 0) && f.slice(200).some((b) => b.dir > 0), 'it goes there and back');
  assert.ok(f.some((b) => b.name === 'blink'), 'it blinks now and then');
  assert.ok(f.filter((b) => b.name === 'blink').length <= f.length / 24 + 1, 'but not at every sit');
  assert.equal(f[0].dir, 1, 'it does not turn at the start, where it stands at the strip\'s first pixel');
  assert.equal(f[20].dir, 1);
});

test('a bird on its perch stays put: its frames for their holds, a long stand with a blink, and a turn now and then', () => {
  const way = { travels: false, end: 40, mid: true, stay: false }; const f = film(PERCHER, way, 400);
  assert.ok(f.every((b) => b.x === 20 && b.lift === 0), 'it stays where it is, on the ground');
  // each frame for its hold: 4, 4, 2 and 3 beats, then the stand for the rest, then round again
  assert.deepEqual(f.slice(0, 13).map((b) => b.name), [...Array(4).fill('move 0'), ...Array(4).fill('move 1'), 'move 2', 'move 2', 'move 3', 'move 3', 'move 3']);
  assert.deepEqual(f.slice(13, 35).map((b) => (b.name === 'blink' ? 'stand' : b.name)), Array(22).fill('stand'), 'then it stands still for its rest');
  assert.deepEqual(f.slice(35, 40).map((b) => b.name), [...Array(4).fill('move 0'), 'move 1'], 'and stirs again, each frame for its hold as before');
  const standing = f.filter((b) => b.name === 'stand' || b.name === 'blink').length;
  assert.ok(standing > 0.55 * f.length, `it stands most of the time (${standing} of ${f.length} beats)`);
  assert.ok(f.some((b) => b.name === 'blink'));
  for (let b = 1; b < f.length; b += 1) if (f[b].name === 'blink') assert.ok(f[b - 1].name === 'stand', 'it blinks out of its stand, never out of a stir');
  assert.ok(f.some((b) => b.dir < 0), 'it turns round now and then');
});

test('an animal told to stay stands, blinks and turns, and a home only stands', () => {
  const stay = film(HOPPER, { travels: false, end: 40, mid: true, stay: true }, 200);
  assert.ok(stay.every((b) => b.x === 20 && b.lift === 0 && (b.name === 'stand' || b.name === 'blink')));
  assert.ok(stay.some((b) => b.name === 'blink') && stay.some((b) => b.dir < 0));
  const home = film(moveSet(puppet(4), { kind: 'home' }), { travels: false, end: 40, mid: true, stay: false }, 100);
  assert.ok(home.every((b) => b.name === 'stand' && b.dir === 1 && b.x === 20));
});
