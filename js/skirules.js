// The ski race's rules, seen from behind the skier (pure, no DOM): z runs down the hill, x across
// it. js/skirace.js puts them in the game (the canvas, the HUD, the book); the tests run them alone.
//
// Hold a finger anywhere and slide it LEFT and RIGHT: that moves your buddy's PLACE across the
// slope (0 the middle, +-1 the piste's edges, +-2 the forest's), and your buddy carves along that
// place, following every bend: a still finger holds it, even far out at the side. On its line,
// holding still is a tuck (fastest). Lift your finger and it snowploughs (slower, the same place).
// Skimming past a rock is a "Whoosh!" boost; hitting one is a quick spin that costs half your
// speed. Gates in a row add speed, kickers throw you in the air, ice is fast and slippery, deep
// powder slow. In a shortcut's chute the place is an offset from its line; the jump shortcut
// throws you over the trees, steering in the air, to come down in its clearing. The visitor is
// kept close by a rubber band.
//
// The speed follows how cleanly you ski: the race starts at 1.5x; five seconds without a hit (a
// spin or a bump: tumble, laneBump) and it climbs to 2x, until the next hit puts it back at once.
// The visitor has no clock of its own: its pace follows the kid's factor, smoothed. While the map's
// chaser is after the buddy (skichase.js) the race is at 2x at once; a bonk is a hit like any other.
//
// The skis (skiGear): speed, turn, recovery after a spin, boosts, how far clues reach (the slope),
// the legendary shortcut's odds (shortcutsFor), the track's look, and Super's longer sight and arrow
// (the view and the HUD). The snow of the day: the pace (the slope) and the grip (turning, and how
// quickly speed changes); a spin in powder is shorter.
import { makeSlope, HILL_F, ALLEY, MUD, PAD, WELL } from './skislope.js';
import { skiGear } from './skicourses.js';
import { chaseStep, chased, chaseAim, chaseZ, chaseFinish } from './skichase.js';
import { SKI_CHASE_CLOCK, SKI_HIT_SECS, SKI_ESCAPE_SECS } from './chasers.js';

/** The speed factor: low at the start and after a hit, top after `clean` seconds without one. */
// rise: seconds to climb from low to top; up, down: how fast the visitor's factor follows the kid's
// (time constants, s: it takes about 3 s to follow a climb, and drops within a second after a hit)
export const PACE = { low: 1.5, top: 2, clean: 5, rise: 1.2, up: 1.5, down: 0.4 };
const TURN = 2.6; // radians a second
const MAX_HEAD = 0.9;
const LOOK = 28; // (x F) the carve: the heading points at the line this far ahead
const HIT = 3.5; // from behind, the two skis are 7 px apart, so a rock that close is under a ski
const NEAR = 10; // a "Whoosh!" has to be seen to pass beside the buddy (16 px wide from behind)
const AIR_STEER = 45; // px a second across, steering in the air over the trees (the jump shortcut)
// clumsy (checks only): an autopilot that dodges tight (pad 2, not 9) and, after 3, 4.5 or 6 clean
// seconds in turn, rides into the next thing it can reach: it hits something about every 6 s (a
// smaller pad alone hit only 2 a race: its line through gates and over kickers seldom meets a rock)
const CLUMSY = { pad: 2, after: [3, 4.5, 6] };
export const GAIN = 0.55; // the finger: px on the hill for each CSS px slid, the same on every screen
const KEY_RATE = 1.2; // the arrow keys move the place this much a second
// Jump tricks (Taylor 2026-12-12): off a kicker or a vent, the finger stays down and FLICKS: sideways
// = a 360 spin that way, up = a backflip (with 0.59 s of air or more; on a plain kicker any flick is a
// spin). While flying off a kicker the finger's slide feeds the flick, not the place (the flight goes
// straight anyway). A flick counts through the first half of the air (an up-flick from 0.3 s before
// the lip too), and the trick's speed fits the air left, so it always lands: a short boost.
export const FLICK = { px: 36, secs: 0.15 }; // CSS px within this long
export const TRICK_EARLY = 0.3; // an up-flick this long before the lip counts
export const FLIP_AIR = 0.59; // a backflip needs this much air (a vent's; plain kickers have 0.42)
export const TRICKS = { spin: { dur: 0.4, k: 1.15, t: 1.0, word: 'Spin!' }, flip: { dur: 0.55, k: 1.3, t: 1.2, word: 'Backflip!' } };
export const SPEEDS = { tunnel: 1.3, jump: 1.35, ice: 1.5, bridge: 1.32, ride: 1.6 };
/** The skis' colors by tier (Regular red, Good blue, Super gold). */
export const SKI_COLORS = ['#e03131', '#e03131', '#1c7ed6', '#fab005'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;

/** A trick's picture: a spin shows the back, a side, the front, the other side; a flip the back, then the front upside down (skiview.js flips it). */
export function trickPose(tr) {
  const q = Math.min(3, Math.floor(tr.u * 4));
  if (tr.kind === 'spin') return ['air', tr.dir < 0 ? 'left' : 'right', 'spinB', tr.dir < 0 ? 'right' : 'left'][q];
  return Math.cos(tr.u * Math.PI * 2) < 0 ? 'spinB' : 'air';
}

function rider(who, tier, x, z = 0) {
  const gear = skiGear(tier);
  return {
    who, tier, gear, z, x, v: 0, head: 0, aim: x, mp: 0, mpv: 0, air: 0, airMax: 0, lift: 0, ground: 0, spin: 0, safe: 0,
    place: 0, pin: 0, off: 0, lineX: x, jump: null, combo: 0, fac: PACE.low, cleanT: 0,
    lane: null, clean: true, laneIn: 0, laneT: 0, laneStart: 0, runs: [], burst: 0, boostT: 0, chain: 0,
    done: null, marks: [], whoosh: 0, wallT: 0, boosts: gear.boosts, pose: 'straight', tuck: false, called: 0,
    ice: false, powder: false, offBand: false, deep: false, tide: false, walled: false, pads: new Set(),
    trick: null, trickT: 0, trickK: 1,
  };
}

/** The first index in a list sorted by z whose z is at least z. */
export function from(list, z) {
  let lo = 0; let hi = list.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].z < z) lo = m + 1; else hi = m; }
  return lo;
}

export class SkiRules {
  /**
   * o: { map, season, snow, tier (the kid's skis), visTier, found (ids in the book), seed, fixed (the
   * same seed every race), visTakes, len; for checks: auto (the autopilot skis), short (into every
   * open shortcut), clumsy (it hits things), pin (1.5 or 2: the factor held there) }
   */
  constructor(o = {}) {
    this.o = o; this.seed = o.seed ?? 1; this.map = o.map || 'bg-meadow';
    this.F = HILL_F; this.LOOK = LOOK * this.F; // the hill's own factor: its look-aheads and spacings
    this.t = 0; this.races = 0;
    this.reset(this.seed);
  }

  /** The slope for this race (skirace.js adds the day to the seed). */
  slopeFor(seed) {
    const o = this.o;
    return makeSlope({ map: this.map, season: o.season, snow: o.snow, tier: o.tier, found: o.found, seed, visTakes: o.visTakes, F: this.F, len: o.len });
  }

  reset(seed = this.seed) {
    this.seed = seed;
    this.S = this.slopeFor(seed);
    const S = this.S;
    this.kid = rider('kid', this.o.tier || 1, S.center(0) + 14);
    this.vis = rider('vis', this.o.visTier || 1, S.center(0) - 14);
    this.kid.place = this.kid.mp = S.aAt(this.kid.x, 0); // the kid steers by its place; the visitor and the autopilot by a world x
    this.kid.fac = this.vis.fac = this.o.pin || PACE.low; this.topAt = null; this.hits = 0; this.tricks = 0; this.upAt = -9; this.moves = [];
    this.phase = 'ready'; this.raceT = 0; this.startT = 0; this.countAt = 0; this.overAt = 0; this.finishAt = 0;
    this.touch = null; this.keys = { L: false, R: false, D: false, on: false };
    this.camA = S.aAt(this.kid.x - 6, 0); this.camX = this.kid.x - 6; this.result = null; this.pops = []; this.fx = []; this.log = []; this.path = [];
    this.passed = new Map();
    // the map chaser (skichase.js): js/skirace.js rolls it for a race; the rules alone only when asked (o.chase true)
    this.chase = null; this.ch = null; this.penalty = 0; this.chasedT = 0;
    // the chaser's rule (chasers.js; o.chaseRule: { clock, hit, escape } for the stage page's switch)
    this.rule = { clock: SKI_CHASE_CLOCK, hit: SKI_HIT_SECS, escape: SKI_ESCAPE_SECS, ...this.o.chaseRule };
    this.chaseAt = this.o.chase === true ? chaseZ(String(seed), S.len, true, S) : null;
    this.races += 1;
  }

  // ---------- input ----------
  /** A finger put down: it holds the place it finds (nothing changes until it moves). */
  tap() {
    if (this.phase === 'ready') { this.phase = 'count'; this.countAt = this.t; this.touch = {}; return; } // (the finger that starts the race steers it)
    if (this.phase === 'over') { if (this.t - this.overAt > 1.2) this.again(); return; }
    this.touch = {};
  }

  /** The finger moved dx (and dy) CSS pixels: the place moves with it, step by step (no anchor); off a kicker, a flick is a trick. */
  slide(dx, dy = 0) {
    if (!this.touch || (!dx && !dy) || this.phase === 'over') return;
    const k = this.kid;
    const flying = this.phase === 'play' && k.air > 0 && k.jump && !k.lane && !k.done;
    if (this.phase === 'play' && !k.done) this.flick(k, dx, dy, flying);
    if (dx && !flying) this.shift(k, dx * GAIN);
  }

  // ---------- jump tricks ----------
  /** The finger's last moves (CSS px): a flick is FLICK.px within FLICK.secs. */
  flick(p, dx, dy, flying) {
    const now = this.t;
    const m = (this.moves || (this.moves = [])); m.push({ t: now, dx, dy });
    while (m.length && now - m[0].t > FLICK.secs) m.shift();
    const sx = m.reduce((a, q) => a + q.dx, 0); const sy = m.reduce((a, q) => a + q.dy, 0);
    const up = -sy >= FLICK.px && -sy > Math.abs(sx);
    const side = Math.abs(sx) >= FLICK.px && Math.abs(sx) >= Math.abs(sy);
    if (!up && !side) return;
    m.length = 0;
    if (!flying) { if (up) this.upAt = now; return; } // (before the lip: an up-flick waits for the launch)
    this.startTrick(p, up ? 'flip' : 'spin', sx < 0 ? -1 : 1);
  }

  /** A trick off this kicker, if there is still time (the first half of the air), at a speed that fits the air left. */
  startTrick(p, kind, dir = 1) {
    if (p.trick || p.air <= 0 || !p.jump || p.lane) return;
    if (p.airMax - p.air > p.airMax / 2) return;
    if (kind === 'flip' && p.airMax < FLIP_AIR) kind = 'spin';
    const T = TRICKS[kind];
    p.trick = { kind, dir, u: 0, dur: Math.max(0.12, Math.min(T.dur, p.air - 0.03)) };
    this.note(p, 'trick', kind);
  }

  stepTrick(p, dt) {
    const tr = p.trick; if (!tr) return;
    tr.u = Math.min(1, tr.u + dt / tr.dur);
  }

  /** Touching down: a trick done is a short boost. */
  landTrick(p) {
    const tr = p.trick; if (!tr) return;
    p.trick = null;
    const T = TRICKS[tr.kind];
    p.trickK = T.k; p.trickT = T.t; p.v *= T.k;
    this.tricks = (this.tricks || 0) + 1;
    if (p.who === 'kid') { this.pop(`${T.word} Boost!`, p, '#ffd43b', true); this.note(p, 'trick landed', tr.kind); this.sound = 'catch'; }
  }

  /** Moves a rider's place by d px on the hill at its depth (in a chute: its offset from the chute's line). */
  shift(p, d) {
    const S = this.S;
    if (p.lane) { const m = (p.lane.launch && p.air > 0 ? p.lane.launch.land.hw + 4 : p.lane.hw) + 3; p.off = clamp(p.off + d, -m, m); return; }
    const lim = S.limit(p.z);
    const a = S.aAt(S.xAt(p.place, p.z) + d, p.z);
    p.place = clamp(a, -lim, lim);
    p.pin = Math.abs(a) >= lim ? Math.sign(a) : 0; // pushed to the limit: it stays there as the deep snow breathes
  }

  up() { this.touch = null; }

  /** A new race: a new slope, unless asked for one seed. */
  again() { this.reset(this.o.fixed ? this.seed : this.seed + 1); }

  key(code, down) {
    const k = this.keys;
    if (code === 'ArrowLeft') k.L = down; else if (code === 'ArrowRight') k.R = down; else if (code === 'ArrowDown') k.D = down;
    else if ((code === 'ArrowUp' || code === 'KeyB') && down) this.press();
    else if ((code === 'Space' || code === 'Enter') && down && this.phase !== 'play') this.tap(0);
    if (down && /Arrow/.test(code)) { k.on = true; if (this.phase === 'ready' || (this.phase === 'over' && this.t - this.overAt > 1.2)) { this.tap(0); this.touch = null; } }
  }

  /** Re-points a rider's line (after a crash): its world aim, and its place. */
  aimAt(p, x) {
    p.aim = x;
    if (p.lane) p.off = x - p.lane.line(p.z);
    else { p.place = clamp(this.S.aAt(x, p.z), -this.S.limit(p.z), this.S.limit(p.z)); p.pin = 0; p.mp = p.place; p.mpv = 0; }
  }

  /** Steering by a place: its line's x here (line), the line's direction here (dir), and its x LOOK ahead (aim). */
  lineCtl(p, touching) {
    const S = this.S; const s = p.lane;
    const pl = S.slip && p.who === 'kid' ? p.mp : p.place;
    const at = s ? (zz) => s.line(clamp(zz, s.z0, s.z1)) + p.off : (zz) => S.xAt(pl, zz);
    const line = at(p.z);
    p.lineX = line;
    return { touching, aim: at(p.z + this.LOOK), line, dir: Math.atan((at(p.z + 3) - at(p.z - 3)) / 6) };
  }

  press() {
    const k = this.kid;
    if (this.phase !== 'play' || !(k.boosts > 0) || k.done) return;
    k.boosts -= 1; k.boostT = 1.5; k.v *= 1.12;
    this.pop('Boost!', k, '#74c0fc', true); this.note(k, 'boost'); this.sound = 'kick';
  }

  pop(text, p, color, big) {
    if (big) this.pops = this.pops.filter((q) => q.who !== p.who); // a big word replaces the words still over the same head
    this.pops.push({ text, who: p.who, at: this.t, color, big });
  }
  note(p, what, kind = '') { if (p.who === 'kid') this.log.push({ t: Math.round(this.raceT * 100) / 100, z: Math.round(p.z), x: Math.round(p.x), what, kind }); }

  // ---------- the clock ----------
  /** Whether "Go" may come (skirace.js waits for the painting). */
  ready() { return true; }

  step(dt) {
    const S = this.S;
    this.t += dt;
    if (this.phase === 'count') {
      if (this.t - this.countAt >= 2.4 && this.ready()) { this.phase = 'play'; this.startT = this.t; this.sound = 'catch'; }
    } else if (this.phase === 'play' || this.phase === 'finish') {
      this.raceT = this.t - this.startT;
      this.paceStep(dt);
      this.ride(this.kid, dt, this.o.auto ? this.auto(this.kid) : this.kidControl(dt));
      this.ride(this.vis, dt, this.think(this.vis));
      if (this.phase === 'play') chaseStep(this, dt);
      if (this.phase === 'play' && this.kid.done) { this.phase = 'finish'; this.finishAt = this.t; }
      if (this.phase === 'finish' && (this.vis.done || this.t - this.finishAt > 2.5)) this.end();
      if (this.path.length === 0 || this.kid.z - this.path[this.path.length - 1].z >= 4) this.path.push({ t: this.raceT, z: this.kid.z, x: this.kid.x, v: this.kid.v });
    }
    // the camera follows the piste exactly, and only the buddy's own moves across it softly
    this.camA = lerp(this.camA, S.aAt(this.kid.x, this.kid.z), 1 - Math.exp(-dt * (this.phase === 'ready' ? 20 : 4)));
    this.camX = S.xAt(this.camA, this.kid.z);
    const fall = 60 * S.grav; // (low gravity: the snow and the dust drift down slowly)
    for (const f of this.fx) { f.life -= dt; f.z += f.vz * dt; f.x += f.vx * dt; f.y = Math.max(0, f.y + f.vy * dt); f.vy -= fall * dt; }
    this.fx = this.fx.filter((f) => f.life > 0);
    this.pops = this.pops.filter((p) => this.t - p.at < 1.2);
  }

  /** The clean-skiing clock and the speed factors (the kid's, and the visitor's that follows it). */
  paceStep(dt) {
    const k = this.kid;
    if (!k.done) k.cleanT += dt; // (in the air and in a chute too)
    if (this.o.pin) k.fac = this.o.pin; // (held there, for checks)
    else if (chased(this) && k.spin <= 0 && !k.done) { k.fac = PACE.top; k.cleanT = Math.max(k.cleanT, PACE.clean); this.topAt ??= this.t; } // (chased: 2x at once)
    else if (!k.done && k.cleanT >= PACE.clean) {
      if (this.topAt == null) { this.topAt = this.t; this.pop('Top speed!', k, '#ffd43b', true); this.note(k, 'top speed'); }
      k.fac = Math.min(PACE.top, k.fac + ((PACE.top - PACE.low) * dt) / PACE.rise);
    }
    this.vis.fac = lerp(this.vis.fac, k.fac, 1 - Math.exp(-dt / (k.fac < this.vis.fac ? PACE.down : PACE.up)));
  }

  /** The race clock for the kid: the time so far, what the chaser added (or took off) and the time the chase saved. */
  kidTime() { return this.kid.done || Math.max(0, this.raceT + this.penalty - this.chaseSaved()); }
  /** What the chase took off the kid's clock so far: the rule's share of each second chased. */
  chaseSaved() { return this.rule.clock * this.chasedT; }

  /** The kid was hit (a spin or a bump): back to the low factor at once, and the clock to zero. */
  hit(p) {
    if (p !== this.kid) return;
    p.cleanT = 0; this.topAt = null; this.hits += 1;
    if (!this.o.pin) p.fac = PACE.low;
  }

  kidControl(dt) {
    const k = this.keys; const p = this.kid; const S = this.S;
    let touching = !!this.touch;
    if (k.on && !this.touch) { // the arrow keys move the place while held; nothing held holds it (a tuck); down a snowplough
      const dir = (k.R ? 1 : 0) - (k.L ? 1 : 0);
      if (dir) this.shift(p, dir * KEY_RATE * dt * (p.lane ? 30 : Math.abs(p.place) < 1 ? S.pw(p.z) : S.dw(p.z)));
      touching = !k.D;
    }
    if (!p.lane) {
      // a current or a wind moves the place (a still finger drifts; nudge back), stopped by the limit
      if (S.drift && p.air <= 0 && p.spin <= 0 && p.safe <= 0) p.place += this.current(p) * dt / (Math.abs(p.place) < 1 ? S.pw(p.z) : S.dw(p.z));
      // (and a gravity well within reach pulls it toward the well)
      if (S.wells.length) { const w = this.wellPull(p); if (w) p.place += w * dt / (Math.abs(p.place) < 1 ? S.pw(p.z) : S.dw(p.z)); }
      const lim = S.limit(p.z);
      p.place = p.pin ? p.pin * lim : clamp(p.place, -lim, lim);
      // Mudslide Gully's mud: the line the buddy carves along follows the finger's place late and swings
      // a little past it before it settles (a still finger: on its place, as on snow)
      if (S.slip && p.air <= 0) {
        p.mpv += (MUD.om * MUD.om * (p.place - p.mp) - 2 * MUD.damp * MUD.om * p.mpv) * dt; p.mp += p.mpv * dt;
        if (Math.abs(p.mp) > lim) { p.mp = Math.sign(p.mp) * lim; p.mpv = 0; }
      } else if (!S.slip || p.air > 0) { p.mp = p.place; p.mpv = 0; }
    }
    return this.lineCtl(p, touching);
  }

  /**
   * Golden Comet Trail: the pull across the hill toward a gravity well a rider is within reach of (px a
   * second, strongest near the well, nothing at the rim of its reach; 0 outside every reach, in a chute,
   * in a spin, in the air: a flight is never bent off its clear landing).
   */
  wellPull(p) {
    if (p.lane || p.spin > 0 || p.air > 0) return 0;
    for (const w of this.S.wells) {
      const dz = (p.z - w.z) / w.rz; if (dz <= -1 || dz >= 1) continue;
      const e = Math.hypot(dz, (w.x - p.x) / w.rx); if (e >= 1) continue;
      return Math.sign(w.x - p.x) * WELL.pull * (1 - e) * Math.min(1, Math.abs(w.x - p.x) / 4);
    }
    return 0;
  }

  /** The map's current or wind across the slope (px a second): it turns every 600 px (x F). */
  current(p) { return (Math.floor(p.z / (600 * this.F)) % 2 ? 1 : -1) * this.S.drift; }

  /**
   * A rider whose finger holds still for secs, its line at place line (skichase.js asks, before a tell:
   * the lane follows where the buddy heads for a moment). Its steering played forward on its own, the
   * current and a well moving a still finger's place as they do: where it heads then (a place across the
   * piste, lead s ahead) and how far either way of its line it swings meanwhile (world px). With lean
   * ({lane, s, out, until}): after secs the finger moves out to side s of the lane at place lane, out px
   * from its middle, and the answer has how far out of the lane's middle the rider is at until s (gap).
   * each(q): called after each step while the finger holds still, with where the rider is then (x, z, head).
   */
  holdStill(p, line, secs, lead, lean = null, each = null) {
    const S = this.S; const dt = 1 / 60;
    let turn = TURN * p.gear.turn * (0.6 + 0.4 * S.grip) * S.turn; if (p.ice) turn *= 0.45;
    const q = { x: p.x, z: p.z, head: p.head, lane: null, spin: 0, air: 0 }; let pl = line; let lo = 0; let hi = 0; let a = null;
    const end = lean ? lean.until : secs;
    for (let t = 0; t < end - 1e-9; t += dt) {
      if (t >= secs - 1e-9 && a == null) a = clamp(S.aAt(q.x + Math.sin(q.head) * p.v * lead, q.z + p.v * lead), -1, 1);
      if (p.air <= t) {
        const lim = S.limit(q.z);
        if (t < secs) {
          if (S.drift) pl += (this.current(q) * dt) / (Math.abs(pl) < 1 ? S.pw(q.z) : S.dw(q.z));
          if (S.wells.length) pl += (this.wellPull(q) * dt) / (Math.abs(pl) < 1 ? S.pw(q.z) : S.dw(q.z));
          pl = clamp(pl, -lim, lim);
        } else pl = clamp(S.aAt(S.xAt(lean.lane, q.z) + lean.s * lean.out, q.z), -lim, lim);
        const at = (zz) => S.xAt(pl, zz);
        const want = clamp(Math.atan((at(q.z + 3) - at(q.z - 3)) / 6) + Math.atan((at(q.z) - q.x) / this.LOOK), -MAX_HEAD, MAX_HEAD);
        q.head += clamp(want - q.head, -turn * dt, turn * dt);
      }
      q.z += p.v * Math.cos(q.head) * dt; q.x += p.v * Math.sin(q.head) * dt;
      if (t < secs) { const d = q.x - S.xAt(line, q.z); lo = Math.min(lo, d); hi = Math.max(hi, d); each?.(q); }
    }
    a ??= clamp(S.aAt(q.x + Math.sin(q.head) * p.v * lead, q.z + p.v * lead), -1, 1);
    return { a, lo, hi, gap: lean ? lean.s * (q.x - S.xAt(lean.lane, q.z)) : 0 };
  }

  /** Where a rider in a chute aims: along its line (the ride's own line), to the jump's clearing in the air. */
  laneAim(s, p, zz) {
    const L = s.launch;
    if (L && (p.air > 0 || p.z > L.z - 2)) return p.z < L.land.z + 10 ? L.land.x : s.line(zz);
    return s.kind === 'ride' ? this.S.rideLine(s, zz) : s.line(zz);
  }

  /** The visitor's line: down the piste, round what is in the way, through gates, into the shortcut it knows. */
  think(p) {
    const S = this.S;
    const F = this.F; const ahead = p.z + 34 * F;
    let aim = S.band ? S.snowAt(ahead) : S.center(ahead) + (S.pw(ahead) - 30) * 0.45 * Math.sin(ahead / (310 * F) + 1);
    const sec = S.sections.find((s) => s.vis && ahead > s.z0 - 80 * F && p.z < s.z1);
    if (sec || p.lane) { const s = p.lane || sec; aim = this.laneAim(s, p, Math.max(ahead, s.gate)); }
    if (sec && !p.called && p.z > sec.z0 - 160 * F) p.called = sec.i + 1; // (its "!" is drawn over its head)
    if (!sec && !p.lane) {
      const g = S.gates.find((q) => q.z > p.z + 10 * F && q.z < p.z + 70 * F);
      if (g) aim = lerp(aim, g.x, 0.7);
      for (let i = from(S.things, p.z), h; (h = S.things[i]) && h.z < p.z + 50 * F; i += 1) {
        if (h.r == null || h.lane != null) continue;
        const need = h.r + (h.hw || 0) + 8;
        if (Math.abs(h.x - aim) < need) aim = h.x + (aim >= h.x ? 1 : -1) * (need + 1);
      }
      aim += Math.sin(this.t * 1.3 + 2) * 2.5; // nobody skis a perfect line
      const c = S.center(ahead); const w = S.pw(ahead) - 6;
      aim = this.twistAim(p, clamp(aim, c - w, c + w));
    }
    return { touching: true, aim, ai: true };
  }

  /** The autopilot (checks): through gates and over kickers, round what is in the way, into every open shortcut when short. */
  auto(p) {
    const S = this.S; const z = p.z; const F = this.F;
    const s = p.lane || (this.o.short && S.sections.find((q) => q.gate > z - 2 && q.gate - z < 230 * F));
    if (s) {
      const zz = Math.max(z + 16 * F, s.gate);
      let aim = this.laneAim(s, p, zz);
      if (p.lane && s.gully) aim = s.line(z + 10 * F);
      if (!p.lane) {
        // (along the trees' edge to its mouth, round a bend, not across the bend's trees: the next chute on
        // the same side can begin soon after the last one ends)
        const za = z + 40 * F;
        if (za < s.gate) { const m = S.edge(za) - 12; aim = clamp(aim, S.center(za) - m, S.center(za) + m); }
        aim = this.dodge(p, aim, Math.min(s.gate, z + 90 * F), 6);
      }
      return { touching: true, aim };
    }
    if (this.o.clumsy && p.cleanT > CLUMSY.after[this.hits % CLUMSY.after.length]) {
      for (let i = from(S.things, z), h; (h = S.things[i]) && h.z < z + 110 * F; i += 1) {
        if (h.r != null && h.lane == null && !h.fly && Math.abs(h.x - p.x) < 2 + 0.5 * (h.z - z)) return { touching: true, aim: h.x };
      }
    }
    const g = S.gates.find((q) => q.z > z + 6 * F && q.z < z + 150 * F);
    // the next kicker it can still reach (up to its lip): it goes for it, before a gate
    const k = S.kickers.find((q) => q.z > z && q.z < z + 160 * F);
    const take = k && Math.abs(p.x - k.x) < k.hw - 4 + 0.55 * (k.z - z);
    // (Rainbow Slide: the next pad it can still reach, unless it goes for a kicker)
    const pd = !take && S.pads.find((q) => q.z > z + 4 && q.z < z + 140 * F && Math.abs(p.x - q.x) < q.hw - 3 + 0.5 * (q.z - z));
    let aim = take ? k.x : pd ? pd.x : g ? g.x : lerp(p.x, S.band ? S.snowAt(z + 60 * F) : S.center(z + 70 * F), S.band ? 0.6 : 0.25);
    // going for a kicker: what lies under its flight is flown over
    const zone = take ? S.zones.find((q) => q.lips.includes(k.z)) : null;
    aim = this.dodge(p, aim, z + 95 * F, this.o.clumsy ? CLUMSY.pad : 9, zone);
    // round the deep powder
    for (const q of S.patches) {
      if (q.kind !== 'powder' || q.z + q.rz < z || q.z - q.rz > z + 90 * F) continue;
      if (Math.abs(aim - q.x) < q.rx + 6) aim = q.x + (aim >= q.x ? 1 : -1) * (q.rx + 8);
    }
    const c = S.center(z + 40 * F); const w = S.pw(z + 40 * F) - 8;
    return { touching: true, aim: chaseAim(this, p, this.twistAim(p, clamp(aim, c - w, c + w), take ? k : null)) };
  }

  dodge(p, aim, z1, pad, zone = null) {
    const S = this.S;
    for (let pass = 0; pass < 4; pass += 1) {
      let moved = false;
      for (let i = from(S.things, p.z + 1), h; (h = S.things[i]) && h.z < z1; i += 1) {
        if (h.r == null || (h.lane != null && !p.lane)) continue;
        if (zone && h.fly && h.z > zone.z0 && h.z < zone.z1) continue; // flown over
        const need = h.r + (h.hw || 0) + pad;
        if (Math.abs(aim - h.x) < need) {
          const a = h.x - need - 1; const b = h.x + need + 1;
          const c = S.center(h.z); const w = S.pw(h.z) - 6;
          const okA = a > c - w; const okB = b < c + w;
          aim = okA && (!okB || Math.abs(a - p.x) < Math.abs(b - p.x)) ? a : b;
          moved = true;
        }
      }
      if (!moved) break;
    }
    return aim;
  }

  // ---------- one rider ----------
  /** How much the visitor speeds up when behind and eases off when ahead. */
  band() { return clamp(1 + (this.kid.z - this.vis.z) / (120 * this.F), 0.6, 1.3); }

  ride(p, dt, ctl) {
    const S = this.S;
    if (p.done) { p.v = lerp(p.v, 0, 1 - Math.exp(-dt * 2)); p.z += p.v * dt; p.pose = 'straight'; return; }
    const g = p.gear;
    p.safe = Math.max(0, p.safe - dt); p.wallT = Math.max(0, p.wallT - dt);
    p.boostT = Math.max(0, p.boostT - dt); p.burst = Math.max(0, p.burst - dt); p.trickT = Math.max(0, p.trickT - dt); p.whoosh = Math.max(0, p.whoosh - dt);
    const c = S.center(p.z); const pw = S.pw(p.z); const dw = S.dw(p.z);
    const lane = p.lane;
    // where it is: on ice, in powder, off the snow band
    p.ice = false; p.powder = false;
    if (!lane && p.air <= 0) for (const q of S.patches) {
      if (q.kind === 'shadow' || Math.abs(q.z - p.z) > q.rz) continue;
      const e = ((q.z - p.z) / q.rz) ** 2 + ((q.x - p.x) / q.rx) ** 2;
      if (e < 1) { if (q.kind === 'ice') p.ice = true; else p.powder = true; }
    }
    // steering
    let wantHead = 0;
    if (p.spin > 0) p.spin -= dt;
    else if (p.air <= 0) {
      // along its place's line: heading the way the line goes, and closing any gap to it over LOOK (a
      // pure "aim LOOK ahead" would cut the corners of the bends by several px); a finger lifted keeps it
      if (ctl.line != null) wantHead = clamp(ctl.dir + Math.atan((ctl.line - p.x) / this.LOOK), -MAX_HEAD, MAX_HEAD);
      else if (ctl.touching) wantHead = clamp(Math.atan2(ctl.aim - p.x, this.LOOK), -MAX_HEAD, MAX_HEAD);
      // fingers off in the deep snow: the buddy turns back toward the piste by itself
      else if (!lane && Math.abs(p.x - c) > pw) wantHead = clamp(Math.atan2(c - p.x, 60 * this.F), -MAX_HEAD * 0.6, MAX_HEAD * 0.6);
      let turn = TURN * g.turn * (0.6 + 0.4 * S.grip) * S.turn; // (the glacier's ice turns a little slower)
      if (lane?.kind === 'ice' || p.ice) turn *= 0.45;
      p.head += clamp(wantHead - p.head, -turn * dt, turn * dt);
    } else if (lane?.launch) {
      // over the trees: the finger still steers, a little
      const tx = ctl.line ?? ctl.aim;
      p.x += clamp(tx - p.x, -AIR_STEER * dt, AIR_STEER * dt);
    }
    // the tuck and the turning's cost: against the direction of the buddy's own line (straight down for a world aim)
    const ref = ctl.dir ?? 0;
    const tuck = ctl.touching && Math.abs((ctl.line ?? ctl.aim) - p.x) < 2.5 && Math.abs(p.head - ref) < 0.12;
    // how fast it wants to go
    let vt = S.pace * p.fac * g.speed; // the hill's pace x the speed factor (the visitor's follows the kid's)
    if (p.spin > 0) vt *= 0.5;
    else if (ctl.ai) vt *= (this.o.skill ?? S.skill) * this.band() * Math.sqrt(this.kid.gear.speed / g.speed) * (1 - 0.15 * Math.abs(Math.sin(p.head)));
    else if (!ctl.touching) vt *= 0.55; // snowplough
    else if (tuck) vt *= 1;
    else vt *= 0.9 - 0.3 * Math.abs(Math.sin(p.head - ref));
    vt *= 1 + Math.min(0.12, 0.03 * p.chain);
    if (p.boostT > 0) vt *= 1.35;
    if (p.burst > 0) vt *= 1.3;
    else if (p.trickT > 0) vt *= p.trickK;
    if (p.whoosh > 0) vt *= 1.06;
    if (p.ice) vt *= 1.3; // a burst on the ice, with less grip
    if (p.powder) vt *= 0.85;
    // off the piste: deep snow, then the trees
    const off = lane ? 0 : Math.max(0, Math.abs(p.x - c) - pw);
    p.deep = off > 0 && p.air <= 0;
    if (p.deep) vt *= S.snow === 'slushy' ? 0.7 : 0.8;
    // the tide's wet strip (Sunset Dunes): firm wet sand, the fast line (faster than the snow band)
    p.tide = !!S.tide && !lane && !p.deep && p.air <= 0 && Math.abs(p.x - S.tide.at(p.z)) < S.tide.hw;
    if (p.tide) vt *= S.tide.speed;
    // outside winter: off the snow band, the map's own ground is slower
    p.offBand = S.band && !lane && !p.deep && !p.tide && p.air <= 0 && Math.abs(p.x - S.snowAt(p.z)) > S.bandHw;
    if (p.offBand) vt *= 0.72;
    if (lane) {
      if (lane.kind === 'ride') {
        const inLane = Math.abs(p.x - S.rideLine(lane, p.z)) < 3.5;
        vt *= inLane ? SPEEDS.ride : 1.15;
        p.laneT += dt; if (inLane) p.laneIn += dt;
      } else vt *= SPEEDS[lane.kind];
    }
    const k = 1 - Math.exp(-dt * 1.1 * (0.5 + 0.5 * S.grip));
    p.v = lerp(p.v, vt, p.air > 0 ? 0 : k);
    // moving
    const pz = p.z;
    p.z += p.v * Math.cos(p.head) * dt;
    p.x += p.v * Math.sin(p.head) * dt;
    // (on the mud: how far behind its finger's place the buddy's line is sliding, px)
    const slide = S.slip && p.who === 'kid' && !lane ? S.xAt(p.mp, p.z) - S.xAt(p.place, p.z) : 0;
    // the current pushes riders steering by a world x (the kid's place drifts instead: kidControl)
    if (S.drift && ctl.line == null && !lane && p.air <= 0 && p.spin <= 0 && p.safe <= 0) p.x += this.current(p) * dt;
    if (S.wells.length && ctl.line == null) p.x += this.wellPull(p) * dt; // (and the wells pull it)
    // up a ramp, then in the air (lift: how high the skis are; ground: how high what is under them)
    p.ground = 0;
    if (p.air > 0) {
      p.air -= dt; this.stepTrick(p, dt);
      const u = 1 - Math.max(0, p.air) / p.airMax;
      p.lift = (p.lift0 || 0) * (1 - u) + Math.sin(Math.PI * u) * (p.jump?.rise || 12);
      if (p.air <= 0) { p.air = 0; p.lift = 0; this.land(p); }
    } else {
      p.lift = 0;
      const L = lane?.launch;
      if (L && p.z >= L.z - L.len && p.z < L.z && Math.abs(p.x - lane.line(p.z)) < L.hw) p.ground = p.lift = (L.h * (p.z - (L.z - L.len))) / L.len;
      else for (const kk of S.kickers) if (p.z >= kk.z - kk.len && p.z < kk.z && Math.abs(p.x - kk.x) < kk.hw) { p.ground = p.lift = (kk.h * (p.z - (kk.z - kk.len))) / kk.len; break; }
    }
    this.twist(p, pz);
    p.tuck = tuck && p.spin <= 0;
    // (sliding on the mud, it leans the way it slides: a longer lean)
    const lean = slide ? p.head + clamp(-slide / 20, -0.3, 0.3) * (Math.abs(p.mpv) > 0.05 ? 1 : 0) : p.head;
    p.pose = p.spin > 0 ? (Math.floor(this.t * 14) % 2 ? 'spinB' : 'spinA') : p.air > 0 ? 'air' : !ctl.touching ? 'plough' : tuck && Math.abs(slide) < 6 ? 'tuck' : lean < -0.15 ? 'left' : lean > 0.15 ? 'right' : 'straight';
    if (p.trick) p.pose = trickPose(p.trick);
    if (p === this.kid && this.chase?.phase === 'appear' && p.spin <= 0 && p.air <= 0) p.pose = 'scared'; // (the fright: it looks back, its scared face)
    this.lanes(p, pz);
    if (p.air <= 0 && p.spin <= 0) this.bumps(p, pz, off, dw);
    this.gatesFor(p, pz);
    // spray from the ski tails on hard turns and braking, and in the powder
    const sliding = S.slip && Math.abs(p.mpv) * S.pw(p.z) > 30;
    const hard = Math.abs(wantHead - p.head) > 0.25 || (!ctl.touching && p.v > 40 * this.F) || (p.powder && p.v > 50 * this.F) || sliding;
    // (light: one fleck most frames, white and a shade of blue so that it shows on the snow; on the mud,
    // mud flung from the skis, more of it while sliding)
    if (p.air <= 0 && p.spin <= 0 && hard && Math.random() < (sliding ? 0.95 : 0.7)) {
      const side = sliding ? (p.mpv > 0 ? -1 : 1) : p.head >= 0 ? -1 : 1; const shade = Math.random() < 0.5;
      // (low gravity: the spray hangs longer; off the snow it is the ground's own dust)
      const dusty = S.grav < 1 && p.offBand; const g = S.hill.pal.ground;
      this.fx.push({ z: p.z - 2, x: p.x + side * 5, y: 1, vz: p.v * 0.4, vx: side * (14 + Math.random() * 24), vy: 18 + Math.random() * 20, life: S.grav < 1 ? 0.6 : 0.35, color: S.slip ? (shade ? '#5c3a1e' : '#9a6a3a') : dusty ? (shade ? g[2] : '#eef0f8') : shade ? '#b9cde6' : '#ffffff' });
    }
    // marks in the snow; better skis leave a spray or a trail of gold
    const mk = 2 * this.F;
    if (p.air <= 0 && Math.floor(p.z / mk) !== Math.floor(pz / mk)) {
      p.marks.push(S.slip ? { z: p.z, x: p.x, s: slide } : { z: p.z, x: p.x });
      if (p.marks.length > 700) p.marks.shift();
      if (g.trail !== 'plain' && p.spin <= 0 && Math.random() < 0.35) {
        const gold = g.trail === 'gold';
        this.fx.push({ z: p.z - 3, x: p.x + (Math.random() - 0.5) * 8, y: 1, vz: p.v * 0.5, vx: (Math.random() - 0.5) * 12, vy: 10 + Math.random() * 14, life: 0.45, color: gold ? (Math.random() < 0.5 ? '#ffd43b' : '#fff3bf') : '#a5d8ff' });
      }
    }
    if (p.z >= S.len && !p.done) {
      if (p === this.kid) chaseFinish(this); // (a chaser still behind at the line gives up: it counts as getting away)
      p.done = Math.max(0.1, this.raceT + (p === this.kid ? this.penalty - this.chaseSaved() : 0)); this.note(p, 'finish'); this.finished(p);
    }
  }

  /** A rider crossed the line (skirace.js: a sound). */
  finished() {}

  /**
   * The map's own twist where it is something to meet: an alley's walls (a rider is kept between
   * them, sliding along the one it meets: the first touch in an alley slows it once, "Clunk!", like
   * a chute's wall), a crevasse (crossed outside its bridge, on the snow: a tumble, "Whoa!").
   */
  twist(p, pz) {
    const S = this.S; p.walled = false;
    if (p.lane || p.done) return;
    if (S.alleys.length && p.air <= 0) {
      const a = S.alleyAt(p.z);
      if (a) {
        const c = S.center(p.z); const b = S.wallAt(p.z) - ALLEY.body; const d = p.x - c;
        if (Math.abs(d) > b) {
          const side = Math.sign(d); p.x = c + side * b; p.walled = true;
          // along the wall (the funnel's leans in), not into it
          // (just before the walls begin or after they end: the wall's slope where the rider is)
          const w0 = S.wallAt(p.z); const wx = (zz) => { const w = S.wallAt(zz); return S.center(zz) + side * (Number.isFinite(w) ? w : w0); };
          p.head = Math.atan((wx(p.z + 3) - wx(p.z - 3)) / 6);
          if (!a.hit.has(p)) { a.hit.add(p); this.laneBump(p, 'Clunk!'); this.note(p, 'hit', 'wall'); }
        }
      }
    }
    // Cinder Cone's lava: on the ground, a tumble (its crust edge forgives a pixel or two); in the air, safe
    if (S.lava.length && p.air <= 0 && p.safe <= 0) for (const q of S.lava) {
      if (Math.abs(q.z - p.z) > q.rz) continue;
      if (((q.z - p.z) / (q.rz - 2)) ** 2 + ((q.x - p.x) / (q.rx - 1.5)) ** 2 < 1) { this.tumble(p, 'Hot hot!'); this.note(p, 'hit', 'lava'); break; }
    }
    // Rainbow Slide's boost pads: riding over one, a burst, once each ("Zoom!")
    if (S.pads.length && p.air <= 0) for (const q of S.pads) {
      if (Math.abs(q.z - p.z) > q.rz || Math.abs(q.x - p.x) > q.hw || p.pads.has(q.i)) continue;
      p.pads.add(q.i); p.burst = Math.max(p.burst, PAD.burst);
      if (p.who === 'kid') { this.pop('Zoom!', p, '#ffc9e9', true); this.note(p, 'pad'); this.sound = 'kick'; }
    }
    for (const q of S.cracks) {
      if (pz < q.z && p.z >= q.z) {
        const at = S.aAt(p.x, q.z);
        if (p.air <= 0 && p.safe <= 0 && Math.abs(p.x - q.bx) > q.bw && at > q.lo && at < q.hi) { this.tumble(p, 'Whoa!'); this.note(p, 'hit', 'crevasse'); }
        else if (p.who === 'kid' && p.air <= 0 && Math.abs(p.x - q.bx) <= q.bw) this.note(p, 'bridge');
      }
    }
  }

  /** Where the twist wants a rider steering by a world x to aim, ahead of it: over a crack's bridge, between an alley's walls. */
  twistAim(p, aim, take = null) {
    const S = this.S; const F = this.F; const z = p.z;
    // round the lava (unless the vent it is going for flies it over)
    for (const q of S.lava) {
      if (q.z + q.rz < z || q.z - q.rz > z + 80 * F || (take && take.vent != null && q.fly === take.vent)) continue;
      if (Math.abs(aim - q.x) < q.rx + 7) aim = q.x + (aim >= q.x ? 1 : -1) * (q.rx + 8);
    }
    const q = S.cracks.find((c) => c.z > z && c.z < z + 170 * F);
    // (unless its kicker clears this one)
    if (q && !(take && take.crack === q.i)) {
      const at = S.aAt(aim, q.z);
      if (at > q.lo && at < q.hi) aim = lerp(aim, q.bx, clamp(1.4 - (q.z - z) / (120 * F), 0, 1));
    }
    for (const dz of [10 * F, 30 * F, 50 * F]) {
      const w = S.wallAt(z + dz); if (!Number.isFinite(w)) continue;
      const c = S.center(z + dz); const m = w - ALLEY.body - 6;
      aim = clamp(aim, c - m, c + m);
    }
    return aim;
  }

  /** The chutes: going in at the gap, the walls and what is in them, coming out. */
  lanes(p, pz) {
    const S = this.S;
    if (!p.lane) {
      for (const s of S.sections) {
        if (pz < s.gate && p.z >= s.gate && Math.abs(p.x - s.line(s.gate)) <= s.hw + 6) {
          // the place becomes an offset from the chute's line, so that the aimed x does not jump
          const za = p.z + this.LOOK;
          p.off = clamp(S.xAt(p.place, za) - s.line(clamp(za, s.z0, s.z1)), -(s.hw - 2), s.hw - 2);
          p.lane = s; p.clean = true; p.laneIn = 0; p.laneT = 0; p.laneStart = this.raceT;
          if (p.who === 'kid') this.enterLane(p, s);
        }
      }
      return;
    }
    const s = p.lane;
    for (const o of s.posts) {
      if (!o.hit?.has(p) && Math.abs(o.z - p.z) < 3 && Math.abs(o.x - p.x) < 3) { (o.hit ||= new Set()).add(p); this.laneBump(p, 'Bonk!'); }
    }
    // the jump: the ramp throws you over the trees, to the clearing
    const L = s.launch;
    if (L && pz < L.z && p.z >= L.z && p.air <= 0) {
      p.airMax = p.air = Math.max(0.6, (L.land.z - p.z) / Math.max(60, p.v));
      p.lift0 = L.h; p.jump = { rise: L.rise, launch: true }; p.head = 0;
      if (p.who === 'kid') { this.pop('Over the trees!', p, '#ffd43b', true); this.note(p, 'jump', 'launch'); this.sound = 'kick'; }
    }
    const ly = s.line(p.z); const hw = this.laneHw(s, p.z);
    if (p.air <= 0 && p.z < s.z1 - 6 && Math.abs(p.x - ly) > hw) {
      if (s.gully && p.z >= s.gully.z0 && p.z <= s.gully.z1) {
        this.tumble(p, 'Splash!'); p.clean = false; p.x = ly; p.head = 0; p.aim = ly; p.off = 0;
      } else {
        const side = Math.sign(p.x - ly);
        p.x = ly + side * hw; p.head *= -0.3;
        if (!(p.wallT > 0)) { this.laneBump(p, 'Bump!'); p.wallT = 0.6; }
        if (p.aim != null && Math.abs(p.aim - ly) > hw - 1) p.aim = ly + side * (hw - 2);
        if (Math.abs(p.off) > hw - 2) p.off = side * (hw - 2);
      }
    }
    if (p.z >= s.z1) {
      if (s.kind === 'ride' && p.laneT > 0 && p.laneIn / p.laneT < 0.75) p.clean = false;
      if (s.kind === 'tunnel' && p.clean) p.burst = 1.2;
      const secs = Math.round((this.raceT - p.laneStart) * 10) / 10;
      if (p.who === 'kid') { p.runs.push({ id: s.sc.id, clean: p.clean, secs }); this.pop(p.clean ? 'Clean run!' : 'Made it!', p, p.clean ? '#b2f2bb' : '#e9ecef'); this.note(p, 'shortcut out', s.sc.id); }
      p.lane = null;
      // back to a place on the slope, where the chute's line was aimed
      const za = p.z + this.LOOK; p.place = clamp(S.aAt(s.line(s.z1) + p.off, za), -S.limit(za), S.limit(za)); p.pin = 0; p.mp = p.place; p.mpv = 0;
    }
  }

  /** A chute's half width at z: narrow on the log over the gully, wide in the jump's clearing and after it. */
  laneHw(s, z) { return s.launch && z > s.launch.land.z - 20 ? s.launch.land.hw + 4 : this.S.laneHw(s, z); }

  /** The kid went into a shortcut (skirace.js: is it new? a sound). */
  enterLane(p, s) { this.pop(`Shortcut! ${s.sc.name}`, p, '#ffd43b', true); this.note(p, 'shortcut in', s.sc.id); }

  laneBump(p, word) {
    if (p.clean && p.who === 'kid') this.pop(word, p, '#ffa8a8');
    p.clean = false; p.v *= 0.75; this.note(p, 'bump', word); this.hit(p);
    if (p.who === 'kid') this.buzz = 30;
  }

  land(p) {
    const S = this.S; const j = p.jump;
    // the jump shortcut: in the clearing, or down among the trees
    if (p.lane?.launch && j?.launch) {
      const L = p.lane.launch; p.jump = null;
      if (Math.abs(p.x - L.land.x) <= L.land.hw) {
        p.off = clamp(p.x - p.lane.line(p.z), -(L.land.hw), L.land.hw); p.v *= 1.05;
        if (p.who === 'kid') { this.pop('Nice landing!', p, '#b2f2bb'); this.note(p, 'land', 'clearing'); }
      } else {
        p.x = L.land.x + Math.sign(p.x - L.land.x) * (L.land.hw - 2); p.off = clamp(p.x - p.lane.line(p.z), -(L.land.hw), L.land.hw);
        this.tumble(p, 'Timber!'); this.note(p, 'hit', 'jump trees');
      }
      return;
    }
    if (!p.lane) {
      const c = S.center(p.z); const off = Math.abs(p.x - c) - S.pw(p.z) - S.dw(p.z);
      if (off > 4) { const side = Math.sign(p.x - c); p.x = c + side * (S.pw(p.z) + 2); this.tumble(p, 'Crash!'); this.aimAt(p, c + side * (S.pw(p.z) - 6)); return; }
    }
    if (S.float > 1) this.dust(p, 22);
    this.landTrick(p);
    // a clean landing gives a little speed; in a line of kickers each landing adds to the chain, as a gate does
    p.combo = j && j.group != null ? j.n + 1 : 0; p.comboG = j?.group;
    if (j && j.group != null) p.chain += 1;
    // (in a line, only the last landing says so: the next kicker's word comes at once)
    if (p.who === 'kid' && !(j && j.group != null && j.n < j.of - 1)) this.pop('Nice landing!', p, '#b2f2bb');
    if (p.who === 'kid') { this.note(p, 'land', j?.big ? 'big' : j?.group != null ? `line${j.n + 1}` : ''); }
    p.v *= 1.05;
  }

  /** Rocks, stumps, logs, trees, the forest, kickers. */
  bumps(p, pz, off, dw) {
    const S = this.S;
    if (!p.lane && off > dw + 6) {
      // the forest's edge, unless this is a chute's way in
      const gap = S.sections.some((s) => p.z > s.z0 - 50 * this.F && p.z < s.gate + 2 && Math.abs(p.x - s.line(Math.max(p.z, s.z0))) < s.hw + 10);
      const out = S.sections.some((s) => p.z > s.z1 - 4 && p.z < s.z1 + 40 * this.F && Math.abs(p.x - s.line(s.z1)) < s.hw + 14);
      if (!gap && !out) {
        const c = S.center(p.z); const side = Math.sign(p.x - c);
        this.tumble(p, 'Timber!'); this.note(p, 'hit', 'forest');
        p.x = c + side * (S.pw(p.z) + 4); p.head = 0;
        this.aimAt(p, c + side * (S.pw(p.z) - 8));
        return;
      }
    }
    if (p.lane) return;
    for (let i = from(S.things, p.z - 24), h; (h = S.things[i]) && h.z < p.z + 24; i += 1) {
      if (h.r == null || h.lane != null) continue;
      const dx = Math.max(0, Math.abs(h.x - p.x) - (h.hw || 0)); const dz = (h.z - p.z) * 1.2;
      const d = Math.hypot(dx, dz);
      if (d < h.r + HIT) { if (p.safe <= 0) { this.tumble(p, h.role === 'tree' ? 'Timber!' : 'Oops!'); this.note(p, 'hit', h.kind); } }
      else if (d < h.r + NEAR && !h.near?.has(p) && p.z > h.z && p.who === 'kid') {
        (h.near ||= new Set()).add(p); p.whoosh = 0.6; p.v *= 1.05;
        this.pop('Whoosh!', p, '#a5d8ff'); this.note(p, 'whoosh', h.kind); this.sound = 'kick';
      }
    }
    for (const kk of S.kickers) {
      if (pz < kk.z && p.z >= kk.z && Math.abs(p.x - kk.x) < kk.hw) {
        // a double, a triple: this kicker follows the one it last landed from, in the same line
        const n = kk.group != null && p.comboG === kk.group && p.combo === kk.n ? kk.n + 1 : 1;
        p.airMax = p.air = kk.air; p.lift0 = kk.h; p.jump = kk; p.trick = null;
        if (p === this.kid && this.t - (this.upAt ?? -9) <= TRICK_EARLY) { this.upAt = -9; this.startTrick(p, 'flip'); }
        if (S.float > 1) this.dust(p, 12);
        p.head *= 0.25; // the ramp points you down its own line: the flight goes straight
        if (p.who === 'kid' && kk.vent != null) { this.pop('Steam lift!', p, '#e9ecef', true); this.note(p, 'jump', 'vent'); this.sound = 'kick'; }
        else if (p.who === 'kid') { this.pop(kk.big ? 'Big air!' : n === 2 ? 'Double!' : n >= 3 ? 'Triple!' : 'Jump!', p, kk.big || n > 1 ? '#ffd43b' : '#ffffff', kk.big || n > 1); this.note(p, 'jump', kk.big ? 'big' : n > 1 ? `x${n}` : ''); }
      }
    }
  }

  /** Low gravity: a puff of dust (or snow, on the band) kicked up at a take-off or a landing, rising slowly and drifting down. */
  dust(p, n) {
    // (carried on with the skis' speed, it falls behind slowly and hangs in the air: it stays in sight;
    // a light tone and a dark one, so that some of it shows on the snow and some on the dust)
    const S = this.S; const snow = S.full || (S.band && Math.abs(p.x - S.snowAt(p.z)) <= S.bandHw);
    const g = S.hill.pal.ground; const col = snow ? ['#ffffff', g[1]] : ['#eef0f8', g[2]];
    for (let i = 0; i < n; i += 1) this.fx.push({ z: p.z + (Math.random() - 0.5) * 8, x: p.x + (Math.random() - 0.5) * 18, y: 1, vz: p.v * (0.7 + Math.random() * 0.2), vx: (Math.random() - 0.5) * 40, vy: 10 + Math.random() * 18, life: 1.4 + Math.random() * 0.8, color: col[i % 2], k: 1.3 });
  }

  tumble(p, word) {
    if (p.spin > 0) return;
    p.trick = null; p.trickT = 0;
    p.spin = p.gear.recover * (this.S.snow === 'powder' ? 0.8 : 1); p.v *= 0.5; p.safe = p.spin + 0.8; p.chain = 0; p.head = 0; p.combo = 0;
    this.hit(p);
    if (p.lane) p.clean = false;
    if (p.who === 'kid') { this.pop(word, p, '#ffa8a8'); this.buzz = 60; this.sound = 'drop'; }
    const snowy = this.S.full;
    for (let i = 0; i < 10; i += 1) this.fx.push({ z: p.z, x: p.x + (Math.random() - 0.5) * 10, y: 2, vz: p.v * 0.3 + (Math.random() - 0.5) * 30, vx: (Math.random() - 0.5) * 60, vy: 20 + Math.random() * 40, life: 0.5, color: snowy || !p.offBand ? '#ffffff' : '#fff4d6' });
  }

  gatesFor(p, pz) {
    for (const g of this.S.gates) {
      if (pz < g.z && p.z >= g.z) {
        if (Math.abs(p.x - g.x) <= g.hw) {
          p.chain += 1;
          if (p.who === 'kid') { this.passed.set(g.i, this.t); this.pop(p.chain > 1 ? `Gate x${p.chain}` : 'Gate!', p, '#ffe066'); this.note(p, 'gate', String(p.chain)); this.sound = 'kick'; }
        } else if (p.chain) {
          p.chain = 0; this.note(p, 'missed gate');
        } else this.note(p, 'missed gate');
      }
    }
  }

  end() {
    this.phase = 'over'; this.overAt = this.t;
    const kt = this.kid.done || this.raceT;
    const won = !!this.kid.done && (!this.vis.done || this.kid.done <= this.vis.done);
    this.result = { won, time: Math.round(kt * 10) / 10, by: Math.abs((this.vis.done || this.raceT) - kt), runs: this.kid.runs };
  }
}
