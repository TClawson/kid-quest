// The rainforest's jaguar and toucan (maplife.js jungleLife runs them, and the jungle's secret show
// in mapshow.js), drawn by hand pixel by pixel in letter grids and put together with the village's
// toolkit (pixelkit.js): each drawing goes into a buffer and gets a soft outline in a dark shade of
// its own colors, lighter on the side the light comes from (the upper left).
// The jaguar is a big cat in every pose (standing, asleep, flicking its tail, sitting up, leaping):
// a round-eared head with a muzzle and an eye, shoulders higher than its back, four legs (the far
// pair a step darker), a long tail that curls up at the tip, and rosettes that are broken rings.
// The toucan is a small black bird with a lit edge, a cream bib and a big orange and yellow bill.
// Pictures are made once and kept on small canvases (remade if the tablet drops them).

import { Buf, lostCanvas, scale2x } from './pixelkit.js';
import { toCanvas, rim } from './castlelife.js';

// ---------- the jaguar ----------

// a b c d e f the coat, dark to light; m n o p the cream of its chin, chest, belly and paws; k the
// rosettes and the tail's rings; y K its eye; r its nose. g G h T: the big leaf it sits under in the rain.
const JAG_PAL = {
  a: '#6a3a10', b: '#94561a', c: '#bf7c22', d: '#dc9c30', e: '#efbc4c', f: '#fcd67c',
  m: '#b58c5c', n: '#d8b688', o: '#f0d8ac', p: '#fff2d8', k: '#3a2010', K: '#1a0e06', y: '#ffd43b', r: '#5a2a20',
  g: '#4f9a3c', G: '#2f7a2c', h: '#8cd86a', T: '#3d6e22',
};
const JAG_EDGE = { coat: ['#4a2a0e', '#26140a'], leaf: ['#1e4a1a', '#123212'] };
const jagTag = (ch) => ('ghGT'.includes(ch) ? 'leaf' : ch === 'y' || ch === 'K' ? 'eye' : 'coat');

// Every pose faces right, its paws (or its belly) on the bottom row.
const JAG = {
  // 32 x 16: standing, its tail up (it gets up to shake itself dry after the rain): a hind pair and a
  // front pair of legs with the belly clear between them, the far leg of each pair darker and a step ahead
  stand: [
    '.cc....................cd..c....',
    'k..k..................bkdd.dc...',
    'c....................cdkeeeffe..',
    '.k.............deeeffdeeeeyKeee.',
    '..c..ckeeeekkeeeeedddcddeeeeeffr',
    '...cckddkdkddkddkdkddcddddddnoo.',
    '....cdkkdddkdkdkddkddbcdddnoom..',
    '....ccddkkddkkddkkddcbcnooo.....',
    '....bcckcckckcckccccdnn.........',
    '....bbckccnoooooonccccn.........',
    '....cddc.ab.....cddc.ab.........',
    '....ckc..ab......dc..ab.........',
    '....cd...ab......dc..ab.........',
    '....cd...ab......dc..ab.........',
    '.....cd..ab......dc..ab.........',
    '.....noo.mmn.....noo.mmn........',
  ],
  // 35 x 10: asleep in its spot, its chin on its paws, the hind leg folded under it, the tail on the ground
  sleep: [
    '..........................cd..c....',
    '...........deeeeeeeef....bkdd.dc...',
    '........ckkeeeeeeekkeeedcdeeeeffe..',
    '.......cdkddkddddkddkddcdeeeekkeee.',
    '.......cddkkdbddddkdkdddcddeeeeeffr',
    '......ccdddddkbkddddkkdccddddddnoo.',
    '.....c.bcccckbbkccckcckbbcdddnoom..',
    'k...c..bcckddkkcccckckbcdddddnoooo.',
    'k..c...abccdccbbbbbbbbcddddddnooooo',
    '.ck.....abnoon.......mmnnnnnnoooooo',
  ],
  // asleep, flicking the tip of its tail up
  flick: [
    '..k.......................cd..c....',
    '.c.........deeeeeeeef....bkdd.dc...',
    '.k......ckkeeeeeeekkeeedcdeeeeffe..',
    '..ck...cdkddkddddkddkddcdeeeekkeee.',
    '....c..cddkkdbddddkdkdddcddeeeeeffr',
    '.....cccdddddkbkddddkkdccddddddnoo.',
    '.......bcccckbbkccckcckbbcdddnoom..',
    '.......bcckddkkcccckckbcdddddnoooo.',
    '.......abccdccbbbbbbbbcddddddnooooo',
    '........abnoon.......mmnnnnnnoooooo',
  ],
  // 21 x 20: sitting up (under its leaf in the rain), the tail lying behind it
  sit: [
    '............cd..c....',
    '...........bkdd.dc...',
    '..........cdeeeeffe..',
    '..........deeeeyKeee.',
    '..........cddeeeeeffr',
    '..........cddddddnoo.',
    '.........cbcdddnoom..',
    '........cdbcnooooo...',
    '.......kkddddddcnooo.',
    '......ckddkdddddcnooo',
    '......cdkkdddddddcnoo',
    '.....cddddddkkdddcdnn',
    '.....cdkkddkbdkddcdc.',
    '.....ckddkdkdkddbcdc.',
    '....cddkdkdddbddbcdc.',
    '....cdddkkddbddbbckc.',
    '....bcddkddkddbbbcdc.',
    'k...bbccckkcbbb.bcdc.',
    'c..cbbbnoonbb...bcdc.',
    '.kc............noooo.',
  ],
  // 38 x 14: leaping (the secret show), front paws reaching, hind legs kicked out, the tail streaming
  leap: [
    '..ck.........................cd..c....',
    '.k..ckc.....................bkdd.dc...',
    '.k.....cc.cdeeeeeeeeeeeeeeecdeeeeffe..',
    '........cckkeeeeekkeeeeeeeedeeeeyKeee.',
    '.......cddkddkddkddkdddkdkdcddeeeeeffr',
    '.......cdddkkddddkdkddkddkdcddddddnoo.',
    '.......bcdddddkkdddkkddkkddbcdddnoom..',
    '.......bccccckcckcckcckccccbcnooo.....',
    '.....bbcccooooooonnnnnnnnbbcddddddc...',
    '...bbcccb..........abbbcdd...ccdddddc.',
    '.bbccb.abb..........abbb.......cnoooo.',
    'nocb....abb...........abbm.....nooooo.',
    'noo......abmm..........mm.............',
    '..........mm..........................',
  ],
  // 30 x 11: the big leaf, held over its head by the stem
  leaf: [
    '............gghhhhgg..........',
    '.........gghhhhhhhhhhgg.......',
    '......gghhhhGhhhhhhhhhhhgg....',
    '....gghhhhhGGhhhhGhhhhhhhhgg..',
    '..gghhhGGGhhhGGGGhhGGGhhhhhhgg',
    '.ggGGGGhhhhhhhhGGhhhhhGGGGhhgg',
    'gggg.......ggTgg.........gggg.',
    'gg............T..............g',
    '..............T...............',
    '..............T...............',
    '..............T...............',
  ],
};
export const JAGUAR_POSES = ['stand', 'sleep', 'flick', 'sit', 'leap'];
// Where the buddy rides (the top of its back, over the middle of its body) in the show's poses: a column of the drawing.
const SEAT = { stand: 12, leap: 18 };
// The middle of its head in the sitting pose (the leaf's stem comes down to it): a column of the drawing.
const SIT_HEAD = 15;

/** A letter grid in a buffer: pal maps a letter to a color, tagOf to the part it belongs to. */
function paint(rows, pal, tagOf) {
  const w = Math.max(...rows.map((r) => r.length));
  const b = new Buf(w, rows.length, 2);
  rows.forEach((r, y) => { for (let x = 0; x < r.length; x += 1) { const c = pal[r[x]]; if (c) b.set(x, y, c, tagOf(r[x])); } });
  return b;
}
const edgeOf = (edges) => (tag, side) => { const e = edges[String(tag).split(':')[0]] || edges.coat; return side === 'bottom' || side === 'right' ? e[1] : e[0]; };

const jagGeoKept = {};
/**
 * The jaguar's drawings and their measures, worked out once without any canvas, at scale 1 (the
 * map's size) or 2 (the show's: smoothed up to twice the size with pixels as small as the map's,
 * then outlined, with a rim of light and shade inside the outline, as the castle's Dragon King).
 * For each pose: buf, w x h (the outline included), and for the show's poses seat, the top of
 * its back where the buddy rides; sit also has head, the middle of its head.
 */
export function jaguarGeo(scale = 1) {
  if (jagGeoKept[scale]) return jagGeoKept[scale];
  const edge = edgeOf(JAG_EDGE);
  const out = {};
  for (const pose of [...JAGUAR_POSES, 'leaf']) {
    let b;
    if (scale === 2) {
      // smoothed up without its rosettes (Scale2x would curl the broken rings into squiggles),
      // then each rosette cell goes back on as a 2 x 2 block, so the rings keep their shape
      const rows = JAG[pose];
      const under = (r, x) => { for (let d = 1; d < 4; d += 1) for (const c of [r[x - d], r[x + d]]) if (c && 'abcdef'.includes(c)) return c; return 'c'; };
      b = scale2x(paint(rows.map((r) => [...r].map((c, x) => (c === 'k' ? under(r, x) : c)).join('')), JAG_PAL, jagTag));
      rows.forEach((r, y) => { for (let x = 0; x < r.length; x += 1) if (r[x] === 'k') b.rect(x * 2, y * 2, 2, 2, JAG_PAL.k, 'coat'); });
    } else b = paint(JAG[pose], JAG_PAL, jagTag);
    b.outline(edge);
    if (scale === 2) rim(b);
    const w = JAG[pose][0].length * scale + 2; const h = JAG[pose].length * scale + 2;
    const P = { buf: b, w, h };
    if (SEAT[pose] !== undefined) {
      const col = Math.floor((SEAT[pose] + 0.5) * scale);
      let top = 0;
      while (top < h && b.tag(col, top) !== 'coat') top += 1;
      P.seat = { x: col + 1, y: top + 1 };
    }
    if (pose === 'sit') P.head = { x: Math.floor((SIT_HEAD + 0.5) * scale) + 1 };
    out[pose] = P;
  }
  out.leaf.stem = { x: 15, y: out.leaf.h - 2 };
  jagGeoKept[scale] = out;
  return out;
}

const jagKept = {};
/** The jaguar's pictures (facing right): for each pose { pic, w, h, ... } with jaguarGeo's measures. */
export function jaguarFrames(scale = 1) {
  const k = jagKept[scale];
  if (k && !lostCanvas(k.stand.pic)) return k;
  const G = jaguarGeo(scale);
  const out = {};
  for (const [pose, P] of Object.entries(G)) out[pose] = { ...P, buf: undefined, pic: toCanvas(P.buf, 1, 1, P.w, P.h, false) };
  jagKept[scale] = out;
  return out;
}

// ---------- the toucan ----------

// b black, a its shade, B L its lit edge; W w the bib; Y o O Q the bill, light to dark, t its tip;
// e the blue round its eye, K the eye; r under the tail; p m the wide eye and the open bill (EEK); R the cross red round its eye.
const TOUCAN_PAL = {
  b: '#34304c', a: '#221e34', B: '#64628c', L: '#9a9ac4', W: '#fff2b0', w: '#f0c850',
  Y: '#fff3a0', o: '#ffcc2e', O: '#ff8a1e', Q: '#e8601a', t: '#3a1a14', e: '#4dabf7',
  K: '#120e1a', r: '#e03131', p: '#ffffff', m: '#a01828', R: '#ff6b6b',
};
const TOUCAN_EDGE = { coat: ['#1a1628', '#0e0c16'] };
// 14 x 11, facing right: rows 0-2 hold the wing when it is up, 3-8 the bird, 9-10 the wing when it is down
const TOUCAN_BODY = {
  calm: ['.....BBbbYYo..', '...BbbeKeoooOt', '.BbbbbWWWQQQt.', 'bbbbbbWWW.....', '.bbbbbbww.....', '..rr.bbb......'],
  // eyes wide and its bill open
  eek: ['.....BBbbYYoO.', '...Bbbpppooot.', '.BbbbbpKpm....', 'bbbbbbpppQQQt.', '.bbbbbbww.....', '..rr.bbb......'],
  // a frown over a red-rimmed eye
  cross: ['.....BKKbYYo..', '...BbbRKKoooOt', '.BbbbbWWWQQQt.', 'bbbbbbWWW.....', '.bbbbbbww.....', '..rr.bbb......'],
};
// up, folded (as it sits, and between the beats of its wings), down: [first row, rows]
const TOUCAN_WINGS = [
  [0, ['.LLB', '..LBbb', '...LBbbb', '....BB']],
  [5, ['.', '.LBBBb', '..aaab']],
  [8, ['..rrbBBbb', '...abbBB', '....aBB']],
];
export const TOUCAN_MOODS = ['calm', 'eek', 'cross'];
const TOUCAN_BILL = { x: 12, y: 7 }; // under its bill, near the tip (where it holds a banana), in the picture facing right

function toucanRows(mood, wing) {
  const g = Array.from({ length: 11 }, () => Array(14).fill('.'));
  TOUCAN_BODY[mood].forEach((r, j) => { for (let i = 0; i < r.length; i += 1) if (r[i] !== '.') g[3 + j][i] = r[i]; });
  const [y0, art] = TOUCAN_WINGS[wing];
  art.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) if (r[i] !== '.') g[y0 + j][i] = r[i]; });
  return g.map((r) => r.join(''));
}

let toucanGeoKept = null;
/**
 * The toucan's drawings and measures, worked out once without any canvas: bufs[mood][wing] (wing
 * 0 up, 1 folded, 2 down), w x h (the outline included, room for the wing up and down), body: the
 * top left of the bird's own outline in the picture (the wings go above and below it), bill: the
 * spot under its bill where it holds a banana, and head: the middle of its head, facing left (0)
 * and right (1).
 */
export function toucanGeo() {
  if (toucanGeoKept) return toucanGeoKept;
  const edge = edgeOf(TOUCAN_EDGE);
  const bufs = {};
  for (const mood of TOUCAN_MOODS) bufs[mood] = [0, 1, 2].map((wing) => { const b = paint(toucanRows(mood, wing), TOUCAN_PAL, () => 'coat'); b.outline(edge); return b; });
  const w = 16; const h = 13;
  const flipX = (x) => w - 1 - x;
  toucanGeoKept = {
    bufs, w, h, body: { x: 0, y: 3 },
    bill: [{ x: flipX(TOUCAN_BILL.x), y: TOUCAN_BILL.y }, { ...TOUCAN_BILL }],
    head: [{ x: flipX(7), y: 4 }, { x: 7, y: 4 }],
  };
  return toucanGeoKept;
}

let toucanKept = null;
/** The toucan's pictures: look[mood][wing][facing] (facing 0 left, 1 right), with toucanGeo's measures. */
export function toucanFrames() {
  if (toucanKept && !lostCanvas(toucanKept.look.calm[0][0])) return toucanKept;
  const G = toucanGeo();
  const look = {};
  for (const mood of TOUCAN_MOODS) look[mood] = G.bufs[mood].map((b) => [true, false].map((flip) => toCanvas(b, 1, 1, G.w, G.h, flip)));
  toucanKept = { ...G, bufs: undefined, look };
  return toucanKept;
}
