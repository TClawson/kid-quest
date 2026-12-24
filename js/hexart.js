// The pictures of the Portal Skirmish map: one drawing of each kind of hex, used for the printed big
// tiles (real size), the guide's step pictures and the battle screen's map, so what lies on the table
// and what is on the screen look the same. Plain SVG strings. Hexes have flat tops, s is a side.

import { TILES, STEPS, KIND, layout } from './hexmap.js';

const INK = '#2a1838';
const H = Math.sqrt(3) / 2;
const f = (n) => Math.round(n * 100) / 100;
/** The corners of a hex. */
export const corners = (x, y, s) => [[1, 0], [0.5, H], [-0.5, H], [-1, 0], [-0.5, -H], [0.5, -H]].map(([a, b]) => `${f(x + a * s)},${f(y + b * s)}`).join(' ');

/** Each big tile's own ground color, so it is quick to find on the table. */
export const GROUND = { A: '#e3f1c8', B: '#fdeec0', C: '#d9edf7', D: '#f8dfd3', E: '#e9e0f7', F: '#d5f0e6', G: '#f3e3ee' };

const tree = (x, y, k) => `<path d="M${f(x)} ${f(y - 15 * k)}l${f(9 * k)} ${f(13 * k)}h${f(-4 * k)}l${f(6 * k)} ${f(9 * k)}h${f(-22 * k)}l${f(6 * k)} ${f(-9 * k)}h${f(-4 * k)}z" fill="#3f9b4b" stroke="${INK}" stroke-width="${f(1.6 * k)}" stroke-linejoin="round"/><path d="M${f(x)} ${f(y + 7 * k)}v${f(6 * k)}" stroke="#7a4a21" stroke-width="${f(4 * k)}"/>`;
const rock = (x, y, k) => `<path d="M${f(x - 30 * k)} ${f(y + 18 * k)}l${f(5 * k)} ${f(-22 * k)}l${f(15 * k)} ${f(-14 * k)}l${f(18 * k)} ${f(4 * k)}l${f(15 * k)} ${f(13 * k)}l${f(6 * k)} ${f(19 * k)}z" fill="#8d95a0" stroke="${INK}" stroke-width="${f(2.4 * k)}" stroke-linejoin="round"/><path d="M${f(x - 25 * k)} ${f(y - 4 * k)}l${f(15 * k)} ${f(-14 * k)}l${f(18 * k)} ${f(4 * k)}l${f(-12 * k)} ${f(12 * k)}z" fill="#c3c9d1"/><path d="M${f(x - 4 * k)} ${f(y - 2 * k)}l${f(3 * k)} ${f(20 * k)}M${f(x + 8 * k)} ${f(y - 14 * k)}l${f(15 * k)} ${f(13 * k)}" fill="none" stroke="#5b636e" stroke-width="${f(1.8 * k)}"/>`;
const gate = (x, y, k) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(24 * k)}" fill="#efe8ff" stroke="#7048e8" stroke-width="${f(4 * k)}"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(15 * k)}" fill="none" stroke="#b197fc" stroke-width="${f(3 * k)}" stroke-dasharray="${f(9 * k)} ${f(5 * k)}"/>`;
const tuft = (x, y, k) => `<path d="M${f(x - 4 * k)} ${f(y)}l${f(-2 * k)} ${f(-6 * k)}M${f(x)} ${f(y)}v${f(-8 * k)}M${f(x + 4 * k)} ${f(y)}l${f(2 * k)} ${f(-6 * k)}" stroke="${INK}" stroke-opacity="0.28" stroke-width="${f(1.8 * k)}" stroke-linecap="round" fill="none"/>`;

/** What is drawn on a hex of a kind, in the middle of (x, y). */
export function hexPicture(kind, x, y, s) {
  const k = s / 50;
  if (kind === 'forest') return tree(x - 19 * k, y - 8 * k, k) + tree(x + 19 * k, y - 8 * k, k) + tree(x, y + 2 * k, k * 1.15);
  if (kind === 'rock') return rock(x, y, k);
  if (kind === 'gate') return gate(x, y, k);
  return tuft(x - 18 * k, y - 12 * k, k) + tuft(x + 20 * k, y + 4 * k, k);
}
const base = (kind, tile) => (kind === 'rock' ? '#cfd3d9' : kind === 'forest' ? '#bfe3a8' : GROUND[tile]);

const hexName = (id, x, y, s) => `<text x="${f(x)}" y="${f(y + s * 0.78)}" font-size="${f(s * 0.27)}" font-family="sans-serif" font-weight="800" text-anchor="middle" fill="${INK}" stroke="#fff" stroke-width="${f(s * 0.08)}" stroke-linejoin="round" paint-order="stroke">${id}</text>`;
/** One hex: its ground, its picture and its name. */
export function hexSvg(id, kind, x, y, s, { name = true } = {}) {
  return `<polygon points="${corners(x, y, s)}" fill="${base(kind, id[0])}" stroke="${INK}" stroke-opacity="0.45" stroke-width="${f(s * 0.03)}"/>${hexPicture(kind, x, y - s * 0.08, s)}${name ? hexName(id, x, y, s) : ''}`;
}

/** A big tile to print and cut out: seven hexes, 60 mm across each (the drawing is in millimeters). */
export const HEX_MM = 60;
export function tileSvg(tile) {
  const s = HEX_MM / Math.sqrt(3);
  const w = 5 * s; const h = 3 * HEX_MM;
  const at = (n) => { const [q, r] = n === 1 ? [0, 0] : STEPS[n - 2]; return [w / 2 + 1.5 * q * s, h / 2 + HEX_MM * (r + q / 2)]; };
  let out = `<svg class="tg-bigtile" viewBox="-1 -1 ${f(w + 2)} ${f(h + 2)}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Map tile ${tile}">`;
  for (let n = 1; n <= 7; n += 1) out += hexSvg(tile + n, KIND[n === 1 ? 'G' : TILES[tile][n - 2]], ...at(n), s);
  return `${out}<path d="${outline([1, 2, 3, 4, 5, 6, 7].map(at), s)}" fill="none" stroke="${INK}" stroke-width="1.2" stroke-linecap="round"/></svg>`;
}
/** The line around a group of hexes: every side that only one of them has. */
export function outline(mids, s) {
  const sides = new Map();
  for (const [x, y] of mids) {
    const p = corners(x, y, s).split(' ');
    p.forEach((a, i) => {
      const b = p[(i + 1) % 6];
      const [[ax, ay], [bx, by]] = [a, b].map((t) => t.split(',').map(Number));
      const k = `${Math.round((ax + bx) * 2)},${Math.round((ay + by) * 2)}`;
      if (sides.has(k)) sides.set(k, null); else sides.set(k, `M${a}L${b}`);
    });
  }
  return [...sides.values()].filter(Boolean).join('');
}

/**
 * The whole map. o: { s (a hex's side), names, over(cell, x, y) (what to draw on a hex), edge: [color, color]
 * (each side's color round its home tiles), top (drawn over everything), attrs(cell) }.
 */
export const MAP_BOX = (s) => [-7.15 * s, -7.1 * s, 14.3 * s, 14.2 * s];
export function mapSvg(map, { s = 50, names = true, over = () => '', edge = null, top = '', attrs = () => '', cls = 'hx-map' } = {}) {
  const L = layout(map);
  let out = `<svg class="${cls}" viewBox="${MAP_BOX(s).map(f).join(' ')}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="The map">`;
  for (const c of L.list) out += `<g ${attrs(c)}>${hexSvg(c.id, c.kind, c.x * s, c.y * s, s, { name: false })}${over(c, c.x * s, c.y * s)}${names ? hexName(c.id, c.x * s, c.y * s, s) : ''}</g>`;
  map.t.forEach((t, place) => {
    const color = edge && (place < 2 ? edge[0] : place > 4 ? edge[1] : null);
    const d = outline(L.list.filter((c) => c.place === place).map((c) => [c.x * s, c.y * s]), s);
    out += `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${f(s * 0.09)}" stroke-linecap="round" pointer-events="none"/>${color ? `<path d="${d}" fill="none" stroke="${color}" stroke-width="${f(s * 0.055)}" stroke-linecap="round" pointer-events="none"/>` : ''}`;
  });
  return `${out}${top}</svg>`;
}
