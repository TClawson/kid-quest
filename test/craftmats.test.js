// The workshop's materials (js/craftmats.js): what each game and map gives, the roll at the end of
// a game with its pity floor and daily cap, the rates over many games, the jars, and how the jars
// sync between two devices.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MATERIALS, matById, openMaterials, mapMaterial, gameMaterial, rollFind, findAfterGame, jar, jars, jarTotal,
  addMaterial, foundWords, FIND_CHANCE, PITY_AFTER, ROLLS_PER_DAY, GAME_MATERIAL, matIcon, useMaterial, swapTargets,
  SWAP_GIVE, STARTER_BAGS, starterDay, startStarter, bagLeft, bagTotal, chestMaterial, mapMaterials, claimWeek, claimedWeek,
  canGive, giveOut, giftEntry, receiveGift, recentGifts,
} from '../js/craftmats.js';
import { GAME_NAMES } from '../js/play.js';
import { ICON_NAMES } from '../js/iconart.js';
import { splitState, migrate, planWrites, diffDocs, AddTo, Increase, DELETE } from '../js/store.js';

/** A seeded random source (mulberry32), so the rates below are the same every run. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** A random source that answers the given numbers in turn. */
const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };

test('nine materials; only the two squads here now have map materials', () => {
  assert.equal(MATERIALS.length, 9);
  assert.deepEqual(MATERIALS.map((m) => m.id), ['wood', 'stone', 'clay', 'iron', 'ember', 'seaglass', 'starmetal', 'vine', 'prism']);
  assert.deepEqual(openMaterials().map((m) => m.id), ['wood', 'stone', 'clay', 'ember', 'starmetal', 'prism']);
  assert.equal(matById('starmetal').name, 'Star Metal');
  for (const m of MATERIALS) assert.ok(ICON_NAMES.includes(matIcon(m.id)), `${m.id} has an icon`);
});

test('each map gives its own material now only when its squad is here', () => {
  assert.equal(mapMaterial('bg-space'), 'starmetal');
  assert.equal(mapMaterial('bg-galaxy'), 'starmetal');
  assert.equal(mapMaterial('bg-volcano'), 'ember');
  assert.equal(mapMaterial('bg-sunset'), 'ember');
  for (const map of ['bg-meadow', 'bg-ocean', 'bg-castle', 'bg-rainforest', 'bg-fjord', 'bg-west', 'bg-rainbow', 'bg-nowhere']) {
    assert.equal(mapMaterial(map), null, `${map}: its squad comes later`);
  }
});

test('every game has its own everyday material', () => {
  for (const g of Object.keys(GAME_NAMES)) {
    assert.ok(['wood', 'stone', 'clay'].includes(GAME_MATERIAL[g]), `${g} gives an everyday material`);
  }
  assert.equal(gameMaterial('sledding'), 'wood');
  assert.equal(gameMaterial('dig'), 'stone');
  assert.equal(gameMaterial('fishing'), 'clay');
  assert.equal(gameMaterial('nonesuch'), 'clay');
});

test('a roll: nothing, the game\'s own, the map\'s, a Prism', () => {
  // 0.5 >= 1/3: nothing
  assert.equal(rollFind({ game: 'fishing', map: 'bg-space', rnd: seq(0.5) }), null);
  // found (0.1), no Prism (0.5), not the map's (0.9): the game's own
  assert.equal(rollFind({ game: 'fishing', map: 'bg-space', rnd: seq(0.1, 0.5, 0.9) }), 'clay');
  // found, no Prism, the map's (0.2 < 1/3)
  assert.equal(rollFind({ game: 'fishing', map: 'bg-space', rnd: seq(0.1, 0.5, 0.2) }), 'starmetal');
  // a map with no material now: always the game's own
  assert.equal(rollFind({ game: 'dig', map: 'bg-ocean', rnd: seq(0.1, 0.5, 0.0) }), 'stone');
  // the photo train gives the map's more often (0.5 < 2/3)
  assert.equal(rollFind({ game: 'train', map: 'bg-volcano', rnd: seq(0.1, 0.5, 0.5) }), 'ember');
  assert.equal(rollFind({ game: 'fishing', map: 'bg-volcano', rnd: seq(0.1, 0.5, 0.5) }), 'clay');
  // a Prism: under 1/20, or under 1/10 on the Rainbow map
  assert.equal(rollFind({ game: 'soccer', map: 'bg-space', rnd: seq(0.1, 0.04) }), 'prism');
  assert.equal(rollFind({ game: 'soccer', map: 'bg-space', rnd: seq(0.1, 0.07, 0.9) }), 'clay');
  assert.equal(rollFind({ game: 'soccer', map: 'bg-rainbow', rnd: seq(0.1, 0.07) }), 'prism');
});

test('after three games in a row with nothing, the next always finds something', () => {
  assert.equal(rollFind({ game: 'fishing', map: 'bg-meadow', dry: PITY_AFTER - 1, rnd: seq(0.99) }), null);
  assert.equal(rollFind({ game: 'fishing', map: 'bg-meadow', dry: PITY_AFTER, rnd: seq(0.99) }), 'clay');
  const kid = { id: 'k1' };
  const day = '2026-12-21';
  const never = () => 0.99;
  for (let i = 0; i < PITY_AFTER; i += 1) assert.equal(findAfterGame(kid, { game: 'fishing', map: 'bg-meadow', day, rnd: never }), null);
  assert.equal(kid.craft.dry, PITY_AFTER);
  assert.equal(findAfterGame(kid, { game: 'fishing', map: 'bg-meadow', day, rnd: never }), 'clay', 'the fourth game finds');
  assert.equal(kid.craft.dry, 0);
  assert.equal(jar(kid, 'clay'), 1);
  assert.deepEqual(kid.craft.last, { m: 'clay', d: day, g: 'fishing' });
});

test('only ten games a day roll, so a vacation day cannot be farmed', () => {
  const kid = {};
  const always = seq(0.1, 0.5); // found, not a Prism; the meadow has no material now: the game's own
  let found = 0;
  for (let i = 0; i < 40; i += 1) if (findAfterGame(kid, { game: 'sledding', map: 'bg-meadow', day: '2026-12-24', rnd: always })) found += 1;
  assert.equal(found, ROLLS_PER_DAY);
  assert.deepEqual(kid.craft.rolls, { d: '2026-12-24', n: ROLLS_PER_DAY });
  assert.equal(findAfterGame(kid, { game: 'sledding', map: 'bg-meadow', day: '2026-12-25', rnd: always }), 'wood', 'a new day rolls again');
  assert.equal(jar(kid, 'wood'), ROLLS_PER_DAY + 1);
});

test('over many games: about ten finds a week, a third from the map, a Prism every two weeks or so', () => {
  const rnd = seeded(20261220);
  const kid = {};
  const games = ['fishing', 'sledding', 'dig', 'soccer'];
  const weeks = 400;
  let finds = 0;
  for (let w = 0; w < weeks; w += 1) {
    // 4 games a day and 2 more on Saturday: 30 a week
    for (let g = 0; g < 30; g += 1) {
      const got = findAfterGame(kid, { game: games[g % 4], map: 'bg-space', day: `w${w}d${Math.floor(g / 4)}`, rnd });
      if (got) finds += 1;
    }
  }
  const perWeek = finds / weeks;
  // one in three, with the pity floor: about 12 of 30 (1 / (1 + 2/3 + 4/9 + 8/27))
  assert.ok(perWeek > 11 && perWeek < 13.5, `finds a week ${perWeek.toFixed(2)}`);
  assert.ok(FIND_CHANCE > 0.3 && FIND_CHANCE < 0.35);
  const j = jars(kid);
  const prismWeeks = weeks / j.prism;
  assert.ok(prismWeeks > 1.2 && prismWeeks < 2.2, `a Prism every ${prismWeeks.toFixed(2)} weeks`);
  const mapShare = j.starmetal / finds;
  assert.ok(mapShare > 0.28 && mapShare < 0.36, `map share ${mapShare.toFixed(3)}`);
  assert.equal(j.iron + j.seaglass + j.vine + j.ember, 0, 'nothing from squads not here (and not this map)');
  assert.equal(jarTotal(kid), finds);
});

test('the jars: got minus used, never below nothing; bad counts read as none', () => {
  const kid = { craft: { got: { clay: 5, ember: 2, wood: 'x' }, used: { clay: 3, ember: 4 } } };
  assert.equal(jar(kid, 'clay'), 2);
  assert.equal(jar(kid, 'ember'), 0);
  assert.equal(jar(kid, 'wood'), 0);
  assert.equal(jar({}, 'clay'), 0);
  assert.equal(addMaterial(kid, 'clay', 2), 4);
  assert.equal(kid.craft.got.clay, 7);
  assert.equal(addMaterial(kid, 'nonesuch'), 0, 'not a material');
  assert.equal(kid.craft.got.nonesuch, undefined);
  assert.equal(addMaterial({}, 'prism'), 1);
});

test('the found card names the material, the buddy and where it goes', () => {
  assert.deepEqual(foundWords('clay', 'Pip'), { title: 'Found: Clay!', line: 'Pip found a soft orange lump. It goes in your Clay jar at the Craft House workbench.' });
  assert.equal(foundWords('prism').title, 'A rare find: Prism!');
  assert.match(foundWords('starmetal').line, /^Your buddy found a silver hexagon\./);
});

// ---- sync: two devices fill one kid's jars ----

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
const mk = (kid) => splitState(migrate({ kids: [{ id: 'k1', name: 'Ed', tasks: [], buddy: { species: 'fox', outfit: {} }, ...kid }], log: {} }));
const fieldsOf = (before, after) => planWrites(diffDocs(before, after), before, after).find((w) => w.path === 'kids/k1')?.fields || [];

test('two devices adding to one jar at once both count', () => {
  const start = mk({ craft: { got: { clay: 2 }, guides: { 'pixel-buddy': { d: '2026-12-16' } } } });
  let server = structuredClone(start.kids.k1);
  const tablet = mk({ craft: { got: { clay: 3 }, guides: { 'pixel-buddy': { d: '2026-12-16' } } } });
  const sentT = fieldsOf(start, tablet);
  assert.deepEqual(sentT, [[['craft', 'got', 'clay'], new Increase(1)]], 'a find goes as an increase');
  server = applyFields(server, sentT);
  const phone = mk({ craft: { got: { clay: 3, ember: 1 }, guides: { 'pixel-buddy': { d: '2026-12-16' } } } });
  server = applyFields(server, fieldsOf(start, phone));
  assert.deepEqual(server.craft.got, { clay: 4, ember: 1 }, 'both finds are in the jar');
  assert.deepEqual(server.craft.guides, { 'pixel-buddy': { d: '2026-12-16' } }, 'nothing else changed');
});

test('a first find on a kid with no craft yet sends just that jar', () => {
  const start = mk({});
  const after = mk({ craft: { got: { wood: 1 }, rolls: { d: '2026-12-21', n: 1 }, dry: 0, last: { m: 'wood', d: '2026-12-21', g: 'sledding' } } });
  const sent = fieldsOf(start, after).map(([p]) => p.join('.')).sort();
  assert.deepEqual(sent, ['craft.dry', 'craft.got.wood', 'craft.last.d', 'craft.last.g', 'craft.last.m', 'craft.rolls.d', 'craft.rolls.n']);
});

test('a swap: three of one kind for one of another, never for a Prism', () => {
  assert.equal(SWAP_GIVE, 3);
  assert.deepEqual(swapTargets('clay'), ['wood', 'stone', 'ember', 'starmetal']);
  assert.deepEqual(swapTargets('prism'), ['wood', 'stone', 'clay', 'ember', 'starmetal']);
  const kid = { craft: { got: { clay: 4 } } };
  assert.equal(useMaterial(kid, 'clay', SWAP_GIVE), 1);
  addMaterial(kid, 'ember', 1);
  assert.deepEqual([jar(kid, 'clay'), jar(kid, 'ember'), jarTotal(kid)], [1, 1, 2]);
  assert.equal(useMaterial(kid, 'clay', 5), 0, 'never more than the jar holds');
  assert.deepEqual(kid.craft.used, { clay: 4 });
  assert.equal(useMaterial(kid, 'gold', 1), 0, 'not a material');
});

test('a swap on one device and a find on another both count', () => {
  const start = mk({ craft: { got: { clay: 4 } } });
  let server = structuredClone(start.kids.k1);
  const tablet = mk({ craft: { got: { clay: 4, ember: 1 }, used: { clay: 3 } } });
  server = applyFields(server, fieldsOf(start, tablet));
  const phone = mk({ craft: { got: { clay: 5 } } });
  server = applyFields(server, fieldsOf(start, phone));
  assert.deepEqual(server.craft, { got: { clay: 5, ember: 1 }, used: { clay: 3 } });
  assert.equal(jar(server, 'clay'), 2);
});

test('the starter week: every game finds, from a bag of exactly one squad, the first trooper first', () => {
  const kid = { id: 'k', craft: {} };
  const day = '2026-12-21';
  const next = (d, n) => { const t = new Date(`${d}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  assert.equal(starterDay(kid, day), 0);
  assert.ok(startStarter(kid, 'rangers', day));
  assert.ok(!startStarter(kid, 'ember', day), 'picked once');
  assert.deepEqual(bagLeft(kid), STARTER_BAGS.rangers);
  assert.equal(bagTotal(kid), 25);
  assert.equal(starterDay(kid, day), 1);
  assert.equal(starterDay(kid, next(day, 6)), 7);
  assert.equal(starterDay(kid, next(day, 7)), 0);
  // the first five: the rifleman, whatever the game and map, and never a miss
  const never = () => 0.99;
  const first = [];
  for (let i = 0; i < 5; i += 1) first.push(findAfterGame(kid, { game: 'sledding', map: 'bg-volcano', day, rnd: never }));
  assert.deepEqual(first, ['clay', 'starmetal', 'clay', 'starmetal', 'clay']);
  // the week empties the bag at most ten a day; nothing it doesn't hold
  let d = day;
  for (let i = 0; i < 6 && bagTotal(kid); i += 1) {
    d = next(d, 1);
    for (let g = 0; g < 6 && bagTotal(kid); g += 1) assert.ok(findAfterGame(kid, { game: 'dig', map: 'bg-meadow', day: d, rnd: seeded(i * 10 + g) }));
  }
  assert.equal(bagTotal(kid), 0, 'a full week empties the bag');
  assert.deepEqual(jars(kid), { wood: 2, stone: 2, clay: 10, iron: 0, ember: 0, seaglass: 0, starmetal: 11, vine: 0, prism: 0 });
});

test('after the starter week: the normal rate, still from the bag until it is empty', () => {
  const kid = { id: 'k', craft: { starter: { sq: 'ember', d: '2026-12-01' } } };
  const day = '2026-12-21';
  assert.equal(starterDay(kid, day), 0);
  assert.equal(findAfterGame(kid, { game: 'dig', map: 'bg-meadow', day, rnd: () => 0.9 }), null, 'a miss is a miss again');
  const got = findAfterGame(kid, { game: 'dig', map: 'bg-meadow', day, rnd: seq(0.1, 0.5) });
  assert.ok(Object.keys(STARTER_BAGS.ember).includes(got), `from the bag: ${got}`);
  assert.equal(findAfterGame(kid, { game: 'dig', map: 'bg-meadow', day, rnd: seq(0.1, 0.01) }), 'prism', 'a Prism stays a Prism');
  assert.equal(bagTotal(kid), 24);
});

test('a chest\'s material, and a chore week\'s pick once a week', () => {
  assert.equal(chestMaterial('wood', 'bg-space'), null);
  assert.equal(chestMaterial('silver', 'bg-space'), 'starmetal');
  assert.equal(chestMaterial('gold', 'bg-sunset'), 'ember');
  assert.deepEqual(mapMaterials(), ['ember', 'starmetal']);
  assert.equal(chestMaterial('gold', 'bg-meadow', () => 0.1), 'ember');
  assert.equal(chestMaterial('gold', 'bg-meadow', () => 0.9), 'starmetal');
  const kid = { craft: {} };
  assert.ok(!claimWeek(kid, '2026-12-14', 'prism'), 'never a Prism');
  assert.ok(!claimWeek(kid, '2026-12-14', 'clay'), 'a map material');
  assert.ok(claimWeek(kid, '2026-12-14', 'ember'));
  assert.ok(claimedWeek(kid, '2026-12-14'));
  assert.ok(!claimWeek(kid, '2026-12-14', 'starmetal'), 'once a week');
  assert.equal(jar(kid, 'ember'), 1);
});

test('a gift: one material a day to a brother or sister, and a note on theirs', () => {
  const ava = { id: 'a', craft: { got: { clay: 2, prism: 1 } } };
  const ben = { id: 'b', craft: {} };
  assert.ok(canGive(ava, '2026-12-21'));
  assert.ok(!giveOut(ava, 'ember', 'b', '2026-12-21'), 'not one she has');
  assert.ok(!giveOut(ava, 'clay', '', '2026-12-21'), 'to someone');
  assert.ok(giveOut(ava, 'clay', 'b', '2026-12-21'));
  assert.deepEqual(ava.craft.gave, { d: '2026-12-21', to: 'b', m: 'clay' });
  assert.equal(jar(ava, 'clay'), 1);
  assert.ok(!canGive(ava, '2026-12-21') && !giveOut(ava, 'clay', 'b', '2026-12-21'), 'one a day');
  assert.ok(receiveGift(ben, 'clay', 'g1', giftEntry('a', 'clay', '2026-12-21')));
  assert.ok(!receiveGift(ben, 'clay', 'g1', giftEntry('a', 'clay', '2026-12-21')), 'a gift lands once');
  assert.equal(jar(ben, 'clay'), 1);
  assert.ok(canGive(ava, '2026-12-22') && giveOut(ava, 'prism', 'b', '2026-12-22'), 'the next day, even a Prism');
  receiveGift(ben, 'prism', 'g2', giftEntry('a', 'prism', '2026-12-22'));
  assert.deepEqual(recentGifts(ben, '2026-12-22').map((g) => [g.key, g.from, g.m]), [['g2', 'a', 'prism'], ['g1', 'a', 'clay']]);
  assert.deepEqual(recentGifts(ben, '2026-12-25').map((g) => g.key), [], 'three days later they are old news');
});

test('a gift from a sibling\'s device and a find on this one both count', () => {
  const start = mk({ craft: { got: { clay: 2 } } });
  let server = structuredClone(start.kids.k1);
  // the giver's device writes two fields straight to the cloud (cloud.js giveMaterial): an increment and the note
  server = applyFields(server, [[['craft', 'got', 'clay'], new Increase(1)], [['craft', 'gifts', 'g1'], giftEntry('k2', 'clay', '2026-12-21')]]);
  const tablet = mk({ craft: { got: { clay: 3 } } });
  server = applyFields(server, fieldsOf(start, tablet));
  assert.equal(jar(server, 'clay'), 4, 'the gift and the find');
  // the giver's own jar: the gift goes out as a count and the day's note as fields of its own
  const gStart = mk({ craft: { got: { clay: 2 } } });
  const gAfter = structuredClone(gStart);
  giveOut(gAfter.kids.k1, 'clay', 'k2', '2026-12-21');
  assert.deepEqual(fieldsOf(gStart, gAfter).map(([p, v]) => [p.join('.'), v]).sort(), [
    ['craft.gave.d', '2026-12-21'], ['craft.gave.m', 'clay'], ['craft.gave.to', 'k2'], ['craft.used.clay', 1],
  ]);
});
