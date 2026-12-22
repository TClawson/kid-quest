// One copy of the game at a time on a device (js/onecopy.js): a second window stays idle and saves
// nothing, "Play here" moves the game to it, it starts by itself when the first closes, and a
// hidden copy gives way to the one on screen unless it is busy.
// Run: node test/smoke/onecopy.mjs
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, fallbackHash } from '../../js/logic.js';

const s = emptyState();
s.settings.pinHash = fallbackHash('kidquest:1234');
s.settings.sound = false;
for (const [id, name] of [['kid_ben', 'Ben'], ['kid_ava', 'Ava']]) s.kids.push({ id, name, color: '#4dabf7', tasks: defaultTasks(), startDate: '2026-11-01', seenUnlocks: [], seenMoves: [], owned: [], spent: 0, buddy: { species: 'panda', outfit: { background: 'bg-space' } } });

const site = await serve('.');
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  // every window counts as on screen here (as on the station); a test hides one with hide()
  await ctx.addInitScript(() => {
    let hidden = sessionStorage.getItem('test.hidden') === '1';
    Object.defineProperty(document, 'visibilityState', { get: () => (hidden ? 'hidden' : 'visible') });
    window.setHidden = (v) => { hidden = v; sessionStorage.setItem('test.hidden', v ? '1' : ''); document.dispatchEvent(new Event('visibilitychange')); };
  });
  await ctx.addInitScript((saved) => { if (!localStorage.getItem('kidquest.v1')) localStorage.setItem('kidquest.v1', saved); }, JSON.stringify(s));
  const open = async () => {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => { throw e; });
    await page.goto(site.url);
    return page;
  };
  const plays = (page) => page.waitForSelector('[data-action="open-kid"]');
  const idle = async (page) => {
    await page.waitForSelector('.other-copy');
    assert.equal(await page.evaluate(() => typeof window.kidQuest), 'undefined', 'the game never starts in an idle copy');
  };

  const one = await open();
  await plays(one);
  const saved = () => one.evaluate(() => localStorage.getItem('kidquest.v1'));
  const before = await saved();
  const two = await open();
  await idle(two);
  assert.equal(await one.locator('.other-copy').count(), 0, 'the first copy plays on');
  assert.equal(await saved(), before, 'the idle copy saved nothing');
  if (process.env.SHOTS) await two.screenshot({ path: `${process.env.SHOTS}/idle.png` });

  // the playing copy reloads (a new version): one of the two plays, never both
  await two.click('.other-copy button');
  await plays(two);
  await idle(one);

  // the playing copy closes: the idle one starts by itself
  await two.close();
  await plays(one);
  assert.equal(await one.locator('.other-copy').count(), 0);

  // left in the background, the first gives way to a copy on screen, and gets the game back
  // when it is looked at again and the other is hidden
  await one.evaluate(() => window.setHidden(true));
  const three = await open();
  await plays(three);
  await idle(one);
  await three.evaluate(() => window.setHidden(true));
  await one.evaluate(() => window.setHidden(false));
  await plays(one);
  await idle(three);

  // a hidden idle copy never starts in place of the one on screen
  const four = await open();
  await idle(four);
  await one.close();
  await plays(four);
  await idle(three);

  // a hidden copy in the middle of something (the piano timer, the studio...) keeps the game
  await four.evaluate(async () => { (await import('./js/onecopy.js')).onlyCopy.busy = () => true; window.setHidden(true); });
  const five = await open();
  await idle(five);
  assert.equal(await four.locator('.other-copy').count(), 0, 'a busy copy is left alone');

  // a page that reloads on its own comes straight back
  await five.close();
  await four.evaluate(() => window.setHidden(false));
  for (let i = 0; i < 5; i += 1) { await four.reload(); await plays(four); assert.equal(await four.locator('.other-copy').count(), 0, 'no idle screen after a reload'); }

  console.log('one copy: ok');
} finally {
  await browser.close();
  site.close();
}
