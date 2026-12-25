// Buccaneer Bay's bell, its secret show (the kraken with the toothache) and all that a map needs round them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AT, KRAKEN } from '../js/krakenshow.js';
import { SHOWS } from '../js/mapshow.js';
import { BELL } from '../js/bellart.js';
import { LANDMARKS } from '../js/landmarks.js';
import { SECRETS } from '../js/treasure-art.js';
import { hasLinger } from '../js/linger.js';
import { XMAS } from '../js/xmaslights.js';
import { ADVENT_LOOK } from '../js/adventart.js';
import { curve, through } from '../js/krakenart.js';
import { villageLayout } from '../js/villagemaps.js';
import { waterDepth } from '../js/villageprops.js';

test('the kraken\'s show keeps the times its music is written to', () => {
  assert.deepEqual({ ...AT }, { bell: 0, storm: 3, arms: 6.5, eye: 10, tooth: 13.5, knot: 16.5, boom: 20, sunrise: 22, dance: 25.5, end: 28 });
  assert.equal(KRAKEN.dur, 28); assert.equal(SHOWS['bg-pirate'], KRAKEN);
});

test('its sounds are ones the app has, in order, and the cannon goes off at twenty seconds', () => {
  const known = new Set(['boom', 'cannon', 'whoosh', 'rumble', 'splash', 'pop', 'hoot', 'roar', 'screech', 'squawk', 'whee', 'neigh', 'warp', 'whale', 'sparkle', 'coins', 'boing']);
  let last = 0;
  for (const [at, kind] of KRAKEN.sfx) { assert.ok(known.has(kind), kind); assert.ok(at >= last && at < KRAKEN.dur, `${kind} at ${at}`); last = at; }
  assert.equal(KRAKEN.sfx.find(([, k]) => k === 'cannon')[0], AT.boom);
  for (const [a, b] of KRAKEN.quake) assert.ok(a < b && b < KRAKEN.dur);
});

test('the bell stands on the beach, as big as its picture, and Buccaneer Bay has all its small things', () => {
  const L = villageLayout('bg-pirate');
  assert.equal(L.landmark.art, 'bell'); assert.deepEqual([L.landmark.w, L.landmark.h], [BELL.w, BELL.h]);
  const [fx, fy, fw, fh] = L.landmark.foot;
  assert.ok(waterDepth(L.water[0], L.landmark.x + fx + fw / 2, L.landmark.y + fy + fh / 2) < 0, 'its foot is on land');
  assert.ok(LANDMARKS['bg-pirate'] && SECRETS['bg-pirate'] && XMAS['bg-pirate'] && ADVENT_LOOK['bg-pirate'] && hasLinger('bg-pirate'));
  assert.equal(SECRETS['bg-pirate'].lines.length, 3);
  for (const what of [LANDMARKS['bg-pirate'], SECRETS['bg-pirate']]) for (const i of [0, 1, 2]) for (const [, , rows, pal] of what.frames(i)) for (const ch of new Set(rows.join(''))) assert.ok(ch === '.' || pal[ch], `a colour for ${ch}`);
});

test('an arm\'s path goes a step at a time from its root', () => {
  const c = curve({ x: 5, y: 9, a: -1.5, len: 80, bend: 0.4, curl: 5 });
  assert.deepEqual(c[0], [5, 9]);
  for (const p of [c, through([[0, 0], [30, 10], [60, -20]])]) for (let i = 1; i < p.length; i += 1) assert.ok(Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) < 2.5);
});

test('the pages\' lists know the new files', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  for (const f of ['showsea', 'krakenart', 'krakenshow', 'bellart']) assert.ok(sw.includes(`'js/${f}.js'`), f);
  assert.ok(readFileSync(new URL('../js/village.js', import.meta.url), 'utf8').includes('bell: { size: BELL, start: startBell }'));
});
