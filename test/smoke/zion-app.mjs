// Zion Canyon in the real app: the village, a raft ride, the bike trail, Angels Landing, the echo,
// the squirrels and the dancing bones. Pictures go to outDir; each ride must also come to its end.
// Run: node test/smoke/zion-app.mjs <outDir> [what,what] [size: tablet, phone] [day, such as 2026-06-10]
import { chromium } from 'playwright';
import fs from 'node:fs';
import { serve } from '../helpers/serve.mjs';
import { useTestDay } from '../helpers/clock.mjs';
import { emptyState, defaultTasks } from '../../js/logic.js';
import { openKid, closePops } from '../helpers/open-kid.mjs';

const out = process.argv[2] || 'previews';
const only = process.argv[3] ? process.argv[3].split(',') : ['raft', 'bike', 'hike', 'echo', 'bones', 'heist', 'rams', 'hens'];
const kinds = { raft: ['trout', 'beaver', 'backward'], bike: ['clean', 'sand', 'tortoise'], hike: ['condor', 'wind', 'snack'], echo: [''], bones: [''] };
fs.mkdirSync(out, { recursive: true });
const site = await serve('.');
const browser = await chromium.launch();
const errors = [];
const viewport = process.argv[4] === 'phone' ? { width: 390, height: 780 } : { width: 1280, height: 800 };
const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: true });
const page = await ctx.newPage();
const day = process.argv[5] || '2026-06-10';
await useTestDay(page, { day });
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(m.text()); });
await page.goto(site.url);
const saved = emptyState();
saved.settings.pinHash = 'sha256:test';
saved.settings.sound = false;
saved.kids.push({ id: 'kid_ava', name: 'Ava', color: '#1c7ed6', tasks: defaultTasks(), startDate: day, owned: ['bg-zion'], buddy: { species: 'fox', outfit: { background: 'bg-zion' } } });
await page.evaluate((s) => { localStorage.setItem('kidquest.v1', JSON.stringify(s)); localStorage.setItem('kidquest.night', 'day'); }, saved);
await page.reload();
await openKid(page);
await page.waitForSelector('.village');
await closePops(page);
const show = (what, kind) => page.evaluate(([w, k]) => document.querySelector('.village').mapLife.show(w, k || undefined), [what, kind]);
const job = () => page.evaluate(() => { const j = document.querySelector('.village').mapLife.state.job; return j ? `${j.kind}:${j.phase}` : ''; });
await page.screenshot({ path: `${out}/zion-app.png` });
for (const what of only) {
  if (!kinds[what]) { // an animal's turn: brought into view first, for the picture
    await show(what);
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${out}/zion-${what}.png` });
    continue;
  }
  for (const kind of kinds[what]) {
    if (!(await show(what, kind))) { errors.push(`${what} did not start`); continue; }
    const t0 = Date.now(); let n = 0; let last = '';
    while (Date.now() - t0 < 90000) {
      const now = await job();
      if (now !== last) { console.log(what, kind, now || 'done', `${((Date.now() - t0) / 1000).toFixed(1)} s`); last = now; }
      if (!now) break;
      if (!now.endsWith(':walk')) await page.screenshot({ path: `${out}/zion-${what}${kind ? `-${kind}` : ''}-${String(n++).padStart(2, '0')}.png` });
      await page.waitForTimeout(700);
    }
    if (last) errors.push(`${what} ${kind} never ended (${last})`);
    const cls = await page.evaluate(() => document.querySelector('.v-buddy').className);
    if (/v-(gone|riding|afloat|atop|backflip)/.test(cls)) errors.push(`${what} ${kind}: the buddy is left ${cls}`);
  }
}
console.log(errors.length ? errors.join('\n') : 'no errors');
await browser.close();
site.close();
process.exitCode = errors.length ? 1 : 0;
