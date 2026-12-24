// Browser test: the night's own light (js/nightfx.js, js/ambient.js).
//   - the Castle and the Wild West have a real night sky over their top edge: dark, with a moon,
//     and stars that the moving layer flares (by day the same strip is light)
//   - Rainbow Land's river keeps its colors and glows in the dark
//   - the stars mirrored in the fjord's bay keep off its mountains
//   - under the sea there is no sky to mirror: the trench has its own living lights, and no moon
//   - fireflies on a summer night in the Forest Village, none in January; plankton glows under the
//     sea all year
// Run: node test/smoke/night-sky.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, fallbackHash, addDays } from '../../js/logic.js';
import { closePops } from '../helpers/open-kid.mjs';

const site = await serve('.');
const browser = await chromium.launch();
const errors = [];

async function village(map, o = {}) {
  const day = o.day || '2026-07-15';
  const s = emptyState();
  s.settings.pinHash = fallbackHash('kidquest:1234');
  s.settings.sound = false;
  s.kids.push({ id: 'kid_ava', name: 'Ava', color: '#ff6b6b', tasks: defaultTasks(), startDate: addDays(day, -30), seenUnlocks: [], seenMoves: [], spent: 0, owned: [map], buddy: { species: 'fox', outfit: { background: map } } });
  const ctx = await browser.newContext({ viewport: { width: 800, height: 1280 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${map}: ${e.message}`));
  await page.clock.install({ time: new Date(`${day}T10:15:00`) });
  await page.goto(`${site.url}manifest.webmanifest`);
  await page.evaluate(([st, n]) => { localStorage.clear(); localStorage.setItem('kidquest.v1', JSON.stringify(st)); localStorage.setItem('kidquest.night', n); }, [s, o.night === false ? 'day' : 'night']);
  await page.goto(site.url);
  await page.waitForSelector('section.village');
  await page.clock.runFor(1200);
  await closePops(page);
  await page.clock.runFor(600);
  return { page, ctx };
}

/** The sky of a map as shown: the strip over its top edge and the first rows of the land, where the map says it is sky. */
const sky = (page, map) => page.evaluate(async (id) => {
  const { villageLayout } = await import('./js/villagemaps.js');
  const { skyline } = await import('./js/villageprops.js');
  const L = villageLayout(id);
  const at = skyline(L);
  const sec = document.querySelector('section.village');
  const fr = sec.querySelector('.v-fringe'); const land = sec.querySelector('.village-land');
  const up = fr.height;
  const f = fr.getContext('2d').getImageData(0, 0, L.W, up).data; const l = land.getContext('2d').getImageData(0, 0, L.W, 64).data;
  let n = 0; let lum = 0; let moon = 0; let stars = 0;
  for (let y = -up; y < 64; y += 1) for (let x = 0; x < L.W; x += 1) {
    if (at(x, y) !== 1) continue;
    const d = y < 0 ? f : l; const i = ((y < 0 ? y + up : y) * L.W + x) * 4;
    const v = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
    n += 1; lum += v;
    if (d[i] > 235 && d[i + 1] > 230 && d[i + 2] > 200) moon += 1; else if (v > 150) stars += 1;
  }
  const plan = sec.querySelector('.v-ambient').kqPlan;
  return { n, lum: lum / n, moon, stars, flares: plan.stars.length, flaresInSky: plan.stars.filter((s) => at(s[0], s[1]) === 1).length, night: sec.classList.contains('night') };
}, map);

try {
  for (const map of ['bg-castle', 'bg-west', 'bg-zion']) {
    const d = await village(map, { night: false });
    const byDay = await sky(d.page, map);
    await d.ctx.close();
    const n = await village(map);
    const byNight = await sky(n.page, map);
    assert.ok(byNight.night && !byDay.night);
    assert.ok(byDay.lum > (map === 'bg-zion' ? 125 : 150), `${map}: a light sky by day (${Math.round(byDay.lum)})`);
    assert.ok(byNight.lum < 70, `${map}: a dark sky by night (${Math.round(byNight.lum)})`);
    assert.ok(byNight.moon >= 30, `${map}: a moon in it (${byNight.moon} pixels)`);
    assert.ok(byNight.stars > 40, `${map}: and stars (${byNight.stars})`);
    assert.ok(byNight.flares > 15, `${map}: some of them flare (${byNight.flares})`);
    assert.equal(byNight.flaresInSky, byNight.flares, `${map}: in the sky only`);
    assert.equal(byDay.flares, 0, `${map}: none by day`);
    await n.ctx.close();
  }
  // Rainbow Land: the river glows
  {
    const { page, ctx } = await village('bg-rainbow');
    const r = await page.evaluate(async () => {
      const { villageLayout } = await import('./js/villagemaps.js');
      const { waterDepth } = await import('./js/villageprops.js');
      const L = villageLayout('bg-rainbow');
      const wa = L.water.find((w) => w.kind === 'rainbow');
      const land = document.querySelector('section.village .village-land');
      const d = land.getContext('2d').getImageData(0, 0, L.W, L.H).data;
      const sum = { in: [0, 0, 0], out: [0, 0, 0] };
      for (let y = 0; y < L.H; y += 3) for (let x = 0; x < L.W; x += 3) {
        const depth = waterDepth(wa, x, y);
        if (L.onBridge(x, y) || (depth > -30 && depth < 4)) continue;
        if (depth < 0 && (L.covered(x, y) || L.blockedHard(x, y, 4))) continue;
        const i = (y * L.W + x) * 4; const k = depth > 0 ? sum.in : sum.out;
        k[0] += 1; k[1] += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; k[2] += d[i] > d[i + 2] + 20 ? 1 : 0; // (warm: redder than it is blue, which the night's ground never is)
      }
      return { river: [sum.in[1] / sum.in[0], sum.in[2] / sum.in[0]], ground: [sum.out[1] / sum.out[0], sum.out[2] / sum.out[0]], n: sum.in[0] };
    });
    assert.ok(r.n > 200);
    assert.ok(r.river[0] > r.ground[0] + 40, `the rainbow river is brighter than the dark ground (${Math.round(r.river[0])} against ${Math.round(r.ground[0])})`);
    assert.ok(r.river[1] > 0.25 && r.ground[1] < 0.05, `and keeps its warm bands (${r.river[1].toFixed(2)} of it warm, ${r.ground[1].toFixed(2)} of the ground)`);
    await ctx.close();
  }
  // the fjord: stars in the bay, none on the mountains that stand in it
  {
    const { page, ctx } = await village('bg-fjord');
    const r = await page.evaluate(async () => {
      const { villageLayout } = await import('./js/villagemaps.js');
      const { peakBlocks } = await import('./js/fjordart.js');
      const L = villageLayout('bg-fjord');
      const slabs = peakBlocks(L.peaks);
      const c = document.querySelector('section.village .v-xmas');
      const d = c.getContext('2d').getImageData(0, 0, L.W, L.H).data;
      let all = 0; let on = 0;
      for (let y = 0; y < L.H; y += 1) for (let x = 0; x < L.W; x += 1) {
        if (!d[(y * L.W + x) * 4 + 3]) continue;
        all += 1;
        if (slabs.some(([rx, ry, rw, rh]) => x >= rx && x < rx + rw && y >= ry && y < ry + rh)) on += 1;
      }
      return { all, on };
    });
    assert.ok(r.all > 150, `stars and the northern lights in the bay (${r.all} pixels)`);
    assert.equal(r.on, 0, 'none of it on a mountain');
    await ctx.close();
  }
  // under the sea: the lights down in the trench are the deep's own, sea-green and blue; no stars, no moon
  {
    const { page, ctx } = await village('bg-ocean');
    const r = await page.evaluate(async () => {
      const { villageLayout } = await import('./js/villagemaps.js');
      const { waterDepth } = await import('./js/villageprops.js');
      const L = villageLayout('bg-ocean');
      const c = document.querySelector('section.village .v-xmas');
      const d = c.getContext('2d').getImageData(0, 0, L.W, L.H).data;
      let living = 0; let warm = 0; let out = 0;
      for (let y = 0; y < L.H; y += 1) for (let x = 0; x < L.W; x += 1) {
        const i = (y * L.W + x) * 4;
        if (!d[i + 3]) continue;
        if (!L.water.some((wa) => waterDepth(wa, x, y) > 0)) out += 1;
        if (d[i] > 235 && d[i + 2] < 235) warm += 1; // a warm star (#fff6d0) or the moon's face (#fff8dc, #f0ecd8)
        else if (d[i] < 170 && d[i + 1] > 200 && d[i + 2] > 220) living += 1;
      }
      return { living, warm, out };
    });
    assert.ok(r.living > 20, `living lights in the trench (${r.living})`);
    assert.equal(r.warm, 0, 'no moon and no warm stars mirrored under the sea');
    assert.equal(r.out, 0, 'all of it in the trench');
    await ctx.close();
  }
  // the night's small lights
  const motes = async (map, day) => { const { page, ctx } = await village(map, { day }); const n = await page.evaluate(() => document.querySelector('section.village .v-ambient').kqPlan.motes.length); await ctx.close(); return n; };
  assert.ok(await motes('bg-meadow', '2026-07-15') >= 30, 'fireflies on a summer night');
  assert.equal(await motes('bg-meadow', '2027-01-20'), 0, 'none in January');
  assert.ok(await motes('bg-ocean', '2027-01-20') >= 60, 'the plankton glows all year');
  {
    // ...and they are lit, in their own colors (not the night's)
    const { page, ctx } = await village('bg-meadow');
    const lit = await page.evaluate(() => {
      const a = document.querySelector('section.village .v-ambient');
      let n = 0;
      for (const f of [100, 110, 120]) {
        a.kqAmbient(f);
        const d = a.getContext('2d').getImageData(0, 0, a.width, a.height).data;
        for (let i = 0; i < d.length; i += 4) if (d[i + 3] === 255 && d[i] > 230 && d[i + 1] > 240 && d[i + 2] < 150) n += 1;
      }
      return n;
    });
    assert.ok(lit >= 6, `fireflies alight (${lit} bright cores over three frames)`);
    await ctx.close();
  }
  assert.deepEqual(errors, []);
  console.log('night sky test passed');
} finally {
  await browser.close();
  site.close();
}
