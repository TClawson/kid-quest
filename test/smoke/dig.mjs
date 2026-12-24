// Browser test for the dino dig (js/dig.js, js/digbook-ui.js):
// - 90 seconds on every map with each shovel: a bot that walks to finds and digs them gets finds,
//   nothing throws, and the round ends
// - in the app: a visitor with a shovel invites you on a dino dig, the first tap starts the clock,
//   each find goes in the kid's dig book (kid.digBones / kid.digTreasures), the map's dry count
//   is kept, and the best score is kept
// - in the house: the skeleton stand and the pedestal, their pickers (kid.digShow), the dig book
// - a finished skeleton's page asks for a 3D print; Parents › Today says Yes, names the file, Printed
// Run: node test/smoke/dig.mjs   (SHOTS=dir for screenshots)
import assert from 'node:assert/strict';
import { chromium, devices } from 'playwright';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, fallbackHash } from '../../js/logic.js';
import { TEST_DAY, useTestDay } from '../helpers/clock.mjs';
import { openKid, openParents, tapInVillage, visitorsHere } from '../helpers/open-kid.mjs';
import { DINOS, boneKey } from '../../js/digfinds.js';

const site = await serve('.');
const browser = await chromium.launch();
const shots = process.env.SHOTS;

function family(kid = {}) {
  const s = emptyState();
  s.settings.pinHash = 'sha256:test';
  s.settings.sound = false;
  s.settings.questView = 'map';
  const tasks = defaultTasks();
  s.kids.push({ id: 'kid_sam', name: 'Sam', color: '#4dabf7', tasks, startDate: TEST_DAY, owned: [], buddy: { species: 'fox', outfit: { background: 'bg-volcano' } }, ...kid });
  s.log[TEST_DAY] = { kid_sam: { tasks: Object.fromEntries(tasks.filter((t) => t.period !== 'exercise').map((t) => [t.id, { status: 'done' }])), excused: false } };
  return s;
}
async function load(page, s, house = false) {
  await page.evaluate(([st, inside, day]) => {
    localStorage.setItem('kidquest.v1', JSON.stringify(st));
    localStorage.setItem('kidquest.cloud', JSON.stringify({ familyId: 'fam', role: 'kid', kidId: 'kid_sam' }));
    localStorage.setItem('kidquest.cloud.cache', JSON.stringify(st));
    localStorage.setItem('kidquest.cloud.buddies', JSON.stringify([
      { id: 'kid_ben', name: 'Ben', color: '#fcc419', owned: ['sport-shovel-good'], buddy: { species: 'bear', outfit: {} } },
    ]));
    if (inside) localStorage.setItem('kidquest.house', JSON.stringify({ kid_sam: { day, inside: true } }));
  }, [s, house, TEST_DAY]);
  await page.reload();
  await openKid(page, '[data-action="open-kid"]');
  await page.waitForTimeout(500);
  while (await page.locator('#modal:not([hidden])').count()) { await page.click('#modal [data-action="modal-close"]'); await page.waitForTimeout(300); }
}
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.cloud.cache')).kids[0]);

try {
  // 1. every map, every shovel: a bot plays a whole round
  {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(site.url);
    const results = await page.evaluate(async () => {
      const { Dig } = await import('./js/dig.js');
      const { SITES } = await import('./js/digfinds.js');
      const out = [];
      for (const map of Object.keys(SITES)) {
        for (const tier of [1, 3]) {
          const told = [];
          const g = new Dig({ W: 213, H: 120, map, seed: 11, day: '2026-12-11', onFind: (f) => { told.push(f); return 'new'; }, onRound: () => {}, kid: { name: 'A', buddy: { species: 'fox', outfit: {} }, gear: { shovel: tier } }, visitor: { name: 'B', buddy: { species: 'bear', outfit: {} }, gear: { shovel: 1 } } });
          g.press();
          for (let i = 0; i < 110 * 20 && g.phase !== 'over'; i += 1) {
            if (i % 10 === 0) {
              const c = g.digCell(g.kid); const h = c && g.holes.get(c.idx);
              if (!g.heave && (!h || !h.done) && Math.hypot(g.kid.x - g.kid.tx, g.kid.y - g.kid.ty) < 2) g.press();
              else if (h?.done || !c) {
                const it = g.items.find((x) => !x.taken && !g.holes.get(x.cell)?.done && g.groundAt(g.cells[x.cell].x, g.cells[x.cell].y));
                if (it) { const cc = g.cells[it.cell]; g.kid.goTo(cc.x, cc.y); }
              }
            }
            g.step(1 / 20);
          }
          out.push({ map, tier, phase: g.phase, finds: told.length });
        }
      }
      return out;
    });
    for (const r of results) {
      assert.equal(r.phase, 'over', `${r.map} tier ${r.tier}: the round ends`);
      assert.ok(r.finds >= 2, `${r.map} tier ${r.tier}: a digger finds things (${r.finds})`);
    }
    assert.deepEqual(errors, []);
    await page.close();
  }

  // 1b. walking (Taylor, 2026-12-16: "sometimes the kids get stuck and can't move"): the buddy goes
  // around rocks and trees to where the kid tapped, wherever it starts, on every map with each
  // shovel; and on the day's last game (locked once it counts) the round still plays to its end
  {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(site.url);
    const res = await page.evaluate(async () => {
      const { Dig } = await import('./js/dig.js');
      const { SITES } = await import('./js/digfinds.js');
      const bad = []; let walks = 0; let slowest = 0;
      for (const map of Object.keys(SITES)) {
        for (const tier of [1, 3]) {
          const g = new Dig({ W: 230, H: 130, map, seed: 37, kid: { name: 'A', buddy: { species: 'fox', outfit: {} }, gear: { shovel: tier } }, visitor: { name: 'B', buddy: { species: 'bear', outfit: {} }, gear: { shovel: 1 } } });
          g.start();
          let r = 7 + tier; const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
          const spot = () => { for (;;) { const x = rnd() * g.W; const y = rnd() * g.H; if (g.walkable(x, y)) return [x, y]; } };
          for (let a = 0; a < 12; a += 1) {
            const [sx, sy] = spot();
            for (let b = 0; b < 4; b += 1) {
              const [tx, ty] = spot();
              // only spots the site joins up (a pond or the cliff can cut a corner of it off)
              const way = g.route(sx, sy, tx, ty); const end = way[way.length - 1];
              if (Math.hypot(end[0] - tx, end[1] - ty) > 3) continue;
              g.kid.x = sx; g.kid.y = sy; g.kid.mvx = 0; g.kid.mvy = 0;
              const t0 = performance.now(); g.walkTo(g.kid, tx, ty); slowest = Math.max(slowest, performance.now() - t0);
              for (let f = 0; f < 60 * 25 && !g.arrived(g.kid, 1.5); f += 1) g.moveBuddy(g.kid, 1 / 60);
              walks += 1;
              if (Math.hypot(g.kid.x - tx, g.kid.y - ty) > 6) bad.push(`${map} tier ${tier}: ${[sx, sy, tx, ty].map(Math.round)} stopped at ${[g.kid.x, g.kid.y].map(Math.round)}`);
            }
          }
        }
      }
      // the day's last game: the games run out while it is being played, and the buddy still walks and digs
      const g = new Dig({ W: 230, H: 130, map: 'bg-volcano', seed: 5, kid: { name: 'A', buddy: { species: 'fox', outfit: {} }, gear: {} }, visitor: { name: 'B', buddy: { species: 'bear', outfit: {} }, gear: {} } });
      g.tap(100, 80);
      g.locked = true;
      for (let f = 0; f < 60; f += 1) g.step(1 / 60);
      const x0 = g.kid.x; const y0 = g.kid.y;
      g.tap(g.vW * 0.2, g.vH * 0.8);
      for (let f = 0; f < 90; f += 1) g.step(1 / 60);
      const walked = Math.hypot(g.kid.x - x0, g.kid.y - y0);
      g.press();
      const dug = Boolean(g.stroke);
      g.left = 0.01; g.stroke = null; g.kid.digT = -1; g.overtime = 0;
      for (let f = 0; f < 10 && g.phase !== 'over'; f += 1) g.step(1 / 60);
      g.overAt = g.t - 2; g.tap(100, 80);
      g.step(1 / 60); g.tap(100, 80);
      return { bad, walks, slowest, walked, dug, after: g.phase };
    });
    assert.ok(res.walks > 500, `walked enough (${res.walks})`);
    assert.deepEqual(res.bad, [], 'every walk gets there');
    assert.ok(res.slowest < 200, `finding the way is quick (${res.slowest.toFixed(1)} ms)`);
    assert.ok(res.walked > 5, `the last game's buddy still walks (${res.walked.toFixed(1)})`);
    assert.ok(res.dug, "the last game's buddy still digs");
    assert.equal(res.after, 'ready', 'no new round once the games are used up');
    assert.deepEqual(errors, []);
    await page.close();
  }

  // 2. in the app: a visitor with a shovel, a round, finds in the book
  for (const [name, device] of [['tablet', { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, hasTouch: true }], ['phone', devices['Pixel 7']]]) {
    const ctx = await browser.newContext(device);
    const page = await ctx.newPage();
    await useTestDay(page);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(site.url);
    await load(page, family());
    await page.waitForSelector('.village .v-visitor');
    await visitorsHere(page);
    await page.waitForTimeout(900);
    assert.match(await page.locator('.village .v-visitor .visitor-bubble').innerText(), /dino dig/i, 'the digger invites you on a dino dig');
    await tapInVillage(page, '.v-visitor');
    await page.waitForSelector('.game-pick');
    assert.deepEqual(await page.locator('.game-pick .btn').allInnerTexts(), ["Dino dig\nWith Ben's shovel", 'Tag\nNo gear needed']);
    await page.click('.game-pick [data-kind="dig"]');
    await page.waitForSelector('.playground[data-phase]');
    assert.match(await page.locator('.play-top').innerText(), /Dino dig with Ben/);
    const field = page.locator('.play-field');
    const box = await field.boundingBox();
    assert.ok(box.width >= device.viewport.width && box.width < device.viewport.width + 6 && box.height < device.viewport.height + 6, 'the dig site fills the screen from side to side, less than a game pixel over');
    assert.equal(await page.locator('.playground').getAttribute('data-phase'), 'ready');
    // tap the DIG button: the clock starts and the buddy digs
    const btn = await page.evaluate(() => { const g = document.querySelector('.playground').game; return [g.button.x, g.button.y, g.vW, g.vH]; });
    await page.mouse.click(box.x + (btn[0] / btn[2]) * box.width, box.y + (btn[1] / btn[3]) * box.height);
    assert.equal(await page.locator('.playground').getAttribute('data-phase'), 'play', 'the first tap starts the clock');
    await page.waitForTimeout(400);
    if (shots) await page.screenshot({ path: `${shots}/dig-${name}.png` });
    // dig up a find: stand on one and dig until it comes up
    const got = await page.evaluate(async () => {
      const g = document.querySelector('.playground').game;
      const it = g.items.find((x) => !x.taken && !x.under && g.groundAt(g.cells[x.cell].x, g.cells[x.cell].y));
      const c = g.cells[it.cell];
      g.kid.x = c.x - 8; g.kid.y = c.y; g.kid.goTo(g.kid.x, c.y); g.kid.face = 1; // it digs just in front of its feet
      for (let k = 0; k < 60 && !it.taken; k += 1) { g.press(); await new Promise((r) => setTimeout(r, 300)); }
      return { key: it.key, taken: Boolean(it.taken) };
    });
    assert.ok(got.taken, `the find came up (${got.key})`);
    await page.waitForTimeout(300);
    const kid = await saved(page);
    const book = { ...(kid.digBones || {}), ...(kid.digTreasures || {}) };
    assert.ok(book[got.key], 'the find is in the dig book');
    // end the round early: the best is kept, and the map's dry count moves on
    await page.evaluate(() => { const g = document.querySelector('.playground').game; g.score = 77; g.left = 0.05; });
    await page.waitForFunction(() => document.querySelector('.playground')?.dataset.phase === 'over');
    await page.waitForTimeout(300);
    if (shots) await page.screenshot({ path: `${shots}/dig-over-${name}.png` });
    await page.evaluate(() => document.querySelector('.playground').addPlayed(15)); // a game counts once it has been played 15 s
    await page.click('.play-close');
    const after = await saved(page);
    assert.equal(after.playLog.n, 1, 'the game counts toward the day');
    assert.equal(after.playBest?.dig, 77, 'the best score is kept');
    assert.ok(after.digDry && 'bg-volcano' in after.digDry, 'the map\'s rounds without its skull are counted');
    assert.deepEqual(errors, []);
    await ctx.close();
  }

  // 3. the house: the stand and the pedestal, their pickers, and the dig book
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await useTestDay(page);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(site.url);
    const bones = {};
    for (const id of ['trex', 'psitta']) for (const b of DINOS.find((d) => d.id === id).bones) bones[boneKey(id, b.part)] = { n: 1, q: 2, date: TEST_DAY };
    bones[boneKey('stego', 'skull')] = { n: 1, q: 1, date: TEST_DAY };
    await load(page, family({ owned: ['sport-shovel-regular'], digBones: bones, digTreasures: { 'volcano-diamond': { n: 2, q: 3, date: TEST_DAY } } }), true);
    await page.waitForSelector('.house .h-piece[data-piece="stand"]');
    assert.equal(await page.locator('.house .h-piece[data-piece="pedestal"]').count(), 1, 'the pedestal is in the room');
    if (shots) await page.locator('.house .village-view').screenshot({ path: `${shots}/dig-house.png` });
    await page.evaluate(() => document.querySelector('.h-spot[data-spot="stand"]').click());
    await page.waitForSelector('#modal .digpick', { timeout: 8000 });
    assert.equal(await page.locator('#modal .digpick .tp-fish').count(), 2, 'both finished skeletons can go on the stand');
    await page.click('#modal .digpick [data-action="dig-show"][data-id="psitta"]');
    assert.equal((await saved(page)).digShow.skeleton, 'psitta', 'the picked skeleton is on show');
    await page.click('#modal .digpick [data-action="dig-book"]');
    await page.waitForSelector('#modal .digbook');
    assert.equal(await page.locator('#modal .digbook .dig-dino').count(), DINOS.length, 'every skeleton has a page');
    assert.equal(await page.locator('#modal .digbook .dig-dino.done').count(), 2);
    if (shots) await page.locator('#modal .modal-card').screenshot({ path: `${shots}/dig-book.png` });
    await page.click('#modal [data-action="dig-dino"][data-id="stego"]');
    await page.waitForSelector('#modal .digpage');
    assert.equal(await page.locator('#modal .dig-bone:not(.none)').count(), 1, 'one stego bone found');
    if (shots) await page.locator('#modal .modal-card').screenshot({ path: `${shots}/dig-page.png` });
    assert.equal(await page.locator('#modal .dig-print').count(), 0, 'no print before every bone is found');
    await page.click('#modal [data-action="dig-book-back"]');
    // a finished skeleton asks for a 3D print
    await page.click('#modal [data-action="dig-dino"][data-id="trex"]');
    await page.click('#modal [data-action="dino-ask"]');
    await page.waitForFunction(() => /You asked!/.test(document.querySelector('#modal .dig-print')?.textContent));
    assert.equal(await page.locator('#modal [data-action="dino-ask"]').count(), 0, 'one ask at a time');
    assert.deepEqual((await saved(page)).craft.dinos.trex, { d: TEST_DAY, s: 'ask' });
    await page.waitForFunction(() => document.querySelector('#modal .dig-print img')?.naturalWidth > 0);
    if (shots) await page.locator('#modal .modal-card').screenshot({ path: `${shots}/dig-print.png` });
    await page.click('#modal [data-action="dig-book-back"]');
    await page.click('#modal [data-action="dig-tab"][data-tab="treasures"]');
    await page.click('#modal [data-action="dig-treasure"]');
    await page.waitForSelector('#modal .digpage .fp-head');
    assert.deepEqual(errors, []);
    await ctx.close();
  }

  // 4. the grown-up's side of a 3D print: Yes names the file, Printed, and the kid's page says how to build it
  {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await useTestDay(page);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(site.url);
    const digBones = Object.fromEntries(DINOS.find((d) => d.id === 'trike').bones.map((b) => [boneKey('trike', b.part), { n: 1, q: 1, date: TEST_DAY }]));
    const s = family({ digBones, craft: { dinos: { trike: { d: TEST_DAY, s: 'ask' } } } });
    s.settings.pinHash = fallbackHash('kidquest:1234');
    await page.evaluate((st) => localStorage.setItem('kidquest.v1', JSON.stringify(st)), s);
    await page.reload();
    await openParents(page);
    await page.waitForSelector('[data-pin="1"], .screen.parent');
    if (await page.locator('[data-pin="1"]').count()) for (const k of '1234') await page.click(`[data-pin="${k}"]`);
    const trike = () => page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v1')).kids[0].craft.dinos.trike);
    await page.waitForSelector('.dino-asks .mk-row');
    assert.match(await page.locator('.dino-asks .grow').innerText(), /Sam asks for a 3D print: Triceratops/);
    await page.click('.dino-asks [data-action="dino-yes"]');
    assert.equal(await page.locator('.dino-asks code').innerText(), 'dino-trike.zip');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'the card fits a phone');
    if (shots) await page.locator('.dino-asks').screenshot({ path: `${shots}/dig-print-parent.png` });
    await page.click('.dino-asks [data-action="dino-printed"]');
    assert.equal(await page.locator('.dino-asks').count(), 0, 'nothing left to print');
    assert.deepEqual(await trike(), { d: TEST_DAY, s: 'printed', pd: TEST_DAY, n: 1 });
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  console.log('dino dig test passed');
} finally {
  await browser.close();
  site.close();
}
