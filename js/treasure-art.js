// Pixel art for the treasure: chests, trophies, map pieces and the hidden spot on each map.
// Letter grids, one letter per color. The chests, trophies and map pieces are in the maps' storybook
// look: three or four tones a part, lit from the upper left, edged in a dark shade of each part's own
// color, near-black only where they stand and in eyes. The hidden spots keep the old dark outline.
// Everything comes out as an SVG string, so it works in the app and in tests.

import { LANDMARKS } from './landmarks.js';
import { upscale, thinOutline } from './upscale.js';

const OUT = '#2a1838';

/** Lighten (k > 0) or darken (k < 0) a #rrggbb color. */
function tint(hex, k) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const n = parseInt(hex.slice(1), 16); const c = [n >> 16, (n >> 8) & 255, n & 255]; const t = k > 0 ? [255, 255, 255] : [27, 20, 48]; const a = Math.abs(k);
  return `#${c.map((v, i) => Math.round(v + (t[i] - v) * a).toString(16).padStart(2, '0')).join('')}`;
}

/** Wrap a grid's shape in an outline ring of K (like sprite() in maplife.js). */
export function outlined(rows) {
  const w = Math.max(...rows.map((r) => r.length));
  const g = rows.map((r) => r.padEnd(w, '.'));
  const at = (x, y) => (y >= 0 && y < g.length && x >= 0 && x < w ? g[y][x] : '.');
  const out = [];
  for (let y = -1; y <= g.length; y += 1) {
    let row = '';
    for (let x = -1; x <= w; x += 1) {
      const c = at(x, y);
      if (c !== '.') row += c;
      else row += [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].some((n) => n !== '.') ? 'K' : '.';
    }
    out.push(row);
  }
  return out;
}

const widthOf = (rows) => Math.max(...rows.map((r) => r.length));

/** A little pixel canvas: layers of grids, later ones on top. */
class Pix {
  constructor(w, h) { this.w = w; this.h = h; this.cells = new Map(); }
  /** Paint a grid at (x, y). With outline, x/y is where the fill starts (the ring sits around it). */
  put(x, y, rows, pal, outline = true) {
    const g = outline ? outlined(rows) : rows;
    const ox = outline ? x - 1 : x;
    const oy = outline ? y - 1 : y;
    g.forEach((row, yy) => {
      for (let xx = 0; xx < row.length; xx += 1) {
        const ch = row[xx];
        if (ch === '.') continue;
        const col = ch === 'K' ? OUT : pal[ch];
        if (!col) continue;
        const cx = ox + xx;
        const cy = oy + yy;
        if (cx >= 0 && cy >= 0 && cx < this.w && cy < this.h) this.cells.set(`${cx},${cy}`, col);
      }
    });
    return this;
  }
  /**
   * Paint a grid at (x, y) with an edge round it in a dark shade of each part's own color (the
   * storybook look of the maps' creatures): pal maps a letter to [color, material] (or just a
   * color), edges maps a material to [lit edge (top, left), shaded edge (bottom, right)]. The edge
   * under the last row is `ground` when given (near-black where it stands). x/y is where the grid
   * starts; its edge sits round it. A letter the palette leaves out is see-through.
   */
  paint(x, y, rows, pal, edges = {}, ground = null) {
    const h = rows.length;
    const w = widthOf(rows);
    const at = (i, j) => {
      const ch = rows[j]?.[i];
      const p = ch && ch !== '.' ? pal[ch] : null;
      return p ? (Array.isArray(p) ? p : [p, '']) : null;
    };
    const set = (cx, cy, c) => { if (c && cx >= 0 && cy >= 0 && cx < this.w && cy < this.h) this.cells.set(`${cx},${cy}`, c); };
    for (let j = -1; j <= h; j += 1) {
      for (let i = -1; i <= w; i += 1) {
        const p = at(i, j);
        if (p) { set(x + i, y + j, p[0]); continue; }
        // an empty cell beside the shape: which side of it, and whose edge
        let n; let lit = false;
        if ((n = at(i, j - 1))) lit = false; else if ((n = at(i - 1, j))) lit = false; else if ((n = at(i, j + 1))) lit = true; else if ((n = at(i + 1, j))) lit = true; else continue;
        const e = edges[n[1]];
        set(x + i, y + j, ground && j === h ? ground : e && (lit ? e[0] : e[1]));
      }
    }
    return this;
  }
  /** The picture smoothed up n times (Scale2x / Scale3x, see upscale.js): bigger, but with pixels the same size. */
  smooth(n) {
    const codes = new Map([[OUT, 'K']]);
    const chars = 'ABCDEFGHIJLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!#$%&*+-:;<=>?@^_~';
    const rows = [];
    for (let y = 0; y < this.h; y += 1) {
      let row = '';
      for (let x = 0; x < this.w; x += 1) {
        const c = this.cells.get(`${x},${y}`);
        if (!c) { row += '.'; continue; }
        if (!codes.has(c)) codes.set(c, chars[codes.size - 1] || '?');
        row += codes.get(c);
      }
      rows.push(row);
    }
    const back = new Map([...codes].map(([c, ch]) => [ch, c]));
    let g = rows;
    if (n === 4) g = upscale(upscale(rows, 2), 2); else if (n === 2 || n === 3) g = upscale(rows, n);
    g = thinOutline(g, n - 1);
    const out = new Pix(this.w * n, this.h * n);
    g.forEach((row, y) => { for (let x = 0; x < row.length; x += 1) if (row[x] !== '.') out.cells.set(`${x},${y}`, back.get(row[x])); });
    // fine detail, like the village's own drawings: lit top-left edges, shaded bottom-right
    // edges and a little texture, one fine pixel at a time
    const at = (x, y) => g[y]?.[x] || '.';
    const solid = (x, y) => { const c = at(x, y); return c !== '.' && c !== 'K'; };
    g.forEach((row, y) => {
      for (let x = 0; x < row.length; x += 1) {
        if (!solid(x, y)) continue;
        const c = back.get(row[x]);
        let k = 0;
        if (!solid(x, y - 1) || !solid(x - 1, y)) k = 0.22;
        else if (!solid(x, y + 1) || !solid(x + 1, y)) k = -0.18;
        else { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; const t = h - Math.floor(h); k = t < 0.12 ? -0.08 : t > 0.9 ? 0.07 : 0; }
        if (k) out.cells.set(`${x},${y}`, tint(c, k));
      }
    });
    return out;
  }
  rects() {
    let out = '';
    for (let y = 0; y < this.h; y += 1) {
      let x = 0;
      while (x < this.w) {
        const c = this.cells.get(`${x},${y}`);
        if (!c) { x += 1; continue; }
        let n = 1;
        while (x + n < this.w && this.cells.get(`${x + n},${y}`) === c) n += 1;
        out += `<rect x="${x}" y="${y}" width="${n}" height="1" fill="${c}"/>`;
        x += n;
      }
    }
    return out;
  }
}

const svgOf = (w, h, scale, cls, body) => `<svg class="pixel ${cls}" viewBox="0 0 ${w} ${h}" width="${w * scale}" height="${h * scale}" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${body}</svg>`;

// ---------- chests ----------
// Drawn whole, edges and all: a rounded lid of planks, metal bands with rivets over lid and box, a
// rim round the lid's lip and a lock plate in the middle; open, the lid is thrown back (its dark
// inside lit warm by the treasure) over a heap of glowing coins and gems. One grid for every tier:
// each tier's palette turns its letters into wood and iron, silver, or gold.
// The three tiers tell apart by more than their color: wood is brown with thin iron bands, silver is
// bright with steel bands and silver caps on its corners, gold has ruby-red straps and stands on feet.
//   e E  the edge (lit side, shaded side), x the edge of the metal, k near-black (the ground)
//   a A B C D  the body, its glint then light to dark    z Z  its corners (caps on the silver one)
//   w m M n  the bands and rim: glint, light, mid, dark   L l j  the lock plate
//   r R  the lock's middle (a keyhole, or a gem)         p P  the lid's inside (P lit by the treasure)
//   o O q  coins (light, mid, dark), s a sparkle         u U  a red gem, v V  a blue gem

const INK = '#1e1424'; // near-black: where a thing meets the ground, eyes, deep gaps

const CHEST_SHUT = [
  '...xxeeeeeeeeeexx...',
  '.eemMAaaAAAAAAAmMEE.',
  'ezzmMaAAAAAAAABmMZZE',
  'ezBmMBCBBLlBBCBmMBZE',
  'eCDMnDCCCLlCCCDMnDDE',
  'xmmmmwmmLLLlmmwmmMMx',
  'eDDmMDDDLrRjDDDmMDDE',
  'eABmMBBBLRRjBBBmMBCE',
  'eBBwMBBBljjjBBBwMBCE',
  'eCCmMCDCCCCCCDCmMCDE',
  'ezBmMBBBBBBBBBBmMBZE',
  'ezzMnCCCCCCCCCCMnZZE',
  '.kkkkkkkkkkkkkkkkkk.',
];
const CHEST_OPEN = [
  '..xxeeeeeeeeeeeexx..',
  '.xmmmwmmmmmmmmwmmMx.',
  '.eAppppppppppppppCE.',
  '.eApDppppDppppDppCE.',
  '.eAPPsPPoOsOPPsPPCE.',
  'xnnnnnoOqoOOoqnnnnnx',
  'ekkoOquUoOsoqovVqkkE',
  'eoqOoOqoOsOoOqoOqOqE',
  'xmmmmwmmLLLlmmwmmMMx',
  'eDDmMDDDLrRjDDDmMDDE',
  'eABmMBBBLRRjBBBmMBCE',
  'eBBwMBBBljjjBBBwMBCE',
  'eCCmMCDCCCCCCDCmMCDE',
  'ezBmMBBBBBBBBBBmMBZE',
  'ezzMnCCCCCCCCCCMnZZE',
  '.kkkkkkkkkkkkkkkkkk.',
];
// the gold chest stands on four little feet (two show)
const CHEST_FEET = [
  '.eWYdEkkkkkkkkeWYdE.',
  '..kkk..........kkk..',
];
const TREASURE = { o: '#ffe266', O: '#f0b020', q: '#a8661a', s: '#ffffff', u: '#ff6b6b', U: '#c41e3a', v: '#8fd4ff', V: '#1c6ed6', k: INK };
export const CHEST_PALS = {
  wood: {
    e: '#4a2630', E: '#2e1826', x: '#262838', k: INK,
    a: '#ecb878', A: '#d89a5c', B: '#b87440', C: '#8e5232', D: '#62342a', z: '#d89a5c', Z: '#b87440',
    w: '#d8dcea', m: '#8a8ea8', M: '#626680', n: '#434660',
    L: '#ffe27a', l: '#e0aa30', j: '#9a6418', r: '#4a2630', R: INK,
    p: '#4e2a26', P: '#8e5434',
  },
  silver: {
    e: '#3c4064', E: '#262a48', x: '#262838', k: INK,
    a: '#ffffff', A: '#e6eaf6', B: '#c4cae2', C: '#a2a8c6', D: '#6e7498', z: '#e6eaf6', Z: '#8a90b4',
    w: '#9aa2c4', m: '#4e5880', M: '#394066', n: '#272b48',
    L: '#e6eaf6', l: '#b4bad4', j: '#6e7498', r: '#8fd4ff', R: '#1c5ab0',
    p: '#363a60', P: '#6a6888',
  },
  gold: {
    e: '#7a4a10', E: '#4e2c0a', x: '#5a2e0a', k: INK,
    a: '#fffbe0', A: '#ffe680', B: '#fcc632', C: '#e6a21c', D: '#b87814', z: '#fff6c2', Z: '#bf8216',
    w: '#ffffff', m: '#c8102e', M: '#9a0c26', n: '#6a0a1e',
    L: '#fff6c2', l: '#f0b020', j: '#8a5812', r: '#9cf0ff', R: '#1c8ad6',
    p: '#5e3010', P: '#8a5418',
    W: '#fff6c2', Y: '#fcc632', d: '#b87814',
  },
};
/** Only the fill of a chest grid (its edge peeled off): for drawings that put their own outline round it. */
const fillOf = (rows) => rows.slice(1, -1).map((r) => r.slice(1, -1).replace(/[eExk]/g, '.'));
/** The shut chest without its edge, for mapshow.js (which outlines and smooths it itself). */
export const CHEST_CLOSED = fillOf(CHEST_SHUT);

/** A chest: tier 'wood' | 'silver' | 'gold', open or shut. The gold one stands on feet. */
export function chestSvg(tier = 'wood', open = false, scale = 3) {
  const rows = open ? CHEST_OPEN : CHEST_SHUT;
  const pal = { ...TREASURE, ...(CHEST_PALS[tier] || CHEST_PALS.wood) };
  const feet = tier === 'gold' ? CHEST_FEET : [];
  const w = widthOf(rows);
  const h = rows.length + feet.length - (feet.length ? 1 : 0);
  const p = new Pix(w, h);
  if (feet.length) p.put(0, rows.length - 1, feet, pal, false);
  p.put(0, 0, feet.length ? rows.slice(0, -1) : rows, pal, false);
  return svgOf(w, h, scale, `chest-svg chest-${tier}`, p.rects());
}

// ---------- trophies ----------
// Each trophy stands on a little wooden plinth. Most are gold; a few keep their colors. Each is a
// letter grid; pal maps a letter to [color, material], and the edge round it is a dark shade of
// each material (EDGE), with near-black only where it stands on the plinth.

const GOLD = ['#8a5812', '#bf8216', '#e6a71c', '#fcc632', '#ffe266', '#fff6c2']; // dark to light
const G = { D: [GOLD[0], 'gold'], d: [GOLD[1], 'gold'], g: [GOLD[2], 'gold'], G: [GOLD[3], 'gold'], Y: [GOLD[4], 'gold'], W: [GOLD[5], 'gold'] };
const EDGE = {
  gold: ['#7a4a10', '#4e2c0a'],
  wood: ['#4a2630', '#2e1826'],
  ivory: ['#7a6a5a', '#4e4050'],
  cord: ['#3a2020', '#2a1420'],
  red: ['#6a1222', '#420818'],
  hull: ['#4a4f74', '#30344f'],
  steel: ['#2e3044', '#1c1d2c'],
  glass: ['#24406e', '#16284a'],
  brass: ['#6a4410', '#4a2e0a'],
  skin: ['#1d5236', '#123a26'],
  suit: ['#2e1f62', '#1e1444'],
  boot: ['#14141e', '#14141e'],
  egg: ['#11302a', '#0a221e'],
  plume: ['#5e0e1c', '#420818'],
  mask: ['#5a2208', '#3a1404'],
  fg: ['#1e5a2a', '#123e1c'], fy: ['#9a6a00', '#6a4800'], fr: ['#8a1a20', '#5e0e14'],
  ribbon: ['#6a2a5e', '#4a1a44'],
  lacquer: ['#0e0a16', '#0e0a16'],
  key: ['#3a3450', '#2a2438'],
  map: ['#a8844e', '#7e5c30'],
  cap: ['#3e2016', '#2a140e'],
  rubber: ['#0c0c14', '#08080e'],
  tape: ['#7a7488', '#4e4860'],
  none: [null, null],
};
const SKIN = ['#1d5236', '#2e8048', '#4cb95c', '#8de39a', '#d2f7d6']; // the Moon Base alien, dark to light
const SUIT = ['#3b2a78', '#5f3dc4', '#8b6cf7', '#bba4ff'];
const RED = ['#4e0c1c', '#7e1626', '#b0222e', '#dc3438', '#f8615e', '#ffa3a0'];
const HULL = ['#4a4f74', '#6c7298', '#959bbd', '#c3c7dc', '#e8eaf3', '#ffffff'];
const STEEL = ['#363b58', '#575f7e', '#848daa', '#b4bcd2', '#dfe4ef', '#ffffff'];
const BRASS = ['#9a6418', '#d49a28', '#f6c84a', '#fff0a8'];
const GLASS = ['#1a4a8a', '#2e74c4', '#5aa8ec', '#a8dcff', '#ffffff'];
const DRAGON = ['#11302a', '#18483a', '#1c5f47', '#207654', '#2a8e63', '#44a87a', '#8ad5ab'];
const FIRE = ['#e2402a', '#ff6b2a', '#ffa94d', '#ffe066', '#fffbe6'];
const MASK = ['#5a2208', '#983a0c', '#d6480f', '#f27a34', '#ffb07a'];
const LACQUER = ['#1a1428', '#2a2440', '#3e3858', '#625c84', '#a09cc8'];
const CAP = ['#4e2a1c', '#74402a', '#9c5e36', '#c4864c', '#e8b878']; // the acorn's cap, dark to light
const RUBBER = ['#1a1a24', '#262634', '#363648', '#4a4a62', '#7c7c98']; // the puck, dark to light

const FIGURES = {
  // an acorn: a scaly brown cap with its stem over a shiny golden nut
  acorn: [[
    '.....bn.....',
    '...bLBBBb...',
    '..LBbBbBbc..',
    '.LBbBbBbBbc.',
    'cLBBBBBBBBcb',
    '.bnnnnnnnnb.',
    '.GWWYGGGGGd.',
    '.GWYGGGGGgd.',
    '.GYGGGGGGgd.',
    '..GGGGGGgd..',
    '...GGGGgd...',
    '....GGgd....',
    '.....gd.....',
  ], { ...G, ...Object.fromEntries(['n', 'b', 'c', 'B', 'L'].map((k, i) => [k, [CAP[i], 'cap']])) }],
  // a golden crab: claws up, eyes on stalks, legs out
  crab: [[
    '.Y.Y.......g.g.',
    '.YWG.......Ggd.',
    'YWGG.......Gggd',
    '.GGd.ww.ww.dgd.',
    '..Gd.wK.wK.dd..',
    '...dGYGYYGGGd..',
    '..GYWYGGGGGGgd.',
    '.GGYGGGGGGGgdd.',
    'G..dgggggggd..d',
    '.G.G.......d.d.',
  ], { ...G, K: [INK, 'gold'], w: ['#ffffff', 'gold'] }],
  // a shark tooth on a cord: a gold bail, the root, the white crown with its saw edges
  tooth: [[
    '....ccccc....',
    '...c.....c...',
    '...c.....c...',
    '....c...c....',
    '....cYGgc....',
    '...rrrrrrR...',
    '..hWWWWWWWi..',
    '..hWWWWWWbi..',
    '...hWWWWbi...',
    '...hWWWWWi...',
    '....hWWbi....',
    '.....hWi.....',
    '......i......',
  ], {
    c: ['#7a4a2a', 'none'], Y: [GOLD[4], 'gold'], G: [GOLD[3], 'gold'], g: [GOLD[1], 'gold'],
    h: ['#ffffff', 'ivory'], W: ['#f4efe0', 'ivory'], b: ['#d4d8ec', 'ivory'], i: ['#b8b0c8', 'ivory'], r: ['#d8b888', 'ivory'], R: ['#a88458', 'ivory'],
  }],
  // the Moon Base rocket as a toy: red nose cone and fins, a round white hull, a brass porthole
  rocket: [[
    '......2......',
    '.....123.....',
    '....12334....',
    '...1123344...',
    '..bbbbbbbBB..',
    '..hhHbbbiiI..',
    '..hhbqooBiI..',
    '..hhbooOBiI..',
    '..hhbOOOBiI..',
    '..hhHBBBiiI..',
    '..213131344..',
    '.1hhHHHiiiI4.',
    '12hHHHiiiII34',
    '12..sSSSs..34',
  ], {
    1: [RED[5], 'red'], 2: [RED[4], 'red'], 3: [RED[3], 'red'], 4: [RED[2], 'red'],
    h: [HULL[5], 'hull'], H: [HULL[4], 'hull'], i: [HULL[3], 'hull'], I: [HULL[2], 'hull'],
    b: [BRASS[2], 'brass'], B: [BRASS[1], 'brass'], q: [GLASS[4], 'glass'], o: [GLASS[3], 'glass'], O: [GLASS[2], 'glass'],
    s: [STEEL[3], 'steel'], S: [STEEL[1], 'steel'],
  }],
  // a Moon Base alien: a round head, big shiny eyes, glowing antennae, a purple space suit
  alien: [[
    '.o.......o.',
    '..a.....a..',
    '...HLLLGG..',
    '..HLLGGGGD.',
    '.HLWEGGWEDD',
    '.LGEFGGEFDD',
    '.GCGGMMGCDD',
    '..GGGPGGDD.',
    '...DDDDDD..',
    '..sSSYSST..',
    '.GsSSSSSTD.',
    '..sSSSSST..',
    '..sT...sT..',
    '..bB...bB..',
  ], {
    o: ['#ffe45c', 'skin'], a: [SKIN[1], 'skin'], H: [SKIN[4], 'skin'], L: [SKIN[3], 'skin'], G: [SKIN[2], 'skin'], D: [SKIN[1], 'skin'],
    W: ['#ffffff', 'skin'], E: [INK, 'skin'], F: ['#3d3f8e', 'skin'], C: ['#e88aa0', 'skin'], M: ['#5a1a2e', 'skin'], P: ['#ff8a9e', 'skin'],
    s: [SUIT[3], 'suit'], S: [SUIT[2], 'suit'], T: [SUIT[1], 'suit'], Y: ['#ffd84a', 'suit'], b: ['#424258', 'boot'], B: ['#262634', 'boot'],
  }],
  // a dragon egg: green scales, cracked, fire glowing inside
  egg: [[
    '....65....',
    '...6654...',
    '..665544..',
    '.66554443.',
    '.5yF44Fy3.',
    '5F44FF44F2',
    '5f44ff44f2',
    '4444434332',
    '4434433322',
    '.43433322.',
    '..333222..',
    '...2222...',
  ], {
    6: ['#b2ecc4', 'egg'], 5: ['#6cc48e', 'egg'], 4: ['#44a87a', 'egg'], 3: ['#2a8e63', 'egg'], 2: ['#207654', 'egg'],
    f: [FIRE[1], 'egg'], F: [FIRE[3], 'egg'], y: [FIRE[4], 'egg'],
  }],
  // the Royal Castle knight's helmet: a steel great helm, a visor slit, a gold band, a red plume
  helmet: [[
    '......rRR...',
    '.....rRRqq..',
    '....rRq.....',
    '...bccccd...',
    '..baccccde..',
    '.baccccccde.',
    '.bccccccdde.',
    '.kkkkkkkkkk.',
    '.bcc.cc.cde.',
    '.ggggggggGe.',
    '.bccccccdde.',
    '..cccccdde..',
  ], {
    r: [RED[4], 'plume'], R: [RED[3], 'plume'], q: [RED[2], 'plume'],
    a: [STEEL[5], 'steel'], b: [STEEL[4], 'steel'], c: [STEEL[3], 'steel'], d: [STEEL[2], 'steel'], e: [STEEL[1], 'steel'],
    k: [INK, 'steel'], g: ['#ffd43b', 'steel'], G: ['#d49a1c', 'steel'],
  }],
  // a Volcano Island tiki mask: a crown of feathers, heavy brows, big eyes, a toothy grin
  tiki: [[
    '.g.y.r.g.',
    '.gg.y.rr.',
    '..gyyyr..',
    '.HLLLLMm.',
    '.LnnMnnm.',
    '.LWPMWPm.',
    '.LMMLMMm.',
    '.LLMMMMm.',
    '.OTTTTTO.',
    '.MOTTTOm.',
    '.MMMMMMm.',
    '..mmmmm..',
  ], {
    g: ['#40c057', 'fg'], y: ['#ffd43b', 'fy'], r: ['#ff6b6b', 'fr'],
    H: [MASK[4], 'mask'], L: [MASK[3], 'mask'], M: [MASK[2], 'mask'], m: [MASK[1], 'mask'], n: [MASK[0], 'mask'],
    W: ['#fffbf0', 'mask'], P: ['#2a1410', 'mask'], T: ['#fff3c8', 'mask'], O: ['#3a1408', 'mask'],
  }],
  // the Rainbow Land unicorn's golden horn: slender and twisted, a rainbow ribbon tied round its foot
  horn: [[
    '...W...',
    '...Y...',
    '..WGd..',
    '..YdG..',
    '..dGg..',
    '.WYGdg.',
    '.YGdGd.',
    '.WdGgd.',
    'WYGGdgd',
    'YGGdGgd',
    'pPbBvVg',
    'pPbBvVg',
  ], { ...G, p: ['#f783ac', 'ribbon'], P: ['#e64980', 'ribbon'], b: ['#b197fc', 'ribbon'], B: ['#845ef7', 'ribbon'], v: ['#74c0fc', 'ribbon'], V: ['#339af0', 'ribbon'], g: [GOLD[2], 'gold'] }],
  // the Golden Galaxy saucer: a glass dome with its little gold alien, running lights round the rim
  saucer: [[
    '.....12223.....',
    '....12AAA34....',
    '....2AKAKa4....',
    '..WYYYGGGGGgg..',
    '.WYYGGGGGGgggd.',
    'YRYYBYYEYYRggEd',
    '.ddddddddddddD.',
    '....DDoOoDD....',
  ], {
    ...G, 1: [GLASS[4], 'glass'], 2: [GLASS[3], 'glass'], 3: [GLASS[2], 'glass'], 4: [GLASS[1], 'glass'],
    A: [GOLD[4], 'gold'], a: [GOLD[3], 'gold'], K: [INK, 'gold'],
    R: ['#ff6b6b', 'gold'], B: ['#74c0fc', 'gold'], E: ['#69db7c', 'gold'], o: ['#fff2b0', 'gold'], O: ['#ffd85a', 'gold'],
  }],
  // a golden fish, leaping
  fish: [[
    '........DD.......',
    '......dGGGd......',
    '....YYGGGGGdd..dd',
    '..YWYdGgGGGGgdGgd',
    '.YKWYdGGGGGGGggd.',
    'YYYYGdGGGgGGGgdd.',
    '.gYGGdGGGGGGgdGgd',
    '..ggGGgGGGGgd..gd',
    '....dgggggdd.....',
    '......dDDd.......',
  ], { ...G, K: [INK, 'gold'] }],
  // a golden soccer ball: deep amber patches on a shiny ball
  ball: [[
    '...WWYYG...',
    '..WYDDDYG..',
    '.WYWDDDYGg.',
    '.DWYYGYYGD.',
    'DDYYGYYGgDD',
    'DYYGDDDGGgD',
    'YYGDDDDDGgg',
    '.YGGDDDGgg.',
    '.DGGGGGggD.',
    '..DDGGgDD..',
    '...ggggg...',
  ], G],
  // a hockey puck in front of two crossed sticks: a flat black disc seen a little from above (its dark
  // top with a lighter rim, a gold band round its side)
  puck: [[
    '.t.........T.',
    '..t.......T..',
    '...t.....T...',
    '....t...T....',
    '.....t.T.....',
    '......t......',
    '...4443333...',
    '..432222223..',
    '..155554441..',
    '.T1YGGGGgd1t.',
    'wwT1111111tww',
  ], { ...G, ...Object.fromEntries(['1', '2', '3', '4', '5'].map((k, i) => [k, [RUBBER[i], 'rubber']])), t: ['#e0a060', 'wood'], T: ['#a8683a', 'wood'], w: ['#f8f4ee', 'tape'] }],
  // a golden football, tilted, with white laces
  football: [[
    '......YYGGgd..',
    '...YWWYsGsGgd.',
    '..WYYsssssGgdd',
    '.WYGGsGsGggdd.',
    'YYGGGGGggddd..',
    '.GGgggdddd....',
    '...dddd.......',
  ], { ...G, s: ['#ffffff', 'gold'] }],
  // a tiny grand piano: the lid propped open, keys, three legs
  piano: [[
    '..........45.',
    '........4432.',
    '......44322..',
    '....443222...',
    '..4432222....',
    '.4s422222221.',
    '13333333322213',
    'WkWkWkWWkW2221',
    'WWWWWWWWWW1111',
    '.1.......1.1..',
    '.1.......1.1..',
    '.y........yy..',
  ], { 1: [LACQUER[0], 'lacquer'], 2: [LACQUER[1], 'lacquer'], 3: [LACQUER[2], 'lacquer'], 4: [LACQUER[3], 'lacquer'], 5: [LACQUER[4], 'lacquer'], s: [LACQUER[4], 'lacquer'], W: ['#f8f4ee', 'key'], k: ['#2a2438', 'key'], y: ['#fcc632', 'gold'] }],
};

// The treasure map: a sheet of parchment between two rolled ends, a few patches of land in the map's
// ground color, a dotted path that zigzags from the first patch to a red X (which shows with the last
// quarter). Most of it stays parchment, so it reads as a map and not as a picture.
//   q Q  the rolls (the paper, and their rolled-up ends), P p  the parchment (light, worn),
//   g h  the land (its ground color, and a darker coast), t  a path dot, r  the X
const MAP_SCROLL = [
  'Q..............Q',
  'qPhhPPPPPPPPhggq',
  'qhgghPPPPPPPPhgq',
  'qhgghtPPPtPPPPhq',
  'qPhhPPtPtPtPPPpq',
  'qPPPPPPtPPPrPrpq',
  'qPhhhPPPPPPPrPpq',
  'qhggghPPPPPrPrpq',
  'qhggghpppppppppq',
  'Q..............Q',
];
function mapPal(ground) {
  // a pale ground (a beach, a desert) is drawn a little darker, so the land still stands off the parchment
  const n = /^#[0-9a-f]{6}$/i.test(ground) ? parseInt(ground.slice(1), 16) : 0;
  const pale = (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255 > 0.66;
  const land = pale ? tint(ground, -0.2) : ground;
  return {
    q: ['#ecd6a6', 'map'], Q: ['#c8a46a', 'map'], P: ['#fff3d6', 'map'], p: ['#f0dcae', 'map'],
    g: [land, 'map'], h: [tint(land, -0.35), 'map'], t: ['#8a5428', 'map'], r: ['#e03131', 'map'],
  };
}

// the plinth: a lit top, a front with a little gold plate, a wider foot
const PLINTH = [
  '..TTTTTTTTTTTT..',
  '.PPPPPPPPPPPPPP.',
  '.ppppppYYppppppd',
  'ppppppppppppppdd',
];
const PLINTH_PAL = { T: ['#e8b674', 'wood'], P: ['#cc8a50', 'wood'], p: ['#a8663e', 'wood'], d: ['#7a4436', 'wood'], Y: ['#ffe266', 'gold'] };

// a locked trophy: only its shape, a dark silhouette with a little light along its top and left
const SHADOW = { fill: '#4a3c5e', rim: '#66587e', edge: ['#2c2240', '#20182e'] };
function silhouette(rows, pal) {
  const solid = (x, y) => { const ch = rows[y]?.[x]; return ch && ch !== '.' && pal[ch]; };
  const thin = (ch) => (Array.isArray(pal[ch]) ? pal[ch][1] : '') === 'none';
  const out = rows.map((r, y) => [...r].map((ch, x) => {
    if (!solid(x, y)) return '.';
    if (thin(ch)) return 't';
    return !solid(x, y - 1) || !solid(x - 1, y) ? 'r' : 'f';
  }).join(''));
  return [out, { f: [SHADOW.fill, 's'], r: [SHADOW.rim, 's'], t: [SHADOW.fill, 'none'] }];
}

/** A figure standing on the plinth: the box is computed from the figure's grid. */
function standOn(rows, pal) {
  const fw = widthOf(rows);
  const w = Math.max(fw, 16) + 2;
  const h = rows.length + PLINTH.length + 2;
  const p = new Pix(w, h);
  const py = h - PLINTH.length - 1;
  p.paint(Math.floor((w - 16) / 2), py, PLINTH, PLINTH_PAL, EDGE, INK);
  p.paint(Math.floor((w - fw) / 2), py - rows.length, rows, pal, { ...EDGE, s: SHADOW.edge }, INK);
  return p;
}

/** A trophy from TROPHIES, or 'map-<background id>' for a finished treasure map. ground colors the map's land. */
export function trophySvg(id, { scale = 3, ground = '#69db7c', locked = false } = {}) {
  let rows;
  let pal;
  if (id.startsWith('map-')) {
    rows = MAP_SCROLL;
    pal = mapPal(ground);
  } else {
    [rows, pal] = FIGURES[id] || FIGURES.acorn;
  }
  if (locked) [rows, pal] = silhouette(rows, pal);
  const p = standOn(rows, pal);
  return svgOf(p.w, p.h, scale, `trophy-svg ${locked ? 'locked' : ''}`, p.rects());
}

/** The treasure map for one map: PIECES_PER_MAP quarters, the found ones filled in, the missing ones dark. */
export function mapPiecesSvg(found, total = 4, { scale = 3, ground = '#69db7c' } = {}) {
  const pal = mapPal(ground);
  const dark = { q: ['#4a3d57', 'dark'], Q: ['#3a2f45', 'dark'], P: ['#3a2f45', 'dark'], p: ['#342a40', 'dark'], g: ['#3a2f45', 'dark'], h: ['#3a2f45', 'dark'], t: ['#3a2f45', 'dark'], r: ['#3a2f45', 'dark'] };
  const w = widthOf(MAP_SCROLL);
  const h = MAP_SCROLL.length;
  // the quarters: top-left, top-right, bottom-left, bottom-right
  const quarter = (i) => MAP_SCROLL.map((row, y) => [...row].map((ch, x) => {
    const q = (y >= h / 2 ? 2 : 0) + (x >= w / 2 ? 1 : 0);
    return q === i ? ch : '.';
  }).join(''));
  const p = new Pix(w + 2, h + 2);
  const edges = { map: EDGE.map, dark: ['#2a2036', '#1e1828'] };
  const flat = (P) => Object.fromEntries(Object.entries(P).map(([k, v]) => [k, v[0]]));
  for (let i = 0; i < total; i += 1) p.paint(1, 1, quarter(i), i < found ? pal : dark, edges);
  // the edges are only round the outside: put each quarter's fill back over its neighbours' edges
  for (let i = 0; i < total; i += 1) p.put(1, 1, quarter(i), flat(i < found ? pal : dark), false);
  // a fold line where two found quarters meet, so the pieces read as pieces of one map
  const has = (x, y) => { const q = (y >= h / 2 ? 2 : 0) + (x >= w / 2 ? 1 : 0); return q < total && q < found; };
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const ch = MAP_SCROLL[y][x];
      if (!'Pp'.includes(ch) || !has(x, y)) continue;
      const fold = (x === w / 2 - 1 && has(x + 1, y)) || (y === h / 2 - 1 && has(x, y + 1));
      if (fold) p.cells.set(`${x + 1},${y + 1}`, '#e4cc98');
    }
  }
  return svgOf(w + 2, h + 2, scale, 'map-pieces-svg', p.rects());
}

// ---------- hidden spots, one per map ----------
// Each has a resting look and two frames it flips between when tapped.

const brick = (w, h, a, b) => Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => ((y % 3 === 2) || ((x + (Math.floor(y / 3) % 2) * 3) % 6 === 0) ? b : a)).join(''));

export const SHIP = [
  '...........M............',
  '...........MFF..........',
  '...........MFFF.........',
  '...........MFFFF........',
  '...........MFF..........',
  '...........M............',
  '..HH.......M............',
  '..HHHHHHHHHHHHHHHHH.....',
  '...HhHHHHHHHHHHHHhHH....',
  '...HHhHHwHHHHwHHHHHH....',
  '....HHHHHHHHHHHHHHH.....',
  '.....hHHHhHHHHHHHh......',
];
const SAND = ['ssssssssssssssssssssssssss', '.ssSsssssssSssssssSsssss.'];

const OWL_TREE = [
  '......LLLLLLLL......',
  '....LLLLLLLLLLLL....',
  '..LLLLlLLLLLLlLLLL..',
  '.LLlLLLLLLlLLLLLLLL.',
  'LLLLLLLLLLLLLLLlLLLL',
  'LLLlLLLLLLLLLLLLLLLL',
  '.LLLLLLLlLLLLLLLlLL.',
  '..LLLLLLLLLLLLLLLL..',
  '....TTTTTTTTTTTT....',
  '....TTTTTTTTTTTt....',
  '....TTHHHHHHHHTt....',
  '....THHHHHHHHHHt....',
  '....THHHHHHHHHHt....',
  '....THHHHHHHHHHt....',
  '....THHHHHHHHHHt....',
  '....TTHHHHHHHHTt....',
  '....TTTTTTTTTTTt....',
  '....TTTtTTTTTTTt....',
  '...TTTTTTTTTTTTtt...',
  '..TTt.TTTTTTt.TTt...',
];
const OWL = (eyes) => ['.o....o.', ...eyes, 'OOOnnOOO', 'OwOOOOwO', '.OOOOOO.'];
const MOUND = [
  '.........RRRRRR.........',
  '......RRRRRRRRRRRR......',
  '....RRRRrRRRRRRRRRRR....',
  '...RRRRRRRRRRRRRrRRRR...',
  '..RRRrRRRDDDDDDRRRRRRR..',
  '..RRRRRRDDDDDDDDRRRRRR..',
  '.RRRRRRDDDDDDDDDDRRrRRR.',
  '.RRrRRRDDDDDDDDDDRRRRRR.',
  'RRRRRRRDDDDDDDDDDRRRRRRR',
  'RRRRRRRDDDDDDDDDDRRRRRRR',
  'RRRRRrRDDDDDDDDDDRRRrRRR',
];
const MOONY = ['..CCCCCC..', '.CCCCCCCC.', 'CCWKCCWKCC', 'CCCCppCCCC', 'CCCCCCCCCC', '.CCCCCCCC.'];
const HEAD = (eyes, mouth) => [
  '....SSSSSSSSSS....',
  '...SSSSSSSSSSSS...',
  '..SSSSSSSSSSSSSs..',
  '..SSSSSSSSSSSSss..',
  '..SBBBBSSSSBBBBs..',
  `..S${eyes}Ss..`,
  '..SSSSSSnnSSSSss..',
  '..SSSSSSnnSSSSss..',
  '..SSSSSnnnnSSSss..',
  '..SSSSSSSSSSSSss..',
  ...mouth,
  '..SSSSSSSSSSSSss..',
  '...SSSSSSSSSSss...',
  'gggsssssssssssgggg',
  'gggggggggggggggggg',
];
const POT = [
  '..GGgGGGgGGG..',
  '.GGGGWGGGGGGG.',
  'BBBBBBBBBBBBBB',
  '.BBBBBBBBBBBB.',
  'BBbBBBBBBBBBBB',
  'BBbBBBBBBBBBBB',
  'BBBBBBBBBBBBBB',
  '.BBBBBBBBBBBB.',
  '..BBBBBBBBBB..',
  '..B........B..',
];
const FOAL = [
  '.........y..',
  '........yW..',
  '.......WWWW.',
  '......WWKWWp',
  '..MNM.WWWWW.',
  '.MWWWWWWW...',
  'MWWWWWWWW...',
  '.WWWWWWWW...',
  '.W.W..W.W...',
  '.h.h..h.h...',
];
export const WHALE = (eye) => [
  '.........BBBBBBBB.............',
  '.......BBBBBBBBBBBB.........T.',
  '.....BBBBBBBBBBBBBBBB.....TT..',
  '....BBBsBBBBBBBsBBBBBB...TT...',
  '...BBBBBBBBBBBBBBBBBBBBBBT....',
  `..BB${eye}BBBBBBBBBBBBBBBBBBBBB....`,
  '..BBBBBBBBBBBBBBBBBBBBBBBTT...',
  '.mmmmmBBBBBBBBBBBBBBBBB..TT...',
  '..wwwwwwwwwwwwwwBBBBB......T..',
  '....wwwwwwwwwwwww.............',
];
const SPOUT = (h) => ['y.y.y', '.y.y.', 'y.y.y', ...Array(h).fill('..y..')];

/**
 * The hidden spots. Each: name, the line said when tapped, size, and frames(i) giving the layers
 * for frame 0 (resting) and 1/2 (the two it flips between when tapped): [[x, y, rows, pal, outline?]].
 */
export const SECRETS = {
  'bg-meadow': {
    name: 'The Great Oak',
    lines: ['Hoo! Hoo! You found my tree!', 'Hoo! I keep watch all night.', 'Hoo-hoo! Shh, it’s nap time.'],
    w: 22, h: 22,
    frames: (i) => {
      const pal = { L: '#2f9e44', l: '#69db7c', T: '#8b5a2b', t: '#5c3a1e', H: '#2a1838', O: '#c98a4b', o: '#8a5226', w: '#f1d3a5', n: '#fcc419', '-': '#5c3a1e', Y: '#ffe066' };
      const eyes = [['OOOOOOOO', 'O--OO--O'], ['OYYOOYYO', 'OYKOOYKO'], ['OYYOOOOO', 'OYKOO--O']][i];
      return [[1, 1, OWL_TREE, pal], [7, 11, OWL(eyes), pal, false]];
    },
  },
  'bg-sunset': {
    name: 'The ghost ship wreck',
    lines: ['A bottle! The note says: “Ahoy, treasure hunter!”', 'The note says: “Keep it up, matey!”', 'The note says: “X marks the spot!”'],
    w: 28, h: 17,
    frames: (i) => {
      const pal = { M: '#5c3a1e', F: '#f8f9fa', H: '#8b5a2b', h: '#5c3a1e', w: '#2a1838', s: '#f6e0a3', S: '#e9c46a', G: '#69db7c', P: '#fff3d6', c: '#a0612f' };
      const layers = [[1, 1, SHIP, pal], [1, 14, SAND, pal]];
      if (i) layers.push([22, i === 1 ? 9 : 8, ['.c.', '.G.', 'GGG', 'GPG', 'GGG'], pal]);
      return layers;
    },
  },
  'bg-ocean': {
    name: 'The Kraken’s ship',
    lines: ['An octopus! It squirts ink and giggles.', 'Blub blub! This ship is my house.', 'Boo! Got you with my ink!'],
    w: 28, h: 20,
    frames: (i) => {
      const pal = { M: '#495057', F: '#96f2d7', H: '#5c4d3a', h: '#3d3326', w: '#1a1028', s: '#e9c46a', S: '#c9a24a', P: '#b197fc', W: '#ffffff', i: '#343a40' };
      const octo = ['..PPPP..', '.PPPPPP.', 'PWKPPWKP', 'PPPPPPPP', '.PPPPPP.', 'P.P.P.P.', '.P.P.P.P'];
      const layers = [[13, i ? 3 : 8, octo, pal], [1, 4, SHIP, pal], [1, 17, SAND, pal]];
      if (i === 2) layers.push([22, 2, ['.ii.', 'iiii', 'iiii', '.ii.'], pal], [5, 3, ['.ii', 'iii', '.i.'], pal]);
      return layers;
    },
  },
  'bg-space': {
    name: 'The moon worm’s cave',
    lines: ['A sleepy moon puff! It yawns hello.', 'Moon puff says: boop!', 'Moon puff waves. Bye!'],
    w: 26, h: 16,
    frames: (i) => {
      const pal = { R: '#ced4da', r: '#868e96', D: '#1a1028', C: '#e5dbff', W: '#ffffff', p: '#f783ac', z: '#a5d8ff', '-': '#868e96' };
      const layers = [[1, 4, MOUND, pal]];
      if (!i) layers.push([10, 11, ['--..--'], pal, false], [19, 1, ['zzz', '.z.', 'zzz'], pal, false]);
      else layers.push([8, i === 1 ? 8 : 7, MOONY, pal]);
      return layers;
    },
  },
  'bg-castle': {
    name: 'The Dragon King’s door',
    lines: ['A baby dragon guarding gold! It sneezes a spark.', 'Rawr! (That’s dragon for hi.)', 'The baby dragon counts its coins.'],
    w: 26, h: 20,
    frames: (i) => {
      const pal = { S: '#adb5bd', s: '#868e96', D: '#8b5a2b', d: '#5c3a1e', r: '#fcc419', x: '#1a1028', g: '#fcc419', G: '#ffe066', L: '#69db7c', l: '#2f9e44', e: '#ffffff', f: '#ff922b' };
      const door = i
        ? ['.xxxxxxxx.', 'xxxxxxxxxx', 'xxxxxxxxxx', 'xxxxxxxxxx', 'xxxxxxxxxx', 'xxxxxxxxxx', 'xxxxxxxxxx', 'xxxxxxxxxx', 'xGgGxxgGgx', 'GgGgGgGgGg', 'gGgGgGgGgG']
        : ['.DDDDDDDD.', 'DDdDDDdDDD', 'DDdDDDdDDD', 'DDdDDDdDDD', 'DDdDDDdDDD', 'DDdDDDdDrD', 'DDdDDDdDrD', 'DDdDDDdDDD', 'DDdDDDdDDD', 'DDdDDDdDDD', 'DDdDDDdDDD'];
      const layers = [[1, 1, brick(24, 18, 'S', 's'), pal], [8, 8, door, pal, false]];
      if (i) {
        layers.push([10, i === 1 ? 10 : 9, ['.L....L.', 'LLLLLLLL', 'LeKLLeKL', 'LLLLLLLL', '.LllllL.'], pal]);
        if (i === 2) layers.push([18, 11, ['ff', '.f'], pal, false]);
      }
      return layers;
    },
  },
  'bg-volcano': {
    name: 'The fire stone face',
    lines: ['The stone face opens its eyes. RUMBLE!', 'It says: “WHO… IS… TICKLING… ME?”', 'The stone face winks at you.'],
    w: 20, h: 20,
    frames: (i) => {
      const pal = { S: '#868e96', s: '#495057', B: '#495057', e: i ? '#ff6b6b' : '#495057', E: i ? '#ffe066' : '#495057', n: '#6c757d', M: '#343a40', m: '#1a1028', g: '#40c057' };
      const eyes = i === 2 ? 'EeeSSSSSSssS' : i ? 'EeeSSSSSSEeeS'.slice(0, 12) : 'SeeSSSSSSeeS';
      const mouth = i === 2 ? ['..SSSmmmmmmSss..', '..SSSSmmmmSSss..'] : ['..SSSMMMMMMMSss..'.slice(0, 18)];
      const rows = HEAD(eyes, mouth).map((r) => r.padEnd(18, '.').slice(0, 18));
      return [[1 + (i === 2 ? 1 : 0), 1, rows, pal]];
    },
  },
  'bg-rainbow': {
    name: 'The pot of gold',
    lines: ['A baby unicorn! It neighs a little rainbow.', 'The baby unicorn nuzzles the gold.', 'Neigh! Want to race?'],
    w: 30, h: 15,
    frames: (i) => {
      const pal = { G: '#fcc419', g: '#f08c00', W: '#ffffff', B: '#343a40', b: '#868e96', y: '#ffe066', p: '#f783ac', M: '#f783ac', N: '#74c0fc', h: '#b197fc', s: '#ffffff' };
      const layers = [[1, 4, POT, pal]];
      if (i) layers.push([17, i === 1 ? 4 : 3, FOAL, pal]);
      if (i === 2) layers.push([16, 1, ['s.s', '.s.', 's.s'], pal, false]);
      return layers;
    },
  },
  'bg-rainforest': {
    name: 'The rain drum',
    lines: ['BOOM-boom! The monkeys want to dance!', 'The sloth waves… very… slowly.', 'Drip drop! Here comes the rain!'],
    w: 56, h: 48,
    frames: () => [],
  },
  'bg-fjord': {
    name: 'The old lighthouse',
    lines: ['The lighthouse lamp wakes up. Blink, blink!', 'Look up! The northern lights are dancing.', 'Splash! The orcas jump to say hi.'],
    w: 16, h: 19,
    // a little lighthouse on its rock: dark, lit, and lit with its beams out
    frames: (i) => {
      const pal = { r: '#c63e48', R: '#9c2a38', w: '#f0f2f8', W: '#c8ccdc', k: '#30344a', g: i ? '#ffd24a' : '#4a6078', G: i ? '#fffbe0' : '#7896ac', d: '#6e1826', s: '#746e7a', S: '#585462', b: '#fff0aa' };
      const beam = i === 2 ? 'bbbb' : '....';
      return [[0, 0, [
        '.......r........',
        '......rrR.......',
        '.....rrrRR......',
        `${beam}.kGgk.${beam}.`,
        `${beam}.kGgk.${beam}.`,
        '....kkkkkkk.....',
        '.....wwwWW......',
        '.....wwwWW......',
        '.....rrrRR......',
        '.....rrrRR......',
        '....wwwwWWW.....',
        '....wwwwWWW.....',
        '....rrrrRRR.....',
        '....rrrrRRR.....',
        '....wwwdWWW.....',
        '...wwwwdWWWW....',
        '..sssssssSSSS...',
        '.sssssssssSSSSS.',
        'sssssssssSSSSSSS',
      ], pal]];
    },
  },
  'bg-keys': {
    name: 'The giant bobber',
    lines: ['Something BIG took a nibble!', 'Down goes the cat... and up goes the cat!', 'Is it a buoy, or a giant\'s fishing bobber?'],
    w: 16, h: 20,
    // the striped buoy in its pool: still, then tugged half under
    frames: (i) => {
      const pal = { r: '#cc3e44', R: '#ff8a6a', k: '#2c2640', K: '#5c5678', y: '#f0bc3c', Y: '#ffe68a', n: '#241830', q: '#2290c2', Q: '#aceeda', s: '#ecdcc2', S: '#c2a8a0', o: '#e08a3c', e: '#ffffff' };
      const buoy = ['....rrrr....', '...rRrrrr...', '..kKkkkkkk..', '.kKkkkkkkkk.', '.kKkkkkkkkk.', '.rRrrrrrrrr.', '.yYynynynyy.', '.yYyynynyyy.', '.yYyyyyyyyy.', '.rRrrrrrrrr.', '.rRrrrrrrrr.'];
      const cat = i ? ['.o..o.', '.oeeo.', '.oneo.'] : ['......', '.o.ooo', '.ooooo'];
      const down = i === 1 ? 4 : i === 2 ? -1 : 0;
      return [[5, 1 + down, cat, pal], [2, 4 + down, buoy.slice(0, 11 - Math.max(0, down)), pal], [0, 14, ['.s............s.', 'sSqQqqqqqqQqqqSs', 'sSqqqQQqqqqqqqSs', '.sSSssSSssSSssS.'], pal]];
    },
  },
  'bg-pirate': {
    name: 'The kraken bell',
    lines: ['Dong! Something under the sea woke up!', 'Three stone arms hold it. Who made them?', 'Ring it, and hold on to your hat!'],
    w: 20, h: 20,
    // the ship's bell between its stone arms: still, then swinging
    frames: (i) => {
      const pal = { k: '#241830', a: '#7c7a92', A: '#aeb0c0', e: i ? '#5cf0d0' : '#d0d0d8', b: '#d8963a', B: '#ffd878', d: '#9a5a30', w: '#f0e8dc', s: '#f2d5a2', S: '#cfa27e', y: '#fff0a0' };
      const arms = ['....................', '....kkkkk..kkkkk....', '...kAAaaakkaaaaak...', '..kAaekkakkakkeaak..', '.kAaek.kk..kk.keaak.', '.kAak..........kaak.', 'kAaek..........keaak', 'kAak............kaak', 'kAek............keak', 'kAak............kaak', 'kAek............keak', 'kAak............kaak', 'kAaek..........keaak', '.kAak..........kaak.', '.kAaek........keaak.', '..kAak........kaak..', '..kAaak......kaaak..', 'ssskaakssssssskaakss', 'SsssSSssssSsssSSsssS', '.SSSssSSSSSSSSssSSS.'];
      const bell = ['...kk...', '..kBbk..', '.kBbbdk.', '.kBbbdk.', '.kddddk.', '.kBbbdk.', '.kBbbdk.', 'kBbbwbdk', 'kkkkkkkk', '...dk...'];
      const x = i === 1 ? 5 : i === 2 ? 7 : 6; const out = [[0, 0, arms, pal], [x, 4, bell, pal]];
      if (i) out.push([i === 1 ? 14 : 4, 8, ['y', '.', 'y'], pal], [9, 0, ['yy'], pal]);
      return out;
    },
  },
  'bg-west': {
    name: 'The red rock arch',
    lines: ['A coyote pops up and howls: AWOOO!', 'The sun sets right through the arch!', 'The lizard does push-ups. Can you?'],
    w: 22, h: 18,
    // a little red arch on its slickrock: still, then with the sunset in it and the coyote on top
    frames: (i) => {
      const pal = { R: '#c4644a', S: '#da8456', s: '#82343a', c: '#eca870', L: '#e4a87c', l: '#b86c58', o: '#e0607a', O: '#f88a5a', Y: '#ffd060', P: '#7a3c8c', h: '#b08a62', n: '#1a1010' };
      const sky = i ? ['PPPPP', 'ooooo', 'oOYOo', 'OYYYO', 'OOYOO', 'OOOOO'] : Array(6).fill('.....');
      const layers = [[0, 4, [
        '....cccccc......',
        '..ccRRRRRRcc....',
        '.SRRRRRRRRRRs...',
        '.SRRR...RRRRs...',
        `.SRR${sky[0]}RRs....`,
        `.SRR${sky[1]}RRs....`,
        `.SRR${sky[2]}.Rs....`,
        `.SRR${sky[3]}.Rs....`,
        `.SRR${sky[4]}.s.....`,
        `.SRR${sky[5]}.Rs....`,
        'SSRRR.....RRs...',
        'LLLLLLLLLLLLLLL.',
        '.lllllllllllll..',
      ], pal]];
      // the coyote pops up on top and howls
      if (i) layers.push([4, i === 1 ? 1 : 0, ['...n', 'd.hh', '.hhh', '.h.h'], pal]);
      if (i === 2) layers.push([10, 0, ['W.W', '.W.'], { W: '#fffbe6' }, false]);
      return layers;
    },
  },
  'bg-zion': {
    name: 'The Stone Giant',
    lines: ['Mmmmm... five more centuries...', 'WHO tickled my nose? Oh. Hello, small one.', 'I lay down for a nap. Then trees grew on me.', 'Tell the goblins to stop giggling.'],
    w: 26, h: 19,
    // the stone dinosaur: asleep, then with its long neck up
    frames: (i) => {
      const pal = { c: '#f4cdb4', R: '#d88a68', r: '#b45c48', d: '#7a3038', g: '#5c9a48', G: '#8cc05c', Y: '#ffd23a', K: '#2a1420', Z: '#fffaea' };
      const body = ['......gG...gG.....', '....cgGGgcgGGc....', '..ccRRRRRRRRRRcc..', '.cRRRRRRRRRRRRRRr.', 'cRRcccRRRRccRRRRr.', 'cRRRRRrRRRRRRrRRrr', 'RRrRRRrRRRRRRrRRrr', 'RRRrrrRRRRRRRRrrrr', 'cRRRRRRRRRRrRRrrrd', '.rrrrrrrrrr.ddddd.'];
      if (!i) return [[1, 8, body, pal], [16, 12, ['...cc..', '..cRRr.', '.cRRRr.', 'cKKRRr.', 'RRRRr..', '.rrr...'], pal], [18, 4, ['ZZZ', '..Z', '.Z.', 'ZZZ'], pal, false]];
      const up = i === 1 ? 1 : 0;
      return [[1, 8, body, pal], [14, up, ['..cccc..', 'cRRYKRc.', 'RRRRRRR.', '.rr.cRRr', '....cRRr', '....cRRr', '...cRRRr', '...cRRr.', '..cRRRr.', '..cRRr..', '.cRRRr..'], pal]];
    },
  },
  'bg-galaxy': {
    name: 'The star whale',
    lines: ['A space whale! It spouts stars. WHOOSH!', 'The whale sings a long, low song.', 'The whale winks. Splash!'],
    w: 32, h: 18,
    frames: (i) => {
      const pal = { B: '#5c7cfa', s: '#fff3bf', w: '#d0bfff', m: '#3b5bdb', T: '#4c6ef5', E: '#1a1028', y: '#ffe066', '-': '#364fc7' };
      const layers = [[1, 7, WHALE(i ? 'E' : '-'), pal]];
      if (i) layers.push([5, i === 1 ? 3 : 1, SPOUT(i === 1 ? 1 : 3), pal, false]);
      return layers;
    },
  },
};

/** The hidden spot's SVG: three frames stacked, CSS shows one at a time (the village's landmark draws one frame). */
export function secretSvg(themeId, scale = 4, { smooth = 1 } = {}) {
  const s = SECRETS[themeId];
  if (!s) return '';
  // the big landmark if there is one (landmarks.js), else the small spot above
  const art = LANDMARKS[themeId] || s;
  const w = art.w + 2;
  const h = art.h + 2;
  const frames = [0, 1, 2].map((i) => {
    let p = new Pix(w, h);
    for (const [x, y, rows, pal, outline = true] of art.frames(i)) p.put(x + 1, y + 1, rows, pal, outline);
    // smooth > 1: drawn bigger with fine pixels (the village), not blown up
    if (smooth > 1) p = p.smooth(smooth);
    return `<g class="f${i}">${p.rects()}</g>`;
  }).join('');
  return svgOf(w * smooth, h * smooth, scale, 'secret-svg', frames);
}

/** A landmark's size in art pixels (with its outline), for laying it out. */
export function secretSize(themeId) {
  const art = LANDMARKS[themeId] || SECRETS[themeId];
  return art ? { w: art.w + 2, h: art.h + 2 } : null;
}
