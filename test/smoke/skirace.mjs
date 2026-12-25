// Browser test for the ski race (js/skirace.js):
// - races on every hill at tablet and phone size with an autopilot kid that takes the open
//   shortcuts: the race ends, both buddies finish, shortcuts are found, nobody leaves the hill,
//   the pictures are painted before "Go" and never in play
// - every line a kid reads in the race fits at its own size in the game's font, 360 and 412 wide
// - steering with a real finger: holding and sliding moves the buddy's place across the hill
//   (0.55 hill px for each CSS px), lifting lets go, a cancelled touch is still held
// - in the app: a visitor with skis invites you to race, the race counts as a game, and found
//   shortcuts go in the kid's shortcut book (kid.skiBook), which opens from the Status pop-up
// Run: node test/smoke/skirace.mjs   (SHOTS=dir for screenshots)
import assert from 'node:assert/strict';
import { chromium, devices } from 'playwright';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks } from '../../js/logic.js';
import { TEST_DAY, useTestDay } from '../helpers/clock.mjs';
import { openKid, tapInVillage, visitorsHere } from '../helpers/open-kid.mjs';

const site = await serve('.');
const browser = await chromium.launch();
const shots = process.env.SHOTS;

try {
  {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(site.url);
    const results = await page.evaluate(async () => {
      const { SkiRace, canvasFor } = await import('./js/skirace.js');
      const { HILL_IDS } = await import('./js/slopes.js');
      const out = [];
      for (const map of HILL_IDS) {
        // the tablet's canvas with Regular skis, the upright phone's with Super skis
        for (const [vw, vh, dpr, tier] of [[1280, 800, 1, 1], [412, 915, 2.625, 3]]) {
          const L = canvasFor(vw, vh, dpr);
          const cv = document.createElement('canvas'); cv.width = L.CW; cv.height = L.CH;
          const hud = document.createElement('canvas'); hud.width = Math.round(L.CW * L.q); hud.height = Math.round(L.CH * L.q);
          const ctx = cv.getContext('2d'); const hctx = hud.getContext('2d');
          const g = new SkiRace({ W: L.W, H: L.H, map, season: 'winter', day: '2026-12-01', seed: 7, chase: false, auto: true, short: true, kid: { name: 'A', buddy: { species: 'fox', outfit: {} }, gear: { skis: tier } }, visitor: { name: 'B', buddy: { species: 'bear', outfit: {} }, gear: {} } });
          g.tap(1, 1);
          let off = 0; let frames = 0;
          for (let i = 0; i < 60 * 150 && g.phase !== 'over'; i += 1) {
            // drawn as the playground does (the painting before "Go" happens in these frames); in play every tenth frame, to be quick
            if (g.phase !== 'play' || i % 10 === 0) { g.draw(ctx); g.drawHud(hctx, L.S); frames += 1; }
            g.step(1 / 60);
            for (const p of [g.kid, g.vis]) if (!p.lane && Math.abs(p.x - g.S.center(p.z)) > g.S.edge(p.z) + 8) off += 1;
          }
          out.push({ map, W: vw, phase: g.phase, time: g.time, kidDone: !!g.kid.done, visDone: !!g.vis.done, runs: g.kid.runs.length, news: g.result?.news.length, off, painted: g.view.done, inPlay: g.view.work.inPlay, frames });
        }
      }
      return out;
    });
    for (const r of results) {
      const where = `${r.map} ${r.W}`;
      assert.equal(r.phase, 'over', `${where}: the race ends`);
      assert.ok(r.kidDone, `${where}: the kid finishes`);
      assert.ok(r.time > 15 && r.time < 70, `${where}: a race takes ${r.time} s`);
      assert.ok(r.runs >= 2, `${where}: the autopilot found ${r.runs} shortcuts`);
      assert.equal(r.news, r.runs, `${where}: each one is new in an empty book`);
      assert.equal(r.off, 0, `${where}: everyone stays on the hill`);
      assert.ok(r.painted && r.inPlay === 0, `${where}: painted before "Go", never in play`);
    }
    console.log(results.map((r) => `${r.map.slice(3)}/${r.W}: ${r.time}s ${r.runs} shortcuts`).join('; '));
    assert.deepEqual(errors, []);
    await page.close();
  }

  {
    // every line a kid reads in the race fits, whole, at its own size, in the game's font, on the upright
    // phone 360 and 412 wide and on the tablet: the words over the buddies, the chase's banner and the
    // chaser's word for its lunge (beside its lane: under 0.4 of the screen), the steering hint, the
    // start and finish cards' lines
    const page = await browser.newPage();
    await page.goto(site.url);
    const over = await page.evaluate(async () => {
      await document.fonts.load('20px "Jersey 10"');
      const { canvasFor } = await import('./js/skirace.js');
      const { WORD_PX, hudFont } = await import('./js/skihud.js');
      const { CHASERS, SKI_HIT_SECS, SKI_ESCAPE_SECS } = await import('./js/chasers.js');
      const { COURSES } = await import('./js/skicourses.js');
      const { LOOKS } = await import('./js/skislope.js');
      const { HILLS, snowWords, SNOW_IDS } = await import('./js/slopes.js');
      const { BADGE_NAMES } = await import('./js/skibook.js');
      const ctx = document.createElement('canvas').getContext('2d');
      const width = (s, px) => { ctx.font = hudFont(px); return ctx.measureText(s).width; };
      const ch = Object.values(CHASERS);
      const names = Object.values(COURSES).flatMap((c) => c.shortcuts.map((q) => q.name));
      const snows = [...new Set(['snow', 'glacier', 'grass', 'leaves', 'sand', 'seafloor', 'mud', 'ash', 'dust', 'stardust', 'rainbow', 'shaveice', 'salt'].flatMap((sf) => SNOW_IDS.map((k) => snowWords(k, sf).name)))];
      const hills = [...new Set(Object.values(HILLS).map((h) => h.name))]; const vis = 'Max';
      const words = {
        big: ['!', 'Boost!', 'Top speed!', 'Zoom!', 'Over the trees!', 'Steam lift!', 'Big air!', 'Double!', 'Triple!', 'Dodged!', `You got away! -${SKI_ESCAPE_SECS} s`, ...names.map((n) => `Shortcut! ${n}`)],
        pop: ['Hot hot!', 'Whoa!', 'Splash!', 'Timber!', 'Crash!', 'Oops!', `Bonk! +${SKI_HIT_SECS} s`, 'Clean run!', 'Made it!', 'Nice landing!', 'Whoosh!', 'Jump!', 'Gate!', 'Gate x12', ...names, ...ch.flatMap((c) => [c.laugh, c.tired])],
      };
      // the cards' lines: [text, size on the phone, on the tablet] (an icon beside some: 9 px)
      const card = [
        ...hills.map((h) => [`${h}: race ${vis}!`, 1.8, 2.2]), ...snows.map((s) => [`Today: ${s}`, 1.6, 1.6, 1]),
        ...Object.values(COURSES).map((c) => [c.twist, 1.3, 1.3]), ['Stay on the snow!', 1.3, 1.3],
        ['Slide to steer. Hold still to tuck.', 1.3, null], ['Lift your finger to slow down.', 1.3, null], ['Slide your finger to steer. Hold still to tuck. Lift it to slow down.', null, 1.3],
        ['Shortcuts found: 6 of 6   Best 99.9 s', 1.3, 1.3], ['Something rare is hiding on the hill today...', 1.3, 1.3],
        ['You won! 99.9 s', 2.4, 2.4], [`${vis} won by 99.9 s`, 2.4, 2.4], ...snows.map((s) => [`Fastest on ${s.toLowerCase()} yet!`, 1.5, 1.5, 1]), ['Your time 99.9 s', 1.5, 1.5],
        ...names.flatMap((n) => [[`New shortcut! ${n}`, 1.4, 1.4, 1], [`${n}: ${BADGE_NAMES.gold}`, 1.4, 1.4, 1], [`${n}: new snow stamp`, 1.4, 1.4, 1]]),
        ...ch.flatMap((c) => [[`${c.name} bonk: +${SKI_HIT_SECS} s`, 1.3, 1.3], [`Outran the ${c.name.toLowerCase()}! -${SKI_ESCAPE_SECS} s`, 1.3, 1.3]]), ['Chased 99.9 s: -49.9 s', 1.3, 1.3],
        ...Object.values(LOOKS).map((l) => [`Look for clues at the edge of the ${l.woods}!`, 1.3, 1.3]),
        ["That's all our games today!", 1.9, 1.9], ['Tap to start!', 1.9, 1.9], ['Tap to race again', 1.6, 1.6],
      ];
      const out = [];
      for (const [vw, vh, dpr] of [[360, 640, 2], [412, 915, 2.625], [1280, 800, 1.5]]) {
        const L = canvasFor(vw, vh, dpr); const S = L.S; const u = 4 * S; const W = L.W * S; const narrow = L.W < 160; const i = narrow ? 0 : 1;
        const check = (what, s, w, room) => { if (w > room) out.push(`${vw} wide: ${what} "${s}" is ${Math.round(w)} of ${Math.round(room)} px`); };
        for (const k of ['big', 'pop']) for (const s of words[k]) { const px = u * WORD_PX[k][i]; check(k, s, width(s, px) + px * 0.3, W - u); }
        for (const c of ch) check('banner', `${c.name} chase! 2x speed`, width(`${c.name} chase! 2x speed`, u * WORD_PX.banner[i]), W - u);
        for (const c of ch) { const px = u * WORD_PX.lunge[i]; check('lunge', c.lunge, width(c.lunge, px) + px * 0.15, W * 0.4); }
        const hint = narrow ? 'Slide to steer. Hold still to tuck!' : 'Slide left or right to steer. Hold still to tuck!';
        check('hint', hint, width(hint, u * WORD_PX.hint[i]), W - u);
        const bw = Math.min(W * (narrow ? 0.94 : 0.86), u * 46); const icon = 9 * Math.max(1, Math.round(S * 0.75));
        for (const [s, a, b, ic] of card) { const sz = narrow ? a : b; if (sz != null) check('card', s, width(s, u * sz) + (ic ? icon : 0), bw - u * 1.5); }
      }
      return out;
    });
    assert.deepEqual(over, [], 'every line fits');
    console.log('every line a kid reads in the race fits at 360 and 412 wide and on the tablet');
    await page.close();
  }

  for (const [name, device] of [['tablet', { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, hasTouch: true }], ['phone', devices['Pixel 7']]]) {
    const ctx = await browser.newContext(device);
    const page = await ctx.newPage();
    await useTestDay(page);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(site.url);
    const s = emptyState();
    s.settings.pinHash = 'sha256:test';
    s.settings.sound = false;
    const tasks = defaultTasks();
    s.kids.push({ id: 'kid_sam', name: 'Sam', color: '#4dabf7', tasks, startDate: TEST_DAY, owned: [], buddy: { species: 'fox', outfit: {} } });
    s.log[TEST_DAY] = { kid_sam: { tasks: Object.fromEntries(tasks.filter((t) => t.period !== 'exercise').map((t) => [t.id, { status: 'done' }])), excused: false } };
    await page.evaluate((st) => {
      localStorage.setItem('kidquest.v1', JSON.stringify(st));
      localStorage.setItem('kidquest.cloud', JSON.stringify({ familyId: 'fam', role: 'kid', kidId: 'kid_sam' }));
      localStorage.setItem('kidquest.cloud.cache', JSON.stringify(st));
      localStorage.setItem('kidquest.cloud.buddies', JSON.stringify([
        { id: 'kid_ben', name: 'Ben', color: '#fcc419', owned: ['sport-skis-good'], exBest: 0, buddy: { species: 'bear', outfit: {} } },
      ]));
    }, s);
    await page.reload();
    await openKid(page, '[data-action="open-kid"]');
    await page.waitForTimeout(500);
    while (await page.locator('#modal:not([hidden])').count()) { await page.click('#modal [data-action="modal-close"]'); await page.waitForTimeout(300); }
    await page.waitForSelector('.village .v-visitor');
    await visitorsHere(page);
    await page.waitForTimeout(900);
    assert.match(await page.locator('.village .v-visitor .visitor-bubble').innerText(), /race/i, 'the visitor invites you to race');
    await tapInVillage(page, '.v-visitor');
    await page.waitForSelector('.game-pick');
    assert.deepEqual(await page.locator('.game-pick .btn').allInnerTexts(), ["Ski race\nWith Ben's skis", 'Tag\nNo gear needed']);
    await page.click('.game-pick [data-kind="race"]');
    await page.waitForSelector('.playground');
    assert.match(await page.locator('.play-top').innerText(), /Ski race with Ben/);
    const field = page.locator('.play-field');
    const box = await field.boundingBox();
    assert.ok(box.width <= device.viewport.width + 1 && box.height <= device.viewport.height + 1, 'the field fits the screen');
    // the upright phone: the whole height (bar the few fine pixels that keep each one whole screen pixels)
    if (name === 'phone') assert.ok(box.height >= device.viewport.height * 0.98 && box.width >= device.viewport.width * 0.9, `the upright phone's field is the whole screen (${box.width} x ${box.height})`);
    assert.equal(await page.locator('.playground').getAttribute('data-phase'), 'ready');
    if (shots) await page.screenshot({ path: `${shots}/skirace-ready-${name}.png` });
    const mid = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.click(...mid);
    await page.waitForFunction(() => document.querySelector('.playground').dataset.phase === 'play', null, { timeout: 15000 });
    // a real finger: down, slide across the screen, the buddy's place moves with it (0.55 hill px a CSS px)
    const across = () => page.evaluate(() => { const g = document.querySelector('.playground').game; return g.S.xAt(g.kid.place, g.kid.z) - g.S.center(g.kid.z); });
    const x0 = await across();
    const dx = Math.round(box.width * 0.08);
    await page.mouse.move(...mid);
    await page.mouse.down();
    await page.mouse.move(mid[0] + dx, mid[1], { steps: 5 });
    const held = await page.evaluate(() => !!document.querySelector('.playground').game.touch);
    const x1 = await across();
    assert.ok(held, 'holding a finger down steers');
    assert.ok(Math.abs(x1 - x0 - dx * 0.55) < 2, `sliding ${dx} CSS px moves the place ${(x1 - x0).toFixed(1)} px across the hill`);
    await page.mouse.up();
    assert.equal(await page.evaluate(() => !!document.querySelector('.playground').game.touch), false, 'lifting the finger lets go');
    // Android can send pointercancel while the finger is still held: that must not let go
    const afterCancel = await page.evaluate(([x, y]) => {
      const root = document.querySelector('.playground');
      const ev = (type) => new PointerEvent(type, { pointerId: 7, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true });
      root.querySelector('.play-field').dispatchEvent(ev('pointerdown'));
      window.dispatchEvent(ev('pointercancel'));
      const still = !!root.game.touch;
      window.dispatchEvent(new TouchEvent('touchend', { touches: [], bubbles: true }));
      return { still, gone: !root.game.touch };
    }, mid);
    assert.ok(afterCancel.still, 'a cancelled touch is still held');
    assert.ok(afterCancel.gone, 'lifting the last finger lets go after a cancel');
    // finish the race at once through an open shortcut and check the book and the day's games
    await page.evaluate(() => {
      const g = document.querySelector('.playground').game; const k = g.kid;
      k.runs.push({ id: g.S.sections[0].sc.id, clean: true, secs: 3.2 });
      k.lane = null; k.z = g.S.len - 1; k.v = 100; k.head = 0; k.place = 0; k.pin = 0; k.x = g.S.center(k.z); g.touch = {};
    });
    await page.waitForFunction(() => document.querySelector('.playground')?.dataset.phase === 'over', null, { timeout: 8000 });
    await page.waitForTimeout(400);
    if (shots) await page.screenshot({ path: `${shots}/skirace-over-${name}.png` });
    const first = await page.evaluate(() => document.querySelector('.playground').game.S.sections[0].sc.id);
    await page.evaluate(() => document.querySelector('.playground').addPlayed(15)); // a game counts once it has been played 15 s
    await page.click('.play-close');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.cloud.cache')));
    const kid = saved.kids[0];
    assert.equal(kid.playLog.n, 1, 'the race counts toward the day');
    const map = Object.keys(kid.skiBook || {})[0];
    assert.ok(map, 'the shortcut book has a page');
    assert.ok(kid.skiBook[map].found[first], 'the shortcut is in the book');
    assert.ok(kid.playBest?.race > 0, 'the race points are kept');
    // the book opens from the Status pop-up
    await page.click('[data-action="status"]');
    await page.click('[data-action="status-skis"]');
    await page.waitForSelector('.skibook');
    assert.match(await page.locator('.skibook').innerText(), /1 of 84 hidden shortcuts found/);
    if (shots) await page.screenshot({ path: `${shots}/skibook-${name}.png` });
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  console.log('ski race test passed');
} finally {
  await browser.close();
  site.close();
}
