// Zion Canyon's moving things (maplife.js runs them, one art pixel to one village pixel):
//
// - Rafts come floating out of the Narrows and down the whole Virgin River, an otter at the oars.
//   Tap one (or the raft on the beach, or its sign) and the buddy hops in: duck under the bridge,
//   five rapids that spin the raft round, a trout or a beaver when it likes, and out at the beach
//   by the music hall, dripping. Every tap on the way is a stroke of the paddle.
// - Tap the bikes: a lap of the slickrock trail with a jump off the kicker: every tap in the
//   air is one more flip, a tap too late is a mouthful of sand. Now and then a tortoise overtakes.
// - Tap Angels Landing: up the switchbacks holding the chain, a look round at the top, where
//   somebody always turns up, and all the way down on the seat of the pants.
// - Call into the echo alcove across the river. The echo has its own opinions.
// - Six dinosaur bones poke out of the rock. Tapped, each gets brushed off and tells whose it was;
//   after the sixth they get up and dance,
//   and each finished set brings one dancer more next time.
// - Squirrels rob the picnic table, goblin rocks open their eyes when nobody is near, two bighorn
//   rams settle something, a turkey takes her poults for a walk, and a condor watches it all.
//
// Taylor's rules: nothing passes on top of or through another moving thing, no animal walks from
// the flat ground up onto a rock, and land animals come and go from behind a tree.

import * as S from './zionsprites.js';
import { rapidAt } from './zionart.js';
import { sounds } from './fx.js';
import { dateKey } from './logic.js';

const FPS = 12.5;
const RAFT_SPEED = 32; const RAFT_GAP = 150; // village pixels a second; how far apart the rafts keep
const BEACH = { x: 327, y: 160 }; const TAKEOUT = { x: 94, y: 646 };
const RACK = { x: 254, y: 450 }; const TRAILHEAD = { x: 106, y: 306 }; const CALLER = { x: 322, y: 250 };
const ALCOVE = { x: 424, y: 232 };
const STAGE = { x: 312, y: 496 }; const SEATS = { x: 258, y: 520 }; // where the bones dance, and where the buddy watches
const KICKER = { x: 350, y: 462 };
const TABLE = { x: 128, y: 392, w: 34, h: 20 };
const RED = '226,150,112'; const WHITE = '244,252,250';

/** The six bones (villagemaps.js puts them in the walls): whose they are, and something true about it. */
export const BONES = {
  skull: ['Lythronax!', 'A T. rex cousin from southern Utah. Its name means king of gore.'],
  ribs: ['Seitaad!', 'It was buried by a falling sand dune, the same sand that turned into these cliffs.'],
  leg: ['Allosaurus!', 'The state fossil of Utah. One quarry there held more than 40 of them.'],
  tail: ['Moabosaurus!', 'A long-necked plant eater, dug up near Moab.'],
  claw: ['Utahraptor!', 'Its big toe claw was about as long as your foot.'],
  track: ['A dinosaur footprint!', 'It stepped in mud 200 million years ago. The mud is rock now.'],
};
const ECHOES = [
  [['HELLO!', 'Hello... hello...'], ['Is anybody there?', 'No.']],
  [['ECHO!', 'Echo... echo...'], ['You are good at this!', 'I know.']],
  [['Knock knock!', "Who's there?"], ['Hey, you are not an echo!', '...echo...']],
  [['HELLOOO!', 'Shhh. The owls are asleep.'], ['Sorry!', 'WHAT?']],
  [['What is for lunch?', 'Lunch... lunch...'], ['I asked first!', 'Fine. Sandwiches.']],
  [['I like cheese!', 'What kind?'], ['...cheddar?', 'Cheddar... cheddar...']],
  [['Marco!', 'POLO!'], ['Echoes do not do that!', 'Polo... polo...']],
  [['Goodbye!', 'Leaving already?'], ['Okay, hello!', 'Hello... again...']],
  [['La la LAAA!', 'La la laaa... flat... flat...'], ['Rude!', 'Sorry. Sharp.']],
  [['Tell me a secret!', 'The goblins move.'], ['I KNEW it!', 'You did not hear it from me... from me...']],
  [['Who is the best?', 'You are... you are...'], ['Aww, thank you!', 'I say that to everyone.']],
  [['How old are you?', 'How old are YOU?'], ['I asked you!', '200 million. And a half.']],
  [['BANANA!', 'Banana... bandana... Montana...'], ['No, banana!', 'Bless you.']],
  [['Can you whisper?', 'NO!'], ['...please?', '(okay)']],
  [['Clean your room!', 'Clean YOUR room.'], ['...fair.', 'Fair... fair...']],
  [['What is 7 times 8?', '56.'], ['Can you do my homework?', 'Homework... homework... nope.']],
  [['I am the king of the canyon!', 'There is a dinosaur asleep behind you.'], ['(I am the king of the canyon.)', 'Better.']],
];
// by night the owls of the alcove answer
const OWLS = [
  [['HELLO!', 'Whoo?'], ['Me!', 'Whoo?']],
  [['Is the echo there?', 'Asleep. This is the owls.'], ['Oh. Good night!', 'Good NIGHT? It is breakfast.']],
  [['Knock knock!', 'WHOO is there?'], ['That was perfect!', 'We practice.']],
];
/** Where to look for each bone still hidden (the dino sign tells one). */
const HINTS = { skull: 'high by the Narrows', ribs: 'at the foot of Angels Landing', leg: 'by the echo cave', tail: 'west of the river', claw: 'in the checkered rock', track: 'on the slickrock' };
const TOPS = ['condor', 'wind', 'snack'];
const RIDES = ['trout', 'beaver', 'backward'];
const HEISTS = ['sandwich', 'melon', 'basket', 'hat'];

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
/** One of a list, but not the one it was last time. */
const fresh = (list, last) => pick(list.filter((k) => k !== last));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let ART = null;
function art() {
  ART ||= {
    raft: S.raft(), crew: Object.fromEntries(S.CREW_KINDS.map((k) => [k, { calm: S.crew(k), yell: S.crew(k, 'yell') }])),
    trout: S.trout(), beaver: S.beaver(), tail: S.beaverTail(), bike: [S.bike(0), S.bike(1)], tortoise: S.tortoise(),
    ram: { stand: S.ram('stand'), charge: S.ram('charge'), dizzy: S.ram('dizzy') }, condor: [S.condor(0), S.condor(1)], sit: S.condorSit(),
    squirrel: { sit: S.squirrel('sit'), run: [S.squirrel('run0'), S.squirrel('run1')] }, loot: Object.fromEntries(HEISTS.map((k) => [k, S.loot(k)])),
    turkey: [0, 1, 2].map((f) => S.turkey(f)), poult: [S.poult(0), S.poult(1)], bones: [0, 1, 2, 3].map((k) => S.skeleton(k)),
  };
  return ART;
}

/** A line of points as a track: how long it is, and where you are s along it. */
export function track(pts, loop = false) {
  const cum = [0];
  for (let i = 1; i < pts.length; i += 1) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const len = cum[cum.length - 1];
  const at = (s) => {
    const d = loop ? ((s % len) + len) % len : clamp(s, 0, len);
    let i = 1; while (i < cum.length - 1 && cum[i] < d) i += 1;
    const k = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1); const [x0, y0] = pts[i - 1]; const [x1, y1] = pts[i];
    return { x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k, dx: x1 - x0, dy: y1 - y0 };
  };
  const near = (x, y) => { let best = 0; let bd = 1e9; for (let s = 0; s <= len; s += 1) { const p = at(s); const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = s; } } return best; };
  return { len, at, near };
}

export function zionLife(m) {
  const L = m.layout;
  if (!L?.hike) return { step() {}, draw() {} };
  const A = art();
  const act = () => m.act || null;
  const river = track(L.water[0].pts); const trail = track(L.bikeTrail, true); const hike = track(L.hike);
  const MOUTH = L.mesas[0].base; // the river comes out of the Narrows here
  const dock = river.near(358, BEACH.y); const out = river.near(62, TAKEOUT.y); const jump = trail.near(KICKER.x, KICKER.y);
  const bridge = L.crossings.map((b) => ({ x: b.x, y: b.y, w: b.w, h: b.h }))[0];
  const goblins = (L.props || []).filter((p) => p.kind === 'goblin').map((p, i) => ({ x: p.x + 8, y: p.y + Math.round((p.h || 22) * 0.27), foot: p.y + (p.h || 22), open: 0, t: rand(0, 4), i }));

  // what this kid has found and managed here, kept on the device
  const KEY = 'kidquest.zion'; const who = m.key || 'kid';
  const all = () => { try { return JSON.parse(globalThis.localStorage?.getItem(KEY) || '{}') || {}; } catch { return {}; } };
  const best = { found: [], dances: 0, flips: 0, combo: 0, ...all()[who] };
  const keep = () => { try { globalThis.localStorage?.setItem(KEY, JSON.stringify({ ...all(), [who]: { ...best, found: [...s.found] } })); } catch { /* no storage: it lasts till the app closes */ } };

  const s = {
    view: { top: 0, bottom: m.ah }, t: 0, clock: 0,
    rafts: [], next: 3, stopped: null,
    job: null, last: {}, // what the buddy is up to (ride, bike, hike, echo, bones), and what happened last time
    found: new Set(best.found), dance: 0, crime: null,
    thieves: { on: false, kind: '', d: 0, dir: 1, wait: 0, next: 14, gone: 0 },
    rams: { phase: 'graze', t: 0, next: 9, gap: 1 },
    hens: { on: false, x: 0, wait: 0, fan: 0, next: 22, fanned: false },
    condor: { a: 0, sit: null }, parts: [], bubble: null,
  };
  const inView = (y, pad = 30) => y > s.view.top - pad && y < s.view.bottom + pad;
  const say = (name, y, ...args) => { if (inView(y)) sounds[name]?.(...args); };
  const bit = (x, y, o = {}) => s.parts.push({ x, y, vx: o.vx ?? rand(-14, 14), vy: o.vy ?? rand(-34, -14), g: o.g ?? 90, r: o.r ?? 0.6, gr: o.gr ?? 0, life: o.life ?? 0.7, a: o.a ?? 1, c: o.c || WHITE, t: 0 });
  const splash = (x, y, n = 8, k = 1) => { for (let i = 0; i < n; i += 1) bit(x + rand(-12, 12), y + rand(-2, 5), { vx: rand(-26, 26) * k, vy: rand(-46, -18) * k, c: i % 3 ? WHITE : '150,220,220' }); };
  const dust = (x, y, n = 6, c = RED) => { for (let i = 0; i < n; i += 1) bit(x + rand(-5, 5), y + rand(-2, 1), { vx: rand(-14, 14), vy: rand(-12, -3), g: 0, r: 1.4, gr: 3, life: 0.8, a: 0.75, c }); };
  const talk = (text, x, y, d = 1.8) => { s.bubble = { lines: [].concat(text), x, y, t: d }; };
  /** What the animals say to each other: only where the kid can see it, and never over the buddy's own words. */
  const chat = (text, x, y, d) => { if ((!s.job || s.job.phase === 'walk') && y > s.view.top + 40 && y < s.view.bottom && x > (s.view.left ?? 0) && x < (s.view.right ?? m.aw)) talk(text, x, y, d); };

  // ---------- the buddy (village.js lends the actor its buddy: m.act) ----------
  const buddyAt = () => m.buddy?.() || { x: -999, y: -999 };
  const CLASSES = ['v-riding', 'v-afloat', 'v-gone', 'v-atop', 'v-backflip', 'v-spinfast'];
  const wear = (...on) => CLASSES.forEach((c) => act()?.look?.(c, on.includes(c)));
  const put = (x, y, face) => act()?.put?.(x, y, face);
  const hop = (from, to, k, high = 14) => put(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * high, to.x < from.x ? -1 : 1);
  /**
   * The buddy goes and does something: walks to a spot, and once there `then` runs every step (with
   * the seconds since it began) until the job is over. Sent somewhere else on the way, it is off.
   */
  const begin = (kind, spot, then, o = {}) => {
    if (s.job || !act()) return false;
    const J = { kind, phase: 'walk', t: 0, spot, then, still: 0, from: buddyAt(), ...o };
    s.job = J;
    act().walk(spot.x, spot.y, () => { if (s.job === J && J.phase === 'walk') { J.phase = 'go'; J.t = 0; } });
    return true;
  };
  const done = () => { s.job = null; wear(); };
  const stepJob = (dt) => {
    const J = s.job; if (!J) return;
    J.t += dt;
    if (J.phase === 'walk') {
      const b = buddyAt(); const moved = Math.hypot(b.x - J.from.x, b.y - J.from.y) > 0.5; J.from = b; J.still = moved ? 0 : J.still + dt;
      if (Math.hypot(b.x - J.spot.x, b.y - J.spot.y) < 9) { J.phase = 'go'; J.t = 0; } else if (J.still > 1.2 || J.t > 40) s.job = null;
      return;
    }
    J.then(J, dt);
  };

  // ---------- rafting ----------
  const START = river.near(352, MOUTH - 16); // in the dark of the slot
  const newRaft = () => { const r = { s: START, spin: rand(0, 6), turn: 0, crew: S.CREW_KINDS.slice(), thieves: s.crime && s.clock - s.crime.at < 90 && s.job?.kind !== 'raft' ? s.crime.kind : '', boost: 0, rider: false, eek: 0 }; if (r.thieves) s.crime = null; s.rafts.push(r); return r; };
  const nearest = () => s.rafts.reduce((n, r) => Math.min(n, r.s - START), 1e9);
  const boardable = (r) => !r.thieves && r.s <= dock + 1;
  const stepRafts = (dt) => {
    const J = s.job?.kind === 'raft' ? s.job : null;
    s.next -= dt;
    const wants = J && !J.raft;
    if (wants && !s.rafts.some(boardable) && nearest() > RAFT_GAP * 0.7) newRaft();
    else if (s.next < 0 && !J && nearest() > RAFT_GAP) { newRaft(); s.next = rand(12, 22); }
    const list = s.rafts.slice().sort((a, b) => b.s - a.s); let ahead = 1e9;
    for (const r of list) {
      const p = river.at(r.s); const wild = rapidAt(L, p.x, p.y);
      r.boost = Math.max(0, r.boost - dt);
      let v = RAFT_SPEED * (1 + wild * 0.9) * (r.boost > 0 ? 1.7 : 1);
      if (wants && boardable(r) && r.s + v * dt >= dock) { v = 0; r.s = dock; r.docked = true; } else r.docked = false;
      if (r.hold) v = 0;
      r.s = Math.min(r.s + v * dt, Math.max(r.s, ahead - 54));
      ahead = r.s;
      r.turn += ((wild > 0.12 ? 4.6 * wild + 0.8 : 0) - r.turn) * Math.min(1, dt * 2.5);
      r.spin += r.turn * dt;
      r.wild = wild; r.eek = wild > 0.25 ? 1 : 0;
      if (wild > 0.15 && Math.random() < dt * 9) splash(p.x + rand(-10, 10), p.y + 3, 3, 0.8);
      if (wild > 0.15 && !r.loud) { r.loud = true; say('splash', p.y); if (r.rider) say('whoosh', p.y); } else if (wild < 0.05) r.loud = false;
    }
    s.rafts = s.rafts.filter((r) => r.s < river.len - 2);
  };
  const raftPos = (r) => { const p = river.at(r.s); return { x: p.x + Math.sin(s.clock * 2 + r.s * 0.05) * 1.2, y: p.y + (r.wild > 0.1 ? Math.sin(s.clock * 11) * 2.4 * r.wild : Math.sin(s.clock * 2.6) * 0.7), dx: p.dx }; };
  const under = (p) => bridge && p.x > bridge.x - 11 && p.x < bridge.x + bridge.w + 11 && p.y > bridge.y - 14 && p.y < bridge.y + bridge.h + 14;
  const sit = (r) => { const p = raftPos(r); const hid = under(p); put(p.x, p.y + 8, r.back ? 1 : Math.sin(r.spin) < -0.3 && r.turn > 1 ? 1 : -1); wear('v-afloat', hid && 'v-gone'); return { ...p, hid }; };
  const wantRaft = () => begin('raft', BEACH, (J, dt) => {
    if (!J.raft) {
      const r = s.rafts.find((q) => q.docked);
      if (!r) { if (J.t > 0.4 && !J.hey) { J.hey = true; talk('Here it comes!', BEACH.x, BEACH.y - 30, 2); } if (J.t > 25) done(); return; }
      J.raft = r; r.hold = true; J.phase = 'hop'; J.t = 0; J.event = J.want || fresh(RIDES, s.last.raft); s.last.raft = J.event; say('boing', BEACH.y);
    }
    const r = J.raft;
    if (J.phase === 'hop') {
      const p = raftPos(r); hop(BEACH, { x: p.x, y: p.y + 8 }, Math.min(1, J.t / 0.55));
      if (J.t >= 0.55) { J.phase = 'float'; J.t = 0; r.hold = false; r.rider = true; r.crew = [r.crew[0], r.crew[1]]; splash(p.x, p.y + 4, 10); say('splash', p.y); talk(best.combo ? ['Paddle!', `Best rapid: x${best.combo}`] : 'Tap to paddle!', p.x, p.y - 28, 2.2); }
      return;
    }
    if (J.phase === 'float') {
      const p = sit(r); const far = (r.s - dock) / (out - dock);
      if (!J.duck && p.y > 262 && p.x < 268) { J.duck = true; talk('DUCK!', p.x, p.y - 28, 1.6); }
      if (J.duck && !J.under && p.hid) { J.under = true; say('quack', p.y); }
      if (J.under && !J.after && !p.hid) { J.after = true; talk('Not that kind of duck.', p.x, p.y - 28, 1.8); }
      if (r.wild > 0.45 && !J.whee) { J.whee = 2.5; say('whoosh', p.y); if (far < 0.12 || far > 0.75) talk(pick(['WAAAH!', 'Whoa whoa whoa!', 'Wheeeee!', 'Glub!']), p.x, p.y - 28, 1.2); }
      J.whee = Math.max(0, (J.whee || 0) - dt);
      // paddle strokes in one rapid count up; eight and the otter is impressed
      if (r.wild > 0.12) J.combo ||= { n: 0 }; else if (J.combo) {
        const n = J.combo.n; J.combo = null;
        if (n >= 8) { talk(['PADDLE MASTER!', ...(n > best.combo ? [`New record: x${n}`] : [])], p.x, p.y - 28, 2); say('fanfare', p.y); splash(p.x, p.y, 26, 1.4); r.turn = 9; }
        if (n > best.combo) { best.combo = n; keep(); }
      }
      // something always happens in the calm stretch after the bend
      if (!J.ev && far > 0.47 && r.wild < 0.2) { J.ev = true; J.evT = 0; if (J.event === 'beaver') { const q = river.at(r.s + 44); s.beaver = { x: q.x, y: q.y, t: 0 }; } if (J.event === 'trout') { s.trout = { t: 0, r }; say('splash', p.y); } if (J.event === 'backward') { r.back = true; talk('Are we going backwards?', p.x, p.y - 28, 1.7); } }
      if (J.ev && J.evT != null) {
        J.evT += dt;
        if (J.event === 'backward' && J.evT > 2 && !J.yes) { J.yes = true; talk('Yes.', p.x, p.y - 28, 1.2); }
        if (J.event === 'backward' && J.evT > 5) { r.back = false; J.evT = null; }
        if (J.event === 'trout' && J.evT > 0.9 && !J.fish) { J.fish = true; talk('There is a fish on my head.', p.x, p.y - 32, 2); say('plop', p.y); }
        if (J.event === 'beaver' && J.evT > 0.9 && !J.slap) { J.slap = true; const q = s.beaver || p; splash(q.x, q.y, 34, 1.5); say('splash', p.y); talk('SPLAT!', p.x, p.y - 28, 1.2); }
      }
      if (r.s >= out) { r.rider = false; r.hold = true; J.phase = 'off'; J.t = 0; J.at = { x: p.x, y: p.y + 6 }; wear(); say('boing', p.y); }
      return;
    }
    if (J.phase === 'off') { hop(J.at, TAKEOUT, Math.min(1, J.t / 0.55)); if (J.t >= 0.55) { J.phase = 'drip'; J.t = 0; r.hold = false; } return; }
    // shaken dry, like a dog
    if (Math.random() < dt * 26) splash(TAKEOUT.x, TAKEOUT.y - 12, 2, 1);
    put(TAKEOUT.x + (Math.floor(J.t * 12) % 2 ? 1 : -1) * (J.t < 1.2 ? 1 : 0), TAKEOUT.y, Math.floor(J.t * 6) % 2 ? 1 : -1);
    if (!J.again) { J.again = true; talk('AGAIN!', TAKEOUT.x, TAKEOUT.y - 30, 1.8); say('fanfare', TAKEOUT.y); }
    if (J.t > 1.4) { put(TAKEOUT.x, TAKEOUT.y, 1); done(); }
  });

  // ---------- the slickrock trail ----------
  const wantBike = () => begin('bike', RACK, (J, dt) => {
    if (J.d == null) { J.d = 0; J.start = trail.near(RACK.x + 8, RACK.y); J.v = 0; J.end = J.want || (Math.random() < 0.34 && s.last.bike !== 'tortoise' ? 'tortoise' : 'clean'); s.last.bike = J.end; J.taps = 0; talk(best.flips ? ['Tap in the air to flip!', `Best: ${best.flips * 360}`] : 'Tap in the air to flip!', RACK.x, RACK.y - 34, 2.2); J.leap = ((jump - J.start) % trail.len + trail.len) % trail.len; say('bikeGo', RACK.y); }
    if (J.phase === 'crash') {
      if (J.t < 1.3) wear('v-gone');
      else { wear(); put(J.at.x, J.at.y, 1); if (!J.pfft) { J.pfft = true; talk('Pffft! Sand!', J.at.x, J.at.y - 28, 1.8); say('fizz', J.at.y); dust(J.at.x, J.at.y - 6, 10); } }
      if (J.t > 3) done();
      return;
    }
    if (J.phase === 'done') { if (J.t > 1.6) done(); return; }
    J.v += (64 - J.v) * Math.min(1, dt * 1.6); J.d += J.v * (J.d > J.leap && J.d < J.leap + 76 ? 0.72 : 1) * dt;
    const p = trail.at(J.start + J.d); const dir = Math.abs(p.dx) < 0.4 ? (J.dir || 1) : Math.sign(p.dx); J.dir = dir;
    const air = clamp((J.d - J.leap) / 76, 0, 1); const up = air > 0 && air < 1 ? Math.sin(air * Math.PI) * 38 : 0;
    if (air > 0 && !J.jumped) { J.jumped = true; say('bikeRise', p.y); }
    if (air >= 1 && !J.landed) {
      J.landed = true; dust(p.x, p.y, 12); J.at = { x: p.x + dir * 14, y: p.y + 4 };
      const flips = J.taps + 1; const record = flips > best.flips; if ((J.taps || J.end === 'sand') && (J.late || J.end === 'sand')) { J.phase = 'crash'; J.t = 0; J.bike = { x: p.x - dir * 6, y: p.y, dir }; dust(J.at.x, J.at.y, 22); say('bikeCrash', p.y); return; }
      say(J.taps ? 'bikeRing' : 'bikeStomp', p.y); if (record) { best.flips = flips; keep(); }
      talk(J.taps ? [`${flips * 360}!`, ...(record ? ['New record!'] : [])] : pick(['Nailed it!', 'Too easy!', 'Did you SEE that?']), p.x, p.y - 32, 1.8);
    }
    J.now = { x: p.x, y: p.y - up, dir, air: up > 0 ? air : 0 };
    if (Math.random() < dt * 8 && !up) dust(p.x - dir * 9, p.y, 1);
    put(p.x - dir, p.y - up - 3, dir);
    wear(up > 0 ? 'v-backflip' : 'v-riding', 'v-atop', up > 0 && J.taps > 1 && 'v-spinfast');
    // somebody faster comes up from behind, goes round on the outside, and takes the kicker first
    if (J.end === 'tortoise' && !J.brag && J.d >= 150) { J.brag = true; talk('Fastest bike in Utah!', p.x, p.y - 30, 1.5); s.tortoise = { d: J.d - 110, off: 0 }; }
    const T = s.tortoise;
    if (T) {
      T.d += 140 * dt; T.off += ((Math.abs(T.d - J.d) < 44 ? 20 : 0) - T.off) * Math.min(1, dt * 7);
      const q = trail.at(J.start + T.d);
      if (!T.beep && T.d > J.d - 40) { T.beep = true; say('meep', p.y); talk('Beep beep!', q.x, q.y - 32, 1.2); }
      if (T.d > J.d + 62 && !T.huh) { T.huh = true; talk('...was that a tortoise?', p.x, p.y - 46, 2); }
      const a = clamp((T.d - J.leap) / 76, 0, 1); T.air = a > 0 && a < 1 ? a : 0;
      if (T.d < J.leap + 96) { T.x = q.x; T.y = q.y + T.off - Math.sin(T.air * Math.PI) * 24; T.dir = q.dx < 0 ? -1 : 1; } else { T.out = (T.out || 0) + dt / 0.6; T.from ||= { x: T.x, y: T.y }; T.x = T.from.x + (256 - T.from.x) * T.out; T.y = T.from.y + (534 - T.from.y) * T.out; T.dir = -1; if (T.out >= 1) s.tortoise = null; }
    }
    if (J.d >= trail.len) { J.phase = 'done'; J.t = 0; J.now = null; wear(); put(RACK.x, RACK.y, -1); say('bikeRing', RACK.y); s.tortoise = null; }
  });

  // ---------- Angels Landing ----------
  const wantHike = () => begin('hike', TRAILHEAD, (J, dt) => {
    if (J.d == null) { J.d = 0; J.top = J.want || fresh(TOPS, s.last.hike); s.last.hike = J.top; talk('Hold the chain!', TRAILHEAD.x, TRAILHEAD.y - 30, 1.8); }
    wear('v-atop');
    const peak = hike.at(hike.len);
    if (J.phase === 'go') {
      J.d += 44 * dt; const p = hike.at(J.d); put(p.x, p.y - Math.abs(Math.sin(J.t * 9)) * 1.5, p.dx < 0 ? -1 : 1);
      if (Math.floor(J.t * 2.4) !== J.step) { J.step = Math.floor(J.t * 2.4); say('clink-ting', p.y); if (J.step % 2) dust(p.x, p.y, 1); }
      if (!J.puffed && J.d > hike.len * 0.6) { J.puffed = true; talk('Huff... puff...', p.x, p.y - 28, 1.6); }
      if (J.d >= hike.len) { J.phase = 'top'; J.t = 0; say('fanfare', p.y); talk('WOW!', p.x, p.y - 30, 1.8); }
    } else if (J.phase === 'top') {
      put(peak.x, peak.y - (J.t < 1.2 ? Math.abs(Math.sin(J.t * 8)) * 4 : 0), J.top === 'condor' && J.t > 2 ? 1 : Math.floor(J.t * 0.9) % 2 ? 1 : -1);
      if (J.t > 1.9 && !J.met) {
        J.met = true;
        if (J.top === 'condor') { s.condor.sit = { t: 0, x: peak.x + 26, y: peak.y + 1 }; say('whoosh', peak.y); }
        if (J.top === 'wind') { talk('Whoa-oa-oa!', peak.x, peak.y - 30, 1.8); say('whoosh', peak.y); }
        if (J.top === 'snack') { s.robber = { t: 0, x: peak.x, y: peak.y }; talk('Time for a sandwich.', peak.x, peak.y - 34, 0.75); }
      }
      if (J.top === 'wind' && J.t > 1.9 && J.t < 4) { put(peak.x + Math.sin(J.t * 14) * 3, peak.y, 1); for (let i = 0; i < 2; i += 1) bit(peak.x - 60 + rand(0, 30), peak.y - rand(0, 34), { vx: rand(120, 170), vy: 0, g: 0, life: 0.7, a: 0.8 }); }
      if (J.top === 'wind' && J.t > 2.4 && J.t < 3.4) s.hat = { x: peak.x - 70 + (J.t - 2.4) * 140, y: peak.y - 24 + Math.sin(J.t * 7) * 5 }; else s.hat = null;
      if (J.top === 'wind' && J.t > 3.6 && !J.hatted) { J.hatted = true; talk('That was not my hat.', peak.x, peak.y - 30, 1.8); }
      if (J.top === 'condor' && J.t > 3 && !J.hi) { J.hi = true; talk('Hello, number 4.', peak.x, peak.y - 30, 1.8); }
      if (J.top === 'condor' && J.t > 5 && !J.sq) { J.sq = true; talk('(It is thinking about your snacks.)', peak.x + 20, peak.y - 34, 1.9); say('squawk', peak.y); }
      if (J.top === 'snack' && J.t > 3.6 && !J.hey) { J.hey = true; talk('HEY! My sandwich!', peak.x, peak.y - 30, 1.7); say('squeak', peak.y); }
      if (J.top === 'snack' && J.t > 2.75 && !J.yoink) { J.yoink = true; talk('Yoink!', peak.x + 26, peak.y - 34, 0.8); }
      if (J.t > (J.top === 'condor' ? 7 : 5.4)) { J.phase = 'down'; J.t = 0; J.d = hike.len; say('whoosh', peak.y); talk('Wheeeeee!', peak.x, peak.y - 28, 1.6); }
    } else {
      // all the way down, on the seat of the pants
      J.d -= 190 * dt; const p = hike.at(J.d); put(p.x, p.y + 7, p.dx < 0 ? 1 : -1); wear('v-atop', 'v-riding');
      if (Math.random() < dt * 22) dust(p.x, p.y, 2);
      if (J.d <= 0) { s.condor.sit = null; s.robber = null; dust(TRAILHEAD.x, TRAILHEAD.y, 16); say('thud', p.y); put(TRAILHEAD.x, TRAILHEAD.y, 1); talk('Ow. Again!', TRAILHEAD.x, TRAILHEAD.y - 28, 1.8); done(); }
    }
  });

  // ---------- the echo ----------
  // the day's own echo first, then any of the others
  const wantEcho = () => begin('echo', CALLER, (J) => {
    if (!J.lines) {
      const list = m.night ? OWLS : ECHOES; const day = Math.floor(Date.parse(dateKey()) / 864e5); const own = day % list.length;
      const i = s.last.echoDay === day ? fresh(list.map((_, k) => k), s.last.echo) : own;
      s.last.echoDay = day; s.last.echo = i; J.lines = list[i].flat(); J.n = 0; J.t = 2.6;
    }
    put(CALLER.x, CALLER.y, 1);
    const mine = J.n % 2 === 1;
    if (J.t < (mine ? 1.6 : 2.5)) return;
    if (J.n >= J.lines.length) { done(); return; }
    J.t = 0; const text = J.lines[J.n]; J.n += 1;
    if (J.n % 2) { talk(text, CALLER.x, CALLER.y - 28, 1.5); s.ring = { x: CALLER.x + 10, y: CALLER.y - 14, t: 0, dir: 1 }; say('heave', CALLER.y); } else { talk(text, ALCOVE.x - 12, ALCOVE.y - 24, 2.3); s.ring = { x: ALCOVE.x - 14, y: ALCOVE.y, t: 0, dir: -1 }; say('hoot', ALCOVE.y); }
  });

  // ---------- the bones ----------
  const bonePos = (b) => ({ x: b.x + 9, y: b.y + 6 });
  const brushBone = (b) => {
    const p = bonePos(b); const [name, fact] = BONES[b.part]; const isNew = !s.found.has(b.part);
    dust(p.x, p.y, 12, '246,226,190'); say(isNew ? 'find' : 'tok', p.y); s.found.add(b.part); if (isNew) keep();
    const all = (L.bones || []).length;
    talk([name, ...wrap(fact, 30), ...(isNew ? [`Bone ${s.found.size} of ${all}`] : [])], p.x, p.y - 12, 6);
    if (s.found.size >= all && isNew) s.dance = -5.5; // read first, then...
    return true;
  };
  // every finished set of bones adds a dancer the next time, up to five
  const crewOf = () => Math.min(5, best.dances + 1);
  const danceNow = () => begin('bones', SEATS, (J, dt) => {
    const join = clamp((J.t - 7) / 0.7, 0, 1); // the buddy can't sit still
    put(SEATS.x + (STAGE.x - SEATS.x) * join, SEATS.y + 6 * join - (J.t > 3 ? Math.abs(Math.sin(J.t * 9.8)) * 5 : 0), J.t > 7.7 && Math.floor(J.t / 0.64) % 2 ? -1 : 1);
    if (J.beat == null) { J.beat = -1; J.n = crewOf(); say('rumble', STAGE.y); dust(STAGE.x, STAGE.y, 20); }
    if (J.t < 2) { if (Math.random() < dt * 8) dust(STAGE.x + rand(-20, 20) * J.n, STAGE.y, 1); return; }
    const beat = Math.floor((J.t - 2) / 0.32);
    if (beat !== J.beat) { J.beat = beat; if (beat < 36) say(beat % 4 === 3 ? 'clink-ting' : beat % 2 ? 'tok' : 'clink-tok', STAGE.y); if (beat % 2 === 0) dust(STAGE.x + rand(-14, 14) * J.n, STAGE.y, 2); }
    const words = [[2, J.n > 1 ? 'You again! And I brought friends!' : 'Finally! My legs were asleep.'], [14, J.n > 1 ? `And ${J.n === 2 ? 'a two' : J.n === 3 ? 'a three' : J.n === 4 ? 'a four' : 'a FIVE'}, and kick!` : 'For 75 million years!'], [24, 'Do the fossil!'], [33, 'Good night, bones.']];
    for (const [at, text] of words) if (beat === at && J.said !== at) { J.said = at; talk(text, STAGE.x, STAGE.y - 52, 2.1); if (at === 33) say('fanfare', STAGE.y); }
    if (J.t > 14.6) { for (let k = 0; k < J.n; k += 1) dust(STAGE.x + (k - (J.n - 1) / 2) * 30, STAGE.y - 8, 24, '246,226,190'); say('rattle', STAGE.y); s.found.clear(); best.dances += 1; keep(); put(SEATS.x, SEATS.y, 1); done(); }
  });

  // ---------- the squirrels, the rams, the turkeys, the condor, the goblins ----------
  // out from behind the cottonwood's trunk, up past the tent, round the pine, and to the table
  const sneak = track([[113, 512], [101, 500], [97, 440], [106, 434], [122, 433], [140, 420]]);
  const heist = (kind) => { const T = s.thieves; if (T.on) return false; Object.assign(T, { on: true, kind: kind || fresh(HEISTS, s.last.heist), d: 0, dir: 1, wait: 0 }); s.last.heist = T.kind; return true; };
  const GANG = { sandwich: 1, hat: 1, melon: 2, basket: 3 };
  const stepThieves = (dt) => {
    const T = s.thieves; const b = buddyAt();
    if (!T.on) { T.next -= dt; if (T.next < 0) { T.next = rand(18, 34); if (inView(TABLE.y, 0)) heist(); } return; }
    const near = s.thieves.dir > 0 && Math.hypot(b.x - TABLE.x - 12, b.y - TABLE.y - 20) < 30;
    T.freeze = near && T.d > 40;
    if (T.freeze) { if (!T.said) { T.said = true; chat('(whistling)', sneak.at(T.d).x, sneak.at(T.d).y - 18, 1.8); say('chirp', TABLE.y); } T.hold = (T.hold || 0) + dt; if (T.hold < 3) return; T.freeze = false; }
    if (T.wait > 0) { T.wait -= dt; if (T.wait <= 0) { T.dir = -1; say('squeak', TABLE.y); chat({ sandwich: 'Yoink!', melon: 'Heave! Ho!', basket: 'The WHOLE basket!', hat: 'It suits me.' }[T.kind], TABLE.x + 10, TABLE.y - 8, 1.6); } return; }
    T.d += T.dir * (T.dir > 0 ? 40 : T.kind === 'basket' ? 34 : 58) * dt;
    if (T.dir > 0 && T.d >= sneak.len) { T.d = sneak.len; T.wait = 1.1; }
    if (T.dir < 0 && T.d < -GANG[T.kind] * 22 - 10) { Object.assign(T, { on: false, said: false, hold: 0 }); s.crime = { kind: T.kind, at: s.clock }; }
  };
  const RAM_A = { x: 24, y: 346 }; const RAM_B = { x: 78, y: 346 };
  const stepRams = (dt) => {
    const R = s.rams; R.t += dt;
    if (R.phase === 'graze') { R.next -= dt; if (R.next < 0 && inView(RAM_A.y)) { R.phase = 'stare'; R.t = 0; say('grumble', RAM_A.y); } } else if (R.phase === 'stare') { if (R.t > 1.4) { R.phase = 'charge'; R.t = 0; } } else if (R.phase === 'charge') {
      R.gap = Math.max(0, 1 - (R.t / 0.55) ** 2);
      if (R.gap <= 0) { R.phase = 'dizzy'; R.t = 0; say('bikeBonk', RAM_A.y); setTimeout(() => say('chirp', RAM_A.y), 400); chat('BONK!', 35, RAM_A.y - 26, 1.3); dust(35, RAM_A.y, 8); }
    } else if (R.phase === 'dizzy') { if (R.t > 1.7 && !R.sorry) { R.sorry = true; chat(pick(['Sorry.', 'Who are you?', 'Same time tomorrow?', 'Ow.']), 34, RAM_A.y - 26, 1.6); } if (R.t > 3.2) { R.phase = 'back'; R.t = 0; R.sorry = false; } } else { R.gap = Math.min(1, R.t / 2.4); if (R.gap >= 1) { R.phase = 'graze'; R.next = rand(9, 18); } }
  };
  const HENS = { y: 728, from: 116, to: 250 }; // from behind one cottonwood to behind the other
  const stepHens = (dt) => {
    const H = s.hens;
    if (!H.on) { H.next -= dt; if (H.next < 0) { if (inView(HENS.y, 0)) Object.assign(H, { on: true, x: HENS.from - 14, fanned: false, wait: 0, fan: 0 }); else H.next = 3; } return; }
    const b = buddyAt();
    if (H.fan > 0) { H.fan -= dt; return; }
    if (Math.abs(b.x - H.x) < 26 && Math.abs(b.y - HENS.y) < 18) { H.wait = 0.5; } // after you
    if (H.wait > 0) { H.wait -= dt; return; }
    H.x += 13 * dt;
    if (!H.fanned && H.x > 182) { H.fanned = true; H.fan = 2.4; say('squawk', HENS.y); chat('Gobble.', H.x, HENS.y - 22, 1.6); }
    if (H.x > HENS.to + 66) { H.on = false; H.next = rand(24, 44); }
  };
  // it circles over the cliffs only (the Narrows wall, then down the east wall), never over anybody
  const condorAt = () => { const a = s.condor.a; const y = 108 + Math.sin(a) * 62; const over = clamp((96 - y) / 40, 0, 1); return { x: 424 - over * (36 + Math.cos(a * 2) * 30), y, dir: Math.cos(a) < 0 ? -1 : 1 }; };
  const ROCK = [['...', 1.2], ['I am a rock.', 1.6], ['Nothing to see here.', 1.8], ['You blinked first.', 1.8], ['Psst. Is it gone?', 1.8]];
  const stepGoblins = (dt) => {
    const b = buddyAt();
    if (s.choir > 0) { const was = s.choir; s.choir -= dt; if (was > 1.9 && s.choir <= 1.9) talk('We are rocks. Rocks do not sing.', 336, 536, 2.2); }
    for (const g of goblins) {
      g.t -= dt; const near = Math.hypot(b.x - g.x, b.y - g.foot) < 44;
      if (near) { if (g.open > 0.5) g.shut = true; g.open = Math.max(0, g.open - dt * 9); g.t = Math.max(g.t, 1.4 + g.i * 0.25); } else if (g.t < 0) { g.open = Math.min(1, g.open + dt * 5); if (g.shut && g.open >= 1) { g.shut = false; if (g.i === 2) say('critter', g.y); } if (g.t < -7) g.t = rand(1, 5); } else g.open = Math.max(0, g.open - dt * 5);
      g.look = clamp((b.x - g.x) / 40, -1, 1); g.poked = Math.max(0, (g.poked || 0) - dt); if (s.choir > 0) { g.open = 1; g.poked = s.choir > 2 && Math.sin(s.clock * 9 + g.i) > -0.4 ? 0.2 : 0; }
    }
  };
  const stepLittle = (dt) => {
    s.condor.a += dt * 0.09;
    if (s.condor.sit) s.condor.sit.t += dt;
    if (s.robber) s.robber.t += dt;
    if (s.trout) { s.trout.t += dt; if (s.trout.t > 4.4) s.trout = null; }
    if (s.beaver) { s.beaver.t += dt; if (s.beaver.t > 2) s.beaver = null; }
    if (s.ring) { s.ring.t += dt; if (s.ring.t > 1.4) s.ring = null; }
    if (s.dance < 0) { s.dance += dt; if (s.dance >= 0) { if (s.job || !danceNow()) s.dance = -1; else { s.dance = 0; talk('The bones are moving! Come on!', buddyAt().x, buddyAt().y - 28, 2); } } }
    for (let i = s.parts.length - 1; i >= 0; i -= 1) { const q = s.parts[i]; q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += q.g * dt; if (q.t > q.life) s.parts.splice(i, 1); }
    if (s.parts.length > 260) s.parts.splice(0, s.parts.length - 260);
    if (s.bubble) { s.bubble.t -= dt; if (s.bubble.t <= 0) s.bubble = null; }
  };

  // ---------- drawing ----------
  const img = (ctx, im, x, y, flip = false) => {
    if (!flip) { ctx.drawImage(im, Math.round(x), Math.round(y)); return; }
    ctx.save(); ctx.translate(Math.round(x) + im.width, Math.round(y)); ctx.scale(-1, 1); ctx.drawImage(im, 0, 0); ctx.restore();
  };
  /** Draws with a box left out (what goes under the bridge, or behind a trunk). */
  const without = (ctx, [x, y, w, h], fn) => { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, m.aw, m.ah); ctx.rect(x, y, w, h); ctx.clip('evenodd'); fn(); ctx.restore(); };
  const drawRaft = (ctx, r) => {
    const p = raftPos(r); const x = Math.round(p.x); const y = Math.round(p.y);
    img(ctx, A.raft, x - 19, y - 10);
    // the getaway boat: the squirrels and what they took
    if (r.thieves) {
      for (const k of [-1, 1]) img(ctx, A.squirrel.sit, x + k * 9 - 9, y - 11, k > 0);
      const im = A.loot[r.thieves]; img(ctx, im, x - im.width / 2, y - im.height + 5);
    }
    // the seats go round as the raft spins; with the buddy aboard, the front one is taken
    const seats = r.rider ? [[Math.cos(r.spin) * 11, -4 + Math.sin(r.spin) * 3], [-Math.cos(r.spin) * 11, -4 - Math.sin(r.spin) * 3]] : r.crew.map((_, k) => [Math.cos(r.spin + k * 2.09) * 9, -1 + Math.sin(r.spin + k * 2.09) * 3]);
    (r.thieves ? [] : seats).map((q, k) => ({ q, who: r.crew[k] })).sort((a, b) => a.q[1] - b.q[1]).forEach(({ q, who }) => img(ctx, A.crew[who][r.eek ? 'yell' : 'calm'], x + q[0] - 6, y + q[1] - 11, Math.cos(r.spin) < 0));
    // the bow wave
    ctx.fillStyle = 'rgba(240,252,246,0.8)'; const f = Math.floor(s.clock * 6); for (let k = 0; k < 9; k += 1) if ((k + f) % 3) ctx.fillRect(x - 14 + k * 3, y + 9 + (k > 1 && k < 7 ? 1 : 0), 2, 1);
  };
  const drawGoblins = (ctx) => {
    for (const g of goblins) {
      if (g.open < 0.3) continue;
      const h = g.open > 0.8 && Math.floor(s.clock * 1.3 + g.i * 1.7) % 6 !== 0 ? 3 : 1; const px = Math.round(g.look);
      for (const o of [-4, 1]) { ctx.fillStyle = '#2c1428'; ctx.fillRect(g.x + o - 1, g.y - 1 + (3 - h), 5, h + 1); ctx.fillStyle = '#fff6d8'; ctx.fillRect(g.x + o, g.y + (3 - h), 3, h); ctx.fillStyle = '#2c1428'; ctx.fillRect(g.x + o + 1 + px, g.y + (h > 1 ? 1 : 2), 1, h > 1 ? 2 : 1); }
      if (g.poked > 0) { ctx.fillStyle = '#2c1428'; ctx.fillRect(g.x - 2, g.y + 5, 5, 2); ctx.fillStyle = '#ff7a9a'; ctx.fillRect(g.x - 1, g.y + 6, 3, 2); }
    }
  };
  const drawThieves = (ctx) => {
    const T = s.thieves; if (!T.on) return;
    const n = GANG[T.kind]; const run = A.squirrel.run[Math.floor(s.clock * 9) % 2];
    // behind the trunk there is nothing to see
    without(ctx, [98, 476, 30, 37], () => {
      const spots = Array.from({ length: n }, (_, k) => sneak.at(T.d + (T.dir > 0 ? -k * 22 : k * 22))).map((p, k) => ({ ...p, d: T.d + (T.dir > 0 ? -k * 22 : k * 22) })).filter((p) => p.d > 0);
      if (T.dir < 0 && T.d > -4 && spots.length) { const mid = sneak.at(T.d + (n - 1) * 11); const im = A.loot[T.kind]; img(ctx, im, mid.x - im.width / 2, mid.y - 9 - im.height + Math.floor(s.clock * 9) % 2); }
      for (const p of spots) { const left = T.dir > 0 ? p.dx < 0 : p.dx > 0; if (T.freeze || T.wait > 0) img(ctx, A.squirrel.sit, p.x - 9, p.y - 13, false); else img(ctx, run, p.x - 11, p.y - 10, left); }
    });
  };
  const drawRams = (ctx) => {
    const R = s.rams; const half = 14; const mid = 35; const g = R.gap * 14;
    const pose = R.phase === 'charge' ? 'charge' : R.phase === 'dizzy' ? 'dizzy' : 'stand'; const im = A.ram[pose];
    const step = R.phase === 'charge' || R.phase === 'back' ? Math.floor(s.clock * 9) % 2 : 0; const sway = R.phase === 'dizzy' ? Math.round(Math.sin(s.clock * 7)) : 0;
    const w = im.width; img(ctx, im, mid - half - g - w / 2 - 1 + sway, RAM_A.y - im.height + 2 - step, false); img(ctx, im, mid + half + g - w / 2 + 1 - sway, RAM_B.y - im.height + 2 - (step ^ 1 ? 0 : 1), true);
    if (R.phase === 'dizzy') for (let k = 0; k < 6; k += 1) { const a = s.clock * 6 + k * 1.05; ctx.fillStyle = k % 2 ? '#ffe066' : '#fffbe0'; const x = Math.round(mid + (k < 3 ? -9 : 9) + Math.cos(a * 1.3) * 6); const y = Math.round(RAM_A.y - 19 + Math.sin(a * 1.3) * 2); ctx.fillRect(x, y, 2, 1); ctx.fillRect(x, y - 1, 1, 3); }
  };
  const drawHens = (ctx) => {
    const H = s.hens; if (!H.on) return;
    ctx.save(); ctx.beginPath(); ctx.rect(HENS.from - 3, HENS.y - 30, HENS.to - HENS.from + 3, 40); ctx.clip();
    for (let k = 4; k >= 1; k -= 1) img(ctx, A.poult[Math.floor(s.clock * 6 + k) % 2], H.x - 12 - k * 11, HENS.y - 9 - (H.fan > 0 && Math.floor(s.clock * 5 + k) % 3 === 0 ? 2 : 0));
    img(ctx, A.turkey[H.fan > 0 ? 2 : H.wait > 0 ? 0 : Math.floor(s.clock * 4) % 2], H.x - 12, HENS.y - 16); ctx.restore();
  };
  const drawBubble = (ctx) => {
    const B = s.bubble; ctx.font = '10px "Jersey 10", monospace';
    const w = Math.ceil(Math.max(...B.lines.map((t) => ctx.measureText(t).width))) + 8; const h = B.lines.length * 9 + 4;
    const vl = Math.max(0, s.view.left ?? 0); const vr = Math.min(m.aw, s.view.right ?? m.aw);
    const x = Math.round(clamp(B.x - w / 2, vl + 3, Math.max(vl + 3, vr - 3 - w))); const y = Math.round(clamp(B.y - h, Math.max(3, s.view.top + 34), m.ah - h - 3));
    ctx.fillStyle = '#2a1a26'; ctx.fillRect(x - 1, y, w + 2, h); ctx.fillRect(x, y - 1, w, h + 2);
    ctx.fillStyle = '#fff8e8'; ctx.fillRect(x, y, w, h);
    B.lines.forEach((t, i) => { ctx.fillStyle = B.lines.length > 1 && i === 0 ? '#b0442e' : '#2a1a26'; ctx.fillText(t, x + 4, y + 9 + i * 9); });
  };

  return {
    get state() { return s; },
    busy: () => !!s.job,
    step(t, view) {
      const dt = s.t ? Math.min(0.2, (t - s.t) / 1000) : 1 / FPS;
      s.t = t; s.clock += dt; if (view) s.view = view;
      stepRafts(dt); stepJob(dt); stepThieves(dt); stepRams(dt); stepHens(dt); stepGoblins(dt); stepLittle(dt);
    },
    draw(ctx) {
      const J = s.job;
      // the river: the beaver and the rafts, out of the Narrows and under the bridge
      ctx.save(); ctx.beginPath(); ctx.rect(0, MOUTH + 1, m.aw, m.ah); ctx.clip();
      without(ctx, [bridge.x, bridge.y, bridge.w, bridge.h], () => {
        const B = s.beaver; if (B) { if (B.t < 0.9) img(ctx, A.beaver, B.x - 8, B.y - 8); else if (B.t < 1.25) img(ctx, A.tail, B.x - 6, B.y - 9 + (B.t - 0.9) * 22); }
        for (const r of s.rafts.slice().sort((a, b) => river.at(a.s).y - river.at(b.s).y)) drawRaft(ctx, r);
      });
      ctx.restore();
      drawRams(ctx); drawThieves(ctx); drawHens(ctx); drawGoblins(ctx);
      // the bike under the buddy, and who overtakes it (on the far side of the trail)
      if (s.tortoise?.x) { const T = s.tortoise; without(ctx, [246, 520, 18, 17], () => { ctx.save(); ctx.translate(Math.round(T.x), Math.round(T.y - 10)); if (T.air) ctx.rotate(T.dir * T.air * Math.PI * 2); if (T.dir < 0) ctx.scale(-1, 1); ctx.drawImage(A.tortoise, -16, -12); ctx.restore(); }); }
      if (J?.kind === 'bike') {
        const b = J.bike ? { ...J.bike, air: 0 } : J.now;
        if (b) {
          ctx.save(); ctx.translate(Math.round(b.x), Math.round(b.y - 8)); if (J.bike) ctx.rotate(Math.PI); else if (b.air) ctx.rotate(-b.dir * b.air * Math.PI * 2);
          if (b.dir < 0) ctx.scale(-1, 1); ctx.drawImage(A.bike[J.bike ? 0 : Math.floor(s.clock * 10) % 2], -14, -8); ctx.restore();
        }
      }
      if (J?.kind === 'bones' && J.phase === 'go' && J.t > 1) {
        // up out of the ground, bone by bone
        const up = clamp((J.t - 1) / 1, 0, 1); const b = Math.max(0, J.beat); const slide = J.beat > 3 ? Math.sin((J.t - 3) * 1.1) * (J.n > 2 ? 8 : 30) : 0; const flip = Math.cos((J.t - 3) * 1.1) > 0; // backwards, of course
        const wide = J.n > 3 ? 25 : 32;
        for (let k = 0; k < J.n; k += 1) { const x = STAGE.x + (k - (J.n - 1) / 2) * wide + slide; const pop = b >= 33 && b < 35 ? 6 : 0; ctx.save(); ctx.beginPath(); ctx.rect(x - 40, STAGE.y - 76, 90, 77); ctx.clip(); img(ctx, A.bones[(b + (J.n > 2 ? 0 : k * 2)) % 4], x - 26, STAGE.y - 45 * up - pop, flip); ctx.restore(); }
      }
      // up from behind the far edge of the top, a paw out, and gone again
      if (s.robber && s.robber.t > 0.9 && s.robber.t < 3.6) { const q = s.robber; const k = q.t - 0.9; const up = clamp(k / 0.3, 0, 1) - clamp((k - 2.2) / 0.3, 0, 1); const x = q.x + 14; const y = q.y - 7; ctx.save(); ctx.beginPath(); ctx.rect(x, y - 40, 24, 40); ctx.clip(); img(ctx, A.squirrel.sit, x + 2, y - 13 * up); if (k > 0.8) img(ctx, A.loot.sandwich, x + 6, y - 13 * up - 7); ctx.restore(); }
      if (s.hat) img(ctx, A.loot.hat, s.hat.x - 7, s.hat.y - 5);
      const T = s.trout;
      if (T && T.r.rider) { const p = raftPos(T.r); const k = T.t; if (k < 0.9) img(ctx, A.trout, p.x + 34 - k * 38 - 7, p.y - 6 - Math.sin((k / 0.9) * Math.PI) * 30 - k * 14, true); else if (k < 3.4) img(ctx, A.trout, p.x - 7, p.y - 24 + (Math.floor(k * 8) % 2), Math.floor(k * 4) % 2 === 0); else { const q = k - 3.4; img(ctx, A.trout, p.x - 7 - q * 34, p.y - 24 - Math.sin(q * 3.1) * 14 + q * 34, false); } }
      if (s.ring) { const k = s.ring.t / 1.4; ctx.fillStyle = `rgba(255,250,234,${(0.9 * (1 - k)).toFixed(2)})`; for (let n = 0; n < 3; n += 1) { const r = 4 + n * 7 + k * 34; for (let a = -0.5; a <= 0.5; a += 1.2 / r) ctx.fillRect(Math.round(s.ring.x + Math.cos(a) * r * s.ring.dir), Math.round(s.ring.y + Math.sin(a) * r), 1, 1); } }
      for (const q of s.parts) { const k = q.t / q.life; ctx.fillStyle = `rgba(${q.c},${(q.a * (1 - k * k)).toFixed(3)})`; const r = q.r + q.gr * k; if (r < 1) ctx.fillRect(Math.round(q.x), Math.round(q.y), 1, 1); else for (let j = -Math.floor(r); j <= Math.floor(r); j += 1) { const h = Math.floor(Math.sqrt(r * r - j * j)); ctx.fillRect(Math.round(q.x - h), Math.round(q.y + j), h * 2 + 1, 1); } }
      // the condor: high up with its shadow far below, or down on the Landing for a word
      const C = s.condor; if (C.sit) { const k = Math.min(1, C.sit.t / 1); if (k < 1) img(ctx, A.condor[Math.floor(s.clock * 8) % 2], C.sit.x - 20 + (1 - k) * 70, C.sit.y - 14 - (1 - k) * 60, true); else img(ctx, A.sit, C.sit.x - 8, C.sit.y - 17 + (Math.floor(s.clock * 1.4) % 3 === 0 ? 1 : 0), true); } else { const c = condorAt(); ctx.fillStyle = 'rgba(40,16,44,0.18)'; for (let j = -2; j <= 2; j += 1) ctx.fillRect(Math.round(c.x - 13 + Math.abs(j) * 4), Math.round(c.y + 14 + j), 26 - Math.abs(j) * 8, 1); img(ctx, A.condor[Math.sin(s.clock * 0.7) > 0.8 ? Math.floor(s.clock * 5) % 2 : 0], c.x - 21, c.y - 6, c.dir < 0); }
      if (s.bubble) drawBubble(ctx);
    },
    /** What shines by itself at night (maplife.js draws it over the dark): the goblins' eyes, the campfire, a lantern on each raft. */
    glow(ctx) {
      const f = Math.floor(s.clock * 8) % 3; ctx.fillStyle = 'rgba(255,170,80,0.13)'; for (const r of [15, 10, 6]) for (let j = -r; j <= r; j += 1) { const h = Math.floor(Math.sqrt(r * r - j * j)); ctx.fillRect(154 - h, 480 + Math.round(j * 0.7), h * 2, 1); }
      ctx.fillStyle = '#ffb04a'; ctx.fillRect(152, 477 - f, 5, 5 + f); ctx.fillStyle = '#ffe27a'; ctx.fillRect(153 + (f % 2), 479 - f, 2, 3);
      for (const r of s.rafts) { const p = raftPos(r); if (p.y < MOUTH + 12 || under(p)) continue; ctx.fillStyle = 'rgba(255,226,140,0.22)'; ctx.fillRect(Math.round(p.x) - 6, Math.round(p.y) + 1, 13, 8); ctx.fillStyle = '#ffe9a0'; ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) + 4, 3, 3); }
      for (const g of goblins) {
        if (g.open < 0.8 || Math.floor(s.clock * 1.3 + g.i * 1.7) % 6 === 0) continue;
        for (const o of [-4, 1]) { ctx.fillStyle = '#ffdc5a'; ctx.fillRect(g.x + o, g.y, 3, 3); ctx.fillStyle = '#2c1428'; ctx.fillRect(g.x + o + 1 + Math.round(g.look), g.y + 1, 1, 2); }
      }
    },
    /** A tap (map coords). */
    poke(x, y) {
      const J = s.job; const hit = (px, py, r) => Math.hypot(x - px, y - py) < r;
      const box = (x0, y0, x1, y1) => x > x0 && x < x1 && y > y0 && y < y1;
      if (J && J.phase !== 'walk') {
        // aboard, every tap is a stroke of the paddle; on the bike, a ring of the bell, or a flip more in the air (but too late, and it is the sand)
        if (J.kind === 'raft' && J.raft?.rider) { const p = raftPos(J.raft); J.raft.boost = 0.7; if (J.combo) { J.combo.n += 1; if (J.combo.n > 1) talk(`x${J.combo.n}!`, p.x, p.y - 28, 0.9); } splash(p.x + (x < p.x ? -14 : 14), p.y + 4, 8); say('plop', p.y); }
        if (J.kind === 'bike' && J.now) { if (J.now.air) { J.taps += 1; if (J.now.air > 0.84) J.late = true; say('bikePop', J.now.y); } else say('bikeRing', J.now.y); }
        return true;
      }
      for (const b of L.bones || []) { const p = bonePos(b); if (hit(p.x, p.y, 15)) return brushBone(b); }
      if (J) return false; // on its way: a tap on the ground may still send it elsewhere
      if (s.rafts.some((r) => { const p = river.at(r.s); return r.thieves && p.y > MOUTH && hit(p.x, p.y - 4, 18); })) { talk('You saw nothing.', x, y - 18, 1.8); say('squeak', y); return true; }
      if (s.rafts.some((r) => { const p = river.at(r.s); return p.y > MOUTH && hit(p.x, p.y - 4, 18); }) || box(296, 126, 340, 176)) return wantRaft();
      if (box(238, 398, 300, 440)) return wantBike();
      if (box(400, 186, 448, 292) || box(292, 220, 320, 248)) return wantEcho();
      if (box(-1, 158, 118, 300) || box(116, 282, 142, 308)) return wantHike();
      for (const g of goblins) if (Math.abs(x - g.x) < 10 && y > g.y - 8 && y < g.foot + 2) {
        const [w, d] = pick(ROCK); g.poked = 1.4; g.open = 1; g.t = -1; g.at = s.clock; say('critter', g.y);
        // all six woken within eight seconds: they sing
        if (goblins.every((q) => s.clock - (q.at ?? -99) < 8)) { s.choir = 4.6; goblins.forEach((q) => { q.at = -99; }); talk('Laaaaaaaaaa!', 336, 536, 2.6); ['heave', 'chime', 'whistle'].forEach((n) => say(n, g.y)); } else talk(w, g.x, g.y - 10, d);
        return true;
      }
      if (box(TABLE.x - 4, TABLE.y - 6, TABLE.x + TABLE.w + 4, TABLE.y + TABLE.h + 4) || box(174, 378, 200, 404)) return heist() || true;
      if (box(0, 320, 84, 352)) { if (s.rams.phase === 'graze') s.rams.next = 0; return true; }
      if (s.hens.on && hit(s.hens.x, HENS.y - 8, 16)) { s.hens.fan = 2; talk('Gobble gobble!', s.hens.x, HENS.y - 22, 1.5); say('squawk', HENS.y); return true; }
      if (box(118, 434, 194, 462)) { talk(pick(['Zzzzz...', 'Five more minutes.', 'Occupied.', 'Did you bring pancakes?']), x, y - 14, 1.7); say('grumble', y); return true; }
      if (box(142, 472, 166, 492)) { const burnt = Math.random() < 0.25; for (let i = 0; i < 9; i += 1) bit(154, 478, { vx: rand(-8, 8), vy: rand(-30, -12), g: 0, c: '255,190,90', life: 1 }); talk(burnt ? 'On fire. It is ON FIRE!' : pick(['Golden. Perfect.', 'One more marshmallow.', 'S\'more? S\'more!']), 154, 466, 1.8); say(burnt ? 'fizz' : 'plop', 478); return true; }
      if (box(244, 638, 272, 666)) { const left = (L.bones || []).filter((b) => !s.found.has(b.part)); const hint = left[Math.floor(s.clock) % Math.max(1, left.length)]; talk([`Dinosaur bones: ${s.found.size} of ${(L.bones || []).length}`, ...(hint ? [`Look ${HINTS[hint.part]}`] : []), ...(best.dances ? [`Skeleton crew: ${Math.min(5, best.dances)}`] : [])], 258, 636, 3.4); return true; }
      const c = condorAt(); if (hit(c.x, c.y, 18)) { talk('Hisss.', c.x, c.y - 12, 1.3); say('squawk', c.y); return true; }
      return false;
    },
    /** For previews and tests: start one of the goings-on now (kind: which way it goes). */
    show(what, kind) {
      const go = { raft: wantRaft, bike: wantBike, hike: wantHike, echo: wantEcho }[what];
      if (go) { const ok = go(); if (ok) s.job.want = kind; return ok; }
      if (what === 'heist') return heist(kind);
      if (what === 'rams') { s.rams.next = 0; return true; }
      if (what === 'hens') { s.hens.next = 0; return true; }
      if (what === 'bones') { (L.bones || []).forEach((b) => s.found.add(b.part)); return danceNow(); }
      return false;
    },
    quiet() {},
  };
}
/** Words broken into lines of about n letters. */
export function wrap(text, n) {
  const lines = ['']; for (const w of text.split(' ')) { const cur = lines[lines.length - 1]; if (cur && cur.length + w.length + 1 > n) lines.push(w); else lines[lines.length - 1] = cur ? `${cur} ${w}` : w; }
  return lines;
}
