// Browser test: the rooms (the kid's house, the music house, the Craft House) and the garden come
// back when the phone wipes their picture. 2026-12-16 the Craft House went blank on Esther's phone,
// then the village. Each big picture painted once has a photo of it lying under it (pixelkit.js
// keepShown) and is painted again when wiped. Headless Chromium never wipes a canvas, so this test
// does it by hand, with no event, and also drops every kept picture first.
// Run: node test/smoke/rooms-wiped.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, fallbackHash, addDays } from '../../js/logic.js';
import { closePops } from '../helpers/open-kid.mjs';

const DAY = '2026-12-16';
const site = await serve('.');
const browser = await chromium.launch();
const errors = [];

function family() {
  const s = emptyState();
  s.settings.pinHash = fallbackHash('kidquest:1234');
  s.settings.sound = false;
  s.settings.questView = 'village';
  const days = 21; // three weeks of piano: the music house is open
  const kid = { id: 'kid_e', name: 'Esther', color: '#ff6b6b', tasks: defaultTasks(), startDate: addDays(DAY, -days), seenUnlocks: ['music-keyboard', 'music-upright', 'music-rock'], seenMoves: [], owned: ['bg-meadow'], spent: 0, buddy: { species: 'fox', outfit: { background: 'bg-meadow' } } };
  s.kids.push(kid);
  for (let i = 1; i <= days; i += 1) s.log[addDays(DAY, -i)] = { kid_e: { tasks: Object.fromEntries(kid.tasks.map((t) => [t.id, { status: 'done', by: 'parent' }])) } };
  return s;
}

// the scenes: the door tapped in the village, the screen that opens, its big picture
const SCENES = [
  { name: 'house', door: '.v-home', screen: 'section.house:not(.music-house):not(.craft-house)', pic: '.house-room' },
  { name: 'music house', door: '.v-music', screen: '.music-house', pic: '.house-room' },
  { name: 'Craft House', door: '.v-craft', screen: '.craft-house', pic: '.house-room' },
  { name: 'garden', door: '.v-garden', screen: 'section.garden', pic: '.garden-yard' },
];

const state = (page, screen, pic) => page.evaluate(async ([screen, pic]) => {
  const c = document.querySelector(`${screen} ${pic}`);
  const px = (cv) => cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  const d = px(c); let solid = 0; let hash = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 0) solid += 1;
  for (let i = 0; i < d.length; i += 97) hash = (hash * 31 + d[i]) >>> 0;
  const img = c.previousElementSibling;
  let photo = 'none';
  if (img?.matches('img.kq-photo')) {
    if (!img.complete || !img.naturalWidth) await new Promise((r) => { img.onload = r; img.onerror = r; });
    const t = document.createElement('canvas'); t.width = c.width; t.height = c.height;
    t.getContext('2d').drawImage(img, 0, 0);
    const a = px(t); let diff = 0; for (let i = 0; i < a.length; i += 1) if (a[i] !== d[i]) diff += 1;
    photo = diff;
  }
  return { solid, hash, photo };
}, [screen, pic]);

try {
  for (const sc of SCENES) {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 892 }, deviceScaleFactor: 1, timezoneId: 'America/Denver' });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${sc.name}: ${e.message}`));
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
    await page.clock.install({ time: new Date(`${DAY}T19:00:00Z`) }); // noon in Denver
    await page.goto(`${site.url}manifest.webmanifest`);
    await page.evaluate((st) => { localStorage.clear(); localStorage.setItem('kidquest.v1', JSON.stringify(st)); }, family());
    await page.goto(site.url);
    await page.waitForSelector('section.village');
    await page.clock.runFor(1500);
    await closePops(page);
    await page.clock.runFor(500);
    await page.evaluate((door) => document.querySelector(door).click(), sc.door);
    await page.clock.runFor(12000);
    await page.waitForSelector(sc.screen);
    await page.clock.runFor(1500);
    await closePops(page);
    await page.clock.runFor(500);
    const before = await state(page, sc.screen, sc.pic);
    assert.ok(before.solid > 1000, `${sc.name}: painted at first (${before.solid})`);
    assert.equal(before.photo, 0, `${sc.name}: a photo of it lies under it, the same`);

    const wipe = () => page.evaluate(([screen, pic]) => { const c = document.querySelector(`${screen} ${pic}`); c.getContext('2d').clearRect(0, 0, c.width, c.height); }, [sc.screen, sc.pic]);
    await wipe();
    await page.clock.runFor(2500);
    assert.deepEqual(await state(page, sc.screen, sc.pic), before, `${sc.name}: painted again after the phone wiped it`);

    // the kept pictures wiped with no word from Chrome (2026-12-29), then the screen's
    const wipedKept = await page.evaluate(() => window.kqDropKept(true));
    assert.ok(wipedKept > 0, `${sc.name}: kept pictures were wiped`);
    await wipe();
    await page.clock.runFor(2500);
    const silent = await state(page, sc.screen, sc.pic);
    assert.equal(silent.hash, before.hash, `${sc.name}: painted afresh after the kept pictures were wiped without a word`);
    assert.equal(silent.photo, 0, `${sc.name}: its photo taken again after that`);

    const dropped = await page.evaluate(() => window.kqDropKept());
    assert.ok(dropped > 0, `${sc.name}: kept pictures were dropped`);
    await wipe();
    await page.clock.runFor(2500);
    const again = await state(page, sc.screen, sc.pic);
    assert.equal(again.hash, before.hash, `${sc.name}: painted afresh from nothing kept, the same`);
    assert.equal(again.photo, 0, `${sc.name}: its photo taken again`);
    await ctx.close();
    console.log(`ok   ${sc.name}`);
  }
  assert.deepEqual(errors, []);
  console.log('rooms wiped test passed');
} finally {
  await browser.close();
  await site.close?.();
}
