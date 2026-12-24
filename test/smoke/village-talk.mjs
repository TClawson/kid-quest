// A villager's words after a chore stay up until the kid closes them: the village is drawn again
// a moment after a chore (the cheer ends, the family's copy comes back), and the talk box comes
// back up each time instead of vanishing before the kid can read it. A buddy on its way to
// someone keeps walking when the village is drawn again. And near the bottom of a map the box
// never covers the two who talk.
// Run: node test/smoke/village-talk.mjs
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { serve } from '../helpers/serve.mjs';
import { at } from '../helpers/clock.mjs';
import { emptyState, addDays, fallbackHash } from '../../js/logic.js';
import { openKid, closePops } from '../helpers/open-kid.mjs';

const day = '2026-11-09'; // a Monday
const ALL = [0, 1, 2, 3, 4, 5, 6];
function family() {
  const s = emptyState();
  s.settings.pinHash = fallbackHash('kidquest:1234');
  s.settings.sound = false;
  const task = (id, name, icon) => ({ id, name, icon, period: 'morning', days: ALL, verify: 'self', minutes: 0 });
  s.kids.push({
    id: 'kid_ava', name: 'Ava', color: '#ff6b6b', startDate: addDays(day, -20), seenUnlocks: [], seenMoves: [], owned: [], spent: 0,
    tasks: [task('task_dog', 'Feed the dog', '🐶'), task('task_cat', 'Feed the cat', '🐱')],
    buddy: { species: 'fox', outfit: { background: 'bg-meadow' } },
  });
  return s;
}

const site = await serve('.');
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 1280 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { throw e; });
  await page.clock.install({ time: at(day, '07:30') });
  await page.goto(site.url);
  await page.evaluate((s) => { localStorage.setItem('kidquest.v1', JSON.stringify(s)); Storage.prototype.setItem = () => {}; }, family());
  await page.reload();
  await openKid(page, '[data-action="open-kid"][data-id="kid_ava"]');
  await page.clock.runFor(1500);
  for (let i = 0; i < 5; i += 1) { await closePops(page); await page.clock.runFor(400); }
  await page.evaluate(() => document.querySelector('.v-dialog:not([hidden]) [data-v="bye"]')?.click());

  const box = () => page.evaluate(() => {
    const d = document.querySelector('.screen.kid .v-dialog');
    return d && !d.hidden ? d.querySelector('.v-text')?.textContent || '' : null;
  });

  // walk to the villager with the dog quest and say it's done
  await page.evaluate(() => document.querySelector('.screen.kid .village').goTask('task_dog'));
  for (let i = 0; i < 80 && !(await page.locator('.v-dialog:not([hidden]) [data-v="do"]').count()); i += 1) await page.clock.runFor(250);
  await page.evaluate(() => document.querySelector('.v-dialog:not([hidden]) [data-v="do"]').click());
  await page.clock.runFor(1500);
  const thanks = await box();
  assert.ok(thanks, 'the villager says thanks after the chore');
  await page.evaluate(() => { document.querySelector('.screen.kid .v-dialog').dataset.probe = '1'; });

  // well past the cheer's end (which draws the village again) and a family update or two
  await page.clock.runFor(4000);
  await page.evaluate(() => { const w = window; w.dispatchEvent(new Event('resize')); });
  await page.clock.runFor(8000);
  assert.equal(await box(), thanks, 'the thank-you is still up, word for word, until the kid closes it');
  assert.equal(await page.locator('.v-dialog[data-probe]').count(), 0, 'the village really was drawn again meanwhile');

  // drawing again while it's up (here: the app coming back to the front) keeps it up too
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.clock.runFor(500);
  assert.equal(await box(), thanks, 'a redraw keeps the talk box');

  // the kid closes it; the next redraw doesn't bring it back
  await page.evaluate(() => document.querySelector('.v-dialog:not([hidden]) [data-v="bye"]').click());
  assert.equal(await box(), null, 'Bye! closes it');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.clock.runFor(500);
  assert.equal(await box(), null, 'and it stays closed after a redraw');
  console.log('ok: a villager\'s thank-you stays up through redraws until the kid closes it');

  // on the way to the next villager a family update draws the village again: the buddy walks on
  await page.evaluate(() => { const v = document.querySelector('.screen.kid .village'); v.dataset.probe = 'old'; v.goTask('task_cat'); });
  await page.clock.runFor(400);
  assert.equal(await box(), null, 'still walking there');
  await page.evaluate(async () => {
    const { applyRemote } = await import('./js/sync-ui.js');
    const next = JSON.parse(JSON.stringify(window.kidQuest.state));
    next.kids[0].name = 'Ava B'; // something on the screen changed
    applyRemote(next);
  });
  assert.equal(await page.locator('.village[data-probe="old"]').count(), 0, 'the village was drawn again on the way');
  for (let i = 0; i < 40 && !(await box()); i += 1) await page.clock.runFor(250);
  assert.ok(await box(), 'the buddy still gets there, and the villager talks');
  console.log('ok: a walk goes on when the village is drawn again');
  await ctx.close();

  // the villager lowest on the map (the piano's, by the West's music house), on a tablet and a phone:
  // the villager and the buddy both stand clear above the box
  for (const [name, viewport] of [['tablet', { width: 800, height: 1280 }], ['phone', { width: 361, height: 801 }]]) {
    const c = await browser.newContext({ viewport });
    const p = await c.newPage();
    p.on('pageerror', (e) => { throw e; });
    await p.clock.install({ time: at(day, '16:30') });
    await p.goto(site.url);
    const s = family(); const [kid] = s.kids;
    kid.tasks = [{ ...kid.tasks[0], id: 'task_piano', name: 'Piano practice', icon: '🎹', period: 'afternoon' }];
    kid.buddy.outfit.background = 'bg-west';
    await p.evaluate((x) => { localStorage.setItem('kidquest.v1', JSON.stringify(x)); Storage.prototype.setItem = () => {}; }, s);
    await p.reload();
    await openKid(p, '[data-action="open-kid"][data-id="kid_ava"]');
    await p.clock.runFor(1500);
    for (let i = 0; i < 5; i += 1) { await closePops(p); await p.clock.runFor(400); }
    await p.evaluate(() => document.querySelector('.v-dialog:not([hidden]) [data-v="bye"]')?.click());
    await p.evaluate(() => document.querySelector('.screen.kid .village').goTask('task_piano'));
    for (let i = 0; i < 160 && !(await p.locator('.v-dialog:not([hidden]) [data-v="do"]').count()); i += 1) await p.clock.runFor(250);
    // the view glides there: wait until it has come to rest
    const look = () => p.evaluate(() => {
      const bottom = (sel) => document.querySelector(sel).getBoundingClientRect().bottom;
      return { box: document.querySelector('.v-dialog').getBoundingClientRect().top, villager: bottom('.village .villager:not(.keeper) .v-sprite'), buddy: bottom('.village .v-buddy') };
    });
    let now = await look(); let was;
    for (let i = 0; i < 40; i += 1) { was = now; await p.clock.runFor(250); now = await look(); if (Math.abs(now.buddy - was.buddy) < 0.1 && i > 3) break; }
    assert.ok(now.villager <= now.box, `${name}: the villager stands above the talk box (${now.villager} / ${now.box})`);
    assert.ok(now.buddy <= now.box, `${name}: the buddy stands above the talk box (${now.buddy} / ${now.box})`);
    await c.close();
  }
  console.log('ok: at the bottom of the map the talk box covers neither the villager nor the buddy');
} finally {
  await browser.close();
  site.close?.();
}
