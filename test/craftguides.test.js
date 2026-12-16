// The Craft House's guide shelf: the step-picture format and its pixel-grid generator
// (js/guidekit.js), "I did it" (js/craftguides.js), and how kid.craft.guides syncs (js/store.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pixelBuddyGuide, buddyCells, pixelGuide, checkGuide, wordCount, crayonName, MAX_WORDS, strokeSteps, sketchGuide } from '../js/guidekit.js';
import { SKETCH_FOX } from '../js/sketchfox.js';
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

// ---- part 2: the printed guide, the badges on the wall, the parent's "Seen it" ----

test('a guide prints on one page of panels, numbered in order; the pixel buddy adds its practice grid', async () => {
  const { printPagesHtml, panelGrid, guideInfo } = await import('../js/craftguides.js');
  assert.deepEqual(panelGrid(6), { cols: 2, rows: 3 });
  assert.deepEqual(panelGrid(8), { cols: 2, rows: 4 });
  assert.deepEqual(panelGrid(9), { cols: 3, rows: 3 });
  assert.deepEqual(panelGrid(12), { cols: 3, rows: 4 });
  assert.deepEqual(panelGrid(14), { cols: 4, rows: 4 });
  for (const { id } of SPECIES) {
    const kid = kidOf(id);
    const g = pixelBuddyGuide(kid);
    const pages = printPagesHtml(kid, guideInfo('pixel-buddy'));
    assert.equal(pages.length, 2, `${id}: the guide, then the practice grid`);
    const [first, practice] = pages;
    assert.match(first, /^<section class="gp-page gp-steps"/);
    assert.match(first, /<h1>Pixel buddy on graph paper<\/h1>/);
    assert.equal((first.match(/class="gp-panel/g) || []).length, g.steps.length, `${id}: a panel per step`);
    const nums = [...first.matchAll(/<b class="gp-n">(\d+)<\/b>/g)].map((m) => Number(m[1]));
    assert.deepEqual(nums, g.steps.slice(1).map((_, i) => i + 1), `${id}: numbered in reading order`);
    g.steps.forEach((s) => assert.ok(first.includes(s.words.replace(/'/g, '&#39;')), `${id}: "${s.words}"`));
    // the practice page: an empty grid the buddy's size, numbered, and the numbered key with its names
    assert.match(practice, /gk-blank/);
    assert.match(practice, new RegExp(`${g.size.w} squares across, ${g.size.h} down`));
    assert.doesNotMatch(practice, /width="10" height="10"/, 'no square colored in');
    assert.match(practice, new RegExp(`>${g.size.w}</text>`), 'numbers along the top');
    g.key.forEach((k, i) => assert.match(practice, new RegExp(`<b class="gp-n">${i + 1}</b><i class="gp-sw" style="background:${k.fill}"></i><span><b>${k.name}</b>`)));
  }
  // a plain guide (no extra pages) prints one page
  const plain = { id: 'plain', title: 'Plain', icon: '📄', blurb: 'B.', need: 'paper', make: () => pixelBuddyGuide(kidOf('cat')) };
  assert.equal(printPagesHtml(kidOf('cat'), plain).length, 1);
});

test('the color key is numbered, so a step reads on a printer without color', () => {
  const g = pixelBuddyGuide(kidOf('fox'));
  g.colors.forEach((name, i) => assert.ok(g.steps[2].svg.includes(`>${i + 1} ${name}</text>`), name));
});

test('every guide in the registry has what the shelf, the print and the wall need', () => {
  for (const info of GUIDES) {
    assert.ok(info.need, `${info.id}: what you need`);
    assert.ok(info.badge?.cloth && info.badge.pic?.length === 5, `${info.id}: a badge picture`);
    for (const row of info.badge.pic) {
      assert.equal(row.length, 5, `${info.id}: five across`);
      for (const ch of row) assert.ok(ch === '.' || info.badge.pal[ch], `${info.id}: "${ch}" has a color`);
    }
  }
});

test('badges: finished guides in the order they were done, gold once a parent has seen them', async () => {
  const { guideBadges, MAX_BADGES } = await import('../js/craftguides.js');
  const { paintBadges, badgeSpots, badgePart, GOLD, THREAD, BADGE, CROOM } = await import('../js/craftart.js');
  const kid = kidOf('fox');
  assert.deepEqual(guideBadges(kid), []);
  finishGuide(kid, 'pixel-buddy', '2026-12-16');
  const [b] = guideBadges(kid);
  assert.equal(b.id, 'pixel-buddy');
  assert.equal(b.ok, false);
  kid.craft.guides['pixel-buddy'].ok = '2026-12-17';
  assert.equal(guideBadges(kid)[0].ok, true);
  assert.equal(MAX_BADGES, 12);

  // twelve places, inside the wall's stretch, not overlapping
  const slot = { x: 140, y: 8, w: 35, h: 25 };
  const spots = badgeSpots(slot);
  assert.equal(spots.length, 12);
  const seen = new Set();
  for (const { x, y } of spots) {
    assert.ok(x >= slot.x && x + BADGE <= slot.x + slot.w && y >= slot.y && y + BADGE <= slot.y + slot.h, `${x},${y} on the wall`);
    for (let bx = 0; bx < BADGE; bx += 1) for (let by = 0; by < BADGE; by += 1) {
      if (!badgePart(bx, by)) continue;
      assert.ok(!seen.has(`${x + bx},${y + by}`), 'no two badges on one pixel');
      seen.add(`${x + bx},${y + by}`);
    }
  }
  assert.ok(CROOM.W > slot.x + slot.w);

  // painted in whole pixels; the seen one's edge all gold, the other's edge pale thread and cloth
  const painted = new Map();
  const px = (x, y, c) => { assert.ok(Number.isInteger(x) && Number.isInteger(y), 'whole pixels'); painted.set(`${x},${y}`, c); };
  const base = guideBadges(kid)[0];
  paintBadges(px, [base, { ...base, ok: false }], slot);
  const edge = (i) => { const { x, y } = spots[i]; const out = []; for (let bx = 0; bx < BADGE; bx += 1) for (let by = 0; by < BADGE; by += 1) if (badgePart(bx, by) === 'edge') out.push(painted.get(`${x + bx},${y + by}`)); return out; };
  assert.equal(edge(0).length, 20);
  assert.ok(edge(0).every((c) => GOLD.includes(c)), 'the seen badge is stitched in gold');
  assert.ok(edge(1).every((c) => !GOLD.includes(c)), 'the other is not');
  assert.ok(edge(1).includes(THREAD[0]), 'its thread is pale');
  // its little picture sits inside: the fox face's ears
  assert.equal(painted.get(`${spots[0].x + 1},${spots[0].y + 1}`), base.pal.O);
  // nothing painted in the third place
  assert.equal(painted.get(`${spots[2].x + 3},${spots[2].y + 3}`), undefined);
});

test('the parent\'s "Seen it": lists what has no ok yet, sets the day, and goes when nothing is left', async () => {
  const { guidesToSee, seeGuide, seenCardHtml } = await import('../js/craftguides.js');
  const ava = { ...kidOf('fox'), id: 'k1', name: 'Ava' };
  const ed = { ...kidOf('cat'), id: 'k2', name: 'Ed' };
  assert.equal(seenCardHtml([ava, ed]), '', 'no card when there is nothing to see');
  finishGuide(ava, 'pixel-buddy', '2026-12-16');
  assert.deepEqual(guidesToSee([ava, ed]).map((x) => `${x.kid.name}:${x.info.id}:${x.d}`), ['Ava:pixel-buddy:2026-12-16']);
  const html = seenCardHtml([ava, ed], (d) => (d === '2026-12-16' ? 'Today' : d));
  assert.match(html, /Ava: Pixel buddy on graph paper/);
  assert.match(html, /Done today/);
  assert.match(html, /data-action="guide-seen" data-kid="k1" data-id="pixel-buddy"/);
  assert.doesNotMatch(html, /Ed:/);
  assert.equal(seeGuide(ed, 'pixel-buddy', '2026-12-17'), false, 'not done, nothing to see');
  assert.equal(seeGuide(ava, 'pixel-buddy', '2026-12-17'), true);
  assert.deepEqual(ava.craft.guides['pixel-buddy'], { d: '2026-12-16', ok: '2026-12-17' });
  assert.equal(seeGuide(ava, 'pixel-buddy', '2026-12-18'), false, 'seen once is enough');
  assert.equal(ava.craft.guides['pixel-buddy'].ok, '2026-12-17');
  assert.equal(seenCardHtml([ava, ed]), '');
});

test('"Seen it" never counts as something waiting for a parent', async () => {
  const { pendingApprovals } = await import('../js/logic.js');
  const s = migrate({ kids: [{ id: 'k1', name: 'Ava', tasks: [], buddy: { species: 'fox', outfit: {} } }], log: {} });
  const before = pendingApprovals(s, '2026-12-16').length;
  s.kids[0].craft = { guides: { 'pixel-buddy': { d: '2026-12-16' } } };
  assert.equal(pendingApprovals(s, '2026-12-16').length, before);
});

// ---- stroke pictures: the sketching lesson ----

test('a sketch shows the strokes so far, marks the new ones, and loses its pencil at "rub out"', () => {
  const steps = strokeSteps(SKETCH_FOX);
  assert.equal(steps.length, SKETCH_FOX.steps.length);
  assert.equal(SKETCH_FOX.steps.filter((s) => s.clean).length, 1, 'one step rubs the pencil out');
  let all = 0; let inked = 0; let cleaned = false;
  SKETCH_FOX.steps.forEach((st, k) => {
    if (st.clean) cleaned = true;
    all += st.strokes.length;
    inked += st.strokes.filter((s) => s.style !== 'shape').length;
    const { svg, title, words } = steps[k];
    assert.equal(title, st.title); assert.equal(words, st.words);
    const count = (re) => (svg.match(re) || []).length;
    assert.equal(count(/<path /g), cleaned ? inked : all, `step ${k + 1}: every stroke so far${cleaned ? ', without the pencil' : ''}`);
    assert.equal(count(/class="gk-(draw|new)"/g), st.strokes.filter((s) => !(cleaned && s.style === 'shape')).length, `step ${k + 1}: only its own strokes are new`);
    assert.equal(count(/class="gk-draw"/g), count(/pathLength="1"/g), 'a stroke that draws itself has a length of one to draw along');
    if (cleaned) assert.equal(count(/data-style="shape"/g), 0);
  });
  assert.ok(SKETCH_FOX.steps[0].strokes.every((s) => s.style === 'shape'), 'it starts in pencil');
  assert.ok(!SKETCH_FOX.steps.at(-1).strokes.some((s) => s.style === 'shape'), 'it ends in pen');
  assert.throws(() => strokeSteps({ box: [10, 10], steps: [{ title: 'x', words: 'x', strokes: [{ style: 'wobble', d: 'M 0 0 L 1 1' }] }] }), /unknown stroke style/);
});

test('the fox lesson: plain absolute paths inside its box, and a guide of ten short steps', () => {
  const [w, h] = SKETCH_FOX.box;
  for (const st of SKETCH_FOX.steps) {
    for (const s of st.strokes) {
      assert.match(s.d, /^[MLCQZ0-9 .-]+$/, 'absolute M L C Q Z only');
      const n = s.d.match(/-?\d+(\.\d+)?/g).map(Number);
      for (let i = 0; i + 1 < n.length; i += 2) assert.ok(n[i] >= -6 && n[i] <= w + 6 && n[i + 1] >= -6 && n[i + 1] <= h + 6, `a point of "${st.title}" is in the box (${n[i]}, ${n[i + 1]})`);
    }
  }
  const guide = sketchGuide(SKETCH_FOX, { name: 'fox' });
  assert.deepEqual(checkGuide(guide), []);
  assert.equal(guide.steps.length, SKETCH_FOX.steps.length + 1);
  assert.equal(guide.steps[0].title, 'What you need');
  assert.match(guide.steps[0].words, /^Plain paper, a pencil, an eraser, and a black pen or marker\.$/);
  for (const s of guide.steps) assert.ok(wordCount(s.words) <= MAX_WORDS, s.words);
  assert.equal(GUIDES.find((g) => g.id === 'sketch-fox').make({}).steps.length, guide.steps.length);
});
