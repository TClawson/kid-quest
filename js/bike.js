// Trick jumps with a visiting buddy: 90 seconds riding bikes down the map's hill.
//
// A side view that scrolls along: your buddy rides left to right down its map's own hill
// (slopes.js), the visitor just behind on its own bike. About every 4 seconds there's a
// ramp. Two thumbs:
//   LEFT  hold: pedal on the ground (faster, so you fly farther). LET GO as you reach the
//         ramp's lip to pop (a ring closes on the lip: Perfect, Good, or a little hop; a pop
//         can't fail). Holding it in the air flips the bike backwards; let go past half a
//         flip and it finishes the flip by itself.
//   RIGHT press: a 360 spin that finishes itself, the moment the thumb touches (however long
//         it stays down, and also with the left thumb still held). Pressed just before the
//         lip, the spin starts as the bike leaves the ramp.
//   BOTH  pressed together (within TOGETHER): a no-hander in the air (hold it long for a
//         Superman), a wheelie on the ground.
// Land with the wheels level with the ground: within 30 degrees the bike eases level by
// itself (the landing assist), so only a flip held too long can crash. Perfect, Good or
// Sketchy landings score 1.5x, 1x or 0.5x. Landed tricks in a row build a chain (up to x5);
// a crash is a 1 second tumble and halves the chain.
//
// Every new trick landed is a trick card for the kid's trick book, with the best height and
// distance it was landed at (in meters, like fish weights). Each map has its own trick and
// its own twist (TWISTS): low gravity on the moon, a loop on the rainbow slide, geysers on
// the volcano... Each day's snow kind (slopes.js) changes the ground and has its own card,
// and a trick of the day scores double. Once a run something lucky happens: a golden ramp
// or a tailwind.
//
// A better bike pops higher, flips a little faster and gets rare golden ramps more often.
// The good bike has pegs, so rails turn up to grind on (their own cards). The super bike can
// pop a second time in the air (the BOOST button) and leaves a spark trail.
//
// Same interface as Play in play.js (tap, release, step, draw, drawHud, score, phase), plus
// multi: playground.js sends every finger (down(id, x, y), up(id)) so both thumbs work at once.
import { rng, canvas, clamp, HAPPY } from './play.js';
import { buildRig, render, Brain } from './rig.js';
import { addPop } from './meter.js';
import { hillFor, snowOfDay, snowWords, SURFACES, SNOW_KINDS, makeGround, hash } from './slopes.js';
import { paintHill, paintSlope, drawHill, drawHillProp, paintSail, SAIL, underSpar } from './hillart.js';

export const GAME_SECONDS = 90;
/** Gravity in field pixels per second squared, times the hill's own gravity. */
export const G = 240;
/** 10 field pixels are a meter (a buddy is about a meter and a half tall on its bike). */
export const PX_PER_M = 10;
/** How wide the west's gorges and the gaps in the Keys' old bridge are (px): a good pop off their big ramp clears one. */
const GORGE_W = 110;
/** How wide Zion's Narrows are here (px): a slot between two walls, a little easier than a gorge. */
const NARROWS_W = 96;
/** Pop timing: release within this many seconds of the lip. Anything else is a small hop. */
export const POP_WIN = { perfect: 0.08, good: 0.28 };
/** How hard each pop throws the bike up (pixels per second). */
export const POP_V = { perfect: 84, good: 64, hop: 30 };
/** Each bike tier: pop strength, flip speed (degrees a second), top speed, golden ramp chance a run. */
export const BIKES = [
  { tier: 1, pop: 1, flip: 400, top: 110, gold: 0.12 },
  { tier: 2, pop: 1.15, flip: 430, top: 118, gold: 0.18 },
  { tier: 3, pop: 1.3, flip: 460, top: 126, gold: 0.3 },
];
/** What the canyon shouts back when somebody clears the Narrows. */
const ECHOES = ['WOO-HOO!', 'YEEEHAW!', 'AGAIN!', 'WHO SAID THAT?'];
/** Seconds one 360 spin takes. */
export const SPIN_TIME = 0.42;
/** The landing assist eases the bike level within this many degrees; then the grades. */
export const ASSIST = 30;
export const LAND = { perfect: 15, good: 35, sketchy: 60 };
export const LAND_X = { perfect: 1.5, good: 1, sketchy: 0.5 };
export const CHAIN_MAX = 5;
export const CRASH_TIME = 1;
/** A held grab: a no-hander from this long, a Superman from SUPERMAN. */
export const GRAB_MIN = 0.3;
/** Letting go of the left thumb away from a ramp (this many seconds from its lip) hops. */
export const HOP_CLEAR = 0.8;
/** A bunny hop's speed up: about a meter high, half a second in the air. */
export const HOP_V = 72;
/** Two thumbs pressed this close together are one move (a no-hander), not a flip and a spin. */
export const TOGETHER = 0.15;
/** A right press this soon before take-off spins once the bike is in the air. */
export const SPIN_EARLY = 0.35;
/** Let go of a flip past this much of a turn and it finishes by itself; less, and it eases back. */
export const FLIP_FINISH = 0.5;
export const SUPERMAN = 0.8;
/** A left press in the air shorter than this is a tailwhip, not a flip. */
export const WHIP_TAP = 0.28;
/** A left press this soon after take-off is never a whip (a thumb bouncing off the pop). */
export const WHIP_IGNORE = 0.1;
/** Both thumbs together, both let go within this long: a barspin (still both down: a no-hander). */
export const PAIR_UP = 0.3;
/** Both thumbs let go this close together is one tap of both (a barspin). */
export const PAIR_GAP = 0.15;
/** Seconds one tailwhip or barspin takes (they go on at the same time as a flip or a spin). */
export const MOVE_TIME = 0.3;
/** Right thumb alone on the ground this long: a nose manual. */
export const MANUAL_TIME = 2;

// ---------- the trick cards ----------
/**
 * rarity: common, uncommon, rare, legend; 'map' cards need one map, 'day' cards one snow
 * kind, 'grind' cards a good bike's pegs. note: a real fact about the trick.
 * Combo cards are found by flips-spins-grab (grab 1 is a no-hander, 2 a Superman), and
 * flips-spins-grab-whips-barspins when there is a tailwhip or a barspin in it.
 */
export const RARITY = {
  common: { name: 'Common', color: '#adb5bd', pts: 50 },
  uncommon: { name: 'Uncommon', color: '#40c057', pts: 100 },
  rare: { name: 'Rare', color: '#339af0', pts: 200 },
  legend: { name: 'Legendary', color: '#f59f00', pts: 400 },
  map: { name: 'Map trick', color: '#e64980', pts: 250 },
  day: { name: 'Snow trick', color: '#74c0fc', pts: 150 },
  grind: { name: 'Grind', color: '#868e96', pts: 150 },
};
export const TRICKS = [
  { id: 'hop', combo: '0-0-0', name: 'Bunny hop', rarity: 'common', note: 'Riders pull the front wheel up, then the back, to hop over things. It is the first trick most BMX riders learn.' },
  { id: 'nohander', combo: '0-0-1', name: 'No-hander', rarity: 'common', note: 'Both hands come off the bars in mid-air, then grab them again before landing.' },
  { id: 'spin', combo: '0-1-0', name: '360', rarity: 'common', note: 'One whole turn in the air. It is named after the 360 degrees in a circle.' },
  { id: 'backflip', combo: '1-0-0', name: 'Backflip', rarity: 'common', note: 'The bike and rider turn all the way over backwards. BMX riders practice it into foam pits first.' },
  { id: 'wheelie', name: 'Wheelie', rarity: 'common', note: 'Riding on the back wheel only. The record for the longest wheelie is over 3 hours!' },
  { id: 'superman', combo: '0-0-2', name: 'Superman', rarity: 'uncommon', note: 'Hands on the bars, legs flying out behind, like a superhero flying.' },
  { id: 'spinnohander', combo: '0-1-1', name: '360 no-hander', rarity: 'uncommon', note: 'A full turn while letting go of the bars. Two tricks at once is called a combo.' },
  { id: 'flipnohander', combo: '1-0-1', name: 'Flip no-hander', rarity: 'uncommon', note: 'A backflip with a no-hander at the top, upside down!' },
  { id: 'spin720', combo: '0-2-0', name: '720', rarity: 'rare', note: 'Two whole turns. Pro rider Mat Hoffman landed one on a huge ramp in 1989.' },
  { id: 'flipspin', combo: '1-1-0', name: 'Flip 360', rarity: 'rare', note: 'Flipping and turning at the same time. Riders call a backflip with a half turn a flair.' },
  { id: 'supermanflip', combo: '1-0-2', name: 'Superman flip', rarity: 'rare', note: 'A backflip with a Superman stretched out on the way down.' },
  { id: 'double', combo: '2-0-0', name: 'Double backflip', rarity: 'rare', note: 'Two backflips in one jump. The first one in a contest was landed in 2002.' },
  { id: 'spin1080', combo: '0-3-0', name: '1080', rarity: 'legend', note: 'Three whole turns. Only a few riders in the world have ever landed one.' },
  { id: 'triple', combo: '3-0-0', name: 'Triple backflip', rarity: 'legend', note: 'Three backflips! It needs a giant ramp, or the floaty gravity of the moon.' },
  { id: 'golden', name: 'Golden air', rarity: 'rare', note: 'Any trick off a golden ramp. Real riders call a huge, high jump "big air".' },
  // the second batch (2026-12): a quick left tap whips the frame round, both thumbs tapped spin the bars
  { id: 'nosemanual', name: 'Nose manual', rarity: 'common', note: 'Riding on the front wheel only, without using the brakes. It is much harder than a wheelie!' },
  { id: 'tailwhip', combo: '0-0-0-1-0', name: 'Tailwhip', rarity: 'uncommon', note: 'The rider kicks the frame so it whips all the way round the handlebars, then lands back on the pedals.' },
  { id: 'barspin', combo: '0-0-0-0-1', name: 'Barspin', rarity: 'uncommon', note: 'The rider spins the handlebars a whole turn and catches them again. BMX bikes have special brakes so the cables do not tangle.' },
  { id: 'spinsuperman', combo: '0-1-2', name: '360 Superman', rarity: 'uncommon', note: 'A whole turn, then a Superman on the way down. Riders mix tricks to make new ones all the time.' },
  { id: 'manualdrop', name: 'Manual drop', rarity: 'uncommon', note: 'Riding a nose manual right off the edge of a ramp. Trials riders hop down ledges taller than they are.' },
  { id: 'doublewhip', combo: '0-0-0-2-0', name: 'Double whip', rarity: 'rare', note: 'Two tailwhips in one jump. The frame has to go round twice before the wheels touch down.' },
  { id: 'doublebar', combo: '0-0-0-0-2', name: 'Double barspin', rarity: 'rare', note: 'Spinning the bars twice. The rider lets go and grabs them again two times in the air.' },
  { id: 'whip360', combo: '0-1-0-1-0', name: '360 whip', rarity: 'rare', note: 'A whole turn while the frame whips round. Riders say it looks like a tornado.' },
  { id: 'truckdriver', combo: '0-1-0-0-1', name: 'Truckdriver', rarity: 'rare', note: 'A 360 with a barspin. It is named for a truck driver turning a giant steering wheel.' },
  { id: 'bartonohander', combo: '0-0-1-0-1', name: 'Bar-to-no-hander', rarity: 'rare', note: 'Spin the bars, then let go of them altogether. Two tricks at once makes a combo.' },
  { id: 'flip720', combo: '1-2-0', name: 'Flip 720', rarity: 'rare', note: 'A backflip with two whole turns at the same time. Spinning sideways while flipping is called a corkscrew.' },
  { id: 'nohander720', combo: '0-2-1', name: '720 no-hander', rarity: 'rare', note: 'Two turns, then both hands off the bars.' },
  { id: 'flipwhip', combo: '1-0-0-1-0', name: 'Flip whip', rarity: 'legend', note: 'A backflip with a tailwhip. Freestyle motocross riders do it on motorbikes weighing 100 kilograms!' },
  { id: 'flipspinnohander', combo: '1-1-1', name: 'Flip 360 no-hander', rarity: 'legend', note: 'Flip, turn and let go of the bars, all in one jump.' },
  { id: 'kitchensink', secret: true, name: 'Kitchen sink', rarity: 'legend', note: 'A flip, a 360, a tailwhip and a barspin in one jump: everything but the kitchen sink!' },
  // map tricks
  { id: 'loghop', map: 'bg-meadow', name: 'Log hop', rarity: 'map', note: 'Hop clean over a fallen log. Mountain bikers on forest trails hop logs all the time.' },
  { id: 'drawbridge', map: 'bg-castle', name: 'Drawbridge launch', rarity: 'map', note: 'Pop off the drawbridge while it is raised up high. Real drawbridges let castles shut out invaders.' },
  { id: 'dunesurf', map: 'bg-sunset', name: 'Dune surfer', rarity: 'map', note: 'Three dune jumps in a row with tricks. Real sand dunes can be taller than a skyscraper.' },
  { id: 'waverider', map: 'bg-ocean', name: 'Wave rider', rarity: 'map', note: 'Pop off the wave just as it curls. Big waves can be taller than a 10 story building.' },
  { id: 'geyser', map: 'bg-volcano', name: 'Geyser boost', rarity: 'map', note: 'Ride a steam vent up and land a trick. Geysers shoot hot water and steam heated by magma underground.' },
  { id: 'mudskipper', map: 'bg-rainforest', name: 'Mud skipper', rarity: 'map', note: 'Land a no-hander in a mud puddle. Mudskippers are real fish that hop around on mud!' },
  { id: 'gorgejump', map: 'bg-west', name: 'Gorge jumper', rarity: 'map', note: 'Fly clear across the gorge. The Grand Canyon is about a mile deep, and the Colorado River carved it.' },
  { id: 'narrowsleap', map: 'bg-zion', name: 'Narrows leap', rarity: 'map', note: 'Fly right over the Narrows. In the real Narrows of Zion the walls are up to 1,000 feet tall, and the river is the trail!' },
  { id: 'sevenmile', map: 'bg-keys', name: 'Seven mile flyer', rarity: 'map', note: 'Fly clear across a gap in the old bridge. Trains first rode over the sea to Key West in 1912!' },
  { id: 'sailripper', map: 'bg-pirate', name: 'Sail ripper', rarity: 'map', note: 'Fly right through the ship’s sail. A big sailing ship could carry more than 20 sails.' },
  { id: 'icecomet', map: 'bg-fjord', name: 'Ice comet', rarity: 'map', note: 'Fly 25 meters off the glacier. Alaska has about 100,000 glaciers.' },
  { id: 'moonwalk', map: 'bg-space', name: 'Moonwalk', rarity: 'map', note: 'Stay in the air for 3 seconds. The moon pulls only a sixth as hard as Earth, so you float.' },
  { id: 'rainbowloop', map: 'bg-rainbow', name: 'Rainbow loop', rarity: 'map', note: 'Ride all the way around the loop. Go fast enough and you stick to it upside down.' },
  { id: 'starcatcher', map: 'bg-galaxy', name: 'Star catcher', rarity: 'map', note: 'Fly through a star ring. Shooting stars are really tiny space rocks burning up in the sky.' },
  // snow kind tricks
  { id: 'powderbomb', snow: 'powder', name: 'Powder bomb', rarity: 'day', note: 'Land a backflip in soft, deep ground. Soft ground makes landings gentler.' },
  { id: 'iceskater', snow: 'icy', name: 'Ice skater', rarity: 'day', note: 'Land a 360 on the fast, icy kind. Figure skaters can spin 6 times a second!' },
  { id: 'slushsplash', snow: 'slushy', name: 'Slush splash', rarity: 'day', note: 'Land a Superman on the sticky, slushy kind. Sticky ground grips the tires.' },
  // grinds (a good bike's pegs)
  { id: 'grind', name: 'Rail grind', rarity: 'grind', note: 'Pegs are little metal tubes on the wheels. Riders slide them along rails.' },
  { id: 'longgrind', name: 'Long grind', rarity: 'grind', note: 'Grind a whole rail, start to end, without falling off.' },
  { id: 'flipgrind', name: 'Flip to grind', rarity: 'grind', note: 'Land a backflip right onto a rail. Very few riders try this one!' },
];
export const TRICK = Object.fromEntries(TRICKS.map((t) => [t.id, t]));

/**
 * Hints for the trick book's cards not landed yet: a riddle to work out, then (Show me how) the
 * thumbs that do it. A step is [thumb, what] (thumb L, R or B for both) or plain words.
 * Secret cards have no hints at all.
 */
export const HINTS = {
  hop: { riddle: 'Sometimes the simplest jump counts.', how: [['L', 'let go'], 'on flat ground'] },
  nohander: { riddle: 'Two thumbs held together let go of the bars.', how: [['B', 'hold'], 'in the air'] },
  spin: { riddle: 'Your right thumb likes to go round and round.', how: [['R', 'tap'], 'in the air'] },
  backflip: { riddle: 'Keep your left thumb down after the jump...', how: [['L', 'hold'], 'in the air'] },
  wheelie: { riddle: 'Both thumbs down on the ground lift the front wheel.', how: [['B', 'hold'], 'on the ground for 2 seconds'] },
  superman: { riddle: 'Hold the no-hander long enough and you fly.', how: [['B', 'hold'], 'a long time in the air'] },
  spinnohander: { riddle: 'Turn, then let go of the bars.', how: [['R', 'tap'], 'then', ['B', 'hold']] },
  flipnohander: { riddle: 'Upside down with no hands!', how: [['L', 'hold'], 'then add', ['R', 'hold']] },
  spin720: { riddle: 'Once round is good. Twice is better.', how: [['R', 'tap'], ['R', 'tap'], 'quickly'] },
  flipspin: { riddle: 'Flip and turn at the same time.', how: [['L', 'hold'], 'and', ['R', 'tap']] },
  supermanflip: { riddle: 'Flip, then fly on the way down.', how: [['L', 'hold'], 'then add', ['R', 'hold'], 'a long time'] },
  double: { riddle: 'Don’t let go so soon. Big jumps help.', how: [['L', 'hold'], 'for two whole flips'] },
  spin1080: { riddle: 'Three turns need a big jump.', how: [['R', 'tap'], ['R', 'tap'], ['R', 'tap']] },
  triple: { riddle: 'Three flips. Maybe somewhere floaty?', how: [['L', 'hold'], 'for three flips', 'on a huge jump'] },
  golden: { riddle: 'Watch for a shiny ramp. Better bikes find more.', how: ['Any trick off a golden ramp'] },
  nosemanual: { riddle: 'The front wheel can carry you too. Only one thumb on the ground...', how: [['R', 'hold'], 'alone on the ground for 2 seconds'] },
  tailwhip: { riddle: 'Your left thumb can do more than flip. Try it quick!', how: [['L', 'quick tap'], 'in the air'] },
  barspin: { riddle: 'Two thumbs together, but only for a blink.', how: [['B', 'quick tap'], 'in the air'] },
  spinsuperman: { riddle: 'Turn first, then fly.', how: [['R', 'tap'], 'then', ['B', 'hold'], 'a long time'] },
  manualdrop: { riddle: 'Ride the front wheel right off the ramp.', how: [['R', 'hold'], 'on the ground', 'all the way off a ramp'] },
  doublewhip: { riddle: 'One whip was quick. Can you do two?', how: [['L', 'tap'], ['L', 'tap'], 'in the air'] },
  doublebar: { riddle: 'Spin the bars, then spin them again.', how: [['B', 'tap'], ['B', 'tap'], 'in the air'] },
  whip360: { riddle: 'Turn the bike while its tail whips round.', how: [['R', 'tap'], 'then', ['L', 'quick tap']] },
  truckdriver: { riddle: 'Steer like a truck: turn, then spin the wheel.', how: [['R', 'tap'], 'then', ['B', 'quick tap']] },
  bartonohander: { riddle: 'Spin the bars, then let go of them.', how: [['B', 'quick tap'], 'then', ['B', 'hold']] },
  flip720: { riddle: 'Hold one thumb while the other turns you twice.', how: [['L', 'hold'], 'and', ['R', 'tap'], ['R', 'tap']] },
  nohander720: { riddle: 'Two turns, then no hands.', how: [['R', 'tap'], ['R', 'tap'], 'then', ['B', 'hold']] },
  flipwhip: { riddle: 'Flip... let go... then whip, quick!', how: [['L', 'hold'], 'past half a flip, let go, then', ['L', 'quick tap']] },
  flipspinnohander: { riddle: 'Flip, turn and let go, all in one jump.', how: [['L', 'hold'], 'and', ['R', 'tap'], 'then', ['B', 'hold']] },
  powderbomb: { riddle: 'Soft ground makes flips safer.', how: ['On a powder day:', ['L', 'hold'], 'for a backflip'] },
  iceskater: { riddle: 'Skaters spin on ice.', how: ['On an icy day:', ['R', 'tap'], 'for a 360'] },
  slushsplash: { riddle: 'Fly into the slush.', how: ['On a slushy day:', ['B', 'hold'], 'a long time'] },
  grind: { riddle: 'Pegs love metal rails.', how: ['Good bike: come down onto a rail'] },
  longgrind: { riddle: 'Start to end, don’t fall off.', how: ['Good bike: land at the very start of a rail'] },
  flipgrind: { riddle: 'Upside down, then onto the rail.', how: ['Good bike:', ['L', 'hold'], 'for a flip, land on a rail'] },
  loghop: { riddle: 'Fallen logs are for hopping.', how: [['L', 'let go'], 'just before a log'] },
  drawbridge: { riddle: 'Wait for the bridge to rise.', how: ['Pop off the drawbridge while it is up high'] },
  dunesurf: { riddle: 'One dune is not enough.', how: ['A trick on three dunes in a row'] },
  waverider: { riddle: 'Catch the wave at its biggest.', how: ['Pop off the wave just as it curls white'] },
  geyser: { riddle: 'Steam pushes you up.', how: ['Fly over a puffing vent and land a trick'] },
  mudskipper: { riddle: 'Hands up, splash down.', how: [['B', 'hold'], 'and land in a mud puddle'] },
  gorgejump: { riddle: 'Don’t fall in the canyon!', how: ['A perfect pop off a red rock ramp'] },
  narrowsleap: { riddle: 'Leap where the walls nearly touch, and listen.', how: ['A perfect pop off a slickrock fin'] },
  sevenmile: { riddle: 'Old bridge, big gap. The dolphins are watching!', how: ['A perfect pop off a coral pink ramp'] },
  sailripper: { riddle: 'A sail is only cloth. Who needs a door?', how: ['A good pop off a tipping plank'] },
  icecomet: { riddle: 'Go far on the glacier.', how: ['Fly 25 meters off a glacier ramp'] },
  moonwalk: { riddle: 'Float like an astronaut.', how: ['Stay in the air for 3 seconds'] },
  rainbowloop: { riddle: 'Too slow and you can’t go round.', how: [['L', 'hold'], 'to pedal hard into the loop'] },
  starcatcher: { riddle: 'Stars float over the jumps.', how: ['Fly through a star ring and land a trick'] },
};

/** Cards whose parts a kid has to land first: the end of a ride suggests one of these to try next. */
const PARTS = {
  tailwhip: ['spin'], barspin: ['nohander'], nosemanual: ['wheelie'], spin720: ['spin'], superman: ['nohander'],
  flipspin: ['backflip', 'spin'], spinnohander: ['spin', 'nohander'], flipnohander: ['backflip', 'nohander'],
  whip360: ['spin', 'tailwhip'], truckdriver: ['spin', 'barspin'], doublewhip: ['tailwhip'], doublebar: ['barspin'],
  bartonohander: ['barspin', 'nohander'], spinsuperman: ['spin', 'superman'], manualdrop: ['nosemanual'],
  double: ['backflip'], flip720: ['flipspin', 'spin720'], nohander720: ['spin720', 'nohander'],
  supermanflip: ['backflip', 'superman'], flipwhip: ['backflip', 'tailwhip'], flipspinnohander: ['flipspin', 'flipnohander'],
};

/** One card to try next: not landed yet, every part of it landed already (the first in that order). */
export function tryNext(book = {}) {
  const id = Object.keys(PARTS).find((c) => !book[c] && PARTS[c].every((p) => book[p]));
  return id ? TRICK[id] : null;
}

const BY_COMBO = Object.fromEntries(TRICKS.filter((t) => t.combo).map((t) => [t.combo, t]));

/** The trick of the day (double points): one of the common and uncommon combos, the same for everyone. */
export function trickOfDay(day) {
  const pool = TRICKS.filter((t) => t.combo && (t.rarity === 'common' || t.rarity === 'uncommon'));
  const r = rng(hash(`trick:${day}`)); r();
  return pool[Math.floor(r() * pool.length)].id;
}

/** The combo key of a landing: flips-spins-grab, plus -whips-barspins when it has either. */
export const comboKey = (flips, spins, grab, whips = 0, bars = 0) => (whips || bars ? `${flips}-${spins}-${grab}-${whips}-${bars}` : `${flips}-${spins}-${grab}`);

/**
 * Which combo cards a landing earns: the exact combo if there's a card for it, or each part.
 * A flip, a spin, a whip and a barspin all in one jump is the secret Kitchen sink as well.
 */
export function comboCards(flips, spins, grab, whips = 0, bars = 0) {
  const sink = flips && spins && whips && bars ? ['kitchensink'] : [];
  const exact = BY_COMBO[comboKey(flips, spins, grab, whips, bars)];
  if (exact) return [exact.id, ...sink];
  const out = [];
  if (flips) out.push((BY_COMBO[`${Math.min(flips, 3)}-0-0`] || TRICK.backflip).id);
  if (spins) out.push((BY_COMBO[`0-${Math.min(spins, 3)}-0`] || TRICK.spin).id);
  if (whips) out.push(whips >= 2 ? 'doublewhip' : 'tailwhip');
  if (bars) out.push(bars >= 2 ? 'doublebar' : 'barspin');
  if (grab) out.push(grab === 2 ? 'superman' : 'nohander');
  return [...out, ...sink];
}

/** The name of what was landed, like "Double backflip + 360 + tailwhip". */
export function trickName(flips, spins, grab, whips = 0, bars = 0) {
  const parts = [];
  if (flips) parts.push(flips === 1 ? 'Backflip' : flips === 2 ? 'Double backflip' : flips === 3 ? 'Triple backflip' : `${flips}x backflip`);
  if (spins) parts.push(String(spins * 360));
  if (whips) parts.push(whips === 1 ? 'tailwhip' : whips === 2 ? 'double whip' : `${whips}x whip`);
  if (bars) parts.push(bars === 1 ? 'barspin' : bars === 2 ? 'double barspin' : `${bars}x barspin`);
  if (grab) parts.push(grab === 2 ? 'Superman' : 'no-hander');
  if (!parts.length) return 'Bunny hop';
  const name = parts.join(' + ');
  return name[0].toUpperCase() + name.slice(1);
}

/**
 * Keeps a landed card in the kid's trick book (kid.trickBook = { id: { n, h, d, perfect, map, date } }).
 * Returns { book (a new object), res: 'first' | 'record' | null } (record: higher or farther than before).
 */
export function recordTrick(book = {}, { id, height = 0, dist = 0, grade, map, date }) {
  if (!TRICK[id]) return { book, res: null };
  const old = book[id];
  const perfect = grade === 'perfect' ? 1 : 0;
  if (!old) return { book: { ...book, [id]: { n: 1, h: height, d: dist, perfect, map, date } }, res: 'first' };
  const rec = height > (old.h || 0) + 0.05 || dist > (old.d || 0) + 0.05;
  const next = { ...old, n: (old.n || 0) + 1, perfect: (old.perfect || 0) + perfect, h: Math.max(old.h || 0, height), d: Math.max(old.d || 0, dist) };
  return { book: { ...book, [id]: next }, res: rec ? 'record' : null };
}

/** How high or far that is, next to something real (meters). */
export const HEIGHTS = [[1, 'a big dog'], [2, 'a door'], [3, 'a basketball hoop'], [4.5, 'a giraffe'], [6, 'a two-story house'], [10, 'a telephone pole'], [15, 'a five-story building']];
export const LENGTHS = [[4, 'a car'], [8, 'a dinosaur'], [12, 'a school bus'], [25, 'a blue whale'], [30, 'a basketball court'], [50, 'a swimming pool']];
export function likeA(m, list) {
  let best = list[0][1];
  for (const [v, what] of list) if (m >= v * 0.9) best = what;
  return best;
}

// ---------- each map's twist ----------
/**
 * What each map does differently. Kicker ramps everywhere, plus:
 * meadow logs to hop; castle a drawbridge that rises (steeper the later you get there);
 * sunset dunes (smooth humps: pedal down, let go up, to pump faster); ocean a traveling wave
 * to pop off when it curls (and floatier water); volcano geysers that lift you in mid-air;
 * rainforest mud puddles to land in; fjord no braking and a giant glacier lip to finish;
 * west red rock ramps over gorges (miss the jump and you roll over the old train trestle);
 * Zion slickrock fins over the Narrows, a deep slot with a river in it (clear it and the canyon
 * cheers back; miss and you roll over a natural stone bridge);
 * the Keys coral pink ramps over gaps in the old Seven Mile Bridge (miss and you roll over a plank
 * pier, dolphins leaping under it); Buccaneer Bay planks laid over a barrel that tip as you leave them,
 * and a ship's sail to fly through (it keeps a hole the shape of the buddy); space low gravity; rainbow a loop; galaxy star rings in the air.
 */
export const TWISTS = {
  'bg-meadow': { feature: 'log', say: 'Let go of the left thumb to hop the logs!' },
  'bg-castle': { feature: 'drawbridge', say: 'The drawbridge rises: later is steeper!' },
  'bg-sunset': { feature: 'dune', say: 'Pedal down the dunes, let go going up!' },
  'bg-ocean': { feature: 'wave', say: 'Pop off the wave when it curls!' },
  'bg-volcano': { feature: 'vent', say: 'Fly over a geyser when it blows!' },
  'bg-rainforest': { feature: 'puddle', say: 'Land in the mud puddles!' },
  'bg-fjord': { feature: 'glacier', say: 'Fast ice, and a giant glacier jump at the end!' },
  'bg-west': { feature: 'gorge', say: 'Jump the gorges off the red rock ramps!' },
  'bg-zion': { feature: 'narrows', say: 'Leap the Narrows off the slickrock! The canyon shouts back.' },
  'bg-keys': { feature: 'bridgegap', say: 'Jump the gaps in the old bridge off the pink ramps!' },
  'bg-pirate': { feature: 'seesaw', say: 'Hit the tipping plank and fly through the sail!' },
  'bg-space': { feature: 'moon', say: 'Low gravity: big floaty air!' },
  'bg-rainbow': { feature: 'loop', say: 'Pedal fast for the loop!' },
  'bg-galaxy': { feature: 'ring', say: 'Fly through the star rings!' },
};

const INK = '#1b1430';
const TAU = Math.PI * 2;
const DEG = 180 / Math.PI;
/** An angle in degrees folded into -180..180. */
export const fold = (a) => { let d = ((a + 180) % 360 + 360) % 360 - 180; if (d === -180) d = 180; return d; };
/** A circle plotted in whole pixels (canvas strokes look smooth next to pixel art). */
function pixelRing(ctx, cx, cy, rx, ry, col, thick = 1) {
  ctx.fillStyle = col;
  const n = Math.max(12, Math.round((rx + ry) * 4));
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * TAU;
    for (let t = 0; t < thick; t += 1) ctx.fillRect(Math.round(cx + Math.cos(a) * (rx + t)), Math.round(cy + Math.sin(a) * (ry + t)), 1, 1);
  }
}

/** The landing grade for a bike this many degrees off the ground's angle. */
export function landGrade(diff) {
  const d = Math.abs(diff);
  return d <= LAND.perfect ? 'perfect' : d <= LAND.good ? 'good' : d <= LAND.sketchy ? 'sketchy' : 'crash';
}
/** The pop for a release this many seconds from the lip (either side). */
export function popGrade(dt) {
  const d = Math.abs(dt);
  return d <= POP_WIN.perfect ? 'perfect' : d <= POP_WIN.good ? 'good' : 'hop';
}

// ---------- the bike picture ----------
const FRAME = [
  { frame: '#e03131', dark: '#a61e1e', tire: '#343a40', rim: '#ced4da', seat: '#212529' }, // regular: red
  { frame: '#1c7ed6', dark: '#1259a3', tire: '#212529', rim: '#e9ecef', seat: '#212529', pegs: '#dee2e6' }, // good: blue BMX, chrome pegs
  { frame: '#fcc419', dark: '#e67700', tire: '#212529', rim: '#fff3bf', seat: '#7048e8', pegs: '#fff3bf' }, // super: gold
];
/** A 26 x 16 side view of a bike facing right, as a canvas. Each tier reads at a glance: red, blue with chrome pegs, gold with shiny rims. */
export function bikePic(tier = 1) {
  const c = canvas(26, 16);
  const x = c.getContext('2d');
  const t = clamp(tier, 1, 3);
  const k = FRAME[t - 1];
  const px = (i, j, col) => { x.fillStyle = col; x.fillRect(i, j, 1, 1); };
  const line = (x0, y0, x1, y1, col, thick = 1) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let s = 0; s <= n; s += 1) {
      const xx = Math.round(x0 + ((x1 - x0) * s) / n); const yy = Math.round(y0 + ((y1 - y0) * s) / n);
      px(xx, yy, col); if (thick > 1) px(xx, yy + 1, col);
    }
  };
  const side = ['#343a40', '#4dabf7', '#fcc419'][t - 1]; // a colored ring on the tyre
  const wheel = (cx, cy) => {
    for (let j = -6; j <= 6; j += 1) for (let i = -6; i <= 6; i += 1) {
      const d = Math.hypot(i, j);
      if (d <= 5.6 && d > 5.0) px(cx + i, cy + j, INK);
      else if (d <= 5.0 && d > 4.3) px(cx + i, cy + j, k.tire);
      else if (d <= 4.3 && d > 3.6) px(cx + i, cy + j, t > 1 ? side : k.rim);
      else if (d <= 3.6 && (i === 0 || j === 0 || i === j || i === -j)) px(cx + i, cy + j, t === 3 ? '#fff3bf' : '#adb5bd');
    }
    px(cx, cy, k.dark);
    if (t === 3) { px(cx - 2, cy - 3, '#ffffff'); px(cx + 3, cy + 1, '#ffffff'); }
  };
  wheel(6, 10); wheel(20, 10);
  // frame: 2 px tubes so the color shows past the buddy
  line(6, 9, 12, 10, k.frame, 2); line(12, 10, 10, 4, k.frame); line(11, 10, 9, 4, k.frame); line(10, 4, 17, 4, k.frame, 2); line(12, 10, 17, 4, k.frame, 2);
  line(6, 10, 10, 4, k.dark); line(17, 4, 20, 10, k.dark); line(18, 4, 21, 10, k.dark); line(17, 4, 16, 1, k.dark);
  line(14, 1, 19, 1, INK); line(14, 0, 14, 1, INK); // the bars
  line(7, 3, 11, 3, k.seat); line(8, 2, 10, 2, k.seat); // the seat
  px(12, 11, INK); px(13, 12, INK); px(14, 12, INK); px(11, 10, INK); // crank and pedals
  if (k.pegs) { x.fillStyle = k.pegs; x.fillRect(2, 10, 3, 2); x.fillRect(22, 10, 3, 2); x.fillStyle = INK; x.fillRect(2, 12, 3, 1); x.fillRect(22, 12, 3, 1); }
  if (t === 3) { px(13, 4, '#ffffff'); px(14, 7, '#ffffff'); } // a shine
  return c;
}

// ---------- a rider: one buddy on one bike ----------
export class Rider {
  constructor(game, buddy, name, tier, seed) {
    this.game = game; this.name = name;
    this.bike = BIKES[clamp(tier || 1, 1, 3) - 1];
    this.rig = buildRig({ ...buddy, outfit: { ...(buddy?.outfit || {}), sport: undefined, hand: undefined, music: undefined } }, { background: false });
    this.brain = new Brain(seed); this.brain.set(HAPPY); this.brain.settle();
    this.buddyPic = canvas(24, 24); this.frame = -1; this.poseT = 0;
    this.bikePic = bikePic(this.bike.tier);
    this.sprite = canvas(36, 36);
    this.x = 0; this.y = 0; this.v = 70; this.vx = 0; this.vy = 0;
    this.angle = 0; // degrees, nose up is negative
    this.state = 'ground'; // ground | air | grind | loop | crash
    this.air = null; this.squash = 0; this.crashT = 0; this.wheelieT = 0;
    this.trail = [];
  }

  /** The buddy's pose, 12 times a second, with its arms and legs fit to what the rider's doing. */
  paint(t) {
    const frame = Math.floor(t * 12);
    if (frame === this.frame) return;
    const dt = this.frame < 0 ? 1 / 12 : t - this.poseT;
    this.frame = frame; this.poseT = t;
    const pose = this.brain.pose(t, dt, {});
    const a = this.air;
    const grab = a && a.grabT > GRAB_MIN;
    if (this.state === 'crash') {
      pose.armL = { rot: pose.armL.rot + Math.sin(t * 20) * 70 }; pose.armR = { rot: pose.armR.rot - Math.sin(t * 20) * 70 };
    } else if (grab) {
      pose.armL = { rot: pose.armL.rot - 150 }; pose.armR = { rot: pose.armR.rot + 150 }; // hands up!
    } else {
      pose.armL = { rot: pose.armL.rot - 60 }; pose.armR = { rot: pose.armR.rot - 60 }; // reach for the bars
      if (this.state === 'ground' && this.pedal) {
        const s = Math.sin(t * 14);
        pose.footL = { dy: -Math.round(Math.max(0, s) * 2), dx: 0 };
        pose.footR = { dy: -Math.round(Math.max(0, -s) * 2), dx: 0 };
      }
    }
    const buf = render(this.rig, pose, frame);
    const x = this.buddyPic.getContext('2d');
    const img = x.createImageData(24, 24);
    for (let i = 0; i < buf.length; i += 1) {
      const c = buf[i];
      if (!c) continue;
      img.data[i * 4] = parseInt(c.slice(1, 3), 16); img.data[i * 4 + 1] = parseInt(c.slice(3, 5), 16); img.data[i * 4 + 2] = parseInt(c.slice(5, 7), 16); img.data[i * 4 + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    // the rider: the bike along the bottom, the buddy on the seat
    const s = this.sprite.getContext('2d');
    s.clearRect(0, 0, 36, 36);
    const superman = a && a.grabT > SUPERMAN;
    // a tailwhip: the frame swings round the front wheel (squeezed side on, then mirrored)
    const whip = a && (a.whipsQueued || 0) > (a.whip || 0) ? (a.whip || 0) % 1 : 0;
    if (whip) {
      const sx = Math.cos(whip * Math.PI * 2);
      s.save(); s.translate(18, 0); s.scale(Math.abs(sx) < 0.2 ? 0.2 * Math.sign(sx || 1) : sx, 1); s.drawImage(this.bikePic, -13, 20); s.restore();
      s.fillStyle = '#ffffff'; for (const dx of [-14, 13]) s.fillRect(18 + dx, 27 + Math.round(Math.sin(whip * Math.PI * 2) * 2) * Math.sign(dx), 2, 1);
    } else s.drawImage(this.bikePic, 5, 20);
    if (superman) {
      // stretched out behind the bars, like flying
      s.save(); s.translate(19, 22); s.rotate(-1.25); s.drawImage(this.buddyPic, -12, -21); s.restore();
    } else {
      s.drawImage(this.buddyPic, 3, grab ? 0 : 4);
    }
    // the bars over the hands (a barspin turns them: narrow side on, with a white flick)
    const bar = a && (a.barsQueued || 0) > (a.bar || 0) ? (a.bar || 0) % 1 : 0;
    if (bar) {
      const w = Math.max(1, Math.round(6 * Math.abs(Math.cos(bar * Math.PI * 2))));
      s.fillStyle = INK; s.fillRect(22 - Math.floor(w / 2), 21, w, 1);
      s.fillStyle = '#ffffff'; s.fillRect(bar < 0.5 ? 25 : 18, 18, 1, 3); s.fillRect(bar < 0.5 ? 23 : 18, 17, 3, 1);
    } else if (!grab) { s.fillStyle = INK; s.fillRect(19, 21, 6, 1); }
  }
}

// ---------- the game ----------
export class Bike {
  /**
   * opts: { W, H, kid, visitor: { buddy, name, gear }, best, seed, map: Places background id,
   *   day: date string, season, onTrick({ id, height, dist, grade, map }): the kid landed a
   *   trick card; answers 'first' (new in the trick book), 'record' (higher or farther) or null,
   *   book: { id: true } the cards the kid already has (shown as NEW otherwise) }
   */
  constructor(opts) {
    this.kind = 'tricks';
    this.multi = true; this.holdAnywhere = true;
    this.Z = 2;
    this.W = opts.W; this.H = opts.H;
    this.fieldW = this.W; this.fieldH = this.H;
    this.seed = opts.seed || 1;
    this.r = rng(this.seed);
    this.map = opts.map || 'bg-meadow';
    this.day = opts.day || 'today';
    this.season = opts.season || 'summer';
    this.hill = hillFor(this.map, this.season, 'bike');
    this.twist = TWISTS[this.hill.id] || TWISTS['bg-meadow'];
    this.snow = opts.snow || snowOfDay(this.day);
    this.snowName = snowWords(this.snow, this.hill.surface);
    this.trickDay = trickOfDay(this.day);
    this.grav = this.hill.gravity * (this.hill.id === 'bg-ocean' ? 1 : 1);
    this.speedK = (SURFACES[this.hill.surface]?.friction || 1) * (SNOW_KINDS[this.snow]?.speed || 1);
    this.onTrick = opts.onTrick || null;
    this.book = { ...(opts.book || {}) };
    this.best = opts.best || 0;
    this.t = 0; this.pops = []; this.left = GAME_SECONDS; this.echoes = null;
    this.points = { kid: 0, vis: 0 }; this.visK = 0.85;
    this.chain = 0; this.newBest = false; this.locked = false;
    this.phase = 'ready';
    this.fingers = new Map(); // pointer id -> 'L' | 'R'
    this.kidTier = clamp(opts.kid.gear?.bike || 1, 1, 3);
    this.visTier = clamp(opts.visitor.gear?.bike || 1, 1, 3);
    this.kid = new Rider(this, opts.kid.buddy, opts.kid.name, this.kidTier, 11);
    this.vis = new Rider(this, opts.visitor.buddy, opts.visitor.name, this.visTier, 23);
    this.vis.ai = true;
    // the lucky thing this run: a golden ramp (likelier with a better bike; always on a fresh one), or a tailwind
    const luck = this.r();
    this.event = opts.event || (opts.newBike || luck < BIKES[this.kidTier - 1].gold ? 'golden' : luck < 0.5 ? 'tailwind' : null);
    this.buildTrack();
    this.kid.x = 40; this.vis.x = 14;
    for (const p of [this.kid, this.vis]) { p.y = this.ground(p.x); p.angle = Math.atan(this.slope(p.x)) * DEG; }
    this.camX = this.kid.x - this.W * 0.32; this.camY = this.kid.y - this.H * 0.62;
    this.shake = 0; this.stop = 0; this.dust = []; this.sparks = [];
    this.got = []; // cards landed this run, in order: { id, first, record }
    this.landed = 0; this.crashes = 0; this.bestAir = { h: 0, d: 0 };
    this.sound = null; this.buzz = null;
  }

  get score() { return this.points.kid; }

  // ---------- the hill ----------
  buildTrack() {
    const r = rng(hash(`bike:${this.seed}:${this.map}`));
    const dunes = this.twist.feature === 'dune';
    this.base = makeGround(this.seed, { ramps: 0, drop: dunes ? 0.08 : 0.11, bump: dunes ? 3 : 6, length: 30000 });
    this.features = []; this.kickers = [];
    const f = this.twist.feature;
    let x = 230;
    let n = 0;
    const goldAt = this.event === 'golden' ? 3 + Math.floor(r() * 6) : -1;
    while (x < 26000) {
      n += 1;
      const gold = n === goldAt;
      let k;
      if (f === 'dune' && !gold && n % 3 !== 0) {
        k = { kind: 'dune', x, w: 90 + Math.round(r() * 30), h: 16 + Math.round(r() * 6) };
        k.lip = k.x + k.w / 2;
      } else {
        k = { kind: gold ? 'gold' : f === 'drawbridge' && n % 2 === 0 ? 'drawbridge' : f === 'wave' && n % 2 === 0 ? 'wave' : f === 'glacier' && n % 4 === 0 ? 'glacier' : f === 'gorge' && n % 3 === 0 ? 'mesa' : f === 'narrows' && n % 3 === 0 ? 'fin' : f === 'bridgegap' && n % 3 === 0 ? 'span' : f === 'seesaw' && n % 3 === 0 ? 'seesaw' : 'kicker', x, w: 34 + Math.round(r() * 10), h: 13 + Math.round(r() * 5) };
        if (k.kind === 'gold') { k.w = 60; k.h = 30; }
        if (k.kind === 'glacier' || k.kind === 'mesa' || k.kind === 'fin' || k.kind === 'span') { k.w = 56; k.h = 26; }
        if (k.kind === 'seesaw') { k.w = 60; k.h = 24; }
        k.lip = k.x + k.w;
      }
      // the west: a gorge past each red rock ramp, with the old train trestle across it
      // (the Keys: a gap in the old bridge past each pink ramp, a plank pier across it, the sea below)
      if (k.kind === 'mesa' || k.kind === 'span') { k.gorge = { kind: 'gorge', x: k.lip + 6, w: GORGE_W, sea: k.kind === 'span' }; this.features.push(k.gorge); }
      // Zion: the Narrows past each slickrock fin, with a natural stone bridge across them
      if (k.kind === 'fin') { k.gorge = { kind: 'narrows', x: k.lip + 6, w: NARROWS_W }; this.features.push(k.gorge); }
      // Buccaneer Bay: a ship's sail past each tipping plank, right where a good pop flies
      if (k.kind === 'seesaw') { k.sail = { kind: 'sail', x: k.lip + 22, w: SAIL.w, look: (n / 3) % SAIL.looks, holes: [] }; this.features.push(k.sail); }
      k.n = n;
      this.kickers.push(k);
      this.features.push(k);
      // something past the lip, in the landing zone
      const after = k.lip + 60 + Math.round(r() * 40);
      if (f === 'log' && r() < 0.7) this.features.push({ kind: 'log', x: k.lip + 26 + Math.round(r() * 20), w: 12, h: 5 });
      if (f === 'vent' && r() < 0.8) this.features.push({ kind: 'vent', x: k.lip + 28 + Math.round(r() * 16), w: 14, period: 2.4 + r(), at: r() * 3 });
      if (f === 'puddle' && r() < 0.8) this.features.push({ kind: 'puddle', x: after - 10, w: 40 });
      if (f === 'ring' && r() < 0.8) this.features.push({ kind: 'ring', x: k.lip + 40 + Math.round(r() * 30), up: 30 + Math.round(r() * 26), r: 7, got: false });
      if (this.kidTier >= 2 && f !== 'dune' && !k.gorge && !k.sail && r() < 0.3) this.features.push({ kind: 'rail', x: after + 4, w: 70, h: 10 });
      let gap = 300 + Math.round(r() * 120);
      if (f === 'loop' && n % 3 === 1) { this.features.push({ kind: 'loop', x: k.lip + 290, r: 24 }); gap += 160; }
      if (f === 'log' && r() < 0.5) this.features.push({ kind: 'log', x: k.lip + gap - 90, w: 12, h: 5 });
      x = k.lip + gap;
    }
    this.features.sort((a, b) => a.x - b.x);
  }

  /** The height of a feature's ramp at x (0 off it). */
  rampAt(k, x) {
    if (x < k.x || x > k.x + k.w) return 0;
    const u = (x - k.x) / k.w;
    if (k.kind === 'dune') return k.h * (1 - Math.cos(u * TAU)) / 2;
    if (k.kind === 'seesaw') return k.h * (u < 0.2 ? u * u * 2.5 : u - 0.1) / 0.9; // (a straight plank, its foot worn round)
    return this.rampH(k) * u * u;
  }

  /** How tall a ramp is right now (the drawbridge rises, the wave swells and curls). */
  rampH(k) {
    if (k.kind === 'drawbridge') return k.h * (0.7 + 0.6 * ((this.t * 0.35 + k.n * 0.37) % 1));
    if (k.kind === 'wave') return k.h * (0.55 + 0.6 * (0.5 + 0.5 * Math.sin(this.t * 2 + k.n)));
    return k.h;
  }

  /** The ground's height at x (bigger is lower). */
  ground(x) {
    let y = this.base.at(x);
    for (const k of this.near(x)) if (k.lip !== undefined || k.kind === 'log') y -= k.kind === 'log' ? 0 : this.rampAt(k, x);
    return y;
  }

  slope(x) { return (this.ground(x + 1) - this.ground(x - 1)) / 2; }

  /** The features around x. */
  near(x) {
    const out = [];
    for (const k of this.features) { if (k.x > x + 2) break; if (x <= k.x + (k.w || 60) + 2) out.push(k); }
    return out;
  }

  /** The next ramp at or past x. */
  nextKicker(x) { return this.kickers.find((k) => k.lip >= x - 2) || null; }

  rail(x) { return this.features.find((k) => k.kind === 'rail' && x >= k.x && x <= k.x + k.w) || null; }
  railY(k, x) { return this.base.at(x) - k.h; }

  // ---------- input ----------
  get L() { for (const v of this.fingers.values()) if (v === 'L') return true; return false; }
  get R() { for (const v of this.fingers.values()) if (v === 'R') return true; return false; }

  /** A finger down at field x, y (playground.js sends every finger). */
  down(id, x) {
    if (this.phase === 'ready') { if (!this.locked) this.start(); return; }
    if (this.phase === 'over') { if (this.t - this.overAt > 1.2) this.restart(); return; }
    if (this.boostButton(x) && this.kid.state === 'air') { this.boost(this.kid); return; }
    const side = x < this.W / 2 ? 'L' : 'R';
    this.fingers.set(id, side);
    const k = this.kid;
    const a = k.state === 'air' ? k.air : null;
    if (side === 'R') {
      k.rDown = this.t;
      if (!a) return;
      // the left thumb went down a moment ago: both together, not a flip
      if (this.t - (k.lDown ?? -9) < TOGETHER && a.flipping && !a.pair) { this.together(k); return; }
      this.spin(k);
      a.spinAt = this.t;
    } else {
      k.lDown = this.t;
      if (!a) return;
      // the right thumb went down a moment ago: take back its spin, both together
      if (this.t - (a.spinAt ?? -9) < TOGETHER && !a.pair) { this.together(k); return; }
      if (a.grabMode || a.pair) return;
      // a left press starts the flip at once; let go quickly and it was a tailwhip instead
      a.flipFrom = a.flip; a.flipTo0 = a.flipTo; a.whipOk = a.t >= WHIP_IGNORE;
      a.flipping = true; a.flipTo = undefined;
    }
  }

  /**
   * Both thumbs pressed together in the air. What it is waits for the thumbs: both let go
   * quickly (within PAIR_UP) is a barspin, both still down then is a no-hander (held long, a
   * Superman), and only the right one let go (the left still held) was a flip and a spin.
   * Until then the flip or spin it began as is taken back.
   */
  together(k) {
    const a = k.air;
    const spun = a.spinAt !== undefined && this.t - a.spinAt < TOGETHER && a.spinsQueued >= 1;
    if (spun) { a.spinsQueued -= 1; a.spin = Math.min(a.spin, a.spinsQueued); }
    if (a.flipping) { a.flip = a.flipFrom ?? 0; a.flipTo = a.flipTo0; a.flipping = false; }
    a.spinAt = undefined;
    a.pair = { at: this.t, lAt: k.lDown ?? this.t, firstUp: null };
  }

  /** A pair of thumbs still being decided (see together): settle it once the time is up. */
  settlePair(k) {
    const a = k.air; const p = a?.pair;
    if (!p || p.grab) return;
    const age = this.t - p.at;
    // one thumb let go a while ago, the other is still down: it was not a tap of both
    if (p.firstUp && this.t - p.firstUp.t > PAIR_GAP) {
      a.pair = null;
      a.whipOk = false;
      if (p.firstUp.side === 'R') { a.flipping = true; a.flipFrom = a.flip; a.flip += k.bike.flip * (this.t - p.lAt); this.spin(k); }
      else this.spin(k);
      return;
    }
    // both still down: a no-hander, counted from when they went down
    if (this.L && this.R && age >= PAIR_UP) { p.grab = true; a.grabMode = true; a.grabT = age; a.grabMax = Math.max(a.grabMax, age); }
  }

  up(id) {
    const side = this.fingers.get(id);
    if (!side) return;
    this.fingers.delete(id);
    const k = this.kid;
    const a = k.air;
    if (a?.pair && !a.pair.grab) {
      const p = a.pair;
      if (!this.L && !this.R) {
        // both up: quick enough and close enough together is a tap of both, a barspin
        a.pair = null;
        if (this.t - p.at <= PAIR_UP + PAIR_GAP && (!p.firstUp || this.t - p.firstUp.t <= PAIR_GAP)) this.barspin(k);
        else this.spin(k);
        return;
      }
      if (!p.firstUp && (side === 'L' ? !this.L : !this.R)) p.firstUp = { side, t: this.t };
      return;
    }
    if (side === 'L' && !this.L) this.releaseLeft(k);
    // letting go of either thumb ends a no-hander
    if (k.air && (!this.L || !this.R)) { k.air.grabMode = false; if (k.air.pair) k.air.pair = null; }
  }

  // one-finger fallbacks (mouse, tests): tap = down + up at once
  tap(x, y) { this.down('tap', x, y); }
  release() { this.up('tap'); }
  drag() {}

  /** Keyboard, for computers: A or Left is the left thumb, L or Right the right. */
  key(code, isDown) {
    const left = code === 'KeyA' || code === 'ArrowLeft' || code === 'KeyZ';
    const right = code === 'KeyL' || code === 'ArrowRight' || code === 'KeyM';
    if (code === 'KeyB' || code === 'ArrowUp') { if (isDown && this.kid.state === 'air') this.boost(this.kid); return; }
    if (!left && !right) return;
    const id = `key-${left ? 'L' : 'R'}`;
    if (isDown && !this.fingers.has(id)) this.down(id, left ? 1 : this.W - 1);
    if (!isDown) this.up(id);
  }

  boostButton(x) { return this.kidTier >= 3 && Math.abs(x - this.W / 2) < 16 && this.kid.state === 'air' && !this.kid.air.boosted; }

  start() {
    this.phase = 'play'; this.t0 = this.t;
    this.sound = 'bikeGo';
  }

  restart() {
    const keep = { book: this.book, best: Math.max(this.best, this.score) };
    Object.assign(this, { pops: [], echoes: null, left: GAME_SECONDS, points: { kid: 0, vis: 0 }, chain: 0, newBest: false, got: [], landed: 0, crashes: 0, bestAir: { h: 0, d: 0 }, fingers: new Map(), dust: [], sparks: [] });
    this.best = keep.best;
    this.seed += 1;
    this.event = this.r() < BIKES[this.kidTier - 1].gold ? 'golden' : this.r() < 0.4 ? 'tailwind' : null;
    this.buildTrack();
    for (const p of [this.kid, this.vis]) { p.state = 'ground'; p.air = null; p.v = 70; }
    this.kid.x = 40; this.vis.x = 14;
    for (const p of [this.kid, this.vis]) { p.y = this.ground(p.x); p.angle = 0; }
    this.camX = this.kid.x - this.W * 0.32;
    this.phase = 'ready';
  }

  // ---------- riding ----------
  releaseLeft(k) {
    if (k.state === 'air') { this.endFlip(k); if (k.air.popOpen > 0 && !k.air.popped) this.pop(k, popGrade(k.air.since)); return; }
    if (k.state !== 'ground') return;
    // a release just before the lip: the pop waits for the lip
    const kk = this.nextKicker(k.x);
    const tt = kk ? (kk.lip - k.x) / Math.max(20, k.vx || k.v) : 9;
    if (tt >= 0 && tt <= POP_WIN.good + 0.05) { k.pending = { k: kk, grade: popGrade(tt) }; return; }
    // away from the ramps, letting go is a bunny hop (over a log, say)
    if (tt > HOP_CLEAR) this.hop(k);
  }

  /** After a leap over the Narrows the canyon says it back, smaller each time. */
  echo() {
    const e = this.echoes; if (!e) return;
    const n = e.n || 0;
    if (this.t - e.at < 0.45 + n * 0.45) return;
    const x = [0.22, 0.78, 0.5][n] * this.W; const y = this.H * [0.42, 0.34, 0.26][n];
    addPop(this, n === 2 ? `…${e.word.toLowerCase().split(/[ -]/).pop()}` : n ? `…${e.word.toLowerCase()}` : `…${e.word}`, x, y, ['#ffe8c0', '#f6c49a', '#d99a7a'][n], n === 0);
    e.n = n + 1; if (e.n > 2) this.echoes = null;
  }

  /** A bunny hop on flat ground: about a meter up, enough to clear a log. */
  hop(k) {
    this.launchOff(k);
    k.vy = -HOP_V * Math.sqrt(this.grav);
    k.air.groundHop = true; k.air.offRail = false;
    if (k === this.kid) this.sound = 'bikePop';
  }

  /**
   * The left thumb lets go in the air. A quick tap was a tailwhip: the bike tips back to where
   * it was (a flip still finishing keeps finishing). Otherwise past half a flip the flip
   * finishes by itself, and short of half it eases back to the last whole flip.
   */
  endFlip(k) {
    const a = k.air;
    if (a.flipping) {
      if (a.whipOk && this.t - (k.lDown ?? -9) < WHIP_TAP) {
        a.flip = a.flipFrom ?? 0; a.flipTo = a.flipTo0;
        this.whip(k);
      } else {
        const turns = a.flip / 360;
        a.flipTo = (turns % 1 >= FLIP_FINISH ? Math.ceil(turns) : Math.floor(turns)) * 360;
      }
    }
    a.flipping = false;
  }

  whip(k) {
    k.air.whipsQueued = (k.air.whipsQueued || 0) + 1;
    if (k === this.kid) this.sound = 'bikeWhoosh';
  }

  barspin(k) {
    k.air.barsQueued = (k.air.barsQueued || 0) + 1;
    k.air.grabT = 0;
    if (k === this.kid) this.sound = 'bikeWhoosh';
  }

  pop(k, grade) {
    const a = k.air;
    a.popped = true;
    const v = POP_V[grade] * k.bike.pop * (this.snow === 'slushy' ? 0.95 : 1);
    k.vy -= v * (a.k?.kind === 'gold' ? 1.25 : a.k?.kind === 'glacier' || a.k?.kind === 'mesa' || a.k?.kind === 'fin' || a.k?.kind === 'span' || a.k?.kind === 'seesaw' ? 1.1 : 1);
    a.pop = grade;
    if (k === this.kid) {
      const word = grade === 'perfect' ? 'Perfect pop!' : grade === 'good' ? 'Good pop' : 'Hop';
      addPop(this, word, k.x - this.camX, k.y - this.camY - 30, grade === 'perfect' ? '#b2f2bb' : grade === 'good' ? '#ffe066' : '#e9ecef');
      this.sound = grade === 'perfect' ? 'bikePopBig' : 'bikePop';
      if (grade === 'perfect') this.buzz = 15;
    }
  }

  boost(k) {
    if (k.bike.tier < 3 || k.state !== 'air' || k.air.boosted) return;
    k.air.boosted = true;
    k.vy = Math.min(k.vy, 0) - 70;
    for (let i = 0; i < 10; i += 1) this.sparks.push({ x: k.x, y: k.y, vx: (this.r() - 0.5) * 60, vy: 20 + this.r() * 40, life: 0.5 });
    if (k === this.kid) { this.sound = 'bikeBoost'; addPop(this, 'Boost!', k.x - this.camX, k.y - this.camY - 34, '#ffd43b'); }
  }

  spin(k) {
    const a = k.air;
    if (!a) return;
    a.spinsQueued += 1;
    if (k === this.kid) this.sound = 'bikeWhoosh';
  }

  launch(k, kk) {
    k.state = 'air';
    // leave along the ramp's lip (or the ground just before where it dropped away)
    const onRamp = kk && kk.lip !== undefined && Math.abs(kk.lip - k.x) < 10 && kk.kind !== 'dune';
    // a dune throws you from its top, a little upward (it was rising just before)
    const s = onRamp ? (-2 * this.rampH(kk)) / kk.w + this.base.slope(kk.lip) : kk?.kind === 'dune' && Math.abs(kk.lip - k.x) < 10 ? this.slope(kk.lip - kk.w * 0.12) : this.slope(k.x - 3);
    const ang = Math.atan(s);
    if (onRamp && kk.kind === 'seesaw') { kk.tipAt = this.t; if (k === this.kid) this.sound = 'bikeLand'; } // the far end slams down behind you
    k.vx = Math.cos(ang) * k.v; k.vy = Math.sin(ang) * k.v * 0.6;
    k.angle = ang * DEG;
    k.air = { ang0: k.angle, k: kk, t: 0, since: 0, x0: k.x, y0: k.y, top: k.y, flip: 0, flipping: false, spin: 0, spinsQueued: 0, grabT: 0, grabMax: 0, grabMode: false, popOpen: 0.2, popped: false, overLog: false, vent: false, rings: 0, puddle: false, boosted: false, flipBeforeGrab: false };
    // a right press just before the lip: the spin starts now
    if (k === this.kid && this.t - (k.rDown ?? -9) < SPIN_EARLY) {
      k.rDown0 = k.rDown; k.rDown = -9;
      if (this.L && this.R && Math.abs(k.rDown0 - (k.lDown ?? -9)) < TOGETHER) k.air.pair = { at: Math.min(k.rDown0, k.lDown), lAt: this.t, firstUp: null };
      else { this.spin(k); k.air.spinAt = this.t; }
    }
    // a nose manual ridden off the lip, still on the front wheel
    if (k === this.kid && k.manualT >= 1 && this.R && !this.L) k.air.manualDrop = true;
    // the right thumb still resting on the glass can't press to spin: say so, once a ride
    else if (k === this.kid && this.R && !this.L && !k.air.pair && this.t - (k.rDown ?? this.t) > 0.6 && !this.toldLift) {
      this.toldLift = true;
      addPop(this, 'Lift your right thumb to spin!', k.x - this.camX, k.y - this.camY - 30, '#ffc9c9');
    }
    if (k.pending && kk && k.pending.k === kk) this.pop(k, k.pending.grade);
    else if (kk && Math.abs(kk.lip - k.x) < 8 && k === this.kid && this.L) k.air.popOpen = 0.2; // still holding: a late release still pops
    else if (!kk || Math.abs(kk.lip - k.x) > 8) k.air.popOpen = 0;
    k.air.fromLip = Boolean(kk && Math.abs(kk.lip - k.x) < 10);
    k.pending = null;
    if (k.ai) this.aiAir(k, kk);
  }

  stepRider(k, dt) {
    if (k.state === 'crash') {
      k.crashT -= dt; k.angle += 720 * dt; k.x += k.v * 0.4 * dt; k.y = Math.min(k.y + 60 * dt, this.ground(k.x));
      if (k.crashT <= 0) { k.state = 'ground'; k.v = 55; k.angle = Math.atan(this.slope(k.x)) * DEG; k.y = this.ground(k.x); }
      return;
    }
    if (k.state === 'loop') {
      const L = k.loop;
      L.phi += (k.v / L.f.r) * dt;
      if (L.phi >= TAU) { k.state = 'ground'; k.x = L.f.x + 1; k.y = this.ground(k.x); this.loopDone(k); return; }
      const cy = L.y0 - L.f.r;
      k.x = L.f.x + Math.sin(L.phi) * L.f.r; k.y = cy + Math.cos(L.phi) * L.f.r;
      k.angle = -L.phi * DEG;
      return;
    }
    if (k.state === 'grind') {
      const g = k.grind;
      k.x += k.v * dt; g.t += dt;
      if (k.x > g.f.x + g.f.w) { this.grindDone(k, true); this.launchOff(k); return; }
      k.y = this.railY(g.f, k.x); k.angle = Math.atan(this.base.slope(k.x)) * DEG;
      if (k === this.kid && Math.floor(g.t * 4) !== Math.floor((g.t - dt) * 4)) { this.points.kid += 5; this.sparks.push({ x: k.x - 6, y: k.y, vx: -30, vy: -10, life: 0.3 }); }
      return;
    }
    if (k.state === 'ground') this.stepGround(k, dt);
    else this.stepAir(k, dt);
  }

  stepGround(k, dt) {
    const s = this.slope(k.x);
    const cos = 1 / Math.sqrt(1 + s * s);
    const top = k.bike.top * this.speedK * (this.event === 'tailwind' && this.t - this.t0 < 30 ? 1.2 : 1);
    const pedal = k.ai ? k.aiPedal : this.L && !this.R;
    k.pedal = pedal;
    const wheelie = !k.ai && this.L && this.R;
    // the right thumb alone: riding on the front wheel (not right at a ramp, where it's a spin)
    const nearLip = (() => { const kk = this.nextKicker(k.x); return kk && (kk.lip - k.x) / Math.max(20, k.vx || k.v) < SPIN_EARLY; })();
    const manual = !k.ai && this.R && !this.L && (!nearLip || k.manualT >= 1);
    // gravity along the slope, pedaling, and a little drag; the fjord's ice never slows you
    let acc = G * this.grav * s * cos * 0.7 + (pedal ? 80 : 0) - k.v * (this.hill.id === 'bg-fjord' ? 0.05 : 0.22);
    if (this.twist.feature === 'dune') acc += pedal && s > 0 ? 60 : !pedal && s < 0 ? 20 : pedal && s < 0 ? -40 : 0; // pump: pedal down, glide up
    k.v = clamp(k.v + acc * dt, 38, top * 1.3);
    k.vx = k.v * cos;
    const nx = k.x + k.vx * dt;
    // logs: bump into one on the ground and you wobble and slow down
    for (const f of this.near(nx)) {
      if (f.kind === 'log' && !f.hit && nx >= f.x && k.x < f.x) {
        f.hit = k === this.kid; k.v *= 0.6;
        if (k === this.kid) { addPop(this, 'Bonk! Let go to hop logs!', k.x - this.camX, k.y - this.camY - 30, '#ffa8a8'); this.sound = 'bikeBonk'; }
      }
      if (f.kind === 'loop' && k.x < f.x && nx >= f.x) {
        if (k.v >= 92 || k.ai) { k.state = 'loop'; k.loop = { f, phi: 0, y0: this.ground(f.x) }; return; }
        if (k === this.kid && !f.told) { f.told = true; addPop(this, 'Pedal faster for the loop!', k.x - this.camX, k.y - this.camY - 30, '#ffc9e9'); }
      }
    }
    // leave the ground where it drops away faster than the bike falls (the lip of a ramp, a dune's top)
    const gy = this.ground(nx);
    const fall = k.y + s * (nx - k.x) + 0.5 * G * this.grav * dt * dt * 3;
    k.x = nx;
    // a ramp's lip always sends you flying; elsewhere only a real drop does (not every little roll)
    const lip = this.nextKicker(k.x - 10);
    const atLip = lip && Math.abs(lip.lip - k.x) < 6;
    // or where the ground curves away faster than gravity can hold the bike to it (a dune's top)
    const dune = lip && lip.kind === 'dune' && k.x - k.vx * dt < lip.lip && k.x >= lip.lip;
    if ((atLip && gy > fall + 1.2) || dune) { this.launch(k, lip); return; }
    k.y = gy;
    const want = Math.atan(this.slope(k.x)) * DEG + (wheelie ? -20 : manual ? 14 : 0);
    k.angle += (want - k.angle) * Math.min(1, dt * 14);
    if (wheelie) {
      k.wheelieT += dt;
      if (Math.floor(k.wheelieT * 2) !== Math.floor((k.wheelieT - dt) * 2) && k.wheelieT > 0.5) { this.points.kid += 10; addPop(this, '+10', k.x - this.camX, k.y - this.camY - 26, '#e9ecef'); }
      if (k.wheelieT >= 2 && !k.wheelieCard) { k.wheelieCard = true; this.earn(k, ['wheelie'], { h: 0, d: 0, grade: 'good' }); }
    } else { k.wheelieT = 0; k.wheelieCard = false; }
    if (manual) {
      k.manualT = (k.manualT || 0) + dt;
      if (Math.floor(k.manualT * 2) !== Math.floor((k.manualT - dt) * 2) && k.manualT > 0.5) { this.points.kid += 10; addPop(this, '+10', k.x - this.camX, k.y - this.camY - 26, '#e9ecef'); }
      if (k.manualT >= MANUAL_TIME && !k.manualCard) { k.manualCard = true; this.earn(k, ['nosemanual'], { h: 0, d: 0, grade: 'good' }); }
    } else { k.manualT = 0; k.manualCard = false; }
    // the ramp ring sound rises as the lip comes
    if (k === this.kid) {
      const kk = this.nextKicker(k.x);
      const tt = kk ? (kk.lip - k.x) / Math.max(20, k.vx) : 9;
      if (tt < 0.5 && tt > 0 && !kk.cued) { kk.cued = true; this.sound = 'bikeRise'; }
    }
  }

  stepAir(k, dt) {
    const a = k.air;
    a.t += dt; a.since += dt;
    if (a.popOpen > 0) { a.popOpen -= dt; if (a.popOpen <= 0 && !a.popped && k === this.kid) this.pop(k, 'hop'); }
    k.vy += G * this.grav * dt;
    // geysers: flying over one while it blows lifts you
    for (const f of this.near(k.x)) {
      if (f.kind === 'vent' && this.venting(f) && k.x > f.x - 4 && k.x < f.x + f.w + 4 && this.ground(k.x) - k.y < 90) { k.vy -= 520 * dt; a.vent = true; }
      if (f.kind === 'log' && k.x >= f.x && k.x <= f.x + f.w) a.overLog = true;
      if (f.kind === 'sail') this.meetSail(k, f, dt);
      if (f.kind === 'ring' && !f.got && Math.hypot(k.x - f.x, k.y - 12 - (this.base.at(f.x) - f.up)) < f.r + 5 && k === this.kid) {
        f.got = true; a.rings += 1; this.sound = 'bikeRing'; addPop(this, 'Star ring!', k.x - this.camX, k.y - this.camY - 30, '#ffe066'); this.points.kid += 25;
      }
    }
    k.x += k.vx * dt; k.y += k.vy * dt;
    a.top = Math.min(a.top, k.y);
    // controls: both held = grab; left alone = flip; right taps = spins (they finish themselves)
    const L = k.ai ? k.aiL : this.L; const R = k.ai ? k.aiR : this.R;
    if (L && R && (k.ai || a.grabMode)) {
      a.grabT += dt; a.grabMax = Math.max(a.grabMax, a.grabT);
      if (a.flip > 300) a.flipBeforeGrab = true;
    } else {
      if (a.grabT > 0 && !(L && R)) a.grabT = Math.max(0, a.grabT - dt * 6);
      if (L && (k.ai || a.flipping)) a.flip += k.bike.flip * dt;
      else if (a.flipTo !== undefined && a.flipTo !== a.flip) {
        const step = k.bike.flip * dt;
        a.flip = a.flipTo > a.flip ? Math.min(a.flipTo, a.flip + step) : Math.max(a.flipTo, a.flip - step);
      }
    }
    if (k === this.kid) this.settlePair(k);
    // tailwhips and barspins go round on their own, alongside a flip or a spin
    if ((a.whipsQueued || 0) > (a.whip || 0)) a.whip = Math.min(a.whipsQueued, (a.whip || 0) + dt / MOVE_TIME);
    if ((a.barsQueued || 0) > (a.bar || 0)) a.bar = Math.min(a.barsQueued, (a.bar || 0) + dt / MOVE_TIME);
    if (a.spinsQueued > 0 || a.spin % 1 > 0) {
      a.spin += dt / SPIN_TIME;
      if (a.spin >= Math.floor(a.spin) && a.spinsQueued <= Math.floor(a.spin)) { if (a.spin % 1 < dt / SPIN_TIME * 1.01) a.spin = Math.floor(a.spin); }
      if (Math.floor(a.spin) >= a.spinsQueued) { a.spin = Math.min(a.spin, a.spinsQueued); }
    }
    // the landing assist: not flipping, close to the ground's angle, ease level
    const gy = this.ground(k.x);
    const gAng = Math.atan(this.slope(k.x)) * DEG;
    const raw = a.y0 !== undefined ? -a.flip : 0;
    const base = a.lean ?? a.ang0;
    a.lean = base + (gAng - base) * Math.min(1, a.t * 2.2); // the bike slowly tips to follow the hill
    let ang = a.lean + raw;
    if (!(L && (k.ai || a.flipping)) && !(a.flipTo !== undefined && a.flipTo !== a.flip)) {
      const d = fold(ang - gAng);
      if (Math.abs(d) < ASSIST) { const ease = d * Math.min(1, dt * 6); a.flip += ease; ang -= ease; }
    }
    k.angle = ang;
    // rails (good bikes have pegs): come down onto one and grind it
    const rail = k.bike.tier >= 2 && this.rail(k.x);
    if (rail && k.vy > 0 && k.y >= this.railY(rail, k.x) - 1 && k.y - k.vy * dt <= this.railY(rail, k.x) + 1) { this.land(k, this.railY(rail, k.x), Math.atan(this.base.slope(k.x)) * DEG, rail); return; }
    if (k.y >= gy && k.vy > 0) this.land(k, gy, gAng, null);
  }

  /** Through a ship's sail: it tears where the rider goes, and keeps the hole (under it or over it: nothing). */
  meetSail(k, f, dt) {
    const mid = f.x + SAIL.mid; const a = k.air;
    if (a.sail || k.x >= mid || k.x + k.vx * dt < mid) return;
    const up = this.base.at(mid) - k.y; // how high the wheels are
    if (up < SAIL.low || up > SAIL.high) return;
    a.sail = true;
    f.holes = f.holes.concat({ up: Math.round(up), angle: k.angle, by: k, at: this.t }).slice(-2);
    for (let i = 0; i < 14; i += 1) this.dust.push({ x: k.x + (this.r() - 0.5) * 20, y: k.y - 14 + (this.r() - 0.5) * 20, vx: 20 + this.r() * 70, vy: -30 + this.r() * 40, life: 0.5 + this.r() * 0.5, col: ['#fffaea', '#e4d4bc', '#c83e40'][i % 3] });
    if (k !== this.kid) return;
    this.sound = 'bikeRip'; this.buzz = 20;
    addPop(this, 'RRRIP!', k.x - this.camX, k.y - this.camY - 34, '#fff0a0', true);
  }

  launchOff(k) {
    k.state = 'air';
    k.vx = k.v; k.vy = 0;
    k.air = { ang0: k.angle, k: null, t: 0, since: 0, x0: k.x, y0: k.y, top: k.y, flip: 0, flipping: false, spin: 0, spinsQueued: 0, grabT: 0, grabMax: 0, popOpen: 0, popped: true, rings: 0, offRail: true };
  }

  venting(f) { return ((this.t + f.at) % f.period) < 1.1; }

  land(k, gy, gAng, rail) {
    const a = k.air;
    k.y = gy;
    const flips = Math.round(a.flip / 360);
    const spins = Math.floor(a.spinsQueued);
    const spinLeft = a.spinsQueued - a.spin; // a spin still going: it finishes, a grade lower
    const grab = a.grabMax >= SUPERMAN ? 2 : a.grabMax >= GRAB_MIN ? 1 : 0;
    // a whip or barspin at least half way round counts (still going: a grade lower)
    const whips = Math.floor((a.whip || 0) + 0.5); const bars = Math.floor((a.bar || 0) + 0.5);
    const moveLeft = Math.max((a.whipsQueued || 0) - (a.whip || 0), (a.barsQueued || 0) - (a.bar || 0));
    let grade = landGrade(fold(k.angle - gAng));
    if ((spinLeft > 0.25 || moveLeft > 0.05) && grade !== 'crash') grade = grade === 'perfect' ? 'good' : 'sketchy';
    if (a.grabT > 0.05 && grade !== 'crash') grade = grade === 'perfect' ? 'good' : 'sketchy'; // still letting go of the bars
    // soft ground: sketchy counts as good; sticky (slushy) ground: a wider perfect
    if (this.snow === 'powder' && grade === 'sketchy') grade = 'good';
    if (this.snow === 'slushy' && grade === 'good' && Math.abs(fold(k.angle - gAng)) <= LAND.perfect + 8) grade = 'perfect';
    if (this.snow === 'icy' && grade === 'sketchy' && Math.abs(fold(k.angle - gAng)) > LAND.sketchy - 10) grade = 'crash';
    const h = Math.max(0, (Math.min(a.y0, this.ground(a.x0)) - a.top)) / PX_PER_M;
    const d = Math.max(0, k.x - a.x0) / PX_PER_M;
    k.state = rail ? 'grind' : 'ground';
    k.air = null;
    k.angle = gAng;
    k.v = clamp(k.v * (grade === 'perfect' ? 1.04 : grade === 'good' ? 1 : 0.8), 40, 999);
    const puddle = this.features.find((f) => f.kind === 'puddle' && k.x >= f.x && k.x <= f.x + f.w);
    this.puff(k, grade === 'crash' ? 14 : grade === 'perfect' ? 10 : 6, puddle ? '#6b4a2b' : null);
    if (rail) k.grind = { f: rail, t: 0, fromStart: k.x - rail.x < 14, flip: flips >= 1 };
    if (k.ai) { if (grade === 'crash') k.grind = null; this.aiLanded(k, flips, spins, grab, grade, h); return; }
    // a little bounce off a bump, not a jump: no trick, nothing lost
    if (!a.fromLip && !a.offRail && !rail && a.t < 0.7 && grade !== 'crash' && !(a.groundHop && a.overLog)) return;
    if (grade === 'crash') {
      k.state = 'crash'; k.crashT = CRASH_TIME; k.grind = null;
      this.chain = Math.floor(this.chain / 2); this.crashes += 1;
      this.shake = 0.2; this.sound = 'bikeCrash'; this.buzz = [40, 30, 40];
      this.called = { name: 'Wipeout!', line: a.flip > 60 ? 'Too far round: let go sooner' : 'Land with your wheels flat', color: '#ffa8a8', at: this.t };
      this.chainPop();
      return;
    }
    this.stop = 0.06; this.shake = grade === 'perfect' ? 0.14 : 0.07; k.squash = 0.1;
    if (grade === 'perfect') this.ring = { x: k.x, y: k.y, at: this.t };
    this.landed += 1;
    if (h > this.bestAir.h) this.bestAir.h = h;
    if (d > this.bestAir.d) this.bestAir.d = d;
    // which cards: the combo, plus whatever this map, today's snow, a golden ramp or a rail add
    const ids = a.offRail ? [] : comboCards(flips, spins, grab, whips, bars);
    const kk = a.k;
    const trick = flips || spins || grab || whips || bars;
    if (a.manualDrop) ids.push('manualdrop');
    if (kk?.kind === 'gold') ids.push('golden');
    if (a.overLog && !trick) ids.push('loghop');
    if (a.overLog && this.map === 'bg-meadow' && !ids.includes('loghop')) ids.push('loghop');
    if (kk?.kind === 'drawbridge' && this.rampH(kk) > kk.h * 1.1 && a.pop) ids.push('drawbridge');
    if (kk?.kind === 'wave' && a.waveHigh && a.pop !== 'hop') ids.push('waverider');
    if (kk?.kind === 'dune' && trick) { this.duneRun = (this.duneRun || 0) + 1; if (this.duneRun >= 3) ids.push('dunesurf'); } else if (kk?.kind !== 'dune') this.duneRun = 0;
    if (a.vent && trick) ids.push('geyser');
    if (puddle && grab && this.map === 'bg-rainforest') ids.push('mudskipper');
    if (d >= 25 && this.hill.id === 'bg-fjord') ids.push('icecomet');
    if (kk?.gorge && k.x > kk.gorge.x + kk.gorge.w) {
      const slot = kk.gorge.kind === 'narrows'; ids.push(slot ? 'narrowsleap' : kk.gorge.sea ? 'sevenmile' : 'gorgejump');
      if (slot) this.echoes = { at: this.t, x: kk.gorge.x + kk.gorge.w / 2, word: ECHOES[this.landed % ECHOES.length] }; // the canyon answers
    }
    if (a.t >= 3 && this.hill.id === 'bg-space') ids.push('moonwalk');
    if (a.rings && trick) ids.push('starcatcher');
    if (a.sail) ids.push('sailripper');
    if (this.snow === 'powder' && flips >= 1) ids.push('powderbomb');
    if (this.snow === 'icy' && spins >= 1) ids.push('iceskater');
    if (this.snow === 'slushy' && grab === 2) ids.push('slushsplash');
    if (rail && flips >= 1) ids.push('flipgrind');
    // points: each card's worth, the height, the landing and the chain
    this.chain = Math.min(CHAIN_MAX * 4, this.chain + 1);
    const mult = Math.min(CHAIN_MAX, 1 + 0.25 * (this.chain - 1));
    let base = 0;
    for (const id of ids) base += RARITY[TRICK[id].rarity].pts * (id === this.trickDay ? 2 : 1);
    if (!ids.length) base = 20;
    const pts = Math.round((base + h * 10) * LAND_X[grade] * mult);
    this.points.kid += pts;
    const name = trickName(flips, spins, grab, whips, bars);
    const color = grade === 'perfect' ? '#b2f2bb' : grade === 'good' ? '#ffe066' : '#ffc078';
    // what was landed, big in the middle under the clock
    this.called = { name: `${a.offRail ? 'Off the rail' : name}${ids.includes(this.trickDay) ? ' (trick of the day!)' : ''}`, line: `${grade === 'perfect' ? 'Stomped it!' : grade === 'good' ? 'Nice!' : 'Sketchy...'} +${pts}`, color, at: this.t };
    this.sound = grade === 'perfect' ? 'bikeStomp' : 'bikeLand';
    if (grade === 'perfect') this.buzz = 25;
    this.earn(k, ids, { h, d, grade });
    this.chainPop();
  }

  chainPop() { this.chainShown = this.t; }

  loopDone(k) {
    if (k.ai) return;
    this.points.kid += 300; this.chain = Math.min(CHAIN_MAX * 4, this.chain + 1);
    addPop(this, 'Rainbow loop! +300', k.x - this.camX, k.y - this.camY - 34, '#ffc9e9', true);
    this.sound = 'bikeStomp';
    this.earn(k, ['rainbowloop'], { h: (2 * k.loop.f.r) / PX_PER_M, d: 0, grade: 'perfect' });
  }

  grindDone(k, whole) {
    const g = k.grind;
    if (!g || k.ai) return;
    const ids = [];
    if (g.t >= 0.4) ids.push('grind');
    if (whole && g.fromStart) ids.push('longgrind');
    if (ids.length) { this.points.kid += 60 * ids.length; this.earn(k, ids, { h: 0, d: g.f.w / PX_PER_M, grade: 'good' }); addPop(this, ids.includes('longgrind') ? 'Long grind!' : 'Grind!', k.x - this.camX, k.y - this.camY - 30, '#dee2e6'); }
    k.grind = null;
  }

  /** The kid landed these cards: tell the app (trick book), and remember the new ones for the end. */
  earn(k, ids, { h, d, grade }) {
    for (const id of new Set(ids)) {
      const res = this.onTrick ? this.onTrick({ id, height: Math.round(h * 10) / 10, dist: Math.round(d * 10) / 10, grade, map: this.map }) : (this.book[id] ? null : 'first');
      const first = res === 'first' || (!this.onTrick && !this.book[id]);
      if (first) {
        this.book[id] = true;
        this.got.push({ id, first: true, h, d });
        this.banner = { id, at: this.t };
        this.sound = 'bikeCard';
      } else if (res === 'record') this.got.push({ id, record: true, h, d });
    }
  }

  puff(k, n, color) {
    const col = color || SURFACES[this.hill.surface]?.spray || '#ffffff';
    for (let i = 0; i < n; i += 1) this.dust.push({ x: k.x + (this.r() - 0.5) * 12, y: k.y - 2, vx: (this.r() - 0.4) * 60, vy: -12 - this.r() * 34, life: 0.45 + this.r() * 0.3, col });
  }

  // ---------- the visitor ----------
  aiAir(k, kk) {
    if (!kk) { k.aiL = false; k.aiR = false; return; }
    const r = this.r();
    const tier = k.bike.tier;
    const grade = r < 0.3 + 0.1 * tier ? 'perfect' : r < 0.85 ? 'good' : 'hop';
    this.pop(k, grade);
    // how long it'll be in the air, roughly, and a trick that fits
    const T = (2 * -k.vy) / (G * this.grav) + 0.15;
    const flipT = 360 / k.bike.flip;
    const plan = { flips: 0, spins: 0, grab: false };
    if (T > flipT * 2 + 0.3 && this.r() < 0.4) plan.flips = 2;
    else if (T > flipT + 0.25 && this.r() < 0.6) plan.flips = 1;
    else if (T > SPIN_TIME * 2 + 0.3 && this.r() < 0.4) plan.spins = 2;
    else if (this.r() < 0.6) plan.spins = 1;
    else plan.grab = true;
    k.plan = plan; k.aiL = false; k.aiR = false;
    k.air.spinsQueued = plan.spins;
  }

  stepAI(k) {
    // keep a bike length or two behind the kid
    const gap = this.kid.x - 30 - k.x;
    k.aiPedal = gap > 4;
    if (k.state === 'ground') k.v = clamp(k.v + gap * 0.8 * (1 / 60), 38, 200);
    if (k.state !== 'air' || !k.plan) return;
    const a = k.air; const p = k.plan;
    if (p.flips) { k.aiL = a.flip < p.flips * 360 - 25; k.aiR = false; }
    if (p.grab) { const T = a.t; k.aiL = T > 0.15 && T < 0.75; k.aiR = k.aiL; }
  }

  aiLanded(k, flips, spins, grab, grade) {
    k.plan = null; k.aiL = false; k.aiR = false;
    if (grade === 'crash') { k.state = 'crash'; k.crashT = CRASH_TIME; return; }
    const ids = comboCards(flips, spins, grab);
    let pts = 0;
    for (const id of ids) pts += RARITY[TRICK[id].rarity].pts;
    pts = Math.round(pts * LAND_X[grade] * this.visK);
    this.points.vis += pts;
    // just behind the kid's usual score, whatever its bike
    const pace = Math.max(this.best, 1500) * 0.85 * ((this.t - this.t0) / GAME_SECONDS);
    this.visK = clamp(this.visK * (this.points.vis > Math.max(pace, this.points.kid * 0.95) ? 0.9 : 1.05), 0.3, 1.2);
    if (grade === 'perfect' && this.r() < 0.5) addPop(this, 'Whoa!', k.x - this.camX, k.y - this.camY - 28, '#d0bfff');
  }

  // ---------- the clock ----------
  step(dt) {
    this.t += dt;
    this.echo();
    if (this.stop > 0) { this.stop -= dt; return; } // hit-stop on a landing
    if (this.shake > 0) this.shake -= dt;
    const k = this.kid;
    if (this.phase === 'play') {
      this.left = Math.max(0, this.left - dt);
      for (const p of [this.kid, this.vis]) { p.paint(this.t); this.stepRider(p, dt); if (p.squash > 0) p.squash -= dt; }
      this.stepAI(this.vis);
      // the wave: remember if it was curling (high) when the kid left it
      if (k.state === 'air' && k.air.k?.kind === 'wave' && k.air.t < 0.05) k.air.waveHigh = this.rampH(k.air.k) > k.air.k.h * 0.95;
      // the clock never runs out mid-air
      if (this.left <= 0 && k.state !== 'air' && k.state !== 'loop') this.finish();
    } else {
      for (const p of [this.kid, this.vis]) p.paint(this.t);
    }
    // super bikes leave sparks
    if (k.bike.tier >= 3 && (k.state === 'air' || k.v > 100) && this.phase === 'play' && this.r() < 0.6) this.sparks.push({ x: k.x - 8, y: k.y - 4, vx: -20 - this.r() * 20, vy: (this.r() - 0.5) * 20, life: 0.35 });
    for (const list of [this.dust, this.sparks]) {
      for (const d of list) { d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 80 * dt; d.life -= dt; }
      for (let i = list.length - 1; i >= 0; i -= 1) if (list[i].life <= 0) list.splice(i, 1);
    }
    // the camera: the kid a third of the way across, and up a bit higher in the air
    const tx = k.x - this.W * 0.32;
    const ty = Math.min(k.y, this.ground(k.x + 40)) - this.H * (k.state === 'air' ? 0.5 : 0.62);
    this.camX += (tx - this.camX) * Math.min(1, dt * 8);
    this.camY += (ty - this.camY) * Math.min(1, dt * 4);
  }

  finish() {
    this.phase = 'over'; this.overAt = this.t;
    this.next = undefined;
    this.newBest = this.score > this.best;
    if (this.newBest) this.best = this.score;
  }

  // ---------- drawing ----------
  draw(ctx) {
    const Z = this.Z;
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // the sky, the far land and the next hill over (they do not shake with the ground)
    if (!this.back) this.back = paintHill(this.hill, { W: this.W, H: this.H, season: this.season });
    drawHill(ctx, this.back, this.t, this.camX, this.camY);
    const amp = this.shake > 0 ? Math.min(2, this.shake * 16) : 0;
    const sx = Math.round((this.r() - 0.5) * 2 * amp);
    const sy = Math.round((this.r() - 0.5) * 2 * amp);
    const cx = Math.round(this.camX) - sx; const cy = Math.round(this.camY) - sy;
    this.drawProps(ctx, cx, cy);
    ctx.setTransform(Z, 0, 0, Z, 0, 0);
    this.drawGround(ctx, cx, cy);
    for (const f of this.features) if (f.x + (f.w || 60) > cx - 10 && f.x < cx + this.W + 40) this.drawFeature(ctx, f, cx, cy);
    for (const d of this.dust) { const sz = d.life > 0.4 ? 3 : d.life > 0.2 ? 2 : 1; ctx.fillStyle = d.col; ctx.fillRect(Math.round(d.x - cx), Math.round(d.y - cy), sz, sz); }
    // a perfect landing: a line runs out along the ground
    if (this.ring && this.t - this.ring.at < 0.3) { const w = Math.round((this.t - this.ring.at) * 120); ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(this.ring.x - cx - w), Math.round(this.ring.y - cy), w * 2, 1); }
    // going fast: speed lines
    const kk0 = this.kid;
    if (this.phase === 'play' && (kk0.state === 'air' ? Math.hypot(kk0.vx, kk0.vy) : kk0.v) > 135) { ctx.globalAlpha = 0.45; ctx.fillStyle = '#ffffff'; for (let i = 0; i < 5; i += 1) { const ly = ((i * 29 + Math.floor(this.t * 7) * 13) % (this.H - 20)) + 10; const lx = ((i * 53 - Math.floor(this.t * 400)) % this.W + this.W) % this.W; ctx.fillRect(lx, ly, 8, 1); } ctx.globalAlpha = 1; }
    for (const d of this.sparks) { ctx.globalAlpha = clamp(d.life * 3, 0, 1); ctx.fillStyle = this.r() < 0.5 ? '#ffd43b' : '#ffffff'; ctx.fillRect(Math.round(d.x - cx), Math.round(d.y - cy), 1, 1); }
    ctx.globalAlpha = 1;
    // the pop ring, closing on the next lip
    const k = this.kid;
    if (this.phase === 'play' && k.state === 'ground') {
      const kk = this.nextKicker(k.x);
      if (kk) {
        const tt = (kk.lip - k.x) / Math.max(20, k.vx);
        if (tt < 0.6 && tt > -0.05) {
          const lx = kk.lip - cx; const ly = this.ground(kk.lip - 0.5) - cy;
          const rr = 3 + tt * 40;
          const near = Math.abs(tt) <= POP_WIN.perfect;
          pixelRing(ctx, lx, ly, rr + 1, rr + 1, INK, 1);
          pixelRing(ctx, lx, ly, rr, rr, near ? '#40c057' : tt <= POP_WIN.good ? '#fcc419' : '#ffffff', 1);
          ctx.fillStyle = '#ffffff'; ctx.fillRect(lx - 1, ly - 1, 2, 2);
        }
      }
    }
    this.drawRider(ctx, this.vis, cx, cy);
    this.drawRider(ctx, this.kid, cx, cy);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  drawGround(ctx, cx, cy) {
    const [edge] = this.hill.pal.ground; const Z = this.Z;
    const sl = this.soil || (this.soil = paintSlope(this.hill));
    const snow = this.snow;
    const gaps = this.features.filter((f) => f.sea && f.x < cx + this.W && f.x + f.w > cx); // (gaps in the Keys' bridge: only the sea behind)
    for (let i = 0; i < this.W; i += 1) {
      const wx = i + cx;
      if (gaps.some((f) => wx > f.x && wx < f.x + f.w)) continue;
      const y = Math.round(this.base.at(wx) - cy);
      if (y >= this.H + sl.up) continue;
      // the hill's picture, a column at a time, hung from its top line
      const top = y - sl.up;
      ctx.drawImage(sl.pic, (((wx % sl.P) + sl.P) % sl.P) * Z, 0, Z, sl.H * Z, i, top, 1, sl.H);
      if (top + sl.H < this.H) { ctx.fillStyle = sl.deep; ctx.fillRect(i, top + sl.H, 1, this.H - top - sl.H); }
      // today's snow kind on the ground: icy shines, powder piles up, slush puddles
      const hsh = (wx * 2654435761) >>> 0;
      if (snow === 'icy' && hsh % 9 === 0) { ctx.fillStyle = '#ffffff'; ctx.fillRect(i, y, 1, 1); }
      if (snow === 'powder' && hsh % 5 < 2) { ctx.fillStyle = this.hill.snowy ? '#ffffff' : edge; ctx.fillRect(i, y - 1, 1, 1); }
      if (snow === 'slushy' && hsh % 7 === 0) { ctx.fillStyle = 'rgba(116,192,252,0.6)'; ctx.fillRect(i, y + 1, 1, 2); }
    }
  }

  /** What grows along the hill behind the riders (js/hillart.js): drawn before the ground, which covers its foot. */
  drawProps(ctx, cx, cy) {
    const Z = this.Z; const kinds = this.hill.props;
    for (let wx = Math.floor(cx / 60) * 60 - 60; wx < cx + this.W + 60; wx += 60) {
      const h = (wx * 2246822519) >>> 0;
      if (h % 3 === 0) continue;
      const at = wx + (h % 30);
      if (this.features.some((f) => (f.kind === 'gorge' || f.kind === 'narrows' || f.kind === 'sail' || f.kind === 'seesaw') && at > f.x - 10 && at < f.x + f.w + 10)) continue; // (nothing grows on the trestle)
      drawHillProp(ctx, this.back, kinds[h % kinds.length], h % 1000, (at - cx) * Z, Math.round(this.base.at(at) - cy) * Z, this.t);
    }
  }

  drawFeature(ctx, f, cx, cy) {
    const fill = (col, x, y, w, h) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
    if (f.kind === 'seesaw') { this.drawSeesaw(ctx, f, cx, cy); return; }
    if (f.kind === 'sail') { this.drawSail(ctx, f, cx, cy); return; }
    if (f.lip !== undefined) {
      // a ramp: wood, or what the map makes them of
      const look = f.kind === 'gold' ? ['#ffe066', '#fab005', '#e67700'] : f.kind === 'dune' ? null : f.kind === 'glacier' ? ['#ffffff', '#a5d8ff', '#4dabf7'] : f.kind === 'fin' ? ['#fff0dc', '#ebb692', '#c47a60'] : f.kind === 'mesa' ? ['#fcecc8', '#e8a070', '#a84a42'] : f.kind === 'span' ? ['#fff0dc', '#ff9484', '#c04c6c'] : f.kind === 'wave' ? ['#e7f5ff', '#4dabf7', '#1971c2'] : f.kind === 'drawbridge' ? ['#c98a4b', '#8b5a2b', '#5c3a1e'] : this.rampLook();
      if (!look) { // a dune: the ground, with a pale crest and a little flag on top
        for (let x = Math.floor(f.x + f.w * 0.3); x <= f.x + f.w * 0.7; x += 1) fill('#fff3bf', x - cx, this.ground(x) - cy, 1, 2);
        const ty = this.ground(f.lip) - cy;
        fill(INK, f.lip - cx, ty - 10, 1, 10); if (Math.floor(this.t * 4) % 2) fill('#e03131', f.lip - cx + 1, ty - 10, 4, 3);
        return;
      }
      for (let x = Math.floor(f.x); x <= f.x + f.w; x += 1) {
        const top = this.ground(x) - cy; const bot = this.base.at(x) - cy;
        if (bot - top < 0.5) continue;
        fill(look[1], x - cx, top, 1, Math.max(1, bot - top));
        if ((x - f.x) % 6 === 0 && f.kind !== 'wave') fill(look[2], x - cx, top + 2, 1, Math.max(0, bot - top - 2));
        fill(INK, x - cx, top - 1, 1, 1); fill(look[0], x - cx, top, 1, 1);
      }
      const lt = this.ground(f.lip - 0.5) - cy; const lb = this.base.at(f.lip) - cy;
      fill(INK, f.lip - cx, lt - 1, 2, Math.max(1, lb - lt + 1));
      // a blinking arrow over the lip, so you see it coming
      if (Math.floor(this.t * 4) % 2 && f.kind !== 'wave') { const ax = f.lip - cx - 1; const ay = lt - 9; fill(INK, ax - 2, ay - 1, 7, 5); fill('#ffd43b', ax - 1, ay, 5, 1); fill('#ffd43b', ax, ay + 1, 3, 1); fill('#ffd43b', ax + 1, ay + 2, 1, 1); }
      if (f.kind === 'wave') { const hh = this.rampH(f) / f.h; if (hh > 0.95) { fill('#ffffff', f.lip - cx - 3, lt - 2, 4, 2); fill('#ffffff', f.lip - cx, lt - 1, 2, 3); } }
      if (f.kind === 'drawbridge') { fill('#495057', f.lip - cx, lt - 10, 1, 10); fill('#495057', f.lip - cx - 1, lt - 10, 3, 1); }
      if (f.kind === 'gold' && Math.floor(this.t * 6) % 2) fill('#ffffff', f.lip - cx - 2, lt - 1, 2, 1);
      // the finale flags
      return;
    }
    if (f.kind === 'gorge') { this[f.sea ? 'drawGap' : 'drawGorge'](ctx, f, cx, cy); return; }
    if (f.kind === 'narrows') { this.drawNarrows(ctx, f, cx, cy); return; }
    const gy = this.base.at(f.x) - cy;
    if (f.kind === 'log') { fill('#5c3a1e', f.x - cx, gy - f.h, f.w, f.h); fill('#8b5a2b', f.x - cx, gy - f.h, f.w, 2); fill('#c98a4b', f.x - cx + f.w - 2, gy - f.h + 1, 2, f.h - 2); }
    if (f.kind === 'puddle') { for (let x = 0; x < f.w; x += 1) fill(x % 7 === 3 ? '#8b6a4b' : '#6b4a2b', f.x + x - cx, this.base.at(f.x + x) - cy, 1, 2); }
    if (f.kind === 'vent') {
      fill('#212529', f.x - cx, gy - 2, f.w, 3); fill('#ff6b1a', f.x - cx + 3, gy - 1, f.w - 6, 1);
      if (this.venting(f)) {
        const ph = ((this.t + f.at) % f.period) / 1.1;
        // hot water shooting up, wider toward the top (like the geyser in the fishing game), spray
        // falling round it and puffs of steam over it
        const top = Math.round(70 * Math.min(1, ph * 3) * Math.min(1, (1 - ph) * 6)); const mx = Math.round(f.x - cx + f.w / 2);
        const half = (j) => 2 + Math.round((j / Math.max(1, top)) * 3) + (Math.sin(j * 0.7 + this.t * 14) > 0.6 ? 1 : 0);
        for (let i = 0; i < 5; i += 1) {
          const q = (this.t * 0.9 + i / 5) % 1; const r = Math.round(4 + q * 4); const px = mx + Math.round(Math.sin(i * 2.4) * 6 + q * 5); const py = gy - top - Math.round(q * 9);
          ctx.globalAlpha = 0.6 * (1 - q);
          for (let j = -r; j <= r; j += 1) { const w = Math.round(Math.sqrt(r * r - j * j)); fill('#ffffff', px - w, py + Math.round(j * 0.7), w * 2 + 1, 1); }
        }
        ctx.globalAlpha = 1;
        for (let j = 0; j < top; j += 1) {
          const w = half(j); const y = gy - j - 3;
          fill(j % 5 < 2 ? '#e7f5ff' : '#a5d8ff', mx - w, y, w * 2 + 1, 1); fill('#ffffff', mx - w + 1, y, 1, 1);
        }
        for (let j = 0; j < 4 && top > 8; j += 1) { const w = 5 - j; fill(j ? '#ffffff' : '#e7f5ff', mx - w, gy - top - 3 - j, w * 2 + 1, 1); } // the crown
        for (let i = 0; i < 12 && top > 8; i += 1) {
          const q = (this.t * 1.1 + i / 12) % 1; const dx = (i % 2 ? 1 : -1) * (5 + (i % 5) * 2) * (0.5 + q);
          fill(i % 3 ? '#ffffff' : '#d0ebff', mx + dx, gy - top - 3 - q * 10 + q * q * (top + 10), 1, 2);
        }
      } else if (((this.t + f.at) % f.period) > f.period - 0.6) fill('rgba(255,255,255,0.5)', f.x - cx + 4, gy - 5 - Math.floor(this.t * 20) % 3, 4, 2);
    }
    if (f.kind === 'ring') {
      const ry = this.base.at(f.x) - f.up - cy;
      if (!f.got) pixelRing(ctx, f.x - cx, ry, f.r * 0.5 + 1, f.r + 1, INK, 1);
      pixelRing(ctx, f.x - cx, ry, f.r * 0.5, f.r, f.got ? 'rgba(255,224,102,0.35)' : '#ffd43b', 1);
      if (!f.got && Math.floor(this.t * 4) % 2) fill('#ffffff', f.x - cx, ry - f.r - 1, 1, 1);
    }
    if (f.kind === 'rail') {
      for (let x = 0; x <= f.w; x += 1) { const y = this.railY(f, f.x + x) - cy; fill('#ced4da', f.x + x - cx, y, 1, 1); fill('#868e96', f.x + x - cx, y + 1, 1, 1); if (x % 22 === 0) fill('#495057', f.x + x - cx, y + 2, 1, f.h - 2); }
    }
    if (f.kind === 'loop') {
      const r = f.r; const by = this.ground(f.x) - cy;
      const cols = ['#ff6b6b', '#ffa94d', '#ffe066', '#69db7c', '#4dabf7', '#9775fa'];
      pixelRing(ctx, f.x - cx, by - r, r, r, INK, 1);
      cols.forEach((col, i) => pixelRing(ctx, f.x - cx, by - r, r + 1 + i * 2, r + 1 + i * 2, col, 2));
      pixelRing(ctx, f.x - cx, by - r, r + 13, r + 13, INK, 1);
    }
  }

  /** Buccaneer Bay: a plank over a barrel. Leave it and it tips: its end slams down, its foot kicks up, then it rocks back. */
  drawSeesaw(ctx, f, cx, cy) {
    const Z = this.Z; const px = (c, x, y, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x * Z) / Z, Math.round(y * Z) / Z, w / Z, h / Z); }; // (fine pixels)
    const bx = f.x + 34 - cx; const by = this.base.at(f.x + 34) - cy + 1; const rad = 6.5;
    // the barrel on its side, its round end to us: staves, an iron hoop, a bung
    for (let j = -rad * Z; j <= rad * Z; j += 1) for (let i = -rad * Z; i <= rad * Z; i += 1) {
      const d = Math.hypot(i, j) / Z; if (d > rad) continue;
      const l = (-i - j) / (rad * Z * 1.41);
      px(d > rad - 0.5 ? '#241a34' : d > rad - 1.6 ? (l > 0.3 ? '#b0aec0' : l > -0.4 ? '#7e7c94' : '#54526c') : d < 1 ? '#38242e' : (((i % 5) + 5) % 5) === 0 ? '#744a38' : l > 0.25 ? '#d8a878' : l > -0.3 ? '#b88458' : '#966444', bx + i / Z, by - rad + j / Z);
    }
    for (const s of [-1, 1]) { px('#241a34', bx + s * 7.5 - 1.5, by - 3, 6, 6); px('#966444', bx + s * 7.5 - 1, by - 2.5, 4, 5); } // chocks: it stays put
    // the plank
    const age = this.t - (f.tipAt ?? -9); const q = age < 0.12 ? age / 0.12 : age < 0.5 ? 1 : age < 1 ? 1 - (age - 0.5) / 0.5 : 0; const tip = q * 22;
    let last = null;
    for (let i = 0; i <= f.w * Z; i += 1) {
      const u = i / (f.w * Z); const wx = f.x + i / Z; const top = this.base.at(wx) - this.rampAt(f, wx) - cy + (u - 0.57) * tip * 2;
      px('#241a34', wx - cx, top - 0.5); px(u > 0.96 ? '#c83e40' : '#f0cc9c', wx - cx, top); px(u > 0.96 ? '#94283a' : i % 9 === 4 ? '#966444' : '#d8a878', wx - cx, top + 0.5, 1, 2); px('#966444', wx - cx, top + 1.5); px('#241a34', wx - cx, top + 2); last = top;
    }
    px('#241a34', f.lip - cx, last - 0.5, 1, 6);
    if (q === 0 && Math.floor(this.t * 4) % 2) { const fill = (col, x, y, w) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), w, col === INK ? 5 : 1); }; const ax = f.lip - cx - 1; const ay = last - 9; fill(INK, ax - 2, ay - 1, 7); fill('#ffd43b', ax - 1, ay, 5); fill('#ffd43b', ax, ay + 1, 3); fill('#ffd43b', ax + 1, ay + 2, 1); }
  }

  /** Buccaneer Bay: a ship's sail on its mast (js/hillart.js), with a hole for everybody who flew through it. */
  drawSail(ctx, f, cx, cy) {
    if (!f.pic || f.cut !== f.holes.length) { // (painted again only when it tears)
      f.pic = paintSail(f.look); f.cut = f.holes.length;
      const x = f.pic.getContext('2d'); const { width: w, height: h } = f.pic; const k = SAIL.fine;
      for (const o of f.holes) {
        const m = canvas(w, h); const mx = m.getContext('2d'); mx.imageSmoothingEnabled = false;
        const hole = o.shape || (o.shape = (() => { const c = canvas(36, 36); c.getContext('2d').drawImage(o.by.sprite, 0, 0); return c; })());
        mx.translate(SAIL.mid * k, (SAIL.h - o.up - 9) * k); mx.rotate((Math.round(o.angle / 22.5) * 22.5) / DEG); mx.drawImage(hole, -18 * k, -30 * k, 36 * k, 36 * k);
        const cut = mx.getImageData(0, 0, w, h).data; const im = x.getImageData(0, 0, w, h); const d = im.data; 
        // (one whole shape: what the outside can't reach is hole too, so no spokes hang in the air)
        const out = new Uint8Array(w * h); const todo = [0]; out[0] = 1;
        while (todo.length) { const q = todo.pop(); const i = q % w; for (const n of [i ? q - 1 : -1, i < w - 1 ? q + 1 : -1, q - w, q + w]) if (n >= 0 && n < w * h && !out[n] && cut[n * 4 + 3] < 40) { out[n] = 1; todo.push(n); } }
        const on = (i, j) => i >= 0 && j >= 0 && i < w && j < h && !out[j * w + i];
        // the hole, and round it the torn edge: dark, with pale threads
        for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) {
          const at = (j * w + i) * 4; if (!d[at + 3] || j < underSpar(i)) continue;
          if (on(i, j)) d[at + 3] = 0;
          else if (on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1)) { const c = (i * 7 + j * 3) % 5 ? [90, 62, 84] : [255, 250, 234]; d[at] = c[0]; d[at + 1] = c[1]; d[at + 2] = c[2]; }
        }
        x.putImageData(im, 0, 0);
      }
    }
    const foot = this.base.at(f.x + SAIL.mast) - cy;
    const sway = this.holesFresh(f) ? Math.round(Math.sin(this.t * 40)) : 0;
    ctx.drawImage(f.pic, Math.round(f.x - cx) + sway, Math.round(foot - SAIL.h) + 3, SAIL.w, SAIL.h);
  }

  holesFresh(f) { const o = f.holes[f.holes.length - 1]; return !!o && this.t - o.at < 0.25; }

  /** The west's gorge: red rock walls in layers dropping to a green river, and the old timber train trestle across the top. */
  drawGorge(ctx, f, cx, cy) {
    const fill = (col, x, y, w, h) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
    const R = ['#3e1c30', '#5c2634', '#82343a', '#a84a42', '#c4644a', '#da8456', '#eca870'];
    const H = this.H;
    const x0 = Math.max(Math.floor(f.x), cx - 2); const x1 = Math.min(Math.ceil(f.x + f.w), cx + this.W + 2);
    for (let x = x0; x <= x1; x += 1) {
      const sx = x - cx; const deck = Math.round(this.base.at(x) - cy);
      const river = deck + 46; // deep: when the camera rides high, the river is out of sight below
      const rim = Math.min(x - f.x, f.x + f.w - x); // how far in from the nearest rim
      for (let y = deck + 2; y < H; y += 1) {
        const d = y - deck;
        // the walls step in as they go down; inside them the shadowed far wall, darker deeper
        const wall = rim < 3 + Math.floor(d / 14) * 2 + ((y >> 2) % 2);
        const band = Math.floor((d + (x % 3)) / 6) % 3;
        let col = wall ? (band === 0 ? R[5] : band === 1 ? R[4] : R[3]) : d < 18 ? (band === 1 ? R[3] : R[2]) : d < 40 ? (band === 1 ? R[2] : R[1]) : R[1 - (band === 2 ? 1 : 0)];
        if (wall && (rim === 0 || (x > f.x + f.w / 2 && rim < 2))) col = R[1];
        if (y >= river && !wall) col = (x + y + Math.floor(this.t * 6)) % 11 === 0 ? '#a0dcc0' : y === river ? '#62b8a0' : '#247876';
        fill(col, sx, y, 1, 1);
      }
      // the trestle: a plank deck on timber bents with crossed braces
      fill(INK, sx, deck - 1, 1, 1); fill('#cca67e', sx, deck, 1, 1); fill('#906650', sx, deck + 1, 1, 1); fill('#4e3436', sx, deck + 2, 1, 1);
      const k = Math.round(x - f.x) % 16;
      if (k === 4 || k === 5) fill(k === 4 ? '#906650' : '#6e4a40', sx, deck + 3, 1, Math.max(0, river - deck - 3));
      if (k > 5 && k < 16) for (let b = deck + 6; b < river - 8; b += 16) { const j = k - 5; fill('#6e4a40', sx, b + Math.round(j * 1.2), 1, 1); fill('#6e4a40', sx, b + 12 - Math.round(j * 1.2), 1, 1); }
    }
  }

  /**
   * Zion's Narrows: a deep slot, its walls worn into waves by the river and glowing orange where the
   * sun bounces down, ferns where water seeps out, the river at the foot with somebody wading up it,
   * and a natural stone bridge across the top.
   */
  drawNarrows(ctx, f, cx, cy) {
    const fill = (col, x, y, w, h) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
    const GLOW = ['#2c1428', '#43202e', '#6e2e34', '#9a4438', '#c4643e', '#e89058', '#fcc484']; const H = this.H; const S = this.hill.snowy;
    const x0 = Math.max(Math.floor(f.x), cx - 2); const x1 = Math.min(Math.ceil(f.x + f.w), cx + this.W + 2);
    const pic = f.pic || (f.pic = new Map()); // (each column's stone, worked out once)
    const level = Math.round(this.base.at(f.x + f.w / 2)) + 52; // water lies flat, whatever the hill does
    for (let x = x0; x <= x1; x += 1) {
      const i = x - Math.floor(f.x); const sx = x - cx; const deck = Math.round(this.base.at(x) - cy); const river = Math.round(level - cy) - deck;
      let col = pic.get(i);
      if (!col) {
        col = [];
        for (let d = 3; d < 130; d += 1) {
          const L = 6 + 5 * Math.sin(d / 9 + 1) + 3 * Math.sin(d / 4.3) + d * 0.16; const R = 7 + 5 * Math.sin(d / 8 + 3.4) + 3 * Math.sin(d / 5 + 2) + d * 0.14; const r = f.w - i;
          const near = i < L || r < R; const t = i < L ? i / L : r < R ? r / R : 0; // the near walls: lit at the lip of each wave
          const far = Math.sin(d / 7 + i / 13) + Math.sin(i / 6 + d / 21) * 0.7; const mid = 1 - Math.abs(i / f.w - 0.5) * 2; // the walls behind: sunlight from above, brightest in the middle
          col.push(near ? ((d + Math.round(3 * Math.sin(i / 5))) % 7 === 0 ? '#8f403c' : t > 0.82 ? '#f8d2ae' : t > 0.4 ? '#d88a68' : '#b8604a') : GLOW[clamp(Math.round(1.1 + far * 0.95 + mid * 2.7 - Math.max(0, d - 30) * 0.03), 0, 6)]);
        }
        pic.set(i, col);
      }
      for (let y = deck + 3; y < H; y += 1) {
        const d = y - deck; let c = col[d - 3] || GLOW[0];
        const wall = i < 5 + d * 0.16 || f.w - i < 5 + d * 0.14;
        if (d >= river && !wall) c = d === river ? '#b4e6da' : (i * 3 + d * 5 + Math.floor(this.t * 7)) % 17 === 0 ? '#7accc0' : d < river + 5 ? '#2f8e98' : '#1c5468';
        fill(c, sx, y, 1, 1);
      }
      // the stone bridge, thickest at its feet; ferns hang from it where it drips (icicles in the snow)
      const u = Math.abs(i / f.w - 0.5) * 2; const th = 4 + Math.round(u * u * u * 12);
      fill(INK, sx, deck - 1, 1, 1); fill(S ? '#ffffff' : '#fce6cc', sx, deck, 1, 1); fill(S ? '#e8eef6' : '#ebb692', sx, deck + 1, 1, 1); fill('#dc9a78', sx, deck + 2, 1, Math.max(1, th - 3)); fill('#a45a4c', sx, deck + th - 1, 1, 1); fill('#692c36', sx, deck + th, 1, 1);
      if (S) { const e = Math.min(i, f.w - i); const n = Math.round(17 - e * 0.9 + Math.sin(i * 1.7) * 1.5); for (let d = 2; d < n; d += 1) if (d < n - 4 || (i + d) % 2) fill(d < 5 ? '#ffffff' : '#e8eef6', sx, deck + d, 1, 1); } // the hill's snow thins out onto the bridge
      const fern = (i * 7) % 23; if (u < 0.85 && fern < 9) { const n = 2 + ((i * 5) % 4) + (fern === 4 ? 3 : 0); fill(S ? (i % 2 ? '#ffffff' : '#bfe0f4') : i % 2 ? '#76ac50' : '#3a6e42', sx, deck + th + 1, 1, n); if (fern === 4 && !S) fill(i % 3 ? '#e8483a' : '#fadc74', sx, deck + th + n + 1, 1, 1); }
      if (u < 0.6 && i % 19 === 6) { const q = ((this.t * 1.1 + i * 0.37) % 1.4) / 1.4; const y = deck + th + 8 + q * q * (river - th - 9); if (y < H) fill('#d8f4f0', sx, y, 1, 2); } // drips
    }
    // a hiker wading up the river with a stick, looking up at the bikes
    const hx = Math.round(f.x + f.w * 0.52 - cx + Math.sin(this.t * 0.3) * 6); const hy = Math.round(level - cy);
    if (hy - 10 < H) { const st = Math.floor(this.t * 2) % 2; fill(INK, hx - 4, hy - 15, 8, 15); fill('#fadc74', hx - 2, hy - 14, 4, 1); fill('#fadc74', hx - 3, hy - 13, 6, 1); fill('#e8b088', hx - 2, hy - 12, 4, 3); fill(INK, hx, hy - 11, 1, 1); fill(INK, hx + 2, hy - 11, 1, 1); fill('#3b8e4c', hx - 3, hy - 8, 2, 4); fill('#e8590c', hx - 1, hy - 8, 4, 5); fill('#1c4a72', hx - 1, hy - 3, 4, 3); fill('#e8b088', hx + 3, hy - 7 + st, 2, 1); fill('#e8c08a', hx + 5, hy - 13 + st, 1, 13 - st); fill('#b4e6da', hx - 4, hy, 8, 1); }
  }

  /** The Keys: a gap in the old bridge, its broken ends rusty, a plank pier on posts across it, dolphins leaping out of the sea under it. */
  drawGap(ctx, f, cx, cy) {
    const fill = (col, x, y, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
    const H = this.H; const deckAt = (x) => Math.round(this.base.at(x) - cy); const mid = f.x + f.w / 2;
    // the water under the pier: where the dolphins come out and go in
    const sea = deckAt(mid) + 44;
    for (let i = 0; i < 2; i += 1) {
      const T = 2.6; const q = ((this.t + i * 0.45 + f.x * 0.013) % T) / T; const n = Math.floor((this.t + i * 0.45 + f.x * 0.013) / T);
      const u = q * 1.7; const x0 = f.x + 16 + i * 14 + (n % 3) * 9 - cx; const X = (v) => x0 + v * 56; const Y = (v) => sea - 64 * 4 * v * (1 - v);
      // its body lies along its own leap: nose first out, nose first in
      let v = u;
      for (let k = 0; k <= 36; k += 1) { // (half a pixel at a time, from its beak back)
        const gx = 56; const gy = -64 * 4 * (1 - 2 * v); const len = Math.hypot(gx, gy); v -= 0.55 / len;
        if (v <= 0 || v >= 1) continue;
        const bx = X(v); const by = Y(v); const nx = gy / len; const ny = -gx / len; const at = (n) => [bx + nx * n, by + ny * n]; // (n: toward its back)
        const w = k < 5 ? 0.6 : k < 8 ? 2 : k < 21 ? 2.7 : k < 27 ? 2 : 1.1;
        for (let n = -w; n <= w; n += 0.5) fill(n > w - 1 ? '#3c5c8c' : n > -0.3 ? '#6c9cc0' : k < 27 ? '#e8f4f4' : '#6c9cc0', ...at(n));
        if (k === 9) fill(INK, ...at(0.6));
        if (k >= 16 && k <= 20) for (let n = w; n < w + (k - 15) * 0.7; n += 0.5) fill('#3c5c8c', ...at(n)); // the fin on its back
        if (k >= 12 && k <= 15) for (let n = w; n < w + (k - 11) * 0.6; n += 0.5) fill('#3c5c8c', ...at(-n));
        if (k >= 33) for (let n = -3.4; n <= 3.4; n += 0.5) if (Math.abs(n) >= (k - 33) * 0.6) fill('#3c5c8c', ...at(n)); // its tail
      }
      for (const [at, vx] of [[0, 0], [1, 1]]) { const a = (u - at) / 0.35; if (a <= 0 || a >= 1) continue; const px = X(vx); for (let d = -4; d <= 4; d += 1) fill(d % 2 ? '#ffffff' : '#a4ece0', px + d * (1 + a), sea - Math.sin(a * 3.14) * (8 - Math.abs(d) * 1.4)); fill('#f0fffa', px - 5 - a * 3, sea, 11 + a * 6); }
    }
    // the pier: gray planks on posts, a rope along it
    const x0 = Math.max(Math.floor(f.x) + 1, cx - 2); const x1 = Math.min(Math.ceil(f.x + f.w) - 1, cx + this.W + 2);
    for (let x = x0; x <= x1; x += 1) {
      const sx = x - cx; const deck = deckAt(x); const u = Math.round(x - f.x); const k = u % 22;
      fill(INK, sx, deck - 1); fill(u % 4 === 3 ? '#8c706c' : '#ecd8bc', sx, deck); fill(u % 4 === 3 ? '#6c5464' : '#bc9c88', sx, deck + 1); fill('#6c5464', sx, deck + 2);
      if (k >= 9 && k <= 11) { fill(['#d0b49c', '#a08078', '#6c5464'][k - 9], sx, deck + 3, 1, H); if (k === 10) fill('#6c5464', sx, deck + 9, 1, 2); fill('#3c7c6c', sx, sea - 5, 1, 7); fill('#e8fff8', sx, sea + 2); }
      if (k === 10) fill('#a08078', sx, deck - 7, 1, 6);
      fill('#f4e4c4', sx, deck - 7 + Math.round(3 * Math.sin((((u + 12) % 22) / 22) * 3.14)));
    }
    // the broken ends of the bridge: crumbled concrete, bent rusty bars
    for (const [ex, dir] of [[f.x, 1], [f.x + f.w, -1]]) {
      const sx = Math.round(ex - cx); const deck = deckAt(ex); if (sx < -12 || sx > this.W + 12) continue;
      for (let d = 3; d < 26; d += 1) { const w = 2 + ((d * 7) % 5 > 2 ? 2 : 0) + (d < 8 ? 2 : 0) - (d > 20 ? 1 : 0); for (let i = 0; i < w; i += 1) fill(i === w - 1 ? '#6c6484' : d === 3 ? '#fff6e4' : (d + i) % 5 === 0 ? '#9c8c9c' : dir > 0 ? '#a898a4' : '#e8d8c8', sx + dir * i, deck + d); }
      for (const [d, len] of [[7, 6], [12, 8], [17, 5]]) for (let i = 3; i < 3 + len; i += 1) fill(i % 3 ? '#c06c54' : '#f0a878', sx + dir * i, deck + d + Math.round((i / 5) ** 2));
    }
  }

  rampLook() {
    switch (this.hill.surface) {
      case 'planks': return ['#f0cc9c', '#b88458', '#744a38'];
      case 'bridge': return ['#fff0d4', '#c8a088', '#84606c']; // a boat ramp of sun-bleached planks
      case 'sand': return ['#ffe8a3', '#e9c46a', '#c9965a'];
      case 'slickrock': return ['#fce6cc', '#dc9a78', '#a45a4c'];
      case 'glacier': case 'snow': return ['#ffffff', '#d0ebff', '#a5d8ff'];
      case 'ash': return ['#868e96', '#495057', '#ff6b1a'];
      case 'dust': return ['#e9ecef', '#adb5bd', '#868e96'];
      case 'rainbow': return ['#ffffff', '#ff8cc6', '#c77dff'];
      case 'stardust': return ['#fff3bf', '#ffd43b', '#f08c00'];
      case 'seafloor': return ['#ffa94d', '#f06595', '#c2255c'];
      case 'mud': return ['#c98a4b', '#8b5a2b', '#5c3a1e'];
      default: return ['#e0b07a', '#b07a45', '#7a4f26'];
    }
  }

  /** A rider: the sprite turned by the bike's angle (in steps, so the pixels stay crisp), squished for a spin. */
  drawRider(ctx, k, cx, cy) {
    const x = k.x - cx; const y = k.y - cy;
    const gy = this.ground(k.x) - cy;
    const up = gy - y;
    if (up < 90) { const w = Math.round(clamp(14 - up / 6, 4, 14)); ctx.fillStyle = 'rgba(20,20,40,0.25)'; ctx.fillRect(Math.round(x - w / 2), Math.round(gy), w, 1); }
    const a = k.air;
    const spin = a ? a.spin % 1 : 0;
    const steps = 16;
    const ang = Math.round((k.angle / 360) * steps) * (TAU / steps);
    const sxk = spin ? Math.cos(spin * TAU) : 1;
    const sx = Math.abs(sxk) < 0.45 ? 0.45 * Math.sign(sxk || 1) : sxk;
    // the super bike leaves a gold afterimage in the air
    if (k.bike.tier >= 3 && k.state === 'air') {
      k.ghosts = (k.ghosts || []).concat([[x + cx, y + cy, ang, sx]]).slice(-4);
      k.ghosts.slice(0, 3).forEach(([gx, gyy, ga, gs], i) => {
        ctx.save(); ctx.globalAlpha = 0.12 + i * 0.08; ctx.translate(Math.round(gx - cx - 4 * (3 - i)), Math.round(gyy - cy) - 6); ctx.rotate(ga); ctx.scale(gs, 1);
        ctx.drawImage(k.sprite, -18, -30); ctx.restore();
      });
      ctx.globalAlpha = 1;
    } else k.ghosts = [];
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y) - 6);
    ctx.rotate(ang);
    ctx.scale(sx, k.squash > 0 ? 0.85 : 1);
    if (k.state === 'grind') ctx.translate(0, 1);
    ctx.drawImage(k.sprite, -18, -30 + (k.squash > 0 ? 1 : 0));
    ctx.restore();
    // a spin: two white swooshes either side
    if (spin > 0.05 && spin < 0.95) {
      ctx.fillStyle = '#ffffff';
      const ph = Math.sin(spin * TAU) > 0 ? 1 : -1;
      for (const side of [-1, 1]) { const sx0 = Math.round(x + side * 15); const sy0 = Math.round(y - 18); ctx.fillRect(sx0, sy0 + ph * side, 1, 3); ctx.fillRect(sx0 - side, sy0 - 1 + ph * side, 1, 1); ctx.fillRect(sx0 - side, sy0 + 3 + ph * side, 1, 1); }
    }
  }

  drawHud(ctx, scale) {
    const S = scale; const W = this.W * S;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const text = (s, x, y, px, color = '#ffffff', align = 'center') => {
      ctx.textAlign = align;
      ctx.font = `${Math.round(px)}px "Jersey 10", monospace`;
      ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, px / 7); ctx.strokeStyle = INK;
      ctx.strokeText(s, x, y); ctx.fillStyle = color; ctx.fillText(s, x, y);
      ctx.textAlign = 'center';
    };
    const u = S * 4;
    if (this.phase === 'over' && this.t - this.overAt > 0.3) { this.drawEnd(ctx, S, u, text); return; }
    const secs = Math.ceil(this.left);
    text(`${this.score}`, W / 2, u * 2.4, u * 3.4, '#ffd43b');
    text(`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`, W / 2, u * 5.1, u * 1.6, secs <= 10 && this.phase === 'play' ? '#ff8787' : '#e9ecef');
    const mult = Math.min(CHAIN_MAX, 1 + 0.25 * Math.max(0, this.chain - 1));
    if (this.chain > 1) text(`Chain x${mult.toFixed(2).replace(/\.?0+$/, '')}`, W / 2, u * 6.8, u * 1.4, mult >= CHAIN_MAX ? '#ff922b' : '#ffe066');
    // below the title bar: today's ground and trick on the left, the visitor's points on the right
    text(`${this.snowName.emoji} ${this.snowName.name}`, u, u * 4.2, u * 1.3, '#e9ecef', 'left');
    text(`Trick of the day: ${TRICK[this.trickDay].name} x2`, u, u * 5.6, u * 1.2, '#ffe066', 'left');
    text(`${this.vis.name} ${this.points.vis}`, W - u, u * 4.2, u * 1.3, '#d0bfff', 'right');
    if (this.event === 'tailwind' && this.phase === 'play' && this.t - this.t0 < 30) text('🌬️ Tailwind!', W - u, u * 5.6, u * 1.2, '#a5d8ff', 'right');
    if (this.called && this.t - this.called.at < 1.4 && this.phase === 'play') {
      const age = this.t - this.called.at;
      ctx.globalAlpha = Math.min(1, (1.4 - age) * 4);
      const pop = 1 + Math.max(0, 0.25 - age) * 1.2;
      // a narrow screen with a new card on it: the trick's name moves to the left of the card, smaller if it must be
      const wide = (s, px) => { ctx.font = `${Math.round(px)}px "Jersey 10", monospace`; return ctx.measureText(s).width; };
      const room = W - u * 9.7; const w = Math.max(wide(this.called.name, u * 2.4), wide(this.called.line, u * 1.7));
      const card = this.banner && this.t - this.banner.at < 1.8 && W / 2 + w / 2 > room;
      const cx = card ? room / 2 : W / 2; const k = Math.min(1, ((card ? room : W) - u) / w);
      text(this.called.name, cx, u * 8.6, u * 2.4 * Math.min(pop, card ? 1 : pop) * k, '#ffffff');
      text(this.called.line, cx, u * 10.6, u * 1.7 * k, this.called.color);
      ctx.globalAlpha = 1;
    }
    // a new card: it pops up on the right for a moment
    if (this.banner && this.t - this.banner.at < 1.8 && this.phase === 'play') {
      const age = this.t - this.banner.at;
      const cw = u * 7.2; const ch = u * 9.6;
      const sc = Math.min(1, age * 6);
      ctx.save(); ctx.translate(W - u * 5.5, u * 7.5 + ch / 2); ctx.scale(sc, sc);
      ctx.globalAlpha = Math.min(1, (1.8 - age) * 3);
      drawCard(ctx, TRICK[this.banner.id], -cw / 2, -ch / 2, cw, ch, S, { first: true, sprite: this.kid.sprite, hill: this.hill });
      ctx.restore(); ctx.globalAlpha = 1;
      text('NEW!', W - u * 5.5, u * 7.5 + ch + u * 1.2, u * 1.6, RARITY[TRICK[this.banner.id].rarity].color);
    }

    // the super bike's boost
    if (this.phase === 'play' && this.boostButton(this.W / 2)) {
      const bx = W / 2; const by = (this.H - 12) * S;
      ctx.fillStyle = 'rgba(255,212,59,0.9)'; ctx.beginPath(); ctx.arc(bx, by, u * 2.6, 0, TAU); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = S; ctx.stroke();
      text('BOOST', bx, by, u * 1.3, '#ffffff');
    }
    for (const p of this.pops) {
      const age = (this.t - p.at) / 1.2;
      if (age > 1) continue;
      ctx.globalAlpha = Math.min(1, (1 - age) * 3);
      text(p.text, clamp(p.x * S, u * 8, W - u * 8), Math.max(u * 8, (p.y - age * 10) * S), u * (p.big ? 2.2 : 1.6), p.color);
      ctx.globalAlpha = 1;
    }
    // the hints lie along the bottom, or over the super bike's boost button
    const low = (this.H - (this.kidTier >= 3 ? 21 : 0)) * S;
    const hint = (s, y = low - 5 * S) => text(s, W / 2, y, u * 1.5, '#ffffff');
    if (this.phase === 'play' && this.t - this.t0 < 6) {
      text('LEFT: hold to pedal, let go to jump, hold in the air to flip', u, low - 9 * S, u * 1.2, '#ffffff', 'left');
      text('RIGHT: tap to spin · BOTH at once: no-hander', W - u, low - 4 * S, u * 1.2, '#ffffff', 'right');
    } else if (this.phase === 'play' && this.t - this.t0 < 10) hint(this.event === 'golden' ? '✨ A golden ramp is on the hill today!' : this.twist.say);
    else if (this.phase === 'play' && this.t - this.t0 < 14 && this.event === 'golden') hint(this.twist.say);
    if (this.phase === 'ready' && Math.floor(this.t * 2) % 3) hint(this.locked ? "That's all our games today!" : 'Tap to ride!', (this.H - 7) * S);
    if (this.phase === 'ready') text(this.hill.name, W / 2, u * 9, u * 2.4, '#ffffff');
  }

  /** Time's up: the score, then the new cards flip in one at a time. */
  drawEnd(ctx, S, u, text) {
    const W = this.W * S; const H = this.H * S;
    ctx.fillStyle = 'rgba(27,20,48,0.88)';
    const bw = Math.min(W * 0.92, u * 56);
    // the long lines wrap on a narrow screen, and the card grows with them
    const wrap = (s, px, sep = ' ') => {
      ctx.font = `${Math.round(px)}px "Jersey 10", monospace`;
      const lines = [];
      for (const part of s.split(sep)) { const l = lines.length ? lines[lines.length - 1] + sep + part : part; if (lines.length && ctx.measureText(l).width <= bw - u * 1.6) lines[lines.length - 1] = l; else lines.push(part); }
      return lines;
    };
    const hm = this.bestAir.h; const dm = this.bestAir.d;
    const stats = wrap(`${this.landed} landed · highest ${hm.toFixed(1)} m (${likeA(hm, HEIGHTS)}) · longest ${dm.toFixed(1)} m (${likeA(dm, LENGTHS)})`, u * 1.2, ' · ');
    // a riddle for a card whose parts the kid already has (the trick book shows how)
    const next = this.next === undefined ? (this.next = tryNext(this.book)) : this.next;
    const riddle = next && HINTS[next.id] ? wrap(`Try next: ${HINTS[next.id].riddle}`, u * 1.3) : [];
    const more1 = (stats.length - 1) * u * 1.5; const more2 = Math.max(0, riddle.length - 1) * u * 1.5;
    const bh = Math.min(H * 0.8 + more1 + more2, u * 26 + more1 + more2, H - u);
    const bx = W / 2 - bw / 2; const by = Math.max(u, (H - bh) / 2);
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = S; ctx.strokeRect(bx, by, bw, bh);
    text(`Time's up! ${this.score} points`, W / 2, by + u * 2.4, u * 2.6, '#ffd43b');
    text(this.newBest ? 'New best!' : `Best ${this.best} points`, W / 2, by + u * 4.6, u * 1.6, this.newBest ? '#b2f2bb' : '#e9ecef');
    stats.forEach((l, i) => text(l, W / 2, by + u * (6.4 + i * 1.5), u * 1.2, '#e9ecef'));
    const cards = this.got.filter((g) => g.first || g.record);
    if (!cards.length) text('No new trick cards this time. Try a new trick!', W / 2, by + more1 + u * 12, u * 1.4, '#e9ecef');
    const shown = Math.min(cards.length, Math.floor((this.t - this.overAt - 0.5) / 0.45) + 1);
    const cw = u * 7.4; const ch = u * 10; const gap = u * 0.9;
    const perRow = Math.max(1, Math.floor((bw - u * 2) / (cw + gap)));
    cards.slice(0, Math.min(shown, perRow * 1)).forEach((g, i) => {
      const n = Math.min(cards.length, perRow);
      const x0 = W / 2 - (n * (cw + gap) - gap) / 2 + i * (cw + gap);
      const y0 = by + more1 + u * 8;
      const age = this.t - this.overAt - 0.5 - i * 0.45;
      const flip = clamp(age / 0.3, 0, 1);
      ctx.save();
      ctx.translate(x0 + cw / 2, y0 + ch / 2);
      ctx.scale(Math.max(0.05, flip), 1);
      drawCard(ctx, TRICK[g.id], -cw / 2, -ch / 2, cw, ch, S, { first: g.first, h: g.h, d: g.d, sprite: this.kid.sprite, hill: this.hill, t: this.t });
      ctx.restore();
    });
    if (cards.length > perRow) text(`+${cards.length - perRow} more in your trick book`, W / 2, by + bh - u * 3, u * 1.2, '#e9ecef');
    const ry = Math.min(by + more1 + u * 20.4, by + bh - u * 4.5 - more2); // (on a short screen: up from the line about the book)
    riddle.forEach((l, i) => text(l, W / 2, ry + i * u * 1.5, u * 1.3, '#ffe066'));
    if (this.t - this.overAt > 1.2) text('Tap to ride again', W / 2, by + bh - u * 1.3, u * 1.4, '#ffffff');
  }
}

/** A trick card at x, y (w x h, sharp canvas pixels): rarity border, the trick's picture over its map's sky, name and record.
 * info: { first, h, d, sprite: the kid's rider (so the card shows their own buddy), hill: hillFor() for the sky, t: time for the shine } */
export function drawCard(ctx, trick, x, y, w, h, S, info = {}) {
  const rar = RARITY[trick.rarity];
  ctx.fillStyle = INK; ctx.fillRect(x - S * 0.5, y - S * 0.5, w + S, h + S);
  ctx.fillStyle = '#fff9db'; ctx.fillRect(x, y, w, h);
  // the picture window: the map's sky
  const px = x + S * 2; const py = y + S * 2; const pw = w - S * 4; const ph = h - S * 15;
  const sky = trick.map ? hillFor(trick.map, 'summer', 'bike').pal.sky : info.hill?.pal.sky || ['#7cc7ff', '#d0ecff'];
  const g = ctx.createLinearGradient(0, py, 0, py + ph);
  g.addColorStop(0, sky[0]); g.addColorStop(1, sky[1]);
  ctx.fillStyle = g; ctx.fillRect(px, py, pw, ph);
  const pic = info.locked ? silhouette(trickPic(trick, info.sprite)) : trickPic(trick, info.sprite);
  ctx.imageSmoothingEnabled = false;
  const ps = Math.max(1, Math.min(pw / pic.width, ph / pic.height));
  ctx.drawImage(pic, px + pw / 2 - (pic.width * ps) / 2, py + ph - pic.height * ps, pic.width * ps, pic.height * ps);
  ctx.strokeStyle = rar.color; ctx.lineWidth = S * (trick.rarity === 'legend' ? 2 : 1.4); ctx.strokeRect(x + S * 0.7, y + S * 0.7, w - S * 1.4, h - S * 1.4);
  // legendary and map cards shine: a white stripe slides across
  if ((trick.rarity === 'legend' || trick.map) && info.t !== undefined) {
    const sx = px + ((info.t * 0.6) % 1.6) * pw * 1.2 - pw * 0.4;
    ctx.save(); ctx.beginPath(); ctx.rect(px, py, pw, ph); ctx.clip();
    ctx.globalAlpha = 0.35; ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(sx, py); ctx.lineTo(sx + S * 4, py); ctx.lineTo(sx - S * 4, py + ph); ctx.lineTo(sx - S * 8, py + ph); ctx.fill();
    ctx.restore(); ctx.globalAlpha = 1;
  }
  ctx.fillStyle = rar.color; ctx.fillRect(x, y + h - S * 8, w, S * 8);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `${Math.round(S * 4.2)}px "Jersey 10", monospace`;
  ctx.fillStyle = INK;
  ctx.fillText(info.locked ? '???' : trick.name, x + w / 2, y + h - S * 11, w - S * 2);
  ctx.font = `${Math.round(S * 3.4)}px "Jersey 10", monospace`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(info.first ? `NEW! ${rar.name}` : info.h ? `Record ${info.h.toFixed(1)} m` : rar.name, x + w / 2, y + h - S * 4, w - S * 2);
}

/** A card picture for a trick not landed yet: the rider and the ground as one dark shape. */
function silhouette(pic) {
  const c = canvas(pic.width, pic.height);
  const x = c.getContext('2d');
  x.drawImage(pic, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = '#1b1d2e'; x.fillRect(0, 0, c.width, c.height);
  return c;
}

/** Pixel art of a trick, 40 x 30: the rider (the kid's own, or a plain bike) caught mid-trick, with ghosts, swooshes and sparkles. */
export function trickPic(trick, sprite) {
  const W = 40; const H = 30;
  const c = canvas(W, H);
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  const rider = sprite || (() => { const s = canvas(36, 36); s.getContext('2d').drawImage(bikePic(trick.rarity === 'legend' ? 3 : trick.rarity === 'rare' ? 2 : 1), 5, 20); return s; })();
  const [flips, spins, grab, whips = 0, bars = 0] = (trick.combo || (trick.id === 'kitchensink' ? '1-1-0-1-1' : '0-0-0')).split('-').map(Number);
  // the map's ground along the bottom
  const hill = trick.map ? hillFor(trick.map, 'summer', 'bike') : null;
  const gcol = hill ? hill.pal.ground : ['#69db7c', '#40a046', '#2b7a30'];
  x.fillStyle = gcol[1]; x.fillRect(0, H - 4, W, 4); x.fillStyle = gcol[0]; x.fillRect(0, H - 4, W, 1);
  const put = (dx, dy, rot, sx = 1, alpha = 1) => {
    x.save(); x.globalAlpha = alpha; x.translate(dx, dy); x.rotate(rot); x.scale(sx, 1); x.drawImage(rider, -18, -26); x.restore();
  };
  if (flips) {
    // ghosts on an arc, turning over backwards
    put(10, 20, 0, 1, 0.3); put(20, 14, -2.1, 1, 0.55); put(30, 20, -4.2, 1, 1);
    x.fillStyle = '#ffffff'; for (let i = 0; i < 9; i += 1) x.fillRect(Math.round(20 + Math.cos(Math.PI + i * 0.35) * 14), Math.round(18 + Math.sin(Math.PI + i * 0.35) * 10), 1, 1);
  } else if (spins) {
    put(9, 22, 0, 1, 0.35); put(20, 21, 0, 0.5, 0.6); put(31, 22, 0, -1, 1);
    x.fillStyle = '#ffffff'; for (let i = 0; i < 12; i += 1) x.fillRect(14 + i, Math.round(6 + Math.sin(i / 3.5) * 2), 1, 1); x.fillRect(26, 5, 1, 3);
  } else if (whips) {
    // the frame whipping round: a faint mirrored ghost behind, and a curl of wind under the wheels
    put(18, 21, 0, -1, 0.35); put(22, 21, 0, 1, 1);
    x.fillStyle = '#ffffff'; for (let i = 0; i < 10; i += 1) x.fillRect(Math.round(20 + Math.cos(i * 0.6) * 12), Math.round(24 + Math.sin(i * 0.6) * 2), 1, 1);
  } else {
    const nose = trick.id === 'nosemanual' || trick.id === 'manualdrop';
    put(20, 22, trick.id === 'wheelie' ? -0.4 : nose ? 0.4 : 0, 1, 1);
    if (trick.id === 'manualdrop') { x.fillStyle = '#8b5a2b'; x.fillRect(0, H - 9, 12, 5); }
  }
  if (bars) {
    // a little white whirl over the bars
    x.fillStyle = '#ffffff'; for (let i = 0; i < 8; i += 1) x.fillRect(Math.round(27 + Math.cos(i * 0.8) * 4), Math.round(9 + Math.sin(i * 0.8) * 2), 1, 1);
  }
  if (trick.id === 'kitchensink') { x.fillStyle = '#ffd43b'; for (const [sx, sy] of [[4, 4], [36, 3], [5, 18], [35, 16]]) { x.fillRect(sx - 1, sy, 3, 1); x.fillRect(sx, sy - 1, 1, 3); } }
  if (grab) { x.fillStyle = '#ffe066'; for (const [sx, sy] of [[8, 4], [32, 6]]) { x.fillRect(sx - 2, sy, 5, 1); x.fillRect(sx, sy - 2, 1, 5); } }
  // the special bits
  const f = (col, a, b, w, h) => { x.fillStyle = col; x.fillRect(a, b, w, h); };
  switch (trick.id) {
    case 'loghop': f('#5c3a1e', 14, H - 9, 12, 5); f('#c98a4b', 24, H - 8, 2, 3); break;
    case 'sevenmile': // the gap in the bridge, the sea in it, a dolphin's back
      f('#24a8bc', 11, H - 4, 19, 4); f('#a4ece0', 11, H - 4, 19, 1); f('#54d0cc', 14, H - 2, 6, 1); f('#ff9484', 0, H - 9, 11, 5); f('#fff0dc', 0, H - 9, 11, 1); f('#c04c6c', 10, H - 8, 1, 4);
      f('#3c5c8c', 20, H - 6, 6, 2); f('#6c9cc0', 19, H - 5, 8, 1); f('#3c5c8c', 22, H - 7, 2, 1); break;
    case 'sailripper': // the torn sail behind, the tipping plank
      f('#241a34', 29, 0, 2, H - 4); f('#966444', 29, 0, 1, H - 4); for (let i = 0; i < 9; i += 1) { f(i % 4 < 2 ? '#f6ead0' : '#c83e40', 31 + i, 3 + (i >> 2), 1, 17 - (i >> 1)); } f('#5a3e54', 31, 9, 2, 6); f('#5a3e54', 33, 11, 1, 3); f('#5a3e54', 37, 6, 3, 1);
      f('#d8a878', 1, H - 8, 13, 2); f('#744a38', 1, H - 6, 13, 1); f('#b88458', 5, H - 5, 6, 4); f('#54526c', 5, H - 4, 6, 1); break;
    case 'geyser': x.globalAlpha = 0.6; f('#ffffff', 4, 4, 6, H - 8); x.globalAlpha = 1; f(INK, 3, H - 5, 8, 2); break;
    case 'waverider': f('#4dabf7', 0, H - 10, 16, 6); f('#ffffff', 12, H - 12, 5, 2); break;
    case 'mudskipper': f('#6b4a2b', 10, H - 4, 20, 2); break;
    case 'starcatcher': pixelRing(x, 30, 10, 3, 6, '#ffd43b', 1); break;
    case 'rainbowloop': ['#ff8787', '#ffe066', '#74c0fc'].forEach((col, i) => pixelRing(x, 20, 14, 13 - i, 13 - i, col, 1)); break;
    case 'drawbridge': f('#8b5a2b', 0, H - 10, 12, 6); f('#495057', 11, H - 18, 1, 14); break;
    case 'grind': case 'longgrind': case 'flipgrind': f('#ced4da', 2, H - 6, 36, 1); f('#495057', 6, H - 5, 1, 2); f('#495057', 32, H - 5, 1, 2); break;
    case 'golden': f('#fab005', 0, H - 12, 14, 8); f('#ffe066', 0, H - 12, 14, 1); break;
    case 'moonwalk': f('#e9ecef', 30, 3, 6, 6); f('#adb5bd', 31, 5, 2, 2); break;
    default: break;
  }
  if (trick.snow) { x.fillStyle = '#ffffff'; for (let i = 0; i < 10; i += 1) x.fillRect((i * 11) % W, (i * 7) % (H - 6), 1, 1); }
  return c;
}
