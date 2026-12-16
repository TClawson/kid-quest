// The Craft House's guide shelf (js/craftguides.js) in the real app: the buddy walks into the
// Craft House and to the guides spot, which opens the shelf; the kid opens "Pixel buddy on graph
// paper", reads the "What you need" card, steps through to the end with Next (and once Back),
// and taps "I did it": the day is saved in kid.craft.guides, the shelf comes back with its mark,
// and the mark is still there after a reload. While the guide is open the screen is held awake.
// Saves screenshots at 1280 x 800.
// Run: node test/smoke/craftguides.mjs [outDir]
// (needs `ln -s /opt/node-tools/node_modules node_modules` when node_modules is missing)
import { chromium } from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, fallbackHash } from '../../js/logic.js';
import { openKid } from '../helpers/open-kid.mjs';
import { TEST_DAY, at } from '../helpers/clock.mjs';
import { pixelBuddyGuide } from '../../js/guidekit.js';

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
assert.equal(await page.locator('.guide-card').count(), 1, 'one real guide, no placeholders');
assert.match(await page.locator('.guide-card b').textContent(), /Pixel buddy on graph paper/);
assert.equal(await page.locator('.guide-mark').count(), 0, 'not done yet');
assert.equal(await page.evaluate(() => window.__wake.held), 0, 'the shelf alone does not hold the screen');

// the guide: the "What you need" card first
await page.click('.guide-card[data-id="pixel-buddy"]');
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

// back into the Craft House, then a reload: the mark stays
await tap(page, '[data-action="guides-back"]');
await until(page, () => Boolean(document.querySelector('.craft-house')), null, 'back in the Craft House');
await page.reload();
await openKid(page, '[data-action="open-kid"][data-id="kid_ava"]');
await page.clock.runFor(1500);
await closeModals(page);
await tap(page, '.c-station[data-spot="guides"]');
await until(page, () => Boolean(document.querySelector('.guide-shelf')), null, 'the shelf again after a reload');
assert.equal(await page.locator('.guide-card[data-id="pixel-buddy"] .guide-mark').count(), 1, 'the mark is kept');

await ctx.close();
await browser.close();
site.close();
if (errors.length) { console.log(errors.join('\n')); process.exit(1); }
console.log('craftguides: ok');
