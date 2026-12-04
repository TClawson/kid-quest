// The Forest Village's wild things (js/meadowlife.js): ducks, songbirds, butterflies, a shy deer, and the night's owl.
import test from 'node:test';
import assert from 'node:assert/strict';
import { meadowLife, DUCK, DUCKLING, BIRD, BIRD_PECK, BIRD_FLY, BUTTERFLY, DEER, DEER_GRAZE, DEER_RUN, OWL, OWL_BLINK, OWL_FLY } from '../js/meadowlife.js';
import { villageLayout } from '../js/villagemaps.js';

const L = villageLayout('bg-meadow');
const VIEW = { top: 150, bottom: 450, left: 90, right: 356 };

/** A map as maplife.js hands it over, with a buddy that can be moved and a fixed run of chances. */
function world(o = {}) {
  const buddy = { x: 224, y: 120 };
  let seed = o.seed || 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const m = {
    aw: L.W, ah: L.H, layout: L, season: o.season || 'summer', night: o.night || null,
    buddy: () => buddy,
    canStand: (x, y) => !L.blocked(x, y, 2) && !L.inWater(x, y, 8),
    openSpot: ({ top, bottom }) => {
      for (let tries = 0; tries < 60; tries += 1) {
        const x = 26 + random() * (L.W - 70); const y = top + random() * Math.max(1, bottom - top - 16);
        if (!L.blocked(x + 8, y + 12, 4) && !L.inWater(x + 8, y + 12, 6) && !L.covered(x, y)) return { x, y };
      }
      return null;
    },
  };
  const real = Math.random;
  const run = (fn) => { Math.random = random; try { return fn(); } finally { Math.random = real; } };
  const life = run(() => meadowLife(m));
  let t = 0;
  const steps = (n) => run(() => { for (let i = 0; i < n; i += 1) { t += 80; life.step(t, VIEW); } });
  /** Steps until `ok(about)` holds; false if it never does in `most` steps. */
  const until = (ok, most = 3000) => { for (let i = 0; i < most; i += 1) { if (ok(life.about())) return true; steps(1); } return false; };
  return { m, life, buddy, steps, until, run };
}

test('the sprites are whole: every row of a sprite is as wide as the rest', () => {
  for (const [name, s] of Object.entries({ DUCK, DUCKLING, BIRD, BIRD_PECK, fly0: BIRD_FLY[0], fly1: BIRD_FLY[1], b0: BUTTERFLY[0], b1: BUTTERFLY[1], b2: BUTTERFLY[2], DEER, DEER_GRAZE, run0: DEER_RUN[0], run1: DEER_RUN[1], OWL, OWL_BLINK, owl0: OWL_FLY[0], owl1: OWL_FLY[1] })) {
    assert.ok(s.length > 2, name);
    assert.ok(s.every((r) => r.length === s[0].length), `${name}: rows of one width`);
  }
  // the grazing deer stands on the same feet as the standing one (it is drawn in the same place)
  assert.equal(DEER_GRAZE.length, DEER.length);
  assert.equal(DEER_GRAZE.at(-2).slice(0, 16), DEER.at(-2).slice(0, 16));
  // the owl blinks in place: the same shape, only her eyes change
  assert.equal(OWL_BLINK.length, OWL.length);
  assert.deepEqual(OWL_BLINK.filter((r, y) => r !== OWL[y]).length, 2);
});

test('the ducks paddle across the river, the mother in front, and come again later', () => {
  const w = world();
  w.life.hurry();
  w.steps(3);
  const a = w.life.about().ducks;
  assert.ok(a, 'the ducks are out');
  assert.equal(a.y, L.water[0].pts[0][1], 'on the river');
  assert.ok(a.x < 0 || a.x > L.W, 'they start out of sight at one side');
  w.steps(200);
  const b = w.life.about().ducks;
  assert.equal(Math.sign(b.x - a.x), a.dir, 'and paddle along');
  assert.ok(w.until((s) => !s.ducks, 1500), 'out the other side in the end');
  assert.ok(w.until((s) => s.ducks, 600), 'and back after a while');
});

test('a tap on the mother duck makes her quack; a tap on the grass is not for the critters', () => {
  const w = world();
  w.life.hurry();
  w.steps(400);
  const d = w.life.about().ducks;
  assert.equal(w.life.poke(d.x, d.y - 4), true);
  assert.ok(w.life.about().ducks.quack > 0);
  assert.equal(w.life.poke(20, 500), false, 'nothing there: the tap walks the buddy');
});

test('birds land where the kid can see, and fly off when the buddy comes close', () => {
  const w = world();
  w.life.hurry();
  w.steps(120);
  const birds = w.life.about().birds;
  assert.ok(birds.length >= 1 && birds.length <= 2, `one or two birds (${birds.length})`);
  const down = birds.find((b) => b.state === 'ground');
  assert.ok(down, 'one has landed');
  assert.ok(down.x > VIEW.left && down.x < VIEW.right && down.y > VIEW.top && down.y < VIEW.bottom, 'in sight');
  w.buddy.x = down.x + 6; w.buddy.y = down.y + 8;
  w.steps(2);
  assert.ok(!w.life.about().birds.some((b) => b.state === 'ground' && Math.hypot(b.x - down.x, b.y - down.y) < 4), 'it took off');
});

test('butterflies: three by day in summer, none in winter or at night', () => {
  const summer = world(); summer.steps(5);
  assert.equal(summer.life.about().flies.length, 3);
  const winter = world({ season: 'winter' }); winter.steps(5);
  assert.equal(winter.life.about().flies.length, 0);
  const night = world({ night: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0]] }); night.life.hurry(); night.steps(200);
  const a = night.life.about();
  assert.equal(a.flies.length, 0);
  assert.equal(a.birds.length, 0, 'the birds roost at night');
  assert.equal(a.ducks, null, 'and the ducks sleep');
  // night falls on a village that is up: the life goes on, and they go
  summer.m.night = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0]];
  summer.steps(3);
  assert.equal(summer.life.about().flies.length, 0);
});

test('the deer steps in at the side of the view, grazes, and bolts when the buddy comes near', () => {
  const w = world();
  w.buddy.x = 224; w.buddy.y = 60;
  w.life.hurry();
  w.steps(40);
  let d = w.life.about().deer;
  assert.ok(d, 'a deer is coming');
  assert.equal(d.state, 'in');
  assert.ok(w.until((s) => s.deer?.state === 'graze', 400), 'she walks in and starts to graze');
  d = w.life.about().deer;
  const fx = d.x + d.w / 2; const fy = d.y + d.h - 2;
  assert.ok(fx > VIEW.left && fx < VIEW.right, 'she stands where the kid can see her');
  assert.ok(fx < VIEW.left + 80 || fx > VIEW.right - 80, 'near the side she came in by');
  assert.ok(!L.inWater(fx, fy, 6) && !L.blocked(fx, fy, 2), 'on open ground');
  // the buddy walks up
  w.buddy.x = fx + 20; w.buddy.y = fy;
  w.steps(2);
  assert.equal(w.life.about().deer.state, 'run');
  w.steps(200);
  assert.equal(w.life.about().deer, null, 'and she is gone');
});

test('a tap on the deer sends her off too', () => {
  const w = world();
  w.buddy.y = 60;
  w.life.hurry();
  assert.ok(w.until((s) => s.deer?.state === 'graze', 500));
  const d = w.life.about().deer;
  assert.equal(w.life.poke(d.x + 8, d.y + 8), true);
  assert.equal(w.life.about().deer.state, 'run');
});

test('the owl: by night she glides to a tree the kid can see, watches the buddy, and hoots when tapped', () => {
  const w = world({ night: true });
  w.life.hurry();
  w.steps(2);
  assert.equal(w.life.about().owl?.state, 'fly', 'she is on her way');
  assert.ok(w.until((s) => s.owl?.state === 'sit', 400), 'and lands');
  const home = w.life.about().owl;
  assert.deepEqual([home.x, home.y], [156, 388], 'on the one tree in the view');
  // the buddy walks by on her left, then on her right: she looks at it
  Object.assign(w.buddy, { x: 110, y: 420 }); w.steps(2);
  assert.equal(w.life.about().owl.look, -1);
  Object.assign(w.buddy, { x: 200, y: 420 }); w.steps(2);
  assert.equal(w.life.about().owl.look, 1);
  // a tap on her: she hoots (a tap on the grass is not hers)
  assert.equal(w.run(() => w.life.poke(300, 300)), false);
  assert.equal(w.run(() => w.life.poke(156, 380)), true);
  assert.ok(w.life.about().owl.hoot > 0, 'a hoot');
  // a second tap while she hoots: off to another tree
  assert.equal(w.run(() => w.life.poke(156, 380)), true);
  assert.equal(w.life.about().owl.state, 'fly');
  assert.ok(w.until((s) => s.owl?.state === 'sit', 400));
  const far = w.life.about().owl;
  assert.ok(far.x !== 156 || far.y !== 388, 'another tree');
  // ...which the kid can't see: before long she is back in the one they can
  assert.ok(w.until((s) => s.owl?.state === 'sit' && s.owl.x === 156 && s.owl.y === 388, 600), 'she comes back into sight');
  // at first light she is away, and by day there is no owl
  w.m.night = null;
  assert.ok(w.until((s) => !s.owl, 600), 'gone at daybreak');
  const day = world();
  day.life.hurry();
  day.steps(200);
  assert.equal(day.life.about().owl, null, 'never by day');
});
