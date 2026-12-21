// The painting guides (js/paintguides.js) on the Craft House's guide shelf, in the real app. A kid
// who has made nothing at the workshop bench sees no painting guides. Ava has a printed Ranger
// Rifleman and has asked for the Ash King: the shelf shows "Paint your figures" with those two
// guides only. The Rifleman's guide steps from "What you need" (the bare print beside the painted
// one, and its paints) to "Varnish, and done!", every step's picture loads, every step's words are
// short; "I painted it!" saves it. Its print is one upright Letter page with a panel per step. On the
// bench's Made tab the printed Rifleman has a "Paint it" button that opens its guide.
// Saves screenshots at 1280 x 800.
// Run: node test/smoke/paintguides.mjs [outDir]
// (needs `ln -s /opt/node-tools/node_modules node_modules` when node_modules is missing)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, fallbackHash } from '../../js/logic.js';
import { STARTER_BAGS } from '../../js/craftmats.js';
import { paintGuide } from '../../js/paintguides.js';
import { TEST_DAY as TODAY, at } from '../helpers/clock.mjs';
import { openKid } from '../helpers/open-kid.mjs';

const out = (process.argv[2] || 'previews/paintguides').replace(/\/$/, '');
fs.mkdirSync(out, { recursive: true });

const site = await serve('.');
const browser = await chromium.launch();
const guide = paintGuide('ranger-rifleman');
const last = guide.steps.length - 1;

const MADE = {
  m1: { r: 'ranger-rifleman', p: 'fire', d: TODAY, s: 'printed', pd: TODAY },
  m2: { r: 'ember-hero', p: 'stride', d: TODAY, s: 'ask' },
};

/** Ava in the Craft House, with what she has made. */
async function inHouse(made) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_|net::/.test(m.text())) errors.push(m.text()); });
  await page.clock.install({ time: at(TODAY, '16:00') });
  await page.goto(site.url);
  const s = emptyState();
  s.settings.pinHash = fallbackHash('kidquest:1234');
  s.settings.sound = false;
  const craft = { starter: { sq: 'rangers', d: '2026-11-01' }, sbag: STARTER_BAGS.rangers, made };
  s.kids.push({ id: 'kid_ava', name: 'Ava', color: '#ff6b6b', tasks: defaultTasks(), startDate: TODAY, seenUnlocks: [], seenMoves: [], owned: [], spent: 0, buddy: { species: 'fox', outfit: { background: 'bg-meadow' } }, craft });
  await page.evaluate(([st, d]) => { localStorage.setItem('kidquest.v1', JSON.stringify(st)); localStorage.setItem('kidquest.house', JSON.stringify({ kid_ava: { day: d, inside: false, place: 'craft' } })); localStorage.setItem('kidquest.night', 'day'); }, [s, TODAY]);
  await page.reload();
  await openKid(page, '[data-action="open-kid"][data-id="kid_ava"]');
  await page.clock.runFor(1500);
  for (let i = 0; i < 6 && await page.locator('#modal:not([hidden])').count(); i += 1) { await page.click('#modal [data-action="modal-close"]'); await page.clock.runFor(400); }
  await page.waitForSelector('.craft-house');
  return { ctx, page, errors };
}
const tap = (page, sel) => page.evaluate((q) => document.querySelector(q).click(), sel);
async function toShelf(page) {
  await page.waitForSelector('.c-station[data-spot="guides"]');
  await tap(page, '.c-station[data-spot="guides"]');
  for (let t = 0; t < 30000 && !await page.locator('.guide-shelf').count(); t += 250) await page.clock.runFor(250);
  await page.waitForSelector('.guide-shelf');
}
/** Every picture the screen shows has loaded (the SVG <image>s are fetched like any other file). */
async function picturesLoad(page, what) {
  const hrefs = await page.evaluate(() => [...document.querySelectorAll('.gd-pic image')].map((i) => i.getAttribute('href')));
  assert.ok(hrefs.length, `${what}: a picture`);
  for (const h of hrefs) {
    const ok = await page.evaluate(async (u) => new Promise((res) => { const im = new Image(); im.onload = () => res(im.naturalWidth > 0); im.onerror = () => res(false); im.src = u; }), h);
    assert.ok(ok, `${what}: ${h} loads`);
  }
}

try {
  // nothing made: no painting guides
  {
    const { ctx, page, errors } = await inHouse({});
    await toShelf(page);
    assert.equal(await page.locator('.guide-sec').count(), 0, 'no "Paint your figures" before a figure is made');
    assert.equal(await page.locator('.guide-card[data-id^="paint-"]').count(), 0, 'no painting guides');
    assert.deepEqual(errors, []);
    await ctx.close();
  }

  // a printed Rifleman and an asked-for Ash King
  const { ctx, page, errors } = await inHouse(MADE);
  await toShelf(page);
  assert.match(await page.locator('.guide-sec').textContent(), /Paint your figures/);
  const ids = await page.locator('.guide-card[data-id^="paint-"]').evaluateAll((els) => els.map((e) => e.dataset.id));
  assert.deepEqual(ids.sort(), ['paint-ember-hero', 'paint-ranger-rifleman'], 'a guide for each figure made, and only those');
  await page.clock.runFor(1500);
  await page.locator('.guide-sec').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${out}/1-shelf.png` });

  // the Rifleman's guide, from "What you need" to the end
  await page.click('.guide-card[data-id="paint-ranger-rifleman"] .guide-go');
  await page.waitForSelector('.guide-step.need');
  assert.match(await page.locator('.gd-words b').textContent(), /What you need/);
  await picturesLoad(page, 'what you need');
  await page.clock.runFor(1200);
  await page.screenshot({ path: `${out}/2-what-you-need.png` });
  for (let i = 1; i <= last; i += 1) {
    await page.click('.gd-next');
    await page.waitForFunction((n) => Number(document.querySelector('.guide-step')?.dataset.step) === n, i);
    assert.equal((await page.locator('.gd-words b').textContent()).trim(), guide.steps[i].title, `step ${i}'s title`);
    const words = (await page.locator('.gd-words p').textContent()).trim();
    assert.equal(words, guide.steps[i].words, `step ${i} says its words`);
    assert.ok(words.split(/\s+/).length <= 14, `step ${i}: at most fourteen words`);
    await picturesLoad(page, `step ${i}`);
    if (i === 4 || i === last - 3) { await page.clock.runFor(1200); await page.screenshot({ path: `${out}/3-step-${i}.png` }); }
  }
  assert.match(await page.locator('.gd-words b').textContent(), /Varnish, and done/);
  assert.match(await page.locator('.gd-did').textContent(), /I painted it!/);
  await page.click('.gd-did');
  await page.waitForSelector('.guide-shelf');
  assert.match(await page.locator('.toast').first().textContent(), /Great paint job! Paint your Ranger Rifleman/);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v1')).kids[0].craft.guides);
  assert.equal(saved['paint-ranger-rifleman'].d, TODAY, '"I painted it!" is saved');
  assert.equal(await page.locator('.guide-card[data-id="paint-ranger-rifleman"] .guide-mark').count(), 1, 'the mark on the shelf');

  // its print: one upright Letter page, a panel per step
  await page.click('.guide-card[data-id="paint-ranger-rifleman"] .guide-print');
  await page.waitForSelector('.gp-print:not([hidden]) .gp-page');
  assert.equal(await page.locator('.gp-page').count(), 1, 'one page');
  assert.equal(await page.locator('.gp-steps .gp-panel').count(), guide.steps.length, 'a panel per step');
  const pdf = await page.pdf({ printBackground: true, preferCSSPageSize: true, path: `${out}/rifleman-guide.pdf` });
  const sizes = [...pdf.toString('latin1').matchAll(/\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/g)].map((m) => [Math.round(m[3] - m[1]), Math.round(m[4] - m[2])]);
  assert.deepEqual(sizes, [[612, 792]], 'one upright Letter page');
  await tap(page, '[data-action="guide-print-close"]');
  await page.waitForSelector('.guide-shelf');

  // the bench's Made tab: "Paint it" on the printed Rifleman opens its guide
  await tap(page, '[data-action="guides-back"]');
  await page.waitForSelector('.craft-house');
  await page.clock.runFor(600);
  await tap(page, '.c-station[data-spot="bench"]');
  for (let t = 0; t < 30000 && !await page.locator('.screen.bench .bn-tabs').count(); t += 250) await page.clock.runFor(250);
  await tap(page, '.bn-tab[data-tab="made"]');
  await page.waitForSelector('.bn-paint');
  assert.equal(await page.locator('.bn-paint').count(), 1, '"Paint it" on the one printed figure (the asked-for one is not on the shelf yet)');
  await page.clock.runFor(800);
  await page.screenshot({ path: `${out}/4-bench-made.png` });
  await page.click('.bn-paint');
  await page.waitForSelector('.guide-step.need');
  assert.match(await page.locator('.gd-title b').textContent(), /Paint your Ranger Rifleman/);
  assert.deepEqual(errors, []);
  await ctx.close();
  console.log(`paint guides ok (${last} steps); screenshots in ${out}`);
} finally {
  await browser.close();
  site.close();
}
