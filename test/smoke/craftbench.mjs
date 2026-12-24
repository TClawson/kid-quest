// The Craft House's workbench (js/craftbench.js, js/craftrecipes.js) in the real app: walking up to
// the bench opens it; a tap on a jar puts one on the bench and a tap on a pile takes it back; two
// kinds that go together spark; a near miss says how it went; the right mix finds the Ranger
// Rifleman, shows its three poses drawn from the picture sheet, and is saved without spending a
// thing; the recipe book shows it in full and the rest as shadows with riddles, the hero asleep and
// the kits still to come; a swap gives three of one kind for one of another. Making it for
// real: pick a pose, ask a grown-up (the jars give it up, it waits on the bench), and in Parents ›
// Today the grown-up says Yes, gets the print file's name, and taps Printed: it moves to the kid's
// shelf of things made (the Craft House's shelf spot opens it). Not now gives the materials back.
// The first visit picks a starter squad (its week's line and the tutorial recipe shown openly), and
// a chore week done Monday to Friday gives a map material of the kid's choice. A brother's find
// shows on the bench as news (one material, never the mix); a gift of one material a day goes to a
// brother who has picked his squad, and shows on the bench of the kid who got it.
// Run: node test/smoke/craftbench.mjs [outDir]
// (needs `ln -s /opt/node-tools/node_modules node_modules` when node_modules is missing)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, fallbackHash, addDays, weekStart } from '../../js/logic.js';
import { STARTER_BAGS } from '../../js/craftmats.js';
import { TEST_DAY as TODAY, at } from '../helpers/clock.mjs';
import { openKid, openParents } from '../helpers/open-kid.mjs';

const out = (process.argv[2] || 'previews/craftbench').replace(/\/$/, '');
fs.mkdirSync(out, { recursive: true });

const site = await serve('.');
const browser = await chromium.launch();

// a kid whose starter week is long over and its bag used up: the bench as it is from then on
const OLD_START = { starter: { sq: 'rangers', d: '2026-11-01' }, sbag: STARTER_BAGS.rangers };

/** Ava in the Craft House with some materials, walked up to the workbench. */
async function atBench(viewport, craft, { tasks = defaultTasks(), log = {}, start = TODAY, others = [] } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: at(TODAY, '16:00') });
  await page.goto(site.url);
  const s = emptyState();
  s.settings.pinHash = fallbackHash('kidquest:1234');
  s.settings.sound = false;
  s.kids.push({ id: 'kid_ava', name: 'Ava', color: '#ff6b6b', tasks, startDate: start, seenUnlocks: [], seenMoves: [], owned: [], spent: 0, buddy: { species: 'fox', outfit: { background: 'bg-meadow' } }, craft });
  for (const o of others) s.kids.push({ color: '#4dabf7', tasks: defaultTasks(), startDate: start, seenUnlocks: [], seenMoves: [], owned: [], spent: 0, buddy: { species: 'cat', outfit: {} }, ...o });
  s.log = log;
  await page.evaluate(([st, d]) => { localStorage.setItem('kidquest.v1', JSON.stringify(st)); localStorage.setItem('kidquest.house', JSON.stringify({ kid_ava: { day: d, inside: false, place: 'craft' } })); localStorage.setItem('kidquest.night', 'day'); }, [s, TODAY]);
  await page.reload();
  await openKid(page, '[data-action="open-kid"][data-id="kid_ava"]');
  await page.clock.runFor(1500);
  for (let i = 0; i < 6 && await page.locator('#modal:not([hidden])').count(); i += 1) { await page.click('#modal [data-action="modal-close"]'); await page.clock.runFor(400); }
  await page.waitForSelector('.craft-house');
  await page.evaluate(() => document.querySelector('.c-station[data-spot="bench"]').click());
  for (let t = 0; t < 30000 && !await page.locator('.screen.bench .bn-tabs, .bn-starter').count(); t += 250) await page.clock.runFor(250);
  await page.waitForSelector('.screen.bench .bn-tabs, .bn-starter');
  return { ctx, page, errors };
}

const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v1')).kids[0].craft);
const tap = async (page, sel) => { await page.click(sel); await page.clock.runFor(100); };
/** Every picture on the screen (or in the pop-up) has been drawn from its sheet. */
async function drawn(page, scope) {
  for (let t = 0; t < 5000; t += 100) {
    if (await page.$$eval(`${scope} canvas[data-pic]`, (cs) => cs.length && cs.every((c) => c.dataset.drawn === '1'))) return;
    await page.waitForTimeout(100);
  }
  assert.fail(`the pictures in ${scope} were drawn`);
}

try {
  {
    const { ctx, page, errors } = await atBench({ width: 1280, height: 800 }, { ...OLD_START, got: { clay: 6, starmetal: 3, stone: 1, ember: 2, prism: 1 } });
    // the shelf: every material's jar, none covered any more
    const shelf = await page.$$eval('.bn-shelf .jar', (els) => els.map((e) => (e.classList.contains('later') ? 'later' : `${e.dataset.mat}:${e.querySelector('b').textContent}`)));
    assert.deepEqual(shelf, ['wood:0', 'stone:1', 'clay:6', 'iron:0', 'ember:2', 'seaglass:0', 'starmetal:3', 'vine:0', 'prism:1']);
    assert.equal(await page.locator('.bn-shelf .jar[data-mat="wood"]').isDisabled(), true, 'an empty jar can\'t be tapped');
    assert.equal(await page.locator('.bn-try').isDisabled(), true, 'nothing to try yet');
    // three Clay and one Star Metal: they spark together; a tap on a pile takes one back
    for (let i = 0; i < 3; i += 1) await tap(page, '.bn-shelf .jar[data-mat="clay"]');
    await tap(page, '.bn-shelf .jar[data-mat="starmetal"]');
    await tap(page, '.bn-shelf .jar[data-mat="stone"]');
    assert.equal(await page.locator('.bn-shelf .jar[data-mat="clay"] b').innerText(), '3', 'the jar shows what is left');
    await tap(page, '.bn-pile[data-mat="stone"]');
    assert.deepEqual(await page.$$eval('.bn-pile', (els) => els.map((e) => `${e.dataset.mat}:${e.querySelector('b').textContent}${e.classList.contains('spark') ? ' spark' : ''}`)), ['clay:3 spark', 'starmetal:1 spark']);
    // a near miss
    await tap(page, '.bn-try');
    assert.equal(await page.locator('.bn-say').innerText(), 'Almost. A little more of the starry one.');
    assert.equal(await page.locator('.bn-say').getAttribute('class'), 'bn-say near');
    assert.deepEqual((await saved(page)).tries, { 'ranger-rifleman': 1 });
    await page.screenshot({ path: `${out}/bench-near-tablet.png` });
    // the right mix: the Ranger Rifleman, its three poses drawn, nothing spent
    await tap(page, '.bn-shelf .jar[data-mat="starmetal"]');
    await tap(page, '.bn-try');
    await page.waitForSelector('#modal:not([hidden]) .bn-poses');
    assert.match(await page.locator('#modal h2').innerText(), /You found the Ranger Rifleman!/);
    assert.deepEqual(await page.$$eval('#modal .bn-pose span', (els) => els.map((e) => e.textContent)), ['Fire', 'Charge', 'Rocket leap']);
    assert.equal(await page.locator('#modal [data-action="bench-make"]').isDisabled(), true, 'a pose first');
    await drawn(page, '#modal');
    const craft = await saved(page);
    assert.deepEqual(craft.found, { 'ranger-rifleman': { d: TODAY } });
    assert.equal(craft.used, undefined, 'trying never spends');
    await page.waitForTimeout(600); // the pop-up's fade-in runs on real time
    await page.screenshot({ path: `${out}/found-tablet.png` });
    await page.click('#modal [data-action="modal-close"]');
    assert.match(await page.locator('.bn-say').innerText(), /You found the Ranger Rifleman!/);
    // the same mix again: known
    await tap(page, '.bn-try');
    assert.equal(await page.locator('#modal:not([hidden])').count(), 0, 'no pop-up for a thing already found');
    assert.match(await page.locator('.bn-say').innerText(), /You know this one: the Ranger Rifleman/);

    // the recipe book: the rifleman in full, four shadows with riddles, the hero asleep
    await tap(page, '.bn-tab[data-tab="book"]');
    const cards = await page.$$eval('.bn-grid .bn-card', (els) => els.map((e) => [...e.classList].filter((c) => c !== 'bn-card').join(' ')));
    assert.deepEqual(cards, ['found', 'shadow', 'shadow', 'shadow', 'shadow', 'asleep']);
    assert.match(await page.locator('.bn-count').innerText(), /1 of 6 found/);
    assert.match(await page.locator('.bn-card.asleep').innerText(), /Something big wakes after you make 3 Star Rangers\. \(0 of 3 made\)/);
    const riddles = await page.$$eval('.bn-card.shadow small', (els) => els.map((e) => e.textContent));
    assert.equal(riddles.length, 4);
    for (const r of riddles) assert.doesNotMatch(r, /\d|\b(two|three|four|five)\b/i, `no amounts: "${r}"`);
    await drawn(page, '.bn-grid');
    // a shadow is one flat color: no part of the figure shows through
    const colors = await page.$eval('.bn-card.shadow canvas', (c) => {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      const seen = new Set();
      for (let i = 0; i < d.length; i += 4) if (d[i + 3]) seen.add(`${d[i]},${d[i + 1]},${d[i + 2]}`);
      return [...seen];
    });
    assert.equal(colors.length, 1, `a shadow is one color (${colors.length})`);
    await page.screenshot({ path: `${out}/book-rangers-tablet.png` });
    // a found card shows its poses again
    await tap(page, '.bn-card.found');
    await page.waitForSelector('#modal:not([hidden]) .bn-poses');
    assert.equal(await page.locator('#modal h2').innerText(), 'Ranger Rifleman');
    await page.click('#modal [data-action="modal-close"]');
    // the Ember Clan: all shadows and the Ash King asleep; still to come: the kits
    await tap(page, '.bn-stab[data-squad="ember"]');
    assert.deepEqual(await page.$$eval('.bn-grid .bn-card', (els) => els.map((e) => [...e.classList].filter((c) => c !== 'bn-card').join(' '))), ['shadow', 'shadow', 'shadow', 'shadow', 'shadow', 'asleep']);
    await drawn(page, '.bn-grid');
    await page.screenshot({ path: `${out}/book-ember-tablet.png` });
    // the other squads: the same, each its own pictures
    for (const sq of ['tide', 'wild', 'castle']) {
      await tap(page, `.bn-stab[data-squad="${sq}"]`);
      assert.deepEqual(await page.$$eval('.bn-grid .bn-card', (els) => els.map((e) => [...e.classList].filter((c) => c !== 'bn-card').join(' '))), ['shadow', 'shadow', 'shadow', 'shadow', 'shadow', 'asleep'], sq);
      await drawn(page, '.bn-grid');
      await page.screenshot({ path: `${out}/book-${sq}-tablet.png` });
    }
    await tap(page, '.bn-stab[data-squad="more"]');
    assert.equal(await page.locator('.bn-card.later').count(), 5);
    assert.equal(await page.locator('canvas').count() - await page.locator('.craft-house canvas').count(), 0, 'nothing drawn for what is still to come');

    // a swap: three Clay for one Ember
    await tap(page, '.bn-tab[data-tab="swap"]');
    assert.deepEqual(await page.$$eval('.bn-shelf .jar', (els) => els.map((e) => e.dataset.mat)), ['clay', 'starmetal'], 'only a jar with three or more can be given');
    await tap(page, '.jar[data-action="swap-give"][data-mat="clay"]');
    assert.deepEqual(await page.$$eval('.jar[data-action="swap-get"]', (els) => els.map((e) => e.dataset.mat)), ['wood', 'stone', 'iron', 'ember', 'seaglass', 'starmetal', 'vine'], 'never a Prism');
    await tap(page, '.jar[data-action="swap-get"][data-mat="ember"]');
    await page.screenshot({ path: `${out}/swap-tablet.png` });
    await tap(page, '[data-action="swap-go"]');
    await page.waitForSelector('#modal:not([hidden]) [data-action="modal-yes"]');
    await page.click('#modal [data-action="modal-yes"]');
    await page.clock.runFor(200);
    const after = await saved(page);
    assert.deepEqual([after.got.clay - (after.used?.clay || 0), after.got.ember - (after.used?.ember || 0)], [3, 3]);
    assert.match(await page.locator('.toast').innerText(), /Swapped! 1 Ember is in your jar\./);
    // back to the Craft House
    await tap(page, '[data-action="bench-back"]');
    await page.waitForSelector('.craft-house');
    assert.deepEqual(errors, []);
    await ctx.close();
  }

  // a phone: the bench and the book fit the screen
  {
    const { ctx, page, errors } = await atBench({ width: 412, height: 915 }, { ...OLD_START, got: { clay: 3, starmetal: 2, wood: 1, ember: 1 }, found: { 'ranger-rifleman': { d: TODAY }, 'ember-warrior': { d: TODAY } }, made: { m0: { r: 'ranger-rifleman', p: 'leap', d: TODAY, s: 'yes' } } });
    for (let i = 0; i < 2; i += 1) await tap(page, '.bn-shelf .jar[data-mat="clay"]');
    await tap(page, '.bn-shelf .jar[data-mat="starmetal"]');
    await tap(page, '.bn-shelf .jar[data-mat="wood"]');
    await tap(page, '.bn-try');
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(await wide() <= 412, `the bench fits (${await wide()})`);
    assert.match(await page.locator('.bn-waits').innerText(), /Ranger Rifleman[\s\S]*Rocket leap[\s\S]*Printing soon!/);
    await page.screenshot({ path: `${out}/bench-phone.png`, fullPage: true });
    await tap(page, '.bn-tab[data-tab="book"]');
    await drawn(page, '.bn-grid');
    assert.ok(await wide() <= 412, `the book fits (${await wide()})`);
    await page.screenshot({ path: `${out}/book-phone.png`, fullPage: true });
    await tap(page, '.bn-stab[data-squad="ember"]');
    await drawn(page, '.bn-grid');
    await page.screenshot({ path: `${out}/book-ember-phone.png`, fullPage: true });
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  // making it for real: pick a pose, ask; the grown-up says yes, downloads, marks it printed
  {
    const { ctx, page, errors } = await atBench({ width: 1280, height: 800 }, { ...OLD_START, got: { clay: 4, starmetal: 2, ember: 2 }, found: { 'ranger-rifleman': { d: TODAY }, 'ember-warrior': { d: TODAY } } });
    await tap(page, '.bn-tab[data-tab="book"]');
    await tap(page, '.bn-card.found');
    await page.waitForSelector('#modal:not([hidden]) .bn-poses');
    await drawn(page, '#modal');
    assert.match(await page.locator('#modal .bn-costs').innerText(), /It takes\s*3\s*Clay\s*2\s*Star Metal/);
    await page.click('#modal .bn-pose[data-pose="charge"]');
    await page.waitForSelector('#modal .bn-pose.on[data-pose="charge"]');
    await drawn(page, '#modal');
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/make-pick-tablet.png` });
    await page.click('#modal [data-action="bench-make"]');
    await page.waitForSelector('#modal', { state: 'hidden' });
    let craft = await saved(page);
    const [key] = Object.keys(craft.made);
    assert.deepEqual(craft.made[key], { r: 'ranger-rifleman', p: 'charge', d: TODAY, s: 'ask' });
    assert.deepEqual(craft.used, { clay: 3, starmetal: 2 }, 'the jars give it up');
    assert.match(await page.locator('.bn-say').innerText(), /Asked! A grown-up will print your Ranger Rifleman\./);
    assert.match(await page.locator('.bn-waits').innerText(), /Ranger Rifleman[\s\S]*Charge[\s\S]*Waiting/);
    await drawn(page, '.bn-waits');
    await page.screenshot({ path: `${out}/waiting-tablet.png` });
    // nothing on the shelf yet
    await tap(page, '.bn-tab[data-tab="made"]');
    assert.match(await page.locator('.screen.bench').innerText(), /Nothing made yet/);
    // Parents › Today
    await tap(page, '[data-action="bench-back"]');
    await openParents(page);
    await page.waitForSelector('[data-pin="1"], .screen.parent');
    if (await page.locator('[data-pin="1"]').count()) for (const k of '1234') await page.click(`[data-pin="${k}"]`);
    await page.waitForSelector('.craft-makes .mk-row');
    assert.match(await page.locator('.craft-makes .mk-row .grow').innerText(), /Ava asks for a 3D print: Ranger Rifleman \(Charge\)/);
    await tap(page, '.craft-makes [data-action="make-yes"]');
    assert.equal(await page.locator('.craft-makes .mk-file code').innerText(), 'ranger-rifleman-charge.zip');
    await tap(page, '.craft-makes [data-action="make-copy"]');
    assert.match(await page.locator('.toast').innerText(), /Copied ranger-rifleman-charge\.zip/);
    assert.equal((await saved(page)).made[key].s, 'yes');
    await drawn(page, '.craft-makes');
    await page.locator('.craft-makes').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${out}/parent-yes-tablet.png` });
    await tap(page, '.craft-makes [data-action="make-printed"]');
    craft = await saved(page);
    assert.deepEqual(craft.made[key], { r: 'ranger-rifleman', p: 'charge', d: TODAY, s: 'printed', pd: TODAY });
    assert.equal(await page.locator('.craft-makes').count(), 0, 'nothing left to print');
    assert.match(await page.locator('.toast').innerText(), /Ava's Ranger Rifleman is on their shelf of things made\./);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  // the shelf spot opens the things made; Not now gives the materials back
  {
    const { ctx, page, errors } = await atBench({ width: 412, height: 915 }, {
      ...OLD_START, got: { clay: 6, starmetal: 4, ember: 2 }, used: { clay: 2, ember: 3 },
      found: { 'ranger-rifleman': { d: TODAY }, 'ember-warrior': { d: TODAY } },
      made: { m1: { r: 'ranger-rifleman', p: 'fire', d: TODAY, s: 'printed', pd: TODAY }, m2: { r: 'ember-warrior', p: 'drive', d: TODAY, s: 'printed', pd: TODAY }, m3: { r: 'ranger-rifleman', p: 'leap', d: TODAY, s: 'ask' } },
    });
    await tap(page, '[data-action="bench-back"]');
    await page.waitForSelector('.craft-house');
    await page.evaluate(() => document.querySelector('.c-station[data-spot="shelf"]').click());
    for (let t = 0; t < 30000 && !await page.locator('.bn-tab.on[data-tab="made"]').count(); t += 250) await page.clock.runFor(250);
    assert.deepEqual(await page.$$eval('.bn-shelfpage .bn-h', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim())), ['Star Rangers 1 of 5 troopers', 'Ember Clan 1 of 5 troopers', 'Tide Watch 0 of 5 troopers', 'Wild Runners 0 of 5 troopers', 'Castle Guard 0 of 5 troopers']);
    assert.equal(await page.locator('.bn-made .bn-pose').count(), 2);
    await drawn(page, '.bn-made');
    await page.screenshot({ path: `${out}/made-phone.png`, fullPage: true });
    await tap(page, '[data-action="bench-back"]');
    await openParents(page);
    await page.waitForSelector('[data-pin="1"], .screen.parent');
    if (await page.locator('[data-pin="1"]').count()) for (const k of '1234') await page.click(`[data-pin="${k}"]`);
    await page.waitForSelector('.craft-makes .mk-row');
    await page.locator('.craft-makes').scrollIntoViewIfNeeded();
    await drawn(page, '.craft-makes');
    await page.screenshot({ path: `${out}/parent-ask-phone.png` });
    await tap(page, '.craft-makes [data-action="make-no"]');
    await page.waitForSelector('#modal:not([hidden]) [data-action="modal-yes"]');
    await page.click('#modal [data-action="modal-yes"]');
    await page.clock.runFor(200);
    const craft = await saved(page);
    assert.equal(craft.made.m3, undefined, 'the ask is gone');
    assert.deepEqual([craft.got.clay - craft.used.clay, craft.got.starmetal - (craft.used.starmetal || 0)], [7, 6], 'its materials are back');
    assert.equal(await page.locator('.craft-makes').count(), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  // the first visit: pick a starter squad; its week's line and the tutorial recipe, shown openly
  {
    const { ctx, page, errors } = await atBench({ width: 412, height: 915 }, {});
    assert.equal(await page.locator('.bn-tabs').count(), 0, 'no bench before a squad is picked');
    assert.deepEqual(await page.$$eval('.bn-squad b', (els) => els.map((e) => e.textContent)), ['Star Rangers', 'Ember Clan', 'Tide Watch', 'Wild Runners', 'Castle Guard']);
    await drawn(page, '.bn-starter');
    await page.screenshot({ path: `${out}/starter-pick-phone.png`, fullPage: true });
    await tap(page, '[data-action="bench-starter"][data-squad="ember"]');
    await page.waitForSelector('#modal:not([hidden]) [data-action="modal-yes"]');
    await page.click('#modal [data-action="modal-yes"]');
    await page.clock.runFor(200);
    await page.waitForSelector('.bn-tabs');
    assert.deepEqual((await saved(page)).starter, { sq: 'ember', d: TODAY });
    assert.match(await page.locator('.bn-banner').innerText(), /Starter week, day 1 of 7: your chores hide 4 materials a day for the Ember Clan\. 25 more to come\./);
    assert.match(await page.locator('.bn-tut').innerText(), /Your first recipe, the Ash Warrior: put 3 Clay and 2 Ember on the bench and tap Try!/);
    await page.screenshot({ path: `${out}/starter-bench-phone.png`, fullPage: true });
    await tap(page, '.bn-tab[data-tab="book"]');
    assert.equal(await page.locator('.bn-stab.on').getAttribute('data-squad'), 'ember', 'the book opens on the starter squad');
    assert.deepEqual(await page.$$eval('.bn-grid .bn-card', (els) => els.map((e) => [...e.classList].filter((c) => c !== 'bn-card').join(' '))), ['tutorial', 'shadow', 'shadow', 'shadow', 'shadow', 'asleep']);
    await drawn(page, '.bn-grid');
    await page.screenshot({ path: `${out}/starter-book-phone.png`, fullPage: true });
    assert.deepEqual(errors, []);
    await ctx.close();
  }

  // a chore week done Monday to Friday: pick a map material, once
  {
    const tasks = defaultTasks();
    const monday = addDays(weekStart(TODAY), -7);
    const log = {};
    for (let i = 0; i < 5; i += 1) log[addDays(monday, i)] = { kid_ava: { tasks: Object.fromEntries(tasks.filter((t) => t.period !== 'exercise').map((t) => [t.id, { status: 'done' }])), excused: false } };
    const { ctx, page, errors } = await atBench({ width: 1280, height: 800 }, { ...OLD_START }, { tasks, log, start: addDays(monday, -7) });
    await page.waitForSelector('.bn-week');
    assert.deepEqual(await page.$$eval('.bn-week [data-action="bench-week"]', (els) => els.map((e) => e.dataset.mat)), ['iron', 'ember', 'seaglass', 'starmetal', 'vine']);
    await page.screenshot({ path: `${out}/week-pick-tablet.png` });
    await tap(page, '.bn-week [data-mat="starmetal"]');
    const craft = await saved(page);
    assert.deepEqual(craft.week, { [monday]: 'starmetal' });
    assert.equal(craft.got.starmetal, 1);
    assert.equal(await page.locator('.bn-week').count(), 0, 'once a week');
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  // brothers and sisters: Ben's find is news on Ava's bench; Ava gives Ben one Clay (Sam has no squad yet)
  {
    const others = [
      { id: 'kid_ben', name: 'Ben', craft: { ...OLD_START, found: { 'ember-warrior': { d: TODAY } } } },
      { id: 'kid_sam', name: 'Sam' },
    ];
    const { ctx, page, errors } = await atBench({ width: 1280, height: 800 }, { ...OLD_START, got: { clay: 2, starmetal: 1 } }, { others });
    const news = await page.locator('.bn-news li').allInnerTexts();
    assert.equal(news.length, 1);
    assert.match(news[0], /Ben found something new today! It had Ember in it\./);
    await tap(page, '[data-action="bench-tab"][data-tab="swap"]');
    assert.deepEqual(await page.$$eval('[data-action="gift-to"]', (els) => els.map((e) => e.dataset.to)), ['kid_ben'], 'only a brother or sister with a squad');
    await tap(page, '[data-action="gift-to"][data-to="kid_ben"]');
    await tap(page, '[data-action="gift-mat"][data-mat="clay"]');
    await page.screenshot({ path: `${out}/gift-tablet.png`, fullPage: true });
    await tap(page, '[data-action="gift-go"]');
    await page.waitForSelector('#modal:not([hidden]) [data-action="modal-yes"]');
    await page.click('#modal [data-action="modal-yes"]');
    await page.clock.runFor(300);
    const kids = await page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v1')).kids);
    assert.deepEqual(kids[0].craft.gave, { d: TODAY, to: 'kid_ben', m: 'clay' });
    assert.equal(kids[0].craft.got.clay - (kids[0].craft.used?.clay || 0), 1, 'it left Ava\'s jar');
    assert.equal(kids[1].craft.got.clay, 1, 'and is in Ben\'s');
    assert.deepEqual(Object.values(kids[1].craft.gifts), [{ from: 'kid_ava', m: 'clay', d: TODAY }]);
    assert.match(await page.innerText('.bn-gift-h ~ .bn-say'), /You gave Ben 1 Clay today/);
    assert.deepEqual(errors, []);
    await ctx.close();
  }

  // a gift Ava got shows on her bench (on a phone)
  {
    const others = [{ id: 'kid_ben', name: 'Ben', craft: { ...OLD_START } }];
    const { ctx, page, errors } = await atBench({ width: 412, height: 915 }, { ...OLD_START, got: { ember: 1 }, gifts: { g1: { from: 'kid_ben', m: 'ember', d: TODAY } } }, { others });
    assert.match(await page.innerText('.bn-gift'), /Ben gave you 1 Ember today!/);
    await page.screenshot({ path: `${out}/gift-got-phone.png`, fullPage: true });
    await tap(page, '[data-action="bench-tab"][data-tab="swap"]');
    await page.screenshot({ path: `${out}/gift-tab-phone.png`, fullPage: true });
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  console.log('craftbench smoke: ok');
} finally {
  await browser.close();
  site.close();
}
