// Visits in the nature preserve (js/preservevisit.js): who can be visited (siblings with an Oak
// Hollow page alive, from this device's kids and the cloud's buddies), the chores gate and its
// line, a buddy shown as a kid, and the lines under a visit. Pure, no DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { siblingsOf, gateLine, buddyAsKid, visitLine } from '../js/preservevisit.js';
import { preserveOpen } from '../js/craftrules.js';
import { emptyState, defaultTasks, addDays } from '../js/logic.js';

const DAY = '2026-12-16';
const kid = (id, name, pages = {}) => ({ id, name, color: '#4dabf7', craft: { pages } });

test('siblings with at least one page alive can be visited, never yourself, each once', () => {
  const kids = [kid('kid_ava', 'Ava', { 'oak-fox': { a: 1, d: DAY } }), kid('kid_ben', 'Ben', { 'oak-owl': { a: 2 } }), kid('kid_cal', 'Cal', { 'oak-frog': { f: DAY } }), kid('kid_dee', 'Dee', { 'oak-den': { a: 0, r: 1 } })];
  assert.deepEqual(siblingsOf('kid_ava', kids).map((k) => k.id), ['kid_ben'], 'Cal only found a page, Dee\'s den was removed');
  assert.deepEqual(siblingsOf('kid_ben', kids), [{ id: 'kid_ava', name: 'Ava', color: '#4dabf7' }]);
  assert.deepEqual(siblingsOf('kid_cal', kids, null).map((k) => k.id), ['kid_ava', 'kid_ben']);
  assert.deepEqual(siblingsOf('kid_ava', [kids[0]], []), [], 'nobody else on a single kid\'s device in no family');
  // a kid's own device: the others come as buddies, with their alive pages' revisions
  const buddies = [{ id: 'kid_ava', name: 'Ava', color: '#ff6b6b', craftPages: {} }, { id: 'kid_ben', name: 'Ben', color: '#4dabf7', craftPages: { 'oak-owl': 2 } }, { id: 'kid_eve', name: 'Eve', craftPages: { 'oak-fox': 1 } }];
  assert.deepEqual(siblingsOf('kid_ava', [kids[0]], buddies).map((k) => k.id), ['kid_ben', 'kid_eve']);
  assert.deepEqual(siblingsOf('kid_ava', kids, buddies).map((k) => k.id), ['kid_ben', 'kid_eve'], 'a kid on this device and in the buddies counts once');
  assert.deepEqual(siblingsOf('kid_ben', [], [{ id: 'kid_zed', name: 'Zed', craftPages: { 'not-a-page': 3 } }]), [], 'only Oak Hollow pages count');
});

test('a buddy shows as a kid with only its pages\' revisions', () => {
  assert.deepEqual(buddyAsKid({ id: 'kid_ben', name: 'Ben', color: '#4dabf7', buddy: { species: 'bear' }, craftPages: { 'oak-owl': 2, 'oak-fox': '3' } }),
    { id: 'kid_ben', name: 'Ben', color: '#4dabf7', craft: { pages: { 'oak-owl': { a: 2 }, 'oak-fox': { a: 3 } } } });
  assert.deepEqual(buddyAsKid({ id: 'kid_ben', name: 'Ben' }).craft, { pages: {} }, 'an older buddy copy without pages');
});

test('visits wait for today\'s chores, then open', () => {
  const s = emptyState();
  const me = { id: 'kid_ava', name: 'Ava', tasks: defaultTasks(), startDate: addDays(DAY, -30) };
  s.kids.push(me);
  const shut = preserveOpen(s, me, DAY);
  assert.equal(shut.open, false);
  assert.equal(gateLine(shut), `Finish today's chores to visit: ${shut.left} to go.`);
  const chores = me.tasks.filter((t) => t.period !== 'exercise');
  s.log[DAY] = { kid_ava: { tasks: Object.fromEntries(chores.map((t) => [t.id, { status: 'pending' }])) } };
  const waiting = preserveOpen(s, me, DAY);
  if (!waiting.open && !waiting.left) assert.match(gateLine(waiting), /^Finish today's chores to visit: \d+ waiting for a parent to check\.$/);
  s.log[DAY] = { kid_ava: { tasks: Object.fromEntries(chores.map((t) => [t.id, { status: 'done', by: 'parent' }])) } };
  assert.equal(preserveOpen(s, me, DAY).open, true);
  assert.equal(gateLine(preserveOpen(s, me, DAY)), '');
  assert.equal(gateLine({ open: false, left: 0, waiting: 2 }), 'Finish today\'s chores to visit: 2 waiting for a parent to check.');
});

test('the line under a visit: on the way, could not come, or the tap hint', () => {
  const ben = { id: 'kid_ben', name: 'Ben Example' };
  assert.equal(visitLine(ben, 'loading'), 'Ben\'s animals are on their way…');
  assert.equal(visitLine(ben, 'failed'), 'Ben\'s animals could not come over just now.');
  assert.equal(visitLine(ben, 'here'), 'Tap an animal to see its card.');
});
