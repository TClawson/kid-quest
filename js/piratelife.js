// Buccaneer Bay's moving things (maplife.js runs them, one art pixel to one village pixel):
//
// - The treasure hunt: twelve patches of loose sand, a riddle on the parchment in the square, a chest a
//   day, and the jokes the brothers and sisters buried for each other (rules in piratehoard.js). The
//   loot is piled up in the mouth of Skull Rock; all of it makes a captain, whose own face flies on the ship.
// - The ship at the dock. Up in the crow's nest is a spyglass with one sight a day. The plank ends in one
//   of six silly dives, and the crabs hold up cards. In the cannon goes the buddy: tap when the bar is
//   full, and see where it lands (eight places, and a record in feet). The wheel turns, but she is tied up.
// - Bony Tony, in front of the cave, wants a sword fight: tap when his blade flashes. When he loses he
//   falls apart, and puts himself back together wrong.
// - The parrot on the parchment's post says pirate things, nearly right. The cook stirs, a pirate sleeps
//   in the hammock, a castaway reads the paper on his island, and by night a ghost ship comes to say boo.
//
// Each gag is a little script, as in keyslife.js: a generator that yields seconds to wait, or a function
// called every step until it returns true.

import { rng } from './treasure.js';
import { sounds } from './fx.js';
import { CAVE, MOORED, PR } from './pirateart.js';
import { DIGS, LOOT, PATCHES, gagOf, lootOf, patchOf, rankOf } from './piratehoard.js';
import { SHIP, INK, GHOSTLY, ship, flag, crab, tony, ghost, cannon, cutlass, tinted } from './krakenart.js';
import { WRONGS, cook, folk, lootPic, parrot, sight, thing, tonyBits, tonyWrong } from './piratesprites.js';
import { buddyCells } from './guidekit.js';

const FPS = 12.5;
const FONT = '10px "Jersey 10", monospace';
const CROSS = [[-4, -2], [2, -2], [-3, -1], [1, -1], [-1, 0], [-3, 1], [1, 1], [-4, 2], [2, 2]]; // X marks the spot
const SX = MOORED.x; const SY = MOORED.y;
const DECK = SY + SHIP.waist - 2; // the row the crew's feet are on, behind the rail
/** Where the buddy steps from the dock to the ship and back, and where things are on board. */
export const BOARD = { x: 197, y: 384 };
const ON = { x0: SX + 48, x1: SX + 122, gang: SX + 52, wheel: SX + 34, mast: SX + 64, plank: SX + 84, gun: SX + 108 };
const NEST = { x: SX + 64, y: SY + 10 };
const PLANK = { x: SX + 84, y: SY + 104, len: 26 };
const LINE = SY + SHIP.water; // the ship's water line
const TONY = { x: 366, y: 672, me: { x: 334, y: 673 } };
const POT = { x: 236, y: 596 };
const COOK = { x: 208, y: 604 };
const PERCH = { x: 270, y: 158 };
const POST = { x: 269, y: 206 };
const NAP = { x: 288, y: 786 };
const ISLE = { x: 384, y: 872 };
const LOOKS = [[0.14, 'nest'], [0.27, 'lagoon'], [0.4, 'palm'], [0.52, 'pot'], [0.64, 'nose'], [0.77, 'anchors'], [0.91, 'hammock'], [1.01, 'island']];
/** Where a shot lands, how many feet that is, and what the buddy says. */
export const LANDINGS = {
  nest: { x: NEST.x, y: NEST.y + 4, feet: 12, say: 'Nice view!' }, lagoon: { x: 382, y: 420, feet: 38, say: 'Glub. Too soft!' }, palm: { x: 253, y: 494, feet: 74, say: 'Who ordered coconuts?' }, pot: { x: 236, y: 566, feet: 106, say: 'Needs salt!' },
  nose: { x: 335, y: 588, feet: 121, say: 'Bless you!' }, anchors: { x: 374, y: 712, feet: 168, say: 'Ding! Dong! Ow!' }, hammock: { x: 284, y: 776, feet: 204, say: 'Is this bed free?' }, island: { x: 374, y: 868, feet: 251, say: 'Is this seat taken?' },
};
const FULL = 290; // feet, with the bar right at its top
export const PAIRS = [
  ['My sword is older than your grandma!', 'So are your jokes!'], ['I will chop you into fish sticks!', 'You could not chop a banana!'], ['You fight like a seasick jellyfish!', 'You dance like a dropped xylophone!'],
  ['Nobody beats Bony Tony!', 'Then why are you always in pieces?'], ['I ate ten pirates for breakfast!', 'Where did they go? You have no tummy!'], ['I have the heart of a lion!', 'I can see in there. It is empty!'],
  ['Prepare to walk the plank!', 'After you. Bones sink faster!'], ['My stare turns pirates to jelly!', 'You have no eyes, Tony.'], ['I am the terror of the seven seas!', 'A puppy ran off with your leg!'],
  ['I never lose my head in a fight!', 'It fell off yesterday!'], ['You are no match for my quick feet!', 'Your left foot is on your right leg!'], ['I will tickle you with my blade!', 'At least I have skin to tickle!'],
  ['Give up! I have a bone to pick!', 'Pick that one up. It just fell off!'], ['I kept this cave for 300 years!', 'And you never swept it once?'],
];
export const PARROT_LINES = ['Pieces of cake! Pieces of cake!', 'Shiver me slippers!', 'Yo ho ho and a bottle of milk!', 'Walk the pancake!', 'X marks the snot!', 'Land ho! No, wait. Cloud.', 'Batten down the hamsters!', 'Hoist the snail!', 'Polly wants a doubloon.', 'Aye aye, Cabbage!'];
const SOUPS = ['Soup of the day: boot!', 'Who ate the anchor?', 'It moved! Good soup.', 'A bit more seaweed...', 'Do not ask what floats!'];
const SIGHTS = ['The castaway is fishing!', 'A whale! And a crab?', 'That is no mermaid!', 'Ghosts on the washing line!', 'Somebody looks back!', 'What was THAT?'];
const DIVES = ['BELLY FLOP!', 'SPINNY THING!', 'CANNONBALL!', 'I am a bird!', 'Pencil!', 'Oops, slipped!'];
const HINT = { hot: 'HOT! Right beside you!', warm: 'Warm! Rrrk!', cold: 'Cold! Brrr!', warmer: 'Warmer! Rrrk!', colder: 'Colder! Rrrk!' };

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Today's sight through the spyglass: two of the six are rare. */
export const sightOf = (who, day) => { const r = rng(`${who}|${day}|sight`)(); return r < 0.07 ? 5 : r < 0.18 ? 4 : Math.floor(((r - 0.18) / 0.82) * 4); };
/** Where a shot of this power (0..1) lands, and its feet. */
export function shotOf(u) {
  const i = LOOKS.findIndex(([k]) => u < k); const id = LOOKS[i][1]; const from = i ? LOOKS[i - 1][0] : 0; const f = (u - from) / (Math.min(1, LOOKS[i][0]) - from); const next = i < 7 ? LANDINGS[LOOKS[i + 1][1]].feet : FULL;
  return { id, feet: Math.round(LANDINGS[id].feet + (next - LANDINGS[id].feet) * clamp(f, 0, 1) * 0.92) };
}

export function pirateLife(m) {
  const L = m.layout; const act = () => m.act || null; const buddyAt = () => m.buddy?.() || { x: -999, y: -999 }; const look = (cls, on) => act()?.look?.(cls, on);
  // the records, kept for each kid on this device (as Zion's are)
  const KEY = 'kidquest.pirate'; const who = m.key || 'kid'; const today = () => new Date().toDateString();
  const all = () => { try { return JSON.parse(globalThis.localStorage?.getItem(KEY) || '{}') || {}; } catch { return {}; } };
  const best = { feet: 0, spots: [], sights: [], row: 0, day: '', now: 0, wins: 0, ...all()[who] };
  const keepBest = () => { try { globalThis.localStorage?.setItem(KEY, JSON.stringify({ ...all(), [who]: best })); } catch { /* no storage: it lasts till the app closes */ } };

  const s = {
    t: 0, view: { top: 0, bottom: m.ah }, aboard: null, // { at: 'deck' | 'nest', stage }
    things: [], parts: [], bubbles: [], hold: null, choose: null, gun: null, fight: null, scope: null, cards: null, flyer: null,
    parrot: { x: PERCH.x, y: PERCH.y, pose: 'sit0', flip: false }, tony: { pose: 'stand', way: null, x: TONY.x, y: TONY.y, gone: false, flash: 0, swing: 0 },
    cook: { x: COOK.x, y: COOK.y, dx: 1, taste: 0 }, nap: true, isle: { read: 0 }, boat: null, ghost: null, roll: 0, crew: [0, 1, 2].map((k) => ({ k, x: ON.x0 + 4 + k * 14, tx: ON.x0 + 4 + k * 14, wait: rand(1, 5), eek: 0 })),
    nextGhost: rand(6, 14), swim: null,
  };
  const inView = (y, pad = 40) => y > s.view.top - pad && y < s.view.bottom + pad;
  const say = (name, y, ...args) => { if (inView(y)) sounds[name]?.(...args); };
  const puff = (x, y, o = {}) => { if (s.parts.length < 220) s.parts.push({ x, y, vx: o.vx ?? rand(-4, 4), vy: o.vy ?? rand(-6, 0), r: o.r ?? 1, gr: o.gr ?? 1, life: o.life ?? 0.9, t: 0, c: o.c || '255,255,255', a: o.a ?? 0.85, g: o.g || 0 }); };
  const splash = (x, y, n = 16, v = 42, c = '172,238,226') => { for (let i = 0; i < n; i += 1) puff(x + rand(-6, 6), y, { vx: rand(-v, v) * 0.6, vy: rand(-v * 1.6, -v * 0.5), g: 130, r: i % 3 ? 0.6 : 1.4, gr: 0, life: rand(0.5, 0.9), c: i % 2 ? c : '255,255,255', a: 1 }); };
  const sandy = (x, y, n = 6) => { for (let i = 0; i < n; i += 1) puff(x + rand(-4, 4), y, { vx: rand(-34, 34), vy: rand(-62, -22), g: 190, r: 0.5, gr: 0.2, life: rand(0.4, 0.7), c: i % 2 ? '230,193,142' : '168,124,116', a: 1 }); };
  const stars = (x, y, n = 12, c = '255,224,110') => { for (let i = 0; i < n; i += 1) { const a = (i / n) * 6.28; puff(x, y, { vx: Math.cos(a) * 38, vy: Math.sin(a) * 30, r: 0.7, gr: 0, life: 0.6, c, a: 1 }); } };
  const talk = (text, x, y, d = 1.8, name = '') => { s.bubbles = s.bubbles.filter((b) => b.who !== name); s.bubbles.push({ text, x, y, t: d, who: name }); };
  const mine = (text, d = 1.6) => talk(text, 0, 0, d, 'buddy');

  // ---------- the scripts ----------
  const scripts = new Map();
  const running = (name) => scripts.has(name);
  const run = (name, make) => { if (running(name)) return false; scripts.set(name, { g: make(), wait: 0, until: null }); return true; };
  const stepScripts = (dt) => { for (const [name, q] of [...scripts]) { if (q.until) { if (!q.until(dt)) continue; q.until = null; } else if ((q.wait -= dt) > 0) continue; let value; let done = true; try { ({ value, done } = q.g.next()); } catch (e) { console.error(e); letGo(); } if (done) scripts.delete(name); else if (typeof value === 'function') q.until = value; else q.wait = value || 0; } };
  const over = (secs, fn) => { let t = 0; return (dt) => { t += dt; fn(Math.min(1, t / secs)); return t >= secs; }; };
  const moveTo = (o, x, y, v, each) => (dt) => { const dx = x - o.x; const dy = y - o.y; const d = Math.hypot(dx, dy); const k = Math.min(d, v * dt); if (d > 0.01) { o.x += (dx / d) * k; o.y += (dy / d) * k; } if (Math.abs(dx) > 1) o.flip = dx < 0; each?.(dt); return d <= v * dt + 0.01; };
  const put = (x, y, face) => act()?.put?.(x, y, face);
  const plain = () => { for (const c of ['v-riding', 'v-boating', 'v-gone', 'v-atop', 'v-backflip', 'v-spinfast', 'scared']) look(c, false); };
  /** If a gag ever breaks, the buddy is not left hidden or stuck. */
  const letGo = () => { s.hold = s.gun = s.fight = s.swim = s.jet = s.cards = s.scope = s.aboard = null; s.things = []; s.roll = 0; s.tony.gone = false; s.tony.flash = 0; plain(); };
  /** The buddy in the air from a to b, h high. */
  const leap = (a, b, h, secs, each) => over(secs, (u) => { put(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u - Math.sin(u * Math.PI) * h, b.x < a.x ? -1 : 1); each?.(u); });
  /** While one of these has the buddy, the village's own walks wait. */
  const holds = () => ['ship', 'dig', 'shot', 'fight', 'dive'].some(running);

  // ---------- the treasure hunt ----------
  let hunt = null; let huntAt = -1e9;
  const H = (fresh = false) => { if (fresh || s.t - huntAt > 4000) { huntAt = s.t; hunt = act()?.hunt?.() || { tries: [], found: [], left: 0, gags: [], pages: [], heap: [] }; } return hunt; };
  /** Something in the ground at a patch: y is its foot, `up` how much of it is out (0..1). */
  const thingUp = (im, p, o = {}) => { const q = { im, x: p.x, y: p.y, up: 0, ...o }; s.things.push(q); return q; };
  const drop = (q) => { s.things = s.things.filter((o) => o !== q); };
  const rise = (q, secs = 0.4) => over(secs, (u) => { q.up = u; }); const sink = (q, secs = 0.4) => over(secs, (u) => { q.up = 1 - u; });
  const GAG = {
    * crab(p) { const c = thingUp(() => crab('walk0', 1), p); say('squeak', p.y); yield rise(c); c.im = () => crab('up', 1); s.hold = null; const sh = thingUp(() => thing('shovel'), { x: p.x + 9, y: p.y - 6 }, { up: 1 }); talk('This is MY shovel!', p.x, p.y - 22, 1.6, 'gag'); yield 1.7; yield (dt) => { c.x += 34 * dt; sh.x = c.x + 9; c.im = () => crab(`walk${Math.floor(s.t / 120) % 2}`, 1); return c.x > p.x + 30; }; yield over(0.4, (u) => { c.up = sh.up = 1 - u; }); drop(c); drop(sh); },
    * boot(p) { const b = thingUp(() => thing('boot'), p); yield rise(b); mine('A boot.', 1); yield 1; const f = thingUp(() => thing('foot'), { x: p.x + 9, y: p.y }); say('tok', p.y); yield rise(f, 0.2); mine('And... a foot?!', 1.6); for (let i = 0; i < 5; i += 1) { const x = f.x; yield over(0.22, (u) => { f.x = x + u * 7; f.lift = Math.sin(u * Math.PI) * 7; }); say('tok', p.y); } yield sink(f, 0.2); yield sink(b); drop(f); drop(b); },
    * mole(p) { const q = thingUp(() => thing('mole0'), p); yield rise(q); say('grumble', p.y); talk('Do you MIND?', p.x, p.y - 16, 1.5, 'gag'); for (let i = 0; i < 6; i += 1) { q.im = () => thing(`mole${i % 2}`); yield 0.2; } yield 0.4; mine('Sorry, sir!', 1.2); yield sink(q, 0.2); say('thud', p.y); drop(q); },
    * thumb(p) { const q = thingUp(() => thing('thumb'), p); yield rise(q, 0.7); say('meep', p.y); yield over(1.1, (u) => { q.lift = Math.round(Math.abs(Math.sin(u * 9)) * 2); }); mine('How rude!', 1.3); yield 0.6; yield sink(q); drop(q); },
    * spring(p) { const q = thingUp(() => thing('tin'), p); yield rise(q); mine('GOLD!', 0.9); say('find', p.y); yield 1; say('squeak', p.y); mine('WAAAH!', 1.4); look('scared', true); const k = thingUp(() => thing('snake'), { x: p.x, y: p.y - 8 }, { up: 1, spring: 0 }); yield over(1.5, (u) => { k.spring = 26 + Math.sin(u * 22) * 9 * (1 - u); k.lift = k.spring; }); look('scared', false); yield 0.3; drop(k); yield sink(q); drop(q); },
    * sign(p) { const q = thingUp(() => thing('nope'), p); say('tok', p.y); yield rise(q, 0.6); yield 0.8; mine('Very funny.', 1.4); yield 1.2; yield sink(q); drop(q); },
    * water(p) { say('spout', p.y); mine('Glub glub!', 1.8); look('v-atop', true); const j = { x: p.x, y: p.y, h: 0 }; s.jet = j; yield over(2, (u) => { j.h = Math.min(1, u * 5) * (38 + Math.sin(u * 30) * 3) * (u > 0.88 ? (1 - u) / 0.12 : 1); put(p.x, p.y - j.h, 1); if (Math.random() < 0.7) puff(p.x + rand(-8, 8), p.y - j.h, { vx: rand(-20, 20), vy: rand(-10, 0), g: 120, life: 0.6, c: '172,238,226' }); }); s.jet = null; put(p.x - 17, p.y, 1); look('v-atop', false); const f = { x: p.x - 17, y: p.y - 60 }; const q = thingUp(() => thing('fish'), f, { up: 1 }); yield over(0.35, (u) => { q.y = p.y - 60 + u * 38; }); say('plop', p.y); mine('A hat!', 1.4); for (let i = 0; i < 6; i += 1) { q.lift = i % 2 ? 2 : 0; yield 0.18; } drop(q); },
    * chest(p) { let y = p.y; const set = []; for (const [n, w] of [['chest', 'A chest!'], ['chest2', 'A smaller chest!'], ['chest3', 'A tiny chest!'], ['pea', 'It is... a pea.']]) { const q = thingUp(() => thing(n), { x: p.x, y }); set.push(q); yield rise(q, 0.3); say(n === 'pea' ? 'meep' : 'lock', p.y); mine(w, 1.2); yield 0.95; y -= n === 'chest' ? 7 : 5; } yield 0.8; for (const q of set.reverse()) { yield sink(q, 0.12); drop(q); } },
    * pants(p) { const q = thingUp(() => thing('pants'), p); yield rise(q); mine('EWWW!', 1.4); say('squeak', p.y); yield over(1.2, (u) => { q.lift = u * 10; q.sway = Math.sin(u * 14) * 2; }); talk('Hey! Those are MINE!', TONY.x, TONY.y - 54, 2, 'tony'); s.tony.pose = 'eek'; yield 1.6; s.tony.pose = 'stand'; drop(q); },
    * hole(p) { mine('Whoaaa!', 1.1); say('whoosh', p.y); look('v-gone', true); const tree = L.props.filter((q) => q.kind === 'palm' && q.y > 0).sort((a, b) => Math.hypot(a.x + 14 - p.x, a.y + 30 - p.y) - Math.hypot(b.x + 14 - p.x, b.y + 30 - p.y))[0]; yield 1.3; const top = { x: tree.x + 15, y: tree.y + 18 }; put(top.x, top.y, 1); look('v-gone', false); look('v-atop', true); say('rustle', top.y); mine('How did I get up here?', 1.8); for (let i = 0; i < 8; i += 1) puff(top.x + rand(-12, 12), top.y, { c: '108,182,88', vy: rand(8, 20), life: 0.9 }); yield 1.9; yield leap(top, { x: p.x - 17, y: p.y }, 14, 0.7); look('v-atop', false); say('thud', p.y); },
  };
  function* parrotTo(x, y) { const P = s.parrot; yield moveTo(P, x, y, 150, () => { P.pose = `fly${Math.floor(s.t / 110) % 2}`; }); P.pose = 'sit0'; }
  function* parrotTalk(text, spot, wait = 2) { yield* parrotTo(spot.x, spot.y); s.parrot.flip = buddyAt().x > spot.x; s.parrot.pose = 'sit1'; say('squawk', spot.y); talk(text, spot.x, spot.y - 16, wait, 'parrot'); yield wait; s.parrot.pose = 'sit0'; }
  const stayBy = (p) => ({ x: p.x + 14, y: p.y - 6 });
  function* digGag(p) {
    act()?.stop?.(); put(p.x - 17, p.y, 1); s.hold = { t: 0 };
    for (let i = 0; i < 3; i += 1) { yield over(0.34, (u) => { s.hold.t = u; }); sandy(p.x, p.y); say('dig', p.y); }
    const r = H(true).dig?.(p.id); s.hold = null; H(true); if (!r) return;
    if (r.chest) {
      const c = thingUp(() => thing('chest'), p); say('heave', p.y); yield rise(c, 0.8); yield over(0.7, (u) => { c.sway = Math.sin(u * 34) * 1.4; }); c.sway = 0; c.im = () => thing('open'); say('fanfare', p.y); stars(p.x, p.y - 10, 16);
      const l = lootOf(r.id); const q = thingUp(() => lootPic(r.id), { x: p.x, y: p.y - 8 }, { up: 1, shine: true }); mine(l ? l.shout : 'More GOLD!', 2); yield over(0.9, (u) => { q.lift = u * 20; }); yield 1.4;
      const h = H(true); const n = h.found.length; const pages = [l ? l.text : 'A heap of doubloons for the captain! The cave gets fuller and fuller.'];
      if (r.clean) pages.push(`Found on the very first dig! That is ${h.row[0]} in a row.${h.row[0] > 1 && h.row[0] === h.row[1] ? ' A new record!' : ''}`);
      if (l && [4, 9, 14].includes(n)) pages.push(`The crew has voted. You are now ${n === 14 ? 'the CAPTAIN! Look at the flag on the ship.' : `a ${rankOf(n)}!`}`);
      if (h.canBury) pages.push('Now bury a joke for a brother or sister! Tap any patch of loose sand. They might dig it up tomorrow.');
      act()?.read?.({ name: l ? l.name : 'Gold doubloons', pic: lootPic(r.id), pages }); yield 0.8; drop(q); yield sink(c); drop(c);
      if (s.parrot.x !== PERCH.x) scripts.delete('parrot');
      if (s.parrot.x !== PERCH.x) run('parrot', function* home() { yield* parrotTo(PERCH.x, PERCH.y); }); return;
    }
    yield* GAG[r.gag](p); look('scared', false); s.hold = null;
    if (r.from) { const f = thingUp(() => lootPic('flag'), p); yield rise(f, 0.3); talk(`Got you! From ${r.from.name}`, p.x, p.y - 20, 2.6, 'gag'); say('fizz', p.y); yield 2.6; yield sink(f, 0.3); drop(f); }
    const h = H(true);
    if (h.shown || r.says) scripts.delete('parrot');
    if (h.shown) { const c = patchOf(h.chest); run('parrot', function* here() { yield* parrotTalk('HERE! Dig HERE! Rrrk!', { x: c.x, y: c.y - 4 }, 3); }); mine('The parrot knows!', 2); } else if (r.says) run('parrot', function* tell() { yield* parrotTalk(HINT[r.says], stayBy(p), 2.2); yield* parrotTo(PERCH.x, PERCH.y); });
    else if (h.done) mine(h.left ? `${h.left} more ${h.left > 1 ? 'digs' : 'dig'} for jokes!` : 'That was my last dig today.', 2);
  }
  const tapPatch = (p) => {
    const h = H(true); if (!act() || !h.dig) return false;
    if (s.choose) { if (s.choose.p === p) { const gag = h.gags[s.choose.i % h.gags.length]; s.choose = null; run('dig', function* hide() { s.hold = { t: 0 }; for (let i = 0; i < 2; i += 1) { yield over(0.34, (u) => { s.hold.t = u; }); sandy(p.x, p.y); say('dig', p.y); } s.hold = null; h.bury(p.id, gag); H(true); mine('Hee hee hee!', 1.8); say('fizz', p.y); yield 1.8; const k = H().left; if (k) mine(`${k} more ${k > 1 ? 'digs' : 'dig'} for jokes!`, 2); }); return true; } s.choose = null; }
    if (h.tries.includes(p.id)) { talk('Dug already!', p.x, p.y - 10, 1.2, 'patch'); return true; }
    if (!h.canBury && (!h.left || (h.shown && h.chest !== p.id))) { talk(h.shown ? 'The parrot says: not here!' : 'No more digs today!', p.x, p.y - 10, 1.8, 'patch'); return true; }
    act().walk(p.x - 17, p.y, () => { const b = buddyAt(); if (Math.hypot(b.x - p.x + 17, b.y - p.y) > 18) return; if (H(true).canBury) { put(p.x - 17, p.y, 1); s.choose = { p, i: Math.floor(Math.random() * H().gags.length) }; } else run('dig', () => digGag(p)); });
    return true;
  };

  // ---------- the ship ----------
  const A = () => s.aboard;
  const deckY = (x) => (x < SX + 46 ? DECK - 18 : DECK) + Math.round(Math.sin(s.t / 900) * 0.6);
  const seat = (x, face) => { put(x, deckY(x), face); look('v-atop', true); look('v-boating', true); };
  const deckWalk = (x) => { let bx = buddyAt().x; return (dt) => { const d = x - bx; const k = Math.min(Math.abs(d), 52 * dt); bx += Math.sign(d) * k; seat(bx, d < 0 ? -1 : 1); s.me = bx; return Math.abs(d) <= 52 * dt; }; };
  function* board(then) { act()?.stop?.(); say('board', BOARD.y); look('v-atop', true); yield leap(BOARD, { x: ON.gang, y: DECK }, 16, 0.55); s.aboard = {}; s.me = ON.gang; seat(ON.gang, 1); say('thud', DECK); yield 0.15; if (then) yield* then(); }
  function* ashore(to, goal) { yield deckWalk(ON.gang); look('v-boating', false); yield leap({ x: ON.gang, y: DECK }, BOARD, 14, 0.5); s.aboard = null; plain(); say('board', BOARD.y); if (to) after = { to, goal }; }
  let after = null; let shipAsks = false;
  /** On board, does this; from the land, goes there first. */
  const onDeck = (then) => {
    if (!act() || holds()) return true;
    if (A()) { run('ship', then); return true; }
    shipAsks = true; act().walk(BOARD.x, BOARD.y, () => { const b = buddyAt(); if (Math.hypot(b.x - BOARD.x, b.y - BOARD.y) < 16) run('ship', () => board(then)); }); shipAsks = false;
    return true;
  };
  function* wheelGag() { yield deckWalk(ON.gang); mine('Hard to starboard!', 1.6); say('heave', DECK); let f = 0; yield over(1.8, (u) => { f = u; s.roll = Math.sin(u * 9) * 3 * (1 - u); s.spin = u * 9; }); s.roll = 0; for (const c of s.crew) c.eek = 1.4; say('bikeBonk', DECK, f); talk('TWANG!', BOARD.x, BOARD.y - 14, 1.2, 'rope'); yield 0.8; mine('Oh. We are still tied up.', 2.2); }
  /** Today's sight: one not seen yet if it can be, the same all day. */
  const lookNow = () => { if (best.look?.day === today()) return best.look.n; let n = sightOf(who, today()); if (n < 4 && best.sights.includes(n)) n = [0, 1, 2, 3].find((k) => !best.sights.includes(k)) ?? n; best.look = { day: today(), n }; keepBest(); return n; };
  /** Looking on for a while, or until a tap. */
  const gaze = (secs) => { let t = 0; s.scope.skip = false; return (dt) => { t += dt; return s.scope.skip || t >= secs; }; };
  function* nestGag() {
    yield deckWalk(ON.mast); look('v-boating', false);
    yield over(1.6, (u) => { put(NEST.x + (Math.floor(u * 14) % 2 ? 1 : -1), DECK + (NEST.y - DECK) * u, Math.floor(u * 7) % 2 ? 1 : -1); if (Math.random() < 0.12) say('tok', NEST.y); });
    s.aboard.nest = true; put(NEST.x, NEST.y, 1); look('v-riding', true); yield 0.4;
    const n = lookNow(); s.scope = { n, t: 0 }; say('snap', NEST.y); mine(SIGHTS[n], 2.6); if (n > 3) say('fanfare', NEST.y); if (!best.sights.includes(n)) { best.sights = [...best.sights, n]; keepBest(); }
    yield gaze(4.5); talk(`Sights seen: ${best.sights.length} of 6. ${best.sights.length < 6 ? 'Look again tomorrow!' : 'All of them!'}`, NEST.x + 60, NEST.y + 98, 2.6, 'scope'); yield gaze(2.6); s.bubbles = s.bubbles.filter((b) => b.who !== 'scope'); s.scope = null; look('v-riding', false);
    yield over(1, (u) => put(NEST.x, NEST.y + (DECK - NEST.y) * u, 1)); s.aboard.nest = false; seat(ON.mast, 1); say('thud', DECK);
  }
  function* swimHome(x, y) { look('v-gone', true); s.swim = { x, y, flip: x > BOARD.x }; const by = LINE + 12; yield moveTo(s.swim, Math.max(x, SX + 12), by, 60); yield moveTo(s.swim, BOARD.x, by, 74, () => { s.swim.flip = true; if (Math.random() < 0.4) puff(s.swim.x + 8, s.swim.y, { life: 0.5 }); }); const q = s.swim; s.swim = null; s.aboard = null; plain(); splash(q.x, q.y, 10, 26); yield leap({ x: BOARD.x, y: q.y }, BOARD, 12, 0.4); for (let i = 0; i < 8; i += 1) puff(BOARD.x + rand(-8, 8), BOARD.y - rand(4, 16), { vx: rand(-26, 26), vy: rand(-14, 4), g: 60, life: 0.5, c: '172,238,226' }); }
  function* plankGag() {
    yield deckWalk(ON.plank); look('v-boating', false); const tip = { x: PLANK.x, y: PLANK.y + PLANK.len - 3 };
    if (!best.plank) { best.plank = 1; keepBest(); mine('Real pirates hardly ever did this.', 2.6); yield 2.6; mine('Storybooks made it up!', 2.2); yield 2.2; }
    yield over(0.9, (u) => put(PLANK.x, DECK + (tip.y - DECK) * u, 1)); for (let i = 0; i < 3; i += 1) { yield over(0.24, (u) => { s.bend = Math.sin(u * Math.PI) * 3; put(tip.x, tip.y + s.bend, 1); }); say('tok', tip.y); }
    const d = Math.floor(Math.random() * DIVES.length); mine(DIVES[d], 1.5); say('whee', tip.y); if (d === 0 || d === 1) { look('v-backflip', true); if (d === 1) look('v-spinfast', true); }
    const end = { x: tip.x + (d === 3 ? 34 : 8), y: LINE + 14 }; s.bend = 0; if (d === 5) { mine('Oops!', 1); yield over(0.5, (u) => put(tip.x, tip.y + (end.y - tip.y) * u * u, 1)); end.x = tip.x; } else yield leap(tip, end, d === 4 ? 40 : 26, d === 3 ? 1.5 : 1, (u) => { if (d === 3) put(tip.x + (end.x - tip.x) * u, tip.y - Math.sin(u * 3.1) * 30 + (end.y - tip.y) * u + (Math.floor(u * 16) % 2) * 3, Math.floor(u * 8) % 2 ? 1 : -1); });
    look('v-backflip', false); look('v-spinfast', false); look('v-gone', true); const big = d === 0 || d === 2; splash(end.x, end.y, big ? 40 : 16, big ? 66 : 34); say(big ? 'splash' : 'plop', end.y);
    s.cards = { t: 0, n: [0, 1, 2].map(() => (Math.random() < 0.12 ? '?' : String(Math.floor(rand(big ? 5 : 2, 11))))) }; for (const c of s.crew) c.eek = 0; yield 0.6; say('fanfare', DECK);
    yield* swimHome(end.x, end.y); yield 1.6; s.cards = null;
  }
  function* gunGag() {
    yield deckWalk(ON.gun - 20); look('v-boating', false); yield leap({ x: ON.gun - 20, y: DECK }, { x: ON.gun + 6, y: DECK - 12 }, 12, 0.5); look('v-gone', true); say('thud', DECK); talk('Tap when it is FULL!', ON.gun, DECK - 52, 24, 'gun');
    s.gun = { u: 0, t: 0, phase: 'aim' }; yield (dt) => { const G = s.gun; G.t += dt; const k = (G.t * 0.62) % 2; G.u = k < 1 ? k : 2 - k; return G.phase === 'fire' || G.t > 24; };
    s.bubbles = s.bubbles.filter((b) => b.who !== 'gun'); const shot = shotOf(s.gun.u); s.gun.phase = 'fuse'; for (let i = 0; i < 5; i += 1) { puff(ON.gun - 12, DECK - 24, { c: '255,216,90', vx: rand(-20, 20), vy: rand(-30, -6), r: 0.6, gr: 0, life: 0.4 }); say('fizz', DECK); yield 0.12; }
    s.gun = { phase: 'boom', t: 0 }; say('cannon', DECK); s.roll = -3; for (let i = 0; i < 26; i += 1) puff(ON.gun + 24, DECK - 20, { vx: rand(6, 60), vy: rand(-40, 20), r: rand(2, 4), gr: 6, life: rand(0.7, 1.3), c: i % 4 ? '236,232,228' : '255,190,90' }); for (const c of s.crew) c.eek = 1.6;
    look('v-gone', false); look('v-atop', true); look('v-backflip', true); const to = LANDINGS[shot.id]; const from = { x: ON.gun + 20, y: DECK - 22 }; const far = Math.hypot(to.x - from.x, to.y - from.y); mine('WAAAAAAH!', 1.6); say('whee', DECK); s.aboard = null;
    yield leap(from, to, 50 + far * 0.2, 1 + far / 330, (u) => { s.roll *= 0.8; if (Math.random() < 0.6) { const b = buddyAt(); puff(b.x, b.y - 10, { r: 1.4, gr: 2, life: 0.8, a: 0.6 }); } if (u > 0.98) s.roll = 0; }); look('v-backflip', false); s.gun = null; s.roll = 0;
    yield* LAND[shot.id](to); plain();
    const fresh = !best.spots.includes(shot.id); if (fresh) best.spots = [...best.spots, shot.id]; const record = shot.feet > best.feet; if (record) best.feet = shot.feet; keepBest(); if (record) { stars(buddyAt().x, buddyAt().y - 14, 14); say('fanfare', buddyAt().y); }
    mine(record ? `${shot.feet} feet! A new record!` : `${shot.feet} feet! (Best: ${best.feet})`, 2.4); yield 2.4; if (fresh) { mine(`Landing spots found: ${best.spots.length} of 8`, 2.4); yield 1.2; }
  }
  const crash = (p, name = 'thud') => { say(name, p.y); stars(p.x, p.y - 6, 8, '255,255,255'); };
  const LAND = {
    * nest(p) { crash(p); look('v-riding', true); mine(p.say, 1.8); yield 1.9; look('v-riding', false); yield over(1, (u) => put(NEST.x, NEST.y + (DECK - NEST.y) * u, 1)); s.aboard = {}; seat(ON.mast, 1); yield 0.2; yield deckWalk(ON.gang); look('v-boating', false); yield leap({ x: ON.gang, y: DECK }, BOARD, 14, 0.5); s.aboard = null; },
    * lagoon(p) { splash(p.x, p.y, 34, 60); say('splash', p.y); look('v-gone', true); yield 0.5; for (let i = 0; i < 6; i += 1) { puff(p.x + rand(-5, 5), p.y, { vy: -14, r: 1, life: 0.8 }); yield 0.12; } talk(p.say, p.x, p.y - 12, 1.6, 'glub'); yield* swimHome(p.x, p.y); },
    * palm(p) { say('rustle', p.y); for (let i = 0; i < 10; i += 1) puff(p.x + rand(-14, 14), p.y - 4, { c: '108,182,88', vy: rand(6, 20), life: 1 }); yield 0.6; for (const dx of [-9, 8, 0]) { const c = { x: p.x + dx, y: p.y }; const q = thingUp(() => thing('coconut'), c, { up: 1 }); yield over(0.35, (u) => { q.y = p.y + 28 * u * u; }); say('tok', p.y); q.gone = 1.8; } mine(p.say, 1.8); yield 1.7; yield leap(p, { x: p.x + 6, y: p.y + 32 }, 10, 0.5); say('thud', p.y); },
    * pot(p) { splash(p.x, p.y, 30, 54, '168,192,74'); say('splash', p.y); look('v-atop', true); look('v-riding', true); put(p.x, p.y + 3, -1); s.cook.taste = 1; yield 1.2; talk('Hmm...', s.cook.x, s.cook.y - 24, 1.1, 'cook'); yield 1.3; talk('Needs salt!', s.cook.x, s.cook.y - 24, 1.8, 'cook'); say('meep', p.y); yield 1.6; s.cook.taste = 0; look('v-riding', false); yield leap(p, { x: p.x + 28, y: p.y + 44 }, 26, 0.6); for (let i = 0; i < 10; i += 1) puff(p.x + 28 + rand(-7, 7), p.y + 36, { c: '168,192,74', vx: rand(-22, 22), vy: rand(-14, 6), g: 70, life: 0.6 }); },
    * nose(p) { crash(p); look('v-riding', true); mine('Mmmf?', 1); yield 1.2; talk('Ah...', p.x, p.y - 50, 0.8, 'rock'); say('rumble', p.y); yield 0.8; talk('AHHH...', p.x, p.y - 50, 0.8, 'rock'); yield 0.8; talk('CHOOOO!', p.x, p.y - 50, 1.4, 'rock'); say('cannon', p.y); for (let i = 0; i < 24; i += 1) puff(p.x, p.y, { vx: rand(-40, 40), vy: rand(10, 70), r: 1.4, gr: 3, life: 0.8, a: 0.7 }); look('v-riding', false); look('v-backflip', true); yield leap(p, { x: 306, y: 680 }, 16, 0.6); look('v-backflip', false); say('thud', p.y); mine(p.say, 1.8); yield 1.6; },
    * anchors(p) { look('v-backflip', true); let a = p; for (const [x, y, w] of [[350, 706, 'DING!'], [394, 722, 'DONG!'], [372, 746, 'OW!']]) { say('bell', a.y); talk(w, a.x, a.y - 22, 0.8, 'ding'); stars(a.x, a.y - 4, 8); yield leap(a, { x, y }, 24, 0.5); a = { x, y }; } say('thud', a.y); look('v-backflip', false); yield 0.5; mine(p.say, 1.8); yield 1.4; put(372, 756, 1); },
    * hammock(p) { say('whee', p.y); s.nap = false; s.flyer = { x: NAP.x, y: NAP.y - 8, a: 0 }; look('v-riding', true); yield over(0.9, (u) => { s.flyer.x = NAP.x - 78 * u; s.flyer.y = NAP.y - 8 - Math.sin(u * 2.4) * 58 - 40 * u; s.flyer.a = Math.floor(u * 8); }); s.flyer.a = 0; say('rustle', p.y); mine(p.say, 1.6); yield 1.5; talk('Five more minutes...', s.flyer.x, s.flyer.y - 14, 2, 'nap'); yield 2; look('v-riding', false); yield leap(p, { x: 288, y: 812 }, 8, 0.4); run('nap', function* back() { const f = s.flyer; yield 3; const x = f.x; const y = f.y; yield over(1, (u) => { f.x = x + (NAP.x - x) * u; f.y = y + (NAP.y - 6 - y) * u - Math.sin(u * 3.1) * 26; }); s.flyer = null; s.nap = true; say('thud', NAP.y); }); },
    * island(p) { crash(p); put(p.x, p.y, 1); s.isle.read = 9; mine(p.say, 1.8); yield 1.9; talk('Finally! Did you bring snacks?', ISLE.x, ISLE.y - 24, 2.2, 'castaway'); yield 2.3; const land = { x: 288, y: 832 }; s.boat = { x: 352, y: 878, flip: true, out: true }; look('v-gone', true); say('board', p.y); yield moveTo(s.boat, land.x + 26, land.y + 14, 44, () => { if (Math.random() < 0.3) puff(s.boat.x + 12, s.boat.y, { life: 0.6 }); }); look('v-gone', false); yield leap({ x: s.boat.x - 6, y: s.boat.y - 6 }, { x: 278, y: 812 }, 10, 0.5); run('row', function* home() { yield 0.6; yield moveTo(s.boat, 352, 878, 34); s.boat = null; }); },
  };

  // ---------- the sword fight ----------
  const T = s.tony;
  const winsToday = () => { if (best.day !== today()) { best.day = today(); best.now = 0; } return best.now; };
  function* fightGag() {
    act()?.stop?.(); put(TONY.me.x, TONY.me.y, 1); T.x = TONY.x; const F = s.fight = { ready: false, hit: false, miss: 0 }; const fast = 1 + Math.min(1.4, winsToday() * 0.16);
    const pairs = [...PAIRS].sort(() => Math.random() - 0.5); let won = 0; say('clang', T.y); talk(best.wins ? 'YOU again! En garde!' : 'Nobody touches my treasure!', T.x, T.y - 54, 1.8, 'tony'); yield 1.8;
    while (won < 3 && F.miss < 3) {
      const [a, b] = pairs[(won + F.miss) % pairs.length]; talk(a, T.x, T.y - 54, 2, 'tony'); yield 1.5 / fast - 0.5 + rand(0, 0.7);
      // a tap just before the flash is a swing at the air, so hammering away does not win
      F.early = false; F.soon = true; yield 0.5; F.soon = false; const early = F.early; F.hit = false;
      if (early) { F.miss += 1; say('whoosh', T.y); mine('Too soon!', 1.4); yield 0.5; talk('Missed me!', T.x, T.y - 54, 1.2, 'tony'); yield 1.2; continue; }
      F.ready = true; T.flash = 1; say('chime', T.y); if (won + F.miss < 3) talk('TAP!', TONY.x - 20, T.y - 72, 0.9, 'tap');
      const open = 0.95 / fast + 0.12; yield over(open, (u) => { T.swing = u; if (F.hit) { T.swing = Math.min(T.swing, 0.8); } }); F.ready = false; T.flash = 0;
      const mid = { x: (TONY.me.x + T.x) / 2, y: T.y - 16 };
      if (F.hit) { won += 1; stars(mid.x, mid.y, 12); say('clang', T.y); T.pose = 'eek'; T.swing = 0; mine(b, 2); yield 1.9; T.pose = 'stand'; } else { F.miss += 1; T.swing = 0; say('bikeBonk', T.y); stars(TONY.me.x, TONY.me.y - 20, 6, '255,255,255'); mine(F.miss > 2 ? 'Ouch.' : pick(['Bonk! Too slow!', 'Hey! My ear!', 'Not my nose!']), 1.4); yield 1.3; }
    }
    s.fight = null;
    if (won < 3) { best.now = 0; keepBest(); for (let i = 0; i < 8; i += 1) { T.pose = `dance${i % 2}`; yield 0.22; } talk('I WIN! I WIN! Where is my head?', T.x, T.y - 54, 2.2, 'tony'); T.pose = 'stand'; T.way = 'headless'; say('fanfare', T.y); yield 2.4; T.way = null; mine('Again!', 1.4); return; }
    winsToday(); best.now += 1; best.wins += 1; const record = best.now > best.row; if (record) best.row = best.now; keepBest();
    // he falls apart
    say('rattle', T.y); T.gone = true; const at = [0, 22, 9, 31, -9, 16]; const bits = tonyBits().map((im, i) => thingUp(() => im, { x: T.x, y: T.y - [26, 12, 0, 8, 14, 4][i] }, { up: 1, k: i })); yield over(0.7, (u) => bits.forEach((q, i) => { q.x = T.x + at[i] * u; q.y = T.y - [26, 12, 0, 8, 14, 4][i] * (1 - u * u); q.lift = Math.sin(u * Math.PI) * 14; }));
    mine(record && best.now > 1 ? `${best.now} wins in a row! A record!` : best.now > 1 ? `${best.now} wins in a row!` : 'I win!', 2.2); say('fanfare', T.y); yield 1.6; talk('Nobody move. I dropped a rib.', T.x, T.y - 30, 2, 'tony'); yield 2;
    yield over(0.6, (u) => bits.forEach((q, i) => { q.x = T.x + at[i] * (1 - u); q.lift = Math.sin(u * Math.PI) * 22; })); bits.forEach(drop); const left = WRONGS.filter((w) => w !== T.last); T.way = T.last = pick(left); T.gone = false; say('snap', T.y); stars(T.x, T.y - 24, 8, '255,255,255'); yield 0.6;
    talk(pick(['There. Good as new!', 'Much better!', 'Nailed it.', 'Why is everything different?']), T.x, T.y - 62, 2.4, 'tony'); yield 1;
  }

  // ---------- the ghost ship, by night ----------
  // up out of the sea, a good loud BOO, and down again when somebody isn't scared
  function* ghostGag() {
    const G = s.ghost = { x: 226, y: 888, up: 0, boo: 0 }; say('spout', 860); splash(G.x, G.y, 20, 40, '192,248,216'); yield over(3.2, (u) => { G.up = u * (2 - u); }); yield 1; G.boo = 1; talk('BOOOOO!', G.x, 772, 1.8, 'ghosts'); say('hoot', 860);
    const b = buddyAt(); if (inView(840, 0) && Math.hypot(b.x - G.x, b.y - 800) < 170 && !holds()) { look('scared', true); yield 1.4; look('scared', false); mine('Boo yourself!', 1.6); yield 0.9; } else yield 2;
    talk('EEEK!', G.x, 772, 1.4, 'ghosts'); G.boo = 2; yield 0.9; splash(G.x, G.y, 24, 50, '192,248,216'); say('splash', 860); yield over(1, (u) => { G.up = 1 - u * u; }); s.ghost = null;
  }

  const stepAll = (dt) => {
    if (after && !holds()) { const q = after; after = null; if (A()) run('ship', () => ashore(q.to, q.goal)); else act()?.go?.(q.to.x, q.to.y, q.goal); }
    if (A() && !holds()) { const b = buddyAt(); if (Math.hypot(b.x - s.me, b.y - DECK) > 40) { s.aboard = null; plain(); } else seat(s.me); }
    if (s.scope) s.scope.t += dt; if (s.cards) s.cards.t += dt;
    for (const c of s.crew) { c.eek = Math.max(0, c.eek - dt); if (s.cards || c.eek) continue; c.wait -= dt; if (c.wait < 0) { c.wait = rand(2, 7); c.tx = rand(ON.x0, ON.x1 - 38); } const d = c.tx - c.x; if (Math.abs(d) > 1) c.x += Math.sign(d) * 12 * dt; }
    const K = s.cook; if (!K.taste) { K.x += K.dx * 9 * dt; if (K.x > COOK.x + 7) K.dx = -1; if (K.x < COOK.x - 7) K.dx = 1; } if (Math.random() < dt * 3) puff(POT.x + rand(-9, 9), 568, { c: '214,232,170', vy: -10, vx: rand(-3, 3), r: 0.8, gr: 1.6, life: 1.6, a: 0.5 });
    s.isle.read = Math.max(0, s.isle.read - dt); if (!s.isle.read && Math.random() < dt * 0.1) s.isle.read = 1.4;
    if (s.nap && Math.random() < dt * 0.22 && !s.bubbles.length) talk('Zzz...', NAP.x + 6, NAP.y - 14, 1.6, 'nap');
    if (Math.random() < dt * 0.05 && !holds() && !running('parrot') && !s.bubbles.length && !H().shown && inView(PERCH.y, -20)) run('parrot', function* chat() { yield* parrotTalk(pick(PARROT_LINES), PERCH, 2.4); });
    if (m.night) { s.nextGhost -= dt; if (s.nextGhost < 0 && !s.ghost) { s.nextGhost = rand(45, 90); run('ghost', ghostGag); } }
    for (const q of [...s.things]) if (q.gone && (q.gone -= dt) <= 0) drop(q);
    // walked away from the choice of a joke
    if (s.choose) { const b = buddyAt(); if (Math.hypot(b.x - s.choose.p.x, b.y - s.choose.p.y) > 24) s.choose = null; }
  };

  // ---------- drawing ----------
  const img = (ctx, im, x, y, flip = false) => { if (!im) return; if (!flip) { ctx.drawImage(im, Math.round(x), Math.round(y)); return; } ctx.save(); ctx.translate(Math.round(x) + im.width, Math.round(y)); ctx.scale(-1, 1); ctx.drawImage(im, 0, 0); ctx.restore(); };
  const foot = (ctx, im, x, y, flip) => img(ctx, im, x - im.width / 2, y - im.height + 1, flip);
  const ripple = (ctx, x, y, w) => { ctx.fillStyle = 'rgba(240,255,250,0.85)'; for (let i = -Math.round(w); i <= w; i += 1) if ((i + Math.floor(s.t / 160)) % 5 !== 0) ctx.fillRect(Math.round(x + i), Math.round(y + Math.sqrt(Math.max(0, 1 - (i / w) ** 2)) * 1.6), 1, 1); };
  const disc = (ctx, x, y, r) => { const R = Math.max(0.5, r); for (let j = -Math.floor(R); j <= Math.floor(R); j += 1) { const h = Math.floor(Math.sqrt(R * R - j * j)); ctx.fillRect(Math.round(x - h), Math.round(y + j), h * 2 + 1, 1); } };
  const drawBubble = (ctx, b) => {
    let { x, y } = b; if (b.who === 'buddy') { const q = s.swim || buddyAt(); x = q.x; y = q.y - 30; }
    ctx.font = FONT; const w = Math.ceil(ctx.measureText(b.text).width) + 8; const bx = Math.max(2, Math.min(m.aw - 2 - w, Math.round(x - w / 2))); const by = Math.max(2, Math.round(y - 12));
    ctx.fillStyle = '#2c2140'; ctx.fillRect(bx - 1, by - 1, w + 2, 14); ctx.fillStyle = '#fffaf0'; ctx.fillRect(bx, by, w, 12); ctx.fillStyle = '#2c2140'; ctx.fillText(b.text, bx + 4, by + 9);
  };
  let face = null; // the captain's own flag: the buddy's head over two crossed bones
  const captainFlag = (species) => {
    if (face?.id === species) return face.c;
    const c = document.createElement('canvas'); c.width = 28; c.height = 19; const g = c.getContext('2d'); g.fillStyle = INK; g.fillRect(0, 0, 28, 19); g.fillStyle = PR.red[2]; g.fillRect(1, 1, 26, 17); g.fillStyle = PR.gold[3]; g.fillRect(1, 1, 26, 1); g.fillRect(1, 17, 26, 1);
    g.fillStyle = PR.bone[4]; for (let i = 0; i < 20; i += 1) { g.fillRect(4 + i, 12 + Math.round(i * 0.18), 1, 2); g.fillRect(4 + i, 15 - Math.round(i * 0.18), 1, 2); }
    const rows = buddyCells(species).slice(0, 13); const xs = rows.flatMap((r) => r.map((v, x) => (v ? x : -1))).filter((x) => x >= 0); const mid = Math.max(...xs) - 7; rows.forEach((r, y) => r.forEach((v, x) => { if (v && x > mid - 8) { g.fillStyle = v; g.fillRect(14 + x - mid, 2 + y, 1, 1); } }));
    face = { id: species, c }; return c;
  };
  const drawPatch = (ctx, p, dug) => {
    const { x, y } = p;
    if (dug) { ctx.fillStyle = '#e6c18e'; for (const [a, b, w] of [[-9, -4, 18], [-10, -3, 20], [-7, -5, 12]]) ctx.fillRect(x + a, y + b, w, 1); ctx.fillStyle = '#5a3a34'; ctx.fillRect(x - 7, y - 2, 14, 4); ctx.fillRect(x - 5, y - 3, 10, 6); ctx.fillStyle = '#2a2342'; ctx.fillRect(x - 5, y - 2, 10, 2); return; }
    ctx.fillStyle = '#5a3a34'; ctx.fillRect(x - 9, y - 2, 18, 5); ctx.fillRect(x - 7, y - 5, 14, 9); ctx.fillStyle = '#b98660'; ctx.fillRect(x - 8, y - 1, 16, 3); ctx.fillRect(x - 6, y + 2, 12, 1); ctx.fillStyle = '#dcae80'; ctx.fillRect(x - 7, y - 3, 14, 4); ctx.fillStyle = '#f8dfae'; ctx.fillRect(x - 6, y - 4, 12, 2); ctx.fillRect(x - 7, y - 2, 3, 1);
    ctx.fillStyle = PR.red[2]; for (const [a, b] of CROSS) ctx.fillRect(x + a, y - 2 + b, 2, 1);
  };
  const HEAP = [[0, -20, 'hat'], [-20, -13, 'flag'], [-9, -14, 'leg'], [11, -14, 'hook'], [22, -13, 'spyglass'], [-25, -6, 'map'], [-13, -7, 'compass'], [0, -7, 'beard'], [13, -7, 'socks'], [25, -6, 'patch'], [-20, 1, 'biscuit'], [-7, 1, 'doubloon'], [5, 1, 'tooth'], [19, 1, 'hammock']];
  const drawHeap = (ctx, found) => {
    const n = found.length; if (!n) return; const X = CAVE.x; const Y = CAVE.y + 3; const h = 4 + n * 1.25; const w = 12 + n * 1.3;
    for (let x = -Math.round(w); x <= w; x += 1) { const top = Math.round((1 - (x / w) ** 2) * h); for (let j = 0; j < top; j += 1) { const k = (x * 7 + j * 13 + 700) % 11; ctx.fillStyle = j === top - 1 ? PR.gold[4] : k < 3 ? PR.gold[3] : k < 8 ? PR.gold[2] : PR.gold[1]; ctx.fillRect(X + x, Y - j, 1, 1); } }
    for (const [x, y, id] of HEAP) if (found.includes(id)) foot(ctx, lootPic(id), X + x, Y + y);
  };
  const drawShip = (ctx, now) => {
    const bob = Math.round(Math.sin(now / 900) * 0.6); const roll = Math.round(s.roll);
    const x = SX + roll; const y = SY + bob; const top = [x + SHIP.top[0], y + SHIP.top[1]]; const h = H();
    // the flag is behind the masthead
    ctx.fillStyle = PR.tar[4]; ctx.fillRect(top[0], y - 14, 2, 18); if (h.found.length >= LOOT.length) { const c = captainFlag(h.species); for (let i = 0; i < 28; i += 1) ctx.drawImage(c, i, 0, 1, 19, top[0] + 2 + i, y - 16 + Math.round(Math.sin(now / 170 - i * 0.4) * 1.8 * (i / 28)), 1, 19); } else flag(ctx, top[0] + 2, y - 13, now / 1500);
    ctx.drawImage(ship(), x, y);
    // the crew stands behind the rail, so their legs don't show
    s.crew.forEach((c, i) => { const pose = s.cards ? 'up' : c.eek ? 'eek' : Math.abs(c.tx - c.x) > 1 ? `walk${Math.floor(now / 160) % 2}` : 'walk0'; const cx = s.cards ? ON.x0 + 4 + i * 17 : c.x; ctx.save(); ctx.beginPath(); ctx.rect(0, 0, m.aw, DECK + bob + 1); ctx.clip(); foot(ctx, crab(pose, c.k), cx + roll, DECK + bob + 3 - (s.cards ? 3 : 0)); ctx.restore(); });
    // the cannon at her bow, looking out over the rail
    { const G = s.gun; const back = G?.phase === 'boom' ? -4 : 0; ctx.save(); ctx.beginPath(); ctx.rect(0, 0, m.aw, DECK + bob + 1); ctx.clip(); ctx.fillStyle = 'rgba(27,20,48,0.25)'; ctx.fillRect(x + 92, DECK + bob - 1, 38, 2); img(ctx, cannon(), x + 90 + back, DECK + bob - 24, true); ctx.restore(); }
    // the plank, out over the side
    for (let j = 0; j < PLANK.len; j += 1) { const b = Math.round((s.bend || 0) * (j / PLANK.len)); ctx.fillStyle = INK; ctx.fillRect(PLANK.x - 6 + roll, PLANK.y + j + b + bob, 13, 1); ctx.fillStyle = j > PLANK.len - 3 ? PR.tar[3] : j % 9 === 8 ? PR.tar[3] : PR.tar[6]; ctx.fillRect(PLANK.x - 5 + roll, PLANK.y + j + b + bob, 11, 1); ctx.fillStyle = PR.tar[5]; ctx.fillRect(PLANK.x + 3 + roll, PLANK.y + j + b + bob, 3, 1); }
    ctx.fillStyle = 'rgba(240,255,250,0.9)'; for (let i = 8; i < SHIP.w - 28; i += 1) if ((i + Math.floor(now / 170)) % 6 > 1) ctx.fillRect(x + i, SY + SHIP.water + Math.round(Math.sin(i * 0.5 + now / 300)), 1, 1);
    // her rope to the dock
    ctx.fillStyle = PR.sail[2]; for (let i = 0; i <= 14; i += 1) ctx.fillRect(Math.round(203 + (x + 8 - 203) * (i / 14)), Math.round(372 + Math.sin((i / 14) * Math.PI) * (s.roll ? 0 : 4)), 1, 1);
  };

  /** A picture card over the buddy: which joke to bury, and how. */
  const drawChoice = (ctx, h) => {
    const { x, y } = buddyAt(); const g = gagOf(h.gags[s.choose.i % h.gags.length]);
    const im = g.id === 'crab' ? crab('up', 1) : g.id === 'hole' ? null : thing({ water: 'fish', spring: 'snake', sign: 'nope', mole: 'mole0' }[g.id] || g.id);
    ctx.font = FONT; const lines = [[g.name, 32, INK], ['tap me: next joke', 42, '#6a5f80'], ['tap the X: BURY IT!', 52, PR.red[2]]]; const w = Math.max(...lines.map(([t]) => Math.ceil(ctx.measureText(t).width))) + 10;
    const X = clamp(Math.round(x - w / 2), 3, m.aw - w - 3); const Y = Math.max(3, Math.round(y - 90)); ctx.fillStyle = INK; ctx.fillRect(X - 1, Y - 1, w + 2, 58); ctx.fillRect(Math.round(x) - 2, Y + 57, 5, 4); ctx.fillStyle = '#fffaf0'; ctx.fillRect(X, Y, w, 56);
    if (im) ctx.drawImage(im, X + Math.round((w - im.width) / 2), Y + 14 - Math.round(im.height / 2)); else { ctx.fillStyle = INK; disc(ctx, X + (w >> 1), Y + 13, 6); }
    for (const [t, dy, c] of lines) { ctx.fillStyle = c; ctx.fillText(t, Math.round(X + w / 2 - ctx.measureText(t).width / 2), Y + dy); }
  };
  /** What a kid has to read or tap in time: over everything, and at night with the lights, so it stays bright. */
  const drawCues = (ctx, now) => {
    const h = H();
    // the X on each patch, winking while there is a dig left
    for (const p of PATCHES) {
      if (h.tries.includes(p.id) || s.things.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 24) || (s.hold && Math.hypot(buddyAt().x + 17 - p.x, buddyAt().y - p.y) < 6)) continue;
      const mineNow = s.choose?.p === p; const wink = mineNow || (h.shown ? h.chest === p.id : h.left > 0 || h.canBury); if (m.night) { ctx.fillStyle = PR.red[3]; for (const [a, b] of CROSS) ctx.fillRect(p.x + a, p.y - 2 + b, 2, 1); }
      const k = (now / (mineNow || h.shown ? 850 : 1900) + p.x * 0.13) % 1; if (wink && k < 0.24) { const r = Math.round(Math.sin((k / 0.24) * Math.PI) * 4); ctx.fillStyle = '#fff6b0'; ctx.fillRect(p.x + 5 - r, p.y - 5, r * 2 + 1, 1); ctx.fillRect(p.x + 5, p.y - 5 - r, 1, r * 2 + 1); }
    }
    ctx.font = FONT;
    if (s.cards) [0, 1, 2].forEach((i) => { if (s.cards.t < 0.5 + i * 0.25) return; const X = ON.x0 - 2 + i * 17; const Y = DECK - 27; ctx.fillStyle = INK; ctx.fillRect(X - 1, Y - 1, 14, 13); ctx.fillStyle = '#fffaf0'; ctx.fillRect(X, Y, 12, 11); ctx.fillStyle = PR.red[2]; ctx.fillText(s.cards.n[i], Math.round(X + 6 - ctx.measureText(s.cards.n[i]).width / 2), Y + 9); });
    if (s.gun?.phase === 'aim') { const X = ON.gun - 24; const Y = DECK - 45; const u = s.gun.u; const top = Math.floor(now / 160) % 2 ? '#ffffff' : '#7ef0a0'; ctx.fillStyle = INK; ctx.fillRect(X - 1, Y - 1, 52, 8); for (let i = 0; i < 50; i += 1) { ctx.fillStyle = i >= 45 ? (i / 50 > u ? '#3f8a62' : top) : i / 50 > u ? '#5a5672' : i < 20 ? PR.gold[2] : PR.gold[4]; ctx.fillRect(X + i, Y, 1, 6); } }
    if (T.flash && !T.gone) { const r = 6 + Math.floor(now / 90) % 4; const gx = T.x - 18; const gy = T.y - 34; ctx.fillStyle = 'rgba(255,224,110,0.35)'; disc(ctx, gx, gy, 14); ctx.fillStyle = '#ffffff'; ctx.fillRect(gx - r, gy - 1, r * 2 + 1, 2); ctx.fillRect(gx - 1, gy - r, 2, r * 2 + 1); ctx.fillStyle = PR.gold[4]; ctx.fillRect(gx - 2, gy - 2, 4, 4); }
    if (s.scope) sight(ctx, NEST.x + 62, NEST.y + 26, 40, s.scope.n, s.scope.t, ghost('joy'));
    if (s.choose && h.gags.length) drawChoice(ctx, h);
    for (const b of s.bubbles) drawBubble(ctx, b);
  };

  const walkThen = (x, y, name, gag, reach = 16) => { if (!act() || running(name)) return true; act().walk(x, y, () => { const b = buddyAt(); if (Math.hypot(b.x - x, b.y - y) < reach) run(name, gag); }); return true; };
  return {
    get state() { return s; },
    best: () => ({ ...best }),
    busy: () => !!s.aboard || holds(),
    /** The village asks before each walk (village.js): from the ship the buddy hops ashore first, and in the middle of a gag it waits. */
    ferry(to, goal) { if (shipAsks) return false; if (A() && !holds()) { run('ship', () => ashore(to, goal)); return true; } if (holds()) { if (goal || A()) after = { to, goal }; return true; } return false; },
    step(t, view) {
      const dt = s.t ? clamp((t - s.t) / 1000, 0, 0.2) : 1 / FPS; s.t = t; if (view) s.view = view;
      stepScripts(dt); stepAll(dt);
      for (let i = s.parts.length - 1; i >= 0; i -= 1) { const q = s.parts[i]; q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += q.g * dt; if (q.t > q.life) s.parts.splice(i, 1); }
      for (const b of s.bubbles) b.t -= dt; s.bubbles = s.bubbles.filter((b) => b.t > 0);
    },
    draw(ctx, frame) {
      const now = frame * (1000 / FPS); const h = H(); const list = []; const add = (y, fn) => list.push([y, fn]);
      for (const p of PATCHES) drawPatch(ctx, p, h.tries.includes(p.id));
      add(CAVE.y - 40, () => drawHeap(ctx, h.found));
      add(LINE, () => drawShip(ctx, now));
      add(COOK.y, () => { const K = s.cook; foot(ctx, cook(K.taste ? 'up' : `walk${Math.floor(now / 200) % 2}`), K.x, K.y); img(ctx, thing('spoon'), K.x + 8, K.y - 20 - (K.taste ? 4 : Math.floor(now / 300) % 2)); });
      if (s.nap) add(NAP.y, () => foot(ctx, folk('nap'), NAP.x - 1, NAP.y - 3 + (Math.floor(now / 1100) % 2)));
      if (s.flyer) add(9000, () => { const f = s.flyer; ctx.save(); ctx.translate(Math.round(f.x), Math.round(f.y)); ctx.rotate(f.a * (Math.PI / 4)); ctx.drawImage(folk('nap'), -10, -5); ctx.restore(); });
      if (!s.boat) add(ISLE.y, () => foot(ctx, folk(s.isle.read > 0 ? 'read1' : 'read0'), ISLE.x, ISLE.y)); else add(s.boat.y, () => { ripple(ctx, s.boat.x, s.boat.y - 1, 14); foot(ctx, folk(`row${Math.floor(now / 340) % 2}`), s.boat.x, s.boat.y, !s.boat.flip); });
      if (!T.gone) add(T.y, () => { const im = T.way ? tonyWrong(T.way) : tony(T.pose); const hop = s.fight ? Math.abs(Math.sin(now / 170)) * 1.5 : 0; const X = T.x; ctx.fillStyle = 'rgba(27,20,48,0.22)'; ctx.fillRect(X - 10, T.y, 21, 2); foot(ctx, im, X, T.y - hop, true); if (!T.way || s.fight) { const u = T.swing; ctx.save(); ctx.translate(X - 10, Math.round(T.y - 18 - hop)); ctx.rotate(s.fight ? (T.flash ? -0.4 - u * 1.9 : 0.5) : 1); ctx.scale(-1, 1); ctx.drawImage(cutlass(), -2, -12); ctx.restore(); } });
      if (s.fight || running('fight')) add(T.y + 1, () => { if (T.gone) return; const b = buddyAt(); const u = s.fight?.hit ? 1 : 0; ctx.save(); ctx.translate(Math.round(b.x + 9), Math.round(b.y - 8)); ctx.rotate(u ? -0.1 : 0.4); ctx.drawImage(cutlass(), -1, -12); ctx.restore(); });
      for (const q of s.things) add(q.y + 0.5, () => {
        const im = q.im(); const up = q.up; const x = q.x - im.width / 2 + (q.sway || 0); const y = q.y - im.height * up - (q.lift || 0);
        if (q.spring) { ctx.fillStyle = '#c4c0d0'; for (let j = 0; j < q.spring; j += 1) ctx.fillRect(Math.round(q.x - 2 + Math.sin(j * 1.1) * 3), Math.round(q.y - j), 2, 1); }
        ctx.save(); if (up < 1) { ctx.beginPath(); ctx.rect(0, 0, m.aw, Math.round(q.y) + 1); ctx.clip(); } img(ctx, im, x, y); ctx.restore();
        if (q.shine) { const k = Math.floor(now / 200) % 2; ctx.fillStyle = '#fff6b0'; for (const [a, b] of k ? [[-10, 2], [10, 7]] : [[11, 1], [-9, 9]]) { ctx.fillRect(Math.round(q.x + a - 1), Math.round(y + b), 3, 1); ctx.fillRect(Math.round(q.x + a), Math.round(y + b - 1), 1, 3); } }
      });
      if (s.jet) add(s.jet.y - 1, () => { const j = s.jet; for (let y = 0; y < j.h; y += 1) { const w = 4 + Math.sin(y / 4 - now / 50) * 1.4 + (y > j.h - 6 ? 4 : 0); ctx.fillStyle = y % 5 === Math.floor(now / 60) % 5 ? '#ffffff' : '#8ae0dc'; ctx.fillRect(Math.round(j.x - w), Math.round(j.y - y), Math.round(w * 2), 1); } });
      if (s.hold) add(9000, () => { const b = buddyAt(); const u = s.hold.t; ctx.save(); ctx.translate(Math.round(b.x + 11), Math.round(b.y - 6)); ctx.rotate(-0.5 + Math.sin(u * Math.PI) * 0.8); ctx.drawImage(thing('shovel'), -3, -8 + Math.round(Math.sin(u * Math.PI) * 5)); ctx.restore(); });
      if (s.swim) add(s.swim.y, () => { const q = s.swim; ripple(ctx, q.x, q.y, 9); const cells = buddyCells(h.species || 'fox'); cells.slice(0, 11).forEach((r, y) => r.forEach((v, x) => { if (!v) return; ctx.fillStyle = v; ctx.fillRect(Math.round(q.x) + (q.flip ? 10 - x : x - 10), Math.round(q.y) - 10 + y + (Math.floor(now / 300) % 2), 1, 1); })); });
      { const P = s.parrot; add(P.pose.startsWith('fly') ? 9000 : P.y + (P.y === PERCH.y ? 40 : 6), () => { const im = parrot(P.pose); if (P.pose.startsWith('fly')) img(ctx, im, P.x - 7, P.y - 6, !P.flip); else img(ctx, im, P.x - (P.flip ? 8 : 5), P.y - 11, P.flip); }); }
      list.sort((a, b) => a[0] - b[0]).forEach(([, fn]) => fn());
      for (const q of s.parts) { const k = q.t / q.life; ctx.fillStyle = `rgba(${q.c},${(q.a * (1 - k)).toFixed(3)})`; disc(ctx, q.x, q.y, q.r + q.gr * k); }
      if (!m.night) drawCues(ctx, now);
    },
    /** What shines by itself at night: the ship's windows and lantern, the skull's eyes, and the ghost ship. */
    glow(ctx, frame) {
      const now = frame * (1000 / FPS); const x = SX + Math.round(s.roll); const y = SY + Math.round(Math.sin(now / 900) * 0.6);
      ctx.fillStyle = 'rgba(255,200,90,0.16)'; ctx.fillRect(x + 6, y + 85, 38, 14); for (const i of [0, 1, 2]) { ctx.fillStyle = '#ffd24a'; ctx.fillRect(x + 10 + i * 11, y + 87, 8, 7); ctx.fillStyle = '#fff0a0'; ctx.fillRect(x + 11 + i * 11, y + 88, 3, 3); ctx.fillStyle = '#6a4428'; ctx.fillRect(x + 13 + i * 11, y + 87, 1, 7); }
      const blink = (now % 5200) < 160; if (!blink) for (const [ex, k] of [[311, 1], [357, -1]]) { const r = 3 + Math.sin(now / 700) * 0.6; ctx.fillStyle = 'rgba(126,240,160,0.22)'; disc(ctx, ex, 568, r + 4); ctx.fillStyle = '#7ef0a0'; disc(ctx, ex + k, 568, r); ctx.fillStyle = '#f0fff4'; disc(ctx, ex + k, 567, 1); }
      const G = s.ghost; if (G) {
        const im = tinted('ghostship|life', ship(), GHOSTLY, 214); const by = Math.round(Math.sin(now / 500) * 2) + Math.round((1 - G.up) * SHIP.water); ctx.save(); ctx.beginPath(); ctx.rect(0, 0, m.aw, G.y - 2); ctx.clip(); img(ctx, im, G.x - 79, G.y - SHIP.water + by); for (let i = 0; i < 3; i += 1) foot(ctx, ghost(G.boo === 2 ? 'eek' : 'boo', Math.floor(now / 160) % 3), G.x - 24 + i * 22, G.y - 28 + by - (G.boo ? Math.abs(Math.sin(now / 120 + i)) * 6 : 0)); ctx.restore();
        ctx.fillStyle = 'rgba(192,248,216,0.8)'; for (let i = -58; i < 50; i += 1) if ((i + Math.floor(now / 170)) % 6 > 1) ctx.fillRect(Math.round(G.x) + i, G.y - 2, 1, 1);
      }
      drawCues(ctx, now);
    },
    /** Starts one of the big gags (the preview's buttons); false while the buddy is busy. */
    show(what) {
      const p = patchOf(H(true).chest); const at = { fight: [T.x, T.y - 22], plank: [PLANK.x, PLANK.y + 13], cannon: [ON.gun, DECK - 16], nest: [NEST.x, NEST.y], chest: p && [p.x, p.y], ghost: 1 }[what];
      if (!at || holds()) return false; if (what === 'ghost') { act()?.walk?.(240, 806, () => run('ghost', ghostGag)); return true; } return this.poke(...at);
    },
    /** A tap (map coords). */
    poke(x, y) {
      const hit = (X, Y, rx, ry = rx) => Math.abs(x - X) < rx && Math.abs(y - Y) < ry;
      if (s.gun?.phase === 'aim') { s.gun.phase = 'fire'; return true; }
      if (s.fight) { if (s.fight.ready) s.fight.hit = true; else if (s.fight.soon) s.fight.early = true; return true; }
      if (s.scope && s.scope.t > 1.5) { s.scope.skip = true; return true; }
      if (holds()) return false; // (ferry() keeps where it was going)
      if (s.choose) { const b = buddyAt(); if (hit(b.x, b.y - 46, 46, 48) && !hit(s.choose.p.x, s.choose.p.y, 9, 7)) { s.choose.i += 1; say('tap', y); return true; } }
      for (const p of PATCHES) if (hit(p.x, p.y - 1, 12, 9)) return tapPatch(p);
      if (s.choose) { s.choose = null; mine('Maybe later.', 1.2); }
      // the ship
      if (hit(NEST.x, NEST.y - 2, 15, 16)) return onDeck(nestGag);
      if (hit(PLANK.x, PLANK.y + 13, 11, 15)) return onDeck(plankGag);
      if (hit(ON.gun, DECK - 16, 24, 18)) return onDeck(function* shoot() { run('shot', gunGag); });
      if (hit(ON.wheel, DECK - 22, 20, 14)) return onDeck(wheelGag);
      if (x > SX + 4 && x < SX + SHIP.w - 4 && y > SY + 24 && y < LINE) { if (hit(ON.mast + 10, SY + 50, 50, 28)) return onDeck(nestGag); return onDeck(function* stroll() { yield deckWalk(clamp(x, ON.x0, ON.x1 - 20)); }); }
      const P = s.parrot; if (hit(P.x, P.y - 4, 10, 11)) { run('parrot', function* chat() { yield* parrotTalk(pick(PARROT_LINES), { x: P.x, y: P.y }, 2.2); }); return true; }
      if (hit(POST.x, 174, 17, 20)) { act()?.walk?.(POST.x - 26, POST.y - 4, () => act()?.read?.({ name: 'Treasure of the day', pic: lootPic('map'), pages: H(true).pages })); return true; }
      if (hit(T.x, T.y - 22, 18, 28)) return walkThen(TONY.me.x, TONY.me.y, 'fight', fightGag);
      if (hit(CAVE.x, CAVE.y - 14, 32, 22)) { act()?.walk?.(CAVE.x - 4, CAVE.y + 14, () => { const pg = H(true).heap; act()?.read?.({ name: 'The treasure heap', pic: lootPic('gold'), pages: pg.map((q) => q.text), pics: pg.map((q) => lootPic(q.id || 'gold')) }); }); return true; }
      if (hit(s.cook.x, s.cook.y - 8, 12, 13) || hit(POT.x, POT.y - 18, 20, 24)) { talk(pick(SOUPS), s.cook.x + 12, s.cook.y - 26, 2.2, 'cook'); say('plop', y); splash(POT.x, 568, 6, 20, '168,192,74'); return true; }
      if (s.nap && hit(NAP.x, NAP.y - 8, 26, 14)) { talk('Five more minutes...', NAP.x, NAP.y - 14, 2, 'nap'); say('grumble', y); return true; }
      if (!s.boat && hit(ISLE.x, ISLE.y - 10, 14, 16)) { s.isle.read = 2.4; talk(pick(['No boats today. Good.', 'Shh. I am reading.', 'Page two is wet.']), ISLE.x, ISLE.y - 20, 2.2, 'castaway'); return true; }
      return false;
    },
  };
}
