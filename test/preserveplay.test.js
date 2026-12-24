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

// ---------- hide and seek, and "copy me" ----------

test('every hiding place hides an animal of each size it lists: a little shows on its peek side, and the scenery is really over it', async () => {
  const { HIDES, hidesFor } = await import('../js/preservelife.js');
  const { hideMask, hideShare, hidePlace, hideOut, SIZE_BOX, PEEK_MORE } = await import('../js/preserveplay.js');
  const { HOLLOW } = await import('../js/preserveart.js');
  for (const size of ['s', 'm', 'l']) assert.ok(hidesFor(size).length >= 3, `three places hide size ${size}`);
  assert.deepEqual(HIDES.filter((h) => !h.sizes).map((h) => h.id).sort(), ['reeds', 'sign'], 'the thin sign and reeds hide nobody');
  for (const spot of HIDES) {
    for (const size of spot.sizes) {
      const n = hideShare(spot, size); const more = hideShare(spot, size, PEEK_MORE); const what = `${spot.id} ${size}`;
      assert.ok(hideMask(spot).foot > 0, `${what}: its scenery is in the panel`);
      assert.ok(n.shows >= 0.008 * n.all && n.shows <= 0.2 * n.all, `${what}: a little shows (${n.shows} of ${n.all})`);
      assert.ok(n.covered >= 0.1 * n.all, `${what}: the scenery is drawn over it (${n.covered} of ${n.all})`);
      assert.ok(more.shows > n.shows, `${what}: peeking out shows more`);
      const p = hidePlace(spot, size); const o = hideOut(spot, size); const [w] = SIZE_BOX[size];
      assert.equal(p.face, spot.peek === 'left' ? -1 : 1, `${what}: it faces the way it peeks`);
      assert.ok(o.x - w / 2 >= 0 && o.x + w / 2 <= HOLLOW.W && o.y >= HOLLOW.ground[0] && o.y <= HOLLOW.ground[1], `${what}: it steps out in the panel, on the ground`);
      assert.equal(hideShare({ ...spot, id: 'nowhere' }, size).covered, 0, 'no scenery, nothing drawn over it');
    }
  }
});

test('at every hiding place some of the hider really shows: no scenery standing before it is drawn over what peeks out', async () => {
  const { HIDES } = await import('../js/preservelife.js');
  const { hidePlace, hideOut, hideCut, hideRow, hideBehind, sceneryFoot, SIZE_BOX } = await import('../js/preserveplay.js');
  const { HOLLOW, hollowPixels, SCENERY } = await import('../js/preserveart.js');
  const pieces = ['oak', 'bank', 'stump', 'thicket'];   // the scenery craftpreserve.js draws again, by its foot row, over whoever stands behind it
  for (const night of [false, true]) {
    const { owner } = hollowPixels(night); const over = (x, y, row) => pieces.some((id) => owner[y * HOLLOW.W + x] === SCENERY[id] && sceneryFoot(id) > row);
    for (const spot of HIDES) for (const size of spot.sizes) {
      const [w, h] = SIZE_BOX[size]; const p = hidePlace(spot, size); const row = hideRow(spot); const what = `${spot.id} ${size}${night ? ' at night' : ''}`; let shows = 0; let lost = 0;
      for (let y = p.y - h + 1; y <= p.y; y += 1) for (let x = Math.round(p.x - w / 2); x < Math.round(p.x - w / 2) + w; x += 1) if (!hideCut(spot, x, y)) { if (over(x, y, row)) lost += 1; else shows += 1; }
      assert.ok(shows >= 0.008 * w * h && lost === 0, `${what}: ${shows} pixels show, ${lost} painted over`);
      const o = hideOut(spot, size); let hid = 0;   // found, it stands beside the place in full view
      for (let y = o.y - h + 1; y <= o.y; y += 1) for (let x = Math.ceil(o.x - w / 2); x < o.x + w / 2; x += 1) if (over(x, y, o.y)) hid += 1;
      assert.equal(hid, 0, `${what}: found, nothing stands over it`);
    }
  }
  // a colored home over the painted bush: the hider peeks out past the home's right side, at the ground, and none of it lies on the home
  const thicket = HIDES.find((h) => h.home); const S = { w: 90, h: 80, on: new Uint8Array(90 * 80).fill(1) }; const X = 565; const Y = 77;
  const spot = hideBehind(thicket, S, X, Y);
  for (const size of spot.sizes) {
    const [w, h] = SIZE_BOX[size]; const p = hidePlace(spot, size); let shows = 0;
    for (let y = p.y - h + 1; y <= p.y; y += 1) for (let x = Math.round(p.x - w / 2); x < Math.round(p.x - w / 2) + w; x += 1) if (!hideCut(spot, x, y)) { shows += 1; assert.ok(x >= X + S.w, 'past the home\'s side'); }
    assert.ok(shows >= 0.02 * w * h && shows <= 0.2 * w * h, `behind the home ${size}: a little shows (${shows})`);
    assert.ok(p.y >= Y + S.h - 5, 'its feet at the ground by the home\'s foot');
  }
});

test('a hiding animal\'s frame: what the scenery stands over and what is out of sight cleared, the rest shows on the peek side', async () => {
  const { HIDES } = await import('../js/preservelife.js');
  const { hidePlace, hideFrame, hideCut, SIZE_BOX } = await import('../js/preserveplay.js');
  const { HOLLOW } = await import('../js/preserveart.js');
  const stump = HIDES.find((h) => h.id === 'stump'); const [w, h] = SIZE_BOX.m; const p = hidePlace(stump, 'm');
  const data = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < data.length; i += 4) data.set([200, 100, 40, 255], i);
  const X = Math.round(p.x - w / 2); const Y = p.y - h + 1;
  const f = hideFrame({ w, h, data }, X, Y, stump);
  let shows = 0; let covered = 0;
  for (let v = 0; v < h; v += 1) for (let u = 0; u < w; u += 1) {
    const o = 4 * (v * w + u); const c = hideCut(stump, X + u, Y + v);
    if (c) { covered += c === 1 ? 1 : 0; assert.equal(f.data[o + 3], 0, 'the painted stump shows there, not a copy of it over whoever stands in front'); }
    else { shows += 1; assert.deepEqual([...f.data.subarray(o, o + 4)], [200, 100, 40, 255]); }
  }
  assert.ok(shows > 0 && covered > shows, `${shows} show, ${covered} under the stump`);
  assert.ok(f.box[0] > HOLLOW.perch.x, 'what shows is mostly its front, past the stump\'s right end');
  assert.equal(hideFrame({ w, h, data }, 0, -h - 4, stump).box, null, 'off the panel: nothing shows');
});

test('copy me: each right tap counts, a wrong one starts again, and the whole sequence finishes it', async () => {
  const { copyTap } = await import('../js/preserveplay.js');
  const seq = ['pounce', 'sit', 'pounce'];
  assert.deepEqual(copyTap(seq, 0, 'pounce'), { ok: true, done: 1, finished: false });
  assert.deepEqual(copyTap(seq, 1, 'sit'), { ok: true, done: 2, finished: false });
  assert.deepEqual(copyTap(seq, 2, 'shake'), { ok: false, done: 0, finished: false });
  assert.deepEqual(copyTap(seq, 2, 'pounce'), { ok: true, done: 3, finished: true });
  assert.deepEqual(copyTap(seq, 0, 'sit'), { ok: false, done: 0, finished: false });
});

test('a brain asked to shake its head no does it at once and then goes on', () => {
  const t = PAGES.find((p) => p.id === 'oak-frog');
  const L = makeLive(partLook(partMasks(t, LIVE_LONG)), t, LIVE_LONG);
  const b = new LiveBrain(L, 3);
  b.update(1 / RATE, {});
  let out = b.update(1 / RATE, { want: 'no', now: true });
  assert.equal(out.act, 'no');
  for (let i = 0; i < 30; i += 1) out = b.update(1 / RATE, {});
  assert.notEqual(out.act, 'no', 'a short act');
});

test('a tap in a crowd: an animal\'s own pixels front to back, then a home\'s pixels, then the animals\' boxes', async () => {
  const { tapPick, opaqueAt } = await import('../js/preserveplay.js');
  // a frame w x h at X, Y whose opaque pixels are where on(u, v) says
  const frame = (X, Y, w, h, on) => { const data = new Uint8ClampedArray(w * h * 4); for (let v = 0; v < h; v += 1) for (let u = 0; u < w; u += 1) if (on(u, v)) data[4 * (v * w + u) + 3] = 255; return { X, Y, w, h, data }; };
  const disc = (r) => (u, v) => (u - r) ** 2 + (v - r) ** 2 <= r * r;
  const bear = { id: 'bear', hit: frame(100, 100, 40, 40, disc(19)), box: [98, 98, 44, 44] };        // big, in front
  const squirrel = { id: 'squirrel', hit: frame(130, 90, 20, 20, disc(9)), box: [128, 88, 24, 24] };   // smaller, behind it, peeking past its back
  const den = { id: 'den', hit: { X: 60, Y: 80, w: 50, h: 40, on: Uint8Array.from({ length: 2000 }, (_, j) => ((j % 50) < 45 ? 1 : 0)) } };   // x 60 to 104
  const front = [bear, squirrel];
  assert.ok(opaqueAt(bear.hit, 120, 120) && !opaqueAt(bear.hit, 101, 101) && !opaqueAt(bear.hit, 90, 120));
  assert.deepEqual(pick(tapPick(120, 120, front, [den])), ['animal', 'bear', 'pixel'], 'the bear\'s own body');
  assert.deepEqual(pick(tapPick(146, 99, front, [den])), ['animal', 'squirrel', 'pixel'], 'the squirrel past the bear\'s back, inside the bear\'s box');
  assert.deepEqual(pick(tapPick(102, 102, front, [den])), ['home', 'den', 'pixel'], 'the den, in a corner of the bear\'s box off its body');
  assert.deepEqual(pick(tapPick(139, 139, front, [den])), ['animal', 'bear', 'box'], 'off every body and home: the front box');
  assert.equal(tapPick(20, 20, front, [den]), null, 'nothing there');
  function pick(p) { return p && [p.kind, p.item.id, p.by]; }
});

test('a "copy me" button\'s picture is cut to what tells the act apart: a heron\'s head and neck, an owl\'s head; others whole', async () => {
  const { trickPicture, trickFocus } = await import('../js/preserveplay.js');
  const { actPose } = await import('../js/craftlive.js');
  const { tricksOf } = await import('../js/preservelife.js');
  const { hollowLong } = await import('../js/craftrules.js');
  const HUES = ['#e07b28', '#c9403a', '#3f9a4c', '#3568c9', '#8a56b8', '#f2d83b', '#7b4a2b', '#2b8a8a'];
  const pictures = (id) => {
    const t = PAGES.find((p) => p.id === id); const long = hollowLong(t); const m = partMasks(t, long);
    const flat = { w: m.w, h: m.h, pal: HUES, px: Uint8Array.from(m.owner, (o) => (o ? ((o - 1) % HUES.length) + 1 : 0)) };
    const L = makeLive(flat, t, long); const P = makeLive(partLook(m), t, long);
    return tricksOf(t.id, t.moves).map((act) => { const pose = actPose(L, act); const f = drawLive(L, pose); const whole = trickPicture(f, drawLive(P, pose), { ...t, id: '' }, ''); return { act, whole, cut: trickPicture(f, drawLive(P, pose), t, act) }; });
  };
  const heron = pictures('oak-heron');
  assert.deepEqual(heron.map((p) => p.act), ['preen', 'sniff', 'shake']);
  for (const p of heron) assert.ok(p.cut.h < 0.75 * p.whole.h, `the heron's ${p.act}: its head and neck, not its legs (${p.cut.h} of ${p.whole.h} rows)`);
  const same = (a, b) => a.w === b.w && a.h === b.h && a.data.every((v, i) => v === b.data[i]);
  for (let i = 0; i < 3; i += 1) for (let j = i + 1; j < 3; j += 1) assert.ok(!same(heron[i].cut, heron[j].cut), `the heron's ${heron[i].act} and ${heron[j].act} differ`);
  const owl = pictures('oak-owl');
  assert.ok(same(owl[0].cut, owl[0].whole), 'the owl\'s flap: the whole owl');
  assert.ok(owl[1].cut.h < owl[1].whole.h && owl[2].cut.h < owl[2].whole.h, 'its swivel and wink: its head');
  for (const p of pictures('oak-fox')) assert.ok(same(p.cut, p.whole), `the fox's ${p.act}: the whole fox`);
  assert.equal(trickFocus('oak-monarch', 'wink'), null, 'a butterfly\'s head is too small to show alone');
  assert.deepEqual(trickFocus('oak-robin', 'wink'), ['head', 'ear']);
});
