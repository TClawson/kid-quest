// Coral Cove, the preserve's ocean (js/cove.js), in the real app. Ava's turtle, jellyfish, manta ray and
// lionfish are alive and so is her kelp forest, their pictures in the device's store (made here from the pages'
// own shapes, two of them from the patterned drawing), and her newest animal is an ocean one, so the back door
// opens on the Cove: one canvas drawn at whole device pixels, her four animals in it and moving, the strip "5 of
// 12 alive in Coral Cove". A tap on the turtle opens its card with the page's fact, ✕ closes it; a tile not alive
// says where its page is. A tap on the kelp forest sends someone who lives there home, they stay in it a while,
// and another tap has them out again; the sea arch, a page on her rack, stands there in dashes and says so. "Everyone" shows the whole panel and a tap in it goes there. A finger held on the water and drawn
// leaves a trail and does not pan the view; a finger that moves at once pans it and leaves none. Before her
// chores nobody follows and a line says why; with them done the nearest animal follows the trail and gets to its
// end. "Oak Hollow" and the sign on the buoy go up, "Coral Cove" goes down, and the back door opens again where
// she was. At bedtime (5:30 AM in Denver) all sleep but the jellyfish, which glows, the turtle in the kelp. Ben has no ocean animal:
// his back door opens on Oak Hollow, and his Cove is empty water with a line. On a phone it all fits.
// Saves screenshots at 1280 x 800 and 412 x 915 (device scale 2) to the folder given.
// Run: node test/smoke/cove.mjs [outDir]
import { chromium } from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, fallbackHash } from '../../js/logic.js';
import { openKid } from '../helpers/open-kid.mjs';
import { TEST_DAY, at } from '../helpers/clock.mjs';
import { PAGES, pageFor } from '../../js/craftpages.js';
import { partMasks } from '../../js/craftpage.js';
import { pack } from '../../js/pagescan.js';
import { COVE } from '../../js/coveart.js';
import { COVE_EMPTY, COVE_HINTS } from '../../js/coverules.js';

const out = (process.argv[2] || 'previews/cove').replace(/\/$/, ''); fs.mkdirSync(out, { recursive: true });
const day = TEST_DAY; const TABLET = { width: 1280, height: 800 }; const PHONE = { width: 412, height: 915 };
const COLORS = {   // two of them blue: they must still show on blue water
  'reef-turtle': [101, ['#5f8f4e', '#8a6a3a', '#6fa45b', '#a5824a', '#4f7d40']],
  'reef-lionfish': [152, ['#e4572e', '#f7d154', '#7a5ba6', '#f08fa0', '#1f8a9c']],
  'reef-jelly': [104, ['#8fb8ea', '#c58bc4', '#b9d3f2', '#e3c6e2', '#9cc4ee']],
  'reef-manta': [105, ['#2f6db5', '#4d8fd0', '#2a5f9e', '#e9eef4', '#3b7cc4']],
  'reef-kelp': [160, ['#6f8f3a', '#a9b84a', '#4f7a45', '#c98d4a', '#8a6a9a']],
};
/** A kept picture of a page colored part by part (as craftalive.js artDoc keeps a scan). */
function docOf(id, [n, pal]) {
  const t = pageFor(id, n); assert.equal(t.n, n); const m = partMasks(t); const px = new Uint8Array(m.w * m.h); for (let j = 0; j < px.length; j += 1) if (m.owner[j]) px[j] = 1 + ((m.owner[j] - 1) % pal.length);
  return { ...pack({ lookA: { w: m.w, h: m.h, pal, px }, name: { w: 96, h: 24, bits: new Uint8Array(288), blank: true }, snack: null }), n, b: {} };
}
const ART = Object.entries(COLORS).map(([id, c]) => [`kid_ava|${id}`, { rev: 1, doc: docOf(id, c) }]);

function family(done = false) {
  const s = emptyState(); s.settings.pinHash = fallbackHash('kidquest:1234'); s.settings.sound = false; s.settings.questView = 'village';
  const kid = (id, name, color, pages) => ({ id, name, color, tasks: defaultTasks(), startDate: day, seenUnlocks: [], seenMoves: [], owned: [], spent: 0, buddy: { species: 'fox', outfit: { background: 'bg-meadow' } }, craft: { pages } });
  s.kids.push(kid('kid_ava', 'Ava', '#ff6b6b', Object.fromEntries(Object.keys(COLORS).map((id) => [id, { f: day, a: 1, d: day }])))); s.kids.push(kid('kid_ben', 'Ben', '#4dabf7', {}));
  if (done) s.log[day] = Object.fromEntries(s.kids.map((k) => [k.id, { tasks: Object.fromEntries(k.tasks.filter((t) => t.period !== 'exercise').map((t) => [t.id, { status: 'done', by: 'parent' }])) }]));
  return s;
}

const site = await serve('.'); const browser = await chromium.launch(); const errors = [];
async function closeModals(page) {
  for (let i = 0; i < 6 && await page.locator('#modal:not([hidden])').count(); i += 1) { const c = page.locator('#modal [data-action="modal-close"]'); if (await c.count()) await c.first().evaluate((b) => b.click()); else await page.keyboard.press('Escape'); await page.clock.runFor(400); }
}
/** Runs the page's clock on in small steps until check() holds in the page (or `limit` ms of its time pass). */
async function until(page, check, arg, what, limit = 30000) { for (let t = 0; t < limit; t += 250) { if (await page.evaluate(check, arg)) return; await page.clock.runFor(250); } assert.fail(`never happened: ${what}`); }
const tap = (page, sel) => page.evaluate((q) => document.querySelector(q).click(), sel);
const text = async (page, sel) => (await page.locator(sel).first().textContent()).replace(/\s+/g, ' ').trim();
const shot = (page, name) => page.screenshot({ path: `${out}/${name}.png` });
const cove = (page) => page.evaluate(() => window.kqCove());
const pixels = (page, box) => page.evaluate((b) => [...document.querySelector('.cove .pv-canvas').getContext('2d').getImageData(b[0], b[1], b[2], b[3]).data].join(','), box);
/** Where a panel pixel is on the screen (CSS px), the stage scrolled first to show it when it is out of view. */
const onScreen = (page, x, y) => page.evaluate(([u, v, W, H]) => {
  const st = document.querySelector('#craft-cove'); const cv = document.querySelector('.pv-canvas'); const s = st.getBoundingClientRect(); let r = cv.getBoundingClientRect(); const px = r.left + ((u + 0.5) * r.width) / W;
  if (px < s.left + 40 || px > s.right - 40) { st.scrollLeft += px - (s.left + s.right) / 2; r = cv.getBoundingClientRect(); }
  return [r.left + ((u + 0.5) * r.width) / W, r.top + ((v + 0.5) * r.height) / H];
}, [x, y, COVE.W, COVE.H]);
/** A spot at a home's foot, panel pixels: a tap there is the home's, not somebody's who swims by. */
const spotOn = async (page, id) => { const [x0, , , y1] = (await cove(page)).homes.find((h) => h.id === id).box; return [x0 + 16, y1 - 6]; };
const scrollOf = (page) => page.evaluate(() => document.querySelector('#craft-cove').scrollLeft);

async function open(viewport, { time = at(day, '16:00'), night = 'day', done = false } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 }); const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_|net::/.test(m.text())) errors.push(m.text()); });
  await page.clock.install({ time }); await page.goto(site.url);
  await page.evaluate(async ([s, d, art, sky]) => {
    localStorage.setItem('kidquest.v1', JSON.stringify(s)); localStorage.setItem('kidquest.house', JSON.stringify({ kid_ava: { day: d, inside: false, place: 'out' }, kid_ben: { day: d, inside: false, place: 'out' } })); localStorage.setItem('kidquest.night', sky);
    await new Promise((ok, fail) => {
      const req = indexedDB.open('kidquest-craft', 1); req.onupgradeneeded = () => req.result.createObjectStore('art'); req.onerror = () => fail(req.error);
      req.onsuccess = () => { const db = req.result; const tx = db.transaction('art', 'readwrite'); for (const [k, row] of art) tx.objectStore('art').put(row, k); tx.oncomplete = () => { db.close(); ok(); }; tx.onerror = () => fail(tx.error); };
    });
  }, [family(done), day, ART, night]);
  await page.reload(); return { ctx, page };
}
const inCove = (page) => until(page, () => Boolean(document.querySelector('.screen.cove #craft-cove[data-live] .pv-canvas')) && !document.querySelector('.cv-dive'), null, 'Coral Cove is there');
const inHollow = (page) => until(page, () => Boolean(document.querySelector('.screen.preserve #craft-preserve[data-live] .pv-canvas')) && !document.querySelector('.cv-dive'), null, 'Oak Hollow is there');
async function backDoor(page) { await until(page, () => Boolean(document.querySelector('.craft-house[data-live]')), null, 'in the Craft House'); await page.clock.runFor(600); await closeModals(page); await tap(page, '.c-station[data-spot="gate"]'); }
async function toDoor(page, kidId) {
  await openKid(page, `[data-action="open-kid"][data-id="${kidId}"]`); await page.clock.runFor(1500); await closeModals(page);
  if (!await page.locator('.craft-house').count()) await tap(page, '.v-craft');
  await backDoor(page);
}
async function toCove(page) { await toDoor(page, 'kid_ava'); await inCove(page); await page.evaluate(async () => { window.kqCove = (await import('./js/cove.js')).coveState; }); await page.clock.runFor(1300); await closeModals(page); await until(page, () => window.kqCove().animals.length === 4 && window.kqCove().animals.every((a) => a.box), null, 'four animals are drawn'); }
/** Holds the mouse (as a finger) on a panel spot, then draws dx, dy panel pixels in steps. */
async function stir(page, x, y, dx, dy, { hold = 500, steps = 24 } = {}) {
  const [sx, sy] = await onScreen(page, x, y); const { k } = (await cove(page)).view; await page.mouse.move(sx, sy); await page.mouse.down(); if (hold) await page.clock.runFor(hold);
  for (let i = 1; i <= steps; i += 1) { await page.mouse.move(sx + (dx * k * i) / steps, sy + (dy * k * i) / steps); await page.clock.runFor(40); }
}

// ---------- a tablet ----------
{
  const { ctx, page } = await open(TABLET); await toCove(page);
  assert.equal(await text(page, '.screen.cove .kid-title b'), '🌊 Coral Cove'); assert.equal(await text(page, '.pv-count'), '5 of 12 alive in Coral Cove'); assert.equal(await text(page, '.pv-hint'), COVE_HINTS.stir);
  const r = await page.evaluate(() => { const cv = document.querySelector('.pv-canvas'); const b = cv.getBoundingClientRect(); return { w: b.width, h: b.height, cw: cv.width, ch: cv.height, dpr: devicePixelRatio, ir: getComputedStyle(cv).imageRendering }; });
  assert.deepEqual([r.cw, r.ch, r.ir], [COVE.W, COVE.H, 'pixelated']); const q = (r.w * r.dpr) / r.cw; assert.ok(Math.abs(q - Math.round(q)) < 0.01 && Math.abs((r.h * r.dpr) / r.ch - q) < 0.01, `whole device pixels a panel pixel (${q})`);
  // every animal is drawn (its box differs from the water a while later) and moves
  let s = await cove(page); const before = await Promise.all(s.animals.map((a) => pixels(page, a.box))); await page.clock.runFor(700); for (const [i, a] of s.animals.entries()) assert.notEqual(await pixels(page, a.box), before[i], `${a.id} moves`);
  assert.equal(new Set(await page.evaluate(() => [...document.querySelectorAll('.pv-tile.on')].map((b) => b.querySelector('canvas').toDataURL()))).size, 5, 'a picture on each tile');
  await shot(page, 'cove-tablet-day');
  // the turtle's card
  s = await cove(page); const turtle = s.animals.find((a) => a.id === 'reef-turtle'); await page.mouse.click(...await onScreen(page, turtle.x, turtle.y)); await until(page, () => Boolean(document.querySelector('.pv-veil .pv-card .pv-portrait canvas')), null, "the turtle's card opens");
  assert.equal((await cove(page)).card, 'reef-turtle'); assert.ok((await text(page, '.pv-card')).includes(pageFor('reef-turtle').fact)); await page.clock.runFor(600); await shot(page, 'cove-card');
  await tap(page, '.pv-card [aria-label="Close"], .pv-card button'); await until(page, () => !document.querySelector('.pv-veil'), null, 'the card closes'); assert.equal((await cove(page)).card, null);
  await tap(page, '[data-pv-tile="reef-seahorse"]'); assert.equal(await text(page, '.pv-hint'), 'The seahorse page is hiding in one of your chores.');
  // the homes: the kelp forest is hers, the other two are on her rack; a tap sends someone home, and out again
  assert.deepEqual((await cove(page)).homes.map((h) => [h.id, h.look]), [['reef-kelp', 'color'], ['reef-coral', 'ghost'], ['reef-arch', 'ghost']]);
  await tap(page, '[data-pv-tile="reef-kelp"]'); assert.equal(await text(page, '.pv-hint'), pageFor('reef-kelp').fact);
  const homeTap = async (id) => { const at = await spotOn(page, id); await page.mouse.click(...await onScreen(page, ...at)); await page.clock.runFor(60); }; const inKelp = async () => (await cove(page)).homes[0].in;
  await until(page, () => !window.kqCove().homes[0].in.length && !window.kqCove().animals.some((a) => a.visit), null, 'the kelp forest is empty', 60000); await homeTap('reef-kelp');
  const guest = (await cove(page)).animals.find((a) => a.visit); assert.ok(['reef-turtle', 'reef-jelly'].includes(guest?.id), `${guest?.id} goes home`); assert.equal(await text(page, '.pv-hint'), `The ${pageFor(guest.id).name.toLowerCase()} is swimming home.`);
  await until(page, (id) => window.kqCove().animals.find((a) => a.id === id).visit === 'stay', guest.id, `the ${guest.id} is home`, 40000); assert.deepEqual(await inKelp(), [guest.id]); await page.clock.runFor(700); await shot(page, 'cove-home');
  await homeTap('reef-kelp'); if ((await cove(page)).card) { await tap(page, '.pv-card [aria-label="Close"], .pv-card button'); await until(page, () => !document.querySelector('.pv-veil'), null, 'the card closes'); } await until(page, () => window.kqCove().homes[0].in.length === 0, null, 'out again', 60000);
  await homeTap('reef-arch'); assert.equal(await text(page, '.pv-hint'), 'Color the sea arch page, then bring it to life at the camera.');
  // everyone at once, and back to a place in it
  await tap(page, '.pv-all'); await page.clock.runFor(500); const w = await page.evaluate(() => { const st = document.querySelector('#craft-cove'); return st.scrollWidth - st.clientWidth; }); assert.ok(w <= 1, `the whole panel shows (${w})`); await shot(page, 'cove-everyone');
  { const b = await page.locator('.cove .pv-canvas').boundingBox(); await page.mouse.click(b.x + b.width * 0.92, b.y + b.height * 0.7); await page.clock.runFor(400); assert.equal((await cove(page)).view.wide, false); assert.ok((await cove(page)).view.x > 380, 'it goes to the tapped side'); }
  // a finger that moves at once pans and stirs nothing
  let from = await scrollOf(page); await stir(page, 700, 60, 90, 0, { hold: 0, steps: 6 }); await page.mouse.up(); assert.ok(from - await scrollOf(page) > 100, 'the view panned'); assert.equal((await cove(page)).trail, 0); assert.equal((await cove(page)).card, null, 'and that was no tap');
  await page.clock.runFor(600);
  // held first, it stirs and the view stays; before her chores nobody follows
  from = await scrollOf(page); await stir(page, 560, 100, 110, 30); s = await cove(page); assert.equal(s.stirring, true); assert.ok(s.trail > 10, `a trail of ${s.trail}`); assert.equal(s.follows, null); assert.equal(await text(page, '.pv-hint'), "Finish today's chores and someone will follow your bubbles!"); assert.equal(await scrollOf(page), from, 'the view stayed');
  await shot(page, 'cove-stir-day'); await page.mouse.up(); await page.clock.runFor(3500); s = await cove(page); assert.equal(s.stirring, false); assert.equal(s.trail, 0, 'the bubbles are gone');
  // up by the button, down by the button, up by the sign on the buoy's rope, and the back door opens where she was
  await tap(page, '[data-action="cove-up"]'); await inHollow(page); assert.equal(await text(page, '.kid-title b'), '🌿 Oak Hollow');
  await page.click('[data-action="cove-down"]'); await page.clock.runFor(400); await shot(page, 'cove-dive'); await inCove(page); await page.clock.runFor(600);
  const [bx, by, bw, bh] = COVE.buoy.sign; await page.mouse.click(...await onScreen(page, bx + bw / 2, by + bh / 2)); await inHollow(page);
  await tap(page, '[data-action="preserve-back"]'); await backDoor(page); await inHollow(page);
  await tap(page, '[data-action="cove-down"]'); await inCove(page); await tap(page, '[data-action="preserve-back"]'); await backDoor(page); await inCove(page);
  // Ben has no ocean animal
  await page.close(); await ctx.close();
}
{
  const { ctx, page } = await open(TABLET); await toDoor(page, 'kid_ben'); await inHollow(page); await tap(page, '[data-action="cove-down"]'); await inCove(page); await page.clock.runFor(500);
  assert.equal(await text(page, '.pv-empty'), COVE_EMPTY); assert.equal(await text(page, '.pv-count'), '0 of 12 alive in Coral Cove'); await shot(page, 'cove-empty'); await ctx.close();
}
// ---------- the evening, chores done: someone follows the glowing trail to its end ----------
{
  const { ctx, page } = await open(TABLET, { night: 'night', time: at(day, '19:00'), done: true }); await toCove(page); assert.equal((await cove(page)).night, true); assert.equal(await text(page, '.pv-hint'), COVE_HINTS.glow);
  const a = (await cove(page)).animals.find((b) => b.id === 'reef-lionfish'); const x = a.x - 60; const right = x < 420 ? 1 : -1; await stir(page, x, a.y - 60, 150 * right, 20); let s = await cove(page); assert.ok(s.follows, 'someone follows'); const who = s.follows; assert.match(await text(page, '.pv-hint'), new RegExp(`^The ${pageFor(who).name.toLowerCase()} is following you!$`)); await shot(page, 'cove-stir-night');
  const end = x + 150 * right; await page.mouse.up(); await until(page, () => window.kqCove().follows === null, null, 'it gets to the end', 20000); s = await cove(page); const b = s.animals.find((c) => c.id === who); assert.ok(Math.abs(b.x - end) < 60, `${who} at ${b.x}, the trail ended at ${end}`); await ctx.close();
}
// ---------- bedtime: 5:30 AM in Denver ----------
{
  const { ctx, page } = await open(PHONE, { night: 'night', time: at(day, '05:30') }); await toCove(page); await page.clock.runFor(1500); const s = await cove(page);
  assert.equal(s.bed, true); for (const a of s.animals) assert.equal(a.act === 'sleep', a.id !== 'reef-jelly', `${a.id}: ${a.act}`); assert.equal(await text(page, '.pv-hint'), COVE_HINTS.bed);
  const j = s.animals.find((a) => a.id === 'reef-jelly');
  // the middle brightness of a small patch on both sides of it, with its light and then without: beside other water it depends on where
  // the jellyfish happens to be, as the water has brighter and darker bands
  const lit = async (x) => { const p = (await pixels(page, [x - 4, Math.round(j.y) - 12, 9, 25])).split(',').map(Number); return Array.from({ length: p.length / 4 }, (_, i) => p[4 * i] + p[4 * i + 1] + p[4 * i + 2]).sort((q, r) => q - r)[p.length >> 3]; };
  const beside = async () => { const d = j.box[2] / 2 + 6; return await lit(Math.round(j.x - d)) + await lit(Math.round(j.x + d)); };
  const lights = (on) => page.evaluate((o) => { const P = CanvasRenderingContext2D.prototype; const draw = window.kqDraw ||= P.drawImage; P.drawImage = o ? draw : function (...a) { if (this.globalCompositeOperation !== 'lighter') draw.apply(this, a); }; }, on);
  const glowing = await beside(); await lights(false); await page.clock.runFor(100); const dark = await beside(); await lights(true); await page.clock.runFor(100);
  assert.ok(glowing > 1.04 * dark, `the water round it is lit: ${glowing}, without its light ${dark}`);
  await page.evaluate((x) => { const st = document.querySelector('#craft-cove'); st.scrollLeft = x * (document.querySelector('.pv-canvas').getBoundingClientRect().width / 960) - st.clientWidth / 2; }, j.x); await page.clock.runFor(300); await shot(page, 'cove-phone-bedtime'); await ctx.close();
}
// ---------- a phone by day ----------
{
  const { ctx, page } = await open(PHONE); await toCove(page); await page.clock.runFor(600); await shot(page, 'cove-phone');
  const fits = await page.evaluate(() => ({ page: document.documentElement.scrollWidth <= innerWidth + 1, stage: document.querySelector('#craft-cove').getBoundingClientRect(), go: document.querySelector('.pv-go').getBoundingClientRect(), title: document.querySelector('.kid-title').getBoundingClientRect() }));
  assert.ok(fits.page, 'nothing sticks out'); assert.ok(fits.stage.width <= 412 && fits.go.right <= 412 && fits.title.right <= fits.go.left + 1);
  await tap(page, '[data-action="cove-up"]'); await inHollow(page); await page.clock.runFor(500); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); await shot(page, 'hollow-phone'); await ctx.close();
}

await browser.close(); site.close?.(); assert.deepEqual(errors, []); console.log('cove ok'); process.exit(0);
