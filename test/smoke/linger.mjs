// What a map's show leaves behind (linger.js):
// - before the show there is no lasting layer; after the show the village has its two canvases
//   (.v-linger.low over the land, .v-linger.high over everything) and .linger-on
// - the Great Oak's fireflies are drawn on the high canvas; the fjord's lights on the bay are
//   drawn on the low one, and the lighthouse's beam on the high one
// - it is kept on for the kid (what a redraw of the village mounts again from)
// - it lasts the rest of the day: after coming back out of the house and after the app is opened
//   again; a day later it is gone
// - every other map's layer comes after its show and draws something, with no page errors
// Run: node test/smoke/linger.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../helpers/serve.mjs';
import { parentFamily } from '../helpers/parent-family.mjs';
import { closePops } from '../helpers/open-kid.mjs';
import { addDays } from '../../js/logic.js';
import { TEST_DAY } from '../helpers/clock.mjs';

const DAY = TEST_DAY;

/** Ayden on this map with its treasure map finished (four pieces), so its landmark stands. */
function family(theme) {
  const s = parentFamily(DAY, new Date(`${DAY}T16:30:00`).getTime());
  const k = s.kids[0];
  k.buddy.outfit.background = theme;
  k.owned = [...new Set([...(k.owned || []), theme])];
  for (let i = 2; i <= 5; i += 1) {
    const key = addDays(DAY, -i);
    s.log[key] ||= {};
    s.log[key].kid_ayden ||= { tasks: {} };
    s.log[key].kid_ayden.chest = { tier: 'silver', kind: 'piece', map: theme };
  }
  return s;
}

/** How many pixels of each lasting canvas have something drawn. */
const drawn = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.v-linger')].map((c) => {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i]) n += 1;
  return [c.classList.contains('low') ? 'low' : 'high', n];
})));

/** Lets the page's clock run in steps until ready() holds (or ms have gone by). */
async function until(page, ready, ms, what) {
  for (let t = 0; t <= ms; t += 500) {
    if (await ready()) return;
    await page.clock.runFor(500);
  }
  assert.fail(`timed out waiting for ${what}`);
}

const site = await serve('.');
const browser = await chromium.launch();
const errors = [];
try {
  for (const theme of ['bg-meadow', 'bg-fjord']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.clock.install({ time: new Date(`${DAY}T16:30:00`) });
    await page.goto(site.url);
    await page.evaluate((s) => { localStorage.setItem('kidquest.v1', JSON.stringify(s)); localStorage.setItem('kidquest.night', 'day'); }, family(theme));
    await page.reload();
    await page.waitForSelector('[data-action="open-kid"], .screen.kid');
    if (await page.locator('[data-action="open-kid"][data-id="kid_ayden"]').count()) await page.click('[data-action="open-kid"][data-id="kid_ayden"]');
    await page.waitForSelector('.village .v-landmark');
    for (let i = 0; i < 8; i += 1) { await closePops(page); await page.clock.runFor(300); }

    assert.equal(await page.locator('.v-linger').count(), 0, `${theme}: no lasting layer before the show`);
    // the buddy walks to the landmark and the show plays when it gets there
    await page.evaluate(() => document.querySelector('.v-landmark').click());
    await until(page, () => page.locator('.v-linger.low').count().then((n) => n === 1), 30000, `${theme}: the lasting layer`);
    assert.equal(await page.locator('.v-linger.high').count(), 1, `${theme}: the high canvas is there too`);
    assert.ok(await page.evaluate(() => document.querySelector('.village').classList.contains('linger-on')), `${theme}: the village is marked linger-on`);
    // well after the show: the effect is drawn
    await page.clock.runFor(16000);
    const d = await drawn(page);
    if (theme === 'bg-meadow') assert.ok(d.high > 30, `${theme}: fireflies are drawn (${d.high} px)`);
    else { assert.ok(d.low > 2000, `${theme}: the lights on the bay and the tint are drawn (${d.low} px)`); assert.ok(d.high > 200, `${theme}: the beam is drawn (${d.high} px)`); }

    // it is kept for the kid (a redraw of the village mounts it again from this)
    await page.evaluate(async (t) => { const m = await import('./js/linger.js'); window.__lingerOn = Boolean(m.lingerFor('kid_ayden', t)); }, theme);
    assert.ok(await page.evaluate(() => window.__lingerOn), `${theme}: kept on for the kid`);

    // coming back out of the house: still on
    await page.evaluate(async (t) => { const v = await import('./js/village.js'); v.cameOut('kid_ayden', t); const m = await import('./js/linger.js'); window.__lingerOn = Boolean(m.lingerFor('kid_ayden', t)); }, theme);
    assert.ok(await page.evaluate(() => window.__lingerOn), `${theme}: still on after coming back out of the house`);

    // the app opened again later the same day: the village has it again, already out
    await page.reload();
    await page.waitForSelector('[data-action="open-kid"], .screen.kid');
    if (await page.locator('[data-action="open-kid"][data-id="kid_ayden"]').count()) await page.click('[data-action="open-kid"][data-id="kid_ayden"]');
    await page.waitForSelector('.village .v-landmark');
    for (let i = 0; i < 8; i += 1) { await closePops(page); await page.clock.runFor(300); }
    assert.equal(await page.locator('.v-linger.low').count(), 1, `${theme}: back after the app is opened again`);

    // a day later it is gone
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.linger') || '{}'));
    assert.ok(stored.kid_ayden, `${theme}: kept on the device`);
    await page.evaluate((y) => { const all = JSON.parse(localStorage.getItem('kidquest.linger')); all.kid_ayden.day = y; localStorage.setItem('kidquest.linger', JSON.stringify(all)); }, addDays(DAY, -1));
    await page.reload();
    await page.waitForSelector('[data-action="open-kid"], .screen.kid');
    if (await page.locator('[data-action="open-kid"][data-id="kid_ayden"]').count()) await page.click('[data-action="open-kid"][data-id="kid_ayden"]');
    await page.waitForSelector('.village .v-landmark');
    await page.clock.runFor(1000);
    assert.equal(await page.locator('.v-linger').count(), 0, `${theme}: gone the next day`);
    console.log(`ok ${theme}: lasting layer after the show, drawn ${JSON.stringify(d)}, lasts the day`);
    await ctx.close();
  }
  // every other map: its layer comes after the show and draws something, with no errors
  for (const theme of ['bg-sunset', 'bg-ocean', 'bg-space', 'bg-castle', 'bg-volcano', 'bg-rainbow', 'bg-galaxy', 'bg-rainforest', 'bg-west', 'bg-zion', 'bg-keys', 'bg-pirate']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${theme}: ${e.message}`));
    await page.clock.install({ time: new Date(`${DAY}T16:30:00`) });
    await page.goto(site.url);
    await page.evaluate((s) => { localStorage.setItem('kidquest.v1', JSON.stringify(s)); localStorage.setItem('kidquest.night', 'day'); }, family(theme));
    await page.reload();
    await page.waitForSelector('[data-action="open-kid"], .screen.kid');
    if (await page.locator('[data-action="open-kid"][data-id="kid_ayden"]').count()) await page.click('[data-action="open-kid"][data-id="kid_ayden"]');
    await page.waitForSelector('.village .v-landmark');
    for (let i = 0; i < 8; i += 1) { await closePops(page); await page.clock.runFor(300); }
    await page.evaluate(() => document.querySelector('.v-landmark').click());
    await until(page, () => page.locator('.v-linger.low').count().then((n) => n === 1), 30000, `${theme}: the lasting layer`);
    // things come out over the first seconds; some come and go, so look over a few frames
    let most = 0;
    for (let i = 0; i < 12; i += 1) { await page.clock.runFor(1500); const d = await drawn(page); most = Math.max(most, (d.low || 0) + (d.high || 0)); }
    assert.ok(most > 10, `${theme}: something is drawn (${most} px)`);
    console.log(`ok ${theme}: drawn (${most} px at most)`);
    await ctx.close();
  }
  assert.deepEqual(errors, [], 'no page errors');
  console.log('lasting shows: all good');
} finally {
  await browser.close();
  site.close?.();
}
