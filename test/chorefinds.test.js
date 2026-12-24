// Workshop materials and coloring pages from chores (js/chorefinds.js): a set number of finds a day
// hidden among the day's chores, the same however many chores a kid has; finds only from done
// chores, once each, the same on every device; the starter week's bag; the rates; and the pages.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAY_FINDS, STARTER_DAY_FINDS, MAP_SHARE, EVERYDAY, PAGE_SHARE, LOOK_BACK, CHORE_FINDS_FROM, ALBUM_PAGES, REEF_START, REEF_PAGES, REEF_WAIT,
  choreKey, dayPlan, rollMaterial, pickPage, claimChoreFinds, choreFindWords,
} from '../js/chorefinds.js';
import { jar, jars, jarTotal, startStarter, bagTotal, STARTER_BAGS, STARTER_FIRST, PRISM_SHARE } from '../js/craftmats.js';
import { addDays, ALL_DAYS } from '../js/logic.js';
import { PAGES } from '../js/craftpages.js';
import { rackPages } from '../js/craftrack.js';

const DAY = '2026-12-22';
const ids = (n) => Array.from({ length: n }, (_, i) => `t${i + 1}`);
/** A kid with n chores every day (all ticked by the kid themself). */
const kidWith = (n, extra = {}) => ({ id: 'kid_ava', name: 'Ava', tasks: ids(n).map((id) => ({ id, name: id, icon: '⭐', period: 'morning', days: ALL_DAYS, verify: 'self', minutes: 0 })), ...extra });
const stateOf = (kid) => ({ kids: [kid], log: {}, settings: {} });
/** Marks chores on a day: status 'done' or 'pending'. */
function mark(state, kid, day, list, status = 'done') {
  state.log[day] ||= {};
  state.log[day][kid.id] ||= { tasks: {} };
  for (const id of list) state.log[day][kid.id].tasks[id] = { status };
}

test('the numbers: two finds a day, four in the starter week, a page about one day in two or three', () => {
  assert.equal(DAY_FINDS, 2);
  assert.equal(STARTER_DAY_FINDS, 4);
  assert.ok(STARTER_DAY_FINDS * 7 >= 25, 'a starter bag (25) in about a week');
  assert.ok(PAGE_SHARE >= 1 / 3 && PAGE_SHARE <= 1 / 2);
  assert.equal(LOOK_BACK, 14);
  assert.equal(CHORE_FINDS_FROM, '2026-12-20');
  assert.ok(EVERYDAY.clay > EVERYDAY.stone && EVERYDAY.clay > EVERYDAY.wood, 'Clay the most');
});

test('the animal pages that hide in chores are the page set\'s pages a photo unlocks', () => {
  const album = PAGES.filter((p) => typeof p.find === 'object' && p.find.album).map((p) => [p.id, p.find.album]);
  assert.deepEqual([...ALBUM_PAGES].sort(), album.sort());
  assert.equal(ALBUM_PAGES.length, 9);
});

test('a day\'s finds are hidden among its chores: exactly so many, the same on every device', () => {
  for (const k of [1, 2, 3, 4, 7, 12]) {
    for (const total of [DAY_FINDS, STARTER_DAY_FINDS]) {
      const plan = dayPlan('kid_ava', DAY, ids(k), total);
      const n = Object.values(plan.finds).reduce((a, b) => a + b, 0);
      assert.equal(n, total, `${k} chores, ${total} finds`);
      assert.ok(Object.values(plan.finds).every((x) => x === Math.floor(total / k) || x === Math.ceil(total / k)), 'spread as evenly as it goes');
      assert.deepEqual(dayPlan('kid_ava', DAY, [...ids(k)].reverse(), total), plan, 'the order the chores are listed in changes nothing');
    }
  }
  assert.deepEqual(dayPlan('kid_ava', DAY, [], 2), { finds: {}, page: null }, 'no chores, nothing hidden');
  // different days and different kids hide them in different chores
  const where = new Set();
  for (let d = 0; d < 20; d += 1) where.add(Object.keys(dayPlan('kid_ava', addDays(DAY, d), ids(8), 2).finds).sort().join());
  assert.ok(where.size > 10, `${where.size} different hiding places in 20 days`);
  assert.notDeepEqual(dayPlan('kid_ava', DAY, ids(8), 2).finds, dayPlan('kid_ben', DAY, ids(8), 2).finds);
});

test('finds come out the same per day whether a kid has 4 chores or 12: all of them for every chore, about half for half', () => {
  for (const k of [4, 12]) {
    let all = 0;
    let half = 0;
    let pages = 0;
    const days = 2000;
    for (let d = 0; d < days; d += 1) {
      const day = addDays('2027-01-01', d);
      const plan = dayPlan('kid_ava', day, ids(k), DAY_FINDS);
      all += Object.values(plan.finds).reduce((a, b) => a + b, 0);
      half += ids(k).slice(0, k / 2).reduce((n, id) => n + (plan.finds[id] || 0), 0);
      if (plan.page) pages += 1;
    }
    assert.equal(all / days, DAY_FINDS, `${k} chores, all done`);
    assert.ok(Math.abs(half / days - DAY_FINDS / 2) < 0.08, `${k} chores, half done: ${(half / days).toFixed(2)} a day`);
    assert.ok(Math.abs(pages / days - PAGE_SHARE) < 0.04, `${k} chores: a page on ${(pages / days).toFixed(2)} of days`);
  }
});

test('a find not from the bag: a Prism one in twenty, the map\'s material a third of the rest, Clay most of the others', () => {
  const tally = (map) => {
    const n = {};
    let s = 20261221;
    const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < 60000; i += 1) { const m = rollMaterial(map, rnd); n[m] = (n[m] || 0) + 1; }
    return Object.fromEntries(Object.entries(n).map(([k, v]) => [k, v / 60000]));
  };
  const space = tally('bg-space');
  assert.ok(Math.abs(space.prism - PRISM_SHARE) < 0.006, `prism ${space.prism}`);
  assert.ok(Math.abs(space.starmetal - (1 - PRISM_SHARE) * MAP_SHARE) < 0.01, `starmetal ${space.starmetal}`);
  assert.ok(Math.abs(space.clay - (1 - PRISM_SHARE) * (2 / 3) * 0.6) < 0.01, `clay ${space.clay}`);
  assert.ok(Math.abs(space.stone - space.wood) < 0.01);
  assert.equal(space.ember, undefined, 'not another map\'s');
  const rainbow = tally('bg-rainbow');
  assert.ok(Math.abs(rainbow.clay - (1 - 2 * PRISM_SHARE) * 0.6) < 0.01, 'a map with no material of its own: everyday ones');
  assert.ok(Math.abs(rainbow.prism - 2 * PRISM_SHARE) < 0.008, 'twice the Prisms on the Rainbow map');
});

test('done chores give their finds once; a chore waiting for a parent finds nothing until it is approved', () => {
  const kid = kidWith(6);
  const state = stateOf(kid);
  const plan = dayPlan(kid.id, DAY, ids(6), DAY_FINDS);
  const holders = Object.keys(plan.finds);
  const empty = ids(6).filter((id) => !plan.finds[id] && id !== plan.page);
  // a chore with nothing in it: nothing, and no entry
  mark(state, kid, DAY, [empty[0]]);
  assert.deepEqual(claimChoreFinds(state, kid, DAY, { map: 'bg-space' }).mats, []);
  assert.equal(kid.craft?.chore?.[choreKey(DAY, empty[0])], undefined);
  // one waiting for a parent: nothing yet
  mark(state, kid, DAY, [holders[0]], 'pending');
  assert.deepEqual(claimChoreFinds(state, kid, DAY, { map: 'bg-space' }).mats, []);
  // approved: its find
  mark(state, kid, DAY, [holders[0]], 'done');
  const got = claimChoreFinds(state, kid, DAY, { map: 'bg-space' });
  assert.equal(got.mats.length, 1);
  assert.equal(jarTotal(kid), 1);
  assert.deepEqual(claimChoreFinds(state, kid, DAY, { map: 'bg-space' }), { mats: [], pages: [] }, 'only once');
  // unticked and ticked again: still once
  delete state.log[DAY][kid.id].tasks[holders[0]];
  assert.deepEqual(claimChoreFinds(state, kid, DAY, { map: 'bg-space' }).mats, []);
  mark(state, kid, DAY, [holders[0]]);
  assert.deepEqual(claimChoreFinds(state, kid, DAY, { map: 'bg-space' }).mats, []);
  assert.equal(jarTotal(kid), 1, 'a chore sent back keeps its find, and finds nothing more');
  // every chore done: the day's two, however they come
  mark(state, kid, DAY, ids(6));
  claimChoreFinds(state, kid, DAY, { map: 'bg-space' });
  assert.equal(jarTotal(kid), DAY_FINDS);
});

test('every device works out the same finds', () => {
  const run = () => {
    const kid = kidWith(5);
    const state = stateOf(kid);
    for (let d = 0; d < 6; d += 1) mark(state, kid, addDays(DAY, d), ids(5));
    claimChoreFinds(state, kid, addDays(DAY, 5), { map: 'bg-volcano' });
    return kid.craft.chore;
  };
  const a = run();
  assert.deepEqual(run(), a);
  assert.equal(Object.values(a).reduce((n, e) => n + (e.m?.length || 0) + (e.s?.length || 0), 0), 6 * DAY_FINDS);
});

test('the same finds however and wherever a chore is checked off (Taylor, 2026-12-21)', () => {
  // Taylor: "equal chances at materials regardless of how it gets checked off or which device".
  // A kid's tablet claims as each chore is ticked; a station tap or a parent's phone only marks the
  // chore, and the kid's map claims it later (the next day, or once approved); two devices that
  // never saw each other's claims both claim, and the cloud keeps one entry per chore.
  const n = 7;
  const days = Array.from({ length: 10 }, (_, d) => addDays(DAY, d));
  const fresh = () => { const kid = kidWith(n); return { kid, state: stateOf(kid) }; };
  const finds = (kid) => JSON.stringify(Object.fromEntries(Object.entries(kid.craft?.chore || {}).map(([k, e]) => [k, [...(e.m || []), ...(e.s || [])]]).sort()));
  const done = (list) => list.filter((_, i) => i % 3 !== 1); // two thirds of the chores
  const ways = {
    tablet() {
      const { kid, state } = fresh();
      for (const day of days) for (const id of done(ids(n))) { mark(state, kid, day, [id]); claimChoreFinds(state, kid, day, { map: 'bg-meadow' }); }
      return kid;
    },
    stationThenMapNextDay() {
      const { kid, state } = fresh();
      for (const day of days) { mark(state, kid, day, done(ids(n))); claimChoreFinds(state, kid, addDays(day, 1), { map: 'bg-meadow' }); }
      return kid;
    },
    waitedForParentThenApproved() {
      const { kid, state } = fresh();
      for (const day of days) { mark(state, kid, day, done(ids(n)), 'pending'); claimChoreFinds(state, kid, day, { map: 'bg-meadow' }); }
      for (const day of days) mark(state, kid, day, done(ids(n)));
      claimChoreFinds(state, kid, addDays(DAY, 12), { map: 'bg-meadow' });
      return kid;
    },
    twoDevicesUnaware() {
      const { kid, state } = fresh();
      const a = structuredClone(kid);
      const b = structuredClone(kid);
      for (const day of days) {
        const list = done(ids(n));
        mark(state, kid, day, list.slice(0, 2));
        claimChoreFinds(state, a, day, { map: 'bg-meadow' });
        mark(state, kid, day, list);
        claimChoreFinds(state, b, day, { map: 'bg-meadow' });
      }
      kid.craft = { chore: { ...a.craft.chore, ...b.craft.chore } };
      return kid;
    },
  };
  const want = finds(ways.tablet());
  assert.ok(Object.keys(JSON.parse(want)).length >= days.length, 'chores found things');
  for (const [name, way] of Object.entries(ways)) assert.equal(finds(way()), want, name);
});

test('late approvals find up to two weeks back; days before chores found things give nothing', () => {
  const kid = kidWith(2);
  const state = stateOf(kid);
  const today = '2027-01-20';
  mark(state, kid, addDays(today, -LOOK_BACK), ids(2));
  mark(state, kid, addDays(today, -LOOK_BACK - 1), ids(2));
  assert.equal(claimChoreFinds(state, kid, today).mats.length, DAY_FINDS, 'only the day still in reach');
  const early = kidWith(2);
  const s2 = stateOf(early);
  mark(s2, early, '2026-12-19', ids(2));
  mark(s2, early, '2026-12-20', ids(2));
  assert.equal(claimChoreFinds(s2, early, '2026-12-22').mats.length, DAY_FINDS, 'from the first day on only');
});

test('the starter week: four a day, all from the bag, the first trooper first; then two a day from the bag, a Prism staying a Prism', () => {
  const kid = kidWith(4);
  const state = stateOf(kid);
  startStarter(kid, 'rangers', DAY);
  mark(state, kid, DAY, ids(4));
  const first = claimChoreFinds(state, kid, DAY, { map: 'bg-volcano' });
  assert.equal(first.mats.length, STARTER_DAY_FINDS);
  assert.deepEqual(first.mats.slice().sort(), STARTER_FIRST.rangers.slice(0, 4).sort(), 'the rifleman\'s first');
  assert.equal(bagTotal(kid), 25 - STARTER_DAY_FINDS);
  assert.ok(Object.values(kid.craft.chore).every((e) => !e.m), 'all from the bag');
  // the rest of the week, every chore done: the bag runs out on day seven
  let d = DAY;
  for (let i = 1; i < 7; i += 1) { d = addDays(DAY, i); mark(state, kid, d, ids(4)); claimChoreFinds(state, kid, d, { map: 'bg-volcano' }); }
  assert.equal(bagTotal(kid), 0);
  const drawn = {};
  for (const e of Object.values(kid.craft.chore)) for (const m of e.s || []) drawn[m] = (drawn[m] || 0) + 1;
  assert.deepEqual(drawn, STARTER_BAGS.rangers, 'the whole bag, nothing more from it');
  const j = jars(kid);
  for (const [id, n] of Object.entries(STARTER_BAGS.rangers)) assert.ok(j[id] >= n, `${id}: all in the jar`);
  assert.equal(jarTotal(kid), 6 * STARTER_DAY_FINDS + STARTER_DAY_FINDS, 'the last day\'s finds past the bag are ordinary ones');
  // half the chores in the week: the bag lasts past it, two a day, still from the bag
  const slow = kidWith(4, { id: 'kid_ben' });
  const s2 = stateOf(slow);
  startStarter(slow, 'ember', DAY);
  for (let i = 0; i < 7; i += 1) { mark(s2, slow, addDays(DAY, i), ids(2)); claimChoreFinds(s2, slow, addDays(DAY, i), { map: 'bg-meadow' }); }
  const left = bagTotal(slow);
  assert.ok(left > 0 && left < 25, `${left} left after a half week`);
  const after = addDays(DAY, 7);
  mark(s2, slow, after, ids(4));
  const got = claimChoreFinds(s2, slow, after, { map: 'bg-meadow' });
  assert.equal(got.mats.length, DAY_FINDS, 'two a day after the week');
  const e = Object.entries(slow.craft.chore).filter(([k]) => k.startsWith(after)).map(([, v]) => v);
  for (const x of e) for (const m of x.m || []) assert.equal(m, 'prism', 'outside the bag only a Prism');
  assert.equal(bagTotal(slow), left - e.reduce((n, x) => n + (x.s?.length || 0), 0));
});

test('a page day hides an animal page the kid doesn\'t have; it goes on the rack', () => {
  // find a day whose page sits in a chore
  let day = DAY;
  while (!dayPlan('kid_ava', day, ids(3), DAY_FINDS).page) day = addDays(day, 1);
  const plan = dayPlan('kid_ava', day, ids(3), DAY_FINDS);
  const kid = kidWith(3, { critterAlbum: { 'meadow-cottontail': { n: 1 } }, craft: { pages: { 'oak-robin': { f: '2026-12-01', p: 2 } }, shared: { 'oak-deer': { from: 'kid_ben', d: '2026-12-02' } } } });
  const state = stateOf(kid);
  mark(state, kid, day, [plan.page]);
  const got = claimChoreFinds(state, kid, day, { map: 'bg-space' });
  assert.equal(got.pages.length, 1);
  const pg = got.pages[0];
  assert.ok(ALBUM_PAGES.some(([id]) => id === pg));
  assert.ok(!['oak-cottontail', 'oak-robin', 'oak-deer'].includes(pg), 'not one on the rack already');
  assert.deepEqual(kid.craft.pages[pg], { p: 0, f: day });
  assert.equal(kid.craft.chore[choreKey(day, plan.page)].pg, pg);
  assert.ok(rackPages(kid).some((p) => p.id === pg), 'on the rack');
  // its home comes with it
  const home = PAGES.find((p) => p.id === pg).home;
  assert.ok(rackPages(kid).some((p) => p.id === home), `${home} too`);
  // a kid with every animal page gets none
  const all = kidWith(3, { craft: { pages: Object.fromEntries(ALBUM_PAGES.map(([id]) => [id, { f: '2026-12-01', p: 0 }])) } });
  const s2 = stateOf(all);
  mark(s2, all, day, [plan.page]);
  assert.deepEqual(claimChoreFinds(s2, all, day).pages, []);
  assert.equal(pickPage(all, day), null);
});

test('ocean pages: hidden in chores every second time once an older kid has one alive, none while two wait', () => {
  const reef = PAGES.filter((p) => p.zone === 'reef'); const by = (find) => reef.filter((p) => p.find === find).map((p) => p.id).sort();
  assert.deepEqual([...REEF_START].sort(), by('older'));
  assert.deepEqual([...REEF_PAGES].sort(), by('chores'));
  assert.equal(REEF_WAIT, 2);
  const days = Array.from({ length: 300 }, (_, i) => addDays(DAY, i)); const picks = (kid) => days.map((d) => pickPage(kid, d));
  const share = (kid) => picks(kid).filter((id) => id.startsWith('reef-')).length / days.length;
  assert.equal(share(kidWith(3)), 0, 'the turtle and the octopus still wait for colors: no more ocean pages');
  const one = (more) => kidWith(3, { craft: { pages: { 'reef-turtle': { f: DAY, p: 1, a: 1 }, ...more } } });
  assert.ok(Math.abs(share(one()) - 0.5) < 0.1, `the turtle alive: every second page (${share(one())})`);
  assert.deepEqual([...new Set(picks(one()).filter((id) => id.startsWith('reef-')))].sort(), [...REEF_PAGES].sort(), 'any of the seven');
  assert.equal(share(one({ 'reef-jelly': { f: DAY, p: 0 } })), 0, 'the octopus and the jellyfish wait: none');
  assert.ok(share(one({ 'reef-jelly': { f: DAY, p: 1, a: 2 } })) > 0.4);
  assert.ok(!picks(one({ 'reef-jelly': { f: DAY, p: 1, a: 2 } })).includes('reef-jelly'), 'never one they have');
  assert.equal(share({ ...one(), littleGames: true, little: { since: DAY } }), 0, 'none for a little-games kid');
  // with every Oak Hollow animal found, only the ocean's are left
  const oak = Object.fromEntries(ALBUM_PAGES.map(([id]) => [id, { f: DAY, p: 0 }]));
  assert.equal(share(one(oak)), 1);
  assert.equal(pickPage(kidWith(3, { craft: { pages: oak } }), DAY), null, 'and none while two wait');
});

test('a little-games kid gets the pages only', () => {
  let day = DAY;
  while (!dayPlan('kid_lu', day, ids(2), DAY_FINDS).page) day = addDays(day, 1);
  const kid = kidWith(2, { id: 'kid_lu' });
  const state = stateOf(kid);
  mark(state, kid, day, ids(2));
  const got = claimChoreFinds(state, kid, day, { mats: false });
  assert.deepEqual(got.mats, []);
  assert.equal(got.pages.length, 1);
  assert.equal(jarTotal(kid), 0);
  assert.ok(Object.values(kid.craft.chore).every((e) => !e.m && !e.s));
});

test('the find card names what the chores found and where it goes', () => {
  assert.deepEqual(choreFindWords(['clay']), { title: 'Your chores found Clay!', line: 'It goes in your Clay jar at the Craft House workbench.' });
  assert.deepEqual(choreFindWords(['clay', 'starmetal']), { title: 'Your chores found Clay and Star Metal!', line: 'They go in your jars at the Craft House workbench.' });
  assert.equal(choreFindWords(['wood', 'prism', 'clay']).title, 'A rare find! Your chores found Wood, Prism and Clay!');
  assert.deepEqual(choreFindWords(['clay', 'clay']), { title: 'Your chores found 2 Clay!', line: 'It goes in your Clay jar at the Craft House workbench.' });
  assert.equal(choreFindWords(['clay', 'starmetal', 'clay', 'clay']).title, 'Your chores found 3 Clay and Star Metal!');
  assert.equal(jar({}, 'clay'), 0);
});
