// The rainforest's jaguar and toucan (js/jungleart.js): their sizes, that every pose stands on the
// bottom of its picture facing right, the far legs a step darker than the near ones, the tail flick
// moving only the tail, and the toucan's bill, head and banana measures mirroring. No canvas: the
// *Geo functions measure the drawings in buffers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { jaguarGeo, JAGUAR_POSES, toucanGeo, TOUCAN_MOODS } from '../js/jungleart.js';

/** The filled cells of a buffer inside a picture w x h (the outline at 0 and w - 1). */
const cells = (b, w, h) => { const out = []; for (let y = -1; y < h - 1; y += 1) for (let x = -1; x < w - 1; x += 1) if (b.get(x, y)) out.push([x, y, b.get(x, y), b.tag(x, y)]); return out; };

test('the jaguar stands about 34 x 18, lies about 36 x 12, sits about 24 x 22', () => {
  const G = jaguarGeo();
  assert.ok(G.stand.w >= 32 && G.stand.w <= 37 && G.stand.h >= 17 && G.stand.h <= 19, `standing ${G.stand.w} x ${G.stand.h}`);
  assert.ok(G.sleep.w >= 32 && G.sleep.w <= 38 && G.sleep.h <= 13, `asleep ${G.sleep.w} x ${G.sleep.h}`);
  assert.deepEqual([G.flick.w, G.flick.h], [G.sleep.w, G.sleep.h], 'the tail flick is the same size as the nap');
  assert.ok(G.sit.h >= 20 && G.sit.w <= 26, `sitting ${G.sit.w} x ${G.sit.h}`);
  assert.ok(G.leap.w > G.stand.w, 'stretched out longer when it leaps');
  for (const pose of JAGUAR_POSES) {
    const { buf, w, h } = G[pose];
    const all = cells(buf, w, h);
    assert.equal(Math.max(...all.map((c) => c[1])), h - 2, `${pose}: on the bottom row of its picture (the outline under it)`);
    if (pose !== 'flick') assert.equal(Math.min(...all.map((c) => c[0])), -1, `${pose}: the picture starts at its outline`);
    // facing right: the nose is the rightmost of its colors
    const nose = all.filter((c) => c[2] === '#5a2a20');
    assert.ok(nose.length && nose.every((c) => c[0] >= w - 4), `${pose}: its nose at the right`);
  }
});

test('the far legs are a step darker than the near ones, and the flick moves only its tail', () => {
  const G = jaguarGeo();
  const { buf, w, h } = G.stand;
  const legRow = h - 4; // a row through all four legs
  const row = cells(buf, w, h).filter((c) => c[1] === legRow && c[3] === 'coat');
  const runs = [];
  for (const c of row.sort((a, b) => a[0] - b[0])) { const r = runs[runs.length - 1]; if (r && c[0] === r[r.length - 1][0] + 1) r.push(c); else runs.push([c]); }
  assert.equal(runs.length, 4, `four legs to count (${runs.length})`);
  const dark = (r) => r.some((c) => c[2] === '#6a3a10');
  assert.deepEqual(runs.map(dark), [false, true, false, true], 'a hind pair and a front pair: near hind, far hind, near front, far front');
  assert.ok(runs[2][0][0] - runs[1][runs[1].length - 1][0] > 5, 'the belly clear between the two pairs');
  const a = cells(G.sleep.buf, G.sleep.w, G.sleep.h); const b = cells(G.flick.buf, G.flick.w, G.flick.h);
  const key = (c) => c.join();
  const differ = [...a.filter((c) => !b.some((d) => key(d) === key(c))), ...b.filter((c) => !a.some((d) => key(d) === key(c)))];
  assert.ok(differ.length > 0 && differ.every((c) => c[0] < 9), 'only the tail, at the back, moves');
});

test('at twice the size for the show, the seat on its back lines up', () => {
  const one = jaguarGeo(1); const two = jaguarGeo(2);
  for (const pose of ['stand', 'leap']) {
    assert.equal(two[pose].w, (one[pose].w - 2) * 2 + 2, `${pose} twice as wide`);
    assert.ok(Math.abs(two[pose].seat.x - one[pose].seat.x * 2) <= 2, `${pose}: the seat in the same place`);
    assert.ok(two[pose].seat.y > 0 && two[pose].seat.y < two[pose].h / 2, `${pose}: the seat on top of its back`);
  }
});

test('the toucan is about 16 long and under 9 high (so it asks for the party\'s heart), its bill and head mirror', () => {
  const T = toucanGeo();
  assert.ok(T.w >= 15 && T.w <= 17, `nose to tail ${T.w}`);
  for (const mood of TOUCAN_MOODS) {
    for (const [wing, b] of T.bufs[mood].entries()) {
      const all = cells(b, T.w, T.h);
      const xs = all.map((c) => c[0]); const ys = all.map((c) => c[1]);
      assert.ok(Math.max(...xs) - Math.min(...xs) + 1 <= T.w && Math.max(...ys) < T.h - 1, `${mood} ${wing} inside its picture`);
    }
    // the bird itself (wings folded) is less than 9 high
    const body = cells(T.bufs[mood][1], T.w, T.h).map((c) => c[1]);
    assert.ok(Math.max(...body) - Math.min(...body) + 1 < 9, `${mood}: a small bird`);
  }
  assert.equal(T.bill[0].x, T.w - 1 - T.bill[1].x, 'the bill mirrors');
  assert.equal(T.head[0].x, T.w - 1 - T.head[1].x, 'the head mirrors');
  assert.ok(T.bill[1].x > T.head[1].x + 3, 'the bill out in front of its head');
  // the bill is the big orange and yellow thing, its tip dark
  const bill = cells(T.bufs.calm[1], T.w, T.h).filter((c) => ['#ffcc2e', '#ff8a1e', '#e8601a', '#fff3a0'].includes(c[2]));
  assert.ok(bill.length >= 10 && bill.every((c) => c[0] >= 8), `a big bill at the front (${bill.length} cells)`);
});
