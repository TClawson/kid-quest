// The place cards' postcards (js/placecards.js): every place has a focus and a buddy spot, the
// picture lies in its village, every frame a box can show (placeFrame, 86 to 224 village pixels
// across) lies in the picture with the buddy inside it and room to spare, the frames show what was
// asked of them, and the picture files are there, made for these focuses (test/smoke/placecards.mjs
// checks their pixels against the villages).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { PLACE_CARDS, PLACE_SIZE, PLACE_AIR, placeCut, placeBuddyAt, placeFrame, placeFile, placeScale } from '../js/placecards.js';
import { ITEMS } from '../js/items.js';
import { villageLayout } from '../js/villagemaps.js';
import { makeGrid, landmarkBlock } from '../js/village.js';

const places = ITEMS.filter((i) => i.slot === 'background').map((i) => i.id);
const SMALLEST = 86; // the card's picture on a tablet held upright: 114 css px x 1.5 / 2
const REBUILD = 'run npm run build:placecards';
// box sizes, in village pixels across: every quarter from the smallest frame to the picture's size
const SIZES = Array.from({ length: (PLACE_SIZE - SMALLEST) * 4 + 1 }, (_, i) => SMALLEST + i / 4);

test('every place has a postcard, and every postcard is a place', () => {
  assert.deepEqual(Object.keys(PLACE_CARDS).sort(), [...places].sort());
});

for (const id of places) {
  test(`${id}: the postcard lies in its village and the buddy stands well inside every frame`, () => {
    const { focus, spot, aim } = PLACE_CARDS[id];
    for (const v of [...focus, ...spot, ...(aim || [])]) assert.ok(Number.isInteger(v), `${id}: focus, aim and spot are whole village pixels`);
    const L = villageLayout(id);
    const [x, y, w, h] = placeCut(id);
    assert.ok(x >= 0 && y >= 0 && x + w <= L.W && y + h <= L.H, `${id}: the picture (${x}, ${y}) runs off the village`);
    // the buddy's 24 x 24 box, in the picture, against the frame a box of each size shows (square
    // boxes by quarters, and every pair of whole sizes across and down)
    const [bx, by] = placeBuddyAt(id);
    const boxes = [...SIZES.map((f) => [f, f])];
    for (let fw = SMALLEST; fw <= PLACE_SIZE; fw += 1) for (let fh = SMALLEST; fh <= PLACE_SIZE; fh += 1) boxes.push([fw, fh]);
    for (const [fw, fh] of boxes) {
      const [x0, y0] = placeFrame(id, fw, fh);
      assert.ok(x0 >= 0 && y0 >= 0 && x0 + fw <= PLACE_SIZE && y0 + fh <= PLACE_SIZE, `${id}: the ${fw} x ${fh} frame (${x0}, ${y0}) runs off the picture`);
      assert.ok(bx >= x0 + PLACE_AIR && bx + 24 <= x0 + fw - PLACE_AIR, `${id}: the buddy (x ${bx} to ${bx + 24}) is not inside the ${fw} x ${fh} frame (${x0} to ${x0 + fw}) with ${PLACE_AIR} to spare`);
      assert.ok(by >= y0 + PLACE_AIR && by + 24 <= y0 + fh - PLACE_AIR, `${id}: the buddy (y ${by} to ${by + 24}) is not inside the ${fw} x ${fh} frame (${y0} to ${y0 + fh}) with ${PLACE_AIR} to spare`);
    }
  });

  test(`${id}: the buddy stands where a buddy can stand in the village`, () => {
    const L = villageLayout(id);
    const [sx, sy] = PLACE_CARDS[id].spot;
    const grid = makeGrid(L, [], L.landmark ? [landmarkBlock(L.landmark)] : []);
    const open = !grid[Math.floor(sy / 8) * grid.cols + Math.floor(sx / 8)];
    // a spot by eye (the Fjord's island, ground inside a landmark's walking block) says why
    const { byEye } = PLACE_CARDS[id];
    if (byEye !== undefined) {
      assert.ok(typeof byEye === 'string' && byEye.length > 0, `${id}: a spot by eye says why the picture shows ground there`);
      assert.ok(!open, `${id}: marked as by eye, but the spot is open ground: drop byEye`);
    } else assert.ok(open, `${id}: the buddy's spot (${sx}, ${sy}) is not ground a buddy can stand on`);
  });
}

// What the frames were asked to show, as rectangles in village pixels [x, y, w, h] (read off the
// villages at 6 to 10 x): each inside the frame a box of that size shows, at the size named and at
// the card's own size near it (a tablet held upright at 1.5 shows 85.5, a tablet at 1.5 shows
// 103.5, a phone at 2.625 shows 138.25).
const NEAR = { 86: [85.5, 86], 104: [103.5, 104], 138: [138, 138.25] };
const SHOWN = [
  ['bg-space', 86, 'the cave\'s door with the moon worm', [327, 512, 40, 32]],
  ['bg-space', 86, 'the sign by the door', [369, 523, 13, 21]],
  ['bg-meadow', 86, 'the owl\'s hollow', [321, 440, 14, 11]],
  ['bg-meadow', 86, 'the oak\'s trunk, from the fork to the roots', [334, 460, 51, 31]],
  ['bg-meadow', 104, 'the oak\'s trunk, from the fork to the roots', [334, 460, 51, 31]],
  ['bg-castle', 104, 'the dragon\'s head', [310, 523, 26, 21]],
  ['bg-castle', 138, 'the gate\'s arch, down to its step', [328, 570, 43, 65]],
  ['bg-volcano', 104, 'the stone face\'s eyes', [60, 438, 38, 9]],
  ['bg-volcano', 104, 'the stone face\'s mouth', [69, 470, 20, 6]],
  ['bg-zion', 86, 'the sleeping giant\'s head and paws', [356, 648, 48, 40]],
];
for (const [id, size, what, [x, y, w, h]] of SHOWN) {
  test(`${id}: the ${size} frame shows ${what}`, () => {
    const [cx, cy] = placeCut(id);
    for (const f of NEAR[size]) {
      const [x0, y0] = placeFrame(id, f, f);
      const [l, t] = [cx + x0, cy + y0];
      assert.ok(x >= l && x + w <= l + f && y >= t && y + h <= t + f, `${id}: the ${f} frame (${l}, ${t} to ${l + f}, ${t + f}) does not hold ${what} (${x}, ${y} to ${x + w}, ${y + h})`);
    }
  });
}

test('the postcards are made for these focuses, 224 x 224, and the app caches them', () => {
  const manifest = JSON.parse(readFileSync('icons/places/manifest.json', 'utf8'));
  const sw = readFileSync('sw.js', 'utf8');
  assert.equal(manifest.size, PLACE_SIZE);
  assert.deepEqual(Object.keys(manifest.places).sort(), [...places].sort(), `the manifest's places: ${REBUILD}`);
  for (const id of places) {
    const m = manifest.places[id];
    assert.equal(m.file, placeFile(id));
    assert.deepEqual(m.cut, placeCut(id), `${id}'s focus changed since its postcard was made: ${REBUILD}`);
    assert.match(m.fingerprint, /^[0-9a-f]{16}$/);
    assert.ok(existsSync(m.file), `${m.file} is missing: ${REBUILD}`);
    const png = readFileSync(m.file);
    assert.equal(png.toString('latin1', 12, 16), 'IHDR');
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [PLACE_SIZE, PLACE_SIZE], `${m.file} is not ${PLACE_SIZE} x ${PLACE_SIZE}`);
    assert.ok(sw.includes(`'${m.file}'`), `${m.file} is missing from sw.js SHELL`);
  }
});

test('a village pixel is a whole number of device pixels', () => {
  assert.deepEqual([1, 1.5, 2, 2.625, 3, 0.75].map(placeScale), [1, 2, 2, 3, 3, 1]);
});
