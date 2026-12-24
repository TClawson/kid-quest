// What a device writes down about restarts (js/diary.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { lastEnd, diaryLines } from '../js/diary.js';

const here = { at: 1000, on: true, view: 'kid', over: 'Fishing' };
const kind = (h, start) => lastEnd(h, start)?.kind ?? null;

test('a page put away or closed as usual is not written down', () => {
  assert.equal(lastEnd(null), null, 'the first start ever');
  assert.equal(kind({ ...here, on: false }), null, 'in the background, then gone');
  assert.equal(kind({ ...here, on: false, over: '', bye: true }), null, 'closed from the village');
  assert.equal(kind({ ...here, over: '', why: 'version' }), null, 'a new version that interrupted nothing');
});

test('a page that went away in the middle of something is', () => {
  assert.equal(kind(here), 'stopped', 'on screen, and no goodbye: a crash');
  assert.equal(kind({ ...here, bye: true }, { nav: 'reload' }), 'reloaded');
  assert.equal(kind({ ...here, on: false, bye: true }), 'closed', 'swiped out of a game');
  assert.equal(kind({ ...here, on: false }, { discarded: true }), 'dropped');
  assert.equal(kind({ ...here, why: 'version' }), 'version', 'should never happen: a new version waits for games');
});

test('the list says what happened and where, newest first', () => {
  const lines = diaryLines([{ at: 1, kind: 'stopped', view: 'kid', over: 'Tag' }, { at: 2, kind: 'error', what: 'x is not a function', from: 'at f (js/dig.js:1:2)', n: 10, view: 'preserve' }]);
  assert.match(lines[0].text, /^Error: x is not a function \(10 times\)$/);
  assert.match(lines[0].small, /on Oak Hollow · at f/);
  assert.match(lines[1].small, /in Tag/);
});
