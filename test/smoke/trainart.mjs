// Browser test: the photo train's painted backdrop (js/trainart.js) on every map.
//   - the scene is painted whole: at the start, by night, in winter, all through a ride,
//     on a side track and on a phone
//   - the sky runs from its top color to its lower one in many fine steps
//   - the far land stands where the game's own line puts it (the castle, the volcano and the
//     far animals depend on it), in more than flat colors, and only a few stretches are kept
//   - the ground the animals stand on comes round without a seam
//   - a side track gets its own pictures
// Run: node test/smoke/trainart.mjs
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
    const { PhotoTrain, TRAIN_MAPS, ROUTES } = await import('./js/phototrain.js');
    const { skyTone, farTop, paintFarCell, paintTrainGround, FAR } = await import('./js/trainart.js');
    const who = (name, species) => ({ name, buddy: { species, outfit: {} }, gear: { camera: 2 } });
    const make = (map, o = {}) => new PhotoTrain({ W: o.W || 213, H: o.H || 133, map, seed: 11, day: o.day || '2026-07-15', season: o.season || 'summer', night: Boolean(o.night), found: 9, onPhoto: () => 'new', onClue: () => {}, kid: who('Ava', 'fox'), visitor: who('Bear', 'bear') });
    const px = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const blank = (c) => { const d = px(c); let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] !== 255) n += 1; return n; };
    const scene = (g) => { const c = document.createElement('canvas'); c.width = g.W * g.Z; c.height = g.H * g.Z; g.drawScene(c.getContext('2d')); return c; };
    const out = { maps: {}, rides: {}, FAR };

    for (const map of TRAIN_MAPS) {
      const g = make(map); const th = g.theme; const r = { far: th.far };
      r.blank = [blank(scene(g)), blank(scene(make(map, { night: true }))), blank(scene(make(map, { season: 'winter', day: '2026-12-10' }))), blank(scene(make(map, { W: 137, H: 158 })))];
      // the sky: how many colors between its top and the horizon, down one column
      { const d = px(g.sky); const W = g.sky.width; const seen = new Set(); for (let y = 0; y < g.horizon * g.Z; y += 1) { const o = (y * W + 2) * 4; seen.add((d[o] << 16) | (d[o + 1] << 8) | d[o + 2]); } r.skyTones = seen.size; }
      // the far land: its top row in each column against the game's line, and how many colors it has
      if (th.far !== 'mesas') {
        const p = paintFarCell(th, th.far, 3); let off = 0; const cols = new Set();
        const base = th.far === 'islands' || (th.far === 'keys' || th.far === 'buccaneer') ? FAR.up - 3 : FAR.up;
        for (let u = 0; u < FAR.per; u += 1) {
          const hgt = farTop(th.far, 3 * FAR.per + u);
          let top = -1; for (let j = 0; j < p.h; j += 1) if (p.d[(j * p.w + u) * 4 + 3]) { top = j; break; }
          if (hgt === null) { if (top !== -1 && top < base - 1) off += 1; continue; }
          if (top < base - Math.round(hgt) - 2 || top > base - Math.round(hgt)) off += 1;
        }
        for (let i = 0; i < p.d.length; i += 4) if (p.d[i + 3]) cols.add((p.d[i] << 16) | (p.d[i + 1] << 8) | p.d[i + 2]);
        r.farOff = off; r.farCols = cols.size;
      }
      // the ground: its last column next to its first, against the roughest neighbours inside it
      {
        const p = paintTrainGround(th.ground, 80); const W = p.w; const H = p.h; const d = p.d;
        const rough = (a, b) => { let n = 0; for (let y = 0; y < H; y += 1) { const i = (y * W + a) * 4; const j = (y * W + b) * 4; n += Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]); } return n / H; };
        const all = []; for (let x = 0; x < W - 1; x += 1) all.push(rough(x, x + 1)); all.sort((a, b) => a - b);
        r.seam = [rough(W - 1, 0), all[all.length - 1]];
      }
      // the side track: its own pictures, and still a whole scene
      if (ROUTES[map]) { const before = g.artOf(); g.applyRoute(); const c = scene(g); r.route = { fresh: g.artOf() !== before && g.artOf().th === g.theme, blank: blank(c) }; }
      out.maps[map] = r;
    }
    out.skyStep = (() => { const t = skyTone('#000000', '#ffffff', 100); const seen = new Set(); for (let y = 0; y < 100; y += 1) seen.add(t(1, y)[0]); return seen.size; })();

    // whole rides, a frame drawn every few steps
    for (const map of ['bg-meadow', 'bg-sunset', 'bg-rainforest', 'bg-galaxy', 'bg-keys', 'bg-pirate']) {
      const g = make(map); const c = document.createElement('canvas'); c.width = g.fieldW * g.Z; c.height = g.fieldH * g.Z; const x = c.getContext('2d');
      g.tap(100, 60); let worst = 0; let frames = 0;
      for (let i = 0; i < 30 * 100; i += 1) {
        if (i % 60 === 20) { g.tap(60 + ((i * 7) % 90), 40 + ((i * 3) % 40)); g.up?.(); }
        g.step(1 / 30);
        if (i % 12 === 0) { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); g.draw(x); worst = Math.max(worst, blank(c)); frames += 1; }
      }
      out.rides[map] = { worst, frames, dist: Math.round(g.dist), kept: g.artOf().far.size, clouds: g.artOf().clouds.size };
    }
    return out;
  });

  assert.equal(res.skyStep, 16, 'the sky goes from one color to the other in 16 steps');
  for (const [map, r] of Object.entries(res.maps)) {
    assert.deepEqual(r.blank, [0, 0, 0, 0], `${map}: the scene is painted whole (day, night, winter, phone)`);
    assert.ok(r.skyTones >= 10, `${map}: the sky is a fine fall of color (${r.skyTones} colors down a column)`);
    if (r.far !== 'mesas') {
      assert.equal(r.farOff, 0, `${map}: the far land's top is where the game's line puts it (${r.far})`);
      assert.ok(r.farCols >= 12, `${map}: the far land is painted, not filled (${r.farCols} colors)`);
    }
    assert.ok(r.seam[0] <= r.seam[1], `${map}: the ground comes round without a seam (${r.seam.map((v) => v.toFixed(1))})`);
    if (r.route) { assert.ok(r.route.fresh, `${map}: the side track gets its own pictures`); assert.equal(r.route.blank, 0, `${map}: the side track's scene is painted whole`); }
  }
  assert.equal(Object.keys(res.maps).length, 14);
  for (const [map, r] of Object.entries(res.rides)) {
    assert.ok(r.dist > 3000, `${map}: the ride went on (${r.dist})`);
    assert.equal(r.worst, 0, `${map}: every frame of the ride painted whole (${r.frames} frames)`);
    assert.ok(r.kept <= 8 && r.clouds <= 8, `${map}: only a few painted stretches and clouds are kept (${r.kept}, ${r.clouds})`);
  }
  assert.deepEqual(errors, []);
  console.log('train art test passed (14 maps)');
} finally {
  await browser.close();
  site.close();
}
