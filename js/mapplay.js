// Each map's twist in the visitor ball games and its event at the fishing lake (2026-11-22).
// The looks are in fieldlooks.js. A twist changes how the map plays, never by much (about 20%
// at most), and the start screen says it in one short line. The same map feels the same in every
// game: the fjord is slippery, the moon is floaty, Rainbow Land bounces, the galaxy has its
// gravity well, Under the Sea floats, Volcano Island puffs steam, the Wild West blows things
// about (dust devils, tumbleweeds, a geyser) and its prairie dogs pop up, and Zion Canyon's rocks are up
// to something (an echo, goblins, bouncy slickrock), and in the Florida Keys
// the animals join in (a pelican, iguanas, roosters), and in Buccaneer Bay the ship rolls (the
// games are played on its deck: js/deckroll.js). The numbers here are read by
// play.js (keepy-uppy), hockey.js, football.js and fishing.js.

/**
 * Keepy-uppy. beat: air time times this; wob: how much an off kick wobbles it, times this;
 * step: pass calls build this much faster; plus one special rule (the key the game looks for).
 * devil: every so many kicks a dust devil carries the ball `push` px sideways, its air time
 * times `beat` (so the buddy can run under it), and a Perfect on that ball is +1.
 * echo: every so many kicks the canyon sends a see-through echo of the ball after it, `lag` of a
 * beat behind; a tap on it as it lands is +`plus` (a miss costs nothing).
 * gulp: every so many kicks a pelican swoops in, carries the ball in its beak and spits it out
 * up to `toss` px to one side (the ring moves when it spits), its air time times `beat`; a
 * Perfect on that ball is +1.
 * cannon: every so many kicks the ball is a cannonball: its air time times `beat`, so it drops
 * fast, and a Perfect on it is +`plus`.
 */
export const SOCCER_TWISTS = {
  'bg-meadow': { name: 'Acorn drop', tip: 'Acorns fall from the oaks. Tap one as it lands: +2!', acorn: true },
  'bg-sunset': { name: 'Beach ball', tip: 'A big beach ball: floatier, but wobblier!', beat: 1.15, wob: 1.2, ball: 'beach' },
  'bg-ocean': { name: 'Floaty water', tip: 'Under water, everything floats slowly.', beat: 1.2, bubbles: true },
  'bg-space': { name: 'Moon kicks', tip: 'Every 5th kick is a moon kick: way up, slow down!', moon: 5 },
  'bg-castle': { name: 'Royal fanfare', tip: '3 Perfects in a row: fanfare and +1!', fanfare: 3 },
  'bg-volcano': { name: 'Hot potato', tip: 'The ball heats up! Pass it while it glows: +1!', step: 2, hot: 2, ball: 'lava' },
  'bg-rainforest': { name: 'Rain showers', tip: 'In the rain it goes quicker, but Perfects count double!', rain: { every: 22, last: 9, beat: 0.9 } },
  'bg-fjord': { name: 'Slippery ice', tip: 'Ice wobbles fast. One Perfect steadies it all!', wob: 1.4, clear: true },
  'bg-west': { name: 'Dust devils', tip: 'A dust devil blows the ball sideways. Perfect on it: +1!', devil: { every: 7, push: 22, beat: 1.12 } },
  'bg-zion': { name: 'Canyon echo', tip: 'The canyon echoes your kicks! Tap the echo ball as it lands: +2!', echo: { every: 6, lag: 0.45, plus: 2 } },
  'bg-keys': { name: 'Hungry pelican', tip: 'A pelican gulps the ball and spits it out! Perfect on it: +1!', gulp: { every: 6, toss: 16, beat: 1.25 } },
  'bg-pirate': { name: 'Cannonball', tip: 'Every 6th ball is a cannonball. It drops fast! Perfect on it: +2!', cannon: { every: 6, beat: 0.85, plus: 2 } },
  'bg-rainbow': { name: 'Bouncy candy', tip: 'Drop it? The candy grass bounces it back, once every 10 kicks!', bounce: 10 },
  'bg-galaxy': { name: 'Gravity waves', tip: 'Gravity changes every 10 kicks. Watch the stars!', waves: 10 },
};

/**
 * Hockey. mouth: the goals' half width; keep: how much speed a loose puck keeps each second;
 * glide: how fast skating follows where you steer (lower = slidier); plus one special thing.
 * tumble: a tumbleweed rolls across the rink about every `every` s at `speed` px/s and knocks
 * the puck (loose or on a stick) along at up to `push` px/s.
 * goblins: n goblin rocks on the rink. While the kid's buddy faces one it is only a rock; behind
 * its back it opens its eyes and creeps toward the puck at `speed` px/s, never more than `roam`
 * px from its place. A puck that touches one bounces off at `bounce` px/s or more.
 * iguana: about every `every` s an iguana drops out of a palm (its shadow shows `warn` s ahead)
 * and lies on the dock for `nap` s. A puck that touches it gets a whack from its tail, `whack` px/s.
 * roll: the deck tilts from side to side, and a loose puck slides to the low side, `push` px/s faster each second.
 */
export const HOCKEY_TWISTS = {
  'bg-meadow': { name: 'Big pond goals', tip: 'Pond hockey: the goals are extra wide!', mouth: 12 },
  'bg-sunset': { name: 'Waves', tip: 'Waves wash up the rink. Watch for the foam!', waves: { every: 7, last: 1.4, push: 70 } },
  'bg-ocean': { name: 'Sea current', tip: 'The current drifts the puck. Follow the bubbles!', current: { push: 34, flip: 15 }, puck: 'sanddollar', goal: 'clam' },
  'bg-space': { name: 'Lob shots', tip: 'Low gravity: shots fly over the other buddy!', lob: 0.6 },
  'bg-castle': { name: 'Magic doors', tip: 'A puck in a magic door pops out of its twin!', doors: true },
  'bg-volcano': { name: 'Lava vents', tip: 'Vents glow, then puff. A puff tosses the puck!', vents: 3, puck: 'ember' },
  'bg-rainforest': { name: 'Mud puddles', tip: 'Mud puddles slow skaters down!', mud: 3 },
  'bg-fjord': { name: 'Glacier ice', tip: 'Super slick ice! And watch out for the seal.', keep: 0.75, glide: 2.4, seal: { every: 11, warn: 1, up: 2 } },
  'bg-west': { name: 'Tumbleweeds', tip: 'Tumbleweeds roll over the salt flat and bump the puck!', tumble: { every: 5, speed: 34, push: 95 } },
  'bg-zion': { name: 'Goblin rocks', tip: 'Goblin rocks creep up when you look away! The puck bounces off them.', goblins: { n: 3, speed: 15, roam: 34, bounce: 85 } },
  'bg-keys': { name: 'Falling iguanas', tip: 'Iguanas drop on the dock. Watch the shadow! Their tails whack the puck!', iguana: { every: 6, warn: 1.3, nap: 2.6, whack: 130 } },
  'bg-pirate': { name: 'Rolling deck', tip: 'The ship rolls! The puck slides to the low side.', roll: { push: 46 }, puck: 'biscuit', goal: 'chest' },
  'bg-rainbow': { name: 'Candy bumpers', tip: 'Candy bumpers boing the puck away fast!', bumpers: 2 },
  'bg-galaxy': { name: 'Gravity well', tip: 'The gravity well bends the puck around it!', well: 5200 },
};

/**
 * Football. hang: flight time times this; deep: points for a deep catch; plus one special
 * thing. slow: the most a twist slows the catcher (so the thrower waits long enough).
 * dogs: prairie dog holes on the field; a dog pops up to look when the ball comes down near
 * its hole, and a dropped ball that hits it bounces up once more, a little toward the catcher.
 * domes: n bouncy humps of slickrock near the cones; a buddy that runs onto one springs `high` px
 * up for `up` s (then the dome rests `rest` s), and a catch made in the air is +`plus`.
 * roosters: this many strut up and down the field; a runner who bumps one is chased by it for a
 * moment and runs `boost` times as fast.
 * roll: the deck tilts from side to side; running straight downhill is `down` times as fast, uphill `up`.
 */
export const FOOTBALL_TWISTS = {
  'bg-meadow': { name: 'Fetch!', tip: 'Drop it and the village dog fetches it: +2!', dog: 2 },
  'bg-sunset': { name: 'Soft sand', tip: 'Soft sand is slow. The wet sand by the surf is fast!', sand: { soft: 0.8, wet: 1.15 }, slow: 0.8 },
  'bg-ocean': { name: 'Floaty throws', tip: 'Under water, the ball floats down slowly.', hang: 1.2 },
  'bg-space': { name: 'Moon throws', tip: 'Deep throws fly sky high. Deep is worth 30!', moonDeep: 1.35, deep: 30 },
  'bg-castle': { name: 'Royal banner', tip: 'Catch at the cone with the banner: double points!', banner: true },
  'bg-volcano': { name: 'Steam vents', tip: 'Run over a steam vent for a speed boost!', vents: 2, boost: 1.5 },
  'bg-rainforest': { name: 'Mud puddles', tip: 'Mud puddles slow you down. Run around them!', mud: 3, mudSlow: 0.6, slow: 0.82 },
  'bg-fjord': { name: 'Ice patches', tip: 'Ice patches are slippery: you slide!', ice: 3, slow: 0.85 },
  'bg-west': { name: 'Prairie dogs', tip: 'Prairie dogs pop up! A drop that hits one bounces: catch it!', dogs: 3 },
  'bg-zion': { name: 'Slickrock domes', tip: 'Run onto a slickrock dome and you spring up. A catch in the air: +5!', domes: { n: 3, up: 0.95, high: 14, plus: 5, rest: 1 } },
  'bg-keys': { name: 'Bossy roosters', tip: 'Bump a rooster and it chases you: you run faster!', roosters: 2, boost: 1.4 },
  'bg-pirate': { name: 'Rolling deck', tip: 'The deck tilts! Throw when your catcher runs downhill.', roll: { down: 1.2, up: 0.85 }, slow: 0.85 },
  'bg-rainbow': { name: 'Bouncy catch', tip: 'Fumble it? It bounces up. Tap CATCH again!', bouncy: true },
  'bg-galaxy': { name: 'Gravity well', tip: 'The gravity well pulls the ball toward it!', well: 14 },
};

/**
 * Fishing: once or twice a game the lake's event. It is said 3 s ahead (warn), lasts `last`
 * seconds, and doubles the odds of the map's own rare fish while it lasts. kind:
 *   spot: a hot spot (fish swim to it and bite more), drift: px/s it moves along;
 *   rise: fish swim up toward the surface; burst: a school swims in; special: the map's rare fish comes.
 * look: what the lake shows (a burst with look 'geyser': the river's geyser spouts as the fish come;
 * 'raft': Zion's ducks float by on their raft, and fish keep to the shade under it;
 * 'pies': key lime pies tumble off the old bridge and bob on the water;
 * 'chest': a treasure chest falls off the pirate ship, sinks and lands open, and its gold glitters).
 */
export const FISHING_EVENTS = {
  'bg-meadow': { name: 'Mayfly hatch', warn: 'Mayflies are hatching!', tip: 'Cast into the rings!', kind: 'spot', look: 'rings' },
  'bg-castle': { name: 'Feeding time', warn: 'The cook is coming with bread!', tip: 'Fish gather at the splash!', kind: 'spot', look: 'bread' },
  'bg-sunset': { name: 'High tide', warn: 'The tide is coming in!', tip: 'Big fish swim in close!', kind: 'tide' },
  'bg-ocean': { name: 'Sea turtle', warn: 'A sea turtle is coming!', tip: 'Fish follow the turtle!', kind: 'spot', look: 'turtle', drift: -9 },
  'bg-space': { name: 'Goo geyser', warn: 'The goo is bubbling!', tip: 'Fish float up in the bubbles!', kind: 'rise', look: 'goo' },
  'bg-volcano': { name: 'Rumble', warn: 'The volcano rumbles...', tip: 'The fire dragon fish is out!', kind: 'special', look: 'shake' },
  'bg-rainforest': { name: 'Fruit raft', warn: 'Fruit is floating down the river!', tip: 'Fish follow the fruit!', kind: 'spot', look: 'fruit', drift: 7 },
  'bg-fjord': { name: 'Salmon run', warn: 'Salmon are coming in!', tip: 'A school swims through the harbor!', kind: 'burst' },
  'bg-west': { name: 'Geyser burst', warn: 'The river is bubbling...', tip: 'Whoosh! The geyser sends fish your way!', kind: 'burst', look: 'geyser' },
  'bg-zion': { name: 'Raft in the shade', warn: 'Paddles! The ducks are rafting down!', tip: 'Fish love its shade: cast there!', kind: 'spot', look: 'raft', drift: 8 },
  'bg-keys': { name: 'Pie truck', warn: 'The pie truck is on the bridge...', tip: 'Splat! Fish love key lime pie!', kind: 'spot', look: 'pies' },
  'bg-pirate': { name: 'Chest overboard', warn: 'A chest fell off the ship!', tip: 'Fish love shiny gold. Cast at it!', kind: 'spot', look: 'chest' },
  'bg-rainbow': { name: 'Sprinkle shower', warn: 'Sprinkles are falling!', tip: 'Fish love sprinkles: they bite more!', kind: 'spot', look: 'sprinkles', wide: true },
  'bg-galaxy': { name: 'Shooting star', warn: 'A shooting star!', tip: 'The comet fish swims to the splash!', kind: 'special', look: 'star', spot: true },
};
export const EVENT = { warn: 3, last: 12, first: [14, 26], gap: [22, 32], specialOdds: 2, bite: 1.6 };

/** A twist from one of the tables for a Places background (Forest Village for anything else). */
export const twistFor = (table, map) => table[map] || table['bg-meadow'];
/** The map id the twist tables know (Forest Village for anything else). */
export const mapKey = (map) => (SOCCER_TWISTS[map] ? map : 'bg-meadow');
