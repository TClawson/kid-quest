// How each map looks in the visitor ball games (keepy-uppy, hockey, football), 2026-11-22.
// Before this every map played on the same green field and the same blue rink. Now each map
// brings its own ground (sand at Sunset Beach, moon dust at Moon Base, packed snow in the
// fjord...), its own rink (a frozen village pond, an obsidian rink on Volcano Island...) and
// its own backdrop along the top of the screen (palms and the sea, the castle wall, a smoking
// volcano...). The twists that change how each map plays live in mapplay.js.
//
// Here are each map's colors and kinds. The pictures are painted from them in fine pixels by
// js/fieldart.js (the backdrop) and js/fieldground.js (the ground and the rink).
import { SPRITES } from './maparts.js';

const S = SPRITES;
const OUT = S.OUT;

/** Draws a letter-grid sprite with its bottom middle at (cx, by). K is the outline, . is see-through. */
export function sprite(x, grid, pal, cx, by, flip = false) {
  const h = grid.length; const w = grid[0].length;
  const x0 = Math.round(cx - w / 2); const y0 = Math.round(by - h);
  for (let j = 0; j < h; j += 1) {
    for (let i = 0; i < w; i += 1) {
      const ch = grid[j][flip ? w - 1 - i : i];
      if (ch === '.') continue;
      x.fillStyle = ch === 'K' ? OUT : (pal[ch] || OUT);
      x.fillRect(x0 + i, y0 + j, 1, 1);
    }
  }
}

// ---------- the looks ----------
/**
 * One look per Places background.
 * ground: [main, second, speck] for keepy-uppy and football; tex: what the ground is made of
 * (js/fieldground.js); line: field lines; end: football end zone [main, stripe] (or 'surf' for
 * the sea); rink: { ice, scuff, board, boardHi, rim, line, blue } and what kind of rink it is
 * (marble, mud, salt, candy, starry, dark...); shade: the shadow color under buddies and balls.
 */
export const FIELD_LOOKS = {
  'bg-meadow': {
    edge: '#3c9a3c', // around the field on a tall or wide screen
    name: 'Forest Village',
    ground: ['#4fae47', '#5cbd52', '#3c9a3c'], tex: 'mown', line: '#f1f3f5', end: ['#e03131', '#c92a2a'],
    rink: { ice: '#e7f5ff', scuff: '#d0ebff', board: '#5cbd52', boardHi: '#8ce99a', rim: '#2b8a3e', soft: true, bank: true, line: '#fa5252', blue: '#4dabf7', name: 'the village pond' },
    shade: 'rgba(20,50,20,0.3)',
  },
  'bg-sunset': {
    edge: '#d9a35f', // around the field on a tall or wide screen
    name: 'Sunset Beach',
    ground: ['#f3c98b', '#ecc07e', '#d9a35f'], tex: 'sand', line: '#ffffff', end: 'surf',
    rink: { ice: '#d9b27a', scuff: '#c99d63', board: '#c9a27a', boardHi: '#e9d2b4', rim: '#8d6e63', line: '#ff6b6b', blue: '#1098ad', name: 'the hard wet sand' },
    shade: 'rgba(120,70,20,0.28)',
  },
  'bg-ocean': {
    edge: '#1864ab', // around the field on a tall or wide screen
    name: 'Under the Sea',
    ground: ['#6cbcae', '#8fd3c3', '#4e9c8e'], tex: 'ripples', line: '#ffffff', end: ['#20c997', '#12b886'],
    rink: { ice: '#c5f6fa', scuff: '#99e9f2', board: '#ff8787', boardHi: '#ffc9c9', rim: '#c92a2a', line: '#f783ac', blue: '#1c7ed6', name: 'a smooth patch of sea floor' },
    shade: 'rgba(10,40,80,0.3)', water: true,
  },
  'bg-space': {
    edge: '#1b1f4b', // around the field on a tall or wide screen
    name: 'Moon Base',
    ground: ['#9a9fc4', '#a5aacf', '#7d82a8'], tex: 'dust', line: '#ffd43b', end: ['#5c5f8a', '#45476b'],
    rink: { ice: '#ced4da', scuff: '#adb5bd', board: '#495057', boardHi: '#ffd43b', rim: '#212529', line: '#ff6b6b', blue: '#3bc9db', name: 'the moon base rink' },
    shade: 'rgba(20,20,50,0.35)', low: true,
  },
  'bg-castle': {
    edge: '#6c757d', // around the field on a tall or wide screen
    name: 'Royal Castle',
    ground: ['#b8b2a6', '#c2bcb0', '#8f897e'], tex: 'cobbles', line: '#fff3d6', end: ['#7048e8', '#5f3dc4'],
    rink: { ice: '#f8f9fa', scuff: '#e9ecef', board: '#adb5bd', boardHi: '#dee2e6', rim: '#495057', line: '#e64980', blue: '#7048e8', marble: true, name: 'the marble great hall' },
    shade: 'rgba(40,30,40,0.3)',
  },
  'bg-volcano': {
    edge: '#2b211d', // around the field on a tall or wide screen
    name: 'Volcano Island',
    ground: ['#5b4b45', '#62514f', '#3e3230'], tex: 'ash', line: '#ffd8a8', end: ['#e8590c', '#d9480f'],
    rink: { ice: '#3b2f3f', scuff: '#5a4a5e', board: '#2b211d', boardHi: '#ff6b1a', rim: '#1a1210', line: '#ff922b', blue: '#ffd43b', dark: true, name: 'the black glass rink' },
    shade: 'rgba(0,0,0,0.35)',
  },
  'bg-rainforest': {
    edge: '#1b5e20', // around the field on a tall or wide screen
    name: 'Rainforest',
    ground: ['#2f9e44', '#37a84c', '#237032'], tex: 'leaves', line: '#e6fcf5', end: ['#1c9c8c', '#127a6e'],
    rink: { ice: '#8b6a45', scuff: '#7a5a38', board: '#6e4b2a', boardHi: '#a0612f', rim: '#3a2614', line: '#ffd43b', blue: '#94d82d', mud: true, name: 'a muddy clearing' },
    shade: 'rgba(10,40,10,0.35)',
  },
  'bg-fjord': {
    edge: '#9fb8cc', // around the field on a tall or wide screen
    name: 'Alaskan Fjord',
    ground: ['#eef4f8', '#f6f9fb', '#c9d8e4'], tex: 'snow', line: '#2f6f80', end: ['#1c8a9c', '#12586e'],
    rink: { ice: '#d0f0fb', scuff: '#a5e0f2', board: '#ffffff', boardHi: '#f1f3f5', rim: '#9fb8cc', soft: true, line: '#e03131', blue: '#1c7ed6', name: 'the frozen fjord' },
    shade: 'rgba(40,70,100,0.25)',
  },
  'bg-west': {
    edge: '#8a4428', // around the field on a tall or wide screen
    name: 'Wild West',
    ground: ['#dcae74', '#d3a268', '#a8703e'], tex: 'desert', line: '#fff4e0', end: ['#b8643a', '#9a5430'],
    rink: { ice: '#f4eee2', scuff: '#e3d8c4', board: '#b8643a', boardHi: '#e09a68', rim: '#8a4428', line: '#c92a2a', blue: '#1c7ed6', salt: true, name: 'the salt flat' },
    shade: 'rgba(110,50,30,0.3)',
  },
  'bg-rainbow': {
    edge: '#fcc2d7', // around the field on a tall or wide screen
    name: 'Rainbow Land',
    ground: ['#c3f0ca', '#d7f5dc', '#a5e3b0'], tex: 'candy', line: '#845ef7', end: ['#f783ac', '#e64980'],
    stripes: ['#ffd6e0', '#ffe8cc', '#fff3bf', '#d3f9d8', '#d0ebff', '#e5dbff'],
    rink: { ice: '#fff0f6', scuff: '#ffdeeb', board: '#ffffff', boardHi: '#ff6b6b', rim: '#e64980', candy: true, line: '#845ef7', blue: '#4dabf7', name: 'the candy rink' },
    shade: 'rgba(120,60,120,0.22)',
  },
  'bg-galaxy': {
    edge: '#1a0f40', // around the field on a tall or wide screen
    name: 'Golden Galaxy',
    ground: ['#3b2a6b', '#43307a', '#2a1a5e'], tex: 'starry', line: '#ffd43b', end: ['#f59f00', '#e67700'],
    rink: { ice: '#2a1a5e', scuff: '#3a2878', board: '#fab005', boardHi: '#fff3bf', rim: '#e67700', line: '#ffd43b', blue: '#b197fc', dark: true, starry: true, name: 'the star rink' },
    shade: 'rgba(0,0,20,0.4)',
  },
};

/** The look for a Places background (Forest Village for anything else). */
export const fieldLook = (map) => FIELD_LOOKS[map] || FIELD_LOOKS['bg-meadow'];

/** The shadow color under buddies and balls on a map. */
export const shadeFor = (map) => fieldLook(map).shade;

// ---------- the balls and pucks some maps play with ----------
const BALLS = {
  // keepy-uppy: a striped beach ball (Sunset Beach), a glowing lava rock (Volcano Island)
  beach: [['.KKKK.', 'KRRWWK', 'KRRWYK', 'KBBWYK', 'KBBGGK', '.KKKK.'], { R: '#ff6b6b', W: '#ffffff', Y: '#ffd43b', B: '#4dabf7', G: '#69db7c' }],
  lava: [['.KKKK.', 'KDOODK', 'KOYODK', 'KDOYOK', 'KDDODK', '.KKKK.'], { D: '#5c2d12', O: '#ff6b1a', Y: '#ffd43b' }],
  // hockey: a sand dollar (Under the Sea), an ember (Volcano Island): both bright so they show
  sanddollar: [['KKK', 'KWK'], { W: '#fff4d1' }],
  ember: [['KKK', 'KOK'], { O: '#ff922b' }],
};
/** The cells (rows of colors, null = see-through) of one of a map's own balls or pucks. */
export function mapBallCells(id) {
  const b = BALLS[id];
  if (!b) return null;
  const [rows, pal] = b;
  return rows.map((r) => [...r].map((ch) => (ch === '.' ? null : ch === 'K' ? OUT : pal[ch])));
}
