import { paintKeys } from './keysart.js';

// ---------- the palette ----------

/** Buccaneer Bay's colors: gold sand, a green lagoon, dark tarred ships, bone, coral reds and lantern light. */
export const PR = {
  sand: ['#7c5668', '#a87c74', '#cfa27e', '#e6c18e', '#f2d5a2', '#fae6bc', '#fff6dc'],
  grass: ['#1c4a4a', '#246050', '#357c50', '#4f9850', '#74b454', '#a0cc62', '#d0e68c'],
  sea: ['#143c6c', '#17548a', '#1a70a0', '#1f8eae', '#34aeb6', '#62ccbe', '#9ce4cc', '#d8f8e4'], // deep to shallow
  leaf: ['#123a40', '#1a5044', '#246c4a', '#388a4c', '#5cab50', '#90cc60', '#cdec90'],
  tar: ['#22182c', '#38242e', '#543430', '#744a38', '#966444', '#b88458', '#d8a878', '#f0cc9c'], // ships' timber
  rock: ['#2e2a48', '#4a4464', '#6a6480', '#8c869a', '#aea8b2', '#cec8c8', '#e8e2da'], // Skull Rock
  bone: ['#8a7a84', '#b8a89c', '#ddd0b4', '#f4ead0', '#fffaec'],
  red: ['#641c34', '#94283a', '#c83e40', '#ea6650', '#fc9a72'],
  gold: ['#7a4a1c', '#b0741e', '#e0a52c', '#fbd04e', '#fff0a0'],
  sail: ['#9a8492', '#c4b0a8', '#e4d4bc', '#f6ead0', '#fffaea'],
  iron: ['#1c1a2e', '#34324a', '#54526c', '#7e7c94', '#b0aec0'],
  glass: ['#24406c', '#3e74a4', '#8cc8e0', '#e0f8fc'],
  lit: ['#e08a30', '#ffc452', '#fff0b0'],
  ink: '#241a34',
};
export const PIRATE_PROPS = {
  hunt: { w: 30, h: 36, foot: [4, 26, 22, 9], base: 35 },
  pirlamp: { w: 9, h: 30, foot: [2, 25, 6, 5], base: 29 },
  barrels: { w: 40, h: 26, foot: [0, 10, 40, 15], base: 25 },
  crates: { w: 28, h: 24, foot: [0, 10, 28, 13], base: 23 },
  bigwheel: { w: 26, h: 27, foot: [2, 18, 22, 8], base: 26 },
  anchorp: { w: 24, h: 32, foot: [2, 22, 20, 9], base: 31 },
  cannonold: { w: 32, h: 18, foot: [0, 7, 32, 10], base: 17 },
  fern: { w: 20, h: 14, foot: [3, 6, 14, 7], base: 13 },
  pirateship: { w: 216, h: 188, foot: null, base: 184 },
  skullrock: { w: 146, h: 146, foot: [4, 40, 138, 98], base: 140 },
  stewpot: { w: 40, h: 44, foot: [4, 24, 32, 19], base: 43 },
  anchors: { w: 76, h: 56, foot: [2, 18, 72, 36], base: 55 },
  hammockp: { w: 84, h: 52, foot: [6, 42, 72, 9], base: 51 },
};
export const paintPirate = (canvas, L, opts, lib) => paintKeys(canvas, { ...L, reef: null }, opts, lib);
