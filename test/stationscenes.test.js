// The buddy station's chore scenes (js/stationscenes.js): pure functions of their inputs, every
// chore role, phase and species draws, and the roles map to the right scene. No browser: the
// scenes paint bytes, and the room comes from houseart.js through a stand-in canvas.
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.ImageData ??= class { constructor(data, w, h) { this.data = data; this.width = w; this.height = h; } };

const { SCENE, sceneRoles, sceneFor, sceneCycle, PHASES, GENERIC, paintScene, drawScene, sceneWindow } = await import('../js/stationscenes.js');
const { SPECIES } = await import('../js/items.js');
const { ROOM } = await import('../js/houseart.js');
const { HOUSE_CHORES } = await import('../js/houserules.js');
const { SET_CHORES } = await import('../js/choresets.js');

const kidOf = (species, extra = {}) => ({ id: 'k1', color: '#4dabf7', owned: [], home: {}, buddy: { species, outfit: {} }, ...extra });
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const species = SPECIES.map((s) => s.id);
const ALL = [...sceneRoles, GENERIC];
const SCENE_IDS = [...new Set(ALL.map(sceneFor))];

test('the scene is a square of 64 art pixels, inside the room', () => {
  assert.deepEqual(SCENE, { w: 64, h: 64 });
  for (const role of ALL) {
    const w = sceneWindow({ role, kid: kidOf('fox') });
    assert.equal(w.w, SCENE.w); assert.equal(w.h, SCENE.h);
    assert.ok(w.x >= 0 && w.y >= 0 && w.x + w.w <= ROOM.W && w.y + w.h <= ROOM.H, `${role}: the window ${JSON.stringify(w)} is inside the room`);
  }
});

test('the chore roles map to their scenes; the rest have none', () => {
  assert.deepEqual([...sceneRoles].sort(), ['bed', 'books', 'clothes', 'dressed', 'dust', 'floor', 'pajamas', 'shower', 'teeth', 'teeth-night', 'vacuum']);
  assert.equal(sceneFor('bed'), 'bed');
  assert.equal(sceneFor('teeth'), 'teeth');
  assert.equal(sceneFor('teeth-night'), 'teeth');
  assert.equal(sceneFor('dressed'), 'dressed');
  assert.equal(sceneFor('pajamas'), 'dressed');
  for (const role of ['clothes', 'floor', 'books', 'shower', 'vacuum', 'dust']) assert.equal(sceneFor(role), role);
  for (const role of ['toys', 'laundry', 'chore-of-the-week', '', undefined, null, 'constructor', '__proto__']) {
    assert.equal(sceneFor(role), null, String(role));
    assert.equal(paintScene({ role, kid: kidOf('fox'), t: 0 }), null);
    assert.equal(sceneWindow({ role }), null);
  }
});

test('a cycle of work beats lasts 20 to 30 seconds', () => {
  for (const role of ALL) {
    const s = sceneCycle(role) / 12;
    assert.ok(s >= 20 && s <= 30, `${role}: ${s} s`);
  }
  assert.equal(sceneCycle('laundry'), 0);
});

test('every role, phase and species draws a whole, opaque frame', () => {
  for (const role of ALL) {
    for (const sp of species) {
      const kid = kidOf(sp);
      for (const phase of PHASES) {
        for (const t of [0, 700, 4100, 9300, 17777, 26000, 61000]) {
          const d = paintScene({ kid, role, t, part: (t % 1000) / 1000, phase, finishT: t % 3500, phaseT: t, seed: 3 });
          assert.equal(d.length, SCENE.w * SCENE.h * 4);
          for (let i = 3; i < d.length; i += 4) if (d[i] !== 255) assert.fail(`${role} ${sp} ${phase} t=${t}: a see-through pixel`);
        }
      }
    }
  }
});

test('a frame is a pure function of its inputs: no clock, no Math.random', () => {
  const random = Math.random; const now = Date.now; const perf = performance.now;
  Math.random = () => { throw new Error('Math.random'); };
  Date.now = () => { throw new Error('Date.now'); };
  performance.now = () => { throw new Error('performance.now'); };
  try {
    for (const role of SCENE_IDS) {
      for (const phase of PHASES) {
        const o = { kid: kidOf('puppy'), role, t: 12345, part: 0.4, phase, finishT: 1800, phaseT: 400, seed: 7 };
        assert.ok(same(paintScene(o), paintScene({ ...o })), `${role} ${phase} repeats exactly`);
      }
    }
  } finally {
    Math.random = random; Date.now = now; performance.now = perf;
  }
});

test('the seed changes which silly beat comes when, not whether the frame draws', () => {
  for (const role of SCENE_IDS) {
    let differ = 0;
    for (let t = 0; t < 120000; t += 2500) {
      const o = { kid: kidOf('fox'), role, t, part: 0.5, phase: 'work' };
      if (!same(paintScene({ ...o, seed: 1 }), paintScene({ ...o, seed: 2 }))) differ += 1;
    }
    assert.ok(differ > 0, `${role}: another seed gives another order of gags`);
  }
});

test('the scene follows the kid: species, color and bed', () => {
  const o = { role: 'bed', t: 3000, part: 0.3, phase: 'work', seed: 1 };
  const fox = paintScene({ ...o, kid: kidOf('fox') });
  assert.ok(!same(fox, paintScene({ ...o, kid: kidOf('panda') })), 'another buddy');
  assert.ok(!same(fox, paintScene({ ...o, kid: kidOf('fox', { owned: ['home-bed-quilt'], home: { bed: 'home-bed-quilt' } }) })), 'another bed');
  const teeth = { role: 'teeth', t: 3000, part: 0.3, phase: 'work', seed: 1 };
  assert.ok(!same(paintScene({ ...teeth, kid: kidOf('fox') }), paintScene({ ...teeth, kid: kidOf('fox', { color: '#e03131' }) })), 'the step stool in the kid\'s color');
});

test('a buddy in its outfit draws; gear, instruments and the wand stay at home', () => {
  const outfit = { hat: 'hat-crown', neck: 'neck-scarf', face: 'face-star', hand: 'hand-wand', music: 'music-keyboard', sport: 'sport-boat', background: 'bg-space' };
  for (const role of ['bed', 'teeth', 'dressed']) {
    const d = paintScene({ role, kid: kidOf('cat', { buddy: { species: 'cat', outfit } }), t: 5000, part: 0.5, phase: 'work' });
    const plain = paintScene({ role, kid: kidOf('cat', { buddy: { species: 'cat', outfit: { hat: 'hat-crown', neck: 'neck-scarf', face: 'face-star' } } }), t: 5000, part: 0.5, phase: 'work' });
    assert.ok(same(d, plain), `${role}: the wand, the keyboard, the boat and the background are left out`);
  }
});

test('odd inputs still draw: no kid, progress past the end, an unknown phase, no times', () => {
  for (const role of ALL) {
    for (const o of [{}, { part: 7, phase: 'nope' }, { t: -50, part: -1 }, { phase: 'finish' }, { phase: 'quiet' }, { t: NaN, part: NaN, seed: 'x' }]) {
      assert.equal(paintScene({ role, ...o }).length, SCENE.w * SCENE.h * 4, `${role} ${JSON.stringify(o)}`);
    }
  }
});

test('drawScene puts the frame on a canvas at one art pixel per canvas pixel', () => {
  const put = [];
  const ctx = { createImageData: (w, h) => new ImageData(new Uint8ClampedArray(w * h * 4), w, h), putImageData: (img, x, y) => put.push([img, x, y]) };
  assert.equal(drawScene(ctx, { role: 'teeth', kid: kidOf('fox'), t: 1000, part: 0.2 }), true);
  assert.equal(drawScene(ctx, { role: 'teeth', kid: kidOf('fox'), t: 1100, part: 0.2 }), true);
  assert.equal(put.length, 2);
  assert.equal(put[0][0], put[1][0], 'the image is made once and reused');
  assert.deepEqual([put[0][0].width, put[0][0].height, put[0][1], put[0][2]], [64, 64, 0, 0]);
  assert.equal(drawScene(ctx, { role: 'laundry', kid: kidOf('fox') }), false);
  assert.equal(put.length, 2);
});

test('every house chore, and the house link of every chore in a set, has a scene', () => {
  for (const c of HOUSE_CHORES) assert.notEqual(sceneFor(c.id), null, c.id);
  for (const c of Object.values(SET_CHORES)) if (c.house) assert.notEqual(sceneFor(c.house), null, c.key);
});

test('the mess shrinks with the song but its last bit waits for the finish', () => {
  // the frame at the very end of the song differs from the finish's held pose, where it is all done
  for (const role of ['clothes', 'floor', 'books', 'shower', 'vacuum', 'dust']) {
    const kid = kidOf('fox');
    const early = paintScene({ kid, role, t: 9000, part: 0, phase: 'work' });
    const late = paintScene({ kid, role, t: 9000, part: 1, phase: 'work' });
    const done = paintScene({ kid, role, t: 9000, part: 1, phase: 'finish', finishT: 3500 });
    assert.ok(!same(early, late), `${role}: progress shows`);
    assert.ok(!same(late, done), `${role}: not finished before the finish`);
  }
});

test('the generic helper scene is there when asked for, and never picked by itself', () => {
  assert.equal(GENERIC, 'generic');
  assert.equal(sceneFor(GENERIC), 'generic');
  assert.ok(!sceneRoles.includes(GENERIC), 'not one of the house roles');
  assert.equal(sceneFor('feed-the-cat'), null);
  assert.equal(paintScene({ role: 'feed-the-cat', kid: kidOf('fox'), t: 0 }), null);
  const kid = kidOf('fox');
  const late = paintScene({ kid, role: GENERIC, t: 5000, part: 1, phase: 'work' });
  const done = paintScene({ kid, role: GENERIC, t: 5000, part: 1, phase: 'finish', finishT: 3500 });
  assert.ok(!same(late, done), 'the last star waits for the finish');
});
