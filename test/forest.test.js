// The Forest Village's border forest (js/meadowart.js treeB): a mixed wood, not one tree many times.
import test from 'node:test';
import assert from 'node:assert/strict';
import { treeB } from '../js/meadowart.js';
import { villageLayout } from '../js/villagemaps.js';

const L = villageLayout('bg-meadow');
const trees = [...L.props.filter((p) => p.kind === 'tree'), ...L.beyond];
const inForest = (p) => p.x < 0 || p.x + 32 > L.W || p.y < 0 || p.y + 40 > L.H;

/** A tree as it is drawn: its solid pixels (x,y from its own corner) and their colors. */
function drawn(p) {
  const cells = new Map();
  treeB((x, y, c, w = 1, h = 1) => {
    if (c.startsWith('rgba')) return; // its shadow on the grass
    for (let yy = 0; yy < h; yy += 1) for (let xx = 0; xx < w; xx += 1) cells.set(`${Math.round(x) - p.x + xx},${Math.round(y) - p.y + yy}`, c);
  }, p, L);
  return cells;
}
const outline = (cells) => [...cells.keys()].sort().join(' ');

test('the forest mixes several shapes of tree; the trees in the village stay the round one', () => {
  const forest = trees.filter(inForest); const village = trees.filter((p) => !inForest(p));
  assert.ok(forest.length > 40 && village.length >= 3, `${forest.length} forest trees, ${village.length} in the village`);
  const shapes = new Map();
  for (const p of forest) { const k = outline(drawn(p)); shapes.set(k, (shapes.get(k) || 0) + 1); }
  assert.ok(shapes.size >= 6, `at least six shapes in the forest (${shapes.size})`);
  const most = Math.max(...shapes.values());
  assert.ok(most < forest.length * 0.5, `no one shape is half the forest (${most} of ${forest.length})`);
  assert.equal(new Set(village.map((p) => outline(drawn(p)))).size, 1, 'one shape in the village');
});

test('every forest tree keeps to a tree\'s own box, its foot where it always was', () => {
  for (const p of trees.filter(inForest)) {
    const cells = drawn(p);
    let feet = 0;
    for (const k of cells.keys()) {
      const [x, y] = k.split(',').map(Number);
      // the box the seasons look in for a tree's leaves (seasonfx.js planFor): its 32 x 40, a pixel more all round
      assert.ok(x >= -1 && x <= 32 && y >= -1 && y <= 40, `a pixel at ${x},${y} of the tree at ${p.x},${p.y}`);
      if (y === 37 && x >= 9 && x <= 22) feet += 1;
    }
    assert.ok(feet >= 6, `its trunk stands on the ground at its foot (${p.x},${p.y})`);
    assert.ok(cells.size > 300, `a whole tree (${cells.size} pixels)`);
  }
});

test('the row along the top edge is not one tree repeated: neighbours differ, and a birch stands in the wood', () => {
  const front = trees.filter((p) => inForest(p) && !p.row && p.y < 0 && p.x > 0 && p.x + 32 < L.W).sort((a, b) => a.x - b.x);
  assert.ok(front.length >= 10, `the front row (${front.length})`);
  let same = 0;
  for (let i = 1; i < front.length; i += 1) if (outline(drawn(front[i])) === outline(drawn(front[i - 1]))) same += 1;
  assert.ok(same <= front.length * 0.4, `few neighbours alike (${same} of ${front.length - 1})`);
  // a birch: a pale trunk
  const pale = (c) => { const n = parseInt(c.slice(1), 16); return (n >> 16) > 200 && ((n >> 8) & 255) > 200 && (n & 255) > 190; };
  const birches = trees.filter(inForest).filter((p) => { const cells = drawn(p); let n = 0; for (const [k, c] of cells) if (pale(c) && Number(k.split(',')[1]) > 22) n += 1; return n > 20; });
  assert.ok(birches.length >= 2 && birches.length < trees.length * 0.2, `a few birches (${birches.length})`);
});
