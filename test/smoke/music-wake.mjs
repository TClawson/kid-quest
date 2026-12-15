// The map song on a desktop browser that opens straight on the kid's village, with no tap first
// (a one-kid family on the kid's own device): the browser makes the game's AudioContext
// suspended, so the song is started but silent. The first tap on the page must wake it (app.js,
// music.js wakeMusic): within 2 seconds the context runs and its clock moves on. A second tap
// changes nothing: the same context keeps running, the song keeps playing, the village stays.
// Run: node test/smoke/music-wake.mjs
// (needs `ln -s /opt/node-tools/node_modules node_modules` when node_modules is missing)
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, fallbackHash, addDays } from '../../js/logic.js';
import { at } from '../helpers/clock.mjs';
import { closePops } from '../helpers/open-kid.mjs';

const day = '2026-11-11'; // a Wednesday: no Saturday pop-up
const s = emptyState();
s.settings.pinHash = fallbackHash('kidquest:1234');
s.settings.questView = 'village';
s.settings.sound = true;
s.kids.push({ id: 'kid_ava', name: 'Ava', color: '#ff6b6b', tasks: defaultTasks(), startDate: addDays(day, -3), seenUnlocks: [], seenMoves: [], owned: [], spent: 0, buddy: { species: 'fox', outfit: { background: 'bg-meadow' } } });

const site = await serve('.');
// no --autoplay-policy flag: the browser's own rule (sound waits for a tap) is what is tested
const browser = await chromium.launch();
const errors = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_|net::/.test(m.text())) errors.push(m.text()); });
  // the page's clock starts at noon on a fixed day and runs on like a real one
  await page.clock.install({ time: at(day, '12:00') });
  await page.goto(site.url);
  // the app open now may save its own (empty) state before the reload: after ours, it can't
  await page.evaluate((st) => {
    localStorage.setItem('kidquest.v1', JSON.stringify(st));
    Storage.prototype.setItem = () => {};
  }, s);
  await page.reload();

  // one kid, not a parent's phone: the app opens straight on her village, with no tap at all
  await page.waitForSelector('.screen.kid .village[data-kid="kid_ava"]');
  await page.evaluate(async () => { window.kqMusic = await import('./js/music.js'); });
  await page.waitForFunction(() => window.kqMusic.isMusicPlaying(), null, { timeout: 5000 });
  const sound = () => page.evaluate(() => {
    const ac = window.kqMusic.musicContext();
    return { playing: window.kqMusic.isMusicPlaying(), state: ac.state, t: ac.currentTime, same: ac === window.kqAc, kid: !!document.querySelector('.screen.kid .village') };
  });
  await page.evaluate(() => { window.kqAc = window.kqMusic.musicContext(); });
  const before = await sound();
  assert.equal(before.playing, true, 'the map song is started');
  assert.equal(before.state, 'suspended', 'before any tap the browser holds the music context suspended');

  // a pop-up of the day closed from script (a script click is no tap: it wakes nothing)
  await closePops(page);
  assert.equal((await sound()).state, 'suspended', 'a script click does not wake the sound');

  // the tap: a bare spot of the land, left of the middle (the buddy only walks there)
  const spot = { x: 300, y: 420 };
  const hit = () => page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    return { land: el?.matches('canvas.village-land') ?? false, modal: !!document.querySelector('#modal:not([hidden])') };
  }, spot);
  assert.deepEqual(await hit(), { land: true, modal: false }, 'the spot is bare land, with no pop-up over it');
  await page.mouse.click(spot.x, spot.y);
  await page.waitForFunction(() => window.kqMusic.musicContext().state === 'running', null, { timeout: 2000 })
    .catch(() => assert.fail('the first tap wakes the music context within 2 seconds'));
  const woke = await sound();
  await page.waitForFunction((t) => window.kqMusic.musicContext().currentTime > t + 0.2, woke.t, { timeout: 2000 })
    .catch(() => assert.fail("the music context's clock moves on after the tap"));
  const after = await sound();
  assert.equal(after.playing, true, 'the map song still plays');
  assert.equal(after.same, true, 'the same music context woke (no new one was made)');
  assert.equal(after.kid, true, "the tap didn't leave the village");

  // a second tap: nothing changes, the song plays on in the same running context
  assert.equal((await hit()).land, true, 'the spot is still bare land');
  await page.mouse.click(spot.x, spot.y);
  const again = await sound();
  await page.waitForFunction((t) => window.kqMusic.musicContext().currentTime > t + 0.2, again.t, { timeout: 2000 })
    .catch(() => assert.fail("the music context's clock keeps moving after a second tap"));
  const last = await sound();
  assert.equal(last.state, 'running', 'still running after the second tap');
  assert.equal(last.playing, true, 'the map song plays on');
  assert.equal(last.same, true, 'still the same music context');
  assert.equal(last.kid, true, 'still on the village');

  assert.deepEqual(errors, [], 'no page errors');
  console.log('music-wake: the map song wakes on the first tap and stays on after the next');
} finally {
  await browser.close();
  site.close?.();
}
