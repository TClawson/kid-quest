// The step-picture format of the Craft House's how-to guides (craftguides.js), and the first
// picture generator behind it: pixel grids on graph paper. Later generators (strokes for
// sketching and folding, rope for knots) make the same shape, so the shelf and the viewer never
// need to know how a picture was made.
//
// A guide: { id, title, icon, steps: [step, ...] }
// A step:  { title, words, svg }
//   title: a few words over the picture ("What you need", "Step 2", ...)
//   words: what to do, at most MAX_WORDS words
//   svg:   one whole <svg> string that fills most of the screen; new parts of a step may carry
//          class "gk-new", which the viewer animates (and replays)
// The first step is always the "What you need" card. A generator may add its own data to a
// step (the pixel grid's `cells`, for its tests); the viewer only reads title, words and svg.

import { speciesGrid, OUT } from './avatar.js';
import { speciesById } from './items.js';

export const MAX_WORDS = 14;

/** How many words a step says. */
export const wordCount = (s) => String(s || '').trim().split(/\s+/).filter(Boolean).length;

/** What is wrong with a guide's shape (an empty list when it is fine). */
export function checkGuide(g) {
  const bad = [];
  if (!g?.id || !g.title) bad.push('a guide needs an id and a title');
  if (!Array.isArray(g?.steps) || g.steps.length < 2) bad.push('a guide needs a "What you need" card and a step');
  for (const [i, s] of (g?.steps || []).entries()) {
    if (!s.words || wordCount(s.words) > MAX_WORDS) bad.push(`step ${i}: ${wordCount(s.words)} words`);
    if (!/^<svg[\s>]/.test(s.svg || '')) bad.push(`step ${i}: no picture`);
  }
  return bad;
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ---------- crayon names ----------

// A name a kid can find in a crayon box, for any color: the nearest of these.
const CRAYONS = [
  ['black', '#26202e'], ['gray', '#8a8f98'], ['light gray', '#cfd5e0'], ['white', '#ffffff'],
  ['cream', '#f6e7c8'], ['brown', '#8a5530'], ['light brown', '#c8925a'], ['peach', '#f7c9a8'],
  ['orange', '#f08a3c'], ['yellow', '#fcc419'], ['pink', '#ff8fa3'], ['red', '#e03131'],
  ['green', '#2f9e44'], ['light green', '#8fd67a'], ['blue', '#4dabf7'], ['dark blue', '#1c4f9c'],
  ['purple', '#7048e8'],
];
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** The crayon name nearest to a color. */
export function crayonName(hex) {
  const [r, g, b] = rgb(hex);
  let best = CRAYONS[0][0];
  let bestD = Infinity;
  for (const [name, c] of CRAYONS) {
    const [R, G, B] = rgb(c);
    // weighted, so a light tint of a color stays with the light names
    const d = 2 * (r - R) ** 2 + 4 * (g - G) ** 2 + 3 * (b - B) ** 2;
    if (d < bestD) { bestD = d; best = name; }
  }
  return best;
}

// ---------- the pixel-grid generator ----------

const CELL = 10; // one square of the grid, in SVG units
const PAPER = '#fffdf6';
const LINE = '#9cc3e6';
const INK = '#2a1838';

/**
 * The colors of a picture grouped by crayon, in drawing order: the outline's crayon first, then
 * the most-used colors. cells: rows of colors ('#rrggbb') or null. Each color: { name, fill,
 * cells: [[x, y], ...], outline }.
 */
export function crayonGroups(cells, outline = OUT) {
  const groups = new Map();
  cells.forEach((row, y) => row.forEach((c, x) => {
    if (!c) return;
    const name = crayonName(c);
    if (!groups.has(name)) groups.set(name, { name, cells: [], counts: new Map(), outline: false });
    const g = groups.get(name);
    g.cells.push([x, y]);
    g.counts.set(c, (g.counts.get(c) || 0) + 1);
    if (c === outline) g.outline = true;
  }));
  const list = [...groups.values()].map((g) => ({ ...g, fill: [...g.counts.entries()].sort((a, b) => b[1] - a[1])[0][0] }));
  list.sort((a, b) => Number(b.outline) - Number(a.outline) || b.cells.length - a.cells.length || a.name.localeCompare(b.name));
  return list.map(({ counts, ...g }) => g);
}

/**
 * One step's picture: the numbered grid with some squares colored, and the color key beside it.
 * shown: Map 'x,y' -> 'new' | 'old' (with its color from fill), keyAt: the key's color in use.
 */
function gridSvg(w, h, fill, shown, groups, keyAt = -1, frame = false) {
  const M = CELL * 1.4; // room for the numbers
  const keyW = groups.length ? 92 : 0;
  const W = M + w * CELL + 8 + keyW;
  const H = Math.max(M + h * CELL + 4, groups.length * 22 + 8);
  let out = `<svg class="gk-pic gk-grid" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A grid ${w} squares across and ${h} down">`;
  out += `<rect x="${M}" y="${M}" width="${w * CELL}" height="${h * CELL}" fill="${PAPER}"/>`;
  // the squares, crisp: whole units, no smoothing
  let older = '';
  let newer = '';
  for (const [key, kind] of shown) {
    const [x, y] = key.split(',').map(Number);
    const r = `<rect x="${M + x * CELL}" y="${M + y * CELL}" width="${CELL}" height="${CELL}" fill="${fill[y][x]}"`;
    if (kind === 'new') newer += `${r} class="gk-new" style="--i:${(x + y) % 12}"/>`;
    else older += `${r}/>`;
  }
  // earlier squares a little paler, still their own color; the new ones bright
  out += `<g shape-rendering="crispEdges"><g class="gk-old" opacity="${keyAt >= 0 ? 0.7 : 1}">${older}</g>${newer}</g>`;
  // graph paper lines, and the numbers along the top and the left
  let lines = '';
  for (let x = 0; x <= w; x += 1) lines += `M${M + x * CELL} ${M}v${h * CELL}`;
  for (let y = 0; y <= h; y += 1) lines += `M${M} ${M + y * CELL}h${w * CELL}`;
  out += `<path d="${lines}" stroke="${LINE}" stroke-width="0.6" fill="none" shape-rendering="crispEdges"/>`;
  // the new squares get a dark edge, so even white ones show
  if (keyAt >= 0) {
    let edges = '';
    for (const [key, kind] of shown) {
      if (kind !== 'new') continue;
      const [x, y] = key.split(',').map(Number);
      edges += `M${M + x * CELL + 0.6} ${M + y * CELL + 0.6}h${CELL - 1.2}v${CELL - 1.2}h${-(CELL - 1.2)}z`;
    }
    out += `<path class="gk-edge" d="${edges}" stroke="${INK}" stroke-width="1.2" fill="none"/>`;
  }
  if (frame) out += `<rect class="gk-new" x="${M - 1}" y="${M - 1}" width="${w * CELL + 2}" height="${h * CELL + 2}" fill="none" stroke="#e8590c" stroke-width="2.4"/>`;
  let nums = '';
  for (let x = 0; x < w; x += 1) nums += `<text x="${M + x * CELL + CELL / 2}" y="${M - 3.5}">${x + 1}</text>`;
  for (let y = 0; y < h; y += 1) nums += `<text x="${M - 3.5}" y="${M + y * CELL + CELL / 2 + 2}" text-anchor="end">${y + 1}</text>`;
  out += `<g class="gk-nums" font-size="5.6" font-family="sans-serif" font-weight="700" fill="${INK}" text-anchor="middle">${nums}</g>`;
  // the color key
  const kx = M + w * CELL + 10;
  groups.forEach((g, i) => {
    const y = 6 + i * 22;
    const on = i === keyAt;
    out += `<g class="gk-key${on ? ' on' : ''}">`;
    if (on) out += `<rect x="${kx - 3}" y="${y - 3}" width="${keyW - 4}" height="20" rx="3" fill="#ffe066" stroke="${INK}" stroke-width="1"/>`;
    out += `<rect x="${kx}" y="${y}" width="14" height="14" fill="${g.fill}" stroke="${INK}" stroke-width="1" shape-rendering="crispEdges"/>`;
    // numbered, so the key still reads on a printer without color (the steps say "Color 2 of 5")
    out += `<text x="${kx + 19}" y="${y + 10.5}" font-size="8.5" font-family="sans-serif" font-weight="${on ? 800 : 600}" fill="${INK}">${i + 1} ${esc(g.name)}</text></g>`;
  });
  return `${out}</svg>`;
}

/** The "What you need" card's picture: graph paper, a pencil and one crayon per color. */
function needSvg(groups) {
  const n = groups.length;
  const W = 260;
  const H = 120 + Math.ceil(n / 4) * 38;
  let out = `<svg class="gk-pic gk-need" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Graph paper, a pencil and crayons" shape-rendering="crispEdges">`;
  // a sheet of graph paper
  out += `<rect x="14" y="10" width="92" height="96" fill="${PAPER}" stroke="${INK}" stroke-width="2"/>`;
  let lines = '';
  for (let i = 1; i < 12; i += 1) { lines += `M${14 + i * 8} 10v96`; lines += `M14 ${10 + i * 8}h92`; }
  out += `<path d="${lines}" stroke="${LINE}" stroke-width="1" fill="none"/>`;
  // a pencil
  out += `<g transform="translate(128 48)"><rect x="0" y="0" width="100" height="14" fill="#fcc419" stroke="${INK}" stroke-width="2"/><rect x="0" y="0" width="12" height="14" fill="#ff8fa3" stroke="${INK}" stroke-width="2"/><rect x="12" y="0" width="5" height="14" fill="#adb5bd" stroke="${INK}" stroke-width="1"/><path d="M100 0l18 7l-18 7z" fill="#f6e7c8" stroke="${INK}" stroke-width="2" shape-rendering="auto"/><path d="M112 4.7l6 2.3l-6 2.3z" fill="${INK}" shape-rendering="auto"/></g>`;
  // the crayons, one per color, with their names
  groups.forEach((g, i) => {
    const x = 14 + (i % 4) * 62;
    const y = 118 + Math.floor(i / 4) * 38;
    out += `<g class="gk-crayon"><rect x="${x}" y="${y}" width="12" height="26" fill="${g.fill}" stroke="${INK}" stroke-width="1.5"/><rect x="${x}" y="${y + 8}" width="12" height="4" fill="${INK}" opacity="0.25"/><path d="M${x} ${y}l6 -7l6 7z" fill="${g.fill}" stroke="${INK}" stroke-width="1.5" shape-rendering="auto"/>`;
    out += `<text x="${x + 16}" y="${y + 17}" font-size="8.5" font-family="sans-serif" font-weight="700" fill="${INK}">${esc(g.name)}</text></g>`;
  });
  return `${out}</svg>`;
}

/**
 * A guide for drawing a pixel picture on graph paper. cells: rows of colors or null (the empty
 * squares around it are trimmed off). name: what it is ("fox"). Steps: what you need; mark the
 * box; the outline's crayon; one crayon at a time (the new squares bright in a thick dark edge,
 * so even white ones show; earlier ones a little paler; the rest empty); the finished picture.
 * Each color step carries `cells`, the squares it colors.
 */
export function pixelGuide({ id, title, icon = '🟩', cells, name = 'picture', outline = OUT }) {
  // trim the empty edges
  const used = [];
  cells.forEach((row, y) => row.forEach((c, x) => { if (c) used.push([x, y]); }));
  const x0 = Math.min(...used.map((p) => p[0]));
  const y0 = Math.min(...used.map((p) => p[1]));
  const w = Math.max(...used.map((p) => p[0])) - x0 + 1;
  const h = Math.max(...used.map((p) => p[1])) - y0 + 1;
  const fill = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => cells[y + y0]?.[x + x0] || null));
  const groups = crayonGroups(fill, outline);
  // the picture's own colors are kept; each square is drawn in its crayon's color
  const drawn = fill.map((row) => row.map((c) => (c ? groups.find((g) => g.name === crayonName(c)).fill : null)));

  const steps = [{
    title: 'What you need',
    words: groups.length <= 3 ? `Graph paper, a pencil, and crayons: ${groups.map((g) => g.name).join(', ')}.` : `Graph paper, a pencil, and ${groups.length} crayons in these colors.`,
    svg: needSvg(groups),
  }];
  steps.push({
    title: 'Mark your box',
    words: `Count ${w} squares across and ${h} down. Draw a box around them.`,
    svg: gridSvg(w, h, drawn, new Map(), groups, -1, true),
  });
  const shown = new Map();
  groups.forEach((g, i) => {
    for (const [key, kind] of shown) if (kind === 'new') shown.set(key, 'old');
    for (const [x, y] of g.cells) shown.set(`${x},${y}`, 'new');
    const words = g.outline
      ? `Start with ${g.name}: the dark outline. Count the numbers to find each square.`
      : i === groups.length - 1 ? `Last color: ${g.name}. Color the squares with thick edges.` : `Now ${g.name}. Color the squares with thick edges.`;
    steps.push({ title: `Color ${i + 1} of ${groups.length}`, words, svg: gridSvg(w, h, drawn, new Map(shown), groups, i), cells: g.cells.map(([x, y]) => [x + x0, y + y0]), color: g.name });
  });
  for (const key of shown.keys()) shown.set(key, 'old');
  steps.push({
    title: 'All done!',
    words: `Your pixel ${name} is finished! Hold it up and show someone.`,
    svg: gridSvg(w, h, drawn, shown, groups),
  });
  return {
    id, title, icon, name, steps, size: { w, h }, colors: groups.map((g) => g.name),
    key: groups.map((g) => ({ name: g.name, fill: g.fill, count: g.cells.length, outline: g.outline })),
  };
}

/**
 * The practice sheet's grid: w by h empty squares on graph paper, numbered along the top and the
 * left like the steps' grids, with no key and nothing colored (the print view sizes it).
 */
export function blankGridSvg(w, h) {
  return gridSvg(w, h, [], new Map(), []).replace('class="gk-pic gk-grid"', 'class="gk-pic gk-grid gk-blank"');
}

// ---------- the buddy ----------

/**
 * A buddy's sprite as rows of colors (null for empty): its species' own drawing, smiling, in
 * its plain colors (no light and shade, which a crayon can't do). The kid's species decides it
 * (the arctic fox is the fox in ice colors).
 */
export function buddyCells(species) {
  const sp = speciesGrid(speciesById(species) ? species : 'fox', 'happy');
  return sp.grid.map((row) => [...row].map((ch) => {
    if (ch === '.' || ch === ' ') return null;
    if (ch === 'K') return OUT;
    const c = sp.pal[ch];
    return (Array.isArray(c) ? c[0] : c) || null;
  }));
}

/** The guide "Pixel buddy on graph paper", from this kid's own buddy. */
export function pixelBuddyGuide(kid) {
  const species = speciesById(kid?.buddy?.species) ? kid.buddy.species : 'fox';
  const name = speciesById(species).name.toLowerCase();
  return pixelGuide({ id: 'pixel-buddy', title: 'Pixel buddy on graph paper', icon: '🟩', cells: buddyCells(species), name });
}

// ---------- stroke pictures (sketching): a lesson is steps of pencil and pen strokes ----------
// A sketch (sketchfox.js): { id, name, blurb, needs, box: [w, h] in millimetres, steps: [{ title,
// words, clean, strokes: [{ style, d }] }] }. Styles: 'shape' a light pencil construction line,
// 'ink' the bold final outline, 'detail' a thinner dark line, 'fill' a small solid dark shape.
// Step k shows every stroke of the steps up to k. The strokes new in step k are a little stronger
// and draw themselves in the viewer (class gk-draw; fills fade in, gk-new); earlier pencil shapes
// are pale; from the first step with clean: true on, the pencil is rubbed out.
const SKETCH_INK = '#1b1430';
const PENCIL = '#8a9bb4';
const PENCIL_NEW = '#5f7496';
const STROKE_LAYER = { shape: 0, ink: 1, detail: 2, fill: 3 };

function strokeEl(st, fresh, i) {
  const d = esc(st.d);
  const draw = fresh ? ` class="gk-draw" pathLength="1" style="--i:${i}"` : '';
  const round = 'stroke-linecap="round" stroke-linejoin="round"';
  if (st.style === 'shape') {
    return fresh
      ? `<path${draw} data-style="shape" d="${d}" fill="none" stroke="${PENCIL_NEW}" stroke-width="1" ${round}/>`
      : `<path data-style="shape" d="${d}" fill="none" stroke="${PENCIL}" stroke-opacity="0.5" stroke-width="0.7" ${round}/>`;
  }
  if (st.style === 'ink') return `<path${draw} data-style="ink" d="${d}" fill="none" stroke="${SKETCH_INK}" stroke-width="${fresh ? 1.6 : 1.4}" ${round}/>`;
  if (st.style === 'detail') return `<path${draw} data-style="detail" d="${d}" fill="none" stroke="${SKETCH_INK}" stroke-width="${fresh ? 1.2 : 1}" ${round}/>`;
  if (st.style === 'fill') return `<path${fresh ? ` class="gk-new" style="--i:${i}"` : ''} data-style="fill" d="${d}" fill="${SKETCH_INK}"/>`;
  throw new Error(`unknown stroke style: ${st.style}`);
}

/** One { title, words, svg } per step of a sketch. */
export function strokeSteps(sketch) {
  const [w, h] = sketch.box;
  let cleaned = false;
  return sketch.steps.map((step, k) => {
    if (step.clean) cleaned = true;
    const shown = [];
    sketch.steps.slice(0, k + 1).forEach((s, i) => {
      for (const st of s.strokes) if (!(cleaned && st.style === 'shape')) shown.push({ st, fresh: i === k, n: shown.length });
    });
    // pencil under everything, then ink, detail lines, solid shapes on top; old strokes under new ones
    shown.sort((a, b) => (STROKE_LAYER[a.st.style] - STROKE_LAYER[b.st.style]) || (a.fresh - b.fresh) || (a.n - b.n));
    let i = 0;
    const body = shown.map((x) => strokeEl(x.st, x.fresh, x.fresh ? i++ : 0)).join('');
    return {
      title: step.title, words: step.words,
      svg: `<svg class="gk-pic gk-sketch" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(step.title)}"><rect width="${w}" height="${h}" fill="${PAPER}"/>${body}</svg>`,
    };
  });
}

/** The "What you need" card of a sketch: paper, a pencil, an eraser and a pen. */
function sketchNeedSvg() {
  const label = (x, y, t) => `<text x="${x}" y="${y}" font-size="9" font-family="sans-serif" font-weight="700" text-anchor="middle" fill="${INK}">${esc(t)}</text>`;
  let out = `<svg class="gk-pic gk-need" viewBox="0 0 260 170" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Plain paper, a pencil, an eraser and a black pen">`;
  // a sheet of plain paper with a turned corner
  out += `<path d="M22 14h66l18 18v96h-84z" fill="#fff" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M88 14v18h18" fill="#e9e4d6" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`;
  out += label(64, 144, 'plain paper');
  // a pencil
  out += `<g transform="translate(130 28)"><rect x="0" y="0" width="84" height="12" fill="#fcc419" stroke="${INK}" stroke-width="2"/><rect x="0" y="0" width="10" height="12" fill="#ff8fa3" stroke="${INK}" stroke-width="2"/><rect x="10" y="0" width="5" height="12" fill="#adb5bd" stroke="${INK}" stroke-width="1"/><path d="M84 0l18 6l-18 6z" fill="#f3d9b1" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M96 4l6 2l-6 2z" fill="${INK}"/></g>`;
  out += label(180, 56, 'a pencil');
  // an eraser
  out += `<g transform="translate(150 70)"><rect x="0" y="0" width="52" height="20" rx="4" fill="#ff8fa3" stroke="${INK}" stroke-width="2"/><rect x="18" y="0" width="34" height="20" rx="4" fill="#74a8e0" stroke="${INK}" stroke-width="2"/></g>`;
  out += label(176, 106, 'an eraser');
  // a black pen
  out += `<g transform="translate(130 122)"><rect x="0" y="0" width="80" height="11" rx="2" fill="#3a2f4d" stroke="${INK}" stroke-width="2"/><rect x="0" y="0" width="30" height="11" rx="2" fill="${INK}"/><path d="M80 1l16 4.5l-16 4.5z" fill="#cfc8d8" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/></g>`;
  out += label(180, 150, 'a black pen or marker');
  return `${out}</svg>`;
}

/** A guide (the shape pixelGuide gives) from a sketch: its "What you need" card, then its steps. */
export function sketchGuide(sketch, { icon = '✏️', name = 'drawing' } = {}) {
  const needs = sketch.needs || ['paper', 'a pencil'];
  const words = needs.length > 1 ? `${needs.slice(0, -1).join(', ')}, and ${needs[needs.length - 1]}.` : `${needs[0]}.`;
  return {
    id: sketch.id, title: sketch.name, icon, name,
    steps: [{ title: 'What you need', words: words[0].toUpperCase() + words.slice(1), svg: sketchNeedSvg() }, ...strokeSteps(sketch)],
  };
}
