// Craft page: the printed coloring sheet as data. Where the five camera markers, the page
// number strip, the picture frame, the name and snack boxes and the words sit on a Letter
// sheet (millimetres, origin at the top-left corner, y down), and one list of shapes that is
// turned into SVG for the printer (pageSvg) and into pixel maps for the scanner and the tests
// (rasterSheet), so what prints and what the scan expects cannot drift apart. Also the rules
// a page template must keep (checkTemplate), the sprite-size masks that cut an animal into
// its parts (partMasks), and PATCHES: a sheet of boxes to color with pencil, crayon and
// marker, which the scan reads back as numbers. A template is
// { id, n, name, kind, fact, parts: [{ id, role, z, d, pivot }], lines: [{ d, w }],
//   guides: [{ d, w }], eyes, feet, size, moves }, every shape inside ART. No DOM.
import { flattenPath, fillPolys, strokePolys, drawLine, pointInPoly, polyBox, distTo } from './pathkit.js';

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
export const LINE = { part: 1.4, line: 1.0, guide: 0.5, box: 0.8 };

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

/** The boxes a page has: an animal gets a name tag and a snack, a home a name, the patches sheet none. */
export const boxesFor = (t) => (t.kind === 'animal' ? BOXES : t.kind === 'home' ? { name: BOXES.name } : {});

/**
 * Everything printed on a page, in painting order. A shape is { d, fill, stroke, w } with
 * fill 0 white or 1 black and stroke 1 black or 2 grey (`part` and `box` say what its inside
 * is); words are { text, x, y, size, anchor, bold, italic }. opts: { kid, set, of } are the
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
  t.parts.map((p, i) => [p, i]).sort((a, b) => a[0].z - b[0].z || a[1] - b[1]).forEach(([p, i]) => it.push({ d: p.d, fill: 0, stroke: 1, w: LINE.part, part: i }));
  for (const l of t.lines || []) it.push({ d: l.d, stroke: 1, w: l.w || LINE.line });
  for (const g of t.guides || []) it.push({ d: g.d, stroke: 2, w: g.w || LINE.guide });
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

// ---------- rules for page authors ----------

// How much of a shape a 6 mm crayon tip can reach: what is left after shaving 3 mm off its edge and growing it back.
function wideShare(pts) {
  const s = 2; const pad = 4; const b = polyBox([{ pts }]); const tf = { s, x: b[0] - pad, y: b[1] - pad };
  const w = Math.ceil((b[2] - b[0] + 2 * pad) * s); const h = Math.ceil((b[3] - b[1] + 2 * pad) * s);
  const m = new Uint8Array(w * h); fillPolys(m, w, h, [{ pts }], 1, tf);
  const deep = distTo(m, w, h, false); const core = new Uint8Array(w * h); let any = false;
  for (let i = 0; i < m.length; i += 1) if (m[i] && deep[i] >= 3 * s) { core[i] = 1; any = true; }
  if (!any) return 0;
  const near = distTo(core, w, h); let all = 0; let kept = 0;
  for (let i = 0; i < m.length; i += 1) if (m[i]) { all += 1; if (near[i] <= 3 * s + 0.5) kept += 1; }
  return kept / all;
}

/**
 * What is wrong with a page template, as a list of plain sentences (empty when it is fine):
 * parts are single closed shapes inside the art area, no part is thinner than 6 mm, pivots
 * lie inside their part, eyes inside the head, lines and guides inside the art area, and the
 * words fit.
 */
export function checkTemplate(t) {
  const bad = []; const say = (s) => bad.push(s);
  if (!t || typeof t.id !== 'string' || !t.id) return ['the page has no id'];
  if (!Number.isInteger(t.n) || t.n < 1 || t.n > 1023 || (t.n === PATCHES.n && t !== PATCHES)) say(`n: ${t.n} is not a free page number from 1 to 1023`);
  if (typeof t.name !== 'string' || !t.name || t.name.length > 22) say('name: needs 1 to 22 letters to fit the title');
  if (t.fact && String(t.fact).length > 64) say('fact: longer than 64 letters, it will not fit on one line');
  if (!Array.isArray(t.parts) || !t.parts.length) return [...bad, 'the page has no parts'];
  const x1 = ART.x + ART.w; const y1 = ART.y + ART.h; const eps = 1e-6;
  const inArt = (subs) => subs.every(({ pts }) => pts.every((v, i) => (i & 1 ? v >= ART.y - eps && v <= y1 + eps : v >= ART.x - eps && v <= x1 + eps)));
  const ids = new Set(); const shapes = [];
  t.parts.forEach((p, i) => {
    const who = `part "${p.id ?? i}"`; shapes.push(null);
    if (typeof p.id !== 'string' || !p.id || ids.has(p.id)) say(`${who}: needs an id of its own`);
    ids.add(p.id);
    if (typeof p.role !== 'string' || !p.role) say(`${who}: has no role`);
    if (!Number.isFinite(p.z)) say(`${who}: z must be a number`);
    let subs;
    try { subs = flattenPath(p.d); } catch (e) { say(`${who}: ${e.message}`); return; }
    if (subs.length !== 1 || !subs[0].closed || subs[0].pts.length < 6) { say(`${who}: must be one closed shape`); return; }
    const { pts } = subs[0]; shapes[i] = pts;
    if (!inArt(subs)) say(`${who}: leaves the art area`);
    if (!Array.isArray(p.pivot) || !pointInPoly(pts, p.pivot[0], p.pivot[1])) say(`${who}: its pivot is not inside it`);
    const share = wideShare(pts);
    if (share < 0.7) say(`${who}: thinner than 6 mm (${share ? `only ${Math.round(share * 100)}% of it is wide enough for a crayon` : 'a crayon tip fits nowhere'})`);
  });
  for (const [key, list] of [['line', t.lines || []], ['guide', t.guides || []]]) {
    list.forEach((l, i) => {
      if (!(l.w > 0)) say(`${key} ${i}: has no width`);
      try { const subs = flattenPath(l.d); if (!subs.length) say(`${key} ${i}: is empty`); else if (!inArt(subs)) say(`${key} ${i}: leaves the art area`); } catch (e) { say(`${key} ${i}: ${e.message}`); }
    });
  }
  const heads = shapes.filter((pts, i) => pts && t.parts[i].role === 'head');
  (t.eyes || []).forEach((e, i) => { if (!heads.some((pts) => pointInPoly(pts, e[0], e[1]))) say(`eye ${i}: is not inside the head`); });
  if (t.feet !== undefined && !(t.feet >= ART.y && t.feet <= y1)) say('feet: is not a height inside the art area');
  return bad;
}

// ---------- the animal at sprite size ----------

/** Where the sprite sits on the page: its corner (x, y) in millimetres, s pixels a millimetre, and its size. The animal's long side comes out at SPRITE pixels. */
export function spriteFrame(t) {
  const b = polyBox([...t.parts, ...(t.lines || [])].flatMap((p) => flattenPath(p.d, 0.1)));
  const pad = 1.2; const bw = b[2] - b[0] + 2 * pad; const bh = b[3] - b[1] + 2 * pad; const s = SPRITE / Math.max(bw, bh);
  return { x: b[0] - pad, y: b[1] - pad, s, w: Math.min(SPRITE, Math.ceil(bw * s)), h: Math.min(SPRITE, Math.ceil(bh * s)) };
}

const MASKS = new WeakMap();
/**
 * The template cut at sprite size, which is how a stored picture is taken apart again:
 * { x, y, s, w, h, owner, ink, parts, eyes, feet }. owner[i] is 1 + the index of the top
 * part at pixel i (0 outside the animal), ink marks the outline to redraw. Each of parts (in
 * template order) has { id, role, z, fill, ink, pivot }: fill is every pixel of the part, also
 * where a part in front hides it; ink is its own edge plus the face lines drawn on it; pivot
 * is in sprite pixels. eyes and feet are in sprite pixels too.
 */
export function partMasks(t) {
  const had = MASKS.get(t); if (had) return had;
  const f = spriteFrame(t); const { w, h } = f; const n = w * h;
  const owner = new Uint8Array(n); const ink = new Uint8Array(n);
  const px = (p) => [(p[0] - f.x) * f.s, (p[1] - f.y) * f.s];
  const trace = (buf, subs) => {
    for (const { pts, closed } of subs) {
      const k = pts.length >> 1;
      for (let i = 0; i < (closed ? k : k - 1); i += 1) { const j = (i + 1) % k; drawLine(buf, w, h, (pts[2 * i] - f.x) * f.s - 0.5, (pts[2 * i + 1] - f.y) * f.s - 0.5, (pts[2 * j] - f.x) * f.s - 0.5, (pts[2 * j + 1] - f.y) * f.s - 0.5, 1); }
    }
  };
  const parts = t.parts.map((p) => ({ id: p.id, role: p.role, z: p.z, fill: new Uint8Array(n), ink: new Uint8Array(n), pivot: p.pivot ? px(p.pivot) : null }));
  const order = t.parts.map((p, i) => i).sort((a, b) => t.parts[a].z - t.parts[b].z || a - b);
  for (const i of order) {   // back to front: a part in front hides the edges behind it
    const subs = flattenPath(t.parts[i].d, 0.2 / f.s); const P = parts[i];
    fillPolys(P.fill, w, h, subs, 1, f); trace(P.ink, subs);
    for (let k = 0; k < n; k += 1) { if (P.fill[k]) { owner[k] = i + 1; ink[k] = 0; } if (P.ink[k]) ink[k] = 1; }
  }
  for (const l of t.lines || []) {   // a face line rides on the top part under its middle
    const subs = flattenPath(l.d, 0.2 / f.s); const one = new Uint8Array(n); trace(one, subs);
    const { pts } = subs[0]; const m = (pts.length >> 2) * 2;
    const on = owner[Math.floor((pts[m + 1] - f.y) * f.s) * w + Math.floor((pts[m] - f.x) * f.s)];
    for (let k = 0; k < n; k += 1) if (one[k]) { ink[k] = 1; if (on) parts[on - 1].ink[k] = 1; }
  }
  const out = { ...f, owner, ink, parts, eyes: (t.eyes || []).map(px), feet: t.feet === undefined ? null : (t.feet - f.y) * f.s };
  MASKS.set(t, out);
  return out;
}
