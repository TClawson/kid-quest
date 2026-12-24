// Browser test: turning the tablet in the middle of a visitor game. The whole game stays on the
// screen (every corner, where the big buttons are), taps still land where they look, and turned
// back it is as it was, pixel for pixel. And sliding a finger is fine in every game, and a
// button lets go when the fingers do.
// Run: node test/smoke/play-turn.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../helpers/serve.mjs';

const site = await serve('.');
const browser = await chromium.launch();
const FLAT = { width: 1138, height: 712 }; const TALL = { width: 712, height: 1138 };
try {
  const ctx = await browser.newContext({ viewport: FLAT, deviceScaleFactor: 1.5, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(site.url);
  await page.waitForFunction(() => window.kidQuest);
  const place = () => page.evaluate(() => ['.play-field', '.play-hud'].map((c) => { const r = document.querySelector(c).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map((v) => Math.round(v * 100) / 100); }));
  const turn = async (size) => {
    await page.setViewportSize(size);
    // (the page hears of it with its next frame)
    await page.evaluate((w) => new Promise((ok) => { const look = () => (window.innerWidth === w ? requestAnimationFrame(() => requestAnimationFrame(ok)) : requestAnimationFrame(look)); look(); }), size.width);
  };
  for (const kind of ['soccer', 'tag', 'hockey', 'football', 'fishing', 'sledding', 'race', 'train', 'tricks', 'dig']) {
    for (const [from, to] of [[FLAT, TALL], [TALL, FLAT]]) {
      await page.setViewportSize(from);
      await page.evaluate(async (k) => {
        const { openPlay } = await import('./js/playground.js');
        const who = (species, name) => ({ buddy: { species, outfit: {} }, name, gear: {}, moves: [] });
        openPlay({ kind: k, best: 0, kid: who('panda', 'Ben'), visitor: who('fox', 'Ava'), map: 'bg-meadow', day: '2026-12-24', season: 'winter', sounds: {}, clues: () => 0, found: () => 0, requests: [] });
      }, kind);
      const first = await place();
      await turn(to);
      for (const [l, t, r, b] of await place()) assert.ok(l >= -1 && t >= -1 && r <= to.width + 1 && b <= to.height + 1, `${kind}: all of it is on the turned screen (${[l, t, r, b]})`);
      // a finger goes down in the middle of the field and slides: the game hears it where it is
      const [l, t, r, b] = (await place())[0]; const x = (l + r) / 2; const y = (t + b) / 2;
      const W = kind === 'race' ? await page.evaluate(() => document.querySelector('.playground').game.W) : Math.round((first[0][2] - first[0][0]) / 5); // the field in game pixels (5 screen pixels each here)
      const heard = await page.evaluate((w) => { const g = document.querySelector('.playground').game; g.heard = []; for (const k of ['tap', 'down', 'press']) { const was = g[k]; if (typeof was === 'function') g[k] = function f(...a) { g.heard.push(k === 'down' ? a[1] / w : k === 'tap' ? a[0] / w : 0.5); return was.apply(this, a); }; } return g.heard.length; }, W);
      assert.equal(heard, 0);
      await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 30, y + 10, { steps: 3 }); await page.mouse.up();
      const at = await page.evaluate(() => document.querySelector('.playground').game.heard[0]);
      assert.ok(Math.abs(at - 0.5) < 0.02, `${kind}: a tap in the middle is in the middle (${at})`);
      await turn(from);
      assert.deepEqual(await place(), first, `${kind}: turned back, as it was`);
      assert.deepEqual(errors, [], kind);
      await page.click('.play-close');
    }
  }
  // Android may cancel a thumb still held on the big button. Then the other hand touches the ice:
  // the button still lets go once no finger is left (it stayed held till the next press before)
  await page.setViewportSize(FLAT);
  const told = await page.evaluate(async () => {
    const { openPlay } = await import('./js/playground.js');
    const who = (species, name) => ({ buddy: { species, outfit: {} }, name, gear: {}, moves: [] });
    openPlay({ kind: 'hockey', best: 0, kid: who('panda', 'Ben'), visitor: who('fox', 'Ava'), map: 'bg-meadow', day: '2026-12-24', season: 'winter', sounds: {} });
    const root = document.querySelector('.playground'); const g = root.game; const out = [];
    for (const k of ['press', 'release', 'up']) { const was = g[k]; g[k] = function f(...a) { out.push(k); return was.apply(this, a); }; }
    g.phase = 'play'; g.onButton = (x) => x > g.W / 2; // the right half is the button here
    const finger = (type, pointerId, x) => (type === 'pointerdown' ? root : window).dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'touch', pointerId, clientX: x, clientY: 400 }));
    const lift = (touches) => { const e = new Event('touchend', { bubbles: true }); Object.defineProperty(e, 'touches', { value: Array(touches).fill({ clientX: 200, clientY: 400 }) }); window.dispatchEvent(e); };
    finger('pointerdown', 5, 1000); finger('pointercancel', 5, 1000);
    finger('pointerdown', 6, 200); // the other hand steers
    lift(1); // the thumb lifts: Android says so only with a touchend
    finger('pointerup', 6, 200); lift(0);
    root.querySelector('.play-close').click();
    return out;
  });
  assert.deepEqual(told, ['press', 'up', 'release']);
  await ctx.close();
  console.log('play-turn test passed (10 games, both ways)');
} finally {
  await browser.close();
  site.close();
}
