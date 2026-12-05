// Browser test: the castle's dragon and knight (js/castlelife.js) and Rainbow Land's unicorn
// (js/rainbowlife.js). They are painted pictures in many shades (not letter sprites in a few flat
// colors): the dragon flies in, breathes fire short of the knight and is chased off; the unicorn
// gallops off in a trail of sparkles when poked. By night the fire and the sparkles give their own
// light, and so does the dragon's eye (drawn over the night's colors). Run: node test/smoke/castlelife.mjs [outDir]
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
/** What the critters' canvas holds in a box (map pixels): how many pixels are drawn, and their colors. */
const drawn = (page, box) => page.evaluate((b) => {
  const c = document.querySelector('section.village .v-life');
  const g = c.getContext('2d');
  const [x, y, w, h] = b || [0, 0, c.width, c.height];
  const x0 = Math.max(0, Math.floor(x)); const y0 = Math.max(0, Math.floor(y));
  const d = g.getImageData(x0, y0, Math.max(1, Math.min(c.width - x0, Math.ceil(w))), Math.max(1, Math.min(c.height - y0, Math.ceil(h)))).data;
  const colors = new Set(); let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { n += 1; colors.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); }
  return { n, colors: [...colors] };
}, box);
const shot = async (page, name) => { if (out) await page.screenshot({ path: `${out}/${name}.png`, clip: await page.locator('.village-view').boundingBox() }); };
const FIRE = [0xffd43b, 0xff922b, 0xf03e3e, 0xc92a2a, 0xfff9db, 0xffe066];
const MANES = [0xf783ac, 0xb197fc, 0x74c0fc, 0x8ce99a, 0xffd43b];

// ---------- the castle by day: the dragon's visit ----------
{
  const { ctx, page } = await village('bg-castle');
  let a = await about(page);
  const home = a.knight.home;
  assert.deepEqual([a.knight.x, a.knight.y], [home.x, home.y], 'the knight keeps watch at his post');
  const kn = await drawn(page, [home.x - 26, home.y - a.knight.h, 52, a.knight.h + 1]);
  assert.ok(kn.n > 400, `the knight on his horse is drawn (${kn.n} pixels)`);
  assert.ok(kn.colors.length >= 16, `in shades: coat, steel, plume, shield, lance (${kn.colors.length} colors)`);
  assert.ok(kn.colors.includes(0xffffff), 'a white charger');
  a = await until(page, (s) => s.dragon, 6000);
  assert.ok(a.dragon, 'the dragon comes a few seconds after the map opens');
  a = await until(page, (s) => s.dragon?.phase === 'fire' && s.flames > 20, 20000);
  assert.ok(a.flames > 20, 'it breathes fire');
  const d = a.dragon;
  const dr = await drawn(page, [d.x, d.y, d.w, d.h]);
  assert.ok(dr.n > 700, `a big dragon (${dr.n} pixels)`);
  assert.ok(dr.colors.length >= 20, `scales, belly plates, wings, horns in shades (${dr.colors.length} colors)`);
  // the fire runs from its mouth toward the knight and stops short of his horse
  const fire = await drawn(page, [d.mouth.x, d.mouth.y - 8, a.knight.x - 18 - d.mouth.x, 22]);
  assert.ok(fire.colors.some((c) => FIRE.includes(c)), 'fire between the dragon and the knight');
  const past = await drawn(page, [a.knight.x - 16, d.mouth.y - 8, 10, 22]);
  assert.ok(!past.colors.some((c) => FIRE.includes(c) && c !== 0xffd43b), 'none of it reaches him');
  await shot(page, 'castle-fire');
  // the charge: he lowers his lance and rides at it; it turns tail; he rides home
  a = await until(page, (s) => s.dragon?.phase === 'flee', 20000);
  assert.ok(a.knight.run && a.dragon.face === a.knight.dir, 'he charges and it flees the way he rides');
  await shot(page, 'castle-charge');
  a = await until(page, (s) => !s.dragon, 20000, 400);
  assert.equal(a.dragon, null, 'it flies off');
  a = await until(page, (s) => !s.knight.run && s.knight.x === home.x, 30000, 400);
  assert.equal(a.knight.x, home.x, 'and he rides back to his post');
  await ctx.close();
}

// ---------- the castle by night: the fire and the dragon's eye give their own light ----------
{
  const { ctx, page } = await village('bg-castle', { night: 'night', time: '21:30' });
  const inView = await until(page, (s) => s.dragon && s.dragon.x > 100 && s.dragon.phase === 'in', 26000);
  const e = inView.dragon;
  assert.ok((await drawn(page, [e.x, e.y, e.w, e.h])).colors.includes(0xf5b82e), 'its eye stays lit, warm yellow over the night\'s colors');
  const a = await until(page, (s) => s.dragon?.phase === 'fire' && s.flames > 20, 26000);
  assert.ok(a.flames > 20, 'fire at night');
  const d = a.dragon;
  const dr = await drawn(page, [d.x, d.y, d.w, d.h]);
  assert.ok(dr.n > 500 && dr.colors.length >= 10, `the dragon is drawn at night too (${dr.n} pixels, ${dr.colors.length} colors)`);
  const fire = await drawn(page, [d.mouth.x, d.mouth.y - 8, a.knight.x - 18 - d.mouth.x, 22]);
  assert.ok(fire.colors.some((c) => FIRE.includes(c)), 'the flames keep their own colors over the night\'s');
  await shot(page, 'castle-night');
  await ctx.close();
}

// ---------- Rainbow Land: the unicorn ----------
for (const night of ['day', 'night']) {
  const { ctx, page } = await village('bg-rainbow', night === 'night' ? { night, time: '21:30' } : {});
  await page.clock.runFor(500);
  let a = await about(page);
  const u = a.unicorn;
  const un = await drawn(page, [u.x, u.y, u.w, u.h]);
  assert.ok(un.n > 350, `the unicorn is drawn (${un.n} pixels)`);
  if (night === 'day') {
    assert.ok(un.colors.length >= 14, `coat, mane, horn and hooves in shades (${un.colors.length} colors)`);
    assert.ok(MANES.filter((c) => un.colors.includes(c)).length >= 3, 'a rainbow mane and tail');
    assert.ok(un.colors.includes(0xffffff), 'a white coat');
  }
  // a poke on its body: it gallops off, sparkles behind it
  const at = await page.evaluate(() => document.querySelector('section.village').mapLife.where());
  assert.ok(at.x > u.x && at.x < u.x + u.w && at.y > u.y && at.y < u.y + u.h, 'where() is on the unicorn');
  assert.ok(await page.evaluate(([x, y]) => document.querySelector('section.village').mapLife.poke(x, y), [at.x, at.y]), 'the poke lands');
  a = await until(page, (s) => s.sparkles >= 6, 3000, 80);
  assert.ok(a.unicorn.run > 0 && a.sparkles >= 6, 'off it gallops in a trail of sparkles');
  const sp = await drawn(page);
  assert.ok(MANES.some((c) => sp.colors.includes(c)), night === 'night' ? 'the sparkles shine by night' : 'rainbow sparkles');
  const b = a.unicorn;
  assert.ok(b.x >= 0 && b.x + b.w <= 448 && b.y >= 0, 'inside the map');
  await shot(page, `rainbow-${night}`);
  await ctx.close();
}

console.log('castlelife test passed');
await browser.close(); site.close();
