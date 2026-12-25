// Treasure hill: the sled game. The kid's buddy and the visitor sled down the kid's map's hill
// (slopes.js), grabbing finds (finds.js) poking out of the snow, sand or mud, and floating over
// the bumps and jumps. Everything found goes in the finds book in the buddy's house.
//
// One button: press anywhere to jump, hold for a higher jump. A run has three parts: a gentle
// top, a middle full of ramps (a ramp can lift you onto the high line, a ledge with better finds
// and more in the way), and a steep finish with the Big Jump: the run's best find floats at the
// top of it, and a timing meter on the way down picks the landing (green: a perfect find).
// Hitting something in the way tumbles you, and your last find bounces out ahead to grab again.
//
// Every hill has its own twist (TWISTS): leaf piles to burst, moats to clear, dunes to pump,
// bubbles to ride, steam vents, vines, a glacier that keeps speeding up, moon craters,
// gumdrop trampolines, shooting stars, goblin rocks that wake up and give you a boost, and open
// barrels to dive into: for BARREL_T seconds nothing in the way can stop you.
//
// A better sled sees more of the hill (it zooms out, like a better fishing rod), a good sled
// pulls finds in from farther and shrugs off the first bump each run, and a super sled can
// jump again in the air, up to the top line. Better sleds find rare things more often.
//
// The game keeps its own clock (step) and draws whole pixels (draw); words go on the sharp HUD
// canvas (drawHud), like the other visitor games.
import { Player, playLook, rng, clamp } from './play.js';
import { CALM } from './rig.js';
import { addPop, needle, zoneAt, drawMeter } from './meter.js';
import { hillFor, hillSpeed, snowOfDay, snowWords, makeGround, SURFACES, hash } from './slopes.js';
import {
  findByKey, findOdds, pickFind, conditionFor, findPoints, sizeFor, sizeClass, findOfDay,
  CONDITIONS, SIZE_CLASSES, RARITY, PITY, fmtSize,
} from './finds.js';
import { findCells } from './findart.js';
import { seasonOf } from './seasons.js';
import { chaserFor, chaserWords, rollChase, Chase, SPEED_UP, SLED_SCORE, DASH } from './chasers.js';
import { chaserPic } from './chaserart.js';
import { FZ } from './fieldart.js';
import { PR } from './pirateart.js';
import { paintHill, paintSlope, drawHill, drawHillProp } from './hillart.js';

const HAPPY = { ...CALM, valence: 0.7, arousal: 0.6 };
const INK = '#1b1430';
const FEET = 7 + 16; // SPRITE_Y + 16, as in play.js

export const RUN_LEN = 7400; // pixels of hill from the top to the finish
export const ACT2 = 1300; // the ramps start
export const ACT3 = 5900; // the steep finish
export const BIG_AT = 6800; // the Big Jump's ramp
export const BASE_SPEED = 95; // pixels a second at the top of a normal hill
// Momentum, like a real sled (Taylor, 2026-11-21): the longer you ride without crashing, the
// faster you go (up to BUILD_GAIN more after BUILD_LEN of clean hill), steep bits speed you up and
// rises slow you down, a crash loses most of it, and you never drop below MIN_SPEED.
export const BUILD_LEN = 2000;
export const BUILD_GAIN = 1.2;
export const MIN_SPEED = 60;
export const MAX_SPEED = 260;
const SLOPE_PULL = 260; // extra push per unit of slope steeper than the hill's usual drop
const AVG_DROP = 0.15; // the hill's usual drop (makeGround's drop)
export const GRAVITY = 380;
export const JUMP_V = 118;
const HOLD_T = 0.3; // holding the button keeps a jump rising for up to this long
const HOLD_G = 0.42; // gravity while it does
export const SLED_ZOOM = [1, 1.15, 1.3]; // a better sled sees more of the hill
export const MAGNET = [6, 11, 11]; // how close a find has to be to grab it (a good sled pulls them in)
export const TUMBLE = 1.1; // seconds
const SPEED_CAP = [0.8, 1.3]; // the hill's speed x the snow kind stays in here
const LEDGE_LIFT = 30; // the high line, above the ground
const TOP_LIFT = 62; // the top line (super sled's double jump)
const STREAK_FINE = 3;
// the map chaser (chasers.js): where on the run it can turn up, and how far behind it runs
export const CHASE_FROM = 1600;
export const CHASE_TO = 3200;
const CHASE_BEHIND = 40;
const CHASE_CLEAR = 6; // a lunge misses a rider this high off the ground (a jump, or up on a ledge)
const CHASE_JUMP = 1.25; // a fright makes for bigger jumps while chased
const CHASE_REACH = 12;
const CHASE_BODY = 22; // how tall it is, for bumping into it // the lunge is this long: from its front reaching the rider to its back passing
const CHASE_MAX_SPEED = 420;
// Jump tricks (Taylor 2026-12-12: "basic tricks like a spin or backflip ... if you land it you get a
// short speed boost"). In the air, a press that STARTS in the air: let go quickly = a 360 spin
// (self-finishing, like the bike's), keep holding = a backflip turning while held (one per press).
// Let go past half and the flip finishes itself; before half it eases back level. Land within
// 45 degrees of level and it counts; a flip caught further round is the normal tumble. A spin never
// crashes: one the ground catches early just snaps round, with no boost.
export const FLIP_RATE = 1.25; // turns a second while held (450 degrees)
export const SPIN_TIME = 0.42; // seconds for a 360 (the bike's)
export const TAP_SPIN = 0.25; // let go before the flip has turned this far: it was a tap, so a spin
const EASE_RATE = 2.5; // turns a second, a flip finishing itself or easing back
const LAND_OK = 0.125; // a flip lands if it is within this much of a whole turn (45 degrees)
export const TRICK_BOOST = { 1: { k: 0.2, t: 1.5 }, 2: { k: 0.3, t: 2 } }; // speed x(1+k), fading over t s (two tricks or more: the 2)
export const TRICK_BUILD = 250; // and momentum, so it still pays at top speed
export const TRICK_POINTS = 10;

// Smugglers' Slide: dive into an open barrel and roll, smashing through whatever is in the way.
export const BARREL_T = 3; // seconds
export const BARREL_SPEED = 1.25;
export const SMASH_POINTS = 5;
// and the coins lying along it: doubloons, and now and then a gold tooth
export const DOUBLOON = 2;
export const GOLD_TOOTH = 25;

/** A landed trick's speed factor now (it fades). */
const boostMul = (R) => (R?.boostT > 0 ? 1 + R.boostK * (R.boostT / R.boostDur) : 1);
const tierOf = (gear) => clamp(gear?.sled || 1, 1, 3);
const lerp = (a, b, k) => a + (b - a) * k;

/** Which twist a hill has (by map id). */
export const TWISTS = {
  'bg-meadow': 'piles', 'bg-castle': 'moats', 'bg-sunset': 'dunes', 'bg-ocean': 'bubbles', 'bg-volcano': 'vents',
  'bg-rainforest': 'vines', 'bg-fjord': 'glide', 'bg-west': 'tumbleweeds', 'bg-zion': 'goblins', 'bg-space': 'craters', 'bg-rainbow': 'gumdrops', 'bg-galaxy': 'stars',
  'bg-keys': 'hammocks', 'bg-pirate': 'barrels',
};
/** What the hill's twist says at the start. */
export const TWIST_TIPS = {
  piles: 'Ride through the piles: something is hiding inside!',
  moats: 'Jump the moats, and look for treasure up on the walls!',
  dunes: 'Land going downhill for a whoosh of speed!',
  bubbles: 'Hold the button in a bubble stream to float up!',
  vents: 'Ride over a steam vent as it puffs for a giant launch!',
  vines: 'Jump into a vine to swing over the gully!',
  glide: 'The glacier gets faster and faster. Watch for cracks!',
  tumbleweeds: 'Tumbleweeds blow up the dunes. Bounce off them!',
  goblins: 'Goblin rocks! Bounce on their hats. They HATE that.',
  craters: 'Moon jumps are floaty. Little taps go a long way!',
  gumdrops: 'Bounce on the gumdrops! Keep bouncing for a streak!',
  stars: 'Catch the shooting stars while you are in the air!',
  hammocks: 'Land in a hammock and it flings you sky high!',
  barrels: 'Dive into a barrel and smash through everything!',
};

/**
 * opts: { W, H, kid, visitor: { buddy, name, gear }, best, seed, map: background id, day,
 *   season (default: the day's), dry: runs on this hill since the last super rare,
 *   onFind({ key, q, inches, map }): the kid found something; answers 'new', 'better', 'bigger' or null,
 *   onRun({ superRare }): a run ended }
 */
export class Sledding {
  constructor(opts) {
    this.kind = 'sledding';
    this.opts = opts;
    this.onFind = opts.onFind || null;
    this.onRun = opts.onRun || null;
    this.map = opts.map;
    this.day = opts.day || '2026-01-01';
    this.season = opts.season || seasonOf(this.day);
    this.hill = hillFor(opts.map, this.season);
    this.snow = snowOfDay(this.day);
    this.words = snowWords(this.snow, this.hill.surface);
    this.twist = TWISTS[this.hill.id];
    this.today = findOfDay(this.hill.id, this.day);
    this.tier = tierOf(opts.kid.gear);
    this.speed = clamp(hillSpeed(this.hill, this.snow), ...SPEED_CAP);
    this.grav = GRAVITY * this.hill.gravity;
    this.dryOpt = opts.dry; // runs here since the last super rare: read at the start of each run (reset)
    this.Z = FZ; // (fine pixels for the sky and the land behind the hill: js/hillart.js)
    this.vW = opts.W; this.vH = opts.H;
    this.zoom = SLED_ZOOM[this.tier - 1];
    this.fieldW = Math.round(this.vW * this.zoom); this.fieldH = Math.round(this.vH * this.zoom);
    this.W = this.fieldW; this.H = this.fieldH;
    this.t = 0; this.pops = []; this.best = opts.best || 0;
    this.holdAnywhere = true; this.locked = false;
    this.seed0 = opts.seed || 1;
    const sled = (b) => ({ ...playLook(b, {}, 'sledding') });
    this.kidP = new Player(sled(opts.kid.buddy), opts.kid.name, 11, 0, 0);
    this.visP = new Player(sled(opts.visitor.buddy), opts.visitor.name, 23, 0, 0);
    this.kid = this.kidP; this.vis = this.visP; // names, like the other games
    for (const p of [this.kidP, this.visP]) { p.face = 1; p.brain.set(HAPPY); }
    this.visTier = tierOf(opts.visitor.gear);
    this.reset();
  }

  /** A fresh run: a new hill layout, everyone back at the top. */
  reset() {
    this.phase = 'ready';
    this.dry = (typeof this.dryOpt === 'function' ? this.dryOpt() : this.dryOpt) || 0;
    this.runs = (this.runs || 0) + 1;
    this.r = rng(hash(`${this.seed0}:${this.runs}`));
    this.points = { kid: 0, vis: 0 }; this.tricks = 0;
    this.newBest = false; this.overAt = 0;
    this.haul = []; this.records = 0;
    this.streak = 0; this.bestStreak = 0;
    this.superRare = false;
    this.layout();
    this.rider = this.newRider(30);
    this.trail = []; this.visLag = 0.42;
    this.visPos = { x: 0, y: this.groundAt(0), air: false, tumble: 0 };
    this.camX = 0; this.camY = this.groundAt(30) - this.fieldH * 0.58;
    this.showFind = null; this.big = null; this.meter = null;
    this.stars = []; this.nextStar = 3;
    this.looked = new Set();
    this.loose = null;
    this.done = false;
    // a map chaser now and then (opts.chase: true always, false never)
    this.chaseAt = rollChase(`${this.seed0}:${this.runs}:${this.day}`, CHASE_FROM, CHASE_TO, this.opts.chase);
    this.chase = null; this.ch = null; this.chaseF = 0; this.chasePts = 0;
  }

  newRider(x) {
    return { x, y: this.groundAt(x), vy: 0, v: 0, build: 0, on: 'g', jumps: 0, holdT: 0, held: false, tumble: 0, spin: 0, guard: this.tier >= 2, airT: 0, swing: null, barrel: 0, highFived: false, tk: null, boostT: 0, boostK: 0, boostDur: 1 };
  }

  get score() { return this.points.kid; }

  // ---------- the hill ----------
  layout() {
    const r = this.r;
    const tw = this.twist;
    this.base = makeGround(`${this.seed0}:${this.runs}`, { ramps: 0, drop: 0.15, bump: tw === 'dunes' ? 18 : tw === 'tumbleweeds' ? 14 : tw === 'glide' ? 5 : 9, length: RUN_LEN + 400 });
    this.ramps = []; this.ledges = []; this.gaps = []; this.hazards = []; this.finds = [];
    this.piles = []; this.vents = []; this.bubbles = []; this.vines = []; this.craters = []; this.puddles = []; this.tubs = []; this.coins = []; this.bits = []; this.doubloons = 0;
    const free = (x0, x1) => ![...this.ramps.map((p) => [p.x - 10, p.x + p.w + 30]), ...this.gaps.map((g) => [g.x0 - 30, g.x1 + 24]), ...this.craters.map((c) => [c.x - c.w / 2 - 10, c.x + c.w / 2 + 10]), ...this.vents.map((v) => [v.x - 14, v.x + 14]), ...this.ledges.map((l) => [l.x0 - 20, l.x1 + 10])]
      .some(([a, b]) => x1 > a && x0 < b);
    // act 1: one small ramp, a few finds and bumps
    this.ramps.push({ x: 420, w: 26, h: 8, kick: 50 });
    // act 2: ramps, some to the high line, every 240-380 px
    for (let x = ACT2 + 60; x < ACT3 - 300; x += 240 + r() * 140) {
      const ramp = { x: Math.round(x), w: 28 + Math.round(r() * 10), h: 10 + Math.round(r() * 6), kick: 80 + r() * 30 };
      this.ramps.push(ramp);
      if (r() < 0.6) {
        const x0 = ramp.x + ramp.w + 22 + Math.round(r() * 12); const len = 130 + Math.round(r() * 90);
        const ledge = { x0, x1: x0 + len, lift: LEDGE_LIFT, level: 1 };
        this.ledges.push(ledge);
        if (r() < 0.45) this.ledges.push({ x0: x0 + 30, x1: x0 + 30 + Math.min(len - 40, 90 + Math.round(r() * 40)), lift: TOP_LIFT, level: 2 });
        x += len * 0.6;
      }
    }
    // the Big Jump
    this.bigRamp = { x: BIG_AT, w: 48, h: 22, kick: 200, big: true };
    this.ramps.push(this.bigRamp);
    // the hill's twist
    const twistAt = (fn, every, from = ACT2, to = ACT3 + 300) => {
      for (let x = from + 100 + r() * every; x < to; x += every * (0.7 + r() * 0.6)) { const xx = Math.round(x); if (free(xx - 30, xx + 30)) fn(xx); }
    };
    if (tw === 'piles') twistAt((x) => this.piles.push({ x, burst: false }), 220, 300);
    if (tw === 'moats') twistAt((x) => this.gaps.push({ x0: x, x1: x + 26 + Math.round(r() * 10), kind: 'moat' }), 420);
    if (tw === 'vents') twistAt((x) => this.vents.push({ x, ph: r() * 2.4 }), 300);
    if (tw === 'bubbles') twistAt((x) => this.bubbles.push({ x, w: 22 }), 260);
    if (tw === 'vines') {
      twistAt((x) => { const w = 54; this.gaps.push({ x0: x, x1: x + w, kind: 'gully' }); this.vines.push({ x: x + w / 2, gap: this.gaps[this.gaps.length - 1] }); }, 520);
      twistAt((x) => this.puddles.push({ x0: x, x1: x + 24 }), 380, 200);
    }
    if (tw === 'glide') twistAt((x) => this.gaps.push({ x0: x, x1: x + Math.round(16 + 22 * (x / RUN_LEN)), kind: 'crevasse' }), 380);
    if (tw === 'craters') twistAt((x) => this.craters.push({ x, w: 64, d: 13 }), 300, 300);
    // the west: tumbleweeds blown up the dune toward you (they start rolling once they're in sight)
    if (tw === 'tumbleweeds') twistAt((x) => this.hazards.push({ x, w: 12, h: 9, type: 'tumbleweed', bounce: true, surf: null, roll: -(18 + Math.round(r() * 14)), ph: r() * 6 }), 210, 300);
    // Zion: goblin rocks asleep by the trail: they open their eyes as you come, and their hats are bouncy
    if (tw === 'goblins') twistAt((x) => this.hazards.push({ x, w: 13, h: 11, type: 'goblin', bounce: true, up: 200, say: Math.floor(r() * GOBLIN_SAYS.length), surf: null }), 200, 300);
    if (tw === 'gumdrops') twistAt((x) => this.hazards.push({ x, w: 10, h: 7, type: 'gumdrop', bounce: true, surf: null }), 170, 300);
    // the Keys: hammocks slung between two little palms
    if (tw === 'hammocks') twistAt((x) => this.hazards.push({ x, w: 20, h: 8, type: 'hammock', bounce: true, fling: 215, surf: null }), 230, 300);
    // Buccaneer Bay: open barrels lying on the slide
    if (tw === 'barrels') twistAt((x) => this.tubs.push({ x, used: false }), 860, 250, ACT3 + 300);
    // things in the way: on the ground, more in the middle, some on the high line
    const types = this.hill.hazards;
    for (let x = 260; x < BIG_AT - 60; x += (x < ACT2 ? 260 : 130) + r() * 110) {
      const xx = Math.round(x);
      if (!free(xx - 12, xx + 12) || this.puddles.some((p) => xx > p.x0 - 10 && xx < p.x1 + 10) || this.hazards.some((z) => z.type === 'hammock' && Math.abs(z.x - xx) < 34) || this.tubs.some((b) => Math.abs(b.x - xx) < 34)) continue;
      const type = types[Math.floor(r() * types.length)];
      this.hazards.push({ x: xx, w: type === 'napper' ? 12 : 9, h: type === 'log' || type === 'driftwood' || type === 'root' ? 5 : 7, type, surf: null, vx: type === 'crab' ? -10 : type === 'rooster' ? -7 : 0 });
    }
    for (const l of this.ledges) {
      const n = l.level === 2 ? 0 : (l.x1 - l.x0 > 170 ? 2 : 1);
      for (let i = 0; i < n; i += 1) {
        const x = Math.round(lerp(l.x0 + 40, l.x1 - 30, (i + 0.5) / n));
        this.hazards.push({ x, w: 9, h: 7, type: types[Math.floor(r() * types.length)], surf: l, vx: 0 });
      }
    }
    // finds: little rows along the ground, arcs over the ramps, more up high
    const addFind = (x, h, surf = null, opts = {}) => this.finds.push({ x, h, surf, key: null, got: false, buried: false, ...opts });
    for (let x = 140; x < BIG_AT - 40; x += 110 + r() * 90) {
      const n = 1 + Math.floor(r() * 3);
      for (let i = 0; i < n; i += 1) {
        const fx = Math.round(x + i * 16);
        if (this.gaps.some((g) => fx > g.x0 - 6 && fx < g.x1 + 6)) continue;
        // powder hides some finds under the snow: just a glint to ride over
        const buried = this.snow === 'powder' && r() < 0.35;
        addFind(fx, buried ? 0 : r() < 0.35 ? 16 + Math.round(r() * 14) : 4, null, { buried });
      }
    }
    for (const p of this.ramps) {
      if (p.big) continue;
      // an arc of finds over the landing
      const x0 = p.x + p.w + 8;
      for (let i = 0; i < 3; i += 1) addFind(x0 + i * 14, 26 + Math.round(Math.sin((i / 2) * Math.PI) * 10));
    }
    for (const l of this.ledges) {
      for (let x = l.x0 + 18; x < l.x1 - 8; x += 26 + r() * 18) addFind(Math.round(x), l.level === 2 ? 4 : r() < 0.5 ? 4 : 16, l, { high: true, rich: true });
    }
    // a mystery sack every run or two: you only learn what's in it when you grab it
    if (r() < 0.6) { const m = this.finds.filter((f) => !f.surf && !f.buried)[Math.floor(r() * 10) + 6]; if (m) { m.mystery = true; m.rich = true; } }
    if (tw === 'barrels') this.layCoins();
    // what each find is, decided now so it can be seen coming (the mystery sack is decided on the grab)
    for (const f of this.finds) if (!f.mystery) f.key = this.pickKey(f.rich);
    // hazards and finds don't sit on top of each other
    this.finds = this.finds.filter((f) => !this.hazards.some((z) => z.surf === f.surf && Math.abs(z.x - f.x) < 9 && f.h < 12));
  }

  /** Doubloons on Smugglers' Slide: rows along the planks, a trail after each barrel, arcs over the ramps; one row in five ends in a gold tooth. */
  layCoins() {
    const r = this.r; const put = (x, h, tooth = false) => { if (x < BIG_AT - 20 && !this.hazards.some((z) => !z.surf && Math.abs(z.x - x) < 10 && h < 12)) this.coins.push({ x: Math.round(x), h: Math.round(h), tooth, got: false }); };
    const row = (x, n, h, arc) => { const tooth = r() < 0.2; for (let i = 0; i < n; i += 1) put(x + i * 11, h + arc * Math.sin((i / (n - 1)) * Math.PI), tooth && i === n - 1); };
    for (let x = 200; x < BIG_AT - 120; x += 210 + r() * 120) row(x, 5, 5, r() < 0.4 ? 22 : 0);
    for (const b of this.tubs) row(b.x + 60, 7, 5, 0);
    for (const p of this.ramps) if (!p.big) row(p.x + p.w + 14, 5, 40, 12);
  }

  /** A find for this hill today (rich spots: a better chance of a rare one). */
  pickKey(rich) {
    return pickFind(findOdds(this.hill.id, this.snow, this.season, this.tier, { day: this.day, rareOnly: rich && this.r() < 0.4 }), this.r());
  }

  /** The height of the ground (bigger is lower) at x, with the ramps and craters. Gaps are not cut out here. */
  groundAt(x) {
    let y = this.base.at(x);
    if (x > ACT3) y += (x - ACT3) * 0.12 * Math.min(1, (x - ACT3) / 300); // the steep finish
    for (const p of this.ramps) {
      if (x < p.x) break;
      if (x <= p.x + p.w) { const k = (x - p.x) / p.w; y -= p.h * k * k; break; }
    }
    for (const c of this.craters) {
      const d = Math.abs(x - c.x) / (c.w / 2);
      if (d < 1) y += c.d * Math.cos(d * Math.PI / 2) ** 2 - (d > 0.75 ? (d - 0.75) * 16 : 0);
    }
    return y;
  }

  gapAt(x) { return this.gaps.find((g) => x >= g.x0 && x <= g.x1) || null; }

  /** The y of a surface ('g' for the ground, or a ledge) at x, or null if it isn't there. */
  surfY(on, x) {
    if (on === 'g') return this.gapAt(x) ? null : this.groundAt(x);
    if (!on || x < on.x0 || x > on.x1) return null;
    return this.groundAt(x) - on.lift;
  }

  /** Where a thing on a surface is: the surface's y at x, minus its height. */
  thingY(surf, x, h) { return (surf ? this.groundAt(x) - surf.lift : this.groundAt(x)) - h; }

  // ---------- input ----------
  tap() {
    if (this.phase === 'over') { if (this.t - this.overAt > 1.2) this.reset(); return; }
    if (this.phase === 'ready') {
      if (this.locked) return;
      this.phase = 'play';
    }
    const R = this.rider;
    R.held = true; R.holdT = 0; this.lastPress = this.t;
    if (this.meter && !this.meter.zone) { this.meter.zone = zoneAt(needle(this.t - this.meter.at, 0.55), 0.12, 0.3); this.meter.m = needle(this.t - this.meter.at, 0.55); return; }
    const inAir = !R.on && !R.swing && R.tumble <= 0 && !(R.barrel > 0);
    this.jump(R);
    if (inAir) this.trickPress(R);
  }

  release() {
    const R = this.rider;
    R.held = false;
    this.trickLetGo(R);
  }

  // ---------- jump tricks ----------
  /** A press that starts in the air: a flip while it is held (a quick one becomes a spin on letting go). */
  trickPress(R) {
    if (this.big && R.vy >= 0) return; // the Big Jump: tricks on the way up only
    const tk = R.tk || (R.tk = { flip: 0, flipTo: null, spin: 0, spinTo: 0, press: null, spark: [] });
    if (tk.press) return;
    // a bubble stream lifts while held: a press there is a spin, never a flip
    if (this.bubbles.some((b) => Math.abs(b.x - R.x) < b.w / 2)) { tk.spinTo = Math.max(tk.spinTo, Math.floor(tk.spin + 1e-6)) + 1; return; }
    const from = tk.flipTo != null ? tk.flipTo : Math.round(tk.flip);
    tk.flipTo = null; tk.flip = Math.min(tk.flip, from + 0.999);
    tk.press = { at: this.t, from };
  }

  /** Letting go: a quick press is a spin; a flip past half finishes itself, before half eases back. */
  trickLetGo(R) {
    const tk = R.tk; if (!tk?.press) return;
    const turned = tk.flip - tk.press.from;
    if (turned < TAP_SPIN) { tk.flipTo = tk.press.from; tk.spinTo = Math.max(tk.spinTo, Math.floor(tk.spin + 1e-6)) + 1; }
    else tk.flipTo = turned >= 0.5 ? tk.press.from + 1 : tk.press.from;
    tk.press = null;
  }

  stepTrick(R, dt) {
    const tk = R.tk; if (!tk || R.on) return;
    if (tk.press) { if (R.held) tk.flip = Math.min(tk.press.from + 1, tk.flip + FLIP_RATE * dt); else this.trickLetGo(R); }
    if (tk.flipTo != null) {
      const d = tk.flipTo - tk.flip; const s = EASE_RATE * dt;
      tk.flip = Math.abs(d) <= s ? tk.flipTo : tk.flip + Math.sign(d) * s;
      if (tk.flip === tk.flipTo) tk.flipTo = null;
    }
    if (tk.spin < tk.spinTo) tk.spin = Math.min(tk.spinTo, tk.spin + dt / SPIN_TIME);
    const turning = tk.press || tk.flipTo != null || tk.spin < tk.spinTo;
    if (turning && Math.floor(this.t * 20) !== Math.floor((this.t - dt) * 20)) tk.spark.push({ x: R.x - 6, y: R.y - 12, at: this.t });
    tk.spark = tk.spark.filter((p) => this.t - p.at < 0.5);
  }

  /** Touching down with a trick on: count it (and boost), or tumble when a flip is caught too far round. */
  landTrick(R) {
    const tk = R.tk; if (!tk) return;
    R.tk = null;
    const off = Math.abs(tk.flip - Math.round(tk.flip));
    // the Big Jump's flip finishes itself and cannot crash there
    if (off > LAND_OK && !this.big) { this.pop('Wipeout!', R.x, R.y - 30, '#ffc9c9', true); R.guard = false; this.tumble(R); return; }
    const flips = Math.max(0, Math.round(tk.flip)); const spins = Math.floor(tk.spin + 1e-6);
    const n = flips + spins;
    if (!n) return;
    const word = flips && spins ? 'Flip spin!' : flips >= 2 ? 'Double backflip!' : flips ? 'Backflip!' : spins >= 2 ? '720!' : 'Spin!';
    this.trickBoost(R, n);
    this.points.kid += TRICK_POINTS * n;
    this.tricks = (this.tricks || 0) + n;
    this.pop(`${word} Boost! +${TRICK_POINTS * n}`, R.x, R.y - 34, '#ffd43b', true);
    this.sound = 'catch';
  }

  trickBoost(R, n) {
    const b = TRICK_BOOST[Math.min(2, n)];
    R.v *= 1 + b.k; R.build += TRICK_BUILD; R.boostK = b.k; R.boostT = b.t; R.boostDur = b.t;
  }


  drag() {}
  press() {}

  jump(R) {
    if (R.tumble > 0 || R.swing) return;
    // on a ramp: the press is saved for the lip (hold it over the lip for big air)
    if (R.on === 'g' && this.onRamp(R.x)) return;
    if (R.on) { R.on = null; R.vy = -JUMP_V * (this.chase?.phase === 'chase' ? CHASE_JUMP : 1); R.jumps = 1; R.airT = 0; R.highFived = false; this.sound = 'board'; return; }
    if (this.tier >= 3 && R.jumps < 2) { R.vy = -JUMP_V * 0.95; R.jumps = 2; R.holdT = 0; this.sound = 'board'; this.pop('Double jump!', R.x, R.y - 30, '#a5d8ff'); return; }
    // chased: a tap just before landing jumps the moment the sled touches down
    R.buffer = this.t;
  }

  /** The ramp under x, if any. */
  onRamp(x) { return this.ramps.find((p) => x >= p.x - 14 && x <= p.x + p.w) || null; }

  // ---------- the run ----------
  step(dt) {
    dt = Math.min(dt, 0.05);
    this.t += dt;
    this.pops = this.pops.filter((p) => this.t - p.at < 1.4);
    if (this.showFind && this.t - this.showFind.at > 2.2) this.showFind = null;
    for (const p of [this.kidP, this.visP]) p.run = 0;
    if (this.phase !== 'play') { this.follow(dt, true); return; }
    const R = this.rider;
    this.stepRider(R, dt);
    this.stepThings(dt);
    this.grab(R);
    this.stepVisitor(dt);
    this.stepChase(dt);
    this.follow(dt);
    if (R.x >= RUN_LEN && !this.done) this.finish();
  }

  /** The speed the rider's momentum carries them toward at x: it grows with clean riding (R.build). */
  targetSpeed(x, build = 0) {
    let v = BASE_SPEED * this.speed * (1 + BUILD_GAIN * clamp(build / BUILD_LEN, 0, 1));
    if (this.twist === 'glide') v *= 1 + 0.3 * clamp(x / RUN_LEN, 0, 1);
    if (x > ACT3) v *= 1.1;
    if (this.rider?.barrel > 0) v *= BARREL_SPEED;
    if (this.chase?.fast) v *= SPEED_UP;
    return v * boostMul(this.rider);
  }

  /** Momentum: speed up with clean riding and on steep bits, slow on rises, puddles and crashes. */
  stepSpeed(R, dt) {
    const grip = SNOWGRIP[this.snow] || 1;
    if (R.tumble > 0) { R.v = Math.max(MIN_SPEED * 0.6, R.v - R.v * 2.2 * dt); return; }
    R.build += R.v * dt;
    let a = (this.targetSpeed(R.x, R.build) - R.v) * 0.9 * grip;
    if (R.on === 'g') a += SLOPE_PULL * this.speed * (this.base.slope(R.x) - AVG_DROP);
    if (R.on && this.puddles.some((p) => R.x > p.x0 && R.x < p.x1)) a -= 2.5 * R.v;
    // chased: twice as fast, and quick to get there (the fright)
    if (this.chase?.fast) a = Math.max(a, (this.targetSpeed(R.x, R.build) - R.v) * 3);
    R.v = clamp(R.v + a * dt, MIN_SPEED, (this.chase?.fast ? CHASE_MAX_SPEED : Math.max(MAX_SPEED, R.v - 300 * dt)) * boostMul(R));
  }

  stepRider(R, dt) {
    if (R.held) R.holdT += dt;
    R.boostT = Math.max(0, R.boostT - dt);
    if (R.tumble > 0) { R.tumble -= dt; R.spin += dt; }
    if (R.barrel > 0) { R.barrel -= dt; if (R.barrel <= 0) this.burstBarrel(R); }
    this.stepTrick(R, dt);
    this.stepSpeed(R, dt);
    // swinging on a vine: carried across the gully
    if (R.swing) {
      const s = R.swing; s.k += dt / 0.9;
      const k = Math.min(1, s.k);
      R.x = lerp(s.x0, s.x1, k);
      R.y = lerp(s.y0, this.groundAt(s.x1), k) - Math.sin(k * Math.PI) * 22;
      if (k >= 1) { R.swing = null; R.on = 'g'; R.y = this.groundAt(R.x); this.bumpStreak('Swing!'); }
      return;
    }
    const x0 = R.x;
    R.x += R.v * dt;
    if (R.on) {
      const y = this.surfY(R.on, R.x);
      // off the end of a ledge, or over a gap: falling
      if (y == null) { R.on = null; R.vy = this.base.slope(R.x) * R.v; R.jumps = Math.max(R.jumps, 1); }
      else {
        R.y = y;
        // over a ramp's lip: up you go
        const lip = this.ramps.find((p) => x0 <= p.x + p.w && R.x > p.x + p.w);
        // holding the button over the lip: big air (high enough for the high line)
        if (lip && R.on === 'g') {
          const big = R.held && !lip.big;
          // sail off the top of the lip (not from the ground just past it), heading up the ramp's way
          R.y = this.groundAt(lip.x + lip.w);
          this.launch(R, lip.kick + (big ? JUMP_V * 0.5 : 0), lip.big, 0);
          if (big) { R.holdT = 0; this.pop('Big air!', R.x, R.y - 30, '#a5d8ff'); this.sound = 'board'; }
        }
        // a crater's far rim launches too
        const rim = this.craters.find((c) => x0 <= c.x + c.w / 2 && R.x > c.x + c.w / 2);
        if (rim && R.on === 'g') this.launch(R, 95);
        // a steam vent puffing right now
        const vent = this.vents.find((v) => Math.abs(v.x - R.x) < 6 && this.puffing(v));
        if (vent && R.on === 'g') { this.launch(R, 240); this.pop('Steam launch!', R.x, R.y - 30, '#ffffff', true); }
      }
    }
    if (!R.on) {
      R.airT += dt;
      const floaty = R.held && R.vy < 0 && R.holdT < HOLD_T ? HOLD_G : 1;
      R.vy += this.grav * floaty * dt;
      // a bubble stream lifts while the button is held
      if (R.held && this.bubbles.some((b) => Math.abs(b.x - R.x) < b.w / 2)) R.vy = Math.max(-90, R.vy - 900 * dt);
      const yPrev = R.y;
      R.y += R.vy * dt;
      // landing: the highest surface we fell onto
      if (R.vy >= 0) {
        const cands = ['g', ...this.ledges].map((on) => ({ on, y: this.surfY(on, R.x) })).filter((c) => c.y != null && yPrev <= c.y + 2 && R.y >= c.y);
        cands.sort((a, b) => a.y - b.y);
        if (cands.length) this.land(R, cands[0]);
      }
      // a vine over a gully: grab it on the way past
      const vine = this.vines.find((v) => Math.abs(v.x - R.x) < 10 && Math.abs(this.groundAt(v.x) - 26 - R.y) < 14);
      // never below the ground (a fast fall can skip past it in one step)
      if (!R.on && !this.gapAt(R.x) && R.y > this.groundAt(R.x) && !this.gaps.some((g) => x0 <= g.x1 + 1 && R.x > g.x1 && yPrev > this.groundAt(R.x) + 6)) this.land(R, { on: 'g', y: this.groundAt(R.x) });
      if (vine && !R.on) { R.swing = { x0: R.x, x1: vine.gap.x1 + 12, y0: R.y, k: 0 }; this.sound = 'catch'; }
      // fell into a gap: climb out the far side (also when the far wall is hit on the way)
      const gap = this.gapAt(R.x) || (!R.on && R.y > this.groundAt(R.x) + 6 ? this.gaps.find((g) => x0 <= g.x1 + 1 && R.x > g.x1) : null);
      if (gap && R.y > this.groundAt(R.x) + (this.gapAt(R.x) ? 16 : 6)) {
        this.pop(gap.kind === 'moat' ? 'Splash!' : gap.kind === 'gully' ? 'Squelch!' : 'Whoops!', R.x, R.y - 20, '#a5d8ff', true);
        this.sound = 'splash';
        R.x = gap.x1 + 6; R.y = this.groundAt(R.x); R.on = 'g'; R.vy = 0;
        this.tumble(R, true);
      }
    }
  }

  launch(R, kick, big = false, slope = this.base.slope(R.x)) {
    R.on = null; R.vy = slope * R.v - kick; R.jumps = 1; R.airT = 0; R.highFived = false;
    R.tk = null;
    if (big) { if (R.barrel > 0) this.burstBarrel(R); this.startBig(R); }
  }

  land(R, c) {
    const slope = this.base.slope(R.x);
    R.on = c.on; R.y = c.y; const fall = R.vy; R.vy = 0; R.jumps = 0;
    this.landTrick(R);
    // the dunes: landing going downhill whooshes, landing on an upslope slows
    if (this.twist === 'dunes' && fall > 60) {
      if (slope > 0.2) { R.v *= 1.3; this.pop('Whoosh!', R.x, R.y - 24, '#ffe066'); }
      else if (slope < -0.05) R.v *= 0.75;
    }
    if (this.big && !this.big.landed) this.landBig(R);
    if (this.chase?.phase === 'chase' && this.t - (R.buffer ?? -9) < 0.35 && R.tumble <= 0 && !this.big) {
      R.buffer = -9; R.on = null; R.vy = -JUMP_V * CHASE_JUMP; R.jumps = 1; R.airT = 0; R.highFived = false; this.sound = 'board';
    }
  }

  puffing(v) { return ((this.t + v.ph) % 2.4) < 0.8; }

  // ---------- the barrels ----------
  /** Into the barrel: BARREL_T seconds of rolling, and nothing in the way can stop it. */
  diveIn(R, b) {
    b.used = true; R.barrel = BARREL_T; R.roll = 0; R.tk = null;
    R.v = Math.max(R.v * 1.2, BASE_SPEED * BARREL_SPEED);
    this.pop('SMASH TIME!', R.x, R.y - 34, '#ffd43b', true);
    this.sound = 'goal'; this.buzz = 40;
    this.kidP.brain.set({ ...HAPPY, valence: 1, arousal: 1 });
  }

  /** The barrel falls to bits and the buddy slides on. */
  burstBarrel(R) {
    R.barrel = 0;
    this.shatter(R.x, R.y - 10, 16);
    this.pop('The barrel burst!', R.x, R.y - 32, '#f0cc9c');
    this.sound = 'drop';
  }

  /** Bits of wood flying. */
  shatter(x, y, n) {
    for (let i = 0; i < n; i += 1) { const a = -Math.PI * (0.05 + 0.9 * this.r()); const v = 50 + this.r() * 90; this.bits.push({ x, y, vx: Math.cos(a) * v + this.rider.v * 0.5, vy: Math.sin(a) * v, at: this.t, c: Math.floor(this.r() * 4), w: 1 + Math.floor(this.r() * 4) }); }
  }

  /** Something in the way of a rolling barrel: smashed. */
  smash(R, z) {
    z.hit = true; z.smashed = true;
    const y = (z.surf ? this.groundAt(z.x) - z.surf.lift : this.groundAt(z.x)) - 5;
    this.points.kid += SMASH_POINTS; this.smashes = (this.smashes || 0) + 1;
    this.shatter(z.x, y, 9);
    this.pop(`${z.type === 'napper' ? NAP_SAYS[Math.floor(this.r() * NAP_SAYS.length)] : ['CRUNCH!', 'SMASH!', 'KA-BONK!'][Math.floor(this.r() * 3)]} +${SMASH_POINTS}`, z.x, y - 18, '#ffd43b', true);
    this.sound = 'drop'; this.buzz = 25;
  }

  tumble(R, soft = false) {
    if (R.tumble > 0 || R.barrel > 0) return;
    // a good sled shrugs off the first bump of the run
    if (!soft && R.guard) { R.guard = false; R.v *= 0.7; R.build *= 0.5; this.pop('Wobble!', R.x, R.y - 26, '#ffe066'); this.buzz = 30; return; }
    R.tumble = TUMBLE; R.spin = 0; R.v *= 0.4; R.build = 0; R.tk = null; R.boostT = 0;
    this.sound = 'drop'; this.buzz = 80;
    if (this.streak >= 2) this.pop('Streak over', R.x, R.y - 34, '#ffc9c9');
    this.streak = 0;
    // the last find (from the last 6 seconds) bounces out ahead: grab it again!
    const last = this.haul[this.haul.length - 1];
    if (last && !last.dropped && this.t - last.at < 6 && !this.loose) {
      last.dropped = true; this.points.kid -= last.points;
      this.loose = { find: last, x: R.x + 34, y: R.y - 16, vy: -60, at: this.t };
    }
  }

  bumpStreak(word) {
    this.streak += 1; this.bestStreak = Math.max(this.bestStreak, this.streak);
    if (word) this.pop(`${word} ${this.streak >= 2 ? `x${this.streak}` : ''}`, this.rider.x, this.rider.y - 30, '#d0bfff');
  }

  stepThings(dt) {
    const R = this.rider;
    for (const z of this.hazards) {
      if (z.vx) z.x += z.vx * dt;
      if (z.roll && z.x - R.x < this.fieldW && !z.hit) z.x += z.roll * dt;
      if (z.type === 'goblin' && !z.awake && z.x - R.x < 70) z.awake = true;
      if (z.hit) continue;
      const sy = z.surf ? this.surfY(z.surf, z.x) : this.groundAt(z.x);
      if (sy == null) continue;
      const near = Math.abs(R.x - z.x) < z.w / 2 + 3;
      if (!near || R.tumble > 0 || R.swing) continue;
      const onSame = R.on ? R.on === (z.surf || 'g') : true;
      if (!onSame || R.y < sy - z.h) continue;
      if (R.barrel > 0) { this.smash(R, z); continue; }
      if (z.bounce) {
        if (R.vy >= 0) { R.on = null; R.vy = -(z.up || z.fling || 175) * Math.sqrt(this.hill.gravity); R.jumps = 1; z.squish = this.t; this.sound = 'plop'; this.bumpStreak(z.type === 'tumbleweed' ? 'Bounce!' : z.type === 'goblin' ? GOBLIN_SAYS[z.say] : z.type === 'hammock' ? 'Sproing!' : 'Boing!'); }
        continue;
      }
      z.hit = true;
      if (z.type === 'napper') { z.woke = this.t; this.pop(NAP_SAYS[Math.floor(this.r() * NAP_SAYS.length)], z.x + 14, sy - 14, '#fffaec'); }
      this.tumble(R);
    }
    for (const b of this.tubs) if (!b.used && R.on === 'g' && !(R.barrel > 0) && R.tumble <= 0 && Math.abs(R.x - b.x) < 6) this.diveIn(R, b);
    this.bits = this.bits.filter((q) => this.t - q.at < 0.9);
    // leaf piles: ride through one and it bursts with a find
    for (const p of this.piles) {
      if (p.burst || Math.abs(R.x - p.x) > 7 || R.y < this.groundAt(p.x) - 8) continue;
      p.burst = this.t;
      this.finds.push({ x: p.x + 26, h: 22, surf: null, key: this.pickKey(true), got: false, rich: true, pop: this.t });
      this.pop('Poof!', p.x, this.groundAt(p.x) - 18, '#ffe066');
      this.sound = 'plop';
    }
    // shooting stars fall across the sky (the galaxy)
    if (this.twist === 'stars' && R.x > ACT2 && R.x < BIG_AT - 200 && this.t > this.nextStar) {
      this.nextStar = this.t + 3 + this.r() * 2.5;
      const x = R.x + this.fieldW * 0.75; const y = this.groundAt(x) - 90;
      this.stars.push({ x, y, vx: -40, vy: 38, at: this.t, find: { x, h: 0, surf: null, key: this.pickKey(true), got: false, rich: true, star: true } });
    }
    for (const s of this.stars) {
      s.x += s.vx * dt; s.y += s.vy * dt;
      s.find.x = s.x; s.find.h = this.groundAt(s.x) - s.y;
      if (s.find.h < 4) s.gone = true;
    }
    this.stars = this.stars.filter((s) => !s.gone && !s.find.got);
    // the loose find bounces ahead and fades away
    const L = this.loose;
    if (L) {
      L.vy += 260 * dt; L.y += L.vy * dt; L.x += 20 * dt;
      const gy = this.groundAt(L.x) - 3;
      if (L.y > gy) { L.y = gy; L.vy = -Math.abs(L.vy) * 0.5; }
      if (Math.hypot(R.x - L.x, R.y - 8 - L.y) < Math.max(10, MAGNET[this.tier - 1])) {
        L.find.dropped = false; this.points.kid += L.find.points; this.loose = null;
        this.pop('Got it back!', R.x, R.y - 30, '#b2f2bb'); this.sound = 'catch';
      } else if (this.t - L.at > 2.6) this.loose = null;
    }
    // a find on the rider's own line ridden past: the streak is over
    for (const f of this.finds) {
      if (f.got || f.taken || f.missed || f.x > R.x - 12) continue;
      f.missed = true;
      const mine = f.surf ? R.on === f.surf : (R.on === 'g' || (!R.on && R.y > this.groundAt(R.x) - LEDGE_LIFT + 4));
      if (!mine || f.buried || R.tumble > 0) continue;
      if (this.streak >= 2) this.pop('Streak over', R.x, R.y - 34, '#ffc9c9');
      this.streak = 0;
    }
    // the visitor spots rare finds coming up
    for (const f of this.finds) {
      if (f.got || !f.rich || this.looked.has(f) || f.x < R.x + 40 || f.x > R.x + this.fieldW * 0.65) continue;
      this.looked.add(f);
      const words = `${this.visP.name}: Look, up there!`; // (once for finds that come up together)
      if (this.r() < 0.5 && !this.pops.some((p) => p.text === words)) this.pop(words, R.x + 20, R.y - 46, '#ffffff');
    }
  }

  /** Grab the finds the rider reaches. */
  grab(R) {
    if (R.tumble > 0) return;
    const cx = R.x; const cy = R.y - 8;
    const reach = MAGNET[this.tier - 1];
    for (const c of this.coins) {
      if (c.got || Math.abs(c.x - cx) > 14) continue;
      if (Math.hypot(c.x - cx, this.groundAt(c.x) - c.h - cy) > reach + 3 + (R.barrel > 0 ? 5 : 0)) continue;
      c.got = this.t; this.points.kid += c.tooth ? GOLD_TOOTH : DOUBLOON; if (!c.tooth) this.doubloons += 1;
      if (c.tooth) { this.pop(`A gold tooth! +${GOLD_TOOTH}`, R.x, R.y - 34, '#ffd43b', true); this.sound = 'goal'; } else if (!this.sound) this.sound = 'bikeRing';
    }
    const all = [...this.finds, ...this.stars.map((s) => s.find)];
    if (this.big?.find && !this.big.find.got) all.push(this.big.find);
    for (const f of all) {
      if (f.got || f.taken) continue;
      if (f.pop && this.t - f.pop < 0.3) continue;
      if (f.buried && !R.on) continue;
      const fy = f.star ? this.groundAt(f.x) - f.h : this.thingY(f.surf, f.x, f.h);
      const d = Math.hypot(f.x - cx, fy - cy);
      const r = f.big ? 16 : f.buried ? 6 : reach;
      if (d > r) continue;
      if (d > 7 && !f.big && !f.buried) { f.pull = (f.pull || 0) + 1; if (f.pull < 3) continue; } // a good sled's pull: a moment's swoosh
      this.take(R, f);
    }
  }

  take(R, f) {
    f.got = true;
    const air = !R.on;
    const key = f.key || this.pickKey(true);
    const high = Boolean(f.high);
    if (!f.big) this.bumpStreak(null);
    let q = conditionFor({ air, streak: this.streak, high });
    let inches = sizeFor(key, this.r());
    if (high) inches = Math.max(inches, sizeFor(key, this.r())); // up high, the bigger of two
    const item = { key, q, inches, cls: sizeClass(key, inches), at: this.t, find: findByKey(key), mystery: f.mystery, big: f.big };
    // the visitor finds things along the way too (on their own side of the hill)
    if (!f.big && this.r() < 0.4) this.points.vis += RARITY[findByKey(this.pickKey(false)).rarity].points;
    if (f.big) { this.big.item = item; this.pop('The Big Jump find!', R.x, R.y - 40, '#ffd43b', true); this.sound = 'goal'; return; }
    this.score1(item, R);
  }

  /** Count a find: points, the pop, the card, the finds book. */
  score1(item, R) {
    item.points = Math.round(findPoints(item.key, item.q) * (item.cls === 'trophy' ? 1.5 : 1));
    this.points.kid += item.points;
    this.haul.push(item);
    if (item.find.rarity === 'super') this.superRare = true;
    const rare = item.find.rarity === 'rare' || item.find.rarity === 'super';
    this.sound = rare ? 'goal' : 'catch';
    this.pop(`+${item.points}`, R.x + 6, R.y - 28, rare ? '#ffd43b' : '#ffffff', rare);
    const got = this.onFind?.({ key: item.key, q: item.q, inches: item.inches, map: this.hill.id });
    if (got) { item.record = got; this.records += got === 'new' ? 1 : 0; }
    // the card: always for a new find, a rare one, or a better badge
    if (got || rare || item.mystery || item.big) this.showFind = { ...item, at: this.t };
    this.kidP.brain.set({ ...HAPPY, valence: 1, arousal: 0.85 });
  }

  // ---------- the Big Jump ----------
  startBig(R) {
    // the run's best find floats near the top of the jump: rare or better (super rare when it's been a while)
    const odds = findOdds(this.hill.id, this.snow, this.season, this.tier, { day: this.day, rareOnly: true });
    let key = pickFind(odds, this.r());
    if (this.dry + 1 >= PITY) key = Object.keys(odds).find((k) => findByKey(k).rarity === 'super') || key;
    const tUp = -R.vy / this.grav;
    const ax = R.x + R.v * tUp * 1.05; const ay = R.y + R.vy * tUp / 2;
    this.big = { at: this.t, find: { x: ax, h: this.groundAt(ax) - ay, surf: null, key, got: false, big: true, rich: true }, landed: false };
    this.sound = 'goal';
  }

  landBig(R) {
    const B = this.big;
    B.landed = true;
    const zone = this.meter?.zone || 'yellow';
    if (zone === 'green') { this.pop('Perfect landing!', R.x, R.y - 34, '#b2f2bb', true); this.points.kid += 50; }
    else if (zone === 'red') { this.pop('Crash landing!', R.x, R.y - 34, '#ffc9c9', true); }
    else this.pop('Nice landing!', R.x, R.y - 34, '#ffffff');
    if (B.item) {
      B.item.q = zone === 'green' ? 3 : zone === 'red' ? 1 : 2;
      this.score1(B.item, R);
    }
    if (zone === 'red') this.tumble(R, true);
    this.meter = null;
  }

  // ---------- the map chaser ----------
  /** The chaser: turns up behind, lunges along the ground every couple of seconds (jump it!). */
  stepChase(dt) {
    const R = this.rider;
    if (!this.chase) {
      if (this.chaseAt == null || R.x < this.chaseAt || this.done || R.swing || this.big) return;
      const c = chaserFor(this.hill.id, this.season);
      this.chase = new Chase(c);
      this.ch = { x: R.x - this.fieldW * 0.5, face: 1 };
      this.pop(`${chaserWords(c, 'A')}! RUN!`, R.x, R.y - 40, '#ff8787', true);
      this.pop(`${this.visP.name}: Run!!`, R.x - 30, R.y - 20, '#ffffff');
      this.kidP.brain.impulse('surprise', 1, 0.9);
      this.kidP.brain.set({ valence: 0.15, arousal: 1 });
      if (R.on === 'g' && !this.onRamp(R.x) && R.tumble <= 0) { R.on = null; R.vy = -70; R.jumps = 1; R.airT = 0; } // a jump of fright
      this.sound = 'drop'; this.buzz = 40;
      // at twice the speed there's no time to see rocks coming: everything in the way ahead
      // (off the screen still) scatters, and the moats and cracks fill in. Only the chaser to dodge.
      const edge = this.camX + this.fieldW;
      this.hazards = this.hazards.filter((z) => z.bounce || z.x < edge);
      this.gaps = this.gaps.filter((g) => g.kind === 'gully' || g.x0 < edge);
      return;
    }
    const C = this.chase; const ch = this.ch;
    const canAttack = R.tumble <= 0 && !R.swing && !this.big && R.x < BIG_AT - 150;
    const said = C.step(dt, canAttack);
    const home = R.x - CHASE_BEHIND;
    if (C.phase === 'appear') ch.x = lerp(ch.x, home, 1 - Math.exp(-dt * 5));
    else if (C.phase === 'chase') {
      if (said === 'tell') { this.sound = 'kick'; ch.tellAt = this.t; if (C.c.hiss) this.pop(C.c.hiss, ch.x, this.groundAt(ch.x) - 34, '#fff0a0'); }
      if (said === 'dash') { ch.from = ch.x; if (C.c.hiss) this.pop(C.c.lunge, ch.x, this.groundAt(ch.x) - 40, '#ff8787', true); }
      if (C.attack === 'dash') {
        const k = Math.min(1, C.attackT / DASH);
        ch.x = Math.max(ch.from, R.x - CHASE_BEHIND) + (CHASE_BEHIND + CHASE_REACH + 4) * (1 - (1 - k) ** 2);
        // the lunge sweeps under the rider: down low at any moment while it passes is a bonk
        // (a little bump in the hill isn't enough: the rider has to be properly up, from a jump
        // or a ledge, the whole time it goes by)
        if (!C.checked && ch.x >= R.x - CHASE_REACH) {
          const up = this.groundAt(R.x) - R.y;
          // only a jump the kid made for this lunge dodges it: flying off a ramp or a bump
          // on your own doesn't count (Taylor: it dodged on autopilot)
          const jumped = (this.lastPress ?? -1) >= ch.tellAt;
          if ((up < CHASE_CLEAR || !jumped) && R.tumble <= 0 && !R.swing) this.chaseHit(R);
          else if (ch.x >= R.x + CHASE_REACH || k >= 1) { C.dodged(); this.points.kid += SLED_SCORE.dodge; this.pop(`Dodged! +${SLED_SCORE.dodge}`, R.x, R.y - 30, '#b2f2bb', true); this.sound = 'catch'; }
        }
        ch.backFrom = ch.x;
      } else if (C.attack === 'back') {
        // it skids to a stop just past the rider and scrambles back underneath to get behind
        // again; land on it (or run into it) on the way and that's a bonk too (Taylor: bumping
        // into it should count)
        const k = Math.min(1, C.attackT / 0.35);
        ch.x = lerp(ch.backFrom, home, k * k);
        ch.lift = 0;
        const up = this.groundAt(R.x) - R.y;
        if (Math.abs(ch.x - R.x) < CHASE_REACH - 2 && up >= ch.lift - 4 && up < ch.lift + CHASE_BODY && R.tumble <= 0 && !R.swing && !(R.barrel > 0)) this.chaseHit(R);
      }
      else ch.x = lerp(ch.x, home - (C.attack === 'tell' ? 6 : 0), 1 - Math.exp(-dt * 8));
      if (C.attack !== 'back') ch.lift = 0;
      // points for every second still ahead
      if (C.phase === 'chase' && R.tumble <= 0) {
        this.chaseF += SLED_SCORE.rate * dt;
        const whole = Math.floor(this.chaseF); this.chaseF -= whole;
        this.points.kid += whole; this.chasePts += whole;
      }
    } else if (C.phase === 'cheer') {
      if (C.t > 0.5 && Math.floor((C.t + 0.4) / 0.9) !== Math.floor((C.t + 0.4 - dt) / 0.9)) this.pop(C.c.laugh, ch.x, this.groundAt(ch.x) - 40, '#ffe066');
    } else if (C.phase === 'tired') {
      if (said === 'tired') this.escaped();
      ch.x += R.v * 0.45 * dt;
    } else if (C.phase === 'leave') { ch.face = -1; ch.x -= 90 * dt; }
  }

  /** The chaser got the rider: points lost, a bonk, back to normal speed, and it laughs. */
  chaseHit(R) {
    const C = this.chase;
    // in a barrel it just bounces off
    if (R.barrel > 0) { C.dodged(); this.points.kid += SLED_SCORE.dodge; this.pop(`Bounced off! +${SLED_SCORE.dodge}`, R.x, R.y - 30, '#b2f2bb', true); this.sound = 'catch'; return; }
    this.ch.lift = 0;
    C.hit();
    const lost = Math.min(SLED_SCORE.hit, Math.max(0, this.points.kid));
    this.points.kid -= lost;
    this.pop(`Bonk! -${SLED_SCORE.hit}`, R.x, R.y - 30, '#ff8787', true);
    R.tumble = TUMBLE; R.spin = 0; R.v *= 0.4; R.build = 0; R.tk = null; R.boostT = 0;
    if (this.streak >= 2) this.pop('Streak over', R.x, R.y - 46, '#ffc9c9');
    this.streak = 0;
    this.kidP.brain.impulse('dizzy', 1, 1.4); this.kidP.brain.set({ ...HAPPY, valence: 0.3 });
    this.sound = 'drop'; this.buzz = 90;
    this.ch.x = R.x - 36; // it bounces off and stands there laughing
  }

  /** The chaser gave up (or the run ended with it still behind): an escape bonus. */
  escaped() {
    const C = this.chase; const R = this.rider;
    if (!C || C.escaped) return;
    C.escaped = true;
    this.points.kid += SLED_SCORE.escape; this.chasePts += SLED_SCORE.escape;
    this.pop(`You got away! +${SLED_SCORE.escape}`, R.x, R.y - 42, '#b2f2bb', true);
    if (!this.done) this.pop(C.c.tired, this.ch.x, this.groundAt(this.ch.x) - 36, '#e9ecef');
    this.kidP.brain.set({ ...HAPPY, valence: 1, arousal: 0.85 }); this.kidP.brain.impulse('cheer');
    this.sound = 'goal';
  }

  /** The chaser's picture for now, and where it stands. */
  drawChaser(ctx, cx, cy, P) {
    const C = this.chase; const ch = this.ch;
    if (!C || C.phase === 'gone') return;
    const run = Math.floor(this.t * (C.phase === 'tired' ? 4 : 9)) % 2 ? 'run1' : 'run0';
    const frame = C.phase === 'cheer' ? (Math.floor(this.t * 5) % 2 ? 'cheer1' : 'cheer0')
      : C.attack === 'tell' ? 'tell' : C.attack === 'dash' ? 'dash' : run;
    const pic = chaserPic(C.c.id, frame);
    const x = Math.round(ch.x - cx); const y = Math.round(this.groundAt(ch.x) - cy - (ch.lift || 0));
    if (x < -80 || x > this.fieldW + 80) return;
    ctx.save();
    if (ch.face < 0) { ctx.translate(x, 0); ctx.scale(-1, 1); ctx.drawImage(pic, -pic.mid, y - pic.feet); } else ctx.drawImage(pic, x - pic.mid, y - pic.feet);
    ctx.restore();
    // the tell: a "!" over its head
    // the tell: a big flashing "!" over its head
    if (C.attack === 'tell' && Math.floor(this.t * 10) % 3) {
      const top = Math.max(4, y - pic.feet - 22); const ex = x + (pic.nose - pic.mid) - 6;
      P(INK, ex - 3, top - 1, 7, 13); P(INK, ex - 3, top + 13, 7, 6);
      P('#ff6b6b', ex - 2, top, 5, 11); P('#ff6b6b', ex - 2, top + 14, 5, 4); P('#ffc9c9', ex - 2, top, 2, 11);
    }
  }

  // ---------- the visitor ----------
  /** The visitor rides a little behind on the same line, grabbing what the kid misses now and then. */
  stepVisitor(dt) {
    const R = this.rider;
    this.trail.push({ t: this.t, x: R.x, y: R.y, air: !R.on, tumble: R.tumble > 0 });
    // with a chaser behind, the visitor hangs back out of its way (and catches up after)
    const chased = this.chase && ['appear', 'chase', 'cheer'].includes(this.chase.phase);
    this.visLag = lerp(this.visLag ?? 0.42, chased ? 1.2 : 0.42, 1 - Math.exp(-dt * 1.2));
    while (this.trail.length > 2 && (this.trail[1].t < this.t - this.visLag || this.trail[1].x < R.x - 40 * this.visLag / 0.42)) this.trail.shift();
    const p = this.trail[0];
    const V = this.visPos;
    V.x = p.x - 4; V.y = this.trail.length && p.air ? p.y : (this.surfOrGround(p.x, p.y)); V.air = p.air; V.tumble = p.tumble;
    // high five: both in the air at once, once a jump
    if (!R.on && V.air && !R.highFived && R.airT > 0.35) { R.highFived = true; this.points.kid += 10; this.pop('High five! +10', R.x - 10, R.y - 38, '#ffd8a8'); this.sound = 'catch'; }
    for (const f of this.finds) {
      if (f.got || f.taken || f.buried || Math.abs(f.x - V.x) > 4) continue;
      if (Math.abs(this.thingY(f.surf, f.x, f.h) - (V.y - 8)) > 10) continue;
      f.taken = true;
      if (this.r() < 0.5) {
        const pts = RARITY[findByKey(f.key || this.pickKey(false)).rarity].points;
        this.points.vis += pts;
      }
    }
  }

  surfOrGround(x, y) {
    const s = ['g', ...this.ledges].map((on) => this.surfY(on, x)).filter((v) => v != null && Math.abs(v - y) < 3);
    return s.length ? s[0] : y;
  }

  follow(dt, snap = false) {
    const R = this.rider;
    // the faster you go, the more of the hill ahead you see
    // (with a chaser behind: the rider moves over, so it can be seen coming)
    const chased = this.chase && ['appear', 'chase', 'cheer'].includes(this.chase.phase);
    this.lead = lerp(this.lead ?? 0.3, chased ? 0.4 : 0.3 - 0.1 * clamp((R.v - 100) / 120, 0, 1), snap ? 1 : 1 - Math.exp(-dt * (chased ? 4 : 1.5)));
    const tx = R.x - this.fieldW * this.lead;
    // the ground about 60% down the screen, but the rider never too near the top (the Big Jump)
    const ty = Math.min(this.groundAt(R.x) - this.fieldH * 0.6, R.y - this.fieldH * 0.3);
    this.camX = tx;
    this.camY = snap ? lerp(this.camY, ty, 0.2) : lerp(this.camY, ty, 1 - Math.exp(-dt * 4));
    // the landing meter shows on the way down from the Big Jump
    if (this.big && !this.big.landed && R.vy > 20 && !this.meter) this.meter = { at: this.t, zone: null };
  }

  finish() {
    if (this.chase?.over()) this.escaped();
    this.done = true;
    this.phase = 'over'; this.overAt = this.t;
    this.newBest = this.points.kid > this.best;
    if (this.newBest) this.best = this.points.kid;
    this.showFind = null;
    this.onRun?.({ superRare: this.superRare });
  }

  pop(text, x, y, color, big) {
    // never up under the score bar, and not on top of another word just said
    const near = this.pops.filter((p) => this.t - p.at < 0.5 && Math.abs(p.x - x) < 40).length;
    addPop(this, text, x, Math.max(y - near * 8, this.camY + this.fieldH * 0.2), color, big, 6);
  }

  // ---------- drawing ----------
  draw(ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const W = this.fieldW; const H = this.fieldH; const Z = this.Z;
    const cx = Math.round(this.camX); const cy = Math.round(this.camY);
    const P = (col, x, y, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
    // the sky, the far land and the next hill over, in fine pixels
    if (!this.back) this.back = paintHill(this.hill, { W, H, season: this.season });
    drawHill(ctx, this.back, this.t, this.camX, this.camY);
    // what grows along the back of the hill (the ground covers its foot)
    this.drawProps(ctx, cx, cy, W);
    ctx.setTransform(Z, 0, 0, Z, 0, 0);
    // the ground, column by column: each column of the hill's picture hangs from its top line
    const sl = this.soil || (this.soil = paintSlope(this.hill, { cols: GROUND_FIX[this.hill.id] }));
    const glitter = this.hill.snowy || this.hill.surface === 'stardust';
    for (let sx = 0; sx < W; sx += 1) {
      const wx = cx + sx;
      const gy = Math.round(this.groundAt(wx)) - cy;
      const gap = this.gapAt(wx);
      if (gap) {
        const fill = gap.kind === 'moat' ? '#3b5bdb' : gap.kind === 'gully' ? '#5c3a1e' : '#1864ab';
        const deep = gap.kind === 'moat' ? '#2f46b0' : gap.kind === 'gully' ? '#4a2810' : '#0b3d6e';
        P(deep, sx, gy + 6, 1, H);
        P(fill, sx, gy + 12, 1, 2);
        if (gap.kind === 'moat' && (wx + Math.floor(this.t * 6)) % 7 === 0) P('#91a7ff', sx, gy + 12);
        continue;
      }
      const top = gy - sl.up;
      ctx.drawImage(sl.pic, (((wx % sl.P) + sl.P) % sl.P) * Z, 0, Z, sl.H * Z, sx, top, 1, sl.H);
      if (top + sl.H < H) P(sl.deep, sx, top + sl.H, 1, H - top - sl.H);
      // snow and stardust glitter
      if (glitter && hash1(wx) < 0.04 && ((Math.floor(this.t * 3) + wx) % 5 === 0)) P('#ffffff', sx, gy + 3);
    }
    // the dune runs down into the sea, past the finish
    if (SEA_END[this.hill.id] && cx + W > RUN_LEN + 50) {
      const [foam, shal, mid, sea] = SEA_END[this.hill.id];
      const from = RUN_LEN + 50; const level = Math.round(this.groundAt(from)) - cy;
      for (let sx = Math.max(0, from - cx); sx < W; sx += 1) {
        const wx = cx + sx; const y = level + Math.round(Math.sin(wx * 0.09 + this.t * 1.6) * 0.8); const g = Math.round(this.groundAt(wx)) - cy;
        if (g <= y) continue;
        const deep = g - y; const band = (col, a, b) => { if (deep > a) P(col, sx, y + a, 1, Math.min(b, deep) - a); };
        band(foam, 0, 1); band(shal, 1, 4); band(mid, 4, 10); band(sea, 10, H);
        if (deep > 21 && (wx + Math.floor(this.t * 5)) % 23 < 6) P(shal, sx, y + 6 + (Math.floor(wx / 23) % 3) * 7);
      }
    }
    // ramp lips: a bright cap and chevrons, so the jump can be seen coming
    for (const p of this.ramps) {
      const lx = p.x + p.w - cx; if (lx < -20 || lx > W + 20) continue;
      const ly = Math.round(this.groundAt(p.x + p.w)) - cy;
      P(INK, lx - 4, ly - 1, 6, 1); P(p.big ? '#ff922b' : '#ffd43b', lx - 4, ly, 6, 2); P(INK, lx + 1, ly, 1, 6);
      for (let i = 0; i < 3; i += 1) { const ax = p.x - 14 + i * 5 - cx; const ay = Math.round(this.groundAt(p.x - 14 + i * 5)) - cy + 5; P('#ffffff', ax, ay, 1, 1); P('#ffffff', ax + 1, ay + 1, 1, 1); P('#ffffff', ax, ay + 2, 1, 1); }
    }
    // twist things on the ground
    this.drawTwist(ctx, cx, cy, P);
    // ledges: the high line and the top line
    for (const l of this.ledges) {
      if (l.x1 < cx || l.x0 > cx + W) continue;
      for (let x = Math.max(l.x0, cx); x <= Math.min(l.x1, cx + W); x += 1) {
        const y = Math.round(this.groundAt(x) - l.lift) - cy; const sx = x - cx;
        const [top, mid, dark] = LEDGE[this.hill.id] || LEDGE['bg-meadow'];
        P(top, sx, y, 1, 1); P(mid, sx, y + 1, 1, 3); P(dark, sx, y + 4, 1, 1);
        if ((x - l.x0) % 9 === 0) P(dark, sx, y + 1, 1, 3);
      }
      // posts under it
      for (const x of [l.x0 + 6, l.x1 - 6, ...(l.x1 - l.x0 > 150 ? [Math.round((l.x0 + l.x1) / 2)] : [])]) {
        const y = Math.round(this.groundAt(x) - l.lift) - cy; const sx = x - cx;
        const [, , dark] = LEDGE[this.hill.id] || LEDGE['bg-meadow'];
        P(dark, sx - 1, y + 5, 2, l.lift - 4);
      }
    }
    // things in the way
    for (const z of this.hazards) {
      if (z.x < cx - 12 || z.x > cx + W + 12 || z.smashed) continue;
      const sy = z.surf ? this.groundAt(z.x) - z.surf.lift : this.groundAt(z.x);
      const hx = Math.round(z.x - cx); const hy = Math.round(sy - cy);
      P('rgba(27,20,48,0.3)', hx - 5, hy, 11, 1); // its shadow
      outlined(P, (Q) => drawHazard(Q, z, hx, hy, this.t, this.hill));
    }
    this.drawBarrels(ctx, cx, cy, P);
    // finds
    const pics = this.pics || (this.pics = new Map());
    const rim = DARK.has(this.hill.id) ? '#fff3bf' : null;
    const pic = (key) => { if (!pics.has(`r${key}`)) pics.set(`r${key}`, cellsPic(findCells(findByKey(key)), rim)); return pics.get(`r${key}`); };
    const drawFind = (f) => {
      if (f.got || f.taken) return;
      const fy = f.star ? this.groundAt(f.x) - f.h : this.thingY(f.surf, f.x, f.h);
      const sx = Math.round(f.x - cx); const sy = Math.round(fy - cy);
      if (sx < -10 || sx > W + 10) return;
      const tw = Math.floor(this.t * 6 + f.x) % 6;
      if (f.buried) { // just a glint in the snow
        P('#ffffff', sx, sy - 1); if (tw < 3) { P('#ffffff', sx - 1, sy - 1); P('#ffffff', sx + 1, sy - 1); P('#ffffff', sx, sy - 2); }
        return;
      }
      const bob = Math.round(Math.sin(this.t * 3 + f.x) * (f.h > 6 ? 1 : 0));
      if (f.star) { for (let i = 1; i < 8; i += 1) P(i < 3 ? '#fff3bf' : '#ffd43b', sx + i, sy - Math.round(i * 0.95), 1, 1); }
      // sparkle frame: gold for rich spots, a ? for a mystery
      const glow = f.big ? '#ffd43b' : f.rich ? '#fff3bf' : null;
      if (glow && tw < 4) { P(glow, sx - 7, sy - 5 + bob); P(glow, sx + 6, sy - 6 + bob); P(glow, sx, sy - 11 + bob); }
      if (f.mystery || f.big) drawBag(P, sx, sy + bob, true, this.hill, f.big); // a surprise until it's grabbed
      else ctx.drawImage(pic(f.key), sx - 6, sy - 10 + bob);
    };
    for (const f of this.finds) drawFind(f);
    for (const s of this.stars) drawFind(s.find);
    if (this.big && !this.big.find.got) drawFind(this.big.find);
    if (this.loose) ctx.drawImage(pic(this.loose.find.key), Math.round(this.loose.x - cx - 6), Math.round(this.loose.y - cy - 6));
    // the visitor and the kid on their sleds
    const V = this.visPos;
    if (this.phase === 'play' || this.phase === 'over') this.drawRider(ctx, this.visP, V.x - cx, V.y - cy, this.visTier, V.tumble ? this.t * 2 : 0, P);
    else this.drawRider(ctx, this.visP, this.rider.x - 22 - cx, this.groundAt(this.rider.x - 22) - cy, this.visTier, 0, P);
    const R = this.rider;
    this.drawChaser(ctx, cx, cy, P);
    if (R.tk) for (const sp of R.tk.spark) { const k = (this.t - sp.at) / 0.5; P(k < 0.5 ? '#fff3bf' : '#ffd43b', sp.x - cx - Math.round(k * 4), sp.y - cy + Math.round(k * 3)); }
    if (R.barrel > 0) this.drawRolling(ctx, this.kidP, Math.round(R.x - cx), Math.round(R.y - cy), P);
    else this.drawRider(ctx, this.kidP, R.x - cx, R.y - cy, this.tier, R.tumble > 0 ? R.spin : 0, P, R.swing, R.tk);
    for (const q of this.bits) { const k = this.t - q.at; const x = q.x + q.vx * k - cx; const y = q.y + q.vy * k + 170 * k * k - cy; P(INK, x - 1, y - 1, q.w + 2, 3); P(PR.tar[3 + q.c], x, y, q.w, 1); }
    if (R.swing) { const v = this.vines.find((n) => n.gap.x1 + 12 === R.swing.x1); if (v) { const top = Math.round(this.groundAt(v.x) - 60 - cy); drawLine(P, v.x - cx, top, R.x - cx, R.y - 20 - cy, '#2b8a3e'); } }
    // the finish line
    const fx = RUN_LEN - cx;
    if (fx > -4 && fx < W + 4) { const fy = Math.round(this.groundAt(RUN_LEN)) - cy; for (let y = 0; y < 26; y += 1) P(y % 4 < 2 ? '#ffffff' : INK, fx, fy - y); for (let i = 0; i < 6; i += 1) for (let j = 0; j < 4; j += 1) P((i + j) % 2 ? '#ffffff' : INK, fx + 1 + i, fy - 26 + j); }
    // weather: snow falls on snowy hills, bubbles rise in the sea
    this.drawWeather(P, W, H);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** Smugglers' Slide: the open barrels, and the coins. */
  drawBarrels(ctx, cx, cy, P) {
    const W = this.fieldW;
    for (const b of this.tubs) {
      const sx = Math.round(b.x - cx); if (b.used || sx < -24 || sx > W + 24) continue;
      const y = Math.round(this.groundAt(b.x)) - cy;
      P('rgba(27,20,48,0.3)', sx - 9, y, 21, 1);
      outlined(P, (Q) => drawTub(Q, sx, y));
      // arrows hop over it: this one is for diving into
      const hop = Math.floor(this.t * 5) % 3;
      outlined(P, (Q) => { for (let i = 0; i < 4; i += 1) Q('#ffd43b', sx - 3 + i, y - 24 + i + hop, 7 - 2 * i, 1); });
    }
    for (const c of this.coins) {
      const sx = Math.round(c.x - cx); if (sx < -8 || sx > W + 8) continue;
      const y = Math.round(this.groundAt(c.x) - c.h) - cy;
      if (c.got) { const k = (this.t - c.got) / 0.35; if (k < 1) { const d = Math.round(2 + k * 6); for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) P('#fff0a0', sx + dx, y - 3 + dy); } continue; }
      if (c.tooth) { outlined(P, (Q) => { Q(PR.gold[3], sx - 2, y - 7, 5, 4); Q(PR.gold[4], sx - 2, y - 7, 2, 3); Q(PR.gold[3], sx - 2, y - 3, 2, 3); Q(PR.gold[2], sx + 1, y - 3, 2, 3); Q(PR.gold[2], sx + 2, y - 6, 1, 3); }); if (Math.floor(this.t * 5) % 3 === 0) { P('#ffffff', sx - 4, y - 9); P('#ffffff', sx + 5, y - 5); } continue; }
      // a doubloon, turning
      const half = [3, 2, 0, 2][Math.floor(this.t * 7 + c.x * 0.07) % 4];
      outlined(P, (Q) => { for (let j = -3; j <= 3; j += 1) { const w = half - (Math.abs(j) === 3 && half > 1 ? (half === 3 ? 2 : 1) : Math.abs(j) === 2 && half === 3 ? 1 : 0); Q(j === 3 ? PR.gold[2] : PR.gold[3], sx - w, y - 4 + j, w * 2 + 1, 1); if (j < 3) Q(PR.gold[4], sx - w, y - 4 + j); if (w && j > -3) Q(PR.gold[2], sx + w, y - 4 + j); } });
      if (half === 3) { P(PR.gold[1], sx, y - 6, 1, 5); P(PR.gold[1], sx - 1, y - 4, 3, 1); }
    }
  }

  /** The buddy rolling in a barrel: the round end turns, hoop and staves and all, and the buddy peeks out of the top. */
  drawRolling(ctx, p, x, y, P) {
    p.paint(this.t);
    const bob = Math.round(Math.abs(Math.sin(this.t * 14)));
    ctx.drawImage(p.pic, x - 12, y - FEET - 16 - bob);
    const a = (this.rider.x / 11) % (Math.PI * 2); const c = Math.cos(a); const s = Math.sin(a); const cy = y - 11 - bob; const T = PR.tar;
    outlined(P, (Q) => {
      for (let j = -10; j <= 10; j += 1) for (let i = -10; i <= 10; i += 1) {
        const d = Math.hypot(i, j); if (d > 10.4) continue;
        const l = -(i * 0.5 + j * 0.85) / 10; // lit from the upper left
        if (d > 8.4) { Q(PR.iron[l > 0.45 ? 4 : l > -0.2 ? 3 : 2], x + i, cy + j); continue; }
        if (d > 7.4) { Q(T[2], x + i, cy + j); continue; }
        const u = i * c + j * s; const v = -i * s + j * c; const seam = ((Math.round(u) % 4) + 4) % 4 === 0;
        Q(Math.hypot(u - 2, v) < 1.5 ? T[1] : seam ? T[3] : T[l > 0.3 ? 6 : l > -0.35 ? 5 : 4], x + i, cy + j);
      }
    });
    // the last second: it shakes and cracks
    if (this.rider.barrel < 1 && Math.floor(this.t * 12) % 2) { P(INK, x - 4, cy - 5, 1, 3); P(INK, x - 3, cy - 3, 3, 1); P(INK, x, cy - 3, 1, 4); P(INK, x + 1, cy + 1, 4, 1); }
    for (let i = 0; i < 4; i += 1) P(PR.sand[5], x - 13 - i * 4 - Math.round((this.t * 40 + i * 7) % 5), y - 1 - ((i * 5 + Math.floor(this.t * 20)) % 5));
  }

  drawProps(ctx, cx, cy, W) {
    const Z = this.Z; const props = this.hill.props; const step = 46;
    const first = Math.floor(cx / step) - 1;
    for (let i = first; i < first + W / step + 3; i += 1) {
      const h = hash1(i * 7.3 + 1);
      if (h < 0.25) continue;
      const wx = Math.round(i * step + h * 20);
      if (this.gapAt(wx) || this.onRamp(wx)) continue;
      drawHillProp(ctx, this.back, props[((i % props.length) + props.length) % props.length], i, (wx - cx) * Z, Math.round(this.groundAt(wx) - cy) * Z, this.t);
    }
  }

  drawTwist(ctx, cx, cy, P) {
    const at = (x) => Math.round(this.groundAt(x)) - cy;
    for (const p of this.piles) {
      const sx = p.x - cx; if (sx < -10 || sx > this.fieldW + 10) continue;
      const y = at(p.x);
      const cols = this.hill.snowy ? ['#ffffff', '#dbe4ee', '#b8cce0'] : this.season === 'autumn' ? ['#f08c00', '#d9480f', '#ffd43b'] : ['#e9c46a', '#c9a227', '#f4dfa0'];
      if (p.burst) { const a = (this.t - p.burst) / 0.6; if (a < 1) for (let i = 0; i < 10; i += 1) P(cols[i % 3], sx + Math.round(Math.cos(i) * 12 * a), y - 4 - Math.round(Math.abs(Math.sin(i * 1.7)) * 14 * a)); P(cols[1], sx - 4, y - 1, 9, 1); continue; }
      for (let r = 0; r < 6; r += 1) P(cols[r % 2], sx - 6 + r, y - r, 13 - 2 * r, 1);
      P(cols[2], sx - 2, y - 4); P(cols[2], sx + 2, y - 2);
    }
    for (const v of this.vents) {
      const sx = v.x - cx; if (sx < -10 || sx > this.fieldW + 10) continue;
      const y = at(v.x);
      P('#212529', sx - 4, y - 1, 9, 2); P('#ff6b1a', sx - 1, y - 1, 3, 1);
      const ph = (this.t + v.ph) % 2.4;
      if (ph < 0.8) for (let i = 0; i < 14; i += 1) { const yy = y - 3 - i * 2 - Math.round((ph * 30) % 2); P(i % 3 ? '#f1f3f5' : '#ced4da', sx - 2 + Math.round(Math.sin(i + this.t * 9) * (1 + i / 4)), yy, 3, 2); }
      else if (ph > 2.0) P('#f1f3f5', sx, y - 4 - Math.round((ph - 2) * 10)); // a warning wisp before it puffs
    }
    for (const b of this.bubbles) {
      const sx = b.x - cx; if (sx < -14 || sx > this.fieldW + 14) continue;
      const y = at(b.x);
      for (let i = 0; i < 12; i += 1) { const yy = y - ((i * 9 + Math.floor(this.t * 40)) % 90); P('#d0ebff', sx - 6 + ((i * 5) % 12), yy, 2, 2); P('#ffffff', sx - 6 + ((i * 5) % 12), yy); }
    }
    for (const v of this.vines) {
      const sx = v.x - cx; if (sx < -30 || sx > this.fieldW + 30) continue;
      const top = at(v.x) - 60;
      if (!(this.rider.swing && this.rider.swing.x1 === v.gap.x1 + 12)) for (let y = 0; y < 34; y += 1) P(y % 5 === 0 ? '#69db7c' : '#2b8a3e', sx + Math.round(Math.sin(this.t * 2 + y / 8) * y / 12), top + y);
      P('#2b8a3e', sx - 30, top - 2, 60, 2); P('#5c940d', sx - 30, top, 60, 1);
    }
    for (const p of this.puddles) {
      for (let x = p.x0; x <= p.x1; x += 1) { const sx = x - cx; if (sx < 0 || sx > this.fieldW) continue; P('#5c3a1e', sx, at(x) - 1, 1, 2); if ((x + Math.floor(this.t * 4)) % 6 === 0) P('#a0703f', sx, at(x) - 1); }
    }
  }

  drawWeather(P, W, H) {
    if (this.hill.snowy && (this.season === 'winter' || this.snow === 'powder')) {
      for (let i = 0; i < 40; i += 1) {
        const x = Math.round(((i * 53 + this.t * (10 + (i % 5) * 3) - this.camX * 0.6) % W + W) % W);
        const y = Math.round(((i * 37 + this.t * (14 + (i % 4) * 4)) % H + H) % H);
        P(i % 3 ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.8)', x, y);
      }
    }
    // the west: wisps of sand blowing up the dunes
    if (this.hill.id === 'bg-west') for (let i = 0; i < 10; i += 1) { const x = Math.round(((i * 89 - this.t * (50 + (i % 3) * 14) - this.camX * 0.8) % W + W) % W); const y = Math.round(H * 0.45 + ((i * 47) % Math.round(H * 0.5))); P('rgba(248,220,180,0.5)', x, y, 3 + (i % 3) * 2, 1); }
    // Zion: the cottonwoods' white fluff drifts down the canyon (gold leaves in autumn)
    if (this.hill.id === 'bg-zion' && this.season !== 'winter') for (let i = 0; i < 12; i += 1) { const x = Math.round(((i * 71 - this.t * (9 + (i % 4) * 3) - this.camX * 0.7) % W + W) % W); const y = Math.round(((i * 41 + this.t * (5 + (i % 3) * 2) + Math.sin(this.t * 1.4 + i) * 5) % (H * 0.8) + H * 0.8) % (H * 0.8)); const gold = this.season === 'autumn'; P(gold ? (i % 2 ? '#fadc74' : '#eebe48') : 'rgba(255,255,255,0.85)', x, y, i % 3 ? 1 : 2, 1); if (gold && i % 3 === 0) P('#d09a34', x + 1, y + 1); }
    // the Keys: pelicans gliding by in a line, the way they really do
    if (this.hill.id === 'bg-keys') for (let i = 0; i < 4; i += 1) {
      const x = Math.round((((this.t * 13 - this.camX * 0.05 - i * 15) % (W + 160)) + W + 160) % (W + 160)) - 40; const y = Math.round(H * 0.2 + i * 2 + Math.sin(this.t * 0.9 - i * 0.5) * 3);
      const up = (this.t * 0.7 - i * 0.12) % 3 < 0.7 && Math.floor(this.t * 6) % 2; // (a few flaps, then a long glide)
      PELICAN_FLY[up ? 1 : 0].forEach((row, j) => { for (let k = 0; k < row.length; k += 1) if (row[k] !== '.') P(PELICAN_COLS[row[k]], x + k, y + j); });
    }
    // Buccaneer Bay: two macaws flying over, wing to wing (they pair up for life)
    if (this.hill.id === 'bg-pirate') for (let i = 0; i < 2; i += 1) {
      const x = Math.round((((this.t * 26 - this.camX * 0.06 - i * 15) % (W + 260)) + W + 260) % (W + 260)) - 40; const y = Math.round(H * 0.24 + i * 6 + Math.sin(this.t * 1.3 - i) * 4);
      MACAW_FLY[(Math.floor(this.t * 7) + i) % 2].forEach((row, j) => { for (let k = 0; k < row.length; k += 1) if (row[k] !== '.') P(MACAW_COLS[row[k]], x + k, y + j); });
    }
    if (this.hill.id === 'bg-ocean') for (let i = 0; i < 14; i += 1) P('rgba(165,216,255,0.5)', Math.round(((i * 71 - this.camX * 0.4) % W + W) % W), Math.round(((i * 29 - this.t * 16) % H + H) % H), 1, 1);
  }

  drawRider(ctx, p, x, y, tier, spin, P, swing = null, tk = null) {
    x = Math.round(x); y = Math.round(y);
    p.paint(this.t);
    if (tk && (tk.flip % 1 || tk.spin % 1)) { this.drawTrick(ctx, p, x, y, tier, tk); return; }
    // the sled under the buddy, following the slope a little
    const s = this.base.slope(x + this.camX);
    if (!swing) outlined(P, (Q) => (this.twist === 'barrels' ? drawLid : drawSled)(Q, x, y, tier, spin ? 0 : s));
    ctx.save();
    if (spin) {
      const turn = Math.floor(spin * 8) % 4;
      ctx.translate(x, y - 10); ctx.rotate((turn * Math.PI) / 2); ctx.drawImage(p.pic, -12, -14);
    } else ctx.drawImage(p.pic, x - 12, y - FEET - 3);
    ctx.restore();
  }

  /** The sled and rider mid-trick: a flip turns them together in 45 degree steps; a spin seen side-on squashes and mirrors. */
  drawTrick(ctx, p, x, y, tier, tk) {
    const c = this.trickCanvas || (this.trickCanvas = document.createElement('canvas'));
    c.width = 44; c.height = 44;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    const Q = (col, xx, yy, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(Math.round(xx), Math.round(yy), w, h); };
    outlined(Q, (q) => (this.twist === 'barrels' ? drawLid : drawSled)(q, 22, 32, tier, 0));
    g.drawImage(p.pic, 22 - 12, 32 - FEET - 3);
    const turn = Math.round(-tk.flip * 8) / 8; // a backflip turns back (anticlockwise, the sled heading right)
    const sx = [1, 0.5, 0.15, -0.5, -1, -0.5, 0.15, 0.5][Math.floor((tk.spin % 1) * 8) % 8];
    ctx.save(); ctx.imageSmoothingEnabled = false;
    ctx.translate(x, y - 10); ctx.rotate(turn * Math.PI * 2); ctx.scale(sx, 1);
    ctx.drawImage(c, -22, -22);
    ctx.restore();
  }

  // ---------- the HUD ----------
  drawHud(ctx, scale) {
    const S = scale; const W = this.vW * S; const H = this.vH * S; const k = S / this.zoom;
    const X = (x) => (x - this.camX) * k; const Y = (y) => (y - this.camY) * k;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const text = (s, x, y, px, color = '#ffffff') => {
      ctx.font = `${Math.round(px)}px "Jersey 10", monospace`;
      ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, px / 7); ctx.strokeStyle = INK;
      ctx.strokeText(s, x, y); ctx.fillStyle = color; ctx.fillText(s, x, y);
    };
    const u = S * 4;
    const R = this.rider;
    // points and the way down
    const top = (this.barH || 0) * S; // clear of the title bar and the Done button
    ctx.textAlign = 'left'; text(`${this.kidP.name} ${this.points.kid}`, u, top + u * 1.4, u * 1.5, '#ffd43b');
    ctx.textAlign = 'right'; text(`${this.visP.name} ${this.points.vis}`, W - u, top + u * 1.4, u * 1.5, '#ffffff');
    ctx.textAlign = 'center';
    const bw = W * 0.36; const bx = W / 2 - bw / 2; const by = u * 0.9; const bh = u * 0.9;
    ctx.fillStyle = 'rgba(27,20,48,0.55)'; ctx.fillRect(bx, by, bw, bh);
    const prog = clamp(R.x / RUN_LEN, 0, 1);
    ctx.fillStyle = '#74c0fc'; ctx.fillRect(bx, by, bw * prog, bh);
    ctx.fillStyle = '#ffd43b'; ctx.fillRect(bx + bw * (BIG_AT / RUN_LEN) - S * 0.5, by - S, S, bh + 2 * S);
    ctx.strokeStyle = INK; ctx.lineWidth = S * 0.5; ctx.strokeRect(bx, by, bw, bh);
    text(this.hill.name, W / 2, by + bh + u * 0.9, u * 1.05, '#ffffff');
    const C = this.chase;
    if (C && this.phase === 'play' && (C.phase === 'appear' || C.phase === 'chase')) {
      const pulse = Math.floor(this.t * 4) % 2;
      text(`${C.c.name} chase! 2x speed  +${this.chasePts}`, W / 2, by + bh + u * 3.4, u * 1.3, pulse ? '#ff8787' : '#ffc9c9');
      if (C.attack === 'tell') text('JUMP!', W / 2, W > u * 40 ? H * 0.8 : Math.min(H * 0.8, H - u * 8.6), u * 3, pulse ? '#ffffff' : '#ffe066');
      // still off the left edge: an arrow so it can be seen coming
      if (X(this.ch.x) < u) text('◀ !', u * 2.2, Y(this.groundAt(this.camX)) - u * 2, u * 1.8, '#ff8787');
    }
    if (this.streak >= 2 && this.phase === 'play') text(`Streak x${this.streak}${this.streak >= STREAK_FINE ? ' ★★' : ''}`, W / 2, by + bh + u * 2.2, u * 1.1, '#d0bfff');
    // a good sled's glint: a rare find is coming up off the edge of the screen
    if (this.tier >= 2 && this.phase === 'play') {
      const ahead = [...this.finds, ...(this.big ? [this.big.find] : [])].find((f) => !f.got && !f.taken && f.rich && f.x > this.camX + this.fieldW && f.x < this.camX + this.fieldW * 1.8);
      if (ahead && Math.floor(this.t * 3) % 2) { const yy = clamp(Y(this.thingY(ahead.surf, ahead.x, ahead.h)), u * 4, H - u * 3); text('✦ ▶', W - u * 2.2, yy, u * 1.6, '#ffd43b'); }
    }
    // words said over the riders: never up in the score bar, and one that would lie on an older one goes under it
    const said = [];
    for (const p of this.pops) {
      const age = (this.t - p.at) / 1.4; const px = u * (p.big ? 1.9 : 1.3);
      ctx.font = `${Math.round(px)}px "Jersey 10", monospace`;
      const x = clamp(X(p.x), 26 * S, W - 26 * S); const half = ctx.measureText(p.text).width / 2 + u * 0.3;
      let y = Math.max(u * (C ? 6.9 : 5.5), top + u * 3.4, Y(p.y) - age * 8 * S);
      for (const q of said.sort((a, b) => a.y - b.y)) if (Math.abs(q.x - x) < q.half + half && Math.abs(q.y - y) < (q.px + px) * 0.45) y = q.y + (q.px + px) * 0.45;
      said.push({ x, y, half, px });
      ctx.globalAlpha = Math.min(1, (1 - age) * 3);
      text(p.text, x, y, px, p.color);
      ctx.globalAlpha = 1;
    }
    // the landing meter
    if (this.meter) {
      const m = this.meter.zone ? this.meter.m : needle(this.t - this.meter.at, 0.55);
      const mw = u * 16; const mh = u * 1.5; const mx = W / 2 - mw / 2; const my = H * 0.72;
      drawMeter(ctx, (v) => zoneAt(v, 0.12, 0.3), m, mx, my, mw, mh, S);
      text(this.meter.zone ? { green: 'Perfect!', yellow: 'Good', red: 'Oops!' }[this.meter.zone] : 'TAP to land!', W / 2, my - u * 1.2, u * 1.6, this.meter.zone === 'green' ? '#b2f2bb' : '#ffffff');
    }
    // a find card, down on the snow: off the hill's name, the streak and the riders
    const c = this.showFind;
    if (c && this.phase === 'play') {
      const ch = u * 5; const cx = u * 0.6; const cy = H - ch - u * 1.8; const z = Math.floor(ch * 0.8 / 12);
      const name = `${c.find.name}${c.find.rarity === 'super' ? ' · SUPER RARE!' : c.find.rarity === 'rare' ? ' · RARE!' : ''}`;
      const how = `${CONDITIONS[c.q].stars} ${CONDITIONS[c.q].name} · ${fmtSize(c.inches)}${c.cls === 'trophy' ? ' 🏆' : ''} · +${c.points}`;
      // as wide as its words (smaller words if they still don't fit; on a wide screen it stays left of "JUMP!")
      const wide = (s, px) => { ctx.font = `${Math.round(px)}px "Jersey 10", monospace`; return ctx.measureText(s).width; };
      const pre = 12 * z + u * 1.2; const most = W > u * 40 ? W / 2 - u * 5.2 : W - u * 1.6;
      const cw = clamp(pre + Math.max(wide(name, u * 1.2), wide(how, u)) + u * 0.8, Math.min(W * 0.46, most), most);
      const fit = (s, px) => px * Math.min(1, (cw - pre - u * 0.6) / wide(s, px));
      ctx.fillStyle = 'rgba(27,20,48,0.95)'; ctx.fillRect(cx, cy, cw, ch);
      ctx.strokeStyle = c.find.rarity === 'super' ? '#ff8cc6' : c.find.rarity === 'rare' ? '#ffd43b' : '#74c0fc'; ctx.lineWidth = S; ctx.strokeRect(cx, cy, cw, ch);
      ctx.imageSmoothingEnabled = false;
      const pics = this.pics || (this.pics = new Map());
      if (!pics.has(c.key)) pics.set(c.key, cellsPic(findCells(c.find)));
      ctx.drawImage(pics.get(c.key), cx + u * 0.6, cy + ch / 2 - 6 * z, 12 * z, 12 * z);
      ctx.textAlign = 'left';
      const tx = cx + pre;
      text(name, tx, cy + ch * 0.32, fit(name, u * 1.2), c.find.rarity === 'common' ? '#ffffff' : '#ffd43b');
      text(how, tx, cy + ch * 0.7, fit(how, u), '#e9ecef');
      ctx.textAlign = 'center';
      if (c.record) {
        const label = { new: 'NEW FIND!', better: 'BETTER ★!', bigger: 'BIGGEST YET!' }[c.record];
        const rw = u * 8.5; const rh = u * 1.6; const rx = cx + cw - rw + u * 0.4; const ry = cy + ch - u * 0.4;
        ctx.fillStyle = '#2f9e44'; ctx.fillRect(rx, ry, rw, rh); ctx.strokeStyle = INK; ctx.lineWidth = S * 0.6; ctx.strokeRect(rx, ry, rw, rh);
        text(label, rx + rw / 2, ry + rh / 2, u * 0.95, '#ffffff');
      }
    }
    // before the run: today's snow, the find of the day and the hill's twist
    if (this.phase === 'ready') {
      const cw = Math.min(W * 0.86, u * 40); const ch = u * 13; const cx = W / 2 - cw / 2; const cy = H * 0.42 - ch / 2;
      ctx.fillStyle = 'rgba(27,20,48,0.96)'; ctx.fillRect(cx, cy, cw, ch);
      ctx.strokeStyle = '#74c0fc'; ctx.lineWidth = S; ctx.strokeRect(cx, cy, cw, ch);
      const fod = findByKey(this.today);
      text(`${this.words.emoji} Today: ${this.words.name}`, W / 2, cy + u * 1.8, u * 1.6, '#ffffff');
      text(`Find of the day: ${fod.name}`, W / 2, cy + u * 3.9, u * 1.3, '#ffd43b');
      text(TWIST_TIPS[this.twist], W / 2, cy + u * 5.9, u * 1.15, '#d0ebff');
      text('Tap to jump · hold over a ramp for big air', W / 2, cy + u * 7.6, u * 1.15, '#ffffff');
      text('In the air: tap to spin · hold to backflip', W / 2, cy + u * 9.1, u * 1.15, '#ffe066');
      if (Math.floor(this.t * 2) % 3) text(this.locked ? "That's all our games today!" : 'Tap to go!', W / 2, cy + u * 10.9, u * 1.4, '#ffd43b');
    }
    // the end of the run: everything found
    if (this.phase === 'over' && this.t - this.overAt > 0.3) {
      const mine = this.haul.filter((h) => !h.dropped);
      const cw = Math.min(W * 0.9, u * 44); const ch = u * ((mine.length ? 16.2 : 10) + (this.chase ? 1.8 : 0)); const cx = W / 2 - cw / 2; const cy = H * 0.45 - ch / 2;
      ctx.fillStyle = 'rgba(27,20,48,0.96)'; ctx.fillRect(cx, cy, cw, ch);
      ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = S; ctx.strokeRect(cx, cy, cw, ch);
      text(`Bottom of the hill! ${this.points.kid} points`, W / 2, cy + u * 1.8, u * 2.1, '#ffd43b');
      text(`${mine.length} finds${this.records ? ` · ${this.records} new in your finds book` : ''}${this.doubloons ? ` · ${this.doubloons} doubloon${this.doubloons > 1 ? 's' : ''}` : ''} · ${this.visP.name} got ${this.points.vis}`, W / 2, cy + u * 3.8, u * 1.25, '#e9ecef');
      if (this.chase) text(this.chase.hits ? `${chaserWords(this.chase.c, 'The')} got you! -${SLED_SCORE.hit}, but +${this.chasePts} while you ran` : `You outran ${chaserWords(this.chase.c)}! +${this.chasePts}`, W / 2, cy + ch - u * 5.2, u * 1.15, this.chase.hits ? '#ffc9c9' : '#b2f2bb');
      // the finds in a row, best first
      // one of each kind, best first, with how many
      const kinds = new Map();
      for (const h of [...mine].sort((a, b) => b.points - a.points)) { const k = kinds.get(h.key); if (k) { k.n += 1; k.isNew = k.isNew || h.record === 'new'; } else kinds.set(h.key, { h, n: 1, isNew: h.record === 'new' }); }
      const show = [...kinds.values()].slice(0, 9);
      const fit = (cw - u * 2) / Math.max(1, show.length);
      const z = Math.max(2, Math.min(Math.floor(u * 0.45), Math.floor((fit - u * 0.4) / 12))); const gap = 12 * z + u * 0.4; const x0 = W / 2 - (show.length * gap) / 2 + u * 0.2;
      const pics = this.pics || (this.pics = new Map());
      ctx.imageSmoothingEnabled = false;
      show.forEach(({ h, n, isNew }, i) => {
        if (!pics.has(h.key)) pics.set(h.key, cellsPic(findCells(h.find)));
        ctx.drawImage(pics.get(h.key), x0 + i * gap, cy + u * 5, 12 * z, 12 * z);
        if (n > 1) text(`x${n}`, x0 + i * gap + 10 * z, cy + u * 5 + 11 * z, u * 0.9, '#ffffff');
        if (isNew) text('NEW', x0 + i * gap + 6 * z, cy + u * 5 + 12 * z + u * 0.6, u * 0.9, '#b2f2bb');
      });
      const yy = cy + ch - u * 3.4;
      text(this.newBest ? 'New best!' : `Best ${this.best} points`, W / 2, yy, u * 1.5, this.newBest ? '#b2f2bb' : '#e9ecef');
      if (this.t - this.overAt > 1.2) text('Tap to sled again', W / 2, yy + u * 2, u * 1.3, '#ffffff');
    }
  }
}

/** What a goblin rock says when a sled lands on its hat. */
const GOBLIN_SAYS = ['My hat!', 'Excuse me?!', 'I was asleep!', 'Rude!', 'Ow! Again!', 'Hey!!'];
/** What the napping skeleton says when a sled runs into it. */
const NAP_SAYS = ['Hey! My nap!', 'Mind my ribs!', 'Five more years...', 'Is it Monday?', 'I was dreaming of soup!', 'Who took my foot?'];
/** Hills that run down into the sea past the finish: [foam, shallows, water, deeper]. */
const SEA_END = { 'bg-keys': ['#fffdf4', '#a4ece0', '#54d0cc', '#24a8bc'], 'bg-pirate': [PR.sea[7], PR.sea[6], PR.sea[5], PR.sea[4]] };
const SNOWGRIP = { icy: 0.6, powder: 1, slushy: 1.3 };
const LEDGE = {
  'bg-meadow': ['#c98a4b', '#8b5a2b', '#5c3a1e'], 'bg-castle': ['#ced4da', '#868e96', '#495057'], 'bg-sunset': ['#e9d2b4', '#c9a27a', '#8d6e63'],
  'bg-ocean': ['#ff8787', '#f06595', '#a61e4d'], 'bg-volcano': ['#495057', '#343a40', '#212529'], 'bg-rainforest': ['#8ce99a', '#6e4b2a', '#4a3220'],
  'bg-fjord': ['#e7f5ff', '#a5d8ff', '#4dabf7'], 'bg-west': ['#f8cc96', '#c4644a', '#82343a'], 'bg-zion': ['#f8d2ae', '#8c6852', '#4a3236'], 'bg-space': ['#e9ecef', '#adb5bd', '#495057'], 'bg-rainbow': ['#ffffff', '#f1f3f5', '#d0bfff'], 'bg-galaxy': ['#fff3bf', '#ffd43b', '#b8860b'],
  'bg-keys': ['#fff6e6', '#c8b0a0', '#7c6470'], // a sun-bleached dock
  'bg-pirate': [PR.tar[7], PR.tar[4], PR.tar[2]], // a gangway
};

// ---------- art helpers ----------
/** A brown pelican flying to the right, neck tucked in: its wings out for a glide, and up in a flap. */
const PELICAN_FLY = [
  ['..............', '......bbd.....', '.d.bbbllld.ww.', 'ddbbbblllbbwko', '...bbbbbbbbwoo', '.....dddd...o.'],
  ['..dd..........', '...dbl........', '.d..bbll...ww.', 'ddbbbblllbbwko', '...bbbbbbbbwoo', '.....dddd...o.'],
];
const PELICAN_COLS = { b: '#8c6c6c', l: '#b89888', d: '#5c4a60', w: '#fff4e0', k: '#2c2140', o: '#f0b06c' };
/** A scarlet macaw flying to the right, its wings up and down. */
const MACAW_FLY = [
  ['......ybb......', '......rybb.....', '......rryb.....', '.......rrrrww..', 'dbbdrrrrrrrrwk.', '...ddrrrrrrrkk.', '......dddd.....'],
  ['...............', '...............', '.......rrrrww..', 'dbbdrrrrrrrrwk.', '...ddrrrryrrkk.', '......rryyd....', '.....bbyy......', '....bbb........'],
];
const MACAW_COLS = { r: PR.red[2], d: PR.red[1], y: PR.gold[3], b: '#2f7fd0', w: '#fffaec', k: INK };
/** Ground colors where the hill's own ones are hard to read (the galaxy's gold finds on gold). */
const GROUND_FIX = { 'bg-galaxy': ['#ffe066', '#d4a017', '#7a5b00'] };
/** Dark maps: finds get a light rim so they show. */
const DARK = new Set(['bg-volcano', 'bg-space', 'bg-galaxy', 'bg-ocean']);

/** Draws something with a dark outline around it: draw(Q) paints with Q like P, then the outline goes on. */
function outlined(P, draw) {
  const px = new Map();
  draw((col, x, y, w = 1, h = 1) => {
    for (let i = 0; i < w; i += 1) for (let j = 0; j < h; j += 1) px.set(`${Math.round(x) + i},${Math.round(y) + j}`, col);
  });
  const edge = new Set();
  for (const k of px.keys()) {
    const [x, y] = k.split(',').map(Number);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = `${x + dx},${y + dy}`; if (!px.has(n)) edge.add(n); }
  }
  for (const k of edge) { const [x, y] = k.split(',').map(Number); P(INK, x, y); }
  for (const [k, col] of px) { const [x, y] = k.split(',').map(Number); P(col, x, y); }
}

function hash1(n) { const h = Math.sin(n * 127.1 + 311.7) * 43758.5453; return h - Math.floor(h); }


/** A find's picture, 12x12: its 10x10 cells in the middle, with a light rim around them on dark maps. */
function cellsPic(cells, rim = null) {
  const c = document.createElement('canvas'); c.width = 12; c.height = 12;
  const x = c.getContext('2d');
  const on = (i, j) => cells[j]?.[i];
  if (rim) {
    x.fillStyle = rim;
    for (let j = -1; j <= 10; j += 1) for (let i = -1; i <= 10; i += 1) if (!on(i, j) && (on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1))) x.fillRect(i + 1, j + 1, 1, 1);
  }
  cells.forEach((row, j) => row.forEach((col, i) => { if (col) { x.fillStyle = col; x.fillRect(i + 1, j + 1, 1, 1); } }));
  return c;
}

function drawLine(P, x0, y0, x1, y1, col) {
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0)));
  for (let i = 0; i <= n; i += 1) P(col, Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n));
}

/** A find you can't see yet: a little sack (a ? on it for a mystery, a gold star for the Big Jump). */
function drawBag(P, x, y, special, hill, big) {
  const body = big ? '#ffd43b' : special ? '#9775fa' : '#e9c46a'; const dark = big ? '#e67700' : special ? '#5f3dc4' : '#b08a3a';
  P(INK, x - 3, y - 7, 7, 1); P(INK, x - 4, y - 6, 1, 6); P(INK, x + 4, y - 6, 1, 6); P(INK, x - 3, y, 7, 1);
  P(body, x - 3, y - 6, 7, 6); P(dark, x - 3, y - 1, 7, 1); P(dark, x + 2, y - 6, 1, 5);
  P(INK, x - 1, y - 9, 3, 2); P(dark, x, y - 8);
  if (special || big) { P('#ffffff', x - 1, y - 5, 2, 1); P('#ffffff', x + 1, y - 4); P('#ffffff', x, y - 3); P('#ffffff', x, y - 1); }
  else { P('#fff3bf', x - 2, y - 5, 1, 2); }
}

/**
 * The sled (drawn inside outlined(), so it gets a dark outline): a wooden sled on runners with
 * a curled front (1), a red plastic toboggan with a rolled-up front and rope handles (2), and a
 * blue racer on shiny runners with a gold stripe and a fin (3).
 */
function drawSled(P, x, y, tier, slope) {
  const tilt = (dx) => Math.round(dx * clamp(slope, -0.4, 0.4));
  const at = (col, dx, dy, w = 1, h = 1) => P(col, x + dx, y + dy + tilt(dx), w, h);
  if (tier === 1) {
    for (let dx = -8; dx <= 7; dx += 1) { at((dx + 8) % 4 === 3 ? '#8b5a2b' : '#c98a4b', dx, -4); at('#8b5a2b', dx, -3); }
    for (const dx of [-6, -1, 4]) at('#6e4520', dx, -2); // struts
    for (let dx = -8; dx <= 8; dx += 1) at('#495057', dx, -1); // runners
    at('#495057', 9, -2); at('#495057', 10, -3); at('#495057', 10, -4); at('#495057', 9, -5); // the curl
    at('#c98a4b', 8, -5); at('#8b5a2b', 8, -4);
  } else if (tier === 2) {
    for (let dx = -8; dx <= 7; dx += 1) { at('#fa5252', dx, -4); at('#e03131', dx, -3); at('#a61e1e', dx, -2); }
    at('#ff8787', -7, -4, 4, 1);
    at('#e03131', 8, -4); at('#e03131', 8, -5); at('#fa5252', 9, -6); at('#fa5252', 9, -7); at('#e03131', 8, -7); // rolled-up front
    at('#ffd43b', -9, -5); at('#ffd43b', -9, -4); at('#ffd43b', 2, -5); // rope handles
  } else {
    for (let dx = -7; dx <= 7; dx += 1) { at('#1c7ed6', dx, -5); at(dx % 2 ? '#ffd43b' : '#fcc419', dx, -4); at('#1864ab', dx, -3); }
    for (let dx = -8; dx <= 9; dx += 1) at(dx % 3 ? '#dee2e6' : '#ffffff', dx, -1);
    for (const dx of [-5, 0, 5]) at('#adb5bd', dx, -2);
    at('#dee2e6', 10, -2); at('#dee2e6', 11, -3); // runner tips
    at('#1c7ed6', 8, -5); at('#4dabf7', 8, -6); at('#4dabf7', -7, -6); at('#1c7ed6', -7, -7); // nose and fin
  }
}

/** Smugglers' Slide's sled: a barrel lid. Plain boards in an iron hoop (1), painted red with a gold hoop and a rope to hold (2), black with a white skull and gold (3). */
function drawLid(P, x, y, tier, slope) {
  const tilt = (dx) => Math.round(dx * clamp(slope, -0.4, 0.4));
  const T = PR.tar; const R = PR.red; const G = PR.gold; const I = PR.iron;
  const [top, face, seam, rim, rimLo] = [[T[6], T[5], T[3], I[4], I[2]], [R[3], R[2], R[1], G[3], G[1]], [I[2], I[1], I[0], G[4], G[2]]][tier - 1];
  for (let dx = -10; dx <= 10; dx += 1) {
    const e = Math.abs(dx); const y0 = y + tilt(dx);
    if (e < 8) P(top, x + dx, y0 - 5); // the far edge of the round lid
    if (e < 10) P((dx + 20) % 5 === 0 ? seam : face, x + dx, y0 - 4); 
    P((dx + 20) % 5 === 0 && e < 9 ? seam : e > 8 ? rim : face, x + dx, y0 - 3);
    P(dx < 3 ? rim : rimLo, x + dx, y0 - 2);
    if (e < 9) P(rimLo, x + dx, y0 - 1);
  }
  if (tier === 2) { P(PR.sail[3], x + 8, y - 7 + tilt(8), 1, 3); P(PR.sail[1], x + 9, y - 6 + tilt(8), 1, 2); }
  if (tier === 3) { P(PR.bone[4], x + 5, y - 5 + tilt(6), 3, 2); P(INK, x + 5, y - 4 + tilt(6)); P(INK, x + 7, y - 4 + tilt(6)); P(G[4], x - 9, y - 5 + tilt(-9), 2, 1); }
}

/** An open barrel lying on its side on the slide, its dark mouth to the riders. */
function drawTub(P, x, y) {
  const T = PR.tar; const I = PR.iron;
  for (let i = -5; i <= 11; i += 1) {
    const half = 7 + (i > -2 && i < 9 ? 1 : 0); const hoop = i === -3 || i === -2 || i === 7 || i === 8;
    for (let j = -half; j <= half; j += 1) { const k = j / half; const l = k < -0.6 ? 1 : k < 0.1 ? 0 : k < 0.6 ? -1 : -2; P(hoop ? I[l === 1 ? 4 : 3 + Math.min(0, l)] : (j + 8) % 4 === 0 ? T[3] : T[5 + l], x + i, y - 8 + j); }
  }
  for (let j = -7; j <= 7; j += 1) { const w = Math.round(4 * Math.sqrt(1 - (j / 7.6) ** 2)); for (let i = -w; i <= w; i += 1) P(Math.hypot(i / 4, j / 7) > 0.8 ? (j < 0 || i < 0 ? T[7] : T[4]) : j > 3 ? T[2] : T[0], x - 6 + i, y - 8 + j); }
}

/** Something in the way, standing on the surface at (x, y). */
function drawHazard(P, z, x, y, t, hill) {
  const ty = z.type;
  const squish = z.squish && t - z.squish < 0.2 ? 2 : 0;
  const blob = (c1, c2, c3, w = 9, h = 7) => {
    for (let j = 0; j < h; j += 1) { const half = Math.round((w / 2) * Math.sqrt(1 - ((j - h + 0.5) / h) ** 2)); P(c2, x - half, y - h + j, half * 2 + 1, 1); }
    P(c1, x - Math.round(w / 4), y - h + 1, 2, 1); P(c3, x - Math.round(w / 2) + 1, y - 1, w - 1, 1);
  };
  if (ty === 'gumdrop') { const c = ['#ff6b6b', '#69db7c', '#ffd43b', '#4dabf7'][Math.abs(Math.round(z.x / 7)) % 4]; for (let j = 0; j < 7 - squish; j += 1) { const half = Math.round(5 * Math.sqrt(1 - ((j - 6.5 + squish) / 7) ** 2)); P(c, x - half, y - 7 + squish + j, half * 2 + 1, 1); } P('#ffffff', x - 2, y - 5 + squish, 1, 1); P('#ffffff', x + 1, y - 4 + squish); return; }
  if (ty === 'anchor') {
    // an old anchor, one arm dug into the planks, a bit of rope through its ring
    const I = PR.iron; const px = (c, dx, dy, w = 1, h = 1) => P(c, x + dx, y + dy, w, h);
    px(I[3], -1, -15, 3, 1); px(I[3], -2, -14); px(I[2], 2, -14); px(I[2], -1, -13, 3, 1); // the ring
    px(PR.tar[5], -5, -11, 11, 2); px(PR.tar[7], -5, -11, 9, 1); px(PR.tar[3], 5, -11, 1, 2); // the wooden stock
    px(I[3], -1, -12, 2, 11); px(I[4], -1, -12, 1, 10); px(I[1], 1, -9, 1, 8); // the shank
    px(I[3], -6, -4, 2, 2); px(I[3], -5, -3, 3, 2); px(I[4], -7, -6, 1, 3); px(I[4], -8, -5); px(I[3], -5, -6); px(I[2], -3, -2, 7, 2); px(I[2], 3, -3, 3, 2); px(I[2], 5, -4, 2, 2); px(I[3], 7, -6, 1, 3); px(I[2], 8, -5); px(I[2], 5, -6);
    px(PR.sail[3], -3, -14, 1, 2); px(PR.sail[2], -4, -12, 1, 3); px(PR.sail[1], -5, -9, 1, 4); return;
  }
  if (ty === 'crate') {
    // a smugglers' crate: boards, a cross brace, rope round it
    const T = PR.tar; P(T[5], x - 6, y - 11, 13, 11); for (const j of [-8, -5, -2]) P(T[3], x - 5, y + j, 11, 1);
    for (let i = 0; i < 9; i += 1) { P(T[6], x - 4 + i, y - 10 + i); P(T[4], x - 4 + i, y - 9 + i); P(T[6], x + 4 - i, y - 10 + i); }
    P(T[7], x - 6, y - 12, 13, 1); P(T[6], x - 6, y - 11, 1, 11); P(T[7], x - 5, y - 11, 11, 1); P(T[3], x + 6, y - 11, 1, 11); P(T[2], x - 5, y - 1, 12, 1); P(T[4], x - 6, y - 1); P(PR.iron[4], x - 5, y - 10); P(PR.iron[4], x + 5, y - 10); P(PR.iron[4], x - 5, y - 2); P(PR.iron[4], x + 5, y - 2); return;
  }
  if (ty === 'napper') {
    // a skeleton having a nap: hat over its brow, hands on its ribs, one foot up on the other knee
    const B = PR.bone; const up = z.woke ? 0 : Math.floor(t * 1.4 + z.x) % 2; const px = (c, dx, dy, w = 1, h = 1) => P(c, x + dx, y + dy, w, h);
    px(PR.tar[4], -10, -3, 5, 3); px(PR.tar[6], -10, -3, 4, 1); // a sack for a pillow
    px(B[3], -9, -8, 6, 5); px(B[4], -9, -8, 3, 2); px(B[2], -4, -7, 1, 4); px(B[2], -8, -3, 4, 1); px(INK, -7, -5, z.woke ? 2 : 1, z.woke ? 2 : 1); px(INK, -5, -5, 1, z.woke ? 2 : 1); px(INK, -7, -3); px(INK, -5, -3);
    px(PR.red[2], -10, -9, 8, 2); px(PR.red[3], -9, -10, 5, 1); px(PR.red[1], -3, -8, 1, 2); px(PR.red[2], -11, -8, 1, 2); px(PR.gold[3], -8, -9); px(PR.gold[3], -5, -9);
    for (let i = 0; i < 4; i += 1) { px(B[4], -2 + i * 2, -5 - up, 1, 1); px(B[3], -2 + i * 2, -4 - up, 1, 3 + up); } px(B[2], -3, -1, 10, 1); px(B[3], -3, -6 - up, 7, 1); // ribs that rise and fall
    px(B[4], 5, -3, 2, 2); px(B[3], 6, -5, 1, 2); px(B[4], 7, -8, 2, 2); px(B[3], 8, -6, 1, 3); px(B[3], 9, -4, 1, 3); px(B[2], 10, -1, 3, 1); px(B[4], 9, -8, 3, 1); px(B[4], 12, -10, 1, 3); // the legs, crossed
    if (!z.woke) { const k = (t * 0.7 + z.x) % 1; const zx = -3 + Math.round(k * 5); const zy = -13 - Math.round(k * 7); px('#ffffff', zx, zy, 3, 1); px('#ffffff', zx + 1, zy + 1); px('#ffffff', zx, zy + 2, 3, 1); } return;
  }
  if (ty === 'hammock') {
    // a striped hammock between two little palms; it stretches when someone lands in it, and swings after
    const k = z.squish ? t - z.squish : 9; const dip = k < 0.12 ? 3 : k < 0.9 ? Math.round(Math.cos(k * 18) * 2 * (1 - k / 0.9)) : 0;
    for (const d of [-1, 1]) {
      const bend = k < 0.12 ? -d : 0; const px = x + d * 12;
      for (let j = 0; j < 15; j += 1) { const u = px + d * Math.round((j / 15) ** 2 * 3) + (j > 9 ? bend : 0); P(j % 4 === 3 ? '#8c6a58' : '#d4b090', u, y - 1 - j); P('#8c6a58', u + 1, y - 1 - j); }
      const tx = px + d * 3 + bend; const ty0 = y - 16;
      for (const [dx, dy, c] of [[-1, -1, '#7cc456'], [-2, -1, '#7cc456'], [-3, 0, '#44984e'], [-4, 1, '#44984e'], [-5, 2, '#2c6e48'], [1, -1, '#7cc456'], [2, -1, '#44984e'], [3, 0, '#44984e'], [4, 1, '#2c6e48'], [5, 2, '#2c6e48'], [0, -2, '#d4ec7c'], [-1, -3, '#7cc456'], [1, -3, '#7cc456'], [0, 0, '#2c6e48'], [-2, 1, '#44984e'], [2, 1, '#2c6e48']]) P(c, tx + dx, ty0 + dy);
    }
    for (let i = -11; i <= 11; i += 1) {
      const sag = Math.round((1 - (i / 11.5) ** 2) * (5 + dip)); const yy = y - 11 + sag; const s = ((i + 12) >> 1) % 3;
      if (Math.abs(i) > 8) { P('#fff4e0', x + i, yy); continue; }
      P(s === 0 ? '#ff8aa0' : s === 1 ? '#fff4e0' : '#4cc4c8', x + i, yy, 1, 2); P(s === 0 ? '#c84a78' : s === 1 ? '#d8b8b0' : '#24809c', x + i, yy + 2);
    }
    return;
  }
  if (ty === 'conch') {
    // a big pink queen conch: a knobbly spire, a wide shiny lip
    P('#f4c8a0', x - 5, y - 4, 3, 3); P('#fff0dc', x - 4, y - 5, 3, 2); P('#f4c8a0', x - 2, y - 7, 6, 6); P('#fff0dc', x - 2, y - 7, 3, 2); P('#fff0dc', x - 1, y - 8); P('#fff0dc', x + 2, y - 8); P('#d49878', x - 4, y - 1, 8, 1); P('#d49878', x - 2, y - 4, 1, 3);
    P('#ff9cb0', x + 1, y - 5, 4, 4); P('#ffd4d8', x + 1, y - 6, 4, 1); P('#ffd4d8', x + 4, y - 5, 1, 3); P('#d85c84', x + 1, y - 4, 1, 3); P('#d85c84', x + 2, y - 2, 2, 1); return;
  }
  if (ty === 'cooler') {
    // someone's picnic cooler, a lime soda sticking out of the ice
    P('#7cc850', x + 1, y - 11, 2, 3); P('#d8f4a0', x + 1, y - 11, 1, 2); P('#e8f8ff', x - 3, y - 9, 7, 1); P('#b4dcf0', x - 1, y - 9); P('#ffffff', x - 5, y - 8, 11, 2); P('#c8d0e4', x + 3, y - 8, 3, 2); P('#f05a6c', x - 5, y - 6, 11, 6); P('#ff9494', x - 5, y - 6, 1, 6); P('#ff9494', x - 5, y - 6, 8, 1); P('#b0345c', x + 4, y - 6, 2, 6); P('#b0345c', x - 5, y - 1, 11, 1); P('#fff4e0', x - 2, y - 4, 4, 2); return;
  }
  if (ty === 'rooster') {
    // a Key West rooster strutting up the dune, head bobbing
    const leg = Math.floor(t * 6) % 2; const bob = z.hit || !z.vx ? 0 : leg;
    P('#2c6e6c', x + 4, y - 11, 2, 6); P('#1c4464', x + 3, y - 12, 2, 3); P('#4cb09c', x + 5, y - 10, 1, 3); P('#1c4464', x + 6, y - 9, 1, 3); // the tail
    P('#d8663c', x - 3, y - 7, 7, 4); P('#ffb45c', x - 4, y - 8, 4, 3); P('#8c3448', x - 1, y - 4, 4, 1); P('#8c3448', x + 1, y - 6, 2, 1);
    P('#ffd078', x - 4 - bob, y - 11, 3, 4); P('#ffe8a0', x - 4 - bob, y - 11, 1, 3); P(INK, x - 4 - bob, y - 10); P('#f0384c', x - 4 - bob, y - 13, 1, 2); P('#f0384c', x - 3 - bob, y - 12, 2, 1); P('#f0384c', x - 2 - bob, y - 13); P('#f0384c', x - 5 - bob, y - 9, 1, 2); P('#ffa030', x - 6 - bob, y - 10, 1, 1);
    P('#ffa030', x - 1 - leg, y - 3, 1, 3); P('#ffa030', x + 1 + leg, y - 3, 1, 3); return;
  }
  if (ty === 'tumbleweed') {
    // a ball of dry twigs, rolling (it turns as it goes) and hopping on the wind
    const hop = z.hit ? 0 : Math.round(Math.abs(Math.sin(t * 5 + (z.ph || 0))) * 3);
    const cy = y - 6 - hop + squish; const rot = -z.x / 5;
    for (let j = -5; j <= 5; j += 1) for (let i = -6; i <= 6; i += 1) {
      const d = (i * i) / 1.2 + j * j; if (d > 27) continue;
      const a = Math.atan2(j, i) + rot; const tw = Math.abs(Math.sin(a * 3 + Math.sqrt(d) * 1.2));
      const gap = ((i * 7 + j * 13 + Math.round(rot * 2)) % 6 + 6) % 6 === 0 && d < 20;
      P(gap || tw < 0.25 ? '#6e4c2e' : tw > 0.8 ? '#f0d8a4' : j < -2 ? '#cfa86c' : '#a9814e', x + i, cy + j);
    }
    for (let k = 0; k < 5; k += 1) { const a = rot + k * 1.26; P('#a9814e', x + Math.round(Math.cos(a) * 7.5), cy + Math.round(Math.sin(a) * 6)); }
    return;
  }
  if (ty === 'goblin') {
    // a goblin rock: a round hat of red stone on a stubby neck. It sleeps till you are near, stares, and after a bounce it is cross
    const K = '#2c1a28'; const mad = z.squish; const awake = mad || z.awake; const w = [3, 5, 6, 6, 6, 5]; const top = y - 13 + squish;
    for (let j = 0; j < 7; j += 1) { const half = 3 + (j > 4 ? 1 : 0); P(j === 0 ? '#8f403c' : j % 3 === 2 ? '#c06a50' : '#cc7c5c', x - half, y - 7 + j, half * 2 + 1, 1); P('#ecb088', x - half, y - 7 + j, 1, 1); P('#a8584a', x + half - 1, y - 7 + j, 2, 1); }
    w.forEach((half, j) => { P(j === 0 ? '#fce6cc' : j === 3 ? '#cc7c5c' : '#dc9a78', x - half, top + j, half * 2 + 1, 1); P('#f5d0b0', x - half, top + j, 2, 1); P('#b86450', x + half - 1, top + j, 2, 1); });
    const ey = top + 2;
    if (!awake) { P(K, x - 4, ey + 1, 3, 1); P(K, x + 2, ey + 1, 3, 1); return; } // fast asleep
    for (const dx of [-4, 1]) { P(K, x + dx, ey - 1, 4, 4); P('#fff6d8', x + dx + 1, ey + (mad ? 1 : 0), 2, mad ? 1 : 2); P(K, x + dx + 1, ey + 1); }
    P(K, x - 1, y - 5, 3, mad ? 3 : 1); if (mad) P('#ff7a9a', x - 1, y - 3, 3, 1); // (a word is on its way out)
    return;
  }
  if (ty === 'cairn') {
    // a hikers' cairn: flat stones stacked up to show the way
    for (const [dy, half, c, hi] of [[3, 5, '#c87152', '#ecb088'], [6, 4, '#a8765e', '#deb494'], [8, 3, '#d8bc9c', '#fffaea'], [11, 2, '#b05745', '#ecb088']]) { const h = dy === 8 ? 2 : 3; P(c, x - half, y - dy, half * 2 + 1, h); P(hi, x - half + 1, y - dy, half, 1); P('#692c36', x - half, y - dy + h - 1, half * 2 + 1, 1); }
    return;
  }
  if (ty === 'redrock') { blob('#fce6cc', '#d08464', '#8f403c', 11, 8); P('#b05745', x - 4, y - 4, 7, 1); P('#ecb088', x - 3, y - 6, 3, 1); P('#b05745', x + 2, y - 6, 2, 1); return; }
  if (ty === 'dinobone') {
    // a big leg bone worn out of the rock
    P('#ead9ba', x - 5, y - 5, 11, 3); P('#fffaea', x - 5, y - 5, 11, 1); P('#c4ac90', x - 4, y - 3, 9, 1);
    for (const d of [-1, 1]) { const e = x + d * 6 - 1; P('#ead9ba', e - 1, y - 8, 4, 4); P('#fffaea', e - 1, y - 8, 3, 1); P('#ead9ba', e - 1, y - 3, 4, 3); P('#c4ac90', e, y - 1, 3, 1); }
    return;
  }
  if (ty === 'cactus') {
    // a young saguaro, arms up, with little white spines
    P('#2e704a', x - 1, y - 11, 4, 11); P('#46905a', x, y - 11, 1, 11); P('#6aae68', x, y - 11, 1, 1);
    P('#2e704a', x - 4, y - 5, 3, 2); P('#2e704a', x - 4, y - 9, 2, 4); P('#46905a', x - 4, y - 9, 1, 1);
    P('#2e704a', x + 3, y - 7, 3, 2); P('#2e704a', x + 4, y - 10, 2, 3); P('#46905a', x + 4, y - 10, 1, 1);
    for (const [dx, dy] of [[-1, -8], [2, -5], [-1, -3], [2, -10], [-4, -7], [5, -9]]) P('#f1f3f5', x + dx, y + dy);
    return;
  }
  if (ty === 'cowskull') {
    // an old bleached cow skull lying in the sand: a wide brow, a long face, horns curving up
    const B = '#f4ead6'; const S = '#d8c8a8';
    P(B, x - 3, y - 9, 7, 3); P(B, x - 2, y - 6, 5, 3); P(B, x - 1, y - 3, 3, 3); P(S, x + 2, y - 6, 1, 3); P(S, x + 1, y - 3, 1, 3);
    P('#3a2a26', x - 2, y - 8, 2, 2); P('#3a2a26', x + 1, y - 8, 2, 2); P('#8a7a6a', x - 1, y - 1, 1, 1); P('#8a7a6a', x + 1, y - 1, 1, 1);
    P('#ffffff', x - 2, y - 9, 4, 1);
    for (const d of [-1, 1]) { P(B, x + d * 4, y - 9, 1, 1); P(B, x + d * 5, y - 10, 1, 1); P(B, x + d * 6, y - 11, 1, 2); P(S, x + d * 6, y - 13, 1, 2); }
    return;
  }
  if (ty === 'log' || ty === 'driftwood' || ty === 'root') {
    const [a, b] = ty === 'driftwood' ? ['#e9d2b4', '#c9a27a'] : ty === 'root' ? ['#6e4b2a', '#4a3220'] : ['#a0612f', '#6e4520'];
    P(INK, x - 6, y - 6, 13, 1); P(a, x - 6, y - 5, 13, 3); P(b, x - 6, y - 2, 13, 2); P(INK, x - 6, y, 13, 1);
    P('#e9c46a', x + 5, y - 4, 2, 2); P(b, x + 6, y - 4); return;
  }
  if (ty === 'stump') { P('#6e4520', x - 4, y - 6, 9, 6); P('#c98a4b', x - 4, y - 7, 9, 1); P('#8b5a2b', x - 1, y - 7, 3, 1); return; }
  if (ty === 'barrel') { P('#8b5a2b', x - 4, y - 9, 9, 9); P('#495057', x - 4, y - 7, 9, 1); P('#495057', x - 4, y - 2, 9, 1); P('#c98a4b', x - 2, y - 8, 1, 7); return; }
  if (ty === 'hay') { P('#e9c46a', x - 5, y - 7, 11, 7); P('#c9a227', x - 5, y - 4, 11, 1); P('#f4dfa0', x - 4, y - 7, 2, 1); return; }
  if (ty === 'crab') { const leg = Math.floor(t * 8) % 2; P('#e03131', x - 4, y - 5, 9, 3); P('#ff8787', x - 2, y - 5, 3, 1); P(INK, x - 2, y - 7, 1, 2); P(INK, x + 2, y - 7, 1, 2); P('#e03131', x - 6, y - 6, 2, 2); P('#e03131', x + 5, y - 6, 2, 2); P('#a61e1e', x - 4 + leg, y - 2, 1, 2); P('#a61e1e', x + 3 - leg, y - 2, 1, 2); return; }
  if (ty === 'sandcastle') { P('#e5b574', x - 5, y - 6, 11, 6); P('#e5b574', x - 5, y - 8, 2, 2); P('#e5b574', x + 4, y - 8, 2, 2); P('#e5b574', x - 1, y - 9, 3, 3); P('#c9965a', x - 1, y - 3, 3, 3); P('#e03131', x, y - 12, 1, 3); return; }
  if (ty === 'urchin') { blob('#e599f7', '#862e9c', '#5f3dc4', 7, 5); for (let i = 0; i < 6; i += 1) P(INK, x - 5 + i * 2, y - 7 + (i % 2)); return; }
  if (ty === 'clam') { blob('#ffe8cc', '#f4a261', '#c9965a', 9, 5); return; }
  if (ty === 'vent') { blob('#868e96', '#5c636a', '#343a40'); return; }
  if (ty === 'lavarock') { blob('#868e96', '#5c636a', '#343a40'); P('#ff6b1a', x - 1, y - 5, 1, 3); P('#ff6b1a', x + 2, y - 3, 2, 1); P('#ffd43b', x - 1, y - 4); return; }
  if (ty === 'ice') { for (let j = 0; j < 8; j += 1) P(j < 2 ? '#a5d8ff' : '#4dabf7', x - 4 + Math.floor(j / 3), y - 8 + j, 9 - Math.floor(j / 3), 1); P('#1c7ed6', x + 2, y - 5, 1, 4); P('#e7f5ff', x - 3, y - 7, 2, 1); return; }
  if (ty === 'snowdrift') { blob('#e7f5ff', '#a5d8ff', '#74c0fc', 13, 6); return; }
  if (ty === 'crater' || ty === 'moonrock') { blob('#868e96', '#5c5f8a', '#3d4070'); P('#3d4070', x + 1, y - 4, 2, 1); P('#adb5bd', x - 2, y - 6); return; }
  if (ty === 'antenna') { P('#adb5bd', x, y - 10, 1, 10); P('#e9ecef', x - 3, y - 11, 7, 2); P('#fa5252', x, y - 13, 1, 1); P('#868e96', x - 2, y - 1, 5, 1); return; }
  if (ty === 'asteroid') { blob('#ced4da', '#868e96', '#495057'); P('#495057', x - 2, y - 4); P('#495057', x + 2, y - 5); return; }
  if (ty === 'starburst') { const c = Math.floor(t * 6) % 2 ? '#fa5252' : '#ff8787'; P(c, x, y - 9, 1, 9); P(c, x - 4, y - 5, 9, 1); P(c, x - 2, y - 7, 1, 1); P(c, x + 2, y - 7); P(c, x - 2, y - 3); P(c, x + 2, y - 3); return; }
  if (ty === 'ring') { P('#d0bfff', x - 5, y - 4, 11, 2); P('#ffd43b', x - 3, y - 7, 7, 6); P('#d0bfff', x - 5, y - 4, 11, 1); return; }
  if (ty === 'cloudpuff') { blob('#ffffff', '#f1f3f5', '#d0bfff', 11, 6); return; }
  if (ty === 'candycane') { for (let j = 0; j < 9; j += 1) P(j % 2 ? '#fa5252' : '#ffffff', x, y - 9 + j, 2, 1); P('#fa5252', x + 2, y - 10, 2, 1); P('#ffffff', x + 4, y - 9, 1, 2); return; }
  if (ty === 'puddle') return;
  if (ty === 'stone') { blob('#ced4da', '#868e96', '#495057'); P('#495057', x - 3, y - 4, 7, 1); return; }
  if (ty === 'boulder') { blob('#a8a29e', '#78716c', '#57534e', 11, 9); P('#ff6b1a', x + 2, y - 3); return; }
  // rock and anything else
  blob('#ced4da', '#868e96', '#495057');
}
