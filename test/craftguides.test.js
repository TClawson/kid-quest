// The Craft House's guide shelf: the step-picture format and its pixel-grid generator
// (js/guidekit.js), "I did it" (js/craftguides.js), and how kid.craft.guides syncs (js/store.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pixelBuddyGuide, buddyCells, pixelGuide, checkGuide, wordCount, crayonName, MAX_WORDS } from '../js/guidekit.js';
import { GUIDES, guideDone, finishGuide } from '../js/craftguides.js';
import { SPECIES } from '../js/items.js';
import { splitState, migrate, planWrites, diffDocs, AddTo, Increase, DELETE } from '../js/store.js';

const kidOf = (species) => ({ id: 'k1', name: 'Ava', buddy: { species, outfit: {} } });

test('every buddy\'s guide: each solid pixel is colored in exactly one color step', () => {
  for (const { id } of SPECIES) {
    const g = pixelBuddyGuide(kidOf(id));
    const solid = new Set();
    buddyCells(id).forEach((row, y) => row.forEach((c, x) => { if (c) solid.add(`${x},${y}`); }));
    const seen = new Map();
    for (const s of g.steps.filter((st) => st.cells)) {
      for (const [x, y] of s.cells) seen.set(`${x},${y}`, (seen.get(`${x},${y}`) || 0) + 1);
    }
    assert.ok(solid.size > 100, `${id}: a whole buddy`);
    assert.deepEqual([...seen.keys()].sort(), [...solid].sort(), `${id}: the color steps cover the sprite`);
    assert.ok([...seen.values()].every((n) => n === 1), `${id}: no square in two steps`);
  }
});

test('every step says at most fourteen words, and every guide has the right shape', () => {
  assert.equal(MAX_WORDS, 14);
  for (const { id } of SPECIES) {
    const g = pixelBuddyGuide(kidOf(id));
    assert.deepEqual(checkGuide(g), [], id);
    for (const s of g.steps) assert.ok(wordCount(s.words) <= 14, `${id}: "${s.words}"`);
    assert.equal(g.steps[0].title, 'What you need');
    assert.equal(g.steps[1].title, 'Mark your box');
    assert.match(g.steps[1].words, new RegExp(`${g.size.w} squares across and ${g.size.h} down`));
    assert.match(g.steps[2].words, /outline/, `${id}: the dark outline comes first`);
    assert.equal(g.steps[2].color, 'black');
    assert.equal(g.steps.at(-1).title, 'All done!');
    assert.equal(g.steps.filter((s) => s.cells).length, g.colors.length, 'one step per color');
    assert.equal(new Set(g.colors).size, g.colors.length, 'each color once');
  }
});

test('the kid\'s own buddy decides the picture', () => {
  const fox = pixelBuddyGuide(kidOf('fox'));
  const arctic = pixelBuddyGuide(kidOf('arcticfox'));
  const panda = pixelBuddyGuide(kidOf('panda'));
  assert.ok(fox.colors.includes('orange'));
  assert.ok(!arctic.colors.includes('orange'), 'the arctic fox is in ice colors');
  assert.ok(!panda.colors.includes('orange'));
  assert.notEqual(fox.steps.at(-1).svg, panda.steps.at(-1).svg);
  assert.match(fox.steps.at(-1).words, /pixel fox/);
  // an unknown buddy draws the fox rather than failing
  assert.equal(pixelBuddyGuide({}).steps.at(-1).svg, fox.steps.at(-1).svg);
});

test('the pixels are crisp squares on whole units, the new ones marked and the rest empty', () => {
  const g = pixelBuddyGuide(kidOf('bear'));
  const step = g.steps[3]; // the second color
  assert.match(step.svg, /shape-rendering="crispEdges"/);
  const squares = [...step.svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="10" height="10"/g)];
  assert.ok(squares.length, 'squares drawn');
  for (const [, x, y] of squares) assert.ok(Number.isInteger(Number(x)) && Number.isInteger(Number(y)), `${x},${y}`);
  // this step's squares are new; the outline's are drawn as earlier ones; no other square
  assert.equal((step.svg.match(/class="gk-new"/g) || []).length, step.cells.length);
  assert.equal(squares.length, g.steps[2].cells.length + step.cells.length);
  // the box step shows no squares; the last shows every one, none new
  assert.equal([...g.steps[1].svg.matchAll(/width="10" height="10"/g)].length, 0);
  const all = g.steps.filter((s) => s.cells).reduce((n, s) => n + s.cells.length, 0);
  assert.equal([...g.steps.at(-1).svg.matchAll(/width="10" height="10"/g)].length, all);
  assert.doesNotMatch(g.steps.at(-1).svg, /gk-new/);
});

test('the pixel-grid generator trims the empty edges and names crayons a kid can find', () => {
  const R = '#e03131';
  const g = pixelGuide({ id: 't', title: 'T', cells: [[null, null, null], [null, R, '#2a1838'], [null, null, null]], name: 'dot' });
  assert.deepEqual(g.size, { w: 2, h: 1 });
  assert.deepEqual(g.colors, ['black', 'red']);
  assert.deepEqual(g.steps.find((s) => s.color === 'red').cells, [[1, 1]]);
  assert.equal(crayonName('#ffffff'), 'white');
  assert.equal(crayonName('#f08a3c'), 'orange');
  assert.equal(crayonName('#2a1838'), 'black');
});

test('the shelf lists only real guides, each one that makes a whole guide', () => {
  assert.ok(GUIDES.length >= 1);
  for (const info of GUIDES) {
    assert.ok(info.id && info.title && info.blurb, info.id);
    assert.deepEqual(checkGuide(info.make(kidOf('cat'))), [], info.id);
  }
});

test('"I did it" keeps the first day; doing it again changes nothing', () => {
  const kid = kidOf('fox');
  assert.equal(guideDone(kid, 'pixel-buddy'), null);
  assert.equal(finishGuide(kid, 'pixel-buddy', '2026-12-16'), true);
  assert.deepEqual(kid.craft, { guides: { 'pixel-buddy': { d: '2026-12-16' } } });
  assert.equal(finishGuide(kid, 'pixel-buddy', '2026-12-18'), false);
  assert.equal(guideDone(kid, 'pixel-buddy'), '2026-12-16');
  assert.equal(finishGuide(kid, 'no-such-guide', '2026-12-18'), false);
  assert.equal(kid.craft.guides['no-such-guide'], undefined);
});

// ---- sync: what planWrites sends, applied to a pretend copy of the family's cloud document ----

/** Applies a kid document's update fields the way Firestore does (a field path sets just that field). */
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

test('a guide done on one device is not lost when another device saves for the same kid', () => {
  // both devices start from the same copy: a kid who has never used the Craft House
  const start = mk({ spent: 10 });
  let server = structuredClone(start.kids.k1);

  // the tablet: the kid finishes the pixel buddy guide (craft is new on this kid)
  const tablet = mk({ spent: 10, craft: { guides: { 'pixel-buddy': { d: '2026-12-16' } } } });
  const sent = fieldsOf(start, tablet);
  assert.deepEqual(sent.map(([p]) => p.join('.')), ['craft.guides.pixel-buddy'], 'one guide, one field, never all of craft');
  server = applyFields(server, sent);

  // a phone still on the old copy (no craft at all) saves a purchase for the same kid
  const phone = mk({ spent: 30, owned: ['hat-cap'] });
  server = applyFields(server, fieldsOf(start, phone));
  assert.deepEqual(server.craft, { guides: { 'pixel-buddy': { d: '2026-12-16' } } }, 'the guide is still there');
  assert.equal(server.spent, 30);

  // and a second device on the old copy finishing another guide keeps both (craft new there too)
  const other = mk({ spent: 10, craft: { guides: { 'knot-bowline': { d: '2026-12-17' } } } });
  server = applyFields(server, fieldsOf(start, other));
  assert.deepEqual(server.craft.guides, { 'pixel-buddy': { d: '2026-12-16' }, 'knot-bowline': { d: '2026-12-17' } });
});

test('a later guide, and the parent\'s "Seen it", are each their own field', () => {
  const before = mk({ craft: { guides: { 'pixel-buddy': { d: '2026-12-16' } } } });
  const after = mk({ craft: { guides: { 'pixel-buddy': { d: '2026-12-16', ok: '2026-12-17' }, 'knot-bowline': { d: '2026-12-17' } } } });
  const fields = Object.fromEntries(fieldsOf(before, after).map(([p, v]) => [p.join('.'), v]));
  assert.deepEqual(fields, { 'craft.guides.pixel-buddy': { d: '2026-12-16', ok: '2026-12-17' }, 'craft.guides.knot-bowline': { d: '2026-12-17' } });
  // doing a guide again changes nothing, so nothing is sent
  assert.deepEqual(fieldsOf(before, mk({ craft: { guides: { 'pixel-buddy': { d: '2026-12-16' } } } })), []);
});

test('an empty craft map on one device never wipes what another device saved', () => {
  const start = mk({ spent: 10 });
  let server = applyFields(start.kids.k1, fieldsOf(start, mk({ spent: 10, craft: { guides: { 'pixel-buddy': { d: '2026-12-16' } } } })));
  // a device on the old copy that only made the empty maps sends nothing for them
  assert.deepEqual(fieldsOf(start, mk({ spent: 10, craft: {} })), []);
  assert.deepEqual(fieldsOf(start, mk({ spent: 10, craft: { guides: {} } })), []);
  // and with a real entry beside an empty map, only the entry goes
  const sent = fieldsOf(start, mk({ spent: 10, craft: { guides: {}, pages: { 'oak-fox': { f: '2026-12-20' } } } }));
  assert.deepEqual(sent.map(([q]) => q.join('.')), ['craft.pages.oak-fox']);
  server = applyFields(server, sent);
  assert.deepEqual(server.craft, { guides: { 'pixel-buddy': { d: '2026-12-16' } }, pages: { 'oak-fox': { f: '2026-12-20' } } });
});
