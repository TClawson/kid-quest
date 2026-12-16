// The live Craft House animal (js/craftlive.js): the puppet on a skeleton, turned and stretched
// in whole pixels, and the brain that keeps it moving. Checked on looks made straight from the
// page masks (every part its own color), at full size and cut small.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PAGES } from '../js/craftpages.js';
import { partMasks } from '../js/craftpage.js';
import { makePuppet, drawFrame, shrinkLook, STAND, PAD } from '../js/craftrig.js';
import { makeLive, drawLive, fxPixels, LiveBrain, ACTS, actsFor, bringToLife, RATE } from '../js/craftlive.js';

const HUES = ['#e07b28', '#c9403a', '#3f9a4c', '#3568c9', '#8a56b8', '#f2d83b', '#7b4a2b', '#2b8a8a'];
/** A look with every part in its own flat color, as look B would be. */
function flatLook(t) {
  const m = partMasks(t); const px = new Uint8Array(m.w * m.h);
  for (let k = 0; k < px.length; k += 1) px[k] = m.owner[k] ? ((m.owner[k] - 1) % HUES.length) + 1 : 0;
  return { w: m.w, h: m.h, pal: HUES.slice(0, Math.min(HUES.length, t.parts.length)), px, ink: m.ink };
}
const ANIMALS = PAGES.filter((t) => t.kind === 'animal');
const lives = new Map();
const live = (t, long) => { const key = `${t.id} ${long}`; if (!lives.has(key)) lives.set(key, makeLive(flatLook(t), t, long)); return lives.get(key); };

/** How many separate pieces the frame's animal is in (pixels touching by a side or a corner are one). */
function islands(f) {
  const { w, h } = f; const seen = new Uint8Array(w * h); let count = 0;
  for (let s = 0; s < w * h; s += 1) {
    if (seen[s] || !f.data[4 * s + 3]) continue;
    count += 1; const st = [s]; seen[s] = 1;
    while (st.length) {
      const j = st.pop(); const x = j % w; const y = (j - x) / w;
      for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v += 1) for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u += 1) { const q = v * w + u; if (!seen[q] && f.data[4 * q + 3]) { seen[q] = 1; st.push(q); } }
    }
  }
  return count;
}
function onEdge(f) {
  for (let x = 0; x < f.w; x += 1) if (f.data[4 * x + 3] || f.data[4 * ((f.h - 1) * f.w + x) + 3]) return true;
  for (let y = 0; y < f.h; y += 1) if (f.data[4 * y * f.w + 3] || f.data[4 * (y * f.w + f.w - 1) + 3]) return true;
  return false;
}
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
/** A long run of a brain that is asked for every act in turn, poked and put to sleep: calls see(out, tick). */
function longRun(L, seed, see, ticks = 900) {
  const brain = new LiveBrain(L, seed); const names = actsFor(L.moves); const acts = new Set(); let at = 0;
  for (let i = 0; i < ticks; i += 1) {
    const o = brain.update(1 / RATE, { travels: true, room: [-60, 200], want: names[at % names.length], poke: i % 211 === 100 || i === 640, asleep: i >= 600 && i < 700 });
    if (o.act === names[at % names.length]) at += 1;
    acts.add(o.act); see(o, i);
  }
  return acts;
}

test('at rest a live puppet is craftrig\'s standing frame, pixel for pixel, on every page and when cut small', () => {
  for (const t of PAGES) {
    for (const long of [128, 64]) {
      const L = live(t, long); const f = drawLive(L);
      const look = long === 128 ? flatLook(t) : shrinkLook(flatLook(t), t, long); const old = drawFrame(makePuppet(look, t, long), STAND);
      const d = L.pad - PAD; let other = 0; let outside = 0;
      for (let y = 0; y < f.h; y += 1) {
        for (let x = 0; x < f.w; x += 1) {
          const u = x - d; const v = y - d; const i = 4 * (y * f.w + x);
          if (u < 0 || v < 0 || u >= old.w || v >= old.h) { if (f.data[i + 3]) outside += 1; continue; }
          const j = 4 * (v * old.w + u); for (let c = 0; c < 4; c += 1) if (f.data[i + c] !== old.data[j + c]) { other += 1; break; }
        }
      }
      assert.equal(other + outside, 0, `${t.id} at ${long}`);
      assert.equal(f.data[4 * (L.anchor[1] * f.w + L.anchor[0]) + 3] || 255, 255);
      assert.equal(L.ground, L.anchor[1] + 1);
    }
  }
});

test('the same seed lives the same life, another seed another', () => {
  const t = ANIMALS[0]; const L = live(t, 64);
  const run = (seed) => { const b = new LiveBrain(L, seed); const out = []; for (let i = 0; i < 240; i += 1) { const o = b.update(1 / RATE, { room: 100, poke: i === 90 }); out.push(`${o.act} ${o.x} ${o.lift} ${o.facing}`, drawLive(L, o.pose).data); } return out; };
  const a = run(4); const b = run(4); const c = run(5);
  assert.ok(a.every((v, i) => (typeof v === 'string' ? v === b[i] : same(v, b[i]))));
  assert.ok(a.some((v, i) => typeof v === 'string' && v !== c[i]));
});

for (const long of [128, 64]) {
  test(`a long run of every animal at ${long}: each frame inside its frame and the animal in one piece`, () => {
    for (const t of ANIMALS) {
      const L = live(t, long); let frames = 0; const torn = []; let far = 0; let high = 0;
      const acts = longRun(L, 2, (o, i) => {
        const f = drawLive(L, o.pose); frames += 1;
        assert.ok(!onEdge(f), `${t.id} ${o.act} tick ${i}: the animal touches the edge of its frame`);
        if (islands(f) !== 1) torn.push(`${o.act} ${i}`);
        assert.ok(o.x >= -60 && o.x <= 200, `${t.id}: left its room at ${o.x}`);
        far = Math.max(far, Math.abs(o.x)); high = Math.max(high, o.lift);
        assert.equal(o.pose.flip, o.facing < 0);
      });
      assert.deepEqual(torn, [], `${t.id}: torn in ${torn.length} of ${frames} frames`);
      for (const name of [...actsFor(t.moves), 'sleep', 'wake']) assert.ok(acts.has(name), `${t.id} never did ${name}`);
      assert.ok(acts.has('happy') || acts.has('startle'), `${t.id} did not answer a poke`);
      if (t.moves !== 'perch') assert.ok(far > 20 * L.k, `${t.id} went nowhere`);
      assert.ok(high > 5 * L.k, `${t.id} never left the ground`);
    }
  });
}

test('blinking shuts the eyes, a wink one of them, and asleep they stay shut', () => {
  for (const t of ANIMALS) {
    const L = live(t, 128); const open = drawLive(L); const shut = drawLive(L, { eyes: 'shut' }); const half = drawLive(L, { eyes: 'half' });
    const differ = (a, b) => { let c = 0; for (let j = 0; j < a.data.length; j += 4) if (a.data[j] !== b.data[j] || a.data[j + 1] !== b.data[j + 1] || a.data[j + 2] !== b.data[j + 2]) c += 1; return c; };
    const dark = (f) => { let c = 0; for (const e of L.eyes) for (const [x, y] of e.cells) { const j = 4 * (y * f.w + x); if (f.data[j + 3] && f.data[j] < 60 && f.data[j + 1] < 60) c += 1; } return c; };
    assert.ok(L.eyes.length > 0, t.id);
    assert.ok(dark(shut) < dark(half) && dark(half) < dark(open), `${t.id}: ${dark(open)} ${dark(half)} ${dark(shut)}`);
    assert.ok(differ(open, shut) < 400);
    if (L.eyes.length > 1) { const wink = drawLive(L, { eyes: ['open', 'shut'] }); assert.ok(dark(wink) > dark(shut) && dark(wink) < dark(open)); }
    let blinks = 0; let was = false; const b = new LiveBrain(L, 9);
    for (let i = 0; i < 600; i += 1) { const o = b.update(1 / RATE, { travels: false }); const is = o.pose.eyes === 'shut'; if (is && !was) blinks += 1; was = is; }
    assert.ok(blinks >= 8, `${t.id} blinked ${blinks} times in 50 seconds`);
    const s = new LiveBrain(L, 9); let o = null; for (let i = 0; i < 60; i += 1) o = s.update(1 / RATE, { asleep: true });
    assert.equal(o.act, 'sleep'); assert.equal(o.pose.eyes, 'shut'); assert.ok(o.pose.fx.some((f) => f.kind === 'z'));
    assert.ok(fxPixels(L, o.pose).length > 0);
  }
});

test('a brain keeps to its room, stays put when it may not travel, and a home stands still', () => {
  const fox = ANIMALS.find((t) => t.moves === 'walk'); const L = live(fox, 64);
  const b = new LiveBrain(L, 3); let lo = 0; let hi = 0; let turned = false;
  for (let i = 0; i < 1500; i += 1) { const o = b.update(1 / RATE, { room: [-40, 90] }); lo = Math.min(lo, o.x); hi = Math.max(hi, o.x); if (o.facing < 0) turned = true; }
  assert.ok(lo >= -40 && hi <= 90 && hi - lo > 60 && turned, `${lo} ${hi}`);
  const still = new LiveBrain(L, 3); for (let i = 0; i < 600; i += 1) assert.equal(still.update(1 / RATE, { travels: false }).x, 0);
  const one = new LiveBrain(L, 3); assert.equal(one.update(0).ticks, 1); assert.equal(one.update(0.01).ticks, 0); assert.equal(one.update(0.5).ticks, 6);
  const home = PAGES.find((t) => t.kind === 'home'); const H = bringToLife(flatLook(home), home, 64);
  const o = H.brain.update(1, {}); assert.equal(o.act, 'still'); assert.ok(same(drawLive(H.live, o.pose).data, drawLive(H.live).data));
  for (const a of Object.values(ACTS)) assert.equal(typeof a.run, 'function');
});

test('a walking foot on the ground does not skate', () => {
  const fox = ANIMALS.find((t) => t.moves === 'walk'); const L = live(fox, 128); const b = new LiveBrain(L, 1);
  // the lowest row of the near front leg's color in the frame, and the middle of it along the ground
  const lowOf = (f) => { for (let y = f.h - 1; y >= 0; y -= 1) for (let x = 0; x < f.w; x += 1) if (f.data[4 * (y * f.w + x) + 3]) return y; return -1; };
  let worst = 0; let last = null; let steps = 0;
  for (let i = 0; i < 80; i += 1) {
    const o = b.update(1 / RATE, { want: 'walk' }); if (o.act !== 'walk') { last = null; continue; }
    const lg = o.pose.legs['leg-fn']; const f = drawLive(L, o.pose); assert.equal(lowOf(f), L.anchor[1]);
    const foot = o.x - o.facing * Math.sin((lg.rot * Math.PI) / 180) * L.geom.leg['leg-fn'];   // where the foot is in the world
    if (last !== null && !lg.lift && !last.lift && o.facing === last.facing) { worst = Math.max(worst, Math.abs(foot - last.foot)); steps += 1; }
    last = { foot, lift: lg.lift, facing: o.facing };
  }
  assert.ok(steps > 6 && worst <= 1.5, `a standing foot slid ${worst.toFixed(2)} px in ${steps} steps`);
});
