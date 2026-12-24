// The tabletop games' paper playtest kit (js/tablegames.js) in the real app: on the Craft House's
// guide shelf the kid opens "Starboard", steps through to the end, and taps "We played it!" (saved
// like a guide, the shelf shows the mark); then each game's print view: upright Letter pages, the
// steps on one and the game's own pages after it (rules, cards, paper pieces), nothing cut off at
// a page's edge, every figure's picture loaded from its squad's sheet, and the map tiles and the
// pieces at their real size.
// Saves screenshots at 1280 x 800, each game's print as a PDF, and a PNG of every printed page.
// Needs pdftoppm for the PNGs of the pages.
// Run: node test/smoke/tablegames.mjs [outDir]
// (needs `ln -s /opt/node-tools/node_modules node_modules` when node_modules is missing)
import { chromium } from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, fallbackHash } from '../../js/logic.js';
import { openKid } from '../helpers/open-kid.mjs';
import { TEST_DAY, at } from '../helpers/clock.mjs';
import { starboardGuide, skirmishGuide, KIT_SQUADS } from '../../js/tablegames.js';

const out = (process.argv[2] || 'previews/tablegames').replace(/\/$/, '');
fs.mkdirSync(out, { recursive: true });
const day = TEST_DAY;

function family() {
  const s = emptyState();
  s.settings.pinHash = fallbackHash('kidquest:1234');
  s.settings.sound = false;
  s.settings.questView = 'village';
  s.kids.push({ id: 'kid_ava', name: 'Ava', color: '#ff6b6b', tasks: defaultTasks(), startDate: day, seenUnlocks: [], seenMoves: [], owned: [], spent: 0, buddy: { species: 'fox', outfit: { background: 'bg-meadow' } } });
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
/** Runs the page's clock on in small steps until check() holds in the page (or 30 s of its time pass). */
async function until(page, check, arg, what) {
  for (let t = 0; t < 30000; t += 250) {
    if (await page.evaluate(check, arg)) return;
    await page.clock.runFor(250);
  }
  assert.fail(`never happened: ${what}`);
}
const tap = (page, sel) => page.evaluate((q) => document.querySelector(q).click(), sel);
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v1')).kids.find((k) => k.id === 'kid_ava').craft);
const shot = (page, name) => page.screenshot({ path: `${out}/${name}.png` });
/** Each page's size in points, read from the PDF's MediaBox entries (Chromium writes one per page). */
const pageSizes = (pdf) => [...pdf.toString('latin1').matchAll(/\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/g)]
  .map((m) => [Math.round(m[3] - m[1]), Math.round(m[4] - m[2])]);

const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_|net::/.test(m.text())) errors.push(m.text()); });
const sheets = new Map();
page.on('response', (r) => { const m = r.url().match(/icons\/workshop\/(\w+)\.png$/); if (m) sheets.set(m[1], r.status()); });
await page.clock.install({ time: at(day, '16:00') });
await page.goto(site.url);
await page.evaluate(([s, d]) => { localStorage.setItem('kidquest.v1', JSON.stringify(s)); localStorage.setItem('kidquest.house', JSON.stringify({ kid_ava: { day: d, inside: false, place: 'out' } })); localStorage.setItem('kidquest.night', 'day'); }, [family(), day]);
await page.reload();
await openKid(page, '[data-action="open-kid"][data-id="kid_ava"]');
await page.clock.runFor(1500);
await closeModals(page);

// into the Craft House, and to the guide shelf: both games are on it
await tap(page, '.v-craft');
await until(page, () => Boolean(document.querySelector('.craft-house')), null, 'the buddy walks in');
await page.clock.runFor(600);
await tap(page, '.c-station[data-spot="guides"]');
await until(page, () => Boolean(document.querySelector('.guide-shelf')), null, 'the guide shelf opens');
assert.match(await page.locator('.guide-card[data-id="starboard"] b').first().textContent(), /Starboard/);
assert.match(await page.locator('.guide-card[data-id="portal-skirmish"] b').first().textContent(), /Portal Skirmish/);
assert.match(await page.locator('.guide-card[data-id="starboard"] small').textContent(), /working name/);
await page.locator('.guide-card[data-id="starboard"]').scrollIntoViewIfNeeded();
await page.clock.runFor(400);
await shot(page, '1-shelf');

// Starboard, step by step
const sb = starboardGuide();
await page.click('.guide-card[data-id="starboard"] .guide-go');
await page.waitForSelector('.guide-step.need');
await page.clock.runFor(1500);
await shot(page, '2-starboard-need');
for (let i = 1; i < sb.steps.length; i += 1) {
  await page.click('.gd-next');
  await page.waitForFunction((n) => Number(document.querySelector('.guide-step')?.dataset.step) === n, i);
  assert.equal((await page.locator('.gd-words p').textContent()).trim(), sb.steps[i].words, `step ${i}`);
  if (i === 4 || i === 10) { await page.clock.runFor(2500); await page.waitForTimeout(1500); await shot(page, `3-starboard-step${i}`); }
}
assert.match(await page.locator('.gd-did').textContent(), /We played it!/, 'the games say "We played it!"');
const pic = await page.locator('.gd-pic').boundingBox();
assert.ok(pic.height > 800 * 0.45, `the picture is big (${pic.height}px tall)`);
await page.click('.gd-did');
await page.waitForSelector('.guide-shelf');
assert.deepEqual(await saved(page), { guides: { starboard: { d: day } } });
assert.match(await page.locator('.guide-card[data-id="starboard"] .guide-mark').textContent(), /We played it!/);

/** Opens a game's print view from the shelf and checks its pages; returns how many there are. */
async function checkPrint(id, n, name) {
  await page.click(`.guide-card[data-id="${id}"] .guide-print`);
  await page.waitForSelector('.gp-print:not([hidden]) .gp-page');
  assert.equal(await page.locator('.gp-page').count(), n, `${name}: ${n} pages`);
  // let the figures' pictures and the fonts load
  await page.clock.runFor(1500);
  await page.waitForFunction(() => document.fonts.status === 'loaded');
  // nothing runs off a page: no page and no block on it is taller or wider than its room
  const over = await page.evaluate(() => [...document.querySelectorAll('.gp-page')].flatMap((p, i) => {
    const bad = [];
    if (p.scrollHeight > p.clientHeight + 1 || p.scrollWidth > p.clientWidth + 1) bad.push(`page ${i + 1} overflows`);
    for (const el of p.querySelectorAll('.tg-rules, .tg-card, .tg-sbcard, .tg-half, .gp-grid, .tg-cards, .tg-tilebox')) {
      if (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1) bad.push(`page ${i + 1}: ${el.className} is cut off`);
    }
    const pr = p.getBoundingClientRect();
    for (const el of [...p.querySelectorAll('*')].filter((e) => !e.ownerSVGElement)) {
      const r = el.getBoundingClientRect();
      if (r.height && (r.bottom > pr.bottom + 0.5 || r.right > pr.right + 0.5)) { bad.push(`page ${i + 1}: ${el.tagName} past the edge`); break; }
    }
    return bad;
  }));
  assert.deepEqual(over, [], `${name}: everything fits on its page`);
  for (const opts of [{ preferCSSPageSize: true }, {}]) {
    const pdf = await page.pdf({ printBackground: true, ...opts, ...(opts.preferCSSPageSize ? { path: `${out}/print-${id}.pdf` } : {}) });
    const sizes = pageSizes(pdf);
    assert.equal(sizes.length, n, `${name}: ${n} printed pages (${JSON.stringify(opts)})`);
    for (const sz of sizes) assert.deepEqual(sz, [612, 792], `${name}: upright Letter`);
  }
  await page.click('.gp-bar [data-action="guide-print-close"]');
  await page.waitForSelector('.gp-print[hidden]', { state: 'attached' });
}

await checkPrint('starboard', 1 + 2 + Math.ceil(KIT_SQUADS.length / 2), 'Starboard');
// the pieces at their real size: a 40 mm piece is 151 CSS pixels at the page's full size
await page.click('.guide-card[data-id="starboard"] .guide-print');
await page.waitForSelector('.gp-print:not([hidden]) .tg-piece');
const sizes = await page.evaluate(() => {
  const k = Number(getComputedStyle(document.querySelector('.gp-print')).getPropertyValue('--k')) || 1;
  const w = (q) => document.querySelector(q).getBoundingClientRect().width / k;
  return { piece: w('.tg-p40'), page: w('.gp-page') };
});
assert.ok(Math.abs(sizes.page - 8.5 * 96) < 2, `a page is 8.5 inches (${sizes.page})`);
assert.ok(Math.abs(sizes.piece - (40 / 25.4) * 96) < 2, `a piece is 40 mm (${sizes.piece})`);
await page.click('.gp-bar [data-action="guide-print-close"]');
await page.waitForSelector('.gp-print[hidden]', { state: 'attached' });

await checkPrint('portal-skirmish', 1 + 2 + KIT_SQUADS.length + Math.ceil(KIT_SQUADS.length / 3) + 1 + 7, 'Portal Skirmish');
// the map tiles at their real size: three hexes of 60 mm down, and a millimeter of line around them
await page.click('.guide-card[data-id="portal-skirmish"] .guide-print');
await page.waitForSelector('.gp-print:not([hidden]) .tg-bigtile');
const tileMm = await page.evaluate(() => {
  const k = Number(getComputedStyle(document.querySelector('.gp-print')).getPropertyValue('--k')) || 1;
  return (document.querySelector('.tg-bigtile').getBoundingClientRect().height / k / 96) * 25.4;
});
assert.ok(Math.abs(tileMm - 182) < 1, `a tile is 182 mm tall (${tileMm})`);
await page.click('.gp-bar [data-action="guide-print-close"]');
await page.waitForSelector('.gp-print[hidden]', { state: 'attached' });
for (const sq of KIT_SQUADS) assert.equal(sheets.get(sq), 200, `${sq}: the figures' sheet loaded`);

// Portal Skirmish's first and last steps on the tablet
const sk = skirmishGuide();
await page.click('.guide-card[data-id="portal-skirmish"] .guide-go');
await page.waitForSelector('.guide-step.need');
for (let i = 1; i < sk.steps.length; i += 1) {
  await page.click('.gd-next');
  await page.waitForFunction((n) => Number(document.querySelector('.guide-step')?.dataset.step) === n, i);
  if (i === 6) { await page.clock.runFor(2500); await page.waitForTimeout(1500); await shot(page, '4-skirmish-step6'); }
}
assert.match(await page.locator('.gd-did').textContent(), /We played it!/);
await page.click('[data-action="guide-close"]');
await page.waitForSelector('.guide-shelf');

await ctx.close();
try {
  execFileSync('pdftoppm', ['-png', '-r', '80', `${out}/print-starboard.pdf`, `${out}/print-starboard-page`]);
  execFileSync('pdftoppm', ['-png', '-r', '80', `${out}/print-portal-skirmish.pdf`, `${out}/print-portal-skirmish-page`]);
} catch (e) { console.log(`(pictures of the pages skipped: ${e.message.split('\n')[0]})`); }

await browser.close();
site.close();
if (errors.length) { console.log(errors.join('\n')); process.exit(1); }
console.log('tablegames: ok');
