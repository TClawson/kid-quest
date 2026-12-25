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
import { lostCanvas } from './pixelkit.js';
import { pelican, chicken, iguana, pie } from './keyssprites.js';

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
 * (marble, mud, salt, candy, starry, dark, a wooden deck, a ship's planks...); shade: the shadow color under buddies and balls.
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
  'bg-zion': {
    edge: '#7c9e50', // around the field on a tall or wide screen
    name: 'Zion Canyon',
    ground: ['#94b45a', '#a4c064', '#7c9e50'], tex: 'valley', line: '#fffaea', end: ['#c4644a', '#8f403c'],
    rink: { ice: '#f5d9bc', scuff: '#e8bc98', board: '#c4644a', boardHi: '#ecb088', rim: '#8a3a34', line: '#c92a2a', blue: '#237084', slick: true, name: 'the polished slickrock' },
    shade: 'rgba(60,40,30,0.3)',
  },
  'bg-keys': {
    edge: '#3a9a94', // around the field on a tall or wide screen
    name: 'Florida Keys',
    ground: ['#74c268', '#84cc74', '#4a9c5a'], tex: 'coral', line: '#fffdf4', end: ['#f47e9e', '#d85a84'],
    rink: { ice: '#c2dcd8', scuff: '#a4c4c4', board: '#f47e9e', boardHi: '#ffc4d0', rim: '#a83a64', line: '#d8486a', blue: '#1e74b2', deck: true, name: 'the old boat dock' },
    shade: 'rgba(24,60,60,0.3)',
  },
  'bg-pirate': {
    edge: '#8a5a44', // around the field on a tall or wide screen
    name: 'Buccaneer Bay',
    ground: ['#d9b288', '#efd3a8', '#a87854'], seam: '#6a4238', tex: 'planks', line: '#fffaec', end: ['#c83e40', '#94283a'],
    rink: { ice: '#cfc6b8', hi: '#ece4d2', scuff: '#a2948c', seam: '#5c5058', board: '#744a38', boardHi: '#b88458', rim: '#38242e', line: '#c83e40', blue: '#1a70a0', planks: true, name: 'the scrubbed main deck' },
    shade: 'rgba(50,24,30,0.34)',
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

// The balls and pucks some maps play with (Sunset Beach's beach ball, Volcano Island's lava rock
// and ember, Under the Sea's sand dollar) are drawn with the games' other balls in propart.js.

// ---------- the Florida Keys' animals in the games ----------
// The twists are in js/mapplay.js: the pelican that gulps the ball (keepy-uppy), the iguana that
// drops on the dock (hockey), the bossy roosters (football), the hammocks (tag), and the key lime
// pies at the fishing spot. The same drawings as on the map (js/keyssprites.js), in the games'
// fine pixels: two of them to a game pixel.
const Z = 2;
const kept = new Map();
/** A picture made once (and again if the browser drops it). */
const pic = (key, make) => { let c = kept.get(key); if (!c || lostCanvas(c)) { c = make(); kept.set(key, c); } return c; };
/** Draws a picture with its feet's middle at (x, by), in game pixels, on whole fine pixels. It faces right; flip: left; k: its pixels to a game pixel. */
function stand(ctx, c, x, by, flip = false, k = Z) {
  const w = c.width / k; const h = c.height / k; const X = Math.round((x - w / 2) * Z) / Z; const Y = Math.round((by - h) * Z) / Z;
  ctx.save();
  if (flip) { ctx.translate(X + w, Y); ctx.scale(-1, 1); } else ctx.translate(X, Y);
  ctx.drawImage(c, 0, 0, w, h);
  ctx.restore();
}
const oval = (ctx, x, y, rx, ry, col) => { ctx.fillStyle = col; for (let j = -Math.floor(ry * Z); j <= ry * Z; j += 1) { const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (j / (ry * Z)) ** 2)) * Z) / Z; if (w > 0) ctx.fillRect(Math.round(x * Z) / Z - w, Math.round(y * Z) / Z + j / Z, w * 2, 1 / Z); } };

export const piePic = () => pic('pie', pie);

// ---------- keepy-uppy: the pelican ----------
/** Where the pelican has the ball, as shares of the ball's time in the air: it gulps it at the first and spits it out at the second. */
export const GULP = { in: 0.24, out: 0.45, reach: 0.24 };

/**
 * The pelican, in a gulp g { dir, left }: s is how far along the kick is (0 to 1, more once the
 * ball is caught or kicked on). It glides in behind the ball, flaps along with its beak full, spits, and
 * flies off the way it was going. (bx, bh): the ball's place and height on screen.
 */
export function drawPelican(ctx, t, g, s, bx, by) {
  const before = Math.max(0, GULP.in - s) / GULP.reach; const after = Math.max(0, s - GULP.out);
  const x = g.x0 != null && s > GULP.out ? g.x0 + g.dir * after * 130 : bx - g.dir * (before * 90 + 8);
  const y = g.y0 != null && s > GULP.out ? g.y0 - after * 170 : by - before * 26 + 1;
  if (s <= GULP.out) { g.x0 = bx - g.dir * 8; g.y0 = by + 1; }
  const full = s >= GULP.in && s < GULP.out;
  const c = pic(`pel${Math.floor(t * (full ? 12 : 7)) % 2}`, () => pelican(`fly${Math.floor(t * (full ? 12 : 7)) % 2}`));
  // (its beak is on the same row of both pictures, the wings above or below it)
  const down = Math.floor(t * (full ? 12 : 7)) % 2;
  if (full) { // its pouch hangs down, round with the ball in it, and wobbles
    const px = x + g.dir * 7; const py = y + 1.5 + Math.round(Math.sin(t * 22)) * 0.5;
    oval(ctx, px, py, 6, 5, '#4a3844'); oval(ctx, px, py, 5.5, 4.5, '#c8702c'); oval(ctx, px - 0.5, py - 0.5, 4.5, 3.5, '#f0a03c'); oval(ctx, px - 2, py, 1.5, 1, '#ffd25a');
  }
  stand(ctx, c, x, y + (down ? 4 : 1), g.dir < 0, 1);
  if (s >= GULP.out && s < GULP.out + 0.1) { // ptooey
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 5; i += 1) ctx.fillRect(Math.round(x + g.dir * (13 + i * 1.5 + after * 60)), Math.round(y - 2 + ((i * 7) % 5)), 1, 1);
  }
}

// ---------- hockey: the iguana ----------
// Cold and stiff on its back: pale belly up, legs in the air, its green sides gone bluish, its tail out straight.
const STIFF = [
  '....k.k........k.k......',
  '....kGk........kGk......',
  '....kgk........kgk......',
  '....kgGk......kGgk......',
  '..kkkkGgkkkkkkgGkkk.....',
  '.kGGgBBBBBBBBBBBBGGkkk..',
  'kGekgGbBbBbBbBbBgGgdgGkk',
  'kGGgGgggggggggggggdgdgdk',
  '.kkkdddddddddddddkkkkkk.',
  '....ksksksksksksk.......',
];
const COLD = { k: '#1f3a44', g: '#4f9a6c', G: '#7cc88a', d: '#35705c', B: '#f2fbff', b: '#b4d4e6', e: '#ffffff', s: '#e8963c' };
const stiffIguana = () => {
  const c = document.createElement('canvas'); c.width = STIFF[0].length; c.height = STIFF.length; const x = c.getContext('2d');
  STIFF.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') { x.fillStyle = COLD[ch]; x.fillRect(i, j, 1, 1); } }));
  return c;
};
/** An iguana that falls out of a palm: o { x, y, land, up, whackAt }. Its shadow grows, it lands on its back, wakes, and runs off. */
export function drawIguana(ctx, t, o, H = 90) {
  const left = o.land - t;
  if (left > 0) {
    const k = Math.min(1, 1 - left / o.warn);
    oval(ctx, o.x, o.y, 2 + 6 * k, 1 + 2.5 * k, `rgba(27,20,48,${0.18 + 0.3 * k})`);
    if (left < 0.45) stand(ctx, pic('igH', () => iguana('hang')), o.x, o.y - (left / 0.45) * H, Math.floor(t * 14) % 2 > 0, 1);
    return;
  }
  oval(ctx, o.x + o.run, o.y + 0.5, t < o.up ? 12 : 9, 2.5, 'rgba(27,20,48,0.4)');
  if (t < o.up) {
    const hit = t - o.whackAt; const squash = -left < 0.12;
    const jig = hit < 0.35 ? Math.round(Math.sin(hit * 50)) : 0;
    stand(ctx, pic('igS', stiffIguana), o.x + jig, o.y + (squash ? 2 : 1), false, 1);
    // stars go round its head
    for (let i = 0; i < 3; i += 1) { const a = t * 5 + i * 2.1; ctx.fillStyle = i % 2 ? '#fff3bf' : '#ffd43b'; ctx.fillRect(Math.round((o.x - 7 + Math.cos(a) * 5) * Z) / Z, Math.round((o.y - 9 + Math.sin(a) * 2) * Z) / Z, 1, 1); }
    if (hit < 0.3) { ctx.fillStyle = '#ffffff'; for (let i = 0; i < 6; i += 1) { const a = i * 1.05; ctx.fillRect(Math.round(o.x + 11 + Math.cos(a) * (2 + hit * 18)), Math.round(o.y - 2 + Math.sin(a) * (2 + hit * 12)), 1, 1); } }
    return;
  }
  const f = Math.floor(t * 12) % 2;
  stand(ctx, pic(`igW${f}`, () => iguana(`walk${f}`)), o.x + o.run, o.y + 1, o.dir < 0, 1);
}

// ---------- football: the roosters ----------
/** A rooster: r { x, y, face, mad (until when it chases somebody) }. */
export function drawRooster(ctx, t, r) {
  const mad = t < r.mad; const f = Math.floor(t * (mad ? 14 : 5)) % 2; const crow = !mad && t < r.crow;
  const pose = crow ? 'crow' : r.walking || mad ? `r${f}` : 'r0';
  oval(ctx, r.x, r.y, 4, 1, 'rgba(20,40,20,0.3)');
  stand(ctx, pic(pose, () => chicken(pose)), r.x, r.y + 0.5 - (mad && f ? 1 : 0), r.face < 0);
  if (mad) { // feathers fly, and it is cross
    ctx.fillStyle = '#e03131'; ctx.fillRect(Math.round(r.x + r.face * 3), Math.round(r.y - 10), 1, 2); ctx.fillRect(Math.round(r.x + r.face * 3), Math.round(r.y - 7.5), 1, 0.5);
    for (let i = 0; i < 3; i += 1) { const u = (t * 1.6 + i / 3) % 1; ctx.fillStyle = i % 2 ? '#f8b45a' : '#fff6e0'; ctx.fillRect(Math.round(r.x - r.face * (3 + u * 9)), Math.round(r.y - 4 - Math.sin(u * 3.1) * 5 + i), 1, 0.5); }
  }
}

// ---------- tag: the hammocks ----------
/** Seconds a hammock swings a buddy back before it lets go, and how far it flings (pixels). */
export const HAMMOCK = { hold: 0.5, back: 7, fling: 56, air: 0.6, wait: 2.2 };
const STRIPES = ['#ff8a8a', '#fff4e0', '#5cc8c8', '#fff4e0', '#ffc84a', '#fff4e0'];
/** A hammock between two short palm posts, its middle at (x, y); pull: how far it is swung to one side (pixels, -7 to 7). */
export function drawHammock(ctx, x, y, pull, load, t) {
  const px = (col, a, b, w = 0.5, h = 0.5) => { ctx.fillStyle = col; ctx.fillRect(Math.round(a * Z) / Z, Math.round(b * Z) / Z, w, h); };
  const R = 13; const sway = pull || Math.sin(t * 1.5 + x) * 0.7;
  oval(ctx, x + sway * 0.6, y + 1, 9, 2, 'rgba(24,60,60,0.3)');
  // the cloth: rows of stripes that hang in a curve between the posts
  const sag = load ? 6 : 4;
  for (let i = -R * Z + 6; i <= R * Z - 6; i += 1) {
    const u = i / (R * Z - 6); const drop = sag * (1 - u * u); const a = x + i / Z + sway * (1 - u * u);
    const top = y - 9 + drop; const tall = 1 + 3 * Math.sqrt(1 - u * u * 0.96);
    px('#5c4260', a, top - 0.5); px('#5c4260', a, top + tall);
    for (let j = 0; j < tall; j += 0.5) { const st = STRIPES[Math.floor((i + R * Z) / 4) % 6]; px(j < 0.5 ? '#ffffff' : st, a, top + j); if (j > tall - 1) px('rgba(92,66,96,0.35)', a, top + j); }
  }
  for (const s of [-1, 1]) {
    const cx = x + s * R;
    for (let k = 0; k < 6; k += 1) px('#f8ead0', cx - s * (0.5 + k / Z), y - 9.5 + (k / 6) * 0.9); // the rope
    oval(ctx, cx, y + 0.5, 2.5, 1, 'rgba(24,60,60,0.35)');
    for (let k = 0; k < 13 * Z; k += 1) { // a post cut from a palm's trunk, ringed, lit from the left
      const yy = y - k / Z; const ring = k % 5 === 0;
      px('#42262e', cx - 2, yy); px(ring ? '#925848' : '#d8a07c', cx - 1.5, yy); px(ring ? '#6a3c3a' : '#b87a5c', cx - 1, yy, 1); px(ring ? '#6a3c3a' : '#b87a5c', cx, yy, 1); px('#925848', cx + 1, yy); px('#42262e', cx + 1.5, yy);
    }
    px('#42262e', cx - 1.5, y - 13, 3); px('#f0c49c', cx - 1.5, y - 12.5, 2.5);
  }
}
