// The Craft House's guide shelf (js/craftguides.js) in the real app: the buddy walks into the
// Craft House and to the guides spot, which opens the shelf; the kid opens "Pixel buddy on graph
// paper", reads the "What you need" card, steps through to the end with Next (and once Back),
// and taps "I did it": the day is saved in kid.craft.guides, the shelf comes back with its mark,
// and the mark is still there after a reload. While the guide is open the screen is held awake.
// Part 2: the finished guide hangs as a stitched badge on the room's badge wall; Print (on the
// shelf card and in the viewer) opens the in-app print view, whose PDF is upright Letter pages,
// the guide on one page and the practice grid on a second (one page when the extras are left
// out); the parent's Today shows a "Craft House" card that adds to no waiting count, and its
// "Seen it" makes the card go and the badge's stitching gold.
// The second guide, "Sketch a fox from shapes", is stepped through as well: pencil shapes first,
// each step's new strokes drawing themselves, the pencil gone from the "rub out" step on, and its
// print is one upright Letter page. The third, "Overhand and figure-eight" (ropekit.js), too: every
// picture is a rope picture with the crossings its step has reached, the new rope draws itself,
// and it prints on one page.
// Saves screenshots at 1280 x 800 (the parent's card at 390 x 844), the printed guide as a PDF
// and a PNG per page, and the room with two badges (one gold; the second guide is a stand-in).
// Needs pdftoppm and ImageMagick's convert for the PNGs of the pages and the enlarged badges.
// Run: node test/smoke/craftguides.mjs [outDir]
// (needs `ln -s /opt/node-tools/node_modules node_modules` when node_modules is missing)
import { chromium } from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, fallbackHash } from '../../js/logic.js';
import { openKid, openParents } from '../helpers/open-kid.mjs';
import { TEST_DAY, at } from '../helpers/clock.mjs';
import { pixelBuddyGuide } from '../../js/guidekit.js';
import { GUIDES } from '../../js/craftguides.js';
import { SKETCH_FOX } from '../../js/sketchfox.js';
import { badgeSpots, badgePart, GOLD, BADGE } from '../../js/craftart.js';
import { execFileSync } from 'node:child_process';

const out = (process.argv[2] || 'previews/craftguides').replace(/\/$/, '');
fs.mkdirSync(out, { recursive: true });
const day = TEST_DAY;
const buddy = { species: 'fox', outfit: { background: 'bg-meadow' } };
const guide = pixelBuddyGuide({ buddy });
const last = guide.steps.length - 1;

function family() {
  const s = emptyState();
  s.settings.pinHash = fallbackHash('kidquest:1234');
  s.settings.sound = false;
  s.settings.questView = 'village';
  s.kids.push({ id: 'kid_ava', name: 'Ava', color: '#ff6b6b', tasks: defaultTasks(), startDate: day, seenUnlocks: [], seenMoves: [], owned: [], spent: 0, buddy });
  return s;
}

const site = await serve('.');
const browser = await chromium.launch();
const errors = [];

async function closeModals(page) {
  for (let i = 0; i < 6 && await page.locator('#modal:not([hidden])').count(); i += 1) {
    const close = page.locator('#modal [data-action="modal-close"]');
    if (await close.count()) await close.first().click(); else await page.keyboard.press('Escape');
    await page.clock.runFor(400);
  }
}
/** Runs the page's clock on in small steps until check() holds in the page (or 30 s of its time pass). */
async function until(page, check, arg, what) {
  for (let t = 0; t < 30000; t += 250) {
    if (await page.evaluate(check, arg)) return;
    await page.clock.runFor(250);
  }
  assert.fail(`never happened: ${what}`);
}
const tap = (page, sel) => page.evaluate((q) => document.querySelector(q).click(), sel);
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v1')).kids.find((k) => k.id === 'kid_ava').craft);
const shot = (page, name) => page.screenshot({ path: `${out}/${name}.png` });
const stepNow = (page) => page.evaluate(() => Number(document.querySelector('.guide-step')?.dataset.step ?? -1));

/** The colors of the stitched edge of the badge in place i, read off the room's canvas. */
const SPOTS = badgeSpots();
const EDGE = [];
for (let bx = 0; bx < BADGE; bx += 1) for (let by = 0; by < BADGE; by += 1) if (badgePart(bx, by) === 'edge') EDGE.push([bx, by]);
const badgeEdge = (page, i) => page.evaluate(([{ x, y }, edge]) => {
  const ctx = document.querySelector('.craft-house[data-live] .house-room').getContext('2d');
  const hex = (d) => `#${[d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  return edge.map(([bx, by]) => hex(ctx.getImageData(x + bx, y + by, 1, 1).data));
}, [SPOTS[i], EDGE]);
const isGold = (cs) => cs.every((c) => GOLD.includes(c));
const noGold = (cs) => cs.every((c) => !GOLD.includes(c));
/** Each page's size in points, read from the PDF's MediaBox entries (Chromium writes one per page). */
const pageSizes = (pdf) => [...pdf.toString('latin1').matchAll(/\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/g)]
  .map((m) => [Math.round(m[3] - m[1]), Math.round(m[4] - m[2])]);
/** Prints the open print view both ways (the page's own size, and Playwright's defaults): n upright Letter pages. */
async function printsUpright(page, n, what, path) {
  for (const opts of [{ preferCSSPageSize: true }, {}]) {
    const pdf = await page.pdf({ printBackground: true, ...opts, ...(path && opts.preferCSSPageSize ? { path } : {}) });
    const sizes = pageSizes(pdf);
    assert.equal(sizes.length, n, `${what}: ${n} page(s) (${JSON.stringify(opts)})`);
    for (const sz of sizes) assert.deepEqual(sz, [612, 792], `${what}: upright Letter (${JSON.stringify(opts)})`);
  }
}

const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_|net::/.test(m.text())) errors.push(m.text()); });
// a pretend screen wake lock, to see it taken and let go
await page.addInitScript(() => {
  window.__wake = { held: 0, taken: 0 };
  Object.defineProperty(navigator, 'wakeLock', {
    configurable: true,
    value: { request: async () => { window.__wake.held += 1; window.__wake.taken += 1; return { release: async () => { window.__wake.held -= 1; }, addEventListener() {} }; } },
  });
});
await page.clock.install({ time: at(day, '16:00') });
await page.goto(site.url);
await page.evaluate(([s, d]) => { localStorage.setItem('kidquest.v1', JSON.stringify(s)); localStorage.setItem('kidquest.house', JSON.stringify({ kid_ava: { day: d, inside: false, place: 'out' } })); localStorage.setItem('kidquest.night', 'day'); }, [family(), day]);
await page.reload();
await openKid(page, '[data-action="open-kid"][data-id="kid_ava"]');
await page.clock.runFor(1500);
await closeModals(page);

// into the Craft House, and to the guides spot: the shelf opens
await tap(page, '.v-craft');
await until(page, () => Boolean(document.querySelector('.craft-house')), null, 'the buddy walks in');
await page.clock.runFor(600);
await tap(page, '.c-station[data-spot="guides"]');
await until(page, () => Boolean(document.querySelector('.guide-shelf')), null, 'the guide shelf opens');
assert.equal(await page.locator('.guide-card').count(), 7, 'the seven real guides (the two games too), no placeholders');
assert.match(await page.locator('.guide-card[data-id="pixel-buddy"] b').first().textContent(), /Pixel buddy on graph paper/);
assert.match(await page.locator('.guide-card[data-id="sketch-fox"] b').first().textContent(), /Sketch a fox from shapes/);
assert.match(await page.locator('.guide-card[data-id="stopper-knots"] b').first().textContent(), /Overhand and figure-eight/);
assert.match(await page.locator('.guide-card[data-id="square-knot"] b').first().textContent(), /Square knot/);
assert.match(await page.locator('.guide-card[data-id="bowline"] b').first().textContent(), /Bowline/);
assert.equal(await page.locator('.guide-mark').count(), 0, 'not done yet');
assert.equal(await page.evaluate(() => window.__wake.held), 0, 'the shelf alone does not hold the screen');

// the guide: the "What you need" card first
await page.click('.guide-card[data-id="pixel-buddy"] .guide-go');
await page.waitForSelector('.guide-step.need');
assert.equal(await stepNow(page), 0);
assert.match(await page.locator('.gd-words b').textContent(), /What you need/);
assert.equal(await page.locator('.gd-back[disabled]').count(), 1, 'no Back on the first card');
await until(page, () => window.__wake.held === 1, null, 'the screen is held awake while the guide is open');
await page.clock.runFor(1500);
await shot(page, '2-what-you-need');
// the picture fills most of the screen
const pic = await page.locator('.gd-pic').boundingBox();
assert.ok(pic.height > 800 * 0.5, `the picture is big (${pic.height}px tall)`);

// Next to the end, with one Back on the way
for (let i = 1; i <= last; i += 1) {
  await page.click('.gd-next');
  await page.waitForFunction((n) => Number(document.querySelector('.guide-step')?.dataset.step) === n, i);
  const words = (await page.locator('.gd-words p').textContent()).trim();
  assert.equal(words, guide.steps[i].words, `step ${i} says its words`);
  assert.ok(words.split(/\s+/).length <= 14, `step ${i}: at most fourteen words`);
  if (i === 4) {
    await page.clock.runFor(1500);
    await shot(page, '3-color-step');
    await page.click('.gd-back');
    await page.waitForFunction(() => Number(document.querySelector('.guide-step')?.dataset.step) === 3);
    await page.click('.gd-next');
    await page.waitForFunction(() => Number(document.querySelector('.guide-step')?.dataset.step) === 4);
  }
}
assert.equal(await page.locator('.gd-next').count(), 0, 'no Next on the last step');
assert.equal(await page.locator('.gd-did').count(), 1, '"I did it" on the last step');
await page.clock.runFor(1500);
await shot(page, '4-last-step');
assert.equal(await page.evaluate(() => window.__wake.held), 1, 'still awake on the last step');

// "I did it": saved, back on the shelf with the mark, the screen let go
await page.click('.gd-did');
await page.waitForSelector('.guide-shelf');
assert.deepEqual(await saved(page), { guides: { 'pixel-buddy': { d: day } } });
assert.equal(await page.locator('.guide-card[data-id="pixel-buddy"] .guide-mark').count(), 1, 'the mark on the shelf');
assert.equal(await page.evaluate(() => window.__wake.held), 0, 'the screen is let go on the shelf');
await page.clock.runFor(1200);
await shot(page, '1-shelf-done');

// back into the Craft House: the badge is on the wall at once, its thread not gold yet
await tap(page, '[data-action="guides-back"]');
await until(page, () => Boolean(document.querySelector('.craft-house[data-live]')), null, 'back in the Craft House');
assert.equal(await page.locator('.craft-house[data-badges="1"][data-gold="0"]').count(), 1, 'one badge, not seen yet');
const plain = await badgeEdge(page, 0);
assert.ok(noGold(plain), `the badge's edge is not gold yet (${plain})`);
assert.ok(plain.some((c) => c === '#efe4cc'), `pale thread on the badge's edge (${plain})`);
assert.notDeepEqual(await badgeEdge(page, 1), plain, 'nothing in the second place');

// then a reload: the mark stays
await page.reload();
await openKid(page, '[data-action="open-kid"][data-id="kid_ava"]');
await page.clock.runFor(1500);
await closeModals(page);
await tap(page, '.c-station[data-spot="guides"]');
await until(page, () => Boolean(document.querySelector('.guide-shelf')), null, 'the shelf again after a reload');
assert.equal(await page.locator('.guide-card[data-id="pixel-buddy"] .guide-mark').count(), 1, 'the mark is kept');

// ---- Print, from the shelf card: the in-app print view (no new window or tab) ----
const pagesBefore = ctx.pages().length;
await page.click('.guide-card[data-id="pixel-buddy"] .guide-print');
await page.waitForSelector('.gp-print:not([hidden]) .gp-page');
assert.equal(await page.locator('.gp-page').count(), 2, 'the guide, then the practice grid');
assert.equal(await page.locator('.gp-steps .gp-panel').count(), guide.steps.length, 'a panel per step');
assert.equal(ctx.pages().length, pagesBefore, 'no new window or tab');
await page.clock.runFor(800);
await shot(page, '5-print-view');
// under print media: each page is 8.5 x 11 in, every panel inside its page with a real picture
await page.emulateMedia({ media: 'print' });
const fit = await page.evaluate(() => [...document.querySelectorAll('.gp-page')].map((p) => {
  const r = p.getBoundingClientRect();
  const bad = [...p.querySelectorAll('.gp-panel, .gp-blank, .gp-key, .gp-top, .gp-foot')].filter((e) => { const q = e.getBoundingClientRect(); return q.top < r.top - 1 || q.bottom > r.bottom + 1 || q.left < r.left - 1 || q.right > r.right + 1; }).length;
  const pics = [...p.querySelectorAll('.gp-pic svg, .gp-blank svg')].map((e) => e.getBoundingClientRect().height);
  return { w: Math.round(r.width), h: Math.round(r.height), bad, smallest: Math.min(...pics) };
}));
for (const f of fit) {
  assert.deepEqual([f.w, f.h], [816, 1056], 'a page is 8.5 x 11 in');
  assert.equal(f.bad, 0, 'everything inside its page');
  assert.ok(f.smallest > 100, `every picture has room (${f.smallest}px)`);
}
await page.emulateMedia({ media: null }); // (an emulated 'screen' would print with screen styles)
await printsUpright(page, 2, 'the pixel buddy guide', `${out}/print-pixel-buddy.pdf`);
// a plain guide (no extra pages) is one page: the first page alone never spills onto a second
await page.evaluate(() => document.querySelectorAll('.gp-extra').forEach((e) => e.remove()));
await printsUpright(page, 1, 'the guide page alone');
await page.click('.gp-bar [data-action="guide-print-close"]');
await page.waitForSelector('.gp-print[hidden]', { state: 'attached' });
assert.equal(await page.locator('.guide-shelf').count(), 1, 'Back to the shelf');

// ---- the sketching guide: pencil shapes first, the new strokes draw themselves, then pen, then rub out ----
const sketch = GUIDES.find((g) => g.id === 'sketch-fox').make({ buddy });
const cleanAt = 1 + SKETCH_FOX.steps.findIndex((st) => st.clean);
await page.click('.guide-card[data-id="sketch-fox"] .guide-go');
await page.waitForSelector('.guide-step.need');
assert.match(await page.locator('.gd-words p').textContent(), /pencil/);
for (let i = 1; i < sketch.steps.length; i += 1) {
  await page.click('.gd-next');
  await page.waitForFunction((n) => Number(document.querySelector('.guide-step')?.dataset.step) === n, i);
  assert.equal((await page.locator('.gd-words p').textContent()).trim(), sketch.steps[i].words, `sketch step ${i} says its words`);
  const marks = await page.evaluate(() => ({
    fresh: document.querySelectorAll('.gd-pic .gk-draw, .gd-pic .gk-new').length,
    pencil: document.querySelectorAll('.gd-pic [data-style="shape"]').length,
    ink: document.querySelectorAll('.gd-pic [data-style="ink"]').length,
    moving: [...document.querySelectorAll('.gd-pic .gk-draw')].every((e) => getComputedStyle(e).animationName === 'gk-draw'),
  }));
  assert.equal(marks.fresh, SKETCH_FOX.steps[i - 1].strokes.length, `sketch step ${i}: its new strokes are marked`);
  assert.ok(marks.moving, `sketch step ${i}: the new strokes draw themselves`);
  if (i === 1) assert.ok(marks.pencil > 0 && marks.ink === 0, 'the lesson starts in pencil');
  if (i >= cleanAt) assert.equal(marks.pencil, 0, `sketch step ${i}: the pencil is rubbed out`);
  if (i === 3 || i === sketch.steps.length - 1) {
    // with "reduce motion" the strokes are simply there (and the picture is still for its screenshot)
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('.gd-pic .gk-draw')].every((e) => getComputedStyle(e).animationName === 'none' && getComputedStyle(e).strokeDasharray === 'none')), 'reduced motion: every stroke shows at once');
    await shot(page, i === 3 ? '6-sketch-pencil-step' : '7-sketch-last-step');
    await page.emulateMedia({ reducedMotion: null });
  }
}
assert.equal(await page.locator('.gd-did').count(), 1, '"I did it" at the end of the sketch');
await page.click('.gd-head .gd-print');
await page.waitForSelector('.gp-print:not([hidden]) .gp-page');
assert.equal(await page.locator('.gp-page').count(), 1, 'the sketch guide is one page');
assert.equal(await page.locator('.gp-steps .gp-panel').count(), sketch.steps.length, 'a panel per sketch step');
await printsUpright(page, 1, 'the sketch guide', `${out}/print-sketch-fox.pdf`);
await page.click('.gp-bar [data-action="guide-print-close"]');
await page.waitForSelector('.gp-print[hidden]', { state: 'attached' });
await page.click('[data-action="guide-close"]');
await page.waitForSelector('.guide-shelf');
assert.equal(await page.locator('.guide-card[data-id="sketch-fox"] .guide-mark').count(), 0, 'closed without "I did it": no mark');

// ---- the knots guide: rope pictures, the rope laid in a step drawing itself, crossings as they come ----
const knots = GUIDES.find((g) => g.id === 'stopper-knots').make({ buddy });
const crossingsAt = [0, 0, 1, 3, 3, 1, 2, 4, 4]; // the need card, the overhand's four pictures, the figure-eight's four
await page.click('.guide-card[data-id="stopper-knots"] .guide-go');
await page.waitForSelector('.guide-step.need');
assert.match(await page.locator('.gd-words p').textContent(), /rope/);
for (let i = 1; i < knots.steps.length; i += 1) {
  await page.click('.gd-next');
  await page.waitForFunction((n) => Number(document.querySelector('.guide-step')?.dataset.step) === n, i);
  assert.equal((await page.locator('.gd-words p').textContent()).trim(), knots.steps[i].words, `knots step ${i} says its words`);
  const pic = await page.evaluate(() => ({
    rope: document.querySelectorAll('.gd-pic svg.gk-rope').length,
    crossings: document.querySelectorAll('.gd-pic [data-crossing]').length,
    drawing: [...document.querySelectorAll('.gd-pic mask .gk-draw')].map((e) => getComputedStyle(e).animationName),
    arrows: document.querySelectorAll('.gd-pic .rk-arrow').length,
  }));
  assert.equal(pic.rope, 1, `knots step ${i}: a rope picture`);
  assert.equal(pic.crossings, crossingsAt[i], `knots step ${i}: the crossings laid so far`);
  const snug = i === 4 || i === 8;
  assert.deepEqual(pic.drawing, snug ? [] : ['gk-draw'], `knots step ${i}: the rope laid in this step draws itself`);
  assert.equal(pic.arrows > 0, !snug, `knots step ${i}: an arrow for the next move, none on the snug picture`);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await shot(page, `8-knots-step-${i}`);
  await page.emulateMedia({ reducedMotion: null });
}
assert.equal(await page.locator('.gd-did').count(), 1, '"I did it" at the end of the knots');
await page.click('.gd-head .gd-print');
await page.waitForSelector('.gp-print:not([hidden]) .gp-page');
assert.equal(await page.locator('.gp-page').count(), 1, 'the knots guide is one page');
assert.equal(await page.locator('.gp-steps .gp-panel').count(), knots.steps.length, 'a panel per knots step');
await printsUpright(page, 1, 'the knots guide', `${out}/print-stopper-knots.pdf`);
await page.click('.gp-bar [data-action="guide-print-close"]');
await page.waitForSelector('.gp-print[hidden]', { state: 'attached' });
await page.click('[data-action="guide-close"]');
await page.waitForSelector('.guide-shelf');

// ---- the square knot: two ropes (the second green, with dots), two red ends, crossings as they come ----
const square = GUIDES.find((g) => g.id === 'square-knot').make({ buddy });
const squareAt = [0, 0, 2, 2, 4, 6, 6]; // the need card, then the six pictures
await page.click('.guide-card[data-id="square-knot"] .guide-go');
await page.waitForSelector('.guide-step.need');
assert.match(await page.locator('.gd-words p').textContent(), /Two ropes/);
for (let i = 1; i < square.steps.length; i += 1) {
  await page.click('.gd-next');
  await page.waitForFunction((n) => Number(document.querySelector('.guide-step')?.dataset.step) === n, i);
  assert.equal((await page.locator('.gd-words p').textContent()).trim(), square.steps[i].words, `square knot step ${i} says its words`);
  const pic = await page.evaluate(() => ({
    crossings: document.querySelectorAll('.gd-pic [data-crossing]').length,
    drawing: document.querySelectorAll('.gd-pic mask .gk-draw').length,
    arrows: document.querySelectorAll('.gd-pic .rk-arrow').length,
    green: document.querySelectorAll('.gd-pic [stroke="#5fae7e"]').length,
  }));
  assert.equal(pic.crossings, squareAt[i], `square knot step ${i}: the crossings laid so far`);
  const snug = i === 6;
  assert.equal(pic.drawing, snug ? 0 : i === 1 ? 2 : 1, `square knot step ${i}: one rope moves (both are new in the first picture)`);
  assert.equal(pic.arrows > 0, !snug, `square knot step ${i}: an arrow for the next move, none on the snug picture`);
  assert.ok(pic.green > 0, `square knot step ${i}: the green rope is there`);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await shot(page, `9-square-step-${i}`);
  await page.emulateMedia({ reducedMotion: null });
}
assert.equal(await page.locator('.gd-did').count(), 1, '"I did it" at the end of the square knot');
await page.click('.gd-head .gd-print');
await page.waitForSelector('.gp-print:not([hidden]) .gp-page');
assert.equal(await page.locator('.gp-page').count(), 1, 'the square knot is one page');
assert.equal(await page.locator('.gp-steps .gp-panel').count(), square.steps.length, 'a panel per square knot step');
await printsUpright(page, 1, 'the square knot', `${out}/print-square-knot.pdf`);
await page.click('.gp-bar [data-action="guide-print-close"]');
await page.waitForSelector('.gp-print[hidden]', { state: 'attached' });
await page.click('[data-action="guide-close"]');
await page.waitForSelector('.guide-shelf');

// ---- the bowline: one rope, the hole, the rabbit up, around the tree and back down ----
const bowline = GUIDES.find((g) => g.id === 'bowline').make({ buddy });
const bowlineAt = [0, 1, 3, 4, 7, 7]; // the need card, then the five pictures
await page.click('.guide-card[data-id="bowline"] .guide-go');
await page.waitForSelector('.guide-step.need');
for (let i = 1; i < bowline.steps.length; i += 1) {
  await page.click('.gd-next');
  await page.waitForFunction((n) => Number(document.querySelector('.guide-step')?.dataset.step) === n, i);
  assert.equal((await page.locator('.gd-words p').textContent()).trim(), bowline.steps[i].words, `bowline step ${i} says its words`);
  const pic = await page.evaluate(() => ({
    crossings: document.querySelectorAll('.gd-pic [data-crossing]').length,
    drawing: document.querySelectorAll('.gd-pic mask .gk-draw').length,
    arrows: document.querySelectorAll('.gd-pic .rk-arrow').length,
  }));
  assert.equal(pic.crossings, bowlineAt[i], `bowline step ${i}: the crossings laid so far`);
  const snug = i === 5;
  assert.equal(pic.drawing, snug ? 0 : 1, `bowline step ${i}: the rope laid in this step draws itself`);
  assert.equal(pic.arrows > 0, !snug, `bowline step ${i}: an arrow for the next move, none on the snug picture`);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await shot(page, `10-bowline-step-${i}`);
  await page.emulateMedia({ reducedMotion: null });
}
assert.equal(await page.locator('.gd-did').count(), 1, '"I did it" at the end of the bowline');
await page.click('.gd-head .gd-print');
await page.waitForSelector('.gp-print:not([hidden]) .gp-page');
assert.equal(await page.locator('.gp-steps .gp-panel').count(), bowline.steps.length, 'a panel per bowline step');
await printsUpright(page, 1, 'the bowline', `${out}/print-bowline.pdf`);
await page.click('.gp-bar [data-action="guide-print-close"]');
await page.waitForSelector('.gp-print[hidden]', { state: 'attached' });
await page.click('[data-action="guide-close"]');
await page.waitForSelector('.guide-shelf');
// in the viewer too; the back gesture closes the print view and leaves the guide open
await page.click('.guide-card[data-id="pixel-buddy"] .guide-go');
await page.waitForSelector('.guide-step.need');
await page.click('.gd-head .gd-print');
await page.waitForSelector('.gp-print:not([hidden]) .gp-page');
assert.equal(await page.locator('.gp-page').count(), 2);
await page.goBack();
await page.waitForSelector('.gp-print[hidden]', { state: 'attached' });
assert.equal(await page.locator('.guide-step.need').count(), 1, 'still on the guide');
await page.click('[data-action="guide-close"]');
await page.waitForSelector('.guide-shelf');
await tap(page, '[data-action="guides-back"]');
await until(page, () => Boolean(document.querySelector('.craft-house[data-live]')), null, 'in the Craft House again');

// ---- the parent's Today: the "Craft House" card, which adds to no count; "Seen it" ----
await openParents(page);
await page.waitForSelector('[data-pin="1"]');
for (const k of '1234') await page.click(`[data-pin="${k}"]`);
await page.waitForSelector('.screen.parent');
await page.waitForSelector('.craft-seen');
assert.equal(await page.locator('.craft-seen .cs-row').count(), 1);
assert.match(await page.locator('.craft-seen .cs-row').textContent(), /Ava: Pixel buddy on graph paper[\s\S]*Done today/);
assert.equal(await page.locator('.pnav .nb').count(), 0, 'no number on Today: nothing is waiting');
assert.equal(await page.locator('.approve-bar').count(), 0, 'no Approve all');
await page.setViewportSize({ width: 390, height: 844 });
await page.locator('.craft-seen').scrollIntoViewIfNeeded();
await page.clock.runFor(400);
await shot(page, 'parent-card-phone');
await page.setViewportSize({ width: 1280, height: 800 });
await page.click('.craft-seen [data-action="guide-seen"]');
await page.waitForSelector('.craft-seen', { state: 'detached' });
assert.deepEqual(await saved(page), { guides: { 'pixel-buddy': { d: day, ok: day } } });
// back to the kid: the badge's stitching is gold
await page.click('[data-action="parent-exit"]');
await openKid(page, '[data-action="open-kid"][data-id="kid_ava"]');
await page.clock.runFor(1500);
await closeModals(page);
if (!await page.locator('.craft-house').count()) await tap(page, '.v-craft');
await until(page, () => Boolean(document.querySelector('.craft-house[data-live][data-gold="1"]')), null, 'the badge is gold');
const gold = await badgeEdge(page, 0);
assert.ok(isGold(gold), `gold stitching (${gold})`);

await ctx.close();

// ---- pictures: the room with two badges, one gold (the second guide is a stand-in, served into
// this context only), enlarged around the badges, and a PNG of each printed page ----
const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
await ctx2.route('**/js/craftguides.js', async (r) => {
  const res = await r.fetch();
  const body = `${await res.text()}\nGUIDES.push({ id: 'stand-in', title: 'Stand-in', icon: '🦊', blurb: 'A stand-in.', need: 'paper', make: pixelBuddyGuide, badge: { cloth: '#f6e7c8', pic: ['O...O', 'OO.OO', 'OOOOO', '.KOK.', '..W..'], pal: { O: '#e8590c', K: '#2a1838', W: '#ffffff' } } });\n`;
  await r.fulfill({ response: res, body });
});
const p2 = await ctx2.newPage();
p2.on('pageerror', (e) => errors.push(e.message));
await p2.clock.install({ time: at(day, '16:00') });
await p2.goto(site.url);
await p2.evaluate(([s, d]) => { localStorage.setItem('kidquest.v1', JSON.stringify(s)); localStorage.setItem('kidquest.house', JSON.stringify({ kid_ava: { day: d, inside: true, place: 'craft' } })); localStorage.setItem('kidquest.night', 'day'); }, [{ ...family(), kids: family().kids.map((k) => ({ ...k, craft: { guides: { 'pixel-buddy': { d: day, ok: day }, 'stand-in': { d: day } } } })) }, day]);
await p2.reload();
await openKid(p2, '[data-action="open-kid"][data-id="kid_ava"]');
await p2.clock.runFor(1500);
await closeModals(p2);
if (!await p2.locator('.craft-house').count()) await tap(p2, '.v-craft');
await until(p2, () => Boolean(document.querySelector('.craft-house[data-live][data-badges="2"][data-gold="1"]')), null, 'two badges, one gold');
assert.ok(isGold(await badgeEdge(p2, 0)) && noGold(await badgeEdge(p2, 1)), 'the first gold, the second not');
await p2.clock.runFor(1200);
await shot(p2, 'room-two-badges');
const box = await p2.locator('.craft-house .house-room').boundingBox();
const k = box.width / 320;
await p2.screenshot({ path: `${out}/badges-crop.png`, clip: { x: box.x + 132 * k, y: box.y + 2 * k, width: 52 * k, height: 34 * k } });
await ctx2.close();
try {
  execFileSync('convert', [`${out}/badges-crop.png`, '-filter', 'point', '-resize', '400%', `${out}/room-badges-4x.png`]);
  fs.rmSync(`${out}/badges-crop.png`);
  execFileSync('pdftoppm', ['-png', '-r', '100', `${out}/print-pixel-buddy.pdf`, `${out}/print-pixel-buddy-page`]);
  execFileSync('pdftoppm', ['-png', '-r', '150', `${out}/print-stopper-knots.pdf`, `${out}/print-stopper-knots-page`]);
} catch (e) { console.log(`(pictures of the pages skipped: ${e.message.split('\n')[0]})`); }

await browser.close();
site.close();
if (errors.length) { console.log(errors.join('\n')); process.exit(1); }
console.log('craftguides: ok');
