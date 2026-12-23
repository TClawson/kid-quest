// The printed coloring sheet as data (js/craftpage.js): where things sit, the page number
// strip, the SVG for the printer, the pixel maps for the scanner, the rules for page authors
// and the sprite-size part masks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { PAGES } from '../js/craftpages.js';
import { SHEET, ART, FRAME, MOD, MARKERS, STRIP, BOXES, WORK, SPRITE, PATCHES, MOVES, stripBits, stripNumber, boxesFor, zOrder, sheetItems, pageSvg, textBox, rasterSheet, spacesOf, checkTemplate, spriteFrame, partMasks } from '../js/craftpage.js';
import { flattenPath, fillPolys, strokePolys } from '../js/pathkit.js';
import { CRITTER, oval, pill } from './helpers/fakephoto.js';

const BARE = { id: 'bare', n: 5, name: 'Nothing yet', kind: 'animal', fact: 'An empty page.', parts: [], lines: [], guides: [] };
const LONG = { kid: 'Maximilian', set: 'Oak Hollow friends', of: 12 };
const rectPath = (x, y, w, h) => `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`;
const vary = (fn) => { const t = structuredClone(CRITTER); fn(t); return checkTemplate(t); };
const part = (t, id) => t.parts.find((p) => p.id === id);
const says = (list, re) => assert.ok(list.some((s) => re.test(s)), `expected ${re} in ${JSON.stringify(list)}`);
/** The stand-in animal with solid shapes on it: a nose that sticks out of the head a little, a black tail tip, and an eye with a shine cut out. */
const INKED = { ...structuredClone(CRITTER), id: 'inked-critter', fills: [{ d: oval(181, 97, 2.5, 2), on: 'head' }, { d: 'M 29 112 L 36 105 L 36 119 Z', on: 'tail' }, { d: `${oval(152, 88, 4, 5)} M 151 85 L 151 87 L 153 87 L 153 85 Z`, on: 'head' }] };
/** What an SVG paints, worked out from its text alone: 1 black, 2 grey, 0 white, later shapes over earlier ones. */
function paintSvg(svg, s) {
  const w = Math.round(SHEET.w * s); const h = Math.round(SHEET.h * s); const buf = new Uint8Array(w * h); const tf = { s, x: 0, y: 0 };
  for (const [, d, fill, rest] of svg.matchAll(/<path d="([^"]+)" fill="([^"]+)"([^>]*)\/>/g)) {
    const subs = flattenPath(d, 0.15 / s); const stroke = rest.match(/stroke="([^"]+)" stroke-width="([^"]+)"/);
    if (fill !== 'none') fillPolys(buf, w, h, subs, fill === '#000' ? 1 : 0, tf);
    if (stroke) strokePolys(buf, w, h, subs, +stroke[2], stroke[1] === '#000' ? 1 : 2, tf);
  }
  return buf;
}

// ---------- the layout ----------

test('the markers sit inside the printable margin, a marker is seven squares, and the strip fits between the top two', () => {
  assert.equal(MARKERS.length, 5);
  assert.deepEqual(MARKERS.map((m) => m.id), ['tl', 'tr', 'br', 'bl', 'mid']);
  const half = 3.5 * MOD;
  for (const m of MARKERS) {
    assert.ok(m.x - half >= SHEET.margin - 1e-9 && m.x + half <= SHEET.w - SHEET.margin + 1e-9 && m.y - half >= SHEET.margin - 1e-9 && m.y + half <= SHEET.h - SHEET.margin + 1e-9, `${m.id} keeps off the edge a printer cannot reach`);
    const inArt = m.x + half + MOD > ART.x && m.x - half - MOD < ART.x + ART.w && m.y + half + MOD > ART.y && m.y - half - MOD < ART.y + ART.h;
    assert.ok(!inArt, `${m.id} and its white border stay out of the art area`);
  }
  assert.ok(MOD * 7 >= 14, 'a marker is at least 14 mm, so a 720p frame of the whole page still shows its squares');
  const left = MARKERS[0].x + half + MOD; const right = MARKERS[1].x - half - MOD;
  assert.ok(STRIP.x >= left && STRIP.x + STRIP.cells * STRIP.cell <= right && STRIP.y >= SHEET.margin - 1e-9, 'the strip clears both top markers');
  assert.equal(STRIP.cells, 16);
  assert.ok(Math.abs(STRIP.x + (STRIP.cells * STRIP.cell) / 2 - SHEET.w / 2) < 1e-9, 'and is centred');
  assert.ok(STRIP.y + STRIP.cell < ART.y);
});

test('no three markers are in line, so any four of the five pin the page down, and the fifth tells top from bottom', () => {
  for (let a = 0; a < 5; a += 1) for (let b = a + 1; b < 5; b += 1) for (let c = 0; c < 5; c += 1) {
    if (c === a || c === b) continue;
    const A = MARKERS[a]; const B = MARKERS[b]; const C = MARKERS[c];
    const off = Math.abs((B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x)) / Math.hypot(B.x - A.x, B.y - A.y);
    assert.ok(off > 25, `${C.id} is ${off.toFixed(1)} mm off the line ${A.id}-${B.id}`);
  }
  const mid = MARKERS[4];
  assert.ok(mid.y > SHEET.h / 2 + 60, 'the fifth is well below the middle: turned upside down, the markers do not land on each other');
  // turned half round, no marker lands near where the fifth should be
  for (const m of MARKERS) assert.ok(Math.hypot(SHEET.w - m.x - mid.x, SHEET.h - m.y - mid.y) > 80);
});

test('the frame wraps the art area, and the boxes keep clear of it and of the markers', () => {
  assert.ok(FRAME.x < ART.x && FRAME.y < ART.y && FRAME.x + FRAME.w > ART.x + ART.w && FRAME.y + FRAME.h > ART.y + ART.h);
  assert.ok(FRAME.x - ART.x <= -1 && FRAME.line / 2 < ART.x - FRAME.x, 'the frame line does not touch the art');
  for (const [k, b] of Object.entries(BOXES)) {
    assert.ok(b[1] > FRAME.y + FRAME.h && b[0] >= SHEET.margin && b[0] + b[2] <= SHEET.w - SHEET.margin && b[1] + b[3] <= SHEET.h - SHEET.margin, `${k} box is below the picture, inside the margins`);
    for (const m of MARKERS) {
      const r = 4.5 * MOD;
      assert.ok(b[0] > m.x + r || b[0] + b[2] < m.x - r || b[1] > m.y + r || b[1] + b[3] < m.y - r, `${k} box keeps off ${m.id}`);
    }
  }
  assert.deepEqual(Object.keys(boxesFor(CRITTER)), ['name', 'snack']);
  assert.deepEqual(Object.keys(boxesFor({ kind: 'home' })), ['name']);
  assert.deepEqual(boxesFor(PATCHES), {});
  assert.equal(WORK.w, 600); assert.equal(WORK.h, Math.round(SHEET.h * WORK.s)); assert.ok(Math.abs(WORK.s * SHEET.w - 600) < 1e-9);
});

// ---------- the page number strip ----------

test('every page number goes onto the strip and comes back', () => {
  for (let n = 0; n < 1024; n += 1) {
    const bits = stripBits(n);
    assert.equal(bits.length, 16); assert.equal(bits[0], 1); assert.equal(bits[15], 1);
    assert.equal(stripNumber(bits), n);
  }
  for (const bad of [-1, 1024, 2.5, NaN, '7']) assert.throws(() => stripBits(bad), /does not fit the strip/);
});

test('any one or two strip cells read wrong are caught, never read as another page', () => {
  for (let n = 0; n < 1024; n += 1) {
    const bits = stripBits(n);
    for (let a = 0; a < 16; a += 1) {
      bits[a] ^= 1;
      if (stripNumber(bits) !== null) assert.fail(`page ${n} with cell ${a} wrong read as ${stripNumber(bits)}`);
      for (let b = a + 1; b < 16; b += 1) {
        bits[b] ^= 1;
        if (stripNumber(bits) !== null) assert.fail(`page ${n} with cells ${a} and ${b} wrong read as ${stripNumber(bits)}`);
        bits[b] ^= 1;
      }
      bits[a] ^= 1;
    }
  }
});

test('blank paper, a solid bar and a hand over the strip are not page numbers', () => {
  const ends = (v) => { const b = new Array(16).fill(v); b[0] = 1; b[15] = 1; return b; };
  assert.equal(stripNumber(new Array(16).fill(0)), null, 'blank');
  assert.equal(stripNumber(new Array(16).fill(1)), null, 'all dark');
  assert.equal(stripNumber(ends(0)), null, 'only the end cells');
  assert.equal(stripNumber(ends(1)), null);
  assert.equal(stripNumber([1, 0, 1]), null, 'the wrong number of cells');
  const half = stripBits(7).map((b, i) => (i < 8 ? 1 : b)); assert.equal(stripNumber(half), null, 'the left half covered');
});

// ---------- what is printed ----------

test('pageSvg is a Letter page in millimetres built from the same list of shapes', () => {
  const svg = pageSvg(CRITTER, LONG); const items = sheetItems(CRITTER, LONG);
  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" class="cr-sheet" viewBox="0 0 215.9 279.4" width="215.9mm" height="279.4mm"'));
  assert.ok(svg.endsWith('</svg>'));
  const tags = [...svg.matchAll(/<\/?([a-z]+)/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(tags)].sort(), ['path', 'rect', 'svg', 'text'], 'nothing a printer or a strict page could trip on');
  assert.equal((svg.match(/<path /g) || []).length, items.filter((it) => it.d).length);
  assert.equal((svg.match(/<text /g) || []).length, (svg.match(/<\/text>/g) || []).length);
  assert.equal((svg.match(/<text /g) || []).length, items.filter((it) => it.text !== undefined).length);
  assert.equal((svg.match(/<path [^>]*[^/]>/g) || []).length, 0, 'every path closes itself');
  for (const p of CRITTER.parts) assert.ok(svg.includes(`d="${p.d}" fill="#fff" stroke="#000" stroke-width="1.4"`), `${p.id} prints as a black outline, white inside`);
  for (const l of CRITTER.lines) assert.ok(svg.includes(`d="${l.d}" fill="none" stroke="#000" stroke-width="1"`));
  for (const g of CRITTER.guides) assert.ok(svg.includes(`d="${g.d}" fill="none" stroke="#a6a6a6" stroke-width="0.5"`), 'guides print grey and thin');
  assert.ok(!/\b[achqstvz]\b|[HSTVA]\s/.test([...svg.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]).join(' ').replace(/[MLCQZ]/g, '')), 'only absolute M L C Q Z in any path');
});

test('the words on a page: title, fact, set, page count, the kid\'s name, and safe with odd letters', () => {
  const svg = pageSvg(CRITTER, LONG);
  for (const s of ['>Round critter<', '>A round critter is made of ovals.<', '>Oak Hollow friends<', '>7 of 12<', '>Maximilian&#39;s round critter is named:<', '>favorite<', '>Keep the black squares clean.<']) {
    assert.ok(svg.replace(/'/g, '&#39;').includes(s), s);
  }
  assert.ok(pageSvg(CRITTER).includes('>My round critter is named:<')); assert.ok(pageSvg(CRITTER).includes('>Page 7<'));
  assert.ok(pageSvg({ ...BARE, kind: 'home', name: 'Burrow' }).includes('>My burrow is called:<'));
  assert.ok(!pageSvg({ ...BARE, kind: 'home' }).includes('snack'), 'a home has no snack box');
  const odd = pageSvg({ ...BARE, name: 'Fox & <Friend> "x"' }, { kid: '<b>' });
  assert.ok(odd.includes('Fox &amp; &lt;Friend&gt; &quot;x&quot;')); assert.ok(odd.includes('&lt;b&gt;\'s')); assert.ok(!odd.includes('<b>'));
});

test('everything of the sheet itself stays outside the art area, and words stay off the markers', () => {
  const s = 3; const r = rasterSheet(BARE, s, LONG);
  assert.equal(r.w, Math.round(SHEET.w * s)); assert.equal(r.h, Math.round(SHEET.h * s)); assert.equal(r.s, s);
  for (let y = Math.ceil(ART.y * s); y < Math.floor((ART.y + ART.h) * s); y += 1) {
    for (let x = Math.ceil(ART.x * s); x < Math.floor((ART.x + ART.w) * s); x += 1) {
      const i = y * r.w + x;
      if (r.ink[i] || r.box[i] || r.part[i]) assert.fail(`something of the sheet's at ${(x / s).toFixed(1)}, ${(y / s).toFixed(1)} mm, inside the art area`);
    }
  }
  // round every marker, one square of clean white
  const full = rasterSheet(CRITTER, s, LONG);
  for (const m of MARKERS) {
    for (let y = Math.ceil((m.y - 4.5 * MOD) * s); y < (m.y + 4.5 * MOD) * s; y += 1) {
      for (let x = Math.ceil((m.x - 4.5 * MOD) * s); x < (m.x + 4.5 * MOD) * s; x += 1) {
        const ring = Math.max(Math.abs((x + 0.5) / s - m.x), Math.abs((y + 0.5) / s - m.y)) > 3.5 * MOD;
        if (ring && (full.ink[y * full.w + x] || full.box[y * full.w + x])) assert.fail(`${m.id}: its white border is printed on at ${(x / s).toFixed(1)}, ${(y / s).toFixed(1)} mm`);
      }
    }
  }
  // nothing printable hangs into the margin a printer cannot reach, however long the words
  const edge = Math.floor(SHEET.margin * s) - 1;
  for (let y = 0; y < full.h; y += 1) for (let x = 0; x < full.w; x += 1) if ((x < edge || y < edge || x >= full.w - edge || y >= full.h - edge) && full.ink[y * full.w + x]) assert.fail(`print in the margin at ${(x / s).toFixed(1)}, ${(y / s).toFixed(1)} mm`);
  for (const it of sheetItems({ ...CRITTER, name: 'W'.repeat(22), fact: 'w'.repeat(64) }, LONG).filter((q) => q.text !== undefined)) {
    const b = textBox(it);
    assert.ok(b[0] >= SHEET.margin - 0.5 && b[2] <= SHEET.w - SHEET.margin + 0.5, `"${it.text}" fits across the page`);
  }
});

test('a marker rasters as dark, light, dark in 1:1:3:1:1, along a row and along a column', () => {
  const s = 4; const r = rasterSheet(CRITTER, s); const m = MOD * s;
  const runs = (get, from, to) => { const out = []; let last = -1; for (let i = from; i < to; i += 1) { const v = get(i) === 1 ? 1 : 0; if (v === last) out[out.length - 1] += 1; else { out.push(1); last = v; } } return out; };
  for (const k of MARKERS) {
    const row = Math.floor(k.y * s); const col = Math.floor(k.x * s); const a = Math.round((k.x - 4.5 * MOD) * s); const b = Math.round((k.y - 4.5 * MOD) * s);
    assert.deepEqual(runs((x) => r.ink[row * r.w + x], a, a + 9 * m), [m, m, m, 3 * m, m, m, m], `${k.id} along a row`);
    assert.deepEqual(runs((y) => r.ink[y * r.w + col], b, b + 9 * m), [m, m, m, 3 * m, m, m, m], `${k.id} along a column`);
  }
});

test('the strip rasters as its cells say, with white above it', () => {
  const s = 4; const r = rasterSheet(CRITTER, s); const bits = stripBits(CRITTER.n);
  for (let i = 0; i < 16; i += 1) {
    const x = Math.floor((STRIP.x + (i + 0.5) * STRIP.cell) * s);
    assert.equal(r.ink[Math.floor((STRIP.y + STRIP.cell / 2) * s) * r.w + x], bits[i], `cell ${i}`);
    assert.equal(r.ink[Math.floor((STRIP.y - 3) * s) * r.w + x], 0);
  }
  const other = rasterSheet({ ...CRITTER, n: 8 }, s); let differ = 0;
  for (let i = 0; i < r.ink.length; i += 1) if (r.ink[i] !== other.ink[i]) differ += 1;
  assert.ok(differ > 3 * (STRIP.cell * s) ** 2, 'another page number prints another strip');
});

test('rasterSheet says which part is on top, where the boxes are and what is ink', () => {
  const s = 2; const r = rasterSheet(CRITTER, s); const at = (map, X, Y) => map[Math.floor(Y * s) * r.w + Math.floor(X * s)];
  const idx = (id) => CRITTER.parts.findIndex((p) => p.id === id) + 1;
  assert.equal(at(r.part, 145, 110), idx('head'), 'the head is drawn over the body');
  assert.equal(at(r.part, 85, 145), idx('leg-bn'), 'a near leg over the body');
  assert.equal(at(r.part, 70, 141), idx('body'), 'the body over a far leg');
  assert.equal(at(r.part, 68, 170), idx('leg-bf'));
  assert.equal(at(r.part, 30, 60), 0);
  assert.equal(at(r.box, 50, 231), 1); assert.equal(at(r.box, 164, 230), 2); assert.equal(at(r.box, 108, 125), 0);
  assert.equal(at(r.ink, 108 - 52, 125), 1, 'a part outline is black ink');
  assert.equal(at(r.ink, 108, 125), 0, 'its inside is not');
  assert.ok([-1, 0].some((dx) => r.ink[250 * r.w + 186 + dx] === 2), 'a guide is soft ink, however thin');
  assert.equal(at(r.ink, 107.95, 27), 3, 'words are marked as something to keep off');
  assert.equal(at(r.ink, FRAME.x + 60, FRAME.y), 1, 'the picture frame');
  // a line hidden behind a part in front is really gone: the far leg's outline inside the body
  assert.equal(at(r.ink, 68.5, 138.2), 0);
  // and so is a guide on the body where the near leg covers it, while the same guide shows higher up
  assert.equal(at(r.ink, 91.08, 145), 0); assert.equal(at(r.part, 91.08, 145), idx('leg-bn'));
});

test('a part\'s guides, lines and fills print right after it, so a part in front hides them', () => {
  const items = sheetItems(INKED).filter((it) => it.d); const first = items.findIndex((it) => it.part !== undefined);
  const art = items.slice(first, first + INKED.parts.length + INKED.lines.length + INKED.fills.length + INKED.guides.length);
  assert.deepEqual(art.filter((it) => it.part !== undefined).map((it) => it.part), zOrder(INKED), 'the parts come back to front');
  assert.deepEqual(zOrder({ parts: [{ z: 2 }, { z: 1 }, { z: 2 }, { z: 0 }] }), [3, 1, 0, 2], 'by z, in list order where z is the same');
  let on = null; const seen = [];
  for (const it of art) {
    if (it.part !== undefined) { on = INKED.parts[it.part].id; continue; }
    const src = [...INKED.guides.map((g) => ['guide', g]), ...INKED.lines.map((l) => ['line', l]), ...INKED.fills.map((f) => ['fill', f])].find(([, q]) => q.d === it.d);
    assert.equal(src[1].on, on, `a ${src[0]} of ${src[1].on} is listed after ${on}`); seen.push(src[0]);
    if (src[0] === 'fill') assert.deepEqual([it.fill, it.stroke], [1, undefined], 'a fill is solid black with no edge');
    if (src[0] === 'guide') assert.deepEqual([it.fill, it.stroke, it.w], [undefined, 2, 0.5]);
  }
  assert.deepEqual(seen, ['fill', 'guide', 'guide', 'line', 'line', 'fill', 'fill'], 'on one part: guides, then lines, then fills');
  assert.equal(sheetItems({ ...INKED, lines: [{ d: 'M 30 60 L 40 60', w: 1, on: 'nothing' }] }).filter((it) => it.d === 'M 30 60 L 40 60').length, 0, 'a line on no part is not printed');
  const svg = pageSvg(INKED);
  for (const f of INKED.fills) assert.ok(svg.includes(`d="${f.d}" fill="#000"/>`), 'a fill prints solid black');
  // in pixels: the nose is ink even where it sticks out of the head, the eye's shine is a hole, the tail tip is black
  const s = 4; const r = rasterSheet(INKED, s); const at = (map, X, Y) => map[Math.floor(Y * s) * r.w + Math.floor(X * s)];
  assert.equal(at(r.ink, 181, 97), 1); assert.equal(at(r.ink, 183, 97), 1); assert.equal(at(r.part, 183, 97), 0, 'outside the head');
  assert.equal(at(r.ink, 152, 91), 1); assert.equal(at(r.ink, 152, 86), 0, 'the shine');
  assert.equal(at(r.ink, 34, 112), 1); assert.equal(at(r.part, 34, 112), INKED.parts.findIndex((p) => p.id === 'tail') + 1, 'a fill is ink on its part, not a part');
  // a fill on a part behind is hidden where a part in front covers it
  const under = rasterSheet({ ...INKED, fills: [{ d: oval(150, 110, 4, 4), on: 'body' }] }, s);
  assert.equal(under.ink[Math.floor(110 * s) * under.w + Math.floor(150 * s)], 0, 'a body spot under the head does not print');
});

test('what prints and what the scan expects agree, shape for shape and pixel for pixel', async () => {
  const { PAGES } = await import('../js/craftpages.js');
  for (const t of [CRITTER, INKED, ...PAGES]) {
    const items = sheetItems(t, LONG).filter((it) => it.d); const svg = pageSvg(t, LONG);
    const paths = [...svg.matchAll(/<path d="([^"]+)" fill="([^"]+)"([^>]*)\/>/g)];
    assert.deepEqual(paths.map((m) => m[1]), items.map((it) => it.d), `${t.id}: the same shapes in the same order`);
    paths.forEach((m, k) => { const it = items[k]; assert.equal(m[2], it.fill === 1 ? '#000' : it.fill === 0 ? '#fff' : 'none'); assert.equal(m[3], it.stroke ? ` stroke="${it.stroke === 1 ? '#000' : '#a6a6a6'}" stroke-width="${it.w}"` : ''); });
    const s = 4; const r = rasterSheet(t, s, LONG); const p = paintSvg(svg, s); let off = 0; let ink = 0;
    for (let i = 0; i < p.length; i += 1) { if (r.ink[i] === 3) continue; if (p[i]) ink += 1; if (p[i] !== r.ink[i]) off += 1; }
    assert.ok(ink > 20000, `${t.id}: ${ink} pixels of print`); assert.equal(off, 0, `${t.id}: ${off} pixels where the print and the scan's map differ`);
  }
});

// ---------- rules for page authors ----------

test('checkTemplate passes the stand-in animal', () => {
  assert.deepEqual(checkTemplate(CRITTER), []);
});

test('checkTemplate says what is wrong with a part', () => {
  says(vary((t) => { part(t, 'body').d = part(t, 'body').d.replace(/ Z$/, ''); }), /part "body": must be one closed shape/);
  says(vary((t) => { part(t, 'body').d += ` ${rectPath(30, 50, 12, 12)}`; }), /part "body": must be one closed shape/);
  says(vary((t) => { part(t, 'tail').d = rectPath(30, 100, 5, 40); }), /part "tail": thinner than 6 mm \(a crayon tip fits nowhere\)/);
  says(vary((t) => { part(t, 'tail').d = 'M 30 100 L 50 100 L 50 110 L 150 110 L 150 114 L 50 114 L 50 120 L 30 120 Z'; part(t, 'tail').pivot = [40, 110]; }), /part "tail": thinner than 6 mm \(only \d+% of it is wide enough for a crayon\)/);
  assert.deepEqual(vary((t) => { part(t, 'tail').d = rectPath(30, 100, 7.5, 40); part(t, 'tail').pivot = [33, 110]; }), [], 'a 7.5 mm leg is fine');
  says(vary((t) => { part(t, 'head').pivot = [100, 60]; }), /part "head": its pivot is not inside it/);
  says(vary((t) => { delete part(t, 'head').pivot; }), /part "head": its pivot is not inside it/);
  says(vary((t) => { part(t, 'tail').d = rectPath(15, 100, 30, 20); part(t, 'tail').pivot = [30, 110]; }), /part "tail": leaves the art area/);
  says(vary((t) => { part(t, 'leg-fn').d = rectPath(128, 180, 15, 30); part(t, 'leg-fn').pivot = [135, 185]; }), /part "leg-fn": leaves the art area/);
  says(vary((t) => { part(t, 'tail').id = 'body'; }), /part "body": needs an id of its own/);
  says(vary((t) => { part(t, 'tail').role = ''; }), /part "tail": has no role/);
  says(vary((t) => { part(t, 'tail').z = 'front'; }), /part "tail": z must be a number/);
});

test('checkTemplate refuses path commands the scanner cannot read', () => {
  says(vary((t) => { part(t, 'tail').d = 'M 30 100 l 30 0 l 0 20 l -30 0 Z'; }), /part "tail": path: only absolute M L C Q Z are allowed, found "l"/);
  says(vary((t) => { part(t, 'tail').d = 'M 30 110 A 12 12 0 1 1 54 110 A 12 12 0 1 1 30 110 Z'; }), /part "tail": path: only absolute M L C Q Z are allowed, found "A"/);
  says(vary((t) => { t.lines[1].d = 'M 166 104 q 7 5 13 -2'; }), /line 1: path: only absolute/);
  says(vary((t) => { t.guides[0].d = 'M 90 100 H 120'; }), /guide 0: path: only absolute/);
});

test('checkTemplate checks the eyes, lines, guides, feet and the words', () => {
  says(vary((t) => { t.eyes = [[108, 125]]; }), /eye 0: is not inside the head/);
  says(vary((t) => { t.lines[1].d = 'M 166 104 Q 190 109 200 102'; }), /line 1: leaves the art area/);
  says(vary((t) => { t.guides[1].d = 'M 112 30 L 112 100'; }), /guide 1: leaves the art area/);
  says(vary((t) => { t.lines[0].w = 0; }), /line 0: has no width/);
  says(vary((t) => { t.guides[0].d = ''; }), /guide 0: is empty/);
  says(vary((t) => { t.feet = 230; }), /feet: is not a height inside the art area/);
  says(vary((t) => { t.n = 0; }), /n: 0 is not a free page number/);
  says(vary((t) => { t.n = 1024; }), /n: 1024 is not a free page number/);
  says(vary((t) => { t.n = PATCHES.n; }), /n: 1000 is not a free page number/);
  says(vary((t) => { t.name = 'A very long name for an animal'; }), /name: needs 1 to 22 letters/);
  says(vary((t) => { t.fact = 'x'.repeat(65); }), /fact: longer than 64 letters/);
  assert.deepEqual(checkTemplate({}), ['the page has no id']);
  says(checkTemplate({ id: 'x', n: 3, name: 'X', parts: [] }), /the page has no parts/);
  assert.equal(vary((t) => { t.eyes = [[108, 125]]; t.feet = 230; part(t, 'head').pivot = [0, 0]; }).length, 3, 'every problem is listed, not only the first');
});

test('checkTemplate: a home\'s perch stands on the top edge of a part; partMasks gives it in pixels', () => {
  const tree = PAGES.find((t) => t.id === 'oak-tree');
  assert.deepEqual(checkTemplate(tree), []);
  const v = (fn) => { const t = structuredClone(tree); fn(t); return checkTemplate(t); };
  says(v((t) => { t.perch = [ART.x + 2, ART.y + 2]; }), /perch: a bird there stands on nothing/);
  says(v((t) => { t.perch = [1, 2, 3]; }), /perch: a home may have \[x, y\]/);
  says(v((t) => { t.perch = [400, 100]; }), /perch: a home may have \[x, y\]/);
  says(vary((t) => { t.perch = [100, 100]; }), /perch: a home may have \[x, y\]/, 'an animal has no perch');
  const m = partMasks(tree, 96); const [x, y] = m.perch.map(Math.round);
  assert.ok(!m.owner[y * m.w + x] || !m.owner[(y - 2) * m.w + x], 'above the branch: air');
  assert.ok(m.owner[(y + 1) * m.w + x], 'under its feet: the branch');
  assert.equal(partMasks(PAGES.find((t) => t.id === 'oak-den'), 96).perch, null, 'a home with none: null');
});

test('checkTemplate: every line, fill and guide names the part it sits on, and stays on it', () => {
  assert.deepEqual(checkTemplate(INKED), [], 'a nose may stick out of the head a little');
  says(vary((t) => { delete t.lines[0].on; }), /line 0: "on" must name the part it sits on$/);
  says(vary((t) => { t.lines[1].on = 'nose'; }), /line 1: "on" must name the part it sits on \("nose" is no part\)/);
  says(vary((t) => { t.guides[0].on = 'chest'; }), /guide 0: "on" must name the part it sits on \("chest" is no part\)/);
  says(vary((t) => { t.fills = [{ d: oval(160, 95, 3, 3) }]; }), /fill 0: "on" must name the part it sits on$/);
  says(vary((t) => { t.lines[1].on = 'tail'; }), /line 1: leaves its part "tail" by \d+\.\d mm \(at most 1\)/);
  says(vary((t) => { t.lines[1].d = 'M 166 104 Q 173 109 185 100'; }), /line 1: leaves its part "head" by 3\.5 mm/);
  assert.deepEqual(vary((t) => { t.lines[1].d = 'M 166 104 Q 173 109 181.6 99'; }), [], 'a line may touch its part\'s outline');
  says(vary((t) => { t.guides[1].on = 'head'; }), /guide 1: leaves its part "head" by/);
  says(vary((t) => { t.fills = [{ d: oval(184, 95, 3, 3), on: 'head' }]; }), /fill 0: leaves its part "head" by 5\.0 mm \(at most 3\)/);
  assert.deepEqual(vary((t) => { t.fills = [{ d: oval(181.5, 95, 3, 3), on: 'head' }]; }), [], 'a fill may stick out by up to 3 mm');
  says(vary((t) => { t.fills = [{ d: 'M 160 90 L 165 95 L 160 99', on: 'head' }]; }), /fill 0: must be made of closed shapes/);
  says(vary((t) => { t.fills = [{ d: '', on: 'head' }]; }), /fill 0: is empty/);
  says(vary((t) => { t.fills = [{ d: 'M 160 90 L 215 95 L 160 99 Z', on: 'head' }]; }), /fill 0: leaves the art area/);
  says(vary((t) => { t.fills = [{ d: 'M 160 90 l 5 5 l -5 4 Z', on: 'head' }]; }), /fill 0: path: only absolute/);
});

test('checkTemplate: fills are small', () => {
  says(vary((t) => { t.fills = [{ d: oval(158, 95, 8, 8), on: 'head' }]; }), /fill 0: is too big for solid black \(20\d of at most 150 square millimetres\)/);
  assert.deepEqual(vary((t) => { t.fills = [{ d: oval(158, 95, 6.5, 7), on: 'head' }]; }), [], 'an eye of 143 square millimetres is fine');
  says(vary((t) => { t.fills = [{ d: oval(68.5, 158, 5.5, 6), on: 'leg-bf' }, { d: oval(68.5, 176, 5.5, 6), on: 'leg-bf' }]; }), /part "leg-bf": its fills cover 3\d% of it, more than a fifth/);
  assert.deepEqual(vary((t) => { t.fills = [{ d: oval(68.5, 158, 5.5, 6), on: 'leg-bf' }]; }), []);
});

test('checkTemplate: parts may overlap and end in a point, but each keeps enough in view to color', () => {
  const ear = { id: 'ear', role: 'ear', z: 3.5, d: 'M 144 84 L 157 46 L 170 82 Z', pivot: [157, 74] };
  assert.deepEqual(vary((t) => { t.parts.push(ear); }), [], 'a pointed ear behind the head');
  assert.deepEqual(vary((t) => { t.parts.push({ ...ear, z: 9, d: 'M 150 70 L 160 46 L 170 70 Z', pivot: [160, 62] }); }), [], 'and one in front of it');
  says(vary((t) => { t.parts.push({ ...ear, d: 'M 154 84 L 157 46 L 160 84 Z' }); }), /part "ear": thinner than 6 mm/);
  // a far leg drawn wholly under the body, and one of which only a sliver peeps out
  says(vary((t) => { part(t, 'leg-bf').d = pill(100, 110, 13, 30, 5); part(t, 'leg-bf').pivot = [106, 120]; }), /part "leg-bf": too little of it shows to color \(0 of 80 square millimetres a crayon can reach\)/);
  says(vary((t) => { part(t, 'leg-bf').d = pill(76, 138, 13, 54, 5); part(t, 'leg-bf').pivot = [82, 144]; }), /part "leg-bf": too little of it shows to color \(0 of 80/);
  says(vary((t) => { part(t, 'leg-bf').d = pill(62, 138, 13, 12, 5); part(t, 'leg-bf').pivot = [68.5, 144]; }), /part "leg-bf": too little of it shows to color \(\d+ of 80/);
  assert.deepEqual(vary((t) => { part(t, 'leg-bf').d = pill(62, 138, 13, 26, 5); part(t, 'leg-bf').pivot = [68.5, 144]; }), [], 'a short far leg with a square centimetre in view');
  // the same shape is fine in front, where all of it shows
  assert.deepEqual(vary((t) => { part(t, 'leg-bf').d = pill(100, 110, 13, 30, 5); part(t, 'leg-bf').pivot = [106, 120]; part(t, 'leg-bf').z = 5; }), []);
});

test('checkTemplate: an animal walks, hops, perches or swims, a home has no puppet, and no part is asked for by name', () => {
  assert.deepEqual(MOVES, ['walk', 'hop', 'perch', 'swim']);
  for (const moves of MOVES) assert.deepEqual(vary((t) => { t.moves = moves; }), [], moves);
  says(vary((t) => { t.moves = 'fly'; }), /moves: "fly" is not walk, hop, perch or swim/);
  says(vary((t) => { delete t.moves; }), /moves: "undefined" is not walk, hop, perch or swim/);
  says(vary((t) => { t.kind = 'plant'; }), /kind: "plant" is not animal or home/);
  const home = (t) => { t.kind = 'home'; t.door = [108, 190, 45]; delete t.moves; delete t.eyes; delete t.feet; for (const p of t.parts) { delete p.pivot; p.role = p.z > 3 ? 'front' : 'back'; } };
  assert.deepEqual(vary(home), [], 'a home: a door, parts behind and in front of it, and no moves, pivots, eyes or feet');
  says(vary((t) => { home(t); t.lines[0].on = 'door'; }), /line 0: "on" must name/);
  says(vary((t) => { home(t); delete t.door; }), /door: a home needs \[x, y, width\]/);
  says(vary((t) => { home(t); t.door = [10, 190, 45]; }), /door: a home needs \[x, y, width\]/);
  says(vary((t) => { home(t); t.door = [108, 190, 20]; }), /door: the doorway is 20 mm wide, an animal needs 30 or more/);
  says(vary((t) => { home(t); t.parts[0].role = 'body'; }), /a home's part has role 'back' or 'front', not "body"/);
  assert.deepEqual(vary((t) => { t.door = [0, 0, 0]; }), [], 'an animal has no door to check');
  // a frog of a body and a head, an owl with wings: whatever parts the animal has
  const only = (t, keep) => { t.parts = t.parts.filter((p) => keep.includes(p.id)); for (const k of ['lines', 'fills', 'guides']) t[k] = t[k].filter((q) => keep.includes(q.on)); };
  assert.deepEqual(vary((t) => { only(t, ['body', 'head']); t.moves = 'hop'; }), [], 'no legs, no tail, no ears');
  assert.deepEqual(vary((t) => { only(t, ['body', 'head', 'tail']); part(t, 'tail').role = 'wing'; t.moves = 'perch'; delete t.eyes; delete t.feet; }), [], 'a role the game has no name for');
});

test('every page in js/craftpages.js keeps the rules, and no two share a number or an id', async (t) => {
  if (!existsSync(new URL('../js/craftpages.js', import.meta.url))) { t.skip('js/craftpages.js is not here yet'); return; }
  const { PAGES, PATTERNED, OLDER, VERSIONS } = await import('../js/craftpages.js');
  assert.ok(Array.isArray(PAGES) && PAGES.length > 0);
  assert.deepEqual(VERSIONS, [...PAGES, ...PATTERNED, ...OLDER]);
  for (const p of VERSIONS) {
    assert.deepEqual(checkTemplate(p), [], `${p.id} (page ${p.n}) keeps the rules`);
    assert.ok(pageSvg(p, LONG).includes(`>${p.name}<`));
    const m = partMasks(p);
    for (const [k, q] of m.parts.entries()) assert.ok(m.owner.includes(k + 1), `${p.id}: part ${q.id} shows at sprite size`);
    for (const key of ['lines', 'fills', 'guides', 'cells']) for (const q of p[key] || []) assert.ok(p.parts.some((x) => x.id === q.on), `${p.id}: a mark on "${q.on}"`);
    for (const key of p.kind !== 'animal' ? ['zone', 'fact'] : p.zone === 'reef' ? ['zone', 'fact', 'home', 'size', 'swim'] : ['zone', 'fact', 'home', 'size']) assert.equal(typeof p[key], 'string', `${p.id}: ${key}`);
  }
  const homes = PAGES.filter((p) => p.kind === 'home');
  for (const p of PAGES) if (p.kind === 'animal') assert.equal(homes.find((h) => h.id === p.home)?.zone, p.zone, `${p.id} lives in a home of its own zone`);
  const fox = PAGES.find((p) => p.id === 'oak-fox');
  assert.deepEqual([fox.n, fox.kind, fox.moves, fox.zone, fox.home, fox.size], [3, 'animal', 'walk', 'oak', 'oak-den', 'm']);
  assert.deepEqual(fox.parts.map((p) => p.id), ['tail', 'leg-bf', 'leg-ff', 'body', 'leg-bn', 'leg-fn', 'ear-far', 'ear', 'head']);
  assert.deepEqual([fox.lines.length, fox.fills.length, fox.guides.length], [9, 4, 6]);
  assert.equal(new Set(VERSIONS.map((p) => p.n)).size, VERSIONS.length, 'no two versions of any page share a number');
  assert.equal(new Set(PAGES.map((p) => p.id)).size, PAGES.length);
  assert.ok(!VERSIONS.some((p) => p.n === PATCHES.n));
});

test('the ocean\'s pages: fine, the animals swimming, each drawn true to nature and patterned with the same parts', async () => {
  const { PAGES, PATTERNED, OLDER, VERSIONS, pageFor, drawingsOf } = await import('../js/craftpages.js');
  const { STROKES } = await import('../js/craftswim.js');
  const reef = PAGES.filter((p) => p.zone === 'reef');
  assert.deepEqual(reef.map((p) => p.id), ['reef-turtle', 'reef-lionfish', 'reef-seahorse', 'reef-jelly', 'reef-manta', 'reef-octopus', 'reef-hermit', 'reef-mandarin', 'reef-whale', 'reef-kelp', 'reef-coral', 'reef-arch']);
  assert.deepEqual(PATTERNED.map((p) => p.id), reef.map((p) => p.id));
  for (const p of reef) {
    const q = PATTERNED.find((o) => o.id === p.id);
    assert.ok(p.n > 100 && p.n < 150, `${p.id}: page ${p.n}`);
    assert.equal(q.n, p.n + 50, 'the patterned one is 50 up');
    assert.deepEqual([p.style, q.style], [undefined, 'patterned']);
    for (const key of ['parts', 'lines', 'fills', 'eyes', 'name', 'fact']) assert.equal(q[key], p[key], `${p.id}: the same ${key}`);
    if (p.kind === 'animal') assert.deepEqual([p.fine, p.moves, Boolean(STROKES[p.swim])], [true, 'swim', true], p.id);
    else { assert.equal(p.fine, true); assert.deepEqual([p.moves, p.eyes, p.swim, q.door], [undefined, undefined, undefined, p.door], p.id); }
    assert.deepEqual(drawingsOf(p), [p, q]);
    assert.equal(pageFor(p.id, q.n), q, 'a picture kept from the patterned print is cut by it');
    assert.equal(pageFor(p.id), p);
    for (const t of [p, q]) { const { area } = spacesOf(rasterSheet(t, 5)); const n = area.filter((a) => a >= 6).length; assert.ok(n >= 70 && n <= 250, `${t.id} ${t.n}: ${n} spaces to color`); }
  }
  for (const p of PAGES.filter((o) => o.zone !== 'reef')) { assert.deepEqual(drawingsOf(p), [p]); assert.ok(!p.fine && !p.cells, p.id); }
  assert.ok(!VERSIONS.some((p) => !OLDER.includes(p) && VERSIONS.some((o) => o.n === p.n + 200 && o.id !== p.id)), 'a page drawn again finds its number, 200 up, free');
});

test('spacesOf: the white spaces of a sheet, shut in by its lines, inside one part each', () => {
  const square = { id: 'made-up-square', n: 900, name: 'Square', kind: 'animal', moves: 'swim', fine: true, lines: [], fills: [], guides: [], cells: [{ on: 'body', d: 'M 100 90 L 100 130' }, { on: 'body', w: 0.7, d: 'M 80 110 L 100 110' }],
    parts: [{ id: 'body', role: 'body', z: 0, d: 'M 80 90 L 120 90 L 120 130 L 80 130 Z', pivot: [100, 100] }, { id: 'head', role: 'head', z: 1, d: 'M 110 100 L 150 100 L 150 120 L 110 120 Z', pivot: [115, 110] }] };
  assert.deepEqual(checkTemplate(square), []);
  const r = rasterSheet(square, 5); const q = spacesOf(r);
  assert.equal(q.n, 4, 'two on the left, one on the right, the head');
  assert.deepEqual(q.part.slice(1).sort(), [1, 1, 1, 2]);
  const big = [...q.area.slice(1)].sort((a, b) => a - b);
  assert.ok(Math.abs(big[0] - 19.05 * 19.05) < 8 && Math.abs(big[1] - 19.05 * 19.05) < 8, `a quarter less its lines: ${big}`);
  assert.equal(q.of[Math.round(100 * 5) * r.w + Math.round(100 * 5)], 0, 'a line is in no space');
  assert.equal(q.of[0], 0, 'nor is the paper round the picture');
  // the cells print, thin; a page that is not fine may not have them, and too many tiny spaces are a fault
  assert.ok(pageSvg(square, LONG).includes('stroke-width="0.7"'));
  assert.match(checkTemplate({ ...square, fine: false }).join(' '), /only a fine page/);
  const tiny = { ...square, cells: [{ on: 'body', d: Array.from({ length: 15 }, (_, i) => `M 82 ${92 + 2.4 * i} L 108 ${92 + 2.4 * i}`).join(' ') }, { on: 'body', d: Array.from({ length: 11 }, (_, i) => `M ${82 + 2.4 * i} 92 L ${82 + 2.4 * i} 126`).join(' ') }] };
  assert.match(checkTemplate(tiny).join(' '), /too small to color/);
});

test('a page drawn again: the new drawing on the rack under the same id and a new number, the old one kept to scan', async () => {
  const { PAGES, OLDER, pageFor } = await import('../js/craftpages.js');
  for (const p of OLDER) {
    const now = PAGES.find((q) => q.id === p.id);
    assert.ok(now, `${p.id} (page ${p.n}) is an older drawing of a page on the rack`);
    assert.equal(now.n, p.n + 200, `${p.id}: drawn again, its number is the old one plus 200`);
    assert.equal(pageFor(p.id, p.n), p, 'a picture kept from the old print is cut by the old drawing');
    assert.ok(!PAGES.includes(p), 'and the old drawing is never on the rack');
  }
  for (const p of PAGES) {
    assert.equal(pageFor(p.id, p.n), p);
    assert.equal(pageFor(p.id), p, 'with no number: the page as it is now');
    assert.equal(pageFor(p.id, 1023), p, 'a number it never had: the page as it is now');
  }
  assert.equal(pageFor('no-such-page', 3), null);
  // the green frog, drawn again: a squat buddy with its far eye, and a back leg in two parts
  const frog = pageFor('oak-frog'); const old = pageFor('oak-frog', 10);
  assert.deepEqual([frog.n, frog.name, frog.kind, frog.moves, frog.home, frog.size, frog.zone], [210, 'Green frog', 'animal', 'hop', 'oak-pond', 's', 'oak']);
  assert.deepEqual(frog.parts.map((p) => [p.id, p.role]), [['leg-ff', 'leg-ff'], ['eye-far', 'head'], ['body', 'body'], ['leg-bf', 'leg-bf'], ['leg-fn', 'leg-fn'], ['head', 'head'], ['thigh', 'leg-bn'], ['shin', 'leg-bn']]);
  assert.equal(frog.eyes.length, 2, 'both eyes blink');
  assert.deepEqual([old.n, old.name], [10, 'Green frog']);
  assert.deepEqual(old.parts.map((p) => p.id), ['leg-bf', 'body', 'leg-ff', 'leg-bn', 'leg-fn', 'head'], 'the old drawing, as it was printed');
});

// ---------- the animal at sprite size ----------

test('spriteFrame fits the animal into a sprite 128 pixels on its long side', () => {
  const f = spriteFrame(CRITTER);
  assert.equal(Math.max(f.w, f.h), SPRITE); assert.equal(f.w, 128); assert.equal(f.h, 100);
  assert.ok(f.x < 28 && f.x > 26 && f.y < 71 && f.y > 69, 'a little room round the animal');
  assert.ok(Math.abs(f.s - 128 / 156.4) < 1e-9);
  const tall = spriteFrame({ parts: [{ d: rectPath(60, 50, 40, 120) }], lines: [] });
  assert.equal(tall.h, 128); assert.ok(tall.w < 50);
});

test('partMasks cuts the sprite into the template\'s parts', () => {
  const m = partMasks(CRITTER); const n = m.w * m.h;
  assert.equal(partMasks(CRITTER), m, 'worked out once a template');
  assert.equal(m.owner.length, n); assert.equal(m.ink.length, n); assert.equal(m.parts.length, CRITTER.parts.length);
  const at = (X, Y) => Math.floor((Y - m.y) * m.s) * m.w + Math.floor((X - m.x) * m.s);
  const idx = (id) => CRITTER.parts.findIndex((p) => p.id === id) + 1;
  assert.equal(m.owner[at(145, 110)], idx('head')); assert.equal(m.owner[at(85, 145)], idx('leg-bn')); assert.equal(m.owner[at(70, 141)], idx('body')); assert.equal(m.owner[at(35, 75)], 0);
  // a part's own mask also has what a part in front hides, so the game can move parts apart
  assert.equal(m.parts[idx('leg-bf') - 1].fill[at(70, 141)], 1); assert.equal(m.parts[idx('body') - 1].fill[at(145, 110)], 1);
  for (const [k, p] of m.parts.entries()) {
    assert.deepEqual([p.id, p.role, p.z], [CRITTER.parts[k].id, CRITTER.parts[k].role, CRITTER.parts[k].z]);
    let fill = 0; let own = 0; let ink = 0;
    for (let i = 0; i < n; i += 1) { fill += p.fill[i]; ink += p.ink[i]; if (m.owner[i] === k + 1) { own += 1; assert.equal(p.fill[i], 1); } }
    assert.ok(own > 40 && fill >= own && ink > 20, `${p.id}: ${own} pixels on top of ${fill}, ${ink} of outline`);
    assert.ok(p.fill[Math.floor(p.pivot[1]) * m.w + Math.floor(p.pivot[0])], `${p.id}: its pivot is on it`);
    const src = CRITTER.parts[k].pivot; assert.ok(Math.abs(p.pivot[0] - (src[0] - m.x) * m.s) < 1e-9 && Math.abs(p.pivot[1] - (src[1] - m.y) * m.s) < 1e-9);
  }
  // the size the pixel count should be: the body oval, less what the head and near legs cover
  let all = 0; for (let i = 0; i < n; i += 1) if (m.owner[i]) all += 1;
  assert.ok(all > 0.3 * n && all < 0.6 * n);
});

test('the sprite\'s ink is the outline that shows, plus the face on the head', () => {
  const m = partMasks(CRITTER); const n = m.w * m.h; const at = (X, Y) => Math.floor((Y - m.y) * m.s) * m.w + Math.floor((X - m.x) * m.s);
  let ink = 0; let stray = 0;
  for (let i = 0; i < n; i += 1) {
    if (!m.ink[i]) continue;
    ink += 1; const x = i % m.w; let near = false;
    for (const d of [0, -1, 1, -m.w, m.w, -m.w - 1, -m.w + 1, m.w - 1, m.w + 1]) if (i + d >= 0 && i + d < n && Math.abs(((i + d) % m.w) - x) <= 1 && m.owner[i + d]) near = true;
    if (!near) stray += 1;
  }
  assert.ok(ink > 400 && ink < 0.2 * n, `${ink} ink pixels`); assert.equal(stray, 0, 'no ink away from the animal');
  let hidden = 0; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) hidden += m.ink[at(68.5, 138) + dy * m.w + dx];
  assert.equal(hidden, 0, 'the far leg\'s top edge is hidden behind the body');
  const head = m.parts[CRITTER.parts.findIndex((p) => p.id === 'head')]; const body = m.parts[CRITTER.parts.findIndex((p) => p.id === 'body')];
  let smile = 0; let onBody = 0; for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { smile += head.ink[at(173, 106.5) + dy * m.w + dx]; onBody += body.ink[at(173, 106.5) + dy * m.w + dx]; }
  assert.ok(smile >= 2, 'the smile rides on the head, so it moves with it'); assert.equal(onBody, 0);
  assert.equal(m.eyes.length, 1); assert.equal(m.owner[Math.floor(m.eyes[0][1]) * m.w + Math.floor(m.eyes[0][0])], CRITTER.parts.findIndex((p) => p.id === 'head') + 1);
  assert.ok(Math.abs(m.feet - (190 - m.y) * m.s) < 1e-9 && m.feet <= m.h);
  assert.equal(partMasks({ ...CRITTER, feet: undefined }).feet, null);
});

test('partMasks gives each part where it shows and its whole shape, and its lines and fills go with it', () => {
  const m = partMasks(INKED); const n = m.w * m.h; const at = (X, Y) => Math.floor((Y - m.y) * m.s) * m.w + Math.floor((X - m.x) * m.s);
  const of = (id) => m.parts[INKED.parts.findIndex((p) => p.id === id)];
  for (const [k, p] of m.parts.entries()) {
    let hidden = 0;
    for (let i = 0; i < n; i += 1) { assert.equal(p.show[i], m.owner[i] === k + 1 ? 1 : 0); if (p.show[i]) assert.equal(p.fill[i], 1); if (p.fill[i] && !p.show[i]) hidden += 1; }
    assert.equal(hidden > 0, ['tail', 'leg-bf', 'leg-ff', 'body'].includes(p.id), `${p.id}: ${hidden} pixels under a part in front`);
  }
  // the far leg's top edge is its own ink though the body hides it; the picture's ink has only what shows
  const leg = of('leg-bf'); let own = 0; let seen = 0;
  for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { own += leg.ink[at(68.5, 138) + dy * m.w + dx]; seen += m.ink[at(68.5, 138) + dy * m.w + dx]; }
  assert.ok(own >= 2); assert.equal(seen, 0);
  // fills are ink on their part: the tail tip, the nose (also where it sticks out of the head), the eye round its shine
  assert.equal(of('tail').ink[at(34, 112)], 1); assert.equal(m.ink[at(34, 112)], 1); assert.equal(of('body').ink[at(34, 112)], 0);
  assert.equal(of('head').ink[at(181, 97)], 1); assert.equal(of('head').ink[at(183.2, 97)], 1); assert.equal(m.owner[at(183.2, 97)], 0);
  assert.equal(of('head').ink[at(152, 91)], 1); assert.equal(of('head').ink[at(152, 86)], 0, 'the shine stays open');
  for (const p of m.parts) if (p.id !== 'head') assert.equal(p.ink[at(152, 91)], 0);
  // a body guide is no ink at all: grey hints are for the paper
  assert.equal(m.ink[at(113.5, 110)], 0);
  // the eye's lid: the whole solid shape the eye point lies in, shine and all
  const eyed = { ...INKED, eyes: [[152, 88]] }; const e = partMasks(eyed); const lid = [...e.lids[0]];
  assert.equal(e.lids.length, 1); assert.ok(lid.length >= 30 && lid.length <= 50, `${lid.length} pixels of eye`);
  assert.ok(lid.includes(at(152, 91)) && lid.includes(at(152, 86)) && !lid.includes(at(181, 97)));
  assert.deepEqual([...partMasks(CRITTER).lids[0]].length, 9, 'an eye drawn as a ring shuts the three by three pixels round it');
  // a home has no pivots: the masks still cut it
  const home = structuredClone(INKED); home.kind = 'home'; for (const p of home.parts) delete p.pivot; delete home.eyes; delete home.feet;
  const hm = partMasks(home); assert.ok(hm.parts.every((p) => p.pivot === null)); assert.deepEqual(hm.eyes, []); assert.equal(hm.feet, null); assert.deepEqual(hm.owner, m.owner);
  // a fill too small for a sprite pixel still leaves one
  const speck = partMasks({ ...INKED, fills: [{ d: oval(60, 112, 0.3, 0.3), on: 'tail' }] });
  assert.equal(speck.parts[0].ink[Math.floor((112 - speck.y) * speck.s) * speck.w + Math.floor((60 - speck.x) * speck.s)], 1);
});

// ---------- the color test sheet ----------

test('PATCHES is six rows of seven boxes inside the art area, read like any other page', () => {
  assert.equal(PATCHES.patches.length, 42); assert.equal(new Set(PATCHES.patches.map((p) => p.id)).size, 42);
  assert.deepEqual([...new Set(PATCHES.patches.map((p) => p.medium))], ['pencil', 'crayon', 'marker', 'paper']);
  assert.equal(PATCHES.patches.filter((p) => p.hue === 'yellow').length, 6);
  assert.equal(stripNumber(stripBits(PATCHES.n)), PATCHES.n);
  for (const [i, p] of PATCHES.patches.entries()) {
    assert.ok(p.x >= ART.x && p.y >= ART.y && p.x + p.w <= ART.x + ART.w + 1e-9 && p.y + p.h <= ART.y + ART.h + 1e-9, `${p.id} is inside the art area`);
    assert.ok(p.w >= 14 && p.h >= 14, 'big enough to color and to read');
    for (const q of PATCHES.patches.slice(i + 1)) assert.ok(p.x + p.w + 2 <= q.x || q.x + q.w + 2 <= p.x || p.y + p.h + 2 <= q.y || q.y + q.h + 2 <= p.y, `${p.id} and ${q.id} keep apart`);
  }
  const s = 2; const r = rasterSheet(PATCHES, s);
  PATCHES.patches.forEach((p, i) => assert.equal(r.box[Math.floor((p.y + p.h / 2) * s) * r.w + Math.floor((p.x + p.w / 2) * s)], 10 + i));
  const svg = pageSvg(PATCHES);
  assert.ok(svg.includes('>Color test<') && svg.includes('>press softly<') && svg.includes('>yellow<') && !svg.includes('named:') && !svg.includes('>Page '));
});
