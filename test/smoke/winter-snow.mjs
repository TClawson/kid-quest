// Browser test: the winter snow on the maps (js/seasonfx.js), what the painters tell it
// (pixelkit.js MARKS) and the landmarks in the seasons (seasonlife.js seasonArt).
//   - every map's painter says which pixels are a house, leaves, or a built or rocky thing
//   - snow drifts lie on the ground only: never deep on a wall, a cliff or a fence
//   - a roof wears a blanket, a spire a hood, a crown snow on its lit top; the ground behind a
//     house is not a white bar; the grass still shows (a dusting, not a white-out)
//   - the Great Oak has snow in its crown in winter, in the app too, and none in July
// Run: node test/smoke/winter-snow.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, fallbackHash, addDays } from '../../js/logic.js';
import { closePops } from '../helpers/open-kid.mjs';

const site = await serve('.');
const browser = await chromium.launch();
const errors = [];

try {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${site.url}manifest.webmanifest`);

  const maps = await page.evaluate(async () => {
    const { paintVillage } = await import('./js/villageprops.js');
    const { villageLayout } = await import('./js/villagemaps.js');
    const { seasonTint } = await import('./js/seasonfx.js');
    const { MARKS } = await import('./js/pixelkit.js');
    const UP = 96;
    const res = {};
    for (const id of ['bg-meadow', 'bg-castle', 'bg-rainforest', 'bg-west']) {
      const L = villageLayout(id);
      const c = paintVillage(document.createElement('canvas'), L, { homeRoof: '#e03131', areas: [], above: UP });
      const W = c.width; const H = c.height; const marks = c.kqMarks;
      const s = c.getContext('2d').getImageData(0, 0, W, H).data;
      const d = seasonTint(c, 'winter', id, 0.5, { top: UP }).getContext('2d').getImageData(0, 0, W, H).data;
      const a = seasonTint(c, 'autumn', id, 0.5, { top: UP }).getContext('2d').getImageData(0, 0, W, H).data;
      // the snow's own two lightest colours (seasonfx.js SNOW), where the summer picture has neither
      const body = id === 'bg-west' ? 0xf6f4f4 : 0xeef3fa;
      const light = (p, i) => { const c = (p[i * 4] << 16) | (p[i * 4 + 1] << 8) | p[i * 4 + 2]; return c === 0xffffff || c === body; };
      const snow = (i) => light(d, i) && !light(s, i);
      const r = { marks: !!marks && marks.length === W * H, kinds: [0, 0, 0, 0], snowOn: [0, 0, 0, 0], deepOnBuilt: 0 };
      if (!r.marks) { res[id] = r; continue; }
      for (let i = 0; i < W * H; i += 1) {
        const m = marks[i]; r.kinds[m] += 1;
        if (!snow(i)) continue;
        r.snowOn[m] += 1;
        // a drift is many rows deep; the cap on a wall's top edge is two at most
        if (m === MARKS.built && i >= 2 * W && i < W * H - 2 * W && marks[i - 2 * W] === m && marks[i + 2 * W] === m && snow(i - W) && snow(i - 2 * W) && snow(i + W) && snow(i + 2 * W)) r.deepOnBuilt += 1;
      }
      // the home: its top in each column, the snow on it, and the ground just behind it
      const h = L.home; let cols = 0; let blanket = 0; let behind = 0; let behindN = 0; let hood = 0;
      for (let x = Math.round(h.x + h.w * 0.2); x < h.x + h.w * 0.8; x += 1) {
        let top = -1;
        for (let y = 0; y < UP + h.y + h.h; y += 1) if (marks[y * W + x] === MARKS.house) { top = y; break; }
        if (top < 0) continue;
        cols += 1;
        { let k = 0; for (let y = top; y < top + 30; y += 1) if (marks[y * W + x] === MARKS.house && snow(y * W + x)) k += 1; if (k > hood) hood = k; } // the deepest snow near the top of any column
        let n = 0; for (let y = top; y < top + 8; y += 1) if (marks[y * W + x] === MARKS.house && snow(y * W + x)) n += 1;
        if (n >= 3) blanket += 1;
        for (let y = top - 5; y < top - 1; y += 1) if (y >= 0 && marks[y * W + x] === 0) { behindN += 1; if (snow(y * W + x)) behind += 1; }
      }
      // the open ground in the middle of the map
      let ground = 0; let groundSnow = 0;
      for (let y = UP + 130; y < H - 60; y += 1) for (let x = 60; x < W - 60; x += 1) { const i = y * W + x; if (marks[i]) continue; ground += 1; if (snow(i)) groundSnow += 1; }
      let turned = 0; for (let i = 0; i < W * H * 4; i += 4) if (a[i] !== s[i] || a[i + 1] !== s[i + 1]) turned += 1;
      res[id] = { ...r, cols, blanket, behind: behindN ? behind / behindN : 0, hood, groundSnow: groundSnow / ground, turned };
    }
    return res;
  });

  for (const [id, r] of Object.entries(maps)) {
    assert.ok(r.marks, `${id}: the painter marks its picture`);
    assert.equal(r.deepOnBuilt, 0, `${id}: no snow drift on a wall, a cliff or a fence`);
    // (the castle's home is all spires: snow slides off their sides, see the hood below)
    if (id !== 'bg-castle') assert.ok(r.blanket >= r.cols * 0.6, `${id}: a blanket of snow along the top of the home's roof (${r.blanket} of ${r.cols} columns)`);
    assert.ok(r.behind < 0.6, `${id}: the ground behind the home is not a white bar (${r.behind.toFixed(2)} of it white)`);
    assert.ok(r.groundSnow > 0.03 && r.groundSnow < 0.4, `${id}: a dusting, the ground still shows (${r.groundSnow.toFixed(2)} of it white)`);
    assert.ok(r.turned > 5000, `${id}: autumn paints with the same marks`);
  }
  const [, house, trees, built] = maps['bg-meadow'].kinds;
  assert.ok(house > 3000 && trees > 20000 && built > 300, `the Forest Village: houses, leaves and built things all marked (${house}, ${trees}, ${built})`);
  assert.ok(maps['bg-castle'].kinds[3] > 20000, 'the castle: its walls are built things');
  assert.ok(maps['bg-rainforest'].kinds[2] > 30000, 'the rainforest: its canopy is leaves');
  assert.ok(maps['bg-west'].kinds[3] > 10000, 'the West: its cliffs and rails are built things');
  {
    const m = maps['bg-meadow'];
    const share = m.snowOn[2] / m.kinds[2];
    assert.ok(share > 0.03 && share < 0.45, `snow on the lit tops of the crowns, not all over them (${share.toFixed(2)})`);
  }
  assert.ok(maps['bg-castle'].hood >= 8, `the castle's spires wear hoods of snow (${maps['bg-castle'].hood} rows at the deepest)`);

  // a landmark in the seasons: the Great Oak
  const oak = await page.evaluate(async () => {
    const { OAK, startOak } = await import('./js/oakart.js');
    const { seasonArt } = await import('./js/seasonlife.js');
    const frame = (se, t) => {
      const c = Object.assign(document.createElement('canvas'), { width: OAK.w, height: OAK.h });
      const native = c.getContext('2d').putImageData;
      seasonArt(c, se, 'bg-meadow');
      const wrapped = c.getContext('2d').putImageData !== native;
      startOak(c, document.createElement('div'), se)(t);
      return { d: c.getContext('2d').getImageData(0, 0, OAK.w, OAK.h).data, wrapped };
    };
    const white = (d, rows) => { let n = 0; for (let i = 0; i < rows * OAK.w; i += 1) if (d[i * 4 + 3] > 200 && d[i * 4] > 225 && d[i * 4 + 1] > 230 && d[i * 4 + 2] > 238) n += 1; return n; };
    const summer = frame({ season: 'summer', progress: 0.5 }, 5000);
    const winter = frame({ season: 'winter', progress: 0.5 }, 5000);
    const again = frame({ season: 'winter', progress: 0.5 }, 5000);
    const autumn = frame({ season: 'autumn', progress: 0.9 }, 5000);
    let same = true; for (let i = 0; i < winter.d.length; i += 1) if (winter.d[i] !== again.d[i]) { same = false; break; }
    let turned = 0; for (let i = 0; i < 70 * OAK.w * 4; i += 4) if (autumn.d[i + 3] > 200 && autumn.d[i] > autumn.d[i + 1] && summer.d[i] < summer.d[i + 1]) turned += 1;
    return { summer: white(summer.d, 70), winter: white(winter.d, 70), same, turned, wrapped: [summer.wrapped, winter.wrapped] };
  });
  assert.deepEqual(oak.wrapped, [false, true], 'summer is the art as drawn; another season puts its own colours down');
  assert.ok(oak.winter > oak.summer + 150, `snow in the Great Oak's crown in winter (${oak.winter} white pixels against ${oak.summer})`);
  assert.ok(oak.same, 'the same frame comes out the same (the season picture is worked out once)');
  assert.ok(oak.turned > 300, `its leaves turn in autumn (${oak.turned} pixels gone warm)`);
  await ctx.close();

  // ...and in the app: the oak stands in the Forest Village once its treasure map is done
  const inApp = async (day) => {
    const s = emptyState();
    s.settings.pinHash = fallbackHash('kidquest:1234');
    s.settings.sound = false;
    s.kids.push({ id: 'kid_ava', name: 'Ava', color: '#ff6b6b', tasks: defaultTasks(), startDate: addDays(day, -60), seenUnlocks: [], seenMoves: [], spent: 0, owned: [], buddy: { species: 'fox', outfit: { background: 'bg-meadow' } } });
    for (let i = 1; i <= 4; i += 1) s.log[addDays(day, -i * 3)] = { kid_ava: { tasks: {}, chest: { kind: 'piece', map: 'bg-meadow' } } };
    const c = await browser.newContext({ viewport: { width: 800, height: 1280 }, deviceScaleFactor: 1 });
    const p = await c.newPage();
    p.on('pageerror', (e) => errors.push(`${day}: ${e.message}`));
    await p.clock.install({ time: new Date(`${day}T10:15:00`) });
    await p.goto(`${site.url}manifest.webmanifest`);
    await p.evaluate((st) => { localStorage.clear(); localStorage.setItem('kidquest.v1', JSON.stringify(st)); localStorage.setItem('kidquest.night', 'day'); }, s);
    await p.goto(site.url);
    await p.waitForSelector('section.village');
    await p.clock.runFor(1200);
    await closePops(p);
    await p.clock.runFor(800);
    const n = await p.evaluate(() => {
      const cv = document.querySelector('section.village .v-landmark canvas.v-art');
      if (!cv) return -1;
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, 70).data;
      let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i] > 225 && d[i + 1] > 230 && d[i + 2] > 238) k += 1;
      return k;
    });
    await c.close();
    return n;
  };
  const july = await inApp('2026-07-15'); const january = await inApp('2027-01-20');
  assert.ok(july >= 0 && january >= 0, 'the Great Oak stands in the village');
  assert.ok(january > july + 150, `in the village too: snow in its crown in January (${january} white pixels against ${july} in July)`);

  assert.deepEqual(errors, []);
  console.log('winter snow test passed');
} finally {
  await browser.close();
  site.close();
}
