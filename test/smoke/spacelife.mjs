// Browser test: Moon Base's aliens and rocket (js/spacelife.js), Golden Galaxy's saucer
// (js/galaxylife.js) and Volcano Island's tiki folk and eruption (js/volcanolife.js). They are
// painted pictures in many shades (not letter sprites in a few flat colors): the rocket lands on
// its pad and blasts off in a roll of smoke, the saucer stops with its beam down, the volcano blows
// and the villagers panic. By night the flame, the porthole, the pad's lights, the saucer's lights
// and beam, the lava and the crater keep their own light (drawn over the night's colors).
// Run: node test/smoke/spacelife.mjs [outDir]
import { chromium } from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, addDays, fallbackHash } from '../../js/logic.js';
import { openKid } from '../helpers/open-kid.mjs';

const out = process.argv[2];
if (out) fs.mkdirSync(out, { recursive: true });
const day = '2026-07-15';
function family(theme) {
  const s = emptyState();
  s.settings.pinHash = fallbackHash('kidquest:1234');
  s.settings.sound = false;
  s.settings.questView = 'village';
  s.kids.push({ id: 'kid_ava', name: 'Ava', color: '#ff6b6b', tasks: defaultTasks(), startDate: addDays(day, -60), seenUnlocks: [], seenMoves: [], owned: [], spent: 0, buddy: { species: 'fox', outfit: { background: theme } } });
  return s;
}
const site = await serve('.');
const browser = await chromium.launch();

/** A kid's village on `theme`, the clock in our hands and chance from a fixed seed. */
async function village(theme, { night = 'day', time = '10:30' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 1280 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => { let a = 12345; Math.random = () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { console.log('ERR', theme, e.message); process.exitCode = 1; });
  await page.clock.install({ time: new Date(`${day}T${time}:00`) });
  await page.goto(site.url);
  await page.evaluate(([st, n]) => { localStorage.setItem('kidquest.v1', JSON.stringify(st)); localStorage.setItem('kidquest.night', n); }, [family(theme), night]);
  await page.reload();
  await openKid(page, '[data-action="open-kid"][data-id="kid_ava"]');
  await page.clock.runFor(1000);
  while (await page.locator('#modal:not([hidden])').count()) { await page.click('#modal [data-action="modal-close"]'); await page.clock.runFor(400); }
  await page.locator('.village').scrollIntoViewIfNeeded();
  return { ctx, page };
}
const about = (page) => page.evaluate(() => document.querySelector('section.village').mapLife.about());
/** Lets the village run until `ready(about)` holds (at most `ms` of its time, `step` ms at a time), and says who is about then. */
async function until(page, ready, ms, step = 160) {
  for (let t = 0; ; t += step) {
    const a = await about(page);
    if (ready(a) || t >= ms) return a;
    await page.clock.runFor(step);
  }
}
/** What the critters' canvas holds in a box (map pixels): solid pixels and their colors, and how many are see-through light. */
const drawn = (page, box) => page.evaluate((b) => {
  const c = document.querySelector('section.village .v-life');
  const g = c.getContext('2d');
  const [x, y, w, h] = b || [0, 0, c.width, c.height];
  const x0 = Math.max(0, Math.floor(x)); const y0 = Math.max(0, Math.floor(y));
  const d = g.getImageData(x0, y0, Math.max(1, Math.min(c.width - x0, Math.ceil(w))), Math.max(1, Math.min(c.height - y0, Math.ceil(h)))).data;
  const colors = new Set(); let n = 0; let soft = 0; let softA = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] > 200) { n += 1; colors.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); } else if (d[i + 3] > 0 && d[i] > 200 && d[i + 1] > 180) { soft += 1; softA += d[i + 3]; }
  }
  return { n, soft, a: soft ? softA / soft : 0, colors: [...colors] };
}, box);
const shot = async (page, name) => { if (out) await page.screenshot({ path: `${out}/${name}.png`, clip: await page.locator('.village-view').boundingBox() }); };
const FIRE = [0xfffbe6, 0xffe066, 0xffa94d, 0xff6b2a, 0xe2402a];
const CABIN = [0xc8782a, 0xf2b24a, 0xffd97a, 0xfff2c0];
const PAD_ON = 0xff5a5a;
const LIGHTS = [0xff6b6b, 0x69db7c, 0x74c0fc];
const LAVA = [0xfffbe6, 0xffe066, 0xffa94d, 0xf06a2a, 0xff922b, 0xf0582a, 0xe8492a, 0xc9302a];
const has = (d, list) => list.filter((c) => d.colors.includes(c)).length;

// ---------- Moon Base by day: the aliens, a rocket's visit ----------
{
  const { ctx, page } = await village('bg-space');
  let a = await about(page);
  assert.ok(a.aliens.length >= 4, `${a.aliens.length} aliens`);
  for (const al of a.aliens.slice(0, 3)) {
    const d = await drawn(page, [al.foot.x - 7, al.y - 2, 15, al.h + 3]);
    assert.ok(d.n > 90, `an alien is drawn (${d.n} pixels)`);
    assert.ok(d.colors.length >= 10, `in shades: skin, eyes, suit, boots (${d.colors.length} colors)`);
  }
  const pad = await drawn(page, [a.pad.x, a.pad.y, a.pad.w, a.pad.h]);
  assert.ok(pad.n > 250 && pad.colors.length >= 8, `the landing pad, a steel plate with a striped side (${pad.n} pixels, ${pad.colors.length} colors)`);
  a = await until(page, (s) => s.rocket.phase === 'parked', 30000);
  assert.equal(a.rocket.phase, 'parked', 'the rocket lands');
  const r = a.rocket;
  assert.equal(r.y + r.h - 1, 105, 'on its pad');
  const rk = await drawn(page, [r.x, r.y, r.w, r.h - 6]);
  assert.ok(rk.n > 330, `a rocket (${rk.n} pixels)`);
  assert.ok(rk.colors.length >= 18, `nose cone, hull, porthole, brass, fins in shades (${rk.colors.length} colors)`);
  assert.ok(rk.colors.includes(0x2e74c4), 'blue glass in its porthole by day');
  await shot(page, 'space-parked');
  a = await until(page, (s) => s.rocket.phase === 'launch' && s.smoke >= 8, 12000, 80);
  assert.ok(a.smoke >= 8, 'it blasts off in a roll of smoke');
  const fl = await drawn(page, [a.rocket.x, a.rocket.y + a.rocket.h - 1, a.rocket.w, 18]);
  assert.ok(has(fl, FIRE) >= 3, 'its flame, white hot to red');
  const sm = await drawn(page, [a.pad.x - 20, a.pad.y - 10, a.pad.w + 40, a.pad.h + 14]);
  assert.ok(sm.colors.length >= 12, `the smoke in soft shades over the pad (${sm.colors.length} colors)`);
  await shot(page, 'space-launch');
  a = await until(page, (s) => s.rocket.phase === 'away' && s.smoke === 0, 12000);
  assert.ok(a.rocket.phase === 'away' && a.smoke === 0, 'gone, and the smoke thins away');
  await ctx.close();
}

// ---------- Moon Base by night: the flame, the porthole and the pad's lights keep their light ----------
{
  const { ctx, page } = await village('bg-space', { night: 'night', time: '21:30' });
  let a = await until(page, (s) => s.rocket.phase === 'landing' && s.rocket.y > 20, 30000, 80);
  assert.equal(a.rocket.phase, 'landing', 'a rocket comes down at night');
  const fl = await drawn(page, [a.rocket.x, a.rocket.y + a.rocket.h - 1, a.rocket.w, 14]);
  assert.ok(has(fl, FIRE) >= 2, 'its flame keeps its own colors over the night\'s');
  a = await until(page, (s) => s.rocket.phase === 'parked', 20000);
  const rk = await drawn(page, [a.rocket.x, a.rocket.y, a.rocket.w, a.rocket.h]);
  assert.ok(rk.n > 400 && rk.colors.length >= 10, `the rocket is drawn at night (${rk.n} pixels, ${rk.colors.length} colors)`);
  assert.ok(has(rk, CABIN) >= 3, 'the cabin light glows warm in its porthole');
  let lit = false;
  for (let i = 0; i < 8 && !lit; i += 1) { lit = (await drawn(page, [a.pad.x, a.pad.y, a.pad.w, a.pad.h])).colors.includes(PAD_ON); if (!lit) await page.clock.runFor(80); }
  assert.ok(lit, 'the pad\'s lights blink red in the dark');
  await shot(page, 'space-night');
  await ctx.close();
}

// ---------- Golden Galaxy, day and night: the saucer stops and shines its beam down ----------
for (const night of ['day', 'night']) {
  const { ctx, page } = await village('bg-galaxy', night === 'night' ? { night, time: '21:30' } : {});
  let a = await until(page, (s) => s.saucer?.phase === 'in', 20000, 80);
  const s0 = a.saucer;
  assert.ok(s0, 'a saucer comes');
  a = await until(page, (s) => s.saucer?.phase === 'wave', 14000, 80);
  const s = a.saucer;
  assert.ok(s?.beam, 'it stops with its beam down');
  const sc = await drawn(page, [s.x, s.y - 1, s.w, s.h + 2]);
  assert.ok(sc.n > 250, `the saucer is drawn (${sc.n} pixels)`);
  if (night === 'day') assert.ok(sc.colors.length >= 14, `gold hull, glass dome and the alien in shades (${sc.colors.length} colors)`);
  assert.ok(has(sc, LIGHTS) >= 2, 'its running lights shine');
  // the beam: soft light, more of it near the saucer than near the ground, more in the middle than at the sides
  const top = await drawn(page, [s.x + 8, s.y + s.h, s.w - 16, 6]);
  const low = await drawn(page, [s.x + 4, s.y + s.h + 13, s.w - 8, 5]);
  const side = await drawn(page, [s.x + 2, s.y + s.h + 13, 4, 5]);
  assert.ok(top.soft > 25, `a beam of soft light under it (${top.soft})`);
  assert.ok(low.soft > 20 && low.a < top.a * 0.8, `fading toward the ground (${low.a.toFixed(0)} against ${top.a.toFixed(0)})`);
  assert.ok(side.a < low.a, `and toward its sides (${side.a.toFixed(0)})`);
  let peace = false;
  for (let i = 0; i < 6 && !peace; i += 1) { peace = (await about(page)).saucer?.peace; if (!peace) await page.clock.runFor(80); }
  assert.ok(peace, 'the alien flashes a peace sign');
  await shot(page, `galaxy-${night}`);
  await ctx.close();
}

// ---------- Volcano Island, day and night: an eruption, and the villagers panic ----------
for (const night of ['day', 'night']) {
  const { ctx, page } = await village('bg-volcano', night === 'night' ? { night, time: '21:30' } : {});
  let a = await about(page);
  if (night === 'day') {
    const k = a.tikis[0];
    const d = await drawn(page, [k.box.x - 1, k.box.y - 2, k.box.w + 2, k.box.h + 3]);
    assert.ok(d.n > 110 && d.colors.length >= 12, `a tiki villager in shades: mask, feathers, skin, grass skirt (${d.n} pixels, ${d.colors.length} colors)`);
  }
  a = await until(page, (s) => s.panic > 0 && s.blobs > 12 && s.smoke >= 4, 20000, 80);
  assert.ok(a.panic > 0 && a.blobs > 12, 'the volcano blows, lava flies');
  const c = a.crater;
  const burst = await drawn(page, [c.x - 50, c.y - 30, 100, 80]);
  assert.ok(has(burst, LAVA) >= 4, 'glowing lava, white hot to red');
  if (night === 'day') assert.ok(burst.colors.length >= 20, `smoke in soft greys and lava in many shades (${burst.colors.length} colors)`);
  const bang = await drawn(page, [0, 0, 448, 600]);
  assert.ok(bang.colors.includes(0xffe066) || bang.colors.includes(0xf5a000), '"!!" over the villagers');
  await shot(page, `volcano-${night}`);
  a = await until(page, (s) => s.panic === 0 && s.blobs === 0, 20000);
  assert.equal(a.panic, 0, 'and it calms down');
  await ctx.close();
}

console.log('spacelife test passed');
await browser.close(); site.close();
