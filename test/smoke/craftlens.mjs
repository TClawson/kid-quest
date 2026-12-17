// The Craft House's come-alive camera (js/craftlens.js) in the real app, with a stand-in camera
// (getUserMedia answered with a canvas showing a fake photo of a colored fox page, from
// test/helpers/fakephoto.js, as test/smoke/crafttest.mjs does). A kid walks to the camera in the
// Craft House: the live camera opens by itself with "Hold your colored page in the frame", the
// five squares light up, and the photo buttons are under it. Held still, the fox page is grabbed
// and scanned: the reveal plays (a tap skips it), then "Ava's red fox is alive!" with her name
// sign, the snack, "Keep it" and "Scan again". "Keep it" stores the picture in the device's store
// (IndexedDB kidquest-craft) and marks the page alive, and the rack opens on the fox: its animal
// on grass (the canvas has the fox's orange in it), "Alive since today", and on the rack the card's
// little living fox and its "Alive" tag. A reload keeps it. Scanning again asks to swap the old
// coat: "Keep the old one" changes nothing, "Swap" keeps the new one as revision 2. A photo of
// the table with no page on it says why in a kid's words, and "Try again" opens the camera. A
// device with no camera at all says the page can be scanned on the tablet.
// Saves screenshots at 1280 x 800 and 412 x 915 to the folder given (previews/craftlens if none).
// Run: node test/smoke/craftlens.mjs [outDir]
// (needs `ln -s /opt/node-tools/node_modules node_modules` when node_modules is missing)
import { chromium } from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, fallbackHash } from '../../js/logic.js';
import { openKid } from '../helpers/open-kid.mjs';
import { TEST_DAY, at } from '../helpers/clock.mjs';
import { PAGES } from '../../js/craftpages.js';

const out = (process.argv[2] || 'previews/craftlens').replace(/\/$/, '');
fs.mkdirSync(out, { recursive: true });
const day = TEST_DAY;
const TABLET = { width: 1280, height: 800 };
const PHONE = { width: 412, height: 915 };
const KEY = 'kid_ava|oak-fox';
const FOX = PAGES.find((p) => p.id === 'oak-fox');

function family() {
  const s = emptyState();
  s.settings.pinHash = fallbackHash('kidquest:1234');
  s.settings.sound = false;
  s.settings.questView = 'village';
  s.kids.push({ id: 'kid_ava', name: 'Ava', color: '#ff6b6b', tasks: defaultTasks(), startDate: day, seenUnlocks: [], seenMoves: [], owned: [], spent: 0, buddy: { species: 'fox', outfit: { background: 'bg-meadow' } } });
  return s;
}

const site = await serve('.');
const browser = await chromium.launch();
const errors = [];

async function closeModals(page) {
  for (let i = 0; i < 6 && await page.locator('#modal:not([hidden])').count(); i += 1) {
    const close = page.locator('#modal [data-action="modal-close"]');
    if (await close.count()) await close.first().click(); else await page.keyboard.press('Escape');
    await page.clock.runFor(400);
  }
}
/** Runs the page's clock on in small steps until check() holds in the page (or 30 s of its time pass). */
async function until(page, check, arg, what) {
  for (let t = 0; t < 30000; t += 250) {
    if (await page.evaluate(check, arg)) return;
    await page.clock.runFor(250);
  }
  assert.fail(`never happened: ${what}`);
}
/** Waits, the clock running as a real one, for something the camera or the scan decides. */
const waitFor = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 60000 });
const tap = (page, sel) => page.evaluate((q) => document.querySelector(q).click(), sel);
const lens = (page) => page.evaluate(() => window.kqLens());
const craft = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v1')).kids.find((k) => k.id === 'kid_ava').craft || {});
const shot = (page, name) => page.screenshot({ path: `${out}/${name}.png` });
const text = async (page, sel) => (await page.locator(sel).first().textContent()).replace(/\s+/g, ' ').trim();
/** The kept row in the device's store: { rev, w, px } or null. */
const row = (page) => page.evaluate((k) => new Promise((done) => {
  const req = indexedDB.open('kidquest-craft');
  req.onsuccess = () => {
    const db = req.result; const get = db.transaction('art').objectStore('art').get(k);
    get.onsuccess = () => { const r = get.result; db.close(); done(r ? { rev: r.rev, w: r.doc.w, px: typeof r.doc.px, b: Object.keys(r.doc.b || {}).length } : null); };
    get.onerror = () => { db.close(); done('error'); };
  };
  req.onerror = () => done('error');
}), KEY);
/** How many of a canvas's pixels are the fox's orange (the sky, the grass and the ink are not). */
const orange = (page, sel) => page.locator(sel).first().evaluate((cv) => {
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] > d[i + 1] + 40 && d[i] > d[i + 2] + 80) n += 1;
  return n;
});
/** A canvas drawn at whole device pixels: one canvas pixel to one device pixel inside its border, never smoothed. */
const crisp = (page, sel) => page.locator(sel).first().evaluate((cv) => {
  const dpr = window.devicePixelRatio || 1;
  return Math.abs(cv.clientWidth * dpr - cv.width) < 0.6 && Math.abs(cv.clientHeight * dpr - cv.height) < 0.6 && getComputedStyle(cv).imageRendering === 'pixelated';
});

/** Before the app loads: a stand-in screen wake lock. */
function stubs() {
  window.kq = { tracks: [] };
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => Object.assign(new EventTarget(), { release: async () => {} }) } });
}

/** A fake camera in the page showing fake photos of a colored fox page; setShot(name) changes what it shows. */
async function fakeCamera(page) {
  await page.evaluate(async () => {
    const { printPage, shoot } = await import('./test/helpers/fakephoto.js');
    const { PAGES } = await import('./js/craftpages.js');
    const fox = printPage(PAGES.find((p) => p.id === 'oak-fox'), { seed: 6, over: 1, name: true, snack: true, colors: { body: '#e07b28', head: '#e8862e', tail: { c: '#d0651c', kind: 'marker' }, 'leg-fn': '#5a3420', 'leg-ff': '#4a2a1a', 'leg-bn': '#5a3420', 'leg-bf': '#4a2a1a' } });
    const cv = document.createElement('canvas'); cv.width = 1920; cv.height = 1080;
    const cx = cv.getContext('2d');
    const imgs = {};
    for (const [name, o] of [['aside', { fill: 0.95, tilt: 8, rot: 4, shift: [0, 1.8] }], ['fox', { fill: 0.85, tilt: 10, rot: -3 }], ['empty', { fill: 0.85, absent: true }]]) {
      const f = shoot(fox, { size: [1920, 1080], seed: 5, ...o });
      imgs[name] = new ImageData(new Uint8ClampedArray(f.data), f.width, f.height);
    }
    let shown = null;
    window.kqCam = {
      setShot(name) { shown = imgs[name]; cx.putImageData(shown, 0, 0); },
      /** The shot as a JPEG file's bytes, base64. */
      async jpeg(name) { const c = document.createElement('canvas'); c.width = 1920; c.height = 1080; c.getContext('2d').putImageData(imgs[name], 0, 0); const b = await new Promise((done) => c.toBlob(done, 'image/jpeg', 0.92)); const bytes = new Uint8Array(await b.arrayBuffer()); let str = ''; for (const x of bytes) str += String.fromCharCode(x); return btoa(str); },
    };
    setInterval(() => { if (shown) cx.putImageData(shown, 0, 0); }, 80);
    navigator.mediaDevices.getUserMedia = async () => { const stream = cv.captureStream(15); window.kq.tracks.push(...stream.getTracks()); return stream; };
  });
}

/** From the kid picker (or a kid's screen) into the Craft House. */
async function toCraftHouse(page) {
  if (await page.locator('.craft-house[data-live]').count()) return;
  await openKid(page, '[data-action="open-kid"][data-id="kid_ava"]');
  await page.clock.runFor(1500);
  await closeModals(page);
  if (!await page.locator('.craft-house').count()) await tap(page, '.v-craft');
  await until(page, () => Boolean(document.querySelector('.craft-house[data-live]')), null, 'in the Craft House');
  await page.clock.runFor(600);
}
/** Walks to the camera: its screen opens, and the live camera with it. */
async function toLens(page, live = true) {
  await toCraftHouse(page);
  await tap(page, '.c-station[data-spot="lens"]');
  await until(page, () => Boolean(document.querySelector('#craft-lens[data-lens-state]')), null, 'the come-alive camera opens');
  await page.evaluate(async () => { window.kqLens = (await import('./js/craftlens.js')).lensState; });
  if (live) await waitFor(page, () => window.kqLens().camera === 'live');
}
let introShot = 'reveal-intro-tablet';   // the reveal as it plays, once, when it is caught playing
/** The fox held up to the camera until it is grabbed, and the reveal over. */
async function scanFox(page) {
  await page.evaluate(() => window.kqCam.setShot('fox'));
  await waitFor(page, () => window.kqLens().phase === 'reveal');
  await page.waitForSelector('.lens-stage canvas');
  if ((await lens(page)).intro) {
    if (introShot) { await shot(page, introShot); introShot = ''; }
    // beat by beat, the page shrinking and then turning into the animal: a photo and a fox, never a blot
    for (let beat = 0; beat < 11 && (await lens(page)).intro; beat += 1) {
      const black = await page.evaluate(() => {
        const cv = document.querySelector('.lens-stage canvas'); const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] === 0 && d[i + 3] === 255) n += 1;
        return n / (d.length / 4);
      });
      assert.ok(black < 0.01, `the reveal, beat ${beat}: ${Math.round(100 * black)}% of the strip is pure black`);
      await page.clock.runFor(125);
    }
    await page.click('.lens-stage canvas');   // a tap skips it
    assert.equal((await lens(page)).intro, false, 'a tap skips the reveal');
  }
}
async function phoneShot(page, name) {
  await page.setViewportSize(PHONE);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  await shot(page, name);
  const fits = await page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    return [...document.querySelectorAll('.lens-reveal *, .rack-page .rk-side *, .page-rack .rack-card, .cr-cam-top > *')].filter((e) => e.getClientRects().length).every((e) => { const r = e.getBoundingClientRect(); return r.left >= -1 && r.right <= w + 1; });
  });
  assert.ok(fits, `${name}: nothing runs off the phone's screen`);
  await page.setViewportSize(TABLET);
  await page.waitForTimeout(200);
}

const ctx = await browser.newContext({ viewport: TABLET, deviceScaleFactor: 1 });
await ctx.addInitScript(stubs);
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_|net::/.test(m.text())) errors.push(m.text()); });
await page.clock.install({ time: at(day, '16:00') });
await page.goto(site.url);
await page.evaluate(([s, d]) => { localStorage.setItem('kidquest.v1', JSON.stringify(s)); localStorage.setItem('kidquest.house', JSON.stringify({ kid_ava: { day: d, inside: false, place: 'out' } })); localStorage.setItem('kidquest.night', 'day'); }, [family(), day]);
await page.reload();
await fakeCamera(page);

// ---- the camera opens by itself: the title, the squares, the hints and the photo buttons ----
await page.evaluate(() => window.kqCam.setShot('empty'));
await toLens(page);
assert.equal(await text(page, '.cr-cam .cr-cam-title'), 'Hold your colored page in the frame');
await waitFor(page, () => /Point the camera at your page/.test(document.querySelector('[data-cr-hint]').textContent));
assert.equal(await page.locator('.cr-cam [data-cr-file="camera app"][capture="environment"]').count(), 1, 'take a photo instead');
assert.equal(await page.locator('.cr-cam [data-cr-file="gallery"]:not([capture])').count(), 1, 'pick a photo');
assert.match(await text(page, '.cr-cam [data-cr="take"]'), /Take a photo instead/);
assert.match(await text(page, '.cr-cam-bottom label:last-child'), /Pick a photo/);
assert.equal((await lens(page)).phase, 'start', 'nothing grabbed with no page in view');
// the page's edge out of the picture: its squares light up and it asks to move back
await page.evaluate(() => window.kqCam.setShot('aside'));
await waitFor(page, () => document.querySelectorAll('.cr-dot.on').length === 5);
await waitFor(page, () => /Move back a little/.test(document.querySelector('[data-cr-hint]').textContent));
await shot(page, 'camera-tablet');
await phoneShot(page, 'camera-phone');
assert.equal((await lens(page)).phase, 'start');

// ---- the fox, held still: grabbed, scanned, and alive ----
await scanFox(page);
assert.equal((await lens(page)).camera, 'closed');
assert.equal(await page.evaluate(() => window.kq.tracks.every((t) => t.readyState === 'ended')), true, 'the camera is off');
assert.equal((await lens(page)).page, 'oak-fox', 'the page found by its number strip');
assert.equal(await text(page, '.lens-title'), "Ava's red fox is alive!");
assert.ok(await orange(page, '.lens-stage canvas') > 400, 'the fox stands on the grass');
assert.ok(await crisp(page, '.lens-stage canvas'), 'the strip at whole device pixels');
assert.equal(await page.locator('.lens-sign canvas').count(), 1, 'her name on a sign');
assert.equal(await page.locator('.lens-snack canvas').count(), 1, 'the snack');
assert.deepEqual(await page.locator('.lens-buttons .btn').allTextContents(), ['💚 Keep it', '📷 Scan again']);
const before = await page.locator('.lens-stage canvas').evaluate((cv) => cv.toDataURL());
await waitFor(page, (b) => document.querySelector('.lens-stage canvas').toDataURL() !== b, before);
await shot(page, 'reveal-tablet');
await phoneShot(page, 'reveal-phone');
assert.deepEqual(await craft(page), {}, 'nothing kept before "Keep it"');

// ---- "Keep it": stored, alive, and the rack opens on the fox ----
await page.click('.lens-buttons [data-lens="keep"]');
await waitFor(page, () => Boolean(document.querySelector('.rack-page.alive[data-id="oak-fox"] [data-alive-big] canvas')));
assert.deepEqual((await craft(page)).pages['oak-fox'], { f: day, a: 1, d: day });
assert.deepEqual(await row(page), { rev: 1, w: 128, px: 'string', b: FOX.parts.length });
await waitFor(page, () => Boolean(document.querySelector('[data-alive-sign] canvas')));
assert.equal(await text(page, '.rk-since'), 'Alive since today');
assert.match(await text(page, '.gd-title small'), /Animal · Alive/);
assert.ok(await orange(page, '[data-alive-big] canvas') > 300, 'her fox on the page');
assert.ok(await crisp(page, '[data-alive-big] canvas'));
assert.equal(await page.locator('.rk-go').count(), 1, 'Print stays');
assert.equal(await page.locator('.rk-ask').count(), 1, '"Ask a grown-up" stays');
await page.waitForTimeout(300);
await shot(page, 'page-alive-tablet');
await phoneShot(page, 'page-alive-phone');
await page.click('[data-action="rack-close"]');
await waitFor(page, () => Boolean(document.querySelector('.rack-card[data-id="oak-fox"] [data-alive-mini] canvas')));
assert.equal(await text(page, '.rack-card[data-id="oak-fox"] .guide-mark'), 'Alive', '"Alive" in place of "New"');
assert.equal(await page.locator('.rack-card[data-id="oak-fox"] .rack-new').count(), 0);
assert.ok(await orange(page, '.rack-card[data-id="oak-fox"] [data-alive-mini] canvas') > 100, 'the little living fox');
assert.ok(await crisp(page, '.rack-card[data-id="oak-fox"] [data-alive-mini] canvas'));
assert.equal(await page.locator('.rack-card:not([data-id="oak-fox"]) .rack-new').count(), (await page.locator('.rack-card').count()) - 1, 'the other pages are still new');
await page.waitForTimeout(300);
await shot(page, 'rack-alive-tablet');
await phoneShot(page, 'rack-alive-phone');

// ---- a reload keeps it ----
await page.reload();
await fakeCamera(page);
await toCraftHouse(page);
await tap(page, '.c-station[data-spot="rack"]');
await waitFor(page, () => Boolean(document.querySelector('.rack-card[data-id="oak-fox"] [data-alive-mini] canvas')));
assert.ok(await orange(page, '.rack-card[data-id="oak-fox"] [data-alive-mini] canvas') > 100, 'the fox is still alive after a reload');
await page.click('.rack-card[data-id="oak-fox"] .guide-go');
await waitFor(page, () => Boolean(document.querySelector('[data-alive-big] canvas')));
assert.ok(await orange(page, '[data-alive-big] canvas') > 300);
await tap(page, '[data-action="rack-close"]');
await tap(page, '[data-action="rack-back"]');
await until(page, () => Boolean(document.querySelector('.craft-house[data-live]')), null, 'back in the Craft House');

// ---- scanning again asks to swap; "Keep the old one" changes nothing ----
await page.evaluate(() => window.kqCam.setShot('empty'));
await toLens(page);
await scanFox(page);
assert.equal((await lens(page)).swap, true);
assert.equal(await text(page, '.lens-ask'), 'Swap the old coat for this one?');
await waitFor(page, () => Boolean(document.querySelector('[data-old] canvas')));
assert.ok(await orange(page, '[data-old] canvas') > 50, 'the old one, small, beside the new');
assert.deepEqual(await page.locator('.lens-buttons .btn').allTextContents(), ['🔁 Swap', 'Keep the old one']);
await shot(page, 'swap-tablet');
await phoneShot(page, 'swap-phone');
await page.click('[data-lens="old"]');
await waitFor(page, () => Boolean(document.querySelector('.rack-page.alive[data-id="oak-fox"]')));
assert.deepEqual((await craft(page)).pages['oak-fox'], { f: day, a: 1, d: day }, 'the old one stays');
assert.equal((await row(page)).rev, 1);

// ---- "Swap" keeps the new one ----
await tap(page, '[data-action="rack-close"]');
await tap(page, '[data-action="rack-back"]');
await until(page, () => Boolean(document.querySelector('.craft-house[data-live]')), null, 'back in the Craft House');
await toLens(page);
await scanFox(page);
await page.click('[data-lens="swap"]');
await waitFor(page, () => Boolean(document.querySelector('.rack-page.alive[data-id="oak-fox"] [data-alive-big] canvas')));
assert.deepEqual((await craft(page)).pages['oak-fox'], { f: day, a: 2, d: day }, 'swapped: the new coat');
assert.equal((await row(page)).rev, 2);

// ---- a photo with no page in it: a hint in a kid's words, and "Try again" ----
await tap(page, '[data-action="rack-close"]');
await tap(page, '[data-action="rack-back"]');
await until(page, () => Boolean(document.querySelector('.craft-house[data-live]')), null, 'back in the Craft House');
await page.evaluate(() => window.kqCam.setShot('empty'));
await toLens(page);
const empty = Buffer.from(await page.evaluate(() => window.kqCam.jpeg('empty')), 'base64');
await page.setInputFiles('.cr-cam [data-cr-file="gallery"]', { name: 'table.jpg', mimeType: 'image/jpeg', buffer: empty });
await waitFor(page, () => window.kqLens().phase === 'fail');
assert.equal(await text(page, '.lens-why'), 'I could not see your whole page. Show all five black squares.');
assert.equal(await page.locator('.lens-fail [data-lens="anyway"]').count(), 0, 'nothing to use');
await shot(page, 'try-again-tablet');
await page.click('.lens-fail [data-lens="again"]');
await waitFor(page, () => window.kqLens().camera === 'live');
await page.click('.cr-cam [data-cr="cam-close"]');
await waitFor(page, () => window.kqLens().camera === 'closed');
assert.equal((await lens(page)).phase, 'start');
assert.deepEqual((await craft(page)).pages['oak-fox'], { f: day, a: 2, d: day }, 'nothing changed');

// ---- no camera on this device: a kind line, and a photo still works ----
await tap(page, '[data-action="lens-back"]');
await until(page, () => Boolean(document.querySelector('.craft-house[data-live]')), null, 'back in the Craft House');
await page.evaluate(() => { navigator.mediaDevices.getUserMedia = undefined; });
await toLens(page, false);
assert.equal((await lens(page)).camera, 'closed');
assert.equal(await text(page, '.lens-start h2'), 'Bring a colored page to life', 'no frame to hold a page in without a camera');
assert.equal(await text(page, '.lens-nocam'), 'No camera here. You can scan your page on the tablet!');
assert.equal(await page.locator('.lens-start [data-cr-file="gallery"]').count(), 1);
await shot(page, 'no-camera-tablet');

await ctx.close();
await browser.close();
site.close();
if (errors.length) { console.log(errors.join('\n')); process.exit(1); }
console.log('craftlens: ok');
