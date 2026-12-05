// Under the Sea's moving things (js/sealife.js): reef fish in schools, twos and alone, and the shark's chase.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seaLife, REEF, kindFor, SHARK_W } from '../js/sealife.js';
import { SPOTS } from '../js/fishing.js';

const AW = 448;
const VIEW = { top: 100, bottom: 400 };

/** The sea as maplife.js runs it, with a fixed run of chances. */
function world(seed = 7) {
  let s = seed;
  const random = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  const real = Math.random;
  const run = (fn) => { Math.random = random; try { return fn(); } finally { Math.random = real; } };
  const life = run(() => seaLife({ aw: AW, ah: 600 }));
  let t = 0;
  const steps = (n) => run(() => { for (let i = 0; i < n; i += 1) { t += 80; life.step(t, VIEW); } });
  /** Steps until `ok(about)` holds; false if it never does in `most` steps. */
  const until = (ok, most = 4000) => { for (let i = 0; i < most; i += 1) { if (ok(life.about())) return true; steps(1); } return false; };
  return { life, steps, until };
}

test('every reef fish has a look, a size smaller than a buddy or a reason not to, and a chance to come by', () => {
  for (const [kind, K] of Object.entries(REEF)) {
    assert.ok(K.look || SPOTS['bg-ocean'].fish?.[K.spot] || K.spot === 'special', `${kind}: a look of its own or a kind from the fishing spot`);
    assert.ok(K.len[0] <= K.len[1] && K.n[0] <= K.n[1] && K.speed[0] <= K.speed[1], `${kind}: ranges run from small to big`);
    assert.ok(K.len[0] >= 7, `${kind}: big enough to be a fish and not a speck`);
    if (kind !== 'sword') assert.ok(K.len[1] <= 22, `${kind}: no longer than a buddy (24)`);
    assert.ok(K.odds > 0, kind);
  }
  // schools are the little ones, and the big ones swim alone
  for (const K of Object.values(REEF)) if (K.n[1] >= 5) assert.ok(K.len[1] <= 10);
  assert.equal(REEF.parrot.n[1], 1);
  assert.equal(REEF.sword.n[1], 1);
});

test('kindFor gives every kind its share and nothing else', () => {
  const seen = new Map();
  for (let i = 0; i < 1000; i += 1) { const k = kindFor(i / 1000); seen.set(k, (seen.get(k) || 0) + 1); }
  assert.deepEqual([...seen.keys()].sort(), Object.keys(REEF).sort());
  assert.ok(seen.get('chromis') > seen.get('parrot') && seen.get('parrot') > seen.get('sword'), 'schools come by most, the swordfish seldom');
  assert.ok(REEF[kindFor(0)] && REEF[kindFor(0.999999)]);
});

test('fish come by in the part of the sea the kid is looking at, and leave by the far side', () => {
  const w = world(11);
  assert.ok(w.until((a) => a.fish.length > 0, 200), 'the first fish within a few seconds');
  const first = w.life.about().fish[0];
  assert.ok(REEF[first.kind], first.kind);
  assert.ok(first.y > VIEW.top - 20 && first.y < VIEW.bottom + 20, 'in view');
  assert.ok(first.dir > 0 ? first.x < 0 : first.x > AW, 'it starts off the edge');
  w.steps(1500); // two minutes
  const a = w.life.about();
  assert.ok(a.fish.length > 0 && a.fish.length < 60, `a few groups at a time (${a.fish.length})`);
  for (const f of a.fish) assert.ok(f.x > -121 && f.x < AW + 121, 'gone once well past the edge');
});

test('a school keeps together: one kind, one way, one speed', () => {
  const w = world(3);
  const kinds = new Set();
  for (let i = 0; i < 3000; i += 1) {
    w.steps(1);
    for (const f of w.life.about().fish) kinds.add(f.kind);
  }
  assert.ok(kinds.size >= 6, `many kinds come by in four minutes (${[...kinds].join(', ')})`);
  // watch one school cross: its fish share one speed
  const s = world(5);
  const school = (a) => {
    const by = new Map();
    for (const f of a.fish) if (REEF[f.kind].n[0] >= 4) { const k = `${f.kind}|${f.dir}|${f.speed}`; by.set(k, [...(by.get(k) || []), f]); }
    return [...by.values()].find((g) => g.length >= 4 && g.every((f) => f.x > 0 && f.x < AW));
  };
  assert.ok(s.until((a) => school(a)), 'a school of four or more, all in the sea');
  const before = school(s.life.about());
  assert.ok(Math.max(...before.map((f) => f.x)) - Math.min(...before.map((f) => f.x)) < 120, 'not strung out');
  assert.ok(Math.max(...before.map((f) => f.y)) - Math.min(...before.map((f) => f.y)) < 34, 'nor spread wide');
  assert.ok(before.every((f) => f.len <= 10), 'little fish');
  s.steps(10);
  const after = school(s.life.about());
  assert.equal(after.length, before.length);
  const moved = after.map((f, i) => Math.round((f.x - before[i].x) * 100));
  assert.ok(moved.every((d) => d === moved[0] && d !== 0), 'all moved the same way by the same amount');
});

test('the shark chases a fish off: the fish takes fright, bolts, and both leave', () => {
  const w = world(7);
  assert.ok(w.until((a) => a.shark), 'the shark comes');
  const a0 = w.life.about();
  assert.equal(a0.fish.filter((f) => f.scared).length, 0, 'nobody has seen it yet');
  assert.ok(a0.shark.dir > 0 ? a0.shark.x < -SHARK_W : a0.shark.x > AW, 'it starts off the edge, behind its fish');
  assert.ok(w.until((a) => a.fish.some((f) => f.scared), 600), 'the fish sees it');
  const prey = w.life.about().fish.find((f) => f.scared);
  assert.ok(REEF[prey.kind].prey, `${prey.kind} is one the shark chases`);
  assert.equal(prey.dir, w.life.about().shark.dir, 'the shark is behind it, going the same way');
  assert.ok(w.until((a) => a.shark?.chomp, 600), 'the shark snaps at it');
  assert.ok(w.until((a) => !a.shark, 1200), 'and is gone');
  assert.equal(w.life.about().fish.filter((f) => f.scared).length, 0, 'the fish got away first');
});
