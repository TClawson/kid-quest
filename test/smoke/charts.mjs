// Browser test: the printed chart made from a kid's plan. A parent opens it from Kids, sees one
// token page per routine in the kid's order (with their start cue and the chore they're
// growing), switches to the week grid, adds the sticker sheet, and prints to a PDF. On paper:
// every page is Letter landscape with no margin (the sheet music's upright Letter in music.css
// must not win), and on every token page each token circle is whole, round, at least 1.6in and
// above the bedtime strip, for the full Little and Big sets and for long chore names. A page of
// four tokens has no finish column: its circles sit more than a token's width apart, with the
// three steps in one line between them and the bedtime strip.
// Run: node test/smoke/charts.mjs  (SHOTS=dir also saves screenshots and the PDFs)
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, fallbackHash, addDays } from '../../js/logic.js';
import { applySet } from '../../js/choresets.js';
import { planDraft, moveChore, signPlan } from '../../js/planrules.js';
import { chartSignature } from '../../js/charts.js';
import { TEST_DAY, useTestDay } from '../helpers/clock.mjs';
import { openParents } from '../helpers/open-kid.mjs';

const shots = process.env.SHOTS;
const IN = 96; // CSS px per inch

/** Each page's size in points, read from the PDF's MediaBox entries (Chromium writes one per page). */
const pageSizes = (pdf) => [...pdf.toString('latin1').matchAll(/\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/g)]
  .map((m) => [Math.round(m[3] - m[1]), Math.round(m[4] - m[2])]);
/** Prints the open chart to a PDF both ways (the page's own size, and Playwright's defaults) and checks every page is 11in x 8.5in, one per .cp-page. */
async function printsLandscape(page, what, path) {
  const want = await page.locator('.cp-page').count();
  for (const opts of [{ preferCSSPageSize: true }, {}]) {
    const pdf = await page.pdf({ printBackground: true, ...opts, ...(path && opts.preferCSSPageSize ? { path } : {}) });
    const sizes = pageSizes(pdf);
    assert.equal(sizes.length, want, `${what}: one PDF page per chart page (${JSON.stringify(opts)})`);
    for (const sz of sizes) assert.deepEqual(sz, [792, 612], `${what}: Letter landscape (${JSON.stringify(opts)})`);
  }
}
/**
 * Under print media: every token circle round, at least 1.6in, whole and above the bedtime strip;
 * nothing in a column overlaps; nothing spills off the page. A page of up to three tokens has the
 * finish column, ending above the strip; a page of four has none, its circle centres at least
 * 2.5in apart (a token is 2.2in wide), and the steps line between the circles and the strip.
 */
async function tokensFit(page, what) {
  const bad = await page.$$eval('.cp-tokens', (pages, IN) => {
    const out = [];
    const bottom = (el) => Math.max(el.getBoundingClientRect().bottom, ...[...el.querySelectorAll('*')].map((e) => e.getBoundingClientRect().bottom));
    for (const p of pages) {
      const title = p.querySelector('h1').textContent;
      const pr = p.getBoundingClientRect();
      const strip = p.querySelector('.cp-night').getBoundingClientRect().top;
      for (const s of p.querySelectorAll('.cp-spot')) {
        const r = s.getBoundingClientRect();
        if (Math.abs(r.width - r.height) > 1) out.push(`${title}: a token circle is ${r.width} x ${r.height}`);
        if (r.width < 1.6 * IN - 0.5) out.push(`${title}: a token circle is ${(r.width / IN).toFixed(2)}in`);
        if (r.bottom > strip - 0.05 * IN) out.push(`${title}: a token circle ends at ${((r.bottom - pr.top) / IN).toFixed(2)}in, the strip starts at ${((strip - pr.top) / IN).toFixed(2)}in`);
        if (r.left < pr.left || r.right > pr.right) out.push(`${title}: a token circle is off the page`);
      }
      for (const f of p.querySelectorAll('.cp-col:not(.cp-fin) .cp-frame')) {
        const r = f.getBoundingClientRect();
        if (Math.abs(r.width / r.height - 2.3 / 3.164) > 0.01) out.push(`${title}: a picture lost its shape (${r.width} x ${r.height})`);
      }
      for (const c of p.querySelectorAll('.cp-col')) {
        const kids = [...c.children];
        for (let i = 1; i < kids.length; i += 1) {
          if (kids[i].getBoundingClientRect().top < bottom(kids[i - 1]) - 0.5) out.push(`${title}: ${kids[i - 1].className} overlaps ${kids[i].className} (${c.textContent.trim().slice(0, 30)})`);
        }
      }
      const spots = [...p.querySelectorAll('.cp-spot')].map((s) => s.getBoundingClientRect());
      const steps = p.querySelector('.cp-steps');
      if (spots.length < 4) {
        if (!p.querySelector('.cp-fin') || steps) out.push(`${title}: a page of ${spots.length} should have the finish column and no steps line`);
        const fin = bottom(p.querySelector('.cp-fin'));
        if (fin > strip - 0.05 * IN) out.push(`${title}: the finish column ends at ${((fin - pr.top) / IN).toFixed(2)}in`);
      } else if (p.querySelector('.cp-fin') || !steps) {
        out.push(`${title}: a page of four has a finish column or no steps line`);
      } else {
        const centre = (r) => (r.left + r.right) / 2;
        for (let i = 1; i < spots.length; i += 1) {
          const gap = centre(spots[i]) - centre(spots[i - 1]);
          if (gap < 2.5 * IN) out.push(`${title}: token circles ${(gap / IN).toFixed(2)}in apart`);
        }
        const sr = steps.getBoundingClientRect();
        const low = Math.max(...spots.map((r) => r.bottom));
        if (low > sr.top - 0.05 * IN) out.push(`${title}: a token circle ends at ${((low - pr.top) / IN).toFixed(2)}in, the steps line starts at ${((sr.top - pr.top) / IN).toFixed(2)}in`);
        if (bottom(steps) > strip - 0.05 * IN) out.push(`${title}: the steps line ends at ${((bottom(steps) - pr.top) / IN).toFixed(2)}in, the strip starts at ${((strip - pr.top) / IN).toFixed(2)}in`);
        if (sr.left < pr.left || sr.right > pr.right) out.push(`${title}: the steps line is off the page`);
        if (steps.scrollWidth > steps.clientWidth + 1) out.push(`${title}: the steps don't fit their line`);
        if (!/With each token:.*1.*Tap to start.*2.*Do it together.*3.*Tap again!/.test(steps.textContent.replace(/\s+/g, ' '))) out.push(`${title}: the steps line says "${steps.textContent}"`);
      }
      if (p.scrollHeight > p.clientHeight + 1 || p.scrollWidth > p.clientWidth + 1) out.push(`${title}: the page overflows`);
      if (p.querySelector('.cp-top').getBoundingClientRect().bottom > p.querySelector('.cp-cols').getBoundingClientRect().top + 0.5) out.push(`${title}: the title runs into the chores`);
    }
    return out;
  }, IN);
  assert.deepEqual(bad, [], what);
}
const site = await serve('.');
const browser = await chromium.launch();
let n = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await useTestDay(page);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  const s = emptyState();
  s.settings.pinHash = fallbackHash('kidquest:1234');
  const kid = { id: 'kid_ava', name: 'Ava', color: '#4dabf7', tasks: defaultTasks(), startDate: addDays(TEST_DAY, -2), buddy: { species: 'panda', outfit: { background: 'bg-meadow' } } };
  applySet(kid, 'little', (p) => `${p}_${(n += 1)}`);
  // a little kid's afternoon: just the room jobs and piano
  kid.tasks = kid.tasks.filter((t) => !['Chore of the week', 'Chore of the week: deep clean', 'Vacuum your room', 'Dust your room', 'Laundry'].includes(t.name));
  const d = planDraft(kid, TEST_DAY);
  const bed = kid.tasks.find((t) => t.name === 'Make bed');
  const dressed = kid.tasks.find((t) => t.name === 'Get dressed');
  moveChore(kid, d, dressed.id, 'morning', bed.id); // dressed first, then bed
  d.cues = { morning: 'When I wake up', afternoon: 'After snack', evening: 'After my bath' };
  d.grow = kid.tasks.find((t) => t.name === 'Books away').id;
  signPlan(kid, d, TEST_DAY);
  s.kids.push(kid);
  // a big kid with every chore and their exercise: the week grid, all on one page
  const eli = { id: 'kid_eli', name: 'Eli', color: '#f08c00', tasks: defaultTasks(), startDate: addDays(TEST_DAY, -2), buddy: { species: 'puppy' } };
  applySet(eli, 'big', (p) => `${p}_${(n += 1)}`);
  eli.tasks.push({ id: 'task_run', name: 'Bike ride', icon: '🚲', period: 'exercise', days: [1, 3, 5, 6], verify: 'parent', minutes: 0 });
  eli.tasks.push({ id: 'task_swim', name: 'Swim', icon: '🏊', period: 'exercise', days: [2, 4], verify: 'parent', minutes: 0 });
  signPlan(eli, planDraft(eli, TEST_DAY), TEST_DAY);
  s.kids.push(eli);
  // the full sets as they come, planned as drafted
  for (const [id, name, set] of [['kid_lil', 'Esther', 'little'], ['kid_big', 'Edison', 'big']]) {
    const k = { id, name, color: '#e64980', tasks: defaultTasks(), startDate: addDays(TEST_DAY, -2), buddy: { species: 'fox' } };
    applySet(k, set, (p) => `${p}_${(n += 1)}`);
    signPlan(k, planDraft(k, TEST_DAY), TEST_DAY);
    s.kids.push(k);
  }
  // long chore names (40 characters) on a page of four, the chore she's growing on that page,
  // a long start cue (a three-line subtitle), and one chore more than a sticker sheet holds
  const long = { id: 'kid_long', name: 'Maximiliana', color: '#e64980', tasks: defaultTasks(), startDate: addDays(TEST_DAY, -2), buddy: { species: 'panda' } };
  applySet(long, 'little', (p) => `${p}_${(n += 1)}`);
  const longNames = ['Practice the piano with the metronome on', 'Feed the goldfish and water all plants!!'];
  for (const nm of longNames) assert.equal(nm.length, 40);
  long.tasks.find((t) => t.name === 'Piano practice').name = longNames[0];
  long.tasks.find((t) => t.name === 'Chore of the week').name = longNames[1];
  long.tasks.push({ id: 'task_story', name: 'Story time', icon: '📖', period: 'afternoon', evening: true, days: [0, 1, 2, 3, 4, 5, 6], verify: 'self', minutes: 0 });
  const ld = planDraft(long, TEST_DAY);
  ld.cues = { afternoon: 'When I get home from school and have had my snack at the table' };
  ld.grow = long.tasks.find((t) => t.name === 'Vacuum your room').id;
  signPlan(long, ld, TEST_DAY);
  s.kids.push(long);

  await page.goto(site.url);
  await page.evaluate((st) => localStorage.setItem('kidquest.v1', JSON.stringify(st)), s);
  await page.reload();
  await openParents(page);
  for (const k of '1234') await page.click(`[data-pin="${k}"]`);
  await page.click('[data-action="tab"][data-tab="kids"]');
  assert.match(await page.locator('[data-action="charts"][data-kid="kid_ava"]').innerText(), /New chart/, 'a signed plan that was never printed asks for a chart');
  await page.click('[data-action="charts"][data-kid="kid_ava"]');
  await page.waitForSelector('.chart-view .cp-page');

  const pages = await page.$$eval('.cp-tokens', (els) => els.map((e) => ({ title: e.querySelector('h1').textContent, sub: e.querySelector('.cp-sub').textContent, chores: [...e.querySelectorAll('.cp-col:not(.cp-fin) .cp-label')].map((x) => x.textContent.trim()) })));
  assert.deepEqual(pages.map((p) => p.title), ['Good morning, Ava!', 'After school, Ava!', 'Goodnight routine, Ava!']);
  assert.deepEqual(pages[0].chores, ['Brush teeth', 'Get dressed', 'Make bed'], 'the kid\'s order');
  assert.match(pages[0].sub, /^When I wake up, I'll brush teeth, get dressed, then make bed\./);
  assert.ok(pages[1].chores.includes('Books away'));
  assert.equal(await page.locator('.cp-tokens .cp-grow').count(), 1, 'the grow chore is marked');
  // every picture loaded and nothing spills off a page
  const broken = await page.$$eval('.cp-page img', (els) => els.filter((i) => !i.complete || !i.naturalWidth).length);
  assert.equal(broken, 0);
  const spill = await page.$$eval('.cp-page', (els) => els.filter((p) => p.scrollHeight > p.clientHeight + 1).length);
  assert.equal(spill, 0, 'a page overflows');
  if (shots) {
    await page.emulateMedia({ media: 'print' });
    for (let i = 0; i < pages.length; i += 1) await page.locator('.cp-tokens').nth(i).screenshot({ path: `${shots}/token-page-${i + 1}.png` });
    await page.emulateMedia({ media: null });
    await page.screenshot({ path: `${shots}/chart-view.png` });
  }

  await page.check('[data-chartstickers]');
  assert.equal(await page.locator('.cp-sticker').count(), 3 + 3 + 3 + 1, 'one sticker per token, plus the buddy');
  if (shots) { await page.emulateMedia({ media: 'print' }); await page.locator('.cp-stickers').screenshot({ path: `${shots}/stickers.png` }); await page.emulateMedia({ media: null }); }

  await page.click('[data-action="chart-style"][data-style="grid"]');
  const grid = await page.locator('.cp-grid').innerText();
  assert.match(grid, /Ava's week/);
  assert.match(grid, /After snack/);
  if (shots) { await page.emulateMedia({ media: 'print' }); await page.locator('.cp-grid').screenshot({ path: `${shots}/week-grid.png` }); await page.emulateMedia({ media: null }); }

  // printing: only the pages, one per sheet
  await page.click('[data-action="chart-style"][data-style="tokens"]');
  await page.emulateMedia({ media: 'print' });
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true, ...(shots ? { path: `${shots}/chart.pdf` } : {}) });
  const count = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  assert.equal(count, 4, `3 token pages and the stickers, got ${count}`);
  await printsLandscape(page, 'Ava\'s chart');
  await tokensFit(page, 'Ava\'s token pages');
  await page.emulateMedia({ media: null });

  // after printing, the parent's list no longer asks for a new chart
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await page.click('[data-action="chart-close"]');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v1')).kids[0]);
  assert.equal(saved.chartPrinted, chartSignature(kid));
  await page.waitForTimeout(100);
  assert.doesNotMatch(await page.locator('[data-action="charts"][data-kid="kid_ava"]').first().innerText(), /New chart/);
  // the big kid's chart starts as the week grid, with their exercise, on one page
  await page.click('[data-action="charts"][data-kid="kid_eli"]');
  await page.waitForSelector('.chart-view .cp-grid');
  const eliGrid = await page.locator('.cp-grid').innerText();
  assert.match(eliGrid, /Exercise/);
  assert.match(eliGrid, /Clear bedroom floor/);
  assert.equal(await page.$$eval('.cp-page', (els) => els.filter((p) => p.scrollHeight > p.clientHeight + 1).length), 0, 'the big kid\'s grid overflows');
  const last = await page.$eval('.cp-grid', (g) => g.querySelector('.cp-table').getBoundingClientRect().bottom <= g.querySelector('.cp-foot').getBoundingClientRect().top);
  assert.ok(last, 'the grid ends above the footer');
  if (shots) { await page.emulateMedia({ media: 'print' }); await page.locator('.cp-grid').screenshot({ path: `${shots}/week-grid-big.png` }); await page.emulateMedia({ media: null }); }
  await page.emulateMedia({ media: 'print' });
  await printsLandscape(page, 'Eli\'s week grid');
  await page.emulateMedia({ media: null });
  await page.click('[data-action="chart-close"]');

  // the full sets and the long names, printed: whole token circles above the bedtime strip
  for (const [id, pages, sheets, full] of [['kid_lil', 5, 1, 2], ['kid_big', 4, 1, 1], ['kid_long', 5, 2, 2]]) {
    await page.click(`[data-action="charts"][data-kid="${id}"]`);
    await page.waitForSelector('.chart-view .cp-page');
    if (await page.locator('.cp-grid').count()) await page.click('[data-action="chart-style"][data-style="tokens"]');
    await page.waitForSelector('.chart-view .cp-tokens');
    await page.check('[data-chartstickers]');
    assert.equal(await page.locator('.cp-tokens').count(), pages, `${id}: token pages`);
    assert.equal(await page.locator('.cp-stickers').count(), sheets, `${id}: sticker sheets`);
    assert.equal(await page.locator('.cp-tokens.cp-nofin').count(), full, `${id}: pages of four, without the finish column`);
    assert.equal(await page.locator('.cp-tokens .cp-fin').count(), pages - full, `${id}: the other pages keep it`);
    await page.emulateMedia({ media: 'print' });
    await tokensFit(page, `${id}'s token pages`);
    // every sticker is on its sheet
    const off = await page.$$eval('.cp-stickers', (els) => els.filter((p) => [...p.querySelectorAll('.cp-sticker')].some((x) => x.getBoundingClientRect().bottom > p.getBoundingClientRect().bottom - 0.2 * 96)).length);
    assert.equal(off, 0, `${id}: a sticker runs off its sheet`);
    if (id === 'kid_long') {
      const p1 = page.locator('.cp-tokens').nth(1);
      assert.deepEqual(await p1.locator('.cp-col:not(.cp-fin) .cp-label').evaluateAll((ls) => ls.map((l) => l.lastElementChild.textContent)).then((x) => x.filter((t) => t.length === 40)), longNames, 'both long names on the page of four');
      assert.equal(await p1.locator('.cp-col:not(.cp-fin)').count(), 4);
      assert.equal(await p1.locator('.cp-grow').count(), 1, 'the grow tag on that page');
      assert.ok(await p1.locator('.cp-sub').evaluate((e) => e.getBoundingClientRect().height) >= 3 * 0.25 * IN - 1, 'a three-line subtitle');
    }
    await printsLandscape(page, `${id}'s chart`, shots ? `${shots}/${id}.pdf` : undefined);
    await page.emulateMedia({ media: null });
    await page.click('[data-action="chart-close"]');
  }
  assert.deepEqual(errors, []);
  console.log('charts: ok');
} finally {
  await browser.close();
  site.close();
}
