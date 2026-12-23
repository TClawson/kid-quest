// A Craft House animal on its strip of grass (js/craftshow.js livePuppet, stripLayout): the
// puppet at the game's size, and how the strip is laid out for it: its scale (as large as the
// room lets it be, never past the cap, never taller than asked), the room the animal has to
// either side, where it starts, and enough sky and grass that its highest leap, the hearts over
// its head and a frog's trailing legs stay on the strip. A swimmer hangs in the middle of its water
// with room to go up and down.
import test from 'node:test';
import assert from 'node:assert/strict';
import { VERSIONS } from '../js/craftpages.js';
import { partMasks, SPRITE } from '../js/craftpage.js';
import { drawLive, fxPixels, actsFor, RATE } from '../js/craftlive.js';
import { brainOf, swimsFor } from '../js/craftswim.js';
import { LIVE_LONG } from '../js/craftrules.js';
import { livePuppet, stripLayout } from '../js/craftshow.js';

const HUES = ['#e07b28', '#c9403a', '#3f9a4c', '#3568c9', '#8a56b8', '#f2d83b', '#7b4a2b', '#2b8a8a'];
/** A look at full size with every part in its own flat color, as look B would be. */
function flatLook(t) {
  const m = partMasks(t); const px = new Uint8Array(m.w * m.h);
  for (let k = 0; k < px.length; k += 1) px[k] = m.owner[k] ? ((m.owner[k] - 1) % HUES.length) + 1 : 0;
  return { w: m.w, h: m.h, pal: HUES.slice(0, Math.min(HUES.length, t.parts.length)), px, ink: m.ink };
}
const lives = new Map();
const live = (t) => { if (!lives.has(t)) lives.set(t, livePuppet(flatLook(t), t)); return lives.get(t); };
const ANIMALS = VERSIONS.filter((t) => t.kind === 'animal');
const FOX = VERSIONS.find((t) => t.id === 'oak-fox');
const spriteW = (L) => L.w - 2 * L.pad;

test('a live puppet is cut to the game\'s size: 56 pixels long, whatever page or version', () => {
  assert.equal(LIVE_LONG, 56);
  for (const t of VERSIONS) {
    const L = live(t); const m = partMasks(t, LIVE_LONG);
    assert.equal(L.long, 56, t.id);
    assert.deepEqual([spriteW(L), L.h - 2 * L.pad], [m.w, m.h], `${t.id} ${t.n}: the sprite cut at 56`);
    assert.equal(Math.max(m.w, m.h), 56, `${t.id} ${t.n}: 56 along its long side`);
  }
  const big = livePuppet(flatLook(FOX), FOX, SPRITE); assert.equal(big.long, SPRITE, 'a size can still be asked for');
});

test('the scale: as many device pixels a sprite pixel as the span leaves, never past the cap or the height asked', () => {
  const L = live(FOX); const sw = spriteW(L);
  for (const room of [200, 320, 412, 800, 1280, 2560, 6000]) {
    for (const span of [1, 1.2, 2, 2.4]) {
      const lay = stripLayout(L, room, { span });
      const cap = Math.round((6 * SPRITE) / L.long);
      assert.equal(lay.px, Math.max(1, Math.min(cap, Math.floor(room / Math.max(sw * span, sw + 2)))), `${room} across, span ${span}`);
      assert.ok(lay.cols * lay.px <= room, 'it fills no more than the room');
      assert.ok(lay.cols * lay.px > room - lay.px, 'and all of it but less than a pixel');
    }
  }
  assert.equal(stripLayout(L, 6000).px, 14, 'a puppet 56 long: at most 14 device pixels a pixel');
  assert.equal(stripLayout(L, 6000, { most: 5 }).px, 5, 'or the cap it is given');
  // a height to keep to
  for (const maxH of [120, 300, 500, 900]) {
    const lay = stripLayout(L, 2000, { span: 2, maxH });
    assert.ok(lay.rows * lay.px <= Math.max(maxH, lay.rows), `${maxH} high at most: ${lay.rows * lay.px}`);
    assert.ok(lay.px === 1 || (lay.rows * (lay.px + 1) > maxH || lay.px === stripLayout(L, 2000, { span: 2 }).px), 'and no smaller than that asks');
  }
  assert.equal(stripLayout(L, 50, { min: 0 }).cols, sw + 2, 'a room too small still holds the whole animal');
  assert.equal(stripLayout(L, 50).cols * stripLayout(L, 50).px >= 200, true, 'a strip is 200 device pixels across at least, unless told');
});

test('the room to either side: from the left edge, or from the middle with mid and stay, the whole animal always on the strip', () => {
  for (const t of VERSIONS) {
    const L = live(t); const sw = spriteW(L); const half = Math.ceil(sw / 2) + 1;
    for (const room of [100, 260, 412, 900, 1280]) {
      for (const o of [{}, { mid: true }, { stay: true }, { span: 1, min: 0 }, { span: 2.4, mid: true }]) {
        const lay = stripLayout(L, room, o); const what = `${t.id} ${t.n}, ${room} across, ${JSON.stringify(o)}`;
        const [lo, hi] = lay.room;
        assert.ok(lo <= 0 && hi >= 0, `${what}: it may stand where it starts`);
        assert.ok(lay.start + lo - half >= -1 && lay.start + hi + half <= lay.cols + 1, `${what}: at either end of its room it is still all on the strip`);
        if (o.mid || o.stay) assert.equal(lay.start, lay.cols >> 1, `${what}: it starts in the middle`);
        else { assert.equal(lo, 0, `${what}: it starts at the left`); assert.equal(lay.start, half); }
        const tall = L.anchor[1] - L.pad + 1;
        if (t.swim === 'crawl') {
          assert.ok(lay.ground >= lay.rows * 0.9 && lay.ground + lay.depth[1] < lay.rows, `${what}: it stands on the sand`);
        } else if (t.moves === 'swim') {
          assert.ok(Math.abs((lay.ground - tall) - (lay.rows - lay.ground)) <= 1, `${what}: as much water under it as over it`);
          assert.deepEqual(lay.depth, o.stay ? [-0, 0] : [-lay.depth[1], lay.depth[1]]); assert.ok(o.stay || lay.depth[1] >= 6, `${what}: room to go up and down`);
          assert.ok(lay.ground - tall + lay.depth[0] >= 0 && lay.ground + lay.depth[1] <= lay.rows, `${what}: and at either end all of it in the water`);
        } else assert.equal(lay.ground, lay.sky + tall, `${what}: the grass starts under its feet`);
        assert.ok(lay.rows > lay.ground, `${what}: grass or water under it`);
      }
    }
  }
  const wide = stripLayout(live(FOX), 1280, { span: 2.4, mid: true });
  assert.ok(wide.room[1] - wide.room[0] >= spriteW(live(FOX)), 'a wide strip leaves the animal room to go about');
});

test('the sky and the grass hold every move: the highest leap, the hearts and z\'s, a frog\'s trailing legs', () => {
  for (const t of ANIMALS) {
    const L = live(t);
    for (const stay of [false, true]) {
      const lay = stripLayout(L, 900, { span: 2, mid: true, stay });
      const brain = brainOf(L, 3); const swims = L.moves === 'swim'; const names = swims ? swimsFor(L.geom) : actsFor(L.moves); let at = 0; const done = new Set();
      for (let i = 0; i < 1200; i += 1) {
        const want = names[at % names.length];
        const out = brain.update(1 / RATE, { travels: !stay, room: lay.room, depth: lay.depth, want, poke: i % 240 === 120, asleep: i >= 1000 && i < 1100 });
        if (out.act === want) at += 1;
        done.add(out.act);
        const f = drawLive(L, out.pose); const y0 = lay.ground - 1 - out.lift + (out.y || 0) - f.anchor[1];   // where the frame's top row is on the strip
        let top = Infinity; let low = -Infinity;
        for (let j = 0; j < f.w * f.h; j += 1) if (f.data[4 * j + 3]) { const y = y0 + Math.floor(j / f.w); if (y < top) top = y; if (y > low) low = y; }
        const fx = fxPixels(L, out.pose); for (let k = 1; k < fx.length; k += 5) top = Math.min(top, y0 + fx[k]);
        assert.ok(top >= 0, `${t.id} ${t.n}${stay ? ' staying' : ''}, ${out.act}: ${-top} rows over the top of the strip`);
        assert.ok(low < lay.rows, `${t.id} ${t.n}${stay ? ' staying' : ''}, ${out.act}: ${low - lay.rows + 1} rows under the strip`);
      }
      for (const name of names) assert.ok(done.has(name), `${t.id}: ${name} was tried`);
    }
  }
});

test('a home stands in the middle of its strip', () => {
  const den = VERSIONS.find((t) => t.kind === 'home'); const L = live(den);
  const lay = stripLayout(L, 412, { span: 1.2, mid: true });
  assert.equal(L.moves, null);
  assert.equal(lay.start, lay.cols >> 1);
  assert.ok(lay.cols >= spriteW(L) + 2);
});
