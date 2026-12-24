// Portal Skirmish's map while the table is set up (battle.js): the hexes to lay and the mission's things to
// put on them. It never shows a figure: once the battle starts the table is the only map. Also the words
// of the computer player's orders. Pure: SVG strings and words from the battle's state.

import * as R from './battlerules.js';
import { mapSvg } from './hexart.js';

const INK = '#2a1838';
const f1 = (n) => String(Math.round(n * 10) / 10);

const star = (x, y, r) => `<path d="M${f1(x)} ${f1(y - r)}Q${f1(x + r * 0.15)} ${f1(y - r * 0.15)} ${f1(x + r)} ${f1(y)}Q${f1(x + r * 0.15)} ${f1(y + r * 0.15)} ${f1(x)} ${f1(y + r)}Q${f1(x - r * 0.15)} ${f1(y + r * 0.15)} ${f1(x - r)} ${f1(y)}Q${f1(x - r * 0.15)} ${f1(y - r * 0.15)} ${f1(x)} ${f1(y - r)}Z" fill="#ffd43b" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>`;
const robot = (x, y, r) => `<path d="M${f1(x)} ${f1(y - r)}v${f1(-r * 0.5)}" stroke="${INK}" stroke-width="2.6"/><circle cx="${f1(x)}" cy="${f1(y - r * 1.55)}" r="${f1(r * 0.2)}" fill="#ff6b6b" stroke="${INK}" stroke-width="1.6"/><rect x="${f1(x - r)}" y="${f1(y - r)}" width="${f1(r * 2)}" height="${f1(r * 1.7)}" rx="${f1(r * 0.4)}" fill="#ced4da" stroke="${INK}" stroke-width="2.6"/><circle cx="${f1(x - r * 0.42)}" cy="${f1(y - r * 0.3)}" r="${f1(r * 0.24)}" fill="#339af0" stroke="${INK}" stroke-width="1.4"/><circle cx="${f1(x + r * 0.42)}" cy="${f1(y - r * 0.3)}" r="${f1(r * 0.24)}" fill="#339af0" stroke="${INK}" stroke-width="1.4"/><path d="M${f1(x - r * 0.4)} ${f1(y + r * 0.25)}q${f1(r * 0.4)} ${f1(r * 0.3)} ${f1(r * 0.8)} 0" fill="none" stroke="${INK}" stroke-width="2"/>`;
const beacon = (x, y) => `<path d="M${f1(x - 11)} ${f1(y + 16)}L${f1(x - 6)} ${f1(y - 12)}H${f1(x + 6)}L${f1(x + 11)} ${f1(y + 16)}Z" fill="#adb5bd" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><circle cx="${f1(x)}" cy="${f1(y - 18)}" r="8" fill="#f1f3f5" stroke="${INK}" stroke-width="2.6"/>`;
const portal = (x, y) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="30" fill="#7048e8" stroke="${INK}" stroke-width="3"/><circle cx="${f1(x)}" cy="${f1(y)}" r="21" fill="#b197fc"/><circle cx="${f1(x)}" cy="${f1(y)}" r="11" fill="#fff"/>`;
/** What a Specialist has put up, in a word: its marker on the table. */
export const upName = (f) => ({ wall: 'wall', wave: 'wave', lift: 'tree', door: 'doors' }[R.jobAction(f)?.kind] || 'dome');

/** The map to lay. looks: the two sides' colors. */
export function battleMap(b, looks) {
  const gates = R.middleGates(b).map((c) => c.id);
  const over = (c, x, y) => {
    const i = gates.indexOf(c.id);
    if (i < 0) return '';
    let out = '';
    if (b.beacons) out += beacon(x, y - 4);
    if (b.spot === i) out += portal(x, y - 4);
    if (b.sparks?.includes(c.id)) out += star(x, y - 4, 19);
    if (b.buddyAt === c.id) out += robot(x, y - 4, 17);
    return out;
  };
  return mapSvg(b.map, { s: 50, over, edge: [looks[0].fill, looks[1].fill], cls: 'bt-map' });
}

/**
 * The computer player's step (a shot comes with its dice instead: battle.js shotWords) as an order for whoever moves its figures: { words, small, go (the
 * button) }. name(f): a figure's name, already safe for HTML.
 */
export function orderWords(b, s, name) {
  const f = R.figOf(b, s.f);
  const me = name(f);
  const off = f.up && !(b.turn?.f === f.id && b.turn.acts) ? `Take its ${upName(f)} away first.` : '';
  const say = (words, go, small = '') => ({ words, go, small: [off, small].filter(Boolean).join(' ') });
  if (s.do === 'move') return f.at ? say(`Move the ${me} from ${f.at} to ${s.to}.`, 'Moved!') : say(`Put the ${me} on ${s.to}.`, 'Done!', 'It comes from beside the map.');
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
      run: say(`Wild run! The ${me} gets 1 more action.`, 'Go!'),
      fire: say(`The ${me} breathes fire across ${s.hex}!`, '🎲 Roll for it', 'It reaches 3 hexes in a straight line.'),
      tunnel: say(`Tunnel! Move the ${me} from ${f.at} to ${s.hex}.`, 'Moved!'),
    }[j.kind] || say(`The ${me}: ${j.name}!`, '🎲 Roll for it');
  }
  return say(`The ${me} stays where it is.`, 'OK');
}
