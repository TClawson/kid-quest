import test from 'node:test';
import assert from 'node:assert/strict';
import { applyGrants, GRANTS, restoreFromRecord, restoreBackup, RESTORE_ID, restoreTasks, TASKS_RESTORE_ID } from '../js/grants.js';
import { itemById } from '../js/items.js';

const G = [{ id: 'g1', kid: 'kid_a', item: 'home-chair-bean-blue-plain' }];
const fam = (kid) => ({ kids: [{ id: 'kid_a', owned: ['bg-ocean'], ...kid }, { id: 'kid_b', owned: [] }] });

test('a grant gives the item once and puts furniture in its empty spot', () => {
  const s = fam({ home: { art: 'home-art-sunset' } });
  assert.equal(applyGrants(s, G), true);
  const a = s.kids[0];
  assert.deepEqual(a.owned, ['bg-ocean', 'home-chair-bean-blue-plain']);
  assert.deepEqual(a.home, { art: 'home-art-sunset', chair: 'home-chair-bean-blue-plain' });
  assert.deepEqual(a.grants, ['g1']);
  assert.deepEqual(s.kids[1].owned, [], 'other kids untouched');
  assert.equal(applyGrants(s, G), false, 'never twice');
  assert.deepEqual(a.owned, ['bg-ocean', 'home-chair-bean-blue-plain']);
});

test('a grant leaves a filled spot alone and does not double an owned item', () => {
  const s = fam({ owned: ['home-chair-bean-blue-plain'], home: { chair: 'home-chair-cozy' } });
  applyGrants(s, G);
  assert.deepEqual(s.kids[0].owned, ['home-chair-bean-blue-plain']);
  assert.equal(s.kids[0].home.chair, 'home-chair-cozy');
});

test('a grant for a kid not on this device does nothing', () => {
  const s = { kids: [{ id: 'kid_z', owned: [] }] };
  assert.equal(applyGrants(s, G), false);
});

test('every real grant names a shop item', () => {
  for (const g of GRANTS) assert.ok(itemById(g.item), g.item);
});

test('restoreFromRecord gives back bought things the kid still wears, keeps or has placed', () => {
  // like Ayden, Remington and Edison after the wipe of 2026-11-10
  const kid = {
    owned: ['bg-rainforest'],
    buddyOwned: { fox: ['hat-cap'] },
    buddy: { species: 'fox', outfit: { background: 'bg-sunset', sport: 'sport-rod-regular', hat: 'hat-cowboy', face: 'face-round' }, closet: { cat: { hat: 'hat-beanie' } } },
    home: { chair: 'home-chair-bean-blue-plain' },
  };
  assert.equal(restoreFromRecord(kid), true);
  // streak prizes (sunset, cowboy hat) aren't bought, so they stay out of the lists
  assert.deepEqual(kid.owned, ['bg-rainforest', 'sport-rod-regular', 'home-chair-bean-blue-plain']);
  assert.deepEqual(kid.buddyOwned, { fox: ['hat-cap', 'face-round'], cat: ['hat-beanie'] });
  assert.equal(restoreFromRecord(kid), false, 'nothing more the second time');
});

test('restoreBackup puts back the Nov 8 lists once and charges what was spent then plus since', () => {
  const backup = { k: { owned: ['bg-volcano', 'sport-rod-regular'], buddyOwned: { fox: ['hat-cap', 'hat-cap-green'] }, spent: 300 } };
  // after the wipe: lists back to early November, then the rainforest bought again
  const kid = { id: 'k', owned: ['bg-rainforest'], buddyOwned: { fox: ['hat-cap'] }, spent: 300, grants: ['g0'] };
  assert.equal(restoreBackup(kid, backup), true);
  assert.deepEqual(kid.owned, ['bg-rainforest', 'bg-volcano', 'sport-rod-regular']);
  assert.deepEqual(kid.buddyOwned, { fox: ['hat-cap', 'hat-cap-green'] });
  assert.equal(kid.spent, 600, 'Nov 8 spending plus the rainforest');
  assert.deepEqual(kid.grants, ['g0', RESTORE_ID]);
  assert.equal(restoreBackup(kid, backup), false, 'only once');
  assert.equal(restoreBackup({ id: 'other', owned: [] }, backup), false);
});

test('the real Nov 8 restore covers all four kids', () => {
  const ids = ['kid_mvymcmw11jnn8', 'kid_mvymmw0y1kmwx', 'kid_mvyopilp1bgqr', 'kid_mvzflap11wbyq'];
  for (const id of ids) assert.equal(restoreBackup({ id, owned: [] }), true, id);
  const ayden = { id: ids[0], owned: ['bg-rainforest'], spent: 300 };
  restoreBackup(ayden, undefined, 528);
  assert.ok(ayden.owned.includes('bg-volcano'));
  assert.equal(ayden.spent, 528, 'he keeps both maps without owing coins');
});

test('mergeBackup only adds: missing purchases, grants and days come back; nothing is removed or changed', async () => {
  const { mergeBackup } = await import('../js/grants.js');
  const state = {
    kids: [{ id: 'a', owned: ['bg-rainforest'], buddyOwned: { fox: ['hat-cap'] }, spent: 300, grants: ['g1'] }],
    log: { '2026-11-10': { a: { tasks: { t: { status: 'done' } } } } },
  };
  const backup = {
    kids: [
      { id: 'a', owned: ['bg-volcano'], buddyOwned: { fox: ['hat-cap-green'], cat: ['hat-beanie'] }, spent: 0, grants: ['g0'] },
      { id: 'gone', owned: ['bg-ocean'] },
    ],
    log: { '2026-11-08': { a: { tasks: { t: { status: 'done' } } } }, '2026-11-10': { a: { tasks: {} } } },
  };
  assert.deepEqual(mergeBackup(state, backup), { kids: 1, items: 3, days: 1 });
  const a = state.kids[0];
  assert.deepEqual(a.owned, ['bg-rainforest', 'bg-volcano']);
  assert.deepEqual(a.buddyOwned, { fox: ['hat-cap', 'hat-cap-green'], cat: ['hat-beanie'] });
  assert.equal(a.spent, 300, 'coins left alone');
  assert.deepEqual(a.grants, ['g1', 'g0']);
  assert.deepEqual(state.log['2026-11-10'].a.tasks, { t: { status: 'done' } }, 'a day the family has stays as it is');
  assert.ok(state.log['2026-11-08'].a, 'a missing day comes back');
  assert.equal(state.kids.length, 1, 'kids the family does not have are not added');
  assert.deepEqual(mergeBackup(state, backup), { kids: 1, items: 0, days: 0 }, 'nothing more the second time');
});

test('restoreTasks puts back the tasks the Nov 10 wipe took, once, and never doubles one', () => {
  const lost = { k: [{ id: 'a', name: 'Exercise', period: 'exercise', days: [1], verify: 'parent', minutes: 0 }, { id: 'b', name: 'Shower', period: 'morning', days: [1], verify: 'self', minutes: 0 }] };
  const kid = { id: 'k', tasks: [{ id: 'b', name: 'Shower (renamed)' }], grants: ['g0'] };
  assert.equal(restoreTasks(kid, lost), true);
  assert.deepEqual(kid.tasks.map((t) => t.id), ['b', 'a']);
  assert.equal(kid.tasks[0].name, 'Shower (renamed)', 'what is there is left alone');
  assert.deepEqual(kid.grants, ['g0', TASKS_RESTORE_ID]);
  assert.equal(restoreTasks(kid, lost), false, 'only once');
  assert.equal(restoreTasks({ id: 'other', tasks: [] }, lost), false);
});

test('the real task restore brings the Exercise task back for Ayden, Edison and Remington', () => {
  for (const id of ['kid_mvymcmw11jnn8', 'kid_mvymmw0y1kmwx', 'kid_mvyopilp1bgqr']) {
    const kid = { id, tasks: [] };
    assert.equal(restoreTasks(kid), true, id);
    assert.ok(kid.tasks.some((t) => t.period === 'exercise'), id);
  }
  assert.equal(restoreTasks({ id: 'kid_mvzflap11wbyq', tasks: [] }), false, 'Esther lost none');
});

test('a bought buddy the kid has (or dressed before) is put back if an old copy lost it', () => {
  const kid = { owned: [], buddy: { species: 'arcticfox', outfit: {} } };
  assert.equal(restoreFromRecord(kid), true);
  assert.deepEqual(kid.owned, ['buddy:arcticfox']);
  assert.equal(restoreFromRecord(kid), false, 'only once');
  const other = { owned: [], buddy: { species: 'fox', outfit: {}, closet: { arcticfox: {}, cat: {} } } };
  restoreFromRecord(other);
  assert.deepEqual(other.owned, ['buddy:arcticfox'], 'free buddies are not listed');
});

test('the restore counts a bought buddy at its price', () => {
  const kid = { id: 'kid_a', owned: ['buddy:arcticfox'], buddyOwned: {}, spent: 300 };
  restoreBackup(kid, { kid_a: { owned: [], buddyOwned: {}, spent: 0 } });
  assert.equal(kid.spent, 300);
});

test('a guest map a little kid is visiting is not given to them', () => {
  const kid = (over) => ({ id: 'k', owned: [], buddy: { species: 'cat', outfit: { background: 'bg-castle' } }, ...over });
  const visiting = kid({ guestMaps: ['bg-castle'], homeMap: 'bg-meadow' });
  assert.equal(restoreFromRecord(visiting), false);
  assert.deepEqual(visiting.owned, []);
  const stopped = kid({ guestMaps: [], homeMap: 'bg-meadow' }); // the parent just took it off the list
  assert.equal(restoreFromRecord(stopped), false);
  const own = kid({ homeMap: 'bg-castle' }); // their own map, lost from the list: put back
  assert.equal(restoreFromRecord(own), true);
  assert.deepEqual(own.owned, ['bg-castle']);
});
