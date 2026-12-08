// Ski race with a visiting buddy (skis, Taylor 2026-11-21), seen from behind the skier (Taylor
// 2026-12: "Build it for all maps"): race down the map's hill and find its hidden shortcuts.
//
// Hold a finger anywhere and slide it left or right: your buddy's place across the slope moves
// with it and your buddy carves along that place, following every bend (a still finger holds it).
// On its line, holding still is a tuck: fastest. Lift your finger and it snowploughs. The speed
// follows how cleanly you ski: 1.5x at the start, 2x after five seconds without a hit, back at
// once on the next one. Gates in a row add speed, kickers throw you in the air, skimming past a
// rock is a "Whoosh!", hitting one a quick spin.
//
// Three of the hill's six shortcuts are open each race (shortcutsFor): the piste swings away and a
// hidden chute goes straight on through the trees, its way in special for each one, with a sign in
// the shortcut's rarity color and its clue (tracks, a sparkle, a sign, a gap) farther up for
// better skis. Each chute is a little challenge (skicourses.js); ski it clean for the most time
// saved and a better badge in the shortcut book. Sometimes the visitor knows one and heads for it
// with a "!": follow it in!
//
// The parts: the slope (skislope.js), the rules (skirules.js), the pictures (skiart.js,
// skibacks.js), the view (skiview.js) and the HUD (skihud.js). This file puts them in the game:
// the same interface as Play in play.js (tap, drag, step, draw, drawHud, score, phase), plus up()
// when the steering finger lifts, onButton/press for the boost button, slide(dx) for the finger's
// move in CSS pixels (js/playground.js), and canvasFor(): the race asks for its own canvas.
import { playLook } from './play.js';
import { hillFor, snowOfDay, snowWords } from './slopes.js';
import { recordRace, foundIds, hillBest, hillCount } from './skibook.js';
import { seasonOf } from './seasons.js';
import { chaseZ, CHASE_HILLS } from './skichase.js';
import { SkiRules } from './skirules.js';
import { makeSlope } from './skislope.js';
import { SkiView } from './skiview.js';
import { drawHud, boostAt } from './skihud.js';

/** Points for the week chart: faster is more (1000 minus a tenth of a second each). */
export const racePoints = (secs) => Math.max(1, Math.round(1000 - secs * 10));

/**
 * The race's canvas: fine pixels (half a game pixel), each a whole number of device pixels (q).
 * It covers the whole screen from the top left corner: where the screen is not a whole number of
 * fine pixels, the last one hangs over the right and the bottom edge (by less than q device
 * pixels) instead of leaving a frame of the playground's green round the hill. Returns { CW, CH
 * (canvas pixels), cssW, cssH, W, H (game pixels), S (device pixels per game pixel, for the HUD), q }.
 */
export function canvasFor(vw, vh, dpr = 1) {
  const S0 = Math.max(2, Math.round(Math.min(vw, vh) / 130)); // the other games' screen px per game px
  const q = Math.max(1, Math.round((dpr * S0) / 2));
  const cw = Math.ceil((vw * dpr) / q - 1e-6); const ch = Math.ceil((vh * dpr) / q - 1e-6);
  return { CW: cw, CH: ch, cssW: (cw * q) / dpr, cssH: (ch * q) / dpr, W: cw / 2, H: ch / 2, S: 2 * q, q };
}

export class SkiRace extends SkiRules {
  static canvasFor(vw, vh, dpr) { return canvasFor(vw, vh, dpr); }

  /**
   * opts (js/playground.js): { W, H (game px), kid, visitor: { buddy, name, gear }, best, map, day,
   * seed, snow, season, book (kid.skiBook), onBook(book, result), visTakes, chase, chaseRule (the stage
   * page's switch for the chaser's rule: { clock, hit, escape }; the game's own is chasers.js's) }; for checks:
   * auto, short, clumsy, pin, fixed (see skirules.js).
   */
  constructor(opts) {
    const day = opts.day || new Date().toISOString().slice(0, 10);
    const season = opts.season || seasonOf(day);
    const snow = opts.snow || snowOfDay(day);
    super({
      map: opts.map || 'bg-meadow', season, snow, day, book: opts.book || {}, chase: opts.chase, chaseRule: opts.chaseRule,
      tier: opts.kid?.gear?.skis || 1, visTier: opts.visitor?.gear?.skis || 1, seed: opts.seed || 1, visTakes: opts.visTakes,
      auto: opts.auto, short: opts.short, clumsy: opts.clumsy, pin: opts.pin, fixed: opts.fixed,
    });
    this.kind = 'race';
    this.W = opts.W || 213; this.H = opts.H || 133;
    this.opts = opts;
    this.day = day; this.season = season; this.snow = snow;
    this.best = opts.best || 0;
    this.holdAnywhere = false; this.locked = false;
    this.kidLook = playLook(opts.kid?.buddy, opts.kid?.gear, 'race');
    this.visLook = playLook(opts.visitor?.buddy, opts.visitor?.gear, 'race');
    this.kidName = opts.kid?.name || 'You'; this.visName = opts.visitor?.name || 'Max';
    this.view = null;
  }

  get book() { return this.o.book; }
  get gear() { return this.kid.gear; }

  /** The slope for a race: the day and the race's seed. */
  slopeFor(seed) {
    const o = this.o;
    return makeSlope({ map: this.map, season: o.season, snow: o.snow, tier: o.tier, found: o.found, seed: `${o.day}|${seed}`, visTakes: o.visTakes, F: this.F });
  }

  reset(seed) {
    const hill = hillFor(this.map, this.o.season);
    this.o.found = foundIds(this.o.book, hill.id);
    super.reset(seed);
    const S = this.S;
    this.score = 0; this.newBest = false; this.time = 0; this.won = false;
    this.words = snowWords(this.o.snow, S.full ? S.hill.surface : 'snow');
    this.counts = hillCount(this.o.book, S.hill.id); this.hillBestTime = hillBest(this.o.book, S.hill.id);
    this.rare = S.sections.some((s) => s.sc.rarity === 'legendary');
    // a map chaser now and then (opts.chase: true always, false never), rolled as before (rollChase)
    // on the hill's own length; on every hill with a chaser (CHASE_HILLS)
    this.chaseAt = CHASE_HILLS.has(this.map) ? chaseZ(`${this.o.day}|${this.seed}`, S.len, this.o.chase, S) : null;
  }

  /** A new race: the next seed (or the same one, for checks). */
  again() { this.reset(this.o.fixed ? this.seed : (this.seed * 7 + 13) % 1000003); }

  // ---------- input ----------
  tap(x, y) {
    if (this.phase === 'ready') {
      if (this.locked) { this.pops.push({ text: 'No more games today!', x: this.W / 2, y: this.H / 2, at: this.t, color: '#ffa8a8', big: true }); return; }
      this.sound = 'kick';
    }
    super.tap(x, y);
  }

  /** Positions are not used for steering: the finger's move in CSS pixels is (slide). */
  drag() {}
  release() { /* the boost button needs no release */ }

  onButton(x, y) {
    if (this.phase !== 'play' || !(this.kid.boosts > 0)) return false;
    const b = boostAt(this.W, this.H);
    return Math.hypot(x - b.x, y - b.y) <= b.r + 2;
  }

  // ---------- the clock ----------
  /** In steps of at most 1/60 s (the playground's frames can be 0.1 s long). */
  step(dt) {
    const n = Math.max(1, Math.ceil(dt * 60 - 0.01));
    for (let i = 0; i < n; i += 1) super.step(dt / n);
  }

  /** "Go" waits for the pictures (painted before it, never in play). */
  ready() { return this.view ? this.view.done : typeof document === 'undefined'; }

  /** The 3-2-1 while the pictures are painted: a few long frames a second (skiview.js COUNT_SLICE), each counted whole (playground.js). */
  get longFrames() { return this.phase === 'count' && !!this.view && !this.view.done; }

  enterLane(p, s) {
    const isNew = !this.o.found.has(s.sc.id) && !p.runs.some((r) => r.id === s.sc.id);
    this.pop(isNew ? `Shortcut! ${s.sc.name}` : s.sc.name, p, isNew ? '#ffd43b' : '#ffffff', isNew);
    this.note(p, 'shortcut in', s.sc.id);
    this.sound = isNew ? 'catch' : 'kick';
    this.buzz = isNew ? [20, 40, 20] : null;
  }

  finished(p) { if (p === this.kid) this.sound = this.vis.done ? 'over' : 'catch'; }

  end() {
    super.end();
    const r = this.result;
    this.time = r.time; this.won = r.won;
    this.score = racePoints(r.time);
    this.newBest = this.score > this.best;
    if (this.newBest) this.best = this.score;
    const got = recordRace(this.o.book, { map: this.S.hill.id, snow: this.o.snow, time: r.time, won: r.won, runs: this.kid.runs }, this.o.day);
    this.o.book = got.book;
    this.result = { ...r, news: got.news, bestTime: got.bestTime };
    this.opts.onBook?.(got.book, this.result);
    this.sound = r.won ? 'over' : 'drop';
  }

  // ---------- drawing ----------
  draw(ctx) {
    const { width: CW, height: CH } = ctx.canvas;
    if (!this.view) this.view = new SkiView({ CW, CH });
    else if (this.view.o.CW !== CW || this.view.o.CH !== CH) this.view.set({ CW, CH });
    this.view.draw(ctx, this);
  }

  drawHud(ctx, scale) { drawHud(ctx, this, this.view, scale); }
}
