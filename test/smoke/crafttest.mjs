// Settings › Test tools › Craft House camera test (js/crafttest.js), behind the parent PIN.
// 1. The page opens from Test tools. "Fox page" opens the print view over the app: printed, it
//    is one upright Letter page at true size with the five black squares on it (the chart's
//    landscape page and the sheet music's own page are their own tests); the back gesture
//    closes it and the app is as it was. The color test page prints the same way.
// 2. A stand-in camera (getUserMedia answered with a canvas showing a fake photo of a colored
//    fox page, from test/helpers/fakephoto.js): the camera view opens with the back camera
//    asked for, keeps the screen awake, lights the squares it finds, and once the page holds
//    still grabs its frames by itself, turns the camera off and shows looks A and B, the fox
//    walking on the grass, and a report with five squares, which "Copy report" copies.
// 3. A photo file of the color test page (the "Pick a photo" path) gives the patches grid.
// 4. A refused camera, and a device with none, get a kind message and the photo buttons.
// Nothing the kids or the family keep is changed.
// Run: node test/smoke/crafttest.mjs  (SHOTS=dir also saves screenshots and the PDFs)
// (needs `ln -s /opt/node-tools/node_modules node_modules` when node_modules is missing)
import { chromium } from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { serve } from '../helpers/serve.mjs';
import { useTestDay } from '../helpers/clock.mjs';
import { emptyState, defaultTasks, fallbackHash } from '../../js/logic.js';
import { MARKERS, MOD } from '../../js/craftpage.js';

const shots = process.env.SHOTS ? process.env.SHOTS.replace(/\/$/, '') : '';
if (shots) fs.mkdirSync(shots, { recursive: true });
const PHONE = { width: 412, height: 860 };
const TABLET = { width: 1280, height: 800 };
const IN = 96;
const MM = IN / 25.4;

const s = emptyState();
s.settings.pinHash = fallbackHash('kidquest:1234');
s.kids.push({ id: 'kid_ava', name: 'Ava', color: '#ff6b6b', tasks: defaultTasks(), startDate: '2024-01-01', seenUnlocks: [], seenMoves: [], owned: [], spent: 0, buddy: { species: 'fox', outfit: { background: 'bg-meadow' } } });
const saved = JSON.stringify(s);   // the family on this device

// the page keeps nothing and touches none of the kids' or family's data; nor do the camera view
// and the pixel pictures it shares with the kids' come-alive camera
const importsOf = (code) => [...code.matchAll(/^import .*$/gm)].map((m) => m[0].match(/from '(.*)'/)[1]);
const src = fs.readFileSync('js/crafttest.js', 'utf8');
assert.deepEqual(importsOf(src), ['./ctx.js', './craftpages.js', './craftpage.js', './pagescan.js', './craftrig.js', './craftcam.js', './craftshow.js']);
assert.match(src, /^import \{ esc \} from '\.\/ctx\.js';$/m);
assert.deepEqual(importsOf(fs.readFileSync('js/craftcam.js', 'utf8')), ['./pagescan.js']);
assert.deepEqual(importsOf(fs.readFileSync('js/craftshow.js', 'utf8')), ['./craftlive.js', './craftswim.js', './craftpage.js', './craftrules.js']);
assert.deepEqual(importsOf(fs.readFileSync('js/craftlive.js', 'utf8')), ['./craftrig.js', './craftpage.js']);
for (const file of ['js/crafttest.js', 'js/craftcam.js', 'js/craftshow.js', 'js/craftlive.js', 'js/craftswim.js']) {
  const code = fs.readFileSync(file, 'utf8').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(code, /localStorage|indexedDB|sessionStorage|\bstate\.|\bsave\(|cloud|fetch\(/, file);
  assert.doesNotMatch(code.replace(/\/\*[\s\S]*?\*\//g, ''), /—/, `${file}: no em-dashes on screen`);
}

const site = await serve('.');
const browser = await chromium.launch();
const errors = [];

/** Before the app loads: a stand-in screen wake lock that counts, and a hook for a fake camera. */
function stubs() {
  window.kq = { locks: 0, released: 0, asked: [], tracks: [] };
  const sentinel = () => {
    const t = new EventTarget();
    t.release = async () => { window.kq.released += 1; t.dispatchEvent(new Event('release')); };
    return t;
  };
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { window.kq.locks += 1; return sentinel(); } } });
}

async function open(ctx) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_|net::/.test(m.text())) errors.push(m.text()); });
  await page.goto(site.url);
  await page.evaluate((st) => { localStorage.setItem('kidquest.v1', st); }, saved);
  await page.reload();
  await page.waitForSelector('[data-action="parent"], .screen.kid');
  if (await page.locator('[data-action="parent"]').count()) await page.click('[data-action="parent"]');
  else {
    await page.evaluate(() => document.querySelector('#modal:not([hidden]) [data-action="modal-close"]')?.click());
    await page.click('.k-hud [data-action="menu"]');
    await page.click('#modal [data-action="menu-parents"]');
  }
  for (const d of '1234') await page.click(`#modal [data-pin="${d}"]`);
  await page.click('[data-action="tab"][data-tab="settings"]');
  if (await page.locator('[data-action="test-tools"][aria-expanded="false"]').count()) await page.click('[data-action="test-tools"]');
  await page.click('[data-action="craft-open"]');
  await page.waitForSelector('#craft-test[data-cr-state="home"]');
  await page.evaluate(async () => { window.kqCraft = (await import('./js/crafttest.js')).craftTestState; window.kqLive = (await import('./js/craftcam.js')).liveRecord; });
  page.kept = await page.evaluate(() => localStorage.getItem('kidquest.v1'));   // as the app keeps it, once it has opened
  return page;
}
const state = (page) => page.evaluate(() => window.kqCraft());
const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 60000 });

/**
 * A fake camera in the page: a canvas showing a fake photo of a printed page, colored by the
 * test's robot colorist, sent as the camera's stream. setShot(name) changes what it shows.
 */
async function fakeCamera(page, shotsWanted) {
  await page.evaluate(async (wanted) => {
    const { printPage, shoot } = await import('./test/helpers/fakephoto.js');
    const { PAGES } = await import('./js/craftpages.js');
    const { PATCHES } = await import('./js/craftpage.js');
    const fox = PAGES.find((p) => p.id === 'oak-fox');
    const sheets = {
      fox: () => printPage(fox, { seed: 6, over: 1, name: true, snack: true, colors: { body: '#e07b28', head: '#e8862e', tail: { c: '#d0651c', kind: 'marker' }, 'leg-fn': '#5a3420', 'leg-ff': '#4a2a1a', 'leg-bn': '#5a3420', 'leg-bf': '#4a2a1a' } }),
      patches: () => printPage(PATCHES, { seed: 9, patches: Object.fromEntries(PATCHES.patches.filter((p) => p.medium !== 'paper').map((p) => [p.id, { c: { red: '#c9403a', orange: '#e07b28', yellow: '#f2d83b', green: '#3f9a4c', blue: '#3568c9', brown: '#7b4a2b', black: '#2b2b2b' }[p.hue], kind: p.medium, cover: p.press === 'soft' ? 0.5 : undefined }])) }),
    };
    const printed = {};
    const cv = document.createElement('canvas'); cv.width = 1920; cv.height = 1080;
    const cx = cv.getContext('2d');
    const imgs = {};
    for (const [name, sheet, o] of wanted) {
      printed[sheet] ||= sheets[sheet]();
      const f = shoot(printed[sheet], { size: [1920, 1080], seed: 5, ...o });
      imgs[name] = new ImageData(new Uint8ClampedArray(f.data), f.width, f.height);
    }
    let shown = null;
    window.kqCam = {
      cv,
      setShot(name) { shown = imgs[name]; cx.putImageData(shown, 0, 0); },
      /** The shot as a JPEG file's bytes, base64. */
      async jpeg(name) { const c = document.createElement('canvas'); c.width = 1920; c.height = 1080; c.getContext('2d').putImageData(imgs[name], 0, 0); const b = await new Promise((done) => c.toBlob(done, 'image/jpeg', 0.92)); const bytes = new Uint8Array(await b.arrayBuffer()); let str = ''; for (const x of bytes) str += String.fromCharCode(x); return btoa(str); },
    };
    // repaint now and then, so the stream keeps sending frames
    setInterval(() => { if (shown) cx.putImageData(shown, 0, 0); }, 80);
    navigator.mediaDevices.getUserMedia = async (c) => {
      window.kq.asked.push(JSON.parse(JSON.stringify(c)));
      const stream = cv.captureStream(15);
      window.kq.tracks.push(...stream.getTracks());
      return stream;
    };
  }, shotsWanted);
}

try {
  // ---------- 1. the print views ----------
  {
    const ctx = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 2 });
    await useTestDay(ctx);
    await ctx.addInitScript(stubs);
    const page = await open(ctx);
    assert.match(await page.locator('.screen.craft h1').innerText(), /Craft House camera test/);
    assert.equal(await page.locator('[data-cr-file="camera app"][capture="environment"][accept="image/*"]').count(), 1);
    assert.equal(await page.locator('[data-cr-file="gallery"]:not([capture])').count(), 1);
    if (shots) await page.screenshot({ path: `${shots}/test-page-phone.png`, fullPage: true });
    const depth = await page.evaluate(() => history.length);
    const flow = await page.evaluate(() => getComputedStyle(document.body).overflow);

    await page.click('[data-cr="print"][data-sheet="fox"]');
    await page.waitForSelector('.cr-print:not([hidden]) .cr-page svg');
    assert.equal((await state(page)).print, true);
    assert.equal(await page.evaluate(() => history.state?.kqCraft), 'print');
    if (shots) await page.screenshot({ path: `${shots}/print-view-fox-phone.png` });
    // on paper: one upright Letter page at true size, nothing else of the app
    await page.emulateMedia({ media: 'print' });
    const box = await page.locator('.cr-page').boundingBox();
    assert.deepEqual([box.x, box.y, Math.round(box.width), Math.round(box.height)], [0, 0, 8.5 * IN, 11 * IN], 'the sheet sits at the page corner at true size');
    assert.equal(await page.locator('#app').evaluate((e) => getComputedStyle(e).display), 'none');
    // the five black squares: where the sheet puts them, whole on the paper
    const squares = await page.$$eval('.cr-page svg path[fill="#000"]', (ps) => ps.map((p) => p.getBoundingClientRect()).map((r) => [r.x, r.y, r.width, r.height]));
    for (const m of MARKERS) {
      const at = squares.find(([x, y, w, h]) => Math.abs(x + w / 2 - m.x * MM) < 1 && Math.abs(y + h / 2 - m.y * MM) < 1 && Math.abs(w - 7 * MOD * MM) < 1.5);
      assert.ok(at, `the ${m.id} square is on the page at ${m.x.toFixed(1)}, ${m.y.toFixed(1)} mm`);
      assert.ok(at[0] > 0 && at[1] > 0 && at[0] + at[2] < 8.5 * IN && at[1] + at[3] < 11 * IN, `${m.id} is whole on the paper`);
    }
    const pageSizes = (pdf) => [...pdf.toString('latin1').matchAll(/\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/g)].map((x) => [Math.round(x[3] - x[1]), Math.round(x[4] - x[2])]);
    for (const opts of [{ preferCSSPageSize: true }, {}]) {
      const pdf = await page.pdf({ printBackground: true, ...opts, ...(shots && opts.preferCSSPageSize ? { path: `${shots}/fox-page.pdf` } : {}) });
      assert.deepEqual(pageSizes(pdf), [[612, 792]], `one upright Letter page (${JSON.stringify(opts)})`);
    }
    await page.emulateMedia({ media: null });
    // the back gesture closes it, and the app is as it was
    await page.goBack();
    await page.waitForSelector('.cr-print', { state: 'hidden' });
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('cr-print-open')), false);
    assert.equal(await page.evaluate(() => history.length), depth + 1);
    assert.equal(await page.locator('#craft-test[data-cr-state="home"]').isVisible(), true);
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).overflow), flow, 'the app scrolls again');

    // the color test page, closed with its Back button
    await page.click('[data-cr="print"][data-sheet="patches"]');
    await page.waitForSelector('.cr-print:not([hidden]) .cr-page[data-sheet="patches"] svg');
    assert.match(await page.locator('.cr-page').innerText(), /Color test/);
    await page.emulateMedia({ media: 'print' });
    assert.deepEqual(pageSizes(await page.pdf({ printBackground: true, preferCSSPageSize: true, ...(shots ? { path: `${shots}/color-test-page.pdf` } : {}) })), [[612, 792]]);
    await page.emulateMedia({ media: null });
    await page.click('[data-cr="print-close"]');
    await page.waitForSelector('.cr-print', { state: 'hidden' });
    await page.waitForFunction(() => !history.state?.kqCraft);
    assert.equal(await page.locator('#craft-test[data-cr-state="home"]').isVisible(), true);
    // leaving the page goes back to Test tools
    await page.click('[data-action="craft-back"]');
    await page.waitForSelector('[data-action="craft-open"]');
    assert.equal(await page.evaluate(() => localStorage.getItem('kidquest.v1')), page.kept, 'nothing saved');
    await ctx.close();
  }

  // ---------- 2. the live camera, and 3. a photo file ----------
  for (const [size, name, dpr] of [[TABLET, 'tablet', 1.5], [PHONE, 'phone', 2]]) {
    const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: dpr });
    await useTestDay(ctx);
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
    await ctx.addInitScript(stubs);
    const page = await open(ctx);
    if (shots && name === 'tablet') {
      await page.screenshot({ path: `${shots}/test-page-tablet.png`, fullPage: true });
      await page.click('[data-cr="print"][data-sheet="fox"]');
      await page.waitForSelector('.cr-print:not([hidden]) .cr-page svg');
      await page.screenshot({ path: `${shots}/print-view-fox-tablet.png` });
      await page.click('[data-cr="print-close"]');
      await page.waitForSelector('.cr-print', { state: 'hidden' });
    }
    await fakeCamera(page, [
      ['aside', 'fox', { fill: 0.95, tilt: 8, rot: 4, shift: [0, 1.8] }],
      ['fox', 'fox', { fill: 0.85, tilt: 10, rot: -3 }],
      ['patches', 'patches', { fill: 0.85, tilt: 9, rot: 2 }],
    ]);
    // the page's edge out of the picture: its squares light up, it asks to move back, and nothing is grabbed
    await page.evaluate(() => window.kqCam.setShot('aside'));
    await page.click('[data-cr="scan"]');
    await until(page, () => window.kqCraft().camera === 'live' && window.kqCraft().found === 5);
    const asked = await page.evaluate(() => window.kq.asked[0]);
    assert.deepEqual(asked.video.facingMode, 'environment');
    assert.deepEqual([asked.video.width.ideal, asked.video.height.ideal], [1920, 1080]);
    assert.equal(await page.evaluate(() => history.state?.kqCraft), 'cam');
    await until(page, () => document.querySelectorAll('.cr-dot.on').length === 5);
    await until(page, () => /Move back a little/.test(document.querySelector('[data-cr-hint]').textContent));
    assert.equal(await page.locator('.cr-cam video').evaluate((v) => v.muted && v.playsInline), true, 'a muted inline video');
    assert.equal((await state(page)).wake, true, 'the screen is kept awake');
    if (shots) await page.screenshot({ path: `${shots}/camera-${name}.png` });
    assert.equal((await state(page)).phase, 'home', 'nothing grabbed while the page is not all in view');

    // the whole page in view, held still: it grabs by itself and the fox comes to life
    await page.evaluate(() => window.kqCam.setShot('fox'));
    await until(page, () => window.kqCraft().found === 5);
    await until(page, () => window.kqCraft().phase === 'result');
    let st = await state(page);
    assert.equal(st.camera, 'closed');
    assert.equal(st.ok, true); assert.equal(st.page, 'oak-fox'); assert.equal(st.markers, 5); assert.equal(st.frames, 4);
    assert.equal(await page.evaluate(() => window.kq.tracks.every((t) => t.readyState === 'ended')), true, 'the camera is off');
    assert.equal(await page.evaluate(() => window.kq.released), await page.evaluate(() => window.kq.locks), 'the screen may sleep again');
    assert.equal(await page.evaluate(() => history.state?.kqCraft), undefined);
    await page.waitForSelector('[data-cr-result="animal"]');
    // both looks in crisp pixels: whole device pixels per sprite pixel
    for (const look of ['A', 'B']) {
      const c = await page.locator(`[data-sprite="${look}"] canvas`).evaluate((cv) => ({ w: cv.width, h: cv.height, css: cv.clientWidth, r: getComputedStyle(cv).imageRendering }));
      assert.ok(c.w % 128 === 0 || c.h % 128 === 0, `look ${look}: a whole scale (${c.w} x ${c.h})`);
      assert.ok(Math.abs(c.css * dpr - c.w) < 0.6, `look ${look}: one canvas pixel to a device pixel`);
      assert.equal(c.r, 'pixelated');
    }
    assert.equal(await page.locator('[data-box="name"] canvas').count(), 1);
    assert.equal(await page.locator('[data-box="snack"] canvas').count(), 1);
    // the fox walks: new poses keep coming, and the strip changes (a still pose can last a moment, so it waits for the change)
    const before = (await state(page)).steps;
    const pic = await page.locator('[data-walk] canvas').evaluate((cv) => cv.toDataURL());
    await until(page, (n) => window.kqCraft().steps >= n + 3, before);
    await until(page, (p) => document.querySelector('[data-walk] canvas').toDataURL() !== p, pic);
    await page.click('[data-cr="look"][data-look="B"]');
    assert.equal((await state(page)).look, 'B');
    await page.click('[data-cr="look"][data-look="A"]');
    // the numbers and the report
    assert.equal(await page.locator('[data-num="Black squares found"]').innerText(), '5 of 5');
    assert.equal(await page.locator('[data-num="Pictures used"]').innerText(), '4 of 4');
    assert.equal(await page.locator('[data-num="Camera size"]').innerText(), '1920 × 1080');
    assert.match(await page.locator('[data-num="Page read"]').innerText(), /Red fox \(page 3\)/);
    assert.match(await page.locator('[data-num="Packed size"]').innerText(), /^\d+ bytes$/);
    assert.match(await page.locator('[data-num="Time per step"]').innerText(), /find \d+.*total|find \d+/);
    await page.click('[data-cr="copy"]');
    await page.waitForFunction(() => document.querySelector('[data-copied]').textContent.includes('Copied'));
    const report = await page.evaluate(() => navigator.clipboard.readText());
    for (const want of [/Black squares found: 5 of 5/, /Page read: Red fox/, /From: live camera/, /Camera size: 1920 × 1080/, /Scan time: \d+ ms/, /Packed size: \d+ bytes/, /Colors \(look A\): \d+/, /Warnings: /, /Browser: /,
      /Live looks: \d+ in [\d.]+ s, \d+ ms each/, /First black square: [\d.]+ s/, /Whole page found: [\d.]+ s/, /Ready to grab: [\d.]+ s/,
      /Squares seen per look: 0: \d+, 1: \d+, 2: \d+, 3: \d+, 4: \d+, 5: [1-9]\d*/, /Hints shown: .*back \d+.*ready \d+/, /Camera focus: /]) assert.match(report, want);
    if (shots) {
      await page.locator('[data-walk] canvas').scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: `${shots}/result-fox-${name}.png`, fullPage: true });
    }

    // a photo file of the color test page: the boxes and their numbers
    const jpeg = Buffer.from(await page.evaluate(() => window.kqCam.jpeg('patches')), 'base64');
    await page.setInputFiles('#craft-test [data-cr-file="gallery"]', { name: 'page.jpg', mimeType: 'image/jpeg', buffer: jpeg });
    await page.waitForSelector('#craft-test[data-cr-state="result"] [data-cr-result="patches"]', { timeout: 60000 });
    st = await state(page);
    assert.equal(st.page, 'patches'); assert.equal(st.frames, 1);
    assert.equal(await page.locator('.cr-patch').count(), 42);
    assert.match(await page.locator('[data-num="From"]').innerText(), /photo/);
    assert.equal(await page.locator('[data-num="Photo size"]').innerText(), '1920 × 1080');
    const red = await page.locator('[data-patch="marker-red"] code').innerText();
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(red.slice(i, i + 2), 16));
    assert.ok(r > g + 40 && r > b + 40, `the red marker box reads red (${red})`);
    assert.equal(await page.locator('[data-patch="paper-red"].paper').count(), 1, 'a box left white reads as paper');
    await page.click('[data-cr="copy"]');
    await page.waitForFunction(() => document.querySelector('[data-copied]').textContent.includes('Copied'));
    assert.match(await page.evaluate(() => navigator.clipboard.readText()), /marker-red: #[0-9a-f]{6} rgb/);
    if (shots) await page.screenshot({ path: `${shots}/result-patches-${name}.png`, fullPage: true });

    // "Scan again" opens the camera, and Back closes it: the report then says how its looks went
    await page.evaluate(() => window.kqCam.setShot('aside'));
    await page.click('#craft-test [data-cr="again"]');
    // the stream's first look can still be the shot before; wait for a look at this one, which asks to move back
    await until(page, () => window.kqCraft().camera === 'live' && window.kqCraft().found === 5 && (window.kqLive()?.hints?.back || 0) > 0);
    await page.click('[data-cr="cam-close"]');
    await until(page, () => window.kqCraft().camera === 'closed');
    await page.waitForSelector('#craft-test [data-cr-result="failed"]');
    assert.match(await page.locator('[data-num="Page read"]').innerText(), /none \(closed\)/);
    assert.match(await page.locator('[data-num="Whole page found"]').innerText(), /^[\d.]+ s$/);
    assert.equal(await page.locator('[data-num="Ready to grab"]').innerText(), 'never');
    assert.match(await page.locator('[data-num="Hints shown"]').innerText(), /back \d+/);
    assert.equal(await page.evaluate(() => window.kq.tracks.every((t) => t.readyState === 'ended')), true);
    assert.equal(await page.evaluate(() => localStorage.getItem('kidquest.v1')), page.kept, 'nothing saved');
    await ctx.close();
  }

  // ---------- 4. no camera allowed, and no camera at all ----------
  for (const [err, want, retry] of [['NotAllowedError', /not allowed yet[\s\S]*allow the camera/i, true], ['NotFoundError', /No camera found/, false]]) {
    const ctx = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 2 });
    await useTestDay(ctx);
    await ctx.addInitScript(stubs);
    const page = await open(ctx);
    await page.evaluate((name) => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('no', name); }; }, err);
    await page.click('[data-cr="scan"]');
    await page.waitForSelector('.cr-cam [data-cam-msg]');
    assert.match(await page.locator('.cr-cam-msg').innerText(), want);
    assert.equal(await page.locator('.cr-cam-msg [data-cr="cam-retry"]').count(), retry ? 1 : 0);
    assert.equal(await page.locator('.cr-cam [data-cr-file="camera app"]').count(), 1, 'take a photo instead');
    assert.equal(await page.locator('.cr-cam [data-cr-file="gallery"]').count(), 1, 'pick a photo');
    if (shots && retry) await page.screenshot({ path: `${shots}/camera-refused-phone.png` });
    await page.goBack();
    await until(page, () => window.kqCraft().camera === 'closed');
    assert.equal(await page.locator('#craft-test[data-cr-state="home"]').isVisible(), true);
    await ctx.close();
  }
  assert.deepEqual(errors, []);
  console.log('crafttest: ok');
} finally {
  await browser.close();
  site.close();
}
