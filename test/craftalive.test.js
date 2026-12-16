// A colored page that came to life (js/craftalive.js): what is kept of a scan and the look made
// from it (CRAFT_LOOK in js/craftrules.js), cut by the drawing it was printed from (an older
// printout of a page drawn again too), and the pure rules of keeping and swapping: the art is
// stored first and only then is the page marked alive, never with an older revision, and a page
// alive already asks before it is swapped.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { artDoc, lookFor, extrasOf, aliveRev, isAlive, nextRev, lastRev, markAlive, removeAlive, keepArt, aliveTitle, sinceLine } from '../js/craftalive.js';
import { CRAFT_LOOK } from '../js/craftrules.js';
import { scanPage, pack } from '../js/pagescan.js';
import { PAGES, VERSIONS, pageFor } from '../js/craftpages.js';
import { partMasks } from '../js/craftpage.js';
import { puppetFrames } from '../js/craftrig.js';
import { livePuppet } from '../js/craftshow.js';
import { drawLive } from '../js/craftlive.js';
import { printPage, shoot } from './helpers/fakephoto.js';

const FOX = PAGES.find((p) => p.id === 'oak-fox');
const DEN = PAGES.find((p) => p.id === 'oak-den');
const DAY = '2026-12-16';   // a Wednesday
const kidWith = (pages) => ({ id: 'kid_ava', name: 'Ava Example', craft: pages ? { pages } : undefined });

let scanned = null;
const foxScan = () => {
  if (!scanned) {
    const page = printPage(FOX, { seed: 6, over: 1, name: true, snack: true, colors: { body: '#e07b28', head: '#e8862e', tail: { c: '#d0651c', kind: 'marker' }, 'leg-fn': '#5a3420', 'leg-ff': '#4a2a1a', 'leg-bn': '#5a3420', 'leg-bf': '#4a2a1a' } });
    const frames = [0, 1, 2].map((k) => shoot(page, { size: [1920, 1080], fill: 0.85, tilt: 8 + k, rot: -3 + k, seed: 5 + k }));
    scanned = scanPage(frames, PAGES);
  }
  return scanned;
};

// ---------- what is kept, and its look ----------

test('the kept picture is pack(scan) with each part\'s main color, and gives both looks back', () => {
  const scan = foxScan();
  assert.equal(scan.ok, true); assert.equal(scan.page, 'oak-fox');
  const doc = artDoc(scan);
  assert.deepEqual({ ...doc, b: undefined, n: undefined }, { ...pack(scan), b: undefined, n: undefined }, 'the packed scan');
  assert.deepEqual(doc.b, scan.lookB.colors);
  assert.equal(doc.n, 3, 'and the number of the page it was printed on');
  assert.ok(JSON.stringify(doc).length < 12000, `small enough to keep (${JSON.stringify(doc).length} bytes)`);
  assert.equal(JSON.stringify(JSON.parse(JSON.stringify(doc))), JSON.stringify(doc), 'plain data, as the store keeps it');
  const a = lookFor(doc, FOX, 'A');
  assert.deepEqual([a.w, a.h, a.pal], [scan.lookA.w, scan.lookA.h, scan.lookA.pal]);
  assert.deepEqual([...a.px], [...scan.lookA.px], 'look A: the kid\'s real coloring, pixel for pixel');
  const b = lookFor(doc, FOX, 'B');
  const color = (look, j) => (look.px[j] ? look.pal[look.px[j] - 1] : null);
  for (let j = 0; j < b.px.length; j += 1) assert.equal(color(b, j), color(scan.lookB, j), `look B pixel ${j}`);
  assert.deepEqual(lookFor(doc, FOX), CRAFT_LOOK === 'B' ? b : a, 'CRAFT_LOOK decides');
  assert.deepEqual(lookFor({ ...doc, b: undefined }, FOX, 'B'), a, 'no part colors: look A');
  const f = puppetFrames(lookFor(doc, FOX), FOX);
  assert.equal(f.walk.length, 4, 'the puppet is made from the kept picture');
  const { name, snack } = extrasOf(doc);
  assert.deepEqual([name.w, name.h, name.blank], [96, 24, false]);
  assert.deepEqual([...name.bits], [...scan.name.bits]);
  assert.deepEqual([snack.w, snack.h], [32, 32]);
});

test('an old printout of a page drawn again (the green frog, page 10) scans as that page and comes alive as it was drawn', () => {
  const now = pageFor('oak-frog'); const old = pageFor('oak-frog', 10);
  assert.notEqual(now, old); assert.equal(now.n, 210);
  const greens = { body: '#5aa648', head: '#74c254', 'leg-bn': '#4c9440', 'leg-bf': '#3f7d35', 'leg-fn': '#63b04a', 'leg-ff': '#4c9440' };
  const page = printPage(old, { seed: 8, over: 1, name: true, snack: true, colors: greens });
  const frames = [0, 1].map((k) => shoot(page, { size: [1600, 900], fill: 0.85, tilt: 9 - k, rot: 2 - 3 * k, seed: 21 + k }));
  assert.equal(scanPage(frames, PAGES).reason, 'unknown-page', 'the pages on the rack alone do not know it');
  const scan = scanPage(frames, VERSIONS);
  assert.equal(scan.ok, true); assert.deepEqual([scan.page, scan.n], ['oak-frog', 10], 'every version: it is the frog, page 10');
  const doc = artDoc(scan); assert.equal(doc.n, 10);
  const t = pageFor('oak-frog', doc.n); assert.equal(t, old, 'the kept picture names the old drawing');
  // the look is the old drawing's shape, pixel for pixel, and the puppet is cut from it
  const look = lookFor(doc, t); const m = partMasks(old);
  assert.deepEqual([look.w, look.h], [m.w, m.h]);
  let off = 0; for (let j = 0; j < m.owner.length; j += 1) if (Boolean(look.px[j]) !== Boolean(m.owner[j])) off += 1;
  assert.equal(off, 0, 'colored exactly where the old frog is');
  const L = livePuppet(look, t); const m56 = partMasks(old, 56);
  assert.deepEqual([L.w - 2 * L.pad, L.h - 2 * L.pad], [m56.w, m56.h], 'alive at the game\'s size, in the old shape');
  assert.deepEqual([...new Set(L.pieces.map((p) => p.id))].sort(), old.parts.map((p) => p.id).sort(), 'moved by the old drawing\'s parts');
  const f = drawLive(L); let green = 0;
  for (let i = 0; i < f.data.length; i += 4) if (f.data[i + 3] && f.data[i + 1] > f.data[i] + 30 && f.data[i + 1] > f.data[i + 2] + 30) green += 1;
  assert.ok(green > 300, `a green frog stands there (${green} green pixels)`);
  // a picture kept before pictures named their page is of the page as it is now
  assert.equal(pageFor('oak-frog', { ...doc, n: undefined }.n), now);
});

// ---------- keeping and swapping ----------

test('a page is alive once its entry has a revision', () => {
  assert.equal(aliveRev(null, 'oak-fox'), 0);
  assert.equal(aliveRev(kidWith(), 'oak-fox'), 0);
  assert.equal(isAlive(kidWith({ 'oak-fox': { f: DAY, p: 1 } }), 'oak-fox'), false, 'found and printed is not alive');
  assert.equal(isAlive(kidWith({ 'oak-fox': { f: DAY, p: 0, a: 0 } }), 'oak-fox'), false);
  assert.equal(isAlive(kidWith({ 'oak-fox': { f: DAY, p: 0, a: 2, d: DAY } }), 'oak-fox'), true, 'alive: asks to swap');
  assert.equal(isAlive(kidWith({ 'oak-fox': { a: 2 } }), 'oak-owl'), false, 'pages are apart');
});

test('the next revision is one past the page\'s own, and past any picture this device holds', () => {
  assert.equal(nextRev(kidWith(), 'oak-fox'), 1);
  assert.equal(nextRev(kidWith({ 'oak-fox': { a: 2 } }), 'oak-fox'), 3);
  assert.equal(nextRev(kidWith({ 'oak-fox': { a: 2 } }), 'oak-fox', { rev: 1 }), 3);
  assert.equal(nextRev(kidWith({ 'oak-fox': { a: 2 } }), 'oak-fox', { rev: 5 }), 6, 'a newer picture here is never replaced by an older revision');
});

test('a parent\'s removal: not alive, the removed revision kept, and the next picture newer than it', () => {
  const kid = kidWith({ 'oak-fox': { f: '2026-12-01', p: 1, a: 3, d: DAY }, 'oak-owl': { f: DAY } });
  const before = kid.craft.pages['oak-fox'];
  assert.equal(removeAlive(kid, 'oak-fox'), 3);
  assert.deepEqual(kid.craft.pages['oak-fox'], { f: '2026-12-01', p: 1, a: 0, r: 3 }, 'the whole entry, the day it came alive gone');
  assert.notEqual(kid.craft.pages['oak-fox'], before, 'a new object (store.js compares it whole)');
  assert.equal(isAlive(kid, 'oak-fox'), false, 'it can be colored again');
  assert.equal(lastRev(kid, 'oak-fox'), 3);
  assert.equal(nextRev(kid, 'oak-fox'), 4, 'the next keep is newer than the removed one');
  assert.equal(nextRev(kid, 'oak-fox', null), 4, 'also on a device that dropped its copy');
  assert.equal(removeAlive(kid, 'oak-owl'), 0, 'a page not alive: nothing to remove');
  assert.deepEqual(kid.craft.pages['oak-owl'], { f: DAY });
  markAlive(kid, 'oak-fox', 4, DAY);
  assert.equal(aliveRev(kid, 'oak-fox'), 4);
  assert.equal(nextRev(kid, 'oak-fox'), 5);
});

test('marking alive keeps what the entry had, the first day found, and the day it came alive', () => {
  const kid = kidWith({ 'oak-fox': { f: '2026-12-01', p: 2 } });
  assert.deepEqual(markAlive(kid, 'oak-fox', 1, DAY), { f: '2026-12-01', p: 2, a: 1, d: DAY });
  const fresh = { id: 'kid_ava' };
  assert.deepEqual(markAlive(fresh, 'oak-den', 1, DAY), { f: DAY, a: 1, d: DAY }, 'a page never found before is found today');
  assert.deepEqual(fresh.craft, { pages: { 'oak-den': { f: DAY, a: 1, d: DAY } } });
});

test('keeping stores the art first, and only then marks the page alive', async () => {
  const kid = kidWith({ 'oak-fox': { f: '2026-12-01', p: 1, a: 1, d: '2026-12-10' } });
  const calls = [];
  const store = async (...args) => { calls.push([...args, JSON.stringify(kid.craft.pages['oak-fox'])]); return 'kept'; };
  assert.equal(await keepArt(() => kid, 'oak-fox', { v: 1 }, DAY, { rev: 1 }, store), 2);
  assert.deepEqual(calls, [['kid_ava', 'oak-fox', 2, { v: 1 }, JSON.stringify({ f: '2026-12-01', p: 1, a: 1, d: '2026-12-10' })]], 'stored while the entry was unchanged');
  assert.deepEqual(kid.craft.pages['oak-fox'], { f: '2026-12-01', p: 1, a: 2, d: DAY });
});

test('when storing fails, or a newer one is kept, nothing changes', async () => {
  for (const store of [async () => { throw new Error('full'); }, async () => 'newer', () => Promise.reject(new Error('no'))]) {
    const kid = kidWith({ 'oak-fox': { f: '2026-12-01', p: 1 } });
    const before = JSON.stringify(kid);
    assert.equal(await keepArt(() => kid, 'oak-fox', { v: 1 }, DAY, null, store), 0);
    assert.equal(JSON.stringify(kid), before);
  }
});

test('keeping marks the kid as the app has it after the store answered', async () => {
  let kid = kidWith({ 'oak-fox': { f: '2026-12-01', p: 0 } });
  const store = async () => { kid = { ...kid, craft: { pages: { 'oak-fox': { f: '2026-12-01', p: 1 } } } }; return 'kept'; };   // a family update meanwhile
  assert.equal(await keepArt(() => kid, 'oak-fox', { v: 1 }, DAY, null, store), 1);
  assert.deepEqual(kid.craft.pages['oak-fox'], { f: '2026-12-01', p: 1, a: 1, d: DAY });
});

// ---------- words ----------

test('the reveal says whose it is, and a home is here', () => {
  assert.equal(aliveTitle(kidWith(), FOX), "Ava's red fox is alive!");
  assert.equal(aliveTitle(kidWith(), DEN), "Ava's fox den is here!");
});

test('alive since: today, a weekday this week, else the date', () => {
  assert.equal(sinceLine(DAY, DAY), 'Alive since today');
  assert.equal(sinceLine('2026-12-15', DAY), 'Alive since Tuesday');
  assert.equal(sinceLine('2026-12-10', DAY), 'Alive since Thursday');
  assert.equal(sinceLine('2026-12-09', DAY), 'Alive since Dec 9');
  assert.equal(sinceLine(null, DAY), '');
});
