// Hockey with a visiting buddy: a top-down rink, two small goals, 60 seconds.
//
// Tap (or drag) on the ice and your buddy skates there. Whoever has the puck
// skates 15% slower. Press and hold the round button: a needle sweeps over red,
// yellow and a thin green band; let go to shoot (if you have the puck) or to
// steal (if you're close to the buddy who has it). The color decides the odds:
//   shot:  red 5%, yellow 25%, green 55% to score from the slot (the aim is a
//          random angle, so from farther away the goal is a smaller target);
//          right in front of the net (about a buddy away) it's red 15%,
//          yellow 80%, green all but certain (Taylor, 2026-11-27)
//   steal: green 80% steal / 20% knocked loose / 0% kept,
//          yellow 50 / 40 / 10, red 20 / 30 / 50.
// A shot that runs into the other buddy is theirs. A missed shot bounces off the
// boards and slows down until somebody picks it up. Losing the puck to a steal
// or a knock freezes you for a second. The visitor plays by the same rules.
//
// The rink is longer than the screen: the view slides along to keep your buddy
// in sight, and an arrow at the edge points to the puck when it's off screen.
//
// Same interface as Play in play.js (tap, drag, step, draw, drawHud), plus
// press() / release() for the button.
import { Player, playLook, rng, canvas, cellsCanvas, clamp, HAPPY } from './play.js';
import { ZONE_COLORS, needle as sweepAt, zoneAt as zoneOf, pickZone, drawMeter, addPop, keepIn } from './meter.js';
import { fieldLook, shadeFor, sprite, drawIguana } from './fieldlooks.js';
import { drawPool, propBallCells, paintNet, rimmed } from './propart.js';
import { rollAt, drawLanterns, drawRunoff } from './deckroll.js';
import { FZ, paintBack, drawSky, drawFront, paintGround, paintIce, oval } from './fieldart.js';
import { HOCKEY_TWISTS, twistFor } from './mapplay.js';
import { FanWatch } from './fans.js';
import { SPRITES } from './maparts.js';
import { keptCanvas } from './pixelkit.js';

export const GAME_SECONDS = 60;
export const SHOT_ODDS = { red: 0.05, yellow: 0.25, green: 0.55 };
/** [steal, knocked loose, kept] */
export const STEAL_ODDS = { green: [0.8, 0.2, 0], yellow: [0.5, 0.4, 0.1], red: [0.2, 0.3, 0.5] };
// For an aim error drawn from a normal curve, P(|error| < z * sigma) = the shot odds
export const Z = { red: 0.0627, yellow: 0.3186, green: 0.7554 };

const SKATE = 66; // top speed, pixels a second
const CARRY = 0.85; // with the puck
const GLIDE = 4.5; // how quickly skating speed follows where you're heading
const PUCK_KEEP = 0.55; // a sliding puck keeps this much of its speed each second
const SHOT_SPEED = 230;
const PICKUP = 7;
const STEAL_REACH = 17;
const MOUTH = 9; // half the goal's width (a map can make it wider)
const SWEEP = 0.65; // seconds for the needle to cross the meter once
const RINK_LENGTH = 1.6; // the rink is this many screens long
const AI_SKILL = { green: 0.18, yellow: 0.42, red: 0.4 };
export const CLOSE = 45; // past NEAR, shots from this close (pixels) or closer get the full SHOT_ODDS
// About a buddy away from the net (the puck within NEAR pixels), shots score
// more: green all but always, most yellows (Taylor, 2026-11-27). From NEAR out
// to FAR the odds ease back to the usual ones; from FAR out nothing changes.
export const NEAR = 30;
export const FAR = 75;
export const NEAR_ODDS = { red: 0.15, yellow: 0.8, green: 0.999 };

/** P(|normal| < z) */
export function within(z) {
  // Abramowitz and Stegun 7.1.26 for erf(z / sqrt 2); good to about 1e-7
  const x = Math.abs(z) / Math.SQRT2; const t = 1 / (1 + 0.3275911 * x);
  return 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
}

/** The z with within(z) = p. */
function zFor(p) {
  let lo = 0; let hi = 8;
  for (let i = 0; i < 40; i += 1) { const m = (lo + hi) / 2; if (within(m) < p) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

/** How far the aim can stray, in goal half-angles, so that P(score) = within(shotZ). */
export function shotZ(zone, dist) {
  const far = (d) => Z[zone] / Math.max(1, d / CLOSE);
  if (dist >= FAR) return far(dist);
  if (dist <= NEAR) return zFor(NEAR_ODDS[zone]);
  // ease the odds (not the spread) from NEAR_ODDS down to the usual ones at FAR
  const f = (dist - NEAR) / (FAR - NEAR);
  return zFor(NEAR_ODDS[zone] + (within(far(FAR)) - NEAR_ODDS[zone]) * f);
}

/** Where the needle is (0 to 1) after holding for `held` seconds. */
export const needle = (held) => sweepAt(held, SWEEP);

/** Which color the needle is on. tier: the stick (1-3); better sticks widen green a little. */
export function zoneAt(m, tier = 1) {
  // a good stick makes green half again as wide, a super one twice (Taylor, 2026-11-05)
  return zoneOf(m, 0.035 + 0.02 * (Math.max(1, tier) - 1), 0.17);
}

function gauss(r) {
  let u = 0; let v = 0;
  while (u === 0) u = r();
  while (v === 0) v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** A lighter shade of a hex color: the top edge of a board. */
const lighter = (hex) => { const n = parseInt(hex.slice(1), 16); const up = (v) => Math.round(v + (255 - v) * 0.35); return `rgb(${up(n >> 16)},${up((n >> 8) & 255)},${up(n & 255)})`; };

const lerpX = (a, b, k) => a + (b - a) * k;

export class Hockey {
  constructor(opts) {
    this.kind = 'hockey';
    this.W = opts.W; this.H = opts.H;
    this.best = opts.best || 0;
    this.r = rng(opts.seed || 1);
    this.t = 0; this.pops = [];
    this.top = 26;
    this.Z = FZ; // the rink is painted in fine pixels: the canvas is W * Z by H * Z (js/fieldart.js)
    this.RW = Math.round(this.W * RINK_LENGTH);
    this.rink = { x0: 5, x1: this.RW - 6, y0: this.top + 8, y1: this.H - 4 };
    const rk = this.rink;
    this.cx = Math.round((rk.x0 + rk.x1) / 2); this.cy = Math.round((rk.y0 + rk.y1) / 2) + 4;
    this.goalL = rk.x0 + 14; this.goalR = rk.x1 - 14;
    // the kid's map: its own rink and twist (fieldlooks.js, mapplay.js)
    this.map = opts.map || 'bg-meadow';
    this.look = fieldLook(this.map); this.tw = twistFor(HOCKEY_TWISTS, this.map);
    this.mouth = this.tw.mouth || MOUTH; this.keep = this.tw.keep || PUCK_KEEP; this.glide = this.tw.glide || GLIDE;
    this.setupTwist();
    // the map's critters come to watch (fans.js)
    this.fans = new FanWatch({ map: this.map, r: this.r, dry: opts.fanDry || 0, onFan: opts.onFan, onSeen: opts.onFanSeen });
    this.kid = new Player(playLook(opts.kid.buddy, opts.kid.gear, 'hockey'), opts.kid.name, 11, this.cx - 34, this.cy);
    this.vis = new Player(playLook(opts.visitor.buddy, opts.visitor.gear, 'hockey'), opts.visitor.name, 23, this.cx + 34, this.cy);
    this.kid.tier = opts.kid.gear?.hockey || 1; this.vis.tier = opts.visitor.gear?.hockey || 1;
    for (const p of [this.kid, this.vis]) { p.svx = 0; p.svy = 0; p.frozen = 0; p.noPick = 0; }
    this.field = this.paintRink();
    // the game's own puck picture (propart.js): 5 x 4, its bottom on the puck's spot; on a dark
    // rink the black puck gets a pale rim so it shows (7 x 6)
    const puck = propBallCells(this.tw.puck || 'puck');
    this.puckPic = cellsCanvas(this.look.rink.dark && !this.tw.puck ? rimmed(puck, '#fff3bf') : puck);
    // in the corner, where the rink curves away
    this.button = { x: this.W - 15, y: this.H - 15, r: 12 };
    this.camX = this.camFor(this.cx);
    this.locked = false;
    this.reset();
  }

  reset() {
    this.phase = 'ready'; this.score = 0; this.newBest = false; this.overAt = 0;
    this.fans.newGame();
    this.goals = { kid: 0, vis: 0 };
    this.left = GAME_SECONDS;
    this.charge = null; this.ai = { charge: null, stealAt: 0, plan: 0 };
    this.faceoff(false);
    for (const p of [this.kid, this.vis]) p.brain.set(HAPPY);
  }

  /** Puck in the middle, buddies either side; play starts after a short countdown. */
  faceoff(countdown = true) {
    this.puck = { x: this.cx, y: this.cy, vx: 0, vy: 0, owner: null, inNet: false };
    const place = (p, x, face) => { p.x = x; p.y = this.cy; p.tx = x; p.ty = this.cy; p.svx = 0; p.svy = 0; p.face = face; p.frozen = 0; };
    place(this.kid, this.cx - 30, 1); place(this.vis, this.cx + 30, -1);
    this.dropAt = countdown ? this.t + 1.2 : Infinity;
    this.camX = this.camFor(this.kid.x + 15);
    this.charge = null; this.ai.charge = null;
  }

  other(p) { return p === this.kid ? this.vis : this.kid; }

  /** Where the view starts to have rink x in the middle of the screen. */
  camFor(x) { return clamp(x - this.W / 2, 0, this.RW - this.W); }

  pop(text, x, y, color, big) { addPop(this, text, x, y, color, big); }

  get bounds() { const rk = this.rink; return { x0: rk.x0 + 6, x1: rk.x1 - 6, y0: rk.y0 + 6, y1: rk.y1 - 2 }; }

  onButton(x, y) { const b = this.button; return Math.hypot(x - b.x, y - b.y) <= b.r * 1.35; }

  start() {
    if (this.locked) { this.pop('No more games today!', this.cx, this.cy - 20, '#ffa8a8', true); return; }
    this.phase = 'play';
    this.faceoff(true);
  }

  tap(x, y) {
    if (this.phase === 'over') { if (this.t - this.overAt > 1.2) this.reset(); return; }
    if (this.phase === 'ready') { this.start(); return; }
    this.skateTo(x + this.camX, y);
  }

  drag(x, y) { if (this.phase === 'play') this.skateTo(x + this.camX, y); }

  skateTo(x, y) {
    const b = this.bounds;
    this.kid.tx = clamp(x, b.x0, b.x1); this.kid.ty = clamp(y + 8, b.y0, b.y1);
  }

  /** What the button does right now: 'shoot', 'steal' or null. */
  action() {
    const k = this.kid;
    if (this.phase !== 'play' || this.t < this.dropAt || this.t < k.frozen) return null;
    if (this.puck.owner === k) return 'shoot';
    if (this.puck.owner === this.vis && Math.hypot(this.vis.x - k.x, this.vis.y - k.y) < STEAL_REACH + 6) return 'steal';
    return null;
  }

  press() {
    if (this.phase === 'ready') { this.start(); return; }
    if (this.phase !== 'play' || this.charge) return;
    if (this.t < this.dropAt || this.t < this.kid.frozen) return;
    this.charge = { t0: this.t };
  }

  release() {
    const c = this.charge;
    if (!c) return;
    this.charge = null;
    if (this.phase !== 'play') return;
    const zone = zoneAt(needle(this.t - c.t0), this.kid.tier);
    const k = this.kid; const v = this.vis;
    if (this.puck.owner === k) { this.shoot(k, zone); return; }
    if (this.puck.owner === v && Math.hypot(v.x - k.x, v.y - k.y) < STEAL_REACH + 6) { this.steal(k, v, zone); return; }
    this.pop(this.puck.owner ? 'Get closer!' : 'Grab the puck!', k.x, k.y - 28, '#ffa8a8');
  }

  shoot(p, zone) {
    const pk = this.puck;
    const gx = p === this.kid ? this.goalR : this.goalL;
    const dx = gx - pk.x; const dy = this.cy - pk.y;
    const dist = Math.hypot(dx, dy);
    const half = Math.atan2(this.mouth - 1.5, Math.max(4, Math.abs(dx))) * (Math.abs(dx) / Math.max(dist, 1));
    // the aim spread is sized so the odds hold from CLOSE in (better still
    // right in front of the net); farther out the goal looks smaller, so the
    // same spread misses more often (shotZ)
    const spread = Math.max(0.02, half) / shotZ(zone, dist);
    const aim = Math.atan2(dy, dx) + gauss(this.r) * spread;
    pk.owner = null; pk.vx = Math.cos(aim) * SHOT_SPEED; pk.vy = Math.sin(aim) * SHOT_SPEED;
    p.noPick = this.t + 0.35;
    // Moon Base: a lob flies over the other buddy for the first part of its flight
    if (this.tw.lob) { pk.lob = { t0: this.t, T: this.tw.lob, by: p }; }
    p.face = dx > 0 ? 1 : -1;
    p.brain.impulse('kick', 1);
    this.pop(zone === 'green' ? 'Great shot!' : zone === 'yellow' ? 'Shot!' : 'Wild shot!', p.x, p.y - 28, ZONE_COLORS[zone]);
    this.sound = 'shot';
  }

  steal(thief, carrier, zone) {
    const [ps, pl] = STEAL_ODDS[zone];
    const x = this.r();
    thief.brain.impulse('kick', 1);
    if (x < ps) {
      this.puck.owner = thief;
      carrier.frozen = this.t + 1; carrier.brain.impulse('dizzy', 1);
      this.pop('Stolen!', thief.x, thief.y - 28, ZONE_COLORS[zone], true);
      this.sound = 'steal';
    } else if (x < ps + pl) {
      // knocked away from both of them
      const pk = this.puck;
      const away = Math.atan2(pk.y - (thief.y + carrier.y) / 2, pk.x - (thief.x + carrier.x) / 2) + (this.r() - 0.5) * 1.2;
      pk.owner = null; pk.vx = Math.cos(away) * 130; pk.vy = Math.sin(away) * 130;
      thief.noPick = carrier.noPick = this.t + 0.3;
      carrier.frozen = this.t + 1; carrier.brain.impulse('dizzy', 1);
      this.pop('Knocked loose!', carrier.x, carrier.y - 28, ZONE_COLORS[zone]);
      this.sound = 'steal';
    } else {
      thief.frozen = this.t + 0.35;
      this.pop('Blocked!', carrier.x, carrier.y - 28, '#ffa8a8');
    }
  }

  step(dt) {
    dt = Math.min(dt, 0.1);
    this.t += dt;
    this.pops = this.pops.filter((p) => this.t - p.at < 1.1);
    if (this.phase === 'play') {
      const live = this.t >= this.dropAt && !this.celebrate;
      if (live) {
        this.left = Math.max(0, this.left - dt);
        this.think(dt);
      }
      if (this.celebrate && this.t >= this.celebrate) { this.celebrate = 0; this.faceoff(true); }
      if (this.left <= 0 && !this.celebrate) { this.end(); }
    }
    this.stepTwist(dt);
    this.fans.step(dt, this.phase === 'play');
    for (const p of [this.kid, this.vis]) this.skate(p, dt);
    // the buddies bump instead of skating through each other
    const k = this.kid; const v = this.vis;
    const dx = v.x - k.x; const dy = (v.y - k.y) * 1.6; const d = Math.hypot(dx, dy) || 0.01;
    if (d < 11) { const push = (11 - d) / 2; k.x -= (dx / d) * push; v.x += (dx / d) * push; k.y -= (dy / d) * push / 1.6; v.y += (dy / d) * push / 1.6; }
    this.stepPuck(dt);
    for (const p of [this.kid, this.vis]) p.lookAt = [this.puck.x, this.puck.y - 4];
    // the view follows your buddy, a little ahead of where it's skating
    const want = this.camFor(k.x + clamp(k.svx * 0.4, -30, 30));
    this.camX += (want - this.camX) * Math.min(1, dt * 5);
  }

  end() {
    this.phase = 'over'; this.overAt = this.t; this.charge = null;
    this.score = this.goals.kid;
    this.newBest = this.score > this.best;
    if (this.newBest) this.best = this.score;
    const win = this.goals.kid > this.goals.vis; const tie = this.goals.kid === this.goals.vis;
    this.kid.brain.impulse(win ? 'cheer' : tie ? 'giggle' : 'surprise', 1);
    this.vis.brain.impulse(win ? 'surprise' : tie ? 'giggle' : 'cheer', 1);
    this.sound = 'over';
  }

  skate(p, dt) {
    const frozen = this.t < p.frozen || (this.phase === 'play' && this.t < this.dropAt);
    const top = frozen || this.phase === 'over' ? 0 : SKATE * (this.puck.owner === p ? CARRY : 1) * (this.inMud(p) ? 0.6 : 1);
    const dx = p.tx - p.x; const dy = p.ty - p.y; const d = Math.hypot(dx, dy);
    let wx = 0; let wy = 0;
    if (d > 1.5 && top > 0) { const sp = top * Math.min(1, d / 14); wx = (dx / d) * sp; wy = (dy / d) * sp; }
    const k = 1 - Math.exp(-this.glide * dt);
    p.svx += (wx - p.svx) * k; p.svy += (wy - p.svy) * k;
    p.x += p.svx * dt; p.y += p.svy * dt;
    const b = this.bounds;
    if (p.x < b.x0 || p.x > b.x1) { p.x = clamp(p.x, b.x0, b.x1); p.svx *= -0.3; }
    if (p.y < b.y0 || p.y > b.y1) { p.y = clamp(p.y, b.y0, b.y1); p.svy *= -0.3; }
    const sp = Math.hypot(p.svx, p.svy);
    p.run = Math.min(1, sp / 45);
    p.stride += dt * 7 * (p.run > 0.1 ? 1 : 0); // long, gliding strides
    if (Math.abs(p.svx) > 6) p.face = p.svx > 0 ? 1 : -1;
    p.vx = p.svx; p.vy = p.svy;
  }

  blade(p) { return [p.x + p.face * 6, p.y]; }

  stepPuck(dt) {
    const pk = this.puck; const rk = this.rink;
    if (pk.owner) {
      const [bx, by] = this.blade(pk.owner);
      pk.x += (bx - pk.x) * Math.min(1, dt * 20); pk.y += (by - pk.y) * Math.min(1, dt * 20);
      pk.vx = pk.owner.svx; pk.vy = pk.owner.svy;
      this.ventToss(pk);
      if (this.weeds.length) this.weedBump(pk);
      if (this.tw.goblins) this.goblinBonk(pk);
      if (this.iguana) this.iguanaWhack(pk);
      return;
    }
    const px = pk.x;
    pk.x += pk.vx * dt; pk.y += pk.vy * dt;
    const keep = Math.pow(this.keep, dt);
    pk.vx *= keep; pk.vy *= keep;
    if (pk.inNet) { pk.vx *= 0.5; pk.vy *= 0.5; this.netStop(pk); return; }
    if (pk.lob && this.t - pk.lob.t0 >= pk.lob.T) pk.lob = null;
    this.twistPuck(pk, dt);
    // goals: crossing a goal line between the posts
    const inMouth = Math.abs(pk.y - this.cy) < this.mouth;
    if (this.phase === 'play' && !this.celebrate && inMouth) {
      if (px < this.goalR && pk.x >= this.goalR) return this.goal(this.kid);
      if (px > this.goalL && pk.x <= this.goalL) return this.goal(this.vis);
    }
    // the backs and sides of the nets
    for (const gx of [this.goalL, this.goalR]) {
      const back = gx === this.goalL ? gx - 6 : gx + 6;
      const lo = Math.min(gx, back); const hi = Math.max(gx, back);
      if (pk.x > lo && pk.x < hi && Math.abs(pk.y - this.cy) < this.mouth + 1 && !inMouth) pk.vy = -pk.vy;
      if (pk.x > lo - 1 && pk.x < hi + 1 && Math.abs(pk.y - this.cy) < this.mouth && ((gx === this.goalL && px < lo) || (gx === this.goalR && px > hi))) { pk.vx = -pk.vx * 0.6; pk.x = px; }
    }
    // the boards
    if (pk.x < rk.x0 + 3) { pk.x = rk.x0 + 3; pk.vx = Math.abs(pk.vx) * 0.75; this.sound = 'board'; }
    if (pk.x > rk.x1 - 3) { pk.x = rk.x1 - 3; pk.vx = -Math.abs(pk.vx) * 0.75; this.sound = 'board'; }
    if (pk.y < rk.y0 + 3) { pk.y = rk.y0 + 3; pk.vy = Math.abs(pk.vy) * 0.75; this.sound = 'board'; }
    if (pk.y > rk.y1 - 2) { pk.y = rk.y1 - 2; pk.vy = -Math.abs(pk.vy) * 0.75; this.sound = 'board'; }
    // somebody picks it up (a shot that runs into the other buddy is theirs)
    if (this.phase !== 'play' || this.t < this.dropAt || this.celebrate) return;
    for (const p of [this.kid, this.vis]) {
      if (this.t < p.noPick || this.t < p.frozen) continue;
      if (pk.lob && this.t - pk.lob.t0 < pk.lob.T) continue;
      const [bx, by] = this.blade(p);
      if (Math.hypot(bx - pk.x, by - pk.y) < PICKUP || Math.hypot(p.x - pk.x, p.y - pk.y) < PICKUP) {
        const fast = Math.hypot(pk.vx, pk.vy) > 120;
        pk.owner = p;
        if (fast) this.pop('Blocked!', p.x, p.y - 28, '#ffffff');
        break;
      }
    }
  }

  /** A puck in the net stays in it: the mesh at the back and sides stops it. */
  netStop(pk) {
    pk.x = pk.x < this.cx ? clamp(pk.x, this.goalL - 3, this.goalL) : clamp(pk.x, this.goalR, this.goalR + 3);
    pk.y = clamp(pk.y, this.cy - this.mouth + 3, this.cy + this.mouth - 3);
  }

  goal(scorer) {
    const pk = this.puck;
    pk.inNet = true; this.netStop(pk);
    if (scorer === this.kid) {
      this.goals.kid += 1;
      const w = this.fans.great(); if (w) this.pop(w, this.camX + this.W * this.fans.seat, this.rink.y0 + 8, '#ff8fa3', true);
    } else this.goals.vis += 1;
    scorer.brain.impulse('cheer', 1);
    this.other(scorer).brain.impulse('surprise', 1);
    this.pop('GOAL!', pk.x < this.cx ? pk.x + 26 : pk.x - 26, this.cy - 22, '#ffd43b', true);
    this.celebrate = this.t + 2;
    this.charge = null; this.ai.charge = null;
    this.sound = 'goal';
  }

  // ---------- the map's twist ----------
  /** Places the map's things on the rink: doors, vents, mud, bumpers, the seal's hole. */
  setupTwist() {
    const tw = this.tw; const rk = this.rink; const r = rng(91);
    const midY = (rk.y0 + rk.y1) / 2; const span = rk.y1 - rk.y0;
    this.things = [];
    const add = (kind, x, y, rad, more = {}) => this.things.push({ kind, x: Math.round(x), y: Math.round(y), r: rad, ...more });
    if (tw.doors) {
      // a pair: top board on the left half, bottom board on the right half
      add('door', this.cx - (this.cx - rk.x0) * 0.55, rk.y0 + 7, 6, { twin: 1 });
      add('door', this.cx + (rk.x1 - this.cx) * 0.55, rk.y1 - 6, 6, { twin: 0 });
    }
    if (tw.vents) for (let i = 0; i < tw.vents; i += 1) add('vent', rk.x0 + 50 + ((rk.x1 - rk.x0 - 100) * (i + 0.5)) / tw.vents, midY + (i % 2 ? -1 : 1) * span * 0.22, 5, { phase: i * 1.3 });
    if (tw.mud) for (let i = 0; i < tw.mud; i += 1) add('mud', rk.x0 + 45 + ((rk.x1 - rk.x0 - 90) * (i + 0.2 + r() * 0.6)) / tw.mud, rk.y0 + 12 + r() * (span - 24), 9);
    if (tw.bumpers) { add('bumper', this.cx - 40, midY - span * 0.18, 6); add('bumper', this.cx + 40, midY + span * 0.18, 6); }
    if (tw.seal) add('hole', this.cx + (this.r() < 0.5 ? -1 : 1) * 55, midY + span * 0.2, 6);
    if (tw.well) add('well', this.cx, midY, 7);
    // goblin rocks: spread along the rink, off the middle line and well away from the nets
    if (tw.goblins) for (let i = 0; i < tw.goblins.n; i += 1) { const x = lerpX(this.goalL + 58, this.goalR - 58, tw.goblins.n > 1 ? i / (tw.goblins.n - 1) : 0.5); const y = midY + (i % 2 ? -1 : 1) * span * 0.26; add('goblin', x, y, 6, { hx: x, hy: y, h: 17 + (i % 2) * 3, open: 0, hitAt: -9, seed: i }); }
    this.sealAt = tw.seal ? tw.seal.every : Infinity; this.waveAt = tw.waves ? tw.waves.every : Infinity;
    this.flow = 1; this.flowAt = tw.current ? tw.current.flip : Infinity;
    this.weeds = []; this.weedAt = tw.tumble ? tw.tumble.every * 0.5 : Infinity;
    this.iguana = null; this.iguanaAt = tw.iguana ? tw.iguana.every * 0.6 : Infinity;
  }

  inMud(p) { return this.things.some((o) => o.kind === 'mud' && Math.hypot(p.x - o.x, (p.y - o.y) * 1.6) < o.r); }

  /** A vent's state: 'glow' (warning), 'puff' or null. */
  ventState(o) {
    const c = (this.t + o.phase) % 4;
    return c > 3.3 ? 'puff' : c > 2.1 ? 'glow' : null;
  }

  /** Volcano: a puffing vent tosses the puck off a buddy's stick too (Taylor, 2026-11-27). */
  ventToss(pk) {
    const p = pk.owner;
    for (const o of this.things) {
      if (o.kind !== 'vent' || this.ventState(o) !== 'puff' || o.tossed > this.t - 0.6) continue;
      if (Math.hypot(pk.x - o.x, pk.y - o.y) >= o.r + 2 && Math.hypot(p.x - o.x, p.y - o.y) >= o.r + 3) continue;
      o.tossed = this.t;
      const a = this.r() * Math.PI * 2;
      pk.owner = null; pk.x = o.x; pk.y = o.y; pk.vx = Math.cos(a) * 140; pk.vy = Math.sin(a) * 140;
      p.noPick = this.t + 0.4;
      this.pop('Puff!', o.x, o.y - 10, '#ffa94d');
      return;
    }
  }

  /** The seal's state: 'warn' (bubbles), 'up' (in the way) or null. */
  sealState() {
    const s = this.tw.seal; if (!s) return null;
    const d = this.t - this.sealAt;
    return d < -s.warn ? null : d < 0 ? 'warn' : d < s.up ? 'up' : null;
  }

  /** Clocks for the map's comings and goings: the seal, the waves, the current. */
  stepTwist(dt) {
    const tw = this.tw;
    if (tw.seal && this.t - this.sealAt > tw.seal.up) this.sealAt = this.t + tw.seal.every * (0.8 + this.r() * 0.4);
    if (tw.waves && this.t - this.waveAt > tw.waves.last) this.waveAt = this.t + tw.waves.every * (0.8 + this.r() * 0.4);
    if (tw.current && this.t > this.flowAt) { this.flow = -this.flow; this.flowAt = this.t + tw.current.flip; }
    if (tw.tumble) this.stepWeeds(dt);
    if (tw.goblins) this.stepGoblins(dt);
    if (tw.iguana) this.stepIguana(dt);
    // a wave washes up the rink and carries the buddies with it, where they
    // were heading too, so you have to steer back (Taylor, 2026-11-27: the old
    // nudge was too soft to notice)
    if (this.waving()) {
      for (const p of [this.kid, this.vis]) {
        const lift = tw.waves.push * 0.45 * dt;
        p.y -= lift; p.ty = Math.max(this.bounds.y0, p.ty - lift); p.svy -= tw.waves.push * 0.6 * dt;
      }
    }
  }

  /**
   * Wild West: a tumbleweed blows in over the top boards where the kid can see it, rolls down
   * across the salt flat (bouncing, drifting with the wind) and out over the bottom boards.
   */
  stepWeeds(dt) {
    const tw = this.tw.tumble; const rk = this.rink;
    if (this.t >= this.weedAt) {
      this.weedAt = this.t + tw.every * (0.8 + this.r() * 0.4);
      const x = clamp(this.camX + this.W * (0.2 + this.r() * 0.6), rk.x0 + 12, rk.x1 - 12);
      const sp = tw.speed * (0.85 + this.r() * 0.3);
      this.weeds.push({ x, y: rk.y0 - 6, vx: (this.r() - 0.5) * 24, vy: sp, ph: this.r() * 6, hitAt: -9 });
    }
    for (const w of this.weeds) {
      w.x += w.vx * dt; w.y += w.vy * dt;
      w.hop = Math.abs(Math.sin(w.ph + this.t * 6)) * 4;
    }
    this.weeds = this.weeds.filter((w) => w.y < rk.y1 + 10 && w.x > rk.x0 - 10 && w.x < rk.x1 + 10);
  }

  /** A tumbleweed that rolls into the puck knocks it along (off a stick too). */
  weedBump(pk) {
    const push = this.tw.tumble?.push; if (!push) return;
    for (const w of this.weeds) {
      if (w.hop > 2.5 || this.t - w.hitAt < 0.5) continue; // it bounces over a puck at the top of a hop
      const dx = pk.x - w.x; const dy = pk.y - w.y; const d = Math.hypot(dx, dy) || 0.01;
      if (d > 6) continue;
      w.hitAt = this.t;
      const p = pk.owner;
      if (p) { pk.owner = null; p.noPick = this.t + 0.5; }
      const sp = Math.hypot(w.vx, w.vy) || 1;
      pk.vx = (w.vx / sp) * push * 0.8 + (dx / d) * push * 0.4; pk.vy = (w.vy / sp) * push * 0.8 + (dy / d) * push * 0.4;
      pk.lob = null;
      this.pop('Bump!', w.x, w.y - 12, '#e8c088'); this.sound = 'board';
      return;
    }
  }

  /** Is the kid's buddy looking at this goblin rock? (then it holds as still as a stone) */
  watched(o) { const k = this.kid; return Math.abs(o.x - k.x) < 4 || Math.sign(o.x - k.x) === k.face; }

  /**
   * Zion Canyon: goblin rocks. Look at one and it is a rock; look away and it opens its eyes and
   * creeps toward the puck, never far from its place, and never in front of a net.
   */
  stepGoblins(dt) {
    const tw = this.tw.goblins; const pk = this.puck; const play = this.phase === 'play' && this.t >= this.dropAt && !this.celebrate;
    for (const o of this.things) {
      if (o.kind !== 'goblin') continue;
      const sneak = play && !this.watched(o);
      o.open = clamp(o.open + (sneak ? 5 : -9) * dt, 0, 1);
      if (sneak && o.open >= 1 && this.t - o.hitAt > 0.8) {
        const dx = pk.x - o.x; const dy = pk.y - o.y; const d = Math.hypot(dx, dy);
        if (d > 5) {
          let x = o.x + (dx / d) * tw.speed * dt; let y = o.y + (dy / d) * tw.speed * dt;
          const ax = x - o.hx; const ay = y - o.hy; const a = Math.hypot(ax, ay); if (a > tw.roam) { x = o.hx + (ax / a) * tw.roam; y = o.hy + (ay / a) * tw.roam; }
          o.walk = Math.hypot(x - o.x, y - o.y) > 0.01; o.x = clamp(x, this.goalL + 44, this.goalR - 44); o.y = clamp(y, this.rink.y0 + 10, this.rink.y1 - 6);
        }
      } else o.walk = false;
      // nobody skates through a rock: a buddy slides off round it
      for (const p of [this.kid, this.vis]) {
        const dx = p.x - o.x; const dy = (p.y - o.y) * 1.4; const d = Math.hypot(dx, dy) || 0.01; const R = o.r + 3;
        if (d < R) { const s = dy < 0 ? -1 : 1; p.x += (dx / d) * (R - d); p.y += (dy / d) * (R - d) / 1.4 + s * 14 * dt; }
      }
    }
  }

  /** The puck bounces off a goblin rock, off a stick too (one with its eyes open says Boo!). */
  goblinBonk(pk) {
    for (const o of this.things) {
      if (o.kind !== 'goblin' || this.t - o.hitAt < 0.5) continue;
      const dx = pk.x - o.x; const dy = (pk.y - o.y) * 1.3; const d = Math.hypot(dx, dy) || 0.01;
      if (d > o.r + 1.5) continue;
      const p = pk.owner;
      if (p && o.open < 1) continue; // (a buddy can carry it past a rock that is only a rock)
      o.hitAt = this.t;
      if (p) { pk.owner = null; p.noPick = this.t + 0.5; }
      const nx = dx / d; const ny = dy / d; const into = pk.vx * nx + pk.vy * ny; const sp = Math.max(this.tw.goblins.bounce, Math.hypot(pk.vx, pk.vy) * 0.85);
      let vx = into < 0 ? pk.vx - 2 * into * nx : nx; let vy = into < 0 ? pk.vy - 2 * into * ny : ny; const v = Math.hypot(vx, vy) || 1; vx /= v; vy /= v;
      pk.vx = vx * sp; pk.vy = vy * sp; pk.x = o.x + nx * (o.r + 2); pk.y = o.y + ny * (o.r + 2) / 1.3; pk.lob = null;
      this.pop(o.open >= 1 ? 'Boo!' : 'Bonk!', o.x, o.y - 20, o.open >= 1 ? '#ffd43b' : '#ffc9a8'); this.sound = 'board';
      return;
    }
  }

  /** A goblin rock: a soft mushroom of red stone in bands, a cream cap, and eyes when it dares. */
  drawGoblin(ctx, o) {
    const x = Math.round(o.x); const hop = o.walk ? Math.round(Math.abs(Math.sin(this.t * 9 + o.seed)) * 1.4) : 0; const y = Math.round(o.y) + 1 - hop; const h = o.h;
    const jig = this.t - o.hitAt < 0.25 ? Math.round(Math.sin(this.t * 60)) : 0;
    const P = (c, a, b, w = 1, hh = 1) => { ctx.fillStyle = c; ctx.fillRect(a + jig, b, w, hh); };
    ctx.fillStyle = shadeFor(this.map); ctx.fillRect(x - 6, Math.round(o.y) + 1, 14, 2);
    // the outline half widths from its foot up: a wide foot, a waist, a round cap
    const half = (k) => { const t = k / h; return t < 0.2 ? 6 : t < 0.42 ? 5 : t < 0.52 ? 4 : t < 0.6 ? 6 : t < 0.88 ? 7 : t < 0.96 ? 6 : 4; };
    for (let k = -1; k <= h; k += 1) P('#43202e', x - half(clamp(k, 0, h - 1)) - 1, y - k - 1, half(clamp(k, 0, h - 1)) * 2 + 3);
    for (let k = 0; k < h; k += 1) {
      const w = half(k); const t = k / h; const cap = t >= 0.52; const band = (k + o.seed) % 4 === 0;
      P(t > 0.88 ? '#f7e9ce' : cap ? (band ? '#db8f68' : '#ecb088') : band ? '#b05745' : '#c87152', x - w, y - k - 1, w * 2 + 1);
      P(t > 0.88 ? '#fffaea' : cap ? '#f8d2ae' : '#db8f68', x - w, y - k - 1, 2); P(cap ? '#c87152' : '#8f403c', x + w - 1, y - k - 1, 2);
    }
    const ey = y - Math.round(h * 0.72); const look = clamp(Math.round((this.puck.x - o.x) / 14), -1, 1);
    if (o.open > 0.4) for (const s of [-4, 2]) { P('#43202e', x + s - 1, ey - 2, 5, 5); P('#fff3bf', x + s, ey - 1, 3, 3); P('#2c1a28', x + s + 1 + look, ey, 1, 2); }
    else { P('#8f403c', x - 4, ey, 3); P('#8f403c', x + 2, ey, 3); }
    if (o.open > 0.4) { P('#43202e', x - 2, ey + 5, 5, 1); P('#fff3bf', x - 1, ey + 5); }
  }

  /** A tumbleweed, round and twiggy, turning as it rolls (drawn by depth, with the buddies). */
  drawWeed(ctx, w) {
    const y = Math.round(w.y - w.hop); const x = Math.round(w.x);
    ctx.fillStyle = shadeFor(this.map); ctx.fillRect(x - 3, Math.round(w.y) + 3, 7, 1);
    const turn = (w.y + w.x) * 0.3;
    for (let a = 0; a < 46; a += 1) {
      const t = a * 2.39996 + turn; const r = 0.6 + (a % 6) * 0.72;
      ctx.fillStyle = a % 5 === 0 ? '#5a3e22' : a % 3 ? '#b08850' : '#e8c890';
      ctx.fillRect(Math.round(x + Math.cos(t) * r), Math.round(y + Math.sin(t) * r * 0.92), 1, 1);
    }
    ctx.fillStyle = '#7a5a34'; ctx.fillRect(x - 4, y, 1, 1); ctx.fillRect(x + 4, y - 1, 1, 1); ctx.fillRect(x, y - 4, 1, 1);
  }

  /**
   * Florida Keys: an iguana drops out of a palm onto the dock where the kid can see it (its shadow
   * first), lies there stiff for a moment, then wakes up and runs off over the boards.
   */
  stepIguana(dt) {
    const tw = this.tw.iguana; const rk = this.rink;
    const o = this.iguana;
    if (!o) {
      if (this.t < this.iguanaAt) return;
      // well clear of the two nets
      const x = clamp(this.camX + this.W * (0.25 + this.r() * 0.5), this.goalL + 34, this.goalR - 34);
      const y = rk.y0 + 16 + this.r() * (rk.y1 - rk.y0 - 24);
      const land = this.t + tw.warn;
      this.iguana = { x: Math.round(x), y: Math.round(y), warn: tw.warn, land, up: land + tw.nap, run: 0, dir: this.r() < 0.5 ? -1 : 1, whackAt: -9 };
      return;
    }
    if (!o.down && this.t >= o.land) { o.down = true; this.pop('Plop!', o.x, o.y - 12, '#b8ec60'); this.sound = 'plop'; }
    if (this.t >= o.up) { o.run += o.dir * 70 * dt; o.y -= 26 * dt; }
    if (o.y < rk.y0 - 2) { this.iguana = null; this.iguanaAt = this.t + tw.every * (0.8 + this.r() * 0.4); }
  }

  /** A puck that touches the iguana gets a whack from its tail (off a stick too). */
  iguanaWhack(pk) {
    const o = this.iguana; if (!o?.down || this.t >= o.up || this.t - o.whackAt < 0.6) return;
    const dx = pk.x - o.x; const dy = pk.y - o.y;
    if (Math.hypot(dx, dy * 1.4) > 8 || (pk.lob && this.t - pk.lob.t0 < pk.lob.T)) return;
    o.whackAt = this.t;
    const p = pk.owner;
    if (p) { pk.owner = null; p.noPick = this.t + 0.5; }
    // away from the iguana, more or less: nobody knows where its tail will send it
    const a = Math.atan2(dy, dx) + (this.r() - 0.5) * 1.6; const sp = this.tw.iguana.whack;
    pk.vx = Math.cos(a) * sp; pk.vy = Math.sin(a) * sp; pk.lob = null;
    this.pop('Whack!', o.x, o.y - 12, '#b8ec60'); this.sound = 'board';
  }

  /** Sunset Beach: a wave is washing up the rink (after a moment of foam). */
  waving() { const w = this.tw.waves; return Boolean(w) && this.t >= this.waveAt && this.t - this.waveAt < w.last; }

  /** What the map does to a loose puck. */
  twistPuck(pk, dt) {
    const tw = this.tw;
    if (this.weeds.length) this.weedBump(pk);
    if (tw.goblins) this.goblinBonk(pk);
    if (this.iguana) this.iguanaWhack(pk);
    if (tw.current) pk.vx += tw.current.push * this.flow * dt;
    if (tw.roll) pk.vx += tw.roll.push * rollAt(this.t) * dt; // Buccaneer Bay: down the tilted deck
    if (this.waving()) pk.vy -= tw.waves.push * dt;
    for (const o of this.things) {
      const dx = pk.x - o.x; const dy = pk.y - o.y; const d = Math.hypot(dx, dy) || 0.01;
      if (o.kind === 'well' && d < 60) {
        const pull = Math.min(160, tw.well / (d * d + 120));
        pk.vx -= (dx / d) * pull * dt * 10; pk.vy -= (dy / d) * pull * dt * 10;
      } else if (o.kind === 'bumper' && d < o.r + 2) {
        const sp = Math.max(150, Math.hypot(pk.vx, pk.vy) * 1.3);
        pk.vx = (dx / d) * sp; pk.vy = (dy / d) * sp; pk.x = o.x + (dx / d) * (o.r + 2.5); pk.y = o.y + (dy / d) * (o.r + 2.5);
        this.pop('Boing!', o.x, o.y - 10, '#f783ac'); this.sound = 'board'; pk.lob = null; o.hitAt = this.t;
      } else if (o.kind === 'vent' && d < o.r + 1 && this.ventState(o) === 'puff' && !(o.tossed > this.t - 0.6)) {
        o.tossed = this.t;
        const a = this.r() * Math.PI * 2; pk.vx = Math.cos(a) * 140; pk.vy = Math.sin(a) * 140;
        this.pop('Puff!', o.x, o.y - 10, '#ffa94d');
      } else if (o.kind === 'door' && d < o.r && !(pk.doorAt > this.t - 0.5)) {
        const tw2 = this.things.filter((t) => t.kind === 'door')[o.twin];
        pk.doorAt = this.t; pk.x = tw2.x; pk.y = tw2.y + (tw2.y < this.cy ? 5 : -5);
        if ((tw2.y < this.cy && pk.vy < 0) || (tw2.y > this.cy && pk.vy > 0)) pk.vy = -pk.vy;
        pk.vy += tw2.y < this.cy ? 40 : -40;
        this.pop('Whoosh!', tw2.x, tw2.y - 8, '#d0bfff'); pk.lob = null;
      } else if (o.kind === 'hole' && this.sealState() === 'up' && d < 6) {
        pk.vx = (dx / d) * Math.max(60, Math.hypot(pk.vx, pk.vy) * 0.6); pk.vy = (dy / d) * Math.max(60, Math.hypot(pk.vx, pk.vy) * 0.6);
        pk.x = o.x + (dx / d) * 6.5; pk.y = o.y + (dy / d) * 6.5;
        if (!(o.bonk > this.t - 0.5)) { o.bonk = this.t; this.pop('Bonk!', o.x, o.y - 12, '#d0ebff'); this.sound = 'board'; }
      }
    }
  }

  /** The map's things on the ice, under the buddies. */
  drawThings(ctx) {
    const O = '#1b1430';
    const ring = (cx, cy, rad, col, sq = 0.6) => { ctx.fillStyle = col; const n = Math.max(12, Math.round(rad * 7)); for (let a = 0; a < n; a += 1) ctx.fillRect(Math.round(cx + Math.cos((a / n) * Math.PI * 2) * rad), Math.round(cy + Math.sin((a / n) * Math.PI * 2) * rad * sq), 1, 1); };
    const blob = (cx, cy, rad, col, sq = 0.6) => { ctx.fillStyle = col; for (let yy = -Math.ceil(rad * sq); yy <= Math.ceil(rad * sq); yy += 1) { const w = Math.round(Math.sqrt(Math.max(0, rad * rad - (yy / sq) * (yy / sq)))); ctx.fillRect(cx - w, cy + yy, w * 2 + 1, 1); } };
    for (const o of this.things) {
      if (o.kind === 'mud') drawPool(ctx, 'mudDark', Math.round(o.x) + 0.5, Math.round(o.y) + 0.5, o.r + 1, (o.r + 1) * 0.6);
      else if (o.kind === 'door') {
        const open = this.t - (this.puck.doorAt || -9) < 0.4;
        blob(o.x, o.y, o.r + 1, O, 0.7); blob(o.x, o.y, o.r, open ? '#e5dbff' : '#7048e8', 0.7); blob(o.x, o.y, o.r - 2, open ? '#ffffff' : '#b197fc', 0.7);
        ctx.fillStyle = '#ffd43b'; ctx.fillRect(o.x - 1 + Math.round(Math.sin(this.t * 4 + o.x) * 2), o.y - 1, 1, 1);
      } else if (o.kind === 'vent') {
        const st = this.ventState(o);
        // a ring of grey rocks round a cracked hole: bigger than the ember puck, and a different shape
        blob(o.x, o.y, o.r + 3, O); blob(o.x, o.y, o.r + 2, '#868e96'); blob(o.x, o.y, o.r, '#1a1210');
        for (let a = 0; a < 8; a += 1) { ctx.fillStyle = a % 2 ? '#adb5bd' : '#5a4a46'; ctx.fillRect(Math.round(o.x + Math.cos(a * 0.785) * (o.r + 2)) - 1, Math.round(o.y + Math.sin(a * 0.785) * (o.r + 2) * 0.6), 2, 1); }
        const hotC = st === 'glow' ? (Math.floor(this.t * 8) % 2 ? '#ffd43b' : '#e8590c') : st ? '#ffd43b' : '#5c2d12';
        ctx.fillStyle = hotC; ctx.fillRect(o.x - o.r + 2, o.y, o.r * 2 - 3, 1); ctx.fillRect(o.x, o.y - 2, 1, 5); ctx.fillRect(o.x - 3, o.y - 1, 1, 1); ctx.fillRect(o.x + 3, o.y + 1, 1, 1);
        if (st === 'puff') for (let i = 0; i < 6; i += 1) { ctx.fillStyle = i % 2 ? '#dee2e6' : '#adb5bd'; ctx.fillRect(o.x - 3 + i, o.y - 4 - Math.round(((this.t * 30 + i * 3) % 14)), 2, 2); }
      } else if (o.kind === 'bumper') {
        const hit = this.t - (o.hitAt || -9) < 0.2;
        blob(o.x, o.y, o.r + 1, O, 0.8); blob(o.x, o.y, o.r, hit ? '#ffffff' : '#f783ac', 0.8); blob(o.x, o.y - 1, o.r - 3, '#ffdeeb', 0.8);
        ctx.fillStyle = '#ffffff'; for (let a = 0; a < 6; a += 1) ctx.fillRect(Math.round(o.x + Math.cos(a + this.t) * (o.r - 1)), Math.round(o.y + Math.sin(a + this.t) * (o.r - 1) * 0.8), 1, 1);
      } else if (o.kind === 'well') {
        for (let k = 0; k < 3; k += 1) ring(o.x, o.y, o.r + 4 + ((this.t * 6 + k * 6) % 18) * -1 + 18, k === 0 ? '#9775fa' : '#5f3dc4');
        blob(o.x, o.y, 3, '#ffd43b'); blob(o.x, o.y, 1, '#ffffff');
      } else if (o.kind === 'hole') {
        const st = this.sealState();
        // a hole in the ice: a white snowy rim, dark water, a ripple (much bigger than a puck)
        blob(o.x, o.y, o.r + 3, '#ffffff', 0.6); blob(o.x, o.y, o.r + 1, '#1b1430', 0.6); blob(o.x, o.y, o.r, '#0b4f8a', 0.6);
        ring(o.x, o.y, o.r - 2 + ((this.t * 3) % 2), '#4dabf7', 0.6);
        if (st === 'warn') for (let i = 0; i < 4; i += 1) { ctx.fillStyle = '#ffffff'; ctx.fillRect(o.x - 3 + ((i * 3 + Math.floor(this.t * 10)) % 7), o.y - 1 - (i % 2), 1, 1); }
      }
    }
    if (this.tw.current) {
      // bubbles drifting the way the current flows
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 18; i += 1) { const span = this.RW; const bx = ((i * 71 + this.flow * this.t * 34) % span + span) % span; ctx.fillRect(Math.round(bx), this.rink.y0 + 6 + ((i * 29) % (this.rink.y1 - this.rink.y0 - 10)), 1, 1); }
    }
    const w = this.tw.waves;
    if (w) {
      const d = this.t - this.waveAt; const rk = this.rink;
      if (d > -1 && d < w.last) {
        // foam first, then the wave sweeping up the rink
        const k = d < 0 ? 0 : d / w.last; const top = Math.round(rk.y1 - 4 - k * (rk.y1 - rk.y0) * 0.7);
        ctx.fillStyle = 'rgba(59,201,219,0.35)'; if (d >= 0) ctx.fillRect(rk.x0 + 2, top, rk.x1 - rk.x0 - 4, rk.y1 - top);
        ctx.fillStyle = '#ffffff'; for (let x = rk.x0 + 2; x < rk.x1 - 2; x += 2) if ((x + Math.floor(this.t * 20)) % 5) ctx.fillRect(x, top + Math.round(Math.sin(x * 0.3 + this.t * 6)), 1, 1);
      }
    }
  }

  /** The seal, popped up through its hole (drawn with the buddies, by depth). */
  drawSeal(ctx) {
    const o = this.things.find((t) => t.kind === 'hole');
    if (!o || this.sealState() !== 'up') return;
    const pal = { G: '#868e96', g: '#adb5bd', d: '#495057', E: '#1b1430', W: '#ffffff' };
    sprite(ctx, ['..KKKK..', '.KgGGgK.', 'KGEGGEGK', 'KGGdWGGK', '.KGGGGK.', 'KGGGGGGK', 'KGgGGgGK'], { ...pal, K: '#1b1430' }, o.x, o.y + 1);
  }

  // ---------- the visitor ----------
  think(dt) {
    const v = this.vis; const k = this.kid; const pk = this.puck; const ai = this.ai;
    if (this.t < v.frozen) { ai.charge = null; return; }
    // a shot or steal it's lining up: let go when its time is up
    if (ai.charge && this.t >= ai.charge.at) {
      const { mode } = ai.charge;
      ai.charge = null;
      const zone = pickZone(this.r, AI_SKILL);
      if (mode === 'shoot' && pk.owner === v) this.shoot(v, zone);
      else if (mode === 'steal' && pk.owner === k && Math.hypot(v.x - k.x, v.y - k.y) < STEAL_REACH) this.steal(v, k, zone);
      ai.stealAt = this.t + 1.4 + this.r();
    }
    const b = this.bounds;
    if (pk.owner === v) {
      // carry it toward the kid's goal, around the kid's buddy
      const side = k.y > this.cy ? -1 : 1;
      const near = Math.hypot(k.x - v.x, k.y - v.y) < 30 && k.x < v.x;
      const tx = Math.max(this.goalL + 34, v.x - 40);
      const ty = this.cy + (near ? side * 22 : (v.y - this.cy) * 0.6);
      v.tx = clamp(tx, b.x0, b.x1); v.ty = clamp(ty, b.y0, b.y1);
      const toGoal = v.x - this.goalL;
      if (!ai.charge && ((toGoal < 80 && Math.abs(v.y - this.cy) < 36) || (toGoal < 120 && near && this.r() < dt * 1.5))) {
        ai.charge = { mode: 'shoot', at: this.t + 0.35 + this.r() * 0.5 };
      }
    } else if (pk.owner === k) {
      // get between the kid's buddy and the visitor's own goal, then try to steal
      v.tx = clamp(k.x + 12 + k.svx * 0.25, b.x0, b.x1); v.ty = clamp(k.y + k.svy * 0.25, b.y0, b.y1);
      if (!ai.charge && this.t > ai.stealAt && Math.hypot(v.x - k.x, v.y - k.y) < STEAL_REACH) {
        ai.charge = { mode: 'steal', at: this.t + 0.3 + this.r() * 0.4 };
      }
    } else {
      v.tx = clamp(pk.x + pk.vx * 0.3, b.x0, b.x1); v.ty = clamp(pk.y + pk.vy * 0.3, b.y0, b.y1);
    }
    v.brain.set({ focus: ai.charge ? 0.7 : 0 });
  }

  // ---------- drawing ----------
  /**
   * The rink, in fine pixels and two screens long: the map's own ground round it, the boards,
   * the ice. Above it stands the map's backdrop (this.back): its sky slides past slower than
   * the rink does, so it is drawn each frame, under this picture.
   */
  paintRink() {
    const Z = this.Z; const c = keptCanvas(this.RW * Z, this.H * Z); const x = c.getContext('2d');
    const rk = this.rink; const R = this.look.rink; const top = rk.y0 - 2;
    this.back = paintBack(this.map, { W: this.W, wide: this.RW, h: top });
    x.drawImage(paintGround(this.map, this.RW, this.H - top, { dim: 0.45, shade: 0 }), 0, top * Z);
    x.drawImage(this.back.front, 0, 0);
    // the rink's shape: a box with round corners, `out` fine pixels bigger than the ice all round
    const X0 = rk.x0 * Z; const X1 = rk.x1 * Z + Z - 1; const Y0 = rk.y0 * Z; const Y1 = rk.y1 * Z + Z - 1;
    const rows = (out) => {
      const list = []; const x0 = X0 - out; const x1 = X1 + out; const y0 = Y0 - out; const y1 = Y1 + out; const rad = 10 * Z + out;
      for (let yy = y0; yy <= y1; yy += 1) {
        const dy = yy < y0 + rad ? y0 + rad - yy : yy > y1 - rad ? yy - (y1 - rad) : 0;
        const cut = dy ? Math.round(rad - Math.sqrt(Math.max(0, rad * rad - dy * dy))) : 0;
        list.push([x0 + cut, yy, x1 - x0 - 2 * cut + 1]);
      }
      return list;
    };
    const fill = (out, col) => { x.fillStyle = col; for (const [sx, sy, w] of rows(out)) x.fillRect(sx, sy, w, 1); };
    // the boards: an ink line, a light top edge, the board itself (candy-cane stripes, driftwood, logs, gold, stone...)
    fill(4, '#1b1430'); fill(3, lighter(R.board)); fill(2, R.board);
    if (R.candy) { x.fillStyle = R.boardHi; for (const [sx, sy, w] of rows(3)) for (let i = sx; i < sx + w; i += 1) if (((i + sy) >> 2) % 2 && (i < X0 || i > X1 || sy < Y0 || sy > Y1)) x.fillRect(i, sy, 1, 1); }
    // the ice itself (mud, stars, candy swirls, marble, salt...), cut to the rink's shape
    const ice = paintIce(this.map, this.RW, this.H);
    for (const [sx, sy, w] of rows(0)) x.drawImage(ice, sx, sy, w, 1, sx, sy, w, 1);
    // the far boards' shade lies along the top of the ice
    for (const [sx, sy, w] of rows(0)) { const k = sy - Y0; if (k > 4) break; x.fillStyle = `rgba(27,20,48,${[0.3, 0.2, 0.13, 0.08, 0.04][k]})`; x.fillRect(sx, sy, w, 1); }
    // the village pond: a grassy bank with cattails, so it can't be mistaken for the frozen fjord
    if (R.bank) for (let i = X0 + 14; i < X1 - 12; i += 20 + ((i * 7) % 34)) {
      for (const [yb, up] of [[Y0 - 3, 9], [Y1 + 6, 12]]) for (let k = 0; k < 2 + (i % 3); k += 1) {
        const rx = i + k * 4 + ((i + k) % 2); const tall = up - ((i + k * 5) % 5);
        x.fillStyle = k % 2 ? '#2b8a3e' : '#37a34a'; x.fillRect(rx, yb - tall, 1, tall);
        x.fillStyle = '#51cf66'; x.fillRect(rx - 1, yb - 3 - (k % 2), 1, 3); x.fillRect(rx + 1, yb - tall + 4, 1, 2);
        if ((i + k) % 3) { x.fillStyle = '#6e4b2a'; x.fillRect(rx, yb - tall - 3, 2, 4); x.fillStyle = '#8a6238'; x.fillRect(rx, yb - tall - 3, 1, 3); }
      }
    }
    // what is painted on the ice shows the ice through it
    x.save(); x.scale(Z, Z); x.globalAlpha = 0.9;
    const vline = (lx, col) => { x.fillStyle = col; x.fillRect(lx, rk.y0 + 1, 2, rk.y1 - rk.y0 - 1); };
    vline(this.cx - 1, R.line);
    vline(Math.round(this.cx - (this.cx - rk.x0) * 0.42), R.blue);
    vline(Math.round(this.cx + (rk.x1 - this.cx) * 0.42), R.blue);
    vline(this.goalL, R.line); vline(this.goalR - 1, R.line);
    x.restore();
    if (!this.tw.well) { oval(x, this.cx * Z + 1, this.cy * Z + 1, 15 * Z, 9 * Z, R.blue); x.fillStyle = R.blue; x.fillRect((this.cx - 1) * Z, (this.cy - 1) * Z, 3 * Z, 2 * Z); }
    // goal creases
    x.fillStyle = R.dark ? '#5f3dc4' : '#a5d8ff'; x.globalAlpha = 0.85;
    const m = this.mouth * Z;
    for (let yy = -m; yy <= m + 1; yy += 1) {
      const w = Math.round(Math.sqrt(Math.max(0, m * m - yy * yy)) * 0.9);
      x.fillRect((this.goalL + 2) * Z, this.cy * Z + yy, w, 1); x.fillRect((this.goalR - 2) * Z - w, this.cy * Z + yy, w, 1);
    }
    x.globalAlpha = 1;
    // nets behind each goal line, in fine pixels (propart.js): red tube frames and white mesh, or
    // a clam shell under the sea, or an open treasure chest on the pirate ship; the same 6 game px deep and mouth wide as the game plays them
    for (const [gx, dir] of [[this.goalL, -1], [this.goalR, 1]]) paintNet(x, Z, gx, dir, this.cy, this.mouth, this.tw.goal);
    return c;
  }

  draw(ctx) {
    ctx.imageSmoothingEnabled = false;
    const Z = this.Z; const cam = Math.round(this.camX * Z) / Z; // (the view slides by fine pixels)
    drawSky(ctx, this.back, this.t, cam);
    ctx.drawImage(this.field, -cam * Z, 0);
    drawFront(ctx, this.back, this.t, cam);
    ctx.save();
    ctx.scale(Z, Z);
    ctx.translate(-cam, 0);
    this.drawThings(ctx);
    if (this.tw.roll) { drawRunoff(ctx, this.t, cam, cam + this.W, this.rink.y0, this.rink.y1); ctx.save(); ctx.translate(cam, 0); drawLanterns(ctx, this.W, this.t); ctx.restore(); }
    // a fan watching from above the boards, where the view is (behind the players)
    this.fans.draw(ctx, Math.round(this.camX + this.W * this.fans.seat), this.rink.y0 - 2, this.W, this.camX);
    for (const p of [this.kid, this.vis]) p.paint(this.t);
    const pk = this.puck;
    const things = [this.kid, this.vis].map((p) => ({ y: p.y, draw: () => p.draw(ctx) }));
    const hole = this.things.find((t) => t.kind === 'hole');
    if (hole) things.push({ y: hole.y, draw: () => this.drawSeal(ctx) });
    for (const o of this.things) if (o.kind === 'goblin') things.push({ y: o.y, draw: () => this.drawGoblin(ctx, o) });
    for (const w of this.weeds) things.push({ y: w.y, draw: () => this.drawWeed(ctx, w) });
    if (this.iguana) things.push({ y: this.iguana.y, draw: () => drawIguana(ctx, this.t, this.iguana, this.iguana.y) });
    // a lob flies up in an arc, its shadow on the ice
    const lift = pk.lob ? Math.round(Math.sin(Math.min(1, (this.t - pk.lob.t0) / pk.lob.T) * Math.PI) * 10) : 0;
    if (lift) { ctx.fillStyle = shadeFor(this.map); ctx.fillRect(Math.round(pk.x - 2), Math.round(pk.y), 5, 1); }
    const pp = this.puckPic;
    things.push({ y: pk.y + 0.5, draw: () => ctx.drawImage(pp, Math.round(pk.x - (pp.width - 1) / 2), Math.round(pk.y - pp.height / 2 - 1 - lift)) });
    things.sort((a, b) => a.y - b.y).forEach((th) => th.draw());
    // who has the puck: a little marker under their feet
    if (pk.owner) { ctx.fillStyle = pk.owner === this.kid ? '#ffd43b' : '#ff8787'; ctx.fillRect(Math.round(pk.owner.x) - 3, Math.round(pk.owner.y) + 2, 7, 1); }
    ctx.restore();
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
    const sx = (x) => (x - Math.round(this.camX)) * S; // rink x to the screen
    // the puck is off screen: an arrow at that edge points to it
    const pk = this.puck;
    if (this.phase === 'play' && (pk.x < this.camX - 1 || pk.x > this.camX + this.W + 1)) {
      const right = pk.x > this.camX; const ax = right ? W - u * 1.4 : u * 1.4; const ay = clamp(pk.y, this.top + 12, this.H - 30) * S; const d = right ? 1 : -1;
      ctx.beginPath(); ctx.moveTo(ax + d * u, ay); ctx.lineTo(ax - d * u * 0.6, ay - u); ctx.lineTo(ax - d * u * 0.6, ay + u); ctx.closePath();
      ctx.fillStyle = pk.owner === this.kid ? '#ffd43b' : pk.owner ? '#ff8787' : '#ffffff'; ctx.fill();
      ctx.lineWidth = S * 0.6; ctx.strokeStyle = '#1b1430'; ctx.stroke();
    }
    // score and clock
    const secs = Math.ceil(this.left);
    const sc = `${this.goals.kid}  –  ${this.goals.vis}`;
    text(sc, W / 2, u * 2.4, u * 3.4, '#ffd43b');
    const half = ctx.measureText(sc).width / 2 + u * 0.8;
    ctx.textAlign = 'right'; text(this.kid.name, W / 2 - half, u * 2.6, u * 1.7, '#ffffff');
    ctx.textAlign = 'left'; text(this.vis.name, W / 2 + half, u * 2.6, u * 1.7, '#ffffff');
    ctx.textAlign = 'center';
    text(`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`, W / 2, u * 5.1, u * 1.6, secs <= 10 && this.phase === 'play' ? '#ff8787' : '#e9ecef');

    // the shoot / steal button, and the timing meter while it's held
    const bt = this.button; const act = this.action();
    const bx = bt.x * S; const by = bt.y * S; const br = bt.r * S;
    ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle = act ? (this.charge ? '#e8590c' : '#fd7e14') : 'rgba(73,80,87,0.45)'; ctx.fill();
    ctx.lineWidth = S; ctx.strokeStyle = '#1b1430'; ctx.stroke();
    text(act === 'steal' ? 'STEAL' : 'SHOOT', bx, by, u * 1.25, act ? '#ffffff' : '#adb5bd');
    const meter = this.charge ? needle(this.t - this.charge.t0) : null;
    if (meter != null) {
      const mw = u * 13; const mh = u * 1.4; const mx = Math.min(W - mw - u, bx - mw / 2); const my = by - br - u * 2.6;
      drawMeter(ctx, (k) => zoneAt(k, this.kid.tier), meter, mx, my, mw, mh, S);
    }
    // the visitor lining something up
    if (this.ai.charge && this.phase === 'play') text('!', sx(this.vis.x), (this.vis.y - 30) * S, u * 2, '#ff8787');

    for (const p of this.pops) {
      const age = (this.t - p.at) / 1.1;
      ctx.globalAlpha = Math.min(1, (1 - age) * 3);
      const [px, size] = keepIn(ctx, p.text, sx(p.x), u * (p.big ? 2.4 : 1.7), W);
      text(p.text, px, Math.max(u * 7.5, (p.y - age * 10) * S), size, p.color); // (clear of the score and the clock)
      ctx.globalAlpha = 1;
    }
    if (this.phase === 'play' && this.t < this.dropAt) text(this.t > this.dropAt - 0.5 ? 'GO!' : 'Ready…', W / 2, (this.cy - 22) * S, u * 2.4, '#ffffff');
    if (this.phase === 'ready' && Math.floor(this.t * 2) % 3) text(this.locked ? "That's all our games today!" : 'Tap to drop the puck!', W / 2, (this.H - 9) * S, u * 1.8);
    if (this.phase === 'ready' && !this.locked) {
      text(this.tw.name, W / 2, u * 10, u * 1.8, '#ffd43b');
      text(this.tw.tip, W / 2, u * 12.2, u * 1.4, '#ffffff');
    }
    if (this.phase === 'over' && this.t - this.overAt > 0.3) {
      const cy = (this.top + 20) * S;
      ctx.fillStyle = 'rgba(27,20,48,0.85)';
      const bw = Math.min(W * 0.8, u * 34); const bh = u * 9.5;
      ctx.fillRect(W / 2 - bw / 2, cy - bh / 2, bw, bh);
      ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = S; ctx.strokeRect(W / 2 - bw / 2, cy - bh / 2, bw, bh);
      const { kid: a, vis: b } = this.goals;
      const line = a > b ? `You win ${a}–${b}!` : a < b ? `${this.vis.name} wins ${b}–${a}!` : `Tie game ${a}–${b}!`;
      text(line, W / 2, cy - u * 2.3, u * 2.6, '#ffd43b');
      text(this.newBest ? `New best: ${a} ${a === 1 ? 'goal' : 'goals'}!` : `Best ${this.best} ${this.best === 1 ? 'goal' : 'goals'}`, W / 2, cy + u * 0.4, u * 1.8, this.newBest ? '#b2f2bb' : '#e9ecef');
      if (this.t - this.overAt > 1.2) text('Tap to play again', W / 2, cy + u * 2.8, u * 1.5, '#ffffff');
    }
  }
}
