// Starboard's board on the battle screen (battle.js), when a kid plays against the robot: the chess board
// as the kid sees it from their own seat, with letters and numbers on the edges, the pieces, the
// craters, what can be tapped, and the robot's move as an arrow. Also the words of the robot's moves.
// Pure: SVG strings and words.

import * as SB from './starboard.js';
import { figurePic, crater, glyph } from './tablegames.js';
import { recipeById } from './craftrecipes.js';

const INK = '#2a1838';
const C = 100; // a square's side in the drawing
const EDGE = 40;

const arrow = (x1, y1, x2, y2, color) => {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const n = Math.round;
  const wing = (t) => `${n(x2 - Math.cos(a + t) * 34)} ${n(y2 - Math.sin(a + t) * 34)}`;
  const line = `M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}M${wing(0.55)}L${n(x2)} ${n(y2)}L${wing(-0.55)}`;
  return `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${line}" stroke="${INK}" stroke-width="20"/><path d="${line}" stroke="${color}" stroke-width="11"/></g>`;
};

/**
 * The board. seat: the side at the bottom. looks: the two sides' colors. o: { pick, go, aim: lists of
 * squares to tap, up: the square of the piece that goes, path: where it has jumped so far, order: the
 * robot's move, hide: a side whose pieces stay behind the book }. A square to tap has data-b="sq:<n>".
 */
export function starboardMap(b, seat, looks, o = {}) {
  const col = (s) => (seat ? 7 - (s % 8) : s % 8);
  const row = (s) => (seat ? s >> 3 : 7 - (s >> 3));
  const mid = (s) => [EDGE + (col(s) + 0.5) * C, (row(s) + 0.5) * C];
  const size = EDGE + 8 * C;
  const has = (list, s) => Boolean(list?.includes(s));
  let out = `<svg class="bt-map sb-map" viewBox="-6 -6 ${size + 12} ${size + 12}" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="The board">`;
  out += `<rect x="-6" y="-6" width="${size + 12}" height="${size + 12}" rx="10" fill="#6b4a2f"/>`;
  for (let s = 0; s < 64; s += 1) {
    const [x, y] = mid(s);
    const box = (fill, more = '') => `<rect x="${x - C / 2}" y="${y - C / 2}" width="${C}" height="${C}" fill="${fill}" ${more}/>`;
    const tap = has(o.pick, s) || has(o.go, s) || has(o.aim, s);
    let g = box((col(s) + row(s)) % 2 ? '#c49a6c' : '#f2e2c4');
    if (o.zone?.(s)) g += box('#74c0fc', 'fill-opacity="0.35"');
    if (o.up === s) g += box('#ffd43b', 'fill-opacity="0.75"');
    if (has(o.go, s)) g += box('#40c057', 'fill-opacity="0.6" class="hx-go"');
    if (has(o.aim, s)) g += box('#fa5252', 'fill-opacity="0.7" class="hx-aim"');
    if (has(o.path, s)) g += box('#ffd43b', 'fill-opacity="0.45"');
    if (b.craters.includes(s)) g += crater(x, y, C);
    out += `<g ${tap ? `data-b="sq:${s}" class="hx-tap"` : ''}>${g}</g>`;
  }
  for (let i = 0; i < 8; i += 1) {
    const text = (x, y, t) => `<text x="${x}" y="${y}" font-size="32" font-family="sans-serif" font-weight="800" text-anchor="middle" fill="#fff3d6">${t}</text>`;
    out += text(EDGE / 2 - 2, (7 - i + 0.5) * C + 11, i + 1) + text(EDGE + (i + 0.5) * C, 8 * C + 32, 'ABCDEFGH'[i]);
  }
  out += '<g pointer-events="none">';
  const p = SB.positionOf(b);
  const men = b.figs.filter((f) => f.sq != null && !f.out && !f.away && f.side !== o.hide).sort((f, g) => row(f.sq) - row(g.sq));
  const hot = b.phase === 'turn' ? SB.inRays(p) : [];
  for (const f of men) {
    const [x, y] = mid(f.sq);
    const look = looks[f.side];
    if (b.phase === 'turn' && SB.raySafe(p, SB.numberOf(f))) out += `<circle cx="${x}" cy="${y}" r="47" fill="#a5d8ff" fill-opacity="0.5" stroke="#1c7ed6" stroke-width="4"/>`;
    if (hot.includes(SB.numberOf(f))) out += `<circle class="sb-hot" cx="${x}" cy="${y}" r="46" fill="none" stroke="#e03131" stroke-width="6" stroke-dasharray="16 9"/>`;
    out += `<ellipse cx="${x}" cy="${y + 30}" rx="38" ry="15" fill="${look.fill}" stroke="${INK}" stroke-width="3"/>`;
    out += figurePic(recipeById(f.r)).replace('<svg ', `<svg x="${x - 38}" y="${y - 54}" width="76" height="95" `);
    out += `<g transform="translate(${x + 30} ${y + 30}) scale(16)"><circle r="1.05" fill="${look.fill}" stroke="${INK}" stroke-width="0.16"/>${f.job === 'heavy' && f.side !== seat ? `<g transform="rotate(180)">${glyph(f.job)}</g>` : glyph(f.job)}</g>`;
  }
  if (o.hide != null) out += `<rect x="${EDGE}" y="${1.62 * C}" width="${8 * C}" height="${0.38 * C}" rx="6" fill="#c0392b" stroke="${INK}" stroke-width="5"/><text x="${EDGE + 4 * C}" y="${1.89 * C}" font-size="28" font-family="sans-serif" font-weight="800" text-anchor="middle" fill="#fff">the robot sets up behind its book</text>`;
  if (o.order) {
    const from = mid(SB.figAt(b, o.order.i).sq);
    let at = from;
    for (const s of SB.tapsOf(p, o.order)) { const to = mid(s); out += arrow(...at, ...to, o.order.ray ? '#ff6b6b' : '#ffd43b'); at = to; }
  }
  return `${out}</g></svg>`;
}

/** The robot's move as an order for the kid who moves its pieces: { words, small, go (the button) }. name(f): safe for HTML. */
export function moveWords(b, m, seat, name) {
  const p = SB.positionOf(b);
  const f = SB.figAt(b, m.i);
  const at = (s) => SB.squareName(s, seat);
  const taken = m.take.map((x) => `your ${name(SB.figAt(b, x))}`).join(' and ');
  const small = [
    m.take.length ? `It takes ${taken}. Take ${m.take.length > 1 ? 'them' : 'it'} off the board.` : '',
    !m.ray && SB.isFar(m.to, f.side) ? (f.job === 'hero' ? 'Its hero is across!' : 'It got across! Take it off: the rescue ship picks it up.') : '',
  ].filter(Boolean).join(' ');
  if (m.ray) return { words: `The ${name(f)} on ${at(f.sq)} fires at ${at(p.at[m.take[0]])}!`, small, go: 'Done!' };
  if (m.via) return { words: `The ${name(f)} jumps from ${[f.sq, ...m.via].map(at).join(' to ')}.`, small, go: 'Jumped!' };
  return { words: `Move the ${name(f)} from ${at(f.sq)} to ${at(m.to)}.`, small, go: 'Moved!' };
}
