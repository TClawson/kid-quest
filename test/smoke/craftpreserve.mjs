// The nature preserve behind the Craft House (js/craftpreserve.js) in the real app. Ava's fox, den,
// owl and frog are alive, their pictures in the device's store (IndexedDB kidquest-craft, made
// here from the pages' own shapes). She walks to the back door in the Craft House: "Oak Hollow"
// opens, one canvas drawn at whole device pixels and not blank, her fox in it and moving (two
// frames differ in the fox's box). A tap on the fox opens its portrait card with the page's fact,
// its name sign, the snack and "Alive since today"; ✕ closes it, and so does a tap outside it.
// Under the panel the strip shows "4 of 16 alive in Oak Hollow"; a tap on the fox's tile opens its
// card too, and a tap on a sign post with no home shows a bubble over it. Back returns to the
// Craft House. Ben has nothing alive: his preserve shows the den's ghost, the line under it and
// "0 of 16"; a tap on the owl's tile says to color the owl page. At bedtime (5:30 AM in Denver,
// the night panel) the fox sleeps, and a tap on it stirs it and still opens its card. On a phone
// the stage scrolls sideways, starting with the fox in view and a fade at an edge, and the fox's
// card still opens. Ben's preserve has a button to visit Ava: before his chores a tap says to
// finish them; after, Ava's Oak Hollow opens read-only (her animals, her fox's card, no tiles, no
// sign bubbles) and "Back to mine" returns. On a parent's phone Ava's page in Parents lists her
// living pictures, each with a still frame; removing the fox marks it not alive (the removed
// revision kept) and drops this device's copy.
// Oak Hollow's daily life: before her chores a tap on a wish bubble says to finish them. With her
// chores done and four hearts in the row: the heart row shows, the daily find is taken and lands in
// the collection row ("Finds: 1 of 20"), a pat wish is granted by rubbing the fox on today's spot,
// the fifth heart brings a gift, a snack wish is granted by taps on the tray (a first throw may
// bonk off its nose), the gift's decoration is placed on a glowing spot and joins the set, the owl
// shows its "copy me" trick with a number over each act and three picture buttons come under the
// panel: a wrong tap makes it shake its head and show the trick again, the right taps grant it, and
// the line says that's all for today. Ben visits her: her hearts and decorations show read-only,
// with no bubble, find, gift or cards under the panel, and nothing of hers is saved. Hide and seek:
// a tap on the bubble sends the fox behind today's first hiding place (only a bit of it shows), a
// tap elsewhere says "Where did it go?", and finding it three times grants the wish. At bedtime the
// fox sleeps in its den's doorway (inside the den's picture, its head and shoulders in the burrow)
// when the den is alive, and beside the den's ghost when it is not (no thought bubble at bedtime).
// Saves screenshots at 1280 x 800 and 412 x 915 (device scale 2) to the folder given.
// Run: node test/smoke/craftpreserve.mjs [outDir]
// (needs `ln -s /opt/node-tools/node_modules node_modules` when node_modules is missing)
import { chromium } from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, fallbackHash } from '../../js/logic.js';
import { openKid, openParents } from '../helpers/open-kid.mjs';
import { TEST_DAY, at } from '../helpers/clock.mjs';
import { PAGES } from '../../js/craftpages.js';
import { partMasks } from '../../js/craftpage.js';
import { pack } from '../../js/pagescan.js';
import { HOLLOW } from '../../js/preserveart.js';
import { decorBox } from '../../js/preservedecor.js';
import { EMPTY_LINE } from '../../js/craftpreserve.js';

const out = (process.argv[2] || 'previews/craftpreserve').replace(/\/$/, '');
fs.mkdirSync(out, { recursive: true });
const day = TEST_DAY;
const TABLET = { width: 1280, height: 800 };
const PHONE = { width: 412, height: 915 };
const FOX = PAGES.find((p) => p.id === 'oak-fox');
const COLORS = {
  'oak-fox': { body: '#e07b28', head: '#e8862e', tail: '#d0651c', 'leg-fn': '#5a3420', 'leg-ff': '#4a2a1a', 'leg-bn': '#5a3420', 'leg-bf': '#4a2a1a', '*': '#f4e3c8' },
  'oak-owl': { '*': '#f1f3f5', wing: '#dee2e6', head: '#ffffff' },
  'oak-frog': { '*': '#5aa648', head: '#74c254' },
  'oak-den': { '*': '#8a5a2b', crown: '#2f9e44', 'fern-1': '#37b24d', 'fern-2': '#40c057', flower: '#f783ac', 'mush-cap': '#e03131', 'mush2-cap': '#e03131' },
};

/** A kept picture of a page colored part by part (as craftalive.js artDoc keeps a scan), with a name tag and a snack. */
function docOf(t, colors) {
  const m = partMasks(t); const color = (i) => colors[t.parts[i].id] || colors['*'];
  const pal = [...new Set(t.parts.map((p, i) => color(i)))];
  const px = new Uint8Array(m.w * m.h); for (let j = 0; j < px.length; j += 1) if (m.owner[j]) px[j] = pal.indexOf(color(m.owner[j] - 1)) + 1;
  const bits = new Uint8Array((96 * 24) / 8);
  for (let y = 6; y < 18; y += 1) for (let x = 8; x < 88; x += 1) if ((x % 12 < 2) || (y === 6 && x % 12 < 8) || (y === 17 && x % 12 < 8)) { const j = y * 96 + x; bits[j >> 3] |= 128 >> (j & 7); }
  const snack = { w: 32, h: 32, pal: ['#c92a2a', '#2f9e44'], px: new Uint8Array(32 * 32) };
  for (let y = 0; y < 32; y += 1) for (let x = 0; x < 32; x += 1) if (Math.hypot(x - 16, y - 18) < 10) snack.px[y * 32 + x] = 1; else if (x >= 15 && x <= 17 && y >= 3 && y < 9) snack.px[y * 32 + x] = 2;
  return { ...pack({ lookA: { w: m.w, h: m.h, pal, px }, name: { w: 96, h: 24, bits, blank: false }, snack }), n: t.n, b: {} };
}
const ART = Object.entries(COLORS).map(([id, c]) => [`kid_ava|${id}`, { rev: 1, doc: docOf(PAGES.find((p) => p.id === id), c) }]);

function family() {
  const s = emptyState();
  s.settings.pinHash = fallbackHash('kidquest:1234');
  s.settings.sound = false;
  s.settings.questView = 'village';
  const kid = (id, name, color, pages) => ({ id, name, color, tasks: defaultTasks(), startDate: day, seenUnlocks: [], seenMoves: [], owned: [], spent: 0, buddy: { species: 'fox', outfit: { background: 'bg-meadow' } }, craft: { pages } });
  s.kids.push(kid('kid_ava', 'Ava', '#ff6b6b', Object.fromEntries(Object.keys(COLORS).map((id) => [id, { f: day, a: 1, d: day }]))));
  s.kids.push(kid('kid_ben', 'Ben', '#4dabf7', {}));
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
/**
 * Runs the page's clock on in small steps until check() holds in the page (or `limit` ms of its time pass).
 * Some of what is waited for takes real time, which the page's clock doesn't run: the preserve's code
 * (25 files) is fetched when the back door first opens, and the 30 s of page time go by in about 7 s of
 * real time. So it also waits at least 20 s by the real clock before it gives up.
 */
async function until(page, check, arg, what, limit = 30000) {
  const t0 = Date.now();
  for (let t = 0; t < limit || Date.now() - t0 < 20000; t += 250) {
    if (await page.evaluate(check, arg)) return;
    await page.clock.runFor(250);
    if (t >= limit) await new Promise((r) => { setTimeout(r, 100); });
  }
  assert.fail(`never happened: ${what}`);
}
const tap = (page, sel) => page.evaluate((q) => document.querySelector(q).click(), sel);
const text = async (page, sel) => (await page.locator(sel).first().textContent()).replace(/\s+/g, ' ').trim();
const shot = (page, name) => page.screenshot({ path: `${out}/${name}.png` });
const pv = (page) => page.evaluate(() => window.kqPreserve());
const foxOf = async (page) => (await pv(page)).animals.find((a) => a.id === 'oak-fox');
/** The panel's pixels in a box [x, y, w, h] (panel pixels), as a string to compare. */
const pixels = (page, box) => page.evaluate((b) => [...document.querySelector('.pv-canvas').getContext('2d').getImageData(b[0], b[1], b[2], b[3]).data].join(','), box);
/** Where a panel pixel is on the screen (CSS px), the stage scrolled first to show it when it is out of view (the panel is wider than the screen). */
const onScreen = (page, x, y) => page.evaluate(([u, v, W, H]) => {
  const st = document.querySelector('#craft-preserve'); const cv = document.querySelector('.pv-canvas'); const s = st.getBoundingClientRect();
  let r = cv.getBoundingClientRect(); const at = r.left + ((u + 0.5) * r.width) / W;
  if (at < s.left + 40 || at > s.right - 40) { st.scrollLeft += at - (s.left + s.right) / 2; r = cv.getBoundingClientRect(); }
  return [r.left + ((u + 0.5) * r.width) / W, r.top + ((v + 0.5) * r.height) / H];
}, [x, y, HOLLOW.W, HOLLOW.H]);
/** Scrolls the stage to `left` (CSS px; Infinity: the right end) and waits for its scroll event. */
const panTo = (page, left) => page.evaluate((x) => new Promise((done) => {
  const st = document.querySelector('#craft-preserve'); const to = Math.min(st.scrollWidth - st.clientWidth, x ?? Infinity);
  if (Math.abs(st.scrollLeft - to) < 1) { done(); return; }
  st.addEventListener('scroll', () => done(), { once: true }); st.scrollLeft = to;
}), Number.isFinite(left) ? left : null);
/** The stage's view: its screen box, scroll, the panel pixels it shows [x0, x1] and its edge fades. */
const viewOf = (page) => page.evaluate((W) => {
  const st = document.querySelector('#craft-preserve'); const r = st.getBoundingClientRect(); const k = document.querySelector('.pv-canvas').getBoundingClientRect().width / W;
  return { left: r.left, right: r.right, scroll: st.scrollLeft, max: st.scrollWidth - st.clientWidth, shows: [st.scrollLeft / k, (st.scrollLeft + st.clientWidth) / k], fade: [...st.parentElement.classList].filter((c) => c.startsWith('fade-')).sort() };
}, HOLLOW.W);

async function open(viewport, { time = at(day, '16:00'), night = 'day', fam = family() } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_|net::/.test(m.text())) errors.push(m.text()); });
  await page.clock.install({ time });
  await page.goto(site.url);
  await page.evaluate(async ([s, d, art, sky]) => {
    localStorage.setItem('kidquest.v1', JSON.stringify(s));
    localStorage.setItem('kidquest.house', JSON.stringify({ kid_ava: { day: d, inside: false, place: 'out' }, kid_ben: { day: d, inside: false, place: 'out' } }));
    localStorage.setItem('kidquest.night', sky);
    await new Promise((done, fail) => {
      const req = indexedDB.open('kidquest-craft', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('art');
      req.onsuccess = () => { const db = req.result; const tx = db.transaction('art', 'readwrite'); for (const [k, row] of art) tx.objectStore('art').put(row, k); tx.oncomplete = () => { db.close(); done(); }; tx.onerror = () => fail(tx.error); };
      req.onerror = () => fail(req.error);
    });
  }, [fam, day, ART, night]);
  await page.reload();
  return { ctx, page };
}

/** From the kid picker into the kid's Craft House and through the back door. */
async function toPreserve(page, kidId) {
  await openKid(page, `[data-action="open-kid"][data-id="${kidId}"]`);
  await page.clock.runFor(1500);
  await closeModals(page);
  if (!await page.locator('.craft-house').count()) await tap(page, '.v-craft');
  await until(page, () => Boolean(document.querySelector('.craft-house[data-live]')), null, 'in the Craft House');
  await page.clock.runFor(600);
  await tap(page, '.c-station[data-spot="gate"]');
  await until(page, () => Boolean(document.querySelector('.screen.preserve #craft-preserve[data-live] .pv-canvas')), null, 'the back door opens on the preserve');
  await page.evaluate(async () => { window.kqPreserve = (await import('./js/craftpreserve.js')).preserveState; });
}
/** Taps the fox and waits for its card. */
async function tapFox(page) {
  await until(page, () => Boolean(window.kqPreserve().animals.find((a) => a.id === 'oak-fox')?.box), null, 'the fox is drawn');
  const b = (await foxOf(page)).box;
  // the day's wild visitor may be hiding with its peek over the fox (a tap there finds the visitor,
  // not the fox), so tap a spot of the fox's box well away from any peek
  const peek = (await pv(page)).wild?.peek;
  const clear = ([u, v]) => !peek || Math.abs(u - (peek[0] + peek[2]) / 2) > (peek[2] - peek[0]) / 2 + 16 || Math.abs(v - (peek[1] + peek[3]) / 2) > (peek[3] - peek[1]) / 2 + 16;
  const spots = [[0.5, 0.5], [0.5, 0.9], [0.15, 0.9], [0.85, 0.9], [0.1, 0.5], [0.9, 0.5], [0.5, 0.1]].map(([fx, fy]) => [b[0] + b[2] * fx, b[1] + b[3] * fy]);
  const spot = spots.find(clear) || spots[0];
  const [x, y] = await onScreen(page, spot[0], spot[1]);
  await page.mouse.click(x, y);
  await until(page, () => Boolean(document.querySelector('.pv-veil .pv-card .pv-portrait canvas')), null, 'the fox\'s portrait card opens');
}
/** The panel: a whole number of device pixels a panel pixel, never smoothed. Returns that number. */
async function wholePixels(page) {
  const r = await page.evaluate(() => { const cv = document.querySelector('.pv-canvas'); const b = cv.getBoundingClientRect(); return { w: b.width, h: b.height, cw: cv.width, ch: cv.height, dpr: devicePixelRatio, ir: getComputedStyle(cv).imageRendering }; });
  assert.deepEqual([r.cw, r.ch], [HOLLOW.W, HOLLOW.H], 'the canvas is the panel\'s size');
  const q = (r.w * r.dpr) / r.cw;
  assert.ok(Math.abs(q - Math.round(q)) < 0.01 && Math.abs((r.h * r.dpr) / r.ch - q) < 0.01, `whole device pixels a panel pixel (${q})`);
  assert.equal(r.ir, 'pixelated');
  return Math.round(q);
}

// ---------- a tablet ----------
{
  const { ctx, page } = await open(TABLET);
  const tabs = ctx.pages().length;
  await toPreserve(page, 'kid_ava');
  assert.equal(await text(page, '.screen.preserve .kid-title b'), '🌿 Oak Hollow');
  assert.equal(await wholePixels(page), 5, 'on a 1280 px tablet 2.5 CSS px a panel pixel: about half the panel shows');
  // the tablet shows about HOLLOW.view of the panel, starting on the animal with today's wish; a scroll pans to the pond and the fades follow
  let v = await viewOf(page);
  assert.ok(v.max > 0 && v.shows[1] - v.shows[0] > HOLLOW.view * 0.9 && v.shows[1] - v.shows[0] < HOLLOW.view * 1.2, `about ${HOLLOW.view} panel pixels in view (${v.shows})`);
  const s0 = await pv(page); const wisher = s0.animals.find((a) => a.id === s0.life.wish?.p);
  assert.ok(wisher, 'a wish is open');
  assert.ok(v.shows[0] <= wisher.x - 30 && v.shows[1] >= wisher.x + 30, `it starts on the wishing ${wisher.id} (${v.shows})`);
  await panTo(page, 0);
  assert.deepEqual((await viewOf(page)).fade, ['fade-r'], 'a fade at the right, where there is more scene');
  await panTo(page, Infinity);
  v = await viewOf(page);
  assert.ok(v.shows[1] >= HOLLOW.W - 1 && v.shows[0] < HOLLOW.homes[3].x - 50, `scrolled to the pond (${v.shows})`);
  assert.deepEqual(v.fade, ['fade-l'], 'then a fade at the left only');
  // a mouse drag pans too (a finger's pans the stage itself), and is not a tap
  const st = await page.locator('#craft-preserve').boundingBox(); const [mx, my] = [st.x + st.width / 2 - 150, st.y + st.height / 2];
  await page.mouse.move(mx, my); await page.mouse.down();
  for (let i = 1; i <= 6; i += 1) await page.mouse.move(mx + i * 50, my);
  await page.mouse.up(); await page.clock.runFor(100);
  const dragged = await viewOf(page);
  assert.ok(Math.abs(v.scroll - dragged.scroll - 300) < 2, `dragged 300 px to the right: the view went 300 px left (${v.scroll} to ${dragged.scroll})`);
  assert.equal((await pv(page)).card, null, 'a drag opens no card');
  // "see everyone": the whole panel at once, smaller, looking only; a tap on it goes back up close there
  await page.click('.pv-all');
  await page.clock.runFor(300);
  const all = await page.evaluate(() => { const s = document.querySelector('#craft-preserve'); const r = document.querySelector('.pv-canvas').getBoundingClientRect(); return { wide: window.kqPreserve().view.wide, fits: s.scrollWidth <= s.clientWidth + 1, w: r.width, button: getComputedStyle(document.querySelector('.pv-all')).display !== 'none' && document.querySelector('.pv-all').textContent, row: document.querySelector('.pv-row').hidden, points: [...document.querySelectorAll('.pv-point')].filter((b) => !b.hidden).length }; });
  assert.deepEqual(all, { wide: true, fits: true, w: HOLLOW.W, button: 'Back', row: true, points: 0 }, 'the whole panel in view at 1 CSS px a panel pixel (2 device px); the button says Back; the pinned row and the edge pointers gone');
  await shot(page, 'everyone-tablet');
  await page.click('.pv-all');   // Back: up close where the view was
  assert.equal((await pv(page)).view.wide, false, 'Back goes back up close');
  assert.ok(Math.abs((await viewOf(page)).scroll - dragged.scroll) < 2, 'where the view was');
  assert.equal(await text(page, '.pv-all'), 'Everyone', 'the button says Everyone again');
  await page.click('.pv-all'); await page.clock.runFor(300);
  const pond = HOLLOW.homes[3]; const cr = await page.locator('.pv-canvas').boundingBox();
  await page.mouse.click(cr.x + ((pond.x + 0.5) / HOLLOW.W) * cr.width, cr.y + cr.height / 2);
  v = await viewOf(page);
  assert.equal((await pv(page)).view.wide, false, 'a tap goes back up close');
  assert.ok(v.shows[0] < pond.x - 100 && v.shows[1] > pond.x, `at the pond (${v.shows})`);
  assert.equal((await pv(page)).card, null, 'and opens no card');
  await panTo(page, 0);
  await until(page, () => window.kqPreserve().animals.length === 3 && window.kqPreserve().animals.every((a) => a.box), null, 'fox, owl and frog drawn');
  assert.equal(await page.locator('.pv-empty').count(), 0, 'not empty');
  const look = await page.evaluate(() => {
    const cv = document.querySelector('.pv-canvas'); const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    const colors = new Set(); let orange = 0;
    for (let i = 0; i < d.length; i += 4) { colors.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); if (d[i] > d[i + 1] + 40 && d[i] > d[i + 2] + 80) orange += 1; }
    return { colors: colors.size, orange };
  });
  assert.ok(look.colors > 12, `drawn, not blank (${look.colors} colors)`);
  assert.ok(look.orange > 150, `the fox's orange in it (${look.orange})`);
  // the fox moves: its box shows different pixels a moment later
  const box = (await foxOf(page)).box; const wide = [Math.max(0, box[0] - 30), Math.max(0, box[1] - 10), box[2] + 60, box[3] + 14];
  const before = await pixels(page, wide); let moved = false;
  for (let i = 0; i < 12 && !moved; i += 1) { await page.clock.runFor(250); moved = (await pixels(page, wide)) !== before; }
  assert.ok(moved, 'the fox moves');
  await page.clock.runFor(400);
  assert.equal(await text(page, '.pv-count'), '4 of 16 alive in Oak Hollow');
  assert.equal(await page.locator('.pv-tile.on canvas').count(), 4, 'a living picture on each tile');
  assert.equal(await text(page, '.pv-hint'), 'Come back after dark: someone stays awake.');
  // a tap on a sign post with no home yet: a bubble over it for about 2 seconds
  const post = HOLLOW.signs['oak-thicket'];
  const [sx, sy] = await onScreen(page, post.x, post.y - 10);
  await page.mouse.click(sx, sy);
  assert.equal(await text(page, '.pv-bubble'), 'A home will grow here.');
  const bub = await page.locator('.pv-bubble').boundingBox();
  assert.ok(bub.y + bub.height <= sy && Math.abs(bub.x + bub.width / 2 - sx) < bub.width, 'over the sign');
  await page.clock.runFor(400);
  await shot(page, 'preserve-tablet');
  await page.clock.runFor(2000);
  assert.equal(await page.locator('.pv-bubble').count(), 0, 'the bubble goes');
  // a tap on the fox's tile opens its card
  await tap(page, '.pv-tile[data-pv-tile="oak-fox"]');
  assert.equal((await pv(page)).card, 'oak-fox');
  await page.click('.pv-card [data-pv="close"]');
  // a tap on the fox: it reacts, then its card
  await tapFox(page);
  assert.equal((await pv(page)).card, 'oak-fox');
  assert.equal(await text(page, '.pv-name'), FOX.name);
  assert.equal(await text(page, '.pv-fact'), FOX.fact);
  assert.equal(await text(page, '.pv-since'), 'Alive since today');
  assert.equal(await page.locator('.pv-sign canvas').count(), 1, 'its name sign');
  assert.equal(await page.locator('.pv-snack canvas').count(), 1, 'the snack');
  await page.clock.runFor(600);
  await shot(page, 'card-tablet');
  await page.click('.pv-card [data-pv="close"]');
  assert.equal(await page.locator('.pv-veil').count(), 0, '✕ closes it');
  assert.equal((await pv(page)).card, null);
  // a tap outside the card closes it too
  await tapFox(page);
  await page.mouse.click(8, 790);
  assert.equal(await page.locator('.pv-veil').count(), 0, 'a tap outside closes it');
  assert.equal(ctx.pages().length, tabs, 'no new window or tab');
  // before her chores a wish bubble shows dimmed, and a tap on it says to finish them
  await until(page, () => Boolean(window.kqPreserve().life.bubble), null, 'a wish bubble');
  const life0 = (await pv(page)).life;
  assert.equal(life0.open, false);
  assert.equal(life0.hearts, 0);
  const [bx, by] = await onScreen(page, Math.floor(life0.bubble[0] + life0.bubble[2] / 2), Math.floor(life0.bubble[1] + 7));
  await page.mouse.click(bx, by);
  assert.equal(await text(page, '.pv-hint'), 'Finish today\'s chores first.');
  assert.equal((await pv(page)).card, null, 'the bubble took the tap');
  // back into the Craft House: the loop stops
  await tap(page, '[data-action="preserve-back"]');
  await until(page, () => Boolean(document.querySelector('.craft-house[data-live]')), null, 'back in the Craft House');
  await page.clock.runFor(300);
  assert.equal((await pv(page)).on, false, 'the preserve is left');
  // Ben has nothing alive: the den's ghost and the line
  await page.reload();
  await toPreserve(page, 'kid_ben');
  assert.equal(await text(page, '.pv-empty'), EMPTY_LINE);
  assert.equal((await pv(page)).animals.length, 0);
  await page.clock.runFor(400);
  const ghost = await page.evaluate(([x, y]) => {   // paper-white dots over the den's plot
    const d = document.querySelector('.pv-canvas').getContext('2d').getImageData(x - 40, y - 60, 80, 62).data; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 180 && d[i + 1] > 170 && d[i + 2] > 150) n += 1;
    return n;
  }, [HOLLOW.homes[0].x, HOLLOW.homes[0].y]);
  assert.ok(ghost > 40, `the den's ghost (${ghost} light pixels)`);
  assert.equal(await text(page, '.pv-count'), '0 of 16 alive in Oak Hollow');
  assert.equal(await text(page, '.pv-hint'), 'Color the den page and it will stand here.');
  await tap(page, '.pv-tile[data-pv-tile="oak-owl"]');
  assert.equal(await text(page, '.pv-hint'), 'Color the owl page, then bring it to life at the camera.');
  await shot(page, 'empty-tablet');
  // a visit to Ava: her button shows, but waits for Ben's chores
  assert.deepEqual(await page.locator('.pv-visit').allTextContents(), ['🔒 Ava'], 'one sibling with a page alive');
  await tap(page, '.pv-visit[data-kid="kid_ava"]');
  assert.match(await text(page, '.pv-hint'), /^Finish today's chores to visit: \d+ to go\.$/);
  assert.equal((await pv(page)).visit, null, 'still in his own');
  await page.locator('.pv-visits').scrollIntoViewIfNeeded();
  await shot(page, 'visit-row-tablet');
  // his chores done and checked: the visit opens on Ava's Oak Hollow, read-only
  await page.evaluate((d) => {
    const s = window.kidQuest.state; const ben = s.kids.find((k) => k.id === 'kid_ben');
    s.log[d] = { ...(s.log[d] || {}), kid_ben: { tasks: Object.fromEntries(ben.tasks.filter((t) => t.period !== 'exercise').map((t) => [t.id, { status: 'done', by: 'parent' }])) } };
    window.kidQuest.save();
  }, day);
  await tap(page, '.pv-visit[data-kid="kid_ava"]');
  await until(page, () => window.kqPreserve().visit === 'kid_ava' && window.kqPreserve().animals.length === 3 && window.kqPreserve().animals.every((a) => a.box), null, 'Ava\'s animals in the visit');
  assert.equal(await text(page, '.screen.preserve .kid-title b'), '🌿 Ava\'s Oak Hollow');
  assert.equal(await text(page, '[data-action="preserve-home"]'), 'Back to mine');
  assert.equal(await page.locator('.pv-tile').count(), 0, 'no tiles on a visit');
  assert.equal(await page.locator('.pv-visit').count(), 0, 'no visit row on a visit');
  assert.equal(await text(page, '.pv-count'), '4 of 16 alive in Oak Hollow');
  assert.equal(await text(page, '.pv-hint'), 'Tap an animal to see its card.', 'the gate\'s line is gone: on a visit only how to look');
  await page.clock.runFor(1000);   // they have faded in
  await shot(page, 'visit-tablet');
  // a visit pans the same way and can see everyone too
  await page.click('.pv-all');
  assert.equal((await pv(page)).view.wide, true, 'everyone on a visit');
  const vr = await page.locator('.pv-canvas').boundingBox();
  await page.mouse.click(vr.x + ((HOLLOW.homes[0].x + 0.5) / HOLLOW.W) * vr.width, vr.y + vr.height / 2);
  assert.equal((await pv(page)).view.wide, false, 'and back up close');
  await tapFox(page);
  assert.equal(await text(page, '.pv-fact'), FOX.fact);
  assert.equal(await text(page, '.pv-since'), 'Alive since today');
  assert.equal(await page.locator('.pv-sign canvas').count(), 1, 'her fox\'s name sign');
  await page.click('.pv-card [data-pv="close"]');
  // a sign post on a visit says nothing
  const [px, py] = await onScreen(page, post.x, post.y - 10);
  await page.mouse.click(px, py);
  assert.equal(await page.locator('.pv-bubble').count(), 0, 'no sign bubbles on a visit');
  await tap(page, '[data-action="preserve-home"]');
  await until(page, () => window.kqPreserve().visit === null && Boolean(document.querySelector('.pv-tiles')), null, 'back in his own');
  assert.equal(await text(page, '.screen.preserve .kid-title small'), 'Ben\'s nature preserve');
  assert.equal(await text(page, '.pv-count'), '0 of 16 alive in Oak Hollow');
  await ctx.close();
}

// ---------- Oak Hollow's daily life: Ava's chores done, four hearts in the row ----------
{
  const fam = family(); const ava = fam.kids[0]; const ben = fam.kids[1];
  const done = (kid) => ({ tasks: Object.fromEntries(kid.tasks.filter((t) => t.period !== 'exercise').map((t) => [t.id, { status: 'done', by: 'parent' }])) });
  fam.log[day] = { kid_ava: done(ava), kid_ben: done(ben) };
  Object.assign(ava.craft, {
    hearts: 4,
    wishes: { d: day, list: [{ p: 'oak-fox', k: 'pat', ok: 0 }, { p: 'oak-fox', k: 'snack', ok: 0 }, { p: 'oak-owl', k: 'trick', ok: 0 }] },
    decor: { lantern: { c: 2, s: 'den-sign', d: day }, flowers: { c: 0, s: 'meadow', d: day }, birdhouse: { c: 1, s: 'limb', d: day } },
  });
  const { ctx, page } = await open(TABLET, { fam });
  await toPreserve(page, 'kid_ava');
  const life = async () => (await pv(page)).life;
  const granted = (i) => page.evaluate((j) => window.kidQuest.state.kids.find((k) => k.id === 'kid_ava').craft.wishes.list[j].ok === 1, i);
  /** Waits until no animal stands over a panel pixel (an animal there takes a tap first; one standing by its gift may idle there a while before it wanders or visits home). */
  const clear = (x, y, what) => until(page, ([u, v]) => !window.kqPreserve().animals.some((a) => a.box && u >= a.box[0] - 1 && u < a.box[0] + a.box[2] + 1 && v >= a.box[1] - 1 && v < a.box[1] + a.box[3] + 1), [x, y], what, 120000);
  await until(page, () => window.kqPreserve().animals.length === 3 && window.kqPreserve().animals.every((a) => a.box) && Boolean(window.kqPreserve().life.bubble), null, 'the animals and the fox\'s bubble');
  let L = await life();
  assert.equal(L.open, true, 'her chores are done');
  assert.equal(L.hearts, 4);
  assert.deepEqual(L.wish, { i: 0, p: 'oak-fox', k: 'pat' });
  assert.deepEqual(L.decor.map((d) => d.id).sort(), ['birdhouse', 'flowers', 'lantern']);
  // the heart row, top left of the view (its own canvas): four full hearts and an empty one
  const row = await page.evaluate(() => { const g = document.querySelector('.pv-row').getContext('2d'); return [0, 1, 2, 3, 4].map((i) => [...g.getImageData(3 + i * 11 + 4, 6, 1, 1).data].slice(0, 3).join()); });
  assert.deepEqual(row.slice(0, 4), Array(4).fill('216,80,106'), 'four full hearts');
  assert.notEqual(row[4], '216,80,106', 'the fifth is empty');
  // the view started on the fox's wish; panned away, a pointer at the left edge shows the way, the row stays pinned, and a tap on the pointer glides back
  await panTo(page, Infinity);
  await until(page, () => window.kqPreserve().view.points.wish === -1, null, 'a pointer at the left edge to the fox\'s wish');
  const rowAt = await page.evaluate(() => { const r = document.querySelector('.pv-row').getBoundingClientRect(); const t = document.querySelector('#craft-preserve').getBoundingClientRect(); return [r.left - t.left, r.top - t.top]; });
  assert.ok(rowAt[0] >= 0 && rowAt[0] < 12 && rowAt[1] >= 0 && rowAt[1] < 12, `the heart row stays at the view's top left (${rowAt})`);
  await shot(page, 'pointer-tablet');
  await page.click('.pv-point[data-point="wish"]');
  assert.equal((await pv(page)).view.gliding, true, 'the view glides');
  await page.clock.runFor(400);
  let gv = (await pv(page)).view; const fb = (await life()).bubble;
  assert.ok(!gv.gliding && fb[0] > gv.x && fb[0] + fb[2] < gv.x + gv.span, `the view glided to the fox's wish (${gv.x}, ${fb})`);
  await until(page, () => window.kqPreserve().view.points.wish === 0 && document.querySelector('.pv-point[data-point="wish"]').hidden, null, 'the pointer goes');
  assert.equal(await page.locator('.pv-deco.got').count(), 3, 'her three decorations in color in the set');
  assert.equal(await text(page, '.pv-finds-t'), 'Finds: 0 of 20');
  await page.clock.runFor(300);
  await shot(page, 'life-tablet');
  // the daily find: a tap takes it, and it lands in the collection row
  const find = L.find; assert.ok(find, 'a find is tucked in the panel');
  await clear(find.x, find.y, 'no animal over the find');
  await page.mouse.click(...await onScreen(page, find.x, find.y));
  await until(page, () => window.kqPreserve().life.find === null, null, 'the find is taken');
  assert.match(await text(page, '.pv-hint'), /^You found an? [a-z'-]+( [a-z'-]+)*!$/);
  assert.equal(await text(page, '.pv-finds-t'), 'Finds: 1 of 20');
  assert.equal(await page.locator(`.pv-find.got[data-find="${find.id}"]`).count(), 1);
  // a pat: rubbing the fox on today's spot
  await until(page, () => Boolean(window.kqPreserve().life.spotAt), null, 'today\'s spot on the fox');
  L = await life();
  assert.ok(['ears', 'back', 'tail'].includes(L.spot));
  await page.mouse.move(...await onScreen(page, Math.floor(L.spotAt[0]), Math.floor(L.spotAt[1])));
  await page.mouse.down();
  await page.clock.runFor(250);   // it holds still to be patted
  const k = (await page.evaluate(() => document.querySelector('.pv-canvas').getBoundingClientRect().width)) / HOLLOW.W;   // CSS px a panel pixel
  for (let i = 0; i < 16 && !(await granted(0)); i += 1) {
    const at = (await life()).spotAt; if (!at) break;
    const [cx, cy] = await onScreen(page, Math.floor(at[0]), Math.floor(at[1]));
    await page.mouse.move(cx - 2 * k, cy, { steps: 3 }); await page.clock.runFor(60);
    await page.mouse.move(cx + 2 * k, cy, { steps: 3 }); await page.clock.runFor(60);
  }
  await page.mouse.up();
  assert.ok(await granted(0), 'the pat wish is granted');
  await page.clock.runFor(1000);
  assert.equal((await pv(page)).card, null, 'the rub is not a tap: no card opens');
  // the fifth heart: the row fills, empties into a gift by the fox, and the snack wish's bubble comes
  await until(page, () => { const l = window.kqPreserve().life; return !l.busy && Boolean(l.gift) && l.wish?.k === 'snack' && Boolean(document.querySelector('.pv-tray')); }, null, 'the gift, and the snack wish with its tray');
  L = await life();
  assert.equal(L.hearts, 0, 'the row emptied into the gift');
  assert.match(await text(page, '.pv-hint'), /^The fox brought a gift! Tap it to open\.$/);
  // a snack: a tap on the tray tosses it; the fox jumps and catches it (a first throw may bonk off its nose)
  for (let i = 0; i < 4 && !(await granted(1)); i += 1) {
    await page.click('.pv-tray');
    await until(page, () => !window.kqPreserve().life.toss, null, 'the snack is caught or lands');
  }
  assert.ok(await granted(1), 'the snack wish is granted');
  // the gift: a decoration, and its free spots glow until one is picked
  await until(page, () => !window.kqPreserve().life.busy, null, 'the heart lands');
  L = await life();
  const gift = await page.evaluate(() => window.kidQuest.state.kids.find((k2) => k2.id === 'kid_ava').craft.gift);
  assert.equal(gift.kind, 'decor', 'the first gift is a decoration');
  await clear(L.gift.x, L.gift.y - 6, 'no animal over the gift');
  await page.mouse.click(...await onScreen(page, L.gift.x, L.gift.y - 6));
  await until(page, () => Boolean(window.kqPreserve().life.placing), null, 'the gift opens on spots to choose');
  assert.match(await text(page, '.pv-hint'), /Tap a glowing spot to put it there\.$/);
  const spots = (await life()).placing;
  assert.ok(spots.length > 0 && spots.every((p) => !['den-sign', 'meadow', 'limb'].includes(p.id)), 'only free spots');
  await page.clock.runFor(300);
  await shot(page, 'gift-placing-tablet');
  const spot = spots[spots.length >> 1]; const b = decorBox(gift.id, gift.c);
  await page.mouse.click(...await onScreen(page, Math.floor(spot.x + b.x + b.w / 2), Math.floor(spot.y + b.y + b.h / 2)));
  await until(page, () => !window.kqPreserve().life.placing, null, 'the decoration is placed');
  assert.deepEqual((await life()).decor.find((d) => d.id === gift.id), { id: gift.id, s: spot.id });
  assert.match(await text(page, '.pv-hint'), /! It's here for good\.$/);
  assert.equal(await page.locator('.pv-deco.got').count(), 4, 'it joins the set');
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v1')).kids.find((k2) => k2.id === 'kid_ava').craft);
  assert.equal(kept.decor[gift.id].s, spot.id, 'saved');
  assert.equal(kept.gift, undefined);
  // the owl's trick: it shows its sequence, then three picture buttons; a wrong tap makes it shake its head and show it again
  await until(page, () => window.kqPreserve().life.wish?.k === 'trick' && Boolean(window.kqPreserve().life.bubble), null, 'the owl\'s trick bubble');
  L = await life();
  await page.mouse.click(...await onScreen(page, Math.floor(L.bubble[0] + L.bubble[2] / 2), Math.floor(L.bubble[1] + 7)));
  await until(page, () => window.kqPreserve().life.trick?.phase === 'show', null, 'the owl shows its trick');
  await until(page, () => !window.kqPreserve().view.gliding, null, 'the view glides to the owl');
  gv = (await pv(page)).view; const owl = (await pv(page)).animals.find((a) => a.id === 'oak-owl');
  assert.ok(owl.x > gv.x + gv.span * 0.3 && owl.x < gv.x + gv.span * 0.7, `the game began: the owl in the middle of the view (${owl.x}, ${gv.x})`);
  assert.equal(await page.locator('.pv-trick').count(), 3, 'three trick buttons');
  assert.deepEqual(await page.locator('.pv-trick span').allTextContents(), ['Flap', 'Swivel', 'Wink']);
  assert.equal(await page.locator('.pv-trick canvas').count(), 3, 'each with the owl doing it');
  assert.equal(await page.locator('.pv-trick:disabled').count(), 3, 'not the kid\'s turn while it shows');
  await until(page, () => window.kqPreserve().life.trick?.phase === 'copy', null, 'the kid\'s turn');
  const { seq } = (await life()).trick;
  assert.equal(seq.length, 2, 'two acts long at friendship 0');
  const wrong = ['flap', 'swivel', 'wink'].find((a) => a !== seq[0]);
  await page.locator('.pv-life').scrollIntoViewIfNeeded();
  await shot(page, 'trick-buttons-tablet');
  await page.click(`.pv-trick[data-trick="${wrong}"]`);
  assert.equal(await text(page, '.pv-hint'), 'Not quite! Watch again.');
  await until(page, () => window.kqPreserve().life.trick?.phase === 'show', null, 'it shakes its head and shows the trick again');
  await until(page, () => window.kqPreserve().life.trick?.phase === 'copy', null, 'the kid\'s turn again');
  assert.ok(!(await granted(2)), 'a wrong tap grants nothing');
  for (const act of seq) await page.click(`.pv-trick[data-trick="${act}"]`);
  await until(page, () => !window.kqPreserve().life.busy && !window.kqPreserve().life.wish && !window.kqPreserve().life.trick, null, 'every wish granted');
  assert.equal(await page.locator('.pv-trick').count(), 0, 'the buttons go');
  assert.ok(await granted(2));
  assert.equal(await text(page, '.pv-hint'), 'That\'s all the wishes today. Come back tomorrow!');
  assert.equal((await life()).hearts, 2);
  await page.locator('.pv-life').scrollIntoViewIfNeeded();
  await shot(page, 'collection-tablet');
  // Ben visits: her hearts and decorations, read-only
  const before = await page.evaluate(() => localStorage.getItem('kidquest.v1'));
  await page.reload();
  await toPreserve(page, 'kid_ben');
  assert.equal(await page.locator('.pv-life').count(), 1, 'his own card under his panel');
  await tap(page, '.pv-visit[data-kid="kid_ava"]');
  await until(page, () => window.kqPreserve().visit === 'kid_ava' && window.kqPreserve().animals.length === 3 && window.kqPreserve().animals.every((a) => a.box), null, 'Ava\'s animals in the visit');
  await page.clock.runFor(1000);
  L = await life();
  assert.equal(L.own, false);
  assert.equal(L.hearts, 2, 'her heart row');
  assert.equal(L.decor.length, 4, 'her decorations');
  assert.deepEqual([L.wish, L.bubble, L.find, L.gift], [null, null, null, null], 'no bubble, find or gift');
  assert.equal(await page.locator('.pv-life').count(), 0, 'no collection card on a visit');
  await shot(page, 'visit-life-tablet');
  const avaOf = (json) => JSON.stringify(JSON.parse(json).kids.find((k2) => k2.id === 'kid_ava').craft);
  assert.equal(avaOf(await page.evaluate(() => localStorage.getItem('kidquest.v1'))), avaOf(before), 'nothing of hers is saved on a visit');
  await ctx.close();
}

// ---------- hide and seek: Ava's chores done, the fox wishes to play ----------
{
  const fam = family(); const ava = fam.kids[0];
  fam.log[day] = { kid_ava: { tasks: Object.fromEntries(ava.tasks.filter((t) => t.period !== 'exercise').map((t) => [t.id, { status: 'done', by: 'parent' }])) } };
  ava.craft.wishes = { d: day, list: [{ p: 'oak-fox', k: 'hide', ok: 0 }] };
  const { ctx, page } = await open(TABLET, { fam });
  await toPreserve(page, 'kid_ava');
  const life = async () => (await pv(page)).life;
  await until(page, () => window.kqPreserve().animals.every((a) => a.box) && Boolean(window.kqPreserve().life.bubble), null, 'the fox\'s hide bubble');
  let L = await life();
  assert.deepEqual(L.wish, { i: 0, p: 'oak-fox', k: 'hide' });
  await page.mouse.click(...await onScreen(page, Math.floor(L.bubble[0] + L.bubble[2] / 2), Math.floor(L.bubble[1] + 7)));
  assert.equal(await text(page, '.pv-hint'), 'Hide and seek! Find the fox.');
  const seen = [];
  for (let n = 0; n < 3; n += 1) {
    await until(page, (k) => { const h = window.kqPreserve().life.hide; return h && h.found === k && h.settled && Boolean(h.peek); }, n, `the fox hides (${n + 1})`);
    L = await life(); seen.push(L.hide.spot);
    const hv = (await pv(page)).view; const hx = (L.hide.peek[0] + L.hide.peek[2]) / 2;
    assert.ok(hx > hv.x && hx < hv.x + hv.span, `the view followed the dash (${hx}, ${hv.x})`);
    const fox = (await pv(page)).animals.find((a) => a.id === 'oak-fox');
    assert.equal(fox.hidden, L.hide.spot);
    const [x0, y0, x1, y1] = L.hide.peek;
    assert.ok((x1 - x0 + 1) * (y1 - y0 + 1) < 56 * 56 * 0.6, `only a bit of it shows (${L.hide.peek})`);
    if (n === 0) {   // a tap far from it
      await page.mouse.click(...await onScreen(page, x0 > 240 ? 40 : 440, 30));
      assert.equal(await text(page, '.pv-hint'), 'Where did it go?');
    }
    await page.clock.runFor(200);
    if (L.hide.spot === 'stump' || n === 0) await shot(page, L.hide.spot === 'stump' ? 'hide-stump-tablet' : 'hide-tablet');
    // a tap on what shows of it; on a slow machine it can peek out more, or the view glide back to it, between the look and the tap, so then it is tapped again
    const found = () => page.evaluate((k) => (window.kqPreserve().life.hide?.found ?? 3) > k, n);
    for (let tries = 0; tries < 5 && !await found(); tries += 1) {
      await until(page, () => window.kqPreserve().life.hide.settled, null, 'it sits still');
      const p = (await life()).hide.peek;
      await page.mouse.click(...await onScreen(page, Math.floor((p[0] + p[2]) / 2), Math.floor((p[1] + p[3]) / 2)));
      if (!await found()) await page.clock.runFor(700);
    }
    assert.ok(await found(), `found (${n + 1})`);
  }
  assert.equal(new Set(seen).size, 3, `three different places (${seen})`);
  await until(page, () => !window.kqPreserve().life.busy && !window.kqPreserve().life.hide, null, 'the wish is granted');
  assert.equal(await page.evaluate(() => window.kidQuest.state.kids.find((k) => k.id === 'kid_ava').craft.wishes.list[0].ok), 1, 'granted and saved');
  assert.equal((await life()).hearts, 1);
  await until(page, () => !window.kqPreserve().animals.find((a) => a.id === 'oak-fox').place, null, 'the fox goes back to its spot');
  // a tap on the colored den (its crown, clear of the fox): the fox runs to its doorway and peeks out, then comes back
  await page.mouse.click(...await onScreen(page, HOLLOW.homes[0].x, HOLLOW.homes[0].y - 62));
  await until(page, () => { const f = window.kqPreserve().animals.find((a) => a.id === 'oak-fox'); return f.home.visit === 'there' && f.inHome === 'oak-den' && f.inDoor && f.place.join() === f.home.at.join(); }, null, 'the fox peeks out of its doorway');
  await until(page, () => { const f = window.kqPreserve().animals.find((a) => a.id === 'oak-fox'); return !f.home.visit && !f.place && !f.inHome; }, null, 'the fox comes back');
  await ctx.close();
}

// ---------- a parent's phone: Ava's living pictures, and removing one ----------
{
  const { ctx, page } = await open(PHONE);
  await openParents(page);
  for (const d of '1234') await page.click(`[data-pin="${d}"]`);
  await page.click('[data-action="tab"][data-tab="kids"]');
  await page.click('[data-action="edit-kid"][data-id="kid_ava"]');
  await page.waitForSelector('.living-pictures .lp-row');
  await until(page, () => document.querySelectorAll('.living-pictures .lp-pic canvas').length === 4, null, 'a still frame on each row');
  assert.deepEqual(await page.locator('.living-pictures .lp-row b').allTextContents(), [...PAGES].filter((p) => COLORS[p.id]).sort((a, b) => a.n - b.n).map((p) => p.name), 'each page alive, in page order');
  assert.equal(await text(page, '.lp-row[data-lp="oak-fox"] small'), 'Alive since today');
  await page.locator('.living-pictures').scrollIntoViewIfNeeded();
  await shot(page, 'parent-pictures-phone');
  await page.click('.lp-row[data-lp="oak-fox"] [data-action="living-remove"]');
  assert.match(await text(page, '#modal h2'), /^Remove Ava's Red fox\?$/);
  await page.click('#modal [data-action="modal-yes"]');
  await until(page, () => !document.querySelector('.lp-row[data-lp="oak-fox"]'), null, 'the fox leaves the list');
  assert.equal(await page.locator('.living-pictures .lp-row').count(), 3);
  const after = await page.evaluate(async () => ({
    entry: window.kidQuest.state.kids.find((k) => k.id === 'kid_ava').craft.pages['oak-fox'],
    held: await (await import('./js/craftstore.js')).loadArt('kid_ava', 'oak-fox'),
  }));
  assert.deepEqual(after.entry, { f: day, a: 0, r: 1 }, 'not alive, the removed revision kept');
  assert.equal(after.held, null, 'this device\'s copy is gone');
  await ctx.close();
}

// ---------- bedtime, under the night panel ----------
{
  const { ctx, page } = await open(TABLET, { time: new Date(`${day}T05:30:00-07:00`), night: 'night' });
  await toPreserve(page, 'kid_ava');
  await until(page, () => window.kqPreserve().animals.length === 3 && window.kqPreserve().animals.every((a) => a.box), null, 'fox, owl and frog drawn');
  await until(page, () => window.kqPreserve().animals.find((a) => a.id === 'oak-fox').act === 'sleep', null, 'the fox is asleep');
  const s = await pv(page);
  assert.equal(s.night, true);
  assert.equal(s.animals.find((a) => a.id === 'oak-owl').asleep, false, 'the owl is awake');
  assert.equal(await text(page, '.pv-hint'), 'Shh, they are sleeping. Tap softly to see a card.');
  // the den is alive: the fox sleeps in its doorway, drawn inside the den's picture
  const fox = s.animals.find((a) => a.id === 'oak-fox');
  assert.equal(fox.home.color, true, 'it has moved in');
  assert.equal(fox.inHome, 'oak-den'); assert.equal(fox.inDoor, true, 'only what shows through the burrow is drawn');
  assert.deepEqual(fox.place, fox.home.bedAt, 'in the doorway');
  assert.ok(Math.abs(fox.home.door[0] - HOLLOW.homes[0].x) < 30 && fox.home.door[1] < HOLLOW.homes[0].y, 'the den\'s doorway');
  assert.ok(fox.box && Math.abs(fox.box[0] + fox.box[2] / 2 - fox.home.door[0]) < 16 && fox.box[1] + fox.box[3] <= fox.home.door[1] + 12, 'what shows of it is in the doorway');
  await page.clock.runFor(1500);
  await shot(page, 'preserve-night-tablet');
  await shot(page, 'den-doorway-night-tablet');
  // a tap on the sleeping fox: it stirs, and its card opens
  const b = (await foxOf(page)).box;
  // the day's wild visitor may be hiding with its peek over the fox (a tap there finds the visitor,
  // not the fox), so tap a spot of the fox's box well away from any peek
  const peek = (await pv(page)).wild?.peek;
  const clear = ([u, v]) => !peek || Math.abs(u - (peek[0] + peek[2]) / 2) > (peek[2] - peek[0]) / 2 + 16 || Math.abs(v - (peek[1] + peek[3]) / 2) > (peek[3] - peek[1]) / 2 + 16;
  const spots = [[0.5, 0.5], [0.5, 0.9], [0.15, 0.9], [0.85, 0.9], [0.1, 0.5], [0.9, 0.5], [0.5, 0.1]].map(([fx, fy]) => [b[0] + b[2] * fx, b[1] + b[3] * fy]);
  const spot = spots.find(clear) || spots[0];
  const [x, y] = await onScreen(page, spot[0], spot[1]);
  await page.mouse.click(x, y);
  let stirred = false;
  for (let t = 0; t < 1200 && !stirred; t += 50) { await page.clock.runFor(50); const fox = await foxOf(page); stirred = fox.act !== 'sleep'; }
  assert.ok(stirred, 'the sleeping fox stirs');
  await until(page, () => Boolean(document.querySelector('.pv-veil .pv-card .pv-portrait canvas')), null, 'the sleeping fox\'s card opens');
  await ctx.close();
}

// ---------- bedtime with the den not alive: the fox camps by its ghost ----------
{
  const fam = family(); delete fam.kids[0].craft.pages['oak-den'];
  const { ctx, page } = await open(TABLET, { time: new Date(`${day}T05:30:00-07:00`), night: 'night', fam });
  await toPreserve(page, 'kid_ava');
  await until(page, () => window.kqPreserve().animals.find((a) => a.id === 'oak-fox')?.act === 'sleep' && Boolean(window.kqPreserve().animals.find((a) => a.id === 'oak-fox').box), null, 'the fox is asleep');
  const fox = (await pv(page)).animals.find((a) => a.id === 'oak-fox');
  assert.equal(fox.home.color, false, 'its home is a ghost');
  assert.equal(fox.inHome, null);
  assert.deepEqual(fox.place, fox.home.at, 'beside the ghost');
  assert.ok(fox.home.at[0] > HOLLOW.homes[0].x && fox.home.at[0] < HOLLOW.homes[0].x + 90, 'just right of the den\'s plot');
  assert.equal(fox.bubble, false, 'no thought bubble at bedtime');
  await page.clock.runFor(1200);
  await shot(page, 'ghost-camp-night-tablet');
  await ctx.close();
}

// ---------- a phone ----------
{
  const { ctx, page } = await open(PHONE);
  await toPreserve(page, 'kid_ava');
  assert.equal(await wholePixels(page), 4, '2 CSS px a panel pixel on a phone');
  const side = await page.evaluate(() => { const s = document.querySelector('#craft-preserve'); return [s.scrollWidth, s.clientWidth]; });
  assert.ok(side[0] > side[1], 'the stage scrolls sideways');
  await until(page, () => Boolean(window.kqPreserve().animals.find((a) => a.id === 'oak-fox')?.box), null, 'the fox is drawn');
  const view = await viewOf(page); const s1 = await pv(page); const w1 = s1.animals.find((a) => a.id === s1.life.wish?.p);
  assert.ok(view.shows[0] <= w1.x - 20 && view.shows[1] >= w1.x + 20, `it starts on the wishing ${w1.id} (${view.shows})`);
  assert.ok(view.fade.includes('fade-r') || view.fade.includes('fade-l'), `a fade at an edge with more scene (${view.fade})`);
  await page.clock.runFor(400);
  await shot(page, 'preserve-phone');
  await tapFox(page);
  assert.equal(await text(page, '.pv-fact'), FOX.fact);
  await page.clock.runFor(600);
  await shot(page, 'card-phone');
  await page.click('.pv-card [data-pv="close"]');
  await ctx.close();
}

await browser.close();
site.close();
if (errors.length) { console.log(errors.join('\n')); process.exit(1); }
console.log('craftpreserve: ok');
