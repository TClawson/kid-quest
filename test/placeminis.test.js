// The places' miniatures (js/placeminis.js): one for every place and nothing else, 24 rows of 24
// letters that each stand for a colour, drawn behind the buddy (buddySvg, backgroundCells), and every
// kind of buddy stands out from what is round it: of the backdrop's cells beside the buddy, at most
// 30% are near the buddy's own colour (within 20, CIELAB distance). The green dino on a meadow of
// green grass, or the grey cat on the castle's grey stone, had 40 to 50%.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLACE_MINIS } from '../js/placeminis.js';
import { ITEMS, SPECIES } from '../js/items.js';
import { buddySvg, backgroundCells, OUT } from '../js/avatar.js';

const places = ITEMS.filter((i) => i.slot === 'background').map((i) => i.id);
const CLOSE = 20;
const MOST = 0.3;

test('every place has a miniature, and every miniature is a place', () => {
  assert.deepEqual(Object.keys(PLACE_MINIS).sort(), [...places].sort());
});

for (const id of places) {
  test(`${id}: 24 x 24 letters, each a colour, drawn as the buddy's backdrop`, () => {
    const { pal, rows } = PLACE_MINIS[id];
    assert.equal(rows.length, 24);
    for (const r of rows) assert.equal(r.length, 24, `${id}: a row of ${r.length}`);
    for (const [k, c] of Object.entries(pal)) assert.match(c, /^#[0-9a-f]{6}$/, `${id}: ${k} is ${c}`);
    const used = new Set(rows.join(''));
    for (const k of used) assert.ok(pal[k], `${id}: the letter ${k} has no colour`);
    for (const k of Object.keys(pal)) assert.ok(used.has(k), `${id}: the colour ${k} is not used`);
    const cells = backgroundCells(id);
    assert.deepEqual(cells, rows.map((r) => [...r].map((k) => pal[k])));
    assert.ok(buddySvg({ species: 'fox', outfit: { background: id } }).includes(`fill="${pal[rows[0][0]]}"`));
  });
}

// colour difference, CIELAB (D65)
function lab(hex) {
  const lin = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16)));
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const X = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const Y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const Z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
}
const dE = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** A buddy drawn with no backdrop, as a 24 x 24 grid of colours (null where empty). */
function buddyCells(species) {
  const g = Array.from({ length: 24 }, () => Array(24).fill(null));
  for (const m of buddySvg({ species, outfit: {} }, 'happy', { background: false }).matchAll(/<rect x="(\d+)" y="(\d+)" width="(\d+)" height="1" fill="(#[0-9a-f]{6})"\/>/g)) {
    for (let x = Number(m[1]); x < Number(m[1]) + Number(m[3]); x += 1) g[Number(m[2])][x] = m[4];
  }
  return g;
}

test('every buddy stands out from every miniature', () => {
  const sinking = [];
  for (const { id: species } of SPECIES) {
    const bud = buddyCells(species);
    // the buddy's own colour: its commonest fill (not the outline)
    const count = new Map();
    for (const c of bud.flat()) if (c && c !== OUT) count.set(c, (count.get(c) || 0) + 1);
    const main = lab([...count].sort((a, b) => b[1] - a[1])[0][0]);
    for (const id of places) {
      const back = backgroundCells(id);
      // the backdrop's cells within two of the buddy, its tail too: few may be near its colour
      let n = 0; let close = 0;
      for (let y = 0; y < 24; y += 1) {
        for (let x = 0; x < 24; x += 1) {
          if (bud[y][x]) continue;
          let near = false;
          for (let dy = -2; dy <= 2 && !near; dy += 1) for (let dx = -2; dx <= 2; dx += 1) if (bud[y + dy]?.[x + dx]) { near = true; break; }
          if (!near) continue;
          n += 1;
          if (dE(main, lab(back[y][x])) < CLOSE) close += 1;
        }
      }
      if (close / n > MOST) sinking.push(`${species} on ${id}: ${Math.round((100 * close) / n)}%`);
    }
  }
  assert.deepEqual(sinking, [], `buddies whose colour is all round them (over ${MOST * 100}% of the backdrop beside them within ${CLOSE})`);
});
