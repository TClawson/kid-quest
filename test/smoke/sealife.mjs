// Browser test: Under the Sea's reef fish and shark (js/sealife.js), and the beach's crabs.
// The fish are the fishing game's pictures at map size: they are drawn in many shades (not one
// flat color), small ones in schools, by day and in the night's colors; the shark's fish takes
// fright with a "!!". Run: node test/smoke/sealife.mjs [outDir]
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
  await page.clock.runFor(500);
  return { ctx, page };
}
const about = (page) => page.evaluate(() => document.querySelector('section.village').mapLife.about());
/** Lets the village run until `ready(about)` holds (at most `ms` of its time), and says who is about then. */
async function until(page, ready, ms) {
  for (let t = 0; ; t += 400) {
    const a = await about(page);
    if (ready(a) || t >= ms) return a;
    await page.clock.runFor(400);
  }
}
/** What the critters' canvas holds: how many pixels are drawn and in how many colors, and the colors of a box. */
const drawn = (page, box) => page.evaluate((b) => {
  const c = document.querySelector('section.village .v-life');
  const g = c.getContext('2d');
  const [x, y, w, h] = b || [0, 0, c.width, c.height];
  const d = g.getImageData(Math.max(0, Math.floor(x)), Math.max(0, Math.floor(y)), Math.ceil(w), Math.ceil(h)).data;
  const colors = new Set(); let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { n += 1; colors.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); }
  return { n, colors: [...colors] };
}, box);
const shot = async (page, name) => { if (out) await page.screenshot({ path: `${out}/${name}.png`, clip: await page.locator('.village-view').boundingBox() }); };

// ---------- the reef by day ----------
{
  const { ctx, page } = await village('bg-ocean');
  // fish swim through the part of the sea on the kid's screen: wait for a few that are on it
  const seen = await page.evaluate(() => { const r = document.querySelector('section.village .v-life').getBoundingClientRect(); const z = r.width / 448; return [-r.x / z, (innerWidth - r.x) / z]; });
  const inSea = (f) => f.x > seen[0] + 4 && f.x + f.len < seen[1] - 4;
  const a = await until(page, (s) => s.fish.filter(inSea).length >= 4, 60000);
  const fish = a.fish.filter(inSea);
  assert.ok(fish.length >= 4, `fish have come by (${a.fish.length} about)`);
  const all = await drawn(page);
  assert.ok(all.n > 60, `the fish are drawn (${all.n} pixels)`);
  assert.ok(all.colors.length >= 8, `in shades, not one flat color each (${all.colors.length} colors)`);
  // one fish, in its own box: a body, an eye, a dark outline
  const f = fish[0];
  const one = await drawn(page, [f.x - 1, f.y - 3, f.len + 6, 16]);
  assert.ok(one.n >= 12 && one.colors.length >= 4, `a ${f.kind} of ${f.len} is drawn with shading (${one.n} pixels, ${one.colors.length} colors)`);
  await shot(page, 'sea-day');
  // the shark and its fish: the fish takes fright (a yellow "!!" over it), the shark snaps, both go
  // (a chase may be on already: watch one from its start)
  let s = await until(page, (x) => !x.shark, 60000);
  s = await until(page, (x) => x.shark, 60000);
  assert.ok(s.shark, 'the shark comes');
  s = await until(page, (x) => x.fish.some((k) => k.scared), 40000);
  let prey = s.fish.find((k) => k.scared);
  assert.ok(prey, 'its fish takes fright');
  assert.ok(inSea(prey), `where the kid can see it (x ${Math.round(prey.x)}, the screen shows ${seen.map(Math.round).join(' to ')})`);
  // the "!!" blinks: it is there on one of the next few frames
  let eek = false;
  for (let i = 0; i < 8 && !eek; i += 1) {
    eek = (await drawn(page, [prey.x - 6, prey.y - 16, prey.len + 14, 16])).colors.includes(0xffe066);
    if (!eek) { await page.clock.runFor(80); prey = (await about(page)).fish.find((k) => k.scared) || prey; }
  }
  assert.ok(eek, 'a "!!" over the fish');
  await shot(page, 'sea-shark');
  s = await until(page, (x) => !x.shark, 60000);
  assert.equal(s.shark, null, 'the shark swims off');
  await ctx.close();
}

// ---------- the reef by night: the same fish in the night's colors ----------
{
  const { ctx, page } = await village('bg-ocean', { night: 'night', time: '21:30' });
  const a = await until(page, (s) => s.fish.some((f) => f.x > 100 && f.x < 330), 60000);
  assert.ok(a.fish.length > 0, 'fish at night');
  const all = await drawn(page);
  assert.ok(all.n > 20 && all.colors.length >= 4, `drawn at night too (${all.n} pixels, ${all.colors.length} colors)`);
  await shot(page, 'sea-night');
  await ctx.close();
}

// ---------- the beach's crabs: half a buddy wide, with a shell in three shades ----------
{
  const { ctx, page } = await village('bg-sunset');
  const at = await page.evaluate(() => document.querySelector('section.village').mapLife.where());
  const crab = await drawn(page, [at.x - 8, at.y - 6, 16, 12]);
  assert.ok(crab.n >= 30 && crab.n <= 90, `a crab is a small thing (${crab.n} pixels)`);
  assert.ok(crab.colors.length >= 5, `shell light, shell, shade, its dark edge and its eyes (${crab.colors.length} colors)`);
  assert.ok(crab.colors.includes(0xffffff), 'white eyes');
  await shot(page, 'beach-crabs');
  await ctx.close();
}

console.log('sealife test passed');
await browser.close(); site.close();
