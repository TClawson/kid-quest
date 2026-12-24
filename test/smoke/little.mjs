// The little games (little.js): the bakery's door in the village and the puzzle box in the house
// show only for a kid with "Little games" on; a finished chore puts a star in the jar; a star opens
// a visit; a round of each game saves a sticker.
// Run: node test/smoke/little.mjs [outDir]   (outDir: also save screenshots)
// (needs `ln -s /opt/node-tools/node_modules node_modules` when node_modules is missing)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, addDays, fallbackHash } from '../../js/logic.js';
import { openKid, openParents } from '../helpers/open-kid.mjs';

const out = process.argv[2]?.replace(/\/$/, '');
if (out) fs.mkdirSync(out, { recursive: true });
const day = '2026-11-25'; // a Wednesday

function family({ little = true, theme = 'bg-meadow', done = 3 } = {}) {
  const s = emptyState();
  s.settings.pinHash = fallbackHash('kidquest:1234');
  s.settings.sound = false;
  s.settings.questView = 'village';
  const tasks = defaultTasks();
  const kid = { id: 'kid_ivy', name: 'Ivy', color: '#f06595', tasks, startDate: addDays(day, -10), seenUnlocks: [], seenMoves: [], owned: [], spent: 0, buddy: { species: 'cat', outfit: { background: theme } } };
  if (little) { kid.littleGames = true; kid.little = { since: day, spent: 0, stickers: {}, puzzles: 0, visits: 0 }; }
  s.kids.push(kid);
  for (let i = 1; i <= 9; i += 1) s.log[addDays(day, -i)] = { kid_ivy: { tasks: Object.fromEntries(tasks.map((t) => [t.id, { status: 'done', by: 'parent' }])) } };
  // today: the first few chores are done
  s.log[day] = { kid_ivy: { tasks: Object.fromEntries(tasks.slice(0, done).map((t) => [t.id, { status: 'done', by: 'self' }])) } };
  return s;
}

const site = await serve('.');
const browser = await chromium.launch();
const errors = [];
const shot = async (page, name) => { if (out) await page.screenshot({ path: `${out}/${name}.png` }); };

async function open(st, { inside = false, viewport = { width: 1280, height: 800 }, lowRolls = false, roll = null } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: out ? 2 : 1 });
  // low rolls: every Math.random() in the little games is low (visitors come, the wish is the first of each)
  if (lowRolls) await ctx.addInitScript(() => { Math.random = () => 0.01; });
  if (roll !== null) await ctx.addInitScript((r) => { Math.random = () => r; }, roll);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: new Date(`${day}T16:30:00`) });
  await page.goto(site.url);
  await page.evaluate(([s, ins]) => { localStorage.setItem('kidquest.v1', JSON.stringify(s)); localStorage.setItem('kidquest.house', JSON.stringify({ kid_ivy: { day: '2026-11-25', inside: ins } })); }, [st, inside]);
  await page.reload();
  await openKid(page, '[data-action="open-kid"][data-id="kid_ivy"]');
  await page.clock.runFor(1500);
  for (let i = 0; i < 6 && await page.locator('#modal:not([hidden])').count(); i += 1) {
    const close = page.locator('#modal [data-action="modal-close"]');
    if (await close.count()) await close.first().click(); else await page.keyboard.press('Escape');
    await page.clock.runFor(400);
  }
  await page.clock.runFor(1200);
  return { ctx, page };
}
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v1')).kids[0]);

try {
  // without the switch: no bakery door, no puzzle box
  {
    const { ctx, page } = await open(family({ little: false }));
    assert.equal(await page.locator('.v-bakery').count(), 0, 'no bakery for a kid without Little games');
    await ctx.close();
    const h = await open(family({ little: false }), { inside: true });
    assert.equal(await h.page.locator('.h-spot[data-spot="puzzle"]').count(), 0, 'no puzzle box either');
    await h.ctx.close();
  }

  // the bakery: its door shows the 3 stars; a visit takes one; a round saves a sticker
  {
    const { ctx, page } = await open(family());
    const door = page.locator('.v-bakery');
    assert.equal(await door.count(), 1, 'the bakery door is in the village');
    assert.equal((await door.getAttribute('aria-label')).includes('3 stars'), true, 'with 3 stars from 3 chores');
    await shot(page, '1-village-bakery');
    await door.click({ force: true });
    for (let i = 0; i < 20 && !(await page.locator('.little').count()); i += 1) await page.clock.runFor(300);
    assert.equal(await page.locator('.little').count(), 1, 'walking in opens the little games');
    await page.clock.runFor(2200);
    assert.equal(await page.locator('.lt-counter').count(), 1, 'the bakery starts right away');
    assert.equal((await saved(page)).little.spent, 1, 'one star was used for the visit');
    await shot(page, '2-bakery-customer');
    assert.ok(await page.evaluate(() => document.querySelector('.lt-customer').offsetLeft + document.querySelector('.lt-customer').offsetWidth <= document.querySelector('.lt-plate').offsetLeft), 'the customer has room beside the cake plate');
    assert.ok(await page.evaluate(() => { const v = document.querySelector('.lt-visit').getBoundingClientRect(); const c = document.querySelector('.lt-cookie').getBoundingClientRect(); return v.left >= c.right; }), 'the progress stars are clear of the big cookie');
    await page.locator('.lt-tray .lt-btn').nth(1).click();
    await page.locator('.lt-tray .lt-btn').nth(0).click();
    const bb = await page.locator('.lt-cookie canvas').boundingBox();
    await page.mouse.move(bb.x + bb.width * 0.3, bb.y + bb.height * 0.4); await page.mouse.down();
    await page.mouse.move(bb.x + bb.width * 0.7, bb.y + bb.height * 0.6, { steps: 10 }); await page.mouse.up();
    await page.locator('.lt-tray .lt-btn').nth(0).click();
    await shot(page, '3-bakery-decorated');
    await page.locator('.lt-bell').click({ force: true });
    await page.clock.runFor(4600);
    await shot(page, '4-bakery-eating');
    await page.clock.runFor(2500);
    const k = await saved(page);
    assert.equal(Object.keys(k.little.stickers).length, 1, 'the animal is in the sticker book');
    assert.ok(k.little.stickers[Object.keys(k.little.stickers)[0]].hearts === 0);
    await page.clock.runFor(3000);
    assert.equal(await page.locator('.lt-visit img:not(.left)').count(), 1, 'one of three rounds done');
    // hold the house button to leave the visit, then tap it to close
    const home = await page.locator('.lt-home').boundingBox();
    await page.mouse.move(home.x + 10, home.y + 10); await page.mouse.down(); await page.clock.runFor(1000); await page.mouse.up();
    assert.equal(await page.locator('.lt-door').count(), 2, 'back at the hub');
    {
      const r = (await saved(page)).little.rounds.bakery;
      assert.equal(r.length, 2, 'the baked round and the one left in the middle are kept');
      assert.equal(r[1].left, true, 'leaving in the middle is noted');
    }
    await page.locator('.lt-bookbtn').click();
    assert.equal(await page.locator('.lt-sticker').count(), 6, 'six stickers on the map\'s page');
    assert.equal(await page.locator('.lt-sticker.got').count(), 1);
    await shot(page, '5-sticker-book');
    await page.locator('.lt-home').click();
    await page.locator('.lt-home').click();
    await page.clock.runFor(500);
    assert.equal(await page.locator('.little').count(), 0, 'closed');
    await ctx.close();
  }

  // the puzzle box in the house: tap a piece, tap a wrong spot (it goes back), then the right one
  {
    const { ctx, page } = await open(family({ theme: 'bg-fjord' }), { inside: true });
    const box = page.locator('.h-spot[data-spot="puzzle"]');
    assert.equal(await box.count(), 1, 'the puzzle box is in the house');
    await shot(page, '6-house-puzzle-box');
    await box.click({ force: true });
    for (let i = 0; i < 20 && !(await page.locator('.little').count()); i += 1) await page.clock.runFor(300);
    await page.clock.runFor(1000);
    await page.waitForSelector('.lt-piece', { timeout: 5000 });
    assert.equal(await page.locator('.lt-piece').count(), 2, 'the first puzzles have two pieces');
    const p0 = page.locator('.lt-piece').nth(0);
    const idx = Number(await p0.getAttribute('data-idx'));
    await p0.click();
    await shot(page, '7-puzzle-picked');
    await page.locator('.lt-slots div').nth(1 - idx).dispatchEvent('pointerdown');
    await page.clock.runFor(1500);
    assert.equal(await page.locator('.lt-piece.done').count(), 0, 'a wrong spot sends the piece back');
    await p0.click();
    await page.locator('.lt-slots div').nth(idx).dispatchEvent('pointerdown');
    await page.clock.runFor(700);
    assert.equal(await page.locator('.lt-piece.done').count(), 1, 'the right spot takes it');
    const p1 = page.locator('.lt-piece:not(.done)');
    await p1.click();
    await page.locator('.lt-slots div').nth(1 - idx).dispatchEvent('pointerdown');
    await page.clock.runFor(1200);
    await shot(page, '8-puzzle-done');
    const k = await saved(page);
    assert.equal(k.little.puzzles, 1, 'a finished puzzle counts');
    assert.equal(Object.keys(k.little.stickers).length, 1);
    await ctx.close();
  }

  // an empty jar: the doors still open the hub, and the buddy shows what to do instead
  {
    const s = family({ done: 0 });
    const { ctx, page } = await open(s);
    await page.locator('.v-bakery').click({ force: true });
    for (let i = 0; i < 20 && !(await page.locator('.little').count()); i += 1) await page.clock.runFor(300);
    await page.clock.runFor(800);
    assert.equal(await page.locator('.lt-counter').count(), 0, 'no visit without a star');
    await page.locator('.lt-door').first().click();
    assert.equal(await page.locator('.lt-say').count(), 1, 'the buddy points to chores and a star');
    await shot(page, '9-empty-jar');
    await ctx.close();
  }

  // a family vacation day: an empty jar, but the doors are free and a visit takes no star
  {
    const s = family({ done: 0 });
    s.settings.vacation = { on: true, days: { [day]: true } };
    const { ctx, page } = await open(s);
    await page.locator('.v-bakery').click({ force: true });
    for (let i = 0; i < 20 && !(await page.locator('.little').count()); i += 1) await page.clock.runFor(300);
    await page.clock.runFor(2200);
    assert.equal(await page.locator('.lt-counter').count(), 1, 'the bakery opens with no star on a vacation day');
    // a hand on the house button (two fingers at once, up again right away) doesn't leave the game
    await page.evaluate(() => { const b = document.querySelector('.lt-home'); for (const [type, id] of [['pointerdown', 5], ['pointerdown', 6], ['pointerup', 5], ['pointerup', 6]]) b.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: id })); });
    await page.clock.runFor(1200);
    assert.equal(await page.locator('.lt-counter').count(), 1, 'a quick tap with two fingers stays in the bakery');
    const home = await page.locator('.lt-home').boundingBox();
    await page.mouse.move(home.x + 10, home.y + 10); await page.mouse.down(); await page.clock.runFor(1000); await page.mouse.up();
    assert.equal(await page.locator('.lt-door.free').count(), 2, 'free doors at the hub');
    assert.equal(await page.locator('.lt-door .lt-cost').count(), 0, 'no star on the doors');
    await shot(page, '10-vacation-free');
    await page.locator('.lt-door').nth(1).click();
    await page.clock.runFor(1000);
    assert.equal(await page.locator('.lt-say').count(), 0, 'no empty-jar hint');
    await page.waitForSelector('.lt-piece', { timeout: 5000 });
    const k = await saved(page);
    assert.equal(k.little.spent, 0, 'no star used');
    assert.equal(k.little.visits, 2, 'two visits in a row');
    await ctx.close();
  }

  // a sibling on the fjord: (with every roll low) the customer visits from there, the wished cutter
  // sparkles right away, the third cookie is for her buddy, and the book gets a fjord page
  {
    const s = family({ done: 3 });
    s.kids.push({ id: 'kid_bo', name: 'Bo', color: '#4dabf7', tasks: defaultTasks(), startDate: addDays(day, -10), seenUnlocks: [], seenMoves: [], owned: [], spent: 0, buddy: { species: 'fox', outfit: { background: 'bg-fjord' } } });
    const { ctx: c2, page } = await open(s, { lowRolls: true });
    await page.locator('.v-bakery').click({ force: true });
    for (let i = 0; i < 20 && !(await page.locator('.little').count()); i += 1) await page.clock.runFor(300);
    const bake = async (n) => {
      await page.clock.runFor(2200);
      const tray = page.locator('.lt-tray .lt-btn');
      const before = await page.locator('.lt-float').count();
      await tray.nth(0).click(); // with low rolls the wish is the first cutter and the first frosting
      await page.clock.runFor(60);
      if (n === 0) assert.ok(await page.locator('.lt-float').count() > before, 'the wished cutter sparkles');
      await page.clock.runFor(200);
      await tray.nth(0).click();
      await page.locator('.lt-bell').click({ force: true });
      await page.clock.runFor(8000);
    };
    await bake(0);
    {
      const k = await saved(page);
      assert.ok(Object.keys(k.little.stickers).every((a) => a.startsWith('fjord-')), 'a visitor from the fjord');
      assert.equal(k.little.rounds.bakery[0].ok, true, 'the matched wish counts');
    }
    await shot(page, '11-visitor-round-two');
    await bake(1);
    await page.clock.runFor(3500);
    assert.equal(await page.locator('.lt-buddycust').count(), 1, 'the third cookie is for her buddy');
    assert.equal(await page.locator('.lt-bubble .lt-wishheart').count(), 1, 'with a heart for a wish');
    await shot(page, '12-buddy-free-cookie');
    await page.locator('.lt-tray .lt-btn').nth(2).click();
    await page.locator('.lt-tray .lt-btn').nth(1).click();
    await page.locator('.lt-bell').click({ force: true });
    await page.clock.runFor(8000);
    {
      const k = await saved(page);
      assert.equal(k.little.rounds.bakery.length, 2, 'the buddy\'s free cookie isn\'t counted');
    }
    await page.clock.runFor(3000);
    await page.locator('.lt-bookbtn').click();
    assert.equal(await page.locator('.lt-book[data-map="bg-meadow"]').count(), 1, 'her own page first');
    await page.locator('.lt-turn.next').click();
    assert.equal(await page.locator('.lt-book[data-map="bg-fjord"]').count(), 1, 'then the fjord visitors\' page');
    assert.ok(await page.locator('.lt-sticker.got').count() >= 1);
    await shot(page, '13-book-visitor-page');
    await c2.close();
  }

  // guest maps: a parent let her visit Rainbow land; it's open in Places with a Visiting tag
  {
    const s = family({ done: 0 });
    s.kids[0].guestMaps = ['bg-rainbow'];
    s.log[day] = { kid_ivy: { tasks: {}, excused: true } }; // the shop opens once the day's chores are done
    const { ctx, page } = await open(s);
    await page.click('[data-action="wardrobe"]');
    await page.click('[data-action="wardrobe-slot"][data-slot="background"]');
    const rb = page.locator('[data-action="wardrobe-item"][data-id="bg-rainbow"]');
    assert.equal(await rb.locator('.guest-tag').count(), 1, 'a Visiting tag');
    assert.equal(await rb.evaluate((e) => e.classList.contains('locked')), false, 'open to visit');
    assert.equal(await page.locator('[data-action="wardrobe-item"][data-id="bg-castle"].locked').count(), 1, 'other maps stay locked');
    await rb.click();
    await page.clock.runFor(300);
    const k = await saved(page);
    assert.equal(k.buddy.outfit.background, 'bg-rainbow', 'she is visiting Rainbow land');
    assert.equal(k.homeMap, 'bg-meadow', 'her own map is kept to come back to');
    assert.ok(!(k.owned || []).includes('bg-rainbow'), 'but she does not own it');
    await shot(page, '14-guest-map');
    await ctx.close();
  }

  // the parent picks guest maps under the Little games switch (two at most), and turning Little
  // games off takes her back to her own map
  {
    const s = family({ done: 0 });
    s.kids[0].guestMaps = ['bg-rainbow'];
    s.kids[0].homeMap = 'bg-meadow';
    s.kids[0].buddy.outfit.background = 'bg-rainbow';
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: out ? 2 : 1 });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.clock.install({ time: new Date(`${day}T16:30:00`) });
    await page.goto(site.url);
    await page.evaluate((st) => localStorage.setItem('kidquest.v1', JSON.stringify(st)), s);
    await page.reload();
    await openParents(page);
    for (const d of '1234') await page.click(`[data-pin="${d}"]`);
    await page.click('[data-action="tab"][data-tab="kids"]');
    await page.click('[data-action="edit-kid"][data-id="kid_ivy"]');
    const pick = (id) => page.locator(`[data-action="kid-guestmap"][data-id="${id}"]`);
    assert.equal(await pick('bg-rainbow').getAttribute('aria-pressed'), 'true');
    await pick('bg-castle').click();
    await pick('bg-fjord').click(); // a third: not taken
    const k = await saved(page);
    assert.deepEqual(k.guestMaps, ['bg-rainbow', 'bg-castle']);
    await page.locator('.guest-maps').scrollIntoViewIfNeeded();
    await shot(page, '15-parent-guest-maps');
    await page.locator('[data-kidflag="littleGames"]').uncheck();
    assert.equal((await saved(page)).buddy.outfit.background, 'bg-meadow', 'back on her own map');
    await ctx.close();
  }

  // every map's own pictures: on each of the thirteen maps the hub, the bakery, a puzzle and the book
  // open with no page error, the scene canvas is 240 x 150 and painted, and every prop's picture is
  // set (a picture with something in it): the ones a screen shows at once, the ones it shows later
  // (the empty jar's say bubble, the oven, a swimmer's bubbles, a climber's vine), the stickers and
  // the puzzle door's icon
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(site.url);
    const PROPS = {
      hub: ['jar', 'jarShine'], say: ['say', 'tail', 'tail2'],
      bakery: ['plate', 'stand', 'bubble', 'tail', 'tail2', 'counter'], oven: ['oven', 'ovenGlow'], bub: ['bub'], vine: ['vine'],
      puzzle: ['board'],
      book: ['book'],
    };
    const later = new Set(); // the pictures shown later that were seen
    const maps = await page.evaluate(async () => Object.keys((await import('/js/littlerules.js')).LITTLE_MAPS));
    assert.equal(maps.length, 13, 'thirteen maps');
    // the screen as it is: the scene canvas's size and colors, how many pixels each picture has
    const look = (want) => page.evaluate(async (props) => {
      const colorsOf = (cv) => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; const c = new Set(); for (let i = 0; i < d.length; i += 4) c.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); return c.size; };
      const filled = async (v) => {
        const m = /^url\("(data:image\/png;base64,[^"]+)"\)$/.exec(v.trim()); if (!m) return 0;
        const i = new Image(); i.src = m[1]; await i.decode();
        const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0);
        const p = x.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let k = 3; k < p.length; k += 4) if (p[k] > 0) n += 1; return n;
      };
      const root = document.querySelector('.little'); const cv = root.querySelector('.lt-scene');
      const pics = {}; for (const k of props) pics[k] = await filled(root.style.getPropertyValue(`--lt-${k}`));
      const stickers = []; for (const s of root.querySelectorAll('.lt-sticker')) stickers.push({ st: await filled(s.style.getPropertyValue('--lt-st')), gold: s.classList.contains('gold'), halo: await filled(s.style.getPropertyValue('--lt-halo')) });
      const icon = root.querySelectorAll('.lt-door canvas')[1]; const board = root.querySelector('.lt-board canvas');
      return { w: cv.width, h: cv.height, colors: colorsOf(cv), pics, stickers, icon: icon ? colorsOf(icon) : null, board: board ? colorsOf(board) : null };
    }, want);
    const check = async (theme, part) => {
      const r = await look(PROPS[part]);
      assert.deepEqual([r.w, r.h], [240, 150], `${theme} ${part}: the scene canvas is 240 x 150`);
      assert.ok(r.colors >= 12, `${theme} ${part}: the scene is painted (${r.colors} colors)`);
      for (const [k, n] of Object.entries(r.pics)) assert.ok(n > 0, `${theme} ${part}: the ${k} picture is set`);
      return r;
    };
    const openAt = (theme, start, empty = false) => page.evaluate(async ([t, st, none]) => {
      window.__lt?.();
      const { openLittle } = await import('/js/little.js'); const { LITTLE_MAPS } = await import('/js/littlerules.js'); const { buddySvg } = await import('/js/avatar.js');
      const a = LITTLE_MAPS[t].animals;
      window.__lt = openLittle({ theme: t, start: st, buddy: buddySvg({ species: 'cat', outfit: {} }, 'happy', { background: false }), sound: false, newStars: 0, stars: () => (none ? 0 : 3), spend: () => !none, free: () => false, stickers: () => ({ [a[0]]: { gold: false, hearts: 1 }, [a[1]]: { gold: true, hearts: 0 } }), puzzles: () => 0, onRound: () => {}, onResult: () => {}, visitors: [], onClose: () => {} });
    }, [theme, start, empty]);
    // (a map whose animals aren't in critters.js yet plays with the meadow's: nothing of its own to check)
    const born = await page.evaluate(async () => [...new Set((await import('/js/critters.js')).CRITTERS.map((c) => c.map))]);
    for (const theme of maps.filter((m) => born.includes(m))) {
      await openAt(theme, 'hub', true);
      await page.waitForSelector('.lt-door');
      const hub = await check(theme, 'hub');
      assert.ok(hub.icon >= 6, `${theme}: the puzzle door's icon is painted`);
      await page.locator('.lt-door').first().click(); // an empty jar: the buddy's say bubble
      await page.waitForSelector('.lt-say');
      await check(theme, 'say');
      await openAt(theme, 'hub');
      await page.waitForSelector('.lt-door');
      await page.locator('.lt-bookbtn').click();
      await page.waitForSelector('.lt-book');
      const book = await check(theme, 'book');
      assert.equal(book.stickers.length, 6, `${theme}: six stickers`);
      assert.ok(book.stickers.every((s) => s.st > 0), `${theme}: every sticker's picture is set`);
      assert.ok(book.stickers.some((s) => s.gold && s.halo > 0), `${theme}: the gold sticker's halo is set`);
      await openAt(theme, 'bakery');
      await page.waitForSelector('.lt-counter');
      await check(theme, 'bakery');
      for (const k of ['bub', 'vine']) if (await page.locator(`.lt-${k}`).count()) { await check(theme, k); later.add(k); }
      await page.locator('.lt-tray .lt-btn').nth(0).click(); // a cutter, a frosting, the bell: the oven
      await page.locator('.lt-tray .lt-btn').nth(0).click();
      await page.locator('.lt-bell').click({ force: true });
      await page.waitForSelector('.lt-oven.on');
      await check(theme, 'oven');
      await openAt(theme, 'puzzle');
      await page.waitForSelector('.lt-piece');
      const pz = await check(theme, 'puzzle');
      assert.ok(pz.board >= 12, `${theme}: the puzzle picture is painted`);
    }
    assert.deepEqual([...later].sort(), ['bub', 'vine'], 'a swimmer\'s bubbles and a climber\'s vine were seen');
    await page.evaluate(() => window.__lt?.());
    await ctx.close();
  }

  // ---- puzzle Level 2 ----
  const lvl = (stage, n = 0, extra = {}) => {
    const s = family({ theme: 'bg-meadow' });
    Object.assign(s.kids[0].little, { puzzles: 20, pstage: stage, rounds: { puzzle: Array.from({ length: n }, () => ({ day, ok: true, pieces: 6, stage })) } }, extra);
    return s;
  };
  const openBox = async (page) => {
    await page.locator('.h-spot[data-spot="puzzle"]').click({ force: true });
    for (let i = 0; i < 20 && !(await page.locator('.little').count()); i += 1) await page.clock.runFor(300);
    await page.clock.runFor(1000);
  };
  // put every loose piece (or animal) in its spot, tapping the piece then its spot
  const solve = async (page, piece, spot) => {
    for (let guard = 0; guard < 12; guard += 1) {
      const p = page.locator(`${piece}:not(.done)`).first();
      if (!(await p.count())) break;
      const idx = Number(await p.getAttribute('data-idx'));
      await p.click({ force: true });
      await page.locator(spot).nth(idx).dispatchEvent('pointerdown');
      await page.clock.runFor(700);
    }
  };
  {
    // 2a, the first time: six jigsaw pieces, and the buddy's hand puts one in to show how
    const { ctx, page } = await open(lvl('2a'), { inside: true, roll: 0.9 });
    await openBox(page);
    assert.equal(await page.locator('.lt-piece.jig').count(), 6, 'six jigsaw pieces');
    await page.clock.runFor(900);
    assert.equal(await page.locator('.lt-demohand').count(), 1, 'the hand shows how');
    await shot(page, '16-jigsaw-demo');
    await page.clock.runFor(1400);
    assert.equal(await page.locator('.lt-piece.done').count(), 1, 'the shown piece is in');
    await solve(page, '.lt-piece', '.lt-slots div');
    await page.clock.runFor(600);
    await shot(page, '17-jigsaw-done');
    const r = (await saved(page)).little.rounds.puzzle.at(-1);
    assert.equal(r.stage, '2a'); assert.equal(r.ok, true);
    await ctx.close();
  }
  {
    // 2c: nine pieces over a grey outline
    const { ctx, page } = await open(lvl('2c', 6, { pHold: true }), { inside: true, roll: 0.9 });
    await openBox(page);
    assert.equal(await page.locator('.lt-piece.jig').count(), 9, 'nine pieces');
    assert.equal(await page.locator('.lt-fullghost').count(), 1, 'the picture waits underneath');
    await page.clock.runFor(500);
    await shot(page, '18-nine-pieces-outline');
    await ctx.close();
  }
  {
    // a shadow match (a low roll): four animals into their shadows, the first one shown
    const { ctx, page } = await open(lvl('2a', 6), { inside: true, lowRolls: true });
    await openBox(page);
    assert.equal(await page.locator('.lt-shadow').count(), 4, 'four shadows');
    await page.clock.runFor(2400);
    assert.equal(await page.locator('.lt-critter.done').count(), 1, 'the hand put one in');
    await shot(page, '19-shadow-match');
    await solve(page, '.lt-critter', '.lt-shadow');
    await page.clock.runFor(600);
    const r = (await saved(page)).little.rounds.puzzle.at(-1);
    assert.equal(r.shadow, true); assert.equal(r.ok, true);
    await ctx.close();
  }
  for (const shadow of [false, true]) {
    // the tablet is turned in the middle of a puzzle: the same one, with the same pieces in, still to finish once
    const { ctx, page } = await open(lvl('2a', 6), { inside: true, ...(shadow ? { lowRolls: true } : { roll: 0.9 }) });
    await openBox(page);
    await page.clock.runFor(2400);
    const piece = shadow ? '.lt-critter' : '.lt-piece'; const spot = shadow ? '.lt-shadow' : '.lt-slots div';
    const of = shadow ? 4 : 6;
    const p = page.locator(`${piece}:not(.done)`).first(); const idx = await p.getAttribute('data-idx');
    await p.click({ force: true });
    await page.locator(spot).nth(Number(idx)).dispatchEvent('pointerdown');
    await page.clock.runFor(700);
    const inNow = () => page.locator(`${piece}.done`).evaluateAll((els) => els.map((e) => e.dataset.idx).sort().join());
    const before = await inNow();
    assert.ok(before, 'a piece is in');
    await page.setViewportSize({ width: 800, height: 1280 });
    await page.setViewportSize({ width: 790, height: 1280 }); // (Android says so more than once)
    await page.clock.runFor(700);
    assert.equal(await page.locator('.lt-board').count(), 1, 'one board after turning');
    assert.equal(await page.locator(piece).count(), of, 'all the pieces');
    assert.equal(await inNow(), before, 'the same pieces are in');
    await shot(page, shadow ? '19b-shadow-turned' : '17b-jigsaw-turned');
    await solve(page, piece, spot);
    await page.clock.runFor(600);
    await page.setViewportSize({ width: 1280, height: 800 }); // turned back while the animal hops about
    await page.clock.runFor(200);
    const { rounds, puzzles } = (await saved(page)).little;
    assert.equal(rounds.puzzle.length, 7, 'one more round, once');
    assert.equal(rounds.puzzle.at(-1).ok, true); assert.equal(puzzles, 21);
    await page.clock.runFor(4300);
    assert.equal(await page.locator('.lt-visit img:not(.left)').count(), 1, 'the round counted toward the visit');
    await ctx.close();
  }
  {
    // just moved up: a party at the hub, and a ribbon on the puzzle door
    const { ctx, page } = await open(lvl('2a', 0, { pNew: '2a' }));
    await page.locator('.v-bakery').click({ force: true });
    for (let i = 0; i < 20 && !(await page.locator('.little').count()); i += 1) await page.clock.runFor(300);
    // the bakery opens straight into a visit: leave it for the hub
    await page.clock.runFor(800);
    if (await page.locator('.lt-counter').count()) {
      const home = await page.locator('.lt-home').boundingBox();
      await page.mouse.move(home.x + 10, home.y + 10); await page.mouse.down(); await page.clock.runFor(1000); await page.mouse.up();
    }
    await page.clock.runFor(700);
    assert.equal(await page.locator('.lt-door[data-kind="puzzle"] .lt-ribbon').count(), 1, 'a ribbon on the puzzle door');
    assert.equal(await page.locator('.lt-door.levelup').count(), 1, 'a little party');
    await shot(page, '20-level-up');
    assert.equal((await saved(page)).little.pNew, undefined, 'once');
    await ctx.close();
  }
  {
    // the parent sees the level and can move her or keep her there
    const s = lvl('2a', 3);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.clock.install({ time: new Date(`${day}T16:30:00`) });
    await page.goto(site.url);
    await page.evaluate((st) => localStorage.setItem('kidquest.v1', JSON.stringify(st)), s);
    await page.reload();
    await openParents(page);
    for (const d of '1234') await page.click(`[data-pin="${d}"]`);
    await page.click('[data-action="tab"][data-tab="kids"]');
    await page.click('[data-action="edit-kid"][data-id="kid_ivy"]');
    assert.equal(await page.inputValue('[data-little-pstage]'), '2a');
    await page.selectOption('[data-little-pstage]', '2b');
    await page.check('[data-little-phold]');
    const k = await saved(page);
    assert.equal(k.little.pstage, '2b'); assert.equal(k.little.pHold, true);
    await page.locator('.little-level').scrollIntoViewIfNeeded();
    await shot(page, '21-parent-level');
    await ctx.close();
  }

  assert.deepEqual(errors, [], 'no page errors');
  console.log('little games smoke test passed');
} finally {
  await browser.close();
  site.close();
}
