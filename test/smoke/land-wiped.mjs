// Browser test: the village's land comes back when the phone wipes it without a word.
// 2026-12-13 on Esther's phone the home map's land went blank (the fourth time) while everything
// drawn each frame stayed: Chrome on Android dropped the pixels of the big canvases painted once.
// Headless Chromium never does, so this test wipes them by hand, with no event, and checks that
// the land, the land beyond the top edge, the family's flowers on it, their trees and the villagers
// are painted again within a few seconds; and again when the kept pictures were dropped too.
// 2026-12-16 it came back once more: the canvas kept its pixels but the screen lost them. So under
// the land and its top strip lies a photo of each (an <img>), checked here to match the canvas.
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
  for (const [map, hour] of [['bg-meadow', '19:30'], ['bg-fjord', '04:30'], ['bg-keys', '03:30'], ['bg-pirate', '03:30']]) { // 12:30 in the day, 9:30 at night in Denver
    const ctx = await browser.newContext({ viewport: { width: 412, height: 892 }, deviceScaleFactor: 1, timezoneId: 'America/Denver' });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${map}: ${e.message}`));
    await page.addInitScript(() => {
      const made = [];
      const make = Document.prototype.createElement;
      Document.prototype.createElement = function createElement(tag, ...more) { const el = make.call(this, tag, ...more); if (String(tag).toLowerCase() === 'canvas') made.push(new WeakRef(el)); return el; };
      const lost = CanvasRenderingContext2D.prototype.isContextLost;
      CanvasRenderingContext2D.prototype.isContextLost = function isContextLost() { return Boolean(this.canvas.kqDropped) || (lost ? lost.call(this) : false); };
      window.kqDropKept = (silent = false) => {
        let n = 0;
        for (const r of made) { const c = r.deref(); if (!c || c.isConnected || !c.width) continue; if (!silent) c.kqDropped = true; c.getContext('2d').clearRect(0, 0, c.width, c.height); n += 1; }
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

    // under the land and its top strip, a photo of each, the same pixels (it shows when the canvas does not)
    const photoSame = () => page.evaluate(async () => {
      const sec = document.querySelector('section.village');
      const out = [];
      for (const c of [sec.querySelector('.village-land'), sec.querySelector('.v-fringe')]) {
        const img = c.previousElementSibling;
        if (!img?.matches('img.kq-photo')) { out.push('no photo'); continue; }
        if (!img.complete || !img.naturalWidth) await new Promise((r) => { img.onload = r; img.onerror = r; });
        const t = document.createElement('canvas'); t.width = c.width; t.height = c.height;
        const g = t.getContext('2d'); g.drawImage(img, 0, 0);
        const a = g.getImageData(0, 0, t.width, t.height).data; const b = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let diff = 0; for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) diff += 1;
        out.push(img.naturalWidth === c.width && img.naturalHeight === c.height && getComputedStyle(img).top === getComputedStyle(c).top ? diff : `size ${img.naturalWidth}x${img.naturalHeight}`);
      }
      return out;
    });
    await page.clock.runFor(300);
    assert.deepEqual(await photoSame(), [0, 0], `${map}: a photo of the land and of its top strip lies under each`);

    // the phone wipes the canvases on the screen and says nothing
    await wipe(page);
    assert.equal((await look(page)).land[0], 0, `${map}: wiped`);
    await page.clock.runFor(2500);
    const healed = await look(page);
    assert.deepEqual(healed, before, `${map}: the land, its flowers, the trees and the villagers are painted again, the same`);

    // ...and the pictures kept for painting it again were wiped too, with no word from Chrome
    // (isContextLost() still false: 2026-12-29 the village painted from those, all blank)
    const wipedKept = await page.evaluate(() => window.kqDropKept(true));
    assert.ok(wipedKept > 3, `${map}: kept pictures were wiped (${wipedKept})`);
    await wipe(page);
    await page.clock.runFor(2500);
    assert.deepEqual(await look(page), before, `${map}: painted afresh after the kept pictures were wiped without a word, the same`);
    await page.clock.runFor(300);
    assert.deepEqual(await photoSame(), [0, 0], `${map}: the photos are taken again after that`);

    // ...and the pictures kept for painting it again were dropped as well
    const dropped = await page.evaluate(() => window.kqDropKept());
    assert.ok(dropped > 3, `${map}: kept pictures were dropped (${dropped})`);
    await wipe(page);
    await page.clock.runFor(2500);
    const again = await look(page);
    assert.deepEqual(again, before, `${map}: painted afresh from nothing kept, the same`);
    await page.clock.runFor(300);
    assert.deepEqual(await photoSame(), [0, 0], `${map}: the photos are taken again after a repaint`);
    await ctx.close();
  }
  // every map, by day and at night: its land and the strip over its top never read as blank
  // (pixelkit.js blankPicture), or the village would paint them again and again
  {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 892 }, deviceScaleFactor: 1, timezoneId: 'America/Denver' });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`all maps: ${e.message}`));
    await page.goto(`${site.url}manifest.webmanifest`);
    const blank = await page.evaluate(async () => {
      const { blankPicture } = await import('/js/pixelkit.js');
      const { villageLayout } = await import('/js/villagemaps.js');
      const { paintVillage } = await import('/js/villageprops.js');
      const out = [];
      for (const id of ['bg-meadow', 'bg-ocean', 'bg-castle', 'bg-space', 'bg-volcano', 'bg-rainforest', 'bg-sunset', 'bg-galaxy', 'bg-rainbow', 'bg-fjord', 'bg-west', 'bg-zion', 'bg-keys', 'bg-pirate']) {
        const L = villageLayout(id);
        if (L.id !== id) { out.push(`${id}: no such map`); continue; }
        const c = paintVillage(document.createElement('canvas'), L, { homeRoof: '#e03131', areas: [], above: 0 });
        if (blankPicture(c)) out.push(id);
      }
      return out;
    });
    assert.deepEqual(blank, [], 'no map\'s land reads as blank');
    await ctx.close();
  }
  assert.deepEqual(errors, []);
  console.log('land wiped test passed');
} finally {
  await browser.close();
  await site.close?.();
}
