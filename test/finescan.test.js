// The scanner on the pages for older kids (fine: true, js/reefpages.js), in both their styles: the page
// number tells which drawing it is, every part keeps its color, and so do the small spaces between the
// thin lines, each colored on its own with thin markers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { VERSIONS } from '../js/craftpages.js';
import { PAPER, PATCHES, partMasks, rasterSheet, spacesOf } from '../js/craftpage.js';
import { scanPage, unpack } from '../js/pagescan.js';
import { printPage, shoot } from './helpers/fakephoto.js';

const FINE = VERSIONS.filter((p) => p.fine);
const rgbOf = (hex) => (hex === PAPER ? [255, 255, 255] : [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));
const far = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
const PENS = ['#e07b28', '#3568c9', '#3f9a4c', '#c9403a', '#8a56b8', '#f2d83b'].map((c) => ({ c, kind: 'marker' }));
const shots = (page, seed) => [0, 1, 2].map((k) => shoot(page, { fill: 0.86, tilt: 8 - 2 * k, rot: -3 + 2 * k, tiltDir: 60 * k, seed: seed + k }));

/** The mean color the look shows over each of the drawing's spaces (its picture's pixels that lie in one space), as { id, area, mean, n }. */
function meansOf(look, t) {
  const hi = rasterSheet(t, 8); const q = spacesOf(hi); const m = partMasks(t); const cols = look.pal.map(rgbOf); const got = q.area.map(() => [0, 0, 0, 0]);
  for (let j = 0, i = 0; j < m.h; j += 1) for (let x = 0; x < m.w; x += 1, i += 1) {
    if (!look.px[i]) continue;
    const id = q.of[Math.floor((m.y + (j + 0.5) / m.s) * hi.s) * hi.w + Math.floor((m.x + (x + 0.5) / m.s) * hi.s)]; if (!id) continue;
    const c = cols[look.px[i] - 1]; const g = got[id]; g[0] += c[0]; g[1] += c[1]; g[2] += c[2]; g[3] += 1;
  }
  return got.map((g, id) => ({ id, area: q.area[id], n: g[3], mean: g.slice(0, 3).map((v) => v / g[3]) }));
}

for (const t of FINE) {
  test(`${t.name}${t.style ? `, ${t.style}` : ''}: read as page ${t.n}, every part and nearly every small space in its own color`, (tt) => {
    const colors = Object.fromEntries(t.parts.map((p, k) => [p.id, PENS[k % 6]]));
    const flat = printPage(t, { seed: 6, over: 0.4, colors, name: true, snack: true });
    let r = scanPage(shots(flat, 40), [...VERSIONS, PATCHES], { expect: t.id });
    assert.ok(r.ok, r.reason); assert.equal(r.page, t.id); assert.equal(r.n, t.n, 'the drawing, not only the animal'); assert.deepEqual(r.warnings, []);
    const off = t.parts.map((p) => far(rgbOf(r.lookB.colors[p.id]), rgbOf(colors[p.id].c)));
    const page = printPage(t, { seed: 3, spaces: PENS });
    r = scanPage(shots(page, 60), [...VERSIONS, PATCHES], { expect: t.id });
    assert.ok(r.ok, r.reason); assert.equal(r.n, t.n);
    const all = meansOf(r.lookA, t).filter((s) => s.id && s.area >= 6 && s.n); const good = all.filter((s) => far(s.mean, rgbOf(page.spaces[s.id].c)) < 60);
    assert.ok(Math.max(...off) < 30, `a part's color ${Math.max(...off)} off`);
    assert.ok(all.length > 60, `${all.length} spaces`); assert.ok(good.length >= 0.97 * all.length, `${good.length} of ${all.length} spaces in their own color`);
    // what the cloud keeps of it (firestore.rules): the colors and the picture each under their cap
    assert.ok(r.packed.pal.length <= 200 && r.packed.px.length <= 16000, `${r.packed.pal.length} and ${r.packed.px.length} characters`);
    tt.diagnostic(`parts within ${Math.max(...off)}; ${good.length} of ${all.length} spaces; ${r.lookA.pal.length} colors, ${r.bytes} bytes`);
    assert.deepEqual(unpack(JSON.parse(JSON.stringify(r.packed))).px, r.lookA.px);
  });
}
