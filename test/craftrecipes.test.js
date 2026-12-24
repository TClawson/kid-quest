// The workbench's recipes (js/craftrecipes.js): what each mix makes, the bench's sparks and hints,
// the book's riddles (never an amount), heroes that wake after three troopers, and the picture
// sheets the book draws from (one row per recipe, one column per pose).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  RECIPES, SQUADS, MAX_KINDS, RIDDLE_STEPS, HERO_AFTER, NEAR, recipeById, openRecipes, squadRecipes, cleanMix,
  matchMix, mixDistance, canAfford, hasFound, foundOn, markFound, riddleFor, triesToward, troopersMade, heroAwake,
  findable, sparks, hintFor, tryMix, mixTotal, askToMake, sayYes, sayNotNow, markPrinted, madeList, waitingList,
  printedList, cantMake, missingFor, squadShelf, printFile, extraPrints, newsMaterial, siblingNews,
} from '../js/craftrecipes.js';
import { MATERIALS, matById, addMaterial, jar, STARTER_BAGS, STARTER_FIRST } from '../js/craftmats.js';
import { splitState, migrate, planWrites, diffDocs, Increase } from '../js/store.js';

const DAY = '2026-12-21';
const HERE = ['rangers', 'ember', 'tide', 'wild', 'castle'];
const fresh = () => ({ id: 'k1', name: 'Ava', craft: {} });
const sumOf = (list) => list.reduce((acc, r) => { for (const [id, n] of Object.entries(r.mix)) acc[id] = (acc[id] || 0) + n; return acc; }, {});

test('five squads, each with five troopers of five materials and a hero', () => {
  assert.deepEqual(SQUADS.filter((s) => !s.later).map((s) => s.id), HERE);
  for (const squad of HERE) {
    const troopers = squadRecipes(squad).filter((r) => r.kind === 'trooper');
    assert.equal(troopers.length, 5, squad);
    for (const r of troopers) {
      assert.equal(mixTotal(r.mix), 5, `${r.id} costs five`);
      assert.equal(r.poses.length, 3, `${r.id} has three poses`);
      assert.ok(r.mix.clay >= 1 && r.mix[SQUADS.find((s) => s.id === squad).mat] >= 2, `${r.id}: clay and the squad's own`);
    }
    assert.equal(mixTotal(sumOf(troopers)), 25, 'a squad is 25: the starter bag');
  }
  for (const squad of HERE) {
    const troopers = squadRecipes(squad).filter((r) => r.kind === 'trooper');
    assert.deepEqual(sumOf(troopers), STARTER_BAGS[squad], `${squad}: the starter bag is its five troopers`);
    assert.deepEqual(sumOf([{ mix: Object.fromEntries(STARTER_FIRST[squad].map((id, i, a) => [id, a.filter((x) => x === id).length])) }]), troopers[0].mix, 'the first draws are its first trooper');
  }
  assert.deepEqual(recipeById('ranger-hero').mix, { clay: 5, starmetal: 3, prism: 1 });
  assert.deepEqual(recipeById('ember-hero').mix, { clay: 5, ember: 3, prism: 1 }, 'the Ash King costs as much as the other hero');
  assert.deepEqual(recipeById('tide-hero').mix, { clay: 5, seaglass: 3, prism: 1 }, 'and so does the Lighthouse Keeper');
  assert.deepEqual(recipeById('wild-hero').mix, { clay: 5, vine: 3, prism: 1 });
  assert.deepEqual(recipeById('castle-hero').mix, { clay: 5, iron: 3, prism: 1 });
  assert.ok(!recipeById('ember-hero').later, 'the Ash King can be found now');
  assert.deepEqual(recipeById('ember-hero').poses.map(([id]) => id), ['stride']);
});

test('every open mix is its own, uses materials here now, at most four kinds', () => {
  const seen = new Set();
  for (const r of openRecipes()) {
    const key = JSON.stringify(Object.entries(r.mix).sort());
    assert.ok(!seen.has(key), `${r.id} shares a mix`);
    seen.add(key);
    assert.ok(Object.keys(r.mix).length <= MAX_KINDS && Object.keys(r.mix).length >= 2, r.id);
    for (const id of Object.keys(r.mix)) assert.ok(matById(id) && !matById(id).later, `${r.id}: ${id}`);
    assert.equal(matchMix({ ...r.mix }, openRecipes()), r);
  }
  assert.equal(openRecipes().length, 30);
});

test('the book never says an amount, and each riddle gets clearer', () => {
  for (const r of RECIPES) {
    assert.ok(r.riddles.length === (r.later ? 1 : 3), r.id);
    for (const line of r.riddles) assert.doesNotMatch(line, /\d|\b(two|three|four|five|six|seven|eight|nine|ten)\b/i, `${r.id}: "${line}"`);
  }
  const kid = fresh();
  const r = recipeById('ranger-rifleman');
  assert.equal(riddleFor(kid, r), r.riddles[0]);
  kid.craft.tries = { [r.id]: RIDDLE_STEPS[0] };
  assert.equal(riddleFor(kid, r), r.riddles[1]);
  kid.craft.tries[r.id] = RIDDLE_STEPS[1] + 5;
  assert.equal(riddleFor(kid, r), r.riddles[2]);
});

test('a mix: junk is dropped, distance counts every amount apart', () => {
  assert.deepEqual(cleanMix({ clay: 2.7, gold: 3, wood: 0, stone: -1, starmetal: '2' }), { clay: 2, starmetal: 2 });
  const rif = recipeById('ranger-rifleman');
  assert.equal(mixDistance({ clay: 3, starmetal: 2 }, rif), 0);
  assert.equal(mixDistance({ clay: 2, starmetal: 2 }, rif), 1);
  assert.equal(mixDistance({ clay: 3, starmetal: 2, wood: 1 }, rif), 1);
  assert.equal(mixDistance({ wood: 1 }, rif), 6);
  const kid = fresh();
  addMaterial(kid, 'clay', 3);
  assert.ok(!canAfford(kid, rif.mix));
  addMaterial(kid, 'starmetal', 2);
  assert.ok(canAfford(kid, rif.mix));
});

test('trying: an exact mix finds it once; a near miss counts a try toward it', () => {
  const kid = fresh();
  const near = tryMix(kid, { clay: 3, starmetal: 1 }, DAY);
  assert.equal(near.toward?.id, 'ranger-rifleman');
  assert.match(near.hint, /^Almost\. A little more of the starry one\.$/);
  assert.equal(triesToward(kid, 'ranger-rifleman'), 1);
  const hit = tryMix(kid, { starmetal: 2, clay: 3 }, DAY);
  assert.equal(hit.found.id, 'ranger-rifleman');
  assert.equal(hit.isNew, true);
  assert.equal(foundOn(kid, 'ranger-rifleman'), DAY);
  const again = tryMix(kid, { clay: 3, starmetal: 2 }, '2026-12-22');
  assert.equal(again.isNew, false);
  assert.equal(foundOn(kid, 'ranger-rifleman'), DAY, 'the day it was first found stays');
  // the same near miss now points at a thing not found yet
  const next = tryMix(kid, { clay: 2, starmetal: 2 }, DAY);
  assert.ok(next.toward && !hasFound(kid, next.toward.id), `points at ${next.toward?.id}`);
  assert.ok(!markFound(kid, 'nothing-here', DAY));
});

test('the bench\'s hints guide without naming a material', () => {
  const kid = fresh();
  const say = (mix) => hintFor(kid, mix).text;
  assert.match(say({}), /Put some materials/);
  assert.match(say({ clay: 4 }), /One kind alone/);
  assert.match(say({ wood: 4, stone: 4 }), /Nothing happens/);
  assert.match(say({ starmetal: 2, wood: 1, stone: 1 }), /^It wobbles\. Something soft to mold\?$/);
  assert.match(say({ clay: 3, starmetal: 2, wood: 1, prism: 1 }), /^So close! Something on the bench doesn't belong\.$/);
  assert.match(say({ clay: 2, starmetal: 3, wood: 1 }), /^So close! Something on the bench doesn't belong\.$/);
  assert.match(say({ clay: 4, starmetal: 2 }), /^Almost\. A little less of the soft one\.$/);
  for (const mix of [{ clay: 3 }, { clay: 2, starmetal: 3, wood: 1 }, { clay: 4, starmetal: 2 }, { ember: 2, clay: 1, wood: 1 }]) {
    const text = say(mix);
    for (const m of MATERIALS) assert.ok(!text.includes(m.name), `"${text}" names ${m.name}`);
  }
});

test('a hero wakes after three of its troopers are made, then it can be found', () => {
  const kid = fresh();
  const hero = recipeById('ranger-hero');
  assert.ok(!findable(kid).includes(hero));
  assert.equal(tryMix(kid, hero.mix, DAY).found, undefined, 'asleep: the mix makes nothing');
  assert.ok(!sparks(kid, { prism: 1, starmetal: 1 }).length, 'and a Prism does not spark for it');
  kid.craft.made = { a: { r: 'ranger-rifleman', p: 'fire', d: DAY, s: 'printed' }, b: { r: 'ranger-rifleman', p: 'leap', d: DAY, s: 'printed' }, c: { r: 'ember-warrior', p: 'brace', d: DAY, s: 'printed' }, e: { r: 'ranger-veteran', p: 'hold', d: DAY, s: 'ask' } };
  assert.equal(troopersMade(kid, 'rangers'), 2);
  assert.ok(!heroAwake(kid, 'rangers'));
  assert.equal(troopersMade(kid, 'rangers'), 2, 'an ask not printed yet does not count');
  kid.craft.made.d = { r: 'ranger-veteran', p: 'hold', d: DAY, s: 'printed' };
  assert.equal(troopersMade(kid, 'rangers'), HERO_AFTER);
  assert.ok(heroAwake(kid, 'rangers'));
  assert.deepEqual(sparks(kid, { prism: 1, starmetal: 1 }), [['prism', 'starmetal']]);
  assert.equal(tryMix(kid, hero.mix, DAY).found, hero);
});

test('sparks: two kinds that go together in something not found yet', () => {
  const kid = fresh();
  assert.deepEqual(sparks(kid, { clay: 1, starmetal: 1, ember: 1 }), [['clay', 'starmetal'], ['clay', 'ember']]);
  assert.deepEqual(sparks(kid, { starmetal: 1, ember: 1 }), [], 'the two squads never mix');
  for (const r of squadRecipes('rangers').filter((x) => x.kind === 'trooper')) markFound(kid, r.id, DAY);
  assert.deepEqual(sparks(kid, { clay: 1, starmetal: 1 }), [], 'all found: no more sparks');
  assert.ok(NEAR >= 1);
});

test('finds and tries sync: tries are counts, so two devices both count', () => {
  const mk = (kid) => splitState(migrate({ kids: [{ id: 'k1', name: 'Ava', tasks: [], buddy: { species: 'fox', outfit: {} }, ...kid }], log: {} }));
  const start = mk({ craft: { got: { clay: 5 }, tries: { 'ranger-rifleman': 1 } } });
  const after = mk({ craft: { got: { clay: 5 }, tries: { 'ranger-rifleman': 3 }, found: { 'ranger-veteran': { d: DAY } } } });
  const fields = planWrites(diffDocs(start, after), start, after).find((w) => w.path === 'kids/k1')?.fields || [];
  const byPath = Object.fromEntries(fields.map(([p, v]) => [p.join('.'), v]));
  assert.deepEqual(byPath['craft.tries.ranger-rifleman'], new Increase(2));
  assert.deepEqual(byPath['craft.found.ranger-veteran'], { d: DAY });
});

test('the picture sheets have a row per recipe and a column per pose', () => {
  for (const squad of HERE) {
    const png = readFileSync(`icons/workshop/${squad}.png`);
    const w = png.readUInt32BE(16); const h = png.readUInt32BE(20);
    const rows = squadRecipes(squad).filter((r) => !r.later);
    assert.equal(w, 64 * Math.max(...rows.map((r) => r.poses.length)), `${squad} width`);
    assert.equal(h, 80 * rows.length, `${squad} height`);
    assert.ok(png.length < 120 * 1024, `${squad} sheet stays small (${png.length} bytes)`);
  }
});

test('making it: the ask spends the jars, Not now gives them back, Printed puts it on the shelf', () => {
  const kid = fresh();
  const rif = recipeById('ranger-rifleman');
  addMaterial(kid, 'clay', 4);
  addMaterial(kid, 'starmetal', 1);
  assert.equal(cantMake(kid, rif, 'fire'), 'not found');
  markFound(kid, rif.id, DAY);
  assert.equal(cantMake(kid, rif, 'fire'), 'materials');
  assert.deepEqual(missingFor(kid, rif), { starmetal: 1 });
  assert.equal(askToMake(kid, rif, 'fire', DAY, 'k1'), null);
  addMaterial(kid, 'starmetal', 1);
  assert.equal(cantMake(kid, rif, 'jump'), 'no pose');
  assert.equal(cantMake(kid, rif, 'fire'), '');
  assert.deepEqual(askToMake(kid, rif, 'fire', DAY, 'k1'), { r: rif.id, p: 'fire', d: DAY, s: 'ask' });
  assert.deepEqual([jar(kid, 'clay'), jar(kid, 'starmetal')], [1, 0], 'the jars give it up at once');
  assert.equal(askToMake(kid, rif, 'fire', DAY, 'k2'), null, 'not enough for a second');
  assert.deepEqual(waitingList(kid).map((m) => m.key), ['k1']);
  // Not now: everything back
  assert.ok(sayNotNow(kid, 'k1'));
  assert.deepEqual([jar(kid, 'clay'), jar(kid, 'starmetal')], [4, 2]);
  assert.deepEqual(madeList(kid), []);
  // again: Yes, then Printed
  askToMake(kid, rif, 'leap', DAY, 'k3');
  assert.ok(!markPrinted(kid, 'nope', DAY));
  assert.ok(sayYes(kid, 'k3'));
  assert.ok(!sayYes(kid, 'k3'), 'only once');
  assert.ok(markPrinted(kid, 'k3', '2026-12-22'));
  assert.deepEqual(kid.craft.made.k3, { r: rif.id, p: 'leap', d: DAY, s: 'printed', pd: '2026-12-22' });
  assert.ok(!sayNotNow(kid, 'k3'), 'a print can\'t be taken back');
  assert.deepEqual(printedList(kid).map((m) => m.key), ['k3']);
  assert.deepEqual(waitingList(kid), []);
  assert.deepEqual(squadShelf(kid, 'rangers'), { troopers: 5, made: 1, hero: false });
  assert.equal(troopersMade(kid, 'rangers'), 1);
});

test('every pose has its print file, and so have the Specialists\' own pieces', () => {
  const names = openRecipes().flatMap((r) => r.poses.map(([p]) => printFile(r, p)));
  assert.equal(names.length, 80);
  assert.equal(new Set(names).size, 80);
  assert.ok(names.includes('ranger-rifleman-fire.zip') && names.includes('ranger-hero-ride.zip') && names.includes('ember-shaper-march.zip') && names.includes('ember-hero-stride.zip') && names.includes('tide-captain-gale.zip') && names.includes('tide-hero-ride.zip'));
  assert.deepEqual(extraPrints(recipeById('ember-shaper')), [['ember-shaper-wall.zip', 'His wall (three pieces)']]);
  assert.deepEqual(extraPrints(recipeById('tide-wavewright')), [['tide-wavewright-wave.zip', 'His moving wave']]);
  assert.deepEqual(extraPrints(recipeById('wild-seedkeeper')), [['wild-seedkeeper-tree.zip', 'Her lifting tree']]);
  assert.deepEqual(extraPrints(recipeById('castle-glassbinder')), [['castle-glassbinder-doors.zip', 'His two doors']]);
  assert.deepEqual(extraPrints(recipeById('ember-warrior')), []);
});

test('an ask syncs as its own field, and Not now deletes it on every device', () => {
  const mk = (kid) => splitState(migrate({ kids: [{ id: 'k1', name: 'Ava', tasks: [], buddy: { species: 'fox', outfit: {} }, ...kid }], log: {} }));
  const asked = mk({ craft: { got: { clay: 3, starmetal: 2 }, used: { clay: 3, starmetal: 2 }, made: { m1: { r: 'ranger-rifleman', p: 'fire', d: DAY, s: 'ask' } } } });
  const answered = mk({ craft: { got: { clay: 6, starmetal: 4 }, used: { clay: 3, starmetal: 2 }, made: {} } });
  const fields = planWrites(diffDocs(asked, answered), asked, answered).find((w) => w.path === 'kids/k1')?.fields || [];
  const byPath = Object.fromEntries(fields.map(([p, v]) => [p.join('.'), v]));
  assert.ok(Object.keys(byPath).includes('craft.made.m1'), 'the ask goes on its own');
  assert.deepEqual(byPath['craft.got.clay'], new Increase(3));
});

test('a sibling\'s find shows that something was found and one material in it, never the mix', () => {
  assert.equal(newsMaterial(recipeById('ranger-rifleman')), 'starmetal', 'the one it needs least of');
  assert.equal(newsMaterial(recipeById('ranger-hero')), 'prism');
  const sibs = [
    { id: 'b', name: 'Ben', found: { 'ranger-rifleman': { d: '2026-12-20' }, 'ember-warrior': { d: '2026-12-10' }, nope: { d: '2026-12-20' } } },
    { id: 's', name: 'Sam', found: { 'ember-flamecaller': { d: '2026-12-21' }, 'ember-hero': { d: '2026-12-21' } } },
  ];
  const news = siblingNews(sibs, DAY);
  assert.deepEqual(news.map((n) => [n.name, n.r, n.m]), [['Sam', 'ember-flamecaller', 'clay'], ['Sam', 'ember-hero', 'prism'], ['Ben', 'ranger-rifleman', 'starmetal']],
    'the last week, newest first; old finds and unknown recipes left out');
  for (const n of news) assert.ok(!('mix' in n), 'no mix in the news');
  assert.equal(siblingNews(sibs, DAY, 7, 1).length, 1, 'at most max');
});
