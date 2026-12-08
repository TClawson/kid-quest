// The buddies seen from behind on skis, in every pose the race uses (js/skirules.js): straight,
// leaning left and right, tucked, snowplough, in the air, and the spin after a hit (back and front
// in turn: the front is the game's own rig, dizzy).
//
// Every buddy is drawn from behind by hand, in the buddies' own style: the same 16 x 16 shapes as
// js/avatar.js, the same flat fills, the same ink outline and the same shading rule (a fill next to
// the ink is lighter on the upper left, darker on the lower right). Each shows what makes it that
// buddy from behind: the fox's dark ear tips, cheek tufts and white-tipped bushy tail; the bear's
// round ears, broad back and stub tail; the panda's black ears, shoulders and legs; the cat's tabby
// stripes, whiskers and striped tail; the dino's plates down its back and its thick tail; the
// puppy's floppy ears and wagging tail; the turtle's shell; the arctic fox's pale coat, little ears
// and brush tail. What it wears is drawn from behind too (js/skiworn.js), mittens on its paws.
//
// A pose is put together from parts: the skis, the body, the head, the tail, the arms and what is
// worn, each moved with its part (a lean moves the head, a crouch hides the top of the back). Leaning
// right is leaning left mirrored, the buddy and its swinging tail and cape, but never what is worn
// on one side (a santa hat's bobble, a bill, a scarf's ends): those stay on their side.
//
// The race puts down what the kid holds (js/play.js playLook: no sport, no wand); a piano (the music
// slot) does not come down the hill either. Mittens stay on.
//
// A picture's foot (where the skis meet the snow) is at (ax, ay). Each pose is painted once at its
// own size (one fine pixel for each game pixel), then the ladder's sizes are made from it: twice
// and the in-between sizes grown by whole pixels, the small ones reduced with care (the ink counts
// half), the three farthest hazed. A generator, so that js/skiview.js paints a slice at a time.
import { speciesGrid, liveLook, SPRITE_X, SPRITE_Y } from './avatar.js';
import { buildRig, render } from './rig.js';
import { Pic, C, mixc } from './lakekit.js';
import { SIZES, HAZE } from './skiart.js';
import { wornBack, MITTENS } from './skiworn.js';

// the picture: room for the tallest hat in the air and the widest earmuffs leaning
export const FW = 28; export const FH = 33;
const GX = 6; const GY = 9; // where the 16 x 16 grid sits in a picture
export const AX = GX + 7; export const AY = GY + 18;
const MX = 2 * GX + 15; // mirroring maps x to MX - x (the grid onto itself)
const OUT = '#2a1838';
export const POSE_IDS = ['straight', 'left', 'right', 'tuck', 'plough', 'air', 'spinA', 'spinB'];

/**
 * Each buddy from behind: head (12 rows from the top of the ears; crest: rows above it), body (4
 * rows) and wide (feet apart, the snowplough), the tail's frames ([at, rows]: hanging, swung out to
 * the right, streaming in a tuck, up in the air), shell (the turtle's, over its back and the bottom
 * of its head). Letters are the species' own (js/avatar.js) plus A (an arm's fur) and p (a paw).
 */
const BACKS = {
  fox: {
    head: [
      '..KK........KK..',
      '..KkK......KkK..',
      '..KOOK....KOOK..',
      '..KOOOKKKKOOOK..',
      '.KOOOOOOOOOOOOK.',
      '.KOOOOOOOOOOOOK.',
      '.KOOOOOOOOOOOOK.',
      '.KOOOOOOOOOOOOK.',
      'KWOOOOOOOOOOOOWK',
      '.KWOOOOOOOOOOWK.',
      '..KOOOOOOOOOOK..',
      '...KKKKKKKKKK...',
    ],
    body: ['...KOOOOOOOOK...', '..KOOOOOOOOOOK..', '..KkkOOOOOOkkK..', '..KkkK....KkkK..'],
    wide: ['...KOOOOOOOOK...', '..KOOOOOOOOOOK..', '.KkkOOOOOOOOkkK.', '.KkkK......KkkK.'],
    tails: 'bushy',
  },
  arcticfox: {
    head: [
      '................',
      '.KK..........KK.',
      '.KkKK......KKkK.',
      '.KOOOKKKKKKOOOK.',
      '.KOOOOOOOOOOOOK.',
      '.KOOOOOOOOOOOOK.',
      '.KOOOOOOOOOOOOK.',
      '.KOOOOOOOOOOOOK.',
      'KWOOOOOOOOOOOOWK',
      '.KWOOOOOOOOOOWK.',
      '..KOOOOOOOOOOK..',
      '...KKKKKKKKKK...',
    ],
    body: ['...KOOOOOOOOK...', '..KOOOOOOOOOOK..', '..KkkOOOOOOkkK..', '..KkkK....KkkK..'],
    wide: ['...KOOOOOOOOK...', '..KOOOOOOOOOOK..', '.KkkOOOOOOOOkkK.', '.KkkK......KkkK.'],
    tails: 'bushy',
  },
  panda: {
    head: [
      '................',
      '..KKK......KKK..',
      '.KDDDK....KDDDK.',
      '.KDDDKKKKKKDDDK.',
      '.KOOOOOOOOOOOOK.',
      '.KOOOOOOOOOOOOK.',
      '.KOOOOOOOOOOOOK.',
      '.KOOOOOOOOOOOOK.',
      '.KOOOOOOOOOOOOK.',
      '..KOOOOOOOOOOK..',
      '...KOOOOOOOOK...',
      '....KKKKKKKK....',
    ],
    body: ['...KDDDDDDDDK...', '..KDOOOOOOOODK..', '..KDDOOOOOODDK..', '..KDDK....KDDK..'],
    wide: ['...KDDDDDDDDK...', '..KDOOOOOOOODK..', '.KDDOOOOOOOODDK.', '.KDDK......KDDK.'],
    tails: {
      hang: [[6, 14], ['.KK.', 'KWWK', '.KK.']],
      swing: [[7, 14], ['.KK.', 'KWWK', '.KK.']],
      stream: [[6, 14], ['.KK.', 'KWWK', 'KWWK', '.KK.']],
      up: [[6, 11], ['.KK.', 'KWWK', '.KK.']],
    },
  },
  // a big round head (its lower corners rounded as the front's) with round ears, on a broad back, a
  // little stub of a tail
  bear: {
    head: [
      '................',
      '...KK......KK...',
      '..KOOK....KOOK..',
      '.KOOOOKKKKOOOOK.',
      '.KOOOOOOOOOOOOK.',
      '.KOOOOOOOOOOOOK.',
      '.KOOOOOOOOOOOOK.',
      '.KOOOOOOOOOOOOK.',
      '.KOOOOOOOOOOOOK.',
      '..KOOOOOOOOOOK..',
      '...KOOOOOOOOK...',
      '....KKKKKKKK....',
    ],
    body: ['..KOOOOOOOOOOK..', '.KOOOOOOOOOOOOK.', '.KOOOOOOOOOOOOK.', '..KOOK....KOOK..'],
    wide: ['..KOOOOOOOOOOK..', '.KOOOOOOOOOOOOK.', '.KOOOOOOOOOOOOK.', '.KOOK......KOOK.'],
    tails: {
      hang: [[6, 13], ['.KK.', 'KWWK', 'KWWK', '.KK.']],
      swing: [[7, 13], ['.KK.', 'KWWK', 'KWWK', '.KK.']],
      stream: [[6, 13], ['.KK.', 'KWWK', 'KWWK', '.KK.']],
      up: [[6, 11], ['.KK.', 'KWWK', 'KWWK', '.KK.']],
    },
  },
  // tabby stripes on the back of the head and across the back, whiskers out at the sides, white
  // paws, a striped tail hanging with its tip curled up
  cat: {
    head: [
      '..KK........KK..',
      '..KOK......KOK..',
      '..KOOK....KOOK..',
      '..KOOOKKKKOOOK..',
      '.KOOOsOssOsOOOK.',
      '.KsOOsOssOsOOsK.',
      '.KOOOOOssOOOOOK.',
      '.KssOOOOOOOOssK.',
      'KKOOOOOOOOOOOOKK',
      'K.KsOOOOOOOOsK.K',
      '...KOOOOOOOOK...',
      '....KKKKKKKK....',
    ],
    body: ['...KOOsOOsOOK...', '..KOsOOOOOOsOK..', '..KOOsOOOOsOOK..', '..KWWK....KWWK..'],
    wide: ['...KOOsOOsOOK...', '..KOsOOOOOOsOK..', '.KWOOsOOOOsOOWK.', '.KWWK......KWWK.'],
    tails: {
      hang: [[5, 12], ['.KKK....', 'KTTTK...', 'KsssK...', 'KTTTK...', 'KsssK.K.', 'KTTTKKsK', '.KsssTTK', '..KKKKK.']],
      swing: [[6, 12], ['.KKK.....', 'KTTTK....', '.KsssK...', '.KTTTK...', '..KsssK.K', '..KTTTKsK', '...KssTTK', '....KKKK.']],
      stream: [[5, 12], ['.KKK....', 'KTTTK...', 'KsssK...', 'KTTTK...', 'KsssK...', 'KTTTK...', 'KsssK.K.', '.KTTKKsK', '..KKKKK.']],
      up: [[5, 8], ['.....KK.', '....KsTK', '....KTK.', '.KKKsTK.', 'KTTTsK..', 'KsssTK..', 'KTTTK...', '.KKK....']],
    },
  },
  // the tall middle plate and the two beside it on the head, small plates down the back of the
  // head and the back, spots, a wide jaw at the sides, a thick tail with its own plates
  dino: {
    crest: ['.......KK.......', '......KssK......'],
    head: [
      '..K..KssssK..K..',
      '.KsK.KssssK.KsK.',
      '.KsKKKKssKKKKsK.',
      '..KKOOOOOOOOKK..',
      '.KOOOOOssOOOOOK.',
      '.KOdOOOOOOOOdOK.',
      '.KOOOOOssOOOOOK.',
      '.KOOOdOOOOdOOOK.',
      'KOOOOOOssOOOOOOK',
      'KOOOOOOOOOOOOOOK',
      '.KOOOOOssOOOOOK.',
      '..KKKKKKKKKKKK..',
    ],
    body: ['...KOOOssOOOK...', '..KOOdOOOOdOOK..', '..KOOOOssOOOOK..', '..KOOK....KOOK..'],
    wide: ['...KOOOssOOOK...', '..KOOdOOOOdOOK..', '.KOOOOOssOOOOOK.', '.KOOK......KOOK.'],
    tails: {
      hang: [[4, 14], ['.KKKKKK.', 'KTTssTTK', 'KTTTTTTK', 'KTTssTTK', '.KTTTTK.', '.KTssTK.', '..KTTK..', '...KK...']],
      swing: [[4, 14], ['.KKKKKK..', 'KTTssTTK.', '.KTTTTTTK', '.KTTssTTK', '..KTTTTK.', '..KTssTK.', '...KTTK..', '....KK...']],
      stream: [[4, 13], ['.KKKKKK.', 'KTTssTTK', 'KTTTTTTK', 'KTTssTTK', 'KTTTTTTK', '.KTssTK.', '.KTTTTK.', '..KssK..', '...KK...']],
      up: [[4, 9], ['...KK...', '..KssK..', '.KTTTTK.', '.KTssTK.', 'KTTTTTTK', 'KTTssTTK', 'KTTTTTTK', '.KKKKKK.']],
    },
  },
  // the floppy ears hang down the sides of the head; a short tail sticks up and wags
  puppy: {
    head: [
      '................',
      '.....KKKKKK.....',
      '...KKOOOOOOKK...',
      '..KKOOOOOOOOKK..',
      '.KoKOOOOOOOOKoK.',
      'KooKOOOOOOOOKooK',
      'KoooKOOOOOOKoooK',
      'KoooKOOOOOOKoooK',
      'KoooKOOOOOOKoooK',
      '.KooKOOOOOOKooK.',
      '..KKKOOOOOOKKK..',
      '....KKKKKKKK....',
    ],
    body: ['...KOOOOOOOOK...', '..KOOOOOOOOOOK..', '..KOOOOOOOOOOK..', '..KOOK....KOOK..'],
    wide: ['...KOOOOOOOOK...', '..KOOOOOOOOOOK..', '.KOOOOOOOOOOOOK.', '.KOOK......KOOK.'],
    tails: {
      hang: [[6, 10], ['..KK', '.KttK', '.KtK', 'KTTK', 'KTK.', '.K..']],
      swing: [[7, 10], ['...KK', '..KttK', '.KTtK', 'KTTK.', 'KTK..', '.K...']],
      stream: [[6, 12], ['.KK.', 'KttK', 'KTTK', '.KK.']],
      up: [[6, 8], ['..KK', '.KttK', '.KtK', '.KTK', 'KTTK', 'KTK.', '.K..']],
    },
  },
  // the shell is its back: plates with dark seams, the gold rim; a round head peeping over it
  turtle: {
    head: [
      '................',
      '.....KKKKKK.....',
      '...KKOOOOOOKK...',
      '..KOOOOOOOOOOK..',
      '.KOOOOOOOOOOOOK.',
      '.KOOOOOOOOOOOOK.',
      '.KOOOOOOOOOOOOK.',
      '.KOOOOOOOOOOOOK.',
      '.KOOOOOOOOOOOOK.',
      '..KOOOOOOOOOOK..',
      '...KOOOOOOOOK...',
      '....KKKKKKKK....',
    ],
    body: ['...KOOOOOOOOK...', '..KOOOOOOOOOOK..', '..KOOOOOOOOOOK..', '..KOOK....KOOK..'],
    wide: ['...KOOOOOOOOK...', '..KOOOOOOOOOOK..', '.KOOOOOOOOOOOOK.', '.KOOK......KOOK.'],
    shell: [
      '.....KKKKKKKK.....',
      '...KKsssSSsssKK...',
      '..KssssSssSssssK..',
      '.KsSSSSssssSSSSsK.',
      '.KssssSssssSssssK.',
      'KssssSSSSSSSSssssK',
      'KssSSsssSSsssSSssK',
      'KYyYyYyYyyYyYyYyYK',
      '.KKKKKKKKKKKKKKKK.',
    ],
    tails: {
      hang: [[6, 15], ['.KK.', 'KOOK', '.KK.']],
      swing: [[7, 15], ['.KK.', 'KOOK', '.KK.']],
      stream: [[6, 15], ['.KK.', 'KOOK', 'KOOK', '.KK.']],
      up: [[6, 14], ['.KK.', 'KOOK', '.KK.']],
    },
  },
};
// the fox's and the arctic fox's big bushy tail hangs down its back, the white tip at the bottom
const BUSHY = {
  hang: [[4, 12], ['..KKKK..', '.KTTTTK.', 'KTTTTTTK', 'KTTTTTTK', 'KTTTTTTK', 'KTTTTTTK', '.KttttK.', '.KttttK.', '..KKKK..']],
  swing: [[4, 12], ['..KKKK...', '.KTTTTK..', '.KTTTTTK.', '..KTTTTTK', '..KTTTTTK', '..KTTTTTK', '...KttttK', '...KttttK', '....KKKK.']],
  stream: [[4, 12], ['..KKKK..', '.KTTTTK.', 'KTTTTTTK', 'KTTTTTTK', 'KTTTTTTK', 'KTTTTTTK', 'KTTTTTTK', '.KttttK.', '.KttttK.', '..KKKK..']],
  up: [[4, 9], ['..KKKK..', '.KttttK.', '.KttttK.', 'KTTTTTTK', 'KTTTTTTK', 'KTTTTTTK', '.KTTTTK.', '..KKKK..']],
};
const tailsOf = (sp) => (BACKS[sp].tails === 'bushy' ? BUSHY : BACKS[sp].tails);

// arms (the left one; the right is its mirror), from the shoulder: hanging and holding the poles,
// angled out, up in the air, tucked in
const ARMS = {
  hang: ['KAK', 'KAK', 'KAK', 'KpK', '.K.'],
  out: ['..KK', '.KAK', 'KAK.', 'KpK.', '.K..'],
  up: ['K...', 'pK..', 'AK..', 'KAK.', '.KAK', '..KK'],
  tuck: ['KAK', 'KpK', '.K.'],
};
/**
 * An arm in mittens: a mitten (M, two by two) over the paw with its cuff (c) on the wrist, reaching
 * a pixel toward the body. Returns the rows a pixel bigger all round: put them a pixel up and left.
 */
function mittened(rows) {
  const w = Math.max(...rows.map((r) => r.length)) + 2; const pad = () => Array(w).fill('.');
  const g = [pad(), ...rows.map((r) => ['.', ...r.padEnd(w - 2, '.'), '.']), pad(), pad()];
  const y = g.findIndex((r) => r.includes('p')); const x = g[y].indexOf('p');
  const up = g[y - 1][x] !== 'A' && g[y + 1][x] === 'A'; // (the hand is up, the arm under it)
  const blob = up ? ['.KK.', 'KMMK', 'KMMK', 'KccK'] : ['KccK', 'KMMK', 'KMMK', '.KK.'];
  blob.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.') g[y + (up ? -2 : -1) + j][x - 1 + i] = ch; }));
  return g.map((r) => r.join(''));
}

/**
 * Pose: head [dx, dy], body (rows left out at the top: a crouch), tail [frame, dx, dy], arms and
 * where their top-left corners go, skis ([x of the foot, slope: columns per row toward you,
 * length]), poles ([hand x, hand y, snow x, snow y]); all in the grid. 'right' is 'left' mirrored.
 */
const POSES = {
  straight: { head: [0, 0], body: 0, tail: ['hang', 0, 0], arms: ['hang', 'hang'], armAt: [[1, 12], [12, 12]], skis: [[3, 0, 5], [11, 0, 5]], poles: [[2, 16, -2, 20], [13, 16, 17, 20]] },
  left: { head: [-1, 0], body: 0, tail: ['swing', 0, 0], arms: ['hang', 'out'], armAt: [[0, 12], [12, 12]], skis: [[3, 0.6, 5], [11, 0.6, 5]], poles: [[1, 16, -2, 21], [15, 16, 19, 19]] },
  tuck: { head: [0, 3], body: 2, tail: ['stream', 0, 1], arms: ['tuck', 'tuck'], armAt: [[1, 14], [12, 14]], skis: [[3, 0, 5], [11, 0, 5]], poles: [[2, 16, -4, 20], [13, 16, 19, 20]] },
  plough: { head: [0, 1], body: 0, wide: true, tail: ['hang', 0, 1], arms: ['out', 'out'], armAt: [[-1, 12], [13, 12]], skis: [[2, -0.8, 5], [12, 0.8, 5]], poles: [[-1, 16, -4, 19], [16, 16, 19, 19]] },
  air: { head: [0, -1], body: 0, tail: ['up', 0, 0], arms: ['up', 'up'], armAt: [[-1, 8], [13, 8]], skis: [[3, 0, 5], [11, 0, 5]], skiDy: 1, poles: [] },
  spinA: { head: [0, 0], body: 0, tail: ['up', 0, 0], arms: ['up', 'up'], armAt: [[-1, 8], [13, 8]], skis: [[4, 0.7, 5], [10, -0.7, 5]], poles: [] },
};
const SPIN_SKIS = [[4, 0.7, 5], [10, -0.7, 5]];
/** Where a pose has the head, from where it stands up straight: [dx, dy] in fine pixels. */
export const headAt = (poseId) => { const P = POSES[poseId === 'right' ? 'left' : poseId]; return P ? [(poseId === 'right' ? -1 : 1) * P.head[0], P.head[1]] : [0, 0]; };

const mirror = (rows) => rows.map((r) => [...r].reverse().join(''));

// ---------- putting a picture together ----------
// the order the parts are laid down in, back to front as you see them: the skis, the body, what is
// on the back (a jersey), the head, the tail, the turtle's shell, a cape or a robe (over the arms
// and the tail, behind the head; the hands come out under it), what is round the neck (a turtle's
// above its shell), the arms, the face things, the hat, the bamboo; the poles go behind everything
const Z = ['back', 'head', 'tail', 'shell', 'cloak', 'neck', 'arms', 'face', 'hat', 'side'];

/** A grid of letters, each with its palette, laid down part by part; then colored all at once. */
class Cells {
  constructor() { this.c = Array.from({ length: FH }, () => Array(FW).fill(null)); }

  /**
   * rows at (x, y) in the 16 grid; flip: mirrored about the picture's middle; only(X, Y): where it
   * may go; part: what it is (the head's cells are told apart: a cape hangs behind the head).
   */
  put(rows, x, y, pal, flip = false, only = null, part = null) {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i += 1) {
        const ch = row[i]; if (ch === '.' || ch === ' ') continue;
        let X = GX + x + i; const Y = GY + y + j;
        if (flip) X = MX - X;
        if (X < 0 || Y < 0 || X >= FW || Y >= FH || (only && !only(X, Y))) continue;
        this.c[Y][X] = { ch, pal, part };
      }
    });
  }

  /** Where a part's cells are now: a set of Y * FW + X. */
  where(part) { const s = new Set(); this.c.forEach((row, Y) => row.forEach((e, X) => { if (e?.part === part) s.add(Y * FW + X); })); return s; }

  /** Colors, by the game's shading rule (js/avatar.js Pixels.grid), onto a picture. */
  paint(p) {
    const c = this.c; const ink = C(OUT); const cache = new Map();
    const rgb = (v) => { if (typeof v !== 'string') return v; let r = cache.get(v); if (!r) { r = C(v); cache.set(v, r); } return r; };
    const isInk = (x, y) => c[y]?.[x]?.ch === 'K';
    for (let y = 0; y < FH; y += 1) for (let x = 0; x < FW; x += 1) {
      const e = c[y][x]; if (!e) continue;
      if (e.ch === 'K') { p.set(x, y, ink); continue; }
      let col = e.pal.pal[e.ch]; let sh = e.pal.shade?.[e.ch];
      if (Array.isArray(col) && Array.isArray(col[1])) { sh = col[1]; col = col[0]; }
      if (!col) continue;
      if (sh) {
        if (isInk(x + 1, y) || isInk(x, y + 1)) col = sh[1];
        else if (isInk(x - 1, y) || isInk(x, y - 1)) col = sh[0];
      }
      p.set(x, y, rgb(col));
    }
  }
}

/** The skis as letters (S the board, s its shade, K the ink), from the feet's row. */
function skiLetters(cells, skis, feet, pal, flip) {
  const rows = Array.from({ length: 7 }, () => Array(24).fill('.'));
  const ox = 4; // room on the left of the grid for skis pointing out
  for (const [fx, slope, len] of skis) {
    for (let j = 0; j < len; j += 1) {
      const x = ox + fx + Math.round(j * slope); const end = j === len - 1;
      for (const [dx, ch] of [[-1, 'K'], [0, end ? 'K' : 'S'], [1, end ? 'K' : 's'], [2, 'K']]) if (rows[j][x + dx] === '.' || ch !== 'K') rows[j][x + dx] = ch;
    }
  }
  cells.put(rows.map((r) => r.join('')), -ox, feet, pal, flip);
}

/** A buddy's colors: the species' own, plus the arms' fur and the paws. */
function buddyPal(species) {
  const base = speciesGrid(species, 'happy');
  const fur = species === 'panda' ? base.pal.D : base.pal.O;
  const pal = { ...base.pal, A: fur, p: species === 'panda' ? '#1d1924' : base.pal.k || base.paw || fur, ...MITTENS };
  const shade = { ...base.shade, A: base.shade[species === 'panda' ? 'D' : 'O'] };
  return { pal, shade };
}
const skiPal = (skiCol) => ({ pal: { S: C(skiCol), s: mixc(skiCol, '#1b1430', 0.3) }, shade: {} });

/** Poles: thin and dark, a basket where they touch the snow; behind everything else. */
function poles(p, list, flip) {
  const pole = C('#5c6470'); const basket = C(OUT);
  const X = (x) => (flip ? MX - (GX + x) : GX + x);
  for (const [x0g, y0g, x1g, y1g] of list) {
    const x0 = X(x0g); const x1 = X(x1g); const y0 = GY + y0g; const y1 = GY + y1g;
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= n; i += 1) { const x = Math.round(x0 + ((x1 - x0) * i) / n); const y = Math.round(y0 + ((y1 - y0) * i) / n); if (!p.on(x, y)) p.set(x, y, pole); }
    for (const dx of [-1, 0, 1]) if (!p.on(x1 + dx, y1)) p.set(x1 + dx, y1, basket);
  }
}

/** What the race shows the buddy wearing: no music, no sports gear, no wand (mittens stay on). */
function dressed(buddy) {
  const outfit = { ...(buddy?.outfit || {}) };
  delete outfit.music; delete outfit.sport;
  if (outfit.hand === 'hand-wand') delete outfit.hand;
  return { species: buddy?.species, outfit };
}

/**
 * One pose from behind: { pic, ax, ay, side: 'back' }. look: liveLook's. only: draw just these
 * parts (Z's names, and 'buddy' for the body, head, tail and arms), for the tests.
 */
export function backPose(look, poseId, skiCol = '#1c7ed6', only = null) {
  const right = poseId === 'right';
  const P = POSES[right ? 'left' : poseId];
  const sp = BACKS[look.species] ? look.species : 'bear';
  const B = BACKS[sp]; const bpal = buddyPal(sp);
  const cells = new Cells();
  const want = (part) => !only || only.includes(part) || (only.includes('buddy') && ['body', 'head', 'tail', 'shell', 'arms', 'skis'].includes(part));
  const hx = right ? -P.head[0] : P.head[0]; const hy = P.head[1];
  if (want('skis')) skiLetters(cells, P.skis, 15 + (P.skiDy || 0), skiPal(skiCol), right);
  // the body, a crouch leaving out its top rows (the head comes down over them)
  const bodyRows = (P.wide ? B.wide : B.body).slice(P.body);
  if (want('body')) cells.put(bodyRows, 0, 12 + P.body, bpal, right);
  const fur = new Set(); // where the body's fur is (a jersey goes only there)
  cells.c.forEach((row, Y) => row.forEach((e, X) => { if (e && e.pal === bpal && e.ch !== 'K' && Y < GY + 16) fur.add(Y * FW + X); }));
  // what is worn, by where it is drawn
  const worn = new Map(Z.map((z) => [z, []]));
  for (const id of [look.hat, look.face, look.neck]) {
    const w = wornBack(id, poseId, sp); if (w) worn.get(w.z).push(w);
  }
  let behindHead = null; // (a cape hangs behind the head: not over it, nor over what is on it)
  const lay = (z) => {
    if (!want(z)) return;
    for (const w of worn.get(z)) {
      const pal = { pal: w.pal };
      const only = w.clip === 'body' ? (X, Y) => fur.has(Y * FW + X) : z === 'cloak' && behindHead ? (X, Y) => !behindHead.has(Y * FW + X) : null;
      if (w.flip) { cells.put(w.rows, w.at[0], w.at[1] + (w.on === 'back' ? 0 : hy), pal, true, only); continue; }
      const [dx, dy] = w.on === 'back' ? [0, 0] : [hx, hy];
      cells.put(w.rows, w.at[0] + dx, w.at[1] + dy, pal, false, only);
    }
  };
  lay('back');
  if (want('head')) {
    if (B.crest) cells.put(B.crest, P.head[0], P.head[1] - B.crest.length, bpal, right, null, 'head');
    cells.put(B.head, P.head[0], P.head[1], bpal, right, null, 'head');
    behindHead = cells.where('head');
  }
  if (want('tail')) {
    const [frame, tdx, tdy] = P.tail; const [[tx, ty], rows] = tailsOf(sp)[frame];
    cells.put(rows, tx + tdx, ty + tdy, bpal, right);
  }
  if (B.shell && want('shell')) {
    cells.put(B.shell, -1, 7 + P.body, bpal, right, null, 'shell');
    if (behindHead) for (const i of cells.where('shell')) behindHead.delete(i); // (a cape lies on the shell)
  }
  // the arms: under a cape or a robe (their hands come out below it, or the whole arm when it is up)
  const cloaked = worn.get('cloak').length > 0;
  const arms = (over) => {
    if (!want('arms')) return;
    const o = look.paws ? -1 : 0;
    P.arms.forEach((k, i) => {
      let rows = look.paws ? mittened(ARMS[k]) : ARMS[k]; if (i === 1) rows = mirror(rows);
      let dy = 0;
      if (over && k !== 'up') { dy = rows.findIndex((r) => /[pMc]/.test(r)); rows = rows.slice(dy); }
      cells.put(rows, P.armAt[i][0] + o, P.armAt[i][1] + o + dy, bpal, right);
    });
  };
  if (cloaked) arms(false);
  lay('cloak');
  lay('neck');
  arms(cloaked);
  lay('face');
  lay('hat');
  lay('side');
  const p = new Pic(FW, FH);
  cells.paint(p);
  if (want('skis')) poles(p, P.poles, right);
  return { pic: p, ax: AX, ay: AY, side: 'back' };
}

const NEUTRAL = { root: { dx: 0, dy: 0 }, body: { stretch: 0, widen: 0 }, head: { dx: 0, dy: 0, rot: 0 }, earL: { rot: 0, dy: 0 }, earR: { rot: 0, dy: 0 }, armL: { rot: 0 }, armR: { rot: 0 }, footL: { dy: 0 }, footR: { dy: 0 }, tail: { rot: 0 }, face: { eye: 'open', mouth: 'happy', lookX: 0, lookY: 0, brow: 0, browUp: 0, blush: false, tear: 0 }, fx: [] };

/** The rig's 24 x 24 frame as a picture. */
function rigPic(buddy, pose) {
  const buf = render(buildRig(buddy, { background: false }), pose, 0, { wand: 0.5 });
  const p = new Pic(24, 24);
  for (let i = 0; i < buf.length; i += 1) if (buf[i]) p.set(i % 24, Math.floor(i / 24), C(buf[i].slice(0, 7)));
  return p;
}

/** The front, dizzy, on crossed skis: the spin's other half, in what the buddy wears. */
export function frontPose(buddy, skiCol = '#1c7ed6') {
  const b = dressed(buddy);
  const f = rigPic(b, { ...NEUTRAL, armL: { rot: 135 }, armR: { rot: -135 }, face: { ...NEUTRAL.face, eye: 'dizzy', mouth: 'o' } });
  const cells = new Cells();
  skiLetters(cells, SPIN_SKIS, 15, skiPal(skiCol), false);
  const p = new Pic(FW, FH);
  cells.paint(p);
  // the frame's sprite (its 16 x 16 grid, a tail out on its left) on the picture's grid
  p.stamp(f, GX - SPRITE_X, GY - SPRITE_Y);
  return { pic: p, ax: AX, ay: AY, side: 'front' };
}

/**
 * The fright when the map's chaser turns up (js/skichase.js): the buddy looks back at it, its front
 * and its scared face (eyes wide, mouth an O, brows up), paws up, on its skis straight down the hill.
 */
export function scaredPose(buddy, skiCol = '#1c7ed6') {
  const b = dressed(buddy);
  const f = rigPic(b, { ...NEUTRAL, root: { dx: 0, dy: -1 }, armL: { rot: 150 }, armR: { rot: -150 }, face: { ...NEUTRAL.face, eye: 'wide', mouth: 'o', brow: 0.8, browUp: 1 } });
  const cells = new Cells();
  skiLetters(cells, POSES.straight.skis, 15, skiPal(skiCol), false);
  const p = new Pic(FW, FH);
  cells.paint(p);
  p.stamp(f, GX - SPRITE_X, GY - SPRITE_Y);
  return { pic: p, ax: AX, ay: AY, side: 'front' };
}

/**
 * Every pose of a buddy at its own size: pose -> { pic, ax, ay, side }. buddy: { species, outfit }
 * as the race shows it (js/play.js playLook).
 */
export function backPics(buddy, skiCol = '#1c7ed6') {
  const it = backSteps(buddy, skiCol);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}

/**
 * backPics a pose a step (a generator returning the same map). Each pose is a heavier step than
 * most (a few ms): it yields HEAVY just before one, so that a slice can leave it for the next frame.
 */
export const HEAVY = 'heavy';
export function* backSteps(buddy, skiCol = '#1c7ed6') {
  const b = dressed(buddy); const look = liveLook(b);
  const out = new Map();
  for (const pose of POSE_IDS) { yield HEAVY; out.set(pose, pose === 'spinB' ? frontPose(b, skiCol) : backPose(look, pose, skiCol)); }
  return out;
}

// ---------- the ladder: every size of every pose ----------
/** Nearest-neighbour growth by f (whole or not), about the foot. */
function grow(src, f) {
  const w = Math.round(src.w * f); const h = Math.round(src.h * f);
  const p = new Pic(w, h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const sx = Math.min(src.w - 1, Math.floor((x + 0.5) / f)); const sy = Math.min(src.h - 1, Math.floor((y + 0.5) / f));
    const o = (sy * src.w + sx) * 4; if (!src.d[o + 3]) continue;
    p.set(x, y, [src.d[o], src.d[o + 1], src.d[o + 2]]);
  }
  return p;
}
/** Reduced with care: each new pixel is the commonest color under it, the ink counting half. */
function reduce(src, f) {
  const w = Math.max(1, Math.round(src.w * f)); const h = Math.max(1, Math.round(src.h * f));
  const p = new Pic(w, h); const ink = C(OUT);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const x0 = Math.floor(x / f); const x1 = Math.max(x0 + 1, Math.floor((x + 1) / f)); const y0 = Math.floor(y / f); const y1 = Math.max(y0 + 1, Math.floor((y + 1) / f));
    const count = new Map(); let n = 0; let all = 0;
    for (let yy = y0; yy < y1 && yy < src.h; yy += 1) for (let xx = x0; xx < x1 && xx < src.w; xx += 1) {
      all += 1; const o = (yy * src.w + xx) * 4; if (!src.d[o + 3]) continue;
      n += 1; const key = (src.d[o] << 16) | (src.d[o + 1] << 8) | src.d[o + 2];
      const isInk = src.d[o] === ink[0] && src.d[o + 1] === ink[1] && src.d[o + 2] === ink[2];
      count.set(key, (count.get(key) || 0) + (isInk ? 0.45 : 1));
    }
    if (n < all * 0.4 || !n) continue;
    let best = 0; let bv = -1; for (const [k, v] of count) if (v > bv) { bv = v; best = k; }
    p.set(x, y, [best >> 16, (best >> 8) & 255, best & 255]);
  }
  return p;
}

/** One size of one pose: { c, ax, ay, w, h, pic }. f: fine pixels for each game pixel. */
export function sized(src, k, haze, canvas = true) {
  const f = SIZES[k] * 2;
  const p = f === 1 ? src.pic : f > 1 ? grow(src.pic, f) : reduce(src.pic, f);
  if (k < 3 && haze) {
    const q = HAZE[k]; const d = p === src.pic ? null : p.d;
    if (d) for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { d[i] += (haze[0] - d[i]) * q; d[i + 1] += (haze[1] - d[i + 1]) * q; d[i + 2] += (haze[2] - d[i + 2]) * q; }
  }
  return { c: canvas ? p.canvas() : null, ax: Math.round((src.ax + 0.5) * f - 0.5), ay: Math.round((src.ay + 0.5) * f - 0.5), w: p.w, h: p.h, pic: p };
}

/**
 * Paints a buddy's ladder, one picture a step (a generator). only: the sizes wanted (the kid needs
 * life size only). Fills into.M (pose -> [sizes]) and counts into.count; into.get(pose, k).
 */
export function* paintBuddy(buddy, skiCol, haze, into, only = null) {
  const pics = yield* backSteps(buddy, skiCol);
  into.M ||= new Map(); into.count ||= 0;
  into.get = (pose, k) => into.M.get(pose)?.[k];
  for (const pose of POSE_IDS) {
    const row = [];
    for (let k = 0; k < SIZES.length; k += 1) {
      if (only && !only.includes(k)) { row.push(null); continue; }
      into.at = `${pose}:${k}`; row.push(sized(pics.get(pose), k, haze)); into.count += 1;
      yield;
    }
    into.M.set(pose, row);
  }
}
