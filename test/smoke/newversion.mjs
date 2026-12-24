// A new version of the game reaches an open page by itself (js/newversion.js, sw.js), but never in
// the middle of a game: until 2026-12-24 a publish restarted the page at once, game or not. Also:
// a published version is used only once it is on the device whole, it opens without the network,
// a page that can't start says so and tries again (index.html), Android's Back doesn't throw a
// game away (js/backkey.js), and what went wrong is written down for the parents (js/diary.js).
// Run: node test/smoke/newversion.mjs
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { serve } from '../helpers/serve.mjs';
import { openKid, closePops } from '../helpers/open-kid.mjs';
import { emptyState, defaultTasks, fallbackHash } from '../../js/logic.js';
import { stamp } from '../../scripts/stamp-sw.mjs';

const s = emptyState();
s.settings.pinHash = fallbackHash('kidquest:1234');
s.settings.sound = false;
for (const [id, name] of [['kid_ben', 'Ben'], ['kid_ava', 'Ava']]) s.kids.push({ id, name, color: '#4dabf7', tasks: defaultTasks(), startDate: '2026-11-01', seenUnlocks: [], seenMoves: [], owned: [], spent: 0, buddy: { species: 'panda', outfit: { background: 'bg-meadow' } } });

// The site as the deploy publishes it. off: the network never answers (Wi-Fi without internet);
// wrong: a file that comes as something else (an old copy, while the site is being updated).
let version = 0;
let sw = '';
let off = false;
let wrong = null;
let asked = [];
const files = await serve('.');
const site = createServer(async (req, res) => {
  const path = req.url.split('?')[0].slice(1);
  if (off) return;
  asked.push(path);
  if (path === 'sw.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); res.end(sw); return; }
  const from = await fetch(new URL(req.url, files.url));
  res.writeHead(from.status, { 'content-type': from.headers.get('content-type') || 'text/plain' });
  const body = Buffer.from(await from.arrayBuffer());
  res.end(path === wrong ? Buffer.concat([body, Buffer.from('\n// another version')]) : body);
});
const newVersion = () => { version += 1; sw = stamp('.', `20261224-06${String(10 + version)}-abcdef${version}`); };
newVersion();
await new Promise((resolve) => site.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${site.address().port}/`;

const browser = await chromium.launch();
const t0 = Date.now();
const step = (what) => { if (process.env.STEPS) console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s ${what}`); };
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript((saved) => { if (!localStorage.getItem('kidquest.v1')) localStorage.setItem('kidquest.v1', saved); }, JSON.stringify(s));
  let page = await ctx.newPage();
  let broken = false; // the one part of this test where the app is meant to fail
  const watch = (p) => p.on('pageerror', (e) => { if (!broken) throw e; });
  watch(page);
  await page.goto(url);
  await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 60_000 });

  // a page with a mark on it that a restart loses, and with the waits shortened (quiet: 2 s)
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
  const running = () => page.evaluate(async () => (await (await import('./js/newversion.js')).thisVersion())?.commit);
  const look = () => page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update().then(() => 'ok', () => 'failed'));
  const ready = () => page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration()).waiting, null, { timeout: 30_000 });
  const diary = () => page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.diary') || '[]'));
  const playTag = () => page.evaluate(async () => {
    const { openPlay } = await import('./js/playground.js');
    const buddy = (species) => ({ species, outfit: {} });
    openPlay({ kind: 'tag', best: 0, kid: { buddy: buddy('panda'), name: 'Ben', gear: {}, moves: [] }, visitor: { buddy: buddy('fox'), name: 'Ava', gear: {}, moves: [] }, map: 'bg-meadow', day: '2026-12-24', season: 'winter', sounds: {} });
  });

  step('it opens from');
  // it opens from the device: nothing is asked of the network but whether there is a new version
  asked = [];
  await page.reload();
  await settle();
  assert.deepEqual(asked.filter((f) => f !== 'sw.js'), [], 'the app opens without the network');
  off = true;
  await page.reload();
  await settle();
  off = false;
  site.closeAllConnections();

  step('opened a moment');
  // opened a moment ago and not touched yet: a new version shows at once, and the files that
  // didn't change aren't fetched again
  await page.reload();
  await settle();
  asked = [];
  newVersion();
  await look();
  await restarted();
  assert.equal(await running(), 'abcdef2');
  assert.deepEqual(asked.filter((f) => f !== 'sw.js'), [], 'nothing had changed, so nothing was fetched');

  step('a kid in a game');
  // a kid in a game: the round goes on, however long nobody touches the screen
  await settle();
  await openKid(page);
  await closePops(page);
  await playTag();
  newVersion();
  await look();
  await ready();
  await page.waitForTimeout(3500);
  assert.equal(await same(), true, 'the page did not restart during the game');
  assert.equal(await page.locator('.playground').count(), 1, 'the game is still going');

  step("Android's Back in");
  // Android's Back in the game: the game goes on, and says how to stop
  await page.mouse.click(640, 500);
  await page.goBack({ waitUntil: 'commit' }).catch(() => {});
  await page.waitForSelector('.toast:has-text("The game goes on")');
  assert.equal(await page.locator('.playground').count(), 1);
  assert.equal(await same(), true);

  step('the game closed');
  // the game closed: not while the kid is busy in the village, only once it is left alone
  await page.click('.play-close');
  for (let i = 0; i < 6; i += 1) { await page.waitForTimeout(500); await page.mouse.move(600 + i * 9, 300); }
  assert.equal(await same(), true, 'not while the village is being played in');
  await closePops(page);
  await restarted();
  await settle();
  assert.equal(await running(), 'abcdef3');
  assert.deepEqual(await diary(), [], 'nothing went wrong so far');

  step('a mix of');
  // a mix of two versions is never used; once the site is right again the new one comes
  wrong = 'js/fans.js';
  await page.evaluate(async () => { for (const k of await caches.keys()) await (await caches.open(k)).delete('js/fans.js'); });
  newVersion();
  await look();
  await page.waitForFunction(async () => !(await navigator.serviceWorker.getRegistration()).installing);
  await page.waitForTimeout(500);
  assert.equal(await same(), true, 'half a version is not let in');
  assert.equal(await page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration()).waiting)), false);
  wrong = null;
  await look();
  await restarted();
  assert.equal(await running(), 'abcdef4');
  await settle();

  step('the page gone');
  // the page gone in the middle of a game (out of memory): the next start writes it down
  await openKid(page);
  await closePops(page);
  await playTag();
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.dispatchEvent(new Event('resize')); document.dispatchEvent(new Event('visibilitychange')); });
  const cdp = await ctx.newCDPSession(page);
  cdp.send('Page.crash').catch(() => {});
  await page.waitForEvent('crash').catch(() => {});
  await page.close().catch(() => {});
  page = await ctx.newPage();
  watch(page);
  await page.goto(url);
  await settle();
  const [gone] = await diary();
  assert.equal(gone.kind, 'stopped');
  assert.equal(gone.over, 'Tag');

  step("the app's files are");
  // the app's files are broken: it tries again by itself, then says so. A fixed version gets it going
  broken = true;
  await page.evaluate(async () => { for (const k of await caches.keys()) await (await caches.open(k)).put('js/fans.js', new Response('export const nothing = 1;', { headers: { 'content-type': 'text/javascript' } })); });
  await page.reload();
  await page.waitForSelector('.boot button', { timeout: 30_000 });
  assert.match(await page.locator('.boot').innerText(), /couldn’t start/);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/boot-failed.png` });
  assert.ok((await diary()).some((e) => e.kind === 'boot'), 'written down');
  newVersion();
  await page.click('.boot button');
  await page.waitForSelector('[data-action="open-kid"]', { timeout: 30_000 });
  assert.equal(await running(), 'abcdef5');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v1')).kids.length), 2, 'nothing saved was touched');
  console.log('newversion: ok');
} finally {
  await browser.close();
  site.close();
  site.closeAllConnections();
  files.close();
}
