// Painting guides for the printed figures, on the Craft House's guide shelf (craftguides.js): one guide
// per figure, and a kid sees a figure's guide once they have made that figure at the workshop bench
// (asked for it, a grown-up said yes, or it is printed: craftrecipes.js madeList). The bench's Made
// tab has a "Paint it" button on each printed figure that opens its guide.
//
// Like the paint test tile's guide, every step has a picture of the figure at that stage:
// icons/paint/<recipe>/<stage>.webp, made from the figure's painted Blender model and a few passes
// of it (white clay for the light, crease shading, edges, one code per paint), so the kids see where
// each step is going: bare, primer, the base colours a group at a time, wash, dry brush, grime (or
// rock and ash, or green copper), the visor and the glow (or the lava, the sea glass, the seeds, the colored glass), and the finished figure from another side.
// The "What you need" card shows the bare print beside the finished one, with the paints to get.
// The methods are common miniature painting ones (the workshop plan's "Figure painting guide"),
// written from general knowledge: try them on a test print first.
//
// A figure's entry in PAINT (made with its pictures, by the guide picture tools in the project's
// craft-house/workshop/tools/paint-guides folder): shot: the pose the pictures show; paints: [[name, hex]]
// for the card's swatches; groups: [{ title, words }] the base colour steps in order (each has its
// picture base1, base2...); edge: the dry brush colour; glow: the glowing bits' colour (Star Rangers).

import { madeList, recipeById } from './craftrecipes.js';
import { MAX_WORDS, wordCount } from './guidekit.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** What each figure is painted with (the swatches are the painted models' own colours). */
export const PAINT = {
  'ranger-rifleman': {
    shot: 'Fire', edge: 'white', glow: 'light blue, crystals purple',
    paints: [['white', '#f4f2ec'], ['silver', '#b9bdc3'], ['blue', '#3e6cb4'], ['red', '#c23a2e'], ['gold', '#c8a24c'], ['dark grey', '#4b4b4d'], ['black', '#222222'], ['grey', '#9a95a3'], ['light blue', '#9fe8f0'], ['purple', '#c58af0']],
    groups: [
      { title: 'Big parts', words: 'Suit and helmet white, armour and rifle silver. Thin coats, like milk.' },
      { title: 'Small parts', words: 'Gloves and boots blue, stripes red, rings and badges gold. Small brush.' },
      { title: 'More small parts', words: 'Boots and pack dark grey, visor black. Glowing bits white for now.' },
      { title: 'The base', words: 'Paint the base and its craters grey.' },
    ],
  },
  'ranger-veteran': {
    shot: 'Hold the line', edge: 'light grey', glow: 'light blue, the eye orange',
    paints: [['grey-green', '#76806a'], ['khaki', '#a89f7c'], ['light grey', '#c4c4c0'], ['red-brown', '#7a3b2e'], ['blue-grey', '#5f6f8a'], ['dark grey', '#4b4b4d'], ['red', '#c23a2e'], ['silver', '#b9bdc3'], ['gold', '#c8a24c'], ['cream', '#e6d9b0'], ['black', '#222222'], ['grey', '#9a95a3'], ['light blue', '#9fe8f0'], ['orange', '#f0a060']],
    groups: [
      { title: 'Big parts', words: 'Armour grey-green, suit khaki, helmet light grey, cloak red-brown. Thin coats.' },
      { title: 'Small parts', words: 'Gloves blue-grey, collar and boots dark grey, pouches khaki. Use a small brush.' },
      { title: 'More small parts', words: 'Bands red, pistol silver, buttons gold, bandage cream, visor black. Glowing bits white.' },
      { title: 'The base', words: 'Paint the base and its craters grey.' },
    ],
  },
  'ranger-heavy': {
    shot: 'Advance', edge: 'white', glow: 'light blue',
    paints: [['white', '#f4f2ec'], ['silver', '#b9bdc3'], ['blue', '#3e6cb4'], ['red', '#c23a2e'], ['gold', '#c8a24c'], ['dark grey', '#4b4b4d'], ['black', '#222222'], ['grey', '#9a95a3'], ['light blue', '#9fe8f0']],
    groups: [
      { title: 'Big parts', words: 'Suit and helmet white, armour and cannon silver. Thin coats, like milk.' },
      { title: 'Small parts', words: 'Gloves and belts blue, chest plate red, dish and rivets gold. Small brush.' },
      { title: 'More small parts', words: 'Boots and pack bits dark grey, visor black. Glowing bits white for now.' },
      { title: 'The base', words: 'Paint the base and its craters grey.' },
    ],
  },
  'ranger-sharpshooter': {
    shot: 'Stand and aim', edge: 'light grey', glow: 'light blue, crystals purple',
    paints: [['black', '#222222'], ['grey', '#9a95a3'], ['blue', '#3e6cb4'], ['light blue', '#9fe8f0'], ['red', '#c23a2e'], ['silver', '#b9bdc3'], ['dark grey', '#4b4b4d'], ['gold', '#c8a24c'], ['purple', '#c58af0'], ['light grey', '#c4c4c0']],
    groups: [
      { title: 'Big parts', words: 'Suit and helmet black, armour plates grey. Thin the paint like milk.' },
      { title: 'Small parts', words: 'Gloves and pads blue, shoulder light blue, stripes red, cape grey.' },
      { title: 'More small parts', words: 'Rifle silver, grips dark grey, badges and visor gold. Glowing bits white.' },
      { title: 'The base', words: 'Paint the base and its craters grey.' },
    ],
  },
  'ranger-engineer': {
    shot: 'Advance', edge: 'white', glow: 'light blue, the lights red',
    paints: [['white', '#f4f2ec'], ['silver', '#b9bdc3'], ['yellow', '#f2c511'], ['blue', '#3e6cb4'], ['red', '#c23a2e'], ['dark grey', '#4b4b4d'], ['gold', '#c8a24c'], ['black', '#222222'], ['grey', '#9a95a3'], ['light blue', '#9fe8f0']],
    groups: [
      { title: 'Big parts', words: 'Suit and helmet white, armour and pistol silver. Thin coats, like milk.' },
      { title: 'Small parts', words: 'Hard hat and stripes yellow, gloves and boots blue, pads red. Small brush.' },
      { title: 'More small parts', words: 'Mines and gadgets dark grey, rings gold, visor black. Glowing bits white.' },
      { title: 'The base', words: 'Paint the base and its craters grey.' },
    ],
  },
  'ranger-hero': {
    shot: 'Ride', edge: 'light grey', glow: 'pale yellow, crystals purple',
    paints: [['dark purple', '#4a3a7a'], ['purple-grey', '#6a5f82'], ['lilac', '#a99bc2'], ['bone', '#d8cfb8'], ['dark red', '#7a2622'], ['white', '#f4f2ec'], ['silver', '#b9bdc3'], ['blue', '#3e6cb4'], ['red', '#c23a2e'], ['brown', '#7b5233'], ['gold', '#c8a24c'], ['dark grey', '#4b4b4d'], ['black', '#222222'], ['grey', '#9a95a3'], ['pale yellow', '#f6efb0'], ['purple', '#b07ae8'], ['light grey', '#c4c4c0']],
    groups: [
      { title: 'The worm', words: 'Worm dark purple, armour plates purple-grey, belly bands lilac. Thin coats, like milk.' },
      { title: 'The worm\'s teeth', words: 'Teeth and spikes bone, mouth dark red. Glowing eyes and bulbs white.' },
      { title: 'The rider', words: 'Rider\'s suit and helmet white, lance silver, gloves blue, stripes red.' },
      { title: 'The rider\'s gear', words: 'Saddle and straps brown, scarf red, rings gold, grips dark grey, visor black.' },
      { title: 'The base', words: 'Paint the base and its craters grey.' },
    ],
  },
  'ember-warrior': {
    shot: 'Brace', edge: 'light grey',
    paints: [['dark grey', '#4b4b4d'], ['grey-brown', '#7a6e66'], ['black', '#222222'], ['bronze', '#9c7440'], ['brown', '#7b5233'], ['red', '#c23a2e'], ['yellow', '#f2c511'], ['orange', '#f08a30'], ['light grey', '#c4c4c0']],
    groups: [
      { title: 'Big parts', words: 'Rock armour dark grey, skin grey-brown, cape black. Thin coats, like milk.' },
      { title: 'Small parts', words: 'Blade and shield rim bronze, straps and spear brown, sash and crest red.' },
      { title: 'The base', words: 'Paint the base rock dark grey. Leave the lava black for now.' },
    ],
  },
  'ember-flamecaller': {
    shot: 'Command', edge: 'light grey',
    paints: [['black', '#222222'], ['dark grey', '#4b4b4d'], ['grey-brown', '#7a6e66'], ['light grey', '#c4c4c0'], ['bronze', '#9c7440'], ['brown', '#7b5233'], ['red-brown', '#7a3b2e'], ['yellow', '#f2c511'], ['orange', '#f08a30'], ['red', '#c23a2e']],
    groups: [
      { title: 'Big parts', words: 'Robe and trousers black, rock armour and staff dark grey, hood grey-brown. Thin coats.' },
      { title: 'Small parts', words: 'Hands grey-brown, braids light grey, staff head and necklace bronze. Small brush.' },
      { title: 'More small parts', words: 'Boots and belt brown, sash and beads red-brown.' },
      { title: 'The base', words: 'Paint the base rock dark grey. Leave the lava black for now.' },
    ],
  },
  'ember-hauler': {
    shot: 'Haul', edge: 'light grey',
    paints: [['dark grey', '#4b4b4d'], ['grey-brown', '#7a6e66'], ['black', '#222222'], ['bronze', '#9c7440'], ['brown', '#7b5233'], ['bone', '#d8cfb8'], ['red', '#c23a2e'], ['tan', '#c3a57a'], ['yellow', '#f2c511'], ['orange', '#f08a30'], ['light grey', '#c4c4c0']],
    groups: [
      { title: 'Big parts', words: 'Rock armour and cannon dark grey, skin grey-brown, trousers black. Thin coats, like milk.' },
      { title: 'Small parts', words: 'Cannon rings bronze, straps brown, tusks bone, sash red, pot tan. Small brush.' },
      { title: 'The base', words: 'Paint the base rock dark grey. Leave the lava black for now.' },
    ],
  },
  'ember-stalker': {
    shot: 'Loose an arrow', edge: 'light grey',
    paints: [['grey', '#9a95a3'], ['dark grey', '#4b4b4d'], ['black', '#222222'], ['grey-brown', '#7a6e66'], ['bronze', '#9c7440'], ['brown', '#7b5233'], ['red', '#c23a2e'], ['yellow', '#f2c511'], ['orange', '#f08a30'], ['light grey', '#c4c4c0']],
    groups: [
      { title: 'Big parts', words: 'Cloak and hood grey, rock armour dark grey, trousers and boots black. Thin coats.' },
      { title: 'Small parts', words: 'Hands grey-brown, bow black, bow tips bronze, straps and arrow brown, sash red.' },
      { title: 'The base', words: 'Paint the base rock dark grey. Leave the lava black for now.' },
    ],
  },
  'ember-shaper': {
    shot: 'Raise a wall', edge: 'light grey',
    paints: [['dark grey', '#4b4b4d'], ['brown', '#7b5233'], ['black', '#222222'], ['grey-brown', '#7a6e66'], ['tan', '#c3a57a'], ['bronze', '#9c7440'], ['red', '#c23a2e'], ['yellow', '#f2c511'], ['orange', '#f08a30'], ['light grey', '#c4c4c0']],
    groups: [
      { title: 'Big parts', words: 'Rock armour and mask dark grey, apron brown, shirt and trousers black. Thin coats.' },
      { title: 'Small parts', words: 'Hands grey-brown, rope tan, boots and belt brown, buckles bronze, sash red.' },
      { title: 'The base', words: 'Paint the base and the rock pillar dark grey. Leave the lava black.' },
    ],
  },
  'ember-hero': {
    shot: 'Stride and roar', edge: 'light grey',
    paints: [['dark brown', '#47301f'], ['dark grey', '#4b4b4d'], ['bone', '#d8cfb8'], ['red', '#c23a2e'], ['grey-brown', '#7a6e66'], ['black', '#222222'], ['brown', '#7b5233'], ['bronze', '#9c7440'], ['yellow', '#f2c511'], ['orange', '#f08a30'], ['light grey', '#c4c4c0']],
    groups: [
      { title: 'The T. rex', words: 'T. rex hide dark brown, rock armour dark grey. Thin coats, like milk.' },
      { title: 'Teeth, claws and crest', words: 'Teeth bone, claws dark grey, crest red. Leave the mouth black for now.' },
      { title: 'The Ash King', words: 'King\'s skin grey-brown, mask black, sash red, saddle brown, bands bronze.' },
      { title: 'The base', words: 'Paint the base rock dark grey. Leave the lava black for now.' },
    ],
  },
  'tide-harpooner': {
    shot: 'Fire', edge: 'bone',
    paints: [['copper', '#b5683a'], ['dark blue', '#2c3d6b'], ['ochre', '#b98426'], ['yellow', '#f2c511'], ['brass', '#c9a24a'], ['skin tone', '#c08a6a'], ['bone', '#d8cfb8'], ['brown', '#7b5233'], ['black', '#222222'], ['dark grey', '#4b4b4d'], ['grey-brown', '#7a6e66'], ['blue', '#4a9fc0'], ['white', '#f4f2ec'], ['blue-green', '#5fe0d0'], ['green', '#2f6b5a']],
    groups: [
      { title: 'Big parts', words: 'Helmet and gun copper, trousers dark blue, jacket ochre. Thin coats, like milk.' },
      { title: 'Small parts', words: 'Cuffs yellow, wheel and rings brass, skin any tone you like. Small brush.' },
      { title: 'More small parts', words: 'Ropes and teeth bone, straps brown, boots black, iron bits dark grey. Harpoon white.' },
      { title: 'The base', words: 'Planks grey-brown, posts dark grey. Water blue, unless it is see-through.' },
    ],
  },
  'tide-captain': {
    shot: 'Hold the pier', edge: 'bone',
    paints: [['ochre', '#b98426'], ['dark blue', '#2c3d6b'], ['black', '#222222'], ['copper', '#b5683a'], ['yellow', '#f2c511'], ['brass', '#c9a24a'], ['skin tone', '#c08a6a'], ['grey', '#9a95a3'], ['light grey', '#c4c4c0'], ['brown', '#7b5233'], ['bone', '#d8cfb8'], ['dark grey', '#4b4b4d'], ['grey-brown', '#7a6e66'], ['blue', '#4a9fc0'], ['white', '#f4f2ec'], ['blue-green', '#5fe0d0'], ['green', '#2f6b5a']],
    groups: [
      { title: 'Big parts', words: 'Coat ochre, trousers and sweater dark blue, boots black. Thin coats, like milk.' },
      { title: 'Small parts', words: 'Lantern and sword guard copper, hat brim yellow, buckle and rims brass.' },
      { title: 'Face, beard and hands', words: 'Skin any tone you like, beard grey, moustache light grey. Glass white.' },
      { title: 'More small parts', words: 'Belt and grip brown, ropes bone, iron bits dark grey. Tiny brush.' },
      { title: 'The base', words: 'Planks grey-brown, posts dark grey. Water blue, unless it is see-through.' },
    ],
  },
  'tide-diver': {
    shot: 'Anchor blast', edge: 'bone',
    paints: [['copper', '#b5683a'], ['light brown', '#a8967a'], ['brass', '#c9a24a'], ['dark grey', '#4b4b4d'], ['brown', '#7b5233'], ['bone', '#d8cfb8'], ['skin tone', '#c08a6a'], ['grey-brown', '#7a6e66'], ['white', '#f4f2ec'], ['blue', '#4a9fc0'], ['blue-green', '#5fe0d0'], ['green', '#2f6b5a']],
    groups: [
      { title: 'Big parts', words: 'Diving armour and claw copper, trousers light brown. Thin coats, like milk.' },
      { title: 'Small parts', words: 'Rings, rivets and buckles brass, chain and anchor dark grey. Small brush.' },
      { title: 'More small parts', words: 'Straps and boots brown, ropes bone, skin any tone you like. Windows white.' },
      { title: 'The base and the splash', words: 'Planks grey-brown, barnacles white. Water blue, unless it is see-through.' },
    ],
  },
  'tide-lookout': {
    shot: 'Kneel', edge: 'bone',
    paints: [['ochre', '#b98426'], ['dark blue', '#2c3d6b'], ['brown', '#7b5233'], ['brass', '#c9a24a'], ['bone', '#d8cfb8'], ['skin tone', '#c08a6a'], ['cream', '#e6d9b0'], ['dark brown', '#47301f'], ['dark grey', '#4b4b4d'], ['grey-brown', '#7a6e66'], ['blue', '#4a9fc0'], ['white', '#f4f2ec'], ['blue-green', '#5fe0d0'], ['green', '#2f6b5a']],
    groups: [
      { title: 'Big parts', words: 'Hood and cape ochre, sweater dark blue, trousers brown. Thin coats, like milk.' },
      { title: 'Small parts', words: 'Scope and rings brass, rifle barrel bone, skin any tone you like.' },
      { title: 'More small parts', words: 'Ropes and leg wraps cream, straps and boots dark brown, iron dark grey.' },
      { title: 'The base', words: 'Planks grey-brown, posts dark grey. Water blue, unless it is see-through.' },
    ],
  },
  'tide-wavewright': {
    shot: 'Raise the wave', edge: 'bone',
    paints: [['copper', '#b5683a'], ['dark blue', '#2c3d6b'], ['ochre', '#b98426'], ['brass', '#c9a24a'], ['brown', '#7b5233'], ['red', '#c23a2e'], ['bone', '#d8cfb8'], ['black', '#222222'], ['skin tone', '#c08a6a'], ['grey-brown', '#7a6e66'], ['blue', '#4a9fc0'], ['white', '#f4f2ec'], ['blue-green', '#5fe0d0'], ['green', '#2f6b5a']],
    groups: [
      { title: 'Big parts', words: 'Shell helmet and pipes copper, sweater dark blue, apron ochre. Thin coats.' },
      { title: 'Small parts', words: 'Gauntlet and rings brass, straps brown, valve wheel red. Small brush.' },
      { title: 'More small parts', words: 'Teeth and ropes bone, boots black, skin any tone. Lamp and tank white.' },
      { title: 'The base and the wave', words: 'Planks grey-brown. Wave blue with white foam, unless it is see-through.' },
    ],
  },
  'tide-hero': {
    shot: 'Ride the kraken', edge: 'bone',
    paints: [['dark purple', '#5a2b46'], ['pink', '#d9a08f'], ['brass', '#c9a24a'], ['copper', '#b5683a'], ['ochre', '#b98426'], ['yellow', '#f2c511'], ['dark blue', '#2c3d6b'], ['grey', '#9a95a3'], ['skin tone', '#c08a6a'], ['bone', '#d8cfb8'], ['brown', '#7b5233'], ['dark grey', '#4b4b4d'], ['grey-brown', '#7a6e66'], ['blue', '#4a9fc0'], ['white', '#f4f2ec'], ['blue-green', '#5fe0d0'], ['green', '#2f6b5a']],
    groups: [
      { title: 'The kraken', words: 'Kraken dark purple, suckers and the undersides pink. Thin coats, like milk.' },
      { title: 'The lighthouse lamp', words: 'Lamp cage and roof brass and copper. Lamp glass and glowing eyes white.' },
      { title: 'The Keeper', words: 'Coat ochre, collar yellow, trousers dark blue, braid grey, skin any tone.' },
      { title: 'Ropes and wreckage', words: 'Ropes, beak bone, wood brown, chains, boots dark grey, sea horse blue-green.' },
      { title: 'The base', words: 'Planks grey-brown, the sea blue, foam and barnacles white. Leave see-through parts.' },
    ],
  },
  'wild-outrunner': {
    shot: 'Flat out', edge: 'bone',
    paints: [['leaf green', '#3f7d2c'], ['brown', '#7b5233'], ['yellow', '#e8ae1c'], ['skin tone', '#c08a6a'], ['dark brown', '#47301f'], ['red-brown', '#8a4a2a'], ['cream', '#e6d9b0'], ['brass', '#c9a24a'], ['pink', '#e0568c'], ['white', '#f4f2ec'], ['black-brown', '#33251c'], ['moss green', '#7a8f2e'], ['orange', '#d9772b'], ['yellow-green', '#b4e61e'], ['bone', '#d8cfb8']],
    groups: [
      { title: 'Big parts', words: 'Jacket and plant leaf green, trousers brown, sash yellow. Thin coats, like milk.' },
      { title: 'Skin, hair and fur', words: 'Skin any tone you like, hair dark brown, the animal red-brown and cream.' },
      { title: 'Wood and small parts', words: 'Bark armor red-brown, wraps cream, straps brown, buckles brass, flower pink. Seeds white.' },
      { title: 'The base', words: 'Bark dark brown, soil black-brown, moss and leaves green, mushrooms orange.' },
    ],
  },
  'wild-trailbreaker': {
    shot: 'This way', edge: 'bone',
    paints: [['leaf green', '#3f7d2c'], ['brown', '#7b5233'], ['yellow', '#e8ae1c'], ['skin tone', '#c08a6a'], ['dark brown', '#47301f'], ['dark grey', '#4b4b4d'], ['tan', '#c49a63'], ['black-brown', '#33251c'], ['brass', '#c9a24a'], ['red-brown', '#8a4a2a'], ['pink', '#e0568c'], ['white', '#f4f2ec'], ['moss green', '#7a8f2e'], ['orange', '#d9772b'], ['yellow-green', '#b4e61e'], ['bone', '#d8cfb8']],
    groups: [
      { title: 'Big parts', words: 'Leaf wings and vest leaf green, trousers brown, sash yellow. Thin coats, like milk.' },
      { title: 'Skin, hair and eagle', words: 'Skin any tone you like, hair dark brown. Eagle dark grey, feet yellow.' },
      { title: 'Wood and small parts', words: 'Pole tan, blade black-brown, its edge brass, bark armor red-brown, flower pink. Seeds white.' },
      { title: 'The base', words: 'Bark dark brown, soil black-brown, moss and leaves green, mushrooms orange.' },
    ],
  },
  'wild-deadfall': {
    shot: 'Let go', edge: 'bone',
    paints: [['leaf green', '#3f7d2c'], ['brown', '#7b5233'], ['yellow', '#e8ae1c'], ['grey', '#9a95a3'], ['skin tone', '#c08a6a'], ['dark brown', '#47301f'], ['tan', '#c49a63'], ['cream', '#e6d9b0'], ['red-brown', '#8a4a2a'], ['pink', '#e0568c'], ['white', '#f4f2ec'], ['black-brown', '#33251c'], ['moss green', '#7a8f2e'], ['orange', '#d9772b'], ['yellow-green', '#b4e61e'], ['bone', '#d8cfb8']],
    groups: [
      { title: 'Big parts', words: 'Vest leaf green, trousers brown, sash yellow, stone fist and boulder grey. Thin coats.' },
      { title: 'Skin, hair and sloth', words: 'Skin any tone you like, hair dark brown, sloth tan with a cream face.' },
      { title: 'Wood and small parts', words: 'Bark armor red-brown, ropes and wraps cream, straps brown, flower pink. Seeds white.' },
      { title: 'The base and the leaves', words: 'Bark dark brown, soil black-brown, moss and leaves green, old leaves orange.' },
    ],
  },
  'wild-hush': {
    shot: 'Turn and shoot', edge: 'bone',
    paints: [['bright green', '#4fa83a'], ['brown', '#7b5233'], ['yellow', '#e8ae1c'], ['skin tone', '#c08a6a'], ['dark brown', '#47301f'], ['cream', '#e6d9b0'], ['tan', '#c49a63'], ['leaf green', '#3f7d2c'], ['orange', '#d9772b'], ['pink', '#e0568c'], ['white', '#f4f2ec'], ['black-brown', '#33251c'], ['moss green', '#7a8f2e'], ['yellow-green', '#b4e61e'], ['bone', '#d8cfb8']],
    groups: [
      { title: 'Big parts', words: 'Snake and scaly arms bright green, trousers brown, sash yellow. Thin coats, like milk.' },
      { title: 'Skin and snake face', words: 'Skin any tone, beard dark brown. Snake belly and teeth cream, horns tan.' },
      { title: 'Cloak and crossbow', words: 'Cloak leaves green, some orange. Crossbow tan, straps brown, flower pink. Seeds white.' },
      { title: 'The base', words: 'Bark dark brown, soil black-brown, moss and leaves green, mushrooms orange.' },
    ],
  },
  'wild-seedkeeper': {
    shot: 'Not one step', edge: 'bone',
    paints: [['bright green', '#4fa83a'], ['leaf green', '#3f7d2c'], ['brown', '#7b5233'], ['yellow', '#e8ae1c'], ['skin tone', '#c08a6a'], ['grey', '#9a95a3'], ['orange', '#d9772b'], ['blue', '#3f7fc4'], ['red', '#c23a2e'], ['tan', '#c49a63'], ['pink', '#e0568c'], ['white', '#f4f2ec'], ['dark brown', '#47301f'], ['black-brown', '#33251c'], ['moss green', '#7a8f2e'], ['red-brown', '#8a4a2a'], ['yellow-green', '#b4e61e'], ['bone', '#d8cfb8']],
    groups: [
      { title: 'Big parts', words: 'Frog bright green, vest leaf green, trousers brown, sash yellow. Thin coats, like milk.' },
      { title: 'Skin, hair and frog', words: 'Skin any tone, hair grey. Frog toes orange, sides blue, eyes red.' },
      { title: 'Wood and small parts', words: 'Staff and gourds tan, straps brown, flower pink. Antlers and seeds white.' },
      { title: 'The base and the thorns', words: 'Bark dark brown, soil black-brown, moss green. Brambles moss green, thorns red-brown.' },
    ],
  },
  'wild-hero': {
    shot: 'Ride the jaguar', edge: 'bone',
    paints: [['golden brown', '#c98a35'], ['cream', '#e6d9b0'], ['black-brown', '#33251c'], ['pink', '#e0568c'], ['red', '#c23a2e'], ['gold', '#dba520'], ['skin tone', '#c08a6a'], ['white', '#f4f2ec'], ['leaf green', '#3f7d2c'], ['brown', '#7b5233'], ['orange', '#d9772b'], ['tan', '#c49a63'], ['dark brown', '#47301f'], ['grey', '#9a95a3'], ['moss green', '#7a8f2e'], ['yellow-green', '#b4e61e'], ['bone', '#d8cfb8']],
    groups: [
      { title: 'The jaguar', words: 'Fur golden brown, belly and chin cream. Thin coats, like milk.' },
      { title: 'Spots and face', words: 'Spots black-brown, nose pink, tongue red, teeth cream, eyes gold. Tiny brush.' },
      { title: 'The First Runner', words: 'Skin any tone you like, hair and beard white, vest leaf green, trousers brown.' },
      { title: 'Leaves, horns and sword', words: 'Leaf mane green, some orange. Horns tan, sword dark brown. Glowing spots white.' },
      { title: 'The base', words: 'Stones grey, roots dark brown, soil black-brown, moss green.' },
    ],
  },
  'castle-gatewarden': {
    shot: 'No further', edge: 'silver',
    paints: [['black', '#222222'], ['dark blue', '#2c3d6b'], ['bronze', '#a5712f'], ['silver', '#b9bcc4'], ['white', '#f4f2ec'], ['skin tone', '#c08a6a'], ['dark brown', '#47301f'], ['grey', '#9a95a3'], ['brown', '#7b5233'], ['dark grey', '#4b4b4d'], ['green', '#2f6b5a'], ['amber ink', '#f5a01c'], ['red ink', '#d8263a'], ['violet ink', '#7a3fd0'], ['blue ink', '#2f9bdc']],
    groups: [
      { title: 'Black iron', words: 'Armor, gloves and trousers black, with a drop of blue. Thin coats, like milk.' },
      { title: 'Cloth and bronze', words: 'Cape dark blue. Sword guard, buckle and rims bronze. Blade edges silver. Glass white.' },
      { title: 'Face, beard and belts', words: 'Skin any tone, hair and beard dark brown with grey streaks. Belts brown.' },
      { title: 'The base', words: 'Stones grey, some darker. Dark brown in the gaps.' },
    ],
  },
  'castle-shieldbearer': {
    shot: 'Bite', edge: 'silver',
    paints: [['black', '#222222'], ['dark blue', '#2c3d6b'], ['blue-green', '#3d7f86'], ['bronze', '#a5712f'], ['silver', '#b9bcc4'], ['white', '#f4f2ec'], ['skin tone', '#c08a6a'], ['red-brown', '#8a4a2a'], ['dark brown', '#47301f'], ['brown', '#7b5233'], ['grey', '#9a95a3'], ['dark grey', '#4b4b4d'], ['green', '#2f6b5a'], ['amber ink', '#f5a01c'], ['red ink', '#d8263a'], ['violet ink', '#7a3fd0'], ['blue ink', '#2f9bdc']],
    groups: [
      { title: 'Black iron', words: 'Armor, shield and trousers black, with a drop of blue. Thin coats, like milk.' },
      { title: 'Scales, cloth and bronze', words: 'Arm scales blue-green, cloth dark blue, rims bronze, spear tip silver. Glass white.' },
      { title: 'Face, hair and wood', words: 'Skin any tone you like, hair red-brown. Spear shaft dark brown, belts brown.' },
      { title: 'The base', words: 'Stones grey, some darker. Dark brown in the gaps.' },
    ],
  },
  'castle-bellringer': {
    shot: 'Wind up', edge: 'silver',
    paints: [['black', '#222222'], ['dark blue', '#2c3d6b'], ['bronze', '#a5712f'], ['silver', '#b9bcc4'], ['white', '#f4f2ec'], ['skin tone', '#c08a6a'], ['bone', '#d8cfb8'], ['brown', '#7b5233'], ['dark brown', '#47301f'], ['grey', '#9a95a3'], ['dark grey', '#4b4b4d'], ['green', '#2f6b5a'], ['amber ink', '#f5a01c'], ['red ink', '#d8263a'], ['violet ink', '#7a3fd0'], ['blue ink', '#2f9bdc']],
    groups: [
      { title: 'Black iron', words: 'Helmet, armor and trousers black, with a drop of blue. Thin coats, like milk.' },
      { title: 'The bell', words: 'Bell and rims bronze, nose ring silver, torn cloth dark blue. Glass white.' },
      { title: 'Skin, horns and rope', words: 'Skin any tone you like, horns and rope bone, straps brown, hair dark brown.' },
      { title: 'The base', words: 'Stones grey, some darker. Dark brown in the gaps.' },
    ],
  },
  'castle-wingbow': {
    shot: 'Loosed', edge: 'silver',
    paints: [['black', '#222222'], ['dark blue', '#2c3d6b'], ['bronze', '#a5712f'], ['silver', '#b9bcc4'], ['white', '#f4f2ec'], ['skin tone', '#c08a6a'], ['golden brown', '#c98a35'], ['cream', '#e6d9b0'], ['brown', '#7b5233'], ['grey', '#9a95a3'], ['dark grey', '#4b4b4d'], ['green', '#2f6b5a'], ['amber ink', '#f5a01c'], ['red ink', '#d8263a'], ['violet ink', '#7a3fd0'], ['blue ink', '#2f9bdc']],
    groups: [
      { title: 'Black iron', words: 'Armor, iron feathers and trousers black, with a drop of blue. Thin coats.' },
      { title: 'Crest and bronze', words: 'Crest and cloth dark blue, helmet rims bronze, claws silver. Glass white.' },
      { title: 'Face, braid and string', words: 'Skin any tone you like, braid golden brown, bowstring cream, belts brown.' },
      { title: 'The base', words: 'Stones grey, some darker. Dark brown in the gaps.' },
    ],
  },
  'castle-glassbinder': {
    shot: 'Fly', edge: 'silver',
    paints: [['dark blue', '#2c3d6b'], ['black', '#222222'], ['silver', '#b9bcc4'], ['bronze', '#a5712f'], ['white', '#f4f2ec'], ['skin tone', '#c08a6a'], ['brown', '#7b5233'], ['grey', '#9a95a3'], ['dark grey', '#4b4b4d'], ['green', '#2f6b5a'], ['amber ink', '#f5a01c'], ['red ink', '#d8263a'], ['violet ink', '#7a3fd0'], ['blue ink', '#2f9bdc']],
    groups: [
      { title: 'Robe and iron', words: 'Robe dark blue, armor, trousers and boots black. Thin coats, like milk.' },
      { title: 'Chain, book and bronze', words: 'Chain silver, book corners and rims bronze. Pages and glass feathers white.' },
      { title: 'Face, beard and belts', words: 'Skin any tone you like, hair and beard black, belts brown. Tiny brush.' },
      { title: 'The base', words: 'Stones grey, some darker. Dark brown in the gaps.' },
    ],
  },
  'castle-hero': {
    shot: 'Ride the dragon', edge: 'silver',
    paints: [['black', '#222222'], ['dark blue', '#2c3d6b'], ['bone', '#d8cfb8'], ['silver', '#b9bcc4'], ['white', '#f4f2ec'], ['skin tone', '#c08a6a'], ['dark brown', '#47301f'], ['bronze', '#a5712f'], ['grey', '#9a95a3'], ['dark grey', '#4b4b4d'], ['green', '#2f6b5a'], ['amber ink', '#f5a01c'], ['red ink', '#d8263a'], ['violet ink', '#7a3fd0'], ['blue ink', '#2f9bdc']],
    groups: [
      { title: 'The dragon', words: 'Scales black with a drop of blue, horns and claws bone. Thin coats.' },
      { title: 'Wings and teeth', words: 'Wing bones and the lead lines black, teeth silver. Every pane of glass white.' },
      { title: 'The Queen', words: 'Skin any tone you like, hair dark brown, cloth dark blue, crown bronze.' },
      { title: 'The base', words: 'Tower stones grey, some darker. Dark brown in the gaps.' },
    ],
  },
};

// the steps that are the same for a whole squad, its guides' last words in the shelf's blurb, and its badge
const SQUAD = {
  rangers: {
    end: 'ranger with a glass visor',
    badge: { cloth: '#2b4a7a', pic: ['...RW', '..RR.', '.SS..', 'SS...', 'S....'], pal: { R: '#e8484f', W: '#ffffff', S: '#c9a66b' } },
    prime: 'A grown-up sprays light grey primer outside, or brush on white gesso.',
    after: (p) => [
      { key: 'grime', title: 'Scuffs and grime', words: 'Sponge dark brown on the corners. Streak grime down. Dust the boots tan.' },
      { key: 'visor', title: 'A glass visor', words: 'Dark at the top, lighter at the bottom. Then one tiny white dot.' },
      { key: 'detail', title: 'Glowing bits', words: `Glowing bits: ${p.glow} over the white. Then glaze around them.` },
      { key: 'done', title: 'Varnish, and done!', words: 'A grown-up sprays matte varnish. Then gloss on the visor only.' },
    ],
  },
  ember: {
    end: 'clan fighter with glowing lava',
    badge: { cloth: '#3a2620', pic: ['...OY', '..OO.', '.WW..', 'WW...', 'W....'], pal: { O: '#ff8c32', Y: '#ffd43b', W: '#c9a66b' } },
    prime: 'A grown-up sprays black primer outside, or brush on black gesso.',
    after: () => [
      { key: 'grime', title: 'Rock, soot and ash', words: 'Sponge grey on the rock. Smudge soot near the lava. Dust the base.' },
      { key: 'detail', title: 'Make the lava glow', words: 'Cracks yellow, orange along their edges, then a thin red glaze beside them.' },
      { key: 'done', title: 'Varnish, and done!', words: 'A grown-up sprays matte varnish. A dot of gloss makes the lava shine.' },
    ],
  },
  tide: {
    end: 'sailor of the Tide Watch with glowing sea glass',
    badge: { cloth: '#0f4c52', pic: ['...GP', '..GG.', '.WW..', 'WW...', 'W....'], pal: { G: '#38d9a9', P: '#e6fcf5', W: '#c9a66b' } },
    clean: 'Snap off supports, sand bumps, wash, dry. Keep the see-through parts off until last.',
    prime: 'A grown-up sprays light grey primer outside, or brush on white gesso.',
    after: () => [
      { key: 'grime', title: 'Green copper and salt', words: 'Watery green in the copper\'s creases. Dab a little white salt on the boots.' },
      { key: 'detail', title: 'Make the sea glass glow', words: 'Glass blue-green, nearly white in the middle. Thin blue-green glaze on parts nearby.' },
      { key: 'done', title: 'Varnish, and done!', words: 'A grown-up sprays matte varnish. Then gloss on the water and the glass.' },
    ],
  },
  wild: {
    end: 'Wild Runner with glowing seeds',
    badge: { cloth: '#2f5420', pic: ['...GP', '..GG.', '.WW..', 'WW...', 'W....'], pal: { G: '#b4e61e', P: '#f7ffd6', W: '#c9a66b' } },
    clean: 'Snap off supports, sand bumps, wash, dry. Keep the see-through parts off until last.',
    prime: 'A grown-up sprays light grey primer outside, or brush on white gesso.',
    after: () => [
      { key: 'grime', title: 'Mud and scratches', words: 'Dab tan mud on boots and trousers. Pick out the scratches with bone.' },
      { key: 'detail', title: 'Make the seeds glow', words: 'Seeds and light yellow-green, nearly white in the middle. Thin green glaze nearby.' },
      { key: 'done', title: 'Varnish, and done!', words: 'A grown-up sprays matte varnish. Then gloss on the glowing parts and eyes.' },
    ],
  },
  castle: {
    end: 'knight of the Castle Guard with a beast of colored glass',
    badge: { cloth: '#33305a', pic: ['...VR', '..AV.', '.WW..', 'WW...', 'W....'], pal: { V: '#9775fa', R: '#ff6b6b', A: '#ffc34d', W: '#c9a66b' } },
    clean: 'Snap off supports, sand bumps, wash, dry. Keep the glass parts off until last.',
    prime: 'A grown-up sprays light grey primer outside, or brush on white gesso.',
    after: () => [
      { key: 'grime', title: 'Dents and old bronze', words: 'Sponge silver on the iron\'s corners. Watery green in the bronze. Dust the stones.' },
      { key: 'detail', title: 'Color the glass', words: 'Paint each shard with ink or thinned paint. Change colors from shard to shard.' },
      { key: 'done', title: 'Varnish, and done!', words: 'A grown-up sprays matte varnish. Then gloss on every piece of glass.' },
    ],
  },
};

/** The paints a figure needs, as words: "white, blue, red and gold". */
export function paintList(p) {
  const all = (p?.paints || []).map(([name]) => name);
  return all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}` : all.join('');
}

const photo = (id, key, label) => `<svg class="pg-photo" viewBox="0 0 560 700" role="img" aria-label="${esc(label)}"><image href="icons/paint/${esc(id)}/${esc(key)}.webp" width="560" height="700"/></svg>`;

/** The "What you need" card: the bare print beside the finished one, and a swatch for each paint. */
function needCard(id, p, name) {
  const n = p.paints.length;
  const per = Math.min(6, n);
  const rows = Math.ceil(n / per);
  const cw = 560 / per;
  // a long name on two lines, so it stays under its own swatch: "bright / green", "red- / brown"
  const lines = (paint) => (per === 6 && paint.length > 8 ? paint.split(/ |(?<=-)/) : [paint]);
  const rh = p.paints.some(([paint]) => lines(paint).length > 1) ? 108 : 92;
  const sw = p.paints.map(([paint, hex], i) => {
    const x = (i % per) * cw + cw / 2;
    const y = 470 + Math.floor(i / per) * rh;
    return `<circle cx="${x}" cy="${y}" r="26" fill="${esc(hex)}" stroke="#2a1838" stroke-width="3"/>${lines(paint).map((line, k) => `<text x="${x}" y="${y + 50 + k * 19}" text-anchor="middle" font-size="19" font-weight="700" fill="#2a1838" font-family="Nunito, system-ui, sans-serif">${esc(line)}</text>`).join('')}`;
  }).join('');
  const h = 440 + rows * rh;
  return `<svg class="pg-photo pg-need" viewBox="0 0 560 ${h}" role="img" aria-label="${esc(`${name}, bare and painted, and its paints: ${paintList(p)}`)}"><rect width="560" height="${h}" fill="#e4ddd0"/><image href="icons/paint/${esc(id)}/need.webp" width="560" height="420"/><text x="140" y="34" text-anchor="middle" font-size="22" font-weight="800" fill="#2a1838" font-family="Nunito, system-ui, sans-serif">bare print</text><text x="420" y="34" text-anchor="middle" font-size="22" font-weight="800" fill="#2a1838" font-family="Nunito, system-ui, sans-serif">painted</text>${sw}</svg>`;
}

/** A figure's painting guide (guidekit.js shape: { id, title, steps: [{ title, words, svg }] }). */
export function paintGuide(recipeId) {
  const r = recipeById(recipeId);
  const p = PAINT[recipeId];
  const q = SQUAD[r?.squad];
  if (!r || !p || !q) return null;
  const name = r.name;
  const steps = [
    { key: 'need', title: 'What you need', words: 'Primer, these paints, a small brush, an old brush, a sponge and varnish.' },
    { key: 'bare', title: 'Clean up the print', words: q.clean || 'Snap off the supports, sand any bumps, then wash it and let it dry.' },
    { key: 'primer', title: 'Prime it', words: q.prime },
    ...p.groups.map((g, i) => ({ key: `base${i + 1}`, title: g.title, words: g.words })),
    { key: 'wash', title: 'Dark wash', words: 'Brush watery dark brown all over. It runs into the creases. Dab puddles.' },
    { key: 'dry', title: 'Dry brush the edges', words: `Wipe ${p.edge} paint off an old brush, then flick it over raised edges.` },
    ...q.after(p),
  ];
  return {
    id: `paint-${recipeId}`, title: `Paint your ${name}`,
    steps: steps.map(({ key, ...s }) => ({ ...s, svg: key === 'need' ? needCard(recipeId, p, name) : photo(recipeId, key, `${name}: ${s.title}`) })),
  };
}

/** The pictures a figure's guide uses (each must be in icons/paint/<recipe>/). */
export const paintPictures = (recipeId) => [...(paintGuide(recipeId)?.steps || []).map((s) => (s.svg.match(/\/([a-z0-9]+)\.webp"/) || [])[1])];

/** Whether a kid has made a figure at the bench (asked for it, said yes to, or printed). */
export const madeIt = (kid, recipeId) => madeList(kid).some((m) => m.r === recipeId);

/** The guide shelf's entries for the painting guides (craftguides.js GUIDES shape, plus show). */
export function paintGuideEntries() {
  return Object.keys(PAINT).filter((id) => recipeById(id)).map((id) => {
    const r = recipeById(id);
    const p = PAINT[id];
    return {
      id: `paint-${id}`, title: `Paint your ${r.name}`, icon: '🎨', paint: id,
      blurb: `From the bare print to a finished ${SQUAD[r.squad].end}, one step at a time.`,
      need: `primer, craft paints (${paintList(p)}), a small brush, an old brush, a scrap of sponge and matte varnish`,
      make: () => paintGuide(id),
      did: 'I painted it!',
      cheer: ['Great paint job!', 'Another great paint job!'],
      show: (kid) => madeIt(kid, id),
      // a paint brush on the squad's felt
      badge: SQUAD[r.squad].badge,
    };
  });
}

/** Steps that say too much (guidekit.js keeps every step at MAX_WORDS words or fewer). */
export const longSteps = (recipeId) => (paintGuide(recipeId)?.steps || []).filter((s) => wordCount(s.words) > MAX_WORDS).map((s) => s.words);
