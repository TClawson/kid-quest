// The live Craft House animal (js/craftlive.js): the puppet on a skeleton, turned and stretched
// in whole pixels, and the brain that keeps it moving. Checked on looks made straight from the
// page masks (every part its own color), at full size and cut small.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PAGES } from '../js/craftpages.js';
import { partMasks } from '../js/craftpage.js';
import { makePuppet, drawFrame, shrinkLook, STAND, PAD } from '../js/craftrig.js';
import { makeLive, drawLive, fxPixels, LiveBrain, ACTS, actsFor, bringToLife, RATE } from '../js/craftlive.js';
import { hollowLong, LIVE_LONG } from '../js/craftrules.js';

const HUES = ['#e07b28', '#c9403a', '#3f9a4c', '#3568c9', '#8a56b8', '#f2d83b', '#7b4a2b', '#2b8a8a'];
/** A look with every part in its own flat color, as look B would be. */
function flatLook(t) {
  const m = partMasks(t); const px = new Uint8Array(m.w * m.h);
  for (let k = 0; k < px.length; k += 1) px[k] = m.owner[k] ? ((m.owner[k] - 1) % HUES.length) + 1 : 0;
  return { w: m.w, h: m.h, pal: HUES.slice(0, Math.min(HUES.length, t.parts.length)), px, ink: m.ink };
}
/** The fox, owl and frog, run at 128 and 64 and through every act; every animal page is also run at the sizes it is shown at (below). */
const ANIMALS = PAGES.filter((t) => ['oak-fox', 'oak-owl', 'oak-frog'].includes(t.id));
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
  const brain = new LiveBrain(L, seed); const names = actsFor(L.moves, L.geom); const acts = new Set(); let at = 0;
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
      for (const name of [...actsFor(t.moves, L.geom), 'sleep', 'wake']) assert.ok(acts.has(name), `${t.id} never did ${name}`);
      assert.ok(acts.has('happy') || acts.has('startle'), `${t.id} did not answer a poke`);
      if (t.moves !== 'perch') assert.ok(far > 20 * L.k, `${t.id} went nowhere`);
      assert.ok(high > 5 * L.k, `${t.id} never left the ground`);
    }
  });
}

test('every animal page lives at the sizes it is shown at (its Oak Hollow size and the strip\'s): inside its frame, whole in nearly every frame', () => {
  for (const t of PAGES.filter((q) => q.kind === 'animal')) {
    for (const long of new Set([hollowLong(t), LIVE_LONG])) {
      const L = live(t, long); let frames = 0; let torn = 0;
      const acts = longRun(L, 2, (o, i) => {
        const f = drawLive(L, o.pose); frames += 1;
        assert.ok(!onEdge(f), `${t.id} at ${long}, ${o.act} tick ${i}: the animal touches the edge of its frame`);
        if (islands(f) !== 1) torn += 1;
      });
      assert.ok(torn <= frames / 100, `${t.id} at ${long}: torn in ${torn} of ${frames} frames`);
      assert.ok(acts.has('sleep'), `${t.id} at ${long} never slept`);
    }
  }
});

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

// ---------- bodies the live pages do not have yet: made-up pages of plain boxes ----------

const box = (x0, y0, x1, y1) => `M ${x0} ${y0} L ${x1} ${y0} L ${x1} ${y1} L ${x0} ${y1} Z`;
const part = (id, role, z, b, pivot) => ({ id, role, z, d: box(...b), pivot });
const page = (id, moves, parts) => ({ id, n: 900, name: id, kind: 'animal', zone: 'oak', fact: 'Made up for a test.', home: 'oak-den', size: 's', moves, parts, lines: [], fills: [], guides: [], eyes: [], feet: 196 });
/** A bird that walks on two long legs. */
const WADER = page('test-wader', 'walk', [
  part('leg-far', 'leg-ff', 0, [90, 140, 98, 196], [94, 146]), part('leg', 'leg-fn', 1, [110, 140, 118, 196], [114, 146]),
  part('body', 'body', 2, [70, 110, 140, 150], [105, 130]), part('wing', 'wing', 3, [76, 114, 120, 140], [116, 120]), part('head', 'head', 4, [128, 80, 160, 120], [140, 112]),
]);
/** A furry hopper with a small tail, and one with a bushy tail that sits up and holds something. */
const BUNNY = page('test-bunny', 'hop', [
  part('ear', 'ear', 0, [140, 90, 148, 122], [144, 118]), part('tail', 'tail', 1, [62, 150, 76, 164], [74, 157]),
  part('body', 'body', 2, [70, 140, 140, 190], [105, 165]), part('haunch', 'leg-bn', 3, [76, 160, 110, 196], [92, 168]), part('paw', 'leg-fn', 4, [124, 170, 136, 196], [130, 176]),
  part('head', 'head', 5, [130, 116, 164, 150], [140, 140]),
]);
const NUTKIN = page('test-nutkin', 'hop', [
  part('tail', 'tail', 0, [50, 90, 96, 192], [92, 184]), part('ear', 'ear', 1, [128, 84, 136, 104], [132, 100]),
  part('body', 'body', 2, [88, 120, 136, 190], [112, 160]), part('haunch', 'leg-bn', 3, [92, 164, 130, 196], [108, 172]),
  part('nut', 'leg-fn', 4, [146, 128, 160, 142], [134, 136]), part('arm', 'leg-fn', 5, [126, 130, 152, 140], [134, 136]),
  part('head', 'head', 6, [120, 96, 156, 128], [134, 120]),
]);
/** A butterfly: one wing behind the body and two wing parts in front of it, all on one pivot. */
const FLUTTER = page('test-flutter', 'perch', [
  part('wing-far', 'wing', 0, [70, 70, 136, 170], [134, 160]), part('leg-far', 'leg-ff', 1, [136, 170, 142, 196], [139, 174]),
  part('body', 'body', 2, [80, 158, 150, 178], [126, 168]), part('wing', 'wing', 3, [60, 80, 138, 168], [134, 160]), part('border', 'wing', 4, [60, 80, 74, 168], [134, 160]),
  part('leg', 'leg-fn', 5, [124, 170, 130, 196], [127, 174]), part('head', 'head', 6, [136, 152, 166, 176], [146, 166]),
]);
const SIZES = [44, 56, 72];

test('a walker strides out and bobs at every size, and its feet stay on the ground', () => {
  const fox = ANIMALS.find((t) => t.moves === 'walk');
  for (const long of SIZES) {
    const L = live(fox, long); const b = new LiveBrain(L, 1); let swing = 0; const dips = new Set(); let reach = [Infinity, -Infinity]; let ticks = 0;
    for (let i = 0; i < 120 && ticks < 40; i += 1) {
      const o = b.update(1 / RATE, { want: 'walk' }); if (o.act !== 'walk') continue;
      ticks += 1; swing = Math.max(swing, Math.abs(o.pose.legs['leg-fn'].rot)); const f = drawLive(L, { ...o.pose, flip: false });
      assert.equal(islands(f), 1, `torn at ${long}`);
      let low = -1; for (let j = f.w * f.h - 1; j >= 0 && low < 0; j -= 1) if (f.data[4 * j + 3]) low = Math.floor(j / f.w);
      assert.ok(low >= L.anchor[1] - 1 && low <= L.anchor[1], `feet off the ground at ${long}`);   // a far foot stands a pixel higher
      // the body's top row under the walk alone (breath taken out): it sinks as the feet land
      dips.add(o.pose.body.dy - (b.n % 30 >= 4 && b.n % 30 < 16 ? -1 : 0));
      const x = -Math.sin((o.pose.legs['leg-fn'].rot * Math.PI) / 180) * L.geom.leg['leg-fn'] * L.k; reach = [Math.min(reach[0], x), Math.max(reach[1], x)];
    }
    assert.ok(swing >= 20, `the leg swings ${swing} degrees at ${long}`);
    assert.ok(reach[1] - reach[0] >= 0.16 * long, `a foot travels ${(reach[1] - reach[0]).toFixed(1)} px at ${long}`);
    assert.ok(dips.size >= 2 && Math.max(...dips) >= 1, `no body bob at ${long}`);
  }
});

test('a bird that walks steps with one leg and then the other, darts its head, and never bows or sits', () => {
  for (const long of SIZES) {
    const L = makeLive(flatLook(WADER), WADER, long); assert.ok(L.geom.biped && !live(ANIMALS.find((t) => t.moves === 'walk'), 64).geom.biped);
    const names = actsFor('walk', L.geom); for (const a of ['bow', 'pounce', 'chase', 'sit']) assert.ok(!names.includes(a), a);
    assert.ok(names.includes('preen') && !actsFor('walk', live(ANIMALS.find((t) => t.moves === 'walk'), 64).geom).includes('preen'));
    const b = new LiveBrain(L, 2); let apart = 0; let both = 0; const heads = new Set(); const done = new Set();
    for (let i = 0; i < 1500; i += 1) {
      const o = b.update(1 / RATE, { room: [-60, 200] }); done.add(o.act); const f = drawLive(L, o.pose); assert.equal(islands(f), 1, `${o.act} torn at ${long}`);
      if (!o.pose.air && !o.lift) { let low = -1; for (let j = f.w * f.h - 1; j >= 0 && low < 0; j -= 1) if (f.data[4 * j + 3]) low = Math.floor(j / f.w); assert.ok(low >= L.anchor[1] - 1 && low <= L.anchor[1], `${o.act} floats at ${long}`); }
      if (o.act !== 'walk') continue;
      const a = o.pose.legs['leg-fn']; const c = o.pose.legs['leg-ff']; if (a.rot * c.rot < 0) apart += 1; if (a.lift && c.lift) both += 1; heads.add(o.pose.head.dx > 1 ? 1 : o.pose.head.dx < -1 ? -1 : 0);
    }
    assert.ok(apart > 20 && both === 0, `${apart} ${both}`); assert.ok(heads.has(1) && heads.has(-1), 'no head bob');
    for (const a of ['bow', 'pounce', 'chase', 'sit']) assert.ok(!done.has(a), `it did ${a}`);
  }
});

test('hoppers do what fits their body: only a frog croaks, a rabbit thumps, a squirrel flicks its tail and nibbles', () => {
  const frog = live(ANIMALS.find((t) => t.moves === 'hop'), 44); const bunny = makeLive(flatLook(BUNNY), BUNNY, 44); const nutkin = makeLive(flatLook(NUTKIN), NUTKIN, 44);
  assert.deepEqual(actsFor('hop', frog.geom), ['idle', 'slowblink', 'hop', 'leap', 'flycatch', 'croak', 'peer']);
  assert.deepEqual(actsFor('hop', bunny.geom), ['idle', 'slowblink', 'hop', 'leap', 'peer', 'thump', 'earflick']);
  assert.deepEqual(actsFor('hop', nutkin.geom), ['idle', 'slowblink', 'hop', 'leap', 'peer', 'thump', 'earflick', 'flick', 'nibble']);
  assert.ok(nutkin.geom.bushy && nutkin.geom.holds && !bunny.geom.bushy && !bunny.geom.holds);
  assert.ok(actsFor('hop').includes('croak') && actsFor('hop').includes('thump'));   // with no body named: everything
  for (const [t, long] of [[BUNNY, 44], [BUNNY, 72], [NUTKIN, 44], [NUTKIN, 56], [NUTKIN, 72]]) {
    const L = makeLive(flatLook(t), t, long); const done = new Set(); const b = new LiveBrain(L, 3);
    for (let i = 0; i < 2400; i += 1) { const o = b.update(1 / RATE, { room: [-60, 200] }); done.add(o.act); assert.equal(islands(drawLive(L, o.pose)), 1, `${t.id} ${o.act} torn at ${long}`); }
    assert.ok(!done.has('croak') && !done.has('flycatch'), `${t.id} did a frog's act`);
    for (const a of actsFor('hop', L.geom)) assert.ok(done.has(a), `${t.id} never did ${a}`);
  }
  // what it holds rides with the arm: the arm and the nut keep their places against each other
  const o = (() => { const b = new LiveBrain(nutkin, 1); let out; for (let i = 0; i < 200; i += 1) { out = b.update(1 / RATE, { want: 'nibble' }); if (out.act === 'nibble' && out.pose.legs['leg-fn'].rot < -15) break; } return out; })();
  assert.equal(o.act, 'nibble'); assert.notDeepEqual(Array.from(drawLive(nutkin, o.pose).data), Array.from(drawLive(nutkin).data));
});

test('a butterfly folds and opens its wings every second or three, all its wing parts together; a bird does not', () => {
  for (const long of SIZES) {
    const L = makeLive(flatLook(FLUTTER), FLUTTER, long); assert.ok(L.geom.flutter);
    const b = new LiveBrain(L, 4); let folds = 0; let was = false; let longest = 0; let open = 0;
    for (let i = 0; i < 720; i += 1) {
      const o = b.update(1 / RATE, { travels: false }); const w = o.pose.wing; const shut = w.sx < 0.6;
      assert.equal(w.dy, 0); assert.ok(Math.abs(w.rot) <= 12 + 1e-9, `the wings swing round by ${w.rot}`);
      if (shut && !was) folds += 1; was = shut; open = w.sx > 0.95 ? open + 1 : 0; longest = Math.max(longest, open);
      assert.equal(islands(drawLive(L, o.pose)), 1, `${o.act} torn at ${long}`);
    }
    assert.ok(folds >= 15, `${folds} folds in a minute`); assert.ok(longest <= 4 * RATE, `wings still for ${longest} ticks`);
    // folded, the wings are narrower than open and the near wing still covers the body where it did
    const wide = (f) => { let x0 = f.w; let x1 = -1; for (let j = 0; j < f.w * f.h; j += 1) if (f.data[4 * j + 3]) { const x = j % f.w; if (x < x0) x0 = x; if (x > x1) x1 = x; } return x1 - x0; };
    assert.ok(wide(drawLive(L, { wing: { sx: 0.4, rot: 12, far: 10 } })) <= wide(drawLive(L)));
    const pivot = L.pieces.find((p) => p.id === 'wing').pivot; const at = 4 * ((Math.round(pivot[1]) - Math.round(4 * L.k) - 1) * L.w + Math.round(pivot[0]) - Math.round(4 * L.k) - 1);
    const rest = drawLive(L); const shut = drawLive(L, { wing: { sx: 0.4, rot: 12, far: 10 } }); assert.deepEqual([shut.data[at], shut.data[at + 1], shut.data[at + 2]], [rest.data[at], rest.data[at + 1], rest.data[at + 2]]);
  }
  for (const t of ANIMALS.filter((q) => q.moves === 'perch')) {
    const L = live(t, 56); assert.ok(!L.geom.flutter); const b = new LiveBrain(L, 4); let lifts = 0; let was = false;
    for (let i = 0; i < 3000; i += 1) { const o = b.update(1 / RATE, { travels: false }); assert.equal(o.pose.wing.sx, 1); const up = o.pose.wing.rot > 30; if (up && !was) lifts += 1; was = up; }
    assert.ok(lifts >= 5, `${t.id} lifted its wing ${lifts} times in four minutes`);
  }
});

test('a big animal on four legs lies down to sleep, belly on the ground, and gets up again (a chipmunk and a raccoon curled up); the others sleep as they always did', () => {
  const page = (id) => PAGES.find((t) => t.id === id);
  const sleepy = (L, n = 40) => { const b = new LiveBrain(L, 3); let o = b.update(0, { travels: false, asleep: true }); for (let i = 0; i < n; i += 1) o = b.update(1 / RATE, { travels: false, asleep: true }); return { b, o }; };
  const rows = (f) => { let top = f.h; let low = -1; for (let j = 0; j < f.w * f.h; j += 1) if (f.data[4 * j + 3]) { const y = (j - (j % f.w)) / f.w; top = Math.min(top, y); low = Math.max(low, y); } return [top, low]; };
  for (const id of ['oak-bear', 'oak-deer', 'oak-chipmunk', 'oak-raccoon']) {
    const t = page(id); const L = makeLive(flatLook(t), t, hollowLong(t)); assert.ok((L.geom.big || L.geom.curls != null) && !L.geom.biped && L.geom.belly > 4, `${id}: big or curling up, on four legs, its belly off the ground`);
    const [top, low] = rows(drawLive(L)); const { b, o } = sleepy(L); const [top2, low2] = rows(drawLive(L, o.pose));
    assert.equal(o.act, 'sleep'); assert.equal(low2, low, `${id}: still on the ground`);
    assert.ok(top2 - top >= 0.2 * (low - top), `${id} lies down (its top ${top} to ${top2} of ${low - top})`);
    assert.equal(islands(drawLive(L, o.pose)), 1, `${id} lying down in one piece`);
    let out = o; const tops = []; for (let i = 0; i < 30; i += 1) { out = b.update(1 / RATE, { travels: false, asleep: false }); tops.push(rows(drawLive(L, out.pose))[0]); }
    assert.ok(tops[0] > top + 2 && tops.at(-1) <= top + 1, `${id} gets up over a few ticks (${tops.join(' ')})`);
  }
  for (const id of ['oak-fox', 'oak-frog', 'oak-heron', 'oak-owl']) {
    const t = page(id); const L = makeLive(flatLook(t), t, hollowLong(t)); const { pose } = sleepy(L).o;
    assert.ok(pose.body.dy <= 4, `${id} sinks no more than it always did (${pose.body.dy})`);
    assert.ok(Object.values(pose.legs).every((l) => !l.rot), `${id} keeps its legs as they stand`);
    const [, low] = rows(drawLive(L)); assert.equal(rows(drawLive(L, pose))[1], low, `${id} on the ground`);
  }
});

test('a "copy me" button\'s picture: the act at its key tick, so a heron\'s preen, peck and shake look different', async () => {
  const { actPose } = await import('../js/craftlive.js');
  const { tricksOf } = await import('../js/preservelife.js');
  const t = PAGES.find((p) => p.id === 'oak-heron'); const L = makeLive(flatLook(t), t, hollowLong(t));
  const frames = tricksOf(t.id, t.moves).map((act) => drawLive(L, actPose(L, act)).data);
  const rest = drawLive(L).data; const differ = (a, b) => { let n = 0; for (let j = 3; j < a.length; j += 4) if (a[j] !== b[j]) n += 1; return n; };
  const body = differ(rest, new Uint8ClampedArray(rest.length));
  for (const f of frames) assert.ok(differ(f, rest) > 0.05 * body, 'each act shows in its picture');
  for (let i = 0; i < 3; i += 1) for (let j = i + 1; j < 3; j += 1) assert.ok(differ(frames[i], frames[j]) > 0.08 * body, `pictures ${i} and ${j} look different (${differ(frames[i], frames[j])} of ${body})`);
  assert.deepEqual(Array.from(drawLive(L, actPose(L, 'preen')).data), Array.from(drawLive(L, actPose(L, 'preen')).data), 'the same picture every time');
});
