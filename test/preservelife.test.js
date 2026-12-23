// Oak Hollow's daily life (js/preservelife.js): today's wishes and how they are kept, granting
// them, the shared heart row and its gifts, decorations and their spots, the pat spot, tricks,
// hide and seek, the daily find, wild visitors, moving in, when rewards open (js/craftrules.js
// preserveOpen), and how it all syncs (js/store.js). Pure, no DOM. Gifts and visitors mostly use
// made-up pages; one test walks the real ones a new kid is missing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  WISHES_PER_DAY, WISH_KINDS, HEARTS_FOR_GIFT, wishesToday, startWishes, openWish, grantWish, friendship,
  DECOR, DECOR_COLORS, SPOTS, freeSpots, giftFor, openGift, PAT_ROLES, patSpot, TRICKS, PAGE_TRICKS, tricksOf, trickLength, trickSequence,
  HIDES, hidesFor, hideRound, FINDS, FIND_SPOTS, findToday, takeFind, VISIT_CHANCE, MAX_VISIT_CHANCE, visitorToday, meetVisitor,
  movedIn, rewardsOpen,
} from '../js/preservelife.js';
import { PAGES } from '../js/craftpages.js';
import { FIND_IDS, DECOR_IDS, VARIANTS } from '../js/preservedecor.js';
import { HOLLOW } from '../js/preserveart.js';
import { HOME_LONG, preserveOpen } from '../js/craftrules.js';
import { ACTS, actsFor, makeLive } from '../js/craftlive.js';
import { partMasks } from '../js/craftpage.js';
import { rackPages } from '../js/craftrack.js';
import { emptyState, defaultTasks, addDays } from '../js/logic.js';
import { splitState, migrate, planWrites, diffDocs, DELETE } from '../js/store.js';

const DAY = '2026-12-21';
const days = (n, from = DAY) => Array.from({ length: n }, (_, i) => addDays(from, i));
const ava = (craft = {}) => ({ id: 'kid_ava', name: 'Ava', craft });
const ben = (craft = {}) => ({ id: 'kid_ben', name: 'Ben', craft });
const snap = (kid) => JSON.stringify(kid);
const page = (id, o = {}) => ({ id, n: 900, name: id, kind: 'animal', zone: 'oak', fact: '', parts: [], ...o });
const alivePage = (d = DAY) => ({ f: d, p: 0, a: 1, d });
/** Every real page found: nothing missing from the rack. */
const allFound = () => Object.fromEntries(PAGES.map((p) => [p.id, { f: '2026-12-01', p: 0 }]));

// made-up pages: a starter, and two animals not found yet (their critters are not in the album)
const STARTER = page('made-up-fox', { n: 901, home: 'made-up-den', moves: 'walk' });
const MOLE = page('made-up-mole', { n: 902, home: 'made-up-burrow', moves: 'walk', find: { album: 'made-up-mole' } });
const WREN = page('made-up-wren', { n: 903, home: 'made-up-nest', moves: 'perch', find: { album: 'made-up-wren' } });
const SET = [STARTER, MOLE, WREN];

// ---------- wishes ----------

test('the wish rules: three a day, four kinds, a gift every five hearts', () => {
  assert.equal(WISHES_PER_DAY, 3);
  assert.deepEqual(WISH_KINDS, ['snack', 'pat', 'hide', 'trick']);
  assert.equal(HEARTS_FOR_GIFT, 5);
});

test('today\'s wishes are stable for a kid and day, and differ across days and kids', () => {
  const alive = ['oak-fox', 'oak-frog', 'oak-owl'];
  assert.deepEqual(wishesToday(ava(), DAY, alive), wishesToday(ava(), DAY, alive));
  const run = (kid) => days(60).map((d) => JSON.stringify(wishesToday(kid, d, alive).list));
  const a = run(ava()); const b = run(ben());
  assert.ok(new Set(a).size > 20, 'Ava\'s lists change from day to day');
  assert.ok(a.filter((x, i) => x !== b[i]).length > 40, 'Ava and Ben get different wishes');
});

test('over 60 days every kind and every animal shows up, never one kind twice a day', () => {
  for (const alive of [['oak-fox'], ['oak-fox', 'oak-owl'], ['oak-fox', 'oak-frog', 'oak-owl'], ['a', 'b', 'c', 'd']]) {
    const kinds = new Set(); const animals = new Set();
    for (const d of days(60)) {
      const w = wishesToday(ava(), d, alive);
      assert.equal(w.d, d);
      assert.equal(w.list.length, WISHES_PER_DAY);
      assert.equal(new Set(w.list.map((x) => x.k)).size, w.list.length, 'no kind twice in a day');
      for (const x of w.list) { assert.ok(WISH_KINDS.includes(x.k)); assert.ok(alive.includes(x.p)); assert.equal(x.ok, 0); kinds.add(x.k); animals.add(x.p); }
      // each living animal gets one before any gets a second
      const per = alive.map((id) => w.list.filter((x) => x.p === id).length);
      assert.ok(Math.max(...per) - Math.min(...per) <= 1, `${alive.length} animals: ${per}`);
    }
    assert.deepEqual([...kinds].sort(), [...WISH_KINDS].sort(), 'every kind shows up');
    assert.deepEqual([...animals].sort(), [...alive].sort(), 'every animal shows up');
  }
});

test('no animal, no wishes; drawing writes nothing', () => {
  const kid = ava();
  assert.deepEqual(wishesToday(kid, DAY, []), { d: DAY, list: [] });
  assert.equal(startWishes(kid, DAY, []), false, 'an empty draw is not kept');
  wishesToday(kid, DAY, ['oak-fox']);
  assert.deepEqual(kid.craft, {});
  assert.equal(openWish(kid, DAY), null);
});

test('the list is kept all day, even after a new animal comes alive', () => {
  const kid = ava();
  assert.equal(startWishes(kid, DAY, ['oak-fox']), true);
  const kept = structuredClone(kid.craft.wishes);
  assert.ok(kept.list.every((x) => x.p === 'oak-fox'), 'one animal gets all three');
  assert.equal(startWishes(kid, DAY, ['oak-fox', 'oak-frog', 'oak-owl']), false);
  assert.deepEqual(wishesToday(kid, DAY, ['oak-fox', 'oak-frog', 'oak-owl']), kept);
  assert.deepEqual(kid.craft.wishes, kept);
  // tomorrow is a new draw among all three
  const next = addDays(DAY, 1);
  assert.equal(startWishes(kid, next, ['oak-fox', 'oak-frog', 'oak-owl']), true);
  assert.equal(kid.craft.wishes.d, next);
  assert.equal(new Set(kid.craft.wishes.list.map((x) => x.p)).size, 3);
});

test('granting a wish: marked ok, +1 friendship, +1 heart; other days and granted ones are refused', () => {
  const kid = ava({ pages: { 'oak-fox': alivePage() } });
  startWishes(kid, DAY, ['oak-fox']);
  assert.deepEqual(openWish(kid, DAY), { i: 0, ...kid.craft.wishes.list[0] });
  assert.deepEqual(grantWish(kid, DAY, 0), { hearts: 1, gift: null });
  assert.equal(kid.craft.wishes.list[0].ok, 1);
  assert.equal(friendship(kid, 'oak-fox'), 1);
  assert.deepEqual(kid.craft.pages['oak-fox'], { ...alivePage(), h: 1 }, 'the page entry keeps its fields');
  assert.equal(openWish(kid, DAY).i, 1);
  const before = snap(kid);
  assert.equal(grantWish(kid, DAY, 0), null, 'already granted');
  assert.equal(grantWish(kid, addDays(DAY, 1), 1), null, 'another day');
  assert.equal(grantWish(kid, DAY, 5), null, 'no such wish');
  assert.equal(grantWish(ava(), DAY, 0), null, 'no wishes at all');
  assert.equal(snap(kid), before, 'a refusal writes nothing');
  grantWish(kid, DAY, 1); grantWish(kid, DAY, 2);
  assert.equal(openWish(kid, DAY), null, 'all three granted');
  assert.equal(openWish(kid, addDays(DAY, 1)), null, 'tomorrow has no list yet');
});

test('the fifth heart empties the row into a gift from that animal; with a gift waiting the row holds at five', () => {
  const kid = ava({ pages: { a: alivePage(), b: alivePage() } });
  const grantAll = (d) => { startWishes(kid, d, ['a', 'b']); return [0, 1, 2].map((i) => grantWish(kid, d, i)); };
  const [d1, d2, d3, d4] = days(4);
  grantAll(d1);
  assert.equal(kid.craft.hearts, 3);
  startWishes(kid, d2, ['a', 'b']);
  assert.deepEqual(grantWish(kid, d2, 0), { hearts: 4, gift: null });
  const fifth = grantWish(kid, d2, 1);
  assert.equal(fifth.hearts, 0);
  assert.deepEqual(fifth.gift, kid.craft.gift);
  assert.equal(kid.craft.gift.from, kid.craft.wishes.list[1].p, 'from the animal whose wish filled the row');
  assert.equal(kid.craft.gift.d, d2);
  assert.equal(kid.craft.gift.kind, 'decor', 'the first gift is a decoration');
  assert.deepEqual(grantWish(kid, d2, 2), { hearts: 1, gift: null }, 'a waiting gift does not block wishes');
  grantAll(d3);
  assert.equal(kid.craft.hearts, 4);
  startWishes(kid, d4, ['a', 'b']);
  const first = kid.craft.gift;
  assert.deepEqual(grantWish(kid, d4, 0), { hearts: 5, gift: null }, 'full, and no second gift stacks');
  assert.equal(kid.craft.gift.next, kid.craft.wishes.list[0].p, 'the gift notes who filled the row');
  assert.deepEqual(grantWish(kid, d4, 1), { hearts: 5, gift: null }, 'holding at five');
  assert.equal(kid.craft.gift.next, kid.craft.wishes.list[0].p);
  assert.deepEqual({ ...kid.craft.gift, next: undefined }, { ...first, next: undefined }, 'the waiting gift is the same');
  // opening it empties the full row into the next gift at once
  const spot = freeSpots(kid, first.id)[0].id;
  const got = openGift(kid, d4, spot);
  assert.equal(got.id, first.id);
  assert.equal(kid.craft.hearts, 0);
  assert.equal(kid.craft.gifts, 1);
  assert.deepEqual(got.next, kid.craft.gift);
  assert.equal(kid.craft.gift.from, kid.craft.wishes.list[0].p);
  assert.equal(kid.craft.gift.d, d4);
  assert.ok(!('next' in kid.craft.gift));
  assert.equal(friendship(kid, 'a') + friendship(kid, 'b'), 11, 'every granted wish counts');
  // granting on: a new row from 0
  assert.deepEqual(grantWish(kid, d4, 2), { hearts: 1, gift: null });
});

test('opening a gift with an empty row leaves no gift waiting', () => {
  const kid = ava({ hearts: 2, gift: { d: DAY, from: 'oak-fox', kind: 'decor', id: 'bench', c: 1 } });
  const got = openGift(kid, DAY, 'den-right');
  assert.deepEqual(got, { kind: 'decor', id: 'bench', c: 1, from: 'oak-fox', s: 'den-right', repaint: false, next: null });
  assert.deepEqual(kid.craft.decor, { bench: { c: 1, s: 'den-right', d: DAY } });
  assert.equal(kid.craft.hearts, 2);
  assert.ok(!('gift' in kid.craft));
  assert.equal(openGift(kid, DAY, 'meadow'), null, 'nothing waits now');
});

// ---------- gifts and decorations ----------

test('eight decorations, three colors each, and spots for every kind', () => {
  assert.deepEqual(DECOR.map((d) => d.id), ['mushrooms', 'birdbath', 'lantern', 'flowers', 'bench', 'stones', 'birdhouse', 'pinwheel']);
  assert.deepEqual(DECOR.map((d) => d.name), ['Mushroom ring', 'Bird bath', 'Lantern', 'Flower patch', 'Little bench', 'Stepping stones', 'Bird house', 'Pinwheel']);
  assert.equal(DECOR.find((d) => d.id === 'birdhouse').on, 'tree');
  assert.ok(DECOR.filter((d) => d.id !== 'birdhouse').every((d) => d.on === 'ground'));
  assert.equal(DECOR_COLORS, 3);
  assert.equal(new Set(SPOTS.map((s) => s.id)).size, SPOTS.length);
  for (const on of ['ground', 'tree']) assert.ok(SPOTS.filter((s) => s.on === on).length >= DECOR.filter((d) => d.on === on).length, `${on}: a spot for each`);
  const ground = SPOTS.filter((s) => s.on === 'ground').length;
  assert.ok(ground >= 12 && ground <= 15, 'about a dozen ground spots along the wide Hollow');
  for (const [x0, x1] of [[180, 300], [460, 560], [660, 840]]) assert.ok(SPOTS.some((s) => s.on === 'ground' && s.x >= x0 && s.x <= x1), `a spot in the open meadow ${x0} .. ${x1}`);
  assert.equal(SPOTS.filter((s) => s.on === 'tree').length, 2);
});

// the panel's things, in panel pixels (preserveart.js): what a decoration must keep clear of
const H = HOLLOW;
const box = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
const meets = (a, b) => a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1;
const TRUNK = box(0, 0, 30, 150);                                                  // the old oak's trunk, to its foot
const STUMP = box(H.perch.x - 26, H.perch.y - 4, H.perch.x + 26, H.perch.y + 27);  // the stump and its shadow
const POND = box(H.pond.x0 - 16, 140, H.W, H.H);                                   // the water and the frog's mud strip
const SIGNS = Object.values(H.signs).map((s) => box(s.x - 7, s.y - 19, s.x + 7, s.y));
const HALF = HOME_LONG / 2; const DOOR = 20;
const footprint = (s) => box(s.x - 8, s.y - 14, s.x + 8, s.y);   // a decoration standing on a spot

test('ground spots stand on the feet rows, clear of doorways, homes, the trunk, the stump, the pond and the signs', () => {
  const ground = SPOTS.filter((s) => s.on === 'ground');
  for (const s of ground) {
    assert.ok(s.y >= H.ground[0] && s.y <= H.ground[1] && s.x >= H.walk[0] && s.x <= H.walk[1], `${s.id} on the feet rows`);
    for (const [name, b] of [['trunk', TRUNK], ['stump', STUMP], ['pond', POND], ...SIGNS.map((b, i) => [`sign ${i}`, b])]) assert.ok(!meets(footprint(s), b), `${s.id} clear of the ${name}`);
    for (const h of H.homes) {
      assert.ok(Math.abs(s.x - h.x) >= DOOR, `${s.id} not before ${h.id}'s doorway`);
      if (Math.abs(s.x - h.x) < HALF + 8) assert.ok(s.y > h.y + 4, `${s.id} in front of ${h.id}, never behind it`);
    }
  }
  for (const a of ground) for (const b of ground) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 20, `${a.id} and ${b.id} apart`);
  for (const s of SPOTS.filter((x) => x.on === 'tree')) assert.ok(s.x < 64 && s.y < 86, `${s.id} up on the old oak, over the bank`);
});

test('freeSpots: the spots of a decoration\'s kind with nothing on them', () => {
  const kid = ava();
  assert.deepEqual(freeSpots(kid, 'bench').map((s) => s.id), SPOTS.filter((s) => s.on === 'ground').map((s) => s.id));
  assert.deepEqual(freeSpots(kid, 'birdhouse').map((s) => s.id), ['trunk', 'limb']);
  assert.deepEqual(freeSpots(kid, 'no-such'), []);
  kid.craft.decor = { bench: { c: 0, s: 'meadow', d: DAY }, birdhouse: { c: 2, s: 'limb', d: DAY } };
  assert.ok(!freeSpots(kid, 'lantern').some((s) => s.id === 'meadow'));
  assert.deepEqual(freeSpots(kid, 'birdhouse').map((s) => s.id), ['trunk']);
});

test('opening a decoration on a taken spot, or a spot of the wrong kind, is refused', () => {
  const kid = ava({ decor: { bench: { c: 0, s: 'meadow', d: DAY } }, gift: { d: DAY, from: 'oak-fox', kind: 'decor', id: 'lantern', c: 2 } });
  const before = snap(kid);
  assert.equal(openGift(kid, DAY, 'meadow'), null, 'the bench stands there');
  assert.equal(openGift(kid, DAY, 'trunk'), null, 'a lantern does not go up the oak');
  assert.equal(openGift(kid, DAY, 'nowhere'), null);
  assert.equal(openGift(kid, DAY), null, 'no spot given');
  assert.equal(snap(kid), before, 'nothing written');
  assert.equal(openGift(kid, DAY, { id: 'oak-plot' }).s, 'oak-plot', 'a spot object works too');
  assert.deepEqual(kid.craft.decor.lantern, { c: 2, s: 'oak-plot', d: DAY });
});

/** Gives and opens n gifts in a row (each on the next free spot), returning what was given. */
function giveGifts(kid, n, pages, day = DAY) {
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const d = addDays(day, i);
    kid.craft.gift = { d, from: 'made-up-fox', ...giftFor(kid, d, pages) };
    const g = kid.craft.gift;
    out.push(openGift(kid, d, g.kind === 'decor' ? freeSpots(kid, g.id)[0]?.id : null, pages));
  }
  return out;
}

test('gift order: a decoration first, then pages and decorations by turns, pages only while missing, new colors at the end', () => {
  const kid = ava({ pages: { 'made-up-fox': alivePage() } });
  const got = giveGifts(kid, 14, SET);
  assert.ok(got.every(Boolean), 'every gift opened');
  assert.deepEqual(got.slice(0, 10).map((g) => g.kind), ['decor', 'page', 'decor', 'page', 'decor', 'decor', 'decor', 'decor', 'decor', 'decor']);
  assert.deepEqual(got.filter((g) => g.kind === 'page').map((g) => g.id).sort(), ['made-up-mole', 'made-up-wren']);
  for (const id of ['made-up-mole', 'made-up-wren']) {
    assert.deepEqual(kid.craft.pages[id], { p: 0, f: kid.craft.pages[id].f, v: 'gift' });
    assert.ok(rackPages(kid, SET).some((p) => p.id === id), `${id} is on the rack now`);
  }
  const firstEight = got.filter((g) => g.kind === 'decor').slice(0, 8);
  assert.deepEqual(firstEight.map((g) => g.id).sort(), DECOR.map((d) => d.id).sort(), 'each decoration once, before any repaint');
  assert.ok(firstEight.every((g) => !g.repaint && g.c >= 0 && g.c < DECOR_COLORS));
  assert.equal(kid.craft.decor.birdhouse.s === 'trunk' || kid.craft.decor.birdhouse.s === 'limb', true);
  // every decoration owned and no page left: a new color of an owned one, on its own spot
  for (const g of got.slice(10)) {
    assert.equal(g.kind, 'decor');
    assert.equal(g.repaint, true);
    assert.equal(kid.craft.decor[g.id].s, g.s, 'it stays where it stands');
  }
  assert.equal(kid.craft.gifts, 14);
  // a repaint always changes the color
  const owned = structuredClone(kid.craft.decor);
  const next = giftFor(kid, addDays(DAY, 20), SET);
  assert.notEqual(next.c, owned[next.id].c);
});

test('gifts with nothing missing are all decorations, then new colors; seeded by kid and day', () => {
  const kid = ava({ pages: allFound() });
  const got = giveGifts(kid, 10, PAGES);
  assert.deepEqual(got.map((g) => g.kind), Array(10).fill('decor'));
  assert.equal(new Set(got.slice(0, 8).map((g) => g.id)).size, 8);
  assert.ok(got.slice(8).every((g) => g.repaint));
  const a = () => ava({ pages: allFound() }); const b = () => ben({ pages: allFound() });
  assert.deepEqual(giftFor(a(), DAY), giftFor(a(), DAY));
  const firsts = new Set(days(40).map((d) => JSON.stringify(giftFor(a(), d))));
  assert.ok(firsts.size > 8, 'the first gift varies by day');
  assert.ok(days(40).some((d) => JSON.stringify(giftFor(a(), d)) !== JSON.stringify(giftFor(b(), d))), 'and by kid');
  assert.deepEqual(new Set(days(60).map((d) => giftFor(a(), d).c)), new Set([0, 1, 2]), 'every color variant shows up');
});

test('the real pages: a new kid\'s visitors are the nine animals not on the rack, each hidden where it fits; a page gift lands on the rack', () => {
  const missing = PAGES.filter((p) => p.zone === 'oak' && p.kind === 'animal' && !rackPages(ava()).some((q) => q.id === p.id));
  assert.equal(missing.length, 9);
  const seen = new Set(); const at = {};
  for (const d of days(400)) {
    const v = visitorToday(ava(), d);
    if (!v) continue;
    const t = PAGES.find((p) => p.id === v.id);
    assert.ok(missing.includes(t), `${v.id} is not missing`);
    assert.ok(v.hide.sizes.includes(t.size), `${v.id} (${t.size}) behind ${v.hide.id}`);
    seen.add(v.id); (at[t.size] ||= new Set()).add(v.hide.id);
  }
  assert.equal(seen.size, 9, `every missing animal visits some day (${[...seen]})`);
  assert.deepEqual([...at.l].sort(), ['bank', 'oak', 'stump', 'thicket'], 'a big one has four hiding places');
  for (const t of missing) assert.ok(hideRound('kid_ava', t.id, DAY, t.size).length === 3, `${t.id}: three hiding places for hide and seek`);
  // a page gift: the next gift after the first is a missing page; opened, it is on the rack
  const kid = ava({ gifts: 1 }); const g = giftFor(kid, DAY);
  assert.equal(g.kind, 'page'); assert.ok(!rackPages(kid).some((p) => p.id === g.id));
  kid.craft.gift = { d: DAY, from: 'oak-fox', ...g };
  assert.equal(openGift(kid, DAY).kind, 'page');
  assert.ok(rackPages(kid).some((p) => p.id === g.id), `${g.id} is on the rack`);
});

test('a page gift already found meanwhile keeps its entry', () => {
  const kid = ava({ pages: { 'made-up-mole': { f: '2026-12-01', p: 2 } }, gift: { d: DAY, from: 'made-up-fox', kind: 'page', id: 'made-up-mole', c: 0 } });
  const got = openGift(kid, DAY, null, SET);
  assert.equal(got.kind, 'page');
  assert.deepEqual(kid.craft.pages['made-up-mole'], { f: '2026-12-01', p: 2 });
  assert.equal(kid.craft.gifts, 1);
});

// ---------- the wishes' games ----------

test('patSpot: seeded, only among the spots a page has, with the part roles that count', () => {
  const fox = PAGES.find((p) => p.id === 'oak-fox');
  const frog = PAGES.find((p) => p.id === 'oak-frog');
  const seen = new Set();
  for (const d of days(60)) {
    const s = patSpot('kid_ava', fox.id, d, fox);
    assert.deepEqual(s, patSpot('kid_ava', fox.id, d, fox), 'stable all day');
    seen.add(s.spot);
    assert.deepEqual(s.parts, fox.parts.filter((p) => PAT_ROLES[s.spot].includes(p.role)).map((p) => p.id));
    assert.ok(s.roles.every((r) => PAT_ROLES[s.spot].includes(r)));
    assert.notEqual(patSpot('kid_ava', frog.id, d, frog).spot, 'tail', 'a frog has no tail');
  }
  assert.deepEqual([...seen].sort(), ['back', 'ears', 'tail']);
  assert.deepEqual(new Set(days(60).map((d) => patSpot('kid_ava', fox.id, d, fox).roles.join())), new Set(['ear,head', 'body', 'tail']));
  // made-up pages: only a body, only a head, nothing
  const blob = page('made-up-blob', { parts: [{ id: 'body', role: 'body' }] });
  assert.ok(days(20).every((d) => patSpot('kid_ben', blob.id, d, blob).spot === 'back'));
  const bird = page('made-up-bird', { parts: [{ id: 'b', role: 'body' }, { id: 'h', role: 'head' }, { id: 'w', role: 'wing' }] });
  assert.ok(days(40).every((d) => patSpot('kid_ben', bird.id, d, bird).spot === 'back'), 'a head with no ear is no ears spot');
  const hare = page('made-up-hare', { parts: [{ id: 'b', role: 'body' }, { id: 'h', role: 'head' }, { id: 'e', role: 'ear' }] });
  const ears = days(40).map((d) => patSpot('kid_ben', hare.id, d, hare)).find((s) => s.spot === 'ears');
  assert.deepEqual(ears, { spot: 'ears', roles: ['head', 'ear'], parts: ['h', 'e'] }, 'with an ear, its head counts too');
  assert.equal(patSpot('kid_ben', 'made-up-none', DAY, page('made-up-none')), null);
});

test('tricks: 2 acts, 3 at friendship 5, 4 at 10; acts of the animal\'s kind, never one twice in a row', () => {
  assert.deepEqual([0, 4, 5, 9, 10, 30].map(trickLength), [2, 2, 3, 3, 4, 4]);
  for (const [moves, acts] of Object.entries(TRICKS)) {
    for (const a of acts) { assert.ok(a in ACTS, a); assert.equal(ACTS[a].for, moves, `${a} is a ${moves} act`); assert.ok(actsFor(moves).includes(a)); }
    const used = new Set();
    for (const d of days(40)) for (const n of [2, 3, 4]) {
      const seq = trickSequence('kid_ava', `made-up-${moves}`, d, moves, n);
      assert.equal(seq.length, n);
      seq.forEach((a, i) => { assert.ok(acts.includes(a)); assert.notEqual(a, seq[i - 1]); used.add(a); });
      assert.deepEqual(seq, trickSequence('kid_ava', `made-up-${moves}`, d, moves, n), 'stable all day');
    }
    assert.deepEqual([...used].sort(), [...acts].sort());
  }
  assert.deepEqual(trickSequence('kid_ava', 'oak-fox', DAY, 'walk', 4).slice(0, 2), trickSequence('kid_ava', 'oak-fox', DAY, 'walk', 2), 'a longer trick starts the same');
  assert.ok(trickSequence('kid_ava', 'x', DAY, 'swim', 3).every((a) => TRICKS.walk.includes(a)), 'an unknown way of moving uses the walker\'s acts');
  assert.ok(days(30).some((d) => trickSequence('kid_ava', 'oak-fox', d, 'walk', 4).join() !== trickSequence('kid_ben', 'oak-fox', d, 'walk', 4).join()));
});

test('tricks of the real pages: each its own three where its kind\'s do not fit (a rabbit thumps, a squirrel nibbles, a heron preens), every act one its body does', () => {
  assert.deepEqual(PAGE_TRICKS, { 'oak-cottontail': ['leap', 'thump', 'earflick'], 'oak-squirrel': ['leap', 'flick', 'nibble'], 'oak-heron': ['preen', 'sniff', 'shake'] });
  for (const t of PAGES.filter((p) => p.zone === 'oak' && p.kind === 'animal')) {
    const acts = tricksOf(t.id, t.moves); const m = partMasks(t);
    const look = { w: m.w, h: m.h, pal: ['#e07b28', '#3f9a4c', '#3568c9', '#8a56b8'], px: Uint8Array.from(m.owner, (o) => (o ? ((o - 1) % 4) + 1 : 0)), ink: m.ink };
    const fits = actsFor(t.moves, makeLive(look, t, 56).geom);
    assert.equal(acts.length, 3, t.id);
    for (const a of acts) assert.ok(fits.includes(a), `${t.id}: ${a} fits its body (${fits})`);
    assert.deepEqual(acts, PAGE_TRICKS[t.id] || TRICKS[t.moves]);
    const seq = trickSequence('kid_ava', t.id, DAY, t.moves, 4);
    assert.ok(seq.every((a) => acts.includes(a)), `${t.id}: ${seq}`);
  }
  assert.ok(days(20).flatMap((d) => trickSequence('kid_ava', 'oak-heron', d, 'walk', 4)).every((a) => !['pounce', 'sit'].includes(a)), 'a heron never pounces or sits');
});

test('pat spots of the real pages: only where the animal has one (no ears on a heron, robin, owl or frog; no tail on a heron or frog)', () => {
  const spots = (id) => { const t = PAGES.find((p) => p.id === id); return [...new Set(days(60).map((d) => patSpot('kid_ava', id, d, t).spot))].sort(); };
  assert.deepEqual(spots('oak-heron'), ['back']);
  assert.deepEqual(spots('oak-robin'), ['back', 'tail']);
  assert.deepEqual(spots('oak-owl'), ['back', 'tail']);
  assert.deepEqual(spots('oak-frog'), ['back']);
  for (const id of ['oak-fox', 'oak-bear', 'oak-cottontail', 'oak-squirrel']) assert.deepEqual(spots(id), ['back', 'ears', 'tail'], id);
  for (const t of PAGES.filter((p) => p.zone === 'oak' && p.kind === 'animal')) {
    for (const d of days(20)) { const s = patSpot('kid_ava', t.id, d, t); assert.ok(t.parts.some((p) => p.role === PAT_ROLES[s.spot][0]), `${t.id}: ${s.spot}`); }
  }
});

test('hide and seek: three different hiding spots in a seeded order', () => {
  assert.ok(HIDES.length >= 6);
  assert.equal(new Set(HIDES.map((h) => h.id)).size, HIDES.length);
  for (const h of HIDES) {
    assert.ok(h.x >= 0 && h.x < H.W && h.y >= 0 && h.y < H.H, `${h.id} in the panel`);
    assert.ok(['left', 'right', 'up'].includes(h.peek));
  }
  const at = Object.fromEntries(HIDES.map((h) => [h.id, h]));
  assert.ok(at.oak.x < 30, 'by the old oak at the left edge');
  assert.ok(Math.abs(at.stump.x - H.perch.x) < 30 && at.stump.y < H.perch.y + 23, 'behind the stump');
  assert.ok(Math.abs(at.reeds.x - H.pond.x0) < 12, 'at the pond\'s reeds');
  assert.ok(Object.values(H.signs).some((s) => Math.abs(s.x - at.sign.x) <= 4), 'at a sign');
  assert.ok(Math.abs(at.thicket.x - H.homes.find((h) => h.id === 'oak-thicket').x) < 30, 'at the thicket');
  assert.ok(at.bank.x < 180 && at.bank.y < 149, 'behind the den\'s bank');
  for (const size of ['s', 'm', 'l']) {
    assert.ok(hidesFor(size).length >= 3, `three places or more hide size ${size}`);
    const orders = new Set();
    for (const d of days(60)) {
      const r = hideRound('kid_ava', 'oak-fox', d, size);
      assert.equal(r.length, 3);
      assert.equal(new Set(r.map((h) => h.id)).size, 3);
      assert.ok(r.every((h) => h.sizes.includes(size)), 'only places that hide its size');
      assert.deepEqual(r, hideRound('kid_ava', 'oak-fox', d, size));
      orders.add(r.map((h) => h.id).join());
    }
    assert.ok(orders.size > 12, `${size}: ${orders.size} orders`);
  }
  assert.deepEqual(hideRound('kid_ava', 'oak-fox', DAY), hideRound('kid_ava', 'oak-fox', DAY, 'm'), 'an animal of no size counts as medium');
});

// ---------- the daily find ----------

test('twenty finds, and sixteen places to tuck them: in the panel, never in the water, behind a home or under a decoration', () => {
  assert.ok(FINDS.length >= 18 && FINDS.length <= 22);
  assert.equal(new Set(FINDS.map((f) => f.id)).size, FINDS.length);
  assert.ok(FINDS.every((f) => f.name && /^[a-z-]+$/.test(f.id)));
  assert.equal(FIND_SPOTS.length, 16);
  assert.equal(new Set(FIND_SPOTS.map((s) => `${s.x},${s.y}`)).size, FIND_SPOTS.length);
  for (const s of FIND_SPOTS) {
    const at = `${s.x},${s.y}`;
    assert.ok(s.x >= 2 && s.x < H.W - 2 && s.y >= 2 && s.y < H.H - 2, `${at} in the panel`);
    assert.ok(!(s.x >= H.pond.x0 - 12 && s.x <= H.pond.x1 + 16 && s.y >= H.ground[0] && s.y < H.pond.y), `${at} not in the water`);
    for (const h of H.homes) if (Math.abs(s.x - h.x) < HALF) assert.ok(s.y > h.y, `${at} not behind ${h.id}`);
    for (const d of SPOTS.filter((x) => x.on === 'ground')) assert.ok(!meets(box(s.x - 2, s.y - 2, s.x + 2, s.y + 2), footprint(d)), `${at} not under ${d.id}`);
  }
});

test('the finds and decorations are the ones painted (preservedecor.js), in the same order', () => {
  assert.deepEqual(FINDS.map((f) => f.id), FIND_IDS);
  assert.deepEqual(DECOR.map((d) => d.id), DECOR_IDS);
  assert.ok(DECOR_IDS.every((id) => VARIANTS[id].length === DECOR_COLORS));
});

test('the daily find: new things first, one a day, somewhere else each day', () => {
  const kid = ava();
  const taken = [];
  for (const d of days(FINDS.length)) {
    const f = findToday(kid, d);
    assert.deepEqual(f, findToday(kid, d), 'stable all day');
    assert.ok(FIND_SPOTS.some((s) => s.x === f.x && s.y === f.y));
    const before = snap(kid);
    assert.deepEqual(takeFind(kid, d), f);
    assert.notEqual(snap(kid), before);
    assert.equal(kid.craft.findDay, d);
    const after = snap(kid);
    assert.equal(findToday(kid, d), null, 'taken today');
    assert.equal(takeFind(kid, d), null, 'a second take is refused');
    assert.equal(snap(kid), after, 'and writes nothing');
    taken.push(f.id);
  }
  assert.equal(new Set(taken).size, FINDS.length, 'a new thing every day until all are found');
  assert.ok(Object.values(kid.craft.finds).every((n) => n === 1));
  // all found: any thing, counted again
  const more = addDays(DAY, FINDS.length);
  const f = takeFind(kid, more);
  assert.equal(kid.craft.finds[f.id], 2);
  // the place: never the same two days running, every place used
  const kid2 = ben();
  const places = days(120).map((d) => { const x = findToday(kid2, d); return `${x.x},${x.y}`; });
  places.forEach((p, i) => { if (i) assert.notEqual(p, places[i - 1], `days ${i - 1} and ${i}`); });
  const count = {}; places.forEach((p) => { count[p] = (count[p] || 0) + 1; });
  assert.equal(Object.keys(count).length, FIND_SPOTS.length);
  const per = places.length / FIND_SPOTS.length;   // each run of FIND_SPOTS.length days visits every place once
  assert.ok(Object.values(count).every((n) => n >= Math.floor(per) && n <= Math.ceil(per)), JSON.stringify(count));
  assert.ok(days(30).some((d) => JSON.stringify(findToday(ava(), d)) !== JSON.stringify(findToday(ben(), d))), 'kids differ');
});

// ---------- wild visitors ----------

test('no visitor while every page is on the rack', () => {
  assert.ok(days(200).every((d) => visitorToday(ava({ pages: allFound() }), d) === null));
  assert.equal(meetVisitor(ava({ pages: allFound() }), DAY, 'oak-fox'), false);
});

test('a visitor comes on about two days in five, a missing animal peeking from a hiding spot', () => {
  const kid = ava({ pages: { 'made-up-fox': alivePage() } });
  const seen = {}; let n = 0;
  for (const d of days(1000)) {
    const v = visitorToday(kid, d, SET);
    if (!v) continue;
    n += 1;
    assert.ok(['made-up-mole', 'made-up-wren'].includes(v.id), 'only missing animals');
    assert.ok(HIDES.includes(v.hide) && v.hide.sizes.includes(SET.find((p) => p.id === v.id).size || 'm'), 'a place that hides it');
    assert.equal(v.met, false);
    assert.deepEqual(v, visitorToday(kid, d, SET), 'stable all day');
    seen[v.id] = (seen[v.id] || 0) + 1;
  }
  assert.equal(VISIT_CHANCE, 0.4);
  assert.ok(n > 340 && n < 460, `about 400 visits in 1000 days: ${n}`);
  assert.ok(seen['made-up-mole'] > 140 && seen['made-up-wren'] > 140, JSON.stringify(seen));
  assert.ok(days(40).some((d) => JSON.stringify(visitorToday(kid, d, SET)) !== JSON.stringify(visitorToday({ ...kid, id: 'kid_ben' }, d, SET))));
});

test('an alive home draws its own animals: the chance doubles and they come twice as often', () => {
  // the mole's burrow is alive; the wren's nest is not; a third missing animal has no home
  const VOLE = page('made-up-vole', { n: 904, moves: 'walk', find: { album: 'made-up-vole' } });
  const pages = [...SET, VOLE];
  const kid = ava({ pages: { 'made-up-fox': alivePage(), 'made-up-burrow': alivePage() } });
  const seen = {}; let n = 0;
  for (const d of days(1000)) {
    const v = visitorToday(kid, d, pages);
    if (v) { n += 1; seen[v.id] = (seen[v.id] || 0) + 1; }
  }
  assert.equal(MAX_VISIT_CHANCE, 0.8);
  assert.ok(n > 740 && n < 860, `about 800 visits in 1000 days: ${n}`);
  const ratio = seen['made-up-mole'] / ((seen['made-up-wren'] + seen['made-up-vole']) / 2);
  assert.ok(ratio > 1.6 && ratio < 2.5, `the mole about twice as often: ${JSON.stringify(seen)}`);
  // once the mole is found, the chance is back to 0.4
  kid.craft.pages['made-up-mole'] = { f: DAY, p: 0 };
  const later = days(1000).filter((d) => visitorToday(kid, d, pages)).length;
  assert.ok(later > 340 && later < 460, `${later}`);
});

test('meeting the visitor finds its page; it stays all day; any other id is refused', () => {
  const kid = ava({ pages: { 'made-up-fox': alivePage() } });
  const d = days(60).find((x) => visitorToday(kid, x, SET));
  const v = visitorToday(kid, d, SET);
  const other = v.id === 'made-up-mole' ? 'made-up-wren' : 'made-up-mole';
  const before = snap(kid);
  assert.equal(meetVisitor(kid, d, other, SET), false);
  assert.equal(meetVisitor(kid, d, 'made-up-fox', SET), false, 'a page on the rack is no visitor');
  assert.equal(snap(kid), before);
  assert.equal(meetVisitor(kid, d, v.id, SET), true);
  assert.deepEqual(kid.craft.pages[v.id], { p: 0, f: d, v: 'visitor' });
  assert.ok(rackPages(kid, SET).some((p) => p.id === v.id), 'on the rack now');
  assert.deepEqual(visitorToday(kid, d, SET), { ...v, met: true }, 'still there, met, at the same spot');
  assert.equal(meetVisitor(kid, d, v.id, SET), false, 'met once');
  // from tomorrow on it never comes again
  assert.ok(days(100, addDays(d, 1)).every((x) => visitorToday(kid, x, SET)?.id !== v.id));
});

test('a visitor seen on a day another day can\'t be met', () => {
  const kid = ava({ pages: { 'made-up-fox': alivePage() } });
  const d = days(60).find((x) => visitorToday(kid, x, SET) && !visitorToday(kid, addDays(x, 1), SET));
  const v = visitorToday(kid, d, SET);
  assert.equal(meetVisitor(kid, addDays(d, 1), v.id, SET), false);
  assert.ok(!kid.craft.pages[v.id]);
});

// ---------- moving in, and when rewards open ----------

test('an animal has moved in once its home page is alive', () => {
  assert.equal(movedIn(ava(), 'oak-fox'), false);
  assert.equal(movedIn(ava({ pages: { 'oak-den': alivePage() } }), 'oak-fox'), true);
  assert.equal(movedIn(ava({ pages: { 'oak-den': { f: DAY, p: 0, a: 0, r: 2 } } }), 'oak-fox'), false, 'a removed picture is not alive');
  assert.equal(movedIn(ava({ pages: { 'oak-den': alivePage() } }), 'oak-owl'), false, 'the owl\'s home is the great oak');
  assert.equal(movedIn(ava({ pages: { 'oak-den': alivePage() } }), 'oak-den'), false, 'a home moves into nothing');
  assert.equal(movedIn(ava({ pages: { 'made-up-burrow': alivePage() } }), 'made-up-mole', SET), true);
});

test('rewards wait for today\'s chores, as preserve play does', () => {
  const s = emptyState();
  const kid = { id: 'kid_ava', name: 'Ava', tasks: defaultTasks(), startDate: addDays(DAY, -30) };
  s.kids.push(kid);
  assert.equal(rewardsOpen(s, kid, DAY).open, false);
  assert.deepEqual(rewardsOpen(s, kid, DAY), preserveOpen(s, kid, DAY));
  s.log[DAY] = { kid_ava: { tasks: Object.fromEntries(kid.tasks.filter((t) => t.period !== 'exercise').map((t) => [t.id, { status: 'done', by: 'parent' }])) } };
  assert.equal(rewardsOpen(s, kid, DAY).open, true);
});

// ---------- sync ----------

/** Applies a kid document's update fields the way Firestore does (a field path sets or deletes just that field). */
function applyFields(doc, fields) {
  const out = structuredClone(doc);
  for (const [path, v] of fields) {
    let at = out;
    for (const k of path.slice(0, -1)) at = (at[k] = at[k] && typeof at[k] === 'object' ? at[k] : {});
    if (v === DELETE) delete at[path.at(-1)];
    else at[path.at(-1)] = structuredClone(v);
  }
  return out;
}
const docs = (kid) => splitState(migrate({ kids: [{ id: 'k1', name: 'Ava', tasks: [], buddy: { species: 'fox', outfit: {} }, ...kid }], log: {} }));
const fieldsOf = (before, after) => planWrites(diffDocs(before, after), before, after).find((w) => w.path === 'kids/k1')?.fields || [];

test('store: wishes, hearts, gifts, decorations, finds and friendship reach the cloud as fields of their own', () => {
  const [d1, d2] = days(2);
  const before = docs({ craft: { pages: { 'oak-fox': alivePage(d1) } } });
  const tablet = structuredClone(before);
  const kid = tablet.kids.k1;
  startWishes(kid, d1, ['oak-fox']);
  [0, 1, 2].forEach((i) => grantWish(kid, d1, i));
  takeFind(kid, d1);
  let sent = fieldsOf(before, tablet);
  let paths = sent.map(([p]) => p.join('.'));
  assert.ok(paths.includes('craft.wishes.list') && paths.includes('craft.wishes.d') && paths.includes('craft.hearts') && paths.includes('craft.findDay'));
  assert.ok(paths.includes('craft.pages.oak-fox') && paths.some((p) => p.startsWith('craft.finds.')));
  assert.ok(!paths.includes('craft') && !paths.includes('craft.pages') && !paths.includes('craft.finds'), 'never a whole map');
  let server = applyFields(before.kids.k1, sent);
  assert.deepEqual(server.craft, kid.craft);

  // day two: the row fills, a gift comes; then it is opened on a spot
  const day1 = docs({ craft: structuredClone(server.craft) });
  const t2 = structuredClone(day1);
  const k2 = t2.kids.k1;
  startWishes(k2, d2, ['oak-fox']);
  [0, 1].forEach((i) => grantWish(k2, d2, i));
  assert.ok(k2.craft.gift);
  sent = fieldsOf(day1, t2);
  paths = sent.map(([p]) => p.join('.'));
  assert.ok(paths.includes('craft.gift.id') && paths.includes('craft.gift.from'), 'the gift\'s fields');
  server = applyFields(server, sent);
  assert.deepEqual(server.craft, k2.craft);

  const day2 = docs({ craft: structuredClone(server.craft) });
  const t3 = structuredClone(day2);
  const k3 = t3.kids.k1;
  const g = k3.craft.gift;
  openGift(k3, d2, freeSpots(k3, g.id)[0].id);
  sent = fieldsOf(day2, t3);
  const byPath = Object.fromEntries(sent.map(([p, v]) => [p.join('.'), v]));
  assert.equal(byPath['craft.gift'], DELETE, 'the opened gift goes as a delete');
  assert.deepEqual(byPath[`craft.decor.${g.id}`], k3.craft.decor[g.id], 'the decoration as its own field');
  assert.equal(byPath['craft.gifts'], 1);
  server = applyFields(server, sent);
  assert.deepEqual(server.craft, k3.craft);
  assert.ok(!('gift' in server.craft));
});

test('trick buttons\' words: each act its word, a page\'s own where the usual one is odd (a heron pecks)', async () => {
  const { trickWord, tricksOf, TRICK_WORDS } = await import('../js/preservelife.js');
  const { PAGES } = await import('../js/craftpages.js');
  assert.deepEqual(tricksOf('oak-heron', 'walk').map((a) => trickWord('oak-heron', a)), ['Preen', 'Peck', 'Shake']);
  assert.equal(trickWord('oak-fox', 'sniff'), 'Sniff'); assert.equal(trickWord('oak-frog', 'flycatch'), 'Catch a fly'); assert.equal(trickWord('oak-fox', 'wiggle'), 'wiggle');
  for (const t of PAGES.filter((p) => p.kind === 'animal' && p.zone === 'oak')) {
    const words = tricksOf(t.id, t.moves).map((a) => trickWord(t.id, a));
    assert.equal(new Set(words).size, 3, `${t.id}: three different words`);
    for (const a of tricksOf(t.id, t.moves)) assert.ok(TRICK_WORDS[a], `${t.id}: ${a} has a word`);
  }
});
