// Previews of the buddy station's chore scenes (js/stationscenes.js, on test/smoke/station-scenes.html):
// each scene in the station's ring on a phone (412 x 860), for the puppy and the fox, at a few
// moments of the work, the over and quiet phases and the finish; and the cost of a frame in the
// browser. Fails on any console error.
// Run: node test/smoke/station-scenes-preview.mjs <outDir> [role,role]
// (needs `ln -s /opt/node-tools/node_modules node_modules` when node_modules is missing)
import { chromium } from 'playwright';
import fs from 'node:fs';
import { serve } from '../helpers/serve.mjs';

const out = (process.argv[2] || 'previews/station-scenes').replace(/\/$/, '');
fs.mkdirSync(out, { recursive: true });

const server = await serve('.');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 2.625 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(`${server.url}test/smoke/station-scenes.html?species=puppy,fox`);
await page.waitForFunction(() => window.__scenes);

const shots = [
  ['work-start', { phase: 'work', t: 2500, part: 0.05 }],
  ['work-mid', { phase: 'work', t: 9000, part: 0.5 }],
  ['work-late', { phase: 'work', t: 21000, part: 0.9 }],
  ['over', { phase: 'over', t: 30000, part: 1 }],
  ['quiet', { phase: 'quiet', t: 700000, phaseT: 4000 }],
  ['finish', { phase: 'finish', t: 30000, finishT: 3000 }],
];
const only = process.argv[3] ? process.argv[3].split(',') : null;
for (const scene of only || ['bed', 'teeth', 'dressed', 'clothes', 'floor', 'books', 'shower', 'vacuum', 'dust', 'generic']) {
  for (const [name, o] of shots) {
    await page.evaluate((s) => window.__scenes.set(s), { scene, play: false, ...o });
    await page.screenshot({ path: `${out}/${scene}-${name}.png`, fullPage: true });
  }
}

// the cost of a frame: paint and put, every scene and buddy, 600 frames each
await page.evaluate(() => window.__scenes.set({ scene: 'all', species: ['puppy', 'fox'] }));
const ms = await page.evaluate(() => window.__scenes.bench(600));
fs.writeFileSync(`${out}/frame-cost.json`, `${JSON.stringify(ms, null, 2)}\n`);
for (const [k, v] of Object.entries(ms)) console.log(`${k.padEnd(16)} ${v.toFixed(3)} ms a frame`);

await browser.close();
server.close();
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`station scenes: ${fs.readdirSync(out).length} files in ${out}`);
