// A new version of the game reaches an open page by itself (js/newversion.js), but never in the
// middle of a game: until 2026-12-24 a publish restarted the page at once, game or not.
// Run: node test/smoke/newversion.mjs
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { serve } from '../helpers/serve.mjs';
import { openKid, closePops } from '../helpers/open-kid.mjs';
import { emptyState, defaultTasks, fallbackHash } from '../../js/logic.js';

const s = emptyState();
s.settings.pinHash = fallbackHash('kidquest:1234');
s.settings.sound = false;
for (const [id, name] of [['kid_ben', 'Ben'], ['kid_ava', 'Ava']]) s.kids.push({ id, name, color: '#4dabf7', tasks: defaultTasks(), startDate: '2026-11-01', seenUnlocks: [], seenMoves: [], owned: [], spent: 0, buddy: { species: 'panda', outfit: { background: 'bg-meadow' } } });

// the site, with a sw.js named after the version published last (as the deploy does)
let version = 1;
const files = await serve('.');
const site = createServer(async (req, res) => {
  if (req.url === '/sw.js') {
    res.writeHead(200, { 'content-type': 'text/javascript' });
    res.end((await readFile('sw.js', 'utf8')).replace('kid-quest-dev', `kid-quest-v${version}`));
    return;
  }
  const from = await fetch(new URL(req.url, files.url));
  res.writeHead(from.status, { 'content-type': from.headers.get('content-type') || 'text/plain' });
  res.end(Buffer.from(await from.arrayBuffer()));
});
await new Promise((resolve) => site.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${site.address().port}/`;

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript((saved) => { if (!localStorage.getItem('kidquest.v1')) localStorage.setItem('kidquest.v1', saved); }, JSON.stringify(s));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { throw e; });
  await page.goto(url);
  await page.waitForFunction(() => navigator.serviceWorker.controller);

  // a page that counts how long it has been open, with the waits shortened (quiet: 2 s)
  const settle = async () => {
    await page.waitForSelector('[data-action="open-kid"], .screen.kid');
    await page.evaluate(async () => {
      const { WAITS } = await import('./js/newversion.js');
      WAITS.check = 100; WAITS.resting.quiet = 2000;
      window.sameOne = true;
    });
  };
  const same = () => page.evaluate(() => window.sameOne === true).catch(() => false);
  const restarted = () => page.waitForFunction(() => !window.sameOne, null, { timeout: 30_000 });
  // publishes a new version and waits until it has arrived on the device
  const publish = async () => {
    version += 1;
    await page.evaluate(() => {
      window.arrived = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => { window.arrived = true; });
      navigator.serviceWorker.getRegistration().then((r) => r.update());
    });
  };
  const arrived = () => page.waitForFunction(() => window.arrived, null, { timeout: 60_000 });

  // opened a moment ago and not touched yet: the new version shows at once
  await page.reload();
  await settle();
  await publish();
  await restarted();

  // a kid in a game: the round goes on, however long nobody touches the screen
  await settle();
  await openKid(page);
  await closePops(page);
  await page.evaluate(async () => {
    const { openPlay } = await import('./js/playground.js');
    const buddy = (species) => ({ species, outfit: {} });
    openPlay({ kind: 'tag', best: 0, kid: { buddy: buddy('panda'), name: 'Ben', gear: {}, moves: [] }, visitor: { buddy: buddy('fox'), name: 'Ava', gear: {}, moves: [] }, map: 'bg-meadow', day: '2026-12-24', season: 'winter', sounds: {} });
  });
  await publish();
  await arrived();
  await page.waitForTimeout(4000);
  assert.equal(await same(), true, 'the page did not restart during the game');
  assert.equal(await page.locator('.playground').count(), 1, 'the game is still going');

  // the game closed: not while the kid is busy in the village, only once it is left alone
  await page.click('.play-close');
  for (let i = 0; i < 6; i += 1) { await page.waitForTimeout(500); await page.mouse.move(600 + i * 9, 300); }
  assert.equal(await same(), true, 'not while the village is being played in');
  await closePops(page);
  await restarted();
  await settle();
  console.log('newversion: a new version waits for the game to end');
} finally {
  await browser.close();
  site.close();
  files.close();
}
