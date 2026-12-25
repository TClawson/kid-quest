// The Florida Keys in the real app:
// - the boat takes the buddy to an island with no bridge, and home again when something there is tapped
// - the Hemingway House's sign opens its history, page by page
// - a dive to the shipwreck brings up the day's find: saved, and to be read about on the porch
// - the buoy's show, the old man and the sea, plays from the first wave to the last with no errors, and
//   the map is back afterwards with its lasting glow on it
// Run: node test/smoke/keys-app.mjs [outDir] (with a folder it leaves pictures there)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { serve } from '../helpers/serve.mjs';
import { addDays, emptyState, defaultTasks, dateKey } from '../../js/logic.js';
import { openKid, closePops } from '../helpers/open-kid.mjs';

const out = process.argv[2];
if (out) fs.mkdirSync(out, { recursive: true });
const site = await serve('.');
const browser = await chromium.launch();
const errors = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: new Date(`${dateKey()}T15:00:00`) });
  await page.goto(site.url);
  const saved = emptyState();
  saved.settings.pinHash = 'sha256:test';
  saved.settings.sound = false;
  saved.kids.push({ id: 'kid_ava', name: 'Ava', color: '#1c7ed6', tasks: defaultTasks(), startDate: addDays(dateKey(), -9), owned: ['bg-keys'], buddy: { species: 'fox', outfit: { background: 'bg-keys' } } });
  for (let i = 2; i <= 5; i += 1) saved.log[addDays(dateKey(), -i)] = { kid_ava: { tasks: {}, chest: { tier: 'silver', kind: 'piece', map: 'bg-keys' } } }; // its treasure map is whole
  await page.evaluate((s) => { localStorage.setItem('kidquest.v1', JSON.stringify(s)); localStorage.setItem('kidquest.night', 'day'); }, saved);
  await page.reload();
  const run = async (ms) => { for (let t = 0; t < ms; t += 500) await page.clock.runFor(500); };
  await openKid(page);
  await page.waitForSelector('.village .v-life');
  for (let i = 0; i < 6; i += 1) { await closePops(page); await run(500); }
  const shot = async (name) => { if (out) await page.screenshot({ path: `${out}/keys-${name}.png` }); };
  /** Tap the map at a spot of the village (in map pixels). */
  const tap = (x, y) => page.evaluate(([X, Y]) => {
    const life = document.querySelector('.village .v-life');
    const r = life.getBoundingClientRect();
    const s = r.width / 448;
    life.parentElement.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: r.left + X * s, clientY: r.top + Y * s }));
  }, [x, y]);
  const boat = () => page.evaluate(() => { const s = document.querySelector('.village').mapLife.state; return { dock: s.boat.dock, riding: Boolean(s.ride) }; });
  const until = async (ok, what, ms = 40000) => {
    for (let t = 0; t < ms; t += 500) { if (await ok()) return; await page.clock.runFor(500); }
    assert.fail(`${what} (waited ${ms / 1000} s): ${JSON.stringify(await boat())}`);
  };

  // over to the deer's island by boat
  const home = (await boat()).dock;
  await tap(110, 820);
  await until(async () => (await boat()).riding, 'the buddy gets in the boat');
  await shot('ride');
  await until(async () => { const b = await boat(); return !b.riding && b.dock !== home; }, 'the boat lands at the deer island');
  await run(3000);
  await shot('deer');
  // and home again for something on the big island
  await tap(336, 574);
  await until(async () => (await boat()).riding, 'the boat takes the buddy home');
  await until(async () => !(await boat()).riding, 'the boat is home');
  await run(9000);
  console.log('ok the boat goes out to an island and back');

  // the history sign
  await tap(282, 552);
  await until(() => page.locator('[data-v="more"]').count(), 'the sign opens');
  await shot('sign');
  let pages = 1;
  while (await page.locator('[data-v="more"]').count() && pages < 12) { await page.locator('[data-v="more"]').first().evaluate((b) => b.click()); await run(500); pages += 1; }
  assert.ok(pages > 1, 'the sign has pages to turn');
  console.log(`ok the history sign has ${pages} pages`);
  await run(1000);
  await closePops(page);
  await page.evaluate(() => { [...document.querySelectorAll('[data-v="bye"]')].at(-1)?.click(); });
  await run(1000);

  // the shipwreck: one find a day, kept with the day
  const finds = () => page.evaluate(() => { const { log } = JSON.parse(localStorage.getItem('kidquest.v1')); return Object.values(log).map((d) => d.kid_ava?.wreck?.id).filter(Boolean); });
  await tap(330, 806);
  await until(async () => (await finds()).length === 1, 'a dive brings up a find', 90000);
  await shot('find');
  await until(() => page.evaluate(() => !document.querySelector('.village').mapLife.state.snorkel), 'the buddy is back in the boat');
  await tap(336, 574);
  await until(async () => (await boat()).riding, 'the boat takes the find home');
  await until(async () => !(await boat()).riding, 'the boat is home with the find');
  await run(3000);
  await tap(328, 532);
  await until(async () => (await page.locator('.v-dialog').allTextContents()).some((t) => t.includes('1 of 10')), 'the porch tells about the find');
  await shot('porch');
  assert.equal((await finds()).length, 1);
  console.log('ok a dive to the wreck brings a find to the porch');

  // the show, all of it
  await closePops(page);
  await page.evaluate(() => { [...document.querySelectorAll('[data-v="bye"]')].at(-1)?.click(); });
  await run(1500);
  const showing = () => page.locator('canvas.map-show').count();
  await page.evaluate(() => document.querySelector('.v-landmark').click());
  await until(showing, 'the show starts');
  const seen = new Set();
  for (let t = 0; t < 27; t += 1) {
    await run(1000);
    if (t === 11) await shot('leap');
    seen.add(await page.evaluate(() => { const c = document.querySelector('canvas.map-show'); if (!c) return ''; const x = c.getContext('2d'); return [0.2, 0.5, 0.8].map((k) => x.getImageData(Math.round(c.width * k), Math.round(c.height * k * 0.6), 1, 1).data.join()).join('|'); }));
  }
  assert.ok(seen.size > 12, `the show moves on (${seen.size} pictures)`);
  await until(async () => !(await showing()), 'the show ends', 6000);
  assert.equal(await page.locator('.v-linger.low').count(), 1, 'its glow stays');
  await shot('after');
  console.log('ok the old man and the sea plays to the end');

  assert.deepEqual(errors, []);
  console.log('no errors');
} finally {
  await browser.close();
  site.close();
}
