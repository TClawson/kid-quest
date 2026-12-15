// Sleep when left alone (the Pi buddy station): with it on for the device, a screen nobody has
// touched dims, then goes dark but for the sleeping buddy, which drifts to new spots; a touch
// wakes it without pressing what's underneath. The piano timer never sleeps. Off by default.
// Run: node test/smoke/idle-sleep.mjs
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { serve } from '../helpers/serve.mjs';
import { at } from '../helpers/clock.mjs';
import { emptyState, defaultTasks, addDays, fallbackHash } from '../../js/logic.js';

const day = '2026-11-09'; // a Monday
function family() {
  const s = emptyState();
  s.settings.pinHash = fallbackHash('kidquest:1234');
  s.settings.sound = false;
  s.kids.push({ id: 'kid_ben', name: 'Ben', color: '#4dabf7', tasks: defaultTasks(), startDate: addDays(day, -20), seenUnlocks: [], seenMoves: [], owned: [], spent: 0, buddy: { species: 'panda', outfit: { background: 'bg-space' } } });
  s.kids.push({ id: 'kid_ava', name: 'Ava', color: '#ff6b6b', tasks: defaultTasks(), startDate: addDays(day, -20), seenUnlocks: [], seenMoves: [], owned: [], spent: 0, buddy: { species: 'fox', outfit: { background: 'bg-meadow' } } });
  return s;
}
const shots = process.env.SHOTS;

const site = await serve('.');
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { throw e; });
  await page.clock.install({ time: at(day, '07:30') });
  await page.goto(site.url);
  await page.evaluate((s) => { localStorage.setItem('kidquest.v1', JSON.stringify(s)); }, family());
  const phase = () => page.evaluate(() => document.querySelector('.idle-veil')?.dataset.phase || '');

  const step = async (ms, n = 1) => { for (let i = 0; i < n; i += 1) await page.clock.runFor(ms); };

  // off by default: six minutes alone on the kids' picker and nothing sleeps
  await page.reload();
  await page.waitForSelector('[data-action="open-kid"]');
  await step(60_000, 6);
  assert.equal(await phase(), '', 'a device without the setting never sleeps');

  // on by the address (the Pi's kiosk line), and the device remembers it
  await page.goto(`${site.url}?sleep=on`);
  await page.waitForSelector('[data-action="open-kid"]');
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.idleSleep'))), { on: true, minutes: 2 }, 'the device remembers it');
  await step(60_000); await step(50_000);
  assert.equal(await phase(), '', 'still awake before two minutes');
  await step(15_000);
  assert.equal(await phase(), 'drowsy', 'dark but for the buddy after two minutes');
  await step(31_000);
  assert.equal(await phase(), 'asleep', 'asleep half a minute later');
  assert.equal(await page.locator('.idle-veil canvas.live-buddy').count(), 2, "on the picker, every kid's buddy sleeps");
  await step(1000, 6);
  if (shots) await page.screenshot({ path: `${shots}/asleep-picker.png` });

  // it drifts to a new spot now and then
  const spot = () => page.evaluate(() => { const b = document.querySelector('.idle-bed'); return `${b.style.left} ${b.style.top}`; });
  const first = await spot();
  await step(61_000);
  assert.notEqual(await spot(), first, 'the sleeping buddies move');

  // a touch wakes it, and doesn't press the kid's button underneath
  const kidBtn = await page.locator('[data-action="open-kid"][data-id="kid_ava"]').boundingBox();
  await page.mouse.click(kidBtn.x + kidBtn.width / 2, kidBtn.y + kidBtn.height / 2);
  await step(300);
  if (shots) await page.screenshot({ path: `${shots}/waking.png` });
  await step(1500);
  assert.equal(await phase(), '', 'awake again after a touch');
  assert.equal(await page.locator('.screen.kid').count(), 0, "the waking touch didn't open a kid's screen");

  console.log('idle sleep: ok');
} finally {
  await browser.close();
  site.close();
}
