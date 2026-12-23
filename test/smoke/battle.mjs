// The battle screen of the two tabletop games (js/battle.js) in the real app, at the buddy
// station's size (1280 x 720). From the guide shelf: a Portal Skirmish between two kids with
// shots until a hit is saved or sticks (the defender rolls their own saves), Undo gives back the
// battle as it was, a reload finds the battle where it stopped, and it can be ended without a
// record. Then a whole Starboard game: a piece is taken, the hero falls, Undo takes the win back,
// and only "All done" writes the records, once. At the end the setup on an upright phone.
// Nothing here waits a fixed time: the dice decide what comes next, so the test looks and answers.
// Run: node test/smoke/battle.mjs [outDir]
// (needs `ln -s /opt/node-tools/node_modules node_modules` when node_modules is missing)
import { chromium } from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, fallbackHash } from '../../js/logic.js';
import { openKid } from '../helpers/open-kid.mjs';
import * as R from '../../js/battlerules.js';

const out = (process.argv[2] || 'previews/battle').replace(/\/$/, '');
fs.mkdirSync(out, { recursive: true });

const s = emptyState();
s.settings.pinHash = fallbackHash('kidquest:1234');
s.settings.sound = false;
s.settings.questView = 'village';
for (const [id, name, species] of [['kid_ava', 'Ava', 'fox'], ['kid_ben', 'Ben', 'cat']]) {
  s.kids.push({ id, name, color: '#ff6b6b', tasks: defaultTasks(), startDate: '2026-12-01', seenUnlocks: [], seenMoves: [], owned: [], spent: 0, buddy: { species, outfit: { background: 'bg-meadow' } } });
}

const KID = '[data-action="open-kid"][data-id="kid_ava"]';

const site = await serve('.');
const browser = await chromium.launch();
const errors = [];
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
page.setDefaultTimeout(15000);
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

const has = (q) => page.locator(`[data-b="${q}"]:not([disabled])`).count();
const press = (q) => page.click(`[data-b="${q}"]:not([disabled])`);
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
const battle = () => page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.battle') || 'null'));
const craft = (id) => page.evaluate((k) => JSON.parse(localStorage.getItem('kidquest.v1')).kids.find((x) => x.id === k).craft || {}, id);
const shelf = async (game) => {
  await page.evaluate(async () => (await import('./js/craftguides.js')).openGuides());
  await page.click(`.guide-battle[data-id="${game}"]`);
  await page.waitForSelector('.battle');
};
/** Answers what a shot asks (save, reroll, splash) until the figure's buttons are back. */
async function afterShot() {
  let saved = false;
  for (let i = 0; i < 300; i += 1) {
    if (await has('saves:')) { if (!saved) await shot('3-roll-to-save'); saved = true; await press('saves:'); }
    else if (await has('keepit:')) await press('keepit:');
    else if (await has('manyok:')) await press('manyok:');
    else if (await has('end:')) return saved;
    await page.waitForTimeout(100);
  }
  throw new Error('the shot never ended');
}

await page.goto(site.url);
await page.evaluate((v) => localStorage.setItem('kidquest.v1', JSON.stringify(v)), s);
await page.reload();
await openKid(page, KID);

// ---- Portal Skirmish ----
await shelf('portal-skirmish');
await press('who:0:kid_ava');
await press('who:1:kid_ben');
await shot('1-setup');
await press('start:');
await press('mpick:0');
await press('mgo:');
await press('first:');
const mine = () => page.waitForFunction(() => /tap the figure that goes now/.test(document.querySelector('.bt-panel')?.textContent || ''));
await mine();
// a seed whose next shot hits, put into the paused battle: the reload must find the battle again
const set = await battle();
const side = set.side;
const line = `${side}2`; const leader = `${1 - side}1`;
set.seed = [...Array(1000).keys()].find((n) => {
  const b = structuredClone({ ...set, seed: n });
  R.pick(b, line); R.act(b, 'aim'); R.fire(b, leader, 0, false);
  return R.hitsOf(b.shot) > 0;
});
await page.evaluate((b) => { localStorage.setItem('kidquest.battle', JSON.stringify(b)); Storage.prototype.setItem = () => {}; }, set);
await page.reload();
await openKid(page, KID);
await shelf('portal-skirmish');
await mine();
assert.equal((await battle()).mission, 'sparks', 'a reload finds the battle where it stopped');

// a Line figure aims, then shoots the other side's Leader at Short
await press(`tap:${line}`);
await press('act:aim');
await press('act:target');
await press(`tap:${leader}`);
await press('range:0');
await shot('2-range');
const before = await battle();
await press((await has('fire:0')) ? 'fire:0' : 'fire:1');
assert.ok(await afterShot(), 'a shot that hits lets the other side roll to save');
await shot('4-after-the-shot');
const shotAt = (b) => b.figs.find((f) => f.id === leader);
assert.ok((await battle()).turn, 'it is still that figure\'s turn');
for (let i = 0; i < 6 && JSON.stringify((await battle()).figs) !== JSON.stringify(before.figs); i += 1) {
  await press('undo:');
  await page.waitForFunction(() => !document.querySelector('.bt-dicebox .tumble'));
}
assert.deepEqual(shotAt(await battle()), shotAt(before), 'Undo takes the whole shot back');

// ending a battle early keeps nothing
await press('menu:');
await press('quit:');
await press('quit2:');
await page.waitForSelector('.bt-setup');
assert.equal(await battle(), null);
assert.equal((await craft('kid_ava')).fgames || 0, 0, 'a battle that was ended counts for nobody');

// ---- Starboard ----
await press('game:starboard');
await press('who:0:kid_ava');
await press('who:1:kid_ben');
await press('start:');
await press('sbgo:0');
await press('tap:02');
await press('tap:12');
await press('sbdone:'); // free again once the taken piece has beamed home
await press('tap:11');
await press('sbdone:');
await press('tap:04');
await press('tap:10');
await page.waitForSelector('[data-b="leave:"], [data-b="again:"]');
await page.waitForSelector('.bt-big.winner');
await shot('5-winner');
assert.match(await page.textContent('.bt-big.winner'), /Ava wins/);
assert.equal((await craft('kid_ava')).fgames || 0, 0, 'no record before the kids are done: the win can still be taken back');
await press('undo:');
await page.waitForSelector('.bt-big.winner', { state: 'detached' });
await press('tap:10');
await page.waitForSelector('.bt-big.winner');
await press('leave:');
await page.waitForSelector('.battle', { state: 'detached' });
const [ava, ben] = [await craft('kid_ava'), await craft('kid_ben')];
const total = (c, k) => (typeof c[k] === 'object' ? Object.values(c[k]).reduce((a, n) => a + n, 0) : c[k] || 0);
assert.ok(total(ava, 'fgames') > 0 && total(ava, 'fwins') > 0, 'the winner\'s figures have a win');
assert.ok(total(ben, 'fgames') > 0 && total(ben, 'fwins') === 0, 'the other side\'s figures have a game');
assert.ok(Object.values(ava.fgames).every((n) => n === 1), 'each figure counts one game, also after Undo');

// ---- the setup on an upright phone: everything can be reached ----
await page.setViewportSize({ width: 390, height: 844 });
await shelf('starboard');
await page.waitForSelector('.bt-setup');
await shot('6-phone');
assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'nothing sticks out at the side');
await page.locator('[data-b="start:"]').scrollIntoViewIfNeeded();
await press('who:1:kid_ben');
await press('start:');
await press('sbgo:1');
await shot('7-phone-turn');

assert.deepEqual(errors, []);
await browser.close();
site.close?.();
console.log('battle screen: ok');
process.exit(0);
