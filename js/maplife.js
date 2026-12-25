// Things that move in the village: fish (sealife.js), aliens and a rocket, an erupting volcano, a
// dragon and a knight (castlelife.js), a unicorn (rainbowlife.js), flying saucers, the rainforest's
// sloth, toucan, monkey and jaguar, the Forest Village's ducks, birds, butterflies and deer (meadowlife.js). Drawn
// on a canvas of their own over the land, with the same pixel size as the map. Events
// happen where the kid is looking.

import { sounds, setRain } from './fx.js';
import { duckMusic } from './music.js';
import { upscale, thinOutline } from './upscale.js';
import { fjordLife } from './fjordlife.js';
import { westLife } from './westlife.js';
import { zionLife } from './zionlife.js';
import { keysLife } from './keyslife.js';
import { pirateLife } from './piratelife.js';
import { meadowLife } from './meadowlife.js';
import { seaLife } from './sealife.js';
import { castleLife } from './castlelife.js';
import { unicornLife } from './rainbowlife.js';
import { jaguarFrames, toucanFrames, toucanGeo } from './jungleart.js';
import { spaceLife } from './spacelife.js';
import { saucerLife } from './galaxylife.js';
import { volcanoLife } from './volcanolife.js';
import { nightPixels } from './nightfx.js';

const OUT = '#2a1838';
const FPS = 12.5;
const FRAME = 1000 / FPS;

// ---------- sprites ----------
// Drawn one art pixel to one map pixel, so they match the map and the buddies. Each grid is
// the fill only: `sprite()` pads the rows and wraps the shape in a dark outline (K inside a grid
// is an outline pixel too, . is see-through).

export function sprite(rows, outline = true) {
  const w = Math.max(...rows.map((r) => r.length));
  const g = rows.map((r) => r.padEnd(w, '.'));
  if (!outline) return g;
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
/** The same grid with some rows swapped out, starting at row `from`. */
const swap = (rows, from, repl) => rows.map((r, i) => (i >= from && i < from + repl.length ? repl[i - from] : r));

export const BANG2 = sprite(['y.y', 'y.y', 'y.y', '...', 'y.y']);

// Volcano villagers in tiki masks: M mask, m its shade, e eye, t teeth, g/y/r feathers,
// b skin, G grass skirt. They wave their arms over their heads when the volcano blows.
const TIKI_BODY = [
  '..g.y.g',
  '..gyryg',
  '..MMMMM',
  '.MMMMMMM',
  '.MeKMeKM',
  '.MMMmMMM',
  '.MtttttM',
  '.MKKKKKM',
  '..mmmmm',
  '...bbb',
  '..bbbbb',
  '.b.bbb.b',
  '..GGGGG',
  '.GGGGGGG',
  '...b.b',
  '...b.b',
  '..bb.bb',
];
// Beach crabs, half a buddy wide: l the light on the shell and claw tips, r shell, d its shade,
// o a dark line of the shell's own color round it (no ink outline: at this size ink would
// swallow the eye stalks and the gaps between the claws), e p the eyes on their stalks.
// Claws open and shut, legs scuttle.
const CRAB_BODY = [
  'l.l.......l.l',
  'rrr..e.e..rrr',
  'odo..p.p..odo',
  '.od.lllll.do.',
  '..orrrrrrro..',
  '..odddddddo..',
  '.d.ooooooo.d.',
  'd..d.....d..d',
];
const CRAB_CLAWS_SHUT = ['.l.........l.', 'lrr..e.e..rrl'];
export const CRAB = [CRAB_BODY, swap(CRAB_BODY, 6, ['d..ooooooo..d', '.d.d.....d.d.'])].map((b) => [sprite(b, false), sprite(swap(b, 0, CRAB_CLAWS_SHUT), false)]);
export const TIKI = sprite(TIKI_BODY);

// The family party (mapParty): for a few seconds every critter bounces and sways
// to the same beat, with little hearts popping up over the bigger ones.
let partyUntil = 0;
let partyFrame = 0;
/** Make every critter on the map dance for ms. */
export function mapParty(ms) {
  partyUntil = performance.now() + ms;
}
const partyOn = () => performance.now() < partyUntil;
/** Is everyone dancing (their sprites hop and sway: draw())? */
export const partying = partyOn;
const HEART = sprite(['r.r', 'rrr', '.r'], false);

/**
 * Where a w x h sprite at (x0, y0) is drawn now, in whole pixels. At the family party it hops on
 * every beat and sways, and a little heart pops up over the bigger ones (drawn here), or over a
 * small one that asks for it (heart).
 */
export function partyAt(ctx, x0, y0, w, h, heart = h >= 9 && w >= 9) {
  let x = Math.round(x0);
  let y = Math.round(y0);
  if (partyOn()) {
    const f = partyFrame;
    y -= Math.round(Math.abs(Math.sin((f * Math.PI) / 4)) * 4); // a hop on every beat
    x += f % 8 < 4 ? 1 : -1; // and a sway
    if (heart && f % 6 < 4) {
      const hx = x + Math.floor(w / 2) - 1 + ((f >> 1) % 3) - 1;
      const hy = y - 6 - (f % 6);
      for (const [dy, r] of HEART.entries()) for (let i = 0; i < r.length; i += 1) if (r[i] === 'r') { ctx.fillStyle = '#ff6b9a'; ctx.fillRect(hx + i, hy + dy, 1, 1); }
    }
  }
  return [x, y];
}

export function draw(ctx, x0, y0, rows, pal, flip = false, heart = undefined) {
  const [x, y] = partyAt(ctx, x0, y0, partyOn() ? Math.max(...rows.map((r) => r.length)) : 0, rows.length, heart);
  // on a fine canvas (see startMapLife) the sprite is smoothed to half-size pixels
  const n = ctx.fine || 1;
  const g = n > 1 ? thinOutline(upscale(rows, n), n - 1) : rows;
  const u = 1 / n;
  g.forEach((r, yy) => {
    for (let i = 0; i < r.length; i += 1) {
      const ch = r[i];
      if (ch === '.') continue;
      const c = ch === 'K' ? OUT : pal[ch];
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(x + (flip ? r.length - 1 - i : i) * u, y + yy * u, u, u);
    }
  });
}
/** A round pixel puff, for smoke and fire. */
export function puff(ctx, cx, cy, r, c, edge) {
  const x0 = Math.round(cx);
  const y0 = Math.round(cy);
  const rr = Math.max(0.5, r);
  for (let dy = -Math.ceil(rr) - 1; dy <= Math.ceil(rr) + 1; dy += 1) {
    for (let dx = -Math.ceil(rr) - 1; dx <= Math.ceil(rr) + 1; dx += 1) {
      const d = Math.hypot(dx, dy);
      if (d <= rr + 0.3) ctx.fillStyle = c;
      else if (edge && d <= rr + 1.3) ctx.fillStyle = edge;
      else continue;
      ctx.fillRect(x0 + dx, y0 + dy, 1, 1);
    }
  }
}
const rand = (a, b) => a + Math.random() * (b - a);

// ---------- the actors, one set per theme ----------


/**
 * Little crabs scuttle about the beach. Tap the sand and any crab that is fairly close runs over,
 * snapping its claws, for a couple of seconds, then wanders slowly back to its own spot.
 */
function crabLife(m) {
  const crabs = [];
  const shells = [{ r: '#fa5252', l: '#ff8787', d: '#c92a2a', o: '#7a1a2a' }, { r: '#fd7e14', l: '#ffa94d', d: '#d9480f', o: '#7a2e12' }, { r: '#e64980', l: '#f783ac', d: '#a61e4d', o: '#6a1436' }];
  const n = Math.max(4, Math.floor(m.ah / 55));
  for (let i = 0; i < n; i += 1) {
    const spot = m.openSpot({ top: (i * m.ah) / n + 10, bottom: ((i + 1) * m.ah) / n - 10 });
    if (spot) crabs.push({ x: spot.x, y: spot.y, home: { ...spot }, tx: spot.x, ty: spot.y, rush: 0, rest: Math.floor(rand(0, 40)), pal: { ...shells[i % shells.length], e: '#ffffff', p: OUT } });
  }
  const W = CRAB[0][0][0].length;
  const H = CRAB[0][0].length;
  const REACH = 75; // how far away a crab will notice a tap, in map pixels
  return {
    where: () => (crabs[0] ? { x: crabs[0].x + W / 2, y: crabs[0].y + H / 2 } : { x: m.aw / 2, y: 60 }),
    poke(x, y) {
      let any = false;
      // in the village the tap has to be on a crab (a tap on the sand walks the buddy)
      if (m.pokeNear && !crabs.some((c) => Math.hypot(c.x + W / 2 - x, c.y + H / 2 - y) < 14)) return false;
      for (const c of crabs) {
        if (Math.hypot(c.x + W / 2 - x, c.y + H / 2 - y) > REACH) continue;
        c.rush = Math.round(FPS * 2);
        // stop next to the tap, not all on top of each other
        c.tx = x - W / 2 + rand(-8, 8);
        c.ty = y - H / 2 + rand(-5, 5);
        any = true;
      }
      return any;
    },
    step() {
      // walk too close to a crab and it chases the buddy off (then waits a while before it does it again)
      const b = m.buddy?.();
      for (const c of crabs) {
        if (c.cool > 0) c.cool -= 1;
        if (!b) continue;
        if (c.chase > 0) {
          c.chase -= 1;
          c.tx = b.x - W / 2 + (c.x + W / 2 < b.x ? -6 : 6); c.ty = b.y - H + 1;
          if (c.chase === 0) { c.tx = c.home.x; c.ty = c.home.y; c.rest = 0; }
        } else if (!c.rush && !(c.cool > 0) && Math.hypot(c.x + W / 2 - b.x, c.y + H / 2 - (b.y - 3)) < 22) {
          if (m.flee?.(c.x + W / 2, c.y + H / 2)) { c.chase = Math.round(FPS * 2); c.cool = Math.round(FPS * 10); }
        }
      }
      for (const c of crabs) {
        if (c.chase > 0) {
          const dx = c.tx - c.x; const dy = c.ty - c.y; const d = Math.hypot(dx, dy);
          c.moving = d >= 0.5;
          if (d <= 3.2) { c.x = c.tx; c.y = c.ty; } else { c.x += (dx / d) * 3.2; c.y += (dy / d) * 3.2; }
          continue;
        }
        if (c.rush > 0) {
          c.rush -= 1;
          if (c.rush === 0) { c.tx = c.home.x; c.ty = c.home.y; c.rest = 0; } // and home again
        } else if (Math.hypot(c.tx - c.x, c.ty - c.y) < 0.5) {
          // potter about near home: a few steps sideways, a rest
          if (c.rest > 0) c.rest -= 1;
          else { c.tx = c.home.x + rand(-14, 14); c.ty = c.home.y + rand(-3, 3); c.rest = Math.floor(rand(20, 70)); }
        }
        const speed = c.rush > 0 ? 2.4 : 0.4;
        const dx = c.tx - c.x;
        const dy = c.ty - c.y;
        const d = Math.hypot(dx, dy);
        c.moving = d >= 0.5;
        if (d <= speed) { c.x = c.tx; c.y = c.ty; } else { c.x += (dx / d) * speed; c.y += (dy / d) * speed; }
      }
    },
    draw(ctx, frame) {
      for (const c of crabs) {
        const busy = c.rush > 0 || c.chase > 0;
        const legs = c.moving && (busy ? frame % 2 : Math.floor(frame / 2) % 2) ? 1 : 0;
        const snap = busy ? frame % 2 : Math.floor(frame / 8) % 4 === 0 ? 1 : 0;
        draw(ctx, c.x, c.y - (busy && frame % 2 ? 1 : 0), CRAB[legs][snap], c.pal, false, true); // small, but they get the party's heart
        if (c.rush > 0 && !c.moving && frame % 2) {
          // snip snip
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(Math.round(c.x) - 1, Math.round(c.y) - 2, 1, 1);
          ctx.fillRect(Math.round(c.x) + W, Math.round(c.y) - 2, 1, 1);
        }
      }
    },
  };
}

// ---------- the rainforest ----------

// The sloth hangs under a vine, moving right: a fur, A shade, m face, e eye stripes, n nose, c claws.
const SLOTH_BODY = [
  '..c....c.....c....c',
  '..a....a.....a....a',
  '..aa...a.....aa...a',
  '...aa.aa......aa.aa',
  '....aaaaaaaaaaaaaaa',
  '...aaaaaaaaaaaaaaaaa',
  '..AaaaaaaaaaammmmmmA',
  '..AAaaaaaaaaammmmmmmm',
  '...AAAAaaaaaaeKemmeKe',
  '.......AAAAAAeeemmeee',
  '.............mmmnnmmm',
  '..............mKmmKm',
  '...............mKKm',
];
const SLOTH = sprite(SLOTH_BODY);
// the other two arms reach forward, hand over hand
const SLOTH_REACH = sprite(swap(SLOTH_BODY, 0, ['....c....c.....c....c', '....a....a.....a....a', '...aa....a.....aa...a', '...aa...aa.....aa..aa']));
// lets go with the front arm to wave (slowly)
export const SLOTH_WAVE = [
  sprite(swap(SLOTH_BODY, 0, ['..c....c.....c.......c', '..a....a.....a......a', '..aa...a.....aa....a', '...aa.aa......aa.aa'])),
  sprite(swap(SLOTH_BODY, 0, ['..c....c.....c', '..a....a.....a', '..aa...a.....aa.....ac', '...aa.aa......aa.aaa'])),
];

const ANGRY = sprite(['rr.rr', 'r...r', '.....', 'r...r', 'rr.rr']);
const BANANA = sprite(['y', 'yy', '.yy', '.yyy', '..yyyg'], true);

// The monkey (front on): f fur, F shade, t face and hands, b belly.
const MONKEY_BODY = [
  '....ffff',
  '..ffffffff',
  '.tftttttft',
  '.tftKttKtft',
  '..fttttttf',
  '...ftFFtf',
  '....ffff',
  '..ffbbbbff',
  '.ff.bbbb.ff..f',
  '.t..bbbb..t...f',
  '...ffffff....f',
  '...ff..ff...f',
  '...tt..tt',
];
const MONKEY = sprite(MONKEY_BODY);
const MONKEY_EAT = sprite(swap(MONKEY_BODY, 7, ['..ffbbbbfft', '.ff.bbbb.f..f', '.t..bbbb.....f']));
// arm up, shaking a fist (two frames)
const MONKEY_FIST = [
  sprite(swap(MONKEY_BODY, 0, ['....ffff....t', '..ffffffff..f', '.tftttttft.f', '.tftKttKtftf', '..fttttttff', '...ftKKtf', '....ffff', '..ffbbbbf', '.ff.bbbb.....f', '.t..bbbb......f'])),
  sprite(swap(MONKEY_BODY, 0, ['....ffff...t', '..ffffffff.f', '.tftttttftf', '.tftKttKtff', '..fttttttf', '...ftKKtf', '....ffff', '..ffbbbbf', '.ff.bbbb.....f', '.t..bbbb......f'])),
];
const MONKEY_RUN = [
  sprite(swap(MONKEY_BODY, 10, ['...ffffff....f', '..ff....ff..f', '..tt.....tt'])),
  sprite(swap(MONKEY_BODY, 10, ['...ffffff....f', '....ff.ff...f', '....tt.tt'])),
];
// both arms up: hooray (or hiding under the leaf with a shiver)
const MONKEY_YAY = sprite(swap(MONKEY_BODY, 0, ['t...ffff...t', 'f.ffffffff.f', 'ftftttttftf', '.tftKttKtf', '..fttttttf', '...fttttf', '....ffff', '...fbbbbf', '....bbbb.....f', '....bbbb......f']));
// dancing (and singing) in the rain: one arm up, both up, the other arm up
export const MONKEY_DANCE = [
  sprite(swap(MONKEY_BODY, 0, ['t...ffff', 'f.ffffffff', 'ftftttttft', '.tftKttKtft', '..fttttttf', '...ftFFtf', '....ffff', '...fbbbbff', '....bbbb.ff..f', '....bbbb..t...f'])),
  sprite(swap(MONKEY_BODY, 0, ['t...ffff...t', 'f.ffffffff.f', 'ftftttttftf', '.tftKttKtf', '..fttttttf', '...ftFFtf', '....ffff', '...fbbbbf', '....bbbb.....f', '....bbbb......f'])),
  sprite(swap(MONKEY_BODY, 0, ['....ffff...t', '..ffffffff.f', '.tftttttftf', '.tftKttKtf', '..fttttttf', '...ftFFtf', '....ffff', '..ffbbbbf', '.ff.bbbb.....f', '.t..bbbb......f'])),
];
// a music note: s stem
export const NOTE = sprite(['.ss', '.s.s', '.s', 'ss', 'ss']);

// Things that come over the waterfall: a log, a coconut, a capybara in a rubber ring.
const LOG = [sprite(['bbbbbbbbbbbB', 'BbBbbbBbbbbB', 'bbbbbbbbbbbB']), sprite(['bbB', 'bbB', 'bBb', 'bbB', 'bbB', 'Bbb', 'bbB'])];
const COCONUT = sprite(['.cc.', 'cKcc', 'cccc', '.cc.']);
// c fur, C shade, n nose, e eye, r/w the ring
const CAPY_BODY = [
  '......cc.cc',
  '.....ccccccc',
  '....cccKcccccc',
  '....cccccccnnn',
  '.....ccccccnnn',
  '..rrwwrrrwwrr',
  '.rrwwrrrwwrrrr',
  '..rrwwrrrwwrr',
];
export const CAPY_CALM = sprite(CAPY_BODY);
const CAPY_EEK = sprite(swap(CAPY_BODY, 1, ['.....cceeccc', '....cceKeccccc', '....cceeecccnn', '.....cccccccKn']));
const CAPY_FALL = sprite(['....c.cc.cc.c', '...c.ccccccc.c', '....cceKeccccc', '....cceeecccnn', '.....ccccccccK', '..rrwwrrrwwrr', '.rrwwrrrwwrrrr', '..rrwwrrrwwrr']);

/**
 * The rainforest: a sloth takes a whole minute to cross on a vine (tap it for a slow wave), a toucan
 * steals the monkey's banana (tap it to make it drop it), a rain shower sends everyone under the
 * jaguar's leaf, and now and then something comes over the waterfall.
 */
/**
 * The village's vines: thick twisted lianas slung across the jungle, leafy, with strands and the odd
 * flower hanging from them and their shadow on the floor. Drawn once onto a canvas of their own.
 */
function lianas(aw, ah, vines, vineY) {
  const c = document.createElement('canvas'); c.width = aw; c.height = ah;
  const g = c.getContext('2d');
  const px = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  const LEAF = ['#1f5a2a', '#2f7a32', '#4fa83a', '#8fd45a'];
  const leaf = (x, y, dir, k) => {
    // a little pointed leaf, hanging down to one side
    const pts = [[0, 0, 1], [dir, 0, 2], [0, 1, 1], [dir, 1, 2], [dir * 2, 1, 2], [dir, 2, 1], [dir * 2, 2, 1]];
    for (const [dx, dy, i] of pts) px(x + dx, y + dy, LEAF[i + (k > 0.6 ? 1 : 0)]);
    px(x + dir * 3, y + 3, LEAF[0]);
  };
  for (const v of vines) {
    // its shadow on the floor, below and to the right
    g.fillStyle = 'rgba(8,16,20,0.2)';
    for (let x = 0; x < aw; x += 1) g.fillRect(x + 3, vineY(v, x) + 6, 1, 2);
  }
  for (const v of vines) {
    for (let x = 0; x < aw; x += 1) {
      const y = vineY(v, x);
      // two strands twisted round each other
      const seg = Math.floor((x + v) / 4) % 2;
      px(x, y - 1, '#2a2a1a');
      px(x, y, seg ? '#a08a48' : '#7a6830');
      px(x, y + 1, seg ? '#5a4a22' : '#7a6830');
      px(x, y + 2, '#22201a');
      if ((x + v) % 4 === 0) { px(x, y, '#5a4a22'); px(x, y + 1, '#a08a48'); }
    }
    // leaves along it, and now and then a strand hanging down with leaves and a flower
    for (let x = 2; x < aw - 4; x += 5 + Math.floor(hash(x, v) * 5)) {
      const k = hash(v, x); const y = vineY(v, x);
      if (k < 0.5) leaf(x, y + 2, k < 0.25 ? 1 : -1, hash(x, 3));
      else leaf(x, y - 3, k < 0.75 ? 1 : -1, hash(x, 4));
    }
    for (let x = 20 + Math.floor(hash(v, 1) * 30); x < aw - 10; x += 34 + Math.floor(hash(x, v) * 40)) {
      const len = 5 + Math.floor(hash(x, v + 1) * 12); const y0 = vineY(v, x) + 2;
      for (let k = 0; k < len; k += 1) {
        const sx = x + Math.round(Math.sin(k / 3 + x) * 0.7);
        px(sx, y0 + k, k % 5 === 4 ? '#2f7a32' : '#5a6a2a');
        if (k % 4 === 2) leaf(sx, y0 + k, k % 8 === 2 ? 1 : -1, hash(x, k));
      }
      if (hash(x, 9) > 0.55) {
        const fc = hash(x, 10) > 0.5 ? ['#ff6a8a', '#ffd0dc'] : ['#ff9a3a', '#ffe08a'];
        const fy = y0 + len;
        px(x - 1, fy, fc[0]); px(x + 1, fy, fc[0]); px(x, fy + 1, fc[0]); px(x, fy - 1, fc[0]); px(x, fy, fc[1]);
      }
    }
  }
  return c;
}

function jungleLife(m) {
  let fall = m.falls;
  // vines to hang from, kept clear of the river and the waterfall
  const vines = m.vines ? [...m.vines] : [];
  if (!m.vines) for (let y = 84; y < m.ah - 60; y += 230) {
    const yy = fall && Math.abs(y - fall.base) < 60 ? fall.base + (y < fall.base ? -60 : 60) : y;
    if (yy > 60 && yy < m.ah - 60) vines.push(yy);
  }
  if (!vines.length) vines.push(Math.round(m.ah / 3));
  const vineY = (v, x) => v + Math.round(Math.sin((Math.PI * Math.max(0, Math.min(m.aw, x))) / m.aw) * 7);
  const SW = SLOTH[0].length;
  const MW = MONKEY[0].length;
  const MH = MONKEY.length;
  // the toucan (jungleart.js): TW the width of its picture (which has room for its wings); c.x, c.y the top
  // left of the bird itself (T.body in the picture)
  const T = toucanGeo();
  const TW = T.w;
  const BW = BANANA[0].length;
  /** Where a banana in the toucan's bill is drawn (it hangs from under the bill, near the tip). */
  const billBanana = (c) => {
    const face = c.dir < 0 ? 0 : 1; const b = T.bill[face];
    return { x: c.x - T.body.x + b.x - (face ? 1 : BW - 2), y: c.y - T.body.y + b.y - 1 };
  };
  // the jaguar's spot: the middle of it, and the ground under its paws (as the old lying jaguar's were)
  const jagMid = () => jag.x + 14;
  const jagGround = () => jag.y + 16;
  /** The jaguar's picture this frame (jungleart.js), and where it goes (x, y: its top left). */
  const jagLook = (frame) => {
    const J = jaguarFrames();
    const P = jag.mode === 'leaf' ? J.sit : jag.mode === 'shake' ? J.stand : Math.floor(frame / 10) % 3 === 0 ? J.flick : J.sleep;
    const shake = jag.mode === 'shake' ? (frame % 2 ? 1 : -1) : 0;
    return { ...P, x: jagMid() - Math.floor(P.w / 2) + shake, y: jagGround() + 1 - P.h };
  };
  // the jaguar naps near the top of the map, and the monkey lives nearby
  // between the first vine and the next (clear of the sloth)
  const jag = { ...(m.openSpot({ top: vines[0] + 26, bottom: Math.min(m.ah - 40, vines[0] + 120) }) || { x: m.wall + 4, y: vines[0] + 30 }), mode: 'nap', t: 0 };
  const mHome = m.openSpot({ top: Math.max(vines[0] + 22, jag.y - 30), bottom: jag.y + 50 }) || { x: Math.min(m.aw - m.wall - 16, jag.x + 30), y: jag.y + 4 };
  const monkey = { x: mHome.x, y: mHome.y, home: mHome, mode: 'eat', t: 0, dir: 1, banana: true };
  const s = {
    sloth: null, nextSloth: 600,
    toucan: null, nextToucan: 6000, banana: null,
    rain: null, nextRain: 40000, drops: [], splash: [],
    things: [], nextThing: 2500, capyOdds: 0.3,
  };
  const MONKEY_FURS = [{ f: '#8b5a2b', F: '#e8590c', t: '#f1c27d', b: '#d9a066' }, { f: '#6e4b2a', F: '#e8590c', t: '#e9b97a', b: '#c8935a' }, { f: '#a0612f', F: '#e8590c', t: '#f6d09a', b: '#e2ae72' }];
  const pal = {
    sloth: { a: '#a68a64', A: '#7f6545', m: '#d8bf94', e: '#4a3220', n: '#3b2a1a', c: '#3b2a1a' },
    monkey: { f: '#8b5a2b', F: '#e8590c', t: '#f1c27d', b: '#d9a066' },
    banana: { y: '#ffe066', g: '#5c940d' },
    log: { b: '#8b5a2b', B: '#5c3a1e' },
    coconut: { c: '#7a4a26' },
    capy: { c: '#b07443', C: '#8b5a2b', n: '#5c3a1e', e: '#ffffff', r: '#ff6b6b', w: '#ffffff' },
  };
  const toward = (o, tx, ty, speed) => {
    const dx = tx - o.x; const dy = ty - o.y; const d = Math.hypot(dx, dy);
    if (d <= speed) { o.x = tx; o.y = ty; return true; }
    o.x += (dx / d) * speed; o.y += (dy / d) * speed;
    if (Math.abs(dx) > 0.5) o.dir = dx > 0 ? 1 : -1;
    return false;
  };
  const monkeyTo = (mode) => { monkey.mode = mode; monkey.t = 0; };
  const busy = () => s.toucan || s.rain;

  const stepSloth = (t, view) => {
    if (!s.sloth && t > s.nextSloth) {
      const mid = (view.top + view.bottom) / 2;
      const v = vines.reduce((a, b) => (Math.abs(b - mid) < Math.abs(a - mid) ? b : a), vines[0]);
      const dir = (s.lastDir || -1) * -1;
      s.lastDir = dir;
      s.sloth = { x: dir > 0 ? -SW : m.aw, v, dir, wave: 0, reach: 0 };
    }
    const k = s.sloth;
    if (!k) return;
    if (k.wave > 0) { k.wave -= 1; return; }
    // about a minute to get across, one slow hand at a time
    k.reach += 1;
    k.x += k.dir * ((m.aw + SW) / (FPS * 60)) * (Math.floor(k.reach / 15) % 2 ? 1.6 : 0.4);
    if (k.x < -SW - 2 || k.x > m.aw + 2) { s.sloth = null; s.nextSloth = t + rand(12000, 25000); }
  };

  const stepToucan = (t, view) => {
    if (!busy() && t > s.nextToucan && monkey.mode === 'eat') {
      const dir = monkey.x > m.aw / 2 ? -1 : 1;
      const y = Math.max(view.top + 6, monkey.y - 50);
      s.toucan = { x: dir > 0 ? -TW - 4 : m.aw + 4, y, dir, phase: 'in', t: 0, banana: false };
    }
    const c = s.toucan;
    if (!c) return;
    c.t += 1;
    const beak = () => billBanana(c);
    if (c.phase === 'in') {
      // swoop down to the banana in the monkey's hand: its bill's banana lands on the monkey's
      const at = billBanana({ x: 0, y: 0, dir: c.dir || 1 });
      if (toward(c, monkey.x + 9 - at.x, monkey.y + 8 - at.y, 2.4)) {
        c.phase = 'away'; c.banana = true; c.t = 0; c.base = c.y;
        monkey.banana = false; monkeyTo('shock');
      }
      c.dir = c.dir || 1;
    } else if (c.phase === 'away') {
      // off it goes with the banana, not too fast, so there is time to tap it
      c.x += c.dir * 1.2;
      c.y = c.base - Math.min(28, c.t * 0.6) + Math.sin(c.t / 3) * 2;
    } else if (c.phase === 'eek') {
      if (c.t > 14) { c.phase = 'cross'; c.t = 0; c.dir = -c.dir; }
    } else if (c.phase === 'cross') {
      // flaps off in a huff
      c.x += c.dir * 2.6; c.y -= 0.9;
    }
    if (c.x < -TW - 30 || c.x > m.aw + 30 || c.y < -30) {
      if (c.banana) monkeyTo('sulk');
      s.toucan = null; s.nextToucan = t + rand(25000, 40000);
    }
    c.beak = beak();
  };

  const stepMonkey = () => {
    monkey.t += 1;
    const c = s.toucan;
    if (s.rain && ['eat', 'home', 'sulk'].includes(monkey.mode)) monkeyTo('dance');
    switch (monkey.mode) {
      case 'shock': if (monkey.t > 10) monkeyTo('chase'); break;
      case 'chase':
        // runs after the toucan, shaking a fist
        if (c && c.banana) toward(monkey, Math.max(m.wall, Math.min(m.aw - m.wall - MW, c.x + TW / 2 - MW / 2)), monkey.home.y, 1.3);
        else if (!c) monkeyTo('sulk');
        break;
      case 'sulk': if (monkey.t > 30) monkeyTo('home'); break;
      case 'fetch':
        // to the dropped banana, then a little dance
        if (s.banana && !s.banana.landed) break;
        if (s.banana && toward(monkey, s.banana.x - 3, s.banana.y - MH + 4, 1.8)) { s.banana = null; monkey.banana = true; monkeyTo('yay'); }
        break;
      case 'yay': if (monkey.t > 30) monkeyTo('home'); break;
      case 'home':
        if (toward(monkey, monkey.home.x, monkey.home.y, 0.8)) {
          if (!monkey.banana && monkey.t > 60) monkey.banana = true; // finds another one
          if (monkey.banana) monkeyTo('eat');
        }
        break;
      case 'dance':
        // home first, then dance (and sing) until the rain stops
        if (!s.rain) { monkeyTo('home'); break; }
        toward(monkey, monkey.home.x, monkey.home.y, 1.5);
        break;
      default: break;
    }
    monkey.moving = ['chase', 'home', 'fetch', 'dance'].includes(monkey.mode);
  };

  const stepRain = (t, view) => {
    if (!s.rain && !s.toucan && t > s.nextRain) {
      s.rain = { t: 0, len: Math.round(FPS * 10) };
      sounds.thunder();
      // a troupe of monkeys swings into the trees on both sides, near where the kid is looking
      const n = m.aw > 140 ? 3 : 2;
      const mid = Math.max(view.top + 40, Math.min(view.bottom - 50, monkey.home.y));
      s.troupe = [];
      for (const side of [-1, 1]) {
        for (let i = 0; i < n; i += 1) {
          const x = side < 0 ? Math.max(1, Math.round(m.wall / 2) - 7) : Math.min(m.aw - 15, m.aw - Math.round(m.wall / 2) - 7);
          const y = Math.round(mid + (i - (n - 1) / 2) * 34 + (side < 0 ? 0 : 12));
          s.troupe.push({ side, x: side < 0 ? -18 - i * 10 : m.aw + 4 + i * 10, y, tx: x, out: side < 0 ? -20 : m.aw + 6, fur: MONKEY_FURS[(i * 2 + (side > 0 ? 1 : 0)) % MONKEY_FURS.length] });
        }
      }
    }
    for (const k of s.troupe || []) {
      const dest = s.rain ? k.tx : k.out;
      k.moving = Math.abs(dest - k.x) > 0.5;
      if (k.moving) k.x += Math.sign(dest - k.x) * Math.min(2.2, Math.abs(dest - k.x));
    }
    if (!s.rain && s.troupe?.every((k) => !k.moving)) s.troupe = null;
    const r = s.rain;
    jag.t += 1;
    if (r) {
      r.t += 1;
      if (jag.mode === 'nap' && r.t > 6) { jag.mode = 'leaf'; jag.t = 0; }
      const k = Math.min(1, r.t / 10, (r.len - r.t) / 10);
      r.k = Math.max(0, k);
      for (let i = 0; i < 9 * r.k; i += 1) s.drops.push({ x: rand(-10, m.aw), y: rand(view.top - 10, view.bottom), life: Math.floor(rand(3, 6)) });
      setRain(r.k);
      duckMusic(r.k);
      // the monkeys sing along: ooh ooh aah aah
      if (r.t % 48 === 14) sounds.monkeys();
      if (r.t >= r.len) { s.rain = null; setRain(0); duckMusic(0); s.nextRain = t + rand(80000, 140000); jag.mode = 'shake'; jag.t = 0; }
    } else if (jag.mode === 'shake' && jag.t > 14) { jag.mode = 'nap'; jag.t = 0; }
    for (const d of s.drops) { d.x += 1; d.y += 5; d.life -= 1; if (d.life === 0) s.splash.push({ x: d.x, y: d.y, life: 3 }); }
    for (const p of s.splash) p.life -= 1;
    s.drops = s.drops.filter((d) => d.life > 0);
    s.splash = s.splash.filter((p) => p.life > 0);
  };

  const underBridge = (o) => fall && (fall.under ? fall.under(o.x + 6, o.y + 5) : o.x + 12 > fall.bridge[0] && o.x < fall.bridge[1]);
  const stepFalls = (t) => {
    if (!fall) return;
    if (t > s.nextThing) {
      s.nextThing = t + rand(6000, 12000);
      const capy = Math.random() < s.capyOdds;
      s.capyOdds = capy ? 0.15 : Math.min(0.5, s.capyOdds + 0.1);
      const kind = capy ? 'capy' : Math.random() < 0.6 ? 'log' : 'coconut';
      s.things.push({ kind, x: (fall.x0 + fall.x1) / 2 - 6, y: fall.lip - 6, vy: 0.3, phase: 'fall', t: 0 });
    }
    for (const o of s.things) {
      o.t += 1;
      if (o.phase === 'fall') {
        o.vy += 0.22; o.y += o.vy;
        if (o.y >= fall.base - 6) {
          o.phase = 'float'; o.t = 0;
          for (let i = 0; i < 10; i += 1) s.splash.push({ x: o.x + 6 + rand(-6, 6), y: fall.base - rand(0, 6), life: Math.floor(rand(3, 8)), big: true });
        }
      } else {
        // bob along down the river, under the bridge and away
        const wait = o.kind === 'capy' ? 16 : 0;
        const speed = o.t > wait ? (o.kind === 'capy' ? 0.3 : 0.4) : 0;
        if (fall.along) {
          // a river that winds down the village: follow it, by distance from the foot of the falls
          o.s = (o.s || 0) + speed;
          const p = fall.along(o.s);
          if (p) { o.x = p.x - 6; o.y = p.y - 5; } else o.gone = true;
        } else {
          o.x += fall.dir * speed;
          o.y = fall.wave(o.x + 6) - 5;
        }
      }
    }
    s.things = s.things.filter((o) => !o.gone && o.x > -20 && o.x < m.aw + 6);
  };

  // one dance for everyone, on the beat of the song (about 6 frames a beat): left, both, right, both
  const danceAt = (frame) => {
    const beat = Math.floor(frame / 6) % 4;
    return { look: MONKEY_DANCE[[0, 1, 2, 1][beat]], hop: beat % 2 && frame % 6 < 3 ? -2 : 0 };
  };

  const flow = (ctx, frame) => {
    if (!fall) return;
    // the falling water, streaking down, and foam where it lands
    for (let x = fall.x0; x <= fall.x1; x += 1) {
      for (let y = fall.lip + ((frame * 3 + x * 5) % 9); y < fall.base - 2; y += 9) {
        ctx.fillStyle = x % 3 ? '#e7f5ff' : '#ffffff';
        ctx.fillRect(x, y, 1, 3);
      }
    }
    const foam = Math.max(5, Math.round((fall.x1 - fall.x0) / 2.2) + 1);
    for (let i = 0; i < foam; i += 1) puff(ctx, fall.x0 + 0.5 + i * 2.2, fall.base - 1 + ((frame + i) % 3 === 0 ? -1 : 0), 1.4 + ((frame + i) % 2) * 0.5, '#ffffff');
  };

  return {
    s, jag, monkey, fall, vines,
    // off the map (or the app hidden): the rain goes quiet; the next step brings it back if it is still raining
    quiet() { setRain(0); duckMusic(0); },
    /** Who is about (for tests): the jaguar (its picture's box and what it is up to), the toucan (the bird's box, and the banana in its bill), the monkey. */
    about: () => {
      const J = jagLook(1);
      const c = s.toucan;
      return {
        jaguar: { x: J.x, y: J.y, w: J.w, h: J.h, mode: jag.mode },
        toucan: c && { x: c.x, y: c.y, w: TW, h: 8, phase: c.phase, dir: c.dir, banana: c.banana ? billBanana(c) : null },
        monkey: { x: monkey.x, y: monkey.y, w: MW, h: MH, mode: monkey.mode, banana: monkey.banana },
        dropped: s.banana && { x: s.banana.x, y: s.banana.y, landed: s.banana.landed },
        rain: Boolean(s.rain),
      };
    },
    where: () => (s.toucan ? { x: s.toucan.x + TW / 2, y: s.toucan.y + 4 } : s.sloth ? { x: s.sloth.x + SW / 2, y: vineY(s.sloth.v, s.sloth.x) + 6 } : { x: monkey.x, y: monkey.y }),
    poke(x, y) {
      const c = s.toucan;
      const pad = 8;
      if (c && c.banana && c.phase === 'away' && x > c.x - pad && x < c.x + TW + pad && y > c.y - pad && y < c.y + 8 + pad) {
        // EEK! It drops the banana, and the monkey runs to get it
        c.phase = 'eek'; c.t = 0; c.banana = false;
        sounds.squeak?.();
        s.banana = { x: c.beak.x, y: c.beak.y, vy: 0, ground: monkey.home.y + MH - 5, landed: false };
        monkeyTo('fetch');
        return true;
      }
      const k = s.sloth;
      if (k && !k.wave) {
        const ky = vineY(k.v, k.x + SW / 2);
        if (x > k.x - 6 && x < k.x + SW + 6 && y > ky - 6 && y < ky + 20) { k.wave = Math.round(FPS * 6); return true; }
      }
      return false;
    },
    step(t, view) {
      fall = m.falls; // the map may have been redrawn at a new size
      stepSloth(t, view);
      stepToucan(t, view);
      stepMonkey();
      stepRain(t, view);
      stepFalls(t);
      const b = s.banana;
      if (b && !b.landed) { b.vy += 0.3; b.y += b.vy; if (b.y >= b.ground) { b.y = b.ground; b.landed = true; } }
    },
    draw(ctx, frame) {
      // vines across the map, with leaves (the village's are leafy lianas, drawn once)
      if (m.vines) {
        if (!s.lianas || s.lianas.width !== m.aw || s.lianas.height !== m.ah) s.lianas = lianas(m.aw, m.ah, vines, vineY);
        ctx.drawImage(s.lianas, 0, 0, m.aw, m.ah);
      } else for (const v of vines) {
        for (let x = 0; x < m.aw; x += 1) {
          const y = vineY(v, x);
          ctx.fillStyle = OUT; ctx.fillRect(x, y - 1, 1, 3);
          ctx.fillStyle = '#5c940d'; ctx.fillRect(x, y, 1, 1);
          if (x % 9 === 4) { ctx.fillStyle = '#2b8a3e'; ctx.fillRect(x, y + 1, 2, 2); ctx.fillStyle = '#69db7c'; ctx.fillRect(x, y + 1, 1, 1); }
        }
      }
      flow(ctx, frame);
      for (const o of s.things) {
        if (o.phase !== 'fall' && underBridge(o)) continue;
        const bob = o.phase === 'fall' ? 0 : Math.round(Math.sin((o.t + o.x) / 4));
        if (o.kind === 'log') draw(ctx, o.x, o.y + bob + (o.phase === 'fall' && Math.floor(o.t / 3) % 2 ? -2 : 0), o.phase === 'fall' && Math.floor(o.t / 3) % 2 ? LOG[1] : LOG[0], pal.log);
        else if (o.kind === 'coconut') draw(ctx, o.x + 4, o.y + 2 + bob, COCONUT, pal.coconut);
        else {
          const eek = o.phase === 'fall' || o.t < 22;
          draw(ctx, o.x, o.y - 3 + bob, o.phase === 'fall' ? CAPY_FALL : eek ? CAPY_EEK : CAPY_CALM, pal.capy, fall.dir < 0);
          if (eek && frame % 4 < 3) draw(ctx, o.x + 6, o.y - 12 + bob, BANG2, { y: '#ffe066' });
        }
      }
      // the jaguar: napping (now and then it flicks its tail), sitting up under its leaf in the
      // rain, or up on its feet shaking itself dry
      const J = jagLook(frame);
      const [jx, jy] = partyAt(ctx, J.x, J.y, J.w, J.h);
      ctx.drawImage(J.pic, jx, jy);
      if (jag.mode === 'leaf') {
        // the leaf over its head, its stem coming down to the middle of its head
        const L = jaguarFrames().leaf;
        const [lx, ly] = partyAt(ctx, J.x + J.head.x - L.stem.x, J.y - L.stem.y + (frame % 8 < 4 ? 0 : -1), L.w, L.h, false);
        ctx.drawImage(L.pic, lx, ly);
      } else if (jag.mode === 'shake') {
        // drops fly off its back
        for (let i = 0; i < 6; i += 1) { ctx.fillStyle = '#a5d8ff'; ctx.fillRect(J.x + 4 + i * 5 + (frame % 3), J.y + 2 - ((i + frame) % 4), 1, 1); }
      } else if (frame % 30 < 20) { ctx.fillStyle = '#ffffff'; ctx.fillRect(J.x + J.w - 1 + Math.floor((frame % 30) / 7), J.y - 7 - Math.floor((frame % 30) / 7) * 2, 2, 1); } // z z z
      // the monkey
      const mk = monkey;
      const run = mk.moving && Math.hypot(mk.x - mk.home.x, mk.y - mk.home.y) > 0.5;
      let look = MONKEY;
      let hop = 0;
      if (mk.mode === 'eat') look = Math.floor(frame / 6) % 3 === 0 ? MONKEY_EAT : MONKEY;
      else if (mk.mode === 'shock') { look = MONKEY_YAY; hop = -2; }
      else if (mk.mode === 'chase' || mk.mode === 'sulk') { look = MONKEY_FIST[frame % 2]; hop = mk.mode === 'sulk' && frame % 4 < 2 ? -1 : 0; }
      else if (mk.mode === 'yay') { look = MONKEY_YAY; hop = frame % 4 < 2 ? -2 : 0; }
      else if (mk.mode === 'dance' && !run) { const d = danceAt(frame); look = d.look; hop = d.hop; }
      else if (run) look = MONKEY_RUN[frame % 2];
      const mx = mk.x;
      draw(ctx, mx, mk.y + hop, look, pal.monkey);
      if (mk.banana && (mk.mode === 'eat' || mk.mode === 'yay' || mk.mode === 'home')) {
        const up = mk.mode === 'yay' || (mk.mode === 'eat' && look === MONKEY_EAT);
        draw(ctx, mx + (up ? 9 : 9), mk.y + hop + (up ? (mk.mode === 'yay' ? -6 : 4) : 8), BANANA, pal.banana);
      }
      if (mk.mode === 'shock' || (mk.mode === 'chase' && frame % 6 < 3)) draw(ctx, mx + 5, mk.y - 8, BANG2, { y: '#ffe066' });
      if (mk.mode === 'dance' && !run) {
        // singing: notes float up and away
        for (let i = 0; i < 3; i += 1) {
          const a = (frame + i * 9) % 27;
          draw(ctx, mx + 10 + Math.round(Math.sin((a + i) / 3) * 2) + i * 2, mk.y - 4 - a * 0.7, NOTE, { s: ['#ffe066', '#ffffff', '#ff8fa3'][i] });
        }
      }
      // the troupe in the trees, all dancing the same steps
      for (const k of s.troupe || []) {
        if (k.moving) { draw(ctx, k.x, k.y - (frame % 2 ? 2 : 0), MONKEY_RUN[frame % 2], k.fur); continue; }
        const d = danceAt(frame);
        draw(ctx, k.x, k.y + d.hop, d.look, k.fur);
      }
      if (s.banana) draw(ctx, s.banana.x, s.banana.y, BANANA, pal.banana);
      // the sloth
      const k = s.sloth;
      if (k) {
        const ky = vineY(k.v, k.x + SW / 2) - 1;
        let look2 = Math.floor(k.reach / 15) % 2 ? SLOTH_REACH : SLOTH;
        if (k.wave > 0) look2 = SLOTH_WAVE[Math.floor(k.wave / 8) % 2];
        draw(ctx, k.x, ky, look2, pal.sloth, k.dir < 0);
        if (s.rain) for (let i = 0; i < 3; i += 1) { ctx.fillStyle = '#a5d8ff'; ctx.fillRect(k.x + 4 + i * 7, ky + 14 + ((frame + i * 3) % 6), 1, 2); }
      }
      // the toucan
      const c = s.toucan;
      if (c) {
        const face = c.dir < 0 ? 0 : 1;
        const fast = c.phase === 'cross' || c.phase === 'in';
        // its wings: up and down on every frame in a hurry, or up, folded, down, folded
        const wing = fast ? (frame % 2 ? 0 : 2) : [0, 1, 2, 1][frame % 4];
        const mood = c.phase === 'eek' ? 'eek' : c.phase === 'cross' ? 'cross' : 'calm';
        const jx = c.phase === 'eek' ? (frame % 2 ? 1 : -1) : 0;
        const pics = toucanFrames();
        // a small one: the party's heart only goes over it because it asks
        const [tx, ty] = partyAt(ctx, c.x + jx - T.body.x, c.y - T.body.y, T.w, T.h, true);
        ctx.drawImage(pics.look[mood][wing][face], tx, ty);
        if (c.banana) { const b = billBanana(c); draw(ctx, b.x, b.y, BANANA, pal.banana, face === 0); }
        const head = c.x + jx - T.body.x + T.head[face].x;
        const over = c.y - T.body.y + T.head[face].y - 10;
        if (c.phase === 'eek') draw(ctx, head - 2, over, BANG2, { y: '#ffe066' });
        if (c.phase === 'cross' && c.t < 30) {
          // a cross little mark over its head
          if (frame % 4 < 3) draw(ctx, head - 3, over, ANGRY, { r: '#ff6b6b' });
        }
      }
      // the rain, over everything
      if (s.rain) {
        ctx.globalAlpha = 0.22 * s.rain.k;
        ctx.fillStyle = '#1c3d5a';
        ctx.fillRect(0, 0, m.aw, m.ah);
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#d0ebff';
        for (const d of s.drops) { ctx.fillRect(Math.round(d.x), Math.round(d.y), 1, 3); ctx.fillRect(Math.round(d.x) + 1, Math.round(d.y) + 3, 1, 1); }
      }
      for (const p of s.splash) {
        ctx.fillStyle = p.big ? '#ffffff' : '#a5d8ff';
        ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - (p.big ? 3 - p.life / 3 : 0), 1, 1);
        ctx.fillRect(Math.round(p.x) + 1, Math.round(p.y) - (p.big ? 3 - p.life / 3 : 0), 1, 1);
      }
    },
  };
}

const LIVES = { jungle: jungleLife, crab: crabLife, fish: seaLife, space: spaceLife, volcano: volcanoLife, castle: castleLife, unicorn: unicornLife, saucer: saucerLife, fjord: fjordLife, west: westLife, zion: zionLife, keys: keysLife, pirate: pirateLife, meadow: meadowLife };
const running = new WeakMap();
// The screen is redrawn whenever family sync brings news, which makes a new map each time.
// Keep each kid's moving things (and their clock) across redraws, so a fish that is halfway
// across keeps swimming instead of starting over off the edge.
const kept = new Map();

/**
 * Start the moving things for the village (see startLife in village.js).
 * m: { section, canvas, host, view(), toMap(e), key, aw, ah, z, life, wall, goal: {x, y},
 *   knightPost: {x, y, side}, openSpot({top, bottom}), ... }
 * The village brings its own canvas, says what the kid can see (m.view) and where a tap lands (m.toMap).
 */
export function startMapLife(m) {
  const old = running.get(m.section);
  if (old) clearInterval(old);
  const { canvas } = m;
  if (!LIVES[m.life]) return;
  // z: fine pixels per map pixel (sprites can be drawn with half-size pixels)
  const Z = m.z || 1;
  canvas.width = m.aw * Z;
  canvas.height = m.ah * Z;
  // m.night (a nightfx.js color matrix): the critters are drawn by day on a canvas of their own and
  // copied over in the night's colors (a CSS filter on the canvas drew nothing on the tablet)
  const off = m.night ? Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height }) : null;
  const ctx = (off || canvas).getContext('2d', off ? { willReadFrequently: true } : undefined);
  ctx.setTransform(Z, 0, 0, Z, 0, 0);
  ctx.fine = Z;
  const { key } = m;
  let keep = kept.get(key);
  if (keep) {
    Object.assign(keep.geo, m); // the actors read the map's size and spots from here
  } else {
    const geo = { ...m };
    keep = { geo, actor: LIVES[m.life](geo), t0: performance.now(), frame: 0, last: -Infinity };
    kept.set(key, keep);
  }
  const { actor, t0 } = keep;
  m.section.mapLife = actor; // lets the preview script find the unicorn
  // actor.front ({ x, y, w, h, z }, map pixels) and actor.drawFront(ctx, frame): a few things drawn on
  // a small canvas of their own over that box, stacked at z like the village's props and landmark
  // (the main canvas lies under all of them): the Wild West's geyser bison in front of the arch
  canvas.parentNode?.querySelectorAll(':scope > .v-life-front').forEach((el) => el.remove());
  const F = actor.front && actor.drawFront ? actor.front : null;
  let fcanvas = null; let foff = null; let fctx = null;
  if (F) {
    fcanvas = Object.assign(document.createElement('canvas'), { className: 'v-life-front', width: F.w * Z, height: F.h * Z });
    fcanvas.setAttribute('aria-hidden', 'true');
    Object.assign(fcanvas.style, { left: `${F.x}px`, top: `${F.y}px`, width: `${F.w}px`, height: `${F.h}px`, zIndex: String(F.z) });
    canvas.after(fcanvas);
    foff = m.night ? Object.assign(document.createElement('canvas'), { width: fcanvas.width, height: fcanvas.height }) : null;
    fctx = (foff || fcanvas).getContext('2d', foff ? { willReadFrequently: true } : undefined);
    fctx.setTransform(Z, 0, 0, Z, -F.x * Z, -F.y * Z);
    fctx.fine = Z;
  }
  const { view } = m;
  if (actor.poke) {
    // the village's view handles its own taps, so it listens on the way down (m.host, capture)
    m.host.addEventListener('click', (e) => {
      if (e.target.closest('button, .map-visitor, .v-dialog')) return;
      const at = m.toMap(e);
      // in the village a tap on a critter only pokes it; the buddy stays put
      if (actor.poke(at.x, at.y)) { e.stopPropagation(); e.preventDefault(); }
    }, true);
  }
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const tick = () => {
    if (!canvas.isConnected) { clearInterval(running.get(m.section)); actor.quiet?.(); return; }
    if (document.visibilityState === 'hidden') { actor.quiet?.(); return; }
    const t = performance.now() - t0;
    // a frame's worth of time since the last step (a redraw can call this early)
    if (t - keep.last >= FRAME * 0.8) {
      actor.step(t, view());
      keep.frame += 1;
      keep.last = t;
    }
    ctx.clearRect(0, 0, m.aw, m.ah);
    partyFrame = keep.frame;
    actor.draw(ctx, keep.frame);
    if (fctx) {
      fctx.clearRect(F.x, F.y, F.w, F.h);
      actor.drawFront(fctx, keep.frame);
      if (foff) nightPixels(foff, fcanvas, m.night);
    }
    if (off) {
      nightPixels(off, canvas, m.night);
      // ...and what gives its own light is drawn over them as it is (an owl's eyes)
      if (actor.glow) { const g = canvas.getContext('2d'); g.setTransform(Z, 0, 0, Z, 0, 0); actor.glow(g, keep.frame); g.setTransform(1, 0, 0, 1, 0, 0); }
    }
  };
  tick();
  if (!reduce) running.set(m.section, setInterval(tick, FRAME));
}
