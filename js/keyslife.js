// The Florida Keys' moving things (maplife.js runs them, one art pixel to one village pixel):
//
// - The Key Lime, the kid's own little boat. Tap one of the small keys (or anything on it) and the
//   buddy walks to the nearest dock, sails over and hops off; tap the boat and it goes out, and then
//   every tap on the water sails it there. Left on the other side, it is nudged over by a manatee.
//   A quest tapped from a small key brings the buddy back first, then on to the villager (ferry()).
// - Out on the water a shark's fin may follow the boat (it is never what you think), and once in a
//   while a waterspout picks the boat up, spins it and puts it down.
// - The mangrove key: a nice log to sit on. It is not a log.
// - The flamingos asleep on one leg: wake one and they all go down like dominoes.
// - The tiny deer trot after the buddy, and one swims after the boat when it leaves.
// - The reef: the buddy goes in with a snorkel. Somebody lives in that hole. The first dive of a day is
//   down to the old shipwreck, for one more find for the Hemingway House's porch (wreck.js).
// - On the big keys: a pelican that eats the bakery's pie whole, key limes to try (SOUR), Hemingway's
//   six-toed cats (high six!), his pool (CANNONBALL!) and his sign to read, a conch shell to blow,
//   the chickens crossing the bridge, and an iguana that drops out of its palm when it gets cold.
//
// Each gag is a little script: a generator that yields seconds to wait, or a function called every
// step until it returns true. Land animals never swim through land or walk on the sea, and nothing
// fades away: it goes under water, behind something or off the map.

import * as S from './keyssprites.js';
import { isleDepth, isleAt } from './isles.js';
import { findPath, CELL } from './walkgrid.js';
import { sounds } from './fx.js';
import { WRECK, WRECK_FINDS, wreckFind, porchPages } from './wreck.js';

const FPS = 12.5;
const SAIL = 58; // the boat, village pixels a second
const BRIDGE = { x0: 205, x1: 243, y0: 266, y1: 450, gapTop: 322, gapBottom: 394 }; // its deck, and the rows where a boat goes under it
/** The docks: where the boat lies, and where the buddy steps on and off. */
export const DOCKS = {
  town: { key: 'main', x: 292, y: 322, step: { x: 292, y: 296 }, off: { x: 292, y: 272 } },
  south: { key: 'main', x: 188, y: 760, step: { x: 188, y: 734 }, off: { x: 188, y: 706 } },
  croc: { key: 'croc', x: 184, y: 366, step: { x: 152, y: 357 }, off: { x: 128, y: 357 } },
  flamingo: { key: 'flamingo', x: 262, y: 372, step: { x: 292, y: 363 }, off: { x: 312, y: 363 } },
  deer: { key: 'deer', x: 234, y: 818, step: { x: 204, y: 809 }, off: { x: 178, y: 809 } },
};
const REEF = { x: 296, y: 838 }; // where the boat drops its anchor
const LOG = { x: 90, y: 369 };
const POOL = { x: 345, y: 606, side: { x: 302, y: 614 } };
const SIGN = { x: 282, y: 552 };
const CONCH = { x: 249, y: 676 };
const PIE = { x: 338, y: 104 };
const PERCH = { x: 319, y: 293 };
const IGUANA = { x: 262, y: 452, foot: { x: 268, y: 485 } };
const CHICKENS = [[116, 148], [208, 150], [224, 164], [226, 210], [224, 284], [224, 424], [222, 500], [224, 548], [270, 570], [322, 568]];
const FOAM = '255,255,255';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let ART = null;
function art() {
  if (ART) return ART;
  const all = (fn, ...names) => Object.fromEntries(names.map((n) => [n, fn(n)]));
  ART = {
    boat: { side: [0, 1, 2, 3].map(S.boatSide), front: S.boatEnd(false), back: S.boatEnd(true) },
    croc: all(S.croc, 'log', 'peek', 'up', 'run0', 'run1'), crocSwim: S.crocSwim(),
    flam: all(S.flamingo, 'sleep', 'look', 'step0', 'step1', 'eat', 'flat'),
    deer: [false, true].map((buck) => Object.fromEntries(['stand', 'graze', 'walk0', 'walk1', 'hop'].map((p) => [p, S.deer(p, buck)]))), deerSwim: S.deerSwim(),
    fin: S.fin(), toyFin: S.toyFin(), dolphin: S.dolphin(), hammer: [S.hammer(), S.hammer(true)], nurse: S.nurse(),
    manatee: [0, 1].map(S.manatee), turtle: [0, 1].map(S.turtle), pel: all(S.pelican, 'sit', 'pie', 'fly0', 'fly1'), pie: S.pie(),
    cats: Array.from({ length: S.CAT_COATS }, (_, c) => all((p) => S.cat(c, p), 'sit', 'walk0', 'walk1', 'loaf', 'five')),
    hen: all(S.chicken, 'r0', 'r1', 'crow', 'h0', 'h1', 'c0', 'c1'), ig: all(S.iguana, 'hang', 'stiff', 'walk0', 'walk1'),
    lime: S.lime(), duck: S.duck(), fish: [0, 1, 2, 3].map(S.fish), penny: S.penny(),
    finds: Object.fromEntries(WRECK_FINDS.map((f) => [f.id, S.wreckFindPic(f.id)])), boot: S.boot(), diver: S.diver(), octo: [S.octopus(), S.octopus(false, true), S.octopus(true), S.octopus(true, true)],
  };
  return ART;
}

// Checked against en.wikipedia.org/wiki/Ernest_Hemingway_House and .../Polydactyl_cat (2026-12-24).
/** The Hemingway House's porch: its floor's row, and where each find stands, either side of the door. */
const SHELF = 530; // (the porch's upper row is a shelf along the wall)
const PORCH = { y: 543, at: [[297, 1], [308, 1], [337, 1], [350, 1], [363, 1], [297, 0], [308, 0], [337, 0], [350, 0], [363, 0]].map(([x, up]) => ({ x, y: up ? SHELF : 543 })), walk: { x: 322, y: 564 } };
const HISTORY = [
  'Ernest Hemingway lived here! He was a famous writer. He came to Key West with his wife Pauline, and in 1931 they moved into this house.',
  'The house was built in 1851 by Asa Tift. He was a salvager: when ships were wrecked on the reef, he went out to save what was on them.',
  'Hemingway wrote in the morning and went fishing in the afternoon. He wrote the book "To Have and Have Not" here, and it is set in Key West.',
  'The pool was the first one in Key West. It cost $20,000! The story goes that Hemingway took a penny out of his pocket and said, "Here, take the last penny I\'ve got!" There is still a penny in the cement.',
  'About 60 cats live here now, and about half of them have SIX toes. The story goes that a ship\'s captain gave Hemingway a white six-toed cat named Snow White. Today the house is a museum.',
];

/** The sea as the boat sees it: a grid for findPath(), blocked on land, in the shallows, at the docks and along the bridge but for its middle arches. */
export function waterGrid(L) {
  const wa = L.water[0];
  const cols = Math.ceil(L.W / CELL); const rows = Math.ceil(L.H / CELL);
  const grid = new Uint8Array(cols * rows); grid.cols = cols; grid.rows = rows;
  const docks = L.crossings.filter((c) => c.kind === 'dock').map((c) => c.box);
  for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) {
    const x = c * CELL + CELL / 2; const y = r * CELL + CELL / 2;
    const near = x < 20 || x > L.W - 20 || y < 34 || y > L.H - 14 || isleDepth(wa, x, y) < 9 || isleDepth(wa, x, y - 9) < 4
      || (x > BRIDGE.x0 - 6 && x < BRIDGE.x1 + 6 && y > BRIDGE.y0 && y < BRIDGE.y1 && (y < BRIDGE.gapTop || y > BRIDGE.gapBottom))
      || (x > WRECK.x - 40 && x < WRECK.x + 40 && y > WRECK.y - 54 && y < WRECK.y + 18) // the wreck, and her mast
      || docks.some(([bx, by, bw, bh]) => x > bx - 10 && x < bx + bw + 10 && y > by - 2 && y < by + bh + 8);
    if (near) grid[r * cols + c] = 1;
  }
  return grid;
}

export function keysLife(m) {
  const L = m.layout;
  const wa = L?.water?.[0];
  if (!wa?.isles) return { step() {}, draw() {} };
  const A = art();
  const act = () => m.act || null;
  const sea = waterGrid(L);
  const depth = (x, y) => isleDepth(wa, x, y);
  /** The key a spot is on (or its dock): 'main' for the two big ones, null out in the water or on a palm's own little islet. */
  const keyOf = (x, y) => {
    const dock = Object.values(DOCKS).find((d) => Math.hypot(x - d.step.x, y - d.step.y) < 24);
    if (dock) return dock.key;
    if (L.onBridge?.(x, y) || (x > BRIDGE.x0 - 4 && x < BRIDGE.x1 + 4 && y > BRIDGE.y0 - 4 && y < BRIDGE.y1 + 4)) return 'main';
    if (depth(x, y) > 6) return null;
    const id = isleAt(wa, x, y).id;
    return id === 'north' || id === 'south' ? 'main' : id.startsWith('speck') ? null : id;
  };
  const buddyAt = () => m.buddy?.() || { x: -999, y: -999 };
  const look = (cls, on) => act()?.look?.(cls, on);

  const s = {
    t: 0, view: { top: 0, bottom: m.ah },
    boat: { x: DOCKS.town.x, y: DOCKS.town.y, dock: 'town', path: [], dx: 1, dy: 0, view: 'side', flip: true, lift: 0, spin: 0, go: null },
    ride: null, // { stage: 'walk' | 'wait' | 'aboard', dock, dest }
    push: 0, // the manatee behind the empty boat
    trail: [], sailed: 0, nextFin: rand(3, 6), fin: null, spout: null,
    croc: { x: LOG.x, y: LOG.y, pose: 'log', flip: false, wet: false, rest: 0 },
    flam: [[337, 369], [353, 378], [369, 383], [384, 381], [398, 373]].map(([x, y], i) => ({ x, y, pose: 'sleep', flip: i % 2 === 1, fall: 0 })),
    deer: [[82, 800], [112, 806], [98, 822]].map(([x, y], i) => ({ x, y, tx: x, ty: y, buck: i === 1, pose: 'stand', flip: i === 1, wait: 1 + i, hop: 0 })),
    swimmer: null, snorkel: null, nurse: null, turtle: { a: 0 },
    school: Array.from({ length: 11 }, (_, i) => ({ k: i % 4, a: rand(0, 6), r: rand(6, 16), s: rand(0.7, 1.2) })), heart: 0,
    pel: { x: PERCH.x, y: PERCH.y, pose: 'sit', flip: true, pie: false }, pie: true,
    cats: [[312, 574, 'loaf'], [336, 580, 'sit'], [360, 574, 'sit'], [388, 582, 'loaf']].map(([x, y, pose], i) => ({ coat: i, x, y, pose, home: x, tx: x, flip: i % 2 === 0, wait: rand(3, 9) })),
    flock: { d: 0, dir: 1, wait: 2, crow: 0 }, ig: { x: IGUANA.x, y: IGUANA.y, pose: 'hang', flip: false, shiver: 0 },
    duck: null, limes: [], leap: null, herd: null,
    parts: [], bubbles: [],
  };
  const inView = (y, pad = 30) => y > s.view.top - pad && y < s.view.bottom + pad;
  const say = (name, y, ...args) => { if (inView(y)) sounds[name]?.(...args); };
  const puff = (x, y, o = {}) => { if (s.parts.length < 240) s.parts.push({ x, y, vx: o.vx ?? rand(-4, 4), vy: o.vy ?? rand(-6, 0), r: o.r ?? 1, gr: o.gr ?? 1, life: o.life ?? 0.9, t: 0, c: o.c || FOAM, a: o.a ?? 0.85, g: o.g || 0, heart: o.heart }); };
  const splash = (x, y, n = 14, v = 40) => { for (let i = 0; i < n; i += 1) puff(x + rand(-6, 6), y, { vx: rand(-v, v) * 0.6, vy: rand(-v * 1.6, -v * 0.5), g: 130, r: i % 3 ? 0.6 : 1.4, gr: 0, life: rand(0.5, 0.9), c: i % 2 ? '172,238,226' : FOAM, a: 1 }); };
  const talk = (text, x, y, d = 1.8, who = '') => { s.bubbles = s.bubbles.filter((b) => b.who !== who); s.bubbles.push({ text, x, y, t: d, who }); };
  const mine = (text, d = 1.6) => talk(text, 0, 0, d, 'buddy');

  // ---------- the scripts ----------
  const scripts = new Map();
  const running = (name) => scripts.has(name);
  const run = (name, make) => { if (running(name)) return false; scripts.set(name, { g: make(), wait: 0, until: null }); return true; };
  const stepScripts = (dt) => {
    for (const [name, q] of [...scripts]) {
      if (q.until) { if (!q.until(dt)) continue; q.until = null; } else if ((q.wait -= dt) > 0) continue;
      const { value, done } = q.g.next();
      if (done) scripts.delete(name); else if (typeof value === 'function') q.until = value; else q.wait = value || 0;
    }
  };
  /** Runs fn(0..1) over so many seconds. */
  const over = (secs, fn) => { let t = 0; return (dt) => { t += dt; fn(Math.min(1, t / secs)); return t >= secs; }; };
  /** Moves thing o to (x, y) at a speed. */
  const moveTo = (o, x, y, v, each) => (dt) => {
    const dx = x - o.x; const dy = y - o.y; const d = Math.hypot(dx, dy); const k = Math.min(d, v * dt);
    if (d > 0.01) { o.x += (dx / d) * k; o.y += (dy / d) * k; }
    if (Math.abs(dx) > 1) o.flip = dx < 0;
    each?.(dt);
    return d <= v * dt + 0.01;
  };

  // ---------- the boat ----------
  const B = s.boat;
  const route = (to) => findPath(sea, B, to);
  const far = (path, from) => path.reduce((n, p, i) => { const q = i ? path[i - 1] : from; return n + Math.hypot(p.x - q.x, p.y - q.y); }, 0);
  /** Sends the boat somewhere: a dock's name, or a spot on the water. */
  const sail = (to) => {
    const d = typeof to === 'string' ? DOCKS[to] : to;
    B.go = typeof to === 'string' ? to : null;
    if (B.dock === B.go && B.go) { B.path = []; return true; }
    B.path = route(d);
    if (!B.path.length) return false;
    if (B.go) B.path.push({ x: d.x, y: d.y });
    B.dock = null;
    return true;
  };
  const moveBoat = (dt) => {
    if (s.spout?.up) return;
    if (!B.path.length) return;
    let step = (s.ride?.stage === 'aboard' ? SAIL : 84) * dt;
    s.sailed += dt;
    while (step > 0 && B.path.length) {
      const q = B.path[0]; const dx = q.x - B.x; const dy = q.y - B.y; const d = Math.hypot(dx, dy);
      if (d > 0.5) { const k = Math.min(1, dt * 5); B.dx += (dx / d - B.dx) * k; B.dy += (dy / d - B.dy) * k; }
      if (d <= step) { B.x = q.x; B.y = q.y; B.path.shift(); step -= d; } else { B.x += (dx / d) * step; B.y += (dy / d) * step; step = 0; }
    }
    const side = Math.abs(B.dx) > Math.abs(B.dy) * (B.view === 'side' ? 0.75 : 1.2);
    B.view = side ? 'side' : B.dy > 0 ? 'front' : 'back';
    if (Math.abs(B.dx) > 0.25) B.flip = B.dx < 0;
    s.trail.push({ x: B.x, y: B.y }); if (s.trail.length > 60) s.trail.shift();
    const under = B.x > BRIDGE.x0 - 14 && B.x < BRIDGE.x1 + 14 && B.y > BRIDGE.y0 && B.y < BRIDGE.y1;
    if (!under) for (let i = 0; i < 2; i += 1) puff(B.x - B.dx * 19 + rand(-3, 3), B.y - B.dy * 6 + rand(-2, 1), { vx: -B.dx * 6 + rand(-6, 6), vy: -B.dy * 4 + rand(-3, 3), r: 0.6, gr: 1.8, life: 0.9, a: 0.7 });
    if (!B.path.length) {
      s.sailed = 0; s.trail = [];
      if (B.go) { B.dock = B.go; B.go = null; const D = DOCKS[B.dock]; if (B.dock !== 'town' && B.dock !== 'south') { B.view = 'side'; B.flip = D.step.x < D.x; } else B.view = 'side'; }
    }
  };
  /** The dock to leave from (or land at): the shortest way in all, for a walk from `spot` and a sail to `to`. */
  const bestDock = (key, spot, to) => {
    const names = Object.keys(DOCKS).filter((n) => DOCKS[n].key === key);
    if (names.length < 2) return names[0];
    const cost = (n) => { const D = DOCKS[n]; const w = to ? findPath(sea, D, to) : []; const across = (spot.y < 360) !== (D.y < 360); return Math.hypot(spot.x - D.step.x, spot.y - D.step.y) + (across ? 60 : 0) + far(w, D) * 0.8; };
    return names.sort((a, b) => cost(a) - cost(b))[0];
  };
  const aboard = () => s.ride?.stage === 'aboard';
  const seat = () => {
    if (!aboard() || s.snorkel) return;
    act()?.put?.(B.x - (B.view === 'side' ? (B.flip ? -2 : 2) : 0), B.y - (B.view === 'side' ? 7 : 10) - B.lift, B.flip ? -1 : 1);
    look('v-riding', true); look('v-boating', true);
    look('v-gone', Math.abs(B.x - (BRIDGE.x0 + BRIDGE.x1) / 2) < 24 && B.y > BRIDGE.y0 && B.y < BRIDGE.y1);
  };
  const plain = () => { look('v-riding', false); look('v-boating', false); look('v-gone', false); look('scared', false); };
  /** Where a trip's boat goes: a key's dock, the reef, or nowhere yet (dest.free). */
  const goalOf = (dest) => (dest.reef ? REEF : dest.free ? dest.at || null : bestDock(dest.key, dest.to, null));
  const landing = (dest) => (dest.key === 'main' ? (() => { const names = ['town', 'south']; const c = (n) => far(findPath(sea, B, DOCKS[n]), B) + Math.hypot(dest.to.x - DOCKS[n].step.x, dest.to.y - DOCKS[n].step.y) * 1.3 + ((dest.to.y < 360) !== (DOCKS[n].y < 360) ? 80 : 0); return names.sort((a, b) => c(a) - c(b))[0]; })() : goalOf(dest));
  const depart = (dest) => {
    s.ride.dest = dest;
    if (dest.free && !dest.at) { mine('Tap the water!', 3); return; }
    if (!sail(dest.reef || dest.free ? goalOf(dest) : landing(dest))) { s.ride.dest = { free: true }; return; }
    say('motor', B.y);
  };
  /** Off on a trip from wherever the buddy is on land. */
  const setOut = (dest) => {
    if (!act()) return false;
    const b = buddyAt(); const key = keyOf(b.x, b.y) || 'main';
    const target = dest.reef ? REEF : dest.free ? null : DOCKS[goalOf(dest)];
    const dock = dest.free && !dest.at && B.dock && DOCKS[B.dock].key === key ? B.dock : bestDock(key, b, target);
    s.ride = { stage: 'walk', dock, dest, t: 0 };
    if (B.dock !== dock) { sail(dock); s.push = 1; }
    const D = DOCKS[dock];
    asking = true;
    act().walk(D.step.x, D.step.y, () => { if (s.ride?.stage === 'walk') s.ride.stage = 'wait'; });
    asking = false;
    return true;
  };
  let asking = false; // the boat itself sent the buddy walking
  const land = () => {
    const { dest } = s.ride; const D = DOCKS[B.dock];
    s.ride = null; plain();
    act()?.put?.(D.step.x, D.step.y, D.off.x < D.step.x ? -1 : 1);
    say('board', D.y);
    if (dest.key === 'deer' || D.key === 'deer') s.herd = null;
    const to = dest.to || D.off;
    act()?.go?.(to.x, to.y, dest.goal || null);
  };
  const stepRide = (dt) => {
    const R = s.ride;
    if (B.dock && s.push) s.push = 0;
    if (!R) {
      // found out at sea without the boat (the map was put away in the middle of a trip): the boat is right here
      const b = buddyAt();
      if (b.x > 0 && !running('snorkel') && !running('pool') && depth(b.x, b.y) > 14 && keyOf(b.x, b.y) === null) { Object.assign(B, { x: b.x, y: b.y, path: [], dock: null }); s.ride = { stage: 'aboard', dest: { free: true }, t: 0 }; }
      return;
    }
    R.t += dt;
    const b = buddyAt();
    if (R.stage === 'walk') {
      const D = DOCKS[R.dock];
      if (Math.hypot(b.x - D.step.x, b.y - D.step.y) < 9) R.stage = 'wait'; else if (R.t > 60) s.ride = null;
    } else if (R.stage === 'wait') {
      if (B.dock === R.dock) {
        R.stage = 'aboard'; act()?.stop?.();
        const D = DOCKS[R.dock];
        // turned round to face the way out
        B.flip = D.key === 'croc' ? false : D.key === 'flamingo' ? true : B.flip; B.dx = B.flip ? -1 : 1; B.dy = 0;
        say('board', B.y); splash(B.x, B.y, 5, 14);
        if (B.dock === 'deer') run('swimmer', swimmer);
        depart(R.dest);
      }
    } else if (!s.snorkel) {
      // put somewhere else by the village (indoors and out again): the trip is over
      if (R.seated && Math.hypot(b.x - B.x, b.y - B.y + B.lift) > 40) { s.ride = null; plain(); if (!B.dock) sail(bestDock('main', b, null)); return; }
      R.seated = true;
      seat();
      if (!B.path.length && !s.spout) {
        if (R.dest.reef && Math.hypot(B.x - REEF.x, B.y - REEF.y) < 12) run('snorkel', snorkel);
        else if (B.dock && !R.dest.free && DOCKS[B.dock].key === R.dest.key) land();
        else if (B.dock && !R.dest.free) R.dest = { free: true };
      }
    }
  };
  /**
   * The village asks before each walk: does the buddy need the boat to get to `to` (map pixels)?
   * Returns true when the boat has it in hand: it takes the buddy over and sends it on to its goal.
   */
  const ferry = (to, goal) => {
    if (asking) return false;
    if (running('snorkel') || running('pool')) { if (goal) after = { to, goal }; return true; }
    const wet = depth(to.x, to.y) > 12 && !keyOf(to.x, to.y) && !goal; // (out on the open water)
    const key = keyOf(to.x, to.y) || (wet ? null : near(to));
    if (aboard()) {
      if (key) depart({ key, to, goal }); else depart({ free: true, at: to });
      return true;
    }
    const b = buddyAt();
    if (!key || key === (keyOf(b.x, b.y) || 'main')) { s.ride = null; return false; }
    return setOut({ key, to, goal });
  };
  const near = (p) => { const id = isleAt(wa, p.x, p.y).id; return id === 'north' || id === 'south' ? 'main' : id.startsWith('speck') ? null : id; };
  let after = null; // a walk asked for in the middle of a gag that has the buddy

  // ---------- out on the water ----------
  const back = (n) => s.trail[Math.max(0, s.trail.length - 1 - n)] || { x: B.x - B.dx * n * 4, y: B.y - B.dy * n * 4 };
  const NOT_SHARKS = ['hammer', 'manatee', 'dolphin'];
  function* finGag() {
    const F = s.fin = { x: B.x - B.dx * 90, y: B.y - B.dy * 60 + 14, flip: B.flip, kind: 'fin', up: 0 };
    say('dundun', F.y);
    let t = 0; let beat = 0;
    yield (dt) => {
      t += dt; beat += dt;
      if (beat > 1.3 - t * 0.12) { beat = 0; say('dundun', F.y); }
      const q = back(9); const k = Math.min(1, dt * (0.9 + t * 0.35));
      const nx = F.x + (q.x - F.x) * k; const ny = F.y + (q.y + 8 - F.y) * k;
      if (depth(nx, ny) > 6) { if (Math.abs(nx - F.x) > 0.3) F.flip = nx < F.x; F.x = nx; F.y = ny; }
      F.up = Math.min(1, F.up + dt * 2);
      if (t > 1.6) look('scared', aboard());
      return t > 4.6 || (t > 2 && !B.path.length);
    };
    // ta-da
    const last = s.lastFin; const kind = pick(NOT_SHARKS.filter((k) => k !== last)); s.lastFin = kind;
    const hold = { path: B.path }; B.path = []; // everybody stops
    look('scared', aboard());
    yield 0.5;
    F.kind = kind; F.up = 0; splash(F.x, F.y, 16, 34); say('splash', F.y);
    if (kind === 'dolphin') {
      s.fin = null; look('scared', false);
      s.leap = { x0: F.x, y: F.y, x1: clamp(B.x + (B.x > F.x ? 62 : -62), 24, m.aw - 24), h: 46, u: 0 };
      say('whee', F.y); mine('Wheee!', 1.4);
      yield over(1.5, (u) => { if (s.leap) s.leap.u = u; });
      if (s.leap) splash(s.leap.x1, s.leap.y, 14, 30);
      s.leap = null;
    } else {
      yield over(0.35, (u) => { F.up = u; });
      yield 0.4;
      look('scared', false);
      talk(kind === 'hammer' ? 'Can I come too?' : 'I got a costume!', F.x, F.y - 26, 2.2, 'fin');
      yield 2.4;
      if (kind === 'hammer') { mine('Phew!', 1.2); yield 0.8; }
      yield over(0.5, (u) => { F.up = 1 - u; });
      splash(F.x, F.y, 6, 18); s.fin = null;
    }
    if (aboard() && !B.path.length) B.path = hold.path; // and on we go
  }
  function* spoutGag() {
    const W = s.spout = { x: B.x + (B.x > 224 ? -70 : 70), y: B.y - 4, h: 0, up: false, s: 0 };
    yield over(1.2, (u) => { W.h = u * 110; });
    say('geyser', W.y); mine('Uh oh...', 1.6);
    yield (dt) => { W.x += (B.x - W.x) * dt * 2; W.y += (B.y + 2 - W.y) * dt * 2; return Math.abs(W.x - B.x) < 8; };
    W.up = true; look('scared', true);
    yield over(2.8, (u) => { W.x = B.x; W.y = B.y + 2; B.lift = Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.5) * 42 + Math.sin(u * 22) * 3; B.spin = Math.floor(u * 22) % 4; });
    yield over(0.5, (u) => { B.lift = 42 * (1 - u * u); });
    B.lift = 0; B.spin = 0; W.up = false; splash(B.x, B.y, 24, 46); say('splash', B.y); look('scared', false);
    mine('AGAIN!', 1.6);
    yield over(1.4, (u) => { W.h = 110 * (1 - u); W.x += 1.4; });
    s.spout = null;
  }
  const stepSea = (dt) => {
    if (aboard() && B.path.length && !s.spout && !s.fin) {
      s.nextFin -= dt;
      const left = far(B.path, B); const open = depth(B.x, B.y) > 16 && Math.abs(B.x - 224) > 50;
      if (s.nextFin < 0 && open && left > 40) { s.nextFin = rand(16, 34); if (s.lastFin && Math.random() < 0.25) run('spout', spoutGag); else run('fin', finGag); }
    }
    // dolphins jump on their own now and then, out in the deep
    if (!s.leap && !s.fin && !running('fin') && Math.random() < dt * 0.05) {
      const spot = pick([[424, 440], [420, 300], [24, 440], [420, 720], [400, 862]].filter(([, y]) => inView(y, 0)));
      if (spot) run('leap', function* () { const [x, y] = spot; const x1 = x > 224 ? x - 44 : x + 44; s.leap = { x0: x, x1, y, h: 28, u: 0 }; splash(x, y, 7, 20); say('plop', y); yield over(1.3, (u) => { if (s.leap) s.leap.u = u; }); splash(x1, y, 9, 22); s.leap = null; });
    }
  };

  // ---------- the log ----------
  const C = s.croc;
  function* crocGag() {
    act()?.stop?.();
    mine('What a nice log.', 1.6);
    yield 0.6;
    let sat = true; const sit = () => { if (sat) { act()?.put?.(LOG.x - 2, LOG.y - 4, 1); look('v-riding', true); look('v-boating', true); } return true; };
    sit();
    yield 0.9; C.pose = 'peek'; yield 0.5; C.pose = 'log'; yield 0.4; C.pose = 'peek'; say('tok', C.y); yield 0.4;
    mine('...', 0.7); yield 0.6;
    C.pose = 'up'; C.y -= 3; sat = false; look('v-riding', false); look('v-boating', false); look('scared', true);
    act()?.put?.(LOG.x + 8, LOG.y - 12, -1);
    mine('AAAAH!', 1.4); talk('AAAAH!', C.x + 26, C.y + 20, 1.4, 'croc'); say('eep', C.y);
    yield 0.9; C.y += 3;
    act()?.run?.(DOCKS.croc.step.x, DOCKS.croc.step.y);
    // it is every bit as scared, and off it goes the other way, into the water
    let f = 0;
    yield moveTo(C, 126, 392, 70, (dt) => { f += dt; C.pose = Math.floor(f * 10) % 2 ? 'run1' : 'run0'; puff(C.x - 20, C.y, { c: '146,120,100', vy: -4, life: 0.5 }); });
    splash(C.x, C.y, 22, 42); say('splash', C.y); look('scared', false);
    C.wet = true; C.up = 0;
    yield 1.2;
    talk('It was a shy one.', 128, 330, 2.2, 'croc');
    for (const [x, y] of [[150, 420], [110, 428], [60, 424], [116, 402]]) yield moveTo(C, x, y, 20, () => { C.flip = x < C.x; });
    // out it climbs, when nobody is on its spot
    yield () => { const b = buddyAt(); return Math.hypot(b.x - LOG.x, b.y - LOG.y) > 44; };
    C.wet = false; f = 0; splash(C.x, C.y, 8, 20);
    yield moveTo(C, LOG.x, LOG.y, 16, (dt) => { f += dt; C.pose = Math.floor(f * 4) % 2 ? 'run1' : 'run0'; });
    C.flip = false; C.pose = 'log'; C.rest = 6;
  }

  // ---------- the flamingos ----------
  function* dominoes() {
    const F = s.flam;
    if (Math.abs(buddyAt().x - F[0].x) < 34) act()?.stop?.(); // the buddy watches from the first one's side
    F[0].pose = 'look'; F[0].flip = true; say('squawk', F[0].y); talk('HONK?!', F[0].x, F[0].y - 40, 1.2, 'flam');
    yield 0.7;
    for (const f of F) { f.flip = false; yield over(0.2, (u) => { f.fall = u; }); f.fall = 0; f.pose = 'flat'; f.flip = true; say('thud', f.y); yield 0.08; for (let i = 0; i < 4; i += 1) puff(f.x + rand(4, 26), f.y - rand(2, 8), { c: '255,166,184', vy: rand(-18, -6), vx: rand(-8, 12), g: 14, r: 0.8, gr: 0, life: 1.2 }); }
    yield 1.7;
    const b = buddyAt();
    for (const f of F) { f.pose = 'look'; f.flip = f.x > b.x; say('squeak', f.y); yield 0.22; }
    talk('Hmph!', F[2].x, F[2].y - 40, 1.6, 'flam');
    yield 2.4;
    for (const f of F) { f.pose = 'sleep'; f.flip = Math.random() < 0.5; yield 0.35; }
    yield 5;
  }

  // ---------- the tiny deer ----------
  function* swimmer() {
    // the smallest one can't bear it, and swims along behind for a bit
    const d = s.deer[2];
    yield 0.8;
    yield moveTo(d, 168, 812, 46); yield moveTo(d, 178, 834, 40);
    splash(d.x, d.y, 9, 20); say('plop', d.y); d.swim = true;
    let t = 0;
    yield (dt) => { t += dt; const q = back(12); const dx = q.x - d.x; const dy = q.y + 6 - d.y; const l = Math.hypot(dx, dy) || 1; const nx = d.x + (dx / l) * 26 * dt; const ny = d.y + (dy / l) * 26 * dt; if (depth(nx, ny) > 3) { d.x = nx; d.y = ny; } d.flip = dx < 0; return t > 5; };
    puff(d.x, d.y - 14, { heart: true, vy: -10, life: 1.4 });
    yield moveTo(d, 180, 836, 28);
    d.swim = false; splash(d.x, d.y, 6, 16);
    for (let i = 0; i < 6; i += 1) { d.flip = !d.flip; puff(d.x, d.y - 12, { vx: rand(-30, 30), vy: rand(-20, 0), g: 60, life: 0.5 }); yield 0.1; }
    yield moveTo(d, 130, 818, 40);
    d.tx = d.x; d.ty = d.y;
  }
  const deerLand = (x, y) => depth(x, y) < -5 && x > 66;
  const stepDeer = (dt) => {
    const b = buddyAt(); const guest = keyOf(b.x, b.y) === 'deer' && !aboard();
    // never all in one heap: a deer too near another steps aside
    for (const d of s.deer) for (const e of s.deer) {
      const dx = d.x - e.x; const dy = (d.y - e.y) * 1.6; const l = Math.hypot(dx, dy);
      if (d === e || l > 20 || (d === s.deer[2] && running('swimmer'))) continue;
      const nx = d.x + (l ? dx / l : 1) * 16 * dt; const ny = d.y + (l ? dy / l : 0) * 10 * dt;
      if (deerLand(nx, ny)) { d.x = nx; d.y = ny; }
    }
    s.deer.forEach((d, i) => {
      if (i === 2 && running('swimmer')) return;
      d.wait -= dt; d.hop = Math.max(0, d.hop - dt);
      if (guest) { // after the buddy they go, one behind the other
        const lead = i ? s.deer[i - 1] : b;
        const l = Math.hypot(lead.x - d.x, lead.y - d.y);
        if (l > (i ? 22 : 24)) { d.tx = lead.x; d.ty = lead.y + (i ? 0 : 3); } else { d.tx = d.x; d.ty = d.y; d.flip = b.x < d.x; }
      } else if (d.wait < 0) {
        d.wait = rand(3, 8);
        for (let n = 0; n < 8; n += 1) { const x = rand(74, 160); const y = rand(790, 834); if (deerLand(x, y)) { d.tx = x; d.ty = y; break; } }
        d.graze = Math.random() < 0.6;
      }
      const dx = d.tx - d.x; const dy = d.ty - d.y; const l = Math.hypot(dx, dy);
      if (l > 1.5) {
        const v = guest ? 44 : 13; const nx = d.x + (dx / l) * Math.min(l, v * dt); const ny = d.y + (dy / l) * Math.min(l, v * dt);
        if (deerLand(nx, ny)) { d.x = nx; d.y = ny; d.pose = guest ? 'trot' : 'walk'; if (Math.abs(dx) > 2) d.flip = dx < 0; } else { d.tx = d.x; d.ty = d.y; d.pose = 'stand'; }
      } else d.pose = d.graze && !guest ? 'graze' : 'stand';
    });
  };

  // ---------- the reef ----------
  const reefSpot = (a) => ({ x: L.reef.x - 34 + Math.cos(a) * L.reef.rx * 0.46, y: L.reef.y - 2 + Math.sin(a) * L.reef.ry * 0.74 }); // (west of the wreck)
  // the wreck: act().wreck() says what is found and what today's dive would bring up (app.js)
  let hold = { found: [], next: null }; let holdAt = -1e9;
  const wreck = (fresh = false) => { if (fresh || s.t - holdAt > 4000) { holdAt = s.t; hold = act()?.wreck?.() || { found: [], next: null }; } return hold; };
  const H = WRECK.hole;
  const octopusUp = function* octopusUp(hat) { s.octo = { x: H.x + 32, y: H.y + 1, up: 0, hat }; splash(s.octo.x, s.octo.y, 10, 24); say('plop', H.y); yield over(0.5, (u) => { s.octo.up = u; }); };
  const octopusDown = function* octopusDown() { yield over(0.5, (u) => { if (s.octo) s.octo.up = 1 - u; }); if (s.octo) splash(s.octo.x, s.octo.y, 6, 16); s.octo = null; };
  const readPorch = () => {
    const b = buddyAt(); if (!s.porch || aboard() || Math.abs(b.x - PORCH.walk.x) > 50 || b.y < PORCH.y - 6 || b.y > PORCH.walk.y + 6) return;
    if (Math.hypot(b.x - s.porchAt?.x, b.y - s.porchAt?.y) !== 0) { s.porchAt = { x: b.x, y: b.y }; return; } // still walking
    s.porch = false;
    const pages = porchPages(wreck(true).found);
    act()?.read?.({ name: 'Treasures from the wreck', pic: A.octo[0], pics: pages.map((q) => (q.id ? A.finds[q.id] : null)), pages: pages.map((q) => q.text) });
  };
  /** Down into the hole and up again: only bubbles to see. */
  const under = function* under(N, d) {
    N.under = true; splash(N.x, N.y, 12, 26); say('plop', N.y);
    let t = 0; yield (dt) => { t += dt; if (Math.random() < 0.5) puff(H.x + rand(-6, 6), H.y - rand(-2, 4), { vy: rand(-26, -10), vx: rand(-4, 4), r: 0.6, gr: 1.4, life: 0.9 }); return t > d; };
    N.under = false; splash(N.x, N.y, 14, 30); say('splash', N.y);
  };
  function* wreckDive(N, swim, id) {
    const f = wreckFind(id);
    yield swim(312, 834); yield swim(340, 826);
    mine('An old ship!', 1.4); yield 1;
    yield swim(H.x, H.y + 6); N.flip = false;
    mine('Down I go!', 1); yield 0.9;
    const kind = pick(['boot', 'octo', 'plain'].filter((k) => k !== s.lastDive)); s.lastDive = kind;
    if (kind === 'boot') { // not that
      yield* under(N, 1.8); N.item = 'boot'; mine('Treas... oh. A boot.', 1.6); yield 1.7;
      const b = { x: N.x, y: N.y - 20, k: 'boot' }; N.item = null; s.toss = b; say('whee', N.y);
      yield over(0.8, (u) => { b.x = N.x + u * 34; b.y = N.y - 20 - Math.sin(u * Math.PI) * 22 + u * 20; b.a = u * 9; }); s.toss = null; splash(b.x, b.y, 8, 20); say('plop', b.y);
      yield 0.5; mine('One more try!', 1); yield 0.9; yield* under(N, 1.6);
    } else if (kind === 'octo') { // somebody has found it already
      yield* under(N, 1.4); mine('Nothing down there...', 1.6); yield 1.5;
      yield* octopusUp(false); s.octo.item = id; look('scared', true); yield 0.7;
      talk('You dropped this.', s.octo.x, s.octo.y - 32, 1.8, 'octo'); yield 1.7; look('scared', false); s.octo.item = null;
    } else yield* under(N, 2.4);
    // here it is, held up high
    N.item = id; hold.take?.(id); holdAt = -1e9; const all = wreck(true).found.length >= WRECK_FINDS.length;
    say('chime', N.y);
    for (let i = 0; i < 14; i += 1) { const a = (i / 14) * Math.PI * 2; puff(N.x + Math.cos(a) * 6, N.y - 22 + Math.sin(a) * 5, { c: i % 2 ? '255,236,150' : '255,255,255', vx: Math.cos(a) * 26, vy: Math.sin(a) * 22, r: 0.8, gr: 0, life: 0.8 }); }
    mine(f.shout, 2); yield 1.9;
    if (s.octo) { talk('Bye bye!', s.octo.x, s.octo.y - 32, 1.2, 'octo'); yield 1; yield* octopusDown(); }
    if (all) { mine('That is ALL of the treasure!', 2.2); say('chime', N.y); yield 2; }
    yield swim(340, 830, 42); yield swim(B.x + 16, B.y - 2, 46);
    return all;
  }
  /** Everything is found: the octopus is the captain of the empty ship now, and says so. */
  function* captain(N, swim) {
    yield swim(312, 834); yield swim(340, 826); yield swim(H.x, H.y + 6); N.flip = false;
    yield* octopusUp(true); yield 0.4;
    talk('I am the captain now.', s.octo.x, s.octo.y - 34, 2.2, 'octo'); yield 2.2;
    mine('Aye aye!', 1.2); yield 1.1; talk('Swab the deck.', s.octo.x, s.octo.y - 34, 1.6, 'octo'); yield 1.6;
    yield* octopusDown();
    yield swim(B.x + 16, B.y - 2, 60);
  }
  function* snorkel() {
    const { found, next } = wreck(true);
    const kind = next ? 'wreck' : pick(['shark', 'turtle', 'heart', ...(found.length >= WRECK_FINDS.length ? ['captain'] : [])].filter((k) => k !== s.lastReef)); s.lastReef = kind;
    mine('Going in!', 1.2); yield 1;
    s.snorkel = { x: B.x + 4, y: B.y - 6, flip: false };
    look('v-gone', true); splash(B.x + 16, B.y, 20, 40); say('splash', B.y);
    const N = s.snorkel; N.x = B.x + 16; N.y = B.y - 2;
    const swim = (x, y, v = 34) => moveTo(N, x, y, v, () => { act()?.put?.(N.x, N.y); look('v-gone', true); if (Math.random() < 0.3) puff(N.x + (N.flip ? 3 : -3), N.y - 8, { vy: -10, r: 0.5, gr: 1, life: 0.7 }); });
    if (kind === 'wreck') yield* wreckDive(N, swim, next);
    else if (kind === 'captain') yield* captain(N, swim);
    else { yield swim(300, 806); yield swim(324, 786); s.near = N; yield swim(330, 818); }
    if (kind === 'wreck' || kind === 'captain') { /* told already */ } else if (kind === 'shark') {
      yield 0.6; mine('What lives in there?', 1.8); yield 1.6;
      s.nurse = { x: H.x + 24, y: 820, flip: true, up: 0 };
      yield over(0.25, (u) => { s.nurse.up = u; s.nurse.x = H.x + 24 - u * 26; });
      talk('Boo.', H.x, 796, 1.6, 'nurse'); say('eep', N.y); for (let i = 0; i < 22; i += 1) puff(N.x + rand(-6, 6), N.y - rand(0, 8), { vy: rand(-40, -14), vx: rand(-16, 16), r: 0.6, gr: 1.6, life: 0.9 });
      yield 0.7;
      yield swim(B.x + 16, B.y - 2, 120);
    } else if (kind === 'turtle') {
      s.turtle.ride = N; mine('A turtle! Hop on!', 1.8);
      yield 0.8;
      for (const [x, y] of [[334, 790], [330, 772], [300, 772], [274, 794], [286, 820], [330, 838], [336, 812], [300, 800]]) yield swim(x, y, 62);
      s.turtle.ride = null; yield swim(B.x + 16, B.y - 2, 40);
    } else {
      mine('Hello, fish!', 1.4);
      yield over(1.6, (u) => { s.heart = u; }); say('chime', N.y); yield 2.2;
      yield over(1.2, (u) => { s.heart = 1 - u; });
      yield swim(B.x + 16, B.y - 2, 40);
    }
    splash(B.x + 14, B.y, 10, 26); say('plop', B.y);
    s.snorkel = null; s.near = null; look('v-gone', false);
    if (s.ride) { s.ride.dest = { free: true }; seat(); }
    mine(kind === 'wreck' ? 'This goes on the porch!' : kind === 'captain' ? 'Yes, captain!' : kind === 'shark' ? 'It said boo!' : kind === 'turtle' ? 'Best ride ever!' : 'They like me!', 2);
    if (s.nurse) { yield 1.6; talk('Come back soon!', H.x, 796, 1.6, 'nurse'); yield 1.8; yield over(0.5, (u) => { if (s.nurse) { s.nurse.up = 1 - u; s.nurse.x = H.x - 2 + u * 26; } }); s.nurse = null; }
    if (after) { const a = after; after = null; act()?.go?.(a.to.x, a.to.y, a.goal); }
  }

  // ---------- on the big keys ----------
  const P = s.pel;
  function* pieGag() {
    const flap = () => { P.pose = Math.floor(s.t / 140) % 2 ? 'fly1' : 'fly0'; };
    say('squawk', P.y);
    yield moveTo(P, 356, 190, 90, flap); yield moveTo(P, PIE.x + 8, PIE.y + 4, 80, flap);
    s.pie = false; P.pie = true; say('plop', P.y);
    talk('MY PIE!', 361, 76, 2, 'baker');
    yield moveTo(P, 350, 200, 60, flap); yield moveTo(P, PERCH.x, PERCH.y, 56, flap);
    P.pose = 'pie'; P.flip = true;
    yield 1.6;
    for (let i = 0; i < 3; i += 1) { P.y -= 2; yield 0.16; P.y += 2; yield 0.16; }
    P.pie = false; P.pose = 'sit'; say('plop', P.y); talk('Burp.', P.x, P.y - 24, 1.6, 'pel');
    yield 14; s.pie = true; yield 26;
  }
  function* limeGag(tree) {
    const foot = { x: tree.x + 14, y: tree.y + 34 };
    const drop = { x: foot.x + 4, y: tree.y + 14 }; s.limes.push(drop);
    for (let i = 0; i < 4; i += 1) puff(foot.x + rand(-9, 9), tree.y + 12, { c: '108,182,88', vy: rand(4, 10), life: 0.8 });
    say('rustle', foot.y);
    yield 0.4;
    const b = buddyAt(); const under = Math.hypot(b.x - foot.x, b.y - foot.y - 6) < 14;
    let v = 0; const stop = under ? b.y - 20 : foot.y + 2;
    yield (dt) => { v += 260 * dt; drop.y += v * dt; if (under) drop.x = b.x; return drop.y >= stop; };
    if (!under) { drop.y = stop; say('tok', foot.y); yield 3; s.limes = s.limes.filter((l) => l !== drop); return; }
    say('bikeBonk', b.y); mine('Bonk.', 0.9);
    yield over(0.4, (u) => { drop.x = b.x + u * 10; drop.y = b.y - 20 - Math.sin(u * Math.PI) * 12 + u * 8; });
    yield 0.4; mine('Mmm, a lime!', 1.2); yield 1; s.limes = s.limes.filter((l) => l !== drop);
    say('snap', b.y); yield 0.7;
    mine('SOOO SOUR!', 1.8); say('squeak', b.y);
    let f = 0; const at = { ...buddyAt() };
    if (Math.hypot(at.x - b.x, at.y - b.y) < 2) yield over(1.3, () => { f += 1; const now = buddyAt(); if (Math.hypot(now.x - at.x, now.y - at.y) < 3) act()?.put?.(at.x + (f % 2 ? 1.5 : -1.5), at.y, f % 4 < 2 ? 1 : -1); });
    yield 0.4; mine('...one more?', 1.6);
  }
  function* catGag(c) {
    c.pose = 'sit'; c.wait = 8; const b = buddyAt(); c.flip = b.x < c.x;
    yield 0.3; c.pose = 'five'; say('meow', c.y);
    yield 0.35; mine('High SIX!', 1.6); say('snap', c.y);
    const x = (c.x + b.x) / 2; for (let i = 0; i < 9; i += 1) puff(x, c.y - 12, { c: '255,216,90', vx: rand(-26, 26), vy: rand(-26, 10), r: 0.6, gr: 0, life: 0.6 });
    yield 1; c.pose = 'sit'; puff(c.x, c.y - 16, { heart: true, vy: -9, life: 1.4 }); yield 2;
  }
  function* poolGag() {
    const a = POOL.side; mine('CANNONBALL!', 1.4); say('whee', a.y); yield 0.5;
    yield over(0.7, (u) => act()?.put?.(a.x + (POOL.x - a.x) * u, a.y + (POOL.y - a.y) * u - Math.sin(u * Math.PI) * 38, 1));
    look('v-gone', true); splash(POOL.x, POOL.y, 40, 64); say('splash', POOL.y);
    s.duck = { x: POOL.x - 9, y: POOL.y, u: 0 };
    yield over(1.4, (u) => { s.duck.y = POOL.y - 4 - Math.sin(u * Math.PI) * 46; });
    s.duck = null; splash(POOL.x - 8, POOL.y, 4, 12);
    if (Math.random() < 0.34) mine('I found the penny!', 1.8);
    yield 0.4;
    yield over(0.5, (u) => { act()?.put?.(POOL.x + (a.x - POOL.x) * u, POOL.y + (a.y - POOL.y) * u - Math.sin(u * Math.PI) * 14, -1); if (u > 0.12) look('v-gone', false); });
    look('v-gone', false);
    for (let i = 0; i < 10; i += 1) puff(a.x + rand(-8, 8), a.y - rand(2, 16), { vx: rand(-24, 24), vy: rand(-14, 4), g: 60, life: 0.5, c: '172,238,226' });
    if (after) { const q = after; after = null; act()?.go?.(q.to.x, q.to.y, q.goal); }
  }
  function* conchGag() {
    yield 0.3; say('conch', CONCH.y); talk('HOOOOONK!', CONCH.x, CONCH.y - 16, 2, 'conch');
    for (let n = 0; n < 5; n += 1) { for (let a = 0; a < 14; a += 1) puff(CONCH.x + 6, CONCH.y, { vx: Math.cos(a * 0.45) * 50, vy: Math.sin(a * 0.45) * 40, r: 0.5, gr: 0, life: 0.7, a: 0.7 }); yield 0.28; }
    yield 0.8;
    // somebody answers
    const who = pick(['Honk?', 'Moooo?', 'Hoooonk!']); talk(who, 402, 706, 1.8, 'far'); say(who[0] === 'M' ? 'moo' : 'conch', CONCH.y);
    if (!s.leap) { s.leap = { x0: 418, x1: 376, y: 724, h: 34, u: 0 }; yield over(1.4, (u) => { if (s.leap) s.leap.u = u; }); splash(376, 724, 10, 24); s.leap = null; }
  }
  const G = s.ig;
  function* iguanaGag() {
    talk('Brrr...', G.x + 8, G.y - 8, 1.4, 'ig'); G.shiver = 1; yield 1.4;
    G.shiver = 0; G.pose = 'stiff'; G.x -= 2;
    let v = 0; yield (dt) => { v += 240 * dt; G.y += v * dt; return G.y >= IGUANA.foot.y; };
    G.y = IGUANA.foot.y; G.x = IGUANA.foot.x; say('bikeBonk', G.y); talk('BONK', G.x, G.y - 14, 1, 'ig');
    for (let i = 0; i < 8; i += 1) puff(G.x + rand(-8, 8), G.y, { c: '236,220,194', vy: rand(-12, -4), life: 0.7 });
    yield 3.4; talk('Warm again!', G.x, G.y - 14, 1.6, 'ig'); G.pose = 'walk0'; yield 1.4;
    let f = 0; const walk = (dt) => { f += dt; G.pose = Math.floor(f * 6) % 2 ? 'walk1' : 'walk0'; };
    yield moveTo(G, G.x + 26, G.y + 2, 14, walk); yield moveTo(G, IGUANA.foot.x - 5, IGUANA.foot.y - 2, 14, walk);
    G.pose = 'hang'; G.x = IGUANA.x; yield (dt) => { G.y -= 12 * dt; return G.y <= IGUANA.y; }; G.y = IGUANA.y;
    yield 45;
  }
  const FLOCK = CHICKENS.map(([x, y]) => ({ x, y })); const FLEN = far(FLOCK, FLOCK[0]);
  const flockAt = (d) => { let left = clamp(d, 0, FLEN); for (let i = 1; i < FLOCK.length; i += 1) { const a = FLOCK[i - 1]; const b = FLOCK[i]; const l = Math.hypot(b.x - a.x, b.y - a.y); if (left <= l || i === FLOCK.length - 1) return { x: a.x + ((b.x - a.x) * left) / l, y: a.y + ((b.y - a.y) * left) / l, dx: b.x - a.x }; left -= l; } return FLOCK[0]; };
  const stepBig = (dt) => {
    const K = s.flock; K.crow = Math.max(0, K.crow - dt);
    if (K.wait > 0) K.wait -= dt;
    else if (!K.crow) { K.d += K.dir * 15 * dt; if (K.d > FLEN + 44 || K.d < -44) { K.dir *= -1; K.d = clamp(K.d, 0, FLEN); K.wait = rand(6, 14); } else if (Math.random() < dt * 0.03) { K.crow = 1.2; const p = flockAt(K.d); say('crow', p.y); } }
    for (const c of s.cats) {
      if (running(`cat${c.coat}`)) continue;
      c.wait -= dt;
      if (c.wait < 0) { const r = Math.random(); c.wait = rand(5, 12); if (r < 0.4) c.tx = c.home + rand(-14, 14); else c.pose = r < 0.7 ? 'loaf' : 'sit'; }
      const dx = c.tx - c.x;
      if (Math.abs(dx) > 1) { c.x += Math.sign(dx) * Math.min(Math.abs(dx), 10 * dt); c.flip = dx < 0; c.pose = Math.floor(s.t / 180) % 2 ? 'walk1' : 'walk0'; } else if (c.pose.startsWith('walk')) c.pose = 'sit';
    }
    if (P.pose === 'sit' && s.pie && Math.random() < dt * 0.018) run('pie', pieGag);
    if (Math.random() < dt * (m.season === 'winter' ? 0.03 : 0.012)) run('iguana', iguanaGag);
    if (s.pie && Math.random() < dt * 1.2) puff(PIE.x + rand(-2, 4), PIE.y - 6, { vy: -9, vx: 1, r: 0.6, gr: 1, life: 1.2, a: 0.6 });
    if (G.pose === 'stiff' && Math.random() < dt * 2) puff(G.x + rand(-6, 6), G.y - 6, { c: '212,236,248', vy: -4, r: 0.4, gr: 0.4, life: 0.8 });
    // the log and the flamingos wait for somebody to come close
    C.rest = Math.max(0, C.rest - dt);
    const b = buddyAt();
    if (!s.ride && act()) {
      if (C.pose === 'log' && !C.rest && !running('croc') && Math.abs(b.x - LOG.x) < 34 && Math.abs(b.y - LOG.y + 6) < 22) run('croc', crocGag);
      if (!running('flam') && Math.abs(b.x - s.flam[0].x) < 28 && Math.abs(b.y - s.flam[0].y) < 20) run('flam', dominoes);
    }
    // the odd stretch and a snack
    if (!running('flam') && Math.random() < dt * 0.12) { const f = pick(s.flam); f.pose = f.pose === 'sleep' ? 'eat' : 'sleep'; }
  };

  // ---------- drawing ----------
  const img = (ctx, im, x, y, flip = false) => {
    if (!im) return;
    if (!flip) { ctx.drawImage(im, Math.round(x), Math.round(y)); return; }
    ctx.save(); ctx.translate(Math.round(x) + im.width, Math.round(y)); ctx.scale(-1, 1); ctx.drawImage(im, 0, 0); ctx.restore();
  };
  /** A sprite with the middle of its foot on (x, y). */
  const foot = (ctx, im, x, y, flip) => img(ctx, im, x - im.width / 2, y - im.height + 1, flip);
  /** Up out of the water: only the part over the line shows. */
  const rising = (ctx, im, x, y, up, flip) => {
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, m.aw, Math.round(y)); ctx.clip();
    img(ctx, im, x - im.width / 2, y - im.height * up, flip); ctx.restore();
    ripple(ctx, x, y, im.width * 0.55);
  };
  const ripple = (ctx, x, y, w) => { ctx.fillStyle = 'rgba(240,255,250,0.85)'; for (let i = -Math.round(w); i <= w; i += 1) if ((i + Math.floor(s.t / 160)) % 5 !== 0) ctx.fillRect(Math.round(x + i), Math.round(y + Math.sqrt(Math.max(0, 1 - (i / w) ** 2)) * 1.6), 1, 1); };
  const disc = (ctx, x, y, r) => { const R = Math.max(0.5, r); for (let j = -Math.floor(R); j <= Math.floor(R); j += 1) { const h = Math.floor(Math.sqrt(R * R - j * j)); ctx.fillRect(Math.round(x - h), Math.round(y + j), h * 2 + 1, 1); } };
  const drawBoat = (ctx, now) => {
    ctx.save();
    // under the bridge it can't be seen
    if (B.y > BRIDGE.y0 - 30 && B.y < BRIDGE.y1 + 30) { ctx.beginPath(); ctx.rect(0, 0, m.aw, m.ah); ctx.rect(BRIDGE.x0, BRIDGE.y0, BRIDGE.x1 - BRIDGE.x0, BRIDGE.y1 - BRIDGE.y0); ctx.clip('evenodd'); }
    const bob = B.lift ? 0 : Math.round(Math.sin(now / 520) * 0.8);
    const view = B.lift ? ['side', 'front', 'side', 'back'][B.spin] : B.view; const flip = B.lift ? B.spin === 2 : B.flip;
    if (B.lift < 3) ripple(ctx, B.x, B.y + 2, view === 'side' ? 21 : 12);
    if (s.push && B.path.length) { const side = B.view === 'side'; rising(ctx, A.manatee[Math.floor(now / 260) % 2], B.x - B.dx * (side ? 38 : 0), B.y - B.dy * 22 + 4, 0.7, B.flip); }
    if (view === 'side') img(ctx, A.boat.side[Math.floor(now / 150) % 4], B.x - 23, B.y - 22 - B.lift + bob, flip);
    else img(ctx, A.boat[view], B.x - 13, B.y - 27 - B.lift + bob);
    ctx.restore();
  };
  const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
  const heartAt = (i, n) => { const a = (i / n) * Math.PI * 2; return { x: 16 * Math.sin(a) ** 3 * 1.5, y: -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * 1.3 }; };
  const drawBubble = (ctx, b) => {
    let { x, y } = b;
    if (b.who === 'buddy') { const q = s.snorkel || buddyAt(); x = q.x; y = q.y - (s.snorkel ? (s.snorkel.item ? 34 : 20) : 30); }
    ctx.font = '10px "Jersey 10", monospace';
    const w = Math.ceil(ctx.measureText(b.text).width) + 8;
    const bx = Math.max(2, Math.min(m.aw - 2 - w, Math.round(x - w / 2))); const by = Math.round(y - 12);
    ctx.fillStyle = '#2c2140'; ctx.fillRect(bx - 1, by - 1, w + 2, 14);
    ctx.fillStyle = '#fffaf0'; ctx.fillRect(bx, by, w, 12);
    ctx.fillStyle = '#2c2140'; ctx.fillText(b.text, bx + 4, by + 9);
  };

  const walkThen = (x, y, name, gag, reach = 14) => {
    if (!act() || aboard() || running(name)) return true;
    act().walk(x, y, () => { const b = buddyAt(); if (Math.hypot(b.x - x, b.y - y) < reach) run(name, gag); });
    return true;
  };
  return {
    get state() { return s; },
    busy: () => !!s.ride || running('croc') || running('pool'),
    ferry,
    step(t, view) {
      const dt = s.t ? clamp((t - s.t) / 1000, 0, 0.2) : 1 / FPS;
      s.t = t;
      if (view) s.view = view;
      moveBoat(dt); stepScripts(dt); stepRide(dt); stepSea(dt); stepDeer(dt); stepBig(dt); readPorch();
      s.turtle.a += dt * 0.22;
      for (let i = s.parts.length - 1; i >= 0; i -= 1) { const q = s.parts[i]; q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += q.g * dt; if (q.t > q.life) s.parts.splice(i, 1); }
      for (const b of s.bubbles) b.t -= dt;
      s.bubbles = s.bubbles.filter((b) => b.t > 0);
    },
    draw(ctx, frame) {
      const now = frame * (1000 / FPS);
      // the reef: under the water, so a little see-through
      ctx.globalAlpha = 0.86;
      const c0 = s.near || { x: L.reef.x + Math.sin(now / 5200) * 30, y: L.reef.y - 6 + Math.cos(now / 4100) * 14 };
      s.school.forEach((f, i) => {
        const a = f.a + (now / 1000) * f.s; const h = heartAt(i, s.school.length);
        const x = c0.x + Math.cos(a) * f.r * 1.8 * (1 - s.heart) + h.x * s.heart; const y = c0.y + Math.sin(a) * f.r * (1 - s.heart) + (h.y - 4) * s.heart;
        img(ctx, A.fish[f.k], x - 4, y - 3, s.heart > 0.5 ? h.x > 0 : Math.sin(a) > 0);
      });
      if (!s.turtle.ride) { const q = reefSpot(s.turtle.a); img(ctx, A.turtle[Math.floor(now / 420) % 2], q.x - 13, q.y - 10, Math.sin(s.turtle.a) > 0); }
      if (s.nurse) { ctx.globalAlpha = 1; ctx.save(); ctx.beginPath(); ctx.rect(0, 0, H.x + 4, m.ah); ctx.clip(); img(ctx, A.nurse, s.nurse.x - 18, s.nurse.y - 10, s.nurse.flip); ctx.restore(); }
      ctx.globalAlpha = 1;
      // everything else, further things first
      const list = [];
      const add = (y, fn) => list.push([y, fn]);
      if (s.turtle.ride) add(s.turtle.ride.y - 1, () => img(ctx, A.turtle[Math.floor(now / 200) % 2], s.turtle.ride.x - 13, s.turtle.ride.y - 8, s.turtle.ride.flip));
      if (s.snorkel) add(s.snorkel.y, () => { // the top of its head, a mask and the snorkel's tube
        const { x, y, flip, item } = s.snorkel;
        if (s.snorkel.under) { ripple(ctx, x, y, 6); return; } const X = Math.round(x); const Y = Math.round(y);
        ripple(ctx, x, y, 11);
        img(ctx, A.diver, X - 8, Y - 13 + (Math.floor(now / 700) % 2), flip);
        if (item && item !== 'boot') { const k = Math.floor(now / 260) % 2; for (const [a, b] of k ? [[-10, -26], [9, -17]] : [[10, -27], [-10, -17]]) { ctx.fillStyle = '#fff6b0'; ctx.fillRect(X + a - 1, Y + b, 3, 1); ctx.fillRect(X + a, Y + b - 1, 1, 3); } }
        if (item) { const im = item === 'boot' ? A.boot : A.finds[item]; img(ctx, im, X - Math.round(im.width / 2), Y - 13 - im.height - (Math.floor(now / 240) % 2)); }
      });
      if (s.octo) add(s.octo.y, () => { const O = s.octo; const im = A.octo[(O.hat ? 2 : 0) + (Math.floor(now / 1300) % 4 === 3 ? 1 : 0)]; rising(ctx, im, O.x, O.y, O.up, true); if (O.item && O.up > 0.9) img(ctx, A.finds[O.item], O.x - 19, O.y - 27); });
      if (s.toss) add(9000, () => { ctx.save(); ctx.translate(Math.round(s.toss.x), Math.round(s.toss.y)); ctx.rotate(Math.round((s.toss.a || 0) * 2) * (Math.PI / 4)); ctx.drawImage(A.boot, -6, -6); ctx.restore(); });
      { // something in the wreck catches the light until today's dive, and the finds stand on the porch
        const W = wreck();
        if (W.next && !s.snorkel) { const k = (now / 2400) % 1; if (k < 0.3) { const r = Math.round(Math.sin((k / 0.3) * Math.PI) * 4); ctx.fillStyle = '#fff6b0'; ctx.fillRect(H.x - r, H.y - 2, r * 2 + 1, 1); ctx.fillRect(H.x, H.y - 2 - r, 1, r * 2 + 1); ctx.fillStyle = '#ffffff'; ctx.fillRect(H.x - 1, H.y - 3, 3, 3); } }
        if (W.found.length) add(PORCH.y, () => {
          for (const [x, w] of [[291, 24], [331, 39]]) { ctx.fillStyle = '#6a3e3a'; ctx.fillRect(x, SHELF, w, 3); ctx.fillStyle = '#cc9a68'; ctx.fillRect(x, SHELF, w, 1); ctx.fillStyle = '#94603f'; ctx.fillRect(x, SHELF + 1, w, 1); ctx.fillStyle = '#6a3e3a'; ctx.fillRect(x + 1, SHELF + 3, 2, 10); ctx.fillRect(x + w - 3, SHELF + 3, 2, 10); }
          WRECK_FINDS.forEach((f, i) => { if (W.found.includes(f.id)) foot(ctx, A.finds[f.id], PORCH.at[i].x, PORCH.at[i].y); });
        });
      }
      add(B.y, () => drawBoat(ctx, now));
      if (s.fin) add(s.fin.y, () => {
        const F = s.fin;
        if (F.kind === 'fin') rising(ctx, A.fin, F.x, F.y, F.up, F.flip);
        else if (F.kind === 'hammer') rising(ctx, A.hammer[Math.floor(now / 1100) % 4 === 3 ? 1 : 0], F.x, F.y, F.up * 0.95, false);
        else { rising(ctx, A.manatee[Math.floor(now / 300) % 2], F.x, F.y, F.up * 0.8, F.flip); if (F.up > 0.8) img(ctx, A.toyFin, F.x - 4, F.y - 22, F.flip); }
      });
      if (s.leap) add(s.leap.y + 2, () => {
        const { x0, x1, y, h, u } = s.leap; const x = x0 + (x1 - x0) * u; const up = Math.sin(u * Math.PI) * h;
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, m.aw, Math.round(y)); ctx.clip();
        ctx.translate(Math.round(x), Math.round(y - up + 8)); if (x1 < x0) ctx.scale(-1, 1); ctx.rotate((u - 0.5) * 1.5); ctx.drawImage(A.dolphin, -20, -12); ctx.restore();
      });
      add(C.y, () => { if (C.wet) { img(ctx, A.crocSwim, C.x - 20, C.y - 4 + (Math.floor(now / 500) % 2), C.flip); ripple(ctx, C.x, C.y + 2, 18); } else foot(ctx, A.croc[C.pose], C.x, C.y + 2, C.flip); });
      for (const f of s.flam) add(f.y, () => {
        if (f.pose === 'flat') { img(ctx, A.flam.flat, f.x - 4, f.y - 12, true); return; }
        const im = A.flam[f.pose];
        if (!f.fall) { foot(ctx, im, f.x, f.y, f.flip); return; }
        ctx.save(); ctx.translate(Math.round(f.x), Math.round(f.y)); ctx.rotate(f.fall * f.fall * 1.45); ctx.drawImage(A.flam.look, -11, -31); ctx.restore();
      });
      for (const d of s.deer) add(d.y, () => {
        if (d.swim) { ripple(ctx, d.x, d.y, 9); img(ctx, A.deerSwim, d.x - 5, d.y - 7, d.flip); return; }
        const k = Math.floor(now / (d.pose === 'trot' ? 110 : 240)) % 2; const set = A.deer[d.buck ? 1 : 0];
        const pose = d.pose === 'trot' ? (k ? 'hop' : 'stand') : d.pose === 'walk' ? `walk${k}` : d.pose === 'graze' && Math.floor(now / 2600 + d.x) % 3 ? 'graze' : 'stand';
        foot(ctx, set[pose], d.x, d.y + 1 - (d.pose === 'trot' && k ? 3 : 0) - (d.hop ? Math.abs(Math.sin(d.hop * 9)) * 6 : 0), d.flip);
      });
      if (s.pie) add(PIE.y, () => img(ctx, A.pie, PIE.x - 7, PIE.y - 7));
      add(P.pose.startsWith('fly') ? 9000 : P.y, () => { const im = A.pel[P.pose]; if (P.pose.startsWith('fly')) { img(ctx, im, P.x - 13, P.y - 14, P.flip); if (P.pie) img(ctx, A.pie, P.x + (P.flip ? -15 : 1), P.y - 8); } else foot(ctx, im, P.x, P.y, P.flip); });
      for (const c of s.cats) add(c.y, () => foot(ctx, A.cats[c.coat][c.pose], c.x, c.y, c.flip));
      {
        const K = s.flock; const step = Math.floor(now / 170);
        [['r', 0], ['h', 17], ['c', 29], ['c', 36], ['c', 43]].forEach(([k, off], i) => {
          const d = K.d - K.dir * off; if (d < 0 || d > FLEN) { if (K.wait <= 0) return; }
          const p = flockAt(clamp(d, K.wait > 0 ? off : 0, K.wait > 0 ? FLEN - off : FLEN)); const still = K.wait > 0 || K.crow > 0;
          const pose = k === 'r' && K.crow > 0 ? 'crow' : `${k}${still ? 0 : (step + i) % 2}`;
          add(p.y, () => foot(ctx, A.hen[pose], p.x, p.y + 4 - (k === 'c' && !still && (step + i) % 2 ? 1 : 0), (Math.abs(p.dx) > 1 ? p.dx * K.dir : K.dir) < 0));
        });
      }
      add(G.y + 1, () => { const im = A.ig[G.pose]; if (G.pose === 'hang') img(ctx, im, G.x - 5 + (G.shiver ? (frame % 2 ? 1 : -1) : 0), G.y); else foot(ctx, im, G.x, G.y + 1, G.flip); });
      if (s.duck) add(9000, () => img(ctx, A.duck, s.duck.x - 4, s.duck.y - 6));
      for (const l of s.limes) add(9000, () => img(ctx, A.lime, l.x - 3, l.y - 3));
      list.sort((a, b) => a[0] - b[0]).forEach(([, fn]) => fn());
      if (s.spout) { // a twisting column, wider at the top
        const W = s.spout;
        for (let yy = 0; yy < W.h; yy += 1) {
          const wd = 5 + (yy / 110) * 14 + Math.sin(yy / 7 + now / 70) * 2; const mid = W.x + Math.sin(yy / 17 + now / 160) * 4;
          for (let k = 0; k < 4; k += 1) { const a = yy * 0.35 + now / 60 + k * 1.57; if (Math.cos(a) < -0.2) continue; ctx.fillStyle = k % 2 ? 'rgba(236,255,250,0.75)' : 'rgba(122,220,214,0.7)'; ctx.fillRect(Math.round(mid + Math.sin(a) * wd), Math.round(W.y - yy), 3, 1); }
          ctx.fillStyle = 'rgba(172,238,226,0.22)'; ctx.fillRect(Math.round(mid - wd), Math.round(W.y - yy), Math.round(wd * 2), 1);
        }
        ripple(ctx, W.x, W.y, 14);
      }
      for (const q of s.parts) {
        const k = q.t / q.life;
        if (q.heart) { ctx.fillStyle = `rgba(255,90,130,${(1 - k * k).toFixed(2)})`; HEART.forEach((r, y) => { for (let x = 0; x < 7; x += 1) if (r[x] === '#') ctx.fillRect(Math.round(q.x - 3 + x), Math.round(q.y + y), 1, 1); }); continue; }
        ctx.fillStyle = `rgba(${q.c},${(q.a * (1 - k)).toFixed(3)})`; disc(ctx, q.x, q.y, q.r + q.gr * k);
      }
      for (const b of s.bubbles) drawBubble(ctx, b);
    },
    /** A tap (map coords). */
    poke(x, y) {
      if (running('snorkel') || running('pool')) return true;
      s.porch = false;
      const hit = (X, Y, rx, ry = rx) => Math.abs(x - X) < rx && Math.abs(y - Y) < ry;
      if (s.fin && hit(s.fin.x, s.fin.y - 8, 18)) { say('dundun', y); return true; }
      if (hit(B.x, B.y - 10, 24, 16)) { if (aboard()) { mine('Toot toot!', 1); say('conch', y); } else setOut({ free: true }); return true; }
      if (L.reef && ((x - L.reef.x) / L.reef.rx) ** 2 + ((y - L.reef.y) / L.reef.ry) ** 2 < 1) { if (aboard()) { if (Math.hypot(B.x - REEF.x, B.y - REEF.y) < 12) run('snorkel', snorkel); else depart({ reef: true }); } else setOut({ reef: true }); return true; }
      if (hit(328, 532, 50, 14)) { s.porch = true; if (!aboard()) act()?.walk?.(PORCH.walk.x, PORCH.walk.y, () => {}); return !aboard(); } // (readPorch, once the buddy is there)
      if (aboard()) return false; // (a tap on a key or the water is the village's: ferry())
      if (C.wet && hit(C.x, C.y, 24, 10)) { talk('...', C.x, C.y - 10, 1, 'croc'); return true; }
      if (hit(P.x, P.y - 9, 13) || (s.pie && hit(PIE.x, PIE.y - 2, 11, 9))) { if (!run('pie', pieGag)) say('squawk', y); return true; }
      if (hit(G.x + 1, G.y + (G.pose === 'hang' ? 6 : -4), 12)) { run('iguana', iguanaGag); return true; }
      for (const c of s.cats) if (hit(c.x, c.y - 7, 10)) { c.tx = c.x; c.wait = 9; const from = buddyAt().x < c.x ? -13 : 13; return walkThen(c.x + from, c.y + 1, `cat${c.coat}`, () => catGag(c), 20); }
      const d = s.deer.find((q) => hit(q.x, q.y - 10, 12)); if (d && keyOf(buddyAt().x, buddyAt().y) === 'deer') { d.hop = 0.7; puff(d.x, d.y - 24, { heart: true, vy: -9, life: 1.4 }); say('squeak', y); return true; }
      const f = s.flam.find((q) => hit(q.x, q.y - 13, 9, 16)); if (f && keyOf(buddyAt().x, buddyAt().y) === 'flamingo') { run('flam', dominoes); return true; }
      if (hit(SIGN.x, SIGN.y, 16, 16)) { act()?.walk(SIGN.x, SIGN.y + 24, () => act()?.read?.({ name: 'The Hemingway House', pic: A.cats[0].sit, pages: HISTORY })); return true; }
      if (hit(191, 552, 9, 16)) { talk('The road ends here!', 191, 532, 2, 'mile'); say('tok', y); return true; }
      if (hit(CONCH.x, CONCH.y + 6, 11, 14)) return walkThen(CONCH.x - 15, CONCH.y + 14, 'conch', conchGag);
      if (hit(POOL.x, POOL.y, 34, 18)) return walkThen(POOL.side.x, POOL.side.y, 'pool', poolGag);
      const p = flockAt(s.flock.d); if (hit(p.x, p.y - 4, 12)) { talk('To get to the other key!', p.x, p.y - 14, 2.4, 'hen'); say('cluck', y); return true; }
      const tree = (L.props || []).find((q) => q.kind === 'limetree' && hit(q.x + 14, q.y + 16, 14, 18));
      if (tree) return walkThen(tree.x + 14, tree.y + 42, 'lime', () => limeGag(tree), 16);
      const h = s.leap && hit(s.leap.x0 + (s.leap.x1 - s.leap.x0) * s.leap.u, s.leap.y - 14, 22); if (h) { say('whee', y); return true; }
      return false;
    },
  };
}
