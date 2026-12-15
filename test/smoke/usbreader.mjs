// The USB token reader (js/usbreader.js, js/reader.js, js/stationrules.js readTokenText) on the
// Raspberry Pi station: a 1280 x 720 landscape screen in desktop Chromium, which has Web Serial
// and no Web NFC. A stand-in navigator.serial (no NDEFReader) gives one fake Raspberry Pi Pico
// whose readable stream the test feeds the Pico's own lines into; its requestPort works only
// inside a user gesture (as Chromium's device picker does), and nothing may ever be written.
// 1. Nothing allowed yet: opening the game asks for nothing and opens no port. Parents › Settings:
//    the Buddy station card says the reader isn't connected; its Chore tokens screen offers
//    "Connect the token reader". That tap asks once (vendor 0x2E8A), opens the port at 115200
//    baud with DTR set, and the screen checks tokens: noise lines are ignored, an unlinked token
//    says so; Link, then a TOKEN line links Ava's bed ("on the reader"); a TOKEN line cut across
//    chunks with CR LF names Ava's piano token. Leaving the screen hands the same port to the
//    game's listener.
// 2. Tokens on any screen: in Ava's village a TOKEN line starts her bed in the station (a visit);
//    "still here" lines once a second for 8 seconds are no second tap; GONE, then TOKEN once the
//    20 second rule has passed, checks it off, and the game goes back to her village by itself.
//    Hidden and shown again, the port stays open and keeps reading.
// 3. The locked station takes TOKEN lines (Ben's toys starts; Ava's piano token waves). Unplugged
//    (the stream ends, then a disconnect): the station says the reader isn't found; plugged in
//    again (a connect): reading comes back with no prompt and Ben's second tap checks it off. The
//    same on the Chore tokens screen.
// 4. Reloaded with the reader already allowed: the game reads straight away, with no tap and no
//    prompt, and a token jumps into the station.
// Screenshots (1280 x 720 at device scale 1) go to SHOTS_DIR (or previews/usbreader).
// Run: node test/smoke/usbreader.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { serve } from '../helpers/serve.mjs';
import { emptyState, fallbackHash, addDays } from '../../js/logic.js';
import { TEST_DAY, useTestDay } from '../helpers/clock.mjs';

const out = (process.env.SHOTS_DIR || 'previews/usbreader').replace(/\/$/, '');
fs.mkdirSync(out, { recursive: true });
const PI = { width: 1280, height: 720 };
const ALL = [0, 1, 2, 3, 4, 5, 6];
const task = (id, name, icon, extra = {}) => ({ id, name, icon, period: 'morning', days: ALL, verify: 'self', minutes: 0, ...extra });
const A = '04:aa:01:02', B = '04:bb:02:03', D = '04:dd:04:05', P = '04:99:07:08', U = '04:00:00:00';

const s = emptyState();
s.settings.pinHash = fallbackHash('kidquest:1234');
s.settings.sound = true;
s.settings.allowance = { start: addDays(TEST_DAY, 30), startFixed: true };
const kidBase = { startDate: '2024-01-01', seenUnlocks: [], seenMoves: [], owned: [], spent: 0 };
s.kids.push({
  ...kidBase, id: 'kid_ava', name: 'Ava', color: '#ff6b6b', buddy: { species: 'fox', outfit: { background: 'bg-meadow' } },
  tasks: [task('t_bed', 'Make bed', '🛏️', { house: 'bed' }), task('t_teeth', 'Brush teeth', '🪥', { house: 'teeth' }), task('t_piano', 'Piano practice', '🎹', { verify: 'parent', minutes: 30 })],
  tokens: { [P]: { task: 't_piano', song: 120 }, [D]: { task: 't_teeth', song: 120 } },
});
s.kids.push({
  ...kidBase, id: 'kid_ben', name: 'Ben', color: '#4dabf7', buddy: { species: 'panda', outfit: { background: 'bg-space' } },
  tasks: [task('t_toys', 'Toys away', '🧸', { verify: 'parent' })],
  tokens: { [B]: { task: 't_toys', song: 60 } },
});

// A stand-in Web Serial with one Raspberry Pi Pico (no Web NFC here, as on the Pi's Chromium).
// The site's permission for it lasts across a reload (sessionStorage), as Chromium remembers it.
function fakeSerial() {
  delete window.NDEFReader;
  const kq = { requests: 0, noGesture: 0, filters: null, opens: 0, closes: 0, baud: 0, signals: [], writes: 0, plugged: true, granted: sessionStorage.getItem('kq.granted') === '1' };
  window.kq = kq;
  const serial = new EventTarget();
  class FakePort extends EventTarget {
    constructor() { super(); this.readable = null; this.ctrl = null; }
    getInfo() { return { usbVendorId: 0x2E8A, usbProductId: 0x0009 }; }
    async open({ baudRate } = {}) {
      if (!kq.plugged) throw new DOMException('Failed to open serial port.', 'NetworkError');
      if (this.readable) throw new DOMException('The port is already open.', 'InvalidStateError');
      kq.opens += 1;
      kq.baud = baudRate;
      this.readable = new ReadableStream({ start: (c) => { this.ctrl = c; } });
    }
    get writable() { return this.readable ? { getWriter: () => { kq.writes += 1; throw new Error('the game must never write to the reader'); }, locked: false } : null; }
    async setSignals(sig) { kq.signals.push(sig); }
    async close() {
      if (!this.readable) throw new DOMException('The port is already closed.', 'InvalidStateError');
      if (this.readable.locked) throw new TypeError('Cannot close a locked stream');
      kq.closes += 1;
      this.readable = null;
      this.ctrl = null;
    }
  }
  const port = new FakePort();
  serial.getPorts = async () => (kq.granted && kq.plugged ? [port] : []);
  serial.requestPort = async ({ filters } = {}) => {
    kq.requests += 1;
    kq.filters = filters;
    // Chromium shows its device picker only from a tap
    if (!navigator.userActivation?.isActive) { kq.noGesture += 1; throw new DOMException('Must be handling a user gesture to show a permission request.', 'SecurityError'); }
    if (!kq.plugged) throw new DOMException('No port selected by the user.', 'NotFoundError');
    kq.granted = true;
    sessionStorage.setItem('kq.granted', '1');
    return port;
  };
  Object.defineProperty(Navigator.prototype, 'serial', { configurable: true, get: () => serial });
  const fire = (type) => { const ev = new Event(type); Object.defineProperty(ev, 'target', { value: port }); serial.dispatchEvent(ev); };
  // the Pico prints text (bytes, cut wherever the test likes)
  window.kqSend = (text) => {
    if (!port.ctrl) throw new Error('the port is not open');
    port.ctrl.enqueue(new TextEncoder().encode(text));
  };
  window.kqReading = () => Boolean(port.readable?.locked);
  window.kqUnplug = () => { kq.plugged = false; try { port.ctrl?.close(); } catch { /* closed */ } fire('disconnect'); };
  window.kqPlug = () => { kq.plugged = true; fire('connect'); };
}

const site = await serve('.');
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];

const station = (page) => page.evaluate(async () => (await import('./js/station.js')).stationState());
const kq = (page) => page.evaluate(() => ({ ...window.kq }));
const view = (page) => page.evaluate(async () => { const { ui } = await import('./js/ctx.js'); return { view: ui.view, kidId: ui.kidId }; });
const rec = (page, kid, taskId) => page.evaluate(async ([k, t]) => {
  const { state } = await import('./js/ctx.js');
  const { dateKey } = await import('./js/logic.js');
  return state.log[dateKey()]?.[k]?.tasks?.[t] ?? null;
}, [kid, taskId]);
const tokens = (page, kid) => page.evaluate(async (k) => (await import('./js/ctx.js')).state.kids.find((x) => x.id === k).tokens || {}, kid);
const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 10_000 });
const untilStation = (page, test) => until(page, async (src) => {
  const st = (await import('./js/station.js')).stationState();
  return new Function('st', `return ${src}`)(st); // eslint-disable-line no-new-func
}, test);
const closeDialogs = (page) => page.evaluate(() => { for (let i = 0; i < 5; i += 1) document.querySelector('#modal:not([hidden]) [data-action="modal-close"]')?.click(); });
const noSideways = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

async function open(ctx) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_|net::/.test(m.text())) errors.push(m.text()); });
  await useTestDay(page, { time: '07:30' });
  await page.goto(site.url);
  // the app's own saves would undo the seeding: they go nowhere (other keys still keep)
  await page.evaluate((x) => {
    localStorage.setItem('kidquest.v1', JSON.stringify(x));
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (k !== 'kidquest.v1') set.call(this, k, v); };
  }, s);
  await page.reload();
  await page.waitForSelector('[data-action="open-kid"]');
  return page;
}
async function settings(page) {
  await page.click('[data-action="parent"]');
  for (const d of '1234') await page.click(`#modal [data-pin="${d}"]`);
  await page.click('[data-action="tab"][data-tab="settings"]');
  await page.waitForSelector('[data-station-card="ready"]');
}
async function tokensScreen(page) {
  await page.click('[data-action="station-tokens"]');
  await page.waitForSelector('.screen.tokens [data-station-tokens]');
}
async function toHome(page) {
  let v = await view(page);
  if (v.view === 'home') return;
  if (v.view === 'tokens') { await page.click('[data-action="station-tokens-back"]'); v = await view(page); }
  if (v.view === 'kid') {
    await closeDialogs(page);
    await page.evaluate(async () => (await import('./js/ctx.js')).actions.home());
  } else if (v.view === 'parent') await page.click('[data-action="parent-exit"]');
  await page.waitForSelector('[data-action="open-kid"]');
}

try {
  const ctx = await browser.newContext({ viewport: PI, deviceScaleFactor: 1 });
  await ctx.addInitScript(fakeSerial);
  let page = await open(ctx);
  const send = async (text) => { await page.evaluate((x) => window.kqSend(x), text); await page.waitForTimeout(60); };
  const wait = (ms) => page.clock.fastForward(ms);
  assert.equal(await page.evaluate(() => 'NDEFReader' in window || !('serial' in navigator)), false, 'Web Serial and no Web NFC');

  // ---------- 1. connecting the reader, and linking with it ----------
  await page.waitForTimeout(500);
  await wait(3000);
  let k = await kq(page);
  assert.equal(k.requests, 0, 'opening the game asks for nothing');
  assert.equal(k.opens, 0);
  await settings(page);
  assert.match(await page.locator('[data-station-status]').innerText(), /3 tokens linked for 2 kids · Reader not connected yet/);
  assert.equal(await page.locator('[data-station-card="ready"] [data-action="station-start"]:not([disabled])').count(), 1);
  assert.ok(await noSideways(page), 'nothing sideways in Settings');
  await page.locator('.station-card').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `${out}/1-settings-card.png` });
  await tokensScreen(page);
  assert.equal(await page.locator('[data-action="station-connect"]').count(), 1, 'Connect the token reader');
  assert.equal(await page.locator('[data-action="station-read"]').count(), 0, 'no Check a token before a reader is connected');
  assert.match(await page.locator('[data-station-reader]').innerText(), /Reader not connected yet/);
  assert.match(await page.locator('[data-station-anywhere-note]').innerText(), /Tap Connect the token reader once/);
  assert.match(await page.locator('[data-station-how] p').textContent(), /holds a chore token on the reader/);
  assert.equal((await kq(page)).requests, 0, 'opening the screen asks for nothing');
  await page.screenshot({ path: `${out}/2-tokens-connect.png` });
  // the parent's tap: Chromium's device picker (once), the port opened, DTR set, reading
  await page.click('[data-action="station-connect"]');
  await page.waitForSelector('[data-station-tokens] [data-station-reading]');
  k = await kq(page);
  assert.equal(k.requests, 1);
  assert.equal(k.noGesture, 0);
  assert.deepEqual(k.filters, [{ usbVendorId: 0x2E8A }]);
  assert.equal(k.opens, 1);
  assert.equal(k.baud, 115200);
  assert.deepEqual(k.signals, [{ dataTerminalReady: true }]);
  assert.match(await page.locator('[data-station-reader]').innerText(), /Reader connected/);
  assert.equal(await page.locator('[data-action="station-connect"]').count(), 0);
  assert.equal((await station(page)).reader, 'card');
  // the Pico's greeting is ignored; an unlinked token says so
  await send('Buddy station token reader test\r\nReader found on the I2C0 socket - chip version 0x15\r\nHold a token on the reader.\r\n');
  assert.equal(await page.locator('[data-station-last]').count(), 0, 'noise lines read nothing');
  await send(`TOKEN ${A.toUpperCase()}\r\n`);
  await page.waitForSelector('[data-station-last]');
  assert.match(await page.locator('[data-station-last]').innerText(), /isn't linked/);
  // Link Ava's bed, then the token on the reader
  await send('GONE\r\n');
  await page.click('[data-action="station-add"][aria-expanded="false"]');
  await page.click('[data-action="station-link"][data-kid="kid_ava"][data-task="t_bed"]');
  await page.waitForSelector('[data-station-hold]');
  assert.match(await page.locator('[data-station-hold]').innerText(), /Hold the token for Ava's 🛏️ Make bed on the reader/);
  await send(`TOKEN ${A}\r\n`);
  await page.waitForSelector('[data-station-last]:has-text("Linked")');
  assert.deepEqual((await tokens(page, 'kid_ava'))[A], { task: 't_bed', song: 60 });
  // the piano token, its line cut across three chunks: it starts the timer
  await send('GONE\r\n');
  await send('TOK');
  await send(`EN ${P}\r`);
  await send('\n');
  assert.match(await page.locator('[data-station-last]').innerText(), /Ava's 🎹 Piano practice \(it starts the timer\)/);
  assert.ok(await noSideways(page), 'nothing sideways on the tokens screen');
  await page.screenshot({ path: `${out}/3-tokens-linked.png` });
  // leaving the screen: the game's listener has the same port, nothing asked again
  await send('GONE\r\n');
  await page.click('[data-action="station-tokens-back"]');
  await untilStation(page, "st.reader === 'anywhere' && st.reading");
  assert.match(await page.locator('[data-station-status]').innerText(), /4 tokens linked for 2 kids · Reader connected/);
  k = await kq(page);
  assert.equal(k.opens, 1, 'the port is handed over, not opened again');
  assert.equal(k.requests, 1);

  // ---------- 2. tokens on any screen ----------
  await toHome(page);
  await page.click('[data-action="open-kid"][data-id="kid_ava"]');
  await page.waitForSelector('.screen.kid .village');
  await page.waitForTimeout(400);
  await closeDialogs(page);
  await wait(6000);
  await send(`TOKEN ${A}\r\n`);
  await page.waitForSelector('.screen.station[data-station-visit] [data-station-working="kid_ava"]');
  assert.deepEqual(Object.keys(await rec(page, 'kid_ava', 't_bed')), ['startedAt']);
  assert.equal((await station(page)).visit, 'kid');
  // resting on the reader for 8 seconds: "still here" once a second is no second tap
  for (let i = 1; i <= 8; i += 1) { await wait(1000); await send(`  still here: ${i} of ${i} reads\r\n`); }
  let st = await station(page);
  assert.equal(st.playing.length, 1);
  assert.equal(st.party, null);
  assert.equal(st.msg, '', 'a resting token is not even a wave');
  assert.deepEqual(Object.keys(await rec(page, 'kid_ava', 't_bed')), ['startedAt']);
  await page.screenshot({ path: `${out}/4-visit-working.png` });
  // lifted, and back once the 20 second rule has passed: checked off
  await send('GONE\r\n');
  await wait(13_000);
  await send(`TOKEN ${A}\r\n`);
  await page.waitForSelector('[data-station-party="kid_ava"]');
  const bed = await rec(page, 'kid_ava', 't_bed');
  assert.equal(bed.status, 'done');
  assert.equal(bed.by, 'token');
  await send('GONE\r\n');
  await wait(5600);
  await page.waitForSelector('.screen.kid .village');
  assert.deepEqual(await view(page), { view: 'kid', kidId: 'kid_ava' });
  // hidden and shown again: the same port keeps reading (no new open, nothing asked)
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(300);
  await untilStation(page, "st.reader === 'anywhere' && st.reading");
  k = await kq(page);
  assert.equal(k.opens, 1);
  assert.equal(k.closes, 0);
  assert.equal(k.requests, 1);

  // ---------- 3. the locked station; unplugged and plugged in again ----------
  await toHome(page);
  await settings(page);
  await page.click('[data-action="station-start"]');
  await page.waitForSelector('.screen.station:not([data-station-visit])');
  await untilStation(page, "st.open && st.reader === 'station' && st.reading");
  await wait(6000);
  await send(`TOKEN ${B}\r\n`);
  await page.waitForSelector('[data-station-working="kid_ben"]');
  assert.deepEqual(Object.keys(await rec(page, 'kid_ben', 't_toys')), ['startedAt']);
  await send('GONE\r\n');
  await send(`TOKEN ${P}\r\n`);
  assert.equal((await station(page)).msg, '👋 Ava, 🎹 Piano practice starts from your own screen.');
  await send('GONE\r\n');
  await page.screenshot({ path: `${out}/5-station.png` });
  // unplugged: the stream ends and a disconnect comes; the station says so
  await page.evaluate(() => window.kqUnplug());
  await untilStation(page, '!st.reading');
  await page.waitForSelector('.screen.station .bs-reader .listen-error');
  assert.match(await page.locator('.screen.station .bs-reader').innerText(), /Reader not found: plug it into a USB port/);
  assert.match(await page.locator('[data-action="station-allow"]').innerText(), /Connect the token reader/);
  assert.equal((await station(page)).open, true, 'the station stays');
  await page.screenshot({ path: `${out}/6-station-unplugged.png` });
  // plugged in again: reading comes back by itself, with no prompt
  await page.evaluate(() => window.kqPlug());
  await untilStation(page, 'st.reading');
  await page.waitForSelector('.screen.station .bs-reader', { state: 'detached' });
  k = await kq(page);
  assert.equal(k.requests, 1, 'no prompt');
  assert.equal(k.opens, 2);
  await wait(21_000);
  await send(`TOKEN ${B}\r\n`);
  await page.waitForSelector('[data-station-party="kid_ben"]');
  assert.equal((await rec(page, 'kid_ben', 't_toys')).status, 'pending');
  await send('GONE\r\n');
  await page.click('[data-action="station-exit"]');
  for (const d of '1234') await page.click(`#modal [data-pin="${d}"]`);
  await page.waitForSelector('[data-station-card="ready"]');
  await untilStation(page, "!st.open && st.reader === 'anywhere' && st.reading");
  // the same on the Chore tokens screen
  await tokensScreen(page);
  await page.evaluate(() => window.kqUnplug());
  await page.waitForSelector('[data-station-reader]:has-text("Reader not found")');
  assert.match(await page.locator('[data-station-tokens] .listen-error').innerText(), /plug it into a USB port/);
  assert.equal(await page.locator('[data-action="station-connect"]').count(), 1, 'Connect is there again');
  assert.match(await page.locator('[data-station-anywhere-note]').innerText(), /Plug it back in/);
  await page.screenshot({ path: `${out}/7-tokens-unplugged.png` });
  await page.evaluate(() => window.kqPlug());
  await page.waitForSelector('[data-station-reader]:has-text("Reader connected")');
  await untilStation(page, "st.reader === 'anywhere' && st.reading");
  assert.equal((await kq(page)).requests, 1, 'still no prompt');
  assert.equal(await page.evaluate(() => window.kqReading()), true);

  // ---------- 4. reloaded with the reader already allowed ----------
  assert.equal((await kq(page)).writes, 0, 'nothing written to the reader');
  await page.reload();
  await page.waitForSelector('[data-action="open-kid"]');
  await untilStation(page, "st.reader === 'anywhere' && st.reading");
  k = await kq(page);
  assert.equal(k.requests, 0, 'no prompt after a reload');
  assert.equal(k.opens, 1);
  await wait(6000);
  await send(`TOKEN ${D}\r\n`);
  await page.waitForSelector('.screen.station[data-station-visit] [data-station-working="kid_ava"]');
  assert.equal((await kq(page)).writes, 0, 'nothing written to the reader');
  await ctx.close();
} finally {
  await browser.close();
  await site.close();
}
assert.deepEqual(errors, []);
console.log('usb token reader ok');
