// Browser test: the pictures of the visitor games' fields (js/fieldart.js, js/fieldground.js):
// keepy-uppy, hockey, football and tag on every map.
//   - every game paints its whole view on every map (nothing left clear), in fine pixels
//   - behind every field there is a sky with no holes, wide enough for where the view goes,
//     and something stands along the field's far edge with the sky showing above it
//   - every map has a sky and a ground of its own, and where a sky has clouds they drift
//   - hockey: the whole view is painted at both ends of the rink
//   - tag: its ground joins itself left to right without a seam, the far edge comes back
//     mirrored after its end, and a game played over several levels paints every frame whole
// Run: node test/smoke/fields.mjs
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
    const { Play } = await import('./js/play.js');
    const { Hockey } = await import('./js/hockey.js');
    const { Football } = await import('./js/football.js');
    const { FZ, PAR, paintGround, drawFrontLoop } = await import('./js/fieldart.js');
    const { FIELD_LOOKS } = await import('./js/fieldlooks.js');
    const GAMES = { soccer: Play, tag: Play, hockey: Hockey, football: Football };
    const who = (name, species) => ({ name, buddy: { species, outfit: {} }, gear: { soccer: 1, hockey: 1, football: 1, shoes: 1 } });
    const make = (kind, map, o = {}) => new GAMES[kind]({ W: o.W || 213, H: o.H || 133, kind, map, seed: 11, kid: who('Ava', 'fox'), visitor: who('Bear', 'bear') });
    const px = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const sum = (d) => { let h = 0; for (let i = 0; i < d.length; i += 97) h = (h * 31 + d[i]) | 0; return h; };
    const view = (g) => { const c = document.createElement('canvas'); c.width = g.W * g.Z; c.height = g.H * g.Z; return c; };
    const blank = (c) => { const d = px(c); let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] !== 255) n += 1; return n; };
    const shot = (g) => { const c = view(g); g.draw(c.getContext('2d')); return c; };
    const out = { FZ, PAR, maps: {}, tag: {} };

    for (const map of Object.keys(FIELD_LOOKS)) {
      const r = { games: {} };
      for (const kind of Object.keys(GAMES)) {
        const g = make(kind, map); const b = g.back; const c = shot(g);
        const s = px(b.sky); let holes = 0; for (let i = 3; i < s.length; i += 4) if (s[i] !== 255) holes += 1;
        // the far edge: clear along its top row in most columns, and something on its bottom row
        const f = px(b.front); const FW = b.front.width; const FS = b.front.height;
        let clear = 0; let stands = 0;
        for (let x = 0; x < FW; x += 1) { if (f[(2 * FW + x) * 4 + 3] === 0) clear += 1; if (f[((FS - 1) * FW + x) * 4 + 3] === 255) stands += 1; }
        r.games[kind] = { Z: g.Z, blank: blank(c), holes, sky: [b.sky.width, b.VW + Math.round(b.reach * FZ * PAR)], strip: [FW, (b.VW + b.reach * FZ)], clear: clear / FW, stands: stands / FW, clouds: b.clouds.length };
        if (kind === 'soccer') {
          r.skySum = sum(s);
          // the ground: the lower half of the view
          const x = c.getContext('2d'); r.groundSum = sum(x.getImageData(0, c.height / 2, c.width, c.height / 2).data);
          // the clouds drift: the sky's rows a while later
          const a = x.getImageData(0, 0, c.width, b.FS).data; g.t += 20; g.draw(x); const z = x.getImageData(0, 0, c.width, b.FS).data;
          let moved = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== z[i] || a[i + 1] !== z[i + 1] || a[i + 2] !== z[i + 2]) moved += 1;
          r.moved = moved;
        }
        if (kind === 'hockey') {
          // the far end of the rink
          g.camX = g.RW - g.W; const far = shot(g);
          r.rinkFar = { cam: g.camX, blank: blank(far) };
        }
      }
      // tag's ground joins itself: its last column next to its first is about as alike as any
      // two neighbours inside it (where the ground has stripes or stones: no rougher than the
      // roughest two, a stripe's or a stone's edge)
      {
        const c = paintGround(map, 213, 103, { loop: true, calm: true }); const d = px(c); const W = c.width; const H = c.height;
        const rough = (x0, x1) => { let n = 0; for (let y = 8; y < H; y += 1) { const a = (y * W + x0) * 4; const z = (y * W + x1) * 4; n += Math.abs(d[a] - d[z]) + Math.abs(d[a + 1] - d[z + 1]) + Math.abs(d[a + 2] - d[z + 2]); } return n / (H - 8); };
        const all = []; for (let x = 0; x < W - 1; x += 1) all.push(rough(x, x + 1));
        all.sort((a, z) => a - z);
        r.seam = [rough(W - 1, 0), ['mown', 'candy', 'cobbles'].includes(FIELD_LOOKS[map].tex) ? all[all.length - 1] : 1.5 * all[all.length >> 1]];
      }
      // tag's far edge half a screen before its end: the second half of the view is the first, mirrored
      {
        const g = make('tag', map); const b = g.back; const c = document.createElement('canvas'); c.width = b.VW; c.height = b.FS; const x = c.getContext('2d');
        const live = b.live; b.live = {}; drawFrontLoop(x, b, 0, (b.front.width - b.VW / 2) / FZ); b.live = live;
        const d = px(c); let same = 0; let n = 0;
        for (let y = 0; y < c.height; y += 1) for (let i = 0; i < c.width / 2; i += 1) { const a = (y * c.width + i) * 4; const z = (y * c.width + (c.width - 1 - i)) * 4; n += 1; if (d[a] === d[z] && d[a + 1] === d[z + 1] && d[a + 2] === d[z + 2] && d[a + 3] === d[z + 3]) same += 1; }
        r.mirror = same / n;
      }
      out.maps[map] = r;
    }

    // a game of tag over a few levels, every few frames drawn; then far along, past where the far edge turns
    for (const map of ['bg-meadow', 'bg-sunset', 'bg-galaxy']) {
      const g = make('tag', map); const c = view(g); const x = c.getContext('2d');
      g.tap(g.vis.x, g.vis.y - 10);
      let worst = 0; let frames = 0;
      for (let i = 0; i < 30 * 30; i += 1) {
        if (i % 20 === 0 && g.phase === 'play') { const b = g.bounds; g.tap(b.x0 - g.camX + ((i * 37) % (b.x1 - b.x0)), b.y0 + ((i * 53) % (b.y1 - b.y0))); }
        if (g.phase !== 'play' && g.phase !== 'ready') { g.t += 2; g.tap(g.vis.x - g.camX, g.vis.y - 10); }
        g.step(1 / 30);
        if (i % 7 === 0) { x.clearRect(0, 0, c.width, c.height); g.draw(x); worst = Math.max(worst, blank(c)); frames += 1; }
      }
      const r = { level: g.level, cam: g.camX / g.W, worst, frames, far: [] };
      for (const at of [5.5, 6, 6.3, 12.2, 31.7]) { g.camX = at * g.W; x.clearRect(0, 0, c.width, c.height); g.draw(x); r.far.push(blank(c)); }
      out.tag[map] = r;
    }
    // a phone's field
    out.phone = ['soccer', 'tag', 'hockey', 'football'].map((kind) => { const g = make(kind, 'bg-fjord', { W: 137, H: 158 }); return blank(shot(g)); });
    // hockey: the hardest shot stays in the net it went into, at a slow tablet's frame rate too
    out.puck = [1, -1].flatMap((dir) => [30, 60].map((fps) => {
      const g = make('hockey', 'bg-fjord'); g.phase = 'play'; g.left = 60; g.dropAt = -9; for (const p of [g.kid, g.vis]) { p.x = p.tx = g.cx; p.y = p.ty = g.bounds.y0; p.noPick = 1e9; }
      const line = dir > 0 ? g.goalR : g.goalL;
      Object.assign(g.puck, { x: line - dir * 10, y: g.cy, vx: dir * 300, vy: 0, owner: null });
      for (let i = 0; i < fps; i += 1) g.stepPuck(1 / fps);
      return [g.goals.kid + g.goals.vis, Math.round(Math.abs(g.puck.x - line)) <= 5];
    }));
    // floating words stay on the screen, both sides (a long name is written smaller)
    const { keepIn } = await import('./js/meter.js');
    const x = document.createElement('canvas').getContext('2d'); x.textAlign = 'center';
    out.words = ['Huff puff!', 'New fan: Hermit crab!', 'New fan: Black-tailed jackrabbit!'].flatMap((t) => [10, 400].map((at) => { const [mx, px] = keepIn(x, t, at, 38, 411); x.font = `${Math.round(px)}px "Jersey 10", monospace`; const w = x.measureText(t).width / 2; return mx - w >= 0 && mx + w <= 411; }));
    return out;
  });

  assert.equal(res.FZ, 2, 'two fine pixels to a game pixel');
  const skies = new Set(); const grounds = new Set();
  for (const [map, r] of Object.entries(res.maps)) {
    for (const [kind, k] of Object.entries(r.games)) {
      const who = `${kind} on ${map}`;
      assert.equal(k.Z, res.FZ, `${who}: painted in fine pixels`);
      assert.equal(k.blank, 0, `${who}: the whole view is painted`);
      assert.equal(k.holes, 0, `${who}: the sky has no holes`);
      assert.ok(k.sky[0] >= k.sky[1], `${who}: the sky reaches as far as the view goes (${k.sky})`);
      assert.ok(k.strip[0] >= k.strip[1], `${who}: the far edge is as long as the field (${k.strip})`);
      assert.ok(k.clear > 0.4, `${who}: the sky shows over the far edge (${k.clear.toFixed(2)})`);
      assert.ok(k.stands > 0.5, `${who}: something stands along the far edge (${k.stands.toFixed(2)})`);
    }
    assert.equal(r.rinkFar.blank, 0, `hockey on ${map}: the whole view is painted at the rink's far end (view at ${r.rinkFar.cam})`);
    if (r.games.soccer.clouds) assert.ok(r.moved > 40, `${map}: what is in the sky drifts (${r.moved} pixels changed)`);
    assert.ok(r.seam[0] <= r.seam[1], `${map}: tag's ground joins itself without a seam (${r.seam.map((v) => v.toFixed(1))})`);
    assert.ok(r.mirror > 0.999, `${map}: tag's far edge comes back mirrored (${r.mirror.toFixed(4)})`);
    skies.add(r.skySum); grounds.add(r.groundSum);
  }
  const n = Object.keys(res.maps).length;
  assert.equal(skies.size, n, 'every map has its own sky');
  assert.equal(grounds.size, n, 'every map has its own ground');
  for (const [map, r] of Object.entries(res.tag)) {
    assert.ok(r.level >= 3 && r.cam >= 2, `tag on ${map}: the game went on over levels (level ${r.level}, view at ${r.cam.toFixed(1)} screens)`);
    assert.equal(r.worst, 0, `tag on ${map}: every frame painted whole (${r.frames} frames)`);
    assert.deepEqual(r.far, [0, 0, 0, 0, 0], `tag on ${map}: painted whole far along the field`);
  }
  assert.deepEqual(res.phone, [0, 0, 0, 0], 'a phone: the whole view is painted in every game');
  assert.deepEqual(res.puck, Array(4).fill([1, true]), 'hockey: a goal stays in the net');
  assert.ok(res.words.every(Boolean), `floating words stay on the screen: ${res.words}`);
  assert.deepEqual(errors, []);
  console.log(`fields test passed (${n} maps, 4 games)`);
} finally {
  await browser.close();
  site.close();
}
