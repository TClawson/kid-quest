// Browser test: a family update that arrives while a parent's "Delete chore?" or "Take back this
// bonus?" box is open is held until the box closes, and replaces every kid and day in memory. Yes
// must still do what it says, on the family's newest copy (it once changed the old copy, so the
// chore or the bonus silently stayed).
// Run: node test/smoke/held-confirm.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, entryFor, fallbackHash } from '../../js/logic.js';
import { TEST_DAY, useTestDay } from '../helpers/clock.mjs';
import { seenSaturday } from '../helpers/seed.mjs';
import { openParents } from '../helpers/open-kid.mjs';

const s = emptyState();
s.settings.pinHash = fallbackHash('kidquest:1234');
s.settings.sound = false;
s.settings.allowance = { on: true, coins: 300, xp: 300, bonus: 50, since: '2026-11-02', startFixed: true };
const tasks = defaultTasks();
tasks.forEach((t, i) => { t.id = `t${i}`; });
s.kids.push({ id: 'kid_sam', name: 'Sam', color: '#4dabf7', tasks, startDate: TEST_DAY, owned: [], spent: 0, seenUnlocks: [], buddy: { species: 'fox', outfit: { background: 'bg-meadow' } } });
entryFor(s, 'kid_sam', TEST_DAY, true).bonus = { b1: { coins: 5, reason: 'Kind', by: 'Dad', at: 1 } };
seenSaturday(s);

const site = await serve('.');
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 1100 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await useTestDay(page);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((saved) => { if (!localStorage.getItem('kidquest.v1')) localStorage.setItem('kidquest.v1', saved); }, JSON.stringify(s));
  await page.goto(site.url);
  // what another device's save does here: the family's copy, the same but for one small thing
  const familyUpdate = () => page.evaluate(async () => {
    const { applyRemote } = await import('./js/sync-ui.js');
    const next = JSON.parse(JSON.stringify(window.kidQuest.state));
    next.kids[0].color = next.kids[0].color === '#69db7c' ? '#4dabf7' : '#69db7c';
    applyRemote(next);
  });
  const kid = () => page.evaluate(() => window.kidQuest.state.kids[0]);

  await openParents(page);
  for (const n of '1234') await page.click(`[data-pin="${n}"]`);
  await page.waitForSelector('[data-action="tab"][data-tab="kids"]');

  // take back a bonus (Parents › Kids, the bonus log)
  await page.click('[data-action="tab"][data-tab="kids"]');
  await page.click('[data-action="bonus-remove"]');
  await familyUpdate();
  await page.click('[data-action="modal-yes"]');
  assert.equal((await kid()).color, '#69db7c', 'the family update came in when the box closed');
  assert.equal(await page.evaluate((day) => Boolean(window.kidQuest.state.log[day].kid_sam.bonus?.b1), TEST_DAY), false, 'the bonus is taken back');

  // delete a chore (Parents › Kids › the kid)
  await page.click('[data-action="edit-kid"][data-id="kid_sam"]');
  await page.click('[data-action="task-open"][data-task="t8"]');
  await page.click('[data-action="delete-task"][data-task="t8"]');
  await familyUpdate();
  await page.click('[data-action="modal-yes"]');
  assert.equal((await kid()).color, '#4dabf7');
  assert.equal((await kid()).tasks.some((t) => t.id === 't8'), false, 'the chore is deleted');
  assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('kidquest.v1'))).kids[0].tasks.some((t) => t.id === 't8'), false, 'and saved');

  assert.deepEqual(errors, []);
  console.log('held-confirm test passed');
} finally {
  await browser.close();
  site.close();
}
