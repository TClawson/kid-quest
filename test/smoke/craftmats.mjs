// The workshop's materials (js/craftmats.js) in the real app: a game that counts can find a
// material; the find shows on the game's screen once the round ends, goes in the kid's jar and is
// saved; a round closed before it ends tells the find in the village instead; and the workbench
// in the Craft House shows the jars (the bench itself opens in a later step).
// Run: node test/smoke/craftmats.mjs [outDir]
// (needs `ln -s /opt/node-tools/node_modules node_modules` when node_modules is missing)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium, devices } from 'playwright';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, addDays, fallbackHash, freeGamesOn } from '../../js/logic.js';
import { TEST_DAY as TODAY, useTestDay, at } from '../helpers/clock.mjs';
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

async function open(device) {
  const ctx = await browser.newContext(device);
  const page = await ctx.newPage();
  await useTestDay(page, { day: TEST_DAY });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(site.url);
  const s = emptyState();
  s.settings.pinHash = 'sha256:test';
  s.settings.sound = false;
  const tasks = defaultTasks();
  // on the space map: its own material now is Star Metal
  s.kids.push({ id: 'kid_sam', name: 'Sam', color: '#4dabf7', tasks, startDate: TEST_DAY, owned: ['sport-shoes-regular', 'bg-space'], buddy: { species: 'fox', outfit: { background: 'bg-space' } } });
  s.kids[0].playLog = { day: TEST_DAY, n: freeGamesOn(TEST_DAY), prev: { day: addDays(TEST_DAY, -1), n: 99, cap: 4 } };
  seenSaturday(s, TEST_DAY);
  s.log[TEST_DAY] = { kid_sam: { tasks: Object.fromEntries(tasks.filter((t) => t.period !== 'exercise').map((t) => [t.id, { status: 'done' }])), excused: false } };
  await page.evaluate(([st, buddies]) => {
    localStorage.setItem('kidquest.v1', JSON.stringify(st));
    localStorage.setItem('kidquest.cloud', JSON.stringify({ familyId: 'fam', role: 'kid', kidId: 'kid_sam' }));
    localStorage.setItem('kidquest.cloud.cache', JSON.stringify(st));
    localStorage.setItem('kidquest.cloud.buddies', JSON.stringify(buddies));
  }, [s, BUDDIES]);
  await page.reload();
  await openKid(page, '[data-action="open-kid"]');
  await visitorsHere(page);
  await page.waitForTimeout(500);
  while (await page.locator('#modal:not([hidden])').count()) { await page.click('#modal [data-action="modal-close"]'); await page.waitForTimeout(300); }
  await page.waitForSelector('.village .v-visitor');
  await page.waitForTimeout(900);
  return { page, ctx, errors };
}

/** Starts keepy-uppy with Ava and lets 15 s of the round pass at once, with a roll that finds. */
async function playCounted(page) {
  await tapInVillage(page, '.v-visitor[data-id="kid_ava"]');
  if (await page.waitForSelector('.game-pick', { timeout: 1500 }).then(() => true, () => false)) await page.click('.game-pick [data-kind="soccer"]');
  await page.waitForSelector('.playground');
  const box = await page.locator('.play-field').boundingBox();
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.waitForFunction(() => document.querySelector('.playground')?.dataset.phase === 'play');
  // 0.1: a find (under 1/3), not a Prism (over 1/20), the map's own (under 1/3): Star Metal
  await page.evaluate(() => { const r = Math.random; Math.random = () => 0.1; try { document.querySelector('.playground').addPlayed(15); } finally { Math.random = r; } });
}
const jarOf = (page, id) => page.evaluate((m) => {
  const k = JSON.parse(localStorage.getItem('kidquest.cloud.cache')).kids[0];
  return (k.craft?.got?.[m] || 0) - (k.craft?.used?.[m] || 0);
}, id);

try {
  // a find shows once the round ends, and is in the jar
  {
    const { page, ctx, errors } = await open(devices['Galaxy Tab S4']);
    await playCounted(page);
    assert.equal(await page.locator('.playground').getAttribute('data-find'), 'starmetal');
    assert.equal(await page.locator('.play-note').isHidden(), true, 'the find waits for the round to end');
    assert.equal(await jarOf(page, 'starmetal'), 1, 'it is in the jar at once (and saved)');
    // nobody taps: the ball drops and the round is over
    await page.waitForFunction(() => document.querySelector('.playground')?.dataset.phase === 'over', null, { timeout: 20000 });
    await page.waitForSelector('.play-note:not([hidden])');
    const text = await page.locator('.play-note').innerText();
    assert.match(text, /Found: Star Metal!/);
    assert.match(text, /found a silver hexagon\. It goes in your Star Metal jar at the Craft House workbench\./);
    assert.equal(await page.locator('.play-note [data-icon="mat-starmetal"]').count(), 1, 'with its pixel picture');
    await page.waitForTimeout(500); // the note's slide-in
    await page.screenshot({ path: `${out}/found-tablet.png` });
    // closed before the next round ends: the next find is told in the village
    await page.click('.play-close');
    await page.waitForTimeout(400);
    await playCounted(page);
    await page.click('.play-close');
    await page.waitForSelector('.toast');
    assert.match(await page.locator('.toast').innerText(), /Found: Star Metal! It is in your jar at the Craft House\./);
    assert.equal(await jarOf(page, 'starmetal'), 2);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  // on a phone the note fits the screen
  {
    const { page, ctx, errors } = await open(devices['Pixel 7']);
    await playCounted(page);
    await page.waitForFunction(() => document.querySelector('.playground')?.dataset.phase === 'over', null, { timeout: 20000 });
    await page.waitForSelector('.play-note:not([hidden])');
    const box = await page.locator('.play-note').boundingBox();
    const vw = page.viewportSize().width;
    assert.ok(box.x >= 0 && box.x + box.width <= vw, `the note is on the screen (${box.x}, ${box.width} of ${vw})`);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/found-phone.png` });
    assert.deepEqual(errors, []);
    await ctx.close();
  }

  // the workbench shows the jars: counts, empty ones paler, the later ones covered
  for (const [viewport, label] of [[{ width: 1280, height: 800 }, 'tablet'], [{ width: 412, height: 915 }, 'phone']]) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.clock.install({ time: at(TODAY, '16:00') });
    await page.goto(site.url);
    const s = emptyState();
    s.settings.pinHash = fallbackHash('kidquest:1234');
    s.settings.sound = false;
    s.kids.push({ id: 'kid_ava', name: 'Ava', color: '#ff6b6b', tasks: defaultTasks(), startDate: TODAY, seenUnlocks: [], seenMoves: [], owned: [], spent: 0, buddy: { species: 'fox', outfit: { background: 'bg-meadow' } }, craft: { got: { clay: 4, wood: 2, starmetal: 3, prism: 1 }, used: { wood: 2 } } });
    await page.evaluate(([st, d]) => { localStorage.setItem('kidquest.v1', JSON.stringify(st)); localStorage.setItem('kidquest.house', JSON.stringify({ kid_ava: { day: d, inside: false, place: 'craft' } })); localStorage.setItem('kidquest.night', 'day'); }, [s, TODAY]);
    await page.reload();
    await openKid(page, '[data-action="open-kid"][data-id="kid_ava"]');
    await page.clock.runFor(1500);
    for (let i = 0; i < 6 && await page.locator('#modal:not([hidden])').count(); i += 1) { await page.click('#modal [data-action="modal-close"]'); await page.clock.runFor(400); }
    await page.waitForSelector('.craft-house');
    await page.evaluate(() => document.querySelector('.c-station[data-spot="bench"]').click());
    for (let t = 0; t < 30000 && !await page.locator('#modal .jar-shelf').count(); t += 250) await page.clock.runFor(250);
    const jars = await page.$$eval('#modal .jar', (els) => els.map((e) => (e.classList.contains('later') ? 'later' : `${e.dataset.mat}:${e.querySelector('b').textContent}${e.classList.contains('empty') ? ' empty' : ''}`)));
    assert.deepEqual(jars, ['wood:0 empty', 'stone:0 empty', 'clay:4', 'ember:0 empty', 'starmetal:3', 'prism:1', 'later', 'later', 'later']);
    assert.match(await page.locator('#modal').innerText(), /The workbench opens soon/);
    await page.waitForTimeout(600); // the pop-up's fade-in runs on real time
    await page.screenshot({ path: `${out}/bench-jars-${label}.png` });
    await page.click('#modal [data-action="modal-close"]');
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  console.log('craftmats smoke: ok');
} finally {
  await browser.close();
  site.close();
}
