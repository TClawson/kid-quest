// The Wild West in the real app: the village, a train ride, the geyser's bison and the mine.
// Run: node test/smoke/west-app.mjs <outDir>
import { chromium } from 'playwright';
import fs from 'node:fs';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, dateKey } from '../../js/logic.js';
import { openKid, closePops } from '../helpers/open-kid.mjs';

const out = process.argv[2] || 'previews';
fs.mkdirSync(out, { recursive: true });
const site = await serve('.');
const browser = await chromium.launch();
const errors = [];
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, hasTouch: true });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(m.text()); });
await page.goto(site.url);
const saved = emptyState();
saved.settings.pinHash = 'sha256:test';
saved.settings.sound = false;
saved.kids.push({ id: 'kid_ava', name: 'Ava', color: '#1c7ed6', tasks: defaultTasks(), startDate: dateKey(), owned: ['bg-west'], buddy: { species: 'fox', outfit: { background: 'bg-west' } } });
await page.evaluate((s) => localStorage.setItem('kidquest.v1', JSON.stringify(s)), saved);
await page.reload();
await openKid(page);
await page.waitForSelector('.village');
await page.waitForTimeout(600);
await closePops(page);
await page.waitForTimeout(300);
const life = (what, kind) => page.evaluate(([w, k]) => document.querySelector('.village').mapLife.show(w, k), [what, kind]);
const state = () => page.evaluate(() => { const s = document.querySelector('.village').mapLife.state; return JSON.stringify({ train: { s: Math.round(s.train.s), wait: s.train.wait.toFixed(1), rider: s.train.rider, want: s.train.want, ready: s.train.ready }, mine: s.mine.phase, bison: s.bison.phase }); });
await page.screenshot({ path: `${out}/west-app.png` });
for (const kind of (process.argv[3] || 'prospector,cart,bats').split(',')) {
  await life('mine', kind);
  for (let i = 0; i < 12; i += 1) { await page.waitForTimeout(i < 3 ? 1500 : 450); console.log(kind, i, await state()); await page.screenshot({ path: `${out}/west-mine-${kind}-${i}.png` }); }
  await page.waitForTimeout(6000);
}
await life('geyser');
for (let i = 0; i < 8; i += 1) { await page.waitForTimeout(1000); await page.screenshot({ path: `${out}/west-geyser-${i}.png` }); }
await life('cow');
await life('rr');
await life('herd');
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/west-crossers.png` });
await life('ride');
for (let i = 0; i < 6; i += 1) { await page.waitForTimeout(4000); console.log('ride', i, await state()); await page.screenshot({ path: `${out}/west-ride-${i}.png` }); }
console.log(errors.length ? errors.join('\n') : 'no errors');
await browser.close();
site.close();
