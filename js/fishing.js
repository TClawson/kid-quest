// Fishing with a visiting buddy: 90 seconds at the lake on the kid's map.
//
// A side view: your buddy stands on the shore at the top left, the visitor
// beside it, and most of the screen is the lake, seen from the side. The lake
// bed slopes up to the shore under the buddies.
//
// Pick a bait (worm, jig or spoon), then tap CAST: a needle swings over red,
// yellow and green, and a second tap casts short (red), medium (yellow) or far
// (green). The bait sinks. Tap to twitch it, press and hold to reel it in; let
// go and it sinks slowly again. Weeds snag it 10% of the time it touches them,
// logs 50%; hold to yank it free (or the line snaps and you cast again).
//
// Fish swim in from the right and stay a while: bluegill in a school, a
// smallmouth or two hanging just off the school, largemouth cruising, pike
// lurking in the weeds, catfish lying on the bottom by the logs. Each map tips
// the odds toward some kinds and has one rare fish of its own. A fish near a
// bait it likes may get interested and come up to it; a twitch then may make
// it strike, spook it, or bore it so it swims off. One twitch rarely spooks a
// fish, but twitches close together make it nervous (the nerves build up and
// fade, like a low-pass filter), and a nervous fish spooks easily. A spooked
// fish startles its school and the fish around it. Big fish are
// pickier and slower to bite. Which
// bait works best changes a little every day (the same for everyone that day).
//
// Fish on: hold to reel, let go when the line gets too tight or it snaps. Big
// fish pull harder and make runs, and each pull of a big one fills the line at its own rate
// (pullFactor). Reeled in close, a fish comes up and now and then jumps (reeling through it can
// shake the hook) or dives (it pulls line out). Measured with test/smoke/fight-sim.mjs. A better rod gives a wider green, a
// stronger line, twitches that hook more often instead of spooking, and (the
// kid's rod) more visits from the map's rare fish. Points for each catch: more for rarer and bigger fish.
//
// Farther out, bigger fish (Taylor, 2026-11-10): each fish lives somewhere in the lake, and the
// farther from the shore, the likelier it is big. The kid's better rod zooms the view out (ROD_ZOOM),
// so the lake is bigger, holds more fish and the cast reaches farther. The fishing boat (100 gems)
// rows both buddies out from the shore, so the whole view is deeper water.
//
// Same interface as Play in play.js (tap, step, draw, drawHud, score, phase).
// holdAnywhere: a finger held down anywhere reels, so playground.js calls
// release() for every finger that comes up.
import { Player, rng, canvas, clamp, HAPPY } from './play.js';
import { weightFor, sizeClass, fmtWeight, CLASSES } from './fishfacts.js';
import { fishPic, baitArt, chestPic, shade } from './fishart.js';
import { needle, drawMeter, addPop, ZONE_COLORS } from './meter.js';
import { FISHING_EVENTS, EVENT, twistFor } from './mapplay.js';
import { inDecember } from './seasons.js';
import { paintLake, skyLife, fieldLife, PAR } from './lakeart.js';
import { piePic } from './fieldlooks.js';

export { fishPic };

const INK = '#1b1430';
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const hashXY = (i, j) => { const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return h - Math.floor(h); };

export const GAME_SECONDS = 90;
/** After time's up, a fish on the kid's line can still be fought this long (s): landing it or losing it ends the game long before. */
export const OVERTIME = 90;
const FEET = 7 + 16; // SPRITE_Y + 16, as in play.js
const SWEEP = 0.8; // seconds for the cast needle to cross the meter
const HOLD = 0.18; // a press longer than this is reeling, shorter is a twitch
export const SNAG = { weed: 0.1, log: 0.5 };
/**
 * The chance one twitch makes an interested fish bite (size 0-1). Otherwise it may spook
 * (spookChance), lose interest and swim off (BORED), or keep watching the bait.
 * Before 2026-11-15 every twitch that didn't hook spooked the fish (44% small, 20% biggest).
 * Since then one twitch does less either way, so the kid tries a few, not too close together
 * (Taylor, 2026-11-15: fish were a tad too skittish).
 */
export const strikeChance = (size, tier = 1) => STRIKE_SCALE * (0.44 - 0.24 * size) + RODS_STRIKE * (Math.max(1, tier) - 1);
/** Each better rod: this much likelier a twitch hooks (Taylor, 2026-11-05: 6% when every twitch hooked or spooked). */
export const RODS_STRIKE = 0.05;
/** How much of the old hook chance one twitch has now that a twitch can also do nothing. */
export const STRIKE_SCALE = 0.45;
/**
 * Nerves: each twitch near a fish adds 1 to its nerves, and they fade by half every
 * NERVES_HALF seconds. So a first twitch makes 1, and fast twitching climbs toward 3-4.
 */
export const NERVES_HALF = 1;
/** The chance a twitch spooks a fish with these nerves (counting this twitch): low at 1, then quickly likely. */
export const spookChance = (nerves) => clamp(SPOOK_FIRST + SPOOK_BUILD * (nerves - 1), 0, 1);
export const SPOOK_FIRST = 0.05;
export const SPOOK_BUILD = 0.3;
/** The chance a twitch that neither hooks nor spooks a fish bores it: it swims off quietly, scaring nobody. */
export const BORED = 0.22;
/**
 * What a twitch does to an interested fish: 'hook', 'spook', 'bored' or 'watch' (nothing yet).
 * One roll r (0-1) against the chances in that order.
 */
export function twitchOutcome(r, size, tier, nerves) {
  const s = strikeChance(size, tier);
  const q = Math.min(1 - s, spookChance(nerves));
  const b = Math.min(1 - s - q, BORED);
  return r < s ? 'hook' : r < s + q ? 'spook' : r < s + q + b ? 'bored' : 'watch';
}
/**
 * The fight (Taylor, 2026-12-14: harder to reel in big fish, hardly harder for little ones).
 * heft: how big a fight a fish puts up, 0 for a bluegill or a little bass, 1 for a big pike or
 * catfish (and the deep water's giant). Small fish fight as before; the rest grows with heft.
 */
export const fightHeft = (pull, size, deep = false) => Math.max(deep ? HEFT_DEEP : 0, clamp((pull * (0.5 + Math.min(1.2, size)) - HEFT_FROM) / HEFT_SPAN, 0, 1));
export const HEFT_FROM = 0.4;
export const HEFT_SPAN = 0.9;
export const HEFT_DEEP = 0.8;
/**
 * Every pull is different: each time the kid starts reeling, the line fills at this many times its
 * usual rate (r 0-1). A heavy fish can pull up to HOT times harder; each better rod takes away
 * HOT_ROD of that, so a super rod's pulls stay close to steady.
 */
export const pullFactor = (r, heft, tier = 1) => 1 - PULL_EASY * heft + r * r * heft * HOT * Math.max(0, 1 - HOT_ROD * (clamp(tier, 1, 3) - 1));
export const PULL_EASY = 0.35;
export const HOT = 1.3;
export const HOT_ROD = 0.35;
/** Reeled in close (this share of the way, or within CLOSE_NEAR of home), the fish comes up to the surface. */
export const CLOSE_AT = 0.45;
export const CLOSE_NEAR = 24;
/** At the surface it jumps or dives now and then: the chance it does, each time it might (every 1 to 3 s). */
export const surfaceChance = (heft) => SURFACE_MIN + SURFACE_HEFT * heft;
export const SURFACE_MIN = 0.12;
export const SURFACE_HEFT = 0.7;
/** Of those, this share are jumps; the rest are dives. */
export const JUMP_SHARE = 0.55;
/** A jump: a moment's warning at the surface, then it is in the air. Seconds. */
export const JUMP_WARN = 0.3;
export const JUMP_AIR = 0.8;
/**
 * The chance it shakes the hook in a jump, by how much of the jump the line was being reeled (0-1):
 * very low with the line left alone, high reeled the whole way. Lighter fish shake it less; each
 * better rod takes SHAKE_ROD of it away.
 */
export const shakeChance = (reeled, heft, tier = 1) => clamp((SHAKE_SLACK + SHAKE_REEL * reeled) * (0.4 + 0.6 * heft) * (1 - SHAKE_ROD * (clamp(tier, 1, 3) - 1)), 0, 1);
export const SHAKE_SLACK = 0.04;
export const SHAKE_REEL = 0.85;
export const SHAKE_ROD = 0.15;
/** A dive pulls line out for this long (s), longer for heavier fish, hard enough to snap a line being reeled. */
export const diveTime = (r, heft) => 0.7 + 0.8 * heft + 0.4 * r;
export const DIVE_PULL = 1.6;
/** Each better rod (the kid's): the map's rare fish turns up this much more often (+75%, then +150%). */
export const RODS_RARE = 0.75;
/**
 * Each better rod (the kid's) zooms the view out this much, so the kid sees and casts
 * farther across a bigger lake (Taylor, 2026-11-10). Things look smaller, as when you step back.
 */
export const ROD_ZOOM = [1, 1.4, 1.8];
/** The fishing boat (100 gems) starts out this far, as a share of the lake you see from the shore (D). */
export const BOAT_OUT = 0.8;
/**
 * Rowing (Taylor, 2026-11-27: "move it slowly side to side to go out to deeper water or stay in
 * more shallow"): hold the arrows to row the boat between the shore and the deep water. The
 * boat goes from just off the shore out to BOAT_MAX x D (past the drop-off), at ROW_SPEED x D a second at most, so the
 * whole way takes about 15 s, and out to the deep water about 4 s. It glides to a stop (ROW_EASE x D a second, each second).
 */
export const BOAT_MAX = 2.25;
export const ROW_SPEED = 0.15;
export const ROW_EASE = 0.45;
/** Where the lake bed drops away into the deep water, out from the shore, in D (only past where the boat starts can see). */
export const DEEP_AT = 2.05;
/**
 * The deep water's giant (Taylor, 2026-11-27: "a very rare large deep water variety fish to every
 * map that is only accessible by boat"). Only with the kid's boat, a game has DEEP_CHANCE of the
 * map's giant swimming in, at a random time in DEEP_WHEN (seconds of play); each better rod
 * (the kid's) adds DEEP_ROD. It stays down in the deep water, so the kid has to row out to it.
 */
export const DEEP_CHANCE = 0.25;
/** Skull Lagoon's event: how long the chest takes to sink to the bottom (s). */
export const CHEST_SINKS = 2;
export const DEEP_ROD = 0.1;
export const DEEP_WHEN = [12, 55];
export const deepChance = (tier = 1) => DEEP_CHANCE + DEEP_ROD * (clamp(tier, 1, 3) - 1);
/**
 * How a giant swims, bites and fights, over the kind it swims like: much longer, slow, sees bait
 * farther off, and a steady pull with a lot of fight in it. Since 2026-12-14 it fights like the
 * heaviest fish (HEFT_DEEP): test/smoke/fight-sim.mjs has a kid who watches how fast the line
 * fills land about 3 in 5 with a regular rod, 7 in 10 with a good rod and 5 in 6 with a super rod.
 */
export const DEEP_BASE = { len: [50, 78], speed: 5, reach: 42, pull: 0.45 };
/** A giant is picky like a middling fish (so it does bite), and has this much more fight in it. */
export const DEEP_PICK = 0.6;
export const DEEP_STAMINA = 1;
/**
 * Deep water grows trophy fish (Taylor, 2026-11-10: the boat should make the biggest fish
 * bigger). Past TROPHY_FROM (about where a super rod's view ends from the shore), a fish can
 * grow past its kind's usual biggest, up to TROPHY_MAX times as big far out: longer, more
 * inches, more points, a longer fight. How picky it is and how it bites stay as for the biggest.
 */
export const TROPHY_FROM = 1.2;
export const TROPHY_MAX = 1.6;
export const maxSizeAt = (out) => 1 + (TROPHY_MAX - 1) * clamp((out - TROPHY_FROM) / 1.4, 0, 1);
/**
 * Fish farther from the shore tend to be bigger (Taylor, 2026-11-10). out: distance from the
 * shore, where 1 is the far edge of what a regular rod sees. A fish's size (0-1) is r ** sizePower(out):
 * near the shore mostly small ones, about as before at a regular rod's middle distance, and out
 * past it the big ones are common.
 */
export const sizePower = (out) => 2.2 / (1 + 0.9 * Math.max(0, out));
/** How much likelier than before a fish of this size is to take the bait on its own (0.8 small, 0.5 biggest). */
const biteScale = (size) => 0.8 - 0.3 * size;
/** Seconds a fish that saw another one spooked stays away from the bait. */
export const WARY = 4;
/** Points for a catch: each kind's base, up to 2.5x for the biggest; the map's special fish is worth the most. */
export const POINTS = { bluegill: 10, smallmouth: 20, largemouth: 25, pike: 35, catfish: 35, special: 60, holiday: 60, deep: 100 };
export const pointsFor = (kind, size) => Math.round((POINTS[kind] || 10) * (1 + 1.5 * size));
/** Bigger fish are pickier: a bait has to be at least this good for them to look at it (size 0-1). */
export const pickiness = (size) => 0.1 + 0.35 * size;

// ---------- fish ----------
// len: [smallest, biggest] in field pixels; inches: the same range in inches.
// look: body depth (fraction of length), colors back / side / belly, markings.
export const SPECIES = {
  bluegill: { name: 'Bluegill', len: [9, 13], inches: [4, 10], depth: 0.62, back: '#3f6f8f', side: '#7fb3a8', belly: '#ff922b', bar: '#3f6f6a', mark: 'bars', flap: true, speed: 7, reach: 20, pull: 0.25, fin: '#3f6f8f' },
  smallmouth: { name: 'Smallmouth bass', len: [14, 22], inches: [8, 20], depth: 0.34, back: '#7a5a2e', side: '#b8904a', belly: '#efe0b0', bar: '#6b4f2a', mark: 'bars', spiny: true, speed: 9, reach: 26, pull: 0.55, eye: '#e03131', fin: '#5c3a1e' },
  largemouth: { name: 'Largemouth bass', len: [16, 30], inches: [10, 24], depth: 0.36, back: '#2b5d2b', side: '#6aa84f', belly: '#f1f3c4', mark: 'stripe', spiny: true, mouth: 'big', speed: 8, reach: 28, pull: 0.65, fin: '#1e4620' },
  pike: { name: 'Pike', len: [26, 46], inches: [18, 44], depth: 0.18, back: '#2f4a1f', side: '#5f7f3a', belly: '#e8f0c8', mark: 'spots', speed: 18, reach: 32, pull: 0.9, fin: '#7a3e1d', snout: true },
  catfish: { name: 'Catfish', len: [20, 40], inches: [12, 40], depth: 0.24, back: '#4a4a52', side: '#7b7b86', belly: '#d9d4c8', mark: 'whiskers', speed: 5, reach: 22, pull: 0.95, fin: '#3a3a40', flat: true },
};
// how each kind behaves on screen
const MOVES = { bluegill: 'school', smallmouth: 'shadow', largemouth: 'cruise', pike: 'lurk', catfish: 'bottom' };

// bait: how much each kind likes it (before today's change). Below 0: it scares them off.
export const BAIT = {
  worm: { name: 'Worm', sink: 7, like: { bluegill: 0.9, smallmouth: 0.45, largemouth: 0.45, pike: 0, catfish: 0.9 } },
  jig: { name: 'Jig', sink: 15, like: { bluegill: 0.3, smallmouth: 0.85, largemouth: 0.85, pike: 0.7, catfish: 0.3 } },
  spoon: { name: 'Spoon', sink: 12, like: { bluegill: -1, smallmouth: 0.75, largemouth: 0.7, pike: 0.9, catfish: 0 } },
};
export const BAITS = ['worm', 'jig', 'spoon'];

/** Today's bait odds: each liking moves up or down a bit, the same all day (seed: the date). Zero and scary stay put. */
export function baitToday(seed) {
  const r = rng(hash(`bait:${seed}`));
  const out = {};
  for (const b of BAITS) {
    out[b] = {};
    for (const [k, v] of Object.entries(BAIT[b].like)) out[b][k] = v <= 0 ? v : clamp(v * (0.6 + r() * 0.7), 0.05, 1);
  }
  return out;
}

function hash(s) {
  let h = 7;
  for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

// ---------- one fishing spot per map ----------
// odds: how often each kind turns up; special: the map's own fish (moves like `as`). far: the
// lake's look (its sky, far shore, bank and what is hidden in it: js/lakelooks.js).
export const SPOTS = {
  'bg-meadow': {
    name: 'Forest Lake', water: ['#3d9be9', '#2679c9', '#185a9d'], bed: ['#7a6040', '#5c4630'],
    land: ['#5cbd52', '#3c9a3c', '#8b5a2b'], weed: ['#2f9e44', '#51cf66'], log: ['#8b5a2b', '#5c3a1e', '#c98a4b'], far: 'trees', top: 'lily',
    odds: { bluegill: 35, smallmouth: 15, largemouth: 22, pike: 10, catfish: 18 },
    special: { id: 'trout', name: 'Golden trout', as: 'largemouth', look: { back: '#e67700', side: '#fcc419', belly: '#fff3bf', mark: 'spots', depth: 0.26, fin: '#e67700' }, like: { worm: 0.4, jig: 0.5, spoon: 0.9 }, odds: 4 },
  },
  'bg-castle': {
    name: 'Castle Moat', water: ['#3b5bdb', '#2f46b0', '#202f80'], bed: ['#6c727a', '#495057'],
    land: ['#5cbd52', '#3c9a3c', '#868e96'], weed: ['#2b8a3e', '#40c057'], log: ['#6e3d1a', '#4a2810', '#a0612f'], far: 'castle', top: 'lily', bedKind: 'bricks',
    odds: { bluegill: 22, smallmouth: 10, largemouth: 15, pike: 33, catfish: 20 },
    special: { id: 'crown', name: 'Royal carp', as: 'catfish', look: { back: '#c92a2a', side: '#ff8787', belly: '#fff5f5', mark: 'crown', depth: 0.34, fin: '#c92a2a' }, like: { worm: 0.9, jig: 0.3, spoon: 0.1 }, odds: 4 },
  },
  'bg-sunset': {
    name: 'Sunset Lagoon', water: ['#3bc9db', '#1098ad', '#0b7285'], bed: ['#e5b574', '#c9965a'],
    land: ['#f3c98b', '#d9a35f', '#c08a3e'], weed: ['#5c940d', '#94d82d'], log: ['#c9a27a', '#8d6e63', '#e9d2b4'], far: 'palms', top: 'shine',
    odds: { bluegill: 28, smallmouth: 26, largemouth: 26, pike: 5, catfish: 15 },
    special: { id: 'puffer', name: 'Pufferfish', as: 'largemouth', look: { back: '#e67700', side: '#ffd43b', belly: '#fff9db', mark: 'puff', depth: 0.7, fin: '#f08c00' }, like: { worm: 0.8, jig: 0.6, spoon: 0.3 }, odds: 5 },
  },
  'bg-ocean': {
    name: 'Coral Reef', water: ['#1c7ed6', '#1864ab', '#0f2d57'], bed: ['#f0d9a0', '#c9a35d'],
    land: ['#f0d9a0', '#c9a35d', '#a07a3c'], weed: ['#0ca678', '#63e6be'], log: ['#8d6e63', '#5d4037', '#bcaaa4'], far: 'sea', top: 'bubbles',
    odds: { bluegill: 42, smallmouth: 16, largemouth: 16, pike: 12, catfish: 14 },
    special: { id: 'sword', name: 'Swordfish', as: 'pike', look: { back: '#1c3d6e', side: '#4c7fbf', belly: '#e7f5ff', mark: 'sword', depth: 0.2, fin: '#1c3d6e' }, like: { worm: 0, jig: 0.6, spoon: 0.9 }, odds: 4 },
  },
  'bg-space': {
    name: 'Goo Crater', water: ['#37b24d', '#2b8a3e', '#1b5e20'], bed: ['#7d82a8', '#5c5f8a'],
    land: ['#9a9fc4', '#7d82a8', '#5c5f8a'], weed: ['#3bc9db', '#99e9f2'], log: ['#adb5bd', '#495057', '#e9ecef'], far: 'moon', top: 'goo', logKind: 'pipe', weedKind: 'crystal',
    odds: { bluegill: 20, smallmouth: 10, largemouth: 10, pike: 20, catfish: 40 },
    special: { id: 'moon', name: 'Moon fish', as: 'largemouth', look: { back: '#adb5bd', side: '#f1f3f5', belly: '#ffffff', mark: 'glow', depth: 0.45, fin: '#ced4da' }, like: { worm: 0.5, jig: 0.5, spoon: 0.8 }, odds: 5 },
  },
  'bg-volcano': {
    name: 'Lava Lake', water: ['#ff6b1a', '#e03131', '#a61e1e'], bed: ['#3d3330', '#2b211d'],
    land: ['#5b4b45', '#3d3330', '#2b211d'], weed: ['#212529', '#495057'], log: ['#343a40', '#1a1210', '#ff6b1a'], far: 'volcano', top: 'lava', logKind: 'charred', weedKind: 'rock',
    odds: { bluegill: 18, smallmouth: 20, largemouth: 24, pike: 26, catfish: 12 },
    special: { id: 'dragon', name: 'Fire dragon fish', as: 'pike', look: { back: '#862e9c', side: '#e03131', belly: '#ffd43b', mark: 'flame', depth: 0.22, fin: '#ffd43b' }, like: { worm: 0.2, jig: 0.7, spoon: 0.9 }, odds: 4 },
  },
  'bg-rainforest': {
    name: 'Jungle River', water: ['#1c9c8c', '#127a6e', '#0b5a50'], bed: ['#6e4b2a', '#4a3220'],
    land: ['#2f9e44', '#237032', '#6e4b2a'], weed: ['#2b8a3e', '#69db7c'], log: ['#6e4b2a', '#4a3220', '#5c940d'], far: 'jungle', top: 'lily', logKind: 'mossy',
    odds: { bluegill: 22, smallmouth: 14, largemouth: 20, pike: 12, catfish: 32 },
    special: { id: 'peacock', name: 'Peacock bass', as: 'largemouth', look: { back: '#5c940d', side: '#fcc419', belly: '#ff922b', mark: 'peacock', depth: 0.38, fin: '#e8590c' }, like: { worm: 0.3, jig: 0.8, spoon: 0.9 }, odds: 4 },
  },
  'bg-fjord': {
    name: 'Fjord Harbor', water: ['#1c8a9c', '#12586e', '#0b3a4c'], bed: ['#adb5bd', '#868e96'],
    land: ['#4a6a52', '#2b4a36', '#6c757d'], weed: ['#5c6b2a', '#94a03a'], log: ['#9a8a78', '#6c5c4c', '#c8bca8'], far: 'fjord', top: 'shine',
    odds: { bluegill: 36, smallmouth: 18, largemouth: 20, pike: 12, catfish: 14 },
    special: { id: 'king', name: 'King salmon', as: 'largemouth', look: { back: '#3a4a5a', side: '#c8ced8', belly: '#f8f9fa', fin: '#5c6670', depth: 0.34, mark: 'spots', spot: '#2a3040', mouth: 'big' }, like: { worm: 0.3, jig: 0.8, spoon: 0.9 }, odds: 4 },
  },
  'bg-west': {
    name: 'Gorge River', water: ['#3a8ab0', '#24607e', '#163e54'], bed: ['#c8945a', '#9a6a3a'],
    land: ['#d8a86a', '#b8643a', '#8a4428'], weed: ['#6a7a3a', '#9aaa5a'], log: ['#b8a088', '#7a6450', '#e0d0b8'], far: 'canyon', top: 'shine',
    odds: { bluegill: 34, smallmouth: 22, largemouth: 16, pike: 10, catfish: 18 },
    special: { id: 'pikeminnow', name: 'Colorado pikeminnow', as: 'pike', look: { back: '#4a5a3a', side: '#a8b48a', belly: '#f0ecd8', fin: '#8a7a50', depth: 0.22, snout: true, mouth: 'big' }, like: { worm: 0.3, jig: 0.8, spoon: 0.9 }, odds: 4 },
  },
  'bg-zion': {
    name: 'Emerald Pool', water: ['#48b8a4', '#23808a', '#154a5e'], bed: ['#e2a47c', '#a8604a'],
    land: ['#94b45a', '#5f8446', '#b05745'], weed: ['#3a7e4a', '#8ec862'], log: ['#a8835f', '#6a4a42', '#dcc09a'], far: 'emerald', top: 'shine',
    odds: { bluegill: 32, smallmouth: 18, largemouth: 14, pike: 8, catfish: 28 },
    special: { id: 'woundfin', name: 'Woundfin', as: 'largemouth', look: { back: '#8fa0a4', side: '#e6eef0', belly: '#ffffff', fin: '#e8c890', depth: 0.25, mark: 'stripe', bar: '#b4c4cc', lenK: 0.55, spiny: true }, like: { worm: 0.9, jig: 0.6, spoon: 0.2 }, odds: 4 },
  },
  'bg-keys': {
    name: 'Old Bridge', water: ['#4cd0cc', '#22a4b8', '#12688e'], bed: ['#f6ead2', '#d4bc98'],
    land: ['#fdf6e4', '#e4d2b0', '#b49c84'], weed: ['#2a8a5c', '#7cc85e'], log: ['#b2a490', '#7c6c64', '#e8dcc4'], far: 'keys', top: 'shine',
    odds: { bluegill: 32, smallmouth: 18, largemouth: 14, pike: 16, catfish: 20 },
    special: { id: 'tarpon', name: 'Tarpon', as: 'largemouth', look: { back: '#3c6a80', side: '#d4e2e8', belly: '#ffffff', fin: '#6a8c9c', mark: 'bigscales', mouth: 'big', depth: 0.27 }, like: { worm: 0.4, jig: 0.85, spoon: 0.8 }, odds: 4 },
  },
  'bg-pirate': {
    name: 'Skull Lagoon', water: ['#3cb8a0', '#1a8a8e', '#145078'], bed: ['#f2d5a2', '#cfa27e'],
    land: ['#fae6bc', '#e6c18e', '#a87c74'], weed: ['#246c4a', '#90cc60'], log: ['#744a38', '#38242e', '#b88458'], far: 'skull', top: 'shine',
    odds: { bluegill: 30, smallmouth: 22, largemouth: 16, pike: 14, catfish: 18 },
    special: { id: 'cutlass', name: 'Atlantic cutlassfish', as: 'pike', look: { shape: 'eel', back: '#8ca4c4', side: '#e8f0f8', belly: '#ffffff', fin: '#b8cce0', mark: 'cutlass', fangs: true, mouth: 'big', eye: '#ffe9a0', depth: 0.11, lenK: 1.1 }, like: { worm: 0.3, jig: 0.7, spoon: 0.95 }, odds: 4 },
  },
  'bg-rainbow': {
    name: 'Candy Pond', water: ['#f783ac', '#e64980', '#a61e4d'], bed: ['#ffffff', '#ffdeeb'],
    land: ['#69db7c', '#40c057', '#fcc2d7'], weed: ['#845ef7', '#b197fc'], log: ['#ffffff', '#e03131', '#ffffff'], far: 'rainbow', top: 'sparkle', logKind: 'cane',
    odds: { bluegill: 40, smallmouth: 15, largemouth: 15, pike: 15, catfish: 15 },
    special: { id: 'unicorn', name: 'Unicorn fish', as: 'largemouth', look: { back: '#da77f2', side: '#f3d9fa', belly: '#ffffff', mark: 'horn', depth: 0.34, fin: '#74c0fc' }, like: { worm: 0.7, jig: 0.7, spoon: 0.7 }, odds: 5 },
  },
  'bg-galaxy': {
    name: 'Star Lake', water: ['#7950f2', '#5f3dc4', '#3b2694'], bed: ['#fcc419', '#e67700'],
    land: ['#fcc419', '#e67700', '#4527a0'], weed: ['#fab005', '#ffe066'], log: ['#5f3dc4', '#3b2694', '#b197fc'], far: 'spires', top: 'stars', weedKind: 'crystal', logKind: 'rock',
    odds: { bluegill: 20, smallmouth: 15, largemouth: 15, pike: 25, catfish: 25 },
    special: { id: 'comet', name: 'Comet fish', as: 'pike', look: { back: '#5f3dc4', side: '#b197fc', belly: '#fff3bf', mark: 'comet', depth: 0.24, fin: '#ffd43b' }, like: { worm: 0.3, jig: 0.8, spoon: 0.8 }, odds: 5 },
  },
};

// ---------- each map's own fish and baits ----------
// The five kinds keep how they swim, bite, fight and score (SPECIES); each map
// gives them its own names and looks. Baits keep how they work (BAIT) and get
// their own names and pictures. Forest Lake keeps the plain ones.
const look = (back, side, belly, fin, more = {}) => ({ back, side, belly, fin, ...more });
const SKINS = {
  'bg-castle': {
    fish: {
      bluegill: { name: 'Roach', look: look('#495057', '#ced4da', '#f8f9fa', '#e03131', { depth: 0.42, eye: '#e03131', mark: 'scales' }) },
      smallmouth: { name: 'Perch', look: look('#4f6b22', '#c0d860', '#fff3bf', '#f76707', { depth: 0.34, mark: 'bars', bar: '#2b3a1a', spiny: true }) },
      largemouth: { name: 'Tench', look: look('#1f3d16', '#4f7a26', '#d8d39a', '#1f3d16', { depth: 0.32, eye: '#e03131', tail: 'fan' }) },
      pike: { name: 'Moat pike', look: look('#22381a', '#4f6b30', '#e8f0c8', '#7a3e1d', { depth: 0.18, mark: 'spots', snout: true }) },
      catfish: { name: 'Moat eel', look: look('#3d3a24', '#7a7248', '#e6dcae', '#5c5538', { depth: 0.14, shape: 'eel' }) },
    },
    baits: { worm: ['Bread', 'bread'], jig: ['Feather', 'feather'], spoon: ['Spinner', 'spinner'] },
  },
  'bg-sunset': {
    fish: {
      bluegill: { name: 'Sergeant major', look: look('#fab005', '#fff3bf', '#f8f9fa', '#fab005', { depth: 0.52, mark: 'bars', bar: '#1b1430' }) },
      smallmouth: { name: 'Snapper', look: look('#c92a2a', '#ff8787', '#ffe3e3', '#e03131', { depth: 0.38, spiny: true }) },
      largemouth: { name: 'Bonefish', look: look('#5c7080', '#dee2e6', '#ffffff', '#868e96', { depth: 0.26, mark: 'stripe', bar: '#adb5bd' }) },
      pike: { name: 'Barracuda', look: look('#495057', '#adb5bd', '#f8f9fa', '#343a40', { depth: 0.16, mark: 'bars', bar: '#5c6670', snout: true, fangs: true }) },
      catfish: { name: 'Grouper', look: look('#5c4a32', '#8d6e4a', '#d9c7a0', '#5c4a32', { depth: 0.38, mark: 'blotch', bar: '#4a3a26', tail: 'fan', mouth: 'big', spiny: true }) },
    },
    baits: { worm: ['Shrimp', 'shrimp'] },
  },
  'bg-ocean': {
    fish: {
      bluegill: { name: 'Blue tang', look: look('#1864ab', '#4dabf7', '#74c0fc', '#fab005', { depth: 0.52, mark: 'stripe', bar: '#1b3a6b' }) },
      smallmouth: { name: 'Parrotfish', look: look('#0ca678', '#63e6be', '#f783ac', '#f783ac', { depth: 0.4, mark: 'scales', tail: 'fan' }) },
      largemouth: { name: 'Angelfish', look: look('#1971c2', '#fcc419', '#fcc419', '#1971c2', { depth: 0.6, shape: 'angel', mark: 'bars', bar: '#f59f00' }) },
      pike: { name: 'Moray eel', look: look('#5c940d', '#82c91e', '#d8f5a2', '#5c940d', { depth: 0.15, shape: 'eel', mark: 'spots', spot: '#2b3a1a', fangs: true }) },
      catfish: { name: 'Nurse shark', look: look('#a07a3c', '#c9a35d', '#f0d9a0', '#a07a3c', { depth: 0.2, shape: 'shark', mark: 'whiskers' }) },
    },
    baits: { worm: ['Squid', 'squid'] },
  },
  'bg-space': {
    fish: {
      bluegill: { name: 'Glowgill', look: look('#37b24d', '#8ce99a', '#ebfbee', '#69db7c', { depth: 0.52, mark: 'glow' }) },
      smallmouth: { name: 'Zapper', look: look('#1864ab', '#74c0fc', '#e7f5ff', '#fab005', { depth: 0.34, mark: 'comet', spiny: true }) },
      largemouth: { name: 'Three-eyed bass', look: look('#862e9c', '#da77f2', '#f3d9fa', '#862e9c', { depth: 0.38, eyes3: true, mouth: 'big' }) },
      pike: { name: 'Laser pike', look: look('#c2255c', '#f783ac', '#fff0f6', '#ff6b6b', { depth: 0.18, mark: 'stripe', bar: '#fff0f6', snout: true }) },
      catfish: { name: 'Goo gulper', look: look('#5c5f8a', '#9a9fc4', '#b2f2bb', '#37b24d', { depth: 0.3, mark: 'whiskers', mouth: 'big', tail: 'fan' }) },
    },
    baits: { worm: ['Goo worm', 'goo'], jig: ['Robot jig', 'robot'], spoon: ['Satellite', 'satellite'] },
  },
  'bg-volcano': {
    fish: {
      bluegill: { name: 'Ember minnow', look: look('#c92a2a', '#ff922b', '#ffe066', '#ff6b1a', { depth: 0.48, mark: 'flame' }) },
      smallmouth: { name: 'Cinder bass', look: look('#343a40', '#868e96', '#ffa94d', '#e8590c', { depth: 0.34, mark: 'bars', bar: '#212529', eye: '#ff6b1a', spiny: true }) },
      largemouth: { name: 'Magma bass', look: look('#1a1210', '#e03131', '#ffd43b', '#ff6b1a', { depth: 0.36, mark: 'blotch', bar: '#1a1210', mouth: 'big', spiny: true }) },
      pike: { name: 'Obsidian pike', look: look('#1a1210', '#495057', '#ff6b1a', '#ff6b1a', { depth: 0.18, mark: 'spots', spot: '#ff922b', snout: true }) },
      catfish: { name: 'Rock catfish', look: look('#495057', '#6b5a52', '#ffa94d', '#343a40', { depth: 0.26, mark: 'whiskers', flat: true }) },
    },
    baits: { worm: ['Ember worm', 'ember'], jig: ['Obsidian', 'obsidian'], spoon: ['Gold spoon', 'gold'] },
  },
  'bg-rainforest': {
    fish: {
      bluegill: { name: 'Piranha', look: look('#495057', '#adb5bd', '#e03131', '#868e96', { depth: 0.52, eye: '#e03131', fangs: true, mark: 'glow', spot: '#dee2e6' }) },
      smallmouth: { name: 'Pacu', look: look('#343a40', '#868e96', '#ff922b', '#495057', { depth: 0.5 }) },
      largemouth: { name: 'Oscar', look: look('#3b2a1a', '#5c4630', '#ff922b', '#3b2a1a', { depth: 0.4, mark: 'blotch', bar: '#ff922b', tail: 'fan' }) },
      pike: { name: 'Vampire fish', look: look('#495057', '#ced4da', '#f8f9fa', '#868e96', { depth: 0.2, snout: true, fangs: 'long' }) },
      catfish: { name: 'Redtail catfish', look: look('#343a40', '#5c5f66', '#f8f9fa', '#e8590c', { depth: 0.26, mark: 'whiskers', flat: true }) },
    },
    baits: { worm: ['Grub', 'grub'], spoon: ['Spinner', 'spinner'] },
  },
  'bg-fjord': {
    fish: {
      bluegill: { name: 'Herring', look: look('#2a5a8a', '#c8d4dc', '#f8f9fa', '#868e96', { depth: 0.3, mark: 'scales' }) },
      smallmouth: { name: 'Dolly Varden', look: look('#4a6a52', '#8aa894', '#f6c9b4', '#e8590c', { depth: 0.3, mark: 'spots', spot: '#ff8fa3' }) },
      largemouth: { name: 'Sockeye salmon', look: look('#a61e2a', '#e03131', '#c92a2a', '#5c8a3a', { depth: 0.34, mouth: 'big' }) },
      pike: { name: 'Lingcod', look: look('#4a4030', '#8a7a50', '#e0d4a8', '#5c5030', { depth: 0.2, mark: 'blotch', bar: '#3a3020', snout: true, fangs: true, mouth: 'big' }) },
      catfish: { name: 'Halibut', look: look('#4a4a3a', '#7a7458', '#f0ead8', '#5c5540', { depth: 0.36, flat: true, mark: 'spots', spot: '#a8a080', tail: 'fan' }) },
    },
  },
  'bg-west': {
    fish: {
      bluegill: { name: 'Rainbow trout', look: look('#4a6a3a', '#c8d0b0', '#f8f4ec', '#8a8a5a', { depth: 0.28, mark: 'spots', spot: '#2a3020', stripe: '#f08ca0' }) },
      smallmouth: { name: 'Roundtail chub', look: look('#4a5a5a', '#a8b0a0', '#f0ece0', '#c86a3a', { depth: 0.3, mark: 'scales', tail: 'fan' }) },
      largemouth: { name: 'Cutthroat trout', look: look('#5a5a2a', '#c8b070', '#f4d8b8', '#e8590c', { depth: 0.3, mark: 'spots', spot: '#2a2418' }) },
      pike: { name: 'Longnose gar', look: look('#4a5030', '#8a9060', '#e8e4c8', '#5c6038', { depth: 0.14, mark: 'spots', spot: '#2e3220', snout: true, fangs: true }) },
      catfish: { name: 'Channel catfish', look: look('#4a5260', '#8a94a4', '#eef0f2', '#4a5260', { depth: 0.26, mark: 'whiskers', spot: '#2a3040' }) },
    },
    baits: { worm: ['Hopper', 'grub'], jig: ['Hair jig', 'feather'], spoon: ['Gold spoon', 'gold'] },
  },
  'bg-zion': {
    fish: {
      bluegill: { name: 'Virgin spinedace', look: look('#6a8478', '#d4dede', '#fbfaf4', '#e89a5a', { depth: 0.32, mark: 'glow', spot: '#8aa09a', spiny: true }) },
      smallmouth: { name: 'Virgin River chub', look: look('#46606a', '#a4b8b4', '#f2ece0', '#f08c3a', { depth: 0.29, mark: 'scales' }) },
      largemouth: { name: 'Bonneville cutthroat', look: look('#6a6a34', '#d8b878', '#f6d4b4', '#d8603a', { depth: 0.3, mark: 'spots', spot: '#2e2818', slash: '#e8402a' }) },
      pike: { name: 'Brown trout', look: look('#5a4022', '#c8923e', '#f8e4a8', '#a8642a', { depth: 0.22, mark: 'spots', spot: '#a82a20', mouth: 'big' }) },
      catfish: { name: 'Desert sucker', look: look('#5a5a34', '#a89a5e', '#f0dc9a', '#c07a3e', { depth: 0.24, mark: 'blotch', bar: '#6e6a40', flat: true }) },
    },
    baits: { worm: ['Trail mix', 'trailmix'], jig: ['Dry fly', 'dryfly'], spoon: ['Camp spoon', 'campspoon'] },
  },
  'bg-keys': {
    fish: {
      bluegill: { name: 'Yellowtail snapper', look: look('#5a86c4', '#f4dce4', '#fff8f4', '#ffd23a', { depth: 0.34, mark: 'stripe', bar: '#ffc81e' }) },
      smallmouth: { name: 'Hogfish', look: look('#a8443c', '#f0a088', '#fbe0d0', '#d8604a', { depth: 0.5, snout: true, spiny: true, eye: '#e03131', tail: 'fan' }) },
      largemouth: { name: 'Permit', look: look('#4a6a86', '#d8e4ea', '#fff2cc', '#3a4a60', { depth: 0.52 }) },
      pike: { name: 'Mahi-mahi', look: look('#1a8a9c', '#8cd83c', '#ffe14a', '#1c6ed4', { depth: 0.27, mark: 'spots', spot: '#1864ab', spiny: true }) },
      catfish: { name: 'Bonefish', look: look('#6a8478', '#dfe8e6', '#ffffff', '#8a9ca0', { depth: 0.24, snout: true }) },
    },
    baits: { worm: ['Shrimp', 'shrimp'], jig: ['Hair jig', 'feather'] },
  },
  'bg-pirate': {
    fish: {
      bluegill: { name: 'French grunt', look: look('#5a94c8', '#a4d0e8', '#f4f4ec', '#ffd23a', { depth: 0.42, mark: 'lines', bar: '#ffc21e' }) },
      smallmouth: { name: 'Squirrelfish', look: look('#c8302c', '#f0644a', '#ffd8cc', '#f07a5a', { depth: 0.36, mark: 'lines', bar: '#ffb4a0', bigeye: true, eye: '#ffe6d8', crestfin: true }) },
      largemouth: { name: 'Queen triggerfish', look: look('#3f7a6a', '#7cb46a', '#ffc24a', '#2f9ad8', { depth: 0.5, shape: 'trigger', mark: 'queen', bar: '#2464d8' }) },
      pike: { name: 'Wahoo', look: look('#1c3f74', '#7aa8d0', '#eef4f8', '#24508c', { depth: 0.16, snout: true, fangs: true, mark: 'tiger', bar: '#2f5cc0', spiny: true }) },
      catfish: { name: 'Gafftopsail catfish', look: look('#4a627c', '#9ab0c0', '#ffffff', '#6c849a', { depth: 0.24, mark: 'whiskers', sail: true }) },
    },
    baits: { worm: ['Biscuit', 'biscuit'], jig: ['Feather', 'plume'], spoon: ['Doubloon', 'doubloon'] },
  },
  'bg-rainbow': {
    fish: {
      bluegill: { name: 'Gummy fish', look: look('#f03e3e', '#ff8787', '#ffc9c9', '#f03e3e', { depth: 0.5 }) },
      smallmouth: { name: 'Sour fish', look: look('#37b24d', '#c0eb75', '#ffffff', '#fab005', { depth: 0.36, mark: 'sugar' }) },
      largemouth: { name: 'Taffy bass', look: look('#f783ac', '#fff0f6', '#d0ebff', '#f783ac', { depth: 0.38, mark: 'bars', bar: '#74c0fc' }) },
      pike: { name: 'Licorice pike', look: look('#343a40', '#e03131', '#c92a2a', '#343a40', { depth: 0.16, mark: 'bars', bar: '#343a40', snout: true }) },
      catfish: { name: 'Fudge catfish', look: look('#5c3a1e', '#8b5a2b', '#e9d2b4', '#5c3a1e', { depth: 0.26, mark: 'whiskers', flat: true }) },
    },
    baits: { worm: ['Gummy worm', 'gummy'], jig: ['Candy corn', 'corn'], spoon: ['Lollipop', 'lolly'] },
  },
  'bg-galaxy': {
    fish: {
      bluegill: { name: 'Starlet', look: look('#fab005', '#ffe066', '#fff9db', '#fcc419', { depth: 0.5, mark: 'comet' }) },
      smallmouth: { name: 'Nebula perch', look: look('#ae3ec9', '#e599f7', '#d0bfff', '#7950f2', { depth: 0.36, mark: 'comet', spiny: true }) },
      largemouth: { name: 'Planetfish', look: look('#e67700', '#ffc078', '#fff4e6', '#e67700', { depth: 0.48, mark: 'ring' }) },
      pike: { name: 'Meteor pike', look: look('#495057', '#868e96', '#ffa94d', '#ff6b1a', { depth: 0.18, mark: 'flame', snout: true }) },
      catfish: { name: 'Black hole catfish', look: look('#212529', '#343a40', '#5f3dc4', '#7950f2', { depth: 0.28, mark: 'whiskers', flat: true }) },
    },
    baits: { worm: ['Stardust', 'stardust'], jig: ['Moon jig', 'moonjig'], spoon: ['Star spoon', 'star'] },
  },
};
for (const [bg, skin] of Object.entries(SKINS)) Object.assign(SPOTS[bg], skin);

// ---------- December fish ----------
// One more fish in every lake, only in December (seasons.js inDecember): it swims like `as`,
// likes the baits as `like` says and turns up about as often as the map's rare fish. The fish
// book keeps it all year, marked December. Each is a pretend fish with a real cousin
// (fishfacts.js), drawn with its own mark (fishart.js December fish).
export const HOLIDAY_FISH = {
  'bg-meadow': { id: 'globe', name: 'Snow-globe fish', as: 'largemouth', look: { back: '#8ccaf5', side: '#d6ecfc', belly: '#c92a2a', fin: '#a5d8ff', mark: 'globe', depth: 0.56, tail: 'fan' }, like: { worm: 0.8, jig: 0.5, spoon: 0.4 }, odds: 6 },
  'bg-sunset': { id: 'cane', name: 'Candy-cane eel', as: 'catfish', look: { back: '#ffffff', side: '#f1f3f5', belly: '#dee2e6', fin: '#63e6be', mark: 'cane', shape: 'eel', depth: 0.16, lenK: 0.7 }, like: { worm: 0.9, jig: 0.4, spoon: 0.2 }, odds: 6 },
  'bg-ocean': { id: 'present', name: 'Present boxfish', as: 'largemouth', look: { back: '#e03131', side: '#e03131', belly: '#c92a2a', fin: '#40c057', mark: 'present', shape: 'box', depth: 0.6 }, like: { worm: 0.8, jig: 0.6, spoon: 0.3 }, odds: 6 },
  'bg-space': { id: 'lights', name: 'Fairy-light fish', as: 'pike', look: { back: '#303c8c', side: '#4659b0', belly: '#a3b4f0', fin: '#3f4fa6', mark: 'lights', depth: 0.22, snout: false, eye: '#fff3bf' }, like: { worm: 0.4, jig: 0.6, spoon: 0.9 }, odds: 6 },
  'bg-castle': { id: 'jester', name: 'Jester pike', as: 'pike', look: { back: '#2f9e44', side: '#e03131', belly: '#fcc419', fin: '#e03131', mark: 'jester', depth: 0.18, snout: true }, like: { worm: 0.2, jig: 0.8, spoon: 0.9 }, odds: 6 },
  'bg-volcano': { id: 'cocoa', name: 'Hot-cocoa carp', as: 'catfish', look: { back: '#4a2c17', side: '#7a4a28', belly: '#e9c8a0', fin: '#a0612f', mark: 'cocoa', depth: 0.36 }, like: { worm: 0.9, jig: 0.4, spoon: 0.2 }, odds: 6 },
  'bg-rainforest': { id: 'poinsettia', name: 'Poinsettia piranha', as: 'largemouth', look: { back: '#1e6b30', side: '#40c057', belly: '#e03131', fin: '#e03131', mark: 'poinsettia', depth: 0.52, fangs: true, eye: '#ffe3e3' }, like: { worm: 0.7, jig: 0.8, spoon: 0.5 }, odds: 6 },
  'bg-fjord': { id: 'aurora', name: 'Northern-lights char', as: 'largemouth', look: { back: '#1b2a4a', side: '#69db7c', belly: '#ff8787', fin: '#24365e', mark: 'aurora', depth: 0.3 }, like: { worm: 0.5, jig: 0.8, spoon: 0.8 }, odds: 6 },
  'bg-west': { id: 'lantern', name: 'Lantern trout', as: 'largemouth', look: { back: '#4a3a2a', side: '#c88a3a', belly: '#ffe8a8', fin: '#8a5a2a', mark: 'lights', depth: 0.3, eye: '#fff3bf' }, like: { worm: 0.6, jig: 0.8, spoon: 0.7 }, odds: 6 },
  'bg-zion': { id: 'choir', name: 'Goblin choir fish', as: 'largemouth', look: { back: '#ebd6b6', side: '#db8f68', belly: '#b05745', fin: '#94b45a', mark: 'choir', depth: 0.36 }, like: { worm: 0.8, jig: 0.6, spoon: 0.7 }, odds: 6 },
  'bg-keys': { id: 'parade', name: 'Boat-parade cowfish', as: 'largemouth', look: { back: '#0c6a78', side: '#16909a', belly: '#a8ece0', fin: '#ffc46a', mark: 'lights', shape: 'box', depth: 0.52, eye: '#fff3bf' }, like: { worm: 0.8, jig: 0.6, spoon: 0.5 }, odds: 6 },
  'bg-pirate': { id: 'coin', name: 'Chocolate-coin fish', as: 'largemouth', look: { back: '#e0a52c', side: '#fbd04e', belly: '#e0a52c', fin: '#b0741e', mark: 'coin', shape: 'puffer', depth: 0.74, eye: '#ffffff', lenK: 0.85 }, like: { worm: 0.8, jig: 0.5, spoon: 0.8 }, odds: 6 },
  'bg-rainbow': { id: 'mint', name: 'Peppermint puffer', as: 'largemouth', look: { back: '#f8f9fa', side: '#ffffff', belly: '#f1f3f5', fin: '#e03131', mark: 'mint', shape: 'puffer', depth: 0.7 }, like: { worm: 0.7, jig: 0.7, spoon: 0.7 }, odds: 6 },
  'bg-galaxy': { id: 'tree', name: 'Christmas-tree angelfish', as: 'largemouth', look: { back: '#2f9e44', side: '#2f9e44', belly: '#2b8a3e', fin: '#2f9e44', mark: 'tree', shape: 'angel', depth: 0.6 }, like: { worm: 0.5, jig: 0.8, spoon: 0.7 }, odds: 6 },
};
for (const [bg, fish] of Object.entries(HOLIDAY_FISH)) SPOTS[bg].holiday = fish;

// ---------- the deep water's giants ----------
// One giant in every lake, down where the lake bed drops away (DEEP_AT), so only the boat can
// reach it (Taylor, 2026-11-27). It swims like `as` but bigger and slower (DEEP_BASE), likes the
// baits as `like` says, and is `inches` long. The real lakes have real giants (fishfacts.js); the
// pretend lakes have pretend ones with a real cousin, like their other fish.
export const DEEP_FISH = {
  'bg-meadow': { id: 'sturgeon', name: 'Lake sturgeon', as: 'catfish', inches: [36, 80], look: { shape: 'shark', back: '#4a4a3a', side: '#7d7962', belly: '#e6dfc4', fin: '#5c5844', mark: 'scutes', barbels: true, depth: 0.17 }, like: { worm: 0.9, jig: 0.35, spoon: 0.15 } },
  'bg-castle': { id: 'wels', name: 'Wels catfish', as: 'catfish', inches: [40, 100], look: { back: '#2f3326', side: '#5c6448', belly: '#d9d4b8', fin: '#3a3f2e', mark: 'whiskers', flat: true, mouth: 'big', tail: 'fan', bar: '#252a1e', depth: 0.2 }, like: { worm: 0.9, jig: 0.5, spoon: 0.3 } },
  'bg-sunset': { id: 'tarpon', name: 'Tarpon', as: 'largemouth', inches: [40, 90], look: { back: '#2f5a6e', side: '#dfe6ea', belly: '#ffffff', fin: '#5c7a88', mark: 'bigscales', mouth: 'big', depth: 0.27 }, like: { worm: 0.4, jig: 0.85, spoon: 0.8 } },
  'bg-ocean': { id: 'hammerhead', name: 'Great hammerhead', as: 'pike', inches: [80, 200], look: { shape: 'shark', back: '#6c7a89', side: '#9aa8b5', belly: '#f1f3f5', fin: '#5c6a78', hammer: true, depth: 0.17 }, like: { worm: 0.85, jig: 0.6, spoon: 0.5 } },
  'bg-rainforest': { id: 'arapaima', name: 'Arapaima', as: 'largemouth', inches: [50, 120], look: { back: '#2f3a2a', side: '#5f6b48', belly: '#e9d8b0', fin: '#7a2a1a', mark: 'redscale', tail: 'fan', depth: 0.2 }, like: { worm: 0.6, jig: 0.85, spoon: 0.6 } },
  'bg-fjord': { id: 'greenland', name: 'Greenland shark', as: 'catfish', inches: [96, 200], look: { shape: 'shark', back: '#4a4842', side: '#6a665c', belly: '#a39d90', fin: '#3e3c36', mark: 'blotch', bar: '#3c3a34', eye: '#c5d8e0', depth: 0.2 }, like: { worm: 0.9, jig: 0.4, spoon: 0.3 } },
  'bg-west': { id: 'flathead', name: 'Flathead catfish', as: 'catfish', inches: [36, 61], look: { back: '#5a4a2a', side: '#9a8450', belly: '#efe4c0', fin: '#5a4a2a', mark: 'blotch', bar: '#3e321c', flat: true, mouth: 'big', depth: 0.24 }, like: { worm: 0.9, jig: 0.5, spoon: 0.2 } },
  'bg-zion': { id: 'razorback', name: 'Razorback sucker', as: 'largemouth', inches: [24, 36], look: { back: '#5a4a34', side: '#b08a4e', belly: '#f6dc8e', fin: '#c8783a', hump: true, flat: true, depth: 0.24 }, like: { worm: 0.9, jig: 0.5, spoon: 0.2 } },
  'bg-keys': { id: 'goliath', name: 'Goliath grouper', as: 'catfish', inches: [36, 98], look: { back: '#6a5234', side: '#a88a54', belly: '#e8d8a8', fin: '#5c4630', mark: 'blotch', bar: '#4a3824', tail: 'fan', mouth: 'big', spiny: true, depth: 0.36 }, like: { worm: 0.9, jig: 0.6, spoon: 0.3 } },
  'bg-pirate': { id: 'oarfish', name: 'Giant oarfish', as: 'pike', inches: [120, 300], look: { shape: 'eel', back: '#7c98b4', side: '#dce8f0', belly: '#ffffff', fin: '#e8382c', mark: 'crest', dash: '#3e5a80', patch: true, depth: 0.1, lenK: 1.25 }, like: { worm: 0.6, jig: 0.6, spoon: 0.85 } },
  'bg-space': { id: 'serpent', name: 'Goo serpent', as: 'pike', inches: [80, 300], look: { shape: 'eel', back: '#2b8a3e', side: '#8ce99a', belly: '#e6fcf5', fin: '#e03131', mark: 'crest', depth: 0.1, lenK: 1.25 }, like: { worm: 0.6, jig: 0.6, spoon: 0.85 } },
  'bg-volcano': { id: 'magma', name: 'Magma coelacanth', as: 'largemouth', inches: [48, 78], look: { back: '#1a1210', side: '#3d3330', belly: '#6b5a52', fin: '#3d3330', mark: 'spots', spot: '#ff922b', tail: 'fan', mouth: 'big', depth: 0.3 }, like: { worm: 0.5, jig: 0.85, spoon: 0.7 } },
  'bg-rainbow': { id: 'mallow', name: 'Marshmallow sunfish', as: 'largemouth', inches: [60, 120], look: { shape: 'angel', back: '#f7a8c8', side: '#fff0f6', belly: '#ffffff', fin: '#f783ac', mark: 'sprinkles', depth: 0.75, lenK: 0.5 }, like: { worm: 0.85, jig: 0.55, spoon: 0.5 } },
  'bg-galaxy': { id: 'constellation', name: 'Constellation shark', as: 'catfish', inches: [200, 480], look: { shape: 'shark', back: '#1b1f4b', side: '#3b2694', belly: '#d0bfff', fin: '#1b1f4b', mark: 'spots', spot: '#ffffff', mouth: 'big', depth: 0.2 }, like: { worm: 0.85, jig: 0.5, spoon: 0.65 } },
};
for (const [bg, fish] of Object.entries(DEEP_FISH)) SPOTS[bg].deep = fish;
// The cold lakes get a December look: snow on the banks and along the far shore, an ice rim at
// the shore's edge, ice floes for lily pads, and snow falling (the warm, sea and pretend lakes don't).
for (const bg of ['bg-meadow', 'bg-castle', 'bg-fjord']) SPOTS[bg].cold = true;

export const spotFor = (bg) => SPOTS[bg] || SPOTS['bg-meadow'];

/** How a kind swims, bites and fights on this map: its SPECIES, or for the deep water's giant, much bigger (DEEP_BASE). */
export function baseFor(map, kind) {
  const sp = spotFor(map);
  if (kind === 'deep') return { ...SPECIES[sp.deep.as], ...DEEP_BASE, inches: sp.deep.inches };
  return SPECIES[kind === 'special' ? sp.special.as : kind === 'holiday' ? sp.holiday.as : kind];
}

/** A kind's name and look on this map (kind: a SPECIES id, 'special', 'holiday' or 'deep'). */
export function lookFor(map, kind) {
  const sp = spotFor(map);
  if (kind === 'deep') {
    const dp = sp.deep;
    return { name: dp.name, look: { ...SPECIES[dp.as], mark: undefined, bar: undefined, eye: undefined, flap: false, spiny: false, mouth: undefined, snout: false, flat: false, ...dp.look } };
  }
  if (kind === 'holiday') {
    const hol = sp.holiday;
    return { name: hol.name, look: { ...SPECIES[hol.as], mark: undefined, bar: undefined, eye: undefined, flap: false, spiny: false, mouth: undefined, snout: false, flat: false, ...hol.look } };
  }
  if (kind === 'special') {
    const base = SPECIES[sp.special.as];
    return { name: sp.special.name, look: { ...base, mark: undefined, bar: undefined, flap: false, spiny: false, ...sp.special.look, snout: sp.special.look.snout ?? base.snout, flat: false } };
  }
  const s = sp.fish?.[kind];
  if (!s) return { name: SPECIES[kind].name, look: SPECIES[kind] };
  return { name: s.name, look: { ...SPECIES[kind], mark: undefined, bar: undefined, eye: undefined, flap: false, spiny: false, mouth: undefined, snout: false, flat: false, ...s.look } };
}

/** Each bait's name on this map. */
export function baitNames(map) {
  const b = spotFor(map).baits || {};
  return Object.fromEntries(BAITS.map((k) => [k, b[k]?.[0] || BAIT[k].name]));
}

/** A bait's picture on this map, Z fine pixels for each game pixel. */
export function baitPic(map, bait, Z = 1) { return baitArt(spotFor(map).baits?.[bait]?.[1] || bait, Z); }


// ---------- the fishing boat ----------
/**
 * A wooden rowboat, side on, in fine pixels: P(color, x, y, w, h). x0, top: its left end and
 * rim; len: its length. part 'back' is the far rim and the dark inside, 'front' the hull and
 * an oar, 'all' both (the shop picture). t: time, for ripples at the waterline. stroke: while
 * rowing, how far through its strokes the oar is (in turns); null, it rests.
 */
export function paintBoat(P, x0, top, len, Z, part = 'all', t = 0, stroke = null) {
  const depth = 9 * Z; // rim to keel
  const plank = ['#a0612f', '#8b5a2b', '#6e4520'];
  // how far in the hull curves at each row below the rim (bow on the right rises more)
  const inL = (j) => Math.round(((j / depth) ** 1.6) * 7 * Z);
  const inR = (j) => Math.round(((j / depth) ** 1.3) * 10 * Z);
  if (part === 'back' || part === 'all') {
    // the far rim and the inside of the boat, seen over the near rim
    P(INK, x0 + Z, top - 2 * Z - 1, len - 2 * Z, 2 * Z + 2);
    P('#5c3a1e', x0 + 2 * Z, top - 2 * Z, len - 4 * Z, 2 * Z);
    P('#c98a4b', x0 + 2 * Z, top - 2 * Z, len - 4 * Z, 1);
    // the bow post
    P(INK, x0 + len - 2 * Z - 1, top - 4 * Z - 1, 2 * Z + 2, 4 * Z + 1); P('#8b5a2b', x0 + len - 2 * Z, top - 4 * Z, 2 * Z, 4 * Z);
  }
  if (part === 'front' || part === 'all') {
    for (let j = 0; j <= depth; j += 1) {
      const a = x0 + inL(j); const b = x0 + len - inR(j);
      P(INK, a - 1, top + j, b - a + 2, 1);
      if (j === 0 || j === depth) continue;
      const band = Math.floor((j - 1) / (3 * Z));
      let col = plank[Math.min(2, band)];
      if ((j - 1) % (3 * Z) === 0) col = '#c98a4b'; // the light top edge of each plank
      P(col, a, top + j, b - a, 1);
    }
    P(INK, x0 - 1, top - 1, len + 2, 1);
    P('#e9b872', x0, top, len, Z); // the rim
    // rivets, and the boat's name stripe
    for (let i = x0 + 4 * Z; i < x0 + len - 6 * Z; i += 6 * Z) P('#5c3a1e', i, top + 2 * Z, Z, Z);
    P('#e03131', x0 + 9 * Z, top + 5 * Z, len - 22 * Z, Z);
    // an oar in its lock, blade in the water. Rowing, it sweeps through the water, then lifts out
    // and swings back, dripping
    const ox = x0 + Math.round(len * 0.42);
    const ph = stroke == null ? null : (stroke % 1) * Math.PI * 2;
    const lean = ph == null ? 0.55 : 0.55 + 0.42 * Math.sin(ph);
    const lift = ph == null ? 0 : Math.round(Math.max(0, -Math.cos(ph)) * 4 * Z);
    const n = 12 * Z;
    for (let k = 0; k < n; k += 1) P(k < 2 ? INK : '#c98a4b', ox - Math.round(k * lean), top - 2 * Z + k - Math.round((lift * k) / n), Z, 1);
    const bx = ox - Math.round(n * lean) - Math.round(1.4 * Z); const by = top + 8 * Z - lift;
    P(INK, bx - 1, by, 4 * Z + 2, 3 * Z); P('#e9b872', bx, by + 1, 4 * Z, 3 * Z - 2);
    if (lift > Z) for (let d = 0; d < 3; d += 1) P('rgba(255,255,255,0.85)', bx + d * 2 * Z, by + 3 * Z + ((Math.round(t * 20) + d * 3) % (2 * Z + 3)), 1, Z);
    // ripples where it sits in the water
    const wl = top + 5 * Z;
    const s = Math.round(Math.sin(t * 2) * Z);
    P('rgba(255,255,255,0.8)', x0 - 4 * Z + s, wl, 3 * Z, 1); P('rgba(255,255,255,0.8)', x0 + len + Z - s, wl, 3 * Z, 1);
  }
}

let boatPic = null;
/** A picture of the boat for the shop (a data URL). */
export function boatThumb() {
  if (boatPic) return boatPic;
  const Z = 2; const c = canvas(64 * Z, 34 * Z); const x = c.getContext('2d');
  const P = (col, a, b, w = 1, h = 1) => { x.fillStyle = col; x.fillRect(a, b, w, h); };
  // a bit of lake under it
  P('#4dabf7', 0, 21 * Z, 64 * Z, 13 * Z); P('#a5d8ff', 0, 21 * Z, 64 * Z, Z);
  for (let i = 0; i < 64 * Z; i += 9 * Z) P('#ffffff', i, 21 * Z - 1, 4 * Z, 1);
  paintBoat(P, 7 * Z, 16 * Z, 50 * Z, Z, 'all');
  boatPic = c.toDataURL ? c.toDataURL() : '';
  return boatPic;
}

// ---------- the game ----------
export class Fishing {
  /**
   * opts: { W, H, kid, visitor, best, seed, map: Places background id, day: date string,
   *   onCatch({ kind, size, points, map }): the kid landed a fish (size in inches); answers
   *   'first' (a new fish for the kid's fish book), 'record' (bigger than the old record) or null }
   */
  constructor(opts) {
    this.kind = 'fishing';
    this.onCatch = opts.onCatch || null;
    this.records = 0; // new fish-book records this session
    this.Z = 2; // the lake and fish are drawn with Z fine pixels for each game pixel
    this.map = opts.map;
    this.W = opts.W; this.H = opts.H;
    this.r = rng(opts.seed || 1);
    this.spot = spotFor(opts.map);
    this.today = baitToday(opts.day || 'today');
    if (this.spot.special) for (const b of BAITS) this.today[b][this.spot.special.id] = this.spot.special.like[b];
    // December: the lake's December fish swims here too
    this.december = Boolean(this.spot.holiday) && inDecember(opts.day);
    this.snowy = this.december && Boolean(this.spot.cold);
    if (this.spot.holiday) for (const b of BAITS) this.today[b][this.spot.holiday.id] = this.spot.holiday.like[b];
    if (this.spot.deep) for (const b of BAITS) this.today[b][this.spot.deep.id] = this.spot.deep.like[b];
    this.t = 0; this.pops = []; this.best = opts.best || 0;
    this.points = { kid: 0, vis: 0 }; this.newBest = false;
    this.holdAnywhere = true; this.locked = false;
    this.rodTier = clamp(opts.kid.gear?.rod || 1, 1, 3); this.visTier = clamp(opts.visitor.gear?.rod || 1, 1, 3);
    // The kid's rod zooms the view out: the lake (the world, in game pixels) is bigger than
    // the screen (vW x vH), and drawn smaller. The boat rows out from the shore: the lake runs on
    // past what the shore sees (D) to the deep water, and the view moves along with the boat
    // (camX), from just off the shore (camMin) out over the deep water (camMax).
    this.vW = opts.W; this.vH = opts.H;
    this.zoom = ROD_ZOOM[this.rodTier - 1];
    this.boat = Boolean(opts.kid.gear?.boat);
    const W0 = Math.round(this.vW * this.zoom);
    this.H = Math.round(this.vH * this.zoom);
    this.surface = Math.round(this.H * 0.36);
    this.bankX = Math.max(46, Math.round(W0 * 0.21));
    // how far out is "far": the lake a regular rod sees from the shore
    this.lakeRef = this.vW - Math.max(46, Math.round(this.vW * 0.21));
    const D = W0 - this.bankX; this.D = D;
    this.camMin = this.boat ? 46 : 0; // the boat's stern just clear of the bank
    this.camMax = this.boat ? Math.round(D * BOAT_MAX) : 0;
    this.camX = this.boat ? Math.round(D * BOAT_OUT) : 0;
    this.boatV = 0; this.row = 0; this.stroke = 0;
    this.W = W0 + this.camMax;
    this.fieldW = W0; this.fieldH = this.H; // the part of the lake on screen
    // where the lake bed drops away into the deep water (only out where the boat goes)
    this.deepX = this.boat ? Math.round(this.bankX + D * DEEP_AT) : Infinity;
    // the lake bed slopes up to the shore under the buddies, then runs along the bottom
    this.slopeRun = Math.round((W0 - this.bankX) * 0.34);
    const deepest = this.H - 9 - this.surface;
    this.slopeK = deepest / this.slopeRun; // pixels down for each pixel out
    const floor = (x) => Math.round(this.H - 9 + 1.6 * Math.sin(x / 13) + Math.sin(x / 5.3));
    // past deepX it curves down, off the bottom of the screen
    const drop = (x) => (x <= this.deepX ? 0 : Math.round(12 * ((x - this.deepX) / 14) ** 2));
    this.bedAt = (x) => (x <= this.bankX ? this.surface + 2 : Math.min(floor(x), Math.round(this.surface + 2 + (x - this.bankX) * this.slopeK)) + drop(x));
    // the lowest a bait or a fish goes: the lake bed, or just above the bottom of the screen over the deep water
    this.bottomAt = (x) => Math.min(this.bedAt(x), this.H - 5);
    // the slope: nothing at depth y goes left of this
    this.shoreX = (y) => this.bankX + Math.max(0, y - this.surface - 2) / this.slopeK;
    this.leftLimit = this.bankX + this.slopeRun * 0.55;
    // a bigger lake holds more fish (a regular rod from the shore: 1)
    this.room = (this.W - this.leftLimit) / Math.max(1, this.lakeRef * 0.8);
    const rod = (b) => ({ ...b, outfit: { ...(b?.outfit || {}), music: undefined, sport: `sport-rod-${['regular', 'good', 'super'][Math.max(0, Math.min(2, (opts.kid.gear?.rod || 1) - 1))]}` } });
    const feet = this.boat ? this.surface - 6 : this.surface - 3;
    this.kid = new Player(rod(opts.kid.buddy), opts.kid.name, 11, this.homeX - 13, feet);
    this.vis = new Player(rod(opts.visitor.buddy), opts.visitor.name, 23, this.homeX - 32, feet);
    for (const p of [this.kid, this.vis]) { p.face = 1; p.brain.set(HAPPY); }
    this.lines = { kid: this.newLine(this.kid), vis: this.newLine(this.vis) };
    this.bait = 'worm';
    this.lines.vis.bait = 'jig';
    this.ai = { next: 1.5 };
    this.placeCover();
    this.field = this.paint();
    this.baitPics = Object.fromEntries(BAITS.map((b) => [b, baitPic(this.map, b, this.Z)]));
    this.baitName = baitNames(this.map);
    this.fish = []; this.schools = [];
    this.nextSpawn = 0;
    this.button = { x: this.vW - 15, y: this.vH - 15, r: 12 }; // on the screen, not in the lake
    this.left = GAME_SECONDS;
    this.phase = 'ready';
    this.catches = [];
    this.seedFish();
    this.deepAt = this.rollDeep();
    // the lake's event (mapplay.js): once or twice a game, said a few seconds ahead
    this.ev = twistFor(FISHING_EVENTS, this.map);
    this.resetEvent();
  }

  /** Where the buddies fish from: the shore's edge, or the boat (it moves as the kid rows). */
  get homeX() { return this.bankX + this.camX; }

  /** How far past the buddies a cast can go: to the far side of the view. */
  get reach() { return this.fieldW - this.bankX - 14; }

  /** When (seconds of play) the deep water's giant swims in this game, or null (not this game, or no boat). */
  rollDeep() {
    if (!this.boat || !this.spot.deep || this.r() >= deepChance(this.rodTier)) return null;
    return DEEP_WHEN[0] + this.r() * (DEEP_WHEN[1] - DEEP_WHEN[0]);
  }

  // ---------- the lake's event ----------
  resetEvent() { this.event = null; this.evAt = EVENT.first[0] + this.r() * (EVENT.first[1] - EVENT.first[0]); }

  /** Seconds of play so far. */
  get played() { return GAME_SECONDS - this.left; }

  /** The event is on (not just being said). */
  get eventOn() { return Boolean(this.event) && this.t >= this.event.on && this.t < this.event.off; }

  /** Starts, runs and ends the lake's event. */
  stepEvent(dt) {
    const ev = this.ev;
    if (!this.event && this.played >= this.evAt && this.left > EVENT.warn + 6) {
      const reach = this.reach;
      const x = this.homeX + 14 + reach * (ev.kind === 'tide' ? 0.22 : ev.drift < 0 ? 0.8 : ev.drift > 0 ? 0.3 : 0.35 + this.r() * 0.45);
      const y = ev.kind === 'rise' || ev.look === 'fruit' || ev.look === 'raft' || ev.look === 'sprinkles' || ev.look === 'rings' || ev.look === 'bread' ? this.surface + 8 : ev.look === 'chest' ? this.bottomAt(x) - 9 : this.surface + (this.H - this.surface) * 0.45;
      this.event = { on: this.t + EVENT.warn, off: this.t + EVENT.warn + EVENT.last, x, y, r: ev.wide ? 70 : 34, spawned: false };
      this.pop(ev.warn, this.camX + this.fieldW / 2, this.surface - 14, '#ffd43b', true);
    }
    const e = this.event; if (!e) return;
    if (this.eventOn) {
      if (ev.drift) e.x = clamp(e.x + ev.drift * dt, this.leftLimit + 10, this.W - 12);
      if (!e.spawned) {
        e.spawned = true;
        this.pop(ev.tip, this.camX + this.fieldW / 2, this.surface - 14, '#ffffff', true);
        if (ev.look === 'star' || ev.look === 'bread') this.splash(e.x);
        // a salmon run: a few of the map's own fish swim through; the tide brings fish in close;
        // a rumble or a shooting star brings out the map's rare fish
        if (ev.kind === 'burst') for (let i = 0; i < 3; i += 1) this.arrivals.push([this.t + i * 0.8, i === 0 && this.spot.special ? 'special' : this.pickKind()]);
        if (ev.kind === 'tide') for (let i = 0; i < 3; i += 1) this.arrivals.push([this.t + i * 0.6, this.pickKind()]);
        if (ev.kind === 'special' && this.spot.special) this.arrivals.push([this.t + 0.5, 'special']);
        this.arrivals.sort((a, b) => a[0] - b[0]);
      }
    }
    if (this.t >= e.off) { this.event = null; this.evAt = this.played + EVENT.gap[0] + this.r() * (EVENT.gap[1] - EVENT.gap[0]); }
  }

  /** The hot spot fish swim to while the event is on, or null. */
  hotSpot() { return this.eventOn && this.ev.kind !== 'burst' ? this.event : null; }

  /** How much likelier fish take the bait at x, y (inside the hot spot). */
  biteBoost(x, y) { const h = this.hotSpot(); return h && Math.hypot(x - h.x, (y - h.y) * 1.4) < h.r ? EVENT.bite : 1; }

  /** The event on the lake: rings, bread, the turtle, goo bubbles, fruit, sprinkles, the star, pies, the pirates' chest. */
  drawEvent(ctx) {
    const e = this.event; if (!e) return;
    const Z = this.Z; const look = this.ev.look; const on = this.eventOn; const S = this.surface;
    const P = (col, a, b, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(a, b, w, h); };
    const t = this.t;
    if (!on) {
      // the warning: a little sign of what is coming
      if (look === 'geyser') { // the river bubbles and steams where the geyser will blow
        for (let i = 0; i < 5; i += 1) { const ph = (t * 1.3 + i * 0.21) % 1; P('#ffffff', e.x - 6 + ((i * 5) % 13), S - Math.round(ph * 2), 1, 1 / Z); P('rgba(255,255,255,0.4)', e.x - 4 + i * 2, S - 3 - ph * 8, 2, 2); }
        return;
      }
      if (look === 'chest') { this.drawChest(ctx, e, t - e.on); return; }
      if (look === 'shake' || this.ev.kind === 'burst' || this.ev.kind === 'tide') return;
      if (Math.floor(t * 4) % 2) P('#ffd43b', e.x - 0.5, S - 8, 1, 3);
      return;
    }
    const k = (t - e.on) / (e.off - e.on);
    // the hot spot: a shimmer where the fish gather, and a bouncing arrow over it (cast here!)
    if (this.hotSpot()) {
      const n = 40; const pulse = 0.35 + 0.2 * Math.sin(t * 4);
      for (let a = 0; a < n; a += 1) if (a % 2) P(`rgba(255,243,191,${pulse})`, e.x + Math.cos(a / n * 6.283) * e.r * 0.7, e.y + Math.sin(a / n * 6.283) * Math.min(e.r * 0.35, 12), 1, 1);
      const ay = S - 14 - Math.round(Math.abs(Math.sin(t * 5)) * 4); const ax = Math.round(e.x);
      P('#1b1430', ax - 4, ay - 1, 9, 5); P('#1b1430', ax - 2, ay - 6, 5, 6);
      P('#ffd43b', ax - 1, ay - 5, 3, 5); P('#ffd43b', ax - 3, ay, 7, 1); P('#ffd43b', ax - 2, ay + 1, 5, 1); P('#ffd43b', ax - 1, ay + 2, 3, 1); P('#ffd43b', ax, ay + 3, 1, 1);
    }
    if (this.ev.kind === 'tide') {
      // the tide: the water rises up the shore, with foam rolling in along the top
      const up = Math.round(Math.min(1, (t - e.on) / 1.5, (e.off - t) / 1.5) * 8);
      // it lies against the bank level with its top, and stands higher further out
      const x0 = this.bankX; const x1 = this.W; const hAt = (x) => Math.min(up, 3 + Math.floor((x - x0) / 5));
      const water = shade(this.spot.water[0], 0.1);
      for (let x = Math.max(x0, Math.floor(this.camX)); x < Math.min(x1, this.camX + this.fieldW + 1); x += 1) {
        P(water, x, S - hAt(x), 1, hAt(x) + 1 / Z);
        if ((x + Math.floor(t * 12)) % 6 < 4) P('#ffffff', x, S - hAt(x) - (x > x0 && Math.sin(x * 0.4 + t * 5) > 0.3 ? 1 : 0), 1, 1);
      }
    }
    if (look === 'geyser') {
      // the geyser: a column of hot water shoots up out of the river, spray falling all round
      // it, then it sinks back to a steaming bubble
      const d = t - e.on; const up = Math.min(1, d / 0.35) * Math.max(0, Math.min(1, (4 - d) / 1.5));
      const hgt = Math.round(up * 46 + Math.sin(t * 9) * 2 * up); const x0 = Math.round(e.x);
      for (let j = 0; j < hgt; j += 1) {
        const w = 2 + Math.round((j / Math.max(1, hgt)) * 3) + (Math.sin(j * 0.7 + t * 14) > 0.6 ? 1 : 0);
        P('rgba(27,20,48,0.35)', x0 - w - 1, S - j, w * 2 + 3, 1);
        P(j % 5 < 2 ? '#e7f5ff' : '#a5d8ff', x0 - w, S - j, w * 2 + 1, 1);
        P('#ffffff', x0 - w + 1, S - j, 1, 1);
      }
      // spray: drops arcing out from the top and falling back into the river
      for (let i = 0; i < 16 && hgt > 6; i += 1) {
        const ph = (t * 1.1 + i / 16) % 1; const side = i % 2 ? 1 : -1; const sp = 6 + (i % 5) * 3;
        const dx = side * sp * ph * 1.6; const dy = -hgt + ph * ph * (hgt + 4) - ph * 8;
        if (S + dy < S + 1) P(i % 3 ? '#ffffff' : '#d0ebff', x0 + dx, S + dy, 1, 1);
      }
      // a cloud of steam over it, drifting off
      for (let i = 0; i < 6; i += 1) {
        const ph = (t * 0.25 + i / 6) % 1; const rr = 3 + ph * 7; const cx = x0 + ph * 14 + Math.sin(i * 2) * 4; const cy = S - hgt - 2 - ph * 16;
        ctx.fillStyle = `rgba(255,255,255,${0.55 * (1 - ph) * Math.max(0.3, up)})`;
        for (let j = -rr; j <= rr; j += 1) { const half = Math.sqrt(Math.max(0, rr * rr - j * j)); ctx.fillRect(Math.round(cx - half), Math.round(cy + j * 0.6), Math.round(half * 2), 1); }
      }
      // rings spreading on the water round its foot
      for (let k = 0; k < 2; k += 1) { const rad = 3 + ((t * 10 + k * 7) % 14); for (let a = 0; a < 28; a += 1) if (a % 3) P('rgba(255,255,255,0.7)', x0 + Math.cos(a / 28 * 6.283) * rad, S + 1 + Math.sin(a / 28 * 6.283) * rad * 0.25, 1, 1 / Z); }
    }
    if (look === 'shake') {
      // the rumble: the sky flashes red and glowing rocks splash into the lake
      if (t - e.on < 2.5 && Math.floor(t * 6) % 2) P('rgba(255,107,26,0.18)', 0, 0, this.W, this.H);
      for (let i = 0; i < 6; i += 1) {
        const ph = (t * 0.6 + i * 0.17) % 1; const rx = this.homeX + 30 + ((i * 97) % Math.max(40, this.reach - 36));
        const ry = S - 40 + ph * 40;
        if (ry < S) { P('#1b1430', rx - 1, ry - 1, 4, 4); P(i % 2 ? '#ff6b1a' : '#ffd43b', rx, ry, 2, 2); P('rgba(173,181,189,0.7)', rx + 1, ry - 4, 1, 2); }
        else P('#ffffff', rx - 2, S, 6, 1 / Z);
      }
    }
    if (look === 'rings' || look === 'sprinkles' || look === 'goo') {
      for (let i = 0; i < (look === 'sprinkles' ? 24 : 6); i += 1) {
        const ph = (t * 0.7 + i * 0.37) % 1; const ox = Math.sin(i * 12.9) * e.r * 0.8;
        if (look === 'rings') {
          const rad = 1 + ph * 8;
          for (let a = 0; a < 24; a += 1) P(`rgba(255,255,255,${1 - ph * 0.6})`, e.x + ox + Math.cos(a / 24 * 6.283) * rad, S + 1 + Math.sin(a / 24 * 6.283) * rad * 0.3, 1, 1);
          // a mayfly flutters above
          const mx = e.x + ox + Math.sin(t * 3 + i) * 3; const my = S - 4 - ph * 8;
          P('#1b1430', mx - 1, my, 2, 1); P('#fff3bf', mx - 1, my - 1, 1, 1); P('#fff3bf', mx + 1, my - 1, 1, 1);
        } else if (look === 'sprinkles') { const sy = S - 12 + ph * 16; P(['#ff6b6b', '#ffd43b', '#4dabf7', '#69db7c', '#b197fc'][i % 5], e.x + ox, sy, 1, 2); if (sy > S) P('#ffffff', e.x + ox - 1, S, 3, 1 / Z); }
        else {
          // round goo bubbles rising, and a goo spout at the top
          const by = S + 34 - ph * 34; const gx = e.x + ox * 0.5;
          P('#1b1430', gx - 1, by - 2, 4, 6); P('#1b1430', gx - 2, by - 1, 6, 4); P('#8ce99a', gx - 1, by - 1, 4, 4); P('#ffffff', gx - 1, by - 1, 1, 1);
          if (i === 0) { const sh = 4 + Math.round(Math.abs(Math.sin(t * 3)) * 6); P('#1b1430', e.x - 2, S - sh - 1, 5, sh + 1); P('#69db7c', e.x - 1, S - sh, 3, sh); P('#b2f2bb', e.x - 3, S - sh - 2, 2, 2); P('#b2f2bb', e.x + 2, S - sh - 1, 2, 2); }
        }
      }
    } else if (look === 'bread') {
      for (let i = 0; i < 9; i += 1) { const bx = e.x - 12 + i * 3 + Math.sin(t + i) * 1; const by = S + 1 + (i % 3) * 2 + k * 10; P('#1b1430', bx - 1, by - 1, 4, 3); P(i % 2 ? '#e9b96e' : '#c98a4b', bx, by, 2, 1); }
    } else if (look === 'pies') {
      // key lime pies tumble off the bridge's truck, splash in and bob there, a slice missing from some
      const pic = piePic(); const w = pic.width / Z; const h = pic.height / Z;
      for (let i = 0; i < 4; i += 1) {
        const d = t - e.on - i * 0.7; if (d < 0) continue;
        const px = e.x + (i - 1.5) * 15 + Math.sin(i * 5) * 3; const fall = 0.8;
        if (d < fall) { // coming down, turning over
          const y = S - 1 - (1 - (d / fall) ** 2) * (S + 8);
          ctx.save(); ctx.translate(Math.round(px * Z) / Z, Math.round(y * Z) / Z); ctx.rotate(Math.round(d * 8) * (Math.PI / 4)); ctx.drawImage(pic, -w / 2, -h / 2, w, h); ctx.restore();
          continue;
        }
        const u = d - fall;
        const bob = Math.round((Math.sin(t * 3 + i * 1.7) * 0.6 + (u < 0.3 ? 2 : 0)) * Z) / Z;
        ctx.drawImage(pic, Math.round((px - w / 2) * Z) / Z, Math.round((S - h * 0.62 + bob) * Z) / Z, w, h);
        for (const q of [0, 1]) { const rr = w / 2 + 1 + ((t * 5 + q * 4 + i) % 8); P('rgba(255,255,255,0.75)', px - rr, S + 1, 2, 1 / Z); P('rgba(255,255,255,0.75)', px + rr - 2, S + 1, 2, 1 / Z); }
        if (u < 0.7) for (let k2 = 0; k2 < 10; k2 += 1) { const a = (k2 - 4.5) * 0.3; const y = S - 26 * u * Math.cos(a) + 40 * u * u; if (y < S) P(k2 % 3 ? '#ffffff' : '#c8f060', px + Math.sin(a) * 26 * u, y, 1, 1); }
        // crumbs sinking under it
        for (let k2 = 0; k2 < 3; k2 += 1) { const ph = (t * 0.35 + k2 / 3 + i * 0.2) % 1; P(k2 % 2 ? '#e8b45a' : '#fff6d8', px - 4 + k2 * 4 + Math.sin(t * 2 + k2) * 1, S + 3 + ph * 16, 1, 1); }
      }
    } else if (look === 'fruit') {
      // a little raft of leaves piled with fruit
      const bob = Math.sin(t * 3) > 0 ? 0 : 1; const fx = Math.round(e.x); const fy = S - 1 + bob;
      P('#1b1430', fx - 11, fy - 1, 22, 4); P('#2f9e44', fx - 10, fy, 20, 2); P('#8ce99a', fx - 9, fy, 6, 1);
      for (const [dx, c] of [[-8, '#ff6b6b'], [-3, '#ffd43b'], [2, '#ff922b'], [6, '#e64980']]) { P('#1b1430', fx + dx - 1, fy - 5, 5, 5); P(c, fx + dx, fy - 4, 3, 3); P('#ffffff', fx + dx, fy - 4, 1, 1); }
    } else if (look === 'raft') {
      // Zion Canyon: three ducks on their blue raft, paddling, and its long shade in the water under it
      const bob = Math.sin(t * 2.6) > 0 ? 0 : 1; const rx = Math.round(e.x); const ry = S - 1 + bob; const dip = Math.floor(t * 3) % 2;
      for (let j = 0; j < 16; j += 1) P(`rgba(18,40,66,${0.34 * (1 - j / 17)})`, rx - 13 - Math.round(j * 0.35), S + 2 + j, 27, 1);
      for (const [dx, hat] of [[-8, '#e8503a'], [0, '#37b24d'], [8, '#4dabf7']]) {
        const y = ry - 13 - ((dx + 8) / 8 === Math.floor(t * 2) % 3 ? 1 : 0); const pal = { k: '#1b1430', h: hat, y: '#ffe066', w: '#fff3bf', d: '#f0b429', o: '#ff922b' };
        ['..kkk...', '.khhhk..', 'khhhhhk.', 'kwyyyyk.', 'kwyykyok', 'kyyyyook', 'kyyyydk.', '.kyydk..', '.kyydk..'].forEach((row, j) => { for (let i = 0; i < 8; i += 1) if (pal[row[i]]) P(pal[row[i]], rx + dx - 4 + i, y + j); });
      }
      P('#1b1430', rx - 15, ry - 5, 31, 7); P('#1c4f9c', rx - 14, ry - 4, 29, 5); P('#4d8fe0', rx - 14, ry - 4, 29, 2); P('#a5d0ff', rx - 12, ry - 4, 24, 1 / Z);
      P('#ffd43b', rx - 6, ry - 4, 2, 5); P('#ffd43b', rx + 5, ry - 4, 2, 5);
      for (const s of [-1, 1]) { const px = rx + s * 12; for (let j = 0; j < 9; j += 1) P(j > 5 ? '#e8503a' : '#8a5a34', px + s * Math.round(j * 0.5) + (dip ? s : 0), ry - 6 + j, 1, 1); if (dip) P('#ffffff', px + s * 5, S, 3, 1); }
      for (let i = 0; i < 6; i += 1) P('#e7f5ff', rx - 18 - ((t * 9 + i * 4) % 14), S + (i % 2), 3, 1 / Z);
    } else if (look === 'chest') {
      this.drawChest(ctx, e, t - e.on);
    } else if (look === 'turtle') {
      // a sea turtle seen from above: a big domed shell with plates, four flippers, a head
      const tx = Math.round(e.x); const ty = Math.round(e.y); const fl = Math.sin(t * 4) > 0 ? 2 : 0;
      for (const [dx, dy, w, h] of [[-8, -6 - fl, 5, 3], [4, -6 - fl, 5, 3], [-7, 5 + fl, 4, 2], [4, 5 + fl, 4, 2]]) { P('#1b1430', tx + dx - 1, ty + dy - 1, w + 2, h + 2); P('#d8c88a', tx + dx, ty + dy, w, h); }
      P('#1b1430', tx - 16, ty - 3, 6, 6); P('#d8c88a', tx - 15, ty - 2, 4, 4); P('#1b1430', tx - 15, ty - 1, 1, 1);
      P('#1b1430', tx - 11, ty - 6, 20, 12); P('#1b1430', tx - 9, ty - 7, 16, 14);
      P('#8a6a2a', tx - 10, ty - 5, 18, 10); P('#8a6a2a', tx - 8, ty - 6, 14, 12);
      for (const [dx, dy] of [[-7, -4], [-2, -5], [3, -4], [-7, 1], [-2, 2], [3, 1]]) P('#c9a24a', tx + dx, ty + dy, 4, 3);
      P('#5c3a1e', tx - 3, ty - 1, 2, 2);
    } else if (look === 'star') {
      // the star streaks down the sky into the lake, then sparkles where it fell
      const d = t - e.on;
      if (d < 1) { const sx = e.x + (1 - d) * 60; const sy = S - (1 - d) * 50; for (let j = 0; j < 14; j += 1) P(j < 3 ? '#ffffff' : j < 8 ? '#ffd43b' : 'rgba(255,212,59,0.5)', sx + j * 1.2, sy - j, 2, 2); }
      for (let i = 0; i < 8; i += 1) { const a = t * 1.5 + i * 0.785; const rr = 5 + (i % 2) * 3; P(i % 2 ? '#fff3bf' : '#ffd43b', e.x + Math.cos(a) * rr, S + 2 + Math.sin(a) * rr * 0.4, 2, 1); }
      for (let i = 0; i < 5; i += 1) P(i % 2 ? '#fff3bf' : '#ffd43b', e.x + Math.cos(t * 2 + i * 1.26) * 4, e.y + Math.sin(t * 2 + i * 1.26) * 2.5, 1, 1);
    }
  }

  /**
   * The pirates' chest, u seconds after it sinks (below 0: it has just fallen off the ship and bobs
   * on the water). It goes down rocking, lands on the bed, its lid flies open, and gold glitters
   * out of it for as long as the event lasts.
   */
  drawChest(ctx, e, u) {
    const Z = this.Z; const S = this.surface; const t = this.t; const q = (v) => Math.round(v * Z) / Z;
    const P = (col, a, b, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(q(a), q(b), w, h); };
    const f = 1 / Z; const shut = chestPic(false); const w = shut.width / Z; const h = shut.height / Z;
    const bed = e.y + 9; const down = CHEST_SINKS; const fall = EVENT.warn + u; // fall: seconds since it left the ship
    if (fall < 0.7) { // coming down through the air, turning over
      const y = S - (1 - (fall / 0.7) ** 2) * (S + 10);
      ctx.save(); ctx.translate(q(e.x), q(y)); ctx.rotate(Math.round(fall * 9) * (Math.PI / 4)); ctx.drawImage(shut, -w / 2, -h / 2, w, h); ctx.restore();
      return;
    }
    if (fall < 1.5) for (let i = 0; i < 12; i += 1) { const v = fall - 0.7; const a = (i - 5.5) * 0.24; const y = S - 34 * v * Math.cos(a) + 46 * v * v; if (y < S) P(i % 3 ? '#ffffff' : '#9ce4cc', e.x + Math.sin(a) * 34 * v, y, 1, 1); }
    const bubbles = (n, y0, y1) => { for (let i = 0; i < n; i += 1) { const ph = (t * 0.55 + i / n) % 1; const y = y0 + (y1 - y0) * ph; P('rgba(224,248,252,0.85)', e.x - 6 + ((i * 7) % 13) + Math.sin(t * 3 + i) * 1.2, y, i % 2 ? 1 : f, i % 2 ? 1 : f); } };
    if (u < 0) { // it bobs, half under
      const bob = Math.sin(t * 4) * 1.2;
      ctx.drawImage(shut, q(e.x - w / 2), q(S - h * 0.6 + bob), w, h);
      for (const s of [0, 1]) { const rr = w / 2 + 1 + ((t * 6 + s * 5) % 9); P('rgba(255,255,255,0.75)', e.x - rr, S + 1, 2, f); P('rgba(255,255,255,0.75)', e.x + rr - 2, S + 1, 2, f); }
      bubbles(3, S + 12, S + 2);
      return;
    }
    if (u < down) {
      const k = u / down; const y = S - h * 0.6 + (bed - h - S + h * 0.6) * (k * k * (3 - 2 * k)); const sway = Math.sin(u * 5) * 5 * Math.sin(Math.PI * k);
      ctx.save(); ctx.translate(q(e.x + sway), q(y + h / 2)); ctx.rotate(Math.sin(u * 5 + 1) * 0.28 * (1 - k)); ctx.drawImage(shut, -w / 2, -h / 2, w, h); ctx.restore();
      bubbles(6, y, Math.max(S + 2, y - 26));
      return;
    }
    const v = u - down; const open = chestPic(true); const oh = open.height / Z; const mouth = bed - 11;
    // the light out of it: stepped rings of gold in the water
    const glow = Math.min(1, v * 2) * (0.85 + 0.15 * Math.sin(t * 5));
    for (const [r, a] of [[24, 0.1], [17, 0.14], [11, 0.2]]) { ctx.fillStyle = `rgba(255,214,90,${(a * glow).toFixed(3)})`; for (let y = -r; y <= r; y += 1) { if (mouth + y > bed) break; const hw = Math.round(Math.sqrt(r * r - y * y)); ctx.fillRect(q(e.x - hw), q(mouth + y), hw * 2, 1); } }
    ctx.drawImage(open, q(e.x - open.width / Z / 2), q(bed - oh + 1), open.width / Z, oh);
    // the coins it threw out, tumbling down round it, then lying there
    for (let i = 0; i < 12; i += 1) {
      const a = (i - 5.5) * 0.27; const life = 0.9 + (i % 4) * 0.16; const s = Math.min(1, v / life);
      const lx = e.x + Math.sin(a) * 27 * s + (i % 2 ? 1 : -1); const floor = this.bottomAt(Math.round(lx)) - 1; const cy = Math.min(floor, mouth - 58 * s * (1 - s) * Math.cos(a) + (floor - mouth) * s * s);
      const flat = s >= 1 ? 2 : Math.floor(t * 9 + i) % 3; const cw = [2, 1, 2][flat]; const ch = flat === 2 ? 1 : 2;
      P('#7a4a1c', lx - f, cy - f, cw + 2 * f, ch + 2 * f); P('#fbd04e', lx, cy, cw, ch); P('#fff0a0', lx, cy, f, f);
    }
    // glints that jump from place to place, and gold dust going up
    for (let i = 0; i < 4; i += 1) {
      const ph = (t * 1.1 + i * 0.29) % 1; const n = Math.floor(t * 1.1 + i * 0.29) * 7 + i * 13; if (ph > 0.5) continue;
      const gx = q(e.x - 9 + (n * 5) % 19); const gy = q(mouth - 3 + (n * 3) % 9); const s = Math.round(Math.sin(Math.PI * ph * 2) * 4) * f;
      P('#fffaec', gx - s, gy, 2 * s + f, f); P('#fffaec', gx, gy - s, f, 2 * s + f);
    }
    for (let i = 0; i < 7; i += 1) { const ph = (t * 0.28 + i / 7) % 1; P(i % 2 ? '#fff0a0' : '#fbd04e', e.x - 8 + ((i * 5) % 17) + Math.sin(t * 1.7 + i * 2) * 2.5, mouth - 2 - ph * 26, ph > 0.6 ? f : 1, ph > 0.6 ? f : 1); }
  }

  /** The kid's points, like the other games' score. */
  get score() { return this.points.kid; }

  newLine(p) { return { who: p, state: 'idle', bait: 'worm', x: 0, y: 0, held: false, downAt: 0, snagged: null, tried: new Set(), fish: null, tension: 0, meterAt: 0 }; }

  rodTip(p) { return [Math.round(p.x) + 10, Math.round(p.y) - FEET + 4]; }

  // ---------- the lake ----------
  placeCover() {
    const r = this.r; const W = Math.min(this.W, this.deepX - 14); // no weeds or logs past the drop-off
    this.weeds = []; this.logs = [];
    const n = Math.max(3, Math.round(W / 50));
    for (let i = 0; i < n; i += 1) {
      const x = Math.round(this.bankX + this.slopeRun * 0.45 + ((W - this.bankX - this.slopeRun * 0.45 - 8) * (i + 0.2 + r() * 0.6)) / n);
      const h = Math.round((this.bedAt(x) - this.surface) * (0.3 + r() * 0.35));
      this.weeds.push({ x, w: 7 + Math.round(r() * 5), h, top: this.bedAt(x) - h, seed: r() * 10 });
    }
    const nl = Math.max(1, Math.round((W - this.bankX) / 85));
    for (let i = 0; i < nl; i += 1) {
      const x0 = this.bankX + this.slopeRun + 4;
      const x = Math.round(x0 + (W - x0 - 40) * (i / nl + (r() * 0.35) / nl) + 10 * i);
      const len = 20 + Math.round(r() * 10);
      this.logs.push({ x, len, y: this.bedAt(x + len / 2) - 4, h: 4 });
    }
  }

  /** The lake's picture (js/lakeart.js), with the things that matter in the game painted on it. */
  paint() {
    const sp = this.spot; const r = rng(77);
    const art = paintLake(this);
    this.sky = art.sky; this.clouds = art.clouds; this.cloudSpan = art.span; this.live = art.live;
    this.crest = shade(sp.water[0], 0.78); // the color of the little waves' tops
    const c = art.field; const x = c.getContext('2d');
    if (Number.isFinite(this.deepX)) this.paintDeep(x);
    if (this.snowy) this.paintIce(x, r);
    // logs on the bottom
    for (const g of this.logs) this.paintLog(x, g, sp);
    return c;
  }

  /**
   * The deep water past the drop-off: the water grows darker and darker toward the bottom, with
   * an ordered dither (as the rest of the lake), fading in over the first stretch past the edge.
   */
  paintDeep(x) {
    const { Z, H } = this; const FS = this.surface * Z; const FH = H * Z;
    const x0 = Math.max(0, Math.round((this.deepX - 6) * Z)); const FW = this.W * Z;
    if (x0 >= FW) return;
    const img = x.getImageData(x0, FS, FW - x0, FH - FS); const d = img.data; const w = FW - x0;
    const dark = parseInt(shade(this.spot.water[2], -0.62).slice(1), 16);
    const dk = [dark >> 16, (dark >> 8) & 255, dark & 255];
    for (let j = 0; j < FH - FS; j += 1) {
      const down = (j / (FH - FS)) ** 0.9;
      for (let i = 0; i < w; i += 1) {
        const fade = clamp((i - 2 * Z) / (34 * Z), 0, 1);
        const a = 0.92 * down * fade;
        // in steps of a sixth, dithered between them
        const th = (BAYER[j % 4][(i + x0) % 4] + 0.5) / 16;
        const q = Math.min(6, Math.floor(a * 6 + th)) / 6;
        if (!q) continue;
        const o = (j * w + i) * 4;
        for (let c = 0; c < 3; c += 1) d[o + c] = Math.round(d[o + c] + (dk[c] - d[o + c]) * q);
      }
    }
    x.putImageData(img, x0, FS);
  }

  /** December on a cold lake: a rim of ice along the shore's edge, and a few floes out on the water. */
  paintIce(x, r) {
    const Z = this.Z; const FS = this.surface * Z; const BX = this.bankX * Z;
    const P = (col, a, b, w = 1, h = 1) => { x.fillStyle = col; x.fillRect(a, b, w, h); };
    const slab = (x0, len, thick, rough) => {
      for (let i = 0; i < len; i += 1) {
        const end = len - i; // ragged near its far end
        const th = Math.max(Z, thick - (end < rough ? Math.round(hashXY(x0 + i, 3) * Z * 1.5) + (rough - end) : 0));
        for (let j = 0; j < th; j += 1) P(j === 0 ? '#ffffff' : j === 1 ? '#e7f5ff' : j === th - 1 ? '#74b4e0' : (i + j) % 2 ? '#c5e3f8' : '#d6ecfb', x0 + i, FS - Z + j);
      }
      P('#ffffff', x0 + 2, FS - Z - 1, Math.max(2, Math.round(len * 0.4)), 1); // a bright lip of snow on top
    };
    slab(BX - Z, Math.round((20 + r() * 5) * Z), 4 * Z, 4 * Z); // the rim, frozen onto the bank
    for (const f of [0.5, 0.74]) slab(Math.round((this.bankX + (this.W - this.bankX) * f + r() * 10) * Z), Math.round((5 + r() * 4) * Z), 2 * Z, 2 * Z);
  }

  paintLog(x, g, sp) {
    const Z = this.Z;
    const P = (col, a, b, w = 1, h = 1) => { x.fillStyle = col; x.fillRect(a, b, w, h); };
    const [mid, dark, light] = sp.log;
    const X0 = g.x * Z; const Y0 = g.y * Z; const LW = g.len * Z; const LH = g.h * Z;
    if (sp.logKind === 'cane') {
      P(INK, X0, Y0 - 1, LW, LH + 2);
      for (let i = 0; i < LW; i += 1) for (let j = 0; j < LH; j += 1) P(Math.floor((i + j) / (2 * Z)) % 2 ? '#e03131' : '#ffffff', X0 + i, Y0 + j);
      P('rgba(255,255,255,0.5)', X0, Y0 + 1, LW, 1); P('rgba(27,20,48,0.25)', X0, Y0 + LH - 2, LW, 2);
      return;
    }
    // outline, body, a light top and a dark underside
    P(INK, X0 - 1, Y0, LW + 2, LH); P(INK, X0, Y0 - 1, LW, LH + 2);
    P(mid, X0, Y0, LW, LH);
    P(shade(mid, 0.2), X0, Y0, LW, 1); P(light, X0, Y0 + 1, LW, 1);
    P(dark, X0, Y0 + LH - 2, LW, 2);
    if (sp.logKind === 'pipe') {
      for (let i = 6; i < LW - 2; i += 12) { P(dark, X0 + i, Y0, 2, LH); P(light, X0 + i - 1, Y0 + 2, 1, 1); P(light, X0 + i - 1, Y0 + LH - 3, 1, 1); }
      P(INK, X0 + LW - 3, Y0 + 2, 2, LH - 4);
      return;
    }
    if (sp.logKind === 'charred') {
      for (let i = 3; i < LW - 2; i += 7) { P('#ff6b1a', X0 + i, Y0 + 2 + (i % 3), 3, 1); P('#ffd43b', X0 + i + 1, Y0 + 2 + (i % 3), 1, 1); P('#ff6b1a', X0 + i + 2, Y0 + 3 + (i % 3), 2, 1); }
      return;
    }
    if (sp.logKind === 'mossy') {
      for (let i = 1; i < LW - 1; i += 2) { const mh = 1 + Math.floor(hashXY(i, g.x) * 3); P(i % 4 ? light : shade(light, 0.25), X0 + i, Y0 - 1, 1, mh); }
      for (let i = 6; i < LW - 4; i += 9) P(dark, X0 + i, Y0 + 4, 4, 1);
      return;
    }
    if (sp.logKind === 'rock') {
      for (let i = 2; i < LW - 2; i += 5) P(hashXY(i, 3) > 0.5 ? light : dark, X0 + i, Y0 + 2 + Math.floor(hashXY(i, 9) * (LH - 4)), 2, 1);
      return;
    }
    // bark lines, the cut end with its rings, and a stub of a branch
    for (let i = 4; i < LW - 6; i += 7) { P(dark, X0 + i, Y0 + 2, 5, 1); P(dark, X0 + i + 3, Y0 + 4, 4, 1); }
    P(light, X0 + LW - 4, Y0 + 1, 3, LH - 2); P(mid, X0 + LW - 3, Y0 + 3, 1, LH - 6); P(INK, X0 + LW - 1, Y0, 1, LH);
    const bx = X0 + Math.round(LW * 0.6);
    P(INK, bx - 1, Y0 - 6, 6, 6); P(mid, bx, Y0 - 6, 4, 6); P(light, bx, Y0 - 6, 4, 1); P(dark, bx + 3, Y0 - 5, 1, 5);
  }

  drawWeeds(ctx) {
    const sp = this.spot; const Z = this.Z;
    const P = (col, a, b, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(a / Z, b / Z, w / Z, h / Z); };
    const hi = shade(sp.weed[1], 0.25);
    for (const w of this.weeds) {
      const bed = this.bedAt(w.x) * Z;
      const n = 6;
      for (let s = 0; s < n; s += 1) {
        const sx = (w.x - w.w / 2) * Z + Math.round((s * w.w * Z) / n) + 1;
        const h = Math.round(w.h * Z * (0.6 + 0.4 * Math.sin(w.seed + s * 1.7) ** 2));
        for (let k = 0; k < h; k += 1) {
          const sway = sp.weedKind ? 0 : Math.round(Math.sin(this.t * 1.3 + k * 0.17 + s + w.seed) * (k / h) * 2 * Z);
          const px = sx + sway;
          if (sp.weedKind === 'crystal' || sp.weedKind === 'rock') {
            const wid = Math.max(1, Math.round((1 - k / h) * 3 * Z));
            P(sp.weed[0], px - Math.floor(wid / 2), bed - k, wid, 1);
            P(sp.weedKind === 'crystal' ? hi : sp.weed[1], px - Math.floor(wid / 2), bed - k, 1, 1);
            continue;
          }
          P((k + s * 3) % 7 < 2 ? sp.weed[1] : sp.weed[0], px, bed - k);
          if (k % 7 === 4 && k < h - 3) {
            const side = (Math.floor(k / 7) + s) % 2 ? 1 : -1;
            P(sp.weed[1], px + side, bed - k - 1); P(sp.weed[1], px + 2 * side, bed - k - 2); P(hi, px + 3 * side, bed - k - 2);
          }
        }
      }
    }
  }

  drawTop(ctx) {
    const sp = this.spot; const S = this.surface; const t = this.t; const Z = this.Z;
    const P = (col, a, b, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(a / Z, b / Z, w / Z, h / Z); };
    const FS = S * Z;
    // the water's top: little crests that rise and settle (the high tide has its own foam)
    const tide = this.eventOn && this.ev.kind === 'tide';
    const x0 = Math.floor((this.camX * Z) / 13) * 13; const from = (this.bankX + (this.snowy ? 28 : 1)) * Z;
    for (let i = x0; !tide && i < x0 + this.fieldW * Z + 13; i += 13) {
      const n = i / 13; const a = i + ((n * 5) % 7); if (a < from) continue;
      const ph = Math.sin(t * 1.5 + n * 2.3); const len = 3 + ((n * 3) % 4);
      if (ph > 0.25) { P(this.crest, a, FS, len + 2, 1); P(this.crest, a + 1, FS - 1, len, 1); } else if (ph > -0.5) P(this.crest, a + 1, FS, len, 1);
    }
    if (this.snowy) {
      // snow falling, drifting a little from side to side
      for (let i = 0; i < 26; i += 1) {
        const sp0 = 6 + (i % 5) * 2; const fall = ((t * sp0 + i * 37) % (S + 6)) - 4;
        const fx = Math.round((this.camX + ((i * 53.7) % this.fieldW) + Math.sin(t * 0.8 + i) * 3) * Z); const fy = Math.round(fall * Z);
        if (fy < 0 || fy >= FS - Z) continue;
        if (i % 3) P('#ffffff', fx, fy, Z, Z); else P('#ffffff', fx, fy, 1, 1);
      }
    }
    if (sp.top === 'lily' && this.snowy) {
      // the lily pads are under the ice till spring: little ice floes bob instead
      for (const lx of [0.42, 0.88]) {
        const x = Math.round((this.W * lx + Math.sin(t * 0.4 + lx * 9)) * Z);
        P('#74b4e0', x, FS, 11, 2); P('#d6ecfb', x, FS - 1, 11, 1); P('#ffffff', x + 1, FS - 2, 8, 1);
      }
    } else if (sp.top === 'lily') {
      for (const lx of [0.42, 0.63, 0.88]) {
        const x = Math.round((this.W * lx + Math.sin(t * 0.4 + lx * 9)) * Z);
        P(INK, x, FS - 2, 15, 4); P(INK, x - 1, FS - 1, 17, 2);
        P('#2b8a3e', x, FS - 1, 15, 2); P('#51cf66', x + 1, FS - 2, 12, 1); P('#8ce99a', x + 2, FS - 2, 4, 1); P(INK, x + 9, FS - 2, 1, 2);
        if (lx > 0.6 && lx < 0.7) { P(INK, x + 3, FS - 7, 7, 5); P('#ffdeeb', x + 4, FS - 6, 5, 4); P('#ffffff', x + 4, FS - 6, 2, 1); P('#f783ac', x + 6, FS - 5, 1, 2); P('#ffd43b', x + 6, FS - 4, 1, 1); }
      }
    } else if (sp.top === 'bubbles' || sp.top === 'goo' || sp.top === 'lava') {
      const col = sp.top === 'lava' ? '#ffd43b' : sp.top === 'goo' ? '#b2f2bb' : '#d0ebff';
      for (let i = 0; i < 8; i += 1) {
        const cyc = (t * 0.35 + i * 0.29) % 1;
        const x = Math.round((this.bankX + 20 + ((i * 53) % (this.W - this.bankX - 24))) * Z + Math.sin(t * 2 + i) * 2);
        const y = Math.round((this.H - 12 - cyc * (this.H - S - 12)) * Z);
        const big = sp.top === 'bubbles' ? 1 + (i % 2) : 2 + (i % 2);
        P(col, x - big, y, 2 * big + 1, 1); P(col, x - big, y - 2 * big, 2 * big + 1, 1); P(col, x - big - 1, y - 2 * big + 1, 1, 2 * big - 1); P(col, x + big + 1, y - 2 * big + 1, 1, 2 * big - 1);
        if (sp.top !== 'bubbles') P(shade(col, -0.2), x - big, y - 2 * big + 1, 2 * big + 1, 2 * big - 1);
        P('#ffffff', x - big + 1, y - 2 * big + 1, 1, 1);
      }
    } else if (sp.top === 'sparkle' || sp.top === 'stars' || sp.top === 'shine') {
      for (let i = 0; i < 10; i += 1) {
        const ph = (t * 1.5 + i * 0.57) % 3; if (ph > 2) continue;
        const x = Math.round((this.bankX + ((i * 71) % (this.W - this.bankX))) * Z); const y = (S + 2 + ((i * 37) % (this.H - S - 14))) * Z;
        const col = sp.top === 'stars' ? '#ffd43b' : '#ffffff'; const n = ph < 1 ? Math.round(ph * 3) : Math.round((2 - ph) * 3);
        P(col, x, y);
        if (sp.top !== 'shine') { P(col, x - n, y, 2 * n + 1, 1); P(col, x, y - n, 1, 2 * n + 1); } else P(col, x - n, y, 2 * n + 1, 1);
      }
    }
  }

  // ---------- fish coming and going ----------
  pickKind() {
    const sp = this.spot; const odds = { ...sp.odds };
    if (sp.special) odds.special = sp.special.odds * (1 + RODS_RARE * (this.rodTier - 1)) * (this.eventOn ? EVENT.specialOdds : 1);
    if (this.december) odds.holiday = sp.holiday.odds * (1 + RODS_RARE * (this.rodTier - 1));
    const total = Object.values(odds).reduce((a, b) => a + b, 0);
    let x = this.r() * total;
    for (const [k, v] of Object.entries(odds)) { x -= v; if (x <= 0) return k; }
    return 'bluegill';
  }

  seedFish() {
    // the lake starts empty and fills up as fish swim in from the right
    this.arrivals = [[0, 'bluegill'], [0.7, 'largemouth'], [1.5, 'catfish'], [2.4, 'pike'], [3.4, this.pickKind()]];
    // a bigger lake starts with more on the way
    for (let i = 0; i < Math.round(5 * (this.room - 1)); i += 1) this.arrivals.push([4.2 + i * 0.8, this.pickKind()]);
    this.nextSpawn = 6;
  }

  /** How far from the shore x is: 1 is the far edge of what a regular rod sees from the shore. */
  outAt(x) { return (x - this.bankX) / this.lakeRef; }

  /** Where a new fish will spend its time: anywhere from near the shore to the far side. */
  pickHome() { return this.leftLimit + 8 + this.r() * Math.max(1, this.W - 22 - this.leftLimit); }

  /** The part of the lake a roaming fish (or school) swims back and forth in, around its home. */
  range(home) {
    const R = this.lakeRef * 0.35;
    const lo = Math.max(this.leftLimit + 8, home - R); const hi = Math.min(this.W - 16, home + R);
    return [Math.min(lo, hi - 20), hi];
  }

  /** The fish book's id for a kind on this lake (as fishbook.js speciesId; a map with no lake fishes at Forest Lake). */
  speciesKey(likeKey) { return `${(SPOTS[this.map] ? this.map : 'bg-meadow').replace(/^bg-/, '')}-${likeKey}`; }

  /** The kind a fish swims, bites and fights like (the map's rare and December fish have their own `as`). */
  asOf(kind) { return kind === 'special' ? this.spot.special.as : kind === 'holiday' ? this.spot.holiday.as : kind === 'deep' ? this.spot.deep.as : kind; }

  /** The id its bait odds and fish book page go by: the kind, or the rare or December fish's own id. */
  likeOf(kind) { return kind === 'special' ? this.spot.special.id : kind === 'holiday' ? this.spot.holiday.id : kind === 'deep' ? this.spot.deep.id : kind; }

  /** home: where it lives; farther out, bigger fish (sizePower). */
  makeFish(kind, x, y, move, home = x) {
    const base = baseFor(this.map, kind);
    const { look, name } = lookFor(this.map, kind);
    const out = this.outAt(home);
    // big ones are rarer, more so near the shore; trophies out deep. The giant is always big, often a trophy.
    const size = kind === 'deep' ? 0.45 + this.r() * 0.75 : this.r() ** sizePower(out) * maxSizeAt(out);
    const len = (base.len[0] + (base.len[1] - base.len[0]) * size) * (look.lenK || 1); // lenK: drawn shorter (the candy-cane eel)
    const f = {
      kind, likeKey: this.likeOf(kind), name,
      size, len, inches: Math.round(base.inches[0] + (base.inches[1] - base.inches[0]) * size),
      // what it weighs: its real kind's weight for its size (fishfacts.js)
      lb: weightFor(this.speciesKey(this.likeOf(kind)), size),
      pic: fishPic(look, len, this.Z), x, y, vx: 0, vy: 0, dir: x < this.W / 2 ? 1 : -1, speed: base.speed * (0.8 + this.r() * 0.4),
      move, state: 'swim', born: this.t, life: 10 + this.r() * 20, homeY: y, wob: this.r() * 10, mood: 0, checkAt: 0, pull: base.pull,
      turnAt: this.t, // no turning round in its first moments either (so it never flickers)
    };
    f.pick = kind === 'deep' ? DEEP_PICK : Math.min(1, size); // how picky it is and how it bites: as for its kind's biggest at most
    f.reach = base.reach;
    f.pw = f.pic.width / this.Z; f.ph = f.pic.height / this.Z; // size in game pixels
    this.fish.push(f);
    return f;
  }

  /** A new fish (or school) just off the right edge; it swims onto the screen. */
  spawn(kind) {
    const W = this.W; const S = this.surface; const deep = this.H - S;
    this.r(); // a draw that once picked a side, kept so the same seed brings the same fish as before
    const home = kind === 'deep' ? this.deepX + 26 + this.r() * Math.max(1, W - 46 - this.deepX) : this.pickHome();
    // the left side is the shore, so new fish swim in from the right: from just off the right of
    // the view (or of their home, when that's farther out), so they don't swim the whole lake
    const edgeX = Math.min(W + 50, Math.max(home, this.camX + this.fieldW) + 50);
    const move = kind === 'deep' ? 'deep' : MOVES[this.asOf(kind)];
    const startX = edgeX;
    if (move === 'deep') {
      // the giant: slow and low, back and forth over the deep water
      const f = this.makeFish(kind, startX, S + deep * (0.66 + this.r() * 0.1), 'cruise', home);
      f.homeY = Math.min(f.homeY, this.H - 6 - f.ph / 2);
      f.dir = -1; f.minX = this.deepX + 10 + f.pw / 2; f.maxX = W - 14; f.life = 45 + this.r() * 15; f.deep = true;
      return;
    }
    if (move === 'school') {
      const cy = S + deep * (0.3 + this.r() * 0.3);
      const school = { x: startX, y: cy, dir: -1, speed: 5 + this.r() * 3, born: this.t, life: 12 + this.r() * 18, members: [], home };
      [school.minX, school.maxX] = this.range(home);
      const n = 5 + Math.floor(this.r() * 5);
      for (let i = 0; i < n; i += 1) {
        const f = this.makeFish(kind, startX, cy, 'school', home);
        f.ox = (this.r() - 0.5) * 26; f.oy = (this.r() - 0.5) * 12; f.school = school;
        school.members.push(f);
      }
      this.schools.push(school);
      // a smallmouth or two hang around the school
      const sm = this.r() < 0.6 ? 1 + (this.r() < 0.4 ? 1 : 0) : 0;
      for (let i = 0; i < sm; i += 1) { const f = this.makeFish('smallmouth', startX, cy, 'shadow', home); f.school = school; f.ox = (this.r() < 0.5 ? -1 : 1) * (18 + this.r() * 8); f.oy = 4 + this.r() * 6; }
      return;
    }
    if (move === 'shadow') {
      const sc = this.schools.find((s) => !s.gone);
      if (!sc) return this.spawn('largemouth');
      const f = this.makeFish(kind, startX, sc.y, 'shadow', sc.home ?? sc.x); f.school = sc; f.ox = (this.r() < 0.5 ? -1 : 1) * (18 + this.r() * 8); f.oy = 4 + this.r() * 6;
      return;
    }
    if (move === 'lurk') {
      const w = this.nearest(this.weeds, home, (o) => o.x);
      const y = this.bedAt(w.x) - 4 - this.r() * Math.max(4, w.h * 0.6);
      const f = this.makeFish(kind, edgeX, y, 'lurk', w.x);
      f.post = [w.x + (this.r() - 0.5) * 10, y]; f.life = 15 + this.r() * 25;
      return;
    }
    if (move === 'bottom') {
      const g = this.nearest(this.logs, home, (o) => o.x + o.len / 2);
      const px = g.x + (this.r() < 0.5 ? -8 : g.len + 6);
      const f = this.makeFish(kind, edgeX, this.bedAt(px) - 3, 'bottom', px);
      f.post = [px, this.bedAt(px) - 2]; f.life = 18 + this.r() * 30;
      return;
    }
    // cruise: mostly one depth, near the weeds for largemouth
    const y = S + deep * (0.2 + this.r() * 0.55);
    const f = this.makeFish(kind, startX, y, 'cruise', home);
    f.dir = -1; [f.minX, f.maxX] = this.range(home);
  }

  /** Of a few weeds or logs, the one nearest x (ties: a random one of them). */
  nearest(list, x, at) {
    let best = list[0]; let bd = Infinity;
    for (const o of list) { const d = Math.abs(at(o) - x) + this.r() * 6; if (d < bd) { bd = d; best = o; } }
    return best;
  }

  stepFish(dt) {
    const W = this.W; const S = this.surface;
    while (this.arrivals.length && this.t >= this.arrivals[0][0]) this.spawn(this.arrivals.shift()[1]);
    // the deep water's giant swims in (some games with the boat): row out to it!
    if (this.boat && this.deepAt != null && this.phase === 'play' && this.played >= this.deepAt) {
      this.deepAt = null; this.spawn('deep');
      this.pop('Something HUGE is in the deep water!', this.camX + this.fieldW / 2, this.surface - 14, '#74c0fc', true);
      this.sound = 'tag';
    }
    if (this.t >= this.nextSpawn) {
      this.nextSpawn = this.t + (3 + this.r() * 5) / clamp(this.room, 1, 2);
      const loose = this.fish.filter((f) => f.move !== 'school').length;
      if (loose < Math.round(6 * this.room) || (this.schools.filter((s) => !s.gone).length === 0)) this.spawn(this.pickKind());
    }
    for (const sc of this.schools) {
      if (sc.gone) continue;
      const age = this.t - sc.born;
      const leaving = age > sc.life;
      sc.x += sc.dir * sc.speed * dt;
      sc.y += Math.sin(this.t * 0.3 + sc.born) * 1.5 * dt;
      if (!leaving && sc.x < (sc.minX ?? this.leftLimit + 8)) sc.dir = 1;
      if (!leaving && sc.x > (sc.maxX ?? W - 18)) sc.dir = -1;
      if (leaving) sc.dir = 1;
      // a school heads for the event's hot spot
      const hot = this.hotSpot();
      if (hot && !leaving && Math.abs(sc.x - hot.x) < 120) sc.dir = hot.x > sc.x + 4 ? 1 : hot.x < sc.x - 4 ? -1 : sc.dir;
      if (sc.x > W + 60 || (this.boat && leaving && sc.x > this.camX + this.fieldW + 70)) sc.gone = true;
    }
    for (const f of this.fish) {
      const age = this.t - f.born;
      const leaving = age > f.life;
      let tx = f.x; let ty = f.y; let spd = f.speed;
      if (f.state === 'hooked') continue;
      if (f.state === 'flee') {
        tx = f.x + f.dir * 60; ty = f.y + (this.r() - 0.5) * 2; spd = f.speed * 3;
      } else if (f.state === 'interest' && f.line && f.line.state === 'water') {
        const L = f.line;
        const side = L.x < f.x ? 1 : -1;
        tx = L.x + side * (f.len * 0.5 + 2); ty = L.y + 1; spd = f.speed * 1.4;
        f.dir = L.x < f.x ? -1 : 1;
      } else if (f.move === 'school' || f.move === 'shadow') {
        const sc = f.school;
        if (sc && !sc.gone) {
          tx = sc.x + f.ox * (f.move === 'shadow' ? sc.dir * -1 : 1) + Math.sin(this.t * 0.9 + f.wob) * 2;
          ty = sc.y + f.oy + Math.sin(this.t * 1.3 + f.wob) * 1.2;
          spd = sc.speed * 2.2; f.dir = sc.dir;
        } else { tx = f.x + f.dir * 30; spd = f.speed; }
      } else if (f.move === 'lurk' || f.move === 'bottom') {
        if (leaving) {
          // swim up a bit, then off the nearest side
          f.dir = 1; tx = f.x + 40; ty = Math.max(S + 10, (f.post?.[1] ?? f.y) - 14);
        } else {
          const [px, py] = f.post;
          const drift = Math.sin(this.t * 0.25 + f.wob);
          tx = px + drift * (f.move === 'bottom' ? 6 : 3); ty = py + (f.move === 'lurk' ? Math.sin(this.t * 0.6 + f.wob) * 1.5 : 0);
          spd = Math.hypot(px - f.x, py - f.y) > 8 ? f.speed * (f.move === 'bottom' ? 2 : 1) : f.speed * 0.35;
          if (Math.abs(tx - f.x) > 2) f.dir = tx > f.x ? 1 : -1;
        }
      } else {
        // cruise
        if (leaving) f.dir = 1;
        else if (f.x < (f.minX ?? this.leftLimit) && f.dir < 0) f.dir = 1;
        else if (f.x > (f.maxX ?? W - 14) && f.dir > 0) f.dir = -1;
        tx = f.x + f.dir * 20; ty = f.homeY + Math.sin(this.t * 0.4 + f.wob) * 4;
      }
      // fish near the event's hot spot swim to it and hang around it
      const hot = this.hotSpot();
      if (hot && f.state === 'swim' && !leaving && !f.deep && f.move !== 'school' && f.move !== 'shadow' && Math.abs(f.x - hot.x) < 110) {
        tx = hot.x + Math.sin(this.t * 0.8 + f.wob) * hot.r * 0.6; ty = hot.y + Math.sin(this.t * 0.6 + f.wob * 2) * 6; spd = f.speed * 1.3;
        if (Math.abs(tx - f.x) > 2) f.dir = tx > f.x ? 1 : -1;
      }
      ty = clamp(ty, S + 4, this.bottomAt(f.x) - 2);
      if (f.deep) ty = Math.max(S + 4, Math.min(ty, this.H - 3 - f.ph / 2)); // a giant stays all on the screen
      const dx = tx - f.x; const dy = ty - f.y; const d = Math.hypot(dx, dy);
      if (d > 0.3) { const k = Math.min(1, (spd * dt) / d); f.x += dx * k; f.y += dy * k; }
      // gone off the far side, or swum off out of sight to the right (the lake is longer than the view with the boat)
      if (f.x > W + 60 || (this.boat && leaving && f.state !== 'interest' && f.x - f.pw / 2 > this.camX + this.fieldW + 40)) f.gone = true;
      if (leaving && (f.move === 'cruise' || (f.move === 'school' && f.school?.gone))) { /* they swim off on their own */ }
      // keep out of the bank
      // stay off the slope
      const shore = this.shoreX(f.y + 3) + f.len * 0.5;
      if (f.x < shore) f.x = shore;
      if (f.y > this.bottomAt(f.x) - 2) f.y = this.bottomAt(f.x) - 2;
      // which way the picture faces: only turns after a short while, so it never flickers
      if (f.face === undefined) f.face = f.dir;
      if (f.dir !== f.face && (f.state === 'hooked' || this.t - (f.turnAt || -9) > 0.7)) { f.face = f.dir; f.turnAt = this.t; }
    }
    this.fish = this.fish.filter((f) => !f.gone);
    this.schools = this.schools.filter((s) => !s.gone || this.fish.some((f) => f.school === s));
  }

  // ---------- lines and bait ----------
  // phases: idle -> aim (needle swinging) -> air -> water -> (snag | fight) -> idle
  startCast(L) { if (L.state === 'idle') { L.state = 'aim'; L.meterAt = this.t; } }

  meter(L) { return needle(this.t - L.meterAt, SWEEP); }

  /** Red short, yellow medium, green far; a better rod widens green a little. */
  zoneOf(m, tier = this.rodTier) { const g = 0.82 - 0.04 * (tier - 1); return m < 0.45 ? 'red' : m < g ? 'yellow' : 'green'; }

  /** Where (lake x) a cast with the needle at m comes down. */
  landAt(m, tier = this.rodTier) {
    const zone = this.zoneOf(m, tier);
    const g = 0.82 - 0.04 * (tier - 1);
    const reach = this.reach;
    const span = { red: [0.12, 0.32], yellow: [0.38, 0.62], green: [0.7, 0.95] }[zone];
    const k = zone === 'red' ? m / 0.45 : zone === 'yellow' ? (m - 0.45) / (g - 0.45) : (m - g) / (1 - g);
    return this.homeX + 14 + reach * (span[0] + (span[1] - span[0]) * clamp(k, 0, 1));
  }

  cast(L, m = this.meter(L)) {
    const tier = L === this.lines.vis ? this.visTier : this.rodTier;
    const zone = this.zoneOf(m, tier);
    const reach = this.reach;
    const land = this.landAt(m, tier);
    const [rx, ry] = this.rodTip(L.who);
    L.state = 'air'; L.from = [rx, ry]; L.to = [Math.round(land), this.surface]; L.t0 = this.t; L.flight = 0.5 + 0.5 * (land - rx) / reach;
    L.zone = zone; L.tried = new Set(); L.snagged = null; L.fish = null; L.tension = 0;
    L.who.brain.set({ ...HAPPY, arousal: 0.8 });
    if (L === this.lines.kid) this.sound = 'kick';
    this.pop(zone === 'green' ? 'Far!' : zone === 'yellow' ? 'Nice cast' : 'Short', rx + 16, ry - 4, ZONE_COLORS[zone]);
  }

  /** Tap: a quick twitch of the bait. */
  twitch(L) {
    if (L.state !== 'water') return;
    L.y = Math.max(this.surface + 2, L.y - 3); L.x = Math.max(this.homeX + 4, L.x - 2); L.twitchAt = this.t;
    for (const f of this.fish) {
      if (f.line !== L || f.state !== 'interest') continue;
      if (Math.hypot(f.x - L.x, f.y - L.y) > 12 + f.len / 2) continue;
      // its nerves build with each twitch and fade between them
      f.nerves = (f.nerves || 0) * 0.5 ** ((this.t - (f.twitchedAt ?? this.t)) / NERVES_HALF) + 1; f.twitchedAt = this.t;
      // one roll per twitch: a bite, it bolts and startles the fish around it, it loses interest, or it keeps watching
      const what = twitchOutcome(this.r(), f.pick, L === this.lines.vis ? this.visTier : this.rodTier, f.nerves);
      if (what === 'hook') this.hook(L, f);
      else if (what === 'spook') { this.spook(f, 'Spooked!'); this.startle(f); }
      else if (what === 'bored') { f.state = 'swim'; f.line = null; f.waryUntil = this.t + WARY; this.pop('Meh', f.x, f.y - 5, '#dee2e6'); }
      break;
    }
  }

  hook(L, f) {
    f.state = 'hooked'; f.dir = -1; f.face = -1; L.fish = f;
    f.x = L.x + f.pw / 2 - 1; f.y = L.y + 1; // nose on the bait
    L.state = 'fight'; L.tension = 0.2; f.stamina = 0.4 + f.size * 1.2 + f.pull * 0.6 + (f.deep ? DEEP_STAMINA : 0); f.runAt = this.t + 1 + this.r() * 2;
    f.heft = fightHeft(f.pull, f.size, f.deep);
    L.pf = 1; L.was = false; L.close = false; L.jump = null; L.dive = 0; L.lostTo = null; L.out = Math.max(1, L.x - this.homeX); // how far out it took the bait
    for (const o of this.fish) if (o.line === L && o !== f && o.state === 'interest') { o.state = 'swim'; o.line = null; }
    this.pop('Fish on!', L.x, L.y - 6, '#ffd43b', true);
    if (L === this.lines.kid) { this.sound = 'tag'; this.buzz = [40]; }
    L.who.brain.set({ ...HAPPY, valence: 0.9, arousal: 0.9 });
  }

  /** A fish bolted: its school bolts too, and anything else nearby keeps away from the bait for a while. */
  startle(f) {
    for (const o of this.fish) {
      if (o === f || o.state === 'hooked' || o.state === 'flee') continue;
      if (o.move === 'school' && o.school && o.school === f.school) { this.spook(o); continue; }
      if (Math.hypot(o.x - f.x, o.y - f.y) > 30) continue;
      if (o.state === 'interest') { o.state = 'swim'; o.line = null; }
      o.waryUntil = this.t + WARY;
    }
    if (f.school && f.move === 'school') f.school.life = 0; // the school swims off
  }

  spook(f, msg) {
    f.state = 'flee'; f.line = null; f.dir = 1;
    f.life = 0;
    if (msg) this.pop(msg, f.x, f.y - 5, '#ff8787');
  }

  stepLine(L, dt, holding) {
    const S = this.surface;
    if (L.state === 'air') {
      const k = Math.min(1, (this.t - L.t0) / L.flight);
      L.x = L.from[0] + (L.to[0] - L.from[0]) * k;
      L.y = L.from[1] + (L.to[1] - L.from[1]) * k - Math.sin(Math.PI * k) * 26 * this.zoom;
      if (k >= 1) { L.state = 'water'; L.y = S + 1; this.splash(L.x); }
      return;
    }
    if (L.state === 'snag') {
      if (holding) {
        L.tug = (L.tug || 0) + dt;
        if (L.tug > 0.6) {
          L.tug = 0;
          if (this.r() < 0.5) { L.state = 'water'; L.y -= 4; L.tried.add(L.snagged); L.snagged = null; this.pop('Free!', L.x, L.y - 4, '#b2f2bb'); } else { this.pop('Snap! New bait', L.x, L.y - 4, '#ff8787'); L.state = 'idle'; }
        }
      }
      return;
    }
    if (L.state === 'fight') return this.stepFight(L, dt, holding);
    if (L.state !== 'water') return;
    const bed = this.bottomAt(L.x) - 1;
    const [rx] = this.rodTip(L.who);
    if (holding) {
      // reel toward the bank (or the boat), rising a little; as fast on screen however far the view is zoomed out
      const tx = this.homeX + 3; const ty = S + 1;
      const dx = tx - L.x; const dy = ty - L.y; const d = Math.hypot(dx, dy);
      const sp = 24 * this.zoom * dt;
      L.x += (dx / d) * sp; L.y += (dy / d) * sp * 0.55;
      // up along the slope, never into it
      L.y = clamp(L.y, S + 1, this.bottomAt(L.x) - 1);
      if (d < 3 || (L.x <= this.homeX + 6 && L.y <= S + 3)) { L.state = 'idle'; this.pop('Reeled in', rx + 10, S - 8, '#ffffff'); return; }
    } else if (L.y < bed) {
      L.y = Math.min(bed, L.y + BAIT[L.bait].sink * this.zoom * dt);
    }
    // snags: each weed or log gets one chance per cast
    for (const w of this.weeds) {
      if (L.tried.has(w)) continue;
      if (Math.abs(L.x - w.x) < w.w / 2 && L.y > this.bedAt(w.x) - w.h) { L.tried.add(w); if (this.r() < SNAG.weed) return this.snag(L, w, 'weeds'); }
    }
    for (const g of this.logs) {
      if (L.tried.has(g)) continue;
      if (L.x > g.x - 1 && L.x < g.x + g.len + 1 && L.y > g.y - 2) { L.tried.add(g); if (this.r() < SNAG.log) return this.snag(L, g, 'a log'); }
    }
    // fish notice it
    for (const f of this.fish) {
      if (f.state !== 'swim' && f.state !== 'interest') continue;
      if (f.line && f.line !== L) continue;
      if (f.deep && L !== this.lines.kid) continue; // the giant is the kid's to catch
      const d = Math.hypot(f.x - L.x, f.y - L.y);
      const like = this.today[L.bait][f.likeKey] ?? 0;
      if (f.state === 'swim' && d < f.reach && this.t >= f.checkAt && !(f.waryUntil > this.t)) {
        f.checkAt = this.t + 0.5;
        if (like < 0) { const sc = f.school; for (const o of this.fish) if (o.school === sc && o.move === 'school') this.spook(o); if (sc) sc.gone = true; this.pop('Eek! A spoon!', f.x, f.y - 6, '#ff8787'); continue; }
        if (like >= pickiness(f.pick) && this.r() < like * 0.3 * (1 - 0.5 * f.pick) * this.biteBoost(L.x, L.y)) { f.state = 'interest'; f.line = L; f.since = this.t; this.pop('?', f.x, f.y - 5, '#ffffff'); }
      } else if (f.state === 'interest') {
        if (this.t - f.since > 8) { f.state = 'swim'; f.line = null; continue; }
        // sometimes they just take it
        if (d < 8 + f.len / 2 && this.r() < like * 0.05 * (1 - 0.6 * f.pick) * biteScale(f.pick) * this.biteBoost(L.x, L.y) * dt) { this.hook(L, f); return; }
      }
    }
  }

  snag(L, thing, what) {
    L.state = 'snag'; L.snagged = thing; L.tug = 0;
    for (const f of this.fish) if (f.line === L) { f.state = 'swim'; f.line = null; }
    this.pop(`Snagged on ${what}!`, L.x, L.y - 6, '#ffa94d', true);
  }

  // Hold to reel: the line gets tighter. Fish make runs; let go before it snaps. Every pull of a
  // heavy fish is different (pullFactor), and reeled in close it comes up and jumps or dives.
  stepFight(L, dt, holding) {
    const f = L.fish;
    const S = this.surface;
    const tier = L === this.lines.vis ? this.visTier : this.rodTier;
    const heft = f.heft ?? 0;
    // a new pull: how hard this one pulls
    if (holding && !L.was) L.pf = pullFactor(this.r(), heft, tier);
    L.was = holding;
    // close in, it comes up to the surface; runs give way to jumps and dives
    const near = L.x - this.homeX < CLOSE_AT * L.out || L.x - this.homeX < CLOSE_NEAR * this.zoom;
    if (near && !L.close) L.evAt = this.t + 0.6 + this.r() * 1.2;
    L.close = near;
    if (L.jump) return this.stepJump(L, f, dt, holding, tier, heft);
    if (L.close && !L.dive && this.t >= L.evAt) {
      L.evAt = this.t + 1 + this.r() * 2;
      if (L.y < S + 10 * this.zoom && this.r() < surfaceChance(heft)) {
        if (this.r() < JUMP_SHARE) { L.jump = { phase: 'warn', at: this.t, held: 0, x: L.x, h: (9 + 9 * heft) * this.zoom }; this.splash(L.x); this.pop('!', L.x, S - 6, '#ffffff'); return; }
        L.dive = this.t + diveTime(this.r(), heft); this.pop('Dive!', L.x, L.y - 6, '#74c0fc', true); this.splash(L.x);
      }
    }
    const diving = L.dive && this.t < L.dive;
    if (L.dive && !diving) { L.dive = 0; L.evAt = Math.max(L.evAt, this.t + 1); }
    const running = !L.close && this.t >= f.runAt && this.t < f.runAt + 1.2;
    if (this.t > f.runAt + 1.2) f.runAt = this.t + 1.5 + this.r() * 3;
    const pull = f.pull * (0.5 + Math.min(1.2, f.size)) * (running ? 1.8 : 1) * Math.min(1, 0.4 + f.stamina);
    const strong = 1 - 0.12 * (tier - 1);
    if (diving) {
      // it pulls line out and down; reeling against it fills the line fast
      if (holding) L.tension += (DIVE_PULL * (0.5 + heft) * L.pf * strong - 0.15) * dt;
      else L.tension -= 0.3 * dt;
      const sp = (holding ? 6 : 12 + 10 * heft) * this.zoom * dt;
      L.x = Math.min(L.x + sp, this.camX + this.fieldW - 6); L.y = Math.min(this.bottomAt(L.x) - 2, L.y + sp * 0.9);
      f.stamina = Math.max(0, f.stamina - dt * 0.1);
    } else if (holding) {
      L.tension += (pull * 0.9 * strong * L.pf - 0.15) * dt;
      const sp = Math.max(4, 22 - pull * 14) * this.zoom * dt;
      const tx = this.homeX + 3; const ty = S + 1;
      const dx = tx - L.x; const dy = ty - L.y; const d = Math.hypot(dx, dy);
      L.x += (dx / d) * sp; L.y += (dy / d) * sp * 0.6;
      // up along the slope, never into it
      L.y = clamp(L.y, S + 1, this.bottomAt(L.x) - 1);
      f.stamina = Math.max(0, f.stamina - dt * (0.25 + L.tension * 0.3));
    } else {
      L.tension -= 0.6 * dt;
      // the fish swims off with it (close in, it stays up at the surface)
      L.x = Math.min(Math.max(L.x, this.camX + this.fieldW - 6), L.x + pull * 10 * this.zoom * dt);
      if (!L.close) L.y = Math.min(this.bottomAt(L.x) - 2, L.y + pull * 3 * this.zoom * dt);
      f.stamina = Math.max(0, f.stamina - dt * 0.05);
    }
    if (L.close && !diving) L.y = Math.max(S + 2, L.y - 8 * this.zoom * dt);
    L.tension = clamp(L.tension, 0, 1.05);
    // left alone, it swims off to the far side and slips the hook
    L.slack = !holding && L.x >= this.camX + this.fieldW - 8 ? (L.slack || 0) + dt : 0;
    if (L.slack > 2) return this.lose(L, f, 'away', 'It got away!');
    // the hook is in its mouth: nose on the bait, body trailing away from the shore
    f.x = L.x + f.pw / 2 - 1; f.y = L.y + 1; f.dir = -1; f.face = -1;
    if (L.tension >= 1) return this.lose(L, f, 'snap', 'Snap! It got away');
    if (L.x <= this.homeX + 6 && L.y <= S + 4) this.land(L, f);
  }

  /** A jump: a moment at the surface, then up in the air and back in. Reeling while it's up there can shake the hook loose. */
  stepJump(L, f, dt, holding, tier, heft) {
    const J = L.jump; const S = this.surface;
    L.tension = Math.max(0, L.tension - 0.5 * dt);
    if (J.phase === 'warn') {
      L.y = S + 2 + (Math.floor(this.t * 16) % 2); // it thrashes at the surface
      if (this.t - J.at >= JUMP_WARN) { J.phase = 'air'; J.at = this.t; this.pop('Jump!', L.x, S - 14, '#ffd43b', true); if (L === this.lines.kid) this.buzz = [30]; }
    } else {
      const k = Math.min(1, (this.t - J.at) / JUMP_AIR);
      if (holding) J.held += dt;
      L.x = J.x + 6 * this.zoom * k; L.y = S + 2 - Math.sin(Math.PI * k) * J.h;
      f.tilt = 0.8 * Math.cos(Math.PI * k);
      if (k >= 1) {
        f.tilt = 0; L.jump = null; L.y = S + 2; this.splash(L.x);
        if (this.r() < shakeChance(Math.min(1, J.held / JUMP_AIR), heft, tier)) return this.lose(L, f, 'jump', 'It shook the hook!');
      }
    }
    f.x = L.x + f.pw / 2 - 1; f.y = L.y + 1; f.dir = -1; f.face = -1;
  }

  /** The fish is off: the line snapped, it swam off, or it shook the hook in a jump. */
  lose(L, f, why, msg) {
    this.pop(msg, why === 'away' ? L.x - 10 : L.x, L.y - 6, '#ff8787', true);
    f.tilt = 0; this.spook(f); L.state = 'idle'; L.fish = null; L.jump = null; L.dive = 0; L.lostTo = why;
  }

  land(L, f) {
    L.state = 'idle'; L.fish = null; f.gone = true;
    const c = { who: L.who === this.kid ? 'kid' : 'vis', name: f.name, inches: f.inches, lb: f.lb, cls: sizeClass(this.speciesKey(f.likeKey), f.lb), kind: f.likeKey, pic: f.pic, at: this.t, points: pointsFor(f.kind, f.size), rare: f.kind === 'special', holiday: f.kind === 'holiday', deep: f.kind === 'deep' };
    this.points[c.who] += c.points;
    this.catches.push(c);
    if (c.who === 'kid') {
      this.showCatch = c; this.sound = 'goal';
      const got = this.onCatch?.({ kind: f.likeKey, size: f.inches, lb: f.lb, points: c.points, map: this.map });
      if (got === 'first' || got === 'record') { c.record = got; this.records += 1; }
    }
    this.pop(c.who === 'kid' ? `+${c.points}` : `${this.vis.name}: ${f.name} +${c.points}`, c.who === 'kid' ? L.who.x + 10 : this.camX + this.fieldW / 2, this.surface - 30, '#b2f2bb', true);
    L.who.brain.set({ ...HAPPY, valence: 1, arousal: 0.8 });
  }

  splash(x) { this.splashes = (this.splashes || []).concat({ x, at: this.t }); }

  pop(text, x, y, color, big) { addPop(this, text, x, y, color, big, Infinity); }

  // ---------- the visitor fishes too ----------
  stepAI(dt) {
    const L = this.lines.vis;
    if (L.state === 'idle' && this.t > this.ai.next && this.left > 3) { L.bait = BAITS[Math.floor(this.r() * 3)]; this.startCast(L); this.ai.release = this.t + 0.4 + this.r() * 1.2; }
    if (L.state === 'aim' && this.t >= this.ai.release) { this.cast(L); this.ai.reelAt = this.t + 2 + this.r() * 3; }
    let holding = false;
    if (L.state === 'water') {
      if (this.t > this.ai.reelAt) { holding = true; if (this.t > this.ai.reelAt + 0.6 + this.r() * 0.2) this.ai.reelAt = this.t + 1 + this.r() * 2; }
      if (this.r() < dt * 0.4) this.twitch(L);
    }
    if (L.state === 'snag') holding = true;
    if (L.state === 'fight') holding = L.tension < 0.75 && !(L.jump && L.jump.phase === 'air');
    this.stepLine(L, dt, holding);
    if (L.state === 'idle' && this.ai.wasOut) this.ai.next = this.t + 3 + this.r() * 4;
    this.ai.wasOut = L.state !== 'idle';
  }

  // ---------- input ----------
  onButton(x, y) { const b = this.button; return Math.hypot(x - b.x, y - b.y) <= b.r + 2; }

  /** The boat's two row buttons, bottom left (on the screen, not in the lake): [] without a boat. */
  rowButtons() {
    if (!this.boat) return [];
    const r = 11; const y = this.vH - r - 4;
    return [{ dir: -1, x: r + 4, y, r }, { dir: 1, x: 3 * r + 10, y, r }];
  }

  /** The row button at x, y (screen game pixels), or null. */
  rowButtonAt(x, y) { return this.rowButtons().find((b) => Math.hypot(x - b.x, y - b.y) <= b.r + 2) || null; }

  /** Whether the boat can row now: only with the kid's line in (a bait in the water stays where it is). */
  canRow() { return this.boat && this.phase !== 'over' && this.lines.kid.state === 'idle'; }

  /** Press a row button: row that way while it's held (dir -1 toward the shore, 1 out to the deep). */
  startRow(dir) {
    if (!this.canRow()) {
      if (this.phase !== 'over') this.pop('Reel in first, then row!', this.homeX + 4, this.surface - 16, '#ffd43b');
      return;
    }
    this.row = dir;
  }

  /** The boat glides toward the speed the kid rows at, and the buddies ride along. */
  stepBoat(dt) {
    if (!this.boat) return;
    if (!this.canRow()) this.row = 0;
    const D = this.D;
    const want = this.row * ROW_SPEED * D;
    const ease = ROW_EASE * D * dt;
    this.boatV += clamp(want - this.boatV, -ease, ease);
    const was = this.camX;
    this.camX = clamp(this.camX + this.boatV * dt, this.camMin, this.camMax);
    if (this.camX === this.camMin || this.camX === this.camMax) this.boatV = 0; // bumped the end
    if (this.row) this.stroke += dt * 1.4; // strokes of the oars (in turns)
    else if (this.stroke % 1) this.stroke = Math.min(Math.ceil(this.stroke), this.stroke + dt * 1.4); // finish the stroke
    const moved = this.camX - was;
    if (!moved) return;
    for (const p of [this.kid, this.vis]) { p.x += moved; p.tx += moved; if (p.home) p.home[0] += moved; }
  }

  /** How deep the water is under the boat: 'shore', 'shallow', 'deep' (the view reaches past the drop-off) or 'over' (the boat is over it). */
  get waterUnder() {
    if (!this.boat) return 'shore';
    if (this.homeX + 6 >= this.deepX) return 'over';
    return this.camX + this.fieldW > this.deepX + 20 ? 'deep' : 'shallow';
  }

  /** Tap a bait chip to switch bait (only with the line in). */
  tapBait(x, y) {
    const i = this.chips().findIndex((c) => x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h);
    if (i < 0) return false;
    if (this.lines.kid.state === 'idle') this.bait = BAITS[i];
    return true;
  }

  chips() {
    const w = 14; const gap = 2; const x0 = Math.round(this.vW / 2 - (3 * w + 2 * gap) / 2);
    return BAITS.map((b, i) => ({ bait: b, x: x0 + i * (w + gap), y: 3, w, h: 12 }));
  }

  tap(x, y) {
    const L = this.lines.kid;
    if (this.phase === 'over') { if (this.t - this.overAt > 1.2) this.restart(); return; }
    // the boat's row buttons (rowing before the first cast doesn't start the clock)
    const rb = this.rowButtonAt(x, y);
    if (rb) { this.startRow(rb.dir); return; }
    if (this.phase === 'ready') {
      if (this.locked) return;
      if (this.tapBait(x, y)) return;
      this.phase = 'play'; // the first tap starts the clock (and casts)
    }
    if (this.tapBait(x, y)) return;
    if (this.left <= 0 && (L.state === 'idle' || L.state === 'aim')) return;
    // with the line in: CAST, then tap again to let go. With the line out: tap twitches, hold reels (the button too).
    if (L.state === 'idle') { L.bait = this.bait; this.startCast(L); return; }
    if (L.state === 'aim') { this.cast(L); return; }
    if (L.state === 'air') return;
    this.press();
  }

  press() { const L = this.lines.kid; L.held = true; L.downAt = this.t; }

  /** A finger that slides while it holds changes nothing: it just goes on reeling. */
  drag() {}

  release() {
    const L = this.lines.kid;
    this.row = 0;
    if (!L.held) return;
    L.held = false;
    if (this.t - L.downAt < HOLD) this.twitch(L);
  }

  // ---------- the clock ----------
  /** Time's up: the session ends once any fish on the kid's line is landed or lost. */
  finish() {
    this.phase = 'over'; this.overAt = this.t;
    for (const L of Object.values(this.lines)) { if (L.fish) this.spook(L.fish); L.state = 'idle'; L.fish = null; L.held = false; }
    this.newBest = this.points.kid > this.best;
    if (this.newBest) this.best = this.points.kid;
    this.showCatch = null;
  }

  restart() {
    this.phase = 'ready'; this.left = GAME_SECONDS; this.overtime = 0; this.points = { kid: 0, vis: 0 }; this.catches = []; this.newBest = false; this.records = 0;
    this.resetEvent();
    this.deepAt = this.rollDeep();
    this.ai.next = this.t + 2;
  }

  step(dt) {
    this.t += dt;
    if (this.phase !== 'play') { this.stepBoat(dt); this.stepFish(dt); for (const p of [this.kid, this.vis]) p.move(dt); this.pops = this.pops.filter((p) => this.t - p.at < 1.4); return; }
    this.left = Math.max(0, this.left - dt);
    const L = this.lines.kid;
    // time's up: a fish on the line still gets landed (or lost). A big one hooked far out takes a
    // kid 15 to 20 s to reel in (more with a long cast from the boat), so the cap is only there in
    // case a fight never ends (Taylor, 2026-11-27: the game cut off a big fish mid-reel at 15 s)
    if (this.left <= 0 && (L.state !== 'fight' || (this.overtime = (this.overtime || 0) + dt) > OVERTIME)) { this.finish(); return; }
    const holding = L.held && this.t - L.downAt >= HOLD;
    this.stepLine(L, dt, holding);
    this.stepBoat(dt);
    this.stepAI(dt);
    this.stepEvent(dt);
    this.stepFish(dt);
    for (const p of [this.kid, this.vis]) p.move(dt);
    this.pops = this.pops.filter((p) => this.t - p.at < 1.4);
    if (this.showCatch && this.t - this.showCatch.at > 2.6) this.showCatch = null;
  }

  // ---------- drawing ----------
  draw(ctx) {
    const Z = this.Z;
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // Lava Lake's rumble shakes the view a little
    const shake = this.eventOn && this.ev.look === 'shake' && this.t - this.event.on < 2.5 ? Math.round(Math.sin(this.t * 60) * 2) : 0;
    const cam = Math.round(this.camX * Z); // the view follows the boat, in whole fine pixels
    // the sky and the far hills move less than the lake does, and the clouds drift across them
    const far = Math.round(this.camX * Z * PAR);
    const FWv = this.fieldW * Z; const span = this.cloudSpan;
    ctx.drawImage(this.sky, -far + shake, 0);
    skyLife(ctx, this.live, this.t, -far + shake, FWv, this.surface * Z);
    for (const c of this.clouds) ctx.drawImage(c.pic, Math.round(((((c.x + this.t * c.v) % span) + span) % span) - c.pic.width - far) + shake, c.y);
    ctx.drawImage(this.field, -cam + shake, 0);
    fieldLife(ctx, this.live, this.t, -cam + shake, FWv);
    ctx.setTransform(Z, 0, 0, Z, -cam + shake, 0); // game pixels from here on
    const P = (col, a, b, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(a / Z, b / Z, w / Z, h / Z); };
    // fish
    const paintFish = (f) => {
      const cx = Math.round(f.x * Z) / Z; const y = Math.round((f.y - f.ph / 2) * Z) / Z;
      ctx.save();
      // a jumping fish tilts nose up on the way out and nose down on the way back in, turning about its mouth
      if (f.tilt) { const mx = cx - f.pw / 2 + 1; ctx.translate(mx, f.y); ctx.rotate(Math.round(f.tilt * 4) / 4); ctx.translate(-mx, -f.y); }
      if ((f.face ?? f.dir) > 0) { ctx.translate(cx * 2, 0); ctx.scale(-1, 1); }
      ctx.drawImage(f.pic, cx - f.pw / 2, y, f.pw, f.ph);
      ctx.restore();
    };
    const up = (f) => f.state === 'hooked' && f.y - f.ph / 2 < this.surface; // jumping, or up at the surface: drawn over the water's top
    for (const f of this.fish) if (!up(f)) paintFish(f);
    this.drawEvent(ctx);
    this.drawWeeds(ctx);
    this.drawTop(ctx);
    for (const f of this.fish) if (up(f)) paintFish(f);
    if (this.boat) this.drawBuoy(ctx);
    // splashes: drops thrown up on both sides
    for (const s of this.splashes || []) {
      const a = (this.t - s.at) / 0.5; if (a > 1) continue;
      const sx = Math.round(s.x * Z); const FS = this.surface * Z;
      for (const [dx, hgt] of [[-6, 8], [-3, 11], [0, 13], [3, 11], [6, 8]]) {
        const up = Math.round(hgt * Math.sin(Math.PI * a));
        P('#ffffff', sx + Math.round(dx * (1 + a)), FS - up, 1, 2);
      }
      P('rgba(255,255,255,0.7)', sx - 8 - Math.round(a * 6), FS, 16 + Math.round(a * 12), 1);
    }
    // buddies (in the boat: between its far side and its near side)
    if (this.boat) this.drawBoat(ctx, 'back');
    // (the visitor's line runs out behind the kid's buddy, who stands in front)
    for (const p of [this.vis, this.kid]) { p.paint(this.t); p.draw(ctx); if (p === this.vis) this.drawLine(ctx, this.lines.vis); }
    if (this.boat) this.drawBoat(ctx, 'front');
    this.drawLine(ctx, this.lines.kid);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** The rowboat the buddies stand in, side on: its far rim and inside ('back'), then the hull ('front'). */
  drawBoat(ctx, part) {
    const Z = this.Z;
    const x0 = Math.round((this.homeX - 44) * Z); const len = 50 * Z; const top = (this.surface - 5) * Z;
    const P = (col, a, b, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(a / Z, b / Z, w / Z, h / Z); };
    const rowing = this.row !== 0 || this.stroke % 1 > 0;
    paintBoat(P, x0, top, len, Z, part, this.t, rowing ? this.stroke : null);
    if (part !== 'front' || Math.abs(this.boatV) < 1) return;
    // a wake behind the boat: little white curls on the water, more the faster it goes
    const wl = top + 5 * Z; const back = this.boatV > 0 ? x0 - 3 * Z : x0 + len + 3 * Z; const dir = this.boatV > 0 ? -1 : 1;
    const n = Math.min(5, 1 + Math.round(Math.abs(this.boatV) / (this.D * ROW_SPEED) * 4));
    for (let i = 0; i < n; i += 1) {
      const k = ((this.t * 1.6 + i / n) % 1);
      const wx = back + dir * Math.round((2 + k * 16) * Z); const ww = Math.max(Z, Math.round((1 - k) * 4 * Z));
      P(`rgba(255,255,255,${(0.9 * (1 - k)).toFixed(2)})`, wx, wl + (i % 2) * Z, ww, 1);
    }
  }

  /** A red and white buoy bobbing over the drop-off: past it is the deep water. */
  drawBuoy(ctx) {
    const Z = this.Z;
    const P = (col, a, b, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(a / Z, b / Z, w / Z, h / Z); };
    const bx = Math.round(this.deepX * Z); const bob = Math.sin(this.t * 2.2) > 0 ? 0 : Z; const by = this.surface * Z + bob;
    // the float: a ball striped red and white, half in the water, a pole with a little flag
    P(INK, bx - 4 * Z - 1, by - 5 * Z - 1, 8 * Z + 2, 7 * Z + 2);
    for (let j = 0; j < 7 * Z; j += 1) P(Math.floor(j / (2 * Z)) % 2 ? '#ffffff' : '#e03131', bx - 4 * Z, by - 5 * Z + j, 8 * Z, 1);
    P('rgba(255,255,255,0.5)', bx - 3 * Z, by - 4 * Z, Z, 2 * Z);
    P(INK, bx - 1, by - 13 * Z, Z + 2, 8 * Z); P('#e9ecef', bx, by - 13 * Z, Z, 8 * Z);
    const wave = Math.sin(this.t * 5) > 0 ? 0 : Z;
    P(INK, bx + Z, by - 13 * Z - 1, 5 * Z + 1, 4 * Z + 2); P('#ffd43b', bx + Z, by - 13 * Z, 5 * Z - wave, 4 * Z);
    // ripples where it sits
    P('rgba(255,255,255,0.8)', bx - 7 * Z + bob, this.surface * Z + 1, 2 * Z, 1); P('rgba(255,255,255,0.8)', bx + 5 * Z - bob, this.surface * Z + 1, 2 * Z, 1);
  }

  drawLine(ctx, L) {
    const Z = this.Z;
    const P = (col, a, b) => { ctx.fillStyle = col; ctx.fillRect(a / Z, b / Z, 1 / Z, 1 / Z); };
    const col = L === this.lines.kid ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.6)';
    if (L.state === 'idle' || L.state === 'aim') {
      const [rx, ry] = this.rodTip(L.who);
      for (let k = 0; k < 4 * Z; k += 1) P(col, rx * Z, ry * Z + k);
      ctx.drawImage(this.baitPics[L === this.lines.kid ? this.bait : L.bait], rx - 3, ry + 3, 6, 6);
      return;
    }
    const [rx, ry] = this.rodTip(L.who);
    const bx = Math.round(L.x); const by = Math.round(L.y);
    const tight = L.state === 'fight' || (L === this.lines.kid && L.held);
    const sag = tight ? 0 : L.state === 'air' ? 0 : 6;
    const n = Math.max(8, Math.round(Math.hypot(bx - rx, by - ry) * Z));
    for (let i = 0; i <= n; i += 1) {
      const k = i / n;
      const lx = rx + (bx - rx) * k; let ly = ry + (by - ry) * k + Math.sin(Math.PI * k) * sag;
      if (ly > this.surface && L.state !== 'air' && lx < bx) ly = Math.max(ly, this.surface);
      ly = Math.min(ly, lx <= this.bankX ? this.surface - 3 : this.bedAt(lx)); // over the bank, not through it
      P(col, Math.round(lx * Z), Math.round(ly * Z));
    }
    if (L.state !== 'fight') ctx.drawImage(this.baitPics[L.bait], bx - 3, by - 3, 6, 6);
    if (L.state === 'snag' && Math.floor(this.t * 4) % 2) { ctx.fillStyle = '#ffa94d'; ctx.fillRect(bx - 1, by - 6, 1, 2); ctx.fillRect(bx + 2, by - 6, 1, 2); }
  }

  /**
   * The boat's row buttons (bottom left) and a little map of the lake over them: the shore, the
   * shallows, the deep water past the buoy, the boat, and the part of the lake on screen.
   */
  drawRowing(ctx, S, u, text) {
    const can = this.canRow();
    for (const b of this.rowButtons()) {
      const x = b.x * S; const y = b.y * S; const r = b.r * S;
      const end = b.dir < 0 ? this.camX <= this.camMin : this.camX >= this.camMax;
      const on = this.row === b.dir;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = on ? '#8b5a2b' : can && !end ? 'rgba(201,138,75,0.92)' : 'rgba(73,80,87,0.55)'; ctx.fill();
      ctx.lineWidth = S; ctx.strokeStyle = '#1b1430'; ctx.stroke();
      // an arrow
      const a = r * 0.5;
      ctx.beginPath(); ctx.moveTo(x + b.dir * a, y); ctx.lineTo(x - b.dir * a * 0.6, y - a * 0.9); ctx.lineTo(x - b.dir * a * 0.6, y + a * 0.9); ctx.closePath();
      ctx.fillStyle = can && !end ? '#ffffff' : '#ced4da'; ctx.fill(); ctx.lineWidth = S * 0.6; ctx.stroke();
    }
    const [lb, rb] = this.rowButtons();
    text('row', ((lb.x + rb.x) / 2) * S, (lb.y - lb.r - 2.5) * S, u * 0.9, '#ffffff');
    // the lake map, above the buttons
    const mx = (lb.x - lb.r) * S; const mw = (rb.x + rb.r - lb.x + lb.r) * S; const mh = 3 * S; const my = (lb.y - lb.r - 10) * S;
    const fx = (wx) => mx + clamp((wx - this.bankX) / (this.W - this.bankX), 0, 1) * mw;
    ctx.fillStyle = '#1b1430'; ctx.fillRect(mx - S * 0.6, my - S * 0.6, mw + S * 1.2, mh + S * 1.2);
    ctx.fillStyle = '#74c0fc'; ctx.fillRect(mx, my, fx(this.deepX) - mx, mh);
    ctx.fillStyle = '#1c3d6e'; ctx.fillRect(fx(this.deepX), my, mx + mw - fx(this.deepX), mh);
    ctx.fillStyle = '#e03131'; ctx.fillRect(fx(this.deepX) - S * 0.4, my - S, S * 0.8, mh + 2 * S); // the buoy
    // the part of the lake on screen
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = S * 0.5;
    ctx.strokeRect(fx(this.camX), my - S * 0.9, fx(this.camX + this.fieldW) - fx(this.camX), mh + S * 1.8);
    // the boat
    const bx = fx(this.homeX - 20);
    ctx.fillStyle = '#1b1430'; ctx.fillRect(bx - 2.4 * S, my - 2.6 * S, 4.8 * S, 2.4 * S);
    ctx.fillStyle = '#c98a4b'; ctx.fillRect(bx - 2 * S, my - 2.2 * S, 4 * S, 1.6 * S);
    const where = this.waterUnder;
    if (where !== 'shallow') text(where === 'over' ? 'Deep water!' : 'Deep water ahead', mx + mw / 2, my - 4.5 * S, u * 0.85, '#74c0fc');
  }

  drawHud(ctx, scale) {
    // S: screen pixels for each screen game pixel (buttons, chips, text);
    // k: screen pixels for each lake pixel (the lake may be zoomed out), and X/Y to place things in the lake
    const S = scale; const W = this.vW * S; const k = S / this.zoom;
    const cam = Math.round(this.camX * this.Z) / this.Z;
    const X = (x) => (x - cam) * k; const Y = (y) => y * k; const SY = Y(this.surface);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const text = (s, x, y, px, color = '#ffffff', rim = true) => {
      ctx.font = `${Math.round(px)}px "Jersey 10", monospace`;
      ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, px / 7); ctx.strokeStyle = '#1b1430';
      if (rim) ctx.strokeText(s, x, y);
      ctx.fillStyle = color; ctx.fillText(s, x, y);
    };
    const u = S * 4;
    const L = this.lines.kid;
    // bait chips
    const out = L.state !== 'idle';
    for (const c of this.chips()) {
      const on = c.bait === this.bait;
      ctx.fillStyle = on ? '#ffd43b' : out ? 'rgba(73,80,87,0.6)' : 'rgba(255,255,255,0.85)';
      ctx.fillRect(c.x * S, c.y * S, c.w * S, c.h * S);
      ctx.lineWidth = S * 0.6; ctx.strokeStyle = '#1b1430'; ctx.strokeRect(c.x * S, c.y * S, c.w * S, c.h * S);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.baitPics[c.bait], (c.x + 4) * S, (c.y + 1) * S, 6 * S, 6 * S);
      // long names shrink to fit the chip
      const nm = this.baitName[c.bait]; let fs = u * 0.75;
      ctx.font = `${Math.round(fs)}px "Jersey 10", monospace`;
      const tw = ctx.measureText(nm).width; if (tw > (c.w - 1.5) * S) fs *= ((c.w - 1.5) * S) / tw;
      text(nm, (c.x + c.w / 2) * S, (c.y + 9.5) * S, fs, on ? '#1b1430' : '#ffffff', !on); // (dark words on the gold chip need no dark rim)
    }
    // clock
    const secs = Math.ceil(this.left);
    text(`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`, W / 2, (this.chips()[0].y + 16) * S, u * 1.3, secs <= 10 && this.phase === 'play' ? '#ff8787' : '#e9ecef');
    // the lake's event, while it's on
    if (this.eventOn && this.phase === 'play') text(`${this.ev.name}! ${Math.ceil(this.event.off - this.t)} s`, W / 2, Y(this.H) - u * 1.6, u * 1.5, '#ffd43b'); // along the bottom, off the water's surface
    // points
    const ch0 = this.chips()[0]; const ch2 = this.chips()[2];
    ctx.textAlign = 'right'; text(`${this.kid.name} ${this.points.kid}`, (ch0.x - 3) * S, (ch0.y + 6) * S, u * 1.5, '#ffd43b');
    ctx.textAlign = 'left'; text(`${this.vis.name} ${this.points.vis}`, (ch2.x + ch2.w + 3) * S, (ch2.y + 6) * S, u * 1.5, '#ffffff');
    ctx.textAlign = 'center';
    // the spot's name
    ctx.textAlign = 'right'; text(this.spot.name, W - u * 1.2, SY - 4 * S, u * 1.2, '#ffffff'); ctx.textAlign = 'center';

    // cast button
    const bt = this.button; const bx = bt.x * S; const by = bt.y * S; const br = bt.r * S;
    const label = L.state === 'idle' ? 'CAST' : L.state === 'aim' ? 'CAST!' : L.state === 'snag' ? 'YANK' : 'REEL';
    ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle = L.state === 'aim' ? '#e8590c' : L.state === 'idle' ? '#fd7e14' : (L.held ? '#1c7ed6' : 'rgba(28,126,214,0.55)'); ctx.fill();
    ctx.lineWidth = S; ctx.strokeStyle = '#1b1430'; ctx.stroke();
    text(label, bx, by, u * 1.25, '#ffffff');
    if (L.state === 'water' || L.state === 'fight') text('tap: twitch · hold: reel', bx - br - u * 0.5, by + br - u * 0.6, u * 0.8, '#ffffff');
    if (this.boat) this.drawRowing(ctx, S, u, text);

    // cast meter: red short, yellow medium, green far
    if (L.state === 'aim') {
      const m = this.meter(L);
      const mx = X(this.homeX) + 4 * S; const my = SY - 22 * S; const mw = u * 18; const mh = u * 1.6;
      drawMeter(ctx, (k) => this.zoneOf(k), m, mx, my, mw, mh, S);
      // the lake's hot spot: a gold bar over the part of the meter that lands in it
      const hot = this.hotSpot();
      if (hot) {
        ctx.fillStyle = Math.floor(this.t * 4) % 2 ? '#ffd43b' : '#fff3bf';
        for (let i = 0; i < 100; i += 1) if (Math.abs(this.landAt((i + 0.5) / 100) - hot.x) < hot.r * 0.8) ctx.fillRect(mx + (i * mw) / 100, my - u * 0.9, mw / 100 + 0.5, u * 0.6);
      }
      ctx.textAlign = 'left'; text('short', mx + u * 0.3, my + mh + u * 0.8, u * 0.8); ctx.textAlign = 'right'; text('far', mx + mw - u * 0.3, my + mh + u * 0.8, u * 0.8); ctx.textAlign = 'center';
    }
    // line tension while a fish is on
    if (L.state === 'fight') {
      const mx = bx - br * 0.5; const my = by - br - u * 9; const mw = br; const mh = u * 7;
      ctx.fillStyle = 'rgba(27,20,48,0.7)'; ctx.fillRect(mx, my, mw, mh);
      const k = clamp(L.tension, 0, 1);
      ctx.fillStyle = k > 0.8 ? '#fa5252' : k > 0.55 ? '#fcc419' : '#40c057';
      ctx.fillRect(mx + S, my + mh - k * (mh - 2 * S) - S, mw - 2 * S, k * (mh - 2 * S));
      ctx.lineWidth = S * 0.6; ctx.strokeStyle = '#1b1430'; ctx.strokeRect(mx, my, mw, mh);
      text('line', mx + mw / 2, my - u * 0.6, u * 0.8);
      if (k > 0.8 && Math.floor(this.t * 6) % 2) text('Let go!', W / 2, SY + 8 * S, u * 2, '#ff8787');
    }
    for (const p of this.pops) {
      const age = (this.t - p.at) / 1.4;
      ctx.globalAlpha = Math.min(1, (1 - age) * 3);
      let y = Y(p.y) - age * 8 * S;
      // the kid is casting: a word that would lie on the cast meter is said in the water below it, and stays there
      if (L.state === 'aim' && Math.abs(y - (SY - 18 * S)) < u * 3) p.low = true;
      if (p.low) y = SY + u * 1.8;
      text(p.text, clamp(X(p.x), 20 * S, W - 20 * S), y, u * (p.big ? 2 : 1.4), p.color);
      ctx.globalAlpha = 1;
    }
    // a catch: the fish up close
    const c = this.showCatch;
    if (c) {
      const cw = u * 26; const ch = u * 13; const cx = W / 2 - cw / 2; const cy = SY + 6 * S;
      ctx.fillStyle = 'rgba(27,20,48,0.88)'; ctx.fillRect(cx, cy, cw, ch);
      ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = S; ctx.strokeRect(cx, cy, cw, ch);
      if (c.deep) { // the deep water's giant: a deep blue frame inside the gold one
        ctx.strokeStyle = '#1864ab'; ctx.lineWidth = S * 1.2; ctx.strokeRect(cx + S * 1.4, cy + S * 1.4, cw - S * 2.8, ch - S * 2.8);
      }
      if (c.holiday) { // a December fish: a candy-cane frame
        ctx.lineWidth = S * 1.5; ctx.setLineDash([u * 0.8, u * 0.8]);
        ctx.strokeStyle = '#ffffff'; ctx.strokeRect(cx, cy, cw, ch);
        ctx.lineDashOffset = u * 0.8; ctx.strokeStyle = '#e03131'; ctx.strokeRect(cx, cy, cw, ch);
        ctx.setLineDash([]); ctx.lineDashOffset = 0;
      }
      const z = Math.min((cw * 0.6) / c.pic.width, (ch * 0.5) / c.pic.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(c.pic, W / 2 - (c.pic.width * z) / 2, cy + u * 1.2, c.pic.width * z, c.pic.height * z);
      text(`${c.who === 'kid' ? this.kid.name : this.vis.name} caught a ${c.name}!`, W / 2, cy + ch - u * 3.2, u * 1.6, '#ffd43b');
      text(`${fmtWeight(c.lb)}${c.cls ? ` · ${CLASSES[c.cls].name}${c.cls === 'trophy' ? '!' : ''}` : ''} · +${c.points} points${c.deep ? ' · GIANT FROM THE DEEP!' : c.rare ? ' · RARE!' : c.holiday ? ' · DECEMBER FISH!' : ''}`, W / 2, cy + ch - u * 1.3, u * 1.3, c.rare || c.holiday || c.deep ? '#ffd43b' : '#ffffff');
      // a new record for the fish book in the house: a ribbon across the card's corner
      if (c.record) {
        const label = c.record === 'first' ? 'NEW FISH!' : 'NEW RECORD!';
        const rw = u * (c.record === 'first' ? 9 : 11); const rh = u * 2;
        const rx = cx + cw - rw + u * 1; const ry = cy - u * 0.9;
        ctx.fillStyle = '#2f9e44'; ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeStyle = '#1b1430'; ctx.lineWidth = S * 0.6; ctx.strokeRect(rx, ry, rw, rh);
        text(label, rx + rw / 2, ry + rh / 2, u * 1.2, '#ffffff');
        if (Math.floor(this.t * 3) % 2) text(c.record === 'first' ? 'Added to your fish book!' : 'Your biggest one yet!', W / 2, cy + ch + u * 1.3, u * 1.2, '#b2f2bb');
      }
    }
    if (this.phase === 'ready' && Math.floor(this.t * 2) % 3) {
      text(this.locked ? "That's all our games today!" : 'Pick a bait, then tap CAST!', W / 2, SY + 10 * S, u * 1.8);
      if (this.boat && !this.locked) text('Hold the arrows to row out to deep water', W / 2, SY + 15 * S, u * 1.15, '#d0ebff');
    }
    if (this.phase === 'over' && this.t - this.overAt > 0.3) {
      const cy = SY + 22 * S;
      const bw = Math.min(W * 0.84, u * 34); const bh = u * 11;
      ctx.fillStyle = 'rgba(27,20,48,0.88)'; ctx.fillRect(W / 2 - bw / 2, cy - bh / 2, bw, bh);
      ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = S; ctx.strokeRect(W / 2 - bw / 2, cy - bh / 2, bw, bh);
      const mine = this.catches.filter((c) => c.who === 'kid');
      text(`Time's up! ${this.points.kid} points`, W / 2, cy - u * 3.2, u * 2.4, '#ffd43b');
      text(`${mine.length} fish${this.records ? ` · ${this.records} new in your fish book` : ''} · ${this.vis.name} got ${this.points.vis}`, W / 2, cy - u * 0.7, u * 1.4, '#e9ecef');
      text(this.newBest ? 'New best!' : `Best ${this.best} points`, W / 2, cy + u * 1.5, u * 1.6, this.newBest ? '#b2f2bb' : '#e9ecef');
      if (this.t - this.overAt > 1.2) text('Tap to fish again', W / 2, cy + u * 3.7, u * 1.3, '#ffffff');
    }
  }
}
