// Browser test: the rainforest's jaguar and toucan (js/jungleart.js, run by maplife.js jungleLife).
// The jaguar naps in its spot, sits up under a big leaf in the rain and stands to shake itself dry;
// the toucan swoops on the monkey's banana (its bill's banana lands where the monkey's was), flies
// off with it, drops it when poked (EEK) and flaps off cross. By night the jaguar is still drawn.
// Run: node test/smoke/junglelife.mjs [outDir]
import { chromium } from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, addDays, fallbackHash } from '../../js/logic.js';
import { openKid } from '../helpers/open-kid.mjs';

const out = process.argv[2];
if (out) fs.mkdirSync(out, { recursive: true });
const day = '2026-07-15';
function family() {
  const s = emptyState();
  s.settings.pinHash = fallbackHash('kidquest:1234');
  s.settings.sound = false;
  s.settings.questView = 'village';
  s.kids.push({ id: 'kid_ava', name: 'Ava', color: '#ff6b6b', tasks: defaultTasks(), startDate: addDays(day, -60), seenUnlocks: [], seenMoves: [], owned: [], spent: 0, buddy: { species: 'fox', outfit: { background: 'bg-rainforest' } } });
  return s;
}
const site = await serve('.');
const browser = await chromium.launch();

/** A kid's rainforest village, the clock in our hands and chance from a fixed seed. */
async function village({ night = 'day', time = '10:30' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 1280 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => { let a = 12345; Math.random = () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { console.log('ERR', e.message); process.exitCode = 1; });
  await page.clock.install({ time: new Date(`${day}T${time}:00`) });
  await page.goto(site.url);
  await page.evaluate(([st, n]) => { localStorage.setItem('kidquest.v1', JSON.stringify(st)); localStorage.setItem('kidquest.night', n); }, [family(), night]);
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
  const [x, y, w, h] = b;
  const x0 = Math.max(0, Math.floor(x)); const y0 = Math.max(0, Math.floor(y));
  const d = g.getImageData(x0, y0, Math.max(1, Math.min(c.width - x0, Math.ceil(w))), Math.max(1, Math.min(c.height - y0, Math.ceil(h)))).data;
  const colors = new Set(); let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { n += 1; colors.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); }
  return { n, colors: [...colors] };
}, box);
const box = (o, pad = 0) => [o.x - pad, o.y - pad, o.w + pad * 2, o.h + pad * 2];
const shot = async (page, name) => { if (out) await page.screenshot({ path: `${out}/${name}.png`, clip: await page.locator('.village-view').boundingBox() }); };
const COAT = 0xdc9c30; const ROSETTE = 0x3a2010; const CREAM = 0xf0d8ac;
const BILL = [0xffcc2e, 0xff8a1e]; const BIB = 0xfff2b0; const BANANA = 0xffe066;

// ---------- by day: the toucan and the monkey's banana, then the rain ----------
{
  const { ctx, page } = await village();
  let a = await about(page);
  assert.equal(a.jaguar.mode, 'nap', 'the jaguar naps in its spot');
  assert.ok(a.jaguar.w >= 34 && a.jaguar.h === 12, `lying down, a big cat's length (${a.jaguar.w} x ${a.jaguar.h})`);
  const jg = await drawn(page, box(a.jaguar));
  assert.ok(jg.n > 250, `the jaguar is drawn (${jg.n} pixels)`);
  assert.ok([COAT, ROSETTE, CREAM].every((c) => jg.colors.includes(c)), 'a golden coat with rosettes and a cream chin');
  // the toucan swoops on the banana in the monkey's hand
  a = await until(page, (s) => s.toucan?.phase === 'away', 30000, 80);
  assert.equal(a.toucan?.phase, 'away', 'the toucan takes the banana');
  const held = a.toucan.banana;
  assert.ok(Math.abs(held.x - (a.monkey.x + 9)) <= 3 && Math.abs(held.y - (a.monkey.y + 8)) <= 3, `its banana is where the monkey's was (${held.x - a.monkey.x}, ${held.y - a.monkey.y})`);
  const t = a.toucan;
  const tu = await drawn(page, [t.x - 1, t.y - 4, t.w + 2, 14]);
  assert.ok(tu.n > 60, `the toucan is drawn (${tu.n} pixels)`);
  assert.ok(BILL.every((c) => tu.colors.includes(c)) && tu.colors.includes(BIB), 'an orange and yellow bill and a cream bib');
  assert.ok((await drawn(page, [held.x, held.y, 8, 7])).colors.includes(BANANA), 'the banana hangs from its bill');
  await shot(page, 'jungle-toucan');
  // a poke: EEK, it drops the banana; the monkey gets it back; the toucan flaps off cross
  const at = await page.evaluate(() => document.querySelector('section.village').mapLife.where());
  assert.ok(at.x > t.x && at.x < t.x + t.w && at.y > t.y - 2 && at.y < t.y + t.h + 2, 'where() is on the toucan');
  assert.ok(await page.evaluate(([x, y]) => document.querySelector('section.village').mapLife.poke(x, y), [at.x, at.y]), 'the poke lands');
  a = await about(page);
  assert.ok(a.toucan.phase === 'eek' && a.dropped, 'EEK: the banana drops');
  assert.ok(Math.abs(a.dropped.x - held.x) <= 3, 'from its bill');
  a = await until(page, (s) => s.toucan?.phase === 'cross', 3000, 80);
  assert.equal(a.toucan.phase, 'cross', 'and off it flaps, cross');
  a = await until(page, (s) => s.monkey.mode === 'yay', 8000, 80);
  assert.ok(a.monkey.banana, 'the monkey has its banana back');
  // the rain: the jaguar sits up under a big leaf, then stands and shakes itself dry
  a = await until(page, (s) => s.jaguar.mode === 'leaf', 70000, 400);
  assert.equal(a.jaguar.mode, 'leaf', 'in the rain it sits under a leaf');
  assert.ok(a.jaguar.h >= 20, `sitting up (${a.jaguar.w} x ${a.jaguar.h})`);
  const lf = await drawn(page, [a.jaguar.x - 6, a.jaguar.y - 16, a.jaguar.w + 12, 16]);
  // (the rain darkens everything a little, so its colors are not quite the leaf's own)
  const green = lf.colors.filter((c) => ((c >> 8) & 255) > ((c >> 16) & 255) + 50 && ((c >> 8) & 255) > (c & 255) + 30);
  assert.ok(green.length >= 3 && lf.n > 150, `the leaf over its head (${lf.n} pixels, ${green.length} greens)`);
  await shot(page, 'jungle-leaf');
  a = await until(page, (s) => s.jaguar.mode === 'shake', 20000, 400);
  assert.equal(a.jaguar.mode, 'shake', 'after the rain it shakes itself dry');
  assert.ok(a.jaguar.h === 18 && a.jaguar.w >= 32, `standing (${a.jaguar.w} x ${a.jaguar.h})`);
  const st = await drawn(page, box(a.jaguar, 1));
  assert.ok(st.n > 300 && st.colors.includes(ROSETTE), `on its feet (${st.n} pixels)`);
  a = await until(page, (s) => s.jaguar.mode === 'nap', 4000, 160);
  assert.equal(a.jaguar.mode, 'nap', 'and back to its nap');
  await ctx.close();
}

// ---------- by night ----------
{
  const { ctx, page } = await village({ night: 'night', time: '21:30' });
  await page.clock.runFor(500);
  const a = await about(page);
  const jg = await drawn(page, box(a.jaguar));
  assert.ok(jg.n > 250 && jg.colors.length >= 8, `the jaguar is drawn at night too (${jg.n} pixels, ${jg.colors.length} colors)`);
  await shot(page, 'jungle-night');
  await ctx.close();
}

console.log('junglelife test passed');
await browser.close(); site.close();
