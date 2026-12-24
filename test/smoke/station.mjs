// The buddy station (js/station.js, js/nfc.js, js/stationrules.js), behind the parent PIN.
// 1. A browser with no Web NFC and no Web Serial (so no USB token reader, usbreader.js): Parents ›
//    Settings › Buddy station says so and offers nothing.
// 2. With a stand-in NDEFReader (Chrome on Android's API, faked here) and NFC already allowed:
//    the Buddy station card in Settings is one line and two buttons; its Tokens button opens the
//    Chore tokens screen (one kid at a time), where Check a token reads tokens (an unlinked token says so); Link then a tap links a token
//    to a kid's chore (one field of that kid sent); a linked token says what it is; the song
//    length changes; a timer chore (piano) links with no song length and its token says it starts
//    the timer. The station opens dark with the buddies resting
//    and the screen kept awake. First tap: the chore starts (startedAt only, one chore's record
//    sent), the buddy fills the screen inside a ring that fills as the song's time runs. A resting
//    token read every second does nothing. A second tap under 20 s waves. A second kid starts a
//    chore that a parent checks: both work at once. The first song's time is up: a full ring
//    ('over'), the buddy still working and the other kid's song now. The second kid's tap, with
//    time left, checks it off (waiting for a parent, by 'token') with a flourish; the first kid's
//    music then keeps going on its own past its time, until the cap (OVER_MS): then quiet, the
//    music stops and the buddy hums. Its second tap still checks it off (done, by 'token'), with a
//    dance. Done, not-today and unlinked tokens wave or puzzle; the piano token waves ("starts from
//    your own screen"), saves nothing and the station stays. A chore starts again: the ring at
//    about 40% and once its time is up (ring-40.png, ring-over.png). Leaving takes the PIN (Cancel
//    keeps the station). The parents' Today view says "Done with a token" and how long it took,
//    and "Started" for a chore in play. The day changing drops a chore in play.
//    Chore scenes (js/stationscenes.js): every chore in play shows one, never a swaying buddy.
//    Ava's bed and teeth are linked to the house ('bed', 'teeth'), Ben's toys is not. Ava's ring
//    shows the buddy making the bed in its room (a 64 x 64 canvas, not blank, centred in the ring
//    at 4 CSS px an art pixel alone and 3 with Ben working too); the picture moves on with the
//    clock; over and quiet still get their classes; her second tap shows the scene's finish beat in
//    a full ring in the party card. Ben's toys (no house link) shows the general helper scene
//    (role 'generic') in his ring, and its finish beat in his party card.
// 3. The same scenes on a 412 x 860 phone at device scale 2.625 (the family's likely phone):
//    scene-work.png, scene-two.png, scene-over.png, scene-quiet.png, scene-finish.png; then Ben's
//    books away (house 'books', one of the newer scenes): scene-books.png.
// Screenshots go to SHOTS_DIR (or previews/station).
// Run: node test/smoke/station.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { serve } from '../helpers/serve.mjs';
import { emptyState, fallbackHash, addDays } from '../../js/logic.js';
import { TEST_DAY, useTestDay } from '../helpers/clock.mjs';

const out = (process.env.SHOTS_DIR || 'previews/station').replace(/\/$/, '');
fs.mkdirSync(out, { recursive: true });
const PHONE = { width: 412, height: 860 };
const ALL = [0, 1, 2, 3, 4, 5, 6];
const task = (id, name, icon, extra = {}) => ({ id, name, icon, period: 'morning', days: ALL, verify: 'self', minutes: 0, ...extra });

const s = emptyState();
s.settings.pinHash = fallbackHash('kidquest:1234');
s.settings.sound = true;
s.settings.allowance = { start: addDays(TEST_DAY, 30), startFixed: true };
const kidBase = { startDate: '2024-01-01', seenUnlocks: [], seenMoves: [], owned: [], spent: 0 };
s.kids.push({
  ...kidBase, id: 'kid_ava', name: 'Ava', color: '#ff6b6b', buddy: { species: 'fox', outfit: { background: 'bg-meadow' } },
  tasks: [task('t_bed', 'Make bed', '🛏️', { house: 'bed' }), task('t_teeth', 'Brush teeth', '🪥', { house: 'teeth' }), task('t_sun', 'Sunday chore', '🧽', { days: [] }), task('t_piano', 'Piano practice', '🎹', { verify: 'parent', minutes: 30 })],
});
s.kids.push({
  ...kidBase, id: 'kid_ben', name: 'Ben', color: '#4dabf7', buddy: { species: 'panda', outfit: { background: 'bg-space' } },
  tasks: [task('t_toys', 'Toys away', '🧸', { verify: 'parent' }), task('t_bed2', 'Make bed', '🛏️')],
});

const site = await serve('.');
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];

async function open(ctx, st = s) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_|net::/.test(m.text())) errors.push(m.text()); });
  await useTestDay(page, { time: '07:30' });
  await page.goto(site.url);
  await page.evaluate((x) => { localStorage.setItem('kidquest.v1', JSON.stringify(x)); Storage.prototype.setItem = () => {}; }, st);
  await page.reload();
  await page.waitForSelector('[data-action="parent"]');
  await page.click('[data-action="parent"]');
  for (const d of '1234') await page.click(`#modal [data-pin="${d}"]`);
  await page.click('[data-action="tab"][data-tab="settings"]');
  return page;
}

// the app's own state, from its modules (the same instances the page runs)
const rec = (page, kid, taskId) => page.evaluate(async ([k, t]) => {
  const { state } = await import('./js/ctx.js');
  const { dateKey } = await import('./js/logic.js');
  return state.log[dateKey()]?.[k]?.tasks?.[t] ?? null;
}, [kid, taskId]);
const tokens = (page, kid) => page.evaluate(async (k) => (await import('./js/ctx.js')).state.kids.find((x) => x.id === k).tokens || {}, kid);
// what the family would be sent by the next save: snapshot before, plan after
const snap = (page) => page.evaluate(async () => {
  const { state } = await import('./js/ctx.js');
  const { splitState } = await import('./js/store.js');
  window.kqBefore = splitState(state);
});
// (the app's redraw also refreshes each kid's derived day summary, kid.daily, after any chore
// changes, as it does for every check-off; that is left out here, so the plan is the tap's own)
const plan = (page) => page.evaluate(async () => {
  const { state } = await import('./js/ctx.js');
  const { splitState, diffDocs, planWrites } = await import('./js/store.js');
  const after = splitState(state);
  const writes = JSON.parse(JSON.stringify(planWrites(diffDocs(window.kqBefore, after), window.kqBefore, after)));
  return writes
    .map((w) => (w.fields ? { ...w, fields: w.fields.filter(([f]) => !(w.path.startsWith('kids/') && ['daily', 'today'].includes(f[0]))) } : w))
    .filter((w) => !w.fields || w.fields.length);
});
const station = (page) => page.evaluate(async () => (await import('./js/station.js')).stationState());
// the Chore tokens screen shows one kid at a time: pick the kid's chip, and open the list of
// chores without a token when the button isn't among those with one
async function showKid(page, kid) {
  if (!await page.locator(`[data-action="station-kid"][data-kid="${kid}"][aria-pressed="true"]`).count()) await page.click(`[data-action="station-kid"][data-kid="${kid}"]`);
  await page.waitForSelector(`[data-station-kid="${kid}"]`);
}
async function clickLink(page, kid, taskId) {
  await showKid(page, kid);
  const btn = `[data-action="station-link"][data-kid="${kid}"][data-task="${taskId}"]`;
  if (!await page.locator(btn).count()) await page.click('[data-action="station-add"][aria-expanded="false"]');
  await page.click(btn);
}
// how full a kid's ring is (its --p, 0 to 1)
const ringP = (page, kid) => page.locator(`[data-station-ring="${kid}"]`).evaluate((el) => Number(el.style.getPropertyValue('--p')));
// a chore scene's canvas pixels, once the station has drawn the frame for the page's time now:
// its size, how many colours, and a hash of the picture (null when there is no such canvas)
const scenePic = (page, sel) => page.evaluate(async (q) => {
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const c = document.querySelector(q);
  if (!c) return null;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  const colours = new Set();
  let hash = 0;
  for (let i = 0; i < d.length; i += 4) {
    const v = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
    if (d[i + 3]) colours.add(v);
    hash = (Math.imul(hash, 31) + v + d[i + 3]) | 0;
  }
  return { w: c.width, h: c.height, colours: colours.size, hash };
}, sel);
// a scene canvas's box and its ring's: the scene is a whole number of CSS px an art pixel, centred
async function sceneFit(page, card) {
  const scene = await page.locator(`${card} canvas.bs-scene`).boundingBox();
  const ring = await page.locator(`${card} .bs-ring`).boundingBox();
  assert.equal(scene.width, scene.height);
  assert.ok(Number.isInteger(scene.width / 64), `${card}: whole CSS px an art pixel (${scene.width})`);
  assert.ok(Math.abs(scene.x + scene.width / 2 - (ring.x + ring.width / 2)) < 0.6 && Math.abs(scene.y + scene.height / 2 - (ring.y + ring.height / 2)) < 0.6, `${card}: centred ${JSON.stringify([scene, ring])}`);
  assert.ok(ring.width - scene.width >= 16 && ring.width - scene.width <= 30, `${card}: the ring's band round the scene ${ring.width - scene.width}`);
  return scene.width / 64;
}
// a stand-in NDEFReader (Chrome on Android's API) with NFC allowed, and a stand-in wake lock
function fakeNfc() {
  window.kq = { readers: [], scans: 0, aborted: 0, locks: 0, released: 0 };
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
  navigator.permissions.query = async (d) => (d.name === 'nfc' ? Object.assign(new EventTarget(), { state: 'granted', onchange: null }) : query(d));
  const sentinel = () => {
    const t = new EventTarget();
    t.release = async () => { window.kq.released += 1; t.dispatchEvent(new Event('release')); };
    return t;
  };
  Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { window.kq.locks += 1; return sentinel(); } } });
}

try {
  // ---------- 1. a browser with no Web NFC and no Web Serial (no USB token reader either) ----------
  {
    const ctx = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 2 });
    await ctx.addInitScript(() => { delete Navigator.prototype.serial; });
    const page = await open(ctx);
    await page.waitForSelector('[data-station-card="unsupported"]');
    assert.match(await page.locator('.station-card').innerText(), /can't read chore tokens/);
    assert.equal(await page.locator('.station-card button').count(), 0, 'nothing to press without NFC');
    await ctx.close();
  }

  // ---------- 2. a stand-in NDEFReader ----------
  const ctx = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 2 });
  await ctx.addInitScript(fakeNfc);
  const page = await open(ctx);
  const tap = async (serial) => { await page.evaluate((x) => window.kqTap(x), serial); await page.waitForTimeout(50); };
  const wait = (ms) => page.clock.fastForward(ms);
  const A = '04:aa:01', B = '04:bb:02', C = '04:cc:03', D = '04:dd:04', P = '04:99:07', X = '04:ff:99';

  // Settings: the Buddy station card is one line and two buttons; Start waits for a linked token
  await page.waitForSelector('[data-station-card="ready"]');
  assert.match(await page.locator('[data-station-status]').innerText(), /No tokens linked yet/);
  assert.equal(await page.locator('[data-station-card="ready"] [data-action="station-link"]').count(), 0, 'no chores listed in Settings');
  assert.equal(await page.locator('[data-action="station-start"][disabled]').count(), 1, 'Start waits for a linked token');
  assert.ok((await page.locator('.station-card').boundingBox()).height < 260, 'the card is small');
  // the Chore tokens screen reads once the parent taps Check a token; an unlinked token says so
  await page.click('[data-action="station-tokens"]');
  await page.waitForSelector('.screen.tokens [data-station-tokens]');
  assert.equal(await page.evaluate(() => window.kq.scans), 0, 'opening Settings and the tokens screen reads nothing');
  // nobody has a token yet: the first kid, with the chores without a token listed
  assert.equal(await page.locator('[data-action="station-kid"][aria-pressed="true"]').getAttribute('data-kid'), 'kid_ava');
  assert.equal(await page.locator('[data-action="station-add"]').getAttribute('aria-expanded'), 'true');
  assert.equal(await page.locator('[data-station-how]:not([open])').count(), 1, 'How the station works starts closed');
  await page.click('[data-action="station-read"]');
  await page.waitForSelector('[data-station-tokens] [data-station-reading]');
  assert.equal(await page.locator('[data-action="station-link"][data-kid="kid_ava"][data-task="t_piano"]').count(), 1, 'a timer chore takes a token too');
  await tap(X);
  assert.match(await page.locator('[data-station-last]').innerText(), /isn't linked/);

  // link Ava's bed: one field of Ava is sent
  await snap(page);
  await clickLink(page, 'kid_ava', 't_bed');
  await page.waitForSelector('[data-station-hold]');
  assert.match(await page.locator('[data-station-hold]').innerText(), /Ava's 🛏️ Make bed/);
  await tap(A);
  await page.waitForSelector('[data-station-last]:has-text("Linked")');
  assert.deepEqual(await tokens(page, 'kid_ava'), { [A]: { task: 't_bed', song: 60 } });
  assert.deepEqual(await plan(page), [{ path: 'kids/kid_ava', op: 'update', fields: [[['tokens', A], { task: 't_bed', song: 60 }]] }]);
  // the bed moves up among the chores with a token; the list of the others stays open for the next
  await page.waitForSelector('[data-station-kid="kid_ava"] > .bs-link.linked[data-task="t_bed"]');
  assert.equal(await page.locator('[data-station-add-list] [data-task="t_bed"]').count(), 0);
  assert.equal(await page.locator('[data-action="station-add"]').getAttribute('aria-expanded'), 'true');
  // teeth, then Ben's toys (a chore a parent checks) and Ben's bed; a token on the wrong chore moves
  await clickLink(page, 'kid_ava', 't_teeth');
  await tap(C);
  await clickLink(page, 'kid_ben', 't_toys');
  await tap(C);
  assert.match(await page.locator('[data-station-last]').innerText(), /moved from Ava's/);
  assert.deepEqual(Object.keys(await tokens(page, 'kid_ava')), [A]);
  await clickLink(page, 'kid_ben', 't_toys');
  await page.waitForTimeout(5100); // let the five-second rule pass for C (the clock runs on)
  await page.click('[data-action="station-link-cancel"]');
  await clickLink(page, 'kid_ava', 't_teeth');
  await tap(D);
  await clickLink(page, 'kid_ben', 't_toys');
  await tap(B);
  // Ben's toys: C and B both linked now; unlink both, link B alone
  assert.match(await page.locator('.bs-link.linked[data-task="t_toys"]').innerText(), /2 tokens/);
  await page.click('[data-action="station-unlink"][data-kid="kid_ben"][data-task="t_toys"]');
  assert.deepEqual(await tokens(page, 'kid_ben'), {});
  await clickLink(page, 'kid_ben', 't_toys');
  await tap(B);
  // Ava's sunday chore isn't on today's list: link the spare X to it
  await clickLink(page, 'kid_ava', 't_sun');
  await tap(X);
  // Ava's piano: linked like any chore, with no song length; its row says it starts the timer
  await clickLink(page, 'kid_ava', 't_piano');
  await tap(P);
  await page.waitForSelector('.bs-link.linked[data-task="t_piano"] [data-station-timer]');
  assert.equal(await page.locator('[data-station-song][data-task="t_piano"]').count(), 0, 'no song length for a timer chore');
  assert.deepEqual((await tokens(page, 'kid_ava'))[P], { task: 't_piano', song: 120 });
  // the kid chips count each kid's tokens
  assert.match(await page.locator('[data-action="station-kid"][data-kid="kid_ava"]').innerText(), /Ava\s*4/);
  assert.match(await page.locator('[data-action="station-kid"][data-kid="kid_ben"]').innerText(), /Ben\s*1/);
  // a linked token says what it is; the song length changes
  await page.waitForTimeout(5100);
  await tap(A);
  assert.match(await page.locator('[data-station-last]').innerText(), /Ava's 🛏️ Make bed \(1 min song\)/);
  await tap(P);
  assert.match(await page.locator('[data-station-last]').innerText(), /Ava's 🎹 Piano practice \(it starts the timer\)/);
  await showKid(page, 'kid_ben');
  await page.selectOption('[data-station-song][data-task="t_toys"]', '60');
  assert.equal((await tokens(page, 'kid_ben'))[B].song, 60);
  // "How the station works" stays open through a redraw once the parent opens it
  await page.click('[data-station-how] summary');
  await tap(B);
  await page.waitForSelector('[data-station-last]:has-text("Ben\'s")');
  assert.equal(await page.locator('[data-station-how][open]').count(), 1);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'nothing sideways');
  await page.screenshot({ path: `${out}/1-link-tokens.png`, fullPage: true });
  // back to Settings: the screen's reading ends there; the card counts the tokens
  await page.click('[data-action="station-tokens-back"]');
  await page.waitForSelector('[data-station-card="ready"]');
  assert.equal((await station(page)).reader, 'anywhere');
  assert.match(await page.locator('[data-station-status]').innerText(), /5 tokens linked for 2 kids/);

  // ---------- the station ----------
  await page.click('[data-action="station-start"]');
  await page.waitForSelector('.screen.station.rest');
  assert.equal(await page.locator('[data-station-rest]').count(), 2, 'both buddies resting');
  await page.waitForFunction(() => window.kq.locks >= 1);
  let st = await station(page);
  assert.equal(st.reading, true);
  assert.equal(st.wake, true);
  assert.equal(await page.locator('.screen.station [data-action]:not([data-action="station-exit"])').count(), 0, 'nothing on the station opens another screen');
  await page.screenshot({ path: `${out}/2-at-rest.png` });

  // first tap: Ava's bed starts; only startedAt, only that chore's record
  await snap(page);
  await tap(A);
  await page.waitForSelector('[data-station-working="kid_ava"]');
  const bed = await rec(page, 'kid_ava', 't_bed');
  assert.deepEqual(Object.keys(bed), ['startedAt']);
  const p1 = await plan(page);
  assert.equal(p1.length, 1);
  assert.match(p1[0].path, /^days\/\d{4}-\d\d-\d\d_kid_ava$/);
  assert.equal(JSON.stringify(p1[0]).includes('t_teeth'), false);
  assert.deepEqual(p1[0].op === 'merge' ? Object.keys(p1[0].data.entry.tasks) : p1[0].fields.map(([f]) => f.join('.')), p1[0].op === 'merge' ? ['t_bed'] : ['entry.tasks.t_bed']);
  assert.match(await page.locator('[data-station-working="kid_ava"]').innerText(), /Make bed/);
  // Ava's bed is linked to the house: the buddy makes the bed in its room inside the ring, no swaying buddy
  const avaScene = '[data-station-working="kid_ava"] canvas.bs-scene';
  assert.equal(await page.locator('[data-station-working="kid_ava"] .bs-ring[role="img"] + canvas.bs-scene').count(), 1, 'the scene sits in its ring');
  assert.equal(await page.locator('[data-station-working="kid_ava"] canvas.live-buddy').count(), 0, 'no swaying buddy');
  assert.equal(await page.locator(avaScene).getAttribute('role'), 'img');
  assert.equal(await page.locator(avaScene).getAttribute('aria-label'), 'Ava\'s buddy, making the bed');
  const pic0 = await scenePic(page, avaScene);
  assert.deepEqual([pic0.w, pic0.h], [64, 64]);
  assert.ok(pic0.colours >= 24, `the scene is drawn (${pic0.colours} colours)`);
  assert.equal(await sceneFit(page, '[data-station-working="kid_ava"]'), 4, 'one kid: 4 CSS px an art pixel');
  assert.match(await page.locator('[data-station-ring="kid_ava"]').getAttribute('aria-label'), /seconds of song left/);
  const p0 = await ringP(page, 'kid_ava');
  assert.ok(p0 < 0.05, `the ring starts empty (${p0})`);
  await page.screenshot({ path: `${out}/3-one-working.png` });

  // a token resting on the phone, read every second for a minute: nothing more
  // (and the scene moves on with the clock)
  const pics = new Set([pic0.hash]);
  for (let i = 0; i < 6; i += 1) { await wait(1000); await tap(A); pics.add((await scenePic(page, avaScene)).hash); }
  assert.ok(pics.size >= 3, `the scene moves on with the clock (${pics.size} pictures in 7 s)`);
  st = await station(page);
  assert.equal(st.playing.length, 1);
  assert.equal(st.party, null);
  assert.equal(st.msg, '', 'a resting token is not even a wave');
  assert.deepEqual(Object.keys(await rec(page, 'kid_ava', 't_bed')), ['startedAt']);

  // lifted, then a second tap too soon (under 20 s): a wave
  await wait(6000);
  await tap(A);
  assert.match((await station(page)).msg, /Keep going/);
  assert.equal((await rec(page, 'kid_ava', 't_bed')).status, undefined);

  // Ben starts toys (a chore a parent checks): two kids at once, Ava's song plays first
  await wait(6000);
  await tap(B);
  await page.waitForSelector('[data-station-working="kid_ben"]');
  assert.equal(await page.locator('.bs-big').count(), 2);
  // Ben's toys has no house link: the general helper scene in his ring, no swaying buddy
  const benScene = '[data-station-working="kid_ben"] canvas.bs-scene';
  assert.equal(await page.locator('[data-station-working="kid_ben"] .bs-ring[role="img"] + canvas.bs-scene[data-role="generic"]').count(), 1, 'Ben\'s helper scene sits in its ring');
  assert.equal(await page.locator('.bs-stage canvas.live-buddy').count(), 0, 'no swaying buddy on the stage');
  assert.equal(await page.locator(benScene).getAttribute('aria-label'), 'Ben\'s buddy, doing the chore');
  assert.ok((await scenePic(page, benScene)).colours >= 24, 'the helper scene is drawn');
  assert.equal(await sceneFit(page, '[data-station-working="kid_ben"]'), 3);
  assert.equal(await sceneFit(page, '[data-station-working="kid_ava"]'), 3, 'two kids: 3 CSS px an art pixel');
  assert.equal(await page.locator('.bs-big.lead').getAttribute('data-station-working'), 'kid_ava');
  assert.equal((await station(page)).lead, 'kid_ava');
  // Ava's ring fills as her song's time runs (about 18 s of 60 now)
  const p1r = await ringP(page, 'kid_ava');
  assert.ok(p1r > p0 + 0.2 && p1r < 0.5, `Ava's ring grows (${p0} -> ${p1r})`);
  await wait(2000);
  assert.ok(await ringP(page, 'kid_ava') > p1r, 'and keeps growing between redraws');
  // Ava taps teeth while her bed is in play: a wave and which token is in play
  await tap(D);
  assert.match((await station(page)).msg, /Ava, finish 🛏️ Make bed first/);
  // two rings fit the phone side by side or stacked, nothing off the screen
  for (const k of ['kid_ava', 'kid_ben']) {
    const box = await page.locator(`[data-station-working="${k}"] .bs-orbit`).boundingBox();
    const sub = await page.locator(`[data-station-working="${k}"] .bs-sub`).boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= PHONE.width && box.y >= 0 && sub.y + sub.height <= PHONE.height, `${k}'s ring on screen ${JSON.stringify([box, sub])}`);
  }
  await page.screenshot({ path: `${out}/4-two-working.png` });

  // Ava's 1-minute song's time is up: a full ring, still working (not humming), Ben's song now
  await wait(43_000);
  await page.waitForSelector('[data-station-working="kid_ava"].over');
  assert.equal(await page.locator('[data-station-working="kid_ava"].humming').count(), 0);
  assert.ok((await scenePic(page, avaScene)).colours >= 24, 'the scene goes on past the song\'s time');
  assert.equal(await ringP(page, 'kid_ava'), 1, 'the ring stays full');
  assert.match(await page.locator('[data-station-ring="kid_ava"]').getAttribute('aria-label'), /time is up/);
  assert.match(await page.locator('[data-station-working="kid_ava"] .bs-sub').innerText(), /Tap again when it's done/);
  assert.equal(await page.locator('.bs-big.lead').getAttribute('data-station-working'), 'kid_ben', 'Ben\'s song now');
  st = await station(page);
  assert.equal(st.phases.kid_ava, 'over');
  assert.equal(st.lead, 'kid_ben');
  await page.screenshot({ path: `${out}/5-over-two.png` });

  // Ben's second tap, while his song still plays: waiting for a parent, with a flourish
  await tap(B);
  const toys = await rec(page, 'kid_ben', 't_toys');
  assert.equal(toys.status, 'pending');
  assert.equal(toys.by, 'token');
  assert.equal((await station(page)).party.flourish, true);
  assert.match(await page.locator('[data-station-party]').innerText(), /a parent will check it/);
  // Ben's toys: the helper scene's finish beat in a full ring, no cheering buddy
  const benFin = '[data-station-party="kid_ben"] canvas.bs-scene[data-mode="finish"][data-role="generic"]';
  assert.equal(await page.locator(benFin).count(), 1, 'the helper\'s finish in the party card');
  assert.equal(await page.locator('[data-station-party="kid_ben"] canvas.live-buddy').count(), 0, 'no cheering buddy');
  assert.equal(await page.locator(benFin).getAttribute('aria-label'), 'Ben\'s buddy, all done!');
  assert.ok((await scenePic(page, benFin)).colours >= 24, 'the helper\'s finish is drawn');
  await wait(5500);
  await page.waitForSelector('[data-station-party]', { state: 'detached' });

  // Ava alone, past her song's time: her music keeps going
  st = await station(page);
  assert.equal(st.phases.kid_ava, 'over');
  assert.equal(st.lead, 'kid_ava', 'the music is still wanted after the song\'s time is up');
  assert.equal(st.music, true, 'and playing');
  await page.waitForSelector('[data-station-working="kid_ava"].over.lead');
  await wait(5 * 60_000);
  assert.equal((await station(page)).lead, 'kid_ava', 'still going five minutes on');

  // ten minutes past the song's time (OVER_MS), no second tap: the music stops, Ava hums and waits
  await wait(5 * 60_000);
  await page.waitForSelector('[data-station-working="kid_ava"].humming');
  assert.equal(await page.locator('[data-station-working="kid_ava"].over').count(), 0);
  assert.equal(await ringP(page, 'kid_ava'), 1);
  assert.match(await page.locator('[data-station-working="kid_ava"] .bs-sub').innerText(), /Humming/);
  assert.equal(await page.locator(avaScene).getAttribute('aria-label'), 'Ava\'s buddy, humming by the bed');
  assert.ok((await scenePic(page, avaScene)).colours >= 24, 'the scene, quiet');
  st = await station(page);
  assert.equal(st.phases.kid_ava, 'quiet');
  assert.equal(st.lead, null);
  assert.equal(st.music, false, 'the music stopped');
  await page.screenshot({ path: `${out}/5-humming.png` });

  // second tap, quiet: Ava's bed done with a token, a dance
  await snap(page);
  await tap(A);
  const done = await rec(page, 'kid_ava', 't_bed');
  assert.equal(done.status, 'done');
  assert.equal(done.by, 'token');
  assert.ok(done.took >= 660_000 && done.took < 700_000, `took ${done.took}`);
  const p2 = await plan(page);
  assert.equal(p2.length, 1);
  // (and the day's chore list, so a chore added later doesn't change this day)
  assert.deepEqual(p2[0].fields.map(([f]) => f.join('.')), ['entry.tasks.t_bed', 'entry.scheduled']);
  st = await station(page);
  assert.equal(st.party.kidId, 'kid_ava');
  assert.equal(st.party.flourish, false, 'the song\'s time was up: no extra flourish');
  assert.equal(st.playing.length, 0);
  await page.waitForSelector('[data-station-party="kid_ava"]');
  assert.match(await page.locator('[data-station-party]').innerText(), /done!/);
  // the bed scene's finish beat in a full ring, not the cheering buddy
  const finScene = '[data-station-party="kid_ava"] canvas.bs-scene[data-mode="finish"]';
  assert.equal(await page.locator(finScene).count(), 1, 'the finish scene in the party card');
  assert.equal(await page.locator('[data-station-party="kid_ava"] canvas.live-buddy').count(), 0, 'no cheering buddy');
  assert.equal(await page.locator('[data-station-party="kid_ava"] .bs-ring').getAttribute('style'), '--p:1');
  assert.match(await page.locator(finScene).getAttribute('aria-label'), /Ava's buddy, the bed is made/);
  assert.equal(await sceneFit(page, '[data-station-party="kid_ava"]'), 4);
  const fin = new Set();
  for (let i = 0; i < 4; i += 1) {
    const pic = await scenePic(page, finScene);
    assert.ok(pic.colours >= 24, `the finish is drawn (${pic.colours} colours)`);
    fin.add(pic.hash);
    if (i === 1) await page.screenshot({ path: `${out}/6-celebrate.png` });
    await wait(500);
  }
  assert.ok(fin.size >= 2, `the finish beat moves (${fin.size} pictures in 2 s)`);
  await wait(3500);
  await page.waitForSelector('[data-station-party]', { state: 'detached' });

  // done, not today and unlinked tokens: waves and a puzzled look, nothing saved
  await wait(6000);
  await tap(A);
  assert.match((await station(page)).msg, /already done/);
  await tap(X);
  assert.match((await station(page)).msg, /isn't on today's list/);
  await tap('04:00:00');
  assert.match((await station(page)).msg, /isn't linked yet/);
  assert.equal(await rec(page, 'kid_ava', 't_sun'), null);
  // the piano token: a wave and a line, the locked station opens nothing else
  await tap(P);
  assert.equal((await station(page)).msg, '👋 Ava, 🎹 Piano practice starts from your own screen.');
  assert.equal(await page.evaluate(async () => (await import('./js/ctx.js')).ui.view), 'station');
  assert.equal(await page.locator('.screen.station:not([data-station-visit])').count(), 1);
  assert.equal(await rec(page, 'kid_ava', 't_piano'), null, 'nothing saved');

  // Ava starts teeth (a 2-minute song): in play when a parent looks. The ring at about 40%, and
  // once its time is up
  await tap(D);
  await page.waitForSelector('[data-station-working="kid_ava"]');
  await wait(48_000);
  assert.equal(await page.locator('[data-station-working="kid_ava"] canvas.bs-scene').getAttribute('aria-label'), 'Ava\'s buddy, brushing its teeth');
  const p40 = await ringP(page, 'kid_ava');
  assert.ok(Math.abs(p40 - 0.4) < 0.02, `the ring at 40% (${p40})`);
  await page.screenshot({ path: `${out}/ring-40.png` });
  await wait(75_000);
  await page.waitForSelector('[data-station-working="kid_ava"].over');
  assert.equal((await station(page)).lead, 'kid_ava');
  await page.screenshot({ path: `${out}/ring-over.png` });

  // leaving takes the PIN; Cancel keeps the station
  await page.click('[data-action="station-exit"]');
  await page.click('#modal [data-pin="cancel"]');
  assert.equal((await station(page)).open, true);
  await page.click('[data-action="station-exit"]');
  for (const d of '9999') await page.click(`#modal [data-pin="${d}"]`);
  assert.equal((await station(page)).open, true, 'a wrong PIN keeps the station');
  await page.click('#modal [data-pin="cancel"]');
  await page.click('[data-action="station-exit"]');
  for (const d of '1234') await page.click(`#modal [data-pin="${d}"]`);
  await page.waitForSelector('.screen.parent');
  st = await station(page);
  assert.equal(st.open, false);
  assert.equal(st.wake, false);
  await page.waitForFunction(() => window.kq.released >= 1);

  // the parents' Today view
  await page.click('[data-action="tab"][data-tab="today"]');
  const ben = page.locator('.kc[data-kid="kid_ben"]');
  assert.match(await ben.locator('.pr.wait').innerText(), /Done with a token · took \d+ s/);
  await page.click('.kc[data-kid="kid_ava"] [data-action="today-kid"]');
  const ava = page.locator('.kc[data-kid="kid_ava"]');
  assert.match(await ava.innerText(), /Started at .* with a token/);
  await page.click('.kc[data-kid="kid_ava"] [data-action="today-show-done"]');
  assert.match(await ava.locator('.pr.done').innerText(), /Done with a token · took 11 min/);
  // approving keeps how long it took
  await ben.locator('[data-action="approve"]').click();
  await page.click('.kc[data-kid="kid_ben"] [data-action="today-kid"]');
  await page.click('.kc[data-kid="kid_ben"] [data-action="today-show-done"]');
  assert.match(await ben.locator('.pr.done').innerText(), /Done with a token · took \d+ s · approved/);
  await page.screenshot({ path: `${out}/7-parents-today.png`, fullPage: true });

  // back to the station: Ava's teeth is still in play (from its record); the next day drops it
  await page.click('[data-action="tab"][data-tab="settings"]');
  await page.click('[data-action="station-start"]');
  await page.waitForSelector('[data-station-working="kid_ava"]');
  await wait(17 * 3600_000);
  await page.waitForSelector('.screen.station.rest');
  assert.equal((await station(page)).playing.length, 0, 'a new day drops the chore in play');
  await ctx.close();

  // ---------- 3. the scenes on the family's likely phone: 412 x 860 at device scale 2.625 ----------
  {
    const s3 = structuredClone(s);
    s3.kids[0].tokens = { [A]: { task: 't_bed', song: 60 }, [D]: { task: 't_teeth', song: 120 } };
    s3.kids[1].tasks.push(task('t_books', 'Books away', '📚', { house: 'books' }));
    s3.kids[1].tokens = { [B]: { task: 't_toys', song: 60 }, [C]: { task: 't_books', song: 120 } };
    const ctx3 = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 2.625 });
    await ctx3.addInitScript(fakeNfc);
    const pg = await open(ctx3, s3);
    const tap3 = async (serial) => { await pg.evaluate((x) => window.kqTap(x), serial); await pg.waitForTimeout(50); };
    const wait3 = (ms) => pg.clock.fastForward(ms);
    const shot = async (name) => { await scenePic(pg, 'canvas.bs-scene'); await pg.screenshot({ path: `${out}/${name}.png` }); };
    await pg.click('[data-action="station-start"]');
    await pg.waitForSelector('.screen.station.rest');
    // Ava makes her bed, part way through her song
    await tap3(A);
    await pg.waitForSelector('[data-station-working="kid_ava"] canvas.bs-scene');
    await wait3(25_000);
    assert.equal(await sceneFit(pg, '[data-station-working="kid_ava"]'), 4);
    await shot('scene-work');
    // Ben's toys too (the helper scene): both rings on the screen
    await tap3(B);
    await pg.waitForSelector('[data-station-working="kid_ben"] canvas.bs-scene[data-role="generic"]');
    await wait3(2000);
    assert.equal(await sceneFit(pg, '[data-station-working="kid_ava"]'), 3);
    for (const k of ['kid_ava', 'kid_ben']) {
      const box = await pg.locator(`[data-station-working="${k}"] .bs-orbit`).boundingBox();
      const sub = await pg.locator(`[data-station-working="${k}"] .bs-sub`).boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= PHONE.width && box.y >= 0 && sub.y + sub.height <= PHONE.height, `${k}'s ring on screen ${JSON.stringify([box, sub])}`);
    }
    assert.equal(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('.screen.station').scrollHeight <= innerHeight), true, 'nothing overflows');
    await shot('scene-two');
    // Ben finishes; Ava's song's time is up, the music going on
    await wait3(20_000);
    await tap3(B);
    await wait3(5500);
    await pg.waitForSelector('[data-station-party]', { state: 'detached' });
    await wait3(20_000);
    await pg.waitForSelector('[data-station-working="kid_ava"].over');
    await shot('scene-over');
    // ten minutes on: quiet, the buddy settled down by the bed, humming
    await wait3(10 * 60_000);
    await pg.waitForSelector('[data-station-working="kid_ava"].humming');
    await wait3(3000);
    await shot('scene-quiet');
    // the second tap: the bed made, in the party card
    await tap3(A);
    await pg.waitForSelector('[data-station-party="kid_ava"] canvas.bs-scene[data-mode="finish"]');
    await wait3(4200);
    await shot('scene-finish');
    await wait3(1500);
    await pg.waitForSelector('[data-station-party]', { state: 'detached' });
    // Ben's books away (a newer scene): the buddy shelving books in his ring
    await wait3(6000);
    await tap3(C);
    const books = '[data-station-working="kid_ben"] canvas.bs-scene[data-role="books"]';
    await pg.waitForSelector(books);
    assert.equal(await pg.locator(books).getAttribute('aria-label'), 'Ben\'s buddy, putting books away');
    assert.ok((await scenePic(pg, books)).colours >= 24, 'the books scene is drawn');
    assert.equal(await sceneFit(pg, '[data-station-working="kid_ben"]'), 4);
    await wait3(30_000);
    await shot('scene-books');
    // Ava's teeth were already brushed before she started: a second tap too soon brings up "I
    // finished", which checks the chore off at once (the same as a later second tap)
    await tap3(D);
    await pg.waitForSelector('[data-station-working="kid_ava"]');
    await wait3(6000);
    await tap3(D);
    await pg.waitForSelector('[data-station-msg] [data-action="station-finish"][data-kid="kid_ava"][data-task="t_teeth"]');
    assert.match(await pg.locator('[data-station-msg]').innerText(), /Keep going/);
    const fbox = await pg.locator('[data-action="station-finish"]').boundingBox();
    assert.ok(fbox.y >= 0 && fbox.y + fbox.height <= PHONE.height && fbox.height >= 44, `the button is on screen and big enough ${JSON.stringify(fbox)}`);
    await shot('finish-button');
    await pg.click('[data-action="station-finish"]');
    await pg.waitForSelector('[data-station-party="kid_ava"]');
    const teethRec = await rec(pg, 'kid_ava', 't_teeth');
    assert.equal(teethRec.status, 'done');
    assert.equal(teethRec.by, 'token');
    assert.equal(await pg.locator('[data-station-msg]').count(), 0, 'the message goes with the party');
    assert.deepEqual((await station(pg)).playing.map((x) => x.kidId), ['kid_ben'], 'Ben\'s books still in play');
    // any other wave shows no button
    await wait3(6000);
    await tap3(A); // Ava's bed: already done, a plain wave with no button
    assert.equal(await pg.locator('[data-action="station-finish"]').count(), 0);
    await ctx3.close();
  }
} finally {
  await browser.close();
  await site.close();
}
assert.deepEqual(errors, []);
console.log('buddy station ok');
