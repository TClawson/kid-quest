// Browser test: the fishing lakes' pictures (js/lakeart.js, js/lakelooks.js, js/lakekit.js).
//   - every lake paints three layers of the right sizes: a sky with no holes, clouds (where the
//     lake has any), and the lake's own layer, clear where the sky shows and solid below the water
//   - every lake has land across the water, a bank the buddies stand on, and its own sky
//   - December changes the three cold lakes (snow on the bank) and no other
//   - the clouds drift, and with the boat the sky moves slower than the lake (PAR)
//   - what is hidden in the bank can be seen: from the shore, and from the boat when it is
//     rowed in, clear of the row buttons
//   - a game draws without an error at each rod, from the shore and from the boat
// Run: node test/smoke/lakes.mjs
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
    const { Fishing, SPOTS } = await import('./js/fishing.js');
    const { PAR } = await import('./js/lakeart.js');
    const { LOOKS } = await import('./js/lakelooks.js');
    const make = (map, o = {}) => new Fishing({ W: 213, H: 133, map, seed: 11, day: o.day || '2026-07-15', kid: { name: 'Ava', buddy: { species: 'fox', outfit: {} }, gear: { rod: o.rod || 1, boat: !!o.boat } }, visitor: { name: 'Bear', buddy: { species: 'bear', outfit: {} }, gear: { rod: 1 } } });
    const px = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const sum = (d) => { let h = 0; for (let i = 0; i < d.length; i += 97) h = (h * 31 + d[i]) | 0; return h; };
    const out = { PAR, looks: Object.keys(LOOKS), maps: {} };
    for (const map of Object.keys(SPOTS)) {
      const g = make(map); const Z = g.Z; const FS = g.surface * Z; const BX = g.bankX * Z;
      const r = { far: SPOTS[map].far, size: [g.field.width, g.field.height, g.W * Z, g.H * Z], sky: [g.sky.width, g.sky.height, g.fieldW * Z + Math.ceil(g.camMax * Z * PAR) + 2, FS] };
      const s = px(g.sky); const f = px(g.field); const W = g.field.width; const H = g.field.height;
      let holes = 0; for (let i = 3; i < s.length; i += 4) if (s[i] !== 255) holes += 1;
      r.skyHoles = holes; r.skySum = sum(s);
      // the lake's layer: clear in the sky, solid from the water down
      let clear = 0; for (let x = BX + 20; x < W; x += 1) if (f[(4 * W + x) * 4 + 3] === 0) clear += 1;
      r.clearTop = clear / (W - BX - 20);
      let open = 0; for (let y = FS; y < H; y += 1) for (let x = 0; x < W; x += 1) if (f[(y * W + x) * 4 + 3] !== 255) open += 1;
      r.openBelow = open;
      // the far shore: something stands above the water in most columns
      let land = 0; for (let x = BX + 10; x < W; x += 1) { let on = false; for (let y = FS - 12; y < FS; y += 1) if (f[(y * W + x) * 4 + 3] === 255) { on = true; break; } if (on) land += 1; }
      r.farLand = land / (W - BX - 10);
      // the bank: solid ground under the buddies' feet, and something tall at the picture's edge
      r.bank = f[((FS + 8) * W + Math.round(BX / 2)) * 4 + 3] === 255;
      let tall = 0; for (let y = 0; y < FS - 20; y += 1) for (let x = 0; x < BX; x += 1) if (f[(y * W + x) * 4 + 3] === 255) tall += 1;
      r.frame = tall;
      r.clouds = g.clouds.length; r.fieldSum = sum(f);
      // December
      const w = make(map, { day: '2026-12-10' });
      r.cold = !!SPOTS[map].cold; r.snowy = !!w.snowy; r.winterDiffers = sum(px(w.field)) !== r.fieldSum;
      out.maps[map] = r;
    }

    // the clouds drift: the same game, drawn a while apart, shows a different sky and the same bed
    {
      const g = make('bg-meadow'); const Z = g.Z;
      const c = document.createElement('canvas'); c.width = g.fieldW * Z; c.height = g.fieldH * Z; const x = c.getContext('2d');
      g.draw(x); const a = x.getImageData(0, 0, c.width, 60).data;
      g.t += 20; g.draw(x); const b = x.getImageData(0, 0, c.width, 60).data;
      let moved = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) moved += 1;
      out.cloudsMoved = moved;
    }

    // the boat: the sky moves slower than the lake; and nothing throws at any rod
    out.draws = [];
    for (const rod of [1, 2, 3]) for (const boat of [false, true]) for (const map of ['bg-meadow', 'bg-fjord', 'bg-space']) {
      const g = make(map, { rod, boat, day: map === 'bg-fjord' ? '2026-12-10' : '2026-07-15' }); const Z = g.Z;
      const c = document.createElement('canvas'); c.width = g.fieldW * Z; c.height = g.fieldH * Z;
      for (let i = 0; i < 20; i += 1) { g.step(1 / 30); g.draw(c.getContext('2d')); }
      const d = px(c); let blank = 0; for (let i = 3; i < d.length; i += 4) if (d[i] !== 255) blank += 1;
      out.draws.push({ map, rod, boat, blank, skyWide: g.sky.width >= g.fieldW * Z + Math.round(g.camMax * Z * PAR) });
    }

    // the secret in the bank: where it lies differs between a lake with it and the same lake
    // painted without (the look's secret taken out), so the test finds it without knowing it
    const secretBox = (map, o) => {
      const look = LOOKS[SPOTS[map].far]; const keep = look.secret;
      const g = make(map, o); const withIt = px(g.field);
      look.secret = undefined; const g2 = make(map, o); const without = px(g2.field); look.secret = keep;
      const W = g.field.width; let y0 = 1e9; let y1 = -1; const xs = []; const ys = [];
      for (let i = 0; i < withIt.length; i += 4) if (withIt[i] !== without[i] || withIt[i + 1] !== without[i + 1] || withIt[i + 2] !== without[i + 2]) { const p = i / 4; const x = p % W; const y = (p - x) / W; xs.push(x); ys.push(y); if (y < y0) y0 = y; if (y > y1) y1 = y; }
      xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
      const Z = g.Z; const k = g.zoom * Z;
      // its middle: the median, since the mole's tunnel runs a long way off to the left
      return { n: xs.length, y0, y1, mid: [xs[xs.length >> 1], ys[ys.length >> 1]], left: g.boat ? g.camMin * Z : 0, viewW: g.fieldW * Z, H: g.field.height, FS: g.surface * Z, hud: g.boat ? [g.camMin * Z + 58 * k, (g.vH - 44) * k] : null };
    };
    out.secrets = [];
    for (const map of Object.keys(SPOTS)) for (const o of [{ rod: 1 }, { rod: 3 }, { rod: 1, boat: true }, { rod: 2, boat: true }, { rod: 3, boat: true }]) out.secrets.push({ map, ...o, ...secretBox(map, o) });
    return out;
  });

  assert.equal(res.PAR > 0 && res.PAR < 1, true, 'the sky moves slower than the lake');
  const kinds = new Set(); const skies = new Set(); const fields = new Set();
  for (const [map, r] of Object.entries(res.maps)) {
    assert.ok(res.looks.includes(r.far), `${map}: a look for "${r.far}"`);
    assert.deepEqual(r.size.slice(0, 2), r.size.slice(2), `${map}: the lake's layer is the whole lake`);
    assert.deepEqual(r.sky.slice(0, 2), r.sky.slice(2), `${map}: the sky is as wide as the view and its drift`);
    assert.equal(r.skyHoles, 0, `${map}: the sky has no holes`);
    assert.ok(r.clearTop > 0.5, `${map}: the sky shows through the lake's layer (${r.clearTop.toFixed(2)})`);
    assert.equal(r.openBelow, 0, `${map}: solid from the water down`);
    assert.ok(r.farLand > (r.far === 'sea' ? 0.02 : 0.2), `${map}: land across the water (${r.farLand.toFixed(2)})`);
    assert.ok(r.bank, `${map}: a bank under the buddies`);
    assert.ok(r.frame > 150, `${map}: something tall at the picture's edge (${r.frame})`);
    if (!['moon', 'spires'].includes(r.far)) assert.ok(r.clouds >= 3, `${map}: clouds (${r.clouds})`);
    assert.equal(r.snowy, r.cold, `${map}: snow in December only on the cold lakes`);
    assert.equal(r.winterDiffers, r.cold, `${map}: December ${r.cold ? 'changes' : 'does not change'} the picture`);
    kinds.add(r.far); skies.add(r.skySum); fields.add(r.fieldSum);
  }
  const n = Object.keys(res.maps).length;
  assert.equal(kinds.size, n, 'every lake has a look of its own');
  assert.equal(skies.size, n, 'every lake has its own sky');
  assert.equal(fields.size, n, 'every lake has its own shore and bank');
  assert.ok(res.cloudsMoved > 200, `the clouds drift (${res.cloudsMoved} pixels changed)`);
  for (const d of res.draws) {
    assert.equal(d.blank, 0, `${d.map} rod ${d.rod}${d.boat ? ' with the boat' : ''}: the whole view is painted`);
    assert.ok(d.skyWide, `${d.map} rod ${d.rod}: the sky reaches as far as the boat rows`);
  }
  for (const s of res.secrets) {
    const who = `${s.map} rod ${s.rod}${s.boat ? ' with the boat' : ''}`;
    assert.ok(s.n > 40, `${who}: something is hidden in the bank (${s.n} pixels)`);
    assert.ok(s.y0 > s.FS && s.y1 < s.H, `${who}: it lies under the ground`);
    // on screen when the view is at the shore
    const [cx, cy] = s.mid;
    assert.ok(cx >= s.left + 8 && cx < s.left + s.viewW, `${who}: it shows from the shore (x ${cx}, the view starts at ${s.left})`);
    if (s.hud) assert.ok(cx > s.hud[0] || cy < s.hud[1], `${who}: clear of the row buttons`);
  }
  assert.deepEqual(errors, []);
  console.log(`lakes test passed (${n} lakes)`);
} finally {
  await browser.close();
  site.close();
}
