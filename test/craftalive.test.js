// A colored page that came to life (js/craftalive.js): what is kept of a scan and the look made
// from it (CRAFT_LOOK in js/craftrules.js), and the pure rules of keeping and swapping: the art is
// stored first and only then is the page marked alive, never with an older revision, and a page
// alive already asks before it is swapped.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { artDoc, lookFor, extrasOf, aliveRev, isAlive, nextRev, markAlive, keepArt, aliveTitle, sinceLine } from '../js/craftalive.js';
import { CRAFT_LOOK } from '../js/craftrules.js';
import { scanPage, pack } from '../js/pagescan.js';
import { PAGES } from '../js/craftpages.js';
import { puppetFrames } from '../js/craftrig.js';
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
  assert.deepEqual({ ...doc, b: undefined }, { ...pack(scan), b: undefined }, 'the packed scan');
  assert.deepEqual(doc.b, scan.lookB.colors);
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
