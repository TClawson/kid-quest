// The shipwreck in the Florida Keys (js/wreck.js): one find a day, never one twice, the crown last.
import test from 'node:test';
import assert from 'node:assert/strict';
import { WRECK_FINDS, wreckFound, nextWreckFind, porchPages } from '../js/wreck.js';
import { addDays } from '../js/logic.js';

test('ten dive days bring up all ten finds, one a day, the crown last', () => {
  for (const kid of ['kid_a', 'kid_b', 'kid_c']) {
    const log = {}; let day = '2026-12-25'; const got = [];
    for (let i = 0; i < WRECK_FINDS.length; i += 1) {
      const id = nextWreckFind(log, kid, day);
      assert.ok(id && !got.includes(id), `day ${i + 1}: something new`);
      assert.equal(nextWreckFind(log, kid, day), id, 'the same on every device');
      log[day] = { [kid]: { tasks: {}, wreck: { id, at: 1 } } }; got.push(id);
      assert.equal(nextWreckFind(log, kid, day), null, 'only one a day');
      day = addDays(day, i % 3 ? 1 : 4); // (days without a dive cost nothing)
    }
    assert.deepEqual(wreckFound(log, kid), got);
    assert.equal(got.at(-1), 'crown');
    assert.equal(nextWreckFind(log, kid, day), null, 'and then the wreck is empty');
    assert.equal(porchPages(got).length, WRECK_FINDS.length + 1);
  }
});

test('one kid\'s finds are not another\'s, and an unknown find is left out', () => {
  const log = { '2026-12-25': { a: { tasks: {}, wreck: { id: 'bell' } }, b: { tasks: {}, wreck: { id: 'nonsense' } } } };
  assert.deepEqual(wreckFound(log, 'a'), ['bell']);
  assert.deepEqual(wreckFound(log, 'b'), []);
  assert.equal(porchPages([]).length, 1);
});
