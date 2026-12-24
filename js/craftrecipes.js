// The workbench's recipes (Craft House plan in words, agreed 2026-12-17): what a kid can find by
// trying mixes of materials (craftmats.js) at the bench, like crafting in Minecraft. Pure rules, no
// DOM: the recipes, matching a mix, the bench's hints, the book's riddles and what a kid has found.
//
// How finding works (the plan's "For a kid"):
// - A kid puts materials on the bench (up to MAX_KINDS kinds, any amounts) and taps Try. A mix that
//   is exactly a recipe finds it, and it is theirs to make from then on. Trying never costs
//   anything: the materials stay in their jars.
// - The bench guides without telling. Two materials that go together in something not found yet
//   give off a spark side by side (sparks). A near miss says how it went (hintFor): "It wobbles.
//   Something heavier?" or "Almost. A little more of the soft one."
// - The recipe book shows a thing not found yet as a shadow and a one-line riddle, which gets
//   clearer after a few tries toward it (riddleFor). It never lists amounts.
// - A squad's hero wakes once three of its troopers are made (heroAwake).
//
// All five squads have print files now (the Tide Watch since 2026-12-23, the Wild Runners and the
// Castle Guard since 2026-12-24). The wood-and-print kits are in the book as things to come.
// Every trooper costs five materials, so a squad of five is 25: what the starter week's bag holds.
//
// What a kid has found is synced on the kid (kid.craft.found[<id>] = { d: the day }), and so are the
// tries toward each thing (kid.craft.tries[<id>] = how many near misses pointed at it).

import { matById, jar, useMaterial, addMaterial } from './craftmats.js';

/** The most kinds of material on the bench at once. */
export const MAX_KINDS = 4;
/** Tries toward a thing before its riddle gets clearer, then clearest. */
export const RIDDLE_STEPS = [2, 4];
/** Troopers of a squad made before its hero wakes. */
export const HERO_AFTER = 3;

/** The squads: here now, or later (their material, their hero). */
export const SQUADS = [
  { id: 'rangers', name: 'Star Rangers', mat: 'starmetal', about: 'Suited explorers of the moon and the stars, with ray guns, packs and scanners.' },
  { id: 'ember', name: 'Ember Clan', mat: 'ember', about: 'Rock-armored volcano folk, with lava running in the cracks.' },
  { id: 'tide', name: 'Tide Watch', mat: 'seaglass', about: 'Storm-worn sailors and divers in oilskin and copper, with glowing sea glass.' },
  { id: 'wild', name: 'Wild Runners', mat: 'vine', about: 'Fast forest folk with a wild animal each, in bark, leaves and glowing seeds.' },
  { id: 'castle', name: 'Castle Guard', mat: 'iron', about: 'Knights in black iron, each with a beast of bright broken glass.' },
];
export const squadById = (id) => SQUADS.find((s) => s.id === id);

/**
 * The recipes. kind 'trooper' or 'hero'; mix: { material: amount }; poses: [[id, name]] (the kid picks
 * one when making it); riddles: the book's three lines, from the haziest to the clearest (the book never
 * says amounts: the clearest names the materials, the bench's near-miss hints do the counting); later:
 * in the book as a thing to come (no mix to find yet).
 */
export const RECIPES = [
  // ---- the Star Rangers (Star Metal) ----
  {
    id: 'ranger-rifleman', squad: 'rangers', kind: 'trooper', name: 'Ranger Rifleman', mix: { clay: 3, starmetal: 2 },
    poses: [['fire', 'Fire'], ['charge', 'Charge'], ['leap', 'Rocket leap']],
    riddles: [
      'A ranger with a ray rifle: something soft to mold, and something from the stars.',
      'A ranger with a ray rifle: more of the soft lumps than the star pieces.',
      'A ranger with a ray rifle: Clay and Star Metal, with more of the Clay.',
    ],
  },
  {
    id: 'ranger-veteran', squad: 'rangers', kind: 'trooper', name: 'Ranger Veteran', mix: { clay: 2, starmetal: 3 },
    poses: [['hold', 'Hold the line'], ['advance', 'Advance'], ['overwatch', 'Overwatch']],
    riddles: [
      'The squad\'s old hand, who has walked on every moon: soft to mold, and from the stars.',
      'The squad\'s old hand: more star pieces than soft lumps.',
      'The squad\'s old hand: Clay and Star Metal, with more of the Star Metal.',
    ],
  },
  {
    id: 'ranger-heavy', squad: 'rangers', kind: 'trooper', name: 'Ranger Heavy Gunner', mix: { clay: 2, starmetal: 2, stone: 1 },
    poses: [['blast', 'Blast'], ['advance', 'Advance'], ['kneel', 'Brace']],
    riddles: [
      'A ranger who carries the big ray cannon: soft, starry, and something heavy.',
      'The big ray cannon: as much soft as starry, and a little of something heavy.',
      'The big ray cannon: Clay and Star Metal in equal parts, and a little Stone.',
    ],
  },
  {
    id: 'ranger-sharpshooter', squad: 'rangers', kind: 'trooper', name: 'Ranger Sharpshooter', mix: { clay: 2, starmetal: 2, wood: 1 },
    poses: [['stand', 'Stand and aim'], ['kneel', 'Kneel'], ['perch', 'Perch']],
    riddles: [
      'A ranger who waits, then hits from far away: soft, starry, and something that once grew.',
      'The one who waits: as much soft as starry, and a little of something that grew.',
      'The one who waits: Clay and Star Metal in equal parts, and a little Wood.',
    ],
  },
  {
    id: 'ranger-engineer', squad: 'rangers', kind: 'trooper', name: 'Ranger Engineer', mix: { clay: 1, starmetal: 2, wood: 1, stone: 1 },
    poses: [['advance', 'Advance'], ['fire', 'Fire'], ['shield', 'Shield up']],
    riddles: [
      'A ranger who can fix anything with a scanner and a wrench: a bit of everything goes in.',
      'The fixer: soft, starry, heavy and grown, and the starry one most of all.',
      'The fixer: Clay, Star Metal, Wood and Stone, with the most Star Metal.',
    ],
  },
  {
    id: 'ranger-hero', squad: 'rangers', kind: 'hero', name: 'Moon Worm Rider', mix: { clay: 5, starmetal: 3, prism: 1 },
    poses: [['ride', 'Ride']],
    riddles: [
      'Something huge rides up out of the moon dust. It needs something rare and bright.',
      'The rider from the dust: lots of soft and starry, and one rare bright crystal.',
      'The rider from the dust: lots of Clay, plenty of Star Metal, and a Prism.',
    ],
  },
  // ---- the Ember Clan (Ember) ----
  {
    id: 'ember-warrior', squad: 'ember', kind: 'trooper', name: 'Ash Warrior', mix: { clay: 3, ember: 2 },
    poses: [['brace', 'Brace'], ['charge', 'Charge'], ['drive', 'Drive']],
    riddles: [
      'A clan warrior with a burning spear: something soft to mold, and something with fire inside.',
      'The burning spear: more of the soft lumps than the glowing rocks.',
      'The burning spear: Clay and Ember, with more of the Clay.',
    ],
  },
  {
    id: 'ember-flamecaller', squad: 'ember', kind: 'trooper', name: 'Flamecaller', mix: { clay: 2, ember: 3 },
    poses: [['command', 'Command'], ['call', 'Call the fire'], ['advance', 'Advance']],
    riddles: [
      'The one who calls fire down her staff: soft to mold, and fire inside.',
      'The fire caller: more glowing rocks than soft lumps.',
      'The fire caller: Clay and Ember, with more of the Ember.',
    ],
  },
  {
    id: 'ember-hauler', squad: 'ember', kind: 'trooper', name: 'Magma Hauler', mix: { clay: 2, ember: 2, stone: 1 },
    poses: [['haul', 'Haul'], ['blast', 'Blast'], ['mortar', 'Mortar']],
    riddles: [
      'A clan fighter strong enough to carry a lava cannon: soft, glowing, and something heavy.',
      'The cannon carrier: as much soft as glowing, and a little of something heavy.',
      'The cannon carrier: Clay and Ember in equal parts, and a little Stone.',
    ],
  },
  {
    id: 'ember-stalker', squad: 'ember', kind: 'trooper', name: 'Cinder Stalker', mix: { clay: 2, ember: 2, wood: 1 },
    poses: [['loose', 'Loose an arrow'], ['kneel', 'Kneel'], ['perch', 'Perch']],
    riddles: [
      'A quiet clan archer: soft, glowing, and something that once grew.',
      'The quiet archer: as much soft as glowing, and a little of something that grew.',
      'The quiet archer: Clay and Ember in equal parts, and a little Wood.',
    ],
  },
  {
    id: 'ember-shaper', squad: 'ember', kind: 'trooper', name: 'Stone Shaper', mix: { clay: 1, ember: 2, stone: 2 },
    extras: [['ember-shaper-wall', 'His wall (three pieces)']],
    poses: [['raise', 'Raise a wall'], ['strike', 'Strike'], ['march', 'March']],
    riddles: [
      'One who raises walls out of the ground: glowing, heavy, and a little soft.',
      'The wall raiser: more heavy and glowing than soft.',
      'The wall raiser: Ember and Stone in equal parts, and a little Clay.',
    ],
  },
  {
    id: 'ember-hero', squad: 'ember', kind: 'hero', name: 'Ash King', mix: { clay: 5, ember: 3, prism: 1 },
    poses: [['stride', 'Stride and roar']],
    riddles: [
      'The clan\'s king rides up out of the volcano on something with big teeth. He needs something rare and bright.',
      'The king on the big-toothed beast: lots of soft and glowing, and one rare bright crystal.',
      'The king on the big-toothed beast: lots of Clay, plenty of Ember, and a Prism.',
    ],
  },
  // ---- the Tide Watch (Sea Glass) ----
  {
    id: 'tide-harpooner', squad: 'tide', kind: 'trooper', name: 'Harpooner', mix: { clay: 3, seaglass: 2 },
    poses: [['vault', 'Vault'], ['fire', 'Fire'], ['haul', 'Haul it in']],
    riddles: [
      'A sailor in a shark helmet, with a glowing harpoon: something soft to mold, and something from the sea.',
      'The shark helmet: more of the soft lumps than the sea shards.',
      'The shark helmet: Clay and Sea Glass, with more of the Clay.',
    ],
  },
  {
    id: 'tide-captain', squad: 'tide', kind: 'trooper', name: 'Tide Captain', mix: { clay: 2, seaglass: 3 },
    poses: [['hold', 'Hold the pier'], ['board', 'Board'], ['gale', 'Into the gale']],
    riddles: [
      'The one the sea keeps giving back, with a moustache like a walrus: soft to mold, and from the sea.',
      'The walrus moustache: more sea shards than soft lumps.',
      'The walrus moustache: Clay and Sea Glass, with more of the Sea Glass.',
    ],
  },
  {
    id: 'tide-diver', squad: 'tide', kind: 'trooper', name: 'Anchor Diver', mix: { clay: 2, seaglass: 2, stone: 1 },
    poses: [['trudge', 'Trudge'], ['blast', 'Anchor blast'], ['claw', 'Claw']],
    riddles: [
      'A diver with a crab\'s claw who walks along the sea floor: soft, from the sea, and something heavy.',
      'The sea floor walker: as much soft as sea, and a little of something heavy.',
      'The sea floor walker: Clay and Sea Glass in equal parts, and a little Stone.',
    ],
  },
  {
    id: 'tide-lookout', squad: 'tide', kind: 'trooper', name: 'Lookout', mix: { clay: 2, seaglass: 2, wood: 1 },
    poses: [['nest', 'Crow\'s nest'], ['kneel', 'Kneel'], ['quick', 'Quick shot']],
    riddles: [
      'Sharp eyes and a rifle like a narwhal\'s horn: soft, from the sea, and something that once grew.',
      'The narwhal\'s horn: as much soft as sea, and a little of something that grew.',
      'The narwhal\'s horn: Clay and Sea Glass in equal parts, and a little Wood.',
    ],
  },
  {
    id: 'tide-wavewright', squad: 'tide', kind: 'trooper', name: 'Wavewright', mix: { clay: 1, seaglass: 3, stone: 1 },
    extras: [['tide-wavewright-wave', 'His moving wave']],
    poses: [['raise', 'Raise the wave'], ['burst', 'Burst'], ['push', 'Push']],
    riddles: [
      'He builds things out of water, with a lamp like a deep-sea fish: mostly sea, and a little soft and heavy.',
      'The water builder: much more sea than anything else, and as much heavy as soft.',
      'The water builder: lots of Sea Glass, with a little Clay and a little Stone.',
    ],
  },
  {
    id: 'tide-hero', squad: 'tide', kind: 'hero', name: 'Lighthouse Keeper', mix: { clay: 5, seaglass: 3, prism: 1 },
    poses: [['ride', 'Ride the kraken']],
    riddles: [
      'Something with many arms carries a light up out of the deep. It needs something rare and bright.',
      'The light from the deep: lots of soft, plenty of sea, and one rare bright crystal.',
      'The light from the deep: lots of Clay, plenty of Sea Glass, and a Prism.',
    ],
  },
  // ---- the Wild Runners (Vine) ----
  {
    id: 'wild-outrunner', squad: 'wild', kind: 'trooper', name: 'Outrunner', mix: { clay: 3, vine: 2 },
    poses: [['run', 'Flat out'], ['slide', 'Slide'], ['tree', 'Round the tree']],
    riddles: [
      'He has never once walked anywhere, and his gun is alive: something soft to mold, and something that climbs.',
      'The one who never walks: more of the soft lumps than the green coils.',
      'The one who never walks: Clay and Vine, with more of the Clay.',
    ],
  },
  {
    id: 'wild-trailbreaker', squad: 'wild', kind: 'trooper', name: 'Trailbreaker', mix: { clay: 2, vine: 3 },
    poses: [['way', 'This way'], ['fly', 'Fly'], ['cut', 'Cut through']],
    riddles: [
      'She has wings of leaves, an eagle on her arm, and has never been lost: soft to mold, and green.',
      'The leaf wings: more green coils than soft lumps.',
      'The leaf wings: Clay and Vine, with more of the Vine.',
    ],
  },
  {
    id: 'wild-deadfall', squad: 'wild', kind: 'trooper', name: 'Deadfall', mix: { clay: 2, vine: 2, stone: 1 },
    poses: [['letgo', 'Let go'], ['carry', 'Carry'], ['wind', 'Wind up']],
    riddles: [
      'She throws the boulder that blocks the path, and her sloth sleeps through it: soft, green, and something heavy.',
      'The boulder thrower: as much soft as green, and a little of something heavy.',
      'The boulder thrower: Clay and Vine in equal parts, and a little Stone.',
    ],
  },
  {
    id: 'wild-hush', squad: 'wild', kind: 'trooper', name: 'Hush', mix: { clay: 2, vine: 2, wood: 1 },
    poses: [['shoot', 'Turn and shoot'], ['trunk', 'Up the trunk'], ['draw', 'Draw']],
    riddles: [
      'The forest goes quiet just before he shoots, and so does his snake: soft, green, and something from a tree.',
      'The quiet one: as much soft as green, and a little of something from a tree.',
      'The quiet one: Clay and Vine in equal parts, and a little Wood.',
    ],
  },
  {
    id: 'wild-seedkeeper', squad: 'wild', kind: 'trooper', name: 'Seedkeeper', mix: { clay: 1, vine: 2, wood: 1, stone: 1 },
    extras: [['wild-seedkeeper-tree', 'Her lifting tree']],
    poses: [['step', 'Not one step'], ['wake', 'Wake up'], ['rise', 'Rise']],
    riddles: [
      'She knows what every seed wants to be, and her frog is as big as she is: a bit of everything goes in.',
      'The seed knower: soft, green, heavy and from a tree, and the green one most of all.',
      'The seed knower: Clay, Vine, Wood and Stone, with the most Vine.',
    ],
  },
  {
    id: 'wild-hero', squad: 'wild', kind: 'hero', name: 'First Runner', mix: { clay: 5, vine: 3, prism: 1 },
    poses: [['ride', 'Ride the jaguar']],
    riddles: [
      'The oldest runner of all comes down out of the trees on something with spots. It needs something rare and bright.',
      'The rider on the spotted one: lots of soft, plenty of green, and one rare bright crystal.',
      'The rider on the spotted one: lots of Clay, plenty of Vine, and a Prism.',
    ],
  },
  // ---- the Castle Guard (Iron) ----
  {
    id: 'castle-shieldbearer', squad: 'castle', kind: 'trooper', name: 'Shieldbearer', mix: { clay: 3, iron: 2 },
    poses: [['bite', 'Bite'], ['hold', 'Hold'], ['leap', 'Leap']],
    riddles: [
      'Glass serpents burst out of her shield: something soft to mold, and something from the forge.',
      'The serpent shield: more of the soft lumps than the dark bars.',
      'The serpent shield: Clay and Iron, with more of the Clay.',
    ],
  },
  {
    id: 'castle-gatewarden', squad: 'castle', kind: 'trooper', name: 'Gatewarden', mix: { clay: 2, iron: 3 },
    poses: [['nofurther', 'No further'], ['unleash', 'Unleash'], ['pounce', 'Pounce']],
    riddles: [
      'He says "no further", and a glass lion agrees: soft to mold, and from the forge.',
      'The lion\'s friend: more dark bars than soft lumps.',
      'The lion\'s friend: Clay and Iron, with more of the Iron.',
    ],
  },
  {
    id: 'castle-bellringer', squad: 'castle', kind: 'trooper', name: 'Bellringer', mix: { clay: 2, iron: 2, stone: 1 },
    poses: [['windup', 'Wind up'], ['toll', 'Toll'], ['bringdown', 'Bring it down']],
    riddles: [
      'He rings the castle bell on people, and a glass bull charges out of the sound: soft, forged, and something heavy.',
      'The bell swinger: as much soft as forged, and a little of something heavy.',
      'The bell swinger: Clay and Iron in equal parts, and a little Stone.',
    ],
  },
  {
    id: 'castle-wingbow', squad: 'castle', kind: 'trooper', name: 'Wingbow', mix: { clay: 2, iron: 2, wood: 1 },
    poses: [['loosed', 'Loosed'], ['tower', 'From the tower'], ['pluck', 'Pluck']],
    riddles: [
      'Her bow is a pair of glass wings, and every arrow is a feather: soft, forged, and something that once grew.',
      'The bow of wings: as much soft as forged, and a little of something that grew.',
      'The bow of wings: Clay and Iron in equal parts, and a little Wood.',
    ],
  },
  {
    id: 'castle-glassbinder', squad: 'castle', kind: 'trooper', name: 'Glassbinder', mix: { clay: 1, iron: 3, stone: 1 },
    extras: [['castle-glassbinder-doors', 'His two doors']],
    poses: [['fly', 'Fly'], ['storm', 'Shatterstorm'], ['tear', 'Tear it open']],
    riddles: [
      'He made the great window, and a burning bird flies out of his book: mostly forged, and a little soft and heavy.',
      'The window maker: much more forged than anything else, and as much heavy as soft.',
      'The window maker: lots of Iron, with a little Clay and a little Stone.',
    ],
  },
  {
    id: 'castle-hero', squad: 'castle', kind: 'hero', name: 'Glass Queen', mix: { clay: 5, iron: 3, prism: 1 },
    poses: [['ride', 'Ride the dragon']],
    riddles: [
      'The last beast of the great window waited years for the right person. It needs something rare and bright.',
      'The crown and the dragon: lots of soft, plenty of the forge, and one rare bright crystal.',
      'The crown and the dragon: lots of Clay, plenty of Iron, and a Prism.',
    ],
  },
];

const BY_ID = new Map(RECIPES.map((r) => [r.id, r]));
/** A recipe by id, or undefined. */
export const recipeById = (id) => BY_ID.get(id);
/** The recipes that can be found now (their squad is here, and they are not marked later). */
export const openRecipes = () => RECIPES.filter((r) => !r.later && !squadById(r.squad)?.later);
/** A squad's recipes, troopers first. */
export const squadRecipes = (squad) => RECIPES.filter((r) => r.squad === squad);

// ---------- the pictures: the figures' Blender renders cut down to pixels ----------

/** A picture's size in art pixels (a cell of a squad's sheet). */
export const PIC_W = 64;
export const PIC_H = 80;
/** A squad's sheet of pictures: a row per recipe in book order (the later ones left out), a column per pose. */
export const sheetUrl = (squad) => `icons/workshop/${squad}.png`;

/** Where a recipe's pose sits on its squad's sheet: [x, y] in art pixels, or null (no picture). */
export function picCell(recipe, pose = 0) {
  const row = squadRecipes(recipe.squad).filter((r) => !r.later).indexOf(recipe);
  if (row < 0 || recipe.later || pose < 0 || pose >= (recipe.poses?.length || 0)) return null;
  return [pose * PIC_W, row * PIC_H];
}

/** The wood-and-print kits Taylor chose (2026-12-17): in the book as things to come. */
export const KITS_LATER = ['Crank automaton', 'Tabletop pinball', 'Rubber-band car', 'Trebuchet', 'Marble run wall'];

// ---------- a mix on the bench ----------

/** A mix as written ({ id: amount }), only real materials with whole amounts over nothing. */
export function cleanMix(mix) {
  const out = {};
  for (const [id, n] of Object.entries(mix || {})) {
    const v = Math.floor(Number(n));
    if (matById(id) && v > 0) out[id] = v;
  }
  return out;
}
const kinds = (mix) => Object.keys(mix);
const total = (mix) => Object.values(mix).reduce((a, b) => a + b, 0);
const sameMix = (a, b) => kinds(a).length === kinds(b).length && kinds(a).every((k) => a[k] === b[k]);

/** The recipe a mix makes exactly (one that can be found now), or null. */
export function matchMix(mix, recipes = openRecipes()) {
  const m = cleanMix(mix);
  if (!kinds(m).length) return null;
  return recipes.find((r) => r.mix && sameMix(r.mix, m)) || null;
}

/** Whether a kid has the materials for a mix in their jars. */
export const canAfford = (kid, mix) => Object.entries(cleanMix(mix)).every(([id, n]) => jar(kid, id) >= n);

/** How far a mix is from a recipe: every amount apart, added up (a missing kind counts its whole amount). */
export function mixDistance(mix, recipe) {
  const m = cleanMix(mix); const r = recipe.mix;
  const ids = new Set([...kinds(m), ...kinds(r)]);
  let d = 0;
  for (const id of ids) d += Math.abs((m[id] || 0) - (r[id] || 0));
  return d;
}

// ---------- what a kid has found ----------

/** The day a kid found a recipe, or null. */
export const foundOn = (kid, id) => kid?.craft?.found?.[id]?.d || null;
/** Whether a kid has found a recipe. */
export const hasFound = (kid, id) => Boolean(foundOn(kid, id));

/** Marks a recipe found today. True when it is new. */
export function markFound(kid, id, day) {
  if (hasFound(kid, id) || !recipeById(id)) return false;
  kid.craft ||= {};
  kid.craft.found ||= {};
  kid.craft.found[id] = { d: day };
  return true;
}

/** Tries toward a recipe (near misses that pointed at it). */
export const triesToward = (kid, id) => Math.max(0, Math.floor(Number(kid?.craft?.tries?.[id]) || 0));

/** The book's riddle for a recipe: clearer after RIDDLE_STEPS tries toward it. */
export function riddleFor(kid, recipe) {
  const t = triesToward(kid, recipe.id);
  const level = RIDDLE_STEPS.filter((s) => t >= s).length;
  return recipe.riddles[Math.min(level, recipe.riddles.length - 1)];
}

/** How many of a squad's troopers a kid has had printed (kid.craft.made, see "Making it for real"). */
export function troopersMade(kid, squad) {
  return madeList(kid).filter((m) => m.s === 'printed' && m.recipe.squad === squad && m.recipe.kind === 'trooper').length;
}

/** Whether a squad's hero has woken for a kid: HERO_AFTER of its troopers made. */
export const heroAwake = (kid, squad) => troopersMade(kid, squad) >= HERO_AFTER;

/** The recipes a kid can find now: open ones, with a hero only once it has woken. */
export function findable(kid) {
  return openRecipes().filter((r) => r.kind !== 'hero' || heroAwake(kid, r.squad) || hasFound(kid, r.id));
}

// ---------- the bench's guiding ----------

// how the bench names each material in its hints and riddles: never its name, a clue to it
const SAY = {
  clay: { one: 'the soft one', some: 'something soft to mold' },
  stone: { one: 'the heavy one', some: 'something heavier' },
  wood: { one: 'the one that grew', some: 'something that once grew' },
  starmetal: { one: 'the starry one', some: 'something from the stars' },
  ember: { one: 'the glowing one', some: 'something with fire inside' },
  prism: { one: 'the rare bright one', some: 'something rare and bright' },
  iron: { one: 'the hard one', some: 'something hard' },
  seaglass: { one: 'the sea one', some: 'something from the sea' },
  vine: { one: 'the green one', some: 'something green' },
};
export const sayOne = (id) => SAY[id]?.one || 'that one';
export const saySome = (id) => SAY[id]?.some || 'something else';

/**
 * Pairs of materials on the bench that go together in something the kid hasn't found yet: they
 * spark side by side. Returns [[a, b]] in the mix's order.
 */
export function sparks(kid, mix) {
  const ids = kinds(cleanMix(mix));
  const want = findable(kid).filter((r) => !hasFound(kid, r.id));
  const out = [];
  for (let i = 0; i < ids.length; i += 1) {
    for (let j = i + 1; j < ids.length; j += 1) {
      if (want.some((r) => r.mix[ids[i]] && r.mix[ids[j]])) out.push([ids[i], ids[j]]);
    }
  }
  return out;
}

/**
 * What a mix points at: of the things within NEAR of it, one not found yet if there is one (the
 * closest, then the one tried toward most, then book order), else the closest found one; or null.
 */
function nearest(kid, mix) {
  const near = findable(kid).map((r) => ({ r, d: mixDistance(mix, r) })).filter((x) => x.d <= NEAR);
  const pick = (xs) => xs.sort((a, b) => a.d - b.d || triesToward(kid, b.r.id) - triesToward(kid, a.r.id))[0] || null;
  return pick(near.filter((x) => !hasFound(kid, x.r.id))) || pick(near);
}

/** A near miss is at most this far from its recipe. */
export const NEAR = 2;

/**
 * What the bench says when a mix makes nothing: { text, toward } (toward: the recipe it was near,
 * or null). It never names a material: only how the mix went.
 */
export function hintFor(kid, mix) {
  const m = cleanMix(mix);
  if (!kinds(m).length) return { text: 'Put some materials on the bench first.', toward: null };
  if (kinds(m).length === 1) return { text: 'One kind alone just sits there. Try it with something else.', toward: null };
  const near = nearest(kid, m);
  if (!near) return { text: 'Nothing happens. Try a different mix.', toward: null };
  const r = near.r.mix;
  const missing = kinds(r).filter((id) => !m[id]);
  const extra = kinds(m).filter((id) => !r[id]);
  let text;
  if (missing.length && !extra.length) {
    text = missing.includes('prism') ? 'It glows for a moment, then fades. Something rare and bright?' : `It wobbles. ${saySome(missing[0]).replace(/^./, (c) => c.toUpperCase())}?`;
  } else if (extra.length && !missing.length) {
    text = 'So close! Something on the bench doesn\'t belong.';
  } else if (!missing.length && !extra.length) {
    // the same kinds, amounts off: name the one furthest off
    const id = kinds(r).sort((a, b) => Math.abs(m[b] - r[b]) - Math.abs(m[a] - r[a]))[0];
    text = m[id] < r[id] ? `Almost. A little more of ${sayOne(id)}.` : `Almost. A little less of ${sayOne(id)}.`;
  } else {
    text = 'It shifts and settles. Something is not quite right.';
  }
  return { text, toward: hasFound(kid, near.r.id) ? null : near.r };
}

/**
 * One try at the bench (it costs nothing): { found: recipe, isNew } for a mix that makes something,
 * else { hint: text, toward }. A new find is marked; a near miss counts a try toward its recipe.
 */
export function tryMix(kid, mix, day) {
  const r = matchMix(mix, findable(kid));
  if (r) return { found: r, isNew: markFound(kid, r.id, day) };
  const h = hintFor(kid, mix);
  if (h.toward) {
    kid.craft ||= {};
    kid.craft.tries ||= {};
    kid.craft.tries[h.toward.id] = triesToward(kid, h.toward.id) + 1;
  }
  return { hint: h.text, toward: h.toward };
}

/** The total of a mix (for the bench's count). */
export const mixTotal = (mix) => total(cleanMix(mix));

// ---------- making it for real ----------
//
// A kid picks a pose of a thing they have found and asks a grown-up to print it: the jars give up
// the recipe's materials at once, and kid.craft.made[<key>] = { r: recipe, p: pose, d: day asked,
// s: 'ask' } waits on the bench. In Parents › Today the grown-up says Yes (s: 'yes', then the card
// names the print file to take from the project files) or Not now (the materials go back in the jars and the ask goes), and taps
// Printed once it is off the printer (s: 'printed', pd: that day): it moves to the kid's shelf of
// things made, and counts toward waking its squad's hero. Each entry is three levels deep, so it
// syncs as its own field (store.js DEEP) and a delete reaches every device.

/**
 * Where the print files are: the grown-up's own project files, one zip per recipe and pose
 * (Taylor, 2026-12-20: the files are big, so no download link; the card names the file instead).
 */
export const PRINT_FOLDER = 'craft-house › workshop › downloads';
/** The print file for a recipe's pose. */
export const printFile = (recipe, pose) => `${recipe.id}-${pose}.zip`;
/** A recipe's other print files: [[file, words]] (the Stone Shaper's wall). */
export const extraPrints = (recipe) => (recipe.extras || []).map(([file, words]) => [`${file}.zip`, words]);

/** A pose of a recipe by id: [id, name], or null. */
export const poseOf = (recipe, pose) => recipe?.poses?.find((p) => p[0] === pose) || null;

/** Everything a kid has asked for or made, oldest first: [{ key, recipe, p, d, s, pd }]. */
export function madeList(kid) {
  return Object.entries(kid?.craft?.made || {})
    .map(([key, m]) => ({ key, ...m, recipe: recipeById(m?.r) }))
    .filter((m) => m.recipe && ['ask', 'yes', 'printed'].includes(m.s))
    .sort((a, b) => String(a.d).localeCompare(String(b.d)) || a.key.localeCompare(b.key));
}
/** What waits for a grown-up (asked, or said yes to and not printed yet). */
export const waitingList = (kid) => madeList(kid).filter((m) => m.s !== 'printed');
/** What is on the kid's shelf. */
export const printedList = (kid) => madeList(kid).filter((m) => m.s === 'printed');

/** Why a kid can't ask for a print of a recipe's pose yet ('' when they can). */
export function cantMake(kid, recipe, pose) {
  if (!recipe || recipe.later || !hasFound(kid, recipe.id)) return 'not found';
  if (!poseOf(recipe, pose)) return 'no pose';
  if (!canAfford(kid, recipe.mix)) return 'materials';
  return '';
}

/** The materials still missing for a recipe: { id: how many more }. */
export function missingFor(kid, recipe) {
  const out = {};
  for (const [id, n] of Object.entries(recipe?.mix || {})) if (jar(kid, id) < n) out[id] = n - jar(kid, id);
  return out;
}

/** A kid asks for a print: the jars give up the recipe, the ask waits. Returns the entry, or null. */
export function askToMake(kid, recipe, pose, day, key) {
  if (cantMake(kid, recipe, pose) || !key || kid.craft?.made?.[key]) return null;
  for (const [id, n] of Object.entries(recipe.mix)) useMaterial(kid, id, n);
  kid.craft.made ||= {};
  kid.craft.made[key] = { r: recipe.id, p: pose, d: day, s: 'ask' };
  return kid.craft.made[key];
}

/** The grown-up's Yes: the ask is ready to print. */
export function sayYes(kid, key) {
  const m = kid?.craft?.made?.[key];
  if (!m || m.s !== 'ask') return false;
  m.s = 'yes';
  return true;
}

/** The grown-up's Not now: every material goes back in the jars and the ask goes. */
export function sayNotNow(kid, key) {
  const m = kid?.craft?.made?.[key];
  const recipe = recipeById(m?.r);
  if (!m || !recipe || m.s === 'printed') return false;
  for (const [id, n] of Object.entries(recipe.mix)) addMaterial(kid, id, n);
  delete kid.craft.made[key];
  return true;
}

/** Off the printer: it moves to the kid's shelf. */
export function markPrinted(kid, key, day) {
  const m = kid?.craft?.made?.[key];
  if (!m || m.s === 'printed' || !recipeById(m.r)) return false;
  m.s = 'printed';
  m.pd = day;
  return true;
}

/** A squad's page on the shelf: which of its troopers are made, and its hero. */
export function squadShelf(kid, squad) {
  const printed = printedList(kid);
  const troopers = squadRecipes(squad).filter((r) => r.kind === 'trooper' && !r.later);
  const have = troopers.filter((r) => printed.some((m) => m.r === r.id));
  const hero = squadRecipes(squad).find((r) => r.kind === 'hero');
  return { troopers: troopers.length, made: have.length, hero: Boolean(hero && printed.some((m) => m.r === hero.id)) };
}

// ---------- news from brothers and sisters ----------
//
// When a kid finds something new, their brothers and sisters see that something was found and
// one material that was in it, never the whole mix (the plan): the one it needs least of.

/** The one material a sibling's news names for a recipe: the smallest amount, first in the mix. */
export function newsMaterial(recipe) {
  const entries = Object.entries(recipe?.mix || {});
  return entries.reduce((best, e) => (!best || e[1] < best[1] ? e : best), null)?.[0] || null;
}

/** Siblings' finds of the last `days` days, newest first: [{ id, name, r, d, m }] (sibs: [{ id, name, found }]). */
export function siblingNews(sibs, day, days = 7, max = 3) {
  const from = new Date(`${day}T12:00:00Z`);
  from.setUTCDate(from.getUTCDate() - (days - 1));
  const since = from.toISOString().slice(0, 10);
  const out = [];
  for (const s of sibs || []) {
    for (const [r, f] of Object.entries(s?.found || {})) {
      const recipe = recipeById(r);
      if (!recipe || recipe.later || !f?.d || f.d < since || f.d > day) continue;
      out.push({ id: s.id, name: s.name, r, d: f.d, m: newsMaterial(recipe) });
    }
  }
  return out.sort((a, b) => b.d.localeCompare(a.d) || a.name.localeCompare(b.name)).slice(0, max);
}
