// Browser test: bought hats belong to one buddy. Switching buddies means buying them again,
// places stay shared, and hats a kid owned before this change stay with their buddy.
// Run: npm run test:smoke
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, fallbackHash } from '../../js/logic.js';
import { TEST_DAY, useTestDay } from '../helpers/clock.mjs';
import { openKid, closePops } from '../helpers/open-kid.mjs';
import { iconText } from '../helpers/icon-text.mjs';

const shots = process.env.SHOTS_DIR;
const site = await serve('.');
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });
  await useTestDay(page); // the page's clock starts at noon on the test's day (see clock.mjs)
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  const saved = emptyState();
  saved.settings.pinHash = fallbackHash('kidquest:1234');
  saved.settings.questView = 'list';
  // Saved before this change: the cap and the ocean are both in `owned`. -200 spent = 200 coins to spend.
  saved.kids.push({
    id: 'kid_ava', name: 'Ava', color: '#ff6b6b', tasks: defaultTasks(), startDate: TEST_DAY, seenUnlocks: [],
    owned: ['hat-cap', 'bg-ocean'], spent: -200,
    buddy: { species: 'fox', outfit: { background: 'bg-ocean', hat: 'hat-cap' } },
  });
  await page.goto(site.url);
  await page.evaluate((s) => localStorage.setItem('kidquest.v1', JSON.stringify(s)), saved);
  await page.reload();
  await openKid(page, '[data-action="open-kid"]');
  await page.waitForTimeout(500);
  await closePops(page); // a start-of-day pop-up (on a Saturday: the free games) would cover the buttons
  // chores left: the buddy store stays shut
  // the padlock is drawn twice (lock-s for wide screens, lock-b for phones); one of them shows
  if (!/\{lock-[sb]\}/.test(await iconText(page, '[data-action="wardrobe"]', { shown: true }))) throw new Error('store button should show the lock');
  // ...for buying only: it still opens, to switch maps and wear what the kid owns
  await page.click('[data-action="wardrobe"]');
  await page.waitForSelector('.screen.wardrobe .shop-shut');
  assert.match(await page.textContent('.shop-shut'), /Finish today's chores first/);
  await page.click('[data-action="wardrobe-slot"][data-slot="background"]');
  await page.click('[data-action="wardrobe-item"][data-id="bg-meadow"]'); // a free map: switch to it
  let shut = await page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v1')).kids[0]);
  assert.equal(shut.buddy.outfit.background, 'bg-meadow', 'switched maps with the shop shut');
  await page.click('[data-action="wardrobe-item"][data-id="bg-ocean"]'); // an owned map: back to it
  await page.click('[data-action="wardrobe-slot"][data-slot="hat"]');
  await page.click('[data-action="wardrobe-item"][data-id="hat-cap"]'); // take the owned cap off
  shut = await page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v1')).kids[0]);
  assert.deepEqual(shut.buddy.outfit, { background: 'bg-ocean' }, 'the cap comes off with the shop shut');
  await page.click('[data-action="wardrobe-item"][data-id="hat-cap"]'); // and back on
  await page.click('[data-action="wardrobe-item"][data-id="hat-beanie"]'); // not owned: buying waits
  assert.equal(await page.locator('#modal:not([hidden]) [data-action="buy-confirm"]').count(), 0, 'no buying with the shop shut');
  assert.match(await page.textContent('.toast'), /Buying waits/);
  shut = await page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v1')).kids[0]);
  assert.deepEqual(shut.buddy.outfit, { background: 'bg-ocean', hat: 'hat-cap' });
  assert.equal(shut.spent, -200, 'nothing spent');
  if (shots) { await page.click('[data-action="wardrobe-slot"][data-slot="background"]'); await page.waitForTimeout(800); await page.screenshot({ path: `${shots}/shop-shut-maps.png` }); }
  await page.click('[data-action="wardrobe-back"]');
  // an excused day opens it (done-and-approved days are covered by the unit test)
  await page.evaluate((key) => {
    const st = JSON.parse(localStorage.getItem('kidquest.v1'));
    st.log[key] = { [st.kids[0].id]: { tasks: {}, excused: true } };
    localStorage.setItem('kidquest.v1', JSON.stringify(st));
  }, TEST_DAY);
  await page.reload();
  await openKid(page, '[data-action="open-kid"]');
  await page.click('[data-action="wardrobe"]');
  await page.click('[data-action="wardrobe-slot"][data-slot="hat"]');
  const cap = '[data-action="wardrobe-item"][data-id="hat-cap"]';
  assert.match(await page.textContent(cap), /Wearing/, 'the fox keeps the cap it had');

  // Switch to the bear: the cap comes off and has a price again; the ocean stays.
  await page.click('[data-action="wardrobe-switch"]'); // the buddy picker opens on purpose
  await page.click('[data-action="wardrobe-species"][data-val="bear"]');
  assert.match(await iconText(page, cap), /\{coin-t\} 40/); // the cards' price plates use the tag-size coin
  let s = await page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v1')).kids[0]);
  assert.deepEqual(s.buddy.outfit, { background: 'bg-ocean' });
  assert.deepEqual(s.owned, ['bg-ocean']);
  assert.deepEqual(s.buddyOwned, { fox: ['hat-cap'] });
  if (shots) await page.screenshot({ path: `${shots}/per-buddy-bear-shop.png` });

  // Buy a cap for the bear.
  await page.click(cap);
  assert.match(await page.textContent('#modal'), /Buy Ball cap for your bear\?/);
  if (shots) { await page.waitForTimeout(500); await page.screenshot({ path: `${shots}/per-buddy-buy.png` }); }
  await page.click('[data-action="buy-confirm"]');
  assert.match(await page.textContent(cap), /Wearing/);
  s = await page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v1')).kids[0]);
  assert.deepEqual(s.buddyOwned, { fox: ['hat-cap'], bear: ['hat-cap'] });
  assert.equal(s.spent, -160);

  // Back to the fox: it puts its own cap back on.
  await page.click('[data-action="wardrobe-switch"]'); // the buddy picker opens on purpose
  await page.click('[data-action="wardrobe-species"][data-val="fox"]');
  s = await page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v1')).kids[0]);
  assert.deepEqual(s.buddy.outfit, { background: 'bg-ocean', hat: 'hat-cap' });
  assert.deepEqual(errors, []);
  console.log('per-buddy items test passed');
} finally {
  await browser.close();
  site.close();
}
