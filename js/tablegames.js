// The two tabletop games for the printed figures, as guides on the Craft House's guide shelf
// (craftguides.js). The plan is the doc "Star Ranger tabletop games: plan in words", decided
// 2026-12-17 to 2026-12-20:
// - Starboard: a short battle on an ordinary chess or checkers board, no dice. One squad a side:
//   the hero and five troopers, each with its own move, firing rays and jumping like checkers.
// - Portal Skirmish: a battle on the kitchen table with terrain, a printed range stick and dice.
//   Each figure acts on its own with two actions; the materials in its recipe give a small perk.
// Both names are working names: the kids name the games (the printed rules have a line for it).
//
// This is the paper playtest kit (the plan's decision 6, Taylor 2026-12-20: "Paper playtest kit
// first"): each guide teaches its game one step per screen on the tablet like the other guides,
// and prints the rules, cards for the pieces and paper pieces to cut out, so the family can play a
// test game before anything more is printed or built. A few rules the plan left open are filled in
// with simple ones, marked "try" on the printed rules so the family knows to judge them.
//
// Pure: no DOM. Every picture is an SVG string; a figure's own picture comes from its squad's sheet
// (craftrecipes.js picCell), cropped by an SVG viewBox, so it prints at any size.

import { squadById, squadRecipes, recipeById, picCell, PIC_W, PIC_H, sheetUrl } from './craftrecipes.js';
import { matById } from './craftmats.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const f = (n) => Math.round(n * 10) / 10;

// ---------- the squads and their jobs ----------

/** The six pieces of a squad, in card order. */
export const JOBS = ['hero', 'leader', 'line', 'heavy', 'sharp', 'spec'];
export const JOB_NAME = { hero: 'Hero', leader: 'Leader', line: 'Line', heavy: 'Heavy', sharp: 'Sharpshooter', spec: 'Specialist' };

/** Which figure of each squad does which job (the squads with print files). */
export const SQUAD_JOBS = {
  rangers: { hero: 'ranger-hero', leader: 'ranger-veteran', line: 'ranger-rifleman', heavy: 'ranger-heavy', sharp: 'ranger-sharpshooter', spec: 'ranger-engineer' },
  ember: { hero: 'ember-hero', leader: 'ember-flamecaller', line: 'ember-warrior', heavy: 'ember-hauler', sharp: 'ember-stalker', spec: 'ember-shaper' },
  tide: { hero: 'tide-hero', leader: 'tide-captain', line: 'tide-harpooner', heavy: 'tide-diver', sharp: 'tide-lookout', spec: 'tide-wavewright' },
};
/** The squads in the kit, in order. */
export const KIT_SQUADS = Object.keys(SQUAD_JOBS);

/** A squad's colors on paper: blue for the Star Rangers, orange for the Ember Clan, green for the Tide Watch. */
export const LOOK = {
  rangers: { fill: '#3b6fd4', light: '#dfe9ff', dark: '#1f3f86', side: 'blue' },
  ember: { fill: '#e8590c', light: '#ffe4d1', dark: '#8a3208', side: 'orange' },
  tide: { fill: '#0c8577', light: '#d3f5ee', dark: '#07584f', side: 'sea green' },
};
// the two sides in the step pictures
const SIDE = { a: LOOK.rangers, b: LOOK.ember };

const INK = '#2a1838';
const PAPER = '#fffdf6';
const GOLD = '#fcc419';
const GREEN = '#2f9e44';
const RAY = '#f59f00';
const RED = '#e03131';
const LIGHT_SQ = '#f2e2c4';
const DARK_SQ = '#c49a6c';

// ---------- the material perks (Portal Skirmish) ----------

/** The plan's perks, by material: [name, what it does]. */
export const PERKS = {
  stone: ['Tough', 'Shrug off the first hit that sticks each game.'],
  ember: ['Hot shot', 'Once a game, reroll all misses.'],
  seaglass: ['Sharp eye', 'Hits at Long on a 4 or more.'],
  vine: ['Hidden', 'Counts as in cover at Long range.'],
  prism: ['Veteran', 'One reroll every round.'],
};

/**
 * A figure's perks: one for each special material in its recipe. Every figure of a squad has its
 * squad's own material, so that one gives nothing (a playtest rule: otherwise the whole Ember Clan
 * would have Hot shot). A hero not in the book yet counts its Prism.
 */
export function perksOf(recipe) {
  const own = squadById(recipe?.squad)?.mat;
  const mix = recipe?.mix || (recipe?.kind === 'hero' ? { prism: 1 } : {});
  return Object.keys(mix).filter((m) => m !== own && PERKS[m])
    .map((m) => ({ mat: m, matName: matById(m)?.name || m, name: PERKS[m][0], words: PERKS[m][1] }));
}

// ---------- small drawing helpers ----------

const W = 260;
const H = 170;
const svgOpen = (label, w = W, h = H) => `<svg class="gk-pic gk-game" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(label)}">`;
const paper = (w = W, h = H) => `<rect width="${w}" height="${h}" fill="${PAPER}"/>`;
const fresh = (i) => ` class="gk-new" style="--i:${i}"`;
function label(x, y, t, { size = 9, anchor = 'middle', weight = 700, fill = INK } = {}) {
  return `<text x="${f(x)}" y="${f(y)}" font-size="${size}" font-family="sans-serif" font-weight="${weight}" text-anchor="${anchor}" fill="${fill}">${esc(t)}</text>`;
}

// a five-point star in a circle of radius 1
const STAR = Array.from({ length: 10 }, (_, k) => {
  const r = k % 2 ? 0.27 : 0.66;
  const a = -Math.PI / 2 + (k * Math.PI) / 5;
  return `${f(r * Math.cos(a) * 100) / 100} ${f(r * Math.sin(a) * 100) / 100 + 0.04}`;
}).join('L');

/** A job's sign, drawn in a circle of radius 1 around 0,0 (the paper pieces and the step pictures). */
export function glyph(job, color = '#fff') {
  const st = `fill="none" stroke="${color}" stroke-width="0.22" stroke-linecap="round" stroke-linejoin="round"`;
  switch (job) {
    case 'hero': return `<path d="M${STAR}Z" fill="${color}"/>`;
    case 'leader': return `<path d="M-0.5 0.02L0 -0.44L0.5 0.02M-0.5 0.5L0 0.04L0.5 0.5" ${st}/>`;
    case 'line': return `<path d="M0 -0.58V0.58M-0.58 0H0.58" ${st}/>`;
    case 'heavy': return `<path d="M0 -0.64L0.52 -0.08H0.2V0.58H-0.2V-0.08H-0.52Z" fill="${color}"/>`;
    case 'sharp': return `<path d="M-0.46 -0.46L0.46 0.46M0.46 -0.46L-0.46 0.46" ${st}/>`;
    case 'spec': return `<path d="M-0.32 0.58V-0.4H0.46" ${st}/><path d="M0.2 -0.64L0.5 -0.4L0.2 -0.16" ${st}/>`;
    default: throw new Error(`no such job: ${job}`);
  }
}

/** A round piece with its job's sign: side 'a' (blue) or 'b' (orange). */
function token(job, side, x, y, r, o = {}) {
  const c = SIDE[side];
  let g = `<g${o.fresh ? fresh(o.i || 0) : ''}${o.dim ? ' opacity="0.3"' : ''} data-job="${job}">`;
  if (o.badge) g += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 1.25)}" fill="${GOLD}" stroke="${INK}" stroke-width="${f(r * 0.08)}"/>`;
  g += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${c.fill}" stroke="${INK}" stroke-width="${f(r * 0.12)}"/>`;
  g += `<g transform="translate(${f(x)} ${f(y)}) scale(${f(r)})">${glyph(job, '#fff')}</g>`;
  return `${g}</g>`;
}

/** A piece that is taken: a red and yellow burst bursts out from behind it. */
function takenToken(job, side, x, y, r, i = 0) {
  const pts = Array.from({ length: 20 }, (_, k) => {
    const rr = k % 2 ? r * 1.18 : r * 1.7;
    const a = (k * Math.PI) / 10;
    return `${f(x + rr * Math.cos(a))} ${f(y + rr * Math.sin(a))}`;
  }).join('L');
  return `<path${fresh(i)} d="M${pts}Z" fill="#ffe066" stroke="${RED}" stroke-width="${f(r * 0.14)}" stroke-linejoin="round"/>${token(job, side, x, y, r)}`;
}
/** A green dot on a square a piece can step to. */
const dot = (x, y, s, i = 0) => `<circle${fresh(i)} cx="${f(x)}" cy="${f(y)}" r="${f(s * 0.15)}" fill="${GREEN}" stroke="#fff" stroke-width="${f(s * 0.04)}"/>`;
/** A ray: a bright beam with a pale core. */
const ray = (x1, y1, x2, y2, w, i = 0) => `<g${fresh(i)}><path d="M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}" stroke="${RAY}" stroke-width="${f(w)}" stroke-linecap="round"/><path d="M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}" stroke="#fff3bf" stroke-width="${f(w * 0.35)}" stroke-linecap="round"/></g>`;

/** An arrow from one point to another, bent by `bend` (its middle pushed sideways). */
function arrow(x1, y1, x2, y2, { color = INK, w = 2.4, bend = 0, i = 0, cls = true } = {}) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const cx = (x1 + x2) / 2 - (dy / len) * bend;
  const cy = (y1 + y2) / 2 + (dx / len) * bend;
  const tx = x2 - cx;
  const ty = y2 - cy;
  const tl = Math.hypot(tx, ty) || 1;
  const ux = tx / tl;
  const uy = ty / tl;
  const hl = w * 2.8;
  const bx = x2 - ux * hl;
  const by = y2 - uy * hl;
  const head = `M${f(x2)} ${f(y2)}L${f(bx - uy * hl * 0.6)} ${f(by + ux * hl * 0.6)}L${f(bx + uy * hl * 0.6)} ${f(by - ux * hl * 0.6)}Z`;
  return `<g${cls ? fresh(i) : ''}><path d="M${f(x1)} ${f(y1)}Q${f(cx)} ${f(cy)} ${f(bx)} ${f(by)}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/><path d="${head}" fill="${color}"/></g>`;
}

/** A board of cols x rows squares from x0, y0, each s across, and where a square's middle is. */
function board(cols, rows, x0, y0, s) {
  let out = `<rect x="${x0 - 3}" y="${y0 - 3}" width="${cols * s + 6}" height="${rows * s + 6}" rx="3" fill="#6b4a2f" stroke="${INK}" stroke-width="1.5"/><g shape-rendering="crispEdges">`;
  for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) out += `<rect x="${x0 + c * s}" y="${y0 + r * s}" width="${s}" height="${s}" fill="${(r + c) % 2 ? DARK_SQ : LIGHT_SQ}"/>`;
  return { svg: `${out}</g>`, at: (c, r) => [x0 + (c + 0.5) * s, y0 + (r + 0.5) * s], s, x0, y0, cols, rows };
}
/** A crater tile on a square. */
function crater(x, y, s, i = null) {
  const r = s * 0.4;
  return `<g${i === null ? '' : fresh(i)}><circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="#8d7b68" stroke="${INK}" stroke-width="${f(s * 0.05)}"/><ellipse cx="${f(x)}" cy="${f(y + r * 0.12)}" rx="${f(r * 0.66)}" ry="${f(r * 0.55)}" fill="#4f4236"/><ellipse cx="${f(x - r * 0.2)}" cy="${f(y - r * 0.2)}" rx="${f(r * 0.22)}" ry="${f(r * 0.12)}" fill="#b4a38f"/></g>`;
}
/** A standing book seen from above: a bar across the board. */
const bookBar = (x, y, w, h, color, i = null) => `<g${i === null ? '' : fresh(i)}><rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="1.5" fill="${color}" stroke="${INK}" stroke-width="1.4"/><path d="M${f(x + 6)} ${f(y + h / 2)}H${f(x + w - 6)}" stroke="#fff" stroke-opacity="0.6" stroke-width="1"/></g>`;
/** The far row lit up in gold. */
const farRow = (b) => `<rect x="${b.x0}" y="${b.y0}" width="${b.cols * b.s}" height="${b.s}" fill="${GOLD}" fill-opacity="0.45" stroke="${GOLD}" stroke-width="2"/>`;
/** "Their side" with an arrow up, in the margin left of a board. */
const theirSide = (x, y) => `${arrow(x, y + 24, x, y, { w: 2, cls: false })}${label(x, y + 36, 'their', { size: 8 })}${label(x, y + 45, 'side', { size: 8 })}`;

// ---------- Starboard: the step pictures ----------

function sbNeed() {
  let out = svgOpen('A chess board, six pieces for each side, and two books') + paper();
  const b = board(8, 8, 14, 16, 14);
  out += b.svg + label(70, 150, 'a chess board');
  out += `<g transform="translate(150 14)"><rect x="0" y="0" width="28" height="40" rx="2" fill="#c0392b" stroke="${INK}" stroke-width="1.6"/><rect x="0" y="0" width="6" height="40" fill="#8e2a20" stroke="${INK}" stroke-width="1.2"/><rect x="34" y="4" width="26" height="36" rx="2" fill="#2f6b4f" stroke="${INK}" stroke-width="1.6"/><rect x="34" y="4" width="6" height="36" fill="#1f4a36" stroke="${INK}" stroke-width="1.2"/></g>`;
  out += label(196, 66, 'two books');
  JOBS.forEach((j, k) => { out += token(j, 'a', 148 + k * 18.5, 88, 8) + token(j, 'b', 148 + k * 18.5, 110, 8); });
  out += label(196, 134, 'six pieces each');
  out += label(196, 146, '(figures or paper)', { size: 8, weight: 400 });
  return `${out}</svg>`;
}

// where the pieces start in the pictures: [job, col, row]
const SET_A = [['hero', 3, 7], ['leader', 4, 7], ['line', 1, 6], ['heavy', 5, 6], ['sharp', 2, 7], ['spec', 6, 7]];
const SET_B = [['hero', 4, 0], ['leader', 3, 0], ['line', 6, 1], ['heavy', 2, 1], ['sharp', 5, 0], ['spec', 1, 0]];

function sbSetup() {
  let out = svgOpen('Each player hides their setup behind a standing book') + paper();
  const b = board(8, 8, 62, 15, 17.5);
  out += b.svg;
  SET_B.forEach(([j, c, r]) => { out += token(j, 'b', ...b.at(c, r), 7); });
  SET_A.forEach(([j, c, r], k) => { out += token(j, 'a', ...b.at(c, r), 7, { fresh: true, i: k }); });
  out += bookBar(54, 15 + 2 * 17.5 - 4, 156, 8, '#2f6b4f');
  out += bookBar(54, 15 + 6 * 17.5 - 4, 156, 8, '#c0392b', 7);
  out += label(30, 15 + 2 * 17.5 + 3, 'their', { size: 8 }) + label(30, 15 + 2 * 17.5 + 12, 'book', { size: 8 });
  out += label(30, 15 + 6 * 17.5 + 3, 'your', { size: 8 }) + label(30, 15 + 6 * 17.5 + 12, 'book', { size: 8 });
  out += label(232, 15 + 7 * 17.5 - 4, 'your', { size: 8 }) + label(232, 15 + 7 * 17.5 + 5, 'back two', { size: 8 }) + label(232, 15 + 7 * 17.5 + 14, 'rows', { size: 8 });
  return `${out}</svg>`;
}

function sbCraters() {
  let out = svgOpen('Two crater tiles each in the middle four rows') + paper();
  const b = board(8, 8, 62, 15, 17.5);
  out += b.svg;
  out += `<rect x="62" y="${15 + 2 * 17.5}" width="${8 * 17.5}" height="${4 * 17.5}" fill="none" stroke="${INK}" stroke-width="1.6" stroke-dasharray="4 3"/>`;
  [...SET_A.map((p) => [...p, 'a']), ...SET_B.map((p) => [...p, 'b'])].forEach(([j, c, r, s]) => { out += token(j, s, ...b.at(c, r), 7); });
  [[2, 4], [6, 3], [4, 2], [1, 3]].forEach(([c, r], k) => { out += crater(...b.at(c, r), 17.5, k); });
  out += label(30, 15 + 4 * 17.5 - 4, 'middle', { size: 8 }) + label(30, 15 + 4 * 17.5 + 5, 'four rows', { size: 8 });
  return `${out}</svg>`;
}

function sbTurn() {
  let out = svgOpen('Move one piece, or fire one ray that stops at the first piece') + paper();
  const l = board(4, 4, 12, 18, 25);
  out += l.svg + token('line', 'a', ...l.at(1, 3), 9);
  const [ax, ay] = l.at(1, 3);
  out += arrow(ax, ay - 11, ax, ay - 25 + 2, { w: 2.6, i: 0 });
  out += label(62, 140, 'move one piece');
  out += label(130, 74, 'or', { size: 16 });
  const r = board(4, 4, 148, 18, 25);
  out += r.svg + token('line', 'a', ...r.at(0, 2), 9) + token('leader', 'b', ...r.at(3, 2), 9);
  const [sx, sy] = r.at(0, 2);
  const [tx, ty] = r.at(2, 2);
  out += ray(sx + 10, sy, tx - 9, ty, 4, 1) + takenToken('heavy', 'b', tx, ty, 9, 2);
  out += label(198, 140, 'or fire one ray');
  out += label(198, 152, 'it stops at the first piece', { size: 8, weight: 400 });
  return `${out}</svg>`;
}

function sbHero() {
  let out = svgOpen('The hero steps one square any way; a friend beside it keeps rays off') + paper();
  const b = board(5, 5, 16, 12, 29);
  out += b.svg;
  let k = 0;
  for (const [dc, dr] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [0, 1], [1, 1]]) out += dot(...b.at(2 + dc, 2 + dr), 29, k++);
  out += token('hero', 'a', ...b.at(2, 2), 11) + token('line', 'a', ...b.at(1, 3), 11);
  out += token('sharp', 'b', ...b.at(4, 0), 11);
  const [x1, y1] = b.at(4, 0);
  const [x2, y2] = b.at(3, 1);
  out += ray(x1 - 8, y1 + 8, x2, y2, 4, 8) + `<path${fresh(9)} d="M${f(x2 - 9)} ${f(y2 - 9)}L${f(x2 + 9)} ${f(y2 + 9)}" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
  out += label(210, 132, 'a friend beside', { size: 8 }) + label(210, 141, 'the hero:', { size: 8 }) + label(210, 150, 'no ray can hit it', { size: 8 });
  return `${out}</svg>`;
}

function sbLeader() {
  let out = svgOpen('The leader moves up to two squares in a straight line; a friend beside it may step too') + paper();
  const b = board(5, 5, 16, 12, 29);
  out += b.svg;
  let k = 0;
  for (const [dc, dr] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [0, 1], [1, 1]]) {
    for (const n of [1, 2]) out += dot(...b.at(2 + dc * n, 2 + dr * n), 29, k++);
  }
  out += token('leader', 'a', ...b.at(2, 2), 11) + token('line', 'a', ...b.at(1, 3), 11);
  const [fx, fy] = b.at(1, 3);
  out += arrow(fx, fy + 12, fx, fy + 27, { w: 2.2, color: '#7048e8', i: k });
  out += label(210, 132, 'then a friend', { size: 8 }) + label(210, 141, 'beside it may', { size: 8 }) + label(210, 150, 'step one too', { size: 8 });
  return `${out}</svg>`;
}

function sbLine() {
  let out = svgOpen('The line piece steps forward or sideways; its ray goes up to three squares straight') + paper();
  const b = board(5, 5, 16, 12, 29);
  out += b.svg + theirSide(210, 14);
  const [sx, sy] = b.at(1, 3);
  const [tx, ty] = b.at(4, 3);
  out += ray(sx + 11, sy, tx - 10, ty, 5, 0) + takenToken('heavy', 'b', tx, ty, 11, 1);
  [2, 3, 4].forEach((c, n) => { const [x, y] = b.at(c, 3); out += label(x, y + 24, String(n + 1), { size: 9 }); });
  out += dot(...b.at(1, 2), 29, 2) + dot(...b.at(0, 3), 29, 3) + dot(...b.at(2, 3), 29, 4);
  out += token('line', 'a', sx, sy, 11);
  out += label(210, 141, 'ray: 3 squares', { size: 8 }) + label(210, 150, 'along a line', { size: 8 });
  return `${out}</svg>`;
}

function sbHeavy() {
  let out = svgOpen('The heavy piece steps forward or sideways; its cannon fires straight ahead, any distance') + paper();
  const b = board(5, 5, 16, 12, 29);
  out += b.svg + theirSide(210, 14);
  const [sx, sy] = b.at(2, 4);
  const [tx, ty] = b.at(2, 0);
  out += ray(sx, sy - 11, tx, ty + 10, 6, 0) + takenToken('spec', 'b', tx, ty, 11, 1);
  out += dot(...b.at(1, 4), 29, 2) + dot(...b.at(3, 4), 29, 3) + dot(...b.at(2, 3), 29, 4);
  out += token('heavy', 'a', sx, sy, 11);
  out += label(210, 141, 'cannon: only', { size: 8 }) + label(210, 150, 'straight ahead', { size: 8 });
  return `${out}</svg>`;
}

function sbSharp() {
  let out = svgOpen('The sharpshooter steps one square on a diagonal; its ray flies along any diagonal') + paper();
  const b = board(5, 5, 16, 12, 29);
  out += b.svg;
  const [sx, sy] = b.at(1, 3);
  const [tx, ty] = b.at(4, 0);
  out += ray(sx + 8, sy - 8, tx - 8, ty + 8, 5, 0) + takenToken('leader', 'b', tx, ty, 11, 1);
  out += dot(...b.at(0, 2), 29, 2) + dot(...b.at(2, 2), 29, 3) + dot(...b.at(0, 4), 29, 4) + dot(...b.at(2, 4), 29, 5);
  out += token('sharp', 'a', sx, sy, 11);
  out += label(210, 141, 'ray: any', { size: 8 }) + label(210, 150, 'diagonal', { size: 8 });
  return `${out}</svg>`;
}

function sbSpec() {
  let out = svgOpen('The specialist jumps like a chess knight; friends beside it are safe from rays') + paper();
  const b = board(5, 5, 16, 12, 29);
  out += b.svg;
  let k = 0;
  for (const [dc, dr] of [[-2, -1], [-2, 1], [2, -1], [2, 1], [-1, -2], [1, -2], [-1, 2], [1, 2]]) out += dot(...b.at(2 + dc, 2 + dr), 29, k++);
  const [fx, fy] = b.at(3, 2);
  out += `<circle${fresh(k)} cx="${f(fx)}" cy="${f(fy)}" r="14" fill="#a5d8ff" fill-opacity="0.55" stroke="#1c7ed6" stroke-width="2"/>`;
  out += token('spec', 'a', ...b.at(2, 2), 11) + token('line', 'a', fx, fy, 11);
  out += arrow(...b.at(2, 2), ...b.at(3, 0).map((v, n) => v + (n ? 12 : -2)), { w: 2.2, bend: -12, color: '#7048e8', i: k + 1 });
  out += label(210, 132, 'a jump like', { size: 8 }) + label(210, 141, 'a knight, even', { size: 8 }) + label(210, 150, 'over craters', { size: 8 });
  return `${out}</svg>`;
}

function sbJump() {
  let out = svgOpen('Jump over an enemy next to you, like checkers, and keep jumping') + paper();
  const b = board(5, 5, 16, 12, 29);
  out += b.svg;
  out += token('line', 'a', ...b.at(0, 4), 11, { dim: true });
  out += takenToken('heavy', 'b', ...b.at(1, 3), 11, 1);
  out += takenToken('sharp', 'b', ...b.at(3, 1), 11, 3);
  out += arrow(...b.at(0, 4), ...b.at(2, 2).map((v, n) => v + (n ? 10 : -10)), { w: 2.6, bend: -16, i: 0 });
  out += arrow(...b.at(2, 2), ...b.at(4, 0).map((v, n) => v + (n ? 10 : -10)), { w: 2.6, bend: -16, i: 2 });
  out += token('line', 'a', ...b.at(4, 0), 11, { fresh: true, i: 4 });
  out += label(210, 141, 'jump, and', { size: 8 }) + label(210, 150, 'jump again', { size: 8 });
  return `${out}</svg>`;
}

function sbRankUp() {
  let out = svgOpen('A trooper that reaches the far row ranks up and can step any way') + paper();
  const b = board(5, 5, 16, 12, 29);
  out += b.svg + farRow(b);
  const [x0, y0] = b.at(1, 1);
  out += arrow(x0, y0 + 13, x0, y0 - 17, { w: 2.4, i: 0 });
  let k = 1;
  for (const [c, r] of [[0, 0], [2, 0], [0, 1], [2, 1]]) out += dot(...b.at(c, r), 29, k++);
  out += token('sharp', 'a', ...b.at(1, 0), 11, { badge: true, fresh: true, i: k });
  out += label(210, 22, 'far row', { size: 8 });
  out += label(210, 132, 'a badge: now', { size: 8 }) + label(210, 141, 'it can also step', { size: 8 }) + label(210, 150, 'one any way', { size: 8 });
  return `${out}</svg>`;
}

function sbWin() {
  let out = svgOpen('Take their hero, or walk your own hero onto their back row') + paper();
  const l = board(4, 4, 12, 18, 25);
  out += l.svg + takenToken('hero', 'b', ...l.at(2, 1), 9, 1);
  out += token('leader', 'a', ...l.at(1, 2), 9, { dim: true }) + arrow(...l.at(1, 2), ...l.at(2, 1).map((v, n) => v + (n ? 8 : -8)), { w: 2.4, i: 0 });
  out += label(62, 140, 'take their hero');
  out += label(130, 74, 'or', { size: 16 });
  const r = board(4, 4, 148, 18, 25);
  out += r.svg + farRow(r);
  out += token('hero', 'a', ...r.at(1, 1), 9, { dim: true }) + arrow(...r.at(1, 1).map((v, n) => v - (n ? 10 : 0)), ...r.at(1, 0).map((v, n) => v + (n ? 10 : 0)), { w: 2.4, i: 2 });
  out += token('hero', 'a', ...r.at(1, 0), 9, { fresh: true, i: 3 });
  out += label(198, 140, 'or reach their back row');
  out += label(198, 152, 'the rescue ship picks it up', { size: 8, weight: 400 });
  return `${out}</svg>`;
}

// ---------- Portal Skirmish: the step pictures ----------

/** A die seen from above with n pips. */
function die(x, y, s, n, { color = '#fff', pip = INK, i = null } = {}) {
  const P = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] }[n];
  let out = `<g${i === null ? '' : fresh(i)}><rect x="${f(x - s / 2)}" y="${f(y - s / 2)}" width="${s}" height="${s}" rx="${f(s * 0.18)}" fill="${color}" stroke="${INK}" stroke-width="${f(s * 0.06)}"/>`;
  for (const [a, b] of P) out += `<circle cx="${f(x + a * s * 0.26)}" cy="${f(y + b * s * 0.26)}" r="${f(s * 0.09)}" fill="${pip}"/>`;
  return `${out}</g>`;
}
/** A figure seen from above: its round base, its head, and its gun pointing at angle a (degrees). */
function fig(x, y, side, { a = -90, r = 7, i = null, dim = false } = {}) {
  const c = SIDE[side];
  const rad = (a * Math.PI) / 180;
  const gx = x + Math.cos(rad) * r * 1.7;
  const gy = y + Math.sin(rad) * r * 1.7;
  return `<g${i === null ? '' : fresh(i)}${dim ? ' opacity="0.35"' : ''}><circle cx="${f(x)}" cy="${f(y)}" r="${r}" fill="${c.light}" stroke="${c.fill}" stroke-width="${f(r * 0.3)}"/><path d="M${f(x)} ${f(y)}L${f(gx)} ${f(gy)}" stroke="${INK}" stroke-width="${f(r * 0.32)}" stroke-linecap="round"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 0.48)}" fill="${c.fill}" stroke="${INK}" stroke-width="${f(r * 0.12)}"/></g>`;
}
/** Where a figure's gun tip is. */
const gunTip = (x, y, a, r = 7) => [x + Math.cos((a * Math.PI) / 180) * r * 1.7, y + Math.sin((a * Math.PI) / 180) * r * 1.7];
/** A book or a box seen from above. */
const box = (x, y, w, h, color = '#c0392b', rot = 0) => `<g transform="rotate(${rot} ${f(x + w / 2)} ${f(y + h / 2)})"><rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="2" fill="${color}" stroke="${INK}" stroke-width="1.5"/><rect x="${f(x + w - 4)}" y="${f(y + 2)}" width="2.5" height="${f(h - 4)}" fill="#fff" fill-opacity="0.55"/></g>`;
/** The tabletop: a light wood rectangle. */
const table = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="#ecd7b0" stroke="${INK}" stroke-width="1.6"/><path d="M${x + 6} ${f(y + h * 0.3)}h${w - 30}M${x + 20} ${f(y + h * 0.62)}h${w - 40}M${x + 10} ${f(y + h * 0.85)}h${w - 60}" stroke="#d9bf8f" stroke-width="1.2"/>`;
/** The range stick from x, y along angle a (degrees), len long: Short, Mid and Long bands. */
function stickSvg(x, y, a, len, w, { i = null, labels = false } = {}) {
  let out = `<g${i === null ? '' : fresh(i)} transform="translate(${f(x)} ${f(y)}) rotate(${f(a)})">`;
  const bands = [['#b2f2bb', 'Short'], ['#ffec99', 'Mid'], ['#ffc9c9', 'Long']];
  bands.forEach(([c], n) => { out += `<rect x="${f((n * len) / 3)}" y="${f(-w / 2)}" width="${f(len / 3)}" height="${w}" fill="${c}"/>`; });
  out += `<rect x="0" y="${f(-w / 2)}" width="${f(len)}" height="${w}" fill="none" stroke="${INK}" stroke-width="1.3"/>`;
  out += `<path d="M${f(len / 3)} ${f(-w / 2)}v${w}M${f((2 * len) / 3)} ${f(-w / 2)}v${w}" stroke="${INK}" stroke-width="1.3"/>`;
  if (labels) bands.forEach(([, t], n) => { out += label(((n + 0.5) * len) / 3, w * 0.3, t, { size: Math.min(9, w * 0.8) }); });
  return `${out}</g>`;
}
const check = (x, y, s = 10, i = null) => `<path${i === null ? '' : fresh(i)} d="M${f(x - s * 0.6)} ${f(y)}L${f(x - s * 0.15)} ${f(y + s * 0.45)}L${f(x + s * 0.65)} ${f(y - s * 0.5)}" fill="none" stroke="${GREEN}" stroke-width="${f(s * 0.3)}" stroke-linecap="round" stroke-linejoin="round"/>`;
const nope = (x, y, s = 10, i = null) => `<path${i === null ? '' : fresh(i)} d="M${f(x - s / 2)} ${f(y - s / 2)}L${f(x + s / 2)} ${f(y + s / 2)}M${f(x + s / 2)} ${f(y - s / 2)}L${f(x - s / 2)} ${f(y + s / 2)}" stroke="${RED}" stroke-width="${f(s * 0.3)}" stroke-linecap="round"/>`;
/** A shield sign (cover). */
const shield = (x, y, s, i = null) => `<path${i === null ? '' : fresh(i)} d="M${f(x)} ${f(y - s)}L${f(x + s * 0.85)} ${f(y - s * 0.6)}V${f(y)}Q${f(x + s * 0.8)} ${f(y + s * 0.75)} ${f(x)} ${f(y + s)}Q${f(x - s * 0.8)} ${f(y + s * 0.75)} ${f(x - s * 0.85)} ${f(y)}V${f(y - s * 0.6)}Z" fill="#a5d8ff" stroke="${INK}" stroke-width="${f(s * 0.16)}" stroke-linejoin="round"/>`;
/** A Rattled marker: a yellow disc with a zigzag. */
const rattled = (x, y, r, i = null) => `<g${i === null ? '' : fresh(i)}><circle cx="${f(x)}" cy="${f(y)}" r="${r}" fill="#ffe066" stroke="${INK}" stroke-width="${f(r * 0.14)}"/><path d="M${f(x - r * 0.6)} ${f(y + r * 0.1)}l${f(r * 0.3)} ${f(-r * 0.4)}l${f(r * 0.3)} ${f(r * 0.6)}l${f(r * 0.3)} ${f(-r * 0.6)}l${f(r * 0.3)} ${f(r * 0.4)}" fill="none" stroke="${INK}" stroke-width="${f(r * 0.16)}" stroke-linecap="round" stroke-linejoin="round"/></g>`;
/** A Spark: a glowing four-point star. */
const spark = (x, y, r, i = null) => `<path${i === null ? '' : fresh(i)} d="M${f(x)} ${f(y - r)}Q${f(x + r * 0.15)} ${f(y - r * 0.15)} ${f(x + r)} ${f(y)}Q${f(x + r * 0.15)} ${f(y + r * 0.15)} ${f(x)} ${f(y + r)}Q${f(x - r * 0.15)} ${f(y + r * 0.15)} ${f(x - r)} ${f(y)}Q${f(x - r * 0.15)} ${f(y - r * 0.15)} ${f(x)} ${f(y - r)}Z" fill="#ffd43b" stroke="#9c36b5" stroke-width="${f(r * 0.14)}" stroke-linejoin="round"/>`;
/** A little robot buddy's face. */
const robot = (x, y, r) => `<g><rect x="${f(x - r)}" y="${f(y - r * 0.8)}" width="${f(r * 2)}" height="${f(r * 1.6)}" rx="${f(r * 0.4)}" fill="#ced4da" stroke="${INK}" stroke-width="${f(r * 0.14)}"/><circle cx="${f(x - r * 0.42)}" cy="${f(y - r * 0.1)}" r="${f(r * 0.22)}" fill="#4dabf7" stroke="${INK}" stroke-width="${f(r * 0.08)}"/><circle cx="${f(x + r * 0.42)}" cy="${f(y - r * 0.1)}" r="${f(r * 0.22)}" fill="#4dabf7" stroke="${INK}" stroke-width="${f(r * 0.08)}"/><path d="M${f(x - r * 0.35)} ${f(y + r * 0.4)}Q${f(x)} ${f(y + r * 0.6)} ${f(x + r * 0.35)} ${f(y + r * 0.4)}" fill="none" stroke="${INK}" stroke-width="${f(r * 0.12)}" stroke-linecap="round"/><path d="M${f(x)} ${f(y - r * 0.8)}V${f(y - r * 1.15)}" stroke="${INK}" stroke-width="${f(r * 0.12)}"/><circle cx="${f(x)}" cy="${f(y - r * 1.2)}" r="${f(r * 0.14)}" fill="${RED}"/></g>`;
/** A beacon: a little tower with a light, and the arrow that shows whose it is. */
const beacon = (x, y, r) => `<g><path d="M${f(x - r * 0.35)} ${f(y + r * 0.7)}L${f(x - r * 0.18)} ${f(y - r * 0.3)}H${f(x + r * 0.18)}L${f(x + r * 0.35)} ${f(y + r * 0.7)}Z" fill="#868e96" stroke="${INK}" stroke-width="${f(r * 0.1)}" stroke-linejoin="round"/><circle cx="${f(x)}" cy="${f(y - r * 0.5)}" r="${f(r * 0.24)}" fill="#ffd43b" stroke="${INK}" stroke-width="${f(r * 0.1)}"/></g>`;
/** The portal: rings of light. */
const portal = (x, y, r) => `<g><circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="#e5dbff" stroke="#7048e8" stroke-width="${f(r * 0.14)}"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 0.62)}" fill="#b197fc" stroke="#7048e8" stroke-width="${f(r * 0.1)}"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 0.28)}" fill="#fff"/></g>`;

function skNeed() {
  let out = svgOpen('Figures or paper figures, a range stick, dice, and books for cover') + paper();
  out += fig(34, 46, 'a', { r: 12, a: -45 }) + fig(76, 46, 'b', { r: 12, a: -135 });
  out += label(55, 80, 'figures');
  out += die(140, 44, 28, 5) + die(176, 50, 28, 3);
  out += label(158, 80, 'dice');
  out += box(206, 18, 36, 48, '#2f6b4f', 6);
  out += label(224, 80, 'books');
  out += stickSvg(18, 112, 0, 224, 18, { labels: true });
  out += label(130, 140, 'a range stick (printed)');
  out += label(130, 152, '18 cm: Short, Mid and Long', { size: 8, weight: 400 });
  return `${out}</svg>`;
}

function skSetup() {
  let out = svgOpen('A table about 70 centimeters square, with books and boxes spread for cover') + paper();
  out += table(56, 8, 154, 154);
  out += box(76, 54, 30, 20, '#c0392b', -12) + box(150, 40, 26, 34, '#2f6b4f', 8) + box(112, 88, 34, 22, '#5f3dc4', 4) + box(70, 108, 22, 28, '#e67700', -6) + box(166, 104, 30, 20, '#1c7ed6', 14);
  [90, 120, 150, 180].forEach((x, k) => { out += fig(x, 150, 'a', { a: -90, i: k }) + fig(x, 20, 'b', { a: 90 }); });
  out += `<path d="M42 8V162M38 8H46M38 162H46" stroke="${INK}" stroke-width="1.4"/>`;
  out += label(22, 80, 'about', { size: 8 }) + label(22, 90, '70 cm', { size: 8 });
  out += label(236, 24, 'their', { size: 8 }) + label(236, 33, 'edge', { size: 8 }) + label(236, 146, 'your', { size: 8 }) + label(236, 155, 'edge', { size: 8 });
  return `${out}</svg>`;
}

const MISSION_ICONS = [
  (x, y) => spark(x - 9, y + 4, 8) + spark(x + 9, y - 4, 8),
  (x, y) => portal(x, y, 13),
  (x, y) => robot(x, y + 3, 11),
  (x, y) => beacon(x - 11, y, 13) + beacon(x + 11, y, 13),
  (x, y) => `<path d="M${x - 14} ${y + 12}H${x + 14}" stroke="${INK}" stroke-width="2"/>${arrow(x, y + 8, x, y - 14, { w: 2.6, cls: false })}`,
  (x, y) => portal(x - 8, y + 4, 8) + arrow(x - 5, y - 7, x + 13, y - 1, { w: 2.4, bend: -8, cls: false }) + `<circle cx="${x + 12}" cy="${y + 8}" r="5" fill="none" stroke="#7048e8" stroke-width="1.6" stroke-dasharray="2.5 2"/>`,
];
const MISSION_SHORT = ['Spark grab', 'Hold the portal', 'Rescue', 'Beacons', 'Breakout', 'Runaway portal'];

/** A mission's sign (0 to 5) and an action's (0 to 3: move, shoot, aim, job), for the battle screen. */
export const missionPic = (i) => `<svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${MISSION_ICONS[i](20, 20)}</svg>`;
export const actionPic = (i) => `<svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${ACTIONS[i][1](20, 20)}</svg>`;

function skMission() {
  let out = svgOpen('Roll a die for the mission: six missions, one for each number') + paper();
  out += die(36, 82, 40, 3, { i: 0 });
  out += arrow(62, 82, 86, 82, { w: 2.4, cls: false });
  MISSION_SHORT.forEach((t, k) => {
    const x = 96 + (k % 3) * 54;
    const y = 12 + Math.floor(k / 3) * 78;
    const on = k === 2;
    out += `<g${on ? fresh(1) : ''}><rect x="${x}" y="${y}" width="48" height="70" rx="4" fill="${on ? '#fff3bf' : '#fff'}" stroke="${on ? '#e8a400' : INK}" stroke-width="${on ? 3 : 1.4}"/></g>`;
    out += `<circle cx="${x + 10}" cy="${y + 10}" r="7" fill="${INK}"/>${label(x + 10, y + 13.5, String(k + 1), { size: 9, fill: '#fff' })}`;
    out += MISSION_ICONS[k](x + 24, y + 32);
    out += label(x + 24, y + 63, t, { size: t.length > 11 ? 6.4 : 7.5 });
  });
  return `${out}</svg>`;
}

function skRound() {
  let out = svgOpen('High roll goes first, then take turns: one figure each until every figure has gone') + paper();
  out += die(26, 50, 26, 5, { color: SIDE.a.light }) + die(26, 96, 26, 2, { color: SIDE.b.light });
  out += label(26, 76, 'goes first', { size: 7.5 });
  out += table(56, 12, 196, 146);
  const order = [['a', 96, 134], ['b', 110, 36], ['a', 154, 128], ['b', 168, 42], ['a', 210, 136], ['b', 222, 34]];
  order.forEach(([s, x, y], k) => {
    out += fig(x, y, s, { a: s === 'a' ? -90 : 90, r: 8 });
    out += `<g${fresh(k)}><circle cx="${x + 13}" cy="${y - 11}" r="7" fill="#fff" stroke="${INK}" stroke-width="1.4"/>${label(x + 13, y - 7.6, String(k + 1), { size: 9 })}</g>`;
  });
  return `${out}</svg>`;
}

const ACTIONS = [
  ['Move', (x, y) => arrow(x - 12, y + 6, x + 12, y - 6, { w: 3, cls: false })],
  ['Shoot', (x, y) => ray(x - 13, y + 6, x + 13, y - 6, 5)],
  ['Aim', (x, y) => `<circle cx="${x}" cy="${y}" r="11" fill="none" stroke="${INK}" stroke-width="2.4"/><path d="M${x} ${y - 15}V${y - 5}M${x} ${y + 5}V${y + 15}M${x - 15} ${y}H${x - 5}M${x + 5} ${y}H${x + 15}" stroke="${INK}" stroke-width="2.4"/>`],
  ['Job', (x, y) => `<g transform="translate(${x} ${y}) scale(15)">${glyph('hero', GOLD)}</g>`],
];

function skActions() {
  let out = svgOpen('Each figure does two things: move, shoot, aim, or its job') + paper();
  ACTIONS.forEach(([t, draw], k) => {
    const x = 22 + k * 57;
    const on = k < 2;
    out += `<rect x="${x}" y="34" width="44" height="66" rx="5" fill="${on ? '#fff3bf' : '#fff'}" stroke="${on ? '#e8a400' : INK}" stroke-width="${on ? 3 : 1.4}"/>`;
    out += draw(x + 22, 60) + label(x + 22, 92, t, { size: 8.5 });
    if (on) out += `<g${fresh(k)}><circle cx="${x + 22}" cy="24" r="10" fill="${INK}"/>${label(x + 22, 28.5, String(k + 1), { size: 12, fill: '#fff' })}</g>`;
  });
  out += label(130, 128, 'two actions each turn', { size: 11 });
  out += label(130, 144, 'a hero gets three', { size: 9, weight: 400 });
  return `${out}</svg>`;
}

function skMove() {
  let out = svgOpen('Move up to the Mid mark on the stick; climbing counts double') + paper();
  out += table(6, 10, 248, 150);
  out += stickSvg(30, 120, 0, 150, 14, { labels: true });
  out += fig(30, 92, 'a', { a: 0, r: 11, dim: true });
  out += arrow(44, 80, 126, 80, { w: 2.8, i: 0 });
  out += fig(130, 92, 'a', { a: 0, r: 11, i: 1 });
  out += `<path d="M130 106V128" stroke="${INK}" stroke-width="1.4" stroke-dasharray="3 2"/>`;
  out += box(186, 40, 52, 44, '#5f3dc4', 0) + fig(210, 60, 'b', { a: 180, r: 9 });
  out += label(212, 104, 'climbing:', { size: 8 }) + label(212, 114, 'counts double', { size: 8 });
  return `${out}</svg>`;
}

function skSight() {
  let out = svgOpen('Hold the stick from the gun to the target: through a wall means no shot') + paper();
  out += table(6, 10, 120, 150) + table(134, 10, 120, 150);
  // clear: the stick reaches the target
  const a1 = -42;
  const [g1x, g1y] = gunTip(28, 132, a1, 9);
  out += stickSvg(g1x, g1y, a1, 112, 9, { i: 0 }) + fig(28, 132, 'a', { a: a1, r: 9 }) + fig(96, 72, 'b', { a: 135, r: 9 });
  out += check(66, 34, 16, 1);
  // a wall in the way
  out += `<rect x="186" y="70" width="12" height="44" rx="2" fill="#868e96" stroke="${INK}" stroke-width="1.5"/>`;
  const a2 = -42;
  const [g2x, g2y] = gunTip(156, 132, a2, 9);
  out += stickSvg(g2x, g2y, a2, 112, 9, { i: 2 }) + fig(156, 132, 'a', { a: a2, r: 9 }) + `<rect x="186" y="70" width="12" height="44" rx="2" fill="#868e96" stroke="${INK}" stroke-width="1.5"/>` + fig(226, 72, 'b', { a: 135, r: 9 });
  out += nope(208, 34, 16, 3);
  return `${out}</svg>`;
}

function skCover() {
  let out = svgOpen('If the stick brushes something on the way, the target is in cover') + paper();
  out += table(6, 10, 248, 150);
  const a = -19.5;
  const [gx, gy] = gunTip(30, 132, a, 10);
  out += stickSvg(gx, gy, a, 170, 11, { i: 0 });
  out += box(82, 97, 40, 34, '#e67700', 0);
  out += fig(30, 132, 'a', { a, r: 10 }) + fig(196, 74, 'b', { a: 160, r: 10 });
  out += shield(196, 40, 12, 1);
  out += label(232, 44, 'in cover', { size: 8.5 });
  out += `<circle${fresh(2)} cx="121" cy="98" r="9" fill="none" stroke="${RED}" stroke-width="2.4"/>`;
  return `${out}</svg>`;
}

function skHit() {
  let out = svgOpen('Roll the gun’s dice: 4 or more hits, 3 at Short, 5 at Long') + paper();
  out += stickSvg(20, 30, 0, 220, 22);
  [['Short', '3+'], ['Mid', '4+'], ['Long', '5+']].forEach(([t, n], k) => { out += label(20 + (k + 0.5) * (220 / 3), 28, t, { size: 8 }) + label(20 + (k + 0.5) * (220 / 3), 39, `hits on ${n}`, { size: 8 }); });
  [[5, true], [2, false], [4, true]].forEach(([n, hit], k) => {
    const x = 78 + k * 52;
    out += die(x, 92, 36, n, { i: k });
    out += hit ? check(x, 134, 16, 3 + k) : nope(x, 134, 14, 3 + k);
  });
  out += label(130, 162, 'a target at Mid: two hits', { size: 8, weight: 400 });
  return `${out}</svg>`;
}

function skSave() {
  let out = svgOpen('The target rolls a die for each hit: 5 or more saves it, 4 in cover') + paper();
  out += fig(40, 82, 'b', { a: 180, r: 16 });
  out += label(40, 118, 'the target', { size: 8 });
  out += die(118, 62, 36, 6, { color: SIDE.b.light, i: 0 }) + die(196, 62, 36, 2, { color: SIDE.b.light, i: 1 });
  out += shield(118, 112, 12, 2) + label(118, 140, 'saved!', { size: 9 });
  out += `<g${fresh(3)}><rect x="186" y="100" width="20" height="20" fill="#fff" stroke="${INK}" stroke-width="1.8"/>${check(196, 110, 14)}</g>` + label(196, 140, 'it sticks', { size: 9 });
  out += label(157, 160, '5+ saves · 4+ in cover', { size: 8, weight: 400 });
  return `${out}</svg>`;
}

function skHits() {
  let out = svgOpen('Troopers take two hits, heroes four; then they are beamed home until next round') + paper();
  const card = (x, w, t, n, ticked, i) => {
    let s = `<rect x="${x}" y="16" width="${w}" height="70" rx="5" fill="#fff" stroke="${INK}" stroke-width="1.6"/>${label(x + w / 2, 34, t, { size: 10 })}`;
    for (let k = 0; k < n; k += 1) {
      const bx = x + (w - n * 18 + 4) / 2 + k * 18;
      s += `<rect x="${f(bx)}" y="48" width="14" height="14" fill="#fff" stroke="${INK}" stroke-width="1.6"/>`;
      if (k < ticked) s += `<g${fresh(i + k)}>${check(bx + 7, 55, 12)}</g>`;
    }
    return `${s}${label(x + w / 2, 78, `${n} hits`, { size: 8, weight: 400 })}`;
  };
  out += card(16, 96, 'Trooper', 2, 2, 0) + card(132, 112, 'Hero', HERO_BOXES, 2, 2);
  out += `<g${fresh(4)}><path d="M64 150V102M58 146V110M70 146V110" stroke="#74c0fc" stroke-width="2.4" stroke-dasharray="4 3" stroke-linecap="round"/>${spark(52, 108, 5)}${spark(78, 116, 4)}</g>`;
  out += fig(64, 152, 'a', { a: -90, r: 9, dim: true });
  out += label(150, 132, 'last box ticked:', { size: 9 }) + label(150, 144, 'beamed home', { size: 9 }) + label(150, 156, 'back next round', { size: 8, weight: 400 });
  return `${out}</svg>`;
}

function skRattled() {
  let out = svgOpen('A figure that is shot at takes a Rattled marker; with two it gets only one action') + paper();
  out += fig(60, 84, 'a', { a: -60, r: 20 });
  out += rattled(96, 64, 12, 0) + rattled(98, 102, 12, 1);
  out += label(72, 140, 'two Rattled markers', { size: 8.5 });
  out += arrow(124, 84, 150, 84, { w: 2.4, cls: false });
  out += `<rect x="164" y="50" width="44" height="66" rx="5" fill="#fff3bf" stroke="#e8a400" stroke-width="3"/>`;
  out += ACTIONS[0][1](186, 76) + label(186, 108, 'Move', { size: 8.5 });
  out += `<rect x="214" y="50" width="38" height="66" rx="5" fill="#fff" stroke="#adb5bd" stroke-width="1.4" stroke-dasharray="4 3"/>`;
  out += label(208, 140, 'only one action', { size: 8.5 });
  return `${out}</svg>`;
}

function skWin() {
  let out = svgOpen('The first to the mission’s goal wins, or the leader after five rounds') + paper();
  for (let k = 0; k < 5; k += 1) {
    const x = 8 + k * 35;
    out += `<rect x="${x}" y="54" width="30" height="30" rx="3" fill="#fff" stroke="${INK}" stroke-width="1.6"/>${label(x + 15, 48, String(k + 1), { size: 9 })}`;
    out += `<g${fresh(k)}>${check(x + 15, 69, 18)}</g>`;
  }
  out += label(93, 104, 'five rounds', { size: 9 });
  out += `<g${fresh(5)} transform="translate(226 70)"><path d="M-20 -34h40v18a20 20 0 0 1-40 0z" fill="${GOLD}" stroke="${INK}" stroke-width="2"/><path d="M-20 -28h-8a8 8 0 0 0 8 14M20 -28h8a8 8 0 0 1-8 14" fill="none" stroke="${INK}" stroke-width="2"/><path d="M-6 4h12v10h10v8h-32v-8h10z" fill="${GOLD}" stroke="${INK}" stroke-width="2"/></g>`;
  out += label(226, 112, 'first to the', { size: 9 }) + label(226, 123, 'goal wins', { size: 9 });
  out += label(130, 150, 'then shake hands', { size: 10 });
  return `${out}</svg>`;
}

// ---------- the two guides (guidekit.js shape) ----------

/** "Starboard": a battle on a chess board (the plan's Game 2). */
export function starboardGuide() {
  return {
    id: 'starboard', title: 'Starboard', icon: '♟️',
    steps: [
      { title: 'What you need', words: 'A chess board, six pieces each, and two books to hide your setup.', svg: sbNeed() },
      { title: 'Hide your setup', words: 'Stand a book up. Put your six pieces anywhere in your back two rows.', svg: sbSetup() },
      { title: 'Craters', words: 'Lift the books together. Take turns placing two craters each in the middle.', svg: sbCraters() },
      { title: 'Your turn', words: 'Move one piece or fire one ray. A ray stops at the first piece.', svg: sbTurn() },
      { title: 'Hero', words: "Steps one square any way. With a friend beside it, rays can't hit it.", svg: sbHero() },
      { title: 'Leader', words: 'Moves up to two squares any way. A friend beside it may step too.', svg: sbLeader() },
      { title: 'Line', words: 'Steps forward or sideways. Its ray shoots up to three squares straight.', svg: sbLine() },
      { title: 'Heavy', words: 'Steps forward or sideways. Its cannon fires straight ahead, as far as it likes.', svg: sbHeavy() },
      { title: 'Sharpshooter', words: 'Steps one square on a diagonal. Its ray flies along any diagonal, any distance.', svg: sbSharp() },
      { title: 'Specialist', words: 'Jumps like a chess knight. Friends beside it are safe from rays.', svg: sbSpec() },
      { title: 'Jump like checkers', words: 'Jump over an enemy next to you, like checkers. Keep jumping while you can.', svg: sbJump() },
      { title: 'Rank up', words: 'A trooper that reaches the far row ranks up: it can step any way.', svg: sbRankUp() },
      { title: 'How to win', words: 'Take their hero, or walk your own hero onto their back row.', svg: sbWin() },
    ],
  };
}

/** "Portal Skirmish": a battle on the table with a range stick and dice (the plan's Game 1). */
export function skirmishGuide() {
  return {
    id: 'portal-skirmish', title: 'Portal Skirmish', icon: '🌀',
    steps: [
      { title: 'What you need', words: 'Figures or paper ones, a range stick, dice, and books for cover.', svg: skNeed() },
      { title: 'Set up', words: 'Clear a table about 70 cm square. Spread books and boxes for cover.', svg: skSetup() },
      { title: 'Pick a mission', words: 'Roll a die for the mission. Start up to Mid from your own edge.', svg: skMission() },
      { title: 'Take turns', words: 'High roll goes first. Take turns: one figure each, until every figure has gone.', svg: skRound() },
      { title: 'Two actions', words: 'Each figure does two things: move, shoot, aim or its job.', svg: skActions() },
      { title: 'Move', words: 'Move up to Mid. Climbing counts double. You can still shoot after.', svg: skMove() },
      { title: 'Can you see it?', words: 'Stick from the gun to the target. Through a wall? No shot.', svg: skSight() },
      { title: 'Cover', words: 'Stick brushes something on the way? The target is in cover.', svg: skCover() },
      { title: 'Roll to hit', words: "Roll the gun's dice. 4 or more hits; 3 at Short, 5 at Long.", svg: skHit() },
      { title: 'Save', words: 'Target rolls a die per hit: 5 or more saves, 4 in cover.', svg: skSave() },
      { title: 'Hits stick', words: "Troopers take 2 hits, heroes 4. Beamed home? Back at your edge next round.", svg: skHits() },
      { title: 'Rattled', words: 'Shot at? Take a marker. Two means one action. They go after its turn.', svg: skRattled() },
      { title: 'Who wins', words: "Reach the mission's goal first, or lead after five rounds. Shake hands!", svg: skWin() },
    ],
  };
}

// ---------- the printed pages ----------

const TRY = '<i class="tg-try">try</i>';
const nameLine = '<p class="tg-name">Our name for this game: <span></span></p>';
/** The header of a printed page. */
const top = (icon, title, words) => `<header class="gp-top"><span class="gp-icon" aria-hidden="true">${icon}</span><div><h1>${esc(title)}</h1><p>${words}</p></div></header>`;

/** A figure's own picture (its first pose), cropped from its squad's sheet; a "?" for one not drawn yet. */
export function figurePic(recipe, cls = 'tg-pic') {
  const cell = recipe && picCell(recipe, 0);
  const look = LOOK[recipe?.squad] || LOOK.rangers;
  if (!cell) {
    return `<svg class="${cls} tg-pic-none" viewBox="0 0 ${PIC_W} ${PIC_H}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><ellipse cx="32" cy="70" rx="24" ry="6" fill="${look.light}" stroke="${look.dark}" stroke-width="2"/><text x="32" y="54" font-size="44" font-family="sans-serif" font-weight="800" text-anchor="middle" fill="${look.dark}">?</text></svg>`;
  }
  const rows = squadRecipes(recipe.squad).filter((r) => !r.later).length;
  return `<svg class="${cls}" viewBox="${cell[0]} ${cell[1]} ${PIC_W} ${PIC_H}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><image href="${sheetUrl(recipe.squad)}" x="0" y="0" width="${3 * PIC_W}" height="${rows * PIC_H}" preserveAspectRatio="none" style="image-rendering:pixelated"/></svg>`;
}

/** A job's sign in a squad's color (or ink), as a small SVG. */
export const jobSign = (job, color = INK, cls = 'tg-sign') => `<svg class="${cls}" viewBox="-1.1 -1.1 2.2 2.2" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><circle r="1" fill="${color}"/>${glyph(job, '#fff')}</svg>`;

/** A paper piece to cut out: a round token with the figure's picture, its job's sign and name. */
export function pieceSvg(squad, job, { name = true } = {}) {
  const look = LOOK[squad];
  const recipe = recipeById(SQUAD_JOBS[squad][job]);
  const pic = figurePic(recipe, 'tg-in').replace('<svg class="tg-in', '<svg x="24" y="3" width="52" height="65" class="tg-in');
  return `<svg class="tg-piece" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(`${squadById(squad).name}: ${JOB_NAME[job]}`)}" data-squad="${squad}" data-job="${job}">
    <circle cx="50" cy="50" r="48.5" fill="${look.light}" stroke="${look.fill}" stroke-width="3"/><circle cx="50" cy="50" r="49.6" fill="none" stroke="${INK}" stroke-width="0.8"/>
    ${pic}
    <circle cx="50" cy="74" r="9" fill="${look.fill}" stroke="${INK}" stroke-width="1.2"/><g transform="translate(50 74) scale(9)">${glyph(job, '#fff')}</g>
    ${name ? `<text x="50" y="91" font-size="${JOB_NAME[job].length > 8 ? 6.2 : 7}" font-family="sans-serif" font-weight="800" text-anchor="middle" fill="${INK}">${esc(JOB_NAME[job])}</text>` : ''}
  </svg>`;
}

// --- Starboard ---

/** Starboard's pieces: [how it moves, how it takes]. */
export const SB_RULES = {
  hero: ['1 square in any direction.', 'Moves onto an enemy. <b>Bodyguard:</b> no ray can hit it while a friend stands next to it.'],
  leader: [`Up to 2 squares in a straight line, any direction. It can't pass over pieces. ${TRY}`, 'Moves onto an enemy. <b>Rally:</b> after it moves, one friend next to it may also step 1 square.'],
  line: ['1 square forward or sideways.', 'Ray along its row or column, up to 3 squares.'],
  heavy: ['1 square forward or sideways.', 'Cannon straight ahead, any distance. It can only fire forward.'],
  sharp: ['1 square diagonally.', 'Ray along any diagonal, any distance.'],
  spec: ['Jumps like a chess knight (rocket boots), even over craters.', 'Lands on an enemy. <b>Shield:</b> friends next to it can\'t be hit by rays.'],
};

/** The figures that play a job in the kit's squads: "Rifleman, Ash Warrior, Harpooner" (short: it has to fit the table). */
const whoPlays = (job) => KIT_SQUADS.map((sq) => recipeById(SQUAD_JOBS[sq][job])?.name.replace(/^(Ranger|Tide) /, '')).filter(Boolean).join(', ');

function sbRulesPage() {
  const rows = JOBS.map((j) => `<tr><td>${jobSign(j)}</td><th>${JOB_NAME[j]}<small>${esc(whoPlays(j))}</small></th><td>${SB_RULES[j][0]}</td><td>${SB_RULES[j][1]}</td></tr>`).join('');
  const tally = Array.from({ length: 30 }, (_, i) => `<i>${i + 1}</i>`).join('');
  return `${top('♟️', 'Starboard: the rules', 'Two squads meet on a chess board. On your turn, move one piece or fire one ray. Starboard is only a working name.')}
    ${nameLine}
    <div class="tg-two">
      <div>
        <h2>Set up</h2>
        <ol>
          <li>Each player takes a squad: a hero and five troopers. No hero printed yet? A trooper with a ring on its base stands in. The paper pieces work too.</li>
          <li>Stand a book up in front of your side. Put your six pieces anywhere in your back two rows, each facing the other side.</li>
          <li>Lift the books together. Then take turns putting two crater tiles each on empty squares in the middle four rows.</li>
          <li>The younger player goes first. ${TRY}</li>
        </ol>
      </div>
      <div>
        <h2>Your turn</h2>
        <p>Move one piece, <b>or</b> fire one ray. That's all.</p>
        <h2>Winning</h2>
        <p>Take the other hero, or walk your own hero onto the other side's back row, where the rescue ship picks it up. If 30 turns pass with nothing taken, the player with more pieces wins. Tick a turn off each time:</p>
        <div class="tg-tally">${tally}</div>
      </div>
    </div>
    <h2>The pieces</h2>
    <table class="tg-tab tg-sbtab"><thead><tr><th></th><th>Piece</th><th>Moves</th><th>Takes</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="tg-two">
      <div>
        <h2>Rules for every piece</h2>
        <ul>
          <li><b>Jump like checkers:</b> instead of its move, any trooper may jump straight over an enemy next to it to the empty square just beyond, and take it. It keeps jumping in the same turn while it can.</li>
          <li><b>Rays:</b> a ray stops at the first piece or crater in its way. If that piece is an enemy, take it off the board. A friend in the way blocks the shot.</li>
          <li><b>Craters:</b> no piece can stand on a crater or jump over one, except the Specialist's knight jump.</li>
        </ul>
      </div>
      <div>
        <ul class="tg-nohead">
          <li><b>Rank up:</b> a trooper that reaches the far row ranks up. Give it a badge. From now on it can also step 1 square in any direction, like the hero.</li>
          <li><b>Same squad on both sides?</b> One player puts a paper marker under each of their pieces.</li>
          <li><b>Duel rule, if you like:</b> when a hero is attacked, both players roll a die. The attacker must roll equal or higher, or the attacking piece is taken instead.</li>
        </ul>
        <p class="tg-note">This is a test game. Rules marked ${TRY} are new. If a rule doesn't work, cross it out, write what worked, and tell a grown-up.</p>
      </div>
    </div>`;
}

/** A small board with a piece in the middle (forward is up), its steps (dots) and its rays. */
export function moveDiagram(job) {
  const n = 7;
  const s = 10;
  const c = 3;
  const at = (x, y) => [x * s + s / 2, y * s + s / 2];
  let out = `<svg class="tg-diag" viewBox="-1 -1 ${n * s + 2} ${n * s + 2}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="How the ${JOB_NAME[job]} moves" data-job="${job}"><g shape-rendering="crispEdges">`;
  for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) out += `<rect x="${x * s}" y="${y * s}" width="${s}" height="${s}" fill="${(x + y) % 2 ? '#e3d2b5' : '#fbf3e4'}"/>`;
  out += `</g><rect x="0" y="0" width="${n * s}" height="${n * s}" fill="none" stroke="${INK}" stroke-width="0.8"/>`;
  const steps = [];
  const rays = [];
  const king = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
  if (job === 'hero') steps.push(...king);
  if (job === 'leader') for (const [dx, dy] of king) steps.push([dx, dy], [dx * 2, dy * 2]);
  if (job === 'line' || job === 'heavy') steps.push([0, -1], [-1, 0], [1, 0]);
  if (job === 'line') rays.push([0, -1, 3], [0, 1, 3], [-1, 0, 3], [1, 0, 3]);
  if (job === 'heavy') rays.push([0, -1, 9]);
  if (job === 'sharp') { steps.push([-1, -1], [1, -1], [-1, 1], [1, 1]); rays.push([-1, -1, 9], [1, -1, 9], [-1, 1, 9], [1, 1, 9]); }
  if (job === 'spec') steps.push([-2, -1], [-2, 1], [2, -1], [2, 1], [-1, -2], [1, -2], [-1, 2], [1, 2]);
  for (const [dx, dy, len] of rays) {
    const k = Math.min(len, 3);
    const [x1, y1] = at(c + dx * 0.5, c + dy * 0.5);
    const [x2, y2] = at(c + dx * k, c + dy * k);
    out += `<path d="M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}" stroke="${RAY}" stroke-width="2.6" stroke-linecap="round"/>`;
    if (len > 3) out += `<path d="M${f(x2 + dx * 3)} ${f(y2 + dy * 3)}l${f(-dx * 3 - dy * 2.4)} ${f(-dy * 3 + dx * 2.4)}M${f(x2 + dx * 3)} ${f(y2 + dy * 3)}l${f(-dx * 3 + dy * 2.4)} ${f(-dy * 3 - dx * 2.4)}" stroke="${RAY}" stroke-width="1.6" stroke-linecap="round" fill="none"/>`;
  }
  for (const [dx, dy] of steps) { const [x, y] = at(c + dx, c + dy); out += `<circle cx="${f(x)}" cy="${f(y)}" r="2" fill="${GREEN}"/>`; }
  const [px, py] = at(c, c);
  out += `<circle cx="${px}" cy="${py}" r="4.4" fill="${INK}"/><g transform="translate(${px} ${py}) scale(4.4)">${glyph(job, '#fff')}</g>`;
  return `${out}</svg>`;
}

function sbCardsPage() {
  const SHORT = {
    hero: "Steps 1 any way and takes by moving onto an enemy. While a friend is next to it, rays can't hit it.",
    leader: 'Up to 2 squares straight, any way. Takes by moving onto an enemy. Then a friend next to it may step 1.',
    line: 'Steps 1 forward or sideways. Ray up to 3 squares along its row or column.',
    heavy: 'Steps 1 forward or sideways. Cannon straight ahead, any distance.',
    sharp: 'Steps 1 diagonally. Ray along any diagonal, any distance.',
    spec: "Jumps like a knight, even over craters, and takes by landing on an enemy. Friends next to it can't be hit by rays.",
  };
  const half = () => `<section class="tg-half">
      <h3>Starboard pieces <small>green dots: steps · orange: rays · forward is up</small></h3>
      <div class="tg-sbcards">${JOBS.map((j) => `<div class="tg-sbcard"><b>${jobSign(j)} ${JOB_NAME[j]}</b>${moveDiagram(j)}<p>${esc(SHORT[j])}</p></div>`).join('')}</div>
      <p class="tg-every"><b>Every trooper:</b> may jump an enemy next to it, like checkers, and keep jumping. Far row: rank up and also step 1 any way.</p>
    </section>`;
  return `${top('♟️', 'Starboard: piece cards', 'One for each player. Cut along the dashed line.')}${half()}<div class="tg-cut" aria-hidden="true">✂</div>${half()}`;
}

function sbPiecesPages() {
  const craterTile = `<svg class="tg-crater" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Crater tile"><rect x="0.5" y="0.5" width="99" height="99" fill="#e6d8c0" stroke="${INK}" stroke-width="1"/>${crater(50, 44, 78)}<text x="50" y="93" font-size="9" font-family="sans-serif" font-weight="800" text-anchor="middle" fill="${INK}">crater</text></svg>`;
  const badge = `<svg class="tg-badge" viewBox="-1.1 -1.1 2.2 2.2" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Rank-up badge"><circle r="1" fill="${GOLD}" stroke="${INK}" stroke-width="0.08"/>${glyph('hero', '#fff')}</svg>`;
  const squad = (sq, tiles) => {
    const look = LOOK[sq];
    return `<h3 class="tg-sqh" style="--sq:${look.fill}">${esc(squadById(sq).name)} (${look.side})${tiles ? ', and two crater tiles' : ''}</h3>
      <div class="tg-pieces">${JOBS.map((j) => `<div class="tg-cutout tg-p40">${pieceSvg(sq, j)}</div>`).join('')}${`<div class="tg-cutout tg-p40">${craterTile}</div>`.repeat(tiles ? 2 : 0)}</div>`;
  };
  // two squads a page; the first page has the craters, the last one the badges
  const pages = [];
  for (let i = 0; i < KIT_SQUADS.length; i += 2) pages.push(KIT_SQUADS.slice(i, i + 2));
  return pages.map((sqs, i) => `${top('♟️', 'Starboard: paper pieces', 'Cut out the pieces you have no figure for, the crater tiles and the badges. Print at 100% (actual size): the pieces fit squares of 2 inches.')}
    ${sqs.map((sq) => squad(sq, i === 0)).join('')}${i < pages.length - 1 ? '' : `
    <h3 class="tg-sqh">Rank-up badges</h3>
    <div class="tg-pieces">${`<div class="tg-cutout tg-p14">${badge}</div>`.repeat(8)}</div>`}`);
}

/** Starboard's extra printed pages: the rules, the piece cards and the paper pieces (two squads a page). */
export function starboardPages() {
  return [sbRulesPage(), sbCardsPage(), ...sbPiecesPages()];
}

// --- Portal Skirmish ---

/** Each job's gun and its own rules: [name, words, a playtest rule?]. */
export const SK_JOBS = {
  hero: { gun: '3 dice · up to Mid', gunTry: true },
  leader: { gun: '2 dice · up to Mid', gunTry: true, rules: [['Rally', 'Job action: friends within Short drop their Rattled markers.'], ['Orders', 'Once a round, one friend gets an extra action.']] },
  line: { gun: '3 dice · up to Long', gunTry: true },
  heavy: { gun: '5 dice · up to Long', gunTry: true, rules: [['Heavy gun', 'If it moves and then shoots, it rolls 2 dice fewer.', true], ['Splash', 'Every figure within 4 cm of the target gets a Rattled marker too.']] },
  sharp: { gun: '3 dice · up to Long', gunTry: true, rules: [['Long eye', 'Hits at Long on a 4 or more.'], ['Aimed shot', "When it aims, cover doesn't help the target."]] },
  spec: { gun: '2 dice · up to Mid', gunTry: true },
};
/** The same guns and traits as numbers, for the battle screen's dice (battlerules.js): keep both in step. */
export const GUNS = {
  hero: { dice: 3, reach: 1 }, leader: { dice: 2, reach: 1 }, line: { dice: 3, reach: 2 },
  heavy: { dice: 5, reach: 2 }, sharp: { dice: 3, reach: 2 }, spec: { dice: 2, reach: 1 },
}; // reach: 0 Short, 1 Mid, 2 Long
export const HEAVY_MOVED = 2; // a Heavy that moves, then shoots, rolls this many dice fewer
export const HERO_BOXES = 4;
export const TRAIT_FX = { rangers: { hit: 1 }, ember: { save: 1, saveBest: 3 }, tide: { dodge: 1 } }; // one easier to hit; to save, never better than 3; to be hit, one harder
/**
 * Each squad's one trait (Taylor 2026-12-21: a kid asked for squads that play more differently, kept
 * simple and even). The Rangers' guns hit one easier; the Ember Clan's saves are one easier, never
 * better than 3 (else a Clan figure in cover that takes cover would save on a 2). A dice simulation
 * of five troopers a side, with and without heroes, at close, middle and open tables, put the Rangers
 * at 43 to 51 wins in 100. The Tide Watch is one harder to hit (a 6 always hits): the same kind of
 * simulation with the battle screen's own rules put it at 47 to 53 wins in 100 against the Rangers and
 * 41 to 57 against the Clan. With the rules of 2026-12-23 (moving players, all six missions) every
 * pair of squads stays at 43 to 53. Printed on every card of the squad and on the missions page.
 */
export const SQUAD_TRAITS = {
  rangers: ['Ray guns', 'Every shot hits one easier: 3 or more, 2 at Short, 4 at Long. A 1 always misses.'],
  ember: ['Rock armor', 'Troopers save one easier: 4 or more, 3 in cover. Never better than 3.'],
  tide: ['Sea fog', 'Shots at it hit one worse: 5 or more, 4 at Short. A 6 always hits.'],
};

/** The squads' own Specialist and hero moves. */
export const SK_SQUAD = {
  rangers: {
    spec: [['Shield dome', 'Job action: put the dome marker touching it. Figures within 4 cm of the marker are in cover until its next turn.']],
    hero: [['Tunnel', 'Once a game, job action: it burrows and bursts up anywhere within Long. Every figure touching it gets a Rattled marker.']],
  },
  ember: {
    spec: [['Raise a wall', 'Job action: stand a wall within Short. It blocks moves and the stick until the Shaper\'s next turn.', true]],
    hero: [['Quake stomp', 'Once a game, job action: every figure within Short gets a Rattled marker, and the hero rolls 1 die at each.', true]],
  },
  tide: {
    spec: [['Moving wave', 'Job action: stand the wave within Short. It blocks moves and the stick until his next turn. Once, a friend who moves may roll it along, up to Short.', true]],
    hero: [['Light the lamp', 'Once a game, job action: every enemy within Short is dazzled and gets a Rattled marker.', true]],
  },
};

/** A figure card for Portal Skirmish. */
export function figureCard(squad, job) {
  const look = LOOK[squad];
  const recipe = recipeById(SQUAD_JOBS[squad][job]);
  const jd = SK_JOBS[job];
  const rules = [...(jd.rules || []), ...(SK_SQUAD[squad]?.[job] || [])];
  const hero = job === 'hero';
  const perks = perksOf(recipe);
  const soon = recipe?.later ? ' <small>(coming soon: use a stand-in)</small>' : '';
  const trait = SQUAD_TRAITS[squad];
  const lines = [
    trait ? `<li class="tg-trait"><b>${esc(trait[0])}:</b> ${esc(trait[1])} ${TRY}</li>` : '',
    hero ? `<li><b>Actions</b> 3 a turn</li><li><b>Big:</b> counts as two figures, and is never in cover. ${TRY}</li>` : '',
    `<li><b>Gun</b> ${esc(jd.gun)}${jd.gunTry ? ` ${TRY}` : ''}</li>`,
    ...rules.map(([n, w, t]) => `<li><b>${esc(n)}:</b> ${esc(w)}${t ? ` ${TRY}` : ''}</li>`),
    ...perks.map((p) => `<li class="tg-perk"><b>${esc(p.name)}</b> (${esc(p.matName)}): ${esc(p.words)}</li>`),
  ].join('');
  const boxes = Array.from({ length: hero ? HERO_BOXES : 2 }, () => '<i class="tg-box"></i>').join('');
  return `<article class="tg-card" style="--sq:${look.fill};--sql:${look.light}" data-squad="${squad}" data-job="${job}">
      <header class="tg-ch"><b>${esc(recipe?.name || '')}${soon}</b><span>${jobSign(job, look.dark)} ${JOB_NAME[job]}</span></header>
      <div class="tg-cb">${figurePic(recipe, 'tg-cpic')}<ul class="tg-stats">${lines}</ul></div>
      <footer class="tg-cf"><span>Hits</span>${boxes}<small>last box: beamed home till next round</small></footer>
    </article>`;
}

function skCardsPage(squad) {
  const sq = squadById(squad);
  return `${top('🌀', `${sq.name} cards`, 'Portal Skirmish. Cut out the cards. Tick a box in pencil for each hit that sticks, and rub them out after the game.')}
    <div class="tg-cards">${JOBS.map((j) => figureCard(squad, j)).join('')}</div>`;
}

/** The plan's missions, for a die roll: [name, set up, how to win]. */
export const MISSIONS = [
  ['Spark grab', 'Put the 5 Sparks across the middle of the table.', 'Touch a Spark and use an action to pick it up, then carry it to your own edge: 1 point. Beamed home? The Spark stays where the figure stood. First to 3.'],
  ['Hold the portal', 'Put the portal in the middle.', 'At the end of every round, the side with more figures within Short of it scores 1. First to 3.'],
  ['Rescue', 'Put the robot buddy in the middle.', 'Touch the buddy and use an action to take it along. Beamed home? The buddy stays where the figure stood. Walk it off your own edge to win.'],
  ['Beacons', 'Put the 3 beacons across the middle, arrows pointing sideways.', 'Touch a beacon and use an action to turn its arrow to your edge. At the end of every round, each beacon pointing at you scores 1. First to 7.'],
  ['Breakout', 'Nothing to put out.', 'Run! Each figure that gets off the far edge scores 1, and is back at your own edge next round. First to 3, but finish the round.'],
  ['Runaway portal', 'Keep the portal ready.', 'At the start of every round roll a die for where the portal jumps: 1 or 2 left, 3 or 4 middle, 5 or 6 right. At the end of the round, more figures within Short of it scores 1. First to 3.'],
];

function skRulesPage1() {
  return `${top('🌀', 'Portal Skirmish: rules', 'Portals have opened between the worlds. Squads race to grab the glowing Sparks that spill out. The mission decides who wins, so keep moving: shooting alone never scores. Portal Skirmish is only a working name.')}
    ${nameLine}
    <div class="tg-rules">
      <h2>Set up</h2>
      <ul>
        <li>A table about 70 cm square, with 3 to 6 books and boxes for cover.</li>
        <li>Both sides bring the same number of figures, 3 to 6. <b>A hero counts as two.</b> A younger player may take one extra trooper, or play 2 against 2 with a grown-up.</li>
        <li>No figure printed yet? Use its paper figure. A paper figure shoots from its edge, and the stick only needs to touch its edge. ${TRY}</li>
        <li>Roll a die for the mission (next page) and put out what it needs. Each side starts anywhere up to Mid from its own table edge. ${TRY}</li>
        <li>Same squad on both sides? One side puts a paper marker by each of its figures.</li>
      </ul>
      <h2>A round</h2>
      <ul>
        <li>Both players roll a die. The high roll goes first.</li>
        <li>Take turns: use one figure, then the other side uses one, until every figure has gone. If one side runs out, the other finishes its figures.</li>
        <li>At the end of the round, count the mission's points. Then every figure that was beamed home comes back, touching its own edge anywhere its player likes, with all its boxes clear. ${TRY}</li>
        <li>The first side to reach the mission's goal wins. Nobody has after round 5? More points wins.</li>
      </ul>
      <h2>Two actions</h2>
      <p>Each figure does two of these on its turn (a hero does three):</p>
      <ul>
        <li><b>Move</b> up to Mid (12 cm). Climbing and rough ground count double.</li>
        <li><b>Shoot</b>, once a turn.</li>
        <li><b>Aim:</b> add one die to this turn's shot.</li>
        <li><b>Job action:</b> see its card.</li>
      </ul>
      <p>Moving never spoils a shot. Only the Heavy rolls 2 dice fewer when it moves and then shoots. ${TRY}</p>
      <h2>Shooting</h2>
      <ol>
        <li>Hold the range stick from the tip of the gun to the target. If it can touch any part of the target without going through terrain, the shot is on. Because it starts at the real gun, the pose matters: a raised rifle fires over a low wall.</li>
        <li>The stick brushes terrain or another figure on the way? The target is <b>in cover</b>.</li>
        <li>The stick shows the range: Short to 6 cm, Mid to 12 cm, Long to 18 cm. Farther is out of range.</li>
        <li>Roll the gun's dice. Each die <b>hits on a 4 or more</b>: 3 or more at Short, 5 or more at Long.</li>
        <li>The target rolls a die for each hit and <b>saves it on a 5 or more</b>, or a 4 or more in cover.</li>
        <li>Each hit not saved <b>sticks</b>: tick a box on its card. A trooper has 2 boxes, a hero 4. At its last box it is <b>beamed home</b>: off the table until next round. Nobody is ever killed.</li>
      </ol>
      <h2>Rattled</h2>
      <p>A figure that is shot at gets a Rattled marker, hit or not. With two it gets only one action. After its turn it drops them all; a Leader's Rally takes them off sooner. ${TRY}</p>
      <h2>Heroes</h2>
      <p>A hero has three actions, four hit boxes and a move of its own. It is too big to hide, so it is never in cover, and it counts as two figures: when you match the sides and when you count who is near a portal. ${TRY} It joins once its squad has three troopers printed, so most games start without one.</p>
    </div>`;
}

function skRulesPage2() {
  const missions = MISSIONS.map(([n, set, win], i) => `<tr><td class="tg-die">${i + 1}</td><th>${esc(n)}</th><td>${esc(set)} ${esc(win)}</td></tr>`).join('');
  const perks = Object.entries(PERKS).map(([m, [n, w]]) => `<tr><th>${esc(matById(m)?.name || m)}</th><td><b>${esc(n)}:</b> ${esc(w)}${m === 'prism' ? ' A Prism figure counts as two when the sides are matched.' : ''}</td></tr>`).join('');
  const traits = KIT_SQUADS.filter((sq) => SQUAD_TRAITS[sq]).map((sq) => `<tr><th>${esc(squadById(sq).name)}</th><td><b>${esc(SQUAD_TRAITS[sq][0])}:</b> ${esc(SQUAD_TRAITS[sq][1])}</td></tr>`).join('');
  const track = [1, 2, 3, 4, 5, 6].map((r) => `<tr><th>Round ${r}</th><td></td><td></td></tr>`).join('');
  return `${top('🌀', 'Missions and perks', 'Portal Skirmish. Roll a die before the game for the mission. Reach its goal first and you win. If nobody has after round 5, the side with more points wins. A tie? One more round.')}
    <table class="tg-tab tg-missions"><thead><tr><th>🎲</th><th>Mission</th><th>Set up and how to win</th></tr></thead><tbody>${missions}</tbody></table>
    <div class="tg-two">
      <div>
        <h2>Squad traits</h2>
        <p>Each squad fights its own way. ${TRY} It is on every card too.</p>
        <table class="tg-tab tg-traits">${traits}</table>
        <h2>Crafted gear: perks</h2>
        <p>The materials in a figure's recipe show on it and give a small perk. Every figure of a squad has its squad's own material, so only the other special ones count. ${TRY} Each card shows its perks.</p>
        <table class="tg-tab">${perks}</table>
        <p>The pose is only a look: pick the one you like best.</p>
      </div>
      <div>
        <h2>Score</h2>
        <table class="tg-tab tg-track"><thead><tr><th></th><th>Side 1</th><th>Side 2</th></tr></thead><tbody>${track}</tbody></table>
        <p class="tg-note">This is a test game. Rules marked ${TRY} are new. If a rule doesn't work, cross it out, write what worked, and tell a grown-up, so it can be fixed before more figures are printed.</p>
      </div>
    </div>`;
}

/** The range stick: 18 cm, Short, Mid and Long, with a tick every centimeter. */
export function rangeStickSvg() {
  let out = `<svg class="tg-stick" viewBox="0 0 1800 160" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Range stick, 18 centimeters">`;
  [['#b2f2bb', 'Short'], ['#ffec99', 'Mid'], ['#ffc9c9', 'Long']].forEach(([c, t], n) => {
    out += `<rect x="${n * 600}" y="0" width="600" height="160" fill="${c}"/>`;
    out += `<text x="${n * 600 + 300}" y="100" font-size="64" font-family="sans-serif" font-weight="800" text-anchor="middle" fill="${INK}">${t}</text>`;
  });
  for (let cm = 1; cm < 18; cm += 1) out += `<path d="M${cm * 100} 0v${cm % 6 ? 26 : 160}" stroke="${INK}" stroke-width="${cm % 6 ? 4 : 8}"/>`;
  out += `<path d="M400 160v-40" stroke="${INK}" stroke-width="6"/><text x="412" y="150" font-size="26" font-family="sans-serif" font-weight="700" fill="${INK}">4 cm</text>`;
  out += `<text x="16" y="150" font-size="26" font-family="sans-serif" font-weight="700" fill="${INK}">gun end</text>`;
  out += `<rect x="2" y="2" width="1796" height="156" fill="none" stroke="${INK}" stroke-width="4"/>`;
  return `${out}</svg>`;
}

function skFiguresPage() {
  const sticks = `<div class="tg-sticks"><div class="tg-cutout tg-stickcut">${rangeStickSvg()}</div><div class="tg-cutout tg-stickcut">${rangeStickSvg()}</div></div>`;
  const calib = '<div class="tg-calib"><i></i><span>This line is 10 cm. If it isn\'t, print again at 100% (actual size).</span></div>';
  const squad = (sq) => `<h3 class="tg-sqh" style="--sq:${LOOK[sq].fill}">${esc(squadById(sq).name)} (${LOOK[sq].side})</h3>
      <div class="tg-pieces tg-tight">${JOBS.map((j) => `<div class="tg-cutout tg-p30">${pieceSvg(sq, j)}</div>`).join('')}</div>`;
  return `${top('🌀', 'Sticks and paper figures', 'Portal Skirmish. Glue the sticks onto card so they stay straight. Cut out a paper figure for each one you have not printed yet.')}
    ${sticks}${calib}
    ${KIT_SQUADS.map(squad).join('')}`;
}

/** The stones of a paper wall: three rows on each half, every other row shifted half a stone. */
function wallBricks() {
  let out = '';
  for (let h = 0; h < 2; h += 1) {
    for (let r = 0; r < 3; r += 1) {
      for (let c = -1; c < 5; c += 1) {
        const x0 = Math.max(4, 4 + c * 38 + (r % 2) * 19);
        const x1 = Math.min(156, 4 + c * 38 + (r % 2) * 19 + 34);
        if (x1 - x0 > 4) out += `<rect x="${x0}" y="${h * 40 + 4 + r * 12}" width="${x1 - x0}" height="10" rx="1.5" fill="#78716c" stroke="${INK}" stroke-width="0.8"/>`;
      }
    }
  }
  return out;
}

/** A paper wave to fold: water rising to a foam crest on each half, the back one upside down. */
function waveHalves() {
  const half = '<path d="M0 40V14q10 -13 20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0V40Z" fill="#22b8cf"/><path d="M0 14q10 -13 20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0" fill="none" stroke="#fff" stroke-width="5"/><path d="M0 30q10 -8 20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0" fill="none" stroke="#99e9f2" stroke-width="2"/>';
  return `<g transform="translate(0 40)">${half}</g><g transform="translate(0 40) scale(1 -1)">${half}</g>`;
}

function skMarkersPage() {
  const disc = (inner, cls, n, what) => Array.from({ length: n }, () => `<div class="tg-cutout ${cls}"><svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${what}">${inner}</svg></div>`).join('');
  const ring = (fill) => `<circle cx="50" cy="50" r="48" fill="${fill}" stroke="${INK}" stroke-width="2"/>`;
  const word = (t, y = 88, size = 12) => `<text x="50" y="${y}" font-size="${size}" font-family="sans-serif" font-weight="800" text-anchor="middle" fill="${INK}">${t}</text>`;
  const rattledM = `${ring('#ffe066')}<path d="M18 52l12 -16l12 24l12 -24l12 24l12 -16" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>${word('Rattled', 84, 13)}`;
  const sparkM = `${ring('#f3d9fa')}${spark(50, 46, 32)}`;
  const beaconM = `${ring('#e9ecef')}<path d="M50 4L60 20H40Z" fill="${INK}"/>${beacon(50, 52, 40)}${word('beacon', 92, 11)}`;
  const robotM = `${ring('#e7f5ff')}${robot(50, 52, 26)}${word('buddy', 92, 11)}`;
  const portalM = `${portal(50, 50, 44)}`;
  const domeM = `${ring('#d0ebff')}<path d="M18 66a32 32 0 0 1 64 0z" fill="#a5d8ff" stroke="#1c7ed6" stroke-width="4"/><path d="M14 66h72" stroke="${INK}" stroke-width="4"/>${word('dome', 88, 13)}`;
  const wall = `<div class="tg-cutout tg-wall"><svg viewBox="0 0 160 80" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Wall to fold"><rect x="1" y="1" width="158" height="78" fill="#a8a29e" stroke="${INK}" stroke-width="1.5"/>${wallBricks()}<path d="M0 40H160" stroke="${INK}" stroke-width="1.2" stroke-dasharray="4 3"/></svg></div>`;
  const wave = `<div class="tg-cutout tg-wall"><svg viewBox="0 0 160 80" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Wave to fold"><rect width="160" height="80" fill="#0b7285"/>${waveHalves()}<rect x="1" y="1" width="158" height="78" fill="none" stroke="${INK}" stroke-width="1.5"/><path d="M0 40H160" stroke="${INK}" stroke-width="1.2" stroke-dasharray="4 3"/></svg></div>`;
  return `${top('🌀', 'Markers', 'Portal Skirmish. Cut them all out. Fold the walls and the wave along their dashed lines so they stand up.')}
    <h3 class="tg-sqh">Rattled markers</h3><div class="tg-pieces">${disc(rattledM, 'tg-p20', 12, 'Rattled marker')}</div>
    <h3 class="tg-sqh">For the missions: Sparks, beacons, the robot buddy and the portal</h3>
    <div class="tg-pieces">${disc(sparkM, 'tg-p22', 5, 'Spark')}${disc(beaconM, 'tg-p26', 3, 'Beacon')}${disc(robotM, 'tg-p30', 1, 'Robot buddy')}${disc(portalM, 'tg-p40', 1, 'Portal')}</div>
    <h3 class="tg-sqh">For the Specialists: the Rangers' shield dome, the Stone Shaper's walls and the Wavewright's wave</h3>
    <div class="tg-pieces">${disc(domeM, 'tg-p26', 1, 'Shield dome')}${wall}${wall}${wave}</div>`;
}

/** Portal Skirmish's extra printed pages: rules, missions, the squads' cards, sticks and figures, markers. */
export function skirmishPages() {
  return [skRulesPage1(), skRulesPage2(), ...KIT_SQUADS.map(skCardsPage), skFiguresPage(), skMarkersPage()];
}
