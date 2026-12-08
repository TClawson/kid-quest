// Browser test: the village at night survives the tablet dropping kept pictures.
// 2026-12-08 on the family's tablet the villagers vanished at night (Ayden). Chrome there can wipe a
// canvas kept on the GPU when memory runs short (pixelkit.js lostCanvas); headless Chromium never
// does, so this test does it by hand: every canvas made off the screen is wiped and reports itself
// lost, then the buddy comes back out of the music house (the village is drawn again). Checks:
//   - the villagers are drawn whole again (a wiped day sprite was baked blank into the night one)
//   - the land is drawn again
//   - a canvas on the screen that Chrome wipes (contextrestored) is painted again
// Run: node test/smoke/night-dropped.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, fallbackHash, addDays } from '../../js/logic.js';
import { closePops } from '../helpers/open-kid.mjs';

const DAY = '2026-12-08';
const site = await serve('.');
const browser = await chromium.launch();
const errors = [];

function family(map) {
  const s = emptyState();
  s.settings.pinHash = fallbackHash('kidquest:1234');
  s.settings.sound = false;
  s.settings.questView = 'village';
  const days = 21; // three weeks of piano: the music house is open
  const ava = { id: 'kid_ava', name: 'Ava', color: '#ff6b6b', tasks: defaultTasks(), startDate: addDays(DAY, -days), seenUnlocks: ['music-keyboard', 'music-upright', 'music-rock'], seenMoves: [], owned: [map], spent: 0, buddy: { species: 'fox', outfit: { background: map } } };
  s.kids.push(ava);
  for (let i = 1; i <= days; i += 1) s.log[addDays(DAY, -i)] = { kid_ava: { tasks: Object.fromEntries(ava.tasks.map((t) => [t.id, { status: 'done', by: 'parent' }])) } };
  return s;
}

// solid pixels of each villager's sprite, and of the land
const look = (page) => page.evaluate(() => {
  const sec = document.querySelector('section.village');
  const solid = (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n += 1; return n; };
  return { night: sec.classList.contains('night'), folk: [...sec.querySelectorAll('.villager .v-sprite')].map(solid), land: solid(sec.querySelector('.village-land')) };
});

try {
  for (const map of ['bg-meadow', 'bg-space']) {
    const ctx = await browser.newContext({ viewport: { width: 800, height: 1280 }, deviceScaleFactor: 1, timezoneId: 'America/Denver' });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${map}: ${e.message}`));
    // every canvas the page makes is noted; a wiped one says it is lost, as on the tablet
    await page.addInitScript(() => {
      const made = [];
      window.kqMadeCanvases = made;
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
    await page.clock.install({ time: new Date(`${DAY}T04:30:00Z`) }); // 9:30 at night in Denver
    await page.goto(`${site.url}manifest.webmanifest`);
    await page.evaluate((st) => { localStorage.clear(); localStorage.setItem('kidquest.v1', JSON.stringify(st)); }, family(map));
    await page.goto(site.url);
    await page.waitForSelector('section.village');
    await page.clock.runFor(1500);
    await closePops(page);
    await page.clock.runFor(500);
    const before = await look(page);
    assert.equal(before.night, true, `${map}: it is night`);
    assert.ok(before.folk.length > 0 && before.folk.every((n) => n > 20), `${map}: villagers drawn at first`);

    // into the music house
    await page.evaluate(() => document.querySelector('.v-music').click());
    await page.clock.runFor(9000);
    await page.waitForSelector('.music-house');
    const dropped = await page.evaluate(() => window.kqDropKept());
    assert.ok(dropped > 5, `${map}: kept pictures were wiped (${dropped})`);
    // and back out: the village is drawn again from what was kept
    await page.evaluate(() => { document.querySelector('.music-house .v-dialog [data-m="bye"]')?.click(); document.querySelector('.music-house .h-spot[data-spot="door"]').click(); });
    await page.clock.runFor(9000);
    await page.waitForSelector('section.village');
    await page.clock.runFor(800);
    const after = await look(page);
    assert.deepEqual(after.folk, before.folk, `${map}: the villagers are drawn whole after the tablet wiped kept pictures`);
    assert.ok(after.land > before.land * 0.95, `${map}: the land is drawn (${after.land} of ${before.land})`);

    // a canvas on the screen wiped by Chrome (contextrestored, blank) is painted again
    const restored = await page.evaluate(() => {
      const c = document.querySelector('section.village .villager .v-sprite');
      c.getContext('2d').clearRect(0, 0, c.width, c.height);
      c.dispatchEvent(new Event('contextrestored'));
      const land = document.querySelector('section.village .village-land');
      land.getContext('2d').clearRect(0, 0, land.width, land.height);
      land.dispatchEvent(new Event('contextrestored'));
      return true;
    });
    assert.ok(restored);
    const again = await look(page);
    assert.deepEqual(again.folk, before.folk, `${map}: a wiped villager on the screen is painted again`);
    assert.ok(again.land > before.land * 0.95, `${map}: a wiped land on the screen is painted again`);
    await ctx.close();
  }
  assert.deepEqual(errors, []);
  console.log('night dropped-pictures test passed');
} finally {
  await browser.close();
  await site.close?.();
}
