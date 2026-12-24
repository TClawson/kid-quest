// The workshop's materials and coloring pages from chores (js/chorefinds.js) in the real app: a
// kid's done chores give the day's finds when their screen opens, on a card at the top (the
// materials, then a new coloring page with its sheet big), into the jar and onto the rack, saved;
// opening again finds nothing more; and a game finds nothing now. The workbench that uses them has
// its own smoke test (craftbench.mjs).
// Run: node test/smoke/craftmats.mjs [outDir]
// (needs `ln -s /opt/node-tools/node_modules node_modules` when node_modules is missing)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium, devices } from 'playwright';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, addDays, freeGamesOn, questTasks, scheduledOn } from '../../js/logic.js';
import { dayPlan, DAY_FINDS, CHORE_FINDS_FROM } from '../../js/chorefinds.js';
import { TEST_DAY as TODAY, useTestDay } from '../helpers/clock.mjs';
import { pickVisitors } from '../../js/visits.js';
import { seenSaturday } from '../helpers/seed.mjs';
import { openKid, tapInVillage, visitorsHere } from '../helpers/open-kid.mjs';

const out = (process.argv[2] || 'previews/craftmats').replace(/\/$/, '');
fs.mkdirSync(out, { recursive: true });

// the other kids' buddies, as the cloud hands them to Sam's device: Ava brings a ball (keepy-uppy)
const BUDDIES = [
  { id: 'kid_ava', name: 'Ava', color: '#ff6b6b', owned: ['sport-soccer-good'], buddy: { species: 'cat', outfit: { sport: 'sport-soccer-good' } } },
  { id: 'kid_max', name: 'Max', color: '#51cf66', owned: [], buddy: { species: 'bear', outfit: {} } },
];
let TEST_DAY = TODAY;
while (pickVisitors('kid_sam', BUDDIES, TEST_DAY).length < BUDDIES.length) TEST_DAY = addDays(TEST_DAY, 1);

const site = await serve('.');
const browser = await chromium.launch();

// Sam's chores: made again until today's hide a coloring page (about two days in five do), so the
// page shows too; every chore is done
let tasks;
let plan;
for (let i = 0; i < 200; i += 1) {
  tasks = defaultTasks();
  const sam = { id: 'kid_sam', tasks };
  plan = dayPlan('kid_sam', TEST_DAY, questTasks(scheduledOn(sam, TEST_DAY)).map((t) => t.id), DAY_FINDS);
  if (plan.page) break;
}
assert.ok(plan.page, 'a page day');
assert.ok(TEST_DAY >= CHORE_FINDS_FROM);

async function open(device, { gameOnly = false } = {}) {
  const ctx = await browser.newContext(device);
  const page = await ctx.newPage();
  await useTestDay(page, { day: TEST_DAY });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(site.url);
  const s = emptyState();
  s.settings.pinHash = 'sha256:test';
  s.settings.sound = false;
  // on the space map: its own material now is Star Metal
  s.kids.push({ id: 'kid_sam', name: 'Sam', color: '#4dabf7', tasks, startDate: TEST_DAY, owned: ['sport-shoes-regular', 'bg-space'], buddy: { species: 'fox', outfit: { background: 'bg-space' } } });
  s.kids[0].playLog = { day: TEST_DAY, n: freeGamesOn(TEST_DAY), prev: { day: addDays(TEST_DAY, -1), n: 99, cap: 4 } };
  seenSaturday(s, TEST_DAY);
  // gameOnly: the chores' finds are in already, so only a game could find something
  if (gameOnly) s.kids[0].craft = { chore: Object.fromEntries(tasks.map((t) => [`${TEST_DAY}|${t.id}`, {}])) };
  s.log[TEST_DAY] = { kid_sam: { tasks: Object.fromEntries(tasks.filter((t) => t.period !== 'exercise').map((t) => [t.id, { status: 'done' }])), excused: false } };
  // a device on its own (a family device waits for the family's copy before its chores find
  // anything, and there is no cloud here); the game needs the cloud's buddies for its visitor
  await page.evaluate(([st, buddies, cloud]) => {
    localStorage.setItem('kidquest.v1', JSON.stringify(st));
    if (!cloud) return;
    localStorage.setItem('kidquest.cloud', JSON.stringify({ familyId: 'fam', role: 'kid', kidId: 'kid_sam' }));
    localStorage.setItem('kidquest.cloud.cache', JSON.stringify(st));
    localStorage.setItem('kidquest.cloud.buddies', JSON.stringify(buddies));
  }, [s, BUDDIES, gameOnly]);
  await page.reload();
  await openKid(page, '[data-action="open-kid"]');
  if (gameOnly) {
    await visitorsHere(page);
    await page.waitForTimeout(500);
    while (await page.locator('#modal:not([hidden])').count()) { await page.click('#modal [data-action="modal-close"]'); await page.waitForTimeout(300); }
    await page.waitForSelector('.village .v-visitor');
    await page.waitForTimeout(900);
  }
  return { page, ctx, errors };
}

/** Starts keepy-uppy with Ava and lets 15 s of the round pass at once, with rolls that would have found something. */
async function playCounted(page) {
  await tapInVillage(page, '.v-visitor[data-id="kid_ava"]');
  if (await page.waitForSelector('.game-pick', { timeout: 1500 }).then(() => true, () => false)) await page.click('.game-pick [data-kind="soccer"]');
  await page.waitForSelector('.playground');
  const box = await page.locator('.play-field').boundingBox();
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.waitForFunction(() => document.querySelector('.playground')?.dataset.phase === 'play');
  await page.evaluate(() => { const r = Math.random; Math.random = () => 0.1; try { document.querySelector('.playground').addPlayed(15); } finally { Math.random = r; } });
}
/** Sam's craft as saved. */
const craftOf = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.cloud.cache') || localStorage.getItem('kidquest.v1')).kids[0].craft || {});
const found = (craft) => Object.values(craft.chore || {}).flatMap((e) => [...(e.m || []), ...(e.s || [])]);

try {
  // the day's finds show when Sam's screen opens: the materials, then the page; saved
  {
    const { page, ctx, errors } = await open(devices['Galaxy Tab S4']);
    // the quest's pop-up comes first: the card waits till it is closed
    await page.waitForSelector('#modal:not([hidden])');
    await page.waitForTimeout(3000);
    assert.equal(await page.locator('.chore-find').count(), 0, 'the materials wait for the pop-up');
    const shut = async () => { while (await page.locator('#modal:not([hidden])').count()) { await page.click('#modal [data-action="modal-close"]'); await page.waitForTimeout(300); } };
    await shut();
    await page.waitForSelector('.chore-find.cf-mats', { timeout: 15000 });
    // clear of the name card, the family pill and the top corner
    const over = await page.evaluate(() => { const c = document.querySelector('.chore-find').getBoundingClientRect(); return ['.k-plate', '.k-fam', '.k-tr'].filter((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && r.right > c.left && r.left < c.right && r.bottom > c.top && r.top < c.bottom; }); });
    assert.deepEqual(over, [], 'the card is clear of the top row');
    const text = await page.locator('.chore-find').innerText();
    assert.match(text, /Your chores found .+!/);
    assert.match(text, /in your (jars|\w[\w ]* jar) at the Craft House workbench\./);
    const craft = await craftOf(page);
    const mats = found(craft);
    assert.equal(mats.length, DAY_FINDS, `the day's ${DAY_FINDS}: ${mats}`);
    for (const m of new Set(mats)) assert.equal(await page.locator(`.chore-find [data-icon="mat-${m}"]`).count(), 1, `${m}'s pixel picture`);
    assert.equal(Object.keys(craft.chore).length, Object.keys(plan.finds).length + (plan.finds[plan.page] ? 0 : 1), 'an entry for each chore that held something');
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/found-mats-tablet.png` });
    // then the page, big
    await shut();
    await page.waitForSelector('.chore-find.cf-page', { timeout: 15000 });
    const pg = craft.chore[`${TEST_DAY}|${plan.page}`]?.pg;
    assert.ok(pg, 'the page chore\'s entry names the page');
    assert.deepEqual(craft.pages?.[pg], { p: 0, f: TEST_DAY }, 'on the rack');
    assert.match(await page.locator('.chore-find.cf-page').innerText(), /A new coloring page: .+!/);
    const sheet = await page.locator('.chore-find .cp-sheet svg').boundingBox();
    assert.ok(sheet && sheet.height > 200, `the sheet is big (${sheet?.height})`);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/found-page-tablet.png` });
    // the card lets taps through
    assert.equal(await page.locator('.chore-find').evaluate((el) => getComputedStyle(el).pointerEvents), 'none');
    // opening again finds nothing more
    await page.reload();
    await openKid(page, '[data-action="open-kid"]');
    await page.waitForTimeout(2500);
    assert.equal(await page.locator('.chore-find').count(), 0, 'nothing new');
    assert.deepEqual(found(await craftOf(page)), mats);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  // a game finds nothing now
  {
    const { page, ctx, errors } = await open(devices['Galaxy Tab S4'], { gameOnly: true });
    await playCounted(page);
    await page.waitForFunction(() => document.querySelector('.playground')?.dataset.phase === 'over', null, { timeout: 20000 });
    await page.waitForTimeout(800);
    assert.equal(await page.locator('.playground').getAttribute('data-find'), null, 'no find');
    assert.equal(await page.locator('.play-note').isHidden(), true);
    const craft = await craftOf(page);
    assert.deepEqual([craft.got || {}, found(craft)], [{}, []], 'nothing in the jars');
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  // on a phone the page card fits the screen
  {
    const { page, ctx, errors } = await open(devices['Pixel 7']);
    await page.waitForSelector('#modal:not([hidden])');
    while (await page.locator('#modal:not([hidden])').count()) { await page.click('#modal [data-action="modal-close"]'); await page.waitForTimeout(300); }
    await page.waitForSelector('.chore-find.cf-page', { timeout: 20000 });
    await page.waitForTimeout(400);
    const box = await page.locator('.chore-find').boundingBox();
    const vp = page.viewportSize();
    assert.ok(box.x >= 0 && box.x + box.width <= vp.width && box.y + box.height <= vp.height, `the card is on the screen (${JSON.stringify(box)})`);
    await page.screenshot({ path: `${out}/found-page-phone.png` });
    assert.deepEqual(errors, []);
    await ctx.close();
  }

  console.log('craftmats smoke: ok');
} finally {
  await browser.close();
  site.close();
}
