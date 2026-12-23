// The Craft House's page rack (js/craftrack.js) in the real app. A kid walks into the Craft House
// and to the rack, which opens with every page on it marked "New" (each found today: the starters,
// and the rest because each of their critters is in her album) under the
// day's paper line; she opens the fox: the sheet, its fact, Print and "Ask a grown-up". Print
// opens the in-app print view (no new window or tab) with her name on the sheet, one upright
// Letter page; its Print calls the tablet's print screen (stubbed here and counted) and the count
// goes down. The back gesture closes the view. At the family's number (2 here) the paper runs out:
// Print is gone, she asks a grown-up, and the page says it is waiting. All of it is there after a
// reload. On the parent's Today the ask is a row ("Ava asks for a coloring page: ..."); its Print
// opens the same view with Ava's name, printing settles the ask once however often it is pressed,
// and the row is gone after Back. A second ask, after a reload (the rack loads on demand for the
// parent's Today), is answered "Not now" and clears too; after another reload nothing comes back.
// An ocean page has two styles to pick from, and the picked one prints; alive, it swims in water.
// Saves screenshots of the rack and the page at 1280 x 800 and 412 x 915, and the print view.
// Run: node test/smoke/craftrack.mjs [outDir]
// (needs `ln -s /opt/node-tools/node_modules node_modules` when node_modules is missing)
import { chromium } from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, fallbackHash, dayOfWeek } from '../../js/logic.js';
import { openKid, openParents } from '../helpers/open-kid.mjs';
import { TEST_DAY, at } from '../helpers/clock.mjs';
import { PAGES, PATTERNED } from '../../js/craftpages.js';
import { partMasks } from '../../js/craftpage.js';
import { pack } from '../../js/pagescan.js';
import { SET_NAMES, askKey } from '../../js/craftrack.js';

const out = (process.argv[2] || 'previews/craftrack').replace(/\/$/, '');
fs.mkdirSync(out, { recursive: true });
const day = TEST_DAY;
const weekday = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][dayOfWeek(day)];
const FOX = PAGES.find((p) => p.id === 'oak-fox');
const KEY = askKey(FOX.id);
const PER_DAY = 2;
const CHORES = (p) => p.find === 'chores' || (p.kind === 'home' && PAGES.every((a) => a.home !== p.id || a.find === 'chores'));   // the ocean's other pages hide in chores, and the coral reef comes with the first animal that lives in it
const THERE = PAGES.filter((p) => !CHORES(p));

function family() {
  const s = emptyState();
  s.settings.pinHash = fallbackHash('kidquest:1234');
  s.settings.sound = false;
  s.settings.questView = 'village';
  s.settings.craftPagesPerDay = PER_DAY;
  // every critter of the album pages photographed: the whole set is on her rack
  const album = Object.fromEntries(PAGES.filter((p) => p.find?.album).map((p) => [p.find.album, { q: 'good', slots: [] }]));
  s.kids.push({ id: 'kid_ava', name: 'Ava', color: '#ff6b6b', tasks: defaultTasks(), startDate: day, seenUnlocks: [], seenMoves: [], owned: [], spent: 0, buddy: { species: 'fox', outfit: { background: 'bg-meadow' } }, critterAlbum: album });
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
const prints = (page) => page.evaluate(() => window.__prints);
const shot = (page, name) => page.screenshot({ path: `${out}/${name}.png` });
const text = async (page, sel) => (await page.locator(sel).first().textContent()).replace(/\s+/g, ' ').trim();
/** Each page's size in points, read from the PDF's MediaBox entries (Chromium writes one per page). */
const pageSizes = (pdf) => [...pdf.toString('latin1').matchAll(/\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/g)]
  .map((m) => [Math.round(m[3] - m[1]), Math.round(m[4] - m[2])]);

/** The open print view prints as one upright Letter page, both with the page's own size and Playwright's defaults. */
async function printsOneLetter(page, what, path) {
  await page.emulateMedia({ media: 'print' });
  const box = await page.evaluate(() => { const r = document.querySelector('.rk-print .cr-page').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
  assert.deepEqual(box, [816, 1056], `${what}: the sheet is 8.5 x 11 in on paper`);
  await page.emulateMedia({ media: null });
  for (const opts of [{ preferCSSPageSize: true }, {}]) {
    const pdf = await page.pdf({ printBackground: true, ...opts, ...(path && opts.preferCSSPageSize ? { path } : {}) });
    assert.deepEqual(pageSizes(pdf), [[612, 792]], `${what}: one upright Letter page (${JSON.stringify(opts)})`);
  }
}

/** From the kid picker (or a kid's screen) into the Craft House and to the rack. */
async function toRack(page, kidId = 'kid_ava') {
  await openKid(page, `[data-action="open-kid"][data-id="${kidId}"]`);
  await page.clock.runFor(1500);
  await closeModals(page);
  if (!await page.locator('.craft-house').count()) await tap(page, '.v-craft');
  await until(page, () => Boolean(document.querySelector('.craft-house[data-live]')), null, 'in the Craft House');
  await page.clock.runFor(600);
  await tap(page, '.c-station[data-spot="rack"]');
  await until(page, () => Boolean(document.querySelector('.page-rack .rack-card')), null, 'the page rack opens');
}
async function toParentsToday(page) {
  await openParents(page);
  await page.waitForSelector('[data-pin="1"], .screen.parent');
  if (await page.locator('[data-pin="1"]').count()) for (const k of '1234') await page.click(`[data-pin="${k}"]`);
  await page.waitForSelector('.screen.parent');
}

const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_|net::/.test(m.text())) errors.push(m.text()); });
// the device's print screen, counted instead of opened
await page.addInitScript(() => { window.__prints = 0; window.print = () => { window.__prints += 1; }; });
await page.clock.install({ time: at(day, '16:00') });
await page.goto(site.url);
await page.evaluate(([s, d]) => { localStorage.setItem('kidquest.v1', JSON.stringify(s)); localStorage.setItem('kidquest.house', JSON.stringify({ kid_ava: { day: d, inside: false, place: 'out' } })); localStorage.setItem('kidquest.night', 'day'); }, [family(), day]);
await page.reload();

// ---- the rack: every page on it, each new, found today ----
await toRack(page);
assert.equal(await page.locator('.rack-card').count(), THERE.length, 'every page there is (each critter of the album pages is in her album) but those only a chore brings');
assert.equal(await page.locator('.rack-card .rack-new').count(), THERE.length, 'each carries "New"');
assert.deepEqual((await page.locator('.rack-set').allTextContents()).map((w) => w.replace(/^\W+/u, '')), Object.values(SET_NAMES), 'Oak Hollow\'s pages, then the ocean\'s');
assert.equal(await text(page, '.page-rack > .rack-paper'), `You can print ${PER_DAY} more pages today.`);
assert.match(await text(page, `.rack-card[data-id="${FOX.id}"] .guide-go`), new RegExp(`${FOX.name}.*Animal`));
assert.ok(await page.locator(`.rack-card[data-id="${FOX.id}"] .rack-thumb svg`).count(), 'the sheet itself, small');
const found = await saved(page);
assert.deepEqual(Object.keys(found.pages).sort(), THERE.map((p) => p.id).sort());
for (const e of Object.values(found.pages)) assert.deepEqual(e, { f: day, p: 0 });
await page.clock.runFor(400);
await shot(page, 'rack-tablet');

// ---- the fox: big, its fact, Print and Ask ----
await page.click(`.rack-card[data-id="${FOX.id}"] .guide-go`);
await page.waitForSelector(`.rack-page[data-id="${FOX.id}"]`);
assert.equal(await text(page, '.rk-fact'), FOX.fact);
assert.equal(await page.locator('.rk-go').count(), 1);
assert.match(await text(page, '.rk-ask'), /Ask a grown-up to print/);
const sheet = await page.locator('.rk-sheet svg').boundingBox();
assert.ok(sheet.height > 600, `the sheet is big enough to judge (${Math.round(sheet.height)}px tall)`);
await shot(page, 'page-tablet');

// ---- Print: the in-app view with Ava's name, one Letter page; its Print counts a sheet ----
const tabs = ctx.pages().length;
await page.click('.rk-go');
await page.waitForSelector('.rk-print:not([hidden]) .cr-page svg');
assert.equal(ctx.pages().length, tabs, 'no new window or tab');
assert.equal(await page.evaluate(() => history.state?.kqRack), 'print');
const words = await page.evaluate(() => [...document.querySelectorAll('.rk-print .cr-page svg text')].map((t) => t.textContent));
assert.ok(words.includes(SET_NAMES.oak), 'the set name on the sheet');
assert.ok(words.some((w) => w.startsWith("Ava's ")), 'Ava\'s name on the sheet');
assert.match(await text(page, '.rk-print .cr-note'), /Letter paper at full size: scale 100%/);
await printsOneLetter(page, 'the fox for Ava', `${out}/fox-for-ava.pdf`);
await shot(page, 'print-view-tablet');
await page.click('.rk-print [data-action="rack-print-go"]');
assert.equal(await prints(page), 1, 'the print screen once');
assert.deepEqual((await saved(page)).paper, { d: day, n: 1 });
assert.equal((await saved(page)).pages[FOX.id].p, 1);
assert.equal(await page.locator('.rk-print [data-action="rack-print-go"]').count(), 1, 'one sheet left: Print stays');
await page.click('.rk-print [data-action="rack-print-close"]');
await page.waitForSelector('.rk-print', { state: 'hidden' });
assert.equal(await text(page, '.rack-page .rack-paper'), 'You can print 1 more page today.', 'the count went down');
assert.match(await text(page, '.gd-title small'), /Printed once/);

// the last sheet; the back gesture closes the view
await page.click('.rk-go');
await page.waitForSelector('.rk-print:not([hidden]) .cr-page svg');
await page.click('.rk-print [data-action="rack-print-go"]');
assert.equal(await prints(page), 2);
assert.equal(await page.locator('.rk-print [data-action="rack-print-go"]').count(), 0, 'no paper: no Print in the view');
assert.match(await text(page, '.rk-print .rk-out-bar'), /used up/);
await page.goBack();
await page.waitForSelector('.rk-print', { state: 'hidden' });
assert.equal(await page.locator(`.rack-page[data-id="${FOX.id}"]`).count(), 1, 'still on the page');
assert.deepEqual((await saved(page)).paper, { d: day, n: PER_DAY });

// ---- the paper is used up at the family's number: only "Ask a grown-up" is left ----
assert.equal(await page.locator('.rk-go').count(), 0, 'Print is gone');
assert.equal(await text(page, '.rack-page .rack-paper'), 'Your paper for today is used up. More tomorrow.');
await page.click('.rk-ask');
await page.waitForSelector('.rk-asked');
assert.equal(await text(page, '.rk-asked'), `Asked on ${weekday}. Waiting for a grown-up.`);
assert.equal(await page.locator('.rk-ask').count(), 0, 'no second ask for the page');
assert.deepEqual((await saved(page)).asks, { [KEY]: { t: 'page', page: FOX.id, d: day } });
await until(page, () => !document.querySelector('.toast'), null, 'the toast goes');
await shot(page, 'page-asked-tablet');

// ---- the phone size: the page and the rack ----
await page.setViewportSize({ width: 412, height: 915 });
await page.evaluate(() => window.scrollTo(0, 0));
await page.clock.runFor(300);
await shot(page, 'page-phone');
const phoneFit = await page.evaluate(() => {
  const w = document.documentElement.clientWidth;
  return [...document.querySelectorAll('.rack-page .rk-sheet, .rack-page .rk-side, .rack-page .gd-head')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= -1 && r.right <= w + 1; });
});
assert.ok(phoneFit, 'nothing runs off the phone\'s screen');
await page.click('[data-action="rack-close"]');
await page.waitForSelector('.page-rack');
await page.clock.runFor(300);
await shot(page, 'rack-phone');
await page.setViewportSize({ width: 1280, height: 800 });

// ---- a reload keeps it all ----
await page.reload();
await toRack(page);
assert.equal(await text(page, '.page-rack > .rack-paper'), 'Your paper for today is used up. More tomorrow.');
assert.match(await text(page, `.rack-card[data-id="${FOX.id}"] .guide-go`), /Printed 2 times/);
assert.equal(await page.locator(`.rack-card[data-id="${FOX.id}"] .rack-new`).count(), 0, 'printed: no "New"');
await page.click(`.rack-card[data-id="${FOX.id}"] .guide-go`);
await page.waitForSelector('.rk-asked');
await tap(page, '[data-action="rack-close"]');
await page.waitForSelector('.page-rack');
await tap(page, '[data-action="rack-back"]');
await until(page, () => Boolean(document.querySelector('.craft-house[data-live]')), null, 'back in the Craft House');

// ---- the parent's Today: the row; Print opens the view with Ava's name and settles the ask once ----
await toParentsToday(page);
await page.waitForSelector('.craft-asks .ca-row');
assert.equal(await page.locator('.craft-asks .ca-row').count(), 1);
assert.equal(await text(page, '.craft-asks .ca-row .grow'), `Ava asks for a coloring page: ${FOX.name} (${PER_DAY} of ${PER_DAY} sheets used today)`);
await page.setViewportSize({ width: 412, height: 915 });
await page.locator('.craft-asks').scrollIntoViewIfNeeded();
await page.clock.runFor(300);
await shot(page, 'parent-row-phone');
await page.click('.craft-asks [data-action="rack-ask-print"]');
await page.waitForSelector('.rk-print:not([hidden]) .cr-page svg');
const parentWords = await page.evaluate(() => [...document.querySelectorAll('.rk-print .cr-page svg text')].map((t) => t.textContent));
assert.ok(parentWords.some((w) => w.startsWith("Ava's ")), 'Ava\'s name on the parent\'s print too');
await shot(page, 'print-view-phone');
await page.setViewportSize({ width: 1280, height: 800 });
await printsOneLetter(page, 'the parent\'s print');
const before = await prints(page);
await page.click('.rk-print [data-action="rack-print-go"]');
await page.click('.rk-print [data-action="rack-print-go"]');
assert.equal(await prints(page), before + 2, 'the print screen each time');
let craft = await saved(page);
assert.deepEqual(craft.asks, {}, 'the ask is settled');
assert.deepEqual(craft.paper, { d: day, n: PER_DAY + 1 }, 'counted once, however often printed');
assert.equal(craft.pages[FOX.id].p, 3);
await page.click('.rk-print [data-action="rack-print-close"]');
await page.waitForSelector('.rk-print', { state: 'hidden' });
assert.equal(await page.locator('.craft-asks').count(), 0, 'the row is gone');

// ---- a second ask: after a reload (the rack loads for the parent's Today on its own), "Not now" ----
await page.click('[data-action="parent-exit"]');
await toRack(page);
await page.click(`.rack-card[data-id="${FOX.id}"] .guide-go`);
await page.click('.rk-ask');
await page.waitForSelector('.rk-asked');
await page.reload();
await toParentsToday(page);
await page.waitForSelector('.craft-asks .ca-row');
assert.match(await text(page, '.craft-asks .ca-row .grow'), new RegExp(`\\(${PER_DAY + 1} of ${PER_DAY} sheets used today\\)`));
await page.click('.craft-asks [data-action="rack-ask-no"]');
await page.waitForSelector('.craft-asks', { state: 'detached' });
craft = await saved(page);
assert.deepEqual(craft.asks, {}, '"Not now" removes the ask');
assert.deepEqual(craft.paper, { d: day, n: PER_DAY + 1 }, 'and counts nothing');

// ---- and after another reload nothing comes back ----
await page.reload();
await toParentsToday(page);
await page.clock.runFor(1500);
assert.equal(await page.locator('.craft-asks').count(), 0, 'no row after a reload');
craft = await saved(page);
assert.deepEqual(craft.asks, {});
assert.deepEqual(craft.pages[FOX.id], { f: day, p: 3 });

// ---- the family's number in Settings, beside the allowance: a whole number from 1 to 10 ----
await page.click('[data-action="tab"][data-tab="settings"]');
await page.waitForSelector('.craft-paper input[data-craft-pages]');
assert.match(await text(page, '.craft-paper label'), /Coloring pages a kid may print each day/);
assert.equal(await page.inputValue('.craft-paper input[data-craft-pages]'), String(PER_DAY));
const setPages = async (v) => { await page.fill('.craft-paper input[data-craft-pages]', v); await page.dispatchEvent('.craft-paper input[data-craft-pages]', 'change'); };
const setting = () => page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v1')).settings.craftPagesPerDay);
await setPages('4');
assert.equal(await setting(), 4);
await setPages('15');
assert.equal(await setting(), 10, 'at most 10');
assert.equal(await page.inputValue('.craft-paper input[data-craft-pages]'), '10');
await setPages('0');
assert.equal(await setting(), 1, 'at least 1');
await page.locator('.craft-paper').scrollIntoViewIfNeeded();
await shot(page, 'settings-row-tablet');

await ctx.close();

// ---- sharing on a shared screen: Ava gives Ben a page he has not found; it is on his rack ----
const TAIL = PAGES.find((p) => p.id === 'oak-cottontail');
const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const page2 = await ctx2.newPage();
page2.on('pageerror', (e) => errors.push(e.message));
await page2.clock.install({ time: at(day, '16:00') });
await page2.goto(site.url);
const two = family();
two.kids.push({ ...structuredClone(two.kids[0]), id: 'kid_ben', name: 'Ben', color: '#4dabf7', critterAlbum: {} });
await page2.evaluate(([s, d]) => {
  localStorage.setItem('kidquest.v1', JSON.stringify(s));
  localStorage.setItem('kidquest.house', JSON.stringify({ kid_ava: { day: d, inside: false, place: 'out' }, kid_ben: { day: d, inside: false, place: 'out' } }));
  localStorage.setItem('kidquest.night', 'day');
}, [two, day]);
await page2.reload();
await toRack(page2);
await tap(page2, `.rack-card[data-id="${FOX.id}"] .guide-go`);
await page2.waitForSelector('.rack-page');
assert.equal(await page2.locator('.rk-share').count(), 0, 'a page Ben has (a starter): no share row');
await tap(page2, '[data-action="rack-close"]');
// ---- an ocean page comes in two styles: the kid's pick is kept, and it is what prints ----
const SEA = PATTERNED.find((p) => p.id === 'reef-turtle');
assert.equal(await page2.locator('.rk-style').count(), 0, 'a page with one drawing has no styles');
await tap(page2, `.rack-card[data-id="${SEA.id}"] .guide-go`);
await page2.waitForSelector('.rk-style');
const styles = async (sel) => (await page2.locator(sel).allTextContents()).map((w) => w.replace(/^\W+/u, ''));
assert.deepEqual(await styles('.rk-style'), ['True to nature', 'Patterned']);
assert.deepEqual(await styles('.rk-style.on'), ['True to nature']);
const nature = await page2.locator('.rk-sheet').innerHTML();
await page2.evaluate(() => window.scrollTo(0, 0));
await shot(page2, 'ocean-nature-tablet');
await tap(page2, '.rk-style:not(.on)');
await until(page2, () => /Patterned/.test(document.querySelector('.rk-style.on')?.textContent), null, 'patterned is picked');
assert.notEqual(await page2.locator('.rk-sheet').innerHTML(), nature, 'the other drawing shows');
assert.equal((await saved(page2)).pages[SEA.id].s, 'patterned');
await shot(page2, 'ocean-patterned-tablet');
await page2.setViewportSize({ width: 412, height: 915 });
await page2.clock.runFor(300);
await shot(page2, 'ocean-patterned-phone');
await page2.setViewportSize({ width: 1280, height: 800 });
await page2.click('.rk-go');
await page2.waitForSelector('.rk-print:not([hidden]) .cr-page svg');
assert.equal(await page2.evaluate(() => document.querySelector('.rk-print .cr-page svg').innerHTML.includes('Coral Cove')), true, 'Coral Cove on the sheet');
await printsOneLetter(page2, 'the patterned turtle', `${out}/turtle-patterned.pdf`);
await page2.click('.rk-print [data-action="rack-print-close"]');
await page2.waitForSelector('.rk-print', { state: 'hidden' });
await tap(page2, '[data-action="rack-close"]');
await page2.evaluate(() => document.querySelectorAll('.rack-set')[1].scrollIntoView());
await page2.clock.runFor(300);
await shot(page2, 'ocean-rack-tablet');

await tap(page2, `.rack-card[data-id="${TAIL.id}"] .guide-go`);
await page2.waitForSelector('.rk-share-go[data-to="kid_ben"]');
assert.equal(await text(page2, '.rk-share-title'), 'Share this page with');
assert.equal(await text(page2, '.rk-share-go'), '🎁 Ben');
await tap(page2, '.rk-share-go[data-to="kid_ben"]');
await page2.waitForSelector('.rk-shared');
assert.equal(await text(page2, '.rk-shared'), '✓ Ben has it');
await shot(page2, 'share-row');
const ben = () => page2.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v1')).kids.find((k) => k.id === 'kid_ben').craft);
assert.deepEqual((await ben()).shared, { [TAIL.id]: { from: 'kid_ava', d: day } });
await page2.reload();
await toRack(page2, 'kid_ben');
assert.equal(await page2.locator(`.rack-card[data-id="${TAIL.id}"] .rack-new`).count(), 1, 'on his rack, new');
await tap(page2, `.rack-card[data-id="${TAIL.id}"] .guide-go`);
await page2.waitForSelector('.rk-from');
assert.equal(await text(page2, '.rk-from'), '🎁 Ava shared this page with you.');
await shot(page2, 'shared-page');
await ctx2.close();

// ---- a living ocean animal swims in water on its page and on the rack; the jump buttons lead to its set ----
const docOf = (t, colors) => {   // a kept picture of the page colored part by part (as craftalive.js artDoc keeps a scan)
  const m = partMasks(t); const color = (i) => colors[t.parts[i].id] || colors['*']; const pal = [...new Set(t.parts.map((p, i) => color(i)))];
  const px = new Uint8Array(m.w * m.h); for (let j = 0; j < px.length; j += 1) if (m.owner[j]) px[j] = pal.indexOf(color(m.owner[j] - 1)) + 1;
  return { ...pack({ lookA: { w: m.w, h: m.h, pal, px }, name: null, snack: null }), n: t.n, b: {} };
};
const GREENS = { '*': '#6fae5a', shell: '#8a5a2b', head: '#8fc46a' };
const ctx3 = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const page3 = await ctx3.newPage();
page3.on('pageerror', (e) => errors.push(e.message));
await page3.clock.install({ time: at(day, '16:00') });
await page3.goto(site.url);
const swims = structuredClone(two); swims.kids[0].craft = { pages: { [SEA.id]: { f: day, p: 1, s: 'patterned', a: 1, d: day } } };
await page3.evaluate(async ([s, d, doc]) => {
  localStorage.setItem('kidquest.v1', JSON.stringify(s));
  localStorage.setItem('kidquest.house', JSON.stringify({ kid_ava: { day: d, inside: false, place: 'out' }, kid_ben: { day: d, inside: false, place: 'out' } }));
  localStorage.setItem('kidquest.night', 'day');
  await new Promise((done, fail) => {
    const req = indexedDB.open('kidquest-craft', 1); req.onupgradeneeded = () => req.result.createObjectStore('art'); req.onerror = () => fail(req.error);
    req.onsuccess = () => { const db = req.result; const tx = db.transaction('art', 'readwrite'); tx.objectStore('art').put({ rev: 1, doc }, 'kid_ava|reef-turtle'); tx.oncomplete = () => { db.close(); done(); }; tx.onerror = () => fail(tx.error); };
  });
}, [swims, day, docOf(SEA, GREENS)]);
await page3.reload();
await toRack(page3);
await page3.evaluate(() => window.scrollTo(0, 0));
assert.deepEqual((await page3.locator('.rack-jumps button').allTextContents()).map((w) => w.replace(/^\W+/u, '')), ['Oak Hollow: 16 pages', 'Coral Cove: 4 pages']);
await page3.click('.rack-jumps [data-set="reef"]');
await page3.waitForFunction(() => { const r = document.querySelector('.rack-set[data-set="reef"]').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; });
await until(page3, () => Boolean(document.querySelector('.rack-card[data-id="reef-turtle"] [data-alive-mini] canvas')), null, 'the turtle is alive on the rack');
await page3.clock.runFor(600);
await shot(page3, 'ocean-alive-rack-tablet');
await page3.click(`.rack-card[data-id="${SEA.id}"] .guide-go`);
await until(page3, () => Boolean(document.querySelector('[data-alive-big] canvas')), null, 'the turtle swims on its page');
await page3.clock.runFor(1500);
assert.equal(await text(page3, '.rk-lives'), 'It lives in Coral Cove, out the back door.');
const fits = () => page3.evaluate(() => {
  const w = document.documentElement.clientWidth; const side = document.querySelector('.rk-side');
  return [...document.querySelectorAll('.rack-page .rk-sheet, .rack-page .rk-side > *, .rack-page .gd-head')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= -1 && r.right <= w + 1; })
    && (side.scrollHeight <= side.clientHeight + 1 || getComputedStyle(side).overflowY === 'auto' || w < 900);
});
assert.ok(await fits(), 'the water, the styles and the buttons all fit');
await shot(page3, 'ocean-alive-tablet');
await page3.setViewportSize({ width: 412, height: 915 });
await page3.clock.runFor(600);
await page3.evaluate(() => document.querySelector('.rk-alive').scrollIntoView());
assert.ok(await fits(), 'and on a phone');
await shot(page3, 'ocean-alive-phone');
await page3.setViewportSize({ width: 1280, height: 800 });
await tap(page3, '[data-action="rack-close"]');
await page3.waitForFunction(() => { const r = document.querySelector('.rack-set[data-set="reef"]')?.getBoundingClientRect(); return r && r.top >= 0 && r.top < innerHeight; }, null, { timeout: 5000 });
await ctx3.close();
await browser.close();
site.close();
if (errors.length) { console.log(errors.join('\n')); process.exit(1); }
console.log('craftrack: ok');
