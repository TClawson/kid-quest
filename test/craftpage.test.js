// The printed coloring sheet as data (js/craftpage.js): where things sit, the page number
// strip, the SVG for the printer, the pixel maps for the scanner, the rules for page authors
// and the sprite-size part masks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { SHEET, ART, FRAME, MOD, MARKERS, STRIP, BOXES, WORK, SPRITE, PATCHES, stripBits, stripNumber, boxesFor, sheetItems, pageSvg, textBox, rasterSheet, checkTemplate, spriteFrame, partMasks } from '../js/craftpage.js';
import { CRITTER } from './helpers/fakephoto.js';

const BARE = { id: 'bare', n: 5, name: 'Nothing yet', kind: 'animal', fact: 'An empty page.', parts: [], lines: [], guides: [] };
const LONG = { kid: 'Maximilian', set: 'Oak Hollow friends', of: 12 };
const rectPath = (x, y, w, h) => `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`;
const vary = (fn) => { const t = structuredClone(CRITTER); fn(t); return checkTemplate(t); };
const part = (t, id) => t.parts.find((p) => p.id === id);
const says = (list, re) => assert.ok(list.some((s) => re.test(s)), `expected ${re} in ${JSON.stringify(list)}`);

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

test('every page in js/craftpages.js keeps the rules, and no two share a number or an id', async (t) => {
  if (!existsSync(new URL('../js/craftpages.js', import.meta.url))) { t.skip('js/craftpages.js is not here yet'); return; }
  const { PAGES } = await import('../js/craftpages.js');
  assert.ok(Array.isArray(PAGES) && PAGES.length > 0);
  for (const p of PAGES) {
    assert.deepEqual(checkTemplate(p), [], `${p.id} keeps the rules`);
    assert.ok(pageSvg(p, LONG).includes(`>${p.name}<`));
    const m = partMasks(p);
    for (const [k, q] of m.parts.entries()) assert.ok(m.owner.includes(k + 1), `${p.id}: part ${q.id} shows at sprite size`);
  }
  assert.equal(new Set(PAGES.map((p) => p.n)).size, PAGES.length); assert.equal(new Set(PAGES.map((p) => p.id)).size, PAGES.length);
  assert.ok(!PAGES.some((p) => p.n === PATCHES.n));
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
