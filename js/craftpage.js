// Craft page: the printed coloring sheet as data. Where the five camera markers, the page
// number strip, the picture frame, the name and snack boxes and the words sit on a Letter
// sheet (millimetres, origin at the top-left corner, y down), and one list of shapes that is
// turned into SVG for the printer (pageSvg) and into pixel maps for the scanner and the tests
// (rasterSheet), so what prints and what the scan expects cannot drift apart. Also the rules
// a page template must keep (checkTemplate), the sprite-size masks that cut an animal into
// its parts (partMasks), and PATCHES: a sheet of boxes to color with pencil, crayon and
// marker, which the scan reads back as numbers. A template is
// { id, n, name, kind, fact, moves, parts: [{ id, role, z, d, pivot }], lines: [{ d, w, on }],
//   fills: [{ d, on }], guides: [{ d, w, on }], eyes, feet }, every shape inside ART. Parts are
// complete closed shapes that overlap and are drawn back to front by z; a line, fill or guide
// belongs to the part its `on` names (js/craftpages.js describes the format in full). A fine page
// (fine: true), for older kids with pencils and thin markers, also has cells: [{ d, w, on }], thin
// black lines that cut its parts into many small spaces. They print, and the scan reads each
// space's own color, but the living picture is drawn without them: only the colors show. No DOM.
import { flattenPath, fillPolys, strokePolys, drawLine, pointInPoly, polyBox, segDist, distTo } from './pathkit.js';

export const SHEET = { w: 215.9, h: 279.4, margin: 12.7 };
/** Where an animal or a home is drawn. Everything else on the sheet stays out of it. */
export const ART = { x: 22, y: 44, w: 172, h: 162 };
/** A printed frame round the art: it looks like a picture frame, and its long lines let the scan line the page up. */
export const FRAME = { x: 20, y: 42, w: 176, h: 166, r: 3, line: 0.8 };
/** One square of a camera marker. A marker is 7 across: dark, light, dark as 1:1:3:1:1, the pattern in the corners of a QR code. */
export const MOD = 2.5;
const M0 = SHEET.margin + 3.5 * MOD;
/**
 * Marker centres. Four in the corners; the fifth sits low in the middle, well off the lines
 * through any two others, so any four of the five still pin the page down, and it tells top
 * from bottom.
 */
export const MARKERS = [
  { id: 'tl', x: M0, y: M0 }, { id: 'tr', x: SHEET.w - M0, y: M0 },
  { id: 'br', x: SHEET.w - M0, y: SHEET.h - M0 }, { id: 'bl', x: M0, y: SHEET.h - M0 },
  { id: 'mid', x: SHEET.w / 2, y: 222 },
];
/** The page number strip along the top edge: 16 cells, a dark one at each end, 10 bits of number and 4 check bits between. */
export const STRIP = { x: SHEET.w / 2 - 40, y: SHEET.margin, cell: 5, cells: 16 };
/** The boxes a kid writes and draws in: [x, y, w, h]. */
export const BOXES = { name: [16, 222, 76, 19], snack: [148, 214, 32, 32] };
/** The flattened working picture the scan makes of a whole sheet. */
export const WORK = { s: 600 / SHEET.w, w: 600, h: 776 };
/** The long side of an animal's sprite, the game's ink and the warm white of uncolored paper. */
export const SPRITE = 128;
export const INK = '#1b1430';
export const PAPER = '#f6efe0';
export const LINE = { part: 1.4, line: 1.0, guide: 0.5, box: 0.8, fine: 1.2, cell: 0.7 };

// ---------- the page number strip ----------

const crc4 = (n) => { let r = n << 4; for (let b = 13; b >= 4; b -= 1) if (r & (1 << b)) r ^= 0x13 << (b - 4); return r & 15; };
/** The strip's 16 cells for a page number (1 is dark). The check bits catch any one or two cells read wrong, and a blank or all-dark strip never passes. */
export function stripBits(n) {
  if (!Number.isInteger(n) || n < 0 || n > 1023) throw new Error(`page number ${n} does not fit the strip`);
  const word = (n << 4) | (crc4(n) ^ 5); const bits = [1];
  for (let b = 13; b >= 0; b -= 1) bits.push((word >> b) & 1);
  bits.push(1);
  return bits;
}
/** The page number in 16 cells read off a strip, or null when the check fails. */
export function stripNumber(bits) {
  if (bits.length !== 16 || !bits[0] || !bits[15]) return null;
  let word = 0;
  for (let i = 1; i < 15; i += 1) word = (word << 1) | (bits[i] ? 1 : 0);
  return (crc4(word >> 4) ^ 5) === (word & 15) ? word >> 4 : null;
}

// ---------- the calibration sheet ----------

const MEDIA = [['pencil', 'soft', 'Colored pencil', 'press softly'], ['pencil', 'hard', 'Colored pencil', 'press hard'], ['crayon', 'soft', 'Crayon', 'press softly'], ['crayon', 'hard', 'Crayon', 'press hard'], ['marker', '', 'Marker', ''], ['paper', '', 'Leave these', 'white']];
const HUES = ['red', 'orange', 'yellow', 'green', 'blue', 'brown', 'black'];
const PATCH = { x: 58, y: 56, dx: (ART.x + ART.w - 58) / 7, dy: 25, w: 16.4, h: 21 };
/** The patches sheet: six rows of seven boxes. Scanned like any page; the scan answers with each box's color as numbers. */
export const PATCHES = {
  id: 'patches', n: 1000, name: 'Color test', kind: 'patches', fact: 'Color each box the way its row says. Fill the whole box.', parts: [], lines: [], guides: [],
  patches: MEDIA.flatMap(([medium, press], r) => HUES.map((hue, c) => ({ id: `${medium}${press ? `-${press}` : ''}-${hue}`, medium, press, hue, x: PATCH.x + c * PATCH.dx, y: PATCH.y + r * PATCH.dy, w: PATCH.w, h: PATCH.h }))),
};

// ---------- the sheet as a list of shapes ----------

const f3 = (v) => +v.toFixed(3);
const rect = (x, y, w, h) => `M ${f3(x)} ${f3(y)} L ${f3(x + w)} ${f3(y)} L ${f3(x + w)} ${f3(y + h)} L ${f3(x)} ${f3(y + h)} Z`;
const roundRect = (x, y, w, h, r) => `M ${x + r} ${y} L ${x + w - r} ${y} Q ${x + w} ${y} ${x + w} ${y + r} L ${x + w} ${y + h - r} Q ${x + w} ${y + h} ${x + w - r} ${y + h} L ${x + r} ${y + h} Q ${x} ${y + h} ${x} ${y + h - r} L ${x} ${y + r} Q ${x} ${y} ${x + r} ${y} Z`;

/** The parts' indexes back to front: by z, and in list order where z is the same. */
export const zOrder = (t) => t.parts.map((p, i) => i).sort((a, b) => t.parts[a].z - t.parts[b].z || a - b);
/** The lines, fills, guides or cells of `list` that sit on part p. */
const onPart = (list, p) => (list || []).filter((q) => q.on === p.id);

/** The boxes a page has: an animal gets a name tag and a snack, a home a name, the patches sheet none. */
export const boxesFor = (t) => (t.kind === 'animal' ? BOXES : t.kind === 'home' ? { name: BOXES.name } : {});

/**
 * Everything printed on a page, in painting order. A shape is { d, fill, stroke, w } with
 * fill 0 white or 1 black and stroke 1 black or 2 grey (`part` and `box` say what its inside
 * is); words are { text, x, y, size, anchor, bold, italic }. The parts come back to front,
 * each as its white shape with a black edge and then the guides, cells, lines and fills that sit on
 * it, so whatever a part in front covers is painted over. opts: { kid, set, of } are the
 * kid's first name, the set's name and how many pages the set has.
 */
export function sheetItems(t, opts = {}) {
  const it = [];
  const text = (s, x, y, size, o) => { if (s) it.push({ text: String(s), x, y, size, anchor: 'start', ...o }); };
  for (const m of MARKERS) for (const [k, n] of [[1, 7], [0, 5], [1, 3]]) it.push({ d: rect(m.x - (n * MOD) / 2, m.y - (n * MOD) / 2, n * MOD, n * MOD), fill: k });
  const bits = stripBits(t.n);
  for (let i = 0; i < bits.length; i += 1) {   // neighbors that are both dark print as one bar
    if (!bits[i]) continue;
    let j = i; while (bits[j + 1]) j += 1;
    it.push({ d: rect(STRIP.x + i * STRIP.cell, STRIP.y, (j - i + 1) * STRIP.cell, STRIP.cell), fill: 1 });
    i = j;
  }
  const mid = SHEET.w / 2; const edge = SHEET.margin;
  text(t.name, mid, 30, 10, { anchor: 'middle', bold: true });
  text(t.fact, mid, 37, 3.8, { anchor: 'middle', italic: true });
  text(opts.set, edge, 38.5, 3.6);
  if (t.kind !== 'patches') text(opts.of ? `${t.n} of ${opts.of}` : `Page ${t.n}`, SHEET.w - edge, 38.5, 3.6, { anchor: 'end' });
  it.push({ d: roundRect(FRAME.x, FRAME.y, FRAME.w, FRAME.h, FRAME.r), stroke: 1, w: FRAME.line });
  for (const i of zOrder(t)) {   // back to front: a part's paper fill hides what is under it, then its own marks go on it
    const p = t.parts[i];
    it.push({ d: p.d, fill: 0, stroke: 1, w: t.fine ? LINE.fine : LINE.part, part: i });
    for (const g of onPart(t.guides, p)) it.push({ d: g.d, stroke: 2, w: g.w || LINE.guide });
    for (const c of onPart(t.cells, p)) it.push({ d: c.d, stroke: 1, w: c.w || LINE.cell });
    for (const l of onPart(t.lines, p)) it.push({ d: l.d, stroke: 1, w: l.w || LINE.line });
    for (const f of onPart(t.fills, p)) it.push({ d: f.d, fill: 1 });
  }
  (t.patches || []).forEach((p, i) => it.push({ d: rect(p.x, p.y, p.w, p.h), fill: 0, stroke: 1, w: 0.6, box: 10 + i }));
  if (t.patches) {
    HUES.forEach((h, c) => text(h, PATCH.x + c * PATCH.dx + PATCH.w / 2, 51.5, 3.6, { anchor: 'middle' }));
    MEDIA.forEach((m, r) => { text(m[2], ART.x, PATCH.y + r * PATCH.dy + 9, 3.6, { bold: true }); text(m[3], ART.x, PATCH.y + r * PATCH.dy + 14, 3.6); });
  }
  const box = boxesFor(t); const mine = opts.kid ? `${opts.kid}'s` : 'My'; const low = String(t.name).toLowerCase();
  if (box.name) {
    it.push({ d: rect(...box.name), fill: 0, stroke: 1, w: LINE.box, box: 1 });
    text(`${mine} ${low} is ${t.kind === 'home' ? 'called' : 'named'}:`, box.name[0], box.name[1] - 2.5, 3.8);
  }
  if (box.snack) {
    it.push({ d: rect(...box.snack), fill: 0, stroke: 1, w: LINE.box, box: 2 });
    ['Draw its', 'favorite', 'snack'].forEach((s, i) => text(s, box.snack[0] - 2.5, 226 + i * 5.5, 4, { anchor: 'end' }));
  }
  text(t.kind === 'patches' ? 'Use the pencils, crayons and markers you color with most.' : 'Color inside the shapes. Draw extras in the boxes.', mid, 255.5, 3.6, { anchor: 'middle' });
  text('Keep the black squares clean.', mid, 261, 3.6, { anchor: 'middle' });
  return it;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const GREY = '#a6a6a6';

/** The printable sheet as SVG text, sized in millimetres for a Letter page with no margins. opts as sheetItems. */
export function pageSvg(t, opts = {}) {
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" class="cr-sheet" viewBox="0 0 ${SHEET.w} ${SHEET.h}" width="${SHEET.w}mm" height="${SHEET.h}mm" font-family="Helvetica, Arial, sans-serif" stroke-linejoin="round" stroke-linecap="round">`, '<rect width="100%" height="100%" fill="#fff"/>'];
  for (const it of sheetItems(t, opts)) {
    if (it.text !== undefined) out.push(`<text x="${f3(it.x)}" y="${f3(it.y)}" font-size="${it.size}" text-anchor="${it.anchor}"${it.bold ? ' font-weight="bold"' : ''}${it.italic ? ' font-style="italic"' : ''}>${esc(it.text)}</text>`);
    else out.push(`<path d="${esc(it.d)}" fill="${it.fill === 1 ? '#000' : it.fill === 0 ? '#fff' : 'none'}"${it.stroke ? ` stroke="${it.stroke === 1 ? '#000' : GREY}" stroke-width="${it.w}"` : ''}/>`);
  }
  out.push('</svg>');
  return out.join('\n');
}

/** Roughly where words land: [x0, y0, x1, y1]. The pixel maps only need to know to keep off them. */
export function textBox(it) {
  const w = it.text.length * it.size * (it.bold ? 0.58 : 0.52); const x0 = it.anchor === 'middle' ? it.x - w / 2 : it.anchor === 'end' ? it.x - w : it.x;
  return [x0, it.y - it.size * 0.78, x0 + w, it.y + it.size * 0.24];
}

/**
 * The same sheet as pixel maps at s pixels a millimetre: ink (1 black print, 2 grey guide,
 * 3 somewhere under words), part (1 + the index of the top part there, 0 for none) and box
 * (1 the name box, 2 the snack box, 10 + i a patch). No smoothing: a pixel is in or out.
 */
export function rasterSheet(t, s, opts = {}) {
  const w = Math.round(SHEET.w * s); const h = Math.round(SHEET.h * s); const n = w * h; const tf = { s, x: 0, y: 0 };
  const ink = new Uint8Array(n); const part = new Uint8Array(n); const box = new Uint8Array(n);
  for (const it of sheetItems(t, opts)) {
    if (it.text !== undefined) {
      const b = textBox(it);
      for (let y = Math.max(0, Math.floor(b[1] * s)); y < Math.min(h, Math.ceil(b[3] * s)); y += 1) for (let x = Math.max(0, Math.floor(b[0] * s)); x < Math.min(w, Math.ceil(b[2] * s)); x += 1) if (!ink[y * w + x]) ink[y * w + x] = 3;
      continue;
    }
    const subs = flattenPath(it.d, 0.15 / s);
    if (it.fill !== undefined) fillPolys(ink, w, h, subs, it.fill, tf);
    if (it.part !== undefined) fillPolys(part, w, h, subs, it.part + 1, tf);
    if (it.box !== undefined) fillPolys(box, w, h, subs, it.box, tf);
    if (it.stroke) strokePolys(ink, w, h, subs, it.w, it.stroke, tf);
  }
  return { w, h, s, ink, part, box };
}

/**
 * The spaces of a rastered sheet (rasterSheet): each run of white joined side to side inside one part, shut in by
 * the printed lines. { of, n, part, area }: of says for each pixel which space it is in (1 and up; 0 on
 * a line and outside the picture), n how many there are, part and area each space's part (1 + its
 * index) and size in square millimetres (index 0 unused).
 */
export function spacesOf({ w, h, s, ink, part: top }) {
  const of = new Uint16Array(w * h); const part = [0]; const area = [0]; const stack = [];
  for (let i = 0; i < of.length; i += 1) {
    if (!top[i] || ink[i] === 1 || of[i]) continue;
    const id = part.length; const p = top[i]; let count = 0; of[i] = id; stack.push(i);
    while (stack.length) {
      const j = stack.pop(); const x = j % w; count += 1;
      for (const q of [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) if (q >= 0 && q < of.length && !of[q] && top[q] === p && ink[q] !== 1) { of[q] = id; stack.push(q); }
    }
    part.push(p); area.push(count / (s * s));
  }
  return { of, n: part.length - 1, part, area };
}

// ---------- rules for page authors ----------

const RULE = { s: 2, tip: 3, show: 80, line: 1, fill: 3, fillArea: 150, fillShare: 0.2, door: 30 };
/** On a fine page, for pencils and thin markers: a part may be narrower and show less, and its spaces may be small (square mm), but few of them tiny. */
const FINE = { ...RULE, tip: 1.5, show: 40, space: 6, speck: 1.5, few: 0.1 };
/** The ways an animal can move, and the kinds of page with parts to color. */
export const MOVES = ['walk', 'hop', 'perch', 'swim'];
export const KINDS = ['animal', 'home'];

// How many of the pixels of src that hold v, inside the box x0..x1, y0..y1, a 6 mm crayon tip can reach: what is
// left after shaving 3 mm off the shape's edge (tip: half the tip's width) and growing it back. Also gives how many
// pixels the shape has.
function reach(src, w, x0, y0, x1, y1, v, tip) {
  const r = tip * RULE.s; const mw = x1 - x0 + 4; const mh = y1 - y0 + 4; const m = new Uint8Array(mw * mh); let all = 0;
  for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) if (src[y * w + x] === v) { m[(y - y0 + 2) * mw + x - x0 + 2] = 1; all += 1; }
  const deep = distTo(m, mw, mh, false); const core = new Uint8Array(mw * mh); let any = false;
  for (let i = 0; i < m.length; i += 1) if (m[i] && deep[i] >= r) { core[i] = 1; any = true; }
  if (!any) return { all, kept: 0 };
  const near = distTo(core, mw, mh); let kept = 0;
  for (let i = 0; i < m.length; i += 1) if (m[i] && near[i] <= r + 0.5) kept += 1;
  return { all, kept };
}
// How far (mm) the polylines stray outside a polygon: 0 when every point of them is inside it.
function strays(subs, pts) {
  let worst = 0; const n = pts.length >> 1;
  const off = (x, y) => {
    if (pointInPoly(pts, x, y)) return;
    let d = Infinity;
    for (let i = 0, j = n - 1; i < n; j = i, i += 1) d = Math.min(d, segDist(x, y, pts[2 * j], pts[2 * j + 1], pts[2 * i], pts[2 * i + 1]));
    if (d > worst) worst = d;
  };
  for (const { pts: q, closed } of subs) {
    const k = q.length >> 1;
    for (let i = 0; i < (closed ? k : k - 1); i += 1) {   // every corner, and along a long straight piece every half millimetre
      const j = (i + 1) % k; const steps = Math.max(1, Math.ceil(Math.hypot(q[2 * j] - q[2 * i], q[2 * j + 1] - q[2 * i + 1]) / 0.5));
      for (let a = 0; a <= steps; a += 1) off(q[2 * i] + ((q[2 * j] - q[2 * i]) * a) / steps, q[2 * i + 1] + ((q[2 * j + 1] - q[2 * i + 1]) * a) / steps);
    }
  }
  return worst;
}

/**
 * What is wrong with a page template, as a list of plain sentences (empty when it is fine).
 * A page is an animal (which moves by walk, hop, perch or swim) or a home. Parts are single closed
 * shapes inside the art area that may overlap; at least 70% of a part is wide enough for a
 * 6 mm crayon tip (so an ear may end in a point), and where no part in front covers it, it
 * keeps at least 80 square millimetres a crayon can reach. An animal's parts have a pivot
 * inside them. Every line, fill and guide names its part with `on` and stays inside the art
 * area and on its part: lines and guides to within 1 mm, a fill to within 3 mm (a nose may
 * stick out). A fill is at most 150 square millimetres, and a part's fills together cover at
 * most a fifth of it. Eyes are inside the head, and the words fit. No part is asked for by
 * name: a page needs no legs, tail or ears. A home has a door, [x, y, width]: the middle of
 * its doorway's floor inside the art area and a doorway at least 30 mm wide; each of its
 * parts has role 'back' or 'front'. A home may have a perch, [x, y]: a point inside the art area
 * on the top edge of one of its parts (1 mm under it is inside the part), where a bird stands.
 * A fine page (fine: true) is for pencils and thin markers: 3 mm is wide enough, 40 square
 * millimetres of a part must show, and it has cells, thin lines on their part to within 1 mm, that
 * cut it into spaces. A space is 6 square millimetres or more, save for a tenth of them; a
 * speck under 1.5, where two lines meet, does not count as one.
 */
export function checkTemplate(t) {
  const bad = []; const say = (s) => bad.push(s);
  if (!t || typeof t.id !== 'string' || !t.id) return ['the page has no id'];
  if (!Number.isInteger(t.n) || t.n < 1 || t.n > 1023 || (t.n === PATCHES.n && t !== PATCHES)) say(`n: ${t.n} is not a free page number from 1 to 1023`);
  if (typeof t.name !== 'string' || !t.name || t.name.length > 22) say('name: needs 1 to 22 letters to fit the title');
  if (t.fact && String(t.fact).length > 64) say('fact: longer than 64 letters, it will not fit on one line');
  if (!Array.isArray(t.parts) || !t.parts.length) return [...bad, 'the page has no parts'];
  if (!KINDS.includes(t.kind)) say(`kind: "${t.kind}" is not ${KINDS.join(' or ')}`);
  const animal = t.kind === 'animal';
  if (animal && !MOVES.includes(t.moves)) say(`moves: "${t.moves}" is not ${MOVES.join(', ').replace(/, (\w+)$/, ' or $1')}`);
  const x1 = ART.x + ART.w; const y1 = ART.y + ART.h; const eps = 1e-6;
  const home = t.kind === 'home';
  if (home) {
    const d = t.door; const ok = Array.isArray(d) && d.length === 3 && d.every(Number.isFinite);
    if (!ok || d[0] < ART.x || d[0] > x1 || d[1] < ART.y || d[1] > y1) say("door: a home needs [x, y, width], the middle of its doorway's floor inside the art area");
    else if (d[2] < RULE.door) say(`door: the doorway is ${d[2]} mm wide, an animal needs ${RULE.door} or more`);
  }
  if (t.perch !== undefined) {
    const q = t.perch; const ok = home && Array.isArray(q) && q.length === 2 && q.every(Number.isFinite);
    const on = ok && t.parts.some((p) => { try { return pointInPoly(flattenPath(p.d)[0].pts, q[0], q[1] + 1); } catch { return false; } });
    if (!ok || q[0] < ART.x || q[0] > x1 || q[1] < ART.y || q[1] > y1) say('perch: a home may have [x, y], a point inside the art area where a bird stands');
    else if (!on) say('perch: a bird there stands on nothing: put it on the top edge of a part');
  }
  const inArt = (subs) => subs.every(({ pts }) => pts.every((v, i) => (i & 1 ? v >= ART.y - eps && v <= y1 + eps : v >= ART.x - eps && v <= x1 + eps)));
  // the art area as pixels: which part is on top where, to see what stays in view
  const rule = t.fine ? FINE : RULE; const { s } = rule; const w = Math.ceil(ART.w * s); const h = Math.ceil(ART.h * s); const tf = { s, x: ART.x, y: ART.y };
  const top = new Uint8Array(w * h); const one = new Uint8Array(w * h);
  const count = (m) => { let c = 0; for (let i = 0; i < m.length; i += 1) c += m[i]; return c; };
  const box = (pts) => { const b = polyBox([{ pts }]); return [Math.max(0, Math.floor((b[0] - ART.x) * s)), Math.max(0, Math.floor((b[1] - ART.y) * s)), Math.min(w, Math.ceil((b[2] - ART.x) * s)), Math.min(h, Math.ceil((b[3] - ART.y) * s))]; };
  const ids = new Map(); const shapes = []; const areas = [];
  t.parts.forEach((p, i) => {
    const who = `part "${p.id ?? i}"`; shapes.push(null); areas.push(0);
    if (typeof p.id !== 'string' || !p.id || ids.has(p.id)) say(`${who}: needs an id of its own`); else ids.set(p.id, i);
    if (typeof p.role !== 'string' || !p.role) say(`${who}: has no role`);
    else if (home && p.role !== 'back' && p.role !== 'front') say(`${who}: a home's part has role 'back' or 'front', not "${p.role}"`);
    if (!Number.isFinite(p.z)) say(`${who}: z must be a number`);
    let subs;
    try { subs = flattenPath(p.d); } catch (e) { say(`${who}: ${e.message}`); return; }
    if (subs.length !== 1 || !subs[0].closed || subs[0].pts.length < 6) { say(`${who}: must be one closed shape`); return; }
    const { pts } = subs[0]; shapes[i] = pts;
    if (!inArt(subs)) say(`${who}: leaves the art area`);
    if (p.pivot !== undefined || animal) { if (!Array.isArray(p.pivot) || !pointInPoly(pts, p.pivot[0], p.pivot[1])) say(`${who}: its pivot is not inside it`); }
    one.fill(0); fillPolys(one, w, h, subs, 1, tf); const whole = reach(one, w, ...box(pts), 1, rule.tip); areas[i] = whole.all / (s * s);
    const share = whole.all ? whole.kept / whole.all : 0;
    if (share < 0.7) say(`${who}: thinner than ${2 * rule.tip} mm (${share ? `only ${Math.round(share * 100)}% of it is wide enough for a crayon` : 'a crayon tip fits nowhere'})`);
  });
  for (const i of zOrder(t)) if (shapes[i] && Number.isFinite(t.parts[i].z)) fillPolys(top, w, h, [{ pts: shapes[i] }], i + 1, tf);
  shapes.forEach((pts, i) => {
    if (!pts || !inArt([{ pts }])) return;
    const open = reach(top, w, ...box(pts), i + 1, rule.tip).kept / (s * s);
    if (open < rule.show) say(`part "${t.parts[i].id}": too little of it shows to color (${Math.round(open)} of ${rule.show} square millimetres a crayon can reach)`);
  });
  const inked = new Map();   // how much of each part its fills cover
  for (const [key, list] of [['line', t.lines || []], ['fill', t.fills || []], ['guide', t.guides || []], ['cell', t.cells || []]]) {
    list.forEach((l, i) => {
      const who = `${key} ${i}`; const at = ids.get(l.on);
      if (at === undefined) say(`${who}: "on" must name the part it sits on${l.on === undefined ? '' : ` ("${l.on}" is no part)`}`);
      if (key !== 'fill' && !(l.w > 0) && !(key === 'cell' && l.w === undefined)) say(`${who}: has no width`);
      let subs;
      try { subs = flattenPath(l.d); } catch (e) { say(`${who}: ${e.message}`); return; }
      if (!subs.length) { say(`${who}: is empty`); return; }
      if (!inArt(subs)) { say(`${who}: leaves the art area`); return; }
      if (key === 'fill') {
        if (subs.some((q) => !q.closed || q.pts.length < 6)) { say(`${who}: must be made of closed shapes`); return; }
        const f = 4; const b = polyBox(subs); const fw = Math.ceil((b[2] - b[0] + 2) * f); const fh = Math.ceil((b[3] - b[1] + 2) * f); const m = new Uint8Array(fw * fh);
        fillPolys(m, fw, fh, subs, 1, { s: f, x: b[0] - 1, y: b[1] - 1 }); const area = count(m) / (f * f);
        if (area > RULE.fillArea) say(`${who}: is too big for solid black (${Math.round(area)} of at most ${RULE.fillArea} square millimetres)`);
        if (at !== undefined) inked.set(at, (inked.get(at) || 0) + area);
      }
      if (at === undefined || !shapes[at]) return;
      const off = strays(subs, shapes[at]); const most = key === 'fill' ? RULE.fill : RULE.line;
      if (off > most) say(`${who}: leaves its part "${l.on}" by ${off.toFixed(1)} mm (at most ${most})`);
    });
  }
  for (const [at, area] of inked) if (areas[at] && area > RULE.fillShare * areas[at]) say(`part "${t.parts[at].id}": its fills cover ${Math.round((100 * area) / areas[at])}% of it, more than a fifth`);
  if (t.cells?.length && !t.fine) say('cells: only a fine page (fine: true) has them');
  if (t.fine && !bad.length) {
    const { n, area } = spacesOf(rasterSheet(t, 5)); const real = area.slice(1).filter((a) => a >= rule.speck); const small = real.filter((a) => a < rule.space).length;
    if (small > rule.few * real.length) say(`cells: ${small} of its ${n} spaces are under ${rule.space} square millimetres, too small to color`);
  }
  const heads = shapes.filter((pts, i) => pts && t.parts[i].role === 'head');
  (t.eyes || []).forEach((e, i) => { if (!heads.some((pts) => pointInPoly(pts, e[0], e[1]))) say(`eye ${i}: is not inside the head`); });
  if (t.feet !== undefined && !(t.feet >= ART.y && t.feet <= y1)) say('feet: is not a height inside the art area');
  return bad;
}

// ---------- the picture at sprite size ----------

/**
 * Where the sprite sits on the page: its corner (x, y) in millimetres, s pixels a millimetre, and its
 * size. The picture's long side comes out at `long` pixels: SPRITE as it is scanned and kept, fewer
 * for a smaller puppet cut from the same page.
 */
export function spriteFrame(t, long = SPRITE) {
  const b = polyBox([...t.parts, ...(t.lines || []), ...(t.fills || [])].flatMap((p) => flattenPath(p.d, 0.1)));
  const pad = 1.2; const bw = b[2] - b[0] + 2 * pad; const bh = b[3] - b[1] + 2 * pad; const s = long / Math.max(bw, bh);
  return { x: b[0] - pad, y: b[1] - pad, s, w: Math.min(long, Math.ceil(bw * s)), h: Math.min(long, Math.ceil(bh * s)) };
}

const MASKS = new WeakMap();
/**
 * The template cut at sprite size, which is how a stored picture is taken apart again:
 * { x, y, s, w, h, owner, ink, parts, eyes, lids, feet, door, perch }. owner[i] is 1 + the index of the
 * top part at pixel i (0 outside the picture), ink marks the outline that shows while nothing
 * moves. Each of parts (in template order) has { id, role, z, fill, show, ink, pivot }: fill
 * is every pixel of the part's whole shape, also where a part in front hides it; show only
 * where it is the top part; ink is its whole edge plus the lines and fills that sit on it,
 * hidden or not; pivot is in sprite pixels (null without one). eyes and feet are in sprite
 * pixels too, and so are a home's door [x, y, width] and perch [x, y]; lids[i] lists the pixels of the solid
 * shape eye i is drawn with (those round the eye when it has none), for shutting it.
 * long: the sprite's long side (spriteFrame), for the same page cut smaller.
 */
export function partMasks(t, long = SPRITE) {
  let sizes = MASKS.get(t); if (!sizes) { sizes = new Map(); MASKS.set(t, sizes); }
  if (sizes.has(long)) return sizes.get(long);
  const f = spriteFrame(t, long); const { w, h } = f; const n = w * h; const tol = 0.2 / f.s;
  const owner = new Uint8Array(n); const ink = new Uint8Array(n);
  const px = (p) => [(p[0] - f.x) * f.s, (p[1] - f.y) * f.s];
  const trace = (buf, subs) => {
    for (const { pts, closed } of subs) {
      const k = pts.length >> 1;
      for (let i = 0; i < (closed ? k : k - 1); i += 1) { const j = (i + 1) % k; drawLine(buf, w, h, (pts[2 * i] - f.x) * f.s - 0.5, (pts[2 * i + 1] - f.y) * f.s - 0.5, (pts[2 * j] - f.x) * f.s - 0.5, (pts[2 * j + 1] - f.y) * f.s - 0.5, 1); }
    }
  };
  const parts = t.parts.map((p) => ({ id: p.id, role: p.role, z: p.z, fill: new Uint8Array(n), show: new Uint8Array(n), ink: new Uint8Array(n), pivot: p.pivot ? px(p.pivot) : null }));
  const eyes = (t.eyes || []).map(px); const lids = eyes.map(() => null);
  for (const i of zOrder(t)) {   // back to front: a part in front hides the edges, lines and fills behind it
    const p = t.parts[i]; const P = parts[i];
    const subs = flattenPath(p.d, tol);
    fillPolys(P.fill, w, h, subs, 1, f); trace(P.ink, subs);
    for (const l of onPart(t.lines, p)) trace(P.ink, flattenPath(l.d, tol));
    for (const q of onPart(t.fills, p)) {
      const shape = flattenPath(q.d, tol); const one = new Uint8Array(n); fillPolys(one, w, h, shape, 1, f);
      const whole = new Uint8Array(n); for (const sub of shape) fillPolys(whole, w, h, [sub], 1, f);   // with any hole cut into it closed
      if (!one.includes(1)) { const b = polyBox(shape); const c = px([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]); const k = Math.floor(c[1]) * w + Math.floor(c[0]); if (k >= 0 && k < n) { one[k] = 1; whole[k] = 1; } }   // too small for a pixel: one pixel all the same
      // cut smaller than it is scanned, a hole too small to read (the shine in an eye, under six pixels) is drawn shut
      let gap = 0; if (long < SPRITE) for (let k = 0; k < n; k += 1) if (whole[k] && !one[k]) gap += 1;
      const solid = gap > 0 && gap < 6 ? whole : one;
      for (let k = 0; k < n; k += 1) if (solid[k]) P.ink[k] = 1;
      eyes.forEach((e, a) => { if (!lids[a] && whole[Math.floor(e[1]) * w + Math.floor(e[0])]) { lids[a] = []; for (let k = 0; k < n; k += 1) if (whole[k]) lids[a].push(k); } });
    }
    for (let k = 0; k < n; k += 1) {   // a pixel of the shape the traced edge left bare on the outside joins the edge
      if (!P.fill[k] || P.ink[k]) continue;
      const x = k % w; const bare = (j) => j < 0 || j >= n || (!P.fill[j] && !P.ink[j]);
      if (x === 0 || x === w - 1 || bare(k - 1) || bare(k + 1) || bare(k - w) || bare(k + w)) P.ink[k] = 2;
    }
    for (let k = 0; k < n; k += 1) { if (P.ink[k]) P.ink[k] = 1; if (P.fill[k]) { owner[k] = i + 1; ink[k] = 0; } if (P.ink[k]) ink[k] = 1; }
  }
  for (let k = 0; k < n; k += 1) if (owner[k]) parts[owner[k] - 1].show[k] = 1;
  eyes.forEach((e, a) => {   // an eye drawn as a small ring or not at all: the pixels round it
    if (lids[a]) return;
    lids[a] = []; const x = Math.floor(e[0]); const y = Math.floor(e[1]);
    for (let v = y - 1; v <= y + 1; v += 1) for (let u = x - 1; u <= x + 1; u += 1) if (u >= 0 && v >= 0 && u < w && v < h) lids[a].push(v * w + u);
  });
  if (t.fine) eyes.forEach((e, a) => {   // a fine page's eye has white round the pupil: the lid is the whole eyeball, the smallest ring drawn round the eye
    let best = null;
    for (const l of t.lines || []) for (const sub of flattenPath(l.d, tol)) {
      if (!sub.closed) continue; const ball = new Uint8Array(n); fillPolys(ball, w, h, [sub], 1, f); if (!ball[Math.floor(e[1]) * w + Math.floor(e[0])]) continue;
      const px1 = []; for (let k = 0; k < n; k += 1) if (ball[k]) px1.push(k); if (!best || px1.length < best.length) best = px1;
    }
    if (best && best.length > lids[a].length) lids[a] = best;
  });
  const door = Array.isArray(t.door) ? [(t.door[0] - f.x) * f.s, (t.door[1] - f.y) * f.s, t.door[2] * f.s] : null;
  const perch = Array.isArray(t.perch) ? px(t.perch) : null;
  const out = { ...f, owner, ink, parts, eyes, lids: lids.map((l) => Int32Array.from(l)), feet: t.feet === undefined ? null : (t.feet - f.y) * f.s, door, perch };
  sizes.set(long, out);
  return out;
}
