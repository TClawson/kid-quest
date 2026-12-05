// Browser test: the land's own small motions (js/ambient.js).
//   - every village has the moving layer right over its land and the strip above the top edge
//   - the Forest Village: glints on the river, smoke rising over the chimneys (and none painted
//     still on the land), and the picture changes from frame to frame
//   - by night the smoke is in the night's colors, with no CSS filter on the canvas
//   - the moon has stars that flare, the sea floor bubbles (the first of each string a round
//     bubble by the time it is up), the Wild West cabin smokes and the river in its gorge glints
//   - on Sunset Beach the sea washes up the sand and slides back, by day and by night
//   - with reduced motion: one still frame (the chimneys still smoke), nothing ticking
// Run: node test/smoke/ambient.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, fallbackHash, addDays } from '../../js/logic.js';
import { closePops } from '../helpers/open-kid.mjs';

const DAY = '2026-07-15';
const site = await serve('.');
const browser = await chromium.launch();
const errors = [];

async function village(map, o = {}) {
  const s = emptyState();
  s.settings.pinHash = fallbackHash('kidquest:1234');
  s.settings.sound = false;
  s.kids.push({ id: 'kid_ava', name: 'Ava', color: '#ff6b6b', tasks: defaultTasks(), startDate: addDays(DAY, -30), seenUnlocks: [], seenMoves: [], spent: 0, owned: [map], buddy: { species: 'fox', outfit: { background: map } } });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: o.whole ? 2000 : 800 }, deviceScaleFactor: 1, reducedMotion: o.reduce ? 'reduce' : 'no-preference' });
  // whole: a view tall enough for the whole map (the layer draws only the rows on the screen)
  if (o.whole) await ctx.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '.village-view{height:1900px!important}'; document.head.append(st); }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${map}: ${e.message}`));
  await page.clock.install({ time: new Date(`${DAY}T10:15:00`) });
  await page.goto(`${site.url}manifest.webmanifest`);
  await page.evaluate(([st, n]) => { localStorage.clear(); localStorage.setItem('kidquest.v1', JSON.stringify(st)); localStorage.setItem('kidquest.night', n); }, [s, o.night ? 'night' : 'day']);
  await page.goto(site.url);
  await page.waitForSelector('section.village');
  await page.clock.runFor(1200);
  await closePops(page);
  await page.clock.runFor(400);
  return { page, ctx };
}

/** What the moving layer shows now: how many pixels, a fingerprint, and the smoke over the chimneys. */
const look = (page, hold) => page.evaluate((n) => {
  const sec = document.querySelector('section.village');
  const land = sec.querySelector('.village-land'); const fr = sec.querySelector('.v-fringe'); const a = sec.querySelector('.v-ambient');
  if (!a) return null;
  if (n !== null) a.kqAmbient(n);
  const d = a.getContext('2d').getImageData(0, 0, a.width, a.height).data;
  let drawn = 0; let sum = 0; let lum = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { drawn += 1; sum = (sum * 31 + d[i] + d[i + 1] * 7 + d[i + 2] * 13 + i) % 1000003; lum += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; }
  return {
    drawn, sum, lum: drawn ? lum / drawn : 0,
    after: a.previousElementSibling === fr, w: a.width, h: a.height, landW: land.width, landH: land.height, up: fr.height, top: a.style.top,
    filter: getComputedStyle(a).filter, plan: { glints: a.kqPlan.glints.length, stars: a.kqPlan.stars.length, bubbles: a.kqPlan.bubbles.length, motes: a.kqPlan.motes.length },
  };
}, hold ?? null);

try {
  // the Forest Village by day
  {
    const { page, ctx } = await village('bg-meadow');
    const a = await look(page);
    assert.ok(a, 'the village has a moving layer');
    assert.ok(a.after, 'right over the land and the strip above it');
    assert.equal(a.w, a.landW); assert.equal(a.h, a.landH + a.up); assert.equal(a.top, `${-a.up}px`);
    assert.equal(a.filter, 'none');
    assert.ok(a.plan.glints > 60, `glints on the river (${a.plan.glints})`);
    // it moves on its own
    await page.clock.runFor(700);
    const b = await look(page);
    assert.notEqual(a.sum, b.sum, 'the layer changes as time passes');
    // held frames: each differs from the next, and there is smoke over the chimneys (the puffs: a few hundred pixels)
    const f0 = await look(page, 100); const f1 = await look(page, 101);
    assert.notEqual(f0.sum, f1.sum);
    assert.ok(f0.drawn > 100 && f0.drawn < 4000, `a few hundred pixels, not a repaint (${f0.drawn})`);
    const smoke = await page.evaluate(() => {
      const sec = document.querySelector('section.village');
      const a = sec.querySelector('.v-ambient'); const land = sec.querySelector('.village-land'); const up = sec.querySelector('.v-fringe').height;
      a.kqAmbient(100);
      // the puffs are the layer's only pixels above the river: their box, and whether the land has a painted curl there
      const d = a.getContext('2d').getImageData(0, 0, a.width, up + 250).data;
      let n = 0; let x0 = 1e9; let x1 = -1; let y0 = 1e9; let y1 = -1;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const p = i / 4; const x = p % a.width; const y = Math.floor(p / a.width) - up; n += 1; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const l = land.getContext('2d').getImageData(0, 0, land.width, 150).data;
      let white = 0;
      for (let i = 0; i < l.length; i += 4) if (l[i] === 242 && l[i + 1] === 238 && l[i + 2] === 246) white += 1; // a painted puff's body (meadowart.js smokeB)
      return { n, x0, x1, y0, y1, white };
    });
    assert.ok(smoke.n > 80, `smoke over the chimneys (${smoke.n} pixels)`);
    assert.ok(smoke.y1 < 200 && smoke.y0 > -40, `over the houses at the top (${smoke.y0}..${smoke.y1})`);
    assert.equal(smoke.white, 0, 'no still curls painted on the land');
    await ctx.close();
  }
  // by night: the smoke is moonlit, the canvas has no filter
  {
    const day = await village('bg-meadow'); const d = await look(day.page, 100); await day.ctx.close();
    const { page, ctx } = await village('bg-meadow', { night: true });
    assert.ok(await page.evaluate(() => document.querySelector('section.village').classList.contains('night')), 'it is night');
    const n = await look(page, 100);
    assert.equal(n.filter, 'none', 'never a CSS filter on a canvas (night-canvas.mjs)');
    assert.ok(n.lum < d.lum - 30, `the layer is darker by night (${Math.round(n.lum)} against ${Math.round(d.lum)})`);
    assert.ok(n.plan.motes >= 30 && d.plan.motes === 0, `fireflies by night only (${n.plan.motes}, ${d.plan.motes})`);
    await ctx.close();
  }
  // the other kinds of motion
  for (const [map, what] of [['bg-space', 'stars'], ['bg-galaxy', 'stars'], ['bg-ocean', 'bubbles'], ['bg-castle', 'glints'], ['bg-volcano', 'glints'], ['bg-rainbow', 'glints'], ['bg-fjord', 'glints'], ['bg-sunset', 'glints'], ['bg-rainforest', 'glints']]) {
    const { page, ctx } = await village(map);
    const a = await look(page, 100); const b = await look(page, 103);
    assert.ok(a.plan[what] > 5, `${map}: ${what} (${a.plan[what]})`);
    assert.notEqual(a.sum, b.sum, `${map}: it moves`);
    if (map === 'bg-fjord') {
      // its mountains stand in the band of the bay: the water's glints keep off them
      const on = await page.evaluate(async () => {
        const { villageLayout } = await import('./js/villagemaps.js');
        const { peakBlocks } = await import('./js/fjordart.js');
        const slabs = peakBlocks(villageLayout('bg-fjord').peaks);
        return document.querySelector('section.village .v-ambient').kqPlan.glints.filter(([x, y]) => slabs.some(([rx, ry, rw, rh]) => x >= rx && x < rx + rw && y >= ry && y < ry + rh)).length;
      });
      assert.equal(on, 0, 'no glints on the fjord\'s mountains');
    }
    await ctx.close();
  }
  {
    const { page, ctx } = await village('bg-west');
    const a = await look(page, 100);
    assert.ok(a.drawn > 10, `the Wild West cabin smokes (${a.drawn})`);
    // the river at the foot of the gorge glints, on its own water only
    const g = await page.evaluate(async () => {
      const { villageLayout } = await import('./js/villagemaps.js');
      const { gorgeRiver } = await import('./js/westart.js');
      const river = gorgeRiver(villageLayout('bg-west'));
      const glints = document.querySelector('section.village .v-ambient').kqPlan.glints;
      return { n: glints.length, off: glints.filter(([x, y]) => river.depth(x + 1, y) < 2).length };
    });
    assert.ok(g.n > 20, `glints on the gorge's river (${g.n})`);
    assert.equal(g.off, 0, 'all of them on the river');
    await ctx.close();
  }
  // Sunset Beach: the sea washes up the sand and slides back
  for (const night of [false, true]) {
    const { page, ctx } = await village('bg-sunset', { night, whole: true });
    const r = await page.evaluate(() => {
      const sec = document.querySelector('section.village');
      const a = sec.querySelector('.v-ambient'); const up = sec.querySelector('.v-fringe').height;
      const S = a.kqPlan.surf;
      if (!S) return null;
      // over one beat of the wash: how many pixels of the layer lie on the sand above the shore in each frame
      const per = [];
      for (let n = 200; n < 246; n += 1) {
        a.kqAmbient(n);
        const d = a.getContext('2d').getImageData(0, up + S.y0, a.width, S.y1 - S.y0 + 1).data;
        let k = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) k += 1;
        per.push(k);
      }
      // ...and nothing of it anywhere else: the layer above the shore's band is the glints and the smoke, as before
      return { cols: S.cols.length / 4, y0: S.y0, y1: S.y1, min: Math.min(...per), max: Math.max(...per), kinds: new Set(per).size, H: a.height - up };
    });
    assert.ok(r, `${night ? 'by night' : 'by day'}: the beach has its wash`);
    assert.ok(r.cols > 250, `along most of the shore (${r.cols} columns)`);
    assert.ok(r.y0 > r.H - 70 && r.y1 < r.H, `at the bottom of the map (${r.y0}..${r.y1} of ${r.H})`);
    assert.ok(r.max > 400, `a sheet of water on the sand at its fullest (${r.max} pixels)`);
    assert.ok(r.kinds > 20, `it runs up and slides back (${r.kinds} different frames in a beat)`);
    await ctx.close();
  }
  // the sea floor: the first bubble of a string swells into a round one on its way up
  {
    const { page, ctx } = await village('bg-ocean', { whole: true });
    const most = await page.evaluate(() => {
      const sec = document.querySelector('section.village');
      const a = sec.querySelector('.v-ambient'); const up = sec.querySelector('.v-fringe').height;
      const [x, y, span] = a.kqPlan.bubbles[0];
      let best = 0;
      for (let n = 0; n < span * 2; n += 1) {
        a.kqAmbient(n);
        // the widest row of the layer's pixels in the column of water over the spot
        const d = a.getContext('2d').getImageData(x - 5, up + y - 70, 11, 74).data;
        for (let row = 0; row < 74; row += 1) { let k = 0; for (let c = 0; c < 11; c += 1) if (d[(row * 11 + c) * 4 + 3]) k += 1; best = Math.max(best, k); }
      }
      return best;
    });
    assert.ok(most >= 3, `a round bubble, three pixels across its top (${most})`);
    await ctx.close();
  }
  // reduced motion: one still frame, the chimneys still smoke, nothing ticks
  {
    const { page, ctx } = await village('bg-meadow', { reduce: true });
    const a = await look(page);
    assert.ok(a.drawn > 80, 'the still frame has the smoke');
    await page.clock.runFor(2000);
    const b = await look(page);
    assert.equal(a.sum, b.sum, 'and it stays still');
    await ctx.close();
  }
  assert.deepEqual(errors, []);
  console.log('ambient test passed');
} finally {
  await browser.close();
  site.close();
}
