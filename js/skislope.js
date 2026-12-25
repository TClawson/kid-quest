// The ski race's slope, seen from behind the skier: one seeded run, the same for a seed (pure, no
// DOM). World units are game pixels: z runs down the hill (0 at the start, len at the finish
// line), x across it.
//
// The speed: a rider goes at the hill's pace (BASE_SPEED x the snow of the day x the map's speed)
// times a speed factor: 1.5, and 2 after five clean seconds (skirules.js). The hill is laid out for
// the top factor F = 2: every length along it that is a time in disguise (the spacing of gates,
// rows and patches, the chutes, the kickers' lines and clear landings, the look-aheads) is set for
// 2x, so at 1.5x things come a little slower. The bends' wavelengths grow with the root of F
// (livelier, not wilder); widths across the slope do not depend on it. The snow of the day makes
// the pace faster or slower; the hill's length follows it, so that a race lasts about as long on
// any day (things come a little more often on a fast one).
//
//   the piste      groomed, about 160 px wide, bending left and right and breathing in and out;
//                  deep snow beside it (slow), then the forest (a crash). Outside winter (and all
//                  year on the warm and pretend maps) it is the map's own ground with a band of
//                  snow winding down it (off the band x 0.72), made by snow machines in summer
//   on the piste   about once a second something to react to: rows of the hill's hazards with at
//                  least two ways through, single trees and clumps, gates of two flags, ten to
//                  twelve kickers (lines of two and three, big ones over a row of logs), patches
//                  of ice (fast, slippery) and deep powder (slow)
//   the shortcuts  three of the hill's six open each race (shortcutsFor): where one starts the
//                  piste swings away and a hidden chute goes straight on through the trees. Its way
//                  in is a gap in the forest's edge, special for each kind, with a sign in the
//                  shortcut's rarity color and its clue (tracks, a sign, a sparkle, a gap), which
//                  starts farther up the hill for better skis
//
// Where each map's own twist (COURSES[map].mech) lives: speed, air, drift and ramps are used here,
// width is the piste's (pw) and turn the grip (skirules.js). The finished hills' own twists:
//   walls   (Castle Hill, and Zion's Narrows) alleys: stretches where the piste runs between two stone walls, a funnel
//           from the forest's edge in to a gate arch, then narrower than the open piste with few
//           things inside, then a funnel back out; a wall scrapes like a chute's wall (slows once).
//           Never across a chute's way in, the chute itself or its way out. The walls are scenery
//           (`trees`); skirules.js keeps a rider inside them
//   gaps    (Glacier Run) crevasses: a blue crack across the whole hill with one snow bridge (two
//           poles mark it), a different place across the slope each time; before about every
//           third a kicker that clears it in the air. Into the crack is a tumble ("Whoa!")
//   tide    (Sunset Dunes) the tide's wet strip winding down the piste: firm wet sand, fast
//           (Shave Ice Mountain: syrup rivers instead, by turns key lime, hibiscus and orange)
//   vents, lava  (Cinder Cone) steam vents that throw you up, glowing lava to keep off
//   air     (Crater Rim, Golden Comet Trail: low gravity) a flight lasts air times as long and rises
//           gravity x air^2 as high: it floats. On the moon there are more kickers, anywhere on the piste
//   pads    (Rainbow Slide) boost pads lying on the piste, a burst once each; their lanes kept clear
//   wells   (Golden Comet Trail) gravity wells just beyond the piste's edge: within its reach a well
//           pulls the place toward it (like `drift`, read by skirules.js)
import { rng, hash, hillFor, hillSpeed, SNOW_KINDS, HILLS } from './slopes.js';
import { courseFor, skiGear, shortcutsFor } from './skicourses.js';

export const BASE_SPEED = 100; // pixels a second on a normal hill, at a speed factor of 1
export const HILL_F = 2; // the speed factor the hill is laid out for (the top one)
export const LEN1 = 3200; // at F = 1, in px: the hill is LEN1 x F x the map's len x the snow's speed
export const SECTIONS = [560, 1420, 2280]; // the chutes, at F = 1
export const LANE_HW = 10; // half a chute's width (the buddy seen from behind is 16 wide)
const SWING = 82; // how far the piste swings away from a chute
const MOUTH = 14; // where a chute's line meets the deep snow: this far short of the trees (riding the
// forest's edge, 6 px short of them, or the middle of the deep snow takes you in)
/** The kickers (game px): a ramp of len rising to h; the flight lasts air (x the map's) and rises rise over the lip. */
export const KICK = {
  kicker: { hw: 14, len: 14, h: 5, air: 0.42, rise: 12 },
  bigkick: { hw: 18, len: 20, h: 8, air: 0.8, rise: 20 },
};
/** The jump shortcut: a big ramp at the forest's edge, a flight over the tree tops, a clearing to land in. */
export const LAUNCH = { hw: 14, len: 26, h: 12, rise: 64, land: 15 };

/**
 * Each map's slope: what stands on it and how long it is. Every hill has its own things (a map
 * without a look here would use the meadow's trees, tinted to its palette). woods: the word for its forest; len: the hill's length (x LEN1 x F); skill: the
 * visitor's pace there; obstacle: what stands alone on the piste; forest, edge: the trees beyond
 * the deep snow and the row along it. On the map's own ground with a band of snow (outside winter)
 * a rider is slower where it dodges off the band: lenBand and skillBand are its length and the
 * visitor's pace there.
 */
const MEADOW = { woods: 'trees', len: 0.9, lenBand: 0.81, skill: 1, skillBand: 0.9, obstacle: ['pine', 'pine', 'clump'], forest: ['pine', 'pine', 'pine', 'pine', 'oak', 'bush'], edge: ['bush', 'pine', 'pine'] };
// (far: the rows from the fourth out, when the hill has its own; big: kinds kept away from the chutes;
// side: what lines a chute's two sides; under: what lies in a row under a big kicker's flight)
export const LOOKS = {
  'bg-meadow': { ...MEADOW, own: true },
  'bg-ocean': { woods: 'kelp', len: 0.87, lenBand: 0.87, skill: 0.965, skillBand: 0.935, own: true, obstacle: ['brain', 'fan', 'branch'], forest: ['kelp', 'kelp', 'branch', 'fan', 'brain', 'kelp'], edge: ['brain', 'anemone', 'kelp'] },
  'bg-castle': { woods: 'castle grounds', len: 0.9, lenBand: 0.84, skill: 1.01, skillBand: 0.92, own: true, obstacle: ['cypress', 'cypress', 'clump'], forest: ['cypress', 'oak', 'oak', 'haystack', 'oak', 'pennant'], edge: ['pennant', 'haystack', 'cypress', 'oak'], far: ['oak', 'oak', 'tower', 'oak', 'keep', 'oak'], big: ['tower', 'keep'], side: 'wall', under: 'stone' },
  'bg-fjord': { woods: 'spruce and ice', len: 0.9, lenBand: 0.9, skill: 1.03, skillBand: 1.03, own: true, obstacle: ['spruce', 'spruce', 'clump'], forest: ['spruce', 'spruce', 'spruce', 'serac', 'spruce', 'crag'], edge: ['spruce', 'iceblock', 'spruce'], far: ['spruce', 'serac', 'spruce', 'crag'], big: ['serac', 'crag'], side: 'icewall', under: 'snowdrift' },
  'bg-volcano': { woods: 'lava rock and ash', len: 0.9, lenBand: 0.84, skill: 1, skillBand: 0.95, own: true, obstacle: ['deadtree', 'spire', 'clump'], forest: ['deadtree', 'spire', 'fern', 'deadtree', 'palm', 'steam'], edge: ['fern', 'spire', 'deadtree', 'steam'], far: ['spire', 'deadtree', 'cone', 'spire'], big: ['cone'], hazards: ['lavarock', 'boulder', 'obsidian'], side: 'basaltwall', under: 'lavarock' },
  'bg-rainforest': { woods: 'kapoks and ferns', len: 0.9, lenBand: 0.88, skill: 1, skillBand: 0.966, own: true, obstacle: ['bigleaf', 'bigleaf', 'kapok'], forest: ['kapok', 'bigleaf', 'kapok', 'fern', 'vine', 'kapok'], edge: ['fern', 'bigleaf', 'vine', 'fern'], far: ['kapok', 'kapok', 'vine', 'kapok'], big: ['kapok'], side: 'rootwall', under: 'log' },
  'bg-west': { wind: true, woods: 'saguaros and red rock', len: 0.9, lenBand: 0.78, skill: 1, skillBand: 0.93, own: true, obstacle: ['saguaro', 'saguaro', 'clump'], forest: ['saguaro', 'sagebrush', 'saguaro', 'sagebrush', 'hoodoo', 'saguaro'], edge: ['sagebrush', 'saguaro', 'sagebrush'], far: ['butte', 'saguaro', 'hoodoo', 'sagebrush'], big: ['butte', 'hoodoo'], side: 'canyonwall', under: 'cowskull' },
  'bg-zion': { woods: 'cottonwoods', len: 0.9, lenBand: 0.84, skill: 1.01, skillBand: 0.92, own: true, obstacle: ['ponderosa', 'ponderosa', 'clump'], forest: ['ponderosa', 'cottonwood', 'juniper', 'cottonwood', 'ponderosa', 'goblin'], edge: ['juniper', 'goblin', 'cottonwood', 'ponderosa'], far: ['cottonwood', 'ponderosa', 'cliff', 'cottonwood', 'ponderosa'], big: ['cliff'], side: 'redwall', under: 'dinobone' },
  'bg-pirate': { woods: 'salt and palms', len: 0.9, lenBand: 0.9, skill: 0.98, skillBand: 0.98, own: true, obstacle: ['palm', 'saltheap', 'clump'], forest: ['palm', 'saltheap', 'palm', 'scrub', 'saltheap', 'palm'], edge: ['scrub', 'saltheap', 'flamingo'], far: ['saltheap', 'palm', 'windmill', 'saltheap'], big: ['windmill', 'saltheap'], side: 'saltwall', under: 'saltcart' },
  'bg-keys': { flavors: 3, woods: 'straws', len: 0.9, lenBand: 0.9, skill: 0.98, skillBand: 0.98, own: true, obstacle: ['straw', 'straw', 'clump'], forest: ['straw', 'parasol', 'straw', 'limeslice', 'straw', 'parasol'], edge: ['limeslice', 'parasol', 'straw'], far: ['parasol', 'scoop', 'straw', 'spoon'], big: ['scoop', 'spoon'], side: 'shavewall', under: 'limewedge' },
  'bg-sunset': { woods: 'palms', len: 0.9, lenBand: 0.86, skill: 0.95, skillBand: 0.95, own: true, obstacle: ['palm', 'palm', 'clump'], forest: ['palm', 'palm', 'dunegrass', 'palm', 'dunegrass', 'palm'], edge: ['dunegrass', 'umbrella', 'palm'], far: ['palm', 'hut', 'palm', 'dunegrass'], big: ['hut'], side: 'dunewall', under: 'driftwood' },
};
Object.assign(LOOKS, {
  'bg-space': { woods: 'crystals and landers', len: 0.9, lenBand: 0.87, skill: 0.97, skillBand: 0.97, own: true, obstacle: ['crystal', 'crystal', 'clump'], forest: ['crystal', 'crystal', 'dish', 'crystal', 'moonflag', 'crystal'], edge: ['crystal', 'moonflag', 'crystal'], far: ['crystal', 'lander', 'crystal', 'dish'], big: ['lander', 'dish'], side: 'regowall', under: 'moonrock' },
  'bg-rainbow': { woods: 'clouds and candy', len: 0.9, lenBand: 0.81, skill: 0.93, skillBand: 0.93, own: true, obstacle: ['lollipop', 'lollipop', 'clump'], forest: ['lollipop', 'mushroom', 'canetree', 'cloud', 'mushroom', 'lollipop'], edge: ['cloud', 'lollipop', 'mushroom'], far: ['cloud', 'bigcloud', 'mushroom', 'canetree'], big: ['bigcloud'], side: 'candywall', under: 'cloudpuff' },
  'bg-galaxy': { woods: 'stars and planets', len: 0.9, lenBand: 0.84, skill: 0.96, skillBand: 0.96, own: true, obstacle: ['starstalk', 'starstalk', 'clump'], forest: ['starstalk', 'planet', 'starstalk', 'comet', 'starstalk', 'planet'], edge: ['starstalk', 'comet', 'planet'], far: ['starstalk', 'bigplanet', 'comet', 'planet'], big: ['bigplanet'], side: 'starwall', under: 'ring' },
});
export const lookFor = (map) => LOOKS[map] || { ...MEADOW, own: false, skill: 0.96, skillBand: 0.96 };

/** Collision sizes (game px): r round the foot; hw a log's half length across the slope. Anything else: r 5. */
export const BODY = {
  rock: { r: 5 }, stump: { r: 4 }, log: { r: 3, hw: 11 }, pine: { r: 5 }, clump: { r: 9 },
  boulder: { r: 5 }, clam: { r: 5 }, urchin: { r: 4 }, brain: { r: 6 }, fan: { r: 5 }, branch: { r: 5 },
  post: { r: 3 },
  hay: { r: 6 }, stone: { r: 3, hw: 8 }, cypress: { r: 4 }, ice: { r: 5 }, snowdrift: { r: 3, hw: 9 }, spruce: { r: 5 },
  driftwood: { r: 3, hw: 9 }, crab: { r: 6 }, sandcastle: { r: 6 }, palm: { r: 4 },
  lavarock: { r: 3, hw: 9 }, obsidian: { r: 4 }, deadtree: { r: 4 }, spire: { r: 5 },
  root: { r: 5 }, puddle: { r: 6 }, bigleaf: { r: 5 }, kapok: { r: 7 },
  cactus: { r: 4 }, barrel: { r: 5 }, cowskull: { r: 3, hw: 7 }, saguaro: { r: 4 },
  cairn: { r: 4 }, redrock: { r: 5 }, dinobone: { r: 3, hw: 8 }, ponderosa: { r: 4 },
  crater: { r: 3, hw: 8 }, moonrock: { r: 5 }, antenna: { r: 3 }, crystal: { r: 4 },
  gumdrop: { r: 5 }, cloudpuff: { r: 3, hw: 9 }, candycane: { r: 4 }, lollipop: { r: 4 },
  saltblock: { r: 5 }, wheelbarrow: { r: 3, hw: 8 }, saltcart: { r: 3, hw: 9 }, saltheap: { r: 7 },
  cherry: { r: 5 }, limewedge: { r: 3, hw: 8 }, icecube: { r: 5 }, straw: { r: 4 },
  asteroid: { r: 5 }, starburst: { r: 4 }, ring: { r: 3, hw: 8 }, starstalk: { r: 4 },
};
/** Castle Hill's (and the Narrows') alleys (game px): the inner faces' half width, the funnel's length (x F), a wall's thickness, how close a rider's middle comes to a wall. */
export const ALLEY = { hw: 44, fun: 40, wall: 6, body: 6, step: 8 };
/** Glacier Run's crevasses: a crack this deep down the hill (half), its bridge's half width; the warning (s at 2x) in which a bridge can be reached from anywhere. */
export const CRACK = { hz: 6, bw: 14, warn: 1.5 };
/** Sunset Dunes' tide: the wet strip's half width (riding within it is fast: 1.15x). */
export const TIDE = { hw: 9, speed: 1.15 };
/** Cinder Cone's steam vents: a ring of stones this wide (half) whose steam throws you up, a kicker's flight x air; and its lava: a patch's half depth down the hill and half width (game px). */
export const VENT = { hw: 10, air: 1.4, rise: 18 };
export const LAVA = { rz: [26, 40], rx: [12, 19] };
/** Mudslide Gully's slippery mud: the line the buddy carves along follows the finger's place as a spring (om: how quick, 1/s; damp under 1: it swings past a little). */
export const MUD = { om: 2.1, damp: 0.4 };
/** Rainbow Slide's boost pads: a plate this long down the hill (half, x F) and wide (half); riding over it a burst (x 1.3) this long, once each ("Zoom!"); its lane clear for run (x F) after it. */
export const PAD = { rz: 15, hw: 13, burst: 0.8, run: 40 };
/** Golden Comet Trail's gravity wells, just beyond the piste's edge: the reach (half: across, and down the hill x F), the pull toward the well at its middle (px a second, less toward the rim), its dark core's half width. */
export const WELL = { rx: 48, rz: 34, pull: 62, core: 9 };
const body = (kind) => BODY[kind] || { r: 5 };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }; // 0 to 1 with no kink at either end
const lerp = (a, b, k) => a + (b - a) * k;

/**
 * The snow under the skis: full (all snow) in winter and on the glacier; otherwise the map's own
 * ground with a band of snow down it, thinner in spring and autumn, thinnest in summer (and all
 * year on the warm and pretend maps but in winter), when snow machines make it.
 */
export function snowOn(map, season) {
  const hill = hillFor(map, season, 'ski');
  const warm = !HILLS[hill.id]?.winter;
  const full = hill.snowy;
  const thin = season === 'summer' || (warm && season !== 'winter');
  return { hill, full, warm, bandHw: full ? 0 : thin ? 26 : 40, machines: !full && (season === 'summer' || warm) };
}

/**
 * A slope. o: { map (a background id), season, snow (the day's kind), tier (the kid's skis: what
 * opens and how far the clues reach), found (ids in the kid's book), seed, visTakes (which open
 * shortcut the visitor knows: 0-2, -1 none; by chance when left out), F, len (x the map's, for tuning) }.
 */
export function makeSlope(o = {}) {
  const F = o.F ?? HILL_F; const season = o.season || 'winter'; const snow = SNOW_KINDS[o.snow] ? o.snow : 'powder';
  const { hill, full, bandHw, machines: hasMachines } = snowOn(o.map, season);
  const map = hill.id; const look = lookFor(map); const course = courseFor(map); const mech = course.mech || {};
  const gear = skiGear(o.tier || 1);
  const r = rng(hash(`behind:${map}:${o.seed ?? 1}`));
  r();
  // the snow of the day: the surface's friction (all snow) or the band's snow kind, as today
  const sigma = full ? hillSpeed(hill, snow) : SNOW_KINDS[snow].speed;
  const pace = BASE_SPEED * sigma * (mech.speed || 1); // a rider's speed at factor 1 (x the skis')
  const LEN = Math.round(LEN1 * F * (o.len ?? (full ? look.len : look.lenBand)) * sigma); const Q = Math.sqrt(F); // lengths in time grow with F, the bends with its root
  const ph = Array.from({ length: 8 }, () => r() * 6.283);
  const L1 = (330 + r() * 90) * Q; const L2 = (120 + r() * 40) * Q;
  // the piste's half width and the deep snow beside it, breathing
  const W = mech.width || 1; // (the narrow castle's piste, the wide rainbow's)
  const pw = (z) => W * (80 + 14 * Math.sin(z / (230 * Q) + ph[2]) + 6 * Math.sin(z / (71 * Q) + ph[3]));
  const dw = (z) => 38 + 7 * Math.sin(z / (190 * Q) + ph[4]);
  const edge = (z) => pw(z) + dw(z);

  // ---------- the shortcuts: three of the six (today's shortcutsFor), on three sections ----------
  const picks = shortcutsFor(map, snow, o.tier || 1, o.found || new Set(), r);
  const visSlot = o.visTakes == null ? (r() < 0.35 ? Math.floor(r() * 3) : -1) : o.visTakes; // the visitor knows one now and then
  const zk = LEN / (LEN1 * F); // the sections spread over the hill's length
  const raw = SECTIONS.map((z0, i) => ({ i, z0: Math.round((z0 + (r() * 2 - 1) * 60) * F * zk), len: Math.round((380 + r() * 100) * F * sigma), side: r() < 0.5 ? -1 : 1, sc: picks[i], bend: 6 + r() * 10, wave: r() < 0.5 }));
  const inSec = (z, pad = 0) => raw.find((s) => z >= s.z0 - pad && z <= s.z0 + s.len + pad);
  // the big bends fade out where a shortcut runs, so the piste only swings away there; every join
  // is smooth (no kink), so that a buddy holding its place follows it
  // (a product of each section's fade: the nearest one's alone would kink halfway between two)
  const fade = (z) => {
    let f = 1;
    for (const s of raw) { if (z >= s.z0 && z <= s.z0 + s.len) return 0; f *= smooth(Math.min(Math.abs(z - s.z0), Math.abs(z - s.z0 - s.len)) / (160 * F)); }
    return f;
  };
  const bendAt = (z) => fade(z) * (92 * Math.sin(z / L1 + ph[0]) + 26 * Math.sin(z / L2 + ph[1])) * smooth(z / (260 * F));
  const center0 = bendAt;
  // the swing away from a chute: up and back down, gently at both ends
  const swing = (s, z) => { const u = (z - s.z0) / s.len; return u <= 0 || u >= 1 ? 0 : SWING * Math.sin(Math.PI * u) ** 2; };
  const center = (z) => {
    let c = bendAt(z);
    for (const s of raw) if (z >= s.z0 && z <= s.z0 + s.len) c -= s.side * swing(s, z);
    return c;
  };
  const sections = raw.map((s) => {
    const z1 = s.z0 + s.len;
    const xin = center0(s.z0) + s.side * (edge(s.z0) - MOUTH);
    const xout = center0(z1) + s.side * (edge(z1) - MOUTH);
    const kind = s.sc.kind;
    const bend = kind === 'jump' ? 0 : s.bend; // (the jump flies straight)
    const line = (z) => { const u = clamp((z - s.z0) / s.len, 0, 1); return lerp(xin, xout, u) + s.side * bend * Math.sin(Math.PI * u) + (s.wave && kind !== 'jump' ? s.side * 6 * Math.sin(2 * Math.PI * u) * Math.sin(Math.PI * u) : 0); };
    const out = { ...s, z1, kind, line, hw: LANE_HW, gate: s.z0 + Math.round(24 * F), vis: s.i === visSlot, posts: [], gully: null, launch: null };
    if (kind === 'tunnel') for (let k = 0; k < 3; k += 1) { const z = s.z0 + 110 * F + k * ((s.len - 190 * F) / 2); out.posts.push({ z, x: line(z) + (k % 2 ? 4 : -4) }); }
    if (kind === 'bridge') out.gully = { z0: s.z0 + Math.round(s.len * 0.25), z1: s.z0 + Math.round(s.len * 0.78), hw: 4 };
    if (kind === 'jump') {
      // the ramp just inside the way in; the landing clearing near the end, a little off the line
      // (steer in the air to come down in it)
      const lip = out.gate + Math.round(8 * F) + LAUNCH.len; const zl = z1 - Math.round(60 * F);
      out.launch = { z: lip, len: LAUNCH.len, h: LAUNCH.h, hw: LAUNCH.hw, rise: LAUNCH.rise, land: { z: zl, x: line(zl) + s.side * (4 + r() * 8), hw: LAUNCH.land } };
    }
    return out;
  });
  // the chute's half width at z: the log over the gully is narrower
  const laneHw = (s, z) => (s.gully && z >= s.gully.z0 && z <= s.gully.z1 ? s.gully.hw : s.hw);
  const rideLine = (s, z) => s.line(z) + 3 * Math.sin((z - s.z0) / (38 * F));
  // a place across the slope: 0 the middle, +-1 the piste's edges, +-2 the forest's (the deep snow
  // between), beyond that on at the deep snow's rate (for the camera and the chutes)
  const xAt = (a, z) => { const m = Math.abs(a); return center(z) + (m <= 1 ? a * pw(z) : Math.sign(a) * (pw(z) + (m - 1) * dw(z))); };
  const aAt = (x, z) => { const d = x - center(z); const p = pw(z); const m = Math.abs(d); return m <= p ? d / p : Math.sign(d) * (1 + (m - p) / dw(z)); };
  // how far a finger may take you: 6 px short of the first trees
  const limit = (z) => 2 - 6 / dw(z);

  // ---------- the map's twist, before anything else is placed on the piste ----------
  // (never across a chute's way in, from where a rider riding the forest's edge heads for it, to just
  // past its gate; nor where a chute comes back out)
  const nearMouth = (za, zb, before = 170, after = 60) => raw.some((s) => (zb > s.z0 - before * F && za < s.z0 + after * F) || (zb > s.z0 + s.len - 40 * F && za < s.z0 + s.len + 60 * F));
  // Castle Hill's alleys (and the Narrows): a funnel from the forest's edge (z0) in to the gate arch (za), walls to z1,
  // and a funnel back out to the forest's edge (ze), so that a rider held by a wall is let go gently
  const alleys = [];
  const wallOf = (a, z) => (z < a.za ? lerp(edge(z) - 2, a.hw, smooth((z - a.z0) / (a.za - a.z0))) : z <= a.z1 ? a.hw : lerp(a.hw, edge(z) - 2, smooth((z - a.z1) / (a.ze - a.z1))));
  // (nor where its walls, from the forest's edge in, would stand across a chute leaving the piste)
  const wallsCross = (a) => sections.some((s) => {
    for (let z = Math.max(a.z0, s.z0); z <= Math.min(a.ze, s.z1); z += 2 * F) {
      const w = wallOf(a, z);
      if (Math.abs(Math.abs(s.line(z) - center(z)) - (w + ALLEY.wall / 2)) < s.hw + ALLEY.wall / 2 + 4) return true;
    }
    return false;
  });
  if (mech.walls) {
    const FUN = ALLEY.fun * F;
    // (an alley may end a little closer to a way in than the rest of the twists: its funnel out
    // leads a rider along its wall to the forest's edge, from where it rides on to the gap)
    for (let z = 220 * F; z < LEN - 300 * F;) {
      const len = Math.round((90 + r() * 60) * F * sigma); const z0 = Math.round(z); const za = z0 + FUN; const z1 = za + len;
      const a = { i: alleys.length, z0, za, z1, ze: z1 + FUN, hw: ALLEY.hw, hit: new Set() };
      if (a.ze > LEN - 200 * F) break;
      if (nearMouth(z0, a.ze, 100) || wallsCross(a)) { z += 10 * F; continue; }
      alleys.push(a);
      z = a.ze + (160 + r() * 160) * F * sigma;
    }
  }
  const alleyAt = (z, pad = 0) => { for (const a of alleys) if (z >= a.z0 - pad && z <= a.ze + pad) return a; return null; };
  /** The walls' inner faces' half width at z (Infinity outside an alley): from the forest's edge in, the alley's, back out. */
  const wallAt = (z) => { const a = alleyAt(z); return a ? wallOf(a, z) : Infinity; };
  // Glacier Run's crevasses: each with its bridge somewhere else across the slope than the last one's
  const cracks = [];
  if (mech.gaps) {
    let last = 0;
    for (let z = 430 * F; z < LEN - 260 * F;) {
      if (nearMouth(z - 60 * F, z + 20 * F, 40)) { z += 20 * F; continue; }
      let a = 0; for (let k = 0; k < 8; k += 1) { a = (r() * 2 - 1) * 0.72; if (Math.abs(a - last) > 0.5) break; }
      last = a;
      // (a little before a chute's way in, the crack stops at the piste's edge on the chute's side:
      // the way along the forest's edge to the gap stays open)
      const s = raw.find((q) => z > q.z0 - 170 * F && z < q.z0);
      cracks.push({ i: cracks.length, z: Math.round(z), bx: center(z) + a * (pw(z) - 10), bw: CRACK.bw, jump: false, lo: s?.side < 0 ? -1.08 : -2, hi: s?.side > 0 ? 1.08 : 2 });
      z += (240 + r() * 130) * F * sigma;
    }
  }
  const nearCrack = (za, zb) => cracks.some((q) => q.z > za && q.z < zb);
  // Sunset Dunes' tide: the wet strip winds down the piste (and across the snow band)
  // (at(z, c, w): the piste's middle and half width at z, when they are known already)
  const tide = mech.tide ? { hw: TIDE.hw, speed: TIDE.speed, at: (z, c = center(z), w = pw(z)) => c + (w - TIDE.hw - 4) * Math.sin(z / (190 * Q) + ph[6]) } : null;
  // (Shave Ice Mountain: a syrup river; its flavor changes six times on the way down: 0 key lime, 1 hibiscus, 2 orange)
  if (tide && look.flavors) tide.flavor = (z) => clamp(Math.floor(z / (LEN / (2 * look.flavors))), 0, 2 * look.flavors - 1) % look.flavors;
  /** Nothing of the piste's own (rows, gates, patches, kickers) in an alley's funnel or round a crack. */
  const twistFree = (za, zb) => !alleys.some((a) => (zb > a.z0 - 30 * F && za < a.za + 24 * F) || (zb > a.z1 - 10 * F && za < a.ze + 10 * F)) && !nearCrack(za - 20 * F, zb + 70 * F);

  // ---------- on the piste ----------
  const things = []; // drawn and (most) hit: { z, x, kind, v, r, hw, role }
  const gates = []; const kickers = []; const patches = []; const decals = []; const zones = [];
  const near = (z, x, list, d, dz = d) => list.some((q) => Math.abs(q.z - z) < dz && Math.abs(q.x - x) < d + (q.hw || 0));
  const spd = pace * F; // the top speed, that the hill is laid out for
  const vHi = spd * 1.4; const vLo = spd * 0.8; const vMid = spd * 1.1; // a fast and a slow rider, for where flights end
  const air1 = mech.air || 1;
  // (low gravity, Crater Rim's and the comet trail's: a flight that lasts air1 times as long rises
  // gravity x air1 squared as high: it climbs a little slower and comes down slower, as a ball thrown
  // up there would. The moon's long flights also come more often, and its kickers, of moon dust, stand
  // anywhere on the piste: side by side, two lanes to choose from)
  const lowG = hill.gravity < 0.7; const float = lowG ? hill.gravity * air1 * air1 : 1; const moon = lowG && air1 >= 2;
  // in a kicker's lane, from its ramp to 0.6 s after the longest landing: nothing else to hit
  const inZone = (z, x, pad) => zones.some((q) => z > q.z0 && z < q.z1 && Math.abs(x - q.x) < q.hw + pad);
  const onPiste = (x, z, m) => Math.abs(x - center(z)) <= pw(z) - m;
  const hazards = look.hazards || hill.hazards; // (Cinder Cone's vents are its twist, not a thing to hit)
  const hazard = () => hazards[Math.floor(r() * hazards.length)];
  const logKind = look.under || (hazards.includes('log') ? 'log' : null); // (a row under a big kicker: logs where the hill has them)


  // ---------- kickers: ten to twelve a race (one about every 3.5 s), worth aiming for ----------
  //   single  a kicker with one of the hill's hazards under its flight
  //   big     a big kicker: a higher lip, a long flight ("Big air!") over a row of them
  //   double, triple  kickers in one line, each where a clean landing from the one before puts a
  //           fast rider (a slower one lands a little short and rides up it)
  const more = clamp((mech.ramps ?? 1.2) / 1.2, 1, 1.5); // the hills with more jumps get a few more
  const want = Math.round((10 + Math.floor(r() * 3)) * more);
  // before about every third crevasse, a kicker whose flight clears it (a second way across)
  // (in each three, the middle one's if the piste lets it fly straight there, else the last's, else the first's)
  let pre = 0;
  for (let g3 = 0; g3 * 3 + 1 < cracks.length; g3 += 1) for (const q of [1, 2, 0].map((j) => cracks[g3 * 3 + j]).filter(Boolean)) {
    if (cracks.some((c) => c.jump && Math.floor(c.i / 3) === g3)) break;
    const K = KICK.kicker; const air = K.air * air1; const lz = Math.round(q.z - 0.42 * vLo * air);
    const zz0 = lz - K.len - 12 * F; const zl = lz + vHi * air + 10; const zz1 = zl + 0.6 * vMid;
    if (raw.some((sc) => zl > sc.z0 - 70 * F && zz0 < sc.z0 + 40 * F) || cracks.some((c) => c !== q && c.z > zz0 - 30 * F && c.z < zz1 + 30 * F)) continue;
    for (let tries = 0; tries < 12; tries += 1) {
      const x = center(lz) + (r() * 2 - 1) * (pw(lz) - K.hw - 8);
      if (Math.abs(x - q.bx) < K.hw + q.bw + 20) continue;
      let ok = onPiste(x, lz - K.len, K.hw + 4) && onPiste(x, lz, K.hw + 4);
      for (let z = lz; z <= zl && ok; z += 8) ok = onPiste(x, z, 14);
      if (!ok) continue;
      kickers.push({ z: lz, x, hw: K.hw, len: K.len, h: K.h, air, rise: K.rise * float, big: false, group: null, n: 0, of: 1, crack: q.i });
      things.push({ z: lz - K.len, x, kind: 'kicker', role: 'kicker' });
      zones.push({ z0: zz0, z1: zz1, x, hw: K.hw, lips: [lz] });
      q.jump = true; pre += 1;
      break;
    }
  }
  // (the moon: more lines, mostly triples, where one long flight's room holds three; fewer big ones)
  const bigs = (moon ? 1 : 2) + (mech.carts || 0) + (r() < 0.4 ? 1 : 0);
  const combos = moon ? [3, 3, 3, r() < 0.5 ? 3 : 2] : [2, r() < 0.5 ? 3 : 2];
  const events = [...Array(bigs).fill(1).map(() => ({ type: 'bigkick', n: 1 })), ...combos.map((n) => ({ type: 'kicker', n }))];
  for (let k = bigs + combos.reduce((a, b) => a + b, 0) + pre; k < want; k += 1) events.push({ type: 'kicker', n: 1 });
  for (let i = events.length - 1; i > 0; i -= 1) { const j = Math.floor(r() * (i + 1)); [events[i], events[j]] = [events[j], events[i]]; }
  const zA = 380 * F; const zB = LEN - 260 * F; const slot = (zB - zA) / events.length;
  const place = (ev, zc) => {
    const K = KICK[ev.type]; const air = K.air * air1;
    const gap = vHi * air + K.len + 6; // lip to lip in a line
    const zr = Math.round(0.5 * vLo * air); // the big kicker's row, after the lip
    for (const dz of [0, 0.12, -0.12, 0.25, -0.25, 0.4, -0.4, 0.55, -0.55]) {
      const z1 = Math.round(zc + dz * slot);
      const lips = Array.from({ length: ev.n }, (_, i) => z1 + i * gap);
      const zz0 = z1 - K.len - 12 * F; const zl = lips[ev.n - 1] + vHi * air + 10; const zz1 = zl + 0.6 * vMid;
      if (zz0 < zA - 100 * F || zz1 > LEN - 150 * F) continue;
      // no landing at a chute's mouth, and clear of the other kickers' lanes (and of the walls and the cracks)
      if (raw.some((sc) => zl > sc.z0 - 70 * F && zz0 < sc.z0 + 40 * F)) continue;
      if (nearCrack(zz0 - 30 * F, zz1 + 30 * F)) continue;
      // (in an alley no big kicker; a kicker's lane between the walls, past the gate)
      const al = alleys.find((a) => zz0 < a.ze + 20 * F && zz1 > a.z0 - 20 * F);
      if (al && (ev.type !== 'kicker' || zz0 < al.za || alleys.some((b) => b !== al && zz1 > b.z0 - 20 * F && zz0 < b.ze))) continue;
      const busy = zones.filter((q) => zz1 > q.z0 - 8 * F && zz0 < q.z1 + 8 * F);
      if (busy.length > (moon ? 2 : 1)) continue;
      for (let tries = 0; tries < (moon ? 14 : 8); tries += 1) {
        // (on the snow band where there is one: a kicker is made of snow)
        let x = full || moon ? center(z1) + (r() * 2 - 1) * (pw(z1) - K.hw - 8) : snowAt(z1) + (r() * 2 - 1) * Math.max(0, bandHw - K.hw * 0.5);
        // (in an alley near its middle: the hazard under the flight leaves a way past on each side)
        if (al) x = center(z1) + clamp(x - center(z1), -(al.hw - K.hw - 20), al.hw - K.hw - 20);
        // side by side with another kicker's lane only when well apart (you choose one)
        if (busy.some((q) => Math.abs(q.x - x) < q.hw + K.hw + 40)) continue;
        // the ramps on the groomed snow, the flights and the landings well inside it
        let ok = lips.every((lz) => onPiste(x, lz - K.len, K.hw + 4) && onPiste(x, lz, K.hw + 4));
        for (let z = z1; z <= zl && ok; z += 8) ok = onPiste(x, z, 14) && Math.abs(x - center(z)) <= wallAt(z) - K.hw - 8;
        if (ok && ev.type === 'bigkick') ok = onPiste(x, z1 + zr, 36);
        if (!ok) continue;
        const group = ev.n > 1 ? kickers.length : null;
        lips.forEach((lz, i) => {
          kickers.push({ z: lz, x, hw: K.hw, len: K.len, h: K.h, air, rise: K.rise * float, big: ev.type === 'bigkick', group, n: i, of: ev.n });
          things.push({ z: lz - K.len, x, kind: ev.type, role: 'kicker' });
          if (ev.type === 'bigkick') { // a row across a third of the piste, under the flight
            if (logKind) for (const d of [-22, 0, 22]) things.push({ z: lz + zr + (d ? 1 : 0), x: x + d, kind: logKind, v: Math.floor(r() * 3), ...body(logKind), role: 'hazard', fly: true });
            else for (let k = -2; k <= 2; k += 1) { const kind = hazards[(k + 2) % hazards.length]; things.push({ z: lz + zr + (k % 2 ? 2 : 0), x: x + k * 11, kind, v: Math.floor(r() * 3), ...body(kind), role: 'hazard', fly: true }); }
          } else { // one of the hill's hazards under the flight (in an alley, a way past it on each side)
            const kind = hazard(); const b = body(kind); const hz = lz + Math.round(18 * F);
            const room = al ? al.hw - ALLEY.body - 8 - (b.r + (b.hw || 0) + 3.5) - 0.5 : Infinity;
            things.push({ z: hz, x: center(hz) + clamp(x - center(hz), -room, room), kind, v: Math.floor(r() * 3), ...b, role: 'hazard', fly: true });
          }
        });
        zones.push({ z0: zz0, z1: zz1, x, hw: K.hw, lips, air });
        return true;
      }
    }
    return false;
  };
  // the big ones and the lines first (they need the most room), then the singles to make up the count
  const order = events.map((ev, i) => [ev, i]).sort((a, b) => (b[0].type === 'bigkick' || b[0].n > 1) - (a[0].type === 'bigkick' || a[0].n > 1));
  for (const [ev, i] of order) {
    if (ev.n === 1 && ev.type === 'kicker' && kickers.length >= want) continue;
    if (place(ev, zA + (i + 0.5) * slot)) continue;
    for (let k = 0; k < 30; k += 1) if (place(ev, zA + r() * (zB - zA))) break;
  }
  for (let k = 0; k < 120 && kickers.length < want; k += 1) place({ type: 'kicker', n: 1 }, zA + r() * (zB - zA));

  // ---------- Cinder Cone: steam vents and lava, where the kickers leave room ----------
  // a vent about every 280 px (x F) anywhere on the piste: over its middle, a free jump ("Steam lift!",
  // a kicker's flight x 1.4); every other one has a lava patch under its flight, flown over on purpose
  // and ending well short of the slowest landing. More lava lies on its own between: never on a
  // kicker's ramp or in a landing (under a single kicker's flight it may), at a chute's way in or on a
  // gate, and the row it lies in has nothing else (so there are always two ways past it)
  const vents = []; const lava = [];
  const lavaIn = (za, zb, x, hw) => lava.some((q) => q.z + q.rz > za && q.z - q.rz < zb && Math.abs(q.x - x) < q.rx + hw);
  if (mech.vents) {
    const air = KICK.kicker.air * VENT.air * air1; const fly = vLo * air;
    for (let z = 420 * F; z < LEN - 320 * F;) {
      const zl = z + vHi * air + 10; const zz0 = z - 12 * F; const zz1 = zl + 0.6 * vMid;
      if (raw.some((sc) => zl > sc.z0 - 70 * F && zz0 < sc.z0 + 40 * F) || raw.some((sc) => zz1 > sc.z0 + sc.len - 40 * F && zz0 < sc.z0 + sc.len + 40 * F)) { z += 20 * F; continue; }
      const busy = zones.filter((q) => zz1 > q.z0 - 8 * F && zz0 < q.z1 + 8 * F);
      let x = null;
      for (let k = 0; k < 12 && x == null; k += 1) {
        const t = center(z) + (r() * 2 - 1) * (pw(z) - VENT.hw - 14);
        if (busy.some((q) => Math.abs(q.x - t) < q.hw + VENT.hw + 20)) continue; // (beside a kicker's lane only apart: you choose one)
        let ok = true; for (let zz = z; zz <= zl && ok; zz += 8) ok = onPiste(t, zz, VENT.hw + 8);
        if (ok) x = t;
      }
      if (x == null) { z += 20 * F; continue; }
      const v = { z: Math.round(z), x, hw: VENT.hw, len: 0, h: 0, air, rise: VENT.rise * float, big: false, group: null, n: 0, of: 1, vent: vents.length };
      vents.push(v);
      things.push({ z: v.z, x, kind: 'vent', v: vents.length % 2, role: 'vent' });
      zones.push({ z0: zz0, z1: zz1, x, hw: VENT.hw, lips: [v.z], air });
      if (mech.lava && vents.length % 2 === 1) lava.push({ z: Math.round(v.z + fly * 0.34), x, rz: Math.round(fly * 0.24), rx: VENT.hw + 5, fly: v.vent, seed: Math.floor(r() * 999) });
      z += (165 + r() * 80) * F * sigma;
    }
  }
  if (mech.lava) {
    for (let z = 360 * F; z < LEN - 220 * F; z += (90 + r() * 70) * F * sigma) {
      const rz = Math.round((LAVA.rz[0] + r() * (LAVA.rz[1] - LAVA.rz[0])) * F / 2); const rx = Math.round(LAVA.rx[0] + r() * (LAVA.rx[1] - LAVA.rx[0]));
      if (nearMouth(z - rz - 20 * F, z + rz + 20 * F) || lava.some((q) => Math.abs(q.z - z) < q.rz + rz + 60 * F)) continue;
      for (let k = 0; k < 8; k += 1) {
        const x = center(z) + (r() * 2 - 1) * (pw(z) - rx - 18);
        if (zones.some((q) => z + rz > q.z0 - 8 * F && z - rz < q.z1 + 8 * F && Math.abs(q.x - x) < q.hw + rx + 10 && !(q.lips.length === 1 && z - rz > q.lips[0] + 6 && z + rz < q.lips[0] + 0.75 * vLo * q.air))) continue;
        lava.push({ z: Math.round(z), x, rz, rx, fly: null, seed: Math.floor(r() * 999) });
        break;
      }
    }
    lava.sort((a, b) => a.z - b.z);
  }
  // ---------- Golden Comet Trail: gravity wells just beyond the piste's edge ----------
  // about every three seconds at 2x, on either side; within its reach (an ellipse, long down the hill)
  // a rider's place is pulled toward it, on the ground (skirules.js: a flight is never bent off its clear
  // landing). Not just before a chute's way in, nor where a chute comes back out
  const wells = [];
  if (mech.wells) {
    for (let z = 420 * F; z < LEN - 300 * F;) {
      const rz = WELL.rz * F;
      if (nearMouth(z - rz, z + rz, 110)) { z += 24 * F; continue; }
      const side = r() < 0.5 ? -1 : 1; const zw = Math.round(z); const x = center(zw) + side * (pw(zw) + 6);
      wells.push({ i: wells.length, z: zw, x, side, rx: WELL.rx, rz, seed: Math.floor(r() * 999) });
      z += (170 + r() * 110) * F * sigma;
    }
  }
  /** A row here would lie beside lava: it is left out (the lava is that row's thing). */
  const byLava = (z, pad = 12) => lava.some((q) => Math.abs(q.z - z) < q.rz + pad);

  // gates: every 180 to 240 px (x F); not in front of a kicker (its flags would hide it)
  const gs = Math.sqrt(sigma); // (a fast snow spreads things a little)
  for (let z = 180 * F; z < LEN - 120 * F; z += (180 + r() * 60) * F * gs) {
    let x = null;
    if (!twistFree(z - 20 * F, z + 10 * F)) continue;
    const al = alleyAt(z); // (in an alley: well inside its walls)
    for (let k = 0; k < 12 && x == null; k += 1) {
      let t = (full ? center(z) : snowAt(z)) + (r() * 2 - 1) * (full ? pw(z) - 34 : Math.max(4, bandHw - 10));
      if (al) t = center(z) + clamp(t - center(z), -(al.hw - 18), al.hw - 18);
      const q = zones.find((w) => z > w.z0 - (w.pad ? 24 : 50) * F && z < w.z1 + 10 * F && Math.abs(t - w.x) < w.hw + 22); // (a pad hides behind a gate less than a kicker)
      if (lavaIn(z - 20 * F, z + 20 * F, t, 22)) continue;
      if (!q) x = t; else if (k % 4 === 3) z = q.z1 + 12 * F; // no room beside it: just after it
    }
    if (x == null || z >= LEN - 120 * F) continue;
    const g = { z, x, hw: 10, i: gates.length };
    gates.push(g);
    things.push({ z, x: x - g.hw, kind: 'flag', side: 1, gate: g.i, role: 'gate' }, { z, x: x + g.hw, kind: 'flag', side: -1, gate: g.i, role: 'gate' });
  }
  // ---------- Rainbow Slide: boost pads, where the kickers and the gates leave room ----------
  // a pad about every second and a quarter at 2x, on the piste (on the snow band or beside it, where there
  // is one): a plate of glowing chevrons lying flat; riding over it, a burst ("Zoom!", once each,
  // skirules.js). Its lane is kept clear like a kicker's: nothing to hit on it, or for a little after it
  const pads = [];
  if (mech.pads) {
    for (let z = 330 * F; z < LEN - 260 * F;) {
      const z0 = Math.round(z - (PAD.rz + 6) * F); const z1 = Math.round(z + (PAD.rz + PAD.run) * F);
      let x = null;
      for (let k = 0; k < 12 && x == null; k += 1) {
        const c = center(z); const w = pw(z) - PAD.hw - 16;
        const t = clamp(full ? c + (r() * 2 - 1) * w : snowAt(z) + (r() * 2 - 1) * (bandHw + 22), c - w, c + w);
        if (zones.some((q) => z1 > q.z0 && z0 < q.z1 && Math.abs(q.x - t) < q.hw + PAD.hw + 4)) continue; // (beside a kicker's lane, not in it)
        if (things.some((q) => q.r != null && q.z > z0 - 12 && q.z < z1 && Math.abs(q.x - t) < PAD.hw + q.r + (q.hw || 0) + 6)) continue; // (nor by the row under a big one's flight)
        if (gates.some((g) => Math.abs(g.z - z) < PAD.rz * F + 10 && Math.abs(Math.abs(g.x - t) - g.hw) < PAD.hw + 3)) continue; // (between a gate's flags, or clear of them)
        let ok = true; for (let zz = z0; zz <= z1 && ok; zz += 8) ok = onPiste(t, zz, PAD.hw + 4);
        if (ok) x = t;
      }
      if (x == null) { z += 24 * F; continue; }
      pads.push({ i: pads.length, z: Math.round(z), x, rz: PAD.rz * F, hw: PAD.hw });
      zones.push({ z0, z1, x, hw: PAD.hw, lips: [], pad: true });
      z += (90 + r() * 60) * F * sigma;
    }
  }
  // rows of hazards, single trees and clumps, about every 100 px (x F): always two ways through
  for (let z = 240 * F; z < LEN - 140 * F; z += ((78 + r() * 40) * F * gs) / Math.sqrt(mech.speed || 1)) {
    const sec = inSec(z, 30 * F);
    const c = center(z); const h = pw(z) - 10;
    const roll = r();
    const n0 = things.length;
    const al = alleyAt(z, 10 * F);
    if (!twistFree(z - 12, z + 12) || byLava(z)) continue; // (the way to a crack's bridge, an alley's gate: clear; lava is its row's thing)
    if (al) { // between the walls: one thing at most, well inside, every other row
      if (roll < 0.5 || z > al.z1 - 10 * F) continue;
      const kind = roll < 0.75 ? hazard() : look.obstacle[0]; const b = body(kind);
      const room = al.hw - ALLEY.body - 8 - (b.r + (b.hw || 0) + 3.5); // two ways through: one on each side
      const x = c + (r() * 2 - 1) * room;
      if (!near(z, x, gates, 22, 22 * F) && !inZone(z, x, 14 + (b.hw || 0))) things.push({ z, x, kind, v: Math.floor(r() * 3), ...b, role: roll < 0.75 ? 'hazard' : 'tree' });
      continue;
    }
    if (roll < 0.45) { // a row of two or three with gaps between
      const n = 2 + Math.floor(r() * 2);
      const xs = [];
      for (let k = 0; k < 12 && xs.length < n; k += 1) {
        const x = c + (r() * 2 - 1) * h;
        if (xs.every((q) => Math.abs(q - x) > 40) && !near(z, x, gates, 22, 22 * F) && !inZone(z, x, 14)) xs.push(x);
      }
      for (const x of xs) {
        const kind = hazard(); const zz = z + (r() * 2 - 1) * 8; const v = Math.floor(r() * 3);
        if (body(kind).hw && inZone(zz, x, 14 + body(kind).hw)) continue; // (a log is long: clear of a kicker's lane end to end)
        things.push({ z: zz, x, kind, v, ...body(kind), role: 'hazard' });
      }
    } else { // a tree or a clump of trees standing on the piste
      const x = c + (r() * 2 - 1) * (h - 8);
      if (near(z, x, gates, 26, 26 * F) || inZone(z, x, 24)) continue;
      const kind = look.obstacle[Math.floor(r() * look.obstacle.length)];
      if (kind === 'clump') { // two or three trees close together
        const n = 2 + Math.floor(r() * 2);
        for (let k = 0; k < n; k += 1) things.push({ z: z + (r() * 2 - 1) * 7, x: x + (k - (n - 1) / 2) * 9 + (r() - 0.5) * 3, kind: look.forest[0], v: Math.floor(r() * 3), r: 5, role: 'tree' });
      } else things.push({ z, x, kind, v: Math.floor(r() * 3), ...body(kind), role: 'tree' });
      patches.push({ kind: 'shadow', z: z - 4, x: x + 10, rz: 9, rx: 13 });
    }
    if (sec && Math.abs(z - sec.z0) < 50 * F) things.length = n0; // keep the way to a chute clear
  }
  // patches on the piste: ice (fast, slippery) and deep powder (slow)
  for (let z = 500 * F; z < LEN - 300 * F; z += (420 + r() * 380) * F * sigma) {
    const kind = r() < 0.55 ? 'ice' : 'powder';
    const x = center(z) + (r() * 2 - 1) * (pw(z) - 40);
    const q = { kind, z, x, rz: (50 + r() * 40) * F, rx: 18 + r() * 12, seed: Math.floor(r() * 999) };
    if (!twistFree(z - q.rz, z + q.rz) || alleyAt(z, q.rz) || byLava(z, q.rz + 10 * F)) continue;
    patches.push(q);
  }

  // ---------- each chute's way in: the sign in its rarity's color, and its clue ----------
  const reach = gear.clue; // better skis: the clue starts farther up the hill
  const clueFrom = (s, d) => s.z0 - d * F * reach;
  for (const s of sections) {
    const zb = s.z0 + 40 * F;
    const from = (z) => center(z) + s.side * (pw(z) - 6);
    const clue = s.sc.clue;
    if (clue === 'tracks' || clue === 'sparkle') {
      // little paired prints (or glints) from the piste across the deep snow into the gap
      const za = clueFrom(s, clue === 'tracks' ? 90 : 50);
      for (let z = za, k = 0; z < zb; z += 7, k += 1) {
        const u = (z - za) / (zb - za);
        const x = lerp(from(za), s.line(Math.max(z, s.z0)), u * u * (3 - 2 * u)) + Math.sin(k * 1.7) * 1.2;
        if (clue === 'tracks') decals.push({ kind: 'print', z, x: x + (k % 2 ? 1.5 : -1.5) });
        else if (k % 2 === 0) decals.push({ kind: 'glint', z, x, k });
      }
    }
    if (clue === 'sign') {
      // a little wooden sign on the piste's edge, pointing to the gap, farther up for better skis
      const z = clueFrom(s, 70);
      things.push({ z, x: center(z) + s.side * (pw(z) + 8), kind: 'sign', side: s.side, rarity: s.sc.rarity, role: 'clue' });
    }
    if (clue === 'gap') {
      // the light through the gap: pale streaks across the deep snow toward it
      for (let z = clueFrom(s, 50), k = 0; z < s.gate; z += 9, k += 1) decals.push({ kind: 'light', z, x: from(z) + s.side * (6 + (k % 3) * 5), k });
    }
    // every way in: a wooden arrow sign in the shortcut's color (bronze, blue, gold) on the gap's far
    // post, just past the mouth, facing you as you come down the piste
    const zs = s.gate + Math.round(16 * F);
    things.push({ z: zs, x: s.line(zs) - s.side * (s.hw + 7), kind: 'sign', side: s.side, rarity: s.sc.rarity || 'common', role: 'clue' });
    if (clue === 'sparkle') for (let k = 0; k < 7; k += 1) decals.push({ kind: 'glint', z: s.z0 + k * 9, x: s.line(s.z0 + k * 9) + (k % 3 - 1) * 4, k });
    // the way in itself (skiart.js paints one for each shortcut): over the gap, at the gate
    things.push({ z: s.gate, x: s.line(s.gate), kind: 'wayin', id: s.sc.id, sk: s.kind, side: s.side, role: 'wayin' });
    for (const p of s.posts) things.push({ z: p.z, x: p.x, kind: 'post', r: 3, role: 'post', lane: s.i });
    if (s.launch) {
      const L = s.launch;
      things.push({ z: L.z - L.len, x: s.line(L.z), kind: 'launch', id: s.sc.id, role: 'kicker', lane: s.i });
      // the landing clearing: a ring on the snow and two flags
      decals.push({ kind: 'ring', z: L.land.z, x: L.land.x, rz: L.land.hw, k: 0 });
      things.push({ z: L.land.z, x: L.land.x - L.land.hw - 2, kind: 'flag', side: 1, gate: -1, role: 'land', lane: s.i }, { z: L.land.z, x: L.land.x + L.land.hw + 2, kind: 'flag', side: -1, gate: -1, role: 'land', lane: s.i });
    }
  }

  // ---------- the forest: rows of trees from the deep snow's edge outward ----------
  const trees = [];
  const STEPZ = 20; const STEPX = 19;
  for (const side of [-1, 1]) {
    for (let z = -300; z < LEN + 1400; z += STEPZ) {
      const c = center(z); const e = edge(z);
      const sec = sections.find((s) => s.side === side && z > s.z0 - 40 * F && z < s.z1 + 60 * F);
      const deep = sec ? Math.max(e + 62, side * (sec.line(z) - c) + 64) : e + 62;
      for (let off = e + 7, row = 0; off < deep + 60; off += row < 3 ? STEPX : STEPX * 1.5, row += 1) {
        if (row >= 3 && (z / STEPZ) % 2 === 1 && off > deep) continue; // the far rows thinner
        const jz = z + (r() - 0.5) * STEPZ * 0.8; const jo = off + (r() - 0.5) * STEPX * 0.7;
        const x = center(jz) + side * jo;
        // the chutes run through the trees: keep their corridor (and their way in and out) open; the
        // jump's is open only at its ramp and round its landing clearing (you fly over the rest)
        const s2 = sections.find((s) => jz > s.z0 - 30 * F && jz < s.z1 + 30 * F);
        if (s2) {
          const lx = s2.line(clamp(jz, s2.z0, s2.z1)); const L = s2.launch;
          const open = !L || jz < L.z + 30 * F || jz > L.land.z - 40;
          if (open && Math.abs(x - lx) < 25) continue;
          if (L && Math.hypot((jz - L.land.z) / 1.6, x - L.land.x) < 34) continue;
        }
        // the gap clue: the trees along the edge step back from the gap
        const g2 = sections.find((s) => s.sc.clue === 'gap' && s.side === side && jz > clueFrom(s, 50) && jz < s.gate);
        if (g2 && row < 2) continue;
        if (jo < edge(jz) + 4) continue;
        const list = row === 0 ? look.edge : row >= 3 && look.far ? look.far : look.forest;
        let kind = list[Math.floor(r() * list.length)];
        // (the big far things stand away from the chutes; a chute with its own sides has no trees against them)
        if (look.big?.includes(kind) && sections.some((s) => jz > s.z0 - 60 * F && jz < s.z1 + 60 * F && Math.abs(x - s.line(clamp(jz, s.z0, s.z1))) < 70)) kind = look.forest[1];
        if (look.side && s2 && !s2.launch && Math.abs(x - s2.line(clamp(jz, s2.z0, s2.z1))) < 34) { r(); continue; }
        trees.push({ z: jz, x, kind, v: Math.floor(r() * 3), row });
      }
    }
  }
  // a chute's own sides (stone walls, ice walls, dune banks) where it runs through the trees
  if (look.side) for (const s of sections) {
    if (s.launch) continue;
    for (let z = s.gate + 6 * F, k = 0; z < s.z1 - 4; z += 10, k += 1) {
      const lx = s.line(z);
      if (Math.abs(lx - center(z)) < edge(z) + 10) continue; // (only among the trees)
      for (const side of [-1, 1]) trees.push({ z, x: lx + side * (s.hw + 7), kind: look.side, v: (side < 0 ? 0 : 1) + 2 * (k % 2), row: -2 });
    }
  }
  // the alleys' walls: the funnel's from the forest's edge in, then straight, then back out; torches
  // and banners on them; a gate arch where the alley proper begins
  for (const a of alleys) {
    for (let z = a.z0, k = 0; z <= a.ze; z += z < a.za || z > a.z1 ? 5 : ALLEY.step, k += 1) {
      const w = wallAt(z) + ALLEY.wall / 2; const c = center(z);
      for (const side of [-1, 1]) {
        const deco = z >= a.za + 12 && z < a.z1 - 12 ? (k + (side > 0 ? 3 : 0)) % 9 : -1;
        const kind = deco === 0 ? 'torch' : deco === 5 ? 'wallflag' : 'wall';
        trees.push({ z, x: c + side * w, kind, v: (side < 0 ? 0 : 1) + (kind === 'wall' ? 2 * (k % 2) : 0), row: -3 });
      }
    }
    trees.push({ z: a.za, x: center(a.za), kind: 'gatearch', v: 0, row: -3 });
  }
  // the crevasses' bridges: a pole with a little flag at each side
  for (const q of cracks) for (const side of [-1, 1]) trees.push({ z: q.z - 3, x: q.bx + side * (q.bw + 2), kind: 'wand', v: side < 0 ? 0 : 1, row: -4 });
  // Red Rock Dunes' wind: before each section (where it turns), a flag on each edge of the piste
  // streaming the way it will blow there, and two at the finish; tumbleweeds rolling across with it
  // (the view rolls them; they hit nothing)
  const windAt = (z) => (Math.floor(z / (600 * F)) % 2 ? 1 : -1) * (mech.drift || 0);
  const weeds = [];
  if (look.wind && mech.drift) {
    for (let zt = 0; zt < LEN; zt += 600 * F) {
      const z = Math.max(40 * F, zt - 60 * F); const v = windAt(zt + 1) > 0 ? 1 : 0;
      for (const side of [-1, 1]) {
        if (sections.some((sc) => sc.side === side && z > sc.z0 - 60 * F && z < sc.z1 + 60 * F)) continue;
        trees.push({ z, x: center(z) + side * (pw(z) + 9), kind: 'windflag', v, row: -4 });
      }
      for (let k = 0; k < 2; k += 1) weeds.push({ z: Math.round(zt + (60 + k * 150 + r() * 60) * F), ph: r(), sp: 0.8 + r() * 0.4 });
    }
    const v = windAt(LEN) > 0 ? 1 : 0;
    for (const side of [-1, 1]) trees.push({ z: LEN + 6, x: center(LEN) + side * (pw(LEN) + 14), kind: 'windflag', v, row: -4 });
  }
  // the start and the finish: a banner across the piste at the line
  const fin = { z: LEN, x: center(LEN), hw: pw(LEN) + 6 };
  things.push({ z: LEN, x: fin.x - fin.hw, kind: 'finpost', role: 'finish' }, { z: LEN, x: fin.x + fin.hw, kind: 'finpost', role: 'finish' }, { z: LEN, x: fin.x, kind: 'banner', role: 'finish' });

  // ---------- the snow band down the map's own ground (outside winter), and its machines ----------
  // (in an alley the band keeps between the walls)
  // (c, w: the piste's middle and half width at z, when they are known already)
  function snowAt(z, c = center(z), w = pw(z)) {
    if (full) return c;
    const d = (w - bandHw - 6) * Math.sin(z / (150 * Q) + ph[5]); const m = wallAt(z) - bandHw - 4;
    return c + clamp(d, -Math.max(0, m), Math.max(0, m));
  }
  const machines = [];
  if (hasMachines) for (let z = 150 * F; z < LEN - 60 * F; z += (210 + r() * 80) * F) {
    if (inSec(z, 40 * F) || alleyAt(z, 30 * F)) continue;
    const side = snowAt(z) > center(z) ? 1 : -1; // beside the band, on the near edge of the piste
    const x = center(z) + side * (pw(z) + 6);
    machines.push({ z, x, side });
    things.push({ z, x, kind: 'machine', side, role: 'machine' });
  }
  kickers.push(...vents); // (a vent is a kicker without a ramp: its steam throws you up)
  things.sort((a, b) => a.z - b.z); trees.sort((a, b) => a.z - b.z); decals.sort((a, b) => a.z - b.z);
  patches.sort((a, b) => (a.z - a.rz) - (b.z - b.rz));

  return {
    map, hill, look, course, mech, season, snow, full, band: !full, bandHw, seed: o.seed, F, len: LEN, sigma,
    center, center0, pw, dw, edge, xAt, aAt, limit, sections, laneHw, rideLine, inSec,
    things, trees, gates, kickers, zones, patches, decals, fin, machines,
    alleys, alleyAt, wallAt, cracks, tide, vents, lava, weeds, windAt, pads, wells, float, grav: hill.gravity < 0.7 ? hill.gravity : 1, turn: mech.turn || 1,
    snowAt, pace, speed: spd, drift: mech.drift || 0, slip: hill.surface === 'mud', grip: SNOW_KINDS[snow].grip, air: air1, skill: full ? look.skill : look.skillBand,
    zEnd: LEN + 1400,
  };
}
