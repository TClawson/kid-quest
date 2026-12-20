// The Craft House (js/crafthouse.js) in the real app: it stands in every village from the first
// day; the buddy walks to its door and in, walks to a spot and hears its "opening soon" line,
// walks out the door to stand in front of the house, and the place is remembered over a reload.
// Done on two maps, on a tablet and a phone. Saves screenshots too.
// Run: node test/smoke/crafthouse.mjs [outDir]
// (needs `ln -s /opt/node-tools/node_modules node_modules` when node_modules is missing)
import { chromium } from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, addDays, fallbackHash } from '../../js/logic.js';
import { openKid } from '../helpers/open-kid.mjs';
import { TEST_DAY, at } from '../helpers/clock.mjs';
import { villageLayout } from '../../js/villagemaps.js';
import { STATIONS } from '../../js/crafthouse.js';

const out = (process.argv[2] || 'previews/crafthouse').replace(/\/$/, '');
fs.mkdirSync(out, { recursive: true });
const day = TEST_DAY;

// a brand-new kid (no chores done, nothing earned): the Craft House is open to her anyway
function family(theme) {
  const s = emptyState();
  s.settings.pinHash = fallbackHash('kidquest:1234');
  s.settings.sound = false;
  s.settings.questView = 'village';
  s.kids.push({ id: 'kid_ava', name: 'Ava', color: '#ff6b6b', tasks: defaultTasks(), startDate: day, seenUnlocks: [], seenMoves: [], owned: [], spent: 0, buddy: { species: 'fox', outfit: { background: theme } } });
  return s;
}

const site = await serve('.');
const browser = await chromium.launch();
const errors = [];

async function closeModals(page) {
  for (let i = 0; i < 6 && await page.locator('#modal:not([hidden])').count(); i += 1) {
    const close = page.locator('#modal [data-action="modal-close"]');
    if (await close.count()) await close.first().click(); else await page.keyboard.press('Escape');
    await page.clock.runFor(400);
  }
}
async function open(viewport, theme) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_|net::/.test(m.text())) errors.push(m.text()); });
  await page.clock.install({ time: at(day, '16:00') });
  await page.goto(site.url);
  // out in the village (a new day would start in the buddy's house)
  await page.evaluate(([s, d]) => { localStorage.setItem('kidquest.v1', JSON.stringify(s)); localStorage.setItem('kidquest.house', JSON.stringify({ kid_ava: { day: d, inside: false, place: 'out' } })); localStorage.setItem('kidquest.night', 'day'); }, [family(theme), day]);
  await page.reload();
  await openKid(page, '[data-action="open-kid"][data-id="kid_ava"]');
  await page.clock.runFor(1500);
  await closeModals(page);
  return { ctx, page };
}
/** Runs the page's clock on in small steps until check() holds in the page (or 30 s of its time pass). */
async function until(page, check, arg, what) {
  for (let t = 0; t < 30000; t += 250) {
    if (await page.evaluate(check, arg)) return;
    await page.clock.runFor(250);
  }
  assert.fail(`never happened: ${what}`);
}
async function shot(page, name, sel) {
  const box = await page.locator(sel).boundingBox();
  await page.screenshot({ path: `${out}/${name}.png`, clip: box });
}
const tap = (page, sel) => page.evaluate((q) => document.querySelector(q).click(), sel);
const place = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.house') || '{}').kid_ava?.place);
const buddyAt = (page) => page.evaluate(() => { const b = document.querySelector('.v-buddy'); return { x: parseFloat(b.style.left), y: parseFloat(b.style.top) }; });

const TABLET = { width: 1280, height: 800 };
const PHONE = { width: 412, height: 915 };

// (the Maker's Book is the one spot left that still says it opens soon)
for (const [theme, viewport, spot, label] of [['bg-meadow', TABLET, 'book', 'tablet'], ['bg-west', PHONE, 'book', 'phone']]) {
  const L = villageLayout(theme);
  const { ctx, page } = await open(viewport, theme);
  // the Craft House stands in the village, open from the first day
  assert.equal(await page.locator('.village .v-craft').count(), 1, `${theme}: a Craft House`);
  await tap(page, '.v-craft');
  await until(page, () => Boolean(document.querySelector('.craft-house')), null, `${theme}: the buddy walks in`);
  assert.equal(await place(page), 'craft', `${theme}: the place is remembered`);
  await page.clock.runFor(600);
  await shot(page, `${theme}-1-inside-${label}`, '.craft-house .village-view');
  // walk to a spot: it says it opens soon
  await tap(page, `.c-station[data-spot="${spot}"]`);
  await until(page, () => !document.querySelector('.craft-house .v-dialog').hidden, null, `${theme}: the ${spot} speaks`);
  assert.equal((await page.locator('.craft-house .v-dialog .v-text').textContent()).trim(), STATIONS[spot].soon);
  assert.equal((await page.locator('.craft-house .v-dialog .v-name').textContent()).trim(), STATIONS[spot].name);
  await shot(page, `${theme}-2-${spot}-${label}`, '.craft-house .village-view');
  await tap(page, '.craft-house .v-dialog [data-c="bye"]');
  // a reload keeps the buddy in the Craft House
  await page.reload();
  await openKid(page, '[data-action="open-kid"][data-id="kid_ava"]');
  await page.clock.runFor(1500);
  await closeModals(page);
  assert.equal(await page.locator('.craft-house').count(), 1, `${theme}: still in the Craft House after a reload`);
  // out the door: in front of the Craft House
  await tap(page, '.craft-house .h-spot[data-spot="door"]');
  await until(page, () => Boolean(document.querySelector('.village')), null, `${theme}: the buddy walks out`);
  assert.equal(await place(page), 'out', `${theme}: out in the village`);
  const me = await buddyAt(page);
  assert.ok(Math.hypot(me.x - L.craft.door.x, me.y - L.craft.door.y) < 12, `${theme}: the buddy stands at the Craft House's door (${me.x},${me.y})`);
  await shot(page, `${theme}-3-outside-${label}`, '.village .village-view');
  // and a reload keeps it out
  await page.reload();
  await openKid(page, '[data-action="open-kid"][data-id="kid_ava"]');
  await page.clock.runFor(1500);
  assert.equal(await page.locator('.village').count(), 1, `${theme}: still out after a reload`);
  await ctx.close();
}

await browser.close();
site.close();
if (errors.length) { console.log(errors.join('\n')); process.exit(1); }
console.log('crafthouse: ok');
