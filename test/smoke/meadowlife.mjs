// Browser test: the Forest Village's own critters (js/meadowlife.js).
//   - the village has them: butterflies from the start, and when their time comes a duck family on
//     the river, songbirds on the grass and a deer at the edge of the view
//   - they are really drawn (the life canvas has their pixels where they say they are)
//   - a tap on the mother duck makes her quack
//   - by night and in winter there are no butterflies; the canvas never has a CSS filter
//   - by night an owl comes to a tree: her eyes glow (their own color, not the night's), a tap makes her hoot
// Run: node test/smoke/meadowlife.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, fallbackHash, addDays } from '../../js/logic.js';
import { closePops } from '../helpers/open-kid.mjs';

const site = await serve('.');
const browser = await chromium.launch();
const errors = [];

async function village(o = {}) {
  const day = o.day || '2026-07-15';
  const s = emptyState();
  s.settings.pinHash = fallbackHash('kidquest:1234');
  s.settings.sound = false;
  s.kids.push({ id: 'kid_ava', name: 'Ava', color: '#ff6b6b', tasks: defaultTasks(), startDate: addDays(day, -30), seenUnlocks: [], seenMoves: [], spent: 0, buddy: { species: 'fox', outfit: { background: 'bg-meadow' } } });
  const ctx = await browser.newContext({ viewport: { width: 800, height: 1280 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: new Date(`${day}T10:15:00`) });
  await page.goto(`${site.url}manifest.webmanifest`);
  await page.evaluate(([st, n]) => { localStorage.clear(); localStorage.setItem('kidquest.v1', JSON.stringify(st)); localStorage.setItem('kidquest.night', n); }, [s, o.night ? 'night' : 'day']);
  await page.goto(site.url);
  await page.waitForSelector('section.village');
  await page.clock.runFor(1200);
  await closePops(page);
  await page.clock.runFor(400);
  return { page, ctx };
}
const about = (page) => page.evaluate(() => document.querySelector('section.village').mapLife?.about?.() ?? null);
/** Lets the village run until `ready(about)` holds (at most `ms` of its time), and says who is about then.
 *  When someone comes, and from how far, is the village's own choice: a check waits for it and names no time. */
async function until(page, ready, ms) {
  for (let t = 0; ; t += 400) {
    const a = await about(page);
    if (ready(a) || t >= ms) return a;
    await page.clock.runFor(400);
  }
}
/** How many pixels the life canvas has drawn in a box of the map. */
const drawn = (page, box) => page.evaluate(({ x, y, w, h }) => {
  const c = document.querySelector('section.village .v-life');
  const d = c.getContext('2d').getImageData(Math.round(x), Math.round(y), w, h).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i]) n += 1;
  return n;
}, box);

try {
  // a summer morning
  {
    const { page, ctx } = await village();
    const a = await about(page);
    assert.ok(a, 'the Forest Village has its own life');
    assert.equal(a.flies.length, 3, 'three butterflies');
    assert.equal(a.ducks, null, 'the ducks take their time');
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('section.village .v-life')).filter), 'none');
    // everyone comes now
    await page.evaluate(() => document.querySelector('section.village').mapLife.hurry());
    await page.clock.runFor(6000);
    const b = await about(page);
    assert.ok(b.ducks, 'the duck family has set out');
    assert.ok(b.birds.length >= 1, 'a songbird has come down');
    // the ducks come in from off the map: a little later they are on the river
    await page.clock.runFor(14000);
    const c = await about(page);
    assert.notEqual(c.ducks.x, b.ducks.x, 'the ducks paddle on');
    assert.ok(await drawn(page, { x: Math.max(0, c.ducks.x - 30), y: c.ducks.y - 12, w: 80, h: 24 }) > 20, 'the duck family is drawn on the river');
    // a tap on the mother duck: she quacks (and the buddy stays put, the tap was hers)
    const quacked = await page.evaluate(() => {
      const sec = document.querySelector('section.village');
      const d = sec.mapLife.about().ducks;
      return sec.mapLife.poke(d.x + 6, d.y + 3) === true && sec.mapLife.about().ducks.quack > 0;
    });
    assert.ok(quacked, 'a tapped duck quacks');
    // and the deer. She looks for a free spot at the side of the view and looks again a little later when she
    // finds none, and after her graze she bolts and is away a good while: wait for one that is not on the run
    const deer = (await until(page, (a) => a.deer && a.deer.state !== 'run', 300000)).deer;
    assert.ok(deer && deer.state !== 'run', 'a deer has come');
    assert.ok(await drawn(page, { x: Math.max(0, deer.x), y: deer.y, w: deer.w, h: deer.h }) > 40, 'the deer is drawn where it stands');
    await ctx.close();
  }
  // by night the butterflies sleep; in winter there are none
  {
    const { page, ctx } = await village({ night: true });
    assert.ok(await page.evaluate(() => document.querySelector('section.village').classList.contains('night')), 'it is night');
    assert.equal((await about(page)).flies.length, 0, 'no butterflies by night');
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('section.village .v-life')).filter), 'none', 'never a CSS filter on a canvas');
    // the owl glides in to a tree the kid can see. She comes from above the view, so to a tree low in this
    // tall view she is a good ten seconds on the way, to one near the top three: wait for her to land
    await page.evaluate(() => document.querySelector('section.village').mapLife.hurry());
    assert.equal((await until(page, (a) => a.owl?.state === 'sit', 20000)).owl?.state, 'sit', 'the owl has come to a tree');
    for (let i = 0; i < 30 && (await about(page)).owl.shut; i += 1) await page.clock.runFor(80); // (not in the middle of a blink)
    const owl = await page.evaluate(() => {
      const sec = document.querySelector('section.village');
      const o = sec.mapLife.about().owl;
      const c = sec.querySelector('.v-life').getContext('2d');
      // her left eye: two pixels wide, one of them the pupil
      const eye = [...c.getImageData(Math.round(o.x - 6.5) + 3, o.y - 7, 2, 1).data];
      const body = [...c.getImageData(Math.round(o.x - 6.5) + 6, o.y - 3, 1, 1).data];
      const view = sec.querySelector('.village-view').getBoundingClientRect(); const land = sec.querySelector('.village-land').getBoundingClientRect(); const S = land.width / sec.querySelector('.village-land').width;
      return { o, eye, body, seen: land.top + o.y * S > view.top && land.top + o.y * S < view.bottom && land.left + o.x * S > view.left && land.left + o.x * S < view.right };
    });
    assert.ok(owl.seen, 'where the kid can see her');
    const amber = (r, g, b) => r > 235 && g > 190 && b < 110;
    assert.ok(amber(...owl.eye.slice(0, 3)) || amber(...owl.eye.slice(4, 7)), `her eye glows in its own color (${owl.eye})`);
    assert.ok(owl.body[3] === 255 && owl.body[2] > owl.body[0], `her feathers are in the night's colors (${owl.body})`);
    const hooted = await page.evaluate(() => { const sec = document.querySelector('section.village'); const o = sec.mapLife.about().owl; return sec.mapLife.poke(o.x, o.y - 6) === true && sec.mapLife.about().owl.hoot > 0; });
    assert.ok(hooted, 'a tapped owl hoots');
    await ctx.close();
  }
  {
    const { page, ctx } = await village({ day: '2027-01-20' });
    assert.equal((await about(page)).flies.length, 0, 'no butterflies in the snow');
    await page.evaluate(() => document.querySelector('section.village').mapLife.hurry());
    assert.ok((await until(page, (a) => a.deer, 120000)).deer, 'the deer still comes in winter');
    await ctx.close();
  }
  assert.deepEqual(errors, []);
  console.log('meadow life test passed');
} finally {
  await browser.close();
  site.close();
}
