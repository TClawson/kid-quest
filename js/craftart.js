// The Craft House inside, and its sign in the village, in the village's pixel style (style B,
// like houseart.js and musicart.js): one art pixel per village pixel, warm hue-shifted ramps,
// selective outlines (each thing edged in a darker shade of its own color, ink only where it
// stands on the floor) and ordered dithering for light.
//
// A sunny workshop in the afternoon: cream plaster between timber posts over a wooden wainscot,
// honey floorboards, the sun slanting in through the window onto the Maker's Book. Along the
// back wall: the page rack (coloring pages hung on twine), the window, a free stretch of wall
// for the badges, the guide shelf (books, rope, a paint jar, a paper boat) and the green back
// door to the nature preserve. Out on the floor: the coloring table with the come-alive lens
// (a brass and glass instrument on its stand), the Maker's Book on its lectern, the workbench
// with its pegboard and the little 3D printer, and the shelf of things made.
//
// The screen's corners: on a 1280 x 800 tablet (the room at 4x) the kid chip and the coins and
// menu cover the back wall's top corners (x < 52 and x > 254, y < 28) and, when the buddy is at
// the back, the Today and Shop buttons cover the floor's bottom corners (x < 67 and x > 297,
// y > 156). Only decoration lives there: paper cubbies and jars on the left, spools and an
// apron on the right, a plant and a bin of dowels at the front.
//
// paintCraftRoom() paints the room and everything against its back wall into one canvas; the
// pieces standing out on the floor come back as their own canvases (crafthouse.js sorts them
// with the buddy, as musichouse.js does), with anim(px, t) for their moving bits, and life(px, t)
// paints what moves over the room. Each piece of furniture is its own function, so an art pass
// can repaint one without touching the layout (PLACE below).
//
// Places kept for the kid's own things (later steps), in room pixels, come back as `slots`:
//   slots.pages: the six pages on the page rack (11 x 13 each): draw a kid's colored pages there,
//   slots.made: the shelf of things made's empty spots (a base line and a width each): stand a
//     kid's printed things on them,
//   slots.badges: the free stretch of wall between two posts, for a badge wall: paintBadges()
//     sews a kid's badges there (badgeSpots: twelve places, four across and three down).

import { mix, ramp, h2, vnoise, bayer, grid, inEll, line, pixelBuffer, Buf } from './pixelkit.js';
import { sprite, shadow, INK } from './houseart.js';

// ---------- the room's plan (village pixels) ----------

export const CROOM = {
  W: 320, H: 184,
  floorTop: 50, // the back wall stands above this line
  floorBottom: 174, // the front wall's top edge
  door: { x: 148, w: 24 }, // the way out, in the middle of the front wall
  mat: { x: 147, y: 161, w: 26, h: 10 },
};
const R = CROOM;
const FT = R.floorTop;
const FB = R.floorBottom;

// where each piece's art goes (its top-left corner)
export const PLACE = {
  // against the back wall
  cubby: { x: 8, y: 24 }, // paper cubbies in the left corner (decoration)
  rack: { x: 55, y: 9 }, // the page rack: coloring pages on twine
  window: { x: 104, y: 7 }, // the window the afternoon sun comes in by
  badges: { x: 140, y: 8, w: 35, h: 25 }, // kept free: the badge wall, between two posts
  guides: { x: 180, y: 5 }, // the guide shelf
  gate: { x: 222, y: 6 }, // the back door to the preserve
  apron: { x: 262, y: 16 }, // an apron on a hook, boots and a watering can by the door (decoration)
  lumber: { x: 284, y: 16 }, // dowels and planks leaning in the right corner (decoration)
  // out on the floor
  table: { x: 20, y: 98 }, // the coloring table
  lens: { dx: 54, dy: -18 }, // the come-alive lens on its stand, on the table (from the table's corner)
  book: { x: 150, y: 56 }, // the Maker's Book on its lectern
  bench: { x: 188, y: 92 }, // the workbench with the 3D printer
  shelf: { x: 282, y: 66 }, // the shelf of things made
  plant: { x: 10, y: 136 }, // a big plant (decoration)
  bin: { x: 292, y: 134 }, // a bin of paper rolls and dowels (decoration)
};
// the timber posts in the back wall (left edges); the badge wall is the panel between the middle two
const POSTS = [50, 136, 176, 256];

// ---------- colors ----------

const BEAM = ['#2e1e2a', '#46303a', '#5e4044', '#78564e', '#94705e'];
const TIMBER = ['#3e2422', '#5c362c', '#7c4e38', '#9c6a48', '#ba885c', '#d4a874'];
const PLASTER = ['#b0907a', '#ccae90', '#e0c6a4', '#eed8b6', '#f8e8cc', '#fff6e4'];
const OAK = ['#4a2c22', '#6e4430', '#94603e', '#b67e4e', '#d29e64', '#ecc488', '#f8e0b0'];
const FLOOR = ['#5e3832', '#82523c', '#a46e48', '#bc8654', '#d4a066', '#e8be84', '#f6dca8'];
const BIRCH = ['#8a6a4a', '#b08e64', '#ccae80', '#e0c89c', '#f0dcb4'];
const PAPER = ['#c8b8a0', '#e0d4be', '#f2eadc', '#fdf9f0'];
const STEEL = ['#2a2838', '#3e3c50', '#5a586e', '#7e7c92', '#a8a6b8', '#d2d0dc', '#f4f2f8'];
const BRASS = ['#6a3e18', '#986020', '#c88a2a', '#e8b23e', '#f8d870', '#fff4c0'];
const LEAF = ['#244a40', '#33704a', '#4a9450', '#6cb85a', '#9ed46a', '#d0ec8c'];
const DOOR = ramp('#2f8a4e', 3, 2);
const SKY = ['#5a94dc', '#7eb4ec', '#a8d2f4', '#d8ecf4', '#fbe8b8', '#ffd890'];
const CRAYON = ['#e8503a', '#f6a032', '#f6d23c', '#5cbc5a', '#3c8ce0', '#9a5ad8', '#f07aa8'];
const LINE = '#4a3a52'; // the printed lines on a coloring page

const dk = (c, k = 0.4) => mix(c.slice(0, 7), INK, k);
const lt = (c, k = 0.4) => mix(c.slice(0, 7), '#fff8e8', k);

/** A filled ellipse in a sprite: fn(x, y, u, v) colors each cell (u, v: -1..1 across it). */
function ell(b, cx, cy, rx, ry, fn) {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y += 1) {
    for (let x = Math.floor(cx - rx); x <= cx + rx; x += 1) {
      if (!inEll(x, y, cx, cy, rx, ry)) continue;
      const c = typeof fn === 'function' ? fn(x, y, (x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry) : fn;
      if (c) b.set(x, y, c);
    }
  }
}
const put = (b) => (x, y, c) => b.set(x, y, c);

// ---------- the room ----------

/** The back wall: a ceiling beam, cream plaster between timber posts, a wainscot and skirting. */
export function backWall(px) {
  const win = PLACE.window;
  const wcx = win.x + 14; const wcy = win.y + 14;
  for (let y = 0; y < FT; y += 1) {
    for (let x = 0; x < R.W; x += 1) {
      let c;
      if (y < 5) c = y === 0 ? BEAM[1] : y === 4 ? BEAM[0] : (x + y) % 9 === 0 ? BEAM[3] : BEAM[2];
      else if (y >= FT - 4) c = y === FT - 4 ? OAK[5] : y === FT - 3 ? OAK[3] : y === FT - 1 ? OAK[0] : OAK[2];
      else if (y >= 33) {
        // the wainscot: a lit rail, then upright boards with a groove and a little grain
        if (y === 33) c = OAK[5];
        else if (y === 34) c = OAK[3];
        else if (y === 35) c = OAK[1];
        else {
          const xx = x % 7;
          c = xx === 0 ? OAK[1] : xx === 1 ? OAK[4] : h2(Math.floor(x / 7), 0, 4) < 0.4 ? OAK[2] : OAK[3];
          if (xx > 1 && vnoise(x * 3, y * 0.4, 5, Math.floor(x / 7)) > 0.7) c = mix(c, OAK[1], 0.4);
          if (y === 36) c = mix(c, OAK[0], 0.35);
        }
      } else {
        // plaster: a soft mottle, a shadow under the beam, warmer round the window
        const n = vnoise(x, y, 6, 3) * 0.65 + h2(x, y, 5) * 0.35;
        let k = n < 0.32 ? 2 : n > 0.7 ? 4 : 3;
        if (y < 10 && bayer(x, y) < (10 - y) / 6) k -= 1;
        const d = Math.hypot((x - wcx) / 1.4, y - wcy);
        if (d < 30 && bayer(x, y) < (30 - d) / 40) k += 1;
        c = PLASTER[Math.max(0, Math.min(5, k))];
        if (h2(x, y, 9) < 0.004) c = PLASTER[1]; // a little crack or nail hole
      }
      px(x, y, c);
    }
  }
  // the timber posts, from the beam down to the wainscot rail
  for (const p of POSTS) {
    for (let y = 5; y < 33; y += 1) {
      for (let i = 0; i < 4; i += 1) {
        let c = i === 0 ? TIMBER[4] : i === 3 ? TIMBER[1] : TIMBER[3];
        if (i > 0 && i < 3 && vnoise((p + i) * 4, y * 0.5, 4, p) > 0.66) c = TIMBER[2];
        px(p + i, y, c);
      }
    }
    px(p + 1, 7, TIMBER[0]); px(p + 1, 30, TIMBER[0]); // pegs
  }
  // the badge wall: a thin rail with three brass hooks, waiting
  const bw = PLACE.badges;
  for (let x = bw.x; x < bw.x + bw.w; x += 1) { px(x, bw.y + 1, TIMBER[3]); px(x, bw.y + 2, TIMBER[1]); }
  for (const hx of [bw.x + 6, bw.x + 17, bw.x + 28]) { px(hx, bw.y + 3, BRASS[3]); px(hx, bw.y + 4, BRASS[1]); }
}

// ---------- the badge wall ----------

// A badge is a 7 x 7 cloth patch with cut corners: a stitched edge (20 pixels) round a 5 x 5
// picture on its cloth. Its thread is pale until a parent has seen it, then gold.
export const BADGE = 7;
export const THREAD = ['#efe4cc', '#fff8e4']; // pale thread, dashed over the cloth's dark edge
export const GOLD = ['#e8b23e', '#f8d870']; // gold thread, all the way round (BRASS's bright two)

/** The twelve places on the badge wall (top-left corners), four across and three down, in order. */
export function badgeSpots(slot = PLACE.badges) {
  return Array.from({ length: 12 }, (_, i) => ({ x: slot.x + 1 + (i % 4) * 9, y: slot.y + 4 + Math.floor(i / 4) * 7 }));
}
/** Whether a pixel of a badge (bx, by from its corner) is on its stitched edge, inside it, or off it. */
export function badgePart(bx, by) {
  const corner = (bx === 0 || bx === BADGE - 1) && (by === 0 || by === BADGE - 1);
  if (corner || bx < 0 || by < 0 || bx >= BADGE || by >= BADGE) return null;
  return bx === 0 || by === 0 || bx === BADGE - 1 || by === BADGE - 1 ? 'edge' : 'in';
}

/**
 * Sews a kid's badges onto the wall: badges [{ ok, cloth, pic: five rows of five, pal }] (the
 * guide shelf's guideBadges), in badgeSpots' order. px(x, y, color) paints one whole room pixel.
 * Each badge hangs a touch out from the wall: a soft shadow under its right and bottom edges.
 */
export function paintBadges(px, badges, slot = PLACE.badges) {
  const spots = badgeSpots(slot);
  badges.slice(0, spots.length).forEach((b, i) => {
    const { x, y } = spots[i];
    const cloth = ramp(b.cloth || '#2b8a7e', 2, 1); // dark edge, a darker shade, the cloth, its lit top
    // shadow on the wall (under the next row's badge, which paints over it)
    for (let k = 1; k < BADGE; k += 1) { px(x + BADGE, y + k, 'rgba(62,36,34,0.35)'); px(x + k, y + BADGE, 'rgba(62,36,34,0.35)'); }
    for (let by = 0; by < BADGE; by += 1) {
      for (let bx = 0; bx < BADGE; bx += 1) {
        const part = badgePart(bx, by);
        if (!part) continue;
        if (part === 'edge') {
          const dash = (bx + by) % 2 === 0;
          px(x + bx, y + by, b.ok ? GOLD[dash ? 1 : 0] : dash ? THREAD[0] : cloth[0]);
        } else {
          const ch = b.pic?.[by - 1]?.[bx - 1];
          px(x + bx, y + by, b.pal?.[ch] || (by === 1 ? cloth[3] : cloth[2]));
        }
      }
    }
  });
}

/** Floorboards running across, 6 px tall, with staggered joints, grain and knots. */
export function woodFloor(px) {
  for (let y = FT; y < FB; y += 1) {
    for (let x = 0; x < R.W; x += 1) {
      const row = Math.floor((y - FT) / 6); const yy = (y - FT) % 6;
      const off = Math.floor(h2(row, 3, 23) * 44);
      const len = 36 + Math.floor(h2(row, 5, 23) * 26);
      const seg = Math.floor((x + off) / len);
      const at = (x + off) % len;
      const tone = h2(seg, row, 7);
      let k = tone < 0.25 ? 3 : tone > 0.8 ? 5 : 4;
      if (yy === 5) k = 2;
      else if (yy === 0) k += 1;
      else if (vnoise(x * 0.45, y * 3, 7, row) > 0.7) k -= 1;
      if (at === 0 && yy !== 5) k = 2;
      if (at === 1 && yy !== 5) k = Math.min(k, 3);
      if (h2(seg, row, 9) < 0.1 && at === 12 && yy === 2) k = 1;
      px(x, y, FLOOR[Math.max(0, Math.min(6, k))]);
    }
  }
  // ambient shadow along the back wall and the sides
  for (let y = FT; y < FB; y += 1) {
    for (let x = 0; x < R.W; x += 1) {
      const dy = y - FT;
      if (dy < 6 && bayer(x, y) < (6 - dy) / 7) px(x, y, 'rgba(42,24,56,0.3)');
      if ((x < 14 || x > R.W - 14) && bayer(x, y) < (x < 14 ? (14 - x) / 16 : (x - R.W + 14) / 16)) px(x, y, 'rgba(42,24,56,0.2)');
    }
  }
}

/** A few happy marks of making on the floor: paint drips, paper scraps, a stray crayon. */
function floorBits(px) {
  for (const [x, y, c] of [[112, 132, CRAYON[4]], [38, 150, CRAYON[0]]]) { px(x, y, c, 2, 1); px(x - 1, y + 1, dk(c, 0.15), 3, 1); }
  // a crayon by the table, and wood shavings under the bench
  px(108, 140, '#f07aa8', 4, 1); px(108, 141, dk('#f07aa8', 0.3), 4, 1); px(112, 140, PAPER[2]);
  for (const [x, y] of [[214, 148], [218, 150], [226, 149], [240, 151], [205, 151]]) { px(x, y, OAK[5]); px(x + 1, y, OAK[6]); px(x + 1, y + 1, OAK[4]); }
}

/** The sun slanting in through the window: a warm patch on the floor, with the window's bars in it. */
function sunlight(px) {
  const w = PLACE.window;
  for (let y = FT; y < FT + 52; y += 1) {
    const t = (y - FT) / 52;
    const x0 = w.x + 3 + t * 34; const x1 = w.x + 26 + t * 50; const xm = w.x + 14 + t * 42;
    for (let x = Math.floor(x0); x < x1; x += 1) {
      if (Math.abs(x + 0.5 - xm) < 1.2) continue; // the middle bar's shadow
      if (y > FT + 20 && y < FT + 24) continue; // the cross bar's shadow
      const edge = Math.min(x - x0, x1 - x);
      const fade = 1 - t * 0.6;
      if (edge >= 2 || bayer(x, y) < 0.5) px(x, y, `rgba(255,232,160,${(0.28 * fade).toFixed(3)})`);
      if (edge >= 3 && t < 0.5 && bayer(x, y) < 0.25 - t * 0.5) px(x, y, 'rgba(255,248,210,0.18)');
    }
  }
}

/** Green-gold garden light through the back door's window, on the floor in front of it. */
function doorLight(px) {
  const g = PLACE.gate;
  // a pot of daisies by the step
  grid(px, g.x + 31, FT - 9, ['.w.w..', 'wywyw.', '.wLw..', '.gLg..', '.ppp..', '.PPP..', '..P...'], { w: '#ffffff', y: '#f6d23c', L: LEAF[4], g: LEAF[2], p: '#e08a5a', P: '#b05a3a' });
  // a flat stone step and a strip of sunlight under the door
  for (let x = g.x + 2; x < g.x + 28; x += 1) { px(x, FT, x === g.x + 2 ? '#d8d4cc' : '#b8b2aa'); px(x, FT + 1, x === g.x + 27 ? '#7a7470' : '#a09a94'); px(x, FT + 2, '#6a5a58'); }
  for (let x = g.x + 4; x < g.x + 26; x += 1) px(x, FT - 1, '#fff2a8');
  for (let y = FT; y < FT + 16; y += 1) {
    const t = (y - FT) / 16;
    const x0 = g.x + 7 + t * 8; const x1 = g.x + 23 + t * 12;
    for (let x = Math.floor(x0); x < x1; x += 1) if (Math.min(x - x0, x1 - x) >= 2 || bayer(x, y) < 0.5) px(x, y, `rgba(220,255,160,${(0.24 * (1 - t)).toFixed(3)})`);
  }
}

/** A braided rag rug: rings of crayon colors, under the coloring table. */
export function ragRug(px, cx, cy, rx, ry) {
  const C = ['#b8483a', '#e0a040', '#f0dcb0', '#3e8aa0', '#e0a040', '#f0dcb0', '#c8583e', '#b8483a'];
  for (let y = Math.floor(cy - ry) - 1; y <= cy + ry + 1; y += 1) {
    for (let x = Math.floor(cx - rx) - 1; x <= cx + rx + 1; x += 1) {
      const r = Math.sqrt(((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2);
      if (r > 1) continue;
      const ring = Math.min(C.length - 1, Math.floor(r * C.length));
      const base = C[ring];
      const stitch = (x * 2 + y * 3 + ring * 5) % 4;
      let c = stitch === 0 ? mix(base, INK, 0.22) : stitch === 2 ? mix(base, '#ffffff', 0.16) : base;
      if (r > 0.95) c = mix(base, INK, 0.45);
      px(x, y, c);
    }
  }
}

/** A woven runner from the doormat up to the Maker's Book: terracotta with a row of cream diamonds. */
function runner(px, X, Y, w, h) {
  const C = ramp('#b85a3e', 2, 2);
  const mid = X + (w - 1) / 2;
  for (let y = Y; y < Y + h; y += 1) {
    for (let x = X; x < X + w; x += 1) {
      const xx = x - X; const yy = y - Y;
      let c = (x + y) % 2 ? C[2] : C[1];
      if (xx === 2 || xx === w - 3) c = '#e8c070';
      const dy = (yy + 4) % 12 - 6;
      const d = Math.abs(x - mid) + Math.abs(dy) * 0.9;
      if (d < 4.5 && xx > 3 && xx < w - 4) c = d < 2 ? '#3e8aa0' : d < 3.2 ? '#f0dcb0' : C[3];
      if (xx === 0 || xx === w - 1) c = C[0];
      if (yy === 0) c = C[3];
      if (yy === h - 1) c = C[0];
      px(x, y, c);
    }
  }
  for (let x = X + 1; x < X + w - 1; x += 2) { px(x, Y - 1, '#f0dcb0'); px(x, Y + h, '#d8c098'); }
}

/** The side walls' tops, the front wall and its doorway, with the village's grass outside. */
function frontWalls(px) {
  const { W, H } = R;
  const cap = BEAM;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < 6; x += 1) { px(x, y, x === 5 ? cap[1] : x === 0 ? cap[0] : cap[2]); px(W - 1 - x, y, x === 5 ? cap[3] : x === 0 ? cap[0] : cap[2]); }
  const d = R.door;
  for (let y = FB; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      if (x >= d.x && x < d.x + d.w) continue;
      const yy = y - FB;
      px(x, y, yy === 0 ? cap[4] : yy < 6 ? ((x + yy) % 11 === 0 ? cap[3] : cap[2]) : yy === 6 ? cap[0] : cap[1]);
    }
  }
  const out = '#68bf55';
  for (let y = FB; y < H; y += 1) {
    for (let x = d.x; x < d.x + d.w; x += 1) {
      const yy = y - FB;
      let c = yy < 3 ? (yy === 0 ? '#e2ddde' : '#c0bcc8') : (h2(x, y, 3) < 0.2 ? mix(out, '#ffffff', 0.15) : out);
      if (yy >= 3 && bayer(x, y) < 0.3) c = mix(out, '#ffff80', 0.2);
      px(x, y, c);
    }
  }
  for (let y = FB - 1; y < H; y += 1) { px(d.x - 1, y, cap[3]); px(d.x - 2, y, cap[1]); px(d.x + d.w, y, cap[3]); px(d.x + d.w + 1, y, cap[1]); }
  // the doormat inside the door: woven, with a stripe of crayon colors
  const m = R.mat;
  for (let y = 0; y < m.h; y += 1) {
    for (let x = 0; x < m.w; x += 1) {
      const edge = x === 0 || y === 0 || x === m.w - 1 || y === m.h - 1;
      let c = edge ? '#6a3a2a' : (x + y) % 2 ? '#c8783e' : '#b0662e';
      if (!edge && (y === 4 || y === 5)) c = CRAYON[Math.floor((x - 1) / 4) % CRAYON.length];
      px(m.x + x, m.y + y, c);
    }
  }
}

/** Paper bunting strung under the beam: little flags in crayon colors. */
function bunting(px, x0, x1, y0, sag) {
  const n = x1 - x0;
  let k = 0;
  for (let i = 0; i <= n; i += 1) {
    const t = i / n;
    const x = x0 + i; const y = Math.round(y0 + sag * 4 * t * (1 - t));
    px(x, y, '#5a4038');
    if (i % 8 === 3 && i < n - 4) {
      const c = CRAYON[k % CRAYON.length]; k += 1;
      for (let r = 0; r < 5; r += 1) for (let j = 0; j < 5 - r; j += 1) px(x + Math.floor(r / 2) + j - 1, y + 1 + r, r === 4 || j === 4 - r ? dk(c, 0.3) : j === 0 ? lt(c, 0.3) : c);
    }
  }
}

// ---------- on the back wall ----------

/** The window: four panes of afternoon sky over a far hill and a tree, a sill with a plant and brushes. */
export function windowArt() {
  return sprite(28, 31, (b) => {
    for (let y = 0; y < 27; y += 1) {
      for (let x = 0; x < 28; x += 1) {
        let c;
        if (x < 2 || x > 25 || y < 2 || y > 24) c = (x === 0 || y === 0) ? TIMBER[4] : (x === 27 || y === 26) ? TIMBER[1] : TIMBER[3];
        else if (x === 13 || x === 14) c = x === 13 ? TIMBER[4] : TIMBER[2];
        else if (y === 12 || y === 13) c = y === 12 ? TIMBER[4] : TIMBER[2];
        else {
          // the sky goes golden toward the bottom, a cloud, the sun's glow at the top right
          c = y < 7 ? SKY[1] : y < 11 ? SKY[2] : y < 16 ? SKY[3] : SKY[4];
          if (bayer(x, y) < 0.5 && (y === 6 || y === 15)) c = y === 6 ? SKY[2] : SKY[3];
          if (inEll(x, y, 22, 4, 5, 4)) c = inEll(x, y, 22, 4, 2.5, 2) ? '#fffbe8' : SKY[4];
          if (inEll(x, y, 7, 8, 4, 1.4) || inEll(x, y, 9, 7, 2.5, 1.4)) c = '#fffaf0';
          // a far hill and a round tree
          if (y > 19 - Math.round(Math.sin(x / 5) * 1.5)) c = y > 21 ? LEAF[3] : LEAF[4];
          if (inEll(x, y, 19, 16, 3.5, 3.5)) c = x < 18 ? LEAF[4] : LEAF[3];
          if (x === 19 && y > 18 && y < 22) c = TIMBER[2];
          // a glint on the glass
          if ((x - y === 0 || x - y === 1) && x > 2 && x < 9) c = mix(c, '#ffffff', 0.55);
        }
        b.set(x, y, c);
      }
    }
    // the sill, a little pot of flowers and a jar of brushes on it
    b.rect(-1, 26, 30, 2, OAK[5]); b.rect(-1, 27, 30, 1, OAK[4]); b.rect(-1, 28, 30, 1, OAK[1]);
    grid(put(b), 2, 19, ['.r.y.', 'rRyYy', '.gLg.', '.ppp.', '.PPP.', '..P..'], { r: '#e0546a', R: '#ff9a9a', y: '#f6d23c', Y: '#fff0a0', g: LEAF[2], L: LEAF[4], p: '#e08a5a', P: '#b05a3a' });
    b.set(4, 25, '#b05a3a');
    // brushes in a jar
    b.rect(21, 22, 4, 4, '#a8d0e0'); b.rect(21, 22, 4, 1, '#d8f0f8'); b.rect(24, 22, 1, 4, '#78a0b8');
    b.rect(22, 24, 2, 2, '#4a8ad0');
    for (const [x, top, tip] of [[21, 17, '#e8503a'], [23, 16, '#f6d23c'], [24, 18, '#3c8ce0']]) { for (let y = top + 2; y < 22; y += 1) b.set(x, y, OAK[3]); b.set(x, top, tip); b.set(x, top + 1, STEEL[4]); }
  }, { ground: false });
}

// the little line drawings on the coloring pages (9 x 8): K the printed line, f what gets colored in
const PICS = {
  fox: ['K.......K', 'KK.....KK', 'KfKKKKKfK', 'KfKfffKfK', 'Kffefeff.', '.KffKffK.', '..KfffK..', '...KKK...'],
  fish: ['.........', '..KKKK..K', '.KffffKKK', 'KfefffffK', 'KffffffKK', '.KffffKKK', '..KKKK..K', '.........'],
  cat: ['.K.....K.', 'KfK...KfK', 'KffKKKffK', 'KfefffefK', 'KffffKffK', '.KffffffK', '..KKKKKK.', '.........'],
  bird: ['..KKK....', '.KfffK...', 'KfefffKbb', 'KffffffK.', 'KfKKKfffK', '.KfffffKK', '..KKKKK..', '...K.K...'],
  turtle: ['...KKK...', '..KfKfK..', '.KfKfKfK.', 'KKKKKKKKK', 'K.......K', '.KK...KK.', '.........', '.........'],
  moth: ['KK.....KK', 'KfK.K.KfK', 'KffKKKffK', '.KffKffK.', '..KfKfK..', '.KffKffK.', 'KffK.KffK', '.KK...KK.'],
};

/** A coloring page with a line drawing, colored in up to row `upTo` (0: not yet). */
function page(b, X, Y, pic, ink, upTo = 0, curl = false) {
  for (let y = 0; y < 13; y += 1) {
    for (let x = 0; x < 11; x += 1) {
      if (curl && x >= 8 && y >= 10 && x + y >= 19) continue;
      b.set(X + x, Y + y, x === 10 || y === 12 ? PAPER[1] : y === 0 ? PAPER[3] : PAPER[2]);
    }
  }
  if (curl) { b.set(X + 9, Y + 10, PAPER[0]); b.set(X + 8, Y + 11, PAPER[0]); b.set(X + 9, Y + 11, PAPER[1]); }
  const P = ramp(ink, 1, 1);
  grid((x, y, c) => b.set(x, y, c), X + 1, Y + 3, PICS[pic].map((row, y) => (y < upTo ? row : row.replace(/f/g, '.'))), { K: LINE, e: LINE, b: '#f6a032', f: P[1] });
  if (upTo) b.set(X + 2, Y + 3 + upTo, mix(P[1], PAPER[2], 0.5)); // the coloring stops part way
}

// where the six pages hang on the rack (from its corner)
const RACK_PAGES = [[3, 4], [17, 5], [31, 4], [3, 19], [17, 20], [31, 19]];

/** The page rack: two lines of twine between wooden posts, pages pegged on them, a tray of fresh paper. Station: rack. */
export function rackArt() {
  return sprite(46, 38, (b) => {
    // the frame: a top board and two posts
    b.rect(0, 0, 46, 3, OAK[4]); b.rect(0, 0, 46, 1, OAK[6]); b.rect(0, 2, 46, 1, OAK[2]);
    for (const x of [0, 44]) { b.rect(x, 3, 2, 31, OAK[3]); b.rect(x, 3, 1, 31, OAK[5]); }
    // twine, sagging a little
    for (const ty of [4, 19]) for (let x = 2; x < 44; x += 1) b.set(x, ty + (x > 10 && x < 36 ? 1 : 0), '#c8a070');
    const pics = [['fox', '#f6a032', 5], ['fish', '#3c8ce0', 0], ['bird', '#e8503a', 8], ['cat', '#9a5ad8', 0], ['turtle', '#5cbc5a', 4], ['moth', '#f07aa8', 5]];
    RACK_PAGES.forEach(([x, y], i) => {
      page(b, x, y + 1, pics[i][0], pics[i][1], pics[i][2], i === 4);
      // a clothes peg
      b.rect(x + 4, y, 2, 3, i % 2 ? '#e8b674' : '#f0c890'); b.set(x + 5, y, OAK[3]);
    });
    // the tray along the bottom, its edge showing a stack of fresh pages
    b.rect(0, 34, 46, 2, OAK[5]); b.rect(0, 36, 46, 1, OAK[2]); b.rect(1, 37, 44, 1, OAK[1]);
    b.rect(3, 33, 40, 1, PAPER[3]); for (let x = 4; x < 42; x += 3) b.set(x, 33, PAPER[1]);
  }, { ground: false });
}

/** The guide shelf: how-to books, a coil of rope, a jar of paint and brushes, a folded paper boat. Station: guides. */
export function guidesArt() {
  return sprite(40, 47, (b) => {
    // the case
    b.rect(0, 0, 40, 47, OAK[2]); b.rect(0, 0, 40, 2, OAK[5]); b.rect(0, 2, 40, 1, OAK[3]);
    b.rect(0, 0, 2, 47, OAK[3]); b.rect(0, 0, 1, 47, OAK[4]); b.rect(38, 0, 2, 47, OAK[1]);
    const shelves = [3, 18, 33];
    for (const sy of shelves) {
      b.rect(2, sy, 36, 12, mix(OAK[0], '#2a1a2a', 0.2));
      for (let x = 2; x < 38; x += 1) if (bayer(x, sy) < 0.5) b.set(x, sy, OAK[0]);
      b.rect(2, sy + 12, 36, 2, OAK[4]); b.rect(2, sy + 12, 36, 1, OAK[5]); b.rect(2, sy + 14, 36, 1, OAK[1]);
    }
    b.rect(2, 45, 36, 2, OAK[1]);
    // a book: x, the shelf's top, width, height, color; a band and a little picture on the spine
    const book = (x, sy, w, h, c, mark) => {
      const C = ramp(c, 2, 2);
      const top = sy + 12 - h;
      for (let y = top; y < sy + 12; y += 1) for (let i = 0; i < w; i += 1) b.set(x + i, y, i === 0 ? C[3] : i === w - 1 ? C[1] : C[2]);
      b.rect(x, top, w, 1, C[4]);
      b.rect(x, top + 2, w, 1, C[0]);
      if (mark) b.set(x + Math.floor(w / 2), top + 5, mark);
    };
    // top: guide books, then the rope
    book(3, 3, 3, 10, '#c8503a', '#fff0a0'); book(6, 3, 3, 9, '#3e8ab0', '#fff0a0'); book(9, 3, 2, 10, '#e8a838'); book(11, 3, 3, 8, '#5cae5a', '#ffffff');
    ell(b, 28, 10, 8, 4.5, (x, y, u, v) => {
      const r = Math.hypot(u, v);
      if (r < 0.3) return mix(OAK[0], '#2a1a2a', 0.2);
      const ring = Math.floor(r * 4);
      return ring % 2 ? (v < 0 ? '#e8c888' : '#c8a060') : (v < 0 ? '#d8b070' : '#a8803e');
    });
    b.set(35, 13, '#a8803e'); b.set(36, 14, '#c8a060'); // its loose end
    // middle: a jar of paint with brushes, books, a ball of yarn
    b.rect(4, 23, 7, 7, '#cfe8f0'); b.rect(4, 26, 7, 4, '#3c8ce0'); b.rect(4, 26, 7, 1, '#7cb8f0'); b.rect(10, 23, 1, 7, '#8ab8c8');
    b.rect(4, 22, 7, 1, '#e8b23e'); b.set(5, 24, '#ffffff');
    for (const [x, top, tip] of [[6, 17, '#e8503a'], [8, 18, '#f6d23c']]) { for (let y = top + 2; y < 23; y += 1) b.set(x, y, OAK[4]); b.set(x, top, tip); b.set(x, top + 1, STEEL[4]); }
    book(13, 18, 3, 10, '#9a5ad8', '#fff0a0'); book(16, 18, 2, 9, '#f6d23c'); book(18, 18, 3, 10, '#c8503a', '#ffffff');
    // one leaning
    for (let i = 0; i < 9; i += 1) { b.set(22 + Math.floor(i / 3), 29 - i, '#3e8ab0'); b.set(23 + Math.floor(i / 3), 29 - i, '#2a6a90'); b.set(24 + Math.floor(i / 3), 29 - i, '#1e5070'); }
    ell(b, 32, 26.5, 4, 3.5, (x, y, u, v) => ((x + y * 2) % 3 === 0 ? '#c84a7a' : u + v < -0.4 ? '#f8a0c0' : '#e8709a'));
    b.set(35, 29, '#e8709a'); b.set(36, 29, '#e8709a');
    // bottom: a folded paper boat, a stack of books lying flat, a ruler
    grid(put(b), 3, 38, ['....K....', '...KWK...', '..KWWdK..', 'KKKKKKKKK', '.KWWWWWK.', '..KKKKK..'], { K: '#7a8aa8', W: '#fbf8f0', d: '#d8dce8' });
    for (const [y, c, w] of [[42, '#5cae5a', 14], [40, '#c8503a', 13], [38, '#e8a838', 12]]) { const C = ramp(c, 1, 1); b.rect(15, y, w, 2, C[1]); b.rect(15, y, w, 1, C[2]); b.rect(15 + w - 1, y, 1, 2, PAPER[2]); }
    b.rect(30, 36, 2, 9, '#f6d23c'); for (let y = 37; y < 45; y += 2) b.set(30, y, '#a87a20');
    b.rect(33, 38, 4, 7, '#c8503a'); b.rect(33, 38, 4, 1, '#f08a70');
  });
}

/** The back door to the nature preserve: green, a round-topped window full of garden, a leaf painted on it. Station: gate. */
export function gateArt() {
  return sprite(30, 44, (b) => {
    // the frame, painted cream like the cottages outside
    const F = ['#a89478', '#cbb898', '#e8dcc0', '#f8f0dc', '#fffaf0'];
    b.rect(0, 0, 30, 44, F[2]); b.rect(0, 0, 30, 1, F[4]); b.rect(0, 0, 1, 44, F[3]); b.rect(29, 0, 1, 44, F[0]); b.rect(28, 2, 1, 42, F[1]); b.rect(2, 2, 26, 1, F[1]);
    // the door leaf
    for (let y = 3; y < 44; y += 1) {
      for (let x = 3; x < 27; x += 1) {
        let c = DOOR[3];
        if (x === 3) c = DOOR[4]; else if (x === 26) c = DOOR[1];
        else if ((x - 3) % 6 === 5) c = DOOR[2]; // the boards
        else if ((x - 3) % 6 === 0) c = DOOR[4];
        if (y === 3) c = DOOR[5];
        b.set(x, y, c);
      }
    }
    // the cross rails
    for (const y of [22, 38]) { b.rect(4, y, 22, 2, DOOR[4]); b.rect(4, y + 2, 22, 1, DOOR[1]); }
    // the window: a round top, the garden beyond in afternoon light
    const inWin = (x, y) => (y >= 10 && y < 20 && x >= 7 && x < 23) || inEll(x, y, 15, 10.5, 8, 6);
    for (let y = 4; y < 21; y += 1) {
      for (let x = 6; x < 24; x += 1) {
        if (!inWin(x, y) && !(inWin(x - 1, y) || inWin(x + 1, y) || inWin(x, y - 1) || inWin(x, y + 1))) continue;
        if (!inWin(x, y)) { b.set(x, y, DOOR[1]); continue; } // its sill and edge, in shadow
        let c = y < 9 ? SKY[3] : y < 12 ? SKY[4] : SKY[5];
        if (y > 13 - Math.round(Math.sin(x / 2.5) * 1.6)) c = (x + y) % 3 ? LEAF[3] : LEAF[4];
        if (inEll(x, y, 10, 11, 3.5, 3.5) || inEll(x, y, 20, 10, 3, 4)) c = x < 10 || x < 20 && x > 17 ? LEAF[4] : LEAF[3];
        if (y > 16) c = (x * 3 + y) % 5 === 0 ? '#f8e070' : (x + y) % 2 ? LEAF[2] : LEAF[3];
        if (x === 15 && y > 4) c = TIMBER[4]; // its bar
        if ((y === 15 && (x === 9 || x === 21)) || (y === 17 && x === 12)) c = '#ff9ab0';
        b.set(x, y, c);
      }
    }
    // the painted leaf on the lower panel
    for (let y = 0; y < 13; y += 1) {
      for (let x = 0; x < 13; x += 1) {
        const t = y / 12; const half = Math.sin(t * Math.PI) * 5;
        const mid = 6 + (0.5 - t) * 2;
        if (Math.abs(x - mid) > half) continue;
        const c = Math.abs(x - mid) < 0.6 ? LEAF[2] : x < mid ? LEAF[5] : LEAF[4];
        b.set(9 + x, 25 + y, c);
      }
    }
    b.set(15, 37, LEAF[1]);
    // the latch and handle, the hinges
    b.rect(22, 30, 2, 3, BRASS[3]); b.set(22, 30, BRASS[5]); b.set(23, 32, BRASS[1]);
    for (const y of [7, 40]) { b.rect(4, y, 5, 2, STEEL[2]); b.rect(4, y, 5, 1, STEEL[4]); }
    // a vine over the frame
    for (let x = -1; x < 31; x += 1) {
      const y = Math.round(1 + Math.sin(x / 3) * 1.2);
      b.set(x, y, LEAF[1]);
      if (x % 3 === 0) { b.set(x, y - 1, LEAF[3]); b.set(x + 1, y - 1, LEAF[4]); }
      if (x % 7 === 2) b.set(x, y + 1, '#ff9ab0');
    }
    for (let y = 2; y < 14; y += 1) if (y % 3) { b.set(-1, y, y % 2 ? LEAF[3] : LEAF[2]); b.set(30, y + 2, y % 2 ? LEAF[2] : LEAF[3]); }
  });
}

/** An apron on a peg by the back door, yellow boots and a watering can under it. Decoration. */
function apronArt() {
  return sprite(20, 34, (b) => {
    b.rect(7, 0, 3, 2, TIMBER[3]); b.set(7, 0, TIMBER[5]); // the peg
    // the apron: a neck loop over the peg, a bib, ties, a skirt with a pocket and paint smudges
    const A = ['#9a3a2e', '#c4523c', '#e07a52', '#f4a476'];
    for (let y = 1; y < 6; y += 1) { b.set(6 - Math.floor(y / 2), y, '#e8d8b8'); b.set(11 + Math.floor(y / 2), y, '#c8b898'); }
    for (let y = 5; y < 23; y += 1) {
      const half = y < 11 ? 3 : 5 + Math.floor((y - 11) / 6);
      for (let x = 9 - half; x < 9 + half; x += 1) b.set(x, y, x === 9 - half ? A[3] : x === 8 + half ? A[1] : A[2]);
    }
    b.rect(3, 11, 2, 1, '#e8d8b8'); b.rect(14, 11, 2, 1, '#c8b898'); b.set(2, 12, '#e8d8b8'); b.set(16, 12, '#c8b898');
    b.rect(5, 15, 8, 4, A[1]); b.rect(5, 15, 8, 1, A[0]); b.set(9, 16, A[0]); b.set(9, 17, A[0]);
    b.set(7, 8, '#f6d23c'); b.set(11, 13, '#3c8ce0'); b.set(6, 20, '#5cbc5a'); b.set(12, 21, '#f6d23c');
    // the boots
    for (const x of [1, 6]) { b.rect(x, 25, 4, 7, '#f6c83c'); b.rect(x, 25, 4, 1, '#fff0a0'); b.rect(x + 3, 25, 1, 7, '#c8901e'); b.rect(x, 31, 6, 2, '#e0a82a'); b.rect(x, 33, 6, 1, '#a8701e'); }
    // the watering can
    b.rect(12, 26, 6, 7, '#5aa0a8'); b.rect(12, 26, 6, 1, '#9ad0d0'); b.rect(17, 26, 1, 7, '#3a7880');
    line(18, 28, 20, 24, (x, y) => b.set(x, y, '#5aa0a8'));
    b.set(13, 24, '#3a7880'); b.set(14, 23, '#3a7880'); b.set(15, 23, '#3a7880'); b.set(16, 24, '#3a7880');
  });
}

/** Dowels and planks leaning in the right corner, spools of filament on a high shelf. Decoration. */
function lumberArt() {
  return sprite(28, 36, (b) => {
    // the high shelf of spools
    b.rect(0, 4, 28, 2, OAK[4]); b.rect(0, 4, 28, 1, OAK[5]); b.rect(0, 6, 28, 1, OAK[1]);
    ['#e8503a', '#f6d23c', '#3c8ce0', '#5cbc5a'].forEach((c, i) => {
      const C = ramp(c, 2, 2);
      ell(b, 4 + i * 6.5, 1, 3, 3, (x, y, u, v) => (Math.hypot(u, v) < 0.4 ? STEEL[1] : u + v < -0.5 ? C[3] : u + v > 0.6 ? C[1] : C[2]));
    });
    // planks and dowels leaning against the wall
    for (let i = 0; i < 4; i += 1) {
      const x0 = 3 + i * 5;
      const c = [BIRCH[3], OAK[4], BIRCH[2], OAK[5]][i];
      line(x0 + 4, 10, x0, 35, (x, y) => { b.set(x, y, c); b.set(x + 1, y, dk(c, 0.15)); if (i % 2) b.set(x + 2, y, dk(c, 0.3)); });
    }
    for (const [x, c] of [[23, '#e8503a'], [25, BIRCH[3]], [21, '#3c8ce0']]) line(x + 2, 12, x, 35, (xx, y) => b.set(xx, y, c));
  });
}

/** Paper cubbies in the left corner: stacks of colored paper in rainbow order, jars on top. Decoration. */
function cubbyArt() {
  return sprite(40, 28, (b) => {
    b.rect(0, 2, 40, 26, OAK[2]); b.rect(0, 2, 40, 1, OAK[5]); b.rect(0, 2, 1, 26, OAK[4]); b.rect(39, 2, 1, 26, OAK[1]);
    const cols = ['#e8503a', '#f6a032', '#f6d23c', '#5cbc5a', '#3c8ce0', '#9a5ad8'];
    for (let r = 0; r < 2; r += 1) {
      for (let k = 0; k < 3; k += 1) {
        const x = 2 + k * 12; const y = 4 + r * 12;
        b.rect(x, y, 11, 10, mix(OAK[0], '#2a1a2a', 0.2));
        const C = ramp(cols[r * 3 + k], 1, 1);
        for (let s = 0; s < 4; s += 1) { b.rect(x + 1, y + 9 - s * 2, 9 + (s % 2), 1, C[2]); b.rect(x + 1, y + 10 - s * 2, 9, 1, C[1]); }
        b.rect(x, y + 10, 11, 1, OAK[4]);
      }
    }
    // jars on top: buttons, beads
    for (const [x, c] of [[4, '#e8503a'], [12, '#3c8ce0'], [30, '#5cbc5a']]) { b.rect(x, -3, 5, 5, '#d8eef0'); b.rect(x, -4, 5, 1, c); b.set(x + 1, -1, c); b.set(x + 3, 0, '#f6d23c'); b.set(x + 2, 1, dk(c, 0.1)); b.rect(x + 4, -3, 1, 5, '#a0c0c8'); }
    b.rect(20, -2, 3, 4, PAPER[2]); b.rect(23, -1, 3, 3, '#f07aa8'); // a roll of paper, a ball of yarn
  });
}

// ---------- the pieces out on the floor ----------

// where the empty spots and the things on the shelf of things made stand (from its corner):
// each spot's base line (the shelf board's top) and middle; the kid's printed things go there
const SHELF_BOARDS = [13, 25, 37];
const MADE_SPOTS = [[0, 7], [0, 20], [1, 7], [1, 20], [2, 7], [2, 20]];

/** The shelf of things made: three shelves with little pads waiting, a couple of printed things. Station: shelf. */
export function madeShelfArt() {
  return sprite(28, 46, (b) => {
    b.rect(0, 0, 28, 46, OAK[3]);
    b.rect(2, 2, 24, 44, mix(OAK[1], '#3a2030', 0.25));
    for (let y = 2; y < 46; y += 1) for (let x = 2; x < 26; x += 1) if (x % 6 === 1) b.set(x, y, mix(OAK[0], '#3a2030', 0.3));
    b.rect(0, 0, 28, 2, OAK[5]); b.rect(0, 0, 2, 46, OAK[4]); b.rect(26, 0, 2, 46, OAK[2]);
    for (const sy of SHELF_BOARDS) { b.rect(2, sy, 24, 2, OAK[5]); b.rect(2, sy + 2, 24, 1, OAK[1]); }
    b.rect(2, 44, 24, 2, OAK[2]);
    // the empty spots: small round felt pads, waiting
    for (const [row, mx] of MADE_SPOTS) { const y = SHELF_BOARDS[row]; b.rect(mx - 3, y - 1, 7, 1, '#f0e0b8'); b.rect(mx - 2, y - 2, 5, 1, '#e0c890'); }
    // a gold star on top: this is where the best things go
    grid(put(b), 10, -5, ['...y...', '..yYy..', 'yyyYyyy', '.yYYYy.', '.yy.yy.'], { y: BRASS[3], Y: BRASS[5] });
    // a printed rocket (orange, in layers) on the top shelf
    const O = ramp('#f08a2a', 2, 2);
    grid(put(b), 4, 2, ['..o..', '.oOo.', '.oOo.', '.owo.', '.oOo.', 'ooOoo', 'o.O.o'], { o: O[1], O: O[3], w: '#a8e0f8' });
    for (let y = 3; y < 9; y += 2) b.set(5, y, O[0]);
    // a printed teal dino on the middle shelf
    const T = ramp('#2eb0a0', 2, 2);
    grid(put(b), 15, 17, ['....TT', '....Te', '....T.', 'TTTTT.', '.TTTT.', '.T..T.'], { T: T[2], e: INK });
    for (let x = 16; x < 20; x += 1) b.set(x, 20, T[1]);
    // a paper crane on the bottom shelf
    grid(put(b), 16, 31, ['K.....', '.KW..K', '..WWW.', '.WWWWK', 'KKKKK.'], { K: '#c8a0b0', W: '#ffd8e8' });
  });
}

/** The coloring table: paper, a half-colored fox, a tin of crayons, a pencil pot, two stools in front. */
export function tableArt() {
  return sprite(80, 40, (b) => {
    // the top, seen from above: long boards with a lit back edge
    for (let y = 0; y < 18; y += 1) {
      for (let x = 0; x < 80; x += 1) {
        let c = (y % 6 === 5) ? OAK[3] : (vnoise(x * 0.4, y * 2, 5, 3) > 0.7 ? OAK[4] : OAK[5]);
        if (y === 0) c = OAK[6];
        b.set(x, y, c);
      }
    }
    // the front edge, and a painted teal apron and legs
    const TL = ramp('#3e8a96', 2, 2);
    b.rect(0, 18, 80, 2, OAK[3]); b.rect(0, 19, 80, 1, OAK[2]);
    b.rect(0, 20, 80, 3, TL[2]); b.rect(0, 20, 80, 1, TL[3]); b.rect(0, 22, 80, 1, TL[1]);
    for (const x of [2, 74]) { b.rect(x, 23, 4, 11, TL[2]); b.rect(x, 23, 1, 11, TL[3]); b.rect(x + 3, 23, 1, 11, TL[0]); }
    // a big sheet with a fox, colored half way
    b.rect(5, 3, 17, 13, PAPER[3]); b.rect(5, 15, 17, 1, PAPER[1]); b.rect(21, 3, 1, 13, PAPER[1]);
    const F = ramp('#f08a2a', 1, 1);
    grid((x, y, c) => b.set(x, y, c), 8, 5, ['K.........K', 'KK.......KK', 'KfK.....KfK', 'KffKKKKKffK', 'Kffefffeff.', '.KffffKfffK', '..Kffwww.K.', '...KKKKKK..', '.....K.....'].map((r, y) => (y < 5 ? r : r.replace(/f/g, '.'))), { K: LINE, e: LINE, f: F[1], w: PAPER[3] });
    // an orange crayon lying where it stopped
    line(19, 13, 24, 11, (x, y) => b.set(x, y, '#f08a2a')); b.set(24, 11, '#c86a1a');
    // a tin of crayons, open, standing in rainbow order
    b.rect(30, 6, 16, 8, '#3c8ce0'); b.rect(30, 6, 16, 1, '#7cb8f0'); b.rect(30, 13, 16, 1, '#2a5aa0'); b.rect(45, 6, 1, 8, '#2a5aa0');
    CRAYON.forEach((c, i) => { b.rect(31 + i * 2, 3 + (i % 2), 2, 4, c); b.set(31 + i * 2, 3 + (i % 2), lt(c, 0.3)); b.set(32 + i * 2, 3 + (i % 2), dk(c, 0.2)); });
    b.rect(33, 9, 10, 3, '#f6d23c'); b.rect(33, 9, 10, 1, '#fff0a0'); // its label
    // a pencil pot
    b.rect(46, 4, 4, 8, '#c8503a'); b.rect(46, 4, 4, 1, '#f08a70'); b.rect(49, 4, 1, 8, '#8a2a20');
    for (const [x, c] of [[46, '#f6d23c'], [47, '#5cbc5a'], [48, '#9a5ad8']]) { b.rect(x, 0, 1, 4, c); b.set(x, -1, PAPER[1]); }
    // loose crayons and a sheet under the lens (the fish page, ready for the camera)
    line(26, 16, 29, 14, (x, y) => b.set(x, y, '#5cbc5a'));
    line(40, 16, 44, 16, (x, y) => b.set(x, y, '#9a5ad8'));
    b.rect(50, 6, 16, 11, PAPER[3]); b.rect(50, 16, 16, 1, PAPER[1]); b.rect(65, 6, 1, 11, PAPER[1]);
    const B = ramp('#3c8ce0', 1, 1);
    grid((x, y, c) => b.set(x, y, c), 52, 8, ['....KKKK...K', '..KKffffKKKK', '.KfefffffffK', 'KffffffffKKK', '.KKffffKK..K', '...KKKK.....'], { K: LINE, e: LINE, f: B[1] });
    // two stools in front
    for (const [x, c] of [[14, '#e8503a'], [50, '#3c8ce0']]) {
      const C = ramp(c, 2, 2);
      ell(b, x + 6, 28, 6, 2.5, (xx, yy, u, v) => (v < -0.2 ? C[3] : C[2]));
      b.rect(x + 1, 30, 10, 1, C[1]);
      for (const lx of [x + 2, x + 9]) { b.rect(lx, 31, 1, 9, OAK[3]); }
      b.rect(x + 3, 35, 6, 1, OAK[2]);
    }
  });
}

/**
 * The come-alive lens: a big round glass in a brass ring, on an arm from a brass post with a
 * little cog, a jewel on top and a round wooden foot. It looks down at the page on the table and
 * turns it into pixels. Station: lens.
 */
export function lensArt() {
  return sprite(22, 30, (b) => {
    // the foot
    ell(b, 15, 27.5, 6, 2.5, (x, y, u, v) => (v < -0.1 ? OAK[4] : OAK[2]));
    b.rect(10, 28, 11, 1, OAK[1]);
    // the post, with a cog part way up
    for (let y = 6; y < 27; y += 1) { b.set(15, y, BRASS[4]); b.set(16, y, BRASS[2]); }
    for (let k = 0; k < 8; k += 1) { const a = (k / 8) * Math.PI * 2; b.set(Math.round(15.5 + Math.cos(a) * 3), Math.round(18 + Math.sin(a) * 3), BRASS[2]); }
    ell(b, 15.5, 18, 2.4, 2.4, (x, y, u, v) => (u + v < -0.3 ? BRASS[5] : BRASS[3]));
    b.set(15, 18, BRASS[1]);
    // the knuckle and the jewel on top
    ell(b, 15.5, 5, 2, 2, (x, y, u, v) => (u + v < 0 ? BRASS[5] : BRASS[3]));
    b.set(15, 2, '#e8503a'); b.set(16, 2, '#a82a2a'); b.set(15, 1, '#ff9a8a');
    // the arm out to the lens
    for (let x = 9; x < 15; x += 1) { b.set(x, 5, BRASS[4]); b.set(x, 6, BRASS[1]); }
    // the lens: a brass ring round the glass, the glass catching the light
    ell(b, 6.5, 10, 6, 6, (x, y, u, v) => {
      const r = Math.hypot(u, v);
      if (r > 0.72) return u + v < 0 ? BRASS[4] : r > 0.9 ? BRASS[1] : BRASS[2];
      let c = v < -0.2 ? '#bfe4f4' : v < 0.3 ? '#94cce8' : '#7ab4dc';
      if (u + v < -0.55 && u + v > -0.9) c = '#ffffff'; // the glint
      // through the glass, the page under it already looks like pixels
      if (r < 0.5 && (x + y) % 2 === 0 && v > -0.1) c = ['#f6a032', '#3c8ce0', '#5cbc5a'][(x + y * 3) % 3];
      return c;
    });
    b.set(6, 3, BRASS[5]); b.set(7, 3, BRASS[4]);
    // a little crank on the side of the post
    b.set(17, 11, BRASS[3]); b.set(18, 11, BRASS[2]); b.set(18, 12, '#c8503a');
  });
}

/** The Maker's Book open on its lectern, a ribbon hanging out, an inkpot and a quill. Station: book. */
export function bookArt() {
  return sprite(24, 34, (b) => {
    // the lectern: a slanted top, a turned post, a cross foot
    for (let y = 13; y < 30; y += 1) { b.set(10, y, OAK[4]); b.set(11, y, OAK[3]); b.set(12, y, OAK[3]); b.set(13, y, OAK[1]); }
    b.rect(9, 20, 6, 2, OAK[4]); b.rect(9, 21, 6, 1, OAK[2]);
    b.rect(4, 30, 16, 2, OAK[3]); b.rect(4, 30, 16, 1, OAK[5]); b.rect(3, 32, 4, 2, OAK[2]); b.rect(17, 32, 4, 2, OAK[2]); b.rect(10, 32, 4, 2, OAK[2]);
    b.rect(1, 10, 22, 4, OAK[3]); b.rect(1, 10, 22, 1, OAK[5]); b.rect(1, 13, 22, 1, OAK[1]);
    // the cover under the pages: deep red leather with gold corners
    b.rect(0, 2, 24, 10, '#8a2a3a'); b.rect(0, 11, 24, 1, '#5a1a2a');
    for (const x of [0, 22]) { b.rect(x, 9, 2, 3, BRASS[3]); b.set(x, 9, BRASS[5]); }
    // the pages, bowing up from the spine
    for (let x = 1; x < 23; x += 1) {
      const lift = x < 12 ? Math.round((12 - x) / 7) : Math.round((x - 11) / 7);
      for (let y = 1 - lift; y < 10; y += 1) b.set(x, y, x === 11 || x === 12 ? PAPER[0] : x < 12 ? PAPER[3] : PAPER[2]);
      b.set(x, 10, PAPER[1]);
    }
    // left page: lines of writing and a sketch of a star; right: a sketch of a boat
    for (const y of [2, 4, 7]) for (let x = 2; x < 10; x += 1) if (h2(x, y, 4) > 0.25) b.set(x, y, '#a8988a');
    grid(put(b), 5, 4, ['.y.', 'yYy', '.y.'], { y: '#e8a838', Y: '#fff0a0' });
    for (let x = 14; x < 21; x += 1) b.set(x, 7, '#5a8ac0');
    b.set(15, 8, '#5a8ac0'); b.set(19, 8, '#5a8ac0'); for (let x = 16; x < 19; x += 1) b.set(x, 8, '#5a8ac0');
    b.set(17, 3, '#c8503a'); b.set(17, 4, '#c8503a'); b.set(18, 4, '#f08a70'); b.set(17, 5, LINE); b.set(17, 6, LINE);
    for (const y of [2, 9]) for (let x = 14; x < 21; x += 1) if (h2(x, y, 6) > 0.4) b.set(x, y, '#b0a090');
    // the ribbon
    b.rect(12, 10, 1, 7, '#e8503a'); b.set(12, 17, '#a82a2a'); b.set(11, 17, '#e8503a');
    // an inkpot and a quill on the lectern's corner
    b.rect(18, 12, 3, 2, '#2a2848'); b.set(18, 12, '#5a5880');
    line(20, 12, 23, 5, (x, y) => b.set(x, y, '#fbf6ea')); b.set(22, 6, '#e0dccc'); b.set(23, 5, '#e0dccc'); b.set(21, 9, '#e0dccc');
  });
}

// where the printer stands on the bench (from the bench's corner), and its bed and head rail
const PRINTER = { x: 52, y: 2, w: 24, h: 26, bed: 22, rail: 9 };

/** The workbench: a pegboard of tools, a butcher-block top with a vise, a 3D printer, spools below. Station: bench. */
export function benchArt() {
  return sprite(84, 52, (b) => {
    // the pegboard
    const PEG = ramp('#a8744a', 2, 2);
    b.rect(4, 0, 76, 22, PEG[2]); b.rect(4, 0, 76, 1, PEG[4]); b.rect(4, 0, 1, 22, PEG[3]); b.rect(79, 0, 1, 22, PEG[1]);
    for (let y = 3; y < 21; y += 3) for (let x = 7; x < 78; x += 3) { b.set(x, y, PEG[0]); b.set(x + 1, y, PEG[3]); }
    // its tools, each hung on pegs
    // a hammer
    b.rect(9, 3, 7, 3, STEEL[3]); b.rect(9, 3, 7, 1, STEEL[5]); b.rect(15, 3, 1, 3, STEEL[1]); b.rect(12, 6, 2, 13, OAK[4]); b.rect(13, 6, 1, 13, OAK[2]);
    // a saw
    for (let y = 4; y < 19; y += 1) for (let x = 19; x < 19 + Math.max(2, Math.round((y - 4) * 0.45) + 2); x += 1) b.set(x, y, x === 19 ? STEEL[5] : STEEL[4]);
    for (let y = 6; y < 19; y += 2) b.set(19 + Math.round((y - 4) * 0.45) + 2, y, STEEL[2]);
    b.rect(18, 1, 5, 4, '#c8503a'); b.rect(19, 2, 3, 1, PEG[1]);
    // two screwdrivers
    for (const [x, c] of [[29, '#f6d23c'], [32, '#e8503a']]) { b.rect(x, 3, 2, 6, c); b.set(x, 3, lt(c, 0.4)); b.rect(x, 9, 1, 8, STEEL[4]); b.set(x + 1, 9, STEEL[2]); }
    // pliers
    line(37, 4, 39, 12, (x, y) => b.set(x, y, '#3c8ce0')); line(42, 4, 40, 12, (x, y) => b.set(x, y, '#2a6ab0'));
    b.rect(39, 12, 2, 5, STEEL[3]); b.set(39, 12, STEEL[5]);
    // scissors
    ell(b, 45, 5, 2, 2, (x, y, u, v) => (Math.hypot(u, v) < 0.5 ? null : '#9a5ad8')); ell(b, 49, 5, 2, 2, (x, y, u, v) => (Math.hypot(u, v) < 0.5 ? null : '#9a5ad8'));
    line(46, 7, 48, 16, (x, y) => b.set(x, y, STEEL[4])); line(48, 7, 46, 16, (x, y) => b.set(x, y, STEEL[3]));
    // a tape measure and a coil of wire low down
    ell(b, 31, 19, 2.5, 2.5, (x, y, u, v) => (Math.hypot(u, v) < 0.4 ? STEEL[2] : u + v < 0 ? '#fff0a0' : '#f6c83c'));
    ell(b, 42, 19, 2.5, 2, (x, y, u, v) => (Math.hypot(u, v) < 0.45 ? null : (x + y) % 2 ? '#e8883a' : '#c86a1a'));
    // the top: butcher block, strips of two woods
    for (let y = 22; y < 31; y += 1) for (let x = 0; x < 84; x += 1) b.set(x, y, y === 22 ? OAK[6] : Math.floor(x / 4) % 2 ? OAK[5] : OAK[4]);
    b.rect(0, 31, 84, 3, OAK[3]); b.rect(0, 33, 84, 1, OAK[2]);
    for (let x = 2; x < 84; x += 4) b.set(x, 32, OAK[2]);
    // the legs, a low shelf with spools of filament and a red toolbox
    for (const x of [2, 78]) { b.rect(x, 34, 4, 18, OAK[3]); b.rect(x, 34, 1, 18, OAK[4]); b.rect(x + 3, 34, 1, 18, OAK[1]); }
    b.rect(6, 34, 72, 2, OAK[1]);
    b.rect(6, 46, 72, 2, OAK[4]); b.rect(6, 46, 72, 1, OAK[5]); b.rect(6, 48, 72, 1, OAK[1]);
    b.rect(9, 39, 16, 7, '#c8503a'); b.rect(9, 39, 16, 1, '#f08a70'); b.rect(24, 39, 1, 7, '#8a2a20'); b.rect(14, 37, 6, 2, STEEL[3]); b.rect(15, 38, 4, 1, null);
    b.rect(10, 42, 14, 1, '#8a2a20'); b.rect(16, 41, 2, 2, BRASS[3]);
    ['#5cbc5a', '#f6d23c', '#3c8ce0', '#f07aa8', '#ffffff'].forEach((c, i) => {
      const C = ramp(c === '#ffffff' ? '#e8e4f0' : c, 2, 2);
      ell(b, 32 + i * 8.5, 42, 4, 4, (x, y, u, v) => { const r = Math.hypot(u, v); return r < 0.35 ? STEEL[1] : r < 0.5 ? STEEL[4] : r > 0.85 ? C[1] : u + v < -0.4 ? C[3] : C[2]; });
    });
    // the vise at the left end, a block in its jaws, and a mallet
    b.rect(3, 18, 12, 5, STEEL[3]); b.rect(3, 18, 12, 1, STEEL[5]); b.rect(3, 22, 12, 1, STEEL[1]);
    b.rect(7, 14, 4, 4, BIRCH[3]); b.rect(7, 14, 4, 1, BIRCH[4]);
    b.rect(0, 20, 3, 1, STEEL[4]); b.set(-1, 19, STEEL[3]); b.set(-1, 21, STEEL[3]);
    b.rect(20, 24, 12, 2, OAK[3]); b.rect(30, 22, 5, 5, BIRCH[2]); b.rect(30, 22, 5, 1, BIRCH[4]);
    // a sheet of plans and a pencil
    b.rect(38, 23, 10, 6, '#cfe0f4'); b.rect(38, 28, 10, 1, '#9ab0d0'); for (let x = 39; x < 47; x += 2) b.set(x, 25, '#5a7ab0'); b.set(41, 27, '#5a7ab0'); b.set(44, 26, '#5a7ab0');
    line(44, 29, 49, 27, (x, y) => b.set(x, y, '#f6d23c'));
    // the 3D printer: a frame, its rail (the head glides along it: anim), its bed and a print growing
    const P = PRINTER;
    const X = P.x;
    for (let y = P.y + 2; y < P.y + P.h - 3; y += 1) for (let x = X + 1; x < X + P.w - 1; x += 1) b.set(x, y, y < P.y + 5 ? STEEL[0] : mix(STEEL[0], STEEL[1], bayer(x, y) < (y - P.y) / P.h ? 1 : 0));
    b.rect(X - 1, P.y, P.w + 2, 2, STEEL[2]); b.rect(X - 1, P.y, P.w + 2, 1, STEEL[4]); // the top
    for (const x of [X - 1, X + P.w - 1]) { b.rect(x, P.y, 2, P.h - 2, STEEL[1]); for (let y = P.y + 1; y < P.y + P.h - 2; y += 1) b.set(x, y, STEEL[3]); }
    for (const [x, y] of [[X - 1, P.y], [X + P.w - 1, P.y], [X - 1, P.y + P.h - 4], [X + P.w - 1, P.y + P.h - 4]]) b.rect(x, y, 2, 2, '#f08a2a'); // orange corners
    b.rect(X + 1, P.rail, P.w - 2, 1, STEEL[5]); b.rect(X + 1, P.rail + 1, P.w - 2, 1, STEEL[2]);
    b.rect(X + 1, P.bed, P.w - 2, 2, STEEL[4]); b.rect(X + 1, P.bed, P.w - 2, 1, '#5a5a70'); b.rect(X + 1, P.bed + 1, P.w - 2, 1, STEEL[2]);
    b.rect(X - 1, P.y + P.h - 3, P.w + 2, 4, STEEL[1]); b.rect(X - 1, P.y + P.h - 3, P.w + 2, 1, STEEL[3]);
    b.rect(X + 2, P.y + P.h - 2, 6, 2, '#1e3a3a'); b.rect(X + 3, P.y + P.h - 2, 3, 1, '#69dbb8'); b.set(X + 10, P.y + P.h - 2, STEEL[5]);
    // the first layers of the print (a little orange boat)
    for (let k = 0; k < 2; k += 1) b.rect(X + 7 + k, P.bed - 1 - k, 10 - k * 2, 1, k % 2 ? '#f08a2a' : '#d86a1a');
    // the spool on its holder, and the filament up into the top
    const S = ramp('#2eb0a0', 2, 2);
    b.rect(X + P.w + 1, 8, 3, 1, STEEL[3]);
    ell(b, X + P.w + 3, 12, 4, 4, (x, y, u, v) => { const r = Math.hypot(u, v); return r < 0.3 ? STEEL[1] : r < 0.5 ? STEEL[4] : r > 0.85 ? S[1] : u + v < -0.4 ? S[3] : S[2]; });
    for (let y = 1; y < 8; y += 1) b.set(X + P.w + 2 - Math.round(Math.sin(y / 2.2) * 1.5), y, S[3]);
    b.set(X + P.w, 0, S[3]); b.set(X + P.w - 1, 0, S[2]);
  });
}

/** A big leafy plant in a terracotta pot. Decoration. */
export function plantArt() {
  return sprite(20, 30, (b) => {
    const leaves = [[10, 5, 5, 4, -1], [4, 11, 5, 3, 0], [16, 10, 4, 3, 1], [8, 15, 5, 3, 0], [14, 16, 4, 3, 1], [11, 10, 4, 3, 0]];
    for (const [cx, cy, rx, ry] of leaves) {
      ell(b, cx, cy, rx, ry, (x, y, u, v) => (Math.abs(u + v * 0.3) < 0.12 ? LEAF[2] : u + v < -0.3 ? LEAF[5] : u + v < 0.4 ? LEAF[4] : LEAF[3]));
    }
    for (let y = 17; y < 21; y += 1) b.set(10, y, LEAF[1]);
    const P = ramp('#d0704a', 2, 2);
    for (let y = 19; y < 30; y += 1) {
      const inset = Math.floor((y - 19) / 4);
      for (let x = 3 + inset; x < 17 - inset; x += 1) b.set(x, y, y < 22 ? (y === 19 ? P[4] : P[3]) : x < 7 ? P[3] : x > 13 - inset ? P[1] : P[2]);
    }
  });
}

/** A bin of rolled paper and dowels by the front wall. Decoration. */
function binArt() {
  return sprite(18, 26, (b) => {
    for (const [x, top, c] of [[3, 0, PAPER[3]], [6, 3, '#f6d23c'], [9, 1, '#9ad0f0'], [12, 4, PAPER[2]], [5, 6, '#f07aa8']]) {
      b.rect(x, top, 3, 16 - top, c); b.set(x, top, lt(c, 0.5)); b.rect(x + 2, top, 1, 16 - top, dk(c, 0.15));
      ell(b, x + 1.5, top + 0.5, 1.4, 0.9, dk(c, 0.2));
    }
    for (const [x, c] of [[14, BIRCH[3]], [2, '#e8503a']]) b.rect(x, 2, 1, 12, c);
    // the bin: woven basket
    for (let y = 12; y < 26; y += 1) {
      for (let x = 1; x < 17; x += 1) {
        const w = (x + (Math.floor(y / 2) % 2) * 2) % 4 < 2;
        b.set(x, y, y === 12 ? '#e8c080' : x === 1 ? '#d8a860' : x === 16 ? '#8a5a2e' : w ? '#c89050' : '#a87038');
      }
    }
  });
}

// ---------- the parts that move ----------

/** Overlay pixels for the moving layer: a soft dithered glow round a point. */
function glow(px, cx, cy, r, rgb, a = 0.5) {
  for (let y = Math.floor(cy - r); y <= cy + r; y += 1) {
    for (let x = Math.floor(cx - r); x <= cx + r; x += 1) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / r;
      if (d <= 1 && bayer(x, y) < (1 - d) * 0.9) px(x, y, `rgba(${rgb},${(a * (1 - d * 0.6)).toFixed(2)})`);
    }
  }
}

// ---------- painting the room ----------

/**
 * Paints the Craft House room into canvas (CROOM.W x CROOM.H). Returns { pieces, blocks, hot,
 * spots, slots, life }: the pieces standing on the floor as their own canvases ({ id, x, y, w, h,
 * foot, canvas, pad, base, anim? }: anim(px, t) paints their moving bits in their own pixels), the
 * floor the buddy can't walk on, each station's tappable box [x, y, w, h], where the buddy stands
 * to use each one ({ x, y, face? }, and door and wake: just inside the door), the places kept for
 * the kid's own things (see the top of this file), and life(px, t) for what moves over the room.
 */
export function paintCraftRoom(canvas) {
  const { W, H } = R;
  canvas.width = W; canvas.height = H;
  const { px, put: show } = pixelBuffer(W, H);
  const doc = canvas.ownerDocument;
  const pieces = [];
  const blocks = [];
  const hot = {};
  const spots = { door: { x: R.door.x + R.door.w / 2, y: FB - 8 }, wake: { x: R.door.x + R.door.w / 2, y: FB - 20 } };
  // a piece against the back wall: painted into the room, blocks the floor in front of it
  const wallPiece = (id, b, x, y, foot = 4) => {
    const bottom = Math.max(y + b.h, FT);
    shadow(px, x + b.w / 2, bottom, b.w / 2, 2, 0.22);
    b.blit(px, x, y);
    blocks.push([x, FT - 4, b.w, bottom - FT + foot + 4]);
    if (id) { hot[id] = [x, y, b.w, b.h]; spots[id] = { x: Math.round(x + b.w / 2), y: bottom + foot + 8 }; }
  };
  // a piece standing out on the floor, on its own canvas (sorted with the buddy by its foot)
  const stand = (b, x, y, foot, anim) => {
    shadow(px, x + b.w / 2, y + b.h - 1, b.w / 2 + 1, 2.5, 0.24);
    const c = doc.createElement('canvas');
    c.width = b.W; c.height = b.H;
    const buf = pixelBuffer(b.W, b.H);
    b.blit(buf.px, b.pad, b.pad);
    buf.put(c.getContext('2d'));
    pieces.push({ x: x - b.pad, y: y - b.pad, w: b.W, h: b.H, foot: y + b.h, canvas: c, pad: b.pad, base: buf.data, anim });
    blocks.push(foot);
    return b;
  };
  const P = PLACE;

  backWall(px);
  bunting(px, 7, 50, 6, 5);
  bunting(px, 257, 313, 6, 5);
  woodFloor(px);
  sunlight(px);
  ragRug(px, 60, 128, 54, 20);
  runner(px, 150, 98, 20, 56);
  floorBits(px);

  // along the back wall
  wallPiece(null, cubbyArt(), P.cubby.x, P.cubby.y);
  wallPiece('rack', rackArt(), P.rack.x, P.rack.y);
  windowArt().blit(px, P.window.x, P.window.y);
  wallPiece('guides', guidesArt(), P.guides.x, P.guides.y);
  // the back door: the buddy walks right up to it
  const gate = gateArt();
  gate.blit(px, P.gate.x, P.gate.y);
  doorLight(px);
  blocks.push([P.gate.x - 2, FT - 4, 2, 6], [P.gate.x + gate.w, FT - 4, 2, 6]);
  hot.gate = [P.gate.x, P.gate.y, gate.w, gate.h];
  spots.gate = { x: P.gate.x + gate.w / 2, y: FT + 8 };
  wallPiece(null, apronArt(), P.apron.x, P.apron.y, 2);
  wallPiece(null, lumberArt(), P.lumber.x, P.lumber.y, 2);

  // the Maker's Book on its lectern, in the sunlight
  const book = stand(bookArt(), P.book.x, P.book.y, [P.book.x + 3, P.book.y + 28, 18, 6], (p, t) => {
    // now and then a sparkle runs over its pages
    const k = (t % 6) / 6;
    if (k < 0.3) { const x = 2 + Math.round(k / 0.3 * 19); p(x, 3 + (x % 3), '#fffbe0'); p(x, 2 + (x % 3), 'rgba(255,240,160,0.6)'); }
  });
  hot.book = [P.book.x, P.book.y, book.w, book.h];
  spots.book = { x: P.book.x + book.w / 2, y: P.book.y + book.h + 7 };

  // the coloring table, with the lens on it
  const T = P.table;
  const table = tableArt();
  const lens = lensArt();
  const lx = T.x + P.lens.dx; const ly = T.y + P.lens.dy;
  // one canvas for both (each is outlined already), so the lens stands on the table
  const both = new Buf(table.w, table.h - P.lens.dy, 3);
  both.w = table.w; both.h = table.h - P.lens.dy;
  table.blit((x, y, c) => both.set(x, y, c), 0, -P.lens.dy);
  lens.blit((x, y, c) => both.set(x, y, c), P.lens.dx, 0);
  const lensAt = { x: P.lens.dx + 6.5, y: 10 }; // the glass's middle, in the piece's own pixels
  const pageAt = { x: 58, y: -P.lens.dy + 11 }; // the page under it
  stand(both, T.x, ly, [T.x + 1, T.y + 20, table.w - 2, 14], (p, t) => {
    // the lens looks down at the page: a soft pool of light on it
    const a = 0.22 + Math.sin(t * 1.4) * 0.08;
    for (let y = -2; y <= 2; y += 1) for (let x = -6; x <= 6; x += 1) if (inEll(x, y, 0, 0, 6.5, 2.6) && bayer(x, y) < 0.7) p(pageAt.x + x, pageAt.y + y, `rgba(255,248,200,${a.toFixed(2)})`);
    // a glint sweeps over the glass every few seconds
    const g = (t % 5) / 5;
    if (g < 0.24) {
      const k = Math.round(-5 + (g / 0.24) * 10);
      for (let i = -4; i <= 4; i += 1) {
        const x = Math.round(lensAt.x + i * 0.7 + k * 0.7); const y = Math.round(lensAt.y - i * 0.7 + k * 0.7);
        if (inEll(x, y, lensAt.x, lensAt.y, 4.2, 4.2)) p(x, y, 'rgba(255,255,255,0.85)');
      }
    }
    // the page under it turns into pixels: little squares of color float up from it and fade
    for (let i = 0; i < 4; i += 1) {
      const life = (t * 0.45 + i * 0.25) % 1;
      const x = Math.round(pageAt.x - 3 + ((i * 5) % 7) + Math.sin(t * 2 + i) * 0.6 + life * (lensAt.x - pageAt.x));
      const y = Math.round(pageAt.y - life * 12);
      const c = ['246,160,50', '60,140,224', '92,188,90', '240,122,168'][i];
      if (y < lensAt.y + 5 && y > lensAt.y - 3) continue; // behind the glass
      p(x, y, `rgba(${c},${(1 - life).toFixed(2)})`);
    }
    // its jewel twinkles
    if (Math.floor(t * 1.2) % 3 === 0) p(P.lens.dx + 15, 1, '#ffd0c8');
  });
  hot.lens = [T.x, ly, table.w, table.h - P.lens.dy];
  spots.lens = { x: T.x + table.w + 8, y: T.y + 26, face: -1 };

  // the workbench with the 3D printer
  const Bp = P.bench;
  const pr = PRINTER;
  const bench = stand(benchArt(), Bp.x, Bp.y, [Bp.x + 1, Bp.y + 30, 82, 21], (p, t) => {
    // the head glides along its rail, and the print grows a layer at a time
    const span = pr.w - 9;
    const u = (Math.sin(t * 1.7) + 1) / 2;
    const hx = pr.x + 2 + Math.round(u * span);
    const layers = 2 + (Math.floor(t / 2.5) % 7);
    for (let k = 2; k < layers; k += 1) {
      const w = k < 5 ? 10 - k : 6;
      p(pr.x + 7 + Math.floor((10 - w) / 2), pr.bed - 1 - k, k % 2 ? '#f08a2a' : '#d86a1a');
      for (let i = 1; i < w; i += 1) p(pr.x + 7 + Math.floor((10 - w) / 2) + i, pr.bed - 1 - k, k % 2 ? '#f08a2a' : '#d86a1a');
    }
    if (layers > 6) { p(pr.x + 11, pr.bed - 8, '#f08a2a'); p(pr.x + 11, pr.bed - 9, '#fff0f0'); } // the mast and its flag
    const top = pr.bed - 1 - layers - 2;
    for (let y = pr.rail + 2; y < top; y += 1) p(hx + 2, y, '#7e7c92'); // the nozzle's rod
    p(hx, pr.rail - 1, '#e8503a'); p(hx + 1, pr.rail - 1, '#e8503a'); p(hx + 2, pr.rail - 1, '#e8503a'); p(hx + 3, pr.rail - 1, '#a82a2a');
    p(hx, pr.rail, '#c83a2a'); p(hx + 1, pr.rail, '#f08a70'); p(hx + 2, pr.rail, '#c83a2a'); p(hx + 3, pr.rail, '#8a2a20');
    p(hx + 1, pr.rail + 1, '#3e3c50'); p(hx + 2, pr.rail + 1, '#3e3c50');
    p(hx + 2, top, '#ffb070');
    // its screen blinks along
    if (Math.floor(t * 2) % 2) p(pr.x + 6, pr.y + pr.h - 2, '#c8fff0');
  });
  hot.bench = [Bp.x, Bp.y, bench.w, bench.h];
  spots.bench = { x: Bp.x + pr.x + 10, y: Bp.y + bench.h + 7 };

  // the shelf of things made
  const S = P.shelf;
  const shelf = stand(madeShelfArt(), S.x, S.y, [S.x, S.y + 38, 28, 8]);
  hot.shelf = [S.x, S.y, shelf.w, shelf.h];
  spots.shelf = { x: S.x + 6, y: S.y + shelf.h + 7 };

  stand(plantArt(), P.plant.x, P.plant.y, [P.plant.x + 3, P.plant.y + 22, 14, 8]);
  stand(binArt(), P.bin.x, P.bin.y, [P.bin.x + 1, P.bin.y + 14, 16, 12]);

  frontWalls(px);
  show(canvas.getContext('2d'));

  // the places kept for the kid's own things, in room pixels
  const slots = {
    pages: RACK_PAGES.map(([x, y]) => ({ x: P.rack.x + x, y: P.rack.y + y + 1, w: 11, h: 13 })),
    made: MADE_SPOTS.map(([row, mx]) => ({ x: S.x + mx - 4, base: S.y + SHELF_BOARDS[row], w: 9, h: 10 })),
    badges: { ...P.badges },
  };

  // dust in the sunbeam, the garden beyond the back door
  const g = P.gate; const w = P.window;
  const motes = Array.from({ length: 9 }, (_, i) => ({ a: h2(i, 1, 5), b: h2(i, 2, 5), s: 0.02 + h2(i, 3, 5) * 0.03 }));
  return {
    pieces, blocks, hot, spots, slots,
    life: (p, t) => {
      for (const [i, m] of motes.entries()) {
        const k = (m.a + t * m.s) % 1; // how far down the beam
        const y = FT - 30 + k * 76;
        const x = w.x + 8 + k * 46 + m.b * 22 + Math.sin(t * 0.7 + i * 2) * 2;
        const a = Math.sin(k * Math.PI) * (0.55 + 0.35 * Math.sin(t * 1.3 + i));
        if (a > 0.1) p(x, y, `rgba(255,246,210,${a.toFixed(2)})`);
      }
      // leaves sway beyond the door's window, a butterfly goes by now and then
      for (const [x, y, ph] of [[g.x + 9, g.y + 13, 0], [g.x + 19, g.y + 12, 1.8], [g.x + 13, g.y + 15, 3.1]]) {
        const s = Math.round(Math.sin(t * 1.1 + ph) * 1);
        p(x + s, y, LEAF[5]); p(x + s + 1, y - 1, LEAF[4]);
      }
      const bf = (t % 14) / 14;
      if (bf < 0.35) {
        const k = bf / 0.35;
        const x = g.x + 7 + k * 16; const y = g.y + 9 + Math.sin(k * 9) * 2;
        if (Math.abs(x - (g.x + 15)) > 0.6) { const c = Math.floor(t * 6) % 2 ? '#ffd8f0' : '#f6a8d8'; p(x, y, c); p(x + 1, y, c); }
      }
      glow(p, g.x + 15, g.y + 12, 5, '255,250,200', 0.12 + Math.sin(t * 0.8) * 0.04);
    },
  };
}

// ---------- the sign on the Craft House in the village ----------

/**
 * The Craft House's sign, painted on its house in the village painter (inside the painter's
 * house marks, so winter snow and the night treat it as part of the house): a cream plaque in a
 * wooden frame, hung on a nail, with a painter's palette on it (blobs of red, yellow, blue, green
 * and purple paint, a brush through its thumb hole). The cream reads on thatch, wood, stone and
 * glass alike. h: the house record (villagemaps.js, craft: true); h.signAt [dx, dy]: the sign's
 * top middle from the house's corner (above the door when not given).
 */
export function craftSign(px, h) {
  const [dx, dy] = h.signAt || [Math.round(h.w / 2), h.h - 40];
  const X = Math.round(h.x + dx - 12); const Y = Math.round(h.y + dy) - 2;
  const PAL = ['#7a4426', '#a8663a', '#c8864e', '#e2a86a', '#f4cc90'];
  const b = sprite(24, 18, (bb) => {
    // the nail and its string
    bb.set(12, 0, STEEL[5]); bb.set(11, 1, '#a87a4a'); bb.set(13, 1, '#a87a4a');
    // the plaque: a wooden frame round cream
    bb.rect(0, 2, 24, 16, OAK[3]); bb.rect(0, 2, 24, 1, OAK[5]); bb.rect(0, 2, 1, 16, OAK[4]); bb.rect(23, 2, 1, 16, OAK[2]); bb.rect(0, 17, 24, 1, OAK[1]);
    bb.rect(1, 3, 22, 14, '#fbf3e0'); bb.rect(1, 16, 22, 1, '#e8dcc0'); bb.rect(22, 3, 1, 14, '#e8dcc0');
    // the palette, with a notch at its lower right and a thumb hole
    ell(bb, 11.5, 10, 9.6, 5.6, (x, y, u, v) => {
      if (inEll(x, y, 18.5, 14.5, 2.8, 2.4)) return null;
      if (inEll(x, y, 15.5, 12, 1.2, 1.1)) return '#fbf3e0';
      const edge = !inEll(x, y, 11.5, 10, 8.6, 4.6) || inEll(x, y, 18.5, 14.5, 3.8, 3.4);
      if (edge) return PAL[0];
      return u + v < -0.7 ? PAL[4] : u + v < 0.4 ? PAL[3] : PAL[2];
    });
    // the paint: round blobs, each with a highlight
    for (const [x, y, c] of [[4, 8, '#f0402a'], [6, 5, '#ffcc2a'], [10, 4, '#3a7cf0'], [14, 6, '#30b844'], [8, 10, '#b44ae0']]) {
      grid((xx, yy, cc) => bb.set(xx, yy, cc), x, y, ['.a.', 'abb', '.bc'], { a: lt(c, 0.6), b: c, c: dk(c, 0.25) });
    }
    // the brush through the thumb hole: a red handle, a silver band, a blue tip
    line(22, 17, 14, 9, (x, y, t) => bb.set(x, y, t < 0.5 ? '#d8402a' : t < 0.68 ? STEEL[4] : '#2a5ad0'));
    bb.set(21, 17, '#8a2a1a'); bb.set(13, 8, '#5a8af0');
  }, { ground: false, pad: 1 });
  b.blit(px, X, Y);
}
