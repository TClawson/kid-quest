// How an ocean animal swims (js/craftswim.js): each kind's own stroke, slow travels along and up and
// down inside the room it is given, turning by swinging past you, its own acts, sleep and pokes, and the
// same life from the same seed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PAGES } from '../js/craftpages.js';
import { partMasks } from '../js/craftpage.js';
import { makeLive, drawLive, LiveBrain, RATE } from '../js/craftlive.js';
import { STROKES, SWIMS, swimsFor, SwimBrain, brainOf, poseOf, isAct } from '../js/craftswim.js';

const HUES = ['#e07b28', '#c9403a', '#3f9a4c', '#3568c9', '#8a56b8', '#f2d83b', '#7b4a2b', '#2b8a8a'];
function flatLook(t) {
  const m = partMasks(t); const px = new Uint8Array(m.w * m.h);
  for (let k = 0; k < px.length; k += 1) px[k] = m.owner[k] ? ((m.owner[k] - 1) % HUES.length) + 1 : 0;
  return { w: m.w, h: m.h, pal: HUES, px, ink: m.ink };
}
const REEF = PAGES.filter((p) => p.moves === 'swim'); const lives = new Map(REEF.map((t) => [t.id, makeLive(flatLook(t), t, 64)]));
const DT = 1 / RATE;

test('a swimmer gets a swimmer\'s mind, a walker the walker\'s', () => {
  for (const L of lives.values()) assert.ok(brainOf(L) instanceof SwimBrain);
  const fox = PAGES.find((p) => p.id === 'oak-fox'); assert.ok(brainOf(makeLive(flatLook(fox), fox, 56)) instanceof LiveBrain);
  assert.ok(isAct('cruise') && isAct('pounce') && !isAct('fly-to-the-moon'));
  assert.equal(new Set(REEF.map((t) => t.swim)).size, REEF.length, 'each has a stroke of its own');
  for (const t of REEF) assert.equal(lives.get(t.id).geom.swim, t.swim);
});

test('it stays in the room and the depth it is given, gets about in both, and turns to face where it goes', () => {
  for (const [id, L] of lives) {
    const b = brainOf(L, 4); const xs = []; const ys = []; let wrong = 0; let last = 0; let turned = 0;
    for (let i = 0; i < 12 * 150; i += 1) {
      const o = b.update(DT, { travels: true, room: [-150, 170], depth: [-30, 40] });
      assert.ok(o.x >= -150 && o.x <= 170 && o.y >= -30 && o.y <= 40, `${id}: ${o.x}, ${o.y}`);
      assert.ok(Math.abs(o.moved) <= 8, `${id}: no jumps (${o.moved})`);
      if (o.act === 'cruise' && Math.abs(o.moved) > 0.8 && Math.sign(o.moved) !== o.facing) wrong += 1;
      if (o.act === 'turn') turned += 1;
      last = o.x; xs.push(o.x); ys.push(o.y);
    }
    assert.ok(Math.max(...xs) - Math.min(...xs) > 120, `${id} went ${Math.max(...xs) - Math.min(...xs)} along`);
    assert.ok(Math.max(...ys) - Math.min(...ys) > 20, `${id} went ${Math.max(...ys) - Math.min(...ys)} up and down`);
    if (STROKES[L.geom.swim].round) { assert.ok(turned === 0, `${id} has no front and never turns`); } else { assert.ok(turned > 3, `${id} turned ${turned} times`); assert.ok(wrong < 40, `${id} swam backwards ${wrong} times`); }
    assert.ok(Number.isFinite(last));
  }
});

test('in haste it swims faster, still without jumps', () => {
  for (const [id, L] of lives) {
    const far = (haste) => { const b = brainOf(L, 4); b.steer(400, 0); let o; for (let i = 0; i < 48; i += 1) { o = b.update(DT, { travels: true, room: [-10, 400], depth: [-20, 20], want: 'cruise', now: i === 0, haste }); assert.ok(Math.abs(o.moved) <= 12, `${id}: ${o.moved}`); } return o.x; };
    assert.ok(far(3) > 1.7 * far(1), `${id}: ${far(1)} and ${far(3)} in haste`);
  }
});

test('one that does not travel stays where it is', () => {
  for (const [id, L] of lives) { const b = brainOf(L, 2); for (let i = 0; i < 400; i += 1) { const o = b.update(DT, { travels: false, room: [-100, 100], depth: [-20, 20] }); assert.deepEqual([o.x, o.y], [0, 0], id); } }
});

test('every act of a swimmer fits its body, can be asked for, shows something and ends', () => {
  for (const [id, L] of lives) {
    const names = swimsFor(L.geom); assert.ok(names.length >= 5, `${id}: ${names}`);
    for (const name of names) {
      assert.ok(SWIMS[name], name); const b = brainOf(L, 3); let seen = 0;
      for (let i = 0; i < 240; i += 1) { const o = b.update(DT, { travels: true, room: [-80, 80], depth: [-20, 20], want: i ? null : name, now: !i }); if (o.act === name) { seen += 1; const f = drawLive(L, o.pose); assert.ok(f.data.some((v, j) => j % 4 === 3 && v), `${id}, ${name}: drawn`); } else if (seen) break; }
      assert.ok(seen > 0, `${id} does ${name} when asked`);
      assert.ok(poseOf(L, name), `${id}: a still of ${name}`);
    }
  }
  assert.ok(Object.values(STROKES).every((s) => s.beat > 0 && s.speed > 0));
});

test('it sleeps hanging still while it is told to, wakes after, and answers a poke', () => {
  for (const [id, L] of lives) {
    const b = brainOf(L, 6); let o;
    for (let i = 0; i < 60; i += 1) o = b.update(DT, { travels: true, room: [-80, 80], depth: [-20, 20], asleep: true });
    assert.equal(o.act, 'sleep', id); assert.equal(o.pose.eyes, 'shut'); const at = [o.x, o.y];
    for (let i = 0; i < 120; i += 1) o = b.update(DT, { travels: true, room: [-80, 80], depth: [-20, 20], asleep: true });
    assert.equal(o.act, 'sleep'); assert.ok(Math.hypot(o.x - at[0], o.y - at[1]) < 6, `${id} drifted ${o.x - at[0]}, ${o.y - at[1]}`);
    o = b.update(DT, { travels: true, asleep: false }); assert.equal(o.act, 'wake');
    for (let i = 0; i < 60; i += 1) o = b.update(DT, { travels: false });
    o = b.update(DT, { travels: false, poke: true }); assert.ok(['happy', 'startle'].includes(o.act), `${id}: ${o.act}`);
  }
});

test('the hermit crab hides whole in its shell and comes out again, on the sand all the while', () => {
  const L = lives.get('reef-hermit'); const b = brainOf(L, 3); const seen = (f) => { let n = 0; for (let i = 3; i < f.data.length; i += 4) if (f.data[i]) n += 1; return n; };
  const shell = seen(drawLive(L, { tucked: true })); const out = seen(drawLive(L)); assert.ok(shell > 0.4 * out && shell < 0.8 * out, `${shell} of ${out} pixels are shell`);
  const sizes = []; let o = b.update(DT, { travels: false, want: 'hide', now: true }); while (o.act === 'hide' && sizes.length < 200) { sizes.push(seen(drawLive(L, o.pose))); o = b.update(DT, { travels: false }); }
  assert.ok(sizes.filter((n) => Math.abs(n - shell) < 0.02 * shell).length > 8, `only its shell for a while: ${sizes}`); assert.ok(sizes[sizes.length - 1] > 0.85 * out, `and out again: ${sizes}`);
});

test('an ocean animal shuts its whole eye, not only the pupil', () => {
  for (const t of REEF.filter((p) => p.eyes?.length)) {
    const m = partMasks(t); m.eyes.forEach((e, i) => { const [x, y] = e.map(Math.floor); const pupil = m.lids[i].filter((k) => m.ink[k]).length; assert.ok(m.lids[i].includes(y * m.w + x)); assert.ok(m.lids[i].length > 1.4 * pupil, `${t.id}: ${pupil} of ${m.lids[i].length}`); });
  }
});

test('the same seed lives the same life; another seed another', () => {
  const L = lives.get('reef-turtle'); const run = (seed) => { const b = brainOf(L, seed); const out = []; for (let i = 0; i < 600; i += 1) { const o = b.update(DT, { travels: true, room: [-90, 90], depth: [-20, 20] }); out.push(`${o.act}${o.x},${o.y}`); } return out.join('|'); };
  assert.equal(run(9), run(9)); assert.notEqual(run(9), run(10));
});
