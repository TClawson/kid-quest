// Pictures of the games' props (third art review, step 4): the balls and pucks the visitor games
// play with, and the tag power-ups. Painted like the repainted fields and the new buddies:
// three or four hue-shifted tones lit from the upper left, one clear light, and an edge in a deep
// shade of each part's own color. These things are small and they fly over a busy ground, so
// the edge stays firmly dark (the buddies' outline is about as dark): soft colored outlines made
// small moving things blur on film.
//
// The buddies' own gear (avatar.js GEAR_ART and ballCells) stays as drawn; these are the games'
// own pictures of the same balls, in the same colors. Everything here is plain data (rows of
// colors, null = see-through), built once; the games turn it into canvases once per game.

import { hexRgb, lostCanvas, mix } from './pixelkit.js';
import { paintChest } from './deckroll.js';

const INK = '#1b1430';
const lum = (hex) => { const [r, g, b] = hexRgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };

/** A deep shade of a color for an edge: mixed toward ink until it is no lighter than `cap` (0-1). */
export function deepOf(hex, cap = 0.17) {
  let t = 0.45; let c = mix(hex, INK, t);
  while (lum(c) > cap && t < 1) { t = Math.min(1, t + 0.05); c = mix(hex, INK, t); }
  return c;
}

/**
 * A letter grid painted with an edge round it: pal maps a letter to a color ('.' is see-through).
 * Each edge pixel takes a deep shade of the part it sits against, a little lighter on the lit top
 * and left than on the bottom and right; `edge` gives one color for the whole edge instead.
 * Returns rows of colors (null = see-through), two wider and two taller than the grid.
 */
export function edged(rows, pal, edge = null) {
  const w = Math.max(...rows.map((r) => r.length)) + 2; const h = rows.length + 2;
  const at = (x, y) => { const ch = rows[y - 1]?.[x - 1]; return ch && ch !== '.' ? pal[ch] || null : null; };
  const out = [];
  for (let y = 0; y < h; y += 1) {
    const row = [];
    for (let x = 0; x < w; x += 1) {
      const c = at(x, y);
      if (c) { row.push(c); continue; }
      const below = at(x, y + 1); const right = at(x + 1, y); const n = below || right || at(x, y - 1) || at(x - 1, y);
      if (!n) { row.push(null); continue; }
      const lit = Boolean(below || right);
      row.push(edge ? (Array.isArray(edge) ? edge[lit ? 0 : 1] : edge) : deepOf(n, lit ? 0.17 : 0.12));
    }
    out.push(row);
  }
  return out;
}

// ---------- balls and pucks ----------
// Keepy-uppy balls are 7 x 7 with their edge (the soccer ball's patches and colors as the buddy's
// own ball: plain, blue and gold); the beach ball and the lava rock were 6 x 6 and now match.
// Pucks are 5 x 4: a top face with its light over a dark side (they were 3 x 2 specks).
const SOCCER = ['.HDW.', 'HDDDW', 'DWDWD', 'WWWws', '.wDs.'];
const BALL_ART = {
  soccer1: [SOCCER, { H: '#ffffff', W: '#efebe2', w: '#c2c3da', s: '#9a9cc0', D: '#2c2a3e' }],
  soccer2: [SOCCER, { H: '#ffffff', W: '#efebe2', w: '#c2c3da', s: '#9a9cc0', D: '#1c6ed4' }],
  soccer3: [SOCCER, { H: '#fff8d2', W: '#ffd84a', w: '#eea52c', s: '#cf741e', D: '#e2520e' }],
  // Sunset Beach: a striped beach ball, its gores meeting at a white band, lit at the top
  beach: [['.RHB.', 'RRHBB', 'RRWBb', 'YYWGg', '.YwG.'], { H: '#ffffff', W: '#f3ede4', w: '#cfc5d9', R: '#f0453f', B: '#3d8ee6', b: '#2b62b8', Y: '#ffd23a', G: '#4cc46a', g: '#2f9a52' }],
  // Volcano Island: a lump of lava, a dark rock rind round a glowing core (orange, a yellow
  // heart and a pale hot spot toward the light), its cracks breaking out through the rind
  lava: [['.hOc.', 'hWYOd', 'OYYOO', 'cOOOd', '.dOd.'], { h: '#9a5536', c: '#5e2e1c', d: '#3c1d18', O: '#ff6b1a', Y: '#ffd43b', W: '#fff3bf' }],
  // hockey: a black rubber puck, its top face catching the light
  puck: [['hHT', 'SSS'], { h: '#dcd9ef', H: '#9d9ab8', T: '#5c5a78', S: '#2e2a3e' }],
  // Under the Sea: a sand dollar, cream on top and sandy round its rim
  sanddollar: [['hWw', 'bbb'], { h: '#ffffff', W: '#f6e6bf', w: '#e2c99a', b: '#c49a64' }],
  // Buccaneer Bay: a ship's biscuit, baked hard and pricked with holes; and an iron cannonball
  biscuit: [['hWdWw', 'WdWwb', 'bbbbb'], { h: '#fff6d8', W: '#f2d28e', w: '#dca85c', d: '#8a5630', b: '#a86c34' }],
  cannonball: [['.iiI.', 'iHhid', 'ihidd', 'iiddD', '.dDD.'], { H: '#ffffff', h: '#c4c2d4', i: '#7e7c94', I: '#54526c', d: '#403e58', D: '#2c2a42' }],
  // Volcano Island: a glowing ember, white-hot where the light catches it
  ember: [['YOo', 'rrr'], { Y: '#fff3a0', O: '#ffb030', o: '#ff7a1a', r: '#d8401a' }],
};
/** Cells with a one-pixel rim of `col` round them (a dark puck on a dark rink, like the finds on dark hills). */
export function rimmed(cells, col) {
  const h = cells.length; const w = cells[0].length;
  const on = (x, y) => Boolean(cells[y]?.[x]);
  return Array.from({ length: h + 2 }, (_, y) => Array.from({ length: w + 2 }, (_, x) => {
    if (on(x - 1, y - 1)) return cells[y - 1][x - 1];
    return on(x - 2, y - 1) || on(x, y - 1) || on(x - 1, y - 2) || on(x - 1, y) ? col : null;
  }));
}
const ballKept = new Map();
/**
 * A game ball's cells: 'soccer1'-'soccer3' (the tier), 'beach', 'lava', 'cannonball', 'puck', 'sanddollar',
 * 'biscuit' or 'ember'. Rows of colors, null where see-through (cellsCanvas in play.js makes the picture).
 */
export function propBallCells(id) {
  if (!BALL_ART[id]) return null;
  if (!ballKept.has(id)) ballKept.set(id, edged(...BALL_ART[id]));
  return ballKept.get(id).map((r) => r.slice());
}

// ---------- the football ----------
// Footballs point along their flight, so the game used to turn the picture itself, which broke
// its pixels apart. Now four headings are drawn on whole pixels (pointing right, down-right, down
// and down-left; a ball turned half round looks the same), lit from the upper left whichever way
// the ball points: the leather, a stripe at each tip and the laces along the top (l).
const FOOTBALL_ROWS = [
  [['.HLLB.', 'WBllBW', '.BSSS.'], 4, 2.5],
  [['.WL...', 'WHLB..', '.LlBB.', '..BlBS', '...BSW', '....W.'], 4, 4],
  [['.W.', 'HLB', 'LlB', 'BlS', 'BSS', '.W.'], 2.5, 4],
  [['...LW.', '..HLBW', '.LBlB.', 'LBlBS.', 'WBSS..', '.W....'], 4, 4],
];
const FOOTBALL_PALS = [
  { H: '#f2c890', L: '#d99a64', B: '#a65a32', S: '#6e3528', W: '#f6f1e6', l: '#ffffff' },
  { H: '#d08a62', L: '#a8543a', B: '#7a2e1c', S: '#4c1c1c', W: '#ffd43b', l: '#ffffff' },
  { H: '#fff6c8', L: '#ffe27a', B: '#f6b81a', S: '#c27414', W: '#ffffff', l: '#e03131' },
];
const footKept = new Map();
/**
 * The football at each of four headings (0 = pointing right, then every 45 degrees clockwise),
 * with and without its laces showing (a spiral turns them away and back): frames[laces ? 0 : 1][k],
 * each { cells, mx, my } where (mx, my) is the ball's middle in the picture. The leather's edge is
 * a deep brown of the leather whatever touches it.
 */
export function footballFrames(tier = 1) {
  const t = Math.max(1, Math.min(3, tier));
  if (!footKept.has(t)) {
    const pal = FOOTBALL_PALS[t - 1];
    const edge = [deepOf(pal.B, 0.17), deepOf(pal.B, 0.12)];
    footKept.set(t, [true, false].map((laces) => FOOTBALL_ROWS.map(([rows, mx, my]) => ({
      cells: edged(laces ? rows : rows.map((r) => r.replace(/l/g, 'B')), pal, edge), mx, my,
    }))));
  }
  return footKept.get(t);
}
/** Which of the four football headings is nearest to angle a (radians). */
export const footHeading = (a) => ((Math.round(a / (Math.PI / 4)) % 4) + 4) % 4;

// ---------- tag power-ups ----------
// A speed mushroom, a snowflake and a hiding bush, each with a firm edge so it shows on any map's
// ground (the snowflake used to vanish on the fjord's snow, the bush on the village grass).
// The mushroom's cap sits over a narrow stem with its spots as the light; the snowflake is drawn
// with its edge already in (each arm edged on its own, the notches between them left open, so it
// keeps its spikes instead of turning into a round badge). All three are 9 or 10 pixels across.
const POWER_ART = {
  mushroom: [['..rRR..', '.rWWRR.', 'rRWWRWd', 'RRRRRRd', '.uSSSu.', '..SSs..', '..SSs..'],
    { r: '#ff6e5e', R: '#e8333a', d: '#b02033', W: '#fff6ea', u: '#6e1a2e', S: '#fff1dc', s: '#d9bea6' }],
  bush: [['..LLG...', '.LHLGGG.', 'LLGGGRGD', 'GGGRGGDD', '.GGGDGD.', '..DDDD..'],
    { H: '#c8f08c', L: '#6fcf5a', G: '#2f9e44', D: '#1d6b3c', R: '#ff4d6d' }],
};
const SNOW = [['....N....', '.N.NWN.N.', '.NWNBNWN.', '..NBWBN..', 'NWBWWWBWN', '..NBWBN..', '.NWNBNWN.', '.N.NWN.N.', '....N....'],
  { N: '#1f4f96', B: '#7cc4ff', W: '#ffffff' }];
const powerKept = new Map();
/** A power-up's cells (rows of colors, null = see-through): 'mushroom', 'snow' or 'bush'. */
export function powerCells(kind) {
  if (kind !== 'snow' && !POWER_ART[kind]) return null;
  if (!powerKept.has(kind)) {
    const [rows, pal] = SNOW;
    const flake = () => rows.map((r) => [...r].map((ch) => (ch === '.' ? null : pal[ch])));
    powerKept.set(kind, kind === 'snow' ? flake() : edged(...POWER_ART[kind]));
  }
  return powerKept.get(kind);
}

// ---------- what stands on the field ----------
// Nets, cones and the goal post stand still, so they are painted in the field's fine pixels
// (Z of them to a game pixel), with a soft shadow on the ground toward the lower right. Their
// places and sizes for play are the games' own; only how they look is here.

const SHADOW = 'rgba(27,20,48,0.22)';

/**
 * A hockey net on the rink picture x (fine pixels): its mouth on the goal line gx (game px),
 * reaching 6 game px back (dir -1: to the left, 1: to the right) and `mouth` game px above and
 * below cy, as before. Red tube frame, round posts at the mouth, white mesh with the ice showing
 * through. kind: 'clam', Under the Sea's goal, a big clam shell open toward the rink, a pearl inside;
 * 'chest', Buccaneer Bay's, an open treasure chest.
 */
export function paintNet(x, Z, gx, dir, cy, mouth, kind = '') {
  const D = 6 * Z; const H = (2 * mouth + 1) * Z; const top = (cy - mouth) * Z;
  const mouthX = dir < 0 ? gx * Z - 1 : (gx + 1) * Z; // the fine column just inside the mouth
  const px = (k, j, col) => { x.fillStyle = col; x.fillRect(mouthX + dir * k, top + j, 1, 1); };
  const R = 4; // the back corners' roundness, fine px
  // how far a spot (k back from the mouth, j down from the top) is inside the net's outline
  const inner = (k, j) => {
    if (k < 0 || k >= D || j < 0 || j >= H) return -1;
    let d = Math.min(j, H - 1 - j, D - 1 - k);
    const cj = j < R ? R - 0.5 : j > H - 1 - R ? H - 0.5 - R : null; const ck = D - 0.5 - R;
    if (cj !== null && k + 0.5 > ck) d = Math.min(d, Math.floor(R - Math.hypot(k + 0.5 - ck, j + 0.5 - cj)));
    return d;
  };
  // the shadow it casts on the ice
  x.fillStyle = SHADOW;
  for (let j = 0; j < H; j += 1) for (let k = 0; k < D; k += 1) if (inner(k, j) >= 0 && inner(k - dir * 2, j - 2) < 0) x.fillRect(mouthX + dir * k, top + j, 1, 1);
  for (let j = H; j < H + 2; j += 1) for (let k = 0; k < D; k += 1) if (inner(k - dir * 2, j - 2) >= 0) x.fillRect(mouthX + dir * k, top + j, 1, 1);
  if (kind === 'clam') return paintClam(px, D, H, inner, dir);
  if (kind === 'chest') return paintChest(px, D, H, inner);
  const RED = ['#ff8a8a', '#e8323c', '#a8182c']; const EDGE = '#4a0c1c';
  for (let j = 0; j < H; j += 1) {
    for (let k = 0; k < D; k += 1) {
      const d = inner(k, j);
      if (d < 0) continue;
      if (d === 0) { px(k, j, EDGE); continue; }
      if (d <= 2) {
        // the frame, a red tube: lit along its top, and on its left
        const side = d === Math.min(j, H - 1 - j) ? (j < H / 2 ? 'top' : 'bottom') : 'back';
        const litPart = side === 'back' ? (dir < 0 ? d === 1 : d === 2) : side === 'top' ? d === 1 : d === 2;
        px(k, j, litPart ? RED[0] : RED[1]);
        if (side === 'bottom' && d === 1) px(k, j, RED[2]);
        continue;
      }
      // the mesh: white cord in a checker of whole game pixels, the ice showing through, darker
      // toward the back. (Cord one fine pixel thin shimmered on a phone, where a fine pixel is
      // 1.5 screen pixels and the view slides by fine pixels; a game pixel is a whole 3.)
      const deep = k / D;
      if ((Math.floor(k / Z) + Math.floor(j / Z)) % 2 === 0) px(k, j, deep > 0.6 ? '#d6dcec' : '#ffffff');
      else { x.fillStyle = `rgba(60,64,110,${(0.12 + deep * 0.16).toFixed(2)})`; x.fillRect(mouthX + dir * k, top + j, 1, 1); }
    }
  }
  // the posts at the mouth: round red caps, a glint on each
  for (const j0 of [0, H - 4]) {
    const cap = ['.ee.', 'eLRe', 'eRSe', '.ee.'];
    cap.forEach((row, j) => [...row].forEach((ch, i) => {
      if (ch === '.') return;
      const k = dir < 0 ? i : 3 - i;
      px(k, j0 + j, { e: EDGE, L: '#ffd0d0', R: RED[1], S: RED[2] }[ch]);
    }));
  }
}

/** Under the Sea's goal: a ribbed clam shell, its hinge at the back, open toward the rink. */
function paintClam(px, D, H, inner, dir) {
  const hk = D - 1; const hj = (H - 1) / 2; // the hinge
  for (let j = 0; j < H; j += 1) {
    for (let k = 0; k < D; k += 1) {
      const d = inner(k, j);
      if (d < 0) continue;
      if (d === 0) { px(k, j, '#5e1030'); continue; }
      // ribs fan out from the hinge; light from the top, the lower ribs in shade
      const a = Math.atan2(j - hj, (hk - k) + 2);
      const rib = Math.floor((a + Math.PI) * 9 / Math.PI) % 2;
      const low = (j - hj) / H;
      let col = rib ? '#f783ac' : '#ffc2d6';
      if (low > 0.15) col = rib ? '#d6336c' : '#f783ac';
      if (d === 1 && k > 1) col = '#a61e4d'; // the shell's lip
      if (k < 3) col = '#ffe3ec'; // the open lip, pale inside
      px(k, j, col);
    }
  }
  // the pearl, as before, glinting
  const pk = 3 * 2 + (dir < 0 ? 1 : 0); const pj = Math.round(hj) - 1;
  [['.Ww.', 'WHWw', 'wWwg', '.wg.']].forEach((rows) => rows.forEach((row, j) => [...row].forEach((ch, i) => {
    if (ch !== '.') px(pk - 1 + i, pj + j, { W: '#fff8f0', H: '#ffffff', w: '#e7dcee', g: '#b8a8c8' }[ch]);
  })));
}

/**
 * A route cone (football) as a picture in fine pixels, 14 x 13: an orange cone with a white band
 * on its square foot, its shadow to the lower right. Its foot's middle is at (7, 11).
 */
export function conePic() {
  const W = 14; const H = 13;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const P = (col, i, j, w = 1, h = 1) => { x.fillStyle = col; x.fillRect(i, j, w, h); };
  const EDGE = '#5a1a0a';
  // the shadow, then the foot: a flat square plate
  P(SHADOW, 3, 11, 10, 2); P(SHADOW, 12, 9, 2, 3);
  P(EDGE, 1, 9, 12, 3); P('#c2410c', 2, 10, 10, 1); P('#f76707', 2, 9, 10, 1); P('#ff922b', 2, 9, 4, 1);
  // the body: narrow at the tip, wide at the foot, lit from the left
  for (let r = 0; r < 9; r += 1) {
    const half = 1 + Math.floor(r * 0.45); const L = 7 - half; const R = 7 + half - 1;
    P(EDGE, L - 1, r, R - L + 3, 1);
    for (let i = L; i <= R; i += 1) {
      const t = (i - L) / Math.max(1, R - L);
      let col = t < 0.3 ? '#ffa94d' : t < 0.75 ? '#fd7e14' : '#d9480f';
      if (r === 4 || r === 5) col = t < 0.3 ? '#ffffff' : t < 0.75 ? '#f1f3f5' : '#c5c8d8'; // the white band
      P(col, i, r, 1, 1);
    }
  }
  P(EDGE, 6, 0, 2, 1); P('#ffd8a8', 6, 1, 1, 1); // the tip, catching the light
  return c;
}

/**
 * The football goal post, seen from above as before: a yellow crossbar 25 game px long at game
 * column barX..barX + 1, its uprights' round tops at each end, a stub post toward the end line.
 * Painted in fine pixels on the field picture x, with its shadow on the end zone.
 */
export function paintGoalPost(x, Z, barX, gy) {
  const X0 = barX * Z; const Y0 = (gy - 12) * Z; const Hb = 25 * Z; const Wb = 2 * Z;
  const EDGE = deepOf('#e67700', 0.16);
  const P = (col, i, j, w = 1, h = 1) => { x.fillStyle = col; x.fillRect(i, j, w, h); };
  // the shadow
  P(SHADOW, X0 + 3, Y0 + 3, Wb, Hb); P(SHADOW, X0 + Wb + 3, gy * Z - Z + 3, 3 * Z, Z * 2);
  // the stub post to the end line, a tube lit on top
  P(EDGE, X0 + Wb, gy * Z - Z - 1, 3 * Z + 1, 2 * Z + 2);
  P('#fff3a8', X0 + Wb, gy * Z - Z, 3 * Z, 1); P('#ffd43b', X0 + Wb, gy * Z - Z + 1, 3 * Z, 2 * Z - 2); P('#d98a0e', X0 + Wb, gy * Z + Z - 1, 3 * Z, 1);
  // the crossbar, a tube lit on its left
  P(EDGE, X0 - 1, Y0 - 1, Wb + 2, Hb + 2);
  const cols = ['#fff3a8', '#ffd43b', '#f5b014', '#d98a0e'];
  for (let i = 0; i < Wb; i += 1) P(cols[Math.min(3, Math.floor((i * 4) / Wb))], X0 + i, Y0, 1, Hb);
  // the uprights' tops at both ends: round caps
  for (const cy of [Y0 - 2, Y0 + Hb - 3]) {
    ['.eeeeee.', 'eLWYYYOe', 'eWYYYOOe', 'eYYYOOOe', '.eeeeee.'].forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') P({ e: EDGE, L: '#ffffff', W: '#fff3a8', Y: '#ffd43b', O: '#e67700' }[ch], X0 - 2 + i, cy + j); }));
  }
}

// ---------- puddles on the ground ----------
// Mud, ice, ponds and moon craters lie flat on the field, so they are painted in its fine pixels:
// an edge in a deep shade of their own color, the bank's shadow inside along the top and left
// and its lit lip along the bottom and right (light from the upper left), a wet shine. Same
// places and sizes as before (each game's rx, ry); only how they look is here.
const POOLS = {
  mud: { edge: '#3e2716', shade: '#5c3d22', fill: '#7a5230', low: '#86603a', lit: '#a5734a', shine: ['#c9a27a', '#eed3ab'] },
  mudDark: { edge: '#1c1108', shade: '#2b1a0c', fill: '#4a2f18', low: '#573822', lit: '#7d5634', shine: ['#c9a27a', '#eed3ab'] },
  pond: { edge: '#1a4f93', shade: '#2679c9', fill: '#3d9be9', low: '#56aef0', lit: '#8fcbf7', shine: ['#a5d8ff', '#ffffff'] },
  ice: { edge: '#6b9fc8', shade: '#a9d4ee', fill: '#cfeefc', low: '#bde3f6', lit: '#ffffff', shine: ['#ffffff', '#ffffff'], flat: true },
  iceBlue: { edge: '#6f9fd8', shade: '#a5d8ff', fill: '#d0ebff', low: '#bcdffc', lit: '#ffffff', shine: ['#ffffff', '#ffffff'], flat: true },
  crater: { crater: true },
};
const poolKept = new Map();
/** A puddle's picture in fine pixels: kind (a key of POOLS), half sizes rx, ry in game pixels. */
export function poolPic(kind, rx, ry, Z = 2) {
  const key = `${kind}|${rx}|${ry}|${Z}`;
  const kept = poolKept.get(key);
  if (kept && !lostCanvas(kept)) return kept;
  const P = POOLS[kind];
  const W = Math.round(2 * rx * Z) + 2; const H = Math.round(2 * ry * Z) + 2;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const at = (i, j, ax, ay, dy = 0) => ((i + 0.5 - W / 2) / ax) ** 2 + ((j + 0.5 - H / 2 - dy) / ay) ** 2 <= 1;
  // how far in from the outline each fine pixel lies (0 = the edge)
  const dist = (inside) => {
    const d = new Array(W * H).fill(-1); let q = [];
    for (let j = 0; j < H; j += 1) for (let i = 0; i < W; i += 1) {
      if (!inside(i, j)) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !(i + a >= 0 && j + b >= 0 && i + a < W && j + b < H && inside(i + a, j + b)))) { d[j * W + i] = 0; q.push([i, j]); }
    }
    for (let k = 1; q.length; k += 1) {
      const nq = [];
      for (const [i, j] of q) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ii = i + a; const jj = j + b;
        if (ii < 0 || jj < 0 || ii >= W || jj >= H || d[jj * W + ii] !== -1 || !inside(ii, jj)) continue;
        d[jj * W + ii] = k; nq.push([ii, jj]);
      }
      q = nq;
    }
    return (i, j) => d[j * W + i];
  };
  const put = (col, i, j) => { x.fillStyle = col; x.fillRect(i, j, 1, 1); };
  const ax = rx * Z; const ay = ry * Z;
  const outer = dist((i, j) => at(i, j, ax, ay));
  const wall = Math.min(ax, ay) >= 9 ? 2 : 1;
  if (P.crater) {
    // a moon crater: a raised rim lit on its upper left, a bowl with its far wall in shadow
    const bowl = dist((i, j) => at(i, j, ax - Z, ay - Z, Z / 2));
    for (let j = 0; j < H; j += 1) for (let i = 0; i < W; i += 1) {
      const d = outer(i, j); if (d < 0) continue;
      const u = (i + 0.5 - W / 2) / ax; const v = (j + 0.5 - H / 2) / ay; const diag = u + v;
      const b = bowl(i, j);
      if (b < 0) put(diag < 0 ? (d === 0 ? '#c8cce4' : '#e6e9f7') : d === 0 ? '#8a8eb2' : '#b4b8d6', i, j);
      else if (b === 0) put(diag < 0 ? '#3e4170' : '#9a9ec4', i, j);
      else put(diag < -0.2 ? '#545887' : diag > 0.5 ? '#8085b0' : '#6a6e98', i, j);
    }
    poolKept.set(key, c);
    return c;
  }
  for (let j = 0; j < H; j += 1) for (let i = 0; i < W; i += 1) {
    const d = outer(i, j); if (d < 0) continue;
    const u = (i + 0.5 - W / 2) / ax; const v = (j + 0.5 - H / 2) / ay; const diag = u + v;
    let col = P.fill;
    if (d === 0) col = P.edge;
    else if (P.flat) { // a sheet of ice: lit along its top and left, a cool shade low on the right
      if (d <= 1 && diag < -0.1) col = P.lit; else if (d <= wall + 1 && diag > 0.3) col = P.low;
    } else if (d <= wall) col = diag < -0.1 ? P.shade : diag > 0.35 ? P.lit : P.fill;
    else if (v < -0.4) col = mix(P.fill, P.shade, 0.5);
    else if (v > 0.45) col = P.low;
    put(col, i, j);
  }
  // the shine: short streaks up and to the left of the middle (on ice, slanted glints)
  const sx = (f) => Math.round(W / 2 + f * ax); const sy = (f) => Math.round(H / 2 + f * ay);
  if (P.flat) {
    for (const [f0, f1, len] of [[-0.5, -0.3, 6], [-0.3, -0.1, 3], [0.3, 0.25, 3]]) {
      for (let k = 0; k < len * (Z / 2); k += 1) { const i = sx(f0) + k; const j = sy(f1) - k; if (outer(i, j) > 1) put(k === 0 ? P.shine[1] : P.shine[0], i, j); }
    }
  } else {
    for (const [f0, f1, len] of [[-0.5, -0.4, 3], [0.3, 0.2, 2]]) {
      for (let k = 0; k < len * Z; k += 1) { const i = sx(f0) + k; const j = sy(f1); if (outer(i, j) > 0) put(k < Z ? P.shine[1] : P.shine[0], i, j); }
    }
  }
  poolKept.set(key, c);
  return c;
}
/** Draws a puddle under ctx.scale(Z, Z): its middle at (cx, cy) in game pixels. */
export function drawPool(ctx, kind, cx, cy, rx, ry, Z = 2) {
  const c = poolPic(kind, rx, ry, Z);
  ctx.drawImage(c, cx - c.width / Z / 2, cy - c.height / Z / 2, c.width / Z, c.height / Z);
}
