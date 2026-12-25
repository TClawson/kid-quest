// The toddler games' art (little.js): the bakery's kitchen and the props that stand in the games
// (the star jar, the cake stand, the wish and say bubbles, the oven, the counter, the puzzle tray's
// frame and ghost, the album page and its stickers, a gold animal's glow, the jungle vine, the
// puzzle door's icon), in the game's soft storybook style (like houseart.js and meadowart.js). The
// places outside (the hub, the puzzle pictures, the window's view) are littlescenes.js's.
//
// One rule above all: Esther (3) must see at once what she can touch. So the dark ink outline
// belongs only to what she touches or what acts (the jar, the bubble, the oven, the tray, the
// stickers); the world behind has no ink at all, only edges in a darker shade of its own color,
// and stays calm and flat where the buddy, the doors, the cookie, the bubble and the board stand.
//
// One art pixel is a 240th of the stage's width (8 device pixels on the tablet, the size of the
// puzzle picture's pixels, between the stars' and the animals'). The stage is fluid, so a pixel is
// rarely a whole number of device pixels: nothing here is a one-pixel checker or one-pixel stripes
// over an area; textures come in clusters of two pixels and more.
//
// Every map's kitchen has the same bones (the shelf of frostings top left, the window right, the
// counter below) so she finds things in the same place on every map; LOOK says how each map
// dresses them. Everything is painted once when a screen first needs it (never per frame) into
// plain pixel bytes: the backdrops go onto little.js's scene canvas, the props become data URLs
// (strings, which the tablet cannot drop the way it drops a kept canvas) shown as the boxes' own
// backgrounds, so no box moves or changes size.

import { PR } from './pirateart.js';
import { mix, h2, vnoise } from './pixelkit.js';
import { littleMap } from './littlerules.js';
import { SCENES, MEADOW, OCEAN, INK, cell, sprite, selfEdge, inkEdge, paint, copyInto, clearOf, noiser, kelp, starfish, shell } from './littlescenes.js';

export const ART_W = 240; export const ART_H = 150;

// ---------- small helpers ----------

function toCanvas(b, W, H, cv = document.createElement('canvas')) {
  cv.width = W; cv.height = H;
  cv.getContext('2d').putImageData(new ImageData(b.data, W, H), 0, 0);
  return cv;
}
// data URLs of the props, made once (strings: nothing for the tablet to drop), through one scratch canvas
const URLS = new Map();
let scratch = null;
function urlOf(key, W, H, fn) {
  if (!URLS.has(key)) { scratch = scratch || document.createElement('canvas'); URLS.set(key, toCanvas(paint(W, H, fn), W, H, scratch).toDataURL()); }
  return URLS.get(key);
}
// the backdrops' bytes, kept as plain memory (not a canvas)
const BYTES = new Map();
function bytesOf(key, W, H, fn) {
  if (!BYTES.has(key)) BYTES.set(key, paint(W, H, fn).data);
  return BYTES.get(key);
}
const putBytes = (cv, d, W, H) => cv.getContext('2d').putImageData(new ImageData(d, W, H), 0, 0);
/** A Buf drawn into a w x h picture, inset one pixel so its outline fits, outlined by edge(). */
function boxSprite(px, w, h, draw, edge, inset = 1) { sprite(px, inset, inset, w - inset * 2, h - inset * 2, draw, edge); }

// ---------- shared colors ----------

const PORC = ['#94788c', '#c9aeb2', '#e8d6cc', '#fbf0e0', '#fffaf0', '#ffffff']; // porcelain: shade edge, lit edge, under, well, top, light
const GLASS = { edge: '#9fb6c2', shade: '#c4d6de', light: '#eef6f8', shine: '#ffffff' };
const SAGE = ['#56705e', '#6e8a70', '#8aa686', '#a8c2a0', '#cadcbc'];
const IRON = ['#1e1a20', '#2e2a30', '#4a4650', '#66626c', '#86828c', '#aaa6b0'];
const BARN = ['#4e2a20', '#6e3a2a', '#8a4c36', '#a05e44', '#b87454', '#d09070'];
const PINE = ['#5a3a24', '#8a5a34', '#b07a44', '#cc9a5c', '#e4bc80', '#f4dcaa'];
const BARNRED = ['#4a1418', '#6a2026', '#8a2c30', '#a83a3c', '#c04e4a', '#e07a70'];
const PAINTED = ['#2e4258', '#3a5068', '#4a6280', '#5a7694', '#6a88a6', '#8aa4be'];
const OAK = ['#3a2418', '#5a3a26', '#7a5234', '#966a44', '#b08458', '#cca474'];
const STONE = ['#7a7a8c', '#9a9aaa', '#b8b8c6', '#d4d4de'];
const BAMBOO = ['#6a5a2a', '#8a7838', '#ac9850', '#cab470', '#e4d090'];
const TEAK = ['#3a2418', '#5a3a24', '#7a5234', '#946644', '#ae7c56', '#cc9c70'];
const STRAW = ['#9a7a3a', '#b8964a', '#d4b464', '#e4c880'];
const CHOC = ['#2e1a14', '#4a2a1e', '#62382a', '#7a4a36', '#946044', '#ae7a58'];
const ICING = ['#c86a9a', '#e080b0', '#f0a0c8', '#f8c0dc', '#ffe0f0', '#ffffff'];
const STEEL = ['#2e3448', '#4a5268', '#6e7890', '#9aa4bc', '#c8d0e0', '#eef2f8'];
const DRIFT = ['#4e463e', '#6e645a', '#8e8274', '#aea08e', '#cabca6', '#e4d8c2']; // driftwood
const PORCH = ['#5a5a78', '#9a9cb8', '#c4c8da', '#e2e6f0', '#f6f8fc', '#ffffff']; // a conch house's white porch wood
const GOLD = ['#6a4a10', '#9a7020', '#c89a30', '#e8c050', '#f8e08a', '#fff4c8'];
const VIOLET = ['#2a1a4a', '#3e2a6a', '#54408a', '#6a56a6', '#8470bc', '#a490d4'];
const RAINBOW = ['#ff6b6b', '#ffa94d', '#ffe066', '#69db7c', '#74c0fc', '#b197fc'];
const LODGE = ['#3e6a50', '#528264', '#689a78', '#86b290']; // a park lodge's green paint
const LODGE_RED = ['#5a2e28', '#8a4a3c', '#a86250', '#bc7660', '#d4947a']; // and its red-brown boards
const BASE_FROST = ['#ff9ec4', '#74c0fc', '#ffe066']; // little.js's frostings, and the map's own one

// ---------- how each map dresses the games ----------
//
// wall: the kitchen wall's style (its colors are littleMap(theme).wall), beam: what runs along the
// top, wains: the wainscot under the shelf, window: its frame and what is round it, shelf and lid:
// the shelf of frostings and the jars' lids. plate, stand, bubble, oven, counter, jar, board: the
// props. book: the album's doodles, sticker: [sky, ground] inside a sticker of an animal from here.
export const LOOK = {
  'bg-meadow': {
    wall: { style: 'plaster', brick: true }, beam: { style: 'beam', wood: MEADOW.wood }, wains: { style: 'beadboard', C: SAGE, rail: MEADOW.wood },
    window: { style: 'frame', wood: MEADOW.wood, curtains: ['#a8304a', '#e0607e', '#f58cb0', '#ffd2e2'], sill: 'geranium' },
    shelf: { style: 'plank', wood: MEADOW.wood }, lid: { style: 'gingham', C: ['#e0546a', '#4f8ad8', '#e8a020', '#3f8a4c'] },
    plate: { kind: 'dish', C: PORC, front: ['#f58cb0'] }, stand: { kind: 'stem', C: PORC, band: '#f58cb0' }, bubble: { kind: 'cloud' },
    oven: { kind: 'dome', brick: ['#7a3a46', '#b0524a', '#d4785c', '#eea47c'], base: ['#e2ddde', '#c0bcc8', '#9894aa'], chimney: true },
    counter: { top: MEADOW.wood, front: 'doors', wood: MEADOW.wood },
    jar: { lid: 'gingham', C: ['#d43a52', '#f08a9a', '#fff4f0', '#8a5a40'] },
    board: MEADOW.wood, book: 'meadow', sticker: ['#d4ecf6', '#c8eab0'],
  },
  'bg-ocean': {
    wall: { style: 'dome', ribs: [94, 170] }, beam: { style: 'ring' }, wains: { style: 'tiles', C: ['#c890b0', '#e8b0cc', '#f2c4da'], rail: OCEAN.pearl },
    window: { style: 'porthole', metal: OCEAN.brass },
    shelf: { style: 'hung', wood: OCEAN.wood, rope: ['#a88a60', '#d8c098'] }, lid: { style: 'cork' },
    plate: { kind: 'shell', C: OCEAN.nacre }, stand: { kind: 'coral', C: OCEAN.coral[0] }, bubble: { kind: 'air' },
    oven: { kind: 'stove', metal: OCEAN.brass, door: 'round', pipe: true, dial: true, bubbles: true },
    counter: { top: ['#c8b890', '#e8dcbc', '#f4ecd4'], rope: ['#b09068', '#e0c8a0'], front: 'planks', wood: ['#5f7f92', '#7896a8', '#8eaabb', '#a4bccb', '#b8ccd8'], straps: OCEAN.brass, strapEvery: 116 },
    jar: { lid: 'shell', C: OCEAN.nacre, band: OCEAN.brass },
    board: ['#3c3538', '#6c5c4c', '#86735a', '#a28d6c', '#c4b08c', '#dccaa4'], book: 'ocean', sticker: ['#cdeefa', '#d6efe0'],
  },
  'bg-sunset': {
    wall: { style: 'boards', size: 7 }, beam: { style: 'beam', wood: DRIFT }, wains: { style: 'beadboard', C: ['#2f7c7c', '#3f9494', '#58aca8', '#78c2ba', '#a2d8cc'], rail: DRIFT },
    window: { style: 'frame', wood: DRIFT, curtains: ['#2f8a8a', '#5ab8b0', '#bfe8e0', '#f4fbf8'], sill: 'shells' },
    shelf: { style: 'hung', wood: DRIFT, rope: ['#a88a60', '#d8c098'] }, lid: { style: 'cap', shape: 'starfish', C: ['#e86a6a', '#4aa8b8', '#f0b040', '#58aca8'] },
    plate: { kind: 'dish', C: PORC, front: ['#58aca8'] }, stand: { kind: 'stem', C: PORC, band: '#58aca8' }, bubble: { kind: 'cloud', C: ['#ffffff', '#fde0d4'] },
    oven: { kind: 'dome', brick: ['#8a4a34', '#c07a52', '#dc9e74', '#f2c49a'], base: ['#ece2cc', '#d0c2a6', '#aa9a80'], chimney: true },
    counter: { top: ['#b8ac98', '#d4c8b0', '#ece2cc'], rope: ['#a88a60', '#d8c098'], front: 'planks', wood: ['#2a5e64', '#3a767a', '#4e8e8e', '#62a2a0', '#78b4b0'] },
    jar: { lid: 'cap', C: ['#c04a4a', '#e86a6a', '#ff9a8a'], top: 'starfish' },
    door: { C: ['#3c2c6c', '#4c3886', '#604c9e'], frame: DRIFT, glass: ['#9a8ec4', '#c4b8e0'] },
    board: DRIFT, book: 'sunset', sticker: ['#fcd8c4', '#f4e2b4'],
  },
  'bg-west': {
    wall: { style: 'plaster' }, beam: { style: 'beam', wood: PINE, vigas: [14, 36, 196, 224] }, wains: { style: 'beadboard', C: ['#2a6a6a', '#3a8282', '#529a96', '#6eb2aa'], rail: PINE, every: 12 },
    window: { style: 'frame', wood: PINE, curtains: ['#8a2a2a', '#c84a3a', '#ec8a6a', '#fbd8c4'], sill: 'cactus' },
    shelf: { style: 'plank', wood: PINE, brackets: 'horseshoe', iron: IRON.slice(1) }, lid: { style: 'cap', shape: 'tin', C: ['#9aa2aa', '#b8924c', '#9aa2aa', '#b8924c'] },
    plate: { kind: 'dish', C: ['#2c4878', '#4a6aa8', '#5a7cbc', '#7a9ad0', '#9ab4e0', '#c8d8f0'], front: ['#2c4878'] }, stand: { kind: 'stem', C: IRON.slice(1) }, bubble: { kind: 'cloud', C: ['#ffffff', '#f2e0cc'] },
    oven: { kind: 'stove', metal: IRON, pipe: true },
    counter: { top: ['#cc9a5c', '#e4bc80', '#f4dcaa'], front: 'planks', wood: BARN.slice(0, 5), straps: IRON, strapEvery: 116 },
    jar: { lid: 'cap', C: ['#6a7078', '#a8b0b8', '#d0d8e0'], top: 'star' },
    board: PINE, book: 'west', sticker: ['#bfe0f4', '#dce8b8'],
  },
  'bg-zion': {
    wall: { style: 'stone' }, beam: { style: 'beam', wood: PINE }, wains: { style: 'beadboard', C: LODGE, rail: PINE, every: 10 },
    window: { style: 'frame', wood: PINE, curtains: ['#2a6e74', '#4a9aa0', '#a4d8d4', '#f4fbf4'], sill: 'columbine' },
    shelf: { style: 'plank', wood: PINE, brackets: 'iron', iron: IRON.slice(1) }, lid: { style: 'cap', shape: 'pinecone', C: ['#5c8a5a', '#5c8a5a', '#5c8a5a', '#5c8a5a'] },
    // a camp plate: cream enamel with a green rim
    plate: { kind: 'dish', C: ['#8a7a68', '#c8b8a0', '#e8dcc4', '#faf0dc', '#fff8ea', '#ffffff'], front: ['#4e8a5e'] }, stand: { kind: 'stump', C: ['#6a3a28', '#8e5238', '#b0684a', '#dcae84', '#f0d0a8'] }, bubble: { kind: 'cloud', C: ['#ffffff', '#f4e2d2'] },
    oven: { kind: 'dome', brick: ['#8a3a34', '#b85c48', '#d8866a', '#f0b494'], base: ['#f8e8d0', '#dcc4a4', '#b49880'], chimney: true },
    counter: { top: PINE, front: 'doors', wood: LODGE_RED, straps: IRON },
    jar: { lid: 'cap', C: ['#3a6a48', '#5c8a5a', '#94bc80'], top: 'pinecone' },
    board: PINE, book: 'zion', sticker: ['#cfe8f4', '#cde4a4'],
  },
  // a conch house's kitchen: mint clapboards, white porch wood, Cuban tiles, a key lime on every lid
  'bg-keys': {
    wall: { style: 'boards', size: 6 }, beam: { style: 'beam', wood: PORCH, bunting: ['#ff7a9a', '#ffd04a', '#3ab8b0'] }, wains: { style: 'cuban', C: ['#e4ceb4', '#fcf0dc', '#f6bca6', '#8ccac2', '#fadc98'], rail: PORCH },
    window: { style: 'frame', wood: PORCH, shutters: ['#c84a5a', '#f07a72', '#ffa894'], sill: 'limes' },
    shelf: { style: 'plank', wood: PORCH, brackets: 'gingerbread' }, lid: { style: 'cap', shape: 'lime', C: ['#ffffff', '#ffffff', '#ffffff', '#ffffff'] },
    plate: { kind: 'dish', C: PORC, front: ['#7cc03a', '#b8ec60'] }, stand: { kind: 'conch', C: ['#a85a6a', '#d88a88', '#f4b0a4', '#ffd8c4', '#fff4e6'] }, bubble: { kind: 'cloud', C: ['#ffffff', '#d4f0ec'] },
    oven: { kind: 'stove', metal: ['#1c5058', '#2a7a80', '#4aa8a4', '#7cd0c4', '#b4ecdc', '#ffffff'], pipe: true, dial: true },
    counter: { top: ['#b4927c', '#d2b498', '#ead4b6'], rope: ['#b09068', '#f0dcb4'], front: 'planks', wood: ['#a84658', '#d0606a', '#e27a78', '#ec8c84', '#f6a494'] },
    jar: { lid: 'cap', C: ['#c4c8da', '#f6f8fc', '#ffffff'], top: 'lime' },
    board: ['#4a3440', '#6e5050', '#927062', '#b4927c', '#d2b498', '#f0dcc0'], book: 'keys', sticker: ['#c0ecf0', '#cceaa4'],
  },
  // a kitchen inside an upturned ship: its ribs and planks, tarred beams, brass, a coin on every lid
  'bg-pirate': {
    wall: { style: 'hull', size: 7, wood: PR.tar }, beam: { style: 'beam', wood: PR.tar.slice(1, 7), bunting: [PR.red[2], PR.bone[3], PR.iron[1]] }, wains: { style: 'beadboard', C: [PR.red[0], '#7e2432', PR.red[1], '#a83440'], rail: PR.tar.slice(1, 7), every: 9 },
    window: { style: 'porthole', metal: [PR.gold[0], '#94601c', PR.gold[1], PR.gold[2], PR.gold[3], PR.gold[4]] },
    shelf: { style: 'hung', wood: PR.tar.slice(1, 7), rope: [PR.sand[2], PR.sand[4]] }, lid: { style: 'cap', shape: 'coin', C: [PR.iron[2], PR.iron[2], PR.iron[2], PR.iron[2]] },
    // a pewter plate with a gold rim, on a keg
    plate: { kind: 'dish', C: ['#7a7a8a', '#a8a8b8', '#c8c8d4', '#dcdce6', '#ececf4', '#ffffff'], front: [PR.gold[2], PR.gold[3]] }, stand: { kind: 'barrel', C: [PR.tar[1], PR.tar[3], PR.tar[4], PR.tar[5], PR.tar[6]], hoop: [PR.iron[3], PR.iron[1]] }, bubble: { kind: 'cloud', C: ['#ffffff', '#f6e6c8'] },
    oven: { kind: 'stove', metal: IRON, pipe: true, dial: true },
    counter: { top: [PR.tar[5], PR.tar[6], PR.tar[7]], rope: [PR.sand[2], PR.sand[5]], front: 'planks', wood: PR.tar.slice(1, 6), straps: OCEAN.brass, strapEvery: 116 },
    jar: { lid: 'cap', C: [PR.red[1], PR.red[2], PR.red[3]], top: 'jolly' },
    board: PR.tar.slice(1, 7), book: 'pirate', sticker: ['#cfeee0', '#f4e0b0'],
  },
  'bg-fjord': {
    wall: { style: 'boards', size: 8, log: true }, beam: { style: 'beam', wood: PINE }, wains: { style: 'beadboard', C: PINE.slice(1), rail: PINE, every: 6 },
    window: { style: 'frame', wood: BARNRED, curtains: ['#3a5a8a', '#7a9ac8', '#dce6f4', '#ffffff'], sill: 'snow' },
    shelf: { style: 'plank', wood: PINE, paint: ['#c04e4a', '#3a6aa8', '#f4f0e0'] }, lid: { style: 'cap', shape: 'knit', C: ['#c04e4a', '#3a6aa8', '#e8b040', '#4a8a5a'] },
    plate: { kind: 'dish', C: PORC, front: ['#3a5aa0', '#3a5aa0', '#fbf0e0', '#fbf0e0'] }, stand: { kind: 'stem', C: PORC, band: '#3a5aa0' }, bubble: { kind: 'cloud', C: ['#ffffff', '#d8e6f2'] },
    oven: { kind: 'stove', metal: ['#1e2430', '#2a3448', '#5a6e90', '#9aaccc', '#dce6f2', '#ffffff'], tiles: ['#8aa0c4', '#3a5aa0', '#f4f6fa'], pipe: true },
    counter: { top: PINE, front: 'doors', wood: PAINTED },
    jar: { lid: 'cap', C: ['#8a2c30', '#c04e4a', '#e88a80'], top: 'pompom' },
    door: { C: BARNRED.slice(2, 5), frame: ['#4a5a6a', '#8a9aaa', '#a8b6c4', '#e0e8f0', '#f4f8fc'], glass: ['#5a8cbc', '#9cc0e0'] },
    board: PINE, book: 'fjord', sticker: ['#cfe4f4', '#d4e4c8'],
  },  'bg-castle': {
    wall: { style: 'stone' }, beam: { style: 'beam', wood: OAK, bunting: ['#d8403a', '#f0b030', '#3a6ab8'] }, wains: { style: 'panels', C: OAK.slice(1), rail: OAK },
    window: { style: 'arch', stone: STONE, lead: '#4a4458' },
    shelf: { style: 'plank', wood: OAK, brackets: 'iron', iron: IRON.slice(1) }, lid: { style: 'cap', shape: 'crown', C: ['#b03a4a', '#3a5aa8', '#7a4ab0', '#3a8a5a'] },
    plate: { kind: 'dish', C: ['#7a7a8a', '#a8a8b8', '#c8c8d4', '#dcdce6', '#ececf4', '#ffffff'], front: ['#e8b030'] }, stand: { kind: 'stem', C: ['#8a6a1a', '#c89a30', '#e8b840', '#f8d870', '#fff0b0'] }, bubble: { kind: 'cloud' },
    oven: { kind: 'dome', brick: ['#5a5a6a', '#8a8a9a', '#a8a8b8', '#c8c8d4'], base: ['#d8d2c4', '#b0a898', '#8a8274'], chimney: true },
    counter: { top: OAK, front: 'doors', wood: OAK.slice(0, 5), straps: IRON },
    jar: { lid: 'cap', C: ['#8a6a1a', '#c89a30', '#f0c850'], top: 'crown' },
    door: { style: 'tapestry', C: ['#46205e', '#5c2c7a', '#744096'], frame: OAK, gold: ['#8a6a1a', '#d8a838', '#f8d870'] },
    board: OAK, book: 'castle', sticker: ['#cfe6f6', '#cdeab8'],
  },  'bg-volcano': {
    wall: { style: 'weave' }, beam: { style: 'bamboo', C: BAMBOO, cord: '#8a5a3a' }, wains: { style: 'bamboo', C: BAMBOO, rail: BAMBOO },
    window: { style: 'frame', wood: ['#4a3a1e', ...BAMBOO], blind: ['#8a6a3a', '#c8a868', '#dcc080', '#f0dca0'] },
    shelf: { style: 'plank', wood: ['#4a3a1e', ...BAMBOO] }, lid: { style: 'cap', shape: 'coconut', C: ['#8a5a34', '#8a5a34', '#8a5a34', '#8a5a34'] },
    plate: { kind: 'leaf', C: ['#1f5a2a', '#2f7a36', '#3f9a44', '#5ab45a', '#a8dc8a'] }, stand: { kind: 'stump', C: ['#4a2e1e', '#6a4428', '#8a5a34', '#c8a070', '#e4c49a'] }, bubble: { kind: 'cloud' },
    oven: { kind: 'dome', brick: ['#2e2a30', '#4a4448', '#625c62', '#7e787e'], base: ['#8a8088', '#5e5660', '#3e3840'], chimney: true },
    counter: { top: BAMBOO.slice(2).concat(['#f4e4b0']).slice(0, 3), front: 'planks', wood: ['#4a3a1e', '#6a5a2a', '#8a7838', '#9a8840', '#ac9850'] },
    jar: { lid: 'cap', C: ['#4a2e1e', '#6a4428', '#8a5a34'], top: 'hibiscus' },
    door: { style: 'curtain', C: ['#1f6464', '#2f7c7a', '#4a9894'], frame: ['#4a3a1e', ...BAMBOO] },
    board: ['#4a3a1e', ...BAMBOO], book: 'volcano', sticker: ['#d4e8f4', '#cfe4b8'],
  },  'bg-rainforest': {
    wall: { style: 'boards', dir: 'v', size: 5, nodes: 16 }, beam: { style: 'thatch', C: STRAW }, wains: { style: 'basket', C: ['#9a7a40', '#ac8c4a', '#bc9c58', '#ccae6a'], rail: TEAK },
    window: { style: 'frame', wood: TEAK, leaves: ['#1f5c2a', '#2f7d3b', '#4a9a48', '#7cc05a'] },
    shelf: { style: 'hung', wood: TEAK, rope: ['#2f7d3b', '#58a656'] }, lid: { style: 'cap', shape: 'leaf', C: ['#c05a3a', '#e0a040', '#a0506a', '#5a8a3a'] },
    plate: { kind: 'dish', C: TEAK, front: ['#7a5234'] }, stand: { kind: 'stump', C: ['#3a2418', '#5a3a24', '#7a5234', '#c8a070', '#e4c49a'] }, bubble: { kind: 'cloud', C: ['#ffffff', '#dceedc'] },
    oven: { kind: 'dome', brick: ['#7a3a22', '#a8583a', '#c4744c', '#de966a'], base: ['#d4bc8c', '#ac9464', '#86704a'], chimney: true },
    counter: { top: ['#cc9c70', '#e0bc90', '#f0d8b0'], front: 'planks', wood: TEAK.slice(0, 5) },
    jar: { lid: 'cap', C: ['#1f5c2a', '#2f7d3b', '#58a656'], top: 'leaf' },
    board: TEAK, book: 'rainforest', sticker: ['#d4ecd8', '#b8dca0'],
  },  'bg-rainbow': {
    wall: { style: 'plaster' }, beam: { style: 'awning', C: ['#ff7aa8', '#fff4f8', '#c84a7a'] }, wains: { style: 'tiles', C: ['#c8905a', '#e4b47c', '#f0c892'], rail: ICING, grid: 12 },
    window: { style: 'arch', stone: ['#c86a9a', '#f0a0c8', '#f8c0dc', '#ffe0f0'], icing: true },
    shelf: { style: 'plank', wood: CHOC, brackets: 'cane' }, lid: { style: 'cap', shape: 'gumdrop', C: ['#ff6b8a', '#74c0fc', '#ffd43b', '#b197fc'] },
    plate: { kind: 'dish', C: PORC, front: ['#ff7aa8', '#ff7aa8', '#ffffff', '#ffffff'] }, stand: { kind: 'stem', C: PORC, stripe: '#ff5a7a' }, bubble: { kind: 'cloud', C: ['#ffffff', '#f6dcf0'] },
    oven: { kind: 'dome', brick: ['#c06a9a', '#e88ab8', '#f6b0d2', '#ffd6ea'], base: ['#ffffff', '#e8d0e8', '#c8a8c8'], chimney: true },
    counter: { top: ICING, front: 'doors', wood: CHOC.slice(1) },
    jar: { lid: 'cap', C: ['#c84a7a', '#ff7aa8', '#ffc0d8'], top: 'lollipop' },
    door: { C: ['#3e9478', '#52ae90', '#74c8aa'], frame: CHOC, glass: ['#ffb0d0', '#ffe0ee'], heart: true },
    board: CHOC, book: 'rainbow', sticker: ['#fce0f4', '#c8f0d8'],
  },  'bg-space': {
    wall: { style: 'panels', w: 40, h: 30 }, beam: { style: 'strip', metal: STEEL, light: '#ffe08a' }, wains: { style: 'tiles', C: ['#5a6480', '#7a86a2', '#8e9ab4'], rail: STEEL, grid: 10 },
    window: { style: 'porthole', metal: ['#2e3448', '#6e7890', '#9aa4bc', '#c8d0e0', '#eef2f8', '#ffffff'] },
    shelf: { style: 'rail', metal: STEEL, light: '#7ee0ff' }, lid: { style: 'cap', shape: 'tin', C: ['#e8ecf4', '#e8ecf4', '#e8ecf4', '#e8ecf4'] },
    plate: { kind: 'dish', C: PORC, front: ['#5a8ad8'] }, stand: { kind: 'stem', C: STEEL.slice(1) }, bubble: { kind: 'cloud', C: ['#ffffff', '#dce4f0'] },
    oven: { kind: 'stove', metal: ['#3a4058', '#5a6078', '#9aa4bc', '#cfd6e4', '#eef2f8', '#ffffff'], dial: true },
    counter: { top: STEEL.concat(['#ffffff']), front: 'doors', wood: ['#3e4660', '#566078', '#6e7a96', '#8692ae', '#a2aec6'] },
    jar: { lid: 'cap', C: ['#6e7890', '#c8d0e0', '#eef2f8'], top: 'antenna' },
    door: { style: 'hatch', C: ['#1e2a62', '#2a3a78', '#3e4e96'], frame: STEEL, glass: ['#141c3c', '#3a4a78'] },
    board: STEEL, book: 'space', sticker: ['#3a4878', '#8a90a8'],
  },
  'bg-galaxy': {
    wall: { style: 'panels', w: 40, h: 30, trim: '#c8a868', field: 0.5 }, beam: { style: 'strip', metal: GOLD, light: '#a8f0ff' }, wains: { style: 'tiles', C: ['#4a3488', '#6a50a8', '#8068bc'], rail: GOLD, grid: 10 },
    window: { style: 'porthole', metal: GOLD },
    shelf: { style: 'rail', metal: GOLD, light: '#ff9ad8' }, lid: { style: 'cap', shape: 'star', C: ['#6a50a8', '#6a50a8', '#6a50a8', '#6a50a8'] },
    plate: { kind: 'dish', C: ['#7a68a8', '#a898d0', '#c8bce4', '#ddd4f0', '#eee8f8', '#ffffff'], front: ['#e8c050'] }, stand: { kind: 'stem', C: GOLD.slice(1) }, bubble: { kind: 'cloud', C: ['#ffffff', '#e4dcf6'] },
    oven: { kind: 'stove', metal: ['#2a1a5a', '#4a3488', '#7a5ac0', '#a890e0', '#d8ccf4', '#ffffff'], pipe: true, dial: true },
    counter: { top: ['#3e2a6a', '#6a56a6', '#8a78c0', '#b0a2d8', '#d4caf0', '#f4f0fc'], front: 'doors', wood: VIOLET.slice(0, 5) },
    jar: { lid: 'cap', C: ['#3e2a6a', '#6a56a6', '#a490d4'], top: 'star' },
    door: { style: 'hatch', C: ['#1f5a64', '#2a6e78', '#3a828a'], frame: GOLD, glass: ['#231446', '#5a4a9a'] },
    board: VIOLET, book: 'galaxy', sticker: ['#2e1c5e', '#2a7280'],
  },
};
const look = (theme) => LOOK[theme] || LOOK['bg-meadow'];

// ---------- the outdoors (littlescenes.js), onto little.js's canvases ----------

const scene = (theme) => SCENES[theme] || SCENES['bg-meadow'];
const hubBytes = (theme) => bytesOf(`hub|${theme}`, ART_W, ART_H, scene(theme).hub);

/** The outdoors behind the hub and the puzzles (and the book), onto the scene canvas. */
export function paintOutdoor(cv, theme) {
  cv.width = ART_W; cv.height = ART_H;
  putBytes(cv, hubBytes(theme), ART_W, ART_H);
}
/** The puzzle picture's place (120 x 80, PW x PH in little.js), before the animal goes on. */
export function paintPuzzleScene(cv, theme) {
  const W = cv.width; const H = cv.height;
  putBytes(cv, bytesOf(`puz|${theme}|${W}x${H}`, W, H, (px) => scene(theme).puzzle(px, W, H)), W, H);
}

// ---------- the bakery: one kitchen, dressed for each map ----------

// behind the wish bubble, the cookie, the oven and the plate the wall is flat (art pixels)
const KITCHEN_CALM = [[48, 0, 176, 92]];
const textured = clearOf(KITCHEN_CALM, 0);

/** The walls: fill(px, W, H, [w0, w1], K, ok) paints the whole wall; ok(x, y): where texture may go. */
const WALLS = {
  // plaster in the wall's first color, faint patches of its second near the edges, a patch of bare brick
  plaster(px, W, H, [w0, w1], K) {
    const lo = mix(w0, w1, 0.45); const hi = mix(w0, '#fffaf0', 0.18); const noise = noiser(26, 61);
    for (let y = 0; y < H; y += 1) { // in runs of one color along a row
      let run = w0; let from = 0;
      for (let x = 0; x < W; x += 1) {
        let c = w0;
        if (textured(x, y)) { const n = noise(x, y * 1.3) + (cell(x, y, 64) - 0.5) * 0.08; if (n > 0.74) c = lo; else if (n < 0.2) c = hi; }
        if (c !== run) { px(from, y, run, x - from, 1); run = c; from = x; }
      }
      px(from, y, run, W - from, 1);
    }
    if (!K.brick) return;
    const patch = (x, y) => ((x + 0.5 - 22) / 14) ** 2 + ((y + 0.5 - 21) / 7) ** 2 + (cell(x, y, 66) - 0.5) * 0.5 < 1;
    for (let y = 10; y < 32; y += 1) for (let x = 4; x < 42; x += 1) {
      if (!patch(x, y)) { if (patch(x - 1, y - 1)) px(x, y, hi); else if (patch(x + 1, y + 1)) px(x, y, lo); continue; }
      const row = Math.floor(y / 3); const joint = y % 3 === 2 || (x + (row % 2) * 4) % 8 === 0;
      px(x, y, joint ? '#ecd2b0' : (h2(Math.floor((x + (row % 2) * 4) / 8), row, 67) > 0.5 ? '#d8a27c' : '#cc9470'));
    }
  },
  // boards (shiplap, logs, split bamboo) K.size wide, K.dir 'h' or 'v', in the wall's two colors; the
  // seams, a log's rounded light and bamboo's nodes only away from the calm middle
  boards(px, W, H, [w0, w1], K) {
    const n = K.size || 7; const seam = mix(w1, '#5a3a2a', 0.2); const hi = mix(w0, '#ffffff', 0.3); const half = mix(w0, w1, 0.45);
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const a = K.dir === 'v' ? x : y; const b = K.dir === 'v' ? y : x; const i = Math.floor(a / n); const u = a % n;
        let c = h2(i, Math.floor((b + i * 23) / 64), 81) > 0.5 ? w0 : half;
        if (!textured(x, y)) c = u === n - 1 ? w1 : c;
        else if (u === n - 1) c = seam;
        else if (K.log && u === 0) c = hi;
        else if (K.log && u >= n - 3) c = w1;
        else if (K.nodes && (b + i * 9) % K.nodes < 2) c = (b + i * 9) % K.nodes ? hi : w1;
        else if (!K.log && (b + i * 37) % 64 === 0) c = seam; // the boards' ends
        px(x, y, c);
      }
    }
  },
  // the inside of a ship: planks running along it, and at each side the great ribs, bent in toward the keel
  hull(px, W, H, w, K) {
    WALLS.boards(px, W, H, w, K);
    const Wd = K.wood.map((c) => mix(c, w[1], 0.2));
    for (const [x0, side] of [[1, 1], [43, 1], [180, -1], [219, -1]]) for (let y = 8; y < 90; y += 1) {
      const x = Math.round(x0 + side * ((90 - y) / 82) ** 2 * (side > 0 ? 3 : 3));
      if (x > 47 - 5 && x + 5 > 48 && x < 176) continue;
      px(x, y, Wd[5], 1, 1); px(x + 1, y, Wd[4], 2, 1); px(x + 3, y, Wd[2], 1, 1); if (textured(x + 4, y)) px(x + 4, y, mix(w[1], '#5a3a2a', 0.18), 1, 1);
      if (y % 16 === 5) px(x + 1, y, Wd[1], 1, 1); // a peg
    }
  },
  // big panels (K.w x K.h) with seams and rivets at their corners, away from the calm middle; K.trim: a band along each seam,
  // K.field: how far toward the second color the panels' own color goes
  panels(px, W, H, [c0, w1], K) {
    const w0 = mix(c0, w1, K.field || 0); const pw = K.w || 40; const ph = K.h || 30; const seam = mix(w1, '#3a4058', 0.2); const hi = mix(w0, '#ffffff', 0.3);
    const m35 = mix(w0, w1, 0.35); const m50 = mix(w0, w1, 0.5);
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const u = x % pw; const v = y % ph; const calm = !textured(x, y); const k = (Math.floor(x / pw) + Math.floor(y / ph)) % 2;
        let c = k && !calm ? m35 : w0;
        if (u === pw - 1 || v === ph - 1) c = calm ? m50 : K.trim || seam;
        else if (!calm && (u === 0 || v === 0)) c = hi;
        else if (!calm && (u === 3 || u === pw - 4) && (v === 3 || v === ph - 4)) c = seam;
        px(x, y, c);
      }
    }
  },
  // a woven mat: strands two pixels wide, over and under in blocks of six; only the faintest weave in the calm middle
  weave(px, W, H, [w0, w1]) {
    const sh = mix(w1, '#6a4a30', 0.08); const hi = mix(w0, '#ffffff', 0.15); const m50 = mix(w0, w1, 0.5);
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const bx = Math.floor(x / 6); const by = Math.floor(y / 6); const horiz = (bx + by) % 2 === 0;
        const u = (horiz ? y : x) % 6;
        const calm = !textured(x, y);
        px(x, y, calm ? (u >= 4 ? m50 : w0) : u >= 4 ? sh : u === 0 ? hi : (horiz ? w0 : m50));
      }
    }
  },
  // dressed stone: blocks of 12 x 6 in courses, the wall's two colors; the mortar darker away from the calm middle
  stone(px, W, H, [w0, w1]) {
    const mortar = mix(w1, '#5a5048', 0.22); const lit = mix(w0, '#ffffff', 0.2); const m60 = mix(w0, w1, 0.6); const m50 = mix(w0, w1, 0.5);
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const row = Math.floor(y / 6); const u = (x + (row % 2) * 6) % 12; const v = y % 6; const k = Math.floor((x + (row % 2) * 6) / 12);
        const calm = !textured(x, y);
        let c = calm || h2(k, row, 83) > 0.4 ? w0 : m60;
        if (u === 11 || v === 5) c = calm ? m50 : mortar;
        else if (!calm && v === 0 && u < 10) c = lit;
        px(x, y, c);
      }
    }
  },
  // the panels of a dome, every other one a shade deeper, soft light dancing on them, pearl ribs
  dome(px, W, H, [w0, w1], K) {
    const wl = mix(w0, '#e8f8ff', 0.2); const wd = mix(w1, '#2a5a8a', 0.18); const Pe = OCEAN.pearl;
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const pan = x >= K.ribs[0] && x < K.ribs[1] ? 1 : 0;
        let c = pan ? w1 : w0;
        const X2 = x >> 1; const Y2 = y >> 1;
        const net = Math.abs(vnoise(X2 * 1.1, Y2, 7, 71) - vnoise(X2, Y2 * 1.15 + 9, 7, 72));
        if (net < 0.045 && vnoise(x, y, 40, 73) > (textured(x, y) ? 0.42 : 0.7)) c = pan ? w0 : wl;
        px(x, y, c);
      }
    }
    for (const x of K.ribs) { px(x - 1, 0, Pe[3], 1, H); px(x, 0, Pe[2], 1, H); px(x + 1, 0, Pe[1], 1, H); px(x + 2, 0, wd, 1, H); }
  },
};

/** What runs along the top. */
const BEAMS = {
  beam(px, W, K, [, w1]) {
    const Wd = K.wood;
    const under = mix(w1, Wd[3], 0.25);
    for (let x = 0; x < W; x += 1) px(x, 8, under, 1, 2 + (cell(x, 8, 63) > 0.6 ? 2 : 0));
    px(0, 0, Wd[2], W, 8); px(0, 0, Wd[3], W, 2); px(0, 7, Wd[1], W, 1);
    for (let x = 6; x < W; x += 31) { px(x, 3, Wd[1], 3, 2); px(x + 1, 3, Wd[0], 1, 1); }
    for (let x = 18; x < W; x += 23) px(x, 4, Wd[1], 6, 1);
    // bunting: little pennants hung under the beam, away from the calm middle
    if (K.bunting) for (let x = 2; x < W; x += 8) { if (x > 40 && x < 172) continue; const c = K.bunting[(x >> 3) % K.bunting.length]; for (let i = 0; i < 4; i += 1) px(x + i, 10 + i, c, 6 - 2 * i, 1); px(x, 9, '#7a6a5a', 8, 1); }
    // vigas: the round ends of the roof's logs, out of the wall (only away from the calm middle)
    for (const vx of K.vigas || []) {
      for (let y = 9; y < 18; y += 1) for (let x = vx - 5; x < vx + 5; x += 1) {
        const d = Math.hypot(x + 0.5 - vx, y + 0.5 - 13);
        if (d < 4.4) px(x, y, d > 3.4 ? Wd[1] : d > 1.6 ? ((x - vx) + (y - 13) < 0 ? Wd[4] : Wd[3]) : Wd[2]);
      }
      px(vx - 4, 18, mix(w1, Wd[1], 0.3), 9, 1);
    }
  },
  // a metal band along the top, little lights in it
  strip(px, W, K) {
    const M = K.metal;
    px(0, 0, M[2], W, 9); px(0, 0, M[3], W, 2); px(0, 7, M[1], W, 1); px(0, 8, M[0], W, 1);
    for (let x = 10; x < W; x += 20) { px(x, 3, M[1], 4, 3); px(x + 1, 3, K.light, 2, 2); }
  },
  // a candy-striped awning along the top, its edge in scallops
  awning(px, W, K) {
    const [c0, c1, sh] = K.C;
    for (let x = 0; x < W; x += 1) {
      const stripe = (x >> 2) % 2 ? c1 : c0; const sc = x % 8; const drop = sc === 0 || sc === 7 ? 0 : sc === 1 || sc === 6 ? 2 : 3;
      px(x, 0, stripe, 1, 10 + drop); px(x, 0, mix(stripe, '#ffffff', 0.3), 1, 2); px(x, 9 + drop, mix(stripe, sh, 0.4), 1, 1);
    }
  },
  // a thatch fringe along the top: layers of straw, its ragged ends hanging
  thatch(px, W, K) {
    const T = K.C;
    for (let x = 0; x < W; x += 1) {
      const len = 9 + Math.round(h2(x >> 1, 1, 91) * 4) + ((x >> 3) % 2);
      for (let y = 0; y < len; y += 1) px(x, y, y < 3 ? T[1] : y === len - 1 ? T[0] : ((x >> 1) + (y >> 2)) % 3 === 0 ? T[2] : T[3]);
      if (h2(x >> 1, 2, 92) > 0.8) px(x, 4, T[1], 1, 1);
    }
  },
  // a bamboo pole along the top, its nodes, lashed to the wall
  bamboo(px, W, K, [, w1]) {
    const B = K.C;
    px(0, 0, mix(w1, B[0], 0.4), W, 3);
    px(0, 3, B[3], W, 2); px(0, 5, B[2], W, 3); px(0, 8, B[1], W, 1); px(0, 9, mix(w1, B[0], 0.3), W, 1);
    for (let x = 14; x < W; x += 34) { px(x, 3, B[1], 2, 6); px(x + 2, 3, B[4], 1, 5); }
    for (let x = 30; x < W; x += 68) { px(x, 2, K.cord, 4, 8); px(x, 4, mix(K.cord, '#000000', 0.2), 4, 1); px(x, 7, mix(K.cord, '#000000', 0.2), 4, 1); }
  },
  ring(px, W, K, wall) {
    const Pe = OCEAN.pearl; const wd = mix(wall[1], '#2a5a8a', 0.18);
    px(0, 0, Pe[2], W, 9); px(0, 0, Pe[3], W, 2); px(0, 7, Pe[1], W, 1); px(0, 9, wd, W, 1);
    for (let x = 12; x < W; x += 25) { px(x, 3, OCEAN.brass[3], 2, 2); px(x, 3, OCEAN.brass[4], 1, 1); }
  },
};

/** The wainscot from `top` down (the counter covers its foot). */
const WAINS = {
  beadboard(px, W, H, top, K) {
    const R = K.rail; const C = K.C;
    px(0, top - 3, R[3], W, 2); px(0, top - 1, R[2], W, 1);
    const n = K.every || 8;
    for (let y = top; y < H; y += 1) for (let x = 0; x < W; x += 1) { const g = x % n; px(x, y, g === 0 ? C[1] : g === 1 ? C[3] : C[2]); }
  },
  // a basket weave, strands four pixels wide, over and under
  basket(px, W, H, top, K) {
    const C = K.C; const R = K.rail;
    px(0, top - 3, R[3], W, 2); px(0, top - 1, R[1], W, 1);
    for (let y = top; y < H; y += 1) for (let x = 0; x < W; x += 1) {
      const horiz = ((x >> 3) + ((y - top) >> 3)) % 2 === 0; const u = (horiz ? y - top : x) % 4;
      px(x, y, u === 3 ? C[0] : u === 0 ? C[3] : horiz ? C[2] : C[1]);
    }
  },
  // bamboo poles side by side, their nodes staggered
  bamboo(px, W, H, top, K) {
    const C = K.C; const R = K.rail;
    px(0, top - 3, R[3], W, 2); px(0, top - 1, R[1], W, 1);
    for (let y = top; y < H; y += 1) for (let x = 0; x < W; x += 1) {
      const i = Math.floor(x / 6); const u = x % 6; const node = (y - top + i * 5) % 14;
      px(x, y, u === 5 ? C[0] : node < 2 ? (node ? C[3] : C[1]) : u === 0 ? C[3] : u === 4 ? C[1] : C[2]);
    }
  },
  // cement tiles, as the Cuban cigar makers brought them: a star in a ring of petals, corner to corner. C: grout, tile, petal, star, heart
  cuban(px, W, H, top, K) {
    const C = K.C; const R = K.rail;
    px(0, top - 3, R[4], W, 2); px(0, top - 1, R[1], W, 1);
    const T = ['gttttttt', 'tpptttpp', 'tppttspp', 'tttsssst', 'ttsshhss', 'ttsshhss', 'tttsssst', 'tpptsspp'];
    const pal = { g: C[0], t: C[1], p: C[2], s: C[3], h: C[4] };
    for (let y = top; y < H; y += 1) for (let x = 0; x < W; x += 1) px(x, y, pal[T[(y - top) % 8][x % 8]]);
  },
  // raised panels in a frame of rails and stiles
  panels(px, W, H, top, K) {
    const C = K.C; const R = K.rail;
    px(0, top - 3, R[3], W, 2); px(0, top - 1, R[1], W, 1);
    for (let y = top; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const u = x % 24; const v = y - top;
        const frame = u < 3 || v < 3; const bevel = (u === 3 || v === 3) ? C[3] : (u === 23 ? C[1] : null);
        px(x, y, frame ? C[2] : bevel || C[2 + (u > 5 && u < 21 && v > 5 ? 0 : 0)]);
        if (!frame && u > 5 && u < 21 && v > 5) px(x, y, u === 6 || v === 6 ? C[1] : C[3]);
      }
    }
  },
  tiles(px, W, H, top, K) {
    const R = K.rail; const [grout, face, lit] = K.C;
    px(0, top - 3, R[3], W, 2); px(0, top - 1, R[0], W, 1);
    for (let y = top; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const row = Math.floor((y - top) / 8); const u = (x + (K.grid ? 0 : (row % 2) * 8)) % (K.grid || 16); const v = (y - top) % 8;
        px(x, y, u === (K.grid || 16) - 1 || v === 7 ? grout : v === 0 ? lit : face);
      }
    }
  },
};

/** A window onto the map: its frame, and the view (littlescenes.js view()) inside. */
const WINDOWS = {
  // a wood frame with four panes, a sill with a pot of geraniums, curtains tied back and a scalloped valance
  frame(px, K, view) {
    const Wd = K.wood; const X = 170; const Y = 26; const ww = 64; const wh = 52;
    px(X - 3, Y - 3, Wd[1], ww + 6, wh + 6); px(X - 2, Y - 2, Wd[3], ww + 4, wh + 4); px(X - 2, Y - 2, Wd[4], ww + 4, 1); px(X - 2, Y - 2, Wd[4], 1, wh + 4);
    copyInto(px, X, Y, paint(ww, wh, view).px.bytes);
    px(X + ww / 2 - 1, Y, Wd[3], 3, wh); px(X + ww / 2, Y, Wd[4], 1, wh); px(X, Y + wh / 2 - 1, Wd[3], ww, 3); px(X, Y + wh / 2 - 1, Wd[4], ww, 1);
    px(X, Y, Wd[2], 2, wh); px(X, Y, Wd[2], ww, 2);
    px(X - 6, Y + wh + 2, Wd[4], ww + 12, 2); px(X - 6, Y + wh + 4, Wd[3], ww + 12, 2); px(X - 6, Y + wh + 6, Wd[1], ww + 12, 1);
    if (K.sill === 'geranium') {
      const gx = X + 6; const gy = Y + wh - 6;
      px(gx, gy + 3, '#d4785c', 10, 5); px(gx + 1, gy + 3, '#eea47c', 2, 4); px(gx + 7, gy + 3, '#b0524a', 3, 5); px(gx - 1, gy + 2, '#b0524a', 12, 2); px(gx - 1, gy + 2, '#d4785c', 11, 1);
      for (const [cx, cy, r] of [[gx + 2, gy - 1, 3], [gx + 7, gy - 2, 3.4], [gx + 5, gy + 1, 3]]) for (let y = Math.floor(cy - r); y <= cy + r; y += 1) for (let x = Math.floor(cx - r); x <= cx + r; x += 1) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) px(x, y, (x - cx) + (y - cy) < -1 ? '#6cb85a' : (x - cx) + (y - cy) > 1.5 ? '#33704a' : '#4a9450');
      for (const [fx, fy] of [[gx + 1, gy - 4], [gx + 6, gy - 6], [gx + 8, gy - 2]]) { px(fx, fy, '#e0546a', 2, 2); px(fx, fy, '#ff9a9a', 1, 1); px(fx + 1, fy + 1, '#a8304a', 1, 1); }
    }
    if (K.leaves) {
      // leaves growing in round the frame's corners
      const L = K.leaves;
      const leaf = (x, y, a) => { for (let t = 0; t < 12; t += 0.5) { const w = t < 3 || t > 9 ? 2 : 3; const X2 = Math.round(x + Math.cos(a) * t); const Y2 = Math.round(y + Math.sin(a) * t + t * t * 0.03); px(X2, Y2, L[2], w, 2); px(X2, Y2, L[3], w - 1, 1); px(X2, Y2 + 2, L[1], w, 1); } };
      // only above the window: the wall by the cookie stays calm
      for (const a of [-2.5, -1.9]) leaf(X + 12, Y - 2, a);
      for (const a of [-1.8, -1.2, -0.7]) leaf(X + ww - 12, Y - 2, a);
    }
    if (K.blind) {
      // a reed blind rolled half down: reeds in bands, a cord at each side
      const R = K.blind; const bh = 16;
      for (let y = Y; y < Y + bh; y += 1) px(X, y, (y - Y) % 3 === 2 ? R[0] : (y - Y) % 6 < 3 ? R[2] : R[1], ww, 1);
      px(X - 1, Y + bh, R[0], ww + 2, 3); px(X - 1, Y + bh, R[3], ww + 2, 1);
      for (const cx of [X + 8, X + ww - 10]) px(cx, Y + bh + 3, R[0], 1, 6);
    }
    if (K.sill === 'snow') {
      for (let x = X - 6; x < X + ww + 6; x += 1) { const h = 2 + (cell(x, 3, 171) > 0.5 ? 1 : 0) + ((x - X) % 23 < 6 ? 1 : 0); px(x, Y + wh + 2 - h, '#ffffff', 1, h); px(x, Y + wh + 2, '#d8e6f2', 1, 1); }
      // frost in the panes' corners
      for (const [fx, fy, sx, sy2] of [[X + 2, Y + 2, 1, 1], [X + ww - 3, Y + 2, -1, 1], [X + 2, Y + wh - 3, 1, -1], [X + ww - 3, Y + wh - 3, -1, -1], [X + ww / 2 - 3, Y + wh / 2 - 3, -1, -1], [X + ww / 2 + 2, Y + wh / 2 + 2, 1, 1]]) {
        for (let i = 0; i < 6; i += 1) for (let j = 0; j < 6 - i; j += 1) if ((i + j) < 5 && cell(fx + i, fy + j, 173) > 0.3) px(fx + sx * i, fy + sy2 * j, 'rgba(240,248,255,0.7)', 1, 1);
      }
    }
    if (K.sill === 'cactus') {
      const gx = X + 6; const gy = Y + wh - 6; const C = ['#2e6a3a', '#3f8a4a', '#58a656', '#7cc070'];
      px(gx, gy + 2, '#c06a42', 10, 6); px(gx - 1, gy + 1, '#a85a38', 12, 2); px(gx - 1, gy + 1, '#d8845a', 11, 1); px(gx + 1, gy + 3, '#d8845a', 2, 4);
      px(gx + 2, gy - 8, C[2], 6, 9); px(gx + 3, gy - 9, C[2], 4, 1); px(gx + 2, gy - 8, C[3], 1, 8); px(gx + 6, gy - 8, C[1], 2, 9); px(gx + 4, gy - 7, C[1], 1, 7);
      px(gx - 1, gy - 5, C[2], 3, 2); px(gx - 1, gy - 8, C[2], 2, 3); px(gx + 8, gy - 4, C[1], 3, 2); px(gx + 9, gy - 6, C[1], 2, 2);
      px(gx + 4, gy - 11, '#f58cb0', 2, 2); px(gx + 4, gy - 11, '#ffd2e2', 1, 1);
    }
    if (K.sill === 'columbine') {
      // a clay pot of ferns and columbine, as they grow on the canyon's wet walls
      const gx = X + 6; const gy = Y + wh - 6;
      px(gx, gy + 3, '#c87258', 10, 5); px(gx + 1, gy + 3, '#f0b494', 2, 4); px(gx + 7, gy + 3, '#a45448', 3, 5); px(gx - 1, gy + 2, '#a45448', 12, 2); px(gx - 1, gy + 2, '#e09a78', 11, 1);
      for (const [dir, len] of [[-1, 7], [1, 7], [-0.5, 8], [0.5, 8], [0, 7]]) for (let i = 0; i < len; i += 1) { const x = Math.round(gx + 4 + dir * i); const y = Math.round(gy + 1 - i * 1.1 + dir * dir * i * i * 0.13); px(x, y, i % 2 ? '#7cc05a' : '#4a9450', 2, 1); px(x + (dir < 0 ? 0 : 1), y + 1, '#33704a', 1, 1); }
      for (const [fx, fy] of [[gx - 1, gy - 8], [gx + 5, gy - 10], [gx + 10, gy - 7]]) { px(fx, fy, '#ffd23f', 3, 2); px(fx, fy + 2, '#ff7a5a', 1, 1); px(fx + 2, fy + 2, '#ff7a5a', 1, 1); px(fx + 1, fy, '#fff4a8', 1, 1); }
    }
    if (K.sill === 'shells') {
      const sy = Y + wh + 1;
      shell(px, X + 5, sy - 3, ['#c890a0', '#e8b4bc', '#f8d4d8', '#fff0ee']);
      starfish(px, X + 48, sy - 4, '#f08c5a', '#ffd0a0');
      // a conch
      px(X + 13, sy - 4, '#f8e0d0', 7, 3); px(X + 12, sy - 3, '#f8e0d0', 2, 2); px(X + 14, sy - 5, '#fff4ea', 4, 1); px(X + 18, sy - 4, '#f4a8a0', 3, 2); px(X + 14, sy - 2, '#d8b0a0', 5, 1);
    }
    if (K.shutters) {
      // louvered shutters folded back at each side, a valance of white gingerbread along the top
      const S = K.shutters;
      for (const [x0, w] of [[X - 11, 8], [X + ww + 3, 6]]) { px(x0, Y - 2, S[0], w, wh + 4); for (let y = Y; y < Y + wh; y += 1) { const v = (y - Y) % 4; px(x0 + 1, y, y === Y + (wh >> 1) ? S[1] : v === 0 ? S[2] : v === 3 ? S[0] : S[1], w - 2, 1); } px(x0, Y - 2, S[2], w, 1); }
      for (let x = X - 3; x < X + ww + 3; x += 1) { const u = (x - X + 3) % 10; const drop = u < 5 ? u : 9 - u; px(x, Y - 6, Wd[4], 1, 5 + drop); px(x, Y - 2 + drop, Wd[2], 1, 1); if (drop === 3) px(x, Y - 3, Wd[1], 1, 1); }
    }
    if (K.sill === 'limes') {
      // a blue bowl of key limes, and one cut in half
      const bx = X + 5; const by = Y + wh - 3;
      const lime = (x, y) => { px(x + 1, y, '#7cc03a', 4, 5); px(x, y + 1, '#7cc03a', 6, 3); px(x + 1, y + 1, '#b8ec60', 2, 1); px(x + 3, y + 4, '#4e8e2c', 2, 1); };
      lime(bx + 1, by - 5); lime(bx + 8, by - 5); lime(bx + 4, by - 8);
      px(bx, by - 1, '#2f78b8', 16, 2); px(bx, by - 1, '#8accf0', 14, 1); px(bx + 1, by + 1, '#4a98d4', 14, 2); px(bx + 3, by + 3, '#2f78b8', 10, 2); px(bx + 3, by + 1, '#fff6dc', 2, 1); px(bx + 8, by + 1, '#fff6dc', 2, 1);
      px(bx + 20, by, '#4e8e2c', 7, 5); px(bx + 19, by + 1, '#4e8e2c', 9, 3); px(bx + 20, by + 1, '#f4ffd0', 7, 3); px(bx + 21, by + 1, '#b8ec60', 2, 1); px(bx + 24, by + 1, '#b8ec60', 2, 1); px(bx + 21, by + 3, '#b8ec60', 2, 1); px(bx + 24, by + 3, '#b8ec60', 2, 1);
    }
    if (K.curtains) {
      const P = K.curtains;
      for (const [cx, dir] of [[X - 4, 1], [X + ww + 3, -1]]) {
        for (let y = Y; y < Y + wh; y += 1) {
          const t = (y - Y) / wh; const pinch = Math.abs(t - 0.62) < 0.06 ? 0.45 : 1;
          const w = Math.max(2, Math.round((7 - 3 * Math.sin(t * Math.PI)) * pinch));
          for (let i = 0; i < w; i += 1) px(cx + dir * i, y, i === w - 1 ? P[1] : ((i >> 1) + (y >> 1)) % 2 ? P[2] : P[3]);
        }
        px(cx - 2, Y + Math.round(wh * 0.6), P[0], 5, 2);
      }
      for (let x = X - 7; x < X + ww + 7; x += 1) {
        const sc = (x - X + 7) % 8; const drop = sc === 0 || sc === 7 ? 0 : sc === 1 || sc === 6 ? 2 : 3;
        px(x, Y - 7, P[2], 1, 8 + drop); px(x, Y - 7, P[3], 1, 1); px(x, Y + drop, P[1], 1, 1);
        if ((sc === 3 || sc === 4) && ((x - X + 7) >> 3) % 2) px(x, Y - 4, P[3], 1, 2);
      }
    }
  },
  // an arched window in a stone frame, leaded in diamonds, a stone sill
  arch(px, K, view) {
    const X = 170; const Y = 26; const ww = 64; const wh = 52; const cx = X + ww / 2; const ay = Y + ww / 2; const S = K.stone;
    const inside = (x, y, g = 0) => x >= X - g && x < X + ww + g && y < Y + wh + g && (y >= ay || Math.hypot(x + 0.5 - cx, y + 0.5 - ay) <= ww / 2 + g);
    for (let y = Y - 5; y < Y + wh + 4; y += 1) for (let x = X - 5; x < X + ww + 5; x += 1) {
      if (!inside(x, y, 4) || inside(x, y)) continue;
      const blk = Math.floor(Math.atan2(y + 0.5 - ay, x + 0.5 - cx) * 4 + 20) % 2; const outer = !inside(x, y, 3);
      px(x, y, outer ? S[0] : y < ay ? (blk ? S[2] : S[3]) : (Math.floor((y - ay) / 6) % 2 ? S[2] : S[3]));
    }
    copyInto(px, X, Y, paint(ww, wh, view).px.bytes, (x, y) => inside(X + x, Y + y));
    for (let y = Y; y < Y + wh; y += 1) for (let x = X; x < X + ww; x += 1) {
      if (!inside(x, y)) continue;
      if (!K.lead) continue;
      if (!inside(x, y - 1) || !inside(x - 1, y)) { px(x, y, K.lead, 1, 1); continue; }
      if ((x - X + y - Y) % 12 === 0 || (x - X - (y - Y) + 240) % 12 === 0) px(x, y, 'rgba(58,52,72,0.55)', 1, 1);
    }
    if (!K.lead) { px(cx - 1, Y, S[1], 3, wh); px(X, ay + 4, S[1], ww, 3); px(cx, Y, S[3], 1, wh); px(X, ay + 4, S[3], ww, 1); } // a plain cross of sugar
    px(X - 7, Y + wh + 2, S[3], ww + 14, 2); px(X - 7, Y + wh + 4, S[2], ww + 14, 2); px(X - 7, Y + wh + 6, S[0], ww + 14, 1);
    if (K.icing) {
      // icing poured over the arch, dripping
      for (let x = X - 5; x < X + ww + 5; x += 1) {
        let top = -1; for (let y = Y - 6; y < Y + wh; y += 1) if (inside(x, y, 4)) { top = y; break; }
        if (top < 0 || top > ay) continue;
        const drip = (x * 7) % 11 === 0 ? 4 : (x * 7) % 11 === 5 ? 2 : 0;
        px(x, top - 1, '#ffffff', 1, 3 + drip); px(x, top + 2 + drip, '#f4e4f0', 1, 1);
      }
    }
  },
  // a round porthole: a thick metal ring with rivets round a round view, a glare across the glass
  porthole(px, K, view) {
    const B = K.metal; const cx = 204; const cy = 52; const R = 30;
    for (let y = cy - R; y < cy + R; y += 1) {
      for (let x = cx - R; x < cx + R; x += 1) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d > R) continue;
        const lit = (cx - x) * 0.6 + (cy - y) * 0.8;
        if (d > R - 1) px(x, y, B[1]);
        else if (d > R - 6) px(x, y, d > R - 2.5 ? (lit > 0 ? B[4] : B[2]) : lit > 4 ? B[4] : lit > -6 ? B[3] : B[2]);
        else if (d > R - 7) px(x, y, B[1]);
      }
    }
    for (let k = 0; k < 8; k += 1) { const a = k * Math.PI / 4 + 0.39; const x = Math.round(cx + Math.cos(a) * (R - 3.5)); const y = Math.round(cy + Math.sin(a) * (R - 3.5)); px(x - 1, y - 1, B[5], 1, 1); px(x, y - 1, B[4], 1, 1); px(x - 1, y, B[4], 1, 1); px(x, y, B[1], 1, 1); }
    const r2 = R - 7;
    copyInto(px, cx - r2, cy - r2, paint(r2 * 2, r2 * 2, view).px.bytes, (x, y) => ((x + 0.5 - r2) / r2) ** 2 + ((y + 0.5 - r2) / r2) ** 2 <= 1);
    for (let i = 0; i < 9; i += 1) { const a = -2.3 + i * 0.1; px(Math.round(cx + Math.cos(a) * (r2 - 4)), Math.round(cy + Math.sin(a) * (r2 - 4)), 'rgba(255,255,255,0.55)', 2, 2); }
  },
};

/**
 * The door the customers come in by, behind where they stand (left, under the shelf): a frame, a
 * leaf of planks in K.C (dark, mid, light) with a little round window and a knob. Only where a
 * map's animals or buddies would melt into the wall (a ghost crab on a peach wall): it gives them
 * a calm, darker field to stand against.
 */
function door(px, K) {
  const X0 = 8; const X1 = 66; const Y0 = 52; const Y1 = 104; const [d, m, l] = K.C; const F = K.frame;
  if (K.style === 'hatch') {
    // a hatch with rounded corners in a metal frame, a round window, a wheel to open it
    const G = K.frame; const r = 8;
    const inside = (x, y, g) => { const cx2 = Math.max(X0 + r - g, Math.min(X1 - r + g - 1, x)); const cy2 = Math.max(Y0 + r - g, Math.min(Y1 + 20, y)); return x >= X0 - g && x < X1 + g && y >= Y0 - g && Math.hypot(x - cx2, y - cy2) <= r; };
    for (let y = Y0 - 4; y < Y1; y += 1) for (let x = X0 - 4; x < X1 + 4; x += 1) {
      if (inside(x, y, 0)) px(x, y, (x - X0) < 2 || (y - Y0) < 2 ? l : (X1 - x) < 3 ? d : m);
      else if (inside(x, y, 3)) px(x, y, y < Y0 + 4 || x < X0 ? G[3] : G[1]);
    }
    const cx = (X0 + X1) / 2; const cy = Y0 + 18;
    for (let y = cy - 8; y < cy + 8; y += 1) for (let x = cx - 8; x < cx + 8; x += 1) { const dd = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (dd <= 5.5) px(x, y, (x - cx) + (y - cy) < -2 ? K.glass[1] : K.glass[0]); else if (dd <= 7.5) px(x, y, (x - cx) + (y - cy) < 0 ? G[3] : G[1]); }
    const wy = Y0 + 36; for (let a = 0; a < 6.28; a += 0.2) px(Math.round(cx + Math.cos(a) * 5), Math.round(wy + Math.sin(a) * 5), G[2], 1, 1);
    px(cx - 5, wy, G[2], 11, 1); px(cx, wy - 5, G[2], 1, 11); px(cx - 1, wy - 1, G[3], 3, 3);
    return;
  }
  if (K.style === 'curtain') {
    // a cloth hung from a pole across the doorway: soft folds, a dark doorway peeking at its foot
    const G = K.frame;
    px(X0 - 3, Y0 - 2, G[1], X1 - X0 + 6, Y1 - Y0 + 2);
    for (let y = Y0; y < Y1; y += 1) for (let x = X0; x < X1; x += 1) { const u = (x - X0 + (y > Y0 + 30 ? 1 : 0)) % 9; px(x, y, u < 2 ? d : u === 2 || u === 8 ? m : u < 5 ? l : m); }
    px(X0 - 5, Y0 - 4, G[3], X1 - X0 + 10, 3); px(X0 - 5, Y0 - 4, G[4], X1 - X0 + 10, 1);
    for (let x = X0 - 2; x < X1 + 2; x += 18) px(x, Y0 - 4, G[1], 2, 3);
    return;
  }
  if (K.style === 'tapestry') {
    // a banner hung from a rod: a calm field, a gold border, a crown woven at the top
    const G = K.gold;
    px(X0 - 4, Y0 - 3, F[1], X1 - X0 + 8, 2); px(X0 - 4, Y0 - 3, F[3], X1 - X0 + 8, 1); px(X0 - 6, Y0 - 4, G[1], 3, 4); px(X1 + 3, Y0 - 4, G[1], 3, 4);
    px(X0, Y0 - 1, G[1], X1 - X0, Y1 - Y0 + 1); px(X0 + 2, Y0 + 1, m, X1 - X0 - 4, Y1 - Y0);
    px(X0 + 2, Y0 + 1, l, X1 - X0 - 4, 1); px(X0 + 2, Y0 + 1, l, 1, Y1 - Y0); px(X1 - 3, Y0 + 1, d, 1, Y1 - Y0);
    const cx = (X0 + X1) / 2; const cy = Y0 + 7;
    px(cx - 6, cy + 2, G[1], 13, 3); px(cx - 6, cy - 2, G[1], 2, 4); px(cx - 1, cy - 3, G[1], 3, 5); px(cx + 5, cy - 2, G[1], 2, 4); px(cx - 5, cy + 2, G[2], 11, 1); px(cx, cy + 3, '#d8403a', 1, 1);
    return;
  }
  px(X0 - 3, Y0 - 3, F[1], X1 - X0 + 6, Y1 - Y0 + 3); px(X0 - 2, Y0 - 2, F[3], X1 - X0 + 4, 1); px(X0 - 2, Y0 - 2, F[3], 1, Y1 - Y0 + 2); px(X1 + 1, Y0 - 2, F[2], 1, Y1 - Y0 + 2);
  for (let y = Y0; y < Y1; y += 1) {
    for (let x = X0; x < X1; x += 1) {
      const u = (x - X0) % 11;
      px(x, y, u === 10 ? d : u === 0 ? l : m);
    }
  }
  for (const by of [Y0 + 6, Y0 + 34]) { px(X0, by, l, X1 - X0, 1); px(X0, by + 1, m, X1 - X0, 2); px(X0, by + 3, d, X1 - X0, 1); }
  const cx = (X0 + X1) / 2; const cy = Y0 + 20; const R = 6;
  if (K.heart) {
    // a heart-shaped window
    const heart = (x, y, g) => { const u = (x + 0.5 - cx) / (R + g); const v = (cy - y - 0.5) / (R + g); return (u * u + v * v - 0.5) ** 3 - u * u * v * v * v <= 0.02 && v > -1.2; };
    for (let y = cy - R - 3; y < cy + R + 4; y += 1) for (let x = cx - R - 3; x < cx + R + 3; x += 1) { if (heart(x, y, 0)) px(x, y, (x - cx) + (y - cy) < -2 ? K.glass[1] : K.glass[0]); else if (heart(x, y, 1.6)) px(x, y, F[3]); }
    px(X1 - 7, Y0 + 30, F[1], 3, 3); px(X1 - 7, Y0 + 30, F[4], 2, 2);
    return;
  }
  for (let y = cy - R - 2; y < cy + R + 2; y += 1) {
    for (let x = cx - R - 2; x < cx + R + 2; x += 1) {
      const r = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (r <= R) px(x, y, (x - cx) + (y - cy) < -3 ? K.glass[1] : K.glass[0]);
      else if (r <= R + 1.6) px(x, y, (x - cx) + (y - cy) < 0 ? F[3] : F[1]);
    }
  }
  px(X1 - 7, Y0 + 30, F[1], 3, 3); px(X1 - 7, Y0 + 30, F[4], 2, 2);
}

/** A glass jar of frosting on a shelf (9 x 12): the frosting's color behind the glass, a lid on top. */
function frostJar(px, X, Y, c, lid, lidEdge) {
  const fr = c === 'rainbow' ? null : c;
  const light = fr && mix(fr, '#ffffff', 0.45); const dark = fr && mix(fr, '#5a3a4a', 0.28);
  sprite(px, X, Y, 9, 12, (b) => {
    b.rect(0, 3, 9, 9, GLASS.light, 'glass');
    if (fr) { b.rect(1, 5, 7, 6, fr, 'fr'); b.rect(1, 5, 7, 1, light, 'fr'); b.rect(6, 6, 2, 5, dark, 'fr'); } else for (let y = 5; y < 11; y += 1) b.rect(1, y, 7, 1, RAINBOW[Math.floor((y - 5) / 2) * 2 % 6], 'fr');
    b.rect(1, 4, 1, 6, GLASS.shine, 'glass');
    lid(b);
  }, selfEdge({ glass: [GLASS.edge, GLASS.edge], fr: [GLASS.edge, GLASS.edge], ...lidEdge }));
}
/** The jars' lids on the shelf: lid(b, i) paints jar i's lid on its Buf (top rows 0..3). */
const LIDS = {
  gingham: (K) => [(b, i) => {
    const cl = K.C[i]; const cw = '#fff4f0';
    for (let yy = 0; yy < 4; yy += 1) for (let xx = -1; xx < 10; xx += 1) if (!(yy === 0 && (xx < 1 || xx > 7))) b.set(xx, yy, ((xx >> 1) + (yy >> 1)) % 2 ? cl : cw, 'lid');
    b.rect(0, 3, 9, 1, '#7a4436', 'lid');
  }, { lid: ['#7a4436', '#4a2a36'] }],
  // a cap in each jar's own color, with a little something on top (K.shape)
  cap: (K) => [(b, i) => {
    const c = K.C[i]; const d = mix(c, '#3a2030', 0.3); const l = mix(c, '#ffffff', 0.35);
    b.rect(0, 2, 9, 2, c, 'lid'); b.rect(0, 2, 9, 1, l, 'lid');
    CAPS[K.shape]?.(b, c, d, l);
  }, { lid: ['#6a4a4a', '#4a2a36'], top: ['#7a4a3a', '#5a3030'] }],
  cork: () => [(b) => { b.rect(2, 0, 5, 3, '#c89a6a', 'cork'); b.rect(2, 0, 5, 1, '#e8c08a', 'cork'); b.rect(1, 3, 7, 1, '#a8bcc4', 'glass'); }, { cork: ['#8a5a40', '#6a4030'] }],
};

/** What sits on a jar's cap (rows 0..1 of the jar's Buf). */
const CAPS = {
  gumdrop(b, c, d, l) { b.rect(2, -1, 5, 1, c, 'lid'); b.rect(1, 0, 7, 2, c, 'lid'); b.rect(2, -1, 2, 1, l, 'lid'); b.set(3, 0, '#ffffff', 'lid'); b.set(6, 1, d, 'lid'); },
  leaf(b) { const L = ['#2f7d3b', '#4a9a48', '#7cc05a']; b.rect(2, 0, 6, 2, L[1], 'lid'); b.rect(1, 1, 2, 1, L[1], 'lid'); b.rect(3, 0, 4, 1, L[2], 'lid'); b.rect(6, 1, 2, 1, L[0], 'lid'); },
  coconut(b) { const c = ['#4a2e1e', '#6a4428', '#8a5a34']; b.rect(0, 1, 9, 3, c[1], 'lid'); b.rect(1, 0, 7, 1, c[1], 'lid'); b.rect(1, 1, 3, 1, c[2], 'lid'); b.rect(2, 2, 1, 1, c[0], 'lid'); b.rect(5, 1, 1, 1, c[0], 'lid'); b.rect(0, 3, 9, 1, '#f4ead8', 'lid'); },
  crown(b) { const g = '#e8b030'; const l = '#fff0a0'; b.rect(1, 1, 7, 1, g, 'lid'); b.set(1, 0, g, 'lid'); b.set(4, 0, g, 'lid'); b.set(7, 0, g, 'lid'); b.set(4, -1, l, 'lid'); b.set(4, 1, '#d8403a', 'lid'); },
  // a knitted cap: ribbing in two colors, a pompom
  knit(b, c, d, l) { for (let x = 0; x < 9; x += 2) b.rect(x, 2, 1, 2, l, 'lid'); b.rect(1, 1, 7, 1, c, 'lid'); b.rect(2, 0, 5, 1, c, 'lid'); b.rect(3, -1, 3, 1, '#ffffff', 'lid'); },
  star(b) { const g = '#f0c040'; b.rect(4, -1, 1, 3, g, 'top'); b.rect(3, 0, 3, 1, g, 'top'); b.set(4, 0, '#fff4c8', 'top'); },
  pinecone(b) { const P = ['#6a4030', '#94603c', '#c08a58']; b.rect(2, 0, 5, 2, P[1], 'top'); b.rect(3, -1, 3, 1, P[1], 'top'); b.set(3, 0, P[2], 'top'); b.set(5, 0, P[2], 'top'); b.set(2, 1, P[2], 'top'); b.set(4, 1, P[2], 'top'); b.set(6, 1, P[0], 'top'); },
  // half a key lime, cut side out
  lime(b) { b.rect(1, 1, 7, 1, '#4e8e2c', 'top'); b.rect(2, -1, 5, 2, '#b8ec60', 'top'); b.rect(1, 0, 7, 1, '#b8ec60', 'top'); b.set(4, -1, '#f4ffd0', 'top'); b.set(4, 0, '#f4ffd0', 'top'); b.set(2, 0, '#f4ffd0', 'top'); b.set(6, 0, '#f4ffd0', 'top'); },
  // a doubloon stood on the lid
  coin(b) { const G = PR.gold; b.rect(3, -2, 4, 4, G[2], 'top'); b.rect(2, -1, 6, 2, G[2], 'top'); b.rect(3, -1, 3, 2, G[3], 'top'); b.set(3, -1, G[4], 'top'); b.set(4, -2, G[4], 'top'); b.set(6, 1, G[1], 'top'); },
  tin(b, c, d, l) { b.rect(1, 1, 7, 1, l, 'lid'); b.rect(3, 0, 3, 1, d, 'lid'); },
  starfish(b) { b.rect(3, 0, 3, 2, '#f08c5a', 'top'); b.rect(4, 0, 1, 1, '#ffd0a0', 'top'); b.set(2, 1, '#f08c5a', 'top'); b.set(6, 1, '#f08c5a', 'top'); },
};

/** What holds a plank shelf up, under it at x, from y. */
const BRACKETS = {
  wood(px, x, y, K) { const Wd = K.wood; px(x, y, Wd[2], 3, 7); px(x + 1, y, Wd[3], 1, 6); px(x + 3, y + 1, Wd[1], 1, 3); },
  // a little candy cane, hooked under the shelf
  cane(px, x, y) { for (let i = 0; i < 7; i += 1) px(x, y + i, (i >> 1) % 2 ? '#ff5a7a' : '#ffffff', 2, 1); px(x + 2, y, '#ff5a7a', 2, 1); px(x + 4, y + 1, '#ffffff', 1, 2); },
  // a bit of a porch's gingerbread: a white scroll cut from a board, a round hole in it
  gingerbread(px, x, y, K) { const Wd = K.wood; for (let i = 0; i < 8; i += 1) { px(x, y + i, Wd[4], 8 - i, 1); px(x + 8 - i, y + i, Wd[1], 1, 1); } px(x, y, Wd[2], 9, 1); px(x + 2, y + 2, Wd[1], 2, 2); },
  // an iron L, a scroll at its foot
  iron(px, x, y, K) { const I = K.iron; px(x, y, I[1], 2, 7); px(x + 2, y, I[1], 4, 2); px(x, y, I[2], 1, 6); px(x - 1, y + 6, I[1], 2, 2); px(x + 4, y + 2, I[1], 2, 2); },
  // a horseshoe, turned up, nailed to the wall
  horseshoe(px, x, y, K) { const I = K.iron; px(x - 1, y, I[1], 2, 6); px(x + 3, y, I[1], 2, 6); px(x, y + 5, I[1], 4, 2); px(x - 1, y, I[2], 1, 5); px(x + 1, y + 6, I[2], 2, 1); px(x - 1, y + 2, I[0], 1, 1); px(x + 4, y + 2, I[0], 1, 1); },
};

/** The shelf of frostings at the top left (the tray's four frostings, the map's own last). */
const SHELVES = {
  plank(px, sy, K, jars) {
    const Wd = K.wood;
    for (const bx of [8, 38]) BRACKETS[K.brackets || 'wood'](px, bx, sy + 3, K);
    px(2, sy, Wd[4], 46, 1); px(2, sy + 1, Wd[3], 46, 2); px(2, sy + 3, Wd[1], 46, 1);
    // rosemaling: little painted flowers along the shelf's front
    if (K.paint) for (let x = 4; x < 46; x += 7) { px(x, sy + 1, K.paint[(x >> 3) % K.paint.length], 2, 2); px(x + 2, sy + 2, K.paint[((x >> 3) + 1) % K.paint.length], 2, 1); }
    jars(sy);
  },
  // a metal rail on two arms, the jars held on it
  rail(px, sy, K, jars) {
    const M = K.metal;
    for (const bx of [6, 40]) { px(bx, sy, M[1], 2, 6); px(bx, sy + 5, M[2], 4, 2); }
    px(2, sy, M[4], 46, 1); px(2, sy + 1, M[3], 46, 2); px(2, sy + 3, M[1], 46, 1);
    for (let x = 6; x < 46; x += 10) px(x, sy + 1, K.light, 2, 1);
    jars(sy);
  },
  // a board hung on two ropes
  hung(px, sy, K, jars) {
    const Wd = K.wood; const [r0, r1] = K.rope;
    for (const rx of [8, 40]) for (let y = 10; y < sy; y += 1) { const k = (y >> 1) % 2; px(rx, y, k ? r1 : r0, 1, 1); px(rx + 1, y, k ? r0 : r1, 1, 1); }
    px(2, sy, Wd[5], 46, 1); px(2, sy + 1, Wd[4], 46, 2); px(2, sy + 3, Wd[2], 46, 1); px(12, sy + 1, Wd[3], 6, 1); px(30, sy + 2, Wd[3], 8, 1);
    jars(sy);
  },
};

/** The bakery's wall, shelf and window, for a map. */
function kitchen(px, W, H, theme) {
  const L = look(theme); const wall = littleMap(theme).wall;
  WALLS[L.wall.style](px, W, H, wall, L.wall);
  WAINS[L.wains.style](px, W, H, 90, L.wains);
  BEAMS[L.beam.style](px, W, L.beam, wall);
  WINDOWS[L.window.style](px, L.window, scene(theme).view);
  if (L.door) door(px, L.door);
  const [lid, lidEdge] = LIDS[L.lid.style](L.lid);
  const frosts = [...BASE_FROST, littleMap(theme).frost];
  SHELVES[L.shelf.style](px, 48, L.shelf, (sy) => frosts.forEach((c, i) => frostJar(px, 4 + i * 10, sy - 12, c, (b) => lid(b, i), lidEdge)));
}

/** The bakery's wall, shelf and window, for her map, onto the scene canvas. */
export function paintKitchen(cv, theme) {
  cv.width = ART_W; cv.height = ART_H;
  putBytes(cv, bytesOf(`kit|${theme}`, ART_W, ART_H, (px, W, H) => kitchen(px, W, H, theme)), ART_W, ART_H);
}

// ---------- the props: pictures for the boxes she plays with (data URLs) ----------
// Sizes in art pixels: a box of w cqw is w * 2.4 pixels (ART_W is 100 cqw).

/**
 * The plate on its cake stand (72 x 12), seen from a little above: a light rim round a shallow well,
 * a band along the front edge, the plate's thickness under it (dish), or a big scallop shell, ridges
 * fanning out from the hinge at the back (shell). No ink: she doesn't touch it.
 */
function plateArt(theme) {
  return urlOf(`plate|${theme}`, 72, 12, (px, W, H) => {
    const P = look(theme).plate; const C = P.C;
    const sea = P.kind === 'shell';
    boxSprite(px, W, H, (b) => {
      const w = W - 2; const cx = w / 2; const cy = 4.2; const rx = cx; const ry = 4.4;
      const top = (x, y) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1;
      const under = (x, y) => ((x + 0.5 - cx) / (rx - 1)) ** 2 + ((y + 0.5 - cy - 1.6) / ry) ** 2 <= 1;
      for (let y = 0; y < 10; y += 1) {
        for (let x = 0; x < w; x += 1) {
          const t = top(x, y);
          if (!t && !under(x, y)) continue;
          if (!t) { b.set(x, y, sea ? C[1] : C[2], 'p'); continue; }
          const front = !top(x, y + 1);
          const e = ((x + 0.5 - cx) / (rx * 0.8)) ** 2 + ((y + 0.5 - cy) / (ry * 0.72)) ** 2;
          if (P.kind === 'leaf') {
            // a banana leaf laid flat: a pale midrib along it, veins slanting out, a notch or two in its edge
            const up = y + 0.5 < cy; const rib = Math.abs(y + 0.5 - cy) < 0.8; const vein = (x + Math.round(Math.abs(y + 0.5 - cy) * 2)) % 8 === 0;
            if (front && x % 13 === 4) continue;
            b.set(x, y, rib ? C[4] : front ? C[1] : vein ? (up ? C[2] : C[1]) : up ? C[3] : C[2], 'p');
            continue;
          }
          if (sea) {
            const a = Math.atan2(x + 0.5 - cx, (y + 0.5) + 14);
            const band = Math.floor(a * 5 + 20) % 2;
            b.set(x, y, front ? (band ? C[2] : C[1]) : band ? C[4] : C[3], 'p');
          } else if (front) b.set(x, y, P.front[Math.floor(x / 4) % P.front.length], 'p');
          else if (e <= 1) b.set(x, y, y + 0.5 < cy - 0.5 ? C[3] : C[4], 'p');
          else b.set(x, y, y < 2 ? C[5] : C[4], 'p');
        }
      }
    }, (t, side) => (side === 'bottom' || side === 'right' ? C[0] : C[1]));
  });
}
/** The cake stand's stem and foot under the plate (24 x 13), down onto the counter. */
function standArt(theme) {
  return urlOf(`stand|${theme}`, 24, 13, (px, W) => {
    const S = look(theme).stand; const C = S.C;
    if (S.kind === 'coral') {
      sprite(px, 2, 0, W - 4, 12, (b) => {
        for (let y = 0; y < 12; y += 1) { const hw = 1.5 + (y > 8 ? (y - 8) * 1.6 : 0); for (let x = Math.floor(10 - hw); x < 10 + hw; x += 1) b.set(x, y, x < 9 ? C[2] : C[1], 'c'); }
        b.rect(5, 2, 2, 2, C[2], 'c'); b.rect(13, 4, 2, 2, C[1], 'c'); b.set(6, 1, C[3], 'c'); b.set(14, 3, C[2], 'c');
      }, (t, side) => (side === 'right' || side === 'bottom' ? C[0] : mix(C[0], C[1], 0.5)));
      return;
    }
    if (S.kind === 'conch') {
      // a queen conch standing on its point, its pink lip turned out
      sprite(px, 2, 0, W - 4, 12, (b) => {
        const half = [8.5, 9.5, 9, 8, 7, 6, 5, 4.4, 4, 4, 5, 6.5];
        half.forEach((hw, y) => { for (let x = Math.floor(10 - hw); x < 10 + hw; x += 1) { const u = (x + 0.5 - 10) / hw; const lip = y < 10 && u > -0.2 + y * 0.03 && u < 0.62; b.set(x, y, lip ? (u < 0 ? C[1] : u < 0.36 ? C[2] : C[3]) : u < -0.55 ? C[4] : u > 0.8 ? C[2] : C[3], 'c'); } });
        for (const x of [2, 6, 13, 17]) b.rect(x, 0, 2, 2, C[4], 'c');
        for (let y = 3; y < 9; y += 2) b.rect(4 + (y >> 1), y, 3, 1, C[2], 'c');
      }, (t, side) => (side === 'right' || side === 'bottom' ? C[0] : C[1]));
      return;
    }
    if (S.kind === 'barrel') {
      // a little keg: staves lit from the left, two iron hoops
      sprite(px, 2, 0, W - 4, 12, (b) => {
        for (let y = 0; y < 12; y += 1) { const hw = 7.4 + Math.sin((Math.PI * (y + 0.5)) / 12) * 2.2; const hoop = y === 2 || y === 3 || y === 8 || y === 9; for (let x = Math.floor(10 - hw); x < 10 + hw; x += 1) { const u = (x + 0.5 - 10) / hw; b.set(x, y, hoop ? (u < 0 ? S.hoop[0] : S.hoop[1]) : x % 4 === 1 ? C[1] : u < -0.3 ? C[4] : u < 0.35 ? C[3] : C[2], 's'); } }
      }, (t, side) => (side === 'right' || side === 'bottom' ? C[0] : C[1]));
      return;
    }
    if (S.kind === 'stump') {
      // a stump: bark round its sides, the rings on top
      sprite(px, 2, 0, W - 4, 12, (b) => {
        for (let y = 0; y < 12; y += 1) for (let x = 0; x < 20; x += 1) {
          const top = ((x + 0.5 - 10) / 9) ** 2 + ((y + 0.5 - 2) / 2) ** 2 <= 1; const side = y >= 2 && x >= 1 + (y > 9 ? -1 : 0) && x < 19 + (y > 9 ? 1 : 0);
          if (top) b.set(x, y, Math.round(Math.hypot((x + 0.5 - 10) / 3, (y + 0.5 - 2)) ) % 2 ? C[3] : C[4], 's');
          else if (side) b.set(x, y, x < 5 ? C[2] : (x + (y >> 1)) % 5 === 0 ? C[0] : C[1], 's');
        }
      }, (t, side) => (side === 'right' || side === 'bottom' ? C[0] : C[1]));
      return;
    }
    sprite(px, 1, 0, W - 2, 12, (b) => {
      const half = [3, 2, 1.5, 1.5, 1.5, 1.5, 2, 3, 5, 7.5, 9, 9];
      half.forEach((hw, y) => { for (let x = Math.floor(11 - hw); x < 11 + hw; x += 1) b.set(x, y, S.stripe && y < 9 && ((y + x) >> 1) % 2 ? S.stripe : x < 10 ? C[4] : x > 11 ? C[2] : C[3], 'p'); });
      if (S.band) b.rect(2, 10, 18, 1, S.band, 'p');
    }, (t, side) => (side === 'right' || side === 'bottom' ? C[0] : C[1]));
  });
}

/** A cloud (an oval with soft bumps round its edge) or an air bubble, w x h inside a Buf; inked by the caller. */
function cloudShape(b, w, h, kind, C) {
  const cx = w / 2; const cy = h / 2;
  if (kind === 'air') {
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const dx = (x + 0.5 - cx) / cx; const dy = (y + 0.5 - cy) / cy; const d = dx * dx + dy * dy;
        if (d > 1) continue;
        const lit = -0.6 * dx - 0.8 * dy;
        b.set(x, y, d > 0.8 ? (lit > 0.3 ? '#ffffff' : '#bfeaf6') : lit < -0.55 && d > 0.45 ? '#e2f6fb' : '#f6fdff', 'b');
      }
    }
    for (let a = -2.75; a < -1.75; a += 0.08 * Math.min(1, 16 / cx)) b.set(Math.round(cx + Math.cos(a) * cx * 0.72), Math.round(cy + Math.sin(a) * cy * 0.72), '#ffffff', 'b');
    b.rect(Math.round(cx * 1.55), Math.round(cy * 0.42), 2, 2, '#ffffff', 'b');
    return;
  }
  const [fill, shadeC] = C || ['#ffffff', '#dce8f2'];
  const bumps = []; const n = Math.max(9, Math.round((w + h) / 7.4));
  const br = Math.min(5.2, h / 3.4);
  for (let k = 0; k < n; k += 1) { const a = (k / n) * Math.PI * 2 + 0.2; bumps.push([cx + Math.cos(a) * (cx - br), cy + Math.sin(a) * (cy - br * 0.9), k % 2 ? br : br * 0.88]); }
  const inside = (x, y) => ((x + 0.5 - cx) / (cx - 3.2)) ** 2 + ((y + 0.5 - cy) / (cy - 3)) ** 2 <= 1 || bumps.some(([bx, by, r]) => (x + 0.5 - bx) ** 2 + (y + 0.5 - by) ** 2 <= r * r);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (inside(x, y)) b.set(x, y, !inside(x + 1, y + 2) || !inside(x + 2, y + 1) ? shadeC : fill, 'b');
}
/** The wish: a thought cloud or a big air bubble (36 x 31), inked. */
function bubbleArt(theme) {
  return urlOf(`bubble|${theme}`, 36, 31, (px, W, H) => { const B = look(theme).bubble; boxSprite(px, W, H, (b) => cloudShape(b, W - 2, H - 2, B.kind, B.C), inkEdge); });
}
/** The empty jar's say bubble (80 x 24, little.css .lt-say: room for its four pictures), the same kind as the wish, inked. */
function sayArt(theme) {
  return urlOf(`say|${theme}`, 80, 24, (px, W, H) => { const B = look(theme).bubble; boxSprite(px, W, H, (b) => cloudShape(b, W - 2, H - 2, B.kind, B.C), inkEdge); });
}
/** The little bubbles from a bubble down to who thinks it (6 or 4 pixels). */
function tailArt(theme, n) {
  return urlOf(`tail|${theme}|${n}`, n, n, (px, W) => {
    const B = look(theme).bubble; const shade = B.kind === 'air' ? '#bfeaf6' : (B.C || [])[1] || '#dce8f2';
    boxSprite(px, W, W, (b) => {
      const w = W - 2; const c = w / 2;
      for (let y = 0; y < w; y += 1) for (let x = 0; x < w; x += 1) if (((x + 0.5 - c) / c) ** 2 + ((y + 0.5 - c) / c) ** 2 <= 1.15) b.set(x, y, x + y < w - 1 ? (B.C || ['#ffffff'])[0] : shade, 'b');
    }, inkEdge);
  });
}

/**
 * The little oven (38 x 34), inked: it acts. A dome of bricks with a fire of logs in its arch (dome),
 * or a stove on little feet with a fire door, a dial and a pipe (stove). glow: the bright flames
 * only (and a stove's rising bubbles under the sea), laid over it and flickering (little.css lt-glow).
 */
function ovenArt(theme, glow) {
  return urlOf(`oven|${theme}|${glow ? 1 : 0}`, 38, 34, (px, W, H) => {
    const O = look(theme).oven;
    const fire = (b, inDoor, x0, x1, floor) => {
      const mid = (x0 + x1) / 2;
      for (let y = 0; y < H; y += 1) {
        for (let x = x0; x <= x1; x += 1) {
          if (!inDoor(x, y)) continue;
          const u = Math.abs(x + 0.5 - mid) / ((x1 - x0 + 1) / 2);
          const tongue = floor - 2 - Math.round((1 - u) * 6 + (Math.sin(x * 2.1) > 0 ? 2 : 0));
          if (glow) { if (y >= tongue + 2 && y < floor - 1 && u < 0.75) b.set(x, y, y > floor - 4 ? '#fff4c8' : '#ffe48a', 'g'); continue; }
          let c = y < tongue - 1 ? '#5a2a34' : y < tongue + 1 ? '#c8502a' : y < floor - 3 ? '#f08c3a' : '#ffd23f';
          if (y >= floor - 1) c = (x + y) % 4 < 2 ? '#6e4030' : '#a86a40';
          b.set(x, y, c, 'f');
        }
      }
    };
    if (O.kind === 'stove') {
      const B = O.metal; const cx = 17; const cy = 19;
      const inDoor = (x, y) => Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < 5.6;
      if (glow) {
        sprite(px, 0, 0, W, H, (b) => {
          fire(b, inDoor, cx - 6, cx + 6, cy + 5);
          if (O.bubbles) for (const [x, y, s] of [[30, 3, 3], [26, 0, 2], [33, 0, 2]]) { b.rect(x, y, s, s, '#cff4ff', 'g'); b.set(x, y, '#ffffff', 'g'); }
        });
        return;
      }
      boxSprite(px, W, H, (b) => {
        const body = (x, y) => x >= 1 && x <= 34 && y >= 8 && y <= 28 && !((x < 4 || x > 31) && (y < 11 || y > 25) && Math.hypot(x < 4 ? 4 - x : x - 31, y < 11 ? 11 - y : y - 25) > 3.2);
        for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (body(x, y)) b.set(x, y, y < 10 || x < 3 ? B[4] : x > 32 || y > 26 ? B[2] : B[3], 'b');
        // a tiled stove: blue-and-white tiles, a little flower on each, round its iron door
        if (O.tiles) for (let y = 10; y < 28; y += 1) for (let x = 2; x < 34; x += 1) if (body(x, y)) { const u = (x - 2) % 6; const v = (y - 10) % 6; b.set(x, y, u === 5 || v === 5 ? O.tiles[0] : u >= 2 && u <= 3 && v >= 2 && v <= 3 ? O.tiles[1] : O.tiles[2], 'b'); }
        b.rect(2, 7, 32, 2, B[2], 'b'); b.rect(2, 7, 32, 1, B[4], 'b');
        if (O.pipe) { b.rect(27, 2, 4, 5, B[3], 'b'); b.rect(27, 2, 1, 5, B[4], 'b'); b.rect(26, 2, 6, 1, B[2], 'b'); }
        b.rect(4, 29, 4, 3, B[1], 'b'); b.rect(27, 29, 4, 3, B[1], 'b');
        for (const [x, y] of [[4, 12], [31, 12], [4, 24], [31, 24]]) { b.set(x, y, B[5], 'b'); b.set(x + 1, y + 1, B[1], 'b'); }
        if (O.dial) { b.rect(27, 14, 5, 5, '#fff8e7', 'b'); b.set(29, 15, INK, 'b'); b.set(29, 16, INK, 'b'); b.set(30, 16, INK, 'b'); }
        for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
          const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
          if (d < 8.6 && d >= 5.6) b.set(x, y, d > 7.6 ? B[1] : (x - cx) + (y - cy) < 0 ? B[5] : B[2], 'b');
        }
        b.rect(7, 17, 2, 4, B[1], 'b');
        fire(b, inDoor, cx - 6, cx + 6, cy + 5);
      }, inkEdge);
      return;
    }
    const Br = O.brick; const Bs = O.base;
    const inDoor = (x, y) => y >= 14 && y <= 26 && x >= 12 && x <= 24 && !(y < 19 && ((x + 0.5 - 18.5) / 6.5) ** 2 + ((y + 0.5 - 19) / 5) ** 2 > 1);
    if (glow) { sprite(px, 0, 0, W, H, (b) => fire(b, inDoor, 12, 24, 26)); return; }
    boxSprite(px, W, H, (b) => {
      for (let y = 4; y < 28; y += 1) {
        for (let x = 1; x < 35; x += 1) {
          const dx = (x + 0.5 - 18) / 17; const dy = (y + 0.5 - 27) / 23;
          if (dx * dx + dy * dy > 1) continue;
          const row = Math.floor(y / 3); const joint = y % 3 === 2 || (x + (row % 2) * 3) % 6 === 0;
          b.set(x, y, joint ? Br[1] : -0.55 * dx - 0.85 * dy > 0.75 ? Br[3] : Br[2], 'br');
        }
      }
      if (O.chimney) { b.rect(25, 0, 5, 8, Br[2], 'br'); b.rect(25, 0, 5, 1, Br[3], 'br'); b.rect(28, 1, 2, 7, Br[1], 'br'); }
      b.rect(0, 27, 36, 5, Bs[1], 'st'); b.rect(0, 27, 36, 1, Bs[0], 'st'); b.rect(0, 31, 36, 1, Bs[2], 'st');
      for (let x = 7; x < 36; x += 9) b.rect(x, 28, 1, 3, Bs[2], 'st');
      for (let y = 12; y < 28; y += 1) for (let x = 10; x < 27; x += 1) { if (inDoor(x, y)) continue; if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, c]) => inDoor(x + a, y + c))) b.set(x, y, Br[0], 'br'); }
      fire(b, inDoor, 12, 24, 26);
    }, inkEdge);
  });
}

/** The counter along the bottom (240 x 47): a worktop over its front, calm behind the tray's buttons. */
function counterArt(theme) {
  return urlOf(`counter|${theme}`, 240, 47, (px, W, H) => {
    const C = look(theme).counter;
    if (C.front === 'planks') {
      // a slab along the top with a rope along its edge, over planks; a strap here and there
      const [t0, t1, t2] = C.top; const Wd = C.wood; const toneB = mix(Wd[3], Wd[4], 0.5);
      px(0, 0, t2, W, 2); px(0, 2, t1, W, 4); px(0, 6, t0, W, 2);
      for (let x = 0; x < W; x += 1) if (cell(x, 3, 101) > 0.9) px(x, 3, t2, 1, 1);
      if (C.rope) for (let x = 0; x < W; x += 1) { const k = (x >> 1) % 2; px(x, 8, k ? C.rope[1] : C.rope[0], 1, 1); px(x, 9, k ? C.rope[0] : C.rope[1], 1, 1); }
      for (let y = 10; y < H; y += 1) {
        for (let x = 0; x < W; x += 1) {
          const p = Math.floor(x / 16); const u = x % 16;
          const tone = h2(p, 1, 103) > 0.5 ? Wd[3] : toneB;
          let c = u === 0 ? Wd[1] : u === 1 ? Wd[4] : tone;
          if (u > 3 && u < 14 && h2(x >> 1, y >> 3, 104 + p) > 0.96) c = Wd[2];
          px(x, y, c);
        }
      }
      if (C.straps) for (let x = 56; x < W; x += C.strapEvery) { px(x, 10, C.straps[2], 3, H - 12); px(x, 10, C.straps[4], 1, H - 12); px(x + 1, 14, C.straps[1], 1, 1); px(x + 1, H - 6, C.straps[1], 1, 1); }
      px(0, H - 2, Wd[1], W, 2);
      return;
    }
    // a worktop over cupboard doors with recessed panels and knobs
    const T = C.top; const Wd = C.wood;
    px(0, 0, T[5], W, 1); px(0, 1, T[4], W, 4); px(0, 5, T[3], W, 2); px(0, 7, T[1], W, 2);
    for (let x = 22; x < W; x += 37) px(x, 1, T[3], 1, 4);
    const doorW = 58;
    px(0, 9, Wd[3], W, H - 9);
    for (let d = 0; d * doorW < W + doorW; d += 1) {
      const x0 = -18 + d * doorW;
      px(x0, 11, Wd[2], 1, H - 13); px(x0 + doorW - 3, 11, Wd[2], 1, H - 13);
      px(x0 + 6, 16, Wd[2], doorW - 15, 1); px(x0 + 6, 16, Wd[2], 1, H - 22); px(x0 + 6, H - 6, Wd[4], doorW - 15, 1); px(x0 + doorW - 9, 16, Wd[4], 1, H - 21);
      px(x0 + doorW - 7, 26, Wd[1], 2, 2); px(x0 + doorW - 7, 26, Wd[4], 1, 1);
      if (C.straps) for (const sy of [19, H - 13]) { px(x0 + 1, sy, C.straps[2], 16, 3); px(x0 + 1, sy, C.straps[4], 16, 1); px(x0 + 4, sy + 1, C.straps[0], 1, 1); px(x0 + 12, sy + 1, C.straps[0], 1, 1); }
    }
    px(0, H - 2, Wd[2], W, 2);
  });
}

/** The star jar's lid (rows 0..8 of the jar), on its Buf. */
const JAR_LIDS = {
  // a cloth over the lid, checked in two-pixel squares, tied with string, its frill hanging down
  gingham(b, W, J) {
    for (let y = 1; y < 9; y += 1) for (let x = y < 3 ? 4 : 2; x < (y < 3 ? W - 4 : W - 2); x += 1) {
      if (y === 8 && x % 4 === 1) continue;
      const g = ((x >> 1) % 2) + ((y >> 1) % 2);
      b.set(x, y, g === 2 ? J.C[0] : g === 1 ? J.C[1] : J.C[2], 'l');
    }
    b.rect(3, 6, W - 6, 1, J.C[3], 'l');
  },
  // a cap in the map's color (J.C: dark, mid, light), lit along its top, with J.top on it
  cap(b, W, J) {
    const [d, m, l] = J.C;
    b.rect(2, 4, W - 4, 5, m, 'l'); b.rect(2, 4, W - 4, 1, l, 'l'); b.rect(2, 8, W - 4, 1, d, 'l'); b.rect(W - 6, 5, 3, 3, d, 'l');
    JAR_TOPS[J.top]?.(b, W, J);
  },
  // a scallop shell, its ridges fanning up from the hinge, on a metal band
  shell(b, W, J) {
    const N = J.C;
    for (let y = 0; y < 7; y += 1) for (let x = 3; x < W - 3; x += 1) {
      const dx = (x + 0.5 - 14.5) / 11.5; const dy = (y + 0.5 - 7.5) / 7.5;
      if (dx * dx + dy * dy > 1) continue;
      const band = Math.floor(Math.atan2(x + 0.5 - 14.5, 9 - y) * 4.2 + 10) % 2;
      b.set(x, y, y > 5 ? N[1] : band ? N[3] : N[2], 'l');
    }
    b.rect(4, 6, W - 8, 2, J.band[3], 'l'); b.rect(4, 6, W - 8, 1, J.band[4], 'l');
  },
};
/** What sits on the star jar's cap (rows 0..4). */
const JAR_TOPS = {
  // a captain's hat with a skull on it
  jolly(b) { const K = PR.iron; b.rect(6, 3, 17, 2, K[1], 'l'); b.rect(8, 1, 13, 2, K[1], 'l'); b.rect(10, 0, 9, 1, K[2], 'l'); b.rect(6, 4, 17, 1, PR.gold[3], 'l'); b.rect(8, 1, 3, 1, K[2], 'l'); b.rect(12, 0, 5, 3, PR.bone[4], 'l'); b.rect(13, 3, 3, 1, PR.bone[3], 'l'); b.set(13, 1, K[0], 'l'); b.set(15, 1, K[0], 'l'); b.set(14, 3, K[0], 'l'); },
  antenna(b) { b.rect(14, 1, 1, 4, '#5a6078', 'l'); b.rect(13, 0, 3, 2, '#ff6b6b', 'l'); b.set(13, 0, '#ffb0b0', 'l'); },
  lollipop(b) { for (let y = 0; y < 5; y += 1) for (let x = 10; x < 19; x += 1) if (Math.hypot(x + 0.5 - 14.5, y + 0.5 - 2.5) < 4.6 && y < 4) b.set(x, y, ((x + y) >> 1) % 2 ? '#ff6b9a' : '#ffffff', 'l'); b.rect(14, 4, 1, 1, '#fff8f0', 'l'); },
  leaf(b) { const L = ['#2f7d3b', '#4a9a48', '#7cc05a']; b.rect(10, 1, 10, 3, L[1], 'l'); b.rect(12, 0, 6, 1, L[1], 'l'); b.rect(11, 2, 8, 1, L[2], 'l'); b.rect(19, 2, 2, 1, L[0], 'l'); b.rect(14, 4, 2, 1, L[0], 'l'); },
  hibiscus(b) { const c = '#e8405a'; const l = '#ff9aa8'; b.rect(12, 0, 5, 5, c, 'l'); b.rect(10, 1, 9, 3, c, 'l'); b.rect(11, 1, 2, 1, l, 'l'); b.rect(14, 2, 1, 1, '#ffd23f', 'l'); b.rect(15, 3, 2, 1, '#a8203a', 'l'); },
  crown(b) { const g = '#e8b030'; const l = '#fff0a0'; b.rect(9, 2, 11, 3, g, 'l'); b.rect(9, 0, 2, 2, g, 'l'); b.rect(13, 0, 3, 2, g, 'l'); b.rect(18, 0, 2, 2, g, 'l'); b.rect(10, 2, 9, 1, l, 'l'); b.rect(14, 3, 1, 1, '#d8403a', 'l'); },
  // a round slice of key lime, stood up on the lid
  lime(b) { for (let y = 0; y < 5; y += 1) for (let x = 7; x < 22; x += 1) { const d = Math.hypot(x + 0.5 - 14.5, (y + 0.5 - 5) * 1.2); if (d > 6.4) continue; const a = Math.atan2(5 - y, x + 0.5 - 14.5); b.set(x, y, d > 5.2 ? '#5a9e30' : d > 4.2 || Math.abs(((a / Math.PI) * 5) % 1 - 0.5) > 0.34 ? '#f4ffd0' : '#b0e654', 'l'); } },
  // a knitted cover's pompom
  pompom(b) { b.rect(11, 0, 7, 4, '#ffffff', 'l'); b.rect(12, 0, 4, 1, '#ffffff', 'l'); b.rect(15, 2, 3, 2, '#dce6ee', 'l'); },
  // a tin star, like a sheriff's
  star(b) { const c = '#f0c040'; const l = '#fff0a0'; b.rect(13, 0, 3, 5, c, 'l'); b.rect(10, 2, 9, 2, c, 'l'); b.rect(11, 4, 2, 1, c, 'l'); b.rect(16, 4, 2, 1, c, 'l'); b.rect(14, 2, 1, 1, l, 'l'); },
  // a pinecone off the ponderosas
  pinecone(b) { const P = ['#6a4030', '#94603c', '#c89460']; b.rect(10, 1, 10, 4, P[1], 'l'); b.rect(12, 0, 6, 1, P[1], 'l'); for (let y = 0; y < 5; y += 2) for (let x = 11 + (y >> 1) % 2 * 2; x < 19; x += 4) { b.rect(x, y, 2, 1, P[2], 'l'); b.rect(x + 1, y + 1, 2, 1, P[0], 'l'); } },
  starfish(b) { const c = '#f08c5a'; const k = '#ffd0a0'; b.rect(13, 0, 3, 4, c, 'l'); b.rect(10, 2, 9, 2, c, 'l'); b.rect(11, 4, 2, 1, c, 'l'); b.rect(16, 4, 2, 1, c, 'l'); b.rect(14, 1, 1, 1, k, 'l'); b.set(12, 2, k, 'l'); b.set(16, 2, k, 'l'); },
};
/** The star jar (29 x 34), inked (she watches it fill): glass under its map's lid. shine: the glass's light, over the stars. */
function jarArt(theme, shine) {
  return urlOf(`jar|${theme}|${shine ? 1 : 0}`, 29, 34, (px, W, H) => {
    const J = look(theme).jar;
    const glass = (x, y) => y >= 8 && x >= 1 && x < W - 1 && y < H - 1 && !(y > H - 6 && ((x + 0.5 - 14.5) / 13.5) ** 2 + ((y + 0.5 - (H - 6)) / 5) ** 2 > 1);
    if (shine) {
      for (let y = 11; y < H - 6; y += 1) px(4, y, 'rgba(255,255,255,0.55)', 2, 1);
      px(4, H - 6, 'rgba(255,255,255,0.4)', 2, 2); px(22, 12, 'rgba(255,255,255,0.6)', 2, 2); px(23, 15, 'rgba(255,255,255,0.4)', 1, 3);
      return;
    }
    sprite(px, 0, 0, W, H, (b) => {
      for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (glass(x, y)) b.set(x, y, x > W - 5 ? 'rgba(170,205,225,0.55)' : 'rgba(220,240,255,0.42)', 'g');
      b.rect(3, 6, W - 6, 3, 'rgba(200,225,240,0.6)', 'g');
      JAR_LIDS[J.lid](b, W, J);
    }, inkEdge);
    for (let y = 10; y < H - 4; y += 1) px(2, y, 'rgba(255,255,255,0.5)', 1, 1);
  });
}

/**
 * The puzzle tray's frame: a ring 5 pixels wide, inked inside and out (she puts the pieces in it),
 * its wood lit on the top and left. It is painted at the size it is shown (the board, 120 x 80 art
 * pixels plus its 1.44 border on each side, plus the ring: 132.88 x 92.88), so it stretches by less
 * than a tenth of a pixel. (A nine-slice border-image left a two-device-pixel seam at each joint
 * at 1.5, where the backdrop showed through.)
 */
function boardArt(theme) {
  return urlOf(`board|${theme}`, 133, 93, (px, W, H) => {
    const Wd = look(theme).board;
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const e = Math.min(x, y, W - 1 - x, H - 1 - y);
        if (e >= 5) continue;
        if ((x < 2 || x > W - 3) && (y < 2 || y > H - 3) && e === 0) continue;
        if (e === 0 || e === 4) { px(x, y, INK); continue; }
        const lit = (y < 5 && x < W - 5 + y) || (x < 5 && y < H - 5);
        px(x, y, e === 1 ? (lit ? Wd[5] : Wd[2]) : e === 3 ? (lit ? Wd[2] : Wd[4]) : (lit ? Wd[4] : Wd[3]));
      }
    }
  });
}

/**
 * The board's ghost: the picture faded toward the tray's paper (the colors stay, so she can match a
 * piece to its place), with the cuts between the spots as little dashes of two pixels.
 */
export function paintGhost(ghost, pic, cols, rows) {
  const W = pic.width; const H = pic.height;
  const src = pic.getContext('2d').getImageData(0, 0, W, H).data;
  const out = new ImageData(W, H); const d = out.data;
  const paper = [255, 246, 226];
  for (let i = 0; i < W * H; i += 1) {
    for (let k = 0; k < 3; k += 1) d[i * 4 + k] = Math.round((src[i * 4 + k] * 0.42 + paper[k] * 0.58) / 4) * 4;
    d[i * 4 + 3] = 255;
  }
  const dash = (x, y) => { const i = (y * W + x) * 4; d[i] = 150; d[i + 1] = 118; d[i + 2] = 110; };
  for (let c = 1; c < cols; c += 1) { const x = Math.round((W * c) / cols) - 1; for (let y = 0; y < H; y += 1) if ((y >> 1) % 2 === 0) { dash(x, y); dash(x + 1, y); } }
  for (let r = 1; r < rows; r += 1) { const y = Math.round((H * r) / rows) - 1; for (let x = 0; x < W; x += 1) if ((x >> 1) % 2 === 0) { dash(x, y); dash(x, y + 1); } }
  ghost.width = W; ghost.height = H;
  ghost.getContext('2d').putImageData(out, 0, 0);
}

// ---------- the sticker book ----------

const PAPER = ['#d8c09a', '#e8d6b4', '#f4e6c8', '#fbf1dc', '#fff8ea'];

/** Little doodles of each map in the album's margins: d(px, x, y, i). */
const DOODLES = {
  meadow(px, x, y, i) {
    if (i % 3 === 0) { px(x, y, '#e8a8b8', 2, 2); px(x - 2, y + 2, '#e8a8b8', 2, 2); px(x + 2, y + 2, '#e8a8b8', 2, 2); px(x, y + 4, '#e8a8b8', 2, 2); px(x, y + 2, '#f4d890', 2, 2); }
    else if (i % 3 === 1) { px(x, y, '#9cc890', 4, 2); px(x + 2, y - 2, '#9cc890', 3, 2); px(x - 1, y + 2, '#b4a080', 2, 1); }
    else { px(x, y, '#d88a8a', 3, 2); px(x + 1, y, '#5a4a4a', 1, 1); px(x, y + 2, '#5a4a4a', 3, 1); }
  },
  space(px, x, y, i) {
    if (i % 3 === 0) { px(x + 2, y, '#c0c8e8', 1, 5); px(x, y + 2, '#c0c8e8', 5, 1); }
    else if (i % 3 === 1) { px(x, y, '#a8c0e8', 5, 5); px(x + 1, y + 1, '#c8d8f4', 2, 2); px(x - 2, y + 3, '#d8c0e8', 9, 1); }
    else { px(x + 1, y, '#e0c0c8', 2, 6); px(x, y + 4, '#e0c0c8', 4, 2); px(x + 1, y + 6, '#f4c890', 2, 1); }
  },
  galaxy(px, x, y, i) {
    if (i % 3 === 0) { px(x + 2, y, '#f4d890', 1, 5); px(x, y + 2, '#f4d890', 5, 1); px(x + 1, y + 1, '#f4d890', 3, 3); }
    else if (i % 3 === 1) { px(x, y, '#d0b0e0', 5, 5); px(x + 1, y + 1, '#e4d0f0', 2, 2); px(x - 2, y + 3, '#e8d090', 9, 1); }
    else { px(x + 4, y, '#b0d8f0', 2, 2); px(x + 2, y + 2, '#c8e4f4', 2, 1); px(x, y + 3, '#dceef8', 2, 1); }
  },
  rainbow(px, x, y, i) {
    if (i % 3 === 0) { px(x, y, '#f4a8c8', 2, 2); px(x + 3, y, '#f4a8c8', 2, 2); px(x, y + 1, '#f4a8c8', 5, 2); px(x + 1, y + 3, '#f4a8c8', 3, 1); px(x + 2, y + 4, '#f4a8c8', 1, 1); }
    else if (i % 3 === 1) { ['#f8b0b0', '#f8d8a0', '#c8e8b0', '#b0d0f0'].forEach((c, k) => px(x - k, y + k, c, 8 + 2 * k, 1)); }
    else { px(x + 2, y, '#d8c0f0', 1, 5); px(x, y + 2, '#d8c0f0', 5, 1); px(x + 1, y + 1, '#d8c0f0', 3, 3); }
  },
  rainforest(px, x, y, i) {
    if (i % 3 === 0) { px(x, y + 2, '#9cc890', 6, 2); px(x + 1, y + 1, '#9cc890', 4, 1); px(x + 2, y + 4, '#9cc890', 3, 1); px(x + 2, y + 2, '#c4e0b4', 3, 1); }
    else if (i % 3 === 1) { px(x, y, '#a8d898', 4, 3); px(x - 1, y + 3, '#a8d898', 2, 1); px(x + 3, y + 3, '#a8d898', 2, 1); px(x, y, '#5a7a5a', 1, 1); px(x + 3, y, '#5a7a5a', 1, 1); }
    else { px(x, y, '#f0a0a8', 2, 2); px(x + 2, y + 2, '#f0c080', 2, 2); px(x, y + 2, '#9cc890', 2, 3); }
  },
  volcano(px, x, y, i) {
    if (i % 3 === 0) { px(x, y + 4, '#c8a8a0', 9, 2); px(x + 2, y + 2, '#c8a8a0', 5, 2); px(x + 3, y, '#c8a8a0', 3, 2); px(x + 4, y - 1, '#f4b090', 1, 1); }
    else if (i % 3 === 1) { px(x, y, '#f0a0a8', 2, 2); px(x + 3, y, '#f0a0a8', 2, 2); px(x + 1, y + 2, '#f0a0a8', 3, 2); px(x + 2, y + 1, '#f8d890', 1, 1); }
    else { px(x, y, '#a8c890', 1, 6); px(x + 1, y, '#a8c890', 4, 1); px(x - 3, y + 1, '#a8c890', 3, 1); px(x + 2, y + 1, '#a8c890', 3, 1); }
  },
  castle(px, x, y, i) {
    if (i % 3 === 0) { px(x, y + 2, '#e8c070', 7, 3); px(x, y, '#e8c070', 1, 2); px(x + 3, y - 1, '#e8c070', 1, 3); px(x + 6, y, '#e8c070', 1, 2); }
    else if (i % 3 === 1) { px(x, y, '#a8b4d8', 6, 4); px(x + 1, y + 4, '#a8b4d8', 4, 1); px(x + 2, y + 5, '#a8b4d8', 2, 1); px(x + 2, y + 1, '#f4e6c8', 2, 2); }
    else { px(x, y, '#b0a090', 1, 7); px(x + 1, y, '#e8a0a0', 4, 2); px(x + 1, y + 2, '#e8a0a0', 2, 1); }
  },
  fjord(px, x, y, i) {
    if (i % 3 === 0) { px(x + 2, y, '#b8cce0', 1, 5); px(x, y + 2, '#b8cce0', 5, 1); px(x, y, '#b8cce0', 1, 1); px(x + 4, y, '#b8cce0', 1, 1); px(x, y + 4, '#b8cce0', 1, 1); px(x + 4, y + 4, '#b8cce0', 1, 1); }
    else if (i % 3 === 1) { px(x, y, '#e8a0a0', 2, 2); px(x + 3, y, '#e8a0a0', 2, 2); px(x, y + 1, '#e8a0a0', 5, 2); px(x + 1, y + 3, '#e8a0a0', 3, 1); px(x + 2, y + 4, '#e8a0a0', 1, 1); }
    else { px(x, y, '#a8bcd0', 5, 2); px(x + 5, y - 1, '#a8bcd0', 2, 4); px(x + 1, y, '#e8eef4', 1, 1); }
  },
  west(px, x, y, i) {
    if (i % 3 === 0) { px(x, y, '#9cc890', 2, 7); px(x - 2, y + 2, '#9cc890', 2, 3); px(x + 2, y + 1, '#9cc890', 2, 3); }
    else if (i % 3 === 1) { px(x, y, '#c0b4a8', 1, 4); px(x + 4, y, '#c0b4a8', 1, 4); px(x + 1, y + 4, '#c0b4a8', 3, 1); }
    else { px(x + 2, y, '#f0d080', 1, 5); px(x, y + 2, '#f0d080', 5, 1); px(x + 1, y + 1, '#f0d080', 3, 3); }
  },
  // a dinosaur's three-toed print, a cottonwood leaf, a red-and-cream cliff
  zion(px, x, y, i) {
    if (i % 3 === 0) { px(x + 2, y, '#d8b498', 2, 4); px(x, y + 1, '#d8b498', 1, 3); px(x + 5, y + 1, '#d8b498', 1, 3); px(x + 1, y + 3, '#d8b498', 4, 3); }
    else if (i % 3 === 1) { px(x + 1, y, '#a8cc90', 3, 1); px(x, y + 1, '#a8cc90', 5, 3); px(x + 1, y + 4, '#a8cc90', 3, 1); px(x + 2, y + 1, '#c8e0b4', 1, 4); px(x + 2, y + 5, '#c0a888', 1, 2); }
    else { px(x + 1, y, '#f4e0c0', 6, 2); px(x + 1, y + 2, '#ecc4a4', 6, 2); px(x, y + 4, '#dca48c', 8, 2); }
  },
  keys(px, x, y, i) {
    if (i % 3 === 0) { px(x + 1, y, '#a8d48a', 5, 1); px(x, y + 1, '#a8d48a', 7, 5); px(x + 1, y + 6, '#a8d48a', 5, 1); px(x + 1, y + 1, '#eaf6c8', 5, 5); px(x + 3, y + 1, '#c8e49a', 1, 5); px(x + 1, y + 3, '#c8e49a', 5, 1); } // a slice of lime
    else if (i % 3 === 1) { px(x + 3, y - 2, '#f4b0c0', 3, 1); px(x + 3, y - 1, '#f4b0c0', 1, 3); px(x + 6, y - 1, '#8a6a7a', 1, 1); px(x - 1, y + 1, '#f4b0c0', 5, 3); px(x - 2, y + 1, '#f4b0c0', 1, 1); px(x + 1, y + 4, '#e8a0a8', 1, 4); px(x + 1, y + 7, '#e8a0a8', 2, 1); } // a flamingo on one leg
    else { px(x, y, '#e8a0a0', 5, 2); px(x - 1, y + 2, '#a8a0b4', 7, 2); px(x - 1, y + 4, '#f0d08a', 7, 2); px(x - 1, y + 6, '#e8a0a0', 7, 1); } // the striped buoy
  },
  pirate(px, x, y, i) {
    if (i % 3 === 0) { px(x + 2, y, '#a8a8bc', 3, 1); px(x + 2, y + 1, '#a8a8bc', 1, 1); px(x + 4, y + 1, '#a8a8bc', 1, 1); px(x + 3, y + 2, '#a8a8bc', 1, 6); px(x, y + 3, '#c8a888', 7, 1); px(x - 1, y + 5, '#a8a8bc', 1, 2); px(x + 7, y + 5, '#a8a8bc', 1, 2); px(x, y + 7, '#a8a8bc', 7, 1); } // an anchor
    else if (i % 3 === 1) { for (let k = 0; k < 5; k += 1) { px(x + k, y + k, '#e09090', 2, 1); px(x + 4 - k, y + k, '#e09090', 2, 1); } px(x - 4, y + 5, '#c8b090', 2, 1); px(x - 8, y + 6, '#c8b090', 2, 1); } // X, and the way to it
    else { px(x + 1, y, '#f0d080', 4, 6); px(x, y + 1, '#f0d080', 6, 4); px(x + 1, y + 1, '#fae8b0', 2, 2); px(x + 2, y + 4, '#d8b060', 3, 1); } // a doubloon
  },
  sunset(px, x, y, i) {
    if (i % 3 === 0) { px(x, y + 2, '#f8c890', 6, 3); px(x + 1, y + 1, '#fcd8a8', 4, 1); px(x - 2, y + 5, '#c8b8d8', 10, 1); }
    else if (i % 3 === 1) shell(px, x, y, ['#c890a0', '#e8b4bc', '#f0c8cc', '#f8dcdc']);
    else { px(x, y, '#b8d4a0', 1, 5); px(x - 2, y, '#b8d4a0', 2, 1); px(x + 1, y - 1, '#b8d4a0', 3, 1); px(x - 1, y + 5, '#e8d0b0', 4, 1); }
  },
  ocean(px, x, y, i) {
    if (i % 3 === 0) { px(x + 2, y, '#f4b88a', 1, 2); px(x, y + 2, '#f4b88a', 5, 1); px(x + 1, y + 1, '#f4b88a', 3, 2); px(x + 1, y + 3, '#f4b88a', 1, 2); px(x + 3, y + 3, '#f4b88a', 1, 2); }
    else if (i % 3 === 1) { px(x + 1, y, '#ecd0dc', 3, 1); px(x, y + 1, '#ecd0dc', 5, 2); px(x + 1, y + 1, '#dcb8cc', 1, 2); px(x + 3, y + 1, '#dcb8cc', 1, 2); }
    else { px(x, y, '#bfe0ea', 3, 3); px(x + 1, y + 1, PAPER[3], 1, 1); px(x + 5, y - 4, '#bfe0ea', 2, 2); }
  },
};

/** The album page (240 x 150): cream paper with its grain, the gutter's shade at the left, page edges, her map along the top, doodles in the margins. */
function bookArt(theme) {
  return urlOf(`book|${theme}`, 240, 150, (px, W, H) => {
    const P = PAPER;
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) px(x, y, cell(x, y, 111) > 0.93 ? P[2] : P[3]);
    for (let x = 0; x < 10; x += 1) px(x, 0, x < 3 ? P[0] : x < 6 ? P[1] : P[2], 1, H);
    for (let i = 0; i < 3; i += 1) { px(W - 1 - i * 2, 0, i % 2 ? P[4] : P[1], 1, H); px(0, H - 1 - i * 2, i % 2 ? P[4] : P[1], W, 1); }
    stripInto(px, theme, W);
    px(10, 24, P[1], W - 16, 1); px(10, 25, P[2], W - 16, 1);
    const d = DOODLES[look(theme).book] || DOODLES.meadow;
    [[14, 124], [222, 126], [18, 30], [224, 32], [120, 136], [70, 132], [170, 133]].forEach(([x, y], i) => d(px, x, y, i));
  });
}
/** A map along the album page's top (240 x 24, rows from the hub's picture), its bottom edge cut in little waves. */
function stripInto(px, theme, W) {
  const d = hubBytes(theme); const top = scene(theme).strip ?? 50;
  for (let y = 0; y < 24; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const cut = 21 + ((x >> 2) % 2 ? 1 : 0);
      if (y > cut) continue;
      const i = ((y + top) * ART_W + x) * 4;
      px(x, y, y === cut ? '#ffffff' : `rgba(${d[i]},${d[i + 1]},${d[i + 2]},1)`);
    }
  }
}
/** A visitor's page's map along the top (240 x 24). */
export function paintBookStrip(cv, theme) {
  cv.width = ART_W; cv.height = 24;
  const b = paint(ART_W, 24, (px) => stripInto(px, theme, ART_W));
  cv.getContext('2d').putImageData(new ImageData(b.data, ART_W, 24), 0, 0);
}

/**
 * A sticker (w x h): spot (a dashed place on the page, not met yet), got (a white die-cut sticker,
 * inked, with a lifted corner and a little shade on the page) or gold (gold foil).
 * tint: 'sky|ground' of the animal's map.
 */
function stickerArt(kind, w, h, tint) {
  return urlOf(`st|${kind}|${w}x${h}|${tint}`, w, h, (px, W, H) => {
    const round = (x, y, x0, y0, x1, y1, r) => {
      if (x < x0 || y < y0 || x > x1 || y > y1) return false;
      const cx = Math.max(x0 + r, Math.min(x1 - r, x)); const cy = Math.max(y0 + r, Math.min(y1 - r, y));
      return (x - cx) ** 2 + (y - cy) ** 2 <= r * r + 0.5;
    };
    if (kind === 'spot') {
      for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
        if (!round(x, y, 1, 1, W - 2, H - 2, 3)) continue;
        const edge = !round(x - 1, y, 1, 1, W - 2, H - 2, 3) || !round(x + 1, y, 1, 1, W - 2, H - 2, 3) || !round(x, y - 1, 1, 1, W - 2, H - 2, 3) || !round(x, y + 1, 1, 1, W - 2, H - 2, 3);
        if (edge) { if (((x + y) >> 1) % 2 === 0) px(x, y, '#c4a882'); } else px(x, y, 'rgba(216,192,154,0.25)');
      }
      return;
    }
    const gold = kind === 'gold';
    const [sky, ground] = (tint || '#e8f4fa|#d8ecc8').split('|');
    for (let y = 2; y < H; y += 1) for (let x = 2; x < W; x += 1) if (round(x, y, 2, 2, W - 1, H - 1, 4)) px(x, y, 'rgba(120,84,48,0.28)');
    const x1 = W - 2; const y1 = H - 2;
    const lift = (x, y) => x > x1 - 6 && y < 6 && (x1 - x) + y < 6;
    for (let y = 0; y <= y1; y += 1) {
      for (let x = 0; x <= x1; x += 1) {
        if (!round(x, y, 0, 0, x1, y1, 4) || lift(x, y)) continue;
        const edge = !round(x - 1, y, 0, 0, x1, y1, 4) || !round(x + 1, y, 0, 0, x1, y1, 4) || !round(x, y - 1, 0, 0, x1, y1, 4) || !round(x, y + 1, 0, 0, x1, y1, 4) || lift(x + 1, y) || lift(x, y - 1);
        if (edge) { px(x, y, INK); continue; }
        const border = !round(x, y, 3, 3, x1 - 3, y1 - 3, 2);
        if (gold) {
          const shine = ((x - y + 400) % 17) < 3;
          px(x, y, border ? (y < 3 || x < 3 ? '#fff0a8' : shine ? '#fff6c8' : '#e8b030') : shine && y < H * 0.6 ? '#fff6c8' : y > H * 0.62 ? '#ffe08a' : '#ffeaa6');
        } else px(x, y, border ? (y < 2 ? '#ffffff' : '#fbf8f2') : y > H * 0.62 ? ground : sky);
      }
    }
    for (let y = 0; y < 6; y += 1) for (let x = x1 - 6; x <= x1; x += 1) if ((x1 - x) + y === 6) px(x, y, INK); else if ((x1 - x) + y < 6 && (x1 - x) + y >= 0 && x <= x1 - 1 && y >= 1) px(x, y, (x1 - x) + y >= 5 ? INK : '#e4ddd2');
    if (gold) for (const [sx, sy] of [[5, 5], [W - 9, H - 9], [W - 14, 6]]) { px(sx, sy - 1, '#ffffff', 1, 3); px(sx - 1, sy, '#ffffff', 3, 1); }
  });
}
/** A gold sticker's glow round it (w + 8 by h + 8): rings of warm light, stepped. */
function haloArt(w, h) {
  return urlOf(`halo|${w}x${h}`, w + 8, h + 8, (px, W, H) => {
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
      const e = Math.min(x, y, W - 1 - x, H - 1 - y);
      const corner = Math.min(x, W - 1 - x) < 3 && Math.min(y, H - 1 - y) < 3 && Math.min(x, W - 1 - x) + Math.min(y, H - 1 - y) < 3;
      if (e >= 4 || corner) continue;
      px(x, y, e >= 2 ? 'rgba(255,212,59,0.55)' : 'rgba(255,224,102,0.28)');
    }
  });
}
/**
 * The glow behind a gold animal (W x H, the customer's box and 7 pixels round it): stepped rings of
 * warm light, an oval, strongest in the middle; no gradient (little.css .lt-customer.shiny).
 */
export function glowUrl(W, H) {
  return urlOf(`glow|${W}x${H}`, W, H, (px) => {
    const cx = W / 2; const cy = H / 2;
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
      const d = Math.hypot((x + 0.5 - cx) / cx, (y + 0.5 - cy) / cy);
      if (d > 1) continue;
      px(x, y, d > 0.88 ? 'rgba(255,230,120,0.22)' : d > 0.7 ? 'rgba(255,224,102,0.42)' : 'rgba(255,214,80,0.62)');
    }
  });
}

/** A bubble rising under the sea (6 x 6). */
function bubArt() {
  return urlOf('bub', 6, 6, (px) => {
    px(1, 0, '#e6f8ff', 4, 1); px(0, 1, '#e6f8ff', 1, 4); px(5, 1, '#bfeaf6', 1, 4); px(1, 5, '#bfeaf6', 4, 1);
    px(1, 1, 'rgba(191,234,246,0.35)', 4, 4); px(1, 1, '#ffffff', 1, 1); px(2, 1, '#ffffff', 1, 1);
  });
}
/**
 * The jungle vine a rainforest animal comes down (12 x 22, little.css .lt-vine::before): it hangs
 * from under the shelf to the animal's head, clear of the jars. No ink, it's the world.
 */
function vineArt() {
  return urlOf('vine', 12, 22, (px, W, H) => {
    kelp(px, 5, 0, H, ['#1f5c2a', '#2f7d3b', '#4a9a48', '#7cc05a'], 3, true, 1);
    for (const [x, y, d] of [[1, 5, 1], [7, 11, -1], [1, 17, 1]]) { px(x, y, '#4a9a48', 4, 2); px(x + (d > 0 ? 0 : 2), y - 1, '#7cc05a', 2, 1); px(x + (d > 0 ? 2 : 0), y + 2, '#2f7d3b', 2, 1); }
  });
}

/** The puzzle door's little picture (40 x 28): the map's sky over its ground, flat; little.js puts the animal on and cuts it. */
export function paintIcon(cv, theme) {
  const I = scene(theme).icon; const W = cv.width; const H = cv.height;
  const b = paint(W, H, (px) => {
    px(0, 0, I.sky[0], W, 9); px(0, 9, I.sky[1], W, H - 9);
    px(0, 19, I.ground[0], W, 3); px(0, 22, I.ground[1], W, H - 22);
  });
  cv.getContext('2d').putImageData(new ImageData(b.data, W, H), 0, 0);
}

/** A sticker's picture: kind spot | got | gold, for an animal of map `from`; big: the one that pops up. */
export function stickerUrl(kind, from, big = false) {
  const t = look(from).sticker.join('|');
  return big ? stickerArt(kind, 72, 48, t) : stickerArt(kind, 57, 38, t);
}
export const haloUrl = (big = false) => (big ? haloArt(72, 48) : haloArt(57, 38));

/**
 * The pictures little.js dresses its boxes in (data URLs), for her map, by screen or by what shows
 * later on one: hub (the jar), say (the empty jar's say bubble), bakery, oven (when it bakes), bub
 * (a swimmer's bubbles), vine (a climber's vine), puzzle (the board's frame), book (the page). Each
 * is painted the first time it is asked for, so a screen opens with only what it shows at once.
 */
export function littleProps(theme, part) {
  if (part === 'hub') return { jar: jarArt(theme, false), jarShine: jarArt(theme, true) };
  if (part === 'say') return { say: sayArt(theme), tail: tailArt(theme, 6), tail2: tailArt(theme, 4) };
  if (part === 'bakery') return { plate: plateArt(theme), stand: standArt(theme), bubble: bubbleArt(theme), tail: tailArt(theme, 6), tail2: tailArt(theme, 4), counter: counterArt(theme) };
  if (part === 'oven') return { oven: ovenArt(theme, false), ovenGlow: ovenArt(theme, true) };
  if (part === 'bub') return { bub: bubArt() };
  if (part === 'vine') return { vine: vineArt() };
  if (part === 'puzzle') return { board: boardArt(theme) };
  if (part === 'book') return { book: bookArt(theme) };
  return {};
}
