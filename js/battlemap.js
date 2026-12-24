// Portal Skirmish's map on the battle screen (battle.js): the hexes the kids laid on the table, with
// everything the screen knows about: who stands where, the walls, the mission's things, where the
// figure up now can go, whom it can shoot, and the computer player's order as an arrow. Also the
// words of those orders. Pure: SVG strings and words from the battle's state.

import * as R from './battlerules.js';
import { mapSvg, corners } from './hexart.js';
import { figurePic } from './tablegames.js';
import { recipeById } from './craftrecipes.js';

const INK = '#2a1838';
const S = 50; // a hex's side in the drawing
const f1 = (n) => String(Math.round(n * 10) / 10);

const star = (x, y, r) => `<path d="M${f1(x)} ${f1(y - r)}Q${f1(x + r * 0.15)} ${f1(y - r * 0.15)} ${f1(x + r)} ${f1(y)}Q${f1(x + r * 0.15)} ${f1(y + r * 0.15)} ${f1(x)} ${f1(y + r)}Q${f1(x - r * 0.15)} ${f1(y + r * 0.15)} ${f1(x - r)} ${f1(y)}Q${f1(x - r * 0.15)} ${f1(y - r * 0.15)} ${f1(x)} ${f1(y - r)}Z" fill="#ffd43b" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>`;
const robot = (x, y, r) => `<path d="M${f1(x)} ${f1(y - r)}v${f1(-r * 0.5)}" stroke="${INK}" stroke-width="2.6"/><circle cx="${f1(x)}" cy="${f1(y - r * 1.55)}" r="${f1(r * 0.2)}" fill="#ff6b6b" stroke="${INK}" stroke-width="1.6"/><rect x="${f1(x - r)}" y="${f1(y - r)}" width="${f1(r * 2)}" height="${f1(r * 1.7)}" rx="${f1(r * 0.4)}" fill="#ced4da" stroke="${INK}" stroke-width="2.6"/><circle cx="${f1(x - r * 0.42)}" cy="${f1(y - r * 0.3)}" r="${f1(r * 0.24)}" fill="#339af0" stroke="${INK}" stroke-width="1.4"/><circle cx="${f1(x + r * 0.42)}" cy="${f1(y - r * 0.3)}" r="${f1(r * 0.24)}" fill="#339af0" stroke="${INK}" stroke-width="1.4"/><path d="M${f1(x - r * 0.4)} ${f1(y + r * 0.25)}q${f1(r * 0.4)} ${f1(r * 0.3)} ${f1(r * 0.8)} 0" fill="none" stroke="${INK}" stroke-width="2"/>`;
const beacon = (x, y, color) => `<path d="M${f1(x - 11)} ${f1(y + 16)}L${f1(x - 6)} ${f1(y - 12)}H${f1(x + 6)}L${f1(x + 11)} ${f1(y + 16)}Z" fill="${color || '#adb5bd'}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><circle cx="${f1(x)}" cy="${f1(y - 18)}" r="8" fill="${color ? '#ffd43b' : '#f1f3f5'}" stroke="${INK}" stroke-width="2.6"/>`;
/** Where the runaway portal opens next round. */
const soon = (x, y) => `<rect x="${f1(x - 27)}" y="${f1(y - 13)}" width="54" height="26" rx="13" fill="#7048e8" stroke="${INK}" stroke-width="3"/><text x="${f1(x)}" y="${f1(y + 6)}" text-anchor="middle" font-size="17" font-weight="800" fill="#fff">next</text>`;
const portal = (x, y) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="30" fill="#7048e8" stroke="${INK}" stroke-width="3"/><circle cx="${f1(x)}" cy="${f1(y)}" r="21" fill="#b197fc"/><circle cx="${f1(x)}" cy="${f1(y)}" r="11" fill="#fff"/>`;
const wall = (x, y, wave) => (wave
  ? `<path d="M${f1(x - 34)} ${f1(y + 18)}V${f1(y - 6)}q8.5 -20 17 0t17 0t17 0t17 0V${f1(y + 18)}Z" fill="#22b8cf" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M${f1(x - 26)} ${f1(y + 6)}q6.5 -8 13 0t13 0t13 0t13 0" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`
  : `<rect x="${f1(x - 34)}" y="${f1(y - 20)}" width="68" height="36" fill="#8d7768" stroke="${INK}" stroke-width="3"/><path d="M${f1(x - 34)} ${f1(y - 8)}h68M${f1(x - 34)} ${f1(y + 4)}h68M${f1(x - 12)} ${f1(y - 20)}v12M${f1(x + 14)} ${f1(y - 20)}v12M${f1(x)} ${f1(y - 8)}v12M${f1(x - 24)} ${f1(y - 8)}v12M${f1(x + 24)} ${f1(y - 8)}v12M${f1(x - 12)} ${f1(y + 4)}v12M${f1(x + 14)} ${f1(y + 4)}v12" stroke="${INK}" stroke-width="1.8"/>`);
const heart = (x, y, on) => `<path d="M${f1(x)} ${f1(y + 5)}l-6 -6a3.4 3.4 0 0 1 6 -4a3.4 3.4 0 0 1 6 4z" fill="${on ? '#e03131' : '#8a819c'}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>`;

const door = (x, y) => `<path d="M${f1(x - 19)} ${f1(y + 22)}V${f1(y - 14)}a19 19 0 0 1 38 0V${f1(y + 22)}Z" fill="#7048c8" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M${f1(x - 13)} ${f1(y + 17)}V${f1(y - 13)}a13 13 0 0 1 13 -13V${f1(y + 17)}Z" fill="#4dabf7"/><path d="M${f1(x + 13)} ${f1(y + 17)}V${f1(y - 13)}a13 13 0 0 0 -13 -13V${f1(y + 17)}Z" fill="#ffd43b"/><path d="M${f1(x - 13)} ${f1(y - 4)}l13 -8l13 8M${f1(x - 13)} ${f1(y + 10)}l13 -8l13 8M${f1(x)} ${f1(y - 26)}V${f1(y + 17)}" fill="none" stroke="${INK}" stroke-width="2"/>`;
// the Seedkeeper's tree: leaves around the feet of the friend it lifts
const tree = (x, y) => `<path d="M${f1(x - 44)} ${f1(y + 16)}q4 -20 20 -14q6 -14 24 -14t24 14q16 -6 20 14q-6 16 -20 12q-8 10 -24 10t-24 -10q-14 4 -20 -12z" fill="#74a312" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M${f1(x - 32)} ${f1(y + 16)}q8 -8 14 0M${f1(x + 18)} ${f1(y + 16)}q8 -8 14 0" fill="none" stroke="#c0eb75" stroke-width="3" stroke-linecap="round"/>`;
/** What a Specialist has put up, in a word: its marker on the table. */
export const upName = (f) => ({ wall: 'wall', wave: 'wave', lift: 'tree', door: 'doors' }[R.jobAction(f)?.kind] || 'dome');

/** A figure on its hex: a base in its side's color, its own picture, its hearts and what it carries. */
function figure(b, f, x, y, look, up) {
  const pic = figurePic(recipeById(f.r)).replace('<svg ', `<svg x="${f1(x - 38)}" y="${f1(y - 68)}" width="76" height="95" `);
  let out = R.lifted(b, f) ? tree(x, y + 6) : '';
  out += `<ellipse cx="${f1(x)}" cy="${f1(y + 14)}" rx="34" ry="14" fill="${look.fill}" stroke="${up ? '#ffd43b' : INK}" stroke-width="${up ? 6 : 3}"/>`;
  if (f.up && !f.wall && !f.lift && !f.door) out += `<ellipse cx="${f1(x)}" cy="${f1(y - 8)}" rx="41" ry="40" fill="#74c0fc" fill-opacity="0.35" stroke="#1c7ed6" stroke-width="3"/>`;
  out += `<g${f.done ? ' opacity="0.7"' : ''}>${pic}</g>`;
  for (let i = 0; i < f.max; i += 1) out += heart(x + (i - (f.max - 1) / 2) * 13, y + 20, i < f.max - f.hits);
  if (f.door) out += `<g transform="translate(${f1(x - 30)} ${f1(y - 14)}) scale(0.62)">${door(0, 0)}</g>`;
  if (f.sparks) out += star(x + 27, y - 30, 14);
  if (b.buddy === f.id) out += robot(x + 27, y - 26, 12);
  return out;
}

const arrow = (x1, y1, x2, y2, color) => {
  const a = Math.atan2(y2 - y1, x2 - x1); const d = Math.hypot(x2 - x1, y2 - y1);
  const [ex, ey] = [x1 + Math.cos(a) * (d - 14), y1 + Math.sin(a) * (d - 14)];
  const wing = (t) => `${f1(ex - Math.cos(a + t) * 26)} ${f1(ey - Math.sin(a + t) * 26)}`;
  const line = `M${f1(x1)} ${f1(y1)}L${f1(ex)} ${f1(ey)}M${wing(0.55)}L${f1(ex)} ${f1(ey)}L${wing(-0.55)}`;
  return `<g pointer-events="none" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${line}" stroke="${INK}" stroke-width="15"/><path d="${line}" stroke="${color}" stroke-width="8"/></g>`;
};

/**
 * The battle's map. looks: the two sides' colors. o: { go: [hex ids to walk to], aim: [figure ids to
 * shoot at], pick: [figure ids that can be the one that goes], put: [hex ids for a job], shotAt: the figure aimed at now, order: the computer player's
 * step }. A hex that can be tapped carries data-b="hex:<id>".
 */
export function battleMap(b, looks, o = {}) {
  const L = R.board(b);
  const at = (id) => { const c = L.cells[id]; return [c.x * S, c.y * S]; };
  const up = b.turn && R.figOf(b, b.turn.f);
  const gates = R.middleGates(b).map((c) => c.id);
  const tap = new Set([...(o.go || []), ...(o.put || []), ...(o.aim || []).map((id) => R.figOf(b, id).at), ...(o.pick || []).map((id) => R.figOf(b, id).at)].filter(Boolean));
  const over = (c, x, y) => {
    let out = '';
    const mark = (color, fill, cls = '') => `<polygon class="${cls}" points="${corners(x, y, S * 0.9)}" fill="${color}" fill-opacity="${fill}" stroke="${color}" stroke-width="5"/>`;
    if (o.go?.includes(c.id)) out += mark('#2f9e44', 0.28, 'hx-go');
    if (o.put?.includes(c.id)) out += mark('#7048e8', 0.3, 'hx-go');
    const f = R.standsOn(b, c.id);
    if (f && (o.aim?.includes(f.id) || o.shotAt === f.id)) out += mark('#e03131', o.shotAt === f.id ? 0.55 : 0.3, 'hx-aim');
    if (f && f === up) out += mark('#ffd43b', 0.45);
    if (o.order?.to === c.id || o.order?.hex === c.id) out += mark('#ffd43b', 0.55, 'hx-go');
    const i = gates.indexOf(c.id);
    const lift = f ? [x - 27, y - 24] : [x, y - 4]; // a figure on it: the thing shows small, beside
    if (b.beacons && i >= 0) out += beacon(...lift, b.beacons[i] === null ? null : looks[b.beacons[i]].fill);
    if (b.spot != null && gates[b.spot] === c.id && !(b.mission === 'runaway' && b.phase !== 'turn')) out += portal(x, y - 4);
    else if (b.nextSpot != null && gates[b.nextSpot] === c.id && b.phase === 'turn') out += soon(...lift);
    const lying = (b.sparks || []).filter((id) => id === c.id).length;
    for (let k = 0; k < lying; k += 1) out += star(lift[0] + k * 16, lift[1], f ? 12 : 19);
    if (b.buddyAt === c.id) out += robot(...lift, f ? 11 : 17);
    const w = b.figs.find((y2) => y2.wall === c.id);
    if (w) out += wall(x, y - 4, R.jobAction(w).kind === 'wave');
    if (b.figs.some((y2) => y2.door === c.id && !y2.out)) out += f ? `<g transform="translate(${f1(x - 30)} ${f1(y - 8)}) scale(0.62)">${door(0, 0)}</g>` : door(x, y - 2);
    return out;
  };
  // the figures stand over the hexes, the lower ones in front; taps go through to the hex
  const men = b.figs.filter((f) => f.at && !f.out && !f.away).sort((a, c) => at(a.at)[1] - at(c.at)[1]);
  let top = `<g pointer-events="none">${men.map((f) => figure(b, f, ...at(f.at), looks[f.side], f === up)).join('')}</g>`;
  const from = up?.at || (o.order && R.figOf(b, o.order.f).at);
  const to = o.order?.to || (o.order?.do === 'job' && o.order.hex);
  if (from && to) top += arrow(...at(from), ...at(to), '#ffd43b');
  if (!from && to) { const [x, y] = at(to); const out = x < 0 ? -1 : 1; top += arrow(x + out * 95, y - 6, x + out * 12, y, '#ffd43b'); }
  const aimed = o.shotAt || o.order?.at;
  if (from && aimed) top += arrow(...at(from), ...at(R.figOf(b, aimed).at), '#ff6b6b');
  return mapSvg(b.map, { s: S, over, edge: [looks[0].fill, looks[1].fill], top, cls: 'bt-map', attrs: (c) => (tap.has(c.id) ? `data-b="hex:${c.id}" class="hx-tap"` : '') });
}

/**
 * The computer player's step as an order for whoever moves its figures: { words, small, go (the
 * button) }. name(f): a figure's name, already safe for HTML.
 */
export function orderWords(b, s, name) {
  const f = R.figOf(b, s.f);
  const me = name(f);
  const off = f.up && !(b.turn?.f === f.id && b.turn.acts) ? `Take its ${upName(f)} away first.` : '';
  const say = (words, go, small = '') => ({ words, go, small: [off, small].filter(Boolean).join(' ') });
  if (s.do === 'move') return f.at ? say(`Move the ${me} from ${f.at} to ${s.to}.`, 'Moved!') : say(`Put the ${me} on ${s.to}.`, 'Done!', 'It comes from beside the map.');
  if (s.do === 'fire') return say(`The ${me} shoots the ${name(R.figOf(b, s.at))}!`, '🎲 Roll its dice');
  if (s.do === 'mission') {
    return {
      grab: say(`The ${me} picks up the Spark on ${f.at}.`, 'Done!', 'Put the Spark on its base.'),
      buddy: say(`The ${me} takes the robot buddy along.`, 'Done!', 'Put the buddy next to it.'),
      beacon: say(`The ${me} turns the beacon on ${f.at}.`, 'Turned!', 'Point it to the robot’s side.'),
      escape: say(`The ${me} runs off the map!`, 'Done!', 'Take it off. It is back next round.'),
    }[s.id];
  }
  if (s.do === 'job') {
    const j = R.jobAction(f);
    return {
      dome: say(`The ${me} puts up its shield dome.`, 'Done!', 'Put the dome marker next to it.'),
      wall: say(`The ${me} raises a wall on ${s.hex}.`, 'Done!', 'Put a wall marker there.'),
      wave: say(`The ${me} sends a wave to ${s.hex}.`, 'Done!', 'Put the wave marker there.'),
      lift: say(`The ${me}'s tree lifts the ${name(R.standsOn(b, s.hex) || f)} on ${s.hex}.`, 'Done!', 'Put the tree marker next to it.'),
      door: say(`The ${me} opens two doors.`, 'Done!', `Put one next to it and the other on ${s.hex}.`),
      run: say(`Wild run! The ${me} gets 2 more actions.`, 'Go!'),
      fire: say(`The ${me} breathes fire across ${s.hex}!`, '🎲 Roll its dice', 'It reaches 3 hexes in a straight line.'),
      tunnel: say(`Tunnel! Move the ${me} from ${f.at} to ${s.hex}.`, 'Moved!'),
    }[j.kind] || say(`The ${me}: ${j.name}!`, '🎲 Roll its dice');
  }
  return say(`The ${me} stays where it is.`, 'OK');
}
