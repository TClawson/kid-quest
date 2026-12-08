// What a buddy wears, seen from behind on skis (js/skibacks.js puts it on): every hat, every
// thing in the extras and glasses slots, and the mittens. Drawn in the same style as the fronts in
// js/avatar.js (the same letters, the same flat fills and ink, the same shading), each from its back:
// the cap's crown with its button and strap, the cape's whole back with its folds, the scarf's ends
// down the back, the glasses' ear pieces at the sides, and so on.
//
// Places are in the buddy's 16 x 16 grid as seen from behind: column 0 is the left edge on the
// screen, row 0 the top of the ears (the game puts every worn thing at one place on every buddy, so
// these do too). A thing on one side stays on that side whichever way the buddy leans; nothing here
// is mirrored but a cape's or a robe's swing.
//
// The colors are each thing's own (its palette in js/avatar.js). A color version (the blue cap, the
// green scarf...) has no back of its own: its colors are found by laying its front over its base's
// front, cell by cell, and the base's back is painted in them.
import { itemArt, OUT } from './avatar.js';
import { itemById } from './items.js';

const SH = (base, light, dark) => [base, [light, dark]];

// palettes (the items' own, js/avatar.js ITEM_ART)
const RED = SH('#e03131', '#ff6b6b', '#a51d1d');
const NAVY = SH('#2b3a8f', '#4c5fc7', '#1a2460');

/**
 * id -> { on, z, at, rows, pal, poses?, swing?, clip? }
 *   on     the part it follows: head (a hat, the face things, the bone held in the mouth), neck (it
 *          goes with the head too, under the chin), back (the body: a jersey, a cape, the bamboo)
 *   z      when it is drawn among the buddy's parts (see Z in js/skibacks.js)
 *   at     the top-left corner of rows, in the grid
 *   poses  other drawings for some poses: { tuck, air, spinA, lean } (lean: leaning left; leaning right is
 *          it mirrored when swing, else the same)
 *   clip   'body': painted only over the buddy's body (the fur, not the ink): a sweater, a jersey
 */
export const WORN = {
  // ---------- hats ----------
  // the crown with a button on top, the strap across the opening at the back; the bill pokes out
  // on the side it points to (front: to the right, so from behind to the left)
  'hat-cap': {
    on: 'head', z: 'hat', at: [-2, -3], pal: { R: RED, W: '#ffffff' },
    rows: [
      '.........KK......',
      '.......KKRRKK....',
      '.....KKRRRRRRKK..',
      '....KRRRRRRRRRRK.',
      '....KRRRRRRRRRRK.',
      '...KRRRRKKKKRRRRK',
      'KKKKRRRK....KRRRK',
      'KRRKKKKKWWWWKKKKK',
      '.KKK.............',
    ],
  },
  // the cone and its pompom, the elastic going down the back of the head to under the chin
  'hat-party': {
    on: 'head', z: 'hat', at: [2, -7], pal: { P: SH('#845ef7', '#b197fc', '#5f3dc4'), Y: '#ffd43b' },
    rows: [
      '.....Y.....',
      '....YYY....',
      '.....K.....',
      '....KPK....',
      '....KPK....',
      '...KPYPK...',
      '...KPPPK...',
      '..KYPPPYK..',
      '..KPPPPPK..',
      '.KPPYPYPPK.',
      '.KKKKKKKKK.',
      '.Y.......Y.',
      'Y.........Y',
      'Y.........Y',
    ],
  },
  'hat-beanie': {
    on: 'head', z: 'hat', at: [1, -4], pal: { B: SH('#1c7ed6', '#4dabf7', '#1864ab'), b: SH('#1864ab', '#1c7ed6', '#0b4f8a'), W: '#ffffff' },
    rows: [
      '......WW......',
      '.....WWWW.....',
      '....KKKKKK....',
      '..KKBBBBBBKK..',
      '.KBBBBBbBBBBK.',
      '.KBBBBBbBBBBK.',
      'KbbbbbbbbbbbbK',
      'KbbbbbbbbbbbbK',
      '.KKKKKKKKKKKK.',
    ],
  },
  // the band over the top, a cup over each ear
  'hat-headphones': {
    on: 'head', z: 'hat', at: [-1, 0], pal: { G: SH('#495057', '#868e96', '#343a40'), M: SH('#e64980', '#f783ac', '#a61e4d') },
    rows: [
      '...KKKKKKKKKKKK...',
      '..KGGGGGGGGGGGGK..',
      '.KGK..........KGK.',
      '.KG............GK.',
      '.KG............GK.',
      'KKKK..........KKKK',
      'KMMK..........KMMK',
      'KMMK..........KMMK',
      'KMMK..........KMMK',
      'KKKK..........KKKK',
    ],
  },
  // the crown with its band all round, the brim
  'hat-cowboy': {
    on: 'head', z: 'hat', at: [-1, -3], pal: { C: SH('#a0522d', '#c97a4a', '#6e3517'), Y: '#ffd43b' },
    rows: [
      '......KKKKKK......',
      '.....KCCKKCCK.....',
      '.....KCCCCCCK.....',
      '.....KCCCCCCK.....',
      '.....KYYYYYYK.....',
      'KKKKKKKKKKKKKKKKKK',
      'KCCCCCCCCCCCCCCCCK',
      '.KKKKKKKKKKKKKKKK.',
    ],
  },
  // the tip bends to its own side (front: right, so from behind left), other stars on the back
  'hat-wizard': {
    on: 'head', z: 'hat', at: [0, -7], pal: { U: SH('#5f3dc4', '#845ef7', '#3b1f8f'), V: SH('#7048e8', '#9775fa', '#4c2bb5'), Y: '#ffd43b' },
    rows: [
      '....KK..........',
      '....KUK.........',
      '....KUUK........',
      '.....KUUK.......',
      '.....KUUUK......',
      '.....KUYUK......',
      '....KUUUUUK.....',
      '....KUUUYUK.....',
      '...KUYUUUUUK....',
      '..KUUUUUUYUUK...',
      'KKKKKKKKKKKKKKKK',
      'KVVVVVVVVVVVVVVK',
      '.KKKKKKKKKKKKKK.',
    ],
  },
  'hat-tophat': {
    on: 'head', z: 'hat', at: [2, -6], pal: { A: SH('#343a40', '#5c636a', '#1b1e21'), R: '#e03131' },
    rows: [
      '..KKKKKKKK..',
      '..KAAAAAAK..',
      '..KAAAAAAK..',
      '..KAAAAAAK..',
      '..KAAAAAAK..',
      '..KAAAAAAK..',
      '..KRRRRRRK..',
      '..KAAAAAAK..',
      'KKKKKKKKKKKK',
      'KAAAAAAAAAAK',
      'KKKKKKKKKKKK',
    ],
  },
  // the back of the band has its own stones
  'hat-crown': {
    on: 'head', z: 'hat', at: [1, -3], pal: { Y: SH('#fcc419', '#ffe066', '#e67700'), G: '#51cf66', R: '#e64980', B: '#4dabf7' },
    rows: [
      '.K....KK....K.',
      'KYK..KYYK..KYK',
      'KYYKKYYYYKKYYK',
      'KYYYYYYYYYYYYK',
      'KYRYYYBBYYYRYK',
      'KYYYYYYYYYYYYK',
      'KKKKKKKKKKKKKK',
    ],
  },
  // the fur brim all round; the tip flops over to its own side with the bobble hanging from it
  'hat-santa': {
    on: 'head', z: 'hat', at: [-2, -7],
    pal: { R: SH('#d63031', '#f05a4a', '#9c1f2e'), r: '#b02838', W: SH('#fbf6ee', '#ffffff', '#d9cfd6'), w: '#e4d8e2', P: SH('#fbf6ee', '#ffffff', '#d9cfd6') },
    rows: [
      '..................',
      '......KKK.........',
      '....KKRRRKK.......',
      '...KRRRRrRRKK.....',
      '.KKKRRRRRrRRRKK...',
      'KPPKKRRRRRRrRRRK..',
      'KPPPKRRRrRRRRRRRK.',
      'KwPPKRRRRRRRRrRRRK',
      '.KKKKRRRRRRRRRRRRK',
      '...KWWWwWWWWWWwWWK',
      '...KWwWWWWWWwWWWWK',
    ],
  },
  // the long tip curls over to its own side (front: left, so from behind right), the bell at its end
  'hat-elf': {
    on: 'head', z: 'hat', at: [0, -7],
    pal: { G: SH('#2f9e44', '#69db7c', '#1b6e2e'), g: '#51b85e', Y: SH('#fcc419', '#ffe066', '#e67700'), k: '#8a5200', B: SH('#e03131', '#ff6b6b', '#a51d1d'), S: '#fff4e6' },
    rows: [
      '..........KK.....',
      '.........KGGKKK..',
      '........KGGGKYYK.',
      '.......KGGGKKYYYK',
      '......KGGGK.KYkYK',
      '.....KGGgGK..KKK.',
      '....KGGGGGGK.....',
      '...KGgGGGGGGK....',
      '.KKGGGGGGgGGGKK..',
      'KBBBBBBBBBBBBBBK.',
      'KSBBSBBSBBSBBSBK.',
      '.KBBKKKBBKKKBBK..',
    ],
  },
  // the band goes over the top of the head; the holly is on its own side
  'hat-antlers': {
    on: 'head', z: 'hat', at: [-1, -7],
    pal: { A: SH('#c8925a', '#e8b880', '#8a5a34'), b: SH('#e03131', '#ff6b6b', '#a51d1d'), L: SH('#2f9e44', '#69db7c', '#1b6e2e'), r: '#ff4b4b' },
    rows: [
      '.K...K......K...K.',
      'KAK.KAK....KAK.KAK',
      'KAK.KAK....KAK.KAK',
      'KAAKAAKK..KKAAKAAK',
      '.KAAAKKAKKAKKAAAK.',
      '..KAAKAAKKAAKAAK..',
      '...KAAAK..KAAAK...',
      '..KKKAAK..KAAK....',
      '.KLLKAAKKKKAAK....',
      'KLrLbbbbbbbbbbK...',
      '.KLKKKKKKKKKKK....',
      '..K...............',
    ],
  },
  'hat-earmuffs': {
    on: 'head', z: 'hat', at: [-4, -2], pal: { F: SH('#fffaf4', '#ffffff', '#d8c8e0'), f: '#e6dcef', B: SH('#e03131', '#ff6b6b', '#a51d1d') },
    rows: [
      '........KKKKKKKK........',
      '......KKBBBBBBBBKK......',
      '.....KBBKKKKKKKKBBK.....',
      '...KKBKK........KKBKK...',
      '..KFBK............KBFK..',
      '.KFFFFK..........KFFFFK.',
      'KFFfFFFK........KFFFfFFK',
      'KFFFFFfK........KfFFFFFK',
      'KFfFFFFK........KFFFFfFK',
      '.KFFfFK..........KFfFFK.',
      '..KFFK............KFFK..',
      '...KK..............KK...',
    ],
  },
  // the floppy tip goes to its own side (front: left, so from behind right); the moon is on the back
  'hat-wizard-star': {
    on: 'head', z: 'hat', at: [0, -7],
    pal: { B: SH('#2b3a8f', '#4c5fc7', '#1a2460'), G: SH('#f2c94c', '#ffe58a', '#c99a1e'), Y: '#ffe066', W: '#ffffff', M: '#fff3bf' },
    rows: [
      '.............KY.',
      '............KBK.',
      '..........KKBK..',
      '.........KBBK...',
      '.......KBBBK....',
      '......KBWBBK....',
      '.....KBBBBBBK...',
      '....KBMBBBYBK...',
      '...KMMBBBBBBBK..',
      '..KGGGGYGGGGGGK.',
      'KKKKKKKKKKKKKKKK',
      'KBBBBBBBBBBBBBBK',
      '.KKKKKKKKKKKKKK.',
    ],
  },
  // fox: the fur cap, and its ringed tail hanging down the back of the head from under the band
  'hat-coonskin': {
    on: 'head', z: 'hat', at: [1, -3],
    pal: { F: SH('#9c8470', '#c4ad96', '#6e5a48'), f: '#c4ad96', t: '#d9ccb8', d: '#2f2a28', B: SH('#6e4a2e', '#8d6240', '#4a2f1c'), b: '#b08a62' },
    rows: [
      '....KKKKKK....',
      '..KKFFFfFFKK..',
      '.KFFfFFFfFFFK.',
      '.KFfFFFFFFFfK.',
      'KFFFFFFfFFFFFK',
      'KFFKttKFFfFFFK',
      'KBBKddKBBBBBBK',
      'KBbKttKBbBBbBK',
      'KKKKddKKKKKKKK',
      '...KttK.......',
      '...KddK.......',
      '...KttK.......',
      '...KddK.......',
      '...KttK.......',
      '....KK........',
    ],
  },
  // bear: the straw hive (no door at the back), honey dripping, the bees round it
  'hat-beehive': {
    on: 'head', z: 'hat', at: [-2, -6], pal: { Y: SH('#f2c25a', '#ffe08a', '#c98a2b'), b: '#c98a3a', H: '#f59f00', W: '#e7f5ff' },
    rows: [
      '........KKKK........',
      '.......KYYYYK.......',
      '......KbbbbbbK......',
      '......KYYYYYYK....WW',
      '.....KbbbbbbbbK...KY',
      '.....KYYYYYYYYK.....',
      'WW..KbbbbbbbbbbK....',
      'YK..KYYYYYYYYYYK....',
      '...KbbbbbbbbbbbbK...',
      '...KYYYYYYYYYYYYK...',
      '...KbbbbbbbbbbbbK...',
      '...KHKKKKKKKKKKHK...',
      '....H..........H....',
    ],
  },
  // arctic fox: the ice crystals, the band plain at the back (the snowflake is in front)
  'hat-icecrown': {
    on: 'head', z: 'hat', at: [3, -3], pal: { C: SH('#a5d8ff', '#e7f5ff', '#74c0fc'), c: '#4dabf7', W: '#ffffff', S: SH('#5c7cfa', '#91a7ff', '#3b5bdb') },
    rows: [
      '....KK....',
      '.K.KCWK.K.',
      'KWKKCWKKWK',
      'KcKKcCKCCK',
      'KcCCcCCcCK',
      'KSSSSSSSSK',
      'KKKKKKKKKK',
    ],
  },

  // ---------- glasses and the other face things ----------
  // glasses: only their ear pieces show, poking out at the sides of the head (in the frame's color)
  'face-round': { on: 'head', z: 'face', at: [-1, 5], pal: { F: OUT }, rows: ['FF..............FF'] },
  'face-sun': { on: 'head', z: 'face', at: [-1, 5], pal: { F: OUT }, rows: ['FF..............FF'] },
  'face-heart': { on: 'head', z: 'face', at: [-1, 5], pal: { Q: '#f06595' }, rows: ['QQ..............QQ'] },
  'face-star': { on: 'head', z: 'face', at: [-1, 6], pal: { Y: '#fcc419' }, rows: ['YY..............YY'] },
  // the patch's strap round the back of the head, from high on one side to the patch's side
  'face-pirate': {
    on: 'head', z: 'face', at: [1, 4], pal: {},
    rows: [
      '..........KKKK',
      '......KKKK....',
      '..KKKK........',
      'KK............',
    ],
  },
  // the beard is under the chin: from behind nothing of it shows
  'face-beard': { on: 'head', z: 'face', at: [0, 0], pal: {}, rows: [] },
  // turtle: the mask's band round the back of the head, the knot on its own side, its two tails
  'face-ninja': {
    on: 'head', z: 'face', at: [-3, 4], pal: { M: SH('#1c7ed6', '#4dabf7', '#1864ab') },
    rows: [
      '.....KKK..........',
      '....KMMKKKKKKKKKKK',
      '....KMMKMMMMMMMMMK',
      '....KMMKMMMMMMMMMK',
      '..KKKKMKKKKKKKKKKK',
      '.KMMKKMMK.........',
      'KMMK.KMMK.........',
      'KMK..KMK..........',
      '.K....K...........',
    ],
  },

  // ---------- extras ----------
  // round the back of the neck: the bow tie's band, the medal's ribbon, the necklace's chain, the yarn
  'neck-bowtie': { on: 'neck', z: 'neck', at: [4, 12], pal: { R: RED }, rows: ['RRRRRRRR'], poses: { tuck: { rows: [] } } },
  'neck-medal': { on: 'neck', z: 'neck', at: [4, 12], pal: { B: '#1c7ed6' }, rows: ['BBBBBBBB'], poses: { tuck: { rows: [] } } },
  'neck-necklace': { on: 'neck', z: 'neck', at: [4, 12], pal: { Y: '#fcc419' }, rows: ['YYYYYYYY'], poses: { tuck: { rows: [] } } },
  'neck-yarn': { on: 'neck', z: 'neck', at: [4, 12], pal: { S: '#c92a2a' }, rows: ['SSSSSSSS'], poses: { tuck: { rows: [] } } },
  // the scarf round the neck, both ends hanging down the back on one side; they fly in the air
  'neck-scarf': {
    on: 'neck', z: 'neck', at: [2, 11], pal: { O: SH('#f76707', '#ff922b', '#c2410c'), W: '#ffc078' },
    rows: [
      'KOOOOOOOOOOK',
      'KOOWOWOWOWOK',
      '.KOOKOOKKKK.',
      '.KOOKOOK....',
      '.KWWKWWK....',
      '.KOOKKK.....',
      '..KK........',
    ],
    poses: {
      air: {
        at: [-2, 9], rows: [
          '.KK.............',
          'KOOKK...........',
          'KWOOOKKKKKKKKKK.',
          '.KKOOKOOOOOOOOOK',
          '...KKOOWOWOWOWOK',
          '.....KKKKKKKKKK.',
        ],
      },
      tuck: {
        at: [-1, 10], rows: [
          '.KK...',
          'KOOK..',
          'KWOOK.',
          '.KOOOK',
          '..KKK.',
        ],
      },
    },
  },
  // the knitted scarf: its one end hangs down the back on its own side (front: left, from behind right)
  'neck-knitscarf': {
    on: 'neck', z: 'neck', at: [0, 11],
    pal: { M: SH('#d63031', '#f05a4a', '#9c1f2e'), m: '#a82434', S: SH('#fbf6ee', '#ffffff', '#d9cfd6'), F: '#fbf6ee' },
    rows: [
      '.KMMSMMSMMSMMK.',
      'KMmMSMMSMMSmMMK',
      '.KKKKKKKKKMMMK.',
      '.........KSSSK.',
      '.........KMMMK.',
      '.........KMmMK.',
      '.........KKKKK.',
      '..........F.F..',
    ],
    poses: {
      air: {
        at: [9, 10], rows: [
          '.......KK.',
          '....KKKFK.',
          '.KKKMMMKFK',
          'KMMSMMSMKK',
          'KmMSMMSMK.',
          '.KKKKKKK..',
        ],
      },
      tuck: {
        at: [11, 10], rows: [
          '..KK.',
          '.KMMK',
          'KSSSK',
          'KMMK.',
          '.FF..',
        ],
      },
    },
  },
  // the cape: from its collar at the neck (behind the head; its shoulders show either side of the
  // chin) down to the boots, over the arms (the hands come out under it), a pixel wider each side at
  // the hem, three folds; it swings out to the outside of a turn, streams behind in a tuck with its
  // hem lifted, lifts and flares in the air, and is thrown round to one side in a spin
  'neck-cape': {
    on: 'back', z: 'cloak', at: [0, 9], swing: true, pal: { R: RED, r: '#a51d1d' },
    rows: [
      '..KKKKKKKKKKKK..',
      '.KRRRRRRRRRRRRK.',
      '.KRRRRRRRRRRRRK.',
      '.KRRRrRRRRrRRRK.',
      '.KRRRrRRRRrRRRK.',
      'KRRRrRRRrRRrRRRK',
      'KRRRrRRRrRRrRRRK',
      'KKKKKKKKKKKKKKKK',
    ],
    poses: {
      lean: {
        at: [0, 9], rows: [
          '..KKKKKKKKKKKK...',
          '.KRRRRRRRRRRRRK..',
          '.KRRRRRRRRRRRRK..',
          '.KRRRrRRRRrRRRRK.',
          '..KRRRrRRRRrRRRK.',
          '..KRRRrRRRrRRrRRK',
          '..KRRRrRRRrRRrRRK',
          '..KKKKKKKKKKKKKKK',
        ],
      },
      tuck: {
        at: [0, 12], rows: [
          '..KKKKKKKKKKKK..',
          '.KRRRRRRRRRRRRK.',
          'KRRRrRRRRRRrRRRK',
          '.KRRrRRRRRRrRRK.',
          '..KRRrRRRRrRRK..',
          '...KRrRRRRrRK...',
          '....KrrrrrrK....',
          '.....KKKKKK.....',
        ],
      },
      air: {
        at: [-2, 9], rows: [
          '....KKKKKKKKKKKK....',
          'KK.KRRRRRRRRRRRRK.KK',
          'KRKKRRRRRRRRRRRRKKRK',
          'KRRRRrRRRRRRRrRRRRRK',
          '.KRRrRRRRrRRrRRRrRK.',
          '.KRRrRRRRrRRrRRRrRK.',
          '..KRrRRRRrRRrRRRrK..',
          '...KKKKKKKKKKKKKKK..',
        ],
      },
      spinA: {
        at: [2, 9], rows: [
          '...KKKKKKKK.......',
          '..KRRRRRRRRKKKK...',
          '..KRRRRRRRRRRRRKK.',
          '.KRRrRRRRrRRRRRRRK',
          '..KRRrRRRRrRRRrRRK',
          '...KKRRrRRRRrRRRK.',
          '.....KKKRRRRRRKK..',
          '........KKKKKK....',
        ],
      },
    },
  },
  // the starry robe: from the shoulders to the boots like the cape, its stars all over the back, a
  // fold or two, the gold hem at the bottom
  'neck-robe': {
    on: 'back', z: 'cloak', at: [0, 9], swing: true, pal: { B: NAVY, n: '#1a2460', G: '#f2c94c', Y: '#ffe066' },
    rows: [
      '..KKKKKKKKKKKK..',
      '.KBBBBBBBBBBBBK.',
      '.KBBBBBBBBBBBYK.',
      '.KBYBBBnBBBBBBK.',
      '.KBBBBBnBBYBBBK.',
      'KBBBBYBnBBBBBnBK',
      'KGGGGGGGGGGGGGGK',
      'KKKKKKKKKKKKKKKK',
    ],
    poses: {
      lean: {
        at: [0, 9], rows: [
          '..KKKKKKKKKKKK...',
          '.KBBBBBBBBBBBBK..',
          '.KBBBBBBBBBBBYK..',
          '.KBYBBBnBBBBBBBK.',
          '..KBBBBBnBBYBBBK.',
          '..KBBBBYBnBBBBnBK',
          '..KGGGGGGGGGGGGGK',
          '..KKKKKKKKKKKKKKK',
        ],
      },
      tuck: {
        at: [0, 12], rows: [
          '..KKKKKKKKKKKK..',
          '.KBBBBBBBBBBBBK.',
          'KBBYBBBnBBBBYBBK',
          '.KBBBBBnBBYBBBK.',
          '..KBYBBnBBBBBK..',
          '...KBBBnBBYBK...',
          '....KGGGGGGK....',
          '.....KKKKKK.....',
        ],
      },
      air: {
        at: [-2, 9], rows: [
          '....KKKKKKKKKKKK....',
          'KK.KBBBBBBBBBBBBK.KK',
          'KGKKBBBBBBBBBBBYKKGK',
          'KGBBBYBBBnBBBBBBBBGK',
          '.KGBBBBBBnBBYBBBBGK.',
          '.KGBYBBBBnBBBBBYBGK.',
          '..KGGGGGGGGGGGGGGK..',
          '...KKKKKKKKKKKKKKK..',
        ],
      },
      spinA: {
        at: [2, 9], rows: [
          '...KKKKKKKK.......',
          '..KBBBBBBBBKKKK...',
          '..KBBBYBBBBBBBBKK.',
          '.KBBBBBnBBBBYBBBBK',
          '..KBYBBnBBBBBBBGGK',
          '...KKBBBBBYBBGGGK.',
          '.....KKKGGGGGGKK..',
          '........KKKKKK....',
        ],
      },
    },
  },
  // dino: the back of the jersey, its number high on the back (the tail hangs below it), the gold hem
  'neck-jersey': {
    on: 'back', z: 'back', clip: 'body', at: [2, 12], pal: { J: '#7048e8', T: '#ffd43b', W: '#ffffff' },
    rows: [
      'JJJJWWWJJJJJ',
      'JJJJJJWJJJJJ',
      'TTTTTTTTTTTT',
    ],
  },
  // the sweater's back: the knit, the string of lights going round, the green hem
  'neck-xmas-sweater': {
    on: 'back', z: 'back', clip: 'body', at: [2, 12],
    pal: { S: '#d63031', c: '#fff4e6', A: '#a8782a', B: '#2a6a9a', C: '#a83a6e', a: '#ffe066', b: '#9ae4ff', d: '#ff9ad0', G: '#2b8a3e', w: '#fff4e6' },
    rows: [
      'SScccccccccS',
      'SaSSBSSdSSAS',
      'GGwGGwGGwGGw',
    ],
  },
  // puppy: the bone in its mouth: its two knobbly ends stick out at the sides of the jaw
  'neck-bone': {
    on: 'head', z: 'neck', at: [-1, 8], pal: { W: SH('#fbf8f0', '#ffffff', '#c9c1ad') },
    rows: [
      '.KK............KK.',
      'KWWK..........KWWK',
      'KWWWK........KWWWK',
      'KWWK..........KWWK',
      '.KK............KK.',
    ],
  },
  // panda: the bamboo stick leaning on its own side (front: right, so from behind left), in front now
  'neck-bamboo': {
    on: 'back', z: 'side', at: [-4, -1], pal: { G: '#69b34c', g: '#3f8a2e', N: '#2f6e22', L: '#3f9e34', l: '#7bd65a' },
    rows: [
      '.l....LL',
      '.ll.LLL.',
      '.KlKL...',
      '..KgGK..',
      '..KgGK..',
      '..KNNK..',
      '..KgGK..',
      '.KgGK...',
      '.KgGK...',
      '.KNNK...',
      '.KgGK...',
      '.KgGK...',
      'KgGK....',
      'KNNK....',
      'KgGK....',
      'KgGK....',
      'KNNK....',
      'KKKK....',
    ],
  },
};

/** The mittens: their colors (js/skibacks.js draws them on the paws, wherever the arms are). */
export const MITTENS = { M: RED, c: '#fff4e6' };

// ---------- color versions ----------
const maps = new Map();
/** A color version's colors: base color -> its own, found by laying its front over its base's. */
export function versionColors(id) {
  if (maps.has(id)) return maps.get(id);
  const item = itemById(id); const m = new Map();
  if (item?.base) {
    const a = itemArt(item.base)?.c; const b = itemArt(id)?.c;
    if (a && b) for (let y = 0; y < a.length; y += 1) for (let x = 0; x < a[y].length; x += 1) if (a[y][x] && b[y][x]) m.set(a[y][x], b[y][x]);
  }
  maps.set(id, m);
  return m;
}

const recolor = (v, m) => (Array.isArray(v) ? [m.get(v[0]) || v[0], v[1].map((c) => m.get(c) || c)] : m.get(v) || v);

// where a buddy's build moves what it wears. The turtle's neck is at the top of its shell: what goes
// round the neck is drawn there, above the shell (a scarf's ends lying on the shell); a cape or a
// robe hangs over the shell two pixels narrower each side, so that the shell's rim shows beside it,
// from the neck (two rows higher, its first row of cloth drawn three times); a sweater shows only
// its collar at the neck (the shell is the turtle's back)
const FIT = { turtle: { neckDy: -6, inset: 2, rise: 2 } };
/** Rows with 2n columns taken out of their middle: the same garment n pixels narrower each side. */
const narrow = (rows, n) => rows.map((r) => { const m = Math.floor(r.length / 2); return r.slice(0, m - n) + r.slice(m + n); });
/** Rows n longer at the top: the first row under the collar drawn n more times. */
const longer = (rows, n) => [rows[0], ...Array(n).fill(rows[1]), ...rows.slice(1)];

/**
 * A worn thing's back, for a buddy in a pose: { on, z, at, rows, pal, clip, flip, own } or null
 * (nothing to draw from behind). pose: the pose's id; species: the buddy's (its build may move it);
 * flip: draw it mirrored (a cape swinging the other way); own: drawn its own way in this pose.
 */
export function wornBack(id, poseId, species = null) {
  if (!id) return null;
  const item = itemById(id);
  const base = item?.base || id;
  const w = WORN[base];
  if (!w) return null;
  const key = poseId === 'left' || poseId === 'right' ? 'lean' : poseId;
  const v = w.poses?.[key] || null;
  let rows = v?.rows ?? w.rows; let at = v?.at || w.at; let { on, z, clip } = w;
  const fit = FIT[species];
  if (fit && clip === 'body') { // (its collar, like a band round the neck; none in a tuck)
    rows = key === 'tuck' ? [] : [w.rows[0]]; at = [w.at[0], 12]; on = 'neck'; z = 'neck'; clip = undefined;
  }
  if (!rows.length) return null;
  if (fit && on === 'neck') at = [at[0], at[1] + fit.neckDy];
  if (fit && z === 'cloak') { rows = longer(narrow(rows, fit.inset), fit.rise); at = [at[0] + fit.inset, at[1] - fit.rise]; }
  const m = item?.base ? versionColors(id) : null;
  const pal = m ? Object.fromEntries(Object.entries(w.pal).map(([k, c]) => [k, recolor(c, m)])) : w.pal;
  return { on, z, at, rows, pal, clip, flip: Boolean(v && key === 'lean' && w.swing && poseId === 'right'), own: Boolean(v) };
}
