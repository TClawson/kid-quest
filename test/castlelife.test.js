// The castle's dragon and knight (js/castlelife.js) and Rainbow Land's unicorn (js/rainbowlife.js):
// their sizes and anchors, the dragon's visit (fire short of the knight, the charge, the chase) and
// the unicorn's gallop when poked, and the castle show's Dragon King. No canvas: the *Geo functions
// measure the drawings in buffers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { castleLife, dragonGeo, knightGeo, kingGeo } from '../js/castlelife.js';
import { Buf, scale2x } from '../js/pixelkit.js';
import { unicornLife, unicornGeo, UNICORN_LOOKS } from '../js/rainbowlife.js';
import { horsePose } from '../js/westart.js';

const AW = 448;
const AH = 660;
const WALL = 20;
const POST = { x: 370, y: 256, side: 1 }; // the castle's (villagemaps.js)

/** Runs fn with a fixed run of chances in place of Math.random. */
function chances(seed) {
  let s = seed;
  const random = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  return (fn) => { const real = Math.random; Math.random = random; try { return fn(); } finally { Math.random = real; } };
}
/** A life as maplife.js runs it, 12.5 steps a second. */
function world(make, view, seed = 7) {
  const run = chances(seed);
  const life = run(make);
  const w = { life, t: 0 };
  w.steps = (n) => run(() => { for (let i = 0; i < n; i += 1) { w.t += 80; life.step(w.t, view); } });
  /** Steps until `ok(about)` holds; false if it never does in `most` steps. */
  w.until = (ok, most = 4000) => { for (let i = 0; i < most; i += 1) { if (ok(life.about())) return true; w.steps(1); } return false; };
  w.run = run;
  return w;
}

test('the dragon is 60 to 70 px from nose to tail, its fire comes from its mouth, both ways round', () => {
  const D = dragonGeo();
  assert.ok(D.w >= 60 && D.w <= 72, `nose to tail ${D.w}`);
  assert.ok(D.h >= 30 && D.h <= 50, `wings up to wings down ${D.h}`);
  assert.equal(D.snout[1].x, D.w - 1, 'facing right, the nose is its rightmost pixel');
  assert.equal(D.snout[0].x, 0, 'facing left, its leftmost');
  assert.equal(D.mouth[0].x, D.w - 1 - D.mouth[1].x, 'the mouth mirrors');
  assert.ok(D.snout[1].x - D.mouth[1].x >= 0 && D.snout[1].x - D.mouth[1].x <= 4, 'the fire starts at the front of the jaw');
  assert.ok(D.mouth[1].y > 8 && D.mouth[1].y < D.feet, 'the mouth is up at the head, above the feet');
  assert.ok(D.feet < D.h, 'its feet are inside the picture');
});

test('the knight and the unicorn stand on the bottom row of their pictures, the knight on a horse the size of the West\'s', () => {
  const K = knightGeo();
  assert.ok(K.w >= 40 && K.w <= 56 && K.h >= 36 && K.h <= 48, `knight ${K.w} x ${K.h}`);
  for (const f of K.foot) assert.equal(f.y, K.h - 1, 'hooves on the last row');
  assert.equal(K.foot[0].x + K.foot[1].x, K.w, 'the middle of the horse mirrors');
  const U = unicornGeo();
  assert.ok(U.h >= 28 && U.h <= 36, `the unicorn about 30 tall with its horn (${U.h})`);
  assert.ok(U.w >= 34 && U.w <= 46, `and a horse's length (${U.w})`);
  for (const f of U.foot) assert.equal(f.y, U.h - 1);
  assert.equal(U.foot[0].x + U.foot[1].x, U.w);
});

test('the dragon\'s eye, which stays lit at night, is where its eye is drawn, in every frame and both ways round', () => {
  const D = dragonGeo();
  const { x0, y0 } = D.box;
  D.bufs.forEach((b, i) => {
    const roar = i % 2;
    for (const facing of [0, 1]) {
      for (const [x, y, c] of D.eye[facing][roar]) {
        const bx = (facing ? x : D.w - 1 - x) + x0; // the picture facing left is the buffer mirrored
        assert.equal(b.get(bx, y + y0), c, `frame ${i}, facing ${facing}: the eye's own yellow`);
      }
    }
  });
});

test('the lowered lance clears the horse\'s eye and muzzle and ends where the charge measures it', () => {
  const K = knightGeo();
  for (const facing of [0, 1]) {
    K.made.charge[facing].forEach((b, i) => {
      const dy = horsePose(`gallop${i + 1}`).dy || 0;
      const what = `facing ${facing}, gallop${i + 1}`;
      assert.equal(b.tag(32, 7 + dy), 'dark', `${what}: the eye shows`);
      assert.equal(b.tag(37, 9 + dy), 'dark', `${what}: the nostril shows`);
      for (let x = 34; x <= 37; x += 1) for (let y = 8; y <= 10; y += 1) assert.ok(!/^(wood|steel)/.test(b.tag(x, y + dy) || ''), `${what}: the muzzle shows (${x}, ${y})`);
      assert.equal(b.tag(47, 8 + dy), 'steel', `${what}: the tip, 31 ahead of the saddle`);
      assert.ok(!/^(wood|steel)$/.test(b.tag(48, 8 + dy) || ''), `${what}: and no further`);
    });
  }
});

test('the unicorn\'s mane and forelock never cover its eye', () => {
  const U = unicornGeo();
  for (const [name, list] of Object.entries(U.made)) {
    list.forEach((phases, i) => {
      const P = UNICORN_LOOKS[name][i];
      const dy = P.dy || 0;
      const [x, y] = P.neck === 'run' ? [32, 7 + dy] : [29, 4 + dy];
      for (const b of phases) assert.equal(b.tag(x, y), 'dark', `${name} ${i + 1}: the eye shows`);
    });
  }
});

test('the dragon comes, breathes fire short of the knight, and the knight chases it off and rides home', () => {
  const VIEW = { top: 140, bottom: 440 };
  const w = world(() => castleLife({ aw: AW, ah: AH, wall: WALL, knightPost: POST }), VIEW, 11);
  const home = { x: POST.x + 13.5, y: POST.y + 22 };
  const k0 = w.life.about().knight;
  assert.deepEqual([k0.x, k0.y], [home.x, home.y], 'he keeps watch where the old knight stood');
  assert.ok(w.until((a) => a.dragon, 60), 'the dragon comes about 3 s after the map opens');
  assert.ok(w.t > 2900 && w.t < 3300, `at ${w.t} ms`);
  const d0 = w.life.about().dragon;
  assert.equal(d0.face, 1, 'from the far side, facing him');
  assert.ok(d0.x + d0.w <= 0, 'off the edge');
  assert.ok(w.until((a) => a.dragon.phase === 'fire', 400), 'it stops to breathe fire');
  let a = w.life.about();
  assert.deepEqual([a.knight.x, a.knight.y], [home.x, home.y], 'he holds his post');
  const gap = (a.knight.x - 18) - a.dragon.mouth.x;
  assert.ok(gap > 53 && gap < 59, `fire's reach short of the horse's nose (${gap.toFixed(1)})`);
  assert.ok(Math.abs(a.dragon.mouth.y - (home.y - 20)) <= 8.5, `aimed at the horse's head (${(a.dragon.mouth.y - home.y).toFixed(1)})`); // 4 by chance, 4 as it bobs
  assert.ok(w.until((b) => b.flames > 0, 20), 'fire');
  assert.ok(w.until((b) => b.dragon.phase === 'hover', 80), 'it has had its roar');
  assert.ok(w.until((b) => b.knight.run, 2), 'he charges');
  assert.ok(w.until((b) => b.dragon.phase === 'flee', 200), 'he reaches it');
  a = w.life.about();
  assert.equal(a.dragon.face, -1, 'it turns tail');
  assert.ok(a.knight.x > a.dragon.x + a.dragon.w, 'he rode up to its nose, not into it');
  let least = Infinity;
  assert.ok(w.until((b) => { least = Math.min(least, b.knight.x); return !b.dragon; }, 800), 'it flies off');
  assert.ok(least - 31 >= WALL, `his lance never past the wall (${least.toFixed(1)})`);
  const gone = w.t;
  assert.ok(w.until((b) => !b.knight.run && b.knight.x === home.x && b.knight.y === home.y, 800), 'he rides home');
  assert.ok(w.until((b) => b.dragon, 600), 'it comes back');
  assert.ok(w.t - gone >= 18000 && w.t - gone <= 28100, `18 to 28 s later (${w.t - gone})`);
});

test('when the knight is out of sight the dragon still flies in where the kid is looking', () => {
  const VIEW = { top: 0, bottom: 200 };
  const w = world(() => castleLife({ aw: AW, ah: AH, wall: WALL, knightPost: POST }), VIEW, 5);
  assert.ok(w.until((a) => a.dragon, 60));
  const d = w.life.about().dragon;
  assert.ok(d.y >= VIEW.top && d.y + d.h <= VIEW.bottom, `in view (${d.y.toFixed(1)})`);
});

test('a poke where the unicorn is sends it galloping, a sparkle trail behind, never out of the map', () => {
  const VIEW = { top: 0, bottom: 300 };
  const openSpot = ({ top, bottom }) => ({ x: 26 + Math.random() * (AW - 70), y: Math.max(28, top) + Math.random() * Math.max(1, Math.min(AH - 40, bottom) - Math.max(28, top) - 16) });
  const w = world(() => unicornLife({ aw: AW, ah: AH, wall: WALL, chimneys: [[246, 16], [98, 106]], openSpot }), VIEW, 3);
  w.steps(40);
  const at = w.life.where();
  const u0 = w.life.about().unicorn;
  assert.ok(at.x > u0.x && at.x < u0.x + u0.w && at.y > u0.y && at.y < u0.y + u0.h, 'where() is on its body');
  assert.equal(u0.foot.y, u0.y + u0.h - 1, 'it stands on the ground row');
  assert.equal(w.life.poke(at.x + 200, at.y), false, 'a poke elsewhere does nothing');
  assert.equal(w.run(() => w.life.poke(at.x, at.y)), true);
  assert.ok(w.life.about().unicorn.run > 0, 'off it goes');
  w.steps(3);
  assert.ok(w.life.about().sparkles > 0, 'sparkles');
  // poke it again and again for four minutes: it never pokes out past the map's edges
  for (let i = 0; i < 3000; i += 1) {
    if (i % 60 === 0) { const p = w.life.where(); w.run(() => w.life.poke(p.x, p.y)); }
    w.steps(1);
    const u = w.life.about().unicorn;
    assert.ok(u.x >= 0 && u.x + u.w <= AW && u.y >= 0, `inside the map (${u.x.toFixed(1)}, ${u.y.toFixed(1)})`);
  }
  // left alone it walks (half a pixel a step) and rests
  w.steps(200);
  let last = w.life.about().unicorn;
  for (let i = 0; i < 100; i += 1) {
    w.steps(1);
    const u = w.life.about().unicorn;
    assert.ok(Math.hypot(u.foot.x - last.foot.x, u.foot.y - last.foot.y) <= 0.51, 'a walk');
    last = u;
  }
});

test('scale2x: four cells for each, stair steps cut to a slope, a lone pixel a 2 x 2 block', () => {
  const b = new Buf(3, 3, 2);
  for (const [x, y] of [[0, 0], [0, 1], [1, 1], [0, 2], [1, 2], [2, 2]]) b.set(x, y, '#000000', 'skin');
  const s = scale2x(b);
  const rows = [];
  for (let y = 0; y < 6; y += 1) { let r = ''; for (let x = 0; x < 6; x += 1) r += s.get(x, y) ? '#' : '.'; rows.push(r); }
  // the outer corners of each step are cut, so the staircase reads as a slope
  assert.deepEqual(rows, ['##....', '###...', '###...', '#####.', '######', '.#####']);
  assert.equal(s.tag(0, 0), 'skin', 'tags come along');
  const dot = new Buf(1, 1, 2); dot.set(0, 0, '#ffffff');
  const d = scale2x(dot); let n = 0; d.each((x, y) => { if (d.get(x, y)) n += 1; });
  assert.equal(n, 4, 'a lone pixel becomes a 2 x 2 block');
});

test('the Dragon King (the castle show): the same dragon in gold at twice the size, the buddy on its back', () => {
  const D = dragonGeo(); const K = kingGeo(2); const K1 = kingGeo(1);
  assert.deepEqual([K1.w, K1.h], [D.w, D.h], 'at scale 1 it is the castle dragon\'s size');
  assert.ok(Math.abs(K.w - 2 * D.w) <= 2 && Math.abs(K.h - 2 * D.h) <= 2, `twice the size (${K.w} x ${K.h})`);
  const green = new Set(); D.bufs.forEach((b) => b.each((x, y) => { if (b.tag(x, y) === 'skin') green.add(b.get(x, y)); }));
  for (const b of K.bufs) b.each((x, y) => assert.ok(!green.has(b.get(x, y)), 'no green left on the king'));
  // its outline is one pixel: no edge cell has edge cells on both sides across it with nothing inside
  for (const b of K.bufs) b.each((x, y) => {
    if (!String(b.tag(x, y)).endsWith(':edge')) return;
    const filled = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => b.get(x + dx, y + dy) && !String(b.tag(x + dx, y + dy)).endsWith(':edge'));
    assert.ok(filled, `an edge pixel touches the dragon (${x}, ${y})`);
  });
  // the seat is on its gold back (facing left: mirrored), the mouth at its head, on the left
  const b = K.bufs[4]; const X = K.box.w - 1 - K.seat.x + K.box.x0;
  assert.ok(['skin', 'belly'].includes(b.tag(X, K.seat.y + K.box.y0)), 'the seat is on its back');
  assert.ok(!b.get(X, K.seat.y + K.box.y0 - 1) || b.tag(X, K.seat.y + K.box.y0 - 1).endsWith(':edge'), 'nothing above the seat but its outline');
  assert.ok(K.mouth.x < K.w * 0.1, 'the mouth is at the front');
});
