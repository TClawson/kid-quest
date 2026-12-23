// The Craft House's page rack (js/craftrack.js): which pages are on a kid's rack, the daily paper,
// printing, asking a grown-up and the parent's answer, the family's paper setting
// (js/craftrules.js pagesPerDay), and how an answered ask syncs (js/store.js).
// The finding rules use made-up pages; one test walks the real ones.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rackPages, findPages, shareTargets, shareEntry, receivePage, timesPrinted, paperUsed, paperLeft, kidPrint, countSheet, askKey, askPage, openAsks, pageAsk, settleAsk, dropAsk, asksToPrint, asksCardHtml, paperLine, askedLine, sheetFor, styleOf, inStyle, pickStyle, setName, MAX_ASKS, SET_NAMES } from '../js/craftrack.js';
import { pagesPerDay, PAGES_PER_DAY, PAGES_PER_DAY_MIN, PAGES_PER_DAY_MAX } from '../js/craftrules.js';
import { PAGES, PATTERNED } from '../js/craftpages.js';
import { splitState, migrate, planWrites, diffDocs, DELETE, AddTo, Increase } from '../js/store.js';

// a Wednesday, the next day, its Monday, and the next Monday
const WED = '2026-12-16';
const THU = '2026-12-17';
const MON = '2026-12-14';
const NEXT = '2026-12-21';

// made-up pages: two starters, an animal found through the album, and a home found through its animals
const mk = (id, n, more = {}) => ({ id, n, name: id, kind: 'animal', fact: '', parts: [], ...more });
const STARTER = mk('made-up-starter', 7);
const STARTER2 = mk('made-up-early', 2);
const ALBUM = mk('made-up-mole', 5, { find: { album: 'made-up-critter' }, home: 'made-up-burrow' });
const HOME = mk('made-up-burrow', 9, { kind: 'home', find: 'animals' });
const LONELY = mk('made-up-nest', 4, { kind: 'home', find: 'animals' });
const SET = [STARTER, ALBUM, HOME, STARTER2, LONELY];
const ids = (list) => list.map((p) => p.id);
const rackOf = rackPages;
const kidWith = (more = {}) => ({ id: 'k1', name: 'Ava', color: '#ff6b6b', ...more });

// ---------- which pages are on the rack ----------

test('starters are always on the rack, in page-number order', () => {
  assert.deepEqual(ids(rackPages(kidWith(), SET)), ['made-up-early', 'made-up-starter']);
  assert.deepEqual(ids(rackPages(null, SET)), ['made-up-early', 'made-up-starter'], 'even with no kid at all');
});

test('the ocean\'s pages: the turtle and the octopus are on every rack but a little-games kid\'s; the others come by a chore or a brother or sister, and a home with the first animal that lives in it', () => {
  const reef = PAGES.filter((p) => p.zone === 'reef' && p.kind === 'animal'); const homes = PAGES.filter((p) => p.zone === 'reef' && p.kind === 'home'); const on = (kid) => ids(rackPages(kid)).filter((id) => id.startsWith('reef-'));
  assert.deepEqual(on(kidWith()), ['reef-turtle', 'reef-octopus', 'reef-kelp', 'reef-arch']);
  const little = { littleGames: true, little: { since: MON } };
  assert.deepEqual(on(kidWith(little)), [], 'a little-games kid starts with none');
  assert.deepEqual(on(kidWith({ ...little, craft: { shared: { 'reef-manta': { from: 'k2', d: MON } } } })), ['reef-manta', 'reef-arch'], 'but keeps the ones shared with them');
  assert.deepEqual(on(kidWith({ ...little, craft: { pages: { 'reef-turtle': { f: MON, p: 1 } } } })), ['reef-turtle', 'reef-kelp'], 'and the ones found before the little games were turned on');
  assert.deepEqual(on(kidWith({ craft: { pages: { 'reef-jelly': { f: MON, p: 0 } } } })), ['reef-turtle', 'reef-jelly', 'reef-octopus', 'reef-kelp', 'reef-arch'], 'a chore\'s');
  assert.ok(on(kidWith({ craft: { pages: { 'reef-lionfish': { f: MON, p: 0 } } } })).includes('reef-coral')); for (const h of homes) { assert.equal(h.find, 'animals'); assert.ok(reef.some((p) => p.home === h.id), h.id); }
  for (const p of reef) assert.equal(p.find, ['reef-turtle', 'reef-octopus'].includes(p.id) ? 'older' : 'chores', p.id);
});

test('the real pages: the den, fox, owl and frog are starters; each other animal comes with its critter in the album, its home with its animals', () => {
  const OAK = PAGES.filter((p) => p.zone === 'oak'); const real = [...OAK].sort((a, b) => a.n - b.n); const rackPages = (kid) => rackOf(kid, OAK);
  assert.deepEqual(ids(rackPages(kidWith())), ['oak-den', 'oak-fox', 'oak-tree', 'oak-owl', 'oak-pond', 'oak-frog'], 'a new kid: the starters and the homes of their animals');
  for (const p of OAK) {
    const f = p.find;
    assert.ok(f === undefined || (f === 'animals' && p.kind === 'home') || (typeof f === 'object' && typeof f.album === 'string' && f.album), `${p.id}: find is none, { album } or 'animals' on a home`);
  }
  for (const p of real.filter((q) => q.kind === 'animal' && q.find)) {
    const kid = kidWith({ critterAlbum: { [p.find.album]: { q: 'ok', slots: [] } } });
    const on = ids(rackPages(kid));
    assert.ok(on.includes(p.id) && on.includes(p.home), `${p.id}: on the rack with its home once ${p.find.album} is in the album`);
    assert.equal(on.length, new Set(['oak-den', 'oak-fox', 'oak-tree', 'oak-owl', 'oak-pond', 'oak-frog', p.id, p.home]).size, `${p.id}: nothing else comes with it`);
  }
  const all = kidWith({ critterAlbum: Object.fromEntries(real.filter((q) => q.find?.album).map((q) => [q.find.album, { q: 'good' }])) });
  assert.deepEqual(ids(rackPages(all)), ids(real), 'every critter in the album: all sixteen');
});

test('an animal joins the rack once its critter is in the album, any photo quality; then its home does', () => {
  for (const q of ['ok', 'good', 'perfect']) {
    const kid = kidWith({ critterAlbum: { 'made-up-critter': { q, slots: [] } } });
    assert.deepEqual(ids(rackPages(kid, SET)), ['made-up-early', 'made-up-mole', 'made-up-starter', 'made-up-burrow'], q);
  }
  // another critter in the album brings nothing; a home with no animal on the rack stays off
  const other = kidWith({ critterAlbum: { 'someone-else': { q: 'perfect' } } });
  assert.deepEqual(ids(rackPages(other, SET)), ['made-up-early', 'made-up-starter']);
  assert.ok(!ids(rackPages(kidWith({ critterAlbum: { 'made-up-critter': { q: 'ok' } } }), SET)).includes('made-up-nest'));
});

test('a page once found stays on the rack, whatever else changes', () => {
  const kid = kidWith({ critterAlbum: { 'made-up-critter': { q: 'ok' } } });
  assert.deepEqual(findPages(kid, WED, SET), ['made-up-early', 'made-up-mole', 'made-up-starter', 'made-up-burrow']);
  assert.deepEqual(kid.craft.pages['made-up-mole'], { f: WED, p: 0 });
  // the album loses the critter (a restored backup, say): the animal and its home stay
  kid.critterAlbum = {};
  assert.deepEqual(ids(rackPages(kid, SET)), ['made-up-early', 'made-up-mole', 'made-up-starter', 'made-up-burrow']);
  // a home found by hand stays even with no animal at all
  const solo = kidWith({ craft: { pages: { 'made-up-nest': { f: MON, p: 0 } } } });
  assert.ok(ids(rackPages(solo, SET)).includes('made-up-nest'));
});

test('opening the rack finds each new page once, and keeps what was there', () => {
  const kid = kidWith({ craft: { pages: { 'made-up-early': { f: MON, p: 2 } } } });
  assert.deepEqual(findPages(kid, WED, SET), ['made-up-starter']);
  assert.deepEqual(kid.craft.pages, { 'made-up-early': { f: MON, p: 2 }, 'made-up-starter': { f: WED, p: 0 } });
  assert.deepEqual(findPages(kid, NEXT, SET), [], 'nothing new the second time');
  assert.deepEqual(findPages(kidWith(), WED).length, rackPages(kidWith()).length, 'the real rack: every page found on the first visit');
});

// ---------- paper ----------

test('the paper: counted per day, a new day starts at 0', () => {
  const settings = {};
  const kid = kidWith();
  assert.equal(paperLeft(kid, settings, WED), PAGES_PER_DAY);
  for (let i = 0; i < PAGES_PER_DAY; i += 1) assert.equal(kidPrint(kid, STARTER.id, settings, WED), true);
  assert.deepEqual(kid.craft.paper, { d: WED, n: PAGES_PER_DAY });
  assert.equal(paperLeft(kid, settings, WED), 0, 'used up for the day');
  assert.equal(kidPrint(kid, STARTER.id, settings, WED), false, 'no more on their own');
  assert.equal(timesPrinted(kid, STARTER.id), PAGES_PER_DAY, 'the refused print counted nothing');
  // the next day: fresh paper
  assert.equal(paperUsed(kid, THU), 0);
  assert.equal(paperLeft(kid, settings, THU), PAGES_PER_DAY);
  assert.equal(kidPrint(kid, STARTER.id, settings, THU), true);
  assert.deepEqual(kid.craft.paper, { d: THU, n: 1 });
  // the family's own number
  assert.equal(paperLeft(kid, { craftPagesPerDay: 5 }, THU), 4);
  // a record kept by week ({ w, n }) counts nothing, so that day's paper is whole
  assert.equal(paperUsed(kidWith({ craft: { paper: { w: MON, n: 3 } } }), WED), 0);
  assert.equal(paperLine(2), 'You can print 2 more pages today.');
  assert.equal(paperLine(1), 'You can print 1 more page today.');
  assert.equal(paperLine(0), 'Your paper for today is used up. More tomorrow.');
});

test('printing counts the sheet on the page and in the day; a printed page loses its "New"', () => {
  const kid = kidWith();
  findPages(kid, MON, SET);
  assert.equal(timesPrinted(kid, STARTER.id), 0);
  kidPrint(kid, STARTER.id, { craftPagesPerDay: 2 }, WED);
  kidPrint(kid, STARTER.id, { craftPagesPerDay: 2 }, WED);
  assert.deepEqual(kid.craft.pages[STARTER.id], { f: MON, p: 2 });
  assert.deepEqual(kid.craft.paper, { d: WED, n: 2 });
  assert.equal(kidPrint(kid, STARTER2.id, { craftPagesPerDay: 2 }, WED), false);
  assert.equal(timesPrinted(kid, STARTER2.id), 0);
});

test('the printed sheet carries the kid\'s first name and the set\'s name', () => {
  const svg = sheetFor(PAGES[0], kidWith({ name: 'Ava Example' }));
  assert.match(svg, />Ava's /);
  assert.ok(!svg.includes('Example'));
  assert.ok(svg.includes(`>${SET_NAMES.oak}<`));
  const sea = PAGES.find((p) => p.zone === 'reef');
  assert.ok(sheetFor(sea, kidWith()).includes('>Coral Cove<'), 'an ocean page has its own set\'s name');
  assert.deepEqual([setName(PAGES[0]), setName(sea), setName(STARTER)], ['Oak Hollow', 'Coral Cove', 'Oak Hollow']);
});

test('an ocean page is true to nature until the kid picks patterned; the sheet and an ask follow the pick, and the kid\'s own print', () => {
  const page = PAGES.find((p) => p.id === 'reef-turtle'); const other = PATTERNED.find((p) => p.id === 'reef-turtle'); const kid = kidWith();
  assert.equal(pickStyle(kid, page, 'patterned'), false, 'not on their rack yet');
  findPages(kid, MON);
  assert.equal(styleOf(kid, page), 'nature');
  assert.equal(inStyle(page, styleOf(kid, page)), page);
  assert.equal(pickStyle(kid, page, 'nature'), false, 'it is that already');
  assert.equal(pickStyle(kid, page, 'stripes'), false, 'no such style');
  assert.equal(pickStyle(kid, page, 'patterned'), true);
  assert.deepEqual(kid.craft.pages[page.id], { f: MON, p: 0, s: 'patterned' });
  assert.equal(inStyle(page, styleOf(kid, page)), other);
  kidPrint(kid, page.id, {}, WED);
  assert.deepEqual(kid.craft.pages[page.id], { f: MON, p: 1, s: 'patterned' }, 'printing keeps the pick');
  // the ask carries it, and changing it afterwards leaves the ask as it was asked
  askPage(kid, page.id, WED);
  assert.deepEqual(kid.craft.asks[askKey(page.id)], { t: 'page', page: page.id, d: WED, s: 'patterned' });
  assert.equal(pickStyle(kid, page, 'nature'), true);
  assert.deepEqual(kid.craft.pages[page.id], { f: MON, p: 1 });
  assert.equal(asksToPrint([kid])[0].page, other, 'the parent prints what was asked for');
  assert.match(asksCardHtml([kid], {}, WED), /Green sea turtle, patterned/);
  dropAsk(kid, askKey(page.id)); askPage(kid, page.id, WED);
  assert.deepEqual(kid.craft.asks[askKey(page.id)], { t: 'page', page: page.id, d: WED });
  assert.equal(asksToPrint([kid])[0].page, page);
  // a page with one drawing has no styles
  const fox = PAGES.find((p) => p.id === 'oak-fox');
  assert.equal(pickStyle(kid, fox, 'patterned'), false);
  assert.equal(inStyle(fox, 'patterned'), fox);
});

// ---------- asking a grown-up ----------

test('asking: one ask per page, the same key on every device, three open at most, allowed with no paper', () => {
  const kid = kidWith();
  assert.equal(askKey('oak-fox'), 'page-oak-fox');
  assert.equal(askPage(kid, STARTER.id, WED, SET), 'asked');
  assert.deepEqual(kid.craft.asks, { [askKey(STARTER.id)]: { t: 'page', page: STARTER.id, d: WED } });
  assert.equal(askPage(kid, STARTER.id, '2026-12-17', SET), 'open', 'the same page again: still the one ask');
  assert.equal(Object.keys(kid.craft.asks).length, 1);
  assert.equal(askPage(kid, 'no-such-page', WED, SET), 'none');
  // with every sheet of the day printed, asking still works
  for (let i = 0; i < PAGES_PER_DAY; i += 1) kidPrint(kid, STARTER.id, {}, WED);
  assert.equal(paperLeft(kid, {}, WED), 0);
  assert.equal(askPage(kid, STARTER2.id, WED, SET), 'asked');
  assert.equal(askPage(kid, ALBUM.id, WED, SET), 'asked');
  assert.equal(openAsks(kid).length, MAX_ASKS);
  assert.equal(askPage(kid, HOME.id, WED, SET), 'full', 'a fourth: a grown-up already has the asks');
  assert.equal(pageAsk(kid, HOME.id), null);
  assert.equal(askedLine(pageAsk(kid, STARTER.id)), 'Asked on Wednesday. Waiting for a grown-up.');
});

test('two devices asking for the same page make one ask in the cloud', () => {
  const start = splitState(migrate({ kids: [kidWith({ tasks: [], buddy: { species: 'fox', outfit: {} } })], log: {} }));
  const asked = (day) => { const s = structuredClone(start); const k = s.kids.k1; askPage(k, PAGES[0].id, day); return s; };
  const a = fieldsOf(start, asked(WED));
  const b = fieldsOf(start, asked('2026-12-17'));
  assert.deepEqual(a.map(([p]) => p.join('.')), [`craft.asks.${askKey(PAGES[0].id)}`]);
  assert.deepEqual(b.map(([p]) => p.join('.')), a.map(([p]) => p.join('.')), 'the same field from both');
  const server = applyFields(applyFields(start.kids.k1, a), b);
  assert.equal(Object.keys(server.craft.asks).length, 1, 'one ask, not two');
});

// ---------- the parent's answer ----------

test('a parent prints an ask: the ask goes, the sheet counts in the kid\'s day, once', () => {
  const kid = kidWith({ craft: { pages: { [STARTER.id]: { f: MON, p: 1 } }, paper: { d: WED, n: 3 } } });
  askPage(kid, STARTER.id, WED, SET);
  const key = askKey(STARTER.id);
  assert.equal(settleAsk(kid, key, WED), true);
  assert.deepEqual(kid.craft.asks, {}, 'the ask is gone, the map stays');
  assert.deepEqual(kid.craft.pages[STARTER.id], { f: MON, p: 2 });
  assert.deepEqual(kid.craft.paper, { d: WED, n: 4 }, 'counted beyond the kid\'s own number: a grown-up said yes');
  assert.equal(settleAsk(kid, key, WED), false, 'printing the same ask again counts nothing');
  assert.deepEqual(kid.craft.paper, { d: WED, n: 4 });
  // an ask from an earlier day, printed on a later one, counts on the day it is printed
  askPage(kid, STARTER2.id, '2026-12-19', SET);
  settleAsk(kid, askKey(STARTER2.id), NEXT);
  assert.deepEqual(kid.craft.paper, { d: NEXT, n: 1 });
  assert.deepEqual(kid.craft.pages[STARTER2.id], { f: NEXT, p: 1 });
});

test('"Not now" only removes the ask', () => {
  const kid = kidWith();
  askPage(kid, STARTER.id, WED, SET);
  assert.equal(dropAsk(kid, askKey(STARTER.id)), true);
  assert.deepEqual(kid.craft.asks, {});
  assert.equal(kid.craft.paper, undefined);
  assert.equal(timesPrinted(kid, STARTER.id), 0);
  assert.equal(dropAsk(kid, askKey(STARTER.id)), false);
  assert.equal(askPage(kid, STARTER.id, WED, SET), 'asked', 'the kid may ask again');
});

test('the parent\'s card: a row per open ask with the kid\'s day, nothing when no one asks', () => {
  const page = PAGES[0];
  const ava = kidWith({ craft: { paper: { d: WED, n: 2 } } });
  const eli = kidWith({ id: 'k2', name: 'Eli' });
  assert.equal(asksCardHtml([ava, eli], {}, WED), '');
  askPage(ava, page.id, WED);
  askPage(eli, page.id, '2026-12-15');
  assert.deepEqual(asksToPrint([ava, eli]).map((r) => [r.kid.name, r.page.id, r.key]), [['Ava', page.id, askKey(page.id)], ['Eli', page.id, askKey(page.id)]]);
  const html = asksCardHtml([ava, eli], {}, WED);
  assert.ok(html.includes(`Ava asks for a coloring page: ${page.name}`));
  assert.ok(html.includes('(2 of 3 sheets used today)'));
  assert.ok(html.includes('(0 of 3 sheets used today)'));
  assert.equal((html.match(/data-action="rack-ask-print"/g) || []).length, 2);
  assert.equal((html.match(/data-action="rack-ask-no"/g) || []).length, 2);
  assert.ok(asksCardHtml([ava], { craftPagesPerDay: 5 }, NEXT).includes('(0 of 5 sheets used today)'), 'a new day, the family\'s number');
  // an ask for a page that is not there (an older device's data) shows nothing
  const odd = kidWith({ craft: { asks: { 'page-gone': { t: 'page', page: 'gone', d: WED } } } });
  assert.equal(asksCardHtml([odd], {}, WED), '');
});

// ---------- the family's setting ----------

test('the daily paper setting: 3 unless set, a whole number from 1 to 10', () => {
  assert.deepEqual([PAGES_PER_DAY, PAGES_PER_DAY_MIN, PAGES_PER_DAY_MAX], [3, 1, 10]);
  assert.equal(pagesPerDay(undefined), 3);
  assert.equal(pagesPerDay({}), 3);
  assert.equal(pagesPerDay({ craftPagesPerDay: '' }), 3);
  assert.equal(pagesPerDay({ craftPagesPerDay: 'lots' }), 3);
  assert.equal(pagesPerDay({ craftPagesPerDay: 5 }), 5);
  assert.equal(pagesPerDay({ craftPagesPerDay: '7' }), 7);
  assert.equal(pagesPerDay({ craftPagesPerDay: 2.6 }), 3);
  assert.equal(pagesPerDay({ craftPagesPerDay: 0 }), 1);
  assert.equal(pagesPerDay({ craftPagesPerDay: -4 }), 1);
  assert.equal(pagesPerDay({ craftPagesPerDay: 11 }), 10);
  assert.equal(pagesPerDay({ craftPagesPerDay: 1 }), 1);
  assert.equal(pagesPerDay({ craftPagesPerDay: 10 }), 10);
});

// ---------- sync: an answered ask is gone on every device ----------

/** Applies a kid document's update fields the way Firestore does (a field path sets or deletes just that field). */
function applyFields(doc, fields) {
  const out = structuredClone(doc);
  for (const [path, v] of fields) {
    let at = out;
    for (const k of path.slice(0, -1)) at = (at[k] = at[k] && typeof at[k] === 'object' ? at[k] : {});
    const last = path.at(-1);
    if (v === DELETE) delete at[last];
    else if (v instanceof AddTo) at[last] = [...new Set([...(at[last] || []), ...v.items])];
    else if (v instanceof Increase) at[last] = (at[last] || 0) + v.by;
    else at[last] = structuredClone(v);
  }
  return out;
}
const docs = (kid) => splitState(migrate({ kids: [{ id: 'k1', name: 'Ava', tasks: [], buddy: { species: 'fox', outfit: {} }, ...kid }], log: {} }));
function fieldsOf(before, after) {
  return planWrites(diffDocs(before, after), before, after).find((w) => w.path === 'kids/k1')?.fields || [];
}

test('store: an answered ask is sent as a delete of that one field, and does not come back', () => {
  const fox = 'oak-fox';
  const key = askKey(fox);
  // the kid's tablet asks; the cloud has it
  const before = docs({ craft: { pages: { [fox]: { f: MON, p: 0 } } } });
  const tablet = structuredClone(before);
  askPage(tablet.kids.k1, fox, WED);
  let server = applyFields(before.kids.k1, fieldsOf(before, tablet));
  assert.deepEqual(server.craft.asks, { [key]: { t: 'page', page: fox, d: WED } });

  // the parent's phone (with the ask) prints it: the ask is deleted as its own field, three levels deep
  const phoneBefore = docs({ craft: structuredClone(server.craft) });
  const phone = structuredClone(phoneBefore);
  settleAsk(phone.kids.k1, key, WED);
  const sent = fieldsOf(phoneBefore, phone);
  const byPath = Object.fromEntries(sent.map(([p, v]) => [p.join('.'), v]));
  assert.equal(byPath[`craft.asks.${key}`], DELETE, 'the ask goes as a delete of craft.asks.<key>');
  assert.ok(!('craft.asks' in byPath) && !('craft' in byPath), 'never the whole asks map or all of craft');
  assert.deepEqual(byPath[`craft.pages.${fox}`], { f: MON, p: 1 });

  // meanwhile the tablet asked for another page; the parent's write lands after it
  server = applyFields(server, [[['craft', 'asks', 'page-other'], { t: 'page', page: 'other', d: WED }]]);
  server = applyFields(server, sent);
  assert.deepEqual(Object.keys(server.craft.asks), ['page-other'], 'the answered ask is gone, the new one stays');
  assert.deepEqual(server.craft.paper, { d: WED, n: 1 });

  // the tablet takes the cloud's copy and saves something else later: the old ask is not sent back
  const tabletNow = docs({ craft: structuredClone(server.craft) });
  const later = structuredClone(tabletNow);
  findPages(later.kids.k1, NEXT);
  later.kids.k1.spent = 5;
  const again = fieldsOf(tabletNow, later);
  assert.ok(!again.some(([p]) => p.join('.').startsWith('craft.asks')), 'nothing about asks is written');
  assert.deepEqual(Object.keys(applyFields(server, again).craft.asks), ['page-other']);
});

test('store: "Not now" on the last ask deletes the field and keeps the (empty) map', () => {
  const fox = 'oak-fox';
  const key = askKey(fox);
  const before = docs({ craft: { asks: { [key]: { t: 'page', page: fox, d: WED } } } });
  const after = structuredClone(before);
  dropAsk(after.kids.k1, key);
  assert.deepEqual(after.kids.k1.craft.asks, {});
  const sent = fieldsOf(before, after);
  assert.deepEqual(sent.map(([p, v]) => [p.join('.'), v]), [[`craft.asks.${key}`, DELETE]]);
  // an ask another device wrote meanwhile survives the delete
  const server = applyFields(applyFields(before.kids.k1, [[['craft', 'asks', 'page-other'], { t: 'page', page: 'other', d: WED }]]), sent);
  assert.deepEqual(Object.keys(server.craft.asks), ['page-other']);
});

test('countSheet starts a page entry it has not seen', () => {
  const kid = kidWith();
  countSheet(kid, STARTER.id, WED);
  assert.deepEqual(kid.craft, { pages: { [STARTER.id]: { f: WED, p: 1 } }, paper: { d: WED, n: 1 } });
});

// ---------- sharing with brothers and sisters ----------

test('a shared page is on the rack, its home comes with it, and opening the rack finds it', () => {
  const ben = kidWith({ id: 'k2', name: 'Ben' });
  assert.equal(receivePage(ben, ALBUM.id, shareEntry('k1', WED), SET), true);
  assert.deepEqual(ben.craft.shared, { [ALBUM.id]: { from: 'k1', d: WED } });
  assert.deepEqual(ids(rackPages(ben, SET)), ['made-up-early', 'made-up-mole', 'made-up-starter', 'made-up-burrow']);
  findPages(ben, THU, SET);
  assert.deepEqual(ben.craft.pages[ALBUM.id], { p: 0, f: THU });
  assert.equal(receivePage(ben, ALBUM.id, shareEntry('k3', THU), SET), false, 'shared twice: the first stays');
  assert.equal(receivePage(ben, STARTER.id, shareEntry('k1', THU), SET), false, 'a starter: nothing to give');
  assert.deepEqual(Object.keys(ben.craft.shared), [ALBUM.id]);
  assert.equal(receivePage(null, ALBUM.id, shareEntry('k1', THU), SET), false);
});

test('who a page can be shared with: this device\'s kids by their rack, the others by what their document lists, starters had by all', () => {
  const ava = kidWith({ critterAlbum: { 'made-up-critter': { q: 'ok' } } });
  const ben = kidWith({ id: 'k2', name: 'Ben', color: '#4dabf7' });
  const cleo = kidWith({ id: 'k3', name: 'Cleo', color: '#51cf66', critterAlbum: { 'made-up-critter': { q: 'good' } } });
  const buddies = [
    { id: 'k1', name: 'Ava', craftFound: [] },
    { id: 'k2', name: 'Ben (cloud copy)', craftFound: [ALBUM.id] },
    { id: 'k4', name: 'Dot', color: '#ffd43b', craftFound: [] },
    { id: 'k5', name: 'Eli', color: '#845ef7', craftFound: [ALBUM.id] },
  ];
  assert.deepEqual(shareTargets('k1', ALBUM.id, [ava, ben, cleo], buddies, SET), [
    { id: 'k2', name: 'Ben', color: '#4dabf7', has: false },
    { id: 'k3', name: 'Cleo', color: '#51cf66', has: true },
    { id: 'k4', name: 'Dot', color: '#ffd43b', has: false },
    { id: 'k5', name: 'Eli', color: '#845ef7', has: true },
  ], 'never the kid themself; this device\'s copy of a kid wins over the cloud\'s');
  assert.ok(shareTargets('k1', STARTER.id, [ava, ben], buddies, SET).every((t) => t.has), 'everyone has a starter');
  assert.deepEqual(shareTargets('k1', ALBUM.id, [ava], [], SET), [], 'an only child: nobody');
});

test('store: a page shared from another device is one field, and the sibling\'s own saves keep it', () => {
  const fox = 'oak-fox';
  const heron = 'oak-heron';
  // the sibling's document in the cloud gets craft.shared.<page> from the giver's device (cloud.js sharePage)
  const before = docs({ craft: { pages: { [fox]: { f: MON, p: 1 } } } });
  let server = applyFields(before.kids.k1, [[['craft', 'shared', heron], shareEntry('k2', WED)]]);
  assert.deepEqual(server.craft.pages, { [fox]: { f: MON, p: 1 } }, 'their pages untouched');
  // their tablet saved meanwhile from its older copy: nothing about shared is written
  const tablet = structuredClone(before);
  findPages(tablet.kids.k1, WED);
  tablet.kids.k1.spent = 5;
  const sent = fieldsOf(before, tablet);
  assert.ok(!sent.some(([p]) => p.join('.').startsWith('craft.shared') || p.join('.') === 'craft'), 'never shared, never all of craft');
  server = applyFields(server, sent);
  assert.deepEqual(server.craft.shared, { [heron]: { from: 'k2', d: WED } });
  // a sibling on a shared screen: the share goes as its own field
  const screen = docs({ craft: { pages: { [fox]: { f: MON, p: 0 } } } });
  const after = structuredClone(screen);
  assert.equal(receivePage(after.kids.k1, heron, shareEntry('k2', WED)), true);
  assert.deepEqual(fieldsOf(screen, after).map(([p, v]) => [p.join('.'), v]), [[`craft.shared.${heron}`, { from: 'k2', d: WED }]]);
});
