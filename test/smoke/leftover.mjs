// Browser test: a redraw of the page leaves nothing of the old one behind in memory.
// 2026-12-24 every family update in the village (another tablet saving, a chore ticked off) left
// the whole old village in memory, 11 MB of canvases each time, held by one forgotten listener
// (pixelkit.js keepShown), until the app next went to the back. Forty of them made 465 MB: enough
// for Android to blank the app's pictures or to end it. So: redraw each place ten times, wait, and
// count the canvases still in memory.
// Run: node test/smoke/leftover.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, fallbackHash, addDays } from '../../js/logic.js';
import { closePops } from '../helpers/open-kid.mjs';

const DAY = '2026-11-18';
const TIMES = 10;
const site = await serve('.');
const browser = await chromium.launch();
const errors = [];

function family() {
  const s = emptyState();
  s.settings.pinHash = fallbackHash('kidquest:1234');
  s.settings.sound = false;
  s.settings.questView = 'village';
  const kid = { id: 'kid_e', name: 'Esther', color: '#ff6b6b', tasks: defaultTasks(), startDate: addDays(DAY, -21), seenUnlocks: ['music-keyboard', 'music-upright', 'music-rock'], seenMoves: [], owned: ['bg-meadow'], spent: 0, buddy: { species: 'fox', outfit: { background: 'bg-meadow' } } };
  s.kids.push(kid);
  for (let i = 1; i <= 21; i += 1) s.log[addDays(DAY, -i)] = { kid_e: { tasks: Object.fromEntries(kid.tasks.map((t) => [t.id, { status: 'done', by: 'parent' }])) } };
  return s;
}

/** The canvases in memory after a clean-up: how many, and how many MB they take. */
async function inMemory(cdp) {
  for (let i = 0; i < 3; i += 1) await cdp.send('HeapProfiler.collectGarbage');
  const { result: proto } = await cdp.send('Runtime.evaluate', { expression: 'HTMLCanvasElement.prototype' });
  const { objects } = await cdp.send('Runtime.queryObjects', { prototypeObjectId: proto.objectId });
  const { result } = await cdp.send('Runtime.callFunctionOn', { objectId: objects.objectId, returnByValue: true, functionDeclaration: 'function () { let px = 0; for (const c of this) px += c.width * c.height; return { n: this.length, mb: Math.round(px * 4 / 1e5) / 10 }; }' });
  await cdp.send('Runtime.releaseObject', { objectId: objects.objectId }); // or this look keeps them all itself
  await cdp.send('Runtime.releaseObject', { objectId: proto.objectId });
  return result.value;
}

/** Two minutes on: whatever the old pages were still waiting for has come and gone. */
const later = async (page) => { for (let i = 0; i < 12; i += 1) await page.clock.fastForward(10000); };

try {
  for (const [place, screen] of [['out', 'section.village'], ['house', 'section.house'], ['garden', 'section.garden'], ['music', '.music-house'], ['craft', '.craft-house']]) {
    const ctx = await browser.newContext({ viewport: { width: 1138, height: 712 }, deviceScaleFactor: 1, timezoneId: 'America/Denver', serviceWorkers: 'block' });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${place}: ${e.message}`));
    await page.clock.install({ time: new Date(`${DAY}T19:00:00Z`) }); // noon in Denver
    await page.goto(`${site.url}manifest.webmanifest`);
    await page.evaluate(([st, p, day]) => {
      localStorage.clear();
      localStorage.setItem('kidquest.v1', JSON.stringify(st));
      if (p !== 'out') localStorage.setItem('kidquest.house', JSON.stringify({ kid_e: { day, inside: p === 'house', place: p } }));
    }, [family(), place, DAY]);
    await page.goto(site.url);
    await page.waitForSelector(screen);
    await page.clock.runFor(1500);
    await closePops(page);
    await later(page);
    const cdp = await ctx.newCDPSession(page);
    const before = await inMemory(cdp);
    let drawn = 0;
    for (let i = 0; i < TIMES; i += 1) {
      drawn += await page.evaluate(async (k) => {
        const { applyRemote } = await import('./js/sync-ui.js');
        const old = document.querySelector('#app').firstElementChild;
        const next = JSON.parse(JSON.stringify(window.kidQuest.state));
        next.kids[0].name = `Esther ${k}`; // something on the screen changed: it is all drawn again
        applyRemote(next);
        return Number(old !== document.querySelector('#app').firstElementChild);
      }, i);
      await page.clock.runFor(300);
    }
    assert.equal(drawn, TIMES, `${place}: each update drew the page again`);
    await later(page);
    const after = await inMemory(cdp);
    console.log(`${place}: ${before.n} canvases (${before.mb} MB) before, ${after.n} (${after.mb} MB) after ${TIMES} redraws`);
    assert.ok(after.n < before.n * 2 + 20, `${place}: the old pages are gone from memory (${before.n} canvases before, ${after.n} after)`);
    await ctx.close();
  }
  assert.deepEqual(errors, []);
  console.log('leftover smoke test passed');
} finally {
  await browser.close();
  site.close();
}
