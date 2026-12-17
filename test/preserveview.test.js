// Where Oak Hollow's view stands over its wide panel (js/preserveview.js): where a new opening
// starts, the newest animal, a glide's target and its steps, an edge pointer's side and the view
// following a dashing animal. Pure, no DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GLIDE_MS, leftFor, viewStart, newestOf, sideOf, follow, glideAt } from '../js/preserveview.js';
import { HOLLOW } from '../js/preserveart.js';

const W = HOLLOW.W; const span = 500;
const den = HOLLOW.homes.find((h) => h.id === 'oak-den').x;

test('a glide\'s target puts the point in the view\'s middle, kept inside the panel', () => {
  assert.equal(leftFor(600, span, W), 350);
  assert.equal(leftFor(600.4, span, W), 350, 'a whole panel pixel');
  assert.equal(leftFor(40, span, W), 0, 'at the left end');
  assert.equal(leftFor(950, span, W), W - span, 'at the right end');
  assert.equal(leftFor(500, 1200, W), 0, 'a view wider than the panel shows it all');
});

test('a new opening starts on the wish, else where the kid left it, else the newest animal, else the den', () => {
  assert.equal(viewStart({ wish: 880, kept: 100, newest: 300, den, span, W }), leftFor(880, span, W), 'an open wish comes first');
  assert.equal(viewStart({ kept: 212.5, newest: 300, den, span, W }), 213, 'where the kid left it this session');
  assert.equal(viewStart({ kept: 900, den, span, W }), W - span, 'kept inside the panel when the screen grew');
  assert.equal(viewStart({ kept: 0, newest: 800, den, span, W }), 0, 'a view left at the very left is kept');
  assert.equal(viewStart({ newest: 700, den, span, W }), leftFor(700, span, W), 'the newest animal');
  assert.equal(viewStart({ den, span, W }), leftFor(den, span, W), 'nobody: the den');
  assert.equal(viewStart({ newest: null, den, span, W }), 0, 'the den is at the left end');
});

test('the newest animal: the latest day it came alive, the later page on the same day', () => {
  const kid = { craft: { pages: { 'oak-fox': { a: 1, d: '2026-12-10' }, 'oak-bear': { a: 1, d: '2026-12-15' }, 'oak-frog': { a: 1, d: '2026-12-12' }, 'oak-owl': { a: 1, d: '2026-12-15' } } } };
  const cast = ['oak-fox', 'oak-owl', 'oak-bear', 'oak-frog'].map((id) => ({ id }));
  assert.equal(newestOf(kid, cast).id, 'oak-bear', 'of the two on the 15th, the later in page order');
  assert.equal(newestOf(kid, cast.slice(0, 1)).id, 'oak-fox');
  assert.equal(newestOf(kid, []), null);
  assert.equal(newestOf({ craft: { pages: { 'oak-fox': { a: 2 } } } }, cast).id, 'oak-frog', 'no days known (a sibling\'s index): the last in page order');
});

test('an edge pointer\'s side: past the left or right edge, or in view', () => {
  assert.equal(sideOf(100, 300, span), -1);
  assert.equal(sideOf(900, 300, span), 1);
  assert.equal(sideOf(500, 300, span), 0);
  assert.equal(sideOf(304, 300, span, 8), -1, 'just inside the edge, under its fade: still pointed to');
  assert.equal(sideOf(310, 300, span, 8), 0);
  assert.equal(sideOf(795, 300, span, 8), 1);
});

test('the view follows a dashing animal, moving only when it nears an edge', () => {
  assert.equal(follow(300, 550, span, W), 300, 'in the middle part: the view stays');
  assert.equal(follow(300, 330, span, W), 330 - span * 0.3, 'near the left edge: the view moves left with it');
  assert.equal(follow(300, 760, span, W), 760 - span * 0.7, 'near the right edge: right with it');
  assert.equal(follow(10, 20, span, W), 0, 'never past the panel\'s left end');
  assert.equal(follow(W - span, 950, span, W), W - span, 'nor its right end');
});

test('a glide eases from where the view is to its target in about 300 ms', () => {
  assert.equal(GLIDE_MS, 300);
  assert.equal(glideAt(100, 400, 0), 100);
  assert.equal(glideAt(100, 400, GLIDE_MS / 2), 250, 'half way at half time');
  assert.equal(glideAt(100, 400, GLIDE_MS), 400);
  assert.equal(glideAt(100, 400, GLIDE_MS * 3), 400, 'and stays there');
  assert.ok(glideAt(100, 400, 30) - 100 < 30 * (300 / GLIDE_MS), 'slow to start');
  const steps = [0, 50, 100, 150, 200, 250, 300].map((t) => glideAt(400, 100, t));
  assert.ok(steps.every((v, i) => i === 0 || v <= steps[i - 1]), 'never back the other way');
});
