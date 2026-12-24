// Browser test: the pictures of the sled's and the bike's hills (js/hillart.js) on every map.
//   - both games paint in fine pixels, and paint their whole view: at the start, on a phone,
//     in the sled's wider views, all through a run, and far past a run's end
//   - behind every hill there is a sky with no holes; the next hill over stays in the lower
//     part of the view however far down the riders are, so the sky always shows
//   - the next hill moves slower than the riders' hill, and it and the hill's own ground
//     come round again without a seam
//   - every map has a sky, a next hill and a ground of its own; winter changes the four
//     hills that get snow and no other; autumn turns the meadow's and the castle's woods
//   - every hill's scenery has a picture of its own kind, painted before the run starts
// Run: node test/smoke/hills.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../helpers/serve.mjs';

const site = await serve('.');
const browser = await chromium.launch();
const errors = [];

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${site.url}manifest.webmanifest`);

  const res = await page.evaluate(async () => {
    const { Sledding } = await import('./js/sledding.js');
    const { Bike } = await import('./js/bike.js');
    const { HILL_IDS, HILLS, hillFor } = await import('./js/slopes.js');
    const { FZ, drawSky, easeCam, PAR } = await import('./js/fieldart.js');
    const { paintHill, paintSlope, drawHill, NEAR_PAR, SKY_PAR, PROP_KINDS } = await import('./js/hillart.js');
    const GAMES = { sled: Sledding, bike: Bike };
    const who = (name, species, tier) => ({ name, buddy: { species, outfit: {} }, gear: { sled: tier, bike: tier } });
    const make = (kind, map, o = {}) => new GAMES[kind]({ W: o.W || 213, H: o.H || 133, map, seed: 11, day: '2026-07-15', season: o.season || 'summer', tier: o.tier || 1, onFind: () => 'new', onRun: () => {}, onTrick: () => 'first', kid: who('Ava', 'fox', o.tier || 1), visitor: who('Bear', 'bear', o.tier || 1) });
    const px = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const sum = (d) => { let h = 0; for (let i = 0; i < d.length; i += 53) h = (h * 31 + d[i]) | 0; return h; };
    const view = (g) => { const c = document.createElement('canvas'); c.width = (g.fieldW || g.W) * g.Z; c.height = (g.fieldH || g.H) * g.Z; return c; };
    const blank = (c) => { const d = px(c); let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] !== 255) n += 1; return n; };
    const shot = (g) => { const c = view(g); g.draw(c.getContext('2d')); return c; };
    // how unlike two columns of a picture are, and the roughest two neighbours in it
    const seam = (c) => {
      const d = px(c); const W = c.width; const H = c.height;
      const rough = (x0, x1) => { let n = 0; for (let y = 0; y < H; y += 1) { const a = (y * W + x0) * 4; const z = (y * W + x1) * 4; n += Math.abs(d[a] - d[z]) + Math.abs(d[a + 1] - d[z + 1]) + Math.abs(d[a + 2] - d[z + 2]) + Math.abs(d[a + 3] - d[z + 3]); } return n / H; };
      const all = []; for (let x = 0; x < W - 1; x += 1) all.push(rough(x, x + 1));
      all.sort((a, z) => a - z);
      return [rough(W - 1, 0), all[Math.floor(all.length * 0.9)]];
    };
    const out = { FZ, NEAR_PAR, SKY_PAR, maps: {}, runs: {}, kinds: PROP_KINDS };
    const W = 213; const H = 133;

    for (const map of HILL_IDS) {
      const r = { games: {}, props: HILLS[map].props };
      for (const kind of Object.keys(GAMES)) {
        const g = make(kind, map); const c = shot(g); const b = g.back;
        const s = px(b.back.sky); let holes = 0; for (let i = 3; i < s.length; i += 4) if (s[i] !== 255) holes += 1;
        r.games[kind] = { Z: g.Z, blank: blank(c), holes, props: [...b.props.keys()].length };
        // far past the end of any run, and far down the hill
        g.camX = 30000; g.camY = 3000; r.games[kind].far = blank(shot(g));
      }
      // the backdrop on its own
      const hill = hillFor(map, 'summer'); const B = paintHill(hill, { W, H, season: 'summer' });
      const c = document.createElement('canvas'); c.width = W * FZ; c.height = H * FZ; const x = c.getContext('2d');
      // where the next hill's top is in the view: the first row that is mostly not sky (a tower or a
      // tree may stand higher), at the top of the slope and at its foot
      const crest = (camX, camY) => {
        const k = document.createElement('canvas'); k.width = c.width; k.height = c.height; const kx = k.getContext('2d');
        drawSky(kx, B.back, 0, easeCam(camX * (SKY_PAR / PAR), B.back.reach)); x.clearRect(0, 0, c.width, c.height); drawHill(x, B, 0, camX, camY);
        const a = px(k); const z = px(c);
        for (let y = 0; y < c.height; y += 1) {
          let land = 0;
          for (let i = 0; i < c.width; i += 1) { const p = (y * c.width + i) * 4; if (a[p] !== z[p] || a[p + 1] !== z[p + 1] || a[p + 2] !== z[p + 2]) land += 1; }
          if (land > c.width / 2) return y / c.height;
        }
        return 1;
      };
      r.crest = [crest(0, 0), crest(7000, 1200), crest(11000, 1150)];
      r.rise = (crest(0, 0) - crest(0, 1200)) * H; // (game pixels the next hill climbs in the view over a run)
      // the next hill moves with the view at NEAR_PAR: rows of its foot, the view 200 px further on
      {
        drawHill(x, B, 0, 400, 0); const a = px(c); drawHill(x, B, 0, 600, 0); const z = px(c);
        const dx = Math.round(200 * NEAR_PAR * FZ); let same = 0; let n = 0;
        const y0 = Math.round(B.hz * FZ) + 50; // (below the lowest ridge's top)
        for (let y = y0; y < y0 + 24; y += 1) for (let i = dx; i < c.width; i += 1) { const p = (y * c.width + i) * 4; const q = (y * c.width + i - dx) * 4; n += 1; if (a[p] === z[q] && a[p + 1] === z[q + 1] && a[p + 2] === z[q + 2]) same += 1; }
        r.slide = same / n;
      }
      // the clouds drift
      {
        drawHill(x, B, 0, 0, 0); const a = px(c); drawHill(x, B, 30, 0, 0); const z = px(c);
        let moved = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== z[i] || a[i + 1] !== z[i + 1] || a[i + 2] !== z[i + 2]) moved += 1;
        r.moved = moved; r.clouds = B.back.clouds.length;
      }
      const soil = paintSlope(hill);
      r.sums = { sky: sum(px(B.back.sky)), near: sum(px(B.near)), soil: sum(px(soil.pic)) };
      r.nearSeam = seam(B.near); r.soilSeam = seam(soil.pic);
      r.soil = { P: soil.P, H: soil.H, wide: soil.pic.width, tall: soil.pic.height };
      // the seasons
      const winter = paintHill(hillFor(map, 'winter'), { W, H, season: 'winter' });
      const autumn = paintHill(hillFor(map, 'autumn'), { W, H, season: 'autumn' });
      r.winter = { on: winter.winter, sky: sum(px(winter.back.sky)), near: sum(px(winter.near)) };
      r.autumn = { near: sum(px(autumn.near)) };
      // the scenery: a picture for each of the hill's props, three of each kind, none empty
      r.pics = [...B.props.entries()].map(([key, it]) => { const d = px(it.pics[0]); let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n += 1; return [key, it.pics.length, n]; });
      out.maps[map] = r;
    }

    // whole runs, a frame drawn every few steps
    for (const [kind, map, tier] of [['sled', 'bg-meadow', 1], ['sled', 'bg-space', 3], ['sled', 'bg-fjord', 2], ['bike', 'bg-castle', 1], ['bike', 'bg-galaxy', 3], ['bike', 'bg-ocean', 2]]) {
      const g = make(kind, map, { tier, season: map === 'bg-fjord' ? 'winter' : 'summer' }); const c = view(g); const x = c.getContext('2d');
      g.tap(100, 60);
      let worst = 0; let frames = 0;
      for (let i = 0; i < 30 * 30; i += 1) {
        if (i % 45 === 20) { g.tap(W * 0.5, H * 0.6); g.release?.(); g.up?.(); }
        g.step(1 / 30);
        if (i % 9 === 0) { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); g.draw(x); worst = Math.max(worst, blank(c)); frames += 1; }
      }
      out.runs[`${kind} on ${map}`] = { worst, frames, cam: Math.round(g.camX), wide: c.width / g.Z };
    }
    // a phone's view
    out.phone = ['sled', 'bike'].map((kind) => blank(shot(make(kind, 'bg-west', { W: 137, H: 158 }))));
    return out;
  });

  assert.equal(res.FZ, 2, 'two fine pixels to a game pixel');
  assert.ok(res.NEAR_PAR < 0.5 && res.SKY_PAR < res.NEAR_PAR / 3, 'the next hill moves slower than the riders, the sky much slower still');
  const skies = new Set(); const nears = new Set(); const soils = new Set();
  const SNOW = ['bg-meadow', 'bg-castle', 'bg-fjord', 'bg-zion'];
  for (const [map, r] of Object.entries(res.maps)) {
    for (const [kind, k] of Object.entries(r.games)) {
      const who = `${kind} on ${map}`;
      assert.equal(k.Z, res.FZ, `${who}: painted in fine pixels`);
      assert.equal(k.blank, 0, `${who}: the whole view is painted`);
      assert.equal(k.far, 0, `${who}: the whole view is painted far past the run's end`);
      assert.equal(k.holes, 0, `${who}: the sky has no holes`);
      assert.equal(k.props, r.props.length * 3, `${who}: the scenery is painted before the run starts`);
    }
    for (const at of r.crest) assert.ok(at > 0.3 && at < 0.62, `${map}: the next hill stays in the lower part of the view, the sky above it (its top at ${r.crest.map((v) => v.toFixed(2))} of the view)`);
    assert.ok(r.rise > 0 && r.rise <= 5, `${map}: the next hill climbs a little as the riders come down, never far (${r.rise.toFixed(1)} px)`);
    assert.ok(r.slide > 0.999, `${map}: the next hill slides by at its own pace (${r.slide.toFixed(4)})`);
    if (r.clouds) assert.ok(r.moved > 40, `${map}: what is in the sky drifts (${r.moved} pixels changed)`);
    assert.ok(r.nearSeam[0] <= r.nearSeam[1], `${map}: the next hill comes round without a seam (${r.nearSeam.map((v) => v.toFixed(1))})`);
    assert.ok(r.soilSeam[0] <= r.soilSeam[1], `${map}: the hill's ground comes round without a seam (${r.soilSeam.map((v) => v.toFixed(1))})`);
    assert.deepEqual([r.soil.wide, r.soil.tall], [r.soil.P * res.FZ, r.soil.H * res.FZ], `${map}: the ground's picture is in fine pixels`);
    for (const kind of r.props) assert.ok(res.kinds.includes(kind), `${map}: "${kind}" has a picture of its own`);
    for (const [key, n, solid] of r.pics) assert.ok(n >= 1 && solid > 8, `${map}: ${key} is painted (${solid} pixels)`);
    if (SNOW.includes(map)) {
      assert.ok(r.winter.on, `${map}: winter shows`);
      assert.notEqual(r.winter.sky, r.sums.sky, `${map}: a winter sky`);
      assert.notEqual(r.winter.near, r.sums.near, `${map}: snow on the next hill`);
    } else {
      assert.ok(!r.winter.on, `${map}: no winter here`);
      assert.deepEqual([r.winter.sky, r.winter.near], [r.sums.sky, r.sums.near], `${map}: the same in December`);
    }
    if (['bg-meadow', 'bg-castle'].includes(map)) assert.notEqual(r.autumn.near, r.sums.near, `${map}: the woods turn in autumn`);
    skies.add(r.sums.sky); nears.add(r.sums.near); soils.add(r.sums.soil);
  }
  const n = Object.keys(res.maps).length;
  assert.equal(n, 12);
  assert.equal(skies.size, n, 'every hill has its own sky');
  assert.equal(nears.size, n, 'every hill has its own next hill over');
  assert.equal(soils.size, n, 'every hill has its own ground');
  for (const [name, r] of Object.entries(res.runs)) {
    assert.ok(r.cam > 800, `${name}: the run went on (view at ${r.cam})`);
    assert.equal(r.worst, 0, `${name}: every frame painted whole (${r.frames} frames, ${r.wide} px wide)`);
  }
  assert.deepEqual(res.phone, [0, 0], 'a phone: the whole view is painted in both games');
  assert.deepEqual(errors, []);
  console.log(`hills test passed (${n} hills, 2 games)`);
} finally {
  await browser.close();
  site.close();
}
