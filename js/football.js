// Football with a visiting buddy: 90 seconds of passing, playing on the same team.
//
// Top down, like tag and keepy-uppy: the buddies line up on the left and the
// end zone is on the right. Each play:
//   1. Your kid picks a route by tapping one of three cones: Short (5 points),
//      Medium (10) or Deep (25, in the end zone). Each play the cones move.
//   2. The thrower aims: a needle sweeps over red, yellow and green. When your
//      buddy throws, tap to stop it; the visitor stops its own (green 60%,
//      yellow 30%, red 10%). Green throws go right to the cone, yellow ones land
//      a little off, red ones a lot off.
//   3. Only now the catcher starts running. The thrower waits just long enough
//      for it to get there (waitFor), then throws. The ball's shadow shows where it's coming down; longer throws are
//      in the air longer, so there's more time to get there.
//   4. When your buddy catches: tap or drag to run (as in tag). A marker shows
//      where the ball comes down. A perfect spiral's marker stays put; a yellow
//      throw's marker wanders a bit while the ball is in the air, and a red one
//      wobbles a lot, and the ball comes down wherever the marker is. Getting
//      there is the hard part (Taylor, 2026-11-07). Catching is the CATCH button
//      in the bottom-left corner: red (too early), then yellow (a bobble, 50/50),
//      then green (a catch), with roomy windows. Your buddy has to be close to
//      the spot or it's out of reach. The visitor follows the marker and catches
//      90/60/30% of green/yellow/red throws (a bit less on longer routes).
//
// A better football (the better of the two kids' balls) widens the green on the
// meter, the catch windows and the reach. Buddy moves the kids unlocked show up
// as celebrations: Spiral pass (green throws spin and sparkle), Flip catch (a
// perfect catch is a flip) and Touchdown spike (after a deep catch). No coins:
// the best score is kept.
//
// Same interface as Play in play.js (tap, drag, step, draw, drawHud, score, phase).
import { Player, playLook, rng, canvas, cellsCanvas, clamp, HAPPY } from './play.js';
import { drawPool, footballFrames, footHeading, conePic, paintGoalPost } from './propart.js';
import { lostCanvas, keptCanvas } from './pixelkit.js';
import { ZONE_COLORS, needle, zoneAt as zoneOf, pickZone, drawMeter, addPop, keepIn } from './meter.js';
import { fieldLook, shadeFor, sprite, drawRooster } from './fieldlooks.js';
import { rollAt, slopeSpeed, drawLanterns, drawCoconuts } from './deckroll.js';
import { FZ, paintBack, drawSky, drawFront, paintGround } from './fieldart.js';
import { FOOTBALL_TWISTS, twistFor } from './mapplay.js';
import { FanWatch } from './fans.js';

export const GAME_SECONDS = 90;

/**
 * at: how far down the field the cone is (0-1). flight: seconds in the air.
 * sweep: seconds for the needle to cross the meter. win: catch windows scale.
 */
export const ROUTES = {
  short: { name: 'Short', pts: 5, at: 0.36, flight: 0.9, sweep: 0.8, win: 1 },
  medium: { name: 'Medium', pts: 10, at: 0.6, flight: 1.3, sweep: 0.65, win: 0.9 },
  deep: { name: 'Deep', pts: 25, at: 0.86, flight: 1.7, sweep: 0.52, win: 0.8 },
};
/**
 * Seconds the thrower waits after aiming, while the catcher gets going: just
 * enough for the catcher to get there. It runs to the cone, then over to where
 * the ball really comes down, with SLACK seconds to spare (about one reaction).
 */
export const SLACK = 0.5;
export function waitFor(toCone, coneToLand, flight) {
  return clamp((toCone + coneToLand) / RUN + SLACK - flight, 0.3, 3);
}
/** How the visitor throws. */
/** How the visitor throws: perfect spirals are rarer (Taylor, 2026-11-07; was 60/30/10). */
export const VIS_THROW = { green: 0.35, yellow: 0.4, red: 0.25 };
/** How often the visitor hangs on to a throw of each color it gets to (before the route and ball). */
export const VIS_CATCH = { green: 0.9, yellow: 0.6, red: 0.3 };
const ROUTE_CATCH = { short: 0, medium: -0.05, deep: -0.1 };
/**
 * Catch windows for the kid, in seconds either side of the catch. Roomy: the
 * timing is meant to be easy, running to the spot is the hard part (Taylor,
 * 2026-11-07; they were 0.075 / 0.17 and shrank on off-target throws).
 */
const CATCH_GREEN = 0.15; const CATCH_YELLOW = 0.3;
/** How far from the cone (pixels) a throw of each color lands. */
export const MISS = { green: 0, yellow: 12, red: 26 };
/** How far (pixels) the landing marker wanders while the ball is up: a spiral stays put. */
export const WANDER = { green: 0, yellow: 15, red: 20 };
export const FLIGHT_MIN = 0.85; export const FLIGHT_MAX = 1.25; // random speed of a throw, times the route's flight time
const WANDER_IN = 0.4; // seconds for the wandering to build up after the throw
/**
 * How far the landing spot has wandered `s` seconds after the throw. ph: four
 * random phases per throw. Two slow waves per axis keep it smooth and below
 * the buddies' running speed (about 20 px/s yellow, 40 px/s red at most).
 */
export function wanderAt(zone, s, ph) {
  const a = WANDER[zone] * Math.min(1, Math.max(0, s) / WANDER_IN);
  if (!a) return [0, 0];
  return [
    a * (0.6 * Math.sin(1.7 * s + ph[0]) + 0.4 * Math.sin(2.9 * s + ph[1])),
    a * (0.6 * Math.sin(1.5 * s + ph[2]) + 0.4 * Math.sin(3.1 * s + ph[3])),
  ];
}
/** How close (pixels) the catcher has to be to where the ball comes down. */
// was 8 px, a third of a buddy's width: it looked like a catch and wasn't (Taylor, 2026-11-07)
export const reachFor = (tier = 1) => 10 + 3 * (Math.max(1, tier) - 1);
/** A tap this close (pixels) to the landing marker sends the buddy right onto it. */
const MARK_SNAP = 12;
/**
 * Wild West prairie dogs: each pops up `up` s in every `every`; one within `near` px of where
 * the ball comes down pops up `peek` s before it lands; a bonk moves the ball up to `hop` px
 * toward the catcher, in the air for T s.
 */
export const DOG = { every: 4.5, up: 1.6, near: 20, peek: 0.6, hop: 14, T: 0.8 };
const BUTTON_R = 10; // the CATCH button's radius (pixels); taps a bit outside still count
const RUN = 60; // pixels a second, as in tag
const GRAV = 90; // makes the ball look high enough without leaving the screen
const HANDS = 9; // catch height
const TOO_SLOW = 4; // seconds to aim before the play is over

export { needle }; // needle(held, sweep): where the needle is (0 to 1), from meter.js

// green is narrow: a perfect throw is hard (Taylor, 2026-11-05)
// a better ball widens it a lot: about 1.5x with a good one, 2x with a super one
// and narrower again on 2026-11-07 (was 0.045 + 0.025 a tier), with the needle starting somewhere new each throw
const greenHalf = (tier) => 0.032 + 0.02 * (Math.max(1, tier) - 1);
/** The color under the needle. tier: the ball (1-3); better balls widen green. */
export const zoneAt = (m, tier = 1) => zoneOf(m, greenHalf(tier), 0.18);

/** The kid's catch windows (seconds either side), for a route and the ball. The throw's color doesn't change them any more. */
export function catchWindows(route, zone, tier = 1) {
  const k = ROUTES[route].win * (1 + 0.25 * (Math.max(1, tier) - 1));
  return { green: CATCH_GREEN * k, yellow: CATCH_YELLOW * k };
}

/** The chance the visitor catches a throw it got to. */
export const visCatch = (route, zone, tier = 1) => clamp(VIS_CATCH[zone] + ROUTE_CATCH[route] + 0.03 * (Math.max(1, tier) - 1), 0.05, 0.97);

export class Football {
  constructor(opts) {
    this.kind = 'football';
    this.W = opts.W; this.H = opts.H;
    this.best = opts.best || 0;
    this.r = rng(opts.seed || 1);
    this.t = 0; this.pops = [];
    this.top = 26;
    this.Z = FZ; // the field is painted in fine pixels: the canvas is W * Z by H * Z (js/fieldart.js)
    this.f = { x0: 4, x1: this.W - 4, y0: this.top + 4, y1: this.H - 3 };
    this.cy = Math.round((this.f.y0 + this.f.y1) / 2) + 4;
    this.qbX = Math.round(this.W * 0.1);
    this.endX = Math.round(this.W * 0.8);
    this.tier = Math.max(opts.kid.gear?.football || 1, opts.visitor.gear?.football || 1);
    this.reach = reachFor(this.tier);
    // the kid's map: its own field and twist (fieldlooks.js, mapplay.js)
    this.map = opts.map || 'bg-meadow';
    this.look = fieldLook(this.map); this.tw = twistFor(FOOTBALL_TWISTS, this.map);
    this.things = [];
    // the map's critters come to watch (fans.js)
    this.fans = new FanWatch({ map: this.map, r: this.r, dry: opts.fanDry || 0, onFan: opts.onFan, onSeen: opts.onFanSeen });
    this.kid = new Player(playLook(opts.kid.buddy, opts.kid.gear, 'football'), opts.kid.name, 11, this.qbX, this.cy);
    this.vis = new Player(playLook(opts.visitor.buddy, opts.visitor.gear, 'football'), opts.visitor.name, 23, this.qbX + 12, this.cy + 12);
    this.kid.moves = new Set(opts.kid.moves || []); this.vis.moves = new Set(opts.visitor.moves || []);
    for (const p of [this.kid, this.vis]) { p.air = 0; p.spin = 0; p.flipAt = -9; p.speed = RUN; }
    // the game's own football (propart.js): painted at four headings (end to end it looks the
    // same, so they cover every way it can point), so it turns on whole pixels
    this.ballPics = footballFrames(this.tier).map((set) => set.map((f) => ({ pic: cellsCanvas(f.cells), mx: f.mx, my: f.my })));
    this.field = this.paintField();
    this.locked = false;
    this.reset();
  }

  reset() {
    this.phase = 'ready'; this.score = 0; this.newBest = false; this.overAt = 0;
    this.fans.newGame();
    this.left = GAME_SECONDS; this.plays = 0; this.caught = 0;
    this.ball = { x: 0, y: 0, h: 0, state: 'held', spin: 0 };
    this.lineUp(this.kid);
  }

  pop(text, x, y, color, big) { addPop(this, text, x, y, color, big); }

  other(p) { return p === this.kid ? this.vis : this.kid; }

  /** Both buddies to the line, and three new cones. */
  lineUp(thrower) {
    const c = this.other(thrower);
    const f = this.f;
    const cones = {};
    for (const k of Object.keys(ROUTES)) cones[k] = [Math.round(this.W * ROUTES[k].at), Math.round(f.y0 + 20 + this.r() * (f.y1 - f.y0 - 28))];
    this.down = { stage: 'pick', thrower, catcher: c, at: this.t, cones };
    if (this.tw.banner) this.down.banner = Object.keys(ROUTES)[Math.floor(this.r() * 3)];
    this.placeThings(cones);
    thrower.goTo(this.qbX, this.cy); c.goTo(this.qbX + 12, this.cy + 12);
    this.ball.state = 'held';
  }

  start() {
    if (this.locked) { this.pop('No more games today!', this.W / 2, this.cy, '#ffa8a8', true); return; }
    this.phase = 'play';
    this.plays = 0;
    this.lineUp(this.kid);
    for (const p of [this.kid, this.vis]) { p.x = p.tx; p.y = p.ty; p.face = 1; }
  }

  ready() { const d = this.down; return Math.hypot(d.thrower.x - this.qbX, d.thrower.y - this.cy) < 3 && Math.hypot(d.catcher.x - d.catcher.tx, d.catcher.y - d.catcher.ty) < 3; }

  tap(x, y) {
    if (this.phase === 'over') { if (this.t - this.overAt > 1.2) this.reset(); return; }
    if (this.phase === 'ready') { this.start(); return; }
    const d = this.down;
    if (d.stage === 'pick') {
      if (!this.ready()) return;
      let best = 'short';
      for (const k of Object.keys(ROUTES)) if (Math.hypot(x - d.cones[k][0], y - d.cones[k][1]) < Math.hypot(x - d.cones[best][0], y - d.cones[best][1])) best = k;
      this.aim(best);
      return;
    }
    if (d.stage === 'aim' && d.thrower === this.kid) {
      if (this.t - d.aimAt < 0.25) return;
      const m = this.meter(); this.aimed(zoneAt(m, this.tier), m);
      return;
    }
    if (d.catcher !== this.kid || (d.stage !== 'wait' && d.stage !== 'air')) return;
    // the CATCH button catches (it does nothing before the throw); anywhere else, run there
    if (this.onButton(x, y)) {
      if (d.stage !== 'air' || d.tried) return;
      d.tried = true; d.tapAt = this.t;
      d.tap = this.buttonColor();
      if (d.tap === 'red') d.tap = 'early'; // the message waits for the landing, so it says everything at once
      return;
    }
    this.runTo(x, y);
  }

  drag(x, y) { const d = this.down; if (this.phase === 'play' && d.catcher === this.kid && (d.stage === 'wait' || d.stage === 'air') && !this.onButton(x, y)) this.runTo(x, y); }

  /** The CATCH button, in the bottom-left corner behind the line, where nobody needs to run. */
  button() { return { x: this.f.x0 + BUTTON_R + 3, y: this.f.y1 - BUTTON_R - 3, r: BUTTON_R }; }

  onButton(x, y) { const b = this.button(); return Math.hypot(x - b.x, y - b.y) <= b.r + 4; }

  /** The button's color right now: red is too early, yellow a bobble, green a catch (late is past green). */
  buttonColor() {
    const d = this.down; const left = d.catchAt - this.t;
    const w = catchWindows(d.route, d.zone, this.tier);
    if (Math.abs(left) <= w.green) return 'green';
    if (left > w.green && left <= w.yellow) return 'yellow';
    return left > 0 ? 'red' : 'late';
  }

  runTo(x, y) {
    const f = this.f; const b = this.ball;
    // tapping the landing marker puts your buddy's feet right on it (where it is now: a wobbly one moves on)
    if (b.state === 'air' && Math.hypot(x - b.tx, y - b.ty) <= MARK_SNAP) { this.kid.goTo(b.tx, b.ty); return; }
    // anywhere else, like tag: the tap is on your buddy's body, so its feet go a little lower
    this.kid.goTo(clamp(x, f.x0 + 4, f.x1 - 4), clamp(y + 6, f.y0 + 16, f.y1));
  }

  /** A route is picked: the thrower aims (the catcher waits). */
  aim(route) {
    const d = this.down;
    d.route = route; d.stage = 'aim'; d.aimAt = this.t;
    d.start = this.r() * 2; d.pace = 0.85 + this.r() * 0.3;
    if (d.thrower === this.vis) {
      d.zone = pickZone(this.r, VIS_THROW);
      d.aiAt = this.t + 0.7 + this.r() * 0.8;
    }
  }

  /** The needle starts at a random spot and speed each throw, so there's no rhythm to learn. */
  meter() { const d = this.down; const sw = ROUTES[d.route].sweep * d.pace; return d.meterStop ?? needle(this.t - d.aimAt + d.start * sw, sw); }

  /** The throw's color is set: the catcher takes off, the thrower waits, then throws. */
  aimed(zone, m) {
    const d = this.down;
    d.zone = zone; d.meterStop = m; d.stage = 'wait';
    const [cx, cy] = d.cones[d.route];
    // where it'll really come down
    const a = this.r() * Math.PI * 2; const miss = MISS[zone] * (0.75 + this.r() * 0.5);
    const f = this.f;
    d.land = [clamp(cx + Math.cos(a) * miss, this.qbX + 24, f.x1 - 6), clamp(cy + Math.sin(a) * miss, f.y0 + 16, f.y1 - 2)];
    const c = d.catcher;
    d.flight = ROUTES[d.route].flight * (FLIGHT_MIN + this.r() * (FLIGHT_MAX - FLIGHT_MIN)); // each throw is a little faster or slower
    // floaty water hangs every throw; on the moon deep throws fly sky high
    d.flight *= (this.tw.hang || 1) * (d.route === 'deep' && this.tw.moonDeep ? this.tw.moonDeep : 1);
    // sand, mud and ice slow the catcher: the thrower waits that much longer
    const slow = this.tw.slow || 1;
    d.wait = waitFor(Math.hypot(cx - c.x, cy - c.y) / slow, Math.hypot(d.land[0] - cx, d.land[1] - cy) / slow, d.flight);
    d.throwAt = this.t + d.wait;
    d.thrower.brain.set({ focus: 0.7 });
    this.pop(zone === 'green' ? 'Perfect aim!' : zone === 'yellow' ? 'A little off...' : 'Way off!', d.thrower.x, d.thrower.y + 8, ZONE_COLORS[zone]);
    if (d.catcher === this.vis) this.vis.goTo(cx, cy + 4); else this.pop('Run!', this.kid.x, this.kid.y - 36, '#ffffff');
  }

  throwBall() {
    const d = this.down; const th = d.thrower; const R = ROUTES[d.route];
    d.stage = 'air';
    const b = this.ball;
    b.state = 'air'; b.x0 = th.x + 4; b.y0 = th.y; b.h0 = HANDS + 2; [b.tx, b.ty] = d.land; b.t0 = this.t; b.T = d.flight;
    d.ph = [0, 1, 2, 3].map(() => this.r() * Math.PI * 2);
    b.vh = (HANDS - b.h0) / b.T + (GRAV * b.T) / 2; // comes down at hands height
    b.spiral = d.zone === 'green' && th.moves.has('spiral');
    d.catchAt = this.t + b.T;
    d.tried = false; d.tap = null;
    th.brain.set({ focus: 0 }); th.brain.impulse('kick', 1);
    th.face = 1;
    if (b.spiral) this.pop('Spiral!', th.x, th.y - 28, '#ffd43b');
    // the visitor sees where it's coming down and heads there
    if (d.catcher === this.vis) this.vis.goTo(b.tx, b.ty);
    this.sound = 'shot';
  }

  step(dt) {
    dt = Math.min(dt, 0.1);
    this.t += dt;
    this.pops = this.pops.filter((p) => this.t - p.at < 1.1);
    const d = this.down;
    if (this.phase === 'play') {
      this.left = Math.max(0, this.left - dt);
      if (d.stage === 'aim') {
        if (d.thrower === this.vis && this.t >= d.aiAt) this.aimed(d.zone, this.stopIn(d.zone));
        else if (this.t - d.aimAt > TOO_SLOW) { this.pop('Too slow!', d.thrower.x, d.thrower.y - 28, ZONE_COLORS.red); this.result(false, 'slow'); }
      }
      if (d.stage === 'wait' && this.t >= d.throwAt) this.throwBall();
      if (d.stage === 'air') {
        if (!d.landed) this.wander();
        if (d.catcher === this.kid && !d.tried && this.t > d.catchAt + catchWindows(d.route, d.zone, this.tier).green) { d.tried = true; d.tap = 'late'; }
        if (this.t >= d.catchAt && (d.catcher === this.vis || d.tried) && !d.landed) this.land();
      }
      if (d.stage === 'result' && this.t >= d.nextAt) {
        if (this.left <= 0) { if (!this.dog) this.end(); } else this.lineUp(d.thrower === this.kid ? this.vis : this.kid);
      }
      // (a village dog still fetching brings its points in first)
      if (this.left <= 0 && !this.dog && (d.stage === 'pick' || d.stage === 'aim')) this.end();
    }
    for (const p of [this.kid, this.vis]) {
      this.footing(p);
      p.move(dt);
      if (Math.hypot(p.tx - p.x, p.ty - p.y) < 1 && this.ball.state === 'air') p.face = this.ball.x < p.x ? -1 : 1;
      p.lookAt = this.ball.state === 'held' ? null : [this.ball.x, this.ball.y - this.ball.h];
      // a hop for a catch, a flip for a perfect one
      const since = this.t - p.flipAt;
      p.air = since < 0.6 ? Math.sin((since / 0.6) * Math.PI) * (p.flipping ? 12 : 4) : 0;
      p.spin = p.flipping && since < 0.6 ? (since / 0.6) * Math.PI * 2 * -p.face : 0;
      if (since >= 0.6) p.flipping = false;
      if (this.sprung(p)) p.air = Math.max(p.air, Math.sin(((this.t - p.springAt) / this.tw.domes.up) * Math.PI) * this.tw.domes.high);
    }
    // touchdown spike, once the catcher has landed
    if (d.spikeAt && this.t >= d.spikeAt && d.stage === 'result') {
      const b = this.ball;
      d.spikeAt = 0; b.state = 'spike'; b.vh = -110; b.vx = 3; b.vy = 0; b.h = HANDS + 4;
      this.pop('Spike!', d.catcher.x, d.catcher.y - 28, '#ffd43b');
      d.catcher.brain.impulse('kick', 1);
    }
    this.stepDog(dt);
    this.stepDogs();
    if (this.tw.roosters && dt > 0) this.stepRoosters(dt);
    this.fans.step(dt, this.phase === 'play');
    this.stepBall(dt);
  }

  /** A wobbly throw: the spot it comes down on drifts around where it was aimed; the visitor follows it. */
  wander() {
    const d = this.down; const b = this.ball; const f = this.f;
    const [dx, dy] = wanderAt(d.zone, Math.min(this.t, d.catchAt) - b.t0, d.ph);
    let [px, py] = [0, 0];
    const well = this.things.find((o) => o.kind === 'well');
    if (well && !d.bounced) {
      // the gravity well pulls the landing spot toward it, a little at a time
      const gx = well.x - d.land[0]; const gy = well.y - d.land[1]; const gd = Math.hypot(gx, gy) || 1;
      const k = Math.min(gd * 0.6, 18, this.tw.well * (Math.min(this.t, d.catchAt) - b.t0));
      px = (gx / gd) * k; py = (gy / gd) * k;
    }
    b.tx = clamp(d.land[0] + dx + px, this.qbX + 24, f.x1 - 6); b.ty = clamp(d.land[1] + dy + py, f.y0 + 16, f.y1 - 2);
    if (d.catcher === this.vis) this.vis.goTo(b.tx, b.ty);
  }

  /** Where the visitor's needle stops for a color: somewhere in that color. */
  stopIn(zone) {
    const g = greenHalf(this.tier); const side = this.r() < 0.5 ? -1 : 1;
    const d = zone === 'green' ? this.r() * g : zone === 'yellow' ? g + this.r() * (0.18 - g) : 0.18 + this.r() * 0.3;
    return 0.5 + side * d;
  }

  stepBall(dt) {
    const b = this.ball; const d = this.down;
    if (b.state === 'held') {
      const h = d.stage === 'result' ? d.catcher : d.thrower;
      b.x = h.x + 4 * h.face; b.y = h.y + 0.5; b.h = HANDS - 3 + h.air;
    } else if (b.state === 'air') {
      const s = this.t - b.t0; const k = Math.min(1, s / b.T);
      b.x = b.x0 + (b.tx - b.x0) * k; b.y = b.y0 + (b.ty - b.y0) * k;
      b.h = b.h0 + b.vh * s - (GRAV * s * s) / 2;
      b.spin += dt * (b.spiral ? 30 : 9);
    } else if (b.state === 'loose' || b.state === 'spike') {
      b.vh -= 300 * dt; b.h += b.vh * dt; b.x += b.vx * dt; b.y += (b.vy || 0) * dt;
      if (b.h <= 1) { b.h = 1; b.vh = Math.abs(b.vh) * 0.45; b.vx *= 0.6; b.vy = (b.vy || 0) * 0.6; if (b.vh < 15) b.vh = 0; }
      b.spin += dt * b.vx * 0.3;
    }
  }

  /** The ball comes down: caught or not. */
  land() {
    const d = this.down; const c = d.catcher; const b = this.ball;
    d.landed = true;
    const near = Math.hypot(c.x - b.tx, c.y - b.ty) <= this.reach;
    let caught; let words; let timing = '';
    // what went wrong with the tap, so the kid can tell it apart from standing in the wrong spot
    const badTap = c === this.kid && d.tap !== 'green' && d.tap !== 'yellow';
    if (badTap) timing = d.tap === 'early' ? 'Too early!' : 'Too late!';
    // Rainbow Land: a fumble at the spot bounces up off the candy grass for one more try
    if (this.tw.bouncy && near && !d.bounced) {
      const fumble = c === this.kid ? d.tap === 'yellow' ? this.r() >= 0.5 : d.tap !== 'green' : this.r() >= visCatch(d.route, d.zone, this.tier);
      if (fumble) { this.bounceUp(); return; }
      if (c === this.kid && d.tap === 'yellow') d.tap = 'green'; else d.sure = true;
    }
    if (!near && this.dogBonk()) return;
    if (!near) { caught = false; words = 'Missed!'; }
    else if (c === this.kid) {
      if (d.tap === 'green') { caught = true; words = 'Great catch!'; }
      else if (d.tap === 'yellow') { caught = this.r() < 0.5; words = caught ? 'Bobbled... got it!' : 'Fumbled!'; }
      else { caught = false; words = timing; timing = ''; }
    } else {
      caught = d.sure || this.r() < visCatch(d.route, d.zone, this.tier);
      words = caught ? 'Caught it!' : 'Dropped!';
    }
    if (!caught && this.dogBonk()) return;
    // wrong spot AND a bad tap: say both
    if (timing) this.pop(timing, c.x, c.y - 44, ZONE_COLORS.red);
    // a perfect catch is a flip if that kid unlocked the flip catch
    c.flipAt = this.t; c.flipping = caught && (d.tap === 'green' || (c === this.vis && d.zone === 'green')) && c.moves.has('flipcatch');
    if (c.flipping) words = 'Flip catch!';
    if (words) this.pop(words, c.x, c.y - 30, caught ? '#b2f2bb' : '#ffa8a8');
    this.result(caught);
  }

  result(caught, why) {
    const d = this.down; const b = this.ball;
    d.stage = 'result';
    this.plays += 1;
    if (caught) {
      const R = ROUTES[d.route];
      const pts = this.pts(d.route) * (d.banner === d.route ? 2 : 1);
      // Zion Canyon: caught high in the air, off a slickrock dome
      if (this.sprung(d.catcher)) { this.score += this.tw.domes.plus; this.pop(`Sky catch! +${this.tw.domes.plus}`, d.catcher.x, d.catcher.y - 54, '#ffc9a8', true); }
      const fw = this.fans.great(); if (fw) this.pop(fw, this.W * this.fans.seat, this.f.y0 + 8, '#ff8fa3', true);
      this.score += pts; this.caught += 1;
      b.state = 'held';
      const td = d.route === 'deep';
      this.pop(td ? `Touchdown! +${pts}` : `+${pts}`, d.catcher.x, d.catcher.y - 40, '#ffd43b', true);
      if (d.banner === d.route) this.pop('Royal catch! x2', d.catcher.x, d.catcher.y - 52, '#e599f7');
      d.catcher.brain.impulse('cheer', 1); d.thrower.brain.impulse('cheer', 1);
      d.nextAt = this.t + (td ? 2.1 : 1.5);
      this.sound = td ? 'goal' : 'catch';
      if (td && d.catcher.moves.has('spike')) d.spikeAt = this.t + 0.65;
      this.buzz = 30;
    } else {
      if (why !== 'slow') { b.state = 'loose'; b.vh = -30; b.vx = (b.tx - b.x0) / b.T * 0.25; b.vy = (b.ty - b.y0) / b.T * 0.25; }
      // the village dog fetches a dropped ball
      if (this.tw.dog && why !== 'slow') { this.dog = { t0: this.t, x: this.W + 6, y: b.ty, to: [b.tx, b.ty], got: false }; }
      d.catcher.brain.impulse('surprise', 1);
      d.nextAt = this.t + 1.3;
      this.sound = 'drop';
    }
    d.thrower.brain.set({ focus: 0 });
  }

  end() {
    this.phase = 'over'; this.overAt = this.t;
    this.newBest = this.score > this.best;
    if (this.newBest) this.best = this.score;
    for (const p of [this.kid, this.vis]) p.brain.impulse('cheer', 1);
    this.lineUp(this.kid);
    this.down.stage = 'done';
    this.sound = 'over';
  }

  /** A map's points for a route (the moon's deep throw is worth more). */
  pts(route) { return route === 'deep' && this.tw.deep ? this.tw.deep : ROUTES[route].pts; }

  /** Puddles, vents, ice and the gravity well for a play, kept away from the cones and the line. */
  placeThings(cones) {
    const tw = this.tw; const f = this.f;
    this.things = [];
    const free = (x, y, rad) => Object.values(cones).every(([cx, cy]) => Math.hypot(cx - x, cy - y) > rad + 12) && this.things.every((o) => Math.hypot(o.x - x, o.y - y) > o.r + rad + 4);
    const add = (kind, n, rad) => {
      for (let i = 0, tries = 0; i < n && tries < 60; tries += 1) {
        const x = this.qbX + 30 + this.r() * (this.endX - this.qbX - 36); const y = f.y0 + 12 + this.r() * (f.y1 - f.y0 - 18);
        if (!free(x, y, rad)) continue;
        this.things.push({ kind, x: Math.round(x), y: Math.round(y), r: rad }); i += 1;
      }
    };
    if (tw.mud) add('mud', tw.mud, 9);
    if (tw.ice) add('ice', tw.ice, 12);
    if (tw.vents) add('vent', tw.vents, 5);
    if (tw.well) add('well', 1, 6);
    // Zion Canyon: slickrock domes, one on the way to each cone (a last step from it, or two)
    if (tw.domes) Object.values(cones).slice(0, tw.domes.n).forEach(([cx, cy]) => {
      for (let tries = 0; tries < 30; tries += 1) {
        const a = Math.PI * (0.65 + this.r() * 0.7); const far = 25 + this.r() * 8;
        const x = cx + Math.cos(a) * far; const y = cy + Math.sin(a) * far * 0.8;
        if (x < this.qbX + 20 || y < f.y0 + 12 || y > f.y1 - 6 || !free(x, y, 8)) continue;
        this.things.push({ kind: 'dome', x: Math.round(x), y: Math.round(y), r: 8, at: -9 }); return;
      }
    });
    // Wild West: prairie dog holes, each dog popping up now and then on its own clock
    if (tw.dogs) { add('hole', tw.dogs, 4); for (const o of this.things) if (o.kind === 'hole') o.phase = this.r() * DOG.every; }
    // Florida Keys: roosters strutting up and down the field
    if (tw.roosters) { add('rooster', tw.roosters, 5); for (const o of this.things) if (o.kind === 'rooster') Object.assign(o, { y0: o.y, face: this.r() < 0.5 ? -1 : 1, way: this.r() < 0.5 ? -1 : 1, mad: -9, crow: 0, turnAt: this.t + 1 + this.r() * 2, walking: true }); }
  }

  /** Is the prairie dog in this hole up and looking around? */
  dogUp(o) { return this.t < (o.upUntil || 0) || (this.t + o.phase) % DOG.every < DOG.up; }

  /** A dog near where the ball is coming down pops up to look (prairie dogs are nosy). */
  stepDogs() {
    const d = this.down; const b = this.ball;
    if (!this.tw.dogs || d.stage !== 'air' || this.t < d.catchAt - DOG.peek) return;
    for (const o of this.things) if (o.kind === 'hole' && Math.hypot(o.x - b.tx, o.y - b.ty) < DOG.near && !(o.upUntil > this.t)) o.upUntil = d.catchAt + 1.2;
  }

  /** A dropped ball that hits an up prairie dog bounces once more, a little toward the catcher. */
  dogBonk() {
    const d = this.down; const b = this.ball; const c = d.catcher; const f = this.f;
    if (!this.tw.dogs || d.bounced) return false;
    const o = this.things.find((t) => t.kind === 'hole' && this.dogUp(t) && Math.hypot(t.x - b.tx, t.y - b.ty) < DOG.near);
    if (!o) return false;
    const dx = c.x - b.tx; const dy = c.y - b.ty; const dd = Math.hypot(dx, dy) || 1; const k = Math.min(DOG.hop, dd);
    const to = [clamp(b.tx + (dx / dd) * k, this.qbX + 24, f.x1 - 6), clamp(b.ty + (dy / dd) * k, f.y0 + 16, f.y1 - 2)];
    d.bounced = true; d.landed = false; d.tried = false; d.tap = null; d.zone = 'green';
    b.x0 = b.tx; b.y0 = b.ty; b.h0 = 6; b.t0 = this.t; b.T = DOG.T;
    [b.tx, b.ty] = to; d.land = to;
    b.vh = (HANDS - b.h0) / b.T + (GRAV * b.T) / 2;
    d.catchAt = this.t + b.T;
    o.upUntil = this.t + 1; o.bonk = this.t;
    if (c === this.vis) this.vis.goTo(...to);
    this.pop('Bonk! Catch it!', o.x, o.y - 22, '#ffd8a8', true);
    this.sound = 'board';
    return true;
  }

  /** Is this buddy up in the air off a slickrock dome? */
  sprung(p) { return Boolean(this.tw.domes) && this.t - (p.springAt ?? -9) < this.tw.domes.up; }

  /** How fast a buddy runs where it is standing: sand, mud, ice, a steam boost. */
  footing(p) {
    const tw = this.tw;
    let k = 1;
    if (tw.sand) k = p.y > this.f.y1 - 14 ? tw.sand.wet : tw.sand.soft;
    let grip = 0;
    for (const o of this.things) {
      const near = Math.hypot(p.x - o.x, (p.y - o.y) * 1.5) < o.r;
      if (!near) continue;
      if (o.kind === 'mud') k *= tw.mudSlow;
      if (o.kind === 'ice') grip = 2.6;
      if (o.kind === 'dome' && p.run > 0.2 && this.t - (p.springAt ?? -9) > tw.domes.up + tw.domes.rest) { p.springAt = this.t; o.at = this.t; this.pop('Boing!', o.x, o.y - 16, '#ffc9a8'); this.sound = 'board'; }
      if (o.kind === 'vent' && !(p.boostUntil > this.t)) { p.boostUntil = this.t + 1.5; this.pop('Steam boost!', p.x, p.y - 30, '#ffa94d'); }
      if (o.kind === 'rooster' && p === this.down.catcher && this.t >= o.mad + 1 && !(p.boostUntil > this.t)) { p.boostUntil = this.t + 1.5; o.mad = this.t + 1.5; o.after = p; this.pop('Bawk! Run!', p.x, p.y - 30, '#ffd43b'); this.sound = 'squeak'; }
    }
    if (tw.roll) k *= slopeSpeed(rollAt(this.t), p.tx - p.x, p.ty - p.y, tw.roll);
    if (p.boostUntil > this.t) k *= tw.boost;
    p.speed = RUN * k; p.grip = grip;
  }

  /** The roosters strut up and down; one that is bumped chases whoever did it for a moment. */
  stepRoosters(dt) {
    const f = this.f;
    for (const o of this.things) {
      if (o.kind !== 'rooster') continue;
      if (this.t < o.mad) { // right at the runner's heels
        const p = o.after; const dx = p.x - p.face * 9 - o.x; const dy = p.y - o.y; const d = Math.hypot(dx, dy) || 1; const sp = Math.min(d / dt, 88);
        o.x += (dx / d) * sp * dt; o.y += (dy / d) * sp * dt; if (Math.abs(p.x - o.x) > 2) o.face = p.x > o.x ? 1 : -1;
        o.y0 = clamp(o.y, f.y0 + 16, f.y1 - 14); o.walking = true;
        continue;
      }
      if (this.t >= o.turnAt) {
        // a few steps, a stop to look or crow, then the other way
        o.walking = !o.walking; o.turnAt = this.t + (o.walking ? 1.2 + this.r() * 1.4 : 0.7 + this.r() * 0.6);
        if (o.walking) { o.way = -o.way; if (this.r() < 0.4) o.face = -o.face; } else if (this.r() < 0.6) o.crow = o.turnAt;
      }
      if (o.walking) o.y = clamp(o.y + o.way * 9 * dt, Math.max(f.y0 + 12, o.y0 - 12), Math.min(f.y1 - 3, o.y0 + 12));
    }
  }

  /** Rainbow Land: the fumbled ball bounces up off the candy grass for one more catch. */
  bounceUp() {
    const d = this.down; const b = this.ball;
    d.bounced = true; d.landed = false; d.tried = false; d.tap = null; d.zone = 'green';
    b.x0 = b.tx; b.y0 = b.ty; b.h0 = HANDS; b.t0 = this.t; b.T = 0.7;
    d.land = [b.tx, b.ty];
    b.vh = (GRAV * b.T) / 2;
    d.catchAt = this.t + b.T;
    this.pop('Boing! Again!', b.tx, b.ty - 26, '#f783ac', true);
    this.sound = 'board';
  }

  /** The village dog trots in, picks up the ball and brings it back: +2. */
  stepDog(dt) {
    const g = this.dog; if (!g) return;
    const [tx, ty] = g.got ? [this.qbX, this.cy + 20] : g.to;
    const dx = tx - g.x; const dy = ty - g.y; const dd = Math.hypot(dx, dy);
    if (dd > 2) { g.x += (dx / dd) * 110 * dt; g.y += (dy / dd) * 110 * dt; g.face = dx > 0 ? 1 : -1; }
    else if (!g.got) { g.got = true; this.score += this.tw.dog; this.pop(`Good dog! +${this.tw.dog}`, g.x, g.y - 14, '#ffd43b', true); this.sound = 'catch'; }
    if (g.got) { this.ball.x = g.x + 3 * (g.face || 1); this.ball.y = g.y; this.ball.h = 2; this.ball.state = 'dog'; }
    if (this.t - g.t0 > 2.2) { this.dog = null; if (this.ball.state === 'dog') this.ball.state = 'held'; }
  }

  // ---------- drawing ----------
  /**
   * The field, in fine pixels: the map's own ground, the end zone, the lines. Along the top
   * stands the map's backdrop (this.back: its sky moves, so it is drawn each frame under this).
   */
  paintField() {
    const Z = this.Z; const W = this.W; const H = this.H; const c = keptCanvas(W * Z, H * Z); const x = c.getContext('2d');
    const f = this.f; const look = this.look;
    this.back = paintBack(this.map, { W, h: f.y0 });
    // a football field is mown in darker stripes than the village green
    x.drawImage(paintGround(this.map, W, H - f.y0, look.tex === 'mown' ? { cols: ['#37b24d', '#2f9e44', '#2b8a3e'] } : undefined), 0, f.y0 * Z);
    x.drawImage(this.back.front, 0, 0);
    // Sunset Beach: the surf along the bottom, wet sand above it (fast running)
    if (this.tw.sand) {
      const sea = (f.y1 - 2) * Z;
      for (let i = 0; i < W * Z; i += 1) {
        const wet = (f.y1 - 14) * Z + Math.round(2.5 * Math.sin(i * 0.05) + 3 * Math.sin(i * 0.017 + 2));
        const foam = sea - Math.round(1.5 + 1.5 * Math.sin(i * 0.21) + Math.sin(i * 0.063));
        x.fillStyle = 'rgba(150,92,40,0.38)'; x.fillRect(i, wet, 1, foam - wet);
        x.fillStyle = 'rgba(255,244,214,0.5)'; x.fillRect(i, wet, 1, 1);
        if ((i * 7) % 13 < 3) { x.fillStyle = 'rgba(255,240,200,0.45)'; x.fillRect(i, wet + 4 + ((i * 11) % Math.max(1, foam - wet - 6)), 2, 1); }
        x.fillStyle = '#3bc9db'; x.fillRect(i, foam, 1, H * Z - foam);
        x.fillStyle = '#22b8cf'; x.fillRect(i, foam + 5 + ((i >> 3) % 2), 1, 1);
        x.fillStyle = '#ffffff'; x.fillRect(i, foam, 1, 2);
        x.fillStyle = '#e3fafc'; if ((i >> 1) % 3) x.fillRect(i, foam + 2, 1, 1);
      }
    }
    // the end zone: painted over the ground, which shows through a little
    const [e0, e1] = look.end === 'surf' ? ['#ffa94d', '#f08c00'] : look.end;
    x.save(); x.scale(Z, Z);
    x.globalAlpha = 0.84; x.fillStyle = e0; x.fillRect(this.endX, f.y0, W - this.endX, H - f.y0);
    x.globalAlpha = 0.5; x.fillStyle = e1;
    for (let k = -(H - f.y0); k < W - this.endX; k += 10) for (let j = 0; j < H - f.y0; j += 1) { const ex = this.endX + k + j; if (ex >= this.endX + 2 && ex < W) x.fillRect(ex, f.y0 + j, 2, 1); }
    x.globalAlpha = 1;
    const line = look.line;
    x.fillStyle = line; x.globalAlpha = 0.75;
    for (let lx = this.qbX + 12; lx < this.endX - 4; lx += 12) {
      x.fillRect(lx, f.y0, 1, H - f.y0);
      // hash marks
      for (const hy of [f.y0 + Math.round((H - f.y0) * 0.35), f.y0 + Math.round((H - f.y0) * 0.65)]) x.fillRect(lx + 6, hy, 1, 2);
    }
    x.globalAlpha = 1;
    x.fillRect(this.endX, f.y0, 2, H - f.y0);
    x.fillRect(0, f.y0, W, 1); x.fillRect(0, H - 1, W, 1); x.fillRect(f.x1, f.y0, 1, H - f.y0);
    // line of scrimmage
    x.fillStyle = '#74c0fc'; x.fillRect(this.qbX + 6, f.y0 + 1, 1, H - f.y0 - 2);
    x.restore();
    // the goal post, from above: a yellow crossbar on its post, in fine pixels (propart.js)
    paintGoalPost(x, Z, W - 6, this.cy);
    return c;
  }

  /** This play's puddles, ice, vents and the gravity well, under the buddies. */
  drawThings(ctx) {
    const blob = (cx, cy, rad, col, sq = 0.6) => { ctx.fillStyle = col; for (let yy = -Math.ceil(rad * sq); yy <= Math.ceil(rad * sq); yy += 1) { const w = Math.round(Math.sqrt(Math.max(0, rad * rad - (yy / sq) * (yy / sq)))); ctx.fillRect(cx - w, cy + yy, w * 2 + 1, 1); } };
    for (const o of this.things) {
      if (o.kind === 'mud') drawPool(ctx, 'mudDark', Math.round(o.x) + 0.5, Math.round(o.y) + 0.5, o.r + 1, (o.r + 1) * 0.66);
      else if (o.kind === 'ice') drawPool(ctx, 'iceBlue', Math.round(o.x) + 0.5, Math.round(o.y) + 0.5, o.r, o.r * 0.66);
      else if (o.kind === 'vent') {
        // a steam vent: a ring of rocks round a dark hole, white puffs rising (a boost, not a fire)
        blob(o.x, o.y, o.r + 1, '#1b1430'); blob(o.x, o.y, o.r, '#868e96'); blob(o.x, o.y, o.r - 2, '#343a40');
        for (let i = 0; i < 3; i += 1) {
          const k = ((this.t * 1.4 + i / 3) % 1); const py = Math.round(o.y - 2 - k * 16); const px = Math.round(o.x + Math.sin(k * 6 + i) * 2); const pr = 2 + Math.round(k * 2);
          blob(px, py, pr, k > 0.7 ? 'rgba(255,255,255,0.55)' : '#ffffff', 0.8);
        }
      } else if (o.kind === 'dome') this.drawDome(ctx, o);
      else if (o.kind === 'hole') {
        // a prairie dog's hole: a ring of dug-up earth round a dark opening
        blob(o.x, o.y, o.r + 3, '#9a6a3a', 0.6); blob(o.x, o.y - 1, o.r + 2, '#c8945a', 0.6); blob(o.x, o.y, o.r, '#1b1430', 0.6); blob(o.x, o.y, o.r - 1, '#3a2418', 0.6);
        ctx.fillStyle = '#e8c088'; ctx.fillRect(o.x - o.r - 2, o.y - 2, 2, 1); ctx.fillRect(o.x + o.r, o.y - 2, 2, 1);
      } else if (o.kind === 'well') {
        ctx.fillStyle = '#9775fa';
        for (let k = 0; k < 2; k += 1) { const rad = 4 + ((this.t * 8 + k * 7) % 14); const n = Math.round(rad * 6); for (let a = 0; a < n; a += 1) ctx.fillRect(Math.round(o.x + Math.cos((a / n) * Math.PI * 2) * rad), Math.round(o.y + Math.sin((a / n) * Math.PI * 2) * rad * 0.6), 1, 1); }
        blob(o.x, o.y, 2, '#ffd43b'); ctx.fillStyle = '#ffffff'; ctx.fillRect(o.x, o.y, 1, 1);
      }
    }
  }

  /** Zion Canyon: a hump of smooth slickrock, its old sand dunes showing as curved lines; it squashes when it is jumped on. */
  drawDome(ctx, o) {
    const s = this.t - o.at; const sq = s < 0.5 ? Math.sin(s * 25) * (1 - s * 2) * 1.5 : 0; const R = o.r + 1; const H = Math.max(4, Math.round(7 - sq));
    const cols = ['#a45a4c', '#c47a60', '#dc9a78', '#ebb692', '#f5d0b0', '#fce6cc'];
    ctx.fillStyle = shadeFor(this.map); ctx.fillRect(o.x - R + 1, o.y + 3, R * 2 + 1, 2);
    for (let i = -R - 1; i <= R + 1; i += 1) {
      const c = Math.sqrt(Math.max(0, 1 - (i / (R + 1.5)) ** 2)); const top = o.y + 2 - Math.round(c * (H + 1)); const bot = o.y + 2 + Math.round(c * 2);
      ctx.fillStyle = '#692c36'; ctx.fillRect(o.x + i, top - 1, 1, bot - top + 3);
      if (Math.abs(i) > R) continue;
      for (let y = top; y <= bot; y += 1) {
        const v = (y - top) / Math.max(1, bot - top); const band = (y - o.y + Math.round(Math.sin(i * 0.35) * 1.5) + 30) % 3 === 0;
        ctx.fillStyle = cols[clamp(Math.round(4.6 - v * 2.6 - (i / R) * 1.3 - (band ? 1 : 0)), 0, 5)]; ctx.fillRect(o.x + i, y, 1, 1);
      }
    }
  }

  /** Wild West: a prairie dog up out of its hole, standing tall to look (ducked, eyes shut, when bonked). */
  drawPrairieDog(ctx, o) {
    const bonked = this.t - (o.bonk ?? -9) < 0.4;
    const pal = { L: '#dcae6e', M: '#a8783e', C: '#f6e0b4', E: '#1b1430', N: '#4a2a24' };
    const rows = bonked
      ? ['.KKKK.', 'KLKKLK', 'KLLLLK', 'KMCCMK', 'KMCCMK']
      : ['.KKKK.', 'KLLLLK', 'KELLEK', 'KLNNLK', '.KCCK.', 'KMCCMK', 'KMCCMK', 'KMCCMK'];
    sprite(ctx, rows, pal, o.x, o.y + 1);
    if (bonked) { ctx.fillStyle = '#ffd43b'; ctx.fillRect(o.x - 4, o.y - 8, 1, 1); ctx.fillRect(o.x + 3, o.y - 9, 1, 1); ctx.fillRect(o.x, o.y - 10, 1, 1); }
  }

  /** The village dog (Forest Village), fetching a dropped ball. */
  drawDog(ctx) {
    const g = this.dog; if (!g) return;
    const pal = { B: '#a0612f', b: '#d08a5a', E: '#1b1430', N: '#1b1430', W: '#ffffff' };
    const step = Math.floor(this.t * 12) % 2;
    sprite(ctx, ['.......KK', 'K.....KbBK', 'KBKKKKKBEN', '.KBBBBBBK.', '.KBbBBbK..', step ? '.K.K.K.K..' : 'K.K...K.K.'], pal, Math.round(g.x), Math.round(g.y) + 1, (g.face || -1) < 0);
  }

  drawPlayer(ctx, p) {
    const x = Math.round(p.x); const y = Math.round(p.y);
    ctx.fillStyle = 'rgba(20,40,20,0.28)';
    ctx.fillRect(x - 5, y - 1, 10, 1); ctx.fillRect(x - 4, y, 8, 1);
    ctx.save();
    ctx.translate(x, Math.round(y - 11 - p.air));
    if (p.spin) ctx.rotate(p.spin);
    if (p.face < 0) ctx.scale(-1, 1);
    ctx.drawImage(p.pic, -12, -12);
    ctx.restore();
  }

  draw(ctx) {
    ctx.imageSmoothingEnabled = false;
    drawSky(ctx, this.back, this.t);
    ctx.drawImage(this.field, 0, 0);
    drawFront(ctx, this.back, this.t);
    ctx.save();
    ctx.scale(this.Z, this.Z);
    const d = this.down; const b = this.ball;
    const ring = (cx, cy, rad, col, n = Math.max(10, Math.round(rad * 6)), squash = 0.6) => { ctx.fillStyle = col; for (let a = 0; a < n; a += 1) ctx.fillRect(Math.round(cx + Math.cos((a / n) * Math.PI * 2) * rad), Math.round(cy + Math.sin((a / n) * Math.PI * 2) * rad * squash), 1, 1); };
    const cone = (cx, cy, k) => {
      // the cone's picture is in fine pixels (propart.js): its foot where the old 5 x 5 cone stood
      if (!this.conePic || lostCanvas(this.conePic)) this.conePic = conePic();
      ctx.drawImage(this.conePic, cx - 2.5, cy - 5, 7, 6.5);
      // the royal banner, on a pole beside its cone
      if (k && k === d.banner) { ctx.fillStyle = '#1b1430'; ctx.fillRect(cx + 3, cy - 12, 1, 12); ctx.fillRect(cx + 4, cy - 12, 6, 5); ctx.fillStyle = Math.floor(this.t * 4) % 2 ? '#7048e8' : '#845ef7'; ctx.fillRect(cx + 4, cy - 11, 5, 3); ctx.fillStyle = '#ffd43b'; ctx.fillRect(cx + 6, cy - 10, 1, 1); }
    };
    this.drawThings(ctx);
    if (this.tw.roll) { drawCoconuts(ctx, this.t, 0, this.W, this.f.y0, this.H); drawLanterns(ctx, this.W, this.t); }
    this.fans.draw(ctx, Math.round(this.W * this.fans.seat), this.f.y0 - 1, this.W); // behind the players
    if (this.phase === 'play') {
      if (d.stage === 'pick') {
        const pulse = Math.floor(this.t * 3) % 2;
        for (const k of Object.keys(ROUTES)) { const [cx, cy] = d.cones[k]; ring(cx, cy, 8, pulse ? '#ffd43b' : '#ffe066'); cone(cx, cy, k); }
      } else if (d.route && d.stage !== 'done') {
        const [cx, cy] = d.cones[d.route]; cone(cx, cy, d.route);
      }
    }
    for (const p of [this.kid, this.vis]) p.paint(this.t);
    // where it's coming down: a cross with a ring as big as the catcher's reach
    if (b.state === 'air') {
      const mx = Math.round(b.tx); const my = Math.round(b.ty);
      const mark = this.look.tex === 'snow' ? 'rgba(28,126,214,' : 'rgba(255,255,255,';
      // a dark edge under the ring and cross, so they show on sand, stone and candy
      ring(mx, my + 1, this.reach, 'rgba(27,20,48,0.5)', undefined, 1);
      ring(mx, my, this.reach, `${mark}0.85)`, undefined, 1);
      ctx.fillStyle = '#1b1430'; ctx.fillRect(mx - 3, my - 1, 7, 3); ctx.fillRect(mx - 1, my - 2, 3, 5);
      ctx.fillStyle = `${mark}1)`; ctx.fillRect(mx - 2, my, 5, 1); ctx.fillRect(mx, my - 1, 1, 3);
    }
    // the CATCH button: gray until the throw, then red, yellow, green
    if (this.phase === 'play' && d.catcher === this.kid && (d.stage === 'wait' || d.stage === 'air')) {
      const bt = this.button();
      const col = d.stage === 'wait' ? '#868e96' : d.tried ? '#495057' : { red: '#fa5252', yellow: '#fcc419', green: '#40c057', late: '#495057' }[this.buttonColor()];
      const disc = (rad, from, to, shrink = 0) => {
        for (let yy = from; yy <= to; yy += 1) { const hw = Math.round(Math.sqrt(Math.max(0, rad * rad - yy * yy))) - shrink; if (hw > 0) ctx.fillRect(bt.x - hw, bt.y + yy, hw * 2 + 1, 1); }
      };
      ctx.fillStyle = '#1b1430'; disc(bt.r + 1, -bt.r - 1, bt.r + 1);
      ctx.fillStyle = col; disc(bt.r, -bt.r, bt.r);
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; disc(bt.r, -bt.r + 2, -bt.r + 3, 3);
    }
    const things = [this.kid, this.vis].map((p) => ({ y: p.y, draw: () => this.drawPlayer(ctx, p) }));
    if (this.dog) things.push({ y: this.dog.y, draw: () => this.drawDog(ctx) });
    for (const o of this.things) if (o.kind === 'hole' && this.dogUp(o)) things.push({ y: o.y, draw: () => this.drawPrairieDog(ctx, o) });
    for (const o of this.things) if (o.kind === 'rooster') things.push({ y: o.y, draw: () => drawRooster(ctx, this.t, o) });
    if (this.phase !== 'ready') {
      // the ball's shadow, then the ball
      ctx.fillStyle = shadeFor(this.map);
      const sw = Math.max(2, 6 - Math.round(b.h / 8));
      if (b.state !== 'held') ctx.fillRect(Math.round(b.x - sw / 2), Math.round(b.y), sw, 1);
      things.push({ y: b.y + 0.6, draw: () => this.drawBall(ctx) });
    }
    things.sort((a, c) => a.y - c.y).forEach((th) => th.draw());
    ctx.restore();
  }

  drawBall(ctx) {
    const b = this.ball; const d = this.down;
    if (b.state === 'air' && b.spiral) {
      ctx.fillStyle = '#fff3bf';
      for (let i = 1; i <= 4; i += 1) {
        const s = (this.t - b.t0) - i * 0.05; if (s <= 0) continue;
        const k = Math.min(1, s / b.T);
        ctx.fillRect(Math.round(b.x0 + (b.tx - b.x0) * k), Math.round(b.y0 + (b.ty - b.y0) * k - (b.h0 + b.vh * s - (GRAV * s * s) / 2)), 1, 1);
      }
    }
    let a = 0; let laces = true;
    if (b.state === 'air') {
      // points along its path on screen; a wobbly one tumbles; a spiral turns its laces away and back
      const s = this.t - b.t0; const vx = (b.tx - b.x0) / b.T; const vy = (b.ty - b.y0) / b.T - (b.vh - GRAV * s);
      a = Math.atan2(vy, vx);
      if (d.zone === 'red') a = b.spin; else if (d.zone === 'yellow') a += Math.sin(b.spin) * 0.4;
      if (b.spiral && Math.floor(b.spin) % 2) laces = false;
    } else if (b.state !== 'held') a = b.spin;
    const f = this.ballPics[laces ? 0 : 1][footHeading(a)];
    ctx.drawImage(f.pic, Math.round(b.x - f.mx), Math.round(b.y - b.h + 0.5 - f.my));
  }

  drawHud(ctx, scale) {
    const S = scale; const W = this.W * S;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const text = (s, x, y, px, color = '#ffffff') => {
      ctx.font = `${Math.round(px)}px "Jersey 10", monospace`;
      ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, px / 7); ctx.strokeStyle = '#1b1430';
      ctx.strokeText(s, x, y); ctx.fillStyle = color; ctx.fillText(s, x, y);
    };
    const u = S * 4;
    const d = this.down;
    const secs = Math.ceil(this.left);
    text(`${this.score}`, W / 2, u * 2.4, u * 3.4, '#ffd43b');
    text(`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`, W / 2, u * 5.1, u * 1.6, secs <= 10 && this.phase === 'play' ? '#ff8787' : '#e9ecef');
    const hint = (s) => text(s, W / 2, (this.H - 7) * S, u * 1.6, '#ffffff');
    if (this.phase === 'play') {
      if (d.stage === 'pick') {
        if (this.ready()) hint(`${d.thrower.name} throws to ${d.catcher.name}. Tap a cone!`);
        for (const k of Object.keys(ROUTES)) text(`${ROUTES[k].name} ${this.pts(k) * (d.banner === k ? 2 : 1)}`, d.cones[k][0] * S, (d.cones[k][1] + 7) * S, u * 1.4, d.banner === k ? '#e599f7' : '#ffd43b');
      }
      // the aiming meter over the thrower; it stays a moment once stopped
      if (d.stage === 'aim' || d.stage === 'wait') {
        const m = this.meter(); const th = d.thrower;
        const mw = u * 12; const mh = u * 1.4; const mx = clamp(th.x * S - mw / 2 + u * 3, u, W - mw - u); const my = (th.y - 34) * S;
        drawMeter(ctx, (k) => zoneAt(k, this.tier), m, mx, my, mw, mh, S);
        if (d.stage === 'aim') hint(th === this.kid ? 'Tap to aim the throw!' : `${th.name} is aiming...`);
      }
      if (d.stage === 'wait' && d.catcher === this.kid) hint('Run to the cone! Tap or drag.');
      if (d.stage === 'air' && d.catcher === this.kid && !d.tried) hint(this.buttonColor() === 'red' ? (d.zone === 'green' ? 'Get to the spot!' : 'It wobbles! Stay under it!') : 'Tap CATCH!');
      if (d.catcher === this.kid && (d.stage === 'wait' || d.stage === 'air')) { const bt = this.button(); text('CATCH', bt.x * S, bt.y * S, u * 1.3, '#ffffff'); }
    }
    for (const p of this.pops) {
      const age = (this.t - p.at) / 1.1;
      ctx.globalAlpha = Math.min(1, (1 - age) * 3);
      const [px, size] = keepIn(ctx, p.text, p.x * S, u * (p.big ? 2.4 : 1.7), W);
      text(p.text, px, Math.max(u * 7.5, (p.y - age * 10) * S), size, p.color);
      ctx.globalAlpha = 1;
    }
    if (this.phase === 'ready' && Math.floor(this.t * 2) % 3) text(this.locked ? "That's all our games today!" : 'Tap to play!', W / 2, (this.H - 7) * S, u * 1.8);
    if (this.phase === 'ready' && !this.locked) {
      text(this.tw.name, W / 2, u * 10, u * 1.8, '#ffd43b');
      text(this.tw.tip, W / 2, u * 12.2, u * 1.4, '#ffffff');
    }
    if (this.phase === 'over' && this.t - this.overAt > 0.3) {
      const cy = (this.top + 26) * S;
      ctx.fillStyle = 'rgba(27,20,48,0.85)';
      const bw = Math.min(W * 0.8, u * 34); const bh = u * 10;
      ctx.fillRect(W / 2 - bw / 2, cy - bh / 2, bw, bh);
      ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = S; ctx.strokeRect(W / 2 - bw / 2, cy - bh / 2, bw, bh);
      text(`Time's up! ${this.score} points`, W / 2, cy - u * 2.6, u * 2.6, '#ffd43b');
      text(this.newBest ? 'New best!' : `Best ${this.best} points`, W / 2, cy, u * 1.8, this.newBest ? '#b2f2bb' : '#e9ecef');
      text(`${this.caught} of ${this.plays} ${this.plays === 1 ? 'pass' : 'passes'} caught`, W / 2, cy + u * 2.1, u * 1.4, '#e9ecef');
      if (this.t - this.overAt > 1.2) text('Tap to play again', W / 2, cy + u * 3.8, u * 1.4, '#ffffff');
    }
  }
}
