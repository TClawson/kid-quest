// Tokens on any screen of the game (js/station.js, js/stationrules.js tapScreen / outsideTap), with
// a stand-in NDEFReader (Chrome on Android's API, faked here).
// 1. NFC already allowed: the game reads tokens from the start, without asking. On the home screen
//    (before the page was ever touched) a token jumps into the station as a visit: Ava's bed starts
//    with its scene; "Touch the screen for sound" shows until the first touch, which starts the
//    song. ✕ goes back home without the PIN, the chore still in play. In Ben's village his token
//    jumps in too (the village music stops, his work song plays, the screen kept awake); ✕ goes
//    back to his village and its music. From his village Ava's second tap jumps back and
//    celebrates; Ben's chore is still in play, so the station stays; his second tap celebrates and
//    the game goes back to his village by itself. Ava's teeth started in his village and finished
//    from home goes back home by itself. Ava's piano token on home opens her piano timer, running
//    (no station, only the timer's seconds saved); on the timer screen tokens are ignored without
//    a word; from her village it opens again and carries on, the timer checks the chore off by
//    itself, and then the token says it's already done. An
//    unlinked token, a chore already done, an open PIN pad and Parents each get a toast and no
//    jump; so does the Chore tokens screen (part of Parents). Its Check a token and Link still
//    work (no jump), and after leaving the screen the game hears tokens again. The NFC test page reads with its own reader (no jump)
//    and the game's reader comes back after it. Hidden and shown again, the scan starts afresh.
//    The switch off: nothing is read outside the station (and a tap fed in directly does nothing);
//    the locked station still asks for the PIN. The switch on again: reading again.
// 2. NFC not allowed yet ('prompt'): the game never starts a scan by itself (so never prompts),
//    the Chore tokens screen says how to allow it, and once a parent's Check a token allows it the
//    game's listener takes over after that screen.
// Screenshots (412 x 915 at device scale 2.625) go to SHOTS_DIR (or previews/station-anywhere):
// sound-line.png, jump-village.png, party-visit.png, settings-switch.png.
// Run: node test/smoke/station-anywhere.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { serve } from '../helpers/serve.mjs';
import { emptyState, fallbackHash, addDays } from '../../js/logic.js';
import { TEST_DAY, useTestDay } from '../helpers/clock.mjs';

const out = (process.env.SHOTS_DIR || 'previews/station-anywhere').replace(/\/$/, '');
fs.mkdirSync(out, { recursive: true });
const PHONE = { width: 412, height: 915 };
const ALL = [0, 1, 2, 3, 4, 5, 6];
const task = (id, name, icon, extra = {}) => ({ id, name, icon, period: 'morning', days: ALL, verify: 'self', minutes: 0, ...extra });
const A = '04:aa:01', B = '04:bb:02', D = '04:dd:04', E = '04:ee:05', P = '04:99:07', X = '04:ff:99', U = '04:00:00';

const s = emptyState();
s.settings.pinHash = fallbackHash('kidquest:1234');
s.settings.sound = true;
s.settings.allowance = { start: addDays(TEST_DAY, 30), startFixed: true };
const kidBase = { startDate: '2024-01-01', seenUnlocks: [], seenMoves: [], owned: [], spent: 0 };
s.kids.push({
  ...kidBase, id: 'kid_ava', name: 'Ava', color: '#ff6b6b', buddy: { species: 'fox', outfit: { background: 'bg-meadow' } },
  tasks: [task('t_bed', 'Make bed', '🛏️', { house: 'bed' }), task('t_teeth', 'Brush teeth', '🪥', { house: 'teeth' }), task('t_sun', 'Sunday chore', '🧽', { days: [] }), task('t_piano', 'Piano practice', '🎹', { verify: 'parent', minutes: 30 })],
  tokens: { [A]: { task: 't_bed', song: 60 }, [D]: { task: 't_teeth', song: 120 }, [X]: { task: 't_sun', song: 120 }, [P]: { task: 't_piano', song: 120 } },
});
s.kids.push({
  ...kidBase, id: 'kid_ben', name: 'Ben', color: '#4dabf7', buddy: { species: 'panda', outfit: { background: 'bg-space' } },
  tasks: [task('t_toys', 'Toys away', '🧸', { verify: 'parent' }), task('t_bed2', 'Make bed', '🛏️')],
  tokens: { [B]: { task: 't_toys', song: 60 } },
});

const site = await serve('.');
const browser = await chromium.launch();
const errors = [];

// a stand-in NDEFReader with the NFC permission given (granted or prompt), and a stand-in wake lock
function fakeNfc(perm) {
  window.kq = { readers: [], scans: 0, aborted: 0, locks: 0, released: 0, perm };
  class FakeReader extends EventTarget {
    constructor() { super(); window.kq.readers.push(this); this.onreading = null; }
    async scan({ signal } = {}) {
      window.kq.scans += 1;
      this.signal = signal;
      signal?.addEventListener('abort', () => { window.kq.aborted += 1; });
    }
  }
  window.NDEFReader = FakeReader;
  window.kqTap = (serial) => {
    const r = window.kq.readers.find((x) => x.signal && !x.signal.aborted);
    if (!r) throw new Error('not reading');
    const ev = new Event('reading');
    ev.serialNumber = serial;
    ev.message = { records: [] };
    r.onreading?.(ev);
  };
  const query = navigator.permissions.query.bind(navigator.permissions);
  navigator.permissions.query = async (d) => (d.name === 'nfc' ? Object.assign(new EventTarget(), { state: window.kq.perm, onchange: null }) : query(d));
  const sentinel = () => {
    const t = new EventTarget();
    t.release = async () => { window.kq.released += 1; t.dispatchEvent(new Event('release')); };
    return t;
  };
  Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { window.kq.locks += 1; return sentinel(); } } });
  // Sound before the page was touched: the test browser plays sound straight away (and says the
  // page was already touched) whatever its autoplay flag says, so a stand-in holds sound back as a
  // phone's Chrome does: an AudioContext made before the first touch starts suspended, and
  // resume() does nothing until the page was touched (a real click, pointer or key event).
  let touched = false;
  for (const type of ['pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(type, (e) => { if (e.isTrusted) touched = true; }, true);
  const Real = window.AudioContext;
  window.AudioContext = class extends Real {
    constructor(...a) { super(...a); if (!touched) super.suspend(); }
    resume() { return touched ? super.resume() : new Promise(() => {}); }
  };
}

async function open(perm) {
  const ctx = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 2.625 });
  await ctx.addInitScript(fakeNfc, perm);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_|net::/.test(m.text())) errors.push(m.text()); });
  await useTestDay(page, { time: '07:30' });
  await page.goto(site.url);
  // the app's own saves would undo the seeding: they go nowhere (the switch's own key still keeps)
  await page.evaluate((x) => {
    localStorage.setItem('kidquest.v1', JSON.stringify(x));
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (k !== 'kidquest.v1') set.call(this, k, v); };
  }, s);
  await page.reload();
  await page.waitForSelector('[data-action="open-kid"]');
  return { ctx, page };
}

const station = (page) => page.evaluate(async () => (await import('./js/station.js')).stationState());
const rec = (page, kid, taskId) => page.evaluate(async ([k, t]) => {
  const { state } = await import('./js/ctx.js');
  const { dateKey } = await import('./js/logic.js');
  return state.log[dateKey()]?.[k]?.tasks?.[t] ?? null;
}, [kid, taskId]);
const kq = (page) => page.evaluate(() => ({ ...window.kq, readers: window.kq.readers.length }));
const view = (page) => page.evaluate(async () => { const { ui } = await import('./js/ctx.js'); return { view: ui.view, kidId: ui.kidId }; });
const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 10_000 });
const untilStation = (page, test) => until(page, async (src) => {
  const st = (await import('./js/station.js')).stationState();
  return new Function('st', `return ${src}`)(st); // eslint-disable-line no-new-func
}, test);
// a dialog the village may open by itself (a celebration) is closed, so it doesn't stand in the way
const closeDialogs = (page) => page.evaluate(() => { for (let i = 0; i < 5; i += 1) document.querySelector('#modal:not([hidden]) [data-action="modal-close"]')?.click(); });
const toastText = async (page) => (await page.locator('.toast').count() ? page.locator('.toast').last().innerText() : '');
const clearToasts = (page) => page.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));
// opens Parents › Settings from the home screen
async function settings(page) {
  await page.click('[data-action="parent"]');
  for (const d of '1234') await page.click(`#modal [data-pin="${d}"]`);
  await page.click('[data-action="tab"][data-tab="settings"]');
  await page.waitForSelector('[data-station-card="ready"]');
}
// opens Settings › Buddy station › Tokens (the Chore tokens screen) from Settings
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
    await page.evaluate(async () => (await import('./js/ctx.js')).actions.home()); // the Menu's Switch kid
  } else if (v.view === 'parent') await page.click('[data-action="parent-exit"]');
  await page.waitForSelector('[data-action="open-kid"]');
}
async function openKid(page, id) {
  await toHome(page);
  await page.click(`[data-action="open-kid"][data-id="${id}"]`);
  await page.waitForSelector('.screen.kid .village');
  await page.waitForTimeout(400);
  await closeDialogs(page);
}

try {
  // ---------- 1. NFC already allowed ----------
  {
    const { ctx, page } = await open('granted');
    const tap = async (serial) => { await page.evaluate((x) => window.kqTap(x), serial); await page.waitForTimeout(60); };
    const wait = (ms) => page.clock.fastForward(ms);

    // the game reads tokens from the start, on the home screen, without a tap
    await untilStation(page, "st.reader === 'anywhere' && st.reading");
    assert.equal((await kq(page)).scans, 1);

    // a tap on home (the page never touched): the station opens as a visit and Ava's bed starts
    await tap(A);
    await page.waitForSelector('.screen.station[data-station-visit] [data-station-working="kid_ava"] canvas.bs-scene[data-role="bed"]');
    let st = await station(page);
    assert.equal(st.visit, 'home');
    assert.equal(st.playing.length, 1);
    assert.deepEqual(Object.keys(await rec(page, 'kid_ava', 't_bed')), ['startedAt'], 'one chore\'s record: startedAt only');
    await until(page, () => window.kq.locks >= 1);
    assert.equal((await station(page)).wake, true, 'the screen kept awake in a visit');
    // sound is held back until the page is touched: a small line says so
    assert.equal(st.sound, 'suspended', 'no touch yet, so the browser holds the sound back');
    await page.waitForSelector('[data-station-sound]');
    assert.match(await page.locator('[data-station-sound]').innerText(), /Touch the screen for sound/);
    await untilStation(page, 'st.music'); // the work song is waiting to be heard
    await wait(3000);
    await page.screenshot({ path: `${out}/sound-line.png` });
    // the first touch starts it, and the line goes
    await page.mouse.click(206, 640);
    await untilStation(page, "st.sound === 'running' && !st.soundHeld && st.music");
    await page.waitForSelector('[data-station-sound]', { state: 'detached' });
    assert.equal((await station(page)).open, true, 'a touch on the station opens nothing');

    // ✕ goes back home, no PIN; the chore stays in play; the wake lock is let go
    await page.click('[data-action="station-exit"]');
    await page.waitForSelector('[data-action="open-kid"]');
    assert.equal(await page.locator('#modal:not([hidden]) .pin').count(), 0, 'no PIN for a visit');
    st = await station(page);
    assert.equal(st.open, false);
    assert.equal(st.visit, '');
    assert.equal(st.wake, false);
    assert.equal(st.reader, 'anywhere');
    await until(page, () => window.kq.released >= 1);
    assert.deepEqual(Object.keys(await rec(page, 'kid_ava', 't_bed')), ['startedAt'], 'still in play');

    // Ben's village: his music plays; his token jumps in, the village music stops for his work song
    await openKid(page, 'kid_ben');
    await untilStation(page, 'st.music');
    const jump = await page.evaluate(async (x) => {
      window.kqTap(x);
      const st1 = (await import('./js/station.js')).stationState();
      return { open: st1.open, music: st1.music };
    }, B);
    assert.deepEqual(jump, { open: true, music: false }, 'the village music stops as the station opens');
    await page.waitForSelector('.screen.station[data-station-visit] [data-station-working="kid_ben"] canvas.bs-scene[data-role="generic"]');
    assert.equal((await station(page)).visit, 'kid');
    await untilStation(page, "st.music && st.lead === 'kid_ben'");
    await until(page, () => window.kq.locks >= 2);
    await wait(4000);
    await page.screenshot({ path: `${out}/jump-village.png` });
    // ✕: back to Ben's village, with its music
    await page.click('[data-action="station-exit"]');
    await page.waitForSelector('.screen.kid .village');
    assert.deepEqual(await view(page), { view: 'kid', kidId: 'kid_ben' });
    await untilStation(page, '!st.open && st.music');
    await until(page, () => window.kq.released >= 2);

    // from Ben's village, 20 s on, Ava's second tap jumps back in and celebrates
    await wait(21_000);
    await closeDialogs(page);
    await tap(A);
    await page.waitForSelector('.screen.station[data-station-visit] [data-station-party="kid_ava"] canvas.bs-scene[data-mode="finish"]');
    const bed = await rec(page, 'kid_ava', 't_bed');
    assert.equal(bed.status, 'done');
    assert.equal(bed.by, 'token');
    st = await station(page);
    assert.equal(st.visit, 'kid');
    assert.equal(st.playing.length, 1, 'Ben\'s chore still in play');
    await wait(1500);
    await page.screenshot({ path: `${out}/party-visit.png` });
    // the party is over, but Ben's toys is still in play: the station stays
    await wait(4000);
    await page.waitForSelector('[data-station-party]', { state: 'detached' });
    await page.waitForSelector('[data-station-working="kid_ben"]');
    assert.equal((await station(page)).open, true, 'another kid still working: the visit stays');
    // Ben's second tap in the station: his party, and then back to his village by itself
    await tap(B);
    await page.waitForSelector('[data-station-party="kid_ben"]');
    assert.equal((await rec(page, 'kid_ben', 't_toys')).status, 'pending');
    await wait(5600);
    await page.waitForSelector('.screen.kid .village');
    assert.deepEqual(await view(page), { view: 'kid', kidId: 'kid_ben' });
    st = await station(page);
    assert.equal(st.open, false);
    assert.equal(st.wake, false);
    assert.equal(st.reader, 'anywhere');

    // Ava's teeth: started in Ben's village, finished from home; the game goes back home by itself
    await wait(6000);
    await closeDialogs(page);
    await tap(D);
    await page.waitForSelector('.screen.station [data-station-working="kid_ava"] canvas.bs-scene[data-role="teeth"]');
    await page.click('[data-action="station-exit"]');
    await page.waitForSelector('.screen.kid .village');
    await toHome(page);
    await wait(21_000);
    await tap(D);
    await page.waitForSelector('.screen.station [data-station-party="kid_ava"]');
    assert.equal((await station(page)).visit, 'home');
    await wait(5600);
    await page.waitForSelector('[data-action="open-kid"]');
    assert.equal((await view(page)).view, 'home');
    assert.equal((await rec(page, 'kid_ava', 't_teeth')).status, 'done');

    // Ava's piano token on home: her piano timer opens and runs, no station, nothing saved but its seconds
    await wait(6000);
    await clearToasts(page);
    await tap(P);
    await page.waitForSelector('.screen.timer [data-action="timer-pause"]');
    assert.equal(await page.evaluate(async () => (await import('./js/ctx.js')).ui.taskId), 't_piano');
    assert.deepEqual(await view(page), { view: 'timer', kidId: 'kid_ava' });
    assert.equal((await station(page)).open, false, 'a piano token never opens the station');
    assert.equal(await page.locator('#timer-left').innerText(), '30:00');
    await wait(3000);
    await until(page, () => document.getElementById('timer-left').textContent !== '30:00');
    assert.notEqual(await page.locator('#timer-ring').getAttribute('style'), '--p:0', 'the ring fills');
    const piano = await rec(page, 'kid_ava', 't_piano');
    assert.equal(piano.status, 'inprogress');
    assert.ok(piano.seconds > 0 && piano.startedAt === undefined, JSON.stringify(piano));
    // the piano timer: tokens ignored, not a word (its own token too)
    await wait(6000);
    await tap(P);
    await tap(B); // Ben's toys is done and waiting for a parent: it would be a toast anywhere else
    await tap(E);
    await tap(U);
    assert.equal((await view(page)).view, 'timer');
    assert.equal(await page.locator('.screen.timer [data-action="timer-pause"]').count(), 1, 'the timer keeps going');
    assert.equal((await station(page)).open, false);
    assert.equal(await page.locator('.toast').count(), 0, 'no toast on the timer');
    await page.click('[data-action="timer-back"]');
    await page.waitForSelector('.screen.kid');
    // from her village: the timer opens again and carries on from where it was
    await closeDialogs(page);
    await wait(6000);
    await tap(P);
    await page.waitForSelector('.screen.timer [data-action="timer-pause"]');
    assert.notEqual(await page.locator('#timer-left').innerText(), '30:00', 'it carries on');
    // the minutes done: the timer checks it off as always (a parent checks piano: later)
    await wait(30 * 60_000);
    await page.click('#modal [data-action="pin-later"]');
    await page.waitForSelector('.screen.kid');
    assert.equal((await rec(page, 'kid_ava', 't_piano')).status, 'pending');
    // the piano token now: already done, a toast and no timer
    await wait(6000);
    await closeDialogs(page);
    await clearToasts(page);
    await tap(P);
    assert.match(await toastText(page), /Ava, that one's already done/);
    assert.equal((await view(page)).view, 'kid');
    assert.equal((await station(page)).open, false);
    await toHome(page);

    // home: an unlinked token, a chore already done, a chore not on today's list: a toast, no jump
    await wait(6000);
    await tap(U);
    assert.match(await toastText(page), /isn't linked yet/);
    await tap(A);
    assert.match(await toastText(page), /Ava, that one's already done/);
    await tap(X);
    assert.match(await toastText(page), /isn't on today's list/);
    assert.equal((await station(page)).open, false);
    assert.equal(await rec(page, 'kid_ava', 't_sun'), null);
    // an open PIN pad: "finish this first"; Parents: "close Parents first"
    await wait(6000);
    await page.click('[data-action="parent"]');
    await page.waitForSelector('#modal .pin');
    await tap(A);
    assert.match(await toastText(page), /Finish this first/);
    for (const d of '1234') await page.click(`#modal [data-pin="${d}"]`);
    await page.waitForSelector('.screen.parent');
    await wait(6000);
    await tap(A);
    assert.match(await toastText(page), /Close Parents first/);
    assert.equal((await station(page)).open, false);

    // the Chore tokens screen: a token there is Parents too; Check a token takes the reader (no
    // jump), Link still links
    await page.click('[data-action="tab"][data-tab="settings"]');
    await tokensScreen(page);
    await page.waitForSelector('[data-station-tokens] [data-station-anywhere]:checked');
    assert.equal(await page.locator('[data-station-reading]').count(), 0, 'the screen reads only after the parent\'s tap');
    await wait(6000);
    await clearToasts(page);
    await tap(A);
    assert.match(await toastText(page), /Close Parents first/);
    assert.equal((await station(page)).open, false);
    await clearToasts(page);
    await page.evaluate(() => document.querySelector('[data-station-anywhere]').scrollIntoView({ block: 'center' }));
    await page.screenshot({ path: `${out}/settings-switch.png` });
    await page.click('[data-action="station-read"]');
    await page.waitForSelector('[data-station-reading]');
    assert.equal((await station(page)).reader, 'card');
    await wait(6000);
    await tap(A);
    assert.match(await page.locator('[data-station-last]').innerText(), /Ava's 🛏️ Make bed/);
    await page.click('[data-action="station-kid"][data-kid="kid_ben"]');
    await page.click('[data-action="station-add"][aria-expanded="false"]');
    await page.click('[data-action="station-link"][data-kid="kid_ben"][data-task="t_bed2"]');
    await page.waitForSelector('[data-station-hold]');
    await tap(E);
    await page.waitForSelector('[data-station-last]:has-text("Linked")');
    assert.equal((await station(page)).open, false, 'the card\'s taps never open the station');
    const scans = (await kq(page)).scans;
    // leaving the screen: the game hears tokens again (the same scan, handed back)
    await page.click('[data-action="station-tokens-back"]');
    await page.waitForSelector('[data-station-card="ready"]');
    await untilStation(page, "st.reader === 'anywhere' && st.reading");
    assert.equal((await kq(page)).scans, scans, 'the scan is handed back, not started again');
    await toHome(page);
    await wait(6000);
    await tap(E);
    await page.waitForSelector('.screen.station [data-station-working="kid_ben"]');
    await page.click('[data-action="station-exit"]');
    await page.waitForSelector('[data-action="open-kid"]');

    // the NFC test page reads with its own reader: no jump; the game's reader comes back after
    await settings(page);
    if (await page.locator('[data-action="test-tools"][aria-expanded="false"]').count()) await page.click('[data-action="test-tools"]');
    await page.click('[data-action="nfc-open"]');
    await page.waitForSelector('[data-nfc-state="scanning"]');
    st = await station(page);
    assert.equal(st.reader, 'none');
    assert.equal(st.reading, false, 'the game\'s scan stepped aside');
    await wait(6000);
    await tap(B);
    await page.waitForSelector('.nfc-serial');
    assert.match(await page.locator('.nfc-last').innerText(), /04:bb:02/);
    assert.equal((await station(page)).open, false);
    await page.click('[data-action="nfc-back"]');
    await untilStation(page, "st.reader === 'anywhere' && st.reading");

    // hidden and shown again: the scan starts afresh
    const before = await kq(page);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await until(page, (n) => window.kq.scans > n, before.scans);
    await untilStation(page, "st.reader === 'anywhere' && st.reading");
    assert.ok((await kq(page)).aborted > before.aborted, 'the old scan was let go');

    // the switch off: nothing read outside the station, kept on this device
    await tokensScreen(page);
    await page.uncheck('[data-station-anywhere]');
    await untilStation(page, "st.reader === 'none' && !st.reading && !st.anywhere");
    assert.equal(await page.evaluate(() => localStorage.getItem('kidquest.tokensAnywhere')), '0');
    assert.match(await page.locator('[data-station-anywhere-note]').innerText(), /Off/);
    await toHome(page);
    await wait(6000);
    await clearToasts(page);
    await assert.rejects(page.evaluate(() => window.kqTap('04:dd:04')), /not reading/);
    // a tap fed straight in (as a hardware reader would) does nothing either: no jump, no toast
    await page.evaluate(async () => (await import('./js/station.js')).onTap('04:bb:02'));
    await page.evaluate(async () => (await import('./js/station.js')).onTap('04:00:00'));
    assert.equal((await station(page)).open, false);
    assert.equal(await page.locator('.toast').count(), 0);
    // the locked station still reads, and still asks for the PIN
    await settings(page);
    await page.click('[data-action="station-start"]');
    await page.waitForSelector('.screen.station:not([data-station-visit]) [data-station-working="kid_ben"]');
    await untilStation(page, "st.open && st.reader === 'station' && st.reading");
    assert.equal((await station(page)).visit, '');
    await page.click('[data-action="station-exit"]');
    await page.waitForSelector('#modal .pin');
    assert.equal((await station(page)).open, true);
    for (const d of '1234') await page.click(`#modal [data-pin="${d}"]`);
    await page.waitForSelector('[data-station-card="ready"]');
    await untilStation(page, "!st.open && st.reader === 'none' && !st.reading");
    // on again: reading again
    await tokensScreen(page);
    await page.check('[data-station-anywhere]');
    await untilStation(page, "st.reader === 'anywhere' && st.reading && st.anywhere");
    await ctx.close();
  }

  // ---------- 2. NFC not allowed yet: the game never asks ----------
  {
    const { ctx, page } = await open('prompt');
    await page.waitForTimeout(800);
    await page.clock.fastForward(3000);
    assert.equal((await kq(page)).scans, 0, 'no scan, so no prompt, from opening the game');
    assert.equal((await kq(page)).readers, 0);
    await openKid(page, 'kid_ava');
    await toHome(page);
    assert.equal((await kq(page)).scans, 0);
    await settings(page);
    await tokensScreen(page);
    assert.match(await page.locator('[data-station-anywhere-note]').innerText(), /Tap Check a token once to allow NFC/);
    assert.equal((await kq(page)).scans, 0, 'opening Settings and the tokens screen asks nothing');
    // the parent's tap on Check a token is where Chrome would ask; allowed, the game's listener takes over after
    await page.evaluate(() => { window.kq.perm = 'granted'; });
    await page.click('[data-action="station-read"]');
    await page.waitForSelector('[data-station-reading]');
    assert.equal((await kq(page)).scans, 1);
    await page.click('[data-action="station-tokens-back"]');
    await page.click('[data-action="tab"][data-tab="today"]');
    await untilStation(page, "st.reader === 'anywhere' && st.reading");
    await toHome(page);
    await page.evaluate(() => window.kqTap('04:aa:01'));
    await page.waitForSelector('.screen.station[data-station-visit] [data-station-working="kid_ava"]');
    await ctx.close();
  }
} finally {
  await browser.close();
  await site.close();
}
assert.deepEqual(errors, []);
console.log('tokens on any screen ok');
