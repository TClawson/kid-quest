// Browser test for the photo train's zoomers (js/phototrain.js, two a map in js/critters.js):
// - they never come as ordinary animals, the Wanted animal or a villager's request
// - a ride brings one only by its own plan (chance 0: none; chance 1: one, in ZOOMER_WINDOW),
//   and the game tells play-ui whether it came when the ride starts
// - on every map, a treat in the middle of the gap ahead stops it to eat, and a photo then is
//   perfect; a treat 20 px off: it zips past; a little off: it brakes and sniffs ("So close!")
// - a photo while it zips is never sharp, and the bell does not stop it
// No fixed waits on chance: each step runs the ride until the state is there, with a bound.
// Run: node test/smoke/zoomers.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../helpers/serve.mjs';

const site = await serve('.');
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(site.url);
  const r = await page.evaluate(async () => {
    const { PhotoTrain, TRAIN_MAPS, ZOOMER_WINDOW } = await import('./js/phototrain.js');
    const { CRITTERS, wantedOf } = await import('./js/critters.js');
    const { zoomerStep } = await import('./test/helpers/photobot.js');
    const out = { maps: {} };
    const zs = CRITTERS.filter((c) => c.rarity === 'zoomer');
    out.perMap = Object.fromEntries(TRAIN_MAPS.map((m) => [m, zs.filter((c) => c.map === m).length]));
    const kid = (tier) => ({ name: 'A', buddy: { species: 'fox', outfit: {} }, gear: { camera: tier } });
    const vis = { name: 'B', buddy: { species: 'bear', outfit: {} } };
    const ride = (o) => new PhotoTrain({ W: 213, H: 120, season: 'summer', day: '2026-07-14', seed: 21, onPhoto: () => 'new', kid: kid(o.tier || 1), visitor: vis, ...o });
    const run = (g, until, secs = 130, each = null) => { for (let i = 0; i < secs * 30 && g.phase === 'play'; i += 1) { if (until()) return true; each?.(); g.step(1 / 30); } return until(); };
    // never an ordinary animal, never Wanted
    let picked = 0; let wanted = 0;
    for (const map of TRAIN_MAPS) {
      const g = ride({ map, zoomer: { chance: () => 0 } });
      for (let i = 0; i < 1500; i += 1) if (g.pickCritter()?.rarity === 'zoomer') picked += 1;
      for (let d = 1; d <= 28; d += 1) if (zs.some((c) => c.id === wantedOf(`2026-02-${String(d).padStart(2, '0')}`, map, 'winter'))) wanted += 1;
    }
    out.picked = picked; out.wanted = wanted;
    // chance 0: no zoomer in a whole ride; chance 1: one, inside the window; told when the ride starts
    {
      const told = [];
      const g = ride({ map: 'bg-meadow', zoomer: { chance: () => 0, rolled: (m, came) => told.push([m, came]) } });
      g.tap(100, 60);
      out.none = !run(g, () => Boolean(g.zoomer)); out.toldNone = told;
      const told2 = [];
      const h = ride({ map: 'bg-meadow', zoomer: { chance: () => 1, rolled: (m, came) => told2.push([m, came]) } });
      h.tap(100, 60);
      run(h, () => Boolean(h.zoomer));
      out.cameAt = 110 - h.left; out.window = ZOOMER_WINDOW; out.told = told2; out.freeTreat = h.snacks;
      // a photo while it zips is never sharp
      run(h, () => h.zoomer?.state === 'zip' && h.zoomer.zoom.i >= 0 && h.t - h.zoomer.zoom.zt > 0.05);
      const k = h.zoomer; const [x, y] = h.where(k);
      h.snap({ x, y: y - 5, w: 48, h: 36, focus: 1, speed: 0, rel: 0, followed: null, lock: null });
      out.zipShot = h.roll.at(-1)?.critter === k.c.id ? h.roll.at(-1).quality : 'none';
      // the bell does not stop it
      run(h, () => h.zoomer?.state === 'sign');
      h.bellAt = -99; h.eye.x = h.where(h.zoomer)[0]; h.ring();
      let posed = false;
      run(h, () => !h.zoomer || h.zoomer.gone, 20, () => { if (h.zoomer?.state === 'pose') posed = true; });
      out.bellPosed = posed;
    }
    // every map: on target = perfect; 20 px off = zips past; 11 px off = so close (sniff)
    for (const map of TRAIN_MAPS) {
      const m = {};
      for (const [name, off] of [['hit', 0], ['miss', 20], ['close', 11]]) {
        const g = ride({ map, zoomer: { chance: () => 1 } });
        g.tap(100, 60);
        let posed = false; let sniffed = false;
        run(g, () => g.zoomer && g.zbot?.snapped, 130, () => { zoomerStep(g, { off }); if (g.zoomer?.state === 'pose') posed = true; if (g.zoomer?.state === 'sniff') sniffed = true; });
        if (name !== 'hit') run(g, () => !g.zoomer || g.zoomer.gone || posed, 25, () => { if (g.zoomer?.state === 'pose') posed = true; if (g.zoomer?.state === 'sniff') sniffed = true; });
        const shot = g.roll.find((s) => s.rarity === 'zoomer');
        m[name] = { tossed: Boolean(g.zbot?.tossed), posed, sniffed, q: shot?.quality || null, special: shot?.special || null };
      }
      out.maps[map] = m;
    }
    return out;
  });
  assert.deepEqual(errors, [], 'no page errors');
  for (const [m, n] of Object.entries(r.perMap)) assert.equal(n, 2, `${m} has two zoomers`);
  assert.equal(r.picked, 0, 'a zoomer never comes as an ordinary animal');
  assert.equal(r.wanted, 0, 'a zoomer is never the Wanted animal');
  assert.ok(r.none, 'chance 0: no zoomer');
  assert.deepEqual(r.toldNone, [['bg-meadow', false]]);
  assert.deepEqual(r.told, [['bg-meadow', true]]);
  assert.ok(r.cameAt >= r.window[0] && r.cameAt <= r.window[1] + 1, `it came at ${r.cameAt} s`);
  assert.equal(r.freeTreat, 4, 'it brings a free treat (3 snacks + 1)');
  assert.ok(r.zipShot !== 'good' && r.zipShot !== 'perfect', `a photo while it zips is never sharp (${r.zipShot})`);
  assert.equal(r.bellPosed, false, 'the bell does not stop it');
  for (const [map, m] of Object.entries(r.maps)) {
    assert.ok(m.hit.tossed && m.hit.posed, `${map}: a treat on the spot stops it`);
    assert.equal(m.hit.q, 'perfect', `${map}: and the photo is perfect`);
    assert.equal(m.hit.special, 'eat', `${map}: eating its treat`);
    assert.ok(m.miss.tossed && !m.miss.posed && !m.miss.q, `${map}: 20 px off, it zips past`);
    assert.ok(m.close.tossed && m.close.sniffed && !m.close.posed, `${map}: a little off, it brakes and sniffs, no photo`);
  }
  console.log('zoomers: ok');
} finally {
  await browser.close();
  site.close?.();
}
