// Browser test: habit levels, the weekly look-back, the kid's plan with cues,
// the welcome-back bonus and the family party in the village.
// Run: npm run test:smoke   (SHOTS_DIR=... saves screenshots and a party video)
import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { serve } from '../helpers/serve.mjs';
import { ITEMS } from '../../js/items.js';
import { emptyState, defaultTasks, addDays, fallbackHash, tasksForDay, questTasks, weekStart } from '../../js/logic.js';
import { TEST_DAY, useTestDay } from '../helpers/clock.mjs';
import { seenSaturday } from '../helpers/seed.mjs';
import { openKid, closePops, toPicker } from '../helpers/open-kid.mjs';
import { iconTextAll } from '../helpers/icon-text.mjs';

const shots = process.env.SHOTS_DIR;
if (shots) mkdirSync(shots, { recursive: true });
const site = await serve('.');
const browser = await chromium.launch();
const today = TEST_DAY;

/** A family of two (avaToday/benToday: tasks done today; -1 means all but one). Ava has 10 weeks of history: teeth every day, her bed more and more often, and yesterday missed. */
function family({ avaToday = 0, benToday = 0 } = {}) {
  const s = emptyState();
  s.settings.pinHash = fallbackHash('kidquest:1234');
  s.settings.sound = false;
  const start = addDays(today, -70);
  s.settings.allowance = { on: true, coins: 300, xp: 300, bonus: 50, since: start, startFixed: true };
  const seen = ITEMS.map((x) => x.id);
  const ava = { id: 'kid_ava', name: 'Ava', color: '#ff6b6b', tasks: defaultTasks(), startDate: start, owned: [], spent: 0, seenUnlocks: seen, buddy: { species: 'fox', outfit: { background: 'bg-ocean' } } };
  const ben = { id: 'kid_ben', name: 'Ben', color: '#4dabf7', tasks: defaultTasks(), startDate: start, owned: [], spent: 0, seenUnlocks: seen, buddy: { species: 'panda', outfit: { background: 'bg-meadow' } } };
  s.kids.push(ava, ben);
  const bed = ava.tasks.find((t) => t.name === 'Make bed');
  let i = 0;
  for (let key = start; key < today; key = addDays(key, 1)) {
    i += 1;
    for (const kid of [ava, ben]) {
      s.log[key] ||= {};
      const tasks = {};
      if (!(kid === ava && key === addDays(today, -1))) {
        for (const t of tasksForDay(s, kid, key, today)) {
          // Ava's bed: often skipped at first, every day for the last three weeks
          if (kid === ava && t.id === bed.id && key < addDays(today, -21) && i % 3 === 0) continue;
          tasks[t.id] = { status: 'done', by: 'kid' };
        }
      }
      s.log[key][kid.id] = { tasks, excused: false };
    }
  }
  s.log[today] = {};
  for (const [kid, n] of [[ava, avaToday], [ben, benToday]]) {
    const tasks = {};
    questTasks(tasksForDay(s, kid, today, today)).slice(0, n).forEach((t) => { tasks[t.id] = { status: t.verify === 'parent' ? 'pending' : 'done' }; });
    s.log[today][kid.id] = { tasks, excused: false };
  }
  return s;
}

async function open(page, s) {
  await page.goto(site.url);
  await page.evaluate((x) => localStorage.setItem('kidquest.v1', JSON.stringify(x)), seenSaturday(s));
  await page.reload();
}
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v1')));
const shot = async (page, name, opts = {}) => { if (shots) await page.screenshot({ path: join(shots, name), ...opts }); };
/** Status, on one of its tabs. */
const status = async (page, tab) => {
  if (!(await page.locator('#modal .status-pop').count())) { await closePops(page); await page.click('.k-hud .k-plate'); }
  await page.click(`#modal [data-action="status-tab"][data-tab="${tab}"]`);
};

try {
  for (const phone of [false, true]) {
    const ctx = await browser.newContext(phone
      ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
      : { viewport: { width: 900, height: 1200 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await useTestDay(page); // the page's clock starts at noon on the test's day (see clock.mjs)
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    const tag = phone ? 'phone' : 'tablet';

    await open(page, family({ benToday: 3 }));
    await openKid(page, '[data-action="open-kid"][data-id="kid_ava"]');

    // 1. teeth became a mastered habit: a star, once
    await page.waitForSelector('.modal-card .celebrate h1');
    assert.equal(await page.textContent('.modal-card h1'), 'Habit mastered!');
    assert.match(await page.textContent('.modal-card'), /Brush teeth/);
    await page.waitForTimeout(600);
    await shot(page, `mastered-${tag}.png`);
    await page.click('.modal-card [data-action="modal-close"]');

    // 2. then last week, next to four weeks before
    await page.waitForSelector('.modal-card .lookback');
    const look = await page.textContent('.modal-card .lookback');
    // on a Monday, the missed yesterday was the last day of last week
    const bedLastWeek = weekStart(addDays(today, -1)) < weekStart(today) ? 6 : 7;
    assert.match(look, new RegExp(`Make bed\\s*${bedLastWeek} of 7`));
    assert.match(look, /4 weeks ago: [0-6] of 7/);
    await shot(page, `lookback-${tag}.png`);

    // 3. plan the week from there: a cue for each routine, one chore to grow, a free seed, sign
    await page.click('.modal-card [data-action="plan"]');
    await page.waitForSelector('.modal-card .plan');
    const s0 = await stored(page);
    const ava = s0.kids.find((k) => k.id === 'kid_ava');
    const teeth = ava.tasks.find((t) => t.name === 'Brush teeth');
    await page.selectOption('select[data-planroutine="afternoon"]', 'After snack');
    await page.selectOption('select[data-planroutine="morning"]', 'After breakfast');
    assert.match(await page.textContent('.modal-card .plan'), /After snack, I'll do piano practice/);
    await page.waitForTimeout(400);
    await shot(page, `plan-${tag}.png`);
    await page.click('.modal-card [data-action="plan-step"][data-dir="1"]');
    await page.click(`.modal-card [data-action="plan-grow"][data-id="${teeth.id}"]`);
    await page.click('.modal-card [data-action="plan-seed"][data-id="seed-lavender"]');
    await shot(page, `plan-grow-${tag}.png`);
    await page.click('.modal-card [data-action="plan-step"][data-dir="1"]');
    assert.match(await page.textContent('.modal-card .plan'), /This week I'll grow/);
    await page.click('.modal-card [data-action="plan-sign"]');
    await page.waitForSelector('.modal-card .celebrate');
    assert.match(await page.textContent('.modal-card .celebrate'), /lavender is planted/);
    await page.click('.modal-card [data-action="modal-close"]');
    const s1 = await stored(page);
    const avaAfter = s1.kids.find((k) => k.id === 'kid_ava');
    const plan = avaAfter.plan;
    assert.equal(plan.cues.afternoon, 'After snack');
    assert.equal(plan.grow, teeth.id);
    assert.ok(avaAfter.garden.beds.some((b) => b && b.seed === 'seed-lavender' && b.task === teeth.id), 'the free seed is planted for the chore');
    assert.equal(avaAfter.lookbackSeen > '', true);

    // Today's list shows the cues and the star, and the HUD the family's progress
    await page.waitForTimeout(400);
    await closePops(page);
    await page.click('.k-hud [data-action="today"]');
    // each row's words, with its pixel icons written as {name}
    const rows = (await iconTextAll(page.locator('.today-pop .t-q'))).map((t) => t.replace(/\s+/g, ' ').trim());
    // piano is a weekday task, so check the cue on brush teeth (every day), and on piano when it's on today's list
    assert.ok(rows.some((l) => l.includes('Brush teeth') && l.includes('After breakfast')), rows.join(' | '));
    if (rows.some((l) => l.includes('Piano practice'))) assert.ok(rows.some((l) => l.includes('Piano practice') && l.includes('After snack')), rows.join(' | '));
    assert.ok(rows.some((l) => l.includes('Brush teeth {star}')), rows.join(' | '));
    await shot(page, `today-cues-${tag}.png`);
    await closePops(page);
    assert.match(await page.textContent('.k-hud .k-fam'), /Family 3 \/ \d+/);
    await page.waitForTimeout(2600); // the toast goes away
    await shot(page, `village-family-${tag}.png`);

    // Status: the family line (Me), the streak, week and month (This week), the habits (Habits)
    await status(page, 'me');
    assert.match(await page.textContent('#modal .s-fam'), /Family: 3 of \d+ chores done/);
    await status(page, 'week');
    assert.match(await page.textContent('#modal .streak-line'), /Streak \d+ days?.*Best \d+ days?/);
    // the week boxes keep their size and sit above the month line (a stray .dot rule once squashed them)
    const dotBox = await page.locator('#modal .week .dot span').first().boundingBox();
    assert.ok(dotBox.width > 30, `week box is ${dotBox.width}px wide`);
    // (the month line shows once 3 days of the month count: app.js monthLine. Today counts only
    // when it is all done, and it isn't here, so the line shows from the 4th)
    if (Number(today.slice(8, 10)) >= 4) {
      const monthBox = await page.locator('#modal .month-line').boundingBox();
      assert.ok(dotBox.y + dotBox.height <= monthBox.y, 'week boxes overlap the month line');
      assert.match(await page.textContent('#modal .month-line'), /This month: \d+ of \d+ days done/);
    } else assert.equal(await page.locator('#modal .month-line').count(), 0, 'no month line on the 1st to the 3rd while today is not done');
    await shot(page, `streak-line-${tag}.png`);
    await status(page, 'habits');
    const habits = await page.textContent('#modal .habits');
    assert.match(habits, /Mastered habit/);
    assert.match(habits, /Make bed/);
    await shot(page, `habits-${tag}.png`);
    await closePops(page);

    // 4. finish the day after missing yesterday: welcome back, with the bonus
    const coinsBefore = Number((await page.textContent('.k-hud .k-coin')).replace(/\D/g, ''));
    const s2 = await stored(page);
    const a2 = s2.kids.find((k) => k.id === 'kid_ava');
    for (const t of tasksForDay(s2, a2, today, today)) s2.log[today].kid_ava.tasks[t.id] = { status: 'done', by: 'parent' };
    await open(page, s2);
    await openKid(page, '[data-action="open-kid"][data-id="kid_ava"]');
    await page.waitForSelector('.modal-card .celebrate h1');
    assert.equal(await page.textContent('.modal-card h1'), 'Welcome back!');
    await page.waitForTimeout(600);
    await shot(page, `welcome-back-${tag}.png`);
    await page.click('.modal-card [data-action="modal-close"]');
    await page.waitForTimeout(300);
    const coinsAfter = Number((await page.textContent('.k-hud .k-coin')).replace(/\D/g, ''));
    assert.ok(coinsAfter >= coinsBefore + 15, `${coinsBefore} -> ${coinsAfter}`);

    // 5. the family party: Ben is done and Ava has one left (over 85%), so opening the village starts it
    // (weekends have fewer chores: when one left would drop below 85%, Ava finishes too)
    const probe = family();
    const n = (k) => questTasks(tasksForDay(probe, probe.kids[k], today, today)).length;
    const party = family({ avaToday: (n(0) - 1 + n(1)) / (n(0) + n(1)) >= 0.85 ? -1 : 99, benToday: 99 });
    party.kids[0].seenMastered = party.kids[0].tasks.map((t) => t.id);
    party.kids[0].lookbackSeen = s2.kids[0].lookbackSeen;
    await open(page, party);
    await openKid(page, '[data-action="open-kid"][data-id="kid_ava"]');
    await page.waitForSelector('.village.party');
    assert.match(await page.textContent('.k-hud .k-fam.happy'), /Family party/);
    await page.waitForTimeout(900);
    await shot(page, `party-${tag}.png`);
    await page.waitForTimeout(5000);
    assert.equal(await page.$('.village.party'), null, 'the party ends');
    // the family pill starts it again
    await closePops(page);
    await page.click('.k-hud .k-fam');
    assert.ok(await page.locator('.village.party').count(), 'a tap on the family pill starts the party again');

    // 6. milestone cheers: Ben's buddy visits Ava and mentions Ben's 10 weeks in a row
    const cheer = family({ benToday: 1 });
    for (const k of cheer.kids) { k.seenMastered = k.tasks.flatMap((t) => [t.id, `${t.id}#2`]); k.lookbackSeen = weekStart(today); }
    await open(page, cheer);
    await openKid(page, '[data-action="open-kid"][data-id="kid_ava"]');
    await page.waitForSelector('.v-visitor.news .cheer-btn');
    assert.match(await page.textContent('.v-visitor.news .visitor-bubble'), /Just did 10 weeks in a row/);
    await page.waitForTimeout(500);
    await closePops(page);
    await shot(page, `cheer-button-${tag}.png`);
    await page.locator('.v-visitor.news .cheer-btn').evaluate((b) => b.click()); // it pulses (never "stable"), and can be off screen
    await page.waitForTimeout(300);
    const s3 = await stored(page);
    const benCheers = s3.kids.find((k) => k.id === 'kid_ben').cheers;
    const [mid] = Object.keys(benCheers);
    assert.match(mid, /^streak-/);
    assert.equal(benCheers[mid].kid_ava.name, 'Ava');
    assert.match(await page.textContent('.v-visitor[data-id="kid_ben"] .visitor-bubble'), /Thanks for the cheer/);
    assert.equal(await page.$('.cheer-btn'), null);
    // Ben opens his village: Ava's buddy came to cheer
    await toPicker(page);
    await openKid(page, '[data-action="open-kid"][data-id="kid_ben"]');
    await page.waitForSelector('.v-visitor.cheering[data-id="kid_ava"]');
    assert.match(await page.textContent('.v-visitor.cheering .visitor-bubble'), /10 weeks in a row! Came to cheer/);
    await page.waitForSelector('.toast:has-text("Ava came to cheer for you")');
    await page.waitForTimeout(700);
    await shot(page, `cheer-visit-${tag}.png`);

    assert.deepEqual(errors, []);
    await ctx.close();
  }

  // a short video of the party for the preview
  if (shots) {
    const dir = join(shots, 'video');
    const ctx = await browser.newContext({ viewport: { width: 600, height: 900 }, recordVideo: { dir, size: { width: 600, height: 900 } } });
    const page = await ctx.newPage();
    await useTestDay(page); // the page's clock starts at noon on the test's day (see clock.mjs)
    // (weekends have fewer chores: when one left would drop below 85%, Ava finishes too)
    const probe = family();
    const n = (k) => questTasks(tasksForDay(probe, probe.kids[k], today, today)).length;
    const party = family({ avaToday: (n(0) - 1 + n(1)) / (n(0) + n(1)) >= 0.85 ? -1 : 99, benToday: 99 });
    party.kids[0].seenMastered = party.kids[0].tasks.map((t) => t.id);
    party.kids[0].lookbackSeen = weekStart(today);
    await open(page, party);
    await page.waitForTimeout(800);
    await openKid(page, '[data-action="open-kid"][data-id="kid_ava"]');
    await page.waitForTimeout(6500);
    await ctx.close();
    const [file] = readdirSync(dir);
    renameSync(join(dir, file), join(shots, 'party.webm'));
  }
  console.log('habits smoke test passed');
} finally {
  await browser.close();
  site.close();
}
