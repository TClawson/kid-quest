// The Florida Keys' boat and islands (js/keyslife.js, js/isles.js): every dock can be sailed to and
// walked from, and every trip a kid can ask for ends with the buddy on the right key.
import test from 'node:test';
import assert from 'node:assert/strict';
import { villageLayout } from '../js/villagemaps.js';
import { makeGrid, findPath, standSpot } from '../js/village.js';
import { DOCKS, waterGrid } from '../js/keyslife.js';
import { isleAt, isleDepth } from '../js/isles.js';

const L = villageLayout('bg-keys');
const wa = L.water[0];
const ends = (path, to) => { const e = path[path.length - 1]; return Boolean(e) && Math.hypot(e.x - to.x, e.y - to.y) < 14; };

test('the boat can sail from every dock to every other, and to the reef, over water all the way', () => {
  const sea = waterGrid(L);
  const spots = { ...DOCKS, reef: { x: 296, y: 838 } };
  for (const [a, from] of Object.entries(spots)) for (const [b, to] of Object.entries(spots)) {
    if (a === b) continue;
    const path = findPath(sea, from, to);
    assert.ok(ends(path, to), `${a} to ${b}: ends at ${JSON.stringify(path.at(-1))}`);
    let p = from;
    for (const q of path) { const n = Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 4); for (let i = 0; i <= n; i += 1) { const x = p.x + ((q.x - p.x) * i) / n; const y = p.y + ((q.y - p.y) * i) / n; assert.ok(isleDepth(wa, x, y) > 1, `${a} to ${b}: aground at ${Math.round(x)},${Math.round(y)}`); } p = q; }
  }
});

test('every dock is reached on foot from the middle of its own key, and the small keys only by boat', () => {
  const grid = makeGrid(L);
  for (const [name, D] of Object.entries(DOCKS)) {
    const id = isleAt(wa, D.off.x, D.off.y).id;
    assert.ok(D.key === 'main' ? ['north', 'south'].includes(id) : id === D.key, `${name} steps off on ${id}`);
    assert.ok(ends(findPath(grid, D.step, D.off), D.off), `${name}: off the dock`);
    assert.equal(ends(findPath(grid, L.start, D.step), D.step), D.key === 'main', `${name}: on foot from home`);
  }
});

test('nothing the kid has to do is on a small key', () => {
  for (const s of [...L.slots.morning, ...L.slots.afternoon, L.shop, L.chest, L.coach, L.start, L.landmark.stand, ...L.green.idle]) assert.ok(['north', 'south'].includes(isleAt(wa, s.x, s.y).id), `${s.x},${s.y}`);
  assert.ok(standSpot(makeGrid(L), L.shop.x, L.shop.y, 0));
});
