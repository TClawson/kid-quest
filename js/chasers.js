// Map chasers for the downhill games (Taylor, 2026-11-29): now and then, a while into a sled run
// or a ski race, something big comes after the kid's buddy: a yeti in the snow, Bigfoot in the
// summer woods, a dragon at the castle, a big wave on the beach, a lava flow on the volcano, a
// bison stampede in the west, a very cross wild turkey in Zion, a giant key lime rolling through the Florida Keys,
// and Bony Tony on his runaway cannon in Buccaneer Bay...
//
// The buddy gets a fright and goes twice as fast. The chaser is fast too: every couple of
// seconds it winds up (a tell: it crouches and a "!" flashes) and lunges. Dodge it (jump over it
// on the sled, steer out of its line on skis) and keep going. If it gets you: bonk, points lost
// (time added on skis), back to normal speed, and the chaser cheers and laughs and runs off.
// Stay ahead long enough and it gets tired and gives up.
//
// Tuning (Taylor's rule): bonked soon after it shows up is worse than no chaser at all;
// staying ahead for about 5 seconds breaks even, and longer is a big win (see the tests).
//
// Pure logic and data, no DOM: the games own where things are and what counts as a hit; this
// file owns which chaser comes, when, the clock of its attacks and the scoring numbers.
import { rng, hash } from './slopes.js';

/** How often a run gets a chaser. */
export const CHANCE = 0.25;
/** How much faster the buddy goes while chased. */
export const SPEED_UP = 2;
/** The fright: the chaser roars in and the buddy jumps; speed builds after this. */
export const APPEAR_T = 0.9;
/** The first lunge comes this long after the fright. */
export const FIRST_ATTACK = 1.5;
/** Time from one lunge's start to the next: starts slow, gets quicker over SPEEDUP_T seconds. */
export const GAP = [2.5, 2.0];
export const SPEEDUP_T = 10;
/** The wind-up before a lunge (crouch, "!") and the lunge itself. */
export const TELL = 0.75;
export const DASH = 0.42;
/** A chaser gives up after this long. */
export const MAX_T = 15;
/** How long it cheers after a hit (then it runs off). */
export const CHEER_T = 2.2;

/** Scoring on the sled (points): per second ahead, per dodge, for a hit, and for escaping. */
export const SLED_SCORE = { rate: 20, dodge: 40, hit: 150, escape: 150 };
/**
 * On skis (seconds), the chaser's rule: while chased, from the moment the chaser shows until the bonk
 * or the escape, the kid's clock takes SKI_CHASE_CLOCK off for each second (it runs at half speed); a
 * hit adds SKI_HIT_SECS (and the spin loses the 2x); getting away (it gives up, or the finish line)
 * takes SKI_ESCAPE_SECS off. The visitor's clock is its own. The book and the week's points take the
 * kid's clock as shown.
 * These are Taylor's numbers to set. Taylor's rule (2026-11-29): bonked soon = slower than a race with
 * no chaser, five to ten seconds survived = faster. The race from behind already runs near 2x, so the
 * +5 s on a normal clock of the top-down race made every bonk a loss of about 7 s and an escape worth
 * 2 s; the half-speed clock with +3 s keeps the rule (measured: a bonk at the first lunge costs about
 * 1 to 4 s, at the third it is about even, an escape gains 8 to 10 s).
 */
export const SKI_CHASE_CLOCK = 0.5;
export const SKI_HIT_SECS = 3;
export const SKI_ESCAPE_SECS = 2;

/**
 * The chasers. body: how it is drawn (chaserart.js). name: what the HUD calls it. lunge: the
 * word for its attack. laugh: what it says when it gets you. tired: what it says when it gives up.
 */
export const CHASERS = {
  yeti: { id: 'yeti', name: 'Yeti', body: 'biped', lunge: 'Belly slide!', laugh: 'Ho ho HO!', tired: 'Huff... puff...', pal: { fur: '#eef1fa', dark: '#8f9cc4', face: '#7f95dd', mouth: '#4c2a6b', horn: '#e9d8b4' } },
  bigfoot: { id: 'bigfoot', name: 'Bigfoot', body: 'biped', lunge: 'Belly slide!', laugh: 'Hoo hoo HOO!', tired: 'Huff... puff...', pal: { fur: '#8a5a33', dark: '#5e3a1f', face: '#c9956a', mouth: '#4a1f14' } },
  gorilla: { id: 'gorilla', name: 'Big gorilla', body: 'biped', lunge: 'Charge!', laugh: 'Ooh ooh AAH!', tired: 'Huff... puff...', pal: { fur: '#3d3a42', dark: '#26232b', face: '#6b5f6e', mouth: '#2a1420', silver: '#a9a5b3' } },
  gummy: { id: 'gummy', name: 'Giant gummy bear', body: 'biped', lunge: 'Wobble slide!', laugh: 'Hee hee HEE!', tired: 'So... wobbly...', pal: { fur: '#40c057', dark: '#2b8a3e', face: '#8ce99a', mouth: '#1f5f2a', gummy: true } },
  dragon: { id: 'dragon', name: 'Dragon', body: 'dragon', lunge: 'Swoop!', laugh: 'Ha ha HAAA!', tired: 'Puff... puff...', pal: { scale: '#3fa34d', belly: '#ffd97a', wing: '#c2410c', horn: '#fff3bf', fire: '#ff922b' } },
  icedragon: { id: 'icedragon', name: 'Ice dragon', body: 'dragon', lunge: 'Swoop!', laugh: 'Ha ha HAAA!', tired: 'Puff... puff...', pal: { scale: '#74c0fc', belly: '#e7f5ff', wing: '#4263eb', horn: '#ffffff', fire: '#66d9e8' } },
  wave: { id: 'wave', name: 'Big wave', body: 'flow', lunge: 'Splash!', laugh: 'Sploosh ha ha!', tired: 'All... washed out...', pal: { main: '#1c7ed6', dark: '#1864ab', light: '#74c0fc', top: '#ffffff', eye: '#ffffff' } },
  lava: { id: 'lava', name: 'Lava flow', body: 'flow', lunge: 'Sizzle!', laugh: 'Blub blub HA!', tired: 'Cooling... down...', pal: { main: '#f76707', dark: '#c92a2a', light: '#ffd43b', top: '#495057', eye: '#fff3bf' } },
  comet: { id: 'comet', name: 'Comet', body: 'flow', lunge: 'Whoosh!', laugh: 'Zing ha ha!', tired: 'Out of... sparkle...', pal: { main: '#9775fa', dark: '#6741d9', light: '#ffe066', top: '#fff9db', eye: '#ffffff' } },
  snowball: { id: 'snowball', name: 'Avalanche', body: 'flow', lunge: 'Rumble!', laugh: 'Ho ho ROLL!', tired: 'All... melted...', pal: { main: '#f8fbff', dark: '#a5bfdc', light: '#ffffff', top: '#ffffff', eye: '#ffffff' } },
  shark: { id: 'shark', name: 'Shark', body: 'shark', lunge: 'Chomp!', laugh: 'Ha ha HA!', tired: 'So... sleepy...', pal: { main: '#748ba3', dark: '#4a6178', belly: '#f1f3f5', fin: '#5c7389' } },
  bison: { id: 'bison', name: 'Bison stampede', body: 'bison', lunge: 'Stampede!', laugh: 'Snort snort HA!', tired: 'Time... to graze...', pal: { fur: '#563a2a', dark: '#3c2720', silver: '#a47a48', face: '#735034', mouth: '#4a1f14', horn: '#d8ccb8', hoof: '#2a1a26' } },
  turkey: { id: 'turkey', name: 'Very cross turkey', body: 'turkey', lunge: 'Peck!', laugh: 'Gobble gobble HA!', tired: 'Need... a nap...', pal: { fur: '#7a4a34', dark: '#472a26', silver: '#b8642e', horn: '#f8e6c0', face: '#8fbce8', fire: '#e5383b', hoof: '#f08a6a', mouth: '#6a1420', beak: '#ffc94d', light: '#4f9a7c' } },
  ufo: { id: 'ufo', name: 'Flying saucer', body: 'ufo', lunge: 'Beam!', laugh: 'Bleep bloop HA!', tired: 'Low... battery...', pal: { hull: '#adb5bd', rim: '#868e96', dome: '#a5d8ff', alien: '#69db7c', beam: '#ffe066' } },
  lime: { id: 'lime', name: 'Giant key lime', body: 'lime', lane: '#6cb82c', lunge: 'Roly-poly!', laugh: 'Squirt ha ha!', tired: 'All... squeezed out...', pal: { main: '#a8d840', dark: '#5a9a34', light: '#e8f890', top: '#d0f068', leaf: '#3a9c50', mouth: '#2c5a24' } },
  // (proper: a person's name, so no "a" or "the"; hiss: what is heard as he winds up: the fuse is the tell)
  bonytony: { id: 'bonytony', name: 'Bony Tony', proper: true, body: 'cannon', lane: '#c83e40', lunge: 'FIRE!', hiss: 'Hisssss...', laugh: 'Yo ho HA!', tired: 'Out of... powder...', pal: { main: '#54526c', dark: '#1c1a2e', light: '#b0aec0', top: '#c83e40', wood: '#966444', woodDark: '#543430', belly: '#f4ead0', face: '#b8a89c', fire: '#fbd04e', mouth: '#241a34' } },
};
export const CHASER_IDS = Object.keys(CHASERS);

/** Which chaser lives on each map, by season (all: the rest of the year). */
export const MAP_CHASERS = {
  'bg-meadow': { all: 'bigfoot', winter: 'yeti' },
  'bg-castle': { all: 'dragon', winter: 'icedragon' },
  'bg-sunset': { all: 'wave' },
  'bg-ocean': { all: 'shark' },
  'bg-volcano': { all: 'lava' },
  'bg-rainforest': { all: 'gorilla' },
  'bg-fjord': { all: 'snowball' },
  'bg-west': { all: 'bison' },
  'bg-zion': { all: 'turkey' },
  'bg-space': { all: 'ufo' },
  'bg-rainbow': { all: 'gummy' },
  'bg-galaxy': { all: 'comet' },
  'bg-keys': { all: 'lime' },
  'bg-pirate': { all: 'bonytony' },
};

/** A chaser in a sentence: "a yeti", "the yeti", but just "Bony Tony". */
export const chaserWords = (c, the = 'the') => (c.proper ? c.name : `${the} ${c.name.toLowerCase()}`);

/** The chaser on a map in a season. */
export function chaserFor(map, season) {
  const m = MAP_CHASERS[map] || MAP_CHASERS['bg-meadow'];
  return CHASERS[m[season] || m.all];
}

/**
 * Does this run get a chaser, and where does it show up? Answers the distance along the run
 * where it appears, or null. from/to: the window (a while after the start, with room left
 * before the end). force: true (always, for the mockup and tests), false (never), or undefined.
 */
export function rollChase(seed, from, to, force) {
  if (force === false) return null;
  const r = rng(hash(`chase:${seed}`));
  r(); // a fresh seed's first number barely moves
  const hit = r() < CHANCE;
  const at = Math.round(from + r() * (to - from));
  return force || hit ? at : null;
}

/** The time between lunges, t seconds into the chase. */
export function gapAt(t) {
  const k = Math.min(1, Math.max(0, t / SPEEDUP_T));
  return GAP[0] + (GAP[1] - GAP[0]) * k;
}

/**
 * The clock of one chase. phase: 'appear' (the fright) → 'chase' → 'cheer' (it got you) or
 * 'tired' (it gave up) → 'gone'. attack: null | 'tell' | 'dash' | 'back' (falling back after a
 * lunge), with attackT the time in it. The game calls step(dt) and asks phase/attack; it calls
 * hit() or dodged() when a lunge lands or misses, and over() when the run ends.
 */
export class Chase {
  constructor(chaser, opts = {}) {
    this.c = chaser;
    this.tell = opts.tell || TELL;
    this.phase = 'appear'; this.t = 0; this.chaseT = 0;
    this.attack = null; this.attackT = 0;
    this.nextAttack = FIRST_ATTACK;
    this.dodges = 0; this.hits = 0; this.bonus = 0;
    this.checked = false;
  }

  /** True while the buddy should be going fast. */
  get fast() { return this.phase === 'chase' || (this.phase === 'appear' && this.t > APPEAR_T * 0.5); }
  /** True while a lunge can hit (the game checks this frame). */
  get dashing() { return this.attack === 'dash'; }

  step(dt, canAttack = true) {
    this.t += dt;
    if (this.phase === 'appear') {
      if (this.t >= APPEAR_T) { this.phase = 'chase'; this.t = 0; }
      return null;
    }
    if (this.phase === 'chase') {
      this.chaseT += dt;
      let said = null;
      if (this.attack) {
        this.attackT += dt;
        if (this.attack === 'tell' && this.attackT >= this.tell) { this.attack = 'dash'; this.attackT = 0; this.checked = false; said = 'dash'; }
        else if (this.attack === 'dash' && this.attackT >= DASH) { this.attack = 'back'; this.attackT = 0; }
        else if (this.attack === 'back' && this.attackT >= 0.6) { this.attack = null; }
      } else if (this.chaseT >= this.nextAttack && canAttack) {
        this.attack = 'tell'; this.attackT = 0; said = 'tell';
        this.nextAttack = this.chaseT + gapAt(this.chaseT);
      }
      // it gives up between lunges, once it has run long enough
      if (this.chaseT >= MAX_T && (!this.attack || this.attack === 'back')) { this.phase = 'tired'; this.t = 0; this.attack = null; return 'tired'; }
      return said;
    }
    if ((this.phase === 'cheer' && this.t >= CHEER_T) || (this.phase === 'tired' && this.t >= 1.6)) { this.phase = 'leave'; this.t = 0; return 'leave'; }
    if (this.phase === 'leave' && this.t >= 2.5) { this.phase = 'gone'; return 'gone'; }
    return null;
  }

  /** The lunge got the buddy. */
  hit() { this.hits += 1; this.phase = 'cheer'; this.t = 0; this.attack = null; this.checked = true; }
  /** The lunge missed. */
  dodged() { this.dodges += 1; this.checked = true; }
  /** The run ended with the chaser still behind (it counts as an escape). */
  over() { if (this.phase === 'chase' || this.phase === 'appear') { this.phase = 'tired'; this.t = 0; this.attack = null; return true; } return false; }
}

/**
 * Sled points from a chase: what it paid while ahead (secs, dodges) and what a hit cost.
 * Used by the game as it goes and by the tests to check Taylor's rule.
 */
export function sledChasePoints({ secs, dodges, hit, escaped }) {
  const s = SLED_SCORE;
  return Math.round(secs * s.rate) + dodges * s.dodge - (hit ? s.hit : 0) + (escaped ? s.escape : 0);
}
