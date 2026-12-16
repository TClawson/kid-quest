// The pure parts of Oak Hollow's wish games (js/preserveplay.js): which part of a live animal is
// under a finger, rubbing strokes, a tossed snack's arc, aim and catch, a drawn snack shrunk to
// panel pixels; and a live brain asked for an act at once (js/craftlive.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  partLook, partAt, STROKE, STROKES, OFF_SPOT, rubStart, rubMove, GRAVITY, arcAt, aimAt, flickSpeed, NEAR, CATCH, within, bonks, bounceOff, shrinkSprite,
} from '../js/preserveplay.js';
import { PAGES } from '../js/craftpages.js';
import { partMasks } from '../js/craftpage.js';
import { LIVE_LONG } from '../js/craftrules.js';
import { makeLive, drawLive, LiveBrain, RATE } from '../js/craftlive.js';
import { patSpot } from '../js/preservelife.js';

const FOX = PAGES.find((p) => p.id === 'oak-fox');

test('a puppet of part colors stands like the animal, and partAt names the part under a pixel', () => {
  const m = partMasks(FOX, LIVE_LONG);
  const look = partLook(m);
  assert.equal(look.pal.length, FOX.parts.length);
  const L = makeLive(look, FOX, LIVE_LONG); const f = drawLive(L);
  // every part shows somewhere, and a pixel's part is its owner at the puppet's size
  const seen = new Set();
  for (let y = 0; y < f.h; y += 1) for (let x = 0; x < f.w; x += 1) { const i = partAt(f, x, y, 0); if (i >= 0) seen.add(i); }
  assert.ok(seen.size >= FOX.parts.length - 2, `most parts show (${seen.size} of ${FOX.parts.length})`);
  // clear pixels are no part; an outline pixel takes the nearest part
  assert.equal(partAt(f, 0, 0), -1);
  const inks = [];
  for (let j = 0; j < f.w * f.h; j += 1) { const o = 4 * j; if (f.data[o + 3] && f.data[o + 1] !== 200) inks.push([j % f.w, Math.floor(j / f.w)]); }
  assert.ok(inks.length > 20, 'it has an outline');
  assert.ok(inks.every(([x, y]) => partAt(f, x, y, 0) === -1));
  const named = inks.filter(([x, y]) => partAt(f, x, y, 2) >= 0).length;
  assert.ok(named > inks.length * 0.9, `nearly every outline pixel takes a part (${named} of ${inks.length})`);
  const ink = inks.find(([x, y]) => partAt(f, x, y, 2) >= 0);
  // today's pat spot is found on the fox: its tail, back or ears are under some pixels
  const spot = patSpot('kid_ava', 'oak-fox', '2026-12-21', FOX);
  const ids = new Set(spot.parts); let n = 0;
  for (let y = 0; y < f.h; y += 1) for (let x = 0; x < f.w; x += 1) { const i = partAt(f, x, y, 0); if (i >= 0 && ids.has(FOX.parts[i].id)) n += 1; }
  assert.ok(n > 6, `the ${spot.spot} shows (${n} pixels)`);
  // a flipped pose flips the parts too
  const g = drawLive(L, { flip: true }); const at = [f.w - 1 - ink[0], ink[1]];
  assert.equal(partAt(g, at[0], at[1], 2) >= 0, true);
});

test('rubbing: a stroke is STROKE pixels one way over the spot; three of them make a pat; rubbing elsewhere is a wrong rub', () => {
  assert.equal(STROKES, 3);
  let r = rubStart(); let strokes = 0; let wrong = 0;
  const go = (x, y, on) => { const o = rubMove(r, x, y, on); r = o.rub; if (o.stroke) strokes += 1; if (o.wrong) wrong += 1; };
  go(10, 10, 'spot');
  for (let x = 11; x <= 10 + STROKE; x += 1) go(x, 10, 'spot');
  assert.equal(strokes, 1, 'one stroke one way');
  go(10 + STROKE + 3, 10, 'spot');
  assert.equal(strokes, 1, 'going on the same way is the same stroke');
  for (let x = 10 + STROKE + 2; x >= 6; x -= 1) go(x, 10, 'spot');
  assert.equal(strokes, 2, 'back the other way: a second');
  for (let x = 7; x <= 12; x += 1) go(x, 10, 'spot');
  assert.equal(r.n, 3);
  assert.equal(wrong, 0);
  // a finger lifted (off the animal) does not count the jump to where it lands
  r = rubStart(); strokes = 0;
  go(10, 10, 'spot'); go(40, 10, null); go(41, 10, 'spot');
  assert.equal(strokes, 0);
  // elsewhere on the animal: a wrong rub every OFF_SPOT pixels, and going back on the spot forgives it
  r = rubStart(); wrong = 0;
  go(0, 0, 'off'); for (let x = 1; x <= OFF_SPOT; x += 1) go(x, 0, 'off');
  assert.equal(wrong, 1);
  go(OFF_SPOT + 1, 0, 'spot'); go(OFF_SPOT - 4, 0, 'off');
  assert.equal(wrong, 1, 'not yet: the count started again');
  // pure: the state passed in is not changed
  const s0 = rubStart(); rubMove(s0, 1, 1, 'spot'); assert.deepEqual(s0, rubStart());
});

test('a toss: an arc that falls, aimed to reach a point in time, a flick\'s speed, and catching', () => {
  const th = aimAt([100, 190], [140, 120], 0.8);
  const end = arcAt(th, 0.8);
  assert.ok(Math.abs(end[0] - 140) < 1e-9 && Math.abs(end[1] - 120) < 1e-9, 'it gets there on time');
  assert.ok(th.vy < 0, 'thrown up');
  const top = arcAt(th, -th.vy / GRAVITY); assert.ok(top[1] < 120, 'it goes up over the point and falls onto it');
  assert.deepEqual(arcAt(th, 0), [100, 190]);
  // a flick: the finger's last moves
  assert.deepEqual(flickSpeed([]), [0, 0]);
  const s = [{ x: 0, y: 0, t: 0 }, { x: 10, y: -5, t: 50 }, { x: 30, y: -20, t: 100 }, { x: 50, y: -40, t: 150 }];
  const [vx, vy] = flickSpeed(s, 90);
  assert.equal(Math.round(vx), 400); assert.equal(Math.round(vy), -350);
  // near and catch
  assert.ok(NEAR > CATCH);
  assert.equal(within([0, 0], [3, 4], 5), true); assert.equal(within([0, 0], [3, 4.1], 5), false);
  // a bonk: about one first throw in three, the same all day
  const n = Array.from({ length: 300 }, (_, i) => bonks('kid_ava', '2026-12-21', i)).filter(Boolean).length;
  assert.ok(n > 60 && n < 140, `${n} of 300`);
  assert.equal(bonks('kid_ava', '2026-12-21', 4), bonks('kid_ava', '2026-12-21', 4));
  const b = bounceOff([50, 60], 120); assert.ok(b.vx < 0 && b.vy < 0, 'back the way it came, and up');
});

test('a drawn snack shrinks to panel pixels: cut to its box, the most used color, clear where mostly clear', () => {
  const w = 32; const h = 32; const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const o = 4 * (y * w + x);
    if (Math.hypot(x - 16, y - 18) < 10) data.set([201, 42, 42, 255], o); else if (x >= 15 && x <= 17 && y >= 3 && y < 9) data.set([47, 158, 68, 255], o);
  }
  const f = shrinkSprite({ w, h, data }, 9);
  assert.ok(f.w <= 9 && f.h <= 9 && Math.max(f.w, f.h) >= 8, `${f.w} x ${f.h}`);
  const colors = new Set(); let clear = 0;
  for (let i = 0; i < f.w * f.h; i += 1) { if (f.data[4 * i + 3]) colors.add(f.data.slice(4 * i, 4 * i + 3).join()); else clear += 1; }
  assert.ok(colors.has('201,42,42'), 'the berry red');
  assert.ok([...colors].every((c) => c === '201,42,42' || c === '47,158,68'), 'only its own colors');
  assert.ok(clear > 0, 'round, not a square');
  assert.equal(shrinkSprite({ w: 4, h: 4, data: new Uint8ClampedArray(64) }).w, 0, 'a blank snack is nothing');
  const small = { w: 3, h: 2, data: new Uint8ClampedArray(24).fill(255) };
  assert.deepEqual([shrinkSprite(small).w, shrinkSprite(small).h], [3, 2], 'a small one keeps its size');
});

test('a brain asked for an act now begins it at once, on the ground; without now it waits for the act it is in', () => {
  const L = makeLive(partLook(partMasks(FOX, LIVE_LONG)), FOX, LIVE_LONG);
  const run = (now) => {
    const b = new LiveBrain(L, 7); let o;
    for (let i = 0; i < 30; i += 1) o = b.update(1 / RATE, { travels: true, room: [-60, 60] });
    o = b.update(1 / RATE, { travels: true, room: [-60, 60], want: 'shake', now });
    const first = o.act;
    for (let i = 0; i < 40 && o.act !== 'shake'; i += 1) o = b.update(1 / RATE, { travels: true, room: [-60, 60] });
    return { first, later: o.act };
  };
  assert.equal(run(true).first, 'shake');
  assert.equal(run(true).later, 'shake');
  const slow = run(false);
  assert.equal(slow.later, 'shake', 'it still comes, after the act it was in');
});
