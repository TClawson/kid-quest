// Browser test: the village's land comes back when the phone wipes it without a word.
// 2026-12-13 on Esther's phone the home map's land went blank (the fourth time) while everything
// drawn each frame stayed: Chrome on Android dropped the pixels of the big canvases painted once.
// Headless Chromium never does, so this test wipes them by hand, with no event, and checks that
// the land, the land beyond the top edge, the family's flowers on it, their trees and the villagers
// are painted again within a few seconds; and again when the kept pictures were dropped too.
// Run: node test/smoke/land-wiped.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, fallbackHash, addDays } from '../../js/logic.js';
import { VILLAGE_START } from '../../js/familygarden.js';
import { closePops } from '../helpers/open-kid.mjs';

const DAY = addDays(VILLAGE_START, 120); // four months of good days: trees and flowers in the village
const site = await serve('.');
const browser = await chromium.launch();
const errors = [];

function family(map) {
  const s = emptyState();
  s.settings.pinHash = fallbackHash('kidquest:1234');
  s.settings.sound = false;
  s.settings.questView = 'village';
  const daily = {};
  for (let key = VILLAGE_START; key < DAY; key = addDays(key, 1)) daily[key] = [5, 5];
  s.kids.push({ id: 'kid_e', name: 'Esther', color: '#ff6b6b', tasks: defaultTasks(), startDate: addDays(VILLAGE_START, -30), seenUnlocks: [], seenMoves: [], owned: [map], spent: 0, daily, buddy: { species: 'fox', outfit: { background: map } } });
  return s;
}

// solid pixels of each canvas painted once: the land, the strip beyond its top, the trees, the villagers
const look = (page) => page.evaluate(() => {
  const sec = document.querySelector('section.village');
  const solid = (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n += 1; return n; };
  const sum = (sel) => [...sec.querySelectorAll(sel)].map(solid);
  return { land: sum('.village-land'), fringe: sum('.v-fringe'), trees: sum('.v-tree'), folk: sum('.villager .v-sprite'), landHash: (() => { const c = sec.querySelector('.village-land'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 97) h = (h * 31 + d[i]) >>> 0; return h; })() };
});
const wipe = (page) => page.evaluate(() => {
  for (const c of document.querySelectorAll('section.village .village-land, section.village .v-fringe, section.village .v-tree, section.village .villager .v-sprite')) c.getContext('2d').clearRect(0, 0, c.width, c.height);
});

try {
  for (const [map, hour] of [['bg-meadow', '19:30'], ['bg-fjord', '04:30']]) { // 12:30 in the day, 9:30 at night in Denver
    const ctx = await browser.newContext({ viewport: { width: 412, height: 892 }, deviceScaleFactor: 1, timezoneId: 'America/Denver' });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${map}: ${e.message}`));
    await page.addInitScript(() => {
      const made = [];
      const make = Document.prototype.createElement;
      Document.prototype.createElement = function createElement(tag, ...more) { const el = make.call(this, tag, ...more); if (String(tag).toLowerCase() === 'canvas') made.push(new WeakRef(el)); return el; };
      const lost = CanvasRenderingContext2D.prototype.isContextLost;
      CanvasRenderingContext2D.prototype.isContextLost = function isContextLost() { return Boolean(this.canvas.kqDropped) || (lost ? lost.call(this) : false); };
      window.kqDropKept = () => {
        let n = 0;
        for (const r of made) { const c = r.deref(); if (!c || c.isConnected || !c.width) continue; c.kqDropped = true; c.getContext('2d').clearRect(0, 0, c.width, c.height); n += 1; }
        return n;
      };
    });
    await page.clock.install({ time: new Date(`${addDays(DAY, hour < '12' ? 1 : 0)}T${hour}:00Z`) });
    await page.goto(`${site.url}manifest.webmanifest`);
    await page.evaluate((st) => { localStorage.clear(); localStorage.setItem('kidquest.v1', JSON.stringify(st)); }, family(map));
    await page.goto(site.url);
    await page.waitForSelector('section.village');
    await page.clock.runFor(1500);
    await closePops(page);
    await page.clock.runFor(500);
    const before = await look(page);
    assert.ok(before.land[0] > 1000 && before.fringe[0] > 100, `${map}: land drawn at first`);
    assert.ok(before.trees.length > 0, `${map}: the family's trees stand in the village`);

    // the phone wipes the canvases on the screen and says nothing
    await wipe(page);
    assert.equal((await look(page)).land[0], 0, `${map}: wiped`);
    await page.clock.runFor(2500);
    const healed = await look(page);
    assert.deepEqual(healed, before, `${map}: the land, its flowers, the trees and the villagers are painted again, the same`);

    // ...and the pictures kept for painting it again were dropped as well
    const dropped = await page.evaluate(() => window.kqDropKept());
    assert.ok(dropped > 3, `${map}: kept pictures were dropped (${dropped})`);
    await wipe(page);
    await page.clock.runFor(2500);
    const again = await look(page);
    assert.deepEqual(again, before, `${map}: painted afresh from nothing kept, the same`);
    await ctx.close();
  }
  assert.deepEqual(errors, []);
  console.log('land wiped test passed');
} finally {
  await browser.close();
  await site.close?.();
}
