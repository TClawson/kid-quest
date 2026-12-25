// The photo train: a 110 second ride through the kid's map with a camera (Taylor, 2026-11-21).
//
// A side view. The kid's buddy and the visitor ride in an open car of a little train that
// chugs to the right; the map slides past in layers (far hills slowly, the middle ground
// where most animals live, the track fast, and now and then a bush right in front).
//
// Animals show themselves after a SIGN: a rustling bush, ripples, a twitching tail, a call.
// Then each one stops and looks at the camera for a moment (its POSE, with a little sparkle)
// before it goes again. Some animals are movers instead: birds flying over, a fox running
// beside the train.
//
// Looking around (Taylor, 2026-11-27, Pokemon Snap style, keeping the side view): the scene
// is bigger than the screen (SCENE: a bit behind, well ahead, and sky above), and animals
// come out all over it, often out of sight, so the kid has to look for them (an arrow at the
// edge of the screen points to a rustle or a posing animal, and the visitor says "Look!").
// The screen shows the train's own view until a finger touches it; then the camera comes up
// and the whole screen is the viewfinder, with the frame in the middle. The camera pans to
// bring the touched spot to the middle, never faster than PAN_CAP (quick animals are a
// challenge), and a finger by the edge keeps pushing that way. Hold still and a focus ring
// closes in; when it is sharp it shows SHARP. Nothing locks on: keeping the animal in the
// frame is the kid's job. SNAP (bottom right) takes the photo, or a quick double tap. The
// camera stays up GRACE seconds after the finger lifts, then goes back to the train view.
//
// Every photo gets three ticks: Sharp, Posed and Centred. All three: PERFECT. Sharp: GOOD.
// Not sharp: a blurry glimpse, no points and not for the album. The film is limited, so
// pick your shots. Points: the animal's rarity times 1 (good) or 2 (perfect), only the best
// photo of each animal counts in a ride, the day's Wanted animal counts double, and a new
// animal for the album adds a bonus.
//
// The ride has three acts: calm at first, busy in the middle, and a finale where rare
// animals are likeliest. Set pieces: an animal standing on the track (the train stops and
// it poses a long time), and a dark tunnel with glowing eyes (a snap's flash lights up bats).
// Clues (tracks, a feather) for the map's legend can be photographed too: three clues and
// the legend comes in the next ride's finale.
//
// Cameras (gems 40 / 120 / 300): focus 0.6 / 0.5 / 0.4 s, film 22 / 26 / 30. The Good camera
// has a 1.6x zoom lens, which is what reaches animals on the far hills (without it they are
// specks, "too far!"); the Super camera's lens turns 1x / 1.6x / 2.5x. A zoom lens focuses a
// little slower. The Super camera also has a telephoto frame (tighter, so close-ups come
// easy), a quiet shutter (animals hold their pose 0.4 s longer) and rare animals 75% more often.
//
// At the end of the line the photos are judged one at a time with their bonuses (tap to skip).
// No good photo for MERCY seconds: the next animal comes out right where the kid is looking.
//
// Same interface as Play in play.js (tap, drag, up, release, step, draw, drawHud, score, phase).
import { Player, rng, canvas, clamp, HAPPY } from './play.js';
import { critterPic } from './critterart.js';
import {
  oddsFor, pickWeighted, critterById, mapCritters, isOut, weatherOf, wantedOf, RARITIES, QUALITY, qualityOf, DECEMBER_SHARE, NIGHT_SHARE, SECRET_SHARE, ROUTE_SHARE,
  slotsOf, photoPoints, NEW_BONUS, WEATHERS,
} from './critters.js';
import { addPop } from './meter.js';
import { mix, ramp, h2, rgbHex, keptCanvas, lostCanvas } from './pixelkit.js';
import { C } from './lakekit.js';
import { skyTone, trainClouds, paintFarCell, paintTrainGround, paintTrainWater, FAR, seaLand, keysProp, bridgeArch, buccaneerSights } from './trainart.js';
import { seasonOf } from './seasons.js';
import { PR } from './pirateart.js';

export const GAME_SECONDS = 110;
/**
 * Each camera: focus time, film, the zoom lenses it has (far animals need 1.6x: Taylor,
 * 2026-11-27, "nicer cameras should allow you to zoom in ... to get those far away animals"),
 * telephoto (tighter frame), pose held longer.
 */
export const CAMERAS = [
  { tier: 1, focus: 0.6, film: 22, lenses: [1], zoom: false, tele: false, posePlus: 0 },
  { tier: 2, focus: 0.5, film: 26, lenses: [1, 1.6], zoom: true, tele: false, posePlus: 0 },
  { tier: 3, focus: 0.4, film: 30, lenses: [1, 1.6, 2.5], zoom: true, tele: true, posePlus: 0.4 },
];
export const cameraFor = (tier) => CAMERAS[clamp(tier || 1, 1, 3) - 1];
/** Far animals on the hills need at least this much zoom. */
export const FAR_ZOOM = 1.6;
/** The viewfinder's frame in the middle of the screen, in screen game pixels (the telephoto frames tighter). */
export const FRAME = { w: 48, h: 36 };
export const TELE_FRAME = { w: 40, h: 30 };
/** Kept for old callers: how far above the finger the old viewfinder sat. */
export const LIFT = 0;
/**
 * The ride's scene is wider and taller than the screen, to look around in (Taylor, 2026-11-27:
 * keep the side view, pan across a bigger scene): a bit behind, well ahead, and more sky.
 */
export const SCENE = { w: 1.6, h: 1.35, back: 0.2 };
/** The camera pans at most this fast (screen game pixels a second), so quick animals are a challenge. */
export const PAN_CAP = 110;
/** Seconds the viewfinder stays up after the finger lifts (time to press SNAP). */
export const GRACE = 1.6;
/** Track speed in game pixels a second, and how fast each layer moves with it. */
export const SPEED = 60;
export const LAYER = { far: 0.1, mid: 0.35, track: 1, fore: 1.6 };
/** Seconds an animal holds its pose (longer than before: it has to be found first). */
const POSE = 1.6;
/** An animal that poses behind its cover comes up till this much of it shows. */
const SHOWS = 0.6;
/** The patch of a cover that is looked at (fine pixels, from its foot line up). */
const CW = 160; const CH = 110;
/** Shy animals hold it for less (the Super camera's quiet shutter helps most with them). */
const SHY_POSE = 0.9;
/** No photo for this long: the next animal comes out right where the kid is looking. */
const MERCY = 12;
/** Seconds between photos judged at the end of the ride. */
const JUDGE_EACH = 0.45;

const INK = '#1b1430';
const Z = 2; // fine pixels for each game pixel

// ---------- each map's look ----------
// sky top/bottom, far hills (two bands), ground, props on the middle ground, the train's colors.
const THEMES = {
  'bg-meadow': {
    sky: ['#7cc7ff', '#d0ecff'], hills: ['#7fb685', '#5f9e6e'], far: 'hills', ground: ['#6cc35a', '#4fa64a', '#8b5a2b'],
    props: ['oak', 'oak', 'pine', 'bush', 'bush', 'rock', 'log', 'pond', 'flowers'], train: ['#e03131', '#ffd43b'], clues: ['tracks', 'feather', 'antler'],
    seasons: {
      autumn: { ground: ['#b5a04a', '#8f8a3a', '#7a5230'], leaf: ['#e8590c', '#f59f00', '#c92a2a'] },
      winter: { ground: ['#d6deec', '#c3cde0', '#8b5a2b'], bank: '#b4c1d6', hills: ['#e3e9f3', '#b9c6da'], leaf: ['#2f7d32'], snow: true, sky: ['#9fbcd8', '#f6dcc8'] },
      spring: { leaf: ['#69db7c', '#8ce99a'], blossom: '#fcc2d7' },
    },
  },
  'bg-fjord': {
    sky: ['#9cc3dc', '#e7f5ff'], hills: ['#8d99a6', '#6c7a89'], far: 'peaks', ground: ['#4a6a52', '#2b4a36', '#6c757d'],
    water: ['#2a8aa0', '#1c6a80', '#12586e'], props: ['spruce', 'spruce', 'spruce', 'rock', 'bush'], train: ['#1971c2', '#f8f9fa'],
    covers: { tree: 'spruce' }, clues: ['tracks', 'feather'],
    seasons: {
      winter: { ground: ['#d6deec', '#c3cde0', '#6c757d'], bank: '#b4c1d6', snow: true, sky: ['#a9c0d6', '#f6dcc8'] },
      autumn: { ground: ['#8a7a3a', '#5c6b2a', '#6c757d'] },
    },
  },
  'bg-space': {
    sky: ['#0b1026', '#252a5c'], hills: ['#5c5f8a', '#46496e'], far: 'craters', ground: ['#9a9fc4', '#7d82a8', '#5c5f8a'],
    props: ['moonrock', 'moonrock', 'crater', 'antenna', 'crystal'], train: ['#ced4da', '#4dabf7'], stars: true, lowG: true,
    covers: { rock: 'moonrock', tree: 'moonrock' }, skyBody: 'earth', post: 'lamp', clues: ['tracks', 'glow'],
  },
  'bg-castle': {
    sky: ['#8fb8ff', '#d8e8ff'], hills: ['#86b97a', '#5f9e5a'], far: 'castle', ground: ['#6cc35a', '#4fa64a', '#8b5a2b'],
    water: ['#4c6ef5', '#3b5bdb', '#2f46b0'], props: ['oak', 'hedge', 'tower', 'oak', 'rock', 'hedge', 'flowers'], train: ['#7048e8', '#fcc419'],
    covers: { bush: 'hedge', tower: 'tower' }, perchKind: 'tower', tunnelStyle: 'gate', drawbridge: true, clues: ['tracks', 'feather', 'scale'],
    seasons: {
      autumn: { ground: ['#b5a04a', '#8f8a3a', '#7a5230'], leaf: ['#e8590c', '#f59f00', '#c92a2a'] },
      winter: { ground: ['#d6deec', '#c3cde0', '#8b5a2b'], bank: '#b4c1d6', hills: ['#e3e9f3', '#b9c6da'], leaf: ['#2f7d32'], snow: true, sky: ['#9fbcd8', '#f6dcc8'] },
      spring: { leaf: ['#69db7c', '#8ce99a'], blossom: '#fcc2d7' },
    },
  },
  'bg-sunset': {
    sky: ['#ff8a3d', '#ffd8a8'], hills: ['#b0603a', '#8a4a2a'], far: 'islands', ground: ['#f3c98b', '#e0b070', '#c08a3e'],
    water: ['#3bc9db', '#1098ad', '#0b7285'], props: ['palm', 'palm', 'dunegrass', 'shell', 'rock', 'log', 'dunegrass'], train: ['#12b886', '#ff8787'],
    covers: { tree: 'palm', reeds: 'dunegrass', log: 'log', rock: 'rock' }, warm: true, dusk: true, skyBody: 'sunset', fore: '#2b8a3e', clues: ['tracks', 'feather', 'shell'],
  },
  'bg-ocean': {
    sky: ['#74c0fc', '#1c5fa8'], hills: ['#3d7cc0', '#2f68a8'], far: 'reef', ground: ['#f0d9a0', '#d9bf82', '#a07a3c'],
    props: ['coral', 'seafan', 'seaweed', 'anemone', 'rock', 'clam', 'coral', 'seaweed'], train: ['#fab005', '#1c7ed6'],
    covers: { anemone: 'anemone', coral: 'coral', rock: 'rock', sky: 'seaweed', tree: 'seaweed' }, underwater: true, warm: true, skyBody: 'rays',
    tunnelStyle: 'cave', post: 'tube', fore: '#0ca678', foreKind: 'seaweed', clues: ['shell', 'tooth'],
    weatherNames: { sunny: { name: 'Sunbeams', icon: '🔆' }, rain: { name: 'Plankton bloom', icon: '🟢' }, snow: { name: 'Marine snow', icon: '❄️' }, mist: { name: 'Murky water', icon: '🌫️' }, wind: { name: 'Strong current', icon: '🌊' } },
  },
  'bg-volcano': {
    sky: ['#f08c5a', '#ffe0c2'], hills: ['#5b4b45', '#3d3330'], far: 'volcano', ground: ['#7a6656', '#6b5a4e', '#3d3330'],
    water: ['#1c9cb0', '#127a8c', '#0b5a6a'], props: ['cactus', 'lavarock', 'vent', 'cactus', 'scrub', 'lavarock', 'vent'], train: ['#343a40', '#ff6b1a'],
    covers: { rock: 'lavarock', tree: 'cactus', bush: 'scrub' }, warm: true, tunnelStyle: 'lava', vents: true, fore: '#5c6b2a', clues: ['tracks', 'feather', 'shell'],
  },
  'bg-rainforest': {
    sky: ['#a9e2b8', '#e6fcf5'], hills: ['#2f7a45', '#1f5c33'], far: 'jungle', ground: ['#3a9e4a', '#24733a', '#6e4b2a'],
    water: ['#9a8a5a', '#7e6f42', '#5e5230'], props: ['kapok', 'fern', 'palm', 'kapok', 'fern', 'bromeliad', 'log'], train: ['#2b8a3e', '#ffd43b'],
    covers: { tree: 'kapok', bush: 'fern', log: 'log' }, warm: true, downpour: true, leaf: ['#2b8a3e', '#37b24d'], fore: '#2b8a3e', foreKind: 'fern', clues: ['tracks', 'feather'],
  },
  'bg-west': {
    sky: ['#6fb3e0', '#ffe3b8'], hills: ['#c4643a', '#d89a62'], far: 'mesas', ground: ['#d9a86a', '#c4904e', '#9a5430'],
    props: ['sagebrush', 'saguaro', 'redrock', 'juniper', 'sagebrush', 'saguaro', 'redrock', 'sagebrush'], train: ['#a61e2a', '#ffd43b'],
    covers: { tree: 'juniper', bush: 'sagebrush', rock: 'redrock' }, perchKind: 'snag', warm: true, fore: '#8a9a6a', bank: '#a8582e', clues: ['tracks', 'feather'],
    weatherNames: { sunny: { name: 'Sunny', icon: '☀️' }, rain: { name: 'Thunderstorm', icon: '⛈️' }, snow: { name: 'Thunderstorm', icon: '⛈️' }, mist: { name: 'Dusty', icon: '🌫️' }, wind: { name: 'Dust devils', icon: '🌪️' } },
    seasons: {
      spring: { ground: ['#d4ae6a', '#b8a058', '#9a5430'], bloom: ['#ffd43b', '#ff922b', '#f783ac'] },
      winter: { sky: ['#8fb8d8', '#f6dcc8'] },
    },
  },
  'bg-zion': {
    sky: ['#5fa8de', '#d6ecf4'], hills: ['#c87152', '#b05745'], far: 'cliffs', ground: ['#aac468', '#86a652', '#a8604a'],
    water: ['#4cacaa', '#2f8e98', '#237084'], props: ['cottonwood', 'ponderosa', 'goblin', 'pricklypear', 'cottonwood', 'yucca', 'sandrock', 'ponderosa', 'canyonfern'], train: ['#237084', '#f8e2c2'],
    covers: { tree: 'cottonwood', bush: 'canyonfern', rock: 'sandrock', log: 'log', pear: 'pricklypear' }, perchKind: 'ponderosa', tunnelStyle: 'sandstone', leaf: ['#649a48', '#548c48', '#76ac50'], fore: '#4e8a48', bank: '#b0654c', clues: ['tracks', 'feather'],
    weatherNames: { sunny: { name: 'Sunny', icon: '☀️' }, rain: { name: 'Canyon storm', icon: '⛈️' }, snow: { name: 'Snow on the red rock', icon: '❄️' }, mist: { name: 'River mist', icon: '🌫️' }, wind: { name: 'Canyon wind', icon: '🍃' } },
    seasons: {
      autumn: { ground: ['#bcb45c', '#98964a', '#a8604a'], leaf: ['#eebe48', '#e2a236', '#f4d060'] },
      winter: { ground: ['#dfe4ec', '#c9d2e0', '#a8604a'], bank: '#b98a7c', leaf: ['#8a9a7a'], snow: true, sky: ['#94b8d8', '#f2e0d4'] },
      spring: { leaf: ['#8cc45a', '#76b450', '#a4d46c'], bloom: ['#ffd84a', '#f0704c', '#f783ac'] },
    },
  },
  'bg-keys': {
    sky: ['#4db4f0', '#e2f8f4'], hills: ['#5aa878', '#3a8a62'], far: 'keys', ground: ['#f6ead2', '#a8cc74', '#9c8494'],
    water: ['#7adcd6', '#30b4cc', '#1c86bc'], props: ['mangrove', 'keyspalm', 'seagrape', 'conchhouse', 'reefrock', 'keylime', 'seaoats', 'keyspalm', 'conchshell', 'mangrove', 'seagrape'], train: ['#12a0a8', '#ffb4a2'],
    covers: { tree: 'mangrove', bush: 'seagrape', rock: 'reefrock', reeds: 'seaoats', log: 'driftwood' }, perchKind: 'piling', warm: true, fore: '#6cb658', bank: '#ecdcc2', clues: ['tracks', 'feather', 'shell'],
    weatherNames: { sunny: { name: 'Sunny', icon: '☀️' }, rain: { name: 'Warm shower', icon: '🌦️' }, snow: { name: 'Warm shower', icon: '🌦️' }, mist: { name: 'Sea haze', icon: '🌫️' }, wind: { name: 'Sea breeze', icon: '🌴' } },
  },
  'bg-pirate': { // the smugglers' mine cart, along the shore of Buccaneer Bay; the sun goes down on the way (dusk)
    sky: ['#3fa6ea', '#d8f4f4'], hills: ['#5aa66c', '#33805a'], far: 'buccaneer', ground: [PR.sand[5], PR.grass[4], PR.sand[2]],
    water: [PR.sea[6], PR.sea[4], PR.sea[2]], props: ['trainpalm', 'kegs', 'seagrape', 'bananatree', 'skullrock', 'buriedchest', 'trainpalm', 'wreck', 'lookout', 'seagrape', 'oldanchor', 'bananatree'], train: [PR.tar[4], PR.gold[2]], cart: true,
    covers: { tree: 'bananatree', bush: 'seagrape', rock: 'skullrock', reeds: 'wreck', log: 'kegs' }, perchKind: 'shipmast', warm: true, dusk: true, skyBody: 'sunset', tunnelStyle: 'smugglers', fore: PR.leaf[4], bank: PR.sand[3], clues: ['tracks', 'feather', 'shell'],
    weatherNames: { sunny: { name: 'Sunny', icon: '☀️' }, rain: { name: 'Warm shower', icon: '🌦️' }, snow: { name: 'Warm shower', icon: '🌦️' }, mist: { name: 'Sea mist', icon: '🌫️' }, wind: { name: 'Fair wind', icon: '⛵' } },
  },
  'bg-rainbow': {
    sky: ['#c5f6fa', '#fff0f6'], hills: ['#96f2d7', '#fcc2d7'], far: 'candy', ground: ['#8ce99a', '#69db7c', '#fcc2d7'],
    props: ['lollipop', 'gumdrop', 'candytree', 'cane', 'lollipop', 'gumdrop', 'flowers', 'pond'], train: ['#f783ac', '#ffffff'],
    covers: { tree: 'candytree', bush: 'gumdrop', rock: 'gumdrop', reeds: 'cane' }, skyBody: 'rainbow', rainbowHunt: true, post: 'cane', fore: '#f783ac', clues: ['tracks', 'sprinkle'],
    weatherNames: { sunny: { name: 'Sunny', icon: '☀️' }, rain: { name: 'Sprinkles', icon: '🍬' }, snow: { name: 'Sugar snow', icon: '❄️' }, mist: { name: 'Cotton candy fog', icon: '🌫️' }, wind: { name: 'Breezy', icon: '🍃' } },
  },
  'bg-galaxy': {
    sky: ['#1a0f40', '#4a2c8a'], hills: ['#5f3dc4', '#4527a0'], far: 'spires', ground: ['#fcc419', '#f08c00', '#4527a0'],
    props: ['goldspire', 'goldcrystal', 'asteroid', 'goldcrystal', 'goldspire'], train: ['#5f3dc4', '#fcc419'], stars: true, lowG: true,
    covers: { rock: 'goldcrystal', burrow: 'burrow', tree: 'goldspire', sky: 'goldspire' }, skyBody: 'planets', goldCamo: true, tunnelStyle: 'wormhole', post: 'star', fore: '#e67700', clues: ['tracks', 'glow'],
    weatherNames: { sunny: { name: 'Starshine', icon: '⭐' }, rain: { name: 'Meteor shower', icon: '☄️' }, snow: { name: 'Star dust', icon: '✨' }, mist: { name: 'Nebula haze', icon: '🌌' }, wind: { name: 'Solar wind', icon: '🌞' } },
  },
};
/** The moon's own weather names for the day's weather. */
const SPACE_WEATHER = { sunny: { name: 'Earthrise', icon: '🌍' }, rain: { name: 'Meteor shower', icon: '☄️' }, snow: { name: 'Star dust', icon: '✨' }, mist: { name: 'Moon dust', icon: '🌫️' }, wind: { name: 'Solar wind', icon: '🌞' } };
THEMES['bg-space'].weatherNames = SPACE_WEATHER;
/** Rainbow land's colors: one photo of each in a ride brings the unicorn. */
export const RAINBOW_BONUS = 50;
/** A Pair shot (two animals in one sharp photo) is worth this many times as much. */
export const PAIR_BONUS = 1.5;
/** A special pose (a jump, wings spread, a splash, eating a snack) is worth half as much again. */
export const SPECIAL_BONUS = 1.5;
/** Snacks a ride (the Super camera carries one more), and the bell's rest between rings (seconds). */
export const SNACKS = 3;
export const BELL_REST = 15;
/** Share of hiders that are asleep behind their cover (zzz): only a snack or the bell wakes them. */
export const SLEEPY = 0.2;
/** Seconds an animal eats a snack, looking at the camera. */
const EAT = 2.4;
/** The special pose names, and what they say. */
export const SPECIALS = { jump: 'Jump!', wings: 'Wings!', splash: 'Splash!', eat: 'Snack time!' };
export const RAINBOW = [['red', '#ff6b6b'], ['orange', '#ffa94d'], ['yellow', '#ffe066'], ['green', '#69db7c'], ['blue', '#4dabf7'], ['purple', '#b197fc']];
export const TRAIN_MAPS = Object.keys(THEMES);
/**
 * Zoomers (Taylor, 2026-12-14: "very difficult (but still possible) to capture because of moving
 * fast and only appearing briefly ... throw them a treat but they will only eat it for just
 * barely long enough to get a shot and only if you throw to just the right spot").
 * Each map has two (critters.js, rarity 'zoomer'). About one ride in two (more after rides
 * without one: play-ui.js) one comes, between ZOOMER_WINDOW seconds into the ride. It runs a row
 * of ZOOMER_SPOTS hiding spots, its own stride apart, zipping from one to the next in ZIP seconds
 * (far too fast to photograph) and hiding a moment in each. A treat tossed within ZOOMER_AIM
 * (by camera) of the middle of a gap still ahead of it makes it skid to a stop there and eat
 * for ZOOMER_EAT seconds (the Super camera's quiet shutter adds its 0.4): one quick shot.
 * A treat a little off (ZOOMER_CLOSE) makes it brake and sniff, then zip on: "So close!".
 * It brings one free treat with it, so a kid who used up the snacks still has a try.
 */
export const ZOOMER_SHARE = 0.5;
/** A ride without a zoomer makes the next one likelier by this much (play-ui.js). */
export const ZOOMER_PITY = 0.15;
export const ZOOMER_WINDOW = [25, 85];
export const ZOOMER_SPOTS = 7;
export const ZIP = 0.3;
export const FIRST_HIDE = 2.5;
export const SKID = 0.15;
export const ZOOMER_EAT = 1.0;
export const ZOOMER_AIM = [9, 7, 6];
export const ZOOMER_CLOSE = 14;
/**
 * Each map's hidden side track (Taylor, 2026-11-27; data, not code): the same map somewhere
 * else, made from its own scenery. It opens once ROUTE_AT of the map's animals are in the
 * album; then a junction comes in every ride, and taking it brings the map's very rare animal
 * much more often (critters.js ROUTE_SHARE). dim: how much darker it is (deep woods, kelp).
 */
export const ROUTE_AT = 6;
export const ROUTES = {
  'bg-meadow': { name: 'the Deep Woods', props: ['oak', 'pine', 'pine', 'oak', 'log', 'bush', 'pine'], far: 'jungle', dim: 0.16 },
  'bg-fjord': { name: 'the Glacier Pass', props: ['rock', 'rock', 'spruce', 'rock', 'bush'], ground: ['#d6deec', '#c3cde0', '#6c757d'], bank: '#b4c1d6', snow: true },
  'bg-space': { name: 'the Crystal Canyon', props: ['crystal', 'crystal', 'moonrock', 'crystal', 'antenna'], far: 'spires' },
  'bg-castle': { name: 'the Royal Forest', props: ['oak', 'oak', 'hedge', 'oak', 'flowers', 'rock'], far: 'hills', dim: 0.1 },
  'bg-sunset': { name: 'the Rocky Cove', props: ['rock', 'rock', 'shell', 'palm', 'log', 'rock'], far: 'peaks' },
  'bg-ocean': { name: 'the Kelp Forest', props: ['seaweed', 'seaweed', 'seaweed', 'seafan', 'rock', 'seaweed'], dim: 0.2 },
  'bg-volcano': { name: 'the Lava Fields', props: ['lavarock', 'vent', 'vent', 'lavarock', 'scrub'], ground: ['#6b5a52', '#4a3d38', '#2b211d'] },
  'bg-rainforest': { name: 'the River Bank', props: ['fern', 'log', 'bromeliad', 'fern', 'palm', 'log'], far: 'hills', dim: 0.08 },
  'bg-west': { name: 'the Prairie Dog Town', props: ['burrow', 'sagebrush', 'burrow', 'sagebrush', 'burrow', 'redrock'], far: 'hills', hills: ['#c8a46a', '#b08a50'], ground: ['#c8b46a', '#a89a50', '#8a5a30'] },
  'bg-zion': { name: 'the Narrows', props: ['sandrock', 'canyonfern', 'sandrock', 'canyonfern', 'goblin', 'sandrock'], far: 'narrows', ground: ['#dcb890', '#c89a72', '#8f403c'], dim: 0.12 },
  'bg-keys': { name: 'the Mangrove Tunnels', props: ['mangrove', 'mangrove', 'driftwood', 'mangrove', 'mangrove', 'reefrock', 'mangrove'], ground: ['#8fae5e', '#5c8a52', '#4a3a3a'], hills: ['#3f8a5e', '#2c6e4c'], bank: '#6a5a4a', water: ['#74c4b0', '#3a9a90', '#22707a'], dim: 0.12 },
  'bg-pirate': { name: 'the Smugglers\' Path', props: ['wreck', 'kegs', 'bananatree', 'skullrock', 'bananatree', 'buriedchest', 'kegs', 'seagrape'], ground: [PR.grass[4], PR.grass[2], PR.tar[3]], hills: [PR.leaf[3], PR.leaf[2]], bank: PR.tar[3], water: [PR.sea[5], PR.sea[3], PR.sea[1]], dim: 0.12 },
  'bg-rainbow': { name: 'the Gumdrop Grove', props: ['gumdrop', 'gumdrop', 'candytree', 'lollipop', 'gumdrop'] },
  'bg-galaxy': { name: 'the Asteroid Field', props: ['asteroid', 'asteroid', 'goldcrystal', 'asteroid'], far: 'craters' },
};
const themeFor = (map, season) => {
  const base = THEMES[map] || THEMES['bg-meadow'];
  return { ...base, ...(base.seasons?.[season] || {}), season };
};

/**
 * The Wild West's far skyline at world x (fine pixels): flat-topped mesas and narrow buttes in
 * cells along the horizon, each with a steep cliff and a sloping skirt of fallen rock at its foot.
 * hgt: height over the horizon; cliff: on the rock face (not the plain or the skirt); shade: its right side.
 */
export const MESA = { per: 330, up: 150, down: 80 };
export function mesaAt(wx) {
  const PER = MESA.per; const cell = Math.floor(wx / PER); const u = wx - cell * PER;
  const w = 40 + h2(cell, 5) * 190; const x0 = 24 + h2(cell, 6) * (PER - w - 48);
  const tall = 44 + h2(cell, 7) * (w < 80 ? 70 : 46);
  const d = Math.min(u - x0, x0 + w - u);
  const plain = 12 + Math.sin(wx / 37) * 3;
  if (d < -14) return { hgt: plain };
  if (d < 0) return { hgt: Math.max(plain, plain + (14 + d) * 1.1) }; // the skirt
  const step = d < 3 ? tall * 0.85 : tall; // a little ledge at the cliff's edge
  return { hgt: step + Math.round(Math.sin(u / 5) * 0.6), cliff: true, shade: u > x0 + w * 0.72 };
}

// ---------- the game ----------
export class PhotoTrain {
  /**
   * opts: { W, H, kid, visitor, best, seed, map, day, season?, clues?: legend clues the kid has,
   *   onPhoto(shot): a photo for the album, answers 'new' | 'better' | null,
   *   onClue(): the kid photographed a clue for the map's legend }
   */
  constructor(opts) {
    this.kind = 'train';
    this.Z = Z;
    // the screen (VW x VH game pixels) looks at part of a bigger scene (W x H); the train's
    // own view (ox, oy: the resting camera) is the bottom of it. A print of a photo taken
    // before the scene grew (negative v2) is redrawn on a scene the size of the screen (flat).
    this.VW = opts.W; this.VH = opts.H;
    this.flat = Boolean(opts.flat);
    this.W = this.flat ? opts.W : Math.round(opts.W * SCENE.w); this.H = this.flat ? opts.H : Math.round(opts.H * SCENE.h);
    this.ox = this.flat ? 0 : Math.round(opts.W * SCENE.back); this.oy = this.H - this.VH;
    this.fieldW = this.VW; this.fieldH = this.VH; // the screen's canvas (js/playground.js)
    this.map = THEMES[opts.map] ? opts.map : (mapCritters(opts.map)[0]?.map || 'bg-meadow');
    this.day = opts.day || '2026-01-01';
    this.season = opts.season || seasonOf(this.day);
    this.theme = themeFor(this.map, this.season);
    this.weather = opts.weather || weatherOf(this.day, this.season);
    if (this.weather === 'snow' && this.theme.warm) this.weather = 'rain'; // no snow on warm maps
    if (this.theme.downpour && this.weather === 'rain' && this.season !== 'winter') this.weather = 'mist'; // the rain comes later, in the ride
    this.baseWeather = this.weather;
    this.wanted = wantedOf(this.day, this.map, this.season);
    // a night ride (after dark in Denver, or after 7 PM: js/nightfx.js rideIsNight): darker, with
    // stars and the moon, and the map's night animal can come (critters.js NIGHT_SHARE)
    this.night = Boolean(opts.night);
    this.cluesOpt = opts.clues; this.foundOpt = opts.found; // read at the start of each ride (reset)
    this.baseTheme = this.theme;
    // villagers' photo requests (js/photoreq.js): [{ c: critterId, want, text }]
    this.requests = opts.requests || [];
    this.onPhoto = opts.onPhoto || null; this.onClue = opts.onClue || null;
    // zoomers: { chance(map): this ride's chance of one, has(id): in the album, rolled(map, came) }
    this.zoomerOpts = opts.zoomer || null;
    this.cam = cameraFor(opts.kid.gear?.camera || 1);
    this.frame = this.cam.tele ? TELE_FRAME : FRAME;
    this.seed = opts.seed || 1;
    this.r = rng(this.seed);
    this.best = opts.best || 0;
    this.t = 0; this.pops = [];
    this.holdAnywhere = false; this.locked = false; this.shutterAt = -9;
    // where things are in the scene (game pixels), laid out on the train's own view
    const H = this.VH; const oy = this.oy;
    this.horizon = oy + Math.round(H * 0.46);
    // feet on the middle ground: kept well above the car and the buddies' heads, so nothing on it hides behind the train
    this.groundY = oy + Math.min(Math.round(H * 0.68), Math.round(H * 0.86) - 42);
    this.shoreY = this.theme.water ? oy + Math.min(Math.round(H * 0.71), Math.round(H * 0.86) - 40) : this.groundY;
    // the water: at least 8 game pixels of it in front of the far shore, even on a wide, short screen
    this.waterTop = this.theme.water ? Math.min(oy + Math.round(H * 0.5), this.shoreY - 8) : null;
    this.trackY = oy + Math.round(H * 0.86);
    this.carX = this.ox + Math.round(this.VW * 0.2);
    const sit = (b) => ({ ...b, outfit: { ...(b?.outfit || {}), music: undefined, sport: undefined } });
    this.kid = new Player(sit(opts.kid.buddy), opts.kid.name, 11, this.carX + 9, this.trackY - 7);
    this.vis = new Player(sit(opts.visitor.buddy), opts.visitor.name, 23, this.carX - 9, this.trackY - 7);
    for (const p of [this.kid, this.vis]) { p.face = 1; p.brain.set(HAPPY); }
    this.sky = this.paintSky();
    this.reset();
    this.phase = 'ready';
  }

  reset() {
    // the clues found so far, and the side track: how many of this map's animals are in the album
    // (ROUTE_AT opens it). Read for each ride: the last one, on this same screen, may have added some
    this.clues = (typeof this.cluesOpt === 'function' ? this.cluesOpt(this.map) : this.cluesOpt) || 0;
    this.found = (typeof this.foundOpt === 'function' ? this.foundOpt(this.map) : this.foundOpt) || 0;
    this.legendCame = false; this.weather = this.baseWeather; // the last ride's legend and downpour are over
    this.left = GAME_SECONDS; this.film = this.cam.film; this.points = 0; this.newBest = false;
    this.dist = 0; this.speed = SPEED; this.brake = null; this.tunnel = null;
    this.props = []; this.nextProp = { mid: -20, fore: 60 };
    this.critters = []; this.nextAt = 2.5; this.landBusy = false;
    this.setPieces = { track: false, tunnel: false, clue: false, bridge: false };
    this.bridge = null; this.poured = false; this.colors = new Set(); this.rainbowFull = false;
    const K = GAME_SECONDS / 90; // the plan was made for a 90 second ride
    this.plan = { junctionAt: K * (22 + this.r() * 18), trackAt: K * (32 + this.r() * 22), tunnelAt: K * (14 + this.r() * 40), clueAt: K * (20 + this.r() * 50), legendAt: K * (72 + this.r() * 8), bridgeAt: K * (58 + this.r() * 8), pourAt: K * (40 + this.r() * 10) };
    if (Math.abs(this.plan.trackAt - this.plan.tunnelAt) < 10) this.plan.tunnelAt = (this.plan.trackAt + 25) % 70 + 10;
    this.roll = []; this.bestBy = {}; this.records = 0; this.cluesFound = 0;
    this.flash = 0; this.lastShot = null; this.overAt = 0; this.judgeAll = false; this.judgeSeen = 0; this.judgedList = null;
    this.route = false; this.junction = null; this.routeDim = 0; this.sleepHint = false;
    if (this.baseTheme && this.theme !== this.baseTheme) { this.theme = this.baseTheme; this.sky = this.paintSky(); }
    this.snacks = SNACKS + (this.cam.tier >= 3 ? 1 : 0); this.bellAt = -99; this.treats = [];
    this.lensI = this.lensI || 0; this.lastGood = 0; this.mercyNext = false; this.resetCamera();
    this.planZoomer();
    this.fill(0);
  }

  get score() { return this.points; }

  // ---------- scrolling ----------
  /** Screen x of something at world x on a layer. */
  sx(layer, x) { return x - this.dist * LAYER[layer]; }

  fill(ahead = 0) {
    // scenery on the middle ground and a few things right in front, made just before they scroll in
    const th = this.theme; const r = this.r;
    const midEdge = this.dist * LAYER.mid + this.W + 30 + ahead;
    while (this.nextProp.mid < midEdge) {
      const kind = th.props[Math.floor(r() * th.props.length)];
      this.props.push({ layer: 'mid', kind, x: this.nextProp.mid, y: (this.theme.water ? this.shoreY + 1 : this.groundY) + Math.round(r() * 5) - 2, seed: Math.floor(r() * 1e6) });
      this.nextProp.mid += 16 + r() * 30;
    }
    const foreEdge = this.dist * LAYER.fore + this.W + 40;
    while (this.nextProp.fore < foreEdge) {
      this.props.push({ layer: 'fore', kind: 'fore', x: this.nextProp.fore, y: this.H, seed: Math.floor(r() * 1e6) });
      this.nextProp.fore += 220 + r() * 260;
    }
    this.props = this.props.filter((p) => this.sx(p.layer, p.x) > -60);
  }

  // ---------- animals ----------
  act() { const e = (GAME_SECONDS - this.left) * (90 / GAME_SECONDS); return e < 30 ? 1 : e < 70 ? 2 : 3; }

  /** The next animal to come, and how it comes. */
  pickCritter({ legend = false } = {}) {
    let pairs = oddsFor(this.map, this.season, this.weather, { tier: this.cam.tier, clue: 0, day: this.day });
    if (legend) pairs = pairs.filter(([c]) => c.rarity === 'legend');
    else pairs = pairs.filter(([c]) => c.rarity !== 'legend' || this.act() === 3);
    if (this.act() === 3) pairs = pairs.map(([c, w]) => [c, c.rarity === 'rare' || c.rarity === 'legend' ? w * 3 : w]);
    // the sunset: day animals go home for the finale, dusk animals only come out then
    if (this.theme.dusk) pairs = pairs.filter(([c]) => (this.act() === 3 ? !c.day : !c.dusk));
    // Rainbow land: after 30 s, colors still missing from the rainbow come three times as often
    if (this.theme.rainbowHunt && GAME_SECONDS - this.left > 30) pairs = pairs.map(([c, w]) => [c, c.color && !this.colors.has(c.color) ? w * 3 : w]);
    // the downpour: sun lovers hide
    if (this.poured) pairs = pairs.filter(([c]) => !c.weather?.includes('sunny'));
    // Fjord rule (Taylor): one land animal at a time
    if (this.landBusy) pairs = pairs.filter(([c]) => !c.land);
    // nothing twice at once
    const out = new Set(this.critters.filter((k) => !k.gone).map((k) => k.c.id));
    pairs = pairs.filter(([c]) => !out.has(c.id));
    // secret animals (critters.js): the night animal only on a night ride; each a small fixed share
    pairs = pairs.filter(([c]) => !c.night || this.night);
    if (pairs.some(([c]) => c.rarity === 'secret')) {
      const rest = pairs.reduce((sum, [c, w]) => sum + (c.rarity === 'secret' ? 0 : w), 0);
      const boost = this.cam.tier >= 3 ? 1.75 : 1;
      pairs = pairs.map(([c, w]) => [c, c.rarity !== 'secret' ? w : rest * boost * (c.night ? NIGHT_SHARE : this.route ? ROUTE_SHARE : SECRET_SHARE)]);
    }
    // December animals: a small fixed share of whatever else could come (critters.js DECEMBER_SHARE)
    if (pairs.some(([c]) => c.december)) {
      const rest = pairs.reduce((s, [c, w]) => s + (c.december || c.rarity === 'secret' ? 0 : w), 0);
      const share = DECEMBER_SHARE * (this.cam.tier >= 3 ? 1.75 : 1);
      pairs = pairs.map(([c, w]) => [c, c.december ? rest * share : w]);
    }
    return pickWeighted(pairs, this.r());
  }

  spawn(c, how) {
    const r = this.r;
    const pic = (f) => critterPic(c.look, f);
    const k = { c, how, t0: this.t, state: 'sign', id: Math.floor(r() * 1e9), face: -1, pics: pic };
    const mid = this.dist * LAYER.mid;
    if (how === 'fly') {
      // fliers cross the whole scene, often up in the sky above the train's own view
      k.layer = 'screen'; k.x = this.W + 20; k.y = Math.round(Math.min(28, this.oy) + r() * Math.max(10, this.oy - 28 + this.VH * 0.22)); // never up under the words at the top
      k.vx = -(26 + r() * 16); k.mover = true; k.state = 'sign'; k.signFor = 0.9;
    } else if (how === 'far') {
      k.layer = 'far'; k.x = this.dist * LAYER.far + this.W * (0.3 + r() * 0.65); k.y = this.horizon - 2 - Math.round(r() * 4);
      k.signFor = 0; k.state = 'emerge'; k.far = true;
    } else if (how === 'track') {
      // close up on the track: drawn bigger (a bigger picture, not stretched pixels)
      k.layer = 'screen'; k.x = this.ox + this.VW * 0.84; k.y = this.trackY + 1; k.state = 'wait'; k.big = true;
      const bigLook = { ...c.look, len: Math.round(c.look.len * 1.5) };
      k.pics = (f) => critterPic(bigLook, f);
      this.brake = { at: this.t, k };
    } else if (how === 'run') {
      // it comes up from behind the train and runs alongside, a little faster, then drops back
      k.layer = 'mid'; k.x = mid - 30; k.y = c.sea ? this.waterY() : this.footY(c); k.mover = true; k.signFor = 0; k.state = 'run';
      k.vx = SPEED * LAYER.mid + 9 + r() * 5; k.face = 1;
    } else {
      // step / rise / perch / surface / hop: from its own hiding place, sliding in from the right
      k.layer = 'mid';
      // it comes out anywhere across the scene, often outside the view (look around for it!);
      // its hiding place starts a little to the right, never popping up inside the view
      k.emergeX = this.W * (0.18 + r() * 0.74);
      const vr = this.viewRect();
      let sx = k.emergeX + 16 + r() * 50;
      if (sx > vr.x - 20 && sx < vr.x + vr.w + 12) sx = vr.x + vr.w + 12;
      if (this.mercyNext) { k.emergeX = vr.x + vr.w * (0.45 + r() * 0.3); sx = vr.x + vr.w + 12; this.mercyNext = false; }
      k.x = mid + Math.min(sx, this.W + 12);
      k.y = how === 'surface' ? this.waterY() : how === 'perch' ? (this.theme.water ? this.shoreY : this.groundY) - 30 - Math.round(r() * 8) : this.footY(c);
      const cov = this.theme.covers || {};
      const base = { burrow: 'burrow', log: 'log', rock: 'rock', reeds: 'reeds', bush: 'bush', tower: 'tower' };
      let cover = how === 'surface' ? 'ripple' : how === 'perch' ? 'branch' : cov[c.from] || base[c.from] || cov.tree || 'oak';
      if (this.theme.vents && c.from === 'rock' && how === 'rise' && r() < 0.5) cover = 'vent'; // up from behind a steam vent
      k.cover = { layer: 'mid', kind: cover, x: k.x + (how === 'step' ? 6 : 0), y: how === 'perch' ? (this.theme.water ? this.shoreY : this.groundY) : k.y, seed: Math.floor(r() * 1e6), hides: k };
      this.props = this.props.filter((q) => q.layer !== 'mid' || q.hides || Math.abs(q.x - k.cover.x) > (q.kind === 'pond' ? 40 : 16));
      if (c.camo) k.cover = null; // the octopus IS the rock
      else if (how !== 'perch') this.props.push(k.cover);
      else this.props.push({ ...k.cover, kind: c.from === 'tower' ? 'tower' : this.theme.perchKind || cov.tree || 'oak', x: k.x + 4, perch: true });
      if (how === 'perch') { k.state = 'inbound'; k.fromX = this.W + 30; }
    }
    // some hiders are fast asleep behind their cover (zzz): only a snack or the bell wakes them
    if ((how === 'rise' || how === 'step') && !c.camo && !this.still && r() < SLEEPY) k.asleep = true;
    if (c.land) { this.landBusy = true; k.land = true; }
    this.critters.push(k);
    // the visitor sometimes spots it first
    if (how !== 'far' && how !== 'track' && r() < 0.35) k.point = this.t + 0.6 + r() * 0.6;
    return k;
  }

  waterY() { return this.waterTop ? Math.round(this.waterTop + (this.shoreY - this.waterTop) * 0.45) : this.groundY + 2; }
  footY(c) { return c.sea ? this.waterY() : this.shoreY + (this.theme.water ? 0 : Math.round(this.r() * 3)); }

  /** Where a critter is on screen now: center x, feet y. */
  where(k) {
    if (k.layer === 'screen') return [k.x, k.y];
    return [this.sx(k.layer, k.x), k.y];
  }

  /** The picture to draw for a critter now (and how much it shows: rise/surface slide up). */
  look(k) {
    const st = k.state; const how = k.how;
    if (st === 'pose' && k.special === 'wings') return Math.floor(this.t * 8) % 2 ? 'fly' : 'pose';
    if (st === 'pose' || st === 'track-pose') return 'pose';
    if (how === 'fly' || (how === 'perch' && (st === 'inbound' || st === 'leave'))) return Math.floor(this.t * 8) % 2 ? 'fly' : 'walk';
    if (st === 'walk' || st === 'run' || st === 'leave' || st === 'enter') return Math.floor(this.t * 6) % 2 ? 'walk' : 'stand';
    return 'stand';
  }

  stepCritters(dt) {
    const r = this.r;
    for (const k of this.critters) {
      if (k.gone) continue;
      if (k.zoom) { this.stepZoomer(k, dt); continue; }
      const age = this.t - k.t0;
      const [x] = this.where(k);
      const posing = (k.c.shy ? SHY_POSE : POSE) + this.cam.posePlus;
      switch (k.state) {
        case 'sign':
          if (k.how === 'fly') { if (age > k.signFor) { k.state = 'fly'; } break; }
          if (k.wait && this.t < k.wait) break;
          if (k.asleep) { // zzz: the first time one is on screen, say how to wake it
            const vr = this.viewRect();
            if (!this.sleepHint && x > vr.x + 8 && x < vr.x + vr.w - 8) { this.sleepHint = true; this.say('Zzz... someone is asleep! A snack or the bell wakes it', 0.4, '#e9ecef'); }
            break;
          }
          if (x < k.emergeX) { k.state = 'emerge'; k.st = this.t; this.sound = 'rustle'; }
          break;
        case 'emerge': {
          const up = this.t - (k.st || k.t0);
          if (k.far) { if (age > 1) { k.state = 'pose'; k.st = this.t; } break; }
          if (up > (k.how === 'step' ? 0.7 : 0.35)) { k.state = 'pose'; k.st = this.t; this.sound = 'chime'; if (k.lure) { k.special = k.lure; k.lure = null; } }
          break;
        }
        case 'pose':
          if (k.special === 'jump') k.lift = Math.round(Math.abs(Math.sin((this.t - k.st) * 5)) * 9);
          if (this.t - k.st > (k.special === 'eat' ? EAT + this.cam.posePlus : k.far ? 2.2 : k.how === 'track' ? 3.2 + this.cam.posePlus : posing + (k.special ? 0.6 : 0))) {
            if (k.special === 'jump') k.lift = 0;
            k.special = null;
            if (k.after) { k.state = k.after; k.after = null; break; } // a flier or a runner goes on its way
            k.state = 'leave'; k.st = this.t; if (k.far) k.vx = (r() < 0.5 ? -1 : 1) * 3;
          }
          break;
        case 'leave': {
          const t = this.t - k.st;
          if (k.how === 'perch') { k.y -= 26 * dt; k.x += (k.layer === 'mid' ? -10 : -30) * dt; if (t > 1.6) k.gone = true; }
          else if (k.far) { k.x += k.vx * dt; if (t > 2.5) { k.state = 'emerge'; k.t0 = this.t - 0.5; k.st = this.t - 0.5; } }
          else if (k.how === 'track') { k.y -= 6 * dt; k.x += 12 * dt; if (t > 1.8) { k.gone = true; this.brake = null; } }
          else if (t > (k.how === 'step' ? 0.8 : 0.4)) k.gone = true;
          break;
        }
        case 'fly':
          k.x += k.vx * dt; k.y += Math.sin(this.t * 3 + k.id) * 4 * dt;
          if (k.x < -30) k.gone = true;
          // a bird that perches on the fly path: none; the moon whale glides slowly
          break;
        case 'run':
          k.x += k.vx * dt;
          if (age > 7) { k.vx = SPEED * LAYER.mid - 14; k.face = 1; }
          if (x < -30 || x > this.W + 40) k.gone = true;
          break;
        case 'inbound': { // a bird flying in to its branch
          const t = (this.t - k.t0) / 1.4;
          k.flyX = this.W + 30 + (x - this.W - 30) * Math.min(1, t);
          if (t >= 1 || x < k.emergeX) { k.state = 'pose'; k.st = this.t; this.sound = 'chime'; k.flyX = null; }
          break;
        }
        case 'wait': // on the track: waits for the train to stop
          if (this.speed < 2) { k.state = 'pose'; k.st = this.t; this.sound = 'chime'; }
          break;
        default: break;
      }
      // the moon: hoppers bounce in slow motion, and pose at the top of a hop
      if (this.theme.lowG && k.how === 'hop') {
        const ph = ((this.t - k.t0) * 0.7) % 1;
        k.lift = k.state === 'pose' ? 14 : Math.round(Math.sin(ph * Math.PI) * 14);
      }
      if (k.point && this.t >= k.point) { k.point = null; this.pointAt = { k, at: this.t }; addPop(this, 'Look!', this.vis.x, this.trackY - 30, '#ffffff'); }
      // gone off the left of the screen
      if (k.layer !== 'screen' && this.where(k)[0] < -50) k.gone = true;
    }
    for (const k of this.critters) if (k.gone && k.land) { k.land = false; this.landBusy = this.critters.some((o) => !o.gone && o.land); }
    this.critters = this.critters.filter((k) => !k.gone || this.t - k.t0 < 0.1);
  }

  director() {
    const e = GAME_SECONDS - this.left;
    if (this.zoomPlan && !this.zoomer && e > this.zoomPlan.at && !this.brake && !this.tunnel) { this.startZoomer(); return; }
    // set pieces
    if (!this.setPieces.track && e > this.plan.trackAt && !this.tunnel) {
      const c = mapCritters(this.map).filter((x) => x.how.includes('track') && isOut(x, this.season, this.day) && !(x.land && this.landBusy));
      this.setPieces.track = true;
      if (c.length) {
        const pick = c.find((x) => x.rarity === 'legend' && this.clues >= 3 && false) || pickWeighted(c.map((x) => [x, RARITIES[x.rarity].weight]), this.r());
        this.spawn(pick, 'track');
        this.say('Whoa! Something on the track!', 0.2, '#ffd43b', true);
      }
      return;
    }
    // the Castle: the drawbridge is up, so the train waits at the moat, and moat animals come up in a row
    if (this.theme.drawbridge && !this.setPieces.bridge && e > this.plan.bridgeAt && !this.brake && !this.tunnel) {
      this.setPieces.bridge = true;
      const until = this.t + 5.5;
      this.bridge = { x: this.dist + this.carX + 100, until };
      this.brake = { at: this.t, bridge: true, until };
      this.say('The drawbridge is up! Wait...', 0.2, '#ffd43b', true);
      const sea = mapCritters(this.map).filter((x) => x.sea && isOut(x, this.season, this.day));
      const mid = this.dist * LAYER.mid;
      for (let i = 0; i < 3 && sea.length; i += 1) {
        const k = this.spawn(pickWeighted(sea.map((x) => [x, RARITIES[x.rarity].weight]), this.r()), 'surface');
        k.x = mid + this.ox + this.VW * (0.3 + i * 0.22); k.emergeX = this.W * 2; k.wait = this.t + 1.2 + i * 1.5; k.point = null;
      }
      return;
    }
    // the Rainforest: the afternoon downpour
    if (this.theme.downpour && !this.poured && e > this.plan.pourAt && this.season !== 'winter' && this.weather !== 'rain') {
      this.poured = true; this.weather = 'rain'; this.theme = { ...this.theme, sky: ['#5c7a6a', '#a9c2b4'] }; this.sky = this.paintSky();
      this.say('Here comes the rain! Frogs love it.', 0.2, '#a5d8ff', true);
    }
    // the side track: a junction, with a lever to pull for a few seconds (once it is open)
    if (!this.setPieces.junction && e > this.plan.junctionAt && !this.tunnel && !this.brake && ROUTES[this.map] && !this.still) {
      this.setPieces.junction = true;
      if (this.found >= ROUTE_AT) {
        this.junction = { at: this.t + 2.5, until: this.t + 5.5 };
        addPop(this, 'Look! A side track!', this.vis.x, this.trackY - 30, '#ffffff');
        this.say('A side track! Pull the lever!', 0.4, '#ffd43b', true);
      } else this.say(`A side track... (${this.found} of ${ROUTE_AT} animals here to open it)`, 0.2, '#e9ecef');
      return;
    }
    if (!this.setPieces.tunnel && e > this.plan.tunnelAt && !this.brake) {
      this.setPieces.tunnel = true;
      const L = 220; const x0 = this.dist + this.W + 20;
      this.tunnel = { x0, x1: x0 + L, bats: false };
      return;
    }
    if (!this.setPieces.clue && e > this.plan.clueAt && this.clues < 3) {
      this.setPieces.clue = true;
      const kinds = this.theme.clues || ['tracks', 'feather'];
      const kind = kinds[Math.floor(this.r() * kinds.length)];
      this.props.push({ layer: 'mid', kind: `clue-${kind}`, clue: true, x: this.dist * LAYER.mid + this.W + 10, y: this.groundY + 1, seed: 1 });
    }
    // no photo for a while: the next animal comes out right where the kid is looking
    if (this.t - this.lastGood > MERCY && !this.mercyNext) {
      const vr = this.viewRect();
      const showing = this.critters.some((k) => !k.gone && k.state === 'pose' && !k.far && ((x) => x > vr.x && x < vr.x + vr.w)(this.where(k)[0]));
      if (!showing) { this.mercyNext = true; this.lastGood = this.t; this.nextAt = Math.min(this.nextAt, this.t + 0.5); }
    }
    if (this.t < this.nextAt || this.brake) return;
    // the legend: three clues bring it in the finale (with a hush first)
    let c = null; let how = null;
    if (((e > this.plan.legendAt && this.clues >= 3) || this.rainbowFull) && !this.legendCame) {
      c = this.pickCritter({ legend: true }); this.legendCame = true;
      if (c) this.say(this.rainbowFull ? 'The rainbow is shining...' : this.theme.underwater ? 'Shh... the fish went quiet...' : 'Shh... the birds went quiet...', 0.2, '#e9ecef', true);
    }
    if (!c) c = this.pickCritter();
    if (!c) { this.nextAt = this.t + 1; return; }
    if (c.rarity === 'legend') this.legendCame = true;
    const ways = c.how.filter((h) => h !== 'track' && (h !== 'surface' || this.waterTop || c.from === 'water'));
    how = ways[Math.floor(this.r() * ways.length)] || 'rise';
    if (how === 'surface' && !this.waterTop && !c.sea) how = 'rise';
    this.spawn(c, how);
    const act = this.act();
    const gap = act === 1 ? 3.4 + this.r() * 1.6 : 2.2 + this.r() * 1.2;
    this.nextAt = this.t + gap;
  }

  // ---------- the camera ----------
  /** Things that can be in a photo now, with their boxes on screen (game pixels). */
  subjects() {
    const out = [];
    for (const k of this.critters) {
      if (k.gone) continue;
      const g = this.geom(k);
      const shown = k.state !== 'sign' && k.state !== 'inbound' && g.show > 0.3 && !this.walled(k) ? 1 : 0;
      // a sign's box: where the animal will come out
      const box = shown ? { x: (g.sx) / Z, y: g.top / Z, w: g.w / Z, h: g.vis / Z } : { x: g.cx - g.w / Z / 2, y: k.y - (k.lift || 0) - (g.h + g.rise) / Z, w: g.w / Z, h: g.h / Z };
      out.push({ k, box, shown, sign: !shown, far: k.far });
    }
    for (const p of this.props) {
      if (!p.clue || p.found) continue;
      const x = this.sx('mid', p.x);
      out.push({ clue: p, box: { x: x - 6, y: p.y - 6, w: 12, h: 7 }, shown: 1 });
    }
    return out;
  }

  /**
   * The camera (Taylor, 2026-11-27): the screen shows the train's own view until a finger
   * touches it; then the camera comes up and the screen IS the viewfinder. The camera pans to
   * bring the touched spot to the middle, but no faster than PAN_CAP, and a better camera can
   * zoom in. GRACE seconds after the finger lifts it goes back down to the train view.
   *   eye: the scene point in the middle of the viewfinder's frame; vf: 0 (train view) .. 1
   * The screen shows the scene round the eye, but once the scene's edge is reached the screen
   * stops and the frame itself slides on, right out to the screen's edge (Taylor, 2026-11-27),
   * so an animal by the edge of the scene can still be put in the frame.
   */
  rest() { return { x: this.ox + this.VW / 2, y: this.oy + this.VH / 2 }; }
  get lensZoom() { return this.cam.lenses[this.lensI || 0] || 1; }
  zoomNow() { return 1 + (this.lensZoom - 1) * (this.vf || 0); }
  /** The part of the scene on the screen now (scene game pixels). */
  viewRect() {
    const z = this.zoomNow(); const w = this.VW / z; const h = this.VH / z;
    const e = this.clampEye({ ...(this.eye || this.rest()) }, z);
    return { x: e.x - w / 2, y: e.y - h / 2, w, h, z };
  }
  /** Screen point -> scene point, and back. */
  toScene(px, py) { const r = this.viewRect(); return [r.x + px / r.z, r.y + py / r.z]; }
  toView(x, y) { const r = this.viewRect(); return [(x - r.x) * r.z, (y - r.y) * r.z]; }
  /** Keeps a camera point where the view stays inside the scene. */
  clampEye(p, z = this.zoomNow()) {
    const w = this.VW / z / 2; const h = this.VH / z / 2;
    p.x = clamp(p.x, w, this.W - w); p.y = clamp(p.y, h, this.H - h);
    return p;
  }
  /** Keeps the frame's middle where the whole frame stays inside the scene (and so on the screen). */
  clampAim(p, z = this.zoomNow()) {
    const w = this.frame.w / z / 2; const h = this.frame.h / z / 2;
    p.x = clamp(p.x, w, this.W - w); p.y = clamp(p.y, h, this.H - h);
    return p;
  }
  /** The viewfinder's frame on the scene now (in the middle of the screen, unless the screen is at the scene's edge). */
  frameNow() {
    const z = this.zoomNow(); const e = this.eye;
    return { x: e.x, y: e.y, w: this.frame.w / z, h: this.frame.h / z };
  }
  resetCamera() {
    const r = this.rest();
    this.eye = { x: r.x, y: r.y, tx: r.x, ty: r.y, speed: 0, focus: 0, beeped: false };
    this.vf = 0; this.finger = null; this.liftAt = -9; this.lastTap = null;
  }
  /** Is the camera up (the screen is the viewfinder)? */
  get looking() { return this.vf >= 0.9; }

  /** The buttons (screen game pixels): the shutter, and the zoom lens above it. */
  get shutter() { return { x: this.VW - 15, y: this.VH - 15, r: 11 }; }
  get zoomButton() { return this.cam.lenses.length > 1 ? { x: this.VW - 15, y: this.VH - 41, r: 9 } : null; }
  onButton(x, y) { const b = this.shutter; return this.phase === 'play' && Math.hypot(x - b.x, y - b.y) <= b.r + 3; }

  tap(x, y) {
    if (this.phase === 'over') {
      if (!this.judged()) { this.judgeAll = true; return; } // tap: show every photo's judging now
      if (this.t - this.overAt > 1.2) { this.reset(); this.phase = 'ready'; }
      return;
    }
    if (this.phase === 'ready') {
      if (this.locked) return;
      this.phase = 'play'; this.lastGood = this.t;
      this.zoomerOpts?.rolled?.(this.map, Boolean(this.zoomPlan));
      return;
    }
    if (this.left <= 0) return;
    const b = this.shutter;
    if (Math.hypot(x - b.x, y - b.y) <= b.r + 3) { this.press(); return; }
    const lv = this.lever;
    if (lv && Math.abs(x - lv.x) <= lv.w / 2 && Math.abs(y - lv.y) <= lv.h / 2) { this.takeRoute(); return; }
    const sb = this.snackButton; const bb = this.bellButton;
    if (Math.hypot(x - sb.x, y - sb.y) <= sb.r + 3) { this.toss(); return; }
    if (Math.hypot(x - bb.x, y - bb.y) <= bb.r + 3) { this.ring(); return; }
    const zb = this.zoomButton;
    if (zb && Math.hypot(x - zb.x, y - zb.y) <= zb.r + 3) {
      this.lensI = ((this.lensI || 0) + 1) % this.cam.lenses.length; this.sound = 'tap';
      if (this.vf > 0) this.liftAt = this.t; // the camera stays up while the lens turns
      this.eye.focus = Math.min(this.eye.focus, 0.4);
      return;
    }
    // a quick second tap in the same spot takes the photo
    const lt = this.lastTap;
    this.lastTap = { x, y, at: this.t };
    if (lt && this.looking && this.t - lt.at < 0.32 && Math.hypot(x - lt.x, y - lt.y) < 14) { this.lastTap = null; this.press(); return; }
    this.finger = { x, y };
    this.aimAt(x, y);
  }

  /** The camera heads for the scene spot under a point of the screen. */
  aimAt(x, y) {
    const [tx, ty] = this.toScene(x, y);
    const p = this.clampAim({ x: tx, y: ty }, this.lensZoom);
    this.eye.tx = p.x; this.eye.ty = p.y;
  }

  /** Old name, kept for callers: aims at a point of the screen. */
  aim(x, y) { this.finger = { x, y }; this.aimAt(x, y); }

  drag(x, y) {
    if (!this.finger || this.phase !== 'play') return;
    this.finger = { x, y };
    this.aimAt(x, y);
  }

  up() { if (this.finger) { this.finger = null; this.liftAt = this.t; } }

  /** The shutter: takes the photo now (in the train view it brings the camera up first). */
  press() {
    if (this.phase !== 'play') return;
    this.shutterAt = this.t;
    if (!this.looking) {
      this.liftAt = this.t;
      if (!this.raisedOnce) this.say('Touch the screen to look around!', 0.25, '#ffffff');
      return;
    }
    this.liftAt = Math.max(this.liftAt, this.t - GRACE * 0.4); // a photo keeps the camera up a moment
    const f = this.frameNow();
    if (this.film <= 0) { addPop(this, 'Out of film!', f.x, f.y - 10, '#ff8787'); return; }
    this.snap({ x: f.x, y: f.y, w: f.w, h: f.h, focus: this.eye.focus, speed: this.eye.speed, rel: this.eye.rel, followed: this.eye.sub, lock: null });
  }

  release() { /* the shutter snaps when pressed; the finger lifting changes nothing */ }

  stepView(dt) {
    const e = this.eye;
    // a treat tossed for a zoomer: the camera stays up and keeps watching it (until it is eaten
    // or missed, or the finger moves the camera)
    const zt = this.zTreat; const watching = zt && !this.finger && (!zt.done || zt.eating);
    if (watching) { this.liftAt = this.t; e.tx = this.sx('mid', zt.x); e.ty = zt.ty; }
    const up = Boolean(this.finger) || this.t - this.liftAt < GRACE;
    this.vf = clamp(this.vf + (up ? dt / 0.13 : -dt / 0.25), 0, 1);
    if (this.vf > 0.9) this.raisedOnce = true;
    if (!up) { const r = this.rest(); e.tx = r.x; e.ty = r.y; }
    // a finger held by the edge of the screen keeps pushing the camera that way
    const f = this.finger;
    if (f && (f.x < this.VW * 0.14 || f.x > this.VW * 0.86 || f.y < this.VH * 0.14 || f.y > this.VH * 0.86)) this.aimAt(f.x, f.y);
    const z = this.zoomNow();
    const t = this.clampAim({ x: e.tx, y: e.ty }, z);
    const dx = t.x - e.x; const dy = t.y - e.y; const d = Math.hypot(dx, dy) * z; // in screen pixels
    const sp = Math.min(6 * d, PAN_CAP * (up ? 1 : 2.2)); // eases in, never faster than the cap
    const step = d > 0 ? Math.min(1, (sp * dt) / d) : 0;
    const ox = e.x; const oy = e.y;
    e.x += dx * step; e.y += dy * step;
    this.clampAim(e, z);
    e.speed = (Math.hypot(e.x - ox, e.y - oy) * z) / Math.max(dt, 1e-3);
    // follow focus (Taylor, 2026-11-30): keeping pace with a moving animal in the frame counts as
    // holding still, so a flier or a runner can be followed and caught sharp (a panning shot)
    e.rel = e.speed;
    const sub = this.vf >= 0.9 ? this.followed() : null;
    if (sub) {
      const [sx, sy] = this.where(sub);
      if (e.sub === sub && e.subAt) e.rel = (Math.hypot((e.x - ox) - (sx - e.subAt[0]), (e.y - oy) - (sy - e.subAt[1])) * z) / Math.max(dt, 1e-3);
      e.subAt = [sx, sy];
    } else e.subAt = null;
    e.sub = sub;
    // watching a treat: drifting along with the scenery is holding still
    if (watching) e.rel = Math.min(e.rel, Math.abs(e.speed - this.speed * LAYER.mid * z));
    const still = Math.min(e.speed, e.rel);
    // focus: closes in while the camera is up and steady (or panning slowly, or keeping pace with
    // the animal it is on); a zoom lens takes longer
    if (this.vf < 0.9) e.focus = 0;
    else if (still < 30) e.focus = Math.min(1, e.focus + dt / (this.cam.focus * (1 + 0.35 * (this.lensZoom - 1))));
    else e.focus = Math.max(0, e.focus - dt * 1.5);
    if (e.focus >= 1 && !e.beeped) { e.beeped = true; this.sound = 'lock'; }
    if (e.focus < 1) e.beeped = false;
  }

  /** The moving animal the frame is on now (for follow focus), or null. */
  followed() {
    const f = this.frameNow(); let best = null; let bd = Infinity;
    for (const k of this.critters) {
      if (k.gone || k.asleep || k.far || !(k.mover || ['leave', 'enter', 'fly', 'run'].includes(k.state)) || k.state === 'sign' || k.state === 'pose') continue;
      const [x, y] = this.where(k); const d = Math.hypot(x - f.x, (y - 6) - f.y);
      if (Math.abs(x - f.x) < f.w * 0.6 && Math.abs(y - 6 - f.y) < f.h * 0.6 && d < bd) { best = k; bd = d; }
    }
    return best;
  }

  // ---------- the side track ----------
  /** The lever's button while the junction is near (screen game pixels), or null. */
  get lever() {
    const j = this.junction;
    if (!j || this.route || this.phase !== 'play' || this.t > j.until) return null;
    return { x: this.VW / 2, y: 33, w: 96, h: 16 }; // under the clock, clear of the train
  }

  /** Down the side track: the scenery from here on is the route's, and its very rare animal is about. */
  takeRoute() {
    const rt = ROUTES[this.map];
    if (!rt || this.route) return;
    this.applyRoute(); this.junction = null; this.sound = 'chime';
    this.say(`Off to ${rt.name}!`, 0.22, '#b2f2bb', true);
  }

  /** The route's look (js/prints.js redraws a photo taken there with this too). */
  applyRoute() {
    const rt = ROUTES[this.map]; if (!rt) return;
    this.route = true;
    this.theme = { ...this.theme, ...rt, name: undefined, dim: undefined, props: rt.props };
    this.routeDim = rt.dim || 0;
    this.sky = this.paintSky();
  }

  // ---------- zoomers ----------
  /** Whether this ride brings a zoomer, which one and when (its own random stream: nothing else shifts). */
  planZoomer() {
    this.zoomer = null; this.zTreat = null; this.zoomPlan = null;
    if (this.still) return;
    const zr = rng((this.seed * 7 + 13) % 2147483647 || 5);
    const list = mapCritters(this.map).filter((c) => c.rarity === 'zoomer');
    const chance = this.zoomerOpts?.chance ? this.zoomerOpts.chance(this.map) : ZOOMER_SHARE;
    if (!list.length || zr() >= chance) return;
    // the one the kid still needs comes more often (7 in 10)
    const has = (c) => Boolean(this.zoomerOpts?.has?.(c.id));
    const pairs = list.map((c) => [c, list.some(has) && !list.every(has) ? (has(c) ? 3 : 7) : 5]);
    const [a, b] = ZOOMER_WINDOW;
    this.zoomPlan = { c: pickWeighted(pairs, zr()), at: a + zr() * (b - a) };
  }

  /** The zoomer's hiding spots' look: the map's own cover for where it hides. */
  zoomerCover(c) {
    if (c.sea) return null; // a sea zoomer hides under the water: rings mark its spots
    const cov = this.theme.covers || {};
    const base = { burrow: 'burrow', log: 'log', rock: 'rock', reeds: 'reeds', bush: 'bush', tower: 'tower' };
    return cov[c.from] || base[c.from] || cov.tree || 'oak';
  }

  /** Its feet's line: the water for a sea zoomer, else the middle ground. */
  zoomerY(c) { return c.sea && this.waterTop ? this.waterY() : this.theme.water ? this.shoreY : this.groundY; }

  /** A zoomer comes: a row of hiding spots appears, and it zips into the first one. */
  startZoomer() {
    const c = this.zoomPlan.c; this.zoomPlan.came = true;
    const zr = rng(Math.floor(this.t * 1000) + 99);
    const look = this.season === 'winter' && c.winterLook ? { ...c.look, ...c.winterLook } : c.look;
    const stride = c.zoom.stride;
    const vr = this.viewRect();
    const mid = this.dist * LAYER.mid;
    // its row starts in the left part of the view and runs ahead (into the scenery coming in),
    // so it stays near the view as the train rolls on
    const sx0 = clamp(vr.x + vr.w * (0.18 + zr() * 0.14), this.W * 0.08, this.W * 0.5);
    const spots = Array.from({ length: ZOOMER_SPOTS }, (_, i) => mid + sx0 + i * stride);
    const y = this.zoomerY(c);
    // clear the row of other scenery, then put its hiding spots down, all the same kind
    const lo = spots[0] - 16; const hi = spots[spots.length - 1] + 16;
    this.props = this.props.filter((p) => p.layer !== 'mid' || p.hides || p.clue || p.x < lo || p.x > hi);
    const kind = this.zoomerCover(c);
    const covers = kind ? spots.map((x, i) => {
      const p = { layer: 'mid', kind, x, y: y + 1, seed: Math.floor(zr() * 1e6), zrow: true, by: y + 1, bounce: this.t + 0.5 + i * 0.12 };
      this.props.push(p); return p;
    }) : [];
    const k = {
      c, how: 'zip', t0: this.t, id: Math.floor(zr() * 1e9), face: 1, layer: 'mid', x: spots[0] - stride, y,
      pics: (f) => critterPic(look, f), zoom: { spots, covers, i: -1, stride, hide: c.zoom.hide, from: spots[0] - stride, to: spots[0], zt: this.t, until: 0, trail: [] },
      state: 'zip', mover: true,
    };
    this.critters.push(k); this.zoomer = k;
    this.snacks += 1; // it brings its own treat
    this.sound = 'whoosh';
    this.say('⚡ Something zipped past!', 0.2, '#ffe066', true);
    if (!this.zoomHint) { this.zoomHint = true; addPop(this, 'Toss a treat between its hiding spots!', this.VW / 2, this.VH * 0.3, '#ffffff'); this.pops[this.pops.length - 1].screen = true; }
    addPop(this, 'So fast!', this.vis.x, this.trackY - 30, '#ffffff');
    this.pointAt = { k, at: this.t };
    return k;
  }

  /** Is an animal inside the view (with a margin, a share of the view's width)? */
  inView(k, pad = 0) {
    const vr = this.viewRect(); const [x] = this.where(k); const m = vr.w * pad;
    return x > vr.x - m && x < vr.x + vr.w + m;
  }

  /** The zoomer's gap j's middle (mid-layer world x). */
  gapMid(k, j) { return k.zoom.spots[j] + k.zoom.stride / 2; }

  /** Starts a zip from where it is to x (a quick one for a short hop). */
  zipTo(k, x) {
    const z = k.zoom;
    z.from = k.x; z.to = x; z.zt = this.t;
    z.dur = ZIP * clamp(Math.abs(x - k.x) / z.stride, 0.45, 1.6);
    k.state = 'zip'; k.mover = true; k.special = null;
    if (Math.abs(x - k.x) > 4) this.sound = this.sound || 'rustle';
  }

  stepZoomer(k, dt) {
    const z = k.zoom; const tr = this.zTreat;
    // its hiding spots bounce one after the other as it arrives (the row is the clue)
    for (const p of z.covers) {
      const u = (this.t - p.bounce) / 0.25;
      p.y = p.by - (u > 0 && u < 1 ? Math.round(Math.sin(u * Math.PI) * 2) : 0);
    }
    switch (k.state) {
      case 'zip': {
        const u = clamp((this.t - z.zt) / (z.dur || ZIP), 0, 1);
        k.x = z.from + (z.to - z.from) * u;
        const arc = k.c.sea ? 10 : ['bird', 'bug', 'hop'].includes(k.c.look.plan) ? 6 : 0;
        k.lift = Math.round(Math.sin(u * Math.PI) * arc);
        z.trail.push([k.x, k.lift, this.t]);
        if (u < 1) break;
        k.lift = 0; k.mover = false;
        if (tr && !tr.done && Math.abs(k.x - tr.x) < 0.5) {
          // at the treat: skid, then eat (the good spot), or brake and sniff (a near miss)
          k.state = 'skid'; k.st = this.t; this.sound = 'tap';
          break;
        }
        if (z.leaving) { k.gone = true; this.zoomer = null; this.zTreat = null; break; }
        // into the next hiding spot
        z.i = z.spots.indexOf(z.to) >= 0 ? z.spots.indexOf(z.to) : z.i + 1;
        k.state = 'sign'; k.st = this.t; z.until = this.t + (z.i === 0 ? FIRST_HIDE : z.hide);
        break;
      }
      case 'skid':
        if (this.t - k.st < SKID) break;
        if (tr.good) {
          k.state = 'pose'; k.st = this.t; k.special = 'eat'; tr.done = true; tr.eating = true; this.sound = 'chime';
          this.liftAt = this.t;
        } else {
          k.state = 'sniff'; k.st = this.t; tr.done = true;
          const side = tr.d > 0 ? 'left' : 'right';
          addPop(this, tr.close ? `So close! A bit to the ${side}` : 'It zipped right past!', this.sx('mid', tr.x), tr.y - 18, '#ffd8a8');
        }
        break;
      case 'pose':
        if (this.t - k.st > ZOOMER_EAT + this.cam.posePlus) { this.zTreat = null; this.onward(k); }
        break;
      case 'sniff':
        if (this.t - k.st > 0.25) { this.zTreat = null; this.onward(k); }
        break;
      case 'sign':
        if (this.t < z.until) break;
        if (z.i >= z.spots.length - 1) { z.leaving = true; this.zipTo(k, k.x + z.stride * 2); break; }
        // a treat in the gap ahead: it stops there; a miss far off the line: it zips past
        if (tr && !tr.done && tr.j === z.i && (tr.good || tr.close)) this.zipTo(k, tr.x);
        else {
          if (tr && !tr.done && tr.j === z.i) { tr.done = true; this.zTreat = null; addPop(this, 'It zipped right past!', this.sx('mid', tr.x), tr.y - 18, '#ffd8a8'); }
          this.zipTo(k, z.spots[z.i + 1]);
        }
        break;
      default: break;
    }
    z.trail = z.trail.filter((q) => this.t - q[2] < 0.22);
    if (this.where(k)[0] < -60) { k.gone = true; this.zoomer = null; this.zTreat = null; }
  }

  /** After the treat: on to the next hiding spot ahead of the treat. */
  onward(k) {
    const z = k.zoom;
    const next = z.spots.find((x) => x > k.x + 1);
    if (next == null) { z.leaving = true; this.zipTo(k, k.x + z.stride * 2); return; }
    this.zipTo(k, next);
  }

  /**
   * A treat tossed while a zoomer is about, near its row: it lands where the camera looks, and
   * only the middle of a gap ahead of it will stop it. Answers false when the zoomer is no part
   * of it (the snack goes to the other animals as before).
   */
  tossZoomer() {
    const k = this.zoomer;
    if (!k || k.gone || k.zoom.leaving) return false;
    const z = k.zoom; const e = this.eye;
    const tx = e.x + this.dist * LAYER.mid;
    if (tx < z.spots[0] - z.stride || tx > z.spots[z.spots.length - 1] + z.stride) return false;
    if (this.zTreat && !this.zTreat.done) { this.say('Your treat is waiting for it!', 0.3, '#e9ecef'); return true; }
    const first = k.state === 'sign' ? z.i : z.i + 1;
    let j = -1; let d = Infinity;
    for (let g = Math.max(0, first); g < z.spots.length - 1; g += 1) {
      const dd = tx - this.gapMid(k, g);
      if (Math.abs(dd) < Math.abs(d)) { d = dd; j = g; }
    }
    const aim = ZOOMER_AIM[this.cam.tier - 1] ?? ZOOMER_AIM[0];
    const y = k.y;
    const pic = k.pics('pose');
    const good = j >= 0 && Math.abs(d) <= aim;
    const close = j >= 0 && !good && Math.abs(d) <= ZOOMER_CLOSE;
    this.zTreat = { x: good || close ? tx : tx, y, j, good, close, d, at: this.t, ty: y - pic.height / Z / 2 };
    if (j < 0) { this.zTreat.done = true; addPop(this, 'Too late: it has gone past!', e.x, e.y - 10, '#ffd8a8'); }
    this.snacks -= 1; this.sound = 'tap';
    addPop(this, 'Treat!', e.x, e.y - 10, '#ffa8a8');
    this.liftAt = this.t;
    return true;
  }

  /** The treat on the ground, the zoomer's tracks behind it, and the speed streak while it zips. */
  drawZoomer(ctx, k) {
    const z = k.zoom; const P = (col, a, b, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(Math.round(a), Math.round(b), w, h); };
    const streak = k.c.zoom.streak || '#ffffff';
    if (k.state === 'sign') {
      // a quick flick of its tail now and then, and a leaf or two hopping off the cover
      const x = this.sx('mid', k.x) * Z; const y = k.y * Z;
      if (k.c.sea) { const r = 3 + ((this.t * 9) % 6); P('#e7f5ff', x - r, y - 1, r * 2, 1); return true; }
      const ph = (this.t * 2.2 + (k.id % 10) / 10) % 1;
      if (ph < 0.18) { P(INK, x + 5, y - 9, 4, 5); P(k.c.look.dark || k.c.look.fur, x + 6, y - 8, 2, 3); }
      if (ph > 0.5 && ph < 0.7) { P('#ffffff', x - 4, y - 16 - ph * 6, 2, 2); P(streak, x + 3, y - 18 - ph * 4, 2, 2); }
      return true;
    }
    if (k.state === 'skid') { // a fan of dust kicked up ahead as it skids to a stop
      const x = this.sx('mid', k.x) * Z; const y = k.y * Z; const u = (this.t - k.st) / SKID;
      for (let i = 0; i < 4; i += 1) P(k.c.sea ? '#e7f5ff' : '#ffffff', x + 8 + i * 3 + u * 4, y - 2 - i * 2 - u * 3, 2, 2);
      return false;
    }
    if (k.state !== 'zip') return false;
    // the zip: stretched out, no legs (one long blur), faint copies behind, and speed lines
    const pic = k.pics(k.c.sea || k.c.look.plan === 'wader' ? 'stand' : ['bird', 'bug'].includes(k.c.look.plan) && !k.c.look.runs ? 'fly' : 'walk');
    const w = Math.round(pic.width * 1.5); const h = Math.max(8, Math.round(pic.height * 0.8));
    const ghost = w > 50 ? 0.2 : 0.38;
    const drawAt = (wx, lift, a) => {
      const sx = this.sx('mid', wx) * Z; const top = k.y * Z - h - lift * Z;
      ctx.save(); ctx.globalAlpha = a;
      ctx.translate(Math.round(sx * 2), 0); ctx.scale(-1, 1); // faces right, the way it runs
      ctx.drawImage(pic, Math.round(sx - w / 2), Math.round(top), w, h);
      ctx.restore();
    };
    const tr = z.trail;
    for (let i = 0; i < tr.length - 1; i += Math.max(1, Math.floor(tr.length / 3))) drawAt(tr[i][0], tr[i][1], 0.12 + ghost * (i / tr.length));
    drawAt(k.x, k.lift || 0, 1);
    const sx = this.sx('mid', k.x) * Z; const cy = k.y * Z - h / 2 - (k.lift || 0) * Z;
    for (let i = 0; i < 3; i += 1) { const col = i === 1 ? '#ffffff' : i === 2 ? (k.c.look.dark || INK) : streak; const lx = sx - w / 2 - 10 - i * 6 - ((this.t * 60) % 4); const ly = cy - h * 0.3 + i * h * 0.3; P(INK, lx - 1, ly - 1, 18 + i * 4, 4); P(col, lx, ly, 16 + i * 4, 2); }
    // a puff of dust (or spray) where it took off
    const u = (this.t - z.zt) / 0.2;
    if (u < 1) { const fx = this.sx('mid', z.from) * Z; const fy = k.y * Z; for (let i = 0; i < 3; i += 1) P(k.c.sea ? '#e7f5ff' : '#ffffff', fx - 4 - i * 3 - u * 6, fy - 2 - i * 2 - u * 4, 2, 2); }
    return true;
  }

  /** The treat waiting on the ground (a strawberry, like the snack button), and the spots' rings on water. */
  drawZoomerGround(ctx) {
    const k = this.zoomer; const P = (col, a, b, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(Math.round(a), Math.round(b), w, h); };
    if (k && !k.gone && k.c.sea) for (const x of k.zoom.spots) { const sx = this.sx('mid', x) * Z; const y = k.y * Z; P('#a5d8ff', sx - 6, y, 12, 1); P('#e7f5ff', sx - 3, y - 1, 6, 1); }
    const t = this.zTreat;
    if (!t || t.eating) return;
    if (t.done && !(k && (k.state === 'skid' || k.state === 'sniff'))) return;
    const mx = this.sx('mid', t.x) * Z - 2; const my = t.y * Z - 5;
    P(INK, mx - 1, my - 1, 6, 6); P('#e03131', mx, my, 4, 4); P('#ff8787', mx, my, 2, 2); P('#2f9e44', mx + 1, my - 2, 2, 2);
  }

  // ---------- snacks and the bell ----------
  /** The snack and bell buttons sit up the right side, above SNAP and the zoom (clear of the buddies). */
  get snackButton() { return { x: this.VW - 15, y: this.VH - (this.zoomButton ? 66 : 41), r: 9 }; }
  get bellButton() { return { x: this.VW - 15, y: this.VH - (this.zoomButton ? 90 : 65), r: 9 }; }

  /** The special pose that suits an animal: wings for fliers, a splash in the water, else a jump. */
  specialFor(k) {
    if (k.far) return null;
    if (k.how === 'fly' || k.how === 'perch' || k.c.look?.flies) return 'wings';
    if (k.c.sea || k.how === 'surface') return 'splash';
    return 'jump';
  }

  /** An animal stops and looks at the camera now (a mover goes on afterwards). */
  lookNow(k, special = null) {
    if (k.state === 'fly' || k.state === 'run') k.after = k.state;
    k.asleep = false; k.state = 'pose'; k.st = this.t; k.special = special; k.flyX = null; k.wait = null;
  }

  /** Wakes a hider: it comes out at once (and does lure's pose when it does). */
  wake(k, lure) { k.asleep = false; k.emergeX = Infinity; k.wait = null; k.lure = lure; }

  /**
   * A snack, tossed where the camera looks: the nearest hider (or a sleeper) there comes out to
   * eat it, facing the camera for a long pose; or the next animal of the map comes for it.
   * Nothing comes: the snack is kept.
   */
  toss() {
    if (this.phase !== 'play') return;
    if (this.snacks <= 0) { this.say('No snacks left!', 0.3, '#ff8787'); return; }
    if (this.tossZoomer()) return;
    const e = this.eye; const vr = this.viewRect();
    const near = this.critters.filter((k) => !k.gone && !k.far && !k.bat && k.layer === 'mid' && ['sign', 'emerge', 'pose'].includes(k.state) && k.how !== 'perch' && k.special !== 'eat' && Math.abs(this.where(k)[0] - e.x) < vr.w * 0.7)
      .sort((a, b) => Math.abs(this.where(a)[0] - e.x) - Math.abs(this.where(b)[0] - e.x));
    let k = near[0];
    if (k) { if (k.state === 'sign') this.wake(k, 'eat'); else this.lookNow(k, 'eat'); }
    else {
      // the next animal of the map scurries over to it
      for (let i = 0; i < 6 && !k; i += 1) {
        const c = this.pickCritter();
        const ways = c ? c.how.filter((h) => h === 'rise' || h === 'step' || h === 'hop') : [];
        if (!ways.length || (c.land && this.landBusy)) continue;
        k = this.spawn(c, ways[Math.floor(this.r() * ways.length)]);
        const shift = this.dist * LAYER.mid + clamp(e.x + 10, vr.x + 12, vr.x + vr.w - 12) - k.x;
        k.x += shift; if (k.cover) k.cover.x += shift;
        k.point = null; this.wake(k, 'eat');
      }
    }
    if (!k) { this.say('Nobody came for it... try somewhere else', 0.3, '#e9ecef'); return; }
    this.snacks -= 1; this.sound = 'tap';
    addPop(this, 'Snack!', e.x, e.y - 10, '#ffa8a8');
  }

  /** The bell: every animal in view (and sleepers nearby) looks at the camera; some do a special pose. */
  ring() {
    if (this.phase !== 'play') return;
    const wait = BELL_REST - (this.t - this.bellAt);
    if (wait > 0) { this.say(`The bell rings again in ${Math.ceil(wait)}`, 0.3, '#e9ecef'); return; }
    this.bellAt = this.t; this.sound = 'chime';
    const vr = this.viewRect(); const pad = vr.w * 0.15;
    let n = 0;
    const z = this.zoomer;
    if (z && !z.gone && this.inView(z)) this.say('Too quick for the bell! Toss a treat in its path', 0.3, '#ffe066');
    for (const k of this.critters) {
      if (k.gone || k.bat || k.far || k.zoom) continue;
      const [x, y] = this.where(k);
      const inView = x > vr.x - pad && x < vr.x + vr.w + pad && y > vr.y - pad && y < vr.y + vr.h + pad;
      const sp = this.r() < 0.4 ? this.specialFor(k) : null;
      if (k.asleep && Math.abs(x - this.eye.x) < vr.w * 1.2) { this.wake(k, sp); n += 1; continue; }
      if (!inView) continue;
      if (k.state === 'sign' && k.how !== 'fly') { this.wake(k, sp); n += 1; } else if (['emerge', 'pose', 'fly', 'run'].includes(k.state)) { this.lookNow(k, sp); n += 1; }
    }
    addPop(this, n ? 'Ding! Look here!' : 'Ding!', this.eye.x, this.eye.y - 14, '#ffe066', true);
  }

  /** Zzz over a sleeping hider. */
  drawZzz(ctx, k) {
    const [x, y] = this.where(k); const ph = (this.t * 0.8 + (k.id % 10) / 10) % 1;
    ctx.globalAlpha = 1 - ph * 0.7;
    ctx.fillStyle = '#ffffff';
    for (let n = 0; n < 2; n += 1) { // two z's, the second smaller, drifting up
      const zx = Math.round(x * Z + 4 + ph * 10 + n * 10); const zy = Math.round(y * Z - 34 - ph * 20 - n * 12); const sz = (n ? 5 : 8) + Math.round(ph * 2);
      const zz = (col, o) => { ctx.fillStyle = col; ctx.fillRect(zx - o, zy - o, sz + 2 * o, 2 + 2 * o); ctx.fillRect(zx - o, zy + sz - o, sz + 2 * o, 2 + 2 * o); for (let i = 0; i < sz; i += 1) ctx.fillRect(zx + sz - 2 - i - o, zy + 1 + i - o, 2 + 2 * o, 1 + 2 * o); };
      zz(INK, 1); zz('#ffffff', 0);
    }
    ctx.globalAlpha = 1;
  }

  /** An announcement in the middle of the screen (yFrac: how far down). */
  say(text, yFrac, color = '#ffffff', big = false) {
    addPop(this, text, this.VW / 2, this.VH * yFrac, color, big);
    this.pops[this.pops.length - 1].screen = true;
  }

  snap(v) {
    const { w, h } = v;
    const fr = { x: v.x - w / 2, y: v.y - h / 2, w, h };
    const inside = (b) => {
      const ix = Math.max(0, Math.min(b.x + b.w, fr.x + fr.w) - Math.max(b.x, fr.x));
      const iy = Math.max(0, Math.min(b.y + b.h, fr.y + fr.h) - Math.max(b.y, fr.y));
      return (ix * iy) / Math.max(1, b.w * b.h);
    };
    const cands = this.subjects().filter((o) => o.shown).map((o) => {
      const inF = inside(o.box);
      const dx = (o.box.x + o.box.w / 2 - v.x) / (w / 2); const dy = (o.box.y + o.box.h / 2 - v.y) / (h / 2);
      return { o, inF, off: Math.hypot(dx, dy), dx, dy };
    }).filter((q) => q.inF >= 0.45).sort((a, b) => (b.inF - b.off * 0.5 + (b.o.k === v.lock ? 1 : 0)) - (a.inF - a.off * 0.5 + (a.o.k === v.lock ? 1 : 0)));
    const best = cands[0];
    // too far: no film used, but now the kid knows what a zoom lens is for
    if (best?.o.far && this.zoomNow() < FAR_ZOOM - 0.01) {
      addPop(this, this.cam.zoom ? 'Too far! Zoom in to reach it.' : 'Too far! A zoom lens could reach it.', v.x, v.y - h / 2 - 4, '#ffd43b');
      return;
    }
    this.film -= 1;
    this.flash = this.t;
    this.sound = 'snap';
    // the photo is what was really in the viewfinder (copied in draw)
    const shot = { at: this.t, frame: fr, zoom: this.zoomNow(), map: this.map, weather: this.weather, season: this.season, day: this.day };
    this.capture = shot;
    if (!best) {
      Object.assign(shot, { none: true, quality: 'blurry' });
      addPop(this, this.tunnel && this.dark() > 0.5 ? 'Just the dark!' : 'Just scenery!', v.x, v.y, '#e9ecef');
      this.lastShot = shot; this.roll.push(shot);
      return;
    }
    const o = best.o;
    const moving = Boolean(o.k && (o.k.mover || o.k.state === 'leave' || o.k.state === 'enter'));
    const locked = v.lock && (v.lock === o.k || v.lock === o.clue);
    // a panning shot: the camera kept pace with this moving animal (follow focus)
    const panned = moving && v.followed === o.k && (v.rel ?? 99) < 30;
    let sharp = v.focus >= 1 && (locked || !moving || panned || (v.speed > 8 && v.speed < 80)) && (!o.k || o.k.state !== 'sign');
    const posed = Boolean(o.k && (o.k.state === 'pose' || panned) && this.seen(o.k) >= 0.4); // mostly behind something: no Perfect of a bush
    const centred = best.off < 0.45 && best.inF >= 0.8;
    // the Volcano: a puff of steam in front spoils the photo
    let steamy = false;
    if (sharp && o.k && this.steamOver(o.box)) { sharp = false; steamy = true; this.film += 1; } // the steam's fault: the film comes back
    const fill = (o.box.w * (o.far ? 2.2 : 1)) / w;
    Object.assign(shot, { sharp, posed, centred, moving: moving && sharp, fill, ...(panned && sharp ? { panned: true } : {}) });
    shot.quality = qualityOf(shot);
    if (o.clue) {
      if (sharp) {
        o.clue.found = true; this.cluesFound += 1;
        const n = this.onClue?.(this.map) ?? this.clues + this.cluesFound;
        Object.assign(shot, { clue: o.clue.kind, quality: 'good' });
        addPop(this, `A clue! ${Math.min(3, n)} of 3`, v.x, v.y - 8, '#b2f2bb', true);
        if (n >= 3) this.say('Something legendary is near...', 0.3, '#ffd43b', true);
      } else addPop(this, 'Too blurry to read the clue', v.x, v.y - 8, '#e9ecef');
      this.lastShot = shot; this.roll.push(shot);
      return;
    }
    const c = o.k.c;
    shot.critter = c.id; shot.name = c.name; shot.rarity = c.rarity;
    if (shot.quality === 'perfect') shot.neg = this.negative(o.k, fr);
    shot.slots = slotsOf(shot);
    shot.wanted = c.id === this.wanted;
    // two (or more) animals in one sharp photo: a Pair shot, worth half as much again (Taylor, 2026-11-27)
    shot.special = sharp && posed && o.k.special ? o.k.special : null;
    shot.pair = sharp && cands.some((q) => q.o.k && q.o !== o && q.o.shown && !q.o.far);
    let pts = Math.round(photoPoints(c, shot.quality, shot.wanted) * (shot.pair ? PAIR_BONUS : 1) * (shot.special ? SPECIAL_BONUS : 1));
    // only the best photo of each animal counts in a ride
    const had = this.bestBy[c.id] || 0;
    const gain = Math.max(0, pts - had);
    this.bestBy[c.id] = Math.max(had, pts);
    if (shot.quality !== 'blurry') {
      this.lastGood = this.t;
      const rec = this.onPhoto ? this.onPhoto(shot) : null; // the photo's picture is filled in on the next draw
      shot.record = rec;
      if (shot.gift) { this.say(shot.gift, 0.3, '#b2f2bb', true); this.requests = this.requests.filter((q) => q.c !== c.id); }
      if (rec === 'new') { this.records += 1; pts = gain + NEW_BONUS; this.points += pts; } else { pts = gain; this.points += gain; }
    } else pts = 0;
    shot.points = pts;
    this.lastShot = shot; this.roll.push(shot);
    const q = QUALITY[shot.quality];
    if (c.rarity === 'zoomer' && shot.quality !== 'blurry') { this.say(shot.quality === 'perfect' ? '⚡ ZOOMER CAUGHT! ⚡' : '⚡ Zoomer caught!', 0.2, '#ffe066', true); this.sound = 'fanfare'; }
    if (shot.pair || shot.special || shot.panned) addPop(this, [shot.panned ? 'Panning shot!' : '', shot.special ? `${SPECIALS[shot.special]} x1.5` : '', shot.pair ? 'Pair shot! x1.5' : ''].filter(Boolean).join(' '), v.x, v.y - h / 2 - 12, '#ffd8a8', true);
    addPop(this, shot.quality === 'blurry' ? (steamy ? 'Steam in the way!' : 'Blurry...') : `${q.short}! +${pts}`, v.x, v.y - h / 2 - 3, q.color, shot.quality === 'perfect');
    // Rainbow land: one photo of each color fills the rainbow, and the unicorn comes
    if (this.theme.rainbowHunt && c.color && shot.quality !== 'blurry' && !this.colors.has(c.color)) {
      this.colors.add(c.color);
      this.say(`${c.color[0].toUpperCase()}${c.color.slice(1)} for the rainbow!`, 0.3, RAINBOW.find(([k]) => k === c.color)[1]);
      if (this.colors.size === RAINBOW.length && !this.legendCame) {
        this.rainbowFull = true; this.nextAt = Math.min(this.nextAt, this.t + 1.5);
        this.say('The rainbow is full! Something magical is coming...', 0.22, '#ffffff', true);
      } else if (this.colors.size === RAINBOW.length) { // the unicorn came already: a rainbow bonus instead
        this.points += RAINBOW_BONUS;
        this.say(`Full rainbow! +${RAINBOW_BONUS}`, 0.22, '#ffffff', true);
      }
    }
  }

  /**
   * A photo's NEGATIVE: the few numbers that let js/prints.js redraw it later with this same
   * drawing code (Taylor, 2026-11-27: prints are redrawn from a tiny record, never kept as
   * pictures). About 300 bytes: the screen size, how far the ride had gone, the moment, the
   * frame, the animal (how it came, where, which way it faced) and the scenery inside the frame.
   */
  negative(k, fr) {
    const r1 = (n) => Math.round(n * 10) / 10;
    const near = (p) => { const x = this.sx(p.layer, p.x); return x > fr.x - 50 && x < fr.x + fr.w + 50; };
    const props = this.props.filter((p) => !p.clue && (p.layer === 'mid' || p.layer === 'fore') && near(p)).slice(0, 8)
      .map((p) => ({ l: p.layer === 'fore' ? 'f' : 'm', k: p.kind, x: r1(p.x), y: r1(p.y), s: p.seed, ...(p.perch ? { pe: 1 } : {}), ...(p.hides === k ? { h: 1 } : {}) }));
    const one = (q) => ({ id: q.c.id, how: q.how, l: q.layer, x: r1(q.x), y: r1(q.y), f: q.face, pic: this.look(q), ...(q.state === 'pose' ? { pose: 1 } : {}), ...(q.state === 'pose' && q.special ? { sp: q.special } : {}), ...(q.flyX != null ? { fx: r1(q.flyX) } : {}), ...(q.lift ? { lift: q.lift } : {}), ...(q !== k && q.rise ? { up: q.rise } : {}), ...(q.big ? { big: 1 } : {}), ...(q.far ? { far: 1 } : {}) });
    const inFrame = (b) => b.x + b.w > fr.x && b.x < fr.x + fr.w && b.y + b.h > fr.y && b.y < fr.y + fr.h;
    const others = this.subjects().filter((o) => o.k && o.k !== k && o.shown && inFrame(o.box)).map((o) => o.k).slice(0, 3);
    const cov = k.cover && !this.props.includes(k.cover) ? { k: k.cover.kind, x: r1(k.cover.x), y: r1(k.cover.y), s: k.cover.seed } : null;
    return {
      v: this.flat ? 2 : 3, W: this.VW, H: this.VH, z: Math.round(this.zoomNow() * 100) / 100, t: r1(this.t), d: r1(this.dist), left: Math.round(this.left), fr: [fr.x, fr.y, fr.w, fr.h].map(r1),
      k: { ...one(k), ...(cov ? { cov } : {}) },
      // every other animal in the frame too (Taylor, 2026-11-27: a two-animal photo redraws with both)
      ...(others.length ? { o: others.map(one) } : {}),
      p: props, ...(this.night ? { n: 1 } : {}), ...(this.route ? { rt: 1 } : {}), ...(this.poured ? { pour: 1 } : {}),
    };
  }

  /** How much a steam vent is puffing now (0..1), and whether steam covers a box (game pixels). */
  puff(p) { const ph = (this.t * 0.42 + h2(p.seed, 1)) % 1; return ph < 0.38 ? Math.sin((ph / 0.38) * Math.PI) : 0; }
  steamOver(box) {
    if (!this.theme.vents) return false;
    return this.props.some((p) => {
      if (p.kind !== 'vent' || p.layer !== 'mid' || this.puff(p) < 0.35) return false;
      const x = this.sx('mid', p.x);
      return Math.abs(box.x + box.w / 2 - x) < 13 + box.w * 0.3 && box.y + box.h > p.y - 46 && box.y < p.y;
    });
  }

  // ---------- the ride ----------
  dark() {
    const T = this.tunnel; if (!T) return 0;
    const cx = this.dist + this.carX; // the camera car, in track units
    const a = clamp((cx - T.x0) / 30, 0, 1); const b = clamp((T.x1 - cx) / 30, 0, 1);
    return Math.min(a, b);
  }

  finish() {
    this.phase = 'over'; this.overAt = this.t; this.finger = null; this.resetCamera();
    this.newBest = this.points > this.best;
    if (this.newBest) this.best = this.points;
  }

  step(dt) {
    this.t += dt;
    for (const p of [this.kid, this.vis]) p.move(dt);
    this.pops = this.pops.filter((p) => this.t - p.at < 1.6);
    if (this.phase === 'over') { // a chime for each photo judged
      const n = Math.min(this.judgedCount(), this.judgedShots().length);
      if (n > this.judgeSeen && this.t - this.overAt > 0.3) { this.judgeSeen = n; if (!this.judgeAll) this.sound = 'chime'; }
    }
    if (this.phase !== 'play') return;
    this.left = Math.max(0, this.left - dt);
    // time's up: the ride ends (a shutter press in the same moment still counts)
    if (this.left <= 0) { this.finish(); return; }
    // the train: slows to a stop for an animal on the track, then chugs on
    const want = !this.brake ? SPEED : this.brake.bridge ? (this.t < this.brake.until ? 0 : SPEED) : (this.brake.k.state === 'leave' && this.t - this.brake.k.st > 1 ? SPEED : 0);
    if (this.brake?.bridge && this.t > this.brake.until + 1) this.brake = null;
    if (this.bridge && this.sx('track', this.bridge.x) < -80) this.bridge = null;
    this.speed += (want - this.speed) * (1 - Math.exp(-(want < this.speed ? 2.6 : 0.9) * dt));
    if (this.speed < 0.5 && want === 0) this.speed = 0;
    this.dist += this.speed * dt;
    this.fill();
    // the tunnel: bats with glowing eyes in the dark
    if (this.tunnel) {
      const d = this.dark();
      if (d > 0.8 && !this.tunnel.bats) {
        this.tunnel.bats = true;
        const bat = mapCritters(this.map).find((c) => c.tunnel) || mapCritters('bg-meadow').find((c) => c.tunnel);
        for (let i = 0; i < 2; i += 1) {
          const k = this.spawn(bat, 'fly');
          k.x = this.ox + this.VW * (0.55 + i * 0.3); k.vx = -10 - this.r() * 8; k.y = this.oy + this.VH * (0.2 + i * 0.12); k.state = 'fly'; k.bat = true; k.point = null;
        }
      }
      if (this.dist + this.carX > this.tunnel.x1 + this.W) this.tunnel = null;
    }
    if (this.junction && this.t > this.junction.until) this.junction = null;
    this.director();
    this.stepCritters(dt);
    this.stepView(dt);
  }

  // ---------- drawing (fine pixels) ----------
  paintSky() {
    const W = this.W * Z; const H = this.H * Z; const th = this.theme;
    // the sun, moon and planets sit where the train's own view sees them (T: its top)
    const T = this.oy * Z; const V = this.VH * Z; const L = this.ox * Z; const U = this.VW * Z;
    const c = keptCanvas(W, H); const x = c.getContext('2d');
    // the sky's two colors run into each other in fine dither (a strip 4 wide, laid side by side)
    const tone = skyTone(th.sky[0], th.sky[1], this.horizon * Z + 10);
    const strip = canvas(4, H); const sx4 = strip.getContext('2d');
    for (let j = 0; j < H; j += 1) for (let i = 0; i < 4; i += 1) { sx4.fillStyle = rgbHex(...tone(i, j)); sx4.fillRect(i, j, 1, 1); }
    for (let i = 0; i < W; i += 4) x.drawImage(strip, i, 0);
    if (this.night && !th.stars && !th.underwater) { // a night sky: darker, with stars and a moon
      x.fillStyle = 'rgba(10,14,48,0.55)'; x.fillRect(0, 0, W, H);
      for (let i = 0; i < 70; i += 1) { x.fillStyle = i % 5 ? '#ffffff' : '#ffe066'; x.fillRect(Math.floor(h2(i, 21) * W), Math.floor(h2(i, 22) * this.horizon * Z * 0.9), 1, 1); }
      const mx = L + U * 0.8; const my = T + V * 0.11;
      for (let j = -7; j <= 7; j += 1) for (let i = -7; i <= 7; i += 1) { const d = i * i + j * j; if (d <= 49 && (i - 3) ** 2 + (j + 1) ** 2 > 30) { x.fillStyle = d < 25 ? '#fff9db' : '#ffe066'; x.fillRect(mx + i, my + j, 1, 1); } }
    }
    if (th.stars) for (let i = 0; i < 90; i += 1) { x.fillStyle = ['#ffffff', '#ffd43b', '#b197fc'][i % 3]; x.fillRect(Math.floor(h2(i, 1) * W), Math.floor(h2(i, 2) * this.horizon * Z), 1, 1); }
    const body = th.skyBody || (th.stars ? 'earth' : null);
    if (body === 'planets') { // a ringed golden planet, a little blue one, and a swirl of a galaxy
      const disc = (cx, cy, R, fn) => { for (let j = -R; j <= R; j += 1) for (let i = -R; i <= R; i += 1) if (i * i + j * j <= R * R) { x.fillStyle = fn(i, j); x.fillRect(cx + i, cy + j, 1, 1); } };
      const px0 = Math.round(L + U * 0.74); const py0 = Math.round(T + V * 0.15);
      for (let a = 0; a < Math.PI * 2; a += 0.02) { const rx = Math.round(Math.cos(a) * 21); const ry = Math.round(Math.sin(a) * 5); if (ry < 0) { x.fillStyle = '#fff3bf'; x.fillRect(px0 + rx, py0 + ry, 1, 1); } }
      disc(px0, py0, 11, (i, j) => (j + Math.round(i * 0.2)) % 6 < 2 ? '#f59f00' : i + j < -8 ? '#fff3bf' : '#ffd43b');
      for (let a = 0; a < Math.PI * 2; a += 0.02) { const rx = Math.round(Math.cos(a) * 21); const ry = Math.round(Math.sin(a) * 5); if (ry >= 0) { x.fillStyle = '#fff3bf'; x.fillRect(px0 + rx, py0 + ry, 1, 1); } }
      disc(Math.round(L + U * 0.2), Math.round(T + V * 0.09), 5, (i, j) => (i + j < -3 ? '#d0ebff' : '#4dabf7'));
      const gx = L + U * 0.46; const gy = T + V * 0.22;
      for (let k = 0; k < 2; k += 1) for (let t = 0; t < 1; t += 0.02) { const a = t * 9 + k * Math.PI; const rr = t * 16; x.fillStyle = t < 0.3 ? '#ffffff' : t < 0.6 ? '#e5dbff' : '#9775fa'; x.fillRect(Math.round(gx + Math.cos(a) * rr), Math.round(gy + Math.sin(a) * rr * 0.45), 1, 1); }
    } else if (body === 'rainbow' && !this.night) { // (not at night) a rainbow arching over Rainbow land
      const cx = W * 0.5; const cy = this.horizon * Z + 30; const R0 = W * 0.32;
      x.globalAlpha = 0.55;
      for (let j = 0; j < this.horizon * Z; j += 1) for (let i = 0; i < W; i += 1) {
        const d = Math.hypot(i - cx, (j - cy) * 1.15); const band = Math.floor((d - R0) / 3);
        if (band >= 0 && band < RAINBOW.length) { x.fillStyle = RAINBOW[RAINBOW.length - 1 - band][1]; x.fillRect(i, j, 1, 1); }
      }
      x.globalAlpha = 1;
    } else if (body === 'rays') { // under the sea: sun rays slanting down, and the shimmering surface far above
      x.globalAlpha = 0.1; x.fillStyle = '#ffffff';
      if (!this.night) for (let k = 0; k < 6; k += 1) { const x0 = W * (0.05 + k * 0.19); x.beginPath(); x.moveTo(x0, 0); x.lineTo(x0 + 14, 0); x.lineTo(x0 + 70, H * 0.8); x.lineTo(x0 + 40, H * 0.8); x.closePath(); x.fill(); }
      x.globalAlpha = 1;
      for (let i = 0; i < W; i += 1) { const y = 2 + Math.round(Math.sin(i / 7) * 1.5 + Math.sin(i / 3) * 0.6); x.fillStyle = '#d0ebff'; x.fillRect(i, y, 1, 1); }
    }
    if (body === 'earth') { // the earth
      const ex = L + U * 0.4; const ey = T + V * 0.25; const R = 9;
      for (let j = -R; j <= R; j += 1) for (let i = -R; i <= R; i += 1) if (i * i + j * j <= R * R) { x.fillStyle = h2(i + 40, j + 40) > 0.62 ? '#51cf66' : (i + j < -6 ? '#a5d8ff' : '#4dabf7'); x.fillRect(ex + i, ey + j, 1, 1); }
    } else if (this.weather === 'sunny' && !this.night && body !== 'sunset' && body !== 'rays' && body !== 'planets') {
      const sx = L + U * 0.78; const sy = T + V * 0.12;
      for (let j = -8; j <= 8; j += 1) for (let i = -8; i <= 8; i += 1) { const d = i * i + j * j; if (d <= 64) { x.fillStyle = d < 36 ? '#fff3bf' : '#ffe066'; x.fillRect(sx + i, sy + j, 1, 1); } }
    }
    return c;
  }

  /** The screen: the camera's view of the scene (drawn whole, then the view is copied out). */
  draw(ctx) {
    if (!this.sceneCanvas || this.sceneCanvas.width !== this.W * Z) this.sceneCanvas = canvas(this.W * Z, this.H * Z);
    this.drawScene(this.sceneCanvas.getContext('2d'));
    const r = this.viewRect();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.sceneCanvas, Math.round(r.x * Z), Math.round(r.y * Z), Math.round(r.w * Z), Math.round(r.h * Z), 0, 0, ctx.canvas.width, ctx.canvas.height);
  }

  /** The whole scene, in fine pixels (js/prints.js draws a print's scene with this too). */
  drawScene(ctx) {
    const th = this.theme; const W = this.W * Z; const H = this.H * Z;
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.sky, 0, 0);
    const P = (col, a, b, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(Math.round(a), Math.round(b), w, h); };
    const shake = this.speed > 1 ? Math.round(Math.sin(this.t * 31) * 0.6) : 0;
    // clouds, drifting
    // the sunset: the sun sinks into the sea during the ride
    const dusk = th.dusk && !this.night ? clamp((GAME_SECONDS - this.left) / GAME_SECONDS, 0, 1) : 0;
    if (th.dusk && !this.night) {
      ctx.fillStyle = `rgba(214,51,108,${0.32 * dusk})`; ctx.fillRect(0, 0, W, this.horizon * Z);
      const sy00 = this.oy * Z + this.VH * Z * 0.12; const sx0 = Math.round((this.ox + this.VW * 0.66) * Z); const sy0 = Math.round(sy00 + (this.horizon * Z - sy00 + 4) * dusk); const R = 15;
      for (let j = -R; j <= R; j += 1) for (let i = -R; i <= R; i += 1) { const d = i * i + j * j; if (d <= R * R) P(d < (R - 5) ** 2 ? '#fff3bf' : mix('#ffd43b', '#ff6b6b', dusk), sx0 + i, sy0 + j); }
    }
    if (!th.stars && !th.underwater) {
      const art = this.artOf();
      const col = this.weather === 'rain' || this.weather === 'snow' ? '#c9d1db' : th.dusk ? mix('#ffffff', '#ffa8a8', Math.round(dusk * 6) / 6) : '#ffffff';
      let pics = art.clouds.get(col);
      if (!pics) { pics = trainClouds(col, C(th.sky[0])); art.clouds.set(col, pics); }
      for (let i = 0; i < 4; i += 1) {
        const cx = ((i * 157 - this.dist * 0.03 - this.t * 2) % (W + 120) + W + 120) % (W + 120) - 60; const cy = Math.round(this.oy * Z * 0.6) + 16 + i * 13;
        const pic = pics[i]; ctx.drawImage(pic, Math.round(cx + 17 - pic.width / 2), cy + 8 - pic.height);
      }
    }
    // far: hills (or peaks, or craters), scrolling slowly
    const far = this.dist * LAYER.far * Z;
    const hz = this.horizon * Z;
    if (seaLand(th.far)) { ctx.fillStyle = mix(th.water[0], th.sky[1], 0.35); ctx.fillRect(0, hz - 3, W, 40); }
    if (th.far === 'mesas') this.drawMesas(ctx, far, hz); else this.drawFar(ctx, far, hz);
    this.drawFarSights(ctx, far, hz);
    // far animals (specks without a zoom lens)
    for (const k of this.critters) if (k.far && !k.gone) this.drawCritter(ctx, k);
    // water (the fjord): a bay between the far shore and the near shore
    if (th.water) {
      const w0 = this.waterTop * Z; const w1 = this.shoreY * Z;
      const art = this.artOf();
      if (!art.water) art.water = paintTrainWater(th.water.map(C), C(th.hills[1]), W, w1 + 30 - w0, w1 - w0).canvas();
      ctx.drawImage(art.water, 0, w0);
      const mid = this.dist * LAYER.mid * Z;
      for (let i = 0; i < 40; i += 1) { const wx = ((h2(i, 9) * 900 - mid * 0.8) % (W + 40) + W + 40) % (W + 40) - 20; P('#a5d8ff', wx, w0 + 6 + h2(i, 4) * (w1 - w0 - 10), 6, 1); }
    }
    // the middle ground
    const g = th.ground; const gy = (th.water ? this.shoreY : this.groundY) * Z - 4;
    // tufts of grass (or snow lumps, or moon dust) on the middle ground, moving with it
    const gm = this.dist * LAYER.mid * Z;
    {
      const art = this.artOf();
      if (!art.ground || art.ground.height !== H - gy) art.ground = paintTrainGround(g, H - gy).canvas();
      const GP = art.ground.width; const off = ((Math.round(gm) % GP) + GP) % GP;
      for (let i = -off; i < W; i += GP) ctx.drawImage(art.ground, i, gy);
    }
    for (let i = 0; i < 60; i += 1) {
      const span = W + 40; const gx = ((h2(i, 7) * 2000 - gm) % span + span) % span - 20; const gyy = gy + 4 + Math.floor(h2(i, 8) * (this.trackY * Z - gy - 30));
      const tuft = th.snow ? '#ffffff' : th.stars ? '#b4b8d8' : mix(g[0], '#ffffff', 0.2); const dk = mix(g[1], INK, 0.15);
      if (th.stars || th.underwater || seaLand(th.far)) { P(tuft, gx, gyy, 3, 2); P(dk, gx, gyy + 2, 3, 1); P(tuft, gx + 5, gyy + 1, 2, 1); continue; }
      P(tuft, gx, gyy, 1, 2); P(tuft, gx + 2, gyy - 1, 1, 3); P(tuft, gx + 4, gyy, 1, 2); P(dk, gx, gyy + 2, 5, 1);
    }
    // sea animals surface in the bay, behind the near shore
    for (const k of this.critters) if (!k.gone && !k.far && k.c.sea && k.layer !== 'screen') this.drawCritter(ctx, k);
    // a zoomer's treat on the ground (and its spots' rings on the water)
    this.drawZoomerGround(ctx);
    // props and animals on the middle ground, back to front
    const mids = [...this.props.filter((p) => p.layer === 'mid'), ...this.critters.filter((k) => !k.gone && !k.far && !(k.c.sea && k.layer !== 'screen') && k.layer === 'mid')];
    mids.sort((a, b) => (this.depth(a) - this.depth(b)) || ((a.hides ? 1 : 0) - (b.hides ? 1 : 0)));
    for (const o of mids) {
      if (o.c) this.drawCritter(ctx, o);
      else this.drawProp(ctx, o);
    }
    // sleepers' zzz, over their cover
    for (const k of this.critters) if (k.asleep && !k.gone) this.drawZzz(ctx, k);
    // the Volcano: steam vents puff over whatever is behind them
    if (th.vents) for (const p of this.props) if (p.kind === 'vent' && p.layer === 'mid') this.drawSteam(ctx, p);
    // the track
    const ty = this.trackY * Z;
    const tr = this.dist * Z;
    P(mix(g[1], '#000000', 0.15), 0, ty - 4, W, 10);
    for (let i = -((tr) % 16); i < W; i += 16) P('#6e4b2a', i, ty + 1, 10, 3);
    P('#adb5bd', 0, ty - 1, W, 2); P('#ffffff', 0, ty - 1, W, 1);
    // a post now and then, whooshing by
    for (let i = -((tr * 1) % 260); i < W; i += 260) {
      if (th.post === 'lamp') { P('#adb5bd', i + 40, ty - 34, 2, 34); P(Math.floor(this.t * 2 + i) % 2 ? '#ff6b6b' : '#c92a2a', i + 39, ty - 36, 4, 3); continue; }
      if (th.post === 'cane') { for (let k = 0; k < 34; k += 1) P(Math.floor((k + 0) / 4) % 2 ? '#e03131' : '#ffffff', i + 40, ty - 34 + k, 3, 1); for (let a = 0; a <= Math.PI; a += 0.15) P(Math.floor(a * 3) % 2 ? '#e03131' : '#ffffff', i + 35 + Math.round(Math.cos(a) * 6.5), ty - 34 - Math.round(Math.sin(a) * 6), 3, 2); continue; }
      if (th.post === 'star') { P('#b197fc', i + 40, ty - 34, 2, 34); const tw = Math.floor(this.t * 3 + i) % 2; P('#ffd43b', i + 37, ty - 38, 8, 2); P('#ffd43b', i + 40, ty - 41, 2, 8); if (tw) P('#fff9db', i + 40, ty - 38, 2, 2); continue; }
      if (th.post === 'tube') continue;
      P('#5c3a1e', i + 40, ty - 34, 3, 34); P('#8b5a2b', i + 32, ty - 36, 18, 6); P('#b07a45', i + 33, ty - 35, 16, 1); P('#5c3a1e', i + 34, ty - 33, 14, 1);
    }
    // the embankment
    for (let j = ty + 6; j < H; j += 1) { ctx.fillStyle = j < ty + 9 ? '#868e96' : j < ty + 14 ? mix(th.bank || g[2], '#868e96', 0.4) : th.bank || g[2]; ctx.fillRect(0, j, W, 1); }
    for (let i = 0; i < 50; i += 1) { const span = W + 20; const gx = ((h2(i, 11) * 3000 - tr) % span + span) % span - 10; const gyy = ty + 10 + Math.floor(h2(i, 12) * (H - ty - 14)); P(mix(th.bank || g[2], '#ffffff', 0.18), gx, gyy, 3, 1); P(mix(th.bank || g[2], INK, 0.3), gx + 1, gyy + 1, 3, 1); }
    // the tunnel: a hill the track goes through, with a stone arch at each end
    const drawTunnel = () => {
    if (this.tunnel) {
      const a = (this.tunnel.x0 - this.dist) * Z; const b = (this.tunnel.x1 - this.dist) * Z;
      const style = th.tunnelStyle || 'stone';
      if (style === 'wormhole' && b > -120 && a < W + 120) { // a swirling portal at each end, and nothing else
        for (const sx of [a, b]) {
          if (sx < -70 || sx > W + 70) continue;
          const cols = ['#ffd43b', '#f783ac', '#9775fa', '#4dabf7', '#1a0f40'];
          for (let k = 0; k < 5; k += 1) { const R = 44 - k * 8; for (let q = 0; q < Math.PI * 2; q += 0.03) { const wob = Math.sin(q * 5 + this.t * 4 + k) * 1.5; P(cols[k], sx + Math.cos(q) * (R * 0.55 + wob), ty - 40 + Math.sin(q) * (R + wob), 3, 3); } }
          for (let j = -26; j <= 26; j += 1) { const half = Math.round(13 * Math.sqrt(1 - (j * j) / 676)); P('#0b0620', sx - half, ty - 40 + j, half * 2 + 1, 1); }
        }
      } else if (b > -120 && a < W + 120) {
        const hill = style === 'lava' ? '#3d3330' : style === 'cave' ? '#4a6a8a' : style === 'gate' ? '#9aa0a6' : style === 'sandstone' ? '#c87152' : style === 'smugglers' ? PR.rock[3] : th.snow ? '#e9eef5' : th.stars ? '#7d82a8' : mix(th.hills[1], g[1], 0.5);
        if (style === 'gate') { // the castle gatehouse: a stone wall with battlements and two towers
          const x0 = Math.max(-10, Math.floor(a - 40)); const x1 = Math.min(W + 10, Math.ceil(b + 40));
          if (x1 > x0) {
            P(mix(hill, '#000000', 0.35), x0, ty - 121, x1 - x0, 125); P(hill, x0, ty - 120, x1 - x0, 124);
            for (let j = ty - 116; j < ty; j += 8) for (let i = x0 + ((j / 8) % 2) * 8; i < x1; i += 16) P(mix(hill, '#000000', 0.15), i, j, 1, 8);
            for (let j = ty - 116; j < ty; j += 8) P(mix(hill, '#000000', 0.15), x0, j, x1 - x0, 1);
            for (let i = x0; i < x1; i += 14) { P(mix(hill, '#000000', 0.35), i - 1, ty - 131, 9, 11); P(hill, i, ty - 130, 7, 10); }
          }
          for (const tx of [a - 44, b + 44]) { if (tx < -40 || tx > W + 40) continue; P(mix(hill, '#000000', 0.35), tx - 17, ty - 151, 34, 155); P(mix(hill, '#ffffff', 0.08), tx - 16, ty - 150, 32, 154); for (let i = -16; i < 16; i += 10) P(mix(hill, '#ffffff', 0.08), tx + i, ty - 158, 6, 8); P('#15111c', tx - 2, ty - 120, 4, 9); P('#fcc419', tx - 1, ty - 182, 2, 26); P(Math.floor(this.t * 3) % 2 ? '#7048e8' : '#845ef7', tx + 1, ty - 182, 12, 8); }
        } else
        for (let i = Math.max(0, Math.floor(a - 50)); i < Math.min(W, Math.ceil(b + 50)); i += 1) {
          const e = Math.min(i - (a - 50), b + 50 - i);
          const top = ty - Math.min(150, 10 + e * 1.4) + Math.sin(i / 9) * 2;
          P(mix(hill, '#000000', 0.3), i, top - 1, 1, 1); P(hill, i, top, 1, ty - top + 4); P(mix(hill, '#ffffff', 0.25), i, top, 1, 2);
          const band = top + (ty - top) * 0.45; P(mix(hill, '#000000', 0.08), i, band, 1, ty - band + 4);
          if (style === 'lava' && (i * 5) % 17 === 0) { P('#ff6b1a', i, top + 10 + (i % 19), 1, 4); P('#ffd43b', i, top + 11 + (i % 19), 1, 1); }
          else if (style === 'cave' && (i * 7) % 29 === 0) { P('#ff8787', i, top + 1, 2, 3); P('#ffa94d', i + 3, top, 1, 4); }
          else if (style === 'sandstone') { for (let q = 9; q < ty - top; q += 11) P(q < 26 ? '#ecd0ac' : '#b05745', i, top + q + Math.round(Math.sin(i / 14 + q) * 2), 1, 2); if ((i * 7) % 31 === 0) P('#8f403c', i, top + 14, 1, 26 + (i % 23)); if (e > 14 && (i * 5) % 37 < 9) P(th.snow ? '#f4f8fd' : '#548c48', i, top - 2, 1, 4); }
          else if (style === 'smugglers') { // purple rock with cracks and ledges, jungle hanging over its top
            const w = Math.floor(i + this.dist * Z); const n = 5 + h2(w >> 2, 3) * 9; if (e > 8) { P(PR.leaf[2], i, top - 3, 1, n + 3); P(PR.leaf[h2(w >> 1, 5) > 0.5 ? 4 : 3], i, top - 3, 1, n * 0.55); if (w % 13 === 0) P(PR.leaf[3], i, top + n, 1, 8 + (w % 11)); }
            for (let q = 22; q < ty - top; q += 15) { if (h2(w >> 4, q, 6) < 0.45) continue; const yy = top + q + Math.round(Math.sin(w / 11 + q) * 2.4 + Math.sin(w / 4) * 0.8); P(PR.rock[1], i, yy, 1, 1); P(PR.rock[4], i, yy + 1, 1, 2); } const cl = Math.min(14 + h2(Math.floor(w / 37), 7) * 40, ty - top - 22); if (cl > 4 && w % 37 < 2) P(PR.rock[w % 37 ? 4 : 1], i, top + 20 + h2(Math.floor(w / 37), 8) * 10, 1, cl - 10 > 0 ? cl - 10 : 2);
          }
          else if (!th.stars && !th.snow && (i * 7) % 23 === 0) { P(mix(hill, '#ffffff', 0.3), i, top + 6 + (i % 13), 1, 2); P(mix(hill, '#ffffff', 0.3), i + 2, top + 5 + (i % 13), 1, 3); }
        }
        for (const sx of [a, b]) {
          if (sx < -60 || sx > W + 60) continue;
          // a round-topped stone arch: walls up to the spring line, then a half circle
          for (let d = 0; d <= 52; d += 1) {
            const u = d - 22;
            const out = u <= 0 ? 29 : u <= 29 ? Math.round(Math.sqrt(29 * 29 - u * u)) : -1;
            const inn = u <= 0 ? 20 : u <= 20 ? Math.round(Math.sqrt(20 * 20 - u * u)) : -1;
            if (out < 0) continue;
            const [s0, s1, s2] = style === 'lava' ? ['#1a1210', '#4a3a34', '#2b211d'] : style === 'cave' ? ['#1f3550', '#3d5a7a', '#2f4a68'] : style === 'sandstone' ? ['#5a2834', '#a44e42', '#e2c8a6'] : style === 'smugglers' ? [PR.ink, PR.rock[2], PR.rock[4]] : ['#3b3f46', '#5c636a', '#868e96'];
            P(s0, sx - out - 1, ty - d, out * 2 + 3, 1);
            P((d + Math.floor(sx)) % 6 < 1 ? s1 : s2, sx - out, ty - d, out * 2 + 1, 1);
            if (inn >= 0) P(style === 'lava' ? '#3a1408' : '#15111c', sx - inn, ty - d, inn * 2 + 1, 1);
            if (style === 'lava' && inn >= 0) { P('#ff6b1a', sx - inn, ty - d, 1, 1); P('#ff6b1a', sx + inn, ty - d, 1, 1); }
            if (style === 'gate' && inn >= 0 && d > 30 && d % 4 === 0) P('#343a40', sx - inn, ty - d, inn * 2 + 1, 1); // the portcullis, raised
          }
          if (style === 'smugglers') { // the smugglers' door: a timber frame, a skull on the beam, a lantern on each side
            for (const s2 of [-1, 1]) { const x = sx + s2 * 25 - 4; P(PR.ink, x - 1, ty - 47, 10, 48); P(PR.tar[4], x, ty - 46, 8, 46); P(PR.tar[6], x, ty - 46, 2, 46); P(PR.tar[2], x + 6, ty - 46, 2, 46); for (let q = 0; q < 4; q += 1) P(PR.tar[3], x + 3, ty - 40 + q * 11, 1, 7); }
            P(PR.ink, sx - 37, ty - 58, 75, 12); P(PR.tar[4], sx - 36, ty - 57, 73, 10); P(PR.tar[6], sx - 36, ty - 57, 73, 2); P(PR.tar[2], sx - 36, ty - 49, 73, 2); for (let q = -30; q <= 30; q += 12) P(PR.iron[1], sx + q, ty - 53, 2, 2);
            P(PR.ink, sx - 8, ty - 66, 17, 13); P(PR.ink, sx - 5, ty - 54, 11, 6); P(PR.bone[3], sx - 7, ty - 65, 15, 11); P(PR.bone[4], sx - 6, ty - 65, 8, 4); P(PR.bone[2], sx + 5, ty - 62, 3, 8); P(PR.bone[3], sx - 4, ty - 54, 9, 4); for (const q of [-5, 2]) P(PR.ink, sx + q, ty - 61, 4, 4); P(PR.ink, sx, ty - 56, 1, 2); for (const q of [-2, 0, 2]) P(PR.bone[0], sx + q, ty - 53, 1, 3);
            for (const s2 of [-1, 1]) { const x = sx + s2 * 41; ctx.fillStyle = 'rgba(255,212,110,0.28)'; ctx.fillRect(Math.round(x - 7), ty - 52, 15, 17); P(PR.ink, x - 3, ty - 51, 7, 2); P(PR.ink, x - 3, ty - 49, 7, 10); P(PR.lit[1], x - 2, ty - 48, 5, 8); P(PR.lit[2], x - 1, ty - 46, 3, 4); P(PR.ink, x, ty - 55, 1, 4); P(PR.ink, Math.min(x, sx + s2 * 36), ty - 55, 6, 1); }
          }
        }
      }
    }
    };
    drawTunnel();
    // inside the tunnel: stone walls hide the map
    const dk = this.dark();
    if (dk > 0) {
      ctx.globalAlpha = dk;
      const style = th.tunnelStyle || 'stone';
      const [w0, w1, w2] = { lava: ['#3a160c', '#5a2410', '#ff6b1a'], cave: ['#0f2a44', '#173a5c', '#1f4a70'], wormhole: ['#140a33', '#2a1660', '#9775fa'], sandstone: ['#3a1c28', '#5a2c30', '#74403a'], smugglers: [PR.rock[0], PR.rock[1], PR.rock[2]] }[style] || ['#2a2430', '#3a3342', '#463e50'];
      ctx.fillStyle = w0; ctx.fillRect(0, 0, W, ty + 6);
      const sh = (this.dist * Z) % 24;
      if (style === 'wormhole') { for (let i = 0; i < 40; i += 1) { const x2 = ((h2(i, 1) * W * 2 - this.dist * Z * (1 + h2(i, 2) * 2)) % W + W) % W; P(['#ffd43b', '#f783ac', '#4dabf7', '#ffffff'][i % 4], x2, h2(i, 3) * ty, 10 + h2(i, 4) * 16, 1); } }
      else if (style === 'lava') { for (let j = 0; j < ty; j += 14) for (let i = -sh - ((j / 14) % 2) * 12; i < W; i += 24) { P(w1, i, j, 20, 11); if ((i + j) % 3 === 0) P(w2, i + 4, j + 11, 12, 1); } }
      else for (let j = 0; j < ty; j += 10) for (let i = -sh - ((j / 10) % 2) * 12; i < W; i += 24) { P(w1, i, j, 22, 8); P(w2, i, j, 22, 1); }
      if (style === 'smugglers') for (let i = -((this.dist * Z) % 240) - 120; i < W + 60; i += 120) { // timbers hold the roof up, and between them the loot
        P(PR.ink, i - 1, 0, 13, ty + 6); P(PR.tar[3], i, 0, 11, ty + 6); P(PR.tar[5], i, 0, 3, ty + 6); P(PR.ink, i - 6, ty - 116, 132, 12); P(PR.tar[4], i - 6, ty - 115, 132, 10); P(PR.tar[6], i - 6, ty - 115, 132, 2);
        const n = Math.round((i + this.dist * Z) / 120); const it = keysProp(n % 2 ? 'buriedchest' : 'kegs', n & 3); ctx.drawImage(it.pic, Math.round(i + 62 + it.x), ty - 14 + it.y);
      }
      ctx.globalAlpha = 1;
    }
    // the track animal (in front of the middle ground)
    for (const k of this.critters) if (!k.gone && k.layer === 'screen' && !k.far && k.how === 'track') this.drawCritter(ctx, k);
    // the Castle's drawbridge
    if (this.bridge) this.drawBridge(ctx, ty);
    // the train (not in a print: js/prints.js redraws just the photo)
    if (!this.still) this.drawTrain(ctx, shake);
    // under the sea: the glass tube the train runs in
    if (th.underwater) {
      ctx.fillStyle = 'rgba(208,235,255,0.07)'; ctx.fillRect(0, ty - 78, W, 84);
      P('rgba(231,245,255,0.55)', 0, ty - 78, W, 2); P('rgba(231,245,255,0.25)', 0, ty - 74, W, 1);
      for (let i = -((tr) % 130); i < W; i += 130) { ctx.fillStyle = 'rgba(231,245,255,0.3)'; ctx.fillRect(Math.round(i + 20), ty - 78, 3, 84); ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(Math.round(i + 60), ty - 70, 10, 2); }
    }
    if (this.tunnel && dk === 0) { // going in: the hill and the dark opening cover the front of the train
      const sx = (this.tunnel.x0 - this.dist) * Z;
      if (sx > 0 && sx < W) { ctx.save(); ctx.beginPath(); ctx.rect(sx, 0, W - sx, ty + 6); ctx.clip(); drawTunnel(); ctx.restore(); }
    }
    // flying things over everything
    for (const k of this.critters) if (!k.gone && k.layer === 'screen' && k.how === 'fly') this.drawCritter(ctx, k);
    // a bush right in front, now and then
    for (const p of this.props) if (p.layer === 'fore') this.drawProp(ctx, p);
    // weather (none in the tunnel)
    if (dk < 1) this.drawWeather(ctx);
    // the tunnel's dark, with glowing eyes; a snap's flash lights it up
    if (dk > 0) {
      const lit = this.t - this.flash < 0.25;
      const dim = th.tunnelStyle === 'lava' ? 0.55 : th.tunnelStyle === 'wormhole' ? 0.45 : 0.8;
      ctx.fillStyle = th.tunnelStyle === 'lava' ? `rgba(30,6,0,${(lit ? 0.05 : dim) * dk})` : `rgba(8,6,16,${(lit ? 0.05 : dim) * dk})`;
      ctx.fillRect(0, 0, W, H);
      const tx1 = this.carX * Z + 122;
      if (!lit) {
        // the train stays easy to see in there
        ctx.globalAlpha = 0.75 * dk; this.drawTrain(ctx, shake); ctx.globalAlpha = 1;
        // the engine's headlamp lights the way, and lamps on the wall go by
        ctx.globalAlpha = 0.22 * dk; ctx.fillStyle = '#fff3bf';
        ctx.beginPath(); ctx.moveTo(tx1 - 6, ty - 30); ctx.lineTo(W, ty - 70); ctx.lineTo(W, ty + 6); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = dk;
        for (let i = -((this.dist * Z) % 240); i < W; i += 240) { const lx = i + 120; const ly = ty - 90; ctx.globalAlpha = 0.25 * dk; ctx.fillStyle = '#ffd43b'; ctx.fillRect(lx - 10, ly - 8, 22, 18); ctx.globalAlpha = dk; P('#343a40', lx - 1, ly - 6, 4, 2); P('#ffe066', lx, ly - 4, 2, 4); P('#fff9db', lx, ly - 3, 2, 1); }
        ctx.globalAlpha = 1;
      }
      if (!lit) for (const k of this.critters) if (k.bat && !k.gone) { const g = this.geom(k); const ex = g.sx + (g.pic.eye?.[0] ?? g.w / 2); const ey = g.top + (g.pic.eye?.[1] ?? g.h / 3); const f = Math.sin(this.t * 14 + (k.x || 0)) > 0 ? 1 : 0; P('#8a6a4a', ex - 10, ey + 2 - f * 3, 7, 1); P('#8a6a4a', ex + 5, ey + 2 - f * 3, 7, 1); P('#ffd43b', ex - 3, ey, 2, 2); P('#ffd43b', ex + 2, ey, 2, 2); }
    }
    // the sunset: everything turns pink and dusky as the sun goes down
    if (dusk > 0.4) { ctx.fillStyle = `rgba(80,30,110,${0.32 * ((dusk - 0.4) / 0.6) ** 1.5})`; ctx.fillRect(0, 0, W, H); }
    // night: the land goes a deep storybook blue (baked as a fill, never a CSS filter: night-canvas-filter)
    if (this.routeDim) { ctx.fillStyle = `rgba(10,30,20,${this.routeDim})`; ctx.fillRect(0, 0, W, H); }
    if (this.night) { ctx.fillStyle = th.underwater ? 'rgba(6,18,52,0.42)' : 'rgba(14,18,58,0.38)'; ctx.fillRect(0, 0, W, H); }
    // the photo: copy what was really in the viewfinder
    if (this.capture) {
      const s = this.capture; this.capture = null;
      // the frame on the scene, blown up by the zoom to the size it was on the screen
      const fw = Math.round(s.frame.w * Z); const fh = Math.round(s.frame.h * Z); const zz = s.zoom || 1;
      const pic = canvas(Math.round(fw * zz), Math.round(fh * zz)); const pc = pic.getContext('2d'); pc.imageSmoothingEnabled = false;
      try { pc.drawImage(ctx.canvas, Math.round(s.frame.x * Z), Math.round(s.frame.y * Z), fw, fh, 0, 0, pic.width, pic.height); } catch { /* fine */ }
      if (s.quality === 'blurry') blur(pic);
      s.pic = pic;
    }
    // the flash
    if (this.t - this.flash < 0.09) { ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(0, 0, W, H); }
  }

  /** The pictures painted for the look the ride has now (a side track or a downpour changes it). */
  artOf() {
    if (!this.art || this.art.th !== this.theme) this.art = { th: this.theme, far: new Map(), clouds: new Map(), ground: null, water: null };
    return this.art;
  }

  /** The far land: hills, peaks, a volcano, each stretch painted once (js/trainart.js) and laid along the horizon. */
  drawFar(ctx, far, hz) {
    const art = this.artOf(); const th = this.theme; const W = this.W * Z; const { per, up } = FAR; const f = Math.round(far);
    for (let cell = Math.floor(f / per); cell * per - f < W; cell += 1) {
      let c = art.far.get(cell);
      if (!c) {
        c = paintFarCell(th, th.far, cell).canvas(); art.far.set(cell, c);
        if (art.far.size > 8) art.far.delete(art.far.keys().next().value);
      }
      ctx.drawImage(c, cell * per - f, hz - up);
    }
  }

  /**
   * The Wild West's far skyline: red rock mesas and buttes, each MESA.per wide stretch painted
   * once into its own little canvas (tall striped cliffs: too many pixels to paint every frame).
   */
  drawMesas(ctx, far, hz) {
    const th = this.theme; const W = this.W * Z; const { per, up, down } = MESA;
    this.mesaCells ??= new Map();
    const f = Math.round(far);
    for (let cell = Math.floor(f / per); cell * per - f < W; cell += 1) {
      const key = `${cell}|${th.hills.join()}`;
      let c = this.mesaCells.get(key);
      if (!c) {
        c = keptCanvas(per, up + down); const x = c.getContext('2d');
        for (let u = 0; u < per; u += 1) {
          const wx = cell * per + u; const m = mesaAt(wx); const top = up - Math.round(m.hgt);
          const plain = up - 8 - Math.round(Math.sin(wx / 31) * 3 + Math.sin(wx / 9));
          const wob = Math.round(Math.sin(wx / 13) * 1.5);
          for (let k = 0; top + k < up + down;) {
            const j = top + k;
            let col; let n = 1;
            if (j >= plain) { col = th.hills[1]; n = up + down - j; } // the plain in front
            else if (!m.cliff) { col = mix(th.hills[0], '#e8b07a', 0.25); n = plain - j; } // the skirt of fallen rock
            else if (k < 2) col = '#f2b48a'; // the pale cap rock
            else if (k < 4) col = '#e0956a';
            else { // striped cliffs
              const band = Math.floor((k + wob) / 5) % 4;
              col = band === 1 ? '#b0532f' : band === 3 ? '#d07a4a' : th.hills[0];
              n = Math.min(plain - j, 5 - (((k + wob) % 5) + 5) % 5);
            }
            if (m.cliff && m.shade && k >= 2 && j < plain) col = mix(col, '#5a2418', 0.3);
            x.fillStyle = col; x.fillRect(u, j, 1, Math.max(1, n)); k += Math.max(1, n);
          }
        }
        this.mesaCells.set(key, c);
        if (this.mesaCells.size > 8) this.mesaCells.delete(this.mesaCells.keys().next().value);
      }
      ctx.drawImage(c, cell * per - f, hz - up);
    }
  }

  /** Things on the far hills that scroll with them: the Castle's castle, the Volcano's smoking cone. */
  drawFarSights(ctx, far, hz) {
    const th = this.theme; const W = this.W * Z;
    const P = (col, a, b, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(Math.round(a), Math.round(b), w, h); };
    if (th.far === 'castle') {
      const per = 560;
      for (let k = Math.floor((far - 120) / per); k * per - far < W + 120; k += 1) {
        const cx = k * per + 280 - far; if (cx < -80 || cx > W + 80) continue;
        const base = hz - Math.round(26 + Math.sin((cx + far) / 47) * 10 + Math.sin((cx + far) / 17) * 4) + 3;
        const col = th.snow ? '#aab4c4' : '#8f99ab'; const dk = mix(col, '#2b2f3a', 0.3);
        P(col, cx - 30, base - 16, 60, 16); P(col, cx - 10, base - 30, 20, 30);
        for (const tx of [cx - 34, cx + 26]) { P(col, tx, base - 28, 9, 28); P(dk, tx + 1, base - 32, 2, 4); P(dk, tx + 6, base - 32, 2, 4); P(dk, tx + 3, base - 22, 2, 3); }
        for (let i = -28; i < 30; i += 5) P(col, cx + i, base - 19, 3, 3);
        for (let i = -9; i < 10; i += 5) P(col, cx + i, base - 33, 3, 3);
        P(dk, cx - 3, base - 8, 6, 8); P(dk, cx - 2, base - 24, 2, 3); P(dk, cx + 2, base - 24, 2, 3);
        P('#fcc419', cx, base - 44, 1, 11); P(Math.floor(this.t * 3) % 2 ? '#7048e8' : '#845ef7', cx + 1, base - 44, 7, 4);
      }
    }
    if (th.far === 'keys') { // the long old bridge over the sea, and a little steam train on it (a real railway ran here from 1912 to 1935)
      const per = 1100; const len = 744; const arch = bridgeArch(); const y = hz - 20;
      for (let k = Math.floor((far - len) / per); k * per - far < W; k += 1) {
        const x0 = Math.round(k * per + 40 - far);
        for (let i = 0; i < len; i += 24) if (x0 + i > -24 && x0 + i < W) ctx.drawImage(arch, x0 + i, y);
        const tx = x0 + Math.round((this.t * 5 + 120) % (len - 60)) + 8; const ty = y + 3;
        for (let c = 0; c < 3; c += 1) { P('#5a4a6a', tx + c * 11, ty - 6, 10, 5); P(['#c8605a', '#e0a04e', '#4e9a94'][c], tx + c * 11 + 1, ty - 5, 8, 3); P('#fff0c0', tx + c * 11 + 2, ty - 5, 2, 1); P('#fff0c0', tx + c * 11 + 6, ty - 5, 2, 1); P('#5a4a6a', tx + c * 11 + 2, ty - 1, 2, 1); P('#5a4a6a', tx + c * 11 + 7, ty - 1, 2, 1); }
        P('#3a3450', tx + 33, ty - 8, 4, 7); P('#3a3450', tx + 37, ty - 5, 9, 4); P('#6a6488', tx + 37, ty - 5, 8, 1); P('#3a3450', tx + 43, ty - 8, 2, 3); P('#e0a04e', tx + 34, ty - 7, 2, 2); P('#3a3450', tx + 46, ty - 2, 2, 1);
        for (let i = 0; i < 5; i += 1) { const a = (this.t * 0.35 + i / 5) % 1; const s = 2 + Math.round(a * 5); ctx.fillStyle = `rgba(255,255,255,${0.75 * (1 - a)})`; ctx.fillRect(Math.round(tx + 43 - a * 24), Math.round(ty - 10 - a * 12), s + 1, s); }
      }
    }
    if (th.far === 'buccaneer') { // Skull Rock on its green island, and a pirate ship that sails along the horizon
      const { skull, ship } = buccaneerSights(); const per = 940; const W2 = PR.sea[7];
      for (let k = Math.floor((far - 200) / per); k * per - far < W + 60; k += 1) {
        const x = Math.round(k * per + 250 - far);
        for (let i = -26; i <= 26; i += 1) { const h = Math.round(7 * Math.sqrt(1 - (i / 27) ** 2) + h2(i, k, 4) * 2); P(th.hills[1], x + i, hz - 3 - h, 1, h); P(th.hills[0], x + i, hz - 3 - h, 1, 2); P(PR.sand[5], x + i, hz - 3, 1, 1); if (h2(i, 5) < 0.7) P(W2, x + i, hz - 2, 1, 1); }
        ctx.drawImage(skull, x - 9, hz - 22);
        const sx = Math.round(k * per + 560 + ((this.t * 2.4) % 260) - far); const bob = Math.round(Math.sin(this.t * 1.1 + k) * 0.8);
        ctx.drawImage(ship, sx, hz - 17 + bob); for (let i = 0; i < 24; i += 1) if (h2(i, 1, 3) < 0.75) P(W2, sx + i, hz + 3, 1, 1);
      }
    }
    if (th.far === 'volcano') {
      for (let k = Math.floor((far - 200) / 760); k * 760 - far < W + 200; k += 1) {
        const px = k * 760 + 380 - far; if (px < -120 || px > W + 120) continue;
        const top = hz - 112;
        // lava glowing down the cone
        for (let i = -10; i <= 10; i += 1) { const len = 12 + Math.round(h2(k, i + 20) * 34); for (let j = 0; j < len; j += 1) if ((j + i * 3) % 7 < 4) P(j < 3 ? '#ffd43b' : '#ff6b1a', px + i + Math.round(Math.sin(j / 5 + i) * (j / 12)), top + 4 + j, 1, 1); }
        P('#ff922b', px - 8, top, 16, 3); P('#ffd43b', px - 4, top, 8, 2);
        // a plume of smoke drifting off
        for (let i = 0; i < 7; i += 1) { const a = (this.t * 0.18 + i / 7) % 1; const r = 5 + a * 16; ctx.fillStyle = `rgba(90,80,80,${0.55 * (1 - a)})`; const cy = top - 6 - a * 70; const cx = px + a * 40 + Math.sin(i) * 4; for (let j = -r; j <= r; j += 1) { const half = Math.sqrt(Math.max(0, r * r - j * j)); ctx.fillRect(Math.round(cx - half), Math.round(cy + j * 0.7), Math.round(half * 2), 1); } }
      }
    }
  }

  /** The Volcano's steam vents: a puff now and then that hides what is behind it. */
  drawSteam(ctx, p) {
    const f = this.puff(p); if (f <= 0) return;
    const x = Math.round(this.sx('mid', p.x) * Z); const y = Math.round(p.y * Z);
    for (let i = 0; i < 6; i += 1) {
      const a = ((this.t * 0.42 + h2(p.seed, 1)) % 1) / 0.38;
      const r = 8 + i * 3 + a * 6; const cy = y - 12 - i * 13 - a * 10; const cx = x + Math.sin(i * 1.7 + this.t) * 4;
      ctx.fillStyle = `rgba(245,245,250,${0.82 * f * (1 - i / 9)})`;
      for (let j = -r; j <= r; j += 1) { const half = Math.sqrt(Math.max(0, r * r - j * j)); ctx.fillRect(Math.round(cx - half), Math.round(cy + j * 0.8), Math.round(half * 2), 1); }
    }
  }

  /** The Castle's drawbridge: up while the train waits at the moat, then down to cross. */
  drawBridge(ctx, ty) {
    const P = (col, a, b, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(Math.round(a), Math.round(b), w, h); };
    const sx = this.sx('track', this.bridge.x) * Z; const L = 76;
    const f = clamp((this.t - (this.bridge.until - 1.6)) / 1.6, 0, 1);
    // the moat under the bridge, and the gate tower on the far side
    P(this.theme.water[1], sx, ty - 2, L, 14); P('#a5d8ff', sx + 10, ty + 2, 10, 1); P('#a5d8ff', sx + 44, ty + 6, 12, 1);
    P('#5c636a', sx + L - 1, ty - 141, 30, 151); P('#9aa0a6', sx + L, ty - 140, 28, 150);
    for (let i = 0; i < 28; i += 9) P('#9aa0a6', sx + L + i, ty - 148, 5, 8);
    for (let j = ty - 132; j < ty; j += 10) P('#868e96', sx + L, j, 28, 1);
    P('#15111c', sx + L + 2, ty - 60, 24, 60);
    // the plank, hinged at the tower: straight up, then lowered flat
    const ang = (1 - f) * Math.PI / 2; const px = sx + L; const py = ty - 2;
    for (let t = 0; t <= L; t += 1) {
      const x = px - Math.cos(ang) * t; const y = py - Math.sin(ang) * t;
      P('#3d2a18', x - 3, y - 3, 7, 7);
    }
    for (let t = 0; t <= L; t += 1) { const x = px - Math.cos(ang) * t; const y = py - Math.sin(ang) * t; P(t % 8 < 1 ? '#5c3a1e' : '#8b5a2b', x - 2, y - 2, 5, 5); }
    // chains from the top of the tower to the end of the plank
    const ex = px - Math.cos(ang) * L; const ey = py - Math.sin(ang) * L;
    for (let t = 0; t <= 1; t += 0.03) P('#495057', px + 2 + (ex - px - 2) * t, ty - 110 + (ey - ty + 110) * t, 2, 2);
  }

  drawWeather(ctx) {
    const W = this.W * Z; const H = this.H * Z; const t = this.t;
    if (this.theme.stars) {
      // the moon has no rain: meteors (rain), sparkly star dust (snow), drifting moon dust (mist)
      if (this.weather === 'rain') for (let i = 0; i < 4; i += 1) { const a = (t * 0.7 + h2(i, 5)) % 1.6; if (a > 1) continue; const x = W * (0.2 + h2(i, 6) * 0.9) - a * 160; const y = 10 + h2(i, 7) * 50 + a * 70; for (let k = 0; k < 14; k += 1) { ctx.fillStyle = k < 2 ? '#ffffff' : `rgba(255,212,59,${1 - k / 14})`; ctx.fillRect(Math.round(x + k * 2.3), Math.round(y - k), 2, 1); } }
      if (this.weather === 'snow') for (let i = 0; i < 30; i += 1) { if ((Math.floor(t * 3 + i) % 4)) continue; ctx.fillStyle = ['#ffffff', '#ffd43b', '#b197fc'][i % 3]; ctx.fillRect(h2(i, 1) * W, h2(i, 2) * H * 0.6, 1, 1); }
      if (this.weather === 'mist') { ctx.fillStyle = 'rgba(180,184,216,0.2)'; ctx.fillRect(0, this.groundY * Z - 20, W, 50); }
      return;
    }
    if (this.theme.underwater) {
      // bubbles always rise; the day's weather is sea weather
      for (let i = 0; i < 14; i += 1) { const x = (h2(i, 1) * W + Math.sin(t * 2 + i) * 3 - (this.weather === 'wind' ? t * 30 : 0) % W + W) % W; const y = H - ((t * (18 + h2(i, 3) * 20) + h2(i, 2) * H) % H); ctx.fillStyle = 'rgba(231,245,255,0.7)'; ctx.fillRect(Math.round(x), Math.round(y), 2, 2); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); }
      if (this.weather === 'snow') { ctx.fillStyle = 'rgba(255,255,255,0.8)'; for (let i = 0; i < 50; i += 1) ctx.fillRect((h2(i, 1) * W - t * 4 + W * 4) % W, (h2(i, 2) * H + t * 6) % H, 1, 1); }
      if (this.weather === 'rain') { ctx.fillStyle = 'rgba(105,219,124,0.12)'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = 'rgba(169,227,75,0.7)'; for (let i = 0; i < 40; i += 1) ctx.fillRect((h2(i, 1) * W - t * 8 + W * 4) % W, (h2(i, 2) * H + Math.sin(t + i) * 4 + H) % H, 1, 1); }
      if (this.weather === 'mist') { ctx.fillStyle = 'rgba(40,90,100,0.22)'; ctx.fillRect(0, 0, W, H); }
      if (this.weather === 'wind') { ctx.fillStyle = 'rgba(231,245,255,0.35)'; for (let i = 0; i < 6; i += 1) { const x = W - ((t * 90 + i * 97) % (W + 60)); ctx.fillRect(x, 20 + h2(i, 3) * H * 0.6 + Math.sin(t * 3 + i) * 3, 18, 1); } }
      return;
    }
    if (this.theme.rainbowHunt && this.weather === 'rain') { const cols = RAINBOW.map((c) => c[1]); for (let i = 0; i < 60; i += 1) { ctx.fillStyle = cols[i % cols.length]; const x = (h2(i, 1) * W - t * 10 + W * 4) % W; const y = (h2(i, 2) * H + t * 70) % H; ctx.fillRect(x, y, 1, 3); } return; }
    if (this.theme.rainbowHunt && this.weather === 'mist') { ctx.fillStyle = 'rgba(252,194,215,0.25)'; ctx.fillRect(0, this.horizon * Z - 30, W, 70); ctx.fillStyle = 'rgba(255,240,246,0.15)'; ctx.fillRect(0, 0, W, H); return; }
    if (this.weather === 'rain') { ctx.fillStyle = 'rgba(200,220,255,0.55)'; for (let i = 0; i < 70; i += 1) { const x = (h2(i, 1) * W + t * 40 - (t * 160 + h2(i, 2) * H) * 0.3) % W; const y = (h2(i, 2) * H + t * 160) % H; ctx.fillRect((x + W) % W, y, 1, 4); } }
    if (this.weather === 'snow') { ctx.fillStyle = '#ffffff'; for (let i = 0; i < 60; i += 1) { const x = (h2(i, 1) * W - t * 25 + Math.sin(t + i) * 6 + W * 4) % W; const y = (h2(i, 2) * H + t * 18) % H; ctx.fillRect(x, y, i % 3 ? 1 : 2, i % 3 ? 1 : 2); } }
    if (this.weather === 'mist') { ctx.fillStyle = 'rgba(235,240,245,0.28)'; ctx.fillRect(0, this.horizon * Z - 30, W, 70); ctx.fillStyle = 'rgba(235,240,245,0.15)'; ctx.fillRect(0, 0, W, H); }
    if (this.weather === 'wind') { ctx.fillStyle = 'rgba(255,255,255,0.6)'; for (let i = 0; i < 6; i += 1) { const x = W - ((t * 120 + i * 97) % (W + 60)); const y = 20 + h2(i, 3) * H * 0.6; ctx.fillRect(x, y + Math.sin(t * 4 + i) * 2, 14, 1); } }
  }

  drawTrain(ctx, shake) {
    const [body, trim] = this.theme.train; const ty = this.trackY * Z; const cx = this.carX * Z;
    const P = (col, a, b, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(Math.round(a), Math.round(b), w, h); };
    const bob = shake;
    const spin = this.dist * 0.6;
    const wheel = (x, R = 7) => { // round, with a hub and a spoke that turns
      const cy = ty + 3 - R;
      for (let j = -R - 1; j <= R + 1; j += 1) { const h = Math.round(Math.sqrt(Math.max(0, (R + 1) * (R + 1) - j * j))); P(INK, x - h, cy + j, h * 2, 1); }
      for (let j = -R; j <= R; j += 1) { const h = Math.round(Math.sqrt(Math.max(0, R * R - j * j))); P(j < -R / 2 ? '#6c757d' : '#495057', x - h + 1, cy + j, h * 2 - 2, 1); }
      for (let k = 0; k < 2; k += 1) { const a = spin + k * Math.PI / 2; for (let q = -R + 2; q <= R - 2; q += 1) P('#343a40', x + Math.round(Math.cos(a) * q) - 1, cy + Math.round(Math.sin(a) * q), 2, 1); }
      P('#ced4da', x - 1, cy - 1, 2, 2);
      return cy;
    };
    // the open car with the buddies
    const c0 = cx - 46; const cw = 92;
    for (const p of [this.vis, this.kid]) { p.y = this.trackY - 7 + bob / Z; p.paint(this.t); }
    ctx.save(); ctx.scale(Z, Z); for (const p of [this.vis, this.kid]) p.draw(ctx); ctx.restore();
    // the kid's camera, up when the viewfinder is out
    const up = this.vf > 0.3 ? 1 : 0;
    const kx = this.kid.x * Z + 10; const ky = (this.kid.y - 13 - up * 3) * Z + bob;
    P(INK, kx - 1, ky - 1, 12, 9); P('#343a40', kx, ky, 10, 7); P('#adb5bd', kx + 1, ky + 1, 3, 2); P('#74c0fc', kx + 6, ky + 2, 3, 3);
    P(INK, c0 - 1, ty - 25 + bob, cw + 2, 21); P(body, c0, ty - 24 + bob, cw, 19); P(trim, c0, ty - 24 + bob, cw, 3); P(mix(body, INK, 0.3), c0, ty - 9 + bob, cw, 4);
    if (this.theme.cart) { // the smugglers' mine cart: planks, iron straps, and gold heaped in the back
      for (let i = 0; i < cw; i += 8) { P(PR.tar[2], c0 + i + 7, ty - 21 + bob, 1, 16); P(PR.tar[5], c0 + i, ty - 21 + bob, 1, 14); }
      for (const i of [4, 43, cw - 10]) { P(PR.iron[0], c0 + i - 1, ty - 24 + bob, 7, 19); P(PR.iron[2], c0 + i, ty - 24 + bob, 5, 19); P(PR.iron[3], c0 + i, ty - 24 + bob, 1, 19); for (const j of [20, 9]) P(PR.gold[3], c0 + i + 2, ty - j + bob, 2, 2); }
    }
    wheel(c0 + 16, 6); wheel(c0 + cw - 16, 6);
    // the engine, ahead (to the right)
    const e0 = c0 + cw + 6; const ew = 70;
    P(INK, c0 + cw, ty - 12 + bob, 7, 3);
    P(INK, e0 - 1, ty - 47 + bob, 32, 44); P(body, e0, ty - 46 + bob, 30, 42); P('#a5d8ff', e0 + 6, ty - 40 + bob, 16, 12); P(trim, e0, ty - 48 + bob, 32, 4);
    P(INK, e0 + 29, ty - 33 + bob, ew - 28, 30); P(mix(body, INK, 0.15), e0 + 30, ty - 32 + bob, ew - 30, 28); P(trim, e0 + 30, ty - 22 + bob, ew - 30, 3);
    P(INK, e0 + ew - 20, ty - 52 + bob, 12, 20); P('#343a40', e0 + ew - 19, ty - 51 + bob, 10, 19); P(INK, e0 + ew - 22, ty - 54 + bob, 16, 4);
    const wy = wheel(e0 + 12); wheel(e0 + 34); wheel(e0 + 56, 6);
    // the coupling rod, going round with the wheels
    const ox = Math.round(Math.cos(spin) * 4); const oy = Math.round(Math.sin(spin) * 4);
    P(INK, e0 + 11 + ox, wy + oy - 1, 25, 4); P('#adb5bd', e0 + 12 + ox, wy + oy, 23, 2);
    if (this.theme.cart) { // the engine's planks, and the black flag over its roof
      for (let i = 5; i < 30; i += 6) P(PR.tar[2], e0 + i, ty - 27 + bob, 1, 21); P(PR.tar[6], e0, ty - 44 + bob, 1, 38);
      const fx = e0 + 5; const wv = (k) => Math.round(Math.sin(this.t * 6 - k / 3) * (1 + k / 12)); P(PR.ink, fx, ty - 74 + bob, 2, 27); P(PR.gold[3], fx - 1, ty - 76 + bob, 4, 2);
      for (let k = 0; k < 20; k += 1) P(k % 6 === 4 ? PR.iron[1] : PR.ink, fx - 1 - k, ty - 73 + bob + wv(k), 1, 13); const m = wv(10); P(PR.bone[4], fx - 14, ty - 71 + bob + m, 7, 5); P(PR.bone[3], fx - 13, ty - 66 + bob + m, 5, 2); P(PR.ink, fx - 13, ty - 69 + bob + m, 2, 2); P(PR.ink, fx - 10, ty - 69 + bob + m, 2, 2);
    }
    // a dome on the boiler, a headlamp, and a cowcatcher
    P(INK, e0 + 39, ty - 39 + bob, 12, 7); P(trim, e0 + 40, ty - 38 + bob, 10, 6); P(mix(trim, '#ffffff', 0.4), e0 + 41, ty - 38 + bob, 3, 2);
    P(INK, e0 + ew - 3, ty - 30 + bob, 8, 8); P('#fff3bf', e0 + ew - 2, ty - 29 + bob, 6, 6); P('#ffffff', e0 + ew - 1, ty - 28 + bob, 2, 2);
    for (let k = 0; k < 9; k += 1) { P(INK, e0 + ew - 2 + Math.floor(k / 1.5), ty - 8 + k + bob, 2, 1); P('#c92a2a', e0 + ew - 4, ty - 8 + k + bob, Math.max(1, Math.floor(k / 1.5) + 1), 1); }
    // steam puffs
    for (let i = 0; i < 5; i += 1) {
      const age = (this.t * (0.4 + this.speed / SPEED) + i / 5) % 1;
      const sx = e0 + ew - 14 - age * 70 * (this.speed / SPEED + 0.15); const sy = ty - 58 + bob - age * 26; const s = 4 + age * 10;
      ctx.fillStyle = `rgba(255,255,255,${0.85 * (1 - age)})`;
      const rr = Math.round(s / 2); for (let j = -rr; j <= rr; j += 1) { const half = Math.round(Math.sqrt(Math.max(0, rr * rr - j * j))); ctx.fillRect(Math.round(sx - half), Math.round(sy + j * 0.8), half * 2, 1); }
    }
  }

  /** Where a critter's picture goes now, in fine pixels: the picture, its scale, box, how much shows. */
  geom(k) {
    const pic = k.pics(this.look(k));
    const [x0, y] = this.where(k);
    const x = k.flyX ?? x0;
    const s = k.far ? 0.45 : 1; // far animals are small (and only specks without a zoom lens)
    const w = pic.width * s; const h = pic.height * s;
    const top = y * Z - h - (k.lift || 0) * Z;
    let show = 1;
    const up = k.how === 'rise' || k.how === 'surface' || k.how === 'hop';
    const rise = this.riseOf(k);
    if (k.state === 'sign') show = 0;
    else if (k.state === 'emerge' && up) show = clamp((this.t - (k.st || k.t0)) / 0.35, 0, 1);
    else if (k.state === 'leave' && up) show = 1 - clamp((this.t - k.st) / 0.4, 0, 1);
    let dx = 0;
    if (k.how === 'step') {
      const out = k.state === 'emerge' ? clamp((this.t - k.st) / 0.7, 0, 1) : k.state === 'leave' ? 1 - clamp((this.t - k.st) / 0.8, 0, 1) : k.state === 'sign' ? 0 : 1;
      dx = -Math.round(out * (w * 0.55));
    }
    // coming up from behind its cover: how much of the picture is over the ground so far, and where it starts
    const all = (h + rise) * show; const vis = up ? Math.min(h, all) : h * show;
    return { pic, s, w, h, rise, top: up ? y * Z - all - (k.lift || 0) * Z : top, vis, show, dx, cx: x, sx: Math.round(x * Z - w / 2 + dx) };
  }

  /** Where an animal's cover covers, near the ground: for each row up from its foot line, the pixels (over CW wide, its middle at CW / 2). */
  coverMask(cov) {
    const c = canvas(CW, CH + 4); const x = c.getContext('2d', { willReadFrequently: true });
    x.translate(CW / 2 - Math.round(this.sx(cov.layer, cov.x) * Z), CH - Math.round(cov.y * Z));
    this.drawProp(x, { ...cov, hides: null });
    const d = x.getImageData(0, 0, CW, CH).data;
    return (cx, up) => { const i = cx + CW / 2; const j = CH - up; return i >= 0 && i < CW && j >= 0 && j < CH && d[(j * CW + i) * 4 + 3] > 40; };
  }

  /**
   * How far up (fine pixels) an animal behind a cover comes so that it really shows: a snail
   * behind a gumdrop as tall as itself has to come right up over it. Worked out once an animal.
   */
  riseOf(k) {
    if (k.rise != null) return k.rise;
    k.rise = 0;
    if (!k.cover || (k.how !== 'rise' && (k.how !== 'hop' || this.theme.lowG))) return 0; // (a hop on the moon goes higher than any cover)
    const pic = k.pics('pose'); const { width: w, height: h } = pic; const at = this.coverMask(k.cover);
    const d = pic.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    const px = []; for (let i = 0; i < w * h; i += 1) if (d[i * 4 + 3] > 40) px.push([(i % w) - Math.round(w / 2), h - Math.floor(i / w)]);
    for (let up = 0; up <= 40; up += 1) {
      const seen = px.reduce((n, [a, b]) => n + (at(a, b + up) ? 0 : 1), 0) / Math.max(1, px.length);
      if (seen >= SHOWS) { k.rise = up; break; }
    }
    return k.rise;
  }

  /**
   * A hiding (or sleeping) "step" animal: its tail end, lying low beside its cover. Only what
   * sticks out past the cover is painted, row by row from inside the cover's own edge, and it
   * lies no higher than the cover, so there is never a cut edge in the open. { pic, seen, x, y }: x, y from the
   * cover's middle and foot line. Painted once an animal.
   */
  peekOf(k) {
    if (k.peek && !lostCanvas(k.peek.pic)) return k.peek;
    const src = k.pics('stand'); const { width: w, height: h } = src; const at = this.coverMask(k.cover);
    // each row of the cover: its right edge, and a point well inside that edge
    const rows = [];
    for (let up = 1; up <= CH; up += 1) {
      let r = CW / 2 - 1; while (r > -8 && !at(r, up)) r -= 1;
      if (r <= -8) break; // over the top of the cover
      let l = r; while (l > -CW / 2 && at(l - 1, up)) l -= 1;
      rows.push([r, Math.ceil((l + r) / 2)]);
    }
    const tall = rows.length; const edge = Math.max(0, ...rows.slice(0, 24).map((q) => q[0]));
    const d = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    // it sticks out a little way, and lies down (sinks) until no part that is left out would leave a cut edge in the open
    let best = { seen: -1 };
    for (let out = clamp(Math.round(w * 0.3), 7, 16); out < w * 0.7 && best.seen < 30; out += 3) {
      const x0 = edge + out - w; // the picture's left, from the cover's middle
      const on = (x, up, sink) => { const i = x - x0; const j = h - up - sink; return i >= 0 && i < w && j >= 0 && d[(j * w + i) * 4 + 3] > 40; };
      for (let sink = 0; sink < h; sink += 1) {
        let seen = 0; let cut = false;
        for (let i = 0; i < tall && !cut; i += 1) for (let x = rows[i][0] + 1; x < x0 + w; x += 1) {
          if (!on(x, i + 1, sink)) continue;
          if (i || !sink) seen += 1;
          if (on(x, i + 2, sink) && (i + 1 === tall || x < rows[i + 1][1])) { cut = true; break; }
        }
        if (cut) continue;
        if (seen > best.seen) best = { seen, x0, sink };
        break;
      }
    }
    const { x0 = 0, sink = 0 } = best;
    const pic = canvas(w, h); const x = pic.getContext('2d', { willReadFrequently: true });
    const seen = best.seen >= 12;
    if (seen) rows.forEach(([, from], i) => {
      const b = h - 1 - i - sink; const a0 = Math.max(0, from - x0);
      if (b >= 0 && a0 < w) x.drawImage(src, a0, b, w - a0, 1, a0, h - 1 - i, w - a0, 1);
    });
    if (sink) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = INK; x.fillRect(0, h - 1, w, 1); } // its belly on the ground
    k.peek = { pic, seen, x: x0, y: -h };
    return k.peek;
  }

  /** The tunnel's hill (or its inside) is painted over the map: is an animal of the map behind it now? */
  walled(k) {
    if (!this.tunnel || k.layer === 'screen') return false;
    if (this.dark() > 0.3) return true;
    if (this.theme.tunnelStyle === 'wormhole') return false;
    const x = this.where(k)[0];
    return x > this.tunnel.x0 - this.dist - 12 && x < this.tunnel.x1 - this.dist + 12;
  }

  /** The line a thing of the middle ground stands on, for what is in front: a zoomer stops for its treat in front of any cover there. */
  depth(o) { return o.c?.rarity === 'zoomer' && ['skid', 'pose', 'sniff'].includes(o.state) ? o.y + 4 : o.y; }

  /** The share of an animal that shows past the things in front of it (its cover, a bush by the track). */
  seen(k) {
    const g = this.geom(k); const w = Math.ceil(g.w); const h = Math.ceil(g.vis); if (w < 1 || h < 1) return 0;
    const c = canvas(w, h); const x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingEnabled = false;
    if (k.face > 0) { x.translate(w, 0); x.scale(-1, 1); }
    x.drawImage(g.pic, 0, 0, g.pic.width, g.pic.height * (g.vis / g.h), 0, 0, w, h);
    const left = k.face > 0 ? Math.round(g.cx * Z * 2 + g.dx * 2) - g.sx - w : g.sx;
    const count = () => { const d = x.getImageData(0, 0, w, h).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n += 1; return n; };
    const all = count(); if (!all) return 0;
    x.setTransform(1, 0, 0, 1, -left, -Math.round(g.top));
    x.globalCompositeOperation = 'destination-out';
    for (const p of this.props) {
      const front = p.layer === 'fore' ? !k.far : p.layer === 'mid' && k.layer === 'mid' && (p.hides === k || p.y > this.depth(k) || (p.hides && p.y === this.depth(k)));
      if (front && Math.abs(this.sx(p.layer, p.x) * Z - (left + w / 2)) < w / 2 + 60) this.drawProp(x, p, p.hides === k);
    }
    return count() / all;
  }

  drawCritter(ctx, k) {
    if (k.zoom && this.drawZoomer(ctx, k)) return;
    const { pic, s, w, h, top, dx, vis } = this.geom(k);
    const [x0, y0] = this.where(k);
    const x = k.flyX ?? x0;
    const far = k.far;
    const camo = k.c.camo && (k.state === 'sign' || k.state === 'emerge');
    const peek = k.how === 'step' && k.state === 'sign'; // its tail end, poking out from behind its cover
    if (k.state === 'sign' && !camo && !peek) { this.drawSign(ctx, k); return; }
    if (vis < 0.5 && !camo && !peek) return;
    const sx = Math.round(x * Z - w / 2 + dx);
    ctx.save();
    if (k.face > 0) { ctx.translate(Math.round(x * Z * 2 + dx * 2), 0); ctx.scale(-1, 1); }
    if (far && !this.cam.zoom) {
      ctx.globalAlpha = 0.9; ctx.filter = 'brightness(0.35)';
    } else if (camo) { // the octopus, still pretending to be a rock: it blinks before it changes color
      ctx.filter = k.state === 'emerge' ? 'grayscale(0.5) brightness(0.9)' : Math.floor(this.t * 3) % 4 === 0 ? 'grayscale(1) brightness(1.05)' : 'grayscale(1) brightness(0.72)';
    } else if (this.theme.goldCamo && k.state !== 'pose' && !far) { // gold on gold: true colors only when it poses
      ctx.filter = 'sepia(1) saturate(2.4) brightness(1.06)';
    } else if (k.state === 'pose') ctx.filter = k.zoom && this.t - k.st < 0.08 ? 'brightness(2)' : 'brightness(1.12)'; // brighter means "now!" (a zoomer flashes as it stops)
    // a little perk hop as it turns to look
    const perk = k.state === 'pose' && this.t - k.st < 0.12 ? -Z : 0;
    ctx.translate(0, perk);
    if (peek) {
      const q = k.cover && this.peekOf(k);
      if (q && !q.seen) this.drawSign(ctx, k); // too low a cover to lie behind: leaves jumping off it instead
      else if (q) ctx.drawImage(q.pic, Math.round(this.sx(k.cover.layer, k.cover.x) * Z) + q.x, Math.round(k.cover.y * Z) + q.y);
    } else if (camo) ctx.drawImage(pic, sx, Math.round(y0 * Z - h), w, h);
    else ctx.drawImage(pic, 0, 0, pic.width, Math.round(pic.height * (vis / h)), sx, Math.round(top), w, Math.round(vis));
    ctx.restore();
    // special poses: a snack at its mouth, lines under a jump, a splash
    if (k.state === 'pose' && k.special && pic.eye) {
      const P = (col, a, b, ww = 1, hh = 1) => { ctx.fillStyle = col; ctx.fillRect(Math.round(a), Math.round(b), ww, hh); };
      if (k.special === 'eat') {
        let mx = sx + pic.eye[0] * s - 7; if (k.face > 0) mx = Math.round(x * Z * 2 + dx * 2) - mx - 5;
        const my = top + pic.eye[1] * s + 3;
        P(INK, mx - 1, my - 1, 6, 6); P('#e03131', mx, my, 4, 4); P('#ff8787', mx, my, 2, 2); P('#2f9e44', mx + 1, my - 2, 2, 2);
      } else if (k.special === 'jump' && (k.lift || 0) > 2) {
        const fy = top + h + (k.lift || 0) * Z;
        for (let i = 0; i < 3; i += 1) P('rgba(255,255,255,0.85)', sx + w * (0.2 + i * 0.3) - 1, fy - (k.lift || 0) * Z * 0.6, 2, Math.round((k.lift || 0) * Z * 0.45));
      } else if (k.special === 'splash') {
        const ph = (this.t * 3) % 1;
        for (let i = 0; i < 6; i += 1) { const a = Math.PI * (0.15 + i * 0.14); P(i % 2 ? '#e7f5ff' : '#a5d8ff', sx + w / 2 + Math.cos(a) * (w * 0.55 + ph * 8), top + h - Math.sin(a) * (10 + ph * 10), 3, 3); }
      }
    }
    // the pose sparkle
    if (k.state === 'pose' && !far && pic.eye && this.t - k.st < 0.6) {
      const ex = sx + pic.eye[0] * s + 4; const ey = top + pic.eye[1] * s - 7;
      const P = (a, b, ww = 1, hh = 1) => { ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(a), Math.round(b), ww, hh); };
      const n = Math.floor((this.t - k.st) * 8) % 2 ? 2 : 3;
      P(ex - n, ey, 2 * n + 1, 1); P(ex, ey - n, 1, 2 * n + 1);
    }
    // a zoomer that has stopped: a lightning bolt over it
    if (k.zoom && k.state === 'pose') {
      const P = (col, a, b, ww = 1, hh = 1) => { ctx.fillStyle = col; ctx.fillRect(Math.round(a), Math.round(b), ww, hh); };
      const bx = Math.round(x * Z) - 3; const by = Math.round(top) - 14 - (Math.floor(this.t * 6) % 2);
      [[2, 0, 4], [1, 2, 4], [0, 4, 6], [2, 6, 3], [1, 8, 3], [1, 10, 2]].forEach(([a, b, ww]) => { P(INK, bx + a - 1, by + b - 1, ww + 2, 4); });
      [[2, 0, 4], [1, 2, 4], [0, 4, 6], [2, 6, 3], [1, 8, 3], [1, 10, 2]].forEach(([a, b, ww]) => { P('#ffe066', bx + a, by + b, ww, 2); });
    }
    // the cover in front (a bush, a log), so a rising animal comes up from behind it
    if (k.cover && (k.how === 'rise' || k.how === 'step')) this.drawProp(ctx, k.cover, true);
  }

  /** A sign before an animal: rustling, ripples, a call. */
  drawSign(ctx, k) {
    if (k.asleep) return; // just zzz (drawZzz)
    const [x, y] = this.where(k); const t = this.t;
    const P = (col, a, b, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(Math.round(a), Math.round(b), w, h); };
    if (this.theme.goldCamo && k.how !== 'fly' && k.how !== 'perch') { // gold on gold: no rustle, only a glint now and then
      if (Math.floor(t * 2.5 + (k.id % 7)) % 2 === 0) {
        const gx = x * Z + ((k.id >> 3) % 9) - 4; const gy = y * Z - 10;
        P('#d9480f', gx - 4, gy - 1, 9, 3); P('#d9480f', gx - 1, gy - 4, 3, 9); P('#ffffff', gx - 3, gy, 7, 1); P('#ffffff', gx, gy - 3, 1, 7);
        if (!this.glintHint) { this.glintHint = true; addPop(this, 'Watch for the glint!', x, y - 16, '#ffd43b'); }
      }
      return;
    }
    if (k.how === 'surface') { const r = 4 + ((t * 10) % 8); P('#e7f5ff', x * Z - r, y * Z - 1, r * 2, 1); P('#a5d8ff', x * Z - r / 2, y * Z + 1, r, 1); return; }
    if (k.how === 'fly' || k.how === 'perch') { if (Math.floor(t * 4) % 2) { P('#ffffff', this.W * Z - 14, this.H * Z * 0.2, 2, 6); P('#ffffff', this.W * Z - 14, this.H * Z * 0.2, 5, 2); P('#ffffff', this.W * Z - 16, this.H * Z * 0.2 + 5, 3, 2); } return; }
    // bits of leaf or dust jumping off the cover
    for (let i = 0; i < 3; i += 1) { const a = (t * 3 + i / 3) % 1; P(i % 2 ? '#d8f5a2' : '#ffffff', x * Z - 6 + i * 6 + Math.sin(t * 20 + i) * 2, y * Z - 18 - a * 10, 2, 2); }
  }

  drawProp(ctx, p, front = false) {
    const th = this.theme;
    const x = Math.round(this.sx(p.layer, p.x) * Z); const y = Math.round(p.y * Z);
    // scenery has no ink outline (that is for the animals): its edge is a dark shade of the ground
    const EDGE = mix(th.stars && !th.goldCamo ? '#46496e' : (th.ground || ['#2b4a36'])[1], '#000000', 0.45);
    const P = (col, a, b, w = 1, h = 1) => { ctx.fillStyle = col === INK ? EDGE : col; ctx.fillRect(Math.round(a), Math.round(b), w, h); };
    const r = (i) => h2(p.seed, i);
    // a sign: the cover shakes
    const shake = p.hides && p.hides.state === 'sign' && p.hides.how !== 'step' && !p.hides.asleep ? Math.round(Math.sin(this.t * 40) * 1) : 0;
    const leaf = th.leaf || ['#2f9e44', '#40c057'];
    const blob = (cx, cy, rx, ry, col, light) => {
      for (let j = -ry; j <= ry; j += 1) {
        const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (j * j) / (ry * ry))));
        P(INK, cx - half - 1, cy + j, half * 2 + 3, 1);
      }
      for (let j = -ry + 1; j <= ry - 1; j += 1) {
        const half = Math.round((rx - 1) * Math.sqrt(Math.max(0, 1 - (j * j) / ((ry - 1) * (ry - 1)))));
        P(j < -ry * 0.3 ? light : col, cx - half, cy + j, half * 2 + 1, 1);
      }
    };
    // a lumpy tree top: overlapping balls with one outline, lit from the top left
    const canopy = (cx, cy, R, col) => {
      const rm = ramp(col, 3, 2);
      const balls = [[0, 0, R], [-R * 0.62, R * 0.2, R * 0.7], [R * 0.62, R * 0.25, R * 0.72], [-R * 0.3, -R * 0.45, R * 0.66], [R * 0.35, -R * 0.4, R * 0.6]].map(([a, b, rr]) => [cx + a, cy + b, Math.round(rr)]);
      const disc = (bx, by, rr, c) => { for (let j = -rr; j <= rr; j += 1) { const half = Math.round(Math.sqrt(Math.max(0, rr * rr - j * j))); P(c, bx - half, by + j, half * 2 + 1, 1); } };
      for (const [bx, by, rr] of balls) disc(bx, by, rr + 1, mix(rm[0], '#000000', 0.25));
      for (const [bx, by, rr] of balls) disc(bx, by, rr, rm[2]);
      for (const [bx, by, rr] of balls) disc(bx - rr * 0.2, by - rr * 0.2, Math.round(rr * 0.7), rm[3]);
      for (const [bx, by, rr] of balls.slice(3)) disc(bx - rr * 0.35, by - rr * 0.35, Math.round(rr * 0.35), rm[4]);
      for (let i = 0; i < 10; i += 1) P(rm[1], cx - R + r(30 + i) * R * 2, cy + r(40 + i) * R * 0.8, 2, 1);
    };
    switch (p.kind) {
      case 'oak': {
        if (front) return;
        const h = 62 + Math.round(r(1) * 26);
        const bare = th.season === 'winter';
        if (bare) { P(INK, x - 3, y - h + 10, 6, h - 10); P('#7a4a26', x - 2, y - h + 10, 4, h - 10); P('#9a6438', x - 2, y - h + 10, 1, h - 10); }
        else { P(INK, x - 5, y - h + 10, 11, h - 10); P('#7a4a26', x - 4, y - h + 10, 9, h - 10); P('#9a6438', x - 4, y - h + 10, 2, h - 10); P('#5c3a1e', x + 3, y - h + 10, 2, h - 10); }
        P(INK, x - 8, y - 2, 17, 2); P('#7a4a26', x - 7, y - 2, 15, 1);
        const col = leaf[Math.floor(r(2) * leaf.length)];
        if (th.season === 'winter') {
          // bare branches, snow along their tops
          const twig = (x0, y0, a, len, depth) => {
            const x1 = x0 + Math.cos(a) * len; const y1 = y0 + Math.sin(a) * len;
            const n = Math.ceil(len);
            for (let i = 0; i <= n; i += 1) { const px = x0 + ((x1 - x0) * i) / n; const py = y0 + ((y1 - y0) * i) / n; P(INK, px - 1, py - 1, depth > 1 ? 3 : 2, depth > 1 ? 3 : 2); }
            for (let i = 0; i <= n; i += 1) { const px = x0 + ((x1 - x0) * i) / n; const py = y0 + ((y1 - y0) * i) / n; P('#7a4a26', px, py, depth > 1 ? 2 : 1, 1); if (i % 2 === 0 && depth > 1) P('#ffffff', px, py - 1, 2, 1); }
            if (depth > 0) { twig(x1, y1, a - 0.5 - r(depth * 3 + len) * 0.3, len * 0.66, depth - 1); twig(x1, y1, a + 0.45 + r(depth * 5 + len) * 0.3, len * 0.62, depth - 1); }
          };
          twig(x, y - h + 22, -Math.PI / 2 - 0.7, 16, 3); twig(x, y - h + 18, -Math.PI / 2 + 0.7, 16, 3); twig(x, y - h + 14, -Math.PI / 2, 12, 2);
          return;
        }
        canopy(x, y - h, 17 + Math.round(r(3) * 6), col);
        if (th.blossom) for (let i = 0; i < 6; i += 1) P(th.blossom, x - 12 + r(10 + i) * 24, y - h - 8 + r(20 + i) * 14, 2, 2);
        return;
      }
      case 'pine': case 'spruce': {
        if (front) return;
        const h = (p.kind === 'spruce' ? 64 : 58) + Math.round(r(1) * 24); const col = p.kind === 'spruce' ? '#1f3d2b' : '#2b6b3a';
        P('#5c3a1e', x - 1, y - 6, 3, 6);
        for (let k = 0; k < h; k += 1) {
          const w = Math.round(((k % 8) + 4) * (k / h) * 1.2) + 1;
          P(INK, x - w - 1, y - 6 - h + k, w * 2 + 3, 1); P(k % 8 < 2 ? mix(col, '#ffffff', 0.12) : col, x - w, y - 6 - h + k, w * 2 + 1, 1);
          if (th.snow && k % 8 === 0) P('#ffffff', x - w, y - 6 - h + k, w * 2 + 1, 1);
        }
        if (p.perch && p.hides) P('#5c3a1e', x - 14, (p.hides.y) * Z + 1, 14, 2);
        return;
      }
      case 'bush': case 'reeds': {
        if (p.kind === 'reeds') { for (let i = 0; i < 9; i += 1) { const hh = 14 + r(i) * 10; P(INK, x - 10 + i * 2.5 - 1, y - hh, 3, hh); P('#5c940d', x - 10 + i * 2.5, y - hh, 1, hh); P('#8a5a2b', x - 10 + i * 2.5, y - hh - 3, 1, 4); } return; }
        const col = th.snow ? '#e9eef5' : leaf[0];
        canopy(x + shake, y - 9, 10, col);
        if (!th.snow && r(5) < 0.4) for (let i = 0; i < 4; i += 1) P('#e03131', x - 8 + r(6 + i) * 16 + shake, y - 12 + r(9 + i) * 8, 2, 2);
        return;
      }
      case 'log': {
        P(INK, x - 17 + shake, y - 9, 34, 10); P('#8b5a2b', x - 16 + shake, y - 8, 32, 8); P('#b07a45', x - 16 + shake, y - 8, 32, 2); P('#c98a4b', x + 12 + shake, y - 8, 4, 8); P('#6e4b2a', x + 13 + shake, y - 6, 2, 4);
        if (th.snow) P('#ffffff', x - 16, y - 10, 32, 2);
        return;
      }
      case 'rock': case 'moonrock': {
        const col = p.kind === 'moonrock' ? '#7d82a8' : '#868e96';
        blob(x + shake, y - 6, 12, 7, col, mix(col, '#ffffff', 0.3));
        if (th.snow) P('#ffffff', x - 8, y - 13, 16, 2);
        return;
      }
      case 'burrow': { P(INK, x - 9, y - 4, 18, 5); P('#3b2a20', x - 8, y - 3, 16, 4); P(th.ground[1], x - 12, y - 1, 24, 2); return; }
      case 'ripple': return;
      case 'pond': {
        if (front) return;
        for (let j = -4; j <= 4; j += 1) { const half = Math.round(30 * Math.sqrt(1 - (j * j) / 25)); P(INK, x - half - 1, y + j, half * 2 + 3, 1); }
        for (let j = -3; j <= 3; j += 1) { const half = Math.round(29 * Math.sqrt(1 - (j * j) / 16)); P(th.snow ? '#e7f5ff' : j < 0 ? '#74c0fc' : '#4dabf7', x - half, y + j, half * 2 + 1, 1); }
        if (!th.snow) { P('#e7f5ff', x - 14, y - 2, 10, 1); P('#e7f5ff', x + 6, y, 6, 1); for (let i = 0; i < 4; i += 1) { P('#2b8a3e', x + 22 + i * 2, y - 8 - (i % 2) * 3, 1, 8 + (i % 2) * 3); } }
        return;
      }
      case 'flowers': { if (th.snow) return; for (let i = 0; i < 5; i += 1) { P('#40c057', x - 8 + i * 4, y - 5, 1, 5); P(['#ffd43b', '#f783ac', '#ffffff'][i % 3], x - 9 + i * 4, y - 7, 3, 2); } return; }
      case 'crater': { P(INK, x - 16, y - 3, 32, 5); P('#5c5f8a', x - 15, y - 2, 30, 3); P('#9a9fc4', x - 16, y - 4, 32, 1); return; }
      case 'antenna': { if (front) return; P(INK, x - 2, y - 40, 4, 40); P('#ced4da', x - 1, y - 40, 2, 40); P(Math.floor(this.t * 2) % 2 ? '#ff6b6b' : '#c92a2a', x - 2, y - 43, 4, 3); return; }
      case 'crystal': { for (let k = 0; k < 14; k += 1) P(k < 2 ? INK : k % 4 ? '#99e9f2' : '#e3fafc', x - Math.round((14 - k) / 3), y - 14 + k, Math.round((14 - k) / 1.5) + 1, 1); return; }
      // ---------- the other maps' scenery ----------
      case 'tower': { // the Castle: a round stone tower with battlements and a flag
        if (front) return;
        const h = 70 + Math.round(r(1) * 24); const col = th.snow ? '#b9c0cc' : '#a5abb5';
        P(INK, x - 10, y - h, 21, h); P(col, x - 9, y - h, 19, h); P(mix(col, '#ffffff', 0.2), x - 9, y - h, 4, h); P(mix(col, '#000000', 0.18), x + 6, y - h, 3, h);
        for (let j = y - h + 6; j < y; j += 8) P(mix(col, '#000000', 0.12), x - 9, j, 19, 1);
        for (let i = -11; i < 12; i += 8) { P(INK, x + i - 1, y - h - 7, 6, 8); P(col, x + i, y - h - 6, 4, 7); }
        P('#15111c', x - 2, y - h + 16, 4, 8); P('#15111c', x - 2, y - h + 15, 4, 1);
        P('#5c3a1e', x, y - h - 26, 1, 20); P(r(2) < 0.5 ? '#7048e8' : '#fcc419', x + 1, y - h - 26 + (Math.floor(this.t * 3 + r(3) * 4) % 2), 9, 6);
        if (th.snow) P('#ffffff', x - 9, y - h - 1, 19, 2);
        if (p.perch && p.hides) P('#6c757d', x - 16, p.hides.y * Z + 1, 16, 2);
        return;
      }
      case 'hedge': { // a clipped garden hedge
        const col = th.snow ? '#e9eef5' : mix(leaf[0], '#1b4d28', 0.25); const lt = mix(col, '#ffffff', 0.18);
        P(INK, x - 15 + shake, y - 17, 31, 17); P(col, x - 14 + shake, y - 16, 29, 16); P(lt, x - 14 + shake, y - 16, 29, 3);
        for (let i = 0; i < 8; i += 1) P(mix(col, '#000000', 0.15), x - 12 + r(i) * 24 + shake, y - 12 + r(i + 9) * 10, 2, 1);
        return;
      }
      case 'palm': { // Sunset beach: a leaning palm with coconuts
        if (front) return;
        const h = 64 + Math.round(r(1) * 20); const lean = (r(2) < 0.5 ? -1 : 1) * (6 + r(3) * 8);
        let tx = x; let tyy = y;
        for (let k = 0; k < h; k += 1) { const f = k / h; tx = x + lean * f * f; tyy = y - k; P(INK, tx - 3, tyy, 7, 1); P(k % 5 < 1 ? '#8a6a3a' : '#b08a52', tx - 2, tyy, 5, 1); }
        for (let i = 0; i < 7; i += 1) {
          const a = -Math.PI + (i / 6) * Math.PI; const len = 22 + r(10 + i) * 8;
          for (let t2 = 0; t2 <= len; t2 += 1) { const fx = tx + Math.cos(a) * t2; const fy = tyy + Math.sin(a) * t2 * 0.5 + (t2 / len) ** 2 * 12; P(INK, fx - 1, fy - 1, 3, 3); P(t2 % 4 < 2 ? '#2f9e44' : '#51cf66', fx, fy, 2, 2); }
        }
        P('#5c3a1e', tx - 3, tyy + 2, 3, 3); P('#5c3a1e', tx + 1, tyy + 3, 3, 3);
        if (p.perch && p.hides) P('#8a6a3a', tx - 14, p.hides.y * Z + 1, 14, 2);
        return;
      }
      case 'dunegrass': { for (let i = 0; i < 9; i += 1) { const hh = 8 + r(i) * 10; const bend = (r(i + 20) - 0.5) * 6; for (let k = 0; k < hh; k += 1) P(k < 2 ? '#8a7a3a' : '#a9b85a', x - 9 + i * 2 + bend * (k / hh), y - k, 1, 1); } return; }
      case 'shell': { P(INK, x - 4, y - 4, 9, 5); P('#ffc9c9', x - 3, y - 3, 7, 3); P('#ffffff', x - 2, y - 3, 1, 3); P('#ffffff', x + 1, y - 3, 1, 3); return; }
      case 'coral': { // Under the sea: branching coral (or a round brain coral)
        const col = ['#ff8787', '#ffa94d', '#f783ac', '#da77f2'][Math.floor(r(1) * 4)];
        if (r(2) < 0.35) { blob(x + shake, y - 7, 13, 8, col, mix(col, '#ffffff', 0.3)); for (let i = -9; i < 10; i += 3) P(mix(col, '#000000', 0.2), x + i + shake, y - 9 + Math.round(Math.sin(i) * 2), 2, 1); return; }
        const br = (x0, y0, a, len, d) => { const x1 = x0 + Math.cos(a) * len; const y1 = y0 + Math.sin(a) * len; for (let i = 0; i <= len; i += 1) { const px = x0 + ((x1 - x0) * i) / len; const py = y0 + ((y1 - y0) * i) / len; P(INK, px - 2, py - 1, 5, 3); } for (let i = 0; i <= len; i += 1) { const px = x0 + ((x1 - x0) * i) / len; const py = y0 + ((y1 - y0) * i) / len; P(col, px - 1, py, 3, 1); } if (d > 0) { br(x1, y1, a - 0.5, len * 0.7, d - 1); br(x1, y1, a + 0.45, len * 0.7, d - 1); } };
        br(x + shake, y, -Math.PI / 2, 9 + r(3) * 4, 2);
        return;
      }
      case 'seafan': { if (front) return; const col = '#9775fa'; for (let i = 0; i < 9; i += 1) { const a = -Math.PI / 2 + (i - 4) * 0.17; for (let t2 = 0; t2 < 26; t2 += 1) P(t2 % 5 ? col : mix(col, '#ffffff', 0.3), x + Math.cos(a) * t2, y + Math.sin(a) * t2, 1, 1); } for (let k = 8; k < 26; k += 5) for (let i = -4; i <= 4; i += 1) { const a = -Math.PI / 2 + i * 0.17; P(col, x + Math.cos(a) * k, y + Math.sin(a) * k, 2, 1); } return; }
      case 'seaweed': { // kelp, swaying
        const n = 4; const hh = 30 + r(1) * 26;
        for (let s2 = 0; s2 < n; s2 += 1) for (let k = 0; k < hh - s2 * 4; k += 1) { const sw = Math.sin(this.t * 1.6 + k / 7 + s2) * (k / hh) * 5; P(INK, x - 6 + s2 * 4 + sw - 1, y - k, 4, 1); P(k % 6 < 3 ? '#2f9e44' : '#40c057', x - 6 + s2 * 4 + sw, y - k, 2, 1); }
        return;
      }
      case 'anemone': { // the clownfish's home: a ring of waving arms
        const col = r(1) < 0.5 ? '#f783ac' : '#b197fc';
        P(INK, x - 12, y - 5, 25, 6); P(mix(col, '#000000', 0.3), x - 11, y - 4, 23, 4);
        for (let i = 0; i < 12; i += 1) { const bx = x - 11 + i * 2; const hh = 10 + (i % 3) * 3; for (let k = 0; k < hh; k += 1) P(k === hh - 1 ? '#ffffff' : col, bx + Math.sin(this.t * 2 + i + k / 4) * (k / hh) * 3, y - 4 - k, 2, 1); }
        return;
      }
      case 'clam': { P(INK, x - 11, y - 9, 23, 10); P('#ced4da', x - 10, y - 8, 21, 8); P('#3bc9db', x - 8, y - 6, 17, 3); P('#1098ad', x - 8, y - 4, 17, 1); for (let i = -9; i < 10; i += 4) P('#868e96', x + i, y - 8, 1, 2); return; }
      case 'cactus': { // the Galápagos: a prickly pear tree with flat pads
        if (front) return;
        const h = 40 + Math.round(r(1) * 18);
        P(INK, x - 4, y - h, 9, h); P('#8a6a4a', x - 3, y - h, 7, h); P('#a8865e', x - 3, y - h, 2, h);
        const pads = [[0, -h - 6], [-9, -h + 2], [9, -h], [-5, -h - 14], [6, -h - 13]];
        for (const [dx, dy] of pads) { blob(x + dx, y + dy, 6, 8, '#5c940d', '#82c91e'); P('#fcc419', x + dx, y + dy - 7, 2, 1); }
        if (p.perch && p.hides) P('#8a6a4a', x - 14, p.hides.y * Z + 1, 14, 2);
        return;
      }
      // ---------- the Wild West ----------
      case 'saguaro': { // a tall saguaro cactus with ribs and arms, and a white flower on top in spring
        if (front) return;
        const h = 44 + Math.round(r(1) * 22); const col = '#3e7a42'; const lt = '#6aa858'; const dk = '#2a5a30';
        const stem = (x0, y0, hh, w) => { P(INK, x0 - w - 1, y0 - hh - 1, w * 2 + 3, hh + 1); P(INK, x0 - w, y0 - hh - 2, w * 2 + 1, 1); P(col, x0 - w, y0 - hh, w * 2 + 1, hh); P(lt, x0 - w, y0 - hh, 1, hh); P(dk, x0 + w, y0 - hh, 1, hh); P(lt, x0 - w + 1, y0 - hh - 1, w * 2 - 1, 1); for (let k = 0; k < hh; k += 3) P(mix(col, '#ffffff', 0.25), x0 - w + 2, y0 - hh + k, 1, 1); };
        stem(x, y, h, 3);
        const arms = r(2) < 0.3 ? 1 : 2;
        for (let i = 0; i < arms; i += 1) {
          const s2 = i === 0 ? (r(3) < 0.5 ? -1 : 1) : -(r(3) < 0.5 ? -1 : 1); const ay = y - Math.round(h * (0.38 + r(4 + i) * 0.2)); const reach = 7 + Math.round(r(6 + i) * 3); const up = 10 + Math.round(r(8 + i) * 8);
          P(INK, Math.min(x, x + s2 * reach) - 1, ay - 3, reach + 3, 7); P(col, Math.min(x, x + s2 * reach), ay - 2, reach + 1, 5); P(dk, Math.min(x, x + s2 * reach), ay + 2, reach + 1, 1);
          stem(x + s2 * reach, ay + 2, up, 2);
        }
        if (th.bloom) { P('#ffffff', x - 2, y - h - 4, 5, 2); P('#ffd43b', x, y - h - 4, 1, 1); }
        if (p.perch && p.hides) P('#3e7a42', x - 14, p.hides.y * Z + 1, 14, 2);
        return;
      }
      case 'sagebrush': { // a round silver-green sagebrush (a desert bloom in spring)
        canopy(x + shake, y - 8, 10, '#8a9a6a');
        if (th.bloom && r(5) < 0.6) for (let i = 0; i < 4; i += 1) P(th.bloom[i % th.bloom.length], x - 8 + r(6 + i) * 16 + shake, y - 13 + r(9 + i) * 8, 2, 2);
        return;
      }
      case 'redrock': { // a red sandstone boulder with a darker stripe
        blob(x + shake, y - 7, 13, 8, '#c4643a', '#e0956a');
        P('#a04a2c', x - 9 + shake, y - 5, 18, 1); P('#f2b48a', x - 6 + shake, y - 13, 6, 1);
        return;
      }
      case 'juniper': { // a twisted juniper: a short shaggy trunk, a lumpy blue-green crown
        if (front) return;
        const h = 34 + Math.round(r(1) * 14);
        P(INK, x - 4, y - h + 8, 9, h - 8); P('#7a5a3a', x - 3, y - h + 8, 7, h - 8); P('#9a7a52', x - 3, y - h + 8, 2, h - 8); P('#5a3e26', x + 2, y - h + 8, 2, h - 8);
        P(INK, x - 7, y - 2, 15, 2); P('#7a5a3a', x - 6, y - 2, 13, 1);
        canopy(x - 2, y - h + 2, 13 + Math.round(r(3) * 4), '#4a6e5a');
        for (let i = 0; i < 6; i += 1) P('#a5c8e8', x - 10 + r(10 + i) * 20, y - h - 6 + r(20 + i) * 14, 1, 1); // its blue berries
        if (p.perch && p.hides) P('#7a5a3a', x - 14, p.hides.y * Z + 1, 14, 2);
        return;
      }
      case 'snag': { // an old dead tree, bare and silver, where the big birds sit
        if (front) return;
        const h = 58 + Math.round(r(1) * 16);
        P(INK, x - 4, y - h, 8, h); P('#a8a090', x - 3, y - h, 6, h); P('#d8d0c0', x - 3, y - h, 2, h); P('#7a7264', x + 1, y - h, 2, h);
        const twig = (x0, y0, dx, dy) => { const n = Math.max(Math.abs(dx), Math.abs(dy)); for (let k = 0; k <= n; k += 1) P(INK, x0 + (dx * k) / n - 1, y0 + (dy * k) / n - 1, 3, 3); for (let k = 0; k <= n; k += 1) P('#b8b0a0', x0 + (dx * k) / n, y0 + (dy * k) / n, 1, 1); };
        twig(x, y - h + 18, -12, -10); twig(x, y - h + 26, 11, -8); twig(x + 1, y - h + 6, 6, -8);
        if (p.perch && p.hides) { P(INK, x - 17, p.hides.y * Z, 17, 4); P('#b8b0a0', x - 16, p.hides.y * Z + 1, 16, 2); }
        return;
      }
      // ---------- Zion Canyon ----------
      case 'cottonwood': { // a big cottonwood: a pale furrowed trunk that forks, a wide crown (bare in winter), gold in autumn
        if (front) return;
        const h = 60 + Math.round(r(1) * 22); const T0 = '#8c6852'; const T1 = '#b8987a'; const T2 = '#5e4238';
        const limbTo = (dx, dy, w) => { const n = Math.abs(dy); for (let k = 0; k <= n; k += 1) { const w2 = Math.max(1, Math.round(w * (1 - k / (n * 1.5)))); const lx = x + (dx * k) / n; const ly = y - h * 0.42 + (dy * k) / n; P(INK, lx - w2 / 2 - 1, ly, w2 + 2, 1); P(T0, lx - w2 / 2, ly, w2, 1); P(T1, lx - w2 / 2, ly, Math.ceil(w2 / 3), 1); } };
        for (let k = 0; k < h * 0.45; k += 1) { const w = 5 + Math.max(0, 4 - k / 2); P(INK, x - w - 1, y - k, w * 2 + 3, 1); P(T0, x - w, y - k, w * 2 + 1, 1); P(T1, x - w, y - k, 3, 1); P(T2, x + w - 2, y - k, 3, 1); if (k % 5 < 3) { P(T2, x - 1, y - k, 1, 1); P(T2, x + 2, y - k, 1, 1); } }
        limbTo(-15, -h * 0.5, 7); limbTo(13, -h * 0.45, 6); limbTo(0, -h * 0.6, 6);
        if (th.season === 'winter') { for (let i = 0; i < 9; i += 1) { const a = -Math.PI * (0.12 + 0.095 * i); const len = 13 + r(i + 5) * 9; for (let k = 0; k < len; k += 1) { P(T0, x + Math.cos(a) * (10 + k), y - h * 0.8 + Math.sin(a) * (4 + k), 1, 1); if (k % 3 === 0) P('#ffffff', x + Math.cos(a) * (10 + k), y - h * 0.8 + Math.sin(a) * (4 + k) - 1, 2, 1); } } } else {
          const col = leaf[Math.floor(r(2) * leaf.length)]; const R = 17 + Math.round(r(3) * 4);
          canopy(x - R * 0.75, y - h * 0.86, Math.round(R * 0.78), col); canopy(x + R * 0.8, y - h * 0.84, Math.round(R * 0.72), col); canopy(x, y - h - 2, R, col);
        }
        return;
      }
      case 'ponderosa': { // a tall ponderosa: orange bark in plates, its branches held high in dark tufts
        if (front) return;
        const h = 88 + Math.round(r(1) * 26);
        P(INK, x - 4, y - h + 8, 9, h - 8); P('#b0684a', x - 3, y - h + 8, 7, h - 8); P('#d8946a', x - 3, y - h + 8, 2, h - 8); P('#7a4238', x + 2, y - h + 8, 2, h - 8);
        for (let k = 4; k < h - 20; k += 5) P('#7a4238', x - 2 + ((k * 3) % 4), y - k, 2, 1);
        P(INK, x - 6, y - 2, 13, 2); P('#b0684a', x - 5, y - 2, 11, 1);
        const tuft = (cx, cy, w) => { for (let j = -3; j <= 4; j += 1) { const half = Math.round(w * Math.sqrt(1 - ((j + 0.5) / 5) ** 2)); P('#163430', cx - half - 1, cy + j, half * 2 + 3, 1); } for (let j = -2; j <= 3; j += 1) { const half = Math.round((w - 1) * Math.sqrt(1 - ((j + 0.5) / 5) ** 2)); P(j < 0 ? '#5c9458' : j < 2 ? '#387048' : '#28523e', cx - half, cy + j, half * 2 + 1, 1); if (th.snow && j === -2) P('#ffffff', cx - half, cy + j, half * 2 + 1, 2); } for (let i = 0; i < w; i += 3) P('#86b464', cx - w * 0.7 + i, cy - 2 + (i % 2), 1, 2); };
        for (let i = 6; i >= 0; i -= 1) { const w = 5 + i * 1.5 + r(i + 4) * 3; tuft(x + (i ? (i % 2 ? -1 : 1) * (i * 0.9 + 1) : 0), y - h + 5 + i * 8, Math.round(w)); }
        if (p.perch && p.hides) { P(INK, x - 17, p.hides.y * Z, 17, 4); P('#b0684a', x - 16, p.hides.y * Z + 1, 16, 2); }
        return;
      }
      case 'goblin': { // a goblin rock, who opens its eyes now and then
        const h = 26 + Math.round(r(1) * 14); const open = (this.t * 0.35 + r(2) * 9) % 3 < 1.1; const gx = x + shake;
        const half = (k) => { const q = k / h; return q < 0.2 ? 9 - q * 8 : q < 0.5 ? 7 : q < 0.56 ? 8 : q < 0.86 ? 11 : q < 0.95 ? 9 : 6; };
        for (let k = -1; k <= h; k += 1) { const w = Math.round(half(clamp(k, 0, h - 1))); P('#5a2834', gx - w - 1, y - k - 1, w * 2 + 3, 1); }
        for (let k = 0; k < h; k += 1) { const w = Math.round(half(k)); const q = k / h; const cap = q >= 0.5; const band = (k + Math.round(r(3) * 5)) % 6 < 2; const pale = q > 0.84; P(pale ? (th.snow ? '#ffffff' : '#f3e2c4') : cap ? (band ? '#d68a66' : '#e8ac86') : band ? '#a44e42' : '#c06a50', gx - w, y - k - 1, w * 2 + 1, 1); P(pale ? '#fffaf0' : cap ? '#f8d2ae' : '#d68a66', gx - w, y - k - 1, 3, 1); P(pale ? '#e2c8a6' : cap ? '#c06a50' : '#8f403c', gx + w - 2, y - k - 1, 3, 1); }
        const ey = y - Math.round(h * 0.7); for (const s2 of [-6, 2]) { if (open) { P('#5a2834', gx + s2 - 1, ey - 2, 6, 5); P('#fff3bf', gx + s2, ey - 1, 4, 3); P('#2c1a28', gx + s2 + (Math.sin(this.t + r(4) * 6) > 0 ? 2 : 0), ey - 1, 2, 3); } else P('#8f403c', gx + s2, ey, 4, 1); }
        return;
      }
      case 'pricklypear': { // a low clump of prickly pear, pads on pads, magenta flowers in spring, red fruit in autumn
        const pads = [[-10, -5, 6, 6], [9, -5, 6, 6], [0, -7, 7, 8], [-7, -14, 5, 6], [6, -15, 5, 6], [-1, -20, 5, 6]];
        for (const [dx, dy, a, c] of pads) { for (let j = -c; j <= c; j += 1) { const half = Math.round(a * Math.sqrt(1 - (j * j) / (c * c + 1))); P('#1f4a3c', x + dx - half - 1 + shake, y + dy + j, half * 2 + 3, 1); } for (let j = -c + 1; j <= c - 1; j += 1) { const half = Math.round((a - 1) * Math.sqrt(1 - (j * j) / ((c - 1) * (c - 1) + 1))); P('#4f8a5c', x + dx - half + shake, y + dy + j, half * 2 + 1, 1); P('#86bc7c', x + dx - half + shake, y + dy + j, 2, 1); P('#35684c', x + dx + half - 1 + shake, y + dy + j, 2, 1); } for (const [sx, sy] of [[-2, -2], [2, 0], [-1, 3]]) P('#f3e2c4', x + dx + sx + shake, y + dy + sy, 1, 1); }
        for (const [dx, dy] of [[-8, -21], [6, -22], [-1, -27], [11, -12]]) if (th.snow) P('#ffffff', x + dx - 2 + shake, y + dy, 6, 2); else if (th.bloom) { P('#f05a94', x + dx - 1 + shake, y + dy - 1, 4, 3); P('#ffd84a', x + dx + shake, y + dy - 1, 2, 1); } else P('#c23a56', x + dx + shake, y + dy, 2, 3);
        return;
      }
      case 'yucca': { // a yucca: a ball of green swords, a tall spike of cream bells
        for (let i = 0; i < 15; i += 1) { const a = -Math.PI * (0.03 + 0.94 * (i / 14)); const len = 13 + r(i) * 5; for (let k = 2; k < len; k += 1) { const lx = x + Math.cos(a) * k; const ly = y - 3 + Math.sin(a) * k; P(k > len - 3 ? '#d8c48a' : i % 3 === 0 ? '#86b07a' : i % 3 === 1 ? '#5c8c64' : '#3e6c54', lx, ly, 2, 1); } }
        if (!th.snow) { const h = 36 + Math.round(r(20) * 8); P('#6c8a5a', x, y - h, 2, h - 8); for (let k = 0; k < 7; k += 1) { const w = 3 + (k > 1 ? 1 : 0); P('#d8c49a', x - w - 1, y - h + k * 3 + 1, 4, 3); P('#fff8e4', x - w - 1, y - h + k * 3, 3, 2); P('#d8c49a', x + w - 1, y - h + k * 3 + 2, 4, 3); P('#fff8e4', x + w - 1, y - h + k * 3 + 1, 3, 2); } P('#fff8e4', x - 1, y - h - 3, 3, 4); }
        return;
      }
      case 'sandrock': { // a boulder of banded sandstone, cream over red
        const R = 14; const H = 17;
        for (let k = -1; k <= H; k += 1) { const w = Math.round(R * Math.sqrt(Math.max(0.05, 1 - (Math.max(0, k) / (H + 1)) ** 2.4))); P('#5a2834', x - w - 1 + shake, y - k, w * 2 + 3, 1); if (k < 0 || k === H) continue; const b = (k + Math.round(Math.sin(p.seed) * 2) + 8) % 6; P(k > 11 ? (th.snow ? '#ffffff' : '#f3e2c4') : b < 2 ? '#a44e42' : b < 3 ? '#e8ac86' : '#c87152', x - w + shake, y - k, w * 2 + 1, 1); P(k > 11 ? '#fffaf0' : '#e8ac86', x - w + shake, y - k, 4, 1); P(k > 11 ? '#e2c8a6' : '#8f403c', x + w - 3 + shake, y - k, 4, 1); }
        P('#5a2834', x + 3 + shake, y - 9, 1, 7); P('#5a2834', x + 4 + shake, y - 5, 1, 4);
        return;
      }
      case 'canyonfern': { // the hanging gardens: maidenhair ferns, golden columbine and red monkeyflower
        const cols = th.snow ? ['#eef3fa', '#b8c8c0', '#7a9a86'] : ['#a4d068', '#5fa04e', '#2f6c48'];
        for (let pass = 0; pass < 2; pass += 1) for (let i = 0; i < 9; i += 1) { const a = -Math.PI + 0.22 + (i / 8) * (Math.PI - 0.44); const len = 15 + r(i) * 7; for (let k = 1; k <= len; k += 1) { const fx = x + Math.cos(a) * k + shake; const fy = y - 2 + Math.sin(a) * k * 1.25 + (k / len) ** 2 * 8; const w = Math.max(1, Math.round(3 * Math.sin((k / len) * Math.PI))); if (pass) { P(k % 3 === 0 ? cols[0] : cols[1], fx, fy - w + 1, 1, w * 2 - 1); if (k % 3 === 1) P(cols[2], fx, fy + w - 1, 1, 1); } else P('#1f4038', fx - 1, fy - w, 3, w * 2 + 1); } }
        if (!th.snow && !(th.season === 'autumn')) for (let i = 0; i < 4; i += 1) { const fx = x - 11 + r(30 + i) * 22 + shake; const fy = y - 17 - r(40 + i) * 7; P('#4e7a48', fx, fy + 2, 1, 8); P(i % 2 ? '#e8503a' : '#ffd84a', fx - 1, fy, 3, 3); P(i % 2 ? '#ffb49a' : '#fff3bf', fx, fy, 1, 1); }
        return;
      }
      // ---------- the Florida Keys (painted in js/trainart.js) ----------
      case 'mangrove': case 'keyspalm': case 'conchhouse': case 'keylime': case 'piling': case 'seagrape': case 'reefrock': case 'seaoats': case 'driftwood': case 'conchshell':
      // ---------- Buccaneer Bay (painted there too) ----------
      case 'trainpalm': case 'kegs': case 'skullrock': case 'wreck': case 'shipmast': case 'buriedchest': case 'oldanchor': case 'bananatree': case 'lookout': {
        const tall = p.kind === 'mangrove' || p.kind === 'keyspalm' || p.kind === 'conchhouse' || p.kind === 'keylime' || p.kind === 'piling' || p.kind === 'trainpalm' || p.kind === 'bananatree' || p.kind === 'lookout' || p.kind === 'shipmast';
        if (front && tall) return;
        const it = keysProp(p.kind === 'keyspalm' || p.kind === 'trainpalm' ? 'palm' : p.kind === 'conchshell' ? 'conch' : p.kind, Math.floor(r(1) * 4));
        if (p.perch && p.hides) { // a piling as tall as the bird needs, with a crossbeam to land on
          p.beam ??= p.hides.y; const by = Math.round(p.beam * Z) + 1; // (the beam stays when the bird flies up)
          ctx.drawImage(it.pic, x + it.x + 8, by - 4); for (let j = by + it.pic.height - 14; j < y; j += 4) ctx.drawImage(it.pic, 0, it.pic.height - 14, it.pic.width, 4, x + it.x + 8, j, it.pic.width, 4);
          P('#4a3440', x - 19, by - 1, 24, 6); P('#d2b498', x - 18, by, 22, 2); P('#927062', x - 18, by + 2, 22, 2); P('#6e5050', x - 14, by + 1, 1, 3);
          return;
        }
        ctx.drawImage(it.pic, x + it.x + shake, y + it.y);
        return;
      }
      case 'lavarock': { blob(x + shake, y - 7, 13, 8, '#3d3330', '#5c4b45'); P('#ff6b1a', x - 4 + shake, y - 4, 6, 1); P('#ffd43b', x - 2 + shake, y - 4, 2, 1); return; }
      case 'vent': { P(INK, x - 10, y - 6, 21, 7); P('#4a3f3a', x - 9, y - 5, 19, 5); P('#2b211d', x - 3, y - 6, 7, 2); P('#e8590c', x - 2, y - 6, 5, 1); return; }
      case 'scrub': { const col = '#8f9a6a'; canopy(x + shake, y - 8, 9, col); return; }
      case 'kapok': { // the Rainforest: a giant tree with buttress roots and hanging vines
        if (front) return;
        const h = 96 + Math.round(r(1) * 20);
        P(INK, x - 7, y - h, 15, h); P('#8a7a5a', x - 6, y - h, 13, h); P('#a8987a', x - 6, y - h, 3, h); P('#6e5f42', x + 4, y - h, 2, h);
        for (const s2 of [-1, 1]) for (let k = 0; k < 16; k += 1) P(k < 1 ? INK : '#8a7a5a', x + s2 * (6 + k * 0.7), y - 16 + k, 2, 16 - k > 0 ? 1 : 1);
        canopy(x, y - h, 24, leaf[0]);
        for (let i = 0; i < 4; i += 1) { const vx = x - 18 + r(5 + i) * 36; const vl = 20 + r(9 + i) * 30; for (let k = 0; k < vl; k += 1) P(k % 7 === 6 ? '#69db7c' : '#2b8a3e', vx + Math.sin(k / 6 + i) * 1.5, y - h + 14 + k, 1, 1); }
        if (p.perch && p.hides) P('#6e5f42', x - 16, p.hides.y * Z + 1, 16, 2);
        return;
      }
      case 'fern': { // a fern: arching fronds
        for (let i = 0; i < 7; i += 1) { const a = -Math.PI + 0.35 + (i / 6) * (Math.PI - 0.7); const len = 13 + r(i) * 6; for (let t2 = 0; t2 <= len; t2 += 1) { const fx = x + Math.cos(a) * t2 + shake; const fy = y - 2 + Math.sin(a) * t2 * 1.3 + (t2 / len) ** 2 * 7; P(INK, fx - 1, fy - 1, 3, 3); } }
        for (let i = 0; i < 7; i += 1) { const a = -Math.PI + 0.35 + (i / 6) * (Math.PI - 0.7); const len = 13 + r(i) * 6; for (let t2 = 0; t2 <= len; t2 += 1) { const fx = x + Math.cos(a) * t2 + shake; const fy = y - 2 + Math.sin(a) * t2 * 1.3 + (t2 / len) ** 2 * 7; P(t2 % 3 ? '#37b24d' : '#69db7c', fx, fy, 2, 1); } }
        return;
      }
      case 'bromeliad': { for (let i = 0; i < 6; i += 1) { const a = -Math.PI + 0.4 + (i / 5) * (Math.PI - 0.8); for (let t2 = 0; t2 < 10; t2 += 1) P('#5c940d', x + Math.cos(a) * t2, y - 1 + Math.sin(a) * t2, 2, 1); } P('#e03131', x - 2, y - 8, 4, 5); P('#ff8787', x - 1, y - 8, 2, 2); return; }
      case 'lollipop': { // Rainbow land: a lollipop tree
        if (front) return;
        const h = 40 + Math.round(r(1) * 20); const R = 11 + Math.round(r(2) * 4);
        P(INK, x - 2, y - h, 5, h); P('#f8f9fa', x - 1, y - h, 3, h);
        const cols = [['#ff6b6b', '#ffffff'], ['#4dabf7', '#ffe066'], ['#b197fc', '#ffffff'], ['#69db7c', '#ffd8a8']][Math.floor(r(3) * 4)];
        for (let j = -R - 1; j <= R + 1; j += 1) for (let i = -R - 1; i <= R + 1; i += 1) { const d = Math.hypot(i, j); if (d <= R + 1) { const a = Math.atan2(j, i) + d * 0.35; P(d > R ? INK : Math.floor((a / (Math.PI * 2)) * 6 + 6) % 2 ? cols[0] : cols[1], x + i, y - h - R + j); } }
        return;
      }
      case 'gumdrop': { const col = ['#ff8787', '#ffd43b', '#69db7c', '#74c0fc', '#b197fc'][Math.floor(r(1) * 5)]; blob(x + shake, y - 8, 11, 9, col, mix(col, '#ffffff', 0.35)); for (let i = 0; i < 6; i += 1) P('#ffffff', x - 7 + r(i + 3) * 14 + shake, y - 13 + r(i + 9) * 9, 1, 1); return; }
      case 'candytree': { // a cotton candy tree on a striped trunk
        if (front) return;
        const h = 58 + Math.round(r(1) * 20);
        for (let k = 0; k < h - 10; k += 1) { P(INK, x - 3, y - k, 7, 1); P(Math.floor(k / 4) % 2 ? '#f783ac' : '#ffffff', x - 2, y - k, 5, 1); }
        canopy(x, y - h, 17 + Math.round(r(3) * 5), r(2) < 0.5 ? '#fcc2d7' : '#a5d8ff');
        if (p.perch && p.hides) P('#f783ac', x - 14, p.hides.y * Z + 1, 14, 2);
        return;
      }
      case 'cane': { for (let k = 0; k < 22; k += 1) { P(INK, x - 2, y - k, 5, 1); P(Math.floor(k / 3) % 2 ? '#e03131' : '#ffffff', x - 1, y - k, 3, 1); } for (let a = 0; a <= Math.PI; a += 0.2) P(Math.floor(a * 3) % 2 ? '#e03131' : '#ffffff', x - 4 + Math.round(Math.cos(a) * 4), y - 22 - Math.round(Math.sin(a) * 4), 3, 2); return; }
      case 'goldspire': { // Golden galaxy: a tall golden crystal spire
        if (front) return;
        const h = 50 + Math.round(r(1) * 30);
        for (let k = 0; k < h; k += 1) { const w = Math.max(1, Math.round((k / h) * 8)); P(INK, x - w - 1, y - h + k, w * 2 + 3, 1); P(k % 9 < 2 ? '#fff3bf' : '#fcc419', x - w, y - h + k, w, 1); P('#f08c00', x, y - h + k, w + 1, 1); }
        if (Math.floor(this.t * 2 + r(2) * 5) % 5 === 0) { P('#ffffff', x - 3, y - h + 4, 7, 1); P('#ffffff', x, y - h + 1, 1, 7); }
        if (p.perch && p.hides) P('#f08c00', x - 14, p.hides.y * Z + 1, 14, 2);
        return;
      }
      case 'goldcrystal': { for (let k = 0; k < 16; k += 1) { const w = Math.round((16 - k) / 1.4) + 1; P(k < 2 ? INK : k % 4 ? '#fcc419' : '#fff3bf', x - Math.round((16 - k) / 2.8) + shake, y - 16 + k, w, 1); } P('#f08c00', x + 2 + shake, y - 10, 2, 9); return; }
      case 'asteroid': { if (front) return; const bob = Math.round(Math.sin(this.t * 1.2 + r(1) * 6) * 3); blob(x, y - 50 + bob, 9, 6, '#7950f2', '#9775fa'); P('#5f3dc4', x - 3, y - 51 + bob, 3, 2); P('#fcc419', x + 4, y - 48 + bob, 2, 1); return; }
      case 'fore': {
        if (th.foreKind === 'seaweed' || th.foreKind === 'fern') { // big fronds right in front
          const col = th.fore;
          for (let s2 = 0; s2 < 6; s2 += 1) for (let k = 0; k < 60; k += 1) { const sw = th.foreKind === 'seaweed' ? Math.sin(this.t * 1.4 + k / 9 + s2) * (k / 60) * 8 : (s2 - 2.5) * k * 0.45; P(mix(col, '#000000', 0.3), x - 18 + s2 * 7 + sw, y - k, 5, 1); P(k % 7 < 3 ? col : mix(col, '#ffffff', 0.15), x - 17 + s2 * 7 + sw, y - k, 3, 1); }
          return;
        }
        const col = th.snow ? '#c5d3e3' : th.goldCamo ? '#c98a1e' : th.stars ? '#46496e' : th.fore ? ramp(th.fore, 3, 1)[1] : ramp(leaf[0], 3, 1)[1];
        canopy(x, y - 4, 17, col);
        return;
      }
      default:
        if (p.kind.startsWith('clue-')) {
          if (p.found) return;
          const k = p.kind.slice(5);
          if (k === 'tracks') for (let i = 0; i < 4; i += 1) { P(INK, x - 10 + i * 6, y - 2 - (i % 2) * 2, 3, 2); P(INK, x - 9 + i * 6, y - 4 - (i % 2) * 2, 1, 1); }
          if (k === 'feather') { P(INK, x - 6, y - 3, 12, 3); P('#f8f9fa', x - 5, y - 2, 10, 1); P('#adb5bd', x + 4, y - 2, 2, 1); }
          if (k === 'antler') { P('#e9d8b4', x - 6, y - 2, 12, 2); P('#e9d8b4', x - 3, y - 6, 2, 4); P('#e9d8b4', x + 2, y - 7, 2, 5); }
          if (k === 'glow') { P('#ffd43b', x - 2, y - 4, 4, 4); }
          if (k === 'scale') { P(INK, x - 5, y - 4, 10, 5); P('#2f9e44', x - 4, y - 3, 8, 3); P('#8ce99a', x - 3, y - 3, 3, 1); }
          if (k === 'shell') { P(INK, x - 4, y - 4, 9, 5); P('#ffd8a8', x - 3, y - 3, 7, 3); P('#ffffff', x - 1, y - 3, 1, 3); }
          if (k === 'tooth') { P(INK, x - 3, y - 6, 6, 6); P('#f8f9fa', x - 2, y - 5, 4, 4); P('#f8f9fa', x - 1, y - 1, 2, 1); }
          if (k === 'sprinkle') { for (let i = 0; i < 5; i += 1) P(RAINBOW[i][1], x - 8 + i * 4, y - 3 - (i % 2) * 2, 3, 1); }
          if (Math.floor(this.t * 3) % 2) P('#ffffff', x + 6, y - 10, 2, 2);
        }
    }
  }

  // ---------- the HUD (sharp words, the viewfinder, photos) ----------
  drawHud(ctx, scale) {
    const S = scale; const W = this.VW * S; const H = this.VH * S; const u = S * 4;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const text = (s, x, y, px, color = '#ffffff', align = 'center') => {
      ctx.textAlign = align;
      ctx.font = `${Math.round(px)}px "Jersey 10", monospace`;
      ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, px / 7); ctx.strokeStyle = INK;
      ctx.strokeText(s, x, y); ctx.fillStyle = color; ctx.fillText(s, x, y);
      ctx.textAlign = 'center';
    };
    // film, clock, points, weather, wanted
    const secs = Math.ceil(this.left);
    text(`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`, W / 2, u * 3.6, u * 1.6, secs <= 10 && this.phase === 'play' ? '#ff8787' : '#ffffff');
    text(`${this.points} points`, u * 1, u * 3.6, u * 1.5, '#ffd43b', 'left');
    // film: one little frame for each shot left
    for (let i = 0; i < this.cam.film; i += 1) { // in rows of 15
      const fx = u * 1 + (i % 15) * u * 0.66; const fy = u * 4.9 + Math.floor(i / 15) * u * 0.95;
      ctx.fillStyle = i < this.film ? '#ffe066' : 'rgba(255,255,255,0.25)'; ctx.fillRect(fx, fy, u * 0.5, u * 0.75);
      ctx.strokeStyle = INK; ctx.lineWidth = S * 0.35; ctx.strokeRect(fx, fy, u * 0.5, u * 0.75);
    }
    const wn = (this.theme.weatherNames || WEATHERS)[this.weather];
    text(`${wn?.icon || ''} ${wn?.name || ''}`, W - u * 1, u * 3.6, u * 1.2, '#ffffff', 'right');
    const want = critterById(this.wanted);
    if (want) {
      const done = this.bestBy[want.id];
      text(`WANTED: ${want.name}${done ? ' ✓' : ' (x2)'}`, W - u * 1, u * 5.4, u * 1.1, done ? '#b2f2bb' : '#ffd43b', 'right');
    }
    // villagers' photo requests: the animals asked for
    if (this.requests.length && this.phase === 'play') {
      const names = this.requests.map((q) => critterById(q.c)?.name).filter(Boolean).join(', ');
      text(`📷 Asked for: ${names}`, W - u * 1, u * (this.theme.rainbowHunt ? 8.6 : 6.9), u * 0.95, '#a5d8ff', 'right');
    }
    // Rainbow land: a dot for each color, lit when it has been photographed
    if (this.theme.rainbowHunt) {
      RAINBOW.forEach(([k, col], i) => {
        const cx = W - u * 1.4 - (RAINBOW.length - 1 - i) * u * 1.5; const cy = u * 7.1; const got = this.colors.has(k);
        ctx.beginPath(); ctx.arc(cx, cy, u * 0.62, 0, Math.PI * 2); ctx.fillStyle = INK; ctx.fill();
        ctx.beginPath(); ctx.arc(cx, cy, u * 0.45, 0, Math.PI * 2); ctx.fillStyle = got ? col : 'rgba(255,255,255,0.25)'; ctx.fill();
      });
    }
    // the viewfinder: the camera comes up when a finger touches the screen
    const vf = this.phase === 'play' ? this.vf : 0;
    const e = this.eye;
    if (vf > 0) {
      const { w, h } = this.frame;
      // the frame sits where the eye is: the middle of the screen, or nearer an edge at the scene's end
      const [ex, ey] = this.toView(e.x, e.y); const mx = ex * S; const my = ey * S;
      const fw = w * S; const fh = h * S; const x0 = mx - fw / 2; const y0 = my - fh / 2;
      const col = e.focus >= 1 ? '#ffd43b' : '#ffffff';
      ctx.globalAlpha = vf;
      // the camera's edges: dark corners round the screen, and a soft dim outside the frame
      const bw = u * 1.1 * vf;
      ctx.fillStyle = 'rgba(10,8,20,0.85)';
      ctx.fillRect(0, 0, W, bw); ctx.fillRect(0, H - bw, W, bw); ctx.fillRect(0, 0, bw, H); ctx.fillRect(W - bw, 0, bw, H);
      ctx.fillStyle = 'rgba(10,8,20,0.16)';
      ctx.fillRect(0, 0, W, y0); ctx.fillRect(0, y0 + fh, W, H - y0 - fh); ctx.fillRect(0, y0, x0, fh); ctx.fillRect(x0 + fw, y0, W - x0 - fw, fh);
      const L = u * 1.6;
      const corners = (lw, c) => {
        ctx.lineWidth = lw; ctx.strokeStyle = c;
        ctx.beginPath();
        for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x0 + fw, y0, -1, 1], [x0, y0 + fh, 1, -1], [x0 + fw, y0 + fh, -1, -1]]) { ctx.moveTo(cx + sx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + sy * L); }
        ctx.stroke();
      };
      corners(S * 1.8, INK); corners(S * 0.9, col);
      // the focus ring closes in
      const rr = (Math.min(fw, fh) * 0.42) * (1.6 - 0.6 * e.focus);
      ctx.beginPath(); ctx.arc(mx, my, rr, 0, Math.PI * 2);
      ctx.lineWidth = S * 0.7; ctx.strokeStyle = e.focus >= 1 ? col : 'rgba(255,255,255,0.7)'; ctx.stroke();
      ctx.fillStyle = col; ctx.fillRect(mx - S * 0.5, my - S * 2, S, S * 4); ctx.fillRect(mx - S * 2, my - S * 0.5, S * 4, S);
      const below = y0 + fh + u * 1.6 < H; // by the bottom edge the words go above the frame
      text(e.focus >= 1 ? 'SHARP' : e.speed > 30 ? 'looking...' : 'hold still...', clamp(mx, u * 4, W - u * 4), below ? y0 + fh + u * 0.9 : y0 - u * 0.5, u * 0.95, col);
      ctx.globalAlpha = 1;
      // far animals: zoom in to reach them
      if (this.looking) {
        for (const k of this.critters) {
          if (!k.far || k.gone) continue;
          const [kx, ky] = this.toView(...this.where(k));
          if (Math.abs(kx - ex) < w * 0.8 && Math.abs(ky - ey) < h * 0.8 && this.zoomNow() < FAR_ZOOM - 0.01) text(this.cam.zoom ? 'zoom in!' : 'too far!', kx * S, (ky - 9) * S, u * 0.9, '#ffd43b');
        }
      }
    }
    // animals out of sight: a little arrow at the edge of the screen points the way
    if (this.phase === 'play') {
      const r = this.viewRect(); const pad = u * 1.6;
      for (const k of this.critters) {
        if (k.gone || k.bat || k.asleep || !['sign', 'emerge', 'pose', 'fly', 'inbound', 'wait'].includes(k.state)) continue;
        if (k.state === 'sign' && k.how !== 'fly' && this.t - k.t0 < 0.4) continue;
        const [x, y] = this.where(k); const yy = y - 6;
        if (x > r.x && x < r.x + r.w && yy > r.y && yy < r.y + r.h) continue;
        const [vx, vy] = this.toView(x, yy);
        const cx = clamp(vx * S, pad, W - pad); const cy = clamp(vy * S, pad + u * 7, H - pad);
        const ang = Math.atan2(vy * S - cy, vx * S - cx);
        const posing = k.state === 'pose';
        if (!posing && Math.floor(this.t * 3 + (k.id % 5)) % 3 === 0) continue; // a sign blinks
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
        ctx.beginPath(); ctx.moveTo(u * 0.9, 0); ctx.lineTo(-u * 0.5, -u * 0.7); ctx.lineTo(-u * 0.2, 0); ctx.lineTo(-u * 0.5, u * 0.7); ctx.closePath();
        ctx.fillStyle = posing ? '#ffd43b' : '#ffffff'; ctx.fill(); ctx.lineWidth = S * 0.6; ctx.strokeStyle = INK; ctx.stroke();
        ctx.restore();
      }
    }
    // the shutter button: bright and bouncing when the photo is ready
    if (this.phase === 'play') {
      const b = this.shutter; const cx = b.x * S; const cy = b.y * S; const R = b.r * S;
      const ready = this.looking && e.focus >= 1;
      const pressed = this.t - this.shutterAt < 0.12;
      const k = pressed ? 0.9 : ready ? 1 + Math.sin(this.t * 10) * 0.05 : 1;
      ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k);
      ctx.beginPath(); ctx.arc(0, 0, R + S * 1.2, 0, Math.PI * 2); ctx.fillStyle = INK; ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fillStyle = !this.looking ? '#868e96' : ready ? '#ffd43b' : '#e9ecef'; ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, R * 0.62, 0, Math.PI * 2); ctx.lineWidth = S * 1.2; ctx.strokeStyle = INK; ctx.stroke();
      ctx.restore();
      text('SNAP', cx, cy, u * 0.95, '#ffffff');
      // the zoom lens: tap to turn it (1x, 1.6x, 2.5x)
      const zb = this.zoomButton;
      if (zb) {
        const zx = zb.x * S; const zy = zb.y * S; const zr = zb.r * S;
        ctx.beginPath(); ctx.arc(zx, zy, zr + S, 0, Math.PI * 2); ctx.fillStyle = INK; ctx.fill();
        ctx.beginPath(); ctx.arc(zx, zy, zr, 0, Math.PI * 2); ctx.fillStyle = this.lensI ? '#74c0fc' : '#495057'; ctx.fill();
        text(`${this.lensZoom}x`, zx, zy - u * 0.15, u * 1.05, '#ffffff'); text('zoom', zx, zy + zr + u * 0.55, u * 0.7, '#ffffff');
      }
      // the snacks and the bell (bottom left)
      const round = (bt, fill, label, sub) => {
        const bx = bt.x * S; const by2 = bt.y * S; const br = bt.r * S;
        ctx.beginPath(); ctx.arc(bx, by2, br + S, 0, Math.PI * 2); ctx.fillStyle = INK; ctx.fill();
        ctx.beginPath(); ctx.arc(bx, by2, br, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
        text(label, bx, by2, u * 1.1, '#ffffff');
        if (sub) text(sub, bx + br * 0.75, by2 - br * 0.75, u * 0.8, '#ffe066');
      };
      round(this.snackButton, this.snacks ? '#c92a2a' : '#495057', '🍓', String(this.snacks));
      const rest = clamp((this.t - this.bellAt) / BELL_REST, 0, 1);
      round(this.bellButton, rest >= 1 ? '#e8590c' : '#495057', '🔔', '');
      if (rest < 1) { const bt = this.bellButton; ctx.beginPath(); ctx.arc(bt.x * S, bt.y * S, bt.r * S, -Math.PI / 2, -Math.PI / 2 + rest * Math.PI * 2); ctx.lineWidth = S; ctx.strokeStyle = '#ffd43b'; ctx.stroke(); }
    }
    // the side track's lever: a big button for a few seconds
    const lv = this.lever;
    if (lv) {
      const on = Math.floor(this.t * 4) % 2;
      const x0 = (lv.x - lv.w / 2) * S; const y0 = (lv.y - lv.h / 2) * S;
      ctx.fillStyle = INK; ctx.fillRect(x0 - S, y0 - S, (lv.w + 2) * S, (lv.h + 2) * S);
      ctx.fillStyle = on ? '#2f9e44' : '#37b24d'; ctx.fillRect(x0, y0, lv.w * S, lv.h * S);
      text(`Take the side track! ${Math.max(0, Math.ceil(this.junction.until - this.t))}`, lv.x * S, lv.y * S, u * 1.4, '#ffffff');
    }
    // the visitor points ("Look!"), at the edge of the screen when it is out of sight
    if (this.pointAt && this.t - this.pointAt.at < 1.4 && !this.pointAt.k.gone && this.phase === 'play') {
      const [kx, ky] = this.toView(...this.where(this.pointAt.k));
      if (Math.floor(this.t * 5) % 2) text('▼', clamp(kx, 4, this.VW - 4) * S, clamp(ky - 22, 8, this.VH - 8) * S, u * 1.4, '#ffd43b');
    }
    // the last photo, a moment
    const s = this.lastShot;
    if (s && s.pic && this.t - s.at < 1.8 && this.phase === 'play') {
      // a small tilted print; after a moment it slides up into the film strip
      const age = this.t - s.at; const slide = clamp((age - 0.8) / 0.5, 0, 1);
      const pw = u * 6.6; const ph = pw * (s.pic.height / s.pic.width);
      const px = u * 1 + slide * u * 2; const py = u * 7 - slide * u * 3;
      const k = 1 - slide * 0.7;
      ctx.save(); ctx.globalAlpha = 1 - slide * 0.6;
      ctx.translate(px + pw / 2, py + ph / 2); ctx.rotate(-0.05); ctx.scale(k, k); ctx.translate(-pw / 2, -ph / 2);
      ctx.fillStyle = INK; ctx.fillRect(-S * 1.6, -S * 1.6, pw + 3.2 * S, ph + u * 2 + 1.2 * S);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-S, -S, pw + 2 * S, ph + u * 2);
      ctx.imageSmoothingEnabled = false; ctx.drawImage(s.pic, 0, 0, pw, ph);
      const ticks = s.none ? 'nothing in it' : s.clue ? 'clue!' : `${s.sharp ? '✓' : '✗'}sharp ${s.posed ? '✓' : '✗'}posed ${s.centred ? '✓' : '✗'}centred`;
      ctx.font = `${Math.round(u * 0.62)}px "Jersey 10", monospace`; ctx.fillStyle = '#495057'; ctx.textAlign = 'center';
      ctx.fillText(ticks, pw / 2, ph + u * 0.9);
      ctx.restore(); ctx.textAlign = 'center';
      if (slide < 1) {
        if (s.quality === 'perfect') { // a gold stamp, with a sparkle
          ctx.save(); ctx.translate(px + pw * 0.6, py + ph * 0.86); ctx.rotate(-0.12);
          const sz = u * (1.5 + Math.max(0, 0.25 - age) * 2);
          text('PERFECT', 0, 0, sz, '#ffd43b');
          if (Math.floor(age * 8) % 2) { ctx.fillStyle = '#ffffff'; ctx.fillRect(u * 2.6, -u * 1.2, S, S * 5); ctx.fillRect(u * 2.6 - S * 2, -u * 1.2 + S * 2, S * 5, S); }
          ctx.restore();
        }
        if (s.record === 'new') text('NEW!', px + pw - u * 0.6, py + u * 0.4, u * 1.1, '#b2f2bb');
      }
    }
    for (const p of this.pops) {
      const age = (this.t - p.at) / 1.6;
      ctx.globalAlpha = Math.min(1, (1 - age) * 3);
      const [px, py] = p.screen ? [p.x, p.y] : this.toView(p.x, p.y);
      text(p.text, clamp(px, 30, this.VW - 30) * S, clamp(py - age * 6, 10, this.VH - 10) * S, u * (p.big ? 1.6 : 1.2), p.color);
      ctx.globalAlpha = 1;
    }
    if (this.phase === 'ready' && Math.floor(this.t * 2) % 3) {
      text(this.locked ? "That's all our games today!" : 'All aboard! Tap to start the train.', W / 2, H * 0.32, u * 1.7);
      if (!this.locked) text('Touch to look around. Snap when it looks at you!', W / 2, H * 0.32 + u * 2.2, u * 1.1);
      if (!this.locked) this.requests.forEach((q, i) => text(`📷 ${q.text}`, W / 2, H * 0.32 + u * (4 + i * 1.7), u * 1.05, '#a5d8ff'));
    }
    if (this.phase === 'over' && this.t - this.overAt > 0.3) this.drawRoll(ctx, S, text);
  }

  /** The photos judged at the end of the line, best first (at most 8). */
  judgedShots() {
    if (!this.judgedList) this.judgedList = this.roll.filter((s) => s.pic && !s.none).sort((a, b) => (b.points || 0) - (a.points || 0)).slice(0, 8);
    return this.judgedList;
  }
  /** How many have been judged so far (one at a time, or all at once after a tap). */
  judgedCount() { return this.judgeAll ? 99 : Math.floor((this.t - this.overAt - 0.3) / JUDGE_EACH) + 1; }
  judged() { return this.phase !== 'over' || this.judgedCount() >= this.judgedShots().length; }

  /** End of the line: the roll of photos, judged one at a time with their bonuses (tap to skip). */
  drawRoll(ctx, S, text) {
    const W = this.VW * S; const H = this.VH * S; const u = S * 4;
    const bh = Math.min(H * 0.92, u * 30);
    // on a wide screen the card reaches the top, so it stays clear of the Done button in the corner
    const bw = Math.min(W * 0.94, u * (W > H ? 38 : 46)); const bx = W / 2 - bw / 2; const by = Math.max(u * 1, (H - bh) / 2);
    ctx.fillStyle = 'rgba(27,20,48,0.92)'; ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = S; ctx.strokeRect(bx, by, bw, bh);
    const shots = this.judgedShots();
    const show = this.judgedCount();
    const sum = shots.slice(0, show).reduce((n, s) => n + (s.points || 0), 0);
    text(show >= shots.length ? `End of the line! ${this.points} points` : `Judging... ${sum} points`, W / 2, by + u * 1.8, u * 2, '#ffd43b');
    const n = Math.max(1, Math.min(4, shots.length)); const gap = u * 0.8;
    const rows = Math.max(1, Math.ceil(shots.length / 4));
    // the photos leave room for their points and the last two lines
    const tw = Math.min((bw - gap * (n + 1)) / n, u * 10, ((bh - u * (11.2 + (rows - 1) * 4.2)) / rows) / 0.75); const thh = tw * 0.75;
    // a name on the photo's white paper: plain dark letters, in two lines when it is long
    const label = (s, x, y, w) => {
      ctx.fillStyle = '#343a40';
      const size = (px) => { ctx.font = `${Math.round(px)}px "Jersey 10", monospace`; };
      size(u * 0.8);
      const wide = (lines) => Math.max(...lines.map((l) => ctx.measureText(l).width));
      const words = s.split(' ');
      const ways = words.map((_, i) => (i ? [words.slice(0, i).join(' '), words.slice(i).join(' ')] : [s]));
      const lines = wide(ways[0]) <= w ? ways[0] : ways.sort((a, b) => wide(a) - wide(b))[0];
      size(u * 0.8 * Math.min(1, w / wide(lines)));
      lines.forEach((l, i) => ctx.fillText(l, x, y + u * (lines.length > 1 ? 0.45 + i * 0.65 : 0.7)));
    };
    shots.forEach((s, i) => {
      if (i >= show) return;
      const col = i % 4; const row = Math.floor(i / 4);
      const x = W / 2 - (n * tw + (n - 1) * gap) / 2 + col * (tw + gap); const y = by + u * 3.6 + row * (thh + u * 4.2);
      const fresh = !this.judgeAll && i === show - 1 ? clamp((this.t - this.overAt - 0.3 - i * JUDGE_EACH) / 0.15, 0, 1) : 1;
      ctx.save(); ctx.translate(x + tw / 2, y + thh / 2); ctx.scale(0.8 + 0.2 * fresh, 0.8 + 0.2 * fresh); ctx.translate(-tw / 2, -thh / 2);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-S, -S, tw + 2 * S, thh + u * 2);
      ctx.imageSmoothingEnabled = false; ctx.drawImage(s.pic, 0, 0, tw, thh);
      ctx.restore();
      const q = s.clue ? { short: 'Clue', color: '#2f9e44' } : QUALITY[s.quality];
      label(s.clue ? 'Clue!' : s.name || '', x + tw / 2, y + thh, tw);
      if (s.quality !== 'blurry' || s.clue) text(q.short, x + tw - u * 1.6, y + u * 0.7, u * 0.85, q.color);
      if (s.record === 'new') text('NEW!', x + u * 1.4, y + u * 0.7, u * 0.85, '#b2f2bb');
      // the bonuses, then the points
      const bonus = [s.special ? `${SPECIALS[s.special].replace('!', '')} x1.5` : '', s.pair ? 'Pair x1.5' : '', s.wanted && s.quality !== 'blurry' ? 'Wanted x2' : ''].filter(Boolean).join(' ');
      if (bonus) text(bonus, x + tw / 2, y + thh + u * 1.9, u * 0.75, '#ffd8a8');
      if (!s.clue) text(`+${s.points || 0}`, x + tw / 2, y + thh + u * (bonus ? 3.1 : 2.1), u * 0.95, s.points ? '#ffd43b' : '#868e96');
    });
    if (!shots.length) text('No photos this time. Touch to look around, snap when it looks at you!', W / 2, by + u * 9, u * 1.1, '#e9ecef');
    if (show >= shots.length) {
      text(`${this.records ? `${this.records} new in your album · ` : ''}${this.newBest ? 'New best!' : `Best ${this.best} points`}`, W / 2, by + bh - u * 3, u * 1.3, this.newBest ? '#b2f2bb' : '#e9ecef');
      if (this.t - this.overAt > 1.2) text('Tap to ride again', W / 2, by + bh - u * 1.2, u * 1.2, '#ffffff');
    } else text('Tap to see them all', W / 2, by + bh - u * 1.2, u * 1, '#adb5bd');
  }
}

/** A blurry photo: chunky pixels and a ghost a little to the side (no canvas blur filter). */
function blur(pic) {
  const w = pic.width; const h = pic.height; const x = pic.getContext('2d');
  const small = canvas(Math.max(1, Math.round(w / 3)), Math.max(1, Math.round(h / 3)));
  const sx = small.getContext('2d'); sx.imageSmoothingEnabled = true; sx.drawImage(pic, 0, 0, small.width, small.height);
  x.imageSmoothingEnabled = false;
  x.globalAlpha = 1; x.drawImage(small, 0, 0, w, h);
  x.globalAlpha = 0.45; x.drawImage(small, 3, 0, w, h);
  x.globalAlpha = 1;
}
