// The figures' painting guides (js/paintguides.js) on the guide shelf (js/craftguides.js): one per
// figure, short steps with a picture of the figure at every stage, shown once a kid has made it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { PAINT, paintGuide, paintPictures, paintList, madeIt, paintGuideEntries } from '../js/paintguides.js';
import { checkGuide, wordCount, MAX_WORDS } from '../js/guidekit.js';
import { GUIDES, guideInfo, shelfGuides, printPagesHtml, finishGuide, guideBadges } from '../js/craftguides.js';
import { RECIPES, openRecipes, recipeById, sayNotNow, markPrinted } from '../js/craftrecipes.js';

const kidWith = (...rids) => {
  const made = {};
  rids.forEach((r, i) => { made[`m${i}`] = { r, p: recipeById(r).poses[0][0], d: '2026-12-21', s: 'printed' }; });
  return { id: 'k1', name: 'Ava', craft: { made } };
};

test('every figure that can be made has a painting guide, and only those', () => {
  const figures = openRecipes().map((r) => r.id).sort();
  assert.deepEqual(Object.keys(PAINT).sort(), figures);
  for (const id of Object.keys(PAINT)) assert.ok(recipeById(id), id);
});

test('each guide is short steps with a picture, from "What you need" to "Varnish, and done!"', () => {
  for (const id of Object.keys(PAINT)) {
    const g = paintGuide(id);
    assert.deepEqual(checkGuide(g), [], id);
    assert.equal(g.id, `paint-${id}`);
    assert.equal(g.steps[0].title, 'What you need');
    assert.equal(g.steps[g.steps.length - 1].title, 'Varnish, and done!');
    for (const s of g.steps) assert.ok(wordCount(s.words) <= MAX_WORDS, `${id}: "${s.words}"`);
    assert.equal(new Set(g.steps.map((s) => s.title)).size, g.steps.length, `${id}: every step its own`);
    // the base colours a group at a time, ending with the base
    assert.ok(PAINT[id].groups.length >= 2, id);
    assert.match(PAINT[id].groups[PAINT[id].groups.length - 1].title, /base/i, id);
    // the Star Rangers get a glass visor and glowing bits; the Ember Clan the lava;
    // the Tide Watch the sea glass, the Wild Runners the seeds, the Castle Guard the glass beasts
    const titles = g.steps.map((s) => s.title).join('|');
    if (recipeById(id).squad === 'rangers') {
      assert.match(titles, /A glass visor\|Glowing bits/, id);
      assert.ok(PAINT[id].glow, id);
    } else {
      assert.match(titles, {
        ember: /Make the lava glow/, tide: /Green copper and salt\|Make the sea glass glow/,
        wild: /Mud and scratches\|Make the seeds glow/, castle: /Dents and old bronze\|Color the glass/,
      }[recipeById(id).squad], id);
    }
  }
});

test('every step picture is there, and not too big for the tablet', () => {
  for (const id of Object.keys(PAINT)) {
    const keys = paintPictures(id);
    assert.equal(keys.length, paintGuide(id).steps.length, id);
    for (const k of keys) {
      const f = `icons/paint/${id}/${k}.webp`;
      assert.ok(existsSync(f), f);
      assert.ok(statSync(f).size < 120_000, `${f}: ${statSync(f).size} bytes`);
    }
  }
});

test('the "What you need" card names each paint once, with a swatch', () => {
  for (const id of Object.keys(PAINT)) {
    const p = PAINT[id];
    const names = p.paints.map(([n]) => n);
    assert.equal(new Set(names).size, names.length, id);
    for (const [, hex] of p.paints) assert.match(hex, /^#[0-9a-f]{6}$/, id);
    assert.ok(names.includes(p.edge), `${id}: the dry brush colour is on the list`);
    const card = paintGuide(id).steps[0].svg;
    assert.equal((card.match(/<circle /g) || []).length, names.length, id);
    const words = card.split('<circle ').slice(1).map((c) => [...c.matchAll(/>([^<]+)<\/text>/g)].map((m) => m[1]).join(' ').replace('- ', '-'));
    assert.deepEqual(words, names, id); // a long one on two lines
    assert.ok(paintList(p).endsWith(` and ${names[names.length - 1]}`), id);
  }
});

test('a kid sees a figure\'s guide once they have made it, and not before', () => {
  const kid = { id: 'k1', name: 'Ava', craft: { found: {}, got: { clay: 9, starmetal: 9 }, used: {} } };
  const shelfIds = () => shelfGuides(kid).map((g) => g.id);
  assert.ok(!shelfIds().some((id) => id.startsWith('paint-')), 'nothing made, no painting guides');
  assert.equal(madeIt(kid, 'ranger-rifleman'), false);
  // asked for: there already, to read while it waits for the printer
  kid.craft.made = { a: { r: 'ranger-rifleman', p: 'fire', d: '2026-12-21', s: 'ask' } };
  assert.ok(shelfIds().includes('paint-ranger-rifleman'));
  assert.ok(!shelfIds().includes('paint-ranger-veteran'));
  // a grown-up's "Not now" takes the ask back, and the guide with it
  assert.equal(sayNotNow(kid, 'a'), true);
  assert.ok(!shelfIds().includes('paint-ranger-rifleman'));
  // printed: stays
  kid.craft.made = { b: { r: 'ember-hero', p: 'stride', d: '2026-12-21', s: 'yes' } };
  assert.equal(markPrinted(kid, 'b', '2026-12-22'), true);
  assert.deepEqual(shelfIds().filter((id) => id.startsWith('paint-')), ['paint-ember-hero']);
});

test('the shelf entries: "I painted it!", a badge, and a whole printed page', () => {
  const entries = paintGuideEntries();
  assert.equal(entries.length, Object.keys(PAINT).length);
  for (const e of entries) {
    assert.equal(guideInfo(e.id), GUIDES.find((g) => g.id === e.id));
    assert.equal(e.did, 'I painted it!');
    assert.equal(e.badge.pic.length, 5);
    assert.ok(e.badge.pic.every((row) => row.length === 5));
    const kid = kidWith(e.paint);
    const pages = printPagesHtml(kid, e);
    assert.equal(pages.length, 1, 'one printed page');
    assert.equal((pages[0].match(/class="gp-panel/g) || []).length, paintGuide(e.paint).steps.length);
    // painting it is kept like any guide, and its badge goes on the wall
    assert.equal(finishGuide(kid, e.id, '2026-12-22'), true);
    assert.deepEqual(guideBadges(kid).map((b) => b.id), [e.id]);
  }
});

test('the other guides are not changed by the painting guides', () => {
  const plain = GUIDES.filter((g) => !g.paint).map((g) => g.id);
  assert.deepEqual(plain, ['pixel-buddy', 'sketch-fox', 'stopper-knots', 'square-knot', 'bowline', 'starboard', 'portal-skirmish']);
  assert.deepEqual(shelfGuides({ id: 'k', name: 'Ben' }).map((g) => g.id), plain);
  assert.ok(RECIPES.length >= Object.keys(PAINT).length);
});
