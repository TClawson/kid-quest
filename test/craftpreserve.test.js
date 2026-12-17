// The nature preserve behind the Craft House (js/craftpreserve.js): who lives in Oak Hollow and
// where each stands (castOf), the homes (colored, a ghost, or nothing yet), bedtime (owls stay
// up), the brains' seeds, the panel's contract (js/preserveart.js HOLLOW) and its night tint,
// the "who lives here" strip and hint line (js/preservestrip.js) and the visitor of the day
// (js/preservevisitor.js). Pure, no DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { castOf, bedtime, sleeps, brainSeed, EMPTY_LINE, NIGHT_AWAKE } from '../js/craftpreserve.js';
import { HOLLOW, paintHollow, hollowPixels, nightTint, NIGHT_BLUE } from '../js/preserveart.js';
import { stripOf, hintOf, HINTS, tileLine } from '../js/preservestrip.js';
import { visitorOf, butterflyAt, AWAY } from '../js/preservevisitor.js';
import { PAGES } from '../js/craftpages.js';
import { HOME_LONG, LIVE_LONG, SIZE_LONG, PAGE_LONG, hollowLong } from '../js/craftrules.js';
import { partMasks, spriteFrame } from '../js/craftpage.js';
import { doorOpening } from '../js/preservehome.js';

const alive = (...ids) => ({ id: 'kid_ava', name: 'Ava', craft: { pages: Object.fromEntries(ids.map((id) => [id, { f: '2026-12-16', a: 1, d: '2026-12-16' }])) } });
const page = (id, o) => ({ id, n: 900, name: id, kind: 'animal', zone: 'oak', fact: '', parts: [], ...o });
const H = HOLLOW;
const inGround = (y) => y >= H.ground[0] && y <= H.ground[1];
// Denver is 7 hours behind UTC in December
const denver = (day, hm) => new Date(`${day}T${hm}:00-07:00`);

test('the stand-in panel keeps the contract: every key, numbers in the panel', () => {
  for (const k of ['W', 'H', 'view', 'ground', 'walk', 'homes', 'signs', 'perch', 'pond']) assert.ok(k in HOLLOW, k);
  assert.ok(Number.isInteger(H.W) && Number.isInteger(H.H));
  assert.ok(H.view > 0 && H.view * 2 <= H.W, 'a tablet shows about half the panel at once');
  assert.equal(H.ground.length, 2); assert.ok(H.ground[0] < H.ground[1] && H.ground[1] <= H.H);
  assert.equal(H.walk.length, 2); assert.ok(H.walk[0] >= 0 && H.walk[1] <= H.W);
  assert.deepEqual(H.homes.map((h) => h.id), ['oak-den', 'oak-tree', 'oak-thicket', 'oak-pond']);
  for (const h of H.homes) { assert.ok(Number.isFinite(h.x) && Number.isFinite(h.y), h.id); assert.ok(H.signs[h.id], `${h.id} has a sign`); }
  for (const s of Object.values(H.signs)) assert.ok(Number.isFinite(s.x) && Number.isFinite(s.y));
  for (const k of ['x', 'y', 'w']) assert.ok(Number.isFinite(H.perch[k]), `perch.${k}`);
  for (const k of ['x0', 'x1', 'y', 'feet']) assert.ok(Number.isFinite(H.pond[k]), `pond.${k}`);
  assert.equal(typeof paintHollow, 'function');
  assert.ok(HOME_LONG > LIVE_LONG, 'a home is bigger than its animal');
});

const OAK = PAGES.filter((p) => p.zone === 'oak').sort((a, b) => a.n - b.n);
const ALL = OAK.map((p) => p.id);
const STARTERS = ['oak-den', 'oak-fox', 'oak-tree', 'oak-owl', 'oak-pond', 'oak-frog'];
const pageOf = (id) => PAGES.find((p) => p.id === id);
const boxOf = (a) => [a.x - a.w / 2, a.y - a.h, a.x + a.w / 2, a.y];
const overlap = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const water = (a) => a.y >= H.ground[0] && a.y < H.pond.y && a.x + a.w / 3 > H.pond.x0 - 12 && a.x - a.w / 3 < H.pond.x1 + 16;
/** The kid's pages in many mixes: page order and back, all but one, the starters and one more, and seeded handfuls. */
function mixes() {
  const out = [];
  for (let k = 0; k <= ALL.length; k += 1) out.push(ALL.slice(0, k), ALL.slice(ALL.length - k));
  for (const id of ALL) out.push(ALL.filter((x) => x !== id), [...new Set([...STARTERS, id])]);
  let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 150; k += 1) out.push(ALL.filter(() => r() < ((k % 3) + 1) / 4));
  return out;
}
/** What is wrong with a cast: an animal out of the panel or its walk, feet in the water, half hidden by one in front, on another's spot, in front of the sign of a home not colored yet. */
function faults(cast) {
  const bad = []; const colored = new Set(cast.homes.filter((h) => h.look === 'color').map((h) => h.id));
  for (const a of cast.animals) {
    const B = boxOf(a); const row = (q) => q.row ?? q.y;
    if (B[0] < 0 || B[2] > H.W || B[1] < 0 || B[3] > H.H) bad.push(`${a.id} out of the panel`);
    if (a.x + a.room[0] < H.walk[0] || a.x + a.room[1] > H.walk[1]) bad.push(`${a.id} roams out of the walk`);
    if (a.moves !== 'perch' && water(a)) bad.push(`${a.id} in the water`);
    if (a.moves !== 'perch' && a.y < H.pond.y && a.x + a.room[1] + a.w / 3 > H.pond.x0 - 12 && a.x < H.pond.x0) bad.push(`${a.id} roams into the water`);
    let hid = 0; for (const b of cast.animals) if (b !== a && row(b) > row(a)) hid += overlap(B, boxOf(b));
    if (hid > (a.w * a.h) / 2) bad.push(`${a.id} half hidden`);
    for (const b of cast.animals) if (b !== a && Math.abs(a.x - b.x) < 8 && Math.abs(a.y - b.y) < 6) bad.push(`${a.id} on ${b.id}'s spot`);
    for (const [id, sg] of Object.entries(H.signs)) if (!colored.has(id) && a.moves !== 'perch' && a.y >= sg.y && overlap(B, [sg.x - 7, sg.y - 19, sg.x + 7, sg.y - 10]) > 0) bad.push(`${a.id} hides the ${id} sign`);
  }
  return bad;
}

test('the sixteen: each at its Oak Hollow size, by its own home, apart, in the panel, out of the water', () => {
  const cast = castOf(alive(...ALL));
  assert.equal(cast.animals.length, 12); assert.deepEqual(cast.homes.map((h) => [h.id, h.look]), H.homes.map((h) => [h.id, 'color']));
  for (const a of cast.animals) {
    const t = pageOf(a.id); const f = spriteFrame(t, hollowLong(t));
    assert.deepEqual([a.w, a.h], [f.w, f.h], `${a.id}: its box at its size`);
    assert.equal(hollowLong(t), PAGE_LONG[t.id] ?? SIZE_LONG[t.size], `${a.id} is ${t.size}`);
    assert.ok(inGround(a.floor), `${a.id}: a ground row under it`);
    if (a.moves !== 'perch') { assert.equal(a.spot, t.home); assert.ok(Math.abs(a.x - H.homes.find((h) => h.id === t.home).x) <= 120, `${a.id} by its home (${a.x})`); assert.ok(inGround(a.y)); }
  }
  assert.deepEqual(faults(cast), []);
  const by = Object.fromEntries(cast.animals.map((a) => [a.id, a]));
  assert.deepEqual(['oak-cottontail', 'oak-squirrel', 'oak-frog'].map((id) => by[id].moves), ['hop', 'hop', 'hop']);
  assert.ok(by['oak-frog'].y > H.pond.y && by['oak-frog'].x > H.pond.x0 && by['oak-frog'].x < H.pond.x1, 'the frog on the pond\'s bank');
  assert.deepEqual([by['oak-owl'].perch, by['oak-owl'].x, by['oak-owl'].y], ['stump', H.perch.x + 8, H.perch.y], 'the owl on the stump');
  const tree = cast.homes.find((h) => h.id === 'oak-tree'); const thicket = cast.homes.find((h) => h.id === 'oak-thicket');
  assert.deepEqual([by['oak-robin'].perch, by['oak-robin'].x, by['oak-robin'].y], ['home', ...tree.perch], 'the robin on the great oak\'s branch');
  assert.deepEqual([by['oak-monarch'].perch, by['oak-monarch'].x, by['oak-monarch'].y], ['home', ...thicket.perch], 'the monarch on the thicket');
  for (const a of cast.animals) if (a.moves === 'perch') { assert.deepEqual(a.room, [0, 0]); assert.equal(a.travels, false); }
});

test('the sixteen out at once: boxes overlap by at most 15% of the smaller, a colored doorway at most a quarter covered, nobody in front of the stump top', () => {
  const cast = castOf(alive(...ALL)); const row = (q) => q.row ?? q.y;
  for (const [i, a] of cast.animals.entries()) {
    for (const b of cast.animals.slice(i + 1)) {
      const o = overlap(boxOf(a), boxOf(b)); const least = Math.min(a.w * a.h, b.w * b.h);
      assert.ok(o <= 0.15 * least, `${a.id} and ${b.id} overlap by ${Math.round((100 * o) / least)}% of the smaller`);
    }
  }
  for (const h of cast.homes.filter((x) => x.look === 'color' && x.door)) {
    // the doorway: its opening when the page has one (doorOpening, in the frame homeGeom places), else the door's width and 24 rows over its floor
    const t = pageOf(h.id); const k = partMasks(t, HOME_LONG); const o = doorOpening(t, HOME_LONG, true);
    const dx = h.door[0] - Math.round(k.door[0]); const dy = h.door[1] - Math.round(k.door[1]);
    const door = o ? [o.x0 + dx, o.y0 + dy, o.x0 + o.w + dx, o.y0 + o.h + dy] : [h.door[0] - h.door[2] / 2, h.door[1] - 24, h.door[0] + h.door[2] / 2, h.door[1]];
    const all = (door[2] - door[0]) * (door[3] - door[1]);
    for (const a of cast.animals) if (row(a) > h.y) assert.ok(overlap(boxOf(a), door) <= 0.25 * all, `${a.id} covers ${Math.round((100 * overlap(boxOf(a), door)) / all)}% of the ${h.id} doorway`);
  }
  const top = [H.perch.x - 21, H.perch.y - 4, H.perch.x + 22, H.perch.y + 4]; const foot = H.perch.y + 23;   // the stump's flat top, and its foot row
  for (const a of cast.animals) if (a.perch !== 'stump' && row(a) >= foot) assert.equal(overlap(boxOf(a), top), 0, `${a.id} in front of the stump top`);
  const by = Object.fromEntries(cast.animals.map((a) => [a.id, a])); const pond = cast.homes.find((h) => h.id === 'oak-pond');
  assert.ok(by['oak-heron'].x < pond.door[0] && by['oak-frog'].x > pond.door[0], 'the heron left of the pond\'s doorway, the frog right of it');
});

test('in every mix of pages each animal stands apart, in view, out of the water and off the signs still to grow', () => {
  for (const ids of mixes()) {
    const cast = castOf(alive(...ids));
    assert.deepEqual(faults(cast), [], ids.join(' '));
    for (const a of cast.animals) {
      const t = pageOf(a.id);
      if (a.moves === 'hop' && t.home === 'oak-pond') assert.ok(a.y >= H.pond.y + 3 && a.x >= H.pond.x0 && a.x <= H.pond.x1, `${a.id} on the pond's bank`);
      else if (a.moves !== 'perch') assert.ok(Math.abs(a.x - H.homes.find((h) => h.id === t.home).x) <= 160, `${a.id} near its home (${a.x})`);
    }
  }
});

test('perchers: a small bird on its home\'s perch, on the colored home or on its ghost; a bigger one on the stump', () => {
  const ghost = castOf(alive('oak-robin', 'oak-monarch', 'oak-owl'));
  const by = Object.fromEntries(ghost.animals.map((a) => [a.id, a]));
  for (const [id, home] of [['oak-robin', 'oak-tree'], ['oak-monarch', 'oak-thicket']]) {
    const g = ghost.homes.find((h) => h.id === home);
    assert.equal(g.look, 'ghost', `${home} is a ghost`);
    assert.deepEqual([by[id].perch, by[id].x, by[id].y], ['home', ...g.perch], `${id} on the ${home} ghost's perch`);
    assert.ok(by[id].row > g.y, `${id} drawn after the ghost it stands on`);
  }
  const lost = castOf(alive('a-robin'), [page('a-robin', { moves: 'perch', size: 's', home: 'oak-den' })]).animals[0];
  assert.deepEqual([lost.perch, lost.x, lost.y], ['sign', H.signs['oak-den'].x, H.signs['oak-den'].y - 20], 'a home with no perch: the top of its sign post');
  assert.equal(by['oak-owl'].perch, 'stump');
  for (const t of OAK.filter((p) => p.kind === 'home' && p.perch)) {
    const m = partMasks(t, HOME_LONG); assert.ok(m.perch && m.owner[Math.round(m.perch[1] + 1) * m.w + Math.round(m.perch[0])], `${t.id}: its perch stands on its picture`);
  }
  const two = castOf(alive('a-owl', 'b-owl'), [page('a-owl', { moves: 'perch', size: 'm', home: 'oak-tree' }), page('b-owl', { moves: 'perch', size: 'm', home: 'oak-tree' })]).animals;
  assert.equal(two[0].y, H.perch.y); assert.ok(inGround(two[1].y) && Math.abs(two[1].x - two[0].x) >= 20, 'the stump holds one: the next stands beside it');
});

test('an unknown way of moving walks; animals of a made-up home keep in the walk', () => {
  const odd = page('oak-mole', { moves: 'dig', home: 'oak-den' });
  const [mole] = castOf(alive('oak-mole'), [odd]).animals;
  assert.deepEqual([mole.moves, mole.spot, mole.travels], ['walk', 'oak-den', true]);
  assert.ok(inGround(mole.y)); assert.ok(mole.x + mole.room[0] >= H.walk[0] && mole.x + mole.room[1] <= H.walk[1]);
  const lost = castOf(alive('x-mole'), [page('x-mole', { moves: 'walk', home: 'nowhere' })]).animals[0];
  assert.equal(lost.spot, 'front'); assert.ok(inGround(lost.y));
});

test('two made-up animals of one home are not on top of each other', () => {
  const pages = [
    page('a-fox', { moves: 'walk', home: 'oak-den' }), page('b-fox', { moves: 'walk', home: 'oak-den' }),
    page('a-frog', { moves: 'hop', home: 'oak-pond' }), page('b-frog', { moves: 'hop', home: 'oak-pond' }),
  ];
  const { animals } = castOf(alive(...pages.map((p) => p.id)), pages);
  for (const kind of ['fox', 'frog']) {
    const [a, b] = ['a', 'b'].map((w) => animals.find((x) => x.id === `${w}-${kind}`));
    assert.equal(a.spot, b.spot); assert.deepEqual([a.lane, b.lane], [0, 1]);
    assert.ok(Math.abs(a.x - b.x) >= 20 || Math.abs(a.y - b.y) >= 4, `${kind}: apart (${a.x},${a.y} and ${b.x},${b.y})`);
  }
});

test('bedtime beds: one animal of each colored home in its doorway (the fox in the den), the rest beside it, birds on their perches, the owl awake', () => {
  const beds = (ids) => Object.fromEntries(castOf(alive(...ids)).animals.map((a) => [a.id, a.bed]));
  const all = beds(ALL);
  assert.deepEqual(Object.entries(all).filter(([, b]) => b === 'door').map(([id]) => id).sort(), ['oak-deer', 'oak-fox', 'oak-heron', 'oak-squirrel']);
  assert.equal(all['oak-owl'], null); assert.deepEqual([all['oak-robin'], all['oak-monarch']], ['perch', 'perch']);
  for (const id of ['oak-cottontail', 'oak-chipmunk', 'oak-raccoon', 'oak-bear', 'oak-frog']) assert.equal(all[id], 'spot', id);
  for (const ids of mixes()) {
    const cast = castOf(alive(...ids)); const b = Object.fromEntries(cast.animals.map((a) => [a.id, a.bed]));
    for (const h of cast.homes) {
      const n = cast.animals.filter((a) => a.bed === 'door' && pageOf(a.id).home === h.id).length;
      const can = cast.animals.some((a) => pageOf(a.id).home === h.id && a.moves !== 'perch');
      assert.equal(n, h.look === 'color' && can ? 1 : 0, `${h.id} (${h.look}): ${n} in its doorway | ${ids.join(' ')}`);
    }
    if (b['oak-fox'] && ids.includes('oak-den')) assert.equal(b['oak-fox'], 'door', `the fox sleeps in its den | ${ids.join(' ')}`);
  }
});

test('who lives here: alive for the kid and held on this device, zone oak only', () => {
  assert.deepEqual(castOf(alive()).animals, [], 'nobody alive');
  assert.deepEqual(castOf({ id: 'kid_ben', name: 'Ben' }).animals, [], 'a kid with no pages');
  assert.deepEqual(castOf(alive('oak-fox', 'oak-owl'), PAGES, (id) => id !== 'oak-owl').animals.map((a) => a.id), ['oak-fox'], 'the owl is alive on another tablet');
  const far = page('reef-crab', { zone: 'reef', moves: 'walk' });
  assert.deepEqual(castOf(alive('reef-crab'), [far]).animals, [], 'another zone');
  assert.match(EMPTY_LINE, /It will live here!$/);
});

test('homes: colored when alive here, a ghost when on the rack or an animal living here needs it, nothing else', () => {
  const look = (cast) => Object.fromEntries(cast.homes.map((h) => [h.id, h.look]));
  assert.deepEqual(look(castOf(alive())), { 'oak-den': 'ghost', 'oak-tree': 'ghost', 'oak-pond': 'ghost' }, 'a new kid: the starters\' homes are ghosts; the thicket is not on the rack');
  assert.deepEqual(look(castOf(alive('oak-den'))), { 'oak-den': 'color', 'oak-tree': 'ghost', 'oak-pond': 'ghost' });
  assert.equal(look(castOf(alive('oak-den'), PAGES, () => false))['oak-den'], 'ghost', 'alive on another tablet: a ghost here');
  assert.equal(look(castOf(alive('oak-deer')))['oak-thicket'], 'ghost', 'the deer lives here: its home shows as a ghost');
  assert.equal(look(castOf({ id: 'kid_ava', critterAlbum: { 'meadow-bear': { q: 'ok' } } }))['oak-thicket'], 'ghost', 'the bear is on the rack: so is the thicket');
  const den = castOf(alive('oak-den')).homes[0]; const plot = H.homes[0];
  assert.deepEqual([den.x, den.y], [plot.x, plot.y], 'on its plot');
  assert.ok(den.door && den.box[3] === plot.y && Math.abs((den.box[0] + den.box[2]) / 2 - plot.x) <= 1, 'its picture stands on the plot, its doorway known');
  assert.ok(!castOf(alive('oak-den')).animals.length, 'a home is not an animal');
});

test('bedtime: from 8 PM in Denver until sunrise; owls stay awake', () => {
  const day = '2026-12-16';
  assert.equal(bedtime(denver(day, '19:59')), false, '7:59 PM: awake (under the night sky)');
  assert.equal(bedtime(denver(day, '20:00')), true, '8:00 PM: bedtime');
  assert.equal(bedtime(denver(day, '23:30')), true);
  assert.equal(bedtime(denver('2026-12-17', '05:30')), true, 'before sunrise');
  assert.equal(bedtime(denver('2026-12-17', '08:00')), false, 'morning after sunrise');
  assert.equal(bedtime(denver(day, '13:00')), false);
  assert.equal(sleeps('oak-fox', denver(day, '21:00')), true);
  assert.equal(sleeps('oak-frog', denver(day, '21:00')), true);
  assert.equal(sleeps('oak-robin', denver(day, '21:00')), true, 'a robin sleeps on its perch');
  assert.equal(sleeps('oak-owl', denver(day, '21:00')), false, 'the owl is a night bird');
  assert.deepEqual(NIGHT_AWAKE, ['oak-owl']);
  assert.equal(sleeps('oak-fox', denver(day, '19:59')), false);
});

test('a brain\'s seed: the same for the same kid, page and salt; another visit, other dice', () => {
  assert.equal(brainSeed('kid_ava', 'oak-fox', 5), brainSeed('kid_ava', 'oak-fox', 5));
  assert.notEqual(brainSeed('kid_ava', 'oak-fox', 5), brainSeed('kid_ava', 'oak-fox', 6));
  assert.notEqual(brainSeed('kid_ava', 'oak-fox', 5), brainSeed('kid_ben', 'oak-fox', 5));
  assert.ok(brainSeed('kid_ava', 'oak-owl') >= 1);
});

test('the stump is wide enough to stand on: its top about 30 pixels, the owl on it', () => {
  assert.ok(H.perch.w >= 28 && H.perch.w <= 32, `perch.w ${H.perch.w}`);
  const [owl] = castOf(alive('oak-owl')).animals;
  assert.deepEqual([owl.x, owl.y], [H.perch.x + 8, H.perch.y], 'a little right of its middle, clear of a robin on the branch');
  assert.ok(Math.abs(owl.x - H.perch.x) + owl.w / 2 <= H.perch.w / 2 + owl.w / 2);
  const px = hollowPixels(false).back; let wood = 0;   // the stump's top: wood and bark (red over green), a little moss at its rim
  for (let x = H.perch.x - H.perch.w / 2; x < H.perch.x + H.perch.w / 2; x += 1) { const i = 4 * (H.perch.y * H.W + x); if (px[i] > px[i + 1]) wood += 1; }
  assert.ok(wood >= H.perch.w * 0.7, `the perch's width is stump (${wood} of ${H.perch.w})`);
});

test('who lives here: one tile a page in page-number order, the alive count and line', () => {
  const s = stripOf(alive('oak-fox', 'oak-owl', 'oak-frog'));
  assert.deepEqual(s.tiles.map((t) => t.id), OAK.map((p) => p.id));
  assert.deepEqual(s.tiles.filter((t) => t.alive).map((t) => t.id), ['oak-fox', 'oak-owl', 'oak-frog']);
  assert.equal(s.alive, 3); assert.equal(s.line, '3 of 16 alive in Oak Hollow');
  const away = stripOf(alive('oak-fox', 'oak-owl'), PAGES, (id) => id !== 'oak-owl');
  assert.equal(away.line, '1 of 16 alive in Oak Hollow', 'alive on another tablet is not alive here');
  assert.deepEqual(away.tiles.find((t) => t.id === 'oak-owl'), { id: 'oak-owl', kind: 'animal', alive: false, away: true });
  assert.equal(stripOf({ id: 'kid_ben', name: 'Ben' }).line, '0 of 16 alive in Oak Hollow');
  assert.equal(tileLine('oak-owl', false), 'Color the owl page, then bring it to life at the camera.');
  assert.equal(tileLine('oak-den', false), 'Color the den page, then bring it to life at the camera.');
  assert.match(tileLine('oak-owl', true), /another tablet/);
});

test('the hint line is picked by the state', () => {
  assert.equal(hintOf({}), HINTS.den, 'nobody, no den: color the den');
  assert.equal(hintOf({ den: true }), '', 'nobody but the den: only the empty line');
  assert.equal(hintOf({ animals: 2, perch: 1 }), HINTS.owl, 'by day with the owl: come back after dark');
  assert.equal(hintOf({ animals: 2, perch: 1, night: true }), HINTS.tap, 'after dark: tap');
  assert.equal(hintOf({ animals: 1 }), HINTS.tap, 'by day, no owl: tap');
  assert.equal(hintOf({ animals: 3, perch: 1, bed: true, night: true }), HINTS.bed, 'bedtime');
  assert.equal(hintOf({ animals: 1, perch: 1, bed: true, night: true }), HINTS.tap, 'only the owl, awake at bedtime');
  assert.equal(hintOf({ animals: 2, perch: 1, visit: true }), HINTS.tap, 'visiting by day: no "come back after dark" for someone else\'s preserve');
  assert.equal(hintOf({ visit: true }), '', 'visiting a preserve with nobody: no "color the den"');
  assert.equal(hintOf({ animals: 2, perch: 1, bed: true, night: true, visit: true }), HINTS.bed, 'visiting at bedtime');
  assert.equal(HINTS.bed, 'Shh, they are sleeping. Tap softly to see a card.');
});

test('the visitor of the day: the same for a kid all day, another the next day', () => {
  const a = visitorOf('kid_ava', '2026-12-16');
  assert.deepEqual(visitorOf('kid_ava', '2026-12-16'), a);
  assert.notDeepEqual(visitorOf('kid_ava', '2026-12-17'), a);
  assert.notDeepEqual(visitorOf('kid_ben', '2026-12-16'), a);
  const days = Array.from({ length: 20 }, (_, i) => visitorOf('kid_ava', `2026-12-${String(i + 1).padStart(2, '0')}`));
  assert.ok(new Set(days.map((v) => v.wing[0])).size >= 3 && new Set(days.map((v) => v.rest.join())).size >= 3, 'its colors and resting place change from day to day');
  for (const v of days) {
    assert.ok(H.homes.some((h) => h.id === v.plot));
    const [x, y] = butterflyAt(v, 12.3);
    assert.ok(x >= 0 && x < H.W && y > 0 && y < H.ground[0], 'it flutters over the meadow, in the panel');
  }
  const shoo = { at: 10, from: [200, 120] };
  assert.equal(butterflyAt(a, 10 + AWAY - 1, shoo), null, 'shooed: away for a while');
  assert.deepEqual(butterflyAt(a, 10 + AWAY + 4, shoo), butterflyAt(a, 10 + AWAY + 4), 'then back');
});

test('at night a pixel leans toward the night\'s blue, alpha kept', () => {
  const d = nightTint(new Uint8ClampedArray([255, 255, 255, 255, 9, 9, 9, 0]), 0.18);
  assert.deepEqual([...d.slice(0, 4)], [255, 255, 255].map((v, i) => Math.round(v + (NIGHT_BLUE[i] - v) * 0.18)).concat(255));
  assert.deepEqual([...d.slice(4)], [9, 9, 9, 0], 'a clear pixel stays as it is');
});

test('the scene under each sign post is kept, to paint over the sign of a home that has grown', async () => {
  const { SIGN_BOX } = await import('../js/preserveart.js');
  for (const night of [false, true]) {
    const { back, owner, bare } = hollowPixels(night); let sign = 0; let differ = 0;
    for (const [id, s] of Object.entries(HOLLOW.signs)) {
      const b = bare[id]; assert.deepEqual([b.x, b.y, b.w, b.h], [s.x - SIGN_BOX.left, s.y - SIGN_BOX.up, SIGN_BOX.w, SIGN_BOX.h]);
      for (let v = 0; v < b.h; v += 1) for (let u = 0; u < b.w; u += 1) {
        const i = (b.y + v) * HOLLOW.W + b.x + u; const o = 4 * (v * b.w + u);
        if (owner[i] === 5) { sign += 1; if (back[4 * i] !== b.data[o] || back[4 * i + 1] !== b.data[o + 1] || back[4 * i + 2] !== b.data[o + 2]) differ += 1; }
        assert.equal(b.data[o + 3], 255, 'the patch is solid');
      }
    }
    assert.ok(sign > 4 * 150 && differ > 0.9 * sign, `the posts are not in it (${differ} of ${sign} post pixels differ)`);
  }
});

test('the fallen log lies in the open meadow before the pond, behind nobody\'s place with all sixteen out', () => {
  const cast = castOf(alive(...ALL)); const back = hollowPixels(false).back;
  const wood = (x, y) => { const i = 4 * (y * HOLLOW.W + x); return back[i] > back[i + 1] && back[i] > back[i + 2]; };
  let n = 0; for (let x = 724; x < 758; x += 1) if (wood(x, 138)) n += 1;
  assert.ok(n > 20, `the log's bark across 722..760 (${n})`);
  for (const a of cast.animals) if (a.y > 142 && a.moves !== 'perch') assert.ok(a.x + a.w / 2 <= 722 || a.x - a.w / 2 >= 760, `${a.id} stands clear of the log (${a.x - a.w / 2}..${a.x + a.w / 2})`);
});

test('the pinned heart row has a dark line round each heart, so empty hearts read over leaves', async () => {
  const { paintHearts, HEART_RING, HEART } = await import('../js/preservedecor.js');
  const plain = new Map(); const ringed = new Map();
  paintHearts((x, y, c) => plain.set(`${x},${y}`, c), [3, 3], 2);
  paintHearts((x, y, c) => ringed.set(`${x},${y}`, c), [3, 3], 2, { ring: true });
  assert.ok(HEART_RING.length >= 20, `a ring all round (${HEART_RING.length} pixels)`);
  for (let i = 0; i < 5; i += 1) for (const [u, v] of HEART_RING) { const k = `${3 + i * HEART.step + u},${3 + v}`; assert.ok(!plain.has(k) && /^#[0-3]/.test(ringed.get(k)), `heart ${i}: dark at ${k}`); }
  for (const [k, c] of plain) assert.equal(ringed.get(k), c, 'the hearts themselves unchanged');
});
