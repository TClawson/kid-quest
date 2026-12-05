// Moon Base's aliens and rocket (js/spacelife.js): their sizes and anchors, a whole rocket visit
// (away, landing, parked, launch, away) on its pad, and the aliens pottering about near home.
// No canvas: the *Geo functions measure the drawings in buffers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spaceLife, rocketGeo, alienGeo, ALIEN_LOOKS, ALIEN_PALS } from '../js/spacelife.js';
import { world, openSpotIn } from './helpers/lifeworld.mjs';

const AW = 448;
const AH = 660;
const PAD = { x: 394, y: 104 }; // Moon Base's (villagemaps.js)
const make = () => spaceLife({ aw: AW, ah: AH, wall: 20, pad: PAD, openSpot: openSpotIn(AW, AH) });

test('the rocket is about the old one\'s size, its flame comes out of the middle of its nozzle', () => {
  const R = rocketGeo();
  assert.ok(R.w >= 21 && R.w <= 24, `width ${R.w} (the old one was 22)`);
  assert.ok(R.h >= 34 && R.h <= 37, `height ${R.h} (the old one was 35)`);
  assert.equal(R.mid, (R.w - 1) / 2, 'its middle column is the middle of the picture');
  assert.equal(R.mouth.x, R.mid, 'the flame comes out under the middle');
  assert.equal(R.mouth.y, R.h - 1, 'from its bottom row');
  assert.ok(R.cabin.length >= 12, 'a porthole that lights up at night');
  for (const [x, y] of R.cabin) assert.ok(x > 3 && x < R.w - 4 && y > 10 && y < 24, 'the porthole is up on the hull');
  assert.ok(R.pad.w >= R.w + 6 && R.pad.w <= R.w + 12, `the pad (${R.pad.w}) a little wider than the rocket`);
  for (const [x, y] of R.pad.lights) assert.ok(x >= 0 && x < R.pad.w && y >= 0 && y < R.pad.h, 'its lights are on it');
});

test('the aliens are 12 or 13 wide and 17 tall, every look in every kind, the same size', () => {
  const A = alienGeo();
  assert.ok(A.w >= 12 && A.w <= 14 && A.h >= 16 && A.h <= 18, `${A.w} x ${A.h}`);
  assert.equal(A.bufs.length, ALIEN_PALS.length);
  for (const kind of A.bufs) for (const look of ALIEN_LOOKS) {
    let bottom = -1;
    kind[look].each((x, y) => { if (kind[look].get(x, y)) bottom = Math.max(bottom, y); });
    assert.equal(bottom - A.box.y0, A.h - 1, `${look}: feet on the last row`);
  }
  for (const look of ALIEN_LOOKS) for (const f of [0, 1]) assert.equal(A.bulbs[look][f].length, 2, `${look}: two glowing antennae`);
});

test('a whole rocket visit: down onto the pad, a wait, and off again, then back 14 to 22 s later', () => {
  const w = world(make, { top: 0, bottom: 400 }, 3);
  const R = rocketGeo();
  assert.equal(w.life.about().rocket.phase, 'away');
  assert.ok(w.until((a) => a.rocket.phase === 'landing', 40), 'it comes about 2.5 s after the map opens');
  assert.ok(w.t > 2400 && w.t < 2700, `at ${w.t} ms`);
  let a = w.life.about();
  assert.ok(a.rocket.fire, 'braking on its flame');
  assert.ok(a.rocket.y + a.rocket.h < PAD.y - 40, 'from high above the pad');
  let last = a.rocket.y;
  assert.ok(w.until((b) => { if (b.rocket.phase === 'landing') { assert.ok(b.rocket.y >= last, 'only ever down'); last = b.rocket.y; } return b.rocket.phase === 'parked'; }, 400), 'it lands');
  a = w.life.about();
  assert.equal(a.rocket.y + a.rocket.h - 1, PAD.y + 1, 'standing on the pad where the old one stood');
  assert.equal(a.rocket.x + R.mid, a.pad.mid, 'in the middle of the pad');
  assert.ok(a.rocket.x >= a.pad.x && a.rocket.x + a.rocket.w <= a.pad.x + a.pad.w, 'its fins on the pad');
  assert.equal(a.rocket.fire, false, 'engine off');
  assert.ok(a.smoke > 0, 'a puff of dust as it touches down');
  const down = w.t;
  assert.ok(w.until((b) => b.rocket.phase === 'launch', 120));
  assert.ok(w.t - down >= 6000 && w.t - down <= 6200, `it waits 6 s (${w.t - down})`);
  w.steps(8);
  assert.ok(w.life.about().smoke >= 6, 'the launch smoke rolls out');
  assert.ok(w.until((b) => b.rocket.phase === 'away', 200), 'up and away');
  const gone = w.t;
  assert.ok(w.until((b) => b.smoke === 0, 100), 'the smoke thins away');
  assert.ok(w.until((b) => b.rocket.phase === 'landing', 400));
  assert.ok(w.t - gone >= 14000 && w.t - gone <= 22100, `back ${w.t - gone} ms later`);
});

test('the aliens potter about within 10 px of home and stop now and then to wave', () => {
  const w = world(make, { top: 0, bottom: 400 }, 9);
  const a0 = w.life.about().aliens;
  assert.ok(a0.length >= 4, `${a0.length} aliens`);
  let waves = 0;
  for (let i = 0; i < 2000; i += 1) {
    w.steps(1);
    for (const [k, a] of w.life.about().aliens.entries()) {
      assert.ok(Math.abs(a.x - a.home) <= 10.31, `alien ${k} near home (${(a.x - a.home).toFixed(2)})`);
      assert.equal(a.y, a0[k].y, 'on its own row');
      if (a.wave === 24) waves += 1;
    }
  }
  assert.ok(waves >= 4, `they wave (${waves} times)`);
});
