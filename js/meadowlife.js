// The Forest Village's wild things: a mother duck and her ducklings paddling down the river,
// songbirds hopping and pecking in the grass, butterflies going from flower to flower, now and
// then a shy deer that steps out of the trees to graze, and by night an owl in one of the trees,
// her eyes aglow. Sprites and how they behave; maplife.js moves them (LIVES.meadow), on the same
// canvas and the same clock as every other map's.
//
// Each sprite is rows of letters ('.' is see-through); sprite() wraps the shape in a dark outline.

import { draw, partying } from './maplife.js';
import { sounds } from './fx.js';

const FPS = 12.5;

function sprite(rows, outline = true) {
  const w = Math.max(...rows.map((r) => r.length));
  const g = rows.map((r) => r.padEnd(w, '.'));
  if (!outline) return g;
  const at = (x, y) => (y >= 0 && y < g.length && x >= 0 && x < w ? g[y][x] : '.');
  const out = [];
  for (let y = -1; y <= g.length; y += 1) {
    let row = '';
    for (let x = -1; x <= w; x += 1) {
      const c = at(x, y);
      if (c !== '.') row += c;
      else row += [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].some((n) => n !== '.') ? 'K' : '.';
    }
    out.push(row);
  }
  return out;
}

// ---------- the sprites (all facing right) ----------

// The mother duck, afloat: w white, g the wing's shade, e eye, o bill. Its last row sits in the water.
export const DUCK = sprite([
  '.......ww',
  '......wwewoo',
  '......wwww',
  'w.....www',
  'wwwwwwwwww',
  '.wggggwwww',
  '..wwwwwww',
]);
// ...with her bill open (quack)
export const DUCK_QUACK = sprite([
  '.......ww..o',
  '......wwewo',
  '......wwwwo',
  'w.....www',
  'wwwwwwwwww',
  '.wggggwwww',
  '..wwwwwww',
]);
// A duckling: y down, l the light on its head, e eye, o bill.
export const DUCKLING = sprite([
  '...ly',
  '..yyeo',
  'yyyyy',
  '.yyy',
]);
const DUCK_PAL = { w: '#ffffff', g: '#d6dcea', e: '#2a1838', o: '#ff922b', y: '#ffd43b', l: '#fff3bf' };

// A songbird: h back and head, r breast, w belly, d wing and tail, e eye, y beak, l legs.
export const BIRD = sprite([
  '...hhh',
  '..hhehy',
  'd.hhrr',
  'ddhrrr',
  '.dhwww',
  '..l.l',
]);
export const BIRD_PECK = sprite([
  'dd',
  '.dhhh',
  '.hhhhh',
  '..hrrhh',
  '..wwreh',
  '..l.l.y',
]);
export const BIRD_FLY = [
  sprite([
    '..dd',
    '.dddd.hh',
    'd.dddhhey',
    'ddhhhrrr',
    '..hhww',
  ]),
  sprite([
    '......hh',
    'd.hhhhhey',
    'ddhddrrr',
    '..dddd',
    '..ddd',
  ]),
];
const BIRD_PALS = [
  { h: '#8a6a4a', r: '#f0622a', w: '#f2ece0', d: '#5e4630', e: '#2a1838', y: '#f2c230', l: '#5e4630' }, // a robin
  { h: '#4a90e0', r: '#f4a04c', w: '#ffffff', d: '#2f68b0', e: '#2a1838', y: '#3a3044', l: '#3a3044' }, // a bluebird
  { h: '#f2d03c', r: '#f8e27a', w: '#fff8d8', d: '#5a5a66', e: '#2a1838', y: '#f09a4a', l: '#5a5a66' }, // a goldfinch
];

// A butterfly, no outline: A the wings, a their lower lobes, b its body. Wings open, half, shut.
export const BUTTERFLY = [
  ['A...A', 'AAbAA', '.aba.'],
  ['.A.A.', '.AbA.', '.aba.'],
  ['..A..', '..b..', '..b..'],
].map((r) => sprite(r, false));
const BUTTERFLY_PALS = [
  { A: '#ff922b', a: '#ffd08a', b: '#3a2a20' },
  { A: '#ffffff', a: '#dfe8ff', b: '#4a4458' },
  { A: '#5aa8ff', a: '#bfe0ff', b: '#27304e' },
  { A: '#ffe066', a: '#fff6bf', b: '#5a4420' },
  { A: '#f783ac', a: '#ffd0e0', b: '#4a2438' },
];

// The deer (a young doe): b coat, s the fawn spots on her back, w belly, chest and tail, e ears'
// insides, n nose, k hooves; K her eye.
const DEER_ROWS = [
  '................b.b',
  '...............ebeb',
  '...............bbbb',
  '..............bbKbb',
  '..............bbbbbn',
  '..............bbbww',
  '.............bbb',
  '.w..bbsbbsbbbbbb',
  'wwbbsbbbbbsbbbbw',
  '.bbbbbsbbbbbbbbw',
  '.bbbbbbbbbbbbbw',
  '.bbwwwwwwwwwbb',
  '.bb.bb....bb.bb',
  '.b..b.....b...b',
  '.b..b.....b...b',
  '.k..k.....k...k',
];
export const DEER = sprite(DEER_ROWS);
// ...grazing: her head down in the grass
export const DEER_GRAZE = sprite([
  '',
  '',
  '',
  '',
  '',
  '',
  '',
  '.w..bbsbbsbbbb',
  'wwbbsbbbbbsbbbbb',
  '.bbbbbsbbbbbbbbbb.b',
  '.bbbbbbbbbbbbbwbbebe',
  '.bbwwwwwwwwwbb.bbbbb',
  '.bb.bb....bb.bb.bKbb',
  '.b..b.....b...b.bbbb',
  '.b..b.....b...b..bwn',
  '.k..k.....k...k',
]);
// ...and bounding away, tail up: two strides
export const DEER_RUN = [
  sprite([
    '..................b.b',
    '.................ebeb',
    '.w...............bbbb',
    'ww..............bbKbb',
    'ww....bbsbbsbbbbbbbbbn',
    '.bbbbsbbbbbsbbbbbbww',
    '.bbbbbbsbbbbbbbbb',
    'bbbbbbbbbbbbbbbbw',
    'b..bbwwwwwwwwbb.bb',
    'k...........b....bb',
    '............k.....k',
  ]),
  sprite([
    '.................b.b',
    '.w..............ebeb',
    'ww..............bbbb',
    'ww.............bbKbb',
    '.bbbbsbbsbbbbbbbbbbbn',
    '.bbbsbbbbbsbbbbbbww',
    '.bbbbbbsbbbbbbbb',
    '..bbbbbbbbbbbbbw',
    '...bbwwwwwwwbb',
    '....bb.....bb',
    '.....k.....k',
  ]),
];
const DEER_PAL = { b: '#c48a52', s: '#f0d8b0', w: '#f6ecd8', e: '#e8a890', n: '#3a2a20', k: '#3a2a20' };
// walking: a hind leg and a fore leg lifted in turn (the legs in those columns end a pixel higher)
function lifted(rows, cols) {
  const n = rows.length;
  return rows.map((r, y) => (y < n - 2 ? r : [...r].map((c, x) => (cols.includes(x) && c !== '.' ? (y === n - 2 ? 'k' : '.') : c)).join('')));
}
const DEER_STEP = [sprite(lifted(DEER_ROWS, [1, 10])), sprite(lifted(DEER_ROWS, [4, 14]))];

// The owl, facing us on her perch: b feathers, d the dark of her tufts and wings, f her face,
// E eyes, o beak, w breast, s its speckles, c claws. Her last row is the perch she holds.
const OWL_ROWS = [
  'd.........d',
  'bd.......db',
  'bbbbbbbbbbb',
  'bffffbffffb',
  'bfEEfbfEEfb',
  'bfEEfofEEfb',
  'bbfffofffbb',
  '.bwwwwwwwb.',
  'dbwswwwswbd',
  'dbwwswswwbd',
  'ddbwwwwwbdd',
  '..bcc.ccb..',
];
export const OWL = sprite(OWL_ROWS);
// ...her eyes shut (a blink, or a long slow one)
export const OWL_BLINK = sprite(OWL_ROWS.map((r, y) => (y === 4 ? 'bfffffffffb'.replace(/^(.{5})./, '$1b') : y === 5 ? 'bfddfofddfb' : r)));
// ...and on the wing, seen from the front: wings up, wings down
export const OWL_FLY = [
  sprite([
    'dd.................dd',
    'bbdd.....d.d.....ddbb',
    '.bbbdd..bbbbb..ddbbb.',
    '..bbbbbbfEfEfbbbbbb..',
    '....bbbbbfofbbbbb....',
    '.......bwwwwwb.......',
    '........bwswb........',
    '.........c.c.........',
  ]),
  sprite([
    '.........d.d.........',
    '........bbbbb........',
    '.bbbbbbbfEfEfbbbbbbb.',
    'bbddbbbbbfofbbbbbddbb',
    'dd..ddbbwwwwwbbdd..dd',
    '........bwswb........',
    '.........c.c.........',
  ]),
];
const OWL_PAL = { b: '#8e6c48', d: '#5a4230', f: '#ecd8b4', E: '#ffd23c', o: '#f09a3a', w: '#dcc8a2', s: '#8e6c48', c: '#f0b040' };
const OWL_EYE = ['#ffd84a', '#3a2418']; // by night her eyes give their own light (glow()): the eye, its pupil

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// ---------- how they live ----------

/**
 * The Forest Village's life. m: maplife.js's map (aw, ah, layout, buddy(), openSpot(), canStand(),
 * season, night). By night and in the cold the butterflies are away; by night the birds roost
 * and the ducks sleep: the deer may still come, and the owl is out.
 */
export function meadowLife(m) {
  const L = m.layout;
  const river = L?.water.find((wa) => wa.kind === 'river') || null;
  const riverY = river ? river.pts[0][1] : 0;
  const bridges = (L?.crossings || []).map((b) => [b.x - 5, b.x + b.w + 5]); // with its posts
  const near = (a, b, d) => Math.hypot(a.x - b.x, a.y - b.y) < d;

  // --- the ducks: across the river in a line, out of sight for a while, then back the other way
  const ducks = { on: false, x: 0, dir: 1, next: rand(2, 9) * FPS, quack: 0, scatter: 0, t: 0 };
  const DUCK_W = DUCK[0].length; const LING_W = DUCKLING[0].length;
  const duckParts = () => {
    // the mother in front, three ducklings strung out behind (bunched up close when startled)
    const gap = ducks.scatter > 0 ? 6 : 9;
    const out = [{ x: ducks.x, y: riverY - 8, mother: true }];
    for (let i = 0; i < 3; i += 1) out.push({ x: ducks.x - ducks.dir * (DUCK_W / 2 + 4 + i * gap) + (ducks.scatter > 0 ? Math.sin(ducks.t / 1.5 + i * 2) * 3 : 0), y: riverY - 3 + ((i % 2) ? 2 : -1) + (ducks.scatter > 0 ? Math.cos(ducks.t / 1.3 + i) * 2 : 0), i });
    return out;
  };

  // --- the birds
  const birds = [];
  // an open spot the kid can see (the view is narrower than the village on the tablet)
  const inSight = (view, x) => view.left === undefined || (x > view.left + 8 && x < view.right - 20);
  const seenSpot = (view, top, bottom) => {
    let s = null;
    for (let tries = 0; tries < 10; tries += 1) { s = m.openSpot({ top, bottom }); if (s && inSight(view, s.x)) return s; }
    return s;
  };
  const landSpot = (view) => seenSpot(view, view.top + 24, view.bottom - 30);
  const newBird = (view, pal) => {
    const to = landSpot(view);
    if (!to) return null;
    const dir = Math.random() < 0.5 ? 1 : -1;
    // it glides down from over the top of what the kid can see
    const y = Math.min(to.y - 30, view.top - 14);
    return { x: to.x - dir * (to.y - y) * rand(0.7, 1.3), y, to, face: dir, pal, state: 'in', t: 0, wait: 0, hop: 0, peck: 0 };
  };
  let nextBird = rand(1, 4) * FPS;

  // --- the butterflies: from flower to flower
  const flowers = (L?.props || []).filter((p) => ['flowers', 'bigflower', 'bush', 'garden'].includes(p.kind)).map((p) => ({ x: p.x + 10, y: p.y + 6 }));
  const perch = (view) => {
    const seen = flowers.filter((f) => f.y > view.top + 10 && f.y < view.bottom - 10 && inSight(view, f.x));
    if (seen.length && Math.random() < 0.6) { const f = pick(seen); return { x: f.x + rand(-8, 8), y: f.y + rand(-4, 4) }; }
    const s = seenSpot(view, view.top + 10, view.bottom - 20);
    return s ? { x: s.x + 8, y: s.y + 8 } : null;
  };
  const flies = [];

  // --- the deer
  let deer = null;
  let nextDeer = rand(25, 60) * FPS;
  const DEER_W = DEER[0].length; const DEER_H = DEER.length;
  const deerFeet = () => ({ x: deer.x + DEER_W / 2, y: deer.y + DEER_H - 2 });
  const bolt = () => { if (deer && deer.state !== 'run') { deer.state = 'run'; deer.face = deer.from; deer.t = 0; sounds.rustle?.(); } };

  // --- the owl: by night she sits in one of the village's own trees and watches
  const perches = (L?.props || []).filter((p) => p.kind === 'tree' && p.x > 20 && p.x + 32 < L.W - 20 && p.y > 20 && p.y + 40 < L.H - 20).map((p) => ({ x: p.x + 16, y: p.y + 4 }));
  const OWL_W = OWL[0].length; const OWL_H = OWL.length; const FLY_W = OWL_FLY[0][0].length;
  let owl = null; // { x, y: her claws, at: her perch, state: 'fly' | 'sit' | 'off', ... }
  let nextOwl = rand(1.5, 5) * FPS;
  const seenPerch = (view, p) => p.y > view.top + 18 && p.y < view.bottom - 12 && inSight(view, p.x);
  /** A tree for her: one the kid can see if there is one (not the one she is in). */
  const perchFor = (view, not) => {
    const free = perches.filter((p) => p !== not);
    const seen = free.filter((p) => seenPerch(view, p));
    return seen.length ? pick(seen) : free.length ? pick(free) : null;
  };
  const owlTo = (to) => { owl.from = { x: owl.x, y: owl.y }; owl.at = to; owl.state = 'fly'; owl.t = 0; owl.span = Math.max(10, Math.round(Math.hypot(to.x - owl.x, to.y - owl.y) / 3.2)); owl.hoot = 0; };

  let frames = 0;
  return {
    where: () => (ducks.on ? { x: ducks.x, y: riverY } : birds[0] ? { x: birds[0].x, y: birds[0].y } : { x: m.aw / 2, y: riverY }),
    // for previews and tests: everyone comes now, and who is about
    hurry() { ducks.next = 0; nextBird = 0; nextDeer = 0; nextOwl = 0; },
    about: () => ({ ducks: ducks.on ? { x: ducks.x, y: riverY, dir: ducks.dir, quack: ducks.quack } : null, birds: birds.map((bd) => ({ x: bd.x, y: bd.y, state: bd.state })), flies: flies.map((f) => ({ x: f.x, y: f.y, rest: f.rest, loop: f.loop })), deer: deer ? { x: deer.x, y: deer.y, state: deer.state, w: DEER_W, h: DEER_H } : null, owl: owl ? { x: owl.x, y: owl.y, state: owl.state, look: owl.look, shut: owl.blink > 0, hoot: owl.hoot } : null }),
    poke(x, y) {
      const at = { x, y };
      if (ducks.on && duckParts().some((d) => near({ x: d.x + (d.mother ? DUCK_W / 2 : LING_W / 2), y: d.y + 4 }, at, d.mother ? 12 : 8))) {
        ducks.quack = Math.round(FPS * 1.2); ducks.scatter = Math.round(FPS * 2.5);
        sounds.quack?.();
        return true;
      }
      for (const b of birds) {
        if (b.state !== 'in' && b.state !== 'off' && near({ x: b.x + 4, y: b.y + 4 }, at, 11)) { b.state = 'off'; b.t = 0; b.face = b.x < m.aw / 2 ? -1 : 1; sounds.chirp?.(); return true; }
      }
      for (const f of flies) {
        if (near({ x: f.x + 2, y: f.y + 1 }, at, 9)) { f.to = null; f.rest = 0; f.loop = Math.round(FPS * 1.6); f.cx = f.x; f.cy = f.y - 6; return true; }
      }
      // the owl: a tap and she hoots; a second one soon after and she is off to another tree
      if (owl && owl.state === 'sit' && Math.abs(x - owl.x) < 10 && y > owl.y - OWL_H - 3 && y < owl.y + 5) {
        if (owl.hoot > 0 && perches.length > 1) { const to = perchFor(owl.view || { top: 0, bottom: m.ah }, owl.at); if (to) owlTo(to); } else { owl.hoot = Math.round(FPS * 2.2); owl.blink = 0; sounds.hoot?.(); }
        return true;
      }
      if (deer && deer.state !== 'run' && x > deer.x - 4 && x < deer.x + DEER_W + 4 && y > deer.y - 4 && y < deer.y + DEER_H + 4) { bolt(); return true; }
      return false;
    },
    step(t, view) {
      frames += 1;
      const b = m.buddy?.();
      // by night the birds roost, the ducks sleep and the butterflies are away (in the cold too);
      // read each time: the village is drawn again when night falls, and this goes on
      const dark = Boolean(m.night);
      const wantFlies = dark || m.season === 'winter' ? 0 : 3;
      // the ducks
      ducks.t += 1;
      if (ducks.quack > 0) ducks.quack -= 1;
      if (ducks.scatter > 0) ducks.scatter -= 1;
      if (river && !dark && !ducks.on && frames > ducks.next) {
        ducks.on = true;
        ducks.dir = Math.random() < 0.5 ? 1 : -1;
        ducks.x = ducks.dir > 0 ? -DUCK_W - 34 : m.aw + 34;
      }
      if (ducks.on) {
        ducks.x += ducks.dir * (ducks.scatter > 0 ? 0.8 : 0.5);
        if (ducks.x < -DUCK_W - 40 || ducks.x > m.aw + 40) { ducks.on = false; ducks.next = frames + rand(14, 34) * FPS; }
      }
      // the birds: glide in, hop and peck a while, and off again (at once if the buddy comes close)
      if (!dark && birds.length < 2 && frames > nextBird) {
        const nb = newBird(view, BIRD_PALS[(birds[0] ? BIRD_PALS.indexOf(birds[0].pal) + 1 + Math.floor(Math.random() * 2) : Math.floor(Math.random() * 3)) % 3]);
        if (nb) birds.push(nb);
        nextBird = frames + rand(5, 12) * FPS;
      }
      for (let i = birds.length - 1; i >= 0; i -= 1) {
        const bd = birds[i];
        bd.t += 1;
        if (bd.state === 'in') {
          const dx = bd.to.x - bd.x; const dy = bd.to.y - bd.y; const d = Math.hypot(dx, dy);
          if (d < 3) { bd.x = bd.to.x; bd.y = bd.to.y; bd.state = 'ground'; bd.t = 0; bd.stay = rand(9, 20) * FPS; bd.wait = rand(4, 14); } else { bd.x += (dx / d) * 3; bd.y += (dy / d) * 3; bd.face = dx > 0 ? 1 : -1; }
        } else if (bd.state === 'ground') {
          if (bd.peck > 0) bd.peck -= 1;
          if (bd.hop > 0) { bd.hop -= 1; bd.x += bd.face * 1.3; }
          else if (bd.wait > 0) bd.wait -= 1;
          else if (Math.random() < 0.45) { bd.peck = 5; bd.wait = rand(6, 16); }
          else {
            // a hop or two, on open ground only
            if (Math.random() < 0.3) bd.face = -bd.face;
            if (m.canStand(bd.x + 4 + bd.face * 8, bd.y + 7)) bd.hop = 4; else bd.face = -bd.face;
            bd.wait = rand(5, 18);
          }
          if (dark || bd.t > bd.stay || (b && near({ x: bd.x + 4, y: bd.y + 6 }, b, 26))) { bd.state = 'off'; bd.t = 0; bd.face = b && b.x > bd.x ? -1 : bd.face; if (b && near(bd, b, 40)) sounds.chirp?.(); }
        } else {
          // up and away over the trees
          bd.x += bd.face * 2.8; bd.y -= 1.9;
          if (bd.y < view.top - 30 || bd.x < -20 || bd.x > m.aw + 20) { birds.splice(i, 1); nextBird = Math.min(nextBird, frames + rand(4, 10) * FPS); }
        }
      }
      // the butterflies
      while (flies.length > wantFlies) flies.pop();
      while (flies.length < wantFlies) {
        const p = perch(view);
        if (!p) break;
        flies.push({ x: p.x + rand(-30, 30), y: p.y + rand(-30, 30), to: p, rest: 0, pal: BUTTERFLY_PALS[(flies.length * 2 + Math.floor(Math.random() * 5)) % 5], ph: Math.random() * 9, loop: 0 });
      }
      for (const f of flies) {
        f.ph += 1;
        if (f.loop > 0) {
          // startled: a quick loop in the air, then on to another flower
          f.loop -= 1;
          f.x = f.cx + Math.cos(f.ph / 2.2) * 7; f.y = f.cy + Math.sin(f.ph / 2.2) * 5;
          continue;
        }
        if (f.rest > 0) { f.rest -= 1; if (b && near(f, b, 18)) f.rest = 0; continue; }
        if (!f.to) { f.to = perch(view) || { x: f.x + rand(-40, 40), y: f.y + rand(-30, 30) }; }
        const dx = f.to.x - f.x; const dy = f.to.y - f.y; const d = Math.hypot(dx, dy);
        if (d < 1.5) { f.rest = rand(2.5, 7) * FPS; f.to = null; continue; }
        // a wandering, bobbing line to the next flower
        const sp = 1.05;
        f.x += (dx / d) * sp + Math.sin(f.ph / 3.1) * 0.8;
        f.y += (dy / d) * sp + Math.cos(f.ph / 2.3) * 0.9;
      }
      // the owl: she glides in to a tree the kid can see, looks about (at the buddy when it comes
      // by), blinks, and moves to another tree when the kid has gone on; at daybreak she is away
      if (dark && !owl && perches.length && frames > nextOwl) {
        const to = perchFor(view);
        const side = to.x < m.aw / 2 ? -1 : 1;
        owl = { x: to.x + side * rand(60, 110), y: Math.min(to.y - 50, view.top - 16), look: 0, blink: 0, hoot: 0, unseen: 0, wait: 0 };
        owlTo(to);
      }
      if (owl) {
        owl.t += 1; owl.view = view;
        if (owl.state === 'sit') {
          if (owl.blink > 0) owl.blink -= 1;
          if (owl.hoot > 0) owl.hoot -= 1;
          const close = b && Math.hypot(b.x - owl.x, b.y - owl.y) < 80;
          if (close) owl.look = b.x < owl.x - 6 ? -1 : b.x > owl.x + 6 ? 1 : 0;
          if (owl.wait > 0) owl.wait -= 1;
          else {
            // a blink (now and then a long, slow one), or a look the other way
            if (Math.random() < 0.55) owl.blink = Math.random() < 0.2 ? 9 : 2; else if (!close) owl.look = pick([-1, 0, 0, 1]);
            owl.wait = rand(1.2, 3.6) * FPS;
          }
          // out of the kid's sight for a while: on to a tree they can see
          owl.unseen = seenPerch(view, owl.at) ? 0 : owl.unseen + 1;
          if (!dark) { owl.state = 'off'; owl.t = 0; owl.face = owl.x < m.aw / 2 ? -1 : 1; } else if (owl.unseen > FPS * 7 || owl.t > owl.stay) {
            const to = perchFor(view, owl.at);
            if (to && (seenPerch(view, to) || owl.t > owl.stay)) owlTo(to); else owl.unseen = 0;
          }
        } else if (owl.state === 'fly') {
          // a low glide between the trees: down off the branch, then up to the next
          const k = Math.min(1, owl.t / owl.span); const e = k * k * (3 - 2 * k);
          owl.x = owl.from.x + (owl.at.x - owl.from.x) * e;
          owl.y = owl.from.y + (owl.at.y - owl.from.y) * e + Math.sin(k * Math.PI) * Math.min(14, owl.span * 0.5);
          if (k >= 1) { owl.x = owl.at.x; owl.y = owl.at.y; owl.state = 'sit'; owl.t = 0; owl.stay = rand(35, 70) * FPS; owl.unseen = 0; owl.wait = rand(0.6, 1.5) * FPS; owl.blink = 2; }
        } else {
          // away over the trees at first light
          owl.x += owl.face * 2.6; owl.y -= 1.8;
          if (owl.y < view.top - 30 || owl.x < -30 || owl.x > m.aw + 30) { owl = null; nextOwl = frames + rand(2, 6) * FPS; }
        }
      }
      // the deer: now and then she steps out of the trees at the side of what the kid can see
      if (!deer && frames > nextDeer) {
        // an open spot (clear of the villagers, the houses and the water) just inside one side of
        // what the kid can see, away from the buddy
        const left = view.left ?? 0; const right = view.right ?? m.aw;
        let spot = null;
        for (let tries = 0; tries < 14 && !spot; tries += 1) {
          const s = m.openSpot({ top: view.top + 46, bottom: view.bottom - 40 });
          if (!s) continue;
          const fx = s.x + 8; const fy = s.y + 12; // where her feet would be
          const side = fx < left + 70 && fx > Math.max(30, left + 16) ? 1 : fx > right - 70 && fx < Math.min(m.aw - 30, right - 16) ? -1 : 0;
          if (!side || (b && near({ x: fx, y: fy }, b, 90)) || (river && Math.abs(fy - riverY) < 22)) continue;
          if (!m.canStand(fx - 9, fy) || !m.canStand(fx + 9, fy)) continue;
          spot = { fx, fy, side };
        }
        if (spot) {
          // she walks in from that side of the village, facing in
          const stop = spot.fx - DEER_W / 2;
          deer = { x: spot.side > 0 ? Math.min(stop - 30, left - DEER_W - 4) : Math.max(stop + 30, right + 4), y: spot.fy - (DEER_H - 2), stop, face: spot.side, from: -spot.side, state: 'in', t: 0, stay: rand(14, 24) * FPS };
        } else nextDeer = frames + rand(3, 8) * FPS;
      }
      if (deer) {
        deer.t += 1;
        const feet = deerFeet();
        if (deer.state === 'in') {
          deer.x += deer.face * 0.8;
          if ((deer.face > 0 && deer.x >= deer.stop) || (deer.face < 0 && deer.x <= deer.stop)) { deer.state = 'graze'; deer.t = 0; }
        } else if (deer.state === 'graze') {
          // head down to graze, up to look about; the buddy coming near makes her look, nearer makes her go
          const close = b ? Math.hypot(feet.x - b.x, feet.y - b.y) : 999;
          deer.alert = close < 74;
          if (close < 46 || deer.t > deer.stay) bolt();
        }
        if (deer.state === 'run') {
          deer.x += deer.face * 3.6;
          if (deer.x < -DEER_W - 30 || deer.x > m.aw + 30) { deer = null; nextDeer = frames + rand(70, 150) * FPS; }
        }
      }
    },
    draw(ctx, frame) {
      // the ducks, hidden where they pass under the bridge
      if (ducks.on) {
        ctx.save();
        if (bridges.length) {
          ctx.beginPath();
          let x = -100;
          for (const [a, c] of [...bridges].sort((p, q) => p[0] - q[0])) { ctx.rect(x, 0, a - x, m.ah); x = c; }
          ctx.rect(x, 0, m.aw + 100 - x, m.ah);
          ctx.clip();
        }
        for (const d of duckParts()) {
          const bob = Math.floor((frame + (d.i || 0) * 5) / 7) % 2;
          const rows = d.mother ? (ducks.quack > 0 && frame % 4 < 2 ? DUCK_QUACK : DUCK) : DUCKLING;
          const w = d.mother ? DUCK_W : LING_W; const h = rows.length;
          const x = Math.round(d.x - (d.mother ? w / 2 : w / 2)); const y = Math.round(d.y) + bob;
          draw(ctx, x, y, rows.slice(0, h - 1), DUCK_PAL, ducks.dir < 0);
          // the water round it: a light line where it sits, and a wake behind
          ctx.fillStyle = '#cfe6ff';
          ctx.fillRect(x + 1, y + h - 1, w - 2, 1);
          ctx.fillStyle = '#9fd0ff';
          const back = ducks.dir > 0 ? x - 1 : x + w;
          if ((frame + (d.i || 0) * 3) % 6 < 3) { ctx.fillRect(back - ducks.dir * 2, y + h - 2, 2, 1); ctx.fillRect(back - ducks.dir * 4, y + h, 2, 1); } else { ctx.fillRect(back - ducks.dir * 3, y + h - 1, 2, 1); }
        }
        ctx.restore();
      }
      // the deer (behind the birds and butterflies)
      if (deer) {
        const flip = deer.face < 0;
        if (deer.state === 'run') draw(ctx, deer.x, deer.y + 4 - (Math.floor(frame / 2) % 2) * 3, DEER_RUN[Math.floor(frame / 2) % 2], DEER_PAL, flip);
        else if (deer.state === 'in') draw(ctx, deer.x, deer.y, DEER_STEP[Math.floor(frame / 4) % 2], DEER_PAL, flip);
        else draw(ctx, deer.x, deer.y, !deer.alert && Math.floor(deer.t / (FPS * 2.4)) % 3 !== 2 ? DEER_GRAZE : DEER, DEER_PAL, flip);
      }
      for (const bd of birds) {
        const flip = bd.face < 0;
        if (bd.state === 'ground') draw(ctx, bd.x, bd.y - (bd.hop > 0 ? [0, 1, 2, 1][bd.hop % 4] : 0), bd.peck > 0 && bd.peck < 4 ? BIRD_PECK : BIRD, bd.pal, flip);
        else draw(ctx, bd.x, bd.y, BIRD_FLY[Math.floor(frame / 2) % 2], bd.pal, flip);
      }
      if (owl) {
        if (owl.state === 'sit') {
          // a hoot: she swells and bobs with each note
          const bob = owl.hoot > 0 && Math.floor(owl.hoot / 3) % 2 ? 1 : 0;
          draw(ctx, owl.x - OWL_W / 2, owl.y - OWL_H + 2 - bob, owl.blink > 0 ? OWL_BLINK : OWL, OWL_PAL);
        } else draw(ctx, owl.x - FLY_W / 2, owl.y - 7, OWL_FLY[Math.floor(frame / 3) % 2], OWL_PAL);
      }
      for (const f of flies) {
        const resting = f.rest > 0 && !f.loop;
        // in the air its wings beat fast and a shadow follows on the grass; on a flower they open and close slowly
        const wing = resting ? [0, 0, 0, 1, 2, 2, 1][Math.floor(f.ph / 4) % 7] : [0, 1, 2, 1][Math.floor(f.ph) % 4];
        if (!resting) { ctx.fillStyle = 'rgba(30,60,40,0.22)'; ctx.fillRect(Math.round(f.x) + 1, Math.round(f.y) + 7, 3, 1); }
        draw(ctx, f.x, f.y, BUTTERFLY[wing], f.pal);
      }
    },
    // what gives its own light by night, drawn after the night's colors (maplife.js): the owl's eyes
    glow(ctx, frame) {
      if (!owl || partying()) return;
      ctx.fillStyle = OWL_EYE[0];
      if (owl.state !== 'sit') {
        const x = Math.round(owl.x - FLY_W / 2) + 1; const y = Math.round(owl.y - 7) + 1 + (Math.floor(frame / 3) % 2 ? 2 : 3);
        ctx.fillRect(x + 9, y, 1, 1); ctx.fillRect(x + 11, y, 1, 1);
        return;
      }
      if (owl.blink > 0) return;
      const bob = owl.hoot > 0 && Math.floor(owl.hoot / 3) % 2 ? 1 : 0;
      const x = Math.round(owl.x - OWL_W / 2) + 1; const y = Math.round(owl.y - OWL_H + 2 - bob) + 1 + 4;
      ctx.fillRect(x + 2, y, 2, 2); ctx.fillRect(x + 7, y, 2, 2);
      // her pupils: to one side, or straight at us
      ctx.fillStyle = OWL_EYE[1];
      const px = owl.look < 0 ? [2, 7] : owl.look > 0 ? [3, 8] : [3, 7];
      ctx.fillRect(x + px[0], y, 1, 2); ctx.fillRect(x + px[1], y, 1, 2);
    },
  };
}
