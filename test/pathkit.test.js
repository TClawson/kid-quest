// Path kit: SVG path strings into polygons, and polygons into pixels (js/pathkit.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { flattenPath, polyArea, polyBox, pointInPoly, segDist, fillPolys, strokePolys, drawLine, distTo } from '../js/pathkit.js';

const K = 0.5523;
const circle = (cx, cy, r) => `M ${cx - r} ${cy} C ${cx - r} ${cy - K * r} ${cx - K * r} ${cy - r} ${cx} ${cy - r} C ${cx + K * r} ${cy - r} ${cx + r} ${cy - K * r} ${cx + r} ${cy} C ${cx + r} ${cy + K * r} ${cx + K * r} ${cy + r} ${cx} ${cy + r} C ${cx - K * r} ${cy + r} ${cx - r} ${cy + K * r} ${cx - r} ${cy} Z`;
const count = (buf, v = 1) => buf.reduce((s, x) => s + (x === v ? 1 : 0), 0);

test('flattenPath reads M L Z, with or without commas and repeated commands', () => {
  const [a] = flattenPath('M 1 2 L 5 2 L 5 6 Z');
  assert.deepEqual(a, { pts: [1, 2, 5, 2, 5, 6], closed: true });
  assert.deepEqual(flattenPath('M1,2 5,2 5,6Z'), [a], 'numbers after M carry on as lines');
  assert.deepEqual(flattenPath('M1 2L5 2 5 6Z'), [a]);
  assert.deepEqual(flattenPath('M -1.5 .5 L 2e1 -3'), [{ pts: [-1.5, 0.5, 20, -3], closed: false }]);
  assert.deepEqual(flattenPath(''), []);
});

test('flattenPath keeps sub-paths apart and drops a doubled closing point', () => {
  const subs = flattenPath('M 0 0 L 4 0 L 4 4 L 0 0 Z M 10 10 L 12 10 M 20 20 L 21 21 L 22 20 Z');
  assert.equal(subs.length, 3);
  assert.deepEqual(subs[0], { pts: [0, 0, 4, 0, 4, 4], closed: true });
  assert.deepEqual(subs[1], { pts: [10, 10, 12, 10], closed: false });
  assert.equal(subs[2].closed, true);
  // drawing on after a Z starts again from the closed shape's first point
  assert.deepEqual(flattenPath('M 3 3 L 6 3 L 6 6 Z L 0 0')[1], { pts: [3, 3, 0, 0], closed: false });
});

test('flattenPath refuses anything a page template may not use', () => {
  for (const d of ['M 0 0 l 5 5', 'm 0 0 L 5 5', 'M 0 0 A 5 5 0 0 1 10 10', 'M 0 0 H 5', 'M 0 0 V 5', 'M 0 0 S 1 1 2 2', 'M 0 0 T 2 2', 'M 0 0 L 5 5 z']) {
    assert.throws(() => flattenPath(d), /only absolute M L C Q Z/, d);
  }
  assert.throws(() => flattenPath('M 0 0 L 5'), /a number is missing/);
  assert.throws(() => flattenPath('M 0 0 C 1 1 2 2 Z'), /a number is missing/);
  assert.throws(() => flattenPath('M 0 0 L 5 5 #'), /stray characters/);
  assert.throws(() => flattenPath('M 0 0 L 5 5; L 1 1'), /stray characters/);
  assert.throws(() => flattenPath('0 0 L 5 5'), /numbers before any command/);
  assert.throws(() => flattenPath('Z'), /nothing to close/);
});

test('curves are cut finely enough: a circle of four cubics stays a circle', () => {
  for (const tol of [0.5, 0.05, 0.005]) {
    const [{ pts, closed }] = flattenPath(circle(50, 40, 30), tol);
    assert.ok(closed);
    let worst = 0;
    for (let i = 0; i < pts.length; i += 2) {
      const j = (i + 2) % pts.length;
      worst = Math.max(worst, Math.abs(Math.hypot(pts[i] - 50, pts[i + 1] - 40) - 30), Math.abs(Math.hypot((pts[i] + pts[j]) / 2 - 50, (pts[i + 1] + pts[j + 1]) / 2 - 40) - 30));
    }
    assert.ok(worst < tol + 0.01, `tol ${tol}: strays ${worst.toFixed(4)}`);   // the four-cubic circle is itself 0.008 off
  }
  assert.ok(flattenPath(circle(50, 40, 30), 0.005)[0].pts.length > flattenPath(circle(50, 40, 30), 0.5)[0].pts.length, 'a tighter tolerance makes more pieces');
  const area = Math.abs(polyArea(flattenPath(circle(50, 40, 30), 0.01)[0].pts));
  assert.ok(Math.abs(area / (Math.PI * 900) - 1) < 0.002, `area ${area}`);
});

test('a quadratic passes through its ends and its middle', () => {
  const [{ pts }] = flattenPath('M 0 0 Q 10 20 20 0', 0.01);
  assert.deepEqual([pts[0], pts[1]], [0, 0]);
  assert.deepEqual(pts.slice(-2), [20, 0]);
  const mid = pts.length / 2 - 1;   // an even number of pieces puts a point at t = 1/2
  assert.ok(Math.abs(pts[mid & ~1] - 10) < 1e-9 && Math.abs(pts[(mid & ~1) + 1] - 10) < 1e-9, 'the curve tops out at (10, 10)');
  assert.deepEqual(flattenPath('M 0 0 Q 5 0 10 0')[0].pts, [0, 0, 10, 0], 'a straight one is one piece');
});

test('polyArea, polyBox, pointInPoly and segDist', () => {
  const sq = [2, 3, 8, 3, 8, 7, 2, 7];
  assert.equal(polyArea(sq), 24);
  assert.equal(polyArea([2, 7, 8, 7, 8, 3, 2, 3]), -24);
  assert.deepEqual(polyBox([{ pts: sq }, { pts: [-1, 5, 3, 9] }]), [-1, 3, 8, 9]);
  assert.ok(pointInPoly(sq, 5, 5)); assert.ok(!pointInPoly(sq, 1, 5)); assert.ok(!pointInPoly(sq, 5, 8));
  const ell = [0, 0, 10, 0, 10, 4, 4, 4, 4, 10, 0, 10];   // an L: the notch is outside
  assert.ok(pointInPoly(ell, 2, 8)); assert.ok(pointInPoly(ell, 8, 2)); assert.ok(!pointInPoly(ell, 8, 8));
  assert.equal(segDist(5, 5, 0, 0, 10, 0), 5);
  assert.equal(segDist(-3, 4, 0, 0, 10, 0), 5, 'past the end, it is the distance to the end');
  assert.equal(segDist(3, 4, 0, 0, 0, 0), 5, 'a segment of no length is a point');
});

test('fillPolys fills pixels whose centre is inside', () => {
  const w = 20; const h = 16; const buf = new Uint8Array(w * h);
  fillPolys(buf, w, h, flattenPath('M 3 2 L 11 2 L 11 9 L 3 9 Z'), 1);
  assert.equal(count(buf), 8 * 7);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) assert.equal(buf[y * w + x], x >= 3 && x < 11 && y >= 2 && y < 9 ? 1 : 0);
  const half = new Uint8Array(w * h); fillPolys(half, w, h, flattenPath('M 3.5 2.5 L 10.5 2.5 L 10.5 8.5 L 3.5 8.5 Z'), 7);
  assert.equal(count(half, 7), 7 * 6, 'edges on pixel centres take the left and top ones only, so shapes side by side do not overlap');
});

test('fillPolys: a circle to within 1%, a transform, clipping, and the non-zero rule', () => {
  const w = 200; const h = 200; const buf = new Uint8Array(w * h);
  fillPolys(buf, w, h, flattenPath(circle(100, 100, 80)), 1);
  assert.ok(Math.abs(count(buf) / (Math.PI * 6400) - 1) < 0.01);
  const tf = { s: 4, x: 10, y: 20 }; const b2 = new Uint8Array(w * h);
  fillPolys(b2, w, h, flattenPath('M 12 22 L 20 22 L 20 30 L 12 30 Z'), 1, tf);   // 8 mm square at 4 px/mm from pixel (8, 8)
  assert.equal(count(b2), 32 * 32); assert.equal(b2[8 * w + 8], 1); assert.equal(b2[7 * w + 8], 0); assert.equal(b2[39 * w + 39], 1); assert.equal(b2[40 * w + 40], 0);
  const b3 = new Uint8Array(100); fillPolys(b3, 10, 10, flattenPath('M -50 -50 L 50 -50 L 50 50 L -50 50 Z'), 1);
  assert.equal(count(b3), 100, 'a shape hanging off every side fills what there is');
  // two squares drawn the same way round, overlapping: the overlap is still inside (SVG's default rule)
  const b4 = new Uint8Array(400); fillPolys(b4, 20, 20, flattenPath('M 2 2 L 12 2 L 12 12 L 2 12 Z M 8 8 L 18 8 L 18 18 L 8 18 Z'), 1);
  assert.equal(count(b4), 100 + 100 - 16);
  // a ring: the inner square runs the other way round and is a hole
  const b5 = new Uint8Array(400); fillPolys(b5, 20, 20, flattenPath('M 2 2 L 18 2 L 18 18 L 2 18 Z M 6 6 L 6 14 L 14 14 L 14 6 Z'), 1);
  assert.equal(count(b5), 256 - 64); assert.equal(b5[10 * 20 + 10], 0);
});

test('strokePolys draws a line of the asked width with round ends', () => {
  const w = 60; const h = 40; const buf = new Uint8Array(w * h);
  strokePolys(buf, w, h, flattenPath('M 10 20 L 50 20'), 6, 2);
  for (let y = 0; y < h; y += 1) assert.equal(buf[y * w + 30], y >= 17 && y < 23 ? 2 : 0, `row ${y}`);
  assert.equal(buf[20 * w + 8], 2, 'the round end reaches past the end point'); assert.equal(buf[20 * w + 6], 0);
  assert.equal(buf[17 * w + 7], 0, "and is round: a square end would reach this corner"); assert.equal(buf[20 * w + 7], 2);
  const area = count(buf, 2); const want = 40 * 6 + Math.PI * 9;
  assert.ok(Math.abs(area / want - 1) < 0.04, `${area} pixels for ${want.toFixed(0)}`);
  const thin = new Uint8Array(w * h); strokePolys(thin, w, h, flattenPath('M 5 5 L 55 35'), 0.2, 1);
  for (let x = 6; x < 55; x += 1) { let any = 0; for (let y = 0; y < h; y += 1) any += thin[y * w + x]; assert.ok(any >= 1, `a hairline still marks column ${x}`); }
  const ring = new Uint8Array(w * h); strokePolys(ring, w, h, flattenPath('M 10 10 L 50 10 L 50 30 L 10 30 Z'), 2, 1);
  assert.equal(ring[20 * w + 10], 1, 'a closed shape gets its closing side'); assert.equal(ring[20 * w + 30], 0);
  const scaled = new Uint8Array(w * h); strokePolys(scaled, w, h, flattenPath('M 105 110 L 125 110'), 1, 1, { s: 2, x: 100, y: 100 });
  assert.equal(scaled[20 * w + 30], 1); assert.equal(scaled[19 * w + 30], 1); assert.equal(scaled[18 * w + 30], 0);
});

test('drawLine joins two pixels without gaps and stays inside the picture', () => {
  const w = 12; const h = 9;
  for (const [x0, y0, x1, y1] of [[1, 1, 10, 7], [10, 1, 1, 7], [3, 8, 3, 0], [0, 4, 11, 4], [2, 2, 2, 2], [9, 7, 2, 6]]) {
    const buf = new Uint8Array(w * h); drawLine(buf, w, h, x0, y0, x1, y1, 1);
    assert.equal(buf[y0 * w + x0], 1); assert.equal(buf[y1 * w + x1], 1);
    assert.equal(count(buf), Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) + 1, 'one pixel a step along the longer side');
  }
  const buf = new Uint8Array(w * h); drawLine(buf, w, h, -5, -5, 20, 20, 1);
  assert.equal(count(buf), 9, 'the part off the picture is skipped');
});

test('distTo measures how far marked pixels are, or how deep inside a shape', () => {
  const w = 41; const h = 41; const m = new Uint8Array(w * h); m[20 * w + 20] = 1;
  const d = distTo(m, w, h);
  assert.equal(d[20 * w + 20], 0); assert.equal(d[20 * w + 27], 7); assert.equal(d[5 * w + 20], 15);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const real = Math.hypot(x - 20, y - 20); assert.ok(Math.abs(d[y * w + x] - real) <= 0.09 * real + 1e-6, `(${x}, ${y}): ${d[y * w + x]} for ${real}`); }
  const box = new Uint8Array(w * h); fillPolys(box, w, h, flattenPath('M 10 10 L 30 10 L 30 30 L 10 30 Z'), 1);
  const deep = distTo(box, w, h, false);
  assert.equal(deep[5 * w + 5], 0); assert.equal(deep[10 * w + 20], 1); assert.equal(deep[20 * w + 20], 10); assert.equal(deep[20 * w + 29], 1);
  assert.ok(distTo(new Uint8Array(9), 3, 3).every((v) => v > 1000), 'nothing marked: far from everything');
});
