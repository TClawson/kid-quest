// The nature preserve behind the Craft House (js/craftpreserve.js): who lives in Oak Hollow and
// where each stands (castOf), the homes (colored, a ghost, or nothing yet), bedtime (owls stay
// up), the brains' seeds, the panel's contract (js/preserveart.js HOLLOW) and its night tint,
// the "who lives here" strip and hint line (js/preservestrip.js) and the visitor of the day
// (js/preservevisitor.js). Pure, no DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { castOf, bedtime, sleeps, brainSeed, EMPTY_LINE } from '../js/craftpreserve.js';
import { HOLLOW, paintHollow, hollowPixels, nightTint, NIGHT_BLUE } from '../js/preserveart.js';
import { stripOf, hintOf, HINTS, tileLine } from '../js/preservestrip.js';
import { visitorOf, butterflyAt, AWAY } from '../js/preservevisitor.js';
import { PAGES } from '../js/craftpages.js';
import { HOME_LONG, LIVE_LONG } from '../js/craftrules.js';

const alive = (...ids) => ({ id: 'kid_ava', name: 'Ava', craft: { pages: Object.fromEntries(ids.map((id) => [id, { f: '2026-12-16', a: 1, d: '2026-12-16' }])) } });
const page = (id, o) => ({ id, n: 900, name: id, kind: 'animal', zone: 'oak', fact: '', parts: [], ...o });
const H = HOLLOW;
const inGround = (y) => y >= H.ground[0] && y <= H.ground[1];
// Denver is 7 hours behind UTC in December
const denver = (day, hm) => new Date(`${day}T${hm}:00-07:00`);

test('the stand-in panel keeps the contract: every key, numbers in the panel', () => {
  for (const k of ['W', 'H', 'ground', 'walk', 'homes', 'signs', 'perch', 'pond']) assert.ok(k in HOLLOW, k);
  assert.ok(Number.isInteger(H.W) && Number.isInteger(H.H));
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

test('a walker stands beside its home, clear of it, and roams about 60 pixels round it, inside the walk', () => {
  const { animals } = castOf(alive('oak-fox'));
  assert.equal(animals.length, 1);
  const [fox] = animals; const den = H.homes.find((h) => h.id === 'oak-den');
  assert.deepEqual([fox.id, fox.moves, fox.spot, fox.lane, fox.travels], ['oak-fox', 'walk', 'oak-den', 0, true]);
  assert.ok(fox.x - den.x >= HOME_LONG / 2 + 8 && fox.x - den.x <= HOME_LONG, 'beside its home, not on it');
  assert.ok(fox.y > den.y && fox.y - den.y <= 10 && inGround(fox.y), 'a little in front of the plot, on the ground');
  assert.ok(fox.x + fox.room[0] >= H.walk[0] && fox.x + fox.room[1] <= H.walk[1], 'inside the walk');
  assert.ok(fox.room[1] - fox.room[0] >= 100 && fox.room[1] <= 60 && fox.room[0] >= -60, `about 60 either way (${fox.room})`);
});

test('a hopper sits on the pond\'s near bank and roams along it; a percher stands on the stump', () => {
  const { animals } = castOf(alive('oak-frog', 'oak-owl'));
  const frog = animals.find((a) => a.id === 'oak-frog'); const owl = animals.find((a) => a.id === 'oak-owl');
  assert.deepEqual([frog.moves, frog.spot, frog.y, frog.travels], ['hop', 'pond', H.pond.feet, true]);
  assert.ok(frog.y >= H.pond.y + 3 && frog.y <= H.pond.y + 6, `on the mud a few rows in front of the water (${frog.y})`);
  assert.ok(inGround(frog.y) && frog.y < H.H, 'inside the walk and the panel');
  assert.ok(frog.x >= H.pond.x0 && frog.x <= H.pond.x1);
  assert.deepEqual([frog.x + frog.room[0], frog.x + frog.room[1]], [H.pond.x0, H.pond.x1]);
  assert.deepEqual([owl.moves, owl.spot, owl.x, owl.y, owl.travels], ['perch', 'perch', H.perch.x, H.perch.y, false]);
  assert.deepEqual(owl.room, [0, 0]);
});

test('an unknown way of moving walks in the front lane', () => {
  const odd = page('oak-mole', { moves: 'dig', home: 'oak-den' });
  const [mole] = castOf(alive('oak-mole'), [odd]).animals;
  assert.deepEqual([mole.moves, mole.spot, mole.travels], ['walk', 'front', true]);
  assert.ok(mole.y >= H.ground[1] - 6 && inGround(mole.y), 'at the front of the ground');
  assert.deepEqual([mole.x + mole.room[0], mole.x + mole.room[1]], H.walk);
});

test('two animals of one spot are not on top of each other', () => {
  const pages = [
    page('a-fox', { moves: 'walk', home: 'oak-den' }), page('b-fox', { moves: 'walk', home: 'oak-den' }),
    page('a-frog', { moves: 'hop', home: 'oak-pond' }), page('b-frog', { moves: 'hop', home: 'oak-pond' }),
    page('a-owl', { moves: 'perch', home: 'oak-tree' }), page('b-owl', { moves: 'perch', home: 'oak-tree' }),
  ];
  const { animals } = castOf(alive(...pages.map((p) => p.id)), pages);
  for (const kind of ['fox', 'frog', 'owl']) {
    const [a, b] = ['a', 'b'].map((w) => animals.find((x) => x.id === `${w}-${kind}`));
    assert.equal(a.spot, b.spot); assert.deepEqual([a.lane, b.lane], [0, 1]);
    assert.ok(Math.abs(a.x - b.x) >= 20 || Math.abs(a.y - b.y) >= 4, `${kind}: apart (${a.x},${a.y} and ${b.x},${b.y})`);
    assert.ok(inGround(b.y) || b.y === H.perch.y);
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

test('homes: colored when alive here, a ghost when not, nothing with no page yet', () => {
  const look = (cast) => Object.fromEntries(cast.homes.map((h) => [h.id, h.look]));
  assert.deepEqual(look(castOf(alive())), { 'oak-den': 'ghost' }, 'only the den has a page: its ghost');
  assert.deepEqual(look(castOf(alive('oak-den'))), { 'oak-den': 'color' });
  assert.deepEqual(look(castOf(alive('oak-den'), PAGES, () => false)), { 'oak-den': 'ghost' }, 'alive on another tablet: a ghost here');
  const den = castOf(alive('oak-den')).homes[0]; const plot = H.homes[0];
  assert.deepEqual([den.x, den.y], [plot.x, plot.y], 'on its plot');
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
  assert.equal(sleeps('walk', denver(day, '21:00')), true);
  assert.equal(sleeps('hop', denver(day, '21:00')), true);
  assert.equal(sleeps('perch', denver(day, '21:00')), false, 'the owl is a night bird');
  assert.equal(sleeps('walk', denver(day, '19:59')), false);
});

test('a brain\'s seed: the same for the same kid, page and salt; another visit, other dice', () => {
  assert.equal(brainSeed('kid_ava', 'oak-fox', 5), brainSeed('kid_ava', 'oak-fox', 5));
  assert.notEqual(brainSeed('kid_ava', 'oak-fox', 5), brainSeed('kid_ava', 'oak-fox', 6));
  assert.notEqual(brainSeed('kid_ava', 'oak-fox', 5), brainSeed('kid_ben', 'oak-fox', 5));
  assert.ok(brainSeed('kid_ava', 'oak-owl') >= 1);
});

test('the stump is wide enough to stand on: its top about 30 pixels, the owl in its middle', () => {
  assert.ok(H.perch.w >= 28 && H.perch.w <= 32, `perch.w ${H.perch.w}`);
  const [owl] = castOf(alive('oak-owl')).animals;
  assert.deepEqual([owl.x, owl.y], [H.perch.x, H.perch.y]);
  const px = hollowPixels(false).back; let wood = 0;   // the stump's top: wood and bark (red over green), a little moss at its rim
  for (let x = H.perch.x - H.perch.w / 2; x < H.perch.x + H.perch.w / 2; x += 1) { const i = 4 * (H.perch.y * H.W + x); if (px[i] > px[i + 1]) wood += 1; }
  assert.ok(wood >= H.perch.w * 0.7, `the perch's width is stump (${wood} of ${H.perch.w})`);
});

test('who lives here: one tile a page in page-number order, the alive count and line', () => {
  const s = stripOf(alive('oak-fox', 'oak-owl', 'oak-frog'));
  assert.deepEqual(s.tiles.map((t) => t.id), ['oak-den', 'oak-fox', 'oak-owl', 'oak-frog']);
  assert.deepEqual(s.tiles.map((t) => t.alive), [false, true, true, true]);
  assert.equal(s.alive, 3); assert.equal(s.line, '3 of 4 alive in Oak Hollow');
  const away = stripOf(alive('oak-fox', 'oak-owl'), PAGES, (id) => id !== 'oak-owl');
  assert.equal(away.line, '1 of 4 alive in Oak Hollow', 'alive on another tablet is not alive here');
  assert.deepEqual(away.tiles.find((t) => t.id === 'oak-owl'), { id: 'oak-owl', kind: 'animal', alive: false, away: true });
  assert.equal(stripOf({ id: 'kid_ben', name: 'Ben' }).line, '0 of 4 alive in Oak Hollow');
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
