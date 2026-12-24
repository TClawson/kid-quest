// Browser test: a chore ticked from the parents' Today tab on a day the kid's own page is never
// opened still keeps that day's list and pay, so a chore added later can't turn the day into a
// missed one or change what it earned (logic.js tasksForDay: a past day without a list follows
// the kid's current chores).
// Run: node test/smoke/tick-keeps-day.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../helpers/serve.mjs';
import { emptyState, addDays, dayStatus, totalCoins, fallbackHash } from '../../js/logic.js';
import { TEST_DAY, useTestDay } from '../helpers/clock.mjs';
import { seenSaturday } from '../helpers/seed.mjs';
import { openParents } from '../helpers/open-kid.mjs';

const chore = (id, name) => ({ id, name, icon: '⭐', period: 'morning', days: [0, 1, 2, 3, 4, 5, 6], verify: 'self', minutes: 0 });
const s = emptyState();
s.settings.pinHash = fallbackHash('kidquest:1234');
s.settings.sound = false;
s.settings.allowance = { on: true, coins: 300, xp: 300, bonus: 50, since: '2026-11-02', startFixed: true };
// two kids, so the device opens on the kid picker and neither kid's own page is shown
for (const id of ['kid_sam', 'kid_ava']) s.kids.push({ id, name: id.slice(4), color: '#4dabf7', tasks: [chore(`${id}_bed`, 'Make bed'), chore(`${id}_teeth`, 'Brush teeth')], startDate: TEST_DAY, owned: [], spent: 0, seenUnlocks: [], buddy: { species: 'fox', outfit: { background: 'bg-meadow' } } });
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
  await openParents(page);
  for (const n of '1234') await page.click(`[data-pin="${n}"]`);
  await page.click('[data-action="today-kid"][data-kid="kid_sam"]');
  for (const id of ['kid_sam_bed', 'kid_sam_teeth']) await page.click(`[data-action="today-tick"][data-task="${id}"]`);

  const saved = JSON.parse(await page.evaluate(() => localStorage.getItem('kidquest.v1')));
  const { migrate, unpackLog } = await import('../../js/store.js');
  const state = migrate(unpackLog(saved));
  const kid = state.kids[0];
  const kept = state.log[TEST_DAY].kid_sam.scheduled;
  assert.deepEqual(kept?.map((t) => t.id), ['kid_sam_bed', 'kid_sam_teeth'], 'the day keeps its list');
  assert.ok(kept.every((t) => t.pay && Number.isFinite(t.pay.coins)), 'and what each chore was worth');
  assert.equal(state.log[TEST_DAY].kid_ava, undefined, 'a kid with nothing ticked is left alone');

  // the next day a parent adds a chore: yesterday stays a finished day, worth what it was
  const tomorrow = addDays(TEST_DAY, 1);
  const before = totalCoins(state, kid, tomorrow);
  kid.tasks.push(chore('kid_sam_dog', 'Feed the dog'));
  assert.equal(dayStatus(state, kid, TEST_DAY, tomorrow).complete, true);
  assert.equal(totalCoins(state, kid, tomorrow), before);

  assert.deepEqual(errors, []);
  console.log('tick-keeps-day test passed');
} finally {
  await browser.close();
  site.close();
}
