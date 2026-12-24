// When a new version may restart the page (js/newversion.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { goodMoment, NEVER, WAITS } from '../js/newversion.js';

const HOUR = 60 * 60_000;

test('a page nobody has touched yet takes the new version at once', () => {
  assert.equal(goodMoment({ view: 'home', untouched: true }), true);
  assert.equal(goodMoment({ view: 'kid', untouched: true }), true);
});

test('a kid who is playing is never interrupted', () => {
  assert.equal(goodMoment({ view: 'kid', quiet: 5000 }), false, 'just touched the village');
  // a game, a pop-up or a photo over the screen: however long nobody touches it, or it is away
  assert.equal(goodMoment({ view: 'kid', covered: true, untouched: true, quiet: HOUR, away: HOUR }), false);
  assert.equal(goodMoment({ view: 'parent', typing: true, quiet: HOUR, away: HOUR }), false);
  for (const view of NEVER) assert.equal(goodMoment({ view, untouched: true, quiet: HOUR, away: HOUR }), false, view);
  for (const view of ['timer', 'watch', 'studio', 'lab', 'compose', 'station', 'battle', 'songbook', 'guides']) assert.ok(NEVER.has(view), view);
});

test('left alone, or in the background, it takes the new version after a while', () => {
  assert.equal(goodMoment({ view: 'kid', quiet: WAITS.resting.quiet }), true);
  assert.equal(goodMoment({ view: 'kid', quiet: 90_000, away: WAITS.resting.away }), true);
  assert.equal(goodMoment({ view: 'kid', quiet: 20_000, away: 20_000 }), false, 'only looked at another app');
  // in a building (its record may be playing), the shop and the parents' screens it waits longer
  assert.equal(goodMoment({ view: 'kid', indoors: true, untouched: true, quiet: WAITS.resting.quiet, away: WAITS.resting.away }), false);
  assert.equal(goodMoment({ view: 'kid', indoors: true, quiet: WAITS.elsewhere.quiet }), true);
  assert.equal(goodMoment({ view: 'parent', quiet: WAITS.resting.quiet }), false);
  assert.equal(goodMoment({ view: 'parent', quiet: WAITS.elsewhere.quiet }), true);
});
