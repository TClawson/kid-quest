// Buccaneer Bay in the real app:
// - the parchment has a riddle; a wrong patch gives a joke and a hint, the right one the day's chest,
//   which is saved, and then a joke can be buried for a sibling
// - on the ship: a shot from the cannon with a record, the plank, the crow's nest's sight
// - a sword fight with Bony Tony is won by tapping when his blade flashes
// - a quest tapped from the ship brings the buddy ashore and to the villager
// - the bell's show, the kraken with the toothache, plays to its end, and the map is back afterwards
// Run: node test/smoke/pirate-app.mjs [outDir] (with a folder it leaves pictures there)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { serve } from '../helpers/serve.mjs';
import { addDays, emptyState, defaultTasks, dateKey } from '../../js/logic.js';
import { PATCHES, chestPatch, patchOf } from '../../js/piratehoard.js';
import { openKid, closePops } from '../helpers/open-kid.mjs';

const out = process.argv[2];
if (out) fs.mkdirSync(out, { recursive: true });
const site = await serve('.');
const browser = await chromium.launch();
const errors = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.stack || e.message));
  await page.clock.install({ time: new Date(`${dateKey()}T15:00:00`) });
  await page.goto(site.url);
  const saved = emptyState();
  saved.settings.pinHash = 'sha256:test';
  saved.settings.sound = false;
  saved.kids.push({ id: 'kid_ava', name: 'Ava', color: '#1c7ed6', tasks: defaultTasks(), startDate: addDays(dateKey(), -9), owned: ['bg-pirate'], buddy: { species: 'fox', outfit: { background: 'bg-pirate' } } });
  for (let i = 2; i <= 5; i += 1) saved.log[addDays(dateKey(), -i)] = { kid_ava: { tasks: {}, chest: { tier: 'silver', kind: 'piece', map: 'bg-pirate' } } }; // its treasure map is whole
  await page.evaluate(([s, night]) => { localStorage.setItem('kidquest.v1', JSON.stringify(s)); localStorage.setItem('kidquest.night', night); }, [saved, process.env.NIGHT ? 'night' : 'day']);
  await page.reload();
  const run = async (ms) => { for (let t = 0; t < ms; t += 500) await page.clock.runFor(500); };
  await openKid(page);
  await page.waitForSelector('.village .v-life');
  for (let i = 0; i < 6; i += 1) { await closePops(page); await run(500); }
  let n = 0;
  const shot = async (name) => { if (out) await page.screenshot({ path: `${out}/${String(n += 1).padStart(2, '0')}-${name}.png` }); };
  /** Tap the map at a spot of the village (in map pixels). */
  const tap = (x, y) => page.evaluate(([X, Y]) => {
    const life = document.querySelector('.village .v-life'); const r = life.getBoundingClientRect(); const s = r.width / 448;
    life.parentElement.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: r.left + X * s, clientY: r.top + Y * s }));
  }, [x, y]);
  const is = (js) => page.evaluate(`(() => { const life = document.querySelector('.village').mapLife; const s = life.state; const best = life.best(); return ${js}; })()`);
  const until = async (js, what, ms = 40000, step = 250) => { for (let t = 0; t < ms; t += step) { if (await is(js)) return; await page.clock.runFor(step); } await shot('stuck'); assert.fail(`${what} (waited ${ms / 1000} s)`); };
  const entry = () => page.evaluate((d) => JSON.parse(localStorage.getItem('kidquest.v1')).log[d]?.kid_ava?.loot, dateKey());
  const text = () => page.evaluate(() => document.querySelector('.v-dialog:not([hidden]) .v-text')?.textContent || '');
  const close = async () => { for (let i = 0; i < 6 && await text(); i += 1) { await page.evaluate(() => document.querySelector('.v-dialog .btn')?.click()); await page.clock.runFor(200); } };
  await shot('start');

  // the parchment
  const day = dateKey(); const chest = patchOf(chestPatch('kid_ava', day));
  await tap(269, 174);
  for (let i = 0; i < 60 && !await text(); i += 1) await page.clock.runFor(250);
  await run(5000); assert.equal(await text(), chest.riddle); await shot('riddle'); await close();
  // a wrong patch: a joke, and the parrot's hint
  const wrong = PATCHES.filter((p) => p.id !== chest.id).sort((a, b) => Math.hypot(a.x - 269, a.y - 190) - Math.hypot(b.x - 269, b.y - 190))[0];
  await tap(wrong.x, wrong.y); await until('s.hold', 'the buddy digs'); await shot('dig'); await run(2500); await shot('joke');
  await until("!life.busy()", 'the joke ends'); await run(1000); await shot('hint');
  assert.deepEqual((await entry()).tries, [wrong.id]);
  // the chest
  await run(5000); await tap(chest.x, chest.y); await until('s.hold', 'the buddy digs again', 60000); await until("s.things.some((q) => q.shine)", 'the chest is up'); await run(900); await shot('chest');
  for (let i = 0; i < 40 && !await text(); i += 1) await page.clock.runFor(250);
  await shot('loot'); assert.ok(await text()); await close(); assert.ok((await entry()).at && (await entry()).id);
  await until('!life.busy()', 'the hunt is over'); await run(4000);
  // a joke for a sibling
  const other = PATCHES.filter((p) => p.id !== chest.id && p.id !== wrong.id).sort((a, b) => Math.hypot(a.x - chest.x, a.y - chest.y) - Math.hypot(b.x - chest.x, b.y - chest.y))[0];
  await tap(other.x, other.y); await until('s.choose', 'choosing a joke', 60000); await shot('choose'); await tap(other.x - 17, other.y - 46); await run(200); assert.ok(await is('s.choose')); await tap(other.x, other.y);
  await until('!life.busy()', 'the joke is buried'); assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v1')).kids[0].pirate.bury.patch), other.id);

  // the ship: the plank, the crow's nest, the cannon
  await tap(290, 385); await until('s.cards', 'off the plank', 60000, 100); await shot('dive'); await run(1500); await shot('cards'); await until('!life.busy()', 'back on the dock');
  await tap(270, 281); await until('s.scope', 'up in the crow\'s nest', 60000); await run(1500); await shot('spyglass'); await until("s.aboard && !s.scope", 'down again'); await run(2500);
  await tap(314, 352); await until("s.gun?.phase === 'aim' && s.gun.u > 0.93", 'the bar is full', 60000, 40); await shot('aim'); await tap(314, 352); await run(1500); await shot('flight'); await until('best.feet > 240', 'the shot is measured', 40000); await shot('island');
  await until('!life.busy()', 'back from the shot', 60000);
  // Bony Tony
  await tap(366, 650); await until('s.fight', 'the fight begins', 60000); await run(1200); await shot('insult');
  for (let i = 0; i < 400 && await is('s.fight'); i += 1) { if (await is('s.fight?.ready && !s.fight.hit')) { await page.clock.runFor(160); if (i < 60) await shot('parry'); await tap(366, 650); } await page.clock.runFor(80); }
  assert.equal(await is('best.wins'), 1); await run(1000); await shot('bones'); await until('s.tony.way', 'he is back together', 20000); await run(900); await shot('wrong');
  await until('!life.busy()', 'the fight is over');
  // from the ship to something ashore
  await tap(250, 360); await until('s.aboard', 'on board', 60000); await run(1500); await shot('deck'); await tap(224, 148); await until('!s.aboard && !life.busy()', 'ashore again'); await run(3000);
  if (process.env.NIGHT) { await tap(180, 760); await until('s.ghost', 'the ghost ship comes', 90000, 500); await until('s.ghost?.boo', 'boo', 60000); await shot('ghost'); }

  // the show
  await tap(132, 800); await run(16000);
  await page.evaluate(() => document.querySelector('.v-landmark, .v-lm')?.click()); await run(800);
  if (!await page.$('.map-show')) { await page.evaluate(() => [...document.querySelectorAll('.village button')].find((b) => /bell/i.test(b.getAttribute('aria-label') || b.textContent))?.click()); await run(12000); }
  assert.ok(await page.$('.map-show'), 'the show is on'); for (let i = 0; i < 90 && await page.$('.map-show'); i += 1) await run(500);
  assert.equal(await page.$('.map-show'), null); assert.ok(await page.$('.v-linger')); await run(2000); await shot('after');
  assert.deepEqual(errors, []);
  console.log('pirate-app: all good');
} finally { if (errors.length) console.log(errors.slice(0, 5).join('\n')); await browser.close(); site.close(); }
